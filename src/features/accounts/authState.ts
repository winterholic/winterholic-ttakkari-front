import type { AccountAuth, AccountAuthState, AccountEngine } from "../../api/types";

/**
 * 계정 인증 상태 표시 규칙(백엔드 docs/api-contract.md "계정 인증 상태 auth").
 * 화면은 `auth.state` 로 상태를 정하고, `auth` 가 없는 구버전 백엔드에서는 기존 login·auth_state 로 되돌아간다.
 * unknown 은 "아직 모름"이라 로그아웃으로 단정하는 글자를 쓰지 않는다.
 */

export type AuthTone = "success" | "warning" | "neutral" | "info";

interface StateMeta {
  /** 행·상세에 쓰는 글자 */
  label: string;
  /** 좁은 배지에 쓰는 글자 */
  short: string;
  tone: AuthTone;
  /** auth.message 가 없을 때(폴백)의 안내 */
  hint: string;
}

export const AUTH_STATE_META: Record<AccountAuthState, StateMeta> = {
  ready: { label: "로그인됨", short: "로그인됨", tone: "success", hint: "공식 점검을 통과했어요." },
  login_required: { label: "로그인 필요", short: "로그인 필요", tone: "warning", hint: "공식 CLI 가 로그인되어 있지 않아요. 다시 로그인해 주세요." },
  profile_mismatch: { label: "프로필 불일치", short: "프로필 불일치", tone: "warning", hint: "다른 계정 폴더로 로그인돼 있어요. 계정 경로를 확인해 주세요." },
  unsupported_method: { label: "구독 로그인이 아님", short: "구독 로그인 아님", tone: "warning", hint: "API 키 등 구독이 아닌 방식으로 로그인돼 있어요. 구독 계정으로 다시 로그인해 주세요." },
  unknown: { label: "확인 중 · 판정 불가", short: "확인 중", tone: "neutral", hint: "아직 로그인 상태를 판정하지 못했어요. 로그아웃된 것은 아니에요." },
  provider_rejected: { label: "사용량 조회 거절", short: "인증 거절", tone: "warning", hint: "CLI 는 로그인으로 보지만 사용량 조회가 거절됐어요. 다시 로그인하면 풀릴 수 있어요." },
  identity_mismatch: { label: "다른 계정으로 로그인됨", short: "다른 계정", tone: "warning", hint: "등록한 계정과 다른 계정으로 로그인돼 있어요." },
  auth_expired: { label: "로그인 만료", short: "로그인 만료", tone: "warning", hint: "로그인이 만료됐어요. 다시 로그인해 주세요." },
  invalid_profile: { label: "프로필 이상", short: "프로필 이상", tone: "warning", hint: "계정 프로필 폴더 상태가 이상해요. 경로와 권한을 확인해 주세요." },
};

export const isAuthState = (s: unknown): s is AccountAuthState => typeof s === "string" && s in AUTH_STATE_META;

/** 새 작업 배정에서 빠지는 상태(Claude·Codex). 서버 정책의 표시용 사본이고 실제 배정은 서버가 정한다. */
const BLOCKING: ReadonlySet<AccountAuthState> = new Set(["login_required", "profile_mismatch", "unsupported_method", "auth_expired"]);
const BLOCKED_ENGINES: ReadonlySet<AccountEngine> = new Set(["claude", "codex"]);

/** 서버가 준 ISO 시각을 ms 로. 시간대 표기가 없으면 UTC 로 본다. */
export function parseTime(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(t) ? null : t;
}

/** 지금 기준 상대 시간. 과거는 "3분 전", 미래는 "30초 뒤". */
export function relTime(iso: string | null | undefined, now: number): string | null {
  const t = parseTime(iso);
  if (t == null) return null;
  const sec = Math.round((t - now) / 1000);
  const abs = Math.abs(sec);
  if (abs < 5) return sec < 0 ? "방금 전" : "곧";
  const [n, unit] = abs < 60 ? [abs, "초"] : abs < 3600 ? [Math.floor(abs / 60), "분"] : abs < 86400 ? [Math.floor(abs / 3600), "시간"] : [Math.floor(abs / 86400), "일"];
  return `${n}${unit} ${sec < 0 ? "전" : "뒤"}`;
}

