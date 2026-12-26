// The small physics world round the people who are down: the ground, walls, posts, cars and the bike near them, and the way from the game's bones to the ragdoll's and back.
// Its axes are the game's; only the origin moves, so that numbers stay small. Game people face -z when their yaw is 0 and yaw grows to the right; ragdolls face +z and theirs grows to the left.
import { add, clamp, cross, dot, len, mul, qconj, qmul, qrot, qyaw, sub, toQ, toM } from './math.js';
import { THROUGH, WALL, World } from './world.js';
import { I, makeRig, skinOf } from './rig.js';
import { HIP, fitClips, readClips } from './clips.js';
import { Ragdoll } from './ragdoll.js';
import { startFall } from './fall.js';
import { startBalance } from './balance.js';

const DT = 1 / 240,
  STEPS = 10, // at most, for one picture: below 24 a second falls run in slow motion rather than stall the game
  TILE = 6,
  CELL = 0.5,
  TALL = 3, // walls
  THICK = 0.08,
  KG = [58, 92];
const UPRIGHT = 0.9; // seconds of standing still before somebody walks on
// rows of a 3x4 matrix, 12 numbers, as in people/pose.js
const times = (a, b, o = new Float64Array(12)) => {
  for (let r = 0; r < 12; r += 4)
    for (let c = 0; c < 4; c++) o[r + c] = a[r] * b[c] + a[r + 1] * b[c + 4] + a[r + 2] * b[c + 8] + (c === 3 ? a[r + 3] : 0);
  return o;
};
const inverse = (m) => {
  const [a, b, c, x, d, e, f, y, g, h, i, z] = m,
    A = e * i - f * h,
    B = f * g - d * i,
    C = d * h - e * g,
    k = 1 / (a * A + b * B + c * C),
    o = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, 0, B * k, (a * i - c * g) * k, (c * d - a * f) * k, 0, C * k, (b * g - a * h) * k, (a * e - b * d) * k, 0];
  for (let r = 0; r < 12; r += 4) o[r + 3] = -(o[r] * x + o[r + 1] * y + o[r + 2] * z);
  return o;
};
/** From a person's own space (as solve() leaves it) to the game's, as the crowd's shader does it. */
const stand = (p, x, z) => {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw),
    w = p.scale * p.wide;
  return [c * w, 0, -s * w, x, 0, p.scale, 0, p.y, s * w, 0, c * w, z];
};
const holder = (i) => (i > 27 ? I.head : i === 22 || i === 26 || i === 27 ? I.handR : I.handL);

