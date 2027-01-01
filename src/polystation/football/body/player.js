// One footballer: takes what the match says about a player and turns it into a pose. Never moves the player.
import { Quaternion, Vector3 } from 'three';
import { ARM, CHEST, FOOT, FORE, HAND_REACH, HEAD, HIP_Y, SOLE, THIGH, TOE_X } from './rig.js';
import { N, X, Z, blend, clamp, damp, hump, lerp, place, places, reach, roll, smooth, tip, turnBy, turns, twist, wrap } from './maths.js';
import { joint } from './load.js';
import { Gait } from './gait.js';
import { Feet } from './feet.js';
import { choose, rise } from './acts.js';
import { finish, plan } from './party.js';
import { Reactions } from './react.js';
import { Effort } from './effort.js';
import { Cloth } from './cloth.js';
import { Spring } from './springs.js';

const BALL_R = .11, UPPER_ARM = .3, G = 9.81;
const JUMP = 1.2; // m in one frame: the player was put somewhere else, so nothing is smoothed
const TAKE = .09, TAKE_LOW = .17, GIVE = .2, GIVE_DOWN = .55, JOIN = .2; // s for the old pose to fade: into an act, out of one, out of one on the ground, from one part of a celebration to the next
const SLIDE_UP = .3; // s of the get-up that follows a slide, spent on the end of the same clip
const RISE_TIME = .7; // s to get up when the match lets a player lie
const LEAN_RUN = .8, LEAN_TURN = .84, MAX_LEAN = .48, LEAN_FWD = .31, LEAN_BACK = .34; // share of the angle that would balance the push; rad
const WHOLE = .62, TRUNK = .55; // shares of the lean taken by the whole body and, on top, by the back: a whole body that leans further drags its feet
const HIPS_IN = .5, HIPS_KICK = .2; // m the hips go in for every rad of lean, and less with a foot on its way to the ball, which would fall short
const SWAY = [2.7, .46, .56]; // swings a second, damping and most (rad) of that lean, so that a stop goes past upright and comes back
const LOOK_YAW = 1.2, LOOK_UP = .45, LOOK_DOWN = .75, LOOK_FAST = 11; // rad, rad, rad, 1/s
const STRIKE_IN = .1, STRIKE_OUT = .13, STRIKE_MAX = .7, MISS_MAX = 1.3; // s before and after contact while the foot is drawn to the ball; m it may be drawn; m, further off it is let go
const TOUCH = BALL_R + .035, MEET_MAX = .8; // m from the ball's middle to the line through the shoe when they meet; a ball further off is not chased
const SHOE = new Vector3(-.03 - TOE_X, SOLE - .052, 0), SHOE_LONG = .21; // the back end of that line seen from the ball of the foot; m
const LEAD = .22; // m a landing foot is set ahead in a turn or a burst
const PALM = .105; // m from the ball's middle to each palm
const READY = .24, READY_WIDE = .7, GRAB = 32; // s before the ball comes that a keeper's hands go to it; m wide of him at most; 1/s, how fast they close on it
const TRUNK_TURN = 3.6; // rad/s that the hips or the chest may tip or twist at most on the way up from the ground
const STOOP_DROP = .3, STOOP_HIPS = .55, STOOP_BACK = .4; // m, rad, rad
const TRAP_IN = .08; // s for the foot to come to a ball being trapped: the match has it under control at once, and it stays there
const HIP_SPEED = 2.4, HIP_STOOP = 3.3, HIP_FALL = 4.2; // m/s the hips move up or down at most: on the feet; bending for a low ball; thrown to the ground
const HUNCH = .22; // rad a spent player stoops
const PUSHED = 1.4, SETTLED = .7; // m/s from which a dancing man has to run, and below which he dances on
const DANGER = [13, 6.5], READY_DROP = .1, READY_BOUNCE = .045, BOUNCE = 16.96; // m from the ball to a keeper where he starts to get ready and is fully so; m; m; rad/s
const TURF = { from: .75, for: .62, every: 1.9 }; // s: when a beaten man kicks the ground, how long it takes, and again
const STRETCH = { side: .3, back: .16, leg: .5 }; // rad more reach in a dive
const ROOM = 1.15, ROOM_FULL = .8, SHOULDER_IN = .04; // m between two men where leaning into each other starts to be held back, and where only a nudge is left; rad
const SHOTS = /shoot|finesse|volley/, HAND = new Vector3(0, -HAND_REACH, 0), NONE = new Quaternion();
const V = new Vector3(), V2 = new Vector3(), S = new Quaternion();
const fall = t => (1 - t) ** 2 * (1 + 2 * t); // fades with no kink at either end
const sided = s => s ? 1 : -1; // z of the right (1) or left (0) limb

