// Tests for the lower bound and the proof of optimality (js/bound.js). Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haversine, capacities, partition } from '../js/algo.js';
import { eigSym, proofTable, proveSplit, proofText, splitCost, splitCount, splitKey } from '../js/bound.js';

// Deterministic pseudo-random points in a box around Germany.
function points(n, seed = 1) {
  let s = seed;
  const rand = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  return Array.from({ length: n }, (_, i) => ({ name: `T${i}`, lat: 47.5 + 7 * rand(), lon: 6 + 9 * rand() }));
}

// Shortest split by trying every one (small n only). Labels are created in order, so each split is seen once.
function bruteForce(teams, k) {
  const n = teams.length;
  const caps = capacities(n, k).sort((a, b) => b - a);
  const big = caps[0], bigCount = caps.filter(c => c === big).length;
  const label = new Array(n).fill(-1);
  const count = new Array(k).fill(0);
  let best = Infinity;
  const go = (i, opened, c) => {
    if (c >= best) return;
    if (i === n) {
      if (opened === k && count.filter(x => x === big).length <= bigCount) best = c;
      return;
    }
    for (let g = 0; g < Math.min(opened + 1, k); g++) {
      if (count[g] === big) continue;
      let add = 0;
      for (let j = 0; j < i; j++) if (label[j] === g) add += haversine(teams[i], teams[j]);
      label[i] = g; count[g]++;
      go(i + 1, Math.max(opened, g + 1), c + add);
      label[i] = -1; count[g]--;
    }
  };
  go(0, 0, 0);
  return best;
}

test('eigSym returns ascending eigenvalues with orthonormal eigenvectors', () => {
  const n = 7;
  let s = 3;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  const A = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) A[i * n + j] = A[j * n + i] = rnd();
  const { values, vectors } = eigSym(A, n);
  for (let c = 1; c < n; c++) assert.ok(values[c - 1] <= values[c]);
  for (let c = 0; c < n; c++) {
    for (let i = 0; i < n; i++) {
      let av = 0;
      for (let j = 0; j < n; j++) av += A[i * n + j] * vectors[j * n + c];
      assert.ok(Math.abs(av - values[c] * vectors[i * n + c]) < 1e-10);
    }
    for (let d = 0; d < n; d++) {
      let dot = 0;
      for (let i = 0; i < n; i++) dot += vectors[i * n + c] * vectors[i * n + d];
      assert.ok(Math.abs(dot - (c === d ? 1 : 0)) < 1e-10);
    }
  }
});

test('splitCost sums the distances inside each league', () => {
  const t = points(4);
  const c = splitCost(t, [0, 0, 1, 1]);
  assert.ok(Math.abs(c - haversine(t[0], t[1]) - haversine(t[2], t[3])) < 1e-9);
});

test('splitKey changes with the teams, their positions and k', () => {
  const t = points(6);
  const key = splitKey(t, 2);
  assert.equal(splitKey(points(6), 2), key);
  assert.notEqual(splitKey(t, 3), key);
  assert.notEqual(splitKey(t.slice(1), 2), key);
  assert.notEqual(splitKey(t.map((x, i) => (i ? x : { ...x, lat: x.lat + 0.01 })), 2), key);
  assert.match(key, /^[0-9a-f]{8}$/);
});

for (const [n, k, seed] of [[12, 3, 1], [11, 3, 2], [12, 4, 5]]) {
  test(`proveSplit proves the shortest split (${n} teams, ${k} leagues)`, () => {
    const t = points(n, seed);
    const opt = bruteForce(t, k);
    const { assign } = partition(t, { k });
    const r = proveSplit(t, assign, k, { timeLimit: 60 });
    assert.equal(r.proven, true);
    assert.ok(Math.abs(r.cost - opt) < 1e-6, `cost ${r.cost} vs optimum ${opt}`);
    assert.ok(r.lower <= opt + 1e-6, `lower ${r.lower} above optimum ${opt}`);
  });
}

