import { fromBase64, rest } from './net.js';
// Everything that stands on the pavement: phone boxes, lamps, stalls, pubs, trees, and the hire docks.
import * as THREE from 'three';
import { U, hash, project } from './data.js'; import { DOOR, meta as PUB } from './models/dog_and_duck.js';
import { Greenery } from './green/index.js';
import { Grid, greenGroup, lightState } from './streets.js';
import { KERB } from './ground.js';
import { cleared } from './world.js';
import { CAT } from './models/index.js';
import { Still, VIEW } from './still.js';
import { Parking } from './parking.js';
import { openLists } from './road/open.js';
import { Clutter, KINDS, notices } from './clutter/index.js';
import { weather } from './clutter/age.js';
import { L as LIT } from './light/chunks.js';
const Q = Math.PI / 2, face = o => o.yaw + Q; // the map's angles point at the road; models look along -z

// id: [how near the full model shows, how far the light one does, how many; width of the obstacle]
const STREET = {
  k2: [{ near: 34, far: 420 }, .56],
  k6: [{ near: 34, far: 420 }, .5],
  pillar_box: [{ near: 26, far: 340 }, .26],
  edward_post_box: [{ near: 60, far: 60, maxFar: 0, maxNear: 6 }, .3],
  street_lamp: [{ near: 30, far: 330, maxNear: 60, maxFar: 1400, farShadow: false }, .12],
  dolphin_lamp: [{ near: 34, far: 360 }, .3],
  trafalgar_lamp: [{ near: 90, far: 90, maxFar: 0, maxNear: 12 }, .3],
  park_bench: [{ near: 24, far: 190, maxFar: 260 }],
  camel_bench: [{ near: 80, far: 80, maxFar: 0, maxNear: 10 }],
  bollard: [{ near: 20, far: 170, maxNear: 60, maxFar: 700, farShadow: false }, .1],
  litter_bin: [{ near: 20, far: 160 }, .24],
  belisha_beacon: [{ near: 60, far: 260, maxNear: 30 }, .08],
  traffic_light: [{ near: 34, far: 300 }, .1],
  bus_stop: [{ near: 36, far: 300 }],
  tube_entrance: [{ near: 40, far: 380 }],
  pub_front: [{ near: 44, far: 210 }],
  cafe_set: [{ near: 24, far: 130 }, .45],
  flower_stall: [{ near: 34, far: 170 }, 1],
  fruit_stall: [{ near: 34, far: 170 }, 1],
  news_stand: [{ near: 34, far: 200 }, 1],
  road_works: [{ near: 50, far: 260 }, 1.5],
  dock_point: [{ near: 26, far: 190, maxNear: 60, maxFar: 700, farShadow: false }],
  boris_bike: [{ near: 13, far: 190, maxNear: 26, maxFar: 420 }],
  dock_terminal: [{ near: 40, far: 300 }, .3],
};

// nothing that has stood in a London pavement for twenty years is quite upright: radians, and how many are far worse
const LEAN = { k2: [.004], k6: [.007], pillar_box: [.006], street_lamp: [.009, .04], dolphin_lamp: [.004], park_bench: [.008], bollard: [.03, .1], litter_bin: [.018, .06], belisha_beacon: [.012, .04], traffic_light: [.01, .05], bus_stop: [.005], news_stand: [.006], cafe_set: [.006] };
const lean = (id, L) => { const [a, bad = 0] = LEAN[id] || []; if (a) L.forEach((o, i) => { const g = k => hash(i, k) + hash(i, k + 1) - 1, w = a * (hash(i, 77) < bad ? 3.2 : 1); o.pitch = g(70) * w * 1.6; o.roll = g(73) * w * 1.6; }); };

const LAMP = new THREE.Color(0xffc67e), EYE = new THREE.Vector3(), COL = new THREE.Color();

