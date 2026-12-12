// 스텁이 [] 를 돌려줘서 오류 경계로 떨어지던 화면용 합성 데이터(맥락 공유·NotebookLM·ArtCraft·하네스·디자인시스템·운영 로그·원격 데스크톱·지식 도서관·수집·TTS).
// 모양은 src/api/*Types.ts 와 각 화면 코드에서 읽어 맞췄다. 실제 계정·이메일·IP·저장소는 쓰지 않고(example.com·예약 대역만), 긴 한국어 제목·긴 영문 경로·여러 상태를 한 번에 섞는다.
// 모르는 경로는 undefined 를 돌려 stub.mjs 가 다음 규칙으로 넘긴다.
import { results } from './fixtures-results.mjs';
const now = '2026-10-17T00:00:00Z';
const ago = (min) => new Date(Date.parse(now) - min * 60000).toISOString();
const LONG_KO = '아주 긴 한국어 제목으로 작성된 공식 문서 정리와 모바일 화면 검증 보고서, 두 줄 이상으로 줄바꿈되어야 하는 경우';
const LONG_EN = 'very-long-organization-name/extremely-long-repository-name-without-breaks/src/features/deeply/nested/component/ImplementationDetailsController.generated.ts';
const LONG_ID = 'VeryLongUnbrokenIdentifier_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// ---------- 맥락 공유 (/api/context-sharing) ----------
const pub = (i, status = 'active') => ({ id: `pub${i}`, status, draft_id: `dr${i}`, digest: 'd'.repeat(64), snapshot_id: `snap${i}`, published_at: ago(60 * 24 * i), revoked_at: status === 'revoked' ? ago(30) : null });
const shareProjects = [
  { entity_id: 'ent1', name: '따까리 모바일 개편', aliases: ['ttakkari-mobile'], summary: '모바일 화면 개편과 디자인 시스템 정리 프로젝트의 공개용 맥락입니다.', scope: 'personal', source_count: 4, document_count: 18, slug: 'ttakkari-mobile', publication: pub(1), active_key_count: 2, active_link_count: 1, last_published_at: ago(120) },
  { entity_id: 'ent2', name: LONG_KO, aliases: [], summary: '회사 범위의 긴 이름 프로젝트. 아직 게시하지 않은 초안만 있습니다.', scope: 'work', source_count: 2, document_count: 7, slug: null, publication: null, active_key_count: 0, active_link_count: 0, last_published_at: null },
  { entity_id: 'ent3', name: LONG_EN, aliases: ['long-repo'], summary: '', scope: 'shared', source_count: 1, document_count: 3, slug: 'long-repo', publication: pub(3, 'superseded'), active_key_count: 1, active_link_count: 0, last_published_at: ago(60 * 24 * 9) },
  { entity_id: 'ent4', name: '철회된 연구 노트', aliases: [], summary: '게시를 철회한 프로젝트.', scope: 'personal', source_count: 1, document_count: 2, slug: 'retired-notes', publication: pub(4, 'revoked'), active_key_count: 0, active_link_count: 0, last_published_at: ago(60 * 24 * 30) },
];
const shareKey = (i, status, over = {}) => ({
  id: `key${i}`, project_slug: i % 2 ? 'ttakkari-mobile' : 'long-repo', label: i === 3 ? LONG_KO : `에이전트 연결 ${i}`, status, ttl_seconds: 7 * 86400, single_use: false,
  credential_type: 'reusable_api_v2', snapshot_policy: i % 2 ? 'latest' : 'pinned', pinned_snapshot_id: i % 2 ? null : 'snap3', scopes: i === 2 ? ['read'] : ['read', 'search'],
  last_used_at: status === 'active' ? ago(40) : null, usage_status: i === 4 ? 'unavailable' : 'available', issued_at: ago(60 * 24 * 3), expires_at: new Date(Date.parse(now) + (status === 'expired' ? -1 : 5) * 86400000).toISOString(),
  revoked_at: status === 'revoked' ? ago(20) : null, publication_id: 'pub1', ...over,
});
const shareKeys = [shareKey(1, 'active'), shareKey(2, 'active'), shareKey(3, 'expired'), shareKey(4, 'revoked'), shareKey(5, 'revoking', { single_use: true, credential_type: 'single_use_v1', scopes: undefined })];
const shareLinks = [{ id: 'lnk1', project_slug: 'ttakkari-mobile', label: '리뷰어 공유 링크', status: 'active', ttl_seconds: 3 * 86400, credential_type: 'share_link_v2', snapshot_policy: 'latest', pinned_snapshot_id: null, scopes: ['read'], last_used_at: null, usage_status: 'available', issued_at: ago(300), expires_at: new Date(Date.parse(now) + 2 * 86400000).toISOString(), revoked_at: null, publication_id: 'pub1' }];
const findings = [
  { rule: 'local_path', category: 'local_path', severity: 'medium', field: 'content', document_id: 'doc1', line: 12, excerpt: '/Users/example/work/project/notes.md 같은 로컬 경로' },
  { rule: 'internal_url', category: 'internal_url', severity: 'medium', field: 'content', document_id: 'doc2', line: 3, excerpt: 'http://intranet.example.test/wiki/' + 'segment/'.repeat(10) },
];
const draftDoc = (i) => ({ id: `doc${i}`, title: i === 2 ? LONG_KO : `설계 문서 ${i}`, logical_path: i === 2 ? LONG_EN : `docs/design/doc-${i}.md`, content: '## 개요\n\n공개해도 되는 설명 본문입니다.\n'.repeat(4), sha256: 'e'.repeat(64), source_refs: ['work-history/2026-10-17.md#L3'], source_revision: 'rev' + i, generated_at: ago(90), verified_at: i === 1 ? ago(30) : null, verified_by: i === 1 ? 'owner' : null, content_origin: 'indexed_chunks', edited: i === 3 });
const draftSummary = (i, status) => ({ id: `dr${i}`, entity_id: 'ent1', project_name: '따까리 모바일 개편', slug: 'ttakkari-mobile', title: i === 2 ? LONG_KO : `공개용 맥락 초안 ${i}`, summary: '외부에 보여줄 요약', status, revision: i, created_by: i === 3 ? 'agent' : 'owner', scope: 'personal', digest: 'a'.repeat(64), created_at: ago(60 * i), updated_at: ago(30 * i), document_count: 3, blocked: i === 2, finding_counts: { high: i === 2 ? 1 : 0, medium: 2 }, publication: status === 'published' ? pub(i) : null });
const draftFull = (i, status) => ({ ...draftSummary(i, status), documents: [1, 2, 3].map(draftDoc), preview: { digest: 'a'.repeat(64), blocked: i === 2, counts: { high: i === 2 ? 1 : 0, medium: 2 }, findings, limitations: ['정규식 기반 검사라 모든 개인정보를 찾지는 못합니다.'] } });
function contextSharing(p, method, q) {
  if (p === 'context-sharing/projects') return { gateway: { configured: true, missing: [], problems: [], control_host: 'gateway.example.test', public_url: 'https://share.example.test' }, projects: shareProjects };
  if (p === 'context-sharing/site') return { enabled: true, public_url: 'https://share.example.test', updated_at: ago(500) };
  if (p === 'context-sharing/keys') { const s = q.get('project_slug'); return { keys: s ? shareKeys.filter((k) => k.project_slug === s) : shareKeys }; }
  if (p === 'context-sharing/links') return { links: shareLinks };
  if (/^context-sharing\/projects\/[^/]+\/sources$/.test(p)) {
    const doc = (i) => ({ document_id: `doc${i}`, title: i === 2 ? LONG_KO : `원본 문서 ${i}`, logical_path: i === 2 ? LONG_EN : `docs/source-${i}.md`, chunk_count: 4 + i, chars: 2400 * i, source_revision: 'r' + i, indexed_at: ago(200) });
    return { entity_id: 'ent1', name: '따까리 모바일 개편', scope: 'personal', sources: [
      { source_id: 's1', label: '작업 기록', category: 'work-history', scope: 'personal', enabled: true, truncated: false, documents: [1, 2, 3].map(doc) },
      { source_id: 's2', label: '꺼진 출처', category: 'notes', scope: 'personal', enabled: false, truncated: false, documents: [] },
      { source_id: 's3', label: '많은 문서가 있는 출처', category: 'docs', scope: 'personal', enabled: true, truncated: true, documents: [4, 5].map(doc) },
    ] };
  }
  if (p === 'context-sharing/drafts') return { drafts: [draftSummary(1, 'published'), draftSummary(2, 'draft'), draftSummary(3, 'draft')], total: 3, limit: 50, offset: 0 };
  const d = p.match(/^context-sharing\/drafts\/([^/]+)$/);
  if (d) { const i = Number(d[1].replace('dr', '')) || 1; return draftFull(i, i === 1 ? 'published' : 'draft'); }
  return undefined;
}

