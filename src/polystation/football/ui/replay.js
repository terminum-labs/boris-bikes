// The frame round a replay: running strips above and below, the label, and a mark for slow motion.
import { make, toggle } from './dom.js';
const SLOW = .5;                         // pace below which it counts as slow motion

export function createReplay(parent) {
  const el = make('div', 'fb-replay', '<div class="fb-strip"><i></i></div><div class="fb-strip"><i></i></div><p><b>Replay</b><span><i></i><i></i><i></i>Slow</span></p>', parent), slow = toggle(el, 'slow');
  return { pace(p) { slow(p < SLOW); } };
}
