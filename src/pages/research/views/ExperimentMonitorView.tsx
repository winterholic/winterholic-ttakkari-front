import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, IconButton } from '../../../ui/Button';
import { Icon } from '../../../ui/Icon';
import { Badge } from '../../../ui/Badge';
import { Select } from '../../../ui/Select';
import { toast } from '../../../ui/toastStore';
import { cancelRun, errorText, getExperiment, listRuns, retryRun, runExperiment } from '../api';
import { OriginBadge, RunStateText } from '../components/ExecutionStatusBadge';
import { ExternalReportForm } from '../components/ExternalReportForm';
import { Callout, Chip, Empty, FactList, Section, Skeleton } from '../components/parts';
import { RunDetailDialog } from '../components/RunDetailDialog';
import type { ResearchCtx } from '../context';
import { fmtDuration, fmtTime, shortId } from '../format';
import { experimentName, KEY, useAdapters, useSnapshot, rk } from '../hooks';
import { adapterLabel, errorCodeNote, LOCK_LABEL, metricLabel, STRATEGY } from '../labels';
import type { RunStatus, RunSummary, Strategy } from '../types';

/** 잠금은 문자열이거나 {lock, adapter_id, run_id} 로 온다. */
const lockName = (l: string | Record<string, unknown>) => { const key = typeof l === 'string' ? l : String(l.lock ?? l.name ?? ''); return LOCK_LABEL[key] ?? (key || '알 수 없는 잠금'); };

/** 실패 원인 칸. 사용자가 취할 행동이 다른 코드는 설명을 먼저, 원문은 마우스를 올리면 보인다. */
function reasonCell(r: RunSummary) {
  const note = errorCodeNote(r.error_code);
  if (note && r.error_code !== 'cancelled') return <span className="rs-reason" title={r.error_message ?? undefined}>{note}</span>;
  if (!r.error_message) return '—';
  return <span className="rs-reason" title={r.error_message}>{r.error_code ? `${r.error_code}: ` : ''}{r.error_message.slice(0, 80)}{r.error_message.length > 80 ? '…' : ''}</span>;
}

const ACTIVE: RunStatus[] = ['queued', 'running'];
const FILTERS: { id: string; label: string; match: (r: RunSummary) => boolean }[] = [
  { id: 'all', label: '전체', match: () => true },
  { id: 'active', label: '진행 중', match: r => ACTIVE.includes(r.status) },
  { id: 'failed', label: '실패·취소', match: r => r.status === 'failed' || r.status === 'cancelled' },
  { id: 'ok', label: '성공', match: r => r.status === 'succeeded' },
];

