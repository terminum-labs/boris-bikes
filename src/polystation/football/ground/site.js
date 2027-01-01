// Where the pitch lies in London, in world metres: x east, z south.
// OpenStreetMap way 317684486, 26 by 31 m: its own angle, and its middle moved 0.4 m north so that the south goal clears the hedge.
import { PITCH, MAST, GATE } from './size.js';

const YAW = 1.4783, X = 1924.6, Z = -367.9;
const Y = .18;            // the pavement and lawn are at .12 to .135, so the slab stands a few centimetres proud
const GAP = .12;          // from the wall line to what stops a wheel
const PARK = 1.9;         // the rider stops this far outside the gate

const c = Math.cos(YAW), s = Math.sin(YAW);
/** Pitch space to world, on the ground. */
export const toWorld = (x, z) => [X + x * c + z * s, Z - x * s + z * c];
/** World to pitch space, on the ground. */
export const toPitch = (x, z) => [(x - X) * c - (z - Z) * s, (x - X) * s + (z - Z) * c];

const L = PITCH.L / 2 + GAP, W = PITCH.W / 2 + GAP, G = PITCH.GOAL_W / 2 + GAP, D = L + PITCH.GOAL_D;
const OUTLINE = [[-L, W], [L, W], [L, G], [D, G], [D, -G], [L, -G], [L, -W], [-L, -W], [-L, -G], [-D, -G], [-D, G], [-L, G]];
const line = (a, b) => [...toWorld(...a), ...toWorld(...b)];
const [gx, gz] = toWorld(GATE.x, W + PARK);

export const SITE = {
  x: X, z: Z, y: Y, yaw: YAW,
  gate: { x: gx, z: gz, nx: s, nz: c },
  walls: OUTLINE.map((p, i) => line(p, OUTLINE[(i + 1) % OUTLINE.length])),
  posts: [-1, 1].flatMap(i => [-1, 1].map(j => [...toWorld(i * MAST.x, j * MAST.z), .16])),
};

/** Is this world spot on our slab? */
const EDGE = 1.75;
export const onSite = (x, z, more = 0) => { const [a, b] = toPitch(x, z); return Math.abs(a) < PITCH.L / 2 + EDGE + more && Math.abs(b) < PITCH.W / 2 + EDGE + more; };

/**
 * Makes room in the running game; call once, after the world is built, and pass SITE.walls to streets.wall yourself. streets: g.streets, green: g.props.green.
 * Grass tufts no longer grow on the slab, and planting that stands on it shrinks to nothing. Returns what was hidden.
 */
export function clearSite(streets, green) {
  const under = streets.surface;
  streets.surface = function (x, z) { return Math.abs(x - X) < 22 && Math.abs(z - Z) < 22 && onSite(x, z) ? 1 : under.call(this, x, z); };
  for (const p of SITE.posts) streets.post(...p);
  const gone = [];
  for (const o of green?.forest.items || []) if (Math.abs(o.x - X) < 22 && Math.abs(o.z - Z) < 22 && onSite(o.x, o.z, .5)) { o.sx = o.sy = 0; gone.push([o.kind.id, +o.x.toFixed(1), +o.z.toFixed(1)]); }
  if (green) green.forest.last = green.lawn.last = null; // both only look again after the rider has moved
  return gone;
}
