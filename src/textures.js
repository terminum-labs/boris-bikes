// Use photographs when ready. If the town needs a surface first, draw its fallback
// and update the same textures when the photograph arrives.
import * as THREE from 'three';
import { drop, lettering, phone } from './lean.js';
import { hash, clamp, lerp } from './data.js';

const NS = 256, noise = new Float32Array(NS * NS);
{ // tiling value-noise fbm
  const rnd = new Float32Array(NS * NS).map((_, i) => hash(i, 7));
  const s = (x, y, f) => { // f cells across the tile
    const u = x / NS * f, v = y / NS * f, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const g = (p, q) => rnd[((q % f + f) % f) * NS + ((p % f + f) % f)];
    return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b);
  };
  for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) noise[y * NS + x] = s(x, y, 4) * .4 + s(x, y, 8) * .25 + s(x, y, 16) * .16 + s(x, y, 32) * .1 + s(x, y, 64) * .06 + s(x, y, 128) * .03;
}
const nz = (x, y) => { // bilinear, tiles every 256
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, g = (p, q) => noise[(q & 255) * NS + (p & 255)];
  return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b);
};

function finish(data, w, h, srgb, aniso = 8) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// heights 0 to 1 -> a normal map, with the height kept in alpha; tiles at the edges
function relief(H, size, bump) {
  const n = new Uint8Array(size * size * 4);
  const m = size - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H[y * size + ((x + 1) & m)] - H[y * size + ((x - 1) & m)]) * bump, dy = (H[((y + 1) & m) * size + x] - H[((y - 1) & m) * size + x]) * bump, l = 1 / Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    n[i] = (-dx * l * .5 + .5) * 255; n[i + 1] = (-dy * l * .5 + .5) * 255; n[i + 2] = (l * .5 + .5) * 255; n[i + 3] = clamp(H[y * size + x], 0, 1) * 255;
  }
  return n;
}
// fn(x, y, out) writes [r, g, b, a, height]; returns colour and normal maps
function surface(size, fn, bump = 2, srgb = true) {
  const c = new Uint8Array(size * size * 4), H = new Float32Array(size * size), o = [0, 0, 0, 1, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    o[3] = 1; fn(x, y, o); const i = (y * size + x) * 4;
    c[i] = clamp(o[0], 0, 1) * 255; c[i + 1] = clamp(o[1], 0, 1) * 255; c[i + 2] = clamp(o[2], 0, 1) * 255; c[i + 3] = clamp(o[3], 0, 1) * 255; H[y * size + x] = o[4];
  }
  return { map: finish(c, size, size, srgb), normal: finish(relief(H, size, bump), size, size, false) };
}

