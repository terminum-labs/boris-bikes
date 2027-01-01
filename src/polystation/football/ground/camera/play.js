// In play: a raised side view that glides after a point between ball and player, leans in when it matters, and pushes towards a spot in slow motion. It never turns sideways, so the stick never flips.
import * as THREE from 'three';
import { PITCH } from '../size.js';
import { Glide, ease } from './springs.js';

const L = PITCH.L / 2, W = PITCH.W / 2, { clamp, lerp, degToRad, smoothstep } = THREE.MathUtils;
// wide screens, and tall phones: metres and degrees. low: how far the point we follow sits below the middle of the picture, as a share of half its height. lean: share of the lean-in
const WIDE = { back: 21.5, high: 10.6, fov: 33, low: -.08, lean: 1 }, TALL = { back: 17, high: 13.8, fov: 70, low: -.06, lean: .6 };
const TOP = 13.8, ASPECT = [.5, 1.5];            // never higher: above 14 m the game spreads its sun shadows over three times the ground. Where TALL ends and WIDE begins
const BALL_SHARE = .64, AHEAD = .42, AHEAD_MOST = 3.2, SIDEWAYS = .42; // of ball and player; seconds of ball movement; metres; how much of the movement across the camera follows
const FOLLOW = 3.8, FOLLOW_TALL = 5, FOLLOW_Z = 2.6, LEAD = 2.4, ZOOM = 1.5; // spring speeds, 1/s
const SPREAD = [7, 16], WIDER = 1.2;             // distance from ball to player in metres, and the zoom out it brings
const EDGE = 2.6, KEEP = .72, KEEP_TALL = .86;   // metres shown behind the goal line; ball and player stay within this share of half the picture
const NEARER = { charge: .09, danger: .1, tension: .06, least: .8 }; // share closer at full charge, danger and tension; never closer than the last
const LOWER = { danger: .13, tension: .1 };      // share of the height lost
const SPACE = { speed: [5.2, 6.8], room: [4, 8], wider: 1.1 }; // m/s of a sprint, metres to the next man in front of him, and the zoom out
const BANK = { from: 2.6, full: 5.2, most: 1.7 }; // m/s at which both teams stream up the pitch, and the roll in degrees
const LINE_UP = 1.09;                            // further back until the whistle, so that there is something to push in from
const PUSH = { in: 13, out: 6, rest: .06, near: .2, aim: .42, fov: .14, far: [5, 11], theirs: .7 }; // slow motion: spring speeds; s it stays longer; shares of the way in; metres between ball and player at which it fades
const PUSHED = /nutmeg|skinned|post|save/;

/** 0 on a tall phone, 1 on a laptop. */
export const wideness = aspect => smoothstep(aspect, ...ASPECT);