/** 남은 시간 mm:ss. 지났으면 null. */
export function countdown(iso: string | null | undefined, now: number): string | null {
  const t = parseTime(iso);
  if (t == null || t <= now) return null;
  const s = Math.ceil((t - now) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export const inMaintenance = (auth: AccountAuth | null | undefined, now: number): boolean => {
  const t = parseTime(auth?.maintenance_until);
  return t != null && t > now;
};

export interface AuthSource {
  engine: AccountEngine;
  auth?: AccountAuth | null;
  login?: string;
  auth_state?: string | null;
}

export interface AuthView {
  state: AccountAuthState;
  label: string;
  short: string;
  tone: AuthTone;
  /** 한 줄 안내. auth.message 가 있으면 그것, 폴백이면 상태별 기본 안내 */
  message: string;
  auth: AccountAuth | null;
  /** 로그인 진행 중(배정 제외) */
  maintenance: boolean;
  /** 이 상태에서는 새 작업 배정에서 빠진다 */
  blocked: boolean;
  /** 공식 점검 통과(진행 중 표시가 없을 때만) */
  ok: boolean;
  /** 구버전 백엔드의 login·auth_state 에서 만든 값 */
  legacy: boolean;
}

/** 구버전·응답 일부에서 오는 auth_state 문자열을 정규 상태로. */
const LEGACY_STATE: Record<string, AccountAuthState> = {
  not_signed_in: "login_required",
  ready: "ready",
  unknown: "unknown",
  profile_mismatch: "profile_mismatch",
  unsupported_method: "unsupported_method",
};

/** 정규화된 `auth` 가 있으면 그것을, 없으면 Claude·Codex 의 기존 필드로 만든다. 둘 다 없으면 null(엔진별 기존 표시를 쓴다). */
export function authView(a: AuthSource, now: number): AuthView | null {
  const auth = a.auth ?? null;
  let state: AccountAuthState | null = null;
  if (auth) state = isAuthState(auth.state) ? auth.state : "unknown";
  else if (BLOCKED_ENGINES.has(a.engine) && a.auth_state && LEGACY_STATE[a.auth_state]) state = LEGACY_STATE[a.auth_state];
  if (!state) return null;
  const meta = AUTH_STATE_META[state];
  const maintenance = inMaintenance(auth, now);
  const blocked = maintenance || (BLOCKED_ENGINES.has(a.engine) && BLOCKING.has(state));
  return {
    state,
    label: maintenance ? "로그인 진행 중" : meta.label,
    short: maintenance ? "로그인 진행 중" : meta.short,
    tone: maintenance ? "warning" : meta.tone,
    message: auth?.message || meta.hint,
    auth,
    maintenance,
    blocked,
    ok: state === "ready" && !maintenance,
    legacy: !auth,
  };
}

/** 새 작업 배정에서 빠지는 계정인가(로그인 진행 중이거나 로그인이 필요한 상태). */
export const assignmentBlocked = (a: AuthSource, now: number): boolean => authView(a, now)?.blocked ?? false;

/** 행·카드에 보일 시각 요약. 값이 없는 항목은 뺀다. */
export function authTimes(auth: AccountAuth, now: number): string[] {
  const out: string[] = [];
  const checked = relTime(auth.checked_at, now);
  if (checked) out.push(`마지막 확인 ${checked}`);
  if (auth.state !== "ready") {
    const since = relTime(auth.since, now);
    if (since) out.push(`${since}부터`);
    const next = relTime(auth.next_check_at, now);
    if (next) out.push(`다음 점검 ${next}`);
  }
  return out;
}