export class Player {
  constructor(data, skin, scale, seed, others = [], shared = {}) {
    Object.assign(this, { data, skin, seed, others, shared }); // others: every player on the pitch, himself too; shared: who shot last
    this.show = new Reactions(data); this.effort = new Effort(); this.cloth = new Cloth(); this.gait = new Gait(data); this.feet = new Feet(); this.leanF = new Spring(...SWAY); this.leanR = new Spring(...SWAY);
    this.where = { x: 0, z: 0, yaw: 0, c: 1, s: 0, scale }; this.id = -1; this.goal = { how: 'plain', star: -1, n: 0 }; this.way = {}; this.time = seed * 1.7; this.breath = seed; this.lastY = this.done = this.vx = this.vz = this.yawLook = this.pitchLook = 0; this.look = 1; this.jumped = true;
    this.q = turns(); this.last = turns(); this.off = turns(); this.W = turns(); this.P = places(); this.push = new Vector3(); this.lean = new Vector3(); this.ball = new Vector3(); // the last three as he sees them
    this.aim = [0, 1].map(() => Object.assign(new Vector3(), { w: 0 })); this.act = { seq: -1, over: true, miss: new Vector3() };
  }
  /** A step on the pitch as he sees it: x ahead, z to his right. */
  seen(o, x, z) { const { c, s } = this.where; o.x = x * c + z * s; o.z = z * c - x * s; return o; }

  /** What just happened anywhere on the pitch. See juice.js. */
  moment(m) {
    if (this.id < 0) return; const w = this.where, E = this.effort, mine = m.id === this.id, hurt = m.on === this.id;
    if (m.name === 'goal') this.goal = { how: m.how, star: m.how === 'own' ? -1 : m.id, n: this.goal.n + 1 };
    if ((m.name === 'shot' || m.name === 'thunder') && mine) E.shot(this.act.seq, m.name === 'thunder', m.size);
    if (m.name === 'kickoff' || m.name === 'golden') this.done = 0; if (m.name === 'over') this.done = m.team === this.team ? 1 : -1;
    const o = m.name === 'crunch' && (mine || hurt) && this.others.find(b => b.id === (mine ? m.on : m.id)); if (o) { this.seen(V.set(0, 0, 0), o.where.x - w.x, o.where.z - w.z).normalize().multiplyScalar(mine ? 1 : -1); E.hit(V.x, V.z, m.size, mine); } // one drops his shoulder, the other is thrown the way it came
    if ((m.name === 'skinned' || m.name === 'nutmeg') && hurt) E.hit(-.25, this.seed & 1 ? .6 : -.6, m.size * .6);
    this.show.on(m, this, Math.hypot(m.x - w.x, m.z - w.z), this.seed, this.shared.shooter);
  }