// ---------- NotebookLM (/api/notebooklm) ----------
const nlmStatus = {
  account_id: 'primary', state: 'ready', message: null, logged_in: true, reauth_required: false, cooldown_until: null, retry_after: null, last_ok_at: ago(12), last_checked_at: ago(3), last_error_code: null,
  session: { stored: true, cookie_names: ['SID', 'HSID'], permissions_ok: true, encrypted: false, protection: '소유자 전용 파일 권한(0600/0700)만 사용합니다. 암호화하지 않습니다.' },
  login: { state: 'idle', message: null, active: false, started_at: null, finished_at: null }, browser_available: true, backend: 'notebooklm-py',
  capabilities: [['notebooks', true], ['sources.url', true], ['sources.youtube', true], ['sources.text', true], ['sources.file', true], ['query.citations', true], ['audio_overview', false], ['research', false]]
    .map(([name, available]) => ({ name, available, reason: available ? null : '이번 단계 범위 밖이라 연결하지 않았습니다.' })),
  limits: { concurrency: 2, read_retry_max: 2, request_timeout_seconds: 60, query_timeout_seconds: 180 }, metrics: { counters: { 'list.ok': 14, 'query.ok': 6 }, latency: { query: { count: 6, avg_ms: 4200, max_ms: 9100 } }, scope: 'process' },
};
const nbs = [
  { id: 'nb1', title: 'AI 논문 리서치', source_count: 3, created_at: ago(60 * 24 * 20), updated_at: ago(180), is_owner: true },
  { id: 'nb2', title: LONG_KO, source_count: 12, created_at: ago(60 * 24 * 9), updated_at: ago(60 * 24), is_owner: true },
  { id: 'nb3', title: LONG_EN, source_count: 0, created_at: ago(60 * 24 * 2), updated_at: null, is_owner: false },
];
const nlmSources = [
  { id: 's1', title: 'Attention Is All You Need', kind: 'pdf', url: null, status: 'ready', created_at: ago(5000), word_count: 8200 },
  { id: 's2', title: '트랜스포머 해설 영상 ' + LONG_KO, kind: 'youtube', url: 'https://www.youtube.com/watch?v=abc123', status: 'processing', created_at: ago(20), word_count: null },
  { id: 's3', title: '붙여넣은 메모', kind: 'pasted_text', url: null, status: 'error', created_at: ago(900), word_count: 120 },
  { id: 's4', title: null, kind: 'web_page', url: 'https://example.com/' + 'very-long-path-segment/'.repeat(5), status: 'ready', created_at: ago(1000), word_count: 3400 },
];
const nlmJob = (id, status, over = {}) => ({ id, kind: 'source_add_url', notebook_id: 'nb1', status, params: { url: 'https://example.com/post', kind: 'url' }, result: null, error_code: null, error: null, cancel_requested: false, created_at: ago(15), started_at: ago(14), finished_at: status === 'running' || status === 'queued' ? null : ago(10), ...over });
function notebooklm(p) {
  if (p === 'notebooklm/auth/status') return nlmStatus;
  if (p === 'notebooklm/notebooks') return nbs;
  const n = p.match(/^notebooklm\/notebooks\/([^/]+)$/);
  if (n) return { ...(nbs.find((x) => x.id === n[1]) ?? nbs[0]), sources: nlmSources };
  if (p === 'notebooklm/jobs') return [nlmJob('j1', 'running'), nlmJob('j2', 'succeeded'), nlmJob('j3', 'failed', { error_code: 'source_rejected', error: '소스를 읽지 못했어요. 주소가 공개 페이지인지 확인해 주세요.' }), nlmJob('j4', 'queued')];
  return undefined;
}

// ---------- ArtCraft (/api/artcraft) ----------
const CATS = [
  ['photo', '사진·이미지', '이미지', 'ready', ['Krita', 'darktable']], ['vector', '벡터·로고', '이미지', 'ready', ['Inkscape']], ['ui', 'UI 목업', '이미지', 'limited', ['Penpot']], ['layout', '지면·레이아웃', '이미지', 'limited', ['Scribus']],
  ['video', '영상 편집', '영상·소리', 'ready', ['Kdenlive', 'FFmpeg']], ['motion', '모션 그래픽', '영상·소리', 'experimental', ['Blender']], ['audio', '오디오 편집', '영상·소리', 'ready', ['Audacity']],
  ['pdf', 'PDF 정리', '문서', 'ready', ['LibreOffice']], ['doc', '문서 작성', '문서', 'ready', ['LibreOffice']], ['slides', '슬라이드', '문서', 'limited', ['LibreOffice']], ['sheet', '스프레드시트', '문서', 'limited', ['LibreOffice']],
  ['cad', '도면·3D', '도면', 'experimental', ['FreeCAD']],
];
const SECTIONS = ['이미지', '영상·소리', '문서', '도면'];
const CAT_ICON = { photo: 'image', vector: 'pen-tool', ui: 'smartphone', layout: 'layout', video: 'film', motion: 'sparkles', audio: 'music', pdf: 'file-pdf', doc: 'file-text', slides: 'presentation', sheet: 'sheet', cad: 'ruler' };
const category = ([id, title, section, level, apps]) => ({
  id, section, title, tagline: `${title} 작업을 말로 시켜요`, icon: CAT_ICON[id] ?? 'image', maturity: { level, label: level === 'ready' ? '바로 쓸 수 있어요' : level === 'limited' ? '일부 제한' : '실험 중', summary: '검증된 범위 안에서 동작해요.' },
  apps: apps.map((a) => ({ app: a.toLowerCase(), title: a, role: '주 작업 앱', installed: a !== 'Blender' })), can: ['파일을 올리면 결과 파일을 돌려줘요', '여러 번 고쳐 달라고 할 수 있어요'], cannot: ['원본을 직접 덮어쓰지 않아요'],
  accepts: ['png', 'jpg', 'pdf'], outputs: ['png', 'pdf'], templates: [{ id: `${id}-t1`, title: '기본 정리', prompt: '올린 파일을 깔끔하게 정리해 줘', example: '배경을 지우고 크기를 맞춰 줘', min_files: 1, apps: apps.map((a) => a.toLowerCase()), options: [{ id: 'size', label: '크기', default: 'm', choices: [{ value: 's', label: '작게' }, { value: 'm', label: '보통' }] }] }],
});
const catalog = { sections: SECTIONS.map((s) => ({ id: s, title: s, categories: CATS.filter((c) => c[2] === s).map((c) => c[0]) })), categories: CATS.map(category), available: true, unavailable_reason: null, workspace_id: 'fixture', workspace_error: null, limits: { files: 10, prompt: 8000 } };
const acTask = (i, state, over = {}) => ({
  id: `act${i}`, session_id: `acs${i}`, category: CATS[i % CATS.length][0], title: i === 2 ? LONG_KO : i === 5 ? LONG_EN : `작업물 정리 ${i}`, apps: ['krita'], template_id: null, state, round_count: 1 + (i % 3), output_count: state === 'done' ? 2 : 0,
  last_run_id: `acr${i}`, error: state === 'failed' ? '앱을 열지 못했어요(실행 파일 없음)' : null, progress: state === 'running' ? '레이어를 정리하는 중' : null, waiting_reason: state === 'queued' ? '앞선 작업이 끝나기를 기다려요' : null, created_at: ago(40 * i), updated_at: ago(5 * i), archived_at: null, ...over,
});
const acTasks = [acTask(1, 'running'), acTask(2, 'queued'), acTask(3, 'done'), acTask(4, 'failed'), acTask(5, 'done'), acTask(6, 'cancelled'), acTask(7, 'interrupted'), acTask(8, 'done')];
const acOut = (i) => ({
  id: `aco${i}`, workspace_id: 'fixture', session_id: 'acs3', run_id: 'acr3', filename: i === 2 ? `${LONG_KO}_${LONG_ID}.png` : `결과물-${i}.png`, mime_type: 'image/png', kind: 'image', source: 'agent', area: 'files', rel_path: `out/result-${i}.png`, storage_mode: 'copy', size_bytes: 120000 * i,
  sha256: '0', preview_status: 'not_required', preview_mime: null, preview_error: null, export_policy: 'allow', downloadable: true, retention_until: null, created_at: ago(30 * i),
});
const acApp = (app, title, over = {}) => ({
  app, title, domain: `${app}.example.test`, site_status: 'ok', installed: { release: '1.4.0', cli_ok: true, cli_version: `${app} 1.4.0`, bundle_installed: true, source_build: null }, latest: { tag: 'v1.4.0', update_available: false, checked_at: ago(30) },
  smoke: { ts: ago(60), source: 'ttakkari', error: null, passed: 12, total: 12, failed: [], mcp: { ok: true, tools: 24 }, mcp_flow: { ok: true, calls: 6 }, gui: { started: true, inspect: true, screenshot: true } },
  mcp: { ok: true, tool_count: 24, ms: 120, error: null }, gui: { running: false, listening: false, port: null, transport: 'none' }, auth: { mode: 'none', label: '인증 없음', protected: false }, healthy: true, known_bugs: [], ...over,
});
function artcraft(p, method, q) {
  if (p === 'artcraft/apps') return { generated_at: ago(2), stale: false, error: null, apps: [acApp('krita', 'Krita', { gui: { running: true, listening: true, port: 7701, transport: 'tcp' } }), acApp('inkscape', 'Inkscape'), acApp('kdenlive', 'Kdenlive', { healthy: false, latest: { tag: 'v1.5.0', update_available: true, checked_at: ago(30) } }), acApp('audacity', 'Audacity')], remote: { checked_at: ago(10), attempted_at: ago(10), error: null, checking: false }, jobs: [] };
  if (p === 'artcraft/bugs') return { bugs: [], summary: {}, updated_at: ago(5) };
  if (p === 'artcraft/agent-config') return { servers: [], config: '', paths: [] };
  const am = p.match(/^artifacts\/((?:aco|acin)\d+)$/);
  if (am) return { ...acOut(Number(am[1].replace(/\D/g, '')) || 1), id: am[1] };
  if (p === 'artcraft/catalog') return catalog;
  if (p === 'artcraft/tasks') { const c = q.get('category'); const items = acTasks.filter((t) => !c || t.category === c); return { items: q.get('state') === 'active' ? items.filter((t) => ['queued', 'running'].includes(t.state)) : items }; }
  const t = p.match(/^artcraft\/tasks\/([^/]+)$/);
  if (t && method === 'GET') {
    const task = acTasks.find((x) => x.id === t[1]) ?? acTasks[2];
    const round = (idx, state) => ({ id: `r${idx}`, index: idx, status: state, state, prompt: idx === 1 ? '사진 배경을 지우고 로고를 오른쪽 아래에 넣어 줘' : '로고를 조금 더 작게 해 줘. ' + LONG_KO, result_text: state === 'done' ? '배경을 제거하고 로고를 배치했어요.' : null, messages: ['앱을 열었어요.', '배경을 제거했어요.'], error: null, options: { size: 'm' }, use_previous: idx > 1, inputs: [acOut(1)], outputs: state === 'done' ? [acOut(2), acOut(3)] : [], progress: null, waiting_reason: null, created_at: ago(60 - idx * 10), started_at: ago(59 - idx * 10), finished_at: state === 'done' ? ago(50 - idx * 10) : null });
    return { ...task, options: { size: 'm' }, rounds: [round(1, 'done'), round(2, task.state === 'running' ? 'running' : 'done')] };
  }
  if (p === 'artcraft/outputs') return { items: [1, 2, 3, 4, 5, 6].map((i) => ({ artifact: acOut(i), task_id: `act${i}`, task_title: acTasks[i % acTasks.length].title, category: acTasks[i % acTasks.length].category, run_id: 'acr3' })), has_more: true };
  return undefined;
}

