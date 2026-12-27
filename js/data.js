// Semua data desain: frame, ukuran, layout, filter.
export const FRAMES = [
  { id: 1, name: 'KV Town Hall', tint: '#0f8f82', shadow: false, deco: true },
  { id: 16, name: 'Generic Pop', tint: '#b19bbe' },
  { id: 9, name: 'Koplo', tint: '#e58a1f' },
  { id: 15, name: 'Vice City', tint: '#c0459c' },
  { id: 8, name: 'Emo Parade', tint: '#8a1c1c' },
  { id: 3, name: 'Hipdut', tint: '#e07fc0' },
  { id: 6, name: '2000s Rock', tint: '#e2b41c' },
  { id: 10, name: 'Beach Club KV', tint: '#5a2aa0' },
  { id: 4, name: 'Natal', tint: '#a81a17' },
  { id: 5, name: 'K-Pop', tint: '#d083b8' },
  { id: 13, name: 'Pop Punk', tint: '#c9584c' },
  { id: 14, name: 'Indoor Stage', tint: '#50607f' },
  { id: 7, name: 'Centil', tint: '#e84fc0' },
  { id: 12, name: 'Hip Hop Jawa', tint: '#a8783a' },
  { id: 2, name: 'R&B', tint: '#7a4a96' },
  { id: 11, name: 'Emo', tint: '#c03a72' },
];

// Angka diambil dari file FigCraft (frame strip 500x1500 dan story 841,5x1496).
export const SIZES = {
  story: { label: 'Story', W: 841.5, H: 1496, out: [1080, 1920], gif: 480, vid: 1080, bg: 'story',
    logo: [276.73, 74, 1.5453], box: [78, 176, 686, 882], gap: 54, gapX: 28, player: [103.98, 1118.62, 1.5539], decoTL: [-65, -35], decoBR: [44, 36] },
  s15: { label: 'Strip', W: 500, H: 1500, out: [1000, 3000], gif: 360, vid: 640, bg: 'strip',
    logo: [156.48, 62, 1], box: [46, 145, 408, 997], gap: 35, gapX: 20, player: [46, 1190, 1], decoTL: [-45, -34], decoBR: [22, 34] },
};

// rows: [tinggi relatif, jumlah kolom]. min = rasio lebar/tinggi paling ramping.
const row = (h, c = 1) => [h, c];
export const LAYOUTS = {
  story: {
    1: [{ name: 'Penuh', rows: [row(1)] }, { name: 'Kotak', rows: [row(1)], min: 1 }],
    2: [{ name: 'Susun', rows: [row(1), row(1)] }, { name: 'Besar Kecil', rows: [row(1.65), row(1)] }, { name: 'Kecil Besar', rows: [row(1), row(1.65)] }],
    3: [{ name: 'Besar di Atas', rows: [row(1.35), row(1, 2)] }, { name: 'Besar di Bawah', rows: [row(1, 2), row(1.35)] }],
    4: [{ name: 'Kotak Empat', rows: [row(1, 2), row(1, 2)] }, { name: 'Besar di Atas', rows: [row(1.7), row(1, 3)] }, { name: 'Besar di Bawah', rows: [row(1, 3), row(1.7)] }],
    5: [{ name: 'Besar di Tengah', rows: [row(1, 2), row(1.15), row(1, 2)] }, { name: 'Dua Tiga', rows: [row(1.35, 2), row(1, 3)] }, { name: 'Besar di Atas', rows: [row(1.25), row(1, 2), row(1, 2)] }],
  },
  strip: {
    1: [{ name: 'Potret', rows: [row(1)], min: .72 }, { name: 'Tinggi', rows: [row(1)], min: .46 }, { name: 'Kotak', rows: [row(1)], min: 1 }],
    2: [{ name: 'Susun', rows: [row(1), row(1)] }, { name: 'Besar Kecil', rows: [row(1.5), row(1)] }, { name: 'Kecil Besar', rows: [row(1), row(1.5)] }],
    3: [{ name: 'Susun', rows: [row(1), row(1), row(1)] }, { name: 'Besar di Atas', rows: [row(1.9), row(1, 2)] }, { name: 'Besar di Bawah', rows: [row(1, 2), row(1.9)] }],
    4: [{ name: 'Susun', rows: [row(1), row(1), row(1), row(1)] }, { name: 'Dua di Tengah', rows: [row(1.2), row(1, 2), row(1.2)] }, { name: 'Dua di Bawah', rows: [row(1.2), row(1.2), row(1, 2)] }],
    5: [{ name: 'Besar di Tengah', rows: [row(1, 2), row(1.35), row(1, 2)] }, { name: 'Besar di Atas', rows: [row(1.35), row(1, 2), row(1, 2)] }, { name: 'Susun', rows: [row(1), row(1), row(1), row(1), row(1)] }],
  },
};
// riwayat versi lama: susunan zig-zag dan miring serta strip 500x1800 sudah tidak ada
const OLD = { story: { 1: [0, 1, 0], 2: [0, 0, 1, 0], 3: [0, 1, 0], 4: [0, 1, 0], 5: [0, 1, 2] }, strip: { 1: [0, 1, 2], 2: [0, 1, 0], 3: [0, 1, 0], 4: [0, 1, 2], 5: [0, 1, 2] } };
export function upgrade(st) {
  if (st.ver >= 3) return st;
  const g = st.song || SONG, song = { ...g, sub: SONG.sub, label: g.label === 'GORO Townhall' ? SONG.label : g.label, title: g.title === SONG.sub ? SONG.title : g.title };
  if (st.ver === 2) return { ...st, song, ver: 3 };
  const size = st.size === 'story' ? 'story' : 's15';
  return { ...st, size, v: OLD[SIZES[size].bg][st.n]?.[st.v] ?? 0, song, ver: 3 };
}

