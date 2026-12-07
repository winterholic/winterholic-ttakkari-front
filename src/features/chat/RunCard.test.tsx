import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { RunEvent, RunOut } from "../../api/types";
import { buildRunView } from "./runView";
import { RunCard } from "./RunCard";

const run: RunOut = {
  id: "r1", session_id: "s1", workspace_id: "w1", prompt: "작업해줘", context_artifact_ids: [],
  engine: "auto", model: null, effort: null, status: "failed", exit_code: 1,
  error: "You've hit your session limit · resets 7:20pm (Asia/Seoul)", result_text: null,
  cost_usd: null, usage: {}, checkpoint_ref: null, origin: "user", profile: "Codex 업무",
  last_seq: 0, created_at: "2026-10-12T00:00:00Z", started_at: "2026-10-12T00:00:01Z",
  finished_at: "2026-10-12T00:00:04Z",
};

afterEach(cleanup);

describe("RunCard 한도 대기·전환", () => {
  let seq = 0;
  const ev = <T extends RunEvent["type"]>(type: T, payload: Extract<RunEvent, { type: T }>["payload"]) =>
    ({ seq: ++seq, type, payload, created_at: "2026-10-12T00:00:02Z" }) as RunEvent;

  it("대기 중이면 한도 대기 배지와 재개 시각, 멈추기 버튼을 보여 준다", () => {
    const queued: RunOut = { ...run, status: "queued", error: null, finished_at: null };
    const view = buildRunView(queued, [
      ev("run.waiting", {
        until: "2099-01-01T05:20:00Z",
        accounts: [{ name: "claude", engine: "claude", resets_at: "2099-01-01T05:20:00Z" }],
      }),
    ]);
    render(<RunCard run={queued} view={view} onStop={() => undefined} />);
    expect(screen.getByText("한도 대기")).toBeTruthy();
    expect(screen.getByText(/모든 계정이 사용량 한도예요/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "멈추기" })).toBeTruthy();
  });

  it("대기 중에는 경과 시간 앞에 '대기'를 붙이고, 일하는 중에는 붙이지 않는다", () => {
    const queued: RunOut = { ...run, status: "queued", error: null, finished_at: null, started_at: "2026-10-10T00:00:00Z" };
    const waiting = buildRunView(queued, [
      ev("run.waiting", { until: "2099-01-01T05:20:00Z", accounts: [{ name: "claude", engine: "claude", resets_at: "2099-01-01T05:20:00Z" }] }),
    ]);
    const { container, rerender } = render(<RunCard run={queued} view={waiting} />);
    expect(container.querySelector(".tk-run__elapsed")?.textContent).toMatch(/^대기 \d+시간 \d+분$/);
    const running: RunOut = { ...queued, status: "running" };
    rerender(<RunCard run={running} view={buildRunView(running, [])} />);
    expect(container.querySelector(".tk-run__elapsed")?.textContent).not.toMatch(/^대기/);
  });

  it("계정 전환 이력을 카드에 보여 준다", () => {
    const view = buildRunView({ ...run, status: "succeeded", error: null }, [
      ev("engine.fallback", { from: "claude", to: "codex", reason: "usage_limit", detail: "limit", reset_at: null, mode: "handoff" }),
    ]);
    render(<RunCard run={{ ...run, status: "succeeded", error: null }} view={view} />);
    expect(screen.getByText("계정 전환 1번")).toBeTruthy();
    expect(screen.queryByText(/claude → codex \(사용량 한도 · 대화·진행 요약 전달\)/)).toBeNull();
    const details = screen.getByText("계정 전환 1번").closest("details")!;
    details.open = true;
    fireEvent(details, new Event("toggle"));
    expect(screen.getByText(/claude → codex \(사용량 한도 · 대화·진행 요약 전달\)/)).toBeTruthy();
    details.open = false;
    fireEvent(details, new Event("toggle"));
    expect(screen.queryByText(/claude → codex \(사용량 한도 · 대화·진행 요약 전달\)/)).toBeNull();
  });
});

describe("RunCard", () => {
  it("shows which account handled a run that ended on a session limit", () => {
    render(<RunCard run={run} view={buildRunView(run, [])} />);
    expect(screen.getByLabelText("계정 Codex 업무")).toBeTruthy();
  });
});

it("파일 변경 상세는 열 때만 DOM에 올리고 닫으면 제거한다", () => {
  const done: RunOut = { ...run, status: "succeeded", error: null };
  const view = { ...buildRunView(done, []), diff: { files: Array.from({ length: 200 }, (_, i) => ({ path: `src/file-${i}.ts`, added: 1, removed: 0 })), new_files: ["new.ts"] } };
  const { container } = render(<RunCard run={done} view={view} />);
  const details = screen.getByText("바뀐 파일 201개").closest("details")!;
  expect(container.querySelectorAll(".tk-steps li")).toHaveLength(0);
  details.open = true;
  fireEvent(details, new Event("toggle"));
  expect(container.querySelectorAll(".tk-steps li")).toHaveLength(201);
  details.open = false;
  fireEvent(details, new Event("toggle"));
  expect(container.querySelectorAll(".tk-steps li")).toHaveLength(0);
});
