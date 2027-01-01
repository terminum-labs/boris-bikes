// Keyboard, gamepad and touch turned into the one input object the match reads. The last device used wins.
//
// Call read() once in each frame that steps the match: every call hands over at most one change per button, so a tap shorter
// than a frame still arrives as a press followed by a release. menu() is called every frame on every screen; when it sees any
// screen but play, the buttons start clean when play returns, so the button that answered a menu is not also a shot. camYaw is the way the camera looks along the ground, in pitch space: [cos, sin] in (x, z).
import { createPad } from './ui/pad.js';
import { createTouch } from './ui/touch.js';

const ACTIONS = ['pass', 'through', 'loft', 'shoot', 'sprint', 'switch'];
const KEYS = { KeyJ: 'pass', KeyI: 'through', KeyL: 'loft', Space: 'shoot', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyQ: 'switch' };
const TRICK = 'KeyK';
const WAYS = { KeyD: 'right', KeyA: 'left', KeyW: 'up', KeyS: 'down', ArrowRight: 'right', ArrowLeft: 'left', ArrowUp: 'up', ArrowDown: 'down' };
const STEER = { right: [1, 0], left: [-1, 0], up: [0, 1], down: [0, -1] };            // screen space: right, up
const MENU = { ...WAYS, Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', KeyJ: 'ok', Escape: 'pause', Backspace: 'back' };
const MAX_FLIPS = 4;        // changes kept waiting per button: two full taps
const MENU_STALE = 400;     // ms a menu command waits to be read
const MENU_QUEUE = 8;
const PLAYING = 500;        // ms since the last read that still counts as playing, for pausing when a pad drops out
const BUZZ_LEAST = 12, BUZZ_LONG = 260; // ms: shorter cannot be felt on a phone, and longer is broken into beats
const SRC_PAD = 1 << 20, SRC_TOUCH = 1 << 21;                                         // who holds a button; keys take the low bits

const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');

export function createInput(root) {
  const buttons = {}; for (const a of ACTIONS) buttons[a] = { held: 0, out: false, flips: 0, blocked: false };
  const moves = {}; for (const k in WAYS) moves[k] = { down: false, tapped: false };
  const codes = Object.keys(KEYS), queue = [];
  const out = { x: 0, z: 0, pass: false, through: false, loft: false, shoot: false, sprint: false, switch: false, trick: null };
  const flick = { on: false, x: 0, y: 0 }, way = { x: 0, z: 0 };                       // a trick waiting to be read, with the side to go on the screen; 0, 0 = wherever the run is going
  let kind = '', lastRead = -1e9, elsewhere = false;

  /** Back in play after a menu: drop what was pressed there, before anything new counts. */
  function settle() { if (elsewhere && root.dataset.fb === 'play') clear(); }
  function set(action, source, on) {
    settle(); const b = buttons[action], was = b.held !== 0; b.held = on ? b.held | source : b.held & ~source; const now = b.held !== 0;
    if (was === now) return;
    if (b.blocked) { if (!now) b.blocked = false; return; }
    if (++b.flips > MAX_FLIPS) b.flips -= 2;
  }
  function trick(x = 0, y = 0) { settle(); flick.on = true; flick.x = x; flick.y = y; }
  function command(c) { if (queue.length >= MENU_QUEUE) queue.shift(); queue.push({ c, t: performance.now() }); }
  function use(k) { if (k === kind) return; kind = k; root.dataset.fbKind = k; }
  function letGo() {
    codes.forEach((c, i) => set(KEYS[c], 1 << i, false));
    for (const k in moves) moves[k].down = false;
    touch.release();
  }

  const touch = createTouch(root, { set: (a, on) => set(a, SRC_TOUCH, on), trick, pause: () => command('pause') });
  const pad = createPad({
    set: (a, on) => set(a, SRC_PAD, on), trick, command, used: () => use('pad'),
    style: s => { root.dataset.fbPad = s; },
    lost() { if (kind !== 'pad') return; use(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'); if (performance.now() - lastRead < PLAYING) command('pause'); },
  });

  function keydown(e) {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const c = e.code, m = MENU[c]; if (!m && !KEYS[c] && c !== TRICK) return;
    e.preventDefault(); use('keys');
    if (m && (!e.repeat || WAYS[c])) command(m);                                       // only steering repeats when held
    if (e.repeat) return;
    if (KEYS[c]) set(KEYS[c], 1 << codes.indexOf(c), true);
    if (WAYS[c]) moves[c].down = moves[c].tapped = true;
    if (c === TRICK) trick();
  }
  function keyup(e) {
    const c = e.code; if (/^(Meta|Control|Alt)/.test(c)) return letGo();               // a Mac sends no keyup for keys let go under Cmd
    if (KEYS[c]) set(KEYS[c], 1 << codes.indexOf(c), false);
    if (WAYS[c]) moves[c].down = false;
    if (c === 'Space' && !typing(e)) e.preventDefault();                               // or Firefox presses the focused button as well
  }
  const pointer = e => { if (e.pointerType !== 'mouse') use('touch'); else if (kind === 'touch') use('keys'); if (root.dataset.fb === 'replay' && !e.target.closest?.('button')) command('ok'); };   // tap a replay to skip it
  const leave = () => { letGo(); pad.release(); };
  const hidden = () => { if (document.hidden) leave(); };
  addEventListener('keydown', keydown); addEventListener('keyup', keyup); addEventListener('blur', leave);
  addEventListener('pointerdown', pointer, true); document.addEventListener('visibilitychange', hidden);
  use(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys');

  /** Forget waiting presses. Anything still held does nothing until it is let go; running and sprinting carry on. */
  function clear() {
    elsewhere = false; flick.on = false; for (const k in moves) moves[k].tapped = false;
    for (const a of ACTIONS) { const b = buttons[a]; b.flips = 0; if (a === 'sprint') b.out = b.held !== 0; else { b.out = false; b.blocked = b.held !== 0; } }
  }

  /** A phone's motor has no strength, only length: a big one becomes a long beat with shorter ones after it. */
  function buzz(strength, ms) { if (!navigator.vibrate) return; const n = Math.max(BUZZ_LEAST, Math.round(ms * strength)); navigator.vibrate(n < BUZZ_LONG ? n : [n * .4 | 0, 40, n * .25 | 0, 50, n * .15 | 0]); }

  return {
    clear,
    get kind() { return kind; },
    read(state, camYaw = -Math.PI / 2) {
      lastRead = performance.now(); pad.poll(); settle(); touch.follow(state, lastRead);
      let sx = pad.x + touch.x, sy = pad.y + touch.y, kx = 0, ky = 0;
      for (const k in moves) { const m = moves[k]; if (m.down || m.tapped) { const [right, up] = STEER[WAYS[k]]; kx += right; ky += up; } m.tapped = false; }
      const kl = Math.hypot(kx, ky) || 1; sx += kx / kl; sy += ky / kl;
      const l = Math.max(1, Math.hypot(sx, sy)), fx = Math.cos(camYaw), fz = Math.sin(camYaw); sx /= l; sy /= l;
      out.x = sy * fx - sx * fz; out.z = sy * fz + sx * fx;
      for (const a of ACTIONS) { const b = buttons[a]; if (b.flips) { b.out = !b.out; b.flips--; } out[a] = b.out; }
      out.trick = null;
      if (flick.on) {
        flick.on = false; const l = Math.hypot(flick.x, flick.y) || 1; way.x = (flick.y * fx - flick.x * fz) / l; way.z = (flick.y * fz + flick.x * fx) / l; out.trick = way;
      }
      return out;
    },
    /** The next menu command, or null. Never touches the match buttons, so 'ok' cannot eat a pass. */
    menu() { if (root.dataset.fb !== 'play') elsewhere = true; pad.poll(); const t = performance.now(); while (queue.length) { const q = queue.shift(); if (t - q.t < MENU_STALE) return q.c; } return null; },
    /** strength 0..1. Does nothing where there is no motor. */
    rumble(strength, ms) { if (kind === 'pad') pad.rumble(strength, ms); else if (kind === 'touch') buzz(strength, ms); },
    dispose() {
      removeEventListener('keydown', keydown); removeEventListener('keyup', keyup); removeEventListener('blur', leave);
      removeEventListener('pointerdown', pointer, true); document.removeEventListener('visibilitychange', hidden);
      pad.dispose(); touch.dispose(); delete root.dataset.fbKind; delete root.dataset.fbPad;
    },
  };
}
