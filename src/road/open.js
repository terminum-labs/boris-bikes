// Open ground between the houses, as open-plan.js laid it out: turns its lawns into real grass, builds the raised beds, and hands trees, seats and lamps to the systems that draw them.
import { whole } from '../step.js';
import { fromBase64 as raw } from '../net.js'; import { loadRows } from '../data.js';
import * as THREE from 'three';
import { shed } from '../lean.js';
import { KERB } from '../ground.js';
import { groundMat } from '../ground.js';

export const loadOpen = (id = '') => /[?&](bake|noopen)/.test(location.search) ? null : loadRows(`./data/${id ? id + '/' : ''}open.json`).then(unpack).catch(e => { if (id) throw e; return null; });
// what a list holds: numbers of so many bytes, each stored as (value - low) * steps
const TURN = 40.58, FORM = { trees: [[2, -4100, 7.8], [2, -2100, 10], 'kinds', [1, 0, 100], [1, 0, 1]], plants: ['kinds', [2, -4100, 7.8], [2, -2100, 10], [1, 0, 100], [1, 0, TURN], [1, 0, 100], [1, 0, 200]], beds: [[2, -4100, 7.8], [2, -2100, 10], [1, -1, 100], [1, 0, 10], [1, 0, 10], [1, 0, 100], [1, 0, 1]], thing: [[2, -4100, 7.8], [2, -2100, 10], [1, 0, TURN]] };
const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
const squeeze = (L, form) => { const kinds = [], out = []; for (const q of L) form.forEach((f, i) => { let v = q[i]; if (f === 'kinds') { v = kinds.indexOf(q[i]); if (v < 0) v = kinds.push(q[i]) - 1; out.push(v); return; } if (f[2] === TURN) v = (v % 6.283185 + 6.283185) % 6.283185; v = Math.max(0, Math.min(f[0] > 1 ? 65535 : 255, Math.round((v - f[1]) * f[2]))); if (f[0] > 1) out.push(v & 255, v >> 8); else out.push(v); }); return { kinds, d: b64(new Uint8Array(out)) }; };
const loosen = ({ kinds, d }, form) => { const a = raw(d), out = []; for (let o = 0; o < a.length;) out.push(form.map(f => { if (f === 'kinds') return kinds[a[o++]]; const v = f[0] > 1 ? a[o] | a[o + 1] << 8 : a[o]; o += f[0]; return v / f[2] + f[1]; })); return out; };
const loops = L => { const o = []; for (const rings of L) { o.push(rings.length); for (const r of rings) { const x = Math.round(r[0] * 100), z = Math.round(r[1] * 100); o.push(r.length / 2, x >> 15, x & 32767, z >> 15, z & 32767); let px = x, pz = z; for (let i = 2; i < r.length; i += 2) { const a = Math.round(r[i] * 100), b = Math.round(r[i + 1] * 100); o.push(a - px, b - pz); px = a; pz = b; } } } return b64(new Uint8Array(new Int16Array(o).buffer)); }, unloop = s => { const a = new Int16Array(raw(s).buffer), L = []; for (let i = 0; i < a.length;) { const R = []; for (let n = a[i++]; n > 0; n--) { const m = a[i++]; let x = a[i++] * 32768 + a[i++], z = a[i++] * 32768 + a[i++]; const r = [x / 100, z / 100]; for (let k = 1; k < m; k++) { x += a[i++]; z += a[i++]; r.push(x / 100, z / 100); } R.push(r); } L.push(R); } return L; };
/** at: the corner that places are counted from; a piece of the map further out has its own. */
const moved = (L, k, [x, z]) => x || z ? L.map(q => { const o = [...q]; o[k] += x; o[k + 1] += z; return o; }) : L, AT = { trees: 0, plants: 1, beds: 0 };
export const pack = (o, at = [0, 0]) => ({ at, fields: o.fields, lawns: loops(o.lawns), gravel: loops(o.gravel), ...Object.fromEntries(['trees', 'plants', 'beds'].map(k => [k, squeeze(moved(o[k], AT[k], at.map(v => -v)), FORM[k])])), things: Object.fromEntries(Object.entries(o.things).map(([k, L]) => [k, squeeze(moved(L, 0, at.map(v => -v)), FORM.thing).d])) });
export const unpack = o => ({ fields: o.fields, lawns: unloop(o.lawns), gravel: unloop(o.gravel), ...Object.fromEntries(['trees', 'plants', 'beds'].map(k => [k, moved(loosen(o[k], FORM[k]), AT[k], o.at || [0, 0])])), things: Object.fromEntries(Object.entries(o.things).map(([k, d]) => [k, moved(loosen({ d }, FORM.thing), 0, o.at || [0, 0])])) });