// ---------- 하네스 (/api/harness) ----------
const HCON = [['instruction', '지침'], ['skill', '스킬'], ['hook', '훅'], ['setting', '설정'], ['mcp', 'MCP'], ['memory', '메모리'], ['agent', '에이전트'], ['plugin', '플러그인']];
const hcard = (id, label, short, kind, blurb, total, over = {}) => ({ id, label, short, kind, blurb, exists: total > 0, total, present: Math.max(0, total - 2), missing: total ? 2 : 0, inactive: total ? 1 : 0, warnings: over.warnings ?? 0, concerns: HCON.slice(0, 5).map(([cid, cl], i) => ({ id: cid, label: cl, total: total ? 3 + i * 4 : 0, present: total ? 3 + i * 4 : 0 })), ...over });
const hgroups = [
  hcard('claude', 'Claude Code', 'Claude', 'main', 'CLAUDE.md, 스킬, 훅, MCP 등 Claude Code 전역 설정', 84, { warnings: 3 }),
  hcard('codex', 'Codex CLI', 'Codex', 'main', 'AGENTS.md 와 config.toml 기반 전역 설정', 31),
  hcard('muse', 'Muse', 'Muse', 'main', '주력 엔진이 아닌 보조 엔진의 지침', 6),
  hcard('qwen', 'Qwen Code', 'Qwen', 'main', '로컬 Qwen 코드 에이전트', 0),
  hcard('antigravity', 'Antigravity', 'Antigravity', 'main', 'GEMINI.md 와 규칙, 워크플로', 12, { warnings: 1 }),
  hcard('ttakkari', '따까리', '따까리', 'ttakkari', '접수·기획·작업자 세션에 주입되는 프롬프트와 가드', 58),
  hcard('projects', '프로젝트별', '프로젝트', 'projects', '각 프로젝트 폴더의 지침과 설정', 120, { projects: 9, company_projects: 2, warnings: 4 }),
];
const hsummary = {
  generated_at: 1792195200, total: 311, present: 289,
  categories: HCON.map(([id, label], i) => ({ id, label, total: 40 - i * 3, present: 38 - i * 3, missing: 2, inactive: i % 3, warnings: i === 0 ? 4 : 0 })),
  engines: [{ id: 'claude', total: 120 }, { id: 'codex', total: 60 }, { id: 'ttakkari', total: 58 }], scopes: [{ id: 'global', total: 150 }, { id: 'project', total: 120 }], warning_total: 8,
  warning_kinds: { broken_ref: 3, duplicate: 2, too_long: 2, other: 1 },
  warnings: [
    { item_id: 'h1', name: 'CLAUDE.md', category: 'instruction', engine: 'claude', kind: 'too_long', message: '문서가 12,000자를 넘어요', count: 1 },
    { item_id: 'h2', name: LONG_EN, category: 'skill', engine: 'claude', kind: 'broken_ref', message: '참조한 파일을 찾을 수 없어요', count: 2 },
    { item_id: 'h3', name: 'review', category: 'skill', engine: 'codex', kind: 'duplicate', message: '같은 이름의 스킬이 두 곳에 있어요', count: 1 },
  ],
  session_kinds: ['desk', 'lead', 'worker'], layer_engines: ['claude', 'codex'], groups: hgroups,
  labels: { concerns: Object.fromEntries(HCON), layers: { global: '전역', project: '프로젝트' }, groups: { claude: 'Claude Code', codex: 'Codex CLI' } },
};
const hrow = (i, over = {}) => ({
  id: `hi${i}`, category: HCON[i % HCON.length][0], name: i === 2 ? LONG_EN : i === 3 ? LONG_KO : `item-${i}.md`, group: 'global', description: i % 2 ? '세션 시작 시 읽는 전역 지침' : '', scope: 'global', engine: 'claude', sessions: ['lead', 'worker'], source: 'file',
  path: i === 2 ? '/Users/example/.claude/' + LONG_EN : `/Users/example/.claude/item-${i}.md`, mtime: 1792000000 + i * 3600, present: i !== 5, active: i === 4 ? false : true, active_note: '', kind: 'markdown', chars: 800 * i, lines: 20 * i, masked: i === 6 ? 2 : 0,
  warnings: i === 3 ? ['문서가 길어요'] : [], alias_of: null, hgroup: 'claude', concern: HCON[i % HCON.length][0], layer: 'global', project: '', pool: '', ...over,
});
function harness(p, method, q) {
  if (p === 'harness') return hsummary;
  if (p === 'harness/items') return { total: 8, items: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => hrow(i)), next_cursor: null, facets: { groups: ['global'] } };
  const it = p.match(/^harness\/items\/([^/]+)$/);
  if (it) return { ...hrow(1), body: '# 지침 본문\n\n- 항상 한국어로 답한다.\n- 근거 없는 완료 선언을 하지 않는다.\n', offset: 0, next_offset: null, truncated_source: false, real_path: null, frontmatter: { name: 'sample' }, meta: {}, crumb: [{ kind: 'group', id: 'claude', label: 'Claude Code' }], layer_label: '전역', counterparts: { items: [], concerns: [] } };
  const g = p.match(/^harness\/groups\/([^/]+)$/);
  if (g) {
    const card = hgroups.find((x) => x.id === g[1]) ?? hgroups[0];
    return { id: card.id, label: card.label, kind: card.kind, blurb: card.blurb, exists: card.exists, total: card.total, present: card.present, missing: card.missing, inactive: card.inactive, warnings: card.warnings,
      concerns: HCON.map(([id, label], i) => ({ id, label, exists: i < 6, total: 10 - i, present: 10 - i, missing: 0, inactive: 0, warnings: 0 })),
      layers: [{ id: 'global', label: '전역', note: '모든 프로젝트에 적용', order: 1, evidence: 'code', applies: true, total: 20, present: 20, missing: 0, inactive: 0, warnings: 0, concerns: { instruction: 2, skill: 12 } },
        { id: 'project', label: '프로젝트', note: '폴더별 지침', order: 2, evidence: 'external', applies: true, total: 8, present: 8, missing: 0, inactive: 0, warnings: 1, concerns: { instruction: 8 } }], notes: ['값은 서버에서 마스킹돼요.'] };
  }
  if (p === 'harness/projects') return { projects: [
    { key: 'proj-a', name: 'winterholic-ttakkari', container: '~/development/projects', pool: 'personal', engines: { claude: 12, codex: 6 }, concerns: { instruction: 4, skill: 10 }, total: 18, present: 18, missing: 0, inactive: 0, warnings: 1 },
    { key: 'proj-b', name: LONG_EN, container: '~/development/work', pool: 'company', engines: { claude: 3 }, concerns: { instruction: 3 }, total: 3, present: 3, missing: 0, inactive: 0, warnings: 0 },
  ], total: 2, scanned: 14, without_harness: ['scratch-notes'], company: 1 };
  if (p === 'harness/layers') return { session: q.get('session') ?? 'worker', session_label: '작업자', engine: q.get('engine') ?? 'claude', pool: 'personal', layers: [], notes: [], prompt_chars: 0, applied: 0, total: 0, external: 0 };
  return undefined;
}

