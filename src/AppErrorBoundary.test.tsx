import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppErrorBoundary } from "./AppErrorBoundary";
import { resetUpdateStateForTest } from "./pwaUpdate";

afterEach(() => {
  cleanup();
  resetUpdateStateForTest();
  vi.restoreAllMocks();
});

function Stale(): never {
  throw new TypeError("'text/html' is not a valid JavaScript MIME type for module script 'https://x/assets/CalendarPage-OBUAh2ZN.js'.");
}

function Broken(): never {
  throw new TypeError("Cannot read properties of undefined (reading 'x')");
}

describe("AppErrorBoundary", () => {
  it("렌더 예외에도 빈 화면 대신 다시 읽기 버튼이 남는다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reload = vi.fn();
    resetUpdateStateForTest(reload);
    const { container } = render(<AppErrorBoundary><Stale /></AppErrorBoundary>);
    expect(container.childElementCount).toBeGreaterThan(0);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("새 버전으로 바뀌어");
    // 영문 원문은 본문이 아니라 접힌 "기술 정보" 안에만 있다
    const tech = alert.querySelector("details");
    expect(tech?.hasAttribute("open")).toBe(false);
    expect(tech?.querySelector("summary")?.textContent).toBe("기술 정보");
    expect(tech?.textContent).toContain("text/html");
    expect(alert.querySelector(".tk-empty__title + p")?.textContent).not.toContain("MIME");
    fireEvent.click(screen.getByRole("button", { name: "다시 읽기" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("일반 오류도 본문은 한국어 안내이고 원문은 기술 정보에 접혀 있다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AppErrorBoundary><Broken /></AppErrorBoundary>);
    const alert = screen.getByRole("alert");
    expect(alert.querySelector(".tk-empty__title")?.textContent).toBe("화면을 그리다 멈췄어요");
    expect(alert.querySelector(".tk-empty__title + p")?.textContent).not.toContain("Cannot read");
    expect(alert.querySelector("details")?.textContent).toContain("Cannot read properties of undefined");
    expect(screen.getByRole("link", { name: "채팅으로" }).getAttribute("href")).toBe("/chat");
  });
});
