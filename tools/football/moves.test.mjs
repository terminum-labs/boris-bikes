import test from 'node:test';
import assert from 'node:assert/strict';
import { playing, put, giveBall, run, still, scene, count } from './help.mjs';
import { MOVES } from '../../src/polystation/football/sim/moves.js';
import { RUN, SPRINT } from '../../src/polystation/football/sim/movement.js';

const ME = 4, MATE = 3, FOE = 9, FAR_BALL = [14, 0.11, 9];
const speed = (p) => Math.hypot(p.vx, p.vz);
const gap = (b, p) => Math.hypot(b.x - p.x, b.z - p.z);
// Holds `button` for `steps`, with the stick at (x, z) for as long; afterwards `then`.
const press = (button, x = 0, z = 0, steps = 3, then = still) => (i) => (i < steps ? { x, z, [button]: true } : then);
const duo = (x = -4) => scene({ [ME]: [x, 0], [MATE]: [x + 8, 2] }, ME);
const got = (ev, type) => ev.find((e) => e.type === type);

test('jog reaches 90% in 200 ms, about-turn in 350 ms, slower at a sprint', () => {
  const { m, men } = scene({ [ME]: [-10, 0] }, FAR_BALL), me = men[ME];
  const until = (x, done) => { let n = 0; while (!done() && n < 90) { m.step({ x, z: 0 }); n++; } return n / 60; }, back = () => until(-1, () => me.vx < -RUN * 0.9);
  const start = until(1, () => me.vx > RUN * 0.9); assert.ok(start <= 0.2, `90% in ${start}`);
  run(m, 20, { x: 1, z: 0 }); const jog = back(); assert.ok(jog <= 0.35, `about-turn ${jog}`);
  put(m, ME, -10, 0); run(m, 90, { x: 1, z: 0, sprint: true }); assert.ok(speed(me) > SPRINT * 0.97, `sprint ${speed(me)}`);
  assert.ok(back() > jog, 'a sprint takes longer to turn');
});

test('turning circle grows with speed; sprint uses stamina and runs out', () => {
  const turn = (sprint) => { const { m, men } = scene({ [ME]: [-10, -5] }, FAR_BALL), me = men[ME]; run(m, 60, { x: 1, z: 0, sprint }); const x0 = me.x; run(m, 60, { x: 0, z: 1, sprint }, () => Math.abs(me.vx) < 0.3); return me.x - x0; };
  assert.ok(turn(true) > turn(false) + 0.3);
  const { s, men, play } = scene({ [ME]: [0, 0] }, FAR_BALL);
  play(60 * 9, (i) => ({ x: Math.cos(i / 40), z: Math.sin(i / 40), sprint: true }), null, () => { s.controlled = ME; });
  assert.ok(men[ME].stamina < 0.3 && speed(men[ME]) < SPRINT * 0.97, `${men[ME].stamina} ${speed(men[ME])}`);
});

test('dribbling is separate touches: free ball in between, longer at a sprint, kept through turns', () => {
  const measure = (len, sprint) => {
    const { b, men, play } = duo(-9); let far = 0;
    const ev = play(130, (i) => ({ x: Math.cos(i / 75) * len, z: Math.sin(i / 75) * len, sprint }), null, (i) => { far = Math.max(far, gap(b, men[ME])); assert.equal(b.owner, ME, `lost at ${i}`); });
    return { far, touches: ev.filter((e) => e.type === 'touch').length };
  };
  const walk = measure(0.35), jog = measure(1), fast = measure(1, true);
  assert.ok(walk.far < jog.far && jog.far < fast.far - 0.2, `${walk.far} ${jog.far} ${fast.far}`);
  assert.ok(jog.touches >= 4 && fast.touches >= 2 && fast.touches < walk.touches);
  const { b, play } = duo(-8); // sharp zigzag
  play(240, (i) => ({ x: 0.7, z: i % 60 < 30 ? 0.7 : -0.7 }), null, (i) => { if (i > 5 && b.x < 11) assert.equal(b.owner, ME); });
});

