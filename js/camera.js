// Kamera: depan/belakang, flash, timer 8 atau 10 detik, jepret langsung semua atau satu-satu, efek langsung kelihatan.
import { FILTERS } from './data.js';
import { canvas } from './render.js';
import { makeFx, bake, usable } from './fx.js';
const $ = s => document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));
let stream, facing = 'user', flash = false, secs = 8, run = 0, job, fx, raf = 0, frozen = null, effect = 'asli', wide = false, lens = null, crop = { x: 0, y: 0 }, told = false;

export const camera = {
  // auto = true: sekali tekan, semua foto diambil berurutan. auto = false: satu-satu, tiap foto bisa diulang.
  async open(o) {
    job = { ...o, taken: 0 }; effect = o.effect; frozen = null; run = 0; lens = null; crop = { x: 0, y: .25 };
    wide = o.aspects.some(a => a > 1.15); // kotak landscape: mulai dari sudut terlebar supaya orangnya tidak kebesaran
    if (o.auto && !secs) secs = 8;
    $('#cam').hidden = false; $('#edit').inert = true; $('#cam-count').textContent = ''; $('#cam-review').hidden = true; $('#cam-fx').replaceChildren();
    aspect(); ui(); $('#cam-close').focus({ preventScroll: true }); await start();
  },
  close,
};
const mirrored = () => facing === 'user';
// Pratinjau selalu gambar kamera yang utuh. Kotak terang (#cam-guide) = bagian yang masuk frame, sama persis dengan place() di render.js.
function aspect() {
  const v = $('#cam-video'), full = v.videoWidth ? v.videoWidth / v.videoHeight : 3 / 4, want = job.aspects[Math.min(job.taken, job.shots - 1)];
  const w = Math.min(1, want / full), h = Math.min(1, full / want), g = $('#cam-guide').style;
  $('#cam-box').style.setProperty('--ar', full);
  g.width = w * 100 + '%'; g.height = h * 100 + '%'; g.left = (1 - w) / 2 * (1 - crop.x) * 100 + '%'; g.top = (1 - h) / 2 * (1 - crop.y) * 100 + '%';
}
function ui() {
  const left = job.shots - job.taken, busy = !!run;
  $('#cam-info').textContent = `Foto ${Math.min(job.taken + 1, job.shots)} dari ${job.shots}`;
  $('#cam-done').hidden = !job.taken || busy || !!frozen; $('#cam-flip').disabled = busy;
  $('#cam-shoot').classList.toggle('on', busy); $('#cam-shoot').setAttribute('aria-label', busy ? 'Berhenti' : job.auto ? `Mulai ${left} foto` : 'Ambil foto');
  $('#cam-flash').setAttribute('aria-pressed', flash); $('#cam-flash span').textContent = flash ? 'Flash nyala' : 'Flash mati';
  $('#cam-timer').replaceChildren(...(job.auto ? [8, 10] : [0, 8, 10]).map(n => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n ? `${n} detik` : 'Tanpa Timer'; b.setAttribute('aria-pressed', n === secs); b.disabled = busy; b.onclick = () => { secs = n; ui(); }; return b; }));
  $('#cam-zoom').hidden = !lens || !!frozen; $('#cam-zoom').replaceChildren(...(lens ? [[true, lens.label], [false, '1×']] : []).map(([w, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', w === wide); b.setAttribute('aria-label', w ? 'Sudut lebar' : 'Sudut normal'); b.disabled = busy; b.onclick = () => setWide(w); return b; }));
  $('#cam').classList.toggle('busy', busy); $('#cam').classList.toggle('review', !!frozen);
  $('#cam-hint').textContent = frozen ? '' : busy ? '' : job.auto ? `Sekali tekan untuk ${left} foto, jeda ${secs} detik.` : '';
}
async function start() {
  stop(); $('#cam-fail').hidden = true; $('#cam-shoot').disabled = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('none');
    const s = await grab(lens?.id && wide ? { deviceId: { exact: lens.id } } : { facingMode: { ideal: facing } });
    if ($('#cam').hidden) return s.getTracks().forEach(t => t.stop());
    stream = s; const v = $('#cam-video'); v.srcObject = s; await v.play().catch(() => {});
    v.classList.toggle('mirror', mirrored());
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    $('#cam-flip').hidden = cams.length < 2 && !matchMedia('(pointer:coarse)').matches;
    await widest(cams); if ($('#cam').hidden) return; aspect(); ui(); $('#cam-shoot').disabled = false;
    if (!told) { told = true; note('Bagian yang terang yang masuk ke frame. Geser kotaknya kalau perlu.'); }
    live(); setTimeout(chips, 500); if (flash) torchNote();
  } catch (e) {
    $('#cam-fail').hidden = false;
    $('#cam-why').textContent = e.name === 'NotFoundError' ? 'Perangkat ini tidak punya kamera.' : e.name === 'NotReadableError' ? 'Kamera sedang dipakai aplikasi lain. Tutup dulu, lalu coba lagi.' : 'Izin kamera belum diberikan, atau halaman ini dibuka di aplikasi yang tidak mengizinkan kamera.';
  }
}
// 4:3 = seluruh sensor di kebanyakan HP. resizeMode none: browser jangan ikut memotong. zoom: minta izin mengatur zoom kalau ada.
async function grab(who) {
  const base = { ...who, width: { ideal: 1920 }, height: { ideal: 1440 } };
  try { return await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...base, resizeMode: { ideal: 'none' }, zoom: true } }); }
  catch (e) { if (!['TypeError', 'OverconstrainedError'].includes(e.name)) throw e; return navigator.mediaDevices.getUserMedia({ audio: false, video: base }); }
}
// Cari sudut terlebar: zoom di bawah 1× kalau didukung, atau lensa ultra wide belakang di iPhone.
async function widest(cams) {
  if (lens?.id) return;
  let z; try { z = track().getCapabilities?.().zoom; } catch {}
  if (z && z.min < 1 && z.max >= 1) { const v = Math.max(z.min, .5); lens = { zoom: v, label: v.toFixed(1).replace('.', ',') + '×' }; return zoomTo(wide ? v : 1); }
  if (z && track().getSettings().zoom > z.min) await zoomTo(z.min);
  const u = !mirrored() && cams.find(d => /ultra/i.test(d.label) && !/front|depan/i.test(d.label));
  if (u) { lens = { id: u.deviceId, label: '0,5×' }; if (wide) { stream.getTracks().forEach(t => t.stop()); try { const s = await grab({ deviceId: { exact: u.deviceId } }); if ($('#cam').hidden) return s.getTracks().forEach(t => t.stop()); stream = s; const v = $('#cam-video'); v.srcObject = s; await v.play().catch(() => {}); } catch { lens = null; wide = false; await start(); } } }
}
const zoomTo = z => track().applyConstraints({ advanced: [{ zoom: z }] }).catch(() => {});
async function setWide(w) { if (run || frozen || w === wide) return; wide = w; ui(); if (lens.zoom) await zoomTo(w ? lens.zoom : 1); else await start(); }
function stop() { cancelAnimationFrame(raf); raf = 0; stream?.getTracks().forEach(t => t.stop()); stream = null; $('#cam-video').srcObject = null; }
function close() { if ($('#cam').hidden) return; run = 0; frozen = null; stop(); $('#cam').hidden = true; $('#edit').inert = false; document.body.classList.remove('lit'); job?.onClose?.(job.taken); }

