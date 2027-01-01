// The run of a match: phases, the clock, goals, and the order things happen in each step.
import { atan2 } from './exact.js';
import { makeBall, stepBall, goalAt, send } from './ball.js';
import { think } from './brain.js';
import { control, letGo, autoSwitch, seatChange } from './control.js';
import { tackleContact, slideContact } from './duel.js';
import { setMoods, followMoods } from './feelings.js';
import { keeperThinks, keepersMeet, keepersSmother, carryInHands } from './keeper.js';
import { dist, speedOf } from './maths.js';
import { movePlayer, separate } from './movement.js';
import { MOVES, KICKS, TRICKS, startAct } from './moves.js';
import { updatePath } from './path.js';
import { PITCH, HALF_L, MOUTH, BALL_R, DT, attack } from './pitch.js';
import { serveKick, strike } from './strike.js';
import { updateLead } from './tactics.js';
import { dribble, chaseOwnBall, meetPlayers, nickBall } from './touch.js';
import { trickContact, exitTrick } from './tricks.js';
import { PER_TEAM, makeMind, driven, emit, touched, emitBall, setLoose } from './world.js';

export const KICKOFF_TIME = 1.4; // s from the players lining up to the whistle
export const GOAL_TIME = 3.2; // s of celebration before the next line-up
const LAST_SHOT = 1.5; // s a shot already struck at time up may still go in
const GIVE_ROOM = 0.8; // s the other side holds off after a kick-off
const NEAR_POST = 0.9; // m outside the frame that still counts as close
const NEAR_SPEED = 7; // m/s
const IDLE = 3.5, STUCK = 4, STUCK_SIZE = 0.8; // s an untouched, stopped ball waits, and s two men may keep it within this many metres, before it is rolled free
const STUCK_NEAR = 1.4; // m
const STUCK_LOSE = 0.6; // s before the man who was standing on it can take it back
const LOUD_WALL = 1.5; // m/s, softer knocks make no event

// Line-up, metres from the middle spot towards your own goal, and across.
const LINE_X = [13.8, 8, 4.2, 4.2, 3.6], LINE_Z = [0, 0, -5, 5, 0];

export function lineUp(w, first) {
  const { state } = w;
  Object.assign(state.ball, makeBall()); for (const s of w.seats) s.charge = null;
  for (const p of state.players) {
    const { slot, seq } = w.minds[p.id], side = attack(p.team);
    const x = -side * (slot === 4 && p.team === first ? 0.42 : LINE_X[slot]), z = LINE_Z[slot] * side;
    Object.assign(p, { x, z, vx: 0, vz: 0, yaw: side > 0 ? 0 : Math.PI, act: null, stamina: Math.max(p.stamina, 0.8) });
    w.minds[p.id] = Object.assign(makeMind(p.id, seq), { x, z });
  }
  w.pass.on = w.shot.on = false; for (const s of w.seats) s.call = false; w.path.stale = true; w.lastTeam = w.first = first;
  w.seats.forEach((s, team) => { if (s.on) s.controlled = team * PER_TEAM + 4; });
  setPhase(w, 'kickoff');
}

const isLive = (state) => state.phase === 'play' || state.phase === 'golden';
function setPhase(w, phase) { w.state.phase = phase; w.state.phaseT = 0; }

// inputs: what each side asks for. Null for a side the computer plays.
export function stepMatch(w, inputs) {
  const { state, seats } = w;
  for (let t = 0; t < 2; t++) if (seats[t].on !== !!inputs[t]) seatChange(w, seats[t], t, !!inputs[t]);
  w.step++; w.time += DT; state.phaseT += DT;
  const live = isLive(state);
  if (!live) for (let t = 0; t < 2; t++) if (seats[t].on) letGo(seats[t], inputs[t]);
  if (state.phase === 'kickoff') { waitForWhistle(w); return; }
  updatePath(w);
  if (live) {
    updateLead(w, 0); updateLead(w, 1);
    for (const p of state.players) {
      if (p.keeper) keeperThinks(w, p);
      else if (!driven(w, p)) think(w, p);
      if (w.time < w.roomUntil && p.team !== w.first && !p.keeper) { const o = w.minds[p.id].order; o.x = o.z = 0; }
    }
    for (let i = 0; i < 2; i++) { const t = (i + w.step) & 1; if (seats[t].on) control(w, seats[t], inputs[t], DT); } // who goes first takes turns
    const owner = state.players[state.ball.owner];
    if (owner) { exitTrick(w, owner); chaseOwnBall(w, owner); }
  } else followMoods(w);
  moveAll(w, live);
  moveBall(w, live);
  if (live) {
    for (let t = 0; t < 2; t++) if (seats[t].on) autoSwitch(w, seats[t], t);
    if (isLive(state)) keepTime(w); // a goal in this very step stops the clock
  } else if (state.phase === 'goal' && (state.phaseT >= (w.joy || GOAL_TIME) || (w.joy && state.phaseT > 0.5 && skipped(inputs)))) skipJoy(w);
}

// Two people see a goal again each on their own screen: play goes on when both have.
const skipped = (inputs) => inputs.every((i) => !i || i.skip) && inputs.some(Boolean);

export function skipJoy(w) {
  if (w.state.phase !== 'goal') return;
  if (w.state.golden) finish(w); else lineUp(w, 1 - w.scored);
}

function waitForWhistle(w) {
  const { state } = w;
  if (state.phaseT < KICKOFF_TIME) return;
  setPhase(w, state.golden ? 'golden' : 'play');
  const p = state.players[w.first * PER_TEAM + 4];
  state.ball.owner = p.id; w.minds[p.id].gotAt = w.time; touched(w, p);
  w.roomUntil = w.time + GIVE_ROOM;
  emit(w, 'whistle', 0, 0, 0, { kind: state.golden ? 'golden' : 'start' });
}

