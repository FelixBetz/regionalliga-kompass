// Splits teams into k leagues of equal size with minimal travel.
//
// Goal: minimise the sum of great-circle distances between all teams of the same
// league. That is exactly the travel of a season: every team visits every
// opponent once (there and back = 2 x distance).
//
// Method:
// 1. Start: k-means with a capacity limit (league sizes differ by at most 1).
// 2. Local search: swap two teams of different leagues as long as that
//    shortens the total distance.
// 3. Shake (iterated local search): swap a few teams with near neighbours from
//    other leagues, run the local search again and keep the result if it is not
//    worse. This escapes splits where no single swap helps any more.
// 4. Many runs with random start centres; the best one wins.

const R = 6371;
const RAD = Math.PI / 180;

export function haversine(a, b) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function distanceMatrix(teams) {
  const n = teams.length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      D[i * n + j] = D[j * n + i] = haversine(teams[i], teams[j]);
    }
  }
  return D;
}

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function capacities(n, k) {
  const base = Math.floor(n / k);
  return Array.from({ length: k }, (_, g) => base + (g < n % k ? 1 : 0));
}

// k-means++ start centres, then a few rounds of k-means with capacities.
// tr (optional) records the intermediate steps for the explainer video.
function initBalanced(teams, D, k, caps, rand, tr = null) {
  const n = teams.length;
  const centers = [];
  const first = Math.floor(rand() * n);
  centers.push({ lat: teams[first].lat, lon: teams[first].lon });
  if (tr) tr.picks = [first];
  const minD = new Float64Array(n).fill(Infinity);
  while (centers.length < k) {
    const c = centers[centers.length - 1];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      minD[i] = Math.min(minD[i], haversine(teams[i], c));
      sum += minD[i] ** 2;
    }
    let r = rand() * sum, pick = n - 1;
    for (let i = 0; i < n; i++) { r -= minD[i] ** 2; if (r <= 0) { pick = i; break; } }
    centers.push({ lat: teams[pick].lat, lon: teams[pick].lon });
    if (tr) tr.picks.push(pick);
  }

  let assign = new Int32Array(n);
  if (tr) tr.iters = [];
  for (let iter = 0; iter < 8; iter++) {
    const pairs = [];
    for (let i = 0; i < n; i++) for (let g = 0; g < k; g++) pairs.push([haversine(teams[i], centers[g]), i, g]);
    pairs.sort((a, b) => a[0] - b[0]);
    assign = new Int32Array(n).fill(-1);
    const fill = new Array(k).fill(0);
    const order = [];
    for (const [, i, g] of pairs) {
      if (assign[i] === -1 && fill[g] < caps[g]) { assign[i] = g; fill[g]++; order.push(i); }
    }
    if (tr) tr.iters.push({ centers: centers.map(c => ({ ...c })), assign: Int32Array.from(assign), order });
    for (let g = 0; g < k; g++) {
      let lat = 0, lon = 0, c = 0;
      for (let i = 0; i < n; i++) if (assign[i] === g) { lat += teams[i].lat; lon += teams[i].lon; c++; }
      if (c) centers[g] = { lat: lat / c, lon: lon / c };
    }
  }
  return assign;
}

// Pairwise swaps until no swap improves any more.
function localSearch(W, assign, n, k, tr = null) {
  if (tr) { tr.startAssign = Int32Array.from(assign); tr.swaps = []; }
  // S[i*k+g] = sum of the weights from team i to all teams in league g
  const S = new Float64Array(n * k);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) S[i * k + assign[j]] += W[i * n + j];

  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = assign[i], b = assign[j];
        if (a === b) continue;
        const wij = W[i * n + j];
        const delta = (S[i * k + b] - wij) - S[i * k + a] + (S[j * k + a] - wij) - S[j * k + b];
        if (delta < -1e-9) {
          for (let m = 0; m < n; m++) {
            const dmi = W[m * n + i], dmj = W[m * n + j];
            S[m * k + a] += dmj - dmi;
            S[m * k + b] += dmi - dmj;
          }
          assign[i] = b; assign[j] = a;
          if (tr) tr.swaps.push([i, j]);
          improved = true;
        }
      }
    }
  }
}

