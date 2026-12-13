// Production-build browser measurement of the usage dialog against an isolated backend (20 synthetic accounts).
// No real account or provider is involved: the backend is the isolated stack from the backend repo's
// scripts/perf/run_usage_v2_perf.py, which exports PERF_API_URL, PERF_API_PASSWORD and PERF_FRONT_PORT.
//
//   node scripts/perf/usage-v2-perf.mjs [--runs=12] [--observe-seconds=130] [--out=perf.json] [--old-ref=<git ref>|none]
//
// Scenarios, all against the same backend and data:
//   v2          this checkout's production build; GET /api/accounts/usage/snapshot.
//   legacy-404  the same bundle with the snapshot route answered 404 in the browser, so it takes its old-server path
//               (cached list + one live GET per account).
//   pre-v2      a production build of --old-ref (default: the commit before the V2 usage work, f6f4cbc^), built in a
//               temporary git worktree. This is the real previous UI.
// Numbers come from headless Chrome on this machine; a shared-memory-blind RSS sum over the browser process tree.
import { spawn, execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const sh = promisify(execFile);
const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]) ?? fallback;
const API = process.env.PERF_API_URL;
const PASSWORD = process.env.PERF_API_PASSWORD;
const FRONT_PORT = Number(process.env.PERF_FRONT_PORT ?? 18788);
if (!API || !PASSWORD) throw new Error('PERF_API_URL and PERF_API_PASSWORD are required (see header)');
if (/:(8787|8788|8789)\b/.test(API) || [8787, 8788, 8789].includes(FRONT_PORT)) throw new Error('refusing a port production may use');
const RUNS = Number(arg('runs', 12));
const OBSERVE_MS = Number(arg('observe-seconds', 130)) * 1000;
const OLD_REF = arg('old-ref', 'f6f4cbc^');
const OUT = arg('out', 'browser-evidence/usage-v2-perf.json');
const pw = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');

const pct = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.max(0, Math.ceil(q / 100 * s.length) - 1)] : NaN; };
const stats = (xs) => ({ n: xs.length, p50: round(pct(xs, 50)), p95: round(pct(xs, 95)), max: round(Math.max(...xs)), min: round(Math.min(...xs)),
  mean: round(xs.reduce((a, b) => a + b, 0) / (xs.length || 1)) });
const round = (n) => Math.round(n * 10) / 10;

// ---- process-tree sampler (CPU% from cumulative cputime deltas, RSS in MB) ----
const toSec = (t) => t.split(':').reduce((acc, p) => acc * 60 + parseFloat(p), 0);
async function tree(rootPid) {
  const { stdout } = await sh('ps', ['-A', '-o', 'pid=,ppid=,rss=,cputime=']);
  const rows = stdout.trim().split('\n').map((l) => l.trim().split(/\s+/)).map(([pid, ppid, rss, cpu]) => ({ pid: +pid, ppid: +ppid, rss: +rss, cpu: toSec(cpu) }));
  const kids = new Map(); for (const r of rows) kids.set(r.ppid, [...(kids.get(r.ppid) ?? []), r]);
  const out = []; const walk = (pid) => { const me = rows.find((r) => r.pid === pid); if (me) out.push(me); for (const k of kids.get(pid) ?? []) walk(k.pid); };
  walk(rootPid); return out;
}
function startSampler(pid, intervalMs = 2000) {
  const samples = []; let prev = new Map(); let stopped = false;
  const tick = async () => {
    const now = Date.now() / 1000; const procs = await tree(pid).catch(() => []);
    let cpu = 0; const next = new Map();
    for (const p of procs) { const before = prev.get(p.pid); if (before && now > before.t) cpu += 100 * (p.cpu - before.cpu) / (now - before.t); next.set(p.pid, { t: now, cpu: p.cpu }); }
    prev = next;
    if (procs.length) samples.push({ t: round(now), cpu_pct: round(cpu), rss_mb: round(procs.reduce((a, p) => a + p.rss, 0) / 1024), procs: procs.length });
  };
  const loop = (async () => { while (!stopped) { await tick(); await new Promise((r) => setTimeout(r, intervalMs)); } })();
  return { samples, stop: async () => { stopped = true; await loop; } };
}
function summarize(samples, from = 0, to = Infinity) {
  const rows = samples.filter((s) => s.t >= from && s.t <= to).slice(1);
  if (!rows.length) return { samples: 0 };
  const cpu = rows.map((r) => r.cpu_pct), rss = rows.map((r) => r.rss_mb);
  return { samples: rows.length, cpu_mean_pct: round(cpu.reduce((a, b) => a + b, 0) / cpu.length), cpu_p95_pct: round(pct(cpu, 95)), cpu_max_pct: round(Math.max(...cpu)),
    rss_first_mb: rss[0], rss_last_mb: rss.at(-1), rss_mean_mb: round(rss.reduce((a, b) => a + b, 0) / rss.length), rss_max_mb: round(Math.max(...rss)) };
}