test('kicks leave within 80 ms of the button or release, at act.contact, with foot and ball together', () => {
  for (const [name, n] of [['pass', 3], ['through', 3], ['loft', 3], ['shoot', 20], ['shoot', 4]]) {
    const { b, men, play } = duo(name === 'shoot' ? 6 : -4), me = men[ME]; let at = -1;
    play(10, still);
    play(60, press(name, 1, 0.1, n), ['kick'], (i) => { at = i; if (b.owner === ME && me.act) assert.ok(me.act.t < me.act.contact); });
    assert.ok(b.owner < 0, `${name} never left`); assert.ok((at - (name === 'shoot' ? n : 0)) / 60 <= 0.081, `${name} left at ${at}`);
    assert.ok(me.act.t >= me.act.contact - 1e-9 && me.act.t < me.act.contact + 0.02);
    assert.ok(Math.abs(gap(b, me) - 0.38) < 0.1 + speed(b) / 60, `${name} gap ${gap(b, me)}`);
  }
});

for (const early of [50, 150, 250]) for (const button of ['pass', 'shoot']) {
  test(`${button} pressed ${early} ms before the ball arrives fires exactly once`, () => {
    // First find when the ball arrives, then replay it with the press that much earlier.
    const arriving = () => { const all = scene({ [ME]: [5, 0], [MATE]: [9, 5] }, [-3, 0.11, 0, 11]); all.m.world.lastTeam = 0; return all; };
    let arrive = -1; arriving().play(120, still, ['trap'], (i) => { arrive = i; });
    const at = arrive - Math.round(early * 0.06), tap = button === 'shoot' ? 1 : 3;
    const kicks = arriving().play(arrive + 40, (i) => (i < at ? still : { x: 0.9, z: 0.4, [button]: i < at + tap })).filter((e) => e.type === 'kick');
    assert.deepEqual(kicks.map((e) => [e.id, e.kind]), [[ME, button === 'shoot' ? 'finesse' : button]]);
  });
}

test('a press far too early is forgotten', () => {
  const { play } = scene({ [ME]: [8, 0] }, [-8, 0.11, 0, 10]); assert.ok(!got(play(180, press('pass')), 'kick'));
});

test('passes: pick the man the stick points at, lead a run, arrive playable', () => {
  let fast = 0;
  const ok = count(30, (seed) => {
    const { b, play } = scene({ [ME]: [-5, 0], [MATE]: [1, 4, 0, 5], 2: [1, -5] }, ME, { seed }); let arrive = 0;
    const ev = play(130, press('pass', 0.8, 0.6), ['trap'], () => { if (b.owner < 0) arrive = speed(b); }); fast = Math.max(fast, arrive);
    return got(ev, 'trap')?.id === MATE;
  });
  assert.ok(ok >= 28, `${ok} of 30`); assert.ok(fast < 10, `arrived at ${fast}`);
});

test('through ball goes into space ahead of the runner and he gets it', () => {
  const ok = count(20, (seed) => { const t = got(scene({ [ME]: [-6, 0], [MATE]: [0, 4, 0, 4], [FOE]: [3, -1, Math.PI] }, ME, { seed }).play(150, press('through', 0.8, 0.5, 3, { x: 1, z: 0, sprint: true }), ['trap']), 'trap'); return t?.id === MATE && t.x > 2; });
  assert.ok(ok >= 15, `${ok} of 20`);
});

test('lofted pass clears a man in the way, a ground pass does not, one off the boards goes round him', () => {
  const past = (button, z, x, up, off) => count(20, (seed) => {
    const { m, b, play } = scene({ [ME]: [-5, z], [MATE]: [off ? 4 : 6, z, Math.PI], [FOE]: [0, z, Math.PI] }, ME, { seed });
    const ev = play(160, press(button, x, up), off ? ['trap'] : ['trap', 'block'], () => put(m, FOE, 0, z, Math.PI));
    return b.owner === MATE && (!off || got(ev, 'wall'));
  });
  assert.ok(past('loft', 0, 1, 0) >= 18, 'loft'); assert.ok(past('pass', 0, 1, 0) <= 5, 'ground pass'); assert.ok(past('pass', 5, 0.62, 0.78, true) >= 15, 'boards');
});

