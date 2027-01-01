import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createMatch } from '../../src/polystation/football/sim/index.js';
import { GOAL_TIME } from '../../src/polystation/football/sim/match.js';
import { makeBot } from './bot.mjs';
import { playing, put, park, looseBall, run, still, scene } from './help.mjs';

const print = (m) => JSON.stringify(m.state);
const goalIn = (ev) => ev.find((e) => e.type === 'goal'), shotBy = (m, id) => Object.assign(m.world.shot, { on: true, near: false, id, team: 0, at: m.world.time });
// Kicked off, then player 4 has just hit it into the dark side's goal.
function scoring() { const m = createMatch({ seed: 3 }), start = run(m, 200, still, (e) => e.some((x) => x.type === 'whistle')); park(m, [4]); put(m, 5, 13, 8); looseBall(m, 13.5, 0.4, 0, 20); m.world.lastTouch = 4; m.world.lastTeam = 0; return { m, start }; }
const live = (m) => m.state.phase === 'play' || m.state.phase === 'golden';

test('pure and seeded: no three.js, DOM, clock or outside randomness in sim/', () => {
  const dir = new URL('../../src/polystation/football/sim/', import.meta.url);
  for (const f of readdirSync(dir)) assert.ok(!/from 'three|document\.|window\.|Math\.random|Date\b|performance\./.test(readFileSync(new URL(f, dir), 'utf8')), f);
});

test('same seed and inputs give the same match, another seed does not', () => {
  const play = (seed, side) => { const m = createMatch({ seed, side }), bot = makeBot(side); let ev = ''; for (let i = 0; i < 60 * 60; i++) { m.step(bot(m.state)); ev += m.drain().map((e) => e.type[0]).join(''); } return print(m) + ev; };
  assert.equal(play(7, 0), play(7, 0)); assert.equal(play(7, 1), play(7, 1)); assert.notEqual(play(7, 0), play(8, 0));
  const a = createMatch({ seed: 5, auto: true }), b = createMatch({ seed: 5, auto: true }); // interleaved matches do not share anything
  for (let i = 0; i < 1800; i++) { a.step(); if (i % 3 === 0) createMatch({ seed: i, auto: true }).step(); b.step(); } assert.equal(print(a), print(b));
});

test('state has the shape in the contract and is plain data', () => {
  const m = createMatch({ side: 1, level: 'hard', seed: 2 }), s = m.state;
  assert.deepEqual([s.phase, s.clock, s.score, s.side, s.controlled], ['kickoff', 180, [0, 0], 1, 9]);
  assert.equal(s.players.length, 10); assert.equal(s.players.filter((p) => p.keeper).length, 2);
  s.players.forEach((p, i) => { assert.equal(p.id, i); for (const k of ['team', 'name', 'number', 'x', 'z', 'vx', 'vz', 'yaw', 'stamina', 'act']) assert.ok(k in p, k); });
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'owner']) assert.ok(k in s.ball, k);
  for (const k of ['shots', 'onTarget', 'passes', 'passesDone', 'tackles', 'possession', 'nutmegs', 'saves']) assert.ok(k in s.stats[0], k);
  const seqs = new Map(), allowed = new Set('pass through loft shoot finesse volley tackle slide stumble fall getup trap stepover dragback nutmeg dive catch parry throw celebrate dejected'.split(' '));
  const types = new Set('kick bounce wall trap tackle slide nutmeg trick save goal near whistle switch over touch block'.split(' ')), bot = makeBot(1);
  for (let i = 0; i < 60 * 120; i++) {
    m.step(bot(s));
    for (const p of s.players) if (p.act) { assert.ok(allowed.has(p.act.name)); const last = seqs.get(p.id); if (last && last.act !== p.act) assert.ok(p.act.seq > last.seq); seqs.set(p.id, { act: p.act, seq: p.act.seq }); assert.ok(Math.abs(p.yaw) <= Math.PI + 1e-9 && p.stamina >= 0 && p.stamina <= 1); }
    for (const e of m.drain()) { assert.ok(types.has(e.type), e.type); assert.ok([e.x, e.y, e.z].every(Number.isFinite)); }
  }
  assert.deepEqual(structuredClone(s), s); assert.deepEqual(m.drain(), []);
});

