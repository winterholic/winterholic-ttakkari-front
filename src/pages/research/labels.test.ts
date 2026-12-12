import { describe, expect, it } from 'vitest';
import { phaseLabel, PHASE_UNKNOWN } from './labels';

describe('phaseLabel', () => {
  it('알려진 단계는 한국어와 의미색을 준다', () => {
    expect(phaseLabel('planning')).toEqual({ label: '연구 기획' });
    expect(phaseLabel('analysis')).toEqual({ label: '결과 분석', tone: 'info' });
    expect(phaseLabel('paused')).toEqual({ label: '일시 중단', tone: 'warning' });
    expect(phaseLabel('completed')).toEqual({ label: '완료', tone: 'success' });
    expect(phaseLabel('archived')).toEqual({ label: '보관' });
  });

  it('모르는 단계는 내부 값을 본문에 노출하지 않고 성패도 단정하지 않는다', () => {
    const p = phaseLabel('execution_failed_validation');
    expect(p.label).toBe(PHASE_UNKNOWN);
    expect(p.tone).toBeUndefined();
    expect(p.raw).toBe('execution_failed_validation');
  });

  it('비어 있거나 객체 프로토타입 키여도 미분류로 처리한다', () => {
    expect(phaseLabel('')).toEqual({ label: PHASE_UNKNOWN });
    expect(phaseLabel(undefined)).toEqual({ label: PHASE_UNKNOWN });
    expect(phaseLabel('constructor').label).toBe(PHASE_UNKNOWN);
  });
});