function moveAll(w, live) {
  const { state, minds } = w;
  for (const p of state.players) {
    const mind = minds[p.id];
    if (live) serveKick(w, p);
    if (p.act) runAct(w, p, mind, live);
    if (mind.passThrough >= 0 && w.time > mind.passUntil) mind.passThrough = -1;
    movePlayer(p, mind, DT, state.ball.owner === p.id && !state.ball.held);
  }
  separate(state.players, minds, state.ball.held ? state.ball.owner : -1);
}

function runAct(w, p, mind, live) {
  const act = p.act, name = act.name;
  act.t += DT;
  if (!mind.done && act.t >= act.contact - 1e-9) {
    if (!live) mind.done = true;
    else if (KICKS[name]) strike(w, p);
    else if (name === 'tackle') tackleContact(w, p);
    else if (name === 'slide') slideContact(w, p);
    else if (TRICKS[name]) trickContact(w, p);
    else mind.done = true;
  }
  if (act.t >= MOVES[name].free) mind.turning = false;
  if (act.t < act.dur) return;
  p.act = null; mind.drive.t = 0;
  if (name === 'slide' || name === 'fall') startAct(p, mind, 'getup');
}

let current = null; // the match being stepped, for the wall callback, so no function is made per step
function onWall(part, speed, b) {
  const w = current;
  if (part === 'ground') { if (speed > 1) emit(w, 'bounce', b.x, 0, b.z, { speed }); return; }
  w.path.stale = true;
  if (part === 'net' || speed < LOUD_WALL) return;
  emitBall(w, 'wall', { speed, part });
  if (!isLive(w.state) || !w.shot.on || w.shot.near || speed < NEAR_SPEED) return;
  const end = Math.abs(b.x) > HALF_L - BALL_R - 0.2 && b.x * attack(w.shot.team) > 0;
  if (end && Math.abs(b.z) < MOUTH + NEAR_POST && b.y < PITCH.GOAL_H + NEAR_POST) { w.shot.near = true; emitBall(w, 'near'); }
  if (part !== 'post') w.shot.on = false;
}

function moveBall(w, live) {
  const { state } = w, b = state.ball;
  if (b.held && b.owner >= 0) { carryInHands(w); return; }
  if (live && b.owner >= 0) dribble(w, state.players[b.owner], DT);
  const ax = b.x, az = b.z;
  current = w;
  stepBall(b, DT, onWall);
  if (!live) return;
  if (b.owner < 0) { if (!keepersMeet(w, ax, az)) meetPlayers(w, ax, az); } else { nickBall(w); keepersSmother(w, DT); }
  const team = goalAt(b);
  if (team >= 0) goal(w, team); else freeStuckBall(w, b);
}

// A ball nobody can or will reach, or that two men have pinned in a corner, rolls towards the middle.
function freeStuckBall(w, b) {
  const { still, minds } = w, { players } = w.state;
  if (dist(b, still) > STUCK_SIZE || b.held) { still.x = b.x; still.z = b.z; still.at = w.time; }
  const pinned = w.time - still.at > STUCK && [0, 1].every((team) => players.some((p) => p.team === team && dist(p, b) < STUCK_NEAR));
  if (b.owner < 0 ? w.time - w.touchedAt < IDLE || speedOf(b) > 0.2 : !pinned) return;
  if (b.owner >= 0) minds[b.owner].noBall = w.time + STUCK_LOSE;
  setLoose(w); send(b, atan2(-b.z, -b.x), 3, 1, 1);
  still.at = w.touchedAt = w.time;
}

function goal(w, team) {
  const { state } = w, b = state.ball;
  const byShot = w.shot.id >= 0 && w.shot.team === team && w.time - w.shot.at < 2.5;
  const last = state.players[w.lastTouch], own = !byShot && last.team !== team;
  const id = byShot ? w.shot.id : last.id;
  state.score[team]++;
  if (byShot && !w.shot.target) { w.shot.target = true; state.stats[team].onTarget++; }
  if (!byShot && !own) { state.stats[team].shots++; state.stats[team].onTarget++; } // walked or passed in
  state.scorers.push({ team, id, clock: state.clock, own });
  setLoose(w); for (const s of w.seats) s.charge = null; w.pass.on = w.shot.on = false;
  w.scored = team; w.star = own ? team * PER_TEAM + 4 : id;
  emitBall(w, 'goal', { team, id, own });
  emit(w, 'whistle', 0, 0, 0, { kind: 'goal' });
  setPhase(w, 'goal');
  setMoods(w, team);
}

function keepTime(w) {
  const { state } = w, b = state.ball;
  const team = b.owner >= 0 ? state.players[b.owner].team : w.lastTeam;
  w.held[team] += DT;
  const all = w.held[0] + w.held[1];
  state.stats[0].possession = w.held[0] / all; state.stats[1].possession = w.held[1] / all;
  if (state.phase === 'golden') return;
  state.clock = Math.max(0, state.clock - DT);
  if (state.clock > 0 || (w.shot.on && w.time - w.shot.at < LAST_SHOT)) return;
  if (state.score[0] !== state.score[1]) { finish(w); return; }
  state.golden = true;
  lineUp(w, w.random() < 0.5 ? 0 : 1);
}

function finish(w) {
  const { state } = w, winner = state.score[0] > state.score[1] ? 0 : 1;
  setLoose(w); for (const s of w.seats) s.charge = null;
  w.star = winner * PER_TEAM + 4;
  emit(w, 'whistle', 0, 0, 0, { kind: 'end' });
  emit(w, 'over', 0, 0, 0, { winner });
  setPhase(w, 'over');
  setMoods(w, winner);
}
