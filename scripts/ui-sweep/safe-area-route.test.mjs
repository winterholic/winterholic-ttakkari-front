import test from 'node:test';
import assert from 'node:assert/strict';
import { fulfillSafeAreaRoute } from './safe-area-route.mjs';

function makeRoute({ method = 'GET', type = 'text/css', fetchError, bodyError, fulfillError, abortError } = {}) {
  const calls = [];
  const response = {
    headers: () => ({ 'content-type': type }),
    text: async () => {
      if (bodyError) throw new Error(bodyError);
      return 'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    },
  };
  const route = {
    request: () => ({ url: () => 'http://127.0.0.1/fake.css', method: () => method }),
    fetch: async options => { calls.push(['fetch', options]); if (fetchError) throw new Error(fetchError); return response; },
    fulfill: async options => { calls.push(['fulfill', options]); if (fulfillError) throw new Error(fulfillError); },
    abort: async code => { calls.push(['abort', code]); if (abortError) throw new Error(abortError); },
  };
  return { route, response, calls };
}
const inset = { top: 20, bottom: 34 };

test('GET safe-area substitution keeps real response and requests one bounded reset retry', async () => {
  const { route, response, calls } = makeRoute();
  const failures = [];
  await fulfillSafeAreaRoute(route, inset, failures);
  assert.deepEqual(calls, [['fetch', { maxRetries: 1 }], ['fulfill', { response, body: 'padding:20px 0px 34px 0px' }]]);
  assert.deepEqual(failures, []);
});

test('never retries non-idempotent requests and preserves unchanged non-JS/CSS responses', async () => {
  const { route, response, calls } = makeRoute({ method: 'POST', type: 'application/json' });
  const failures = [];
  await fulfillSafeAreaRoute(route, inset, failures);
  assert.deepEqual(calls, [['fetch', { maxRetries: 0 }], ['fulfill', { response }]]);
  assert.deepEqual(failures, []);
});

test('terminal fetch failure is evidence + aborted, never unhandled', async () => {
  const { route, calls } = makeRoute({ fetchError: 'route.fetch: read ECONNRESET\nAdditional details' });
  const failures = [];
  await fulfillSafeAreaRoute(route, inset, failures);
  assert.deepEqual(calls, [['fetch', { maxRetries: 1 }], ['abort', 'failed']]);
  assert.deepEqual(failures, [{ url: 'http://127.0.0.1/fake.css', error: 'route.fetch: read ECONNRESET' }]);
});

test('body and fulfill errors remain failures even when abort itself is cancelled', async () => {
  for (const options of [{ bodyError: 'body lost' }, { fulfillError: 'fulfill lost' }]) {
    const { route, calls } = makeRoute({ ...options, abortError: 'route cancelled' });
    const failures = [];
    await fulfillSafeAreaRoute(route, inset, failures);
    assert.deepEqual(calls.at(-1), ['abort', 'failed']);
    assert.deepEqual(failures, [{ url: 'http://127.0.0.1/fake.css', error: options.bodyError ?? options.fulfillError, abortError: 'route cancelled' }]);
  }
});