export function noiseTexture() { const d = new Uint8Array(NS * NS * 4); for (let i = 0; i < NS * NS; i++) { const x = i % NS, y = (i / NS) | 0; d[i * 4] = noise[i] * 255; d[i * 4 + 1] = nz(x + 71, y + 133) * 255; d[i * 4 + 2] = hash(i, 3) * 255; d[i * 4 + 3] = nz(x * 4, y * 4) * 255; } return finish(d, NS, NS, false, 4); }
export function makeTextures() {
  const ready = {};
  return {
    noise: noiseTexture(),
    photos: photographs(ready),
    // dressed stone, 0.9 x 0.4 m blocks. 3.6 m x 2.4 m
    get ashlar() { return ready.ashlar ??= surface(1024, (x, y, o) => {
      const bh = 1024 / 6, c = Math.floor(y / bh), u = (x + (c & 1) * 128) % 1024, k = Math.floor(u / 256), d = Math.min(u % 256, 256 - u % 256, y % bh, bh - y % bh), m = clamp((d - 1) / 2.2, 0, 1), h = hash(c * 17 + k, 9), g = nz(x * .7, y * .7), f = nz(x * 3, y * 3);
      const v = .47 + (h - .5) * .09 + (g - .5) * .2 + (f - .5) * .1; o[0] = v * lerp(.66, 1, m); o[1] = v * lerp(.65, 1, m); o[2] = v * lerp(.62, 1, m); o[3] = m; o[4] = m * .6 + f * .12;
    }, 2.4, false); },
    // hot rolled asphalt with pale chippings, 4 m
    get asphalt() { return ready.asphalt ??= surface(1024, (x, y, o) => {
      const s = hash(Math.floor(x / 3) + Math.floor(y / 3) * 341, 4), a = nz(x * 2.2, y * 2.2), b = nz(x * .25, y * .25), f = hash(x + y * 1024, 8), chip = s > .8 ? (s - .8) * .85 : 0;
      const v = .3 + (b - .5) * .1 + (a - .5) * .13 + (f - .5) * .07 + chip * .42; o[0] = v * 1.01; o[1] = v; o[2] = v * .985; o[4] = a * .5 + chip * 2 + f * .14;
    }, 2.6); },
    get grass() { return ready.grass ??= surface(512, (x, y, o) => {
      const a = nz(x * 2.1, y * 2.1), b = nz(x * .5, y * .5), f = hash(x + y * 512, 6), leaf = hash(Math.floor(x / 5) + Math.floor(y / 4) * 103, 77) > .988 ? 1 : 0, v = .5 + (a - .5) * .7 + (f - .5) * .5;
      o[0] = lerp(.17, .27, b) * (v + .45); o[1] = lerp(.27, .33, b) * (v + .45); o[2] = .1 * (v + .4); if (leaf) { o[0] = .5; o[1] = .33; o[2] = .12; } o[4] = a * .6 + f * .4;
    }, 1.6); },
    get gravel() { return ready.gravel ??= surface(512, (x, y, o) => {
      const s = hash(Math.floor(x / 4 + nz(x, y)) + Math.floor(y / 4) * 131, 14), a = nz(x, y), v = .5 + (s - .5) * .22 + (a - .5) * .22; o[0] = v; o[1] = v * .9; o[2] = v * .73; o[4] = s * .5 + a * .3;
    }, 2); },
    water: surface(512, (x, y, o) => { o[0] = o[1] = o[2] = .5; o[4] = nz(x * .5, y * .5) * .7 + nz(x * 1.5 + 90, y * 1.5) * .25 + nz(x * 4, y * 4 + 31) * .08; }, 9),
  };
}

// ---- photographs. Each surface has a colour picture and a height picture.
// They keep the size in metres, mean brightness and channels of the drawings, so no shader needs to know. The number is the depth of the relief.
const PHOTOS = [['asphalt', 1.42], ['ashlar', 2.07], ['grass', 1.51], ['gravel', 2.5]];
async function pixels(name) { // RGBA bytes, bottom row first as in the drawings
  const r = await fetch(`./data/${name}.webp`); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const b = await createImageBitmap(await r.blob()), w = b.width, c = document.createElement('canvas'); c.width = c.height = w;
  const g = c.getContext('2d', { willReadFrequently: true }); g.translate(0, w); g.scale(1, -1); g.drawImage(b, 0, 0, w, w); b.close(); return { d: g.getImageData(0, 0, w, w).data, w };
}
function swap(t, data, w) { if (t.image.width !== w) t.dispose(); t.image = { data, width: w, height: w }; t.needsUpdate = true; drop(t); }
async function photographs(T) {
  if (typeof createImageBitmap !== 'function') return;
  const got = PHOTOS.map(([k]) => { const p = Promise.all([pixels('tx-' + k), pixels(`tx-${k}-h`)]); p.catch(() => {}); return p; });
  for (let i = 0; i < PHOTOS.length; i++) try { // one at a time, so that a late arrival costs no visible pause
    const [k, bump] = PHOTOS[i], [col, hgt] = await got[i], w = col.w, c = new Uint8Array(col.d.buffer), H = new Float32Array(w * w); if (hgt.w !== w) throw new Error(k + ': sizes differ');
    for (let q = 0; q < H.length; q++) H[q] = hgt.d[q * 4] / 255;
    const n = relief(H, w, bump);
    if (T[k]) {
      swap(T[k].map, c, w);
      swap(T[k].normal, n, w);
    } else {
      T[k] = { map: drop(finish(c, w, w, k !== 'ashlar')), normal: drop(finish(n, w, w, false)) };
    }
    await new Promise(f => setTimeout(f, 40));
  } catch (e) { console.warn('Keeping the drawn surface:', e.message); }
}

