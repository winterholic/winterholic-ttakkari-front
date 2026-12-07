// Populated, synthetic reverse and creative-list states for layout checks.
// No real repository, account, media or network is needed.
const now = '2026-12-01T00:00:00Z';
const long = '좁은 화면에서 긴 경로와 비교 증거를 검증합니다. ';
const path = 'src/features/very-long-directory-name-without-spaces/very-long-implementation-file-name.ts';
const base = { id: 'fixture-reverse', kind: 'reconstruction', target: 'https://example.test/' + 'long-unbroken-target-'.repeat(6), title: '모바일 재현 비교 검증 작업', status: 'done', revision: 'a'.repeat(40), stage: 'summarize', error: null, created_at: now, updated_at: now, overview: long.repeat(3), workspace_id: 'fixture', output_path: '/tmp/fixture/reverse', session_id: 's1', verifier_session_id: 's1', target_type: 'cli', mode: 'analyze_reconstruct' };
const comparison = { id: 'long-cli', behavior: long.repeat(4), target_type: 'cli', original: { argv: ['node', path], stdout: long.repeat(10), exit_code: 0 }, replica: { argv: ['node', path], stdout: '결과 차이 ' + long.repeat(6), exit_code: 1 }, input: { path }, pre_state: {}, environment: { platform: 'fixture' }, evidence_level: 'observed', evidence: [], result: 'mismatch', functional_result: 'mismatch', difference: { path, detail: long.repeat(4) }, run_id: 'fixture-run' };
const detail = { ...base, stages: [{ key: 'request', label: '요청 접수', status: 'done', started_at: now, finished_at: now, evidence: [path], notes: [] }], result: { schema_version: 2, latest: { run_id: 'fixture-run', comparisons: [comparison] } }, rounds: [], activity: [], outputs: [], reconstruction: null };
export function reverseCreative(pathname) {
  if (pathname === 'reverse') return { items: [base] };
  if (pathname === 'reverse/fixture-reverse') return detail;
  if (pathname === 'creative/v2/plans') return [];
  if (pathname === 'creative/records') return { items: [], total: 0, counts: { g0: 0, v1: 0, lab: 0 }, kinds: [], engines: [], lab: { configured: false, available: false, skipped: [] }, skipped: [] };
  return undefined;
}
