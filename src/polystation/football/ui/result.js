// Full time. The score slams in, the numbers count up while their bars race, and the verdict is stamped on top.
import { make, clock, move, calm, TEAM, HIT } from './dom.js';
const SCORE_AT = 180, SCORE_STEP = 170;                  // ms
const RACE_AT = 520, RACE = 850, RACE_STEP = 90;         // ms until the first bar starts, for one to run, and between two
const STAMP_AT = RACE_AT + RACE + RACE_STEP * 3 - 60, RECORD_AT = STAMP_AT + 330;
const SPRING = 'cubic-bezier(.2, 1.6, .4, 1)';
const CLICK = 45;                                        // ms at least between two ticks of the count
const ease = t => 1 - (1 - t) ** 3;

export function createResult(e, { saved, seconds, onTick }) {
  const $ = s => e.querySelector(s), $$ = s => [...e.querySelectorAll(s)], counts = []; let since = 0, best = '', clicked = 0;
  function scorer(g, s) { const p = s.players.find(p => p.id === g.id), li = document.createElement('li'), own = p && p.team !== g.team; li.textContent = `${p ? p.name : TEAM[g.team]} ${g.clock > 0 ? clock(seconds - g.clock) : 'golden goal'}${own ? ' (own goal)' : ''}`; return li; }

  return {
    /** A match begins: from here on a better best score is a new one. */
    remember(s) { best = String((s?.names ? saved.online : saved)?.best ?? ''); },
    show(s) {
      const kept = s.names ? saved.online : saved; // people and the computer are counted apart
      const me = s.side, [a, b] = s.score, won = s.score[me] > s.score[1 - me], title = $('h2'), quick = calm(); title.textContent = a === b ? 'All level' : won ? 'You win' : 'You lose'; e.dataset.won = won; since = performance.now(); counts.length = clicked = 0;
      const [x, , y] = $('.fb-result').children; [x, y].forEach((d, i) => { d.textContent = s.score[i]; move(d, [[0, `scale(4) rotate(${i ? 20 : -20}deg)`, 0, 'ease-in'], [.4, 'scale(.8)', 1, HIT], [.65, 'scale(1.12)', 1], [1, 'none', 1]], 380, { delay: SCORE_AT + i * SCORE_STEP }); });
      $$('.fb-team').forEach((t, i) => { t.classList.toggle('you', i === me); t.firstChild.textContent = s.names?.[i] ?? TEAM[i]; const ul = t.lastChild; ul.textContent = ''; for (const g of s.scorers) if (g.team === i) ul.append(scorer(g, s)); [...ul.children].forEach((li, n) => move(li, [[0, `translateX(${i ? 24 : -24}px)`, 0, SPRING], [1, 'none', 1]], 240, { delay: SCORE_AT + 380 + n * 70 })); });
      const [p, q] = s.stats, held = p.possession + q.possession || 1, share = Math.round(p.possession / held * 100), body = $('tbody'); body.textContent = '';
      [['Shots', p.shots, q.shots, ''], ['On target', p.onTarget, q.onTarget, ''], ['Possession', share, 100 - share, '%'], ['Passes', p.passes, q.passes, '']].forEach(([label, m, n, unit], i) => {
        const tr = make('tr', '', `<td>0${unit}</td><th scope="row">${label}<span><i></i><i></i></span></th><td>0${unit}</td>`, body), bars = tr.querySelectorAll('i'), most = Math.max(m, n) || 1, delay = RACE_AT + i * RACE_STEP;
        [m, n].forEach((v, k) => { bars[k].style.transform = `scaleX(${v / most})`; if (v === most && m !== n) bars[k].className = 'more'; move(bars[k], [[0, 'scaleX(0)', null, 'cubic-bezier(.3, 0, .2, 1)'], [.8, `scaleX(${v / most * 1.04})`], [1, `scaleX(${v / most})`]], RACE, { delay }); counts.push({ el: tr.cells[k * 2], v, unit, at: quick ? -RACE : delay, was: -1 }); });
      });
      this.tick();
      move(title, [[0, 'scale(4.5) rotate(-16deg)', 0, 'ease-in'], [.38, 'scale(.86) rotate(-1deg)', 1, HIT], [.62, 'scale(1.07) rotate(-4deg)', 1], [1, 'rotate(-3deg)', 1]], 420, { delay: STAMP_AT });
      move($('.fb-panel'), [[0, 0], [.2, 9], [.4, -6], [.6, 4], [.8, -2], [1, 0]].map(([offset, y]) => [offset, `translateY(${y}px)`]), 300, { delay: STAMP_AT + 160, fill: 'none' });
      const [wins, top] = $$('.fb-record dd'), record = !!kept.best && String(kept.best) !== best, tag = $('.fb-new'); wins.textContent = kept.wins ?? 0; top.textContent = kept.best ? kept.best.join(' : ') : 'No win yet'; tag.hidden = !record; best = String(kept.best ?? '');
      if (won) move(wins, [[0, 'scale(2.4) rotate(-12deg)', null, SPRING], [1, 'none']], 360, { delay: RECORD_AT, fill: 'none' });
      if (record) move(tag, [[0, 'scale(3.4) rotate(24deg)', 0, 'ease-in'], [.4, 'scale(.85) rotate(-9deg)', 1, HIT], [1, 'rotate(-5deg)', 1]], 400, { delay: RECORD_AT + 120 });
    },
    /** Every frame while it shows: the numbers run up with their bars. */
    tick() { if (!counts.length) return; const t = performance.now() - since; let left = false, moved = false; for (const c of counts) { const k = Math.min(1, Math.max(0, (t - c.at) / RACE)), n = Math.round(c.v * ease(k)); if (k < 1) left = true; if (n !== c.was) { if (n) moved = true; c.was = n; c.el.textContent = n + c.unit; } } if (moved && t - clicked > CLICK) { clicked = t; onTick?.('stat'); } if (!left) counts.length = 0; },
  };
}
