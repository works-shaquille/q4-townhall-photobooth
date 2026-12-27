// Efek foto. Semuanya dihitung kartu grafis (WebGL) lewat satu shader, jadi ringan di HP
// dan hasil di kamera sama dengan hasil akhirnya.
import { FILTERS } from './data.js';
import { fit, applyFilter } from './render.js';

const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v; uniform sampler2D t; uniform vec2 r; uniform float a, mir, cell, bri, con, sat, lift, warm, pink; uniform int m;
const vec3 L = vec3(.299,.587,.114);
vec3 tex(vec2 u){ u = 1. - abs(1. - mod(u, 2.)); if (mir > .5) u.x = 1. - u.x; return texture2D(t, u).rgb; }
float lum(vec2 u){ return dot(tex(u), L); }
float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.7); }
float edge(vec2 u, float w){ vec2 d = w / r * min(r.x, r.y);
  float x = lum(u + vec2(d.x,0.)) - lum(u - vec2(d.x,0.)), y = lum(u + vec2(0.,d.y)) - lum(u - vec2(0.,d.y));
  float q = lum(u + d) - lum(u - d), s = lum(u + vec2(d.x,-d.y)) - lum(u - vec2(d.x,-d.y));
  return length(vec2(x + .5 * (q + s), y + .5 * (q - s))); }
