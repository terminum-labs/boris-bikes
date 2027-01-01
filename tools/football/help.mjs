// Shared set-ups for the match tests. Not a test file itself.
import { createMatch } from '../../src/polystation/football/sim/index.js';

export const still = Object.freeze({ x: 0, z: 0 });

// A match already past kick-off, with every player parked out of the way unless placed.
export function playing(opts = {}) {
  const m = createMatch({ side: 0, seed: 1, ...opts });
  while (m.state.phase === 'kickoff') m.step(still);
  m.world.roomUntil = 0;
  m.drain();
  return m;
}

export function put(m, id, x, z, yaw = 0, vx = 0, vz = 0) {
  const p = m.state.players[id];
  Object.assign(p, { x, z, yaw, vx, vz, act: null, stamina: 1 });
  return p;
}

// Everyone not in `keep` waits by the walls of their own corner and is held there by stepping with `held`.
export function park(m, keep) {
  for (const p of m.state.players) if (!keep.includes(p.id)) {
    Object.assign(p, { x: (p.team ? 1 : -1) * 14.3, z: (p.id % 5 - 2) * 0.7 + (p.team ? 8 : -8), vx: 0, vz: 0, act: null });
    m.world.minds[p.id].drive.t = 0; m.world.minds[p.id].wish.kind = '';
  }
}

export function giveBall(m, id) {
  const p = m.state.players[id], b = m.state.ball;
  Object.assign(b, { x: p.x + Math.cos(p.yaw) * 0.4, y: 0.11, z: p.z + Math.sin(p.yaw) * 0.4, vx: p.vx, vy: 0, vz: p.vz, wx: 0, wy: 0, wz: 0, owner: id, held: false });
  Object.assign(m.world.minds[id], { gotAt: m.world.time, noBall: 0, touchAt: 0 });
  Object.assign(m.world, { lastTeam: p.team, lastTouch: id }); m.world.pass.on = m.world.shot.on = false; m.world.path.stale = true;
  if (m.world.seats[p.team].on && !p.keeper) m.state.controlled = id;
}

export function looseBall(m, x, y, z, vx = 0, vy = 0, vz = 0) {
  Object.assign(m.state.ball, { x, y, z, vx, vy, vz, wx: 0, wy: 0, wz: 0, owner: -1, held: false });
  m.world.path.stale = true; m.world.pass.on = m.world.shot.on = false; m.world.mark++;
}

// Steps n times, collecting events; stops early when until(events) is true.
export function run(m, n, input = still, until = null, each = null) {
  const all = [];
  for (let i = 0; i < n; i++) {
    m.step(typeof input === 'function' ? input(i) : input);
    if (each) each(i);
    const now = m.drain(); all.push(...now);
    if (until && until(now)) break;
  }
  return all;
}

// A scene: men = { id: [x, z, yaw, vx, vz] }, everyone else parked; ball = who has it, or [x, y, z, vx, vy, vz] when loose.
// `hold` parks the others again, and is run after every step of `play`, which returns the events.
export function scene(men, ball, opts = {}) {
  const m = playing(opts), keep = Object.keys(men).map(Number), hold = () => park(m, keep);
  hold(); for (const id of keep) put(m, id, ...men[id]);
  if (Array.isArray(ball)) looseBall(m, ...ball); else giveBall(m, ball);
  m.state.controlled = 4;
  return { m, s: m.state, b: m.state.ball, men: m.state.players, hold, play: (n, input, until, each) => run(m, n, input, until && ((ev) => ev.some((e) => until.includes(e.type))), (i) => { hold(); if (each) each(i); }) };
}

// How many of n seeds, 1 to n, go the way asked for.
export const count = (n, goes) => { let all = 0; for (let seed = 1; seed <= n; seed++) if (goes(seed)) all++; return all; };