// ---- in-page instrumentation: React commits (devtools hook works in production), long tasks, DOM mutations ----
const initScript = () => {
  const perf = { commits: 0, longtasks: [], mutations: 0, clickAt: null, firstRowAt: null, settledAt: null, cards: 0 };
  Object.defineProperty(window, '__perf', { value: perf });
  const hook = { supportsFiber: true, renderers: new Map(), isDisabled: false,
    inject(r) { const id = this.renderers.size + 1; this.renderers.set(id, r); return id; },
    onCommitFiberRoot() { perf.commits += 1; }, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {} };
  Object.defineProperty(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__', { value: hook, configurable: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) perf.longtasks.push({ at: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true });
  addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target.closest('[role="menuitem"],button') : null;
    if (t && t.textContent?.trim() === '사용량' && perf.clickAt === null) {
      perf.clickAt = performance.now(); perf.commitsAtClick = perf.commits;
      const check = () => {
        const rows = document.querySelectorAll('.usage-compact__row, .usage-card[data-engine]');
        const loading = document.querySelectorAll('.usage-card__loading').length;
        if (rows.length && perf.firstRowAt === null) perf.firstRowAt = performance.now();
        if (rows.length && loading === 0 && perf.settledAt === null) { perf.settledAt = performance.now(); perf.cards = rows.length; perf.commitsAtSettled = perf.commits; }
      };
      new MutationObserver(() => { perf.mutations += 1; check(); }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      check();
    }
  }, true);
};

async function openApp(browser, scenario) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const login = await context.request.post(`${API}/api/auth/login`, { data: { password: PASSWORD } });
  if (!login.ok()) throw new Error(`login failed ${login.status()}`);
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('tk-onboarded', '1')); // skip the first-run tour dialog
  await page.addInitScript(initScript);
  const requests = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (r.url().startsWith(API)) requests.push({ at: Date.now(), method: r.method(), path: u.pathname }); });
  // With serviceWorkers blocked, register() resolves without a registration and pwaUpdate reads reg.waiting. That error is
  // caused by this harness, not by the app, so it is excluded. The deliberate legacy 404 produces one console error.
  const harnessNoise = (t) => t.includes("reading 'waiting'") || (scenario === 'legacy-404' && t.includes('404 (Not Found)'));
  const errors = []; page.on('pageerror', (e) => { if (!harnessNoise(String(e))) errors.push(String(e)); });
  page.on('console', (m) => { if (m.type() === 'error' && !harnessNoise(m.text())) errors.push(m.text()); });
  if (scenario === 'legacy-404') await page.route('**/api/accounts/usage/snapshot', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"not_found","message":"legacy"}' }));
  const navStart = Date.now();
  await page.goto(`http://127.0.0.1:${FRONT_PORT}/chat`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: '사용자 메뉴' }).waitFor({ timeout: 30000 });
  const shellMs = Date.now() - navStart;
  await page.waitForLoadState('networkidle').catch(() => {});
  return { context, page, requests, errors, shellMs };
}
const accountPaths = (reqs) => reqs.filter((r) => r.path.startsWith('/api/accounts'));
const countBy = (reqs) => reqs.reduce((m, r) => { const k = `${r.method} ${r.path.replace(/[0-9a-f-]{36}/g, ':id')}`; m[k] = (m[k] ?? 0) + 1; return m; }, {});

