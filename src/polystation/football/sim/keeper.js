// Both keepers, always played by the computer: stand on the angle, react late, dive, hold or
// push wide, then get the ball out again.
import { sin, cos, hypot } from './exact.js';
import { ballSpeed, push, keepInCage } from './ball.js';
import { clamp, lerp, ramp, wrap, dist, bearing, segDist, least, SPOT, towards } from './maths.js';
import { MOVES, startAct, canAct, isActing } from './moves.js';
import { PATH_DT, MEET, meetBall } from './path.js';
import { PITCH, HALF_L, MOUTH, attack, homeX } from './pitch.js';
import { askKick } from './strike.js';
import { openness } from './value.js';
import { PER_TEAM, touched, emitBall, setLoose } from './world.js';

const STAND_NEAR = 0.7, STAND_FAR = 2.3; // m off the line for a close and a distant ball
const RUSH_FROM = 8, RUSH_OUT = 2.6, RUSH_STOP = 1.05; // m: one on one, how near the ball must be, how far out he comes, how near he gets
const BOX_X = 5.5, BOX_Z = 5; // m, where he goes for loose balls
const STAND_SLIP = 1.4; // share of the level's keeper error that shows in where he stands
const STEP_REACH = 0.5, ARMS = 0.75; // m he covers without diving, and m of a dive that is arm rather than movement
const DIVE_SPEED = 4.6, DIVE_DRAG = 1.1, DIVE_WAIT = 0.52; // m/s, 1/s, s before the ball arrives that he goes
const HAND_REACH = 1.12, HAND_OUT = 0.2, HAND_HIGH = 2.15; // m at full stretch, s to get there, m up
const BLOCK = 0.55; // m either side that a man on his feet covers
const SAFE_SPEED = 9; // m/s he always holds
const IN_ARMS = { y: 1.05, out: 0.32, aside: 0 }, ON_GROUND = { y: 0.2, out: 0.22, aside: 0.92 }, STOOPED = { y: 0.32, out: 0.5, aside: 0 }; // m, his hands from his middle
const STOOP_BELOW = 0.85, STOOP_TIME = 0.3; // m, a ball lower than this is bent for; s before he straightens up
const HAND_PULL = 0.35, LIFT_PULL = 0.1; // share of the way to his hands the ball goes in a step, and slower when it comes up with them
const RISE = 0.5; // s after a dive before he can turn freely

export function keeperThinks(w, p) {
  const b = w.state.ball, mind = w.minds[p.id], o = mind.order, home = homeX(p.team);
  o.face = true; o.sprint = false; o.yaw = bearing(p, b);
  if (b.owner === p.id) { holdBall(w, p, mind, o); return; }
  if (readShot(w, p, mind)) { meetShot(w, p, mind, o); return; }
  if (b.owner < 0 && Math.abs(b.x - home) < BOX_X && Math.abs(b.z) < BOX_Z && firstThere(w, p)) {
    meetBall(w, p, 0.3); goTo(p, o, MEET.x, MEET.z, true);
    return;
  }
  // Nobody stands exactly on the angle. The mistake changes now and then, not every step.
  if (w.time >= mind.slipAt) { mind.misread = w.random.bell() * w.tune[p.team].keeperError * STAND_SLIP; mind.slipAt = w.time + 0.9; }
  const d = hypot(b.x - home, b.z), rush = d < RUSH_FROM && b.owner >= 0 && w.state.players[b.owner].team !== p.team && alone(w, p, home);
  towards(home, 0, b.x, b.z, rush ? clamp(d - RUSH_STOP, 0.5, RUSH_OUT) : lerp(STAND_NEAR, STAND_FAR, ramp(d, 3, 12)));
  goTo(p, o, SPOT.x, clamp(SPOT.z + mind.misread, -MOUTH - 0.4, MOUTH + 0.4), false);
}

function goTo(p, o, x, z, hurry) {
  const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz), k = d > 0.06 ? Math.min(2.2, 1 / d) : 0;
  o.x = dx * k; o.z = dz * k;
  o.sprint = hurry && d > 1.5; o.face = !o.sprint;
}

