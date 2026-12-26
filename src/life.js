// Birds, dogs, foxes, soldiers, buskers and boats: everyone in London who is not in a hurry.
import { hash, project, damp, angleTo, U, clamp } from './data.js';
import { KERB, WATER } from './ground.js';
import { Fleet, has } from './world.js';
import { strides } from './models/red_fox.js';
import { Grid } from './streets.js';
import { Air } from './air.js';
const R = Math.PI / 180, P = (lat, lon, deg = 0, o = {}) => { const [x, z] = project(lat, lon); return { x, y: KERB, z, yaw: deg * R, state: {}, phase: hash(x * 10 | 0, z * 10 | 0) * 9, ...o }; };

// flocks: where, how many
const FLOCKS = [[51.50788, -.1279, 26], [51.50768, -.12845, 18], [51.51012, -.13455, 12], [51.5120, -.1232, 14], [51.5139, -.0998, 16], [51.5136, -.0893, 10], [51.50185, -.1413, 12], [51.5051, -.1165, 14], [51.5160, -.1165, 12], [51.5193, -.1269, 14], [51.5055, -.0899, 12], [51.5085, -.0784, 12], [51.5007, -.1262, 12], [51.5202, -.1284, 12], [51.5152, -.1322, 12], [51.5196, -.1019, 10], [51.5082, -.0967, 12], [51.4969, -.1385, 10], [51.5095, -.1455, 12], [51.5030, -.1195, 12], [51.4924, -.1575, 14], [51.4945, -.1738, 12], [51.4967, -.1746, 14], [51.5006, -.1774, 12], [51.4866, -.1595, 10], [51.4833, -.1712, 10], [51.4901, -.1398, 10], [51.4912, -.1270, 12]];
// posts: model -> where they stand and which way they look
export const POSTS = {
  kings_guard: [[51.50146, -.14128, 60], [51.50126, -.14146, 60], [51.50164, -.14108, 60], [51.50109, -.14162, 60], [51.50463, -.13776, 0], [51.50468, -.13756, 0], [51.50815, -.0768, 200]],
  life_guard: [[51.504773, -.126697, 78], [51.504910, -.126742, 78]],
  beefeater: [[51.50842, -.07795, 270], [51.50838, -.0779, 250], [51.50795, -.0774, 200], [51.50735, -.0768, 180]],
  bobby: [[51.50318, -.12638, 90], [51.50065, -.1259, 300], [51.50145, -.1397, 60], [51.51005, -.1342, 180], [51.50785, -.1289, 120], [51.5143, -.0985, 200], [51.5130, -.0875, 90], [51.5087, -.0765, 300]],
  busker: [[51.5121, -.1231, 260], [51.51017, -.13425, 200], [51.50635, -.1155, 300], [51.5079, -.0988, 0], [51.50845, -.12825, 180], [51.5117, -.1287, 160], [51.5036, -.1192, 270], [51.5132, -.1313, 90]],
  tourist: [[51.5009, -.1239, 250], [51.50075, -.1236, 260], [51.50155, -.1402, 235], [51.50178, -.1399, 240], [51.50795, -.12765, 180], [51.50745, -.1281, 0], [51.5101, -.1347, 90], [51.5140, -.1001, 80], [51.5058, -.0757, 180], [51.5084, -.0772, 120], [51.5033, -.1190, 300], [51.5190, -.1268, 0], [51.5122, -.1236, 90], [51.5047, -.1262, 270], [51.5062, -.0757, 170]],
  sentry_box: [[51.50147, -.14134, 60], [51.50127, -.14152, 60], [51.50165, -.14114, 60], [51.5011, -.14168, 60], [51.50461, -.13776, 0]],
  raven: [[51.50803, -.0768, 90], [51.50798, -.0766, 40], [51.50776, -.0763, 0], [51.5079, -.07755, 300], [51.5084, -.0776, 200], [51.50745, -.0772, 160]],
  chelsea_pensioner: [[51.488446, -.157531, 320], [51.488440, -.157555, 300], [51.486965, -.159909, 315], [51.487269, -.160564, 224], [51.489096, -.156496, 313], [51.492311, -.158295, 188], [51.489886, -.162486, 134]],
  pelican: [[51.50262, -.1318, 200], [51.50257, -.1319, 170], [51.50305, -.1310, 150], [51.50245, -.1328, 180], [51.50238, -.1335, 30]],
};
const ROUTE = [[51.4814, -.1760], [51.4817, -.1700], [51.4824, -.1640], [51.4834, -.1580], [51.4842, -.1520], [51.4847, -.1470], [51.4848, -.1420], [51.4847, -.1370], [51.4851, -.1320], [51.4862, -.1282], [51.4880, -.1256], [51.4905, -.1241], [51.4935, -.1234], [51.4962, -.1229], [51.4992, -.1226], [51.5008, -.12215], [51.5030, -.1214], [51.5050, -.1207], [51.5066, -.1197], [51.5078, -.1183], [51.5088, -.1163], [51.5094, -.1136], [51.5097, -.1105], [51.5097, -.1070], [51.5096, -.1035], [51.5096, -.0995], [51.5093, -.0960], [51.5086, -.0925], [51.5079, -.0880], [51.50755, -.0840], [51.50705, -.0800], [51.5058, -.0762], [51.5050, -.0725]].map(q => project(...q));
const along = (L, s) => { for (let i = 0; i < L.length - 1; i++) { const dx = L[i + 1][0] - L[i][0], dz = L[i + 1][1] - L[i][1], d = Math.hypot(dx, dz); if (s <= d || i === L.length - 2) { const t = clamp(s / d, 0, 1); return [L[i][0] + dx * t, L[i][1] + dz * t, dx / d, dz / d]; } s -= d; } }, total = L => L.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - L[i][0], q[1] - L[i][1]), 0);

