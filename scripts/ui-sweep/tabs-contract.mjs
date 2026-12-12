// 탭 공통 계약 회귀 검사(docs/backlog/design-overhaul.md 3.4). 합성 데이터(stub.mjs)로 라우트를 열고
// 모든 [role=tablist] 가 세 가지를 지키는지 390·1440 폭에서 잰다. 위반이 하나라도 있으면 exit 1.
//   (1) 세로 overflow 없음: scrollHeight <= clientHeight
//   (2) 각 탭 라벨 글자 상자가 tablist 상자 안(세로)
//   (3) 390 폭에서 탭 위에서 시작한 세로 터치 스와이프 뒤에도 tablist.scrollTop === 0
// 사용: PLAYWRIGHT_CORE=<경로>/index.mjs node scripts/ui-sweep/tabs-contract.mjs --url=http://127.0.0.1:5402 [--routes=a,b] [--widths=390,1440]
/* global document */
import stub from './stub.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split(/=(.*)/s)).map(([k, v]) => [k, v ?? true]));
const base = String(args.url ?? 'http://127.0.0.1:5399').replace(/\/$/, '');
const DEFAULT_ROUTES = ['/research?view=dashboard', '/notifications', '/checklists?mode=edit', '/logs', '/workspace', '/context-library?tab=overview', '/resources', '/artcraft/manage'];
const routes = String(args.routes ?? DEFAULT_ROUTES.join(',')).split(',').filter(Boolean);
const widths = String(args.widths ?? '390,1440').split(',').map(Number);
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');

// 터치 스와이프는 CDP 로 보낸다. page.touchscreen 은 탭만 지원한다.
async function swipeUp(page, x, y, dy = 160) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, py) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: py, id: 1 }] });
  await send('touchStart', y);
  const steps = 8;
  for (let i = 1; i <= steps; i++) { await send('touchMove', y - (dy * i) / steps); await page.waitForTimeout(16); }
  await send('touchEnd', y - dy);
  await page.waitForTimeout(400);
  await cdp.detach();
}

// 공용 스텁이 비워 두면 화면 자체가 그려지지 않는 두 경로(운영 로그·ArtCraft 관리)만 최소 응답을 덮어쓴다.
const EXTRA = {
  '/api/ops-logs/issues': { total: 0, items: [], next_cursor: null },
  '/api/ops-logs/trend': { unit: 'hour', hours: 24, points: [], total: 0 },
  '/api/ops-logs/deploys': { items: [] },
  '/api/artcraft/apps': { generated_at: '2026-10-17T00:00:00Z', stale: false, error: null, apps: [], remote: { checked_at: null, attempted_at: null, error: null, checking: false }, jobs: [] },
};
const browser = await chromium.launch(process.env.PW_CHANNEL === 'bundled' ? {} : { channel: 'chrome' });
const rows = [];
const violations = [];
for (const w of widths) {
  const mobile = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  await stub(ctx);
  await ctx.route((u) => u.pathname in EXTRA, (route) => route.fulfill({ json: EXTRA[new URL(route.request().url()).pathname], headers: { 'access-control-allow-origin': route.request().headers().origin ?? '*', 'access-control-allow-credentials': 'true' } }));
  for (const r of routes) {
    const page = await ctx.newPage();
    try { await page.goto(base + r, { waitUntil: 'networkidle', timeout: 20000 }); } catch (e) { violations.push(`${r}@${w}: goto 실패 ${String(e.message).slice(0, 80)}`); }
    await page.waitForTimeout(600);
    const lists = await page.evaluate(() => [...document.querySelectorAll('[role=tablist]')].map((tl, i) => {
      const box = tl.getBoundingClientRect();
      const tabs = [...tl.querySelectorAll('[role=tab]')].map((t) => {
        const rg = document.createRange(); rg.selectNodeContents(t);
        const rc = rg.getBoundingClientRect();
        return { text: (t.textContent ?? '').trim().slice(0, 16), top: rc.top, bottom: rc.bottom, hidden: rc.width === 0 };
      });
      return { i, label: tl.getAttribute('aria-label') ?? '', cls: tl.className, sh: tl.scrollHeight, ch: tl.clientHeight, st: tl.scrollTop, top: box.top, bottom: box.bottom, shown: box.width > 0 && box.height > 0, tabs, cx: box.left + Math.min(box.width / 2, 120), cy: box.top + box.height / 2 };
    }));
    for (const l of lists) {
      if (!l.shown) continue;
      const id = `${r}@${w} [${l.label || l.cls}]`;
      const bad = [];
      if (l.sh > l.ch) bad.push(`세로 overflow scrollHeight ${l.sh} > clientHeight ${l.ch}`);
      const clipped = l.tabs.filter((t) => !t.hidden && (t.top < l.top - 0.5 || t.bottom > l.bottom + 0.5));
      if (clipped.length) bad.push(`라벨 상자가 tablist 밖: ${clipped.map((t) => `${t.text}(${t.top.toFixed(1)}~${t.bottom.toFixed(1)} vs ${l.top.toFixed(1)}~${l.bottom.toFixed(1)})`).join(', ')}`);
      let swiped = null;
      if (mobile) {
        const inView = await page.evaluate((i) => { const tl = document.querySelectorAll('[role=tablist]')[i]; tl.scrollIntoView({ block: 'center' }); const b = tl.getBoundingClientRect(); return { x: b.left + Math.min(b.width / 2, 120), y: b.top + b.height / 2 }; }, l.i);
        await swipeUp(page, inView.x, inView.y);
        swiped = await page.evaluate((i) => document.querySelectorAll('[role=tablist]')[i].scrollTop, l.i);
        if (swiped !== 0) bad.push(`세로 스와이프 뒤 scrollTop ${swiped}`);
      }
      rows.push({ id, tabs: l.tabs.length, sh: l.sh, ch: l.ch, swiped, ok: !bad.length });
      for (const b of bad) violations.push(`${id}: ${b}`);
    }
    if (!lists.some((l) => l.shown)) rows.push({ id: `${r}@${w}`, tabs: 0, note: 'tablist 없음(이 합성 데이터에서는 렌더되지 않음)' });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
for (const row of rows) console.log(row.ok === undefined ? `-  ${row.id}  ${row.note}` : `${row.ok ? 'ok ' : 'BAD'} ${row.id}  tabs=${row.tabs} scrollH/clientH=${row.sh}/${row.ch}${row.swiped === null ? '' : ` swipe.scrollTop=${row.swiped}`}`);
const checked = rows.filter((r) => r.ok !== undefined).length;
if (violations.length) { console.log(`\n탭 계약 위반 ${violations.length}건 (검사한 tablist ${checked}개)`); for (const v of violations) console.log(`  - ${v}`); process.exit(1); }
console.log(`\n탭 계약 통과: tablist ${checked}개 검사`);