function weightedCost(W, assign, n) {
  let c = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (assign[i] === assign[j]) c += W[i * n + j];
  return c;
}

// For every team the other teams, nearest first.
function neighbours(D, n) {
  return Array.from({ length: n }, (_, i) => {
    const others = [];
    for (let j = 0; j < n; j++) if (j !== i) others.push(j);
    return others.sort((a, b) => D[i * n + a] - D[i * n + b]);
  });
}

// Shakes the split `shakes` times: each time `kick` teams swap with one of their `near` nearest
// teams from another league, then the local search runs again. A result that is not worse
// replaces the current split (equal ones too, so the search can drift across plateaus).
function shake(D, nb, assign, n, k, rand, { shakes, kick, near }, tr = null) {
  let cur = assign, curCost = weightedCost(D, cur, n);
  if (tr) { tr.costBeforeShake = curCost; tr.shakeSteps = []; }
  for (let s = 0; s < shakes; s++) {
    const a = Int32Array.from(cur);
    for (let m = 0; m < kick; m++) {
      const i = Math.floor(rand() * n);
      const cand = [];
      for (const j of nb[i]) { if (a[j] !== a[i]) cand.push(j); if (cand.length === near) break; }
      if (!cand.length) continue;
      const j = cand[Math.floor(rand() * cand.length)];
      const g = a[i]; a[i] = a[j]; a[j] = g;
    }
    localSearch(D, a, n, k);
    const c = weightedCost(D, a, n);
    if (c <= curCost + 1e-6) {
      if (tr && c < curCost - 1e-6) tr.shakeSteps.push({ assign: Int32Array.from(a), cost: c });
      cur = a; curCost = c;
    }
  }
  return { assign: cur, cost: curCost };
}

/**
 * @param teams  [{lat, lon, ...}]
 * @param opts   { k, restarts, shakes, kick, near, seed, trace }
 * @returns      { assign: Int32Array, k, trace? }
 *               trace (only with trace: true): intermediate steps of every run, for the explainer video
 *
 * The defaults find the best split known for every season since 2017/18 with 3 to 6 leagues
 * (measured 2026-12-17) in about a second.
 */
export function partition(teams, { k = 4, restarts = 60, shakes = 15, kick = 3, near = 8, seed = 42, trace = false } = {}) {
  const n = teams.length;
  if (n < k) return { assign: Int32Array.from(teams, (_, i) => i), k };
  const D = distanceMatrix(teams);
  const caps = capacities(n, k);
  const nb = neighbours(D, n);
  const rand = mulberry32(seed);
  let best = null, bestCost = Infinity, bestRun = 0;
  const runs = [];
  for (let r = 0; r < restarts; r++) {
    const tr = trace ? {} : null;
    const start = initBalanced(teams, D, k, caps, rand, tr);
    localSearch(D, start, n, k, tr);
    const { assign, cost } = shake(D, nb, start, n, k, rand, { shakes, kick, near }, tr);
    if (tr) { tr.cost = cost; runs.push(tr); }
    if (cost < bestCost - 1e-6) { bestCost = cost; best = assign; bestRun = r; }
  }
  return { assign: best, k, ...(trace ? { trace: { runs, best: bestRun, D, caps } } : {}) };
}