// titik cetak: xy = pusat titik (uv), z = jarak ke pusat dalam satuan sel
vec3 dots(vec2 u, float s, float ang){ float c = cos(ang), n = sin(ang); mat2 R = mat2(c, n, -n, c); vec2 q = R * (u * r) / s, i = floor(q) + .5; return vec3((i * s) * R / r, length(q - i)); }
vec3 heat(float x){ vec3 c = mix(vec3(.03,.02,.25), vec3(.35,.05,.65), smoothstep(0.,.25,x)); c = mix(c, vec3(.93,.12,.35), smoothstep(.22,.48,x)); c = mix(c, vec3(1.,.62,.08), smoothstep(.45,.72,x)); return mix(c, vec3(1.,1.,.8), smoothstep(.72,1.,x)); }
void main(){
  vec2 u = v, asp = vec2(r.x / r.y, 1.); vec2 p = (u - .5) * asp; float R = .62 * min(asp.x, 1.), d = min(length(p) / R, 1.);
  // ---- bentuk ----
  if (m == 20) p *= mix(1. - .68 * a, 1., smoothstep(0., 1., d));
  else if (m == 21) p *= 1. + 1.15 * a * (1. - smoothstep(0., 1., d));
  else if (m == 22) { float g = 3. * a * (1. - d) * (1. - d); p = mat2(cos(g), sin(g), -sin(g), cos(g)) * p; }
  else if (m == 23) p.x = -abs(p.x);
  else if (m == 24) p *= mix(1., .42 + .62 * dot(p, p) / (R * R) * .75, a);
  else if (m == 25) p.x *= mix(1., mix(.6, 1.9, smoothstep(-.3, .34, p.y)), a);
  else if (m == 26) p += a * vec2(.035 * sin(p.y * 24.), .02 * sin(p.x * 19.));
  else if (m == 27) { float g = atan(p.y, p.x) + 1.5708, k = 1.0472; g = abs(mod(g + k * .5, k) - k * .5); p = length(p) * vec2(sin(g), -cos(g)) * 1.05; p.y += .06; }
  u = p / asp + .5;
  float s = cell; vec3 o, c;
  if (m == 15) { vec2 q = step(.5, u); u = fract(u * 2.); // empat panel
    c = tex(u); float l = smoothstep(.12, .88, dot(c, L)); float k = q.x + q.y * 2.;
    vec3 A = k < .5 ? vec3(.93,.10,.45) : k < 1.5 ? vec3(.05,.23,.62) : k < 2.5 ? vec3(.0,.45,.42) : vec3(.42,.09,.55);
    vec3 B = k < .5 ? vec3(1.,.86,.18) : k < 1.5 ? vec3(.35,.93,.85) : k < 2.5 ? vec3(1.,.62,.72) : vec3(1.,.72,.2);
    o = l < .28 ? A * .35 : l < .55 ? A : B; o = l > .84 ? vec3(1.,.98,.93) : o; gl_FragColor = vec4(mix(c, o, a), 1.); return; }
  c = tex(u); float l = dot(c, L); o = c;
  if (m == 1) { o = l + (c - l) * sat; o = clamp(o, 0., 1.); o = pow(o, vec3(1. / (1. + 3. * bri))); vec3 h = vec3(warm + pink, 0., pink * .6 - warm);
    o = (o - .5) * (1. + con) + .5 + h * 4. * o * (1. - o); o = o * (1. - lift) + lift; gl_FragColor = vec4(o, 1.); return; }
  if (m == 10) { float g = hash(floor(u * r / max(1., s * .14)) + 3.) + hash(floor(u * r / max(1., s * .22)) + 91.) - 1.; o = l + (c - l) * .78; o = (o - .5) * 1.12 + .52; o += g * .34 * (1. - .45 * l); o = o * .94 + vec3(.05,.035,.02); o *= 1. - .5 * dot(v - .5, v - .5); }
  else if (m == 11) { float k = (l - .5) * 1.08 + .53; k = pow(clamp(k, 0., 1.), .82); o = vec3(k * 1.06 + .05, k * .92 + .025, k * .73); o *= 1. - .75 * dot(v - .5, v - .5); o += (hash(floor(u * r / max(1., s * .14))) - .5) * .06; }
  else if (m == 12) { vec3 q = dots(u, s, .5); vec3 k = tex(q.xy); float z = dot(k, L), w = 1.4 / s; k = clamp(z + (k - z) * 1.55, 0., 1.) * .92; float e = sqrt(1. - z * .92) * .74; o = mix(k, vec3(1.,.985,.95), smoothstep(e - w, e + w, q.z)); }
  else if (m == 13) { vec3 q = dots(u, s * .9, .785); float z = lum(q.xy), w = 1.4 / s; vec3 P = vec3(1.,.95,.86); float e = clamp((.82 - z) * 1.5, 0., .8); o = mix(vec3(.98,.16,.45), P, smoothstep(e - w, e + w, q.z));
    if (z > .5 && l > .8) o = vec3(1.,.87,.25); o = mix(o, vec3(.10,.09,.36), smoothstep(.34, .27, l)); }
  else if (m == 14) { vec3 k = clamp(l + (c - l) * 1.5, 0., 1.); k = floor(pow(k, vec3(.85)) * 4. + .5) / 4.; vec3 q = dots(u, s * .7, .785); float e = clamp((.5 - l) * 1.3, 0., .6); k *= mix(.72, 1., smoothstep(e - .12, e + .12, q.z)); o = k * (1. - smoothstep(.16, .34, edge(u, .0028))); }
  else if (m == 16) { float k = smoothstep(.04, .94, l); o = mix(vec3(.01,.16,.2), vec3(.05,.62,.56), smoothstep(0., .55, k)); o = mix(o, vec3(.80,1.,.90), smoothstep(.5, 1., k)); }
  else if (m == 17) { float y = floor(u.y * 240.), j = (hash(vec2(y, 4.)) - .5) * .006 + step(.965, hash(vec2(floor(u.y * 26.), 8.))) * .03; o = vec3(tex(u + vec2(j + .009, 0.)).r, tex(u + vec2(j, 0.)).g, tex(u + vec2(j - .009, 0.)).b); float g = dot(o, L); o = g + (o - g) * 1.2; o = o * .9 + .06; o *= .9 + .1 * sin(u.y * 240. * 6.2832); o += (hash(floor(u * r / max(1., s * .16))) - .5) * .12; }
  else if (m == 18) { vec3 b = vec3(0.); float n = 0.; for (int i = 0; i < 16; i++) { float f = float(i), h = f * 2.4, q = sqrt((f + .5) / 16.) * .045; vec3 k = tex(u + vec2(cos(h), sin(h)) * q / asp); b += k * k; n += 1.; } b /= n; o = 1. - (1. - c * .95) * (1. - b * .75); o = mix(o, o * vec3(1.03,.98,1.02), 1.); }
  else if (m == 19) o = heat(smoothstep(.04, .96, l));
  else if (m == 28) { float k = 1. - smoothstep(.02, .98, l); o = mix(vec3(.01,.03,.09), vec3(.42,.72,.9), k); o = mix(o, vec3(.95,1.,1.), smoothstep(.72, 1., k)); }
  else if (m == 29) { float e = smoothstep(.03, .3, edge(u, .0022)); float g = hash(floor(u * r / max(1., s * .14))); float h = smoothstep(.55, .1, l) * .45 * step(.35, fract((u.x * r.x + u.y * r.y) / (s * .5))); o = vec3(.97,.96,.93) * (1. - clamp(e * .9 + h + (g - .5) * .07, 0., .92)); }
  gl_FragColor = vec4(m >= 20 && m < 28 ? c : mix(c, clamp(o, 0., 1.), a), 1.);
}`;

export function makeFx() {
  const c = document.createElement('canvas'); let gl, U, dead = false;
  const boot = () => {
    gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: false }); if (!gl) return dead = true;
    const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(x)); return x; };
    try {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const l = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      U = Object.fromEntries(['r', 'a', 'mir', 'cell', 'm', 'bri', 'con', 'sat', 'lift', 'warm', 'pink'].map(n => [n, gl.getUniformLocation(p, n)]));
    } catch (e) { console.error(e); dead = true; }
  };
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); U = null; });
  c.addEventListener('webglcontextrestored', boot);
  boot();
  return { canvas: c, get ok() { return !dead && !!U && !gl.isContextLost(); }, render(src, w, h, id, amt = 1, mirror = false) {
    if (!this.ok) return false;
    const f = FILTERS.find(x => x.id === id) || FILTERS[0], v = n => (f[n] || 0) * amt;
    w = Math.round(w); h = Math.round(h); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    gl.viewport(0, 0, w, h); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    gl.uniform2f(U.r, w, h); gl.uniform1f(U.a, amt); gl.uniform1f(U.mir, mirror ? 1 : 0); gl.uniform1i(U.m, f.m ?? 1); gl.uniform1f(U.cell, Math.max(4, Math.min(w, h) / 76));
    gl.uniform1f(U.sat, 1 + ((f.sat ?? 1) - 1) * amt); for (const n of ['bri', 'con', 'lift', 'warm', 'pink']) gl.uniform1f(U[n], v(n));
    gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
  } };
}

let shared;
export const usable = f => !f.m || (shared ||= makeFx()).ok; // tanpa WebGL: hanya filter ringan
// foto -> kanvas 2D yang sudah diberi efek, sisi terpanjang = max
export function bake(src, max, id, amt = 1) {
  const [c, x] = fit(src, max);
  if (id === 'asli' || !amt) return c;
  shared ||= makeFx();
  const f = FILTERS.find(y => y.id === id);
  if (f && !f.grain && shared.render(c, c.width, c.height, id, amt)) x.drawImage(shared.canvas, 0, 0);
  else applyFilter(x, c.width, c.height, id, amt);
  return c;
}
