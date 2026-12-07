import { useEffect, useRef } from "react";

const subscribers = new Set<() => void>();
function resync() {
  if (document.visibilityState !== "visible") return;
  for (const callback of [...subscribers]) callback();
}

function subscribe(callback: () => void): () => void {
  subscribers.add(callback);
  if (subscribers.size === 1) {
    document.addEventListener("visibilitychange", resync);
    window.addEventListener("pageshow", resync);
    window.addEventListener("online", resync);
  }
  return () => {
    subscribers.delete(callback);
    if (!subscribers.size) {
      document.removeEventListener("visibilitychange", resync);
      window.removeEventListener("pageshow", resync);
      window.removeEventListener("online", resync);
    }
  };
}

/**
 * 화면 복귀·네트워크 재연결을 활성 구독자에게 전달한다.
 * iOS PWA의 백그라운드 SSE 복구를 유지하되 긴 대화의 과거 Run마다 리스너를 만들지 않는다.
 */
export function useForegroundResync(onResync: () => void, enabled = true) {
  const cb = useRef(onResync);
  useEffect(() => {
    cb.current = onResync;
  });
  useEffect(() => {
    if (!enabled) return;
    return subscribe(() => cb.current());
  }, [enabled]);
}
