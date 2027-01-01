// Small helpers that only touch the page when something has changed, and the one way anything here is set moving.
export function make(tag, cls, html, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.append(e); return e; }
/** A setter that only writes when what it would write has changed. */
const once = (work, write) => { let was; return v => { const now = work(v); if (now !== was) write(was = now); }; };
const steps = n => v => Math.round(Math.max(0, Math.min(1, v)) * n) / n;
export const text = el => once(String, v => { el.textContent = v; });
export const toggle = (el, cls) => once(Boolean, on => el.classList.toggle(cls, on));
/** Width of a bar, 0..1. */
export const bar = el => once(steps(200), v => { el.style.transform = `scaleX(${v})`; });
/** How strongly something shows, 0..1. */
export const fade = el => once(steps(50), v => { el.style.opacity = v; });
/** Puts an element at a point, in whole px. */
export function place(el) { let px = NaN, py = NaN; return (x, y) => { x = Math.round(x); y = Math.round(y); if (x !== px || y !== py) { px = x; py = y; el.style.transform = `translate(${x}px, ${y}px)`; } }; }
export const clock = s => { const n = Math.max(0, Math.ceil(s)); return `${n / 60 | 0}:${String(n % 60).padStart(2, '0')}`; };
export const TEAM = ['Light', 'Dark'];

const reduce = matchMedia('(prefers-reduced-motion: reduce)'), running = new WeakMap();
export const calm = () => reduce.matches;
export const HIT = 'cubic-bezier(.1, .9, .3, 1)', SPRING = 'cubic-bezier(.2, 1.7, .4, 1)';
/** One frame of a move: [when 0..1, transform, opacity, easing to the next]. What is left out or null stays as it is. */
function frame([offset, transform, opacity, easing]) { const f = { offset }; if (transform && !reduce.matches) f.transform = transform; if (opacity != null) f.opacity = opacity; else if (reduce.matches) f.opacity = 1; if (easing && !reduce.matches) f.easing = easing; return f; }
/** Moves an element through frames, from any point in the match and without a layout. A new move replaces the last one on the same element. With reduced motion only the opacity is left, and a move without any is dropped. */
export function move(el, frames, ms, { delay = 0, fill = 'backwards' } = {}) {
  stop(el); if (reduce.matches && !frames.some(f => f[2] != null)) return;
  running.set(el, el.animate(frames.map(frame), { duration: ms, delay, fill }));
}
export function stop(el) { running.get(el)?.cancel(); running.delete(el); }

// Lettering with a hard outline and a flat face. The face is drawn from data-t, so both always say the same.
export const ink = (t, cls = '') => `<i class="fb-ink ${cls}" data-t="${t}">${t}</i>`;
export function write(el, t) { if (el.dataset.t !== t) { el.dataset.t = t; el.textContent = t; } }

// The style sheet arrives as a file of its own, so the plain test server and the built game both find it, and the street never pays for it.
let sheet = null;
export function styles() {
  return sheet ??= new Promise((done, fail) => { const l = make('link', '', '', document.head); l.onload = done; l.onerror = () => { l.remove(); sheet = null; fail(new Error('the football style sheet did not load')); }; l.rel = 'stylesheet'; l.href = new URL('../football.css', import.meta.url).href; });
}
/** Keeps something out of sight until it can be drawn properly. */
export function styled(el) { el.style.visibility = 'hidden'; styles().then(() => { el.style.visibility = ''; }, () => {}); }
