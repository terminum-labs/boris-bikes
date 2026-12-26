// Grass round the rider: real tufts, daisies and fallen leaves within a few metres, an uneven fringe along every edge of every lawn, and mown stripes, clover, dry patches, trodden lines and worn earth painted into the lawns.
import { whole } from '../step.js';
import { hash } from '../data.js';
import { KERB } from '../ground.js'; import { G } from './mat.js';
import { Green, noise, TILE } from './grow.js';
const STEP = .8, REACH = 15, RIM = 42; // one patch every STEP metres; how far the fringe along the edges reaches
const BLADE = (b, w, dry) => dry ? [.86 * (1 + w), .66 * (1 + w * .6), .5] : [.5 * (1 + w), .5 * (1 + w * .7), .4 * (1 + w * .5)];
// 0: mown; 1: with daisies; 2: with fallen leaves; 3: longer, in tussocks; 4: one metre of edge, x along it, -z over the path
function patch(v) {
  const b = new Green(301 + v);
  if (v === 4) { // the mower never quite reaches the edge: a ragged seam of slightly longer grass, broken by bare stretches. It must never read as a little hedge
    for (let i = 0; i < 72; i++) { const x = b.r(-.6, .6), t = noise(x * 5.3 + 9, 3, 5), in_ = b.r() ** 1.7 * .34, h = b.r(.022, .05) * (.7 + t * .9) * (b.r() < .06 ? 1.9 : 1), a = b.r(0, 6.283); b.card([x, -.008, -.03 + in_], [Math.cos(a) * .5, 1, Math.sin(a) * .35 - .25 * b.r()], [Math.cos(a), .2, Math.sin(a)], h, { tile: TILE.lawn, part: [0, .03, .5, .8], wide: b.r(1.1, 2), n: [Math.cos(a) * .1, 1, Math.sin(a) * .1], tint: BLADE(b, b.r(-.18, .18), b.r() < .14), sky: b.r(.7, 1), sway: .03, flutter: .3 }); }
    return b.done({ h: .12, girth: 0 });
  }
  // short and close: small tufts turned every way, none wide enough to read as a strip, in the colour of the painted lawn below
  const n = v === 3 ? 70 : 84; for (let i = 0; i < n; i++) { const a = b.r(0, 6.283), h = v === 3 ? b.r(.045, .1) : b.r(.022, .05); b.card([b.r(-.5, .5), -.008, b.r(-.5, .5)], [b.r(-.45, .45), 1, b.r(-.45, .45)], [Math.cos(a), .2, Math.sin(a)], h, { tile: TILE.lawn, part: [0, .03, .5, .8], wide: v === 3 ? b.r(.8, 1.3) : b.r(1.2, 2), n: [Math.cos(a) * .12, 1, Math.sin(a) * .12], tint: BLADE(b, b.r(-.2, .2), b.r() < .1), sky: b.r(.6, 1), sway: .03, flutter: .3 }); }
  if (v === 1) for (let i = 0; i < 9; i++) { const x = b.r(-.45, .45), z = b.r(-.45, .45); b.litter(x, .035 + b.r() * .015, z, b.r(.017, .024), 6, [1.05, 1.05, 1]); }
  if (v === 2) for (let i = 0; i < 3; i++) b.litter(b.r(-.45, .45), .03 + b.r() * .012, b.r(-.45, .45), b.r(.06, .11), i * 2, [[.4, .41, .35], [.5, .52, .38], [.36, .36, .32]][i]); // summer: a few dry leaves, not a carpet
  return b.done({ h: .1, girth: 0 });
}
export class Lawn {
  constructor(streets, copies) { this.s = streets; this.kinds = [0, 1, 2, 3, 4].map(v => copies(patch(v), [1100, 500, 300, 500, 420][v], 'lawn' + v)); this.last = null; this.rimsets = [whole(this.rims(streets.g))]; this.paint(streets.g); }
  /** The edges of the lawns of another piece of the map, from rims(). */
  widen(rims) { this.rimsets.push(rims); this.last = null; }
  /** Every outer edge of every lawn, from the shapes themselves: one place for a fringe about each metre. */
  *rims(g) {
    const { tiles, tile: T, V, I } = g, seen = new Map(), A = [], C = 12, cells = new Map();
    for (const t of tiles.values()) { yield; const [vo, , io, n] = t.layers[2]; if (!n) continue; seen.clear(); for (let i = io; i < io + n; i += 3) for (let k = 0; k < 3; k++) { const p = I[i + k], q = I[i + (k + 1) % 3], key = p < q ? p * 65536 + q : q * 65536 + p; seen.set(key, seen.has(key) ? -1 : (i - io + k)); }
      const X = i => (V[(vo + i) * 2] - 2000) / 100, Z = i => (V[(vo + i) * 2 + 1] - 2000) / 100, rim = v => v < .06 || v > T - .06, ox = t.tx * T, oz = t.tz * T;
      for (const e of seen.values()) { if (e < 0) continue; const k = e % 3, i = io + e - k, p = I[i + k], q = I[i + (k + 1) % 3], r = I[i + (k + 2) % 3], x = X(p), z = Z(p), x2 = X(q), z2 = Z(q); if ((rim(x) && Math.abs(x - x2) < .05) || (rim(z) && Math.abs(z - z2) < .05)) continue; const L = Math.hypot(x2 - x, z2 - z); if (L < .12) continue; const dx = (x2 - x) / L, dz = (z2 - z) / L; let nx = -dz, nz = dx; if ((X(r) - x) * nx + (Z(r) - z) * nz < 0) { nx = -nx; nz = -nz; } const m = Math.max(1, Math.round(L)), yaw = Math.atan2(-nx, nz); for (let j = 0; j < m; j++) { const u = (j + .5) / m * L; A.push(x + dx * u + ox, z + dz * u + oz, yaw, L / m); } } }
    // sorted by square of 12 m, all in one plain list: there are 400 km of edge
    const n = A.length / 4, K = new Int32Array(n), P = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { if (i % 20000 === 0) yield; const k = K[i] = (Math.floor(A[i * 4] / C) + 2048) * 4096 + Math.floor(A[i * 4 + 1] / C) + 2048, c = cells.get(k); if (c) c[1]++; else cells.set(k, [0, 1, 0]); } let at = 0; for (const c of cells.values()) { c[0] = at; at += c[1]; } for (let i = 0; i < n; i++) { if (i % 20000 === 0) yield; const c = cells.get(K[i]), q = c[0] + c[2]++; const X = A[i * 4] / C, Z = A[i * 4 + 1] / C; P[q * 4] = (X - Math.floor(X)) * 65535; P[q * 4 + 1] = (Z - Math.floor(Z)) * 65535; P[q * 4 + 2] = ((A[i * 4 + 2] / 6.283185307 + 1) % 1) * 65535; P[q * 4 + 3] = Math.min(65535, A[i * 4 + 3] * 20000); } return { cells, edge: P };
  }
  /** The places for a fringe within r metres, nearest first. */
  rim(x, z, r) { const L = [], C = 12; for (const { cells, edge: P } of this.rimsets) for (let i = Math.floor((x - r) / C); i <= (x + r) / C; i++) for (let j = Math.floor((z - r) / C); j <= (z + r) / C; j++) { const c = cells.get((i + 2048) * 4096 + j + 2048); if (c) for (let q = c[0]; q < c[0] + c[1]; q++) { const X = (i + P[q * 4] / 65535) * C, Z = (j + P[q * 4 + 1] / 65535) * C, d = Math.hypot(X - x, Z - z); if (d < r) { const h = hash(q, 5), t = noise(X * .23, 2, Z * .23) * .55 + noise(X * .9, 7, Z * .9) * .45; if (t > .36) L.push({ x: X, z: Z, y: KERB + .012, yaw: P[q * 4 + 2] / 65535 * 6.283185307, sx: P[q * 4 + 3] / 20000, sy: .35 + (t - .36) * 1.9, tint: .3 + noise(X * .3, 4, Z * .3) * .5, phase: h, d }); } } } return L.sort((a, b) => a.d - b.d); }
  update(x, z, high) {
    const i0 = Math.round(x / 2), j0 = Math.round(z / 2); if (this.last && this.last[0] === i0 && this.last[1] === j0 && this.high === high) return; const T = this.s.g.tile; if (!high) for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = x + a * (REACH + 2), pz = z + b * (REACH + 2); if (!this.s.rasters.has(Math.floor(px / T) + ',' + Math.floor(pz / T))) { this.s.surface(px, pz); return; } } // one new ground tile a frame, or the ride would hitch
    this.last = [i0, j0]; this.high = high; for (const k of this.kinds) k.begin();
    if (!high) { const n = Math.ceil(REACH / STEP), ci = Math.round(x / STEP), cj = Math.round(z / STEP), o = { y: KERB + .015, sx: 1, sy: 1 }; for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { if (Math.hypot(i - ci, j - cj) > n) continue; const a = hash(i, j), b = hash(j + 7, i), px = (i + a - .5) * STEP, pz = (j + b - .5) * STEP; if (this.s.surface(px, pz) !== 2 || this.s.surface(px + .7, pz + .7) !== 2 || this.s.surface(px - .7, pz + .7) !== 2 || this.s.surface(px - .7, pz - .7) !== 2 || this.s.surface(px + .7, pz - .7) !== 2) continue; const g = noise(px * .16, 1, pz * .16), v = g > .68 ? 1 : g < .27 ? 2 : a > .3 && noise(px * .5, 6, pz * .5) > .62 ? 3 : 0;
      o.x = px; o.z = pz; o.yaw = b * 6.283; o.tint = .3 + noise(px * .3, 4, pz * .3) * .5; o.phase = a; o.sx = 1 + a * .25; this.kinds[v].add(o, 0, REACH - .5); }
      const R = G.uFull.value ? RIM : RIM * .35; for (const o of this.rim(x, z, R)) if (!this.kinds[4].add(o, 0, R)) break; }
    for (const k of this.kinds) k.end();
  }
  /** Adds stripes, clover, dry patches, trodden lines and worn earth to the lawn material that ground.js made, without touching ground.js. */
  paint(g) {
    let m; g.group?.traverse(o => { if (!m && o.isMesh && /grass/.test(o.material.customProgramCacheKey?.() || '')) m = o.material; }); if (!m || m.userData.lawn) return; m.userData.lawn = 1; const was = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (s, r) => { was.call(m, s, r); if (!/tNoise/.test(s.fragmentShader) || !/varying vec2 vW/.test(s.fragmentShader)) return; s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float far = length(vViewPosition), g1 = texture2D(tNoise, vW / 37.).r, g2 = texture2D(tNoise, vW / 9.1).g, g3 = texture2D(tNoise, vW / 2.3).r, g4 = texture2D(tNoise, vW / 171.).g, g5 = texture2D(tNoise, vW.yx / .77).r, g6 = texture2D(tNoise, vW.yx / 113.).r; vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.3, .59, .11));
        c = mix(vec3(l), c, .92) * vec3(1.04, 1.06, .78) * 1.34; c *= (.62 + .76 * g3) * mix(1., .55 + .9 * g5, smoothstep(2., 9., far)); // tufts and hollows: without them a lawn is a carpet
        float a = floor(g4 * 5.) * .7, st = sin((vW.x * cos(a) + vW.y * sin(a)) * 3.1416 / 1.7), band = smoothstep(-.3, .3, st) * 2. - 1.; vec2 to = normalize(cameraPosition.xz - vW + 1e-3); // the mower goes up and comes back: a stripe is light when its blades lean away from you, dark when they lean towards you
        c *= 1. - band * dot(to, vec2(-sin(a), cos(a))) * .15 * smoothstep(.4, .56, g1);
        c = mix(c, c * vec3(.66, .92, .8), smoothstep(.55, .66, g2) * .75); // clover
        c = mix(c, l * vec3(1.75, 1.42, .74), smoothstep(.5, .78, g1 * .45 + (1. - g2) * .35 + g3 * .2) * .45); // dry
        float track = 1. - smoothstep(.006, .02 + g3 * .012, abs(g6 - .5)), worn = max(smoothstep(.65, .74, g1 * .5 + g2 * .28 + g3 * .14 + g5 * .08), track * smoothstep(.3, .6, g2 * .5 + g5 * .3 + g3 * .3)); // where people cut the corner
        c = mix(c, vec3(.19, .148, .1) * (.5 + g5 * .55 + g3 * .4), worn * .72 * (.55 + .7 * g5)); diffuseColor.rgb = c * mix(1., 1.38, uWet); }`).replace('#include <metalnessmap_fragment>', 'roughnessFactor = max(roughnessFactor, .92); // wet grass goes darker, it never turns into a grey mirror\n#include <metalnessmap_fragment>'); }; m.customProgramCacheKey = () => key() + 'lawn2'; m.needsUpdate = true;
  }
}
