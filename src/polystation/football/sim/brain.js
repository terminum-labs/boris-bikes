// What a computer player does: on the ball (shoot, pass, run, trick), going for it, or helping.
// It asks for the same moves a person has, through the same functions.
import { sin, cos, atan2, hypot } from './exact.js';
import { AIM, loftTime, aimAt } from './aim.js';
import { startTackle } from './duel.js';
import { clamp, ramp, wrap, dist, SPOT, towards } from './maths.js';
import { faceBall } from './movement.js';
import { canAct } from './moves.js';
import { MEET, receiveBall } from './path.js';
import { HALF_L, HALF_W, MOUTH, attack, homeX } from './pitch.js';
import { askKick } from './strike.js';
import { takePosition } from './tactics.js';
import { beatable, wary, startTrick } from './tricks.js';
import { shotValue, placeValue, openness, laneMargin, raceMargin, laneChance } from './value.js';

/** The person playing for his side has asked him to press. */
const called = (w, p) => w.seats[p.team].call && w.seats[p.team].caller === p.id;

const SETTLE = 0.6; // share of reaction time before the first decision on the ball
const AHEAD = 2.4; // m looked ahead when choosing where to run
const WAYS = 4, WAY_STEP = 0.42; // directions considered either side of the goal, rad apart
const COMMIT = 0.7; // s a defender goes in for once he decides to
const ROUND = 0.7; // m to the side, when going round a man shielding the ball
const TACKLE_FROM = 1.3, TACKLE_CLOSE = 0.6; // m, the second for a ball he is shielding
const SLIDE_NEAR = 1.7, SLIDE_FAR = 3; // m
const PATIENCE = 1.2, PATIENCE_PACE = 4; // s a man may keep the ball far away before being chased, then m a second further
const LONG_HOLD = 5; // s on the ball over which passing looks better and better

export function think(w, p) {
  const mind = w.minds[p.id], b = w.state.ball, o = mind.order, tune = w.tune[p.team], lead = w.lead[p.team], mine = b.owner === p.id;
  if (w.time >= mind.think) {
    mind.think = w.time + tune.think * (0.8 + 0.4 * w.random());
    if (mine) onBall(w, p, mind, tune);
    else if (lead.chaser !== p.id) takePosition(w, p);
  }
  o.face = o.sprint = false;
  if (mine) { o.x = mind.carryX; o.z = mind.carryZ; o.sprint = mind.carryFast; return; }
  if (lead.chaser === p.id || called(w, p)) {
    if (b.owner < 0) { receiveBall(w, p); goTo(p, o, MEET.x, MEET.z, true); return; }
    if (w.state.players[b.owner].team !== p.team) { press(w, p, mind, o, tune); return; }
  }
  goTo(p, o, mind.x, mind.z, mind.hurry);
  if (dist(mind, p) < 2.5) faceBall(o, p, b);
}

function goTo(p, o, x, z, hurry) {
  const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz), k = d < 0.12 ? 0 : Math.min(2.2, 1 / d); // slower inside the last half metre
  o.x = dx * k; o.z = dz * k;
  o.sprint = hurry && d > 1.6 && p.stamina > 0.12;
}

// Closing down: stand off goal-side, wait, then go in.
function press(w, p, mind, o, tune) {
  const b = w.state.ball, man = w.state.players[b.owner], home = homeX(p.team), d = dist(b, p), { gotAt } = w.minds[man.id];
  const waited = Math.max(0, w.time - Math.min(gotAt, w.still.at) - PATIENCE); // s, losing it for a moment and standing on it again does not start the wait afresh
  const tooFar = b.held || (b.x * attack(p.team) > tune.pressX + PATIENCE_PACE * waited && !w.seats[p.team].call); // up the pitch
  const shielded = (b.x - man.x) * (p.x - man.x) + (b.z - man.z) * (p.z - man.z) < 0; // the man's body is in between
  if (!tooFar && canAct(p) && mind.offFoot <= 0 && w.time > mind.tryAt) {
    if (w.time > mind.commitUntil && d < tune.contain + 1.2 && w.random() < (tune.tackle * (1 + 2 * waited)) / 60) mind.commitUntil = w.time + COMMIT;
    const clear = (man.x - p.x) * man.vx + (man.z - p.z) * man.vz > 3 * d && d > SLIDE_NEAR && d < SLIDE_FAR && w.random() < tune.tackle / 120; // he is running away
    // Nobody tackles the instant a man gets the ball: he has to be seen to have it.
    if (w.time > gotAt + tune.react && (clear || (w.time < mind.commitUntil && d < (shielded ? TACKLE_CLOSE : TACKLE_FROM)))) {
      startTackle(w, p, clear ? 'slide' : 'tackle', 0, 0);
      mind.tryAt = w.time + (clear ? 1.6 : 0.9 / (1 + waited)); mind.commitUntil = 0;
      return;
    }
  }
  if (!tooFar && w.time < mind.commitUntil) {
    // With his back turned he has to be gone round, to the side the ball is on.
    const mx = man.x - p.x, mz = man.z - p.z, round = shielded ? ROUND / (hypot(mx, mz) || 1) * (Math.sign(mx * (b.z - p.z) - mz * (b.x - p.x)) || 1) : 0;
    goTo(p, o, b.x + b.vx * 0.15 - mz * round, b.z + b.vz * 0.15 + mx * round, d > 2);
    return;
  }
  towards(b.x + b.vx * 0.2, b.z + b.vz * 0.2, home, 0, tooFar ? (b.held ? 7 : 5) : Math.min(tune.contain / (1 + 0.5 * waited), 0.6 * hypot(home - b.x, b.z)));
  goTo(p, o, SPOT.x, SPOT.z, !tooFar && d > 3.2);
  if (tooFar || d < 3.2) faceBall(o, p, b);
}