/** 실행 모니터. 진행은 완료한 실행 수로만 보여 준다. 실행기가 실행 중 진행률을 주지 않으면 퍼센트를 만들어 내지 않는다. */
export function ExperimentMonitorView({ ctx }: { ctx: ResearchCtx }) {
  const cache = useQueryClient();
  const snap = useSnapshot(ctx.studyId);
  const { adapters } = useAdapters(ctx.studyId);
  const [filter, setFilter] = useState('all');
  const expId = ctx.experimentId;
  const runsQ = useQuery({
    queryKey: [...rk(), 'runs', ctx.studyId, expId],
    queryFn: () => listRuns({ study_id: ctx.studyId, experiment_id: expId }),
    refetchInterval: q => (q.state.data?.runs.some(r => ACTIVE.includes(r.status)) ? 3000 : false),
  });
  const detail = useQuery({ queryKey: [...rk(), 'experiment', expId], queryFn: () => getExperiment(expId as string), enabled: !!expId, refetchInterval: runsQ.data?.runs.some(r => ACTIVE.includes(r.status)) ? 3000 : false });
  const runs = runsQ.data?.runs ?? [];
  const labels = useMemo(() => new Map((detail.data?.configurations ?? []).map(c => [c.id, c.label])), [detail.data]);
  const labelOf = (r: RunSummary) => r.configuration_label ?? labels.get(r.configuration_id) ?? `설정 ${shortId(r.configuration_id)}`;
  const shown = runs.filter(FILTERS.find(f => f.id === filter)?.match ?? (() => true));
  const counts: Record<RunStatus, number> = { queued: 0, running: 0, succeeded: 0, failed: 0, cancelled: 0 };
  runs.forEach(r => { counts[r.status] += 1; });
  const finished = counts.succeeded + counts.failed + counts.cancelled;
  // 출처는 예외만 보인다. 전부 따까리 실측이면 열 자체를 없앤다.
  const showOrigin = shown.some(r => r.execution_origin !== 'local_measured');
  const exps = snap.data?.experiments ?? [];

  const invalidate = () => { void cache.invalidateQueries({ queryKey: KEY }); };
  const cancel = useMutation({ mutationFn: (id: string) => cancelRun(id, '사용자가 모니터에서 취소함'), onSuccess: () => { invalidate(); toast({ message: '취소를 요청했습니다.', tone: 'success' }); }, onError: e => toast({ message: errorText(e), tone: 'danger' }) });
  const start = useMutation({ mutationFn: (cfg: string[] | null) => runExperiment(expId as string, cfg), onSuccess: () => { invalidate(); toast({ message: '실행을 시작했습니다.', tone: 'success' }); }, onError: e => toast({ message: errorText(e), tone: 'danger' }) });
  const retry = useMutation({ mutationFn: (id: string) => retryRun(id), onSuccess: () => { invalidate(); toast({ message: '원본의 반복 번호와 시드로 새 실행을 만들었습니다.', tone: 'success' }); }, onError: e => toast({ message: errorText(e), tone: 'danger' }) });

  const host = runsQ.data?.host_gpu_status;
  const locks = runsQ.data?.active_locks ?? [];
  const lockObservations = runsQ.data?.lock_observations;
  const observedOwners = lockObservations?.basis === 'execution_owner_os_lock';
  const exp = detail.data?.experiment;
  const runDetailId = ctx.runId;
  const runForDialog = runs.find(r => r.id === runDetailId);

  return <div className="rs-monitor">
    <div className="rs-monitor__bar">
      <div className="tk-field rs-monitor__sel"><label className="tk-label" id="mon-exp-l" htmlFor="mon-exp">실험</label>
        <Select id="mon-exp" labelledBy="mon-exp-l" value={expId ?? ''} options={[{ value: '', label: ctx.studyId ? '이 연구의 모든 실행' : '모든 연구의 실행' }, ...exps.map(x => ({ value: x.id, label: experimentName(x) }))]} onChange={v => ctx.go({ experiment: v || null, run: null }, { replace: true })} /></div>
      <div className="tk-chips" role="group" aria-label="실행 상태 필터">{FILTERS.map(f => <Chip key={f.id} pressed={filter === f.id} onClick={() => setFilter(f.id)} count={runs.filter(f.match).length}>{f.label}</Chip>)}</div>
      <Button size="sm" onClick={() => { void runsQ.refetch(); }} busy={runsQ.isFetching}>새로고침</Button>
    </div>

    {runsQ.error && <Callout kind="caution">{errorText(runsQ.error)} <Button size="sm" onClick={() => void runsQ.refetch()}>다시 불러오기</Button></Callout>}

    <div className="rs-monitor__top">
      <Section title="실행 진행" hint={expId ? undefined : '실험을 고르면 그 실험의 설정별 진행을 봅니다.'}>
        {runsQ.isPending ? <Skeleton rows={2} /> : <>
          <p className="rs-progress__line"><strong>완료 {finished} / 전체 {runs.length}개 실행</strong>
            {counts.running > 0 && <Badge tone="info">실행 중 {counts.running}</Badge>}{counts.queued > 0 && <Badge>대기 {counts.queued}</Badge>}{counts.failed > 0 && <Badge tone="danger">실패 {counts.failed}</Badge>}{counts.cancelled > 0 && <Badge>취소 {counts.cancelled}</Badge>}</p>
          {runs.length > 0 && <progress className="rs-progress" value={finished} max={runs.length} aria-label={`완료한 실행 ${finished}개 / 전체 ${runs.length}개`} />}
          <p className="rs-muted">끝난 실행 수만 셉니다. 실행기가 실행 중 진행률을 알려 주는 경우에만 실행별 진행률이 표시되고, 남은 시간은 추정하지 않습니다.</p>
          {exp && <p className="rs-muted">{adapterLabel(exp.adapter_id)} · {STRATEGY[exp.strategy as Strategy]?.label ?? exp.strategy} · 주요 지표 {metricLabel(exp.primary_metric)}{metricLabel(exp.primary_metric) !== exp.primary_metric && <> <code className="tk-mono rs-code">{exp.primary_metric}</code></>}</p>}
        </>}
      </Section>
      <Section title="자원·실행기 상태">
        <ul className="rs-adapterlist">{adapters.filter(a => a.adapter_id !== 'external_report').map(a => <li key={a.adapter_id}>
          <span>{adapterLabel(a.adapter_id)}</span> {a.ready ? <Badge tone="success">준비됨</Badge> : <Badge tone="danger">사용 불가</Badge>}{a.reason && !a.ready && <span className="rs-reason">실행 환경이 준비되지 않았습니다. <code className="tk-mono rs-code">{a.reason}</code></span>}</li>)}
          {!adapters.length && <li className="rs-muted">실행기 상태를 받지 못했습니다.</li>}</ul>
        {!observedOwners ? <p className="rs-muted">서버에서 실행 소유권 관측 정보를 받지 못했습니다.</p> : <>
          {locks.length > 0 ? <p>관측된 실행 소유권: {locks.map((l, i) => <Badge key={i} tone="warning">{lockName(l)}</Badge>)}</p>
            : <p className="rs-muted">조회 범위에서 잠긴 실행 소유권을 관측하지 못했습니다.</p>}
          {(lockObservations?.unverified_run_ids.length ?? 0) > 0 && <p className="rs-muted">소유권 확인 불가 {lockObservations?.unverified_run_ids.length}건.</p>}
          {lockObservations?.truncated && <p className="rs-muted">최근 {lockObservations.candidate_limit}개 실행까지만 확인한 결과입니다.</p>}
          <p className="rs-muted">GPU·TTS 자원 점유를 확인한 결과는 아닙니다.</p>
        </>}
        {host && Object.keys(host).length > 0 && <details className="rs-advanced"><summary>호스트 GPU 상태</summary><FactList data={host} /></details>}
      </Section>
    </div>

    {expId && detail.data && !runs.length && !runsQ.isPending && exp?.adapter_id !== 'external_report' && <Callout kind="note" title="아직 실행하지 않은 실험입니다">
      설정 {detail.data.configurations.length}개를 실행합니다. <Button variant="primary" size="sm" busy={start.isPending} onClick={() => start.mutate(null)}>실험 실행</Button></Callout>}

    <Section title="실행 목록" hint={`${shown.length}개 표시 · 실패·취소한 실행도 숨기지 않습니다`}>
      {!runsQ.isPending && !shown.length && <Empty title={runs.length ? '이 상태의 실행이 없습니다' : '실행 기록이 없습니다'}>{ctx.studyId ? '실험 설계실에서 실험을 만들고 실행하면 여기에 나타납니다.' : '연구를 고르면 그 연구의 실행만 볼 수 있습니다.'}</Empty>}
      {shown.length > 0 && <div className="tk-datatable tk-datatable--sticky-col">
        <div className="tk-datatable__scroll" role="region" aria-label="실행 목록 (가로로 스크롤)" tabIndex={0}>
          <table><thead><tr><th scope="col">설정</th><th scope="col">상태</th><th scope="col" className="tk-datatable__num">반복</th><th scope="col">진행</th><th scope="col" className="tk-datatable__num">소요</th>{showOrigin && <th scope="col">출처</th>}<th scope="col">시작</th><th scope="col">실패 원인</th><th scope="col"><span className="tk-sr-only">작업</span></th></tr></thead>
            <tbody>{shown.map(r => <tr key={r.id} aria-selected={runDetailId === r.id}>
              <th scope="row" className="tk-datatable__clip" title={labelOf(r)}><button type="button" className="tk-link" onClick={() => ctx.go({ run: r.id })}>{labelOf(r)}</button></th>
              <td><RunStateText status={r.status} /></td>
              <td className="tk-datatable__num">{r.repeat_index}</td>
              <td>{r.progress === null || r.progress === undefined ? <span className="rs-muted">{ACTIVE.includes(r.status) ? '진행률 없음' : '—'}</span> : <><progress value={r.progress} max={1} aria-label="실행 진행률" /> {Math.round(r.progress * 100)}%</>}</td>
              <td className="tk-datatable__num">{fmtDuration(r.wall_seconds)}</td>
              {showOrigin && <td>{r.execution_origin === 'local_measured' ? null : <OriginBadge origin={r.execution_origin} provenance={r.provenance} />}</td>}
              <td>{fmtTime(r.started_at)}</td>
              <td className="rs-wrapcell">{reasonCell(r)}</td>
              <td>{ACTIVE.includes(r.status) ? <Button size="xs" variant="danger" busy={cancel.isPending && cancel.variables === r.id} onClick={() => cancel.mutate(r.id)}>취소</Button>
                : r.execution_origin === 'local_measured' || r.execution_origin === 'migrated_v1' ? <IconButton size="sm" aria-label="원 조건 다시 실행" title="원 조건 다시 실행" disabled={retry.isPending && retry.variables === r.id} onClick={() => retry.mutate(r.id)}><Icon name="retry" /></IconButton> : null}</td>
            </tr>)}</tbody></table>
        </div></div>}
      {!expId && shown.some(r => !ACTIVE.includes(r.status)) && <p className="rs-muted">실행 한 건의 조건을 유지해 다시 돌리려면 행 끝의 다시 실행 아이콘을 선택하세요.</p>}
    </Section>

    {expId && detail.data && exp?.adapter_id === 'external_report' && <Section title="외부 결과 입력" hint="이 서버에서 실행하지 않는 실험입니다. 다른 환경에서 측정한 값을 입력하면 같은 비교 화면에서 볼 수 있습니다.">
      <ExternalReportForm experimentId={expId} configurations={detail.data.configurations} />
    </Section>}

    {expId && detail.data && runs.some(r => r.status === 'succeeded') && <div className="rs-actions"><Button variant="primary" onClick={() => ctx.go({ view: 'analysis' })}>결과 비교·분석으로 이동</Button></div>}
    {runDetailId && <RunDetailDialog runId={runDetailId} configLabel={runForDialog ? labelOf(runForDialog) : undefined} onClose={() => ctx.go({ run: null })}
      configurations={detail.data?.configurations}
      onCancel={id => cancel.mutate(id)} onRerun={id => { retry.mutate(id); ctx.go({ run: null }); }}
      onOpenRelatedRun={id => ctx.go({ run: id })} />}
  </div>;
}
