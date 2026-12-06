import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { keyboardViewportHeight, useKeyboardOpen } from "./useKeyboardOpen";

function Probe() {
  useKeyboardOpen();
  return (
    <>
      <textarea aria-label="t" />
      <input type="checkbox" aria-label="c" />
    </>
  );
}

const on = () => "kbd" in document.documentElement.dataset;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useKeyboardOpen", () => {
  it("글자 입력 칸에 포커스가 있을 때만 data-kbd 를 켠다", () => {
    vi.useFakeTimers();
    const { getByLabelText } = render(<Probe />);
    act(() => getByLabelText("c").focus());
    expect(on()).toBe(false);
    act(() => getByLabelText("t").focus());
    expect(on()).toBe(true);
    act(() => getByLabelText("t").blur());
    act(() => void vi.advanceTimersByTime(200));
    expect(on()).toBe(false);
  });
});


describe("keyboard visual viewport", () => {
  it("키보드 수준 축소만 반영하고 확대/주소창 변화는 무시한다", () => {
    expect(keyboardViewportHeight(844, 490.9, 1)).toBe(490);
    expect(keyboardViewportHeight(844, 790, 1)).toBeNull();
    expect(keyboardViewportHeight(844, 400, 2)).toBeNull();
    expect(keyboardViewportHeight(844, 0, 1)).toBeNull();
  });
  it("포커스 및 viewport resize에 따라 높이를 갱신하고 복구/언마운트 시 제거한다", () => {
    vi.useFakeTimers();
    const viewport = Object.assign(new EventTarget(), { height: 800, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    vi.stubGlobal("innerHeight", 844);
    const { getByLabelText, unmount } = render(<Probe />);
    const height = () => document.documentElement.style.getPropertyValue("--tk-_keyboard-viewport-height");
    act(() => getByLabelText("t").focus());
    expect(height()).toBe("");
    act(() => { viewport.height = 490; viewport.dispatchEvent(new Event("resize")); });
    expect(height()).toBe("490px");
    act(() => { viewport.height = 844; viewport.dispatchEvent(new Event("resize")); });
    expect(height()).toBe("");
    act(() => { viewport.height = 460; viewport.dispatchEvent(new Event("resize")); });
    expect(height()).toBe("460px");
    act(() => getByLabelText("t").blur());
    act(() => void vi.advanceTimersByTime(200));
    expect(height()).toBe("");
    act(() => getByLabelText("t").focus());
    expect(height()).toBe("460px");
    unmount();
    expect(height()).toBe("");
  });
});
