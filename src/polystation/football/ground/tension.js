// The lamps and the nerves of the place. Pulses after a goal, the clunk of the masts before the last half minute, and the way everything away from the ball sinks into the dark when it is close.
import { MathUtils } from 'three';
import { flood } from './flood.js';
import { quiet, clamp } from './paint.js';

const POWER = 3.1;                        // light on the turf in the middle at full night; the noon sun is 9.8
const RATE = 1.5;                         // pulses a second: well under three
const CLUNK = .95;                        // s from the lamps going out to the lamps back at full
const BY_DAY = .9;                        // share of a pulse that shows in daylight, when the lamps are otherwise off
const HEART = 1.15;                       // beats a second in the last half minute
const DARKER = .62;                       // most that is taken from what lies far from the ball
const FAST = 5;                           // 1/s, how quickly it closes in
export function makeTension() {
  let pulse = 9, seconds = 0, much = 0, clunk = 9, hard = 0, t = 0, near = 0, was = 0;
  return {
    /** Lamps swell and sink for some seconds. k 0..1. */
    pulse(s, k) { if (quiet.matches) return; pulse = 0; seconds = s; much = k; },
    /** All masts drop and come up again brighter, once. */
    clunk(k) { if (quiet.matches) return; clunk = 0; hard = k; },
    clear() { pulse = clunk = 9; },
    /** True for the frame in which the heart beats. */
    knock: false,
    /** Returns how bright the lamps are, 1 = as on an ordinary night. */
    update(dt, night, tension, ball) {
      t += dt; pulse += dt; clunk += dt; near += (tension - near) * (1 - Math.exp(-FAST * dt));
      const base = MathUtils.smoothstep(night, .3, .9), k = pulse < seconds ? much * (1 - pulse / seconds) * (.5 - .5 * Math.cos(pulse * RATE * 6.2832)) : 0;
      const c = clunk / CLUNK, dip = c >= 1 ? 0 : c < .1 ? c * 10 : c < .32 ? 1 : 1 - (c - .32) / .12, up = c > .4 && c < 1 ? (1 - c) / .6 : 0, lamp = base + (1 - base) * .3 * near;
      const level = (lamp * (1 + .75 * k) + (1 - base) * BY_DAY * k) * (1 - .8 * hard * clamp(dip)) + .5 * hard * up;
      const s = Math.sin(t * HEART * 6.2832); const beat = near * Math.pow(.5 + .5 * s, 3); this.knock = was <= .5 && s > .5; was = s;
      flood.uFlood.value = level * POWER; flood.uFocus.value.set(ball?.x ?? 0, ball?.z ?? 0, ball ? near * DARKER : 0, beat); return level;
    },
  };
}
