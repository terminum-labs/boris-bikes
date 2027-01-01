// The ball in flight, on the ground and off the cage. Metres, seconds, radians.
import { sin, cos, hypot, exp } from './exact.js';
import { clamp, speedOf } from './maths.js';
import { PITCH, HALF_L, HALF_W, MOUTH, BALL_R, POST_R } from './pitch.js';

export const GRAVITY = 9.81; // m/s2
const DRAG = 0.0132; // 1/m, deceleration = DRAG * v^2
const ROLL = 0.95; // m/s2 lost while rolling
const MAGNUS = 0.0045; // sideways m/s2 per (rad/s * m/s)
const MAGNUS_MAX = 11; // m/s2
const SPIN_FADE = 0.35; // share of spin lost per second in the air
const REST_VY = 0.55; // m/s, slower bounces than this settle
const SHELL = 2 / 3; // moment of inertia of a hollow ball, in m r^2
const MAX_HITS = 10; // contacts resolved in one step
const MAX_SPEED = 38; // m/s
const EPS = 1e-6;
const GOAL_LINE = HALF_L - BALL_R; // ball centre when it touches the end wall
const FRAME_R = BALL_R + POST_R;

// bounce = speed kept along the normal, grip = friction coefficient.
const SURFACE = {
  ground: { bounce: 0.58, grip: 0.45 },
  board: { bounce: 0.66, grip: 0.2 },
  mesh: { bounce: 0.38, grip: 0.35 },
  roof: { bounce: 0.15, grip: 0.3 },
  post: { bounce: 0.72, grip: 0.15 },
  net: { bounce: 0.12, grip: 0.7 },
  skid: { bounce: 0, grip: 0.55 }, // the ground, under a ball that slides along it
};

export function makeBall() {
  return { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, owner: -1, held: false };
}

export const ballSpeed = (b) => hypot(b.vx, b.vy, b.vz);

// Spin that matches the ground speed, so the ball rolls without skidding. A smaller or negative share holds it up in the air.
export function setRolling(b, share = 1) {
  b.wx = b.vz / BALL_R * share; b.wy = 0; b.wz = -b.vx / BALL_R * share;
}
export function push(b, vx, vz, up = 0, share = 1) {
  b.vx = vx; b.vz = vz; b.vy = up;
  setRolling(b, share);
}
export const send = (b, way, speed, up, share) => push(b, cos(way) * speed, sin(way) * speed, up, share);

const hit = { t: 0, part: null, nx: 0, ny: 0, nz: 0 };
function offer(t, part, nx, ny, nz) {
  if (t >= hit.t) return;
  hit.t = t < 0 ? 0 : t; hit.part = part; hit.nx = nx; hit.ny = ny; hit.nz = nz;
}

// The goal frame is round bars: a post at (x, z), or the crossbar at (x, y). `at` is that second number.
function findBar(b, x, at, post) {
  const now = post ? b.z : b.y, v = post ? b.vz : b.vy, dx = b.x - x, d = now - at;
  const toward = dx * b.vx + d * v, outside = dx * dx + d * d - FRAME_R * FRAME_R, v2 = b.vx * b.vx + v * v, disc = toward * toward - v2 * outside;
  if (toward >= 0 || (outside > 0 && disc < 0)) return;
  const t = outside > 0 ? (-toward - Math.sqrt(disc)) / v2 : 0;
  if (post ? b.y + b.vy * t >= PITCH.GOAL_H + POST_R : Math.abs(b.z + b.vz * t) >= MOUTH + POST_R) return;
  const nx = b.x + b.vx * t - x, n = now + v * t - at, l = hypot(nx, n) || 1;
  offer(t, 'post', nx / l, post ? 0 : n / l, post ? n / l : 0);
}

