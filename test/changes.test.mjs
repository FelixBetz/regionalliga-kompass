import { test } from 'node:test';
import assert from 'node:assert/strict';
import { teamKey, seasonChanges } from '../js/changes.js';
import { parseTableTeams } from '../js/data.js';

const team = (name, title = name) => ({ name, title });

test('teamKey adds II when only the name marks the reserve team', () => {
  assert.equal(teamKey(team('Hannover 96 II', 'Hannover 96')), 'Hannover 96 II');
  assert.equal(teamKey(team('VfB Stuttgart II')), 'VfB Stuttgart II');
  assert.equal(teamKey(team('Hannover 96')), 'Hannover 96');
});

test('parseTableTeams reads the first final table only', () => {
  const w = [
    '=== Abschlusstabelle ===',
    '{{Fußballtabelle/Kopf|nosort=|Extra1=Anm.}}',
    '{{Fußballtabelle/Zeile|Farbe=ccffcc|Rang=1 |S=24|Verein=[[VfL Osnabrück]]}} || P',
    '{{Fußballtabelle/Zeile|Rang=2 |S=21|Verein=[[MSV Duisburg]] (N)}}',
    '{{Fußballtabelle/Zeile|Rang=3 |S=13|Verein=[[VfB Stuttgart II]]{{FN|U23}}}}',
    '{{Fußballtabelle/Zeile|Rang=4 |S=13|Verein=[[Hannover 96|Hannover 96 II]]}}',
    "{{Fußballtabelle/Zeile|Rang=5 |S=5|Verein=''[[TSV 1860 München]]''{{FN|X}}}}",
    '{{Fußballtabelle/Zeile|Rang=6 |S=5|Verein=[[Datei:Logo FCC.svg|15px]] [[Chemnitzer FC]]}}',
    '|}',
    '=== Heimtabelle ===',
    '{{Fußballtabelle/Kopf}}',
    '{{Fußballtabelle/Zeile|Rang=1 |Verein=[[Somewhere Else]]}}',
  ].join('\n');
  assert.deepEqual(parseTableTeams(w), [
    team('VfL Osnabrück'), team('MSV Duisburg'), team('VfB Stuttgart II'), team('Hannover 96 II', 'Hannover 96'),
    team('TSV 1860 München'), team('Chemnitzer FC'),
  ]);
});

test('seasonChanges sorts arrivals and departures by direction', () => {
  const prev = { year: 2024, teams: [team('A'), team('B'), team('F')], thirdLeague: [team('D')] };
  const now = { year: 2025, teams: [team('B'), team('D'), team('E')], thirdLeague: [team('A')] };
  const c = seasonChanges(prev, now);
  assert.equal(c.prevYear, 2024);
  const byName = list => Object.fromEntries(list.map(x => [x.team.name, x.dir]));
  // D came down from the 3. Liga, E came up from the Oberliga
  assert.deepEqual(byName(c.added), { D: 'down', E: 'up' });
  // A went up to the 3. Liga, F went down (or withdrew)
  assert.deepEqual(byName(c.gone), { A: 'up', F: 'down' });
});

test('seasonChanges matches 3. Liga teams by name when the article title differs', () => {
  const prev = { year: 2024, teams: [], thirdLeague: [team('FC Rot-Weiß Erfurt', 'FC Rot-Weiss Erfurt')] };
  const now = { year: 2025, teams: [team('FC Rot-Weiß Erfurt')], thirdLeague: [] };
  assert.equal(seasonChanges(prev, now).added[0].dir, 'down');
});

test('seasonChanges leaves the direction open without 3. Liga data', () => {
  const prev = { year: 2024, teams: [team('A')] };
  const now = { year: 2025, teams: [team('B')] };
  const c = seasonChanges(prev, now);
  assert.equal(c.added[0].dir, null);
  assert.equal(c.gone[0].dir, null);
});
