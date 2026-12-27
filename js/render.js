// Satu fungsi gambar dipakai di mana-mana: slider, editor, foto, GIF, video.
import { SIZES, FILTERS, slotsFor, clock } from './data.js';

const cache = new Map();
export function img(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw Error(url); return r.blob(); }).then(b => createImageBitmap(b)).catch(e => { cache.delete(url); throw e; }));
  return cache.get(url);
}
const nn = f => String(f.id).padStart(2, '0');
export const bgUrl = (f, size, small) => `${small ? 'th' : 'bg'}/${nn(f)}-${SIZES[size].bg}.webp`;
// background besar cukup disimpan beberapa saja di memori
export async function bg(f, size) {
  const u = bgUrl(f, size), b = await img(u), big = [...cache.keys()].filter(k => k.startsWith('bg/'));
  cache.set(u, cache.get(u));
  for (const k of big.slice(0, -4)) if (k !== u) cache.delete(k);
  return b;
}
export const ready = Promise.all([
  img('img/goro.webp'), img('img/villas.webp'),
  ...[400, 700].map(w => document.fonts.load(`${w} 20px Poppins`, 'GORO')),
]).then(([goro, villas]) => ({ goro, villas }));

/* ---------- bentuk perangko: sama dengan generator frame di FigCraft ---------- */
const stamps = new Map();
export function stamp(W, H) {
  const key = `${W.toFixed(1)}x${H.toFixed(1)}`;
  if (stamps.has(key)) return stamps.get(key);
  const pt = 28, r = pt * .30, lip = pt * .10, k = .72, q = pt * .13, p = new Path2D();
  const cx = Math.sqrt((r + lip) ** 2 - lip ** 2), a = Math.asin(lip / (r + lip)), tx = r * Math.cos(a), ty = r * Math.sin(a);
  const hk = t => 4 / 3 * Math.tan(t / 4), k1 = hk(Math.PI / 2 - a) * lip, k2 = hk(Math.PI - 2 * a) * r, dx = Math.sin(a), dy = Math.cos(a);
  const side = (L, f) => {
    const n = Math.max(1, Math.round(L / pt - 2 * k + 1)), P = L / (n - 1 + 2 * k);
    for (let i = 0; i < n; i++) {
      const c = P * (k + i), to = (x, y) => f(x, y);
      p.lineTo(...to(c - cx, 0));
      p.bezierCurveTo(...to(c - cx + k1, 0), ...to(c - tx - dx * k1, ty - dy * k1), ...to(c - tx, ty));
      p.bezierCurveTo(...to(c - tx + dx * k2, ty + dy * k2), ...to(c + tx - dx * k2, ty + dy * k2), ...to(c + tx, ty));
      p.bezierCurveTo(...to(c + tx + dx * k1, ty - dy * k1), ...to(c + cx - k1, 0), ...to(c + cx, 0));
    }
  };
  p.moveTo(q, 0);
  side(W, (x, y) => [x, y]); p.lineTo(W - q, 0); p.quadraticCurveTo(W, 0, W, q);
  side(H, (x, y) => [W - y, x]); p.lineTo(W, H - q); p.quadraticCurveTo(W, H, W - q, H);
  side(W, (x, y) => [W - x, H - y]); p.lineTo(q, H); p.quadraticCurveTo(0, H, 0, H - q);
  side(H, (x, y) => [y, H - x]); p.lineTo(0, q); p.quadraticCurveTo(0, 0, q, 0);
  p.closePath();
  if (stamps.size > 60) stamps.clear();
  stamps.set(key, p);
  return p;
}