  /** state is optional: with it a man coils while his shot is held, and a keeper knows about danger before the ball is near. */
  update(dt, p, ball, state = null) {
    this.id = p.id; this.team = p.team; this.keeper = !!p.keeper; const w = this.where, b = this.ball, A = this.act, E = this.effort, q = this.q;
    if (this.jumped || Math.hypot(p.x - w.x, p.z - w.z) > JUMP) this.settle(p); w.x = p.x; w.z = p.z; w.yaw = p.yaw; w.c = Math.cos(p.yaw); w.s = Math.sin(p.yaw); this.time += dt;
    if (dt > 0) { this.ax = damp(this.ax, clamp((p.vx - this.vx) / dt, -30, 30), 14, dt); this.az = damp(this.az, clamp((p.vz - this.vz) / dt, -30, 30), 14, dt); this.vx = p.vx; this.vz = p.vz; }
    this.seen(b, (ball.x - p.x) / w.scale, (ball.z - p.z) / w.scale).y = ball.y / w.scale; const push = this.seen(this.push, this.ax, this.az), speed = this.seen(V2.set(0, 0, 0), p.vx, p.vz).clone(), v = speed.length();
    this.follow(dt, p, v, ball); if (this.gait.amount < .04 && v > .12) this.gait.phase = speed.z > 0 ? .02 : .52; this.gait.update(dt, speed.x, speed.z); // one foot pushes and the other leaves the ground

    let plants = this.pose(); const on = A.over ? null : A.spec, loose = !!on?.loose; if (p.keeper) this.stoop(dt, p, ball, on); this.fade(dt); if (p.keeper) this.alert(dt, p, ball, on, v, state);
    const shows = this.show.lay(q, dt, !!on, on && A.free, ball.owner === p.id); if (this.done && !on && !this.show.clip && v < 4) this.show.play(this.done > 0 ? 'applaud' : 'hips', { time: 2.6, wait: .15 });
    this.breathe(dt, 1 - p.stamina, on); E.step(dt, on ? A : null, !on && state?.charge && state.controlled === p.id && SHOTS.test(state.charge.kind ?? 'shoot') ? .3 + .7 * state.charge.power : 0); E.swing(q);
    this.tilt(dt, loose); if (on?.path) this[on.path](A, b, hump(A.t / A.dur)); else this.aim[0].w = this.aim[1].w = 0; if (E.air > .012) plants = 0;
    this.P[0].copy(this.lean).multiplyScalar(WHOLE * lerp(HIPS_KICK, HIPS_IN, E.steady)); this.P[0].y = HIP_Y + this.y + E.air + E.dip.x * E.steady;
    this.watch(dt, b, on, shows > .3); place(q, this.W, this.P); this.face(on); E.nod(dt, push, this.W);
    if (!on?.path) this.strike(p, b, ball, on, v);

    const run = this.gait.amount > .3, T = run ? this.gait.sweep / Math.max(v, 1) : 0, L = clamp(T * T * .27, 0, .02), lead = V2.set(clamp(this.ax * L, -LEAD, LEAD), 0, clamp(this.az * L, -LEAD, LEAD)); // where a turn or a burst will carry the body over the standing foot
    this.feet.solve(dt, this.W, this.P, w, plants, !run && !loose && (!on || !!on.arms || !!on.path), this.aim, lead, run && !on ? this.gait.u : null, loose);
    this.hands(dt, p, ball, b, on); if (dt > 0) this.cloth.step(dt, this.W, this.P, push, speed); this.skin.write(this.W, this.P, this.feet.toe, this.cloth);
  }
  settle(p) {
    this.vx = p.vx; this.vz = p.vz; this.offT = 1; this.lies = this.ax = this.az = this.ready = this.hold = this.bend = 0; Object.assign(this.act, { seq: -1, over: true }); this.jumped = true;
    this.feet.reset(); for (const s of [this.leanF, this.leanR, this.effort, this.cloth]) s.still(); this.show.clear(); this.gait.phase = this.seed * .37 % 1;
  }

