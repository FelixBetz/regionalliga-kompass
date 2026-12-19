// Proof view: a dialog with every proof computed ahead (data/proofs.json), how they were computed, and a
// video that shows the proof for the split on the page with its real teams and numbers (ADR 0006).
import { proofTable, splitCount } from './bound.js';
import {
  MAP, INK, MUTED, FAINT, FONT, seg, ease, km, openPlayer, projection, drawMap, drawHulls, dot, line, label,
  roundRect, card, wrapLines,
} from './video.js';

const RED = '#b42318', GREEN = '#0f7a4d', ORANGE = '#d58a00';
const pct = x => (100 * x).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const minutes = s => (s < 90 ? `${Math.round(s)} Sekunden` : `${Math.round(s / 60)} Minuten`);

/**
 * @param opts.proofs      contents of data/proofs.json
 * @param opts.year        season on the page; opts.k: number of leagues on the page
 * @param opts.seasonLabel (year) => "2026/27"
 * @param opts.video       null, or what the video needs when the proof belongs to the split on the page:
 *                         { teams, assign, k, colors, entry }
 */
export function openProofs({ proofs, year, k, seasonLabel, video }) {
  const { ks, rows } = proofTable(proofs);
  const cell = (c, y, kk) => {
    const cur = y === year && kk === k ? ' cur' : '';
    if (!c) return `<td class="none${cur}">–</td>`;
    const tip = `${km(c.km)} pro Saison · ${c.nodes} Teilfälle · ${minutes(c.seconds)} gerechnet`
      + (c.limit ? ` (Zeitlimit ${minutes(c.limit)})` : '');
    // short forms (class "narrow") replace the long ones on small screens
    return c.proven
      ? `<td class="ok${cur}" title="${tip}">✓<span class="wide"> bewiesen</span></td>`
      : `<td class="gap${cur}" title="${tip}"><span class="wide">höchstens</span><span class="narrow">≤</span> ${pct(c.gap)} %</td>`;
  };

  const root = document.createElement('div');
  root.className = 'xp-backdrop';
  root.innerHTML = `
    <div class="xp pv" role="dialog" aria-modal="true" aria-label="Beweise">
      <header class="xp-head">
        <div><h2>Ist die Einteilung die kürzeste?</h2><p>Was bewiesen ist und wie</p></div>
        <div class="xp-actions">
          ${video ? '<button type="button" class="btn video" data-act="video">▶ Video zum Beweis</button>' : ''}
          <button type="button" class="btn icon" data-act="close" aria-label="Schließen">
            <svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>
      </header>
      <div class="pv-body">
        <p>Der Algorithmus findet eine sehr gute Einteilung, aber er weiß nicht, ob es irgendwo eine noch kürzere
          gibt. Ein <b>Beweis</b> zeigt, dass es keine kürzere geben kann, ohne alle Einteilungen anzuschauen.
          Er braucht Minuten bis Stunden und wird deshalb vorab gerechnet.</p>
        <div class="pv-scroll"><table class="pv-table">
          <thead><tr><th>Saison</th>${ks.map(kk => `<th>${kk}<span class="wide"> Staffeln</span><span class="narrow"> St.</span></th>`).join('')}</tr></thead>
          <tbody>${rows.map(r => `<tr><th>${seasonLabel(r.year)}</th>${ks.map(kk => cell(r.cells[kk], r.year, kk)).join('')}</tr>`).join('')}</tbody>
        </table></div>
        <p class="muted">✓ bewiesen: Keine Einteilung dieser Teams hat kürzere Wege. „höchstens x %“: In der
          Rechenzeit blieb ein Rest offen; die gefundene Einteilung ist höchstens so viel länger als die kürzeste,
          wahrscheinlich ist sie es schon. Umrandet: Saison und Staffelzahl der Seite. Ein Beweis gilt nur für
          genau diese Teams an genau diesen Orten; wer ein Team verschiebt oder ausschließt, verlässt ihn.
          ${video ? '' : '<br>Für die Einteilung auf der Seite gibt es gerade keinen Beweis, deshalb kein Video.'}</p>
        <h3>Wie wird bewiesen?</h3>
        <ol>
          <li><b>Untergrenze ausrechnen.</b> Man lockert die Regeln, bis die Aufgabe lösbar wird. Mit lockereren
            Regeln kann es nur kürzer werden, also liegt keine echte Einteilung unter dem Ergebnis. Wie bei einer
            Fahrt: 600 km Luftlinie und höchstens 200 km/h heißt mindestens 3 Stunden, ohne eine Route zu
            prüfen.</li>
          <li><b>Vergleichen.</b> Ist die Untergrenze so groß wie die gefundene Einteilung, ist bewiesen: Kürzer
            geht es nicht.</li>
          <li><b>Aufteilen und streichen.</b> Sonst teilt man die Aufgabe in Fälle („Team B in derselben Staffel
            wie Team A oder in einer anderen“, Team für Team) und rechnet für jeden Fall eine genauere
            Untergrenze. Liegt sie über der gefundenen Einteilung, fällt der ganze Fall weg, mit oft Milliarden
            Einteilungen darin. Sind alle Fälle weg, ist der Beweis fertig.</li>
        </ol>
        <p class="muted">Gerechnet mit <code>tools/prove-splits.mjs</code>; Rechenzeit und Zeitlimit stehen beim
          Darüberfahren an jeder Zelle. Mehr dazu:
          <a href="https://github.com/FelixBetz/regionalliga-kompass/blob/main/docs/adr/0006-beweis-mit-eigener-untergrenze.md"
            target="_blank" rel="noopener">Entscheidung 0006</a>.</p>
      </div>
    </div>`;
  document.body.appendChild(root);

  const close = () => { document.removeEventListener('keydown', onKey); root.remove(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.addEventListener('click', e => {
    if (e.target === root) return close();
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'close') close();
    if (act === 'video') { close(); openProofVideo({ ...video, season: seasonLabel(year) }); }
  });
  root.querySelector('[data-act=close]').focus();
}

// Deep link: #beweise opens the proof view, #beweisvideo the video, #beweisvideo=40 at second 40; else null.
export function proofHash(hash) {
  const m = hash.match(/^#beweis(?:e|(video)(?:=(\d+(?:\.\d+)?))?)$/);
  return m ? { video: !!m[1], startAt: m[2] ? +m[2] : 0 } : null;
}

// ---------- Video ----------
export function openProofVideo(opts) {
  return openPlayer({
    title: 'So wird bewiesen',
    subtitle: `Mit den echten Teams der Saison ${opts.season}`,
    ariaLabel: 'Video zum Beweis der Einteilung',
    scenes: proofScenes(proofModel(opts)),
    startAt: opts.startAt,
  });
}

export function proofModel({ teams, assign, k, colors, entry, season }) {
  const n = teams.length;
  const { pts, cities } = projection(teams);
  const cost = 4 * entry.cost, lower = 4 * entry.lower;
  // Scale of the km bar: wide enough to show the gap, narrow enough to see it.
  const span = Math.max(0.08, 2.5 * (cost / lower - 1));
  // Three teams for the cases of the tree: a and c share a league, b plays elsewhere (as in the split found).
  const cx = teams.reduce((s, t) => s + t.lat, 0) / n, cy = teams.reduce((s, t) => s + t.lon, 0) / n;
  const far = i => (teams[i].lat - cx) ** 2 + (teams[i].lon - cy) ** 2;
  const a = [...teams.keys()].sort((x, y) => far(y) - far(x))[0];
  const near = (i, j) => (teams[i].lat - teams[j].lat) ** 2 + (teams[i].lon - teams[j].lon) ** 2;
  const byDist = [...teams.keys()].filter(i => i !== a).sort((x, y) => near(a, x) - near(a, y));
  const c = byDist.find(i => assign[i] === assign[a]);
  const b = byDist.find(i => assign[i] !== assign[a]);
  return {
    teams, n, k, assign, colors, season, pts, cities, entry, cost, lower,
    lo: cost * (1 - span), hi: cost * (1 + span / 3), digits: Math.floor(splitCount(n, k)) + 1,
    a: teams[a].name, b: teams[b].name, c: teams[c].name,
  };
}

// Deterministic random split with the league sizes of the real one, for "too many to try".
function randomSplit(m, seed) {
  let s = seed * 2654435761 >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const out = Int32Array.from(m.assign);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export function proofScenes(m) {
  const { teams, pts, colors, assign, entry } = m;
  const proven = entry.proven;
  const tree = treeOf(m);
  return [
    {
      kicker: 'Die Frage', short: 'Frage', title: 'Ist das die kürzeste Einteilung?', dur: 9,
      caption: 'Der Algorithmus hat diese Einteilung gefunden. Aber ist sie wirklich die kürzeste?',
      draw(ctx, p) {
        drawMap(ctx, m);
        drawHulls(ctx, m, assign, 0.14 * ease(seg(p, 0, 0.3)));
        teams.forEach((_, i) => dot(ctx, pts[i], colors[assign[i]], 5));
      },
      panel: p => [['small', 'Gefunden vom Algorithmus'], ['big', km(m.cost * ease(seg(p, 0.05, 0.5)))],
        ['small', 'Reise-km pro Saison, alle Teams zusammen'],
        ['text', 'Der Algorithmus sucht geschickt, aber er schaut nicht jede Einteilung an. Ob es irgendwo eine kürzere gibt, weiß er nicht.']],
    },
    {
      kicker: 'Das Problem', short: 'Zu viele', title: 'Zu viele Möglichkeiten', dur: 10,
      caption: 'Man kann nicht einfach alle Einteilungen ausrechnen und vergleichen: Es sind viel zu viele.',
      draw(ctx, p) {
        drawMap(ctx, m);
        const r = randomSplit(m, 1 + Math.floor(p * 36));
        teams.forEach((_, i) => dot(ctx, pts[i], colors[r[i]], 5));
      },
      panel: () => [['small', 'So viele Einteilungen gibt es'], ['big', `${m.digits} Stellen`],
        ['small', 'hat die Zahl der möglichen Einteilungen dieser Teams'],
        ['text', m.digits > 45
          ? 'Alle Computer der Welt zusammen bräuchten viel länger, als das Universum alt ist, um jede einzeln auszurechnen.'
          : 'Jede einzeln auszurechnen würde viel zu lange dauern.']],
    },
    {
      kicker: 'Schritt 1', short: 'Untergrenze', title: 'Eine Untergrenze', dur: 13,
      caption: 'Stattdessen rechnet man eine Untergrenze aus: eine Zahl, unter der keine Einteilung liegen kann. Dafür lockert man die Regeln, bis die Rechnung lösbar wird.',
      draw(ctx, p) { drawGauge(ctx, m, m.lo + (m.lower - m.lo) * 0.55 * ease(seg(p, 0.15, 0.7)), false); },
      panel: () => [['small', 'Beispiel aus dem Alltag'],
        ['text', 'München nach Hamburg: 600 km Luftlinie, und kein Auto fährt schneller als 200 km/h. Also dauert die Fahrt mindestens 3 Stunden, ohne dass man eine einzige Route ausprobiert.'],
        ['text', 'Genauso hier: Mit lockereren Regeln kann es nur kürzer werden. Was dabei herauskommt, unterbietet keine echte Einteilung. Zuerst ist diese Grenze meist noch zu niedrig.']],
    },
    {
      kicker: 'Schritt 2', short: 'Aufteilen', title: 'Aufteilen und streichen', dur: 18,
      caption: 'Reicht die Untergrenze nicht, teilt man die Aufgabe in Fälle und rechnet für jeden Fall eine genauere Untergrenze. Liegt sie über der gefundenen Einteilung, fällt der ganze Fall weg.',
      draw(ctx, p) { drawTree(ctx, m, tree, p); },
      panel: p => [['small', 'Teilfälle, die der Computer gerechnet hat'],
        ['big', `${Math.round(entry.nodes * ease(seg(p, 0.05, 0.9)))}`],
        ['small', 'Links ein ausgedachtes Beispiel mit echten Teamnamen. Der Computer teilt Team für Team auf: in welche Staffel kommt es?'],
        ['text', 'Ein gestrichener Fall enthält oft Milliarden Einteilungen, die man so nie einzeln anschauen muss.']],
    },
    {
      kicker: 'Ergebnis', short: 'Ergebnis', title: proven ? 'Bewiesen' : 'Eine Grenze, kein Beweis', dur: 11,
      caption: proven
        ? 'Alle Fälle sind gestrichen, bis auf die gefundene Einteilung. Damit ist bewiesen: Kürzer geht es nicht.'
        : 'In der Rechenzeit blieben Fälle offen. Die kürzeste Einteilung liegt irgendwo zwischen der Untergrenze und der gefundenen.',
      draw(ctx, p) {
        const from = m.lo + (m.lower - m.lo) * 0.55;
        drawGauge(ctx, m, from + (m.lower - from) * ease(seg(p, 0.05, 0.55)), seg(p, 0.55, 0.6) > 0);
      },
      panel: () => (proven
        ? [['big', '✓ bewiesen'], ['small', `${entry.nodes} Teilfälle in ${minutes(entry.seconds)}`],
          ['text', 'Keine Einteilung dieser Teams hat kürzere Wege.'],
          ['text', 'Das gilt nur für genau diese Teams an genau diesen Orten. Wer ein Team verschiebt oder ausschließt, verlässt den Beweis.']]
        : [['big', `≤ ${pct(m.cost / m.lower - 1)} %`], ['small', 'höchstens so viel länger als die kürzeste mögliche'],
          ['small', `${entry.nodes} Teilfälle in ${minutes(entry.seconds)}`],
          ['text', 'Wahrscheinlich ist die gefundene Einteilung trotzdem die kürzeste. Mit mehr Rechenzeit oder einer genaueren Untergrenze ließe sich das vielleicht noch beweisen.']]),
    },
  ];
}

// The km bar: found split as a marker, everything below the bound shaded as impossible.
function drawGauge(ctx, m, bound, final) {
  card(ctx);
  const x0 = MAP.x + 60, x1 = MAP.x + MAP.w - 60, y = MAP.y + MAP.h / 2 - 20;
  const X = v => x0 + (x1 - x0) * (v - m.lo) / (m.hi - m.lo);
  ctx.textAlign = 'left'; ctx.font = `600 15px ${FONT}`; ctx.fillStyle = MUTED;
  ctx.fillText('Reise-km pro Saison', x0, MAP.y + 50);

  // impossible area
  const xb = X(bound);
  ctx.fillStyle = 'rgba(180,35,24,.10)'; ctx.fillRect(x0, y - 90, xb - x0, 180);
  line(ctx, [xb, y - 90], [xb, y + 90], RED, 3);
  ctx.font = `600 15px ${FONT}`; ctx.fillStyle = RED; ctx.textAlign = 'center';
  if (xb - x0 > 120) ctx.fillText('unmöglich', (x0 + xb) / 2, y - 60);
  ctx.textAlign = 'right';
  ctx.fillText(final ? `Untergrenze ${km(bound)}` : 'Untergrenze', xb - 8, y + 80);

  // axis
  line(ctx, [x0, y], [x1, y], FAINT, 2);
  ctx.font = `12px ${FONT}`; ctx.fillStyle = MUTED; ctx.textAlign = 'center';
  for (let i = 0; i <= 4; i++) {
    const v = m.lo + (m.hi - m.lo) * i / 4;
    line(ctx, [X(v), y - 5], [X(v), y + 5], FAINT, 1);
    ctx.fillText(km(v), X(v), y + 24);
  }

  // found split
  const xc = X(m.cost), done = final && m.entry.proven;
  line(ctx, [xc, y - 70], [xc, y + 10], INK, 2);
  dot(ctx, [xc, y], INK, 8);
  label(ctx, [xc, y - 60], `gefunden: ${km(m.cost)}`);
  if (final) {
    ctx.font = `700 24px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillStyle = done ? GREEN : ORANGE;
    ctx.fillText(done ? '✓ Kürzer geht es nicht' : `Lücke: höchstens ${pct(m.cost / m.lower - 1)} %`, (x0 + x1) / 2, MAP.y + MAP.h - 130);
  }
}

// A made-up tree of cases with real team names (not the one computed): the found split is the one case left.
function treeOf(m) {
  const { a, b, c } = m;
  const X0 = MAP.x + MAP.w / 2 - 40, dx = 200, top = MAP.y + 70, dy = 140;
  return [
    { text: 'alle Einteilungen', at: [X0, top], parent: -1, end: 'split' },
    { text: `${a} mit ${b}`, at: [X0 - dx, top + dy], parent: 0, end: 'cut' },
    { text: `${a} nicht mit ${b}`, at: [X0 + dx, top + dy], parent: 0, end: 'split' },
    { text: `… und mit ${c}`, at: [X0 + dx / 2, top + 2 * dy], parent: 2, end: 'split' },
    { text: `… und nicht mit ${c}`, at: [X0 + 1.5 * dx, top + 2 * dy], parent: 2, end: 'cut' },
    { text: 'weitere Fälle', at: [X0 - dx / 2, top + 3 * dy], parent: 3, end: 'cut' },
    { text: 'gefundene Einteilung', at: [X0 + dx, top + 3 * dy], parent: 3, end: m.entry.proven ? 'found' : 'open' },
  ];
}

function drawTree(ctx, m, tree, p) {
  card(ctx);
  const showAt = i => 0.04 + 0.12 * i;
  tree.forEach((nd, i) => {
    const a = ease(seg(p, showAt(i), showAt(i) + 0.06));
    if (!a) return;
    if (nd.parent >= 0) {
      const [px, py] = tree[nd.parent].at;
      line(ctx, [px, py + 40], [nd.at[0], nd.at[1] - 26], FAINT, 2);
    }
    const decided = seg(p, showAt(i) + 0.08, showAt(i) + 0.1) > 0;
    const color = !decided ? INK : nd.end === 'cut' ? FAINT : nd.end === 'found' ? GREEN : nd.end === 'open' ? ORANGE : INK;
    ctx.globalAlpha = a;
    ctx.font = `600 13px ${FONT}`;
    const all = wrapLines(ctx, nd.text, 170);
    const lines = all.length > 2 ? [all[0], all.slice(1).join(' ')] : all;
    const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 24, h = 16 + 17 * lines.length;
    ctx.fillStyle = '#fff'; roundRect(ctx, nd.at[0] - w / 2, nd.at[1] - h / 2, w, h, 9); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center';
    lines.forEach((l, j) => ctx.fillText(fit(ctx, l, 170), nd.at[0], nd.at[1] - h / 2 + 21 + 17 * j));
    if (decided) {
      ctx.font = `12px ${FONT}`; ctx.fillStyle = nd.end === 'cut' ? RED : color;
      const note = { cut: 'Untergrenze zu hoch: gestrichen', found: '✓ übrig', open: 'noch offen', split: 'aufteilen' }[nd.end];
      ctx.fillText(note, nd.at[0], nd.at[1] + h / 2 + 16);
    }
    ctx.globalAlpha = 1;
  });
  ctx.font = `12px ${FONT}`; ctx.fillStyle = MUTED; ctx.textAlign = 'left';
  ctx.fillText('ausgedachtes Beispiel, vereinfacht dargestellt', MAP.x + 20, MAP.y + MAP.h - 20);
}

function fit(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 3 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}
