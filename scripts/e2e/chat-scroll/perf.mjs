/**
 * 긴 대화(합성 140 Run, 처음 40개 렌더) 초기 렌더·반복 스크롤 비교. 같은 mock·뷰포트·입력으로 변형만 바꾼다.
 *   PLAYWRIGHT_CORE=... node scripts/e2e/chat-scroll/perf.mjs --browser=chromium|webkit --variant=current|content-visibility [--runs=3] [--json=<파일>]
 *   훅 변형: CHAT_SCROLL_HOOK_VARIANT=<useThreadFollow 대체 파일 절대 경로> 를 주고 --variant 라벨만 따로 붙인다(--label=hook-1b4275b).
 * 해석 주의: headless 단일 머신 측정이라 절대값이 아니라 같은 실행 환경 안의 상대 비교다. 다른 프로세스 부하는 통제하지 않았다.
 */
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { startMockApi, DESK, TOTAL } from './mock-api.mjs';
import { createResources, e2ePorts, hookAlias, loadPlaywright } from './runtime.mjs';
import { PAGE_TOOLS, makeDriver, trackRequests } from './scroll-lib.mjs';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d;
const browserName = arg('browser', 'chromium');
const variant = arg('variant', 'current');
const label = arg('label', variant);
const runs = Number(arg('runs', 3));
const jsonPath = arg('json');
const historyRuns = Number(arg('history-runs', 40));
const historyContent = arg('history-content', 'summary');
if (!['summary', 'full'].includes(historyContent)) throw new Error('--history-content must be summary or full');
if (!Number.isInteger(historyRuns) || historyRuns < 40 || historyRuns > 1000) throw new Error('--history-runs must be 40..1000');
if (!Number.isInteger(runs) || runs < 1 || runs > 10) throw new Error('--runs must be 1..10');

// 변형: 1b4275b 이전(9f1ce73)의 CSS 조건. 앞쪽 끝난 메시지를 화면 밖에서 렌더링 생략한다.
const CONTENT_VISIBILITY = `
  document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    st.textContent = '.tk-thread__inner > .tk-message:not([aria-busy]) { content-visibility: auto; contain-intrinsic-size: auto 180px; }';
    document.head.appendChild(st);
  });
`;
const LAYOUT_CONTAINMENT = `.tk-message--agent:not([aria-busy]) .tk-prose { contain: layout style; }`;
const LONGTASK = `
  window.__long = { count: 0, total: 0, supported: PerformanceObserver.supportedEntryTypes.includes('longtask') };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__long.count++; window.__long.total += e.duration; } }).observe({ type: 'longtask', buffered: true }); } catch {}
`;
const FRAMES = `
  window.__frames = { on: false, t: [] };
  (function loop(prev) { requestAnimationFrame((now) => { if (window.__frames.on && prev) window.__frames.t.push(now - prev); loop(now); }); })(0);
`;

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };

