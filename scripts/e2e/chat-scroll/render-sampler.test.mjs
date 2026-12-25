import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderSampler, PAGE_TOOLS } from './scroll-lib.mjs';

function setup() {
  let height = 100, top = 40, observer, disconnected = false;
  const queue = [];
  const s = createRenderSampler({
    geometry: () => String(height),
    readFrame: () => ({ height, top }),
    observe: fn => { observer = fn; return () => { disconnected = true; }; },
    schedule: fn => queue.push(fn),
    waitUntilCurrent: async current => { if (!current()) throw new Error('pending resize'); },
  });
  return { s, set: (h, t) => { height=h; top=t; }, deliver: () => observer(), tick: () => queue.shift()(), disconnected: () => disconnected };
}

test('timer before observer delivery is deferred, delivered corrected frame is recorded', async () => {
  const t = setup();
  t.tick(); // initial observer delivery is not assumed
  t.deliver();
  t.tick();
  t.set(139, 79); // timer forced layout before the app observer's scroll correction
  t.tick();
  assert.deepEqual(t.s.frames.map(x => x.top), [40,40]);
  t.set(139, 40); // app observer runs first
  t.deliver(); // sampler records the same resize delivery phase
  t.tick();
  const r = await t.s.stop();
  assert.equal(r.deferredFrames, 2);
  assert.equal(r.resizeFrames,2);
  assert.deepEqual(r.frames.map(x=>x.top),[40,40,40,40,40]);
  assert.equal(r.frames[2].height,139);
  assert.ok(t.disconnected());
});

test('real uncorrected displacement at resize delivery remains observable', async () => {
  const t=setup(); t.deliver(); t.tick();
  t.set(139,79); t.tick(); t.deliver();
  // Even if the app corrects on a later task, delivery already recorded the drift.
  t.set(139,40); t.tick();
  const r=await t.s.stop();
  const tops=r.frames.map(x=>x.top);
  assert.equal(Math.max(...tops)-Math.min(...tops),39);
});

test('ordinary geometry-stable frame displacement remains observable', async () => {
  const t=setup(); t.deliver(); t.set(100,70); t.tick(); t.set(100,40); t.tick();
  const r=await t.s.stop(); assert.ok(r.frames.some(x=>x.top===70));
});

test('unresolved resize and stop failure cannot pass silently, observer is disconnected', async () => {
  const t=setup(); t.deliver(); t.set(139,79); t.tick();
  await assert.rejects(t.s.stop(), /pending resize/); assert.ok(t.disconnected());
});

test('PAGE_TOOLS browser script embeds a standalone parseable sampler factory', () => {
  assert.doesNotThrow(() => new Function(PAGE_TOOLS));
});