const DUCK = project(...PUB.at), STEP = [DUCK[0] + DOOR.x + DOOR.out[0] * 1.3, DUCK[1] + DOOR.z + DOOR.out[1] * 1.3]; // the pub you can go into: nothing may stand on its doorstep
export class Props {
  /** main: the Props of the centre, when this is another piece of the map (src/pieces.js), and world one of its own. What belongs to crowds that are there already is noted in joins, for widen(). */
  constructor(pack, scene, T, streets, world, extras, main, id = '') {
    const P = pack.get('pts'), kinds = pack.head.kinds, names = pack.head.names; this.scene = scene; this.s = streets; this.joins = []; this.w = main ? { marks: world.marks, fleets: world.fleets, add: (id, list, o) => this.join(main.w.fleets.find(f => f.id === id && !f.o.live && !(f instanceof Still)), list, () => world.add(id, list, o)) } : world; this.main = main; this.id = id; this.last = null; this.docks = []; const by = kinds.map(() => []);
    for (let i = 0; i < P.length; i += 6) { const yaw = P[i + 3]; by[P[i]].push({ x: P[i + 1], y: KERB, z: P[i + 2], raw: yaw, yaw: yaw + Q, name: P[i + 4] ? names[P[i + 4] - 1] : '', v: P[i + 5], id: i / 6, state: {} }); }
    this.K = Object.fromEntries(kinds.map((k, i) => [k, by[i]])); // a dock deep inside a plaza is moved to the kerb of the nearest street
    for (const d of this.K.dock) { const g = streets.nearest(d.x, d.z, 140, 6); if (g && Math.hypot(g.x - d.x, g.z - d.z) > 34) { const l = Math.hypot(g.x - d.x, g.z - d.z), k = streets.w[g.e] / 2 + 2.2, dx = (d.x - g.x) / l, dz = (d.z - g.z) / l; d.x = g.x + dx * k; d.z = g.z + dz * k; d.raw = Math.atan2(g.dz, g.dx); } }
    this.X = extras; this.T = T; this.jobs = [];
    if (main) { for (const o of this.K.signal) o.yaw = o.raw - Q; return; }
    // lamps at the heads of traffic lights, one shared phase per compass direction
    const m = this.lights = new THREE.InstancedMesh(new THREE.SphereGeometry(.088, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 1800); m.count = 0; m.frustumCulled = false; scene.add(m); for (const o of this.K.signal) o.yaw = o.raw - Q; this.sigGrid = gridOf(this.K.signal);
    this.pools = Array.from({ length: 6 }, () => new THREE.Vector3()); scene.add(new THREE.PointLight(0, 0)); /* see light/chunks.js */ this.lampGrid = gridOf(this.K.lamp); this.phase = ''; m.onBeforeRender = (r, s, cam) => cam.getWorldDirection(VIEW.d);
  }
  /** Things for a crowd that is there already wait until the piece is; others start one. */
  async join(f, list, start) { if (!list.length) return null; if (!f) return start(); const g = new Grid(f.grid.c); for (const q of list) g.add(q, q.x, q.z, q.x, q.z); this.joins.push([f, list, g]); return null; }
  /** Another piece of the map is there: P, a Props of its own, already built. e0: by how much its streets are renumbered. */
  widen(P, e0) {
    for (const [f, list, g] of P.joins) { for (const q of list) f.list.push(q); f.grid.join(g); f.dirty = true; } for (const f of P.stills || []) { f.scene = this.scene; this.stills.push(f); } this.clutter.widen(P.clutter); this.green.widen(P.green);
    for (const k in P.K) for (const o of P.K[k]) (this.K[k] ??= []).push(o); this.lampGrid.join(P.lampGrid); this.sigGrid.join(P.sigGrid);
    for (const d of P.docks) { if (d.road) d.road.e += e0; this.docks.push(d); } const bins = P.L.things.trade_bin; if (bins) (this.L.things.trade_bin ??= []).push(...bins); /* the fox looks for them; the other bins are in crowds that share their list with L */ for (const q of P.ponds || []) this.ponds.push(q); this.last = null; for (const f of [this.dockPosts, this.dockBikes]) if (f) f.dirty = true;
  }
  near(list, r = 14) { const L = list.map(q => project(q[0], q[1])); return o => L.some(([x, z]) => Math.abs(x - o.x) < r && Math.abs(z - o.z) < r); }
  /** The house front that a place looks out of: a point on the wall, facing the street. */
  front(x, z) {
    const S = this.s, q = S.nearest(x, z, 48, 7); if (!q) return null; const dx = x - q.x, dz = z - q.z, L = Math.hypot(dx, dz) || 1, ex = dx / L * (L + 5), ez = dz / L * (L + 5); let b = 2, n = null;
    for (const i of S.solid.near(q.x + ex / 2, q.z + ez / 2, (L + 5) / 2 + 1)) { const g = S.side(i), wx = g[2] - g[0], wz = g[3] - g[1], D = ex * wz - ez * wx; if (Math.abs(D) < 1e-6) continue; const t = ((g[0] - q.x) * wz - (g[1] - q.z) * wx) / D, u = ((g[0] - q.x) * ez - (g[1] - q.z) * ex) / D; if (t > .02 && t < b && u >= 0 && u <= 1) { const l = Math.hypot(wx, wz), k = Math.max(0, 1.6 / l); if (l < 3) continue; const v = Math.min(1 - k, Math.max(k, u)); b = t; let nx = wz / l, nz = -wx / l; if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; } n = { x: g[0] + wx * v, z: g[1] + wz * v, nx, nz, l, yaw: Math.atan2(nx, -nz) }; } }
    return n;
  }
  /** Works out where everything stands. Slow, so tools/bake.mjs runs it once and the game loads the answer. */
  layout() {
    const out = {}, { K, X, s: S } = this, split = (L, f) => [L.filter(f), L.filter(o => !f(o))];
    const at = (x, z, yaw, o = {}) => ({ x, y: KERB, z, yaw, state: {}, ...o }), once = r => { const g = new Grid(20); return o => { for (const q of g.near(o.x, o.z, r)) if (Math.hypot(q.x - o.x, q.z - o.z) < r) return false; g.add(o, o.x, o.z, o.x, o.z); return true; }; }, free = once(2.2), paved = (x, z) => S.surface(x, z) >= 1 && !S.resolve({ x, z }, .5), street = o => { const q = S.nearest(o.x, o.z, 30, 7); return q ? S.names[S.name[q.e] - 1] || '' : ''; };
    // telephone and post
    const phones = K.phone.filter(once(.85)), modern = this.near(X.modern, 1.2), k2 = this.near(X.k2, 1.2), [K2, rest] = split(phones.filter(o => !modern(o)), k2), ed = this.near(X.edward, 1.5), [E7, pb] = split(K.post, ed); phones.filter(o => !modern(o)).forEach(free);
    out.k2 = K2; out.k6 = rest; out.pillar_box = pb; out.edward_post_box = E7;
    // lamps and seats: dolphins and camels on the Embankment
    const emb = o => /Embankment|Albert Embankment|The Queen’s Walk|Queen's Walk/.test(street(o)), [trafX, trafZ] = project(51.50775, -.12795), [dl, l0] = split(K.lamp, emb), [tl, sl] = split(l0, o => Math.hypot(o.x - trafX, o.z - trafZ) < 95);
    out.street_lamp = sl; out.dolphin_lamp = dl; out.trafalgar_lamp = tl;
    const benches = K.bench.filter(o => S.surface(o.x, o.z) !== 0), [cb, pbn] = split(benches, emb); for (const e of this.edges(/^Victoria Embankment$/)) for (let q = 15; q < S.len[e]; q += 44) { const o = S.at(e, q); for (const sd of [1, -1]) { const x = o.x - o.dz * sd * (S.w[e] / 2 + 3.2), z = o.z + o.dx * sd * (S.w[e] / 2 + 3.2); if (paved(x, z) && free({ x, z }) && cb.length < 60) { cb.push(at(x, z, Math.atan2(o.dz * sd, o.dx * sd))); break; } } }
    out.park_bench = pbn; out.camel_bench = cb;
    out.bollard = K.bollard; out.litter_bin = K.bin; out.belisha_beacon = K.belisha; out.traffic_light = K.signal;
    const stops = K.busstop.filter(once(9)); for (const o of stops) { const r = S.nearest(o.x, o.z, 30, 6); if (r) { const d = Math.max(r.d, S.w[r.e] / 2 + 1.9), nx = (o.x - r.x) / (r.d || 1), nz = (o.z - r.z) / (r.d || 1); o.x = r.x + nx * d; o.z = r.z + nz * d; o.yaw = Math.atan2(-nx, nz); } o.gone = !!S.resolve({ x: o.x, z: o.z }, .9); free(o); } out.bus_stop = stops.filter(o => !o.gone); out.tube_entrance = K.tube.filter(once(7)).filter(o => S.surface(o.x, o.z) !== 0 && !S.resolve({ x: o.x, z: o.z }, 1));
    // pubs, cafes, stalls: stand where the real ones are, against the real house fronts
    const wall = (list, keep = () => true) => list.map((q, i) => { const f = this.front(...project(q[0], q[1])); return f && keep(i) ? { ...f, id: i } : null; }).filter(Boolean), off = (f, d) => at(f.x + f.nx * d, f.z + f.nz * d, f.yaw, { id: f.id });
    out.plaque = X.plaque.map(q => { const [x, z] = project(q[0], q[1]), f = this.front(x, z); return f && Math.hypot(f.x - x, f.z - z) < 30 ? at(f.x, f.z, f.yaw) : null; /* no house front there */ });
    const pubs = wall(X.pub).filter(f => f.l > 4).filter(once(6)); out.pub_front = pubs.map(f => at(f.x, f.z, f.yaw));
    const cafes = wall(X.cafe, i => hash(i, 3) < .62).map(f => off(f, 1.25)).filter(o => paved(o.x, o.z) && paved(o.x + Math.sin(o.yaw), o.z - Math.cos(o.yaw)) && free(o)); out.cafe_set = cafes;
    const fl = wall(X.florist).map(f => off(f, 1.1)).filter(o => paved(o.x, o.z)), fr = wall(X.fruit).map(f => off(f, 1.3)).filter(o => paved(o.x, o.z)), nw = wall(X.news, i => i % 2 === 0).map(f => off(f, 1.1)).filter(o => paved(o.x, o.z) && paved(o.x + Math.sin(o.yaw) * 1.4, o.z - Math.cos(o.yaw) * 1.4)).filter(free);
    for (const [i, q] of X.market.entries()) { const [x, z] = project(q[0], q[1]), r = S.nearest(x, z, 60, 7); if (!r) continue; for (let k = -5; k <= 5; k++) { const a = Math.max(2, Math.min(S.len[r.e] - 2, r.s + k * 4.6)), o = S.at(r.e, a), sd = (k + i) & 1 ? 1 : -1, d = S.w[r.e] / 2 + 1.3, p = at(o.x - o.dz * sd * d, o.z + o.dx * sd * d, Math.atan2(o.dz * sd, o.dx * sd), { id: k }); if (S.surface(p.x, p.z) >= 1 && !S.resolve({ x: p.x, z: p.z }, .8) && free(p) && free(at(p.x + 1, p.z, 0))) ((k + 9 + i) % 3 ? fr : fl).push(p); } }
    out.flower_stall = fl; out.fruit_stall = fr; out.news_stand = nw; this.stalls = [...fl, ...fr, ...nw]; this.cafes = cafes; this.pubs = pubs;
    const rw = []; for (let e = 7; e < S.n && rw.length < 16; e += 211) { if (S.rank[e] > 5 || S.len[e] < 40) continue; const o = S.at(e, S.len[e] / 2), d = S.w[e] / 2 + 2, x = o.x - o.dz * d, z = o.z + o.dx * d; if ([[0, 0], [2, 0], [-2, 0], [0, 1.2], [0, -1.2]].every(([a, b]) => paved(x + o.dx * a - o.dz * b, z + o.dz * a + o.dx * b)) && free({ x, z })) rw.push(at(x, z, Math.atan2(o.dz, o.dx))); } out.road_works = rw;
    // the hire docks: a row of docking points, most of them holding a bike
    out.docks = K.dock.map(d => { const n = Math.min(30, Math.max(8, d.v || 18)), c = Math.cos(d.raw), s = Math.sin(d.raw), near = S.nearest(d.x, d.z, 40), sd = near ? Math.sign((d.x - near.x) * -s + (d.z - near.z) * c) || 1 : 1, nose = d.raw + sd * Q, L = []; for (let i = 0; i < n; i++) { const a = (i - n / 2) * .78, x = d.x + c * a, z = d.z + s * a; if (S.surface(x, z) >= 1 && !S.resolve({ x, z }, .5)) L.push([x, z]); } if (!L.length) L.push([d.x, d.z]); const tx = d.x + c * (n / 2 + .8) * .78, tz = d.z + s * (n / 2 + .8) * .78; return { yaw: nose + Q, slots: L, sign: S.resolve({ x: tx, z: tz }, .3) ? null : [tx, tz] }; });
    return out;
  }
  /** The second, slower half: parked cars, then every model that says in meta.place where it belongs. Only tools/bake.mjs and tools/placed.mjs get here. */
  async furnish(L, only) {
    const { Placer } = await import('./placing.js'), P = await new Placer(this).ready(L); if (L.rows) P.keep(L, { ...CAT, ...Object.fromEntries(Object.values(KINDS).map(m => [m.id, { meta: m }])) }); else { P.rows(); L.things = {}; } const list = [...Object.values(CAT).map(m => m.meta), ...Object.values(KINDS)].filter(m => m?.place?.size && (!only || only.includes(m.id))).sort((a, b) => (a.place.order ?? 50) - (b.place.order ?? 50) || (a.id < b.id ? -1 : 1));
    for (const m of list) { const t = performance.now(); L.things[m.id] = P.place(m.id, m.place); console.info(`${m.id}: ${L.things[m.id].length} places, ${Math.round(performance.now() - t)} ms`); } L.rows = P.R; P.done(); return L;
  }
  static pack(L, at = [-X0, -Z0]) { AT = at; const c = v => Math.round(v * 100) / 100, o = { at, docks: L.docks.map(d => [c(d.yaw), d.sign ? d.sign.map(c) : 0, d.slots.flat().map(c)]), rows: (L.rows || []).map(r => r.map(v => typeof v === 'number' ? Math.round(v * 10) / 10 : v)), things: {} }; for (const k in L) if (!['docks', 'rows', 'things', 'at'].includes(k)) o[k] = squeeze(L[k]); for (const k in L.things) o.things[k] = squeeze(L.things[k]); return o; }
  static unpack(o) { AT = o.at || [-X0, -Z0]; const L = { docks: o.docks.map(([yaw, sign, s]) => ({ yaw, sign: sign || null, slots: Array.from({ length: s.length / 2 }, (_, i) => [s[i * 2], s[i * 2 + 1]]) })) }; for (const k in o) if (!['docks', 'rows', 'things', 'at'].includes(k)) L[k] = loosen(o[k]); L.rows = o.rows || []; L.things = {}; for (const k in o.things) L.things[k] = loosen(o.things[k]); return L; }
  async build(say, baked) {
    const { K, w, s: S } = this, L = baked ? Props.unpack(baked) : await this.furnish(this.layout()), at = (x, z, yaw, o = {}) => ({ x, y: KERB, z, yaw, state: {}, ...o }), add = async (id, list, o, r) => { if (!list.length) return null; if (r) for (const q of list) S.post(q.x, q.z, r); const f = await w.add(id, list, o); await say?.(); return f; }; this.L = L; await say?.(); openLists(this, L); if (this.main) { this.lampGrid = gridOf(K.lamp); this.sigGrid = gridOf(K.signal); } await say?.();
    const bare = this.bare = cleared(this.id), keep = l => l.filter(o => !bare(o.x, o.z)); for (const k of ['lamp', 'tree']) for (const o of K[k]) o.bare = bare(o.x, o.z); /* nor any light or shade of theirs; they keep their number, which decides the colour */ this.whole = { ...L, things: { ...L.things } }; /* as it was, for whoever counts through it */ for (const k in L) if (Array.isArray(L[k]) && !['docks', 'rows', 'plaque'].includes(k)) L[k] = keep(L[k]); for (const k in L.things) L.things[k] = keep(L.things[k]); // nothing on the steps of a landmark
    for (const [id, [o, r]] of Object.entries(STREET)) { const l = id === 'pub_front' ? (L[id] || []).filter(q => Math.hypot(q.x - DUCK[0], q.z - DUCK[1]) > 9) : L[id] || []; /* the Dog and Duck has a front and signs of its own */ lean(id, l); weather(await add(id, l, o, r)); }
    this.clutter = new Clutter(this.scene);
    const posts = [], bikes = [], kio = []; K.dock.forEach((d, k) => { const q = L.docks[k], fx = Math.sin(q.yaw), fz = -Math.cos(q.yaw); d.road = S.nearest(d.x, d.z, 40); d.slots = q.slots.map(([x, z], i) => { const p = at(x, z, q.yaw, { state: { light: 0 } }), b = at(x - fx * .82, z - fz * .82, q.yaw, { gone: hash(d.id, i) > .7 }); posts.push(p); bikes.push(b); return { p, b }; }); const n = d.slots.length; if (!d.slots.some(q => q.b.gone)) d.slots[n >> 1].b.gone = true; if (n > 1 && d.slots.every(q => q.b.gone)) d.slots[0].b.gone = false; if (q.sign) kio.push(at(...q.sign, q.yaw + Math.PI)); this.docks.push(d); });
    weather(this.dockPosts = await add('dock_point', posts, { near: 26, far: 190, maxNear: 60, maxFar: 700, farShadow: false })); this.dockBikes = await add('boris_bike', bikes, { near: 13, far: 190, maxNear: 26, maxFar: 420 }); await add('dock_terminal', kio, { near: 40, far: 300 }, .3);
    this.green = await new Greenery(this).build(say, this.main && say); this.parking = new Parking(S, this.scene, this.T); this.parking.lay(L.rows); await this.parking.build(f => this.still(f)); await say?.(); if (this.main) for (const [id, l] of Object.entries(L.things)) { await this.thing(id, l, say); await say(); } else await Promise.all(Object.entries(L.things).map(([id, l]) => this.thing(id, l.filter(q => Math.hypot(q.x - STEP[0], q.z - STEP[1]) > 1.9)))); for (const f of this.stills || []) if (CAT[f.id]?.meta.place) weather(f);
    this.clutter.add('notice', notices(L.street_lamp)); if (!this.main) await this.clutter.load(() => { say?.(); return rest(); });
  }
  async still(f) { const there = this.main?.stills.find(q => q.id === f.id); if (there) return this.join(there, f.list); f = await f.load(); if (f) { this.w.fleets.push(f); (this.stills ??= []).push(f); } return f; }
  /** Puts up all the copies of one placed model. */
  async thing(id, list, say) {
    const P = CAT[id]?.meta.place || KINDS[id]?.place, S = this.s; if (!P || !list.length) return null; const [w, d] = P.size || [.6, .6], big = Math.max(w, d), low = Math.min(w, d), r = P.solid === true || P.solid === undefined ? low / 2 : P.solid; let k = 0; for (const c of id) k = k * 31 + c.charCodeAt(0) & 65535; const deep = !P.flat && !P.up && P.at !== 'front' && low > .9;
    for (const [i, q] of list.entries()) { if (say && i % 500 === 499) await say(); q.id = i; if (P.fit) { q.top = q.y; q.scale = [1, q.y / P.fit, 1]; q.y = KERB; } // the layout keeps how tall it must be
      if (P.colors) q.color = P.colors[Math.floor(hash(i, k) * P.colors.length)]; if (P.scale) q.scale = P.scale[0] + (P.scale[1] - P.scale[0]) * hash(i, k + 1); q.phase = hash(i, k + 2) * 9; if (!KINDS[id] && !P.flat && !P.up && !P.fit && P.at !== 'bay') { q.lx = (hash(i, k + 3) - .5) * .022; q.lz = (hash(i, k + 4) - .5) * .022; } if (!r || P.flat || P.up || P.at === 'bay') continue; /* a bay is solid already */ if (P.posts) { for (const a of P.posts) S.post(q.x + Math.cos(q.yaw) * a, q.z + Math.sin(q.yaw) * a, r); continue; }
      const wide = (w >= d) === (P.face !== 'along'), c = Math.cos(q.yaw), s = Math.sin(q.yaw), n = Math.max(1, Math.round((big - r * 2) / r) + 1); for (let j = 0; j < n; j++) { const a = n === 1 ? 0 : (j / (n - 1) - .5) * (big - r * 2); S.post(q.x + (wide ? c : -s) * a, q.z + (wide ? s : c) * a, r); } if (deep) { const hw = (wide ? w : w) / 2, hd = d / 2, f = P.face === 'along' ? [hd, hw] : [hw, hd], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [q.x + c * a * f[0] - s * b * f[1], q.z + s * a * f[0] + c * b * f[1]]); for (let j = 0; j < 4; j++) S.wall(...C[j], ...C[(j + 1) % 4]); } } // big things are walls too, so that walkers go round them
    if (KINDS[id]) return this.clutter.add(id, list);
    const o = { near: 18, far: 90, maxNear: 14, maxFar: 90, farShadow: false, ...Object.fromEntries(['near', 'far', 'maxNear', 'maxFar', 'shadow', 'farShadow', 'dull'].filter(n => P[n] !== undefined).map(n => [n, P[n]])) }; if (P.moves) return this.w.add(id, list, o); return this.still(new Still(this.scene, id, list, o));
  }
  *edges(re) { const S = this.s; for (let e = 0; e < S.n; e++) if (S.name[e] && re.test(S.names[S.name[e] - 1])) yield e; }
  update(x, z, t, all) {
    this.green?.update(x, z, t, all); this.clutter?.update(x, z, all);
    const ph = lightState(0, t) + '' + lightState(1, t), moved = !this.last || Math.hypot(this.last[0] - x, this.last[1] - z) > 7 || this.all !== all; if (moved || ph !== this.phase) { this.phase = ph; this.signals(x, z, t, all); }
    { const d = VIEW.d, l = Math.hypot(d.x, d.z); if (l > .2 && (d.x * VIEW.x + d.z * VIEW.z) / l < .94) { VIEW.x = d.x / l; VIEW.z = d.z / l; for (const f of this.stills || []) f.dirty = true; if (this.clutter) this.clutter.dirty = true; } } // turned round: other things are in sight
    if (!moved) return; this.last = [x, z]; this.all = all;
    const L = [...this.lampGrid.near(x, z, 40)].filter(o => !o.bare).map(o => [o, (o.x - x) ** 2 + (o.z - z) ** 2]).sort((a, b) => a[1] - b[1]); this.pools.forEach((p, i) => { const o = L[i]?.[0]; p.on = !!o; if (o) p.set(o.x, 3.9, o.z); });
  }
  /** Before each drawing: where this camera sees the lamps. */
  shine(camera) { const night = U.uNight.value; this.pools.forEach((p, i) => { EYE.copy(p).applyMatrix4(camera.matrixWorldInverse).toArray(LIT.lLampP.value, i * 4); COL.copy(LAMP).multiplyScalar(p.on && night > .3 ? 26 * night : 0).toArray(LIT.lLampC.value, i * 4); }); }
  signals(x, z, t, all) { const D = this.D ??= new THREE.Object3D(), C = this.C ??= new THREE.Color(), m = this.lights; let n = 0; D.rotation.set(0, 0, 0); D.scale.setScalar(1); if (!all) for (const o of this.sigGrid.near(x, z, 340)) { if (Math.hypot(o.x - x, o.z - z) > 340 || n > 1790) continue; const st = lightState(greenGroup(o.raw), t); for (let i = 0; i < 3; i++) { const on = i === 0 ? st === 0 || st === 3 : i === 1 ? st === 1 || st === 3 : st === 2, k = on ? 2.6 : .045, c = [[1, .05, .03], [1, .5, .03], [.05, 1, .35]][i]; const h = 3.14 - i * .28, R = o.roll || 0; D.position.set(o.x + Math.sin(o.yaw) * .25 - R * Math.cos(o.yaw) * h, KERB + h, o.z - Math.cos(o.yaw) * .25 + ((o.pitch || 0) - R * Math.sin(o.yaw)) * h); D.updateMatrix(); m.setMatrixAt(n, D.matrix); m.setColorAt(n++, C.setRGB(c[0] * k, c[1] * k, c[2] * k)); } } m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
// 7 bytes a thing: centimetres east and south in 20 bits each, and 65536 steps of turning; heights go in front when they are not the kerb's
// at: the corner they are counted from, which a piece of the map further out moves
const X0 = 4800, Z0 = 3000; let AT = [-X0, -Z0]; const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
// Places in whole centimetres from AT, 20 bits each, so they come round again after 10,486 m: 10 km forwards from AT, the rest backwards. Nothing at all is all ones, the turning too: the one place that would look the same (1 cm before the corner both ways, at the last step of the turn) is stored a step less turned.
const cm = v => { v = Math.round(v * 100); if (!(v >= -48576 && v < 1e6)) throw new Error(`props.js: ${v / 100} m from the corner does not fit`); return v & 1048575; }, back = v => (v < 1e6 ? v : v - 1048576) / 100;
function squeeze(L) { const a = new Uint8Array(L.length * 7), ys = L.map(q => q?.top ?? q?.y ?? KERB), odd = ys.some(y => Math.abs(y - KERB) > .001); L.forEach((q, i) => { if (!q) return a.fill(255, i * 7, i * 7 + 7); const x = cm(q.x - AT[0]), z = cm(q.z - AT[1]), y = Math.round(q.yaw / 6.283185 * 65536) & 65535; a.set([x & 255, x >> 8 & 255, x >> 16 & 15 | (z & 15) << 4, z >> 4 & 255, z >> 12 & 255, y & 255, y >> 8], i * 7); if (x === 1048575 && z === x && y === 65535) a[i * 7 + 5] = 254; }); return odd ? [b64(a), ys.every(y => y === ys[0]) ? ys[0] : ys.map(y => Math.round(y * 100) / 100)] : b64(a); }
function loosen(p) { const [t, ys] = Array.isArray(p) ? p : [p, KERB], s = fromBase64(t), n = s.length / 7, c = i => s[i], out = new Array(n); for (let i = 0, o = 0; i < n; i++, o += 7) { const x = c(o) | c(o + 1) << 8 | (c(o + 2) & 15) << 16, z = c(o + 2) >> 4 | c(o + 3) << 4 | c(o + 4) << 12, y = c(o + 5) | c(o + 6) << 8; out[i] = x === 1048575 && z === x && y === 65535 ? null : { x: back(x) + AT[0], y: Array.isArray(ys) ? ys[i] : ys, z: back(z) + AT[1], yaw: y / 65536 * 6.283185, id: i, state: {} }; } return out; }
function gridOf(list) { const g = new Grid(48); for (const o of list) g.add(o, o.x, o.z, o.x, o.z); return g; }
