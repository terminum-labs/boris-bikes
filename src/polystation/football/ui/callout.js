// Call-outs in the upper third. One at a time: a bigger one takes the place of a smaller. Each big one moves like the thing it names.
import { make, move, stop, ink, write, HIT } from './dom.js';
const SMALL = 1, MIDDLE = 2, BIG = 3;
const LAST = { [SMALL]: 950, [MIDDLE]: 1050, [BIG]: 1250 };     // ms on screen
// moment: [rank, how it moves]
const KINDS = { wallpass: [SMALL], near: [MIDDLE, 'slam'], skinned: [MIDDLE, 'pass'], nutmeg: [BIG, 'split'], post: [BIG, 'rattle'], save: [BIG, 'drop'], kickoff: [BIG, 'slam'], last: [MIDDLE, 'slam'], golden: [BIG, 'slam'], over: [BIG, 'slam'] };
const OWN_WORDS = { last: 'Last 30 seconds', golden: 'Golden goal', kickoff: 'Kick off', over: 'Full time' };
const WHOLE = /^(kickoff|over)$/;     // both words the same size
const BAND = /^(kickoff|over|golden)$/;  // only when nobody is playing does a band cross the picture
const LEAN = [3, 7];                  // degrees, never the same twice
const HIGH = .42, DOWN = [.44, .27];    // with the ball further up the picture than the first share, the call-out plays lower down instead: by this share of the height, wide and on a phone held upright

const AWAY = 'cubic-bezier(.7, 0, 1, .5)';
const WAYS = {
  slam: (r, d) => [[0, `rotate(${r * 2}deg) scale(3) skewX(-20deg)`, 0, 'ease-in'], [.07, `rotate(${r}deg) scale(.88) skewX(8deg)`, 1], [.12, `rotate(${r}deg) scale(1.1) skewX(-5deg)`], [.18, `rotate(${r}deg) scale(1)`, 1],
    [.82, `rotate(${r}deg) scale(1.04)`, 1, AWAY], [1, `translateX(${d * 45}vw) rotate(${r}deg) scale(1.2, .6) skewX(${d * -40}deg)`, 0]],
  // comes down like a shutter and stops dead
  drop: r => [[0, `translateY(-45vh) rotate(${r}deg) scale(1, 1.5)`, 0, 'ease-in'], [.08, `translateY(6%) rotate(${r}deg) scale(1.16, .62)`, 1, HIT], [.15, `translateY(-3%) rotate(${r}deg) scale(.96, 1.08)`], [.2, `rotate(${r}deg)`, 1],
    [.84, `rotate(${r}deg) scale(1.03)`, 1, AWAY], [1, `translateY(-30vh) rotate(${r}deg) scale(.9, 1.4)`, 0]],
  // rings like the frame of the goal, then falls off it
  rattle: (r, d) => [[0, `translateX(${d * -30}vw) rotate(${r}deg) scale(1.6)`, 0, 'ease-in'], ...[[.06, 34], [.1, -26], [.14, 21], [.18, -15], [.22, 10], [.27, -6], [.32, 0]].map(([offset, x]) => [offset, `translateX(${x * d}px) rotate(${r + x / 9}deg)`, 1]),
    [.82, `rotate(${r}deg)`, 1, AWAY], [1, `translateY(24vh) rotate(${r + d * 24}deg) scale(.9)`, 0]],
  // runs in, hangs, and runs on past
  pass: (r, d) => [[0, `translateX(${d * -75}vw) rotate(${r}deg) skewX(${d * -45}deg)`, 0, HIT], [.14, `translateX(${d * 3}vw) rotate(${r}deg) skewX(${d * 14}deg)`, 1], [.2, `rotate(${r}deg) skewX(0deg)`, 1],
    [.76, `translateX(${d * 2}vw) rotate(${r}deg)`, 1, AWAY], [1, `translateX(${d * 80}vw) rotate(${r}deg) skewX(${d * -50}deg)`, 0]],
};
WAYS.split = WAYS.slam;
const half = d => [[0, 'none'], [.2, 'none', null, HIT], [.28, `translateX(${d * .42}em)`], [.33, `translateX(${d * .33}em)`], [1, `translateX(${d * .36}em)`]];
const slash = (r, d) => [[0, `rotate(${r}deg) translateX(${d * -170}vw) skewX(-24deg)`, null, HIT], [.16, `rotate(${r}deg) translateX(${d * 1.5}vw) skewX(-24deg)`], [.8, `rotate(${r}deg) translateX(0) skewX(-24deg)`, null, AWAY], [1, `rotate(${r}deg) translateX(${d * 170}vw) skewX(-24deg)`]];
const through = d => [[0, `translateX(${d * -60}vw) skewX(-24deg)`, 1], [1, `translateX(${d * 60}vw) skewX(-24deg)`, 1]];
const shout = d => [[0, `translateX(${d * -140}px) skewX(-34deg)`, 0, HIT], [.1, `translateX(${d * 12}px) skewX(-2deg)`, 1], [.16, 'skewX(-12deg)', 1], [.84, 'skewX(-12deg)', 1, AWAY], [1, `translateX(${d * 90}px) skewX(-40deg) scaleY(.5)`, 0]];

