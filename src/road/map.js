// What every pixel of road and pavement knows about where it is. Two pictures, seen from straight above, follow the rider:
//   tStreet  one texel per 50 cm: how far along which street, how far from its middle, which way it runs, how wide it is and what it is made of
//   tWear    one texel per 25 cm: how close the kerb is (r), a tree (g), a crossing or bus stop (b), a drain (a)
// They are drawn again every 24 m or so, which costs well under a millisecond, and the shaders in shade.js read them.
import * as THREE from 'three';
import { hash, U } from '../data.js';
import { join } from '../streets.js';

export const SN = 1024, SM = .5, WN = 1024, WM = .25, REACH = 9, KR = 2.5, FIELD = 4.5; // sizes; how far a street's own paving reaches; how far a kerb is felt
/** Uniforms shared by the road, the pavements, the kerbs, the paint, the decals and the water. */
export const R = { tStreet: { value: null }, tWear: { value: null }, uAt: { value: new THREE.Vector2(1e6, 1e6) }, tStone: { value: null }, tStoneN: { value: null }, tN: { value: null }, uFine: { value: 1 }, tPrev: { value: null }, tPrevD: { value: null }, uPV: { value: new THREE.Matrix4() }, uLens: { value: new THREE.Vector3(0, .1, 9000) }, uTime: U.uTime, uWet: U.uWet, uNight: U.uNight };
export const PAVE = { york: 0, slab: 1, block: 2, tar: 3, plank: 4, sett: 5 }, ROAD = { tar: 0, sett: 1 };

const SMART = /Canary Wharf|Mayfair|James|Belgravia|Westminster|Covent|Bank|Paul|Leadenhall|Monument|Moorgate|Temple|Bishopsgate|Clement|Blackfriars|Seven Dials|South Bank|Marylebone$/, PLAIN = /Southwark|Lambeth|Bermondsey|Elephant|Aldgate|Tower|Estate|Waterloo|Finsbury|Spitalfields|Wharf|Smithfield/;
export function styles(S) { // what each street is made of, the same on every visit
  const n = S.n, out = { pave: new Uint8Array(n), road: new Uint8Array(n), tone: new Uint8Array(n) };
  for (let e = 0; e < n; e++) {
    const o = S.at(e, S.len[e] / 2), nm = S.names[S.name[e] - 1] || '', id = S.name[e] || 5000 + e, h0 = hash(id, 311), g = hash(id, 312), rank = S.rank[e]; let best = '', bd = 1e9; for (const q of S.hoods) { const d = (q[0] - o.x) ** 2 + (q[1] - o.z) ** 2; if (d < bd) { bd = d; best = q[2]; } }
    const mews = /Mews|Yard|Court|Passage|Alley|Walk|Cobble|Maiden Lane|Floral|Neal|Shorts Gardens|Monmouth|Earlham|James Street|Henrietta|King Street|Tavistock|Winchester Walk|Stoney|Clink|Shad Thames/.test(nm) && rank > 3, smart = SMART.test(best), plain = PLAIN.test(best), hood = S.hoods.findIndex(q => q[2] === best), h = h0 < .24 ? h0 / .24 : hash(hood, 313); // a borough paves a whole district alike, bar the odd street
    out.road[e] = mews && h0 < .86 || (rank === 7 && smart && h0 < .3) ? ROAD.sett : ROAD.tar;
    out.pave[e] = smart || rank < 2 ? (h < .74 ? PAVE.york : h < .9 ? PAVE.plank : PAVE.slab) : plain ? (h < .52 ? PAVE.slab : h < .72 ? PAVE.block : h < .86 ? PAVE.tar : PAVE.york) : h < .46 ? PAVE.slab : h < .8 ? PAVE.york : h < .88 ? PAVE.block : h < .94 ? PAVE.tar : PAVE.plank; if (mews && h0 < .4) out.pave[e] = S.w[e] < 4.6 ? PAVE.sett : PAVE.york; // setts wall to wall only in the narrowest
    out.tone[e] = Math.floor(g * 64);
  } return out;
}

