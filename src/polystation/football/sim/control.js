// The person's side: turning held buttons into moves, and choosing who they control.
import { hypot } from './exact.js';
import { startTackle } from './duel.js';
import { clamp, dist, lerp, LEAST, least } from './maths.js';
import { canAct, isDown } from './moves.js';
import { MEET, meetBall, receiveBall } from './path.js';
import { homeX } from './pitch.js';
import { askKick } from './strike.js';
import { timeToBall } from './tactics.js';
import { beatable, wary, startTrick } from './tricks.js';
import { emit, makeButtons } from './world.js';
import { faceBall } from './movement.js';

const BUFFER = 0.3, BUFFER_OWN = 1; // s a kick waits for the ball to arrive, or when it is yours but a stride ahead
const TRICK_OWN = 0.5; // s a trick waits for your own ball
const CHARGE_TIME = 0.75; // s of holding for full power
const TAP = 0.12; // power of the quickest press
const PLACED = 0.42; // power below which a shot is placed: curled into the corner. Above it, it is hit
const ARRIVING = 1.1; // s, a ball this close to you makes the buttons mean kicks, not tackles
const HELP = 0.6; // share of the run to an arriving ball that is steered for you
const SWITCH_GAIN = 0.4; // s quicker to the ball another man must be before control moves
const SWITCH_REST = 0.8, SWITCH_CHOSEN = 1.6; // s between automatic switches, and after your own
const SHOT_WATCH = 0.7; // s after a shot when control stays put
const BUTTONS = ['pass', 'through', 'loft', 'shoot', 'switch', 'trick'];
const DEFEND = { shoot: 'tackle', loft: 'slide' };

/** One step of whoever sits in this seat. */
export function control(w, seat, input, dt) {
  const { state } = w, c = seat.buttons, me = state.players[seat.controlled], b = state.ball, mine = b.owner === me.id, kicks = mine || isMine(w, me);
  const x = input.x || 0, z = input.z || 0;
  for (const name of BUTTONS) {
    const pressed = input[name] && !c.was[name];
    c.was[name] = !!input[name];
    if (pressed) press(w, seat, me, name, kicks, input, x, z);
  }
  if (c.charging) charge(w, seat, me, input, x, z, dt);
  if (c.trick && (w.time > c.trickUntil || startTrick(w, me, c.trick.x || x, c.trick.z || z))) c.trick = null;
  if (c.tackle && (w.time > c.tackleUntil || startTackle(w, me, c.tackle, x, z))) c.tackle = '';
  const man = mine && !b.held ? beatable(w, me) : null;
  seat.beatable = man && !wary(w, man) ? man.id : -1;
  callPress(w, seat, me.team, input.pass && !kicks);
  steer(w, me, w.minds[me.id].order, input, x, z);
}

// Between plays nothing asked for is kept: a shot half charged at the whistle must not go off at the restart.
// A button still down from before counts again only once it has been let go.
export function letGo(seat, input) {
  const c = seat.buttons;
  c.charging = c.calling = false; c.trick = null; c.tackle = '';
  seat.charge = null; seat.beatable = -1;
  for (const name of BUTTONS) c.was[name] = c.was[name] && !!input[name];
}

// Loose, and coming to you: you will be the next to play it.
function isMine(w, me) {
  if (w.state.ball.owner >= 0) return false;
  const t = meetBall(w, me);
  return (w.pass.on && w.pass.to === me.id) || (t < ARRIVING && w.lead[me.team].chaser === me.id && t < w.lead[1 - me.team].chaseT + 0.1);
}

const patience = (w, me) => (w.state.ball.owner === me.id ? BUFFER_OWN : BUFFER);

function press(w, seat, me, name, kicks, { trick }, x, z) {
  const c = seat.buttons, owner = w.state.players[w.state.ball.owner];
  if (name === 'switch') switchByHand(w, seat, x, z);
  else if (name === 'trick') { c.trick = { x: trick.x, z: trick.z }; c.trickUntil = w.time + (owner === me ? TRICK_OWN : BUFFER); }
  else if (kicks && name === 'shoot') { c.charging = true; c.power.power = TAP; }
  else if (kicks) askKick(w, me, name, 0, x, z, patience(w, me));
  else if (owner && owner.team === me.team) return;
  else if (name === 'pass') c.calling = true;
  else if (DEFEND[name]) { c.tackle = DEFEND[name]; c.tackleUntil = w.time + 0.12; }
}

function charge(w, seat, me, input, x, z, dt) {
  const c = seat.buttons, { owner } = w.state.ball, shot = c.power;
  shot.power = Math.min(1, shot.power + (1 - TAP) * dt / CHARGE_TIME); shot.kind = shot.power < PLACED ? 'finesse' : 'shoot';
  c.charging = !!input.shoot && (owner < 0 || owner === me.id);
  seat.charge = c.charging ? shot : null;
  if (!input.shoot) askKick(w, me, shot.kind, shot.power, x, z, patience(w, me));
}