export function createCallout(parent) {
  const el = make('div', 'fb-call', `<div class="fb-call-at"><i class="fb-slash"></i><i class="fb-slash thin"></i>${ink('', 'fb-echo')}${ink('', 'fb-echo')}<div class="fb-word">${ink('', 'fb-lead')}<span>${ink('')}${ink('')}</span></div><i class="fb-dash"></i><b class="fb-shout"><span></span></b></div>`, parent); el.setAttribute('aria-hidden', 'true');
  const say = make('p', 'fb-say', '', parent); say.setAttribute('role', 'status');
  const at = el.firstChild, [bar, thin] = el.querySelectorAll('.fb-slash'), echoes = el.querySelectorAll('.fb-echo'), word = el.querySelector('.fb-word'), lead = el.querySelector('.fb-lead'), [a, b] = word.lastChild.children, dash = el.querySelector('.fb-dash'), plate = el.querySelector('.fb-shout');
  const moving = [bar, thin, ...echoes, word, a, b, dash, plate];
  let shown = '', rank = 0, until = 0, dir = 1, lean = LEAN[0], fresh = true;

  function clear() { rank = until = 0; shown = ''; for (const m of moving) stop(m); }
  function letters(m, title) {
    const words = title.split(' ');
    if (m.name === 'nutmeg') { write(lead, ''); write(a, 'NUT'); write(b, 'MEG'); return; }
    if (WHOLE.test(m.name)) { write(lead, ''); write(a, words.join(' ').toUpperCase()); write(b, ''); return; }
    const big = m.name === 'last' ? '30 seconds' : words.pop(), rest = m.name === 'last' ? 'Last' : words.join(' '); write(lead, rest); write(a, m.name === 'last' ? big : big.toUpperCase()); write(b, '');
  }
  return {
    clear,
    reset() { clear(); fresh = true; },
    /** The ball is off: Kick off has been said. */
    kicked() { if (shown === 'kickoff') clear(); },
    /** ball: where the ball is on screen, if known. A call-out never covers it. */
    show(m, ball) {
      const kind = KINDS[m.name], title = m.title || OWN_WORDS[m.name]; if (!kind || !title) return;
      let [r, way] = kind; if (m.name === 'kickoff') { if (!fresh) r = SMALL; fresh = false; }
      const now = performance.now(); if (now < until && r < rank) return;
      clear(); rank = r; until = now + LAST[r]; dir = -dir; lean = LEAN[0] + (lean - LEAN[0] + 1.3 + Math.random() * 1.4) % (LEAN[1] - LEAN[0]);
      const cold = !m.mine && m.team >= 0, d = dir, ms = LAST[r], low = ball && !WHOLE.test(m.name) && ball.y < innerHeight * HIGH ? DOWN[innerWidth > 640 ? 0 : 1] : 0;
      at.style.transform = `translateY(${Math.round(innerHeight * low)}px) scale(${(r === SMALL ? 1 : .8 + .2 * m.size) * (cold ? .8 : 1)})`;
      say.textContent = title; el.classList.toggle('cold', cold);
      if (r === SMALL) { plate.firstChild.textContent = title; move(plate, shout(d), ms); return; }
      letters(m, title); el.classList.toggle('middle', r === MIDDLE);
      if (cold) { move(word, WAYS.slam(-1, d), ms * .8); return; }
      shown = m.name; move(word, WAYS[way](-lean, d), ms); if (BAND.test(m.name)) { move(bar, slash(-lean, d), ms); move(thin, slash(-lean, -d), ms, { delay: 40 }); }
      if (way === 'split') { move(a, half(-1), ms); move(b, half(1), ms); move(dash, through(d), 240, { delay: ms * .2 }); }
      if (way === 'pass') echoes.forEach((e, i) => { write(e, a.dataset.t); move(e, WAYS.pass(-lean, d).map(([at, to, o, ease]) => [at, to, o * (.5 - i * .2), ease]), ms, { delay: 45 * (i + 1) }); });
    },
  };
}