test('kick-off, goal, celebration, and the other side kicks off', () => {
  const { m, start } = scoring();
  assert.equal(start.find((e) => e.type === 'whistle').kind, 'start'); assert.ok(m.state.scorers.length === 0 && live(m));
  const ev = run(m, 30, still, (e) => e.some((x) => x.type === 'goal')), g = goalIn(ev);
  assert.deepEqual([g.team, g.id, g.own], [0, 4, false]); assert.deepEqual(m.state.score, [1, 0]); assert.equal(m.state.phase, 'goal');
  assert.deepEqual([m.state.scorers[0].team, m.state.scorers[0].id], [0, 4]); assert.ok(ev.some((e) => e.type === 'whistle' && e.kind === 'goal'));
  assert.equal(m.state.players[4].act.name, 'celebrate');
  const clock = m.state.clock; let n = 0, starts = new Map();
  for (; n < 75; n++) { m.step(still); for (const p of m.state.players) if (p.act && ['celebrate', 'dejected'].includes(p.act.name) && !starts.has(p.id)) starts.set(p.id, [p.act.name, n]); }
  for (const p of m.state.players) assert.equal(starts.get(p.id)[0], p.team === 0 ? 'celebrate' : 'dejected');
  assert.ok(new Set([6, 7, 8, 9].map((id) => starts.get(id)[1])).size === 4, 'beaten men each have their own moment');
  while (m.state.phase === 'goal') { m.step(still); n++; }
  assert.ok(GOAL_TIME >= 2.2 && Math.abs(n / 60 - GOAL_TIME) < 0.05); assert.equal(m.state.phase, 'kickoff');
  while (m.state.phase === 'kickoff') m.step(still);
  assert.equal(m.state.ball.owner, 9, 'the side that let it in kicks off'); assert.ok(Math.abs(m.state.clock - clock) < 1e-9, 'clock stopped');
});

test('own goals count for the other side; a deflected shot still belongs to the shooter', () => {
  const end = (men, ball, set) => { const { m, play } = scene(men, ball); set(m); const g = goalIn(play(30, still, ['goal'])); return [g.team, g.id, g.own]; };
  assert.deepEqual(end({ 0: [-13, 8] }, [-13.6, 0.3, 0, -18], (m) => { m.world.lastTouch = 1; }), [1, 1, true]);
  assert.deepEqual(end({ 5: [13, 8] }, [13.6, 0.3, 0, 18], (m) => { shotBy(m, 3); m.world.lastTouch = 6; }), [0, 3, false]);
});

test('time up: a lead ends it, a draw goes to a golden goal', () => {
  const m = playing({ seconds: 2 }); m.state.score[1] = 1; m.world.shot.on = false;
  const ev = run(m, 600, still, (e) => e.some((x) => x.type === 'over')); assert.equal(ev.find((e) => e.type === 'over').winner, m.state.score[0] > m.state.score[1] ? 0 : 1);
  assert.equal(m.state.phase, 'over'); assert.ok(ev.some((e) => e.type === 'whistle' && e.kind === 'end')); const before = [...m.state.score]; run(m, 600, still); assert.deepEqual(m.state.score, before);
  let golden = 0;
  for (let s = 1; s < 60 && golden < 5; s++) {
    const d = createMatch({ seed: s, auto: true, seconds: 5 }); const all = run(d, 60 * 400, null, () => d.state.phase === 'over');
    assert.equal(d.state.phase, 'over'); assert.notEqual(d.state.score[0], d.state.score[1]);
    if (!d.state.golden) continue;
    golden++; assert.ok(all.some((e) => e.type === 'whistle' && e.kind === 'golden')); assert.equal(Math.abs(d.state.score[0] - d.state.score[1]), 1); assert.equal(d.state.clock, 0);
    assert.equal(all.filter((e) => e.type === 'over').length, 1);
  }
  assert.equal(golden, 5);
});

test('near miss off the post or just wide is announced once', () => {
  const { m, play } = scene({ 5: [13, 8] }, [12, 0.5, 2.4, 22]); shotBy(m, 4); assert.equal(play(40, still).filter((e) => e.type === 'near').length, 1);
});

test('a dead ball nobody reaches is rolled free', () => {
  const m = playing(); looseBall(m, 14.88, 0.11, 9.88); const b = m.state.ball;
  run(m, 60 * 5, still, null, () => { park(m, []); }); assert.ok(Math.hypot(b.x - 14.88, b.z - 9.88) > 0.5);
});

