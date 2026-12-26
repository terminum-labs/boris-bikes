// A front: one plot's wall on one street. A style fills in its layout; this file turns that into the record the wall shader reads
// and into the list of openings the mouldings are placed by. See docs/FACADES.md.
import { look } from './shops.js';
import { hash, clamp } from '../data.js';
import { SIGN } from '../textures.js';
import { aged } from './lived.js';

export const SURF = { stock: 0, red: 1, brick: 0, stucco: 2, paint: 2, stone: 3, concrete: 5, smooth: 6, metal: 7, tile: 8, faience: 8, granite: 9, timber: 10, painted: 11 }; // names a style may use for a surface
const HEAD = { none: 0, brick: 1, stone: 2, hood: 3 }, DOOR = { panel: 0, glazed: 1, boarded: 2, flush: 3 }, SIDE = { none: 0, left: 1, middle: 2, right: 3 }, SHOP = { shelves: 1, cafe: 2, clothes: 3, office: 4, shut: 6 }, KIND = { windows: 0, shop: 1, house: 2, curtain: 3, blank: 4 };
const key = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h & 0xffff; }, keys = new Map(), num = k => typeof k === 'number' ? k : keys.get(k) ?? (keys.set(k, key(k)), keys.get(k));

/** Small tools handed to every style. o is a plot or a front: anything with a seed. k names the question, so each answer is steady. */
export const H = {
  hash, clamp,
  rnd: (o, k) => hash(o.seed, num(k)), range: (o, k, a, b) => a + (b - a) * hash(o.seed, num(k)), chance: (o, k, p) => hash(o.seed, num(k)) < p, pick: (o, k, list) => list[Math.floor(hash(o.seed, num(k)) * list.length)],
  /** Mixes two colours. */
  mix(a, b, t) { let o = 0; for (const s of [16, 8, 0]) o |= Math.round((a >> s & 255) * (1 - t) + (b >> s & 255) * t) << s; return o; },
  /** Lighter (k > 1) or darker (k < 1). */
  tone(a, k) { let o = 0; for (const s of [16, 8, 0]) o |= Math.min(255, Math.round((a >> s & 255) * k)) << s; return o; },
  /** Divides a wall of height h into storeys: ground, then first, then as many upper ones as fit, then an optional attic. Returns their heights; they add up to h exactly. */
  storeys(h, { ground = 3.6, first, upper = 3, attic = 0, min = 0, max = 8 } = {}) {
    h = Math.max(h, .3); if (h < ground + 1.9) return [h]; const f = first ?? upper, rest = h - ground; let a = [f], best = 1e9; for (let n = 0; n < max - 1; n++) for (const top of attic ? [attic] : [0]) { const b = [f]; for (let i = 0; i < n; i++) b.push(upper); if (top) b.push(top); if (!n && attic) { const q = Math.abs(Math.log(rest / f)); if (q < best && min < 3) { best = q; a = [f]; } } if (b.length + 1 > max || b.length + 1 < min && n < max - 2) continue; const e = Math.abs(Math.log(rest / b.reduce((s, v) => s + v, 0))); if (e < best) { best = e; a = b; } } // whichever count needs the least stretching
    let t = 0; for (const v of a) t += v; const g = clamp(ground * (1 + (rest / t - 1) * .35), 2.6, h - 1), k = (h - g) / t; return [g, ...a.map(v => v * k)];
  },
};