/** Adds lawns and gravel to the packed ground, tile by tile, so that everything that asks what lies underfoot gets the right answer. */
export const openLand = (...a) => whole(landSteps(...a));
export function* landSteps(gp, open) {
  let n = 0; if (!open) return gp; const T = gp.head.tile, by = new Map(), clip = (p, a, v, up) => { const out = []; for (let i = 0; i < p.length; i++) { const A = p[i], B = p[(i + 1) % p.length], da = (A[a] - v) * up, db = (B[a] - v) * up; if (da >= 0) out.push(A); if ((da < 0) !== (db < 0)) { const t = da / (da - db); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } } return out; };
  for (const [layer, list] of [[2, open.lawns], [3, open.gravel]]) for (const rings of list) { if (++n % 200 === 0) yield;
    const P = rings.map(r => Array.from({ length: r.length / 2 }, (_, i) => new THREE.Vector2(r[i * 2], r[i * 2 + 1]))), all = P.flat(); for (const f of THREE.ShapeUtils.triangulateShape(P[0], P.slice(1))) { const t = f.map(i => [all[i].x, all[i].y]), xs = t.map(q => q[0]), zs = t.map(q => q[1]);
      for (let i = Math.floor(Math.min(...xs) / T); i <= Math.floor(Math.max(...xs) / T); i++) for (let j = Math.floor(Math.min(...zs) / T); j <= Math.floor(Math.max(...zs) / T); j++) { let q = t; for (const [a, v, up] of [[0, i * T, 1], [0, (i + 1) * T, -1], [1, j * T, 1], [1, (j + 1) * T, -1]]) if (q.length) q = clip(q, a, v, up); if (q.length < 3) continue; const k = i + ',' + j; if (!by.has(k)) by.set(k, { 2: [], 3: [] }); by.get(k)[layer].push(q.map(([x, z]) => [x - i * T, z - j * T])); } } }
  const V = gp.get('v'), I = gp.get('i'), v = [], ix = [], tiles = gp.head.tiles.map(t => { const q = by.get(t[0] + ',' + t[1]); if (!q) return t; const o = [...t]; for (const k of [2, 3]) { if (!q[k].length) continue; const [vo, vn, io, n] = t.slice(2 + k * 4, 6 + k * 4), nv = V.length + v.length, ni = I.length + ix.length; for (let i = 0; i < vn * 2; i++) v.push(V[vo * 2 + i]); for (let i = 0; i < n; i++) ix.push(I[io + i]); let c = vn; for (const p of q[k]) { let a = 0; for (let i = 0; i < p.length; i++) { const r = p[(i + 1) % p.length]; a += p[i][0] * r[1] - r[0] * p[i][1]; } if (a > 0) p.reverse(); for (const [x, z] of p) v.push(Math.round(x * 100) + 2000, Math.round(z * 100) + 2000); for (let i = 1; i < p.length - 1; i++) ix.push(c, c + i, c + i + 1); c += p.length; } o.splice(2 + k * 4, 4, nv / 2, c, ni, ix.length + I.length - ni); } return o; });
  const V2 = new Uint16Array(V.length + v.length), I2 = new Uint32Array(I.length + ix.length); V2.set(V); V2.set(v, V.length); I2.set(I); I2.set(ix, I.length); return withLand(gp, tiles, V2, I2);
}
// made out here, so that the map handed on does not keep every clipped lawn of openLand alive with it
const withLand = (gp, tiles, V, I) => ({ ...gp, head: { ...gp.head, tiles }, get: k => k === 'v' ? V : k === 'i' ? I : gp.get(k) });

