import { useEffect, useState } from "react";

/** 상대 시간·카운트다운을 다시 그리기 위한 현재 시각(ms). intervalMs 마다 갱신한다. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}
