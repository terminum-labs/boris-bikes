// Our own channels on the game's mixing desk (src/sound/mixer.js), kept between matches.
//   front: the blow that matters, never muffled. world: everyday play. people: the crowd. menu: ticks.
// world and people go through the slow-motion filter, a duck (they step aside for a big sound) and the hold (nearly silent while time stands still).
const OPEN = 17000;                                   // Hz, the filter when time runs normally
const DEEP = { world: 480, people: 1500 };            // Hz at a standstill. The crowd stays clearer, or a goal would lose its roar
const HELD = .05;                                     // level left in a hold
const SLOW_LEVEL = { world: .8, people: .72 };        // level in the slowest slow motion

const desks = new WeakMap();
export function deskOf(m) {
  let d = desks.get(m); if (d) return d;
  const c = m.c, gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
  const lane = name => { const hold = gain(1, m.ui), duck = gain(1, hold), level = gain(1, duck), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = OPEN; f.Q.value = .4; f.connect(level); return { in: f, f: f.frequency, level: level.gain, duck: duck.gain, hold: hold.gain, deep: DEEP[name], slow: SLOW_LEVEL[name] }; };
  const world = lane('world'), people = lane('people'); d = { front: gain(1, m.ui), menu: gain(1, m.ui), world, people, lanes: [world, people], bed: gain(0, people.in) };
  desks.set(m, d); return d;
}

/** Muffles and lowers everything but the blow itself. p: how fast time runs, 0..1. */
export function slowDesk(m, d, p) {
  const now = m.now;
  for (const l of d.lanes) { l.hold.setTargetAtTime(p === 0 ? HELD : 1, now, p === 0 ? .003 : .014); if (p === 0) continue; const k = Math.min(1, (p - .2) / .8); l.f.setTargetAtTime(l.deep * (OPEN / l.deep) ** Math.max(0, k), now, .035); l.level.setTargetAtTime(l.slow + (1 - l.slow) * k, now, .05); }
}

/** Steps aside: down to `to` for `sec`, then back over about `back` s. */
export function duck(m, lane, to, sec, back = .35) { const g = lane.duck, now = m.now; g.cancelScheduledValues(now); g.setTargetAtTime(to, now, .007); g.setTargetAtTime(1, now + sec, back / 3); }
/** The crowd draws breath in the middle of its roar, so that the second swell is heard as one. */
export function dip(m, lane, to, from, until) { const g = lane.duck, now = m.now; g.cancelScheduledValues(now); g.setTargetAtTime(1, now, .02); g.setTargetAtTime(to, now + from, .1); g.setTargetAtTime(1, now + until, .09); }
export function straighten(m, d) { for (const l of d.lanes) { l.duck.cancelScheduledValues(m.now); l.duck.setTargetAtTime(1, m.now, .05); } slowDesk(m, d, 1); }
