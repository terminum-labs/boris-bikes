// The test before a ride home: a hire app holds up three STOP signs, one after another. The time to tap never changes; the phone does.
import { clamp } from '../../data.js';
export const WINDOW = 600, SIGNS = 3, RETRY = 5;
const GRACE = 90, W = 300, H = 610, ZONE = [264, 372], SIGN = 96, quiet = matchMedia('(prefers-reduced-motion: reduce)'); // GRACE: a tap made in time may still be on its way to us when the time is up
const el = (c, h, p, t = 'div') => { const e = document.createElement(t); e.className = c; if (h) e.innerHTML = h; p?.append(e); return e; };
const svg = (t, n = 100) => `<svg viewBox="0 0 ${n} ${n}" aria-hidden="true">${t}</svg>`, OCT = svg('<path d="M30.5 3h39L97 30.5v39L69.5 97h-39L3 69.5v-39Z" fill="#fff"/><path d="M32.6 8h34.800L92 32.6v34.800L67.400 92H32.6L8 67.400V32.6Z" fill="#c8102e"/><text x="50" y="60.5" text-anchor="middle" font-family="Archivo Narrow, Arial Narrow, sans-serif" font-weight="700" font-size="30" letter-spacing=".5" fill="#fff">STOP</text>'),
  PIP = `<i>${svg('<path class="y" d="m6.500 12.500 4 4 7.500-8.500"/><path class="n" d="m8 8 8 8m0-8-8 8"/>', 24)}</i>`, RING = `<em>${svg('<circle cx="50" cy="50" r="45"/><circle cx="50" cy="50" r="45" pathLength="1"/>')}<strong></strong></em>`,
  TICK = svg('<circle cx="50" cy="50" r="46" fill="#ffd23a"/><path d="m29 52 15 15 28-32" fill="none" stroke="#14161a" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'),
  LOOK = { ready: [OCT, 'Quick check', 'Three STOP signs, one at a time. Tap each one the moment you see it.'], play: ['', 'Wait for it'], fail: [RING], done: [TICK, 'Unlocked'], again: ['', 'Ready when you are', 'Three signs, from the start.'] }; // what the glass shows in each state
const lap = (t, a) => Math.sin(t * .9 + a) + .6 * Math.sin(t * 1.73 + a * 2.1);

