// The players of single sounds: two teams of them, so that a noisy crowd can never silence the ball.
import { HALF_L } from '../sim/pitch.js';

const MOST = { play: 14, people: 12 };  // sounds at once
const WIDE = .62;                       // how far left or right a goal line is heard, 0..1
const SEND = .16;                       // echo off the street
const JITTER = { rate: .045, gain: .14 };
const BEND = { play: .5, people: .16 }; // how much of the pitch goes when time stands nearly still
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function createVoices() {
  const team = n => Array.from({ length: n }, () => ({ s: null, g: null, end: 0, gain: 0, rate: 1, bends: false })), teams = { play: team(MOST.play), people: team(MOST.people) }, last = {};
  let pace = 1; const bent = (who, p = pace) => 1 - BEND[who] * (1 - Math.max(p, .2));

  const fade = (v, now, tau, stop) => { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, tau); v.s.stop(now + stop); };

  return {
    /** One sound, never quite the same twice. x: metres along the pitch, to: where it ends up. count: pick one of name0..name(count-1). plain: exactly as made.
     *  who: 'play' | 'people'. Returns the voice, or null. */
    play(m, pots, bus, name, gain, { x = 0, to = x, rate = 1, low = 0, at = 0, send = SEND, plain = false, count = 0, who = 'play' } = {}) {
      if (gain < .01) return null; let key = name;
      if (count) { let k = Math.random() * count | 0; if (k === last[name]) k = (k + 1) % count; last[name] = k; key = name + k; }
      const b = pots[key]; if (!b) return null; const c = m.c, now = c.currentTime, list = teams[who]; let v = list[0]; for (const q of list) { if (q.end <= now) { v = q; break; } if (q.gain < v.gain) v = q; }
      if (v.end > now) { if (v.gain > gain) return null; fade(v, now, .008, .05); } // full: the quietest makes room
      const s = c.createBufferSource(), g = c.createGain(), r = rate * (plain ? 1 : 1 + (Math.random() * 2 - 1) * JITTER.rate), when = now + at, sec = b.duration / r; s.buffer = b; s.playbackRate.value = plain ? r : r * bent(who); g.gain.value = gain * (plain ? 1 : 1 + (Math.random() * 2 - 1) * JITTER.gain);
      let n = s; if (low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; n = n.connect(f); } n = n.connect(g);
      if (x || to) { const p = c.createStereoPanner(), pan = q => clamp(q / HALF_L, -1, 1) * WIDE; p.pan.setValueAtTime(pan(x), when); if (to !== x) p.pan.linearRampToValueAtTime(pan(to), when + sec); n = n.connect(p); } n.connect(bus); if (send) { const e = c.createGain(); e.gain.value = send; g.connect(e).connect(m.verb); }
      s.onended = () => g.disconnect(); s.start(when); v.s = s; v.g = g; v.gain = gain; v.rate = r; v.bends = !plain; v.end = when + b.duration / (r * bent(who)); return v;
    },
    /** Time runs slower or faster: what is sounding sags with it. */
    slow(now, p) { const was = pace; pace = p; for (const who in teams) { const k = bent(who), longer = bent(who, was) / k; for (const v of teams[who]) if (v.end > now && v.bends) { v.s.playbackRate.setTargetAtTime(v.rate * k, now, .04); v.end = now + (v.end - now) * longer; } } },
    /** Fades one voice, unless somebody else has it by now. */
    hush(v, source, now) { if (v && v.s === source && v.end > now) { fade(v, now, .05, .35); v.end = now + .2; } },
    stop(now) { for (const who in teams) for (const v of teams[who]) if (v.end > now) { fade(v, now, .02, .12); v.end = 0; } },
  };
}
