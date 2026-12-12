import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ghAccounts, GH_ACCOUNTS_KEY } from "../../api/githubClient";
import { getPmsDashboard } from "../../api/client";
import type { PmsGoalContext, PmsGoalRun, PmsPlanSnapshot, PmsProjectMemory, PmsPlanHistory } from "../../api/types";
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
    {goal.pms_completion_receipt && <details className="project-goal__detail">
      <summary>목표 완료 당시 남은 프로젝트 작업 · {goal.pms_completion_receipt.remaining_count}건</summary>
      <p className="pms-hint">목표만 완료됐으며 해당 작업이나 프로젝트 전체의 상태는 바뀌지 않았어요.</p>
      <ul className="pms-rows">{goal.pms_completion_receipt.remaining.map((group, i) => <li className="pms-row" key={i}>
        <span className="pms-row__body"><strong>{group.kind === "covered" ? "완료 요구로 충족 기록" : "현재 목표 범위 밖"} · {group.task_ids.length}건</strong>
          <span className="pms-lead">{group.reason}</span>
          {group.requirement_ids.length > 0 && <span className="pms-hint">요구 {group.requirement_ids.join(", ")}</span>}
        </span>
      </li>)}</ul>
    </details>}
    <h3 className="pms-sub">현재 전략</h3>
    <p className="pms-lead">{goal.strategy}</p>
    {goal.next_action && <><h3 className="pms-sub">다음 행동</h3><p className="pms-lead">{goal.next_action}</p></>}
    {goal.blocker && <><h3 className="pms-sub pms-text-warning">기록된 중단·대기 사유</h3><p className="pms-lead">{goal.blocker}</p></>}
    {goal.replan_reason && <><h3 className="pms-sub">최근 재계획 이유</h3><p className="pms-lead">{goal.replan_reason}</p></>}
    <h3 className="pms-sub">연결 세션의 Run · 대기 및 실행</h3>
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
    {recent.length > 0 && <details className="project-goal__detail"><summary>연결 세션의 최근 종료 Run</summary><ul className="pms-rows">{recent.map((run) => <RunRow key={run.id} run={run} />)}</ul></details>}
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

const memoryLabels = { finding: "보고된 사실", hypothesis: "가설", decision: "결정", validation: "검증 기록", source_revision: "소스 리비전" } as const;
const sourceLabels = { unreviewed: "검토 기록 없음", revision_changed: "보고된 SHA 변경", plan_changed: "계획 변경", matches: "마지막 검토와 일치" } as const;

function RemoteSourceCheck({ projectId }: { projectId: string }) {
  const [account, setAccount] = useState("");
  const accounts = useQuery({ queryKey: GH_ACCOUNTS_KEY, queryFn: ghAccounts, staleTime: 30_000 });
  const usable = (accounts.data?.accounts ?? []).filter(a => a.state === "success");
  const available = usable.some(a => a.login === account);
  const check = useMutation({ mutationFn: (login: string) => getPmsDashboard(projectId, true, login) });
  const labels = { unsupported: "GitHub 브랜치 형식 아님", unavailable: "현재 확인 불가", unreviewed: "검토 기준 없음", matches: "검토 SHA와 일치", revision_changed: "원격 SHA 변경" } as const;
  return <div className="project-remote-check">
    <div className="project-tool-links">
      <label htmlFor="project-source-account">GitHub 조회 계정</label>
      <select className="tk-input tk-input--sm" id="project-source-account" value={available ? account : ""} disabled={check.isPending} onChange={e => { setAccount(e.target.value); check.reset(); }}>
        <option value="">계정 선택</option>
        {usable.map(a => <option key={a.login} value={a.login}>{a.login}</option>)}
      </select>
      <button type="button" className="tk-button tk-button--sm" disabled={!available || check.isPending} onClick={() => check.mutate(account)}>{check.isPending ? "확인 중" : "원격 브랜치 확인"}</button>
    </div>
    {accounts.isError && <p className="pms-hint">GitHub 계정 목록을 가져오지 못했어요.</p>}
    {accounts.isSuccess && !usable.length && <p className="pms-hint">사용 가능한 GitHub 계정이 없어요.</p>}
    {available && check.isError && <p role="alert" className="pms-text-warning">원격 확인 요청 실패. 기존 보고 기록은 유지돼요.</p>}
    {available && check.data && <>
      {check.data.remote_source_error && <p role="alert" className="pms-text-warning">원격 확인 불가: {check.data.remote_source_error}</p>}
      {!check.data.remote_sources && !check.data.remote_source_error && <p className="pms-hint">현재 서버는 원격 확인을 지원하지 않아요.</p>}
      {check.data.remote_sources?.map(source => <div key={source.source} className="project-memory__source">
        <strong>{source.source}</strong><span className={source.status === "revision_changed" ? "pms-text-warning" : "pms-hint"}>{labels[source.status]}</span>
        {source.commit && <p className="pms-hint"><code>{source.commit.slice(0, 12)}</code>{source.stale ? " · 오래된 캐시" : source.cached ? " · 캐시/재검증" : ""}{source.fetched_at && <> · 응답 저장 <time dateTime={source.fetched_at}>{when(source.fetched_at)}</time></>}</p>}
      </div>)}
    </>}
    <p className="pms-hint">명시적으로 확인할 때만 GitHub를 조회합니다. 변경 파일의 관련성이나 로컬 미커밋 변경은 판단하지 않아요.</p>
  </div>;
}

