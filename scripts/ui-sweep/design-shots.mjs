// 디자인 개편 전후 비교용 캡처. 같은 합성 데이터(stub.mjs)·폭·테마로 전체 화면 PNG 와 기본 수치를 남긴다.
// 사용: PLAYWRIGHT_CORE=<경로>/index.mjs node scripts/ui-sweep/design-shots.mjs --url=http://127.0.0.1:5399 --out=<폴더> \
//         --routes=/chat,/research?view=dashboard [--widths=390,1440] [--theme=light|dark] [--full]
// 결과: <out>/<route-slug>@<width>-<theme>.png 와 <out>/metrics.json(가로 넘침·문서 높이·콘솔 오류).
/* global document, window */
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
    await page.screenshot({ path: join(out, file), fullPage: Boolean(args.full) });
    metrics.push({ route: r, width: w, theme, file, hOverflow: m.docW > m.vw + 1, ...m, errors });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
await writeFile(join(out, 'metrics.json'), JSON.stringify(metrics, null, 2));
console.log(`${metrics.length} shots → ${out}`);
