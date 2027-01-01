import { atan2, hypot } from './exact.js';
export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
// 0 below lo, 1 above hi, straight line between.
export const ramp = (v, lo, hi) => clamp((v - lo) / (hi - lo), 0, 1);

export function wrap(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
export const bearing = (from, to) => atan2(to.z - from.z, to.x - from.x);
export const speedOf = (p) => hypot(p.vx, p.vz); // m/s along the ground

// The one of `list` with the lowest cost, or null when all cost 99 or more. LEAST.cost is what he costs.
export const LEAST = { cost: 0 };
export function least(list, cost) {
  let best = null, low = 99;
  for (const q of list) { const c = cost(q); if (c < low) { low = c; best = q; } }
  LEAST.cost = low;
  return best;
}

// Distance from point p to the segment a-b on the ground; SEG.t is how far along.
export const SEG = { t: 0 };
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  SEG.t = len2 > 1e-9 ? clamp(((px - ax) * dx + (pz - az) * dz) / len2, 0, 1) : 0;
  return hypot(px - ax - dx * SEG.t, pz - az - dz * SEG.t);
}

// The spot `metres` from (ax, az) on the way to (bx, bz).
export const SPOT = { x: 0, z: 0 };
export function towards(ax, az, bx, bz, metres) {
  const k = metres / (hypot(bx - ax, bz - az) || 1);
  SPOT.x = ax + (bx - ax) * k; SPOT.z = az + (bz - az) * k;
  return SPOT;
}
