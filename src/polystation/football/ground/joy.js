// The party after a goal: paper from the corners in waves, streamers, smoke behind the net and cameras going off along the fence. A goal against you gets a handful of grey paper and nothing more.
import { PITCH } from './size.js';
import { PAPER, SMOKE, GLINT, STREAK } from './effects.js';
import { FLAT } from './rings.js';
import { PAPERS, WHITE, PALE, STEEL, ASH, quiet } from './paint.js';

const L = PITCH.L / 2, W = PITCH.W / 2, G = PITCH.GOAL_W / 2;
const WAVES = [-.1, .42, .95, 1.6];         // s after the goal at which the cannons fire; the first is already in the air, since time runs slowly just then
const PER_WAVE = 300, RIBBONS = 11;       // pieces of paper, and streamers, of both corners together at size 1
const RAIN = 420;                         // pieces let go under the roof net, so that it comes down on everybody
const BIG = { golden: 1, hattrick: 1, late: 1 }; // goals for which the far corners fire too
const SMOKES = 38, FLASHES = 34;          // puffs; cameras, over the seconds below
const SNAP = 3.2;                         // s in which the cameras go off
const LESS = .05;                         // share of the paper for a goal against

export function makeJoy(bits, streamers, rings, spots) {
  const { put, any } = bits;
  /** One shot of both cannons at an end. */
  function cannons(end, paper, ribbons, late, grey) {
    for (let i = 0; i < paper; i++) { const s = i & 1 ? 1 : -1, c = grey ? (i % 3 ? STEEL : ASH) : PAPERS[Math.floor(any(0, PAPERS.length))], f = any(.25, 1); put(PAPER, end * (L - .4), 1.35, s * (W - .5), -end * f * any(2, 24), any(4, 11) * (.5 + .5 * f), -s * f * any(1, 18), c, any(.06, .1), 1, any(3.2, 5.4), late + any(0, .1)); }
    for (let i = 0; i < ribbons; i++) { const s = i & 1 ? 1 : -1; streamers.throw(end * (L - .4), 1.35, s * (W - .5), -end * any(5, 19), any(6, 10), -s * any(3, 14), i % 3, late + any(0, .08)); }
    if (!grey) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) put(STREAK, end * (L - .4), 1.35, s * (W - .5), -end * any(5, 15), any(7, 13), -s * any(4, 13), i & 1 ? WHITE : PALE, any(.8, 1.7), .8, any(.16, .28), late); // the bang itself
  }
  function smoke(end, k) { for (let i = 0, n = Math.round(SMOKES * k); i < n; i++) { const z = (i & 1 ? 1 : -1) * any(.3, G + 1.6); put(SMOKE, end * (L + any(1.25, 1.75)), any(.1, .4), z, end * any(-.3, .5), any(1.6, 4.6), any(-.9, .9), i % 3 ? ASH : STEEL, any(1, 2.1), .62, any(1.6, 3), any(0, 1.1)); } }
  function cameras(k, seconds) { if (quiet.matches || !spots.length) return; for (let i = 0, n = Math.round(FLASHES * k); i < n; i++) { const p = spots[Math.floor(any(0, spots.length))]; put(GLINT, p.x + any(-.15, .15), any(1.35, 1.7), p.z, 0, 0, 0, PALE, any(.3, .6), 1, .13, any(.1, seconds)); } }
  return {
    /** end: which goal, -1 or 1. k: how big, 0..1. */
    goal(end, k, how, mine) {
      if (!mine) { cannons(end, Math.round(PER_WAVE * LESS), 0, .15, true); return; }
      const waves = k >= 1 ? 4 : k > .85 ? 3 : 2, most = PER_WAVE * (.55 + .45 * k); for (let i = 0; i < waves; i++) cannons(end, Math.round(most * (1 - i * .16)), Math.round(RIBBONS * k * (i < 3 ? 1 : 0)), WAVES[i], false);
      if (BIG[how]) cannons(-end, Math.round(most * .6), 6, .7, false);
      for (let i = 0, n = Math.round(RAIN * k); i < n; i++) put(PAPER, any(-L, L) * .95, any(3.7, 4.4), any(-W, W) * .95, any(-.6, .6), any(-.4, 0), any(-.6, .6), PAPERS[Math.floor(any(0, PAPERS.length))], any(.055, .09), 1, any(3.8, 5.6), any(-.3, 1.9));
      smoke(end, k); cameras(k, SNAP); rings.shock(end * L, 0, 0, FLAT, .5, 5 + 4 * k, .8, .7, .9);
    },
    /** In a replay: smoke, cameras and the ring, but never paper, so nothing hides the goal and none is left at the kick-off. */
    again(end, k, mine) { if (!mine) return; smoke(end, k * .6); cameras(k * .5, .6); rings.shock(end * L, 0, 0, FLAT, .5, 5 + 4 * k, .8, .7, .9); },
    /** Both ends at once: the match is won. */
    won() { for (const e of [-1, 1]) { cannons(e, 130, 8, .1, false); cannons(e, 110, 6, .9, false); } cameras(1, 4); },
  };
}
