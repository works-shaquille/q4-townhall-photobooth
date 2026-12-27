import { FRAMES, SIZES, LAYOUTS, FILTERS, GROUPS, SONG, slotsFor, upgrade, clock, parseClock } from './data.js';
import { img, bg, bgUrl, ready, draw, canvas, place } from './render.js';
import { bake, usable } from './fx.js';
import { camera, setup as setupCamera } from './camera.js';
import * as store from './store.js';
import * as out from './export.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const [k, v] of Object.entries(props)) if (k.includes('-') || k === 'role') e.setAttribute(k, v); e.append(...kids); return e; };
const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + n); s.append(u); s.setAttribute('aria-hidden', 'true'); return s; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const mod = (a, n) => ((a % n) + n) % n;
const dpr = () => Math.min(2, devicePixelRatio || 1);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let toastT; const toast = t => { $('#toast').textContent = t; $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), 3200); };

/* ================= state ================= */
const fresh = () => ({ ver: 3, frame: 0, size: 'story', n: 2, v: 0, slots: Array.from({ length: 5 }, () => null), filter: 'asli', amt: 1, shade: true, song: { ...SONG } });
let S = fresh(), session = uid(), sel = -1, swapping = false, tab = 'foto', art;
const photos = new Map(); // id -> { blob, w, h, thumb }
const frame = () => FRAMES[S.frame];

/* ----- urungkan ----- */
let past = [], now = JSON.stringify(S);
function commit() { tidy(); const j = JSON.stringify(S); if (j === now) return; past.push(now); if (past.length > 40) past.shift(); now = j; $('#undo').disabled = false; keep(); }
$('#undo').onclick = () => { const j = past.pop(); if (!j) return; S = JSON.parse(j); S.slots = S.slots.map(s => s && photos.has(s.id) ? s : null); now = JSON.stringify(S); $('#undo').disabled = !past.length; sel = -1; swapping = false; refresh(); keep(); };

/* ----- filter: berlaku untuk semua foto, kecuali kotak yang punya filter sendiri (f, a) ----- */
const look = s => s?.f ? [s.f, s.a] : [S.filter, S.amt];
const filled = () => S.slots.slice(0, S.n).filter(Boolean);
function tidy() { // semua kotak filternya sama: jadikan filter bersama
  const a = filled(), one = new Set(a.map(s => look(s).join())); if (one.size !== 1) return;
  [S.filter, S.amt] = look(a[0]); for (const s of S.slots) if (s) { delete s.f; delete s.a; }
}
const mixed = () => filled().some(s => s.f);

/* ----- foto ----- */
async function decode(blob) {
  try { return await createImageBitmap(blob); } catch {}
  const u = URL.createObjectURL(blob), i = new Image(); i.src = u;
  try { await i.decode(); return Object.assign(i, {}); } finally { setTimeout(() => URL.revokeObjectURL(u), 1e4); }
}
async function addPhoto(blob, clean) {
  const src = await decode(blob), size = { width: src.naturalWidth || src.width, height: src.naturalHeight || src.height };
  let b = blob;
  if (!clean) { // kecilkan sekali di awal supaya memori tetap ringan
    const k = Math.min(1, 1600 / Math.max(size.width, size.height)), c = canvas(size.width * k, size.height * k), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
    b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); size.width = c.width; size.height = c.height; c.width = 0;
  }
  const t = canvas(120, 120), s = Math.max(120 / size.width, 120 / size.height); t.getContext('2d').drawImage(src, (120 - size.width * s) / 2, (120 - size.height * s) / 2, size.width * s, size.height * s);
  src.close?.();
  const id = uid(); photos.set(id, { blob: b, w: size.width, h: size.height, thumb: t });
  return id;
}
// kanvas siap pakai (sudah difilter) per foto; hanya yang sedang tampil yang disimpan
const pix = new Map();
const pixKey = (id, max, [f, a]) => [id, f, a, max].join('|');
function ready4(id, max, lk) {
  const key = pixKey(id, max, lk);
  if (!pix.has(key)) {
    const e = { c: null };
    e.p = (async () => { let b = await decode(photos.get(id).blob); if (b.naturalWidth) b = await createImageBitmap(b); const c = bake(b, max, ...lk); b.close?.(); e.c = c; return c; })().catch(() => { pix.delete(key); });
    pix.set(key, e);
  }
  return pix.get(key);
}
const VIEW = 900, stale = new Map(); // stale: gambar terakhir, dipakai selama versi baru diproses
function slotPhoto(i) {
  const s = S.slots[i]; if (!s || !photos.has(s.id)) return null;
  const e = ready4(s.id, VIEW, look(s));
  if (e.c) stale.set(s.id, e.c); else e.p.then(paint);
  const src = e.c || stale.get(s.id);
  return src ? { src, ...s } : null;
}
function prune() {
  const used = new Set(filled().map(s => pixKey(s.id, VIEW, look(s))));
  if (pix.size > used.size + 6) for (const k of [...pix.keys()]) if (!used.has(k)) pix.delete(k);
  for (const k of [...stale.keys()]) if (!S.slots.some(s => s?.id === k)) stale.delete(k);
}
async function samples() {
  return Promise.all([1, 2, 3, 4, 5].map(i => img(`img/contoh-${i}.webp`)));
}