function firstThere(w, p) {
  const mine = meetBall(w, p, 0.3);
  return w.state.players.every((q) => q.keeper || meetBall(w, q) > mine);
}

// Nobody of his own side between the ball and the goal.
const alone = (w, p, home) => w.men[p.team].every((q) => segDist(q.x, q.z, w.state.ball.x, w.state.ball.z, home, 0) > 1.1);

// Is the loose ball going to cross the line in or near the goal? Notes where, and when he will have seen it.
function readShot(w, p, mind) {
  const b = w.state.ball, side = -attack(p.team), t = (HALF_L - b.x * side) / (b.vx * side), tune = w.tune[p.team], { path } = w;
  if (b.owner >= 0 || b.vx * side < 3.5 || t > 1.7 || t < 0) return false;
  const at = (t + w.time - path.at) / PATH_DT, n = Math.floor(at);
  mind.crossZ = lerp(path.z[n], path.z[n + 1], at - n); mind.crossY = path.y[n];
  if (Math.abs(mind.crossZ) > MOUTH + 0.4 || mind.crossY > PITCH.GOAL_H + 0.35) return false;
  if (mind.seenShot !== w.mark) {
    mind.seenShot = w.mark; mind.luck = w.random();
    mind.seenAt = w.time + tune.keeperReact * (0.85 + 0.55 * w.random());
    mind.misread = w.random.bell() * tune.keeperError * ramp(ballSpeed(b), 6, 20);
  }
  return true;
}

function meetShot(w, p, mind, o) {
  const b = w.state.ball, t = (p.x - b.x) / b.vx;
  o.x = o.z = 0;
  if (w.time < mind.seenAt || !canAct(p) || t < 0.02) return;
  const gap = lerp(b.z, mind.crossZ, clamp((p.x - b.x) / (homeX(p.team) - b.x), 0, 1)) + mind.misread - p.z, far = Math.abs(gap), side = Math.sign(gap);
  if (far > 0.12) o.z = clamp(gap * 3, -1, 1);
  if (far < STEP_REACH || t > DIVE_WAIT) return;
  startAct(p, mind, 'dive', wrap(side * Math.PI / 2 - p.yaw), clamp(mind.crossY, 0.1, 2), clamp(t, 0.1, 0.6));
  mind.done = true; mind.turning = false; mind.downFor = MOVES.dive.dur + RISE;
  Object.assign(mind.drive, { x: 0, z: side * clamp((far - ARMS) / t, 0.8, DIVE_SPEED), t: 0.6, drag: DIVE_DRAG });
}

const diveSide = (p) => Math.sign(sin(p.yaw + p.act.dir));

// Did either keeper get to the ball as it moved from (ax, az) this step?
export function keepersMeet(w, ax, az) {
  const b = w.state.ball;
  for (const p of [w.state.players[0], w.state.players[PER_TEAM]]) {
    const mind = w.minds[p.id], diving = isActing(p, 'dive') && p.act.t < 0.75, speed = ballSpeed(b);
    if (b.y > HAND_HIGH || w.time < mind.noBall || Math.abs(p.x - b.x) > 1.5) continue;
    let gap = segDist(p.x, p.z, ax, az, b.x, b.z), reach = speed < SAFE_SPEED || w.time >= mind.seenAt ? BLOCK : 0.36 + 0.6 * mind.luck * w.tune[p.team].hands; // caught cold, luck decides
    if (diving) {
      const k = clamp((p.x - ax) / (b.x - ax || 1), 0, 1), tip = p.z + diveSide(p) * HAND_REACH * (0.35 + 0.65 * clamp(p.act.t / HAND_OUT, 0, 1));
      gap = segDist(lerp(ax, b.x, k), lerp(az, b.z, k), p.x, p.z, p.x, tip); reach = Math.abs(b.y - p.act.height) < 0.8 ? 0.13 + 0.2 * mind.luck : 0;
    }
    if (gap < reach) { save(w, p, mind, speed, diving); return true; }
  }
  return false;
}

