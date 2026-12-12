import { Fragment, type ReactNode } from "react";

const EMAIL = /[^\s()<>,;]+@[^\s()<>,;]+/g;

/** 이메일 안에서는 '@' 앞과 '.' 뒤에서만 줄을 바꿀 수 있게 <wbr> 을 넣는다. 글자 단위 줄바꿈(overflow-wrap: anywhere)이 토큰 중간을 끊는 것을 막는다. 텍스트 내용은 그대로라 복사·접근성 이름은 변하지 않는다. */
export function BreakableText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(EMAIL)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    m[0].split(/(?=@)|(?<=\.)/).forEach((part, i) => { if (i > 0) out.push(<wbr key={`${at}-${i}`} />); out.push(part); });
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}
