// The model workshop's toolbox: shapes, shared materials, and the runtime that draws models one at a time or in crowds.
// A model file exports `meta` and `build(k, detail)`; see docs/MODELS.md.
import { json, fromBase64 as b64 } from './net.js';
import * as THREE from 'three';
import { lettering } from './lean.js';
import * as S from './shapes.js';
import { U, hash, clamp, lerp } from './data.js';
import { detailTexture, streetTexture } from './textures.js';
export { THREE, U, hash, clamp, lerp };
export * from './shapes.js';
export { cabin } from './cabin.js';
export { crew } from './crew.js';
export { lampSpots, LAMP_VARS, LAMP_CODE } from './lamps.js';
const { paint, box, cyl, lathe, merge } = S, V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- more shapes. All return vertex-coloured, non-indexed geometry, y up, metres.
/** Closed polygon [[x,z],...] seen from above, raised from y0 to y1. holes: [[[x,z],...],...] */
export function prism(ring, y0, y1, hex, holes = []) {
  const s = new THREE.Shape(ring.map(p => new THREE.Vector2(p[0], -p[1]))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], -p[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return paint(g, hex);
}
/** Outline [[x,y],...] facing +z, given thickness d (centred on z=0). holes as outlines. opts: bevel */
export function plate(pts, d, hex, holes = [], bevel = 0) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p))));
  const g = new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -d / 2 + bevel); return paint(g, hex);
}
/** Outline of an arch-topped opening, base centre at 0,0. rise: 'round' | 'pointed' | 'flat' | 'segment' */
export function archPts(w, h, rise = 'round', n = 10) {
  const r = w / 2, p = [[-r, 0], [r, 0]];
  if (rise === 'flat') return [...p, [r, h], [-r, h]];
  if (rise === 'round') for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; p.push([Math.cos(a) * r, h - r + Math.sin(a) * r]); }
  else if (rise === 'segment') { const s = h - w * .18, R = (r * r + (w * .18) ** 2) / (2 * w * .18), c = s + w * .18 - R, a0 = Math.asin(r / R); for (let i = 0; i <= n; i++) { const a = a0 - i / n * 2 * a0; p.push([Math.sin(a) * R, c + Math.cos(a) * R]); } }
  else { const R = w, top = R * Math.sin(Math.PI / 3), s = h - top; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 3; p.push([-r + Math.cos(a) * R, s + Math.sin(a) * R]); } for (let i = n - 1; i >= 0; i--) { const a = i / n * Math.PI / 3; p.push([r - Math.cos(a) * R, s + Math.sin(a) * R]); } }
  return p;
}
/** Wall in the xy plane facing +z, base centre 0,0, with arch-topped openings [{x,y,w,h,rise}] cut clean through. */
export const wallWith = (w, h, d, hex, openings = []) => plate([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], d, hex, openings.map(o => archPts(o.w, o.h, o.rise ?? 'round').map(([x, y]) => [x + o.x, y + Math.max(o.y, .001)])));
/** Move, turn and scale a geometry (or a list) in place; returns it. rot in radians, order: scale, rotate, move. */
export function put(g, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) { const m = new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), Array.isArray(scale) ? V(...scale) : V(scale, scale, scale)); const neg = m.determinant() < 0, f = q => { place(q, m); if (neg) flip(q); return q; }; return Array.isArray(g) ? g.map(f) : f(g); }
/** applyMatrix4, without the per-vertex objects. */
function place(q, m) {
  const P = q.attributes.position, N = q.attributes.normal, e = m.elements; if (!(P?.array instanceof Float32Array) || P.isInterleavedBufferAttribute || (N && !(N.array instanceof Float32Array)) || q.attributes.tangent) return q.applyMatrix4(m);
  const p = P.array, [a, b, c, , d, f, g, , h, i, j, , x, y, z] = e; for (let k = 0, n = P.count * 3; k < n; k += 3) { const u = p[k], v = p[k + 1], w = p[k + 2]; p[k] = a * u + d * v + h * w + x; p[k + 1] = b * u + f * v + i * w + y; p[k + 2] = c * u + g * v + j * w + z; } P.needsUpdate = true;
  if (N) { const E = NM.getNormalMatrix(m).elements, r = N.array; for (let k = 0, n = N.count * 3; k < n; k += 3) { const u = r[k], v = r[k + 1], w = r[k + 2], X = E[0] * u + E[3] * v + E[6] * w, Y = E[1] * u + E[4] * v + E[7] * w, Z = E[2] * u + E[5] * v + E[8] * w, l = 1 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1); r[k] = X * l; r[k + 1] = Y * l; r[k + 2] = Z * l; } N.needsUpdate = true; } q.boundingBox = q.boundingSphere = null; return q;
}
const NM = new THREE.Matrix3();
function flip(g) { for (const a of Object.values(g.attributes)) { const n = a.itemSize, A = a.array; for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) { const p = (i + 1) * n + k, q = (i + 2) * n + k, t = A[p]; A[p] = A[q]; A[q] = t; } } }
export const copy = g => Array.isArray(g) ? g.map(q => q.clone()) : g.clone();
/** n copies about the y axis; f(i, angle) returns geometry or a list built facing +z at the origin; r pushes it out along +z first. */
export const around = (n, r, f, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2, g = [f(i, a)].flat(); return g.map(q => put(q, { at: [Math.sin(a) * r, 0, Math.cos(a) * r], rot: [0, a, 0] })); }).flat();
/** n copies along a step [dx,dy,dz], centred when centre is true. */
export const row = (n, step, f, centre = true) => Array.from({ length: n }, (_, i) => { const k = centre ? i - (n - 1) / 2 : i; return [f(i, k)].flat().map(q => put(q, { at: step.map(s => s * k) })); }).flat();
/** The same thing on both sides of the x=0 plane. */
export const mirror = g => { const a = [g].flat(); return [...a, ...put(copy(a), { scale: [-1, 1, 1] })]; };
/** Square-section pyramid or spire: base half-width r at y0 to a point (or half-width r2) at y1, n sides. Flat faces face the axes when n is 4. */
export const spire = (r, y0, y1, hex, n = 4, r2 = 0) => { const g = new THREE.CylinderGeometry(r2 * (n === 4 ? Math.SQRT2 : 1), r * (n === 4 ? Math.SQRT2 : 1), y1 - y0, n, 1).toNonIndexed(); g.rotateY(Math.PI / n); g.translate(0, (y0 + y1) / 2, 0); g.computeVertexNormals(); return paint(g, hex); };
/** Pitched roof on a w (x) by d (z) plan: 'gable' (ridge along x) or 'hip'. */
export function roof(w, d, h, hex, kind = 'gable', y = 0) { const a = w / 2, b = d / 2, r = kind === 'hip' ? Math.max(0, a - b) : a, T = [], q = (...p) => T.push(...p[0], ...p[1], ...p[2], ...(p[3] ? [...p[0], ...p[2], ...p[3]] : [])); q([-a, y, b], [a, y, b], [r, y + h, 0], [-r, y + h, 0]); q([a, y, -b], [-a, y, -b], [-r, y + h, 0], [r, y + h, 0]); q([a, y, b], [a, y, -b], [r, y + h, 0]); q([-a, y, -b], [-a, y, b], [-r, y + h, 0]); q([-a, y, -b], [a, y, -b], [a, y, b], [-a, y, b]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); g.computeVertexNormals(); return paint(g, hex); }
/** Classical column, base centre at origin: order 'doric' | 'ionic' | 'corinthian'. */
export function column(h, r, hex, order = 'doric', seg = 16) { const b = r * 1.35, c = r * 1.4, ch = order === 'corinthian' ? r * 2.2 : r * .9; const p = [box(b * 2, r * .4, b * 2, hex, 0, r * .2), lathe([[b * .98, r * .4], [b, r * .55], [r * 1.08, r * .85], [r, r], [r * .99, h * .35], [r * .85, h - ch], [r * .98, h - ch + r * .1], [r * .88, h - ch + r * .2], ...(order === 'corinthian' ? [[r * .95, h - ch * .5], [r * 1.25, h - r * .4]] : [[r * 1.2, h - r * .4]])], hex, seg), box(c * 2, r * .4, c * 2, hex, 0, h - r * .2)]; if (order === 'ionic') for (const s of [-1, 1]) for (const z of [-1, 1]) p.push(cyl(r * .42, r * .42, r * .3, hex, 12, s * r * 1.05, h - r * .75, z * r * .85, Math.PI / 2)); return merge(p); }
/** Row of turned balusters with plinth and rail, along x, base at y=0. */
export const balustrade = (len, h, hex, gap = .3) => { const n = Math.max(1, Math.floor(len / gap)), p = [box(len, h * .16, h * .3, hex, 0, h * .08), box(len, h * .14, h * .34, hex, 0, h * .93)]; for (let i = 0; i < n; i++) p.push(lathe([[h * .07, 0], [h * .1, h * .2], [h * .045, h * .5], [h * .07, h * .7]], hex, 6, (i - (n - 1) / 2) * len / n, h * .16)); return merge(p); };
/** Triangular pediment: outline w wide, h tall, d deep, facing +z, base centre at origin. */
export const pediment = (w, h, d, hex, inner = hex) => merge([plate([[-w / 2, 0], [w / 2, 0], [0, h]], d * .7, inner), put(plate([[-w / 2 - h * .15, 0], [w / 2 + h * .15, 0], [0, h * 1.18]], d, hex, [[[-w / 2 + h * .5, h * .16], [w / 2 - h * .5, h * .16], [0, h * .86]]]), {})]);
/** Surface through a grid of points rows[i][j]=[x,y,z]; smooth shaded. Good for bodies, sails, cloth and hulls. Counter-clockwise rows upward face outward. */
export function skin(rows, hex, { closeU = false, smooth = true } = {}) { const n = rows.length, m = rows[0].length, p = rows.flat(2), ix = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < (closeU ? m : m - 1); j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; ix.push(a, b, c, b, d, c); } let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); if (!smooth) g = g.toNonIndexed(); g.computeVertexNormals(); return paint(g, hex); }
/** Rings of an organic body: list of {at:[x,y,z], r:[rx,ry]} joined along their path and capped. Good for animals, limbs and torsos. */
export function body(list, hex, seg = 12) { const n = list.length, P = list.map(q => V(...q.at)), rows = [], up = V(0, 1, 0); for (let i = 0; i < n; i++) { const t = P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(); let sx = up.clone().cross(t); if (sx.lengthSq() < 1e-4) sx = V(1, 0, 0); sx.normalize(); const sy = t.clone().cross(sx).normalize(), [rx, ry] = Array.isArray(list[i].r) ? list[i].r : [list[i].r, list[i].r], r = []; for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2, q = P[i].clone().addScaledVector(sx, Math.cos(a) * rx).addScaledVector(sy, Math.sin(a) * ry); r.push([q.x, q.y, q.z]); } rows.push(r); } const cap = i => Array.from({ length: seg }, () => P[i].toArray()); return skin([cap(0), ...rows, cap(n - 1)], hex, { closeU: true }); }
/** Recolour by position: f(x,y,z,color) may change the THREE.Color. */
export function shade(g, f) { const p = g.attributes.position, c = g.attributes.color, k = new THREE.Color(); for (let i = 0; i < p.count; i++) { k.fromBufferAttribute(c, i); f(p.getX(i), p.getY(i), p.getZ(i), k); k.toArray(c.array, i * 3); } return g; }
/** Flat card facing +z with 0..1 uv, for decals and foliage. */
export const card = (w, h, ...p) => paint(new THREE.PlaneGeometry(w, h), 0xffffff, ...p);
export const bounds = g => { g.computeBoundingBox(); return g.boundingBox; };

