// What every camera movement is made of. All solved exactly, so they are the same at 30, 60 and 144 Hz.
import * as THREE from 'three';

const { lerp } = THREE.MathUtils;

/** Critically damped, exact for a goal that moves evenly through the frame: no jitter, no overshoot. */
export class Glide {
  constructor(speed, x = 0) { this.w = speed; this.set(x); }
  set(x) { this.x = this.to = x; this.v = 0; }
  step(dt, to) {
    if (dt <= 0) return this.x;
    const w = this.w, u = (to - this.to) / dt, lag = 2 * u / w, a = this.x - this.to + lag, b = this.v - u + w * a, e = Math.exp(-w * dt);
    this.x = to - lag + (a + b * dt) * e; this.v = u + (b - w * (a + b * dt)) * e; this.to = to; return this.x;
  }
}

/** Rests at 0. A hit throws it out fast, it comes back past 0 and settles. bounce: 0 rings for ever, 1 does not come past at all. */
export class Bounce {
  constructor(speed, bounce) {
    this.a = speed * bounce; this.b = speed * Math.sqrt(1 - bounce * bounce); this.x = this.v = 0;
    const top = Math.atan2(this.b, this.a) / this.b; this.gain = this.b / (Math.exp(-this.a * top) * Math.sin(this.b * top)); // the push that reaches exactly 1
  }
  set(x) { this.x = x; this.v = 0; }
  /** Thrown so far out that `x` is the furthest point. */
  hit(x) { this.v += x * this.gain; }
  step(dt) {
    const { a, b, x, v } = this, e = Math.exp(-a * dt), c = Math.cos(b * dt), s = Math.sin(b * dt), k = (v + a * x) / b;
    this.x = e * (x * c + k * s); this.v = e * (v * c - (a * k + b * x) * s); return this.x;
  }
}

/** From 0 to 1 in time t: fast, past the end, and back. */
export const whip = (t, speed, bounce) => { if (t <= 0) return 0; const a = speed * bounce, b = speed * Math.sqrt(1 - bounce * bounce); return 1 - Math.exp(-a * t) * (Math.cos(b * t) + a / b * Math.sin(b * t)); };
/** From 0 to 1, soft at both ends. Takes any k. */
export const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * k * (k * (k * 6 - 15) + 10);

const spot = (n, k) => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
/** Smooth noise, -1..1, one new value for each whole t. */
export const grain = (t, k) => { const i = Math.floor(t); return lerp(spot(i, k), spot(i + 1, k), ease(t - i)); };