export class Falls {
  /** J: the Jolt module; clips: getups.json; streets: surface(), solid, side() and posts are used; most: how many people at once; cast: every body in the crowd, made ready one a picture while nobody is down. */
  constructor(J, clips, streets, { most = 4, kerb = 0.12, cast = [] } = {}) {
    this.w = new World(J, { dt: DT });
    this.clips = readClips(clips);
    this.s = streets;
    this.most = most;
    this.kerb = kerb;
    this.cast = [...cast];
    this.L = [];
    this.rigs = new Map();
    this.o = [0, 0];
    this.left = 0;
    this.tiles = new Map();
    this.sides = new Map();
    this.held = new Set();
    this.movers = new Map();
    this.floor = null;
    this.things = [];
    this.thump = 0;
    this.n = 0;
  }
  get full() {
    return this.L.length - this.L.filter((F) => F.how).length >= this.most;
  }
  /** Lets somebody go. bones: their row of 12 numbers a bone, as drawn last. Returns the fall, or null when there is no room.
   * how: { v: [x, y, z], spin: [x, y, z] } for somebody who is thrown: they fly with that speed and turn, do not try to stay on their feet, are quick to get up, and always have room. */
  start(p, bones, how = null) {
    if (!how && this.full) return null;
    if (!this.L.length && this.floor) this.sweep();
    if (!this.L.length) this.o = [Math.round(p.x), Math.round(p.z)];
    const b = p.body,
      wide = p.scale * p.wide,
      key = `${b.id} ${wide.toFixed(3)} ${p.scale.toFixed(3)}`;
    let q = this.rigs.get(key);
    if (!q) {
      if (this.rigs.size > 24) this.rigs.clear();
      const tall = (b.H * p.scale) / 1.75,
        rig = makeRig(b, (b.skin ||= skinOf(b.raw || b)), { mass: clamp(72 * tall * tall, ...KG), wide, tall: p.scale });
      this.rigs.set(key, (q = { rig, clips: fitClips(this.clips, rig.joint[0][1] / HIP) }));
    }
    const { rig, clips } = q,
      x = p.x - this.o[0],
      z = p.z - this.o[1],
      yaw = Math.PI - p.yaw,
      M = stand(p, x, z);
    this.ground(x, z);
    const d = new Ragdoll(this.w, rig, clips, { seed: 1 + ((p.n * 7919 + (p.uid ? p.turn : this.n++) * 31) /* the same in every rider's game */ % 9973), pos: [x, p.y, z], yaw }),
      turn = [0, Math.sin(-p.yaw / 2), 0, Math.cos(p.yaw / 2)],
      half = [0, 1, 0, 0]; // half a turn: the game's rest pose looks the other way
    const g = rig.fix.map((f, i) => qmul(qmul(qmul(turn, toQ(bones, i * 12)), half), qconj(f))),
      J0 = b.J[0],
      B0 = [0, 4, 8].map((r) => bones[r] * J0[0] + bones[r + 1] * J0[1] + bones[r + 2] * J0[2] + bones[r + 3]),
      root = [0, 4, 8].map((r) => M[r] * B0[0] + M[r + 1] * B0[1] + M[r + 2] * B0[2] + M[r + 3]);
    d.poseTo({ root, g });
    d._setKin(false);
    const v = mul([Math.sin(p.yaw), 0, -Math.cos(p.yaw)], p.v || 0);
    for (const e of d.b) e.setVel(v, [0, 0, 0]);
    d.read();
    d.lastPose = d.localPose();
    if (how) {
      for (const e of d.b) e.setVel(add(how.v, cross(how.spin, sub(e.c, d.com))), how.spin);
      d.read();
      startFall(d, 'air');
    } else startBalance(d);
    d.alarm = 1;
    const F = { p, d, rig, how, t: 0, still: 0, held: [], m: Array.from({ length: 22 }, () => new Float64Array(12)) };
    this.bones(F);
    // whatever hangs on a hand or the head keeps its place there
    for (let i = 22; i < bones.length / 12; i++) F.held.push(times(inverse(F.m[holder(i)]), times(M, bones.subarray(i * 12, i * 12 + 12))));
    this.L.push(F);
    return F;
  }
  /** Where every bone of the game's body is now. */
  bones(F) {
    const { d, rig, p } = F,
      J = p.body.J,
      W = [-rig.wide, rig.tall, -rig.wide];
    for (let i = 0; i < 22; i++) {
      const m = toM(qmul(d.b[i].q, rig.fix[i]), F.m[i]),
        P = d.b[i].p,
        j = J[i];
      for (let r = 0; r < 3; r++) {
        const o = r * 4;
        for (let c = 0; c < 3; c++) m[o + c] *= W[c];
        m[o + 3] = P[r] - (m[o] * j[0] + m[o + 1] * j[1] + m[o + 2] * j[2]);
      }
    }
  }
  /** Writes a row of bones measured from x, y, z, to be placed there with yaw 0 and size 1. */
  draw(F, x, y, z, out) {
    this.bones(F);
    const at = [x - this.o[0], y, z - this.o[1]],
      put = (m, o) => {
        for (let k = 0; k < 12; k++) out[o + k] = m[k];
        for (let r = 0; r < 3; r++) out[o + r * 4 + 3] -= at[r];
      };
    for (let i = 0; i < 22; i++) put(F.m[i], i * 12);
    F.held.forEach((h, k) => put(times(F.m[holder(22 + k)], h), (22 + k) * 12));
  }
  /** The same bones in the person's own space, once they stand at p again: what the walk starts from. */
  own(F) {
    const p = F.p,
      A = inverse(stand(p, p.x - this.o[0], p.z - this.o[1])),
      out = new Float32Array((22 + F.held.length) * 12);
    this.bones(F);
    for (let i = 0; i < 22; i++) out.set(times(A, F.m[i]), i * 12);
    F.held.forEach((h, k) => out.set(times(A, times(F.m[holder(22 + k)], h)), (22 + k) * 12));
    return out;
  }
  /** Moves everybody on. bike: { x, z, f: [x, z], v } or null; cars: { x, z, B: [x, z, dx, dz, half length, half width] }; others: more bikes, { id, x, z, f }, or cars, with half their length and width as hl and hw. */
  update(dt, bike, cars = [], others = []) {
    this.thump = 0;
    if (!this.L.length) {
      if (this.floor) this.sweep();
      const b = this.cast.pop();
      if (b) {
        b.skin ||= skinOf(b.raw);
        b.raw.v = null; // nobody needs its points again
      }
      return;
    }
    const near = (x, z, r) => this.L.some((F) => Math.hypot(F.p.x - x, F.p.z - z) < r),
      seen = new Set();
    if (bike && near(bike.x, bike.z, 8)) {
      seen.add('bike');
      this.mover('bike', [bike.x, bike.z, bike.f[0], bike.f[1], 0.86, 0.17], 0.12, 1.45);
    }
    for (const o of others)
      if (near(o.x, o.z, 8)) {
        const k = 'rider ' + o.id;
        seen.add(k);
        this.mover(k, [o.x, o.z, o.f[0], o.f[1], o.hl || 0.86, o.hw || 0.17], o.hl ? 0.22 : 0.12, 1.45, 0, (o.hl ? 20 : 12) * Math.min(dt, STEPS * DT)); // they ride on while this game stutters: without a limit the next push would be that of a train
      }
    for (const v of cars)
      if (v.B && near(v.x, v.z, 14)) {
        seen.add(v);
        this.mover(v, v.B, 0.22, v.B[4] > 3.5 ? 3 : 1.5, v.B[4] > 1.4 && v.B[4] < 2.5 ? 0.88 : 0);
      }
    for (const [k, m] of this.movers)
      if (!seen.has(k)) {
        this.w.remove(m.b);
        this.movers.delete(k);
      }
    for (const F of this.L) this.ground(F.d.com[0], F.d.com[2]);
    for (const T of this.things) this.ground(T.b.p[0], T.b.p[2]);
    this.left = Math.min(this.left + dt, STEPS * DT);
    const n = Math.floor(this.left / DT);
    this.left -= n * DT;
    for (let i = 1; i <= n; i++) {
      for (const m of this.movers.values()) m.b.moveTo(add(m.a, mul(sub(m.z, m.a), i / n)), m.q);
      for (const F of this.L) F.d.update();
      this.w.step();
    }
    if (n) for (const m of this.movers.values()) m.a = m.z;
    for (const F of this.L) {
      if (this.sides.size) this.loosen(F);
      const d = F.d,
        up = d.mode === 'anim';
      F.t += dt;
      if (F.how) {
        // the rider lies for less long, and squirms off a kerb for less long, than people do
        if (d.mode === 'ground') {
          d.gs.down = Math.min(d.gs.down, 0.2);
          d.gs.slid ??= 3;
        }
        if (d.mode === 'getup' && d.gu !== F.gu) (F.gu = d.gu).base *= 1.8;
      }
      d.read();
      for (const e of d.events) if (e.v > 1.6 && e.part <= I.head && e.other.fixed) this.thump = Math.max(this.thump, F.p.felled && bike ? e.v / (1 + Math.hypot(F.p.x - bike.x, F.p.z - bike.z) / 6) : e.v); // softer from afar if another rider did it
      d.events.length = 0;
      const c = up ? d.animRoot.p : d.b[0].p;
      F.p.x = c[0] + this.o[0];
      F.p.z = c[2] + this.o[1];
      F.up = up ? d.modeT : 0;
      F.low = d.b[0].p[1] < 0.55 * d.rig.joint[0][1];
      F.done = up && d.modeT > UPRIGHT;
      F.yaw = Math.PI - d.animRoot.yaw;
      F.lost = !c.every(Number.isFinite) || c[1] < -3;
    }
    for (const T of this.things) this.where(T);
  }
  /** Whatever of F is behind a wall, seen from the hips, may come back through it. A foot can be inside a wall when somebody is hit beside it, or be pressed through, and then the wall would hold it for good. */
  loosen(F) {
    const hip = F.d.b[0].read().p;
    F.d.b.forEach((e, i) => {
      if (!i) return;
      const end = add(e.read().p, qrot(e.q, F.rig.parts[i].end)),
        to = sub(end, hip),
        far = len(to),
        w = this.w.ray(hip, mul(to, 1 / far), far, true),
        out = !!w && (e.out || dot(sub(w.p, end), w.n) > THICK);
      if (out !== !!e.out) e.layer((e.out = out) ? THROUGH : 2);
    });
  }
  /** Something loose near somebody who falls: it flies, slides and comes to rest until the last of them is up, or until drop(). shape: as in world.js, round the origin of what is drawn; at: { x, y, z, q }. */
  loose(shape, at, v, spin, kg) {
    const T = { ...at, knock: 0 };
    T.b = this.w.add({ shape, pos: [at.x - this.o[0], at.y, at.z - this.o[1]], q: at.q, motion: 'dynamic', layer: 3, mass: kg, friction: 0.45, restitution: 0.15, angDamp: 0.4, ccd: true, maxW: 14 });
    T.b.read();
    T.b.setVel(v, spin);
    T.b.onHit = (o, _, s) => (T.knock = Math.max(T.knock, Math.abs(s)));
    this.things.push(T);
    return T;
  }
  /** Takes a loose thing away again, for instance once somebody rides it. */
  drop(T) {
    const i = this.things.indexOf(T);
    if (i < 0) return;
    this.things.splice(i, 1);
    this.w.remove(T.b);
  }
  where(T) {
    const { p, q, v } = T.b.read();
    T.x = p[0] + this.o[0];
    T.y = p[1];
    T.z = p[2] + this.o[1];
    T.q = q;
    T.v = v;
  }
  /** Is this spot of the ground under, or within r of, any part of F? */
  over(F, x, z, r) {
    return F.d.b.some((e) => Math.hypot(e.p[0] + this.o[0] - x, e.p[2] + this.o[1] - z) < r);
  }
  end(F) {
    const i = this.L.indexOf(F);
    if (i < 0) return;
    this.L.splice(i, 1);
    F.d.dispose();
  }
  /** Something that moves by itself and pushes people: a box with its bottom at y0 and its top at y1; with a hood, its two ends are only that high, so that people go over them; most: how far it may go at once. */
  mover(k, [x, z, dx, dz, h, w], y0, y1, hood, most = 0) {
    const to = [x - this.o[0], (y0 + y1) / 2, z - this.o[1]],
      q = qyaw(Math.atan2(dx, dz));
    const mid = (y0 + y1) / 2,
      box = (half, pos) => ({ type: 'box', half, r: 0.05, pos }),
      shape = hood ? { type: 'compound', parts: [box([w, (hood - y0) / 2, h], [0, (hood + y0) / 2 - mid, 0]), box([w * 0.86, (y1 - hood) / 2, h * 0.5], [0, (y1 + hood) / 2 - mid, 0])] } : box([w, (y1 - y0) / 2, h]);
    let m = this.movers.get(k);
    if (m && len(sub(to, m.z)) > 3) {
      this.w.remove(m.b);
      m = null;
    } // it was put somewhere else
    if (!m) this.movers.set(k, (m = { b: this.w.add({ shape, pos: to, q, motion: 'kinematic', layer: 1, friction: 0.4 }), a: to, z: to, q }));
    const far = most && len(sub(to, m.a));
    m.z = far > most ? add(m.a, mul(sub(to, m.a), most / far)) : to;
    m.q = q;
  }
  /** Sees to it that there is ground, and whatever stands on it, round this place. */
  ground(x, z) {
    this.floor ||= this.w.add({ shape: { type: 'box', half: [400, 0.5, 400] }, pos: [0, -0.5, 0], motion: 'static', friction: 0.75 });
    const a = Math.floor(x / TILE),
      b = Math.floor(z / TILE);
    if (this.here === a + ',' + b) return;
    this.here = a + ',' + b;
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) if (!this.tiles.has(i + ',' + j)) this.tiles.set(i + ',' + j, this.tile(i, j));
  }
  tile(i, j) {
    const S = this.s,
      [ox, oz] = this.o,
      n = TILE / CELL,
      X = i * TILE,
      Z = j * TILE,
      k = this.kerb,
      B = [],
      box = (half, pos, q, friction = 0.75, layer = 0) => B.push(this.w.add({ shape: { type: 'box', half }, pos, q, motion: 'static', layer, friction })),
      up = new Uint8Array(n * n);
    for (let c = 0; c < n * n; c++) up[c] = S.surface(ox + X + ((c % n) + 0.5) * CELL, oz + Z + (Math.floor(c / n) + 0.5) * CELL) === 0 ? 0 : 1;
    // pavement: as few boxes as will cover it
    for (let c = 0; c < n * n; c++) {
      if (!up[c]) continue;
      const x = c % n,
        z = Math.floor(c / n);
      let w = 1,
        h = 1;
      while (x + w < n && up[c + w]) w++;
      const row = (r) => {
        for (let e = 0; e < w; e++) if (!up[r * n + x + e]) return false;
        return true;
      };
      while (z + h < n && row(z + h)) h++;
      for (let r = z; r < z + h; r++) up.fill(0, r * n + x, r * n + x + w);
      box([(w * CELL) / 2, (k + 0.3) / 2, (h * CELL) / 2], [X + (x + w / 2) * CELL, (k - 0.3) / 2, Z + (z + h / 2) * CELL]);
    }
    const mx = X + TILE / 2,
      mz = Z + TILE / 2,
      r = TILE * 0.71;
    for (const s of S.solid.near(ox + mx, oz + mz, r)) {
      if (this.sides.has(s)) continue;
      const w = S.side(s),
        dx = w[2] - w[0],
        dz = w[3] - w[1],
        L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      this.sides.set(s, 1);
      box([THICK / 2, TALL / 2, L / 2], [(w[0] + w[2]) / 2 - ox, TALL / 2, (w[1] + w[3]) / 2 - oz], qyaw(Math.atan2(dx, dz)), 0.6, WALL);
    }
    const posts = S.postData; // x, z, radius
    for (const i of S.posts.near(ox + mx, oz + mz, r)) {
      if (this.sides.has(~i)) continue; // walls and posts are both numbered from 0
      if (this.held.has(i)) continue;
      this.sides.set(~i, 1);
      B.push(this.w.add({ shape: { type: 'cylinder', h: 0.6, r: Math.max(0.04, posts[i + 2]) }, pos: [posts[i] - ox, 0.6, posts[i + 1] - oz], motion: 'static', friction: 0.6 }));
    }
    return B;
  }
  /** Posts came, numbered from young on, or went (live.js), perhaps beside somebody who is down: the ground there is laid afresh before the next step, and what sleeps on it wakes. Those that came down on somebody are held back until nobody is down. */
  relay(young) {
    if (!this.floor) return;
    const { posts, postData: D } = this.s;
    for (const p of [...this.L.map(F => F.d.com), ...this.things.map(T => T.b.p)]) {
      const x = p[0] + this.o[0],
        z = p[2] + this.o[1];
      for (const i of posts.near(x, z, 3)) if (i >= young && Math.hypot(D[i] - x, D[i + 1] - z) < D[i + 2] + 1) this.held.add(i); // it would press them into the road
    }
    for (const L of this.tiles.values()) for (const b of L) this.w.remove(b);
    this.tiles.clear();
    this.sides.clear();
    this.here = null;
    for (const b of [...this.things.map(T => T.b), ...this.L.flatMap(F => F.d.b)]) this.w.bi.ActivateBody(b.id);
  }
  /** Nobody is down: the ground goes, and the next fall may be anywhere. */
  sweep() {
    for (const L of this.tiles.values()) for (const b of L) this.w.remove(b);
    for (const m of this.movers.values()) this.w.remove(m.b);
    for (const T of this.things) this.w.remove(T.b);
    this.things.length = 0;
    this.w.remove(this.floor);
    this.tiles.clear();
    this.sides.clear();
    this.movers.clear();
    this.floor = this.here = null;
    this.held.clear();
    this.left = 0;
  }
  clear() {
    for (const F of [...this.L]) this.end(F);
    if (this.floor) this.sweep();
  }
}
