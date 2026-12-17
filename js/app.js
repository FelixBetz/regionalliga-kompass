import { LEAGUES, FIRST_SEASON, seasonLabel, loadSeason, rememberCoords } from './data.js';
import { partition, stats, compassNames, convexHull, capacities } from './algo.js';
import { openExplainer } from './explainer.js';
import { loadRegionBorders } from './borders.js';

const PALETTE = ['#1f4fd1', '#d1392b', '#13875a', '#d58a00', '#7a3fd1', '#0e8fa8', '#c2357a', '#5b5b55'];
const LEAGUE_COLOR = { nord: PALETTE[0], nordost: PALETTE[3], west: PALETTE[1], suedwest: PALETTE[2], bayern: PALETTE[4] };
const CACHE_KEY = y => `rlk:v1:season:${y}`;
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* voll/privat */ } },
};

const $ = sel => document.querySelector(sel);
const fmt = n => Math.round(n).toLocaleString('de-DE');

const state = {
  data: null,
  view: 'kompass',
  k: 4,
  excluded: new Set(store.get('rlk:excluded', [])), // Teamnamen
  overrides: store.get('rlk:coords', {}),          // name -> {lat, lon}
  placing: null,                                    // Teamname, der per Klick gesetzt wird
  result: null,
};

// ---------- Karte ----------
const map = L.map('map', { zoomSnap: 0.25, zoomControl: false }).setView([51.2, 10.4], 6);
L.control.zoom({ position: 'bottomright' }).addTo(map);
// OpenStreetMap ohne API-Key; per CSS in ruhige Grautöne gesetzt (style.css, .leaflet-tile-pane),
// damit die farbigen Staffeln im Vordergrund stehen.
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
}).addTo(map);
new ResizeObserver(() => map.invalidateSize()).observe(map.getContainer());

// Heutige Verbandsgebiete (Regionalliga-Gebiete): leicht gestreifte Flächen unter den
// Staffel-Flächen, Grenzlinien darüber, Marker ganz oben
map.createPane('regions').style.zIndex = 350;
map.getPane('regions').style.pointerEvents = 'none';
map.createPane('borders').style.zIndex = 420;
map.getPane('borders').style.pointerEvents = 'none';
map.createPane('regionLabels').style.zIndex = 450; // über den Staffel-Flächen, unter den Markern
map.getPane('regionLabels').style.pointerEvents = 'none';
const borderLayer = L.layerGroup();
// Beschriftungen bewusst in team-armen Gegenden (Heide, Uckermark, Eifel, Hunsrück, Niederbayern)
const REGION_LABELS = [
  ['Nord', 52.75, 9.75], ['Nordost', 53.15, 13.3], ['West', 50.5, 6.55],
  ['Südwest', 49.85, 7.15], ['Bayern', 48.65, 12.6],
];
// Schräge Streifen je Verband in der Verbandsfarbe (SVG-Muster, von den Karten-Flächen per url(#…) genutzt)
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
      // Flächen: jedes Bundesland in der Farbe seines Verbands, ohne eigene Umrandung
      L.geoJSON(states, {
        pane: 'regions', interactive: false,
        style: f => ({ stroke: false, fillColor: `url(#hatch-${f.properties.region})`, fillOpacity: 1 }),
      }).addTo(borderLayer);
      // Grenzlinien zwischen den Verbänden, mit weißer Kontur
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

// ---------- Laden ----------
function currentSeasonYear() {
  const now = new Date();
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
}

