// Shirt and shorts that arrive a little after the body does: metres and radians, seen from the player; skin.js hangs three soft bones on them.
import { Vector3 } from 'three';
import { CHEST, THIGH } from './rig.js';
import { clamp } from './maths.js';
import { Spring } from './springs.js';

const SHIRT = [3.1, .3, .034], SHORTS = [4.2, .3, .16]; // swings a second, damping, most
const JERK = 60; // m/s² the body may pass on
const AIR = .0032; // m the shirt trails for every m/s
const KNEE = .01; // share of a thigh's speed that its cloth misses

export class Cloth {
  constructor() { this.shirt = new Vector3(); this.leg = [0, 0]; this.sides = ['x', 'y', 'z'].map(k => ({ k, s: new Spring(...SHIRT) })); this.thighs = THIGH.map(j => ({ j, s: new Spring(...SHORTS) })); this.fresh = true; }
  still() { this.fresh = true; for (const p of [...this.sides, ...this.thighs]) p.s.still(); }
  /** push: the player's own acceleration; speed: as he sees it, x ahead and z right. */
  step(dt, W, P, push, speed) {
    const rate = (p, k, now) => { const v = this.fresh ? 0 : (now - p[k]) / dt; p[k] = now; return v; };
    for (const p of this.sides) { const { k } = p, a = rate(p, 'speed', rate(p, 'at', P[CHEST][k])) + push[k]; this.shirt[k] = p.s.step(dt, -speed[k] * AIR, clamp(a, -JERK, JERK) * -.45); }
    this.thighs.forEach((t, l) => { const q = W[t.j]; this.leg[l] = t.s.step(dt, clamp(rate(t, 'at', 2 * Math.atan2(q.z, q.w)), -14, 14) * -KNEE); }); this.fresh = false;
  }
}
