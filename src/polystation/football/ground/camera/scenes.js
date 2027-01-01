// The pictures round the match: choosing a side, a goal, full time. Each writes pos, aim, fov and roll into `out`, starting from `was`, where the camera stood.
import * as THREE from 'three';
import { PITCH } from '../size.js';
import { Glide, ease, whip } from './springs.js';
import { wideness } from './play.js';
import { inside, clear, blocked } from './bodies.js';

const L = PITCH.L / 2, W = PITCH.W / 2, { clamp, lerp, degToRad } = THREE.MathUtils;
const INTRO = 3.8;                               // s from the gate to the first look at the pitch
const ROAM = { turn: .62, back: [20, 13.5], high: [9.5, 3.4], rate: [.23, .31, .19] }; // round the pitch while a side is chosen: rad, metres, rad a second
// How a goal is taken, calm to wild: s on the net first; whip speed and bounce; metres from the scorer; rad and s of the swing round him; roll in degrees
const CALM = { wait: .3, speed: 6.5, bounce: .85, far: [8.6, 6.8], swing: .2, over: 3.2, roll: .6 }, WILD = { wait: .2, speed: 11.5, bounce: .48, far: [7.2, 4.3], swing: .5, over: 2.3, roll: 4.5 };
const JOY = { own: 0, tap: .3, plain: .6, finesse: .7, level: .75, post: .75, thunder: .85, volley: .85, screamer: .9, late: 1, golden: 1, hattrick: 1 }, THEIR_JOY = .6;
const SIDE = 1.1, NEAREST = 3.9;                 // rad: the way his team-mates leave open for the camera, see sim/feelings.js. Metres from the scorer, even against the fence
const ROOM = 2.2;                                // metres kept from everybody else
const ROUND = { near: 1.6, most: 1.2 };          // metres from the line to the scorer at which a man is in the way, and rad the camera goes round him
const NET = { aim: .4, fov: .84 };               // the push at the goal mouth before the whip
const EAVES = 3.9;                               // metres: under the edge of the roof on the way in
const MASTS = 12.5;                              // metres from the middle: further out a floodlight mast stands in the picture
const OVER = { in: 1.05, speed: 6, bounce: .55, far: [11.5, 7.5], high: [4.6, 2.1], turn: .85, rate: .42 }; // s; metres; rad either side and rad a second