const resources = createResources();
try {
  const { chromium, webkit, devices } = await loadPlaywright();
  const ports = e2ePorts();
  const mock = resources.add(await startMockApi({ port: ports.mockPort, total: historyRuns > 40 ? historyRuns : TOTAL, fullResults: historyContent === 'full' }), (m) => m.close());
  process.env.VITE_API_BASE = mock.url;
  process.env.TTAKKARI_NO_ENV_FILE = '1';
  const alias = hookAlias();
  const vite = resources.add(await createServer({
    server: { port: ports.vitePort, strictPort: true, host: '127.0.0.1' },
    define: { 'import.meta.env.VITE_API_BASE': JSON.stringify(mock.url), 'import.meta.env.VITE_EXPERIMENTAL_MEASURED_PROSE': JSON.stringify(variant === 'measured-prose' ? '1' : '0') },
    ...(alias ? { resolve: { alias } } : {}),
    configFile: './vite.config.ts',
    logLevel: 'error',
  }), (v) => v.close());
  await vite.listen();
  const bt = browserName === 'webkit' ? webkit : chromium;
  const browser = resources.add(await bt.launch({ headless: true }), (b) => b.close());
  const options = browserName === 'webkit' ? { ...devices['iPhone 14'], isMobile: false, hasTouch: false } : { viewport: { width: 1280, height: 800 } };
  const url = `http://127.0.0.1:${ports.vitePort}/chat/${DESK}`;

  const samples = [];
  for (let i = 0; i < runs + 1; i++) { // 첫 번째는 Vite 의존성 최적화·캐시 워밍업이라 버린다
    await fetch(`${mock.url}/__ctl`, { method: 'POST', body: JSON.stringify({ op: 'reset' }) });
    const context = await browser.newContext(options);
    await context.addInitScript(PAGE_TOOLS);
    await context.addInitScript(LONGTASK + FRAMES);
    if (variant === 'content-visibility') await context.addInitScript(CONTENT_VISIBILITY);
    const page = await context.newPage();
    const log = trackRequests(page);
    const d = makeDriver(page, log, { vw: options.viewport.width, vh: options.viewport.height });
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelectorAll('.tk-thread .tk-message').length >= 80, null, { timeout: 30000 });
    const tMessages = Date.now() - t0;
    if (variant === 'layout-containment') await page.addStyleTag({ content: LAYOUT_CONTAINMENT });
    await d.quiesce({ timeout: 30000 });
    const tReady = Date.now() - t0;
    const historyStart = Date.now();
    for (let loaded = 40; loaded < historyRuns; loaded += 40) {
      await page.getByRole('button', { name: '이전 대화 더 보기' }).click({ timeout: 15000 });
      await page.waitForFunction(n => document.querySelectorAll('.tk-thread__inner > .tk-message, .tk-thread__inner > .report-message').length >= n, Math.min(loaded + 40, historyRuns) * 2, { timeout: 30000 });
      await d.quiesce({ timeout: 30000 });
    }
    const renderedMessages = await page.locator('.tk-thread__inner > .tk-message, .tk-thread__inner > .report-message').count();
    if (renderedMessages < historyRuns * 2) throw new Error('history fixture did not render requested messages');
    const historyLoadMs = Date.now() - historyStart;
    const jump = page.locator('button.tk-jump');
    if (await jump.isVisible()) await jump.click();
    else if ((await d.info()).gap > 48) {
      const center = await d.center();
      await page.mouse.move(center.x, center.y);
      await page.mouse.wheel(0, (await d.info()).height);
    }
    await d.quiesce({ timeout: 30000 });
    const startInfo = await d.info();
    if (startInfo.gap > 48) throw new Error('benchmark did not start at bottom');
    const nav = await page.evaluate(() => ({ long: window.__long, heap: performance.memory?.usedJSHeapSize ?? null }));
    // 반복 스크롤: 신뢰된 휠로 위로 20번, 아래로 20번(±500px), 입력 사이 대기 없음. 프레임 간격과 긴 작업을 잰다.
    await page.evaluate(() => { window.__frames.t = []; window.__frames.on = true; window.__long0 = { ...window.__long }; });
    const c = await d.center();
    await page.mouse.move(c.x, c.y);
    const s0 = Date.now();
    for (let k = 0; k < 20; k++) await page.mouse.wheel(0, -500);
    await d.settle();
    const upInfo = await d.info();
    if (startInfo.top - upInfo.top < 500) throw new Error('upward wheel movement not observed');
    for (let k = 0; k < 20; k++) await page.mouse.wheel(0, 500);
    await d.settle();
    const scrollMs = Date.now() - s0;
    const fr = await page.evaluate(() => { window.__frames.on = false; return { t: window.__frames.t, long: { count: window.__long.count - window.__long0.count, total: window.__long.total - window.__long0.total } }; });
    const info = await d.info();
    if (info.top - upInfo.top < 500 || !fr.t.length) throw new Error('downward movement or frame samples missing');
    const domCount = await page.evaluate(() => document.querySelectorAll('*').length);
    const prose = await page.evaluate(() => {
      const root = document.querySelector('.tk-thread');
      const bounds = root.getBoundingClientRect();
      const parked = [...root.querySelectorAll('[data-prose-parked]')];
      return { total: root.querySelectorAll('[data-measured-prose]').length, parked: parked.length, visibleParked: parked.filter(el => { const rect = el.getBoundingClientRect(); return rect.bottom > bounds.top && rect.top < bounds.bottom; }).length };
    });
    if (variant === 'measured-prose' && (!prose.total || !prose.parked || prose.visibleParked)) throw new Error('measured prose did not park offscreen only: ' + JSON.stringify(prose));
    // Measure the actual current hook and its linear fallback, on the same DOM.
    const anchorMeasure = process.env.CHAT_SCROLL_HOOK_VARIANT ? null : await page.evaluate(async () => {
      const { findAnchor } = await import('/src/hooks/useThreadFollow.ts');
      const container = document.querySelector('.tk-thread');
      const inner = container?.querySelector('.tk-thread__inner');
      if (!container || !inner) throw new Error('thread missing');
      const original = Element.prototype.getBoundingClientRect;
      const measure = (body) => {
        let rectReads = 0;
        let anchor;
        const start = performance.now();
        Element.prototype.getBoundingClientRect = function () { rectReads++; return original.call(this); };
        try { for (let i = 0; i < 20; i++) anchor = findAnchor(container, body); }
        finally { Element.prototype.getBoundingClientRect = original; }
        return { costMs: (performance.now() - start) / 20, rectReads: rectReads / 20, element: anchor?.element ?? null };
      };
      const current = measure(inner);
      const linear = measure(null);
      return { costMs: current.costMs, rectReads: current.rectReads, linearCostMs: linear.costMs, linearRectReads: linear.rectReads, sameAnchor: current.element === linear.element, candidates: inner.querySelectorAll(':scope > .tk-message, :scope > .report-message, :scope > article[data-author]').length };
    });
    samples.push({
      toMessagesMs: tMessages, toReadyMs: tReady, loadLongTasks: nav.long, heapMB: nav.heap && Math.round(nav.heap / 1048576),
      scrollMs, frames: fr.t.length, frameP50: pct(fr.t, 0.5), frameP95: pct(fr.t, 0.95), frameMax: Math.max(...fr.t, 0),
      over32: fr.t.filter((x) => x > 32).length, scrollLongTasks: fr.long, eventsRequested: new Set(log.events).size, endTop: Math.round(info.top),
      domCount, prose, historyLoadMs, renderedMessages, upDistance: startInfo.top - upInfo.top, downDistance: info.top - upInfo.top, anchorMeasure,
    });
    await context.close();
  }
  const kept = samples.slice(1);
  const summary = {
    label, variant, historyRuns, historyContent, browser: browserName, hookVariant: process.env.CHAT_SCROLL_HOOK_VARIANT ?? null, runs: kept.length,
    toMessagesMs: median(kept.map((s) => s.toMessagesMs)), toReadyMs: median(kept.map((s) => s.toReadyMs)),
    loadLongTaskMs: kept.every(s => s.loadLongTasks?.supported) ? median(kept.map(s => Math.round(s.loadLongTasks.total))) : null,
    heapMB: kept.every(s => s.heapMB !== null) ? median(kept.map(s => s.heapMB)) : null,
    scrollMs: median(kept.map((s) => s.scrollMs)), frameP50: median(kept.map((s) => s.frameP50)), frameP95: median(kept.map((s) => s.frameP95)),
    over32: median(kept.map((s) => s.over32)), scrollLongTaskMs: kept.every(s => s.loadLongTasks?.supported) ? median(kept.map(s => Math.round(s.scrollLongTasks.total))) : null,
    eventsRequested: median(kept.map((s) => s.eventsRequested)),
    domCount: median(kept.map((s) => s.domCount)),
    parkedProse: median(kept.map(s => s.prose.parked)),
    renderedMessages: median(kept.map(s => s.renderedMessages)), historyLoadMs: median(kept.map(s => s.historyLoadMs)),
    anchorCostMs: kept.every(s => s.anchorMeasure) ? median(kept.map(s => s.anchorMeasure.costMs)) : null,
    anchorRectReads: kept.every(s => s.anchorMeasure) ? median(kept.map(s => s.anchorMeasure.rectReads)) : null,
    anchorCandidates: kept.every(s => s.anchorMeasure) ? median(kept.map(s => s.anchorMeasure.candidates)) : null,
    samples: kept,
  };
  console.log(JSON.stringify({ ...summary, samples: undefined }));
  if (jsonPath) writeFileSync(jsonPath, JSON.stringify(summary, null, 1));
} finally {
  await resources.closeAll();
}
