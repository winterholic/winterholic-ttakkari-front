import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { createRun, listFailedRuns } from "../api/client";
import { toast } from "../ui/toastStore";
import { failureReason } from "../features/tasks/failureReason";
import type { FailedRunOut, ISODateTime } from "../api/types";
import { PageHeader } from "../shell/PageHeader";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import "../features/tasks/tasks.css";
import { Art } from "../ui/Art";
import { actualEngine, actualModel } from "../features/chat/runView";
import { hasHangul } from "../ui/hangul";

const PERIODS = [
  { value: "all", label: "전체 기간" },
  { value: "7", label: "7일" },
  { value: "30", label: "30일" },
] as const;
type Period = (typeof PERIODS)[number]["value"];

function sessionKind(run: FailedRunOut): string {
  if (run.session_parent_id) return "작업 세션";
  if (run.session_kind === "orchestrator") return "기획 세션";
  if (run.session_kind === "desk") return "접수 대화";
  return "대화 세션";
}

function runLink(run: FailedRunOut): string {
  return `${run.pool === "work" ? "/work" : "/chat"}/${run.session_id}`;
}

function failedTime(value: ISODateTime): string {
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}


export function FailedTasksPage() {
  const [period, setPeriod] = useState<Period>("all");
  const [since, setSince] = useState<ISODateTime | undefined>();
  const query = useInfiniteQuery({
    queryKey: ["runs", "failed", period],
    queryFn: ({ pageParam }) => listFailedRuns({ limit: 30, since, ...pageParam }),
    initialPageParam: null as { before: ISODateTime; before_id: string } | null,
    getNextPageParam: (last) => last.next_before && last.next_before_id
      ? { before: last.next_before, before_id: last.next_before_id }
      : undefined,
  });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="tk-screen">
      <PageHeader title="실패한 작업"
        actions={<Link className="tk-button tk-button--sm tk-button--ghost" to="/tasks">전체 작업</Link>} />
      <div className="tk-screen__body">
        <div className="tk-container tk-container--thread tasks-page failed-tasks-page">
          <div className="tk-segmented tasks-page__seg failed-tasks-page__period" role="radiogroup" aria-label="실패 시기">
            {PERIODS.map((option) => (
              <label key={option.value}>
                <input type="radio" name="failed-period" checked={period === option.value}
                  onChange={() => {
                    setPeriod(option.value);
                    setSince(option.value === "all" ? undefined : new Date(Date.now() - Number(option.value) * 24 * 60 * 60 * 1000).toISOString());
                  }} />
                {option.label}
              </label>
            ))}
          </div>

          {query.isPending && (
            <div aria-busy="true" aria-label="실패한 작업을 불러오는 중">
              {[0, 1, 2].map((i) => <div key={i} className="tk-skeleton tk-skeleton--block tasks-page__skeleton" />)}
            </div>
          )}
          {query.isError && (
            <div className="tk-empty tk-empty--page">
              <Art name="state-error" />
              <p className="tk-empty__title">실패 목록을 불러오지 못했어요</p>
              <Button size="sm" onClick={() => void query.refetch()}><Icon name="retry" />다시 시도</Button>
            </div>
          )}
          {query.isSuccess && items.length > 0 && (
            <section className="tk-section" aria-labelledby="failed-runs-title">
              <div className="tk-section__head"><h2 className="tk-section__title" id="failed-runs-title">에이전트 실행</h2></div>
              <ul className="tk-list tk-list--inset failed-run-list">
                {items.map((run) => <FailedRow key={run.id} run={run} />)}
              </ul>
              {query.hasNextPage && (
                <div className="tasks-page__more">
                  <Button size="sm" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                    {query.isFetchingNextPage ? "불러오는 중" : "더 보기"}
                  </Button>
                </div>
              )}
            </section>
          )}
          {query.isSuccess && items.length === 0 && (
            <div className="tk-empty tk-empty--page">
              <Art name="state-complete" />
              <p className="tk-empty__title">실패한 작업이 없어요</p>
              <p className="tk-body-sm tk-text-tertiary">실패한 실행이 생기면 이곳에 모여요.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** 한 행: [실패 원인] [어떤 작업·언제] [다음 행동]. 원인이 주인공이고 원문 코드는 mono 보조다. */
function FailedRow({ run }: { run: FailedRunOut }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const engine = actualEngine(run);
  const profile = engine === run.engine ? run.profile : null;
  const reason = failureReason(run.error, run.exit_code);
  // 같은 세션에 같은 지시를 다시 낸다(대화 화면의 "다시 시도"와 같은 동작). 보낸 뒤 그 세션으로 가서 진행을 본다.
  const retry = useMutation({
    mutationFn: () => createRun(run.session_id, { prompt: run.prompt, context_artifact_ids: run.context_artifact_ids }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["runs"] });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
      navigate(runLink(run));
    },
    onError: (e) => toast({ message: `다시 시도하지 못했어요 · ${e instanceof Error ? e.message : String(e)}`, tone: "danger" }),
  });
  return (
    <li className="failed-run">
      <div className="failed-run__cause">
        <p className="failed-run__summary">
          <Icon name="circle-x" />
          {reason.summary}
        </p>
        {reason.raw && <p className="failed-run__raw" data-prose={hasHangul(reason.raw) || undefined}>{reason.raw}</p>}
      </div>
      <div className="failed-run__what">
        <p className="failed-run__title">
          <Link to={runLink(run)}>{run.prompt.split("\n", 1)[0] || "제목 없는 작업"}</Link>
        </p>
        <p className="tk-list__meta failed-run__meta failed-run__time">{failedTime(run.failed_at)}</p>
        <p className="tk-list__meta failed-run__meta failed-run__session" title={`${run.workspace_name} · ${run.session_title} · ${sessionKind(run)}`}>{run.workspace_name} · {run.session_title} · {sessionKind(run)}</p>
        <p className="tk-list__meta failed-run__meta failed-run__engine">{engine} · {profile ?? "계정 미상"} · {actualModel(run) ?? "모델 미지정"}</p>
      </div>
      <div className="failed-run__actions">
        <Button size="sm" onClick={() => retry.mutate()} disabled={retry.isPending}>
          <Icon name="retry" />
          {retry.isPending ? "보내는 중" : "다시 시도"}
        </Button>
      </div>
    </li>
  );
}
