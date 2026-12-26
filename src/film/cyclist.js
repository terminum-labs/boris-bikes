// Anybody from the crowd as the lead: one of the bodies in src/people/cast.js on a hire bike. A shot asks for it with lead.who; see src/film/riders.js.
import * as THREE from 'three';
import { model } from '../world.js';
import { single } from '../kit.js';
import { BIKE } from '../hero/acts.js';
import { cycle, NB } from '../people/pose.js';
import { palette } from '../people/cast.js';
import { body, skin } from './moments.js';
import { seat, contact, val } from './lead.js';
import { drift } from './track.js';

const JACKET = 4, BOTTOM = 5, EXTRA = 8, US = 14, AS = 20; // their places in SLOTS, tools/people/bake.mjs; and how finely a leg is measured, along and round

export class Cyclist {
  constructor(o) { this.o = o; }
  async load(scene) {
    const { who, pal = 0, tall } = this.o, b = this.b = this.taken(await body(who)), n = b.n, F = new Float32Array(n * 2), C = new Float32Array(n * 3), P = palette(who, pal, 0);
    for (let i = 0; i < n; i++) { F[i * 2] = b.G.uv[i * 2] / 65535; F[i * 2 + 1] = b.G.uv[i * 2 + 1] / 65535; const s = b.G.n[i * 4 + 3]; for (let r = 0; r < 3; r++) C[i * 3 + r] = P[s * 4 + r]; }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(F, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(b.i.slice(0, b.idx[0]), 1));
    const m = this.mesh = new THREE.Mesh(g, b.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root = new THREE.Group(); this.root.add(m); scene.add(this.root);
    // the saddle is as high as it is, so whoever has short legs is made a little taller, and the other way round
    const J = b.J, d = (a, c) => Math.hypot(J[a][0] - J[c][0], J[a][1] - J[c][1], J[a][2] - J[c][2]), leg = d(14, 15) + d(15, 16); this.scale = tall ?? THREE.MathUtils.clamp(.9 / leg, .97, 1.12); m.scale.setScalar(this.scale);
    this.bike = single(await model('boris_bike', 0, false)); scene.add(this.bike); this.M = new Float32Array(NB * 12);
    this.foot = contact(); scene.add(this.foot);
    // tights, a skirt, a coat: each lies on what is under it
    const S = i => b.G.n[i * 4 + 3], y = i => b.G.p[i * 3 + 1]; let tights = false; for (let i = 0; i < n; i++) if (S(i) === EXTRA && y(i) < J[15][1] - .05) tights = true;
    this.cloths = tights ? [this.cloth([BOTTOM], [EXTRA]), this.cloth([JACKET], [EXTRA, BOTTOM])] : [this.cloth([JACKET], [BOTTOM])]; this.hide(); return this;
  }
  /** hem: a coat too long to pedal in is taken up, to so far above the knee (metres), and then hangs from the thigh alone. What a long coat hid was never made, so she gets the thighs of her trousers back. */
  taken(b) {
    const { hem } = this.o; if (hem === undefined) return b; const O = b.G, J = b.J, S = i => O.n[i * 4 + 3], top = J[0][1], p = [...O.p], N = [...O.n], uv = [...O.uv], B = [...O.b], W = [...O.w], I = [...b.i.slice(0, b.idx[0])]; let low = 9, n = b.n; for (let i = 0; i < n; i++) if (S(i) === JACKET) low = Math.min(low, p[i * 3 + 1]);
    const k = Math.min(1, (top - J[15][1] - hem) / (top - low)); for (let i = 0; i < n; i++) if (S(i) === JACKET && p[i * 3 + 1] < top) { p[i * 3 + 1] = top - (top - p[i * 3 + 1]) * k; for (let e = i * 4; e < i * 4 + 4; e++) if (B[e] === 15 || B[e] === 19) B[e]--; }
    const { smoothstep: sm, lerp } = THREE.MathUtils, ROUND = 28, LONG = 22; for (const h of [14, 18]) {
      const [A, K, F] = [J[h], J[h + 1], J[h + 2]], L = A[1] - K[1], ring = []; for (let i = 0; i < b.n; i++) if (S(i) === BOTTOM && (O.p[i * 3] < 0) === (h === 14) && Math.abs(O.p[i * 3 + 1] - K[1] + .08) < .06) ring.push(i); let cx = 0, cz = 0; for (const i of ring) { cx += O.p[i * 3] / ring.length; cz += O.p[i * 3 + 2] / ring.length; } const wide = (x, z) => ring.reduce((m, i) => Math.max(m, (O.p[i * 3] - cx) * x + (O.p[i * 3 + 2] - cz) * z), .04), like = ring[0], n0 = n;
      for (let a = 0; a <= LONG; a++) { const u = lerp(-.04, 1.5, a / LONG), y = A[1] - u * L, end = sm(u, .6, 1.02), v = Math.max(0, (K[1] - y) / (K[1] - F[1])), x0 = lerp(u < 1 ? lerp(A[0], K[0], u) : lerp(K[0], F[0], v), cx, end), z0 = lerp(u < 1 ? lerp(A[2], K[2], u) : lerp(K[2], F[2], v), cz, end), shin = Math.round(sm(u, .86, 1.1) * 255);
        for (let c = 0; c < ROUND; c++) { const q = c / ROUND * Math.PI * 2, x = Math.cos(q), z = Math.sin(q), w = wide(x, z), r = lerp(lerp(.094, w * 1.05, end), w * .88, sm(u, 1.22, 1.5)); /* over the edge of the trousers that were made, then in under them */ p.push(x0 + x * r, y, z0 + z * r); N.push(Math.round(x * 127), 0, Math.round(z * 127), BOTTOM); uv.push(O.uv[like * 2], O.uv[like * 2 + 1]); B.push(h, h + 1, 0, 0); W.push(255 - shin, shin, 0, 0); n++; if (a < LONG) { const o = n0 + a * ROUND, d = (c + 1) % ROUND; I.push(o + c, o + d, o + ROUND + c, o + d, o + ROUND + d, o + ROUND + c); } } } }
    return { ...b, n, i: Uint32Array.from(I), idx: [I.length], G: { p: Float32Array.from(p), n: Int8Array.from(N), uv: Uint16Array.from(uv), b: Uint8Array.from(B), w: Uint8Array.from(W) } };
  }
  /** The loose part of what is worn: its points below the hips and how freely each hangs, which of them touch, and the points of the legs under it. */
  cloth(over, under) {
    const { b, g } = this, J = b.J, n = b.n, S = i => b.G.n[i * 4 + 3], at = new Map(), near = [], loose = []; for (let i = 0; i < n; i++) if (over.includes(S(i))) { const w = THREE.MathUtils.clamp((J[0][1] + .02 - b.G.p[i * 3 + 1]) / .3, 0, 1); if (w > 0) loose.push([i, w * w * (3 - 2 * w), b.G.p[i * 3], b.G.p[i * 3 + 1], b.G.p[i * 3 + 2]]); }
    const weld = loose.map(([, , x, y, z]) => { const key = [x, y, z].map(v => v.toFixed(5)).join(); if (!at.has(key)) { at.set(key, at.size); near.push(new Set()); } return at.get(key); }); // seams have two points in one place: they are moved as one
    const of = new Map(loose.map(([i], k) => [i, weld[k]])), ix = g.index.array; for (let f = 0; f < ix.length; f += 3) for (let e = 0; e < 3; e++) { const p = of.get(ix[f + e]), r = of.get(ix[f + (e + 1) % 3]); if (p !== undefined && r !== undefined && p !== r) { near[p].add(r); near[r].add(p); } }
    const legs = [[], []]; for (let i = 0; i < n; i++) if (under.includes(S(i))) legs[b.G.p[i * 3] < 0 ? 0 : 1].push(i); return { loose, weld, near: near.map(s => [...s]), legs, air: over.includes(JACKET) };
  }
  set(q, t) {
    this.root.visible = this.bike.visible = this.foot.visible = true; const act = q.act || {}, sd = this.o.seed ?? 3, go = Math.min(1, q.v / 5);
    // nobody rides dead straight: the bike tips a little away from each push, and the bars are forever being put right
    q = { ...q, lean: (q.lean || 0) + (Math.sin(q.crank) * .011 * q.pedal + drift(t * .8, sd + 70) * .012) * go, steer: (q.steer || 0) + (drift(t * 1.1, sd + 80) * .03 + Math.sin(q.crank + .4) * .008) * go };
    const look = val(act.look, t), eye = val(act.eye, t) + (val(act.look, t + .16) - look) * .9 + drift(t * 1.6, sd + 90) * .05; // the eyes go first, the head follows
    cycle(this.b, { crank: q.crank, scale: this.scale, steer: q.steer / 1.15, effort: q.pedal * .7, swing: act.swing ?? 1.5, look, nod: val(act.nod, t), eye, t: t + 20, seed: sd }, BIKE, this.M); skin(this.b, this.M, this.g); for (const c of this.cloths) { if (c.air) this.wind(c, t, go); this.drape(c); }
    seat(this.root, q); seat(this.bike, q); seat(this.foot, { ...q, lean: 0, pitch: 0, bump: 0 }); this.bike.tick(t, { roll: q.roll, crank: q.crank, steer: q.steer, speed: q.v, brake: 0 });
  }
  /** The air lifts the tails of a coat back, and ripples run along them. */
  wind(c, t, go) { const P = this.g.attributes.position.array; for (const [i, w, x, y, z] of c.loose) { const a = t * 11 - y * 9 + x * 5, r = Math.sin(a) * .6 + Math.sin(a * 1.7 + z * 8 + 1) * .4; P[i * 3] += (r * .013 + Math.sign(x) * .008) * w * go; P[i * 3 + 1] += (.012 + r * .005) * w * go; P[i * 3 + 2] += (.035 + Math.sin(a * .8 + x * 7) * .016) * w * go; } }
  /** A coat lies on the legs, never in them: each thigh is measured as it is now, and whatever part of the coat is inside is laid on top, its neighbours following. */
  drape(c) {
    const P = this.g.attributes.position.array, J = this.b.J, M = this.M, N = c.near.length, push = new Float32Array(N * 3), sm = THREE.MathUtils.smoothstep;
    for (const [side, h] of [[0, 14], [1, 18]]) {
      const m = h * 12, put = p => [0, 4, 8].map(r => M[m + r] * p[0] + M[m + r + 1] * p[1] + M[m + r + 2] * p[2] + M[m + r + 3]), A = put(J[h]), B = put(J[h + 1]), L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), ax = [0, 1, 2].map(k => (B[k] - A[k]) / L);
      const fw = [0, 4, 8].map(r => -M[m + r + 2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], f0 = dot(fw, ax), F = fw.map((v, k) => v - ax[k] * f0), fl = Math.hypot(...F); for (let k = 0; k < 3; k++) F[k] /= fl; const S = [ax[1] * F[2] - ax[2] * F[1], ax[2] * F[0] - ax[0] * F[2], ax[0] * F[1] - ax[1] * F[0]]; // the front of the thigh, and its side
      const R = new Float32Array(US * AS); for (const i of c.legs[side]) { const d = [P[i * 3] - A[0], P[i * 3 + 1] - A[1], P[i * 3 + 2] - A[2]], u = dot(d, ax) / L; if (u < -.1 || u > 1) continue; const f = dot(d, F), s = dot(d, S), j = Math.min(US - 1, Math.floor((u + .1) / 1.1 * US)), a = Math.floor((Math.atan2(s, f) / (2 * Math.PI) + 1) * AS) % AS; R[j * AS + a] = Math.max(R[j * AS + a], Math.min(.15, Math.hypot(f, s))); }
      const T = R.map((v, i) => { const j = i / AS | 0, a = i % AS; let r = v; for (const [dj, da] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (j + dj >= 0 && j + dj < US) r = Math.max(r, R[(j + dj) * AS + (a + da + AS) % AS]); return r; }), thick = (u, a) => { const x = Math.min(US - 1.001, Math.max(0, (u + .1) / 1.1 * US - .5)), y = (a / (2 * Math.PI) + 1) * AS - .5, j = x | 0, k = Math.floor(y), g = (j, k) => T[j * AS + (k + AS) % AS], fx = x - j, fy = y - k; return (g(j, k) * (1 - fy) + g(j, k + 1) * fy) * (1 - fx) + (g(j + 1, k) * (1 - fy) + g(j + 1, k + 1) * fy) * fx; };
      c.loose.forEach(([i, , x, , z], k) => {
        if ((x < 0) !== !side) return; const d = [P[i * 3] - A[0], P[i * 3 + 1] - A[1], P[i * 3 + 2] - A[2]], u = dot(d, ax) / L, w = sm(u, -.08, .06) * (1 - sm(u, .95, 1.1)); if (!w) return;
        const o = [x - J[h][0], 0, z - J[h][2]], rot = [0, 4, 8].map(r => M[m + r] * o[0] + M[m + r + 2] * o[2]); let nf = dot(rot, F), ns = dot(rot, S); const nl = Math.hypot(nf, ns) || 1; nf /= nl; ns /= nl; if (nf < -.35) return; // the back of a coat hangs free
        const f = dot(d, F), s = dot(d, S), out = f * nf + s * ns, off = f * ns - s * nf, r = thick(u, Math.atan2(ns, nf)) + .014; if (Math.abs(off) >= r) return; const need = Math.sqrt(r * r - off * off) - out; if (need <= 0) return; const at = c.weld[k] * 3, q = need * w * sm(nf, -.35, -.05); if (q > Math.hypot(push[at], push[at + 1], push[at + 2])) for (let e = 0; e < 3; e++) push[at + e] = (F[e] * nf + S[e] * ns) * q;
      });
    }
    let D = push.slice(); for (let n = 0; n < 4; n++) { const E = D.slice(); c.near.forEach((L, k) => { if (!L.length) return; const a = [0, 0, 0]; for (const o of L) for (let e = 0; e < 3; e++) a[e] += D[o * 3 + e] / L.length; const own = Math.hypot(push[k * 3], push[k * 3 + 1], push[k * 3 + 2]), av = Math.hypot(...a); if (av * .85 > own) for (let e = 0; e < 3; e++) E[k * 3 + e] = a[e] * .85; }); D = E; }
    c.loose.forEach(([i], k) => { const at = c.weld[k] * 3; for (let e = 0; e < 3; e++) P[i * 3 + e] += D[at + e]; });
  }
  hide() { this.root.visible = this.bike.visible = this.foot.visible = false; }
}