export function createScenes(calm) {
  const hx = new Glide(4.5), hz = new Glide(4.5), asideX = new Glide(5), asideZ = new Glide(5), lift = new Glide(4), round = new Glide(5), lookX = new Glide(9), lookZ = new Glide(9), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), how = {}; let joy = .6, dir = 1;
  const tall = aspect => 1 - wideness(aspect), mix = k => { for (const n in CALM) if (typeof CALM[n] === 'number') how[n] = lerp(CALM[n], WILD[n], k); };
  /** Which way round the scorer the camera must go to see him past others: rad, plus is from +x towards +z. */
  function past(s, who, c, x, z) {
    const dx = x - c.x, dz = z - c.z, len = Math.hypot(dx, dz) || 1; let turn = 0; if (len > 12) return 0;
    for (const p of s.players) if (p !== who) { const u = ((p.x - c.x) * dx + (p.z - c.z) * dz) / len, off = ((p.x - c.x) * dz - (p.z - c.z) * dx) / len; if (u > 0 && u < len - .6) turn += (off > 0 ? 1 : -1) * Math.max(0, 1 - Math.abs(off) / ROUND.near) * ROUND.most * 1.6; }
    return clamp(turn, -ROUND.most, ROUND.most);
  }
  return {
    get joy() { return joy; },
    /** The goal about to be shown. */
    moment(m) { joy = (JOY[m.how] ?? .6) * (m.mine ? 1 : THEIR_JOY); dir = -dir; },

    /** From the road side, low by the gate, up and in, then round the pitch for as long as it takes. Always outside the cage. */
    intro(out, t, dt, s, was, end, aspect) {
      const k = ease(t / INTRO), j = 1 - k, q = tall(aspect), w = Math.sin(t * ROAM.rate[0] - .9) * ROAM.turn, u = .5 + .5 * Math.sin(t * ROAM.rate[1] + 1.2), far = lerp(...ROAM.back, u) + q * 2;
      a.set(-19.5, 2.1, 17.5 + q * 3); b.set(-13, 5.2 + q * 2, 21); c.set(Math.sin(w) * far, lerp(...ROAM.high, u) + q * 2, Math.max(W + 3.5, Math.cos(w) * far));
      out.pos.set(0, 0, 0).addScaledVector(a, j * j).addScaledVector(b, 2 * j * k).addScaledVector(c, k * k);
      a.set(-7, 1.7, 2); b.set(Math.sin(t * ROAM.rate[2]) * 3.5, .9, 0); out.aim.lerpVectors(a, b, k); out.fov = lerp(lerp(44, 62, q), lerp(40, 66, q), k); out.roll = degToRad(1.4) * Math.sin(t * ROAM.rate[1]) * k * !calm;
    },

    /** A breath on the bulging net, a whip to the scorer, and low round him. */
    goal(out, t, dt, s, was, end, aspect) {
      const g = s.scorers?.[s.scorers.length - 1], p = s.players?.[g?.id] || s.ball; if (t === 0) { mix(calm ? 0 : joy); hx.set(p.x); hz.set(p.z); lookX.set(p.x); lookZ.set(p.z); round.set(0); }
      const x = hx.step(dt, p.x), z = hz.step(dt, p.z), on = t - how.wait, k = calm ? ease(on / 1.1) : whip(on, how.speed, how.bounce), walk = ease((t - how.wait * .5) / lerp(1.15, .85, joy)), d = lerp(lerp(CALM.far[0], WILD.far[0], joy), lerp(CALM.far[1], WILD.far[1], joy), ease(t / how.over));
      const w = SIDE - dir * how.swing * Math.cos(Math.PI * ease(t / how.over)) + round.step(dt, t === 0 ? 0 : past(s, p, out.pos, x, z) * end); a.set(x - end * Math.cos(w) * d, lerp(2.1, 1.05, ease(t / how.over)), z + Math.sin(w) * d); inside(a);
      const dz = a.z - z, away = Math.sqrt(Math.max(0, NEAREST * NEAREST - dz * dz)); if (Math.abs(a.x - x) < away) a.x = x - end * away; inside(a);
      b.copy(a); clear(s, b, ROOM); if (t === 0) { asideX.set(b.x - a.x); asideZ.set(b.z - a.z); lift.set(0); } a.x += asideX.step(dt, b.x - a.x); a.z += asideZ.step(dt, b.z - a.z); a.y += lift.step(dt, blocked(s, a, x, z) * .8); inside(a); // beaten men walk through the picture
      out.pos.lerpVectors(was.pos, a, walk); if (out.pos.z > W - .7) out.pos.y = Math.min(out.pos.y, Math.max(EAVES, lerp(EAVES, was.pos.y, clamp((out.pos.z - W) / 6, 0, 1))));
      const n = ease(t / how.wait) * NET.aim; b.set(end * L, 1, clamp(s.ball.z, -2, 2)); c.lerpVectors(was.aim, b, n); a.set(lookX.step(dt, p.x), 1.15, lookZ.step(dt, p.z)); out.aim.lerpVectors(c, a, k);
      out.fov = lerp(was.fov * lerp(1, NET.fov, n / NET.aim), aspect < 1 ? 56 : 41, k); out.roll = calm ? 0 : lerp(was.roll, dir * degToRad(how.roll) * Math.cos(t * 1.9), clamp(k, 0, 1));
    },

    /** Down to the winners and round them, higher and lower. */
    over(out, t, dt, s, was, end, aspect) {
      const win = !s.score || s.score[0] === s.score[1] ? -1 : s.score[0] > s.score[1] ? 0 : 1; let mx = 0, mz = 0, n = 0;
      for (const p of s.players || []) if (!p.keeper && (win < 0 || p.team === win)) { mx += p.x; mz += p.z; n++; } if (n) { mx /= n; mz /= n; } if (t === 0) { hx.set(mx); hz.set(mz); }
      const x = hx.step(dt, mx * .85), z = hz.step(dt, mz * .85), k = ease(t / OVER.in), look = calm ? k : whip(t, OVER.speed, OVER.bounce), u = .5 - .5 * Math.cos(t * OVER.rate * .8), far = lerp(...OVER.far, u) + (aspect < 1 ? 2 : 0), w = -Math.cos(t * OVER.rate) * OVER.turn;
      a.set(clamp(x + Math.sin(w) * far, -MASTS, MASTS), lerp(...OVER.high, u), Math.max(W + 2.6, z + Math.cos(w) * far)); b.set(x, 1, z); out.pos.lerpVectors(was.pos, a, k); out.aim.lerpVectors(was.aim, b, look);
      out.fov = lerp(was.fov, aspect < 1 ? 60 : 38, look); out.roll = lerp(was.roll, calm ? 0 : degToRad(2) * Math.sin(t * .7), k);
    },
  };
}