  // What to play --------------------------------------------------------------------
  follow(dt, p, v, ball) {
    const A = this.act, a = p.act, S = A.spec;
    if (a) {
      if (a.seq !== A.seq || a.name !== A.name || a.t + A.shift < A.t - .1) this.start(p, a, v, this.ball.z + this.seen(V, ball.vx, ball.vz).z * Math.max(0, a.contact - a.t));
      A.t = a.t + A.shift; A.own = false; if (A.free && !A.over) this.carryOn(a, p, v); const { fit, path, follow, strike } = A.spec, past = A.t - A.contact;
      if (!fit && !path && !(A.free && follow > 5) && (past > follow || strike && past > .17 && v > 2.2)) this.stop();
      return;
    }
    A.seq = -1; if (A.over) return;
    if (A.own) { A.t += dt; if (A.t >= A.dur || v > 2.5) this.stop(); }
    else if (S.lies && v < 1.5) { this.play(rise(S.lies), { name: 'rise', flip: 0, t: 0, shift: 0, contact: .16, dur: RISE_TIME, own: true, free: false }); this.keep(.3); } else this.stop();
  }
  /** From the run of a celebration to its finish; and a man who is pushed while he dances runs on, arms still going. */
  carryOn(a, p, v) {
    const A = this.act, W = this.way; if (A.spec !== W.end && finish(W, p, a.t, v)) { this.keep(JOIN); this.play(W.end, { shift: -a.t, t: 0, contact: 0, pushed: false }); }
    if (A.spec.free && (A.pushed ? v < SETTLED : v > PUSHED)) { A.pushed = !A.pushed; this.keep(JOIN); }
  }
  start(p, a, v, side) {
    const A = this.act, { name, seq, dur, dir } = a; if (SHOTS.test(name)) this.shared.shooter = this.id;
    if (name === 'getup' && A.name === 'slide' && !A.over) { Object.assign(A, { shift: A.slid, seq, name }); return; } // the slide's own clip gets up again
    const free = name === 'celebrate' || name === 'dejected'; if (free) this.way = plan(name, p, this.goal, this.seed); const S = free ? this.way.run : choose(a, v, this.lies, Math.abs(side)), clip = this.data.acts[S.clip];
    const foot = +(a.foot === 'right'), left = dir < 0, across = /90|45|Side/.test(S.clip), own = clip?.foot >= 0; // mirrored for the foot, or for the side where the clip goes to one
    const flip = !clip ? 0 : clip.side ? +((clip.side < 0) !== left) : across ? +left : own && S.strike ? +(clip.foot !== foot) : 0;
    this.play(S, { seq, name, dir, free, flip, foot: own && (S.strike || across) ? clip.foot ^ flip : foot, contact: name === 'trap' ? Math.max(a.contact, TRAP_IN) : free && clip.hit === 0 ? 0 : a.contact, dur: dur + (name === 'slide' ? SLIDE_UP : 0), slid: dur, shift: 0, set: false, pushed: v > PUSHED });
    this.keep(free ? this.lies ? .5 : JOIN : name === 'getup' || name === 'fall' || S.hands ? TAKE_LOW : TAKE); this.lies = 0;
  }
  play(spec, how) {
    const A = Object.assign(this.act, how, { spec, over: false, clip: this.data.acts[spec.clip] }), C = A.clip, r = this.data.rate; if (!C) return; // before, after: how fast the clip runs on either side of contact
    A.before = clamp((C.hit - (spec.strike && !spec.fit ? C.wind : 0)) / r / Math.max(.02, A.contact), .9, spec.hands ? 1.3 : spec.fit ? 2.6 : 2); A.after = spec.fit ? clamp((C.n - 1 - C.hit) / r / Math.max(.05, A.dur - A.contact), .7, 2.4) : 1.1;
  }
  stop() { const A = this.act, { lies, loose } = A.spec; if (A.over) return; this.lies = lies ?? 0; A.over = true; this.keep(lies || loose ? GIVE_DOWN : GIVE); }
  /** The next pose starts from the last one shown; the gap between them then fades. */
  keep(time) { if (this.jumped) return; this.offFor = time; this.offT = -1; }