/* ---------- filter ---------- */
export function applyFilter(ctx, w, h, id, amt = 1) {
  const f = FILTERS.find(x => x.id === id);
  if (!f || id === 'asli' || !amt) return;
  const v = n => (f[n] || 0) * amt, sat = 1 + ((f.sat ?? 1) - 1) * amt, grain = v('grain') * 255;
  const lut = [v('warm') + v('pink'), 0, -v('warm') + v('pink') * .6].map(shift => {
    const t = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      let x = (i / 255) ** (1 / (1 + 3 * v('bri')));
      x = (x - .5) * (1 + v('con')) + .5 + shift * 4 * x * (1 - x);
      t[i] = (x * (1 - v('lift')) + v('lift')) * 255;
    }
    return t;
  });
  const im = ctx.getImageData(0, 0, w, h), d = im.data;
  let seed = 7;
  for (let i = 0; i < d.length; i += 4) {
    const l = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
    let g = 0;
    if (grain) { seed = (seed * 16807) % 2147483647; g = (seed / 2147483647 - .5) * 2 * grain; }
    d[i] = lut[0][clamp(l + (d[i] - l) * sat)] + g;
    d[i + 1] = lut[1][clamp(l + (d[i + 1] - l) * sat)] + g;
    d[i + 2] = lut[2][clamp(l + (d[i + 2] - l) * sat)] + g;
  }
  ctx.putImageData(im, 0, 0);
}
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }
export function fit(src, max) {
  const w = src.width, h = src.height, k = Math.min(1, max / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
  return [c, x];
}

/* ---------- player ---------- */
const PREV = new Path2D('M17.12.24C18.18-.42 19.56.35 19.56 1.6L19.56 21.86C19.56 23.11 18.18 23.88 17.12 23.22L.76 13.09C-.25 12.47-.25 11 .76 10.37ZM37.12.24C38.18-.42 39.56.35 39.56 1.6L39.56 21.86C39.56 23.11 38.18 23.88 37.12 23.22L20.76 13.09C19.75 12.47 19.75 11 20.76 10.37Z');
const NEXT = new Path2D('M0 1.6C0 .35 1.38-.42 2.44.24L18.8 10.37C19.81 11 19.81 12.47 18.8 13.09L2.44 23.22C1.38 23.88 0 23.11 0 21.86ZM20 1.6C20 .35 21.38-.42 22.44.24L38.8 10.37C39.81 11 39.81 12.47 38.8 13.09L22.44 23.22C21.38 23.88 20 23.11 20 21.86Z');
const AIR = new Path2D('M5.4.64C6-.21 7.27-.21 7.86.64L12.99 8.02C13.68 9.01 12.97 10.37 11.76 10.37L1.5 10.37C.29 10.37-.42 9.01.27 8.02Z');
function pill(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); }

function line(ctx, t, x, y, size, weight, max, right) {
  const gap = .03;
  const measure = z => { ctx.font = `${weight} ${z}px Poppins, sans-serif`; return ctx.measureText(t).width + t.length * z * gap; };
  let w = measure(size);
  if (w > max) { size = Math.max(size * .62, size * max / w); w = measure(size); while (w > max && t.length > 1) { t = t.slice(0, -2).trimEnd() + '…'; w = measure(size); } }
  if (right) x -= w - size * gap;
  if ('letterSpacing' in ctx) { ctx.letterSpacing = `${size * gap}px`; ctx.fillText(t, x, y); ctx.letterSpacing = '0px'; }
  else for (const c of t) { ctx.fillText(c, x, y); x += ctx.measureText(c).width + size * gap; }
}

function player(ctx, k, [X, Y, s], song, cur, shadow) {
  const ink = song.ink === 'hitam' ? '#14110f' : '#fff';
  ctx.save(); ctx.translate(X, Y); ctx.scale(s, s);
  ctx.fillStyle = ctx.strokeStyle = ink;
  if (shadow && song.ink !== 'hitam') { ctx.shadowColor = 'rgba(0,0,0,.42)'; ctx.shadowBlur = 5 * k * s; ctx.shadowOffsetY = 2.5 * k * s; }
  line(ctx, song.label, 0, 12.7, 17.79, 400, 365);
  line(ctx, song.title, 0, 46.8, 22.94, 700, 365);
  line(ctx, song.sub, 0, 77.4, 17.79, 400, 365);
  line(ctx, clock(cur), 0, 128.4, 12, 400, 80);
  line(ctx, clock(song.dur), 408, 128.4, 12, 400, 80, true);
  ctx.globalAlpha = .7; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  for (const r of [12.5, 8.6, 4.7]) { ctx.beginPath(); ctx.arc(394, 47.35, r, 128 * Math.PI / 180, 52 * Math.PI / 180); ctx.stroke(); }
  ctx.translate(387.37, 50.98); ctx.fill(AIR); ctx.translate(-387.37, -50.98);
  ctx.globalAlpha = .28; pill(ctx, 0, 100.35, 408, 4, 2);
  ctx.globalAlpha = 1; pill(ctx, 0, 100.35, Math.max(4, 408 * Math.min(1, cur / (song.dur || 1))), 4, 2);
  pill(ctx, 189, 142.35, 10, 40, 2); pill(ctx, 209, 142.35, 10, 40, 2);
  ctx.translate(86.44, 150.62); ctx.fill(PREV); ctx.translate(195.56, 0); ctx.fill(NEXT);
  ctx.restore();
}

