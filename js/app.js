import { LEAGUES, FIRST_SEASON, seasonLabel, loadSeason, rememberCoords } from './data.js';
import { partition, stats, compassNames, convexHull, capacities } from './algo.js';
import { openExplainer } from './explainer.js';
import { openProofs, openProofVideo, proofHash } from './proofs.js';
import { seasonChanges } from './changes.js';
import { loadRegionBorders } from './borders.js';
import { proofText, splitCost, splitKey } from './bound.js';

const PALETTE = ['#1f4fd1', '#d1392b', '#13875a', '#d58a00', '#7a3fd1', '#0e8fa8', '#c2357a', '#5b5b55'];
const LEAGUE_COLOR = { nord: PALETTE[0], nordost: PALETTE[3], west: PALETTE[1], suedwest: PALETTE[2], bayern: PALETTE[4] };
// v2: seasons carry the list of the 3. Liga (to tell promoted from relegated teams)
const CACHE_KEY = y => `rlk:v2:season:${y}`;
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* full or private mode */ } },
};

const $ = sel => document.querySelector(sel);
const fmt = n => Math.round(n).toLocaleString('de-DE');

const state = {
  data: null,
  view: 'kompass',
  k: 4,
  excluded: new Set(store.get('rlk:excluded', [])), // team names
  overrides: store.get('rlk:coords', {}),          // name -> {lat, lon}
  placing: null,                                    // team name to be placed by a click on the map
  result: null,
};

// ---------- Map ----------
const map = L.map('map', { zoomSnap: 0.25, zoomControl: false }).setView([51.2, 10.4], 6);
L.control.zoom({ position: 'bottomright' }).addTo(map);
// OpenStreetMap without an API key; CSS turns it into calm greys (style.css, .leaflet-tile-pane)
// so that the coloured leagues stand out.
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
}).addTo(map);
new ResizeObserver(() => map.invalidateSize()).observe(map.getContainer());

// Today's league areas: lightly hatched areas below the computed leagues,
// border lines above them, markers on top
map.createPane('regions').style.zIndex = 350;
map.getPane('regions').style.pointerEvents = 'none';
map.createPane('borders').style.zIndex = 420;
map.getPane('borders').style.pointerEvents = 'none';
map.createPane('regionLabels').style.zIndex = 450; // above the league areas, below the markers
map.getPane('regionLabels').style.pointerEvents = 'none';
const borderLayer = L.layerGroup();
// Labels placed on purpose in areas with few teams (Heide, Uckermark, Eifel, Hunsrück, Niederbayern)
const REGION_LABELS = [
  ['Nord', 52.75, 9.75], ['Nordost', 53.15, 13.3], ['West', 50.5, 6.55],
  ['Südwest', 49.85, 7.15], ['Bayern', 48.65, 12.6],
];
// Diagonal stripes per area in its colour (SVG patterns, used by the map areas via url(#...))
function addHatchPatterns() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', 0); svg.setAttribute('height', 0);
  svg.style.position = 'absolute';
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<defs>${Object.entries(LEAGUE_COLOR).map(([key, color]) => `
    <pattern id="hatch-${key}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="9" height="9" fill="${color}" fill-opacity="0.03"/>
      <rect width="3" height="9" fill="${color}" fill-opacity="0.14"/>
    </pattern>`).join('')}</defs>`;
  document.body.prepend(svg);
}
addHatchPatterns();

function initBorders() {
  const toggle = $('#borders-toggle');
  toggle.checked = store.get('rlk:borders', true);
  const show = () => {
    store.set('rlk:borders', toggle.checked);
    if (!toggle.checked) return borderLayer.remove();
    borderLayer.addTo(map);
    if (borderLayer.getLayers().length) return;
    loadRegionBorders().then(({ states, lines }) => {
      if (borderLayer.getLayers().length) return;
      // Areas: every federal state in the colour of its area, without an outline of its own
      L.geoJSON(states, {
        pane: 'regions', interactive: false,
        style: f => ({ stroke: false, fillColor: `url(#hatch-${f.properties.region})`, fillOpacity: 1 }),
      }).addTo(borderLayer);
      // Border lines between the areas, with a white casing
      L.polyline(lines, { pane: 'borders', color: '#fff', weight: 5, opacity: 0.9, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(borderLayer);
      L.polyline(lines, { pane: 'borders', color: '#17171a', weight: 2, opacity: 0.8, dashArray: '8 5', lineJoin: 'round', interactive: false }).addTo(borderLayer);
      REGION_LABELS.forEach(([name, lat, lon]) => L.marker([lat, lon], {
        pane: 'regionLabels', interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'region-label', html: `<span>${name}</span>`, iconSize: null }),
      }).addTo(borderLayer));
    }).catch(() => { toggle.checked = false; toggle.disabled = true; toggle.parentElement.title = 'Grenzen konnten nicht geladen werden'; borderLayer.remove(); });
  };
  toggle.addEventListener('change', show);
  show();
}
initBorders();

