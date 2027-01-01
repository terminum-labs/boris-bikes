// Choosing where a pass goes: who it is for, where they will be, and how hard to send it. All fill AIM.
import { sin, cos, atan2, hypot } from './exact.js';
import { WALL_BOUNCE, groundSpeed, groundTime } from './ball.js';
import { clamp, wrap, dist } from './maths.js';
import { SPRINT, runTime } from './movement.js';
import { HALF_L, HALF_W, BALL_R, attack } from './pitch.js';
import { laneMargin, raceMargin, inCage } from './value.js';

const CONE = 1.15, KEEPER_CONE = 0.35, WALL_CONE = 0.3; // rad either side of the stick to find a teammate, the keeper, a pass off the boards
const EDGE = 0.7; // m, passes are never led closer to a wall than this
const FREE_PASS = 8; // m, a pass with nobody in that direction
const THROUGH_PACE = 7.5; // m/s left on a through ball at the spot
const THROUGH_FAN = 0.45; // rad between the directions tried for a through ball
const MAX_PASS = 19; // m/s

export const AIM = { to: -1, x: 0, z: 0, speed: 0, time: 0 };

const arrival = (d) => 5.2 + d * 0.13; // m/s, brisk but easy to take
export const loftTime = (d) => 0.95 + 0.035 * d; // s in the air

function aimSpot(b, to, x, z, pace) {
  AIM.to = to; AIM.x = inCage(x, HALF_L, EDGE); AIM.z = inCage(z, HALF_W, EDGE);
  const d = Math.max(1, dist(AIM, b)), end = pace || arrival(d);
  AIM.speed = Math.min(MAX_PASS, groundSpeed(d, end)); AIM.time = groundTime(d, AIM.speed, end);
}

// A pass to where teammate m will be.
export function aimAt(w, p, m, kind) {
  if (kind === 'through') { aimThrough(w, p, m); return; }
  const b = w.state.ball;
  aimSpot(b, m.id, m.x, m.z);
  for (let i = 0; i < 2; i++) {
    const lead = Math.min(kind === 'loft' ? loftTime(dist(AIM, b)) : AIM.time, 0.9) * 0.85;
    aimSpot(b, m.id, m.x + m.vx * lead, m.z + m.vz * lead);
  }
}

// Into the space ahead of m, along his run and towards goal: the furthest spot he reaches first.
function aimThrough(w, p, m) {
  const b = w.state.ball, side = attack(p.team), way = atan2(m.vz, m.vx + side * 3);
  let best = -99, x = 0, z = 0, time = 0;
  for (let turn = -2; turn <= 2; turn++) for (let lead = 1.5; lead <= 6.5; lead++) {
    const a = way + turn * THROUGH_FAN, c = cos(a), s = sin(a);
    aimSpot(b, m.id, inCage(m.x + c * lead, HALF_L, 1.6), m.z + s * lead, THROUGH_PACE);
    const there = Math.max(AIM.time, runTime(dist(AIM, m) - 0.4, m.vx * c + m.vz * s, SPRINT));
    const score = (AIM.x - m.x) * side * 0.12 + Math.min(0.5, laneMargin(w, p.team, b.x, b.z, AIM.x, AIM.z, AIM.speed * 0.85)) + 1.5 * clamp(raceMargin(w, p.team, AIM.x, AIM.z, there), -1, 0.25);
    if (score > best) { best = score; x = AIM.x; z = AIM.z; time = there; }
  }
  aimSpot(b, m.id, x, z, THROUGH_PACE); AIM.time = time;
}

// The same pass played off a side wall (side = 1 or -1): AIM becomes the spot on the wall. False if there is none.
function aimOffWall(w, p, m, side) {
  aimAt(w, p, m, 'pass');
  const b = w.state.ball, wall = side * (HALF_W - BALL_R), before = Math.abs(wall - b.z), after = Math.abs(wall - AIM.z);
  const x = b.x + (AIM.x - b.x) * before / (before + after / WALL_BOUNCE);
  if (before < 0.4 || Math.abs(x) > HALF_L - 0.5) return false;
  const d = hypot(x - b.x, before) + hypot(AIM.x - x, after);
  AIM.speed = Math.min(MAX_PASS, groundSpeed(d, arrival(d)) * 1.18); // the wall takes some of it
  AIM.x = x; AIM.z = wall;
  return true;
}

// Reads the stick: the teammate who best fits its direction, else a pass off the wall, else space.
export function aimByStick(w, p, kind, x, z) {
  const b = w.state.ball, want = hypot(x, z) > 0.2 ? atan2(z, x) : p.yaw, side = Math.sign(sin(want));
  const off = (to) => Math.abs(wrap(atan2(to.z - b.z, to.x - b.x) - want));
  let best = null, cost = 9;
  for (const m of w.state.players) {
    if (m.team !== p.team || m === p || off(m) > (m.keeper ? KEEPER_CONE : CONE)) continue;
    const c = off(m) + Math.abs(dist(m, b) - 7) * 0.018 + (m.keeper ? 0.5 : 0);
    if (c < cost) { cost = c; best = m; }
  }
  if (kind === 'pass' && cost > 0.4) for (const m of w.men[p.team]) if (m !== p && aimOffWall(w, p, m, side) && off(AIM) < WALL_CONE) return;
  if (best) aimAt(w, p, best, kind);
  else aimSpot(b, -1, b.x + cos(want) * FREE_PASS, b.z + sin(want) * FREE_PASS, 3);
}