/** Figures per league and in total. groupOf: league index per team. */
export function stats(teams, groupOf, k) {
  const n = teams.length;
  const D = distanceMatrix(teams);
  const teamKm = new Float64Array(n);
  const groups = Array.from({ length: k }, () => ({ members: [], totalKm: 0, maxTrip: 0, maxTripPair: null }));
  for (let i = 0; i < n; i++) groups[groupOf[i]].members.push(i);
  for (const g of groups) {
    for (const i of g.members) {
      for (const j of g.members) {
        if (i === j) continue;
        teamKm[i] += 2 * D[i * n + j];
        if (i < j && D[i * n + j] > g.maxTrip) { g.maxTrip = D[i * n + j]; g.maxTripPair = [i, j]; }
      }
    }
    g.totalKm = g.members.reduce((s, i) => s + teamKm[i], 0);
    g.avgKm = g.members.length ? g.totalKm / g.members.length : 0;
    g.maxTeamKm = Math.max(0, ...g.members.map(i => teamKm[i]));
    g.centroid = g.members.length ? {
      lat: g.members.reduce((s, i) => s + teams[i].lat, 0) / g.members.length,
      lon: g.members.reduce((s, i) => s + teams[i].lon, 0) / g.members.length,
    } : null;
  }
  const total = groups.reduce((s, g) => s + g.totalKm, 0);
  const awayGames = groups.reduce((s, g) => s + g.members.length * (g.members.length - 1), 0);
  return {
    groups, teamKm,
    avgKm: n ? total / n : 0,
    avgTrip: awayGames ? total / (2 * awayGames) : 0, // one way per away game
    awayGames: n ? awayGames / n : 0,
    maxTeamKm: Math.max(0, ...teamKm),
    maxTrip: Math.max(0, ...groups.map(g => g.maxTrip)),
    totalKm: total,
  };
}

// Names leagues by the position of their centroid relative to the overall centroid.
// With k = 4 the names are unique: Nord/Ost/Süd/West (best match over all permutations).
export function compassNames(groups) {
  const all = groups.filter(g => g.centroid);
  const c = {
    lat: all.reduce((s, g) => s + g.centroid.lat * g.members.length, 0) / all.reduce((s, g) => s + g.members.length, 0),
    lon: all.reduce((s, g) => s + g.centroid.lon * g.members.length, 0) / all.reduce((s, g) => s + g.members.length, 0),
  };
  const vec = groups.map(g => {
    if (!g.centroid) return [0, 0];
    const x = (g.centroid.lon - c.lon) * Math.cos(c.lat * RAD);
    const y = g.centroid.lat - c.lat;
    const len = Math.hypot(x, y) || 1;
    return [x / len, y / len];
  });

  if (groups.length === 4) {
    const dirs = [['Nord', [0, 1]], ['Ost', [1, 0]], ['Süd', [0, -1]], ['West', [-1, 0]]];
    let best = null, bestScore = -Infinity;
    for (const p of permutations([0, 1, 2, 3])) {
      const score = p.reduce((s, d, g) => s + vec[g][0] * dirs[d][1][0] + vec[g][1] * dirs[d][1][1], 0);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best.map(d => dirs[d][0]);
  }

  const winds = ['Ost', 'Nordost', 'Nord', 'Nordwest', 'West', 'Südwest', 'Süd', 'Südost'];
  const names = vec.map(([x, y]) => {
    const ang = Math.atan2(y, x);
    return winds[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
  });
  const count = {};
  return names.map(nm => {
    const dup = names.filter(x => x === nm).length > 1;
    count[nm] = (count[nm] || 0) + 1;
    return dup ? `${nm} ${count[nm]}` : nm;
  });
}

function* permutations(arr) {
  if (arr.length <= 1) { yield arr; return; }
  for (let i = 0; i < arr.length; i++) {
    for (const p of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) yield [arr[i], ...p];
  }
}

// Convex hull (Andrew's monotone chain) for the league areas on the map.
export function convexHull(points) {
  const pts = [...points].sort((a, b) => a.lon - b.lon || a.lat - b.lat);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a.lon - o.lon) * (b.lat - o.lat) - (a.lat - o.lat) * (b.lon - o.lon);
  const lower = [], upper = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop(); lower.push(p); }
  for (const p of pts.slice().reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop(); upper.push(p); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
