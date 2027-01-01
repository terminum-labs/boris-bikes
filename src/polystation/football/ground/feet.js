// What the players' boots do to the turf: puffs at the sprint, dust where they plant and turn, spray and a rooster tail behind a slide. And the thin streaks a hot team leaves.
import { DUST, CRUMB, STREAK } from './effects.js';
import { RUBBER, TUFT_GREEN, EARTH, PALE, VIOLET, clamp } from './paint.js';

const SPRINT = 5.9, STRIDE = 1.15;        // m/s from which a stride throws dust; m between two of them
const RUNS = 3.2;                         // m/s: below this a turn leaves nothing
const TURN = .5, STOP = 17;               // rad off the way he was going, or m/s² of braking, that count as a plant
const LAG = .1, REST = .3;                // s: how far back "the way he was going" lies; least time between two plants
const SPRAY = .018, SKID = .55;           // s between two throws of a slide; m between two marks
const HOT = .45;                          // heat from which a team leaves streaks
const LAND = .42;                         // s into a dive when the keeper hits the ground

export function makeFeet(bits, marks, strikes) {
  const { put, any } = bits, men = Array.from({ length: 10 }, () => ({ x: 0, z: 0, vx: 0, vz: 0, ran: 0, slid: 0, rest: 0, wait: 0, side: 1, seq: -1 }));
  const tone = i => i % 4 ? RUBBER : i & 4 ? TUFT_GREEN : EARTH;
  function slide(m, p, v, dt) {
    const k = clamp(v / 8), dx = p.vx / v, dz = p.vz / v; m.wait -= dt; m.slid += v * dt;
    for (let n = 0; m.wait <= 0 && n < 3; n++) { m.wait += SPRAY; // forwards and to both sides at the boot, and up and back behind him
      for (let i = 0; i < 3; i++) { const s = any(-1, 1), f = any(.35, .95); put(CRUMB, p.x + dx * .75, .04, p.z + dz * .75, p.vx * f - dz * s * 3 * k, any(.6, 2.6) * k, p.vz * f + dx * s * 3 * k, tone(i + (n << 1)), any(.015, .032), 1, any(.4, .8)); }
      for (let i = 0; i < 2; i++) { const s = any(-.9, .9); put(CRUMB, p.x - dx * .3, .05, p.z - dz * .3, p.vx * .25 - dz * s, any(2, 4.4) * k, p.vz * .25 + dx * s, tone(i), any(.014, .03), 1, any(.5, .95)); }
      put(DUST, p.x + any(-.2, .2), .08, p.z + any(-.2, .2), p.vx * .22 + any(-.5, .5), any(.4, 1.3) * k, p.vz * .22 + any(-.5, .5), EARTH, any(.3, .55), .3 * k, any(.5, .95)); }
    if (m.slid > SKID) { m.slid = 0; marks.skid(p.x, p.z, Math.atan2(p.vz, p.vx), .8 * k); }
  }
  return {
    /** Forget where everybody was: the picture has jumped. */
    clear() { for (const m of men) m.seq = -2; },
    update(dt, state) {
      if (dt <= 0) return;
      for (let i = 0; i < men.length; i++) {
        const p = state.players[i], m = men[i]; if (!p) continue; const v = Math.hypot(p.vx, p.vz), act = p.act?.name, fresh = m.seq === -2 || Math.hypot(p.x - m.x, p.z - m.z) > 1.5; m.x = p.x; m.z = p.z; m.rest -= dt;
        if (fresh) { m.vx = p.vx; m.vz = p.vz; m.seq = 0; m.ran = 0; continue; }
        if (act === 'slide' && v > 1.6) slide(m, p, v, dt); else m.wait = 0;
        if (act === 'dive' && p.act.t > LAND && m.seq !== p.act.seq) { m.seq = p.act.seq; strikes.burst(p.x, p.z, p.vx / (v || 1), p.vz / (v || 1), .6, 14, 7); }
        if (act !== 'slide' && act !== 'dive') {
          const was = Math.hypot(m.vx, m.vz), turn = v > .5 && was > .5 ? Math.acos(clamp((p.vx * m.vx + p.vz * m.vz) / (v * was), -1, 1)) : 0, brake = (was - v) / LAG;
          if (m.rest <= 0 && was > RUNS && (turn > TURN || brake > STOP)) { m.rest = REST; const k = clamp(.35 + was / 12), dx = m.vx / was, dz = m.vz / was; strikes.burst(p.x + dx * .2, p.z + dz * .2, dx, dz, .4 + .3 * k, Math.round(6 + 9 * k), Math.round(2 + 3 * k)); marks.skid(p.x + dx * .2, p.z + dz * .2, Math.atan2(dz, dx), .4 * k, .45); }
          m.ran += v * dt;
          if (v > SPRINT && m.ran > STRIDE) { m.ran = 0; m.side = -m.side; const dx = p.vx / v, dz = p.vz / v, x = p.x - dx * .2 - dz * .13 * m.side, z = p.z - dz * .2 + dx * .13 * m.side;
            for (let j = 0; j < 2; j++) put(DUST, x, .05, z, -dx * any(0, .7) + any(-.3, .3), any(.25, .7), -dz * any(0, .7) + any(-.3, .3), EARTH, any(.18, .32), .26, any(.35, .65)); for (let j = 0; j < 4; j++) put(CRUMB, x, .03, z, -dx * any(.2, 2) + any(-.5, .5), any(.7, 2), -dz * any(.2, 2) + any(-.5, .5), tone(j), any(.012, .024), 1, any(.3, .6));
            const heat = state.mood?.heat[p.team] ?? 0; if (heat > HOT) for (let j = 0, n = heat > .75 ? 3 : 2; j < n; j++) { const s = any(-.24, .24); put(STREAK, p.x - dx * .45 - dz * s, any(.35, 1.45), p.z - dz * .45 + dx * s, p.vx * .3, 0, p.vz * .3, j ? PALE : VIOLET, any(.5, .95), .22 + .3 * (heat - HOT), any(.24, .36)); } }
        }
        const k = 1 - Math.exp(-dt / LAG); m.vx += (p.vx - m.vx) * k; m.vz += (p.vz - m.vz) * k;
      }
    },
  };
}
