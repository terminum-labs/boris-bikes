// Kicks from request to contact. A request waits (that is the input buffer), an act winds up,
// and the ball leaves at the act's contact moment.
import { sin, cos, atan2, hypot, pow } from './exact.js';
import { AIM, loftTime, aimAt, aimByStick } from './aim.js';
import { ballSpeed, send, airSpeed, climb, bend } from './ball.js';
import { clamp, lerp, ramp, wrap, dist } from './maths.js';
import { MOVES, SHOTS, startAct, canAct } from './moves.js';
import { HALF_L, MOUTH, BALL_R, attack } from './pitch.js';
import { openness, laneMargin } from './value.js';
import { driven, touched, emitBall, setLoose } from './world.js';
import { HUMAN } from './levels.js';

const HOLD_REACH = 0.95, EARLY_REACH = 0.65, STRIKE_REACH = 1.1; // m, ball to body: with the ball, first time, and still touchable at contact
const STRIKE_HEIGHT = 1.25, VOLLEY_HEIGHT = 0.35; // m, the second makes a first-time shot a volley
const FOOT = 0.38; // m, foot ahead of the body when it meets the ball
const SETUP_SPEED = 6; // m/s, most the ball is moved to meet the kicking foot
const RETOUCH = 0.28; // s before the kicker may play it again
const SHOT_SLOW = 14.5, SHOT_FAST = 28, PLACED_SPEED = 18; // m/s: a hit at no and full power, and a placed one
const CURL = 75; // rad/s of side spin on a placed shot
const POST_GAP = 0.3; // m inside the post that shots are aimed at
const AIM_STEP = 0.45, AIM_LOYAL = 0.4; // m between aims tried, and how strongly the stick's own aim is kept
const PRESSED = 1.3; // m, an opponent this close spoils the strike
const TOP_POWER = 30; // m/s that counts as power 1 in kick events

// kind: pass, through, loft, shoot (hit), finesse (placed and curled), throw. (x, z) is the stick; the computer names its man in `to`.
export const askKick = (w, p, kind, power, x, z, wait, to = -1) => { Object.assign(w.minds[p.id].wish, { kind, power, x, z, until: w.time + wait, to }); };

export function serveKick(w, p) {
  const mind = w.minds[p.id], k = mind.wish, b = w.state.ball;
  if (!k.kind) return;
  if (w.time > k.until) { k.kind = ''; return; }
  if (!canAct(p) || mind.offFoot > 0) return;
  k.early = b.owner !== p.id;
  if (k.early) {
    const t = MOVES[k.kind].contact, y = b.y + b.vy * t - 4.9 * t * t;
    if (b.owner >= 0 || w.time + t < mind.noBall || y > 1.1 || hypot(b.x + b.vx * t - p.x - p.vx * t, b.z + b.vz * t - p.z - p.vz * t) > EARLY_REACH) return;
  } else if ((b.y > 0.9 && !b.held) || dist(b, p) > HOLD_REACH) return;
  windUp(w, p, mind, Object.assign(mind.kick, k));
  k.kind = '';
}

function windUp(w, p, mind, c) {
  const b = w.state.ball, shot = SHOTS[c.kind];
  if (shot) aimShot(w, p, c);
  else {
    if (c.to < 0) aimByStick(w, p, c.kind, c.x, c.z); else aimAt(w, p, w.state.players[c.to], c.kind);
    c.to = AIM.to; c.tx = AIM.x; c.tz = AIM.z; c.power = AIM.speed; c.time = AIM.time;
  }
  const way = atan2(c.tz - b.z, c.tx - b.x);
  const act = startAct(p, mind, shot && c.early && b.y > VOLLEY_HEIGHT ? 'volley' : c.kind, wrap(way - p.yaw), b.y);
  mind.turning = true; mind.turnTo = way;
  if (b.owner === p.id && !b.held) setUp(p, b, way, act.contact);
}

// Brings the ball on to the kicking foot, so foot and ball are together at contact, t seconds from now.
export function setUp(p, b, way, t) {
  const x = (p.x + cos(way) * FOOT - b.x) / t, z = (p.z + sin(way) * FOOT - b.z) / t, k = Math.min(1, SETUP_SPEED / (hypot(x, z) || 1));
  b.vx = p.vx + x * k; b.vz = p.vz + z * k;
}

