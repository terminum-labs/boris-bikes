// Beating a man. One button: the match picks the move that suits what he is doing, the stick picks the side to go.
import { sin, cos, atan2, hypot } from './exact.js';
import { push } from './ball.js';
import { clamp, wrap, dist, bearing, speedOf, least } from './maths.js';
import { MOVES, startAct, canAct, isActing, isDown } from './moves.js';
import { setUp } from './strike.js';
import { driven, emit, touched } from './world.js';
//   square on and close, you run at him   nutmeg, through his legs
//   he lunges, or charges from further    drag-back: he runs by, then you go
//   anything else                         step-over, and away past him on the side you lean to
//   stick pulled back                     drag-back, and turn away
// He buys the feint the moment it starts, so what matters is when: too far off and nobody is fooled, too late and his leg
// is already there. Nobody is fooled twice running, and every trick costs a little stamina.

const REACH = 2.9, TOO_NEAR = 0.55; // m, between which a man can be fooled
const FRONT = 1.25; // rad either side of the way you are going
const CHARGING = 3.4; // m/s towards you that counts as diving in
const MEG_NEAR = 0.6, MEG_FAR = 2.15, MEG_SQUARE = 0.75, MEG_ACROSS = 2.2, MEG_BACK = 1.6; // m, m, rad, m/s: his legs are open to you
const LEAN_SIDE = 0.3; // rad off his line before the stick counts as picking a side
const TURN_BACK = 2.2; // rad off your run that counts as pulling back
const BALL_NEAR = 1, MEG_AHEAD = 0.1; // m
const FOOLED = 0.62, FOOLED_YOU = 0.34; // s a beaten man goes the wrong way: the computer's, and you
const SURE_COMPUTER = 0.5; // chance a computer player's trick is bought. For yours, see `fooled` in levels.js
const WISE = 2.2; // s before the same man can be fooled again
const COST = 0.06; // stamina
const EXIT_TIME = 0.47; // s you are carried past him, unless the stick says otherwise
const EXIT_WIDE = { stepover: 0.62, dragback: 0.8, nutmeg: 0 }; // rad off his line

/** The man a trick would beat now, or null. */
export function beatable(w, p) {
  const way = speedOf(p) > 1 ? atan2(p.vz, p.vx) : p.yaw;
  return least(w.men[1 - p.team], (o) => {
    const d = dist(o, p);
    return !isDown(o) && d < REACH && d > TOO_NEAR && Math.abs(wrap(bearing(p, o) - way)) < FRONT ? d : Infinity;
  });
}

export const wary = (w, o) => w.time < w.minds[o.id].wiseUntil;

// The trick that suits this moment against o (or nobody), with the stick at (x, z).
const PICK = { name: '', side: 1, x: 0, z: 0 };
function choose(w, p, o, x, z) {
  const leaning = hypot(x, z) > 0.3, stick = atan2(z, x), line = o ? bearing(p, o) : p.yaw, lean = leaning ? wrap(stick - line) : 0;
  const back = leaning && Math.abs(wrap(stick - p.yaw)) > TURN_BACK, chosen = Math.abs(lean) > LEAN_SIDE, d = o ? dist(o, p) : 0;
  const diving = o && (isActing(o, 'tackle') || isActing(o, 'slide'));
  const along = o ? o.vx * cos(line) + o.vz * sin(line) : 0, across = o ? Math.abs(o.vz * cos(line) - o.vx * sin(line)) : 0;
  const legsOpen = d > MEG_NEAR && d < MEG_FAR && across < MEG_ACROSS && along < MEG_BACK && Math.abs(wrap(o.yaw - bearing(o, p))) < MEG_SQUARE;
  // Nobody picked a side: towards the middle of the pitch.
  PICK.side = chosen ? Math.sign(lean) : p.z * cos(line) > 0 ? -1 : 1;
  PICK.name = back || diving ? 'dragback' : legsOpen && !chosen ? 'nutmeg' : along < -CHARGING ? 'dragback' : 'stepover';
  const exit = back ? stick : line + PICK.side * EXIT_WIDE[PICK.name];
  PICK.x = cos(exit); PICK.z = sin(exit);
}

