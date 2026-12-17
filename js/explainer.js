// Erklärvideo: zeigt mit den echten Teams der gewählten Saison, was der Algorithmus rechnet.
// Alles wird auf ein Canvas gezeichnet.
import { partition, stats, compassNames, convexHull } from './algo.js';

const W = 1280, H = 720;
const MAP = { x: 24, y: 24, w: 780, h: 590 };      // Kartenfläche
const PANEL = { x: 836, y: 40, w: 410 };            // Textspalte rechts
const FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = '#17171a', MUTED = '#6e6e76', FAINT = '#b9b9b4', BG = '#f4f4f2';
const CITIES = [
  ['Hamburg', 53.55, 9.99], ['Berlin', 52.52, 13.40], ['München', 48.14, 11.58], ['Köln', 50.94, 6.96],
  ['Frankfurt', 50.11, 8.68], ['Leipzig', 51.34, 12.37], ['Stuttgart', 48.78, 9.18], ['Hannover', 52.37, 9.73],
  ['Nürnberg', 49.45, 11.08], ['Dortmund', 51.51, 7.47], ['Bremen', 53.08, 8.80], ['Dresden', 51.05, 13.74],
];
const WORDS = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'];

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const km = v => `${Math.round(v).toLocaleString('de-DE')} km`;
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * @param opts.teams      Teams mit lat/lon (wie in der Berechnung)
 * @param opts.k          Anzahl Staffeln
 * @param opts.season     Saison-Bezeichnung, z. B. "2026/27"
 * @param opts.colorsFor  (namen) => Farben je Staffel, wie in der App
 * @param opts.istAvgTrip Ø Auswärtsfahrt heute (zum Vergleich)
 */
