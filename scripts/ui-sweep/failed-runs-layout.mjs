// Production preview + synthetic failed runs. Never contacts an API backend.
// PLAYWRIGHT_CORE=<path>/index.mjs node scripts/ui-sweep/failed-runs-layout.mjs --url=http://127.0.0.1:5399
/* global document, getComputedStyle */
import assert from 'node:assert/strict';
import stub from './stub.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split(/=(.*)/s)));
const base = String(args.url ?? 'http://127.0.0.1:5399').replace(/\/$/, '');
const widths = String(args.widths ?? '320,390,1440').split(',').map(Number);
const themes = String(args.themes ?? 'light,dark').split(',');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
const browser = await chromium.launch(process.env.PW_CHANNEL === 'bundled' ? {} : { channel: 'chrome' });
try {
  for (const width of widths) for (const theme of themes) {
    const mobile = width < 768;
    const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile, colorScheme: theme });
    // Permit no remote page/data; stub registered last resolves all application API calls.
    await ctx.route('**/*', (route) => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
    await stub(ctx);
    const page = await ctx.newPage();
    try {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(base + '/tasks/failed', { waitUntil: 'domcontentloaded' });
      await page.locator('.failed-run').first().waitFor({ timeout: 30000 });
      assert.equal(await page.locator('.failed-run').count(), 5);
      const data = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        rows: [...document.querySelectorAll('.failed-run')].map((row) => {
          const box = (selector) => row.querySelector(selector).getBoundingClientRect();
          const cause = box('.failed-run__cause'), title = box('.failed-run__title');
          const time = box('.failed-run__time'), action = box('.failed-run__actions > button');
          const bounds = row.getBoundingClientRect();
          return {
            fullWidth: Math.abs(cause.width - title.width) < 1,
            sameFooter: time.top >= action.top && time.bottom <= action.bottom && time.right <= action.left,
            actionHeight: action.height,
            inside: [cause, title, time, action].every((r) => r.left >= bounds.left && r.right <= bounds.right),
            metaEllipsis: getComputedStyle(row.querySelector('.failed-run__session')).textOverflow === 'ellipsis',
            desktopColumns: cause.right <= title.left && title.right <= action.left,
          };
        }),
      }));
      assert.deepEqual(errors, [], `${width}/${theme} page errors`);
      assert.ok(data.overflow <= 1, `${width}/${theme}: horizontal overflow`);
      for (const row of data.rows) {
        assert.ok(row.inside && row.metaEllipsis, `${width}/${theme}: row clipping`);
        if (mobile) assert.ok(row.fullWidth && row.sameFooter && row.actionHeight >= 44, `${width}/${theme}: mobile footer contract`);
        else assert.ok(row.desktopColumns, `${width}/${theme}: desktop columns`);
      }
      assert.ok(await page.getByRole('link', { name: /빌드 오류를 고치고 다시 실행해 줘 1/ }).count());
      assert.equal(await page.getByRole('button', { name: '다시 시도' }).count(), 5);
      console.log(`PASS ${width}/${theme} • 5 rows • no overflow`);
    } finally { await ctx.close(); }
  }
} finally { await browser.close(); }
