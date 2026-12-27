'use strict';
// The simulation. Every satellite is moved by SGP4: the real ones from their catalogue entries, the V3 ones for 2027 to 2031 from entries I generate for the assumed orbits. Kilometres, Earth-fixed.
const $ = i => document.getElementById(i), RAD = Math.PI / 180, RE = 6378.137, F = 1 / 298.257223563, E2 = F * (2 - F), MIN_EL = 25, MU = 398600.4418;
const SUN = '#ffc72c', SKY = '#6ec1e4', CREAM = '#ffffff', R = RESULTS;
const recs = SATS.map(s => ({ r: satellite.twoline2satrec(s[1], s[2]), v3: s[3], year: 2000 + +s[1].slice(9, 11), mini: +s[0].split('-')[1] >= 30000 })), N = recs.length;
const fmt = n => Math.round(n).toLocaleString('en-US');
// ---- which satellites fly in the chosen year
const MIX0 = { '350_30': .5, '350_38': .1, '355_43': .15, '345_48': .1, '340_53': .15, '360_97': 0 };
// a catalogue entry (TLE) for a circular orbit, so SGP4 can fly it
const T0 = new Date(), DAY = (Date.UTC(T0.getUTCFullYear(), T0.getUTCMonth(), T0.getUTCDate()) - Date.UTC(T0.getUTCFullYear(), 0, 0)) / 864e5, f8 = x => (((x % 360) + 360) % 360).toFixed(4).padStart(8);
function entry(a, inc, node, along) {
  const n = 86400 / (2 * Math.PI * Math.sqrt(a ** 3 / MU));
  return satellite.twoline2satrec(`1 99999U 26001A   ${T0.getUTCFullYear() % 100}${String(DAY).padStart(3, '0')}.00000000  .00000000  00000-0  00000-0 0  0000`, `2 99999 ${f8(inc)} ${f8(node)} 0000001 ${f8(0)} ${f8(along)} ${n.toFixed(8).padStart(11)}    00`);
}
function planned(y) {
  const n = R.v3[R.years.indexOf(y)], m = (n - 1500) / 13500, keys = Object.keys(R.mix), out = []; let left = n;
  keys.forEach((k, j) => {
    const c = j === keys.length - 1 ? left : Math.min(left, Math.round(n * ((1 - m) * MIX0[k] + m * R.mix[k]))); left -= c; if (!c) return;
    const [alt, inc] = k.split('_').map(Number), planes = Math.max(6, Math.min(72, Math.round(Math.sqrt(c * 1.3))));
    for (let q = 0; q < c; q++) { const p = q % planes, slot = Math.floor(q / planes), per = Math.ceil((c - p) / planes); out.push(entry(RE + alt, inc === 97 ? 96.9 : inc, 360 * p / planes + j * 40, 360 * (slot / per + p * .381966))); }
  });
  return out;
}
// a fleet: positions by SGP4 a minute apart, straight lines between, the next minute prepared a little each frame
const STEP = 60000;
class Fleet {
  constructor(sats) { this.s = sats; this.n = sats.length; this.pos = new Float32Array(3 * this.n); this.k0 = null; this.next = null; }
  fill(p, k, from, to) { const d = new Date(k * STEP); for (let i = from; i < to; i++) { const e = satellite.propagate(this.s[i], d).position; if (e) { p[3 * i] = e.x; p[3 * i + 1] = e.y; p[3 * i + 2] = e.z; } } return p; }
  key(k) { return this.fill(new Float32Array(3 * this.n), k, 0, this.n); }
  update(t) {
    const k = Math.floor(t / STEP), n = this.n, nx = this.next, pos = this.pos;
    if (k !== this.k0) { this.A = k === this.k0 + 1 && this.k0 !== null ? this.B : this.key(k); this.B = nx && nx.k === k + 1 && nx.i >= n ? nx.p : this.key(k + 1); this.k0 = k; }
    if (!this.next || this.next.k !== k + 2) this.next = { k: k + 2, p: new Float32Array(3 * n), i: 0 };
    const w = this.next; if (w.i < n) { const to = Math.min(n, w.i + Math.ceil(n / 9)); this.fill(w.p, w.k, w.i, to); w.i = to; }
    const g = satellite.gstime(new Date(t)), c = Math.cos(g), s = Math.sin(g), f = t / STEP - k, A = this.A, B = this.B;
    for (let i = 0; i < 3 * n; i += 3) { const x = A[i] + (B[i] - A[i]) * f, y = A[i + 1] + (B[i + 1] - A[i + 1]) * f; pos[i] = c * x + s * y; pos[i + 1] = c * y - s * x; pos[i + 2] = A[i + 2] + (B[i + 2] - A[i + 2]) * f; }
  }
}
let year = 2026, M = 0, pos = new Float32Array(0), kind = pos, now = null; const fleets = {};
function fleet(y) {
  year = y;
  if (!fleets[y]) { const real = recs.filter(s => y === 2026 || (!s.v3 && s.year + 5 > y)), v = y > 2026 ? planned(y) : [], f = fleets[y] = new Fleet(real.map(s => s.r).concat(v)); f.kind = new Float32Array(f.n); f.real = real; for (let q = 0; q < f.n; q++) f.kind[q] = q >= real.length || real[q].v3 ? 1 : 0; }
  now = fleets[y]; M = now.n; pos = now.pos; kind = now.kind;
}
let t = Date.now(), speed = 60, playing = true;
const update = () => now.update(t);
// ---- land, flattened once: used for the map and wrapped round the globe
const land = topojson.feature(LAND, LAND.objects.land), rings = [];
(land.features || [land]).forEach(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).forEach(p => p.forEach(r => rings.push(r))));
function flat(w, h, sea, ground, coast, grid) {
  const c = document.createElement('canvas'), b = c.getContext('2d'), X = o => (o + 180) / 360 * w, Y = a => (90 - a) / 180 * h; c.width = w; c.height = h; b.fillStyle = sea; b.fillRect(0, 0, w, h); b.strokeStyle = grid; b.lineWidth = w / 2600;
  for (let o = -150; o < 180; o += 30) { b.beginPath(); b.moveTo(X(o), 0); b.lineTo(X(o), h); b.stroke(); } for (let a = -60; a < 90; a += 30) { b.beginPath(); b.moveTo(0, Y(a)); b.lineTo(w, Y(a)); b.stroke(); }
  b.fillStyle = ground; b.strokeStyle = coast; b.beginPath();
  rings.forEach(r => {
    const u = []; let off = 0; r.forEach((q, i) => { if (i) { const s = q[0] - r[i - 1][0]; if (s > 180) off -= 360; else if (s < -180) off += 360; } u.push([q[0] + off, q[1]]); });
    if (Math.abs(u[u.length - 1][0] - u[0][0]) > 180) u.push([u[u.length - 1][0], -90], [u[0][0], -90]);
    const lo = Math.min(...u.map(q => q[0])), hi = Math.max(...u.map(q => q[0]));
    for (const s of [-360, 0, 360]) if (hi + s > -180 && lo + s < 180) { u.forEach((q, i) => i ? b.lineTo(X(q[0] + s), Y(q[1])) : b.moveTo(X(q[0] + s), Y(q[1]))); b.closePath(); }
  }); b.fill('evenodd'); b.lineWidth = w / 2200; b.stroke(); return c;
}
// ---- the place you're looking up from
const PLACES = [['Pittsburgh', 40.44, -80], ['Seattle', 47.61, -122.33], ['Nashville', 36.16, -86.78], ['Honolulu', 21.31, -157.86], ['Anchorage', 61.22, -149.9], ['London', 51.51, -.13], ['Berlin', 52.52, 13.4], ['Nairobi', -1.29, 36.82], ['Mumbai', 19.08, 72.88], ['São Paulo', -23.55, -46.63], ['Tokyo', 35.68, 139.69], ['Sydney', -33.87, 151.21]];
let here = PLACES[0]; const sel = $('place'); PLACES.forEach((p, i) => sel.add(new Option(p[0], i))); sel.add(new Option('', 'x')); sel.options[PLACES.length].hidden = true;
sel.onchange = () => { here = PLACES[sel.value]; };
function setHere(a, o) { here = ['spot', a, o]; const op = sel.options[PLACES.length]; op.hidden = false; op.text = `${Math.abs(a).toFixed(1)}°${a < 0 ? 'S' : 'N'}, ${Math.abs(o).toFixed(1)}°${o < 0 ? 'W' : 'E'}`; sel.value = 'x'; }
function ring(n) { const rho = Math.acos(RE * Math.cos(MIN_EL * RAD) / (RE + 470)) - MIN_EL * RAD, la = here[1] * RAD, out = []; for (let i = 0; i <= n; i++) { const z = i / n * 2 * Math.PI, a = Math.asin(Math.sin(la) * Math.cos(rho) + Math.cos(la) * Math.sin(rho) * Math.cos(z)); out.push([a / RAD, here[2] + Math.atan2(Math.sin(z) * Math.sin(rho) * Math.cos(la), Math.cos(rho) - Math.sin(la) * Math.sin(a)) / RAD]); } return out; }
const xyz = (a, o, r) => [r * Math.cos(a * RAD) * Math.cos(o * RAD), r * Math.cos(a * RAD) * Math.sin(o * RAD), r * Math.sin(a * RAD)];
// ---- globe (WebGL)
const G = $('globe'), gl = G.getContext('webgl', { antialias: true, alpha: false }), view = { lon: -50, lat: 24 }, DIST = 4.2;
let cam = { f: 1, asp: 1, ox: 0, oy: 0 }, GLX = null;
if (gl) {
  const VS = `uniform vec3 r,u,f;uniform vec4 c;vec4 at(vec3 p){vec3 q=vec3(dot(r,p),dot(u,p),dot(f,p));float z=${DIST.toFixed(1)}-q.z;return vec4(q.x*c.x/c.y+c.z*z,q.y*c.x+c.w*z,(z-1.)/8.*2.*z-z,z);}`;
  const prog = (v, f) => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, 'precision mediump float;' + f]].forEach(([k, s]) => { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }); gl.linkProgram(p); return new Proxy({}, { get: (o, n) => n === 'p' ? p : n in o ? o[n] : (o[n] = n[0] === 'a' ? gl.getAttribLocation(p, n) : gl.getUniformLocation(p, n)) }); };
  const buf = (d, k = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(k, b); gl.bufferData(k, d, gl.STATIC_DRAW); return b; };
  const halo = prog('attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,.9999,1.);}', 'varying vec2 v;uniform vec4 c;uniform float rim;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec2 q=vec2((v.x-c.z)*c.y,v.y-c.w);float d=length(q)/rim;float g=exp(-max(d-1.,0.)*7.)*.42*step(.9,d);vec2 s=vec2(v.x*c.y,v.y)*150.;vec2 i=floor(s);float st=step(.9965,h(i))*smoothstep(.32,.0,length(fract(s)-.5))*h(i+7.);gl_FragColor=vec4(vec3(.047)+g*vec3(.85,.80,.66)*.6+st*.75*step(1.05,d),1.);}');
  const earth = prog(VS + 'attribute vec3 a;attribute vec2 a2;varying vec2 t;varying vec3 n;void main(){t=a2;n=vec3(dot(r,a),dot(u,a),dot(f,a));gl_Position=at(a);}', 'varying vec2 t;varying vec3 n;uniform sampler2D m;void main(){vec3 k=normalize(n);float l=.62+.5*max(dot(k,normalize(vec3(-.5,.55,.7))),0.);float e=pow(1.-max(k.z,0.),3.);gl_FragColor=vec4(texture2D(m,t).rgb*l+e*vec3(.22,.21,.17),1.);}');
  const pts = prog(VS + 'attribute vec3 a;attribute float a2;uniform float s;varying float k;void main(){k=a2;gl_Position=at(a);gl_PointSize=s*mix(1.,1.5,a2)*(' + DIST.toFixed(1) + '/gl_Position.w);}', 'varying float k;uniform float one;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.22,d);if(a<.02)discard;gl_FragColor=vec4(one>.5?vec3(1.,.97,.9):mix(vec3(.43,.76,.89),vec3(1.,.78,.17),k),a*mix(.85,1.,k));}');
  const V = [], T = [], I = [], P = 128, Q = 64; for (let j = 0; j <= Q; j++) for (let i = 0; i <= P; i++) { V.push(...xyz(90 - j / Q * 180, i / P * 360 - 180, 1)); T.push(i / P, j / Q); if (i < P && j < Q) { const k = j * (P + 1) + i; I.push(k, k + P + 1, k + 1, k + 1, k + P + 1, k + P + 2); } }
  const b = { q: buf(new Float32Array([-1, -1, 3, -1, -1, 3])), v: buf(new Float32Array(V)), t: buf(new Float32Array(T)), i: buf(new Uint16Array(I), gl.ELEMENT_ARRAY_BUFFER), p: gl.createBuffer(), k: gl.createBuffer(), r: gl.createBuffer() };
  const W = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, flat(W, W / 2, '#262523', '#7d7666', '#c9c0aa', '#33312d')); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); GLX = { halo, earth, pts, b, n: I.length };
}
const at = (loc, b, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); };
let scaled = new Float32Array(0), G_on = true;
function globe() {
  if (!GLX || !G_on) return; const d = Math.min(devicePixelRatio || 1, 2), w = G.clientWidth, h = G.clientHeight; if (G.width !== Math.round(w * d) || G.height !== Math.round(h * d)) { G.width = Math.round(w * d); G.height = Math.round(h * d); }
  const rad = Math.min(w, h) * .43, tanR = 1 / Math.sqrt(DIST * DIST - 1); cam = { f: rad / (h / 2) / tanR, asp: w / h, ox: 0, oy: 0 };
  const l = view.lon * RAD, p = view.lat * RAD, cl = Math.cos(l), sl = Math.sin(l), cp = Math.cos(p), sp = Math.sin(p); cam.r = [-sl, cl, 0]; cam.u = [-sp * cl, -sp * sl, cp]; cam.v = [cp * cl, cp * sl, sp];
  gl.viewport(0, 0, G.width, G.height); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const use = q => { gl.useProgram(q.p); gl.uniform4f(q.c, cam.f, cam.asp, cam.ox, cam.oy); if (q !== GLX.halo) { gl.uniform3fv(q.r, cam.r); gl.uniform3fv(q.u, cam.u); gl.uniform3fv(q.f, cam.v); } }, b = GLX.b;
  use(GLX.halo); gl.uniform1f(GLX.halo.rim, rad / (h / 2)); at(GLX.halo.a, b.q, 2); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST); use(GLX.earth); at(GLX.earth.a, b.v, 3); at(GLX.earth.a2, b.t, 2); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); gl.drawElements(gl.TRIANGLES, GLX.n, gl.UNSIGNED_SHORT, 0);
  if (scaled.length !== pos.length) scaled = new Float32Array(pos.length); for (let i = 0; i < pos.length; i++) scaled[i] = pos[i] / RE;
  gl.enable(gl.BLEND); gl.depthMask(false); use(GLX.pts); gl.uniform1f(GLX.pts.one, 0); gl.uniform1f(GLX.pts.s, d * Math.max(2.1, rad / 125)); gl.bindBuffer(gl.ARRAY_BUFFER, b.p); gl.bufferData(gl.ARRAY_BUFFER, scaled, gl.DYNAMIC_DRAW); at(GLX.pts.a, b.p, 3); gl.bindBuffer(gl.ARRAY_BUFFER, b.k); gl.bufferData(gl.ARRAY_BUFFER, kind, gl.DYNAMIC_DRAW); at(GLX.pts.a2, b.k, 1); gl.drawArrays(gl.POINTS, 0, M);
  const rg = ring(90).flatMap(q => xyz(q[0], q[1], 1.004)); for (let i = 0; i < 9; i++) rg.push(...xyz(here[1], here[2], 1.004)); gl.uniform1f(GLX.pts.one, 1); gl.uniform1f(GLX.pts.s, d * 2.6); gl.bindBuffer(gl.ARRAY_BUFFER, b.r); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rg), gl.DYNAMIC_DRAW); at(GLX.pts.a, b.r, 3); gl.disableVertexAttribArray(GLX.pts.a2); gl.vertexAttrib1f(GLX.pts.a2, 0); gl.drawArrays(gl.POINTS, 0, 91); gl.uniform1f(GLX.pts.s, d * 8); gl.drawArrays(gl.POINTS, 91, 1); gl.depthMask(true);
}
let drag = null;
G.onpointerdown = e => { drag = [e.clientX, e.clientY, view.lon, view.lat, 0]; G.setPointerCapture(e.pointerId); G.style.cursor = 'grabbing'; };
G.onpointermove = e => { if (!drag) return; const x = e.clientX - drag[0], y = e.clientY - drag[1]; drag[4] = Math.max(drag[4], Math.hypot(x, y)); view.lon = drag[2] - x * .25; if (e.pointerType === 'mouse') view.lat = Math.max(-85, Math.min(85, drag[3] + y * .25)); };
G.onpointercancel = () => { drag = null; G.style.cursor = ''; };
G.onpointerup = e => {
  const tap = drag && drag[4] < 5; drag = null; G.style.cursor = ''; if (!tap || !cam.r) return; const b = G.getBoundingClientRect(), nx = (e.clientX - b.left) / b.width * 2 - 1, ny = 1 - (e.clientY - b.top) / b.height * 2, dx = (nx - cam.ox) * cam.asp / cam.f, dy = (ny - cam.oy) / cam.f;
  const a = dx * dx + dy * dy + 1, q = DIST * DIST - a * (DIST * DIST - 1); if (q < 0) return; const k = (DIST - Math.sqrt(q)) / a, X = dx * k, Y = dy * k, Z = DIST - k, P = [0, 1, 2].map(i => cam.r[i] * X + cam.u[i] * Y + cam.v[i] * Z); setHere(Math.asin(Math.max(-1, Math.min(1, P[2]))) / RAD, Math.atan2(P[1], P[0]) / RAD);
};
// ---- flat map and your sky (2D)
function fit(id, ratio) { const c = $(id), w = c.clientWidth, d = Math.min(devicePixelRatio || 1, 2), h = Math.round(w * ratio); if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.height = h + 'px'; } const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return [x, w, h]; }
const base = flat(2400, 1200, '#1f1e1c', '#5e594d', '#8f8876', '#2d2b28');
function map() {
  const [x, w, h] = fit('map', .707), X = o => (o + 180) / 360 * w, Y = a => (90 - a) / 180 * h; x.drawImage(base, 0, 0, w, h);
  for (const k of [0, 1]) { x.fillStyle = k ? SUN : SKY; const s = k && year === 2026 ? Math.max(4, w / 200) : Math.max(1.3, w / 640); for (let i = 0; i < M; i++) { if (kind[i] !== k) continue; const a = pos[3 * i], b = pos[3 * i + 1]; x.fillRect(X(Math.atan2(b, a) / RAD) - s / 2, Y(Math.atan2(pos[3 * i + 2], Math.hypot(a, b) * (1 - E2)) / RAD) - s / 2, s, s); } }
  x.strokeStyle = CREAM; x.lineWidth = 2; x.beginPath(); let last = null; ring(90).forEach(q => { const px = X(((q[1] + 540) % 360) - 180); last === null || Math.abs(px - last) > w / 2 ? x.moveTo(px, Y(q[0])) : x.lineTo(px, Y(q[0])); last = px; }); x.stroke(); x.fillStyle = CREAM; x.beginPath(); x.arc(X(here[2]), Y(here[1]), 4, 0, 7); x.fill();
}
$('map').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); setHere(90 - (e.clientY - b.top) / b.height * 180, (e.clientX - b.left) / b.width * 360 - 180); };
function look() {
  const la = here[1] * RAD, lo = here[2] * RAD, sa = Math.sin(la), ca = Math.cos(la), so = Math.sin(lo), co = Math.cos(lo), n = RE / Math.sqrt(1 - E2 * sa * sa), ox = n * ca * co, oy = n * ca * so, oz = n * (1 - E2) * sa, out = []; let use = 0;
  for (let i = 0; i < M; i++) { const x = pos[3 * i] - ox, y = pos[3 * i + 1] - oy, z = pos[3 * i + 2] - oz, u = ca * co * x + ca * so * y + sa * z; if (u <= 0) continue; const el = Math.asin(u / Math.hypot(x, y, z)) / RAD; if (el >= MIN_EL) use++; out.push([i, el, Math.atan2(co * y - so * x, ca * z - sa * (co * x + so * y))]); }
  return { use, out };
}
let L = { use: 0, out: [] };
function sky() {
  const [x, w, h] = fit('sky', 1), Rr = h * .47, cx = w / 2, cy = h / 2, rr = el => (90 - el) / 90 * Rr, g = x.createRadialGradient(cx, cy, 0, cx, cy, Rr); g.addColorStop(0, '#1b1a18'); g.addColorStop(1, '#47433a'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, Rr, 0, 7); x.fill();
  x.strokeStyle = CREAM; x.setLineDash([5, 5]); x.beginPath(); x.arc(cx, cy, rr(MIN_EL), 0, 7); x.stroke(); x.setLineDash([]); x.fillStyle = CREAM; x.font = '600 15px Archivo,system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const [i, el, az] of L.out) { const ok = el >= MIN_EL; x.fillStyle = kind[i] ? SUN : SKY; x.globalAlpha = ok ? 1 : .35; x.beginPath(); x.arc(cx - Math.sin(az) * rr(el), cy - Math.cos(az) * rr(el), ok ? 3.6 : 1.8, 0, 7); x.fill(); }
  x.globalAlpha = 1; x.fillStyle = CREAM; [['N', 0, -1], ['E', -1, 0], ['W', 1, 0]].forEach(q => x.fillText(q[0], cx + q[1] * (Rr - 14), cy + q[2] * (Rr - 14))); 
  const tag = (s, y) => { x.font = '600 14px Archivo,system-ui'; const q = x.measureText(s).width + 14; x.fillStyle = '#0c0c0c'; x.fillRect(cx - q / 2, y - 12, q, 24); x.fillStyle = CREAM; x.fillText(s, cx, y); };
  tag('25° above the horizon: a dish needs satellites inside this circle', cy + rr(MIN_EL)); tag('Straight up', cy); tag('Horizon', cy + Rr + 1);
}
// ---- Kenya, with the 2031 fleet
const KC = ['#f7ecc9', '#f3dfa6', '#e2a32c', '#b3321c'], KW = [27, 49, -10, 10], cells = new Set(), kpts = []; let kcase = 0, kbase = null, K_on = false, kfleet = null;
KENYA.forEach((q, i) => { const a = Math.round(q[1] * 10), o = Math.round(q[0] * 10); cells.add(a * 10000 + o); if (i % 40 === 0) kpts.push(q); });
const inKenya = (a, o) => { const k = Math.round(a * 10) * 10000 + Math.round(o * 10); return cells.has(k) || [1, -1, 10000, -10000].filter(d => cells.has(k + d)).length > 2; };   // the squares are 10 km, so close the small gaps
let kt = Date.now(), kprev = null; const KSPEED = 12;   // slower than the globe, so each satellite can be followed
function kmap(ts) {
  if (!kfleet) kfleet = fleets[2031] || (fleet2031(), fleets[2031]); if (playing) kt += (kprev === null ? 0 : Math.min(ts - kprev, 100)) * KSPEED; kprev = ts; kfleet.update(kt);
  const [x, w, h] = fit('kmap', .91), X = o => (o - KW[0]) / (KW[1] - KW[0]) * w, Y = a => (KW[3] - a) / (KW[3] - KW[2]) * h, S = w / (KW[1] - KW[0]);
  if (!kbase || kbase.w !== w) { kbase = document.createElement('canvas'); kbase.w = w; kbase.width = w * 2; kbase.height = h * 2; const b = kbase.getContext('2d'); b.scale(2, 2); b.fillStyle = '#cfe6f1'; b.fillRect(0, 0, w, h); b.fillStyle = '#ece8dc'; b.strokeStyle = '#a9a28e'; b.beginPath(); rings.forEach(r => { r.forEach((q, i) => i ? b.lineTo(X(q[0]), Y(q[1])) : b.moveTo(X(q[0]), Y(q[1]))); b.closePath(); }); b.fill('evenodd'); b.stroke(); const z = S * .1; KENYA.forEach(q => { b.fillStyle = KC[q[2]]; b.fillRect(X(q[0]) - z / 2, Y(q[1]) - z / 2, z * 1.06, z * 1.06); }); }
  x.drawImage(kbase, 0, 0, w, h); const p = kfleet.pos; let n = 0;
  for (let i = 0; i < kfleet.n; i++) {
    const a = p[3 * i], b = p[3 * i + 1], o = Math.atan2(b, a) / RAD; if (o < KW[0] || o > KW[1]) continue; const l = Math.atan2(p[3 * i + 2], Math.hypot(a, b) * (1 - E2)) / RAD; if (l < KW[2] || l > KW[3]) continue;
    const over = inKenya(l, o); let q = null; if (over) q = [o, l]; else if (kcase) { const c = kpts.filter(k => Math.hypot(k[0] - o, k[1] - l) < 5.6); if (c.length) q = c[(i * 7919) % c.length]; }
    const px = X(o), py = Y(l); if (q) { n++; const tx = over ? px : X(q[0]), ty = over ? py + 10 : Y(q[1]), sx = px, sy = py - (over ? 16 : 0); x.fillStyle = 'rgba(31,134,181,.38)'; const ang = Math.atan2(ty - sy, tx - sx), r = 5; x.beginPath(); x.moveTo(sx, sy); x.lineTo(tx - Math.sin(ang) * r, ty + Math.cos(ang) * r); x.lineTo(tx + Math.sin(ang) * r, ty - Math.cos(ang) * r); x.fill(); x.fillStyle = '#161616'; x.fillRect(sx - 8, sy - 2, 16, 4); x.fillRect(sx - 3, sy - 4, 6, 8); }
    else { x.fillStyle = '#8a8475'; x.fillRect(px - 5, py - 1.5, 10, 3); }
  }
  x.fillStyle = '#161616'; x.font = '700 17px Archivo,system-ui'; x.textAlign = 'center'; x.fillText('Kenya', X(38.6), Y(1.2)); if (!(tick % 6)) $('k-n').textContent = n;
}
function fleet2031() { const y = year; fleet(2031); fleet(y); }
function kset(c) {
  kcase = c; document.querySelectorAll('#ktabs button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.k === c)); const v = R.kenya[c ? 'high' : 'low'][5];
  $('k-text').textContent = c ? 'Satellites send their capacity to where the homes are, even from over Tanzania or the ocean.' : 'Satellites spread their capacity evenly over the whole area they can reach. Over a day, the share Kenya gets is about the same as the capacity of the satellites directly above it.';
  $('k-sub').textContent = c ? 'satellites can reach Kenya right now. They share their capacity with the countries around it.' : 'satellites are above Kenya right now, each with 1,000 Gbps of capacity.';
  $('k-h').textContent = v + ' million'; $('k-bar').style.width = v / R.kenya.homes * 100 + '%';
}
kset(1);
// ---- the year picked in the chart, the view, and the loop
function pick(y) { fleet(y); $('showing').textContent = `Showing ${y === 2026 ? 'today' : y}: ${fmt(M)} satellites`; }
window.pickYear = pick; pick(2026);
let shown = 'globe'; $('views').onclick = e => { const v = e.target.dataset.v; if (!v) return; shown = v; document.querySelectorAll('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); ['globe', 'map', 'sky'].forEach(i => { $(i).hidden = i !== v; }); };
const mark = () => document.querySelectorAll('.sp').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === speed)); document.querySelectorAll('.sp').forEach(b => b.onclick = () => { speed = +b.dataset.s; mark(); }); if (matchMedia('(prefers-reduced-motion: reduce)').matches) speed = 1; mark();
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play'; };
const io = new IntersectionObserver(es => es.forEach(e => { if (e.target === $('stage')) G_on = e.isIntersecting; else K_on = e.isIntersecting; }), { rootMargin: '100px' }); io.observe($('stage')); io.observe($('kmap'));
let prev = null, tick = 0;
function frame(ts) {
  const dt = prev === null ? 0 : Math.min(ts - prev, 100); prev = ts; if (playing) { t += dt * speed; if (!drag && speed > 1) view.lon += dt * .0022; }
  if (G_on) { update(); if (shown === 'sky' || !(tick % 6)) L = look(); if (shown === 'globe') globe(); else if (shown === 'map') map(); else sky(); if (!(tick % 6)) { $('use').textContent = fmt(L.use); $('clock').textContent = new Date(t).toISOString().slice(0, 16).replace('T', '  ') + ' UTC'; } }
  if (K_on) kmap(ts); tick++; requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
