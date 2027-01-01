// The score panel: digits that slam in, a clock whose heart beats at the end, and which side is on top.
import { make, text, TEAM, toggle, bar, fade, clock, move, stop, calm, HIT } from './dom.js';
const LATE = 30, FINAL = 10;             // s left when the clock changes colour, and when it starts to beat
const SWELL = .3;                        // how much bigger the clock is at the very end
const EDGE = .5, EDGE_BEAT = .45;        // how dark the edges of the picture get, and how much more on a beat
const GAIN = 1.5;                        // momentum difference to length of the bar
const STIFF = 150, LOOSE = 13;           // spring of the momentum bar, 1/s2 and 1/s: a little overshoot
const JUMP = .15;                        // a change in momentum that makes the bar kick

export function createScore(parent) {
  const edge = make('div', 'fb-edge', '<i></i><i></i>', parent), el = make('div', 'fb-score', `<div class="fb-teams"><span class="fb-side" data-team="0"><i></i><span></span></span><b><i></i><span></span></b><b><i></i><span></span></b><span class="fb-side" data-team="1"><span></span><i></i></span><div class="fb-heat" aria-hidden="true"><i></i><i></i></div></div><div class="fb-clock"><time></time></div>`, parent);
  const q = s => el.querySelector(s), digits = [...el.querySelectorAll('b > span')], ghosts = [...el.querySelectorAll('b > i')], sides = el.querySelectorAll('.fb-side'), timeEl = q('time'), clockEl = q('.fb-clock');
  const score = digits.map(text), time = text(timeEl), late = toggle(timeEl, 'late'), golden = toggle(timeEl, 'golden'), who = [...sides].map(e => text(e.querySelector('span'))), mine = [toggle(sides[0], 'you'), toggle(sides[1], 'you')];
  const heatEl = q('.fb-heat'), heat = [...heatEl.children].map(bar), dark = fade(edge.firstChild), pulse = edge.lastChild;
  let shown = [0, 0], isGolden = false, last = 0, second = -1, swell = -1, at = 0, v = 0, aim = 0, beatIn = 1, first = true;

  function change(i, n, ours) {
    ghosts[i].textContent = shown[i]; score[i](shown[i] = n); if (first) return;
    if (!ours) { move(digits[i], [[0, 'translateY(-60%)'], [1, 'none']], 90); move(el, [[0, 'translateY(5px)'], [1, 'none']], 120); return; }
    move(ghosts[i], [[0, 'none', 1, 'ease-in'], [1, 'translateY(150%) rotate(50deg)', 0]], 380);
    move(digits[i], [[0, 'scale(5) rotate(-24deg)', 0, 'ease-in'], [.28, 'scale(.7) rotate(4deg)', 1, HIT], [.5, 'scale(1.5) rotate(-5deg)'], [1, 'none', 1]], 620, { delay: 120 });
    move(el, [[0, 'none'], [.24, 'none'], [.32, 'translateY(7px) scale(1.04, .9) rotate(1.4deg)', null, HIT], [.5, 'scale(1.16) rotate(-1.6deg)'], [.8, 'scale(1.1)'], [1, 'none']], 1100);
  }
  function beat(k) {
    move(clockEl, [[0, `scale(${1.22 + .2 * k}) rotate(${-2 * k}deg)`, null, HIT], [1, 'none']], 420);
    if (!calm()) move(pulse, [[0, null, EDGE_BEAT * k, 'ease-out'], [1, null, 0]], 620);
  }
  return {
    reset() { isGolden = false; second = -1; at = v = aim = 0; first = true; stop(el); },
    golden() { isGolden = true; },
    /** The frame of the goal rings, and the panel with it. */
    jolt(size) { const k = 4 + 8 * size; move(el, [[0, 1, -1], [.12, -1, 1.2], [.26, .7, -.8], [.42, -.45, .5], [.6, .25, -.2], [1, 0, 0]].map(([offset, x, r]) => [offset, `translate(${x * k}px, ${Math.abs(x) * k * .3}px) rotate(${r * size * 1.6}deg)`]), 420); },
    update(s) {
      const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now;
      if (first) { shown[0] = shown[1] = -1; } for (let i = 0; i < 2; i++) { if (s.score[i] !== shown[i]) change(i, s.score[i], i === s.side); mine[i](s.side === i); who[i](s.names?.[i] ?? TEAM[i]); } first = false;
      if (s.phase === 'golden') isGolden = true; const live = s.phase === 'play' || s.phase === 'golden', left = Math.max(0, Math.ceil(s.clock)), tension = s.mood?.tension ?? 0;
      time(isGolden ? 'Golden goal' : clock(s.clock)); golden(isGolden); late(!isGolden && s.clock <= LATE); dark(live ? tension * EDGE : 0);
      const big = !isGolden && left <= FINAL && s.phase !== 'over' ? Math.round(10 * (1 - left / FINAL)) : 0; if (big !== swell) { swell = big; timeEl.style.transform = big && !calm() ? `scale(${1 + SWELL * big / 10})` : 'none'; }
      if (live && isGolden) { if ((beatIn -= dt) <= 0) { beatIn = 1; beat(.3); } } else if (live && left !== second) { if (left <= FINAL && second >= 0) beat(1 - .5 * left / FINAL); second = left; }
      if (!s.mood) return; const want = Math.max(-1, Math.min(1, (s.mood.heat[0] - s.mood.heat[1]) * GAIN)); if (Math.abs(want - aim) > JUMP) move(heatEl, [[0, 'scaleY(2.8)', null, HIT], [1, 'none']], 460); aim = want;
      if (calm()) at = want; else { v += ((want - at) * STIFF - v * LOOSE) * dt; at += v * dt; } heat[0](at); heat[1](-at);
    },
  };
}
