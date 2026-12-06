import { describe, expect, it } from "vitest";
import { caretViewTop, scrollDeltaForCaret } from "./caret";

describe("memo caret visible area", () => {
  it("sticky toolbar가 캐럿을 가리면 그 아래로 스크롤한다", () => {
    const top = caretViewTop(40, 0, 40, 88);
    expect(top).toBe(88);
    expect(scrollDeltaForCaret(70, 90, top, 500)).toBe(-34);
  });
  it("viewport가 이동했으면 더 좁은 실제 보이는 영역을 사용한다", () => {
    expect(caretViewTop(40, 120, 40, 88)).toBe(120);
  });
  it("툴바가 화면 상단에 붙어 있지 않으면 보이는 영역을 줄이지 않는다", () => {
    expect(caretViewTop(40, 0, 130, 178)).toBe(40);
    expect(caretViewTop(40, 0)).toBe(40);
  });
});
