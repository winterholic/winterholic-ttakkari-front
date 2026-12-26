import { describe, expect, it } from "vitest";
import type { AccountAuth, AccountAuthState } from "../../api/types";
import { AUTH_STATE_META, assignmentBlocked, authTimes, authView, countdown, parseTime, relTime } from "./authState";

const NOW = Date.parse("2026-12-26T04:00:00Z");
const at = (sec: number) => new Date(NOW + sec * 1000).toISOString();
const auth = (state: AccountAuthState, o: Partial<AccountAuth> = {}): AccountAuth => ({
  state, reason: null, message: `msg-${state}`, since: null, checked_at: null, last_ready_at: null, next_check_at: null,
  cli_version: null, principal: null, maintenance_until: null, ...o,
});

describe("authView state mapping", () => {
  const states = Object.keys(AUTH_STATE_META) as AccountAuthState[];

  it("모든 state 가 라벨·톤을 갖고, 서버 message 를 그대로 한 줄 안내로 쓴다", () => {
    for (const state of states) {
      const v = authView({ engine: "claude", auth: auth(state) }, NOW)!;
      expect(v.state).toBe(state);
      expect(v.label).toBe(AUTH_STATE_META[state].label);
      expect(v.message).toBe(`msg-${state}`);
      expect(v.ok).toBe(state === "ready");
    }
  });

  it("unknown 은 중립 톤이고 로그아웃·로그인 필요로 단정하는 글자가 없다", () => {
    const v = authView({ engine: "claude", auth: auth("unknown") }, NOW)!;
    expect(v.tone).toBe("neutral");
    expect(v.blocked).toBe(false);
    expect(`${v.label} ${AUTH_STATE_META.unknown.hint}`).not.toMatch(/로그인 필요|로그아웃됨|로그인이 안/);
    expect(AUTH_STATE_META.unknown.hint).toContain("로그아웃된 것은 아니에요");
  });

  it("알 수 없는 새 state 는 unknown 으로 본다", () => {
    const v = authView({ engine: "codex", auth: auth("future_state" as AccountAuthState) }, NOW)!;
    expect(v.state).toBe("unknown");
  });

  it("Claude·Codex 는 로그인 필요 계열이면 배정에서 빠지고, provider_rejected·unknown·Antigravity 는 아니다", () => {
    for (const state of ["login_required", "profile_mismatch", "unsupported_method", "auth_expired"] as const) {
      expect(assignmentBlocked({ engine: "claude", auth: auth(state) }, NOW)).toBe(true);
      expect(assignmentBlocked({ engine: "codex", auth: auth(state) }, NOW)).toBe(true);
      expect(assignmentBlocked({ engine: "antigravity", auth: auth(state) }, NOW)).toBe(false);
    }
    for (const state of ["ready", "unknown", "provider_rejected", "identity_mismatch", "invalid_profile"] as const) {
      expect(assignmentBlocked({ engine: "claude", auth: auth(state) }, NOW)).toBe(false);
    }
  });

  it("로그인 진행 중이면 엔진·state 와 무관하게 배정 제외이고 ok 가 아니다", () => {
    const a = { engine: "antigravity" as const, auth: auth("ready", { maintenance_until: at(600) }) };
    const v = authView(a, NOW)!;
    expect(v.maintenance).toBe(true);
    expect(v.blocked).toBe(true);
    expect(v.ok).toBe(false);
    expect(v.label).toBe("로그인 진행 중");
    // 시간이 지나면 풀린다
    expect(authView(a, NOW + 601_000)!.maintenance).toBe(false);
    expect(authView(a, NOW + 601_000)!.ok).toBe(true);
  });
});

describe("authView fallback (auth 없음, 구버전 백엔드)", () => {
  it("Claude·Codex 는 기존 auth_state 를 같은 표로 옮긴다", () => {
    expect(authView({ engine: "claude", auth_state: "not_signed_in" }, NOW)!.state).toBe("login_required");
    expect(authView({ engine: "codex", auth_state: "profile_mismatch" }, NOW)!.state).toBe("profile_mismatch");
    const unknown = authView({ engine: "claude", auth_state: "unknown" }, NOW)!;
    expect(unknown.state).toBe("unknown");
    expect(unknown.legacy).toBe(true);
    expect(unknown.message).toContain("로그아웃된 것은 아니에요");
  });

  it("정규 상태에 없는 verification_pending 은 판정하지 않고 엔진별 기존 표시에 맡긴다", () => {
    expect(authView({ engine: "claude", auth_state: "verification_pending" }, NOW)).toBeNull();
  });

  it("auth_state 도 없으면 null 이라 엔진별 기존 표시를 쓴다", () => {
    expect(authView({ engine: "claude", login: "ok" }, NOW)).toBeNull();
    expect(authView({ engine: "copilot", auth_state: "setup_required" }, NOW)).toBeNull();
  });
});

describe("시간 표기", () => {
  it("표기에 시간대가 없으면 UTC 로 본다", () => {
    expect(parseTime("2026-12-26T04:00:00")).toBe(NOW);
    expect(parseTime("2026-12-26T13:00:00+09:00")).toBe(NOW);
    expect(parseTime(null)).toBeNull();
    expect(parseTime("not a date")).toBeNull();
  });

  it("과거는 전, 미래는 뒤로 상대 시간을 만든다", () => {
    expect(relTime(at(-2), NOW)).toBe("방금 전");
    expect(relTime(at(-180), NOW)).toBe("3분 전");
    expect(relTime(at(-7200), NOW)).toBe("2시간 전");
    expect(relTime(at(-3 * 86400), NOW)).toBe("3일 전");
    expect(relTime(at(30), NOW)).toBe("30초 뒤");
    expect(relTime(at(1800), NOW)).toBe("30분 뒤");
    expect(relTime(at(2), NOW)).toBe("곧");
    expect(relTime(null, NOW)).toBeNull();
  });

  it("카운트다운은 mm:ss 이고 지나면 null", () => {
    expect(countdown(at(14 * 60 + 5), NOW)).toBe("14:05");
    expect(countdown(at(9), NOW)).toBe("00:09");
    expect(countdown(at(-1), NOW)).toBeNull();
  });

  it("ready 는 마지막 확인만, 그 밖의 상태는 since·다음 점검도 보인다", () => {
    const base = { checked_at: at(-60), since: at(-7200), next_check_at: at(30) };
    expect(authTimes(auth("ready", base), NOW)).toEqual(["마지막 확인 1분 전"]);
    expect(authTimes(auth("login_required", base), NOW)).toEqual(["마지막 확인 1분 전", "2시간 전부터", "다음 점검 30초 뒤"]);
    expect(authTimes(auth("unknown"), NOW)).toEqual([]);
  });
});