// ---- lettering: shop fascias and pub names. 8 columns x 106 rows of 512 x 48, room for every name on the map
const TRADES = ['Books', 'Bakery', 'Tailor', 'Flowers', 'Coffee', 'Fishmonger', 'Umbrellas', 'Hatter', 'Chemist', 'Cheese', 'Records', 'Stationers', 'Barber', 'Wine Merchant', 'Greengrocer', 'Antiques', 'Tea Rooms', 'Shoe Repairs', 'Newsagent', 'Butcher', 'Pie & Mash', 'Fish & Chips', 'Ironmonger', 'Opticians', 'Curry House', 'Noodle Bar', 'Sandwiches', 'Dry Cleaners', 'Framing', 'Luggage', 'Prints & Maps', 'Watchmaker', 'Bicycles', 'Theatre Tickets', 'Toys', 'Music', 'Haberdasher', 'Estate Agents', 'Travel', 'Gallery'];
const SUR = ['Hartley', 'Pemberton', 'Okafor', 'Marlowe', 'Singh', 'Ashdown', 'Kaur', 'Whitlock', 'Rahman', 'Bellamy', 'Dunmore', 'Castell', 'Yilmaz', 'Fenwick', 'Adeyemi', 'Prewett', 'Tolliver', 'Chaudhry', 'Larkin', 'Wren', 'Abbott', 'Mistry', 'Greaves', 'Osei', 'Penrose', 'Quill', 'Rossi', 'Sandhu', 'Thackray', 'Underhill', 'Vane', 'Corrigan', 'Zeller', 'Hargreave', 'Nwosu', 'Ibbotson', 'Jessop', 'Khan', 'Lovelace', 'Malik', 'Norrington', 'Demir', 'Pike', 'Rook'];
export const SIGN = { cols: 8, rows: 106, shops: 200 };
/** The names in one piece of the map, and the sheet they are written on: only as many rows as they take. */
export function makeSigns(names) {
  const max = SIGN.cols * SIGN.rows - SIGN.shops, pubs = names.slice(0, max), h = Math.ceil((SIGN.shops + pubs.length) / SIGN.cols) * 48, c = document.createElement('canvas'), k = phone ? .75 : 1; /* iPhones and iPads allow a canvas 16.8 million pixels, older phones 4096 a side */ c.width = 4096 * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k); g.fillStyle = '#000'; g.fillRect(0, 0, 4096, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const put = (i, s, f) => { g.font = f; const x = (i % 8) * 512, y = Math.floor(i / 8) * 48; const w = g.measureText(s).width; g.save(); g.translate(x + 256, y + 25); if (w > 480) g.scale(480 / w, 1); g.fillText(s, 0, 0); g.restore(); };
  const F = ['600 37px Georgia, serif', '700 33px "Gill Sans", "Gill Sans Nova", Optima, sans-serif', '500 36px Baskerville, Georgia, serif', '700 31px "Helvetica Neue", Arial, sans-serif', 'italic 600 37px Georgia, serif'];
  for (let i = 0; i < SIGN.shops; i++) { const t = TRADES[i % TRADES.length], s = SUR[Math.floor(hash(i, 51) * SUR.length)], k = hash(i, 52); let n = k < .34 ? `${s} ${t}` : k < .55 ? `${s} & ${SUR[Math.floor(hash(i, 53) * SUR.length)]}` : k < .8 ? t : `${s}’s`; const f = Math.floor(hash(i, 54) * F.length); if (f === 1 || f === 3) n = n.toUpperCase(); put(i, n, F[f]); }
  pubs.forEach((p, i) => put(SIGN.shops + i, p, i % 3 ? F[0] : F[2]));
  const t = lettering(c); t.flipY = false; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.format = THREE.RedFormat; return { tex: t, pubs };
}

