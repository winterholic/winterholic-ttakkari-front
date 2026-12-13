// V2 usage-specific browser evidence. Synthetic fetch fixture, no live API.
/* global window */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
const engine = process.argv[2] ?? 'chromium';
if (!['chromium', 'webkit'].includes(engine)) throw new Error('invalid browser');
const pw = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
process.env.TTAKKARI_NO_ENV_FILE = '1';
const port = 5397;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true }, logLevel: 'error' });
const results = [];
await mkdir('browser-evidence', { recursive: true });
let browser;
try {
  await server.listen();
  browser = await pw[engine].launch();
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const metrics = { width, engine };
    try {
      const started = performance.now();
      await page.goto(`http://127.0.0.1:${port}/scripts/ui-sweep/subscription-preview.html?state=v2`, { waitUntil: 'domcontentloaded' });
      const rows = page.locator('.usage-compact__row');
      await rows.last().waitFor({ timeout: 15000 });
      metrics.initialDisplayMs = Math.round(performance.now() - started);
      assert.equal(await rows.count(), 18, 'disabled accounts must be collapsed');
      const readCounts = () => page.evaluate(() => window.__usageFixtureRequests);
      const initial = await readCounts();
      metrics.initialRequests = initial;
      assert.equal(Object.entries(initial).filter(([k]) => k.endsWith('/usage/snapshot')).reduce((n, [,v]) => n + v, 0), 1);
      assert.equal(Object.keys(initial).filter(k => /\/usage$|\/usage\/cached$|\/subscription$/.test(k)).length, 0, 'no hidden per-account polling');
      const fits = () => page.locator('dialog[open]').evaluate(el => {
        const body = el.querySelector('.tk-dialog__body') ?? el;
        return { viewport: window.innerWidth, right: el.getBoundingClientRect().right,
          content: body.scrollWidth, client: body.clientWidth };
      });
      metrics.overview = await fits();
      assert.ok(metrics.overview.right <= width + 1 && metrics.overview.content <= metrics.overview.client + 1, 'overview overflows');
      await page.getByLabel('비활성 계정 표시').check();
      assert.equal(await rows.count(), 20);
      await page.getByLabel('비활성 계정 표시').uncheck();
      await page.getByLabel('공급자').selectOption('codex');
      assert.equal(await rows.count(), 6);
      await page.getByLabel('공급자').selectOption('all');
      await page.getByLabel('계정 검색').fill('계정 1 ·');
      assert.equal(await rows.count(), 1);
      await page.getByRole('button', { name: /계정 1 · .* 사용량 상세/ }).click();
      const detail = page.getByRole('complementary', { name: /계정 1 · .* 상세 정보/ });
      await detail.waitFor();
      metrics.detail = await fits();
      assert.ok(metrics.detail.content <= metrics.detail.client + 1, 'detail overflows');
      await page.getByRole('button', { name: '자동 관리 상세' }).click();
      await detail.getByRole('switch').waitFor();
      const after = await readCounts();
      metrics.detailRequests = after;
      assert.equal(Object.entries(after).filter(([k]) => k.endsWith('/subscription')).reduce((n, [,v]) => n + v, 0), 1);
      await page.getByRole('button', { name: '계정 상세 닫기' }).click();
      assert.equal(await detail.count(), 0);
      await page.getByLabel('계정 검색').fill('');
      await page.getByRole('button', { name: '회사 계정 (4)' }).click();
      assert.equal(await rows.count(), 4);
      assert.deepEqual(errors, []);
      metrics.ok = true;
    } catch (e) { metrics.ok = false; metrics.error = String(e); metrics.pageErrors = errors; }
    finally {
      await page.screenshot({ path: `browser-evidence/usage-v2-${engine}-${width}.png` }).catch(() => {});
      results.push(metrics);
      console.log(JSON.stringify(metrics));
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
  await writeFile(`browser-evidence/usage-v2-${engine}.json`, JSON.stringify(results, null, 2));
}
if (results.length !== 3 || results.some(r => !r.ok)) process.exitCode = 1;
