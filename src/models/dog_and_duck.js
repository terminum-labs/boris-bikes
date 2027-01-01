// The Dog and Duck, 18 Bateman Street, Soho: a narrow corner pub of 1897. Three bays face Bateman Street (south), one faces Frith Street (east).
// Drawn in wall frames: x to the viewer's right, y up, z out towards the viewer. BATE is the long side, FRITH the short end; both start at their left edge.
import { U } from '../data.js';
import { dot, oval, slab, turned } from '../polystation/pub/room/pen.js';
export const meta = {
  id: 'dog_and_duck', name: 'The Dog and Duck',
  about: 'Built in 1897 on a corner of Soho. A carved dog and duck look down from the wall, and a mosaic of them lies at the Frith Street door.',
  kind: 'landmark', at: [51.5139987, -0.1319615], replaces: [12227],
};
const W = 10.957, F = 3.716, UB = [.8944, -.4472], UF = [-.4036, -.9149], CORNER = [5.9, -.7], DX = 2.52;      // DX: middle of the main door along Frith Street
/** The main door, on Frith Street: middle of the doorway at the wall face, and the way out. */
export const DOOR = { x: +(CORNER[0] + UF[0] * DX).toFixed(3), z: +(CORNER[1] + UF[1] * DX).toFixed(3), out: [.9149, -.4036] };
/** The two fronts for whoever lights the pavement: left end, way along, way out, length; and each lit opening from x0 to x1, how far out its light lands (a sill holds it back), strength and panes. */
export const FRONTS = [
  { at: [-3.9, 4.2], along: UB, out: [-UB[1], UB[0]], len: W, lit: [{ x0: .3, x1: 1.95, sill: .55, k: .9, panes: 2 }, { x0: 2.05, x1: 3.12, sill: .3, k: .75, panes: 1 }, { x0: 3.5, x1: 5.1, sill: .55, k: .9, panes: 2 }, { x0: 5.2, x1: 6.27, sill: .3, k: .75, panes: 1 }, { x0: 6.65, x1: 10.25, sill: .55, k: .9, panes: 4 }] },
  { at: CORNER, along: UF, out: [-UF[1], UF[0]], len: F, lit: [{ x0: .62, x1: 1.68, sill: .5, k: .8, panes: 1 }, { x0: DX - .74, x1: DX + .74, sill: .12, k: 1.7, panes: 2 }] },
];

const BUFF = 0xdec698, CREAM = 0xd8cfb6, WHITE = 0xe2ddcf, RED = 0x9c4a38, BLACK = 0x101214, INK = 0x1a1c20, GRANITE = 0x3b3630, IRON = 0x111315, GILT = 0xc99a3c, TILE = [0x55302a, 0x5d352d, 0x4d2b25], LEAD = 0x7d8488;
const SERIF = "Georgia, 'Times New Roman', serif", SANS = "Cabin, 'Gill Sans', 'Trebuchet MS', sans-serif";

// ---------- sheet 1: rooms behind glass. Dim by day, warm at night
const LIT = [2048, 1024], R_ROOM = [0, 0, 640, 500], R_CURT = [650, 0, 640, 500], R_LEAD = [1300, 0, 360, 500], R_GLASS = [1670, 0, 370, 500], R_BAR = [0, 512, 2048, 512], TR = .64;       // TR: height of the transom in a window
function drawLit(c) {
  slab(c, '#20140c', 0, 0, 2048, 1024);
  const glow = (x, y, r, a = 1) => { const g = c.createRadialGradient(x, y, 2, x, y, r); g.addColorStop(0, `rgba(255,236,180,${a})`); g.addColorStop(.25, `rgba(255,190,96,${a * .6})`); g.addColorStop(1, 'rgba(255,150,50,0)'); slab(c, g, x - r, y - r, r * 2, r * 2); };
  const clip = ([x, y, w, h], f) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); f(w, h); c.restore(); };
  const leads = (w, y0, y1, nx, ny, cols) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { slab(c, cols[(i * 7 + j * 5 + i * j) % cols.length], i * w / nx, y0 + j * (y1 - y0) / ny, w / nx + 1, (y1 - y0) / ny + 1); } c.strokeStyle = '#17120e'; c.lineWidth = 4; for (let i = 0; i <= nx; i++) { c.beginPath(); c.moveTo(i * w / nx, y0); c.lineTo(i * w / nx, y1); c.stroke(); } for (let j = 0; j <= ny; j++) { const y = y0 + j * (y1 - y0) / ny; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } };
  const TINTS = ['rgba(214,150,70,.92)', 'rgba(166,110,66,.92)', 'rgba(196,170,96,.92)', 'rgba(104,122,84,.92)', 'rgba(222,178,104,.92)', 'rgba(140,84,56,.92)'];
  // the dining room upstairs
  clip(R_ROOM, (w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d79a52'); g.addColorStop(.6, '#9a5a2c'); g.addColorStop(1, '#4a2614'); slab(c, g, 0, 0, w, h); slab(c, '#6b2f1e', 0, 330, w, 170); slab(c, '#3a1d10', 0, 322, w, 10);
    for (const x of [120, 440]) { slab(c, '#2a1a10', x, 210, 90, 100); slab(c, '#c9a15c', x + 10, 220, 70, 80); slab(c, '#5a4a32', x + 20, 250, 50, 40); } for (const x of [90, 320, 560]) { slab(c, '#1c120a', x - 1, 170, 3, 60); glow(x, 244, 130); c.fillStyle = '#fff0c8'; dot(c, x, 244, 15); }
    for (const x of [200, 470]) { c.fillStyle = '#1d110a'; oval(c, x, 440, 34, 42, 0); c.fillRect(x - 58, 470, 116, 40); } leads(w, 0, h * (1 - TR), 8, 4, TINTS); });
  // a room with its curtains half drawn
  clip(R_CURT, (w, h) => { slab(c, '#8c5a30', 0, 0, w, h); glow(w / 2, 230, 260, .9); for (let i = 0; i < 64; i++) { const x = i * 10, u = Math.abs(x / w - .5) * 2; if (u > .42 + .1 * Math.sin(i * .2)) { slab(c, i % 3 ? '#7c3424' : '#94452d', x, 0, 10, h); } } leads(w, 0, h * (1 - TR), 8, 4, TINTS); });
  // stone-mullioned window: small leaded panes all the way down
  clip(R_LEAD, (w, h) => { slab(c, '#b5752f', 0, 0, w, h); leads(w, 0, h, 12, 14, ['#b98040', '#a56a34', '#c4924f', '#9a7040', '#b0783a']); });
  // cut and frosted glass in the doors, with a border
  clip(R_GLASS, (w, h) => { const g = c.createRadialGradient(w / 2, h * .42, 20, w / 2, h * .42, 330); g.addColorStop(0, '#ffe3a0'); g.addColorStop(1, '#c9853c'); slab(c, g, 0, 0, w, h); c.strokeStyle = '#8a5524'; c.lineWidth = 9; c.strokeRect(24, 24, w - 48, h - 48); c.lineWidth = 4; c.strokeRect(42, 42, w - 84, h - 84); c.strokeStyle = 'rgba(255,246,214,.9)'; c.lineWidth = 5; for (let i = 0; i < 12; i++) { turned(c, w / 2, h / 2, i * Math.PI / 6, () => { c.beginPath(); c.ellipse(0, -62, 15, 48, 0, 0, 7); c.stroke(); }); } dot(c, w / 2, h / 2, 120, 'stroke'); });
  slab(c, 'rgba(14,9,6,.42)', 0, 0, 1660, 500); slab(c, 'rgba(40,20,8,.3)', 1670, 0, 370, 500);        // upstairs is quieter than the bar
  // the bar: glazed tiles, tall mirrors in dark frames, bottles, pumps, lamps and a few regulars
  clip(R_BAR, (w, h) => { slab(c, '#7a4a22', 0, 0, w, h); for (let i = 0; i < 64; i++) for (let j = 0; j < 12; j++) { slab(c, ['#b98a48', '#a9793c', '#c4964f', '#8a8048', '#b07c3a'][(i * 3 + j * 7 + i * j) % 5], i * 32 + 1, j * 30 + 1, 30, 28); } slab(c, '#5a2417', 0, 118, w, 12); c.fillRect(0, 372, w, 140); slab(c, '#2d150b', 0, 362, w, 14);
    for (let i = 0; i < 6; i++) { const x = 90 + i * 340; slab(c, '#28130a', x, 60, 170, 296); slab(c, '#d8b270', x + 14, 74, 142, 268); slab(c, 'rgba(120,70,30,.5)', x + 30, 200, 110, 142); c.strokeStyle = '#f0d9a0'; c.lineWidth = 3; c.strokeRect(x + 22, 82, 126, 252); }
    for (const x0 of [285, 965, 1650]) for (let s = 0; s < 2; s++) { slab(c, '#2d180c', x0, 236 + s * 84, 130, 10); for (let i = 0; i < 9; i++) { const b = 38 + (i * 37 + s * 11) % 24; slab(c, ['#7d9a4c', '#c98f35', '#e0c27a', '#6a2a1a', '#a9b8a4'][(i * 3 + s) % 5], x0 + 5 + i * 14, 236 + s * 84 - b, 10, b); c.fillRect(x0 + 8 + i * 14, 236 + s * 84 - b - 12, 4, 14); } }
    [210, 620, 760, 1180, 1500, 1900].forEach((x, i) => { c.fillStyle = ['#1b1512', '#2b1a16', '#20242c'][i % 3]; oval(c, x, 300, 24, 30, 0); c.beginPath(); c.moveTo(x - 58, 512); c.quadraticCurveTo(x - 56, 336, x, 334); c.quadraticCurveTo(x + 56, 336, x + 58, 512); c.fill(); });
    for (let i = 0; i < 9; i++) { const x = 60 + i * 240; slab(c, '#20120a', x - 1, 0, 3, 90); glow(x, 112, 170); c.fillStyle = '#fff4d2'; dot(c, x, 112, 20); } });
}