export class Stop {
  constructor(root, sound, drunk) {
    this.sound = sound; this.drunk = drunk; this.on = false; this.state = 'off'; this.x = this.y = 0; this.blur = -1;
    const B = this.box = el('stop off', '', root); B.setAttribute('role', 'dialog'); B.setAttribute('aria-modal', 'true'); B.setAttribute('aria-label', 'Unlock your bike');
    this.phone = el('stphone', '', B); const G = el('stglass', '', this.phone); el('stbar', '<time></time><i></i>', G); el('sthead', '<b>trundle</b><span></span>', G); this.clock = G.querySelector('time'); this.bike = G.querySelector('.sthead span');
    this.pips = el('stpips', PIP.repeat(SIGNS), G); this.zone = el('stzone', '', G); this.word = el('stword', '', this.zone); this.word.setAttribute('role', 'status'); this.sign = el('stsign off', OCT, this.zone); this.main = el('stmain', '', G, 'button'); this.quit = el('stquit', '', G, 'button');
    this.main.onclick = () => { this.start(); }; this.quit.onclick = () => this.cancel();
    B.addEventListener('pointerdown', e => { if (this.state !== 'play' || e.target.closest('button')) return; e.preventDefault(); this.tap(e.timeStamp, !!e.target.closest('.stsign')); });
    addEventListener('keydown', e => this.key(e), true); this.step = this.step.bind(this);
  }
  /** o = { back: the words on the way out, cancel(), pass() } */
  open(o) {
    this.o = o; this.on = true; this.quit.textContent = o.back; this.bike.textContent = 'Bike ' + (40000 + Math.floor(Math.random() * 9999)); const d = new Date(); this.clock.textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; this.box.classList.remove('off', 'gone'); this.show('ready'); this.t0 = performance.now(); this.main.focus({ preventScroll: true }); requestAnimationFrame(this.step);
  }
  show(s, title, text) {
    const [pic, t, x = ''] = LOOK[s], idle = s === 'ready' || s === 'again'; this.state = s; this.box.dataset.state = s; this.sign.classList.add('off'); this.up = 0; this.shown = false; if (idle) this.got = 0;
    this.word.innerHTML = `${pic}<b>${title || t}</b><span>${text || x}</span>`; this.count = this.word.querySelector('strong'); this.main.textContent = s === 'ready' ? 'Start' : 'Try again'; this.main.classList.toggle('off', !idle); this.quit.classList.toggle('off', s === 'done'); this.mark();
  }
  mark() { [...this.pips.children].forEach((e, i) => { e.classList.toggle('on', i < this.got); e.classList.toggle('bad', this.state === 'fail' && i === this.got); }); }
  start() { if (this.state !== 'ready' && this.state !== 'again') return; this.got = 0; this.last = null; this.show('play'); this.next(performance.now()); this.due += 400; }
  /** Uneven on purpose: mostly a second or so, now and then a long wait. */
  next(now) { this.up = 0; this.due = now + 550 + Math.random() * 1100 + (Math.random() < .3 ? 900 : 0); this.deaf = now + 180; }
  place() { const [w, h] = ZONE, L = this.last; let x, y, n = 0; do { x = Math.random() * (w - SIGN); y = Math.random() * (h - SIGN); } while (L && Math.hypot(x - L[0], y - L[1]) < 120 && ++n < 20); this.last = [x, y]; this.sign.style.left = x.toFixed(0) + 'px'; this.sign.style.top = y.toFixed(0) + 'px'; this.sign.classList.remove('off'); }
  /** at: when the finger came down, by the browser's own clock, however late the news reaches us. */
  tap(at, hit) {
    if (this.state !== 'play') return; if (!this.up || at < this.up) { if (at < this.deaf) return; return this.fail('Too early', 'That was before the sign.'); } if (at - this.up > WINDOW) return this.fail('Too slow', 'The sign had gone.'); if (!hit) return this.fail('Missed', 'Tap the sign itself.');
    this.took = at - this.up; this.got++; this.mark(); this.sign.classList.add('off'); this.sound.ping(660 + this.got * 110, .25, .07); if (this.got >= SIGNS) return this.done(); this.next(performance.now());
  }
  fail(title, text) { this.show('fail', title, text); this.until = performance.now() + RETRY * 1000; this.left = RETRY; this.count.textContent = RETRY; this.sound.ping(196, .3, .08); }
  done() { this.show('done', '', this.bike.textContent + ' is yours.'); this.sound.ping(784, .3, .08); this.sound.thud(.4); this.box.classList.add('gone'); this.end = performance.now() + 1150; }
  close() { this.on = false; this.state = 'off'; this.box.classList.add('off'); this.box.ownerDocument.activeElement?.blur?.(); }
  cancel() { if (!this.on || this.state === 'done') return; this.close(); this.o.cancel?.(); }
  key(e) {
    if (!this.on) return; const c = e.code; if (c === 'Tab' || e.metaKey || e.ctrlKey || e.altKey) return; e.stopImmediatePropagation(); if ((c === 'Enter' || c === 'Space') && document.activeElement === this.quit) return; e.preventDefault(); if (e.repeat) return;
    if (c === 'Escape' || c === 'KeyQ') this.cancel(); else if (!/^(Space|Enter|NumpadEnter|KeyE)$/.test(c)) return; else if (this.state === 'play') this.tap(e.timeStamp, true); else this.start();
  }
  step(now) {
    if (!this.on) return; requestAnimationFrame(this.step); const S = this.state, late = this.up && now - this.up > WINDOW + GRACE;
    if (S === 'play') { if (this.shown) { this.up = now; this.shown = false; } /* it was drawn with the frame before this one */ else if (!this.up && now >= this.due) { this.place(); this.shown = true; } else if (late) this.fail('Too slow', 'The sign had gone.'); }
    if (S === 'fail') { const n = Math.ceil((this.until - now) / 1000); if (n <= 0) this.show('again'); else if (n !== this.left) { this.left = n; this.count.textContent = n; } }
    if (S === 'done' && now > this.end) { const f = this.o.pass; this.close(); f?.(); return; } this.sway((now - this.t0) / 1000);
  }
  /** The hand is as steady as its owner. What is on the glass follows a moment after the glass. */
  sway(t) {
    const L = clamp(this.drunk.level, 0, 12), k = Math.min(innerWidth > 640 ? 1.25 : 1, (innerHeight - 20) / H), m = quiet.matches ? 0 : 1, A = m * Math.min(1.5 + L * 2.9, 14 + Math.max(0, innerWidth - W * k) * .3), X = q => lap(q, 0) * A, Y = q => lap(q, 2) * A * .7, late = t - .1 - L * .022;
    this.phone.style.transform = `translate(${X(t).toFixed(1)}px,${Y(t).toFixed(1)}px) rotate(${(lap(t * .8, 4) * L * .62 * m).toFixed(2)}deg) scale(${k.toFixed(3)})`; this.zone.style.transform = `translate(${((X(late) - X(t)) * .8).toFixed(1)}px,${((Y(late) - Y(t)) * .8).toFixed(1)}px)`;
    const b = Math.round(clamp(L - 2, 0, 10)) * .45; if (b !== this.blur) { this.blur = b; this.phone.firstChild.style.filter = b ? `blur(${b}px)` : ''; }
  }
}