const hullLayer = L.layerGroup().addTo(map);
const markerLayer = L.layerGroup().addTo(map);
const markers = new Map();

map.on('click', e => {
  if (!state.placing) return;
  state.overrides[state.placing] = { lat: e.latlng.lat, lon: e.latlng.lng };
  store.set('rlk:coords', state.overrides);
  state.placing = null;
  map.getContainer().style.cursor = '';
  recompute();
});

// ---------- Loading ----------
function currentSeasonYear() {
  const now = new Date();
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
}

function setStatus(msg, isError = false) {
  const el = $('#status');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

// Order: memory of this page -> browser cache -> snapshot in the repo -> live from the APIs.
// "Neu laden" (force) always loads live.
const memo = new Map();

async function fetchSnapshot(year) {
  return fetch(`data/season-${year}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null);
}

async function getSeason(year, { force = false, liveOk = true } = {}) {
  if (!force) {
    if (memo.has(year)) return memo.get(year);
    const data = store.get(CACHE_KEY(year), null) || await fetchSnapshot(year);
    if (data) { memo.set(year, data); rememberCoords(data.teams); return data; }
  }
  if (!liveOk) return null;
  try {
    const data = await loadSeason(year, msg => setStatus(msg));
    if (!data.teams.length) throw new Error(data.warnings.join('; ') || 'keine Teams gefunden');
    store.set(CACHE_KEY(year), data);
    memo.set(year, data);
    return data;
  } catch (err) {
    const snap = await fetchSnapshot(year);
    if (!snap) throw err;
    snap.warnings = [...(snap.warnings || []), `Live-Abruf fehlgeschlagen (${err.message}), gezeigt wird der gespeicherte Stand`];
    memo.set(year, snap);
    return snap;
  }
}

let loadSeq = 0;

async function load(year, { force = false, fit = true } = {}) {
  const seq = ++loadSeq; // only the most recently started load is shown
  if (!memo.has(year)) setStatus('Daten werden geladen …');
  let data;
  try {
    data = await getSeason(year, { force });
  } catch (err) {
    if (seq === loadSeq) setStatus(`Laden fehlgeschlagen: ${err.message}`, true);
    return false;
  }
  // Teams added and gone compared with the previous season (cache or snapshot only, no extra request)
  const prev = year > FIRST_SEASON ? await getSeason(year - 1, { liveOk: false }) : null;
  if (seq !== loadSeq) return false;
  state.data = data;
  // If the previous season is incomplete (older Wikipedia pages), the changes would be wrong: leave them out.
  const prevComplete = prev && !(prev.warnings || []).length && prev.teams.length >= 0.85 * data.teams.length;
  if (prevComplete) {
    const c = seasonChanges(prev, data);
    // Direction of each arriving team by name: 'up', 'down' or null (unknown)
    state.changes = { ...c, dirOf: new Map(c.added.map(x => [x.team.name, x.dir])) };
  } else {
    state.changes = null;
  }
  $('#season').value = year;
  syncScrubber(year);
  recompute({ fit });
  return true;
}

// Teams with current coordinates (including the user's corrections)
function placedTeams(data = state.data) {
  return data.teams.map(t => {
    const o = state.overrides[t.name];
    return o ? { ...t, lat: o.lat, lon: o.lon, manual: true } : t;
  });
}

// ---------- Computation ----------
// Teams the algorithm splits: placed and not excluded by the user
const poolOf = located => located.filter(t => !state.excluded.has(t.name));

// The split takes about a second. Splits already computed are remembered, so time travel and
// switching back and forth show them at once.
const splitMemo = new Map();
function splitFor(pool, k) {
  const key = `${k}|${pool.map(t => `${t.name}@${t.lat.toFixed(5)},${t.lon.toFixed(5)}`).join(';')}`;
  if (!splitMemo.has(key)) splitMemo.set(key, partition(pool, { k }).assign);
  return splitMemo.get(key);
}

function recompute({ fit = false } = {}) {
  if (!state.data) return;
  const all = placedTeams();
  const located = all.filter(t => Number.isFinite(t.lat));
  const missing = all.filter(t => !Number.isFinite(t.lat));

  // Today: the real league of each team
  const leagueIdx = Object.fromEntries(LEAGUES.map((l, i) => [l.key, i]));
  const ist = stats(located, located.map(t => leagueIdx[t.league]), LEAGUES.length);
  ist.names = LEAGUES.map(l => l.name);
  ist.colors = LEAGUES.map(l => LEAGUE_COLOR[l.key]);

  // Algorithm
  const pool = poolOf(located);
  const k = Math.min(state.k, Math.max(1, pool.length));
  const assign = splitFor(pool, k);
  const algo = stats(pool, assign, k);
  algo.names = compassNames(algo.groups);
  algo.colors = groupColors(algo.names);
  // Show the leagues sorted from north to south
  algo.order = algo.groups.map((_, g) => g)
    .sort((a, b) => (algo.groups[b].centroid?.lat ?? 0) - (algo.groups[a].centroid?.lat ?? 0));
  ist.order = LEAGUES.map((_, i) => i);

  state.result = { all, located, missing, pool, assign, ist, algo, k, key: splitKey(pool, k), cost: splitCost(pool, assign) };
  $('#sizes').textContent = pool.length ? `je ${[...new Set(capacities(pool.length, k))].join('–')} Teams (${pool.length} gesamt)` : '';
  render({ fit });
}

// Proofs computed ahead by tools/prove-splits.mjs (data/proofs.json). They hold only for exactly the teams
// and positions they were computed for, so a moved or excluded team hides them.
let proofs = {};
const proofsReady = fetch('data/proofs.json').then(r => (r.ok ? r.json() : {})).catch(() => ({})).then(p => {
  proofs = p;
  if (state.result) renderProof();
});

// What the proof video needs, if the proof belongs to the split on the page; else null.
function proofVideo() {
  const r = state.result;
  const entry = proofs[state.data.year]?.[r.k];
  if (!entry || entry.key !== r.key || r.cost > entry.cost + 0.001) return null;
  return { teams: r.pool, assign: r.assign, k: r.k, colors: r.algo.colors, entry };
}

function showProofs() {
  if (!state.result) return;
  setPlaying(false);
  openProofs({ proofs, year: state.data.year, k: state.result.k, seasonLabel, video: proofVideo() });
}

function showProofVideo(startAt = 0) {
  const video = state.result && proofVideo();
  if (!video) return showProofs();
  setPlaying(false);
  openProofVideo({ ...video, season: seasonLabel(state.data.year), startAt });
}

// Only in the view of the computed leagues: today's leagues are not what was proven.
function renderProof() {
  const el = $('#proof');
  const r = state.result;
  const p = state.view === 'kompass' ? proofText(proofs[state.data.year]?.[r.k], r.key, r.cost) : null;
  el.classList.toggle('ok', !!p?.ok);
  el.textContent = p ? p.text : '';
  el.title = p ? `${p.title} Klicken für Details und ein Video zum Beweis.` : '';
}

// Colours stay fixed per compass direction (with 4 leagues), otherwise by index
function groupColors(names) {
  const byName = { Nord: PALETTE[0], Ost: PALETTE[3], Süd: PALETTE[4], West: PALETTE[1] };
  return names.map((n, g) => (names.length === 4 && byName[n]) || PALETTE[g % PALETTE.length]);
}

function showExplainer(startAt = 0) {
  const r = state.result;
  if (!r || r.pool.length < r.k) return;
  setPlaying(false);
  openExplainer({
    teams: r.pool,
    k: r.k,
    season: seasonLabel(state.data.year),
    colorsFor: groupColors,
    istAvgTrip: r.ist.avgTrip,
    startAt,
  });
}

// ---------- Rendering ----------
function render({ fit }) {
  const r = state.result;
  const isAlgo = state.view === 'kompass';
  const view = isAlgo ? r.algo : r.ist;
  const teams = isAlgo ? r.pool : r.located;
  const groupOf = isAlgo ? r.assign : r.located.map(t => LEAGUES.findIndex(l => l.key === t.league));
  const algoGroupByName = new Map(r.pool.map((t, i) => [t.name, i]));

  // Areas
  hullLayer.clearLayers();
  view.groups.forEach((g, gi) => {
    const hull = convexHull(g.members.map(i => teams[i]));
    if (hull.length >= 3) {
      L.polygon(hull.map(p => [p.lat, p.lon]), {
        color: view.colors[gi], weight: 1.5, opacity: 0.7, fillOpacity: 0.08, interactive: false,
      }).addTo(hullLayer);
    }
  });

  // Markers
  markerLayer.clearLayers();
  markers.clear();
  for (const t of r.located) {
    const excluded = state.excluded.has(t.name);
    let color = '#b9b8b1', groupLabel = '–', km = null;
    if (isAlgo && !excluded) {
      const i = algoGroupByName.get(t.name);
      const g = r.assign[i];
      color = view.colors[g]; groupLabel = view.names[g]; km = view.teamKm[i];
    } else if (!isAlgo) {
      const i = r.located.indexOf(t);
      const g = groupOf[i];
      color = view.colors[g]; groupLabel = view.names[g]; km = view.teamKm[i];
    }
    const isNew = state.changes && state.changes.dirOf.has(t.name);
    const dir = isNew ? state.changes.dirOf.get(t.name) : null;
    const icon = L.divIcon({
      className: '',
      html: `<div class="team-marker${excluded && isAlgo ? ' excluded' : ''}${t.manual ? ' manual' : ''}${
        isNew ? ' new' : ''}"${dir ? ` data-dir="${dir}"` : ''} style="--c:${color}"></div>`,
      iconSize: [14, 14], iconAnchor: [7, 7],
    });
    const m = L.marker([t.lat, t.lon], { icon, draggable: true, keyboard: false, title: t.name });
    const leagueName = LEAGUES.find(l => l.key === t.league)?.name ?? '';
    m.bindTooltip(
      `<strong>${escapeHtml(t.name)}</strong><br>` +
      `Heute: ${escapeHtml(leagueName)}<br>` +
      (isNew ? `${moveText('in', dir)}<br>` : '') +
      (isAlgo ? `Algorithmus: ${excluded ? 'nicht berücksichtigt' : `Staffel ${escapeHtml(groupLabel)}`}<br>` : '') +
      (km !== null ? `Reise-km/Saison: ${fmt(km)}<br>` : '') +
      `<span style="color:#6b6b66">${t.manual ? 'Position manuell gesetzt' : escapeHtml(t.coordSource || '')}</span>`,
      { direction: 'top', offset: [0, -6] });
    m.on('dragend', e => {
      const ll = e.target.getLatLng();
      state.overrides[t.name] = { lat: ll.lat, lon: ll.lng };
      store.set('rlk:coords', state.overrides);
      recompute();
    });
    m.addTo(markerLayer);
    markers.set(t.name, m);
  }

  // Teams gone since the previous season, shown as dashed "ghosts"
  for (const { team: t, dir } of state.changes ? state.changes.gone : []) {
    const o = state.overrides[t.name];
    const pos = o || (Number.isFinite(t.lat) ? t : null);
    if (!pos) continue;
    L.marker([pos.lat, pos.lon], {
      icon: L.divIcon({ className: '', html: `<div class="team-marker ghost"${dir ? ` data-dir="${dir}"` : ''}></div>`,
        iconSize: [14, 14], iconAnchor: [7, 7] }),
      keyboard: false, title: t.name, zIndexOffset: -1000,
    }).bindTooltip(`<strong>${escapeHtml(t.name)}</strong><br>${seasonLabel(state.changes.prevYear)} noch dabei<br>${moveText('out', dir)}`,
      { direction: 'top', offset: [0, -6] }).addTo(markerLayer);
  }

  if (fit && r.located.length) {
    map.fitBounds(L.latLngBounds(r.located.map(t => [t.lat, t.lon])), { padding: [30, 30] });
  }

  renderChanges();
  renderCompare();
  renderGroups(view, teams, isAlgo);
  renderProof();
  renderStatus();
}

