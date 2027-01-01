// What the match sounds like, played through the game's own mixing desk (src/sound/mixer.js), so its volume and limiter apply.
//
// createSound takes a function that returns the mixer: until there is one, nothing plays. The sounds are made and fetched
// from the moment createSound (or warm) is called; snd.ready resolves when they are all decoded.
// Events are the knocks and kicks themselves. Moments (juice.js) add the weight: the sub, the pass-by, the crowd, and everything else stepping aside.
import { stock } from './sound/pack.js';
import { deskOf, slowDesk, straighten, duck, dip } from './sound/desk.js';
import { createVoices } from './sound/voices.js';
import { createCrowd } from './sound/crowd.js';
import { createAir } from './sound/air.js';

const QUIET = .35;              // s after quiet() before anything may start again, so a fade to black stays silent
const FULL_SPEED = 20;          // m/s, a ball this fast hits as loud as it gets
const SOFTEST = .9;             // m/s, slower than this makes no sound
const GAP = { board: .05, mesh: .09, post: .12, bounce: .05, touch: .045, slow: .35 };   // s between two of the same kind
const HARD = .55;               // power from which a shot gets the front of the stage
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];                        // semitones: the notes that a run of passes climbs
const AGAIN = { rate: .84, low: .55, gain: 1.15, send: .34 };                 // in a replay everything is heavier
const THEIRS = .72;             // how loud the other side's moments are
const HUGE = /golden|hattrick|late/;

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, note = semis => 2 ** (semis / 12);
/** Starts making the sounds, before there is a match. */
export const warm = stock;

