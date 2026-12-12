import type { Method } from '../types';
import { ExecutionStatusBadge } from './ExecutionStatusBadge';
import { EVIDENCE } from '../labels';

/**
 * 라이브러리 행. 반복 탐색용이라 배지는 "지금 실행할 수 있는가" 하나만 둔다.
 * 대상·계층·근거는 보조 텍스트로 내리고, 기본값(검증됨)은 말하지 않고 가설·후보일 때만 적는다.
 * 행 전체가 버튼 하나다.
 */
export function MethodRow({ method, labelOf, onOpen, selected }: { method: Method; labelOf: (axis: string, code: string) => string; onOpen: () => void; selected?: boolean }) {
  const classes = [...method.targets.map(c => labelOf('target', c)), ...method.layers.slice(0, 2).map(c => labelOf('layer', c))].slice(0, 4);
  const measured = method.local_measurements?.measured_run_count ?? 0;
  const lifecycle = method.lifecycle_status === 'hypothesis' ? '가설' : method.lifecycle_status === 'candidate' ? '후보' : method.lifecycle_status === 'deprecated' ? '폐기' : null;
  const source = measured > 0 ? `따까리 실측 ${measured}회` : EVIDENCE[method.evidence_status] ?? null;
  const meta = [...classes, lifecycle, source].filter(Boolean) as string[];
  const blocked = ['environment_unavailable', 'adapter_required', 'hypothesis_stage', 'partially_supported'].includes(method.execution_status);
  const reason = blocked ? method.unavailable_reason ?? (method.unsupported_params?.length ? `실행되지 않는 파라미터: ${method.unsupported_params.join(', ')}` : null) : null;
  const en = method.name_ko && method.name && method.name !== method.name_ko ? method.name : null;
  return <li className="rs-method">
    <button type="button" className="rs-method__body" onClick={onOpen} aria-pressed={selected || undefined} data-status={method.execution_status}>
      <span className="rs-method__main">
        <span className="rs-method__title">{method.name_ko || method.name}{en && <span className="rs-method__en">{en}</span>}</span>
        <span className="rs-method__sum">{method.summary}</span>
        {reason && <span className="rs-reason">{reason}</span>}
      </span>
      <span className="rs-method__meta">{meta.join(' · ')}</span>
      <span className="rs-method__state"><ExecutionStatusBadge status={method.execution_status} reason={method.unavailable_reason} /></span>
    </button>
  </li>;
}
