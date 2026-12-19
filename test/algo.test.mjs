// Tests for the league split (js/algo.js). Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  haversine, capacities, partition, stats, compassNames, convexHull,
} from '../js/algo.js';

// Deterministic pseudo-random points in a box around Germany.
function points(n, seed = 1) {
  let s = seed;
  const rand = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  return Array.from({ length: n }, (_, i) => ({ name: `T${i}`, lat: 47.5 + 7 * rand(), lon: 6 + 9 * rand() }));
}

function cost(teams, assign) {
  let c = 0;
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) if (assign[i] === assign[j]) c += haversine(teams[i], teams[j]);
  }
  return c;
}

function sizes(assign, k) {
  const s = new Array(k).fill(0);
  for (const g of assign) s[g]++;
  return s;
}

test('haversine gives the great-circle distance Berlin to Hamburg', () => {
  const berlin = { lat: 52.5200, lon: 13.4050 };
  const hamburg = { lat: 53.5511, lon: 9.9937 };
  const d = haversine(berlin, hamburg);
  assert.ok(Math.abs(d - 255) < 3, `got ${d} km`);
  assert.equal(haversine(berlin, berlin), 0);
});

test('capacities split n into k sizes that differ by at most 1', () => {
  assert.deepEqual(capacities(91, 4), [23, 23, 23, 22]);
  assert.deepEqual(capacities(80, 4), [20, 20, 20, 20]);
  for (const [n, k] of [[10, 3], [93, 5], [7, 7]]) {
    const c = capacities(n, k);
    assert.equal(c.reduce((a, b) => a + b, 0), n);
    assert.ok(Math.max(...c) - Math.min(...c) <= 1);
  }
});

test('partition fills every league up to its capacity', () => {
  const teams = points(91);
  const { assign } = partition(teams, { k: 4, restarts: 5 });
  assert.equal(assign.length, 91);
  assert.deepEqual(sizes(assign, 4).sort(), capacities(91, 4).sort());
});

test('partition is deterministic for the same seed', () => {
  const teams = points(40, 7);
  const a = partition(teams, { k: 3, restarts: 10, seed: 42 }).assign;
  const b = partition(teams, { k: 3, restarts: 10, seed: 42 }).assign;
  assert.deepEqual([...a], [...b]);
});

test('partition finds the optimum of a small instance (checked by brute force)', () => {
  const teams = points(10, 3);
  // all splits into two leagues of 5: team 0 is always in league 0
  let best = Infinity;
  for (let mask = 0; mask < 1 << 10; mask++) {
    if ((mask & 1) || popcount(mask) !== 5) continue;
    const assign = teams.map((_, i) => (mask >> i) & 1);
    best = Math.min(best, cost(teams, assign));
  }
  const { assign } = partition(teams, { k: 2 });
  assert.ok(Math.abs(cost(teams, assign) - best) < 1e-6, `got ${cost(teams, assign)}, optimum ${best}`);
});

test('partition keeps far apart clusters together', () => {
  const centres = [[54, 9], [52.5, 13.4], [50.9, 7], [48.1, 11.6]];
  const teams = centres.flatMap(([lat, lon], c) =>
    Array.from({ length: 5 }, (_, i) => ({ name: `C${c}-${i}`, lat: lat + 0.05 * i, lon: lon + 0.03 * i })));
  const { assign } = partition(teams, { k: 4 });
  for (let c = 0; c < 4; c++) {
    const groups = new Set(teams.map((t, i) => (t.name.startsWith(`C${c}-`) ? assign[i] : null)).filter(g => g !== null));
    assert.equal(groups.size, 1, `cluster ${c} split over ${groups.size} leagues`);
  }
});

test('stats count travel there and back and the one-way trip per away game', () => {
  const teams = [{ lat: 50, lon: 8 }, { lat: 50, lon: 9 }];
  const d = haversine(teams[0], teams[1]);
  const s = stats(teams, [0, 0], 1);
  assert.ok(Math.abs(s.teamKm[0] - 2 * d) < 1e-9);
  assert.ok(Math.abs(s.avgTrip - d) < 1e-9);
  assert.equal(s.awayGames, 1);
  assert.ok(Math.abs(s.maxTrip - d) < 1e-9);
});

test('compassNames names four leagues Nord, Ost, Süd and West by position', () => {
  const g = (lat, lon) => ({ members: [0], centroid: { lat, lon } });
  const names = compassNames([g(51, 6), g(54, 10), g(48, 11), g(52, 14)]);
  assert.deepEqual(names, ['West', 'Nord', 'Süd', 'Ost']);
});

test('convexHull drops inner points', () => {
  const p = (lat, lon) => ({ lat, lon });
  const hull = convexHull([p(0, 0), p(0, 1), p(1, 1), p(1, 0), p(0.5, 0.5)]);
  assert.equal(hull.length, 4);
  assert.ok(!hull.some(h => h.lat === 0.5 && h.lon === 0.5));
});

function popcount(x) {
  let c = 0;
  for (; x; x &= x - 1) c++;
  return c;
}

// Real seasons where plain swapping with 60 starts stopped 0.4 to 1 % above the best split known.
// The best known costs come from long searches with many seeds (2026-12-17); teams in test/fixtures/.
const BEST_KNOWN = [
  { year: 2025, k: 4, cost: 141358.9480853439 },
  { year: 2022, k: 6, cost: 76195.46188229452 },
  { year: 2019, k: 5, cost: 92446.05473681793 },
];
for (const { year, k, cost: best } of BEST_KNOWN) {
  test(`partition finds the best known split for ${year} with k=${k}`, () => {
    const teams = JSON.parse(readFileSync(new URL(`fixtures/teams-${year}.json`, import.meta.url), 'utf8'));
    const got = cost(teams, partition(teams, { k }).assign);
    assert.ok(got <= best * (1 + 1e-9), `${got.toFixed(1)} km is ${((got / best - 1) * 100).toFixed(2)} % above ${best.toFixed(1)}`);
  });
}

test('the trace records every improvement the shaking found in the best run', () => {
  const teams = JSON.parse(readFileSync(new URL('fixtures/teams-2025.json', import.meta.url), 'utf8'));
  const res = partition(teams, { k: 4, trace: true });
  const run = res.trace.runs[res.trace.best];
  const costs = [run.costBeforeShake, ...run.shakeSteps.map(s => s.cost)];
  for (let i = 1; i < costs.length; i++) assert.ok(costs[i] < costs[i - 1], `step ${i} does not improve`);
  assert.ok(Math.abs(costs.at(-1) - run.cost) < 1e-6);
  assert.ok(Math.abs(run.cost - cost(teams, res.assign)) < 1e-6);
});