function save(w, p, mind, speed, diving) {
  const b = w.state.ball, r = w.random, tune = w.tune[p.team], stats = w.state.stats;
  const shot = w.shot.on && w.shot.team !== p.team && mind.seenShot === w.mark && Math.abs(mind.crossZ) < MOUTH && mind.crossY < PITCH.GOAL_H;
  if (shot) {
    stats[p.team].saves++;
    if (!w.shot.target) { w.shot.target = true; stats[1 - p.team].onTarget++; }
  }
  const held = speed < SAFE_SPEED || r() < tune.hands * (1 - 0.55 * ramp(speed, 12, 26)) * (diving ? 0.6 : 1);
  if (speed > 5 || shot) emitBall(w, 'save', { id: p.id, kind: held ? 'catch' : 'parry' });
  if (held) { gather(w, p, mind, diving); return; }
  // Pushed towards the side wall and up, away from the space in front of goal.
  const side = diving ? diveSide(p) : Math.sign(b.z - p.z) || 1;
  push(b, attack(p.team) * (0.6 + r() * 1.8), side * (5.5 + r() * 3 + speed * 0.08), 1.2 + r() * 2, 0.2);
  mind.noBall = w.time + 0.45;
  if (!diving && canAct(p)) startAct(p, mind, 'parry', side, b.y);
  touched(w, p, false); setLoose(w); w.shot.on = w.pass.on = false;
}

function gather(w, p, mind, diving) {
  const b = w.state.ball;
  if (w.pass.on && w.pass.team === p.team) w.state.stats[p.team].passesDone++;
  if (!diving && canAct(p)) startAct(p, mind, 'catch', wrap(bearing(p, b) - p.yaw), b.y);
  setLoose(w); touched(w, p);
  b.owner = p.id; b.held = true; w.shot.on = w.pass.on = false;
  mind.holdUntil = w.time + (diving ? 1.4 : 0.8);
}

// Smothers the ball at an attacker's feet when it is a stride away from them.
export function keepersSmother(w, dt) {
  const b = w.state.ball, o = w.state.players[b.owner], p = w.state.players[(1 - o.team) * PER_TEAM], mind = w.minds[p.id];
  if (b.held || b.y > 1 || !canAct(p) || w.time < mind.noBall || Math.abs(p.x - homeX(p.team)) > BOX_X + 1) return;
  if (dist(b, p) > 0.8 || dist(b, o) < 0.35 || w.random() > w.tune[p.team].hands * 6 * dt) return;
  w.minds[o.id].noBall = w.time + 0.5;
  emitBall(w, 'save', { id: p.id, kind: 'catch' });
  gather(w, p, mind, false);
}

// The ball stays in his hands until the throw lets go: on the ground after a dive, low while he stoops, then in his arms.
export function carryInHands(w) {
  const b = w.state.ball, p = w.state.players[b.owner], { act } = p, c = cos(p.yaw), s = sin(p.yaw);
  const dive = isActing(p, 'dive'), low = isActing(p, 'catch') && act.height < STOOP_BELOW && act.t < STOOP_TIME;
  const hands = dive ? ON_GROUND : low ? STOOPED : IN_ARMS, aside = dive ? hands.aside * Math.sign(act.dir) : 0, y = dive && act.t < act.contact ? Math.max(hands.y, act.height) : hands.y;
  const k = dive || low || b.y > 0.9 ? HAND_PULL : LIFT_PULL;
  push(b, p.vx, p.vz, 0, 0);
  b.x += (p.x + c * hands.out - s * aside - b.x) * k; b.z += (p.z + s * hands.out + c * aside - b.z) * k; b.y += (y - b.y) * k;
  keepInCage(b); // arms, not ball, go through a wall
}

function holdBall(w, p, mind, o) {
  const b = w.state.ball, side = attack(p.team);
  if (!b.held) { b.held = true; mind.holdUntil = w.time + 0.8; }
  goTo(p, o, -side * (HALF_L - 2), clamp(p.z, -1.5, 1.5), false); o.yaw = side > 0 ? 0 : Math.PI;
  if (w.time < mind.holdUntil || !canAct(p) || mind.wish.kind) return;
  const man = least(w.men[p.team], (m) => (dist(m, p) < 3 ? Infinity : -openness(w, p.team, m.x, m.z)));
  if (man) askKick(w, p, 'throw', 0, 0, 0, 0.6, man.id);
}
