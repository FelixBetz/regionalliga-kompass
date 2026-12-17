// Writes data/season-YYYY.json for all seasons so that time travel can play at once.
// Run in the project folder:  node tools/build-snapshots.mjs [fromYear] [toYear]
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { loadSeason, rememberCoords, seasonLabel, FIRST_SEASON } from '../js/data.js';

// Wikimedia asks scripts for a User-Agent of their own.
const _fetch = globalThis.fetch;
globalThis.fetch = (u, o = {}) => _fetch(u, { ...o, headers: { 'User-Agent': 'regionalliga-kompass-snapshot/1.0' } });

const now = new Date();
const current = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
const from = +(process.argv[2] || FIRST_SEASON);
const to = +(process.argv[3] || current);
const dir = new URL('../data/', import.meta.url);
mkdirSync(dir, { recursive: true });

// Existing snapshots fill the coordinate cache (saves Wikidata requests).
for (let y = FIRST_SEASON; y <= current; y++) {
  const f = new URL(`season-${y}.json`, dir);
  if (existsSync(f)) rememberCoords(JSON.parse(readFileSync(f, 'utf8')).teams);
}

const index = [];
for (let y = to; y >= from; y--) {
  const d = await loadSeason(y, () => {});
  const placed = d.teams.filter(t => Number.isFinite(t.lat)).length;
  console.log(`snapshot ${seasonLabel(y)} ${d.teams.length} teams, ${placed} placed${d.warnings.length ? ' | ' + d.warnings.join(' | ') : ''}`);
  for (const t of d.teams) if (!Number.isFinite(t.lat)) console.log(`snapshot ${seasonLabel(y)} no position for ${t.name} (${t.league})`);
  writeFileSync(new URL(`season-${y}.json`, dir), JSON.stringify(d));
}

// List of all existing snapshots for the page
for (let y = FIRST_SEASON; y <= current; y++) if (existsSync(new URL(`season-${y}.json`, dir))) index.push(y);
writeFileSync(new URL('index.json', dir), JSON.stringify({ seasons: index, builtAt: new Date().toISOString() }));
console.log(`snapshot done ${index.join(', ')}`);
