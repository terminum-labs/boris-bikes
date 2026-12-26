// Looks at the map from above: which walls face a street, which face a yard, which are shared with next door. Used once, while loading.
const S = 1; // metres per cell
export class Survey {
  /** H: the height of every building, where a tower should look over its low neighbours. */
  constructor(pack, sp, H = null) {
    this.H = H;
    const ring = pack.lines('ring'), rings = pack.get('rings'), mh = pack.get('mh'), N = rings.length - 1, xy = ring.xy; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < xy.length; i += 2) { const x = xy[i], z = xy[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    this.x = x0 -= 30; this.z = z0 -= 30; const w = this.w = Math.ceil((x1 - x0 + 30) / S), h = this.h = Math.ceil((z1 - z0 + 30) / S), b = this.b = new Uint16Array(w * h), r = this.r = new Uint16Array(w * h), X = new Float64Array(64);
    this.host = new Uint16Array(65536); const own = this.own = new Uint32Array(N + 1), over = this.over = new Map(); // cells of each footprint, and how many two of them share
    for (let i = 0; i < N; i++) { // fill each footprint, line by line, courtyards left open
      if (mh[i] > 2.4) continue; let lo = 1e9, hi = -1e9; const P0 = ring.of(rings[i]); for (let j = 1; j < P0.length; j += 2) { if (P0[j] < lo) lo = P0[j]; if (P0[j] > hi) hi = P0[j]; }
      for (let q = Math.ceil((lo - z0) / S - .5), e = Math.floor((hi - z0) / S - .5); q <= e; q++) { const z = z0 + (q + .5) * S; let c = 0; for (let g = rings[i]; g < rings[i + 1]; g++) { const end = ring.at[g + 1] * 2;
          for (let a = ring.at[g] * 2, p = end - 2; a < end; p = a, a += 2) {
            const za = xy[a + 1], zp = xy[p + 1];
            if ((za > z) !== (zp > z) && c < 64) X[c++] = (xy[p] - xy[a]) * (z - za) / (zp - za) + xy[a];
          }
        }
        for (let a = 1; a < c; a++) { const v = X[a]; let p = a - 1; while (p >= 0 && X[p] > v) { X[p + 1] = X[p]; p--; } X[p + 1] = v; } for (let a = 0; a + 1 < c; a += 2) for (let u = q * w + Math.max(0, Math.ceil((X[a] - x0) / S - .5)), t = q * w + Math.max(0, Math.floor((X[a + 1] - x0) / S - .5) + 1); u < t; u++) { const v = b[u]; if (v && v !== i + 1) { const k = v * 65536 + i + 1; over.set(k, (over.get(k) || 0) + 1); } b[u] = i + 1; own[i + 1]++; } } }
    const E = this.E = sp.get('edges'), L = sp.lines('edge'); this.names = sp.head.names; for (let e = 0; e < L.n; e++) { if (E[e * 8 + 3] > 7) continue; const p = L.of(e), hw = Math.max(1.4, E[e * 8 + 5] / 20); for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k], az = p[k + 1], dx = p[k + 2] - ax, dz = p[k + 3] - az, l = Math.hypot(dx, dz), n = Math.ceil(l * 1.2), m = Math.ceil(hw * 1.2); if (l < .01) continue; const nx = -dz / l * hw / m, nz = dx / l * hw / m; for (let i = 0; i <= n; i++) for (let j = -m; j <= m; j++) { const u = Math.floor((ax + dx * i / n + nx * j - x0) / S), v = Math.floor((az + dz * i / n + nz * j - z0) / S); if (u >= 0 && v >= 0 && u < w && v < h) r[v * w + u] = e + 1; } } }
    this.o = { k: 0, e: -1, pave: 99 };
  }
  /** Buildings the map holds twice, or that lie wholly inside another: drawn together, their fronts would show through each other. One that is no more than a storey higher than its host is
   *  left out (they are returned); a taller one starts at the roof of its host (mh, its foot, is raised). ok(i): an ordinary building that stands on the ground. */
  hidden(h, mh, ok) {
    const out = new Set(), own = this.own, host = this.host, up = []; for (const [k, c] of this.over) { const p = Math.floor(k / 65536), q = k % 65536; for (const [a, b] of own[p] <= own[q] ? [[p, q], [q, p]] : [[q, p], [p, q]]) { if (c < .93 * own[a] || !ok(a - 1) || !ok(b - 1) || out.has(b - 1) || out.has(a - 1)) continue; if (h[a - 1] <= h[b - 1] + 3.4) { out.add(a - 1); host[a] = b; break; } if (own[a] < own[b]) { up.push([a, b]); break; } } }
    for (const [a, b] of up) if (!out.has(a - 1) && !out.has(b - 1) && h[b - 1] > 4 && !host[b]) { mh[a - 1] = Math.max(mh[a - 1], h[b - 1] - .1); host[a] = b; } this.lifted = up.length; const g = this.b, gone = new Uint16Array(65536); for (const a of out) { let b = host[a + 1]; for (let n = 0; out.has(b - 1) && n < 9; n++) b = host[b]; gone[a + 1] = b; host[a + 1] = 0; } if (out.size) for (let i = 0; i < g.length; i++) if (gone[g[i]]) g[i] = gone[g[i]]; this.over = this.own = null; return out;
  }
  /** One wall from (x1,z1) to (x2,z2) of building i, outside on its right. k: 0 shared with next door, 1 yard or alley, 2 street. e: street edge, pave: metres to the carriageway. */
  wall(i, x1, z1, x2, z2) {
    const o = this.o, dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz) || 1e-6, nx = dz / L, nz = -dx / L, n = L > 14 ? 5 : L > 4 ? 3 : 1, { w, h, b, r } = this, mine = this.host[i + 1] || -1, tall = this.H && this.H[i] > 30; let party = 0, best = 99, e = -1, open = 0;
    for (let q = 0; q < n; q++) { const t = (q + .5) / n, px = x1 + dx * t - this.x, pz = z1 + dz * t - this.z; let d = .9, hit = 0; for (; d < 23; d += d < 6 ? .8 : 1.1) { const u = Math.floor((px + nx * d) / S), v = Math.floor((pz + nz * d) / S); if (u < 0 || v < 0 || u >= w || v >= h) break; const a = v * w + u, c = b[a]; if (c && c !== mine && !(c === i + 1 && d < 2.6) && !(tall && this.H[c - 1] < this.H[i] * .6)) { hit = 1; break; } if (r[a]) { hit = 2; if (d < best) { best = d; e = r[a] - 1; } break; } } if (hit === 1 && d < 1.75) party++; else if (hit !== 2 && d > 13) open++; }
    o.e = e; o.pave = best; o.k = party * 2 > n ? 0 : e >= 0 ? 2 : open * 2 > n ? 2 : 1; return o;
  }
  street(e) { return e >= 0 && this.E[e * 8 + 2] ? this.names[this.E[e * 8 + 2] - 1] : ''; }
  rank(e) { return e >= 0 ? this.E[e * 8 + 3] : 9; }
}
/** What a wall looks out on, and the buildings to leave out. tall: towers look over their low neighbours. */
export function surveyed(pack, sp, skip, tall = false) {
  const [h, mh, lm, mat] = ['h', 'mh', 'lm', 'mat'].map(k => pack.get(k)), survey = new Survey(pack, sp, tall ? h : null); return { survey, twice: survey.hidden(h, mh, i => !skip?.has(i) && !lm[i] && mh[i] < 1 && mat[i] < 6) };
}