// ---------- 디자인시스템 (/api/design-systems) ----------
const dsRev = '3f2a9c1d7e5b4a8c9d0e1f2a3b4c5d6e7f8a9b0c';
const dsCatalog = { revision: dsRev, source_mode: 'committed', items: [
  { id: 'ttakkari', name: '따까리 디자인시스템', version: '2.4.0', counts: { token: 214, document: 18, component: 42, example: 9 } },
  { id: 'sample-long', name: LONG_KO, version: '0.1.0', counts: { token: 12, document: 2, component: 3, example: 1 } },
] };
const dsRow = (i, kind) => ({ id: `${kind}:${i}`, kind, title: kind === 'token' ? `--tk-color-${i === 2 ? 'a-very-long-semantic-token-name-' + LONG_ID : 'surface-' + i}` : kind === 'example' ? `preview-${i}.html` : `${kind}-${i}.md`, source: `file:ttakkari/${kind}s/${kind}-${i}`, excerpt: kind === 'token' ? '표면 배경에 쓰는 색' : '설명 문단의 첫 줄을 잘라 보여줘요. '.repeat(2), type: kind === 'token' ? 'color' : null, css_variable: kind === 'token' ? `--tk-color-surface-${i}` : undefined, values: kind === 'token' ? { light: '#ffffff', dark: '#14161a' } : undefined });
function designSystems(p, method, q) {
  if (p === 'design-systems') return dsCatalog;
  let m = p.match(/^design-systems\/([^/]+)\/items$/);
  if (m) { const kind = q.get('kind') ?? 'example'; return { revision: dsRev, system: m[1], total: 6, items: [1, 2, 3, 4, 5, 6].map((i) => dsRow(i, kind)), next_cursor: null }; }
  m = p.match(/^design-systems\/([^/]+)\/item$/);
  if (m) { const id = q.get('item') ?? 'token:1'; const kind = id.split(':')[0]; const theme = (v) => ({ raw: v, resolved: v, type: 'color', description: '표면 색', references: [], source: 'tokens/color.json', pointer: '/color/surface', error: null });
    return { revision: dsRev, system: m[1], id, kind, title: dsRow(1, kind).title, source: 'tokens/color.json', type: 'color', description: '표면 색', css_variable: '--tk-color-surface-1', light: theme('#ffffff'), dark: theme('#14161a'), content: '# 문서\n\n본문 설명입니다.\n', offset: 0, total_chars: 20, next_offset: null }; }
  m = p.match(/^design-systems\/([^/]+)\/preview$/);
  if (m) return { revision: dsRev, system: m[1], source: 'examples/preview.html', html: '<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;padding:16px"><h1>미리보기</h1><p>디자인시스템 예시 화면</p><button>버튼</button></body>', sections: [{ id: 'buttons', title: '버튼' }, { id: 'forms', title: '폼' }], warnings: [] };
  return undefined;
}

// ---------- 운영 로그 (/api/ops-logs) ----------
const opsIssue = (i, status, level, source, over = {}) => ({ id: `LOG-${i}`, title: i === 2 ? `${LONG_KO} 처리 중 예외` : i === 3 ? `Unhandled exception in ${LONG_EN}` : `작업자 세션 시작 실패 ${i}`, source, level, status, count: 3 * i, first_seen: ago(60 * 24 * i), last_seen: ago(7 * i), release: i % 2 ? 'e8415e3' : 'a1b2c3d', culprit: i === 3 ? LONG_EN : 'ttakkari.worker.start', regressed: i === 4 ? 1 : 0, ...over });
const opsIssues = [opsIssue(1, 'unresolved', 'error', 'worker'), opsIssue(2, 'unresolved', 'fatal', 'api'), opsIssue(3, 'unresolved', 'warning', 'code'), opsIssue(4, 'unresolved', 'error', 'deploy'), opsIssue(5, 'resolved', 'error', 'run'), opsIssue(6, 'ignored', 'warning', 'process')];
function opsLogs(p, method, q) {
  if (p === 'ops-logs/issues') { const s = q.get('status') ?? 'unresolved'; const items = opsIssues.filter((x) => x.status === s && (!q.get('source') || x.source === q.get('source'))); return { total: items.length, items, next_cursor: null }; }
  const d = p.match(/^ops-logs\/issues\/([^/]+)$/);
  if (d && method === 'GET') {
    const issue = opsIssues.find((x) => x.id === d[1]) ?? opsIssues[0];
    return { issue: { ...issue, first_release: 'a1b2c3d', resolved_at: null, resolved_release: null, last_regressed_at: null, tags: { engine: 'claude', pool: 'personal' }, notes: [{ at: ago(60), by: 'owner', text: '재현 확인 중' }] },
      latest_event: { event_id: 91, at: ago(7), level: issue.level, release: issue.release, message: '세션을 시작하지 못했어요: ' + LONG_EN, tags: { run: 'r1' }, ref: 'run:r1', stack: 'Traceback (most recent call last):\n  File "worker/start.py", line 42, in start\n    raise RuntimeError("boom")\nRuntimeError: boom', breadcrumbs: [{ ts: ago(8), message: 'run queued' }, 'run started'] },
      earlier_events: [{ event_id: 90, at: ago(60), release: 'a1b2c3d', message: '이전 발생' }], releases: [{ release: 'e8415e3', events: 5 }, { release: 'a1b2c3d', events: 4 }], recent_hours: Array.from({ length: 12 }, (_, h) => ({ hour: ago(60 * (12 - h)), count: (h * 3) % 7 })) };
  }
  if (p === 'ops-logs/trend') { const unit = q.get('unit') ?? 'hour'; const n = unit === 'day' ? 14 : 24; return { unit, hours: Number(q.get('hours') ?? 24), points: Array.from({ length: n }, (_, i) => ({ at: ago((n - i) * (unit === 'day' ? 1440 : 60)), count: (i * 5) % 9 })), total: 96 }; }
  if (p === 'ops-logs/deploys') return { items: [
    { job_id: 'dep1', revision: 'e8415e3', status: 'succeeded', created_at: ago(120), updated_at: ago(110), strategy: 'rolling' },
    { job_id: 'dep2', revision: 'a1b2c3d', status: 'failed', created_at: ago(60 * 24), updated_at: ago(60 * 24 - 5), strategy: 'rolling', issue: 'LOG-4', cause: 'health_check_timeout', stage: 'verify', error: '새 버전이 응답하지 않아 되돌렸어요' },
    { job_id: 'dep3', revision: null, status: 'running', created_at: ago(3), updated_at: ago(1), strategy: null, stage: 'build' },
  ] };
  const dl = p.match(/^ops-logs\/deploys\/([^/]+)\/log$/);
  if (dl) return { job_id: dl[1], revision: 'e8415e3', status: 'failed', stage: 'verify', cause: 'health_check_timeout', error: '새 버전이 응답하지 않아 되돌렸어요', log: { exists: true, bytes: 2048, lines: 40 }, sections: [{ from_line: 30, to_line: 34, text: 'verify: waiting for /health\nverify: timeout after 60s\nrollback: started' }], tail: 'rollback: done\n', truncated: false };
  return undefined;
}

