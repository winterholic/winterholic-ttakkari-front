import { useEffect, useRef, useState } from "react";
import type React from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { accountUsageCached, accountUsageOne, codexReset, qwenUsage, subscriptionAction } from "../../api/client";
import type { AccountUsage, QwenUsagePeriod, UsageWindow } from "../../api/client";
import type { AccountPool } from "../../api/types";
import { Art } from "../../ui/Art";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/Icon";
import { EngineBadge } from "../../ui/EngineBadge";
import { toast } from "../../ui/toastStore";
import { errorText } from "../viewer/api";
import { SubscriptionRow } from "./SubscriptionRow";
import { AuthNote } from "./AccountAuth";
import { assignmentBlocked, authView } from "./authState";
import "./usage.css";

// ezwork fsw(ezChat) 와 같은 경계: 80% 부터 아끼고, 95% 부터 거의 없다.
const WARN = 80;
const DANGER = 95;
const SOURCE: Record<string, string> = { api: "구독 사용량 기준", stream: "따까리 실행 기록 기준", session_log: "Codex 실행 기록 기준", antigravity_cli: "Antigravity 공식 CLI 기준", muse_cli: "Muse Code 구독 사용량 기준", opencode_cli: "OpenCode 실행 기록 기준", copilot_cli: "GitHub Copilot CLI 기준", copilot_sdk: "Copilot 계정 사용량 기준" };

function level(p: number): "ok" | "warn" | "danger" {
  return p >= DANGER ? "danger" : p >= WARN ? "warn" : "ok";
}

function resetText(at: number | null, now: number): string | null {
  if (!at) return null;
  const s = at - now / 1000;
  if (s <= 0) return "곧 초기화";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) {
    const d = new Date(at * 1000);
    return `${d.toLocaleString("ko-KR", { month: "numeric", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" })} 초기화`;
  }
  return h > 0 ? `${h}시간 ${m}분 뒤 초기화` : `${Math.max(1, m)}분 뒤 초기화`;
}

function ago(ts: number | null, now: number): string {
  if (!ts) return "";
  const s = Math.max(0, Math.round(now / 1000 - ts));
  if (s < 60) return "방금 전";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
}

/** 실제로 관측한 창이 하나라도 있는가. Muse 는 못 읽은 창도 자리표시자로 내려오므로 windows.length 로 판단하면 안 된다. */
const measured = (a: AccountUsage) => a.windows.some((w) => w.state !== "unavailable") || Object.keys(a.quota_unlimited ?? {}).length > 0;

type Status = { tone: "success" | "warning" | "neutral" | "info"; text: string };

/** pool 모드에서의 상태. 켜기는 개인·회사 모드가 따로라 그 모드의 값으로 본다. */
function statusOf(a: AccountUsage, isActive: boolean, pool: AccountPool, now: number): Status {
  if (!(pool === "work" ? a.work_enabled : a.enabled)) return { tone: "neutral", text: "꺼짐" };
  // 정규화된 인증 상태가 있으면 측정 실패보다 먼저 말한다. unknown(판정 불가)은 로그아웃이 아니므로 다른 상태 판정을 덮지 않는다.
  const av = authView(a, now);
  if (av && !av.ok && av.state !== "unknown") return { tone: "warning", text: av.short };
  if ((a.engine === "muse" || a.engine === "antigravity") && a.windows.length > 0 && !measured(a)) return { tone: "warning", text: "확인 불가" };
  if (a.engine === "muse" && a.stale) return { tone: "warning", text: "오래된 값" };
  if (a.engine === "antigravity" && !a.windows.length) return { tone: a.error ? "warning" : "neutral", text: a.error ? "조회 실패" : "사용량 미관측" };
  if (a.engine === "antigravity" && a.stale) return { tone: "warning", text: "오래된 측정" };
  if (a.engine === "codex" && a.stale && !a.error && !a.refreshing) return { tone: "neutral", text: "마지막 관측" };
  // Claude·Codex: 측정에 실패했거나 값이 오래됐으면 정상 상태("지금 사용"·"대기")로 보이면 안 된다.
  if (a.engine !== "antigravity" && a.engine !== "muse" && (a.error || a.stale) && !a.refreshing) return { tone: "warning", text: a.error ? "측정 실패" : "오래된 측정" };
  if (a.execution_enabled === false) return { tone: "neutral", text: "검증 대기" };
  // auth 가 있으면 판정 불가(unknown)를 로그아웃으로 단정하지 않는다. auth 가 없는 구버전 백엔드만 login 으로 판단한다.
  if (a.login !== "ok" && a.engine === "claude") return av?.state === "unknown" ? { tone: "neutral", text: "확인 중" } : { tone: "warning", text: "로그인 필요" };
  if (a.cooldown_seconds > 0) return { tone: "warning", text: `한도 대기 ${Math.ceil(a.cooldown_seconds / 60)}분` };
  if (!a.stale && a.remaining_to_limit_percent === 0) return { tone: "warning", text: "상한 대기" };
  const checkedWindows = a.engine === "antigravity" ? a.windows.filter((w) => w.key.startsWith("agy_gemini_models_")) : a.windows;
  if (checkedWindows.some((w) => w.percent >= 100)) return { tone: "warning", text: "한도 도달" };
  return isActive ? { tone: "success", text: "지금 사용" } : { tone: "info", text: "대기" };
}

