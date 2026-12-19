// Writes data/proofs.json: for each season and number of leagues, whether the page's split is proven to be
// the shortest, or how far it can be above the shortest at most (js/bound.js, ADR 0006).
// Run in the project folder:
//   node tools/prove-splits.mjs [--years 2025,2026] [--k 3,4,5,6] [--limit 1800]
// --limit is the time per case in seconds. Cases already proven, or computed with at least this limit for the
// same teams, are skipped, so the script can be stopped and started again. The file is written after each case.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { partition } from '../js/algo.js';
import { proveSplit, splitCost, splitKey } from '../js/bound.js';
import { seasonLabel } from '../js/data.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const dir = new URL('../data/', import.meta.url);
const { seasons } = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
const years = arg('years', '') ? arg('years').split(',').map(Number) : [...seasons].reverse();
const ks = arg('k', '3,4,5,6').split(',').map(Number);
const limit = Number(arg('limit', '1800'));

const file = new URL('proofs.json', dir);
const proofs = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const save = () => {
  // stable order: years and k ascending
  const sorted = Object.fromEntries(Object.keys(proofs).sort().map(y =>
    [y, Object.fromEntries(Object.keys(proofs[y]).sort((a, b) => a - b).map(k => [k, proofs[y][k]]))]));
  writeFileSync(file, JSON.stringify(sorted, null, 1) + '\n');
};

for (const year of years) {
  const data = JSON.parse(readFileSync(new URL(`season-${year}.json`, dir), 'utf8'));
  // The same teams the page splits when nobody moved or excluded a team
  const pool = data.teams.filter(t => Number.isFinite(t.lat));
  for (const k of ks) {
    const key = splitKey(pool, k);
    const old = proofs[year]?.[k];
    if (old && old.key === key && (old.proven || old.limit >= limit)) {
      console.log(`prove ${seasonLabel(year)} k=${k} skipped (${old.proven ? 'proven' : `gap ${(100 * old.gap).toFixed(2)} %`})`);
      continue;
    }
    const { assign } = partition(pool, { k });
    let last = 0;
    const r = proveSplit(pool, assign, k, {
      timeLimit: limit,
      onProgress: p => {
        const t = Date.now();
        if (t - last < 60000) return;
        last = t;
        console.log(`prove ${seasonLabel(year)} k=${k} nodes ${p.nodes} open ${p.open} gap ${(100 * (p.cost / p.lower - 1)).toFixed(3)} %`);
      },
    });
    if (r.improved) {
      console.log(`prove ${seasonLabel(year)} k=${k} found a split ${(splitCost(pool, assign) - r.cost).toFixed(1)} km shorter than the page's`);
    }
    proofs[year] = proofs[year] || {};
    proofs[year][k] = {
      key, teams: pool.length, cost: +r.cost.toFixed(3), lower: +r.lower.toFixed(3), gap: +r.gap.toFixed(6),
      proven: r.proven, improved: r.improved, nodes: r.nodes, seconds: Math.round(r.seconds), limit,
    };
    save();
    console.log(`prove ${seasonLabel(year)} k=${k} ${r.proven ? 'proven optimal' : `gap ${(100 * r.gap).toFixed(3)} %`} (${r.nodes} nodes, ${Math.round(r.seconds)} s)`);
  }
}
