import type { AccountAuth, AccountOut, LoginBeginOut } from "../../api/types";
import { inMaintenance, parseTime } from "./authState";

/**
 * 재인증 흐름의 상태 전이. 따까리는 로그인을 대신 실행하지 않는다.
 * 사용자가 터미널에서 명령을 실행하고, 끝나면 확인을 눌러 서버가 공식 CLI 로 다시 점검한다.
 *
 * idle → starting → waiting ⇄ (확인·취소 진행) → done | ended
 */
export type ReauthState =
  | { phase: "idle"; error: string | null }
  | { phase: "starting" }
  | {
      phase: "waiting";
      command: string;
      /** 이 시각까지 이 계정은 새 작업 배정에서 빠진다(ISO) */
      until: string;
      busy: "check" | "cancel" | null;
      /** 직전 확인이 ready 가 아니었을 때의 결과(auth.message 를 보여 준다) */
      lastCheck: AccountAuth | null;
      error: string | null;
    }
  | { phase: "done"; auth: AccountAuth | null; /** CLI 로그인은 확인했지만 사용량 검증은 아직 */ verifying: boolean }
  | { phase: "ended"; reason: "expired" | "cancelled" };

export type ReauthEvent =
  | { type: "start" }
  | { type: "started"; out: LoginBeginOut }
  | { type: "startFailed"; message: string }
  | { type: "check" }
  | { type: "checked"; account: AccountOut }
  | { type: "checkFailed"; message: string }
  | { type: "cancel" }
  | { type: "cancelled" }
  | { type: "cancelFailed"; message: string }
  | { type: "expire" };

export const REAUTH_IDLE: ReauthState = { phase: "idle", error: null };

/** 다이얼로그를 열 때의 시작 상태. 이미 진행 중이면(새로고침·다른 탭에서 시작) 이어서 보여 준다. */
export function initReauth(account: Pick<AccountOut, "auth" | "login_command">, now: number): ReauthState {
  const until = account.auth?.maintenance_until;
  if (until && inMaintenance(account.auth, now) && account.login_command) {
    return { phase: "waiting", command: account.login_command, until, busy: null, lastCheck: null, error: null };
  }
  return REAUTH_IDLE;
}

export function reauthReducer(s: ReauthState, e: ReauthEvent): ReauthState {
  switch (e.type) {
    case "start":
      return s.phase === "idle" || s.phase === "ended" || s.phase === "done" ? { phase: "starting" } : s;
    case "started":
      return s.phase === "starting"
        ? { phase: "waiting", command: e.out.login_command, until: e.out.maintenance_until, busy: null, lastCheck: null, error: null }
        : s;
    case "startFailed":
      return s.phase === "starting" ? { phase: "idle", error: e.message } : s;
    case "check":
      return s.phase === "waiting" && !s.busy ? { ...s, busy: "check", error: null } : s;
    case "checked": {
      // 확인 요청이 길어져 그 사이 시간이 지났어도 ready 면 성공으로 본다.
      if (s.phase === "ended" && s.reason === "expired" && e.account.auth?.state === "ready") return { phase: "done", auth: e.account.auth, verifying: e.account.auth_state === "verification_pending" };
      if (s.phase !== "waiting") return s;
      const auth = e.account.auth ?? null;
      if (auth?.state === "ready") return { phase: "done", auth, verifying: e.account.auth_state === "verification_pending" };
      // ready 가 아니면 배정 제외 표시는 서버가 건드리지 않았다. 남은 시간은 서버 값이 있으면 그것을 따른다.
      const until = auth?.maintenance_until && parseTime(auth.maintenance_until) != null ? auth.maintenance_until : s.until;
      return { ...s, busy: null, until, lastCheck: auth, error: auth ? null : "아직 로그인이 확인되지 않았어요. 터미널의 로그인 절차를 확인해 주세요." };
    }
    case "checkFailed":
      return s.phase === "waiting" ? { ...s, busy: null, error: e.message } : s;
    case "cancel":
      return s.phase === "waiting" && !s.busy ? { ...s, busy: "cancel", error: null } : s;
    case "cancelled":
      return s.phase === "waiting" ? { phase: "ended", reason: "cancelled" } : s;
    case "cancelFailed":
      return s.phase === "waiting" ? { ...s, busy: null, error: e.message } : s;
    case "expire":
      return s.phase === "waiting" ? { phase: "ended", reason: "expired" } : s;
  }
}
