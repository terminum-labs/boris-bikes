// Keeps a low camera out of people, and people out of its view.
import * as THREE from 'three';
import { PITCH } from '../size.js';

const { clamp, smoothstep } = THREE.MathUtils, L = PITCH.L / 2, W = PITCH.W / 2;
export const INSIDE = { x: L - .7, z: W - .7, top: 3.4, low: .3 }; // where a camera may stand within the cage
const HEADS = { full: .1, high: 3 };             // metres: right over somebody, and how high the camera is then
const TALL = 1.9;                                // metres

export const inside = p => { p.x = clamp(p.x, -INSIDE.x, INSIDE.x); p.z = clamp(p.z, -INSIDE.z, INSIDE.z); p.y = clamp(p.y, INSIDE.low, INSIDE.top); return p; };
/** Moves c until everybody is `far` metres away. */
export function clear(s, c, far) {
  for (let n = 0; n < 3; n++) for (const p of s.players || []) { const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz); if (d < far) { const k = (far - d) / (d || 1); c.x += (d ? dx : 1) * k; c.z += dz * k; inside(c); } }
}
/** The least height that clears the heads of those closer than `from`. */
export function overHeads(s, c, from) { let y = 0; for (const p of s.players || []) y = Math.max(y, HEADS.high * (1 - smoothstep(Math.hypot(c.x - p.x, c.z - p.z), HEADS.full, from))); return y; }
/** Metres to rise when somebody stands between c and (x, z). */
export function blocked(s, c, x, z) {
  let most = 0; const dx = x - c.x, dz = z - c.z, len = Math.hypot(dx, dz) || 1;
  for (const p of s.players || []) { const u = ((p.x - c.x) * dx + (p.z - c.z) * dz) / len, off = Math.abs((p.x - c.x) * dz - (p.z - c.z) * dx) / len; if (u > -.6 && u < Math.min(4.5, len - .8)) most = Math.max(most, TALL * (1 - smoothstep(off, .5, 1.5))); }
  return most;
}
