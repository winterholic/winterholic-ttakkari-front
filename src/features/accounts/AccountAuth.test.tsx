import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import type { AccountAuth, AccountOut } from "../../api/types";
import type { AccountUsage } from "../../api/client";
import { AccountsSection } from "./AccountsSection";
import { UsageDialog } from "./UsageDialog";

const api = vi.hoisted(() => ({
  listAccounts: vi.fn(),
  getAccountStatus: vi.fn(),
  checkAccountLogin: vi.fn(),
  beginAccountLogin: vi.fn(),
  cancelAccountLogin: vi.fn(),
  accountUsageCached: vi.fn(),
  accountUsageOne: vi.fn(),
  qwenUsage: vi.fn(),
  subscriptionState: vi.fn(),
}));
vi.mock("../../api/client", async (orig) => ({ ...(await orig<object>()), ...api }));

const iso = (sec: number) => new Date(Date.now() + sec * 1000).toISOString();
const auth = (state: AccountAuth["state"], o: Partial<AccountAuth> = {}): AccountAuth => ({
  state, reason: null, message: `안내-${state}`, since: iso(-7200), checked_at: iso(-120), last_ready_at: null, next_check_at: iso(30),
  cli_version: "2.1.352", principal: "me@example.test", maintenance_until: null, ...o,
});
const acc = (o: Partial<AccountOut> = {}): AccountOut => ({
  id: "a", name: "내 클로드", engine: "claude", pool: "personal", config_dir: "/x/a", enabled: true, priority: 0, max_used_percent: 100,
  work_enabled: true, work_priority: 0, login: "unknown", login_label: null, cooldown_seconds: 0, login_command: null, auth: auth("login_required"), ...o,
});

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function renderAccounts() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><AccountsSection /></QueryClientProvider>);
}

describe("계정 행의 auth 표시", () => {
  const cases: [AccountAuth["state"], string][] = [
    ["ready", "me@example.test"],
    ["login_required", "로그인 필요"],
    ["profile_mismatch", "프로필 불일치"],
    ["unsupported_method", "구독 로그인이 아님"],
    ["unknown", "확인 중 · 판정 불가"],
    ["provider_rejected", "사용량 조회 거절"],
    ["identity_mismatch", "다른 계정으로 로그인됨"],
    ["auth_expired", "로그인 만료"],
    ["invalid_profile", "프로필 이상"],
  ];
  it.each(cases)("%s 상태의 라벨과 auth.message 를 보인다", async (state, label) => {
    api.listAccounts.mockResolvedValue([acc({ auth: auth(state), login: state === "ready" ? "ok" : "unknown" })]);
    renderAccounts();
    expect((await screen.findAllByText(label)).length).toBeGreaterThan(0);
    if (state !== "ready") expect(screen.getAllByText(`안내-${state}`).length).toBeGreaterThan(0);
  });

  it("unknown 은 로그아웃으로 단정하지 않고 재로그인 대신 지금 확인을 준다", async () => {
    api.listAccounts.mockResolvedValue([acc({ auth: auth("unknown") })]);
    api.checkAccountLogin.mockResolvedValue(acc({ auth: auth("ready"), login: "ok" }));
    renderAccounts();
    await screen.findAllByText("확인 중 · 판정 불가");
    expect(screen.queryByText("로그인 필요")).toBeNull();
    expect(screen.queryByRole("button", { name: "내 클로드 재로그인" })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "내 클로드 로그인 상태 지금 확인" })[0]);
    await waitFor(() => expect(api.checkAccountLogin).toHaveBeenCalledWith("a"));
    expect((await screen.findAllByText("me@example.test")).length).toBeGreaterThan(0);
    expect(screen.queryByText("확인 중 · 판정 불가")).toBeNull();
  });

  it("시각을 상대 시간으로, 배정 제외를 배지로 보인다", async () => {
    api.listAccounts.mockResolvedValue([acc({ auth: auth("login_required") })]);
    renderAccounts();
    expect((await screen.findAllByText("마지막 확인 2분 전")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("2시간 전부터").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/다음 점검 (29|30)초 뒤/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("새 작업 배정 제외").length).toBeGreaterThan(0);
  });

  it("auth 가 없으면(구버전 백엔드) 기존 login·auth_state 표시로 되돌아간다", async () => {
    api.listAccounts.mockResolvedValue([
      acc({ id: "o", name: "옛 ok", auth: undefined, login: "ok", login_label: "old@example.test" }),
      acc({ id: "n", name: "옛 필요", auth: undefined, login: "missing", auth_state: "not_signed_in" }),
    ]);
    renderAccounts();
    expect((await screen.findAllByText("old@example.test")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("로그인 필요").length).toBeGreaterThan(0);
    expect(screen.queryByText(/마지막 확인/)).toBeNull();
    expect(screen.getAllByRole("button", { name: "옛 필요 재로그인" }).length).toBeGreaterThan(0);
  });
});

