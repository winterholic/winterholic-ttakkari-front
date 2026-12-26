import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { ApiError, checkAccountLogin, checkAntigravityAccount, checkCopilotAccount, checkOpencodeAccount, clearAccountCooldown, createAccount, deleteAccount, getAccountStatus, listAccounts, patchAccount, reorderAccounts } from "../../api/client";
import type { AccountEngine, AccountOut, AccountPool } from "../../api/types";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/Icon";
import { Select } from "../../ui/Select";
import { SortableList } from "../../ui/SortableList";
import { applyOrder, isOn, modeRows } from "./mode";
import { OverrideBanner, OverrideDialog } from "./OverrideDialog";
import { OrderButtons } from "./OrderButtons";
import { toast } from "../../ui/toastStore";
import { errorText } from "../viewer/api";
import { ErrorState, ListSkeleton } from "../viewer/screenStates";
import { BreakableText } from "../../ui/BreakableText";
import { AuthDetails, AuthSummaryLines, ReauthPanel, copyLoginCommand } from "./AccountAuth";
import { authView } from "./authState";
import { useNow } from "./useNow";

export const ACCOUNTS_KEY = ["accounts"] as const;

const ENGINE_LABEL: Record<AccountEngine, string> = {
  claude: "Claude Code",
  codex: "Codex",
  antigravity: "Antigravity CLI",
  muse: "Muse Code",
  opencode: "OpenCode (GitHub Copilot)",
  copilot: "GitHub Copilot CLI",
};
const ENGINE_OPTIONS = [
  { value: "claude" as const, label: "Claude Code" },
  { value: "codex" as const, label: "Codex" },
  { value: "antigravity" as const, label: "Antigravity CLI · Gemini 3.8 Flash" },
  { value: "muse" as const, label: "Muse Code · 구독 모델 · 운영 검증 전" },
  { value: "opencode" as const, label: "OpenCode · GitHub Copilot" },
  { value: "copilot" as const, label: "GitHub Copilot CLI · 공식 CLI" },
];

function errMessage(e: unknown): string {
  if (e instanceof ApiError) return e.errors?.map((x) => x.msg.replace(/^Value error, /, "")).join(" ") || e.message;
  return errorText(e).message;
}

const AGY_STATE_TEXT: Record<string, string> = {
  setup_required: "설정 필요 · 로그인 전",
  auth_required: "로그인 필요",
  auth_expired: "로그인 만료 · 다시 로그인 필요",
  isolation_unverified: "격리 확인 대기",
  keychain_locked: "전용 키체인 잠김",
  keychain_mismatch: "키체인 격리 불일치",
  identity_mismatch: "다른 Google 계정으로 로그인됨",
  identity_duplicate: "이미 등록된 Google 계정",
  identity_unobserved: "로그인 계정 확인 불가",
  keychain_unavailable: "전용 키체인 사용 불가",
  invalid_profile: "프로필 손상",
  unsafe_path: "프로필 경로 위험",
};

const OPENCODE_STATE_TEXT: Record<string, string> = {
  setup_required: "로그인 필요 · 터미널 명령 실행",
  authenticated: "GitHub Copilot 인증됨",
  auth_expired: "인증 만료 · 다시 로그인 필요",
  unknown: "상태 미확인",
};

const COPILOT_STATE_TEXT: Record<string, string> = {
  setup_required: "로그인 필요 · 터미널 명령 실행",
  authenticated: "GitHub Copilot 인증됨",
  auth_expired: "인증 만료 · 다시 로그인 필요",
  unknown: "상태 미확인",
};

/** 정규화된 auth 로 상태를 말하는 엔진. 나머지(Copilot·OpenCode·전용 HOME Antigravity)는 엔진별 세부 상태 문구가 더 구체적이라 그것을 쓴다. */
const usesAuthLabel = (a: AccountOut) => a.engine === "claude" || a.engine === "codex" || a.engine === "muse" || (a.engine === "antigravity" && !a.isolation_mode);

/** 터미널 로그인 → 확인으로 재인증할 수 있는 계정(서버 login/begin·check 지원 범위). */
const reauthSupported = (a: AccountOut) => a.engine === "claude" || a.engine === "codex" || (a.engine === "antigravity" && !a.config_dir && !a.isolation_mode);

