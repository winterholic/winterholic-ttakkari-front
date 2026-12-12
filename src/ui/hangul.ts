/** 한글이 섞인 글은 문장이므로 sans 로, 경로·URL·ID·로그 원문(영문)만 mono 로 둔다. mono 는 한글 자간을 벌려 읽기 어렵게 만든다. */
export const hasHangul = (text: string) => /[가-힣]/.test(text);