// ---------- 주식 (/api/stocks) ----------
function stocks(p) {
  const run = (i, kind, status) => ({ id: `tr${i}`, kind, status, message: status === 'login_required' ? '로그인 세션이 없어요' : null, logged_in: status === 'ready', page_title: '토스증권', api_paths: status === 'ready' ? ['/api/v1/a', '/api/v1/b'] : [], duration_ms: 1840 + i * 90, request_source: 'manual', created_at: ago(30 * (i + 1)), updated_at: ago(30 * (i + 1)) });
  if (p === 'stocks/overview') return [{ id: 'tossinvest', name: '토스증권', state: 'login_required', checked_at: ago(40), detail: '/stocks/tossinvest' }];
  if (p === 'stocks/tossinvest/status') return { state: 'login_required', message: '저장된 로그인이 만료됐어요. 로그인 창을 열어 다시 로그인해 주세요.', logged_in: false, checked_at: ago(40), browser_available: true, profile_exists: true, check_interval_seconds: 300, last_run: run(0, 'check', 'login_required') };
  if (p === 'stocks/tossinvest/runs') return [run(0, 'check', 'login_required'), run(1, 'sync', 'ready'), run(2, 'check', 'ready')];
  if (p === 'stocks/tossinvest/login-help') return { profile_dir: '/Users/me/.ttakkari/toss', profile_exists: true, cookie_hosts: ['tossinvest.com'], steps: ['로그인 창을 열어요.', '토스증권에 로그인해요.', '창을 닫고 연결 확인을 눌러요.'], open_command: ['open', '-a', 'Google Chrome', 'https://www.tossinvest.com'], note: '로그인 정보는 이 컴퓨터의 전용 프로필에만 남아요.' };
  return undefined;
}

// ---------- 원격 데스크톱 (/api/remote-desktop) ----------
function remoteDesktop(p) {
  if (p === 'remote-desktop/devices') return { devices: [
    { id: 'mac-studio', name: 'Mac Studio', host: '127.0.0.1', port: 5900 },
    { id: 'macbook', name: 'MacBook Pro (회의실용으로 쓰는 아주 긴 기기 이름)', host: '100.64.0.12', port: 5900 },
    { id: 'lab-mini', name: 'Lab mini', host: '192.0.2.44', port: 5901 },
  ] };
  return undefined;
}