function setStatus(msg, isError = false) {
  const el = $('#status');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

// Reihenfolge: Speicher dieser Sitzung → Browser-Cache → Schnappschuss im Repo → live über die APIs.
// "Neu laden" (force) geht immer live.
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

// Ein Team über die Saisons hinweg wiedererkennen (Name kann leicht variieren, der Artikel nicht).
const teamKey = t => t.title + (/\bII\b/.test(t.name) && !/\bII\b/.test(t.title) ? ' II' : '');

let loadSeq = 0;

async function load(year, { force = false, fit = true } = {}) {
  const seq = ++loadSeq; // nur der zuletzt angestoßene Ladevorgang wird angezeigt
  if (!memo.has(year)) setStatus('Daten werden geladen …');
  let data;
  try {
    data = await getSeason(year, { force });
  } catch (err) {
    if (seq === loadSeq) setStatus(`Laden fehlgeschlagen: ${err.message}`, true);
    return false;
  }
  // Zu- und Abgänge gegenüber der Vorsaison (nur aus Cache/Schnappschuss, keine Extra-Abfrage)
  const prev = year > FIRST_SEASON ? await getSeason(year - 1, { liveOk: false }) : null;
  if (seq !== loadSeq) return false;
  state.data = data;
  // Ist die Vorsaison lückenhaft (ältere Wikipedia-Seiten), wären die Zu-/Abgänge falsch: dann weglassen.
  const prevComplete = prev && !(prev.warnings || []).length && prev.teams.length >= 0.85 * data.teams.length;
  if (prevComplete) {
    const prevKeys = new Set(prev.teams.map(teamKey));
    const nowKeys = new Set(data.teams.map(teamKey));
    state.changes = {
      prevYear: year - 1,
      added: new Set(data.teams.filter(t => !prevKeys.has(teamKey(t))).map(t => t.name)),
      gone: prev.teams.filter(t => !nowKeys.has(teamKey(t))),
    };
  } else {
    state.changes = null;
  }
  $('#season').value = year;
  syncScrubber(year);
  recompute({ fit });
  return true;
}

// Teams mit aktuellen Koordinaten (inkl. eigener Korrekturen)
function placedTeams() {
  return state.data.teams.map(t => {
    const o = state.overrides[t.name];
    return o ? { ...t, lat: o.lat, lon: o.lon, manual: true } : t;
  });
}

// ---------- Berechnung ----------
function recompute({ fit = false } = {}) {
  if (!state.data) return;
  const all = placedTeams();
  const located = all.filter(t => Number.isFinite(t.lat));
  const missing = all.filter(t => !Number.isFinite(t.lat));

  // Heute: echte Ligazugehörigkeit
  const leagueIdx = Object.fromEntries(LEAGUES.map((l, i) => [l.key, i]));
  const ist = stats(located, located.map(t => leagueIdx[t.league]), LEAGUES.length);
  ist.names = LEAGUES.map(l => l.name);
  ist.colors = LEAGUES.map(l => LEAGUE_COLOR[l.key]);

  // Algorithmus
  const pool = located.filter(t => !state.excluded.has(t.name));
  const k = Math.min(state.k, Math.max(1, pool.length));
  const { assign } = partition(pool, { k });
  const algo = stats(pool, assign, k);
  algo.names = compassNames(algo.groups);
  algo.colors = groupColors(algo.names);
  // Staffeln von Nord nach Süd sortiert anzeigen
  algo.order = algo.groups.map((_, g) => g)
    .sort((a, b) => (algo.groups[b].centroid?.lat ?? 0) - (algo.groups[a].centroid?.lat ?? 0));
  ist.order = LEAGUES.map((_, i) => i);

  state.result = { all, located, missing, pool, assign, ist, algo, k };
  $('#sizes').textContent = pool.length ? `je ${[...new Set(capacities(pool.length, k))].join('–')} Teams (${pool.length} gesamt)` : '';
  render({ fit });
}

// Farben stabil nach Himmelsrichtung (bei 4 Staffeln), sonst nach Index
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

// ---------- Darstellung ----------
function render({ fit }) {
  const r = state.result;
  const isAlgo = state.view === 'kompass';
  const view = isAlgo ? r.algo : r.ist;
  const teams = isAlgo ? r.pool : r.located;
  const groupOf = isAlgo ? r.assign : r.located.map(t => LEAGUES.findIndex(l => l.key === t.league));
  const algoGroupByName = new Map(r.pool.map((t, i) => [t.name, i]));

  // Flächen
  hullLayer.clearLayers();
  view.groups.forEach((g, gi) => {
    const hull = convexHull(g.members.map(i => teams[i]));
    if (hull.length >= 3) {
      L.polygon(hull.map(p => [p.lat, p.lon]), {
        color: view.colors[gi], weight: 1.5, opacity: 0.7, fillOpacity: 0.08, interactive: false,
      }).addTo(hullLayer);
    }
  });

  // Marker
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
    const icon = L.divIcon({
      className: '',
      html: `<div class="team-marker${excluded && isAlgo ? ' excluded' : ''}${t.manual ? ' manual' : ''}${
        state.changes && state.changes.added.has(t.name) ? ' new' : ''}" style="--c:${color}"></div>`,
      iconSize: [14, 14], iconAnchor: [7, 7],
    });
    const m = L.marker([t.lat, t.lon], { icon, draggable: true, keyboard: false, title: t.name });
    const leagueName = LEAGUES.find(l => l.key === t.league)?.name ?? '';
    m.bindTooltip(
      `<strong>${escapeHtml(t.name)}</strong><br>` +
      `Heute: ${escapeHtml(leagueName)}<br>` +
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

  // Teams, die gegenüber der Vorsaison nicht mehr dabei sind, als gestrichelte "Geister"
  for (const t of state.changes ? state.changes.gone : []) {
    const o = state.overrides[t.name];
    const pos = o || (Number.isFinite(t.lat) ? t : null);
    if (!pos) continue;
    L.marker([pos.lat, pos.lon], {
      icon: L.divIcon({ className: '', html: '<div class="team-marker ghost"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }),
      keyboard: false, title: t.name, zIndexOffset: -1000,
    }).bindTooltip(`<strong>${escapeHtml(t.name)}</strong><br>${seasonLabel(state.changes.prevYear)} noch dabei, jetzt nicht mehr`,
      { direction: 'top', offset: [0, -6] }).addTo(markerLayer);
  }

  if (fit && r.located.length) {
    map.fitBounds(L.latLngBounds(r.located.map(t => [t.lat, t.lon])), { padding: [30, 30] });
  }

  renderChanges();
  renderCompare();
  renderGroups(view, teams, isAlgo);
  renderStatus();
}

function renderChanges() {
  const c = state.changes;
  const el = $('#changes');
  if (!c) { el.innerHTML = ''; return; }
  const added = [...c.added].sort((a, b) => a.localeCompare(b, 'de'));
  const gone = c.gone.map(t => t.name).sort((a, b) => a.localeCompare(b, 'de'));
  const open = new Set([...el.querySelectorAll('details[open]')].map(d => d.dataset.kind));
  const chip = (kind, sign, label, list) => `
    <details class="chg pop ${kind}" data-kind="${kind}"${open.has(kind) ? ' open' : ''}>
      <summary title="${label} gegenüber ${seasonLabel(c.prevYear)}">${sign}${list.length} ${kind === 'in' ? 'neu' : 'weg'}</summary>
      <div class="pop-panel"><h3>${label} gegenüber ${seasonLabel(c.prevYear)}</h3>
        <ul>${list.map(n => `<li>${escapeHtml(n)}</li>`).join('') || '<li>–</li>'}</ul></div>
    </details>`;
  el.innerHTML = chip('in', '+', 'Neu dabei', added) + chip('out', '−', 'Nicht mehr dabei', gone);
}

// ---------- Zeitreise ----------
const anim = { playing: false, timer: null, token: 0 };

function animYears() {
  const cur = +$('#season').options[0].value;
  // Vor 2017/18 sind die Wikipedia-Seiten anders aufgebaut und die Teamlisten teils lückenhaft,
  // deshalb höchstens 10 Saisons in der Zeitreise.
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

  // Erst alle Saisons laden, damit die Animation danach flüssig läuft.
  const available = [];
  for (const [i, y] of years.entries()) {
    setStatus(`Zeitreise: ${seasonLabel(y)} wird geladen (${i + 1}/${years.length}) …`);
    try { await getSeason(y); available.push(y); } catch { /* Saison fehlt, wird übersprungen */ }
    if (token !== anim.token) return;
  }
  if (!available.length) { setPlaying(false); setStatus('Keine Saison im Zeitraum verfügbar.', true); return; }

  // Karte einmal auf alle Teams aller Saisons einpassen
  const pts = available.flatMap(y => memo.get(y).teams.filter(t => Number.isFinite(t.lat)).map(t => [t.lat, t.lon]));
  map.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });

  // Am Ende gestoppt? Dann von vorn, sonst ab der aktuell gewählten Saison weiter.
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
  // Große Zahl: Algorithmus. Darunter: heutiger Wert und Abweichung.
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
  const added = state.changes ? state.changes.added : new Set();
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
        <p class="names">${members.map(i => `<span data-team="${escapeAttr(teams[i].name)}"${added.has(teams[i].name) ? ' class="newteam"' : ''}
          title="${isAlgo ? 'Klicken: aus der Berechnung nehmen' : 'Klicken: auf der Karte zeigen'}">${escapeHtml(teams[i].name)}</span>`).join(' <i>·</i> ')}</p>
      </article>`;
  }).join('');

  const excluded = isAlgo ? [...state.excluded].filter(n => state.result.located.some(t => t.name === n)) : [];
  $('#groups').innerHTML = html + (excluded.length ? `
    <div class="excluded-box">Nicht berücksichtigt (klicken zum Zurückholen):
      ${excluded.map(n => `<span data-restore="${escapeAttr(n)}"><button type="button">${escapeHtml(n)}</button></span>`).join(', ')}
    </div>` : '');
}

function renderStatus() {
  const { missing } = state.result;
  const { warnings = [], loadedAt } = state.data;
  $('.season-badge').title = `Datenstand ${new Date(loadedAt).toLocaleDateString('de-DE')}`;
  const el = $('#status');
  // Im Normalfall bleibt die Statuszeile leer; sie zeigt nur Hinweise und Fehler.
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

  // Offene Popover schließen, wenn außerhalb geklickt wird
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

  $('#groups').addEventListener('click', e => {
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

// Direktlink zum Erklärvideo: #video öffnet es, #video=40 springt an Sekunde 40
load(initControls()).then(ok => {
  const m = location.hash.match(/^#video(?:=(\d+(?:\.\d+)?))?$/);
  if (ok && m) showExplainer(m[1] ? +m[1] : 0);
});
