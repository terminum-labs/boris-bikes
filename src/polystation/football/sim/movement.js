// How bodies run: speed up, brake, and turn wider the faster they go. The act decides how much
import { sin, cos, atan2, hypot } from './exact.js';
import { clamp, wrap, bearing, speedOf } from './maths.js';
import { MOVES, isActing } from './moves.js';
import { HALF_L, HALF_W } from './pitch.js';
// of that is allowed; slides and dives carry their own speed.

export const RUN = 5.2; // m/s
export const SPRINT = 7.4; // m/s
export const WITH_BALL = 0.93; // share of speed kept while dribbling
const BACKWARDS = 0.7; // share of speed when running away from where you look
const ACCEL = 29; // m/s2 up to a jog, so the stick feels immediate
export const TURN_TIME = 1 / 28; // s for each m/s of change, roughly: for looking ahead
const ACCEL_FAST = 7; // m/s2 from a jog to a sprint
const BRAKE = 33, BRAKE_FAST = 22; // m/s2 at a jog, at a sprint
const GRIP = 27; // m/s2 sideways: turn rate = GRIP / speed
const TURN = 15; // rad/s, body turning on the spot
const TURN_FADE = 0.12; // per m/s, how much speed slows the body turn
const TURN_RISING = 4; // rad/s while getting up from a dive
const DRAIN = 1 / 6.5; // stamina a second at a sprint
const REST = 1 / 11; // stamina a second otherwise
const WINDED = 0.25; // stamina needed to sprint again once empty
export const BODY_R = 0.3; // m, what the ball bounces off
const NEAR = 0.8; // m between two men's middles where they start to feel each other
const TOUCHING = 0.66; // m where shoulders meet and neither can come any nearer
const HOLDER_ROOM = 0.35; // m more round a keeper who has the ball
const PUSH = 0.6; // share of an overlap removed each step
const YIELD = 0.5; // share of the speed they meet with that each gives up at full contact
const EDGE = 0.32; // m kept from the walls

export function movePlayer(p, mind, dt, hasBall) {
  const o = mind.order;
  if (p.stamina <= 0.01) mind.winded = true;
  else if (p.stamina > WINDED) mind.winded = false;
  if (mind.drive.t > 0) { coast(p, mind, dt); return; }

  const len = hypot(o.x, o.z), want = Math.min(1, len), moving = want > 0.08;
  const held = p.act !== null && p.act.t < MOVES[p.act.name].free;
  const sprint = o.sprint && moving && !mind.winded;
  mind.sprinting = sprint && !held;
  p.stamina = clamp(p.stamina + (mind.sprinting ? -DRAIN : REST) * dt, 0, 1);

  let top = (sprint ? SPRINT : RUN * want) * (held ? MOVES[p.act.name].move : 1) * (hasBall ? WITH_BALL : 1);
  let hx = moving ? o.x / len : 0, hz = moving ? o.z / len : 0;
  if (o.face && moving) {
    const ahead = hx * cos(p.yaw) + hz * sin(p.yaw);
    top *= 1 - (1 - BACKWARDS) * clamp(0.5 - ahead, 0, 1);
  }
  if (mind.offFoot > 0) { // sent the wrong way by a trick
    mind.offFoot -= dt;
    hx = mind.offX; hz = mind.offZ; top = 1;
  }
  if (mind.burst && hasBall) top = SPRINT; // out of a trick
  speedUp(p, hx * top - p.vx, hz * top - p.vz, dt, mind.burst && hasBall);
  p.x += p.vx * dt; p.z += p.vz * dt;

  let look = p.yaw;
  if (mind.turning) look = mind.turnTo;
  else if (o.face) look = o.yaw;
  else if (moving) look = atan2(hz, hx);
  let rate = TURN / (1 + TURN_FADE * speedOf(p));
  if (mind.downFor > 0) { mind.downFor -= dt; rate = isActing(p, 'dive') ? 0 : TURN_RISING; }
  p.yaw = wrap(p.yaw + clamp(wrap(look - p.yaw), -rate * dt, rate * dt));
  keepIn(p);
}

// Split the wanted change into along and across the run, each with its own limit.
function speedUp(p, dx, dz, dt, burst) {
  const v = speedOf(p);
  if (v < 0.3) {
    const k = Math.min(1, ACCEL * dt / (hypot(dx, dz) || 1)); dx *= k; dz *= k;
  } else {
    const ux = p.vx / v, uz = p.vz / v, brake = v > RUN + 0.3 ? BRAKE_FAST : BRAKE, gain = v > RUN - 0.1 && !burst ? ACCEL_FAST : ACCEL;
    const along = clamp(dx * ux + dz * uz, -brake * dt, gain * dt);
    const across = clamp(-dx * uz + dz * ux, -GRIP * dt, GRIP * dt);
    dx = ux * along - uz * across; dz = uz * along + ux * across;
  }
  p.vx += dx; p.vz += dz;
}

export function faceBall(o, p, b) { o.face = true; o.yaw = bearing(p, b); }

function coast(p, mind, dt) {
  const d = mind.drive;
  d.t -= dt; mind.downFor = Math.max(0, mind.downFor - dt);
  const k = Math.max(0, 1 - d.drag * dt);
  d.x *= k; d.z *= k;
  p.vx = d.x; p.vz = d.z;
  p.x += p.vx * dt; p.z += p.vz * dt;
  mind.sprinting = false;
  keepIn(p);
}

function keepIn(p) {
  const x = clamp(p.x, EDGE - HALF_L, HALF_L - EDGE), z = clamp(p.z, EDGE - HALF_W, HALF_W - EDGE);
  if (x !== p.x) { p.x = x; p.vx = 0; }
  if (z !== p.z) { p.z = z; p.vz = 0; }
}

// Men who meet slow each other from NEAR on, so the last of the gap closes softly, and shoulders stop at TOUCHING.
// Only speed towards each other is lost, so two men can still run shoulder to shoulder or slip past.
// `holder` is a keeper with the ball in his hands, or -1: he is bent over it, so men stop further off.
export function separate(players, minds, holder) {
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, more = i === holder || j === holder ? HOLDER_ROOM : 0;
      const near = NEAR + more, touching = TOUCHING + more;
      if (d2 >= near * near || minds[i].passThrough === j || minds[j].passThrough === i) continue;
      const d = Math.sqrt(d2), nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
      const push = Math.max(0, touching - d) * PUSH * 0.5;
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing > 0) {
        const k = clamp((near - d) / (NEAR - TOUCHING), 0, 1), c = closing * YIELD * k * k;
        a.vx -= nx * c; a.vz -= nz * c; b.vx += nx * c; b.vz += nz * c;
      }
      noFaster(a); noFaster(b); keepIn(a); keepIn(b);
    }
  }
}

// A shove never makes anyone quicker than a sprint. Slides are left alone.
function noFaster(p) {
  const v = speedOf(p);
  if (v > SPRINT && !isActing(p, 'slide')) { p.vx *= SPRINT / v; p.vz *= SPRINT / v; }
}

// Rough time to run d metres, given the speed already held towards the spot.
export function runTime(d, closing, top = 6.2) {
  return d <= 0 ? 0 : Math.max(0, top - closing) / ACCEL * 0.6 + d / top;
}