// Wording for teams that changed league: 'in' = new this season, 'out' = gone since the previous one.
const MOVES = {
  in: { up: 'Aufsteiger aus der Oberliga', down: 'Absteiger aus der 3. Liga', null: 'Neu dabei' },
  out: { up: 'Aufsteiger in die 3. Liga', down: 'Absteiger in die Oberliga oder zurückgezogen', null: 'Nicht mehr dabei' },
};
const ARROW = { up: '▲', down: '▼' };

function moveText(kind, dir) {
  return dir ? `<b class="dir ${dir}">${ARROW[dir]}</b> ${MOVES[kind][dir]}` : MOVES[kind].null;
}

function renderChanges() {
  const c = state.changes;
  const el = $('#changes');
  if (!c) { el.innerHTML = ''; return; }
  const open = new Set([...el.querySelectorAll('details[open]')].map(d => d.dataset.kind));
  const chip = (kind, sign, word, list) => {
    const parts = ['up', 'down', null].map(dir => ({
      dir, names: list.filter(x => x.dir === dir).map(x => x.team.name).sort((a, b) => a.localeCompare(b, 'de')),
    })).filter(p => p.names.length);
    const counts = parts.filter(p => p.dir).map(p => `<b class="dir ${p.dir}">${ARROW[p.dir]}${p.names.length}</b>`).join(' ');
    return `
    <details class="chg pop ${kind}" data-kind="${kind}"${open.has(kind) ? ' open' : ''}>
      <summary title="${word} gegenüber ${seasonLabel(c.prevYear)}: ▲ Aufsteiger, ▼ Absteiger">${sign}${list.length} ${word}${counts ? ` ${counts}` : ''}</summary>
      <div class="pop-panel"><h3>${word} gegenüber ${seasonLabel(c.prevYear)}</h3>
        ${parts.map(p => `<h4>${moveText(kind, p.dir)} (${p.names.length})</h4>
        <ul>${p.names.map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`).join('') || '<p>–</p>'}</div>
    </details>`;
  };
  el.innerHTML = chip('in', '+', 'neu', c.added) + chip('out', '−', 'weg', c.gone);
}

// ---------- Time travel ----------
const anim = { playing: false, timer: null, token: 0 };

function animYears() {
  const cur = +$('#season').options[0].value;
  // Before 2017/18 the Wikipedia pages are built differently and the team lists are partly incomplete,
  // so time travel covers at most 10 seasons.
  const span = Math.min(10, Math.max(2, +$('#span').value || 10));
  const from = Math.max(FIRST_SEASON, cur - span + 1);
  return Array.from({ length: cur - from + 1 }, (_, i) => from + i);
}

function syncScrubber(year) {
  const years = animYears();
  const s = $('#scrub');
  s.min = years[0];
  s.max = years.at(-1);
  if (year !== undefined) s.value = Math.min(Math.max(year, years[0]), years.at(-1));
  const shown = state.data ? state.data.year : null;
  const ticks = $('#ticks');
  const key = years.join(',');
  if (ticks.dataset.key !== key) {
    ticks.dataset.key = key;
    ticks.innerHTML = years.map(y =>
      `<button type="button" data-year="${y}" title="Saison ${seasonLabel(y)}">${String(y % 100).padStart(2, '0')}/${String((y + 1) % 100).padStart(2, '0')}</button>`).join('');
  }
  ticks.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.year === shown));
  $('#scrub-now').textContent = shown ? seasonLabel(shown) : '–';
}