function findSurfaces(b) {
  if (b.vy < 0) offer((BALL_R - b.y) / b.vy, 'ground', 0, 1, 0);
  const sx = b.x > 0 ? 1 : -1, out = b.vx * sx, side = b.vz > 0 ? 1 : -1;
  if (b.x * sx > GOAL_LINE) { // inside a goal
    if (b.vy > 0) offer((PITCH.GOAL_H - BALL_R - b.y) / b.vy, 'net', 0, -1, 0);
    if (b.vz) offer((MOUTH - BALL_R - b.z * side) / (b.vz * side), 'net', 0, 0, -side);
    if (out > 0) offer((HALF_L + PITCH.GOAL_D - BALL_R - b.x * sx) / out, 'net', -sx, 0, 0);
    else if (out < 0) offer((GOAL_LINE - EPS - b.x * sx) / out, 'cross', 0, 0, 0);
    return;
  }
  if (b.vy > 0) offer((PITCH.CAGE - BALL_R - b.y) / b.vy, 'roof', 0, -1, 0);
  if (b.vz) offer((HALF_W - BALL_R - b.z * side) / (b.vz * side), 'wall', 0, 0, -side);
  const toward = b.vx > 0 ? 1 : -1;
  if (!b.vx) return;
  const t = (GOAL_LINE - b.x * toward) / (b.vx * toward);
  if (t >= hit.t) return;
  const y = b.y + b.vy * t, z = b.z + b.vz * t;
  if (Math.abs(z) < MOUTH && y < PITCH.GOAL_H) offer(t + EPS / (b.vx * toward), 'cross', 0, 0, 0);
  else offer(t, 'wall', -toward, 0, 0);
}

// Bounce with friction at the contact point: spin turns into speed and back.
function respond(b, s, nx, ny, nz, push = 0) {
  const vn = b.vx * nx + b.vy * ny + b.vz * nz;
  const jn = push || -(1 + s.bounce) * vn;
  if (!push) { b.vx += jn * nx; b.vy += jn * ny; b.vz += jn * nz; }
  const left = b.vx * nx + b.vy * ny + b.vz * nz;
  const rx = -BALL_R * nx, ry = -BALL_R * ny, rz = -BALL_R * nz;
  const ux = b.vx - left * nx + b.wy * rz - b.wz * ry;
  const uy = b.vy - left * ny + b.wz * rx - b.wx * rz;
  const uz = b.vz - left * nz + b.wx * ry - b.wy * rx;
  const slip = hypot(ux, uy, uz);
  if (slip < 1e-4) return;
  const jt = Math.min(s.grip * jn, slip / (1 + 1 / SHELL)) / slip;
  const jx = -jt * ux, jy = -jt * uy, jz = -jt * uz;
  b.vx += jx; b.vy += jy; b.vz += jz;
  const k = 1 / (SHELL * BALL_R * BALL_R);
  b.wx += k * (ry * jz - rz * jy);
  b.wy += k * (rz * jx - rx * jz);
  b.wz += k * (rx * jy - ry * jx);
}

function forces(b, dt) {
  const v = ballSpeed(b);
  const slow = Math.max(0, 1 - DRAG * v * dt);
  if (b.y <= BALL_R + 1e-3 && Math.abs(b.vy) < REST_VY) {
    b.y = BALL_R; b.vy = 0;
    respond(b, SURFACE.skid, 0, 1, 0, GRAVITY * dt);
    const g = speedOf(b);
    const keep = g > ROLL * dt ? (1 - (ROLL * dt) / g) * slow : 0;
    b.vx *= keep; b.vz *= keep; b.wx *= keep; b.wz *= keep;
    b.wy *= 1 - 2 * dt;
    return;
  }
  let ax = MAGNUS * (b.wy * b.vz - b.wz * b.vy);
  let ay = MAGNUS * (b.wz * b.vx - b.wx * b.vz);
  let az = MAGNUS * (b.wx * b.vy - b.wy * b.vx);
  const a = hypot(ax, ay, az);
  if (a > MAGNUS_MAX) { const k = MAGNUS_MAX / a; ax *= k; ay *= k; az *= k; }
  b.vx = b.vx * slow + ax * dt;
  b.vy = b.vy * slow + (ay - GRAVITY) * dt;
  b.vz = b.vz * slow + az * dt;
  const fade = 1 - SPIN_FADE * dt;
  b.wx *= fade; b.wy *= fade; b.wz *= fade;
}