  /** Fills q and y, and tells which feet stand. */
  pose() {
    const { act: A, q, gait } = this, C = A.clip, { u } = gait, plants = gait.amount > .3 ? (u[0] < .49) | (u[1] < .49) << 1 : 3; for (let j = 0; j < N; j++) q[j].copy(gait.q[j]); this.y = gait.y; this.jumped = false; if (A.over || !C) return plants;
    const x = A.t * this.data.rate, f = clamp(C.cycle ? x * (.93 + this.seed % 4 * .045) % (C.n - 1) : C.cycle === 0 ? x : C.hit + (A.t - A.contact) * this.data.rate * (A.t < A.contact ? A.before : A.after), 0, C.n - 1);
    const arms = A.spec.arms || A.free && A.spec.free && A.pushed; for (let j = arms && (gait.amount > .3 || A.free) ? 1 : 0; j < (arms ? 7 : N); j++) joint(q[j], C, f, A.flip, j);
    if (arms) return plants; const i = Math.floor(f); this.y = lerp(C.y[i], C.y[Math.min(i + 1, C.n - 1)], f - i); const stand = C.plants[Math.round(f)]; return A.spec.loose ? 0 : A.flip ? (stand & 1) << 1 | stand >> 1 : stand;
  }
  /** A keeper is already bending when a low ball arrives, so the catch does not have to start from upright. */
  stoop(dt, p, ball, on) {
    const b = this.bend = on ? 0 : damp(this.bend, this.expect(p, ball) * smooth(.8, .3, ball.y), 25, dt); this.y -= STOOP_DROP * b; tip(this.q[0], -STOOP_HIPS * b); tip(this.q[CHEST], -STOOP_BACK * b);
  }
  fade(dt) {
    const { q, off, last, act: A } = this;
    if (this.offT < 0) { q.forEach((a, j) => { off[j].copy(a).invert().multiply(last[j]).normalize(); }); this.offY = this.lastY - this.y; this.offT = 0; }
    if (this.offT < 1) { this.offT = Math.min(1, this.offT + dt / this.offFor); const k = fall(this.offT); for (let j = 0; j < N; j++) q[j].multiply(blend(S, NONE, off[j], k)); this.y += this.offY * k; }
    const { spec, free } = A, most = (A.over ? HIP_SPEED : spec.loose || free ? HIP_FALL : spec.hands ? HIP_STOOP : HIP_SPEED) * dt; this.y = clamp(this.y, this.lastY - most, this.lastY + most);
    if (A.over ? this.offFor === GIVE_DOWN && this.offT < 1 && !free : A.own || A.name === 'getup') for (const j of [0, CHEST]) q[j].copy(last[j].rotateTowards(q[j], TRUNK_TURN * dt)); // no trunk swings round faster than a person can
    for (let j = 0; j < N; j++) last[j].copy(q[j]); this.lastY = this.y;
  }

  // Life on top ------------------------------------------------------------------------
  breathe(dt, tired, on) {
    const q = this.q, chest = q[CHEST], b = Math.sin(this.breath += dt * lerp(1.5, 5.6, tired)) * (.012 + tired * .06) * (on ? .3 : 1); tip(chest, b - (on ? 0 : tired * HUNCH)); tip(q[HEAD], tired * HUNCH * .5 - b * .7);
    ARM.forEach((a, s) => { roll(q[a], -sided(s) * (b * 1.5 + .02)); tip(q[FORE[s]], b); });
    const still = on ? 0 : 1 - this.gait.amount, w = this.time * .55 + this.seed, sway = (Math.sin(w) + .4 * Math.sin(w * 2.3)) * still; roll(q[0], -sway * .02); roll(chest, sway * .025); twist(chest, Math.sin(w * .7) * .05 * still);
  }
  tilt(dt, loose) {
    const { push, lean } = this; if (loose) lean.set(0, 0, 0); else lean.set(clamp(Math.atan(push.x / G) * LEAN_RUN, -LEAN_BACK, LEAN_FWD), 0, clamp(Math.atan(push.z / G) * LEAN_TURN, -MAX_LEAN, MAX_LEAN));
    this.giveRoom(lean); lean.set(this.leanF.step(dt, lean.x), 0, this.leanR.step(dt, lean.z)); this.giveRoom(lean);
    const l = lean.length(); if (l > 1e-4) { V.set(lean.z / l, 0, -lean.x / l); turnBy(this.q[0], V, l * WHOLE); turnBy(this.q[CHEST], V, l * TRUNK); }
  }
  /** Two men side by side must not lean through each other: takes the part of the lean that goes into a neighbour down to a nudge. */
  giveRoom(lean) {
    const w = this.where; for (const { where: o } of this.others) {
      const x = o.x - w.x, z = o.z - w.z, d = Math.sqrt(x * x + z * z); if (d > ROOM || d < .01) continue; this.seen(V.set(0, 0, 0), x / d, z / d); const into = lean.dot(V) - SHOULDER_IN; if (into > 0) lean.addScaledVector(V, -into * smooth(ROOM, ROOM_FULL, d));
    }
  }
  watch(dt, b, on, shows) {
    const A = this.act, off = on && (on.loose || A.own || A.free) || shows, way = Math.atan2(b.z, b.x); this.look = damp(this.look, off ? 0 : 1, LOOK_FAST, dt);
    this.yawLook = damp(this.yawLook, clamp(way, -LOOK_YAW, LOOK_YAW) * (Math.abs(way) > 2.4 ? .35 : 1), LOOK_FAST, dt); this.pitchLook = damp(this.pitchLook, clamp(Math.atan2(b.y - 1.62, Math.hypot(b.x, b.z) + .15), -LOOK_DOWN, LOOK_UP), LOOK_FAST, dt);
    if (!on) twist(this.q[CHEST], -this.yawLook * .22 * this.look);
  }
  face(on) { // turns the head from wherever the pose left it
    const head = this.W[HEAD]; V.copy(X).applyQuaternion(head); const yaw = Math.atan2(V.z, V.x), pitch = Math.asin(clamp(V.y, -1, 1)), k = this.look * (on ? .75 : .95), away = wrap(this.yawLook - yaw), turn = away * k * smooth(2.6, 1.7, Math.abs(away)), a = yaw + turn;
    twist(head, -turn); turnBy(head, V.set(-Math.sin(a), 0, Math.cos(a)), clamp((this.pitchLook * .85 - pitch) * k * smooth(1.35, 1, Math.abs(pitch)), -.8, .8));
  }