function setPlaying(on) {
  anim.playing = on;
  anim.token++;
  clearTimeout(anim.timer);
  const b = $('#play');
  b.setAttribute('aria-pressed', on);
  b.setAttribute('aria-label', on ? 'Pause' : 'Abspielen');
}

async function play() {
  setPlaying(true);
  const token = anim.token;
  const years = animYears();

  // Load all seasons first so that the animation runs smoothly afterwards.
  const available = [];
  for (const [i, y] of years.entries()) {
    setStatus(`Zeitreise: ${seasonLabel(y)} wird geladen (${i + 1}/${years.length}) …`);
    try { await getSeason(y); available.push(y); } catch { /* season missing, skipped */ }
    if (token !== anim.token) return;
  }
  if (!available.length) { setPlaying(false); setStatus('Keine Saison im Zeitraum verfügbar.', true); return; }

  // Compute the splits ahead as well; a short pause after each season keeps the page responsive.
  for (const [i, y] of available.entries()) {
    setStatus(`Zeitreise: Staffeln für ${seasonLabel(y)} werden berechnet (${i + 1}/${available.length}) …`);
    await new Promise(r => setTimeout(r, 0));
    if (token !== anim.token) return;
    const pool = poolOf(placedTeams(memo.get(y)).filter(t => Number.isFinite(t.lat)));
    if (pool.length) splitFor(pool, Math.min(state.k, pool.length));
  }

  // Fit the map once to all teams of all seasons
  const pts = available.flatMap(y => memo.get(y).teams.filter(t => Number.isFinite(t.lat)).map(t => [t.lat, t.lon]));
  map.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });

  // Stopped at the end? Then start over, otherwise continue from the selected season.
  const current = state.data && state.data.year;
  let i = available.indexOf(current);
  if (i < 0 || i === available.length - 1) i = 0;

  const step = async () => {
    if (token !== anim.token) return;
    await load(available[i], { fit: false });
    if (token !== anim.token) return;
    if (i === available.length - 1) { setPlaying(false); return; }
    i++;
    anim.timer = setTimeout(step, +$('#speed').value);
  };
  step();
}

