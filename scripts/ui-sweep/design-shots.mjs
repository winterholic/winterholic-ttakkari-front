// 디자인 개편 전후 비교용 캡처. 같은 합성 데이터(stub.mjs)·폭·테마로 전체 화면 PNG 와 기본 수치를 남긴다.
// 사용: PLAYWRIGHT_CORE=<경로>/index.mjs node scripts/ui-sweep/design-shots.mjs --url=http://127.0.0.1:5399 --out=<폴더> \
//         --routes=/chat,/research?view=dashboard [--widths=390,1440] [--theme=light|dark] [--full]
// --full: 앱 셸은 높이가 100dvh 로 고정되고 안쪽 컨테이너(.tk-screen__body 등)가 스크롤하므로 fullPage 캡처는 뷰포트와 같다.
//         그래서 가장 많이 넘치는 스크롤 컨테이너의 scrollHeight 를 재서 뷰포트 높이를 그만큼 키운 뒤(상한 FULL_MAX_H) 찍는다.
// 결과: <out>/<route-slug>@<width>-<theme>.png 와 <out>/metrics.json(가로 넘침·문서 높이·콘솔 오류).
/* global document, window, getComputedStyle */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import stub from './stub.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split(/=(.*)/s)).map(([k, v]) => [k, v ?? true]));
const base = String(args.url ?? 'http://127.0.0.1:5399').replace(/\/$/, '');
const out = resolve(String(args.out ?? 'design-shots'));
const routes = String(args.routes ?? '/chat').split(',').filter(Boolean);
const widths = String(args.widths ?? '390,1440').split(',').map(Number);
const theme = String(args.theme ?? 'light');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');

const FULL_MAX_H = 6000;
// 안쪽 스크롤 컨테이너 중 숨은 높이가 가장 큰 것의 넘침 크기. 뷰포트를 키우면 vh 기반 높이가 같이 커질 수 있어 안정될 때까지 몇 번 다시 잰다.
async function growViewportToContent(page, baseH, w) {
  const hidden = () => page.evaluate(() => {
    let best = 0;
    for (const el of document.querySelectorAll('body *')) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.clientHeight > 100) best = Math.max(best, el.scrollHeight - el.clientHeight);
    }
    return Math.max(best, document.documentElement.scrollHeight - window.innerHeight);
  });
  let h = baseH;
  for (let i = 0; i < 4; i++) {
    const extra = await hidden();
    if (extra <= 1 || h >= FULL_MAX_H) break;
    h = Math.min(FULL_MAX_H, h + extra);
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(300);
  }
  return h;
}

const slug = (r) => r.replace(/^\//, '').replace(/[^a-zA-Z0-9가-힣=-]+/g, '_').slice(0, 80) || 'root';
await mkdir(out, { recursive: true });
const browser = await chromium.launch(process.env.PW_CHANNEL === 'bundled' ? {} : { channel: 'chrome' });
const metrics = [];
for (const w of widths) {
  const mobile = w < 768;
  const ctx = await browser.newContext({
    viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile, hasTouch: mobile, colorScheme: theme === 'dark' ? 'dark' : 'light',
  });
  await stub(ctx);
  for (const r of routes) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    try {
      await page.goto(base + r, { waitUntil: 'networkidle', timeout: 20000 });
    } catch (e) { errors.push(`goto: ${String(e.message).slice(0, 120)}`); }
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => ({
      docW: document.documentElement.scrollWidth, vw: window.innerWidth, docH: document.documentElement.scrollHeight,
      title: document.querySelector('h1')?.textContent?.trim().slice(0, 60) ?? null,
    }));
    const file = `${slug(r)}@${w}-${theme}.png`;
    let shotH = null;
    if (args.full) shotH = await growViewportToContent(page, mobile ? 844 : 900, w);
    await page.screenshot({ path: join(out, file), fullPage: Boolean(args.full) });
    metrics.push({ route: r, width: w, theme, file, hOverflow: m.docW > m.vw + 1, ...m, ...(shotH ? { shotH, capped: shotH >= FULL_MAX_H } : {}), errors });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
await writeFile(join(out, 'metrics.json'), JSON.stringify(metrics, null, 2));
console.log(`${metrics.length} shots → ${out}`);