function loginText(a: AccountOut, now: number): string {
  const v = authView(a, now);
  if (v && usesAuthLabel(a)) {
    if (!v.ok) return v.label;
    return a.login_label ?? v.auth?.principal ?? "로그인됨";
  }
  if (a.engine === "copilot") {
    if (a.login === "ok" || a.auth_state === "authenticated") return a.login_label ? `GitHub Copilot (${a.login_label})` : "GitHub Copilot 인증됨";
    return COPILOT_STATE_TEXT[a.auth_state ?? ""] ?? "로그인 필요";
  }
  if (a.engine === "opencode") {
    if (a.login === "ok" || a.auth_state === "authenticated") return a.login_label ? `GitHub Copilot (${a.login_label})` : "GitHub Copilot 인증됨";
    return OPENCODE_STATE_TEXT[a.auth_state ?? ""] ?? "로그인 필요";
  }
  if (a.isolation_mode && a.login !== "ok") return AGY_STATE_TEXT[a.auth_state ?? ""] ?? "로그인 상태 미확인";
  if (a.login === "ok") return a.login_label ? a.login_label : "로그인됨";
  if (a.login === "expired") return "로그인 만료 · 다시 로그인 필요";
  if (a.engine === "antigravity") return "로그인 상태 미확인";
  return "로그인 필요";
}

/** 정규화된 auth 가 없는 계정(구버전 백엔드·Muse)의 로그인 안내. 브라우저 인증이라 Mac Studio 에서 한 번은 직접 해야 한다. */
function LoginHint({ engine, command, account, onChecked }: { engine: AccountEngine; command: string; account?: AccountOut; onChecked?: (a: AccountOut) => void }) {
  const qc = useQueryClient();
  const now = useNow(30_000);
  const check = useMutation({
    mutationFn: () => checkAccountLogin(account!.id),
    onSuccess: (a) => {
      onChecked?.(a);
      void qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
      const v = authView(a, Date.now());
      if (v && !v.ok) {
        toast({ message: v.message, tone: "danger" });
      } else {
        toast((engine === "antigravity" ? a.login !== "expired" : a.login === "ok") ? { message: `${a.name} 로그인을 확인했어요.` } : { message: engine === "antigravity" ? "아직 로그인이 확인되지 않았어요. 터미널에서 agy 로 다시 로그인했는지 확인해 주세요." : "아직 로그인이 확인되지 않았어요. 터미널의 로그인 절차를 확인해 주세요.", tone: "danger" });
      }
    },
    onError: () => toast({ message: "로그인 확인에 실패했어요. 잠시 뒤 다시 눌러 주세요.", tone: "danger" }),
  });
  return (
    <span className="account-login">
      <span>{engine === "claude" ? "Mac Studio 터미널에서 이 명령을 실행해 브라우저 로그인을 완료해 주세요. CLI가 /login 을 안내하는 경우에만 직접 입력하세요." : engine === "antigravity" ? (account?.login === "expired" ? "Antigravity 로그인이 만료됐어요. Mac Studio 터미널에서 agy 를 실행해 다시 로그인하고 종료한 뒤 아래 버튼을 눌러 주세요." : "Antigravity CLI는 로그인 상태를 미리 읽을 수 없어요. 이미 로그인한 단일 agy 계정을 연결합니다.") : engine === "opencode" ? "Mac Studio 터미널에서 이 명령을 실행해 GitHub Copilot 계정으로 로그인해요." : "Mac Studio 터미널에서 이 명령을 실행해 로그인해요."}</span>
      <span className="account-login__row">
        <code className="tk-mono">{command}</code>
        <button className="tk-button tk-button--xs" type="button" onClick={() => copyLoginCommand(command)}>
          <Icon name="copy" />
          복사
        </button>
      </span>
      {account && (engine === "claude" || engine === "codex" || engine === "antigravity") && <span className="account-login__row">
        <button className="tk-button tk-button--xs" type="button" disabled={check.isPending} aria-label={`${account.name} 로그인 다시 확인`} onClick={() => check.mutate()}>
          <Icon name="retry" />
          {check.isPending ? "확인 중…" : "로그인 완료, 다시 확인"}
        </button>
      </span>}
      {check.error && <span className="tk-error" role="alert">{errMessage(check.error)}</span>}
      {check.data && (() => {
        const v = authView(check.data, now);
        return v && !v.ok ? <span className="account-row__warn" role="status">{v.message}{check.data.auth_error ? ` (${check.data.auth_error})` : ""}</span> : null;
      })()}
    </span>
  );
}

