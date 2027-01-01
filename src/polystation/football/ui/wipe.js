// The change of picture to and from a replay: slanted bars close over everything, the logo stands on them for a moment, and they run on.
// Where every bar is depends on k alone, so it keeps step with the cut that index.js makes at .5.
import { make, calm } from './dom.js';
const BARS = ['near', 'steel', 'deep', 'mid', 'near', 'violet', 'deep', 'mid', 'near'];
const COVERED = .37;               // k at which the last bar is home; it all runs backwards from 1 - COVERED
const LEAD = .5;                   // share of the way in by which the last bar starts after the first
const LOGO = [.27, .4];            // k between which the logo comes in
const share = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));

export function createWipe(parent) {
  const n = BARS.length, el = make('div', 'fb-wipe', `${BARS.map((c, i) => `<i class="fb-${c}" style="left:calc((100vw + 80vh) * ${i / n} - 40vh)"></i>`).join('')}<img src="./brand/polystation-white.png" alt="">`, parent); el.setAttribute('aria-hidden', 'true');
  const bars = [...el.querySelectorAll('i')], logo = el.lastChild, far = n * 100 + 60; let was = 0; // % of a bar's own width: past the edge
  return k => {
    if (k === was) return; was = k; const out = k > .5, q = out ? 1 - k : k; // q runs 0 to .5 and back
    el.style.visibility = q > 0 ? 'visible' : 'hidden'; if (q <= 0) return;
    if (calm()) { el.style.opacity = share(q, 0, .4); for (const b of bars) b.style.transform = 'skewX(-20deg)'; logo.style.transform = 'none'; logo.style.opacity = 1; return; }
    el.style.opacity = 1;
    for (let i = 0; i < n; i++) {
      const late = (out ? i : n - 1 - i) / (n - 1) * LEAD * COVERED, t = share(q, late, late + COVERED * (1 - LEAD)), left = (1 - t) * (1 - t); // the leading edge first, both ways
      bars[i].style.transform = `translateX(${(out ? 1 : -1) * left * far}%) skewX(-20deg)`;
    }
    const l = share(q, LOGO[0], LOGO[1]); logo.style.opacity = l; logo.style.transform = out ? `translateX(${(1 - l) * 40}vw) scale(${1 + (k - .5) * .5})` : `translateX(${(l - 1) * 14}vw) scale(${1 + (1 - l) * .9 + (.5 - q) * .5})`;
  };
}
