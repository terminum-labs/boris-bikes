// What drink does to the hands, the feet and the head: steering that wanders, brakes that come late, a view that will not stay level. Nothing here runs when sober.
import { clamp, damp, lerp, hash } from '../../data.js';
import { rise } from './drunk.js';
const still = matchMedia('(prefers-reduced-motion: reduce)');
/** A smooth random line, -1..1. */
const wave = (x, k) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return lerp(hash(i, k), hash(i + 1, k), s) * 2 - 1; };
// at pints:       0  1     3     5     6     8     11
const DRIFT = [0, 0, .15, .30, .38, .52, .72], // how far the bars wander, out of 1
  PULL = [0, 0, 0, 0, .13, .21, .32], // a steady lean to one side
  LAG = [0, 0, 0, 0, .13, .28, .55], // seconds the hands are behind the wish
  LATE = [0, 0, 0, .2, .3, .5, .8], // seconds before the brakes bite
  ROLL = [0, .002, .016, .032, .042, .066, .105], // the head, radians
  NOD = [0, .001, .007, .015, .021, .033, .05],
  DULL = [0, .12, .8, 1.6, 1.9, 2.4, 2.9], // the ears: 18 kHz falls to about 1 kHz
  VEER = [0, 0, .16, .32, .42, .62, .9]; // on foot: radians a second, and share of the pace
export class Sway {
  constructor(drunk, sound) { this.drunk = drunk; this.sound = sound; this.t = 0; this.side = 1; this.turnIn = 8; this.sober(); }
  sober() { this.on = false; this.drift = this.pull = this.hand = this.held = this.lean = this.stray = 0; }
  update(dt) {
    const L = this.drunk.level; this.ears(L); if (!L) return this.on && this.sober();
    this.on = true; this.t += dt; const t = this.t; this.drift = clamp(wave(t * .42, 61) * 1.15 + wave(t * 1.05, 62) * .35, -1, 1) * rise(L, DRIFT);
    if ((this.turnIn -= dt) < 0) { this.turnIn = 7 + hash(Math.floor(t * 10), 63) * 9; this.side = -this.side; } this.pull = damp(this.pull, this.side * rise(L, PULL), .9, dt);
    this.lean = damp(this.lean, this.drift + this.pull, 3, dt); this.stray = clamp(wave(t * .55, 64) * 1.2, -1, 1) * rise(L, VEER) + this.pull * .8;
  }
  /** The world goes a little under water. The filter is only in the way while there is drink to hear. */
  ears(L) {
    const m = this.sound.m; if (!m || !L && !this.lp) return; const to = f => { m.out.disconnect(); m.out.connect(f || m.c.destination); }; if (!L) { to(); this.lp.disconnect(); this.lp = null; return; }
    if (!this.lp) { this.lp = new BiquadFilterNode(m.c, { type: 'lowpass', frequency: 18000, Q: .4 }); to(this.lp); this.lp.connect(m.c.destination); } m.to(this.lp.frequency, 18000 * Math.exp(-rise(L, DULL)), .8);
  }
  /** The bike. Takes what the rider asks for and gives back what their hands do; keys and thumbs alike. */
  ride(I, dt, v) {
    if (!this.on) return; const L = this.drunk.level, lag = rise(L, LAG), late = rise(L, LATE), go = clamp(Math.abs(v) / 3, 0, 1);
    this.hand = lag > .004 ? damp(this.hand, I.steer, 1 / lag, dt) : I.steer; I.steer = clamp(this.hand + (this.drift + this.pull) * go, -1, 1);
    this.held = I.brake ? this.held + dt : 0; if (I.brake && this.held < late) { I.brake = false; I.brakeHeld = 0; } else if (I.brake) I.brakeHeld = this.held - late;
  }
  /** The head, once the camera has been placed. tip is the blackout: right over on to one side. */
  view(camera, tip = 0) {
    if (!this.on && !tip) return; const L = this.on ? this.drunk.level : 0, m = still.matches ? .25 : 1, t = this.t, r = camera.rotation, a = rise(L, ROLL) * m, b = rise(L, NOD) * m;
    r.z += (Math.sin(t * .83) * .6 + wave(t * .31, 65) * .7) * a - this.lean * a * 1.1 - tip * tip * (3 - 2 * tip) * 1.75 * (still.matches ? .15 : 1); r.x += (Math.sin(t * .61 + 1) * .5 + wave(t * .37, 66) * .7) * b - tip * tip * .35 * m; r.y += (Math.sin(t * .47 + 2) * .6 + wave(t * .29, 67) * .8) * b * 1.3;
  }
}