/** GitHub Copilot CLI 계정. 터미널 로그인 뒤 확인 버튼을 눌러 인증을 확인한다. */
function CopilotSetup({ account, onChecked }: { account: AccountOut; onChecked: (a: AccountOut) => void }) {
  const qc = useQueryClient();
  const check = useMutation({
    mutationFn: () => checkCopilotAccount(account.id),
    onSuccess: (a) => {
      onChecked(a);
      void qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
      toast(a.auth_state === "authenticated"
        ? { message: `${a.name} GitHub Copilot 로그인을 확인했어요.` }
        : { message: a.auth_state === "auth_expired" ? "인증이 만료됐어요. 다시 로그인해 주세요." : "인증을 확인하지 못했어요. 마지막 오류를 확인해 주세요.", tone: "danger" });
    },
  });
  return (
    <span className="account-login">
      <span>{account.isolation_mode === "system_default"
        ? "Mac Studio에 이미 로그인했다면 인증 확인을 먼저 눌러 주세요. 다시 로그인할 때 아래 명령을 사용해요."
        : "1. Mac Studio 터미널에서 아래 명령을 실행해 GitHub Copilot 인증을 진행해요."}</span>
      <span className="account-login__row">
        <code className="tk-mono">{account.login_command}</code>
        <button className="tk-button tk-button--xs" type="button" onClick={() => copyLoginCommand(account.login_command ?? "")}>
          <Icon name="copy" />
          복사
        </button>
      </span>
      <span>로그인 명령을 실행했다면 github.com/login/device에서 코드를 승인한 뒤 확인해 주세요. 인증 확인은 짧은 모델 응답을 요청하며 구독 사용량이 소모될 수 있어요.</span>
      <div className="account-login__row">
        <button className="tk-button tk-button--xs tk-button--primary" type="button" aria-busy={check.isPending || undefined}
          disabled={check.isPending} onClick={() => check.mutate()}>
          인증 확인
        </button>
      </div>
      {check.error && <span className="tk-error" role="alert">{errMessage(check.error)}</span>}
      {!check.error && account.auth_error && <span className="account-row__warn">마지막 오류: {account.auth_error}</span>}
    </span>
  );
}

/** 전용 격리 홈을 쓰는 OpenCode 추가 계정. 터미널 로그인 뒤 확인 버튼을 눌러 인증을 확인한다. */
function OpencodeSetup({ account, onChecked }: { account: AccountOut; onChecked: (a: AccountOut) => void }) {
  const qc = useQueryClient();
  const check = useMutation({
    mutationFn: () => checkOpencodeAccount(account.id),
    onSuccess: (a) => {
      onChecked(a);
      void qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
      toast({ message: `${a.name} GitHub Copilot 로그인을 확인했어요.` });
    },
  });
  return (
    <span className="account-login">
      <span>1. Mac Studio 터미널에서 아래 명령을 실행해 GitHub Copilot 인증을 진행해요.</span>
      <span className="account-login__row">
        <code className="tk-mono">{account.login_command}</code>
        <button className="tk-button tk-button--xs" type="button" onClick={() => copyLoginCommand(account.login_command ?? "")}>
          <Icon name="copy" />
          복사
        </button>
      </span>
      <span>2. 터미널에 표시된 코드(User Code)를 브라우저(github.com/login/device)에 입력하고 승인한 뒤, 아래 확인 버튼을 눌러요.</span>
      <div className="account-login__row">
        <button className="tk-button tk-button--xs tk-button--primary" type="button" aria-busy={check.isPending || undefined}
          onClick={() => check.mutate()}>
          인증 확인
        </button>
      </div>
      {check.error && <span className="tk-error" role="alert">{errMessage(check.error)}</span>}
      {!check.error && account.auth_error && <span className="account-row__warn">마지막 오류: {account.auth_error}</span>}
    </span>
  );
}

/** 전용 HOME 을 쓰는 Antigravity 추가 계정. 터미널 로그인 뒤 사용자가 로그인한 Google 계정을 입력해 격리를 확인해야 실행에 배정된다. */
function AntigravitySetup({ account, onChecked }: { account: AccountOut; onChecked: (a: AccountOut) => void }) {
  const id = useId();
  const [principal, setPrincipal] = useState("");
  const check = useMutation({
    mutationFn: () => checkAntigravityAccount(account.id, { principal: principal.trim(), confirm: true }),
    onSuccess: (a) => {
      onChecked(a);
      toast({ message: `${a.name} 로그인을 확인했어요. 이제 작업에 배정돼요.` });
    },
  });
  return (
    <span className="account-login">
      <span>1. Mac Studio 터미널에서 아래 명령을 실행해 이 계정 전용 보관함으로 agy 에 로그인하고, 끝나면 agy 를 종료해요. 기존 계정의 로그인은 바뀌지 않아요.</span>
      <span className="account-login__row">
        <code className="tk-mono">{account.login_command}</code>
        <button className="tk-button tk-button--xs" type="button" onClick={() => copyLoginCommand(account.login_command ?? "")}>
          <Icon name="copy" />
          복사
        </button>
      </span>
      <span>2. 방금 로그인한 Google 계정을 적고 확인해요. 따까리는 토큰을 읽지 않아서 이 값은 직접 적어야 해요.</span>
      <form
        className="account-login__row"
        onSubmit={(e) => {
          e.preventDefault();
          if (principal.trim() && !check.isPending) check.mutate();
        }}
      >
        <label className="tk-label" htmlFor={`${id}-principal`}>로그인한 Google 계정</label>
        <input id={`${id}-principal`} className="tk-input" type="email" value={principal} maxLength={254}
          onChange={(e) => setPrincipal(e.target.value)} placeholder="name@gmail.com" />
        <button className="tk-button tk-button--xs" type="submit" aria-busy={check.isPending || undefined}
          aria-disabled={!principal.trim() || undefined}>
          로그인 확인
        </button>
      </form>
      {check.error && <span className="tk-error" role="alert">{errMessage(check.error)}</span>}
      {!check.error && account.auth_error && <span className="account-row__warn">마지막 오류: {account.auth_error}</span>}
    </span>
  );
}

