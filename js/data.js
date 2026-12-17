// Datenbeschaffung: Teamlisten aus den Wikipedia-Saisonseiten,
// Koordinaten aus Wikidata (Heimspielstätte P115, sonst Sitz P159 / Ort P131).
// Beide APIs erlauben CORS mit origin=*, funktionieren also auf GitHub Pages.

const WP = 'https://de.wikipedia.org/w/api.php';
const WD = 'https://www.wikidata.org/w/api.php';

export const LEAGUES = [
  { key: 'nord',    name: 'Regionalliga Nord' },
  { key: 'nordost', name: 'Regionalliga Nordost' },
  { key: 'west',    name: 'Regionalliga West' },
  { key: 'suedwest', name: 'Regionalliga Südwest' },
  { key: 'bayern',  name: 'Regionalliga Bayern' },
];

// Fünf Regionalligen gibt es seit 2012/13.
export const FIRST_SEASON = 2012;

export function seasonLabel(year) {
  return `${year}/${String((year + 1) % 100).padStart(2, '0')}`;
}

function pageTitle(league, year) {
  return `Fußball-${league.name} ${seasonLabel(year)}`;
}

export function pageUrl(league, year) {
  return 'https://de.wikipedia.org/wiki/' + encodeURIComponent(pageTitle(league, year).replace(/ /g, '_'));
}

async function api(base, params) {
  const url = new URL(base);
  for (const [k, v] of Object.entries({ ...params, format: 'json', origin: '*' })) {
    url.searchParams.set(k, v);
  }
  // Wikimedia drosselt bei vielen Anfragen (HTTP 429): dann kurz warten und erneut versuchen.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      const wait = Number(res.headers.get('retry-after')) || 2 ** attempt * 2;
      await new Promise(r => setTimeout(r, Math.min(wait, 30) * 1000));
      continue;
    }
    throw new Error(`HTTP ${res.status} von ${url.host}`);
  }
}

function chunks(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function cleanName(s) {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/\s*\((?:\d{4}|Verein|Fußball(?:verein)?)\)\s*$/, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

// Liest den Abschnitt "== Teilnehmer ==" und nimmt aus jeder "**"-Zeile den ersten
// Artikel-Link (Datei-Links werden übersprungen).
export async function fetchLeagueTeams(league, year) {
  const page = pageTitle(league, year);
  const d = await api(WP, { action: 'parse', page, prop: 'wikitext', formatversion: 2, redirects: 1 });
  if (d.error) throw new Error(`Wikipedia-Seite „${page}“ nicht gefunden`);
  const w = d.parse.wikitext;

  const collect = links => {
    const out = [];
    const seen = new Set();
    for (const [, target, label] of links) {
      const title = target.split('#')[0].trim();
      const name = cleanName(label || target.split('#')[0]);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push({ name, title, league: league.key });
    }
    return out;
  };

  // 1. Weg (neuere Seiten): Liste im Abschnitt "Teilnehmer", eine "**"-Zeile pro Team
  const fromList = collect(section(w, 'Teilnehmer').split('\n')
    .filter(line => /^\*\*/.test(line))
    .map(line => articleLinks(line)[0]).filter(Boolean));
  // 2. Weg (ältere Seiten listen dort oft nur die Aufsteiger): erste Spalte der Kreuztabelle
  const fromGrid = collect(section(w, 'Kreuztabelle').split('\n')
    .filter(line => /^\|(?![-}+])/.test(line))
    .map(line => articleLinks(line.split('||')[0])[0]).filter(Boolean));
  const teams = fromGrid.length > fromList.length ? fromGrid : fromList;
  if (!teams.length) throw new Error(`„${page}“: keine Teamliste gefunden`);
  return { teams, places: parseLocationMap(w) };
}

function section(wikitext, heading) {
  const m = wikitext.match(new RegExp(`^==\\s*${heading}\\s*==\\s*$`, 'm'));
  if (!m) return '';
  const rest = wikitext.slice(m.index + m[0].length);
  const end = rest.search(/^==[^=]/m);
  return end < 0 ? rest : rest.slice(0, end);
}

function articleLinks(text) {
  return [...text.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)]
    .filter(x => !/^(Datei|File|Bild|Image|Kategorie):/i.test(x[1]));
}

