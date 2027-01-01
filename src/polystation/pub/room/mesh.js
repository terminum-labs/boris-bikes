// The room is one mesh with one material. This file holds the tools that build it: simple solids, the lamp-light bake, and the shader that gives gloss from a small picture of the room itself.
import * as THREE from 'three';
import { N } from './textures.js';
const P = new THREE.Vector3(), Q = new THREE.Vector3();
export class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.s = []; this.l = []; this.i = []; this.m = null; }
  get count() { return this.p.length / 3; }
  /** One corner. m: { c: [r,g,b] 0..1, r: roughness (times the layer's own), k: metal, e: glow, b: bump, L: layer, plus .25 where neither lamp nor window can be seen } */
  v(x, y, z, a, b, c, u, w, m) {
    P.set(x, y, z); Q.set(a, b, c); if (this.m) { P.applyMatrix4(this.m); Q.transformDirection(this.m); }
    this.p.push(P.x, P.y, P.z); this.n.push(Q.x, Q.y, Q.z); this.u.push(u, w); this.t.push(...m.c); this.s.push(m.r ?? m.g ?? .6, m.k ?? 0, m.e ?? 0, m.b ?? 0); this.l.push(m.L ?? -1); return this.count - 1;
  }
  /** Two triangles over the last four corners. */
  quad(k = this.count - 4) { this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  /** A round sign: middle, the ways up and right as far as its edge, facing n; its middle and reach in the picture, in pixels. */
  fan(o, up, right, n, [u, v], reach, m) { const k = this.count, S = 28; this.v(...o, ...n, u / N, v / N, m); for (let i = 0; i <= S; i++) { const a = i / S * Math.PI * 2, h = Math.cos(a), w = Math.sin(a); this.v(...o.map((q, j) => q + up[j] * h + right[j] * w), ...n, (u + w * reach) / N, (v - h * reach) / N, m); if (i) this.i.push(k, k + i + 1, k + i); } }
  /** Everything f builds is moved by m. */
  at(m, f) { const o = this.m; this.m = o ? o.clone().multiply(m) : m; f(); this.m = o; }
  /** A flat sheet from o along u and w (normal u x w), cut into nu x nw. r: picture area in pixels, or s: metres one layer covers. */
  sheet(o, u, w, m, { nu = 1, nw = 1, r, s = 1, turn, off = 0 } = {}) {
    const n = Q.set(...u).cross(P.set(...w)).normalize().toArray(), U = Math.hypot(...u), W = Math.hypot(...w), base = this.count;
    for (let j = 0; j <= nw; j++) for (let i = 0; i <= nu; i++) {
      const f = i / nu, h = j / nw; let a = f * U / s + off, b = -h * W / s; if (r) { [a, b] = turn ? [h, f] : [f, 1 - h]; a = (r[0] + 1 + a * (r[2] - 2)) / N; b = (r[1] + 1 + b * (r[3] - 2)) / N; } else if (turn) [a, b] = [b + off, a];
      this.v(...o.map((q, k) => q + u[k] * f + w[k] * h), ...n, a, b, m); const k = base + j * (nu + 1) + i; if (i < nu && j < nw) this.i.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
    }
  }
  /** A block between two corners. skip: faces not needed, letters of LRDUFB (-x +x -y +y +z -z). The wood grain runs along the longest side. */
  box(x0, y0, z0, x1, y1, z1, m, { skip = '', d = .6, s = 1 } = {}) { const X = x1 - x0, Y = y1 - y0, Z = z1 - z0, long = X >= Y && X >= Z ? 0 : Y >= Z ? 1 : 2, k = q => Math.max(1, Math.round(q / d)), off = Math.abs(Math.sin(x0 * 12.9 + y0 * 78.2 + z0 * 37.7) * 43.7) % 1; const f = (id, o, u, w, a, b, ua) => { if (!skip.includes(id)) this.sheet(o, u, w, m, { nu: k(a), nw: k(b), s, turn: ua === long, off }); };
    f('R', [x1, y0, z1], [0, 0, -Z], [0, Y, 0], Z, Y, 2); f('L', [x0, y0, z0], [0, 0, Z], [0, Y, 0], Z, Y, 2); f('F', [x0, y0, z1], [X, 0, 0], [0, Y, 0], X, Y, 0); f('B', [x1, y0, z0], [-X, 0, 0], [0, Y, 0], X, Y, 0); f('U', [x0, y1, z1], [X, 0, 0], [0, 0, -Z], X, Z, 0); f('D', [x0, y0, z0], [X, 0, 0], [0, 0, Z], X, Z, 0); }
  /** Runs a moulding along a path on the floor plan. prof: [out, up] going from under, outwards, up and back. Out is to the left of a walker... see n below. */
  sweep(prof, path, m, { smooth = false, d = .5, s = 1 } = {}) { const P = [path[0]]; for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / d)); for (let j = 1; j <= k; j++) P.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); }
    const S = P.slice(1).map((b, i) => { const a = P[i], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [z / l, -x / l, l]; }), shut = Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < 1e-6; const M = P.map((_, i) => { const a = S[i - 1] || (shut ? S.at(-1) : S[0]), b = S[i] || (shut ? S[0] : S.at(-1)), x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z) || 1, q = 1 / Math.max(.4, (x * a[0] + z * a[1]) / l); return [x / l, z / l, q]; }); let run = 0;
    for (let i = 0; i < S.length; i++) { let up = 0; for (let j = 0; j + 1 < prof.length; j++) { const a = prof[j], b = prof[j + 1], eo = b[0] - a[0], eu = b[1] - a[1], l = Math.hypot(eo, eu); if (l < 1e-6) continue; const c = (k, q, uu, w) => { const n = smooth ? M[k] : S[i]; return this.v(P[k][0] + M[k][0] * M[k][2] * q[0], q[1], P[k][1] + M[k][1] * M[k][2] * q[0], n[0] * eu / l, -eo / l, n[1] * eu / l, w / s, uu / s, m); }; const r1 = run + S[i][2], k = c(i + 1, a, r1, up); c(i, a, run, up); c(i, b, run, up + l); c(i + 1, b, r1, up + l); this.quad(k); up += l; } run += S[i][2]; } }
  /** Turned things: prof [radius, height] from the bottom up. */
  lathe(prof, seg, m, x = 0, y = 0, z = 0, sc = 1) {
    const B0 = this.count, np = prof.length, E = prof.slice(1).map(([r, h], i) => Q.set(h - prof[i][1], prof[i][0] - r, 0).normalize().toArray());
    for (let i = 0; i <= seg; i++) for (let j = 0; j < np; j++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), [r, h] = prof[j], e = E[j - 1] || E[0], f = E[j] || E[np - 2], nr = e[0] + f[0], ny = e[1] + f[1], l = Math.hypot(nr, ny) || 1; this.v(x + r * c * sc, y + h * sc, z + r * s * sc, nr / l * c, ny / l, nr / l * s, i / seg, h, m);
      if (i === seg || j === np - 1) continue; const k = B0 + i * np + j, q = k + np; if (prof[j + 1][0]) this.i.push(k, k + 1, q + 1); if (r) this.i.push(k, q + 1, q); // at the middle there is only one triangle to make
    }
  }
  /** A bent rod through points. */
  tube(pts, r, seg, m) {
    const B0 = this.count, n = pts.length, V = pts.map(p => new THREE.Vector3(...p)), p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), o = new THREE.Vector3();
    V.forEach((at, i) => { d.copy(V[Math.min(n - 1, i + 1)]).sub(V[Math.max(0, i - 1)]).normalize(); if (!i) Math.abs(d.y) < .9 ? p.set(-d.z, 0, d.x) : p.set(1, 0, 0); p.addScaledVector(d, -p.dot(d)).normalize(); q.crossVectors(d, p); const R = r[i] ?? r;
      for (let j = 0; j <= seg; j++) { const t = j / seg * Math.PI * 2, k = B0 + i * (seg + 1) + j, b = k + seg + 1; o.copy(p).multiplyScalar(Math.cos(t)).addScaledVector(q, Math.sin(t)); this.v(at.x + o.x * R, at.y + o.y * R, at.z + o.z * R, o.x, o.y, o.z, j / seg, i / n, m); if (i < n - 1 && j < seg) this.i.push(k, k + 1, b + 1, k, b + 1, b); } });
  }
  /** Upright boards with a groove between each. path as for sweep. */
  boards(path, y0, y1, m, w = .085) { for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z), k = Math.max(1, Math.round(l / w)), nx = z / l, nz = -x / l, g = .006, f = .007 / l; for (let j = 0; j < k; j++) { const at = (t, o) => [a[0] + x * t + nx * o, a[1] + z * t + nz * o], p = [at(j / k, -g), at(j / k + f, 0), at((j + 1) / k - f, 0), at((j + 1) / k, -g)], c = { ...m, c: m.c.map(q => q * (.86 + .28 * (Math.sin(j * 12.99 + i * 3) * 43758.5 % 1 + 1) % 1 * .28 + .1)) }; for (let q = 0; q < 3; q++) this.sheet([p[q + 1][0], y0, p[q + 1][1]], [p[q][0] - p[q + 1][0], 0, p[q][1] - p[q + 1][1]], [0, y1 - y0, 0], q === 1 ? c : { ...m, c: m.c.map(v => v * .35) }, { nw: q === 1 ? 4 : 1, off: j * .137, s: 1 }); } } }
  geometry(light) {
    const g = new THREE.BufferGeometry(), F = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(a), n)), small = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(Uint8ClampedArray.from(a, v => v * 255), n, true)), none = new Float32Array(this.p.length);
    F('position', this.p, 3); F('normal', this.n, 3); F('uv', this.u, 2); small('tint', this.t, 3); small('surf', this.s, 4); F('layer', this.l, 1); F('lit', light?.lit || none, 3); F('from', light?.from || none, 3); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(this.i), 1)); return g;
  }
}
/** Works out how much lamp and window light reaches every corner. lamps: { p, c, s: size, n?: facing (windows) }; boxes stop light. */
export async function bake(b, lamps, boxes, rooms, ambient, rest) {
  const n = b.count, lit = new Float32Array(n * 3), from = new Float32Array(n * 3), P = b.p, Q = b.n, S = b.s, X = new Float32Array(boxes.flat()); let t0 = performance.now();
  const hit = (ox, oy, oz, dx, dy, dz, far) => {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; for (let o = 0; o < X.length; o += 6) {
      const x0 = (X[o] - ox) * ix, x1 = (X[o + 3] - ox) * ix, y0 = (X[o + 1] - oy) * iy, y1 = (X[o + 4] - oy) * iy, z0 = (X[o + 2] - oz) * iz, z1 = (X[o + 5] - oz) * iz;
      const a = Math.max(0, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), c = Math.min(far, Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)); if (a <= c) return c - a > .004;
    } return false;
  };
  const D = [[.02, 1, .01], [.8, .5, .02], [-.8, .5, .02], [.02, .5, .8], [.01, .5, -.8], [.6, .25, .6], [-.6, .25, -.6]];
  for (let i = 0; i < n; i++) { if (!(i & 127) && performance.now() - t0 > (rest.ms?.() ?? 28)) { await rest(); t0 = performance.now(); }
    if (S[i * 4 + 2] > .5) continue; const nx = Q[i * 3], ny = Q[i * 3 + 1], nz = Q[i * 3 + 2], x = P[i * 3] + nx * .02, y = P[i * 3 + 1] + ny * .02, z = P[i * 3 + 2] + nz * .02; let r = 0, g = 0, l = 0, fx = 0, fy = 0, fz = 0;
    for (const L of lamps) { let dx = L.p[0] - x, dy = L.p[1] - y, dz = L.p[2] - z; const d2 = dx * dx + dy * dy + dz * dz; if (d2 > 40) continue; const d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d; let c = dx * nx + dy * ny + dz * nz; c = (c + .12) / 1.12; if (c <= 0) continue; if (L.n) { const f = -(dx * L.n[0] + dy * L.n[1] + dz * L.n[2]); if (f <= 0) continue; c *= f; } c *= 1 / (d2 + L.s); if (c * L.w < .002) continue; if (hit(x, y, z, dx + 1e-6, dy + 1e-6, dz + 1e-6, d - .16)) continue; r += L.c[0] * c; g += L.c[1] * c; l += L.c[2] * c; c *= L.w; fx += dx * c; fy += dy * c; fz += dz * c; }
    // light that has bounced: less in corners and under things
    const R = z > rooms.split ? rooms.front : rooms.back; let ao = 1; const w = (q, k) => { if (k < .5) ao *= 1 - .42 * Math.exp(-Math.max(0, q) / .16) - .16 * Math.exp(-Math.max(0, q) / .7); }; w(x - R[0], nx); w(R[2] - x, -nx); w(y, ny); w(R[4] - y, -ny); w(z - R[1], nz); w(R[3] - z, -nz);
    const ax = Math.abs(ny) < .9 ? 0 : 1, ux = ax ? 0 : -nz, uy = ax ? nz : 0, uz = ax ? -ny : nx, ul = Math.hypot(ux, uy, uz) || 1, X1 = ux / ul, Y1 = uy / ul, Z1 = uz / ul, X2 = ny * Z1 - nz * Y1, Y2 = nz * X1 - nx * Z1, Z2 = nx * Y1 - ny * X1; let open = 0; for (const d of D) if (!hit(x, y, z, X1 * d[0] + nx * d[1] + X2 * d[2] + 1e-6, Y1 * d[0] + ny * d[1] + Y2 * d[2] + 1e-6, Z1 * d[0] + nz * d[1] + Z2 * d[2] + 1e-6, .6)) open++; ao *= .28 + .72 * open / 7; const A = ambient(x, y, z, ny);
    lit[i * 3] = r + A[0] * ao; lit[i * 3 + 1] = g + A[1] * ao; lit[i * 3 + 2] = l + A[2] * ao; const q = Math.hypot(fx, fy, fz) + A[1] * .35 + 1e-4; from[i * 3] = fx / q; from[i * 3 + 1] = fy / q; from[i * 3 + 2] = fz / q; } return { lit, from };
}
const COMMON = `precision highp float; precision highp sampler2DArray; varying vec3 vP, vN, vT, vL, vF, vE; varying vec2 vU; varying vec4 vS; varying float vY; uniform samplerCube eA, eB; uniform vec3 oA, oB; uniform vec3 b0[2], b1[2]; uniform float split, ek; uniform vec4 lamp[12]; uniform vec3 lampC;
// the room's own picture of itself, in the right place for where you stand
vec3 look(vec3 p, vec3 r, float lod) { bool f = p.z > split; vec3 lo = f ? b0[0] : b0[1], hi = f ? b1[0] : b1[1], o = f ? oA : oB; vec3 t = (mix(lo, hi, step(0., r)) - p) / (r + sign(r) * 1e-4 + 1e-6); float k = max(0., min(t.x, min(t.y, t.z))); vec3 d = p + r * k - o; return (f ? textureLod(eA, d, lod).rgb : textureLod(eB, d, lod).rgb) * ek; }
// how blurred that picture is for a roughness: the width of the GGX lobe against the width of a dot
float blurry(float al) { return clamp(log2(al * 330. + 1.), 0., 7.5); }
// the environment half of the split sum, fitted (Lazarov, Karis): x times F0, plus y
vec2 split2(float r, float nv) { vec4 a = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float b = min(a.x * a.x, exp2(-9.28 * nv)) * a.x + a.y; return vec2(-1.04, 1.04) * b + a.zw; }
// the lamps: GGX, Smith, Schlick. Each is a frosted shade about 6 cm across, so a lobe is never smaller than that
vec3 lamps(vec3 p, vec3 n, vec3 v, vec3 r, float nv, vec3 F0, float al) { vec3 s = vec3(0.); float edge = .97 - 50. * al * al; /* a lamp this far off the mirror line adds under a six-hundredth of its peak: skipped */ for (int i = 0; i < 12; i++) { vec3 l = lamp[i].xyz - p; float d2 = dot(l, l), nl0 = dot(n, l); if (lamp[i].w <= 0. || nl0 <= 0.) continue;
  float lr = dot(l, r); if (lr < edge * sqrt(d2)) continue; vec3 c = lr * r - l; l = normalize(l + c * min(1., .06 * inversesqrt(max(dot(c, c), 1e-6)))); float w = min(1., al + .03 * inversesqrt(d2)), nl = max(dot(n, l), 0.); vec3 h = normalize(l + v); float nh = max(dot(n, h), 0.), lh = max(dot(l, h), 0.), a2 = al * al, q = nh * nh * (a2 - 1.) + 1., D = a2 / (3.1416 * q * q) * (a2 / (w * w)), G = .5 / mix(2. * nl * nv, nl + nv, al);
  float f = 1. - lh; f *= f * f * f * f; s += (F0 + (1. - F0) * f) * min(D * G * nl, 60.) * lamp[i].w / (d2 + .12); } return s * lampC; }`;