export class Front {
  /** pts: [x, z, x, z, ...] along the wall, left to right as seen from the street. */
  constructor(plot, pts, H0, o) { this.plot = plot; const n = pts.length / 2, S = this.S = new Array(n); S[0] = 0; this.pts = new Array(n * 2); /* made to measure: a list that grows keeps room for 16 more, for 290,000 fronts */ for (let i = 0; i < n * 2; i++) this.pts[i] = pts[i]; for (let i = 1; i < n; i++) S[i] = Math.fround(S[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1])); this.W = S[n - 1]; this.H = H0; this.y0 = 0; this.main = true; this.pave = 99; this.street = ''; this.rank = 9; this.e = -1; this.joinL = this.joinR = 0; this.seed = plot.seed; this.gaps = null; Object.assign(this, o); }
  /** World place and direction at x metres from the left. */
  at(x, o = {}) { const { S, pts } = this, n = S.length; let i = 1; while (i < n - 1 && x > S[i]) i++; const L = S[i] - S[i - 1] || 1, tx = (pts[i * 2] - pts[i * 2 - 2]) / L, tz = (pts[i * 2 + 1] - pts[i * 2 - 1]) / L, d = x - S[i - 1]; o.x = pts[i * 2 - 2] + tx * d; o.z = pts[i * 2 - 1] + tz * d; o.tx = tx; o.tz = tz; o.nx = -tz; o.nz = tx; o.i = i; return o; }
  /** Whether something w metres wide, its middle at x, reaches into the mouth of a passage. */
  mouth(x, w) { return !!this.gaps?.some(([a, b]) => x + w / 2 > a && x - w / 2 < b); }
  /** The stretches from x0 to x1 beside the mouths, which lie in order along the front. */
  beside(x0, x1) { const o = []; for (const [a, b] of this.gaps || []) if (b > x0 && a < x1) { if (a > x0) o.push([x0, a]); x0 = b; } if (x0 < x1) o.push([x0, x1]); return o; }
  rnd(k) { return H.rnd(this, k); } range(k, a, b) { return H.range(this, k, a, b); } chance(k, p) { return H.chance(this, k, p); } pick(k, list) { return H.pick(this, k, list); }
}

/** Dark letters on pale paint, gold or cream on dark; the same rule as in relief.js. */
const inkOn = (c, i) => { const l = v => ((v & 255) / 255) ** 2.2; return l(c >> 16) * .3 + l(c >> 8) * .6 + l(c) * .1 > .22 ? 0x2a2a2a : i & 1 ? 0xedc46b : 0xe8e6da; };
/** What a shop sells must match its name: the first 200 names in textures.js go through 40 trades in turn, and three in five say which. */
const TRADE = 'shelves cafe clothes shelves cafe shelves shelves clothes shelves shelves shelves shelves office shelves shelves shelves cafe shelves shelves shelves cafe cafe shelves shelves cafe cafe cafe clothes shelves shelves shelves shelves shelves office shelves shelves clothes office office office'.split(' '); export const told = i => { if (!(i >= 0 && i < SIGN.shops)) return; const k = hash(i, 52); return k < .34 || k >= .55 && k < .8 ? TRADE[i % 40] : undefined; };
const FL = { h: 3, n: 1, kind: 'windows' };
/** Checks and completes what a style returned. Every floor gets y (its base), x0, bw (bay width), win and a list of openings on demand. */
export function finish(L, f) {
  L.wall ??= 'stock'; L.color ??= 0xa58d62; L.trim ??= 0xc9c2b2; L.frame ??= 0xe4e2da; L.dirt ??= .5; if (L.floors.length > 8) { const more = L.floors.splice(8); L.floors[7].h += more.reduce((a, q) => a + q.h, 0); L.floors[7].repeat = more.length + 1; } let y = f.y0;
  L.floors.forEach((q, i) => { for (const k in FL) q[k] ??= FL[k]; q.i = i; q.y = y; y += q.h; if (q.shops) { q.kind = 'shop'; q.n = q.shops.length; } if (q.doors?.length && q.kind === 'windows') q.kind = 'house'; q.x0 ??= 0; q.n = Math.max(0, Math.round(q.n)); q.bw ??= (f.W - q.x0 * 2) / Math.max(1, q.n); const rep = q.repeat || 1, lh = q.h / rep; q.lh = lh; if (q.kind !== 'shop' && (q.bw < .8 || !q.n)) { q.n = 0; q.kind = 'blank'; }
    if (q.win && q.kind !== 'shop') { const w = q.win; w.sill ??= .8; w.arch ??= 0; w.cols ??= 1; w.rows ??= 1; w.meet ??= 0; w.lights ??= 1; w.fw ??= .06; w.depth ??= .13; w.w = Math.min(w.w ?? 1.1, q.bw - .24); w.h = Math.min(w.h ?? 1.7, lh - w.sill - .12); if (w.h < .3 || w.w < .3) q.kind = 'blank'; } else if (q.kind === 'windows') q.kind = 'blank';
    if (q.doors?.length) { const d = q.door ??= {}; d.w ??= .95; d.fan ??= .5; d.h = Math.min(d.h ?? 2.1 + d.fan, q.h - .25); d.sill ??= .15; d.arch ??= 0; d.color ??= 0x1a1c1e; d.kind ??= 'panel'; d.depth ??= .22; d.w = Math.min(d.w, q.bw - .2); }
    for (const s of q.shops || []) { s.paint ??= 0x1c2a33; s.sign ??= -1; s.ink ??= inkOn(s.paint, s.sign); s.door ??= 'right'; if (s.sells !== 'shut') s.sells = told(s.sign) ?? s.sells ?? 'shelves'; s.stall ??= .5; s.recess ??= .16; s.fascia ??= .62; s.top ??= Math.min(q.h - .16, 3.9); } });
  L.parapet = f.H - y; return aged(L, f);
}
/** Every opening of floor q: {x (middle), y (bottom), w, h, i, floor, door, blank, arch}. */
export function openings(L, f, q) {
  const out = []; if (!q.n || q.kind === 'shop' || q.kind === 'blank' || q.kind === 'curtain') return out; const lh = q.lh; for (let r = 0; r < (q.repeat || 1); r++) for (let i = 0; i < q.n; i++) { const door = !!q.doors?.includes(i), o = door ? q.door : q.win, x = q.x0 + (i + .5) * q.bw; out.push({ x, y: q.y + r * lh + o.sill, w: o.w, h: o.h, arch: o.arch, i, floor: q.i + r, door, blank: !!q.blanks?.includes(i), q }); } return out;
}