function ProjectMemory({ memory, projectId }: { memory: PmsProjectMemory; projectId: string }) {
  return <section className="pms-panel" aria-label="프로젝트 공유 맥락">
    <header className="pms-panel__head"><h2>공유 맥락</h2><span className="pms-panel__count">{memory.total}건 기록</span></header>
    <p className="pms-hint">AI가 남긴 발견·가설·판단과 검증 기록이에요. 독립 검증 결과로 간주하지 않아요.</p>
    {memory.sources.length > 0 && <div className="project-memory__sources">
      <h3>소스 변경 신호</h3>
      {memory.sources.map(source => <div key={source.source} className="project-memory__source">
        <strong>{source.source}</strong>
        <span className={source.health === "revision_changed" || source.health === "plan_changed" ? "pms-text-warning" : "pms-hint"}>{sourceLabels[source.health]}</span>
        <p className="pms-hint"><code>{source.commit.slice(0, 12)}</code>{source.reviewed_commit && <> · 검토 기준 <code>{source.reviewed_commit.slice(0, 12)}</code></>} · <time dateTime={source.reported_at}>{when(source.reported_at)}</time></p>
      </div>)}
      {memory.source_total > memory.sources.length && <p className="pms-hint">최근 보존된 소스 {memory.source_total}개 중 최근 {memory.sources.length}개 표시</p>}
      <p className="pms-hint">위 신호는 에이전트 보고 기준이에요. 변경은 검토 후보이지 실행 중단 조건이 아니에요.</p>
      <RemoteSourceCheck key={projectId} projectId={projectId} />
    </div>}
    {memory.source_index_truncated && <p className="pms-hint">보존 한도나 이전 기록의 누락으로 일부 소스의 검토 기준이 없을 수 있어요.</p>}
    {memory.entries.length === 0 ? <p className="pms-muted">아직 공유 맥락이 없어요.</p> : <ol className="project-memory__entries">
      {memory.entries.map(entry => <li key={entry.id}>
        <div className="project-memory__meta"><strong>{memoryLabels[entry.kind]}</strong><time dateTime={entry.recorded_at}>{when(entry.recorded_at)}</time></div>
        <p className="pms-lead">{entry.text}</p>
        {entry.evidence && <p className="project-goal__evidence">{entry.evidence}</p>}
      </li>)}
    </ol>}
    {memory.next_offset !== null && <p className="pms-hint">최근 {memory.entries.length}/{memory.retained}건 표시</p>}
    {memory.history_truncated && <p className="pms-hint">최신 기록만 보존하며 이전 기록 일부는 보존 한도를 넘어 제외됐어요.</p>}
  </section>;
}

