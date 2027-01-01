// Standing, walking, running, sideways and backwards, blended by speed and direction. Every cycle has its touchdown at 0 and its toe-off at 0.5,
// so blended steps stay in step; the share of a stride spent on the ground is set here by speed, and the rhythm follows so that the foot goes back exactly as fast as the player goes forward.
import { Quaternion } from 'three';
import { THIGH } from './rig.js';
import { add, clamp, damp, lerp, smooth, turns, wrap } from './maths.js';

const SPEED = [0, 1.5, 3.4, 5.2, 7.4], GROUND = [.64, .6, .43, .33, .27], BOB = [-.004, -.014, .02, .026, .02]; // m/s; share of a stride on the ground; metres up and down (a walk is highest where a run is lowest)
const FASTEST = 2.3; // strides a second at most
const T = new Quaternion(), table = (a, v) => { let i = 0; while (i < SPEED.length - 2 && SPEED[i + 1] < v) i++; return lerp(a[i], a[i + 1], clamp((v - SPEED[i]) / (SPEED[i + 1] - SPEED[i]), 0, 1)); };

export class Gait {
  constructor({ steps, cycles, stand }) { this.steps = steps; this.cycles = cycles; this.stand = stand; this.q = turns(); this.phase = this.amount = this.way = 0; this.u = [0, 0]; this.use = []; }
  put(name, w) { if (w * this.amount < .002) return; const c = this.cycles[name]; this.use.push([c, w * this.amount]); this.sweep += w * c.sweep; this.y += w * this.amount * c.y; }
  /** Adds the turns of one part of the body, joint `first` on, at the share u of its stride. */
  mix(u, first, n, part) {
    const f = u * this.steps, i = Math.floor(f), a = i % this.steps * n, b = (i + 1) % this.steps * n;
    for (let j = 0; j < n; j++) { const q = this.q[first + j].set(0, 0, 0, 0); for (const [c, w] of this.use) { const list = part(c); add(q, list, a + j, w * (i + 1 - f)); add(q, list, b + j, w * (f - i)); } add(q, this.stand.q, first + j, 1 - this.amount); q.normalize(); }
  }

  /** forward and right are the speed as the player sees it. */
  update(dt, forward, right) {
    const v = Math.hypot(forward, right), q = this.q; if (v > .3) { const w = Math.atan2(right, forward); this.way = this.amount < .05 ? w : wrap(this.way + damp(0, wrap(w - this.way), 16, dt)); }
    const a = Math.abs(this.way) / (Math.PI / 4), [side, other] = this.way < 0 ? 'LR' : 'RL', jog = smooth(1.5, 3.2, v), run = clamp((v - 3.4) / 1.8, 0, 1), sprint = clamp((v - 5.2) / 2.2, 0, 1); // a: 1 is an eighth of a turn
    this.amount = smooth(.12, lerp(1.1, 3, smooth(0, 1, a)), v) * .55 + .45 * smooth(.12, .7, v); // sideways has no walk, so a slow one is a small jog
    this.use.length = 0; this.sweep = 0; this.y = (1 - this.amount) * this.stand.y;
    const ahead = Math.max(0, 1 - a), aside = a < 1 ? a : Math.max(0, (3 - a) / 2), back = Math.max(0, (a - 3) / 2);
    this.put('walk', ahead * (1 - jog)); this.put('jog', ahead * jog * (1 - run)); this.put('run', ahead * run * (1 - sprint)); this.put('sprint', ahead * sprint);
    this.put('sideJog' + side, aside * (1 - run)); this.put('sideRun' + side, aside * run); this.put('back' + side, 1 - ahead - aside - back); this.put('back' + other, back);
    this.sweep = Math.max(.12, this.sweep * this.amount); const g = this.ground = table(GROUND, v); this.phase = (this.phase + dt * Math.min(FASTEST, v * g / this.sweep)) % 1;

    this.mix(this.phase, 0, 7, c => c.upper);
    for (let l = 0; l < 2; l++) { const p = (this.phase + l * .5) % 1; this.u[l] = p < g ? .5 * p / g : .5 + .5 * (p - g) / (1 - g); this.mix(this.u[l], THIGH[l], 3, c => c.legs[l]); q[THIGH[l]].premultiply(T.copy(q[0]).invert()); } // legs are kept free of the hips' own turn
    this.y -= this.amount * table(BOB, v) * Math.cos(4 * Math.PI * (this.phase - g / 2));
  }
}