// ---------- 지식 도서관 (/api/assistant/kb) ----------
const kbSrc = { id: 'ks1', kind: 'web', source_key: 'k8s:deploy', locator: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/', sha256: 'a'.repeat(64), byte_size: 48120, media_type: 'text/html', collected_at: ago(600) };
const kbDocTitles = ['Kubernetes Deployment 가이드', LONG_KO, 'Valkey 2026 변경점 요약', LONG_EN, 'OWASP Top 10 개요', 'Transformer 구조 정리'];
const kbDomains = ['dev-infra', 'dev-infra', 'dev-infra', 'security', 'security', 'ai'];
const kbStatus = ['ready', 'degraded', 'running', 'held', 'failed', 'ready'];
const kbDoc = (i) => ({ id: `d${i}`, doc_key: `manual:doc-${i}`, title: kbDocTitles[i % 6], lang: 'ko', created_at: ago(60 * 24 * (i + 1)), updated_at: ago(60 * (i + 2)), domain: kbDomains[i % 6], domain_source: 'entities', source_kind: 'web', pipeline_status: kbStatus[i % 6], pipeline_job_id: `j${i}`, hold_reason: kbStatus[i % 6] === 'held' ? 'ocr_required' : null, entity_count: 3 + i, assertion_count: 5 + i * 2,
  current_revision: { id: `r${i}`, rev_no: 1 + (i % 3), char_count: 3500 + i * 800, passage_count: 6 + i, created_at: ago(60 * (i + 2)), source: kbSrc } });
const kbStage = (stage, status, ms) => ({ stage, status, duration_ms: ms });
const kbJob = (i, status, stage) => ({ id: `j${i}`, document_id: `d${i}`, revision_id: `r${i}`, document_title: kbDocTitles[i % 6], rev_no: 1, status, current_stage: stage, hold_reason: status === 'held' ? 'ocr_required' : null, error_code: status === 'failed' ? 'l2_timeout' : null, error_detail: status === 'failed' ? 'L2 응답 시간 초과' : null, attempt_count: 1, max_attempts: 3,
  stages: ['parsing', 'chunking', 'extracting', 'linking', 'indexing', 'canonicalizing'].map((s, k) => kbStage(s, k < ['parsing', 'chunking', 'extracting', 'linking', 'indexing', 'canonicalizing'].indexOf(stage) ? 'succeeded' : k === ['parsing', 'chunking', 'extracting', 'linking', 'indexing', 'canonicalizing'].indexOf(stage) ? (status === 'failed' ? 'failed' : status === 'held' ? 'held' : 'running') : 'pending', 400 + k * 130)),
  metrics: { passage_count: 8, entity_count: 4, assertion_count: 3 }, created_at: ago(30 * i), updated_at: ago(10 * i), completed_at: null });
const kbAllJobs = [kbJob(2, 'running', 'extracting'), kbJob(3, 'held', 'parsing'), kbJob(4, 'failed', 'extracting'), kbJob(1, 'degraded', 'canonicalizing')];
const kbNodes = [
  { id: 'e-dep', name: 'Deployment', entity_kind: 'technology', domain: 'dev-infra', document_count: 3, mention_count: 12, assertion_count: 9, has_open_conflict: true },
  { id: 'e-rs', name: 'ReplicaSet', entity_kind: 'technology', domain: 'dev-infra', document_count: 2, mention_count: 7, assertion_count: 4 },
  { id: 'e-pod', name: 'Pod', entity_kind: 'concept', domain: 'dev-infra', document_count: 5, mention_count: 20, assertion_count: 7 },
  { id: 'e-long', name: LONG_EN, entity_kind: 'api', domain: 'dev-infra', document_count: 1, mention_count: 2, assertion_count: 1 },
  { id: 'e-sec', name: '최소 권한 원칙', entity_kind: 'concept', domain: 'security', document_count: 2, mention_count: 5, assertion_count: 3 },
];
const kbEvidence = (pid, doc) => ({ passage_id: pid, quote: 'Deployment 는 ReplicaSet 을 관리한다.', document_id: doc, document_title: kbDocTitles[0], rev_no: 2 });
function kb(p, method, q) {
  if (!p.startsWith('assistant/kb/')) return undefined;
  const r = p.slice('assistant/kb/'.length);
  if (r === 'summary') return { retrieval: { enabled: true, model: 'multilingual-e5', indexed: 80, total: 100, last_error: null, quality_gate: 'ok' },
    counts: { sources: 6, documents: 12, revisions: 17, passages: 410, evidence: 38, entities: 40, assertions: 77, relations: 31, open_conflicts: 2, pipeline_running: 1, pipeline_failed: 1 }, last_collected_at: ago(90),
    pipeline: { registered: 0, running: 1, ready: 8, degraded: 1, held: 1, failed: 1, by_status: {} },
    v3: { relations_active: 31, relations_candidate: 6, single_passage_documents: 0, documents_without_pipeline_job: 0, embedding_coverage: { indexed: 80, total: 100, ratio: 0.8 } }, access: { view: 'unified', visibilities: ['global'], caller_role: 'owner' } };
  if (r === 'documents') {
    const dom = q.get('domain'); const ps = q.get('pipeline_status'); const text = q.get('q');
    let items = [0, 1, 2, 3, 4, 5].map(kbDoc).filter((d) => (!dom || d.domain === dom) && (!ps || d.pipeline_status === ps) && (!text || d.title.includes(text)));
    const limit = Number(q.get('limit') ?? 30); return { items: items.slice(0, limit), total: items.length, limit, offset: Number(q.get('offset') ?? 0) };
  }
  let m = r.match(/^documents\/([^/]+)$/);
  if (m) { const i = Number(m[1].replace('d', '')) || 0; const d = kbDoc(i);
    return { id: d.id, doc_key: d.doc_key, title: d.title, lang: 'ko', created_at: d.created_at, updated_at: d.updated_at, domain: d.domain, domain_source: 'entities', source_kind: 'web', pipeline_status: d.pipeline_status, source: kbSrc, summary: '선언적 배포 리소스의 동작을 설명하는 문서입니다.', summary_source: 'extractive_first_passage',
      revisions: [{ id: `r${i}`, rev_no: 2, parser_version: 'kb-v3-chunker', char_count: 3500, text_sha256: 'b'.repeat(64), passage_count: 3, current: true, supersedes_id: 'r0', created_at: d.updated_at, source: kbSrc, pipeline_status: d.pipeline_status }, { id: 'r0', rev_no: 1, parser_version: 'raw-v1', char_count: 3400, text_sha256: 'd'.repeat(64), passage_count: 1, current: false, supersedes_id: null, created_at: d.created_at, source: kbSrc, pipeline_status: 'ready' }],
      selected_revision_id: `r${i}`, passages: { items: [1, 2, 3].map((k) => ({ id: `p${k}`, ord: k, heading: `절 ${k}`, body: '패시지 본문입니다. '.repeat(12), char_start: k * 100, char_end: k * 100 + 90, sha256: 'e'.repeat(64), section_path: ['Kubernetes', 'Workloads'], page_no: k })), total: 3, limit: 50, offset: 0 },
      entities: kbNodes.slice(0, 3).map((n) => ({ id: n.id, name: n.name, entity_kind: n.entity_kind, mention_count: n.mention_count, defined_here: true })), assertions: [{ id: 'a1', text: 'Deployment 는 ReplicaSet 을 관리한다.', is_canonical: true, evidence: [kbEvidence('p1', d.id)] }],
      relations: [{ id: 'rel1', predicate: 'manages', source: { id: 'e-dep', name: 'Deployment' }, target: { id: 'e-rs', name: 'ReplicaSet' }, status: 'active', candidate: false, evidence_count: 1, evidence: [kbEvidence('p1', d.id)] }], conflicts: [{ id: 'c1', kind: 'value_contradiction', status: 'open', entity_name: 'Valkey 기본 포트' }],
      pipeline: kbAllJobs[3], history: [{ job_id: 'j1', revision_id: `r${i}`, rev_no: 2, status: 'ready', current_stage: 'canonicalizing', hold_reason: null, metrics: { passage_count: 8 }, created_at: d.updated_at, completed_at: d.updated_at }] }; }
  if (r === 'jobs') { const st = q.get('status'); let items = kbAllJobs; if (st === 'failed') items = kbAllJobs.filter((j) => j.status === 'failed'); else if (st === 'held') items = kbAllJobs.filter((j) => j.status === 'held'); else if (st === 'active') items = kbAllJobs.filter((j) => j.status === 'running'); else if (st === 'attention') items = kbAllJobs.filter((j) => ['held', 'failed', 'degraded'].includes(j.status)); return { items, total: items.length, limit: 50, offset: 0 }; }
  m = r.match(/^jobs\/([^/]+)$/); if (m) return kbAllJobs.find((j) => j.id === m[1]) ?? kbAllJobs[0];
  if (r === 'ontology/graph') return { nodes: kbNodes, edges: [{ source: 'e-dep', target: 'e-rs', predicate: 'manages', status: 'active', evidence_count: 2 }, { source: 'e-rs', target: 'e-pod', predicate: 'manages', status: 'active', evidence_count: 1 }, { source: 'e-long', target: 'e-dep', predicate: 'depends_on', candidate: true, evidence_count: 1 }, { source: 'e-sec', target: 'e-pod', predicate: 'applies_to', status: 'active', evidence_count: 1 }], center_entity_id: null, total_entities: 40, mode: 'hubs', has_more: false };
  m = r.match(/^ontology\/entities\/([^/]+)$/);
  if (m) { const n = kbNodes.find((x) => x.id === m[1]) ?? kbNodes[0]; return { id: n.id, name: n.name, entity_kind: n.entity_kind, domain: n.domain, document_count: n.document_count, mention_count: n.mention_count, aliases: [{ alias: '디플로이먼트', lang: 'ko' }], canonical: { summary: '파드와 ReplicaSet 의 선언적 업데이트를 담당하는 워크로드 리소스.', key_facts: ['롤링 업데이트를 기본으로 한다.'] },
    assertions: [{ id: 'a1', text: 'Deployment 는 ReplicaSet 을 관리한다.', is_canonical: true, evidence: [kbEvidence('p1', 'd0')] }], relations: [{ id: 'rel1', predicate: 'manages', direction: 'out', entity_id: 'e-rs', name: 'ReplicaSet', status: 'active', candidate: false, evidence_count: 1 }], documents: [{ id: 'd0', title: kbDocTitles[0] }], conflicts: [] }; }
  if (r === 'conflicts') return { items: [
    { id: 'c1', kind: 'value_contradiction', status: 'open', entity_id: 'e-valkey', entity_name: 'Valkey 기본 포트', claim_a: { assertion_id: 'a1', text: 'Valkey 기본 포트는 6379이다.', quote: '기본 포트는 6379', document_id: 'd7', document_title: 'Valkey 2025 가이드', rev_no: 1, published_at: '2025-03-01T00:00:00Z' }, claim_b: { assertion_id: 'a2', text: 'Valkey 기본 포트는 6380이다.', quote: '기본 포트는 6380', document_id: 'd8', document_title: 'Valkey 2026 변경점', rev_no: 3, published_at: '2026-05-01T00:00:00Z' } },
    { id: 'c2', kind: 'ambiguous_entity', status: 'open', entity_name: 'Service', entity_a: { id: 'e-svc1', name: 'Service (Kubernetes)', entity_kind: 'technology', document_count: 3 }, entity_b: { id: 'e-svc2', name: 'Service (고객 응대)', entity_kind: 'concept', document_count: 1 } },
  ], total: 2, limit: 50, offset: 0 };
  if (r === 'search') return { query: q.get('q') ?? '', terms: [q.get('q') ?? ''], items: [{ passage_id: 'p1', ord: 2, heading: null, snippet: 'ReplicaSet 은 지정한 수의 파드 복제본을 유지한다.', highlights: [[0, 10]], score: 0.9, char_start: 0, char_end: 40, document: { id: 'd0', title: kbDocTitles[0], lang: 'ko' }, revision: { id: 'r0', rev_no: 2, current: true, char_count: 3500 }, source: kbSrc, section_path: ['Kubernetes', 'Workloads'], page_no: 14, has_conflict: false, match_paths: ['lexical'] }], limit: 20, offset: 0, has_more: false, coverage: 'strong', matched_entities: [] };
  return undefined;
}

// ---------- 수집 임무 (/api/assistant/collect/missions) ----------
const missionPlan = (title) => ({ title, mode: 'research', steps: ['공식 문서에서 개념 정의 수집', '논문·구현 사례 교차 확인', '충돌하는 주장 표시'], sources: [{ url: 'https://example.com/docs', adapter: 'web', provenance: '공식 문서' }, { url: 'https://arxiv.org/abs/0000.00000', adapter: 'paper', provenance: '논문 검색' }], queries: ['harness engineering overview', '하네스 엔지니어링 사례'],
  coverage: [{ topic: '개념 정의', state: 'covered', sources: 3, documents: 5, hosts: 2 }, { topic: '구현 사례', state: 'partial', sources: 1, documents: 2, hosts: 1 }, { topic: '평가 방법', state: 'missing' }], budget: { pages: 120, depth: 2, searches: 20, seconds: 1800, rounds: 3, papers: 10 }, stop_conditions: ['쪽수 예산 소진', '새 자료 없음 2회'], schedule: { interval_minutes: null } });
const mission = (i, status, over = {}) => ({
  id: `ms${i}`, title: i === 2 ? LONG_KO : i === 3 ? `${LONG_EN} 수집` : `하네스 엔지니어링 자료 수집 ${i}`, goal: '하네스 엔지니어링의 이론, 논문과 오픈소스 사례를 폭넓게 수집해줘. 근거가 약한 주장은 표시해줘.', status, topic_key: `topic${i % 3}`, run_count: 2, run_seq: 2, plan: missionPlan('수집 계획'),
  runs: [{ run_seq: 2, trigger: 'manual', started_at: ago(30 * i), page_budget: 60, pages_used: 41, collected: 33, unchanged: 5, imported: 28, in_progress: status === 'running' }, { run_seq: 1, trigger: 'schedule', started_at: ago(60 * 24 * i), page_budget: 60, pages_used: 60, collected: 45, unchanged: 0, imported: 40, in_progress: false }],
  counts: { imported: 68 - i * 5, collected: 78, accepted: 60, held: 4, failed: status === 'failed' ? 3 : 0 },
  jobs: [{ job_id: `job${i}`, status: status === 'failed' ? 'failed' : 'succeeded', stage: 'process', run_seq: 2, error: status === 'failed' ? { code: 'fetch_failed', detail: '대상 서버가 응답하지 않아요' } : null }],
  gaps: status === 'partial' ? [{ url: 'https://example.com/paywalled', reason: 'paywall', message: '로그인이 필요한 페이지라 건너뛰었어요' }] : [], research: null,
  results: [1, 2, 3].map((k) => ({ id: `res${i}${k}`, url: `https://example.com/doc/${k}`, title: k === 2 ? LONG_KO : `수집한 문서 ${k}`, status: k === 3 ? 'held' : 'accepted', reasons: k === 3 ? ['l0_too_short'] : [], document_id: k === 3 ? null : `d${k}`, revision_id: k === 3 ? null : `r${k}`, delivery: k === 3 ? null : 'imported' })),
  knowledge_processing: { storage: 'done', semantic: 'running' }, created_at: ago(60 * 24 * i), updated_at: ago(15 * i), ...over,
});
const missions = [mission(1, 'running'), mission(2, 'succeeded'), mission(3, 'failed'), mission(4, 'partial'), mission(5, 'queued', { counts: { imported: 0 } })];
function collectMissions(p) {
  if (p === 'assistant/collect/missions') return { items: missions, has_more: false };
  const m = p.match(/^assistant\/collect\/missions\/([^/]+)$/);
  if (m) return missions.find((x) => x.id === m[1]) ?? missions[0];
  return undefined;
}

// ---------- TTS (/api/tts) ----------
function tts(p) {
  if (p === 'tts/status') return { enabled: true, ready: true, reason: null, engine: 'kokoro-local', model: 'kokoro-82m', voice_count: 4, default_voice: 'ko-a', default_speed: 1, speed_range: [0.6, 1.6], sample_rate: 24000, output_format: 'wav', max_text_chars: 5000, speak_max_chars: 500, accepting: true };
  if (p === 'tts/voices') return { voices: [{ id: 'ko-a', name: '한국어 차분한 여성', lang: ['ko'], gender: 'female', sample_url: null }, { id: 'ko-b', name: '한국어 또렷한 남성', lang: ['ko'], gender: 'male', sample_url: null }, { id: 'en-a', name: 'English narrator with a very long descriptive voice name', lang: ['en'], gender: 'female', sample_url: null }, { id: 'ja-a', name: '日本語', lang: ['ja'], gender: null, sample_url: null }] };
  if (p === 'tts/cache/stats') return { entries: 128, bytes: 48234112, hits: 410, misses: 128, max_bytes: 536870912 };
  return undefined;
}

// ---------- 작업 트리 (/api/tasks, /api/runs/failed) ----------
// 일부러 데이터를 채운다. tasks/active 는 사이드바·대화 화면도 쓰는 공용 경로라 기본은 /tasks* 화면에서만 채우고, 나머지 화면의 기존 캡처는 그대로 둔다(SWEEP_TASKS=all 이면 모든 화면에서 채움).
const tn = (id, parent, kind, title, status, over = {}) => ({ id, parent_id: parent, kind, title, pool: 'personal', created_at: ago(300 - Number(id.replace(/\D/g, '')) * 7), updated_at: ago(Number(id.replace(/\D/g, '')) * 3), archived_at: null, status, engine: 'claude', profile: '개인 계정 A', model: 'opus', last_result: status === 'succeeded' ? '변경 사항을 정리해 보고했어요.' : null, ...over });
const taskNodes = [
  tn('tk1', null, 'orchestrator', '모바일 화면 개편 전체 점검과 디자인 시스템 정리', 'running', { profile: '개인 계정 A' }),
  tn('tk2', 'tk1', 'worker', '채팅 화면 여백·정렬 계측', 'running', { engine: 'codex', profile: '개인 계정 B', model: 'gpt-5' }),
  tn('tk3', 'tk1', 'worker', '작업 화면 트리 상태 아이콘 점검', 'queued', { engine: 'claude', profile: '회사 계정', pool: 'work' }),
  tn('tk4', 'tk1', 'worker', '설정 화면 폼 접근성 점검', 'succeeded'),
  tn('tk5', 'tk1', 'worker', '실패한 빌드 로그 분석과 재시도', 'failed', { engine: 'antigravity', profile: '개인 계정 C', model: 'gemini', last_result: '빌드 명령이 종료 코드 1 로 끝났어요.' }),
  tn('tk6', 'tk2', 'worker', '하위 작업: 긴 제목 줄바꿈 확인 ' + LONG_ID, 'running', { engine: 'codex', profile: '개인 계정 B', model: 'gpt-5' }),
  tn('tk7', 'tk1', 'worker', '취소된 중복 조사', 'cancelled'),
  tn('tk8', null, 'orchestrator', LONG_KO, 'succeeded', { pool: 'work', profile: '회사 계정' }),
  tn('tk9', 'tk8', 'worker', '보고서 초안 작성', 'succeeded', { pool: 'work', profile: '회사 계정' }),
  tn('tk10', 'tk8', 'worker', '외부 의존성 확인', 'interrupted', { pool: 'work', profile: '회사 계정' }),
  tn('tk11', null, 'desk', LONG_EN, 'succeeded'),
];
const taskRoot = (id, over = {}) => { const n = taskNodes.find((x) => x.id === id); const kids = taskNodes.filter((x) => x.parent_id && taskNodes.filter((y) => y.id === x.parent_id).length && (x.parent_id === id || taskNodes.find((y) => y.id === x.parent_id)?.parent_id === id)); return { ...n, descendants: kids.length, active: kids.filter((k) => ['running', 'queued'].includes(k.status)).length, failed: kids.filter((k) => k.status === 'failed').length, ...over }; };
const libraryRoots = [taskRoot('tk1'), taskRoot('tk8', { updated_at: ago(60 * 26) }), taskRoot('tk11', { updated_at: ago(60 * 52) }),
  { ...tn('tk12', null, 'orchestrator', '지난주 PMS 간트 화면 개선', 'succeeded', { updated_at: ago(60 * 24 * 6) }), descendants: 3, active: 0, failed: 0 },
  { ...tn('tk13', null, 'orchestrator', '캘린더 반복 일정 버그 조사', 'failed', { updated_at: ago(60 * 24 * 9), profile: '개인 계정 B', engine: 'codex' }), descendants: 2, active: 0, failed: 1 }];
function tasks(p, q, ref) {
  const scoped = process.env.SWEEP_TASKS === 'all' || /^\/tasks/.test(ref ?? '');
  if (p === 'tasks/active') return scoped ? { roots: ['tk1', 'tk8'], nodes: taskNodes.filter((n) => n.id !== 'tk11') } : undefined;
  if (p === 'tasks/library') return { roots: libraryRoots.filter((r) => !q.get('pool') || r.pool === q.get('pool')), next_before: null };
  const t = p.match(/^tasks\/([^/]+)\/tree$/);
  if (t) { const nodes = taskNodes.filter((n) => n.id === t[1] || n.parent_id === t[1] || taskNodes.find((y) => y.id === n.parent_id)?.parent_id === t[1]); return { root_id: t[1], path: nodes.slice(0, 1), nodes: nodes.length ? nodes : taskNodes.slice(0, 1) }; }
  if (p === 'tasks/search') { const s = q.get('q') ?? ''; return taskNodes.filter((n) => n.title.includes(s)).slice(0, 5).map((n) => ({ node: n, root_id: n.parent_id ?? n.id, path: [n], field: 'title', snippet: n.title })); }
  if (p === 'runs/failed') {
    const run = (i, over) => ({ id: `fr${i}`, session_id: `fs${i}`, workspace_id: 'fixture', prompt: i === 2 ? LONG_KO + '\n두 번째 줄은 잘려야 해요' : `빌드 오류를 고치고 다시 실행해 줘 ${i}`, context_artifact_ids: [], engine: 'claude', model: 'opus', effort: null, status: 'failed', exit_code: 1, error: '한도에 걸렸어요. 5시간 한도가 다시 열리면 이어서 할 수 있어요.', result_text: null, cost_usd: 0.2, usage: {}, checkpoint_ref: null, origin: 'user', profile: '개인 계정 A', last_seq: 4, created_at: ago(60 * i), started_at: ago(60 * i - 1), finished_at: ago(60 * i - 5),
      failed_at: ago(60 * i - 5), session_title: i === 3 ? LONG_EN : `작업 세션 ${i}`, session_kind: 'chat', session_parent_id: i % 2 ? 'tk1' : null, pool: i === 4 ? 'work' : 'personal', workspace_name: i === 3 ? LONG_EN.split('/')[1] : '따까리 프론트', ...over });
    return { items: [run(1, {}), run(2, { engine: 'codex', model: 'gpt-5', profile: '개인 계정 B', error: null, exit_code: 2 }), run(3, { error: 'Error: spawn ENOENT ' + LONG_EN, usage: { selected_engine: 'antigravity', selected_model: 'gemini' }, profile: null }), run(4, { session_kind: 'orchestrator', session_parent_id: null, engine: 'claude', profile: '회사 계정' }), run(5, { error: null, exit_code: null, model: null })], next_before: null, next_before_id: null };
  }
  return undefined;
}

// ---------- 게임 (/api/games) ----------
const gameBuild = (id, seq, status) => ({ id, game_id: 'g1', seq, status, source_commit: 'abc1234', source_dirty: false, manifest_sha256: 'a'.repeat(64), lock_verified: true, bundle_sha256: 'b'.repeat(64), bundle_bytes: 2400000, bundle_files: 40, run_id: null, artifact_id: null, restored_from_id: null, error: status === 'failed' ? '타입 검사에 실패했어요(TS2322)' : null, created_at: ago(120), finished_at: status === 'building' ? null : ago(115) });
const game = (i, name, engine, build, over = {}) => ({ id: `g${i}`, slug: `game-${i}`, name, engine_id: engine, workspace_id: 'fixture', pms_project_id: null, locked_revision: 2, active_build_id: build?.status === 'succeeded' ? build.id : null, lock_approved: true, lock_matches_repo: true, locked_decisions: ['세로 화면 고정', '터치 한 번 조작'], created_at: ago(60 * 24 * i), last_build: build, genre: '캐주얼', ...over });
const games = [
  game(1, '플래피 도트', 'phaser', gameBuild('b1', 7, 'succeeded')), game(2, '우주 청소부: 아주 긴 이름의 한국어 게임 제목이 두 줄 이상으로 이어지는 경우', 'phaser', gameBuild('b2', 3, 'building'), { genre: '액션' }),
  game(3, 'very-long-english-game-name-that-should-wrap-' + LONG_ID, 'godot-web', gameBuild('b3', 12, 'failed'), { genre: null }), game(4, '새로 만든 게임', 'phaser', null),
];
function gamesFx(p) {
  if (p === 'games') return games;
  let m = p.match(/^games\/([^/]+)$/); if (m) return games.find((g) => g.id === m[1]) ?? games[0];
  m = p.match(/^games\/([^/]+)\/play$/); if (m) return { url: `http://127.0.0.1:5409/__game/${m[1]}.html`, origin: 'http://127.0.0.1:5409', expires_at: ago(-30), build_id: 'b1', build_seq: 7, bundle_sha256: 'b'.repeat(64), frame_ancestors: [], sandbox: 'allow-scripts' };
  m = p.match(/^games\/([^/]+)\/builds$/); if (m) return [gameBuild('b1', 7, 'succeeded'), gameBuild('b0', 6, 'failed')];
  m = p.match(/^games\/([^/]+)\/(versions|requests)$/); if (m) return [];
  return undefined;
}

// ---------- 저장소 평가 (/api/repo-appraisals) ----------
const raItems = [['code_quality.tests', 4, 'scored'], ['code_quality.lint_config', 3, 'scored'], ['architecture.structure', 4, 'scored'], ['maintainability.ci', 2, 'scored'], ['ai_harness.presence', null, 'na'], ['originality.verdict', 2, 'scored']]
  .map(([item, score, status]) => ({ item, score, status, evidence: status === 'na' ? { reason: '하네스 파일 없음' } : { files: 12, ratio: 0.4 } }));
const raResult = { repo_type: 'app', axes: { code_quality: 3.8, architecture: 4.2, maintainability: 2.5, ai_harness: null, originality: 2.0 }, items: raItems, weights: { code_quality: 0.3, architecture: 0.2, maintainability: 0.25, ai_harness: 0.15, originality: 0.1 }, contributions: { code_quality: 22.8, architecture: 16.8, maintainability: 12.5, ai_harness: 0, originality: 4 },
  weaknesses: [{ item: 'maintainability.ci', score: 2, loss: 6, advice: '.github/workflows 에 검사·빌드 워크플로를 추가하세요.' }, { item: 'originality.verdict', score: 2, loss: 4, advice: 'README 에 기존 도구와의 차이를 구체적으로 적으세요. ' + LONG_KO }], summary: '구조는 탄탄하지만 CI 와 차별점 설명이 아쉬운 소규모 앱이에요.', repo_type_reasons: ['선언 파일 package.json'], tree_truncated: false, unavailable: [], requests: 15 };
const raBase = (id, repo, over) => ({ id, owner: 'example-org', repo, head_sha: 'a'.repeat(40), mode: 'quick', rubric_version: '1', repo_type: 'app', status: 'done', stage: null, result: raResult, weighted_score: 82.4, grade: 'B+', llm_used: true, llm_model: 'codex:fixture-model', evidence_chars: 32100, error: null, delta: 2.3, created_at: ago(90), finished_at: ago(88), ...over });
const raAll = [
  raBase('ra-done', 'sample-app', {}),
  raBase('ra-deep', 'a-repository-with-an-extremely-long-name-that-should-wrap-instead-of-overflowing', { mode: 'deep', weighted_score: 64.1, grade: 'C', delta: -4.2, id: 'ra-deep' }),
  raBase('ra-running', 'library-in-progress', { status: 'running', stage: 'score', result: null, weighted_score: null, grade: null, delta: null, finished_at: null }),
  raBase('ra-failed', 'private-repo-without-access', { status: 'failed', result: null, weighted_score: null, grade: null, delta: null, error: '저장소를 읽지 못했어요(권한 없음)' }),
  raBase('ra-queued', 'queued-repo', { status: 'queued', result: null, weighted_score: null, grade: null, delta: null, finished_at: null }),
];
const raHead = (r) => ({ id: r.id, owner: r.owner, repo: r.repo, head_sha: r.head_sha, mode: r.mode, repo_type: r.repo_type, status: r.status, weighted_score: r.weighted_score, grade: r.grade, llm_used: r.llm_used, delta: r.delta, created_at: r.created_at, finished_at: r.finished_at });
function repoAppraisal(p, method, q) {
  if (p === 'repo-appraisals' && method === 'GET') { const repo = q.get('repo'); const items = raAll.filter((r) => !repo || r.repo === repo).map(raHead); return { items: items.length ? items : raAll.slice(0, 2).map(raHead) }; }
  const m = p.match(/^repo-appraisals\/([^/]+)$/);
  if (m) return raAll.find((r) => r.id === m[1]) ?? raAll[0];
  return undefined;
}
export const repoAppraisalRecent = raAll.filter((r) => r.status === 'done' || r.status === 'running').map((r) => ({ id: r.id, owner: r.owner, repo: r.repo, mode: r.mode, grade: r.grade, weighted_score: r.weighted_score, created_at: r.created_at }));

// ---------- 리버스 엔지니어링 목록 (/api/reverse) ----------
// 기존 fixtures-reverse-creative.mjs 의 1건(상세 링크가 가리키는 fixture-reverse)을 그대로 두고 상태가 다른 작업을 더한다.
function reverseList(orig) {
  const one = (i, status, over = {}) => ({ id: `rv${i}`, kind: 'reconstruction', target: i === 3 ? 'https://example.test/' + 'long-unbroken-target-'.repeat(5) : `사용자 목록 화면을 재현해 줘 ${i}`, title: i === 2 ? LONG_KO : i === 5 ? LONG_EN : `재현 작업 ${i}`, status, revision: null, stage: status === 'running' ? 'observe' : 'summarize', error: status === 'failed' ? '대상에 접근하지 못했어요' : null, created_at: ago(60 * i), updated_at: ago(10 * i), overview: '대상을 관찰하고 동작을 비교해 재현합니다.', target_type: ['cli', 'web', 'api', 'source', 'cli', 'web'][i % 6], mode: i % 2 ? 'analyze_reconstruct' : 'analyze', workspace_id: 'fixture', progress: status === 'running' ? '원본 출력 관찰 중' : null, waiting_reason: status === 'waiting' ? '모델 한도 대기' : null, ...over });
  const cmp = (st) => ({ status: st, count: 4, matched: st === 'match' ? 4 : 2, mismatched: st === 'mismatch' ? 2 : 0, unverified: st === 'unverified' ? 2 : 0 });
  return { items: [one(1, 'running'), one(2, 'waiting'), one(3, 'queued'), one(4, 'failed'), one(5, 'needs_input'), one(6, 'partial'), one(7, 'done', { direct_comparison: cmp('match'), title: '일치로 끝난 재현' }), one(8, 'done', { direct_comparison: cmp('mismatch'), title: '불일치가 남은 재현' }), one(9, 'done', { title: '검증 전 재현' }), ...orig.items] };
}

export function pages(path, method, search, ref, origReverse) {
  const q = new URLSearchParams(search ?? '');
  if (path === 'reverse' && origReverse) return reverseList(origReverse);
  return results(path, method, q) ?? tasks(path, q, ref) ?? gamesFx(path) ?? repoAppraisal(path, method, q) ?? contextSharing(path, method, q) ?? notebooklm(path) ?? artcraft(path, method, q) ?? harness(path, method, q) ?? designSystems(path, method, q)
    ?? opsLogs(path, method, q) ?? stocks(path) ?? remoteDesktop(path) ?? kb(path, method, q) ?? collectMissions(path) ?? tts(path);
}
