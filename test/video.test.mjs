// Smoke test for both videos: every scene draws at start, middle and end without throwing.
// The canvas is a stub that accepts every call, so this finds missing names and bad data, not looks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partition } from '../js/algo.js';
import { proofHash, proofModel, proofScenes } from '../js/proofs.js';
import { buildModel, buildScenes } from '../js/explainer.js';

const teams = JSON.parse(readFileSync(new URL('./fixtures/teams-2025.json', import.meta.url), 'utf8'));
const colorsFor = names => names.map(() => '#123456');

function stubContext() {
  const calls = { count: 0 };
  const ctx = new Proxy({}, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'measureText') return s => ({ width: 7 * String(s).length });
      return () => { calls.count++; };
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  return { ctx, calls };
}

function drawAll(scenes) {
  assert.ok(scenes.length > 0);
  for (const sc of scenes) {
    for (const p of [0, 0.5, 1]) {
      const { ctx, calls } = stubContext();
      assert.doesNotThrow(() => sc.draw(ctx, p), `${sc.title} at ${p}`);
      assert.ok(Array.isArray(sc.panel(p)), `${sc.title} panel`);
      assert.equal(typeof (typeof sc.caption === 'function' ? sc.caption(p) : sc.caption), 'string');
      assert.ok(calls.count > 0, `${sc.title} draws something`);
    }
  }
}

test('explainer video: every scene draws', () => {
  drawAll(buildScenes(buildModel({ teams, k: 4, season: '2025/26', colorsFor, istAvgTrip: 300 })));
});

for (const proven of [true, false]) {
  test(`proof video (${proven ? 'proven' : 'gap'}): every scene draws`, () => {
    const { assign } = partition(teams, { k: 4 });
    const entry = { proven, cost: 35000, lower: proven ? 35000 : 34000, nodes: 12, seconds: 300 };
    const colors = colorsFor([1, 2, 3, 4]);
    drawAll(proofScenes(proofModel({ teams, assign, k: 4, colors, entry, season: '2025/26' })));
  });
}

test('proofHash: deep links to the proof view and video', () => {
  assert.deepEqual(proofHash('#beweise'), { video: false, startAt: 0 });
  assert.deepEqual(proofHash('#beweisvideo'), { video: true, startAt: 0 });
  assert.deepEqual(proofHash('#beweisvideo=40'), { video: true, startAt: 40 });
  assert.equal(proofHash('#beweis'), null);
  assert.equal(proofHash('#video'), null);
  assert.equal(proofHash(''), null);
});
