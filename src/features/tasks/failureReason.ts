/** 실패한 실행의 원문 오류를 한국어 한 줄 원인으로 줄인다. 원문은 그대로 보조로 남기므로 여기서는 분류만 한다. */
const RULES: { test: RegExp; text: string }[] = [
  { test: /한도|usage[ _-]?limit|rate[ _-]?limit|quota|\b429\b/i, text: "사용량 한도에 걸렸어요" },
  { test: /시간 초과|time(d)?[ _-]?out|ETIMEDOUT/i, text: "응답 시간이 초과됐어요" },
  { test: /서버가 다시 시작|interrupted/i, text: "서버가 다시 시작되며 멈췄어요" },
  { test: /ENOENT|command not found|not found|실행 파일/i, text: "실행 파일이나 경로를 찾지 못했어요" },
  { test: /EACCES|permission|denied|권한/i, text: "권한이 없어 실행하지 못했어요" },
  { test: /ECONN|ENOTFOUND|network|connection|연결/i, text: "연결이 끊겨 실행하지 못했어요" },
  { test: /\b401\b|\b403\b|unauthor|login|auth|인증|로그인/i, text: "계정 인증이 필요해요" },
];

export interface FailureReason {
  /** 한국어 원인 한 줄. */
  summary: string;
  /** 원문(코드·메시지). 요약과 같거나 없으면 null. */
  raw: string | null;
}

export function failureReason(error: string | null, exitCode: number | null): FailureReason {
  const raw = error?.replace(/\s+/g, " ").trim() || null;
  const clipped = raw && raw.length > 240 ? `${raw.slice(0, 239)}…` : raw;
  if (raw) {
    const hit = RULES.find((r) => r.test.test(raw));
    const summary = hit?.text ?? (exitCode === null ? "실행 중 오류가 났어요" : `종료 코드 ${exitCode} 로 실패했어요`);
    // 요약이 원문을 그대로 옮긴 한국어 문장이면 두 번 보이지 않게 한다.
    return { summary, raw: clipped === summary ? null : clipped };
  }
  if (exitCode !== null) return { summary: `종료 코드 ${exitCode} 로 실패했어요`, raw: `exit ${exitCode}` };
  return { summary: "실패 이유가 기록되지 않았어요", raw: null };
}
