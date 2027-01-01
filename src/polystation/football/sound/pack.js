// Everything the match can play, by name: the sounds of ui/noises.js, made by code before the first whistle.
import { NOISES } from '../ui/noises.js';

const BITE = 5;                         // ms of work before the game gets a turn

const pots = {}; let cooking = null;
const rest = () => new Promise(r => setTimeout(r));

async function cook(list) {
  let t = performance.now(); const turn = async () => { if (performance.now() - t > BITE) { await rest(); t = performance.now(); } };
  for (const k in list) {
    let q = list[k](); if (q.next) for (;;) { const s = q.next(); if (s.done) { q = s.value; break; } await turn(); }
    const b = new AudioBuffer({ length: q.ch[0].length, numberOfChannels: q.ch.length, sampleRate: q.sr }); q.ch.forEach((d, i) => b.copyToChannel(d, i)); pots[k] = b; await turn();
  }
}

/** Makes every sound once; the result is kept for the next match. */
export function stock() { return cooking ??= cook(NOISES).then(() => pots); }
