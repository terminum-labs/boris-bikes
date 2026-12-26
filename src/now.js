// London's sky as it is at this moment: where the sun really stands, how light it is, the hour on Big Ben, and the weather. The sun is worked out here, so it needs no server; the weather comes from the shared London's server (world/live.mjs), and without one it stays dry. See docs/LIVE.md.
import * as THREE from 'three';
import { clamp, lerp } from './data.js';
import { TIMES } from './sky.js'; import { called } from './sound/ben.js';

const LAT = 51.508, LON = -.128, RAD = Math.PI / 180, MIN = 60e3, DAY = 86400e3;
const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), hm = t => CLOCK.format(t), QUARTER = 900e3; let mark, ahead;
/** The hour in London, wherever the player is: 15.5 is half past three. Clock faces and bells ask in every frame, so the time zone is looked up only when a new quarter of an hour begins. */
export const hours = t => { const q = Math.floor(t / QUARTER) * QUARTER; if (q !== mark) { const [h, m] = CLOCK.format(q).split(':'); mark = q; ahead = h * 3600e3 + m * MIN - q; } return (Math.floor(t / 1e3) * 1e3 + ahead) / 3600e3; };

/** Where the sun stands over Trafalgar Square, in degrees: az clockwise from north, el above the horizon. Good to a few hundredths of a degree (the Astronomical Almanac's short formula). */
export function sun(t) {
  const n = t / DAY - 10957.5, L = 280.46 + .9856474 * n, g = (357.528 + .9856003 * n) * RAD, l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = (23.439 - 4e-7 * n) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), H = ((18.697374558 + 24.06570982441908 * n) * 15 + LON) * RAD - ra, f = LAT * RAD;
  const el = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(H)); return { az: (az / RAD + 360) % 360, el: el / RAD };
}
/** The next sunrise or sunset: { up, at }. The rim of the sun counts, and the air lifts it a little, hence -0.833. */
export function turn(t) { const up = sun(t).el < -.833; let a = t, b = t; while (sun(b).el < -.833 === up && b < t + DAY) { a = b; b += 10 * MIN; } while (b - a > 5e3) { const m = (a + b) / 2; if (sun(m).el < -.833 === up) a = m; else b = m; } return { up, at: b }; }

// The light by how high the sun stands. Between two rows everything is mixed. key: which of the game's four hours it is most like; pic: the photograph of the clouds. The numbers are explained in sky.js.
const { morning: M, noon: N, golden: G, night: X } = TIMES, LIGHT = [
  { ...X, el: -9, si: 0, key: 'night', pic: 'night' },
  { ...X, el: -5, si: 0, key: 'night', pic: 'golden', zen: 0x101d40, hor: 0x46425c, glow: 0x7a4a48, amb: 1.15, exp: 1.66, fog: .0006, night: .93, pg: [.1, .125, .25], eg: .6, look: { con: 1.66, sat: 1.14, cool: 1.1, warm: .4, bloom: .09, key: .24 } },
  { ...G, el: -1.2, si: 0, key: 'golden', pic: 'golden', sun: 0xff7a48, zen: 0x24385f, hor: 0x94706c, glow: 0xd87a50, amb: 1.1, exp: 1.6, fog: .0006, night: .72, pg: [.3, .33, .52], eg: .8, look: { con: 1.68, sat: 1.14, cool: 1.4, warm: .8, bloom: .07, key: .32 } },
  { ...G, el: 2.5, si: 5, key: 'golden', pic: 'golden', sun: 0xff9350, zen: 0x46618f, hor: 0xeeb084, glow: 0xff9f5c, exp: 1.58, fog: .00065, night: .3, pg: [.86, .78, .86], eg: .92 },
  { ...G, el: 7, si: 8.6, key: 'golden', pic: 'golden', night: .1 },
  { ...M, el: 14, si: 9.4, key: 'morning', pic: 'morning', sun: 0xffe4c4, glow: 0xffdcb2, fog: .00045 },
  { ...M, el: 24, key: 'morning', pic: 'morning' },
  { ...N, el: 44, key: 'noon', pic: 'noon' },
], C = h => new THREE.Color(h), vec = p => Array.isArray(p) ? p : [p, p, p];
/** The game's light for a moment in London, in the form of TIMES. */
export function light(t) {
  const s = sun(t), i = LIGHT.findIndex(q => q.el > s.el), j = i < 0 ? LIGHT.length - 1 : Math.max(i, 1), a = LIGHT[j - 1], b = LIGHT[j], k = clamp((s.el - a.el) / (b.el - a.el), 0, 1), n = k < .5 ? a : b, o = { name: 'As in London now', key: n.key, pic: n.pic, look: {} };
  for (const f of ['amb', 'exp', 'cloud', 'night', 'fog', 'eg', 'si']) o[f] = lerp(a[f], b[f], k); for (const f of ['sun', 'zen', 'hor', 'glow']) o[f] = C(a[f]).lerp(C(b[f]), k).getHex(); for (const f in a.look) o.look[f] = lerp(a.look[f], b.look[f], k);
  o.pg = a.pic === b.pic ? vec(a.pg).map((v, q) => lerp(v, vec(b.pg)[q], k)) : vec(n.pg); // each photograph has a brightness of its own
  if (s.el < -5) { o.az = X.az; o.el = X.el; o.sun = X.sun; o.disc = clamp((-5 - s.el) / 4, 0, 1); o.si = X.si * o.disc; } else { o.az = s.az; o.el = Math.max(s.el, .6); o.disc = clamp((s.el + .83) / 1.4, 0, 1); }
  o.turn = n.pic === 'night' ? X.az : s.az; return o; // the sun is gone before the moon comes: one light, never two. The moon is the game's own, always in the same place
}

