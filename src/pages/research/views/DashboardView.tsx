import { useQuery } from '@tanstack/react-query';
import { Badge } from '../../../ui/Badge';
import { Button } from '../../../ui/Button';
import { Icon } from '../../../ui/Icon';
import { errorText, listMethods } from '../api';
import { ExecutionStatusBadge, OriginBadge, PhaseBadge, RunStateBadge } from '../components/ExecutionStatusBadge';
import { Callout, Empty, ResearchRow, Section, Skeleton, StatItem, StatStrip } from '../components/parts';
import type { ResearchCtx } from '../context';
import { bestLabel, fmtPct, fmtTime } from '../format';
import { useAdapters, rk } from '../hooks';
import { adapterLabel, errorCodeNote, QUICK_STARTS } from '../labels';
import type { QuickStart, RecentRun } from '../types';

const NO_CODE = '원인 미기록';
function runName(r: RecentRun) { return r.experiment_name ?? '실험 ' + r.experiment_id.slice(0, 8); }

/** 대시보드: 열자마자 무엇을 연구 중이고, 어떤 방법을 시도할 수 있으며, 어떤 결과가 나왔는지 본다. */
export function DashboardView({ ctx }: { ctx: ResearchCtx }) {
  const { adapters, dashboard, isPending, error, refetch } = useAdapters(ctx.studyId);
  const d = dashboard;
  const hypo = useQuery({ queryKey: [...rk(), 'methods', 'dash-hypothesis'], queryFn: () => listMethods({ lifecycle_status: ['hypothesis'] }, 0, 5), staleTime: 60_000 });
  // 실행 가능 방법 수는 대시보드 counts 가 준다. 주지 않는 예전 서버에서만 방법 목록의 facet 으로 센다.
  const all = useQuery({ queryKey: [...rk(), 'methods', 'dash-all'], queryFn: () => listMethods({}, 0, 1), staleTime: 60_000, enabled: !!d && d.counts.fully_executable_methods === undefined });
  const cand = useQuery({ queryKey: [...rk(), 'methods', 'dash-candidate'], queryFn: () => listMethods({ lifecycle_status: ['candidate'] }, 0, 5), staleTime: 60_000 });
  const runs = d?.recent_runs ?? [];
  const best = (d?.best_results ?? []).filter(b => b.status === 'adopted');
  const active = ctx.studies.filter(s => s.phase !== 'completed' && s.phase !== 'archived');
  const ok = runs.filter(r => r.status === 'succeeded').length;
  const failed = runs.filter(r => r.status === 'failed');
  // 서버 전환으로 시작하지 못한 실행(GENERATION_REJECTED)은 취소로 기록되지만 원인은 실패와 같이 알려야 한다
  const trouble = runs.filter(r => r.status === 'failed' || r.error_code === 'GENERATION_REJECTED');
  const failReasons = Object.entries(trouble.reduce<Record<string, number>>((m, r) => { const k = r.error_code || NO_CODE; m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const unverified = runs.filter(r => r.status === 'succeeded' && !!r.execution_origin && r.execution_origin !== 'local_measured');
  const experimentsSeen = [...new Map(runs.map(r => [r.experiment_id, r])).values()].slice(0, 6);
  // 서버 템플릿에 화면 이동 정보가 있을 때만 쓰고, 없으면 시나리오 A~D 기본값을 쓴다
  const quick: QuickStart[] = d?.quick_start_templates?.some(t => t.view || t.filters) ? d.quick_start_templates : QUICK_STARTS;
  const execStatus = all.data?.facets.execution_status ?? {};
  const executable = d?.counts.fully_executable_methods ?? (all.data ? (execStatus.immediately_executable ?? 0) + (execStatus.tool_integrated ?? 0) : undefined);
  const runnable = d?.counts.executable_methods;
  const methodTotal = d?.counts.methods ?? all.data?.total;

  const startQuick = (q: QuickStart) => {
    if (q.method === 'new') { ctx.go({ view: 'library', method: 'new' }); return; }
    const patch: Record<string, string | null> = { view: q.view ?? 'library', method: q.method ?? null };
    for (const [axis, vals] of Object.entries(q.filters ?? {})) patch[axis === 'research_method' ? 'rmethod' : axis === 'execution_status' ? 'status' : axis] = vals?.join(',') ?? null;
    ctx.go(patch);
  };

  const quickSection = <Section title="빠른 시작" hint="대표 연구 흐름에서 바로 시작합니다.">
    <div className="rs-quick">{quick.map(q => <button key={q.id} type="button" className="rs-quick__card" onClick={() => startQuick(q)}>
      <span className="rs-quick__id" aria-hidden="true"><Icon name={q.method === 'new' ? 'plus' : 'play'} /></span><span className="rs-quick__title">{q.title}</span>{q.description && <span className="rs-quick__desc">{q.description}</span>}</button>)}</div>
  </Section>;

  const pct = executable !== undefined && methodTotal ? Math.round((executable / methodTotal) * 100) : undefined;
  const stats = isPending ? <Skeleton rows={2} /> : d && <StatStrip label="연구소 현황">
    <StatItem label="진행 중인 연구" value={active.length} />
    <StatItem label="등록된 방법" value={methodTotal?.toLocaleString('ko-KR') ?? '—'} />
    <StatItem label="지금 실행 가능한 방법" value={executable === undefined ? '—' : executable.toLocaleString('ko-KR')} sub={pct === undefined ? undefined : `전체의 ${pct}%`}
      hint={executable === undefined ? undefined : '파라미터가 모두 지원되는 방법' + (runnable !== undefined && runnable > executable ? ` · 일부 지원 포함 ${runnable.toLocaleString('ko-KR')}개` : '')} />
    <StatItem label="실행 중" value={d.counts.running_runs ?? 0} tone={d.counts.running_runs ? 'warning' : undefined} />
    <StatItem label="완료한 실행" value={d.counts.completed_runs ?? 0} />
  </StatStrip>;

  // 이어서 하던 연구가 있으면 그 연구와 최근 실험이 먼저, 시작점(빠른 시작)은 그 다음이다. 없으면 시작점이 맨 위다.
  const resume = <div className="rs-dash__grid">
    <Section title="진행 중인 연구">
      {!active.length ? <Empty title="진행 중인 연구가 없습니다" action={<Button size="sm" onClick={ctx.openStudyForm}>새 연구</Button>}>목표를 정해 연구를 시작하고 방법을 시도해 보세요.</Empty> :
        <ul className="rs-rows">{active.slice(0, 6).map(s => <ResearchRow key={s.id} title={s.title} sub={s.goal} badges={<PhaseBadge phase={s.phase} />} onOpen={() => ctx.go({ study: s.id, view: 'records' })} />)}</ul>}
    </Section>

    <Section title="최근 실험">
      {!experimentsSeen.length ? <p className="rs-muted">아직 실행한 실험이 없습니다.</p> : <ul className="rs-rows">{experimentsSeen.map(r => <ResearchRow key={r.experiment_id} title={runName(r)}
        sub={(r.adapter_id ? adapterLabel(r.adapter_id) + ' · ' : '') + (r.configuration_label ? r.configuration_label + ' · ' : '') + fmtTime(r.finished_at ?? r.started_at ?? r.created_at)}
        badges={<><RunStateBadge status={r.status} />{r.execution_origin && <OriginBadge origin={r.execution_origin} />}</>}
        onOpen={() => ctx.go({ view: 'analysis', experiment: r.experiment_id, ...(r.study_id ? { study: r.study_id } : {}) })} />)}</ul>}
    </Section>
  </div>;

  return <div className="rs-dash">
    {error && <Callout kind="caution">{errorText(error)} <Button size="sm" onClick={() => void refetch()}>다시 불러오기</Button></Callout>}
    {stats}
    {active.length ? <>{resume}{quickSection}</> : <>{quickSection}{resume}</>}

    <div className="rs-dash__grid">
      <Section title="주요 성능 변화" hint="채택한 결과의 기준 대비 변화입니다. 지표와 조건은 각 결과에 적혀 있습니다.">
        {!best.length ? <p className="rs-muted">채택한 결과가 아직 없습니다. 결과 분석에서 목표·지표·제약을 적고 채택하세요.</p> : <ul className="rs-rows">{best.slice(0, 5).map(b => <ResearchRow key={b.id}
          title={b.study_title ?? b.experiment_title ?? bestLabel(b)} sub={b.summary ?? b.rationale.split('\n')[0]}
          badges={b.rel_delta_pct !== null && b.rel_delta_pct !== undefined ? <Badge tone={b.rel_delta_pct === 0 ? undefined : 'info'}>{`${b.metric_label ?? b.primary_metric ?? '지표'} ${fmtPct(b.rel_delta_pct)}`}</Badge> : undefined} />)}</ul>}
      </Section>

      <Section title="성공·실패 요약" hint={runs.length ? `최근 실행 ${runs.length}건 기준` : undefined}>
        {!runs.length ? <p className="rs-muted">최근 실행이 없습니다.</p> : <>
          <StatStrip label="최근 실행 결과" compact><StatItem label="성공" value={ok} tone={ok ? 'positive' : undefined} /><StatItem label="실패" value={failed.length} tone={failed.length ? 'negative' : undefined} /><StatItem label="진행·대기" value={runs.filter(r => r.status === 'running' || r.status === 'queued').length} /></StatStrip>
          {failReasons.length > 0 && <><p className="rs-muted">자주 나온 실패 원인</p><ul className="rs-bullets">{failReasons.map(([k, n]) => <li key={k}>{k === NO_CODE ? k : <code className="tk-mono rs-code" title={errorCodeNote(k)}>{k}</code>} · {n}건</li>)}</ul></>}</>}
      </Section>

      <Section title="실행기 상태" actions={<Button size="sm" variant="ghost" onClick={() => ctx.go({ view: 'monitor' })}>모니터</Button>}>
        <ul className="rs-adapterlist">{adapters.map(a => <li key={a.adapter_id}><span>{adapterLabel(a.adapter_id)}</span> {a.adapter_id === 'external_report' ? <Badge tone="warning">직접 입력</Badge> : a.ready ? <Badge tone="success">준비됨</Badge> : <Badge tone="danger">사용 불가</Badge>}{a.reason && !a.ready && <span className="rs-reason">{a.reason}</span>}</li>)}
          {!adapters.length && !isPending && <li className="rs-muted">실행기 상태를 받지 못했습니다.</li>}</ul>
      </Section>

      <Section title="최적 결과물" hint="‘최적’은 목표·지표·제약에 따라 다릅니다.">
        {!best.length ? <p className="rs-muted">아직 없습니다.</p> : <ul className="rs-rows">{best.slice(0, 4).map(b => <ResearchRow key={b.id} title={bestLabel(b)} sub={b.rationale.split('\n')[0]}
          onOpen={() => ctx.go({ view: 'records', study: b.study_id })} />)}</ul>}
      </Section>

      <Section title="검증이 필요한 결과" hint="외부 보고이거나 직접 측정하지 않은 결과, 아직 후보인 방법입니다.">
        {!unverified.length && !cand.data?.items.length ? <p className="rs-muted">검증이 필요한 항목이 없습니다.</p> : <ul className="rs-rows">
          {unverified.slice(0, 4).map(r => <ResearchRow key={r.id} title={runName(r)} sub="따까리 실측이 아닙니다. 직접 실행으로 확인하세요." badges={r.execution_origin && <OriginBadge origin={r.execution_origin} />}
            onOpen={() => ctx.go({ view: 'analysis', experiment: r.experiment_id, ...(r.study_id ? { study: r.study_id } : {}) })} />)}
          {cand.data?.items.map(m => <ResearchRow key={m.id} title={m.name_ko || m.name} badges={<><Badge tone="warning">후보</Badge><ExecutionStatusBadge status={m.execution_status} /></>}
            onOpen={() => ctx.go({ view: 'library', method: m.slug })} />)}</ul>}
      </Section>

      <Section title="다음 연구 후보">
        {!hypo.data?.items.length && !active.some(s => s.next_actions.length) ? <p className="rs-muted">등록된 가설이나 다음 작업이 없습니다. ‘새 방법·가설’로 아이디어를 남겨 두세요.</p> : <ul className="rs-rows">
          {hypo.data?.items.map(m => <ResearchRow key={m.id} title={m.name_ko || m.name} sub={m.summary} badges={<Badge tone="info">가설</Badge>} onOpen={() => ctx.go({ view: 'library', method: m.slug })} />)}
          {active.filter(s => s.next_actions.length).slice(0, 3).map(s => <ResearchRow key={s.id} title={s.next_actions[0]} sub={s.title} />)}</ul>}
      </Section>
    </div>
  </div>;
}