// For whoever sets the ball down by hand, too: a body or a pair of gloves may reach into the wall, the ball may not.
export function keepInCage(b) {
  const inMouth = Math.abs(b.z) < MOUTH && b.y < PITCH.GOAL_H;
  const endX = inMouth ? HALF_L + PITCH.GOAL_D - BALL_R : GOAL_LINE;
  b.x = clamp(b.x, -endX, endX);
  b.z = clamp(b.z, -HALF_W + BALL_R, HALF_W - BALL_R);

}

// Moves the ball by dt with every contact found along the way, so no speed can tunnel.
// onHit(part, speed into the surface, ball) is optional.
export function stepBall(b, dt, onHit) {
  forces(b, dt);
  const v = ballSpeed(b);
  if (v > MAX_SPEED) { const k = MAX_SPEED / v; b.vx *= k; b.vy *= k; b.vz *= k; }
  let left = dt;
  for (let i = 0; i < MAX_HITS && left > 0; i++) {
    hit.t = left; hit.part = null;
    findSurfaces(b);
    const end = b.x > 0 ? HALF_L : -HALF_L;
    findBar(b, end, -MOUTH, true); findBar(b, end, MOUTH, true); findBar(b, end, PITCH.GOAL_H, false);
    b.x += b.vx * hit.t; b.y += b.vy * hit.t; b.z += b.vz * hit.t;
    left -= hit.t;
    if (!hit.part) break;
    if (hit.part === 'cross') continue;
    const part = hit.part === 'wall' ? (b.y < PITCH.WALL ? 'board' : 'mesh') : hit.part;
    const speed = -(b.vx * hit.nx + b.vy * hit.ny + b.vz * hit.nz);
    if (speed > 0) respond(b, SURFACE[part], hit.nx, hit.ny, hit.nz);
    if (part === 'ground' && b.vy < REST_VY) { b.vy = 0; b.y = BALL_R; }
    if (onHit) onHit(part, speed, b);
  }
  keepInCage(b); b.y = clamp(b.y, BALL_R, PITCH.CAGE - BALL_R);
}

// 0 or 1 = the team that scores with the ball here, wholly over the line; -1 = no goal.
export function goalAt(b) {
  if (Math.abs(b.x) < HALF_L + BALL_R || Math.abs(b.z) > MOUTH || b.y > PITCH.GOAL_H) return -1;
  return b.x > 0 ? 0 : 1;
}

export const WALL_BOUNCE = SURFACE.board.bounce;

// The sums behind a kick: how hard and how high to send the ball so it gets there as wanted.
const STOP = ROLL / DRAG; // (m/s)^2, from solving v dv/ds = -(DRAG v^2 + ROLL)
// Speed along the ground now, to arrive d metres away at speed v.
export const groundSpeed = (d, v) => Math.sqrt((v * v + STOP) * exp(2 * DRAG * d) - STOP);
export const groundTime = (d, from, to) => d / (0.5 * (from + to));
// Level speed that covers d metres in t seconds through the air. Given the speed instead, it returns the seconds.
export const airSpeed = (d, t) => (exp(DRAG * d) - 1) / (DRAG * t);
// Upward speed that takes the ball from y0 to y1 in t seconds.
export const climb = (y0, y1, t) => (y1 - y0) / t + 0.5 * GRAVITY * t;
// Sideways drift in m of a ball with side spin (rad/s) after t seconds at speed v.
export const bend = (spin, v, t) => 0.5 * MAGNUS * spin * v * t * t;