/** Before props.build: trees and plants join the greenery, everything else joins the lists it belongs to. */
export function openThings(props, open) {
  if (!open) return; props.open = open; const S = props.s, T = props.K.tree; open.trees.forEach(([x, z, k, s, pit], i) => T.push({ x, y: KERB, z, raw: 0, yaw: 0, name: '', v: 0, id: 900000 + i, state: {}, grow: [k, s, pit, (i * .618) % 1] })); props.greenExtra = open.plants; open.trees = open.plants = null; // planted from here on
  for (const [x, z, a, w, d] of open.beds) { const c = Math.cos(a), s = Math.sin(a), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + c * p * w / 2 - s * q * d / 2, z + s * p * w / 2 + c * q * d / 2]); for (let i = 0; i < 4; i++) S.wall(...P[i], ...P[(i + 1) % 4]); }
}
/** After the layout is unpacked and before the crowds are made. What somebody else put in the same spot since the plan was made wins. */
export function openLists(props, L) {
  const open = props.open;
  if (!open) return;
  const key = (x, z) => (Math.floor(x / 2) + 65536) * 262144 + Math.floor(z / 2) + 65536;
  const cells = new Map(), groups = Object.entries(open.things);
  for (const [k, list] of groups) {
    if (!(k in L)) L.things[k] ??= [];
    for (const [x, z] of list) cells.set(key(x, z), { rank: -1, item: null });
  }
  // Only index squares the plan visits. As in a full scan, the last item
  // in layout order wins, and a group never competes with its own additions.
  const lists = [...Object.values(L), ...Object.values(L.things)].filter(Array.isArray);
  function index(list, start, rank) {
    for (let i = start; i < list.length; i++) {
      const o = list[i];
      if (!o || !Number.isFinite(o.x) || o.up) continue;
      const cell = cells.get(key(o.x, o.z));
      if (cell && rank >= cell.rank) { cell.rank = rank; cell.item = o; }
    }
  }
  lists.forEach((list, rank) => index(list, 0, rank));
  for (const [k, list] of groups) {
    const to = k in L ? L[k] : L.things[k], start = to.length;
    for (const [x, z, yaw] of list) {
      const o = cells.get(key(x, z)).item;
      if (o && Math.hypot(o.x - x, o.z - z) < .9) continue;
      const q = { x, y: KERB, z, yaw, id: to.length, state: {} };
      to.push(q);
      if (k === 'street_lamp') props.K.lamp.push({ ...q, raw: yaw, name: '', v: 0, id: 900000 + to.length });
    }
    index(to, start, lists.indexOf(to));
  }
  open.things = null; // all of it is in L now
}

