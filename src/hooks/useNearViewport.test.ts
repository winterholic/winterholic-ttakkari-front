import { afterEach, describe, expect, it, vi } from "vitest";
import { observeNearViewport } from "./useNearViewport";

afterEach(() => vi.unstubAllGlobals());

describe("shared viewport observer", () => {
  it("같은 margin의 500개 메시지는 하나의 observer를 공유하고 대상별로 해제한다", () => {
    const instances: FakeObserver[] = [];
    class FakeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      constructor(private callback: IntersectionObserverCallback) { instances.push(this); }
      emit(target: Element, isIntersecting: boolean) {
        this.callback([{ target, isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const elements = Array.from({ length: 500 }, () => document.createElement("article"));
    const callbacks = elements.map(() => vi.fn());
    const dispose = elements.map((el, i) => observeNearViewport(el, "1500px 0px", callbacks[i]));
    try {
      expect(instances).toHaveLength(1);
      const observer = instances[0];
      expect(observer.observe).toHaveBeenCalledTimes(500);
      observer.emit(elements[0], false);
      expect(callbacks[0]).not.toHaveBeenCalled();
      observer.emit(elements[0], true);
      observer.emit(elements[0], true);
      expect(callbacks[0]).toHaveBeenCalledTimes(1);
      expect(observer.unobserve).toHaveBeenCalledWith(elements[0]);
      expect(observer.disconnect).not.toHaveBeenCalled();
      dispose[1]();
      observer.emit(elements[1], true);
      expect(callbacks[1]).not.toHaveBeenCalled();
    } finally {
      dispose.forEach((stop) => stop());
    }
    expect(instances[0].disconnect).toHaveBeenCalledTimes(1);
  });
});
