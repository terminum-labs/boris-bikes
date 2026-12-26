// Kerbstones with a rounded front edge, and the places where the kerb drops for a crossing: the paving is cut there and a ramp put in.
import * as THREE from 'three';
import { hash } from '../data.js';
export const DROP = { half: 1.3, flare: .75, from: .15, to: 1.15, low: .016 }; // metres: half the level part, the sloping sides, where the ramp starts and ends behind the kerb, height at the road

/** Finds the kerb on both sides of every crossing: {x, z} on the kerb line, (tx, tz) along it, (nx, nz) towards the paving, and whether there is room for a ramp. */
export function findKerbs(gp) {
  const X = gp.get('cross'), K = gp.lines('kerb'), T = gp.head.tile, tiles = new Map(gp.head.tiles.map(t => [t[0] + ',' + t[1], t])), out = [];
  for (let i = 0; i < X.length; i += 5) {
    const [x, z, a, w, kind] = X.subarray(i, i + 5), c = Math.cos(a), s = Math.sin(a), r = w / 2 + 7, near = []; const G = [];
    for (let p = Math.floor((x - r) / T); p <= Math.floor((x + r) / T); p++) for (let q = Math.floor((z - r) / T); q <= Math.floor((z + r) / T); q++) { const t = tiles.get(p + ',' + q); if (!t) continue; for (let l = t[18]; l < t[18] + t[19]; l++) { const g = K.of(l); for (let k = 2; k < g.length; k += 2) if (Math.max(g[k - 2], g[k]) > x - r && Math.min(g[k - 2], g[k]) < x + r && Math.max(g[k - 1], g[k + 1]) > z - r && Math.min(g[k - 1], g[k + 1]) < z + r) near.push([g[k - 2], g[k - 1], g[k], g[k + 1]]); } }
    const hits = (ox, oz, dx, dz) => { const L = []; for (const g of near) { const ex = g[2] - g[0], ez = g[3] - g[1], D = dx * ez - dz * ex; if (Math.abs(D) < 1e-6) continue; const t = ((g[0] - ox) * ez - (g[1] - oz) * ex) / D, u = ((g[0] - ox) * dz - (g[1] - oz) * dx) / D; if (t > .6 && u >= 0 && u <= 1) L.push([t, g]); } return L.sort((p, q) => p[0] - q[0]); };
    for (const sd of [-1, 1]) { const dx = -s * sd, dz = c * sd, H = hits(x, z, dx, dz)[0]; if (!H || H[0] > w / 2 + 4) { G.push(null); continue; } const g = H[1], L = Math.hypot(g[2] - g[0], g[3] - g[1]) || 1, tx = (g[2] - g[0]) / L, tz = (g[3] - g[1]) / L, nx = -tz, nz = tx; if (nx * dx + nz * dz < .9) { G.push(null); continue; } // paving is always on the left-hand normal of a kerb line
      const kx = x + dx * H[0], kz = z + dz * H[0], b = DROP.half + DROP.flare; let ok = true; for (const e of [-b, b]) { const q = hits(kx + tx * e - nx * 1, kz + tz * e - nz * 1, nx, nz)[0]; if (!q || Math.abs(q[0] - 1) > .07) ok = false; } const back = hits(kx + nx * .1, kz + nz * .1, nx, nz)[0]; const thin = back ? back[0] : 9; G.push({ x: kx, z: kz, tx, tz, nx, nz, t: H[0], room: thin, ramp: ok && thin > 2.2 }); }
    out.push({ x, z, a, w, kind, c, s, side: G });
  } return out;
}
const lift = (r, u) => { const k = Math.min(1, Math.max(0, (Math.abs(u) - DROP.half) / DROP.flare)); return k; };
/** Cuts the ramps out of one tile of paving and adds the sloping pieces. P: flat x, z list in metres (tile space), I: triangles. */
export function cutRamps(P, I, ramps, ox, oz, top) {
  const pos = Array.from({ length: P.length / 2 * 3 }, (_, i) => i % 3 === 1 ? top : P[(i / 3 | 0) * 2 + (i % 3 ? 1 : 0)]), nor = new Array(pos.length).fill(0); for (let i = 1; i < nor.length; i += 3) nor[i] = 1; let tris = Array.from(I);
  for (const r of ramps) {
    const X = r.x - ox, Z = r.z - oz, W = DROP.half + DROP.flare, R = W + 1.5, keep = []; const planes = [[r.tx, r.tz, W], [-r.tx, -r.tz, W], [r.nx, r.nz, DROP.to], [-r.nx, -r.nz, -DROP.from + .14]];
    for (let i = 0; i < tris.length; i += 3) { const a = tris[i] * 3, b = tris[i + 1] * 3, c = tris[i + 2] * 3; if (Math.min(pos[a], pos[b], pos[c]) > X + R || Math.max(pos[a], pos[b], pos[c]) < X - R || Math.min(pos[a + 2], pos[b + 2], pos[c + 2]) > Z + R || Math.max(pos[a + 2], pos[b + 2], pos[c + 2]) < Z - R) { keep.push(tris[i], tris[i + 1], tris[i + 2]); continue; }
      let poly = [[pos[a] - X, pos[a + 2] - Z], [pos[b] - X, pos[b + 2] - Z], [pos[c] - X, pos[c + 2] - Z]]; const done = []; for (const [nx, nz, d] of planes) { const inn = [], out = []; for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], e = p[0] * nx + p[1] * nz - d, f = q[0] * nx + q[1] * nz - d; (e <= 0 ? inn : out).push(p); if (e < 0 && f > 0 || e > 0 && f < 0) { const t = e / (e - f), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; inn.push(m); out.push(m); } } if (out.length > 2) done.push(out); poly = inn; if (poly.length < 3) break; }
      if (poly.length < 3) { keep.push(tris[i], tris[i + 1], tris[i + 2]); continue; } for (const g of done) { const o = pos.length / 3; for (const [px, pz] of g) { pos.push(px + X, top, pz + Z); nor.push(0, 1, 0); } for (let k = 1; k < g.length - 1; k++) keep.push(o, o + k, o + k + 1); } }
    tris = keep; const us = [-W, -DROP.half, DROP.half, W], o = pos.length / 3, fall = (top - DROP.low) / (DROP.to - DROP.from); for (const v of [DROP.from - .02, DROP.to]) for (const u of us) { const h = v > .5 ? top : DROP.low + (top - DROP.low) * lift(r, u), k = 1 - lift(r, u) * .5, l = Math.hypot(fall * k, 1); pos.push(X + r.tx * u + r.nx * v, h, Z + r.tz * u + r.nz * v); nor.push(-r.nx * fall * k / l, 1 / l, -r.nz * fall * k / l); }
    // wound to face up: u runs along the kerb, v towards the paving
    const q = (a, b, c) => { const A = (o + a) * 3, B = (o + b) * 3, C = (o + c) * 3, up = (pos[B + 2] - pos[A + 2]) * (pos[C] - pos[A]) - (pos[B] - pos[A]) * (pos[C + 2] - pos[A + 2]); up > 0 ? tris.push(o + a, o + b, o + c) : tris.push(o + a, o + c, o + b); }; q(0, 1, 4); q(1, 5, 4); q(1, 2, 5); q(2, 6, 5); q(2, 3, 7); q(2, 7, 6);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: tris };
}
/** All kerb lines of some tiles as one shape. lines: list of flat x, z arrays with the paving on the left-hand normal. */
export class Kerbs {
  constructor() { this.L = []; this.n = 0; }
  add(l, ramps) { // extra points where a dropped kerb starts and ends
    let pts = l, h = null; for (const r of ramps) { let hit = false; for (let k = 0; k < l.length; k += 2) if (Math.abs(l[k] - r.x) < 60 && Math.abs(l[k + 1] - r.z) < 60) { hit = true; break; } if (!hit) continue; const W = DROP.half + DROP.flare, q = []; let any = false; const U = (x, z) => (x - r.x) * r.tx + (z - r.z) * r.tz, D = (x, z) => (x - r.x) * r.nx + (z - r.z) * r.nz;
      for (let k = 0; k < pts.length; k += 2) { q.push(pts[k], pts[k + 1]); if (k + 2 >= pts.length) break; const x = pts[k], z = pts[k + 1], X = pts[k + 2], Z = pts[k + 3], a = U(x, z), b = U(X, Z); if (Math.abs(b - a) < 1e-6) continue; const cut = [-W, -DROP.half, DROP.half, W].map(u => (u - a) / (b - a)).filter(t => t > .001 && t < .999 && Math.abs(D(x + (X - x) * t, z + (Z - z) * t)) < .4).sort((m, n) => m - n); for (const t of cut) { q.push(x + (X - x) * t, z + (Z - z) * t); any = true; } }
      if (any) { pts = q; (h ??= []).push(r); } }
    this.L.push([pts, h]); this.n += pts.length / 2;
  }
  mesh(mat, top) {
    const n = this.n, P = new Float32Array(n * 15), N = new Int8Array(n * 20), K = new Float32Array(n * 10), I = new (n * 5 < 65536 ? Uint16Array : Uint32Array)(this.L.reduce((t, [l]) => t + (l.length / 2 - 1) * 24, 0)); let v = 0, i = 0, id = 0;
    // profile across the stone: distance from the kerb line (minus is the road), height, slope of the surface
    const prof = [[.165, .003, 0, 0], [-.114, .003, .05, .225], [-.129, -.003, .62, .243], [-.136, -.017, .97, .26], [-.139, -.17, 1, .41]]; // a flat top and a crisp edge, rubbed round by a century of wheels: 2 cm, no more
    for (const [l, drop] of this.L) { const m = l.length / 2, closed = Math.hypot(l[0] - l[m * 2 - 2], l[1] - l[m * 2 - 1]) < .01; let s = Math.floor(hash(id, 17) * 400) * .915; id++;
      for (let k = 0; k < m; k++) { let a = k - 1, b = k + 1; if (closed) { if (a < 0) a = m - 2; if (b > m - 1) b = 1; } else { a = Math.max(0, a); b = Math.min(m - 1, b); } let x1 = l[k * 2] - l[a * 2], z1 = l[k * 2 + 1] - l[a * 2 + 1], x2 = l[b * 2] - l[k * 2], z2 = l[b * 2 + 1] - l[k * 2 + 1]; const l1 = Math.hypot(x1, z1), l2 = Math.hypot(x2, z2); if (l1 < 1e-6) { x1 = x2; z1 = z2; } if (l2 < 1e-6) { x2 = x1; z2 = z1; } const e1 = Math.hypot(x1, z1) || 1, e2 = Math.hypot(x2, z2) || 1; x1 /= e1; z1 /= e1; x2 /= e2; z2 /= e2; let nx = -(z1 + z2), nz = x1 + x2; const q = Math.hypot(nx, nz) || 1; nx /= q; nz /= q; const c = 1 / Math.max(.5, nx * -z1 + nz * x1);
        if (k) s += Math.hypot(l[k * 2] - l[k * 2 - 2], l[k * 2 + 1] - l[k * 2 - 1]); let h = top; if (drop) for (const r of drop) { const u = (l[k * 2] - r.x) * r.tx + (l[k * 2 + 1] - r.z) * r.tz, d = (l[k * 2] - r.x) * r.nx + (l[k * 2 + 1] - r.z) * r.nz; if (Math.abs(d) < .4) h = Math.min(h, DROP.low + (top - DROP.low) * lift(r, u)); }
        for (let j = 0; j < 5; j++) { const [o, y, side, kp] = prof[j], w = v * 3; P[w] = l[k * 2] + nx * o * c; P[w + 1] = h + y; P[w + 2] = l[k * 2 + 1] + nz * o * c; N[v * 4] = -nx * side * 127; N[v * 4 + 1] = Math.sqrt(1 - side * side) * 127; N[v * 4 + 2] = -nz * side * 127; K[v * 2] = s; K[v * 2 + 1] = kp + (j ? .055 : 0); v++; }
        if (k) for (let j = 0; j < 4; j++) { const p = v - 10 + j, t = v - 5 + j; I[i++] = p; I[i++] = t; I[i++] = p + 1; I[i++] = p + 1; I[i++] = t; I[i++] = t + 1; } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(K, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.matrixAutoUpdate = false; this.L = null; return o;
  }
}