describe("재인증 흐름", () => {
  async function openDialog() {
    fireEvent.click((await screen.findAllByRole("button", { name: "내 클로드 재로그인" }))[0]);
    return screen.findByRole("button", { name: "다시 로그인" });
  }
  const begun = () => ({ login_command: "env -i HOME=/h claude auth login", maintenance_until: iso(900), auth: auth("login_required", { maintenance_until: iso(900) }) });

  it("다시 로그인 → 명령 복사·안내·카운트다운 → 확인 실패 시 message → 확인 성공", async () => {
    api.listAccounts.mockResolvedValue([acc()]);
    api.beginAccountLogin.mockResolvedValue(begun());
    api.checkAccountLogin
      .mockResolvedValueOnce(acc({ auth: auth("login_required", { message: "아직 로그인이 끝나지 않았어요", maintenance_until: iso(800) }) }))
      .mockResolvedValueOnce(acc({ auth: auth("ready", { message: "ok" }), login: "ok", auth_state: "ready" }));
    renderAccounts();
    fireEvent.click(await openDialog());
    expect(api.beginAccountLogin).toHaveBeenCalledWith("a");

    expect(await screen.findByText("env -i HOME=/h claude auth login")).toBeTruthy();
    expect(screen.getByText("일반 터미널(Terminal.app)")).toBeTruthy();
    expect(screen.getAllByText("me@example.test").length).toBeGreaterThan(0); // 승인할 계정
    expect(screen.getByText(/새 작업 배정에서 빠져 있어요 · 1[45]:\d\d 뒤/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "복사" }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("env -i HOME=/h claude auth login");

    fireEvent.click(screen.getByRole("button", { name: "로그인 완료 확인" }));
    expect(await screen.findByText("아직 준비되지 않았어요 · 아직 로그인이 끝나지 않았어요")).toBeTruthy();
    expect(screen.getByRole("button", { name: "로그인 완료 확인" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "로그인 완료 확인" }));
    expect(await screen.findByText(/로그인을 확인했어요 · me@example.test/)).toBeTruthy();
    expect(screen.getByText(/다시 새 작업 배정 대상이에요/)).toBeTruthy();
    expect(screen.queryByText("env -i HOME=/h claude auth login")).toBeNull();
    expect(api.checkAccountLogin).toHaveBeenCalledTimes(2);
  });

  it("취소하면 login/cancel 을 부르고 진행 표시를 푼다", async () => {
    api.listAccounts.mockResolvedValue([acc({ auth: auth("ready"), login: "ok" })]);
    api.beginAccountLogin.mockResolvedValue({ ...begun(), auth: auth("ready", { maintenance_until: iso(900) }) });
    api.cancelAccountLogin.mockResolvedValue(acc({ auth: auth("ready"), login: "ok" }));
    renderAccounts();
    fireEvent.click((await screen.findAllByLabelText("내 클로드 메뉴"))[0]);
    fireEvent.click(await screen.findByRole("button", { name: "로그인·재인증" }));
    fireEvent.click(await screen.findByRole("button", { name: "다시 로그인" }));
    await screen.findByText("env -i HOME=/h claude auth login");
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    await waitFor(() => expect(api.cancelAccountLogin).toHaveBeenCalledWith("a"));
    expect(await screen.findByText(/로그인 진행 표시를 풀었어요/)).toBeTruthy();
    expect(screen.getByText(/다시 새 작업 배정 대상이에요/)).toBeTruthy();
  });

  it("시작이 실패하면 오류를 보이고 다시 시도할 수 있다", async () => {
    api.listAccounts.mockResolvedValue([acc()]);
    api.beginAccountLogin.mockRejectedValue(new Error("offline"));
    renderAccounts();
    fireEvent.click(await openDialog());
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "다시 로그인" })).toBeTruthy();
  });

  it("이미 진행 중이면(maintenance_until 미래 + 명령) 다시 시작하지 않고 이어서 보인다", async () => {
    api.listAccounts.mockResolvedValue([acc({ auth: auth("login_required", { maintenance_until: iso(600) }), login_command: "resume-cmd" })]);
    renderAccounts();
    fireEvent.click((await screen.findAllByLabelText("내 클로드 메뉴"))[0]);
    fireEvent.click(await screen.findByRole("button", { name: "로그인·재인증" }));
    expect(await screen.findByText("resume-cmd")).toBeTruthy();
    expect(api.beginAccountLogin).not.toHaveBeenCalled();
    expect(screen.getAllByText("로그인 진행 중").length).toBeGreaterThan(0);
  });

  it("상세에 CLI 버전과 로그인 계정이 있다", async () => {
    api.listAccounts.mockResolvedValue([acc()]);
    renderAccounts();
    await openDialog();
    expect(screen.getByText("인증 상세")).toBeTruthy();
    expect(screen.getByText("2.1.352")).toBeTruthy();
  });
});

