// What is on screen while the ball is in play. This file only shares out the state and the moments; each part has a file of its own.
import { make } from './dom.js';
import { createRadar } from './radar.js';
import { createScore } from './score.js';
import { createYou } from './you.js';
import { createStreak } from './streak.js';
import { createCallout } from './callout.js';
import { createGoal } from './goal.js';
import { createReplay } from './replay.js';
import { createLineup } from './lineup.js';

export function createHud(box) {
  const el = make('div', 'fb-hud', '', box), lineup = createLineup(el), call = createCallout(el), score = createScore(el), you = createYou(el), radar = createRadar(el), streak = createStreak(el), replay = createReplay(el), say = make('p', 'fb-say', '', el), goal = createGoal(el, t => { say.textContent = t; });
  // the line-up comes first in the page and then the call-outs, so KICK OFF lands on the line-up and the bars pass behind the panels
  say.setAttribute('role', 'status'); let ball = null;
  return {
    /** A new match is about to start. */
    reset() { score.reset(); you.reset(); streak.hide(); call.reset(); goal.clear(); lineup.hide(); },
    lineup: s => lineup.show(s),
    update(s, at) { ball = at?.ball; score.update(s); you.update(s, at); streak.update(s); radar.draw(s, at?.camYaw !== undefined && Math.sin(at.camYaw) > 0); },
    golden: () => score.golden(),
    /** See juice.js. A goal silences every other call-out until the picture changes. */
    moment(m, s) {
      if (m.name === 'goal') { call.clear(); streak.hide(); goal.show(m, s); return; }
      if (m.name === 'post') score.jolt(m.size); else if (m.name === 'near') score.jolt(m.size * .4); else if (m.name === 'kickoff') lineup.away(); else if (m.name === 'streak') { if (m.mine) streak.shout(m.size); return; }
      if (!goal.on) call.show(m, ball);
    },
    kicked: () => call.kicked(), calm: () => goal.clear(),
    quiet() { goal.clear(); call.clear(); },
    pace: p => replay.pace(p),
  };
}
