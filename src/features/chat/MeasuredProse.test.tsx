import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MeasuredProse } from "./MeasuredProse";

vi.mock("../markdown/AppMarkdown", () => ({ AppMarkdown: ({ children }: { children: string }) => children === "link" ? <a href="/files">파일 링크</a> : <p>{children}</p> }));

class Observer {
  static instances: Observer[] = [];
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  constructor(private callback: IntersectionObserverCallback, readonly options: IntersectionObserverInit) { Observer.instances.push(this); }
  emit(target: Element, isIntersecting: boolean) {
    this.callback([{ target, isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}
beforeEach(() => {
  Observer.instances = [];
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("parks real measured height only outside the overscan and restores content in the same wrapper", () => {
  const page = render(<div className="tk-thread"><MeasuredProse>완료 응답</MeasuredProse><MeasuredProse>다른 응답</MeasuredProse></div>);
  const root = page.container.querySelector<HTMLElement>(".tk-thread")!;
  root.getBoundingClientRect = () => new DOMRect(0, 0, 320, 500);
  const prose = root.querySelector<HTMLElement>("[data-measured-prose]")!;
  prose.getBoundingClientRect = () => new DOMRect(0, -2300, 300, 123.5);
  expect(Observer.instances).toHaveLength(1);
  expect(Observer.instances[0].options.root).toBe(root);
  act(() => Observer.instances[0].emit(prose, false));
  expect(screen.queryByText("완료 응답")).toBeNull();
  expect(prose.style.height).toBe("123.5px");
  expect(prose.hasAttribute("data-prose-parked")).toBe(true);
  act(() => Observer.instances[0].emit(prose, true));
  expect(screen.getByText("완료 응답")).toBeTruthy();
  expect(prose.style.height).toBe("");
  act(() => Observer.instances[0].emit(prose, false));
  expect(prose.hasAttribute("data-prose-parked")).toBe(true);
  act(() => window.dispatchEvent(new Event("resize")));
  expect(screen.getByText("완료 응답")).toBeTruthy();
  act(() => Observer.instances[0].emit(prose, false));
  expect(prose.hasAttribute("data-prose-parked")).toBe(false);
  page.unmount();
  expect(Observer.instances[0].disconnect).toHaveBeenCalledTimes(1);
});

it("keeps link content mounted and restores obsolete height when text changes", () => {
  const page = render(<div className="tk-thread"><MeasuredProse>link</MeasuredProse></div>);
  const root = page.container.querySelector<HTMLElement>(".tk-thread")!;
  root.getBoundingClientRect = () => new DOMRect(0, 0, 320, 500);
  const prose = root.querySelector<HTMLElement>("[data-measured-prose]")!;
  prose.getBoundingClientRect = () => new DOMRect(0, -2500, 300, 200);
  act(() => Observer.instances.at(-1)!.emit(prose, false));
  expect(screen.getByRole("link", { name: "파일 링크" })).toBeTruthy();
  page.rerender(<div className="tk-thread"><MeasuredProse>원문</MeasuredProse></div>);
  act(() => Observer.instances.at(-1)!.emit(prose, false));
  expect(prose.hasAttribute("data-prose-parked")).toBe(true);
  page.rerender(<div className="tk-thread"><MeasuredProse>갱신된 원문</MeasuredProse></div>);
  expect(screen.getByText("갱신된 원문")).toBeTruthy();
  expect(prose.style.height).toBe("");
});
