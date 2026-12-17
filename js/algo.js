// Einteilung von Teams in k gleich große Staffeln mit minimalen Reisewegen.
//
// Ziel: Summe der Luftlinien-Entfernungen zwischen allen Teams derselben Staffel
// minimieren. Das entspricht genau den Reisekilometern einer Saison: Jedes Team
// fährt einmal zu jedem Gegner (Hin- und Rückweg = 2 × Entfernung).
//
// Verfahren:
// 1. Start: k-means mit Kapazitätsgrenze (Staffelgrößen unterscheiden sich max. um 1).
// 2. Lokale Suche: Zwei Teams aus verschiedenen Staffeln tauschen, solange
//    das die Gesamtstrecke verringert.
// 3. Viele Durchläufe mit zufälligen Startzentren, der beste gewinnt.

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

// k-means++-Startzentren, danach einige Runden k-means mit Kapazitäten.
// tr (optional) zeichnet Zwischenschritte für das Erklärvideo auf.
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

// Paarweiser Tausch bis kein Tausch mehr verbessert.
function localSearch(W, assign, n, k, tr = null) {
  if (tr) { tr.startAssign = Int32Array.from(assign); tr.swaps = []; }
  // S[i*k+g] = Summe der Gewichte von Team i zu allen Teams in Staffel g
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

/**
 * @param teams  [{lat, lon, ...}]
 * @param opts   { k, restarts, seed, trace }
 * @returns      { assign: Int32Array, k, trace? }
 *               trace (nur mit trace: true): Zwischenschritte jedes Durchlaufs für das Erklärvideo
 */
export function partition(teams, { k = 4, restarts = 60, seed = 42, trace = false } = {}) {
  const n = teams.length;
  if (n < k) return { assign: Int32Array.from(teams, (_, i) => i), k };
  const D = distanceMatrix(teams);
  const caps = capacities(n, k);
  const rand = mulberry32(seed);
  let best = null, bestCost = Infinity, bestRun = 0;
  const runs = [];
  for (let r = 0; r < restarts; r++) {
    const tr = trace ? {} : null;
    const assign = initBalanced(teams, D, k, caps, rand, tr);
    localSearch(D, assign, n, k, tr);
    const cost = weightedCost(D, assign, n);
    if (tr) { tr.cost = cost; runs.push(tr); }
    if (cost < bestCost - 1e-6) { bestCost = cost; best = assign; bestRun = r; }
  }
  return { assign: best, k, ...(trace ? { trace: { runs, best: bestRun, D, caps } } : {}) };
}

/** Kennzahlen pro Staffel und gesamt. groupOf: Array mit Staffel-Index je Team. */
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
    avgTrip: awayGames ? total / (2 * awayGames) : 0, // einfache Strecke pro Auswärtsspiel
    awayGames: n ? awayGames / n : 0,
    maxTeamKm: Math.max(0, ...teamKm),
    maxTrip: Math.max(0, ...groups.map(g => g.maxTrip)),
    totalKm: total,
  };
}

// Benennt Staffeln nach der Lage ihres Schwerpunkts relativ zum Gesamtschwerpunkt.
// Bei k = 4 eindeutig Nord/Ost/Süd/West (beste Zuordnung über alle Permutationen).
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

// Konvexe Hülle (Andrew's monotone chain) für die Flächen auf der Karte.
export function convexHull(points) {
  const pts = [...points].sort((a, b) => a.lon - b.lon || a.lat - b.lat);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a.lon - o.lon) * (b.lat - o.lat) - (a.lat - o.lat) * (b.lon - o.lon);
  const lower = [], upper = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop(); lower.push(p); }
  for (const p of pts.slice().reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop(); upper.push(p); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