/** How wide the name over a shop is; the shader works it out in the same way. */
export const lettering = (w, s) => Math.min(w * (w < 5.5 ? .64 : .76), s.fascia * 9.2);

/** The records of all fronts, four numbers to a texel, 2048 texels to a row. */
export class Records {
  constructor() { this.a = new Float32Array(1 << 20); this.n = 0; }
  need(k) { if ((this.n + k) * 4 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } }
  put(x, y, z, w) { const i = this.n++ * 4, a = this.a; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = w; }
  /** Writes a finished layout and returns where it starts. */
  add(L, f) {
    const F = L.floors, n = F.length, R = this.n; this.need(8 + n * 6 + 90); let ex = 4 + n * 4; const c = L.cornice, last = F[n - 1], put = this.put.bind(this);
    put(SURF[L.wall] ?? 0, (f.seed % 997) / 7, n, last.repeat ? last.lh : 0); put(L.trim, L.frame, L.dirt, c ? Math.round(clamp(c.top ?? 0, 0, 20) * 100) * 256 + Math.round(clamp(c.h, 0, 2.5) * 100) : 0); const b = i => i < n ? F[i].y + F[i].h : 1e9; put(b(0), b(1), b(2), b(3)); put(b(4), b(5), b(6), b(7));
    for (const q of F) { const w = q.win || { w: 1, h: 1, sill: 1, arch: 0, cols: 1, rows: 1, meet: 0, fw: .06, lights: 1, depth: .13 }, k = KIND[q.kind] ?? 0; put(q.x0, q.bw, q.n, k);
      if (k === 1) put(q.panes ?? Math.max(1, Math.round((q.bw - .5) / 1.7)), q.lh, 0, 0); else if (k === 3) put(q.post ?? .04, w.h, w.sill, 0); else put(w.w / 2, w.h, w.sill, w.arch); let m = 0; for (const d of q.doors || []) if (d < 12) m += 2 ** d; for (const d of q.blanks || []) if (d < 12) m += 2 ** (d + 12);
      put(w.cols + w.rows * 16 + (w.meet ? 256 : 0) + Math.round(w.fw * 100) * 512 + w.lights * 16384, (HEAD[q.head] ?? 0) + Math.min(31, Math.round((q.headH ?? .25) / .05)) * 8 + Math.round((q.trimW ?? 0) * 100) * 256 + (q.sills === false ? 0 : 16384), m, q.band ?? 0); put(q.color ?? -1, (SURF[q.wall ?? L.wall] ?? 0) + Math.round((q.rust ?? 0) * 100) * 16, w.depth, k === 1 || q.doors?.length ? ex : 0); if (k === 1) ex += q.n * 2; else if (q.doors?.length) ex += 2; }
    for (const q of F) if (q.kind === 'shop') for (const [i, s] of q.shops.entries()) { put(s.paint, s.ink, f.mouth(q.x0 + (i + .5) * q.bw, lettering(q.bw, s)) ? -1 : s.sign, (SIDE[s.door] ?? 0) + (SHOP[s.sells] ?? 1) * 4 + look(s, f, i, told(s.sign)) * 32); put(s.top - s.fascia, s.top, s.stall, s.recess); } else if (q.doors?.length) { const d = q.door; put(d.w / 2, d.h, d.sill, d.arch); put(d.color, DOOR[d.kind] ?? 0, d.fan, d.depth); }
    return R;
  }
  data() { const h = Math.max(1, Math.ceil(this.n / 2048)), a = this.a.subarray(0, h * 2048 * 4); if (a.length === h * 8192) return { a, h }; const b = new Float32Array(h * 8192); b.set(a); return { a: b, h }; }
}
/** A shop name for unit i of a front: a number in the sheet of names (textures.js). Pubs keep their real name. No name comes twice within 300 m, no trade twice within 45 m if that can be helped:
 *  the first of 30 names drawn for this door that is far enough from its like, else the best of them. Asked once per plot while loading, then remembered, so near and far agree. */
