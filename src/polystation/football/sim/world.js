// Everything one match remembers. `state` is what the outside sees and is plain data, safe to
// copy for a replay; `minds` holds the private side of each player. Times are match times, in s.
import { makeBall } from './ball.js';
import { makeRandom } from './random.js';
import { LEVELS } from './levels.js';
import { SQUADS } from './squads.js';

export const PER_TEAM = 5;

function makePlayer(id) {
  const team = id < PER_TEAM ? 0 : 1, slot = id % PER_TEAM, [name, number] = SQUADS[team][slot];
  return { id, team, keeper: slot === 0, name, number, x: 0, z: 0, vx: 0, vz: 0, yaw: 0, stamina: 1, act: null };
}

// A mind starts afresh at every line-up; only the count of acts goes on.
export const makeMind = (id, seq = 0) => ({
  slot: id % PER_TEAM, seq, done: false, // done: this act has had its effect
  order: { x: 0, z: 0, sprint: false, face: false, yaw: 0 },
  drive: { x: 0, z: 0, t: 0, drag: 0 }, // slides and dives
  wish: { kind: '', until: 0, power: 0, x: 0, z: 0, to: -1, early: false, tx: 0, tz: 0, height: 0, time: 0 }, // the kick asked for
  kick: {}, // the kick being struck, a copy of that wish
  turning: false, turnTo: 0, sprinting: false, winded: false,
  x: 0, z: 0, hurry: false, runX: 0, runZ: 0, runUntil: 0, // where the computer wants this player
  think: 0, spotAt: 0, tryAt: 0, commitUntil: 0,
  noBall: 0, // before then he may not touch the ball again
  safeUntil: 0, // until then a ball just won is not nicked back
  gotAt: 0, touchAt: 0, stickX: 0, stickZ: 0, cutUntil: 0, carryX: 0, carryZ: 0, carryFast: false, // with the ball
  exitX: 0, exitZ: 0, exitUntil: 0, burst: false, fooled: -1, passThrough: -1, passUntil: 0, // a trick of his own
  offFoot: 0, wiseUntil: 0, offX: 0, offZ: 0, // fooled by one: for how long, and until when he will not be again
  downFor: 0, seenAt: 0, seenShot: -1, crossZ: 0, crossY: 0, luck: 0.5, misread: 0, slipAt: 0, holdUntil: 0, // keeper
  feel: { name: '', at: Infinity, x: 0, z: 0, yaw: 0, pace: 0 }, // after a goal: which mood, when it starts, where to go
});

// Somebody playing: which of his men he has, and what he is asking for. A side whose seat is off is the computer's.
const makeSeat = (on) => ({
  on, controlled: -1, charge: null, beatable: -1,
  call: false, caller: -1, // he is asking a teammate to press
  buttons: makeButtons(),
});
export const makeButtons = () => ({
  was: {}, // which were down a step ago
  charging: false, power: { kind: '', power: 0 }, calling: false, tackle: '', tackleUntil: 0,
  trick: null, trickUntil: 0, nextSwitch: 0, tried: -1, triedAt: -9,
});
/** Is somebody playing this man? */
export const driven = (w, p) => { const s = w.seats[p.team]; return s.on && s.controlled === p.id; };

// One team's plan off the ball.
const makeLead = () => ({ chaser: -1, chaseT: 9, cover: -1, marks: new Int8Array(PER_TEAM).fill(-1), at: 0 });
const makeStats = () => ({ shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, possession: 0.5, nutmegs: 0, saves: 0 });

export function createWorld({ side, level, seed, seconds, auto, levels, both, joy }) {
  const players = Array.from({ length: PER_TEAM * 2 }, (_, id) => makePlayer(id));
  const foes = LEVELS[level];
  return dress({
    time: 0, step: 0, joy, events: [], random: makeRandom(seed * 7919 + 13),
    men: [players.slice(1, PER_TEAM), players.slice(PER_TEAM + 1)], // each side without its keeper
    minds: players.map((p) => makeMind(p.id)),
    seats: [0, 1].map((team) => makeSeat(both || (!auto && team === side))),
    tune: levels ? levels.map((l) => LEVELS[l]) : [0, 1].map((team) => (!both && (auto || team !== side) ? foes : LEVELS.mates)),
    state: {
      phase: 'kickoff', phaseT: 0, clock: seconds, score: [0, 0], side, golden: false, ball: makeBall(), players, stats: [makeStats(), makeStats()], scorers: [],
    },
    lastTouch: 0, lastTeam: 0, touchedAt: 0,
    first: 0, scored: 0, star: 0, roomUntil: 0, // kick-off side, last scoring side, player being cheered
    pass: { on: false, from: -1, team: 0, to: -1, kind: '', x: 0, z: 0, at: 0 },
    shot: { on: false, id: -1, team: 0, at: 0, near: false, target: false },
    held: [0, 0], // s of possession
    lead: [makeLead(), makeLead()],
    path: { x: new Float64Array(40), y: new Float64Array(40), z: new Float64Array(40), at: -1, stale: true },
    still: { x: 0, z: 0, at: 0 }, // where the ball has been about, and since when
    mark: 0, // rises whenever the ball changes course, so keepers react afresh
  });
}

const OWN = ['controlled', 'charge', 'beatable'];
/** The state also shows what the seat of its own side has, as if it were there. */
function dress(w) {
  for (const k of OWN) Object.defineProperty(w.state, k, { enumerable: true, configurable: true, get: () => w.seats[w.state.side][k], set(v) { w.seats[w.state.side][k] = v; } });
  return w;
}

/** Everything a match remembers, as plain data. */
export function copyWorld(w) {
  const { random, men, events, ...rest } = w;
  return structuredClone({ ...rest, seed: random.at });
}
/** Takes a match back to such a copy. Which side is being looked at stays as it is. */
export function putBack(w, copy) {
  const { seed, ...rest } = structuredClone(copy), { side } = w.state;
  Object.assign(w, rest); w.random.at = seed; w.events = []; w.state.side = side;
  for (const s of w.seats) if (s.charge) s.charge = s.buttons.power; // one and the same thing
  const { players } = w.state; w.men = [players.slice(1, PER_TEAM), players.slice(PER_TEAM + 1)];
  dress(w);
}

export const emit = (w, type, x, y, z, more) => { w.events.push({ type, x, y, z, ...more }); };
export const emitBall = (w, type, more) => { const b = w.state.ball; emit(w, type, b.x, b.y, b.z, more); };

// Who played the ball last. `owns`: it is his side's ball now, not a deflection.
export function touched(w, p, owns = true) {
  w.lastTouch = p.id; w.touchedAt = w.time;
  if (owns) w.lastTeam = p.team;
}

// The ball runs free on a new course.
export function setLoose(w) {
  const b = w.state.ball;
  b.owner = -1; b.held = false; w.path.stale = true; w.mark++;
}