// ---- close-up detail for every material in kit.js. One tile of 512: slopes of a fine grain in red and green, slopes of rain beads in blue and alpha
export function detailTexture() {
  const N = 512, m = N - 1, G = new Float32Array(N * N), B = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) G[y * N + x] = nz(x * 1.5, y * 1.5) * .9 + nz(x * 4 + 40, y * 4 + 9) * .5 + hash(x, y + 900) * .16;
  for (let i = 0; i < 900; i++) { // drops of all sizes, a few of them run together
    const X = hash(i, 61) * N, Y = hash(i, 62) * N, r = 2 + hash(i, 63) ** 6 * 9, s = .8 + hash(i, 64) * .5, R = Math.ceil(r * 1.4); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const q = 1 - (x * x * s + y * y / s) / (r * r); if (q > 0) { const k = ((Y + y) & m) * N + ((X + x) & m); B[k] = Math.max(B[k], Math.sqrt(q) * r * .5); } } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (A, k) => [clamp((A[y * N + ((x + 1) & m)] - A[y * N + ((x - 1) & m)]) * k * .5 + .5, 0, 1) * 255, clamp((A[((y + 1) & m) * N + x] - A[((y - 1) & m) * N + x]) * k * .5 + .5, 0, 1) * 255], i = (y * N + x) * 4; [d[i], d[i + 1]] = g(G, 5); [d[i + 2], d[i + 3]] = g(B, .8); }
  return finish(d, N, N, false, 4);
}
/** The far side of the street as shiny things see it: 64 m of house fronts, 20 m tall. Alpha: 0 sky, half wall, full a window that is lit at night. */
export function streetTexture() {
  const W = 1024, H = 320, px = W / 64, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d', { willReadFrequently: true }); }, a = mk(), b = mk(); a.fillStyle = '#9d9686'; a.fillRect(0, 0, W, H); b.fillStyle = '#000'; b.fillRect(0, 0, W, H);
  const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x * px, H - (y + h) * px, w * px, h * px); }; let x = 0, i = 0;
  while (x < 64) { // one house after another: tone, floors, windows, shop, cornice, roof
    const r = k => hash(i, 700 + k), w = Math.min(6 + r(1) * 7, 64 - x) < 5 ? 64 - x : Math.min(6 + r(1) * 7, 64 - x), h = 11.5 + r(2) * 7, tone = ['#b9b1a0', '#8f6a50', '#a89a78', '#c9c4b6', '#7b5140', '#9a917e', '#b0885c', '#d2cdbf'][i % 8]; rect(a, tone, x, 0, w, H / px); rect(b, '#808080', x, 0, w, h); rect(a, '#6b665c', x, h - 1.1, w, .35); rect(a, '#3d4248', x, h - .75, w, 6);
    const n = Math.max(2, Math.round(w / 2.4)), ww = w / n; for (let f = 0; f < 4; f++) for (let j = 0; j < n; j++) { const X = x + (j + .29) * ww, Y = 4.7 + f * 2.75, hh = 1.9 - f * .16; if (Y + hh > h - 1.2) continue; rect(a, '#e4e0d4', X - .1, Y - .12, ww * .42 + .2, hh + .24); rect(a, r(20 + f * 9 + j) > .5 ? '#2b3138' : '#414c57', X, Y, ww * .42, hh); rect(a, '#cfcabd', X, Y + hh * .48, ww * .42, .07); if (r(60 + f * 9 + j) > .62) rect(b, '#fff', X, Y, ww * .42, hh); }
    rect(a, ['#1f2a26', '#2a1b1c', '#1c2431', '#34302a', '#222'][i % 5], x + .15, 0, w - .3, 3.9); rect(a, '#b3a68a', x + .8, 3.15, w - 1.6, .45); rect(a, '#59574f', x + .7, .7, w * .56, 2.1); rect(b, '#fff', x + .7, .7, w * .56, 2.1); rect(b, '#c8c8c8', x + .8, 3.15, w - 1.6, .45); rect(a, '#777', x + w * .72, .1, 1, 2.3);
    if (r(5) > .55) rect(b, '#808080', x + w * .3, h, 1.3, 1.5); x += w; i++;
  }
  for (let k = 0; k < 6; k++) { const X = 4 + k * 10.6, c = ['#20242a', '#8d9296', '#44181a', '#d8d8d4', '#26384f', '#15171a'][k]; rect(a, c, X, .45, 4.2, .5); rect(a, '#20262b', X + .9, .95, 2.3, .5); rect(a, '#0c0d0e', X, .1, 4.2, .35); rect(b, '#808080', X, 0, 4.2, 1.5); } // parked cars
  const A = a.getImageData(0, 0, W, H).data, B = b.getImageData(0, 0, W, H).data, d = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, q = ((H - 1 - y) * W + x) * 4, n = .88 + noise[(y & 255) * NS + (x & 255)] * .24; d[o] = Math.min(255, A[q] * n); d[o + 1] = Math.min(255, A[q + 1] * n); d[o + 2] = Math.min(255, A[q + 2] * n); d[o + 3] = B[q]; }
  const t = finish(d, W, H, true, 4); t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
