import { useEffect, useState } from "react";
import type { RefObject } from "react";

type Pool = {
  observer: IntersectionObserver;
  targets: Map<Element, Set<() => void>>;
};
const pools = new Map<string, Pool>();

/** 동일한 rootMargin의 관찰자는 공유하고, 마지막 대상이 사라지면 해제한다. */
export function observeNearViewport(el: Element, margin: string, onNear: () => void): () => void {
  let pool = pools.get(margin);
  if (!pool) {
    const targets = new Map<Element, Set<() => void>>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const callback of [...(targets.get(entry.target) ?? [])]) callback();
      }
    }, { rootMargin: margin });
    pool = { observer, targets };
    pools.set(margin, pool);
  }
  const owner = pool;
  let callbacks = owner.targets.get(el);
  if (!callbacks) {
    callbacks = new Set();
    owner.targets.set(el, callbacks);
  }
  let active = true;
  const dispose = () => {
    if (!active) return;
    active = false;
    callbacks.delete(notify);
    if (!callbacks.size) {
      owner.targets.delete(el);
      owner.observer.unobserve(el);
    }
    if (!owner.targets.size) {
      owner.observer.disconnect();
      if (pools.get(margin) === owner) pools.delete(margin);
    }
  };
  const notify = () => {
    if (!active) return;
    dispose();
    onNear();
  };
  callbacks.add(notify);
  if (callbacks.size === 1) owner.observer.observe(el);
  return dispose;
}

/**
 * 요소가 화면(스크롤 영역) 근처에 한 번이라도 들어오면 true가 되고 그 뒤로는 계속 true다.
 * 긴 목록의 화면 밖 조회를 미루되 메시지마다 관찰자를 생성하지 않는다.
 */
export function useNearViewport(ref: RefObject<Element | null>, margin = "1500px 0px"): boolean {
  const supported = typeof IntersectionObserver !== "undefined";
  const [near, setNear] = useState(!supported);
  useEffect(() => {
    const el = ref.current;
    if (near || !el || !supported) return;
    return observeNearViewport(el, margin, () => setNear(true));
  }, [ref, near, margin, supported]);
  return near;
}