// ---------- the dog and the duck, for signs and mosaic: about 200 wide, 150 tall, middle at 0,0
function dog(c, a, b) {
  c.fillStyle = a; c.beginPath(); c.moveTo(-78, 60); c.quadraticCurveTo(-92, 10, -56, -4); c.quadraticCurveTo(-52, -30, -40, -44); c.quadraticCurveTo(-26, -62, -6, -48); c.lineTo(22, -40); c.quadraticCurveTo(26, -28, 6, -26); c.quadraticCurveTo(-4, -22, -4, -8); c.quadraticCurveTo(8, 14, 2, 34); c.lineTo(10, 58); c.lineTo(28, 62); c.lineTo(28, 70); c.lineTo(-80, 70); c.fill();
  c.beginPath(); c.moveTo(-74, 58); c.quadraticCurveTo(-116, 46, -104, 4); c.quadraticCurveTo(-98, 34, -68, 40); c.fill(); c.fillStyle = b; oval(c, -34, -28, 11, 23, .35); dot(c, -9, -39, 3.4); c.strokeStyle = b; c.lineWidth = 3; c.beginPath(); c.moveTo(-46, 66); c.quadraticCurveTo(-70, 30, -38, 20); c.stroke(); c.beginPath(); c.moveTo(-14, 0); c.lineTo(-10, 58); c.stroke();
}
function duck(c, a, b) { c.fillStyle = a; c.beginPath(); c.moveTo(-52, 6); c.quadraticCurveTo(-20, -8, 14, -4); c.quadraticCurveTo(30, -14, 44, -8); c.lineTo(62, -4); c.lineTo(44, 2); c.quadraticCurveTo(26, 18, -16, 14); c.fill(); c.beginPath(); c.moveTo(-14, 0); c.quadraticCurveTo(-26, -44, -46, -54); c.quadraticCurveTo(0, -50, 14, -2); c.fill(); c.fillStyle = b; c.beginPath(); c.moveTo(-6, 4); c.quadraticCurveTo(-6, 34, -30, 44); c.quadraticCurveTo(12, 36, 14, 6); c.fill(); }

