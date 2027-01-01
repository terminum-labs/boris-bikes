// Where everyone without the ball should be: one man presses, one covers, the rest mark,
// and in possession they look for open spots around the ball.
import { sin, cos, hypot } from './exact.js';
import { clamp, dist, LEAST, least, SPOT, towards } from './maths.js';
import { runTime } from './movement.js';
import { MEET, meetBall } from './path.js';
import { HALF_L, HALF_W, attack, homeX } from './pitch.js';
import { placeValue, openness, laneMargin, inCage } from './value.js';
import { isDown } from './moves.js';
import { driven } from './world.js';

const REVIEW = 0.1; // s between looks at who presses
const KEEP_CHASER = 0.18, KEEP_RECEIVER = 0.35; // s another man must be quicker by to take over, and from the man a pass was meant for
const COVER_BACK = 3.6; // m goal-side of the ball
const SPOT_EVERY = 0.4; // s between looking for a better supporting spot
const SPOT_STEP = 2.1; // m between spots considered
const SPACING = 4.2; // m teammates like between them
const EDGE = 0.9; // m from the walls
const RUN_CHANCE = 0.2; // a supporting forward's chance of a run in behind, each look
// The diamond in possession, m from the ball for keeper, back, left, right and front.
const WITH = { x: [0, -5, 1.5, 1.5, 6.5], z: [0, 0, -6.2, 6.2, 0] };

// Seconds for q to get to the ball, owned or not.
export function timeToBall(w, q) {
  const b = w.state.ball, dx = b.x - q.x, dz = b.z - q.z, d = hypot(dx, dz) || 1;
  return b.owner < 0 ? meetBall(w, q) : runTime(d - 0.5, (q.vx * dx + q.vz * dz) / d);
}

export function updateLead(w, team) {
  const lead = w.lead[team], { ball: b, players } = w.state;
  if (w.time < lead.at) return;
  lead.at = w.time + REVIEW; lead.marks.fill(-1);
  if (b.owner >= 0 && players[b.owner].team === team) { lead.chaser = b.owner; lead.cover = -1; lead.chaseT = 0; return; }
  pickChaser(w, team, lead);
  const busy = (q) => q.id === lead.chaser || q.id === lead.cover || driven(w, q) || lead.marks[w.minds[q.id].slot] >= 0;
  towards(b.x, b.z, homeX(team), 0, COVER_BACK);
  lead.cover = -1; lead.cover = least(w.men[team], (q) => (busy(q) ? Infinity : dist(q, SPOT))).id;
  // The most dangerous free opponents are marked first, each by the nearest spare man.
  const foes = w.men[1 - team].filter((o) => o.id !== b.owner).sort((o, q) => placeValue(q.team, q.x, q.z) - placeValue(o.team, o.x, o.z));
  for (const threat of foes) {
    const man = least(w.men[team], (q) => (busy(q) ? Infinity : dist(q, threat)));
    if (man) lead.marks[w.minds[man.id].slot] = threat.id;
  }
}

function pickChaser(w, team, lead) {
  const { ball: b } = w.state, receiver = w.pass.on ? w.pass.to : -1;
  // The person's man counts as going for it only if they are in fact steering there, or it comes to him.
  const idle = (q) => { const o = w.minds[q.id].order, dx = b.x - q.x, dz = b.z - q.z, d = hypot(dx, dz); return driven(w, q) && d > 1.6 && (b.owner >= 0 || dist(MEET, q) > 1.6) && o.x * dx + o.z * dz < 0.3 * d; };
  lead.chaser = least(w.men[team], (q) => timeToBall(w, q) + Math.max(0, w.minds[q.id].offFoot) + (isDown(q) ? 0.6 : 0) + (idle(q) ? 0.8 : 0)
    - (q.id === lead.chaser ? KEEP_CHASER : 0) - (q.id === receiver ? KEEP_RECEIVER : 0)).id;
  lead.chaseT = LEAST.cost;
}

// Sets where p should go when somebody else has the ball or is getting it.
export function takePosition(w, p) {
  const b = w.state.ball, mind = w.minds[p.id], lead = w.lead[p.team], home = homeX(p.team), man = lead.marks[mind.slot];
  mind.hurry = w.time < mind.runUntil;
  if (mind.hurry) { mind.x = mind.runX; mind.z = mind.runZ; return; }
  if (b.owner >= 0 ? w.state.players[b.owner].team === p.team : w.lastTeam === p.team && lead.chaseT < w.lead[1 - p.team].chaseT) { support(w, p, mind); return; }
  if (p.id === lead.cover) towards(b.x, b.z, home, 0, Math.min(COVER_BACK, 0.5 * hypot(home - b.x, b.z)));
  else if (man >= 0) { // goal-side of him, and a little towards the ball to be near the pass
    const o = w.state.players[man], x = o.x + o.vx * 0.25, z = o.z + o.vz * 0.25, back = w.tune[p.team].marking * (0.6 + 0.4 * clamp(dist(b, o) / 8, 0, 1.5));
    towards(x, z, home, 0, back * 0.75); towards(SPOT.x, SPOT.z, b.x, b.z, back * 0.4);
  } else return;
  mind.x = inCage(SPOT.x, HALF_L, EDGE); mind.z = inCage(SPOT.z, HALF_W, EDGE);
  mind.hurry = dist(mind, p) > 3.5;
}

// The best spot around his place in the diamond: open, in line for a pass, dangerous, and not on top of a teammate.
function support(w, p, mind) {
  if (w.time < mind.spotAt) return;
  mind.spotAt = w.time + SPOT_EVERY * (0.8 + 0.4 * w.random());
  const b = w.state.ball, side = attack(p.team), front = mind.slot === 4;
  const ax = inCage(b.x + WITH.x[mind.slot] * side, HALF_L, front ? 2.6 : 4), az = inCage(b.z * (front ? -0.35 : 0.2) + WITH.z[mind.slot] * side, HALF_W, 1.4);
  let best = -9, x = ax, z = az;
  for (let k = 0; k < 8; k++) {
    const step = k ? SPOT_STEP : 0, sx = inCage(ax + cos(k * 0.9) * step, HALF_L, 1.4), sz = inCage(az + sin(k * 0.9) * step, HALF_W, EDGE);
    const score = Math.min(3, openness(w, p.team, sx, sz)) * 0.3 + clamp(laneMargin(w, p.team, b.x, b.z, sx, sz, 11), -1, 1) * 0.45
      + placeValue(p.team, sx, sz) * 1.6 - crowding(w, p, sx, sz) - hypot(sx - p.x, sz - p.z) * 0.03;
    if (score > best) { best = score; x = sx; z = sz; }
  }
  mind.x = x; mind.z = z;
  // Now and then a burst past the defence, which is what a through ball needs.
  if (mind.slot > 1 && p.stamina > 0.45 && p.x * side < HALF_L - 6 && b.owner >= 0 && w.random() < RUN_CHANCE * (front ? 1 : 0.5)) {
    mind.runX = inCage(p.x + side * 5.5, HALF_L, 2.4); mind.runZ = p.z * 0.75; mind.runUntil = w.time + 0.9;
  }
}

function crowding(w, p, x, z) {
  let sum = 0;
  for (const q of w.men[p.team]) {
    const at = q.id === w.state.ball.owner || driven(w, q) ? q : w.minds[q.id];
    if (q !== p) sum += Math.max(0, 1 - hypot(at.x - x, at.z - z) / SPACING) * 0.6;
  }
  return sum;
}