/** How far the two ends of every stretch of street run on: at a bend both halves go on until they meet. */
export function ends(S) {
  const n = S.segs.length, e0 = new Float32Array(n), e1 = new Float32Array(n), kind = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const a = S.segs[i], b = S.segs[i + 1]; if (!i || S.segs[i - 1][0] !== a[0]) kind[i] |= 1; if (!b || b[0] !== a[0]) { kind[i] |= 2; continue; } const ax = (a[3] - a[1]) / a[5], az = (a[4] - a[2]) / a[5], bx = (b[3] - b[1]) / b[5], bz = (b[4] - b[2]) / b[5], t = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / 2, k = Math.min(5, Math.tan(Math.min(1.2, t)) * (S.w[a[0]] / 2 + REACH)) + .02; e1[i] = k; e0[i + 1] = k; }
  return { e0, e1, kind };
}

const topDown = 'gl_Position = vec4((w - uAt) / uHalf, z, 1.);';
export class RoadMap {
  constructor(renderer, streets, gp, style, extra) {
    this.r = renderer; this.s = streets; this.style = style; this.extra = extra; this.tiles = new Map(); this.T = gp.head.tile; this.at = [1e9, 1e9]; this.e0 = this.e1 = new Float32Array(0); this.kind = new Uint8Array(0); this.widen(gp, ends(streets));
    this.tick = 0; this.cam = new THREE.Camera();
    const rt = (N, type, filter, depthBuffer) => new THREE.WebGLRenderTarget(N, N, { type, minFilter: filter, magFilter: filter, generateMipmaps: false, depthBuffer }); this.a = rt(SN, THREE.FloatType, THREE.NearestFilter, true); this.b = rt(WN, THREE.UnsignedByteType, THREE.LinearFilter, false);
    const ig = (verts, size, idx, max, names) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute(size === 4 ? 'aQ' : 'position', new THREE.BufferAttribute(new Float32Array(verts), size)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); for (const k of names) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; return g; };
    // streets: two halves of road, and the paving on either side. Where two streets overlap the nearer kerb wins, through the depth buffer
    const v = [], ix = []; for (const [a0, b0, a1, b1] of [[-1, -1, -1, 0], [-1, 0, 0, 0], [0, 0, 1, 0], [1, 0, 1, 1]]) { const o = v.length / 4, f = b0 || b1 ? 0 : 1; v.push(a0, b0, 0, f, a1, b1, 0, f, a1, b1, 1, f, a0, b0, 1, f); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    this.max = 6000; this.g = ig(v, 4, ix, this.max, ['aA', 'aB', 'aC']); this.g.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1).setUsage(THREE.DynamicDrawUsage));
    this.m = new THREE.ShaderMaterial({ depthTest: true, depthWrite: true, side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { uAt: R.uAt, uHalf: { value: SN * SM / 2 } }, vertexShader: `attribute vec4 aQ, aA, aB, aC; attribute float aD; uniform vec2 uAt; uniform float uHalf; varying vec2 vS; flat varying vec2 vI;
      void main() { float lat = aQ.x * aB.z + aQ.y * ${REACH.toFixed(1)} * step(aC.w, 1.5), al = mix(-aC.x, aB.x + aC.y, aQ.z); vec2 w = aA.xy + aA.zw * al + vec2(-aA.w, aA.z) * lat; float over = max(-al, al - aB.x), key = aC.w > .5 ? 1. + max(abs(lat) - aB.z, 0.) + 1.2 * max(over, 0.) : aQ.w > .5 ? aB.w + abs(lat) / aB.z : abs(lat) - aB.z;
        vS = vec2(aB.y + al, lat); vI = vec2(aD, aC.z); if (aC.w > 1.5) key = aB.w; float z = (key + 22.) / 22. - 1.; ${topDown} }`,
      fragmentShader: 'varying vec2 vS; flat varying vec2 vI; void main() { gl_FragColor = vec4(vS, vI); }' });
    // kerbs, trees, crossings and drains: all of them capsules, the nearest one wins
    this.kmax = 30000; this.k = ig([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3, [0, 1, 2, 0, 2, 3], this.kmax, ['aA', 'aB']);
    this.km = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uAt: R.uAt, uHalf: { value: WN * WM / 2 } },
      vertexShader: `attribute vec4 aA, aB; uniform vec2 uAt; uniform float uHalf; varying vec2 vW; flat varying vec4 vA, vB; void main() { vec2 d = aA.zw - aA.xy; float L = length(d), z = 0.; d = L > 1e-4 ? d / L : vec2(1., 0.); vec2 w = (aA.xy + aA.zw) * .5 + d * position.x * (L * .5 + aB.x) + vec2(-d.y, d.x) * position.y * aB.x; vW = w; vA = aA; vB = aB; ${topDown} }`,
      fragmentShader: 'varying vec2 vW; flat varying vec4 vA, vB; void main() { vec2 d = vA.zw - vA.xy, p = vW - vA.xy; float t = clamp(dot(p, d) / max(dot(d, d), 1e-6), 0., 1.), k = clamp(1. - length(p - d * t) / vB.x, 0., 1.) * vB.z; gl_FragColor = vec4(equal(vec4(vB.y), vec4(0., 1., 2., 3.))) * k; }' });
    this.sa = new THREE.Scene(); this.sb = new THREE.Scene(); for (const [s, g, m] of [[this.sa, this.g, this.m], [this.sb, this.k, this.km]]) { const q = new THREE.Mesh(g, m); q.frustumCulled = false; s.add(q); } R.tStreet.value = this.a.texture; R.tWear.value = this.b.texture;
  }
  /** Takes in the kerbs of a piece of the map and the ends of its streets, which this.s has already. */
  widen(gp, own) {
    const kerb = gp.lines('kerb'); for (const t of gp.head.tiles) { const k = t[0] + ',' + t[1]; if (!this.tiles.has(k)) this.tiles.set(k, []); this.tiles.get(k).push([kerb, t]); }
    for (const k of ['e0', 'e1', 'kind']) this[k] = join(this[k], own[k]);
    this.seen = new Uint32Array(this.kind.length); this.at = [1e9, 1e9];
  }
  update(x, z) { if (Math.hypot(x - this.at[0], z - this.at[1]) < 24) return false; this.at = [x, z]; this.draw(Math.round(x / 8) * 8, Math.round(z / 8) * 8); return true; }
  draw(x, z) {
    const S = this.s, { pave, road, tone } = this.style, A = this.g.attributes.aA.array, B = this.g.attributes.aB.array, C = this.g.attributes.aC.array, D = this.g.attributes.aD.array, H = SN * SM / 2, seen = this.seen, tk = ++this.tick, max = this.max; let n = 0;
    for (const i of S.grid.near(x, z, H + 12)) { if (seen[i] === tk || n > max - 4) continue; seen[i] = tk; const [e, x1, z1, x2, z2, L, s] = S.segs[i], dx = (x2 - x1) / L, dz = (z2 - z1) / L, hw = S.w[e] / 2, rank = S.rank[e];
      // everything about the street packed into one whole number below 2^24, which a float holds exactly
      const turn = Math.round(Math.atan2(dz, dx) / 6.283185307 * 1024) & 1023, put = (a, b, cap, end = 0) => { const o = n++ * 4; A[o] = x1; A[o + 1] = z1; A[o + 2] = dx; A[o + 3] = dz; D[o / 4] = cap ? turn * 16384 + Math.min(16383, Math.round(end * 10)) : dx; B[o] = L; B[o + 1] = s; B[o + 2] = hw; B[o + 3] = -20 + rank * 2; C[o] = a; C[o + 1] = b; C[o + 2] = Math.round(hw * 20) + 256 * (rank + 8 * ((dz < 0 ? 1 : 0) + 2 * (cap + 2 * (pave[e] + 8 * (road[e] + (S.one[e] ? 2 : 0) + 4 * tone[e]))))); C[o + 3] = cap; };
      put(this.e0[i], this.e1[i], 0); if (this.kind[i] & 1) put(REACH, -L, 1, s); if (this.kind[i] & 2) put(-L, REACH, 1, s + L); }
    // open squares: fields of their own paving, from 4.5 m behind the kerb. The smallest one on top.
    // Direction and half size are rounded, so that the shader can read them back exactly
    for (const [fx, fz, wa, wb, yaw, stone, pat, alt, shade] of this.fields || []) { const ea = Math.ceil(wa / 2), eb = Math.ceil(wb / 2), a = ea * 2, b = eb * 2; if (ea > 127 || eb > 127 || Math.abs(fx - x) > H + a + b || Math.abs(fz - z) > H + a + b || n > max - 4) continue; const turn = Math.round(yaw / 6.283185307 * 1024) & 1023, t = turn * 6.283185307 / 1024, dx = Math.cos(t), dz = Math.sin(t), o = n++ * 4; A[o] = fx - dx * a; A[o + 1] = fz - dz * a; A[o + 2] = dx; A[o + 3] = dz; B[o] = a * 2; B[o + 1] = -a; B[o + 2] = b; B[o + 3] = FIELD + Math.min(.4, a * b * 2e-5); C[o] = C[o + 1] = 0; D[o / 4] = turn * 16384 + ea * 128 + eb; C[o + 2] = 256 * (pat + 8 * ((dz < 0 ? 1 : 0) + 2 * (1 + 2 * (stone + 8 * (alt + 4 * shade))))); C[o + 3] = 2; }
    const send = (g, names, n) => { g.instanceCount = n; for (const k of names) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }; send(this.g, ['aA', 'aB', 'aC', 'aD'], n);
    const P = this.k.attributes.aA.array, Q = this.k.attributes.aB.array, h = WN * WM / 2 + KR, T = this.T; let m = 0; const cap = (a, b, c, d, r, ch, k = 1) => { if (m >= this.kmax || Math.min(a, c) - r > x + h || Math.max(a, c) + r < x - h || Math.min(b, d) - r > z + h || Math.max(b, d) + r < z - h) return; const o = m++ * 4; P[o] = a; P[o + 1] = b; P[o + 2] = c; P[o + 3] = d; Q[o] = r; Q[o + 1] = ch; Q[o + 2] = k; };
    for (let i = Math.floor((x - h) / T); i <= Math.floor((x + h) / T); i++) for (let j = Math.floor((z - h) / T); j <= Math.floor((z + h) / T); j++) { const L = this.tiles.get(i + ',' + j); if (!L) continue; for (const [kerb, t] of L) for (let q = t[18]; q < t[18] + t[19]; q++) { const l = kerb.of(q); for (let k = 2; k < l.length; k += 2) cap(l[k - 2], l[k - 1], l[k], l[k + 1], KR, 0); } }
    this.extra?.(x, z, h, cap); send(this.k, ['aA', 'aB'], m); this.count = [n, m];
    R.uAt.value.set(x, z); const r = this.r, old = r.getRenderTarget(), c = r.getClearColor(this.cc ??= new THREE.Color()).clone(), al = r.getClearAlpha(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); for (const [t, s] of [[this.a, this.sa], [this.b, this.sb]]) { r.setRenderTarget(t); r.clear(); r.render(s, this.cam); } r.setClearColor(c, al); r.setRenderTarget(old); r.shadowMap.autoUpdate = sh;
  }
}
