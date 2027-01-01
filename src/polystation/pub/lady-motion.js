// What the barmaid does. Her body stands, breathes, walks and looks about as everybody in the game does (src/people/pose.js); here is where she leans and looks, and where her hands go.
// Metres, seen from where she stands: +x is her right, +y up, -z over the bar to the customer. That is the room's (z, y, -x).
import * as THREE from 'three'; import { solve, stride } from '../../people/pose.js'; import { clamp, damp, hash } from '../../data.js'; import { POSE, GRIP } from './hand.js';
const { sin, cos, abs, min, max, exp, sign, hypot, atan2, PI } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), ease = t => (t = clamp(t, 0, 1)) * t * t * (t * (t * 6 - 15) + 10), UP = V(0, 1, 0);
/** Slow wandering between -1 and 1. */
const drift = (t, seed) => .6 * sin(t * .9 + seed * 1.7) + .4 * sin(t * .53 + seed * 4.1);
const TRAY = 1.108, EDGE = 1.47, EYES = 1.6, DOWN = [.45, -1, .25];
/** What a hand can be doing, for the right one: where its wrist is (out, up, ahead of her), where the fingers point and the palm faces, the fingers, and the elbow. */
const DOES = {
  bar: { p: [.23, 1.135, .34], f: [-.24, -.03, 1], n: [-.06, -1, -.03], pose: POSE.flat, elbow: [.45, -1, .9] },
  skim: { p: [.21, 1.175, .31], f: [-.2, -.03, 1], n: [-.06, -1, -.03], pose: POSE.flat, elbow: [.45, -1, .9] },
  hang: { p: [.24, .93, .04], f: [-.06, -1, .22], n: [-1, -.05, -.15], pose: POSE.loose, elbow: [.35, -.2, 1] },
  hip: { p: [.26, 1.05, .02], f: [-.5, -.45, .75], n: [-.85, .2, -.45], pose: POSE.loose, elbow: [1, -.1, .55] },
  wave: { p: [.29, 1.42, .2], f: [.12, 1, .1], n: [-.12, -.08, 1], pose: POSE.open, elbow: [.5, -1, .1] },
  say: { p: [.22, 1.17, .28], f: [.22, .25, 1], n: [-.75, .55, .1], pose: POSE.open, elbow: [.5, -1, .25] },
  hair: { p: [.17, 1.47, .06], f: [-.25, .86, -.15], n: [-1, -.12, -.2], pose: POSE.open, elbow: [.75, -.85, -.15] },
  under: { p: [.24, .78, .15], f: [-.1, -.98, .16], n: [-.6, -.14, -.78], pose: POSE.flat, elbow: [.45, -1, .9] },
  wipe: { p: [.13, 1.147, .35], f: [-.3, -.035, 1], n: [0, -1, -.035], pose: POSE.flat, elbow: [.7, -1, .25] },
};
/** Ways to stand when nobody wants anything: what each hand does, how far out, how far she leans. */
const STANDS = [['bar', 'bar', 0, .07], ['bar', 'bar', .08, .16], ['bar', 'hip', 0, .04], ['hip', 'bar', 0, .04], ['bar', 'bar', -.1, .09]], LASTS = { wave: 2.3, say: 1.7, hair: 2.4, wipe: 5.4 };
/** How quickly each part of her follows what she wants. */
const PACE = { lean: 5.2, twist: 5.5, ahead: 5.2, side: 3.2, sink: 9, turn: 5.5, look: 7, nod: 7, tilt: 4 };
const a = V(), b = V(), f = V(), n = V(), q = Q(), m = new THREE.Matrix4();

export class Motion {
  constructor(body) {
    this.body = body; this.size = EYES / body.eyes[0][1]; this.t = 0; this.count = 0; this.matrix = new THREE.Matrix4(); this.root = { at: V(), turn: 0 }; this.now = {}; this.want = {}; this.speed = {}; for (const k in PACE) this.now[k] = this.want[k] = this.speed[k] = 0;
    this.s = { ph: 0, v: 0, go: 0, seed: .4, scale: 1, gait: 1, sway: .8 }; this.cloth = { on: false, at: V(), turn: 0 }; this.stand = 0; this.shift = 5; this.gesture = ''; this.idle = 6; this.gaze = 'you'; this.stare = 3; this.nodding = this.amused = 0; this.room = V();
    this.hands = [-1, 1].map(side => ({ side, mode: '', k: 1, P: V(), q: Q(), elbow: V(), pose: new Float32Array(25), from: V(), turn: Q(), last: V(), speed: V() }));
  }
  chance() { return hash(++this.count, 7); }
  start(g) { this.gesture = g; this.at = 0; this.hand = this.stand === 2 ? 0 : this.stand === 3 ? 1 : +(this.chance() < .55); if (g === 'wipe' || g === 'wave') { this.hand = 1; this.stand = 0; } }