test('proveSplit does not call a poor split optimal and returns the shorter one', () => {
  const t = points(12, 1);
  const k = 3;
  const opt = bruteForce(t, k);
  const poor = t.map((_, i) => i % k);
  assert.ok(splitCost(t, poor) > opt + 1);
  const r = proveSplit(t, poor, k, { timeLimit: 60 });
  assert.equal(r.proven, true);
  assert.equal(r.improved, true);
  assert.ok(Math.abs(r.cost - opt) < 1e-6);
  assert.ok(Math.abs(splitCost(t, r.assign) - opt) < 1e-6);
  assert.deepEqual(r.assign.map(g => r.assign.filter(x => x === g).length).sort(),
    capacities(12, k).flatMap(c => new Array(c).fill(c)).sort());
});

test('proveSplit stopped early still gives a valid lower bound', () => {
  const t = points(12, 5);
  const k = 4;
  const opt = bruteForce(t, k);
  const { assign } = partition(t, { k });
  const r = proveSplit(t, assign, k, { maxNodes: 1 });
  assert.ok(r.lower <= opt + 1e-6);
  assert.ok(r.lower > 0);
  assert.ok(r.gap >= 0);
  if (!r.proven) assert.ok(Math.abs(r.gap - (r.cost / r.lower - 1)) < 1e-12);
});

test('proofText: nothing without an entry or for other teams', () => {
  assert.equal(proofText(undefined, 'abcd0123', 100), null);
  assert.equal(proofText({ key: 'ffff0000', proven: true, cost: 100, lower: 100 }, 'abcd0123', 100), null);
});

test('proofText: proven shortest split', () => {
  const p = proofText({ key: 'abcd0123', proven: true, cost: 100, lower: 100 }, 'abcd0123', 100.0005);
  assert.equal(p.ok, true);
  assert.equal(p.text, '✓ kürzeste mögliche Einteilung');
});

test('proofText: not proven gives the upper limit from the lower bound', () => {
  const p = proofText({ key: 'abcd0123', proven: false, cost: 100, lower: 98 }, 'abcd0123', 100);
  assert.equal(p.ok, false);
  assert.equal(p.text, 'höchstens 2,0 % länger als die kürzeste mögliche');
  assert.match(p.title, /Wahrscheinlich/);
});

test('proofText: a shorter split was proven, so this one is not the shortest', () => {
  const p = proofText({ key: 'abcd0123', proven: true, improved: true, cost: 100, lower: 100 }, 'abcd0123', 103);
  assert.equal(p.ok, false);
  assert.equal(p.text, '3,0 % länger als die kürzeste mögliche');
  assert.doesNotMatch(p.title, /Wahrscheinlich/);
});

test('splitCount: number of ways to split into leagues of near equal size (log10)', () => {
  assert.ok(Math.abs(10 ** splitCount(4, 2) - 3) < 1e-9);   // {ab|cd}, {ac|bd}, {ad|bc}
  assert.ok(Math.abs(10 ** splitCount(5, 2) - 10) < 1e-9);  // choose the 3 of the larger league
  assert.ok(Math.abs(10 ** splitCount(6, 3) - 15) < 1e-9);
  assert.ok(splitCount(92, 4) > 50);
});

test('proofTable: seasons newest first, every k once, status per cell', () => {
  const proofs = {
    2025: { 3: { proven: true, gap: 0, cost: 10, lower: 10, nodes: 5, seconds: 50 } },
    2026: {
      4: { proven: true, gap: 0, cost: 20, lower: 20, nodes: 71, seconds: 408 },
      6: { proven: false, gap: 0.035, cost: 30, lower: 29, nodes: 78, seconds: 1843, limit: 10800 },
    },
  };
  const t = proofTable(proofs);
  assert.deepEqual(t.ks, [3, 4, 6]);
  assert.deepEqual(t.rows.map(r => r.year), [2026, 2025]);
  assert.equal(t.rows[0].cells[3], null);
  assert.equal(t.rows[0].cells[4].proven, true);
  assert.equal(t.rows[0].cells[4].km, 80);
  assert.equal(t.rows[0].cells[6].proven, false);
  assert.equal(t.rows[0].cells[6].gap, 0.035);
  assert.equal(t.rows[1].cells[3].seconds, 50);
  assert.equal(t.rows[0].cells[6].limit, 10800);
});
