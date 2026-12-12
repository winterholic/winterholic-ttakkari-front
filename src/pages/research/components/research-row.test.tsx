import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PhaseBadge } from './ExecutionStatusBadge';
import { ResearchRow } from './parts';

afterEach(cleanup);

describe('ResearchRow', () => {
  it('이동이 있는 행은 행 전체가 버튼 하나이고 안에 다른 인터랙티브 요소가 없다', () => {
    const onOpen = vi.fn();
    render(<ul><ResearchRow title="연구 A" sub="목표 설명" badges={<PhaseBadge phase="planning" />} onOpen={onOpen} /></ul>);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].querySelectorAll('a, button, input, select, textarea')).toHaveLength(0);
    expect(buttons[0].textContent).toContain('연구 A');
    expect(buttons[0].textContent).toContain('목표 설명');
    fireEvent.click(buttons[0]);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('이동이 없는 행은 같은 내용을 버튼 없이 보여 준다', () => {
    render(<ul><ResearchRow title="다음 작업" sub="연구 B" /></ul>);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('다음 작업')).toBeTruthy();
    expect(screen.getByText('연구 B')).toBeTruthy();
  });
});

describe('PhaseBadge', () => {
  it('모르는 단계는 "단계 미분류" 로 보이고 원래 값은 title 에만 둔다', () => {
    const { container } = render(<PhaseBadge phase="execution_failed_validation" />);
    expect(screen.getByText('단계 미분류')).toBeTruthy();
    expect(container.textContent).not.toContain('execution_failed_validation');
    expect(container.querySelector('[title="execution_failed_validation"]')).toBeTruthy();
  });
});
