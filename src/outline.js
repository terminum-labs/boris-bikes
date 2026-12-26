import { project } from './data.js'; import AREAS from './outline.json' with { type: 'json' };
// The outline of the ride area: a rectangle less two corners. Used by the ground, the horizon and its worker. The same numbers as BOXES in tools/build_map.py.
export const RIDE = [-3942.38, -1780.16, 4164.10, 3170.91], CUTS = [[-3942.38, -1780.16, -1933.08, 500.67], [388.03, 1668.90, 4164.10, 3170.91]];
/** The other pieces of the map (src/pieces.js) as boxes [x0, z0, x1, z1] in metres, whole centimetres. outline.json has them all as south, west, north, east; tools/pieces.py reads it too. */
const { centre, ...others } = AREAS; export const BOXES = Object.fromEntries(Object.entries(others).map(([id, L]) => [id, L.map(([s, w, n, e]) => [...project(n, w), ...project(s, e)].map(v => Math.round(v * 100) / 100))]));
/** Which of them x, z lies in: its id, if any. A place on the very border is in. */
export const pieceAt = (x, z) => Object.keys(BOXES).find(id => BOXES[id].some(b => x > b[0] - .01 && x < b[2] + .01 && z > b[1] - .01 && z < b[3] + .01));
/** Those that have been built, one after the other; empty boxes for the rest. The horizon draws nothing there. */
export const MORE = Object.values(BOXES).flat().map(() => [1, 1, 0, 0]);
/** How often a piece has been added: what was worked out from the outline before may be out of date. */
export let covered = 0;
export function cover(boxes) { covered++; out = null; for (const b of boxes) MORE.find(q => q[2] < q[0]).splice(0, 4, ...b); }
/** Metres to the nearest edge of all that can be ridden, below 0 outside. Where two parts meet there is no edge: a little way past a border counts from the other side. */
export const rimAt = (x, z) => { let d = rim0(x, z); for (const b of MORE) if (b[2] > b[0]) d = Math.max(d, Math.min(x - b[0], b[2] - x, z - b[1], b[3] - z)); return d; };
const rim0 = (x, z) => { let d = Math.min(x - RIDE[0], RIDE[2] - x, z - RIDE[1], RIDE[3] - z); const [a, b] = CUTS; return Math.min(d, Math.max(x - a[2], z - a[3]), Math.max(b[0] - x, b[1] - z)); };
/** All that cannot be ridden, as boxes; worked out again when a piece is added. */
let out = null; const outside = () => { const all = [RIDE, ...CUTS, ...MORE.filter(b => b[2] > b[0])], cuts = i => [...new Set([-1e6, 1e6, ...all.flatMap(b => [b[i], b[i + 2]])])].sort((a, b) => a - b), X = cuts(0), Z = cuts(1), L = []; for (let i = 1; i < X.length; i++) for (let j = 1; j < Z.length; j++) if (rimAt((X[i - 1] + X[i]) / 2, (Z[j - 1] + Z[j]) / 2) < 0) L.push([X[i - 1], Z[j - 1], X[i], Z[j]]); return L; };
/** Is there an edge within r metres? rimAt() is 0 between two pieces that have both been built; here such a border does not count. */
export const edgeNear = (x, z, r) => (out ??= outside()).some(b => Math.max(b[0] - x, x - b[2], b[1] - z, z - b[3]) < r);