// ---------- sheet 2: gilt lettering, awnings and the hanging signs, lit a little at night
const SIGN = [2048, 1024], F_DOG = [0, 0, 800, 160], F_HOTEL = [810, 0, 800, 160], F_WINE = [0, 170, 1120, 160], V_DOG = [1130, 170, 900, 100], CREST = [0, 340, 900, 520], HANG = [1000, 340, 620, 680], PLAIN = [1700, 400, 40, 40];
function drawSign(c) {
  slab(c, '#121316', 0, 0, 2048, 1024); c.textBaseline = 'middle';
  // big capitals with AND written small, cut into the granite and gilded
  const line = (r, words, big, small, font, col, edge) => { const [x, y, w, h] = r; c.save(); c.translate(x, y); let W = 0; const m = words.map(([t, s]) => { c.font = `bold ${s ? small : big}px ${font}`; const q = c.measureText(t).width + (s ? small * .3 : big * .06); W += q; return q; }), k = Math.min(1, (w - 40) / W); c.translate(w / 2, h / 2); c.scale(k, 1); let u = -W / 2; c.textAlign = 'center'; words.forEach(([t, s], i) => { c.font = `bold ${s ? small : big}px ${font}`; const X = u + m[i] / 2, Y = s ? big * .13 : big * .05; if (edge) { c.lineWidth = 9; c.strokeStyle = edge; c.strokeText(t, X + 3, Y + 4); } c.fillStyle = col; c.fillText(t, X, Y); u += m[i]; }); c.restore(); };
  for (const [r, t] of [[F_DOG, [['DOG'], ['AND', 1], ['DUCK']]], [F_HOTEL, [['HOTEL']]], [F_WINE, [['WINES'], ['AND', 1], ['SPIRITS']]]]) { const [x, y, w, h] = r; slab(c, '#37322b', x, y, w, h); for (let i = 0; i < w * 1.6; i++) { slab(c, ['#4a443a', '#26221d', '#57503f'][i % 3], x + (i * 97.31) % (w - 3), y + (i * 41.77) % (h - 3), 3, 3); } c.strokeStyle = '#15120f'; c.lineWidth = 8; c.strokeRect(x + 4, y + 4, w - 8, h - 8); line(r, t, 128, 70, SANS, '#e8bd58', '#3a2208'); }
  line(V_DOG, [['DOG'], ['AND', 1], ['DUCK']], 78, 52, SANS, '#e6d3a0');
  // the awning crest: an oval, a ribbon and scrolls
  c.save(); c.translate(450, 600); c.strokeStyle = '#a8936a'; c.lineWidth = 6; for (const k of [1, .93]) { c.beginPath(); c.ellipse(0, 0, 250 * k, 128 * k, 0, 0, 7); c.stroke(); } c.fillStyle = '#121316'; c.beginPath(); c.moveTo(-320, -6); c.quadraticCurveTo(0, -70, 320, -6); c.lineTo(320, 62); c.quadraticCurveTo(0, 0, -320, 62); c.fill(); c.stroke(); c.fillStyle = '#c4ac7c'; c.textAlign = 'center'; c.font = `bold 58px ${SERIF}`; c.fillText('DOG & DUCK', 0, 2, 480); c.font = `italic 34px ${SERIF}`; c.fillText('Soho', 0, -76); c.fillText('1897', 0, 82); c.restore();
  // hanging sign: red arch with the name, then a gold dog and duck by blue water
  c.save(); c.translate(HANG[0], HANG[1]); const w = 620, h = 680; slab(c, '#0d0d0e', 0, 0, w, h); c.beginPath(); c.moveTo(24, h - 24); c.lineTo(24, 250); c.bezierCurveTo(24, -52, w - 24, -52, w - 24, 250); c.lineTo(w - 24, h - 24); c.closePath(); c.clip(); slab(c, '#a81f18', 0, 0, w, 270);
  c.textAlign = 'center'; c.fillStyle = '#f2c95c'; c.font = `bold 76px ${SERIF}`; c.fillText('THE DOG', w / 2, 98, 330); c.font = `bold 44px ${SERIF}`; c.fillText('AND', w / 2, 156); c.font = `bold 84px ${SERIF}`; c.fillText('DUCK', w / 2, 214, 300);
  slab(c, '#6fa3c9', 0, 262, w, 420); slab(c, '#e8b93e', 0, 256, w, 10); for (let i = 0; i < 9; i++) { c.strokeStyle = i % 2 ? '#d8e6ee' : '#3f7ba8'; c.lineWidth = 7; c.beginPath(); for (let x = 0; x <= w; x += 10) c.lineTo(x, 300 + i * 34 + Math.sin(x * .035 + i * 1.7) * 9); c.stroke(); }
  c.fillStyle = '#d99c22'; c.beginPath(); c.moveTo(0, 590); c.quadraticCurveTo(200, 540, w, 590); c.lineTo(w, h); c.lineTo(0, h); c.fill(); for (let i = 0; i < 26; i++) { const x = 330 + i * 12; c.strokeStyle = i % 2 ? '#f0c64a' : '#b87a18'; c.lineWidth = 8; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + 6, 560, x + Math.sin(i * 2.1) * 34, 430 + (i * 53) % 90); c.stroke(); }
  c.save(); c.translate(216, 500); c.scale(1.9, 1.9); dog(c, '#eebb38', '#8a5510'); c.restore(); c.save(); c.translate(420, 350); c.scale(-1.7, 1.7); duck(c, '#f4c846', '#a86c14'); c.restore(); c.restore();
}
// ---------- sheet 3: what no lamp reaches. Street plates, pavement board, doorstep mosaic
/** Glazed brick, 1.8 x 1.2 m, repeating: even cream faces, thin joints. */
function drawGlaze(c, w, h) { slab(c, '#a8946f', 0, 0, w, h); const a = w / 8, b = h / 16, T = ['#dcc496', '#d8bf90', '#e0c99d', '#d5bb8b', '#dbc194', '#dec59a', '#d2b688']; for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { const x = (i + (j % 2) / 2) * a, q = ((i + 8) % 8 * 5 + j * 3 + (i + 8) % 8 * j) % 7; slab(c, T[q], x + 2.5, j * b + 1.5, a - 5, b - 3); slab(c, 'rgba(255,248,226,.35)', x + 2.5, j * b + 1.5, a - 5, 2); } }
const DULL = [1024, 512], P_BATE = [0, 0, 500, 250], P_FRITH = [512, 0, 500, 250], BOARD = [0, 256, 170, 256], MOSAIC = [180, 256, 760, 256];
function drawDull(c) {
  slab(c, '#141414', 0, 0, 1024, 512); c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [[x, y], t] of [[P_BATE, 'BATEMAN'], [P_FRITH, 'FRITH']]) { slab(c, '#e9e8e2', x, y, 500, 250); c.strokeStyle = '#1c1c1c'; c.lineWidth = 5; c.strokeRect(x + 6, y + 6, 488, 238); c.textAlign = 'left'; c.fillStyle = '#121212'; c.font = `bold 80px ${SANS}`; c.fillText(t, x + 28, y + 62, 430); c.fillText('STREET', x + 28, y + 144, 290); c.fillStyle = '#c3201d'; c.fillText('W1', x + 352, y + 144, 120); c.font = `bold 32px ${SANS}`; c.fillText('CITY OF WESTMINSTER', x + 28, y + 212, 440); }
  c.textAlign = 'center'; c.strokeStyle = '#5a4025'; c.lineWidth = 12; c.strokeRect(6, 262, 158, 244); c.fillStyle = '#e8dcc0'; c.font = `bold 32px ${SERIF}`; c.fillText('DOG &', 85, 302, 130); c.fillText('DUCK', 85, 338, 130); c.fillStyle = '#d9b45c'; c.font = `italic 24px ${SERIF}`; c.fillText('Real ale', 85, 386); c.fillText('Good food', 85, 418, 130); c.fillText('Upstairs too', 85, 450, 130);
  const [x, y, w, h] = MOSAIC; c.save(); c.translate(x, y); slab(c, '#c9bfa4', 0, 0, w, h); c.strokeStyle = '#7a2a1e'; c.lineWidth = 14; c.strokeRect(20, 20, w - 40, h - 40); c.strokeStyle = '#2c2a26'; c.lineWidth = 6; c.strokeRect(36, 36, w - 72, h - 72); c.save(); c.translate(280, 128); c.scale(1.15, 1.15); dog(c, '#5b3a22', '#c9bfa4'); c.restore(); c.save(); c.translate(500, 120); c.scale(-1.5, 1.5); duck(c, '#3f5a4a', '#8a7a50'); c.restore(); c.fillStyle = 'rgba(70,62,50,.4)'; for (let i = 0; i < w; i += 9) c.fillRect(i, 0, 1.6, h); for (let j = 0; j < h; j += 9) c.fillRect(0, j, w, 1.6); c.restore();
}

/** People move about behind the glass: three dark shapes that stroll and stop across the picture of the bar. Same sheet, same draw. */
function stir(m) {
  if (m.userData.stir) return; m.userData.stir = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => 'stir' + key;
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uTime = U.uTime; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <lights_physical_fragment>', `if (vMapUv.y < .5) { vec2 q = vec2(vMapUv.x * 4., vMapUv.y * 2.); float w = 0.; for (int i = 0; i < 4; i++) { float f = float(i), t = uTime * (.05 + .013 * f) + f * 2.1, x = .45 + f * .85 + .42 * sin(t + .7 * sin(t * 2.3)), up = .4 + .035 * f + .006 * sin(uTime * 1.7 + f), a = length((q - vec2(x, up)) * vec2(1.15, 1.)), b = length((q - vec2(x, up - .3)) * vec2(1.55, 1.) ); w = max(w, max(smoothstep(.068, .05, a), smoothstep(.215, .185, b))); } totalEmissiveRadiance *= 1. - .8 * w; diffuseColor.rgb *= 1. - .5 * w; }\n#include <lights_physical_fragment>`); };
}

