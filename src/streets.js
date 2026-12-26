// The street network: where you are, what it is called, what is solid, and what surface is under the wheel.
import { whole } from './step.js';
import { KERB } from './ground.js';
const C = 24, key = (i, j) => i * 73856 + j;
class Grid { constructor(c = C) { this.c = c; this.m = new Map(); } cell(x, z) { return this.m.get(key(Math.floor(x / this.c), Math.floor(z / this.c))); }
  add(v, x1, z1, x2, z2) { const c = this.c; for (let i = Math.floor(Math.min(x1, x2) / c); i <= Math.floor(Math.max(x1, x2) / c); i++) for (let j = Math.floor(Math.min(z1, z2) / c); j <= Math.floor(Math.max(z1, z2) / c); j++) { const k = key(i, j); let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(v); } }
  drop(v, x1, z1, x2, z2) { const c = this.c; for (let i = Math.floor(x1 / c); i <= Math.floor(x2 / c); i++) for (let j = Math.floor(z1 / c); j <= Math.floor(z2 / c); j++) { const a = this.m.get(key(i, j)), k = a ? a.indexOf(v) : -1; if (k >= 0) a.splice(k, 1); } }
  tight() { for (const [k, a] of this.m) this.m.set(k, a.slice()); }
  /** For lists of numbers: counts them on. */
  *count(by) { let n = 0; if (by) for (const a of this.m.values()) { for (let i = 0; i < a.length; i++) a[i] += by; if (++n % 4000 === 0) yield; } }
  /** Takes in another grid of squares of the same size and uses it up. */
  join(o) { for (const [k, a] of o.m) { const q = this.m.get(k); if (q) for (const v of a) q.push(v); else this.m.set(k, a); } }
  near(x, z, r) { const c = this.c, L = [], i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c); for (let i = Math.floor((x - r) / c); i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.m.get(key(i, j)); if (a) for (let k = 0; k < a.length; k++) L.push(a[k]); } return L; } }
export { Grid };