test('one shoot button: a tap is placed and bends, a hold is hit straight and hard; the stick picks the side', () => {
  const shot = (n, z) => {
    const { m, b, play } = scene({ [ME]: [5, 0], 5: [14, 8] }, ME, { seed: 3 }); let top = 0, v0 = 0, a0 = 0, last = 0, bend = 0;
    play(120, (i) => (i < 5 ? still : { x: 0.99, z, shoot: i < 5 + n }), ['goal', 'wall'], () => {
      put(m, 5, 14, 8); const a = Math.atan2(b.vz, b.vx); if (b.owner >= 0) return;
      if (!v0) { v0 = speed(b); a0 = a; } top = Math.max(top, b.y); if (b.x < 14.8) { last = b.z; bend = a - a0; }
    });
    return { v0, top, z: last, bend };
  };
  const soft = shot(18, 0.1), hard = shot(40, 0.1);
  assert.ok(hard.v0 > soft.v0 + 5, `${soft.v0} ${hard.v0}`); assert.ok(hard.top > soft.top + 0.4);
  assert.ok(shot(20, 0.14).z > 0.5 && shot(20, -0.14).z < -0.5);
  assert.ok(Math.abs(shot(6, 0.14).bend) > 0.08 && Math.abs(shot(25, 0.14).bend) < 0.04);
});

test('charge shows while held; a shot is a volley when the ball is up', () => {
  const { s, play } = duo(6), held = { x: 1, z: 0, shoot: true }; play(4, still); play(12, held);
  assert.equal(s.charge.kind, 'finesse'); assert.ok(s.charge.power > 0.2 && s.charge.power < 0.42);
  play(8, held); assert.equal(s.charge.kind, 'shoot'); play(12, still); assert.equal(s.charge, null);
  const ev = scene({ [ME]: [8, 0] }, [3, 1.2, 0, 7, 3.2]).play(70, (i) => ({ x: 0.3, z: 0, shoot: i % 14 < 12 }), ['kick']); assert.equal(got(ev, 'kick').kind, 'volley');
});

test('first touch: a hard ball runs further from the foot than a soft one', () => {
  const stray = (v) => { let sum = 0; count(60, (seed) => { const { b, play } = scene({ [ME]: [5, 0, Math.PI] }, [2, 0.11, 0, v], { seed }); play(90, still, ['trap']); sum += speed(b) / 60; }); return sum; };
  assert.ok(stray(18) > stray(7) + 0.6, `${stray(7)} ${stray(18)}`);
});

// You against a man on the ball who stands at 0, 0 and faces you: the share won, and the share that ends with him on the ground.
function duel(button, x, yaw = 0) {
  let fell = 0;
  const won = count(120, (seed) => {
    const { m, men, play } = scene({ [ME]: [x, 0, yaw], [FOE]: [0, 0, Math.PI] }, FOE, { seed }); m.world.minds[FOE].think = 99;
    const t = got(play(40, press(button), ['tackle']), 'tackle'); if (men[FOE].act?.name === 'fall') fell++; return t?.won;
  });
  return { won: won / 120, fell: fell / 120 };
}

test('standing tackle: wins in front, poor from behind, nothing out of reach', () => {
  const front = duel('shoot', -1.1).won, behind = duel('shoot', 0.75, Math.PI).won;
  assert.ok(front > 0.65, `front ${front}`); assert.ok(behind < front - 0.25, `behind ${behind}`); assert.equal(duel('shoot', -3.2).won, 0);
});

