import type { CSSProperties, ReactNode } from 'react';
import './statStrip.css';

/**
 * 현황 띠: 하나의 표면 안에서 구분선으로 나뉜 항목. 카드를 항목마다 반복하지 않는다.
 * columns 는 넓은 폭에서의 열 수(기본 5)다. 열 수와 글자 크기는 화면이 아니라 띠 자신의 폭을 따른다(바깥 컨테이너에 기대지 않는다).
 */
export function StatStrip({ label, children, compact, columns }: { label: string; children: ReactNode; compact?: boolean; columns?: number }) {
  return <div className="ui-stats-box" data-compact={compact ? '' : undefined}>
    <dl className={compact ? 'ui-stats ui-stats--compact' : 'ui-stats'} aria-label={label} style={columns ? ({ '--ui-stats-cols': columns } as CSSProperties) : undefined}>{children}</dl>
  </div>;
}

/** hint 는 긴 설명이라 title 로만 둔다(본문은 한 줄). */
export function StatItem({ label, value, sub, hint, tone }: { label: string; value: ReactNode; sub?: ReactNode; hint?: string; tone?: 'warning' | 'positive' | 'negative' }) {
  return <div className="ui-stats__item" data-tone={tone} title={hint}>
    <dt>{label}</dt><dd className="ui-stats__value">{value}</dd>{sub && <dd className="ui-stats__sub">{sub}</dd>}
  </div>;
}
