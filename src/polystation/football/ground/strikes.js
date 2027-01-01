// What a kick, a wall, a post or a hard tackle throws up. Each recipe only says how much, how fast and which way; effects.js and rings.js draw it.
import { PITCH } from './size.js';
import { DUST, CRUMB, SPARK, STREAK, GLINT } from './effects.js';
import { FLAT, ALONG_X, ALONG_Z } from './rings.js';
import { WHITE, PALE, VIOLET, STEEL, ASH, RUBBER, TUFT_GREEN, EARTH, CHALK, clamp, quiet } from './paint.js';

const L = PITCH.L / 2, W = PITCH.W / 2, WALL = PITCH.WALL;
const SHOT = .5, THUNDER = .82; // power from which a kick is a shot, and a thunderbolt
const OTHERS = .7;                        // share a strike by the other side gets
const LOW = .45;                          // m: a ball struck higher than this leaves the turf alone

export function makeStrikes(bits, rings) {
  const { put, any } = bits, face = { x: 0, z: 0, way: FLAT }; // the wall just struck: which way it looks
  const pick = i => i % 5 < 2 ? RUBBER : i % 5 === 3 ? TUFT_GREEN : EARTH;
  /** Crumb and dust from the turf, thrown towards (dx, dz). */
  function burst(x, z, dx, dz, k, crumbs, puffs) {
    for (let i = 0; i < crumbs; i++) { const f = any(-.5, 3.6) * k; put(CRUMB, x + any(-.1, .1), .03, z + any(-.1, .1), dx * f + any(-1.1, 1.1) * k, any(.7, 1.4 + 2.6 * k), dz * f + any(-1.1, 1.1) * k, pick(i), any(.016, .036), 1, any(.45, .95)); }
    for (let i = 0; i < puffs; i++) { const f = any(-.2, 1.8) * k; put(DUST, x + any(-.12, .12), .06, z + any(-.12, .12), dx * f + any(-.8, .8) * k, any(.2, .9), dz * f + any(-.8, .8) * k, EARTH, any(.22, .34 + .34 * k), any(.2, .36), any(.4, .85)); }
  }
  /** Which wall is that, seen from inside? */
  function wallAt(x, z) { if (L - Math.abs(x) < W - Math.abs(z)) { face.x = x > 0 ? -1 : 1; face.z = 0; face.way = ALONG_X; } else { face.x = 0; face.z = z > 0 ? -1 : 1; face.way = ALONG_Z; } return face; }

  return {
    burst, wallAt,
    /** A kick leaves the foot at (x, y, z) with speed (vx, vy, vz). */
    kick(x, y, z, vx, vy, vz, power, shot, mine) {
      const v = Math.hypot(vx, vy, vz) || 1, flat = Math.hypot(vx, vz) || 1, dx = vx / flat, dz = vz / flat;
      if (!shot || power < SHOT) { if (y < LOW) burst(x, z, dx, dz, .26 + .5 * power, Math.round(3 + 10 * power), power > .2 ? 1 : 0); return; } // every pass scuffs the turf, harder ones more
      const big = power > THUNDER, k = clamp((power - SHOT) / (1 - SHOT)) * (mine ? 1 : OTHERS), low = y < LOW;
      if (low) { burst(x, z, dx, dz, .6 + .5 * k, Math.round(16 + 26 * k + (big ? 26 : 0)), Math.round(4 + 7 * k + (big ? 5 : 0))); rings.shock(x, 0, z, FLAT, .2, .9 + 1.1 * k + (big ? .9 : 0), .26 + .12 * k, .5 + .4 * k); if (big) rings.shock(x, 0, z, FLAT, .1, 1.5, .3, .6, 1, .06); }
      const n = Math.round(5 + 7 * k + (big ? 8 : 0)), sx = -dz, sz = dx;
      for (let i = 0; i < n; i++) { const a = any(0, 6.28), r = any(.14, .42 + .2 * k), s = Math.cos(a) * r, up = Math.sin(a) * r, f = any(.35, .75), spread = any(.6, 2); put(STREAK, x + sx * s + dx * .3, Math.max(.05, y + .1 + up), z + sz * s + dz * .3, vx * f + sx * s * spread * 4, vy * f + up * spread * 4, vz * f + sz * s * spread * 4, i % 3 ? PALE : WHITE, any(.5, 1 + .9 * k), .5 + .35 * k, any(.13, .22 + .06 * k)); }
      if (!quiet.matches) put(GLINT, x, y + .1, z, vx / v, 0, vz / v, PALE, .3 + .35 * k + (big ? .35 : 0), .9, .11 + (big ? .04 : 0));
    },
    /** The ball meets a board or the mesh. k 0..1. */
    wall(x, y, z, part, k) {
      if (part === 'roof' || k < .12) return; const f = wallAt(x, z), wx = Math.abs(f.x) ? Math.sign(x) * (L - .04) : x, wz = Math.abs(f.z) ? Math.sign(z) * (W - .04) : z, board = part === 'board';
      const n = Math.round((board ? 16 : 7) * k) + 2;
      for (let i = 0; i < n; i++) put(board ? CRUMB : SPARK, wx, y + any(-.08, .08), wz, f.x * any(.6, 4) * k + f.z * any(-2, 2) * k, any(-.6, 2.6) * k, f.z * any(.6, 4) * k + f.x * any(-2, 2) * k, board ? (i & 1 ? CHALK : EARTH) : STEEL, board ? any(.01, .02) : .008, board ? 1 : .8, any(.3, .7));
      if (!board) return;
      rings.shock(wx + f.x * .03, y, wz + f.z * .03, f.way, .12, .45 + .65 * k, .28, .75 * k + .1, .6);
      for (let i = 0; i < 2 + 3 * k; i++) put(DUST, wx + f.x * .1, y, wz + f.z * .1, f.x * any(.4, 2) * k, any(-.2, .7), f.z * any(.4, 2) * k, ASH, any(.2, .4), .34 * k, any(.35, .7));
      if (k > .45) for (let i = 0, m = Math.round(12 * k); i < m; i++) { const s = any(-1.4, 1.4), j = i * .012; put(DUST, wx + f.z * s, WALL + .04, wz + f.x * s, f.x * any(.1, .5), any(-.9, -.1), f.z * any(.1, .5), ASH, any(.14, .3), .3 * k, any(.6, 1.1), j); } // what lay on top of the board comes down
    },
    /** Off the frame of the goal. */
    post(x, y, z, k) {
      const s = x > 0 ? -1 : 1, n = Math.round(16 + 42 * k);
      for (let i = 0; i < n; i++) put(SPARK, x + s * .06, y, z, s * any(-1, 6.5) * (.4 + .6 * k), any(-1.5, 5.5) * (.4 + .6 * k), any(-4.5, 4.5) * (.4 + .6 * k), i % 4 ? WHITE : VIOLET, any(.007, .013), 1, any(.25, .4 + .5 * k));
      rings.shock(x + s * .12, y, z, ALONG_X, .1, .6 + 1.1 * k, .3, .55 + .35 * k, .5); if (!quiet.matches) put(GLINT, x + s * .1, y, z, 0, 0, 0, PALE, .5 + .5 * k, 1, .16);
    },
    /** Two men and a ball: a won tackle. */
    crunch(x, z, k) { for (let i = 0; i < 3; i++) { const a = any(0, 6.28); burst(x, z, Math.cos(a), Math.sin(a), .5 + .4 * k, Math.round(8 + 6 * k), Math.round(2 + 3 * k)); } rings.shock(x, 0, z, FLAT, .2, .7 + .8 * k, .28, .35 + .35 * k); },
    /** A good thing done by a man: a ring at his feet, and streaks upwards when it is a nutmeg. */
    flair(x, z, k, streaks) { rings.shock(x, 0, z, FLAT, .3, .9 + .9 * k, .4, .5 + .4 * k, 1); for (let i = 0; i < streaks; i++) { const a = i / streaks * 6.28 + any(-.2, .2), c = Math.cos(a), s = Math.sin(a); put(STREAK, x + c * .4, .15, z + s * .4, c * 3.2, any(1.5, 3.4), s * 3.2, i & 1 ? VIOLET : WHITE, any(.6, 1.1), .9, any(.26, .42)); } },
  };
}
