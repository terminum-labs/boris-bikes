// The football's made sounds, worked out as numbers the way src/sound/cook.js does it.
// Every recipe gives mono or stereo numbers with a peak of PEAK; the desk in sound.js decides how loud each one is.
import { bq, dice } from '../../../sound/cook.js';
const SR = 32000, TAU = Math.PI * 2;
const PEAK = .8;
const F = sec => new Float32Array(Math.round(sec * SR));

/** A struck thing: a tone that dies away, and may sag in pitch as it does (bend = share of the pitch it starts above). */
function ring(d, at, f, dec, a, bend = 0) { let p = 0; const s = at * SR | 0, n = Math.min(d.length - s, dec * 7 * SR | 0); for (let i = 0; i < n; i++) { const t = i / SR; p += f * (1 + bend * Math.exp(-t / .012)) / SR; d[s + i] += Math.sin(p * TAU) * a * Math.exp(-t / dec) * Math.min(1, i / 12); } }
/** Noise that dies away. lp 0..1 is how bright. */
function puff(d, at, dec, a, r, lp = .5, rise = .0006) { let s = 0; const o = Math.max(0, at * SR | 0), n = Math.min(d.length - o, dec * 6 * SR | 0); for (let i = 0; i < n; i++) { const t = i / SR; s += (r() * 2 - 1 - s) * lp; d[o + i] += s * a * Math.exp(-t / dec) * Math.min(1, t / rise); } }
function finish(...ch) { let m = 0; for (const d of ch) for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); const e = Math.min(ch[0].length, .015 * SR | 0); for (const d of ch) { for (let i = 0; i < d.length; i++) d[i] *= PEAK / (m || 1); for (let i = 0; i < e; i++) d[d.length - 1 - i] *= i / e; } return { sr: SR, ch }; }
/** One hit, laid on a stretch of silence of so many s. Each of several has dice of its own. */
const struck = (seed, sec, lay) => (k = 0) => { const d = F(sec); lay(d, dice(seed + k), k); return finish(d); };
const several = (name, n, f) => Object.fromEntries(Array.from({ length: n }, (_, k) => [name + k, () => f(k)]));

/** Air rushing: noise through a filter whose pitch follows f(u), loudness a(u), u 0..1. wide = 0 a whistle, 1 a wind. */
function rush(sec, seed, f, a, wide = .6) { const r = dice(seed), d = F(sec), n = d.length; let lo = 0, bp = 0; for (let i = 0; i < n; i++) { const u = i / n, k = 2 * Math.sin(Math.PI * Math.min(f(u), 5200) / SR); lo += k * bp; const hi = r() * 2 - 1 - lo - wide * bp; bp += k * hi; d[i] = bp * a(u); } return d; }
/** A tone that slides: f(u) hertz. */
function slide(d, at, sec, f, a, bright = 0) { let p = 0; const s = at * SR | 0, n = Math.min(d.length - s, sec * SR | 0); for (let i = 0; i < n; i++) { const u = i / n; p += f(u) / SR; const w = Math.sin(p * TAU); d[s + i] += (w + bright * Math.sin(p * 2 * TAU) * .5 + bright * w ** 3 * .5) * a * Math.min(1, i / 90) * (1 - u) ** 1.6; } }
const over = (d, ...more) => { for (const e of more) for (let i = 0; i < Math.min(d.length, e.length); i++) d[i] += e[i]; return d; };
const bell = (u, at, w) => Math.exp(-(((u - at) / w) ** 2));