function minutes(sec: number): string {
  return sec >= 60 ? `${Math.ceil(sec / 60)}분` : `${sec}초`;
}

/**
 * 설정 > 계정. 개인 계정·회사 계정 두 섹션이다(ADR 0006).
 * 계정은 개인 계정에서만 추가·삭제하고, 그중 회사 모드에도 쓸 계정을 골라 회사 계정에 들인다.
 * 켜기·순서·임시 순서는 개인과 회사가 서로 독립이다(같은 계정을 개인에선 끄고 회사에선 켤 수 있다).
 */
export function AccountsSection() {
  const q = useQuery({ queryKey: ACCOUNTS_KEY, queryFn: ({ signal }) => listAccounts(signal), staleTime: 30_000, refetchInterval: 30_000 });
  return (
    <>
      <AccountModeSection pool="personal" q={q} />
      <AccountModeSection pool="work" q={q} />
    </>
  );
}

/** 로그인·재인증 모달 본문. 로그인돼 있어도 다시 인증할 수 있어야 해서 상태와 무관하게 엔진별 절차를 보여 준다. */
function AccountLoginPanel({ account, onChecked }: { account: AccountOut; onChecked: (a: AccountOut) => void }) {
  const q = useQuery({
    queryKey: ["account-status", account.id],
    queryFn: ({ signal }) => getAccountStatus(account.id, signal),
    enabled: account.status_pending === true,
    staleTime: 30_000,
    retry: false,
  });
  const now = useNow(30_000);
  const a = account.status_pending ? { ...account, ...q.data } : account;
  const command = a.login_command;
  const view = authView(a, now);
  const reauth = !!a.auth && reauthSupported(a);
  // 이미 시작한 재로그인(명령)을 이어서 보이려고 상태 조회가 끝난 뒤에 그린다.
  const statusReady = !account.status_pending || !!q.data || q.isError;
  return (
    <div className="account-login-panel">
      <span className={view ? (view.ok ? "tk-list__meta" : "tk-list__meta account-row__warn") : a.login === "ok" ? "tk-list__meta" : "tk-list__meta account-row__warn"} role="status">{loginText(a, now)}</span>
      {view && !view.ok && <span className="tk-list__meta">{view.message}</span>}
      {view && <AuthDetails view={view} now={now} />}
      {reauth ? (statusReady ? <ReauthPanel account={a} onAccount={onChecked} /> : <span className="tk-list__meta">로그인 상태를 불러오는 중</span>)
        : !command ? <span className="tk-list__meta">{q.isError ? "로그인 명령을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요." : "로그인 명령을 불러오는 중"}</span>
        : a.isolation_mode === "managed_home_keychain" ? <AntigravitySetup account={a} onChecked={onChecked} />
        : a.engine === "opencode" ? <OpencodeSetup account={a} onChecked={onChecked} />
        : a.engine === "copilot" ? <CopilotSetup account={a} onChecked={onChecked} />
        : <LoginHint engine={a.engine} command={command} account={a} onChecked={onChecked} />}
    </div>
  );
}

/** Shared status cache, independent errors and only one poller per account (personal mode). */
function AccountIdentity({ account, onRelogin, onChecked, poll }: { account: AccountOut; onRelogin: () => void; onChecked: (a: AccountOut) => void; poll: boolean }) {
  const q = useQuery({
    queryKey: ["account-status", account.id],
    queryFn: ({ signal }) => getAccountStatus(account.id, signal),
    enabled: account.status_pending === true,
    staleTime: 30_000,
    refetchInterval: poll ? 30_000 : false,
    retry: false,
  });
  // 판정 불가(unknown)는 재로그인이 아니라 공식 CLI 로 지금 다시 확인하는 것이 먼저다.
  const recheck = useMutation({ mutationFn: () => checkAccountLogin(account.id), onSuccess: onChecked });
  const now = useNow(30_000);
  const a = account.status_pending ? { ...account, ...q.data } : account;
  if (account.status_pending && !q.data) {
    return <span className="tk-list__meta" role="status">
      {q.isError ? <>
        <span className="account-row__warn">로그인 상태를 확인하지 못했어요.</span>
        <button className="tk-button tk-button--xs" type="button" aria-label={`${a.name} 상태 다시 확인`} onClick={() => void q.refetch()}>다시 확인</button>
      </> : <span>로그인 상태 확인 중</span>}
    </span>;
  }
  const view = authView(a, now);
  const tone = view ? view.tone : a.login === "ok" ? "success" : "warning";
  const undecided = view?.state === "unknown" && !view.maintenance;
  const needsLogin = view ? !view.ok && !undecided : a.login !== "ok";
  return <>
    <span className="tk-list__meta"><span className={tone === "success" ? "account-state account-state--ok" : tone === "warning" ? "account-state account-row__warn" : "account-state account-state--neutral"}>{loginText(a, now)}</span></span>
    {view && <AuthSummaryLines view={view} now={now} />}
    {account.status_pending && q.isError && <span className="tk-list__meta">
      <span className="account-row__warn">상태 갱신 실패 · 마지막 확인값</span>
      <button className="tk-button tk-button--xs" type="button" aria-label={`${a.name} 상태 다시 확인`} onClick={() => void q.refetch()}>다시 확인</button>
    </span>}
    {recheck.error && <span className="tk-error" role="alert">{errMessage(recheck.error)}</span>}
    {undecided && reauthSupported(a) && (
      <button className="tk-button tk-button--xs account-auth__action" type="button" aria-label={`${a.name} 로그인 상태 지금 확인`} aria-busy={recheck.isPending || undefined} disabled={recheck.isPending} onClick={() => recheck.mutate()}>
        <Icon name="retry" />
        {recheck.isPending ? "확인 중…" : "지금 확인"}
      </button>
    )}
    {needsLogin && (
      <button className="tk-button tk-button--xs account-auth__action" type="button" aria-label={`${a.name} 재로그인`} onClick={onRelogin}>
        <Icon name="retry" />
        재로그인
      </button>
    )}
  </>;
}