function renderCompare() {
  const { ist, algo, k } = state.result;
  const one = n => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  // Large number: algorithm. Below it: today's value and the difference.
  const kpi = (label, a, b, unit, format = fmt) => {
    const pct = a ? Math.round((b / a - 1) * 100) : 0;
    const cls = pct > 0 ? 'up' : pct < 0 ? 'down' : '';
    return `<div class="kpi">
      <div class="label">${label}</div>
      <div class="value">${format(b)}${unit ? ` <small>${unit}</small>` : ''}</div>
      <div class="ref">heute ${format(a)} · <span class="delta ${cls}">${pct > 0 ? '+' : ''}${pct} %</span></div>
    </div>`;
  };
  $('#compare').innerHTML =
    kpi('<span title="Ø Strecke pro Auswärtsfahrt">Ø Auswärtsfahrt</span>', ist.avgTrip, algo.avgTrip, 'km') +
    kpi('<span title="Ø Reise-km pro Team und Saison">Ø km / Saison</span>', ist.avgKm, algo.avgKm, 'km') +
    kpi('<span title="Weiteste Einzelfahrt">Weiteste Fahrt</span>', ist.maxTrip, algo.maxTrip, 'km') +
    kpi(`<span title="Auswärtsspiele pro Team bei ${k} statt ${LEAGUES.length} Staffeln">Auswärtsspiele</span>`, ist.awayGames, algo.awayGames, '', one);
}