// Holding pass without the ball sends the next nearest teammate to press as well.
function callPress(w, seat, team, held) {
  const c = seat.buttons;
  seat.call = c.calling = c.calling && !!held;
  const free = (id) => id !== seat.controlled && id !== w.lead[team].chaser;
  if (!seat.call) seat.caller = -1;
  else if (seat.caller < 0 || !free(seat.caller)) seat.caller = least(w.men[team], (q) => (free(q.id) ? timeToBall(w, q) : Infinity)).id;
}

function steer(w, me, o, input, x, z) {
  const len = hypot(x, z), b = w.state.ball, k = 1 / Math.max(1, len);
  o.x = x * k; o.z = z * k; o.sprint = !!input.sprint; o.face = false;
  // Close to the man on the ball you square up to him, unless you are sprinting.
  if (b.owner >= 0 && dist(b, me) < 3 && !o.sprint && w.state.players[b.owner].team !== me.team) faceBall(o, me, b);
  if (!isMine(w, me)) return;
  receiveBall(w, me);
  const d = dist(MEET, me), share = len < 0.2 ? 1 : HELP, pace = clamp(d / 0.5, 0.3, 1) / (d || 1);
  if (d < 0.15) { o.x *= 0.3; o.z *= 0.3; return; }
  if (w.pass.on && w.pass.kind === 'through' && d > 1) o.sprint = true;
  o.x = lerp(o.x, (MEET.x - me.x) * pace, share); o.z = lerp(o.z, (MEET.z - me.z) * pace, share);
}

function setControlled(w, seat, p, rest) {
  const c = seat.buttons;
  if (p.id === seat.controlled || p.keeper) return;
  seat.controlled = p.id; seat.charge = null;
  c.nextSwitch = w.time + rest; c.charging = false; c.trick = null; c.tackle = '';
  w.minds[p.id].wish.kind = ''; w.minds[p.id].runUntil = 0;
  emit(w, 'switch', p.x, 0, p.z, { id: p.id, team: p.team });
}

// Your own press: the stick picks, otherwise the quickest to the ball; pressing again goes to the next.
function switchByHand(w, seat, x, z) {
  const { state } = w, c = seat.buttons, me = state.players[seat.controlled], b = state.ball, len = hypot(x, z), again = w.time - c.triedAt < 0.9;
  if (b.owner === me.id) return;
  const next = least(w.men[me.team], (q) => {
    if (q === me || (again && q.id === c.tried)) return Infinity;
    const beaten = Math.abs(q.x - homeX(q.team)) > Math.abs(b.x - homeX(q.team)); // goal-side men first
    return timeToBall(w, q) + (beaten ? 0.25 : 0) + (len > 0.5 ? 0.8 * (1 - ((q.x - me.x) * x + (q.z - me.z) * z) / ((dist(q, me) || 1) * len)) : 0);
  });
  c.tried = me.id; c.triedAt = w.time;
  setControlled(w, seat, next, SWITCH_CHOSEN);
}

// Control follows the ball, but only for a clear gain and never in quick succession.
export function autoSwitch(w, seat, team) {
  const { ball: b, players } = w.state, c = seat.buttons, me = players[seat.controlled], owner = players[b.owner], { pass, shot } = w;
  if (owner && owner.team === team) { setControlled(w, seat, owner, SWITCH_REST); return; }
  if (pass.on && pass.team === team && pass.to >= 0) { if (pass.at === w.time) setControlled(w, seat, players[pass.to], SWITCH_REST); return; }
  if (w.time < c.nextSwitch || (shot.on && w.time - shot.at < SHOT_WATCH) || c.charging || w.minds[me.id].wish.kind || (!canAct(me) && !isDown(me))) return;
  const other = least(w.men[team], (q) => (q === me || isDown(q) ? Infinity : timeToBall(w, q))), soonest = LEAST.cost;
  if (other && timeToBall(w, me) + (isDown(me) ? 0.6 : 0) - soonest > SWITCH_GAIN) setControlled(w, seat, other, SWITCH_REST);
}

// Somebody sits down, or gets up and leaves his men to the computer.
export function seatChange(w, seat, team, on) {
  const { owner } = w.state.ball, own = w.state.players[owner];
  seat.on = on; seat.charge = null; seat.beatable = seat.caller = -1; seat.call = false; seat.buttons = makeButtons();
  if (on) seat.controlled = own && own.team === team && !own.keeper ? owner : least(w.men[team], (q) => timeToBall(w, q)).id;
}
