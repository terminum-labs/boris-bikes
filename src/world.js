// Puts the workshop's models into the city: landmarks one by one, street things in crowds, near and far versions of both.
import * as THREE from 'three'; import { rest } from './net.js';
import { CAT } from './models/index.js';
import { compile, single, Crowd, materials, LAZY, FINISH, uber, scans } from './kit.js';
import { project } from './data.js';
import { Grid } from './streets.js';
import { HIDDEN } from './hidden.js';
import { shedAll } from './lean.js';
import { SUN } from './sky.js';

// ---- smaller vertices, because hundreds of models stay in memory
function slim(g) {
  if (g.userData.slim) return g; g.userData.slim = true; const n = g.attributes.normal, c = g.attributes.color;
  if (n?.array instanceof Float32Array) { const a = new Int8Array(n.count * 4); for (let i = 0; i < n.count; i++) for (let k = 0; k < 3; k++) a[i * 4 + k] = Math.round(n.array[i * 3 + k] * 127); g.setAttribute('normal', new THREE.BufferAttribute(a, 4, true)); }
  if (c?.array instanceof Float32Array) { const a = new Uint16Array(c.count * 4); for (let i = 0; i < c.count; i++) { for (let k = 0; k < 3; k++) a[i * 4 + k] = Math.min(65535, Math.max(0, Math.round(c.array[i * 3 + k] * 65535))); a[i * 4 + 3] = 65535; } g.setAttribute('color', new THREE.BufferAttribute(a, 4, true)); }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aM', 'aGap'].includes(k)) g.deleteAttribute(k); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
function pack(c) { // merge what can be merged, joint by joint
  const by = new Map(), out = []; for (const p of c.list) { if (!FINISH[p.slot]) { if (p.slot !== 'extra') slim(p.geo); out.push(p); continue; } if (!by.has(p.joint)) by.set(p.joint, []); by.get(p.joint).push(p); }
  for (const [joint, L] of by) { let n = 0; for (const p of L) n += p.geo.attributes.position.count; const P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint16Array(n * 4), A = new Uint8Array(n * 4); let o = 0; for (const p of L) { const g = p.geo, m = g.attributes.position.count, f = FINISH[p.slot], q = g.attributes.normal, k = g.attributes.color; P.set(g.attributes.position.array.subarray(0, m * 3), o * 3); for (let i = 0; i < m; i++) { const j = (o + i) * 4; N[j] = q.getX(i) * 127; N[j + 1] = q.getY(i) * 127; N[j + 2] = q.getZ(i) * 127; C[j] = Math.min(1, k.getX(i)) * 65535; C[j + 1] = Math.min(1, k.getY(i)) * 65535; C[j + 2] = Math.min(1, k.getZ(i)) * 65535; C[j + 3] = 65535; A[j] = f[0] * 255; A[j + 1] = f[1] * 255; A[j + 2] = (f[2] || 0) * 255; A[j + 3] = Math.round((f[3] || 0) * 255); } o += m; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(A, 4, true)); out.push({ joint, slot: 'uber', geo: slim(g), mat: uber() }); }
  return { ...c, list: out };
}

const cache = new Map();
/** A finished model, near (0) or far (1). `small` merges it for crowds. */
export function model(id, detail = 0, small = true) { const k = id + detail + small; if (!cache.has(k)) cache.set(k, !CAT[id] ? Promise.resolve(null) : compile(CAT[id], detail, !small && !detail ? rest : null).then(async c => { if (small) return pack(c); for (const p of c.list) { if (p.slot !== 'extra') slim(p.geo); else p.geo.boundingSphere ?? p.geo.computeBoundingSphere(); if (!detail && p.geo.attributes.position.count > 20000) await rest(); } return c; }).catch(e => { if (e.message === 'later') { cache.delete(k); return 'later'; } console.error('model ' + id + ': ' + e.message); return null; })); return cache.get(k); }
/** Starts on the skyline before the map has arrived; World.build then finds the shapes ready made, and ends this if it gets there first. */
export async function early() { LAZY.on = true; for (const m of landmarks()) { if (!LAZY.on) return; await model(m.meta.id, 1, false); await rest(); } }
/** After loading: the crowds have what they need, and what is asked for later is built afresh. */
export const forget = () => cache.clear();
/** One detailed model that shares nothing with the city, for the album's own little stage. */
export async function fresh(id) { if (!CAT[id]) return null; scans.clear(); /* the street lets go of the shapes it has drawn */ const c = await compile(CAT[id], 0, rest); scans.clear(); for (const p of c.list) if (p.slot !== 'extra') slim(p.geo); return c; }
export const has = id => !!CAT[id];
/** piece: '' for the centre, else the piece of the map (src/pieces.js) they stand in. */
export const landmarks = (piece = '') => Object.values(CAT).filter(m => m.meta?.kind === 'landmark' && m.meta.at && (m.meta.piece || '') === piece);
/** Map buildings that a model stands in for: their walls still stop the bike, but they are not drawn. */
export const replaced = (piece = '') => Object.assign(new Set([...piece ? [] : HIDDEN, ...landmarks(piece).flatMap(m => m.meta.replaces || [])]), { open: new Set(landmarks(piece).flatMap(m => m.meta.open || [])) });

/** Ground that a landmark wants empty (its porch, its steps, a wing the map does not know): tells whether something stands there. */
export function cleared(piece = '') {
  const g = new Grid(24), R = landmarks(piece).flatMap(m => { const [x, z] = m.meta.clear ? project(...m.meta.at) : []; return (m.meta.clear || []).map(r => r.map(p => [p[0] + x, p[1] + z])); });
  for (const r of R) { const X = r.map(p => p[0]), Z = r.map(p => p[1]); g.add(r, Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)); }
  return (x, z) => { for (const r of g.near(x, z, .1)) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; if (c) return true; } return false; };
}

