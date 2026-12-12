// 결과물 화면(보관함·작업 공간·파일) 합성 데이터. 기본 stub 은 결과물이 전부 같은 세션·같은 종류라 날짜 묶음·유형 아이콘·출처 구분이 보이지 않았다.
// 시각은 실행 시각 기준이라 '오늘/이번 주/그 전' 묶음이 항상 나뉜다. 실제 미디어는 없고 내용은 캡처 래퍼가 응답한다.
// 모르는 경로는 undefined 를 돌려 다음 규칙으로 넘긴다.
const MIN = 60000;
const ago = (min) => new Date(Date.now() - min * MIN).toISOString();
const LONG_ID = 'VeryLongUnbrokenIdentifier_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const SESSIONS = [
  { id: 'rs-s1', title: '분기 매출 보고서 정리' },
  { id: 'rs-s2', title: '모바일 화면 여백 점검' },
  { id: 'rs-s3', title: '회의 영상 요약과 발표 자료' },
  { id: 'rs-s4', title: `매우 긴 제목의 세션 ${LONG_ID}` },
];
const sess = (s, i) => ({
  id: s.id, workspace_id: 'fixture', title: s.title, engine: 'claude', model: 'opus', effort: null, engine_session_id: null, kind: 'chat', parent_id: null, pool: 'personal',
  created_at: ago(60 * 24 * (i + 1)), updated_at: ago(60 * i), archived_at: null, active_run_id: null, last_run_status: i === 1 ? 'running' : 'completed',
});

// [id, 이름, kind, category, mime, 크기, 분 전, 세션, 출처, area]
const ROWS = [
  ['rs-md-1', '2분기 매출 분석.md', 'markdown', 'document', 'text/markdown', 18400, 25, 'rs-s1', 'agent', 'agent'],
  ['rs-img-1', '월별 매출 추이.png', 'image', 'image', 'image/png', 412000, 70, 'rs-s1', 'agent', 'agent'],
  ['rs-sh-1', '지역별 집계.xlsx', 'sheet', 'spreadsheet', 'application/vnd.ms-excel', 96000, 130, 'rs-s1', 'agent', 'agent'],
  ['rs-code-1', 'sales_report.py', 'code', 'code', 'text/x-python', 5200, 200, 'rs-s2', 'agent', 'agent'],
  ['rs-html-1', '여백 점검 결과.html', 'html', 'document', 'text/html', 42000, 60 * 30, 'rs-s2', 'agent', 'agent'],
  ['rs-img-2', '모바일 첫 화면.png', 'image', 'image', 'image/png', 280000, 60 * 31, 'rs-s2', 'user', 'files'],
  ['rs-pdf-1', '계약서 초안.pdf', 'pdf', 'document', 'application/pdf', 830000, 60 * 52, 'rs-s3', 'user', 'files'],
  ['rs-ppt-1', '분기 발표 자료.pptx', 'pptx', 'presentation', 'application/vnd.ms-powerpoint', 2400000, 60 * 53, 'rs-s3', 'agent', 'files'],
  ['rs-vid-1', '회의 하이라이트.mp4', 'video', 'video', 'video/mp4', 18400000, 60 * 80, 'rs-s3', 'agent', 'agent'],
  ['rs-md-2', '회의록 정리.md', 'markdown', 'document', 'text/markdown', 9100, 60 * 24 * 4, 'rs-s3', 'agent', 'files'],
  ['rs-md-3', `참고 자료 모음_${LONG_ID}.md`, 'markdown', 'document', 'text/markdown', 3300, 60 * 24 * 9, 'rs-s4', 'external', 'files'],
  ['rs-img-3', '로고 시안.png', 'image', 'image', 'image/png', 150000, 60 * 24 * 12, 'rs-s4', 'user', 'files'],
  ['rs-md-4', '메모 내보내기.md', 'markdown', 'document', 'text/markdown', 2100, 60 * 24 * 20, null, 'unknown', 'files'],
  ['rs-sh-2', '고객 목록.csv', 'sheet', 'spreadsheet', 'text/csv', 51000, 60 * 24 * 25, null, 'unknown', 'files'],
];
const art = ([id, filename, kind, category, mime, size, min, session_id, origin, area]) => ({
  id, workspace_id: 'fixture', session_id, run_id: null, filename, mime_type: mime, kind, category, source: origin === 'user' ? 'upload' : 'agent_output', origin, area,
  keep_reason: area === 'files' ? (origin === 'user' ? 'direct_upload' : 'user_button') : null, rel_path: `out/${filename}`, storage_mode: 'copy', size_bytes: size, sha256: '0',
  preview_status: kind === 'pptx' ? 'ready' : 'not_required', preview_mime: null, preview_error: null, export_policy: 'allow', downloadable: true, retention_until: null, created_at: ago(min),
});

const DIRS = ['docs', 'src', 'out', 'scripts'].map((n) => ({ name: n, rel_path: n, type: 'dir', size: null, modified_at: ago(300), sensitive: false }));
const FILES = [
  ['README.md', 4200, 90], ['package.json', 1800, 400], ['.env', 200, 900], [`매우 긴 이름의 보고서 파일 ${LONG_ID}.md`, 22000, 60 * 30], ['config.toml', 700, 60 * 70],
].map(([n, s, m]) => ({ name: n, rel_path: n, type: 'file', size: s, modified_at: ago(m), sensitive: n === '.env' }));

export function results(path, method, q) {
  if (method === 'GET' && path === 'artifacts') {
    let rows = ROWS.map(art);
    const sid = q.get('session_id');
    if (sid) rows = rows.filter((a) => a.session_id === sid);
    const area = q.get('area');
    if (area === 'files' || area === 'agent') rows = rows.filter((a) => a.area === area);
    const cat = q.get('category');
    if (cat) rows = rows.filter((a) => a.category === cat);
    const text = q.get('q');
    if (text) rows = rows.filter((a) => a.filename.includes(text));
    const off = Number(q.get('offset') ?? 0);
    return rows.slice(off, off + Number(q.get('limit') ?? 30));
  }
  const one = path.match(/^artifacts\/(rs-[a-z]+-\d+)$/);
  if (method === 'GET' && one) { const r = ROWS.find((x) => x[0] === one[1]); return r ? art(r) : undefined; }
  if (method === 'GET' && path === 'sessions') return SESSIONS.map(sess);
  const s = path.match(/^sessions\/(rs-s\d)$/);
  if (method === 'GET' && s) return sess(SESSIONS.find((x) => x.id === s[1]), 0);
  if (method === 'GET' && path === 'transfers/folders') {
    return { path: null, parent: null, roots: [{ name: 'ttakkari', path: '/Users/me/ttakkari' }], dirs: [], default: '/Users/me/ttakkari/inbox/2026-12', can_write: true };
  }
  if (method === 'GET' && /^workspaces\/[^/]+\/files$/.test(path)) return { rel_path: q.get('path') ?? '.', entries: [...DIRS, ...FILES], truncated: false };
  if (method === 'GET' && /^workspaces\/[^/]+\/search$/.test(path)) {
    const t = q.get('q') ?? '';
    return [...DIRS, ...FILES].filter((e) => e.name.includes(t)).map((e) => ({ ...e, rel_path: `docs/2026/${e.rel_path}` }));
  }
  return undefined;
}