// Metres down the river. The bridges stand 2 to 5 m above the water, a river bus is 9 m tall and the barge's mast 25 m, so each boat keeps to one stretch between two bridges:
// Hungerford to Westminster, Waterloo to Blackfriars, the Pool of London, Westminster to Lambeth, and along Battersea Park. The barge sails off the Tower.
const REACH = [[5128, 5676], [6088, 6924], [8152, 8640], [4416, 5088], [672, 1832]], SAILS = [8820, 130], TURN = 24, ROOM = 46; // room for a whole boat to swing round before the bridge
/** Where a boat is after u metres of its round: down on the right-hand side, about, and back up on the other. */
function round([a, z], u) { a += ROOM; z -= ROOM; const L = z - a, T = Math.PI * TURN; u %= 2 * (L + T); let s, off, f = 1, r = 0; const about = u >= L && u < L + T || u >= 2 * L + T; if (u < L) { s = a + u; off = TURN; } else if (u < L + T) { const k = (u - L) / TURN; s = z + Math.sin(k) * TURN; off = Math.cos(k) * TURN; f = Math.cos(k); r = -Math.sin(k); } else if (u < 2 * L + T) { s = z - (u - L - T); off = -TURN; f = -1; } else { const k = (u - 2 * L - T) / TURN; s = a - Math.sin(k) * TURN; off = -Math.cos(k) * TURN; f = -Math.cos(k); r = Math.sin(k); }
  const p = along(ROUTE, s), g = along(ROUTE, s - 25), h = along(ROUTE, s + 25), l = Math.hypot(h[0] - g[0], h[1] - g[1]) || 1, q = [p[0], p[1], (h[0] - g[0]) / l, (h[1] - g[1]) / l]; /* bends taken gently */ return { x: q[0] - q[3] * off, z: q[1] + q[2] * off, yaw: Math.atan2(q[2] * f - q[3] * r, -(q[3] * f + q[2] * r)), about, lap: 2 * (L + T) }; }
function land(b) {
  b.f = 0;
  b.x = b.home[0];
  b.z = b.home[1];
  b.y = KERB;
}

