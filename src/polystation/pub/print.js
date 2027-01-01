// Pub Club's logo printed on the regular's hoodie, chest and back: the cloth itself, cut out where the print goes and lifted a hair, so that it bends with the body. It is a body of its own for the crowd, so nobody else in a hoodie wears it.
import { unpack } from '../../people/crowd.js';
/** A body's points unpacked. on(i, bones): whether point i hangs mostly on those bones. */
export const opened = b => { const n = b.n, G = { p: new Float32Array(n * 3), n: new Int8Array(n * 4), uv: new Uint16Array(n * 2), b: new Uint8Array(n * 4), w: new Uint8Array(n * 4) }; unpack(b, G, 0); G.on = (i, bones) => { let s = 0; for (let k = 0; k < 4; k++) if (bones.includes(G.b[i * 4 + k])) s += G.w[i * 4 + k]; return s > 60; }; return G; };
/** Leaves only the triangles of the nearest shape whose every point passes. */
export const part = (b, keep) => { const I = []; for (let i = 0; i < b.idx[0]; i += 3) if (keep(b.i[i]) && keep(b.i[i + 1]) && keep(b.i[i + 2])) I.push(b.i[i], b.i[i + 1], b.i[i + 2]); b.i = Uint32Array.from(I); b.idx = [I.length, 0, 0]; };
const T = 512, LIFT = .0025, SLOT = 3, WIDE = [[.3, 1.405, -1], [.34, 1.33, 1]]; // width, height of its middle above the ground, side: -1 chest, 1 back
/** b: the body as loadBody gives it, before a crowd has eaten it. */
export async function print(b) {
  const im = new Image(); im.src = './brand/pubclub.png'; await im.decode();
  const G = opened(b), tall = im.height / im.width, h = 252, w = Math.min(T - 8, h / tall), out = [];
  const point = i => ({ i, p: [...G.p.subarray(i * 3, i * 3 + 3)], n: [...G.n.subarray(i * 4, i * 4 + 3)] }), mid = (x, y, t) => x.map((q, k) => q + (y[k] - q) * t), between = (a, c, t) => ({ i: t < .5 ? a.i : c.i /* it hangs on the bones of the nearer one */, p: mid(a.p, c.p, t), n: mid(a.n, c.n, t) });
  /** Keeps the part of a shape where s * p[k] < at. */
  const cut = (P, k, s, at) => { const R = []; P.forEach((a, i) => { const c = P[(i + 1) % P.length], da = s * a.p[k] - at, dc = s * c.p[k] - at; if (da <= 0) R.push(a); if (da * dc < 0) R.push(between(a, c, da / (da - dc))); }); return R; };
  WIDE.forEach(([wide, y, side], half) => { const high = wide * tall;
    for (let i = 0; i < b.idx[0]; i += 3) { const I = [b.i[i], b.i[i + 1], b.i[i + 2]]; if (I.some(q => G.n[q * 4 + 3] !== SLOT) || I.some(q => G.n[q * 4 + 2] * side < 25)) continue;
      let P = I.map(point); for (const [k, s, at] of [[0, 1, wide / 2], [0, -1, wide / 2], [1, 1, y + high / 2], [1, -1, high / 2 - y]]) P = cut(P, k, s, at); if (P.length < 3) continue;
      for (const q of P) { const l = Math.hypot(...q.n) || 1; q.n = q.n.map(e => e / l); q.uv = [(T / 2 + side * q.p[0] / wide * w) / T, (half * T / 2 + 2 + (y + high / 2 - q.p[1]) / high * h) / T]; }
      for (let k = 1; k < P.length - 1; k++) out.push(P[0], P[k], P[k + 1]); } });
  const n = out.length, v = new Uint8Array(n * 24), d = new DataView(v.buffer), lo = [-.5, .8, -.5], span = 1;
  out.forEach((q, i) => { const o = i * 24; for (let k = 0; k < 3; k++) { d.setUint16(o + k * 2, (q.p[k] + q.n[k] * LIFT - lo[k]) / span * 65535, true); d.setInt8(o + 12 + k, q.n[k] * 127); } v[o + 6] = SLOT; d.setUint16(o + 8, q.uv[0] * 65535, true); d.setUint16(o + 10, q.uv[1] * 65535, true);
    v.set(G.w.subarray(q.i * 4, q.i * 4 + 4), o + 16); v.set(G.b.subarray(q.i * 4, q.i * 4 + 4), o + 20); });
  const c = new OffscreenCanvas(T, T), g = c.getContext('2d', { willReadFrequently: true }); for (const half of [0, 1]) g.drawImage(im, (T - w) / 2, half * T / 2 + 2, w, h);
  const a = new Uint8Array(g.getImageData(0, 0, T, T).data.buffer), x = new Uint8Array(T * T * 4); for (let i = 0; i < a.length; i += 4) { x[i] = x[i + 1] = 128; x[i + 2] = a[i + 3]; x[i + 3] = 255; if (a[i + 3] < 250) { a[i] = 40; a[i + 1] = 154; a[i + 2] = 215; } a[i + 3] = 255; }
  return { id: 'print', T, as: b.as, J: b.J, fing: b.fing, eyes: b.eyes, H: b.H, lo, span, n, idx: [n, 0, 0], v, i: Uint32Array.from({ length: n }, (_, i) => i), a, x };
}
/** White ink on cloth: the picture keeps its own colours. */
export const INK = Float32Array.from({ length: 44 }, (_, i) => i % 4 === 3 ? 2.8 : 1);
