// Grenzen der fünf heutigen Regionalliga-Gebiete (Nord, Nordost, West, Südwest, Bayern).
// Die Gebiete setzen sich aus ganzen Bundesländern zusammen. Gezeichnet werden nur die
// Grenzen zwischen zwei Gebieten: Kanten, die zwei Bundesländer aus verschiedenen
// Gebieten gemeinsam haben. Innere Ländergrenzen (z. B. Niedersachsen–Bremen) fallen weg.

// Bundesländer-Umrisse (vereinfacht, ca. 100 KB) aus github.com/isellsoap/deutschlandGeoJSON
const SOURCE = 'https://cdn.jsdelivr.net/gh/isellsoap/deutschlandGeoJSON@main/2_bundeslaender/4_niedrig.geo.json';

export const REGION_OF_STATE = {
  'Schleswig-Holstein': 'nord', Hamburg: 'nord', Bremen: 'nord', Niedersachsen: 'nord',
  'Mecklenburg-Vorpommern': 'nordost', Berlin: 'nordost', Brandenburg: 'nordost',
  'Sachsen-Anhalt': 'nordost', Sachsen: 'nordost', 'Thüringen': 'nordost',
  'Nordrhein-Westfalen': 'west',
  Hessen: 'suedwest', 'Rheinland-Pfalz': 'suedwest', Saarland: 'suedwest', 'Baden-Württemberg': 'suedwest',
  Bayern: 'bayern',
};

let cached = null;

/**
 * @returns Promise<{ states, lines }>
 *   states: GeoJSON der Bundesländer, jedes mit properties.region
 *   lines:  Linienzüge der Grenzen zwischen den Gebieten, je [[lat, lon], …]
 */
export function loadRegionBorders() {
  if (!cached) {
    cached = fetch(SOURCE)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(geojson => {
        geojson.features.forEach(f => { f.properties.region = REGION_OF_STATE[f.properties.name]; });
        return { states: geojson, lines: regionBorderLines(geojson) };
      })
      .catch(e => { cached = null; throw e; });
  }
  return cached;
}

function regionBorderLines(geojson) {
  const key = p => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  const coord = new Map();   // key -> [lat, lon]
  const edges = new Map();   // "a|b" -> Set(Gebiete)
  for (const f of geojson.features) {
    const region = REGION_OF_STATE[f.properties.name];
    if (!region) continue;
    const g = f.geometry;
    const rings = g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
    for (const ring of rings) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = key(ring[i]), b = key(ring[i + 1]);
        if (a === b) continue;
        coord.set(a, [ring[i][1], ring[i][0]]);
        coord.set(b, [ring[i + 1][1], ring[i + 1][0]]);
        const e = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (!edges.has(e)) edges.set(e, new Set());
        edges.get(e).add(region);
      }
    }
  }

  // Nur Kanten zwischen zwei verschiedenen Gebieten behalten
  const adj = new Map();     // Punkt -> [Kanten]
  const keep = [];
  for (const [e, regions] of edges) {
    if (regions.size < 2) continue;
    const [a, b] = e.split('|');
    keep.push({ a, b, used: false });
    const ed = keep[keep.length - 1];
    for (const p of [a, b]) { if (!adj.has(p)) adj.set(p, []); adj.get(p).push(ed); }
  }

  // Einzelkanten zu durchgehenden Linienzügen verbinden (schönere Strichelung)
  const lines = [];
  const extend = (path, end) => {
    for (;;) {
      const next = (adj.get(end) || []).find(ed => !ed.used);
      if (!next || adj.get(end).length !== 2) return;
      next.used = true;
      end = next.a === end ? next.b : next.a;
      path.push(end);
    }
  };
  for (const ed of keep) {
    if (ed.used) continue;
    ed.used = true;
    const fwd = [ed.a, ed.b];
    extend(fwd, ed.b);
    const back = [ed.a];
    extend(back, ed.a);
    lines.push([...back.reverse(), ...fwd.slice(1)].map(k => coord.get(k)));
  }
  return lines;
}