/** A referee's whistle: two reeds a little apart, a pea chopping the air, breath underneath. */
function whistle(sec, seed) {
  const r = dice(seed), d = F(sec + .12), n = d.length; let p = 0, q = 0, pea = 0, air = 0;
  for (let i = 0; i < n; i++) { const t = i / SR, up = Math.min(1, t / .018), off = t > sec ? Math.exp(-(t - sec) / .018) : 1; pea += (31 + 5 * Math.sin(t * 9)) / SR; const c = .5 + .5 * Math.sin(pea * TAU), f = 2780 * (.94 + .06 * up) + 90 * c; p += f / SR; q += f * 1.069 / SR; air += (r() * 2 - 1 - air) * .6; d[i] = (Math.sin(p * TAU) * .6 + Math.sin(q * TAU) * .45 + Math.sin(p * 2 * TAU) * .08 + air * .16) * (.45 + .55 * c) * up * off; }
  return finish(d);
}
export const NOISES = {
  // ---- the ball. A pass is a round thud, a shot adds the slap of leather and a deeper body
  ...several('fbPass', 3, struck(900, .22, (d, r, k) => { ring(d, 0, 118 + k * 7, .03, 1, .5); ring(d, 0, 262 + k * 13, .014, .4); puff(d, 0, .008, .7, r, .22); })),
  ...several('fbShot', 3, struck(910, .36, (d, r, k) => { ring(d, 0, 74 + k * 5, .062, 1.1, .9); ring(d, 0, 171 + k * 8, .026, .6, .3); puff(d, 0, .011, 1.5, r, .55); puff(d, .002, .035, .32, r, .16); ring(d, .001, 640 + k * 40, .006, .35); })),
  ...several('fbTouch', 3, struck(920, .12, (d, r, k) => { ring(d, 0, 165 + k * 16, .015, 1, .25); puff(d, 0, .004, .5, r, .18); })),
  ...several('fbBounce', 2, struck(930, .2, (d, r, k) => { ring(d, 0, 142 + k * 11, .026, 1, .3); ring(d, 0, 395 + k * 20, .013, .28); puff(d, 0, .004, .6, r, .4); })),
  // ---- what it hits
  ...several('fbBoard', 3, struck(940, .42, (d, r, k) => { for (const [f, t, a] of [[92, .06, 1], [148, .045, .7], [233, .03, .55], [371, .018, .4], [612, .01, .25]]) ring(d, 0, f * (1 + (r() - .5) * .12), t, a); puff(d, 0, .005, 1.1, r, .5); for (let i = 1; i < 4; i++) puff(d, .03 * i + r() * .01, .004, .28 / i, r, .4); })),   // the loose bolts answer a moment later
  ...several('fbMesh', 3, struck(950, .95, (d, r, k) => { for (let i = 0; i < 120; i++) { const t = r() ** 2.1 * .8, a = (1 - t) ** 3 * (.25 + r()); ring(d, t, 1500 + r() * 4200, .004 + r() * .012, a * .5); if (i % 3 === 0) puff(d, t, .002, a * .6, r, .7); } for (const f of [410, 683, 1120]) ring(d, 0, f * (1 + (r() - .5) * .1), .05, .5); })),
  ...several('fbPost', 2, k => { const r = dice(960 + k), d = F(1.1), f = 415 + k * 26; for (const [m, t, a] of [[1, .22, .9], [2.42, .17, .7], [4.31, .1, .5], [6.7, .05, .32], [9.3, .02, .2]]) { ring(d, 0, f * m, t, a); ring(d, 0, f * m * 1.006, t * .9, a * .5); } puff(d, 0, .004, 1, r, .7); ring(d, 0, 120, .03, .7); return finish(d); }),
  ...several('fbNet', 2, k => { const r = dice(970 + k), d = F(.75), h = F(.75); puff(h, 0, .11, 1, r, .8, .03); const s = bq(h, SR, 'bp', 2400, .5, true); for (let i = 0; i < d.length; i++) d[i] = s[i]; for (let i = 0; i < 14; i++) puff(d, .03 + r() ** 1.4 * .45, .006, .22 * r(), r, .5); ring(d, .01, 96, .05, .35); return finish(d); }),
  // ---- the players
  ...several('fbSlide', 2, k => { const r = dice(980 + k), h = F(.7); puff(h, 0, .16, 1, r, .7, .05); const a = bq(h, SR, 'bp', 1100 + k * 160, .6, true), b = bq(h, SR, 'bp', 3600, .8, true), d = F(.7); for (let i = 0; i < d.length; i++) d[i] = (a[i] + b[i] * .5) * (.75 + .25 * Math.sin(i / SR * 190)); return finish(d); }),
  ...several('fbTackle', 2, struck(990, .3, (d, r, k) => { ring(d, 0, 104 + k * 9, .04, 1, .6); ring(d, .012, 330 + k * 30, .012, .6); puff(d, 0, .007, 1, r, .35); puff(d, .018, .02, .7, r, .22); })),
  ...several('fbGlove', 2, struck(1000, .2, (d, r, k) => { puff(d, 0, .012, 1.3, r, .42); ring(d, 0, 210 + k * 20, .02, .8, .3); })),
  // ---- the referee
  fbWhistleShort: () => whistle(.2, 1010), fbWhistle: () => whistle(.5, 1011), fbWhistleLong: () => whistle(1.05, 1012),
  // ---- the menus
  fbMove: struck(1060, .07, (d, r) => { ring(d, 0, 1320, .008, 1, .35); ring(d, 0, 2640, .004, .5); puff(d, 0, .0015, .9, r, .9); }),
  fbOk: struck(1061, .3, (d, r) => { puff(d, 0, .002, 1, r, .9); ring(d, 0, 110, .03, .8, .8); ring(d, 0, 659, .03, .7); ring(d, .045, 988, .06, .9); ring(d, .045, 1976, .025, .3); }),
  fbBack: struck(1062, .2, (d, r) => { puff(d, 0, .002, .8, r, .8); ring(d, 0, 740, .02, .9); ring(d, .04, 494, .035, 1); }),
  fbStat: struck(1063, .12, (d, r) => { puff(d, 0, .0015, 1, r, .8); ring(d, 0, 880, .014, 1, .2); ring(d, 0, 175, .012, .7, .6); }),
  // ---- the punch under a hard hit: the snap, the low thump, the crack of a thunderbolt, and a body going down
  ...several('fbSnap', 2, struck(1100, .06, (d, r, k) => { puff(d, 0, .0022, 1.4, r, .95, .0002); puff(d, .0012, .006, .5, r, .5); ring(d, 0, 1900 + k * 260, .003, .5); })),
  fbThump: struck(0, .5, d => { slide(d, 0, .5, u => 42 + 95 * Math.exp(-u * 16), 1, .15); }),
  fbSub: struck(0, 1.1, d => { slide(d, 0, 1.1, u => 34 + 70 * Math.exp(-u * 14), 1, .25); }),
  fbCrack: struck(1110, .55, (d, r) => { puff(d, 0, .004, 2, r, .95, .0001); puff(d, .009, .012, 1, r, .8); for (let i = 0; i < 10; i++) puff(d, .02 + r() ** 1.5 * .3, .006, .5 * r(), r, .6); puff(d, .01, .09, .5, r, .25); }),
  ...several('fbFall', 2, struck(1120, .4, (d, r, k) => { ring(d, 0, 78 + k * 8, .055, 1, .8); puff(d, 0, .016, 1.3, r, .16); puff(d, .07 + k * .02, .03, .6, r, .12); ring(d, .075 + k * .02, 95, .03, .4); })),
  // ---- the air. A pass-by falls in pitch as it goes; slow motion goes down into the deep and comes back up
  ...several('fbWhoosh', 2, k => finish(rush(.75, 1130 + k, u => 420 + 1500 * bell(u, .36, .2) - 180 * u, u => bell(u, .38, .17), .45))),
  fbSlowIn: () => { const d = rush(.9, 1140, u => 1500 * (1 - u) ** 2.4 + 90, u => Math.min(1, u * 12) * (1 - u) ** 1.1, .5); slide(d, 0, .9, u => 40 + 90 * (1 - u) ** 2, .7); return finish(d); },
  fbSlowOut: () => { const d = rush(.55, 1141, u => 120 + 2300 * u ** 2.2, u => u ** 1.6 * Math.min(1, (1 - u) * 9), .5); return finish(d); },
  fbWipe: () => finish(over(rush(.62, 1150, u => 300 + 3200 * bell(u, .5, .22), u => bell(u, .48, .2), .55), (() => { const d = F(.62); ring(d, .3, 62, .07, .9, .7); return d; })())),
  // ---- shouts of the screen, made of plucked steel
  fbPluck: struck(1160, .7, (d, r) => { for (const [m, t, a] of [[1, .13, 1], [2, .07, .4], [3.01, .035, .18], [5.4, .012, .12]]) ring(d, 0, 392 * m, t, a); puff(d, 0, .002, .35, r, .7); }),
  fbCheeky: struck(0, .42, d => { slide(d, 0, .16, u => 520 + 420 * u, .8, .5); slide(d, .15, .26, u => 1180 - 520 * u * u, 1, .5); }),
  fbDrum: struck(1170, .7, (d, r) => { ring(d, 0, 68, .13, 1, .9); ring(d, 0, 112, .06, .45); puff(d, 0, .007, .7, r, .3); }),
  fbHeart: struck(0, .5, d => { ring(d, 0, 52, .05, 1, .7); ring(d, .17, 46, .045, .7, .6); }),
  * fbRing() { const r = dice(1180), d = F(3.2), f = 432; for (const [m, t, a] of [[1, .7, .8], [2.42, .5, .6], [4.31, .28, .45], [6.7, .12, .35], [9.3, .05, .25]]) { ring(d, 0, f * m, t, a); ring(d, 0, f * m * 1.0045, t * .92, a * .6); yield; } puff(d, 0, .004, 1.2, r, .8); ring(d, 0, 96, .06, 1, .5); return finish(d); },
  fbBoom: struck(1190, .7, (d, r) => { for (const [f, t, a] of [[54, .13, 1], [81, .1, .7], [127, .06, .5], [203, .03, .3]]) ring(d, 0, f, t, a, .3); puff(d, 0, .012, .8, r, .2); }),
};
