// The people watching at the cage: the game's own Londoners, with a drawing list of their own. They follow the ball, bounce when it gets hot, throw their arms up, hold their heads at a miss.
import { Crowd, loadBody } from '../../../people/crowd.js';
import { solve, HOLD } from '../../../people/pose.js';
import { palette, looks, CAST } from '../../../people/cast.js';
import { things } from '../../../people/things.js';
import { hash, clamp, damp, angleTo } from '../../../data.js';
import { PITCH, STEP } from './size.js';
import { floodlit } from './flood.js';

const L = PITCH.L / 2, W = PITCH.W / 2;
// who, x, z, what the hands do while watching, 1 = sits on a bench
const SPOTS = [
  ['hoodie_man', -1.9, -W - .62, 'pocket'], ['student_f', -1.15, -W - .7, 'phone'], ['bomber_man', .9, -W - .6, 'folded'], ['hoodie_man', -8.7, -W - .62, 'folded'],
  ['student_m', 9.3, -W - .62, 'pocket'], ['student_f', 10.05, -W - .75, 'coffee'], ['bomber_man', -4.9, -W - 1.02, 'lap', 1], ['student_m', 5.2, -W - 1.02, 'lap', 1], ['student_f', 6.05, -W - 1.02, 'lap', 1],
  ['hoodie_man', L + .7, -5.6, 'pocket'], ['student_m', -L - .72, -4.9, 'folded'], ['bomber_man', -L - .72, 6.2, 'pocket'],
  ['student_m', .1, -W - .66, 'pocket'], ['hoodie_man', 1.75, -W - .72, 'phone'], ['student_f', 2.55, -W - .6, 'folded'], ['bomber_man', 8.45, -W - .66, 'pocket'], ['hoodie_man', 11.3, -W - .62, 'folded'], ['student_f', 12.2, -W - .7, 'pocket'],
  ['student_m', -7.8, -W - .7, 'phone'], ['student_f', -10.4, -W - .64, 'pocket'], ['bomber_man', -11.3, -W - .7, 'folded'], ['student_m', -12.6, -W - .62, 'pocket'],
  ['student_f', L + .72, -4.7, 'folded'], ['bomber_man', L + .7, -3.6, 'pocket'], ['student_m', L + .72, 4.2, 'pocket'], ['hoodie_man', L + .7, 5.1, 'folded'], ['student_f', -L - .7, -3.9, 'pocket'], ['hoodie_man', -L - .72, -6.1, 'pocket'], ['student_f', -L - .7, 3.7, 'phone'], ['student_m', -L - .72, 7.1, 'folded'],
];
const SEAT = .47, NEAR = 9, MID = 30;     // metres: the fine body, the middle one
const CLAP = .45, WILD = .8;              // how excited before they clap, and before the arms go up
const SPREAD = 24, LATE = .16;            // m/s at which a cheer runs along the fence; s that some are slower than others
const HEAT = .4, DANGER = .34;            // what a hot team and a ball near a goal add to it
const GASP = 1.5, BACK = .2;              // s with the hands on the head; m they step back
const JUMP = .3, BOB = .055;              // m: hop at a goal, and the bounce of a crowd that is only warm
const BEAT = 6.2;                         // rad/s of the hopping
const mix = (a, b, t) => a + (b - a) * t;
// arm places in the terms of pose.js: hand from the shoulder, palm, elbow, fingers. One entry of ours is rewritten for each person just before the pose is worked out
const UP = { p: [.12, .5, .1], n: [-.3, .1, -1], e: [1, .1, .2], f: [-.05, 1, .05] }, OPEN = { p: [-.1, -.13, .33], n: [-1, .1, 0], e: [.8, -1, -.2], f: [-.2, .6, .8] }, SHUT = { p: [-.205, -.12, .34], n: [-1, .1, 0], e: [.8, -1, -.2], f: [-.1, .6, .8] }, HEAD = { p: [-.06, .27, .05], n: [-1, -.2, -.1], e: [1, .25, .3], f: [-.6, .7, -.3] };
const arms = HOLD.football = { p: [0, 0, 0], n: [0, 0, 0], e: [0, 0, 0], f: [0, 0, 0] };
const setArms = (a, b, t, c, up) => { for (const k in arms) for (let i = 0; i < 3; i++) arms[k][i] = mix(mix(a[k][i], b[k][i], t), c[k][i], up); };

