// Explainer video: shows with the real teams of the selected season what the algorithm computes.
// Everything is drawn on one canvas.
import { partition, stats, compassNames } from './algo.js';
import {
  MAP, INK, MUTED, FAINT, FONT, clamp, seg, ease, km, openPlayer, projection, drawMap, drawHulls, dot, ring, cross,
  line, arc, label, pill, compass, roundRect, lerp2, card,
} from './video.js';

const WORDS = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'];

/**
 * @param opts.teams      teams with lat/lon (as used in the computation)
 * @param opts.k          number of leagues
 * @param opts.season     season label, e.g. "2026/27"
 * @param opts.colorsFor  (names) => colour per league, as in the app
 * @param opts.istAvgTrip average away trip today (for comparison)
 */
export function openExplainer(opts) {
  return openPlayer({
    title: 'So funktioniert der Algorithmus',
    subtitle: `Mit den echten Teams der Saison ${opts.season}`,
    ariaLabel: 'Erklärvideo zum Algorithmus',
    scenes: buildScenes(buildModel(opts)),
    startAt: opts.startAt,
  });
}

// ---------- Data for the video ----------
export function buildModel({ teams, k, season, colorsFor, istAvgTrip }) {
  const n = teams.length;
  const res = partition(teams, { k, trace: true });
  const { runs, best, D, caps } = res.trace;
  const run = runs[best];
  const final = res.assign;
  const st = stats(teams, final, k);
  const names = compassNames(st.groups);
  const colors = colorsFor(names);

  const { proj, pts, cities, kx } = projection(teams);

  // Replay the swaps: assignment and total distance after every swap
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

  // Shaking: the split after swapping, then every improvement the shaking found
  const shake = [{ assign: snaps.at(-1), cost: run.costBeforeShake }, ...run.shakeSteps];

  // Example team for "the goal": the team closest to the middle
  const cx = teams.reduce((s, t) => s + t.lat, 0) / n, cy = teams.reduce((s, t) => s + t.lon, 0) / n;
  let example = 0, bestD = Infinity;
  teams.forEach((t, i) => { const d = (t.lat - cx) ** 2 + ((t.lon - cy) * kx) ** 2; if (d < bestD) { bestD = d; example = i; } });

  return {
    teams, n, k, D, caps, run, runs, best, final, st, names, colors, proj, pts,
    snaps, costs, savings, shake, example, season, istAvgTrip, cities,
  };
}

// ---------- Scenes ----------
export function buildScenes(m) {
  const { n, k, pts, colors, final, st, names, run, caps, teams, D } = m;
  const capTxt = [...new Set(caps)].sort((a, b) => b - a).join(' bzw. ');
  const startCenters = run.iters[0].centers;
  const sw = m.run.swaps.length;
  // Step of the shake scene shown at progress p (0 = after swapping)
  const shakeAt = p => Math.min(m.shake.length - 1, Math.floor(m.shake.length * seg(p, 0.06, 0.9)));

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
      caption: `Zuerst ${WORDS[k] || k} Startpunkte: Der erste ist ein zufälliges Team, jeder weitere liegt meist weit weg von den bisherigen. So verteilen sie sich über das Land.`,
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
        ['text', 'So werden die Staffeln mit jeder Runde kompakter und bleiben trotzdem gleich groß.']],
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
      kicker: 'Schritt 4', short: 'Schütteln', title: 'Durchschütteln', dur: 12,
      caption: m.shake.length > 1
        ? 'Manchmal hilft kein einzelner Tausch mehr, obwohl es besser ginge. Dann tauschen ein paar Teams an den Grenzen probeweise die Staffel, und danach wird wieder getauscht. Ist das Ergebnis kürzer, bleibt es.'
        : 'Manchmal hilft kein einzelner Tausch mehr, obwohl es besser ginge. Dann tauschen ein paar Teams an den Grenzen probeweise die Staffel. In diesem Durchlauf fand das Schütteln nichts Kürzeres.',
      draw(ctx, p) {
        drawMap(ctx, m);
        const s = shakeAt(p);
        const asg = m.shake[s].assign;
        drawHulls(ctx, m, asg, 0.10);
        teams.forEach((_, i) => dot(ctx, pts[i], colors[asg[i]], 5));
        // Teams that changed league in this shake
        if (s > 0) teams.forEach((_, i) => { if (asg[i] !== m.shake[s - 1].assign[i]) ring(ctx, pts[i], INK, 10); });
      },
      panel: p => {
        const s = shakeAt(p);
        const out = [['small', 'Reise-km aller Teams pro Saison'], ['big', km(4 * m.shake[s].cost)],
          ['chart', m.shake.map(x => 4 * x.cost), s]];
        out.push(['small', s ? `${s}. Verbesserung durch Schütteln` : 'nach dem Tauschen']);
        if (s) out.push(['text', `−${km(4 * (m.shake[s - 1].cost - m.shake[s].cost))} gegenüber vorher. Eingekreist: Teams, die die Staffel gewechselt haben.`]);
        return out;
      },
    },
    {
      kicker: 'Schritt 5', short: 'Durchläufe', title: `${m.runs.length} Durchläufe, der beste gewinnt`, dur: 8,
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
      caption: 'Zum Schluss bekommt jede Staffel den Namen der Himmelsrichtung, in der sie liegt. Die ganze Rechnung dauert etwa eine Sekunde.',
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
