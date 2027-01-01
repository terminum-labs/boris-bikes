// What the light needs to know about each painted layer, worked out from its own height and glaze: slope, roughness and shade (and metal, in the alpha of the colour layers).
// One picture per layer, the plain signs left out: r, g slope along u and v (128 is flat), b roughness, a how open the spot is. The small copies are made here as well:
// where a small copy smooths bumps away it turns them into roughness, so far-off embossing neither glitters nor goes flat like glass.
import { N, LAY, R, NZ, cl, blur, cv } from './textures.js';
export const MAPS = 7, CHAIN = Array.from({ length: 11 }, (_, i) => N >> i), SIZE = CHAIN.reduce((a, n) => a + n * n * 4, 0); // layers, the sizes of the copies, bytes a layer takes
/** Scanned surfaces. <name>_albedo.jpg, <name>_normal.jpg (OpenGL, green up) and <name>_arm.jpg (shade, roughness, metal) are in public/data/pub-pbr/: layer, box, 1 for only the grain, laid over the painted shape, whose files.
 * They must tile and be square, or as wide for their height as the box. Grain runs up the picture for wood, across it for boards. Each is brought to the painted layer's own average colour and roughness, so the room keeps its tones; one that does not load leaves its plain colour. */
const SLOT = { wood: [LAY.WOOD, [0, 0, N, N]], boards: [LAY.MISC, R.oak], leather: [LAY.MISC, R.leather, 1], hide: [LAY.MISC, R.hide, 1, 'leather'], brick: [LAY.MISC, R.brick] };
const STEEP = [1, 2, 2, 2, 2, 1, 2], BUMP = [.1, .4, 1, .84, .32, .06, .6], RUB = [.45, 1, 1, 1, 1, 1, 1]; // steepness kept in the picture; the usual bump and roughness share of what wears it (M in room.js)
const inside = (r, x, y) => x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];
/** Roughness, 0 to 1, of a spot: x, y, height, noise. */
const ROUGH = [
  () => .59, // varnish
  (x, y, h, n) => .11 + (1 - h / 255) * .1 + (n - .5) * .06, // red lacquer on embossed paper, a little duller in the hollows
  (x, y, h, n) => { const u = x & 255, v = y & 255; return Math.min(u, v, 255 - u, 255 - v) < 2 ? .88 : .15 + (n - .5) * .14 + (1 - h / 255) * .05; }, // majolica glaze and its joints
  (x, y, h, n) => .17 + (n - .5) * .16 + (1 - h / 255) * .12,
  (x, y, h, n) => { const u = (x + ((y >> 7) & 1) * 64) & 127, v = y & 127; return Math.min(u, v, 127 - u, 127 - v) < 1.5 ? .88 : .12 + (n - .5) * .14; },
  (x, y, h, n) => h <= 101 ? .88 : .47 + (n - .5) * .5, // unglazed floor tiles, walked smooth here and there
  (x, y, h, n) => { if (y < 256) return .53; if (inside(R.leather, x, y)) return .56 - h / 255 * .36 + (n - .5) * .12; if (inside(R.brick, x, y)) return .885; if (inside(R.granite, x, y)) return .2 + (n - .5) * .12; if (inside(R.tray, x, y)) return .34 + (n - .5) * .3; if (inside(R.hide, x, y)) return .5 + (n - .5) * .2; if (inside(R.mosaic, x, y)) return .42 + (n - .5) * .3; return .5; },
];
/** Gilt letters and scrolls are metal: how golden a dot is. Only where gold is painted. */
function gilt(px, L, r) { const o = L * N * N * 4; for (let y = r[1]; y < r[1] + r[3]; y++) for (let x = r[0]; x < r[0] + r[2]; x++) { const j = o + (y * N + x) * 4, a = px[j], c = px[j + 2]; px[j + 3] = cl((a - c - 60) * 4) * (a > 120 ? .7 : 0); } }
/** The painted leather is flat between its creases. Stuffed pads are round, and that is what gives each one its own soft highlight. */
function pads(h) { const [x0, y0, w, H] = R.leather; for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const a = (x + y) / 256, b = (x - y) / 256 + 8, p = 1 - 2 * Math.abs(a - Math.round(a)), q = 1 - 2 * Math.abs(b - Math.round(b)); h[(y0 + y) * N + x0 + x] += 240 * (1 - p * p) * (1 - q * q); } }