export function createSound(mixerNow) {
  const voices = createVoices(), heard = {};
  let pots = null, desk = null, m = null, side = 0, silentTill = 0, again = false, pace = 1, slowBy = 0, passes = 0, goalAt = -99, wiped = 0;
  const ready = stock().then(p => { pots = p; });
  const open = () => { if (m) return true; const x = mixerNow(); if (!x?.c) return false; m = x; desk = deskOf(x); return true; };
  const able = () => !!pots && open() && m.now >= silentTill;

  const NONE = {};
  function play(bus, name, gain, o = NONE) { return voices.play(m, pots, bus, name, gain, again ? { ...o, rate: (o.rate ?? 1) * AGAIN.rate, low: (o.low || 15000) * AGAIN.low, send: AGAIN.send } : o); }
  const front = (name, gain, o) => play(desk.front, name, gain * (again ? AGAIN.gain : 1), o), world = (name, gain, o) => play(desk.world.in, name, gain, o), people = (name, gain, o = NONE) => play(desk.people.in, o.count || pots[name] ? name : name + '0', gain, { ...o, who: 'people' });
  const crowd = createCrowd({ say: people, front: (n, g, o) => front(n, g, { ...o, plain: true }) }), air = createAir({ say: front }), hush = (v, s) => voices.hush(v, s, m.now);
  /** False if the same kind of sound has only just been made. */
  function due(kind) { const t = m.now; if (t - (heard[kind] ?? -1) < GAP[kind]) return false; heard[kind] = t; return true; }

  const HEAR = {
    kick(e) {
      const p = clamp(e.power ?? .5), x = e.x, soft = e.kind === 'finesse' ? .75 : 1;
      if (e.kind === 'shoot' || e.kind === 'finesse' || e.kind === 'volley') { // the snap of leather, the body, and from a hard one the thump you feel
        const out = p > HARD ? front : world, rate = 1.12 - .2 * p; out('kick', (.24 + .5 * p) * soft, { x, rate, low: 2200 + 13000 * p * p, count: 4 }); out('fbShot', (.24 + .34 * p) * soft, { x, rate, low: 1800 + 9500 * p * p, count: 3 }); out('fbSnap', (.05 + .32 * p) * soft, { x, count: 2, send: .05 }); out('fbThump', .75 * p * p * soft, { x, rate: 1.25 - .3 * p, send: .04 });
      } else if (e.kind === 'throw') world('fbTouch', .16, { x, count: 3 });
      else { world('fbPass', .16 + .24 * p, { x, rate: e.kind === 'loft' ? .86 : 1.08 - .14 * p, low: 1500 + 5000 * p, count: 3 }); world('kick', .08 + .2 * p, { x, rate: 1.18 - .16 * p, low: 1800 + 5200 * p, count: 4 }); if (e.kind === 'loft') world('fbThump', .16, { x, rate: 1.3 }); }
    },
    trap(e) { if (due('touch')) world('fbTouch', .18, { x: e.x, low: 2600, count: 3 }); },
    trick(e) { if (due('touch')) { world('fbTouch', .2, { x: e.x, rate: 1.2, count: 3 }); world('fbWhoosh', .09, { x: e.x, rate: 1.7, count: 2 }); } },
    bounce(e) { const v = clamp((e.speed - SOFTEST) / 9); if (v > 0 && due('bounce')) world('fbBounce', .06 + .26 * v, { x: e.x, rate: .94 + .12 * v, low: 1200 + 5000 * v, count: 2 }); },
    wall(e) {
      const v = clamp((e.speed - SOFTEST) / FULL_SPEED); if (v <= 0) return; const x = e.x, r = Math.sqrt(v);
      if (!due(e.part === 'roof' ? 'mesh' : e.part)) return;
      if (e.part === 'post') { front('fbRing', .16 + .5 * r, { x, rate: .97 + .06 * v, send: .3, plain: true }); front('pipe', .1 + .4 * r, { x, count: 1, send: .3, plain: true, rate: .8 }); front('fbPost', .2 + .4 * r, { x, count: 2 }); front('fbThump', .5 * v, { x, rate: 1.3 }); }
      else if (e.part === 'board') { const o = v > .5 ? front : world; o('wood', .06 + .5 * r, { x, rate: 1.02 - .16 * v, low: 1200 + 9000 * v, count: 3 }); o('fbBoard', .08 + .36 * r, { x, rate: .92 + .14 * v, low: 900 + 8000 * v, count: 3 }); o('fbBoom', .85 * v, { x, rate: 1.15 - .2 * v }); }
      else { const roof = e.part === 'roof' ? .7 : 1, rate = (e.part === 'roof' ? .82 : .94) + .1 * v; world('fence', (.06 + .5 * r) * roof, { x, rate, low: 3000 + 11000 * v, count: 1 }); world('fbMesh', (.05 + .3 * r) * roof, { x, rate, low: 3000 + 9000 * v, count: 3 }); }
    },
    tackle(e) { if (e.won) { front('fbTackle', .42, { x: e.x, count: 2 }); front('fbFall', .3, { x: e.x, count: 2 }); } else world('fbTackle', .28, { x: e.x, count: 2 }); },
    slide(e) { world('slide', .42, { x: e.x, to: e.x + 1.5, count: 3, rate: .78, low: 7500 }); world('fbSlide', .2, { x: e.x, count: 2, rate: .7 }); },
    save(e) { front('fbGlove', .55, { x: e.x, count: 2 }); front('kick', .3, { x: e.x, count: 4, rate: .8, low: 3000 }); },
    near() { if (again) crowd.ooh('near', .5, m.now); },
    goal(e) {
      front('net', .62, { x: e.x, count: 1 }); front('fbNet', .3, { x: e.x, count: 2 }); if (again) { front('fbSub', .5, { x: e.x }); if (e.team === side) people('roar', .4, { at: .1, count: 2, low: 1800 }); }
    },
    whistle(e) {
      if (again) return; const w = (name, at) => world(name, .2, { at, plain: true, send: .3 });
      if (e.kind === 'end') { w('fbWhistleShort', 0); w('fbWhistleShort', .32); w('fbWhistleLong', .64); } else if (e.kind === 'golden') { w('fbWhistleShort', 0); w('fbWhistle', .32); } else if (e.kind === 'goal') w('fbWhistleLong', .45); else w('fbWhistle', 0);
    },
  };

  const FEEL = {
    shot(q, k) { air.fly(m, q.x, q.vx, 14 + 9 * q.size, .1 * k); crowd.excite(.4 + .3 * q.size); crowd.gasp(q.size); },
    thunder(q, k) { front('fbCrack', .6 * k, { x: q.x, send: .3 }); front('fbSub', .85 * k, { x: q.x }); air.fly(m, q.x, q.vx, 30, .3 * k); duck(m, desk.people, .3, .16, .5); duck(m, desk.world, .4, .16, .4); crowd.excite(.8); crowd.gasp(1); },
    post(q, k) { crowd.out(hush); front('fbSub', .5 * q.size * k, { x: q.x, rate: 1.2 }); duck(m, desk.people, .12, .5, .9); duck(m, desk.world, .15, .5, .7); crowd.ooh('near', (.7 + .3 * q.size), m.now, .42); },
    save(q, k) { crowd.out(hush); front('fbThump', .75 * q.size, { x: q.x, rate: 1.1 }); duck(m, desk.world, .4, .15); if (q.mine) { crowd.ooh('ooh', .5 + .5 * q.size, m.now); if (q.size > .7) crowd.applaud(3, m.now); } else crowd.ooh('near', .4 + .45 * q.size, m.now); },
    crunch(q, k) { front('fbFall', .7 * q.size, { x: q.x, count: 2, rate: .9 }); front('fbThump', .7 * q.size, { x: q.x, rate: 1.3 }); front('grunt', .34 * q.size, { x: q.x, at: .025, count: 4, rate: .94, low: 6500 }); duck(m, desk.world, .4, .12); if (q.size > .8) crowd.ooh('ooh', .4 * k, m.now, .14); },
    skinned(q, k) { front('fbWhoosh', .22 * k, { x: q.x, rate: 1.35, count: 2 }); crowd.ooh('ooh', .62 * k, m.now, .05); if (q.mine) front('fbCheeky', .1, { at: .12, rate: 1.12, send: .3 }); },
    nutmeg(q, k) { crowd.ooh('ooh', k, m.now, .04); if (q.mine) { front('fbCheeky', .17, { at: .1, send: .35 }); crowd.applaud(2.4, m.now + .5); } },
    wallpass(q) { if (!q.mine) return; front('fbPluck', .1, { rate: note(4), plain: true, send: .3 }); front('fbPluck', .13, { rate: note(11), at: .09, plain: true, send: .3 }); crowd.excite(.35); },
    streak(q) { crowd.excite(.6); if (!q.mine) return; for (let i = 0; i < 3; i++) front('fbPluck', .1 + .02 * i, { rate: note(12 + STEPS[i + 1]), at: .07 * i, plain: true, send: .35 }); crowd.applaud(2.5, m.now); },
    near(q, k) { crowd.out(hush); crowd.ooh('near', .85 * (q.mine ? 1 : .8), m.now, .05); },
    goal(q) {
      const huge = HUGE.test(q.how); goalAt = m.now; crowd.out(hush); front('fbSub', (q.mine ? .95 : .6) * q.size, { x: q.x }); front('fbThump', .8 * q.size, { x: q.x }); duck(m, desk.world, .4, .8, 1);
      if (q.mine) { front('fbCrack', huge ? .4 : .2, { send: .4 }); crowd.roar(huge ? 1.12 : q.size, huge, m.now); dip(m, desk.people, .42, .7, 1.35); if (huge) front('fbSub', .8, { at: 1.35, rate: .85 }); } else crowd.groan(huge ? 1.2 : 1, (q.x < 0 ? -1 : 1) * 11);
    },
    kickoff() { front('fbDrum', .42, { plain: true, send: .3 }); crowd.excite(.6); passes = 0; },
    last() { for (let i = 0; i < 3; i++) front('fbDrum', .26 + .09 * i, { at: .26 * i, plain: true, send: .3, rate: 1 + .06 * i }); crowd.excite(.75); },
    golden() { front('fbSub', .6); front('fbRing', .16, { rate: .5, plain: true, send: .4 }); front('fbDrum', .45, { at: .3, plain: true, send: .3 }); crowd.excite(.9); },
    over(q) { if (m.now - goalAt < 3) return; front('fbDrum', .5, { plain: true, send: .3 }); if (q.winner === side) { crowd.roar(.95, true, m.now + .4); } else crowd.groan(.9, 0); },
  };
  const TICK = { move: ['fbMove', .2], ok: ['fbOk', .3], back: ['fbBack', .24], stat: ['fbStat', .2] };

  return {
    ready,
    /** Once a frame, in real time. */
    update(dt, s) {
      side = s.side; if (!able()) return; crowd.update(dt, m, desk, pots, s); air.update(m, desk, s);
      const run = s.mood?.streak, n = run && run.team === side && s.phase !== 'goal' ? run.n : 0; if (n > passes) front('fbPluck', .055 + .012 * Math.min(n, 8), { rate: note(STEPS[Math.min(n, STEPS.length) - 1]), plain: true, send: .25 }); passes = n;
    },
    on(e) { if (!able()) return; again = !!e.again; HEAR[e.type]?.(e); again = false; },
    moment(q) { if (!able()) return; if (q.slow) slowBy = q.slow; FEEL[q.name]?.(q, (q.mine || q.team < 0 ? 1 : THEIRS)); },
    /** How fast time runs now: 0 in a hold, about .3 in slow motion, 1 normally. */
    pace(p) {
      if (p === pace || (p > 0 && p < 1 && Math.abs(p - pace) < .012) || !pots || !open()) return; const was = pace; pace = p; if (m.now < silentTill) return;
      slowDesk(m, desk, p); if (p > 0) voices.slow(m.now, p);
      const deep = .16 + .4 * clamp(slowBy / .75); if (p > 0 && p < .62 && (was === 0 || was >= .62) && due('slow')) front('fbSlowIn', deep, { plain: true, send: .1 }); else if (p >= .5 && was < .5 && was > 0) front('fbSlowOut', deep * .7, { plain: true, send: .1 });
    },
    /** Same k as ui.wipe: the picture changes hands with a rush of air. */
    wipe(k) { if (k > 0 && !wiped && able() && due('slow')) front('fbWipe', .42, { plain: true, send: .1 }); wiped = k; },
    /** kind: 'move' | 'ok' | 'back' | 'stat'. Plays even while the match is quiet. */
    tick(kind) { const t = TICK[kind]; if (t && pots && open()) voices.play(m, pots, desk.menu, t[0], t[1], { send: 0 }); },
    quiet() { passes = 0; pace = 1; wiped = 0; goalAt = -99; if (!m) return; silentTill = m.now + QUIET; crowd.quiet(m, desk); air.stop(m); voices.stop(m.now); straighten(m, desk); voices.slow(m.now, 1); },
  };
}
