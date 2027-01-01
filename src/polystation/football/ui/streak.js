// Your passes in a row, counted under the score. It ticks with each one, shouts now and then, and snaps in two when the ball is lost.
import { make, move, stop, HIT, SPRING } from './dom.js';
const FROM = 2;                          // passes before it shows

export function createStreak(parent) {
  const face = '<b></b><span>passes</span>', el = make('div', 'fb-streak', `<div class="whole">${face}</div><div class="bit">${face}</div><div class="bit">${face}</div>`, parent); el.setAttribute('aria-hidden', 'true');
  const [whole, left, right] = el.children, numbers = el.querySelectorAll('b'); let shown = 0;
  function count(n) {
    const first = shown < FROM; shown = n; for (const b of numbers) b.textContent = n; whole.classList.add('on'); stop(left); stop(right);
    if (first) move(whole, [[0, 'translateX(-120%) skewX(-40deg)', 0, SPRING], [1, 'none', 1]], 260);
    const s = 1.5 + Math.min(n, 12) * .07; move(whole.firstChild, [[0, `scale(${s}) rotate(${n % 2 ? 9 : -9}deg)`, null, HIT], [1, 'none']], 320);
  }
  function snap() {
    whole.classList.remove('on'); stop(whole);
    move(left, [[0, 'none', 1, 'ease-in'], [.16, 'translate(-5px, 0) rotate(-3deg)', 1, 'ease-in'], [1, 'translate(-26px, 90px) rotate(-38deg)', 0]], 560);
    move(right, [[0, 'none', 1, 'ease-in'], [.16, 'translate(6px, -2px) rotate(4deg)', 1, 'ease-in'], [1, 'translate(44px, 110px) rotate(46deg)', 0]], 620);
  }
  return {
    /** Gone without a fuss: a goal, a new match. */
    hide() { shown = 0; for (const e of [whole, left, right]) stop(e); whole.classList.remove('on'); },
    shout(size) { if (shown >= FROM) move(whole, [[0, 'none', 1], [.1, `scale(${1.5 + size * .5}) rotate(-5deg)`, 1], [.2, `scale(${1.3 + size * .4}) rotate(-3deg)`, 1], [.7, `scale(${1.34 + size * .4}) rotate(-3deg)`, 1, HIT], [1, 'none', 1]], 900); },
    update(s) {
      const k = s.mood?.streak, n = k && k.team === s.side ? k.n : 0; if (n === shown || (n < FROM && shown < FROM)) return;
      if (n >= FROM) count(n); else { shown = 0; if (s.phase === 'play' || s.phase === 'golden') snap(); else this.hide(); }
    },
  };
}
