// Erzeugt data/season-JJJJ.json für alle Saisons, damit die Zeitreise sofort abspielen kann.
// Aufruf im Projektordner:  node tools/build-snapshots.mjs [vonJahr] [bisJahr]
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { loadSeason, rememberCoords, seasonLabel, FIRST_SEASON } from '../js/data.js';

// Wikimedia verlangt von Skripten einen eigenen User-Agent.
const _fetch = globalThis.fetch;
globalThis.fetch = (u, o = {}) => _fetch(u, { ...o, headers: { 'User-Agent': 'regionalliga-kompass-snapshot/1.0' } });

const now = new Date();
const current = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
const from = +(process.argv[2] || FIRST_SEASON);
const to = +(process.argv[3] || current);
const dir = new URL('../data/', import.meta.url);
mkdirSync(dir, { recursive: true });

// Vorhandene Snapshots füttern den Koordinaten-Cache (spart Wikidata-Abfragen).
for (let y = FIRST_SEASON; y <= current; y++) {
  const f = new URL(`season-${y}.json`, dir);
  if (existsSync(f)) rememberCoords(JSON.parse(readFileSync(f, 'utf8')).teams);
}

const index = [];
for (let y = to; y >= from; y--) {
  const d = await loadSeason(y, () => {});
  const placed = d.teams.filter(t => Number.isFinite(t.lat)).length;
  console.log(`${seasonLabel(y)}: ${d.teams.length} Teams, ${placed} mit Position${d.warnings.length ? ' | ' + d.warnings.join(' | ') : ''}`);
  for (const t of d.teams) if (!Number.isFinite(t.lat)) console.log(`   ohne Position: ${t.name} (${t.league})`);
  writeFileSync(new URL(`season-${y}.json`, dir), JSON.stringify(d));
}

// Liste aller vorhandenen Snapshots für die Seite
for (let y = FIRST_SEASON; y <= current; y++) if (existsSync(new URL(`season-${y}.json`, dir))) index.push(y);
writeFileSync(new URL('index.json', dir), JSON.stringify({ seasons: index, builtAt: new Date().toISOString() }));
console.log('fertig:', index.join(', '));