test('a tackle is judged where foot and ball are at contact, not at the press', () => {
  assert.equal(count(20, (seed) => {
    const { m, s, men, play } = scene({ [ME]: [-1.1, 0], [FOE]: [0, 0, Math.PI] }, FOE, { seed });
    m.step({ x: 0, z: 0, shoot: true }); assert.equal(men[ME].act.name, 'tackle'); put(m, FOE, 0, 3, Math.PI); giveBall(m, FOE); s.controlled = ME;
    return play(20, still).some((e) => e.type === 'tackle' && e.won && e.id === ME);
  }), 0);
});

test('slide reaches further, knocks a man down, costs you if it misses; he is up and running within 700 ms', () => {
  const near = duel('loft', -2); assert.ok(near.won > 0.85 && near.fell > 0.5, JSON.stringify(near)); assert.equal(duel('loft', -7).won, 0);
  const miss = scene({ [ME]: [0, 0], [FOE]: [0, 8] }, FOE); miss.play(40, press('loft', 1)); assert.ok(['slide', 'getup'].includes(miss.men[ME].act?.name));
  const { m, b, men, play } = scene({ [ME]: [0, 0], [FOE]: [1.9, 0, Math.PI, -3] }, ME, { seed: 2 }), mind = m.world.minds[FOE]; let lost = -1, free = -1;
  Object.assign(mind, { turnTo: Math.PI, done: false, seq: 1 }); Object.assign(mind.drive, { x: -7, z: 0, t: 0.6, drag: 1.5 });
  men[FOE].act = { name: 'slide', t: 0.2, dur: MOVES.slide.dur, contact: 0.25, dir: 0, foot: 'left', height: 0, seq: 1 };
  play(90, { x: 0, z: 1 }, null, (i) => { if (lost < 0 && b.owner !== ME) lost = i; else if (lost >= 0 && free < 0 && men[ME].vz > RUN * 0.7) free = i; });
  assert.ok(lost >= 0 && free > 0 && (free - lost) / 60 <= 0.7, `${lost} ${free}`);
});

test('an opponent shows a slide for 250 ms before it can bite', () => {
  let seen = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const m = playing({ seed, level: 'hard', auto: true });
    run(m, 60 * 60, null, null, () => { for (const p of m.state.players) if (p.act?.name === 'slide') { if (p.act.t < 0.02) seen++; assert.ok(p.act.contact >= 0.25); if (p.act.t < 0.24) assert.equal(m.world.minds[p.id].done, false); } });
  }
  assert.ok(seen > 0, 'slides happen');
});

// Runs at a defender who is really playing and presses Trick at a distance. Past him with the ball 1.3 s later?
function trickAt(level, at, stick = { x: 1, z: 0 }) {
  let side = 0; const names = {};
  const past = count(60, (seed) => {
    const { m, b, men, hold } = scene({ [ME]: [-6, 0, 0, 4], [FOE]: [1, 0, Math.PI] }, ME, { seed, level }), me = men[ME], foe = men[FOE]; let t = -1;
    for (let i = 0; i < 240 && (t < 0 || i - t < 78) && b.owner !== FOE; i++) {
      hold(); if (t < 0 && gap(foe, me) < at) t = i;
      m.step({ ...(t >= 0 && i - t < 30 ? stick : { x: 1, z: 0 }), trick: t >= 0 && i - t < 2 ? still : null });
      for (const e of m.drain()) if (e.type === 'trick') names[e.name] = (names[e.name] || 0) + 1;
      if (t >= 0 && i - t === 20) side += Math.sign(me.z - foe.z) / 60;
    }
    return b.owner === ME && me.x > foe.x + 0.3;
  });
  return { past: past / 60, side, names };
}

test('Trick beats a defender who is really playing, less often as it gets harder; one button gives every trick, the stick the side', (t) => {
  const least = { easy: 0.8, normal: 0.7, hard: 0.5 }, mean = {}, names = {};
  for (const level in least) {
    const got = [1.4, 1.9, 2.5].map((at) => trickAt(level, at)), past = got.map((r) => r.past); t.diagnostic(`${level}: ${past.map((p) => p.toFixed(2))}`);
    assert.ok(Math.min(...past) > least[level], `${level} ${past}`); mean[level] = past.reduce((a, b) => a + b) / 3; if (level === 'normal') Object.assign(names, ...got.map((r) => r.names));
  }
  assert.ok(mean.easy > mean.hard + 0.06, JSON.stringify(mean)); assert.deepEqual(Object.keys(names).sort(), ['dragback', 'nutmeg', 'stepover']);
  const left = trickAt('normal', 2.2, { x: 0.7, z: -0.7 }).side, right = trickAt('normal', 2.2, { x: 0.7, z: 0.7 }).side; assert.ok(left < -0.6 && right > 0.6, `${left} ${right}`);
});