// Where in the goal a shot goes. The stick points at a spot on the goal line; no stick means the far corner.
// Nobody means to hit the keeper or a defender, so the aim is eased to a clearer line near there.
function aimShot(w, p, c) {
  const b = w.state.ball, side = attack(p.team), post = MOUTH - POST_GAP, len = hypot(c.x, c.z);
  const forward = Math.max(c.x * side, 0.15 * len), want = len > 0.25 ? clamp(b.z + (c.z / forward) * (HALF_L - b.x * side), -post, post) : b.z > 0 ? -post : post;
  let best = 99;
  c.tx = side * HALF_L;
  for (let k = -3; k <= 3; k++) {
    const z = clamp(want + k * AIM_STEP, -post, post);
    const cost = Math.abs(z - want) * AIM_LOYAL - clamp(laneMargin(w, p.team, b.x, b.z, c.tx, z, 24), -0.5, 0.35);
    if (cost < best) { best = cost; c.tz = z; }
  }
  c.height = c.kind === 'finesse' ? 1.1 : 0.22 + 1.52 * pow(c.power, 1.6) + Math.max(0, c.power - 0.92) * 1.6; // the last bit of the bar may clear it
}

export function strike(w, p) {
  const b = w.state.ball, mind = w.minds[p.id], c = mind.kick;
  mind.done = true; mind.turning = false;
  if ((b.owner >= 0 && b.owner !== p.id) || b.y > STRIKE_HEIGHT || dist(b, p) > STRIKE_REACH) return;
  const tune = driven(w, p) ? HUMAN : w.tune[p.team];
  const wobble = 1 + (c.early ? 0.2 + 0.7 * ramp(ballSpeed(b), 3, 14) : 0) + 0.6 * (1 - ramp(openness(w, p.team, p.x, p.z), 0.5, PRESSED));
  const d = Math.max(0.5, hypot(c.tx - b.x, c.tz - b.z)), way = atan2(c.tz - b.z, c.tx - b.x);
  if (SHOTS[c.kind]) shoot(w, p, c, d, way, tune.shotError * wobble);
  else pass(w, c, d, way, tune.passError * wobble);
  release(w, p, mind, p.act.name);
}

function pass(w, c, d, way, error) {
  const b = w.state.ball, thrown = c.kind === 'throw', stray = 1 + w.random.bell() * error * 0.6;
  way += w.random.bell() * error;
  if (thrown || c.kind === 'loft') {
    const t = thrown ? 0.25 + 0.08 * d : loftTime(d);
    send(b, way, airSpeed(Math.max(1, d - 0.8), t) * stray, climb(b.y, 0.3, t), -0.15);
  } else send(b, way, c.power * stray, b.y > BALL_R + 0.1 ? -1 : 0);
}

function shoot(w, p, c, d, way, error) {
  const b = w.state.ball, r = w.random, curled = c.kind === 'finesse';
  const v = curled ? PLACED_SPEED : lerp(SHOT_SLOW, SHOT_FAST, c.power), t = airSpeed(d, v), spin = curled ? Math.sign(c.tz || 1) * attack(p.team) * CURL : 0;
  way += atan2(bend(spin, v, t), d) + r.bell() * error * (0.7 + 0.6 * c.power * c.power); // a curled one starts wide, the spin brings it back
  send(b, way, v, climb(b.y, Math.max(BALL_R, c.height + r.bell() * error * d * 0.45), t), -0.1); b.wy = spin;
}

// The ball is on its way: note who sent it, for stats, switching and the keeper.
function release(w, p, mind, name) {
  const b = w.state.ball, c = mind.kick, shot = !!SHOTS[c.kind], mine = w.state.stats[p.team];
  setLoose(w); touched(w, p);
  mind.noBall = w.time + RETOUCH;
  if (w.pass.on && w.pass.team === p.team && w.pass.from !== p.id) mine.passesDone++; // played first time
  w.pass.on = !shot; w.shot.on = shot;
  if (shot) {
    mine.shots++;
    Object.assign(w.shot, { id: p.id, team: p.team, at: w.time, near: false, target: false });
  } else {
    mine.passes++;
    Object.assign(w.pass, { from: p.id, team: p.team, to: c.to, kind: c.kind, x: c.tx, z: c.tz, at: w.time });
    if (c.kind === 'through' && c.to >= 0) Object.assign(w.minds[c.to], { runX: c.tx, runZ: c.tz, runUntil: w.time + c.time + 0.3 });
  }
  emitBall(w, 'kick', { id: p.id, power: clamp(ballSpeed(b) / TOP_POWER, 0, 1), kind: name });
}
