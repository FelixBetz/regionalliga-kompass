// Proof of optimality for a league split: a lower bound from a semidefinite relaxation, tightened by
// triangle inequalities and branch and bound (ADR 0006).
//
// Variables: X_ij = 1 if teams i and j share a league. Cost = sum over pairs in the same league of the
// distance = <C, X> with C = D / 2.
//
// Relaxation: league sizes differ by at most one; missing places are filled with dummy teams at distance 0
// to everyone (and far from each other), so every league has m members. Then X = (m/n) J + W with W positive
// semidefinite, W e = 0, trace W = n - m, diag X = 1 and 0 <= X <= 1. Triangle inequalities
// X_ij + X_jl - X_il <= 1 are added where the relaxed solution violates them.
//
// ADMM moves towards the optimum of the relaxation. Whatever the iterate, the multipliers Z (and u >= 0 for
// the triangles) give the valid bound
//   LB = min over the box of <C + T(u) + Z, Y> - sum(u) - (m/n) e'Ze - (n - m) lambda_max(P Z P),
// so a bound never depends on convergence.
//
// Branching: the team farthest from all assigned teams opens a new league or joins a started one (until k
// leagues are started), afterwards the team whose relaxed solution is least sure about its league is
// assigned to each league in turn. Leagues are labelled in the order they are started, so every split is
// seen once. A branch ends when its bound reaches the cost of the best split known (less TOL); a branch with
// every team assigned is a split of its own and replaces the best one if shorter.

import { distanceMatrix, haversine } from './algo.js';

const BETA = 0.5;       // ADMM penalty (costs are scaled to at most 0.5)
const GAMMA = 1.618;    // ADMM step for Z
const RHO = 0.01;       // step for the triangle multipliers
const PER_ROUND = 500;  // triangles added per separation round
const MIN_ITS = 300;    // ADMM iterations per branch before it may stop for lack of progress
const MAX_ITS = 3000;
const TOL = 0.001;      // km: "proven" means no split is shorter by more than one metre