/* ----- efek langsung: kanvas kecil di atas video, hanya jalan kalau ada efek ----- */
function live() {
  cancelAnimationFrame(raf); raf = 0; const c = $('#cam-live'), v = $('#cam-video');
  if (effect === 'asli' && !frozen) { c.hidden = true; return; }
  c.hidden = false; const x = c.getContext('2d');
  if (frozen) { const b = bake(frozen, 900, effect); c.width = b.width; c.height = b.height; x.drawImage(b, 0, 0); return; }
  fx ||= makeFx(); let last = 0;
  const loop = t => {
    raf = requestAnimationFrame(loop); if (t - last < 32 || !v.videoWidth) return; last = t;
    const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
    const f = FILTERS.find(q => q.id === effect);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (fx.render(v, w, h, effect, 1, mirrored())) x.drawImage(fx.canvas, 0, 0);
    else { c.hidden = true; v.style.filter = f?.css || 'none'; }
  };
  raf = requestAnimationFrame(loop);
}
function chips() {
  const v = $('#cam-video'); if (!v.videoWidth || $('#cam').hidden) return;
  const t = canvas(112, 112), x = t.getContext('2d'), k = Math.max(112 / v.videoWidth, 112 / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
  if (mirrored()) { x.translate(112, 0); x.scale(-1, 1); } x.drawImage(v, (112 - w) / 2, (112 - h) / 2, w, h);
  const had = $('#cam-fx').scrollLeft;
  $('#cam-fx').replaceChildren(...FILTERS.filter(usable).map(f => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', f.id === effect); b.append(bake(t, 112, f.id), f.name); b.onclick = () => { effect = f.id; for (const n of $('#cam-fx').children) n.setAttribute('aria-pressed', n === b); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); live(); }; return b; }));
  $('#cam-fx').scrollLeft = had;
}

/* ----- flash: kamera belakang pakai lampu HP, kamera depan pakai layar putih ----- */
const track = () => stream?.getVideoTracks()[0];
const hasTorch = () => { try { return !!track()?.getCapabilities?.().torch; } catch { return false; } };
async function torch(on) { try { await track().applyConstraints({ advanced: [{ torch: on, ...(lens?.zoom && { zoom: wide ? lens.zoom : 1 }) }] }); return true; } catch { return false; } }
function torchNote() { note(mirrored() ? 'Kamera depan: layar menyala putih saat jepret. Naikkan kecerahan HP biar lebih terang.' : hasTorch() ? 'Lampu HP menyala saat jepret.' : 'Browser HP ini tidak bisa menyalakan lampu belakang. Coba kamera depan.'); }
let nt; function note(t) { const n = $('#cam-note'); n.textContent = t; n.classList.add('on'); clearTimeout(nt); nt = setTimeout(() => n.classList.remove('on'), 3600); }

async function snap() {
  const lamp = flash && !mirrored() && hasTorch(), screen = flash && mirrored();
  if (lamp) { await torch(true); await wait(650); } // beri waktu kamera menyesuaikan cahaya
  if (screen) { document.body.classList.add('lit'); await wait(550); }
  if (!stream) { document.body.classList.remove('lit'); return null; }
  const v = $('#cam-video'), w = v.videoWidth, h = v.videoHeight, k = Math.min(1, 1600 / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext('2d');
  if (mirrored()) { x.translate(c.width, 0); x.scale(-1, 1); }
  x.drawImage(v, 0, 0, c.width, c.height);
  if (lamp) torch(false); document.body.classList.remove('lit');
  const f = $('#cam-blink'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  return c;
}
async function count(me) {
  const el = $('#cam-count');
  const t0 = performance.now(), all = secs; // dihitung dari jam, jadi HP yang lambat tetap pas 8 atau 10 detik
  for (let n = all; n > 0; n--) { if (run !== me) return false; el.textContent = n; el.classList.toggle('big', n <= 3); el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); await wait(Math.max(0, t0 + (all - n + 1) * 1000 - performance.now())); }
  el.textContent = ''; return run === me && !$('#cam').hidden;
}
const blobOf = c => new Promise(r => c.toBlob(r, 'image/jpeg', .9));
async function keepShot(c) { const b = await blobOf(c); c.width = 0; job.taken++; await job.onShot(b, effect, { ...crop }); }

async function shoot() {
  if (run) { run = 0; $('#cam-count').textContent = ''; return ui(); }
  if (frozen) return;
  const me = run = Date.now(); $('#cam-note').classList.remove('on'); ui();
  do {
    aspect(); ui();
    if (!await count(me)) break;
    const c = await snap(); if (!c || run !== me) break;
    if (!job.auto) { run = 0; frozen = c; $('#cam-review').hidden = false; live(); ui(); return $('#cam-keep').focus({ preventScroll: true }); }
    await keepShot(c); ui(); await wait(700);
  } while (job.taken < job.shots && run === me && !$('#cam').hidden);
  if (run === me) run = 0;
  if ($('#cam').hidden) return;
  if (job.taken >= job.shots) close(); else ui();
}
async function decide(ok) {
  const c = frozen; frozen = null; $('#cam-review').hidden = true;
  if (ok && c) await keepShot(c);
  if (job.taken >= job.shots) return close();
  aspect(); live(); ui();
}
export function setup(onFiles) {
  $('#cam-shoot').onclick = shoot; $('#cam-close').onclick = $('#cam-done').onclick = close;
  $('#cam-again').onclick = () => decide(false); $('#cam-keep').onclick = () => decide(true);
  $('#cam-flip').onclick = () => { if (run || frozen) return; facing = facing === 'user' ? 'environment' : 'user'; lens = null; start(); };
  $('#cam-flash').onclick = () => { flash = !flash; ui(); if (flash) torchNote(); };
  $('#cam-retry').onclick = start;
  const v = $('#cam-video'); v.addEventListener('resize', () => { if (!$('#cam').hidden) aspect(); }); // HP diputar
  const g = $('#cam-guide'), box = $('#cam-box'); let d = null;
  g.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, c: { ...crop } }; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', e => { if (!d) return; const lim = q => Math.max(-1, Math.min(1, q)), rx = (box.clientWidth - g.offsetWidth) / 2, ry = (box.clientHeight - g.offsetHeight) / 2; if (rx > 1) crop.x = lim(d.c.x - (e.clientX - d.x) / rx); if (ry > 1) crop.y = lim(d.c.y - (e.clientY - d.y) / ry); aspect(); });
  for (const t of ['pointerup', 'pointercancel']) g.addEventListener(t, () => d = null);
  $('#cam-native').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) { await onFiles(f); close(); } };
  document.addEventListener('visibilitychange', () => { if ($('#cam').hidden) return; if (document.hidden) { run = 0; $('#cam-count').textContent = ''; stop(); } else if (!frozen) { ui(); start(); } });
  addEventListener('pagehide', stop);
}