export function build(k, detail) {
  const near = !detail, { THREE, box, cyl, lathe, rod, tube, torus, prism, plate, wallWith, archPts, hash, put } = k, parts = {}, glaze = [], lit = [], sign = [], dull = [];
  const V = (...a) => new THREE.Vector3(...a), frame = (x, z, o) => new THREE.Matrix4().makeBasis(V(x[0], 0, x[1]), V(0, 1, 0), V(z[0], 0, z[1])).setPosition(o[0], 0, o[1]);
  const BATE = frame(UB, [-UB[1], UB[0]], [-3.9, 4.2]), FRITH = frame(UF, [-UF[1], UF[0]], CORNER);
  let M = BATE; const inside = (m, f) => { const o = M; M = o.clone().multiply(m); f(); M = o; }, at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  const bead = (r, hex, ...p) => k.paint(new THREE.IcosahedronGeometry(r, 1), hex, ...p); // small round things: a third of the triangles of k's ball
  const add = (slot, ...g) => { for (const q of g.flat(4)) (parts[slot] ||= []).push(q.applyMatrix4(M)); };
  const tiled = (...g) => { for (const q of g) { const P = q.attributes.position, N = q.attributes.normal, u = q.attributes.uv; for (let i = 0; i < P.count; i++) { const nx = N.getX(i), nz = N.getZ(i), l = Math.hypot(nx, nz) || 1; u.setXY(i, (P.getX(i) * nz - P.getZ(i) * nx) / l / 1.8, P.getY(i) / 1.2); } glaze.push(q.applyMatrix4(M)); } };
  const bx = (slot, x0, x1, y0, y1, z0, z1, hex) => add(slot, box(x1 - x0, y1 - y0, z1 - z0, hex, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  /** Flat polygon from corners given counter-clockwise as seen from outside. */
  const poly = (pts, hex) => { const P = [], U = []; const u = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (let i = 1; i < pts.length - 1; i++) for (const j of [0, i, i + 1]) { P.push(...pts[j]); U.push(...(u[j] || [0, 0])); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return k.paint(g, hex); };
  const pic = (list, S, r, g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (r[0] + u.getX(i) * r[2]) / S[0], 1 - (r[1] + (1 - u.getY(i)) * r[3]) / S[1]); list.push(g.applyMatrix4(M)); };
  const card = (list, S, r, w, h, x, y, z) => pic(list, S, r, k.card(w, h, x, y, z));
  const part = (r, a, b) => [r[0] + r[2] * a, r[1], r[2] * (b - a), r[3]];
  const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  /** Mouldings that run round both fronts, o metres out from the walls. */
  const course = (slot, y0, y1, o, hex, back = .4) => { const m = M; M = BATE; add(slot, prism([[0, o], [W + o * .95, o], [11.13 + o, -3.71 + o * .05], [11.13 - back, -3.71], [W - back, -back], [0, -back]], y0, y1, hex)); M = m; };

  // ================= upper walls: cream glazed brick, pale bands, one red line under the cornice
  const Y0 = 3.95, Y1 = 11.95, BANDS = [5.42, 6.22, 7.02, 8.22, 9.02, 9.72, 10.78];
  const wall = (len, wins) => {
    tiled(put(wallWith(len, Y1 - Y0, .3, BUFF, wins.map(o => ({ x: o.x - len / 2, y: o.y - Y0, w: o.w, h: o.h, rise: o.arch ? 'segment' : 'flat' }))), { at: [len / 2, Y0, -.15] }));
    for (const y of BANDS) { let a = 0; for (const o of [...wins.filter(o => y + .1 > o.y && y < o.y + o.h).sort((p, q) => p.x - q.x), { x: len, w: 0 }]) { if (o.x - o.w / 2 > a) bx('plain', a, o.x - o.w / 2, y, y + .15, -.04, .012, CREAM); a = o.x + o.w / 2; } }
    bx('brick', 0, len, 11.5, 11.58, -.04, .014, RED);
  };
  /** A window: frame of nx lights, with a transom when tr is set; base centre at 0,0, face at z. */
  function lights(w, h, nx, z, room, { arch = false, tr = TR, hex = WHITE, e = .075, m = .07, d = .12, lead = false } = {}) {
    const out = arch ? archPts(w, h, 'segment', near ? 8 : 4) : rect(-w / 2, w / 2, 0, h), a = (w - e * 2 - m * (nx - 1)) / nx, holes = [], top = arch ? h - w * .18 - .02 : h - e; for (let i = 0; i < nx; i++) { const x = -w / 2 + e + i * (a + m); holes.push(rect(x, x + a, e, tr ? h * tr - m / 2 : h - e)); if (tr) holes.push(rect(x, x + a, h * tr + m / 2, top)); }
    add('plain', put(plate(out, d, hex, holes), { at: [0, 0, z - d / 2] })); card(lit, LIT, room, w - .02, h - (arch ? w * .1 : .02), 0, h / 2 - (arch ? w * .05 : 0), z - d * .8);
    if (near && !lead) for (let i = 0; i < nx; i++) { const x = -w / 2 + e + i * (a + m), t = .03, y1 = tr ? h * tr - m / 2 : h - e; add('paint', put(plate(rect(x, x + a, e, y1), .04, WHITE, [rect(x + t, x + a - t, e + t, y1 - t)]), { at: [0, 0, z - d * .62] })); }
  }
  /** Canted bay two storeys high: brick apron between, stone windows, moulded stone head. */
  function bay(x, w) {
    const c = .43, p = .36, L = Math.hypot(c, p), a = Math.atan2(p, c), ring = o => [[-w / 2 - o, -.1], [-w / 2 - o, 0], [-w / 2 + c - o * .4, p + o], [w / 2 - c + o * .4, p + o], [w / 2 + o, 0], [w / 2 + o, -.1]].reverse();
    inside(at(x, 0, 0), () => {
      for (const [o, y0, y1, hex = CREAM] of [[0, 3.95, 4.24, BUFF], [0, 6.38, 6.98, BUFF], [.03, 4.16, 4.26], [.015, 6.2, 6.38], [.05, 6.98, 7.1], [.03, 9, 9.1], [.1, 9.1, 9.2], [.05, 9.2, 9.26], [-.02, 9.26, 9.31, LEAD]]) { const g = prism(ring(o), y0, y1, hex); hex === BUFF ? tiled(g) : add(hex === LEAD ? 'matte' : 'plain', g); }
      bx('plain', -w / 2 - .16, w / 2 + .16, 9.0, 9.34, -.05, .02, CREAM); bx('plain', -w / 2 - .13, w / 2 + .13, 6.1, 6.38, -.05, .016, CREAM);
      for (const [y, h, n] of [[4.26, 1.94, 0], [7.1, 1.9, 1]]) for (const [cx, cz, r, len, nx, q] of [[0, p, 0, w - c * 2, 2, [.12, .88]], [-w / 2 + c / 2, p / 2, -a, L, 1, [0, .3]], [w / 2 - c / 2, p / 2, a, L, 1, [.7, 1]]]) inside(at(cx, y, cz, r), () => lights(len + .02, h, nx, 0, part((n + (x > 6 ? 1 : 0)) % 2 ? R_CURT : R_ROOM, ...q)));
      if (near) for (const s of w === 2.3 ? [-1, 1] : [1]) inside(at(s * (w / 2 - c + .03), 7.17, p + .01, s > 0 ? -1.0 : Math.PI + 1.0), () => add('paint', put(plate(rect(0, .4, 0, 1.1), .035, WHITE, [rect(.045, .355, .045, 1.055)]), {})));        // casements standing open
    });
  }
  const seg = (x, y, w, h, room) => { inside(at(x, y, 0), () => lights(w, h, 2, -.13, room, { arch: true })); bx('plain', x - w / 2 - .09, x + w / 2 + .09, y - .1, y, -.2, .08, CREAM); if (!near) return; const s = w * .18, r = w / 2, R = (r * r + s * s) / (2 * s), cy = y + h - R, a0 = Math.asin(r / R) + .05; for (let i = 0; i < 12; i++) { const a = -a0 + (i + .5) / 12 * a0 * 2, q = R + .11; add('matte', box(2 * a0 * q / 12 - .007, .21, .05, [0xcbb27f, 0xd6be8b, 0xc3a874][i % 3], x + Math.sin(a) * q, cy + Math.cos(a) * q, -.013, 0, 0, -a)); } };
  const three = (x, y, w, h, hex) => { inside(at(x, y, 0), () => lights(w, h, 3, -.05, R_LEAD, { tr: 0, hex, lead: true, m: .09 })); bx('plain', x - w / 2 - .12, x + w / 2 + .12, y - .11, y, -.2, .1, CREAM); bx('plain', x - w / 2 - .1, x + w / 2 + .1, y + h, y + h + .14, -.2, .06, CREAM); bx('plain', x - w / 2 - .14, x + w / 2 + .14, y + h + .14, y + h + .2, -.2, .13, CREAM); };

  M = BATE; wall(W, [{ x: 1.75, y: 4.42, w: 1.7, h: 1.5 }, { x: 1.75, y: 7.35, w: 1.6, h: 1.35 }, { x: 1.75, y: 9.87, w: .95, h: 1.4, arch: 1 }, { x: 4.95, y: 9.87, w: 1.0, h: 1.45, arch: 1 }]);
  three(1.75, 4.42, 1.7, 1.5, WHITE); three(1.75, 7.35, 1.6, 1.35, CREAM); seg(1.75, 9.87, .95, 1.4, R_CURT); seg(4.95, 9.87, 1, 1.45, R_ROOM); bay(4.95, 2.0); bay(8.35, 2.45);
  if (near) add('matte', cyl(.17, .17, .05, 0x1b1a18, 20, 3.35, 8.62, .02, Math.PI / 2), torus(.17, .025, 0x2a2622, 3.35, 8.62, .04));
  M = FRITH; wall(F, [{ x: 2.0, y: 9.87, w: 1.0, h: 1.45, arch: 1 }]); seg(2.0, 9.87, 1.0, 1.45, R_CURT); bay(1.95, 2.3);
  M = BATE; add('brick', prism([[-.09, -4.29], [0, -.25], [W - .25, -.25], [11.13 - .25, -3.71]].reverse(), 3.9, 12.2, 0xa88f64));
  // stepped cornice
  course('plain', 11.95, 12.05, .07, CREAM); course('plain', 12.05, 12.24, .15, 0xbdb39a); course('plain', 12.24, 12.34, .24, CREAM);
  if (near) { add('matte', rod([.07, 3.9, .09], [.07, 11.9, .09], .05, 0x9a937f)); for (const y of [5, 7.4, 9.9]) bx('matte', 0, .15, y, y + .06, 0, .15, 0x8b8472); }

  // ---- the carved panel: a black-green dog sitting up with a white duck
  inside(at(8.35, 9.86, 0), () => {
    bx('plain', -.55, .55, -.13, 0, -.05, .1, CREAM); bx('plain', -.58, .58, 1.32, 1.42, -.05, .1, 0xb9a982); bx('plain', -.68, .68, 1.48, 1.56, -.05, .22, 0xa99a76); bx('plain', -.62, .62, 1.42, 1.48, -.05, .15, CREAM); if (near) for (let i = 0; i < 13; i++) bx('plain', -.57 + i * .091, -.52 + i * .091, 1.4, 1.48, .09, .18, 0xb9a982);
    for (const s of [-1, 1]) bx('plain', s * .5 - .05, s * .5 + .05, 0, 1.32, -.05, .07, 0xc6b792); bx('paint', -.46, .46, 0, 1.32, -.05, .02, 0x7ea3a4); if (near) for (let i = 0; i < 12; i++) add('paint', rod([-.44 + i * .08, .1, .02], [-.44 + i * .08, 1.3, .02], .02, i % 2 ? 0x8fb2b0 : 0x6f9697, .02, 5));
    const D = 0x16261f, e = (rx, ry, rz, hex, x, y, r = 0) => add('paint', put(bead(1, hex), { at: [x, y, .06], rot: [0, 0, r], scale: [rx, ry, rz] }));
    const far = [[.24, .5, .12, D, .1, .62], [.1, .22, .1, WHITE, -.2, .7]], close = [[.2, .36, .13, D, .12, .55, .1], [.15, .24, .13, D, .2, .3, -.2], [.13, .28, .12, D, .02, .72, .12], [.15, .13, .13, D, -.02, 1.06], [.13, .065, .09, D, -.15, 1.02, .12], [.05, .15, .06, 0x0e1a15, .08, 1, .1], [.045, .26, .08, D, -.06, .32, .06], [.045, .26, .08, D, .06, .32, .06], [.09, .04, .08, D, -.08, .12], [.06, .2, .05, D, .33, .3, -.6],
      [.09, .2, .1, WHITE, -.24, .72, .12], [.045, .13, .07, WHITE, -.25, .95, -.15], [.06, .055, .07, WHITE, -.27, 1.08], [.035, .15, .06, 0xc6c1b2, -.17, .66, .2], [.035, .07, .04, 0xc78a2c, -.26, .48, .1]]; for (const q of [[.42, .1, .09, 0x2f7a4c, 0, .1], ...near ? close : far]) e(...q);
  });

  // ================= roof: plain red tiles, three gabled dormers, lead flat on top
  const E = [[-.05, .1], [W + .06, .1], [11.2, -3.71]], I = [[-.05, -1.35], [9.65, -1.35], [9.82, -3.71]], yA = 12.34, yB = 14.5, mix = (a, b, t) => a + (b - a) * t;
  { const n = near ? 15 : 1; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1.25) / n, l = near ? .035 : 0, P = (j, t, up) => [mix(E[j][0], I[j][0], t), mix(yA, yB, t) + up, mix(E[j][1], I[j][1], t)], c = TILE[i % 3];
    for (const j of [0, 1]) { const a = P(j, t0, l), b = P(j + 1, t0, l), T = Math.min(1, t1); add('matte', poly([a, b, P(j + 1, T, 0), P(j, T, 0)], c)); if (near) add('matte', poly([P(j, t0, -.03), P(j + 1, t0, -.03), b, a], 0x4a241c)); } }
    add('matte', rod([E[1][0], yA, E[1][1]], [I[1][0], yB, I[1][1]], .07, 0x4c2720), rod([I[0][0], yB, I[0][1]], [I[1][0], yB, I[1][1]], .07, 0x4c2720), rod([I[1][0], yB, I[1][1]], [I[2][0], yB, I[2][1]], .07, 0x4c2720)); add('matte', prism([[-.09, -4.29], [-.05, -1.3], [9.7, -1.3], [9.85, -3.71]].reverse(), 12.2, yB + .02, 0x6d7174)); }
  add('brick', prism([[-.12, -4.29], [-.05, -.1], [-.05 + .24, -.1], [.15, -4.29]].reverse(), 12.2, 12.7, 0x8f7a53)); add('brick', put(plate([[-.05, 12.6], [4.2, 12.6], [4.2, 14.75], [1.3, 14.75]], .24, 0x8f7a53), { at: [.07, 0, 0], rot: [0, Math.PI / 2, 0] }));
  const dormer = (x, z = -.28) => inside(at(x, 12.36, z), () => {
    bx('brick', -.52, .52, 0, .95, -1.1, 0, 0xb59c6c); lights(.8, .98, 2, .06, part(R_CURT, .3, .7), { tr: .62, e: .06, m: .05, d: .1 }); add('plain', put(plate([[-.52, .9], [.52, .9], [0, 1.42]], .06, WHITE), { at: [0, 0, .02] }));
    for (const s of [-1, 1]) { const q = [[s * .74, .78, .3], [0, 1.58, .3], [0, 1.58, -1.35], [s * .74, .78, -1.35]], u = q.map(([a, b, c]) => [a, b - .08, c]); add('matte', poly(s > 0 ? [q[0], q[3], q[2], q[1]] : q, TILE[1])); add('plain', poly(s > 0 ? [u[0], u[1], u[2], u[3]] : [u[0], u[3], u[2], u[1]], 0xb9b09a)); add('paint', rod([s * .76, .72, .31], [0, 1.52, .31], .055, WHITE, .055, 4)); if (near) add('paint', rod([s * .5, .55, .05], [s * .66, .82, .3], .035, WHITE, .035, 5)); }
    if (near) add('paint', box(.06, .5, .05, WHITE, 0, 1.24, .3), box(.7, .05, .05, WHITE, 0, 1.02, .3)); add('matte', lathe([[.09, 0], [.05, .06], [.035, .16], [.08, .22], [.075, .28], [.03, .34], [.025, .46], [.055, .5], [0, .6]], 0x5e2a20, near ? 10 : 5, 0, 1.55, .24));
  });
  dormer(1.75); dormer(4.95); M = FRITH; dormer(2.0); M = BATE;
  for (const [x, z, n] of [[10.35, -3.12, 3], [.45, -2.9, 3], [5.6, -3.4, 4]]) { bx('brick', x - .32, x + .32, 13, 15.15, z - .55, z + .3, 0x94593f); bx('plain', x - .38, x + .38, 15.15, 15.25, z - .61, z + .36, 0xa79d86); for (let i = 0; i < n; i++) add('matte', cyl(.085, .11, .45, 0x9b4430, near ? 10 : 5, x, 15.46, z - .43 + i * .62 / (n - 1))); }
  if (near) { add('matte', rod([3.2, 14.5, -2], [3.2, 16.6, -2], .02, 0x8a8d8f)); for (let i = 0; i < 7; i++) add('matte', rod([3.2 - .3 + i * .02, 16.45, -2.4 + i * .14], [3.2 + .3 - i * .02, 16.45, -2.4 + i * .14], .008, 0x9a9d9f, .008, 4)); add('matte', rod([3.2, 16.45, -2.5], [3.2, 16.45, -1.5], .01, 0x9a9d9f, .01, 4)); }

  // ================= street level: dark polished granite, black joinery, gilt fascia
  M = BATE; add('matte', prism([[-.09, -4.29], [0, -.75], [W - .75, -.75], [11.13 - .75, -3.71]].reverse(), 0, 3.95, 0x1a120c)); bx('paint', 0, .2, 0, 3.1, -.8, -.02, BLACK); M = FRITH; bx('paint', F - .2, F, 0, 3.1, -.8, -.02, BLACK);
  for (const q of [[3, 3.74, .08, BLACK, .8], [3.74, 3.8, .16, INK], [3.8, 3.9, .27, BLACK], [3.9, 3.97, .34, INK]]) course('paint', ...q); course('matte', 3.97, 3.99, .33, LEAD);
  const stud = (x0, x1) => { if (near) { const n = Math.round((x1 - x0) / .105); for (let i = 0; i < n; i++) bx('gold', x0 + (i + .2) * (x1 - x0) / n, x0 + (i + .78) * (x1 - x0) / n, 3.735, 3.79, .155, .195, GILT); } else bx('gold', x0, x1, 3.745, 3.785, .155, .175, 0x8a6a2c); };
  const console_ = (x, w) => { const P = [[0, 0], [.07, 0], [.1, .12], [.13, .32], [.22, .5], [.27, .62], [.26, .72], [0, .72]], n = near ? 6 : 1, a = w / n; for (let i = 0; i < n; i++) add('paint', put(plate(P, a * (near ? .74 : 1), near && i % 2 ? 0x23262a : INK, [], near ? .008 : 0), { at: [x - w / 2 + (i + .5) * a, 3.02, .05], rot: [0, -Math.PI / 2, 0] })); };
  const pier = (x, w) => { bx('paint', x - w / 2, x + w / 2, 0, 3.02, -.8, .05, GRANITE); bx('paint', x - w / 2 - .03, x + w / 2 + .03, 0, .32, -.3, .09, 0x24211d); bx('paint', x - w / 2 - .02, x + w / 2 + .02, 2.86, 3.0, -.3, .09, INK); console_(x, w); };
  /** Fascia panel with cut and gilded letters, and brass swan-neck lamps over it. */
  const fascia = (x0, x1, r, n) => { const w = x1 - x0, h = Math.min(.54, w * r[3] / r[2]); bx('paint', x0, x1, 3.1, 3.7, 0, .1, GRANITE); card(sign, SIGN, r, h * r[2] / r[3], h, (x0 + x1) / 2, 3.4, .106);
    if (near) for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * w / n; add('gold', tube([[x, 3.86, .3], [x, 3.98, .42], [x, 3.95, .55], [x, 3.82, .56]], .012, GILT, 6, 5), lathe([[.02, .1], [.035, .08], [.05, .02], [.085, -.02]], GILT, 10, x, 3.75, .56, .45)); add('glow', bead(.03, 0xffd08a, x, 3.72, .545)); } };
  /** Shop window: granite below, plate glass over a drinks shelf, arched cut-glass lights above. The bar shows behind. */
  const shop = (x0, x1, n, r) => { const w = x1 - x0, c = (x0 + x1) / 2, a = (w - .08 * (n + 1)) / n, holes = [], y0 = 1.12;
    for (const [a, b, o, hex] of [[0, .1, .05, 0x24211d], [.1, .56, .01, GRANITE], [.56, .6, .04, 0x24211d], [.6, 1, 0, 0x443e36], [1, y0, .02, INK]]) bx('paint', x0, x1, a, b, -.3, o, hex);
    for (let i = 0; i < n; i++) { const x = -w / 2 + .08 + i * (a + .08); holes.push(rect(x, x + a, .06, 1.22), archPts(a, .56, 'segment', near ? 7 : 3).map(([u, v]) => [u + x + a / 2, v + 1.3])); }
    add('paint', put(plate(rect(-w / 2, w / 2, 0, 3.02 - y0), .1, BLACK, holes, near ? .012 : 0), { at: [c, y0, -.07] })); card(lit, LIT, r, w - .02, 3.02 - y0, c, (3.02 + y0) / 2, near ? -.5 : -.1);
    if (!near) return; bx('clear', x0 + .05, x1 - .05, y0 + .02, 2.98, -.1, -.09, 0x39463f); bx('matte', x0, x1, y0 - .02, y0 + .04, -.55, -.1, 0x3a2414); bx('matte', x0, x1, 2.96, 3.02, -.55, -.1, 0x2a1a0e); for (const s of [x0, x1 - .03]) bx('matte', s, s + .03, y0, 3, -.55, -.1, 0x3a2414);
    bx('matte', x0 + .04, x1 - .04, 1.13, 1.165, .02, .27, 0x4a3220); for (const x of [x0 + .2, x1 - .2]) add('paint', put(plate([[0, 0], [.22, .22], [0, .22]], .03, BLACK), { at: [x, .91, .02], rot: [0, -Math.PI / 2, 0] })); };
  /** Panelled door leaves with glazed tops, set back z0; fanlight above. */
  const door = (x0, x1, leaves, z0, brass = true) => { const w = x1 - x0, c = (x0 + x1) / 2, a = w / leaves, H = 2.2;
    bx('paint', x0 - .04, x0 + .02, 0, 3.02, z0 - .05, .02, INK); bx('paint', x1 - .02, x1 + .04, 0, 3.02, z0 - .05, .02, INK); bx('plain', x0 - .02, x1 + .02, 0, .04, z0 - .1, .06, 0x8d877a); bx('paint', x0, x1, H, H + .09, z0 - .06, z0 + .05, INK); bx('matte', x0, x1, 2.96, 3.02, z0, 0, 0x2a1a0e);
    inside(at(c, H + .09, z0), () => { add('paint', put(plate(rect(-w / 2, w / 2, 0, .7), .07, BLACK, [archPts(w - .16, .56, 'segment', 8).map(([u, v]) => [u, v + .06])]), {})); card(lit, LIT, [R_GLASS[0], R_GLASS[1] + 130, R_GLASS[2], 240], w - .1, .6, 0, .35, -.03); });
    for (let i = 0; i < leaves; i++) inside(at(x0 + (i + .5) * a, .05, z0), () => { const b = a / 2 - .004, o = leaves > 1 ? (i ? -1 : 1) : 1; add('paint', put(plate(rect(-b, b, 0, H - .06), .055, 0x24160e, near ? [rect(-b + .1, b - .1, 1.0, 1.98)] : [], near ? .006 : 0), {})); card(lit, LIT, R_GLASS, b * 2 - .18, 1.0, 0, 1.49, near ? -.012 : .03);
      if (!near) return; add('paint', put(plate(rect(-b + .1, b - .1, .16, .52), .05, 0x4a2f1f, [], .018), { at: [0, 0, .016] }), put(plate(rect(-b + .1, b - .1, .6, .9), .05, 0x4a2f1f, [], .018), { at: [0, 0, .016] })); for (const y of [1.33, 1.66]) bx('paint', -b + .1, b - .1, y - .012, y + .012, -.02, .02, 0x24160e); bx('paint', -.012, .012, 1.0, 1.98, -.02, .02, 0x24160e);
      if (brass) { bx('gold', -b + .05, b - .05, .03, .13, .028, .034, GILT); add('gold', rod([o * (b - .05), .98, .07], [o * (b - .05), 1.42, .07], .013, GILT)); for (const y of [1.0, 1.4]) add('gold', rod([o * (b - .05), y, .02], [o * (b - .05), y, .07], .01, GILT)); } }); };
  /** Fabric awning: back edge at the fascia, valance lettered. */
  const awning = (x0, x1, out, drop, crest) => { const yb = 3.06, yf = yb - drop, z0 = .1, z1 = z0 + out, v = .22, b = 0x141518, w = x1 - x0, q = [[x0, yf, z1], [x1, yf, z1], [x1, yb, z0], [x0, yb, z0]];
    pic(sign, SIGN, PLAIN, poly(q, b)); if (crest) { const sl = Math.hypot(out, drop), cw = Math.min(w * .62, sl * CREST[2] / CREST[3]), ch = cw * CREST[3] / CREST[2], m = (x0 + x1) / 2, t0 = .5 - ch / sl / 2, t1 = .5 + ch / sl / 2, p = (x, t) => [x, yf + drop * t + .006, z1 - out * t + .006]; pic(sign, SIGN, CREST, poly([p(m - cw / 2, t0), p(m + cw / 2, t0), p(m + cw / 2, t1), p(m - cw / 2, t1)], b)); }
    add('matte', poly([[x0, yf - .01, z1], [x0, yb - .01, z0], [x1, yb - .01, z0], [x1, yf - .01, z1]], 0x0e0f11), poly([[x0, yf - .01, z1], [x1, yf - .01, z1], [x1, yf - v, z1 - .01], [x0, yf - v, z1 - .01]], 0x0e0f11)); bx('matte', x0, x1, yf - v, yf, z1 - .01, z1, b); const h = v - .02, lw = h * V_DOG[2] / V_DOG[3]; card(sign, SIGN, V_DOG, lw, h, (x0 + x1) / 2, yf - v / 2, z1 + .004);
    if (near) for (const x of [x0 + .04, x1 - .04]) add('paint', rod([x, yb - .5, .05], [x, yf - .02, z1 - .03], .014, IRON), rod([x, yb - .04, z0], [x, yf - .02, z1 - .02], .014, IRON)); };

  M = BATE; const B = [[.0, .3], [3.2, .3], [6.35, .3]]; for (const [x, w] of B) pier(x + w / 2, w); console_(10.35, .3);
  const FA = [[.36, 3.14, F_DOG, 3], [3.56, 6.29, F_HOTEL, 2], [6.71, 10.14, F_WINE, 3]]; for (const [a, b, r, n] of FA) { fascia(a, b, r, n); stud(a - .06, b + .06); }
  shop(.3, 1.95, 2, part(R_BAR, 0, .2)); door(2.05, 3.12, 1, -.22); shop(3.5, 5.1, 2, part(R_BAR, .2, .4)); door(5.2, 6.27, 1, -.22); shop(6.65, 10.25, 4, part(R_BAR, .4, .82));
  awning(.3, 3.2, .95, .55, 1); awning(3.5, 6.35, .95, .55, 1); awning(6.65, 10.2, 1.05, .6, 1);
  M = FRITH; pier(F - .16, .32); console_(.6, .3); fascia(.82, F - .4, F_DOG, 3); stud(.76, F - .34); shop(.62, 1.68, 1, part(R_BAR, .85, .98)); bx('paint', 1.68, 1.76, 0, 3.02, -.5, .03, INK); door(DX - .74, DX + .74, 2, -.42); bx('paint', DX + .78, F - .3, 0, 3.02, -.5, .02, GRANITE); awning(.62, F - .32, .7, .4, 0);
  if (near) { add('matte', put(plate(archPts(.42, .4, 'round'), .03, 0x0c0b0a), { at: [1.15, .1, .015] })); inside(at(DX, .046, -.18).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)), () => card(dull, DULL, MOSAIC, 1.4, .46, 0, 0, 0));
    for (const x of [DX - .8, DX + .86]) { bx('gold', x - .03, x + .03, 1.92, 2.06, .02, .05, GILT); add('gold', rod([x, 2, .04], [x, 2.02, .13], .012, GILT)); add('glow', cyl(.05, .035, .15, 0xffc878, 8, x, 2.1, .14)); add('gold', cyl(.015, .06, .05, GILT, 8, x, 2.2, .14)); } }
  // rounded granite column on the corner
  M = BATE; { const x = W - .33, z = -.33, s = near ? 28 : 10; add('paint', cyl(.37, .37, 3.0, GRANITE, s, x, 1.5, z), cyl(.42, .44, .3, 0x24211d, s, x, .15, z), cyl(.41, .41, .06, 0x24211d, s, x, .58, z), cyl(.43, .39, .16, INK, s, x, 2.93, z)); bx('paint', 10.25, 10.5, 0, 3.02, -.6, .0, GRANITE); M = FRITH; bx('paint', .4, .62, 0, 3.02, -.6, .0, GRANITE); M = BATE;
    if (near) for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI * .5; add('paint', rod([x + Math.sin(a) * .39, 3.08, z + Math.cos(a) * .39], [x + Math.sin(a) * .5, 3.72, z + Math.cos(a) * .5], .035, i % 2 ? INK : 0x24272b, .045, 6)); } }

  // ================= flowers: a thick unbroken bank of red geraniums above the fascia
  { const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position.array, P = [], N = [], C = [], col = new THREE.Color(), one = V(), GREEN = [0x3f6b2a, 0x4f7f33, 0x2f5423, 0x628f3c], REDS = [0xc4161c, 0xd8232a, 0xa81218, 0xe03a34, 0xcf1a22];
    const tri = (pts, n, hex, s) => { col.set(hex).multiplyScalar(s); for (const p of pts) { one.set(...p).applyMatrix4(M); P.push(one.x, one.y, one.z); one.set(...n).transformDirection(M); N.push(one.x, one.y, one.z); C.push(col.r, col.g, col.b); } };
    const bank = (x0, x1, seed) => { const L = x1 - x0, h = (i, j) => hash(i + seed * 97, j), Yc = 4.12, Zc = .3;
      const lump = x => .84 + .16 * Math.sin(x * 2.3 + seed) + .1 * Math.sin(x * 5.9 + 1);
      const blob = (x, y, z, rx, ry, rz, hex, s, n) => { for (let i = 0; i < 180; i += 9) { const p = [0, 3, 6].map(o => [x + ico[i + o] * rx, y + ico[i + o + 1] * ry, z + ico[i + o + 2] * rz]), m = [0, 1, 2].map(d => ico[i + d] + ico[i + 3 + d] + ico[i + 6 + d]); if (n && m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < -.9) continue; /* the side towards the leaves is never seen */ tri(p, n ? [m[0] / 2 + n[0], m[1] / 2 + n[1], m[2] / 2 + n[2]] : m, hex, s * (.85 + .15 * Math.sign(m[1]))); } };
      const nb = Math.round(L / (near ? .28 : .6)); for (let i = 0; i < nb; i++) { const x = x0 + (i + .5) * L / nb; blob(x, Yc + .04, Zc, L / nb * .85, .34 * lump(x), .28, 0x27461d, .8); }
      bx('matte', x0, x1, 3.98, 4.14, .06, .3, 0x15171a);
      const spot = (i, s, out) => { const x = x0 + h(i, s) * L, a = -.75 + h(i, s + 1) * 2.9, r = lump(x) * (out + h(i, s + 2) * .14); return [[x, Yc + Math.sin(a) * .46 * r - (a < 0 ? h(i, s + 3) * .12 : 0), Zc + Math.cos(a) * .36 * r], [(h(i, s + 4) - .5) * .6, Math.sin(a) + .25, Math.cos(a)]]; };
      if (near) for (let i = 0, n = Math.round(L * 210); i < n; i++) { const [p, m] = spot(i, 1, .82), s = .045 + h(i, 8) * .045, t = h(i, 9) * 6.3, u = [Math.cos(t) * s, Math.sin(t) * s * .8, (h(i, 10) - .5) * s], v = [-Math.sin(t) * s, Math.cos(t) * s * .8, (h(i, 11) - .5) * s], q = (a, b) => [0, 1, 2].map(d => p[d] + u[d] * a + v[d] * b), hex = GREEN[Math.floor(h(i, 12) * 4)]; tri([q(-1, -.6), q(1, -.6), q(.7, .9)], m, hex, 1); tri([q(-1, -.6), q(.7, .9), q(-.7, .9)], m, hex, .9); }
      for (let i = 0, n = Math.round(L * (near ? 78 : 13)); i < n; i++) { const [p, m] = spot(i, 21, .95), s = (near ? .036 + h(i, 28) * .032 : .13); if (m[1] < -.2 && h(i, 30) > .55) continue; blob(p[0], p[1], p[2], s * 1.15, s * .8, s, REDS[Math.floor(h(i, 29) * 5)], 1, m); } };
    M = BATE; bank(.1, 10.15, 1); M = FRITH; bank(.62, 3.6, 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); (parts.leaf ||= []).push(g); }

  // ================= signs and lamp
  const plateSign = (r, x, y) => { bx('paint', x - .37, x + .37, y - .185, y + .185, 0, .04, 0xd9d7cf); card(dull, DULL, r, .72, .36, x, y, .044); };
  M = BATE; plateSign(P_BATE, 10.42, 4.62); M = FRITH; plateSign(P_FRITH, .42, 5.02);
  /** Round-topped board on an iron bracket, standing out from the wall. */
  const hanging = (x, y) => inside(at(x, y, .78, -Math.PI / 2), () => { const w = .92, h = 1.28, pts = [[-w / 2, 0], [w / 2, 0], [w / 2, .82]], n = near ? 16 : 6; for (let i = 1; i <= n; i++) { const a = i / n * Math.PI; pts.push([Math.cos(a) * w / 2, .82 + Math.sin(a) * .44]); } pts.push([-w / 2, .82]);
    add('paint', plate(pts, .06, IRON, [], near ? .012 : 0)); for (const s of [0, 1]) inside(at(0, 0, s ? -.034 : .034, s ? Math.PI : 0), () => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0] * .95, .03 + p[1] * .95))), 1).toNonIndexed(), P = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < P.count; i++) u.setXY(i, P.getX(i) / w / .97 + .5, Math.min(1, (P.getY(i) - .02) / 1.24)); pic(sign, SIGN, HANG, k.paint(g, 0xffffff)); });
    // bracket: bar from the wall (local +x side is the wall), arch of scrolls on top, tie rod
    const Y = 1.42; add('paint', rod([-.6, Y, 0], [.8, Y, 0], .02, IRON), box(.05, .3, .12, IRON, .78, Y, 0)); if (!near) return; for (const s of [-1, 1]) add('paint', rod([s * .3, 1.16, 0], [s * .3, Y, 0], .009, IRON), bead(.03, IRON, -.62, Y, 0));
    add('paint', tube([[-.52, Y, 0], [-.42, Y + .14, 0], [0, Y + .27, 0], [.42, Y + .14, 0], [.52, Y, 0]], .014, IRON, 14, 5), tube([[-.42, Y + .02, 0], [-.3, Y + .1, 0], [0, Y + .19, 0], [.3, Y + .1, 0], [.42, Y + .02, 0]], .01, IRON, 14, 5), rod([.8, Y + .75, 0], [-.1, Y + .27, 0], .008, IRON), rod([.0, Y + .25, 0], [0, Y + .42, 0], .012, IRON)); for (const s of [-1, 1]) { const c = (x0, y0, r, d) => tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11, a = d * t * 7, q = r * (1 - .75 * t); return [s * (x0 + Math.cos(a) * q), y0 + Math.sin(a) * q, 0]; }), .009, IRON, 16, 4); add('paint', c(.52, Y + .1, .09, 1), c(.18, Y + .1, .075, -1), c(.07, Y + .34, .06, 1)); add('gold', bead(.022, GILT, s * .52, Y + .1, 0)); } add('gold', bead(.035, GILT, 0, Y + .45, 0)); });
  M = BATE; hanging(6.55, 4.82); M = FRITH; hanging(3.42, 4.82);
  // corner lantern on a swan-neck of wrought iron
  M = BATE; inside(at(W, 0, 0, Math.PI / 4), () => { const z = .82, y = 5.98; add('paint', box(.1, .42, .06, IRON, 0, 6.12, .02), tube([[0, 6.0, .03], [0, 6.25, .16], [0, 6.75, .22], [0, 7.02, .45], [0, 6.98, .74], [0, 6.84, z]], .024, IRON, near ? 20 : 8, near ? 7 : 4));
    if (near) { const c = (y0, z0, r, d, a0) => tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11, a = a0 + d * t * 6.6, q = r * (1 - .75 * t); return [0, y0 + Math.sin(a) * q, z0 + Math.cos(a) * q]; }), .012, IRON, 18, 5); add('paint', c(6.78, .4, .15, 1, 1.4), c(6.4, .2, .11, -1, 0), c(7.08, .62, .09, 1, 3)); }
    const n = 6; add('glow', cyl(.17, .095, .4, 0xffc266, n, 0, y + .28, z)); add('paint', cyl(.03, .25, .17, IRON, n, 0, y + .6, z), cyl(.25, .23, .035, IRON, n, 0, y + .5, z), cyl(.13, .1, .05, IRON, n, 0, y + .06, z), bead(.035, IRON, 0, y + .72, z), rod([0, y + .7, z], [0, 6.86, z], .015, IRON), cyl(.02, .06, .08, IRON, n, 0, y, z)); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; add('paint', rod([Math.sin(a) * .11, y + .07, z + Math.cos(a) * .11], [Math.sin(a) * .205, y + .5, z + Math.cos(a) * .205], .012, IRON, .012, 4)); } });
  // pavement board by the corner
  if (near) { M = FRITH; inside(at(.95, 0, .52, -.12), () => { for (const s of [1, -1]) inside(at(0, 0, 0, s > 0 ? 0 : Math.PI).multiply(new THREE.Matrix4().makeRotationX(-.2).setPosition(0, 0, .2)), () => { add('matte', box(.56, 1.0, .03, 0x3a2716, 0, .52, 0)); card(dull, DULL, BOARD, .5, .86, 0, .55, .018); }); }); }

  const glass = k.decal(k.merge(lit), ...LIT, drawLit, { glow: 1.5, shiny: true, rough: .1, key: 'dogduck-lit' }); glass.mat.color.setScalar(.2); glass.mat.emissive.setScalar(.5); stir(glass.mat);
  const tiles = k.decal(k.merge(glaze), 1024, 512, drawGlaze, { shiny: true, rough: .5, key: 'dogduck-glaze' }), t = tiles.mat.map; t.wrapS = t.wrapT = THREE.RepeatWrapping; tiles.mat.polygonOffset = false; tiles.mat.userData.noShadow = false;
  return { parts, extra: [tiles, glass, k.decal(k.merge(sign), ...SIGN, drawSign, { glow: .22, rough: .6, key: 'dogduck-sign' }), k.decal(k.merge(dull), ...DULL, drawDull, { rough: .6, key: 'dogduck-dull' })] };
}
