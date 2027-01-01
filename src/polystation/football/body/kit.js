// Paints one picture per player: shirt, shorts, socks, shoes, face, hair. Placement comes from ATLAS and SPAN in rig.js.
import * as THREE from 'three';
import { ATLAS, SPAN } from './rig.js';

const SKIN = ['#f0c9a8', '#e0ac85', '#c98d63', '#a56a43', '#7c4a2d', '#553020'];
const HAIRS = ['#17120f', '#2b1c14', '#4a2f1d', '#7b5130', '#b88a4e', '#8d3d1f', '#9b9a98'];
const VIOLET = '#a58bff', DEEP = '#33305a', NIGHT = '#0d0c14';
// socks are the shirt's colour, the line on a shoe is the trim's unless it has a flash of its own
const KITS = [
  { shirt: '#f1efe8', panel: '#dcd8d2', trim: VIOLET, number: DEEP, shorts: '#ece9e2', shoe: '#2a2836', plate: true },
  { shirt: '#16151f', panel: '#1f1d2d', trim: VIOLET, number: '#e9e4ff', shorts: '#13121b', shoe: '#e6e3ee' },
];
const KEEPERS = [ // steel blue for light, warm grey-green for dark: neither can be taken for a shirt or for each other
  { shirt: '#5f7f9c', panel: '#4b667f', trim: '#e8eef4', number: '#f3f7fa', shorts: '#2c3b4a', shoe: '#20242c', glove: '#eef1f4', plate: true },
  { shirt: '#c5cf5a', panel: '#a7b046', trim: '#23251a', number: '#1a1b14', shorts: '#23251a', shoe: '#1d1d22', flash: '#c5cf5a', glove: '#22242a', plate: true },
];

const channels = (hex, f) => `rgb(${[1, 3, 5].map(i => Math.round(f(parseInt(hex.slice(i, i + 2), 16), i)))})`; // f: what becomes of red, green and blue, 0..255
const shade = (hex, k) => channels(hex, c => Math.min(255, c * k));
const blend = (a, b, t) => channels(a, (c, i) => c * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t);
const HAIRLINE = [[Math.PI, 1.632], [2.5, 1.645], [1.95, 1.7], [1.5, 1.722], [1.2, 1.706], [1.02, 1.72], [.86, 1.762], [.5, 1.779], [0, 1.782]]; // angle round the head, m up

