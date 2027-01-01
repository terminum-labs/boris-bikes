// The places a replay is seen from. Three parts: the build-up, the strike, and the ball going in. Each kind says where to stand for a ball at (x, y, z).
import * as THREE from 'three';
import { PITCH } from '../size.js';
import { INSIDE, inside } from './bodies.js';

const L = PITCH.L / 2, { lerp, smoothstep, clamp } = THREE.MathUtils;
const TO_GOAL = { near: 4, far: 13, least: .1, most: .45 }; // a trailing camera stands by the ball, and by the goal only once the ball is this many metres from it
const FRONT = 4;                                 // metres it stays in front of the goal line, or the end board hides the ball going in
const BEHIND = { '-1': 17.6, 1: 16.95 };          // metres from the middle to a camera behind the goal: a house stands 17.2 m out on the right, and the net bulges to 16.6
const TURN_ON = .09, RISE = .1, SLIDE = .16;     // rad, metres and metres a second an angle drifts

/** A kind reads a.far in its own way: metres away, ahead of the ball, or up. fov in degrees, `grip`: metres a body may come near, `out`: outside the cage. */
export const KINDS = {
  // behind the attack, low, turning slowly
  trail: { fov: 0, grip: 1.6, low: .7, place(p, a, x, y, z, o, on) { const w = a.turn + on * TURN_ON, share = lerp(TO_GOAL.most, TO_GOAL.least, smoothstep(Math.abs(o.end * L - x), TO_GOAL.near, TO_GOAL.far)); p.set(lerp(x, o.end * (L - 3), share) - o.end * Math.cos(w) * a.far * .75, 1.15 + on * RISE, z * .5 + a.side * Math.sin(w) * a.far); if (p.x * o.end > L - FRONT) p.x = o.end * (L - FRONT); } },
  // running along the touchline
  wide: { fov: 48, grip: 1.3, low: .6, place(p, a, x, y, z, o, on) { p.set(clamp(x + o.end * a.far, -L + 2, L - FRONT), .95 + on * RISE, a.side * INSIDE.z); } },
  // low by the boot that strikes it
  boot: { fov: 48, grip: 1, low: .3, place(p, a, x, y, z, o, on) { const w = a.turn + on * .05, d = a.far - on * SLIDE; p.set(o.x + o.end * Math.cos(w) * d, .42 + on * .04, o.z + a.side * Math.sin(w) * d); } },
  // behind the net, the ball coming in
  net: { fov: 50, low: .7, out: true, place(p, a, x, y, z, o, on) { p.set(o.end * BEHIND[o.end], a.far + on * RISE * .5, o.goalZ * .35 + a.side * (.85 - on * SLIDE)); } },
  // over the bar, looking down on it
  bar: { fov: 54, low: .5, out: true, place(p, a, x, y, z, o, on) { p.set(o.end * BEHIND[o.end], a.far - on * RISE, a.side * (1.5 - on * SLIDE)); } },
  // by the post
  line: { fov: 52, grip: 1, low: .5, place(p, a, x, y, z, o, on) { p.set(o.end * (L - a.far), .6 + on * RISE, a.side * (3.7 - on * SLIDE)); } },
};
export const PARTS = {
  build: [['trail', [.05, .3, .5, .75], [6.4, 5.2]], ['wide', [0], [-3, 1.5]]],
  strike: [['boot', [.8, 1.5, 2.1, 2.6], [2.3, 2.9]]],
  finish: [['net', [0], [.75, 1.15]], ['bar', [0], [3.1]], ['line', [0], [2.6, 3.4]]],
};
for (const k in PARTS) PARTS[k] = PARTS[k].flatMap(([kind, turns, fars]) => turns.flatMap(turn => fars.flatMap(far => [-1, 1].map(side => ({ kind, turn, far, side, look: kind === 'boot' ? kind + turn : kind })) /* look: what counts as the same picture again */)));

/** Writes into p where the angle stands, `on` seconds after the cut. o: { end, x, z of the strike, goalZ } */
export function stand(p, angle, ball, o, on) { const K = KINDS[angle.kind]; K.place(p, angle, ball.x, ball.y, ball.z, o, on); return K.out ? p : inside(p); }

const POST = PITCH.GOAL_W / 2 - .1, BODY = .42, HEAD = 1.85, IDEAL = 3;
/** How bad p is for this one moment: bodies too near or in the way, the ball behind the end board, or on top of the lens. */
export function fault(p, angle, s) {
  const K = KINDS[angle.kind], B = s.ball, dx = B.x - p.x, dz = B.z - p.z, len = Math.hypot(dx, dz) || 1; let bad = Math.max(0, (angle.kind === 'boot' ? 1.6 : IDEAL) - len) * 1.5 + .05 * len;
  for (const q of s.players) { const px = q.x - p.x, pz = q.z - p.z, u = (px * dx + pz * dz) / len, off = Math.abs(px * dz - pz * dx) / len; if (!K.out) { const d = Math.hypot(px, pz), keep = K.grip + .4; if (d < keep) bad += 3 * (keep - d); } if (u > 0 && u < len - .4 && off < BODY && p.y + (B.y - p.y) * u / len < HEAD) bad += 3; }
  if (!K.out && Math.abs(B.x) > L && Math.abs(p.z + dz * (Math.sign(B.x) * L - p.x) / dx) > POST) bad += 5;
  return bad;
}