// Symmetric eigendecomposition: Householder tridiagonalisation and implicit QL, ported from tred2/tql2 of
// JAMA (EigenvalueDecomposition, public domain), https://math.nist.gov/javanumerics/jama/
// A: Float64Array n*n, row-major, symmetric. Returns { values (ascending), vectors (column c = vector c) }.
export function eigSym(A, n) {
  const V = Float64Array.from(A);
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  for (let j = 0; j < n; j++) d[j] = V[(n - 1) * n + j];

  // Householder reduction to tridiagonal form
  for (let i = n - 1; i > 0; i--) {
    let scale = 0, h = 0;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) {
        d[j] = V[(i - 1) * n + j];
        V[i * n + j] = 0;
        V[j * n + i] = 0;
      }
    } else {
      for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
      let f = d[i - 1];
      let g = Math.sqrt(h);
      if (f > 0) g = -g;
      e[i] = scale * g;
      h -= f * g;
      d[i - 1] = f - g;
      for (let j = 0; j < i; j++) e[j] = 0;
      for (let j = 0; j < i; j++) {
        f = d[j];
        V[j * n + i] = f;
        g = e[j] + V[j * n + j] * f;
        for (let k = j + 1; k <= i - 1; k++) {
          g += V[k * n + j] * d[k];
          e[k] += V[k * n + j] * f;
        }
        e[j] = g;
      }
      f = 0;
      for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
      const hh = f / (h + h);
      for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) {
        f = d[j];
        g = e[j];
        for (let k = j; k <= i - 1; k++) V[k * n + j] -= f * e[k] + g * d[k];
        d[j] = V[(i - 1) * n + j];
        V[i * n + j] = 0;
      }
    }
    d[i] = h;
  }
  for (let i = 0; i < n - 1; i++) {
    V[(n - 1) * n + i] = V[i * n + i];
    V[i * n + i] = 1;
    const h = d[i + 1];
    if (h !== 0) {
      for (let k = 0; k <= i; k++) d[k] = V[k * n + i + 1] / h;
      for (let j = 0; j <= i; j++) {
        let g = 0;
        for (let k = 0; k <= i; k++) g += V[k * n + i + 1] * V[k * n + j];
        for (let k = 0; k <= i; k++) V[k * n + j] -= g * d[k];
      }
    }
    for (let k = 0; k <= i; k++) V[k * n + i + 1] = 0;
  }
  for (let j = 0; j < n; j++) { d[j] = V[(n - 1) * n + j]; V[(n - 1) * n + j] = 0; }
  V[(n - 1) * n + n - 1] = 1;
  e[0] = 0;

  // Implicit QL iterations on the tridiagonal matrix
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  let f = 0, tst1 = 0;
  const eps = 2 ** -52;
  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n) { if (Math.abs(e[m]) <= eps * tst1) break; m++; }
    if (m > l) {
      do {
        let g = d[l];
        let p = (d[l + 1] - g) / (2 * e[l]);
        let r = Math.hypot(p, 1);
        if (p < 0) r = -r;
        d[l] = e[l] / (p + r);
        d[l + 1] = e[l] * (p + r);
        const dl1 = d[l + 1];
        let h = g - d[l];
        for (let i = l + 2; i < n; i++) d[i] -= h;
        f += h;
        p = d[m];
        let c = 1, c2 = 1, c3 = 1, s = 0, s2 = 0;
        const el1 = e[l + 1];
        for (let i = m - 1; i >= l; i--) {
          c3 = c2; c2 = c; s2 = s;
          g = c * e[i];
          h = c * p;
          r = Math.hypot(p, e[i]);
          e[i + 1] = s * r;
          s = e[i] / r;
          c = p / r;
          p = c * d[i] - s * g;
          d[i + 1] = h + s * (c * g + s * d[i]);
          for (let k = 0; k < n; k++) {
            h = V[k * n + i + 1];
            V[k * n + i + 1] = s * V[k * n + i] + c * h;
            V[k * n + i] = c * V[k * n + i] - s * h;
          }
        }
        p = -s * s2 * c3 * el1 * e[l] / dl1;
        e[l] = s * p;
        d[l] = c * p;
      } while (Math.abs(e[l]) > eps * tst1);
    }
    d[l] += f;
    e[l] = 0;
  }

  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => d[a] - d[b]);
  const values = new Float64Array(n), vectors = new Float64Array(n * n);
  idx.forEach((src, dst) => {
    values[dst] = d[src];
    for (let k = 0; k < n; k++) vectors[k * n + dst] = V[k * n + src];
  });
  return { values, vectors };
}

// Sum of the distances between teams of the same league (km).
export function splitCost(teams, assign) {
  let c = 0;
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      if (assign[i] === assign[j]) c += haversine(teams[i], teams[j]);
    }
  }
  return c;
}

