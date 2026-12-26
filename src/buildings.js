// Turns footprints into London buildings. The shells and roofs are built here; what a wall looks like is decided by a style (src/facade/styles),
// drawn by the wall shader (src/facade/shader.js) and, near the rider, given real mouldings (src/facade/relief.js). See docs/FACADES.md.
import { wallSurface } from './facade/surface.js';
import * as THREE from 'three';
import { hash, clamp } from './data.js';
import { SIGN, makeSigns } from './textures.js';
import { wallMat } from './facade/shader.js';
import { surveyed } from './facade/survey.js';
import { district, material, era, grand, MATS } from './facade/place.js';
import { Front, Records, H as KIT, finish } from './facade/layout.js';
import { Relief } from './facade/relief.js';
import { STYLES } from './facade/index.js';
import { PLAIN } from './facade/plain.js';
import { Grid } from './streets.js';
import { drop } from './lean.js';

const TILE = 256;

// A wall or roof repeats its dimensions, material, sign and colour at every
// corner. Store one pair of integer texels per run and point the vertices at it.
class Faces {
  constructor() {
    this.texels = 0;
    this.last = -1;
    this.bits = new Uint32Array(1 << 20);
    this.floats = new Float32Array(this.bits.buffer);
    this.uniform = { value: null };
  }
  reserve(n) {
    const start = this.texels;
    this.texels += n;
    if (this.texels * 4 > this.bits.length) {
      const next = new Uint32Array(this.bits.length * 2);
      next.set(this.bits);
      this.bits = next;
      this.floats = new Float32Array(next.buffer);
    }
    return start;
  }
  // The low two bits select the UVs for this corner. Most walls span their
  // full width and flat roofs use world coordinates. Keep other UVs verbatim.
  corner(b, x, y, z, u, v) {
    const face = this.add(b);
    if (v === y && u === 0) return face * 4;
    if (v === y && u === b.W) return face * 4 + 1;
    if (u === x && v === z) return face * 4 + 2;
    const i = this.reserve(1) * 4;
    this.bits[i] = face;
    this.floats[i + 1] = u;
    this.floats[i + 2] = v;
    return i + 3;
  }
  add(b) {
    const material = (b.mat & 255) | (b.use & 255) << 8 | (b.lm & 255) << 16 | b.gf << 24;
    const sign = (b.sign & 65535) | b.seed << 16;
    const colour = (b.r & 255) | (b.g & 255) << 8 | (b.b & 255) << 16;
    if (this.last >= 0 && this.w === b.W && this.h === b.H && this.y === b.y0 &&
        this.material === material && this.sign === sign && this.colour === colour) return this.last;
    this.last = this.reserve(2);
    const i = this.last * 4;
    this.floats[i] = this.w = b.W;
    this.floats[i + 1] = this.h = b.H;
    this.floats[i + 2] = this.y = b.y0;
    this.bits[i + 3] = this.material = material;
    this.bits[i + 4] = this.sign = sign;
    // Match the old normalised byte attribute. Dividing in the shader can
    // round differently and move an edge in the lighting calculation.
    this.colour = colour;
    this.floats[i + 5] = (b.r & 255) / 255;
    this.floats[i + 6] = (b.g & 255) / 255;
    this.floats[i + 7] = (b.b & 255) / 255;
    return this.last;
  }
  finish() {
    const height = Math.max(1, Math.ceil(this.texels / 2048));
    const data = this.bits.subarray(0, height * 8192);
    const texture = new THREE.DataTexture(data, 2048, height, THREE.RGBAIntegerFormat, THREE.UnsignedIntType);
    texture.needsUpdate = true;
    this.uniform.value = drop(texture);
    this.bits = this.floats = null;
  }
}

class Buf {
  constructor(faces) { this.faces = faces; this.n = 0; this.cap = 1024; this.alloc(); this.ix = new Uint16Array(2048); this.count = 0; }
  triangle(a, b, c) {
    const wide = this.n > 65535;
    if (this.count + 3 > this.ix.length || (wide && this.ix instanceof Uint16Array)) {
      const next = wide ? new Uint32Array(this.ix.length * 2) : new Uint16Array(this.ix.length * 2);
      next.set(this.ix);
      this.ix = next;
    }
    this.ix[this.count++] = a;
    this.ix[this.count++] = b;
    this.ix[this.count++] = c;
  }
  alloc() { const o = this.p && this, c = this.cap, mk = (T, k, a) => { const b = new T(c * k); if (a) b.set(a); return b; }; this.p = mk(Float32Array, 3, o?.p); this.nr = mk(Int8Array, 4, o?.nr); this.face = mk(Uint32Array, 1, o?.face); }
  v(x, y, z, nx, ny, nz, u, v, B) {
    if (this.n === this.cap) { this.cap *= 2; this.alloc(); } const i = this.n++, a = i * 3, b = i * 4;
    this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.nr[b] = nx * 127; this.nr[b + 1] = ny * 127; this.nr[b + 2] = nz * 127;
    this.face[i] = this.faces.corner(B, x, y, z, u, v);
    return i;
  }
}
const PAL = { // base colours, sRGB
  0: ['#b39a6c', '#a88f63', '#9c855f', '#bba679', '#8d7a5b', '#a59372'], 1: ['#9a4f3a', '#8c4433', '#a55b42', '#93503f', '#7f4032'], 2: ['#ece7da', '#f0ece2', '#e6dfcd', '#e9e4d8', '#dfe0dc', '#ead9c3'],
  3: ['#cfc8b8', '#c6bfae', '#d6cfbf', '#bdb6a6'], 4: ['#6f8894', '#7d9096', '#5e7884', '#8a979a', '#566b78'], 5: ['#a5a198', '#99958c', '#b0aca2'], 6: ['#c9bea6', '#c2b69d', '#d0c6b0'], 7: ['#c3c8cb', '#aeb4b8'], 8: ['#7f8b8c'],
};
for (const k in PAL) PAL[k] = PAL[k].map(h => parseInt(h.slice(1), 16));

