// How good a place is, and how safe a line is. Shared by passing help, the computer and its shots.
import { atan2, hypot, exp } from './exact.js';
import { clamp, SEG, segDist } from './maths.js';
import { HALF_L, MOUTH, attack } from './pitch.js';

const DEFENDER_PACE = 5, DEFENDER_SPRINT = 6.9; // m/s: closing a passing line, racing for a spot
const DEFENDER_WAKE = 0.22; // s before a defender starts moving

// Chance of scoring with a clean shot from here, 0..1.
export function shotValue(team, x, z) {
  const ahead = HALF_L - x * attack(team);
  if (ahead < 0.3) return 0;
  const open = atan2(MOUTH - z, ahead) + atan2(MOUTH + z, ahead); // rad of goal in view
  return Math.min(open, 1) * 0.75 * exp(-hypot(ahead, z) / 13);
}

// Worth of having the ball at a spot, 0..1.
export function placeValue(team, x, z) {
  const up = (x * attack(team) + HALF_L) / (2 * HALF_L); // 0 own goal, 1 theirs
  return 0.03 + 0.07 * up * up + 0.8 * shotValue(team, x, z);
}

// The lowest number any opponent of `team` gives, 9 at most.
function lowest(w, team, cost) {
  let low = 9;
  for (const o of w.state.players) if (o.team !== team) low = Math.min(low, cost(o));
  return low;
}

// Metres to the nearest opponent of `team`, the keeper counting half.
export const openness = (w, team, x, z) => lowest(w, team, (o) => hypot(o.x - x, o.z - z) * (o.keeper ? 1.6 : 1));

// Spare metres between a ball sent along a-b at `speed` and the opponent best placed to cut it out.
export function laneMargin(w, team, ax, az, bx, bz, speed) {
  const len = hypot(bx - ax, bz - az);
  return lowest(w, team, (o) => segDist(o.x, o.z, ax, az, bx, bz) - 0.5 - Math.max(0, (SEG.t * len) / speed - DEFENDER_WAKE) * DEFENDER_PACE * (o.keeper ? 0.7 : 1));
}

// Seconds the first opponent arrives after `time` at a spot; negative means he is there before.
export const raceMargin = (w, team, x, z, time) => lowest(w, team, (o) => DEFENDER_WAKE + Math.max(0, hypot(o.x - x, o.z - z) - 0.5) / DEFENDER_SPRINT) - time;

export const laneChance = (margin) => clamp(0.6 + margin * 0.35, 0.03, 0.95);
export const inCage = (v, half, edge) => clamp(v, -half + edge, half - edge);