export function slotsFor(size, n, v) {
  const z = SIZES[size], L = LAYOUTS[z.bg][n], l = L[v] || L[0];
  const [X, Y, W, H] = z.box, R = l.rows, gap = R.length > 2 && z.bg === 'story' ? 34 : z.gap;
  const sum = R.reduce((a, r) => a + r[0], 0), free = H - gap * (R.length - 1), min = l.min || .7;
  const rows = R.map(([h, c]) => {
    const w = (W - z.gapX * (c - 1)) / c;
    return { c, w, h: Math.min(free * h / sum, w / min) };
  });
  // sisa ruang dibagi rata biar susunannya tetap di tengah
  let y = Y + (H - rows.reduce((a, r) => a + r.h, 0) - gap * (rows.length - 1)) / 2, out = [];
  for (const r of rows) {
    for (let k = 0; k < r.c; k++) out.push({ x: X + k * (r.w + z.gapX), y, w: r.w, h: r.h, r: 0 });
    y += r.h + gap;
  }
  return out;
}

// m = nomor efek di shader (fx.js). Tanpa m = filter warna biasa. css = cadangan pratinjau kamera tanpa WebGL.
export const GROUPS = { gaya: 'Gaya', lucu: 'Lucu', ringan: 'Ringan' };
export const FILTERS = [
  { id: 'asli', name: 'Asli', css: 'none' },
  { id: 'grain', name: 'Grain', g: 'gaya', m: 10 },
  { id: 'halftone', name: 'Halftone', g: 'gaya', m: 12 },
  { id: 'popdots', name: 'Pop Dots', g: 'gaya', m: 13 },
  { id: 'komik', name: 'Komik', g: 'gaya', m: 14 },
  { id: 'popart', name: 'Pop Art', g: 'gaya', m: 15 },
  { id: 'sepia', name: 'Sepia', g: 'gaya', m: 11 },
  { id: 'vhs', name: 'VHS', g: 'gaya', m: 17 },
  { id: 'glow', name: 'Glow', g: 'gaya', m: 18 },
  { id: 'duotone', name: 'Duotone', g: 'gaya', m: 16 },
  { id: 'termal', name: 'Termal', g: 'gaya', m: 19 },
  { id: 'rontgen', name: 'Rontgen', g: 'gaya', m: 28 },
  { id: 'pensil', name: 'Pensil', g: 'gaya', m: 29 },
  { id: 'cembung', name: 'Cembung', g: 'lucu', m: 20 },
  { id: 'cekung', name: 'Cekung', g: 'lucu', m: 21 },
  { id: 'pusar', name: 'Pusar', g: 'lucu', m: 22 },
  { id: 'cermin', name: 'Cermin', g: 'lucu', m: 23 },
  { id: 'mataikan', name: 'Mata Ikan', g: 'lucu', m: 24 },
  { id: 'alien', name: 'Alien', g: 'lucu', m: 25 },
  { id: 'ombak', name: 'Ombak', g: 'lucu', m: 26 },
  { id: 'kaleido', name: 'Kaleidoskop', g: 'lucu', m: 27 },
  { id: 'cerah', name: 'Cerah', g: 'ringan', bri: .075, con: .04, sat: 1.05, css: 'brightness(1.1) contrast(1.03)' },
  { id: 'halus', name: 'Halus', g: 'ringan', bri: .05, lift: .06, con: -.08, sat: .94, css: 'brightness(1.07) contrast(.92) saturate(.94)' },
  { id: 'hangat', name: 'Hangat', g: 'ringan', bri: .03, warm: .045, sat: 1.04, css: 'sepia(.18) saturate(1.1) brightness(1.04)' },
  { id: 'sejuk', name: 'Sejuk', g: 'ringan', bri: .035, warm: -.04, sat: .95, css: 'hue-rotate(-6deg) saturate(.93) brightness(1.05)' },
  { id: 'pastel', name: 'Pastel', g: 'ringan', bri: .05, lift: .08, con: -.08, sat: .84, pink: .03, css: 'saturate(.84) contrast(.9) brightness(1.1)' },
  { id: 'film', name: 'Film', g: 'ringan', lift: .05, con: .07, sat: .86, warm: .03, grain: .03, css: 'saturate(.86) sepia(.12) contrast(1.04)' },
  { id: 'hitamputih', name: 'Hitam Putih', g: 'ringan', sat: 0, con: .1, bri: .02, css: 'grayscale(1) contrast(1.1)' },
  { id: 'mono', name: 'Mono Lembut', g: 'ringan', sat: 0, lift: .08, con: -.05, bri: .05, css: 'grayscale(1) contrast(.92) brightness(1.07)' },
];

// sub = nama acara, wajib ada dan tidak bisa diubah pengguna
export const SONG = { label: 'GORO Townhall Q4 2026', title: 'Judul Lagu', sub: 'Beyond The Wrapped Fest!', cur: 154, dur: 201, ink: 'putih' };
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function parseClock(t) {
  const m = String(t).trim().match(/^(\d{1,3})(?:[:.,\s](\d{1,2}))?$/);
  return m && +(m[2] || 0) < 60 ? +m[1] * 60 + +(m[2] || 0) : null;
}