export function paint({ team, keeper, number, skin, hair, style, beard, logo, seed }) {
  const c = document.createElement('canvas'); c.width = c.height = ATLAS.size; const g = c.getContext('2d'), kit = (keeper ? KEEPERS : KITS)[team], tone = SKIN[skin], hairTone = HAIRS[hair], flush = blend(tone, '#b3402c', skin < 3 ? .16 : .1), dark = team === 1 && !keeper, thread = dark ? '#fff' : '#000';
  const rect = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); }, faint = (alpha, f) => { g.globalAlpha = alpha; f(); g.globalAlpha = 1; };
  /** Fills a place in the picture and draws in it: f gets its size. */
  const area = (name, color, f) => { const [x, y, w, h] = ATLAS[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); if (color) rect(color, 0, 0, w, h); f?.(w, h); g.restore(); };
  const weave = (w, h) => faint(dark ? .05 : .035, () => { for (let y = 0; y < h; y += 4) rect(thread, 0, y, w, 1); for (let x = 0; x < w; x += 4) rect(thread, x, 0, 1, h); });
  /** Fills, or draws with a line that wide, a path through points placed by X and Y: each [x, y], or [bend x, bend y, x, y] for a curve. */
  const path = (color, wide, [X, Y], [x, y], ...rest) => {
    g.beginPath(); g.moveTo(X(x), Y(y)); for (const [a, b, c, d] of rest) if (c === undefined) g.lineTo(X(a), Y(b)); else g.quadraticCurveTo(X(a), Y(b), X(c), Y(d));
    if (wide) { g.strokeStyle = color; g.lineWidth = wide; g.stroke(); } else { g.fillStyle = color; g.fill(); }
  };

  // Shirt: side panels, a slanted chest seam in the trim colour, hem, collar and shoulder piping
  const X = z => 200 + z / SPAN.shirtZ * 200, Y = y => (SPAN.shirtY[1] - y) / (SPAN.shirtY[1] - SPAN.shirtY[0]) * 600, shirt = [X, Y];
  for (const name of ['front', 'back']) area(name, kit.shirt, (w, h) => {
    for (const m of [-1, 1]) { const seam = [[m * .15, 1.3], [m * .115, 1.08, m * .15, .8]]; path(kit.panel, 0, shirt, [m * .3, 1.36], ...seam, [m * .3, .8]); path(kit.trim, 5, shirt, [m * .19, 1.36], ...seam); }
    rect(kit.trim, 0, Y(.893), w, 7); rect(kit.trim, 0, 0, w, Y(1.522)); for (const m of [-1, 1]) path(kit.trim, 7, shirt, [m * .07, 1.5], [m * .2, 1.452]); weave(w, h);
  });
  area('front', '', () => { // the supplied logo, unaltered; the light shirt carries it on a near-black panel
    const W = 150, H = W * logo.height / logo.width, x = X(0) - W / 2, y = Y(1.365) - H / 2; if (kit.plate) { g.fillStyle = NIGHT; g.beginPath(); g.roundRect(x - 13, y - 11, W + 26, H + 22, 7); g.fill(); }
    g.imageSmoothingQuality = 'high'; g.drawImage(logo, x, y, W, H);
  });
  area('back', '', () => { Object.assign(g, { fillStyle: kit.number, strokeStyle: kit.trim, lineWidth: 8, lineJoin: 'round', textAlign: 'center', textBaseline: 'middle', font: '800 190px Oxanium, "Arial Narrow", Arial, sans-serif' }); g.strokeText(number, X(0), Y(1.25)); g.fillText(number, X(0), Y(1.25)); });
  for (const name of ['sleeveL', 'sleeveR']) area(name, kit.shirt, (w, h) => { rect(kit.trim, 0, h * .86, w, h * .07); rect(kit.panel, 0, h * .93, w, h); weave(w, h); });
  for (const name of ['shortsF', 'shortsB']) area(name, kit.shorts, (w, h) => { for (const x of [x => x * w, x => w - x * w]) path(kit.trim, 0, [x, y => y * h], [.17, .1], [.195, .1], [.06, .95], [.035, .95]); weave(w, h); });
  area('sock', kit.shirt, (w, h) => { rect(kit.trim, 0, h * .035, w, h * .045); rect(kit.trim, 0, h * .12, w, h * .03); faint(.07, () => { for (let x = 0; x < w; x += 6) rect(thread, x, h * .17, 2, h); }); });
  area('boot', kit.shoe, (w, h) => {
    const x = v => (v - SPAN.bootX[0]) / (SPAN.bootX[1] - SPAN.bootX[0]) * w, y = v => h - v / SPAN.bootY[1] * h; rect('#d9d6e0', 0, y(.0225), w, h); rect('#6f6b7c', 0, y(.006), w, h);
    g.lineCap = 'round'; path(kit.flash ?? kit.trim, 9, [x, y], [-.045, .052], [.02, .03, .085, .062]); rect(shade(kit.shoe, dark ? .8 : 1.5), 0, 0, w, y(.105));
  });

  // Skin, or a keeper's long sleeves and gloves
  area('leg', tone); area('arm', tone, (w, h) => { if (keeper) { rect(kit.shirt, 0, 0, w, h * .86); rect(kit.trim, 0, h * .8, w, h * .05); } });
  area('hand', keeper ? kit.glove : tone, (w, h) => { if (keeper) return rect(kit.trim, 0, 0, w, h * .16); const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(.4, tone); l.addColorStop(1, flush); rect(l, 0, 0, w, h); });
  area('head', tone, (w, h) => {
    const X = a => w * (.5 - a / (2 * Math.PI)), Y = y => (SPAN.headY[1] - y) / (SPAN.headY[1] - SPAN.headY[0]) * h, face = [X, Y], blob = (a, y, rx, ry, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(X(a), Y(y), rx, ry, 0, 0, 7); g.fill(); };
    const soft = (a, y, r, color, alpha) => { const q = g.createRadialGradient(X(a), Y(y), 0, X(a), Y(y), r); q.addColorStop(0, color); q.addColorStop(1, 'rgba(0,0,0,0)'); faint(alpha, () => rect(q, X(a) - r, Y(y) - r, 2 * r, 2 * r)); };
    for (const m of [-1, 1]) { soft(m * .52, 1.672, 34, flush, .55); soft(m * .36, 1.7, 24, shade(tone, .55), .5); soft(m * 1.55, 1.69, 34, flush, .5); } soft(0, 1.668, 18, flush, .5);
    g.filter = 'blur(3px)'; faint(/none|mohican/.test(style) ? .78 : 1, () => path(hairTone, 0, face, [Math.PI, SPAN.headY[1]], [-Math.PI, SPAN.headY[1]], ...HAIRLINE.map(([a, y]) => [-a, y]), ...HAIRLINE.toReversed()));
    g.filter = 'blur(5px)'; faint(beard * .5, () => path(hairTone, 0, face, [-1.36, 1.7], [-1.2, 1.645, -.55, 1.63], [-.4, 1.655, -.14, 1.657], [.14, 1.657], [.4, 1.655, .55, 1.63], [1.2, 1.645, 1.36, 1.7], [1.3, 1.6, .5, 1.588], [-.5, 1.588], [-1.3, 1.6, -1.36, 1.7])); g.filter = 'none'; // stubble: along the jaw, over the chin and lip
    for (const m of [-1, 1]) { // eyes, brows, nostrils
      const a = m * .347; blob(a, 1.7015, 10.5, 5.6, '#e9e2da'); blob(a, 1.7015, 4.9, 5.4, skin > 2 ? '#2a1a10' : ['#4b3420', '#54708a', '#5c6b3f'][seed % 3]); blob(a, 1.7015, 2.4, 2.6, '#090706'); faint(.9, () => blob(a + .022, 1.7035, 1.1, 1.1, '#fff'));
      g.strokeStyle = shade(tone, .32); g.lineWidth = 2.6; g.beginPath(); g.ellipse(X(a), Y(1.7005), 11.5, 7, 0, Math.PI * 1.04, Math.PI * 1.96); g.stroke();
      g.lineCap = 'round'; path(blend(hairTone, '#1b120d', .45), 5.4, face, [m * .17, 1.7195], [m * .36, 1.7295, m * .55, 1.7175]); faint(.7, () => blob(m * .1, 1.6635, 3, 2, shade(tone, .35)));
    }
    path(blend(tone, '#8e2f2c', .34), 0, face, [-.235, 1.6395], [-.07, 1.6495, 0, 1.6465], [.07, 1.6495, .235, 1.6395], [0, 1.624, -.235, 1.6395]); path(shade(tone, .3), 2, face, [-.24, 1.6392], [0, 1.6372, .24, 1.6392]); // lips
  });
  let s = seed * 7919 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  area('hair', hairTone, (w, h) => faint(.5, () => { for (let i = 0; i < 260; i++) rect(shade(hairTone, .6 + rnd() * .95), rnd() * w, rnd() * h, 1 + rnd() * 2, h * (.15 + rnd() * .5)); }));

  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
