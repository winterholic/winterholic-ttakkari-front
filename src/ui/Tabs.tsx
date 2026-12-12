import { useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { useScrollFade } from "./useScrollFade";

export interface TabItem {
  id: string;
  label: ReactNode;
  /** 숫자 배지(안 읽은 알림 등). 0 이거나 없으면 그리지 않는다. */
  count?: number;
  /** 배지의 스크린 리더 문장. 없으면 숫자만 읽힌다. */
  countLabel?: string;
}

interface TabListProps {
  /** tablist 의 접근 가능한 이름 */
  label: string;
  items: readonly TabItem[];
  value: string;
  onChange: (id: string) => void;
  /** 탭 요소 id 는 `${idPrefix}-${item.id}`. 패널의 aria-labelledby 가 이 값을 쓴다 */
  idPrefix: string;
  /** aria-controls 로 연결할 tabpanel 의 id */
  panelId: string;
  className?: string;
  /** 저장 중처럼 전환을 잠깐 막아야 할 때 */
  disabled?: boolean;
}

/**
 * 같은 화면 안 내용 전환용 탭. role/aria-selected/roving tabindex 와 ←/→/Home/End(포커스 이동 + 선택)를 맡는다.
 * 가로로 넘치면 data-fade 로 잘린 쪽을 흐리게 하고, 선택이 바뀔 때만 그 탭이 보이게 scrollLeft 를 맞춘다.
 * 데이터 갱신(배지 숫자)으로 다시 그려져도 사용자가 밀어 둔 스크롤은 건드리지 않는다.
 */
export function TabList({ label, items, value, onChange, idPrefix, panelId, className, disabled }: TabListProps) {
  const ref = useRef<HTMLDivElement>(null);
  // 효과 의존성은 선택과 항목 구성뿐이다. 배지 숫자만 바뀐 렌더에서는 효과가 다시 돌지 않는다.
  useScrollFade(ref, `[data-tab="${value}"]`, items.map(i => i.id).join("|"));

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (disabled) return;
    const last = items.length - 1;
    const next = event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
        : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (next < 0) return;
    event.preventDefault();
    // preventScroll: 포커스가 본문까지 밀지 못하게 한다. 가로 위치는 위 효과가 맞춘다
    ref.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus({ preventScroll: true });
    onChange(items[next].id);
  };

  return <div ref={ref} className={className ? `tk-tablist ${className}` : "tk-tablist"} role="tablist" aria-label={label}>
    {items.map((item, index) => {
      const selected = item.id === value;
      return <button key={item.id} type="button" role="tab" id={`${idPrefix}-${item.id}`} data-tab={item.id} className="tk-tab"
        disabled={disabled} aria-selected={selected} aria-controls={panelId} tabIndex={selected ? 0 : -1}
        onClick={() => onChange(item.id)} onKeyDown={e => onKeyDown(e, index)}>
        {item.label}
        {!!item.count && <span className="tk-badge tk-badge--count" aria-label={item.countLabel}>{item.count}</span>}
      </button>;
    })}
  </div>;
}