function roadGrid(sp) { // centrelines, so walls that stand across a street can be opened into archways
  const g = new Grid(), E = sp.get('edges'), L = sp.lines('edge'), segs = []; for (let e = 0; e < L.n; e++) { const p = L.of(e); for (let k = 0; k < p.length / 2 - 1; k++) { const x1 = p[k * 2], z1 = p[k * 2 + 1], dx = p[k * 2 + 2] - x1, dz = p[k * 2 + 3] - z1, l = Math.hypot(dx, dz); if (l < 1e-3) continue; g.add(segs.length, x1, z1, x1 + dx, z1 + dz); segs.push([e, x1, z1, dx, dz, l, E[e * 8 + 5] / 10]); } } return { g, segs };
}
/** Pubs and theatres carry their own names; every piece of the map has a sheet of its own for them. */
export const signsOf = (bp, sp) => { const use = bp.get('use'), nm = bp.get('name'); return makeSigns([...new Set([...use].map((u, i) => u >= 2 && nm[i] ? sp.head.names[nm[i] - 1] : null).filter(Boolean))]); };
export function buildBuildings(pack, sp, T, signs, scene, tick, skip, plan) { T.wall ??= wallSurface(); let undo = null;
  const streets = sp.head; let roads = roadGrid(sp);
  const ring = pack.lines('ring'), rings = pack.get('rings'), G = Object.fromEntries(['h', 'mh', 'rh', 'rdir', 'mat', 'col', 'rcol', 'roof', 'use', 'name', 'seed', 'lm'].map(k => [k, pack.get(k)]));
  const N = G.h.length, tiles = new Map(), frontTex = { value: null }, faces = new Faces(), mat = wallMat(T, signs.tex, frontTex, faces.uniform), group = new THREE.Group(); scene.add(group); const { survey, twice } = plan || surveyed(pack, sp, skip), records = new Records(), relief = new Relief(scene, T, signs.tex); let plots = 0, styled = {};
  const B = { W: 0, H: 0, y0: 0, mat: 0, use: 0, lm: 0, gf: 0, sign: 0, seed: 0, r: 0, g: 0, b: 0 }, rgb = c => { let r = c >> 16, g = c >> 8 & 255, b = c & 255; const l = r * .3 + g * .59 + b * .11, mx = Math.max(r, g, b), sat = mx ? (mx - Math.min(r, g, b)) / mx : 0, k = sat > .42 ? .42 / sat : 1; B.r = l + (r - l) * k; B.g = l + (g - l) * k; B.b = l + (b - l) * k; };
  const walls = []; // for collision: x1,z1,x2,z2
  const wall = (o, x1, z1, x2, z2, y0, y1a, y1b) => { // from point 1 to point 2; outside is on its right in x,z
    const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz); if (L < .02) return; const nx = dz / L, nz = -dx / L; B.W = L;
    const a = o.v(x1, y0, z1, nx, 0, nz, L, y0, B), b = o.v(x2, y0, z2, nx, 0, nz, 0, y0, B), c = o.v(x1, y1a, z1, nx, 0, nz, L, y1a, B), d = o.v(x2, y1b, z2, nx, 0, nz, 0, y1b, B); o.triangle(b, a, c); o.triangle(b, c, d);
  };
  const thru = new Set(), across = (x1, z1, x2, z2, i) => { const [, rx, rz, dx, dz] = roads.segs[i], ex = x2 - x1, ez = z2 - z1, D = ex * dz - ez * dx; if (Math.abs(D) < 1e-6) return -1; const t = ((rx - x1) * dz - (rz - z1) * dx) / D, q = ((rx - x1) * ez - (rz - z1) * ex) / D; return t >= 0 && t <= 1 && q >= 0 && q <= 1 ? q : -1; };
  const swall = (o, x1, z1, x2, z2, y0, y1, solid) => { // an outside wall, with an archway wherever a street runs through it
    const L = Math.hypot(x2 - x1, z2 - z1); if (L < .02) return; const ux = (x2 - x1) / L, uz = (z2 - z1) / L, gaps = solid ? openingsIn(x1, z1, x2, z2) : closed;
    if (!gaps.length) { wall(o, x1, z1, x2, z2, y0, y1, y1); if (solid) walls.push(x1, z1, x2, z2); return; }
    let at = 0; const top = Math.min(5.8, y1 - .5), part = (a, b, lo) => { if (b - a < .05) return; const p = [x1 + ux * a, z1 + uz * a, x1 + ux * b, z1 + uz * b], keep = B.use; if (lo > y0) B.use = 9; if (lo < y1) wall(o, ...p, lo, y1, y1); B.use = keep; if (lo === y0) walls.push(...p); };
    for (const [a, b] of gaps) { part(at, a, y0); part(Math.max(at, a), b, top < 3 ? y1 : top); at = Math.max(at, b); } part(at, L, y0);
  };
  /** Lines every way through a building: a wall along each side of the street and a soffit above it, wherever that is inside the building and not in the middle of another street. */
  const tunnels = (o, y1, P, n, holes) => {
    const top = Math.min(5.8, y1 - .5); if (top < 3) return; const keep = B.use, rings = [[...P].slice(0, n * 2), ...holes], pts = r => Array.from({ length: r.length / 2 }, (_, k) => [r[k * 2], r[k * 2 + 1]]);
    const edges = f => { for (const r of rings) for (let k = 0, m = r.length; k < m; k += 2) f(r[k], r[k + 1], r[(k + 2) % m], r[(k + 3) % m]); }, inside = (x, z) => { let c = false; edges((x1, z1, x2, z2) => { if (z1 > z !== z2 > z && x < (x2 - x1) * (z - z1) / (z2 - z1) + x1) c = !c; }); return c; };
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < n; k++) { x0 = Math.min(x0, P[k * 2]); x1 = Math.max(x1, P[k * 2]); z0 = Math.min(z0, P[k * 2 + 1]); z1 = Math.max(z1, P[k * 2 + 1]); }
    const ways = [...new Set(roads.g.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 12))].map(i => { const [e, x, z, dx, dz, l, w] = roads.segs[i]; return { x, z, fx: dx / l, fz: dz / l, l, h: w / 2 + 1.5, in: thru.has(e) || inside(x, z) || inside(x + dx, z + dz) }; }); B.use = 9;
    const strip = (x, z, X, Z) => { wall(o, X, Z, x, z, 0, top, top); walls.push(x, z, X, Z); };
    for (const a of ways) { if (!a.in) continue; const { fx, fz, h } = a, l = a.l + 2 * h; // both ends go on a little, to meet the next stretch where the street bends
      for (const s of [1, -1]) { const x = a.x + fz * h * s - fx * h, z = a.z - fx * h * s - fz * h, cut = [0, h, h + a.l, l], add = (c, d) => { const t = c / d; if (t > 0 && t < l) cut.push(t); };
        edges((x1, z1, x2, z2) => { const ex = x2 - x1, ez = z2 - z1, D = fx * ez - fz * ex, k = ((x1 - x) * fz - (z1 - z) * fx) / D; if (k >= 0 && k <= 1) add((x1 - x) * ez - (z1 - z) * ex, D); });
        for (const b of ways) if (b !== a) { const c = (x - b.x) * b.fz - (z - b.z) * b.fx, d = fx * b.fz - fz * b.fx, u = (x - b.x) * b.fx + (z - b.z) * b.fz, v = fx * b.fx + fz * b.fz; add(b.h - c, d); add(-b.h - c, d); add(-u, v); add(b.l - u, v); for (const e of [0, b.l]) { const X = b.x + b.fx * e - x, Z = b.z + b.fz * e - z, m = X * fx + Z * fz, r = b.h ** 2 - (X * fz - Z * fx) ** 2; if (r > 0) { add(m - Math.sqrt(r), 1); add(m + Math.sqrt(r), 1); } } }
        cut.sort((p, q) => p - q); for (let k = 1; k < cut.length; k++) { const p = cut[k - 1], q = cut[k], m = (p + q) / 2, X = x + fx * m, Z = z + fz * m; if (q - p < .02 || !inside(X, Z)) continue;
          const slack = m > h && m < h + a.l ? -.01 : .01; if (ways.some(b => { const u = clamp((X - b.x) * b.fx + (Z - b.z) * b.fz, 0, b.l); return b !== a && Math.hypot(X - b.x - b.fx * u, Z - b.z - b.fz * u) < b.h + slack; })) continue;
          const e = [x + fx * p, z + fz * p, x + fx * q, z + fz * q]; s > 0 ? strip(...e) : strip(e[2], e[3], e[0], e[1]); } }
      const over = r => [c => c + h, c => a.l + h - c].reduce((r, f) => clip(r, p => f((p[0] - a.x) * fx + (p[1] - a.z) * fz)), [1, -1].reduce((r, s) => clip(r, p => h + s * ((p[0] - a.x) * fz - (p[1] - a.z) * fx)), r)), [out, ...cuts] = rings.map(r => over(pts(r))); if (out.length < 3) continue;
      const all = [out, ...cuts.filter(c => c.length > 2)], V = all.flat(), id = V.map(p => o.v(p[0], top, p[1], 0, -1, 0, p[0], p[1], B)); for (const q of THREE.ShapeUtils.triangulateShape(all[0].map(p => new THREE.Vector2(...p)), all.slice(1).map(c => c.map(p => new THREE.Vector2(...p))))) { const [p, r, s] = q.map(k => V[k]), up = (r[1] - p[1]) * (s[0] - p[0]) - (r[0] - p[0]) * (s[1] - p[1]) > 0; o.triangle(id[q[0]], id[q[up ? 2 : 1]], id[q[up ? 1 : 2]]); } }
    B.use = keep;
  };
  const face = (o, pts, uvs) => { // planar polygon as a fan-free triangulation, facing up
    const [a, b, c] = pts; if (!c) return; let nx = 0, ny = 0, nz = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); } const l = Math.hypot(nx, ny, nz); if (l < 1e-5) return; const s = ny < 0 ? -1 / l : 1 / l; nx *= s; ny *= s; nz *= s;
    const h = Math.hypot(nx, nz), tx = h > .02 ? nz / h : 1, tz = h > .02 ? -nx / h : 0, id = pts.map((p, i) => o.v(p[0], p[1], p[2], nx, ny, nz, uvs ? uvs[i][0] : p[0] * tx + p[2] * tz, uvs ? uvs[i][1] : h > .02 ? p[1] / h : p[2], B));
    const t = pts.length === 3 ? [[0, 1, 2]] : pts.length === 4 && convex(pts) ? [[0, 1, 2], [0, 2, 3]] : THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[2])), []);
    for (const [i, j, k] of t) { const p = pts[i], q = pts[j], r = pts[k], cy = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]); if (cy >= 0) o.triangle(id[i], id[j], id[k]); else o.triangle(id[i], id[k], id[j]); }
  };
  const box = (o, x, z, y0, y1, w, d, c, s, m) => { // small oriented box: chimneys, plant rooms
    const q = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]); B.mat = m; for (let i = 0; i < 4; i++) wall(o, ...q[i], ...q[(i + 1) % 4], y0, y1, y1); face(o, q.map(p => [p[0], y1, p[1]]));
  };
  const signIx = new Map(); signs.pubs.forEach((n, i) => signIx.set(n, SIGN.shops + i));
  // ---------- ordinary buildings: cut into plots, given a style each
  const EK = new Uint8Array(4096), EE = new Int32Array(4096), EP = new Float32Array(4096), LIST = Object.values(STYLES).map(s => ({ s, k: Math.floor(hash(s.meta.id.length * 77 + s.meta.id.charCodeAt(0), s.meta.id.charCodeAt(1) * 31 + s.meta.id.charCodeAt(s.meta.id.length - 1)) * 9999) }));
  const choose = p => { let b = PLAIN, bs = .08; for (const { s, k } of LIST) { const v = s.fits(p); if (v > 0) { const q = v * (.7 + .6 * hash(p.seed, k)); if (q > bs) { bs = q; b = s; } } } styled[b.meta.id] = (styled[b.meta.id] || 0) + 1; return b; };
  const oops = new Set(), force = (typeof window !== 'undefined' && window.STYLE) || null; // tools/facade.mjs shows one style on a sample street
  const rough = (v, s) => Math.round(v / s) * s;
  function plot(o) { plots++; const p = { ...o }; p.m = p.mat; p.mat = MATS[p.m]; p.era = era(p.m, p.district, p.H, p.area, p.seed, p.grand); p.style = p.y0 ? PLAIN : force ? STYLES[force] ?? PLAIN : choose(p); // upper storeys that stand on a separate piece of the map are always plain
    const r = p.style.roof?.(p, KIT) ?? (p.map === 1 ? 'pitched' : p.map === 7 ? 'mansard' : 'parapet'); p.roof = typeof r === 'string' ? r : r.kind; p.rise = r.rise; return p; }
  /** The stretches of an edge that a street passes under, measured from its first point. */
  const closed = [];
  const openingsIn = (x1, z1, x2, z2) => {
    if (!thru.size) return closed;
    const L = Math.hypot(x2 - x1, z2 - z1);
    if (L < .02) return closed;
    const gaps = [], seen = new Set(); const ux = (x2 - x1) / L, uz = (z2 - z1) / L; for (const i of roads.g.near((x1 + x2) / 2, (z1 + z2) / 2, L / 2 + 12)) { if (seen.has(i)) continue; seen.add(i); const [e, rx, rz, dx, dz, l, w] = roads.segs[i]; if (!thru.has(e)) continue; const h = w / 2 + 1.5, fx = dx / l, fz = dz / l; let a = 0, b = L; const within = (c0, c1, lo, hi) => { if (Math.abs(c1) < 1e-6) { if (c0 < lo || c0 > hi) b = -1; return; } const p = (lo - c0) / c1, q = (hi - c0) / c1; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }; within((x1 - rx) * fz - (z1 - rz) * fx, ux * fz - uz * fx, -h, h); within((x1 - rx) * fx + (z1 - rz) * fz, ux * fx + uz * fz, -.6, l + .6); if (b - a > .02) gaps.push([a, b]); } return gaps.sort((a, b) => a[0] - b[0]); };
  const solidWall = (x1, z1, x2, z2, gaps) => { const L = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / L, uz = (z2 - z1) / L; let at = 0; for (const [a, b] of [...gaps, [L, L]]) { if (a - at > .05) walls.push(x1 + ux * at, z1 + uz * at, x1 + ux * a, z1 + uz * a); at = Math.max(at, b); } };
  function fresh(i, o, P, n, cx, cz, A, r0, r1) {
    const h = G.h[i], y0 = G.mh[i] < 1 ? 0 : G.mh[i], seed = G.seed[i], map = G.roof[i], holes = []; for (let j = r0 + 1; j < r1; j++) holes.push(ring.of(j)); thru.clear();
    for (let j = 0; j < n; j++) { const q = (j + 1) % n, w = survey.wall(i, P[j * 2], P[j * 2 + 1], P[q * 2], P[q * 2 + 1]); EK[j] = w.k; EE[j] = w.e; EP[j] = w.pave; const x1 = P[j * 2], z1 = P[j * 2 + 1], x2 = P[q * 2], z2 = P[q * 2 + 1]; if (y0 < 2.4) for (const g of roads.g.near((x1 + x2) / 2, (z1 + z2) / 2, Math.hypot(x2 - x1, z2 - z1) / 2 + 1)) if (across(x1, z1, x2, z2, g) >= 0) thru.add(roads.segs[g][0]); }
    // which side is the front
    let main = -1, best = 0, street = '', rank = 9; for (let j = 0; j < n; j++) if (EK[j] === 2) { const q = (j + 1) % n, L = Math.hypot(P[q * 2] - P[j * 2], P[q * 2 + 1] - P[j * 2 + 1]), rk = survey.rank(EE[j]), s = Math.min(L, 16) * (EE[j] < 0 ? .5 : 1.6 - rk * .1); if (s > best) { best = s; main = j; street = survey.street(EE[j]); rank = rk; } }
    const d = force ? window.SAMPLE.district || 'soho' : district(cx, cz), m = force ? G.mat[i] : material(G.mat[i], G.col[i] >= 0, seed, d, street, h, A), sure = G.col[i] >= 0 && m === G.mat[i], sg = G.use[i] >= 2 && signIx.has(streets.names[G.name[i] - 1]) ? signIx.get(streets.names[G.name[i] - 1]) : -1, use = ['house', 'shop', 'pub', 'theatre'][G.use[i]] || 'house';
    const base = { id: i, y0, seed, mat: m, use, H: h, area: A, district: d, street, rank, grand: grand(street), sure, color: sure ? tame(G.col[i], m) : undefined, map, x: cx, z: cz, sign: sg, count: 1, index: 0 }, bb = obb(P, n); let cut = null, ax = bb.w >= bb.d ? bb.c : -bb.s, az = bb.w >= bb.d ? bb.s : bb.c, W = 0, D = Math.min(bb.w, bb.d);
    if (main >= 0) { const q = (main + 1) % n; W = Math.hypot(P[q * 2] - P[main * 2], P[q * 2 + 1] - P[main * 2 + 1]); const fx = (P[q * 2] - P[main * 2]) / W, fz = (P[q * 2 + 1] - P[main * 2 + 1]) / W; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let j = 0; j < n; j++) { const a = P[j * 2] * fx + P[j * 2 + 1] * fz, b = -P[j * 2] * fz + P[j * 2 + 1] * fx; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } ax = fx; az = fz; const len = a1 - a0; D = b1 - b0; base.W = len; base.D = D;
      const house = use === 'house' && h < 19.5 && D < 19 && rank > 2; const want = house ? 5.4 + 2 * hash(seed, 60) : 8 + 6 * hash(seed, 60); if (!force && !y0 && m < 4 && !holes.length && !thru.size && A > 70 && A < 3400 && h < 27 && ![2, 5, 6].includes(map) && len > want * 1.75 && D < (house ? 20 : 34) && A > len * D * .6) { const N = Math.max(2, Math.round(len / want)); cut = [a0 - 1]; for (let k = 1; k < N; k++) cut.push(a0 + len * (k + (house ? 0 : (hash(seed, 61 + k) - .5) * .36)) / N); cut.push(a1 + 1); } }
    base.W ??= Math.max(bb.w, bb.d); base.D ??= D; let corner = 0; for (let j = 0; j < n; j++) { const q = (j + 1) % n; if (EK[j] === 2 && EK[q] === 2) { const a = [P[q * 2] - P[j * 2], P[q * 2 + 1] - P[j * 2 + 1]], r = (q + 1) % n, b = [P[r * 2] - P[q * 2], P[r * 2 + 1] - P[q * 2 + 1]], c = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1); if (c < .6) corner = 1; } } base.corner = !!corner;
    for (let j = 0; j < n; j++) { const q = (j + 1) % n; if (h > .9 && y0 < 2.4) solidWall(P[j * 2], P[j * 2 + 1], P[q * 2], P[q * 2 + 1], openingsIn(P[j * 2], P[j * 2 + 1], P[q * 2], P[q * 2 + 1])); }
    if (!cut) { const p = plot(base), roof = shell(o, p, P, n, holes, i, ax, az, null); if (thru.size) { const [y, c] = roof; Object.assign(B, { H: y, y0: 0, mat: p.m, use: 9, lm: 0, gf: 1, seed }); rgb(c); tunnels(o, y, P, n, holes); } return; }
    // a row of plots, side by side: each has its own style, height and roof, unless the first is the kind built as one terrace
    const N = cut.length - 1, first = plot({ ...base, W: base.W / N, area: A / N, count: N }), row = !!first.style.meta.terrace && hash(seed, 62) < .8, pts = []; for (let j = 0; j < n; j++) pts.push([P[j * 2], P[j * 2 + 1]]); const PL = [];
    for (let k = 0; k < N; k++) { let q = clip(pts, v => v[0] * ax + v[1] * az - cut[k]); q = tidy(clip(q, v => cut[k + 1] - v[0] * ax - v[1] * az)); if (q.length < 3) { PL.push(null); continue; } const s = Math.floor(hash(seed + k * 7919, 63) * 65535), t = hash(s, 64); if (row) { const p = { ...first, seed: s, base: seed, index: k, H: h + (hash(s, 65) < .22 ? (hash(s, 66) - .5) * .5 : 0) }; PL.push([p, q]); } else { const drop = h > 11.5 && t < .24 ? -2.9 : t < .4 ? -.2 - 1.3 * hash(s, 67) : t < .62 ? .35 * hash(s, 68) : 0, nm = sure || hash(s, 69) < .45 ? m : material(0, false, s, d, street, h, A / N); const w = Math.min(cut[k + 1], cut[N] - 1) - Math.max(cut[k], cut[0] + 1); PL.push([plot({ ...base, mat: nm, seed: s, W: w, H: h + drop, area: A / N, count: N, index: k, sign: k === (N >> 1) ? sg : -1, use: use === 'pub' && k !== (N >> 1) ? 'shop' : use }), q]); } }
    PL.forEach((e, k) => { if (!e) return; const [p, q] = e, F = new Float32Array(q.length * 2); q.forEach((v, j) => { F[j * 2] = v[0]; F[j * 2 + 1] = v[1]; }); shell(o, p, F, q.length, [], i, ax, az, { lo: cut[k], hi: cut[k + 1], left: PL[k - 1]?.[0].H, right: PL[k + 1]?.[0].H, k, N }); });
  }
  const tidy = q => q.filter((v, i) => { const w = q[(i + 1) % q.length]; return Math.hypot(v[0] - w[0], v[1] - w[1]) > .04; }), tame = (c, m) => { rgb(c); if (m < 2) { const l = B.r * .3 + B.g * .5 + B.b * .2, k = Math.min(1, (m ? 92 : 135) / Math.max(l, 1)), q = m ? .72 : .85; B.r = (l + (B.r - l) * q) * k; B.g = (l + (B.g - l) * q) * k; B.b = (l + (B.b - l) * q) * k; } /* map colours for brick are often a bright flat orange: real brick is duller and darker */ return Math.round(B.r) << 16 | Math.round(B.g) << 8 | Math.round(B.b); };
  /** One plot: its walls, their styles, its roof and chimneys. */
  function shell(o, p, P, n, holes, i, ax, az, cut) {
    const { seed, m } = p, h = p.H, mans = p.roof === 'mansard', pitch = p.roof === 'pitched' || [2, 5, 6].includes(p.map) && !cut && p.map; let rise = mans || p.roof === 'pitched' ? Math.min(p.rise ?? (mans ? 2.9 : 3), h * .32) : 0; if (h < 7) rise = Math.min(rise, 1.6); const old = !cut && [2, 5, 6].includes(p.map); if (old) rise = Math.min(G.rh[i], h * .45); const eave = h - rise; p.eave = eave;
    // walls seen from the street are fronts; the rest are plain
    const kind = new Uint8Array(n), ed = new Int32Array(n), pv = new Float32Array(n); for (let j = 0; j < n; j++) { const q = (j + 1) % n, x1 = P[j * 2], z1 = P[j * 2 + 1], x2 = P[q * 2], z2 = P[q * 2 + 1]; if (cut) { const a = x1 * ax + z1 * az, b = x2 * ax + z2 * az; if (Math.abs(a - cut.lo) < .03 && Math.abs(b - cut.lo) < .03) { kind[j] = 3; continue; } if (Math.abs(a - cut.hi) < .03 && Math.abs(b - cut.hi) < .03) { kind[j] = 4; continue; } const w = survey.wall(i, x1, z1, x2, z2); kind[j] = w.k; ed[j] = w.e; pv[j] = w.pave; } else { kind[j] = EK[j]; ed[j] = EE[j]; pv[j] = EP[j]; } }
    const nrm = j => { const q = (j + 1) % n, dx = P[q * 2] - P[j * 2], dz = P[q * 2 + 1] - P[j * 2 + 1], L = Math.hypot(dx, dz) || 1; return [dz / L, -dx / L]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1]; let start = 0; for (let j = 0; j < n; j++) { const a = (j + n - 1) % n; if (kind[j] !== 2 || kind[a] !== 2 || dot(nrm(j), nrm(a)) < .9) { start = j; break; } }
    const runs = []; for (let c = 0; c < n; c++) { const j = (start + c) % n; if (kind[j] !== 2) continue; const a = (j + n - 1) % n, r = runs[runs.length - 1]; if (c && r && r[r.length - 1] === a && dot(nrm(j), nrm(a)) >= .9) r.push(j); else runs.push([j]); }
    let mainR = null, ms = -1, wc = p.color ?? PAL[m][Math.floor(hash(seed, 1) * PAL[m].length)]; const F = runs.map(r => { const pts = new Float32Array(r.length * 2 + 2); for (let k = 0; k <= r.length; k++) { const v = k === 0 ? (r[r.length - 1] + 1) % n : r[r.length - k]; pts[k * 2] = P[v * 2]; pts[k * 2 + 1] = P[v * 2 + 1]; } let e = -1, pave = 99; for (const j of r) if (pv[j] < pave) { pave = pv[j]; e = ed[j]; } const nl = (r[r.length - 1] + 1) % n, nr = (r[0] + n - 1) % n, f = new Front(p, pts, eave, { y0: p.y0, e, pave, street: survey.street(e), rank: survey.rank(e), joinL: kind[nl] === 2 && r.length < n ? nrm(nl) : 0, joinR: kind[nr] === 2 && r.length < n ? nrm(nr) : 0 }), s = Math.min(f.W, 16) * (e < 0 ? .5 : 1.6 - f.rank * .1); if (s > ms) { ms = s; mainR = f; } if (thru.size) for (let k = 0; k < r.length; k++) { const j = r[r.length - 1 - k], q = (j + 1) % n, L = f.S[k + 1] - f.S[k]; for (const [a, b] of openingsIn(P[j * 2], P[j * 2 + 1], P[q * 2], P[q * 2 + 1])) (f.gaps ??= []).push([f.S[k] + L - b, f.S[k] + L - a]); } return f; }); for (const f of F) f.main = f === mainR;
    for (const f of F) { // long walls hold several buildings
      const w = m === 4 || m === 5 || p.style.meta.whole || force ? 1e9 : 13 + 11 * hash(seed, 80), k = Math.max(1, Math.round(f.W / w)), one = k > 1 && hash(seed, 81) < .35; if (k === 1) { const colour = front(o, f); if (f.main) wc = colour; continue; } let a = 0; for (let c = 0; c < k; c++) { const b = c === k - 1 ? f.W : f.W * (c + 1 + (hash(seed + c, 82) - .5) * .4) / k, s = Math.floor(hash(seed + c * 31 + Math.round(f.W), 83) * 65535), q = one ? { ...p } : plot({ ...p, mat: m, map: p.map, seed: s, W: b - a, D: p.D, sign: -1, use: p.use === 'house' ? 'house' : hash(s, 84) < .85 ? 'shop' : 'house' }); q.roof = p.roof; q.eave = eave; if (!one) q.seed = s; front(o, part(f, a, b, q, c === 0, c === k - 1)); a = b; } }
    /* only the front of a painted house is painted */ const brick = m < 2 ? m : m === 4 ? 4 : m === 5 ? 5 : hash(seed, 85) < .8 ? 0 : 2, back = brick === m ? wc : PAL[brick][Math.floor(hash(seed, 86) * PAL[brick].length)]; Object.assign(B, { H: eave, y0: p.y0, use: 0, lm: 0, gf: p.y0 ? 0 : 1, seed, sign: 0 });
    const plain = (j, y0, y1, blank) => { const q = (j + 1) % n; B.mat = brick; B.use = blank ? 9 : 0; rgb(back); wall(o, P[j * 2], P[j * 2 + 1], P[q * 2], P[q * 2 + 1], y0, y1, y1); };
    for (let j = 0; j < n; j++) { if (kind[j] === 2) continue; if (kind[j] > 2) { const y = kind[j] === 3 ? cut.left : cut.right; if (y !== undefined && y >= eave) continue; plain(j, Math.max(0, (y ?? 0) - 4.5), eave, true); continue; } if (thru.size) { const q = (j + 1) % n; B.mat = brick; rgb(back); B.use = kind[j] ? 0 : 9; swall2(o, P[j * 2], P[j * 2 + 1], P[q * 2], P[q * 2 + 1], eave); } else plain(j, p.y0, eave, kind[j] === 0 && eave < 27); /* a tower has windows on every side, even where no street sees them */ }
    for (const q of holes) for (let j = 0; j < q.length / 2; j++) { const e = (j + 1) % (q.length / 2); B.mat = brick; B.use = 0; rgb(back); wall(o, q[j * 2], q[j * 2 + 1], q[e * 2], q[e * 2 + 1], p.y0, eave, eave); if (p.y0 < 2.4) walls.push(q[j * 2], q[j * 2 + 1], q[e * 2], q[e * 2 + 1]); }
    if (p.y0 > 2.4) { const [c, ...hs] = [P.subarray(0, n * 2), ...holes].map(q => Array.from({ length: q.length / 2 }, (_, j) => new THREE.Vector2(q[j * 2], q[j * 2 + 1]))), all = [...c, ...hs.flat()]; B.mat = 5; B.use = 9; rgb(0x9b978d); const id = all.map(v => o.v(v.x, p.y0, v.y, 0, -1, 0, v.x, v.y, B)); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, hs)) { const up = (all[b].y - all[a].y) * (all[d].x - all[a].x) - (all[b].x - all[a].x) * (all[d].y - all[a].y) >= 0; o.triangle(id[a], id[up ? d : b], id[up ? b : d]); } } // the underside, over a passage or an open ground floor; courtyards stay open to the sky
    // the roof
    const rc = G.rcol[i], slate = c => { B.mat = c; B.use = 9; B.W = 0; rgb(rc >= 0 ? rc : c === 21 ? [0x4d5358, 0x565b60, 0x474c52][seed % 3] : c === 23 ? 0x8c5038 : [0x77756f, 0x6b6963, 0x85827a, 0x5d5d5b][seed % 4]); }, up = m === 5 || m === 4 ? .5 : .95; let hf = null, done = false, y = eave - up;
    if ((mans || pitch) && !holes.length) { let x0 = 0, z0 = 0, lo = 1e9, hi = -1e9; let dx = ax, dz = az; if (old && G.rdir[i] >= 0) { const a = G.rdir[i] * Math.PI / 180; dx = Math.cos(a); dz = Math.sin(a); } for (let j = 0; j < n; j++) { const v = -P[j * 2] * dz + P[j * 2 + 1] * dx; lo = Math.min(lo, v); hi = Math.max(hi, v); } const mid = (lo + hi) / 2, half = (hi - lo) / 2 || 1, off = (x, z) => (-x * dz + z * dx - mid) / half, run = mans ? Math.max(.4, 1 - 1.25 / half) : 0; let box2 = 0; for (let j = 0; j < n; j++) { const q = (j + 1) % n; box2 += P[j * 2] * P[q * 2 + 1] - P[q * 2] * P[j * 2 + 1]; } const full = Math.abs(box2) / 2 > .8 * (obb(P, n).A || 1);
      if (full && p.map !== 2 && !(mans && p.corner && !cut)) { done = true; const sk = p.map === 5 && old, rd = p.map === 6 && old, prof = mans ? t => { t = Math.abs(t); return t > run ? (1 - t) / (1 - run) * .84 : .84 + (run - t) / run * .16; } : sk ? t => (1 - t) / 2 : rd ? t => Math.sqrt(Math.max(0, 1 - t * t)) : t => 1 - Math.abs(t), strips = mans ? [-run, 0, run] : sk ? [] : rd ? [-.92, -.7, -.38, 0, .38, .7, .92] : [0], yb = mans ? eave - .45 : eave - .02, rr = mans ? rise + .45 : rise; hf = (x, z) => yb + rr * clamp(prof(clamp(off(x, z), -1, 1)), 0, 1);
        for (let j = 0; j < n; j++) { const q = (j + 1) % n, x1 = P[j * 2], z1 = P[j * 2 + 1], x2 = P[q * 2], z2 = P[q * 2 + 1], a = off(x1, z1), b = off(x2, z2), c = strips.map(s => (s - a) / (b - a)).filter(t => t > .001 && t < .999).sort((u, v) => u - v); let px = x1, pz = z1; B.mat = brick; B.use = 9; B.H = 1e3; rgb(back); for (const t of [...c, 1]) { const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, ya = hf(px, pz), y2 = hf(x, z); if (ya > eave + .02 || y2 > eave + .02) wall(o, px, pz, x, z, eave - .02, Math.max(eave, ya), Math.max(eave, y2)); px = x; pz = z; } }
        slate(p.style.meta.tiles ? 23 : m === 1 && !mans && hash(seed, 4) > .72 ? 23 : 21); B.W = mans ? 0 : 1; B.y0 = eave; const lim = [-1.0001, ...strips, 1.0001], pts = []; for (let j = 0; j < n; j++) pts.push([P[j * 2], P[j * 2 + 1]]); for (let s = 0; s < lim.length - 1; s++) { let q = clip(pts, v => off(v[0], v[1]) - lim[s]); q = clip(q, v => lim[s + 1] - off(v[0], v[1])); if (q.length > 2) face(o, q.map(v => [v[0], hf(v[0], v[1]), v[1]])); } B.y0 = p.y0; }
      else { let d = mans ? 1.15 : Math.min(3, half * .45), Q = inset(P, n, d), tries = 0; while (!fits(P, Q, n, d) && tries++ < 3) Q = inset(P, n, d *= .6); if (tries < 4) { done = true; const yb = mans ? eave - .4 : eave - .02; slate(21); for (let j = 0; j < n; j++) { const q = (j + 1) % n; slope(o, [[P[j * 2], yb, P[j * 2 + 1]], [P[q * 2], yb, P[q * 2 + 1]], [Q[q * 2], h, Q[q * 2 + 1]], [Q[j * 2], h, Q[j * 2 + 1]]]); } B.mat = 20; rgb(0x6b6963); face(o, Array.from({ length: n }, (_, j) => [Q[j * 2], h, Q[j * 2 + 1]])); furnish(Q, n, [], lie(Q, n, p.area), h, h, p); } } }
    if (!done) { slate(rc >= 0 ? 22 : 20); const Lie = lie(P, n, p.area); B.W = Lie.w / 2; B.H = Lie.d / 2; B.y0 = Lie.full; if (!p.y0 || p.H - p.y0 > 5) furnish(P, n, holes, Lie, y, eave, p); const c = [], hs = holes.map(q => { const a = []; for (let j = 0; j < q.length / 2; j++) a.push(new THREE.Vector2(q[j * 2], q[j * 2 + 1])); return a; }); for (let j = 0; j < n; j++) c.push(new THREE.Vector2(P[j * 2], P[j * 2 + 1])); const all = [...c, ...hs.flat()], id = all.map(v => o.v(v.x, y, v.y, 0, 1, 0, ...Lie.uv(v.x, v.y), B)); B.y0 = p.y0; for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, hs)) { const q = all[a], r = all[b], e = all[d]; if ((r.y - q.y) * (e.x - q.x) - (r.x - q.x) * (e.y - q.y) >= 0) o.triangle(id[a], id[b], id[d]); else o.triangle(id[a], id[d], id[b]); }
      if (p.area > 380 && !cut && p.H > 30) { /* lower roofs get theirs from furnish(), seen from the air only */  const bb = obb(P, n); for (let q = 0; q < Math.min(5, p.area / 300); q++) { const a = (hash(seed, q + 20) - .5) * bb.w * .55, b = (hash(seed, q + 30) - .5) * bb.d * .55, x = bb.x + a * bb.c - b * bb.s, z = bb.z + a * bb.s + b * bb.c; if (inside(P, n, x, z)) { rgb(0x8d908f); B.use = 9; B.H = 1e3; box(o, x, z, y, y + 1.2 + hash(seed, q) * 1.8, .8 + hash(seed, q + 5) * 1.6, .7 + hash(seed, q + 6) * 1.2, bb.c, bb.s, 7); } } } }
    if (mans && done && !p.y0) for (const f of F) { const N = Math.floor((f.W - .8) / 2.7), q = {}; for (let i = 0; i < N; i++) { f.at((i + .5) * f.W / N, q); bit(20, q.x - q.nx * 1.05, eave - .1, q.z - q.nz * 1.05, Math.atan2(q.nz, q.nx), 1.7, 1.25, Math.min(1.95, rise * .74), hash(seed, 97)); } }
    // chimney stacks with clay pots, on the walls shared with next door
    if (m <= 3 && p.style.meta.chimneys !== false && h > 7.5 && h < 25 && (cut || p.area < 640) && p.era !== 'postwar' && p.era !== 'modern') { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let j = 0; j < n; j++) { const a = P[j * 2] * ax + P[j * 2 + 1] * az, b = -P[j * 2] * az + P[j * 2 + 1] * ax; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } B.H = 1e3; B.use = 9; const bm = (b0 + b1) / 2, bq = (b1 - b0) * .2;
      for (const sd of cut ? [cut.k & 1 ? 0 : 1] : [0, 1]) for (const f of [-1, 1]) { if (hash(seed, 12 + f + sd * 3) > .68) continue; const a = sd ? a1 - .32 : a0 + .32, b = bm + f * bq, x = a * ax - b * az, z = a * az + b * ax; if (!inside(P, n, x + (sd ? -.2 : .2) * ax, z + (sd ? -.2 : .2) * az)) continue; const y0 = (hf ? hf(x, z) : y) - .3, t = h + (mans ? .9 : 1.3) + hash(seed, 9) * .7, w = .27, d = .5 + .22 * (2 + Math.floor(hash(seed, 13 + f) * 3)), pots = Math.round(d / .22); rgb(m > 1 ? back : wc); box(o, x, z, y0, t, w, d, ax, az, m === 1 ? 1 : 0); rgb(0x9b9484); box(o, x, z, t, t + .08, w + .04, d + .04, ax, az, 6); for (let k = 0; k < pots; k++) { const s = (k - (pots - 1) / 2) * .4, r = hash(seed, 90 + k + f * 9); if (r < .12) continue; relief.pot(x - s * az, z + s * ax, t + .06, .42 + .38 * r, r < .7 ? 0x86503a : r < .85 ? 0x9a8762 : 0x4b4039); } bit(11, x, t + .08, z, Math.atan2(ax, -az), pots * .4, .24, .62, hash(seed, 95 + f)); if (hash(seed, 140 + f + sd * 3) < .34) relief.aerial(x + (sd ? -.3 : .3) * ax, z + (sd ? -.3 : .3) * az, t - .5, 1.9 + 1.1 * hash(seed, 143 + f), 6.28 * hash(seed, 146)); } }
    else if (m <= 3 && p.style.meta.chimneys !== false && h > 9 && h < 32 && !p.y0 && p.era !== 'postwar' && p.era !== 'modern') { B.H = 1e3; B.use = 9; const e = {}; // a big old block has a stack over every party wall, a little way back from the street
      F.forEach((f, q) => { const N = Math.min(9, Math.floor(f.W / (10 + 5 * hash(seed, 150 + q)))); for (let i = 0; i < N; i++) { const k = 160 + q * 16 + i, u = hash(seed, k); if (u > .8) continue; f.at((i + .5 + (hash(seed, k + 500) - .5) * .3) * f.W / N, e); const s = 2.1 + 1.6 * hash(seed, 151 + q), d = .5 + .2 * (2 + Math.floor(u * 5)), x = e.x - e.nx * s, z = e.z - e.nz * s; if (!inside(P, n, x - e.nx * d, z - e.nz * d) || holes.some(o => inside(o, o.length / 2, x, z))) continue;
        const y0 = (hf ? hf(x, z) : y) - .3, t = h + 1.1 + .9 * hash(seed, 152 + q), pots = Math.round(d / .24); rgb(m > 1 ? back : wc); box(o, x, z, y0, t, .3, d, e.tx, e.tz, m === 1 ? 1 : 0); rgb(0x9b9484); box(o, x, z, t, t + .08, .34, d + .04, e.tx, e.tz, 6); for (let k = 0; k < pots; k++) { const v = (k - (pots - 1) / 2) * .42, r = hash(seed, 300 + k + i * 9 + q * 70); if (r < .15) continue; relief.pot(x - v * e.tz, z + v * e.tx, t + .06, .4 + .4 * r, r < .7 ? 0x7d5140 : r < .85 ? 0x9a8762 : 0x4b4039); } bit(11, x, t + .08, z, Math.atan2(e.tx, -e.tz), pots * .4, .24, .62, u); if (u < .2) relief.aerial(x + .34 * e.tx, z + .34 * e.tz, t - .5, 2 + u * 5, 6.28 * hash(seed, 146)); } }); }
    return [eave, wc];
  }
  // ---------- things that stand on roofs. Drawn only from the air: horizon.js turns them into instanced boxes (kinds 9 to 20 of its roof material)
  const bits = [], bit = (k, x, y, z, a, l, w, h, sd) => { bits.push(k, x, y, z, a, l, w, h, sd); };
  /** How a flat roof lies: its middle, its long direction and half sizes. The shader draws sheets, stains and gutters along them. */
  const lie = (P, n, A) => { const b = obb(P, n); return { ...b, full: A > .8 * (b.A || 1) ? 1 : 0, uv: (x, z) => [(x - b.x) * b.c + (z - b.z) * b.s, -(x - b.x) * b.s + (z - b.z) * b.c] }; };
  function furnish(P, n, holes, L, y, top, p) {
    const { seed, m, area } = p, R = k => hash(seed, 200 + k), long = L.w >= L.d, c = long ? L.c : -L.s, s = long ? L.s : L.c, w = long ? L.w : L.d, d = long ? L.d : L.w, a = Math.atan2(s, c), put = [], old = m < 4 && p.era !== 'modern' && p.era !== 'postwar', edge = 1;
    for (let j = 0; area > 60 && j < n; j++) { const q = (j + 1) % n, dx = P[q * 2] - P[j * 2], dz = P[q * 2 + 1] - P[j * 2 + 1], l = Math.hypot(dx, dz); if (l > 2.4) bit(19, P[j * 2] + dx / 2 - dz / l * .16, y, P[j * 2 + 1] + dz / 2 + dx / l * .16, Math.atan2(dz, dx), l, .32, top - y + .04, (m + .2 + .6 * R(0)) / 6); }
    if (area < 48) return; const at = (u, v) => [L.x + u * c - v * s, L.z + u * s + v * c];
    const fit = (u, v, l, b) => { for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) { const [x, z] = at(u + i * (l / 2 + edge), v + k * (b / 2 + edge)); if (!inside(P, n, x, z) || holes.some(h => inside(h, h.length / 2, x, z))) return false; } return !put.some(q => Math.abs(q[0] - u) < (q[2] + l) / 2 + .5 && Math.abs(q[1] - v) < (q[3] + b) / 2 + .5); };
    const set = (k, u, v, l, b, h, r, base = y) => { if (l < .5 || b < .4 || !fit(u, v, l, b)) return false; const [x, z] = at(u, v); bit(k, x, base, z, a, l, b, h, hash(seed, 300 + r)); put.push([u, v, l, b]); return true; };
    // the big pieces first: a set-back top storey, a screen of louvres round the machines, planting, panels
    if (top > 13 && area > 380 && R(1) < (old ? .34 : .5)) { const l = w * (.5 + .2 * R(2)), b = d * (.42 + .16 * R(3)), u = (R(4) - .5) * w * .16, v = (R(5) - .5) * d * .1; if (set(15, u, v, l, b, 3.1, 1)) { const N = Math.min(5, Math.floor(l / 5)); for (let i = 0; i < N; i++) { const [x, z] = at(u + (i - (N - 1) / 2) * l / N * .8, v + (R(20 + i) - .5) * b * .4); bit(R(26 + i) < .7 ? 10 : 9, x, y + 3.1, z, a, 1.4 + 1.8 * R(32 + i), 1.1 + .9 * R(38 + i), .9 + .9 * R(44 + i), R(50 + i)); } } }
    else if (area > 420 && R(6) < (old ? .4 : .75)) set(9, (R(7) - .5) * w * .4, (R(8) - .5) * d * .2, Math.min(24, w * (.24 + .2 * R(9))), Math.min(13, d * (.34 + .2 * R(10))), 2.2 + R(11), 2);
    if (area > 330 && R(12) < .2) set(17, (R(13) - .5) * w * .5, (R(14) - .5) * d * .3, Math.min(26, w * .4), Math.min(12, d * .4), .4, 3); if (!old && area > 260 && R(15) < .24) for (const e of [-1, 1]) set(18, e * w * .25, 0, w * .4, d * .62, .16, 4 + e);
    if (area > 55 && area < 900 && R(16) < .2) set(16, (R(17) - .5) * w * .3, (R(18) - .5) * d * .3, Math.min(11, w * .5), Math.min(6, d * .5), .14, 6);
    // then the way out, tanks, rooflights and rows of machines
    for (let i = 0; i < Math.min(4, area > 130 ? 1 + area / 900 : R(19) < .3 ? 1 : 0); i++) for (let t = 0; t < 3; t++) if (set(13, (R(60 + i * 3 + t) - .5) * w * .8, (R(72 + i * 3 + t) - .5) * d * .7, 2.4 + 1.8 * R(84 + i), 1.9 + .8 * R(88 + i), 2.2 + .5 * R(92 + i), 10 + i)) break;
    if (old && top > 11 && area > 110 && R(96) < .26) set(14, (R(97) - .5) * w * .7, (R(98) - .5) * d * .6, 1.8 + 1.4 * R(99), 1.4 + .8 * R(100), 1.3 + .5 * R(101), 15);
    if (R(102) < (area < 260 ? .5 : .4)) { const k = area < 120 ? 1 : 1 + Math.floor(R(103) * Math.min(7, w / 4)), big = k < 3 && R(104) < .5, l = big ? 2.6 : 1.5, v = (R(105) - .5) * d * .5; for (let i = 0; i < k; i++) set(12, (i - (k - 1) / 2) * (l + 1.4), v, l, big ? 1.6 : 1.1, big ? .85 : .42, 16 + i); }
    if (area > 150) { const k = Math.min(16, Math.floor(area / (old ? 170 : 95))), v0 = (R(106) - .5) * d * .55, v1 = -v0 * .8; for (let i = 0; i < k; i++) { const r = R(110 + i), u = ((i + .5) / k - .5) * w * .82, duct = r > .84; set(10, u + (R(128 + i) - .5) * 1.5, (i % 3 ? v0 : v1) + (R(146 + i) - .5), duct ? 5 + 5 * R(164 + i) : 1 + 1.9 * r, duct ? .6 : .9 + .9 * R(182 + i), duct ? .6 : .8 + 1.1 * R(196 + i), 30 + i); } }
  }
  const swall2 = (o, x1, z1, x2, z2, top) => { const L = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / L, uz = (z2 - z1) / L, hi = Math.min(5.8, top - .5); let at = 0; const seg = (a, b, lo) => { if (b - a > .05) wall(o, x1 + ux * a, z1 + uz * a, x1 + ux * b, z1 + uz * b, lo, top, top); }; for (const [a, b] of openingsIn(x1, z1, x2, z2)) { seg(at, a, 0); seg(Math.max(at, a), b, hi < 3 ? 0 : hi); at = Math.max(at, b); } seg(at, L, 0); };
  /** Part of a long front, from a to b metres. */
  function part(f, a, b, p, first, last) { const Q = [], p0 = f.at(a + 1e-4); Q.push(p0.x, p0.z); for (let i = 1; i < f.S.length - 1; i++) if (f.S[i] > a + .05 && f.S[i] < b - .05) Q.push(f.pts[i * 2], f.pts[i * 2 + 1]); const p1 = f.at(b - 1e-4); Q.push(p1.x, p1.z); const g = new Front(p, new Float32Array(Q), f.H, { y0: f.y0, e: f.e, pave: f.pave, street: f.street, rank: f.rank, main: f.main, joinL: first ? f.joinL : 0, joinR: last ? f.joinR : 0 }); if (f.gaps) g.gaps = f.gaps.map(([u, v]) => [u - a, v - a]).filter(([u, v]) => v > 0 && u < g.W); return g; }
  /** Writes one front: its record for the shader, its wall, and a note for the mouldings. */
  function front(o, f) {
    let q; try { q = finish(f.plot.style.layout(f, KIT), f); if (!(q.floors.length && q.floors.every(v => v.h > 0))) throw new Error('a floor has no height'); } catch (e) { f.plot = { ...f.plot, style: PLAIN }; q = finish(PLAIN.layout(f, KIT), f); if (!oops.has(e.message)) { oops.add(e.message); console.error('facade style: layout failed: ' + e.message); } } // one bad style must not stop the town
    const L = q, R = records.add(L, f), C = { W: f.W, H: f.H, y0: f.y0, mat: 40, use: 0, lm: 0, gf: 1, sign: R >> 16, seed: R & 65535, r: L.color >> 16, g: L.color >> 8 & 255, b: L.color & 255 }, { pts, S } = f;
    const quad = (x0, z0, x1, z1, u0, u1, lo, nx, nz) => { const hi = f.H, a = o.v(x0, lo, z0, nx, 0, nz, u0, lo, C), b = o.v(x1, lo, z1, nx, 0, nz, u1, lo, C), c = o.v(x0, hi, z0, nx, 0, nz, u0, hi, C), d = o.v(x1, hi, z1, nx, 0, nz, u1, hi, C); o.triangle(a, b, c); o.triangle(b, d, c); };
    for (let i = 1; i < S.length; i++) { const x0 = pts[i * 2 - 2], z0 = pts[i * 2 - 1], x1 = pts[i * 2], z1 = pts[i * 2 + 1], l = S[i] - S[i - 1]; if (l < .01) continue; const tx = (x1 - x0) / l, tz = (z1 - z0) / l, top = Math.min(5.8, f.H - .5), put = (a, b, lo) => { if (b - a > .02) quad(x0 + tx * (a - S[i - 1]), z0 + tz * (a - S[i - 1]), x0 + tx * (b - S[i - 1]), z0 + tz * (b - S[i - 1]), a, b, lo, -tz, tx); }; if (!f.gaps) { put(S[i - 1], S[i], f.y0); continue; } let at = S[i - 1]; for (const [a, b] of f.gaps.sort((p, q) => p[0] - q[0])) { if (b < S[i - 1] || a > S[i]) continue; const A = Math.max(a, S[i - 1]), Z = Math.min(b, S[i]); put(at, A, 0); put(Math.max(at, A), Z, top < 3 ? 0 : top); at = Math.max(at, Z); } put(at, S[i], 0); }
    if (f.W > .5) relief.add(f);
    // Relief lays out each front again when its cell comes into view.
    return L.bare ?? L.color;
  }
  let k = 0, end;
  const one = i => {
    if (twice.has(i)) { undo = null; return; } const r0 = rings[i], r1 = rings[i + 1], P = ring.of(r0), n = P.length / 2; let cx = 0, cz = 0; for (let j = 0; j < n; j++) { cx += P[j * 2]; cz += P[j * 2 + 1]; } cx /= n; cz /= n;
    const key = Math.floor(cx / TILE) + ',' + Math.floor(cz / TILE); if (!tiles.has(key)) tiles.set(key, { o: new Buf(faces) }); const { o } = tiles.get(key); undo = skip?.has(i) ? [o, o.n, o.count] : null; // stood in for by a model: keep its walls, not its looks
    let A = 0; for (let j = 0; j < n; j++) { const q = (j + 1) % n; A += P[j * 2] * P[q * 2 + 1] - P[q * 2] * P[j * 2 + 1]; } A = Math.abs(A) / 2;
    if (!skip?.has(i) && G.mat[i] < 6 && (G.mh[i] < 1 || !G.lm[i] && G.h[i] - G.mh[i] > 5) && G.h[i] > 3 && !(G.lm[i] && [[10.6, 26.6], [2908, -233]].some(q => Math.hypot(q[0] - cx, q[1] - cz) < 22)) && ![3, 4, 8].includes(G.roof[i]) && A > 12) return fresh(i, o, P, n, cx, cz, A, r0, r1);
    const h = G.h[i], mh = G.mh[i], m = G.mat[i], seed = G.seed[i], shape = G.roof[i], lm = G.lm[i], holes = []; let rh = Math.min(G.rh[i], h - mh); for (let j = r0 + 1; j < r1; j++) holes.push(ring.of(j));
    const base = G.col[i] >= 0 ? G.col[i] : PAL[m][Math.floor(hash(seed, 1) * PAL[m].length)], eave = shape ? h - rh : h, style = m <= 3 && !lm, para = shape === 0 && style && h - mh > 6 && mh < 1 ? .85 : 0, rcol = G.rcol[i];
    const plain = lm && [[10.6, 26.6], [2908, -233]].some(q => Math.hypot(q[0] - cx, q[1] - cz) < 22); rgb(base); const pale = m < 2 && B.r * .3 + B.g * .59 + B.b * .11 > 168; Object.assign(B, { H: eave, y0: mh, mat: pale ? 2 : m, use: plain ? 9 : G.use[i], lm: lm ? 1 : 0, gf: mh < 1 ? 1 : 0, seed, sign: G.use[i] >= 2 && signIx.has(streets.names[G.name[i] - 1]) ? signIx.get(streets.names[G.name[i] - 1]) : Math.floor(hash(seed, 6) * SIGN.shops) });
    const solid = mh < 2.4 && h > .9;
    const each = f => { for (let j = 0; j < n; j++) { const q = (j + 1) % n; f(P[j * 2], P[j * 2 + 1], P[q * 2], P[q * 2 + 1], j); } };
    const setRoof = slate => { B.mat = slate; const c = rcol >= 0 ? rcol : slate === 21 ? [0x4d5358, 0x565b60, 0x474c52][seed % 3] : slate === 22 ? 0x7d8886 : slate === 23 ? 0x8c5038 : [0x77756f, 0x6b6963, 0x85827a, 0x5d5d5b][seed % 4]; rgb(c); B.W = 0; };
    thru.clear(); if (solid) each((x1, z1, x2, z2) => { for (const i of roads.g.near((x1 + x2) / 2, (z1 + z2) / 2, Math.hypot(x2 - x1, z2 - z1) / 2 + 1)) if (across(x1, z1, x2, z2, i) >= 0) thru.add(roads.segs[i][0]); });
    // height along a ridge-shaped roof
    let hf = null, strips = null;
    if ([1, 5, 6, 7].includes(shape) && !holes.length) {
      const bb = obb(P, n), long = bb.w >= bb.d; let ax = long ? bb.c : -bb.s, az = long ? bb.s : bb.c, half = (long ? bb.d : bb.w) / 2; // ridge direction
      if (G.rdir[i] >= 0) { const a = G.rdir[i] * Math.PI / 180, fx = Math.sin(a), fz = -Math.cos(a); ax = -fz; az = fx; let mn = 1e9, mx = -1e9; each((x, z) => { const d = (x - bb.x) * -az + (z - bb.z) * ax; mn = Math.min(mn, d); mx = Math.max(mx, d); }); half = (mx - mn) / 2; }
      const off = (x, z) => ((x - bb.x) * -az + (z - bb.z) * ax) / (half || 1);
      const prof = shape === 1 ? t => 1 - Math.abs(t) : shape === 5 ? t => (1 - t) / 2 : shape === 6 ? t => Math.sqrt(Math.max(0, 1 - t * t)) : t => { t = Math.abs(t); return t > .72 ? (1 - t) / .28 * .8 : .8 + (.72 - t) / .72 * .2; };
      strips = shape === 1 ? [0] : shape === 5 ? [] : shape === 6 ? [-.92, -.7, -.38, 0, .38, .7, .92] : [-.72, 0, .72]; hf = (x, z) => eave + rh * clamp(prof(clamp(off(x, z), -1, 1)), 0, 1);
      each((x1, z1, x2, z2) => { const a = off(x1, z1), b = off(x2, z2), cut = strips.map(s => (s - a) / (b - a)).filter(t => t > .001 && t < .999).sort((p, q) => p - q); let px = x1, pz = z1; const L = Math.hypot(x2 - x1, z2 - z1); swall(o, x1, z1, x2, z2, mh, eave, solid);
        for (const t of [...cut, 1]) { const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, ya = hf(px, pz), yb = hf(x, z); if (ya > eave + .02 || yb > eave + .02) { const keep = B.use, km = B.mat, kh = B.H, wd = Math.hypot(x - px, z - pz); if (lm && !plain && m === 6 && mh < 1 && Math.max(ya, yb) > 6 && wd > 3.6 && B.lm) { // the end of a church: lancets that rise with the gable, a buttress between each two
            const N = Math.max(1, Math.round(wd / 4.2)), tx = (x - px) / wd, tz = (z - pz) / wd, at = t => ya + (yb - ya) * t; for (let k = 0; k < N; k++) { const s = k / N, e = (k + 1) / N, h0 = at(s), h1 = at(e), sx = px + (x - px) * s, sz = pz + (z - pz) * s; B.H = Math.min(h0, h1) + .6; wall(o, sx, sz, px + (x - px) * e, pz + (z - pz) * e, eave, h0, h1); if (k && h0 > 5) { B.H = 1e3; B.use = 9; box(o, sx, sz, mh, h0 - 2, .32, .5, tx, tz, 6); B.use = keep; } } B.H = kh; px = x; pz = z; continue; } B.use = 9; if (shape === 7 && style) { B.mat = m; } wall(o, px, pz, x, z, eave, ya, yb); B.use = keep; B.mat = km; B.H = kh; } px = x; pz = z; } });
      if (thru.size) tunnels(o, eave, P, n, holes); setRoof(rcol >= 0 && lm ? 22 : m === 1 && hash(seed, 4) > .7 ? 23 : 21); const lim = [-1.0001, ...strips, 1.0001]; const pts = []; for (let j = 0; j < n; j++) pts.push([P[j * 2], P[j * 2 + 1]]);
      for (let s = 0; s < lim.length - 1; s++) { let q = clip(pts, p => off(p[0], p[1]) - lim[s]); q = clip(q, p => lim[s + 1] - off(p[0], p[1])); if (q.length > 2) face(o, q.map(p => [p[0], hf(p[0], p[1]), p[1]])); }
    } else {
      const top = eave;
      each((x1, z1, x2, z2) => swall(o, x1, z1, x2, z2, mh, top, solid && !skip?.open?.has(i)));
      for (const q of holes) for (let j = 0; j < q.length / 2; j++) { const e = (j + 1) % (q.length / 2); swall(o, q[j * 2], q[j * 2 + 1], q[e * 2], q[e * 2 + 1], mh, top, solid && !skip?.has(i)); }
      if (thru.size && !skip?.open?.has(i)) tunnels(o, eave, P, n, holes); if ((m === 2 || m === 3) && style && h < 42 && h > 7 && mh < 1) cornice(o, P, n, top - (para ? .95 : .3), .32);
      if ([3, 4, 8].includes(shape)) { // domes, spires and cones follow the footprint
        setRoof(rcol >= 0 ? 22 : shape === 3 ? (lm ? 22 : 21) : 22); if (rcol < 0 && lm) rgb(G.col[i] >= 0 ? G.col[i] : 0x7d8886);
        const st = shape === 3 ? [[1, 0], [0, 1]] : shape === 4 ? Array.from({ length: 9 }, (_, q) => [Math.cos(q / 8 * 1.5708), Math.sin(q / 8 * 1.5708)]) : [[1, 0], [1.12, .16], [1.1, .3], [.86, .48], [.5, .64], [.2, .8], [.06, .92], [0, 1]];
        for (let q = 0; q < st.length - 1; q++) each((x1, z1, x2, z2) => { const f = (x, z, [a, b]) => [cx + (x - cx) * a, eave + rh * b, cz + (z - cz) * a], p = [f(x1, z1, st[q]), f(x2, z2, st[q]), f(x2, z2, st[q + 1]), f(x1, z1, st[q + 1])]; slope(o, st[q + 1][0] < .001 ? p.slice(0, 3) : p); });
      } else if (shape === 2) { const bb = obb(P, n), full = Math.min(bb.d, bb.w) * .42; let d = full, Q = inset(P, n, d); for (let q = 0; q < 5 && !fits(P, Q, n, d); q++) Q = inset(P, n, d *= .5); const h = eave + rh * Math.min(1, d / full * 1.6); setRoof(21); if (d < full) face(o, Array.from({ length: n }, (_, j) => [Q[j * 2], h, Q[j * 2 + 1]])); for (let j = 0; j < n; j++) { const q = (j + 1) % n; slope(o, [[P[j * 2], eave, P[j * 2 + 1]], [P[q * 2], eave, P[q * 2 + 1]], [Q[q * 2], h, Q[q * 2 + 1]], [Q[j * 2], h, Q[j * 2 + 1]]]); } }
      else { // flat, sunk behind a parapet
        setRoof(rcol >= 0 ? 22 : 20); const y = top - para, c = []; for (let j = 0; j < n; j++) c.push(new THREE.Vector2(P[j * 2], P[j * 2 + 1])); const hs = holes.map(q => { const a = []; for (let j = 0; j < q.length / 2; j++) a.push(new THREE.Vector2(q[j * 2], q[j * 2 + 1])); return a; });
        const all = [...c, ...hs.flat()], id = all.map(v => o.v(v.x, y, v.y, 0, 1, 0, v.x, v.y, B)); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, hs)) { const p = all[a], q = all[b], e = all[d]; if ((q.y - p.y) * (e.x - p.x) - (q.x - p.x) * (e.y - p.y) >= 0) o.triangle(id[a], id[b], id[d]); else o.triangle(id[a], id[d], id[b]); }
        if (style && A > 380 && mh < 1) { const bb = obb(P, n); for (let q = 0; q < Math.min(5, A / 300); q++) { const a = (hash(seed, q + 20) - .5) * bb.w * .6, b = (hash(seed, q + 30) - .5) * bb.d * .6, x = bb.x + a * bb.c - b * bb.s, z = bb.z + a * bb.s + b * bb.c; if (inside(P, n, x, z)) { rgb(0x9a9c9b); B.use = 9; B.H = 1e3; box(o, x, z, y, y + 1.2 + hash(seed, q) * 1.8, .8 + hash(seed, q + 5) * 1.6, .7 + hash(seed, q + 6) * 1.2, bb.c, bb.s, 7); } } }
      }
    }
    // chimney stacks with clay pots on the party walls
    if (m <= 2 && style && mh < 1 && h > 7.5 && h < 23 && A > 34 && A < 520) {
      const bb = obb(P, n), long = bb.w >= bb.d, e = (long ? bb.w : bb.d) / 2 - .35, q = (long ? bb.d : bb.w) * .18; B.H = 1e3; B.use = 9; B.lm = 0;
      for (const sd of A > 90 ? [-1, 1] : [hash(seed, 8) > .5 ? 1 : -1]) for (const f of [-1, 1]) { if (hash(seed, 12 + f + sd * 3) > .7) continue; const a = long ? sd * e : f * q, b = long ? f * q : sd * e, x = bb.x + a * bb.c - b * bb.s, z = bb.z + a * bb.s + b * bb.c; if (!inside(P, n, x - (x - bb.x) * .06, z - (z - bb.z) * .06)) continue; const y = (hf ? hf(x, z) : h - para) - .4, t = h + 1.1 + hash(seed, 9) * .6, w = long ? .28 : .75, d = long ? .75 : .28; rgb(m === 2 ? 0xb39a6c : base); box(o, x, z, y, t, w, d, bb.c, bb.s, m === 1 ? 1 : 0); rgb(0xa8a294); box(o, x, z, t, t + .12, w + .06, d + .06, bb.c, bb.s, 6); rgb(0xb5653f); for (let p = -1; p <= 1; p++) box(o, x + (long ? -p * .45 * bb.s : p * .45 * bb.c), z + (long ? p * .45 * bb.c : p * .45 * bb.s), t + .1, t + .62, .11, .11, bb.c, bb.s, 8); }
    }
  };
  function cornice(o, P, n, y, d) { const Q = inset(P, n, -d), km = B.mat, ku = B.use; B.use = 9; for (let j = 0; j < n; j++) { const q = (j + 1) % n, a = [P[j * 2], P[j * 2 + 1]], b = [P[q * 2], P[q * 2 + 1]], c = [Q[j * 2], Q[j * 2 + 1]], e = [Q[q * 2], Q[q * 2 + 1]]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.2) continue; B.mat = 6; wall(o, ...c, ...e, y, y + .3, y + .3); face(o, [[a[0], y + .3, a[1]], [b[0], y + .3, b[1]], [e[0], y + .3, e[1]], [c[0], y + .3, c[1]]]); const s = o.v(a[0], y - .18, a[1], 0, -1, 0, 0, 0, B), t = o.v(b[0], y - .18, b[1], 0, -1, 0, 1, 0, B), u = o.v(c[0], y, c[1], 0, -1, 0, 0, 1, B), w = o.v(e[0], y, e[1], 0, -1, 0, 1, 1, B); o.triangle(s, u, t); o.triangle(t, u, w); } B.mat = km; B.use = ku; }
  function slope(o, p) { // steep faces: normal from geometry, outward for our ring order
    const [a, b, c] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) return; const s = ny < 0 ? -1 / l : 1 / l; nx *= s; ny *= s; nz *= s; const L = Math.hypot(ux, uz), sl = Math.hypot(vx, vy, vz), id = p.map((q, i) => o.v(q[0], q[1], q[2], nx, ny, nz, i === 1 || (i === 2 && p.length === 4) ? L : 0, i > 1 ? sl : 0, B));
    if (s > 0) { o.triangle(id[0], id[1], id[2]); if (p[3]) o.triangle(id[0], id[2], id[3]); } else { o.triangle(id[0], id[2], id[1]); if (p[3]) o.triangle(id[0], id[3], id[2]); }
  }
  const flush = function* () { let tris = 0; for (const [key, { o }] of tiles) { yield;
    const g = new THREE.BufferGeometry(), c = o.n, at = (nm, a, s, norm) => g.setAttribute(nm, new THREE.BufferAttribute(a.slice(0, c * s), s, norm)); at('position', o.p, 3); at('normal', o.nr, 4, true); at('aFace', o.face, 1); g.setIndex(new THREE.BufferAttribute(o.ix.subarray(0, o.count), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); tris += o.count / 3;
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = key; group.add(mesh); tiles.delete(key); // its long working lists go before the next is copied out
  } tiles.clear(); faces.finish(); yield; const roofs = yield* sortBits(bits); bits.length = 0; const d = records.data(), t = new THREE.DataTexture(d.a, 2048, d.h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; frontTex.value = drop(t); relief.records = records.n; records.a = null; roads = survey.b = survey.r = null; return { tris, roofs }; };
  // The early geometry upload uses a flat material. Send the wall textures
  // separately so the CPU copies can go before the landmarks are built.
  const dispose = () => { frontTex.value?.dispose(); faces.uniform.value?.dispose(); signs.tex.dispose(); mat.dispose(); };
  function uploadTextures(renderer) {
    renderer.initTexture(signs.tex);
    renderer.initTexture(faces.uniform.value);
    renderer.initTexture(frontTex.value);
  }
  return { group, mat, walls, uploadTextures, dispose, get surface() { return T.wall; }, count: N, twice: [twice.size, survey.lifted], relief, styled, get plots() { return plots; }, update(x, z, high, ms) { return relief.update(x, z, high, ms); }, step(ms) { const t = performance.now(); while (k < N && performance.now() - t < ms) { one(k++); if (undo) { undo[0].n = undo[1]; undo[0].count = undo[2]; undo = null; } } tick?.(k / N); if (k < N) return false; end ??= flush(); let r; do r = end.next(); while (!r.done && performance.now() - t < ms); if (r.done) Object.assign(this, r.value); return r.done; } };
}
/** Roof things by tile of 512 m, biggest first, so that far tiles can draw only the start of their list. */
function* sortBits(b) { const T = new Map(), S = 512; for (let i = 0; i < b.length; i += 9) { if (i % 90000 === 0) yield; const k = Math.floor(b[i + 1] / S) + ',' + Math.floor(b[i + 3] / S); if (!T.has(k)) T.set(k, []); T.get(k).push(i); }
  const out = []; for (const [k, L] of T) { yield; const [x, z] = k.split(',').map(v => (+v + .5) * S), size = i => b[i + 5] * Math.max(b[i + 6], b[i + 7]) * (b[i] === 11 ? .4 : 1); L.sort((p, q) => size(q) - size(p)); const a = new Float32Array(L.length * 4), c = new Uint16Array(L.length * 4); L.forEach((i, j) => { a[j * 4] = b[i + 1] - x; a[j * 4 + 1] = b[i + 2]; a[j * 4 + 2] = b[i + 3] - z; a[j * 4 + 3] = b[i + 4]; c[j * 4] = b[i + 5] * 10; c[j * 4 + 1] = Math.round(b[i + 6] * 10); c[j * 4 + 2] = Math.round(b[i + 7] * 10); c[j * 4 + 3] = b[i] * 1000 + Math.floor(Math.min(.998, b[i + 8]) * 1000); }); out.push({ a, b: c, x, z, size: S }); } return out; }
const convex = p => { let s = 0; for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4], k = (b[0] - a[0]) * (c[2] - b[2]) - (b[2] - a[2]) * (c[0] - b[0]); if (k > 1e-6) { if (s < 0) return false; s = 1; } else if (k < -1e-6) { if (s > 0) return false; s = -1; } } return true; };
function clip(p, f) { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], x = f(a), y = f(b); if (x >= 0) o.push(a); if ((x >= 0) !== (y >= 0)) { const t = x / (x - y); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; }
export function inside(P, n, x, z) { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const zi = P[i * 2 + 1], zj = P[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (P[j * 2] - P[i * 2]) * (z - zi) / (zj - zi) + P[i * 2]) c = !c; } return c; }
export function obb(P, n) { // box along the longest edge's direction, area-minimising over edges
  let best = null; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = P[j * 2] - P[i * 2], dz = P[j * 2 + 1] - P[i * 2 + 1], L = Math.hypot(dx, dz); if (L < .5) continue; const c = dx / L, s = dz / L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < n; k++) { const a = P[k * 2] * c + P[k * 2 + 1] * s, b = -P[k * 2] * s + P[k * 2 + 1] * c; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } const A = (a1 - a0) * (b1 - b0); if (!best || A < best.A) { const a = (a0 + a1) / 2, b = (b0 + b1) / 2; best = { A, c, s, w: a1 - a0, d: b1 - b0, x: a * c - b * s, z: a * s + b * c }; } }
  return best || { A: 0, c: 1, s: 0, w: 1, d: 1, x: P[0], z: P[1] };
}
// an inset ring is sound when no edge has turned round and it has not strayed over its own walls
function fits(P, Q, n, d) { for (let j = 0; j < n; j++) { const q = (j + 1) % n, ax = P[q * 2] - P[j * 2], az = P[q * 2 + 1] - P[j * 2 + 1], bx = Q[q * 2] - Q[j * 2], bz = Q[q * 2 + 1] - Q[j * 2 + 1]; if (ax * bx + az * bz < -.01) return false; for (let k = 0; k < n; k++) { const e = (k + 1) % n, x = P[k * 2], z = P[k * 2 + 1], dx = P[e * 2] - x, dz = P[e * 2 + 1] - z, t = clamp(((Q[j * 2] - x) * dx + (Q[j * 2 + 1] - z) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x + dx * t - Q[j * 2], z + dz * t - Q[j * 2 + 1]) < d * .7) return false; } } return true; }
function inset(P, n, d) { const Q = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; let x1 = P[i * 2] - P[a * 2], z1 = P[i * 2 + 1] - P[a * 2 + 1], x2 = P[b * 2] - P[i * 2], z2 = P[b * 2 + 1] - P[i * 2 + 1]; const l1 = Math.hypot(x1, z1) || 1, l2 = Math.hypot(x2, z2) || 1; x1 /= l1; z1 /= l1; x2 /= l2; z2 /= l2; let nx = -(z1 + z2), nz = x1 + x2; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const c = Math.max(.4, nx * -z1 + nz * x1); Q[i * 2] = P[i * 2] + nx * d / c; Q[i * 2 + 1] = P[i * 2 + 1] + nz * d / c; } return Q; }