/* ----- masukkan foto ke slot ----- */
const pose = id => ({ id, x: 0, y: 0, z: 1, flip: false });
function putPhoto(id, at = -1) {
  if (at < 0) at = S.slots.slice(0, S.n).findIndex(s => !s);
  if (at < 0) return false;
  S.slots[at] = pose(id); return true;
}
function fill() { // kotak baru langsung diisi foto yang belum terpakai
  const used = new Set(S.slots.slice(0, S.n).map(s => s?.id));
  for (const id of photos.keys()) if (!used.has(id) && !putPhoto(id)) break;
}
async function addFiles(files) {
  const list = files.filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)).slice(0, 30); let bad = files.length - list.length;
  if (list.length) toast(list.length > 1 ? `Memuat ${list.length} foto…` : 'Memuat foto…');
  for (const f of list) {
    try { const id = await addPhoto(f); if (sel >= 0 && list.length === 1) putPhoto(id, sel); else putPhoto(id); refresh(); } catch { bad++; }
  }
  if (bad) toast(`${bad} file tidak bisa dibuka. Pakai JPG, PNG, atau WebP.`); else if (list.length) toast(list.length > 1 ? `${list.length} foto masuk` : 'Foto masuk');
  commit(); refresh();
}
$('#files').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addFiles(f); };
function openCamera(only, auto) {
  const slots = slotsFor(S.size, S.n, S.v);
  let targets = only >= 0 ? [only] : slots.map((_, i) => i).filter(i => !S.slots[i]);
  if (!targets.length) targets = slots.map((_, i) => i);
  let k = 0;
  camera.open({
    auto: auto && targets.length > 1, shots: targets.length, aspects: targets.map(i => slots[i].w / slots[i].h), effect: look(S.slots[only])[0],
    async onShot(b, f, at) { const id = await addPhoto(b, true); if (k < targets.length) { const i = targets[k++]; putPhoto(id, i); Object.assign(S.slots[i], { f, a: 1, ...at }); } commit(); refresh(); },
    onClose(taken) { if (taken) sel = -1; refresh(); $('#save').focus({ preventScroll: true }); },
  });
}
setupCamera(addFiles);

/* ================= pilihan bersama ================= */
const SEG = {
  size: { items: Object.entries(SIZES).map(([id, z]) => [id, z.label]), get: () => S.size, set: v => { S.size = v; S.v = 0; } },
  n: { items: [1, 2, 3, 4, 5].map(n => [n, String(n)]), get: () => S.n, set: v => { S.n = v; S.v = 0; fill(); } },
  kind: { items: [['foto', 'Foto'], ['gif', 'GIF'], ['video', 'Video']], get: () => kind, set: v => { kind = v; } },
};
function seg(name, after) {
  const d = SEG[name];
  return d.items.map(([id, a]) => { const e = el('button', { type: 'button', 'aria-pressed': d.get() === id, onclick: () => { d.set(id); after(); } }, a); if (name === 'n') e.setAttribute('aria-label', `${a} foto`); return e; });
}