const pick = { score: 0, kind: '', to: -1 };
function offer(score, kind, to) { if (score > pick.score) { pick.score = score; pick.kind = kind; pick.to = to; } }

function onBall(w, p, mind, tune) {
  const b = w.state.ball, held = w.time - mind.gotAt, noise = () => (w.random() - 0.5) * 2 * tune.judgement, stay = carry(w, p, mind);
  if (mind.wish.kind || held < tune.react * SETTLE || trick(w, p, tune)) return;
  pick.score = stay - 0.1 * ramp(held, 0.8, LONG_HOLD) + noise(); pick.kind = '';
  const view = shotValue(p.team, b.x, b.z), corner = (z) => laneMargin(w, p.team, b.x, b.z, attack(p.team) * HALF_L, z, 22);
  const left = corner(-1.1), right = corner(1.1);
  if (view > 0.05) offer(view * (0.55 + 0.5 * ramp(Math.max(left, right), -0.4, 0.5)) + 0.03 + noise(), 'shoot', -1);
  for (const m of w.state.players) if (m.team === p.team && m !== p && dist(m, b) > 2.2) passes(w, p, m, noise());
  if (pick.kind === 'shoot') shoot(w, p, left + w.random() * 0.4 > right + w.random() * 0.4 ? -1 : 1);
  else if (pick.kind) askKick(w, p, pick.kind, 0, 0, 0, 0.5, pick.to);
}

// At a corner, now and then placed from middling range.
function shoot(w, p, side) {
  const b = w.state.ball, r = w.random, dx = attack(p.team) * HALF_L - b.x, dz = side * (MOUTH - 0.35 - r() * 0.3) - b.z, d = hypot(dx, dz);
  askKick(w, p, d > 6 && d < 12 && r() < 0.3 ? 'finesse' : 'shoot', clamp(0.35 + 0.2 * r() + 0.35 * ramp(d, 4, 13), 0, 0.9), dx / d, dz / d, 0.5);
}

function passes(w, p, m, noise) {
  const b = w.state.ball, lane = (speed) => laneMargin(w, p.team, b.x, b.z, AIM.x, AIM.z, speed), race = (time) => raceMargin(w, p.team, AIM.x, AIM.z, time);
  aimAt(w, p, m, 'pass');
  const margin = lane(AIM.speed * 0.85), d = dist(m, b);
  offer(worth(w, p, laneChance(margin)) - (m.keeper ? 0.05 : 0) + noise, 'pass', m.id);
  if (m.keeper) return;
  if (margin < 0.1 && d > 5.5) offer(worth(w, p, 0.7 * ramp(race(loftTime(d)), -0.7, 0.1)) + noise, 'loft', m.id);
  if ((m.x - b.x) * attack(p.team) < -1) return;
  aimAt(w, p, m, 'through');
  offer(worth(w, p, 0.5 * laneChance(lane(AIM.speed * 0.8)) * ramp(race(AIM.time), -0.5, 0.3)) + noise, 'through', m.id);
}

// Expected gain of getting the ball to AIM, less what losing it there would cost.
function worth(w, p, chance) {
  const { x, z } = AIM, room = 0.55 + 0.45 * ramp(openness(w, p.team, x, z), 0.6, 3);
  return chance * placeValue(p.team, x, z) * room - (1 - chance) * (0.02 + 0.5 * placeValue(1 - p.team, x, z));
}

// Picks the way to run with the ball and returns how good keeping it is.
function carry(w, p, mind) {
  const goalWay = atan2(-p.z, attack(p.team) * HALF_L - p.x);
  let best = -9, way = goalWay, room = 0;
  for (let k = -WAYS; k <= WAYS; k++) {
    const a = goalWay + k * WAY_STEP, x = p.x + cos(a) * AHEAD, z = p.z + sin(a) * AHEAD;
    if (Math.abs(x) > HALF_L - 0.6 || Math.abs(z) > HALF_W - 0.6) continue;
    const near = openness(w, p.team, x, z), keep = 0.35 + 0.6 * ramp(near, 0.4, 2.6);
    const score = placeValue(p.team, x, z) * keep - 0.035 * (1 - keep) - 0.012 * Math.abs(wrap(a - p.yaw));
    if (score > best) { best = score; way = a; room = near; }
  }
  mind.carryX = cos(way); mind.carryZ = sin(way);
  mind.carryFast = room > 2.4 && p.stamina > 0.3;
  return best;
}

// The better the level, the more often he tries one.
function trick(w, p, tune) {
  const o = w.random() < tune.trick ? beatable(w, p) : null;
  return o !== null && !wary(w, o) && startTrick(w, p, 0, 0);
}
