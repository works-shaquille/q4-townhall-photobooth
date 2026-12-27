// Ekspor foto, GIF, dan video. Encoder baru dimuat saat dipakai supaya halaman awal ringan.
import { SIZES } from './data.js';
import { base, draw, canvas } from './render.js';

const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('blob')), type, q));
const breathe = () => new Promise(r => setTimeout(r));

export async function photo(o, art, type) {
  const [W, H] = SIZES[o.size].out, c = canvas(W, H);
  draw(c.getContext('2d'), W / SIZES[o.size].W, o, art);
  const b = await toBlob(c, type, .93); c.width = c.height = 0;
  return b;
}

// GIF dan video: tiap kotak bergantian menampilkan semua foto yang ada.
export function reel(o, art, W, roll, delay, read) {
  const z = SIZES[o.size], k = W / z.W, H = Math.round(z.H * k / 2) * 2, c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: !!read }), b = canvas(W, H);
  base(b.getContext('2d'), k, o, art);
  const L = roll.length;
  return { c, x, L, H, W, at(step, zoom = 1, sec = 0) {
    const span = o.song.dur || 1;
    draw(x, k, { ...o, base: b, cur: Math.min(span, o.song.cur + sec), photo: i => { const p = roll[(i + step) % L]; return { ...p, z: (p.z || 1) * zoom }; } }, art);
  }, free() { c.width = c.height = b.width = b.height = 0; }, delay };
}

export async function gif(o, art, roll, delay, tick) {
  const { GIFEncoder, quantize, applyPalette } = await import('../lib/gifenc.js');
  const r = reel(o, art, SIZES[o.size].gif, roll, delay, true), g = GIFEncoder(), n = r.W * r.H * 4;
  // satu palet untuk semua frame: warna tidak berkedip dan file lebih kecil
  const step = 5, sample = new Uint8ClampedArray(Math.ceil(n / 4 / step) * 4 * r.L); let j = 0;
  for (let i = 0; i < r.L; i++) { r.at(i); const d = r.x.getImageData(0, 0, r.W, r.H).data; for (let p = 0; p < n; p += step * 4) { sample[j++] = d[p]; sample[j++] = d[p + 1]; sample[j++] = d[p + 2]; sample[j++] = 255; } }
  const pal = quantize(sample.subarray(0, j), 256);
  for (let i = 0; i < r.L; i++) {
    r.at(i); const d = r.x.getImageData(0, 0, r.W, r.H).data;
    g.writeFrame(applyPalette(d, pal), r.W, r.H, { palette: i ? undefined : pal, delay, repeat: 0 });
    tick((i + 1) / r.L); await breathe();
  }
  g.finish(); r.free();
  return new Blob([g.bytes()], { type: 'image/gif' });
}

async function codec(width, height, bitrate, framerate) {
  if (!('VideoEncoder' in window)) return null;
  for (const c of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.640032']) {
    const cfg = { codec: c, width, height, bitrate, framerate };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}
  }
  return null;
}
export const SECONDS = 15; // panjang video tetap, pas untuk story
export async function video(o, art, roll, delay, tick) {
  const fps = 24, r = reel(o, art, SIZES[o.size].vid, roll, delay), total = SECONDS * fps;
  // jumlah putaran dibulatkan supaya video selesai di foto terakhir dan mulus saat berulang
  const rounds = Math.max(1, Math.round(SECONDS * 1000 / (r.L * delay))), per = total / (r.L * rounds);
  // gambar ulang hanya saat foto berganti atau detik lagu berubah
  let last = '';
  const paint = f => { const s = Math.floor(f / per + 1e-6), q = f - Math.ceil(s * per - 1e-6), zoom = q < 6 ? 1 + .05 * (1 - q / 6) ** 2 : 1, sec = Math.floor(f / fps), key = [s, zoom, sec].join(); if (key !== last) { r.at(s, zoom, sec); last = key; } };
  const cfg = await codec(r.W, r.H, 6e6, fps);
  if (!cfg) return record(r, paint, total, fps, tick);
  const { Muxer, ArrayBufferTarget } = await import('../lib/mp4-muxer.js');
  const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: r.W, height: r.H, frameRate: fps }, fastStart: 'in-memory' });
  let bad; const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: e => bad = e });
  enc.configure(cfg);
  for (let f = 0; f < total; f++) {
    if (bad) throw bad;
    paint(f);
    const v = new VideoFrame(r.c, { timestamp: Math.round(f * 1e6 / fps), duration: Math.round(1e6 / fps) });
    enc.encode(v, { keyFrame: f % (fps * 2) === 0 }); v.close();
    while (enc.encodeQueueSize > 5) await breathe();
    if (f % 6 === 0) { tick(f / total); await breathe(); }
  }
  await enc.flush(); enc.close(); if (bad) throw bad; mux.finalize(); r.free();
  return new Blob([mux.target.buffer], { type: 'video/mp4' });
}
// cadangan untuk browser tanpa WebCodecs
async function record(r, paint, total, fps, tick) {
  if (!r.c.captureStream || !window.MediaRecorder) throw Error('Browser ini belum bisa membuat video. Coba Chrome atau Safari versi baru.');
  const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), out = [];
  paint(0); const m = new MediaRecorder(r.c.captureStream(fps), { mimeType: type, videoBitsPerSecond: 6e6 });
  m.ondataavailable = e => out.push(e.data); const end = new Promise(ok => m.onstop = ok); m.start();
  const t0 = performance.now();
  for (let f = 0; f < total; f = Math.floor((performance.now() - t0) / 1000 * fps)) { paint(f); tick(f / total); await new Promise(q => setTimeout(q, 1000 / fps)); }
  m.stop(); await end; r.free();
  return new Blob(out, { type: type.split(';')[0] });
}

/* ---------- simpan ke perangkat ---------- */
const inClaude = !!window.claude?.use;
const dl = inClaude ? window.claude.use('downloads').catch(() => null) : null;
export const canSave = async () => !inClaude || !!(await Promise.race([dl, new Promise(r => setTimeout(r, 6000))]));
// di HP tombol simpan membuka lembar bagikan: bisa simpan ke galeri atau kirim ke aplikasi lain
export const shares = b => !inClaude && matchMedia('(pointer:coarse)').matches && !!navigator.canShare?.({ files: [new File([b], 'a.' + b.type.split('/')[1], { type: b.type })] });
// hasil: 'ok' | 'batal' | 'manual' (pengguna harus tahan gambar lalu simpan)
export async function save(blob, name) {
  if (inClaude) {
    const d = await dl; if (!d) return 'manual';
    try { await d.save({ filename: name, data: blob }); return 'ok'; }
    catch (e) { return e.code === 'declined' || e.code === 'rate_limited' ? 'batal' : 'manual'; }
  }
  const file = new File([blob], name, { type: blob.type });
  if (shares(blob)) {
    try { await navigator.share({ files: [file] }); return 'ok'; } catch (e) { if (e.name === 'AbortError') return 'batal'; }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 6e4);
  return 'ok';
}