test('two men pinning the ball in a corner cannot hold up the match', () => {
  let most = 0, since = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = createMatch({ seed, side: 1, level: 'normal' }), c = g.state.ball; let x = 0, z = 0, t = 0;
    while (g.state.phase !== 'over') { g.step(still); g.drain(); t += 1 / 60; if (!live(g) || c.held || Math.hypot(c.x - x, c.z - z) > 1) { x = c.x; z = c.z; since = t; } most = Math.max(most, t - since); }
  }
  assert.ok(most < 12, `${most} s`);
});

test('the ball stays in the cage and players stay on the pitch through whole matches; nobody beats sprint speed', () => {
  for (let s = 1; s <= 4; s++) {
    const m = createMatch({ seed: s, side: s % 2, level: 'hard' }), bot = makeBot(s % 2);
    while (m.state.phase !== 'over') {
      m.step(bot(m.state)); m.drain(); const b = m.state.ball;
      assert.ok(Math.abs(b.x) <= 16 && Math.abs(b.z) <= 9.9 && b.y >= 0.1099 && b.y <= 4.4, `${b.x} ${b.y} ${b.z}`);
      if (Math.abs(b.x) > 14.9) assert.ok(Math.abs(b.z) < 1.8 && b.y < 2);
      for (const p of m.state.players) { assert.ok(Math.abs(p.x) <= 15 && Math.abs(p.z) <= 10); if (live(m) && !p.keeper && (!p.act || p.act.name !== 'slide')) assert.ok(Math.hypot(p.vx, p.vz) < 7.45, `${p.act?.name} ${Math.hypot(p.vx, p.vz)}`); }
    }
  }
});

test('one presser and one cover per side, never the whole team', () => {
  let steps = 0, crowd = 0;
  for (let seed = 1; seed <= 10; seed++) for (let m = createMatch({ seed, auto: true }), i = 0; i < 60 * 120; i++) { // ten matches: one alone swings between 0 and 6%
    m.step(); m.drain(); const b = m.state.ball; if (!live(m) || b.owner < 0 || b.held) continue;
    const team = 1 - m.state.players[b.owner].team, l = m.world.lead[team]; steps++;
    if (l.cover >= 0) assert.notEqual(l.chaser, l.cover);
    if (m.state.players.filter((p) => p.team === team && !p.keeper && Math.hypot(p.x - b.x, p.z - b.z) < 2).length > 2) crowd++;
  }
  assert.ok(crowd / steps < 0.035, `three or more within 2 m ${(100 * crowd / steps).toFixed(1)}% of the time`);
});

test('standing men keep their bodies apart, and men still meet shoulder to shoulder', () => {
  const lying = new Set(['slide', 'fall', 'getup', 'dive']); let nearest = 9, met = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const m = createMatch({ seed, auto: true }), men = m.state.players;
    for (let i = 0; i < 60 * 200 && m.state.phase !== 'over'; i++) {
      m.step(still); m.drain();
      for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) {
        if (lying.has(men[a].act?.name) || lying.has(men[b].act?.name) || m.world.minds[a].passThrough === b || m.world.minds[b].passThrough === a) continue;
        const d = Math.hypot(men[a].x - men[b].x, men[a].z - men[b].z); nearest = Math.min(nearest, d); if (d < 0.72) met++;
      }
    }
  }
  assert.ok(nearest > 0.4, `nearest ${nearest.toFixed(2)} m`); assert.ok(met > 600, 'there is still contact');
});

test('after a goal team-mates gather round the scorer and beaten men walk off different ways', () => {
  const { m } = scoring();
  put(m, 4, 10, 1); [1, 2, 3].forEach((id) => put(m, id, 8, id * 2 - 4)); [6, 7, 8, 9].forEach((id) => put(m, id, 5, id * 2 - 15));
  run(m, 30, still, (e) => e.some((x) => x.type === 'goal')); for (let i = 0; i < 170; i++) m.step(still);
  const men = m.state.players, near = [1, 2, 3].map((id) => Math.hypot(men[id].x - men[4].x, men[id].z - men[4].z));
  assert.ok(near.every((d) => d > 0.8 && d < 2.2), near.map((d) => d.toFixed(2)).join(' '));
  const yaws = [6, 7, 8, 9].map((id) => men[id].yaw);
  yaws.forEach((a, i) => yaws.slice(i + 1).forEach((b) => assert.ok(Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 0.3)));
});