/* ---------- hiasan KV: garis orbit + bintang ---------- */
const STAR = new Path2D('M42.82 10.04L55.04 0 45 12.25C37.7 21.15 37.7 33.94 45 42.82L55.04 55.06 42.79 45.02C33.89 37.73 21.1 37.73 12.22 45.02L0 55.04 10.04 42.79C17.33 33.89 17.33 21.1 10.04 12.22L0 0 12.25 10.04C21.15 17.33 33.94 17.33 42.82 10.04Z');
const ORBIT = (() => { // stroke 4,6px yang meruncing di kedua ujung
  const B = [[[0, 137.1], [119.11, 137.1], [215.67, 106.41], [215.67, 68.55]], [[215.67, 68.55], [215.67, 30.69], [119.11, 0], [0, 0]]], L = [], R = [], N = 36;
  B.forEach((b, j) => { for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t, at = n => u ** 3 * b[0][n] + 3 * u * u * t * b[1][n] + 3 * u * t * t * b[2][n] + t ** 3 * b[3][n];
    const d = n => 3 * u * u * (b[1][n] - b[0][n]) + 6 * u * t * (b[2][n] - b[1][n]) + 3 * t * t * (b[3][n] - b[2][n]);
    const g = Math.hypot(d(0), d(1)) || 1, T = (j + t) / 2, w = 2.31 * (1 - Math.abs(T * 2 - 1));
    L.push([at(0) - d(1) / g * w, at(1) + d(0) / g * w]); R.unshift([at(0) + d(1) / g * w, at(1) - d(0) / g * w]);
  } });
  return new Path2D('M' + [...L, ...R].map(p => p.map(n => n.toFixed(2)).join(' ')).join('L') + 'Z');
})();
function deco(ctx, x, y, sx, sy) {
  ctx.save(); ctx.transform(sx, 0, 0, sy, x, y);
  ctx.save(); ctx.transform(.94306, -.33261, .33261, .94306, 0, 71.73); ctx.fillStyle = '#fff'; ctx.fill(ORBIT); ctx.restore();
  ctx.translate(123.98, 0); ctx.transform(.70711, .70711, -.70711, .70711, 38.94, 0); ctx.fillStyle = '#45ffb6'; ctx.fill(STAR); ctx.restore();
}

/* ---------- foto di dalam lubang perangko ---------- */
export function place(s, p, pose) { // posisi gambar di dalam slot
  const k = Math.max(s.w / p.width, s.h / p.height) * (pose.z || 1), w = p.width * k, h = p.height * k;
  return { w, h, x: (s.w - w) / 2 + (pose.x || 0) * (w - s.w) / 2, y: (s.h - h) / 2 + (pose.y || 0) * (h - s.h) / 2 };
}
function hole(ctx, k, s, p, pose, shade) {
  const path = stamp(s.w, s.h);
  ctx.save();
  ctx.translate(s.x + s.w / 2, s.y + s.h / 2); ctx.rotate(s.r); ctx.translate(-s.w / 2, -s.h / 2);
  ctx.save(); ctx.clip(path);
  if (p) {
    const b = place(s, p, pose);
    if (pose.flip) { ctx.translate(s.w, 0); ctx.scale(-1, 1); b.x = s.w - b.x - b.w; }
    ctx.drawImage(p, b.x, b.y, b.w, b.h);
    if (pose.flip) { ctx.translate(s.w, 0); ctx.scale(-1, 1); }
  } else { ctx.fillStyle = '#f4f3f0'; ctx.fillRect(0, 0, s.w, s.h); }
  if (!shade) { ctx.restore(); ctx.restore(); return; }
  // inner shadow tipis: gambar bagian luar lubang, yang masuk cuma bayangannya
  const out = new Path2D(); out.rect(-60, -60, s.w + 120, s.h + 120); out.addPath(path);
  ctx.shadowColor = 'rgba(0,0,0,.42)'; ctx.shadowBlur = 6 * k; ctx.shadowOffsetY = 1.5 * k; ctx.fillStyle = '#000';
  ctx.fill(out, 'evenodd');
  ctx.restore(); ctx.restore();
}

/* ---------- kartu utuh ----------
   o = { frame, size, n, v, song, cur, bg, photo(i) -> {src, x, y, z, flip} | null, base? } */
export function base(ctx, k, o, art) {
  const z = SIZES[o.size], b = o.bg, r = Math.max(z.W / b.width, z.H / b.height), w = b.width * r, h = b.height * r;
  ctx.setTransform(k, 0, 0, k, 0, 0); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(b, (z.W - w) / 2, (z.H - h) / 2, w, h);
  const [x, y, s] = z.logo, v = art.villas;
  ctx.drawImage(art.goro, x, y + 3.94 * s, 97.15 * s, 27.6 * s);
  ctx.drawImage(v, v.width * .04167, v.height * .00306, v.width * .8802, v.height * .9939, x + 113.42 * s, y, 73.07 * s, 33.72 * s);
}
export function draw(ctx, k, o, art) {
  const z = SIZES[o.size], slots = slotsFor(o.size, o.n, o.v);
  if (o.base) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(o.base, 0, 0); ctx.setTransform(k, 0, 0, k, 0, 0); } else base(ctx, k, o, art);
  slots.forEach((s, i) => { const p = o.photo(i); hole(ctx, k, s, p?.src, p || {}, o.shade !== false); });
  if (o.frame.deco) {
    const a = slots[0], e = slots[slots.length - 1];
    deco(ctx, a.x + z.decoTL[0] + 249, a.y + z.decoTL[1], -1, 1);
    deco(ctx, e.x + e.w + z.decoBR[0] - 249, e.y + e.h + z.decoBR[1], 1, -1);
  }
  player(ctx, k, z.player, o.song, o.cur ?? o.song.cur, o.frame.shadow !== false);
}