function PlanHistory({ history }: { history: PmsPlanHistory }) {
  return <section className="pms-panel" aria-label="계획 변경 이력">
    <header className="pms-panel__head"><h2>계획 변경 이력</h2><span className="pms-hint">최근 {history.entries.length}건</span></header>
    {history.entries.length ? <ol className="project-memory__entries">{history.entries.map(entry => <li key={entry.id}>
      <div className="project-memory__meta"><strong>{entry.retired_ids.length ? "작업 제외·통합" : "계획 검토"}</strong><time dateTime={entry.at}>{when(entry.at)}</time></div>
      <p className="pms-lead">{entry.reason ?? "이전 형식의 기록"}</p>
      {entry.retired_ids.length > 0 && <p className="pms-hint">제외 {entry.retired_ids.length}개 · 선행관계 변경 {entry.rewired_count}개</p>}
      {entry.retired_titles.length > 0 && <p className="project-goal__evidence">{entry.retired_titles.join(" · ")}</p>}
      {entry.evidence && <p className="project-goal__evidence">{entry.evidence}</p>}
    </li>)}</ol> : <p className="pms-muted">보존된 재계획 기록이 없어요.</p>}
    <p className="pms-hint">일반 메모와 별도로 보존한 재계획·검토 감사 기록이며, 전체 수정 내역이나 복원 기능은 아니에요.{history.has_more ? " 이전 기록 일부는 표시하지 않아요." : ""}</p>
  </section>;
}

export function ProjectGoals({ projectId, view = "overview" }: { projectId: string; view?: "overview" | "context" | "activity" }) {
  const query = useQuery({
    queryKey: ["pms", "goal-context", projectId],
    queryFn: () => getPmsDashboard(projectId, true),
    refetchInterval: 30_000,
  });
  if (query.isPending) return <ListSkeleton rows={2} label="연결된 기획을 불러오는 중" />;
  if (query.isError) return <ErrorState error={query.error} what="기획 맥락" onRetry={() => void query.refetch()} />;
  const context = query.data.context;
  if (view === "context") return <div className="project-goals">
    {query.data.memory ? <ProjectMemory memory={query.data.memory} projectId={projectId} /> : <p className="pms-muted">공유 맥락 조회를 지원하지 않는 서버예요.</p>}
    {query.data.plan && <PlanHealth plan={query.data.plan} />}
  </div>;
  if (view === "activity") {
    const runs = (context?.goals ?? []).flatMap(goal => goal.runs.map(run => ({
      ...run, goal: goal.session_title, at: run.finished_at ?? run.heartbeat_at ?? run.started_at ?? run.created_at
    }))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return <div className="project-goals"><section className="pms-panel" aria-label="최근 실행 기록">
      <header className="pms-panel__head"><h2>최근 실행 기록</h2><span className="pms-hint">조회된 Run {runs.length}건</span></header>
      {runs.length ? <ul className="pms-rows">{runs.map(run => <RunRow key={run.id} run={{ ...run, title: `${run.goal} / ${run.title}` }} />)}</ul> : <p className="pms-muted">연결된 실행 기록이 없어요.</p>}
      <p className="pms-hint">연결된 기획·직속 작업자의 최근 Run을 표시합니다. 세션을 재사용하면 이전 목표의 실행도 포함될 수 있으며 전체 이벤트 원장은 아니에요.</p>
    </section>{query.data.plan_history && <PlanHistory history={query.data.plan_history} />}</div>;
  }
  const health = query.data.plan ? <PlanHealth plan={query.data.plan} /> : null;
  if (!context) return <>{health}<section className="pms-panel"><h2>기획 맥락</h2><p className="pms-muted">현재 서버가 프로젝트 맥락 조회를 지원하지 않아요.</p></section></>;
  if (!context.goals.length) return <>{health}<section className="pms-panel"><h2>기획 맥락</h2><p className="pms-muted">이 프로젝트에 명시적으로 연결된 기획 목표가 없어요. 작업 기록을 실제 실행으로 추정하지 않습니다.</p></section></>;
  return <section className="project-goals" aria-label="연결된 기획과 실제 Run">
    {health}
    <header className="pms-panel__head"><h2>연결된 기획 · {context.goal_total}개</h2><span className="pms-hint">조회 <time dateTime={context.observed_at}>{when(context.observed_at)}</time></span></header>
    <p className="pms-hint">Run은 연결된 세션의 서버 기록이며 이전 목표의 실행이 포함될 수 있습니다. 현재 목표의 실행 귀속이나 프로세스 생존을 별도로 보증하지 않아요.</p>
    {context.goals.map((goal) => <Goal key={goal.session_id} goal={goal} />)}
    {context.goals_truncated && <p className="pms-hint">최근 갱신된 12개 기획만 표시합니다.</p>}
  </section>;
}