test('nobody is fooled twice running, nor from far away, and it says when a trick would work', () => {
  const { m, s, men, play } = scene({ [ME]: [-3, 0, 0, 2], [FOE]: [3, 0, Math.PI] }, ME, { seed: 3, level: 'easy' }), { minds } = m.world, trick = { x: 1, z: 0, trick: still };
  m.step(still); assert.equal(s.beatable, -1); put(m, FOE, -1, 0, Math.PI); m.step(still); assert.equal(s.beatable, FOE);
  m.step(trick); assert.ok(minds[FOE].offFoot > 0); assert.equal(minds[ME].fooled, FOE); m.step(still); assert.equal(s.beatable, -1);
  play(30, still, null, () => put(m, FOE, men[ME].x + 1.8, men[ME].z, Math.PI)); giveBall(m, ME); minds[FOE].offFoot = 0;
  m.step({ ...trick, x: 0 }); m.step(still); assert.ok(!(minds[FOE].offFoot > 0), 'wise to it');
});

test('a nutmeg goes between the legs, counts, and you collect it behind him', () => {
  let collected = 0;
  const megs = count(40, (seed) => {
    const { m, s, b, men, play } = scene({ [ME]: [-3, 0, 0, 3], [FOE]: [-1.5, 0, Math.PI] }, ME, { seed }), foe = men[FOE]; Object.assign(m.world.minds[FOE], { tryAt: 99, think: 99 });
    const ev = play(50, (i) => ({ x: 1, z: 0, trick: i < 2 ? still : null }), null, (i) => { if (i < 6) foe.vx = foe.vz = 0; });
    if (!got(ev, 'nutmeg')) return false;
    assert.equal(s.stats[0].nutmegs, 1); if (b.owner === ME && b.x > foe.x) collected++; return true;
  });
  assert.ok(megs > 28 && megs < 40, `${megs}`); assert.ok(collected / megs > 0.85, `${collected} of ${megs}`);
});

test('holding pass without the ball sends one more man, letting go calls him off', () => {
  const pressers = (hold) => {
    const m = playing({ seed: 4 }), stay = () => { put(m, FOE, -2, 0, Math.PI); giveBall(m, FOE); m.state.controlled = ME; };
    [[ME, -9, 8], [1, -8, 0], [2, -5, -3], [3, -5, 3]].forEach((q) => put(m, ...q)); stay(); run(m, 80, { x: 0, z: 0, pass: hold }, null, stay);
    assert.equal(m.world.seats[0].call, hold); return m.state.players.slice(1, 4).filter((p) => gap({ x: -2, z: 0 }, p) < 2.3).length;
  };
  assert.ok(pressers(true) > pressers(false), 'more men on the ball');
});

test('switching: by time to the ball, and by hand', () => {
  const a = scene({ [ME]: [10, 0], 2: [0, -2, Math.PI, -7], 3: [0, 2, 0, 7] }, [-5, 0.11, 0]); // as near as each other, but 2 is running at it
  run(a.m, 2, still); assert.equal(a.s.controlled, 2);
  const h = scene({ [ME]: [-1.4, 0, Math.PI], 1: [-7, 0], 2: [-6, -6], 3: [-6, 6], [FOE]: [-3, 0, Math.PI] }, FOE);
  assert.equal(run(h.m, 2, { x: 0, z: 0, switch: true }).filter((e) => e.type === 'switch').length, 1); assert.equal(h.s.controlled, 1);
});
