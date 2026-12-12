import { rawFailure } from "./labels";

/** 내부 필드 경로가 든 원문은 문제를 보고할 때만 필요하므로 접어 둔다. */
export function FailureDetail({ error }: { error: unknown }) {
  const raw = rawFailure(error);
  if (!raw) return null;
  return <details className="kb-rawfail"><summary>서버 응답 원문</summary><code className="tk-mono">{raw}</code></details>;
}