const VERT = 'attribute vec3 tint, lit, from; attribute vec4 surf; attribute float layer; varying vec3 vP, vN, vT, vL, vF; varying vec2 vU; varying vec4 vS; varying float vY; varying vec3 vE; void main() { vP = position; vN = normal; vT = tint * tint; vL = lit; vF = from; vU = uv; vS = surf; vY = layer; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
export function materials(U) {
  // solid: metal and roughness. tA: colour, metal. tB: slope along u and v, roughness, openness (room/maps.js). surf: roughness (times the map's), metal, glow, bump
  const solid = new THREE.ShaderMaterial({ uniforms: U, fog: false, vertexShader: VERT, fragmentShader: COMMON + `uniform sampler2DArray tA, tB;
    void main() { vec4 t = vec4(1., 1., 1., 0.), m = vec4(.5, .5, 1., 1.); vec3 n = normalize(vN), v = normalize(vE - vP); if (!gl_FrontFacing) n = -n; vec3 n0 = n; float L = floor(vY + .5);
      if (L >= 0.) t = texture(tA, vec3(vU, L));
      if (L >= 0. && L < 7.) { m = texture(tB, vec3(vU, L)); if (vS.a > .004) { vec2 s = (m.xy * 255. - 128.) / 127. * vS.a, dx = dFdx(vU), dy = dFdy(vU); vec3 px = dFdx(vP), py = dFdy(vP), a = cross(py, n), b = cross(n, px), T = a * dx.x + b * dy.x, B = a * dx.y + b * dy.y; float q = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)) * sign(dot(px, a)); n = normalize(n - (T * s.x + B * s.y) * q); } }
      vec3 alb = vT * t.rgb; if (vS.z > .5) { gl_FragColor = vec4(alb * mix(1.2, 9., ek), 1.); return; } /* a lamp: in the room's own picture it is dim, because lamps() puts its light back where it belongs */
      float metal = max(vS.y, t.a), ro = clamp(vS.x * m.z, .045, 1.), al = ro * ro; vec3 nx = dFdx(n), ny = dFdy(n); al = sqrt(min(1., al * al + min((dot(nx, nx) + dot(ny, ny)) * .5, .12))); ro = sqrt(al); // a bend smaller than a dot counts as roughness: no glitter
      float nv = clamp(dot(n, v), .03, 1.); vec3 r = reflect(-v, n), F0 = mix(vec3(.04), alb, metal); vec2 ab = split2(ro, nv); vec3 E = F0 * ab.x + ab.y; E *= 1. + F0 * (1. / (ab.x + ab.y) - 1.); // light that bounces twice between the bumps is kept
      float dull = 1. - .8 * smoothstep(.1, .36, ro) * (1. - metal); E *= dull; // rough paint and worn wood hold their own shine down: without this every black goes grey
      float up = clamp(dot(vL, vec3(.3, .59, .11)) * 3., .12, 1.), so = clamp(pow(nv + m.a, exp2(-16. * ro - 1.)) - 1. + m.a, 0., 1.), hz = clamp(1. + dot(r, n0) * 3., 0., 1.); so *= mix(up, 1., .3) * hz * hz * (1. - 3.8 * abs(vY - L)); /* a quarter on the layer: no lamp or window in sight, next to no shine */ // dark corners mirror less, and nothing is mirrored from inside the wall
      vec3 c = alb * vL * max(0., 1. + dot(n - n0, vF) * 1.5) * (1. - metal) * (1. - E) * 1.045 * mix(1., m.a, .3);
      c += look(vP, r, blurry(al)) * E * so * 1.35 + lamps(vP, n, v, r, nv, F0, al) * so * up * mix(dull, 1., .5); gl_FragColor = vec4(max(c + alb * vS.z * 4., 0.), 1.); }` });
  // glass: only what it reflects, a faint tint, and a brighter rim. It leaves the alpha of the picture alone, which the finishing pass reads. surf: strength, -, tint
  const glass = new THREE.ShaderMaterial({ uniforms: U, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: VERT, fragmentShader: COMMON + `
    void main() { vec3 v = normalize(vE - vP), n = normalize(vN); if (dot(n, v) < 0.) n = -n; float nv = clamp(dot(n, v), .03, 1.), f = 1. - nv; f = .04 + .96 * f * f * f * f * f; f = 2. * f / (1. + f); /* both faces of the pane */ vec3 r = reflect(-v, n); vec3 nx = dFdx(n), ny = dFdy(n); float al = sqrt(.0004 + min((dot(nx, nx) + dot(ny, ny)) * .5, .06));
      vec3 c = (look(vP, r, blurry(al)) * f + lamps(vP, n, v, r, nv, vec3(.04), al)) * vS.x + vT * vL * vS.z; gl_FragColor = vec4(c, clamp(vS.z + f * .35 * vS.x, 0., 1.)); }` });
  return { solid, glass };
}