function renderGroups(view, teams, isAlgo) {
  $('#groups-title').textContent = isAlgo ? 'Staffeln laut Algorithmus' : 'Regionalligen heute';
  const dirOf = state.changes ? state.changes.dirOf : new Map();
  const nameHtml = n => (dirOf.get(n) ? `<b class="dir ${dirOf.get(n)}">${ARROW[dirOf.get(n)]}</b>` : '') + escapeHtml(n);
  const html = view.order.map(gi => {
    const g = view.groups[gi];
    const members = [...g.members].sort((a, b) => teams[a].name.localeCompare(teams[b].name, 'de'));
    const title = isAlgo ? `Staffel ${view.names[gi]}` : view.names[gi];
    const far = g.maxTripPair ? `${teams[g.maxTripPair[0]].name} – ${teams[g.maxTripPair[1]].name}` : '';
    return `
      <article class="group" style="--c:${view.colors[gi]}">
        <header>
          <h3><span class="dot"></span>${escapeHtml(title)} <span class="muted" style="font-weight:400">${g.members.length}</span></h3>
          <span class="meta" title="Weiteste Strecke: ${escapeAttr(far)}">Ø ${fmt(g.avgKm)} km · max ${fmt(g.maxTrip)} km</span>
        </header>
        <p class="names">${members.map(i => `<span data-team="${escapeAttr(teams[i].name)}"${dirOf.has(teams[i].name) ? ' class="newteam"' : ''}
          title="${isAlgo ? 'Klicken: aus der Berechnung nehmen' : 'Klicken: auf der Karte zeigen'}">${nameHtml(teams[i].name)}</span>`).join(' <i>·</i> ')}</p>
      </article>`;
  }).join('');

  const excluded = isAlgo ? [...state.excluded].filter(n => state.result.located.some(t => t.name === n)) : [];
  $('#groups').innerHTML = html + (excluded.length ? `
    <div class="excluded-box">Nicht berücksichtigt (klicken zum Zurückholen):
      ${excluded.map(n => `<span data-restore="${escapeAttr(n)}"><button type="button">${escapeHtml(n)}</button></span>`).join(', ')}
      ${excluded.length > 1 ? '<button type="button" class="restore-all" data-restore-all>Alle zurückholen</button>' : ''}
    </div>` : '');
}

