// Production preview + synthetic task/plan fixtures. No live backend traffic.
// PLAYWRIGHT_CORE=<path>/index.mjs node scripts/ui-sweep/task-dependency-layout.mjs --url=http://127.0.0.1:5399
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
const browser = await chromium.launch(process.env.PW_EXECUTABLE_PATH
  ? { executablePath: process.env.PW_EXECUTABLE_PATH, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] }
  : process.env.PW_CHANNEL === 'bundled' ? {} : { channel: 'chrome' });
const failures = [];
const node = (id, parent_id, title, status) => ({ id, parent_id, title, kind: parent_id === 'desk' ? 'orchestrator' : 'worker', pool: 'personal', created_at: '2026-12-25T00:00:00Z', updated_at: '2026-12-25T00:01:00Z', archived_at: null, status, profile: null, model: null, last_result: null });
const nodes = [node('lead', 'desk', '릴리스 제품 검증', 'succeeded'), node('a', 'lead', '화면·접근성 확인', 'running'), node('b', 'lead', '프로덕션 테스트', 'running'), node('c', 'lead', '다음 조사', 'queued'), node('d', 'lead', '원인 분석', 'failed')];
if (args.out) await mkdir(args.out, { recursive: true });
try {
  for (const width of widths) for (const theme of themes) {
    const ctx = await browser.newContext({ viewport: { width, height: width === 320 ? 568 : width < 768 ? 844 : 900 }, isMobile: width < 768, hasTouch: width < 768, colorScheme: theme, serviceWorkers: 'block' });
    await ctx.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
    await stub(ctx);
    await ctx.route(u => u.pathname === '/api/tasks/active', r => r.fulfill({ json: { roots: ['lead'], nodes } }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
      await page.goto(base + '/pms/p1/plan', { waitUntil: 'domcontentloaded' });
      const neighbor = page.locator('.project-dependency__node').first();
      await neighbor.waitFor({ timeout: 30000 });
      const pill = await neighbor.locator('.pms-pill').evaluate(el => {
        const bounds = el.getBoundingClientRect(), parent = el.parentElement.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(el);
        const label = range.getBoundingClientRect();
        return { width: bounds.width, parent: parent.width, label: label.width, left: bounds.left, parentLeft: parent.left, inside: bounds.right <= parent.right + 1, align: getComputedStyle(el).alignSelf };
      });
      const originalTitle = await neighbor.locator('.pms-row__title').textContent();
      if (args.out) await page.screenshot({ path: join(args.out, `dependency-${width}-${theme}.png`) });
      const depOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      // The noninteractive status is content-width and left aligned; the entire row remains a selectable button.
      if (!(pill.inside && pill.width > pill.label && pill.width - pill.label <= 32 && Math.abs(pill.left - pill.parentLeft) <= 1 && depOverflow <= 1)) failures.push(`dependency/${width}/${theme}: stretched/clipped badge ${JSON.stringify(pill)}, overflow=${depOverflow}`);
      await neighbor.click();
      assert.ok((await page.locator('.project-dependency__center strong').textContent()).includes(originalTitle), 'dependency click still changes focus');
      await page.goto(base + '/tasks', { waitUntil: 'domcontentloaded' });
      await page.locator('.tasks-page__summary').waitFor({ timeout: 30000 });
      const count = await page.locator('.tasks-page__summary').textContent();
      const nav = page.getByRole('navigation', { name: '영역과 진행 중인 일' });
      const rootLabel = width >= 768 ? await nav.locator('.active-tasks .tk-sidebar__label').first().textContent() : null;
      const taskOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (args.out) await page.screenshot({ path: join(args.out, `tasks-${width}-${theme}.png`) });
      if (!(count?.includes('세션') && count.includes('실행 중 2') && count.includes('대기 1') && count.includes('실패 1') && (rootLabel === null || (rootLabel.includes('진행 중인 일') && rootLabel.includes('1'))) && taskOverflow <= 1)) failures.push(`tasks/${width}/${theme}: ambiguous counts ${JSON.stringify({ count, rootLabel, taskOverflow })}`);
      assert.deepEqual(errors, [], 'page errors');
      console.log(JSON.stringify({ width, theme, pill, depOverflow, count, rootLabel, taskOverflow, errors }));
    } finally { await ctx.close(); }
  }
} finally { await browser.close(); }
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