const MODE_TEXT: Record<AccountPool, { title: string; lead: string; help: string[]; empty: string }> = {
  personal: {
    title: "개인 계정",
    lead: "채팅 탭에서 시킨 일에 써요. 위에서부터 차례로 쓰고, 한도에 걸리면 다음 계정으로 넘어가요.",
    help: [
      "채팅 탭에서 시킨 일이 써요. 계정을 추가하고 삭제하는 곳은 여기뿐이에요. 손잡이를 끌어 순서를 바꾸고, 위에서부터 차례로 써요. 사용량 한도에 걸리면 그 계정은 잠시 쉬고 다음 계정으로 이어서 해요(Claude Code 가 다 막히면 Codex 까지).",
      "회사 업무에도 쓸 계정은 ⋮ 메뉴의 「회사 계정에 넣기」로 골라요. 켜기·순서는 개인 계정과 회사 계정이 따로예요.",
    ],
    empty: "개인 계정이 없어요.",
  },
  work: {
    title: "회사 계정",
    lead: "회사 업무 탭에서 시킨 일에만 써요. 개인 계정에서 고른 계정만 보여요.",
    help: [
      "회사 업무 탭에서 시킨 일만 써요(작업 세션·결과 보고까지). 개인 계정에서 고른 계정만 보이고, 켜기·순서·임시 순서는 개인 계정과 따로예요. 계정을 넣고 빼는 건 개인 계정의 ⋮ 메뉴에서 해요.",
    ],
    empty: "회사 계정이 없어요. 개인 계정의 ⋮ 메뉴에서 「회사 계정에 넣기」로 골라요.",
  },
};