/** Copies of one model, standing at fixed places (list) or moved every frame (live). Items: {x, y, z, yaw (compass, radians), scale, color, state, phase, gone}. */
export class Fleet {
  constructor(scene, id, list, o = {}) { this.id = id; this.o = { near: 40, far: 320, maxNear: 40, maxFar: 600, ...o }; this.scene = scene; this.list = list; if (!this.o.live) this.regrid(); }
  regrid() { this.grid = new Grid(48); for (const q of this.list) this.grid.add(q, q.x, q.z, q.x, q.z); }
  async load() { const [a, b] = await Promise.all([model(this.id, 0), model(this.id, 1)]); if (!a || a === 'later') return null; this.a = new Crowd(this.scene, a, this.o.maxNear); this.b = this.o.maxFar ? new Crowd(this.scene, b && b !== 'later' ? b : a, this.o.maxFar) : null; if (this.o.shadow === false) for (const m of this.a.meshes) m.castShadow = false; if (this.b && this.o.farShadow === false) for (const m of this.b.meshes) m.castShadow = false; this.moving = !!a.animate; this.moves = !!b?.animate; return this; }
  place(x, z, high = false, list = this.list) {
    const { near, far, maxNear, maxFar, live } = this.o, n = [], f = []; for (const q of live ? list : this.grid.near(x, z, far)) { if (q.gone) continue; const d = q.d = Math.hypot(q.x - x, q.z - z); if (d < near && !high) n.push(q); else if (d < far) f.push(q); }
    if (n.length > maxNear) { n.sort((p, q) => p.d - q.d); f.push(...n.splice(maxNear)); } if (f.length > maxFar) { f.sort((p, q) => p.d - q.d); f.length = maxFar; } this.a.items = n; this.b && (this.b.items = f);
  }
  draw(t) { this.a.pose(t, true); this.b?.pose(t, true); }
  tick(t) { if (this.moving && this.a.items.length) this.a.pose(t, true); }
}

function landmark(c, x, z) {
  const o = single(c);
  o.position.set(x, 0, z);
  o.updateMatrixWorld(true);
  if (!c.animate) o.traverse(m => m.matrixAutoUpdate = false);
  return o;
}

