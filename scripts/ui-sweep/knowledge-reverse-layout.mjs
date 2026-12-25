// Exact production preview with synthetic graph and reconstruction fixtures, never live API data.
// PLAYWRIGHT_CORE=<path>/index.mjs node scripts/ui-sweep/knowledge-reverse-layout.mjs --url=http://127.0.0.1:5399
/* global document, getComputedStyle */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import stub from './stub.mjs';
const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split(/=(.*)/s)));
const base = String(args.url ?? 'http://127.0.0.1:5399').replace(/\/$/, '');
const widths = String(args.widths ?? '320,390,1440').split(',').map(Number);
const themes = String(args.themes ?? 'light,dark').split(',');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
const launch = process.env.PW_CHROMIUM_PACKAGE ? { executablePath: process.env.PW_EXECUTABLE_PATH, args: (await import(process.env.PW_CHROMIUM_PACKAGE)).default.args }
  : process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] }
  : process.env.PW_CHANNEL === 'bundled' ? {} : { channel: 'chrome' };
const browser = await chromium.launch(launch);
if (args.out) await mkdir(args.out, { recursive: true });
try {
  for (const width of widths) for (const theme of themes) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, isMobile: width < 768, hasTouch: width < 768, colorScheme: theme, serviceWorkers: 'block' });
    await ctx.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
    await stub(ctx);
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
      await page.goto(base + '/knowledge-library?view=graph&ent=e-dep&cand=1', { waitUntil: 'domcontentloaded' });
      await page.locator('.kb3-graphtab .kb-detail').waitFor({ timeout: 30000 });
      if (width >= 768) await page.getByRole('button', { name: '목록', exact: true }).click();
      const chip = page.locator('.kb3-tree button').filter({ hasText: /very-long-organization-name/i }).first();
      await chip.waitFor({ timeout: 30000 });
      const relation = await chip.evaluate(e => {
        const a = e.getBoundingClientRect(), b = e.closest('li').getBoundingClientRect(), body = document.querySelector('.tk-screen__body');
        return { width: a.width, right: a.right, parentRight: b.right, height: a.height, scroll: e.scrollWidth, client: e.clientWidth, bodyScroll: body.scrollWidth, bodyClient: body.clientWidth, text: e.textContent };
      });
      assert.ok(relation.right <= relation.parentRight + 1 && relation.scroll <= relation.client + 1 && relation.height >= 44 && relation.bodyScroll <= relation.bodyClient + 1, 'long connected identity fits and remains tappable: ' + JSON.stringify(relation));
      await chip.scrollIntoViewIfNeeded();
      if (args.out) await page.screenshot({ path: join(args.out, `graph-${width}-${theme}.png`) });
      await chip.click();
      await page.waitForURL(u => u.searchParams.get('ent') === 'e-long');
      await page.goto(base + '/reverse/fixture-reverse', { waitUntil: 'domcontentloaded' });
      const finding = page.locator('.rv-summary__findings details').first();
      await finding.waitFor({ timeout: 30000 });
      const closed = await finding.evaluate(e => ({ open: e.open, height: e.getBoundingClientRect().height, label: e.querySelector('summary').textContent, legacyMarker: getComputedStyle(e.querySelector('summary'), '::before').display, iconCount: e.querySelectorAll('summary > .tk-icon').length }));
      assert.ok(!closed.open && closed.height <= 100 && closed.label.includes('불일치') && closed.legacyMarker === 'none' && closed.iconCount === 1, 'compact mismatch summary closed by default: ' + JSON.stringify(closed));
      await finding.scrollIntoViewIfNeeded();
      if (args.out) await page.screenshot({ path: join(args.out, `reverse-${width}-${theme}.png`) });
      await finding.locator('summary').focus();
      await page.keyboard.press('Space');
      const open = await finding.evaluate(e => ({ open: e.open, evidence: JSON.parse(e.querySelector('pre').textContent) }));
      assert.ok(open.open && open.evidence.path.endsWith('very-long-implementation-file-name.ts') && open.evidence.detail.includes('비교 증거'), 'full mismatch evidence available from keyboard');
      if (args.out) await page.screenshot({ path: join(args.out, `reverse-open-${width}-${theme}.png`) });
      assert.deepEqual(errors, [], 'page errors');
      console.log(JSON.stringify({ width, theme, relation, closed, evidencePath: open.evidence.path, errors }));
    } finally { await ctx.close(); }
  }
} finally { await browser.close(); }
