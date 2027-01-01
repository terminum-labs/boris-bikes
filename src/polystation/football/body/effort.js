// The body behind a kick or a knock: the trunk winds up and is carried round, a hard shot takes both feet off the ground, a crunch throws a man sideways.
import { ARM, CHEST, FORE, HEAD } from './rig.js';
import { clamp, damp, roll, smooth, tip, twist } from './maths.js';
import { Spring } from './springs.js';

const KICK = { shoot: 1, finesse: .8, volley: .9, loft: .6, pass: .32, through: .38 }; // share of the full swing of the body
const COIL = .55; // share of the wind-up while the player holds the button
const HOP = { shot: .05, thunder: .22 }, G = 9.81; // m the feet leave the ground
const HIT = 10, SHOVE = 6, TURN = 10; // rad/s given to the trunk by a full crunch, to the winner's shoulder, and to the twist
const LAG = .011, LAG_MOST = .2; // rad of head for every m/s² of the body; rad

export class Effort {
  constructor() {
    this.steady = this.foot = this.big = 1; this.seq = -1; this.f = new Spring(1.5, .32, .5); this.r = new Spring(1.5, .32, .5); this.turn = new Spring(2.3, .4, .6); this.dip = new Spring(2.6, .55, .12);
    this.nodF = new Spring(3, .32, LAG_MOST); this.nodR = new Spring(3, .32, LAG_MOST); this.still();
  }
  still() { this.wind = this.carry = this.air = this.high = 0; this.hop = 9; for (const s of [this.f, this.r, this.turn, this.dip, this.nodF, this.nodR]) s.still(); }

  /** The ball has left this man's foot hard. Kept by the number of the act, so a replay jumps too. */
  shot(seq, thunder, size) { this.seq = seq; this.high = thunder ? HOP.thunder : HOP.shot * size; this.big = thunder ? 1.25 : 1; }
  /** Knocked by a blow that travels along (f, r), seen from the player; or, if he won, a shoulder dropped into the man on that side. */
  hit(f, r, size, won) { const push = (won ? SHOVE : HIT) * size; this.f.v += f * push; this.r.v += r * push; this.turn.v += Math.sign(r || -1) * TURN * (won ? -.7 : 1) * size; this.dip.v -= (won ? .35 : .5) * size; }

  /** A: the act being played, or null. coil: 0..1 while a shot is being held. */
  step(dt, A, coil) {
    const k = KICK[A?.name] ?? 0, mine = A?.seq === this.seq, after = A ? A.t - A.contact : 0; let wind = coil * COIL, carry = 0;
    if (k) { this.foot = A.foot ? 1 : -1; wind = after < 0 ? k * smooth(0, A.contact * .45, A.t) * smooth(A.contact * 1.15, A.contact * .5, A.t) : 0; if (after >= 0) carry = k * (mine ? this.big : 1) * smooth(.5, .2, after); }
    this.wind = damp(this.wind, wind, k ? 55 : 14, dt); this.carry = damp(this.carry, carry, carry > this.carry ? 26 : 9, dt); this.steady = damp(this.steady, A?.spec.strike ? 0 : 1, 60, dt); // he who goes for the ball gets his hips under control after a knock
    this.hop = !mine ? this.hop + dt : after < 0 ? 9 : after; const t = this.hop, was = this.air; this.air = Math.max(0, (Math.sqrt(2 * G * this.high) - G / 2 * t) * t); if (was && !this.air) this.dip.v -= 5 * this.high; // sinks on landing
    for (const s of [this.f, this.r, this.turn, this.dip]) s.step(dt);
  }

  /** Turns the trunk and arms of the pose q. */
  swing(q) {
    const m = this.foot, w = this.wind, c = this.carry, chest = q[CHEST], near = q[ARM[m > 0 ? 1 : 0]], far = q[ARM[m > 0 ? 0 : 1]], f = this.f.x, r = this.r.x, hips = .35 * this.steady, loose = Math.min(1, Math.hypot(f, r) * 1.8);
    tip(chest, .24 * w - .34 * c); twist(chest, m * (.5 * w - .62 * c)); roll(far, m * (.85 * w + .41 * c)); tip(far, .75 * c - .5 * w); tip(near, .45 * w - .8 * c); roll(near, -m * (.25 * w + .52 * c));
    tip(q[0], -f * hips); roll(q[0], r * hips); tip(chest, -f * .75); roll(chest, r * .75); twist(chest, -this.turn.x);
    ARM.forEach((a, s) => { roll(q[a], (s ? -1 : 1) * loose * .7); tip(q[FORE[s]], loose * .5); });
  }
  /** The head comes after the body. push: on the body in m/s², seen from the player. */
  nod(dt, push, W) { const lag = v => clamp(-v * LAG, -LAG_MOST, LAG_MOST); tip(W[HEAD], -this.nodF.step(dt, lag(push.x + this.f.v * 5))); roll(W[HEAD], this.nodR.step(dt, lag(push.z + this.r.v * 5))); }
}
