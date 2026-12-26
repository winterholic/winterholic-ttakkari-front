import { useEffect, useRef, useState } from "react";
import type React from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { accountUsageCached, accountUsageOne, accountUsageSnapshot, codexReset, qwenUsage, requestUsageRefresh, subscriptionAction } from "../../api/client";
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

  // Modern servers expose a single cached snapshot and durable refresh queue.
  // Keep the old per-card reads only for servers without the V2 endpoint.
  const snapshotKey = ["accounts", "usage", "snapshot"] as const;
  const q = useQuery({
    queryKey: snapshotKey,
    queryFn: async () => {
      const snapshot = await accountUsageSnapshot();
      return snapshot ? { ...snapshot, legacy: false }
        : { accounts: await accountUsageCached(), queue_enabled: false, legacy: true };
    },
    enabled: open && tab === "accounts",
    refetchInterval: (query) => !open || tab !== "accounts" ? false
      : query.state.data?.legacy ? 120_000
      : query.state.data?.accounts.some((a) => a.refreshing) ? 5_000 : 30_000,
  });
  const legacy = q.data?.legacy === true;
  const queueEnabled = q.data?.queue_enabled === true;
  const [expandedSettings, setExpandedSettings] = useState<string | null>(null);
  const qc = useQueryClient();
  const [subscriptionRefreshing, setSubscriptionRefreshing] = useState(new Set<string>());
  const accountIds = (q.data?.accounts ?? []).map((a) => a.id);
  const live = useQueries({
    queries: (legacy ? accountIds : []).map((id) => ({
      queryKey: ["accounts", "usage", "account", id],
      queryFn: () => accountUsageOne(id, false),
      enabled: open && tab === "accounts",
      // 서버가 아직 읽는 중이라고 하면(시간 초과로 마지막 값을 받은 경우) 곧 다시 본다.
      refetchInterval: (query: { state: { data?: AccountUsage } }) => (open && tab === "accounts" ? (query.state.data?.refreshing ? 5_000 : 120_000) : false),
    })),
  });
  const liveById = new Map((legacy ? accountIds : []).map((id, i) => [id, live[i]]));
  const anyFetching = q.isFetching || live.some((l) => l.isFetching) || subscriptionRefreshing.size > 0;
  const pending = !legacy && (q.data?.accounts.some((a) => a.refreshing) ?? false);
  const qwen = useQuery({
    queryKey: ["accounts", "qwen-usage"],
    queryFn: qwenUsage,
    enabled: open && tab === "intake",
    refetchInterval: open && tab === "intake" ? 120_000 : false,
  });
  // 남은 시간 글자를 1분마다 다시 그린다.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, [open]);
  const rows = (q.data?.accounts ?? []).map((a) => mergeUsage(a, liveById.get(a.id)?.data));
  const enqueue = async (ids: string[]) => {
    const requested = [...new Set(ids)].filter((id) => !subscriptionRefreshing.has(id) && !rows.find((row) => row.id === id)?.refreshing);
    if (!queueEnabled || !requested.length) return;
    // The server coalesces concurrent requests; UI state disables repeated clicks.
    setSubscriptionRefreshing((prior) => new Set([...prior, ...requested]));
    try {
      const result = await requestUsageRefresh(requested);
      await qc.cancelQueries({ queryKey: snapshotKey });
      qc.setQueryData<typeof q.data>(snapshotKey, (prior) => prior && ({
        ...prior, accounts: prior.accounts.map((a) => result.accepted.includes(a.id) ? { ...a, refreshing: true } : a),
      }));
      await q.refetch();
    } catch (error) {
      toast({ message: errorText(error).message, tone: "danger" });
    } finally {
      setSubscriptionRefreshing((prior) => new Set([...prior].filter((id) => !requested.includes(id))));
    }
  };
  const refreshAccount = async (id: string) => {
    if (!legacy) {
      await enqueue([id]);
      return;
    }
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
    // Force only this legacy account; keep the normal observer read-only
    // and avoid mutable ref flags that can leak into the next poll.
    if (liveById.get(id)?.isFetching) return;
    try {
      await qc.fetchQuery({
        queryKey: ["accounts", "usage", "account", id],
        queryFn: () => accountUsageOne(id, true),
        staleTime: 0,
        retry: false,
      });
    } catch {
      // Query state already carries the per-account error and retry control.
    }
  };
  const usageWindows = (a: AccountUsage) => a.engine === "antigravity"
    ? a.windows.filter((w) => w.key.startsWith("agy_gemini_models_"))
    : a.windows;
  const usable = (a: AccountUsage, pool: AccountPool) =>
    (legacy || (!a.stale && !a.error && measured(a) && a.login !== "missing" && a.login !== "expired")) &&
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
    <Dialog size="lg" open={open} onClose={() => { setExpandedSettings(null); onClose(); }} title="사용량" id="account-usage">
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
              {tab === "intake" ? (qwen.isFetching ? "불러오는 중" : "") : pending ? "사용량 갱신 중" : anyFetching ? "불러오는 중" : q.dataUpdatedAt ? `${ago(Math.round(Math.max(q.dataUpdatedAt, ...live.map((l) => l.dataUpdatedAt)) / 1000), now)} 목록 조회` : ""}
            </p>
            <button
              className="tk-icon-button tk-icon-button--sm"
              type="button"
              aria-label="새로 고침"
              aria-busy={(tab === "intake" ? qwen.isFetching : anyFetching || pending) || undefined}
              disabled={tab === "accounts" && !q.data}
              onClick={() => {
                if (tab === "intake") { void qwen.refetch(); return; }
                if (legacy) {
                  void q.refetch();
                  accountIds.forEach(refreshAccount);
                } else if (queueEnabled) {
                  void enqueue(rows.filter((a) => a.enabled || a.work_enabled).map((a) => a.id));
                } else { void q.refetch(); }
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
          {q.data && !legacy && !queueEnabled && <p className="usage__note">자동 수집기가 꺼져 있어 마지막 관측값만 표시해요.</p>}

          {!legacy && q.data && open && tab === "accounts" && (
            <CompactUsageAccounts rows={rows} now={now} queueEnabled={queueEnabled}
              busyIds={subscriptionRefreshing} onRefresh={refreshAccount}
              onUpdated={() => { void q.refetch(); }} onNavigate={onClose}
              activeIds={{ personal: groups.find((g) => g.pool === "personal")?.rows.find((a) => usable(a, "personal"))?.id,
                work: groups.find((g) => g.pool === "work")?.rows.find((a) => usable(a, "work"))?.id }} />
          )}
          {legacy && groups.map((g) => {
            const activeId = g.rows.find((a) => usable(a, g.pool))?.id;
            return (
              <section key={g.pool} className="usage__group" aria-label={g.title}>
                {groups.length > 1 && <h3 className="usage__group-title">{g.title}</h3>}
                <ol className="usage__list" aria-label={`${g.title} 사용량`}>
                  {g.rows.map((a) => {
                    const on = g.pool === "work" ? a.work_enabled : a.enabled;
                    const st = statusOf(a, activeId === a.id, g.pool, now);
                    const lq = liveById.get(a.id);
                    const loading = (!!lq && !lq.data && lq.isFetching) || (!legacy && !!a.refreshing && !measured(a));
                    const failed = !!lq && lq.isError && !lq.isFetching;
                    const settingsKey = `${g.pool}:${a.id}`;
                    const settingsOpen = expandedSettings === settingsKey;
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
                              aria-busy={lq?.isFetching || a.refreshing || subscriptionRefreshing.has(a.id) || undefined}
                              disabled={lq?.isFetching || (!legacy && (!queueEnabled || a.refreshing)) || subscriptionRefreshing.has(a.id)}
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
                        {(a.engine === "codex" || a.engine === "antigravity") && (
                          <div className="usage-card__settings">
                            <button type="button" className="tk-button tk-button--secondary tk-button--sm usage-card__settings-toggle"
                              aria-expanded={settingsOpen} aria-label={`${a.name} 자동 관리 상세`}
                              onClick={() => setExpandedSettings(settingsOpen ? null : settingsKey)}>
                              <span aria-hidden="true">{settingsOpen ? "▾" : "▸"}</span> 자동 관리 상세
                            </button>
                            {settingsOpen && open && tab === "accounts" && (
                              <SubscriptionRow engine={a.engine} accountId={a.id} accountName={a.name} accountEnabled={on} active
                                onUpdated={() => { if (legacy) void lq?.refetch(); else void q.refetch(); }} />
                            )}
                          </div>
                        )}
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


const PROVIDERS: { id: AccountUsage["engine"]; label: string }[] = [
  { id: "codex", label: "Codex" }, { id: "claude", label: "Claude" },
  { id: "antigravity", label: "Antigravity" }, { id: "muse", label: "Muse Code" },
  { id: "opencode", label: "OpenCode" }, { id: "copilot", label: "Copilot" },
];

type ViewStatus = "ready" | "limited" | "attention" | "off";
const isOn = (a: AccountUsage, pool: AccountPool) => pool === "work" ? a.work_enabled : a.enabled;
const viewRank = (a: AccountUsage, pool: AccountPool) => pool === "work" ? a.work_rank ?? a.rank : a.rank;
const relevantWindows = (a: AccountUsage) => a.engine === "antigravity"
  ? a.windows.filter((w) => w.key.startsWith("agy_gemini_models_")) : a.windows;
function viewStatus(a: AccountUsage, pool: AccountPool, now: number): ViewStatus {
  if (!isOn(a, pool)) return "off";
  if (a.login === "expired" || a.login === "missing" || a.error || a.stale || a.freshness === "critical" || a.freshness === "delayed" || a.execution_enabled === false ||
      !measured(a) || (a.engine === "claude" && a.login !== "ok")) return "attention";
  const valid = relevantWindows(a).filter((w) => w.state !== "unavailable" && (!w.resets_at || w.resets_at * 1000 > now));
  if (a.cooldown_seconds > 0 || a.remaining_to_limit_percent === 0 || valid.some((w) => w.percent >= 100)) return "limited";
  if (!valid.length && !Object.keys(a.quota_unlimited ?? {}).length) return "attention";
  return "ready";
}
function pressure(a: AccountUsage, now: number): number {
  const values = relevantWindows(a).filter((w) => w.state !== "unavailable" && (!w.resets_at || w.resets_at * 1000 > now)).map((w) => w.percent);
  return a.stale || a.error || !values.length ? Infinity : Math.max(...values);
}
function nextReset(a: AccountUsage, now: number): number {
  return Math.min(Infinity, ...a.windows.filter((w) => w.state !== "unavailable" && w.resets_at != null && w.resets_at * 1000 > now).map((w) => w.resets_at!));
}
function compactWindows(a: AccountUsage): UsageWindow[] {
  const preferred = relevantWindows(a);
  return preferred.length ? preferred.slice(0, 2) : a.windows.slice(0, 2);
}

function CompactUsageAccounts({ rows, now, queueEnabled, busyIds, onRefresh, onUpdated, onNavigate, activeIds }: {
  rows: AccountUsage[]; now: number; queueEnabled: boolean; busyIds: Set<string>;
  onRefresh: (id: string) => void; onUpdated: () => void; onNavigate: () => void; activeIds: Partial<Record<AccountPool, string | undefined>>;
}) {
  const [pool, setPool] = useState<AccountPool>("personal");
  const [provider, setProvider] = useState("all");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("rank");
  const [showOff, setShowOff] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const detailRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const inPool = rows.filter((a) => pool === "personal" || a.work_rank != null);
  const counts = { ready: 0, limited: 0, attention: 0, off: 0 };
  inPool.forEach((a) => { counts[viewStatus(a, pool, now)]++; });
  const delayed = inPool.filter((a) => isOn(a, pool) && (a.freshness === "delayed" || a.freshness === "critical")).length;
  const critical = inPool.filter((a) => isOn(a, pool) && a.freshness === "critical").length;
  const waitingRetry = inPool.filter((a) => isOn(a, pool) && (a.collection?.retry_not_before ?? 0) > now / 1000).length;
  const term = search.trim().toLocaleLowerCase();
  const visible = inPool.filter((a) => {
    const state = viewStatus(a, pool, now);
    return (provider === "all" || a.engine === provider) &&
      (!term || [a.name, a.plan ?? "", a.engine].some((x) => x.toLocaleLowerCase().includes(term))) &&
      (status === "all" || state === status) && (showOff || status === "off" || state !== "off");
  });
  const compare = (a: AccountUsage, b: AccountUsage) => {
    const diff = sort === "remaining" ? pressure(a, now) - pressure(b, now)
      : sort === "reset" ? nextReset(a, now) - nextReset(b, now) : 0;
    return (Number.isNaN(diff) ? 0 : diff) || viewRank(a, pool) - viewRank(b, pool);
  };
  const selected = visible.find((a) => a.id === selectedId);
  const closeDetail = () => {
    setSelectedId(null);
    setSettingsOpen(false);
    openerRef.current?.focus();
  };
  useEffect(() => {
    if (!selectedId) return;
    if (detailRef.current) {
      detailRef.current.focus({ preventScroll: true });
      detailRef.current.scrollIntoView?.({ block: "nearest" });
    }
  }, [selectedId]);
  const changePool = (value: AccountPool) => {
    setPool(value); setSelectedId(null); setSettingsOpen(false);
  };
  return <div className="usage-compact">
    <div className="usage-compact__scope" role="group" aria-label="계정 모드">
      {(["personal", "work"] as const).map((mode) => <button key={mode} type="button"
        className="tk-button tk-button--secondary tk-button--sm" aria-pressed={pool === mode}
        onClick={() => changePool(mode)}>{mode === "personal" ? "개인" : "회사"} 계정 ({mode === "personal" ? rows.length : rows.filter((a) => a.work_rank != null).length})</button>)}
    </div>
    <div className="usage-compact__summary" role="group" aria-label="계정 상태 요약">
      {([{ key: "ready", label: "사용 가능" }, { key: "limited", label: "한도 대기" },
        { key: "attention", label: "확인 필요" }, { key: "off", label: "꺼짐" }] as const).map((item) =>
        <button key={item.key} className="usage-compact__metric" type="button" aria-pressed={status === item.key}
          onClick={() => { setStatus(status === item.key ? "all" : item.key); setSelectedId(null); setSettingsOpen(false); }}>
          <span>{item.label}</span><strong>{counts[item.key]}</strong>
        </button>)}
    </div>
    {(delayed > 0 || waitingRetry > 0) && <div className="usage-compact__health" role="status">
      <span>{delayed > 0 ? `갱신 지연 ${delayed}개${critical ? ` (24시간 이상 ${critical}개)` : ""}` : ""}{delayed && waitingRetry ? " · " : ""}{waitingRetry > 0 ? `공급자 재시도 대기 ${waitingRetry}개` : ""}</span>
      <button type="button" className="tk-button tk-button--secondary tk-button--sm" onClick={() => { setStatus("attention"); setProvider("all"); setSearch(""); setSelectedId(null); setSettingsOpen(false); }}>문제 계정 보기</button>
    </div>}
    <div className="usage-compact__filters">
      <label>계정 검색<input className="tk-input" type="search" value={search} placeholder="계정 이름, 요금제" onChange={(e) => { setSearch(e.target.value); setSelectedId(null); setSettingsOpen(false); }} /></label>
      <label>공급자<select className="tk-input" value={provider} onChange={(e) => { setProvider(e.target.value); setSelectedId(null); setSettingsOpen(false); }}>
        <option value="all">전체 공급자</option>{PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select></label>
      <label>보기 정렬<select className="tk-input" value={sort} onChange={(e) => setSort(e.target.value)}>
        <option value="rank">배정 우선순위</option><option value="remaining">잔여량 많은 순</option><option value="reset">초기화 임박순</option>
      </select></label>
    </div>
    <div className="usage-compact__scope">
      <label className="usage-compact__checkbox"><input type="checkbox" checked={showOff || status === "off"}
        onChange={(e) => { setShowOff(e.target.checked); if (!e.target.checked && status === "off") setStatus("all"); }} /> 비활성 계정 표시</label>
      <span className="usage__note">{visible.length} / {inPool.length}개 · 보기 정렬은 배정 순서를 바꾸지 않아요.</span>
      {status !== "all" && <button className="tk-button tk-button--secondary tk-button--sm" type="button" onClick={() => setStatus("all")}>상태 필터 해제</button>}
    </div>
    {!visible.length && <p className="usage__note" role="status">조건에 맞는 계정이 없어요.</p>}
    <div className="usage-compact__layout" data-detail={!!selected || undefined}>
      <div className="usage-compact__groups">
        {PROVIDERS.map((p) => {
          const accounts = visible.filter((a) => a.engine === p.id).sort(compare);
          if (!accounts.length) return null;
          return <section className="usage__group" key={p.id} aria-label={p.label + " 계정"}>
            <h3 className="usage__group-title">{p.label} <span className="usage__note">{accounts.length}개</span></h3>
            <ol className="usage-compact__list" aria-label={p.label + " 사용량"}>
              {accounts.map((a) => {
                const state = viewStatus(a, pool, now);
                const st = statusOf(a, activeIds[pool] === a.id, pool);
                const text = state === "attention" && (a.login === "expired" || a.login === "missing") ? "로그인 필요"
                  : state === "attention" && (st.tone === "success" || st.tone === "info") ? "확인 필요" : st.text;
                const busy = !!a.refreshing || busyIds.has(a.id);
                const retrying = (a.collection?.retry_not_before ?? 0) > now / 1000;
                const windows = compactWindows(a);
                return <li key={a.id} className="usage-compact__row" aria-label={a.name + " 사용량"} data-selected={selected?.id === a.id || undefined}>
                  <div className="usage-compact__head">
                    <span className="usage-card__rank" aria-label={viewRank(a, pool) + "순위"}>{viewRank(a, pool)}</span>
                    <div className="usage-card__title"><span className="usage-card__name">{a.name}</span>
                      <span className="usage-card__sub">{a.plan || p.label}{a.work_rank != null && pool === "personal" ? " · 회사 겸용" : ""}</span></div>
                    <span className={"tk-badge" + (state === "attention" || state === "limited" ? " tk-badge--warning" : state === "ready" ? " tk-badge--success" : "")}>{retrying ? "재시도 대기" : busy ? "갱신 중" : text}</span>
                    <button className="tk-icon-button tk-icon-button--sm usage-card__refresh" type="button"
                      aria-label={a.name + " 사용량 새로고침"} disabled={!queueEnabled || busy} aria-busy={busy || undefined}
                      onClick={() => onRefresh(a.id)}><Icon name="retry" /></button>
                    <button className="tk-button tk-button--secondary tk-button--sm" type="button"
                      aria-label={a.name + " 사용량 상세"} aria-expanded={selected?.id === a.id}
                      onClick={(e) => { if (selected?.id === a.id) closeDetail(); else {
                        openerRef.current = e.currentTarget; setSelectedId(a.id); setSettingsOpen(false);
                      } }}>상세</button>
                  </div>
                  <div className="usage-compact__windows">
                    {windows.map((w) => <CompactWindow key={w.key} w={w} now={now} stale={a.stale || !!a.error}
                      remaining={a.engine === "antigravity" || a.source === "copilot_sdk"} />)}
                    {!windows.length && <span className="usage__note">{Object.keys(a.quota_unlimited ?? {}).length ? "무제한 한도 있음" : "사용량 미관측"}</span>}
                  </div>
                  <div className="usage-compact__foot"><span>{a.updated_at ? "관측 " + ago(a.updated_at, now) : "관측 없음"}</span>
                    {a.windows.length > windows.length && <span>외 {a.windows.length - windows.length}개 한도</span>}
                    {a.freshness === "critical" && <span className="usage-compact__critical">24시간 이상 미갱신</span>}
                    {a.freshness === "delayed" && <span>2시간 이상 미갱신</span>}
                    {retrying && <span>공급자 제한 적용 중</span>}
                    {state === "attention" && <span>상세에서 확인</span>}</div>
                </li>;
              })}
            </ol>
          </section>;
        })}
      </div>
      {selected && <aside ref={detailRef} tabIndex={-1} className="usage-compact__detail" aria-label={selected.name + " 상세 정보"}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeDetail(); } }}>
        <div className="usage-compact__head"><strong className="usage-card__name">{selected.name}</strong>
          <button className="tk-icon-button tk-icon-button--sm" type="button" aria-label="계정 상세 닫기" onClick={closeDetail}><Icon name="x" /></button></div>
        <p className="usage__note">{selected.plan || selected.engine} · {pool === "personal" ? "개인" : "회사"} {viewRank(selected, pool)}순위</p>
        <p className="usage__note">인증: {selected.login === "ok" ? "정상" : selected.login === "expired" || selected.login === "missing" ? "로그인 필요" : "미확인"} · 계정 상한 {selected.max_used_percent}%</p>
        {selected.execution_enabled === false && <p className="usage__note">실행 검증 전</p>}
        <p className="usage__note">{selected.updated_at ? "마지막 관측 " + ago(selected.updated_at, now) : "관측 없음"}{selected.stale ? " · 오래된 값" : ""}</p>
        {selected.error && <p className="usage__note usage__note--error" role="alert">{selected.error}</p>}
        {selected.source && <p className="usage__note">{SOURCE[selected.source] ?? selected.source}</p>}
        <CollectionDiagnostics account={selected} now={now} />
        <div className="usage-card__windows">{selected.windows.map((w) => <WindowRow key={w.key}
          w={w.resets_at && w.resets_at * 1000 <= now ? { ...w, state: "unavailable" } : (selected.stale || selected.error) && w.state !== "unavailable" ? { ...w, state: "stale" } : w}
          now={now} observedAt={selected.updated_at} remaining={selected.engine === "antigravity" || selected.source === "copilot_sdk"} />)}</div>
        {Object.entries(selected.quota_unlimited ?? {}).map(([key, label]) => <p className="usage__note" key={key}>{label} · 무제한{selected.stale ? " · 마지막 관측값" : ""}</p>)}
        {selected.engine === "antigravity" && <p className="usage__note">AI 크레딧 잔액: {selected.credits_balance == null ? selected.credits_error ?? "미측정" : selected.credits_balance + " 크레딧"}</p>}
        {selected.engine === "codex" && selected.reset_credits && <ResetRow account={selected} now={now} onDone={() => onRefresh(selected.id)} />}
        {(selected.engine === "codex" || selected.engine === "antigravity") && <>
          <button type="button" className="tk-button tk-button--secondary tk-button--sm" aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen(!settingsOpen)}>자동 관리 상세</button>
          {settingsOpen && <SubscriptionRow key={selected.id} accountId={selected.id} accountName={selected.name}
            engine={selected.engine} accountEnabled={selected.enabled || selected.work_enabled} onUpdated={onUpdated} />}
        </>}
        <Link to="/accounts#accounts" onClick={onNavigate}>계정 및 인증 설정</Link>
      </aside>}
    </div>
  </div>;
}


const HEALTH_LABELS: Record<string, string> = { ok: "정상 수집", auth: "인증 확인 필요", rate_limit: "공급자 요청 제한", timeout: "시간 초과", unobserved: "미관측", error: "수집 실패" };
function CollectionDiagnostics({ account, now }: { account: AccountUsage; now: number }) {
  const h = account.collection;
  if (!h) return <p className="usage__note">수집 진단 기록 없음</p>;
  const stamp = (value: number | null) => value ? new Date(value * 1000).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) + " KST" : "미정";
  return <details className="usage-compact__diagnostics">
    <summary>수집 진단 · {h.outcome ? HEALTH_LABELS[h.outcome] ?? "확인 필요" : "미확인"}</summary>
    <dl className="subscription__dates">
      <div><dt>마지막 수집 시도</dt><dd>{stamp(h.last_attempt_at)}</dd></div>
      <div><dt>마지막 성공</dt><dd>{stamp(h.last_success_at)}</dd></div>
      <div><dt>다음 수집 예정</dt><dd>{stamp(h.next_due_at)}</dd></div>
      <div><dt>연속 실패</dt><dd>{h.consecutive_failures}회</dd></div>
      <div><dt>최근 처리 시간</dt><dd>{h.duration_ms == null ? "미측정" : (h.duration_ms / 1000).toFixed(1) + "초"}</dd></div>
      {(h.retry_not_before ?? 0) > now / 1000 && <div><dt>공급자 재시도 가능 시각</dt><dd>{stamp(h.retry_not_before)}</dd></div>}
    </dl>
    <p className="usage__note">수집 일정은 예상 시각이며, 사용량은 실제 관측값만 표시해요.</p>
  </details>;
}

function CompactWindow({ w, now, stale, remaining }: { w: UsageWindow; now: number; stale: boolean; remaining: boolean }) {
  const unavailable = w.state === "unavailable" || (w.resets_at != null && w.resets_at * 1000 <= now);
  const old = stale || w.state === "stale";
  const percent = Math.max(0, Math.min(100, w.percent));
  return <div className="usage-compact__window" data-stale={old || undefined}>
    <div className="usage-compact__window-label"><span>{w.label}</span>
      <strong>{unavailable ? "미확인" : remaining ? (w.remaining_percent?.toFixed(1) ?? 100 - percent) + "% 남음" : percent + "%"}</strong></div>
    {!unavailable && <span className={"tk-progress" + (level(percent) === "danger" ? " tk-progress--danger" : level(percent) === "warn" ? " tk-progress--warning" : "")}
      role="progressbar" aria-label={w.label + " 사용량" + (old ? " (과거 관측)" : "")} aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round(percent)} style={{ "--tk-progress": percent / 100 } as React.CSSProperties} />}
    {old && !unavailable && <span className="usage__note">과거 관측</span>}
  </div>;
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
