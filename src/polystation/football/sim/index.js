// The match, as everything outside sees it. See docs/FOOTBALL.md, "Match interface".
import { createWorld, copyWorld, putBack } from './world.js';
import { lineUp, stepMatch, skipJoy } from './match.js';

const IDLE = Object.freeze({});

// side: 0 or 1, the team you play. level: 'easy', 'normal' or 'hard', for the opponents.
// auto: nobody plays, both sides are the computer's. levels: a level per team, with auto.
// both: two people play. Then use stepBoth. joy: s of celebration at most, unless both have had enough sooner.
export function createMatch({ side = 0, level = 'normal', seed = 1, seconds = 180, auto = false, levels = null, both = false, joy = 0 } = {}) {
  const w = createWorld({ side, level, seed, seconds, auto, levels, both, joy }), inputs = [null, null];
  lineUp(w, w.random() < 0.5 ? 0 : 1);
  return {
    get state() { return w.state; },
    step(input) { if (!auto) inputs[side] = input || IDLE; stepMatch(w, inputs); },
    stepBoth(light, dark) { inputs[0] = light; inputs[1] = dark; stepMatch(w, inputs); }, // null: the computer plays that side
    skip() { skipJoy(w); }, // ends the celebration of a goal at once
    drain() { const events = w.events; w.events = []; return events; },
    copy: () => copyWorld(w), put: (c) => putBack(w, c), // the whole match as plain data, and back to it
    world: w, // private: tests set up situations through it
  };
}
