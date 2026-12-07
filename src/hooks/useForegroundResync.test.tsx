import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { useForegroundResync } from "./useForegroundResync";

afterEach(cleanup);

describe("useForegroundResync", () => {
  it("화면이 보일 때와 online, pageshow 에서 부르고 해제 후에는 부르지 않는다", () => {
    const fn = vi.fn();
    const { unmount } = renderHook(() => useForegroundResync(fn));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("pageshow"));
    expect(fn).toHaveBeenCalledTimes(3);
    unmount();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("숨겨진 상태에서는 부르지 않는다", () => {
    const fn = vi.fn();
    renderHook(() => useForegroundResync(fn));
    const spy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    spy.mockRestore();
    expect(fn).not.toHaveBeenCalled();
  });
});

it("활성 구독자 여러 개가 하나의 복귀 리스너를 공유하고 비활성화·해제된다", () => {
  const add = vi.spyOn(document, "addEventListener");
  const remove = vi.spyOn(document, "removeEventListener");
  const callbacks = Array.from({ length: 3 }, () => vi.fn());
  try {
    const { rerender, unmount } = renderHook(({ enabled }) => {
      // Fixed hook count; each invocation represents an independent subscriber.
      useForegroundResync(callbacks[0], enabled);
      useForegroundResync(callbacks[1], enabled);
      useForegroundResync(callbacks[2], false);
    }, { initialProps: { enabled: true } });
    expect(add.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(callbacks[0]).toHaveBeenCalledTimes(1);
    expect(callbacks[1]).toHaveBeenCalledTimes(1);
    expect(callbacks[2]).not.toHaveBeenCalled();
    rerender({ enabled: false });
    expect(remove.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(callbacks[0]).toHaveBeenCalledTimes(1);
    rerender({ enabled: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(callbacks[0]).toHaveBeenCalledTimes(2);
    unmount();
    expect(remove.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(2);
  } finally {
    add.mockRestore();
    remove.mockRestore();
  }
});
