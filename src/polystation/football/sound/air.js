// What hangs in the air: the strain of a shot being wound up, and the rush of a fast ball.
const STRAIN = { from: 74, to: 212, gain: .085, low: [260, 1900] };   // Hz at no power and at full, level, brightness
const FAST = { from: 13.5, full: 26, again: .55 };                    // m/s from which a ball is heard to fly, and at its loudest; s between two
const SHAKE = [9, 21];                                                // times a second it trembles
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

export function createAir({ say }) {
  let strain = null, flew = -9;
  function start(m, desk) {
    const c = m.c, g = c.createGain(), f = c.createBiquadFilter(), shake = c.createOscillator(), deep = c.createGain(), body = c.createGain(); g.gain.value = 0; f.type = 'lowpass'; f.Q.value = 4; deep.gain.value = .3; body.gain.value = .7; shake.connect(deep).connect(body.gain);
    const [a, b] = [0, 9].map(cents => { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = cents; o.connect(f); o.start(); return o; }); f.connect(body).connect(g).connect(desk.front); shake.start(); a.onended = () => g.disconnect(); strain = { g: g.gain, f: f.frequency, a, b, shake };
  }
  function stop(m) { if (!strain) return; const now = m.now, q = strain; strain = null; q.g.cancelScheduledValues(now); q.g.setTargetAtTime(0, now, .006); for (const o of [q.a, q.b, q.shake]) o.stop(now + .08); }
  return {
    stop,
    /** Rises with the power, and is cut off the moment the ball is struck. */
    update(m, desk, s) {
      const c = s.charge, on = c && (c.kind === 'shoot' || c.kind === 'finesse'); if (!on) stop(m);
      else { if (!strain) start(m, desk); const p = clamp(c.power), hz = STRAIN.from * (STRAIN.to / STRAIN.from) ** p; m.to(strain.g, STRAIN.gain * p ** 1.4, .03); m.to(strain.f, STRAIN.low[0] * (STRAIN.low[1] / STRAIN.low[0]) ** p, .03); m.to(strain.a.frequency, hz, .03); m.to(strain.b.frequency, hz * 1.5, .03); m.to(strain.shake.frequency, SHAKE[0] + (SHAKE[1] - SHAKE[0]) * p, .05); }
      const b = s.ball; this.fly(m, b.x, b.vx || 0, Math.hypot(b.vx || 0, b.vy || 0, b.vz || 0));
    },
    /** A ball at v m/s goes past, from where it is to where it will be. */
    fly(m, x, vx, v, more = 0) { if (v < FAST.from || m.now - flew < FAST.again) return; flew = m.now; const k = clamp((v - FAST.from) / (FAST.full - FAST.from)); say('fbWhoosh', .14 + .3 * k + more, { x, to: x + vx * .7, rate: .82 + .4 * k, count: 2, at: .02 }); },
  };
}