/** Two lists of numbers as one. */
export const join = (a, b) => { const o = new a.constructor(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
export class Streets {
  constructor(pack, ground, walls, gp) {
    this.names = pack.head.names; this.hoods = pack.head.hoods; this.nodes = pack.get('nodes'); this.pts = pack.lines('edge'); const E = pack.get('edges'), n = this.n = E.length / 8;
    this.a = new Int32Array(n); this.b = new Int32Array(n); this.name = new Int32Array(n); this.rank = new Uint8Array(n); this.one = new Uint8Array(n); this.w = new Float32Array(n); this.len = new Float32Array(n); this.speed = new Uint8Array(n); this.adj = Array.from({ length: this.nodes.length / 2 }, () => []); this.grid = new Grid(); this.segs = [];
    // Each edge has one fewer segment than points. Keep the original
    // double precision so repeated samples follow exactly the same lane.
    this.segmentLength = new Float64Array(this.pts.xy.length / 2 - n);
    for (let e = 0; e < n; e++) {
      [this.a[e], this.b[e], this.name[e], this.rank[e], this.one[e]] = E.subarray(e * 8, e * 8 + 5);
      this.w[e] = E[e * 8 + 5] / 10;
      this.speed[e] = E[e * 8 + 7];
      const p = this.pts.of(e), first = this.pts.at[e] - e;
      let s = 0;
      for (let k = 0; k < p.length / 2 - 1; k++) {
        const x1 = p[k * 2], z1 = p[k * 2 + 1], x2 = p[k * 2 + 2], z2 = p[k * 2 + 3];
        const L = Math.hypot(x2 - x1, z2 - z1);
        this.segmentLength[first + k] = L;
        if (L > 1e-3) {
          this.grid.add(this.segs.length, x1, z1, x2, z2);
          this.segs.push([e, x1, z1, x2, z2, L, s]);
        }
        s += L;
      }
      this.len[e] = s;
      this.adj[this.a[e]].push(e);
      this.adj[this.b[e]].push(e);
    }
    const W = pack.lines('walk'), wn = pack.get('walkname'); this.wgrid = new Grid(); this.wsegs = []; for (let i = 0; i < W.n; i++) { const p = W.of(i); for (let k = 0; k < p.length / 2 - 1; k++) { this.wgrid.add(this.wsegs.length, p[k * 2], p[k * 2 + 1], p[k * 2 + 2], p[k * 2 + 3]); this.wsegs.push([wn[i], p[k * 2], p[k * 2 + 1], p[k * 2 + 2], p[k * 2 + 3]]); } }
    // Each post occupies three numbers (x, z, radius). Grid cells hold offsets into this array.
    this.posts = new Grid(12); this.postData = [];
    this.solid = new Grid(12); this.sw = new Float64Array(walls.length + 40000); this.ns = 0; const wall = this.wall = (a, b, c, d) => { const n = this.ns++; this.solid.add(n, a, b, c, d); if (n * 4 + 4 > this.sw.length) { const o = this.sw; this.sw = new Float64Array(Math.ceil(o.length * 1.25) >> 2 << 2); this.sw.set(o); } const w = this.sw, q = n * 4; w[q] = a; w[q + 1] = b; w[q + 2] = c; w[q + 3] = d; }; for (let i = 0; i < walls.length; i += 4) wall(walls[i], walls[i + 1], walls[i + 2], walls[i + 3]);
    for (const k of ['bank', 'parapet', 'pondedge']) { const L = gp.lines(k); for (let i = 0; i < L.n; i++) { const p = L.of(i); for (let q = 0; q < p.length / 2 - 1; q++) wall(p[q * 2], p[q * 2 + 1], p[q * 2 + 2], p[q * 2 + 3]); } }
    this.grounds = [ground]; this.rasters = new Map(); const s = pack.get('signals'); this.sig = new Map(); for (let i = 0; i < s.length; i += 4) { const e = s[i + 3]; if (!this.sig.has(e)) this.sig.set(e, []); this.sig.get(e).push([s[i], s[i + 1], s[i + 2]]); } for (const [e, L] of this.sig) this.sig.set(e, L.map(([x, z, y]) => ({ s: this.along(e, x, z), g: greenGroup(y) })));
  }
  /** The ground of the first piece. */
  get g() { return this.grounds[0]; }
  /** The slow part of extend(o): numbers the squares of another piece of the map on from ours and puts the walls and posts of both in one list. It may be done ahead. If something is added here afterwards, like the posts of a barrier, extend does it again. */
  *ready(o) {
    const to = [this.segs.length, this.wsegs.length, this.ns, this.postData.length], was = o.counted || [0, 0, 0, 0]; if (o.counted && to.every((v, i) => v === was[i])) return; o.counted = to; for (const [i, k] of ['grid', 'wgrid', 'solid', 'posts'].entries()) yield* o[k].count(to[i] - was[i]);
    o.both = [join(this.sw.subarray(0, this.ns * 4), o.sw)]; yield; o.both.push(this.postData.concat(o.postData));
  }
  /** The streets of both once those of another piece of the map are taken in, worked out beside ours, which stay as they are: for what follows from all of them (parking.js, road/paint.js) and for extend(). joins: [its corner, our corner, ...] where the two meet. Streets, corners and names of the piece are numbered on from ours. It does not know yet what is near or solid there. */
  *joined(o, joins = []) {
    const e0 = this.n, v0 = this.nodes.length / 2, xy0 = this.pts.xy.length / 2, to = new Map(); for (let i = 0; i < joins.length; i += 2) { if (!o.adj[joins[i]] || !this.adj[joins[i + 1]]) throw new Error(`no corner ${joins[i]} there or ${joins[i + 1]} here to join`); to.set(joins[i], joins[i + 1]); }
    const had = new Map(this.names.map((q, i) => [q, i + 1])), names = this.names.slice(), nm = o.names.map(q => { let i = had.get(q); if (!i) had.set(q, i = names.push(q)); return i; }), name = i => i ? nm[i - 1] : 0, node = v => to.get(v) ?? v + v0; yield;
    const all = Object.assign(Object.create(this), { n: e0 + o.n, names, hoods: this.hoods.concat(o.hoods), nodes: join(this.nodes, o.nodes), a: join(this.a, o.a.map(node)), b: join(this.b, o.b.map(node)), name: join(this.name, o.name.map(name)) }); for (const k of ['rank', 'one', 'w', 'len', 'speed', 'segmentLength']) all[k] = join(this[k], o[k]); yield;
    const at = join(this.pts.at, o.pts.at.subarray(1).map(i => i + xy0)), xy = join(this.pts.xy, o.pts.xy); all.pts = { n: at.length - 1, at, xy, of: i => xy.subarray(at[i] * 2, at[i + 1] * 2) }; yield;
    all.adj = this.adj.slice(); o.adj.forEach((L, v) => { const own = L.map(e => e + e0), q = to.get(v); if (q === undefined) all.adj.push(own); else { all.adj.push([]); all.adj[q] = all.adj[q].concat(own); } }); yield;
    all.sig = new Map(this.sig); for (const [e, L] of o.sig) all.sig.set(e + e0, L); all.segs = this.segs.concat(o.segs.map(g => { const q = g.slice(); q[0] += e0; return q; })); yield; all.wsegs = this.wsegs.concat(o.wsegs.map(g => { const q = g.slice(); q[0] = name(q[0]); return q; })); return all;
  }
  /** Takes in the streets of another piece of the map, given as Streets of their own, all at once. all: what joined() made of them. The squares of the piece become ours, so it cannot be used afterwards. */
  extend(o, joins, all = whole(this.joined(o, joins))) {
    whole(this.ready(o)); Object.assign(this, all); [this.sw, this.postData] = o.both; this.ns += o.ns; for (const k of ['grid', 'wgrid', 'solid', 'posts']) this[k].join(o[k]);
    this.grounds.push(...o.grounds); for (const k of this.rasters.keys()) if (o.grounds.some(q => q.tiles.has(k))) this.rasters.delete(k);
  }
  along(e, x, z) { const p = this.pts.of(e); let s = 0, best = 0, bd = 1e9; for (let k = 0; k < p.length / 2 - 1; k++) { const ax = p[k * 2], az = p[k * 2 + 1], dx = p[k * 2 + 2] - ax, dz = p[k * 2 + 3] - az, L = this.segmentLength[this.pts.at[e] - e + k] || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (L * L))), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < bd) { bd = d; best = s + t * L; } s += L; } return best; }
  at(e, s, o = {}) {
    const { at, xy } = this.pts, end = at[e + 1] - 1;
    for (let i = at[e]; i < end; i++) {
      const L = this.segmentLength[i - e];
      if (s <= L || i === end - 1) {
        const k = i * 2, dx = xy[k + 2] - xy[k], dz = xy[k + 3] - xy[k + 1];
        const t = L ? Math.min(1.2, s / L) : 0;
        o.x = xy[k] + dx * t; o.z = xy[k + 1] + dz * t;
        o.dx = L ? dx / L : 1; o.dz = L ? dz / L : 0;
        return o;
      }
      s -= L;
    }
    return o;
  }
  nearest(x, z, r = 30, max = 7, yaw) { let b = null, bd = r; for (const i of this.grid.near(x, z, r)) { const g = this.segs[i]; if (this.rank[g[0]] > max || (yaw !== undefined && this.one[g[0]] && Math.sin(yaw) * (g[3] - g[1]) - Math.cos(yaw) * (g[4] - g[2]) < 0)) continue; const dx = g[3] - g[1], dz = g[4] - g[2], t = Math.max(0, Math.min(1, ((x - g[1]) * dx + (z - g[2]) * dz) / (g[5] * g[5]))), px = g[1] + dx * t, pz = g[2] + dz * t, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; b = { e: g[0], s: g[6] + t * g[5], x: px, z: pz, dx: dx / g[5], dz: dz / g[5], d }; } } return b; }
  where(x, z, fx, fz) {
    let nm = 0, bd = 26; for (const i of this.grid.near(x, z, 26)) { const g = this.segs[i], q = this.name[g[0]]; if (!q) continue; const d = Math.max(0, seg(x, z, g[1], g[2], g[3], g[4]) - this.w[g[0]] / 2 + .5); if (d < bd) { bd = d; nm = q; } } for (const i of this.wgrid.near(x, z, 14)) { const g = this.wsegs[i], d = seg(x, z, g[1], g[2], g[3], g[4]) - .5; if (d < bd - .3 && d < 10) { bd = d; nm = g[0]; } }
    let cross = 0, cd = 170; for (const i of this.grid.near(x, z, 170)) { const g = this.segs[i], q = this.name[g[0]]; if (!q || q === nm || this.rank[g[0]] > 6) continue; const mx = (g[1] + g[3]) / 2 - x, mz = (g[2] + g[4]) / 2 - z, d = Math.hypot(mx, mz), f = (mx * fx + mz * fz) / (d || 1), c = d * (1.35 - f * .5); if (c < cd && this.touches(g[0], nm)) { cd = c; cross = q; } }
    let h = '', hd = 1e9; for (const q of this.hoods) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < hd) { hd = d; h = q[2]; } } return { street: nm ? this.names[nm - 1] : '', cross: cross ? this.names[cross - 1] : '', hood: h };
  }
  touches(e, nm) { for (const v of [this.a[e], this.b[e]]) for (const q of this.adj[v]) if (this.name[q] === nm) return true; return false; }
  /** Something slim to run into. Returns its number, for unpost(). */
  post(x, z, r) {
    const i = this.postData.length;
    this.posts.add(i, x - r, z - r, x + r, z + r);
    this.postData.push(x, z, r);
    return i;
  }
  /** Takes it away again. Its number is not given to another. */
  unpost(i) { const [x, z, r] = this.postData.slice(i, i + 3); this.posts.drop(i, x - r, z - r, x + r, z + r); }
  /** One wall, as [x, z, x, z]. */
  side(i) { const w = this.sw, o = i * 4; return [w[o], w[o + 1], w[o + 2], w[o + 3]]; }
  /** Everything is in place: the lists give back the room they kept for growing. */
  tight() { whole(this.tightening()); }
  *tightening() { this.sw = this.sw.slice(0, this.ns * 4 + 4000); for (const g of [this.grid, this.wgrid, this.solid, this.posts]) { yield; g.tight(); } }
  /** Slim round things (posts, trees, stalls): pushes p out and says where it touched. */
  bumpPosts(p, r) {
    const data = this.postData;
    for (const i of this.posts.near(p.x, p.z, r)) {
      const dx = p.x - data[i], dz = p.z - data[i + 1], m = r + data[i + 2];
      if (Math.abs(dx) >= m || Math.abs(dz) >= m) continue;
      const d = Math.hypot(dx, dz);
      if (d < m && d > 1e-4) {
        p.x += dx / d * (m - d); p.z += dz / d * (m - d);
        return { hit: m - d, nx: dx / d, nz: dz / d };
      }
    }
    return null;
  }
  resolve(p, r) {
    let hit = 0, nx = 0, nz = 0;
    const w = this.sw;
    for (let k = 0; k < 2; k++) {
      for (const i of this.solid.near(p.x, p.z, r)) {
        const o = i * 4, g0 = w[o], g1 = w[o + 1], dx = w[o + 2] - g0, dz = w[o + 3] - g1, L = dx * dx + dz * dz;
        if (L < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((p.x - g0) * dx + (p.z - g1) * dz) / L)), qx = p.x - g0 - dx * t, qz = p.z - g1 - dz * t;
        if (Math.abs(qx) >= r || Math.abs(qz) >= r) continue;
        const d = Math.hypot(qx, qz);
        if (d < r && d > 1e-5) {
          p.x += qx / d * (r - d); p.z += qz / d * (r - d);
          hit = Math.max(hit, r - d); nx = qx / d; nz = qz / d;
        }
      }
      if (!hit) return null;
    }
    return { hit, nx, nz };
  }
  clear(x1, z1, x2, z2) {
    const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 8), w = this.sw;
    const c = (a, b, p, q, x, z) => (p - a) * (z - b) - (q - b) * (x - a);
    for (let k = 0; k <= n; k++) {
      for (const i of this.solid.near(x1 + (x2 - x1) * k / n, z1 + (z2 - z1) * k / n, 5)) {
        const o = i * 4, a = w[o], b = w[o + 1], p = w[o + 2], q = w[o + 3];
        if (c(x1, z1, x2, z2, a, b) * c(x1, z1, x2, z2, p, q) < 0 && c(a, b, p, q, x1, z1) * c(a, b, p, q, x2, z2) < 0) return false;
      }
    }
    return true;
  }
  surface(x, z) { // 0 road, 1 pavement, 2 grass, 3 gravel, -1 nothing
    const T = this.grounds[0].tile, tx = Math.floor(x / T), tz = Math.floor(z / T), k = tx + ',' + tz; let r = this.rasters.get(k);
    if (r === undefined) { const L = this.grounds.filter(q => q.tiles.has(k)); r = null; if (L.length) { const c = new OffscreenCanvas(512, 512), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); for (const { V, I, tiles } of L) [1, 2, 3, 0].forEach(q => { const [vo, , io, n] = tiles.get(k).layers[q]; g.fillStyle = g.strokeStyle = `rgb(${(q + 1) * 40},0,0)`; g.beginPath(); const X = i => (V[(vo + i) * 2] - 2000) / 50, Z = i => (V[(vo + i) * 2 + 1] - 2000) / 50; for (let i = io; i < io + n; i += 3) { g.moveTo(X(I[i]), Z(I[i])); g.lineTo(X(I[i + 1]), Z(I[i + 1])); g.lineTo(X(I[i + 2]), Z(I[i + 2])); g.closePath(); } g.fill(); }); const d = g.getImageData(0, 0, 512, 512).data; r = new Int8Array(262144); for (let i = 0; i < 262144; i++) r[i] = Math.round(d[i * 4] / 40) - 1; } this.rasters.set(k, r); if (this.rasters.size > 14) this.rasters.delete(this.rasters.keys().next().value); }
    return r ? r[Math.min(511, (z - tz * T) * 2 | 0) * 512 + Math.min(511, (x - tx * T) * 2 | 0)] : -1;
  }
  height(x, z) { return this.surface(x, z) === 0 ? 0 : KERB; }
}
const seg = (x, z, a, b, c, d) => { const dx = c - a, dz = d - b, L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / L)); return Math.hypot(a + dx * t - x, b + dz * t - z); };
// two traffic phases, split by compass direction, so every light and every driver agrees
export const greenGroup = yaw => Math.abs(Math.sin(yaw)) > .7071 ? 1 : 0;
export const lightState = (g, t) => { const p = (t + g * 17) % 34; return p < 13 ? 2 : p < 16 ? 1 : p > 32.5 ? 3 : 0; }; // 0 red 1 amber 2 green 3 red+amber
