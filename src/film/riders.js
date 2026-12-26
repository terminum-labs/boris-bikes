// The films on the landing page: one rider after another, each in their own part of London, all framed alike, so that a passing bus can hide the change from one to the next. Made by tools/riders.mjs.
// who: { who: an id from src/people/cast.js, pal: colours, tall: her size, for legs that would not reach the pedals }; without it Rosie rides. The camera runs ahead on the kerb side and looks back, so the rider is on the right and looks towards the words on the left.
/** A road through two or more points; o metres to the rider's right of its middle. */
const road = (P, o) => P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / l * o, p[1] + (b[0] - a[0]) / l * o]; });
export const FRAME = { p: [-2.0, 1.02, 3.9], look: [1.3, 1.62, .55], mm: 23 };
const key = (k, c) => ({ p: [-2.6, 2.1, 3.2], k, c, at: 1.35, angle: .5 });
/** 60 pictures a second, shadows that begin at the tyres, no red glow by day, and a camera that rides along rather than being bolted on. way: a different drift for each rider; all begin and end near FRAME. */
const cam = (way = 0) => { const [a, b] = [[[-2.25, .92, 3.62], [-1.75, 1.14, 3.95]], [[-1.78, 1.12, 3.92], [-2.22, .95, 3.66]], [[-2.12, 1.14, 3.6], [-1.84, .94, 3.92]]][way]; return { hand: .8, ends: [1, 1], keys: [{ t: 0, on: 'lead', ...FRAME }, { t: 2.6, on: 'lead', ...FRAME, p: a, look: [way === 1 ? 1.36 : 1.2, 1.6, .5] }, { t: 5.6, on: 'lead', ...FRAME, p: b, look: [way === 1 ? 1.2 : 1.36, 1.6, .6] }, { t: 8.4, on: 'lead', ...FRAME, p: [-2.05, 1.04, 3.75] }] }; };
const shot = (id, o) => ({ id, beats: 14, at: 0, take: 1, gap: 30, shadow: 80, snug: .1, halo: 0, cam: cam(o.way), ...o });
const nod = [[0, .08], [2.2, .06], [3, .02], [4.4, .1], [6, .06], [8.4, .08]];
export const RIDERS = [ // one day in London, from morning to a wet night. look: where each of them glances, left is below 0; gear: how fast they pedal for their speed
  shot('r-westminster', { shadow: 60, time: [[0, 'morning']], key: key(2, 0xfff0dd), lead: { who: { who: 'mum', pal: 1 }, gear: 1.2, ride: { pts: road([[290, 787.4], [400, 794.2], [520, 801.7]], -2.4), speed: 6, start: 62 }, acts: [[0, 'ride', { nod, look: [[0, 0], [1.5, .02], [2.1, -.42], [3.5, -.38], [4.2, .04], [5.6, .02], [6.3, .34], [7.3, .3], [8, 0]] }]] } }),
  shot('r-mall', { way: 1, ban: ['routemaster', 'modern_bus', 'british_van'], time: [[0, 'two']], key: key(26, 0xfff6ea), lead: { who: { who: 'old_woman', pal: 0, seed: 5, tall: 1.2 }, gear: 1.08, ride: { pts: road([[-782, 630], [-667, 554], [-548, 476], [-296, 310]], -2.6), speed: 5, start: 8 }, acts: [[0, 'ride', { swing: 1.15, nod: [[0, .1], [3, .08], [4.2, .02], [6, .04], [8.4, .1]], look: [[0, 0], [2.6, .03], [3.5, .36], [5.2, .32], [6.1, 0], [6.8, -.2], [7.6, -.16], [8.3, 0]] }]] } }),
  shot('r-stpauls', { way: 2, time: [[0, 'gold']], sun: { si: 5.6, exp: 1.2 }, key: key(34, 0xffe8cc), lead: { who: { who: 'suit_man', pal: 0, seed: 7 }, gear: 1.32, ride: { pts: road([[1890, -642], [1877, -645], [1817, -656], [1738, -676], [1716, -682]], -1.7), speed: 5.6, start: 22 }, acts: [[0, 'ride', { swing: 1.7, nod: [[0, .1], [1.6, .06], [2.6, .02], [4, .1], [8.4, .1]], look: [[0, 0], [1, 0], [1.7, .32], [2.7, .3], [3.4, -.04], [5, -.05], [5.7, -.4], [6.9, -.36], [7.7, 0]] }]] } }),
  shot('r-tower', { time: [[0, 'sunset']], ev: .4, key: key(16, 0xffdcb8), empty: [[3668, 243, 60, 'people', 1], [3700, 170, 60, 'people', 1]], lead: { who: { who: 'hijab_woman', pal: 2, seed: 9, hem: .17, tall: 1.15 }, gear: 1.2, ride: { pts: road([[3640, 314], [3668, 243], [3718, 126], [3744, 60]], -2.2), speed: 5.6, start: 92 }, acts: [[0, 'ride', { swing: 1.35, nod: [[0, .08], [2, .06], [3.2, -.05], [4.8, -.04], [6, .08], [8.4, .08]], look: [[0, 0], [2.2, .02], [3.1, -.4], [4.9, -.34], [5.8, .06], [8.4, 0]] }]] } }),
  shot('r-albert', { way: 1, halo: .25, time: [[0, 'dusk']], ev: .6, key: key(4, 0xffd9ac), lead: { gear: 1.18, ride: { pts: road([[-2705, 2763], [-2679, 2850], [-2640, 2971], [-2620, 3030]], -1.6), speed: 5.8, start: 150 }, acts: [[0, 'ride', { ground: true, look: [[0, 0], [1.7, .02], [2.4, -.38], [3.9, -.34], [4.7, .02], [6, .02], [6.7, .28], [7.5, .24], [8.2, 0]] }]] } }),
  // he has music on, and it shows
  shot('r-soho', { way: 2, halo: .3, time: [[0, 'blue']], wet: .85, ev: .9, key: key(12, 0xffe2c0), build: [['shine', -390, -320, 130, .022, .8]], lead: { who: { who: 'student_m', pal: 1, seed: 11 }, gear: 1.25, ride: { pts: road([[-443, -240], [-427, -256], [-413, -287], [-394, -321], [-343, -389], [-300, -424], [-235, -468]], -1.8), speed: 5.4, start: 34 }, acts: [[0, 'ride', { swing: 1.6, nod: t => .09 + .055 * (.5 - .5 * Math.cos(t * Math.PI * 2 * 1.7)) ** 1.6, look: [[0, 0], [2.8, .02], [3.5, .34], [4.6, .3], [5.3, -.03], [6.2, -.3], [7.3, -.26], [8.1, 0]] }]] } }),
];
/** Pictures of the places the ride across the map passes, in the light of that part of the day. */
const place = (id, time, p, look, mm, o) => ({ id: 's-' + id, beats: 5, at: 0, take: 1, time: [[0, time]], ...o, cam: { hand: 0, keys: [{ t: 0, p, look, mm }] } });
export const PLACES = [
  place('albert', 'morning', [-2560, 26, 2790], [-2672, 9, 2872], 26),
  place('mall', 'two', [-815, 27, 605], [-960, 12, 730], 26),
  place('westminster', 'late', [430, 26, 905], [215, 36, 800], 26, { sun: { si: 6, exp: 1.2 } }),
  place('soho', 'dusk', [-466.5, 2.6, -188], [-449, 6.2, -232], 21, { wet: .7, ev: .5 }),
  place('stpauls', 'sunset', [1880, 34, -560], [2050, 42, -645], 24, { ev: .3 }),
  place('tower', 'blue', [3860, 24, 400], [3645, 26, 270], 26, { ev: .5 }),
];