const GIVEN = new WeakMap(), O = {};

// All 30 candidates for one door search the same nine squares at each distance.
// Look up those squares once, then read the list for each candidate directly.
class Shops {
  constructor(radius, count) {
    this.radius = radius;
    this.count = count;
    this.cells = new Map();
    this.near = [];
  }
  at(x, z) {
    const a = Math.floor(x / this.radius), b = Math.floor(z / this.radius);
    this.key = a * 512 + b;
    this.near.length = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const square = this.cells.get(this.key + i * 512 + j);
      if (square) this.near.push(square);
    }
  }
  note(k, x, z) {
    let square = this.cells.get(this.key);
    if (!square) this.cells.set(this.key, square = new Array(this.count).fill(null));
    square[k] = { x, z, next: square[k] };
  }
  gap(k, x, z, low) {
    let d = this.radius;
    const enough = low * d;
    for (const square of this.near) {
      for (let item = square[k]; item; item = item.next) {
        const p = item.x - x, q = item.z - z;
        if (p >= d || q >= d || p <= -d || q <= -d) continue;
        const e = Math.hypot(p, q);
        if (e < d) {
          d = e;
          if (d <= enough) return low;
        }
      }
    }
    return d / this.radius;
  }
}
const names = new Shops(300, SIGN.shops), trades = new Shops(45, 40), families = new Shops(90, 44);
export const sign = (f, i = 0) => {
  if (f.plot.sign >= 0 && i < 2) return f.plot.sign;
  let m = GIVEN.get(f.plot);
  if (!m) GIVEN.set(f.plot, m = new Map());
  if (m.has(i)) return m.get(i);
  f.at(Math.min(f.W, (i + .5) * 6), O);
  const { x, z } = O;
  names.at(x, z);
  trades.at(x, z);
  families.at(x, z);
  let best = 0, bs = -1;
  for (let t = 0; t < 30 && bs < 1; t++) {
    const c = Math.floor(hash(f.seed + i * 131, 6 + t * 97) * SIGN.shops);
    const a = told(c) ? trades.gap(c % 40, x, z, bs) : 1;
    if (a <= bs) continue;
    const family = surname(c), b = family < 0 ? 1 : families.gap(family, x, z, bs);
    if (b <= bs) continue;
    const s = Math.min(a, b, names.gap(c, x, z, bs));
    if (s > bs) { bs = s; best = c; }
  }
  names.note(best, x, z);
  if (told(best)) trades.note(best % 40, x, z);
  const family = surname(best);
  if (family >= 0) families.note(family, x, z);
  m.set(i, best);
  return best;
};
/** Whose name is over the door (textures.js draws it the same way), or -1 where the board only names the trade. */
const surname = c => { const k = hash(c, 52); return k >= .55 && k < .8 ? -1 - c : Math.floor(hash(c, 51) * 44); };