/** The masonry: kerb stones round the lawns, and beds of granite with soil or grass in them. */
export const openStone = (...a) => whole(stoneSteps(...a));
export function* stoneSteps(ground, open, stone, T) {
  if (!open) return () => {}; const Q = 128, by = new Map(), corners = (x, z, a, w, d) => { const c = Math.cos(a), s = Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + c * p * w / 2 - s * q * d / 2, z + s * p * w / 2 + c * q * d / 2]); };
  const soil = groundMat(T.gravel, 1.3, { noise: T.noise, key: 'soil', color: 0x4a3526, rough: 1, puddle: '0.' }), grass = groundMat(T.grass, 2, { noise: T.noise, key: 'grass', rough: 1, puddle: '0.', vary: '.6 + .9 * n1.r' });
  // a strip along a closed ring: profile points [towards the inside, height, normal in, normal up, place across the stone]
  const strip = (B, pts, prof) => { const n = pts.length; let s = Math.abs(pts[0][0] * 7 + pts[0][1] * 3) % 400 | 0; const b = B.P.length / 3; for (let k = 0; k <= n; k++) { const p = pts[k % n], a = pts[(k + n - 1) % n], c = pts[(k + 1) % n]; let x1 = p[0] - a[0], z1 = p[1] - a[1], x2 = c[0] - p[0], z2 = c[1] - p[1]; const l1 = Math.hypot(x1, z1) || 1, l2 = Math.hypot(x2, z2) || 1; x1 /= l1; z1 /= l1; x2 /= l2; z2 /= l2; let nx = -(z1 + z2), nz = x1 + x2; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const m = 1 / Math.max(.6, nx * -z1 + nz * x1); if (k) s += l1; for (const [o, y, ni, nu, kp] of prof) { B.P.push(p[0] + nx * o * m, y, p[1] + nz * o * m); B.N.push(nx * ni * 127, nu * 127, nz * ni * 127, 0); B.K.push(s, kp); } if (k) for (let j = 0; j < prof.length - 1; j++) { const r = b + (k - 1) * prof.length + j, t = r + prof.length; B.I.push(r, r + 1, t, r + 1, t + 1, t); } } };
  const edging = (B, r) => strip(B, Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]), [[-.06, KERB - .02, -1, 0, .36], [-.055, KERB + .035, -.7, .7, .30], [.05, KERB + .035, .5, .85, .1], [.055, KERB, 1, 0, .09]]);
  // sharp corners: each side is its own strip
  const sides = (B, [x, z, a, w, d, h]) => { const P = corners(x, z, a, w, d), top = KERB + h; for (let i = 0; i < 4; i++) { const A = P[i], C = P[(i + 1) % 4], L = Math.hypot(C[0] - A[0], C[1] - A[1]), tx = (C[0] - A[0]) / L, tz = (C[1] - A[1]) / L, nx = -tz, nz = tx, b = B.P.length / 3, s0 = (Math.abs(x * 3 + z * 7 + i * 31) | 0) % 300; for (const e of [0, 1]) for (const [o, y, ni, nu, kp] of [[0, KERB - .02, -1, 0, .46], [0, top - .018, -1, 0, .315], [.018, top, -.3, .95, .29], [.36, top, 0, 1, .03], [.36, top - .12, 1, 0, .01]]) { const u = e ? L - o : o; B.P.push(A[0] + tx * u + nx * o, y, A[1] + tz * u + nz * o); B.N.push(nx * ni * 127, nu * 127, nz * ni * 127, 0); B.K.push(s0 + u, kp); } for (let j = 0; j < 4; j++) { const r = b + j, t = r + 5; B.I.push(r, r + 1, t, r + 1, t + 1, t); } } };
  const bed = (B, [x, z, a, w, d, h]) => { const r = corners(x, z, a, w - .6, d - .6); for (const i of [0, 2, 1, 0, 3, 2]) { B.P.push(r[i][0], KERB + h - .07, r[i][1]); B.N.push(0, 127, 0, 0); B.K.push(0, 0); } };
  /** What there is to build: how, of what, from how far it is seen. A lawn's edging is too low to throw a shadow worth drawing. */
  const EDGE = { make: edging, m: stone, far: 90 }, SIDES = { make: sides, m: stone, far: 150, cast: true }, SOIL = { make: bed, m: soil, far: 110, uv: true }, GRASS = { make: bed, m: grass, far: 150, uv: true };
  // A square is as wide as all the stone in it, edging and beds together; soil and grass are measured by themselves.
  const wide = new Map(), file = (kind, item, x, z, pts) => { let c = by.get(kind); if (!c) by.set(kind, c = new Map()); const k = Math.floor(x / Q) + ',' + Math.floor(z / Q), id = kind.m.uuid + k; if (!wide.has(id)) wide.set(id, []); wide.get(id).push(...pts); let q = c.get(k); if (!q) c.set(k, q = { kind, L: [], id, o: null }); q.L.push(item); };
  let n = 0; for (const rings of open.lawns) for (const r of rings) { if (++n % 1000 === 0) yield; file(EDGE, r, r[0], r[1], Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]])); }
  for (const q of open.beds) { const [x, z, a, w, d, , kind] = q; file(SIDES, q, x, z, corners(x, z, a, w, d)); file(kind === 2 ? GRASS : SOIL, q, x, z, corners(x, z, a, w - .6, d - .6)); }
  for (const [id, L] of wide) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, r = 0; for (const [x, z] of L) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const x = (x0 + x1) / 2, z = (z0 + z1) / 2; for (const p of L) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z)); wide.set(id, { x, z, r }); }
  const all = [...by.values()].flatMap(c => [...c.values()]); for (const q of all) Object.assign(q, wide.get(q.id));
  const build = q => { const B = { P: [], N: [], K: [], I: [] }, g = new THREE.BufferGeometry(), { make, m, uv, cast } = q.kind; for (const o of q.L) make(B, o); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(B.N), 4, true)); g.setAttribute(uv ? 'uv' : 'aK', new THREE.Float32BufferAttribute(B.K, 2)); if (B.I.length) g.setIndex(B.I); shed(g); const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = !!cast; o.matrixAutoUpdate = false; ground.group.add(o); return o; };
  // One bed of each material stays, hidden, so that it is compiled while loading.
  const keep = new Set([SOIL, GRASS].map(k => all.find(q => q.kind === k)).filter(Boolean)); for (const q of keep) q.o = build(q);
  // Called every frame, does something every few metres: a square is built when the rider comes near enough to see it, and let go behind him. Only the nearest beds throw shadows.
  let ax = 1e9, ay = 0, az = 0, al = 2; return (x, y, z, level = 2) => { if (level === al && Math.abs(x - ax) + Math.abs(z - az) + Math.abs(y - ay) < 5) return; ax = x; ay = y; az = z; al = level; const k = y > 30 ? 3 : level > 1 ? 1 : .6; for (const q of all) { const d = Math.hypot(q.x - x, q.z - z) - q.r, on = d < q.kind.far * k; if (on) q.o ??= build(q); if (!q.o) continue; q.o.visible = on; q.o.castShadow = !!q.kind.cast && d < 45 * k; if (d > q.kind.far * k + 60 && !keep.has(q)) { q.o.removeFromParent(); q.o.geometry.dispose(); q.o = null; } } };
}