  /** p, you, job, talking: see Barmaid.update. out: the crowd's bones. */
  update(dt, p, you, job, talking, out) {
    dt = clamp(dt, 1e-4, .05); this.t += dt; const { t, s, want: W, now: N, speed, root } = this, gap = p.gap || 0, v = (p.z - (this.z ?? p.z)) / dt; this.z = p.z; if (p.want !== this.to) { this.to = p.want; this.way = abs(gap); }
    s.go = damp(s.go, abs(v) > .1 && abs(v) < 3 ? 1 : 0, 9, dt); const moving = s.go > .25 && abs(gap) > .1, modes = this.decide(dt, p, job, talking, moving); this.look(dt, p, you, job, talking);
    W.turn = abs(gap) < .02 ? 0 : -sign(gap) * (.25 + .85 * clamp(this.way - .3, 0, 1)) * clamp(abs(gap) * 3, 0, 1); W.twist += clamp((this.hands[0].last.z - this.hands[1].last.z) * .55, -.3, .3);
    for (const k in PACE) { const o = PACE[k], e = exp(-o * dt), x = N[k] - W[k], y = speed[k] + x * o; N[k] = W[k] + (x + y * dt) * e; speed[k] = (speed[k] - y * o * dt) * e; } // they come to rest without swinging past
    root.at.set(p.z + N.side, -N.sink, -p.x - N.ahead); root.turn = N.turn; this.matrix.compose(root.at, q.setFromAxisAngle(UP, N.turn), a.setScalar(this.size));
    const nod = this.nodding > 0 ? sin((this.nodding -= dt) / .42 * PI) ** 2 : 0; s.t = t; s.v = min(1.6, abs(v)); s.skew = v ? sign(v) * PI / 2 + N.turn : 0; s.ph = (s.ph + s.v * dt / stride(max(s.v, .4))) % 1; s.lean = N.lean; s.twist = N.twist; s.look = N.look - N.turn * .3 + (this.amused > 0 ? .05 * sin(t * 11) * min(1, this.amused) : 0); s.nod = N.nod + nod * this.deep; s.tilt = N.tilt; s.eye = clamp(this.eye - N.look, -.35, .35); s.eyeUp = clamp(N.nod - this.eyeDown, -.25, .15); solve(this.body, s, out);
    this.cloth.on = false; this.hands.forEach((h, i) => this.reach(h, modes[i], dt, p, job, moving)); if (!this.cloth.on && this.cloth.at.y > .9) { this.cloth.on = true; this.cloth.at.z += dt * .9; if (this.cloth.at.z > 1.55) this.cloth.at.y -= dt * 1.5; } // called away from wiping, she drops the towel behind the counter
  }
  /** What her body wants, and what each hand is to do. */
  decide(dt, p, job, talking, moving) {
    const W = this.want, { t } = this, busy = p.attend || talking > 0; if (p.cue) { const c = p.cue; p.cue = null; if (c === 'amused') this.amused = 2.8; else { this.nodding = c === 'bye' ? .84 : .42; this.deep = c === 'hello' ? -.05 : .09; } if ((c === 'hello' || c === 'bye') && !job) this.start('wave'); }
    this.amused -= dt; if (talking > 0 && p.speak !== this.said) { this.said = p.speak; if (!this.gesture && !job && this.chance() < .8) this.start('say'); } if (talking > .4 && this.nodding <= 0 && this.chance() < dt * 1.6) { this.nodding = .42; this.deep = .045; }
    W.lean = .07 + .012 * drift(t * .28, 2); W.ahead = .06; W.twist = .02 * drift(t * .22, 4); W.side = .012 * drift(t * .33, 1); W.sink = 0; W.tilt = .04 * drift(t * .19, 12) + (this.amused > 0 ? .09 : 0);
    if (moving) { this.gesture = ''; W.lean = .06; W.ahead = .03; return this.way < 1 ? ['skim', 'skim'] : ['hang', 'hang']; }
    if (job) {
      const S = job.side, post = job.kind === 'ride' && !(job.out > 0) /* there the wooden post is close by, and that hand stays at the lever */, on = job.hold ? job.kind === 'crisps' ? 'bag' : 'glass' : 'bar', other = job.lever || post ? 'lever' : 'bar'; this.gesture = ''; this.wide = -.02; W.lean = job.rest ? .08 : .1 + job.low * .26 + job.out * .31; W.ahead = .1 + job.low * .03 + job.out * .15; W.sink = .05 * job.low + .012 * job.out; W.side -= S * (.02 * job.low + .03 * job.out); W.twist += S * .1 * job.out; return S > 0 ? [other, on] : [on, other];
    }
    if (!this.gesture) { if ((this.shift -= dt) < 0) { this.stand = (this.stand + 1 + Math.floor(this.chance() * 4)) % (busy ? 2 : 5); this.shift = 6 + this.chance() * 9; } if ((this.idle -= dt) < 0) { this.idle = 6 + this.chance() * 9; if (!busy) this.start(this.chance() < .7 ? 'hair' : 'wipe'); } }
    const [l, r, wide, lean] = STANDS[this.stand], modes = [l, r], g = this.gesture; this.wide = wide; W.lean += lean - .07; if (g) { const k = (this.at += dt) / LASTS[g]; if (k > 1) this.gesture = ''; else if (g === 'wipe') { modes[1] = k < .17 || k > .84 ? 'under' : 'wipe'; W.lean = .19; W.ahead = .1; } else if (k < .75) modes[this.hand] = g; } return modes;
  }
  /** Moves one hand on: what is left of the way fades out, from the speed it had. */
  reach(h, mode, dt, p, job, moving) {
    const { side } = h, thing = GRIP[mode], does = DOES[mode]; if (mode === 'bar' && h.mode === 'bar' && h.k === 1 && (abs(h.z - p.z) > .14 || abs(h.wide - this.wide) > .03)) h.mode = ''; // a hand on the bar stays where it lies; it is picked up to be put elsewhere
    const fresh = h.mode !== mode; if (fresh) { h.from.copy(h.P); h.turn.copy(h.q); h.k = 0; h.z = p.want ?? p.z; h.wide = this.wide; h.held = !!GRIP[h.mode]; h.mode = mode; }
    if (thing) this.hold(h, mode, thing, job); else {
      const [x, y, z] = does.p, own = mode === 'bar' || mode === 'skim' || mode === 'wipe' || mode === 'under'; a.set(side * (x + (mode === 'bar' ? h.wide : 0)), y, -z); f.fromArray(does.f); n.fromArray(does.n); h.elbow.fromArray(does.elbow);
      if (mode === 'wave') f.x += .3 * sin(this.at * 13) * ease(this.at * 2 - .8); else if (mode === 'say') { a.y += .02 * sin(this.at * 5.2); f.y += .12 * sin(this.at * 5.2); } else if (mode === 'hang') a.z -= side * .12 * cos(this.s.ph * 2 * PI) * this.s.go; else if (mode === 'wipe') { const u = this.at * 3.75 - 3.4; a.x += .15 * sin(u * .31) - .045 * sin(u); a.z += .035 * cos(u); f.x -= .12 * sin(u); }
      if (own) { a.x += mode === 'bar' ? h.z : p.z; a.z -= p.x; } else a.applyAxisAngle(UP, this.now.turn).add(b.copy(this.root.at)); f.x *= side; f.z *= -1; n.x *= side; n.z *= -1; h.elbow.x *= side; this.lay(f, n, q);
    }
    if (fresh) { h.off = h.from.distanceTo(a); h.dur = thing ? mode === 'glass' ? job.fast : .6 : clamp(.35 + h.off * .7, .4, .85); if (h.last.lengthSq() === 0) { h.k = 1; h.from.copy(a); } }
    h.k = min(1, h.k + dt / h.dur); const e = ease(h.k), late = h.k ** 3 * (1 - h.k) ** 2 * 29; h.P.lerpVectors(h.from, a, e); { const rise = a.y - h.from.y, w = clamp((TRAY - min(a.y, h.from.y)) * 10, 0, 1), first = ease(h.k / .7) - e, then = ease((h.k - .3) / .7) - e; h.P.y += rise * w * (rise > 0 ? first : then); h.P.z += (a.z - h.from.z) * w * (rise > 0 ? then : first); } /* from below the bar it comes up first and then forward, and goes back the same way */ h.P.addScaledVector(h.speed, h.k * (1 - h.k) ** 3 * h.dur); h.q.slerpQuaternions(h.turn, q, e); if (thing || h.held) h.P.addScaledVector(b.set(0, 1, 0).applyQuaternion(h.q), .06 * (thing ? late : (1 - h.k) ** 3 * h.k ** 2 * 29)); // on to a thing, and off it, the way the palm faces
    // wrist, knuckles and finger tips stay above the bar, and come up behind it before they go over its edge
    let up = 0; b.set(-1, 0, 0).applyQuaternion(h.q); for (const l of [0, .1, .19]) { const back = max(0, h.P.z + b.z * l - EDGE + .02); up = max(up, TRAY + .022 - back * back * 20 - h.P.y - b.y * l); } h.lift = damp(h.lift || 0, thing ? up * (1 - e) : up, 22, dt); h.P.y += h.lift;
    if (h.k === 1) h.speed.set(0, 0, 0); if (fresh || h.k === 1) h.speed.copy(h.P).sub(h.last).divideScalar(dt).clampLength(0, 1.5); h.last.copy(h.P);
    const pose = thing ? h.k > .55 ? thing.pose : POSE.open : does.pose; for (let i = 0; i < 25; i++) h.pose[i] = damp(h.pose[i], pose[i] + (!thing && i < 16 && i % 4 === 1 ? .05 * drift(this.t, i + side) : 0), 14, dt);
    if (mode === 'wipe' || mode === 'under' && this.at / LASTS.wipe > .12 && this.gesture) { const c = this.cloth; c.on = true; b.set(-1, 0, 0).applyQuaternion(h.q); c.turn = atan2(-b.x, -b.z); c.at.copy(h.P).addScaledVector(b, .1); c.at.y = max(c.at.z < EDGE + .09 ? TRAY + .004 : 0, c.at.y - .03); }
  }
  lay(f, n, out) { f.normalize(); n.addScaledVector(f, -n.dot(f)).normalize(); return out.setFromRotationMatrix(m.makeBasis(b.copy(f).negate(), n.negate(), f.cross(n).negate())); }
  /** Where the hand goes round what the bar has her hold: a glass, the bag, or a lever pulled by j.la. */
  hold(h, mode, { at, q: grip }, j) {
    const { side } = h, lever = mode === 'lever', lean = lever ? 0 : j.tilt * j.side; if (lever) b.set(0, cos(j.la), sin(j.la)); else b.set(-sin(lean), cos(lean) * cos(j.nod), cos(lean) * sin(j.nod)); const stands = h.stands ??= Q(); stands.setFromUnitVectors(UP, b).multiply(q.setFromAxisAngle(UP, -side * (lever ? 0 : mode === 'glass' ? .5 : 0)));
    f.set(-1, 0, 0).applyQuaternion(grip); n.set(0, -1, 0).applyQuaternion(grip); f.x *= side; n.x *= side; a.copy(at); a.x *= side; if (lever) { a.addScaledVector(UP, j.lh); }
    a.applyQuaternion(stands); f.applyQuaternion(stands); n.applyQuaternion(stands); if (lever) a.add(b.set(j.lz, j.ly, -j.lx)); else a.add(b.set(j.z, j.y, -j.x)); h.elbow.set(side * DOWN[0], DOWN[1], DOWN[2]); this.lay(f, n, q);
  }
  /** What she looks at: now you, now the room, or what she is doing. Her eyes go first, her head after them and not all the way. */
  look(dt, p, you, job, talking) {
    const ex = p.x + .16, near = hypot(you.x - ex, you.z - p.z) < 5.5 && you.x > ex; let to = this.gaze, part = .85; this.stare -= dt;
    if (job) to = job.watch; else if (this.s.go > .3 && abs(p.gap) > .3) to = 'way'; else if (this.gesture === 'wipe' && this.at % 2.6 < 1.7) to = 'hand'; else if (near && (p.attend || talking > 0 || this.amused > 0)) to = 'you'; else if (this.stare < 0 || !['you', 'room', 'down'].includes(to)) { to = near && to !== 'you' ? 'you' : this.chance() < .25 ? 'down' : 'room'; this.stare = to === 'you' ? 3 + this.chance() * 4.5 : 1 + this.chance() * 2.5; this.room.set(.2 + this.chance(), 1.3 + this.chance() * .25, -.4 - this.chance() * 6); } if (to === 'you' && !near) to = 'room';
    if (to === 'you') a.copy(you); else if (to === 'glass') { a.set(job.x, job.y + .1, job.z); part = .62; } else if (to === 'lever') { a.set(job.lx, job.ly + job.lh, job.lz); part = .6; } else if (to === 'hand') { const h = this.hands[1].last; a.set(-h.z + .1, h.y, h.x); part = .6; } else if (to === 'way') { a.set(p.x + .75, 1.42, p.z + sign(p.gap) * 1.1); part = this.way < 1 ? .4 : .8; } else if (to === 'down') { a.set(p.x + .5, 1.12, p.z); part = .5; } else a.copy(this.room);
    this.gaze = to; const ahead = max(.35, a.x - ex), yaw = clamp(-atan2(a.z - p.z, ahead), -1.15, 1.15), down = clamp(atan2(EYES - .03 - a.y, hypot(ahead, a.z - p.z)), -.4, .8); this.eye = damp(this.eye ?? yaw, yaw, 26, dt); this.eyeDown = damp(this.eyeDown ?? down, down, 26, dt); this.want.look = yaw * part + .03 * drift(this.t * .4, 7); this.want.nod = down * part + .015 * drift(this.t * .37, 9);
  }
}
