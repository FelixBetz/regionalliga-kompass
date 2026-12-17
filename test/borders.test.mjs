// Tests for today's league areas (js/borders.js) with a stubbed fetch. Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadRegionBorders, REGION_OF_STATE } from '../js/borders.js';

const square = (name, x, y) => ({
  type: 'Feature',
  properties: { name },
  geometry: { type: 'Polygon', coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] },
});

test('every federal state belongs to one of the five areas', () => {
  assert.equal(Object.keys(REGION_OF_STATE).length, 16);
  assert.deepEqual(
    [...new Set(Object.values(REGION_OF_STATE))].sort(),
    ['bayern', 'nord', 'nordost', 'suedwest', 'west'],
  );
});

test('a failed download is retried on the next call', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  await assert.rejects(loadRegionBorders(), /HTTP 503/);

  // Niedersachsen (nord) with Bremen (nord) to the east and Nordrhein-Westfalen (west) to the south.
  const geojson = {
    type: 'FeatureCollection',
    features: [square('Niedersachsen', 0, 0), square('Bremen', 1, 0), square('Nordrhein-Westfalen', 0, -1)],
  };
  globalThis.fetch = async () => ({ ok: true, json: async () => structuredClone(geojson) });
  const { states, lines } = await loadRegionBorders();

  assert.deepEqual(states.features.map(f => f.properties.region), ['nord', 'nord', 'west']);
  // Only the edge between nord and west is a border; Niedersachsen and Bremen share an area.
  assert.equal(lines.length, 1);
  assert.deepEqual(lines[0].map(([lat, lon]) => `${lat},${lon}`).sort(), ['0,0', '0,1']);
});
