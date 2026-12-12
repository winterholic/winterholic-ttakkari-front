import { useQuery } from "@tanstack/react-query";
import { getPmsDashboard } from "../../api/client";
import type { PmsGoalContext, PmsGoalRun, PmsPlanSnapshot } from "../../api/types";
import { ErrorState, ListSkeleton } from "../viewer/screenStates";

const goalLabels = { active: "목표 진행 중", blocked: "중단·문제", paused: "일시 중지", complete: "목표 완료 기록" } as const;
const requirementLabels = { pending: "미완료", review: "검토", done: "완료 기록", waiting: "대기", blocked: "차단" } as const;
const runLabels: Record<string, string> = { queued: "대기열", running: "실행 중", succeeded: "턴 정상 종료", failed: "실패", cancelled: "취소", interrupted: "중단" };
function when(value: string) {
  return new Date(value).toLocaleString("ko-KR");
}

function RunRow({ run }: { run: PmsGoalRun }) {
  const at = run.finished_at ?? run.heartbeat_at ?? run.started_at ?? run.created_at;
  return <li className="pms-row">
    <span className="pms-row__body">
      <span className="pms-row__title">{run.title}</span>
      <span className="pms-row__meta">{run.role === "lead" ? "기획" : "작업자"} · {run.engine} · {runLabels[run.status] ?? run.status}</span>
      <span className="pms-row__meta"><time dateTime={at}>{when(at)}</time></span>
    </span>
  </li>;
}

function Goal({ goal }: { goal: PmsGoalContext }) {
  const done = goal.requirements.filter((r) => r.status === "done").length;
  const active = goal.runs.filter((r) => r.status === "queued" || r.status === "running");
  const recent = goal.runs.filter((r) => r.status !== "queued" && r.status !== "running");
  return <section className="pms-panel project-goal">
    <header className="pms-panel__head"><h2>{goal.session_title}</h2><span className="pms-panel__count">{goalLabels[goal.status]}</span></header>
    <p className="pms-lead">{goal.goal}</p>
    <p className="pms-hint">요구 {done}/{goal.requirements.length} 완료 기록 · revision {goal.revision} · {goal.archived ? "보관된 세션 · " : ""}<time dateTime={goal.updated_at}>{when(goal.updated_at)}</time></p>
    <h3 className="pms-sub">현재 전략</h3>
    <p className="pms-lead">{goal.strategy}</p>
    {goal.next_action && <><h3 className="pms-sub">다음 행동</h3><p className="pms-lead">{goal.next_action}</p></>}
    {goal.blocker && <><h3 className="pms-sub pms-text-warning">기록된 중단·대기 사유</h3><p className="pms-lead">{goal.blocker}</p></>}
    {goal.replan_reason && <><h3 className="pms-sub">최근 재계획 이유</h3><p className="pms-lead">{goal.replan_reason}</p></>}
    <h3 className="pms-sub">실제 Run 기록 · 대기 및 실행</h3>
    {active.length ? <ul className="pms-rows">{active.map((run) => <RunRow key={run.id} run={run} />)}</ul> : <p className="pms-muted">조회된 대기·실행 Run이 없어요.</p>}
    <details className="project-goal__detail" open={goal.status === "blocked" || undefined}>
      <summary>요구사항과 완료 증거 ({done}/{goal.requirements.length})</summary>
      <ul className="pms-rows">
        {goal.requirements.map((req) => <li key={req.id} className="pms-row">
          <span className="pms-row__body">
            <span className="pms-row__title">{req.text}</span>
            <span className="pms-row__meta">{req.id} · {requirementLabels[req.status]}</span>
            {req.evidence && <span className="project-goal__evidence">{req.evidence}</span>}
          </span>
        </li>)}
      </ul>
      <p className="pms-hint">완료 증거는 기획 세션의 기록입니다. 독립 검증을 의미하지 않아요.</p>
    </details>
    {(goal.decisions.length > 0 || goal.validation.length > 0) && <details className="project-goal__detail">
      <summary>설계 결정 및 검증 기록</summary>
      {goal.decisions.length > 0 && <><h3 className="pms-sub">결정</h3><ul>{goal.decisions.map((v, i) => <li key={i}>{v}</li>)}</ul></>}
      {goal.validation.length > 0 && <><h3 className="pms-sub">검증</h3><ul>{goal.validation.map((v, i) => <li key={i}>{v}</li>)}</ul></>}
    </details>}
    {recent.length > 0 && <details className="project-goal__detail"><summary>최근 종료된 Run</summary><ul className="pms-rows">{recent.map((run) => <RunRow key={run.id} run={run} />)}</ul></details>}
    {goal.runs_truncated && <p className="pms-hint">최근 Run 일부만 표시합니다. 대기·실행 기록을 우선 표시해요.</p>}
  </section>;
}

function PlanHealth({ plan }: { plan: PmsPlanSnapshot }) {
  const review = plan.last_review;
  const label = { unreviewed: "검토 기록 없음", reviewed: "검토한 계획과 일치", changed: "검토 이후 계획 변경" }[plan.health];
  return <section className="pms-panel" aria-label="계획 검토 상태">
    <header className="pms-panel__head"><h2>계획 검토 상태</h2><span className={plan.health === "changed" ? "pms-text-warning" : "pms-panel__count"}>{label}</span></header>
    {review && <>
      <p className="pms-lead">{review.reason}</p>
      <p className="pms-hint">검토 기록 <time dateTime={review.reviewed_at}>{when(review.reviewed_at)}</time>{review.retired_ids.length > 0 ? ` · ${review.retired_ids.length}개 작업 제외` : ""}</p>
      {review.evidence && <p className="project-goal__evidence">{review.evidence}</p>}
    </>}
    <p className="pms-hint">계획 내용과 마지막 검토 기록을 비교합니다. 코드 정합성이나 실행 가능성의 증명은 아니며 작업을 차단하지 않아요.</p>
  </section>;
}

export function ProjectGoals({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["pms", "goal-context", projectId],
    queryFn: () => getPmsDashboard(projectId, true),
    refetchInterval: 30_000,
  });
  if (query.isPending) return <ListSkeleton rows={2} label="연결된 기획을 불러오는 중" />;
  if (query.isError) return <ErrorState error={query.error} what="기획 맥락" onRetry={() => void query.refetch()} />;
  const context = query.data.context;
  const health = query.data.plan ? <PlanHealth plan={query.data.plan} /> : null;
  if (!context) return <>{health}<section className="pms-panel"><h2>기획 맥락</h2><p className="pms-muted">현재 서버가 프로젝트 맥락 조회를 지원하지 않아요.</p></section></>;
  if (!context.goals.length) return <>{health}<section className="pms-panel"><h2>기획 맥락</h2><p className="pms-muted">이 프로젝트에 명시적으로 연결된 기획 목표가 없어요. 작업 기록을 실제 실행으로 추정하지 않습니다.</p></section></>;
  return <section className="project-goals" aria-label="연결된 기획과 실제 Run">
    {health}
    <header className="pms-panel__head"><h2>연결된 기획 · {context.goal_total}개</h2><span className="pms-hint">조회 <time dateTime={context.observed_at}>{when(context.observed_at)}</time></span></header>
    <p className="pms-hint">Run은 서버에 기록된 상태입니다. 에이전트 프로세스의 생존이나 목표 성공을 별도로 보증하지 않아요.</p>
    {context.goals.map((goal) => <Goal key={goal.session_id} goal={goal} />)}
    {context.goals_truncated && <p className="pms-hint">최근 갱신된 12개 기획만 표시합니다.</p>}
  </section>;
}