/** 목록(캐시 값) 위에 계정별 조회 결과를 덮는다. 둘 중 더 최근에 관측한 사용량 쪽을 쓰고, 순서·켜기는 목록이 늘 기준이다. */
function mergeUsage(base: AccountUsage, live: AccountUsage | undefined): AccountUsage {
  if (!live) return base;
  if ((live.updated_at ?? 0) < (base.updated_at ?? 0)) {
    if (!live.error) return base;
    // 조회 실패는 값을 못 얻은 것이라 updated_at 이 없다. 이때 base(낡은 값)만 보이면 실패가 숨어 20시간 전 0% 가 현재 값처럼 보인다.
    // 값은 낡은 값으로 두고 실패 사유와 상태를 덮는다.
    return {
      ...base, error: live.error, stale: true, remaining_to_limit_percent: null, refreshing: live.refreshing,
      cooldown_seconds: live.cooldown_seconds, login: live.login, auth: live.auth ?? base.auth,
      windows: base.windows.map((w) => (w.state === "unavailable" ? w : { ...w, state: "stale" as const })),
    };
  }
  const { windows, source, plan, error, updated_at, stale, remaining_to_limit_percent, login, reset_credits, credits_balance, credits_error, refreshing, cooldown_seconds } = live;
  return { ...base, windows, source, plan, error, updated_at, stale, remaining_to_limit_percent, login, reset_credits, credits_balance, credits_error, refreshing, cooldown_seconds, auth: live.auth ?? base.auth };
}

type UsageTab = "accounts" | "intake";
const USAGE_TABS: { id: UsageTab; label: string }[] = [
  { id: "accounts", label: "계정·모델별" },
  { id: "intake", label: "접수 Qwen" },
];

