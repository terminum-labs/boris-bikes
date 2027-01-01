// What a man shows of what just happened to him or near him: arms, back and head only, laid over the run, and gone as soon as he has something to do.
import { blend, clamp, damp, smooth, turns } from './maths.js';
import { joint } from './load.js';

const IN = .13, OUT = .3, CUT = .1, CUT_JOY = .2; // s to come, to go, to go when a new act starts, and when that act is a celebration
const MELT = 22; // 1/s, how fast one reaction turns into the next
const WAIT_MOST = 2.4; // s a reaction waits for its man to be free, then it is stale
const FIRST = 1, LAST = 7; // chest, head, arms
const WINCE = 8; // m from the post within which it hurts
const HELD = /punchAir|call|throwUp|clap/; // not with a ball in the hands or at the feet

export class Reactions {
  constructor({ acts }) { this.acts = acts; this.q = turns(); this.now = turns(); this.clear(); }
  clear() { this.clip = null; this.t = this.k = 0; }
  play(name, { size = 1, wait = 0, time, flip = 0 } = {}) { this.clip = this.acts[name]; this.held = HELD.test(name); this.t = 0; this.wait = wait; this.stale = WAIT_MOST; this.time = time ?? (this.clip.n - 1) / 50; this.size = .6 + .4 * Math.min(size, 1); this.flip = flip; }

  /** A moment of the match, seen by the man `me`. dist: m from him to it. shooter: who shot last. */
  on(m, me, dist, seed, shooter) {
    const own = m.id === me.id, mate = m.team === me.team && !me.keeper, shot = me.id === shooter, hurt = m.on === me.id, late = .06 + (seed * .37 % 1) * .22, flip = seed & 1, size = m.size;
    const [name, how] = {
      near: own || m.team >= 0 && shot ? ['handsHead', { wait: .12, time: 1.25 }] : mate && [flip ? 'throwUp' : 'headBack', { size, wait: late }],
      save: own ? ['punchAir', { size, wait: .1, flip }] : shot && [size > .6 ? 'handsHead' : 'headBack', { size, wait: .1, time: 1 }],
      post: shot ? ['handsHead', { wait: .05, time: 1.1 }] : dist < WINCE ? ['wince', { size, wait: late * .5, flip }] : mate && ['throwUp', { size, wait: late }],
      streak: mate && !own && (me.id + (m.n ?? 0)) % 2 === 0 && ['call', { size, wait: late, time: 1.1, flip }],
      nutmeg: hurt ? ['lookBack', { wait: .04, flip }] : own && ['swagger', { wait: .5, size: .7 }],
      skinned: hurt && ['flung', { size, flip }],
      goal: m.team === me.team ? ['throwUp', { wait: late * .6 }] : [flip ? 'handsHead' : 'headBack', { wait: late, time: 1.4 }],
      last: (me.id + 1) % 2 && ['clap', { size: .8, wait: late * 2, time: 1.3 }],
    }[m.name === 'wallpass' ? 'streak' : m.name] || []; if (name) this.play(name, how);
    if (m.name === 'kickoff' || m.name === 'golden') this.clear();
  }

  /** Lays the reaction over the pose q. acting: an act of the match is under way; busy: he has the ball. */
  lay(q, dt, acting, joy, busy) {
    const C = this.clip; let want = false;
    if (C && (acting || busy && this.held)) { this.stale -= dt; if (this.t > 0 || this.stale <= 0) this.clip = null; } // a reaction not yet begun waits for him to be free
    else if (C && (this.wait -= dt) <= 0) { this.t += dt; want = this.t < this.time; if (!want && this.k <= 0) this.clip = null; }
    const fresh = this.k <= 0; this.k = clamp(this.k + dt / (want ? IN : acting ? joy ? -CUT_JOY : -CUT : -OUT), 0, 1); if (this.k <= 0) return 0;
    const w = smooth(0, 1, this.k) * this.size, x = this.t * 50, n = C ? C.n - 1 : 0;
    for (let j = FIRST; j < LAST; j++) {
      const a = this.q[j]; if (this.clip && this.t > 0) { joint(this.now[j], C, C.cycle ? x % n : Math.min(x, n), this.flip, j); blend(a, a, this.now[j], fresh ? 1 : damp(0, 1, MELT, dt)); }
      blend(q[j], q[j], a, w);
    }
    return w;
  }
}