// ---------- made the same way by several models
/** Flat-shaded triangles from a list of numbers, three to a corner. */
export const tris = (T, hex) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); g.computeVertexNormals(); return paint(g, hex); };
/** Four-cornered faces [[a, b, c, d], ...], each corner [x,y,z], anticlockwise from outside. */
export const quads = (Q, hex) => { const T = []; for (const [a, b, c, d] of Q) T.push(...a, ...b, ...c, ...a, ...c, ...d); return tris(T, hex); };
/** Open rod from a to b, r thick at a and r2 at b. */
export const bar = (a, b, r, hex, n = 5, r2 = r) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), n, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(.5); return paint(g, hex, m.x, m.y, m.z); };
/** Turned like a lathe, but with n flat sides that face the axes. */
export const oct = (pts, hex, x = 0, y = 0, z = 0, n = 8) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n).toNonIndexed(); g.rotateY(Math.PI / n); g.computeVertexNormals(); return paint(g, hex, x, y, z); };
/** n points on a circle round x, y. */
export const ring = (n, r, x = 0, y = 0, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/** Outline of an n-lobed foil that reaches R, first lobe upright (or turned by a0), counter-clockwise. */
export const foil = (n, R, seg, x = 0, y = 0, a0 = Math.PI / 2) => { const r = R * (n === 3 ? .47 : .42), d = R - r, h = Math.PI / n, c = d * Math.cos(h) + Math.sqrt(r * r - (d * Math.sin(h)) ** 2), e = Math.atan2(c * Math.sin(h), c * Math.cos(h) - d), p = []; for (let i = 0; i < n; i++) { const a = a0 + i * 2 * h; for (let j = 0; j < seg; j++) { const b = a - e + j / seg * 2 * e; p.push([x + Math.cos(a) * d + Math.cos(b) * r, y + Math.sin(a) * d + Math.sin(b) * r]); } } return p; };
/** Slab w by h by d with its four long edges cut off by c. */
export const cham = (w, h, d, c, hex, ...p) => { const a = w / 2, b = h / 2, L = [[a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c], [-a + c, -b], [a - c, -b]], g = new THREE.ExtrudeGeometry(new THREE.Shape(L.map(v => new THREE.Vector2(...v))), { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return paint(g, hex, ...p); };
/** Leaves out triangles nobody can see: hide(normal, centre) -> true. */
export const trim = (list, hide) => [list].flat(9).filter(Boolean).map(g0 => { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array, keep = []; for (let t = 0; t < p.length; t += 9) { const u = [p[t + 3] - p[t], p[t + 4] - p[t + 1], p[t + 5] - p[t + 2]], v = [p[t + 6] - p[t], p[t + 7] - p[t + 1], p[t + 8] - p[t + 2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l > 1e-10 && !hide(n.map(q => q / l), [0, 1, 2].map(i => (p[t + i] + p[t + 3 + i] + p[t + 6 + i]) / 3))) keep.push(t / 9); } if (!keep.length) return null; const o = g.clone(); for (const [k, a] of Object.entries(g.attributes)) { const w = a.itemSize * 3, A = new a.array.constructor(keep.length * w); keep.forEach((t, i) => A.set(a.array.subarray(t * w, t * w + w), i * w)); const b = a.clone(); b.array = A; b.count = keep.length * 3; o.setAttribute(k, b); } return o; }).filter(Boolean);
/** Keeps the triangles whose corner normal passes f(x, y, z). */
export const keepFaces = (g, f) => { const N = g.attributes.normal.array, keep = []; for (let i = 0; i < N.length / 9; i++) if (f(N[i * 9], N[i * 9 + 1], N[i * 9 + 2])) keep.push(i); for (const n of Object.keys(g.attributes)) { const at = g.attributes[n], s = at.itemSize * 3, o = new Float32Array(keep.length * s); keep.forEach((i, j) => { for (let q = 0; q < s; q++) o[j * s + q] = at.array[i * s + q]; }); g.setAttribute(n, new THREE.BufferAttribute(o, at.itemSize)); } return g; };
/** Geometry from lists of numbers: p places, n normals, c colours, u uv. */
export const surface = S => { const g = new THREE.BufferGeometry(); for (const [n, d, i] of [['position', S.p, 3], ['normal', S.n, 3], ['color', S.c, 3], ['uv', S.u, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(d, i)); return g; };

// ---------- materials, shared by every model so that hundreds of parts cost few draw calls. docs/MATERIALS.md explains them
const NOISE = { value: null }, GRAIN = { value: null }, FRONTS = { value: null }; export const setNoise = t => { NOISE.value = t; GRAIN.value ??= detailTexture(); FRONTS.value ??= streetTexture(); };
// Shiny things reflect a street, not an empty sky: two rows of house fronts along an axis, with the road between them.
// uSt = direction of the street (x, z), metres ridden along it, height of the houses (18 = as drawn); uSw = a point on the centre line (x, z), distance from there to the fronts, half the width of the road
const ST = { value: new THREE.Vector4(1, 0, 0, 18) }, SW = { value: new THREE.Vector4(0, 0, 8.5, 4) }, stTo = { a: null, h: 18, w: 8.5, r: 4, t: 0, x: 0, z: 0 };
/** Every frame, before drawing: tells the reflections which street the rider is in. */
export function streetAt(dt, x, z, S) {
  const v = ST.value, w = SW.value, q = stTo; if (q.a === null || Math.hypot(x - q.x, z - q.z) > 60) { q.a = undefined; q.t = 0; } else v.z = (v.z + (x - q.x) * v.x + (z - q.z) * v.y) % 6400; q.x = x; q.z = z;
  if ((q.t -= dt) <= 0) { q.t = .2; const g = S.nearest(x, z, 40, 6); if (g) { const s = v.x * g.dx + v.y * g.dz < 0 ? -1 : 1; q.b = [g.dx * s, g.dz * s]; q.r = S.w[g.e] / 2; q.w = q.r + 3.4; q.h = S.rank[g.e] > 5 ? 14 : 18; q.c = [(x - g.x) * -g.dz * s + (z - g.z) * g.dx * s]; } else q.h = 5; }
  if (q.b) { const k = q.a === undefined ? 1 : 1 - Math.exp(-dt * 3), X = v.x + (q.b[0] - v.x) * k, Z = v.y + (q.b[1] - v.y) * k, l = Math.hypot(X, Z) || 1; v.x = X / l; v.y = Z / l; w.z += (q.w - w.z) * k; w.w += (q.r - w.w) * k; q.o = q.o === undefined || k === 1 ? q.c[0] : q.o + (q.c[0] - q.o) * k; w.x = x + v.y * q.o; w.y = z - v.x * q.o; } v.w += (q.h - v.w) * (q.a === undefined ? 1 : 1 - Math.exp(-dt * 2)); q.a = 1;
}
const REFLECT = `uniform sampler2D tFr; uniform vec4 uSt, uSw;
vec3 streetSee(vec3 sky, vec3 wp, vec3 R, float ro, vec3 amb) { vec2 n = vec2(-uSt.y, uSt.x), p = wp.xz - uSw.xy; float side = dot(R.xz, n), al = dot(R.xz, uSt.xy), lat = dot(p, n), s = max(abs(side), .002), D = max(uSw.z - lat * sign(side), .6) / s, y = wp.y + R.y * D, soft = .3 + ro * (7. + .9 * abs(y));
  float sc = 18. / uSt.w, lit = 0.; vec2 q = vec2((uSt.z + dot(p, uSt.xy) + al * D) / 64. + step(0., side) * .37, y * sc / 20.); float dull = clamp(ro * 4. - .6, 0., 1.); vec4 f = texture2D(tFr, clamp(q, vec2(-1e3, .004), vec2(1e3, mix(.999, .5, dull))), 1.6 + ro * (3. + ro * 13.)); vec3 calm = texture2D(tFr, clamp(q, vec2(-1e3, .1), vec2(1e3, .6)), mix(6., 9., smoothstep(12., 40., D))).rgb; calm = mix(vec3(dot(calm, vec3(.333))), calm, .45); f.rgb = mix(calm, f.rgb, .5 * smoothstep(30., 11., D) * mix(1., .08, smoothstep(2.5, 8., y))); // paint and glass keep the light and dark of the houses, not every pane
 float wall = max(smoothstep(.0, .42, f.a), dull) * smoothstep(uSt.w * 1.12 + soft, uSt.w * 1.12 - soft * .5, y) * smoothstep(260., 90., D);
  #ifdef LIGHT_PARS
    vec2 hp = wp.xz + R.xz * D + n * sign(side) * 3.; vec4 tw = texture(lTown, lUv(hp, 4.)), t2 = texture(lTown, lUv(hp + n * sign(side) * 6.5, 4.)); if (t2.a > tw.a) tw = t2; float th = tw.a * tw.a * 200., is = smoothstep(2., 7., th); vec3 tc = tw.rgb * tw.rgb; tc = mix(vec3(dot(tc, vec3(.333))), tc, .34); f.rgb *= mix(vec3(1.), tc / max(dot(calm, vec3(.333)), .05), .32 * is);
    float leaf = (1. - is) * smoothstep(5.5 + soft, 2.5 - soft, y + 2. * (texture2D(tFr, vec2(q.x * 1.3, .3), 5.).r - .4) * smoothstep(18., 7., D)) * smoothstep(.0, .02, uSt.w - 6.); wall *= is; // an open side has trees and hedges, not houses
  #endif
  #if NUM_DIR_LIGHTS > 0
    vec3 L = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz; float f0 = max(0., -dot(L.xz, n) * sign(side)), sh = uSt.w - 2. * uSw.z * L.y / max(f0, .02); vec3 sun = directionalLights[0].color * f0 * smoothstep(sh - 1.5, sh + 1.5, y);
  #else
    vec3 sun = vec3(0.);
  #endif
  vec3 c = f.rgb * (amb * .85 + sun) * .318 + smoothstep(.55, .95, f.a) * uNight * vec3(1.5, 1.02, .55) * .42, o = mix(sky, c, wall);
  #ifdef LIGHT_PARS
    o = mix(o, vec3(.052, .056, .04) * (amb + sun * .5) * .45, leaf * .8);
  #endif

  float g = smoothstep(ro * .3 + .015, -ro * .3 - .015, R.y + min(0., wp.y) * 0.), dn = wp.y / max(-R.y, .02), at = abs(lat + side * dn); vec3 rd = mix(vec3(.085, .085, .088), vec3(.24, .23, .21), smoothstep(uSw.w - .15, uSw.w + .15, at)) * mix(1., .5, uWet); rd *= amb * .318 * smoothstep(-.2, 1.3, dn); if (uWet > .1) rd += o * .12 * uWet; float gw = smoothstep(.0, .06 + ro * .5, -y) * step(R.y, 0.); return mix(o, rd, max(gw, g * step(uSw.z * 3., D) * .8)); }
`, SEE = `#include <lights_fragment_maps>
#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
{ vec3 kw = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz, amb = 3.14159 * textureLod(envMap, vec3(0., 1., 0.), ENVMAP_MAX_LOD).rgb * envMapIntensity;
  if (material.roughness < .62) radiance = mix(streetSee(radiance, kw, (vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz, material.roughness, amb), radiance, smoothstep(.3, .62, material.roughness));
  #ifdef USE_CLEARCOAT
    clearcoatRadiance = streetSee(clearcoatRadiance, kw, (vec4(reflect(-geometryViewDir, geometryClearcoatNormal), 0.) * viewMatrix).xyz, material.clearcoatRoughness, amb);
  #endif
}
#endif`;
/** Gives any MeshStandardMaterial or MeshPhysicalMaterial the street reflections. Chains with an existing onBeforeCompile. */
export function reflective(m) { const was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (s, r) => { was?.call(m, s, r); seeStreet(s); }; const k0 = key ? key() : ''; m.customProgramCacheKey = () => 'st' + k0; return m; }
function seeStreet(s) { s.uniforms.tFr = FRONTS; s.uniforms.uSt = ST; s.uniforms.uSw = SW; s.uniforms.uWet = U.uWet; s.uniforms.uNight = U.uNight; const f = s.fragmentShader, un = n => new RegExp(`uniform [^;]*\\b${n}\\b`).test(f) ? '' : `uniform float ${n};\n`, head = un('uWet') + un('uNight') + REFLECT; s.fragmentShader = f.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + head).replace('#include <lights_fragment_maps>', SEE); }

// What each kind of surface does to colour (c), roughness (ro), the slope of the surface (g, along the axes of q) and the coat of varnish (co).
// q = metres on the face, px = metres per pixel, nr = 1 close up, W = place in the world, up = 1 on level tops
const HEAD = `varying vec3 kP, kN; uniform sampler2D tNz, tGr; uniform float uNight, uWet; float kh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); } vec2 kG; vec2 kQ; float kRo, kCo;
vec4 tri(float s) { vec3 w = pow(abs(kN), vec3(4.)); w /= w.x + w.y + w.z; return texture2D(tNz, kP.zy * s) * w.x + texture2D(tNz, kP.xz * s) * w.y + texture2D(tNz, kP.xy * s) * w.z; }
vec2 wallUv() { return abs(kN.x) > abs(kN.z) ? vec2(kP.z, kP.y) : vec2(kP.x, kP.y); }
mat2x3 kFrame(vec3 n) { vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), A = cross(b, n), B = cross(n, a); vec2 u = dFdx(kQ), v = dFdy(kQ); vec3 T = A * u.x + B * v.x, S = A * u.y + B * v.y; float m = max(dot(T, T), dot(S, S)); m = m == 0. ? 0. : inversesqrt(m); return mat2x3(T * m, S * m); }`;
const GRAINY = (k, amp) => `if (nr > 0.) g += (texture2D(tGr, q * ${k.toFixed(1)}).rg - .5) * ${amp.toFixed(3)} * nr;`;
const DUST = k => `{ float n = texture2D(tNz, q * vec2(1.3, .5)).a, n2 = texture2D(tNz, q * .37).g, d = low * low * (.25 + n * .5 + n2 * .7) * ${k.toFixed(2)}; c = mix(c, vec3(.15, .135, .115), d); ro = mix(ro, .75, d); co *= 1. - d; }`;
// The same for black plastic and tyres: dark things keep less of it, or low sun turns them beige.
const DARK = k => `{ float n = texture2D(tNz, q * vec2(1.3, .5)).a, d = low * low * (.25 + n * 1.1) * ${k.toFixed(2)} * (.25 + .75 * smoothstep(.012, .09, dot(c, vec3(.333)))); c = mix(c, vec3(.15, .135, .115), d); ro = mix(ro, .8, d); co *= 1. - d; }`;
// Road film: what the wheels throw up on tall flat sides (buses, vans, lorries), thinning out over the first metre and a half, with runs where rain has pulled it down.
const FILM = `if (kw.y < 2.6 && abs(kN.y) < .5) { float n = texture2D(tNz, q * vec2(.9, .35)).a, r = texture2D(tNz, vec2(q.x * 2.7, kP.y * .13)).a, f = clamp(exp(-max(kw.y - .3, 0.) * 1.7) * (.3 + .75 * n) + smoothstep(.5, .9, r) * .1 * smoothstep(2.6, 1.2, kw.y), 0., .75) * (1. - .5 * uWet); c = mix(c, vec3(.15, .135, .115), f * .66); ro += f * .4; co *= 1. - f * .85; }`;
const BEADS = `if (uWet > .05) { float k = uWet * smoothstep(.0028, .0008, px); vec2 b = (texture2D(tGr, q * 6.).ba - .5) * k; g += b * 1.2 * step(.02, dot(b, b)) ; ro *= mix(1., .6, uWet); }`, SOAK = `{ float w = uWet * (.35 + .65 * up); c *= 1. - .34 * w; ro *= 1. - .45 * w; }`;
const WEAR = `vec4 n1 = tri(.11), n2 = tri(.9); float dirt = n1.r * .55 + n1.g * .45; c *= .74 + dirt * .5; c *= .9 + n2.a * .2; if (abs(kN.y) < .6) { vec2 z = wallUv(); float s = texture2D(tNz, vec2(z.x * .31, z.y * .021 + .3)).a, t = texture2D(tNz, vec2(z.x * 1.3, z.y * .05)).g; c *= 1. - smoothstep(.5, .78, s * .7 + t * .3) * .3; } c *= mix(vec3(1.), vec3(.62, .6, .56), smoothstep(-.2, -.8, kN.y)); c *= mix(vec3(1.), vec3(.78, .78, .74), low * (.5 + n2.g * .8));`;
// Even the reddest paint sends back a little of every colour; without this a bus in the shade has no green or blue at all and looks printed.
const HAZE = `{ float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), .07) + (hi - lo) * .035; }`;
const SURF = {
  stone: `${WEAR} if (abs(kN.y) < .6) { vec2 z = wallUv(); float r = floor(z.y / .42), o = z.x / 1.1 + mod(r, 2.) * .5; vec2 f = vec2(fract(o), fract(z.y / .42)), fw = fwidth(z) / vec2(1.1, .42), e = vec2(min(f.x, 1. - f.x) * 1.1, min(f.y, 1. - f.y) * .42); float j = min(e.x, e.y), v = clamp(1. - max(fw.x, fw.y) * 2.2, 0., 1.), id = kh(vec3(floor(o), r, 3.)); c *= 1. - (1. - smoothstep(.004, .02, j)) * .3 * v; c *= 1. + (id - .5) * .15 * v; c *= mix(vec3(1.), vec3(1.05, 1., .92), (fract(id * 7.) - .35) * v); q = z; if (nr > 0.) g += (e.x < e.y ? vec2(sign(.5 - f.x), 0.) : vec2(0., sign(.5 - f.y))) * (1. - smoothstep(.003, .012, j)) * -.55 * nr; } ${GRAINY(2.3, .55)} ${SOAK}`,
  plain: `${WEAR} ${GRAINY(2.6, .4)} ${SOAK}`,
  brick: `${WEAR} if (abs(kN.y) < .7) { vec2 z = wallUv(); float r = floor(z.y / .075); vec2 u = vec2(z.x / .225 + mod(r, 2.) * .5, z.y / .075), f = fract(u), e = vec2(min(f.x, 1. - f.x) * .225, min(f.y, 1. - f.y) * .075); float v = clamp(1. - fwidth(z.y) / .075 * 1.4, 0., 1.), j = min(e.x, e.y) + (texture2D(tNz, z * 3.).a - .5) * .004, id = kh(vec3(floor(u), 1.)), h2 = fract(id * 13.7); c *= 1. + (id - .5) * .5 * v; c *= mix(vec3(1.), h2 > .9 ? vec3(.5, .47, .5) : mix(vec3(1.1, .93, .8), vec3(.95, 1.02, 1.05), fract(id * 5.3)), .8 * v); float m = (1. - smoothstep(.0035, .0075, j)) * v; c = mix(c, vec3(.36, .335, .29) * (.7 + texture2D(tNz, z * .7).r * .6), m * .72); q = z; if (nr > 0.) g += (e.x < e.y ? vec2(sign(.5 - f.x), 0.) : vec2(0., sign(.5 - f.y))) * smoothstep(.002, .005, j) * (1. - smoothstep(.006, .011, j)) * -.8 * nr; } ${GRAINY(5, .7)} ${SOAK}`,
  roof: `vec4 n1 = tri(.15); c *= .78 + n1.r * .42; { float s = abs(kN.x) > abs(kN.z) ? kP.z : kP.x, f = fract(s / .6), v = clamp(1. - fwidth(s) * 2.5, 0., 1.); c *= 1. - (1. - smoothstep(.02, .06, min(f, 1. - f))) * .22 * v; } { float t = tri(.6).a; c = mix(c, vec3(dot(c, vec3(.33))) * vec3(1.1, 1.12, 1.08) + .02, smoothstep(.5, .75, t) * .4); ro += (t - .5) * .4; } ${GRAINY(1.7, .4)} ${SOAK}`,
  paint: `${HAZE} { vec4 n = texture2D(tNz, q * .8); c *= .93 + n.g * .14; ro += (n.r - .5) * .16; if (nr > 0.) { float s = texture2D(tNz, q * vec2(9., 2.3)).a; c *= 1. - smoothstep(.72, .85, s) * .1 * nr; float h = smoothstep(.655, .68, texture2D(tNz, q * 2.9).a * .62 + texture2D(tNz, q * 13.).a * .38) * nr; c = mix(c, c * .35 + .055, h * .75); ro += h * .3; co *= 1. - h * .8; } } ${FILM} ${DUST(.45)} ${GRAINY(6, .045)} ${BEADS}`,
  tint: `${HAZE} { vec4 n = texture2D(tNz, q * .5); co *= .94 + n.r * .1; } ${DUST(.62)} ${GRAINY(5, .03)} ${BEADS}`,
  metal: `{ vec4 n = tri(1.4); c *= .92 + n.r * .15; ro += (n.g - .45) * .13; if (nr > 0.) c *= 1. - smoothstep(.62, .8, texture2D(tNz, q * 7.).a) * .22 * nr; } ${DUST(.4)} ${GRAINY(9, .05)} ${BEADS}`,
  gold: `{ vec4 n = tri(1.2); c *= .9 + n.r * .2; ro += (n.g - .45) * .16; c = mix(c, c * vec3(.62, .52, .42), smoothstep(.55, .8, texture2D(tNz, q * 4.).a) * .35); } ${GRAINY(7, .09)} ${BEADS}`,
  matte: `c *= .88 + tri(1.3).g * .24; ro += (texture2D(tNz, q * 2.).r - .5) * .3; ${DARK(.2)} ${GRAINY(11, .22)} ${SOAK}`,
  cloth: `c *= .8 + tri(3.).a * .4; if (px < .001) { float k = 1. - smoothstep(.0003, .001, px); vec2 z = q * 2500.; float o = sin(z.x) * sin(z.y); c *= 1. + o * .13 * k; g += vec2(cos(z.x) * sin(z.y), sin(z.x) * cos(z.y)) * .16 * k; } { float e = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))); c += (c + .012) * e * e * e * .9; } ${GRAINY(1.4, .16)} ${SOAK}`,
  glass: `{ vec4 n = texture2D(tNz, q * .33); ro += smoothstep(.45, .8, texture2D(tNz, q * vec2(1.1, .35)).a) * .1; g += (n.rg - .5) * .02; } ${DUST(.35)} ${BEADS}`,
  // new, all optional
  chrome: `{ ro += (tri(1.7).g - .45) * .12; if (nr > 0.) c *= 1. - smoothstep(.7, .86, texture2D(tNz, q * 6.).a) * .5 * nr; } ${DUST(.35)} ${BEADS}`,
  rubber: `c *= .55 + tri(2.).g * .28; ro += (texture2D(tNz, q * 3.).r - .5) * .3; { float e = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))); c += vec3(.006) * e * e; } ${DARK(.12)} ${GRAINY(14, .3)} ${SOAK}`,
  leather: `{ float n = texture2D(tNz, q * 5.).a; c *= .8 + n * .42; ro += (n - .5) * .34; if (nr > 0.) { vec2 b = (texture2D(tGr, q * 24.).rg - .5); g += b * .62 * nr; c *= 1. - clamp(dot(b, b) * 1.6, 0., .25) * nr; } }`,
  flesh: `{ float n = tri(4.).a, e = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))); c *= mix(vec3(.95, .9, .88), vec3(1.05, 1.02, 1.), n); c = mix(c, c * vec3(1.18, .78, .7), e * e * .55); } ${GRAINY(22, .22)}`,
  timber: `{ vec2 z = abs(kP.y - q.y) < .001 && abs(kN.y) < .5 ? q.yx : q; float n = texture2D(tNz, z * vec2(.35, 9.)).a, m = texture2D(tNz, z * vec2(1.3, 34.)).a; c *= .66 + n * .5 + m * .2; ro += (n - .5) * .2; if (nr > 0.) g += (texture2D(tGr, z * vec2(.4, 9.)).rg - .5) * .3 * nr; } ${DUST(.4)} ${SOAK}`,
};
SURF.window = SURF.glass; const BARE = '';
// Body paint of the everyday cars. vGap = distance to the nearest panel gaps (1 = 20 mm), vCar = baked shade, dirt 0..1, metallic 0..1, a number of its own.
SURF.car = `float gapD = min(abs(vGap.x), abs(vGap.y)) * .02, gapP = max(fwidth(gapD), max(.6 * min(length(dFdx(kP)), length(dFdy(kP))), 1e-5)), film = 0.; gapG = vec2(dFdx(gapD), dFdy(gapD)) / gapP; {
  float dirt = vCar.y, met = vCar.z, face = abs(dot(normalize(vNormal), normalize(vViewPosition))); vec3 sx = vec3(kP.xz, vCar.w * 17.), n0 = vec3(0.); vec4 a = texture2D(tNz, q * .8 + vCar.w * 5.), b = texture2D(tNz, q * 3.1 + vCar.w);
  c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), .05); c += .0035; c *= mix(1., mix(.7, 1.22, face * face), met); ro = mix(-.04, .06, met) + (a.r - .5) * .05; c *= .97 + a.g * .06;
  float h = kP.y, w1 = exp(-max(h - .16, 0.) * 5.5), top = smoothstep(.55, .95, kN.y), run = texture2D(tNz, vec2(q.x * 3.3 + vCar.w * 3., h * .16)).a, back = smoothstep(.3, 1., kN.z);
  film = w1 * (.35 + .9 * a.g) + top * (.1 + .3 * b.a * a.r) + back * .32 * (.4 + a.r) + (smoothstep(.5, .95, run) * .16 * a.r + (.1 + .3 * a.g) * (.5 + .5 * b.r)) * (1. - top); film = clamp(film * dirt * dirt * 1.5 + w1 * w1 * .2, 0., .85) * (1. - .45 * uWet);
  film += nr * dirt * .5 * smoothstep(.66, .74, texture2D(tNz, q * 9.).a) * (1. - film) * .35; c = mix(c, vec3(.155, .14, .118) * (.75 + .5 * b.g), film); ro += film * .38; co = 1. - film * .92; met *= 1. - film; carM = met;
  if (uWet > .05) { float k = uWet * smoothstep(.0045, .0012, px); vec2 z = top > .5 ? q : q * vec2(1., .55); vec4 d = texture2D(tGr, z * 3.6 + vCar.w), e = texture2D(tGr, q * 8.); vec2 u = (d.ba - .5) * .9 + (e.ba - .5) * .4, s = (texture2D(tGr, vec2(q.x * 7., h * .45)).ba - .5) * (1. - top); g += (u * smoothstep(.012, .05, dot(u, u)) + s * vec2(.22, .05)) * k; ro *= mix(1., .6, uWet); }
  c *= (.8 + .2 * vCar.x) * (1. + min(kN.y, 0.) * .7) * mix(.8, 1., smoothstep(.18, .8, h)); } float gapC = clamp((.0024 + gapP * .5 - gapD) / gapP, 0., 1.) * min(1., .0046 / gapP); gapE = exp(-max(gapD - .0022, 0.) / .0032) * (1. - gapC) * smoothstep(.0042, .0012, gapP); c *= 1. - gapC * .93; ro = mix(ro, .5, gapC); co *= 1. - gapC;`;
const CAR_V = `#ifdef USE_INSTANCING_COLOR
vCar = vec4(color.r, fract(instanceColor.r * 2048.) * 1.01, fract(instanceColor.g * 2048.) * 1.01, fract(instanceColor.b * 2048.)); vColor.rgb = floor(instanceColor.rgb * 2048.) / 2048.;
#else
vCar = vec4(color.r, .3, .5, .2); vColor.rgb = vec3(1.);
#endif
vGap = aGap;`;
/** The colour of one car, with what else is its own hidden in the last digits: how dirty (0..1), how metallic, and a number that picks its plate. */
export function coat(o, col) { col.set(o.color ?? 0xffffff); const h = o.dirt ?? hash(Math.round((o.hue ?? 0) * 9999) + (o.id ?? 0) * 7 + 3, 771), f = (v, k) => (Math.floor(Math.min(.999, v) * 2048) + Math.min(.985, Math.max(0, k))) / 2048, hi = Math.max(col.r, col.g, col.b), lo = Math.min(col.r, col.g, col.b), dark = 1 - .68 * Math.max(0, 1 - hi / .06), met = hi > .7 || hi < .012 ? 0 : hi - lo < .12 * hi + .03 ? .62 : col.b > col.r ? .5 : .15; col.setRGB(f(col.r, (.06 + .06 * dark) * dark + .88 * dark * h ** 1.6), f(col.g, met), f(col.b, hash(Math.round((o.hue ?? 0) * 9999) + (o.id ?? 0) * 3 + 1, 772))); return col; }
const RUN = code => `vec3 kw = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz, kz = abs(kN); kG = vec2(0.); kRo = 0.; kCo = 1.; kQ = kz.y > kz.x && kz.y > kz.z ? kP.xz : kz.x > kz.z ? kP.zy : kP.xy;
{ vec2 q = kQ, g = vec2(0.); vec3 c = diffuseColor.rgb; float px = max(length(dFdx(kP)), length(dFdy(kP))), nr = 1. - smoothstep(.0025, .009, px), up = clamp(kN.y, 0., 1.), low = 1. - smoothstep(.05, .62, kw.y - .1), ro = 0., co = 1.; ${code} diffuseColor.rgb = max(c, vec3(0.)); kG = g; kRo = ro; kCo = co; kQ = q; }`;
const BEND = 'if (dot(kG, kG) > 0.) { mat2x3 kf = kFrame(normal); normal = normalize(normal - (kf[0] * kG.x + kf[1] * kG.y) * faceDirection); }';
/** Patches a shader so that it wears one of the SURF recipes. */
function dress(s, code, { emissive = '', see = true, tone = '' } = {}) {
  s.uniforms.tNz = NOISE; s.uniforms.tGr = GRAIN; s.uniforms.uNight = U.uNight; s.uniforms.uWet = U.uWet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 kP, kN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nkP = position; kN = normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (code ? HEAD : 'varying vec3 kP, kN; uniform float uNight, uWet; float kh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')).replace('#include <color_fragment>', '#include <color_fragment>\n' + (code ? RUN(code) : '') + tone).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emissive);
  if (code) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + kRo, .03, 1.);').replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>\n${BEND}\n#ifdef USE_CLEARCOAT\nclearcoatNormal = normal;\n#endif`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= kCo; material.clearcoatRoughness = min(1., material.clearcoatRoughness + (1. - kCo) * .5);\n#endif');
  if (see) seeStreet(s);
}
// Slots that differ only in their recipe share one program, and a uniform picks the recipe. The Metal layer of an Apple machine keeps about ninety pipelines; a frame that uses more has the graphics process build every one of them again, each frame.
const SETS = {}, pick = L => L.map((c, i) => c && `if (kSlot == ${i}.) { ${c} }`).filter(Boolean).join(' else ');
function mat(o, code = '', { phys = false, solo = false, ...x } = {}) {
  const m = new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ vertexColors: true, ...o }), key = code + (x.emissive || '') + (x.tone || '') + (x.see === false ? 'n' : '');
  if (!code || solo || x.tone) { m.onBeforeCompile = s => dress(s, code, x); m.customProgramCacheKey = () => key; return m; }
  const id = (phys ? 'p' : 's') + (x.see === false ? 'n' : ''), set = SETS[id] ??= { code: [], emissive: [] }, slot = { value: set.code.length }; set.code.push(code); set.emissive.push(x.emissive || '');
  m.onBeforeCompile = s => { s.uniforms.kSlot = slot; dress(s, pick(set.code), { ...x, emissive: pick(set.emissive) }); s.fragmentShader = s.fragmentShader.replace('varying vec3 kP, kN;', 'varying vec3 kP, kN; uniform float kSlot;'); };
  m.customProgramCacheKey = () => 'set:' + id; return m;
}
const M = {}; let made = false;
/** The material slots a model may use. */
export const SLOTS = {
  stone: 'dressed Portland or Bath stone: fine courses, soot under ledges (rough)', plain: 'smooth stone, render, concrete, plaster (rough)', brick: 'brickwork courses 75 mm high (rough)', roof: 'slate, lead or copper: sheet seams (semi-rough)', paint: 'glossy painted metal or wood: phone boxes, buses, doors', tint: 'as paint, but multiplied by a colour chosen for each copy (use white or pale colours)', metal: 'bare steel, aluminium, bronze (metallic)', gold: 'gilding, polished brass', matte: 'timber, rubber, skin, plastic, anything dull', cloth: 'fabric, fur, feathers, moss (very rough)', glass: 'dark reflecting window glass, not see-through', window: 'window glass, some panes lit at night', curtain: 'modern glass tower cladding with floor lines, lit offices at night', clear: 'see-through glass', glow: 'lamps: soft by day, bright at night', signal: 'lit day and night (brake lights, LEDs)', leaf: 'foliage; double sided', water: 'still or falling water',
  car: 'body paint of a road vehicle: aGap (distance to panel gaps) and baked shade in the colour, see src/models/_car.js', chrome: 'polished chrome and mirror glass', rubber: 'tyres, seals, grips', leather: 'leather: seats, bags, gloves', flesh: 'skin of people', timber: 'bare or varnished wood with a grain',
};
export function materials() {
  if (made) return M; made = true; const D = THREE.DoubleSide;
  M.stone = mat({ roughness: .9 }, SURF.stone, { see: false }); M.plain = mat({ roughness: .86 }, SURF.plain, { see: false }); M.brick = mat({ roughness: .92 }, SURF.brick, { see: false }); M.roof = mat({ roughness: .55, metalness: .1 }, SURF.roof);
  M.paint = mat({ roughness: .36, clearcoat: .7, clearcoatRoughness: .1 }, SURF.paint, { phys: true }); M.tint = mat({ roughness: .42, clearcoat: 1, clearcoatRoughness: .035 }, SURF.tint, { phys: true });
  M.car = mat({ roughness: .4, clearcoat: 1, clearcoatRoughness: .02 }, SURF.car, { phys: true, solo: true }); { const b = M.car.onBeforeCompile; M.car.onBeforeCompile = s => { b(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aGap; varying vec2 vGap; varying vec4 vCar;').replace('#include <color_vertex>', '#include <color_vertex>\n' + CAR_V); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGap; varying vec4 vCar; float carM = 0., gapE = 0.; vec2 gapG = vec2(0.);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = carM;').replace('#include <clearcoat_normal_fragment_maps>', `if (gapE > .01) { vec3 ga = dFdx(-vViewPosition), gb = dFdy(-vViewPosition); normal = normalize(normal - normalize(ga * gapG.x / max(dot(ga, ga), 1e-9) + gb * gapG.y / max(dot(gb, gb), 1e-9) + 1e-9) * gapE * .75); }\n#include <clearcoat_normal_fragment_maps>`); }; }
  M.metal = mat({ roughness: .34, metalness: .88 }, SURF.metal); M.gold = mat({ roughness: .4, metalness: 1 }, SURF.gold); M.matte = mat({ roughness: .78 }, SURF.matte, { see: false }); M.cloth = mat({ roughness: .96 }, SURF.cloth, { see: false });
  M.chrome = mat({ roughness: .07, metalness: 1 }, SURF.chrome); M.rubber = mat({ roughness: .74 }, SURF.rubber, { see: false }); M.leather = mat({ roughness: .52 }, SURF.leather); M.flesh = mat({ roughness: .55 }, SURF.flesh, { see: false }); M.timber = mat({ roughness: .6 }, SURF.timber, { see: false });
  M.glass = mat({ roughness: .05, metalness: .25 }, SURF.glass); M.window = mat({ roughness: .06, metalness: .2 }, SURF.window, { emissive: 'if (uNight > .05) { vec3 c = floor(kP * vec3(.62, .3, .62) + kN * .01); float h = kh(c); totalEmissiveRadiance += vec3(1., .72, .4) * step(.5, h) * (.35 + h * .8) * uNight; }' });
  M.curtain = mat({ roughness: .1, metalness: .55 }, '', { see: false, tone: 'float fl = fract(kP.y / 3.9), vv = clamp(1. - fwidth(kP.y) / 3.9 * 2.5, 0., 1.); diffuseColor.rgb *= 1. - smoothstep(.86, .9, fl) * .45 * vv; diffuseColor.rgb *= .85 + kh(floor(vec3(kP.x, kP.y / 3.9, kP.z) * vec3(.66, 1., .66))) * .3 * vv;', emissive: 'if (uNight > .05) { vec3 c = floor(vec3(kP.x * .33, kP.y / 3.9, kP.z * .33)); float h = kh(c), r = kh(vec3(c.y, 4., 1.)); totalEmissiveRadiance += vec3(1., .86, .64) * step(.42, h * .6 + r * .4) * (1. - smoothstep(.84, .9, fract(kP.y / 3.9))) * .75 * uNight; }' });
  // see-through glass. Pure black (0x000000) in this slot is a soft shadow instead: see contact()
  M.clear = mat({ transparent: true, opacity: .24, roughness: .04, depthWrite: false }, '', { tone: 'float kS = step(dot(vColor.rgb, vec3(1.)), .0005), kT = 0.; if (kS > .5) diffuseColor.a = clamp(length(kN), 0., 1.); else if (abs(vColor.r - .0104) < .0008 && abs(vColor.b - .0104) < .0008) { kT = 1.; diffuseColor.a = clamp(vColor.g * 20., 0., 1.); diffuseColor.rgb = vec3(.006, .009, .0085); }' }); { const b = M.clear.onBeforeCompile; M.clear.onBeforeCompile = s => { b(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if (kS > .5) outgoingLight = vec3(0.); else { float e = pow(1. - abs(dot(geometryNormal, geometryViewDir)), 4.); diffuseColor.a = clamp(diffuseColor.a + e * .5 + dot(totalSpecular, vec3(.3)), 0., .96); outgoingLight += totalSpecular * kT * (1.9 / max(diffuseColor.a, .3) - 1.); }\n#include <opaque_fragment>'); }; } M.clear.userData.noShadow = true;
  M.glow = mat({ roughness: .4 }, '', { see: false, emissive: 'totalEmissiveRadiance += vColor.rgb * mix(.16, 3.1, uNight);' }); M.glow.userData.noShadow = true; M.signal = mat({ roughness: .4 }, '', { see: false, emissive: 'totalEmissiveRadiance += vColor.rgb * 1.5;' }); M.signal.userData.noShadow = true;
  M.leaf = mat({ roughness: .82, side: D }, 'c *= .62 + tri(1.7).a * .75;', { see: false, emissive: 'totalEmissiveRadiance += diffuseColor.rgb * .05;' }); M.water = mat({ roughness: .08, metalness: .1, transparent: true, opacity: .8 }, '', { see: false }); M.water.userData.noShadow = true;
  for (const k in M) M[k].name = k; return M;
}
// ---- one material for the small parts of street things: roughness, metal, light and the kind of surface travel with each vertex
/** slot -> roughness, metalness, lamp at night, lit always; anything without lights keeps its surface number in the last place. */
export const FINISH = { stone: [.9, 0], plain: [.86, 0], brick: [.92, 0], roof: [.55, .1], paint: [.24, 0], metal: [.34, .88], gold: [.4, 1], matte: [.78, 0], cloth: [.96, 0], glass: [.05, .25], window: [.06, .2, .3], curtain: [.1, .55], glow: [.4, 0, 1], signal: [.4, 0, 0, 1], chrome: [.07, 1], rubber: [.74, 0], leather: [.52, 0], flesh: [.55, 0], timber: [.6, 0] };
const KINDS = ['paint', 'metal', 'gold', 'matte', 'cloth', 'glass', 'stone', 'plain', 'brick', 'chrome', 'rubber', 'leather', 'flesh', 'timber']; KINDS.forEach((k, i) => { const f = FINISH[k]; f[2] ??= 0; f[3] = (i + 1) * 10 / 255; }); FINISH.window[3] = FINISH.glass[3];
let all; export function uber() {
  if (all) return all; const m = all = new THREE.MeshStandardMaterial({ vertexColors: true }), code = `float kc = vM.w * 25.5; ` + KINDS.map((k, i) => `${i ? 'else ' : ''}if (abs(kc - ${i + 1}.) < .4) { ${SURF[k]} }`).join('\n') + `\nif (vM.z > .5 && min(c.r, min(c.g, c.b)) > (c.b > c.r * 1.12 ? .2 : .3)) { bool pj = c.b > c.r * 1.12; float rb = abs(fract(q.x * 58.) * 2. - 1.), ey = abs(dot(normalize(vNormal), normalize(vViewPosition))); c *= pj ? mix(mix(.03, .5, smoothstep(.5, .2, ey)), 1., uNight) : mix(1., .3 + .55 * rb * rb, nr * (1. - uNight)); ro = pj ? .05 : .1; if (kw.y < 1.5) { c *= mix(.42, 1., uNight); lampK = mix(pj ? .04 : .35, 1., uNight); } }`; m.name = 'uber'; // a pale lamp by day is ribbed glass over a dark bowl
  m.onBeforeCompile = s => { dress(s, code, { emissive: 'totalEmissiveRadiance += vColor.rgb * (vM.z * lampK * mix(.16, 3.1, uNight) + step(.9, vM.w) * 1.5);' }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; varying vec4 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vM; float lampK = 1.;').replace('#include <roughnessmap_fragment>\n', 'float roughnessFactor = vM.x;\n').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.y;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ float kd = vM.w * 25.5; if (abs(kd - 4.) < .4 || abs(kd - 11.) < .4) { float kv = mix(.35, 1., smoothstep(.01, .1, dot(diffuseColor.rgb, vec3(.333)))); material.specularColor *= kv; material.specularColorBlended *= kv; } }'); }; m.customProgramCacheKey = () => 'uber6'; return m;
}
/** The soft shadow under a vehicle or anything heavy, for the `clear` slot: half width a, half length b, soft edge e, strength k. It lies on the road, or at height y. */
export function contact(a, b, e = .35, k = .8, y = .018, z = 0) { // the strength travels in the length of the normal, so do not move or turn the result
  const o = [[-1, e, 0], [-1, e * .55, .16], [-1, e * .22, .46], [-1, -.04, .82], [-.8, 0, 1], [.8, 0, 1], [1, .04, .82], [1, -e * .22, .46], [1, -e * .55, .16], [1, -e, 0]], X = o.map(([s, d]) => s * a - d), Z = o.map(([s, d]) => s * b - d), f = o.map(q => q[2]), P = [], N = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) for (const [u, v] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) { P.push(X[u], y, Z[v] + z); N.push(0, Math.max(.004, f[u] * f[v] * k), 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); return g;
}

// ---------- decals: a canvas drawn once, for lettering, dials and signs
export const FONT = "Cabin, 'Gill Sans', 'Gill Sans MT', sans-serif"; const texCache = new Map();
/** decal(geometry with uv, w, h, draw(ctx, w, h), {glow, clear, key, rough, shiny}). shiny = under glass, reflects the street. Same key = shared texture. */
export function decal(geo, w, h, draw, o = {}) {
  const key = o.key; let m = key && texCache.get(key); if (!m) { const t = lettering(() => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? .5, transparent: !!o.clear, alphaTest: o.clear ? .35 : 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); if (o.glow) { m.emissiveMap = t; m.emissive.set(0xffffff); const glow = { value: +(+o.glow === 1 ? 1.4 : +o.glow).toFixed(2) }; m.onBeforeCompile = s => { s.uniforms.uNight = U.uNight; s.uniforms.dGlow = glow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform float dGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix(.12, dGlow, uNight);'); }; m.customProgramCacheKey = () => 'dg'; } if (o.shiny) reflective(m); m.userData.noShadow = true; if (key) texCache.set(key, m); }
  return { geo, mat: m };
}

// ---------- shared materials with light of their own after dark
const LIT = {};
/** src with warm floodlight: glsl sets f, its strength at the place kP with the normal kN. */
export function flood(src, key, glsl) {
  if (LIT[key]) return LIT[key]; const m = src.clone(); m.name = key; m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => { src.onBeforeCompile(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif (uNight > .02) { float f = 0.; ${glsl} totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .82, .58) * f * uNight; }`); };
  return LIT[key] = m;
}
/** Office glass, near and far alike: the shared `curtain` cladding by day, but at night it has rooms: warm and cool lamps, brighter at the
 *  ceiling, some floors gone home. lob = height of the lit lobby, share = how much of the building is still at work. */
export function officeGlass(lob, share) {
  const key = 'office' + lob + '/' + share; if (LIT[key]) return LIT[key]; const base = materials().curtain, m = LIT[key] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: base.roughness, metalness: base.metalness });
  m.onBeforeCompile = s => { base.onBeforeCompile(s); s.fragmentShader = s.fragmentShader.replace('float fl = fract(kP.y / 3.9)', `float fl = kP.y < ${lob.toFixed(2)} ? .5 : fract(kP.y / 3.9)`).replace('.85 + kh(', '.93 + kh(').replace('* .3 * vv', '* .14 * vv')
    .replace(/if \(uNight > \.05\) \{[^]*?uNight; \}/, `if (uNight > .05) { vec3 q = vec3(kP.x * .33, kP.y / 3.9, kP.z * .33), c = floor(q), g = floor(vec3(kP.x * .085, c.y, kP.z * .085)); float h = kh(c), v = fract(q.y), a = h * .3 + kh(vec3(c.y, 4., 1.)) * .32 + kh(g + 7.) * .38; vec3 lamp = mix(vec3(1., .74, .42), vec3(.82, .92, 1.), step(.7, kh(g + 3.)));
      if (kP.y < ${lob.toFixed(2)}) totalEmissiveRadiance += vec3(1., .74, .46) * (.1 + .24 * smoothstep(0., 1., kP.y / ${Math.max(lob, .01).toFixed(2)})) * uNight; else totalEmissiveRadiance += lamp * step(${(1 - share).toFixed(2)}, a) * (1. - smoothstep(.84, .9, v)) * (.2 + .8 * smoothstep(.1, .8, v)) * (.2 + h * .3) * uNight; }`); };
  m.customProgramCacheKey = () => key; m.name = 'office'; return m;
}
/** A slot with a little warmth, so that a treasure can be seen in the tray; rim adds a cool edge light for black things. */
export const lit = (slot, warm, rim = 0) => LIT[slot + warm + '/' + rim] ??= (() => { const a = materials()[slot], m = a.clone(); m.name = slot + '-lit'; m.customProgramCacheKey = () => a.customProgramCacheKey() + 'lit' + warm + '/' + rim; m.onBeforeCompile = s => { a.onBeforeCompile(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += uNight * (diffuseColor.rgb * vec3(1., .82, .6) * ${warm.toFixed(3)} + vec3(.55, .7, 1.) * ${rim.toFixed(3)} * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.5));`); }; return m; })();

// ---------- scans: real-world models shipped as packed files, loaded when first needed
export const scans = new Map();
/** Loads public/data/m/<id>.json made by tools/scan.mjs. Resolves to [{geo, mat, tag}] ready for a model's `extra` list.
 *  o.color(x, y, z, color) repaints each vertex (color holds the scanned one); o.rough, o.metal set the finish. */
export const LAZY = { on: false }; // while true, scans refuse to load, so the first screen stays small
export async function scan(id, o = {}) { if (LAZY.on && !/_far$/.test(id)) throw new Error('later'); const L = await load(id); if (!o.color && o.rough === undefined && o.metal === undefined) return L; return L.map(p => { const q = { ...p, mat: p.mat.clone() }; if (o.rough !== undefined) q.mat.roughness = o.rough; if (o.metal !== undefined) q.mat.metalness = o.metal; if (o.color) { q.geo = p.geo.clone(); const n = p.geo.attributes.position.count, c = new Float32Array(n * 3), k = new THREE.Color(), s = p.geo.attributes.color; for (let i = 0; i < n; i++) { s ? k.fromBufferAttribute(s, i) : k.set(0xffffff); const P = p.geo.attributes.position; o.color(P.getX(i), P.getY(i), P.getZ(i), k, p.tag); k.toArray(c, i * 3); } q.geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.mat.vertexColors = true; } return q; }); }
function load(id) {
  if (!scans.has(id)) scans.set(id, (async () => {
    const f = await json(`./data/m/${id}.json`), out = [];
    for (const p of f.parts) {
      const g = new THREE.BufferGeometry(), q = new Uint16Array(b64(p.pos).buffer), n = q.length / 3, P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = p.min[i % 3] + q[i] / 65535 * (p.max[i % 3] - p.min[i % 3]); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b64(p.nrm).buffer), 3, true)); if (p.uv) { const u = new Uint16Array(b64(p.uv).buffer), W = new Float32Array(u.length); for (let i = 0; i < u.length; i++) W[i] = p.uvMin[i % 2] + u[i] / 65535 * (p.uvMax[i % 2] - p.uvMin[i % 2]); g.setAttribute('uv', new THREE.BufferAttribute(W, 2)); } if (p.col) g.setAttribute('color', new THREE.BufferAttribute(b64(p.col), 3, true));
      const ib = b64(p.ix).buffer; g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(ib) : new Uint16Array(ib), 1)); const m = new THREE.MeshStandardMaterial({ roughness: p.rough ?? .85, metalness: p.metal ?? 0, color: p.color ?? 0xffffff, vertexColors: !!p.col, side: p.double ? THREE.DoubleSide : THREE.FrontSide, alphaTest: p.cut ? .4 : 0 });
      if (p.nmap) { const im = new Image(); im.src = 'data:image/webp;base64,' + p.nmap; await im.decode(); const t = new THREE.Texture(im); t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; m.normalMap = t; m.normalMapType = THREE.ObjectSpaceNormalMap; }
      if (p.tex) { const im = new Image(); im.src = 'data:image/webp;base64,' + p.tex; await im.decode(); const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; m.map = t; } m.name = 'scan:' + id; out.push({ geo: g, mat: m, tag: p.tag });
    } return out;
  })()); return scans.get(id);
}

// ---------- runtime
const geoOf = v => { const a = [v].flat(3).filter(Boolean); return a.length === 1 ? a[0] : merge(a.map(g => g.index ? g.toNonIndexed() : g)); };
/** Keeps the far version of a vehicle light: corners closer together than a few centimetres become one, and triangles that vanish are dropped. Only runs when a far version is over the limit. */
function thin(r, limit = 1480) { const sets = [r, ...Object.values(r.joints || {})].map(o => o.parts ||= {}), T = g => (g.index ? g.index.count : g.attributes.position.count) / 3, all = () => sets.reduce((s, P) => s + Object.values(P).flat(9).filter(Boolean).reduce((s, g) => s + T(g), 0), 0);
  for (let cell = .03; all() > limit && cell < .13; cell *= 1.3) for (const P of sets) for (const n in P) P[n] = [P[n]].flat(9).filter(Boolean).map(g => { if (T(g) < 13) return g; const q = g.index ? g.toNonIndexed() : g, A = q.attributes, p = A.position, at = new Map(), rep = [], keep = []; for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)}`; if (!at.has(k)) at.set(k, i); rep.push(at.get(k)); } for (let i = 0; i < p.count; i += 3) { const [a, b, c] = [rep[i], rep[i + 1], rep[i + 2]]; if (a !== b && b !== c && c !== a) keep.push(i, i + 1, i + 2); }
    const o = new THREE.BufferGeometry(); for (const m in A) { const t = A[m], z = t.itemSize, v = new t.array.constructor(keep.length * z), from = m === 'position'; keep.forEach((i, j) => { const e = from ? rep[i] : i; for (let c = 0; c < z; c++) v[j * z + c] = t.array[e * z + c]; }); o.setAttribute(m, new THREE.BufferAttribute(v, z, t.normalized)); } return o; }); }
/** Every vehicle darkens the road beneath it: a soft patch near by, a plain dark card far away. A model may give its own `contact: [a, b, edge, strength]`, or false. */
function ground(r, detail) { if (r.contact === false) return; const b = new THREE.Box3(), P = r.parts ||= {}, add = (s, g) => { P[s] = [P[s], g].flat(3).filter(Boolean); }; for (const v of [...Object.values(P), (r.extra || [])]) for (const g of [v].flat(3)) { const q = g?.geo || g; if (q?.attributes) { q.computeBoundingBox(); b.union(q.boundingBox); } } if (b.isEmpty()) return; const w = b.max.x - b.min.x, L = b.max.z - b.min.z, thin = w < 1.05, [a, l, e, k] = r.contact || (thin ? [.05, L * .36, .3, .5] : [w * .45, L * .48, .5, .95]), z = (b.min.z + b.max.z) / 2; if (!detail) add('clear', contact(a, l, e, k, .05, z)); else if (!thin) add('matte', box(a * 1.8, .012, l * 1.95, 0x08080a, 0, .014, z)); }
/** Turns what build() returned into a tidy list: [{joint, geo, mat, slot}] plus joints. */
export async function compile(mod, detail = 0, pause) { // pause: called between steps, so a big model does not hold up a frame
  const k = await import('./kit.js'), r = await mod.build(k, detail); materials(); if (pause) await pause(); const out = [], joints = { root: { at: [0, 0, 0] } };
  const take = (o, joint) => { for (const [slot, g] of Object.entries(o.parts || {})) { if (!g || (Array.isArray(g) && !g.flat(3).filter(Boolean).length)) continue; if (!M[slot]) throw new Error(`${mod.meta?.id}: no material slot "${slot}"`); out.push({ joint, slot, geo: geoOf(g), mat: M[slot] }); } for (const e of [o.extra || []].flat(3)) if (e) out.push({ joint, slot: 'extra', geo: e.geo, mat: e.mat, tint: e.tint }); };
  if (detail && mod.meta?.kind === 'vehicle' && r.thin !== false) thin(r); if (mod.meta?.kind === 'vehicle' || r.contact) ground(r, detail); take(r, 'root'); for (const [n, j] of Object.entries(r.joints || {})) { joints[n] = { at: j.at || [0, 0, 0], rot: j.rot, parent: j.parent || 'root' }; take(j, n); }
  if (pause) await pause();
  for (const o of [r, ...Object.values(r.joints || {})]) if (o.parts && Object.isExtensible(o.parts)) for (const s in o.parts) { if (Array.isArray(o.parts[s])) o.parts[s].length = 0; /* the lists too: they are the model's own variables */ delete o.parts[s]; } // the model's own code may live on in animate(): do not let it hold every shape a second time
  return { id: mod.meta?.id, meta: mod.meta, list: out, joints, animate: r.animate, state: r.state };
}
function skeleton(c) { const root = new THREE.Object3D(), J = { root }; for (const [n, j] of Object.entries(c.joints)) if (n !== 'root') { const o = J[n] = new THREE.Object3D(); o.position.set(...j.at); if (j.rot) o.rotation.set(...j.rot); } for (const [n, j] of Object.entries(c.joints)) if (n !== 'root') (J[j.parent] || root).add(J[n]); return { root, J }; }
/** One copy, as an ordinary group: landmarks and anything unique. */
export function single(c) {
  const { root, J } = skeleton(c); root.meshes = []; for (const p of c.list) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = !p.mat.userData.noShadow; m.receiveShadow = true; J[p.joint].add(m); root.meshes.push(m); } root.J = J; root.tick = (t, s = {}) => c.animate?.(J, t, s); return root;
}
// The sun's pass draws everything with one material of three.js, which looks its shader up again whenever a mesh with
// colours per copy follows one without. Colours do not matter to a shadow, so each kind keeps a material of its own.
const DEPTH = new THREE.MeshDepthMaterial(), DEPTH_TINTED = new THREE.MeshDepthMaterial();
/** Many copies. set(list) each time the neighbourhood changes; list items: {x,y,z,yaw,scale,color,state}. yaw is a compass bearing for models whose front faces -z. */
export class Crowd {
  constructor(scene, c, max = 64) {
    this.c = c; this.max = 0; this.items = []; this.col = new THREE.Color();
    const { root, J } = skeleton(c); this.root = root; this.J = J;
    this.meshes = c.list.map(p => {
      const m = new THREE.InstancedMesh(p.geo, p.mat, 0);
      m.matrixAutoUpdate = false;
      // Custom vertex shaders can extend past the geometry, e.g. flags and glints.
      m.frustumCulled = p.slot !== 'extra';
      m.castShadow = !p.mat.userData.noShadow && !/brake|siren|blue/.test(p.joint);
      m.receiveShadow = true;
      m.count = 0; m.visible = false; m.joint = J[p.joint];
      m.coat = p.slot === 'car' || !!p.tint; m.tinted = p.slot === 'tint' || m.coat;
      if (!p.mat.alphaTest) m.customDepthMaterial = m.tinted ? DEPTH_TINTED : DEPTH; // cut-out shapes need their picture
      scene.add(m);
      return m;
    });
    this.tinted = this.meshes.filter(m => m.tinted);
    this.grow(max);
  }
  // Parts on the same joint move together. Film shots can raise the limit
  // before the first pose, so rebuild the shared buffers as a group.
  grow(max) {
    if (max <= this.max) return;
    const parts = new Map();
    for (const m of this.meshes) {
      if (this.max) m.dispose();
      const first = parts.get(m.joint);
      if (first) m.instanceMatrix = first.instanceMatrix;
      else {
        m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(max * 16), 16);
        parts.set(m.joint, m);
      }
      m.instanceColor = null;
    }
    this.transforms = [...parts.values()];
    this.max = max;
  }
  set(items) { this.items = items; this.pose(0, true); }
  pose(t, force) {
    if (!force && !this.c.animate) return;
    const n = Math.min(this.items.length, this.max);
    for (let i = 0; i < n; i++) {
      const o = this.items[i];
      this.root.position.set(o.x, o.y ?? 0, o.z);
      this.root.rotation.set(o.pitch ?? 0, -(o.yaw ?? 0), o.roll ?? 0);
      this.root.scale.setScalar(o.scale ?? 1);
      this.c.animate?.(this.J, t + (o.phase ?? 0), o.state ?? {});
      this.root.updateMatrixWorld(true);
      for (const m of this.transforms) m.setMatrixAt(i, m.joint.matrixWorld);
      for (const m of this.tinted) m.setColorAt(i, m.coat ? coat(o, this.col) : this.col.set(o.color ?? 0xffffff));
    }
    this.update(n);
  }
  // Three caches the bounds across changes to the instance matrices. Refresh
  // them for both the rider's camera and the sun, even if the last draw was culled.
  update(n) {
    if (n) for (const m of this.transforms) upload(m.instanceMatrix, n);
    for (const m of this.meshes) {
      m.count = n;
      m.visible = n > 0;
      if (!n) continue;
      if (m.frustumCulled) m.computeBoundingSphere();
      if (m.instanceColor) upload(m.instanceColor, n);
    }
  }
}
function upload(attribute, n) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, n * attribute.itemSize);
  attribute.needsUpdate = true;
}
export const triangles = c => c.list.reduce((t, p) => t + (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3, 0);