export async function makePeople() {
  const ids = [...new Set(SPOTS.map(s => s[0]))], crowd = new Crowd((await Promise.all(ids.map(loadBody))).filter(Boolean), things().filter(t => /^(phone|coffee)$/.test(t.id)), SPOTS.length); floodlit(crowd.material); const by = new Map(crowd.bodies.map(b => [b.id, b]));
  const list = SPOTS.filter(s => by.has(s[0])).map(([id, x, z, hold, sit], row) => {
    const seed = hash(row, 5), s = { ph: 0, v: 0, go: 0, t: seed * 50, seed: seed * 9 + row, scale: 1, gait: 1, stoop: CAST[id].stoop || 0, sway: 1, look: 0, nod: 0, lean: 0, sit: sit ? SEAT : 0, L: hold === 'phone' || hold === 'coffee' ? 'pocket' : hold, R: hold };
    crowd.colours(row, palette(id, Math.floor(seed * looks(id)), row + 3)); const end = Math.abs(z) <= W;
    const up = !end && !sit && STEP.runs.some(([a, b]) => x > a && x < b) ? STEP.h : 0; return { b: by.get(id), row, x, z, up, hold, s, sit, seed, joy: 0, burst: 0, next: 0, due: -1, gasp: 0, sorry: 0, face: !end ? Math.PI : x > 0 ? -Math.PI / 2 : Math.PI / 2, yaw: !end ? Math.PI : x > 0 ? -Math.PI / 2 : Math.PI / 2, outX: end ? Math.sign(x) : 0, outZ: end ? 0 : Math.sign(z), size: .97 + hash(row, 9) * .07 };
  });
  let want = 0, frame = 0;
  return {
    mesh: crowd, spots: list,
    level(v) { want = clamp(v, 0, 1); },
    /** Joy that runs along the fence from (x, z). v 0..1: from CLAP they clap, from WILD they jump. */
    cheer(v, x = 0, z = 0) { for (const p of list) { p.next = v; p.due = Math.hypot(p.x - x, p.z - z) / SPREAD + p.seed * LATE; } },
    /** Oh! Hands to the head, a step back. share: how many of them. */
    gasp(share, x = 0, z = 0) { for (const p of list) if (p.seed < share) p.sorry = Math.hypot(p.x - x, p.z - z) / SPREAD + p.seed * LATE + 1e-3; },
    calm() { for (const p of list) { p.burst = p.gasp = p.sorry = 0; p.due = -1; } },
    update(dt, eye, ball, mood) {
      frame++; crowd.begin(); const hot = mood ? Math.max(mood.heat[0], mood.heat[1]) * HEAT + mood.danger * DANGER + mood.tension * .22 : 0;
      for (const p of list) {
        const { s, b } = p; if (p.due >= 0 && (p.due -= dt) < 0) p.burst = Math.max(p.burst, p.next); if (p.sorry > 0 && (p.sorry -= dt) <= 0) { p.gasp = GASP; p.sorry = 0; } p.burst *= Math.exp(-dt * .26); p.gasp = Math.max(0, p.gasp - dt);
        const own = clamp(Math.max(want * .34 + hot * want, p.burst) * (.75 + p.seed * .5), 0, 1); p.joy = damp(p.joy, own, own > p.joy ? 7 + p.seed * 5 : 1.2, dt); s.t += dt;
        const to = ball && want ? angleTo(p.face, Math.atan2(ball.x - p.x, -(ball.z - p.z))) : Math.sin(s.t * .21 + p.seed * 20) * .5; // the compass way: forward is [sin yaw, -cos yaw]
        const oh = p.sit ? 0 : clamp(p.gasp * 6, 0, 1) * clamp((GASP - p.gasp) * 9, 0, 1), wild = clamp((p.joy - CLAP) / (WILD - CLAP), 0, 1) * (1 - oh), up = wild * wild * (3 - 2 * wild), swing = Math.abs(Math.sin(s.t * BEAT * (.9 + p.seed * .25) + p.seed * 6));
        p.yaw = damp(p.yaw, p.face + clamp(to, -.7, .7) * (p.sit ? 0 : .55), 2.5, dt); s.look = damp(s.look, -clamp(p.face + to - p.yaw, -1.1, 1.1), 5, dt); s.nod = damp(s.nod, oh ? -.22 : ball && want ? .1 : .02, 6, dt); s.lean = damp(s.lean, oh ? -.16 : p.joy > .2 && p.joy < CLAP ? .13 : 0, oh ? 9 : 2, dt);
        const hop = p.sit ? 0 : up * swing * JUMP * (.7 + p.seed * .5) + clamp((p.joy - .24) * 4, 0, 1) * (1 - up) * (1 - oh) * swing * BOB, clap = !oh && p.joy > CLAP * .85 && p.hold !== 'coffee' && p.hold !== 'phone';
        if (oh) { s.L = s.R = 'football'; setArms(OPEN, OPEN, 0, HEAD, oh); }
        else if (clap || up > .3) { s.L = s.R = 'football'; setArms(OPEN, SHUT, .5 + .5 * Math.sin(s.t * (15 + p.seed * 4)), UP, up * (.78 + .22 * Math.sin(s.t * BEAT + p.seed * 6))); } else { s.R = p.hold; s.L = p.hold === 'phone' || p.hold === 'coffee' ? 'pocket' : p.hold; }
        const d = eye ? Math.hypot(eye.x - p.x, eye.y - 1, eye.z - p.z) : 20, lod = d < NEAR ? 0 : d < MID ? 1 : 2, lively = p.joy > CLAP || oh; if (!p.done || d < NEAR || (frame + p.row) % (lively ? 2 : 4) === 0) { solve(b, s, crowd.bonesOf(p.row)); p.done = true; }
        crowd.place(p.row, p.x + p.outX * oh * BACK, p.up + hop, p.z + p.outZ * oh * BACK, p.yaw, p.size, 1, b.layer); crowd.add(crowd.main, b.lods[lod], p.row); crowd.add(crowd.dark, b.lods[2], p.row); if (s.R === p.hold && crowd.items[p.hold]) crowd.add(crowd.main, crowd.items[p.hold], p.row); if (d < 45) crowd.stand(p.row, b, .8, p.sit ? SEAT : 0);
      }
      crowd.end();
    },
  };
}