/** (x, z) is the stick: which side to go, or nothing. True once it has begun. */
export function startTrick(w, p, x, z) {
  const b = w.state.ball, mind = w.minds[p.id], o = beatable(w, p);
  if (b.owner !== p.id || b.held || !canAct(p) || b.y > 0.5 || dist(b, p) > BALL_NEAR) return false;
  choose(w, p, o, x, z);
  const { name, side } = PICK, nutmeg = name === 'nutmeg';
  if (nutmeg && (b.x - p.x) * cos(p.yaw) + (b.z - p.z) * sin(p.yaw) < MEG_AHEAD) return false; // not poked through from behind him: it waits
  startAct(p, mind, name, nutmeg ? 0 : name === 'dragback' ? Math.PI : side * Math.PI / 2);
  b.vx = p.vx; b.vz = p.vz;
  if (nutmeg) setUp(p, b, p.yaw, p.act.contact);
  p.stamina = Math.max(0, p.stamina - COST);
  mind.exitX = PICK.x; mind.exitZ = PICK.z; mind.exitUntil = w.time + p.act.contact + EXIT_TIME;
  const beat = !!o && !wary(w, o) && w.random() < (driven(w, p) ? w.tune[o.team].fooled : SURE_COMPUTER);
  mind.fooled = beat ? o.id : -1;
  if (beat) fool(w, p, o, name, side, MOVES[name].contact + (driven(w, o) ? FOOLED_YOU : FOOLED));
  emit(w, 'trick', p.x, 0, p.z, { id: p.id, name, on: mind.fooled });
  return true;
}

// Sent the wrong way: to the side of the feint, or, if he was diving in, on past you.
function fool(w, p, o, name, side, secs) {
  const m = w.minds[o.id], mind = w.minds[p.id], until = w.time + secs, past = name === 'dragback';
  const way = bearing(p, o) + side * (past ? -2.53 : -1.77), pace = past ? clamp(speedOf(o), 2, 4.5) : name === 'nutmeg' ? 0.5 : 2.4;
  Object.assign(m, { offFoot: secs, offX: cos(way) * pace, offZ: sin(way) * pace, tryAt: until + 0.2, commitUntil: 0, wiseUntil: w.time + WISE, noBall: Math.max(m.noBall, until) });
  m.wish.kind = '';
  if (isActing(o, 'tackle')) m.done = true; // his leg comes down on nothing
  mind.passThrough = o.id; mind.passUntil = until;
}

export function trickContact(w, p) {
  const mind = w.minds[p.id], b = w.state.ball, { name } = p.act, o = w.state.players[mind.fooled], run = Math.max(3.6, speedOf(p));
  mind.done = true;
  if (b.owner !== p.id) return;
  if (name === 'dragback') { push(b, mind.exitX * 1.6 - cos(p.yaw) * 2.6, mind.exitZ * 1.6 - sin(p.yaw) * 2.6, b.vy); p.vx *= 0.3; p.vz *= 0.3; }
  else {
    const through = name === 'nutmeg' && o, v = through ? Math.max(6.4, run + 2.4) : run + 1.7;
    if (through) {
      const way = bearing(b, o); mind.exitX = cos(way); mind.exitZ = sin(way);
      w.state.stats[p.team].nutmegs++;
      emit(w, 'nutmeg', o.x, 0, o.z, { id: p.id, on: o.id });
    }
    push(b, mind.exitX * v, mind.exitZ * v, b.vy);
  }
  mind.touchAt = w.time + 0.2; touched(w, p); w.path.stale = true;
}

/** Out of a trick you are carried past him at full speed. Pull the stick well away from it and it lets go. */
export function exitTrick(w, p) {
  const mind = w.minds[p.id], o = mind.order;
  mind.burst = false;
  if (w.time > mind.exitUntil || w.state.ball.owner !== p.id || (isActing(p, 'dragback') && !mind.done)) return;
  const len = hypot(o.x, o.z);
  if (len > 0.3 && (o.x * mind.exitX + o.z * mind.exitZ) / len < -0.2) { mind.exitUntil = 0; return; }
  o.x = mind.exitX; o.z = mind.exitZ; o.sprint = true; mind.burst = p.stamina > 0.05;
}
