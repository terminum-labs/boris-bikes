// Feet on the ball between kicks: dribbling, first touch, and shots hitting bodies.
import { sin, cos, atan2, hypot } from './exact.js';
import { ballSpeed, push, keepInCage } from './ball.js';
import { clamp, lerp, ramp, wrap, dist, bearing, speedOf, segDist } from './maths.js';
import { RUN, SPRINT, WITH_BALL, BODY_R, TURN_TIME } from './movement.js';
import { KICKS, TRICKS, startAct, canAct, isDown, isTricking } from './moves.js';
import { BALL_R } from './pitch.js';
import { driven, touched, emitBall, setLoose } from './world.js';

const FOOT = 0.36; // m ahead of the body where the foot meets the ball
const TOUCH_REACH = 0.85, CUT_REACH = 0.95; // m, the second for a stretched foot that turns the ball
const TOUCH_GAP = 0.15, CUT_GAP = 0.2; // s between touches at least
const CUT_ANGLE = 0.45; // rad between stick and ball that calls for a cut rather than a push
const CUT_QUICK = 0.16, CUT_FULL = 0.34; // s until the runner meets the ball again: a small turn, right about
const CUT_LEAD = 0.5; // m ahead of him the ball is then
const CUT_MOST = 9; // m/s
const BACK_SPIN = 6.5; // m/s2 the ball gives up between touches, so the runner catches it
const CHASE_LATE = 0.8, CHASE_WAITING = 0.6, CHASE_BLEND = 0.35; // m, from here the dribbler steers after his own ball, sooner when a kick waits for it
const LOSE = 1.75; // m, further than this it is nobody's
const TRAP_REACH = 0.62; // m a waiting foot reaches
const BODY_HEIGHT = 1.6; // m, there are no headers, so nobody jumps for it
const MEANT = { height: 1.5, speed: 20 }, OTHER = { height: 0.95, speed: 14 }; // m and m/s that can be taken: by the man it is for, by anyone else
const LEAVE_IT = 0.9, OWN_SHOT = 7; // s a side lets its own pass run to its man; m/s above which it lets its own shot past
const HEAVY_FROM = 7, HEAVY_FULL = 19, HEAVY_ERROR = 2.1; // m/s: a clean first touch below, a poor one above, and how far that strays
const HARD_TRAP = 5; // m/s that shows as a trap act
const STEAL_REACH = 0.47, FAR_TOUCH = 0.62; // m, for nicking a ball, and how far it must have got away
const ROBBED = 0.5, SETTLED = 0.45; // s the man robbed waits, and the man who took it cleanly is let be

const topSpeed = (mind, want) => (mind.sprinting ? SPRINT : RUN * want) * WITH_BALL;

function touch(w, p, mind, vx, vz, gap) {
  push(w.state.ball, vx, vz);
  mind.touchAt = w.time + gap; touched(w, p);
  emitBall(w, 'touch', { id: p.id });
}

// Keeps the ball moving with its owner by separate touches. The ball rolls free in between.
export function dribble(w, p, dt) {
  const b = w.state.ball, mind = w.minds[p.id], dx = b.x - p.x, dz = b.z - p.z, d = hypot(dx, dz);
  if (d > LOSE || isDown(p)) { setLoose(w); return; }
  if (p.act && !mind.done && (KICKS[p.act.name] || TRICKS[p.act.name])) return; // the act has the ball
  if (b.y > 0.45) { if (d < TOUCH_REACH && b.vy > 0) b.vy *= 0.5; return; }
  const want = Math.min(1, hypot(mind.stickX, mind.stickZ)), g = speedOf(b);
  if (want < 0.08 && speedOf(p) < 0.8) { rest(b, p, dt); return; }
  const k = Math.max(0, 1 - (BACK_SPIN * dt) / (g || 1)); b.vx *= k; b.vz *= k;
  if (w.time < mind.touchAt || cut(w, p, mind, d, want) || d > TOUCH_REACH) return;

  // Where the run will be heading a moment from now, since a body cannot turn at once.
  const top = topSpeed(mind, want), share = want > 0.08 ? 0.6 : 0;
  const hx = lerp(p.vx, (mind.stickX / (want || 1)) * top, share), hz = lerp(p.vz, (mind.stickZ / (want || 1)) * top, share);
  const h = hypot(hx, hz) || 1, ux = hx / h, uz = hz / h, along = dx * ux + dz * uz, off = dz * ux - dx * uz;
  if (along > FOOT + 0.06 && Math.abs(wrap(atan2(b.vz, b.vx) - atan2(uz, ux))) < 0.4) return;
  const v = h + 0.45 + 0.034 * h * h + clamp((FOOT - along) * 4, 0, 3.5), across = clamp(-off * 4, -3, 3); // the faster the run, the longer the touch
  touch(w, p, mind, ux * v - uz * across, uz * v + ux * across, TOUCH_GAP);
}