/** Keeps the sky in step with London. */
export class Now {
  constructor(real, dome, chosen, shared) { Object.assign(this, { real, dome, chosen, shared, off: 0, was: '', at: 0, seen: null, turnNo: 0 }); }
  get saved() { return this.chosen(); }
  get sky() { return this.dome(); }
  /** The moment. Riding together, it is the server's clock, so that Big Ben strikes for all at once; alone, the player's own, unless that is far out. A test may set .fixed. */
  get time() { if (this.fixed !== undefined) return this.fixed; const own = Date.now() + this.off, T = this.shared?.(); return T === undefined ? own : own + (Math.round(T * 1e3 - own) | 0); /* the server sends the last 32 bits of its clock; | 0 finds the nearest moment that fits them */ }
  get weather() { return this.real.there ? this.real.data?.weather ?? null : null; }
  /** Sets the sky as chosen: each of time and weather is London's, unless this visit asked for another. */
  apply(force) {
    const S = this.saved, W = S.rain === 'now' ? this.weather : { rain: S.rain, wet: S.rain, cloud: S.rain }, T = S.time === 'now' ? light(this.time) : TIMES[S.time] || TIMES.morning, [c, r, wet] = [W?.cloud, W?.rain, W?.wet].map(v => clamp(+v || 0, 0, 1)), wind = S.rain === 'now' && W?.wind >= 0 ? clamp(W.wind / 4.5, .5, 2.4) : 1;
    const see = W?.see > 0 && W.see < 6000 ? Math.max(W.see, 120) : 0, grey = S.rain === 'now' ? r ? Math.max(.9, r) : c >= 1 || see && see < 1000 /* fog, also from a report that says nothing of clouds */ ? .85 : c > .6 ? .4 : c > .3 ? .12 : 0 : r, k = [S.time, T.el.toFixed(3), T.az.toFixed(1), T.night.toFixed(3), grey, r, wet, see, wind].join(), n = ++this.turnNo; /* also when nothing changed: whatever still waits for its photograph is out of date */ if (k === this.was && !force) return;
    const go = () => { this.was = k; this.at = performance.now(); this.sky.set(S.time === 'now' ? T : S.time, wet, { grey, rain: r, see, wind, soft: !force }); }, id = grey > .5 ? 'rain' : T.pic || S.time, late = () => n === this.turnNo && go();
    if (!this.was || !this.sky.hung || this.sky.id === id || force) return go(); this.sky.ready(id).then(late, late); // the next photograph is there before the old one goes
  }
  /** Every so often while riding. The sun moves a quarter of a degree in a minute, which nobody sees. */
  tick() {
    if (this.sky.way) return; // one step at a time: it takes five seconds, and from halfway the next would jump
    const D = this.real.data, t = Date.now(), old = t - (this.looked ?? t - performance.now()); this.looked = t; // old: how long the answer may have lain here unseen, behind the menu or in a hidden tab. That is no fault of the player's clock
    if (D !== this.seen) { this.seen = D; if (D) { const e = D.time - t; this.off = e > 5 * MIN || e < -5 * MIN - old ? e : 0; } this.apply(); }
    if (this.saved.time === 'now' && performance.now() - this.at > (Math.abs(sun(this.time).el) < 10 ? 60e3 : 150e3)) { this.at = performance.now(); this.apply(); }
  }
  /** For clocks: undefined leaves them as they are. */
  get hours() { return this.saved.time === 'now' ? hours(this.time) : undefined; }
  hourAt(t) { return Math.floor(hours(t) + 1e-6); }
  /** The hour that has just struck, once, or null. Whoever cannot hear it can read it. */
  struck() { if (this.hours === undefined) { this.rung = null; return null; } const h = Math.floor(this.time / 3600e3), was = this.rung; if (was === h) return null; if (was == null || h !== was + 1 || this.time % 3600e3 > 20e3) { this.rung = h; return null; } return () => { this.rung = h; return called(this.hourAt(h * 3600e3)); }; }
  /** [the hour, the sun, the weather, who measured it], each in a few words. */
  get words() { const t = this.time, n = turn(t), W = this.weather; return { hour: hm(t), sun: `The sun ${n.up ? 'rises' : 'sets'} at ${hm(n.at)}`, weather: W ? `${W.words}, ${W.temp}°` : '', by: W ? `Measured at ${W.by} at ${hm(W.at)}` : '' }; }
  /** The first thing a rider is told. */
  get news() { const S = this.saved, w = this.words, now = S.time === 'now', wet = S.rain === 'now' && w.weather; return now || wet ? [`${now ? w.hour + ' in London' : 'London now'}${wet ? ': ' + w.weather.toLowerCase() : ''}`, now ? w.sun + '.' : ''] : null; }
}
