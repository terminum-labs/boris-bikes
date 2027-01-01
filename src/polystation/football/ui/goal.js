// The goal. Yours takes over the picture: bars cross it, four letters land one by one low down, then make room for how it was done and by whom.
// Theirs is one flat line, cut in and cut out again. A hat-trick, a late winner and a golden goal go further.
import { make, move, stop, ink, clock, TEAM, HIT } from './dom.js';
const LETTER = 75, LAND = 230, FIRST = 30;       // ms between letters, for one to land, and before the first
const SHRINK_AT = 860, SHRINK = 300;             // ms until the word gives way to the celebration
const COLD_AT = 160, COLD = 1500;                // ms before theirs is shown, and how long it stays
const FURTHER = { hattrick: 'hattrick', late: 'late', golden: 'golden' };
const SPRING = 'cubic-bezier(.2, 1.5, .4, 1)';
const TURN = [-9, 6, -5, 8];                     // degrees each letter comes in at

export function createGoal(parent, say) {
  const el = make('div', 'fb-goal', `<div class="fb-rush">${'<i></i>'.repeat(5)}</div>
    <div class="fb-goalrow"><i class="fb-goalplate"></i><div class="fb-goalword"><div class="fb-rows">${ink('GOAL')}${ink('GOAL')}</div><b>${[...'GOAL'].map(c => ink(c)).join('')}</b></div>
    <div class="fb-goalsays"><strong></strong><p><em></em><span></span></p></div><div class="fb-tally"><i></i><i></i><i></i></div></div><p class="fb-against"><b>Goal</b><span></span></p>`, parent); el.setAttribute('aria-hidden', 'true');
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const rush = $$('.fb-rush i'), letters = $$('.fb-goalword b i'), rows = $$('.fb-rows i'), word = $('.fb-goalword'), plate = $('.fb-goalplate'), says = $('.fb-goalsays'), tally = $$('.fb-tally i'), how = $('strong'), number = $('em'), name = says.querySelector('span'), against = $('.fb-against');
  const moving = [...rush, ...letters, ...rows, word, plate, how, number.parentNode, ...tally, against]; let on = false;

  function clear() { if (!on) return; on = false; for (const m of moving) stop(m); el.className = 'fb-goal'; }
  function theirs(who) { el.classList.add('theirs'); against.lastChild.textContent = who; move(against, [[0, null, 1], [.999, null, 1], [1, null, 0]], COLD, { delay: COLD_AT, fill: 'both' }); }

  return {
    clear, get on() { return on; },
    show(m, s) {
      clear(); on = true; let p = null; for (const q of s.players) if (q.id === m.id) p = q;
      const who = p ? `${p.number} ${p.name}` : TEAM[m.team]; say(`Goal for ${TEAM[m.team]}. ${who}${m.title ? `. ${m.title}` : ''}`); el.classList.add('on');
      if (!m.mine) return theirs(who + (m.how === 'own' ? ', own goal' : ''));
      const more = FURTHER[m.how], from = more ? SHRINK_AT + 200 : SHRINK_AT; if (more) el.classList.add('further', more);
      const extra = m.how === 'screamer' ? `${m.metres} m out` : m.how === 'late' ? `${clock(s.clock)} left` : '';
      how.textContent = m.title || who; number.textContent = m.title ? who : `${TEAM[m.team]} score`; name.textContent = extra;
      rush.forEach((r, i) => move(r, [[0, 'translateX(-150vw) skewX(-24deg)', null, 'cubic-bezier(.3, .1, .5, 1)'], [1, 'translateX(170vw) skewX(-24deg)']], 520 + i * 60, { delay: i * 45 }));
      letters.forEach((l, i) => move(l, [[0, `translateY(-30%) scale(3.4) rotate(${TURN[i] * 2.5}deg)`, 0, 'ease-in'], [.42, `scale(1.12, .74) rotate(${TURN[i] * .4}deg)`, 1, HIT], [.7, `translateY(-7%) scale(.96, 1.1) rotate(${-TURN[i] * .2}deg)`, 1], [1, 'none', 1]], LAND, { delay: FIRST + i * LETTER }));
      // the big word is the small one scaled up, so nothing is laid out again when it shrinks
      move(word, [[0, 'translate(var(--gx), var(--gy)) scale(var(--gs))'], [from / (from + SHRINK), 'translate(var(--gx), var(--gy)) scale(calc(var(--gs) * 1.03))', null, SPRING], [1, 'none']], from + SHRINK);
      move(plate, [[0, 'translateX(-105%) skewX(-18deg)', null, HIT], [1, 'skewX(-18deg)']], 320, { delay: from + 40 });
      move(how, [[0, 'translateX(-60px) skewX(-40deg)', 0, SPRING], [1, 'none', 1]], 300, { delay: from + 190 });
      move(number.parentNode, [[0, 'translateX(-60px) skewX(-40deg)', 0, SPRING], [1, 'none', 1]], 300, { delay: from + 280 });
      if (more) rows.forEach((r, i) => move(r, [[0, `translate(${i ? 60 : -60}vw, calc(var(--up) * ${(i + 1) * 78}%))`, 0, HIT], [.22, `translate(${i ? 2 : -2}vw, calc(var(--up) * ${(i + 1) * 78}%))`, 1], [.82, `translate(${i ? -2 : 2}vw, calc(var(--up) * ${(i + 1) * 78}%))`, 1, 'ease-in'], [1, `translate(${i ? -70 : 70}vw, calc(var(--up) * ${(i + 1) * 78}%))`, 0]], from, { delay: 190 + i * 70 }));
      if (more === 'hattrick') tally.forEach((t, i) => move(t, [[0, 'scale(4) skewX(-18deg) rotate(20deg)', 0, 'ease-in'], [.5, 'scale(.8) skewX(-18deg)', 1], [1, 'skewX(-18deg)', 1]], 210, { delay: from + 360 + i * 130 }));
    },
  };
}