// The stick has left the ball's line: one touch sends the ball to where the turning body will be.
function cut(w, p, mind, d, want) {
  const b = w.state.ball;
  if (want < 0.3 || d > CUT_REACH || speedOf(b) < 1) return false;
  const way = atan2(mind.stickZ, mind.stickX), turn = Math.abs(wrap(way - atan2(b.vz, b.vx)));
  if (turn < CUT_ANGLE) return false;
  const t = lerp(CUT_QUICK, CUT_FULL, turn / Math.PI), top = topSpeed(mind, want), c = cos(way), s = sin(way);
  const cx = c * top - p.vx, cz = s * top - p.vz, turned = hypot(cx, cz) * TURN_TIME, k = t < turned ? t * t / (2 * turned) : t - turned / 2; // his speed changes evenly until it is what the stick asks
  const vx = (p.x + p.vx * t + cx * k + c * CUT_LEAD - b.x) / t, vz = (p.z + p.vz * t + cz * k + s * CUT_LEAD - b.z) / t;
  const v = hypot(vx, vz) || 1, more = Math.min(CUT_MOST, v + BACK_SPIN * t * 0.5) / v;
  touch(w, p, mind, vx * more, vz * more, CUT_GAP);
  mind.cutUntil = w.time + t;
  return true;
}

// Standing still: the sole eases the ball to a spot in front of the foot.
function rest(b, p, dt) {
  const ease = (to, v) => v + (clamp(to * 7, -4, 4) - v) * 14 * dt;
  push(b, ease(p.x + cos(p.yaw) * FOOT - b.x, b.vx), ease(p.z + sin(p.yaw) * FOOT - b.z, b.vz), b.vy);
}

// A stride too far to touch: the runner goes and gets it. While a cut ball is on its way to him the stick
// alone steers, and with a kick or trick waiting he goes straight for the ball.
export function chaseOwnBall(w, p) {
  const b = w.state.ball, mind = w.minds[p.id], o = mind.order;
  mind.stickX = o.x; mind.stickZ = o.z;
  const dx = b.x + b.vx * 0.12 - p.x - p.vx * 0.05, dz = b.z + b.vz * 0.12 - p.z - p.vz * 0.05, d = hypot(dx, dz);
  const waiting = mind.wish.kind !== '' || (driven(w, p) && w.seats[p.team].charge !== null), coming = w.time < mind.cutUntil;
  const from = waiting ? CHASE_WAITING : coming ? CUT_REACH : CHASE_LATE, share = d > TOUCH_REACH && speedOf(b) < 1 ? 1 : ramp(d, from, from + CHASE_BLEND); // a ball lying out of reach is fetched, whatever the stick says
  if (share <= 0 || b.held) return;
  if ((waiting && d > TOUCH_REACH) || (speedOf(b) > RUN + 1.2 && !coming)) o.sprint = true; // easing off mid-stride does not leave the ball to run away
  o.x = lerp(o.x, dx / d, share); o.z = lerp(o.z, dz / d, share);
}

