import type { SelectHTMLAttributes } from "react";

/**
 * 브라우저 select 가 꼭 필요한 곳(필터 줄, 폼 안 짧은 목록)의 디자인 시스템 모양.
 * DS 입력 계약은 `.tk-select > select` 라서 select 에 클래스만 붙이면 기본 직각·굵은 화살표가 그대로 남는다. 반드시 span.tk-select 로 감싼다.
 * 목록이 길거나 검색·세부 표시가 필요하면 Select(커스텀) 를 쓴다.
 */
export function NativeSelect({ wrapperClassName, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { wrapperClassName?: string }) {
  return (
    <span className={wrapperClassName ? `tk-select ${wrapperClassName}` : "tk-select"}>
      <select {...rest} />
    </span>
  );
}
