// 콘텐츠 스튜디오 합성 데이터(계획·제작 기록·기존 프로젝트). 실제 미디어는 없고, 썸네일·장면 이미지는 캡처 래퍼가 SVG 로 대신 응답한다.
const T = '2026-12-01T09:00:00Z';
const scene = (i, seconds, title) => ({
  scene_id: `s${i}`, title, narration: '요청이 들어와서 결과가 돌아오기까지 어떤 일이 일어나는지 차례로 설명합니다.', seconds, start_time: 0, end_time: 0, start_frame: 0, end_frame: 0,
  duration_state: 'ok', floor: 6, ideal: 12, ceiling: 19, speech_seconds: 8, info_weight: 1, essential: true, narrative_goal: title,
  required_skills: ['skill.scene_review'], selected_tools: ['tool.ffmpeg'], quality_checks: ['qa.machine_video'],
});
const plan = (id, name, approved, scenes) => ({
  id, revision: 1, name, brief: '기술 설명 영상', aspect: '16:9', intent_status: 'confirmed', basis: 'info_items',
  match: { status: 'ready_unverified', execution_scope: 'lab_manual', primary_recipe: 'R03', auxiliary_recipes: [], candidates: [{ recipe_id: 'R03', name: 'React 컴포넌트 조립', score: 0.6, verdict: 'unverified', disqualified: null }],
    gaps: [{ options: ['render.dataviz'], priority: 'must', status: 'unverified', why: '설치만 확인됐고 실행 기록이 없다', alternatives: [] }], conflicts: [], dropped: [], style_resolution_needed: [] },
  duration: { status: 'target_met', deviation_level: 'none', request: { mode: 'preferred', seconds: 180 }, fps: 30,
    needed: { min_seconds: 120, ideal_seconds: 150, max_seconds: 240, speech_seconds: 100, music_seconds: null, beats: [], reasons: [] },
    planned_seconds: 180, planned_frames: 5400, reasons: ['희망 3분은 콘텐츠 범위 안이라 장면 길이를 맞췄습니다.'], warnings: [], alternatives: [] },
  duration_check: null, scenes, notes: [], approval: approved ? { revision: 1, planned_frames: 5400, planned_seconds: 180, fps: 30, approved_at: T } : null,
  render_blockers: [], render_gate: approved, updated_at: T, history: [],
});
const plans = [
  plan('plan-a', '요청 처리 과정 설명 영상', true, [scene(1, 60, '요청 접수'), scene(2, 60, '검증과 큐잉'), scene(3, 60, '결과 반환')]),
  plan('plan-b', '신제품 소개 15초 쇼츠', false, [scene(1, 6, '훅'), scene(2, 9, '핵심 기능')]),
];
const production = (planId) => ({
  plan_id: planId, plan_revision: 1, state: 'not_dispatched', dispatchable: true, reasons: [],
  assets: { scenes_total: 3, scenes_with_asset: 0, missing_scene_ids: ['s1', 's2', 's3'], music: null, music_problem: '음악 자산이 없습니다.', complete: false },
  asset_generation: null, engine: null, outdated_segments: [], segments: [], final: null, quality_report: null, repair_plan: null, review_execution: null, history: [], log: [],
});