export function openExplainer(opts) {
  const model = buildModel(opts);
  const scenes = buildScenes(model);
  const total = scenes.reduce((s, sc) => s + sc.dur, 0);
  let start = 0;
  for (const sc of scenes) { sc.start = start; start += sc.dur; }

  // ---------- DOM ----------
  const root = document.createElement('div');
  root.className = 'xp-backdrop';
  root.innerHTML = `
    <div class="xp" role="dialog" aria-modal="true" aria-label="Erklärvideo zum Algorithmus">
      <header class="xp-head">
        <div><h2>So funktioniert der Algorithmus</h2><p>Mit den echten Teams der Saison ${opts.season}</p></div>
        <div class="xp-actions">
          <button type="button" class="btn icon" data-act="close" aria-label="Schließen">
            <svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>
      </header>
      <canvas width="${W}" height="${H}"></canvas>
      <div class="xp-controls">
        <button type="button" class="play" data-act="play" aria-label="Abspielen" aria-pressed="false">
          <svg class="i-play" viewBox="0 0 24 24" width="18" height="18"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
          <svg class="i-pause" viewBox="0 0 24 24" width="18" height="18"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>
        </button>
        <span class="xp-time">0:00 / ${mmss(total)}</span>
        <div class="xp-bar">${scenes.map((sc, i) => `
          <button type="button" class="xp-seg" data-i="${i}" style="flex:${sc.dur}" title="${sc.kicker}: ${sc.title}">
            <span class="xp-fill"></span><span class="xp-label">${sc.short}</span></button>`).join('')}
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const playBtn = root.querySelector('[data-act=play]');
  const timeEl = root.querySelector('.xp-time');
  const segs = [...root.querySelectorAll('.xp-seg')];

  let t = 0, playing = false, last = 0, raf = 0;

  const setPlaying = on => {
    playing = on;
    playBtn.setAttribute('aria-pressed', on);
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Abspielen');
    last = performance.now();
  };

  const frame = now => {
    if (playing) {
      t += (now - last) / 1000;
      last = now;
      if (t >= total) { t = total; setPlaying(false); }
    }
    draw();
    raf = requestAnimationFrame(frame);
  };

  function draw() {
    const i = scenes.findIndex(s => t < s.start + s.dur);
    const sc = scenes[i === -1 ? scenes.length - 1 : i];
    const p = clamp((t - sc.start) / sc.dur);
    ctx.save();
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    sc.draw(ctx, p);
    drawPanel(ctx, sc, p, scenes.indexOf(sc), scenes.length);
    drawCaption(ctx, typeof sc.caption === 'function' ? sc.caption(p) : sc.caption, p);
    ctx.restore();
    // Fortschritt
    segs.forEach((el, j) => {
      const s = scenes[j];
      el.querySelector('.xp-fill').style.width = `${clamp((t - s.start) / s.dur) * 100}%`;
      el.classList.toggle('on', s === sc);
    });
    timeEl.textContent = `${mmss(t)} / ${mmss(total)}`;
  }

  const close = () => {
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown', onKey);
    root.remove();
  };
  const onKey = e => {
    if (e.key === 'Escape') close();
    if (e.key === ' ') { e.preventDefault(); if (t >= total) t = 0; setPlaying(!playing); }
  };
  document.addEventListener('keydown', onKey);

  root.addEventListener('click', e => {
    if (e.target === root) return close();
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'close') return close();
    if (act === 'play') { if (t >= total) t = 0; setPlaying(!playing); }
    const s = e.target.closest('.xp-seg');
    if (s) {
      const sc = scenes[+s.dataset.i];
      const r = s.getBoundingClientRect();
      t = sc.start + clamp((e.clientX - r.left) / r.width) * sc.dur;
      draw();
    }
  });

  // Startzeit aus dem Link (#video=40); dann pausiert an dieser Stelle
  if (opts.startAt > 0) { t = Math.min(total, opts.startAt); setPlaying(false); } else setPlaying(true);
  raf = requestAnimationFrame(frame);
  draw();
  playBtn.focus();
}

// ---------- Daten für das Video ----------
function buildModel({ teams, k, season, colorsFor, istAvgTrip }) {
  const n = teams.length;
  const res = partition(teams, { k, trace: true });
  const { runs, best, D, caps } = res.trace;
  const run = runs[best];
  const final = res.assign;
  const st = stats(teams, final, k);
  const names = compassNames(st.groups);
  const colors = colorsFor(names);

  // Projektion lon/lat → Canvas (flächentreu genug für Deutschland)
  const lat0 = teams.reduce((s, t) => s + t.lat, 0) / n;
  const kx = Math.cos(lat0 * Math.PI / 180);
  const xs = teams.map(t => t.lon * kx), ys = teams.map(t => t.lat);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = 46;
  const scale = Math.min((MAP.w - 2 * pad) / (maxX - minX), (MAP.h - 2 * pad) / (maxY - minY));
  const ox = MAP.x + (MAP.w - (maxX - minX) * scale) / 2, oy = MAP.y + (MAP.h - (maxY - minY) * scale) / 2;
  const proj = (lat, lon) => [ox + (lon * kx - minX) * scale, oy + (maxY - lat) * scale];
  const pts = teams.map(t => proj(t.lat, t.lon));

  // Tauschschritte nachspielen: Zuordnung und Gesamtstrecke nach jedem Tausch
  const pairCost = a => { let c = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (a[i] === a[j]) c += D[i * n + j]; return c; };
  const rowSum = (a, i, g) => { let s = 0; for (let m = 0; m < n; m++) if (m !== i && a[m] === g) s += D[i * n + m]; return s; };
  const snaps = [Int32Array.from(run.startAssign)];
  const costs = [pairCost(run.startAssign)];
  const savings = [0];
  {
    const a = Int32Array.from(run.startAssign);
    let c = costs[0];
    for (const [i, j] of run.swaps) {
      const ga = a[i], gb = a[j], dij = D[i * n + j];
      const delta = (rowSum(a, i, gb) - dij) - rowSum(a, i, ga) + (rowSum(a, j, ga) - dij) - rowSum(a, j, gb);
      a[i] = gb; a[j] = ga; c += delta;
      snaps.push(Int32Array.from(a)); costs.push(c); savings.push(-delta);
    }
  }

  // Beispielteam für "das Ziel": das Team nahe der Mitte
  const cx = teams.reduce((s, t) => s + t.lat, 0) / n, cy = teams.reduce((s, t) => s + t.lon, 0) / n;
  let example = 0, bestD = Infinity;
  teams.forEach((t, i) => { const d = (t.lat - cx) ** 2 + ((t.lon - cy) * kx) ** 2; if (d < bestD) { bestD = d; example = i; } });

  return {
    teams, n, k, D, caps, run, runs, best, final, st, names, colors, proj, pts,
    snaps, costs, savings, example, season, istAvgTrip,
    cities: CITIES.map(([name, lat, lon]) => ({ name, xy: proj(lat, lon) })),
  };
}

// ---------- Szenen ----------
function buildScenes(m) {
  const { n, k, pts, colors, final, st, names, run, caps, teams, D } = m;
  const capTxt = [...new Set(caps)].sort((a, b) => b - a).join(' bzw. ');
  const startCenters = run.iters[0].centers;
  const sw = m.run.swaps.length;

  return [
    {
      kicker: 'Einführung', short: 'Teams', title: 'Alle Teams auf der Karte', dur: 6,
      caption: `Saison ${m.season}: ${n} Regionalliga-Teams. Jedes ist ein Punkt an seiner Spielstätte.`,
      draw(ctx, p) {
        drawMap(ctx, m);
        const order = [...teams.keys()].sort((a, b) => pts[a][0] - pts[b][0]);
        order.forEach((i, r) => {
          const a = seg(p, 0.05 + 0.6 * r / n, 0.15 + 0.6 * r / n);
          if (a > 0) dot(ctx, pts[i], INK, 5.5 * ease(a), a);
        });
      },
      panel: p => [['big', `${Math.round(n * seg(p, 0.05, 0.75))}`], ['small', 'Teams in fünf Regionalligen'],
        ['text', `Der Algorithmus soll sie in ${WORDS[k] || k} gleich große Staffeln aufteilen, so dass die Reisewege möglichst kurz sind.`]],
    },
    {
      kicker: 'Das Ziel', short: 'Ziel', title: 'Möglichst wenig Kilometer', dur: 9,
      caption: 'Jedes Team fährt einmal zu jedem Gegner seiner Staffel, hin und zurück. Die Summe all dieser Fahrten soll so klein wie möglich sein.',
      draw(ctx, p) {
        drawMap(ctx, m);
        const e = m.example;
        const mates = [...teams.keys()].filter(i => i !== e && final[i] === final[e]);
        mates.forEach((i, r) => {
          const a = seg(p, 0.1 + 0.5 * r / mates.length, 0.2 + 0.5 * r / mates.length);
          if (a > 0) line(ctx, pts[e], lerp2(pts[e], pts[i], ease(a)), 'rgba(23,23,26,.45)', 1.4);
        });
        teams.forEach((_, i) => dot(ctx, pts[i], i === e || mates.includes(i) ? INK : FAINT, 5));
        ring(ctx, pts[e], INK, 11 + 3 * Math.sin(p * 12));
        label(ctx, pts[e], teams[e].name);
      },
      panel: p => {
        const e = m.example;
        const mates = [...teams.keys()].filter(i => i !== e && final[i] === final[e]);
        const sum = mates.reduce((s, i) => s + 2 * D[e * n + i], 0);
        return [['small', `Beispiel: ${teams[e].name}`], ['big', km(sum * ease(seg(p, 0.1, 0.75)))],
          ['small', `für ${mates.length} Auswärtsspiele, je hin und zurück (Luftlinie)`],
          ['text', 'Diese Rechnung macht der Algorithmus für jedes Team. Kleinste Gesamtsumme = beste Einteilung.']];
      },
    },
    {
      kicker: 'Schritt 1', short: 'Start', title: 'Startpunkte wählen', dur: 8,
      caption: `Zuerst ${WORDS[k] || k} Startpunkte: Der erste ist ein zufälliges Team, jeder weitere liegt bevorzugt weit weg von den bisherigen (k-means++).`,
      draw(ctx, p) {
        drawMap(ctx, m);
        teams.forEach((_, i) => dot(ctx, pts[i], FAINT, 5));
        run.picks.forEach((i, g) => {
          const a = seg(p, 0.08 + 0.8 * g / k, 0.18 + 0.8 * g / k);
          if (a <= 0) return;
          const r = 60 * (1 - ease(a)) + 12;
          ring(ctx, pts[i], colors[g], r, 1 - ease(a) * 0.3);
          dot(ctx, pts[i], colors[g], 7);
          label(ctx, pts[i], teams[i].name, colors[g]);
        });
      },
      panel: p => [['small', 'Startpunkte'], ...run.picks.map((i, g) =>
        ['item', `${g + 1}. ${teams[i].name}`, colors[g], seg(p, 0.08 + 0.8 * g / k, 0.18 + 0.8 * g / k) > 0])],
    },
    {
      kicker: 'Schritt 2', short: 'Zuordnen', title: 'Zum nächsten Startpunkt', dur: 10,
      caption: `Jedes Team kommt zum nächstgelegenen Startpunkt. Aber jede Staffel hat nur ${capTxt} Plätze: Ist sie voll, geht das Team zum nächsten freien.`,
      draw(ctx, p) {
        drawMap(ctx, m);
        const it = run.iters[0];
        const shown = Math.floor(it.order.length * ease(seg(p, 0.05, 0.85)));
        const done = new Set(it.order.slice(0, shown));
        teams.forEach((_, i) => dot(ctx, pts[i], done.has(i) ? colors[it.assign[i]] : FAINT, 5));
        if (shown > 0 && shown < n) {
          const i = it.order[shown - 1];
          line(ctx, pts[i], m.proj(it.centers[it.assign[i]].lat, it.centers[it.assign[i]].lon), colors[it.assign[i]], 2);
        }
        startCenters.forEach((c, g) => cross(ctx, m.proj(c.lat, c.lon), colors[g]));
      },
      panel: p => {
        const it = run.iters[0];
        const shown = Math.floor(it.order.length * ease(seg(p, 0.05, 0.85)));
        const fill = new Array(k).fill(0);
        it.order.slice(0, shown).forEach(i => fill[it.assign[i]]++);
        return [['small', 'Belegte Plätze je Staffel'], ...fill.map((f, g) => ['bar', `Staffel ${g + 1}`, f / caps[g], colors[g], `${f} / ${caps[g]}`])];
      },
    },
    {
      kicker: 'Schritt 2', short: 'Mitte', title: 'Mittelpunkte verschieben', dur: 8,
      caption: 'Dann wandert jeder Startpunkt in die Mitte seiner Teams und alle werden neu zugeordnet. Das wiederholt sich acht Mal.',
      draw(ctx, p) {
        drawMap(ctx, m);
        const its = run.iters;
        const f = ease(seg(p, 0.05, 0.9)) * (its.length - 1);
        const a = Math.min(its.length - 1, Math.floor(f)), b = Math.min(its.length - 1, a + 1), u = f - a;
        const asg = (u > 0.5 ? its[b] : its[a]).assign;
        drawHulls(ctx, m, asg, 0.10);
        teams.forEach((_, i) => dot(ctx, pts[i], colors[asg[i]], 5));
        for (let g = 0; g < k; g++) {
          const ca = its[a].centers[g], cb = its[b].centers[g];
          cross(ctx, m.proj(ca.lat + (cb.lat - ca.lat) * u, ca.lon + (cb.lon - ca.lon) * u), colors[g]);
        }
      },
      panel: p => [['small', 'Runde'], ['big', `${1 + Math.min(run.iters.length - 1, Math.floor(ease(seg(p, 0.05, 0.9)) * (run.iters.length - 1)))} / ${run.iters.length}`],
        ['text', 'Das ist k-means mit Platzgrenze: Die Staffeln werden kompakt und bleiben gleich groß.']],
    },
    {
      kicker: 'Schritt 3', short: 'Tauschen', title: 'Teams tauschen', dur: 14,
      caption: sw
        ? 'Jetzt prüft der Algorithmus alle Paare aus verschiedenen Staffeln. Sinkt die Gesamtstrecke durch einen Tausch, wird getauscht, bis kein Tausch mehr hilft.'
        : 'Jetzt prüft der Algorithmus alle Paare aus verschiedenen Staffeln. Hier war die Einteilung schon so gut, dass kein Tausch mehr half.',
      draw(ctx, p) {
        drawMap(ctx, m);
        const s = Math.min(sw, Math.floor(sw * seg(p, 0.06, 0.9)));
        const asg = m.snaps[s];
        drawHulls(ctx, m, asg, 0.10);
        teams.forEach((_, i) => dot(ctx, pts[i], colors[asg[i]], 5));
        if (s > 0 && s <= sw && p < 0.93) {
          const [i, j] = run.swaps[s - 1];
          ring(ctx, pts[i], INK, 11); ring(ctx, pts[j], INK, 11);
          arc(ctx, pts[i], pts[j]);
        }
      },
      panel: p => {
        const s = Math.min(sw, Math.floor(sw * seg(p, 0.06, 0.9)));
        const out = [['small', 'Reise-km aller Teams pro Saison'], ['big', km(4 * m.costs[s])],
          ['chart', m.costs.map(c => 4 * c), s]];
        if (sw) out.push(['small', `Tausch ${s} von ${sw}`]);
        if (s > 0 && s <= sw) {
          const [i, j] = run.swaps[s - 1];
          out.push(['text', `${teams[i].name} ⇄ ${teams[j].name}: −${km(4 * m.savings[s])}`]);
        }
        return out;
      },
    },
    {
      kicker: 'Schritt 4', short: 'Durchläufe', title: '60 Durchläufe, der beste gewinnt', dur: 8,
      caption: `Weil das Ergebnis von den Startpunkten abhängt, läuft alles ${m.runs.length}-mal mit anderen Startpunkten. Die Einteilung mit der kürzesten Gesamtstrecke gewinnt.`,
      draw(ctx, p) {
        card(ctx);
        const costs = m.runs.map(r => 4 * r.cost);
        const lo = Math.min(...costs), hi = Math.max(...costs);
        const base = lo - (hi - lo) * 0.25 - 1;
        const x0 = MAP.x + 60, x1 = MAP.x + MAP.w - 30, y0 = MAP.y + 70, y1 = MAP.y + MAP.h - 70;
        const bw = (x1 - x0) / costs.length;
        const shown = Math.floor(costs.length * ease(seg(p, 0.05, 0.75)));
        ctx.font = `13px ${FONT}`; ctx.fillStyle = MUTED; ctx.textAlign = 'left';
        ctx.fillText('Gesamte Reise-km je Durchlauf (kürzer ist besser)', x0, y0 - 24);
        for (let r = 0; r < shown; r++) {
          const h = (y1 - y0) * (costs[r] - base) / (hi - base);
          const isBest = r === m.best && p > 0.78;
          ctx.fillStyle = isBest ? INK : '#cfcfca';
          roundRect(ctx, x0 + r * bw + 1, y1 - h, Math.max(2, bw - 2), h, 2);
          ctx.fill();
        }
        if (p > 0.78) {
          const h = (y1 - y0) * (costs[m.best] - base) / (hi - base);
          ctx.fillStyle = INK; ctx.font = `600 14px ${FONT}`; ctx.textAlign = 'center';
          ctx.fillText(`bester: Nr. ${m.best + 1}`, clamp(x0 + (m.best + 0.5) * bw, x0 + 60, x1 - 60), y1 - h - 12);
        }
        ctx.strokeStyle = '#e6e6e3'; ctx.beginPath(); ctx.moveTo(x0, y1 + 0.5); ctx.lineTo(x1, y1 + 0.5); ctx.stroke();
      },
      panel: () => {
        const costs = m.runs.map(r => 4 * r.cost);
        return [['small', 'Bester Durchlauf'], ['big', km(Math.min(...costs))],
          ['small', `schlechtester: ${km(Math.max(...costs))}`],
          ['text', 'Das Ergebnis ist immer gleich, weil der Zufall einen festen Startwert hat.']];
      },
    },
    {
      kicker: 'Ergebnis', short: 'Ergebnis', title: 'Staffeln benennen', dur: 9,
      caption: 'Zum Schluss bekommt jede Staffel den Namen der Himmelsrichtung, in der sie liegt. Die ganze Rechnung dauert unter einer Sekunde.',
      draw(ctx, p) {
        drawMap(ctx, m);
        drawHulls(ctx, m, final, 0.14 * ease(seg(p, 0, 0.4)));
        teams.forEach((_, i) => dot(ctx, pts[i], colors[final[i]], 5));
        st.groups.forEach((g, gi) => {
          const a = ease(seg(p, 0.25 + 0.12 * gi, 0.45 + 0.12 * gi));
          if (!a || !g.centroid) return;
          const xy = m.proj(g.centroid.lat, g.centroid.lon);
          pill(ctx, xy, names[gi], a, colors[gi]);
        });
        compass(ctx, [MAP.x + MAP.w - 56, MAP.y + 62], ease(seg(p, 0.1, 0.5)));
      },
      panel: () => {
        const out = [['small', 'Ø Strecke pro Auswärtsfahrt'], ['big', km(st.avgTrip)]];
        if (m.istAvgTrip) out.push(['small', `heute mit fünf Regionalligen: ${km(m.istAvgTrip)}`]);
        st.groups.forEach((g, gi) => out.push(['item', `${names[gi]}: ${g.members.length} Teams, Ø ${km(g.avgKm)} pro Saison`, colors[gi], true]));
        return out;
      },
    },
  ];
}

// ---------- Zeichnen ----------
function card(ctx) {
  ctx.save();
  ctx.shadowColor = 'rgba(20,20,30,.08)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fff';
  roundRect(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 16); ctx.fill();
  ctx.restore();
}

function drawMap(ctx, m) {
  card(ctx);
  ctx.save();
  roundRect(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 16); ctx.clip();
  // feines Raster als Orientierung
  ctx.strokeStyle = '#f0f0ed'; ctx.lineWidth = 1;
  for (let x = MAP.x; x < MAP.x + MAP.w; x += 40) { ctx.beginPath(); ctx.moveTo(x + 0.5, MAP.y); ctx.lineTo(x + 0.5, MAP.y + MAP.h); ctx.stroke(); }
  for (let y = MAP.y; y < MAP.y + MAP.h; y += 40) { ctx.beginPath(); ctx.moveTo(MAP.x, y + 0.5); ctx.lineTo(MAP.x + MAP.w, y + 0.5); ctx.stroke(); }
  ctx.font = `12px ${FONT}`; ctx.fillStyle = '#a9a9a3'; ctx.textAlign = 'left';
  for (const c of m.cities) {
    ctx.beginPath(); ctx.arc(c.xy[0], c.xy[1], 2, 0, 7); ctx.fill();
    ctx.fillText(c.name, c.xy[0] + 5, c.xy[1] - 4);
  }
  ctx.restore();
}

function drawHulls(ctx, m, asg, alpha) {
  if (alpha <= 0) return;
  for (let g = 0; g < m.k; g++) {
    const members = m.teams.map((t, i) => ({ lat: t.lat, lon: t.lon, i })).filter(x => asg[x.i] === g);
    const hull = convexHull(members);
    if (hull.length < 3) continue;
    ctx.beginPath();
    hull.forEach((h, idx) => { const [x, y] = m.pts[h.i]; idx ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.closePath();
    ctx.globalAlpha = alpha; ctx.fillStyle = m.colors[g]; ctx.fill();
    ctx.globalAlpha = Math.min(1, alpha * 5); ctx.strokeStyle = m.colors[g]; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function dot(ctx, [x, y], color, r, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.arc(x, y, r + 1.6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = color; ctx.fill();
  ctx.globalAlpha = 1;
}
function ring(ctx, [x, y], color, r, alpha = 1) {
  ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
}
function cross(ctx, [x, y], color) {
  ctx.save();
  ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
  for (const w of [5, 3]) {
    ctx.lineWidth = w; ctx.strokeStyle = w === 5 ? '#fff' : color;
    ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke();
  }
  ctx.restore();
}
function line(ctx, a, b, color, w) { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
function arc(ctx, a, b) {
  const mid = lerp2(a, b, 0.5), dx = b[0] - a[0], dy = b[1] - a[1];
  const c = [mid[0] - dy * 0.25, mid[1] + dx * 0.25];
  ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...c, ...b);
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
}
function label(ctx, [x, y], text, color = INK, below = false) {
  ctx.font = `600 13px ${FONT}`; ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 14, yy = below ? y + 30 : y - 22;
  ctx.fillStyle = 'rgba(255,255,255,.92)'; roundRect(ctx, x - w / 2, yy - 15, w, 22, 6); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, x, yy + 1);
}
function pill(ctx, [x, y], text, alpha, color = INK) {
  ctx.globalAlpha = alpha;
  ctx.font = `700 18px ${FONT}`; ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 24;
  ctx.fillStyle = color; roundRect(ctx, x - w / 2, y - 17, w, 34, 17); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(text, x, y + 6);
  ctx.globalAlpha = 1;
}
function compass(ctx, [x, y], a) {
  if (!a) return;
  ctx.globalAlpha = a;
  ctx.beginPath(); ctx.arc(x, y, 30, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#e6e6e3'; ctx.stroke();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x + 6, y); ctx.lineTo(x - 6, y); ctx.fill();
  ctx.fillStyle = FAINT; ctx.beginPath(); ctx.moveTo(x, y + 22); ctx.lineTo(x + 6, y); ctx.lineTo(x - 6, y); ctx.fill();
  ctx.font = `700 11px ${FONT}`; ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText('N', x, y - 34 + 0);
  ctx.globalAlpha = 1;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const lerp2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

function drawPanel(ctx, sc, p, idx, count) {
  let y = PANEL.y;
  const x = PANEL.x, w = PANEL.w;
  ctx.textAlign = 'left';
  ctx.font = `600 13px ${FONT}`; ctx.fillStyle = MUTED;
  ctx.fillText(`${sc.kicker.toUpperCase()}  ·  ${idx + 1}/${count}`, x, y + 12);
  y += 26;
  ctx.font = `700 30px ${FONT}`; ctx.fillStyle = INK;
  y = wrap(ctx, sc.title, x, y + 30, w, 36) + 22;
  for (const row of sc.panel(p)) {
    const [kind] = row;
    if (kind === 'big') { ctx.font = `700 44px ${FONT}`; ctx.fillStyle = INK; ctx.fillText(row[1], x, y + 40); y += 56; }
    if (kind === 'small') { ctx.font = `14px ${FONT}`; ctx.fillStyle = MUTED; y = wrap(ctx, row[1], x, y + 16, w, 20) + 10; }
    if (kind === 'text') { ctx.font = `16px ${FONT}`; ctx.fillStyle = INK; y = wrap(ctx, row[1], x, y + 18, w, 23) + 14; }
    if (kind === 'item') {
      const [, text, color, on] = row;
      ctx.globalAlpha = on ? 1 : 0.25;
      ctx.beginPath(); ctx.arc(x + 6, y + 11, 6, 0, 7); ctx.fillStyle = color; ctx.fill();
      ctx.font = `15px ${FONT}`; ctx.fillStyle = INK; y = wrap(ctx, text, x + 22, y + 16, w - 22, 21) + 12;
      ctx.globalAlpha = 1;
    }
    if (kind === 'bar') {
      const [, text, frac, color, val] = row;
      ctx.font = `14px ${FONT}`; ctx.fillStyle = INK; ctx.fillText(text, x, y + 14);
      ctx.textAlign = 'right'; ctx.fillStyle = MUTED; ctx.fillText(val, x + w, y + 14); ctx.textAlign = 'left';
      ctx.fillStyle = '#e6e6e3'; roundRect(ctx, x, y + 22, w, 10, 5); ctx.fill();
      ctx.fillStyle = color; roundRect(ctx, x, y + 22, Math.max(10, w * frac), 10, 5); ctx.fill();
      y += 46;
    }
    if (kind === 'chart') {
      const [, values, upto] = row;
      const h = 90, lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
      ctx.fillStyle = '#fff'; roundRect(ctx, x, y, w, h + 16, 10); ctx.fill();
      ctx.beginPath();
      values.forEach((v, i) => {
        if (i > upto) return;
        const px = x + 10 + (w - 20) * (values.length > 1 ? i / (values.length - 1) : 0);
        const py = y + 8 + h * (1 - (v - lo) / span) * 0.9;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      });
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      y += h + 30;
    }
  }
}

function drawCaption(ctx, text, p) {
  const a = Math.min(seg(p, 0, 0.04), 1 - seg(p, 0.97, 1)) || 0;
  ctx.globalAlpha = Math.max(a, 0.001);
  ctx.font = `500 19px ${FONT}`;
  const lines = wrapLines(ctx, text, MAP.w + 380);
  const lh = 26, h = lines.length * lh + 20;
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 40;
  const x = W / 2 - w / 2, y = H - h - 14;
  ctx.fillStyle = 'rgba(23,23,26,.86)'; roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 10 + lh * (i + 0.75)));
  ctx.globalAlpha = 1;
}

function wrapLines(ctx, text, maxW) {
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const wd of words) {
    const test = cur ? `${cur} ${wd}` : wd;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}
function wrap(ctx, text, x, y, maxW, lh) {
  const lines = wrapLines(ctx, text, maxW);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + (lines.length - 1) * lh;
}