// The ball becomes p's. Fast balls bounce off the foot a little.
export function takeBall(w, p) {
  const b = w.state.ball, mind = w.minds[p.id], speed = hypot(b.vx - p.vx, b.vy, b.vz - p.vz), y = b.y, heavy = ramp(speed, HEAVY_FROM, HEAVY_FULL);
  if (w.pass.on && w.pass.team === p.team && w.pass.from !== p.id) w.state.stats[p.team].passesDone++;
  w.pass.on = w.shot.on = false;
  b.owner = p.id; touched(w, p);
  const stray = () => w.random.bell() * heavy * HEAVY_ERROR;
  push(b, p.vx + b.vx * 0.06 + stray(), p.vz + b.vz * 0.06 + stray(), Math.min(0, b.vy) * 0.2);
  mind.gotAt = w.time; mind.touchAt = w.time + 0.05; mind.runUntil = 0;
  if (heavy === 0) mind.safeUntil = w.time + SETTLED; // only a poor first touch can be nicked at once
  if (speed > HARD_TRAP && !p.act && !mind.wish.kind) startAct(p, mind, 'trap', wrap(bearing(p, b) - p.yaw), y);
  emitBall(w, 'trap', { id: p.id });
}

// A loose ball that moved from (ax, az) this step: the first body it meets takes it or blocks it.
export function meetPlayers(w, ax, az) {
  const b = w.state.ball, speed = ballSpeed(b), { pass, shot } = w;
  let p = null, near = TRAP_REACH;
  for (const q of w.state.players) {
    const mind = w.minds[q.id], d = segDist(q.x, q.z, ax, az, b.x, b.z);
    if (q.keeper || d > near || b.y > BODY_HEIGHT || w.time < mind.noBall || isDown(q) || (q.act && KICKS[q.act.name] && !mind.done)) continue; // the last: about to hit it first time
    near = d; p = q;
  }
  if (!p) return;
  const meant = pass.on && pass.to === p.id, can = meant ? MEANT : OTHER;
  if (shot.on ? shot.team === p.team && speed > OWN_SHOT : pass.on && pass.team === p.team && pass.to >= 0 && !meant && w.time - pass.at < LEAVE_IT) return;
  const ready = driven(w, p) || w.lastTeam === p.team || w.time - Math.max(pass.at, shot.at) > w.tune[p.team].react * 0.6;
  if (ready && b.y < can.height && speed < can.speed) {
    if (dist(b, p) < 0.4 || (b.vx - p.vx) * (b.x - p.x) + (b.vz - p.vz) * (b.z - p.z) > 0) takeBall(w, p); // else it is let come on to the foot
  } else if (near < BODY_R) deflect(w, p, ax, az, speed);
}

function deflect(w, p, ax, az, speed) {
  const b = w.state.ball, r = w.random, way = atan2(az - p.z, ax - p.x), nx = cos(way), nz = sin(way);
  const into = 1.35 * Math.min(0, b.vx * nx + b.vz * nz), stray = () => r.bell() * 0.12 * speed;
  b.vx = (b.vx - into * nx) * 0.6 + stray(); b.vz = (b.vz - into * nz) * 0.6 + stray(); b.vy = b.vy * 0.4 + r() * 0.1 * speed;
  b.x = p.x + nx * (BODY_R + BALL_R + 0.02); b.z = p.z + nz * (BODY_R + BALL_R + 0.02); keepInCage(b);
  w.minds[p.id].noBall = w.time + 0.15;
  touched(w, p, false); setLoose(w);
  emitBall(w, 'block', { id: p.id, speed });
}

// An opponent right on top of a ball that has run away from its owner simply takes it.
export function nickBall(w) {
  const b = w.state.ball, owner = w.state.players[b.owner], away = dist(b, owner);
  if (owner.keeper || b.y > 0.5 || w.time < w.minds[owner.id].safeUntil || away < FAR_TOUCH || isTricking(owner)) return;
  const p = w.men[1 - owner.team].find((q) => canAct(q) && w.minds[q.id].offFoot <= 0 && w.time > w.minds[q.id].noBall && dist(b, q) < Math.min(STEAL_REACH, away - 0.15));
  if (!p) return;
  w.minds[owner.id].noBall = w.time + ROBBED;
  w.state.stats[p.team].tackles++;
  takeBall(w, p);
  emitBall(w, 'tackle', { id: p.id, on: owner.id, won: true });
}