// Short fingerprint of the teams to split (names and positions) and k: 8 hex digits (FNV-1a).
export function splitKey(teams, k) {
  const s = `${k}|${teams.map(t => `${t.name}@${t.lat.toFixed(5)},${t.lon.toFixed(5)}`).join(';')}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

// log10 of the number of different splits of n teams into k leagues whose sizes differ by at most one:
// n! / (product of the league sizes! * r! * (k - r)!), with r leagues one larger than the others.
export function splitCount(n, k) {
  const lf = x => { let s = 0; for (let i = 2; i <= x; i++) s += Math.log10(i); return s; };
  const m = Math.floor(n / k), r = n % k;
  return lf(n) - r * lf(m + 1) - (k - r) * lf(m) - lf(r) - lf(k - r);
}

// data/proofs.json as a table: seasons newest first, one column per number of leagues computed.
// A cell is null where nothing was computed; km is the travel of the whole season (4 x cost: both teams
// of a pair travel to each other and back).
export function proofTable(proofs) {
  const years = Object.keys(proofs).map(Number).sort((a, b) => b - a);
  const ks = [...new Set(years.flatMap(y => Object.keys(proofs[y]).map(Number)))].sort((a, b) => a - b);
  const rows = years.map(year => ({
    year,
    cells: Object.fromEntries(ks.map(k => {
      const e = proofs[year][k];
      return [k, e ? { proven: e.proven, gap: e.gap, km: 4 * e.cost, nodes: e.nodes, seconds: e.seconds, limit: e.limit } : null];
    })),
  }));
  return { ks, rows };
}

// What the page says about a split, from its entry in data/proofs.json: { text, title, ok } or null.
// `key` is splitKey of the teams shown, `cost` their split's km. An entry for other teams says nothing.
export function proofText(entry, key, cost) {
  if (!entry || entry.key !== key) return null;
  const pct = x => (100 * x).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (entry.proven && cost <= entry.cost + TOL) {
    return {
      ok: true, text: '✓ kürzeste mögliche Einteilung',
      title: 'Mathematisch bewiesen: Keine andere Einteilung dieser Teams hat kürzere Wege.',
    };
  }
  if (entry.proven) {
    return {
      ok: false, text: `${pct(cost / entry.cost - 1)} % länger als die kürzeste mögliche`,
      title: 'Bewiesen: Es gibt eine Einteilung dieser Teams mit kürzeren Wegen, die der Algorithmus nicht gefunden hat.',
    };
  }
  return {
    ok: false, text: `höchstens ${pct(cost / entry.lower - 1)} % länger als die kürzeste mögliche`,
    title: 'Bewiesen ist nur diese Grenze. Wahrscheinlich ist die Einteilung schon die kürzeste; der Beweis dafür war in der Rechenzeit nicht zu schaffen.',
  };
}

// Proves that `assign` (or a shorter split found on the way) is the shortest split of `teams` into k
// leagues, or gives how far it can be above the shortest at most.
// Returns { proven, improved, cost, lower, gap, assign, nodes, seconds }:
//   cost   km of the best split known (assign), lower km no split can undercut,
//   gap    cost / lower - 1 (0 when proven), improved true if a shorter split than the given one was found.
export function proveSplit(teams, assign, k, { timeLimit = 60, maxNodes = Infinity, onProgress } = {}) {
  const t0 = performance.now();
  const n0 = teams.length;
  let bestAssign = Array.from(assign);
  let ub = splitCost(teams, bestAssign);
  let improved = false;
  const done = (proven, lower, nodes) => ({
    proven, improved, cost: ub, lower: proven ? ub : Math.min(ub, Math.max(0, lower)),
    gap: proven ? 0 : ub / Math.max(1e-9, lower) - 1, assign: bestAssign, nodes,
    seconds: (performance.now() - t0) / 1000,
  });
  if (k <= 1 || n0 <= k) return done(true, ub, 0);

  const D0 = distanceMatrix(teams);
  const mHigh = Math.ceil(n0 / k), rest = n0 % k;
  const m = mHigh, n = m * k, nn = n * n, mn = m / n;
  let maxD = 0;
  for (const v of D0) maxD = Math.max(maxD, v);
  if (maxD === 0) return done(true, ub, 0);
  const C = new Float64Array(nn);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (i < n0 && j < n0) C[i * n + j] = D0[i * n0 + j] / maxD / 2;
      else if (i >= n0 && j >= n0) C[i * n + j] = 0.5;
    }
  }
  let target = (ub - TOL) / maxD; // scaled bound at which a branch ends

  const center = A => { // P A P with P = I - J/n
    const r = new Float64Array(n);
    let t = 0;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += A[i * n + j];
      r[i] = s / n; t += s;
    }
    t /= nn;
    const B = new Float64Array(nn);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) B[i * n + j] = A[i * n + j] - r[i] - r[j] + t;
    return B;
  };

  // League labels -> fixed entries of X (-1 free), or null if the sizes cannot work out.
  const fixed = labels => {
    const count = new Array(k).fill(0);
    for (let i = 0; i < n0; i++) if (labels[i] >= 0) count[labels[i]]++;
    if (count.some(c => c > mHigh)) return null;
    if (rest > 0 && count.filter(c => c === mHigh).length > rest) return null;
    const F = new Int8Array(nn).fill(-1);
    for (let i = 0; i < n0; i++) {
      if (labels[i] < 0) continue;
      for (let j = 0; j < n0; j++) if (labels[j] >= 0) F[i * n + j] = labels[i] === labels[j] ? 1 : 0;
    }
    return F;
  };

  // ADMM on one branch, warm-started from the parent's state with the best bound.
  const solve = (F, warm) => {
    const Y = Float64Array.from(warm.Y), Z = Float64Array.from(warm.Z);
    const tri = warm.tri.slice(), u = warm.u.slice();
    const known = new Set(warm.known);
    const key = (i, j, l) => (j * n + i) * n + l;
    let Cp;
    const costWithCuts = () => {
      Cp = Float64Array.from(C);
      for (let t = 0; t < u.length; t++) {
        const w = u[t] / 2;
        if (w === 0) continue;
        const i = tri[3 * t], j = tri[3 * t + 1], l = tri[3 * t + 2];
        Cp[i * n + j] += w; Cp[j * n + i] += w;
        Cp[j * n + l] += w; Cp[l * n + j] += w;
        Cp[i * n + l] -= w; Cp[l * n + i] -= w;
      }
    };
    const bound = () => {
      let lb = 0, sumZ = 0, sumU = 0;
      for (const x of u) sumU += x;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const q = i * n + j, z = Z[q];
          sumZ += z;
          if (i === j) lb += z;
          else if (F[q] >= 0) lb += F[q] * (Cp[q] + z);
          else lb += Math.min(0, Cp[q] + z);
        }
      }
      return lb - sumU - mn * sumZ - (n - m) * eigSym(center(Z), n).values[n - 1];
    };
    const separate = () => {
      const found = [];
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          if (i === j) continue;
          const yij = Y[i * n + j];
          if (yij < 0.3) continue;
          for (let l = i + 1; l < n; l++) {
            if (l === j) continue;
            const v = yij + Y[j * n + l] - Y[i * n + l] - 1;
            if (v > 1e-3 && !known.has(key(i, j, l))) found.push([v, i, j, l]);
          }
        }
      }
      found.sort((a, b) => b[0] - a[0]);
      for (const [, i, j, l] of found.slice(0, PER_ROUND)) { tri.push(i, j, l); u.push(0); known.add(key(i, j, l)); }
    };

    for (let q = 0; q < nn; q++) if (F[q] >= 0) Y[q] = F[q];
    costWithCuts();
    let best = -Infinity, snap = null, it;
    const hist = [];
    for (it = 1; it <= MAX_ITS; it++) {
      // W: projection of P (Y + Z / beta) P onto the positive semidefinite matrices
      const A = new Float64Array(nn);
      for (let q = 0; q < nn; q++) A[q] = Y[q] + Z[q] / BETA;
      const { values, vectors } = eigSym(center(A), n);
      const W = new Float64Array(nn);
      for (let c = 0; c < n; c++) {
        const l = values[c];
        if (l <= 0) continue;
        for (let i = 0; i < n; i++) {
          const vi = l * vectors[i * n + c];
          if (vi === 0) continue;
          for (let j = 0; j < n; j++) W[i * n + j] += vi * vectors[j * n + c];
        }
      }
      // Y: into the box, fixed entries stay; Z: multiplier step
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const q = i * n + j;
          const y = i === j ? 1 : F[q] >= 0 ? F[q] : Math.min(1, Math.max(0, W[q] + mn - (Cp[q] + Z[q]) / BETA));
          Y[q] = y;
          Z[q] += GAMMA * BETA * (y - W[q] - mn);
        }
      }
      for (let t = 0; t < u.length; t++) {
        const i = tri[3 * t], j = tri[3 * t + 1], l = tri[3 * t + 2];
        u[t] = Math.max(0, u[t] + RHO * (Y[i * n + j] + Y[j * n + l] - Y[i * n + l] - 1));
      }
      if (it % 50 === 0) separate();
      costWithCuts();
      if (it % 25 === 0) {
        const now = bound();
        if (now > best) { best = now; snap = { Y: Y.slice(), Z: Z.slice(), tri: tri.slice(), u: u.slice() }; }
        if (best >= target) break;
        hist.push(best);
        // no progress: less than 0.002 % gained over the last 500 iterations
        if (it >= MIN_ITS && hist.length > 20 && best - hist[hist.length - 21] < 2e-5 * target) break;
      }
    }
    // Children inherit only the triangles that carry weight; the others may be found again if needed.
    const keep = [];
    for (let t = 0; t < snap.u.length; t++) if (snap.u[t] > 0) keep.push(t);
    const kTri = keep.flatMap(t => snap.tri.slice(3 * t, 3 * t + 3));
    return {
      lb: best, its: it,
      state: {
        Y: snap.Y, Z: snap.Z, tri: kTri, u: keep.map(t => snap.u[t]),
        known: keep.map(t => key(snap.tri[3 * t], snap.tri[3 * t + 1], snap.tri[3 * t + 2])),
      },
    };
  };

  // Next team to assign: an anchor while fewer than k leagues are started, then the least certain team.
  const nextTeam = (labels, Y, opened) => {
    let best = -1, bestScore = -Infinity;
    for (let t = 0; t < n0; t++) {
      if (labels[t] >= 0) continue;
      let score;
      if (opened < k) {
        score = Infinity;
        for (let s = 0; s < n0; s++) if (labels[s] >= 0) score = Math.min(score, D0[t * n0 + s]);
        if (score === Infinity) { score = 0; for (let s = 0; s < n0; s++) score += D0[t * n0 + s]; }
      } else {
        const aff = new Array(k).fill(0), cnt = new Array(k).fill(0);
        for (let s = 0; s < n0; s++) if (labels[s] >= 0) { aff[labels[s]] += Y[t * n + s]; cnt[labels[s]]++; }
        score = aff.map((x, g) => (cnt[g] ? x / cnt[g] : 0)).sort((p, q) => q - p)[1];
      }
      if (score > bestScore) { bestScore = score; best = t; }
    }
    return best;
  };

  const Y0 = new Float64Array(nn);
  for (let i = 0; i < n; i++) Y0[i * n + i] = 1;
  const open = [{
    labels: new Int16Array(n0).fill(-1), opened: 0, parentLb: -Infinity,
    warm: { Y: Y0, Z: new Float64Array(nn), tri: [], u: [], known: [] },
  }];
  let nodes = 0;
  const openLower = () => open.reduce((a, s) => Math.min(a, s.parentLb), Infinity) * maxD;

  while (open.length) {
    if (nodes >= maxNodes || (performance.now() - t0) / 1000 > timeLimit) {
      // branches already above a shorter split found on the way are done, not open
      const rest = open.filter(s => s.parentLb < target);
      open.length = 0;
      open.push(...rest);
      return open.length ? done(false, openLower(), nodes) : done(true, ub, nodes);
    }
    // best first: the branch with the smallest inherited bound
    let bi = 0;
    for (let q = 1; q < open.length; q++) if (open[q].parentLb < open[bi].parentLb) bi = q;
    const node = open.splice(bi, 1)[0];
    if (node.parentLb >= target) continue;
    const F = fixed(node.labels);
    if (!F) continue;
    if (node.labels.every(x => x >= 0)) { // a complete split
      const c = splitCost(teams, node.labels);
      if (c < ub - TOL) {
        ub = c; bestAssign = Array.from(node.labels); improved = true;
        target = (ub - TOL) / maxD;
      }
      continue;
    }
    nodes++;
    const { lb, state } = solve(F, node.warm);
    const plb = Math.max(lb, node.parentLb);
    if (onProgress) onProgress({ nodes, open: open.length, lower: Math.min(plb * maxD, openLower()), cost: ub });
    if (lb >= target) continue;
    const t = nextTeam(node.labels, state.Y, node.opened);
    const options = node.opened < k ? node.opened + 1 : k;
    for (let g = 0; g < options; g++) {
      const labels = Int16Array.from(node.labels);
      labels[t] = g;
      open.push({ labels, opened: Math.max(node.opened, g + 1), parentLb: plb, warm: state });
    }
  }
  return done(true, ub, nodes);
}