/** Reads one picture of a scanned set at the size of its box. */
async function read(url, w, h) { const q = await fetch(url); if (!q.ok) throw new Error(url + ' ' + q.status); const im = await createImageBitmap(await q.blob(), { colorSpaceConversion: 'none' }), [, g] = cv(w, h); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, im.height * w / im.width); im.close(); return g.getImageData(0, 0, w, h).data; }
/** Lays a scanned set over its box of the painted layers. f: slope (float, two a dot), m: roughness and shade. */
async function scan(name, base, px, f, m) {
  const [L, [x0, y0, w, h], over, from = name] = SLOT[name], [al, no, ar] = await Promise.all(['albedo', 'normal', 'arm'].map(k => read(`${base}${from}_${k}.jpg`, w, h))), o = L * N * N * 4, was = [0, 0, 0, 0], is = [0, 0, 0, 0], n = w * h, at = i => (y0 + (i / w | 0)) * N + x0 + i % w;
  for (let i = 0; i < n; i++) { const j = at(i); for (let c = 0; c < 3; c++) { was[c] += px[o + j * 4 + c]; is[c] += al[i * 4 + c]; } was[3] += m[j * 2]; is[3] += ar[i * 4 + 1]; }
  if (over) { const q = is.map(v => n / Math.max(1, v)); for (let i = 0; i < n; i++) { const j = at(i), a = o + j * 4, k = (al[i * 4] * q[0] + al[i * 4 + 1] * q[1] + al[i * 4 + 2] * q[2]) / 3, z = Math.max(.2, no[i * 4 + 2] / 127.5 - 1); for (let c = 0; c < 3; c++) px[a + c] = cl(px[a + c] * (1 + (k - 1) * .4)); f[j * 2] -= (no[i * 4] / 127.5 - 1) / z / BUMP[L] * .45; f[j * 2 + 1] += (no[i * 4 + 1] / 127.5 - 1) / z / BUMP[L] * .45; m[j * 2] = cl(m[j * 2] * ar[i * 4 + 1] * q[3]); m[j * 2 + 1] = m[j * 2 + 1] * ar[i * 4] / 255; } return; }
  const k = was.map((v, i) => v / Math.max(1, is[i])); for (let i = 0; i < n; i++) { const j = at(i), q = o + j * 4; for (let c = 0; c < 3; c++) px[q + c] = cl(al[i * 4 + c] * k[c]); px[q + 3] = ar[i * 4 + 2];
    const z = Math.max(.2, no[i * 4 + 2] / 127.5 - 1); f[j * 2] = -(no[i * 4] / 127.5 - 1) / z / BUMP[L]; f[j * 2 + 1] = (no[i * 4 + 1] / 127.5 - 1) / z / BUMP[L]; m[j * 2] = cl(ar[i * 4 + 1] * k[3]); m[j * 2 + 1] = ar[i * 4]; }
}
/** All the maps, and the height in the alpha of the colour layers swapped for metal. base: where scanned sets are kept. */
export async function maps(px, base) {
  const out = new Uint8Array(MAPS * SIZE), w = N - 1;
  for (let L = 0; L < MAPS; L++) {
    const o = L * N * N * 4, h = new Float32Array(N * N), f = new Float32Array(N * N * 2), m = new Uint8Array(N * N * 2), k = 16.8 / 255 / STEEP[L], rough = ROUGH[L]; for (let i = 0; i < h.length; i++) h[i] = px[o + i * 4 + 3]; const low = L ? blur(h.slice(), 9) : h, e = L === LAY.MISC ? h.slice() : h; if (e !== h) pads(e);
    for (let y = 0, i = 0; y < N; y++) { const up = ((y + 1) & w) * N, dn = ((y - 1) & w) * N, a = y * N; for (let x = 0; x < N; x++, i++) { f[i * 2] = (e[a + ((x + 1) & w)] - e[a + ((x - 1) & w)]) * k; f[i * 2 + 1] = (e[up + x] - e[dn + x]) * k; m[i * 2] = cl(rough(x, y, h[i], NZ[i]) * 255); m[i * 2 + 1] = cl(255 - Math.max(0, low[i] - h[i]) * 2.4); px[o + i * 4 + 3] = 0; } }
    for (const s in SLOT) if (SLOT[s][0] === L) try { await scan(s, base, px, f, m); } catch (e) { console.warn('pub: painted instead of scanned', s, e.message || e); }
    // full size, then each copy from the one before: slope averaged, and what the averaging loses added to the roughness
    let n = N, p = L * SIZE, A = new Float32Array(N * N * 5); const b2 = BUMP[L] ** 2, rub = RUB[L];
    for (let i = 0; i < N * N; i++) { const x = Math.max(-1, Math.min(1, f[i * 2])), y = Math.max(-1, Math.min(1, f[i * 2 + 1])); A[i * 5] = x; A[i * 5 + 1] = y; A[i * 5 + 2] = x * x + y * y; A[i * 5 + 3] = (m[i * 2] / 255 * rub) ** 4; A[i * 5 + 4] = m[i * 2 + 1]; }
    for (;;) {
      for (let i = 0; i < n * n; i++) { const j = i * 5, x = A[j], y = A[j + 1], v = Math.max(0, A[j + 2] - x * x - y * y) * b2; out[p++] = Math.round(128 + x * 127); out[p++] = Math.round(128 + y * 127); out[p++] = Math.min(255, Math.sqrt(Math.sqrt(A[j + 3] + v)) / rub * 255 + .5); out[p++] = A[j + 4] + .5; }
      if (n === 1) break; const q = n >> 1, B = new Float32Array(q * q * 5); for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) { const a = (y * 2 * n + x * 2) * 5, c = a + n * 5, d = (y * q + x) * 5; for (let e = 0; e < 5; e++) B[d + e] = (A[a + e] + A[a + 5 + e] + A[c + e] + A[c + 5 + e]) * .25; } A = B; n = q;
    }
  }
  for (let L = MAPS; L * N * N * 4 < px.length; L++) for (let i = L * N * N * 4 + 3, e = i + N * N * 4; i < e; i += 4) px[i] = 0;
  gilt(px, LAY.SIGN, R.doorL); gilt(px, LAY.SIGN2, R.gilt); return out;
}
