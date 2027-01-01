// Thumbs. The left half is a stick that starts wherever it is held and follows the thumb; the right has buttons that change with the ball.
import { styled, toggle, move as animate, HIT } from './dom.js';

const RADIUS = 46;              // px of slide for a full run
const DEAD = 7;                 // px that count as holding still
const REACH = 1.22;             // a button answers this much further out than it is drawn
const STICK_SIDE = .56;         // share of the width that belongs to the stick
const SWAP_GRACE = 170;         // ms after the buttons change in which a press was meant for the old one, so it does nothing
const FLICK = 20;               // px of slide on Trick that picks the side
// slot: [with the ball, without it], each [label, action]
const SLOTS = {
  pass: [['Pass', 'pass'], ['Press', 'pass']],
  through: [['Through', 'through'], ['Switch', 'switch']],
  shoot: [['Shoot', 'shoot'], ['Tackle', 'shoot']],
  sprint: [['Sprint', 'sprint'], ['Sprint', 'sprint']],
  trick: [['Trick', 'trick'], null],
};
const SPRING = 'cubic-bezier(.2, 1.9, .4, 1)';
const NAMES = Object.keys(SLOTS);

export function createTouch(root, { set, trick, pause }) {
  const box = document.createElement('div'); box.className = 'fb-input keep';
  box.innerHTML = `<div class="fb-touch"><div class="fb-stick"><i></i></div><div class="fb-btns">${NAMES.map(n => `<div class="fb-btn fb-${n}"><i></i><u></u><span></span></div>`).join('')}</div></div><button class="fb-pausebtn" type="button" aria-label="Pause"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z"/></svg></button>`;
  root.append(box); styled(box);
  const layer = box.querySelector('.fb-touch'), stick = box.querySelector('.fb-stick'), nub = stick.firstChild, pauseBtn = box.querySelector('.fb-pausebtn'), els = box.querySelectorAll('.fb-btn');
  const slots = NAMES.map((name, i) => ({ name, el: els[i], face: els[i].children[0], ring: els[i].children[1], label: els[i].lastChild, x: 0, y: 0, r: 0, finger: -1, action: '' }));
  const fingers = new Map();    // pointer id -> { stick } or { slot, x, y, also, fired }
  let mode = 0, swappedAt = -1e9, measured = false, bx = 0, by = 0;
  const ready = toggle(slots.find(s => s.name === 'trick').el, 'ready');      // lit while there is a man to beat
  const me = { x: 0, y: 0, follow, release, dispose };

  function paint() { for (const s of slots) { const v = SLOTS[s.name][mode]; if (v) s.label.textContent = v[0]; } layer.dataset.ball = mode === 0 ? 'yes' : 'no'; }
  /** Swap the buttons when the other side takes the ball. A loose ball changes nothing, so a first-time shot still works. */
  function follow(state, now) {
    ready(!!state && state.beatable >= 0);
    if (!state || state.ball.owner < 0) return; let team = -1; for (const p of state.players) if (p.id === state.ball.owner) team = p.team;
    const m = team === state.side ? 0 : 1; if (m === mode) return;
    for (const s of slots) if (s.name !== 'sprint') up(s);                             // a thumb still down on an old button has to lift to press the new one
    mode = m; swappedAt = now; measured = false; paint(); for (const s of slots) if (s.name !== 'sprint') animate(s.label, [[0, 'rotateX(80deg)', 0, SPRING], [1, 'none', 1]], 220); // Trick is not laid out without the ball, so places are measured again
  }
  function measure() { for (const s of slots) { const r = s.el.getBoundingClientRect(); s.x = r.left + r.width / 2; s.y = r.top + r.height / 2; s.r = r.width / 2; } measured = true; }
  function nearest(x, y) { let best = null, d = 1; for (const s of slots) { if (!SLOTS[s.name][mode]) continue; const q = Math.hypot(x - s.x, y - s.y) / (s.r * REACH); if (q < d) { d = q; best = s; } } return best; }

  // the box that is measured never moves: only what is drawn in it does
  function squash(s) { for (const e of [s.face, s.label]) animate(e, [[0, 'scale(1.1, .74)', null, HIT], [1, 'scale(.88)']], 90, { fill: 'both' }); animate(s.ring, [[0, 'scale(.8)', .95, HIT], [1, 'scale(1.75)', 0]], 380); }
  function spring(s) { for (const e of [s.face, s.label]) animate(e, [[0, 'scale(.88)', null, SPRING], [1, 'none']], 240); }
  function press(s, id, at) {
    if (s.finger >= 0) return false; s.finger = id; s.el.classList.add('on'); squash(s);
    if (s.name !== 'sprint' && at - swappedAt < SWAP_GRACE) { s.action = ''; return true; }
    s.action = SLOTS[s.name][mode][1]; if (s.action !== 'trick') set(s.action, true); return true;
  }
  function up(s) { if (s.finger < 0) return; s.finger = -1; s.el.classList.remove('on'); spring(s); if (s.action && s.action !== 'trick') set(s.action, false); s.action = ''; }
  function lift(s, id, fired) { if (s.finger !== id) return; if (s.action === 'trick' && !fired) trick(); up(s); }   // a tap goes where the run goes, a slide picks the side
  function stickTo(x, y) {
    let dx = x - bx, dy = y - by; const l = Math.hypot(dx, dy);
    if (l > RADIUS) { bx += dx * (1 - RADIUS / l); by += dy * (1 - RADIUS / l); dx = x - bx; dy = y - by; }   // the base trails behind the thumb, so turning back is always one short slide
    const d = Math.min(l, RADIUS), k = d < DEAD ? 0 : (d - DEAD) / (RADIUS - DEAD) / d; me.x = dx * k; me.y = -dy * k;
    stick.style.transform = `translate(${bx}px, ${by}px)`; nub.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  function down(e) {
    e.preventDefault(); if (!measured) measure(); try { layer.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    const x = e.clientX, y = e.clientY, s = nearest(x, y);
    if (s) { if (press(s, e.pointerId, e.timeStamp)) fingers.set(e.pointerId, { stick: false, slot: s, x, y, also: null, fired: false }); return; }
    if (x > innerWidth * STICK_SIDE) return; for (const f of fingers.values()) if (f.stick) return;
    fingers.set(e.pointerId, { stick: true }); bx = x; by = y; stick.classList.add('on'); stickTo(x, y);
  }
  function move(e) {
    const f = fingers.get(e.pointerId); if (!f) return; const x = e.clientX, y = e.clientY;
    if (f.stick) return stickTo(x, y);
    if (f.slot.action === 'trick' && !f.fired && Math.hypot(x - f.x, y - f.y) > FLICK) { f.fired = true; trick(x - f.x, f.y - y); }
    if (f.slot.name === 'sprint') {                                                    // roll the thumb off Sprint to shoot without slowing
      const s = nearest(x, y), t = s && s.name !== 'sprint' ? s : null; if (t === f.also) return;
      if (f.also) lift(f.also, e.pointerId, false); f.also = t && press(t, e.pointerId, e.timeStamp) ? t : null;
    }
  }
  function end(e) {
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); const lost = e.type === 'pointercancel';
    if (f.stick) { me.x = me.y = 0; stick.classList.remove('on'); return; }
    lift(f.slot, e.pointerId, f.fired || lost); if (f.also) lift(f.also, e.pointerId, lost);
  }
  function release() { for (const s of slots) up(s); fingers.clear(); me.x = me.y = 0; stick.classList.remove('on'); }

  const stop = e => e.preventDefault(), stale = () => { measured = false; release(); }, hit = () => { pauseBtn.blur(); pause(); };
  layer.addEventListener('pointerdown', down); layer.addEventListener('pointermove', move); layer.addEventListener('pointerup', end); layer.addEventListener('pointercancel', end);
  layer.addEventListener('touchstart', stop, { passive: false }); layer.addEventListener('touchmove', stop, { passive: false }); layer.addEventListener('contextmenu', stop);
  document.addEventListener('gesturestart', stop); addEventListener('resize', stale); pauseBtn.addEventListener('click', hit);
  function dispose() { document.removeEventListener('gesturestart', stop); removeEventListener('resize', stale); box.remove(); }
  paint(); return me;
}
