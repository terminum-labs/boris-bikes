// The three screens you can press things on: setup, pause and full time. Each is a list of rows; up and down change row, left and right move along one.
import { make, move, TEAM, SPRING } from './dom.js';
import { controlsHTML } from './controls.js';
import { createResult } from './result.js';
const LEVELS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];
const GUARD = 600;                      // ms after full time in which a button still being hammered does nothing
const LEAVING = 420;                    // ms the setup screen takes to fly off after Kick off, while the match already runs

const KITS = [{ body: '#efecf4', trim: '#a58bff', fold: '#d3cfdf', panel: true }, { body: '#17151f', trim: '#a58bff', fold: '#2b2838' }];
const shirt = ({ body, trim, fold, panel }) => `<svg viewBox="0 0 120 112" aria-hidden="true"><path d="M42 6 14 18 2 46l19 9 7-11v62h64V44l7 11 19-9-12-28L78 6c-4 9-32 9-36 0z" fill="${body}"/><path d="M33 52v50M87 52v50M28 44c3-8 4-14 4-20M92 44c-3-8-4-14-4-20" stroke="${fold}" stroke-width="2.4" fill="none"/><path d="M42 6c4 9 32 9 36 0l5 2c-6 15-40 15-46 0zM2 46l19 9 2-4-19-9zM118 46l-19 9-2-4 19-9zM28 101h64v5H28z" fill="${trim}"/>${panel ? '<rect x="39" y="34" width="42" height="24" rx="1.5" fill="#0d0c14"/>' : ''}<image href="./brand/polystation-white.png" x="42" y="37.5" width="36" height="17"/></svg>`;

const WHO = [['', 'Computer'], ['rider', 'Another rider']];
const HOW = '<div class="fb-how"><h3>Controls</h3><div class="fb-ref"></div></div>';
const go = (what, label, leave = 'Back to the bike') => `<div class="fb-go"><button type="button" class="main" data-do="${what}"><span>${label}</span></button><button type="button" data-do="leave">${leave}</button></div>`;

