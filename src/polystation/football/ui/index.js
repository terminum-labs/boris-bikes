// Every screen of the football. All of it is built here, once, when createUI is called; play only changes text and transforms.
//
// ui.update(state, kind, at): at is optional, { power, marker, ball, camYaw }. power = the point under the player's feet and marker = the point
// over the head, both { x, y } in css px inside the root; without power the bar sits at the bottom of the screen. camYaw turns the radar to match.
// ui.menu(command) takes what inp.menu() gives and says whether it was used. onTick('move' | 'ok' | 'back') is for snd.tick.
// ui.moment(m), ui.wipe(k) and state.mood: see juice.js and "Juice" in docs/FOOTBALL.md. ui.pace(p) is the same as snd.pace and shows slow motion in a replay.
import { make, styled, text } from './dom.js';
import { createHud } from './hud.js';
import { createMenus } from './menus.js';
import { createWipe } from './wipe.js';

/** Fetches the style sheets ahead of time; createUI does it otherwise. */
export { styles } from './dom.js';

export function createUI(root, { onStart, onAgain, onLeave, onResume, onTick, onLink, online = false, saved = {}, seconds = 180 }) {
  const box = make('div', 'fb keep', '', root), hud = createHud(box), menus = createMenus(box, { onStart, onAgain, onLeave, onResume, onTick, onLink, online, saved, seconds }), wipe = createWipe(box), note = make('p', 'fb-note', '', box), noted = text(note); note.setAttribute('role', 'status'); menus.against(null);
  let state = null, screen = '', resting = false;
  /** A goal or the last whistle: the thumbs have nothing to do. */
  function rest(on) { if (on !== resting) root.toggleAttribute('data-fb-rest', resting = on); }
  styled(box);
  return {
    update(s, kind, at) {
      if (s) state = s; rest(screen === 'play' && !!s && (s.phase === 'goal' || s.phase === 'over')); menus.hands(kind, kind === 'pad' ? root.dataset.fbPad || 'xbox' : ''); if (screen === 'over') menus.tick();
      if (s && screen !== 'setup' && screen !== 'over') { hud.update(s, at); if (screen === 'play' && s.phase !== 'goal') hud.calm(); }
    },
    on(e) { if (e.type === 'kick') hud.kicked(); if (state && e.type === 'whistle' && e.kind === 'golden') hud.golden(); },
    moment(m) { if (state) hud.moment(m, state); },
    wipe, pace: hud.pace,
    show(name) {
      const fresh = name === 'setup' || (name === 'play' && screen !== 'pause' && screen !== 'replay');
      if (fresh) { hud.reset(); menus.fresh(state); if (name === 'play' && state) hud.lineup(state); } else if (name === 'replay' || name === 'over') hud.quiet();
      const was = screen; screen = name; box.dataset.screen = root.dataset.fb = name; menus.show(name, state, was);
    },
    menu: c => menus.menu(c), rider: menus.rider, rematch: menus.rematch, against: names => menus.against(names),
    /** One line about the other person or the connection, over the picture for as long as it is true. '' takes it away. */
    note(t) { noted(t); note.classList.toggle('on', !!t); },
    dispose() { rest(false); box.remove(); delete root.dataset.fb; },
  };
}