/** 사용자 메뉴 > 사용량. 계정마다 5시간·주간(·모델별 주간) 한도를 지금 적용되는 순서로 보여 준다. */
export function UsageDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<UsageTab>(() => {
    try {
      const saved = localStorage.getItem("ttakkari:usage-tab");
      if (saved === "intake" || saved === "accounts") return saved;
    } catch {
      // ignore local storage error
    }
    return "accounts";
  });

  const selectTab = (next: UsageTab) => {
    setTab(next);
    try {
      localStorage.setItem("ttakkari:usage-tab", next);
    } catch {
      // ignore
    }
  };

  // 목록은 캐시 값만 읽어 바로 오고, 사용량은 카드마다 따로 읽는다. 느린 계정이 다른 카드를 붙잡지 않는다.
  const q = useQuery({
    queryKey: ["accounts", "usage", "list"],
    queryFn: accountUsageCached,
    enabled: open,
    refetchInterval: open ? 120_000 : false,
  });
  const forceIds = useRef(new Set<string>());
  const qc = useQueryClient();
  const [subscriptionRefreshing, setSubscriptionRefreshing] = useState(new Set<string>());
  const accountIds = (q.data ?? []).map((a) => a.id);
  const live = useQueries({
    queries: accountIds.map((id) => ({
      queryKey: ["accounts", "usage", "account", id],
      queryFn: () => accountUsageOne(id, forceIds.current.delete(id)),
      enabled: open,
      // 서버가 아직 읽는 중이라고 하면(시간 초과로 마지막 값을 받은 경우) 곧 다시 본다.
      refetchInterval: (query: { state: { data?: AccountUsage } }) => (open ? (query.state.data?.refreshing ? 5_000 : 120_000) : false),
    })),
  });
  const liveById = new Map(accountIds.map((id, i) => [id, live[i]]));
  const anyFetching = q.isFetching || live.some((l) => l.isFetching) || subscriptionRefreshing.size > 0;
  const qwen = useQuery({
    queryKey: ["accounts", "qwen-usage"],
    queryFn: qwenUsage,
    enabled: open,
    refetchInterval: open ? 120_000 : false,
  });
  // 남은 시간 글자를 1분마다 다시 그린다.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, [open]);
  const rows = (q.data ?? []).map((a) => mergeUsage(a, liveById.get(a.id)?.data));
  const refreshAccount = async (id: string) => {
    if (rows.find((row) => row.id === id)?.engine === "codex") {
      if (subscriptionRefreshing.has(id)) return;
      setSubscriptionRefreshing((prior) => new Set(prior).add(id));
      try {
        const state = await subscriptionAction(id, "refresh");
        qc.setQueryData(["accounts", "subscription", id], state);
        await liveById.get(id)?.refetch();
      } catch (error) {
        toast({ message: errorText(error).message, tone: "danger" });
      } finally {
        setSubscriptionRefreshing((prior) => { const next = new Set(prior); next.delete(id); return next; });
      }
      return;
    }
    forceIds.current.add(id);
    void liveById.get(id)?.refetch();
  };
  const usageWindows = (a: AccountUsage) => a.engine === "antigravity"
    ? a.windows.filter((w) => w.key.startsWith("agy_gemini_models_"))
    : a.windows;
  const usable = (a: AccountUsage, pool: AccountPool) =>
    !(a.updated_at == null && liveById.get(a.id)?.isFetching) && a.execution_enabled !== false && (pool === "work" ? a.work_enabled : a.enabled) && a.cooldown_seconds === 0 &&
    (a.stale || a.remaining_to_limit_percent !== 0) && !usageWindows(a).some((w) => w.percent >= 100) && (a.login === "ok" || a.engine === "codex" || a.engine === "antigravity" || (a.engine === "claude" && authView(a, now)?.state === "unknown") || (a.engine === "muse" && measured(a) && !a.stale)) &&
    !assignmentBlocked(a, now);
  // 개인·회사 모드가 켜기·순서를 따로 가지므로 지금 쓰는 계정도 모드마다 따로 있다.
  // 회사 계정은 개인 계정 중 회사 모드에 들인 계정이고, 순서는 회사 순위(work_rank)다.
  const groups = (["personal", "work"] as const)
    .map((pool) => ({
      pool,
      title: pool === "work" ? "회사 계정" : "개인 계정",
      rows: pool === "work" ? rows.filter((a) => a.work_rank != null).sort((a, b) => a.work_rank! - b.work_rank!) : rows,
    }))
    .filter((g) => g.rows.length > 0);
  // 동일 계정을 두 모드가 현재 사용하면 공급자 사용량도 동일하다. 모드별 순서·상태는 아래 목록에서 그대로 비교한다.
  const activeGroups = groups.flatMap((g) => {
    const active = g.rows.find((a) => usable(a, g.pool));
    return active ? [{ pools: [g.pool] as AccountPool[], active }] : [];
  });
  const activeSummaries = activeGroups.length === 2 && activeGroups[0].active.id === activeGroups[1].active.id
    ? [{ pools: [...activeGroups[0].pools, ...activeGroups[1].pools], active: activeGroups[0].active }]
    : activeGroups;
  const rankOf = (a: AccountUsage, pool: AccountPool) => (pool === "work" ? a.work_rank! : a.rank);
  // 켜진 계정이 있는데 전부 사용량 한도(쿨다운·100%)에 걸린 경우만 한도 화면으로 본다. 꺼짐·로그인 필요는 한도가 아니다.
  const allLimited = groups.length > 0 && groups.every((g) => {
    const on = g.rows.filter((a) => (g.pool === "work" ? a.work_enabled : a.enabled));
    return on.length > 0 && on.every((a) => a.cooldown_seconds > 0 || usageWindows(a).some((w) => w.percent >= 100));
  });
  const onCount = rows.filter((a) => a.enabled).length;
  const workOnCount = rows.filter((a) => a.work_rank != null && a.work_enabled).length;

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const nextIndex = event.key === "ArrowRight"
      ? (currentIndex + 1) % USAGE_TABS.length
      : event.key === "ArrowLeft"
        ? (currentIndex + USAGE_TABS.length - 1) % USAGE_TABS.length
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? USAGE_TABS.length - 1
            : null;
    if (nextIndex === null) return;
    event.preventDefault();
    selectTab(USAGE_TABS[nextIndex].id);
    const target = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role=tab]")[nextIndex];
    target?.focus();
  };

  return (
    <Dialog size="lg" open={open} onClose={onClose} title="사용량" id="account-usage">
      <div className="usage">
        <div className="usage__tabs-wrap">
          <div className="tk-tablist usage__tabs" role="tablist" aria-label="사용량 부문">
            {USAGE_TABS.map((t, idx) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                className="tk-tab"
                id={`usage-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`usage-panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => selectTab(t.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="usage__bar">
            <p className="usage__meta">
              {anyFetching || qwen.isFetching ? "불러오는 중" : q.dataUpdatedAt ? `${ago(Math.round(Math.max(q.dataUpdatedAt, ...live.map((l) => l.dataUpdatedAt)) / 1000), now)} 갱신` : ""}
            </p>
            <button
              className="tk-icon-button tk-icon-button--sm"
              type="button"
              aria-label="새로 고침"
              aria-busy={anyFetching || qwen.isFetching || undefined}
              onClick={() => {
                void q.refetch();
                accountIds.forEach(refreshAccount);
                void qwen.refetch();
              }}
            >
              <Icon name="retry" />
            </button>
          </div>
        </div>

        <section
          role="tabpanel"
          id="usage-panel-accounts"
          aria-labelledby="usage-tab-accounts"
          data-active={tab === "accounts"}
          aria-hidden={tab !== "accounts" || undefined}
          inert={tab !== "accounts"}
          tabIndex={0}
        >
          {allLimited && (
            <div className="tk-empty" role="status">
              <Art name="state-usage-limit" size="sm" />
              <p className="tk-empty__title">켜진 계정이 모두 한도에 걸렸어요</p>
              <p>한도가 풀리는 계정부터 이어서 진행해요. 아래에서 풀리는 시각을 볼 수 있어요.</p>
            </div>
          )}
          <div className="usage__now">
            {activeSummaries.map(({ pools, active }) => {
              const shared = pools.length > 1;
              const workOnly = pools[0] === "work";
              return (
                <section key={pools.join("-")} className="usage-now" aria-label={shared ? "개인·회사 공통 지금 쓰는 계정" : `${workOnly ? "회사" : "개인"} 계정 지금 쓰는 계정`}>
                  <span className="usage-now__label">{shared ? "개인·회사에서 공통으로 쓰는 계정" : workOnly ? "회사 업무에 지금 쓰는 계정" : "지금 쓰는 계정"}</span>
                  <span className="usage-now__name">{active.name}</span>
                  <span className="usage-now__stats">
                    {usageWindows(active).slice(0, 2).map((w) => (
                      // 초기화가 지났거나 못 읽은 창의 percent 는 자리표시자(0)다. 100% 남음으로 읽히지 않게 값을 빼고 이유만 둔다.
                      w.state === "unavailable"
                        ? <span key={w.key} data-state="unavailable">{w.label} 확인 불가</span>
                        : <span key={w.key} data-level={level(w.percent)}>{w.label} {active.engine === "antigravity" ? `${w.remaining_percent?.toFixed(1) ?? 100 - w.percent}% 남음` : `${w.percent}%`}{w.state === "stale" ? " · 오래된 값" : ""}</span>
                    ))}
                  </span>
                </section>
              );
            })}
          </div>

          {q.isPending && <p className="usage__note">사용량을 불러오는 중이에요.</p>}
          {q.isError && <p className="tk-error" role="alert">{errorText(q.error).message}</p>}

          {groups.map((g) => {
            const activeId = g.rows.find((a) => usable(a, g.pool))?.id;
            return (
              <section key={g.pool} className="usage__group" aria-label={g.title}>
                {groups.length > 1 && <h3 className="usage__group-title">{g.title}</h3>}
                <ol className="usage__list" aria-label={`${g.title} 사용량`}>
                  {g.rows.map((a) => {
                    const on = g.pool === "work" ? a.work_enabled : a.enabled;
                    const st = statusOf(a, activeId === a.id, g.pool, now);
                    const lq = liveById.get(a.id);
                    const loading = !!lq && !lq.data && lq.isFetching;
                    const failed = !!lq && lq.isError && !lq.isFetching;
                    return (
                      <li key={a.id} aria-label={`${a.name} 사용량`} className="usage-card" data-engine={a.engine} data-off={!on || undefined} data-active={activeId === a.id || undefined}>
                        <div className="usage-card__head">
                          <span className="usage-card__rank" aria-label={`${rankOf(a, g.pool)}순위`}>{rankOf(a, g.pool)}</span>
                          <span className="usage-card__title">
                            <span className="usage-card__name">{a.name}</span>
                            <span className="usage-card__sub"><EngineBadge engine={a.engine} />{a.plan ? <span>{a.plan}</span> : null}</span>
                          </span>
                          <div className="usage-card__actions">
                            <button
                              type="button"
                              className="tk-icon-button tk-icon-button--sm usage-card__refresh"
                              aria-label={`${a.name} 사용량 새로고침`}
                              title={`${a.name} 사용량 다시 측정`}
                              aria-busy={lq?.isFetching || subscriptionRefreshing.has(a.id) || undefined}
                              disabled={lq?.isFetching || subscriptionRefreshing.has(a.id)}
                              onClick={() => refreshAccount(a.id)}
                            >
                              <Icon name="retry" />
                            </button>
                            <span className={st.tone === "neutral" || loading ? "tk-badge" : `tk-badge tk-badge--${st.tone}`}>{loading && !measured(a) ? "확인 중" : st.text}</span>
                          </div>
                        </div>
                        <AuthNote view={authView(a, now)} now={now} />
                        {a.engine === "muse" && <div className="usage-card__status">
                          {a.execution_enabled === false && <span className="tk-badge">실행 검증 전</span>}
                          {a.login === "ok" && <span className="tk-badge tk-badge--success">로그인 확인</span>}
                        </div>}
                        {loading && !measured(a) ? (
                          <div className="usage-card__loading" role="status" aria-label={`${a.name} 사용량을 불러오는 중`}>
                            <span className="tk-skeleton tk-skeleton--text" />
                            <span className="tk-skeleton tk-skeleton--text" />
                          </div>
                        ) : a.windows.length > 0 ? (
                          <div className="usage-card__windows">
                            {a.engine === "antigravity"
                              ? <p className="usage__note">모델 그룹 quota · 각 그룹이 별도 한도를 공유해요.</p>
                              : a.source === "copilot_sdk" ? <p className="usage__note">Copilot 구독 계정의 잔여량이에요.</p>
                              : <p className="usage__note">계정 상한 {a.max_used_percent}% · 상한까지 여유 {a.remaining_to_limit_percent == null ? (a.engine === "muse" ? "확인 불가" : "측정 대기") : `${a.remaining_to_limit_percent}%`}</p>}
                            {a.windows.map((w) => <WindowRow key={w.key} w={w} now={now} observedAt={a.updated_at} remaining={a.engine === "antigravity" || a.source === "copilot_sdk"} />)}
                            {a.error && !loading ? <p className="usage__note usage__note--error" role={a.engine === "muse" ? undefined : "alert"}>{a.error}</p> : null}
                          </div>
                        ) : Object.keys(a.quota_unlimited ?? {}).length === 0 ? (
                          <p className="usage__note">{a.error ?? "아직 사용량 기록이 없어요."}</p>
                        ) : a.error ? <p className="usage__note usage__note--error">{a.error}</p> : null}
                        {Object.entries(a.quota_unlimited ?? {}).map(([key, label]) => (
                          <p className="usage__note" key={key}>{label} · 무제한{a.stale ? " · 마지막 관측값" : ""}</p>
                        ))}
                        {(loading && measured(a)) || (a.refreshing && !failed) ? <p className="usage__note" role="status">새 값을 읽는 중이에요 · 지금은 마지막 관측값이에요</p> : null}
                        {failed && (
                          <p className="usage__note usage-card__retry" role="alert">
                            {errorText(lq.error).message}
                            <button className="tk-button tk-button--secondary tk-button--sm" type="button" onClick={() => refreshAccount(a.id)}>다시 시도</button>
                          </p>
                        )}
                        {a.engine === "antigravity" && !(loading && a.windows.length === 0) && (
                          <p className="usage__note">AI 크레딧 잔액: {a.credits_balance == null ? (a.credits_error ?? (a.error ? "조회 실패" : "미측정")) : `${a.credits_balance} 크레딧`}</p>
                        )}
                        {a.engine === "codex" && a.reset_credits && <ResetRow account={a} now={now} onDone={() => refreshAccount(a.id)} />}
                        {(a.engine === "codex" || a.engine === "antigravity") && <SubscriptionRow engine={a.engine} accountId={a.id} accountName={a.name} accountEnabled={on} active={open}
                          onUpdated={() => { void lq?.refetch(); }} />}
                        {measured(a) && (
                          <p className="usage-card__foot">
                            {a.source ? (a.source === "api" ? (a.engine === "codex" ? "ChatGPT 사용량 기준" : "Claude 구독 사용량 기준") : SOURCE[a.source]) : ""}
                            {a.updated_at ? ` · 마지막 측정 ${ago(a.updated_at, now)}` : ""}
                            {a.stale && a.engine !== "antigravity" && a.engine !== "muse" ? " · 현재 값이 아니에요" : ""}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
          <p className="usage__note">
            순서와 켜기는 <Link to="/accounts#accounts" onClick={onClose}>계정 관리</Link>에서 바꿔요. 한도에 걸린 계정은 자동으로 건너뛰어요.
            {rows.length > 0 ? ` · 켜진 계정 개인 ${onCount}개${workOnCount || groups.length > 1 ? ` · 회사 ${workOnCount}개` : ""}` : ""}
          </p>
        </section>

        <section
          role="tabpanel"
          id="usage-panel-intake"
          aria-labelledby="usage-tab-intake"
          data-active={tab === "intake"}
          aria-hidden={tab !== "intake" || undefined}
          inert={tab !== "intake"}
          tabIndex={0}
        >
          <section className="usage-card qwen-usage" aria-label="Qwen 로컬 모델 토큰 사용량">
            <div className="usage-card__head">
              <span className="usage-card__title">
                <span className="usage-card__name">Qwen 접수 · 경량 모델</span>
                <span className="usage-card__sub">Qwen3.5-4B · 실제 응답 토큰 · 운영 접수만</span>
              </span>
              {qwen.data?.server.enabled === false && <span className="tk-badge">사용 중지</span>}
              {qwen.data?.server.enabled && qwen.data.server.status === "not_started" && <span className="tk-badge">요청 시 기동</span>}
              {qwen.data?.server.enabled && ["unavailable", "starting"].includes(qwen.data.server.status) && <span className="tk-badge tk-badge--warning">{qwen.data.server.status === "starting" ? "시작 중" : "서버 확인 필요"}</span>}
            </div>
            {qwen.isPending && <p className="usage__note">Qwen 사용량을 불러오는 중이에요.</p>}
            {qwen.isError && <p className="tk-error" role="alert">{errorText(qwen.error).message}</p>}
            {qwen.data?.server.enabled === false && <p className="usage__note">Qwen 접수가 사용 중지되어 있어요.</p>}
            {qwen.data && qwen.data.server.enabled && <>
              <div className="qwen-usage__periods">
                <QwenPeriod title="오늘" period={qwen.data.today} now={now} hasHistory={Boolean(qwen.data.collection_started_at)} />
                <QwenPeriod title="이번 주" period={qwen.data.week} now={now} hasHistory={Boolean(qwen.data.collection_started_at)} />
              </div>
              <p className="usage-card__foot">
                {qwen.data.collection_started_at
                  ? `오늘 00:00부터 · 이번 주 월요일 00:00부터 KST · 수집 시작 ${new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(qwen.data.collection_started_at))} KST · 토큰 누락 오늘 ${qwen.data.today.usage_missing_calls}회 / 실패 ${qwen.data.today.failed_calls}회 · 이번 주 누락 ${qwen.data.week.usage_missing_calls}회 / 실패 ${qwen.data.week.failed_calls}회`
                  : "이력 없음 · 토큰 수집 시작 후부터 집계돼요."}
              </p>
              {qwen.data.server.detail && <p className="usage__note">서버 상태: {qwen.data.server.detail}</p>}
            </>}
          </section>
        </section>
      </div>
    </Dialog>
  );
}

function QwenPeriod({ title, period, now, hasHistory }: { title: string; period: QwenUsagePeriod; now: number; hasHistory: boolean }) {
  const fmt = new Intl.NumberFormat("ko-KR");
  const range = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const last = period.last_used_at ? `마지막 호출 ${ago(Date.parse(period.last_used_at) / 1000, now)}` : "호출 없음";
  const showTokens = hasHistory && (period.calls === 0 || period.metered_calls > 0);
  return (
    <div className="qwen-usage__period">
      <div className="qwen-usage__heading">
        <strong>{title}</strong>
        <span>{range.format(new Date(period.starts_at))}–현재 KST</span>
      </div>
      <div className="qwen-usage__numbers">
        <span><b>{showTokens ? fmt.format(period.input_tokens) : "—"}</b> 입력</span>
        <span><b>{showTokens ? fmt.format(period.output_tokens) : "—"}</b> 출력</span>
        <span><b>{showTokens ? fmt.format(period.total_tokens) : "—"}</b> 합계</span>
      </div>
      <p className="usage__note">{hasHistory ? `${fmt.format(period.calls)}회 호출 · ${last}` : "아직 수집한 사용량이 없어요."}</p>
    </div>
  );
}

function WindowRow({ w, now, observedAt = null, remaining = false }: { w: UsageWindow; now: number; observedAt?: number | null; remaining?: boolean }) {
  if (w.state === "unavailable") {
    // 낡은 퍼센트나 0%를 보여 주면 현재 잔여량으로 읽힌다. 값 없이 이유만 보인다.
    const passed = w.resets_at != null && w.resets_at * 1000 <= now;
    return (
      <div className="usage-win" data-state="unavailable">
        <div className="usage-win__top">
          <span className="usage-win__label">{w.label}</span>
          <span className="usage-win__pct usage-win__pct--none">확인 불가</span>
        </div>
        <span className="usage-win__reset">{passed ? "초기화 시각이 지났고 새 관측이 없어요" : "공급자가 아직 이 창의 사용량을 주지 않았어요"}</span>
      </div>
    );
  }
  const stale = w.state === "stale";
  const lv = level(w.percent);
  const reset = resetText(w.resets_at, now);
  return (
    <div className="usage-win" data-level={lv} data-state={stale ? "stale" : undefined}>
      <div className="usage-win__top">
        <span className="usage-win__label">{w.label}</span>
        <span className="usage-win__pct">{remaining ? `${w.remaining_percent?.toFixed(1) ?? 100 - w.percent}% 남음` : `${w.percent}%`}</span>
      </div>
      <span
        className={`tk-progress tk-progress--lg${lv === "danger" ? " tk-progress--danger" : lv === "warn" ? " tk-progress--warning" : ""}`}
        role="progressbar"
        aria-label={`${w.label} ${remaining ? "사용량" : "사용량"}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(100, w.percent))}
        style={{ "--tk-progress": Math.min(1, Math.max(0, w.percent / 100)) } as React.CSSProperties}
      />
      {stale && <span className="usage-win__reset usage-win__stale">오래된 값{observedAt ? ` · ${ago(observedAt, now)} 관측` : ""} · 현재 잔여량이 아니에요</span>}
      {reset && <span className="usage-win__reset">{reset}</span>}
      {remaining && w.resets_at == null && <span className="usage-win__reset">초기화 시각을 공급자가 주지 않았어요</span>}
    </div>
  );
}

function ResetRow({ account, now, onDone }: { account: AccountUsage; now: number; onDone: () => void }) {
  const credits = account.reset_credits;
  const reset = useMutation({
    mutationFn: () => codexReset(account.id),
    onSuccess: (data) => {
      toast({ message: data.message, tone: data.outcome === "reset" ? "success" : "neutral" });
      onDone();
    },
    onError: (e) => toast({ message: errorText(e).message, tone: "danger" }),
  });
  if (!credits) return null;
  const expire = resetText(credits.next_expires_at, now);
  return (
    <div className="usage-reset" data-empty={credits.available === 0 || undefined}>
      <div className="usage-reset__body">
        <span className="usage-reset__title">ChatGPT 재설정 크레딧 {credits.available}개</span>
        <span className="usage-reset__sub">{credits.available > 0 ? (expire ? `${expire} 소멸` : "보유 중") : "남은 크레딧 없음"}</span>
      </div>
      <button
        className="tk-button tk-button--secondary tk-button--sm"
        type="button"
        disabled={credits.available === 0 || reset.isPending}
        onClick={() => reset.mutate()}
      >
        한도 재설정
      </button>
    </div>
  );
}
