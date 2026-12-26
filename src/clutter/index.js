// The small untidy things of the street: thirty odd kinds, each in several versions, all drawn together. docs/STREETS.md, "Clutter".
// Every version of every kind lives in one of three batches (near by, far off, lettering), so the whole lot costs four draws however many kinds there are.
import * as THREE from 'three';
import { hash } from '../data.js';
import { compile, FINISH } from '../kit.js';
import { lettering } from '../lean.js';
import { Grid } from '../streets.js';
import { VIEW } from '../still.js';
import { aged, wear } from './age.js';
import * as bikes from './bikes.js'; import * as waste from './waste.js'; import * as shop from './shop.js'; import * as works from './works.js'; import * as wall from './wall.js';
/** id -> { id, n: versions, place: as meta.place, build(k, far, version) }. Not in the album: nobody hangs a picture of a bin bag. */
export const KINDS = Object.fromEntries([bikes, waste, shop, works, wall].flatMap(m => Object.values(m)).filter(q => q?.id && q.place).map(q => [q.id, q]));
const NEAR = 150, FAR = 480, INK = 190, SIZE = 2048;
const TINT = [.5, 0, 0, FINISH.paint[3]];

/** One shape out of all the parts, in the layout that uber() reads. Tinted parts get alpha 0: they take the colour of the copy. */
function pack(c) {
  const L = c.list.filter(p => FINISH[p.slot] || p.slot === 'tint'); let n = 0; for (const p of L) n += p.geo.attributes.position.count; const P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint16Array(n * 4), A = new Uint8Array(n * 4); let o = 0;
  for (const p of L) { const g = p.geo, m = g.attributes.position.count, f = p.slot === 'tint' ? TINT : FINISH[p.slot], q = g.attributes.normal, k = g.attributes.color; P.set(g.attributes.position.array.subarray(0, m * 3), o * 3); for (let i = 0; i < m; i++) { const j = (o + i) * 4; N[j] = q.getX(i) * 127; N[j + 1] = q.getY(i) * 127; N[j + 2] = q.getZ(i) * 127; C[j] = Math.min(1, k.getX(i)) * 65535; C[j + 1] = Math.min(1, k.getY(i)) * 65535; C[j + 2] = Math.min(1, k.getZ(i)) * 65535; C[j + 3] = p.slot === 'tint' ? 0 : 65535; A[j] = f[0] * 255; A[j + 1] = f[1] * 255; A[j + 2] = (f[2] || 0) * 255; A[j + 3] = Math.round((f[3] || 0) * 255); } o += m; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(A, 4, true)); return g;
}
/** All the lettering on one sheet: pictures drawn by kit.decal are copied in side by side. */
class Sheet {
  constructor() { const c = this.c = document.createElement('canvas'); c.width = c.height = SIZE; this.g = c.getContext('2d'); this.at = new Map(); this.x = this.y = this.h = 0; }
  put(m) { const im = m.map.image; if (this.at.has(im)) return this.at.get(im); const w = im.width, h = im.height; if (this.x + w + 8 > SIZE) { this.x = 0; this.y += this.h + 8; this.h = 0; } if (this.y + h + 8 > SIZE) throw new Error('clutter: the sheet of lettering is full'); const r = [this.x + 4, this.y + 4, w, h]; this.g.drawImage(im, r[0], r[1]); if (!m.transparent) { this.g.drawImage(im, 0, 0, 1, h, r[0] - 4, r[1], 4, h); this.g.drawImage(im, w - 1, 0, 1, h, r[0] + w, r[1], 4, h); this.g.drawImage(im, 0, 0, w, 1, r[0], r[1] - 4, w, 4); this.g.drawImage(im, 0, h - 1, w, 1, r[0], r[1] + h, w, 4); } this.x += w + 8; this.h = Math.max(this.h, h); this.at.set(im, r); return r; }
  geo(L) { const out = { p: [], n: [], u: [] }; for (const e of L) { const [x, y, w, h] = this.put(e.mat), g = e.geo.index ? e.geo.toNonIndexed() : e.geo, U = g.attributes.uv; out.p.push(...g.attributes.position.array); out.n.push(...g.attributes.normal.array); for (let i = 0; i < U.count; i++) out.u.push((x + U.getX(i) * w) / SIZE, 1 - (y + (1 - U.getY(i)) * h) / SIZE); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.u, 2)); return g; }
}
const col = new THREE.Color(), white = new THREE.Color(1, 1, 1), M = new THREE.Matrix4();
export class Clutter {
  constructor(scene) { this.scene = scene; this.grid = new Grid(24); this.lists = new Map(); this.level = 2; this.last = [1e9, 1e9]; this.dirty = true; this.farthest = 0; }
  /** Copies of one kind: [{x, y, z, yaw}]. */
  add(id, list) {
    const K = KINDS[id], P = K.place; let s = 0; for (const c of id) s = s * 31 + c.charCodeAt(0) & 65535; this.lists.set(id, [...(this.lists.get(id) || []), ...list]); this.dirty = true; this.farthest = Math.max(this.farthest, P.far);
    list.forEach((q, i) => { q.K = K; q.v = Math.floor((P.same ? hash(Math.floor(q.x / 14) + s, Math.floor(q.z / 14)) : hash(i, s)) * K.n) % K.n; if (P.rare?.[q.v] !== undefined && hash(i, s + 9) > P.rare[q.v]) q.v = (q.v + 1 + Math.floor(hash(i, s + 10) * (K.n - 1))) % K.n; if (P.colors) q.color = P.colors[Math.floor(hash(i, s + 1) * P.colors.length)];
      const g = (a, b) => (hash(i, s + a) + hash(i, s + b) - 1), l = P.up > .01 || Array.isArray(P.up) || P.flat ? 0 : P.maxLean ?? .014; q.lx = g(2, 3) * l; q.lz = g(4, 5) * l; this.grid.add(q, q.x, q.z, q.x, q.z); });
  }
  /** Takes in what lies about in another piece of the map. */
  widen(o) { for (const [id, L] of o.lists) this.lists.set(id, [...(this.lists.get(id) || []), ...L]); this.grid.join(o.grid); this.farthest = Math.max(this.farthest, o.farthest); this.dirty = true; }
  /** Takes one kind out again (tools only). */
  drop(id) { const L = this.lists.get(id); if (!L) return; for (const q of L) q.gone = true; this.lists.delete(id); this.dirty = true; }
  async load(pause) {
    const sheet = new Sheet(), G = [], used = new Set(Object.keys(KINDS)), t0 = performance.now(); let a = 0, b = 0, c = 0;
    for (const id of used) for (let v = 0; v < KINDS[id].n; v++) { const K = KINDS[id], mod = far => ({ meta: { id, kind: 'street' }, build: k => K.build(k, far, v) }), near = await compile(mod(false), 0), far = await compile(mod(true), 1), ink = near.list.filter(p => p.slot === 'extra'), r = { id, v, a: pack(near), b: pack(far), c: ink.length ? sheet.geo(ink) : null }; a += r.a.attributes.position.count; b += r.b.attributes.position.count; c += r.c?.attributes.position.count || 0; G.push(r); if (pause && v % 3 === 0) await pause(); }
    const t = lettering(sheet.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const ink = new THREE.MeshStandardMaterial({ map: t, roughness: .62, alphaTest: .4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const make = (n, count, m, name) => { const q = new THREE.BatchedMesh(n, count, 0, m); q.name = 'clutter:' + name; q.frustumCulled = false; q.sortObjects = false; q.receiveShadow = true; this.scene.add(q); return q; };
    this.a = make(NEAR, a, aged(), 'near'); this.a.castShadow = true; this.b = make(FAR, b, aged(), 'far'); this.c = make(INK, c, ink, 'ink');
    this.geo = new Map(); for (const r of G) { const o = { a: this.a.addGeometry(r.a), b: this.b.addGeometry(r.b), c: r.c ? this.c.addGeometry(r.c) : -1 }; this.geo.set(r.id + r.v, o); } for (const [m, n] of [[this.a, NEAR], [this.b, FAR], [this.c, INK]]) { for (let i = 0; i < n; i++) { m.addInstance(0); m.setVisibleAt(i, false); if (m !== this.c) m.setColorAt(i, white); } m.shown = 0; }
    this.built = { ms: Math.round(performance.now() - t0), near: a / 3, far: b / 3, kinds: G.length }; return this;
  }
  /** 0 low, 1 medium, 2 high: how far off it is drawn. Never less than what is close by: a rider can bump into all of it. */
  quality(n) { if (n !== this.level) { this.level = n; this.dirty = true; wear(n > 0); } }
  update(x, z, high) {
    if (!this.a) return; if (!this.dirty && Math.hypot(x - this.last[0], z - this.last[1]) < 5 && high === this.high) return; this.dirty = false; this.last = [x, z]; this.high = high;
    const n = [], f = [], k = [.42, .62, .82][this.level], R = this.farthest * k; if (!high) for (const q of this.grid.near(x, z, R)) { if (q.gone) continue; const P = q.K.place, dx = q.x - x, dz = q.z - z, d = q.d = Math.hypot(dx, dz); if (d > P.far * k || (d > 14 && dx * VIEW.x + dz * VIEW.z < d * .12)) continue; (this.level && d < P.near * (this.level > 1 ? 1.1 : .6) ? n : f).push(q); }
    const by = (p, q) => p.d - q.d, A = [40, 70, NEAR][this.level], B = [110, 240, FAR][this.level]; n.sort(by); if (n.length > A) f.push(...n.splice(A)); if (f.length > B) { f.sort(by); f.length = B; }
    this.fill(this.a, n, 'a'); this.fill(this.b, f, 'b'); this.fill(this.c, this.level ? [...n, ...f].filter(q => q.d < q.K.place.near * [0, 1.3, 2.6][this.level] && this.geo.get(q.K.id + q.v).c >= 0) : [], 'c');
  }
  fill(m, L, key) {
    const n = Math.min(L.length, m === this.a ? NEAR : m === this.b ? FAR : INK); for (let i = 0; i < n; i++) { const q = L[i]; m.setGeometryIdAt(i, this.geo.get(q.K.id + q.v)[key]); m.setMatrixAt(i, M.fromArray(q.m ??= stand(q))); if (key !== 'c') m.setColorAt(i, q.color === undefined ? white : col.set(q.color)); if (i >= m.shown) m.setVisibleAt(i, true); } for (let i = n; i < m.shown; i++) m.setVisibleAt(i, false); m.shown = n; m.visible = n > 0; }
}
/** Turned by its compass yaw and leaning lx east, lz south for each metre of height. */
const stand = q => { const c = Math.cos(q.yaw), s = Math.sin(q.yaw); return new Float32Array([c, 0, s, 0, q.lx, 1, q.lz, 0, -s, 0, c, 0, q.x, q.y ?? 0, q.z, 1]); };
/** What people tie to street lamps. */
export function notices(lamps) { return lamps.filter((o, i) => hash(i, 911) < .34).map((o, i) => ({ x: o.x, y: o.y, z: o.z, yaw: o.yaw + Math.floor(hash(i, 912) * 4) * Math.PI / 2 })); }