describe("사용량 카드의 auth 표시", () => {
  const usage = (o: Partial<AccountUsage>): AccountUsage => ({
    id: "u1", name: "내 클로드", engine: "claude", pool: "personal", enabled: true, rank: 1, max_used_percent: 100, remaining_to_limit_percent: 50,
    stale: false, work_enabled: true, work_rank: null, login: "ok", cooldown_seconds: 0, quota_unlimited: {},
    windows: [{ key: "five_hour", label: "5시간", percent: 10, remaining_percent: 90, resets_at: null }], source: "api", plan: null, error: null, updated_at: Date.now() / 1000, ...o,
  } as AccountUsage);
  function renderUsage(row: AccountUsage) {
    api.accountUsageCached.mockResolvedValue([row]);
    api.accountUsageOne.mockResolvedValue(row);
    api.qwenUsage.mockResolvedValue({ model: "m", timezone: "Asia/Seoul", collection_started_at: null, server: { enabled: false, status: "stopped", detail: null }, today: {}, week: {} });
    api.subscriptionState.mockResolvedValue({ provider: "codex", auto_enabled: false });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<MemoryRouter><QueryClientProvider client={qc}><UsageDialog open onClose={vi.fn()} /></QueryClientProvider></MemoryRouter>);
  }

  it("로그인이 필요한 Claude 는 배지로 알리고 지금 쓰는 계정에서 빠진다", async () => {
    renderUsage(usage({ auth: auth("login_required"), login: "missing" }));
    expect(await screen.findByText("로그인 필요", { selector: ".tk-badge" })).toBeTruthy();
    expect(screen.getByText("안내-login_required")).toBeTruthy();
    expect(screen.queryByText("지금 쓰는 계정", { selector: ".usage-now__label" })).toBeNull();
  });

  it("unknown 은 배지를 덮지 않고 판정 불가 안내만 더한다", async () => {
    renderUsage(usage({ auth: auth("unknown") }));
    expect(await screen.findByText("확인 중 · 판정 불가")).toBeTruthy();
    expect(screen.getByText("지금 사용", { selector: ".tk-badge" })).toBeTruthy();
  });

  it("login 이 unknown 이어도 auth 가 unknown 이면 로그인 필요로 단정하지 않는다", async () => {
    renderUsage(usage({ auth: auth("unknown"), login: "unknown" }));
    expect(await screen.findByText("확인 중", { selector: ".tk-badge" })).toBeTruthy();
    expect(screen.queryByText("로그인 필요")).toBeNull();
  });

  it("auth 가 없는 구버전은 login 이 ok 가 아니면 로그인 필요로 본다", async () => {
    renderUsage(usage({ auth: undefined, login: "missing" }));
    expect(await screen.findByText("로그인 필요", { selector: ".tk-badge" })).toBeTruthy();
  });

  it("로그인 진행 중이면 배정 제외로 표시한다", async () => {
    renderUsage(usage({ auth: auth("ready", { maintenance_until: iso(600) }) }));
    expect(await screen.findByText("로그인 진행 중", { selector: ".tk-badge" })).toBeTruthy();
  });

  it("auth 가 없으면 기존 표시 그대로다", async () => {
    renderUsage(usage({ auth: undefined }));
    expect(await screen.findByText("지금 사용", { selector: ".tk-badge" })).toBeTruthy();
    expect(screen.queryByText(/확인 중 · 판정 불가/)).toBeNull();
  });
});
