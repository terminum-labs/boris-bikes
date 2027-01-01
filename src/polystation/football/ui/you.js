// The player in your hands: name and stamina, the arrow over the head, and the power bar with what it leaves behind.
import { make, text, toggle, bar, place, move, calm, HIT, SPRING } from './dom.js';
const TIRED = .25;                       // stamina below this is marked
const BEST = [.74, .92];                 // the part of the bar that hits hardest and still stays under the bar of the goal, see sim/strike.js
const SHAKY = .8;                        // power from which it shivers
const SWELL = .38, SHIVER = 2.6;         // how much bigger at full power, and px of shiver
const LAG = 2.2;                         // 1/s, how fast the pale part of the stamina follows

const SHOTS = /shoot|finesse|volley/;

export function createYou(parent) {
  const man = make('div', 'fb-man', '<p><em></em><strong></strong></p><div class="fb-stamina" aria-hidden="true"><u></u><i></i></div>', parent);
  const inside = `<div><i></i><u style="left:${BEST[0] * 100}%;right:${(1 - BEST[1]) * 100}%"></u></div>`;
  const powerEl = make('div', 'fb-power', inside, parent), ghostEl = make('div', 'fb-power ghost', inside, parent), markerEl = make('div', 'fb-marker', '<i></i>', parent); for (const e of [powerEl, ghostEl, markerEl]) e.setAttribute('aria-hidden', 'true');
  const q = s => man.querySelector(s), number = text(q('em')), name = text(q('strong')), stamina = bar(q('i')), trail = bar(q('u')), tired = toggle(man, 'tired');
  const body = powerEl.firstChild, ghost = ghostEl.firstChild, power = bar(body.firstChild), used = bar(ghost.firstChild), charging = toggle(powerEl, 'on'), aims = [toggle(powerEl, 'shot'), toggle(ghostEl, 'shot')], good = [toggle(powerEl, 'best'), toggle(ghostEl, 'best')], powerAt = place(powerEl), ghostAt = place(ghostEl), floating = [toggle(powerEl, 'at'), toggle(ghostEl, 'at')];
  const beat = toggle(markerEl, 'beat'), marked = toggle(markerEl, 'on'), markerAt = place(markerEl), arrow = markerEl.firstChild;
  let who = -1, last = 0, slow = 1, was = 0, shot = false, weak = false, could = false, n = 0, x = 0, y = 0;

  function swell(p) { if (calm()) return; const s = 1 + SWELL * p * p, k = p > SHAKY ? (p - SHAKY) / (1 - SHAKY) * SHIVER + .8 : 0; n++; body.style.transform = k ? `translate(${(n % 4 < 2 ? k : -k).toFixed(1)}px, ${(n % 3 - 1) * k * .6}px) scale(${s.toFixed(3)})` : `scale(${s.toFixed(3)})`; }
  /** Let go: the bar jumps off with the power it had. */
  function release() { used(was); aims[1](shot); good[1](shot && was >= BEST[0] && was <= BEST[1]); ghostAt(x, y); const s = 1 + SWELL * was; move(ghost, [[0, `scale(${s * 1.45}, ${s * .8})`, 1, HIT], [.2, `scale(${s}, ${s * 1.25})`, 1], [.55, `scale(${s})`, .9, 'ease-in'], [1, `translateY(14px) scale(${s * .8}, ${s * .3})`, 0]], 460); }
  return {
    reset() { who = -1; was = 0; slow = 1; },
    /** at: { power: {x, y}, marker: {x, y} }, both optional: css px inside the root. */
    update(s, at) {
      const now = performance.now(), dt = Math.min(.05, (now - last) / 1000), p = at?.power, m = at?.marker; last = now; let me = null; for (const q of s.players) if (q.id === s.controlled) me = q;
      if (me) {
        number(me.number); name(me.name); stamina(me.stamina); slow = me.id !== who || me.stamina > slow ? me.stamina : slow + (me.stamina - slow) * (1 - Math.exp(-dt * LAG)); trail(slow);
        const low = me.stamina < TIRED; tired(low); if (me.id === who && low && !weak) move(man, [0, -7, 6, -4, 3, 0].map(x => [null, `translateX(${x}px)`]), 300); weak = low;
        if (me.id !== who) { if (who >= 0) { move(arrow, [[0, 'translateY(-34px) scale(2.3, 2.6)', null, 'ease-in'], [.35, 'translateY(5px) scale(1.5, .6)', null, HIT], [.65, 'translateY(-7px) scale(.95, 1.25)'], [1, 'none']], 380); move(man.firstChild, [[0, 'translateX(-26px) skewX(-30deg)', 0, SPRING], [1, 'none', 1]], 240); } who = me.id; }
      }
      floating[0](p); floating[1](p); if (p) { x = p.x; y = p.y; } if (p && s.charge) powerAt(x, y); marked(m); if (m) markerAt(m.x, m.y);
      const chance = !!m && s.beatable >= 0; beat(chance); if (chance && !could) move(arrow, [[0, 'none', null, HIT], [.35, 'translateY(-9px) scale(1.7, 1.9)', null, 'ease-in'], [.7, 'translateY(2px) scale(1.25, .8)'], [1, 'none']], 260); could = chance; // a trick would beat him now
      charging(s.charge); if (s.charge) { was = s.charge.power; shot = SHOTS.test(s.charge.kind); power(was); aims[0](shot); good[0](shot && was >= BEST[0] && was <= BEST[1]); swell(was); } else if (was) { if (s.phase === 'play' || s.phase === 'golden') release(); was = 0; }
    },
  };
}