async function openUsage(page) {
  await page.getByRole('button', { name: '사용자 메뉴' }).click();
  await page.getByRole('menuitem', { name: '사용량' }).click();
}

// ---- main ----
async function build(cwd) {
  const dir = await mkdtemp(join(tmpdir(), 'ttk-front-perf-'));
  const t = Date.now();
  await sh('pnpm', ['exec', 'vite', 'build', '--outDir', dir, '--emptyOutDir'], { cwd, env: { ...process.env, TTAKKARI_NO_ENV_FILE: '1', VITE_API_BASE: API }, maxBuffer: 1 << 26 });
  console.error(`production build ${(Date.now() - t) / 1000}s (${cwd}) -> ${dir}`);
  return dir;
}
const dists = { v2: await build(process.cwd()) };
let oldTree = null;
if (OLD_REF !== 'none') {
  oldTree = await mkdtemp(join(tmpdir(), 'ttk-front-old-'));
  await sh('git', ['worktree', 'add', '--detach', oldTree, OLD_REF]);
  await sh('pnpm', ['install', '--frozen-lockfile'], { cwd: oldTree, maxBuffer: 1 << 26 });
  dists['pre-v2'] = await build(oldTree);
}
let preview = null;
// pnpm starts vite as a child, so stop the whole process group; a surviving old server would keep the port and serve the wrong build.
const stopPreview = async () => { if (preview) { try { process.kill(-preview.pid, 'SIGTERM'); } catch { /* already gone */ } preview = null; await new Promise((r) => setTimeout(r, 1000)); } };
async function servePreview(dist) {
  await stopPreview();
  preview = spawn('pnpm', ['exec', 'vite', 'preview', '--outDir', dist, '--port', String(FRONT_PORT), '--strictPort', '--host', '127.0.0.1'],
    { env: { ...process.env, TTAKKARI_NO_ENV_FILE: '1' }, stdio: 'ignore', detached: true });
  await new Promise((r) => setTimeout(r, 1500));
  if (preview.exitCode !== null) throw new Error('preview exited (port busy?)');
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${FRONT_PORT}/`)).ok) return; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 500)); }
  throw new Error('preview did not start');
}

const result = { startedAt: new Date().toISOString(), runs: RUNS, observeSeconds: OBSERVE_MS / 1000, browser: null, build: 'production (vite build), headless Chrome 1440x900, service worker blocked', scenarios: {} };
// Playwright does not expose the browser pid. A unique, ignored flag lets us find the root browser process.
const tag = `perf-tag-${process.pid}-${Date.now()}`;
const browser = await pw.chromium.launch({ channel: 'chrome', headless: true, args: [`--${tag}=1`] });
result.browser = browser.version();
const browserPid = await (async () => {
  const { stdout } = await sh('ps', ['-A', '-o', 'pid=,command=']);
  const line = stdout.split('\n').find((l) => l.includes(`--${tag}=1`) && !l.includes('--type='));
  if (!line) throw new Error('browser root process not found');
  return Number(line.trim().split(/\s+/)[0]);
})();
const sampler = startSampler(browserPid);
try {
  // Baseline: shell open, dialog closed.
  await servePreview(dists.v2);
  { const s = await openApp(browser, 'v2'); const a = Date.now() / 1000;
    const r0 = s.requests.length; await new Promise((r) => setTimeout(r, 20000));
    result.baselineShellIdle20s = { apiRequests: s.requests.length - r0, browser: summarize(sampler.samples, a), shellMs: s.shellMs }; await s.context.close(); }
  const plan = [['v2', 'v2'], ['legacy-404', 'v2'], ...(dists['pre-v2'] ? [['pre-v2', 'pre-v2']] : [])];
  for (const [scenario, which] of plan) {
    await servePreview(dists[which]);
    const out = { displayMs: [], settledMs: [], commitsToSettled: [], commits3s: [], runs: [] };
    for (let i = 0; i < RUNS; i++) {
      const s = await openApp(browser, scenario);
      try {
        const r0 = s.requests.length;
        await openUsage(s.page);
        await s.page.waitForFunction(() => window.__perf.settledAt !== null, null, { timeout: 60000 });
        await new Promise((r) => setTimeout(r, 3000));
        const p = await s.page.evaluate(() => ({ ...window.__perf }));
        out.displayMs.push(p.firstRowAt - p.clickAt); out.settledMs.push(p.settledAt - p.clickAt);
        out.commitsToSettled.push(p.commitsAtSettled - p.commitsAtClick);
        out.commits3s.push(p.commits - p.commitsAtClick);
        out.longTasksFirst3s = (out.longTasksFirst3s ?? 0) + p.longtasks.filter((t) => t.at >= p.clickAt && t.at <= p.clickAt + 3000).length;
        out.requestsFirst3s = out.requestsFirst3s ?? [];
        out.requestsFirst3s.push(accountPaths(s.requests.slice(r0)).length);
        out.cards = p.cards;
        if (s.errors.length) out.runs.push({ run: i, errors: s.errors.slice(0, 3) });
      } finally { await s.context.close(); }
    }
    out.initialDisplay = stats(out.displayMs); out.settled = stats(out.settledMs);
    out.commitsToSettledStats = stats(out.commitsToSettled); out.commitsFirst3s = stats(out.commits3s);
    // Long observation with the dialog open: the first minute, and the whole window so that a 120 s poll cycle is counted.
    const s = await openApp(browser, scenario);
    await openUsage(s.page);
    await s.page.waitForFunction(() => window.__perf.settledAt !== null, null, { timeout: 60000 });
    const from = Date.now();
    const snap = () => s.page.evaluate(() => ({ commits: window.__perf.commits, mutations: window.__perf.mutations, longtasks: window.__perf.longtasks.map((t) => t.ms) }));
    const before = await snap();
    await new Promise((r) => setTimeout(r, Math.min(60000, OBSERVE_MS)));
    const at60 = await snap(); const t60 = Date.now();
    await new Promise((r) => setTimeout(r, Math.max(0, OBSERVE_MS - 60000)));
    const after = await snap();
    const windowOf = (reqs, to) => reqs.filter((r) => r.at >= from && r.at <= to);
    const summary = (reqs, a, b) => ({ totalApiRequests: reqs.length, accountApiRequests: accountPaths(reqs).length, byEndpoint: countBy(reqs),
      reactCommits: b.commits - a.commits, domMutations: b.mutations - a.mutations, longTasks: b.longtasks.length - a.longtasks.length,
      longTaskMs: round(b.longtasks.slice(a.longtasks.length).reduce((x, y) => x + y, 0)) });
    out.observation = { firstMinute: summary(windowOf(s.requests, t60), before, at60),
      fullWindow: { seconds: OBSERVE_MS / 1000, ...summary(windowOf(s.requests, Date.now()), before, after) },
      browser: summarize(sampler.samples, from / 1000), pageErrors: s.errors.slice(0, 5) };
    out.openToObservedRequests = countBy(accountPaths(s.requests));
    await s.context.close();
    delete out.runs; result.scenarios[scenario] = out;
  }
} finally {
  await sampler.stop();
  result.browserSamples = sampler.samples;
  await browser.close();
  await stopPreview();
  for (const d of Object.values(dists)) await rm(d, { recursive: true, force: true });
  if (oldTree) { await sh('git', ['worktree', 'remove', '--force', oldTree]).catch(() => {}); await rm(oldTree, { recursive: true, force: true }); }
}
await mkdir(join(OUT, '..'), { recursive: true });
await writeFile(OUT, JSON.stringify(result, null, 1));
const brief = { browser: result.browser, baselineShellIdle20s: result.baselineShellIdle20s };
for (const [k, v] of Object.entries(result.scenarios)) brief[k] = { cards: v.cards, initialDisplay: v.initialDisplay, settled: v.settled, commitsToSettled: v.commitsToSettledStats, commitsFirst3s: v.commitsFirst3s, longTasksFirst3s: v.longTasksFirst3s, requestsFirst3s: v.requestsFirst3s, observation: v.observation, accountRequestsFromOpen: v.openToObservedRequests };
console.log(JSON.stringify(brief));