// Die Saisonseiten enthalten eine Karte der Spielorte ({{Positionskarte~ … label=[[Ort]] lat=… long=…}}).
// Sie dient als Rückfall, wenn Wikidata keine brauchbare Koordinate liefert.
function parseLocationMap(text) {
  const places = [];
  for (const line of text.split('\n')) {
    if (!line.includes('Positionskarte~')) continue;
    const label = line.match(/label\s*=\s*(?:<!--.*?-->\s*)?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
    const lat = line.match(/\blat\s*=\s*([^|}]+)/);
    const lon = line.match(/\blong\s*=\s*([^|}]+)/);
    if (!label || !lat || !lon) continue;
    const coord = { lat: parseCoord(lat[1]), lon: parseCoord(lon[1]) };
    if (!Number.isFinite(coord.lat) || !Number.isFinite(coord.lon)) continue;
    const names = [label[1], label[2] || '']
      .map(s => s.replace(/<[^>]+>/g, '').replace(/-\s*$/, '').replace(/\s*\(.*\)\s*$/, '').replace(/-(?=[a-zäöü])/g, '').trim())
      .filter(s => s.length >= 3);
    places.push({ names: [...new Set(names)], ...coord });
  }
  return places;
}

function parseCoord(s) {
  s = s.trim();
  if (!s.includes('/')) return parseFloat(s);
  const [d, m = 0, sec = 0, hemi = ''] = s.split('/').map(x => x.trim());
  const v = +d + +m / 60 + +sec / 3600;
  return /^[SW]$/i.test(hemi) ? -v : v;
}

function matchPlace(teamName, places) {
  const lower = teamName.toLowerCase();
  let best = null;
  for (const p of places) {
    for (const n of p.names) {
      if (lower.includes(n.toLowerCase()) && (!best || n.length > best.name.length)) best = { name: n, p };
    }
  }
  return best && { lat: best.p.lat, lon: best.p.lon, source: `Spielort laut Saisonseite: ${best.name}` };
}

// Koordinaten eines ganzen Bundeslands oder Staats sind für einen Verein unbrauchbar.
// (Berlin, Hamburg und Bremen sind zugleich Städte und bleiben deshalb erlaubt.)
const TOO_COARSE = new Set(['Deutschland', 'Baden-Württemberg', 'Bayern', 'Brandenburg',
  'Hessen', 'Mecklenburg-Vorpommern', 'Niedersachsen', 'Nordrhein-Westfalen', 'Rheinland-Pfalz',
  'Saarland', 'Sachsen', 'Sachsen-Anhalt', 'Schleswig-Holstein', 'Thüringen']);

// ---- Wikidata ----

function activeClaims(entity, prop) {
  const claims = (entity && entity.claims && entity.claims[prop]) || [];
  return claims
    .filter(c => c.rank !== 'deprecated' && c.mainsnak.datavalue)
    .filter(c => !(c.qualifiers && c.qualifiers.P582)) // ohne Enddatum = aktuell
    .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'));
}

function coordOf(entity) {
  const c = activeClaims(entity, 'P625')[0];
  if (!c) return null;
  const v = c.mainsnak.datavalue.value;
  return { lat: v.latitude, lon: v.longitude };
}

function itemIds(entity, prop) {
  return activeClaims(entity, prop).map(c => c.mainsnak.datavalue.value.id).filter(Boolean);
}

async function getEntities(ids) {
  const out = {};
  for (const chunk of chunks(ids, 50)) {
    const d = await api(WD, { action: 'wbgetentities', ids: chunk.join('|'), props: 'claims|labels', languages: 'de' });
    Object.assign(out, d.entities || {});
  }
  return out;
}

// Schon aufgelöste Vereine merken: Über mehrere Saisons hinweg tauchen meist dieselben auf.
const coordCache = new Map();

export function rememberCoords(teams) {
  for (const t of teams) {
    if (t.title && Number.isFinite(t.lat) && !coordCache.has(t.title)) {
      coordCache.set(t.title, { lat: t.lat, lon: t.lon, source: t.coordSource });
    }
  }
}

// Liefert Map<Wikipedia-Titel, {lat, lon, source}>
export async function resolveCoords(titles, onProgress = () => {}) {
  const known = new Map();
  for (const t of titles) if (coordCache.has(t)) known.set(t, coordCache.get(t));
  const fresh = await resolveCoordsUncached(titles.filter(t => !known.has(t)), onProgress);
  for (const [t, c] of fresh) coordCache.set(t, c);
  return new Map([...known, ...fresh]);
}

