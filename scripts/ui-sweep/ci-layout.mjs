// Vendored DS를 이용해 외부 DS 저장소 없이 검사한다.
import { spawn } from 'node:child_process';
import { createServer } from 'vite';
const engine = process.argv[2] ?? 'webkit';
if (!['chromium', 'webkit'].includes(engine)) throw new Error('invalid browser');
process.env.TTAKKARI_NO_ENV_FILE = '1';
const port = 5399;
process.env.VITE_API_BASE = 'http://127.0.0.1:' + port;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true }, logLevel: 'error' });
try {
  await server.listen();
  const routes = ['/chat','/more','/accounts','/workspace/s1','/memos','/memos/new','/calendar','/notifications','/resources','/files','/library','/meetings/new','/collect?view=overview','/collect?view=sources','/research?view=dashboard'];
  const args = ['scripts/ui-sweep/webkit-shots.mjs', '--browser=' + engine, '--url=' + process.env.VITE_API_BASE, '--strict-route', '--routes=' + routes.join(','), '--widths=320,390', '--out=browser-evidence/layout-' + engine, '--tag=ci'];
  process.exitCode = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', code => resolve(code ?? 1));
  });
} finally { await server.close(); }