  // Feet and hands to the ball ------------------------------------------------------------
  strike(p, b, ball, on, v) {
    const A = this.act, C = A.clip, u = this.gait.u;
    if (on?.strike && C.ball) {
      const mirror = A.flip ? -1 : 1, a = this.aim[A.foot]; if (A.t < A.contact || !A.set) { A.miss.set(b.x - C.ball[0], b.y - C.ball[1], b.z - mirror * C.ball[2]); A.miss.multiplyScalar(A.miss.length() > MISS_MAX ? 0 : 1).clampLength(0, STRIKE_MAX); A.set = true; }
      a.w = A.t < A.contact ? smooth(A.contact - Math.min(STRIKE_IN, A.contact), A.contact - .012, A.t) : smooth(A.contact + STRIKE_OUT, A.contact + .016, A.t); if (a.w > 0) { a.set(C.strike[0], C.strike[1], mirror * C.strike[2]).add(A.miss); this.meet(a, this.W[FOOT[A.foot]], b); }
    } else if (!on && ball.owner === p.id && !p.keeper && b.y < .35 && v > .8) { // a dribbler's swinging foot goes to the ball
      const l = u[0] > .5 && (u[1] <= .5 || u[0] > u[1]) ? 0 : 1, a = this.aim[l]; a.w = smooth(.8, .5, b.x) * smooth(.1, .25, b.x) * smooth(.5, .3, Math.abs(b.z)) * smooth(.62, .8, u[l]) * .85; a.set(b.x - BALL_R - .075, .045, b.z + sided(l) * .03);
    }
  }
  /** Clips miss their own ball by up to 30 cm. Moves the foot straight at the ball, or back out of it, until the shoe just touches. */
  meet(a, foot, b) {
    const gap = V.copy(b).sub(a).sub(V2.copy(SHOE).applyQuaternion(foot)); V2.copy(X).applyQuaternion(foot); gap.addScaledVector(V2, -clamp(gap.dot(V2), 0, SHOE_LONG)); const d = gap.length(); if (d > .01 && d < MEET_MAX) a.addScaledVector(gap, (d - TOUCH) / d);
  }
  // Tricks and a kick at the ground are drawn by the foot's path over the running legs. bend: there and back over the whole trick.
  sweep(A, b, bend, w) { const a = this.aim[A.foot]; this.aim[1 - A.foot].w = 0; a.w = w * smooth(1.1, .7, Math.hypot(b.x, b.z)); ARM.forEach((j, s) => roll(this.q[j], -sided(s) * bend * .55)); return a; }
  stepover(A, b, bend) { // round the front of the ball from the inside out, body thrown the same way
    const { t, contact: c } = A, m = sided(A.foot), k = clamp(t / (c * 1.75), 0, 1), th = lerp(-1.9, 1.75, smooth(0, 1, k)); this.sweep(A, b, bend, smooth(0, .05, t) * smooth(c * 2.3, c * 1.6, t)).set(b.x - .06 + Math.cos(th) * .25, .1 + .09 * hump(k), b.z + m * Math.sin(th) * .24);
    roll(this.q[CHEST], m * bend * .2); twist(this.q[0], -m * bend * .16); this.y -= bend * .06;
  }
  dragback(A, b, bend) { // sole on top of the ball, rolled back under the body
    const { t, contact: c } = A; this.sweep(A, b, bend, smooth(0, Math.max(.03, c * .8), t) * smooth(c + .24, c + .13, t)).set(b.x - .02, b.y + BALL_R + .006, b.z); this.y -= bend * .07; tip(this.q[CHEST], -bend * .14);
  }
  /** A beaten man kicks the ground: the foot goes back, scuffs through and hangs there a moment. */
  turf(A) {
    const t = A.t < TURF.from ? 0 : (A.t - TURF.from) % TURF.every / TURF.for, l = this.seed & 1, m = sided(l), back = smooth(0, .3, t), on = smooth(.32, .6, t), a = this.aim[l], w = a.w = smooth(0, .22, t) * smooth(1, .72, t); this.aim[1 - l].w = 0;
    a.set(.8 * on - .05 - .26 * back, .03 + .2 * back * (1 - on) + .16 * smooth(.5, .7, t), m * .1); tip(this.q[CHEST], (.12 * back - .3 * on) * w); twist(this.q[CHEST], -m * .35 * on * w); this.y -= .04 * w;
  }
  /** A keeper with the ball coming: low, arms out, up and down. In a dive he gives everything he has: back arched towards the ball, the lower leg thrown out behind him. */
  alert(dt, p, ball, on, v, state) {
    const q = this.q, A = this.act, near = smooth(...DANGER, Math.hypot(ball.x - p.x, ball.z - p.z)), w = this.ready = damp(this.ready, on || ball.owner === p.id ? 0 : Math.max(near, (state?.mood?.danger ?? 0) * near ** .5) * smooth(3.6, 2, v), on ? 22 : 7, dt);
    if (w > .01) { for (let j = 1; j < 7; j++) q[j].slerp(joint(S, this.data.acts.ready, 0, 0, j), w * (j < 3 ? .85 : 1)); this.y -= w * (READY_DROP - READY_BOUNCE * Math.sin(this.time * BOUNCE)); }
    if (on && A.name === 'dive') { const m = A.dir < 0 ? -1 : 1, k = smooth(.04, A.contact, A.t) * smooth(A.contact + .32, A.contact + .1, A.t); roll(q[CHEST], m * STRETCH.side * k); tip(q[CHEST], STRETCH.back * k); roll(q[THIGH[m > 0 ? 0 : 1]], m * STRETCH.leg * k); }
  }
  hands(dt, p, ball, b, on) {
    if (!p.keeper) return; const { act: A, W, P } = this, { t, contact: c } = A, mine = ball.owner === p.id, near = Math.hypot(b.x, b.y - 1.1, b.z) < 1.7;
    const w = on && A.name === 'throw' ? near ? smooth(c + .06, c, t) : 0 : mine ? on || near ? 1 : 0 : !on ? this.expect(p, ball) : on.hands && near ? smooth(c - .14, c, t) * smooth(c + .16, c + .03, t) : 0;
    const h = this.hold = w > this.hold && on && !mine ? w : damp(this.hold, w, mine ? GRAB : 15, dt); if (h < .01) return;
    const across = V.copy(Z).applyQuaternion(W[CHEST]).clone(); ARM.forEach((a, s) => { // the palm is the end of a limb with no joint of its own
      const f = FORE[s], palm = V.copy(HAND).applyQuaternion(W[f]).add(P[f]), to = palm.clone().lerp(V2.copy(b).addScaledVector(across, sided(s) * PALM), h); reach(W[a], W[f], P[a], P[f], palm, to, UPPER_ARM, HAND_REACH, V2.set(-.6, -.5, sided(s) * .5));
    });
  }
  /** How far a keeper's hands have gone out to a ball that is about to reach him. */
  expect(p, ball) {
    const v2 = ball.vx * ball.vx + ball.vz * ball.vz; if (ball.owner >= 0 || v2 < 9 || ball.y > 2.2) return 0; const x = p.x - ball.x, z = p.z - ball.z, t = (x * ball.vx + z * ball.vz) / v2;
    return t < 0 || t > READY || Math.abs(x * ball.vz - z * ball.vx) > READY_WIDE * Math.sqrt(v2) ? 0 : smooth(READY, .05, t);
  }
}
