// Video player and drawing kit for the animated videos (explainer, proof). Everything is drawn on one
// 1280 x 720 canvas: a map card on the left, a text panel on the right, a caption at the bottom.
import { convexHull } from './algo.js';

export const W = 1280, H = 720;
export const MAP = { x: 24, y: 24, w: 780, h: 590 };      // map area
export const PANEL = { x: 836, y: 40, w: 410 };            // text column on the right
export const FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const INK = '#17171a', MUTED = '#6e6e76', FAINT = '#b9b9b4', BG = '#f4f4f2';
export const CITIES = [
  ['Hamburg', 53.55, 9.99], ['Berlin', 52.52, 13.40], ['München', 48.14, 11.58], ['Köln', 50.94, 6.96],
  ['Frankfurt', 50.11, 8.68], ['Leipzig', 51.34, 12.37], ['Stuttgart', 48.78, 9.18], ['Hannover', 52.37, 9.73],
  ['Nürnberg', 49.45, 11.08], ['Dortmund', 51.51, 7.47], ['Bremen', 53.08, 8.80], ['Dresden', 51.05, 13.74],
];

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const seg = (p, a, b) => clamp((p - a) / (b - a));
export const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const km = v => `${Math.round(v).toLocaleString('de-DE')} km`;
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Opens a video in a dialog. A scene is { kicker, short, title, dur (s), caption (text or p => text),
 * draw(ctx, p), panel(p) => rows }, p running from 0 to 1 over the scene. Rows are drawn by drawPanel.
 */
export function openPlayer({ title, subtitle, ariaLabel, scenes, startAt = 0 }) {
  const total = scenes.reduce((s, sc) => s + sc.dur, 0);
  let start = 0;
  for (const sc of scenes) { sc.start = start; start += sc.dur; }

  // ---------- DOM ----------
  const root = document.createElement('div');
  root.className = 'xp-backdrop';
  root.innerHTML = `
    <div class="xp" role="dialog" aria-modal="true" aria-label="${ariaLabel}">
      <header class="xp-head">
        <div><h2>${title}</h2><p>${subtitle}</p></div>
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
    // progress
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

  // Start time from the link (#video=40); then paused at that point
  if (startAt > 0) { t = Math.min(total, startAt); setPlaying(false); } else setPlaying(true);
  raf = requestAnimationFrame(frame);
  draw();
  playBtn.focus();
}

// Projection lon/lat -> canvas map area (close enough to equal-area for Germany), with the teams as points
// and a few cities for orientation.
export function projection(teams) {
  const n = teams.length;
  const lat0 = teams.reduce((s, t) => s + t.lat, 0) / n;
  const kx = Math.cos(lat0 * Math.PI / 180);
  const xs = teams.map(t => t.lon * kx), ys = teams.map(t => t.lat);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = 46;
  const scale = Math.min((MAP.w - 2 * pad) / (maxX - minX), (MAP.h - 2 * pad) / (maxY - minY));
  const ox = MAP.x + (MAP.w - (maxX - minX) * scale) / 2, oy = MAP.y + (MAP.h - (maxY - minY) * scale) / 2;
  const proj = (lat, lon) => [ox + (lon * kx - minX) * scale, oy + (maxY - lat) * scale];
  const pts = teams.map(t => proj(t.lat, t.lon));
  return { proj, pts, kx, cities: CITIES.map(([name, lat, lon]) => ({ name, xy: proj(lat, lon) })) };
}

// ---------- Drawing ----------
export function card(ctx) {
  ctx.save();
  ctx.shadowColor = 'rgba(20,20,30,.08)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fff';
  roundRect(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 16); ctx.fill();
  ctx.restore();
}

export function drawMap(ctx, m) {
  card(ctx);
  ctx.save();
  roundRect(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 16); ctx.clip();
  // fine grid for orientation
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

export function drawHulls(ctx, m, asg, alpha) {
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

export function dot(ctx, [x, y], color, r, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.arc(x, y, r + 1.6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = color; ctx.fill();
  ctx.globalAlpha = 1;
}
export function ring(ctx, [x, y], color, r, alpha = 1) {
  ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
}
export function cross(ctx, [x, y], color) {
  ctx.save();
  ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
  for (const w of [5, 3]) {
    ctx.lineWidth = w; ctx.strokeStyle = w === 5 ? '#fff' : color;
    ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke();
  }
  ctx.restore();
}
export function line(ctx, a, b, color, w) { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
export function arc(ctx, a, b) {
  const mid = lerp2(a, b, 0.5), dx = b[0] - a[0], dy = b[1] - a[1];
  const c = [mid[0] - dy * 0.25, mid[1] + dx * 0.25];
  ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...c, ...b);
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
}
export function label(ctx, [x, y], text, color = INK, below = false) {
  ctx.font = `600 13px ${FONT}`; ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 14, yy = below ? y + 30 : y - 22;
  ctx.fillStyle = 'rgba(255,255,255,.92)'; roundRect(ctx, x - w / 2, yy - 15, w, 22, 6); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, x, yy + 1);
}
export function pill(ctx, [x, y], text, alpha, color = INK) {
  ctx.globalAlpha = alpha;
  ctx.font = `700 18px ${FONT}`; ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 24;
  ctx.fillStyle = color; roundRect(ctx, x - w / 2, y - 17, w, 34, 17); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(text, x, y + 6);
  ctx.globalAlpha = 1;
}
export function compass(ctx, [x, y], a) {
  if (!a) return;
  ctx.globalAlpha = a;
  ctx.beginPath(); ctx.arc(x, y, 30, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#e6e6e3'; ctx.stroke();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x + 6, y); ctx.lineTo(x - 6, y); ctx.fill();
  ctx.fillStyle = FAINT; ctx.beginPath(); ctx.moveTo(x, y + 22); ctx.lineTo(x + 6, y); ctx.lineTo(x - 6, y); ctx.fill();
  ctx.font = `700 11px ${FONT}`; ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText('N', x, y - 34 + 0);
  ctx.globalAlpha = 1;
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export const lerp2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

export function drawPanel(ctx, sc, p, idx, count) {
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

export function drawCaption(ctx, text, p) {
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

export function wrapLines(ctx, text, maxW) {
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const wd of words) {
    const test = cur ? `${cur} ${wd}` : wd;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}
export function wrap(ctx, text, x, y, maxW, lh) {
  const lines = wrapLines(ctx, text, maxW);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + (lines.length - 1) * lh;
}