export class World {
  constructor(scene, streets) { this.scene = scene; this.s = streets; this.marks = []; this.first = null; this.fleets = []; this.last = null; this.busy = false; materials(); }
  /** The skyline: the far version of every landmark, one batch per material. Scanned buildings wait until you ride near. */
  async build(say, piece = '') {
    const S = this.s, L = landmarks(piece), slots = new Map(); let i = 0; LAZY.on = !piece;
    for (const m of L) {
      const [x, z] = project(...m.meta.at), c = await model(m.meta.id, 1, false); i++; const q = { id: m.meta.id, meta: m.meta, x, z, near: null, far: null, ids: [], r: 12, h: 12 };
      if (c && c !== 'later') { const M = new THREE.Matrix4().makeTranslation(x, 0, z), box = new THREE.Box3(), rest = { ...c, list: [] }; for (const p of c.list) { p.geo.boundingBox ?? p.geo.computeBoundingBox(); if (p.joint === 'root') box.union(p.geo.boundingBox); if (p.joint === 'root' && p.slot !== 'extra') { if (!slots.has(p.slot)) slots.set(p.slot, []); slots.get(p.slot).push([p, M, q]); } else rest.list.push(p); } if (rest.list.length) { q.far = landmark(rest, x, z); this.scene.add(q.far); } if (!box.isEmpty()) { const s = box.getSize(new THREE.Vector3()), e = box.getCenter(new THREE.Vector3()); q.ball = new THREE.Sphere(new THREE.Vector3(x + e.x, e.y, z + e.z), s.length() / 2); q.cx = x + e.x; q.cz = z + e.z; q.r = Math.hypot(s.x, s.z) / 2; q.h = box.max.y; } }
      else q.lazy = true; q.cx ??= x; q.cz ??= z; q.reach = q.lazy ? 330 : Math.max(200, Math.min(620, q.r * 1.4 + q.h * 1.4)); q.sight = 420 + q.h * 28 + q.r * 5; this.marks.push(q);
      for (const ring of m.meta.solid || []) for (let j = 0; j < ring.length; j++) { const a = ring[j], b = ring[(j + 1) % ring.length]; S.wall(a[0] + x, a[1] + z, b[0] + x, b[1] + z); } if (i % 3 === 0) { say?.(i / L.length); await rest(); }
    } LAZY.on = false; const M = materials();
    for (const [slot, list] of slots) { let n = 0; for (const [p] of list) n += p.geo.attributes.position.count; const b = new THREE.BatchedMesh(list.length, n, 0, M[slot]); b.castShadow = !M[slot].userData.noShadow; b.receiveShadow = true; b.sortObjects = b.perObjectFrustumCulled = slot === 'clear' || slot === 'water'; b.name = 'far:' + slot; b.intersectsFrustum = f => f !== SUN || this.shades(f, b); if (b.castShadow) this.first ??= b; for (const [p, at, q] of list) { const id = b.addInstance(b.addGeometry(p.geo)); b.setMatrixAt(id, at); q.ids.push([b, id]); p.geo.dispose(); } this.scene.add(b); }
    for (const q of this.marks) cache.delete(q.id + 1 + false); this.last = null; return this;
  }
  /** Takes in the landmarks and crowds of another piece of the map, which has built them in a World of its own. */
  widen(w) { w.s = this.s; /* its landmarks keep w; the streets it had are used up */ this.marks.push(...w.marks); for (const f of w.fleets) { f.scene = this.scene; this.fleets.push(f); } this.last = null; }
  async add(id, list, o) { if (!CAT[id]) return null; const f = await new Fleet(this.scene, id, list, o).load(); if (f) this.fleets.push(f); return f; }
  show(q, on) { if (q.on === on) return; q.on = on; if (q.far) q.far.visible = on; }
  // A batch sends its whole list to the graphics card whenever the list changes. So a landmark joins or leaves all of its batches at once,
  // when it comes into the picture or its shade does, and between those moments nothing is sent.
  put(q, on) { if (q.drawn === on) return; q.drawn = on; for (const [b, id] of q.ids) b.setVisibleAt(id, on); }
  /** Before each drawing. view: what the camera sees. */
  cull(view) { for (const q of this.marks) if (q.ball) this.put(q, q.on && (q.shade || view.intersectsSphere(q.ball))); }
  /** The sun asks each batch that throws shade; the first one looks for all of them. */
  shades(f, b) {
    if (b === this.first) { this.shade = false; for (const q of this.marks) if (q.shade = !!(q.on && q.ball) && f.intersectsSphere(q.ball)) { this.shade = true; this.put(q, true); } }
    return this.shade;
  }
  update(x, z, t, high, S = {}) {
    const moved = !this.last || Math.hypot(this.last[0] - x, this.last[1] - z) > 5 || high !== this.high; if (moved) { this.last = [x, z]; this.high = high; }
    for (const f of this.fleets) { if (f.o.live) continue; if (moved || f.dirty) { f.dirty = false; f.place(x, z, high); f.draw(t); } else f.tick(t); }
    let want = null, wd = 1e9; for (const m of this.marks) {
      const d = m.d = Math.max(0, Math.hypot(m.cx - x, m.cz - z) - m.r), near = d < m.reach && (!high || m.near || m.lazy); if (near && !m.near && d < wd) { wd = d; want = m; } const use = !!m.near && near, s = S[m.id]; if (m.near) m.near.visible = use; this.show(m, !use && (high || d < m.sight));
      if (use) m.near.tick(t, s); else if (m.on && m.far) m.far.tick(t, s);
      if (m.near && d > m.reach * 2 + 120) { this.scene.remove(m.near); for (const q of m.near.meshes) { q.geometry.dispose(); } cache.delete(m.id + 0 + false); if (this.lean) scans.clear(); m.near = null; }
    }
    if (want && !this.busy) { this.busy = true; this.bring(want).then(() => setTimeout(() => this.busy = false, 90)); }
  }
  /** Builds the detailed landmark, lets the graphics card prepare it in the background, and only then shows it. */
  async bring(want) {
    const c = await model(want.id, 0, false); if (c && c !== 'later') { await rest(); const o = landmark(c, want.x, want.z); if (this.lean) shedAll(o); await this.prepare?.(o); want.near = o; o.visible = false; this.scene.add(o); if (want.lazy && want.r === 12) { const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()); want.r = Math.hypot(s.x, s.z) / 2; want.h = b.max.y; } } else want.reach = -1;
  }
  /** Everything close to a starting point, loaded before the curtain goes up. */
  async preload(x, z, n = 8, ms = 1500) { const L = this.marks.map(m => [Math.hypot(m.cx - x, m.cz - z) - m.r - m.reach, m]).filter(q => q[0] < 0 && !q[1].near).sort((a, b) => a[0] - b[0]).slice(0, n); let i = 0; const t = performance.now(), one = async () => { while (i < L.length && (i < 2 || performance.now() - t < ms)) await this.bring(L[i++][1]); }; await Promise.all([one(), one(), one(), one()]); } // a slow computer builds the rest of them on the way
}
