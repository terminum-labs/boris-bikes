// Winning the ball: tackles and slides. Beating a man is in tricks.js.
import { sin, cos, atan2, hypot } from './exact.js';
import { send } from './ball.js';
import { HUMAN } from './levels.js';
import { clamp, wrap, dist, speedOf, segDist } from './maths.js';
import { MOVES, startAct, canAct, isActing, isTricking, HUMAN_SLIDE_CONTACT } from './moves.js';
import { takeBall } from './touch.js';
import { driven, emit, touched, emitBall, setLoose } from './world.js';

const LUNGE = 0.6, TACKLE_REACH = 0.66; // m, tackling foot ahead of the body, and from that foot to the ball
const TACKLE_END = 0.25, SLIDE_END = 0.6; // s into the act when the leg comes back or stops being dangerous
const LUNGE_SPEED = 4.6, SLIDE_SPEED = 8.2; // m/s
const POKE = 5; // m/s
const SLIDE_REACH = 0.55, SLIDE_BODY = 0.62; // m from the leg to the ball, to the man
const SPOILED = { dragback: 0.12, nutmeg: 0.35, stepover: 0.6 }; // share of a tackle's chance left against a trick: a drag-back takes the ball out of a lunge
const ACT_AIM = 2.6; // m, tackles turn towards a ball this near

export function startTackle(w, p, kind, x, z) {
  const b = w.state.ball, mind = w.minds[p.id], near = dist(b, p), slide = kind === 'slide';
  if (!canAct(p) || b.held) return false;
  const way = near < ACT_AIM ? atan2(b.z + b.vz * 0.12 - p.z, b.x + b.vx * 0.12 - p.x) : hypot(x, z) > 0.2 ? atan2(z, x) : p.yaw;
  startAct(p, mind, kind, wrap(way - p.yaw), 0, slide && driven(w, p) ? HUMAN_SLIDE_CONTACT : 0);
  mind.turning = true; mind.turnTo = way; mind.wish.kind = '';
  const v = slide ? clamp(speedOf(p) + 2, 6, SLIDE_SPEED) : clamp(near * 5, 2.2, LUNGE_SPEED);
  Object.assign(mind.drive, { x: cos(way) * v, z: sin(way) * v, t: slide ? MOVES.slide.dur : 0.2, drag: slide ? 1.7 : 3 });
  if (slide) emit(w, 'slide', p.x, 0, p.z, { id: p.id });
  return true;
}

// m from q to the leg p has stretched out
const toLeg = (p, way, q) => segDist(q.x, q.z, p.x, p.z, p.x + cos(way) * LUNGE, p.z + sin(way) * LUNGE);

// Runs every step from the moment the tackling foot arrives until the leg comes back. Only where foot and ball are now matters.
export function tackleContact(w, p) {
  const b = w.state.ball, mind = w.minds[p.id], way = mind.turnTo, o = w.state.players[b.owner], reached = toLeg(p, way, b) < TACKLE_REACH, over = p.act.t >= TACKLE_END;
  mind.turning = false; mind.done = over || b.owner === p.id;
  if (b.held || b.y > 0.7 || (o && o.team === p.team)) return;
  if (!o) { if (reached && w.time > mind.noBall) { mind.done = true; takeBall(w, p); } return; }
  if (!reached) { if (over) emitBall(w, 'tackle', { id: p.id, on: o.id, won: false }); return; }
  mind.done = true;
  let chance = 0.1 + (driven(w, p) ? HUMAN : w.tune[p.team]).tackleSkill + 0.3 * clamp(dist(b, o) - 0.5, 0, 0.6);
  if ((p.x - o.x) * (b.x - o.x) + (p.z - o.z) * (b.z - o.z) < 0) chance -= 0.45; // the body is in the way
  if (isTricking(o)) chance *= SPOILED[o.act.name];
  const won = w.random() < chance;
  emitBall(w, 'tackle', { id: p.id, on: o.id, won });
  if (!won) return;
  rob(w, p, o, way, 'stumble');
  if (w.random() < 0.55) { takeBall(w, p); return; }
  send(b, way + w.random.bell() * 0.5, POKE, b.vy);
  mind.noBall = w.time + 0.12;
}

function rob(w, p, o, way, act) {
  const mind = w.minds[o.id];
  w.state.stats[p.team].tackles++;
  startAct(o, mind, act, wrap(way - o.yaw));
  mind.noBall = w.time + 0.45; mind.wish.kind = ''; mind.turning = false; mind.done = true;
  setLoose(w); touched(w, p);
}

// Runs every step of a slide after contact: the leg sweeps the ball and whoever is on it.
export function slideContact(w, p) {
  const b = w.state.ball, mind = w.minds[p.id], way = mind.turnTo, o = w.state.players[b.owner];
  mind.done = p.act.t > SLIDE_END;
  if (mind.done || b.held || (o && (o.team === p.team || (isActing(o, 'dragback') && isTricking(o))))) return;
  if ((b.y > 0.5 || toLeg(p, way, b) > SLIDE_REACH) && !(o && toLeg(p, way, o) < SLIDE_BODY)) return;
  mind.done = true;
  if (o) { rob(w, p, o, way, 'fall'); emitBall(w, 'tackle', { id: p.id, on: o.id, won: true }); }
  send(b, way + w.random.bell() * 0.35, 6 + w.random() * 2.5, w.random() * 1.5);
  setLoose(w); touched(w, p); w.pass.on = w.shot.on = false;
}