export function createPlay() {
  const x = new Glide(FOLLOW), z = new Glide(FOLLOW_Z), lx = new Glide(LEAD), lz = new Glide(LEAD), zoom = new Glide(ZOOM, 1), closer = new Glide(3.2), lower = new Glide(2), bank = new Glide(2.2), wait = new Glide(5), push = new Glide(PUSH.in), spot = [new Glide(9), new Glide(9), new Glide(9)];
  const out = { pos: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 30, roll: 0 }, at = new THREE.Vector3(); let left = 0, strength = 0;

  const mate = (s, p) => { let m = null, d = 1e9; for (const q of s.players || []) if (q !== p && q.team === p.team && !q.keeper) { const e = Math.hypot(q.x - p.x, q.z - p.z); if (e < d) { d = e; m = q; } } return m; };
  /** 0..1: he sprints with nobody in front of him. */
  function running(s, p) {
    const fast = Math.hypot(p.vx || 0, p.vz || 0), k = smoothstep(fast, ...SPACE.speed); if (!k || s.ball.owner !== p.id) return 0;
    let room = 99; for (const q of s.players) if (q.team !== p.team) { const dx = q.x - p.x, dz = q.z - p.z; if (dx * p.vx + dz * p.vz > 0) room = Math.min(room, Math.hypot(dx, dz)); } return k * smoothstep(room, ...SPACE.room);
  }
  /** m/s at which the outfield as a whole moves along the pitch. */
  function stream(s) { let v = 0, n = 0; for (const p of s.players || []) if (!p.keeper) { v += p.vx || 0; n++; } return n ? v / n : 0; }

  return {
    out,
    /** Slow motion: in towards the spot, and out again. */
    moment(m, calm) {
      if (calm || !m.slow || !PUSHED.test(m.name)) return;
      if (push.x < .04) { spot[0].set(m.x); spot[1].set(m.y || .6); spot[2].set(m.z); }
      at.set(m.x, m.y || .6, m.z); left = (m.hold || 0) + m.slow + PUSH.rest; strength = m.size * (m.mine ? 1 : PUSH.theirs);
    },
    /** first: be there at once. */
    step(dt, s, aspect, first) {
      const k = wideness(aspect), back = lerp(TALL.back, WIDE.back, k), high = lerp(TALL.high, WIDE.high, k), base = lerp(TALL.fov, WIDE.fov, k), low = lerp(TALL.low, WIDE.low, k), lean = lerp(TALL.lean, WIDE.lean, k), tan = Math.tan(degToRad(base / 2));
      const B = s.ball, p = s.players?.[s.controlled] || B, spread = Math.hypot(B.x - p.x, B.z - p.z), mood = s.mood;
      if (first) { for (const g of [lx, lz, closer, lower, bank, push]) g.set(0); zoom.set(1); wait.set(s.phase === 'kickoff' ? 1 : 0); left = 0; }
      zoom.step(dt, lerp(1, WIDER, smoothstep(spread, ...SPREAD)) * lerp(1, SPACE.wider, running(s, p))); wait.step(dt, s.phase === 'kickoff' ? 1 : 0);
      closer.step(dt, Math.min(1 - NEARER.least, NEARER.charge * ease(s.charge?.power || 0) + NEARER.danger * (mood?.danger || 0) + NEARER.tension * (mood?.tension || 0)) * lean);
      lower.step(dt, (LOWER.danger * (mood?.danger || 0) + LOWER.tension * (mood?.tension || 0)) * lean);
      const n = zoom.x * (1 - closer.x) * lerp(1, LINE_UP, wait.x), far = Math.hypot(back, high) * n, half = far * tan * aspect, room = Math.max(0, L + EDGE - half), reach = half * lerp(KEEP_TALL, KEEP, k);

      let fx = lerp(p.x, B.x, BALL_SHARE) + lx.step(dt, clamp(B.vx * AHEAD, -AHEAD_MOST, AHEAD_MOST)); const fz = lerp(p.z, B.z, BALL_SHARE) + lz.step(dt, clamp(B.vz * AHEAD * .6, -1.6, 1.6));
      // ball, player and the nearest pass in the picture; if that cannot be, the first two, then the ball
      let lo = Math.max(B.x, p.x) - reach, hi = Math.min(B.x, p.x) + reach; const m = mate(s, p); if (m) { const l2 = Math.max(lo, m.x - reach), h2 = Math.min(hi, m.x + reach); if (l2 <= h2) { lo = l2; hi = h2; } }
      fx = lo > hi ? B.x + clamp(p.x - B.x, -reach, reach) : clamp(fx, lo, hi); fx = clamp(soft(fx, room), Math.max(-L, B.x - reach), Math.min(L, B.x + reach));
      x.w = lerp(FOLLOW_TALL, FOLLOW, k); if (first) { x.set(fx); z.set(fz); } x.step(dt, fx); z.step(dt, fz);

      const zz = clamp(z.x * SIDEWAYS, -4, 3), { pos, aim } = out; aim.set(x.x, .4 + low * far * tan, zz); pos.set(x.x, Math.min(TOP, high * n * (1 - lower.x)), Math.max(zz + back * n, W + 2.5));
      const v = stream(s); out.roll = -degToRad(bank.step(dt, Math.sign(v) * smoothstep(Math.abs(v), BANK.from, BANK.full) * BANK.most));

      left -= dt; push.w = left > 0 ? PUSH.in : PUSH.out; push.step(dt, left > 0 ? strength * (1 - smoothstep(spread, ...PUSH.far)) : 0); const u = push.x, [sx, sy, sz] = spot; sx.step(dt, at.x); sy.step(dt, at.y); sz.step(dt, at.z); out.fov = base * (1 - PUSH.fov * u);
      if (u > .001) { const dx = (sx.x - aim.x) * PUSH.aim * u; aim.x += dx; pos.x += dx; aim.y += (sy.x - aim.y) * PUSH.aim * u; aim.z += (sz.x - aim.z) * PUSH.aim * u; pos.lerp(aim, PUSH.near * u); } // sideways both move alike, so the view does not turn
      return out;
    },
  };
}
/** Slows down before the end instead of stopping dead. */
const soft = (v, m) => m <= .01 ? 0 : Math.abs(v) < m * .8 ? v : Math.sign(v) * (m * .8 + m * .2 * Math.tanh((Math.abs(v) - m * .8) / (m * .2)));