async function resolveCoordsUncached(titles, onProgress) {
  const unique = [...new Set(titles)];
  if (!unique.length) return new Map();
  const qidByTitle = new Map();

  onProgress('Wikidata-IDs der Vereine werden ermittelt …');
  for (const chunk of chunks(unique, 50)) {
    const d = await api(WP, {
      action: 'query', prop: 'pageprops', ppprop: 'wikibase_item',
      redirects: 1, titles: chunk.join('|'), formatversion: 2,
    });
    const alias = new Map();
    for (const n of d.query.normalized || []) alias.set(n.from, n.to);
    for (const r of d.query.redirects || []) alias.set(r.from, r.to);
    const follow = t => { let x = t; for (let i = 0; i < 5 && alias.has(x); i++) x = alias.get(x); return x; };
    const qByPage = new Map(
      (d.query.pages || []).filter(p => p.pageprops && p.pageprops.wikibase_item)
        .map(p => [p.title, p.pageprops.wikibase_item]));
    for (const t of chunk) {
      const q = qByPage.get(follow(t));
      if (q) qidByTitle.set(t, q);
    }
  }

  onProgress('Vereinsdaten werden aus Wikidata geladen …');
  const clubs = await getEntities([...new Set(qidByTitle.values())]);

  // Kandidaten je Verein in Prioritätsreihenfolge
  const candidates = new Map();
  const needed = new Set();
  for (const [title, q] of qidByTitle) {
    const e = clubs[q];
    const list = [];
    for (const id of itemIds(e, 'P115')) { list.push({ id, source: 'Spielstätte' }); needed.add(id); }
    const own = coordOf(e);
    if (own) list.push({ coord: own, source: 'Verein' });
    for (const id of itemIds(e, 'P159')) { list.push({ id, source: 'Vereinssitz' }); needed.add(id); }
    for (const id of itemIds(e, 'P131')) { list.push({ id, source: 'Ort' }); needed.add(id); }
    candidates.set(title, { list, label: e && e.labels && e.labels.de && e.labels.de.value });
  }

  onProgress('Koordinaten der Spielstätten werden geladen …');
  const places = await getEntities([...needed]);

  const result = new Map();
  for (const [title, { list }] of candidates) {
    for (const c of list) {
      const coord = c.coord || coordOf(places[c.id]);
      const placeLabel = c.id && places[c.id] && places[c.id].labels && places[c.id].labels.de
        ? places[c.id].labels.de.value : null;
      if (placeLabel && TOO_COARSE.has(placeLabel)) continue;
      if (coord) {
        result.set(title, { ...coord, source: placeLabel ? `${c.source}: ${placeLabel}` : c.source, qid: qidByTitle.get(title) });
        break;
      }
    }
  }
  return result;
}

// Lädt alle Ligen einer Saison inkl. Koordinaten.
export async function loadSeason(year, onProgress = () => {}) {
  const warnings = [];
  const teams = [];
  const placesByLeague = {};
  for (const league of LEAGUES) {
    onProgress(`${league.name} ${seasonLabel(year)} wird von Wikipedia geladen …`);
    try {
      const { teams: lt, places } = await fetchLeagueTeams(league, year);
      teams.push(...lt);
      placesByLeague[league.key] = places;
    } catch (err) {
      warnings.push(err.message);
    }
  }
  let coords = new Map();
  try {
    coords = await resolveCoords(teams.map(t => t.title), onProgress);
  } catch (err) {
    warnings.push(`Wikidata nicht erreichbar (${err.message}), Positionen nur aus den Saisonseiten`);
  }
  teams.forEach((t, i) => {
    t.id = `${t.league}:${i}`;
    const c = coords.get(t.title) || coordCache.get(t.title) || matchPlace(t.name, placesByLeague[t.league] || []);
    if (c) Object.assign(t, { lat: c.lat, lon: c.lon, coordSource: c.source });
  });

  // Zweite Mannschaften ohne Position: Ort des Stammvereins nehmen
  const orphans = teams.filter(t => !Number.isFinite(t.lat) && /\sII$/.test(t.title));
  if (orphans.length) {
    try {
      const parents = await resolveCoords(orphans.map(t => t.title.replace(/\s+II$/, '')), onProgress);
      for (const t of orphans) {
        const c = parents.get(t.title.replace(/\s+II$/, ''));
        if (c) Object.assign(t, { lat: c.lat, lon: c.lon, coordSource: `${c.source} (Stammverein)` });
      }
    } catch { /* bleibt ohne Position */ }
  }
  rememberCoords(teams);
  return { year, teams, warnings, loadedAt: new Date().toISOString() };
}