export function createMenus(box, { onStart, onAgain, onLeave, onResume, onTick, onLink, online = false, saved = {}, seconds }) {
  const els = {
    setup: make('section', 'fb-screen fb-setup', `<div class="fb-panel"><header><h2>Five-a-side</h2><p>Three minutes. If it ends level, the next goal wins.</p></header>
      <div class="fb-choose">${online ? `<h3 id="fb-l0">Against</h3><div class="fb-levels fb-who" role="radiogroup" aria-labelledby="fb-l0">${WHO.map(([v, t]) => `<button type="button" role="radio" data-who="${v}">${t}</button>`).join('')}</div>` : ''}<h3 id="fb-l1">Pick a side</h3><div class="fb-kits" role="radiogroup" aria-labelledby="fb-l1">${KITS.map((k, i) => `<button type="button" role="radio" data-side="${i}">${shirt(k)}<span>${TEAM[i]}</span></button>`).join('')}</div>
      <div class="fb-rider"><p role="status"></p><button type="button" data-do="link">Copy a link for a friend</button></div>
      <h3 id="fb-l2" class="fb-alone">Difficulty</h3><div class="fb-levels fb-alone" role="radiogroup" aria-labelledby="fb-l2">${LEVELS.map(([v, t]) => `<button type="button" role="radio" data-level="${v}">${t}</button>`).join('')}</div>
      ${go('start', 'Kick off')}</div>
      ${HOW}</div>`, box),
    pause: make('section', 'fb-screen fb-pause', `<div class="fb-panel"><header><h2>Paused</h2></header><div class="fb-choose">${go('resume', 'Resume', 'Leave the match')}<p class="fb-small"></p></div>${HOW}</div>`, box),
    over: make('section', 'fb-screen fb-over', `<div class="fb-panel"><header><h2></h2></header><div class="fb-final"><div class="fb-team"><b>Light</b><ul></ul></div><p class="fb-result"><span></span><i>:</i><span></span></p><div class="fb-team"><b>Dark</b><ul></ul></div></div>
      <table><tbody></tbody></table><dl class="fb-record"><div><dt>Wins</dt><dd></dd></div><div><dt>Best score</dt><dd></dd><b class="fb-new" hidden>New best</b></div></dl><p class="fb-small fb-rematch" role="status"></p>${go('again', 'Play again')}</div>`, box),
  };
  const $ = (e, s) => e.querySelector(s), $$ = (e, s) => [...e.querySelectorAll(s)], buttons = e => $$(e, '.fb-go button');
  const who = $$(els.setup, '[data-who]'), rider = $(els.setup, '.fb-rider'), start = $(els.setup, '[data-do=start] span'), again = $(els.over, '[data-do=again] span'), kits = $$(els.setup, '[data-side]'), levels = $$(els.setup, '[data-level]'), refs = $$(box, '.fb-ref');
  const link = $(rider, 'button'), acts = buttons(els.setup), rows = { get setup() { return waiting ? [[link], acts] : [...(online ? [who] : []), kits, choice.rider ? [link] : levels, acts]; }, pause: [buttons(els.pause)], over: [buttons(els.over)] };
  let waiting = false; const choice = { side: saved.side ?? 0, level: saved.level ?? 'normal', rider: online && !!saved.rider }, DO = { link: () => onLink?.(), start() { const { rider, ...o } = choice; onStart(rider ? { ...o, rider } : o); }, leave: onLeave, resume: onResume, again: onAgain };
  const result = createResult(els.over, { saved, seconds, onTick }); let name = '', at = null, since = 0, hands = '', gone = 0;

  function mark() { els.setup.classList.toggle('rider', choice.rider); els.setup.classList.toggle('waiting', waiting); start.textContent = waiting ? 'Stop looking' : 'Kick off'; for (const b of who) tick(b, !!b.dataset.who === choice.rider); for (const b of kits) tick(b, +b.dataset.side === choice.side); for (const b of levels) tick(b, b.dataset.level === choice.level); }
  function tick(b, on) { b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
  /** What was picked jumps: the shirt towards you, the word on the spot. */
  function pick(b) { move(b.querySelector('svg') || b.firstElementChild || b, b.dataset.side ? [[0, 'none'], [.3, 'translateY(-12px) rotate(-7deg) scale(1.16)'], [.6, 'translateY(3px) rotate(3deg) scale(.97)'], [1, 'none']] : [[0, 'scale(.88, .8)', null, SPRING], [1, 'none']], b.dataset.side ? 420 : 260); }
  function choose(b) { pick(b); if (b.dataset.who !== undefined) choice.rider = !!b.dataset.who; else if (b.dataset.side) choice.side = +b.dataset.side; else choice.level = b.dataset.level; mark(); }
  function focus(b) { point(b); b.classList.add('cur'); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
  const chosen = row => row.find(b => b.getAttribute('aria-checked') === 'true') || row[0];
  /** Keys and pads have no finger on the button, so it goes down by itself. */
  function press(b) { const face = b.firstElementChild; move(face || b, face ? [[0, 'translateY(0)'], [.4, 'translateY(0) scale(.97, .92)', null, SPRING], [1, 'translateY(-6px)']] : [[0, 'scale(.93)', null, SPRING], [1, 'none']], 260); }
  function act(b) {
    if (waiting && b.getAttribute('role') === 'radio') return;
    if (b.getAttribute('role') === 'radio') { choose(b); return onTick?.('move'); }
    if (name === 'over' && performance.now() - since < GUARD) return;
    press(b); onTick?.(b.dataset.do === 'leave' ? 'back' : 'ok'); DO[b.dataset.do]?.();
  }
  const point = b => { at?.classList.remove('cur'); at = b; };
  for (const e of Object.values(els)) {
    e.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { point(b); act(b); } });
    e.addEventListener('focusin', e => { if (e.target !== at && e.target.matches('button')) point(e.target); });
  }
  mark();

  return {
    show(n, state, was) {
      const off = was === 'setup' && n === 'play'; els.setup.classList.toggle('leaving', off); clearTimeout(gone); if (off) gone = setTimeout(() => els.setup.classList.remove('leaving'), LEAVING);
      name = n; point(null); since = performance.now(); if (n === 'over' && state) result.show(state); if (!rows[n]) { if (box.contains(document.activeElement)) document.activeElement.blur(); return; }
      els[n].firstChild.scrollTop = 0; focus(chosen(rows[n][0]));
    },
    /** Looking for somebody to play: news is said under the shirts, or at full time under the numbers. on: the search is running. */
    rider(news, on = waiting) { rider.firstChild.textContent = news; if (on !== waiting) { waiting = on; mark(); if (name === 'setup') focus(acts[0]); } },
    /** What this match is: names of the two people, or null against the computer. */
    against(names) { $(els.pause, 'h2').textContent = names ? 'Still playing' : 'Paused'; $(els.pause, '.fb-small').textContent = names ? 'The match does not stop. Leaving now counts as a loss.' : 'Leaving now counts as a loss.'; this.rematch('', 'Play again'); },
    rematch(news, label) { $(els.over, '.fb-rematch').textContent = news; if (label) again.textContent = label; },
    fresh: result.remember, tick: () => result.tick(),
    /** Redraws the controls when the player picks up something else. */
    hands(kind, pad) { const h = kind + pad; if (h === hands) return; hands = h; const html = controlsHTML(kind, pad); for (const r of refs) r.innerHTML = html; },
    /** Takes a menu command; true if it was used. */
    menu(c) {
      const R = rows[name]; if (!R) return false; let r = R.findIndex(row => row.includes(at)), row = R[Math.max(0, r)];
      if (r < 0) { focus(chosen(R[0])); if (c !== 'back' && c !== 'pause') return true; r = 0; }
      if (c === 'up' || c === 'down') { const next = R[r + (c === 'up' ? -1 : 1)]; if (!next) { if (R.length === 1) return along(row, c === 'up' ? -1 : 1); return true; } focus(chosen(next)); onTick?.('move'); }
      else if (c === 'left' || c === 'right') return along(row, c === 'left' ? -1 : 1);
      else if (c === 'ok') { act(at); if (R[r + 1] && name === 'setup' && at?.getAttribute('role') === 'radio') focus(chosen(R[r + 1])); }
      else if (name === 'setup') { onTick?.('back'); onLeave(); } else if (name === 'pause') { onTick?.('back'); onResume(); } else return false;
      return true;
    },
  };
  function along(row, d) { const b = row[row.indexOf(at) + d]; if (!b) return true; focus(b); if (b.getAttribute('role') === 'radio') choose(b); onTick?.('move'); return true; }
}
