// The people at the cage: a murmur that follows the play, a held breath, claps in time when your team is hot, the roar and the groan, and your own heart at the end.
import { HALF_L } from '../sim/pitch.js';

const BED = { calm: .4, lively: 1, low: [1500, 9000] };        // level of the quiet recording, of the excited one at full, and brightness in Hz
const LEAN = { from: .4, up: 3.4, down: .8 };                  // share of the pitch where they start to lean in; 1/s they rise and settle
const CALMS = .5;                                              // 1/s an outburst dies away
const HOT = .42;                                               // heat from which they clap
const BEAT = { slow: .74, fast: .42, gain: [.2, .55] };       // s between claps, just warm and boiling; how loud
const TUNE = [1, 1, .5, .5, 1], CHANT = 5;                     // lengths of the claps in beats, then a shout; every CHANT-th round is only claps
const HEART = { from: 10, slow: .92, fast: .4, gold: .7, gain: [.2, .62] };   // s left when it is first heard, s between beats
const OOH = .9;                                                // s between two oohs
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

/** say(name, gain, o): one sound among the people. */
export function createCrowd({ say, front }) {
  let danger = 0, excite = 0, sulk = 0, up = 0, clapAt = 0, note = 0, round = 0, party = 0, heartAt = 0, oohAt = -9, breath = null, source = null, beds = null;

  /** The two murmurs run all the time, at nothing. Without the recordings there is none: the town's own chatter grates under a whole match. */
  function lay(m, desk, pots) {
    if (desk.beds) return desk.beds; const c = m.c, make = name => { const b = pots[name]; if (!b) return null; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = b.spare; s.loopEnd = b.duration - b.spare; f.type = 'lowpass'; f.Q.value = .3; f.frequency.value = BED.low[0]; g.gain.value = 0; s.connect(f).connect(g).connect(desk.bed); s.start(0, b.spare + Math.random() * 6); return { g: g.gain, f: f.frequency, r: s.playbackRate }; };
    return desk.beds = { calm: make('bed0'), lively: make('bed1') };
  }

  /** Claps on the beat, a little ahead of time so that they never stumble with the frame rate. */
  function clap(now, heat) {
    const party_ = party > now, k = party_ ? Math.max(.75, clamp((heat - HOT) / (1 - HOT))) : clamp((heat - HOT) / (1 - HOT)); if (heat < HOT && !party_) { clapAt = 0; note = 0; return; }
    if (!clapAt) { clapAt = now + .1; note = 0; } if (clapAt < now - .3) clapAt = now + .05;
    while (clapAt < now + .12) {
      const beat = BEAT.slow + (BEAT.fast - BEAT.slow) * k, at = Math.max(0, clapAt - now), g = BEAT.gain[0] + (BEAT.gain[1] - BEAT.gain[0]) * k;
      if (note < TUNE.length) { say('clap', g, { at, count: 4, x: 5 }); if (k > .35) say('clap', g * .7, { at: at + .018, count: 4, x: -7, rate: .93 }); clapAt += beat * TUNE[note++]; }
      else { if (k > .3 && round % CHANT) say('hey', g * 1.1, { at, count: 3, rate: .9 + .12 * k }); clapAt += beat; note = 0; round++; }
    }
  }
  function heart(now, s) {
    const live = s.phase === 'play' || s.phase === 'golden', left = s.clock, on = live && (s.phase === 'golden' || s.golden || left <= HEART.from); if (!on) { heartAt = 0; return 0; }
    const gold = s.phase === 'golden' || s.golden, k = gold ? .35 + .5 * danger : clamp(1 - left / HEART.from); if (now >= heartAt) { heartAt = now + (gold ? HEART.gold - .2 * danger : HEART.slow + (HEART.fast - HEART.slow) * k); front('fbHeart', HEART.gain[0] + (HEART.gain[1] - HEART.gain[0]) * k, { send: 0, rate: 1 + .12 * k }); } return k;
  }

  return {
    update(dt, m, desk, pots, s) {
      const now = m.now, mood = s.mood, side = s.side, near = s.phase === 'over' ? 0 : clamp((Math.abs(s.ball.x) / HALF_L - LEAN.from) / (.95 - LEAN.from)), want = Math.max(near, mood?.danger ?? 0); danger += (want - danger) * (1 - Math.exp(-dt * (want > danger ? LEAN.up : LEAN.down)));
      excite *= Math.exp(-dt * CALMS); sulk = Math.max(0, sulk - dt / 5); const heat = mood ? mood.heat[side] : 0, beat = heart(now, s); clap(now, s.phase === 'over' || sulk > .2 ? 0 : heat);
      up = clamp(Math.max(.75 * danger, excite, .6 * (mood?.tension ?? 0), .95 * beat) + .22 * heat) * (1 - .6 * sulk); beds = lay(m, desk, pots);
      m.to(desk.bed.gain, 1, .2); const b = beds, low = BED.low[0] * (BED.low[1] / BED.low[0]) ** up, rate = 1 + .06 * up + .05 * beat;
      if (b.calm) { m.to(b.calm.g, BED.calm * (1 - .25 * up) * (b.lively ? 1 : 1 + up), .15); m.to(b.calm.f, low, .2); m.to(b.calm.r, rate, .3); }
      if (b.lively) { m.to(b.lively.g, BED.lively * up ** 1.5, .15); m.to(b.lively.f, low, .2); m.to(b.lively.r, rate, .3); }
    },
    /** Everybody breathes in: a shot is on its way. */
    gasp(k) { breath = say('gasp', .2 + .22 * k, { count: 2 }); source = breath?.s; },
    out(hush) { hush(breath, source); breath = null; },
    excite(k) { excite = Math.max(excite, k); },
    /** name 'ooh' (delight) or 'near' (so close). */
    ooh(name, k, now, at = .1) { if (now - oohAt < OOH) return; oohAt = now; excite = Math.max(excite, .6 * k); say(name, .2 + .5 * k, { at, count: 2 }); },
    applaud(sec, now) { party = now + sec; clapAt = 0; },
    /** The wall of noise. It leaps up, and swells a second time once they believe it. */
    roar(k, huge, now) {
      excite = 1; sulk = 0; say('roar', .52 * k, { at: .03, count: 2 }); say('wall', .4 * k, { at: .16 }); say('swell', (huge ? 1.05 : .8) * k, { at: 1.2 }); say('few', .3 * k, { at: .5, x: -8 });
      if (huge) { say('roar', .6, { at: .75, count: 2, rate: 1.05 }); say('wall', .6, { at: 2, rate: 1.04 }); for (let i = 0; i < 4; i++) say('hey', .5, { at: 1.7 + i * .46, count: 3, rate: .96 }); } this.applaud(huge ? 7 : 4, now + .5); party += .5;
    },
    groan(k, x) { sulk = 1; excite = 0; party = 0; say('groan', .5 * k, { at: .06 }); say('few', .26 * k, { at: .55, x, rate: 1.04 }); },
    quiet(m, desk) { danger = excite = up = sulk = party = 0; clapAt = heartAt = 0; m.to(desk.bed.gain, 0, .05); },
  };
}
