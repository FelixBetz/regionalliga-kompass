// Checks the season snapshots in data/ that tools/build-snapshots.mjs writes. Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { LEAGUES } from '../js/data.js';

const dir = new URL('../data/', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
const files = readdirSync(dir).filter(f => /^season-\d{4}\.json$/.test(f)).sort();
const keys = new Set(LEAGUES.map(l => l.key));

// From 2017/18 on the Wikipedia pages list every team; older seasons are partly incomplete.
const COMPLETE_FROM = 2017;

test('index.json lists every snapshot', () => {
  const years = files.map(f => +f.slice(7, 11));
  assert.deepEqual(read('index.json').seasons, years);
});

for (const file of files) {
  const year = +file.slice(7, 11);
  test(`${file} has valid teams`, () => {
    const d = read(file);
    assert.equal(d.year, year);
    for (const t of d.teams) {
      assert.ok(t.name, 'team without name');
      assert.ok(keys.has(t.league), `${t.name}: unknown league ${t.league}`);
      if (Number.isFinite(t.lat)) {
        assert.ok(t.lat > 47 && t.lat < 55.5 && t.lon > 5.5 && t.lon < 15.5, `${t.name} outside Germany`);
      }
    }
    if (year >= COMPLETE_FROM) {
      assert.ok(d.teams.length >= 85, `only ${d.teams.length} teams`);
      const placed = d.teams.filter(t => Number.isFinite(t.lat)).length;
      assert.ok(placed / d.teams.length >= 0.95, `only ${placed} of ${d.teams.length} placed`);
      assert.deepEqual(new Set(d.teams.map(t => t.league)), keys);
    }
    // The 3. Liga has 20 teams in every season since 2008/09.
    assert.equal(d.thirdLeague?.length, 20, '3. Liga list missing or incomplete');
  });
}
