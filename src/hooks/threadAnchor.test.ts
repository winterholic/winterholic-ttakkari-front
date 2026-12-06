import { describe, expect, it, vi } from "vitest";
import { findAnchor } from "./useThreadFollow";

function makeThread(count: number, scrollTop: number, viewport = 400, height = 80) {
  const container = document.createElement("div");
  const body = document.createElement("div");
  container.append(body);
  container.getBoundingClientRect = () => new DOMRect(0, 0, 320, viewport);
  const reads = vi.fn((i: number) => new DOMRect(0, i * (height + 20) - scrollTop, 320, height));
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const message = document.createElement("article");
    message.className = "tk-message";
    message.dataset.index = String(i);
    message.getBoundingClientRect = () => reads(i);
    fragment.append(message);
  }
  body.append(fragment);
  return { container, body, reads };
}

describe("thread anchor lookup", () => {
  it.each([100, 500, 1000])("긴 대화 %i개에서 화면 내 앵커를 제한된 위치 측정으로 찾는다", (count) => {
    const t = makeThread(count, (count - 5) * 100 + 40);
    const anchor = findAnchor(t.container, t.body);
    expect(anchor?.element.dataset.index).toBe(String(count - 4));
    expect(anchor?.topOffset).toBe(60);
    expect(t.reads.mock.calls.length).toBeLessThanOrEqual(Math.ceil(Math.log2(count)) + 2);
  });
  it("긴 메시지가 화면을 채우는 경우 그 메시지를 앵커로 유지한다", () => {
    const t = makeThread(10, 350, 100, 1000);
    expect(findAnchor(t.container, t.body)?.element.dataset.index).toBe("0");
  });
  it("카드 내부 메시지는 앵커 후보에 포함하지 않는다", () => {
    const t = makeThread(5, 40);
    const nested = document.createElement("article");
    nested.className = "tk-message";
    nested.getBoundingClientRect = () => new DOMRect(0, 10, 320, 80);
    t.body.firstElementChild!.append(nested);
    expect(findAnchor(t.container, t.body)?.element.dataset.index).toBe("1");
  });
  it("메시지가 없는 영역에서는 null을 반환한다", () => {
    const t = makeThread(3, 500);
    expect(findAnchor(t.container, t.body)).toBeNull();
  });
});