const rec = (id, source, title, kind, extra = {}) => ({
  id, source, source_label: source === 'lab' ? 'lab 실험' : source === 'g0' ? 'G0 제작' : 'v1 제작', title, kind, summary: '프레임을 보고 결함을 고친 1회전', status: 'completed', verdict: 'conditional', engines: ['Remotion'], tags: [],
  duration_seconds: 16, created_at: '2026-12-01T21:44:00+09:00', shot_count: 5, media_count: 8, thumbnail_media_id: 'thumb', thumbnail_url: `/api/creative/records/${id}/media/thumb?token=t`, complete_media: true, ...extra,
});
const recSummaries = [
  rec('lab-intro', 'lab', '따까리 소개 모션그래픽', 'motion_graphics'),
  rec('g0-night', 'g0', '새벽 제작 파이프라인 점검', 'production', { engines: ['cpu-fake'], status: 'partial', verdict: 'unreviewed', thumbnail_url: null, thumbnail_media_id: null, duration_seconds: null, media_count: 0 }),
  rec('lab-song', 'lab', '합성 음원 30초 곡', 'audio', { engines: ['ACE-Step'], verdict: 'fail', thumbnail_url: null, thumbnail_media_id: null, duration_seconds: 30 }),
  rec('lab-long', 'lab', '아주 긴 제목으로 작성된 시네마틱 3D 장면 렌더 실험과 후처리 결과 비교 보고서', 'cinematic_3d', { engines: ['Blender', 'FFmpeg'], verdict: 'pass', duration_seconds: 42 }),
];
const media = (id) => [
  { id: 'thumb', kind: 'image', role: 'keyframe', label: '대표 프레임', caption: '', duration_seconds: null, width: 1920, height: 1080, available: true, url: `/api/creative/records/${id}/media/thumb?token=a` },
  { id: 'v2', kind: 'video', role: 'result', label: 'IntroV2', caption: '', duration_seconds: 16, width: 1920, height: 1080, available: true, url: `/api/creative/records/${id}/media/v2?token=b` },
  { id: 'v1', kind: 'video', role: 'before', label: 'IntroV1', caption: '', duration_seconds: 16, width: 1920, height: 1080, available: true, url: `/api/creative/records/${id}/media/v1?token=c` },
  { id: 'k2', kind: 'image', role: 'keyframe', label: '훅 키프레임', caption: '', duration_seconds: null, width: 1920, height: 1080, available: true, url: `/api/creative/records/${id}/media/k2?token=d` },
  { id: 'doc', kind: 'document', role: 'document', label: '연구 보고서', caption: '', duration_seconds: null, width: null, height: null, available: true, url: `/api/creative/records/${id}/media/doc?token=e` },
];
const recordDetail = (id) => {
  const s = recSummaries.find((r) => r.id === id) ?? recSummaries[0];
  return {
    ...s, updated_at: null, brief: '카피 맡기면, 끝나 있다.', style: '연속 지오메트리',
    stages: [{ key: 'brief', label: '브리프', status: 'done', summary: '카피 확정', seconds: null, details: [] }, { key: 'review', label: '검수', status: 'partial', summary: '프레임 검수', seconds: 3, details: ['디코드 오류 0'] }],
    shots: [
      { id: 'hook', label: '훅', engine: 'Remotion', model: 'IntroV2', prompt: '마침표가 되는 점', seed: null, seconds: 3, start_seconds: 0, end_seconds: 3, status: 'ok', keyframe_media_id: 'thumb', output_media_id: 'v2', params: {}, note: '' },
      { id: 'body', label: '본문', engine: 'Remotion', model: 'IntroV2', prompt: '선이 이어져 글자가 된다', seed: null, seconds: 8, start_seconds: 3, end_seconds: 11, status: 'ok', keyframe_media_id: 'k2', output_media_id: 'v2', params: {}, note: '' },
      { id: 'end', label: '마무리', engine: 'Remotion', model: 'IntroV2', prompt: '로고가 남는다', seconds: 5, seed: null, start_seconds: 11, end_seconds: 16, status: 'flagged', keyframe_media_id: null, output_media_id: null, params: {}, note: '퇴장이 급함' },
    ],
    tools: [{ name: 'Remotion', kind: 'renderer', version: '4.0.537', role: '렌더', license: null }],
    metrics: [{ key: 'render', label: '렌더 소요', value: 21.6, unit: '초', source: 'report', note: '' }, { key: 'mem', label: '시스템 피크 메모리', value: null, unit: null, source: null, note: '측정 안 함' }],
    tables: [], cost: { usd: 0, paid_services: [], note: '로컬' }, media: media(id),
    revisions: [{ label: 'v1 → v2', summary: '결함 수정', media_ids: ['v1', 'v2'], defects: [{ id: 'A1', location: 'f258', symptom: '퇴장 없음', fix: '퇴장 12프레임', status: 'fixed' }] }],
    review: { verdict: 'conditional', reviewer: '자체 검수', independent: false, summary: '기계 검사 통과', criteria: [{ name: '디코드 오류 0', result: 'pass', evidence: 'ffmpeg' }, { name: '사람 시청', result: 'unknown', evidence: '' }], limitations: ['합성 음원이라 단순함'] },
    warnings: [],
  };
};

const project = (id, name, done) => ({
  id, revision: 1, name, brief: '기술 설명', content_type: 'explainer', style: 'clean', aspect: '16:9', duration: 30, music_asset_id: null,
  scenes: [1, 2, 3].map((i) => ({ id: `ls${i}`, duration: 10, prompt: `장면 ${i} 설명`, caption: `자막 ${i}`, asset_id: `la${i}`, template_id: null, animation: 'zoom_in', transition: 'fade', caption_style: 'bottom_card' })),
  assets: [1, 2, 3].map((i) => ({ id: `la${i}`, kind: 'image', name: `scene-${i}.png`, provenance: 'generated', sha256: '0', metadata: {} })),
  render_jobs: done ? [{ id: 'rj1', status: 'succeeded', progress: 100, output: 'out.mp4', error: null, elapsed_seconds: 42, peak_rss_bytes: null, cached_scenes: 0, created_at: T }] : [],
  generation_jobs: [], updated_at: T,
});
const projects = [project('proj-a', '기술 설명 30초 영상', true), project('proj-b', '모바일 앱 소개 초안', false)];

export function creative(p) {
  if (p === 'creative/v2/plans') return plans;
  let m = p.match(/^creative\/v2\/plans\/([^/]+)$/);
  if (m) return plans.find((x) => x.id === m[1]) ?? plans[0];
  m = p.match(/^creative\/v2\/plans\/([^/]+)\/production$/);
  if (m) return production(m[1]);
  if (p === 'creative/records') return { items: recSummaries, total: recSummaries.length, counts: { g0: 1, v1: 0, lab: 3 }, kinds: [...new Set(recSummaries.map((r) => r.kind))], engines: ['ACE-Step', 'Blender', 'FFmpeg', 'Remotion', 'cpu-fake'], lab: { configured: true, available: true, skipped: [] }, skipped: [] };
  m = p.match(/^creative\/records\/([^/]+)$/);
  if (m) return recordDetail(m[1]);
  if (p === 'creative/projects') return projects;
  m = p.match(/^creative\/projects\/([^/]+)$/);
  if (m) return projects.find((x) => x.id === m[1]) ?? projects[0];
  return undefined;
}