/* ================= beranda: slider semi 3D ================= */
const stage = $('#stage'), cards = []; let pos = 0, goal = 0, raf = 0, dummy, hiT;
function buildStage() {
  FRAMES.forEach((f, i) => { const c = el('canvas'), a = el('div', { className: 'fc', role: 'option', 'aria-label': f.name }, c); stage.append(a); cards.push({ a, c, key: '' }); });
}
async function face(i, big) { // gambar isi kartu; versi tajam hanya untuk yang di tengah
  const d = cards[i], f = FRAMES[i], key = [S.size, S.n, S.v, big].join();
  if (d.key === key || (!big && d.key === [S.size, S.n, S.v, true].join())) return;
  d.want = key;
  const b = await (big ? bg(f, S.size) : img(bgUrl(f, S.size, true))); if (d.want !== key) return;
  const z = SIZES[S.size], h = big ? Math.min(1400, d.a.clientHeight * dpr()) : 560, k = h / z.H;
  d.c.width = Math.round(z.W * k); d.c.height = Math.round(h);
  draw(d.c.getContext('2d'), k, { frame: f, size: S.size, n: S.n, v: S.v, song: SONG, bg: b, photo: j => ({ src: dummy[(j + i) % 5] }) }, art);
  d.key = key; d.a.classList.add('ok');
}
function home() { // hitung ulang ukuran kartu
  const z = SIZES[S.size], H = stage.clientHeight - 52, W = stage.clientWidth, h = Math.min(H, W * (S.size === 'story' ? .6 : .42) * z.H / z.W, 760);
  stage.style.setProperty('--h', h + 'px'); stage.style.setProperty('--w', h * z.W / z.H + 'px');
  stage.dataset.step = Math.max(h * z.W / z.H * (S.size === 'story' ? .8 : 1.02), 90);
  for (const s of $$('#home .seg')) s.replaceChildren(...seg(s.dataset.seg, home));
  turn(); settle();
}
function turn() {
  const step = +stage.dataset.step, N = FRAMES.length;
  cards.forEach((d, i) => {
    let o = mod(i - pos + N / 2, N) - N / 2; const a = Math.abs(o), far = a > 3;
    d.a.style.visibility = far ? 'hidden' : ''; if (far) return;
    const t = Math.min(1, a), q = Math.sign(o);
    d.a.style.transform = `translate3d(${q * (step * t + step * .74 * Math.max(0, a - 1))}px,0,${-190 * t - 110 * Math.max(0, a - 1)}px) rotateY(${-q * 34 * t}deg)`;
    d.a.style.zIndex = 50 - Math.round(a * 10); d.a.style.setProperty('--dim', Math.min(.5, a * .2));
    d.a.style.opacity = Math.min(1, 3 - a); face(i, false).catch(() => {});
  });
}
function settle() {
  const i = mod(Math.round(goal), FRAMES.length);
  S.frame = i; $('#fname').textContent = FRAMES[i].name; document.documentElement.style.setProperty('--tint', FRAMES[i].tint);
  cards.forEach((d, j) => { d.a.classList.toggle('mid', j === i); d.a.setAttribute('aria-selected', j === i); if (j !== i && d.key.endsWith('true')) { d.key = ''; if (Math.abs(mod(j - i + 8, 16) - 8) < 3) face(j, false).catch(() => {}); } });
  clearTimeout(hiT); hiT = setTimeout(() => { if (!$('#home').hidden) face(i, true).catch(() => {}); }, 220);
}
function go(to) { goal = to; settle(); if (calm.matches) { pos = goal; return turn(); } if (!raf) raf = requestAnimationFrame(tick); }
function tick() { pos += (goal - pos) * .17; if (Math.abs(goal - pos) < .002) { pos = goal; raf = 0; turn(); return; } turn(); raf = requestAnimationFrame(tick); }
{
  let d = null;
  stage.addEventListener('pointerdown', e => { if (e.button) return; d = { x: e.clientX, y: e.clientY, p: pos, t: performance.now(), hit: e.target.closest('.fc'), moved: false }; cancelAnimationFrame(raf); raf = 0; });
  addEventListener('pointermove', e => {
    if (d) { const dx = e.clientX - d.x; if (Math.abs(dx) > 6 && !d.moved) { d.moved = true; stage.setPointerCapture?.(e.pointerId); stage.classList.add('drag'); } if (d.moved) { pos = d.p - dx / stage.dataset.step; turn(); } }
    else if (e.pointerType === 'mouse' && !$('#home').hidden && !calm.matches) { // kartu tengah ikut miring sedikit
      const m = cards[S.frame]?.c, r = stage.getBoundingClientRect(); if (!m) return;
      m.style.transform = e.target.closest?.('.fc.mid') ? `rotateY(${((e.clientX - r.left) / r.width - .5) * 26}deg) rotateX(${-((e.clientY - r.top) / r.height - .5) * 12}deg)` : '';
    }
  });
  const end = e => {
    if (!d) return; const q = d; d = null; stage.classList.remove('drag');
    if (q.moved) { const v = (e.clientX - q.x) / Math.max(60, performance.now() - q.t); return go(Math.round(pos - (Math.abs(v) > .35 ? Math.sign(v) * .5 : 0))); }
    if (e.type === 'pointercancel') return go(Math.round(pos));
    const i = cards.findIndex(c => c.a === q.hit); if (i < 0) return go(Math.round(pos));
    if (i === S.frame) return enter(); go(Math.round(goal) + mod(i - S.frame + 8, 16) - 8);
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  let w = 0; stage.addEventListener('wheel', e => { const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0; if (!dx) return; e.preventDefault(); if (Date.now() - w < 260) return; w = Date.now(); go(Math.round(goal) + Math.sign(dx)); }, { passive: false });
  stage.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') go(Math.round(goal) - 1); else if (e.key === 'ArrowRight') go(Math.round(goal) + 1); else if (e.key === 'Enter') enter(); });
  $('#prev').onclick = () => go(Math.round(goal) - 1); $('#next').onclick = () => go(Math.round(goal) + 1);
}
$('#use').onclick = () => enter();

/* ================= editor ================= */
function show(id) { $('#home').hidden = id !== 'home'; $('#edit').hidden = id !== 'edit'; }
function enter() { show('edit'); past = []; now = JSON.stringify(S); $('#undo').disabled = true; sel = -1; swapping = false; tab = 'foto'; refresh(); }
$('#back').onclick = () => { keep(true); show('home'); goal = pos = S.frame; for (const d of cards) d.key = ''; home(); };

const view = $('#view'), hit = $('#hit'); let K = 1, paintQ = 0, curBg;
function layoutView() {
  const w = $('#work'), z = SIZES[S.size], pad = innerWidth < 900 ? 20 : 56, k = Math.min((w.clientWidth - pad) / z.W, (w.clientHeight - pad) / z.H);
  if (k <= 0) return; K = k;
  $('#card').style.width = z.W * k + 'px'; $('#card').style.height = z.H * k + 'px';
  view.width = Math.round(z.W * k * dpr()); view.height = Math.round(z.H * k * dpr());
}
function paint() { cancelAnimationFrame(paintQ); paintQ = requestAnimationFrame(() => {
  if ($('#edit').hidden || !curBg) return;
  draw(view.getContext('2d'), view.width / SIZES[S.size].W, { ...S, frame: frame(), bg: curBg, photo: slotPhoto }, art); prune();
}); }
$('#shade').onclick = () => { S.shade = !S.shade; commit(); shadeUI(); paint(); };
const shadeUI = () => $('#shade').setAttribute('aria-checked', S.shade !== false);
async function refresh() {
  if ($('#edit').hidden) return; shadeUI();
  document.documentElement.style.setProperty('--tint', frame().tint);
  if (sel >= S.n) sel = -1; if (sel < 0) swapping = false;
  slotsUI(); panel(); layoutView();
  const f = frame(), size = S.size; if (!curBg) curBg = await img(bgUrl(f, size, true));
  const b = await bg(f, size).catch(() => null); if (!b) return toast('Frame gagal dimuat. Cek koneksi, lalu coba lagi.');
  if (f === frame() && size === S.size) { curBg = b; paint(); }
}

/* ----- area sentuh di atas kanvas ----- */
function slotsUI() {
  const list = slotsFor(S.size, S.n, S.v), z = SIZES[S.size], had = document.activeElement?.dataset?.slot;
  hit.replaceChildren(...list.map((s, i) => {
    const b = el('button', { className: 'slot' + (i === sel ? ' sel' : '') + (swapping && i !== sel ? ' aim' : '') + (S.slots[i] ? '' : ' empty'), 'aria-label': S.slots[i] ? `Foto ${i + 1}, atur` : `Kotak ${i + 1} kosong, isi foto` });
    b.dataset.slot = i; b.style.cssText = `left:${s.x / z.W * 100}%;top:${s.y / z.H * 100}%;width:${s.w / z.W * 100}%;height:${s.h / z.H * 100}%;rotate:${s.r}rad`;
    if (!S.slots[i]) b.append(icon('cam')); return b;
  }));
  const [px, py, ps] = z.player, p = el('button', { className: 'song', 'aria-label': 'Ubah teks lagu', onclick: () => { tab = 'lagu'; sel = -1; slotsUI(); panel(); } });
  p.style.cssText = `left:${(px - 8) / z.W * 100}%;top:${(py - 8) / z.H * 100}%;width:${(408 * ps + 16) / z.W * 100}%;height:${(182 * ps + 16) / z.H * 100}%`; hit.append(p);
  if (had !== undefined) $(`[data-slot="${had}"]`, hit)?.focus({ preventScroll: true });
}
function pick(i) {
  if (swapping && sel >= 0 && i !== sel) { [S.slots[sel], S.slots[i]] = [S.slots[i], S.slots[sel]]; swapping = false; sel = i; commit(); return refresh(); }
  sel = i; swapping = false; if (tab !== 'filter') tab = 'foto'; slotsUI(); panel();
}
{
  const pts = new Map(); let g = null;
  const at = (x, y) => document.elementsFromPoint(x, y).find(e => e.dataset?.slot !== undefined);
  const clampPose = s => { s.x = Math.max(-1, Math.min(1, s.x)); s.y = Math.max(-1, Math.min(1, s.y)); s.z = Math.max(1, Math.min(4, s.z)); };
  hit.addEventListener('pointerdown', e => {
    const b = e.target.closest('.slot'); if (!b || e.button) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) g = { i: +b.dataset.slot, x: e.clientX, y: e.clientY, s0: S.slots[+b.dataset.slot] && { ...S.slots[+b.dataset.slot] }, moved: false, over: null };
    else if (g && pts.size === 2) { const [a, c] = [...pts.values()]; g.d0 = Math.hypot(a[0] - c[0], a[1] - c[1]); g.z0 = S.slots[g.i]?.z || 1; }
  });
  addEventListener('pointermove', e => {
    if (!g || !pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    const s = S.slots[g.i]; if (!s) return;
    if (pts.size === 2) { const [a, c] = [...pts.values()]; s.z = g.z0 * Math.hypot(a[0] - c[0], a[1] - c[1]) / (g.d0 || 1); g.moved = g.pinch = true; clampPose(s); return paint(); }
    const dx = e.clientX - g.x, dy = e.clientY - g.y; if (!g.moved && Math.hypot(dx, dy) < 6) return;
    if (!g.moved) { g.moved = true; if (sel !== g.i) { sel = g.i; if (tab !== 'filter') tab = 'foto'; slotsUI(); panel(); } }
    if (g.pinch) return;
    const o = at(e.clientX, e.clientY), over = o && +o.dataset.slot !== g.i ? +o.dataset.slot : null;
    if (over !== g.over) { g.over = over; $$('.slot', hit).forEach((n, j) => n.classList.toggle('drop', j === over)); }
    const p = photos.get(s.id), box = slotsFor(S.size, S.n, S.v)[g.i], q = place(box, { width: p.w, height: p.h }, { z: s.z });
    const rx = (q.w - box.w) / 2 * K, ry = (q.h - box.h) / 2 * K;
    if (over === null) { s.x = rx > 1 ? g.s0.x + dx / rx : 0; s.y = ry > 1 ? g.s0.y + dy / ry : 0; clampPose(s); paint(); }
  });
  const end = e => {
    if (!pts.delete(e.pointerId) || !g || pts.size) return; const q = g; g = null;
    if (e.type === 'pointercancel') { if (q.s0) S.slots[q.i] = q.s0; return refresh(); }
    if (q.over !== null) { S.slots[q.i] = q.s0; [S.slots[q.i], S.slots[q.over]] = [S.slots[q.over], S.slots[q.i]]; sel = q.over; commit(); toast('Foto ditukar'); return refresh(); }
    if (q.moved) { commit(); return panel(); }
    pick(q.i);
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  hit.addEventListener('click', e => { const b = e.target.closest('.slot'); if (b && e.detail === 0) pick(+b.dataset.slot); });
  hit.addEventListener('keydown', e => { const i = +e.target.dataset?.slot, s = S.slots[i]; if (!s || !e.key.startsWith('Arrow')) return; e.preventDefault(); s[/Left|Right/.test(e.key) ? 'x' : 'y'] += /Left|Up/.test(e.key) ? -.08 : .08; clampPose(s); paint(); commit(); });
  let wt; hit.addEventListener('wheel', e => { const b = e.target.closest('.slot.sel'), s = b && S.slots[sel]; if (!s) return; e.preventDefault(); s.z *= Math.exp(-e.deltaY / 500); clampPose(s); paint(); clearTimeout(wt); wt = setTimeout(() => { commit(); panel(); }, 250); }, { passive: false });
  // lepas file atau foto dari daftar langsung ke kotak
  const w = $('#work');
  w.addEventListener('dragover', e => { e.preventDefault(); const o = e.target.closest?.('.slot'); $$('.slot', hit).forEach(n => n.classList.toggle('drop', n === o)); });
  w.addEventListener('dragleave', () => $$('.drop', hit).forEach(n => n.classList.remove('drop')));
  w.addEventListener('drop', e => { e.preventDefault(); const o = e.target.closest?.('.slot'), id = e.dataTransfer.getData('text/x-foto'); if (o) sel = +o.dataset.slot; if (id && photos.has(id)) { if (putPhoto(id, o ? sel : -1)) commit(); refresh(); } else if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); });
}

/* ================= panel ================= */
const TABS = { foto: ['Foto', tabFoto], layout: ['Layout', tabLayout], filter: ['Filter', tabFilter], lagu: ['Lagu', tabLagu], frame: ['Frame', tabFrame] };
function panel() {
  $('#tabs').replaceChildren(...Object.entries(TABS).map(([id, [t]]) => el('button', { role: 'tab', 'aria-selected': id === tab, textContent: t, onclick: () => { tab = id; panel(); } })));
  const b = $('#body'), same = b.dataset.tab === tab, y = b.scrollTop, x = same ? $$('.strip', b).map(s => s.scrollLeft) : [];
  b.dataset.tab = tab; b.replaceChildren(...TABS[tab][1]().filter(Boolean)); b.scrollTop = same ? y : 0;
  $$('.strip', b).forEach((s, i) => { if (x[i] !== undefined) s.scrollLeft = x[i]; else $('[aria-pressed=true]', s)?.scrollIntoView({ block: 'nearest', inline: 'center' }); });
}
const group = (t, ...k) => el('div', { className: 'group' }, el('h3', { textContent: t }), ...k);

function tabFoto() {
  const s = sel >= 0 ? S.slots[sel] : null, used = id => S.slots.slice(0, S.n).flatMap((q, i) => q?.id === id ? [i + 1] : []);
  const free = S.slots.slice(0, S.n).filter(q => !q).length || S.n;
  const way = (ic, t, fn, main) => el('button', { className: main ? 'main' : 'ghost', onclick: fn }, icon(ic), t);
  const upload = way('up', 'Upload', () => $('#files').click());
  const add = s ? el('div', { className: 'rowb' }, way('cam', 'Foto Ulang', () => openCamera(sel), true), upload)
    : sel >= 0 || free < 2 ? el('div', { className: 'rowb' }, way('cam', 'Buka Kamera', () => openCamera(sel), true), upload)
    : el('div', { className: 'ways' }, way('burst', `Langsung ${free} Foto`, () => openCamera(-1, true), true), way('cam', 'Satu-satu', () => openCamera(-1)), upload);
  const tray = photos.size ? el('div', { className: 'tray strip' }, ...[...photos].map(([id, p]) => {
    const c = el('canvas', { width: 120, height: 120 }); c.getContext('2d').drawImage(p.thumb, 0, 0);
    const u = used(id), b = el('button', { className: 'ph', draggable: true, 'aria-label': u.length ? `Foto dipakai di kotak ${u.join(', ')}` : 'Foto belum dipakai',
      onclick: () => { if (sel >= 0) { S.slots[sel] = pose(id); } else if (!putPhoto(id)) return toast('Semua kotak terisi. Ketuk satu kotak dulu, baru pilih foto penggantinya.'); commit(); refresh(); },
      ondragstart: e => e.dataTransfer.setData('text/x-foto', id) }, c);
    if (u.length) b.append(el('span', { textContent: u.join(', ') }));
    return el('div', { className: 'cell' }, b, el('button', { className: 'kill', 'aria-label': 'Hapus foto ini', onclick: () => { photos.delete(id); S.slots = S.slots.map(q => q?.id === id ? null : q); past = []; now = JSON.stringify(S); $('#undo').disabled = true; keep(); refresh(); } }, icon('x')));
  })) : null;
  const tools = s && group(`Kotak ${sel + 1}`,
    el('label', { className: 'range' }, 'Zoom', el('input', { type: 'range', id: 'zoom', min: 1, max: 4, step: .01, value: s.z, oninput: e => { s.z = +e.target.value; paint(); }, onchange: commit })),
    el('div', { className: 'rowb thin' },
      S.n > 1 && el('button', { className: 'ghost', 'aria-pressed': swapping, onclick: () => { swapping = !swapping; slotsUI(); panel(); } }, icon('swap'), 'Tukar'),
      el('button', { className: 'ghost', onclick: () => { s.flip = !s.flip; commit(); paint(); } }, icon('flip'), 'Balik'),
      el('button', { className: 'ghost', onclick: () => { S.slots[sel] = null; commit(); refresh(); } }, icon('x'), 'Lepas')),
    el('p', { className: 'note', textContent: swapping ? 'Ketuk kotak lain untuk menukar isinya.' : 'Geser foto di frame untuk atur posisi.' }));
  if (tools) $$('.rowb', tools).forEach(r => [...r.childNodes].forEach(n => n.nodeType === 3 && n.remove()));
  const hint = !s && (photos.size ? el('p', { className: 'note', textContent: sel >= 0 ? `Pilih foto untuk kotak ${sel + 1}.` : 'Ketuk kotak di frame untuk mengganti, menggeser, atau menukar foto.' })
    : el('p', { className: 'note' }, 'Ambil foto langsung atau upload dari perangkat. ', el('button', { className: 'link', textContent: 'Coba Pakai Foto Contoh', onclick: useSamples })));
  const again = photos.size > 0 && sel < 0 && el('button', { className: 'link', textContent: 'Mulai Sesi Baru', onclick: restart });
  const list = tray && group(sel >= 0 ? `Ganti Kotak ${sel + 1} Dengan` : 'Foto Kamu', tray);
  return s ? [tools, list, add] : [add, list, hint, again];
}
// foto sesi sekarang sudah ada di riwayat, jadi aman dikosongkan
async function restart() {
  await keep(true); photos.clear(); pix.clear(); stale.clear(); session = uid();
  S = { ...S, slots: fresh().slots, filter: 'asli', amt: 1, song: { ...SONG } }; past = []; now = JSON.stringify(S); $('#undo').disabled = true; sel = -1; refresh(); toast('Sesi baru. Foto sebelumnya ada di Riwayat.');
}
async function useSamples() {
  for (let i = 1; i <= 5; i++) { const b = await (await fetch(`img/contoh-${i}.webp`)).blob(); putPhoto(await addPhoto(b)); }
  commit(); refresh();
}

function mini(size, n, v) { // gambar kecil susunan
  const z = SIZES[size], ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', `0 0 ${z.W} ${z.H}`);
  for (const q of slotsFor(size, n, v)) { const r = document.createElementNS(ns, 'rect'); for (const [k, x] of Object.entries({ x: q.x, y: q.y, width: q.w, height: q.h, rx: 14, transform: `rotate(${q.r * 180 / Math.PI} ${q.x + q.w / 2} ${q.y + q.h / 2})` })) r.setAttribute(k, x); s.append(r); }
  const [x, y, w] = z.player, l = document.createElementNS(ns, 'rect'); for (const [k, q] of Object.entries({ x, y: y + 60 * w, width: 408 * w, height: 18, rx: 9, opacity: .45 })) l.setAttribute(k, q); s.append(l); return s;
}
function tabLayout() {
  const done = () => { sel = -1; commit(); refresh(); };
  return [
    group('Jumlah Foto', el('div', { className: 'seg' }, ...seg('n', done))),
    group('Susunan', el('div', { className: 'lay strip' }, ...LAYOUTS[SIZES[S.size].bg][S.n].map((l, v) => el('button', { 'aria-pressed': S.v === v, onclick: () => { S.v = v; done(); } }, mini(S.size, S.n, v), l.name)))),
    group('Ukuran', el('div', { className: 'seg' }, ...seg('size', done))),
  ];
}

let chips = { src: null, map: new Map() }, pack = '';
function setLook(f, a) { const s = S.slots[sel]; if (sel >= 0 && s) Object.assign(s, { f, a }); else { S.filter = f; S.amt = a; for (const q of S.slots) if (q) { delete q.f; delete q.a; } } }
function tabFilter() {
  const own = sel >= 0 && S.slots[sel], first = own || S.slots.find(Boolean), src = first && photos.get(first.id)?.thumb || dummyThumb();
  if (chips.src !== src) chips = { src, map: new Map() };
  const [on, amt] = own ? look(own) : mixed() ? ['', 1] : [S.filter, S.amt];
  pack ||= FILTERS.find(f => f.id === on)?.g || 'gaya';
  return [
    el('div', { className: 'seg' }, ...Object.entries(GROUPS).map(([g, t]) => el('button', { 'aria-pressed': pack === g, textContent: t, onclick: () => { pack = g; delete $('#body').dataset.tab; panel(); } }))),
    el('div', { className: 'fil strip' }, ...FILTERS.filter(f => (!f.g || f.g === pack) && usable(f)).map(f => {
      let c = chips.map.get(f.id); if (!c) chips.map.set(f.id, c = bake(src, 112, f.id));
      return el('button', { 'aria-pressed': on === f.id, onclick: () => { setLook(f.id, 1); commit(); panel(); paint(); } }, c, f.name);
    })),
    on && on !== 'asli' && el('label', { className: 'range' }, 'Kekuatan', el('input', { type: 'range', id: 'amt', min: .1, max: 1, step: .05, value: amt, oninput: e => { setLook(on, +e.target.value); paint(); }, onchange: commit })),
    own ? el('p', { className: 'note' }, `Hanya untuk foto ${sel + 1}. `, el('button', { className: 'link', textContent: 'Atur Semua Foto', onclick: () => { sel = -1; slotsUI(); panel(); } }))
      : el('p', { className: 'note', textContent: 'Untuk semua foto. Ketuk satu foto kalau mau beda.' }),
  ];
}
let dt; function dummyThumb() { if (!dt) { dt = canvas(120, 120); const d = dummy[0], s = Math.max(120 / d.width, 120 / d.height); dt.getContext('2d').drawImage(d, (120 - d.width * s) / 2, (120 - d.height * s) / 2, d.width * s, d.height * s); } return dt; }

function tabLagu() {
  const g = S.song;
  const text = (k, t) => el('label', { className: 'field' }, t, el('input', { id: 'song-' + k, value: g[k], maxLength: 40, autocomplete: 'off', onfocus: e => { if (e.target.value === SONG[k]) e.target.select(); }, oninput: e => { g[k] = e.target.value; paint(); }, onchange: commit }));
  const range = el('input', { type: 'range', id: 'song-pos', min: 0, max: g.dur, step: 1, value: g.cur, oninput: e => { g.cur = +e.target.value; $('#song-cur').value = clock(g.cur); paint(); }, onchange: commit });
  const time = (k, t) => el('label', { className: 'field' }, t, el('input', { id: 'song-' + k, value: clock(g[k]), inputMode: 'text', maxLength: 6, autocomplete: 'off', placeholder: '3:21',
    oninput: e => { const v = parseClock(e.target.value); e.target.setAttribute('aria-invalid', v === null); if (v === null) return; g[k] = v; if (k === 'dur') { g.dur = Math.max(1, v); g.cur = Math.min(g.cur, g.dur); range.max = g.dur; } else g.cur = Math.min(v, g.dur); range.value = g.cur; paint(); },
    onchange: e => { e.target.value = clock(g[k]); e.target.setAttribute('aria-invalid', false); commit(); } }));
  return [
    text('label', 'Baris Atas'), text('title', 'Judul Lagu'), el('label', { className: 'field' }, 'Baris Bawah (tetap)', el('input', { id: 'song-sub', value: SONG.sub, disabled: true })),
    el('div', { className: 'two' }, time('cur', 'Menit Sekarang'), time('dur', 'Durasi Lagu')),
    el('label', { className: 'range' }, 'Posisi', range),
    group('Warna Teks', el('div', { className: 'seg' }, ...['putih', 'hitam'].map(c => el('button', { 'aria-pressed': g.ink === c, textContent: c === 'putih' ? 'Putih' : 'Hitam', onclick: () => { g.ink = c; commit(); panel(); paint(); } })))),
    el('button', { className: 'link', textContent: 'Kembalikan Teks Awal', onclick: () => { S.song = { ...SONG }; commit(); panel(); paint(); } }),
  ];
}
function tabFrame() {
  return [el('div', { className: 'frs strip' }, ...FRAMES.map((f, i) => el('button', { 'aria-pressed': i === S.frame, onclick: () => { S.frame = i; commit(); refresh(); } }, el('img', { src: bgUrl(f, S.size, true), alt: '', loading: 'lazy' }), f.name)))];
}

/* ================= simpan ================= */
let kind = 'foto', type = 'image/jpeg', pace = 500, result = null, url = '', job = 0, live = 0, manual = false;
const PACE = [[800, 'Santai'], [500, 'Normal'], [300, 'Cepat']];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const weigh = b => b > 1e6 ? (b / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
$('#save').onclick = () => { if (!S.slots.slice(0, S.n).some(Boolean)) { tab = 'foto'; panel(); return toast('Isi dulu minimal satu foto.'); } manual = false; $('#out').showModal(); output(); out.canSave().then(ok => { manual = !ok; info(); }); };
const opts = async () => ({ ...S, frame: frame(), bg: await bg(frame(), S.size) });
async function pull(max, list) { // list: [{id, f, a}] -> peta 'id|filter|kekuatan|max' ke kanvas
  const m = new Map(); for (const s of list) { const k = pixKey(s.id, max, look(s)), e = ready4(s.id, max, look(s)), c = e.c || await e.p; if (!c) throw Error('foto'); m.set(k, c); }
  if (max !== VIEW) for (const k of [...pix.keys()]) if (k.endsWith('|' + max)) pix.delete(k);
  return s => m.get(pixKey(s.id, max, look(s)));
}
const rollList = () => { const a = filled(), on = new Set(a.map(s => s.id)); return [...a, ...[...photos.keys()].filter(id => !on.has(id)).map(id => ({ id }))].slice(0, 12); };
function drop() { cancelAnimationFrame(live); result = null; if (url) URL.revokeObjectURL(url); url = ''; }

async function output() {
  const me = ++job; drop();
  $('#out .seg').replaceChildren(...seg('kind', output));
  const z = SIZES[S.size], v = $('#out-view'), o = $('#out-opt'), go = $('#out-go'), many = photos.size > 1; $('#out-info').textContent = '';
  o.replaceChildren(el('div', { className: 'seg' }, ...(kind === 'foto' ? [['image/jpeg', 'JPG'], ['image/png', 'PNG']].map(([t, n]) => el('button', { 'aria-pressed': type === t, textContent: n, onclick: () => { type = t; output(); } }))
    : PACE.map(([t, n]) => el('button', { 'aria-pressed': pace === t, textContent: n, onclick: () => { pace = t; output(); } })))));
  v.style.setProperty('--ar', z.W / z.H); go.disabled = true; go.hidden = false;
  if (kind === 'foto') {
    v.replaceChildren(el('p', { className: 'note', textContent: 'Menyiapkan foto…' })); go.textContent = 'Menyiapkan…';
    try {
      const m = await pull(1600, filled()); if (me !== job) return;
      const b = await out.photo({ ...await opts(), photo: i => S.slots[i] && { src: m(S.slots[i]), ...S.slots[i] } }, art, type); if (me !== job) return;
      done(b, type === 'image/png' ? 'png' : 'jpg');
    } catch { if (me === job) fail(); }
    return;
  }
  if (!many) { o.replaceChildren(); v.replaceChildren(el('p', { className: 'note', textContent: `${kind === 'gif' ? 'GIF' : 'Video'} butuh minimal 2 foto. Tambah foto dulu di tab Foto; foto yang tidak muat di frame juga ikut diputar.` })); go.textContent = 'Tambah Foto'; go.disabled = false; go.onclick = () => { $('#out').close(); tab = 'foto'; sel = -1; refresh(); }; return; }
  const name = kind === 'gif' ? 'GIF' : 'Video';
  v.replaceChildren(el('p', { className: 'note', textContent: 'Menyiapkan pratinjau…' })); go.textContent = `Bikin ${name}`;
  try {
    const list = rollList(), m = await pull(VIEW, list); if (me !== job) return;
    const roll = list.map(s => ({ src: m(s), ...s })), op = await opts(); if (me !== job) return;
    const r = out.reel(op, art, 420, roll, pace); v.replaceChildren(r.c); let last = -1; const t0 = performance.now();
    const loop = t => { if (me !== job || !$('#out').open || result) return r.free(); const s = Math.floor((t - t0) / pace); if (s !== last && s >= 0) { r.at(s); last = s; } live = requestAnimationFrame(loop); }; r.at(0); live = requestAnimationFrame(loop);
    $('#out-info').textContent = `${roll.length} foto bergantian di setiap kotak.` + (kind === 'video' ? ` Durasi ${out.SECONDS} detik.` : ''); go.disabled = false;
    go.onclick = async () => {
      go.disabled = true; const tick = p => { if (me === job) go.textContent = `Membuat ${name}… ${Math.round(p * 100)}%`; }; tick(0);
      try { const b = await out[kind](op, art, roll, pace, tick); if (me === job) done(b, kind === 'gif' ? 'gif' : b.type.includes('webm') ? 'webm' : 'mp4'); } catch (e) { if (me === job) fail(e.message?.startsWith('Browser') ? e.message : ''); }
    };
  } catch { if (me === job) fail(); }
}
function fail(t) { $('#out-info').textContent = t || 'Gagal dibuat. Coba lagi, atau pakai foto yang lebih sedikit.'; const g = $('#out-go'); g.textContent = 'Coba Lagi'; g.disabled = false; g.onclick = output; }
function info() {
  if (!result) return; 
  $('#out-info').textContent = (kind === 'video' ? `Durasi ${out.SECONDS} detik. ` : '') + `Ukuran file ${weigh(result.b.size)}.` + (kind === 'foto' && S.slots.slice(0, S.n).some(s => !s) ? ' Masih ada kotak yang kosong.' : '') + (manual ? ' Tahan gambarnya (atau klik kanan), lalu pilih simpan.' : ''); $('#out-go').hidden = manual;
}
function done(b, ext) {
  result = { b }; cancelAnimationFrame(live); url = URL.createObjectURL(b);
  $('#out-view').replaceChildren(ext === 'mp4' || ext === 'webm' ? el('video', { src: url, autoplay: true, loop: true, muted: true, playsInline: true, controls: true }) : el('img', { src: url, alt: 'Hasil photobooth' }));
  const g = $('#out-go'), name = `townhall-q4-${slug(frame().name)}-${SIZES[S.size].label.toLowerCase()}.${ext}`;
  g.disabled = false; g.textContent = out.shares(b) ? 'Simpan / Bagikan' : `Simpan ${ext.toUpperCase()}`; info(); keep(true);
  g.onclick = async () => { const r = await out.save(b, name); if (r === 'ok') toast('Tersimpan'); else if (r === 'manual') { manual = true; info(); } };
}
$('#out').addEventListener('close', () => { job++; drop(); $('#out-view').replaceChildren(); $('#out-go').hidden = false; paint(); });
for (const d of $$('dialog')) { $('[data-close]', d).onclick = () => d.close(); d.addEventListener('click', e => e.target === d && d.close()); }

/* ================= riwayat di browser ================= */
let keepT;
function keep(nowish) { clearTimeout(keepT); if (nowish) return store1(); keepT = setTimeout(store1, 1200); }
async function store1() {
  if (!photos.size || !curBg) return;
  const id = session, state = JSON.parse(JSON.stringify(S)), list = [...photos].map(([id, p]) => ({ id, blob: p.blob }));
  const z = SIZES[S.size], c = canvas(z.W * .4, z.H * .4); draw(c.getContext('2d'), .4, { ...S, frame: frame(), bg: curBg, photo: slotPhoto }, art);
  const thumb = await new Promise(r => c.toBlob(r, 'image/jpeg', .8));
  await store.put({ id, time: Date.now(), state, thumb, photos: list }).catch(e => { if (e?.name === 'QuotaExceededError') toast('Memori browser penuh. Hapus sebagian riwayat.'); });
}
async function history() {
  const list = await store.all(), box = $('#hist-list'); $$('img', box).forEach(i => URL.revokeObjectURL(i.src)); $('#hist-clear').hidden = !list.length;
  box.replaceChildren(...(list.length ? list.map(r => el('figure', {},
    el('button', { className: 'open', 'aria-label': 'Buka lagi', onclick: () => reopen(r) }, el('img', { src: URL.createObjectURL(r.thumb), alt: '' })),
    el('figcaption', {}, el('time', { textContent: new Date(r.time).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }), el('span', { className: 'acts' }, el('button', { className: 'link', textContent: 'Simpan', onclick: async () => { await reopen(r); $('#save').click(); } }), sure('Hapus', async () => { await store.del(r.id); if (r.id === session) session = uid(); history(); }))))) : [el('p', { className: 'empty', textContent: 'Belum ada foto. Hasil yang kamu buat otomatis muncul di sini.' })]));
}
function sure(t, fn) { const b = el('button', { className: 'link', textContent: t, onclick: () => { if (b.dataset.y) return fn(); b.dataset.y = 1; b.textContent = 'Yakin?'; setTimeout(() => { delete b.dataset.y; b.textContent = t; }, 2500); } }); return b; }
{ const b = $('#hist-clear'); b.onclick = async () => { if (!b.dataset.y) { b.dataset.y = 1; b.textContent = 'Yakin Hapus Semua?'; return setTimeout(() => { delete b.dataset.y; b.textContent = 'Hapus Semua'; }, 2500); } await store.clear(); session = uid(); history(); }; }
async function reopen(r) {
  photos.clear(); pix.clear(); stale.clear(); const map = {};
  for (const p of r.photos) try { map[p.id] = await addPhoto(p.blob, true); } catch {}
  S = { ...fresh(), ...upgrade(r.state) }; S.slots = S.slots.map(s => s && map[s.id] ? { ...s, id: map[s.id] } : null); session = r.id; curBg = null;
  $('#hist').close(); enter();
}
$('[data-go=riwayat]').onclick = () => { $('#hist').showModal(); history(); };

/* ================= terang / gelap ================= */
{
  const sys = matchMedia('(prefers-color-scheme: dark)'), b = $('#theme'); let own = null; try { own = localStorage.getItem('pb-tema'); } catch {}
  const set = () => { const dark = own ? own === 'gelap' : sys.matches; document.documentElement.dataset.mode = dark ? 'gelap' : 'terang'; b.replaceChildren(icon(dark ? 'sun' : 'moon')); b.setAttribute('aria-label', dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'); $('meta[name=theme-color]').content = dark ? '#121615' : '#ffffff'; };
  b.onclick = () => { own = document.documentElement.dataset.mode === 'gelap' ? 'terang' : 'gelap'; try { localStorage.setItem('pb-tema', own); } catch {} set(); };
  sys.addEventListener('change', set); set();
}

/* ================= mulai ================= */
let rz; new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if ($('#home').hidden) { layoutView(); paint(); } else { for (const d of cards) if (d.key.endsWith('true')) d.key = ''; home(); } }, 60); }).observe(document.body);
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !$('#edit').hidden && !/INPUT/.test(document.activeElement?.tagName)) { e.preventDefault(); $('#undo').click(); } if (e.key === 'Escape') { if (!$('#cam').hidden) camera.close(); else if (sel >= 0 && !$('dialog[open]')) { sel = -1; swapping = false; slotsUI(); panel(); } } });
$('#work').addEventListener('pointerdown', e => { if (!e.target.closest('#hit button') && sel >= 0) { sel = -1; swapping = false; slotsUI(); panel(); } });
buildStage();
Promise.all([ready, samples()]).then(([a, d]) => { art = a; dummy = d; home(); }).catch(() => { $('#fname').textContent = 'Gagal memuat. Muat ulang halaman.'; });