export class Life {
  #local;
  constructor(scene, streets, world, props) { this.s = streets; this.w = world; this.scene = scene; this.props = props; this.live = []; this.birds = []; this.k = 1; this.rl = total(ROUTE); this.route = ROUTE; this.along = along; }
  async fleet(id, list, o) { if (!has(id)) return null; const f = await new Fleet(this.scene, id, list, { live: true, maxFar: 0, ...o }).load(); if (f) this.live.push(f); return f; }
  async build(say) {
    const S = this.s; for (const [id, L] of Object.entries(POSTS)) { const list = L.map(q => P(...q)); for (const o of list) if (!['pelican', 'raven'].includes(id)) S.post(o.x, o.z, id === 'life_guard' ? .9 : .3); await this.w.add(id, list, { near: 60, far: 200, maxNear: 14, maxFar: 20 }); say?.(); }
    // a guard change that never quite ends: nine men in three files on the forecourt
    this.march = []; const sq = [P(51.50172, -.14085), P(51.50100, -.14150)]; for (let i = 0; i < 9; i++) this.march.push({ x: 0, y: KERB, z: 0, yaw: 0, state: { speed: 1.1 }, phase: 0, i, a: sq[0], b: sq[1] }); await this.fleet('kings_guard', this.march, { near: 60, far: 220, maxNear: 9, maxFar: 9 });
    // pigeons
    FLOCKS.forEach(([lat, lon, n], f) => { const [x, z] = project(lat, lon), hop = { x, z, up: 0, t: 0 }; for (let i = 0; i < n; i++) { const a = hash(f, i) * 6.283, r = Math.sqrt(hash(i, f + 50)) * 5.5, o = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }; this.birds.push({ hop, ox: o.x, oz: o.z, x: o.x, y: KERB, z: o.z, yaw: hash(i, f) * 6.283, phase: hash(i, 9) * 8, state: { fly: 0 }, f: 0, i, fl: f, home: [o.x, o.z] }); } });
    this.birds.push(...this.scavengers(this.props, S));
    // Index by home, in draw order. Cover the larger of the 130 m
    // animation range and the film’s 176 m draw distance, plus the walk
    // around home (about 1.4 m) and a 13 m flight.
    this.flocks = new Grid(128);
    for (const b of this.birds) this.flocks.add(b, b.x - 200, b.z - 200, b.x + 200, b.z + 200);
    await this.fleet('pigeon', this.birds, { near: 34, far: 110, maxNear: 60, maxFar: 90, farShadow: false }); say?.();
    // swans on the lakes, squirrels under the park trees, gulls over the river
    const ponds = this.props.ponds || [], lakes = []; for (const q of [[51.50245, -.1345], [51.5029, -.1322], [51.5023, -.1364], [51.5027, -.1335]]) { const [x, z] = project(...q); lakes.push({ x, z }); } this.swans = lakes.flatMap((q, k) => [0, 1].map(i => ({ cx: q.x + i * 5, cz: q.z + i * 2, x: q.x, y: -.45, z: q.z, yaw: 0, phase: k * 3 + i, state: { speed: 1 } }))); await this.fleet('swan', this.swans, { near: 70, far: 200, maxNear: 8, maxFar: 8 });
    const nuts = this.props.K.tree.filter(o => o.id % 9 === 0 && !S.nearest(o.x, o.z, 16, 6)).slice(0, 260).map(o => ({ x: o.x + .9, y: KERB, z: o.z + .5, yaw: o.id, phase: o.id, state: {} })); await this.w.add('squirrel', nuts, { near: 22, far: 22, maxFar: 0, maxNear: 10 }); this.nuts = nuts;
    this.gulls = Array.from({ length: 14 }, (_, i) => { const [x, z] = along(ROUTE, this.rl * (i + .5) / 14); return { cx: x, cz: z, x, y: 9, z, yaw: 0, phase: i * 1.7, state: { fly: 1 }, r: 16 + hash(i, 1) * 22, h: 5 + hash(i, 2) * 9, w: (.16 + hash(i, 3) * .1) * (i & 1 ? 1 : -1) }; }); await this.fleet('gull', this.gulls, { near: 110, far: 110, maxNear: 6 }); say?.();
    // boats keep to the river between bridges, and turn at the ends
    this.boats = REACH.map((r, i) => ({ r, s: 90 + i * 170, v: 6.2, x: 0, y: WATER, z: 0, yaw: 0, state: { speed: 1 }, phase: i * 3 })); await this.fleet('river_bus', this.boats, { near: 260, far: 1500, maxNear: 2, maxFar: 4 }); this.barge = [0].map(() => ({ x: 0, y: WATER, z: 0, yaw: 0, state: {}, phase: 1, s: 0 })); await this.fleet('sailing_barge', this.barge, { near: 300, far: 1600, maxNear: 1, maxFar: 1 });
    this.narrow = [P(51.50655, -.0718, 100, { y: WATER + 4.75 }), P(51.5063, -.0722, 190, { y: WATER + 4.75 })]; await this.w.add('narrowboat', this.narrow, { near: 160, far: 700, maxNear: 2, maxFar: 4 }); say?.();
    // dogs and foxes that share the pavement with you
    this.strays = []; this.fox = []; this.dogs = []; await this.fleet('red_fox', this.fox, { near: 70, far: 71, maxNear: 2 }); await this.fleet('corgi', this.dogs, { near: 70, far: 71, maxNear: 5 }); this.air = new Air(this.scene, this.props); return this;
  }
  /** Three or four pigeons wherever rubbish is waiting on the kerb: they know the timetable. Counted before a landmark has its ground cleared, or birds would move all over London. */
  scavengers({ whole, bare }, S) {
    const out = [], things = whole.things || {}; (things.bin_bags || []).forEach((q, i) => { if (hash(i, 61) > .16 || bare(q.x, q.z)) return; const n = 2 + Math.floor(hash(i, 62) * 4); for (let j = 0; j < n; j++) { const a = q.yaw + 1.7 + hash(i, j + 63) * 2.9, r = .95 + hash(j, i + 64) * .9, x = q.x + Math.sin(a) * r, z = q.z - Math.cos(a) * r; out.push({ hop: q, ox: x, oz: z, x, y: KERB, z, yaw: hash(i, j) * 6.283, phase: hash(j, i) * 8, state: { fly: 0 }, f: 0, i: i * 5 + j, fl: 90 + i, home: [x, z] }); } });
    const T = S.g.tile, tiled = L => L.map((q, i) => [q, i, Math.floor(q.x / T) * 1e4 + Math.floor(q.z / T)]).sort((a, b) => a[2] - b[2] || a[1] - b[1]); /* tile by tile, or the ground map is drawn anew for every one */ [['waste', .026, 300], ['bistro', .026, 500]].forEach(([id, p, s]) => tiled(things[id] || []).forEach(([q, i]) => { if (hash(i, s) > p || bare(q.x, q.z)) return; const n = 2 + Math.floor(hash(i, s + 1) * 5); for (let j = 0; j < n; j++) { const a = q.yaw + 1.2 + hash(i, s + 3 + j) * 3.9, r = 1.1 + hash(j, i + s) * 1.3, x = q.x + Math.sin(a) * r, z = q.z - Math.cos(a) * r; { const k = S.nearest(x, z, 16, 6); if (k && k.d < S.w[k.e] / 2 + .15) continue; } out.push({ hop: q, ox: x, oz: z, x, y: KERB, z, yaw: hash(i, j) * 6.283, phase: hash(j, i) * 8, state: { fly: 0 }, f: 0, i: i * 5 + j, fl: s + i, home: [x, z] }); } })); return out;
  }
  /** What lives in another piece of the map: its Props P and Streets S. widen() takes it in. */
  *apart(P, S) { const birds = this.scavengers(P, S), flocks = new Grid(128); yield; for (const b of birds) flocks.add(b, b.x - 200, b.z - 200, b.x + 200, b.z + 200); yield; return { birds, flocks, air: Air.maps(P) }; }
  widen(q) { this.birds.push(...q.birds); this.flocks.join(q.flocks); this.air.widen(q.air); }
  stray(list, x, z, n, speed, near = 16) {
    if (list.length < n) { const a = hash(this.k++, 5) * 6.283, r = near + hash(this.k++, 6) * 40, q = this.s.nearest(x + Math.cos(a) * r, z + Math.sin(a) * r, 20, 6); if (q && this.s.len[q.e] > 18) { const w = this.s.w[q.e] / 2 + 1.1, sd = this.k & 1 ? 1 : -1, o = { e: q.e, s: q.s, dir: hash(this.k, 7) < .5 ? 1 : -1, sd, w, sp: speed, x: q.x - q.dz * w * sd, y: KERB, z: q.z + q.dx * w * sd, yaw: 0, phase: this.k % 7, state: { speed, stride: 0 } }; if (this.s.surface(o.x, o.z) >= 1 && !this.s.resolve({ x: o.x, z: o.z }, .4)) list.push(o); } }
  }
  walk(list, dt, x, z, B) { for (let i = list.length - 1; i >= 0; i--) { const o = list[i], d = Math.hypot(o.x - x, o.z - z); if (d > 75) { list.splice(i, 1); continue; } const scared = d < 5 && B > 2, sp = o.state.speed = damp(o.state.speed, scared ? o.sp * 2.4 : Math.sin(this.t * .23 + o.phase * 3) > .75 ? 0 : o.sp, 4, dt), L = this.s.len[o.e]; o.state.stride += strides(sp) * dt; /* a fox that takes fright steps faster from here on, not from the start */ o.s += o.dir * sp * dt; if (o.s < .5 || o.s > L - .5) { o.s = clamp(o.s, .5, L - .5); o.dir *= -1; } const q = this.s.at(o.e, o.s), T = { x: q.x - q.dz * o.w * o.sd, z: q.z + q.dx * o.w * o.sd }; this.s.resolve(T, .35); for (let k = 0; k < 3 && this.s.bumpPosts(T, .42); k++); /* round bags, bins and bikes */ o.x = damp(o.x, T.x, 4, dt); o.z = damp(o.z, T.z, 4, dt); if (sp > .15) o.yaw += angleTo(o.yaw, Math.atan2(q.dx * o.dir, -q.dz * o.dir)) * Math.min(1, dt * 5); } }
  update(dt, x, z, t, high, speed) {
    this.t = t; this.air?.update(dt, x, z, high); const night = U.uNight.value; if (!high) { if (night > .4) { this.stray(this.fox, x, z, 1, 1.7, 22); this.stray(this.dogs, x, z, 1, 1.3); } else { this.fox.length = 0; this.stray(this.dogs, x, z, 4, 1.3); } this.walk(this.fox, dt, x, z, speed); this.walk(this.dogs, dt, x, z, speed); }
    // pigeons lift off when a bike comes at them, circle, and settle again
    const birds = this.flocks.cell(x, z) || [];
    // On crossing a cell boundary (or teleporting), settle birds left in flight.
    if (this.#local && this.#local !== birds) {
      for (const b of this.#local) if (b.f && !birds.includes(b)) land(b);
    }
    this.#local = birds;
    this.flap = 0; for (const b of birds) { const d = Math.hypot(b.x - x, b.z - z); if (d > 130) { if (b.f) land(b); continue; } if (!b.f && !high && d < 4.2 && speed > 1.2) { b.f = 5 + hash(b.i, 4) * 3.5; b.T = b.f; b.away = Math.atan2(b.z - z, b.x - x) + (hash(b.i, 8) - .5) * 1.2; b.fx = b.x; b.fz = b.z; }
      if (b.f) { b.f = Math.max(0, b.f - dt); const u = 1 - b.f / b.T, up = Math.sin(Math.PI * Math.min(1, u)) , r = Math.sin(Math.PI * u) * 13, a = b.away + u * 2.2, px = b.x, pz = b.z, k = u > .6 ? (u - .6) / .4 : 0, tx = b.fx + Math.cos(a) * r, tz = b.fz + Math.sin(a) * r; b.x = tx + (b.home[0] - tx) * k * k; b.z = tz + (b.home[1] - tz) * k * k; b.y = KERB + up * (4.5 + b.i % 5 * .7); if (dt && Math.hypot(b.x - px, b.z - pz) > .003) b.yaw = Math.atan2(b.x - px, -(b.z - pz)); b.state.fly = damp(b.state.fly, b.f > .25 ? 1 : 0, 9, dt); if (d < 30) this.flap = Math.max(this.flap, b.state.fly * (1 - d / 30)); if (!b.f) b.y = KERB; }
      else { b.state.fly = damp(b.state.fly, 0, 8, dt); const w = Math.sin(t * .4 + b.phase * 5); if (w > .3) { b.x += Math.sin(b.yaw) * .22 * dt; b.z -= Math.cos(b.yaw) * .22 * dt; } if (Math.hypot(b.x - b.home[0], b.z - b.home[1]) > 1.4) b.yaw = Math.atan2(b.home[0] - b.x, -(b.home[1] - b.z)); else b.yaw += Math.sin(t * .7 + b.phase) * dt * .5; } }
    for (const o of this.swans) { const a = t * .07 + o.phase; o.x = o.cx + Math.cos(a) * 5; o.z = o.cz + Math.sin(a) * 3.4; o.yaw = Math.atan2(-Math.sin(a) * 5, -Math.cos(a) * 3.4); }
    for (const g of this.gulls) { const a = t * g.w + g.phase * 4; g.x = g.cx + Math.cos(a) * g.r; g.z = g.cz + Math.sin(a) * g.r; g.y = g.h + Math.sin(t * .5 + g.phase) * 1.5; g.yaw = Math.atan2(-Math.sin(a) * g.w, -Math.cos(a) * g.w); g.roll = g.w > 0 ? -.3 : .3; }
    for (const b of this.boats) { const q = round(b.r, b.s); b.v = damp(b.v, q.about ? 3 : 6.2, .5, dt); b.s = (b.s + b.v * dt) % q.lap; b.x = q.x; b.z = q.z; b.yaw = b.first ? b.yaw + angleTo(b.yaw, q.yaw) * Math.min(1, dt * 1.5) : q.yaw; b.first = 1; b.y = WATER + Math.sin(t * .8 + b.phase) * .06; b.roll = Math.sin(t * .6 + b.phase) * .012; }
    if (this.barge[0]) { const b = this.barge[0], q = along(ROUTE, SAILS[0] + Math.sin(t * .012) * SAILS[1]), c = Math.cos(t * .012) > 0 ? 1 : -1; b.x = q[0]; b.z = q[1]; const y = Math.atan2(q[2] * c, -q[3] * c); b.yaw = b.first ? b.yaw + angleTo(b.yaw, y) * Math.min(1, dt * .25) : y; b.first = 1; b.roll = .04 + Math.sin(t * .7) * .02; }
    { const L = Math.hypot(this.march[0].b.x - this.march[0].a.x, this.march[0].b.z - this.march[0].a.z), s = (t * .95) % (L * 2), back = s > L, u = (back ? 2 * L - s : s) / L, A = this.march[0].a, Z = this.march[0].b, dx = (Z.x - A.x) / L * (back ? -1 : 1), dz = (Z.z - A.z) / L * (back ? -1 : 1); for (const m of this.march) { const r = Math.floor(m.i / 3) - 1, c = m.i % 3 - 1; m.x = A.x + (Z.x - A.x) * u - dx * r * 1.5 - dz * c * 1.1; m.z = A.z + (Z.z - A.z) * u - dz * r * 1.5 + dx * c * 1.1; m.yaw = Math.atan2(dx, -dz); } }
    for (const f of this.live) { f.place(x, z, high, f.list === this.birds ? birds : f.list); f.draw(t); }
  }
}
