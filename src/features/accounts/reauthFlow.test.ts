import { describe, expect, it } from "vitest";
import type { AccountAuth, AccountOut, LoginBeginOut } from "../../api/types";
import { REAUTH_IDLE, initReauth, reauthReducer, type ReauthState } from "./reauthFlow";

const NOW = Date.parse("2026-12-26T04:00:00Z");
const iso = (sec: number) => new Date(NOW + sec * 1000).toISOString();
const auth = (state: AccountAuth["state"], o: Partial<AccountAuth> = {}): AccountAuth => ({
  state, reason: null, message: `msg-${state}`, since: null, checked_at: null, last_ready_at: null, next_check_at: null,
  cli_version: null, principal: "me@example.test", maintenance_until: null, ...o,
});
const out = (): LoginBeginOut => ({ login_command: "env -i claude auth login", maintenance_until: iso(900), auth: auth("login_required", { maintenance_until: iso(900) }) });
const account = (o: Partial<AccountOut> = {}) => ({ auth: auth("login_required"), ...o }) as AccountOut;
const waiting = (): ReauthState => reauthReducer(reauthReducer(REAUTH_IDLE, { type: "start" }), { type: "started", out: out() });

describe("reauthReducer", () => {
  it("시작 → 명령 수신 → waiting", () => {
    const starting = reauthReducer(REAUTH_IDLE, { type: "start" });
    expect(starting.phase).toBe("starting");
    const s = reauthReducer(starting, { type: "started", out: out() });
    expect(s).toMatchObject({ phase: "waiting", command: "env -i claude auth login", until: iso(900), busy: null });
  });

  it("시작 실패는 idle 로 돌아가 오류를 남긴다", () => {
    expect(reauthReducer({ phase: "starting" }, { type: "startFailed", message: "boom" })).toEqual({ phase: "idle", error: "boom" });
  });

  it("확인 결과가 ready 면 done, 사용량 검증 대기는 verifying 으로 표시한다", () => {
    const s = reauthReducer(reauthReducer(waiting(), { type: "check" }), { type: "checked", account: account({ auth: auth("ready"), auth_state: "ready" }) });
    expect(s).toMatchObject({ phase: "done", verifying: false });
    const v = reauthReducer(waiting(), { type: "checked", account: account({ auth: auth("ready"), auth_state: "verification_pending" }) });
    expect(v).toMatchObject({ phase: "done", verifying: true });
  });

  it("확인 결과가 ready 가 아니면 waiting 에 머물고 auth.message 를 보인다", () => {
    const s = reauthReducer(reauthReducer(waiting(), { type: "check" }), { type: "checked", account: account({ auth: auth("login_required") }) });
    expect(s).toMatchObject({ phase: "waiting", busy: null, until: iso(900), lastCheck: { message: "msg-login_required" }, error: null });
  });

  it("확인 응답에 maintenance_until 이 있으면 그 값을 따른다", () => {
    const s = reauthReducer(waiting(), { type: "checked", account: account({ auth: auth("unknown", { maintenance_until: iso(300) }) }) });
    expect(s).toMatchObject({ phase: "waiting", until: iso(300) });
  });

  it("확인 요청 실패는 waiting 을 유지하고 오류만 남긴다", () => {
    const s = reauthReducer(reauthReducer(waiting(), { type: "check" }), { type: "checkFailed", message: "timeout" });
    expect(s).toMatchObject({ phase: "waiting", busy: null, error: "timeout" });
  });

  it("진행 중인 요청이 있으면 확인·취소를 다시 받지 않는다", () => {
    const busy = reauthReducer(waiting(), { type: "check" });
    expect(reauthReducer(busy, { type: "check" })).toBe(busy);
    expect(reauthReducer(busy, { type: "cancel" })).toBe(busy);
  });

  it("취소하면 ended(cancelled), 실패하면 waiting 으로 돌아온다", () => {
    const c = reauthReducer(waiting(), { type: "cancel" });
    expect(c).toMatchObject({ phase: "waiting", busy: "cancel" });
    expect(reauthReducer(c, { type: "cancelled" })).toEqual({ phase: "ended", reason: "cancelled" });
    expect(reauthReducer(c, { type: "cancelFailed", message: "x" })).toMatchObject({ phase: "waiting", busy: null, error: "x" });
  });

  it("시간이 지나면 ended(expired). 그 뒤 늦게 온 ready 확인은 성공으로 본다", () => {
    const ended = reauthReducer(waiting(), { type: "expire" });
    expect(ended).toEqual({ phase: "ended", reason: "expired" });
    expect(reauthReducer(ended, { type: "checked", account: account({ auth: auth("ready") }) })).toMatchObject({ phase: "done" });
    expect(reauthReducer(ended, { type: "checked", account: account({ auth: auth("login_required") }) })).toBe(ended);
  });

  it("끝난 뒤나 성공 뒤에는 다시 시작할 수 있다", () => {
    expect(reauthReducer({ phase: "ended", reason: "cancelled" }, { type: "start" })).toEqual({ phase: "starting" });
    expect(reauthReducer({ phase: "done", auth: null, verifying: false }, { type: "start" })).toEqual({ phase: "starting" });
    const w = waiting();
    expect(reauthReducer(w, { type: "start" })).toBe(w);
  });
});

describe("initReauth", () => {
  it("진행 중인 재로그인(maintenance_until 미래 + 명령)이 있으면 이어서 보인다", () => {
    const s = initReauth(account({ auth: auth("login_required", { maintenance_until: iso(600) }), login_command: "cmd" }), NOW);
    expect(s).toMatchObject({ phase: "waiting", command: "cmd", until: iso(600) });
  });
  it("명령이 없거나 시간이 지났으면 idle", () => {
    expect(initReauth(account({ auth: auth("login_required", { maintenance_until: iso(600) }), login_command: null }), NOW)).toBe(REAUTH_IDLE);
    expect(initReauth(account({ auth: auth("login_required", { maintenance_until: iso(-1) }), login_command: "cmd" }), NOW)).toBe(REAUTH_IDLE);
    expect(initReauth(account({ auth: undefined, login_command: "cmd" }), NOW)).toBe(REAUTH_IDLE);
  });
});