function renderStatus() {
  const { missing } = state.result;
  const { warnings = [], loadedAt } = state.data;
  $('.season-badge').title = `Datenstand ${new Date(loadedAt).toLocaleDateString('de-DE')}`;
  const el = $('#status');
  // Normally the status line stays empty; it shows only hints and errors.
  el.classList.toggle('error', warnings.length > 0);
  const parts = warnings.map(w => `⚠ ${escapeHtml(w)}`);
  if (missing.length) {
    parts.push(`Ohne Position: ${missing.map(t =>
      `<button type="button" data-place="${escapeAttr(t.name)}">${escapeHtml(t.name)}</button>`).join(', ')} – anklicken, dann auf die Karte klicken.`);
  }
  if (state.placing) parts.push(`<strong>Klicke auf die Karte, um „${escapeHtml(state.placing)}“ zu setzen.</strong>`);
  el.innerHTML = parts.join('<br>');
}

// ---------- Events ----------
function initControls() {
  const sel = $('#season');
  const current = currentSeasonYear();
  for (let y = current; y >= FIRST_SEASON; y--) sel.add(new Option(seasonLabel(y), y));
  syncScrubber(current);
  sel.addEventListener('change', () => { setPlaying(false); load(+sel.value); });
  $('#reload').addEventListener('click', () => { setPlaying(false); load(+sel.value, { force: true }); });

  $('#play').addEventListener('click', () => (anim.playing ? setPlaying(false) : play()));
  $('#explain').addEventListener('click', () => showExplainer());
  $('#span').addEventListener('change', () => { setPlaying(false); syncScrubber(state.data && state.data.year); });
  $('#scrub').addEventListener('input', e => { setPlaying(false); load(+e.target.value, { fit: false }); });
  $('#ticks').addEventListener('click', e => {
    const b = e.target.closest('[data-year]');
    if (b) { setPlaying(false); load(+b.dataset.year, { fit: false }); }
  });

  // Close open popovers on a click outside
  document.addEventListener('click', e => {
    document.querySelectorAll('details.pop[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
  });

  document.querySelectorAll('input[name=view]').forEach(r =>
    r.addEventListener('change', () => { state.view = r.value; render({ fit: false }); }));

  $('#k').addEventListener('change', e => {
    state.k = Math.min(8, Math.max(2, +e.target.value || 4));
    e.target.value = state.k;
    recompute();
  });

  const restoreAll = () => {
    state.excluded.clear();
    store.set('rlk:excluded', []);
    recompute();
  };
  $('#reset-excluded').addEventListener('click', restoreAll);
  $('#show-proofs').addEventListener('click', showProofs);
  $('#proof').addEventListener('click', showProofs);

  $('#groups').addEventListener('click', e => {
    if (e.target.closest('[data-restore-all]')) { restoreAll(); return; }
    const restore = e.target.closest('[data-restore]');
    if (restore) {
      state.excluded.delete(restore.dataset.restore);
      store.set('rlk:excluded', [...state.excluded]);
      recompute();
      return;
    }
    const li = e.target.closest('[data-team]');
    if (!li) return;
    const name = li.dataset.team;
    if (state.view === 'kompass') {
      state.excluded.add(name);
      store.set('rlk:excluded', [...state.excluded]);
      recompute();
    } else {
      const m = markers.get(name);
      if (m) { map.setView(m.getLatLng(), Math.max(map.getZoom(), 9)); m.openTooltip(); }
    }
  });

  $('#status').addEventListener('click', e => {
    const name = e.target.dataset.place;
    if (!name) return;
    state.placing = name;
    map.getContainer().style.cursor = 'crosshair';
    renderStatus();
  });

  $('#reset-coords').addEventListener('click', () => {
    state.overrides = {};
    store.set('rlk:coords', {});
    recompute();
  });

  return current;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const escapeAttr = escapeHtml;

// Deep link to the explainer video: #video opens it, #video=40 jumps to second 40
load(initControls()).then(ok => {
  const m = location.hash.match(/^#video(?:=(\d+(?:\.\d+)?))?$/);
  if (ok && m) showExplainer(m[1] ? +m[1] : 0);
  const pm = proofHash(location.hash);
  if (ok && pm) proofsReady.then(() => (pm.video ? showProofVideo(pm.startAt) : showProofs()));
});