/** 한 모드(개인·회사)의 계정 목록. 위에서부터 차례로 쓰고, 사용량 한도면 다음 계정으로 넘어간다(ADR 0006). */
function AccountModeSection({ pool, q }: { pool: AccountPool; q: UseQueryResult<AccountOut[], Error> }) {
  const qc = useQueryClient();
  const id = useId();
  const personal = pool === "personal";
  const [editing, setEditing] = useState<AccountOut | "new" | null>(null);
  const [removing, setRemoving] = useState<AccountOut | null>(null);
  // 계정 ⋮ 는 드롭다운이 아니라 가운데 모달로 연다.
  const [acting, setActing] = useState<string | null>(null);
  // 재인증 절차(명령 복사·확인)는 행에 펼치지 않고 모달에서 한다. 행이 아래로 늘어나지 않게.
  const [loggingIn, setLoggingIn] = useState<string | null>(null);
  const [overriding, setOverriding] = useState(false);
  const all = q.data ?? [];
  const rows = modeRows(all, pool);
  // 캐시는 두 섹션이 함께 쓴다. 이 섹션은 자기 모드의 값만 바꾼다.
  const setAll = (next: AccountOut[]) => qc.setQueryData(ACCOUNTS_KEY, next);
  const replace = (a: AccountOut) => {
    // Authentication checks and mutations must update the independent status cache too.
    void qc.cancelQueries({ queryKey: ["account-status", a.id] });
    const { login, login_label, login_command, auth_state, auth_error, isolation_mode, execution_enabled, auth } = a;
    qc.setQueryData(["account-status", a.id], { login, login_label, login_command, auth_state, auth_error, isolation_mode, execution_enabled, auth });
    qc.setQueryData<AccountOut[]>(ACCOUNTS_KEY, (current) => current?.map((x) => x.id === a.id ? a : x));
  };

  const toggle = useMutation({
    mutationFn: (a: AccountOut) => patchAccount(a.id, personal ? { enabled: !a.enabled } : { work_enabled: !a.work_enabled }),
    onSuccess: replace,
  });
  const clear = useMutation({ mutationFn: (a: AccountOut) => clearAccountCooldown(a.id), onSuccess: replace });
  const reorderLock = useRef(false);
  const reorder = useMutation({
    mutationFn: async (next: AccountOut[]) => {
      const ids = next.map((a) => a.id);
      try {
        return await reorderAccounts(ids, pool);
      } catch (e) {
        // 다른 탭에서 삭제·제외된 계정이 stale 목록에 남으면 최신 목록에 사용자 순서를 합쳐 재시도한다.
        if (!(e instanceof ApiError) || e.status !== 400 || !e.message.includes("모든 계정 id")) throw e;
        const latest = modeRows(await listAccounts(), pool);
        const latestIds = new Set(latest.map((a) => a.id));
        const merged = [...new Set(ids.filter((id) => latestIds.has(id)))];
        for (const a of latest) if (!merged.includes(a.id)) merged.push(a.id);
        return reorderAccounts(merged, pool);
      }
    },
    onMutate: async (next) => {
      // 30초 폴링이 저장 중에 끝나면 옛 순서로 덮으므로 진행 중인 목록 요청을 먼저 취소한다.
      await qc.cancelQueries({ queryKey: ACCOUNTS_KEY });
      setAll(applyOrder(qc.getQueryData<AccountOut[]>(ACCOUNTS_KEY) ?? all, next, pool));
    },
    onSuccess: (saved) => setAll(applyOrder(qc.getQueryData<AccountOut[]>(ACCOUNTS_KEY) ?? all, saved, pool)),
    onError: () => void q.refetch(),
    onSettled: () => {
      reorderLock.current = false;
    },
  });
  const saveOrder = (next: AccountOut[]) => {
    if (reorderLock.current) return;
    reorderLock.current = true;
    reorder.mutate(next);
  };
  const tagWork = useMutation({
    mutationFn: (a: AccountOut) => patchAccount(a.id, { pool: a.pool === "work" ? "personal" : "work" }),
    onSuccess: (a) => {
      replace(a);
      toast({ message: a.pool === "work" ? `${a.name} 을(를) 회사 계정에 넣었어요.` : `${a.name} 을(를) 회사 계정에서 뺐어요.` });
    },
  });
  const moveBy = (from: number, to: number) => {
    const next = [...rows];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    saveOrder(next);
  };
  const remove = useMutation({
    mutationFn: (a: AccountOut) => deleteAccount(a.id),
    onSuccess: () => {
      setRemoving(null);
      void qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
    },
  });
  const rowError = toggle.error ?? clear.error ?? reorder.error ?? tagWork.error;
  const enabledCount = rows.filter((a) => isOn(a, pool)).length;
  const text = MODE_TEXT[pool];
  // 전부 회사 계정이면 배지는 정보가 아니라 반복이라 일부만 회사일 때 구분용으로만 쓴다.
  const showWorkBadge = personal && rows.some((a) => a.pool !== "work");

  return (
    <section className="tk-section" id={personal ? "accounts" : "work-accounts"} aria-labelledby={`${id}-title`}>
      <div className="tk-section__head">
        <h2 className="tk-section__title" id={`${id}-title`}>{text.title}</h2>
        <div className="tk-button-group">
          <button className="tk-button tk-button--sm tk-button--ghost" type="button" onClick={() => setOverriding(true)} disabled={rows.length < 2}>
            <Icon name="clock" />
            임시 순서
          </button>
          {/* 계정 추가·삭제는 개인 계정에서만 한다. 회사 계정은 그중 고른 계정이다(사용자 결정 10-13). */}
          {personal && (
            <button className="tk-button tk-button--sm tk-button--primary" type="button" onClick={() => setEditing("new")}>
              <Icon name="plus" />
              계정 추가
            </button>
          )}
        </div>
      </div>
      <p className="tk-fieldset__help account-help">{text.lead}</p>
      <details className="account-more">
        <summary>자세히 보기</summary>
        {text.help.map((h) => (
          <p key={h} className="tk-fieldset__help account-help">{h}</p>
        ))}
      </details>
      <OverrideBanner accounts={rows} pool={pool} onEdit={() => setOverriding(true)} />
      {q.isSuccess && rows.length === 0 && <p className="tk-fieldset__help">{text.empty}</p>}
      {q.isPending && <ListSkeleton rows={2} label="계정을 불러오는 중" />}
      {q.isError && <ErrorState error={q.error} what="계정" onRetry={() => void q.refetch()} />}
      {q.data && rows.length > 0 && enabledCount === 0 && (
        <aside className="tk-callout tk-callout--warning" role="status">
          <Icon name="warning" className="tk-callout__icon" />
          <div className="tk-callout__body"><p>켜진 {personal ? "개인" : "회사"} 계정이 없어요. 하나 이상 켜야 {personal ? "채팅" : "회사 업무"} 탭에서 지시를 실행할 수 있어요.</p></div>
        </aside>
      )}
      {rowError && (
        <p className="tk-error" role="alert">
          {errMessage(rowError)}
        </p>
      )}
      {q.data && (
        <SortableList
          items={rows}
          label={`${text.title} 우선순위`}
          disabled={reorder.isPending}
          onReorder={saveOrder}
          render={(a, i, handle) => (
              <div className="tk-list__item account-row" data-disabled={!isOn(a, pool) || undefined}>
                {handle}
                <span className="account-row__rank" aria-label={`${i + 1}순위`}>{i + 1}</span>
                <span className="tk-list__body">
                  <span className="tk-list__title">
                    <BreakableText text={a.name} />
                    {showWorkBadge && a.pool === "work" && <span className="tk-badge tk-badge--info account-group">회사</span>}
                  </span>
                  <span className="tk-list__meta">
                    <span>{ENGINE_LABEL[a.engine]}</span>
                    {a.cooldown_seconds > 0 && <span className="tk-badge tk-badge--warning">한도 대기 {minutes(a.cooldown_seconds)}</span>}
                  </span>
                  <AccountIdentity account={a} onRelogin={() => setLoggingIn(a.id)} onChecked={replace} poll={personal} />
                </span>
                <span className="tk-list__end">
                  <OrderButtons name={a.name} index={i} count={rows.length} disabled={reorder.isPending}
                    onMove={(to) => moveBy(i, to)} />
                  <label className="tk-switch">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={isOn(a, pool)}
                      aria-label={`${a.name} ${personal ? "" : "회사 "}사용`}
                      disabled={toggle.isPending}
                      onChange={() => toggle.mutate(a)}
                    />
                  </label>
                  <button
                    className="tk-icon-button tk-icon-button--sm"
                    type="button"
                    aria-label={`${a.name} 메뉴`}
                    aria-haspopup="dialog"
                    onClick={() => setActing(a.id)}
                  >
                    <Icon name="more-vertical" />
                  </button>
                </span>
              </div>
          )}
        />
      )}
      {(() => {
        const a = rows.find((x) => x.id === acting);
        const i = a ? rows.indexOf(a) : -1;
        const done = (fn: () => void) => () => {
          setActing(null);
          fn();
        };
        return (
          <Dialog open={!!a} onClose={() => setActing(null)} size="sm" title={a ? `${a.name} 관리` : "계정 관리"} id={`account-actions-${pool}`}>
            {a && (
              <div className="account-actions">
                <button className="tk-button tk-button--block" type="button" disabled={i === 0 || reorder.isPending} onClick={() => { setActing(null); moveBy(i, i - 1); }}>
                  <Icon name="chevron-up" />
                  위로
                </button>
                <button className="tk-button tk-button--block" type="button" disabled={i === rows.length - 1 || reorder.isPending} onClick={() => { setActing(null); moveBy(i, i + 1); }}>
                  <Icon name="chevron-down" />
                  아래로
                </button>
                <button className="tk-button tk-button--block" type="button" onClick={done(() => setLoggingIn(a.id))}>
                  <Icon name="retry" />
                  로그인·재인증
                </button>
                {a.cooldown_seconds > 0 && (
                  <button className="tk-button tk-button--block" type="button" onClick={done(() => clear.mutate(a))}>
                    <Icon name="clock" />
                    한도 대기 풀기
                  </button>
                )}
                {personal && (
                  <>
                    <button className="tk-button tk-button--block" type="button" onClick={done(() => tagWork.mutate(a))}>
                      <Icon name="briefcase" />
                      {a.pool === "work" ? "회사 계정에서 빼기" : "회사 계정에 넣기"}
                    </button>
                    <button className="tk-button tk-button--block" type="button" onClick={done(() => setEditing(a))}>
                      <Icon name="key" />
                      이름·사용 상한
                    </button>
                    <button className="tk-button tk-button--block tk-button--danger account-actions__danger" type="button" onClick={done(() => setRemoving(a))}>
                      <Icon name="trash" />
                      삭제
                    </button>
                  </>
                )}
              </div>
            )}
          </Dialog>
        );
      })()}
      {(() => {
        const a = rows.find((x) => x.id === loggingIn);
        return <Dialog open={!!a} onClose={() => setLoggingIn(null)} size="sm" title={a ? `${a.name} 로그인·재인증` : "로그인·재인증"} id={`account-login-${pool}`}>
          {a && <AccountLoginPanel account={a} onChecked={replace} />}
        </Dialog>;
      })()}
      {overriding && <OverrideDialog accounts={rows} pool={pool} onClose={() => setOverriding(false)} />}
      {personal && editing && <AccountDialog account={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {personal && (
        <Dialog
          open={!!removing}
          onClose={() => setRemoving(null)}
          size="sm"
          title="계정을 삭제할까요?"
          id="account-remove"
          footer={
            <>
              <button className="tk-button" type="button" onClick={() => setRemoving(null)}>
                취소
              </button>
              <button className="tk-button tk-button--danger" type="button" aria-busy={remove.isPending || undefined} onClick={() => removing && remove.mutate(removing)}>
                계정 삭제
              </button>
            </>
          }
        >
          <p>따까리 목록에서만 빠져요{removing?.pool === "work" ? "(회사 계정에서도 사라져요)" : ""}. 그 계정의 로그인 정보는 Mac Studio 에 그대로 남아요.</p>
          {remove.error && <p className="tk-error" role="alert">{errMessage(remove.error)}</p>}
        </Dialog>
      )}
    </section>
  );
}

function AccountDialog({ account, onClose }: { account: AccountOut | null; onClose: () => void }) {
  const qc = useQueryClient();
  const id = useId();
  const [name, setName] = useState(account?.name ?? "");
  const [engine, setEngine] = useState<AccountEngine>(account?.engine ?? "claude");
  const [maxUsedPercent, setMaxUsedPercent] = useState(account?.max_used_percent ?? 100);
  const save = useMutation({
    mutationFn: () =>
      account
        ? patchAccount(account.id, { name: name.trim(), max_used_percent: maxUsedPercent })
        : createAccount({ name: name.trim(), engine, max_used_percent: maxUsedPercent }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
      onClose();
    },
  });
  const ready = name.trim() !== "";
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      modal
      title={account ? "계정 설정" : "계정 추가"}
      id="account-edit"
      footer={
        <>
          <button className="tk-button" type="button" onClick={onClose}>
            취소
          </button>
          <button
            className="tk-button tk-button--primary"
            type="submit"
            form={`${id}-form`}
            aria-disabled={!ready || undefined}
            aria-busy={save.isPending || undefined}
          >
            {account ? "저장" : "추가"}
          </button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        className="tk-stack account-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !save.isPending) save.mutate();
        }}
      >
        <div className="tk-field">
          <label className="tk-label" htmlFor={`${id}-name`}>이름</label>
          <input id={`${id}-name`} className="tk-input" value={name} maxLength={60} onChange={(e) => {
            setName(e.target.value);
          }} placeholder="예: 내 클로드, Daddy codex" />
        </div>
        {!["antigravity", "opencode", "copilot"].includes(engine) && (
          <div className="tk-field">
            <label className="tk-label" htmlFor={`${id}-cap`}>사용 상한 (%)</label>
            <input id={`${id}-cap`} className="tk-input" type="number" min={50} max={100} step={1} value={maxUsedPercent}
              onChange={(e) => setMaxUsedPercent(Number(e.target.value))} />
            <p className="tk-help"><span>5시간 또는 주간 사용량이 이 값 이상이면 해당 계정은 초기화까지 새 작업을 기다려요. 기본 상한은 100%예요.</span></p>
          </div>
        )}
        <div className="tk-field">
          <label className="tk-label" id={`${id}-engine-label`} htmlFor={`${id}-engine`}>엔진</label>
          {account ? (
            <input id={`${id}-engine`} className="tk-input" value={ENGINE_LABEL[account.engine]} readOnly />
          ) : (
            <Select id={`${id}-engine`} labelledBy={`${id}-engine-label`} value={engine} options={ENGINE_OPTIONS} onChange={(next) => {
              setEngine(next);
            }} />
          )}
        </div>
        <p className="tk-help">
          <span>{engine === "antigravity" ? "첫 Antigravity 계정은 Mac Studio 에 로그인된 agy 를 그대로 연결해요(로그인 상태는 앱에서 확인할 수 없어요). 두 번째부터는 따까리가 전용 보관함을 만들고, 추가한 뒤 목록의 안내대로 로그인과 계정 확인을 마쳐야 작업에 배정돼요." : engine === "opencode" ? "OpenCode 계정은 독립된 전용 보관함을 사용해요. 추가한 뒤 목록의 로그인 명령으로 GitHub Copilot 계정에 로그인해 주세요. 잔여 사용량은 미확인이며 한도 오류가 발생하면 계정이 대기해요." : engine === "copilot" ? "첫 계정은 Mac Studio의 기존 Copilot 로그인을 연결하고, 추가 계정은 전용 보관함을 사용해요. 인증 확인 뒤 작업에 배정돼요. 잔여 사용량은 미확인이며 한도 오류가 발생하면 계정이 대기해요." : account ? "이름과 사용 상한을 바꿔요. 로그인과 대화는 그대로 이어져요." : "같은 엔진의 두 번째 계정부터는 따까리가 로그인 보관함을 따로 만들어요. 추가한 뒤 목록에 나오는 명령으로 한 번만 로그인하면 돼요."}</span>
        </p>
        {save.error && (
          <p className="tk-error" role="alert">
            {errMessage(save.error)}
          </p>
        )}
      </form>
    </Dialog>
  );
}
