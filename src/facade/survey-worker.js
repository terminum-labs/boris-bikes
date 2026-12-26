// Works out what the walls of a piece of the map look out on, beside the game (src/pieces.js): it takes a tenth of a second in one go.
import { surveyed } from './survey.js';
const pack = ({ head, get, lines }) => ({ head, get: k => get[k], lines: k => ({ ...lines[k], of: i => lines[k].xy.subarray(lines[k].at[i] * 2, lines[k].at[i + 1] * 2) }) });
self.onmessage = ({ data: { bp, sp, skip } }) => { const q = surveyed(pack(bp), pack(sp), skip, true), s = q.survey; s.E = s.H = s.names = null; postMessage({ ...q, mh: bp.get.mh }, [s.b.buffer, s.r.buffer]); };
