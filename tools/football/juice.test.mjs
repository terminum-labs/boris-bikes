// The director: which moments come out of which events, how big, and how rarely time is touched.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createJuice } from '../../src/polystation/football/juice.js';
import { createMatch } from '../../src/polystation/football/sim/index.js';

const man = (id, team, x, z = 0) => ({ id, team, keeper: false, name: 'N' + id, x, z, yaw: 0, act: null });
const scene = () => ({ side: 0, phase: 'play', clock: 100, score: [0, 0], golden: false, scorers: [], ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1 }, players: [man(0, 0, -5), man(1, 0, 3), man(2, 1, 1.5), man(3, 1, 8)] });
const at = (type, more = {}) => ({ type, x: 0, y: 0, z: 0, ...more });
const run = (j, s, events, dt = .1) => j.step(dt, events, s).map(m => ({ ...m }));

test('a harder shot is a bigger moment, a pass is none', () => {
  const s = scene(), j = createJuice(), size = power => run(j, s, [at('kick', { id: 1, kind: 'shoot', power })], 1)[0];
  assert.equal(run(j, s, [at('kick', { id: 1, kind: 'pass', power: 1 })]).length, 0); assert.ok(size(.6).size < size(.8).size); assert.equal(size(.95).name, 'thunder');
});
test("the other side's shot never stops the player's hand", () => {
  const m = run(createJuice(), scene(), [at('kick', { id: 3, kind: 'shoot', power: 1 })], 1)[0]; assert.equal(m.mine, false); assert.equal(m.hold, 0);
});
test('holds keep their distance, but a goal always gets one', () => {
  const s = scene(), j = createJuice(), post = () => run(j, s, [at('wall', { part: 'post', speed: 15 })])[0]; assert.ok(post().hold > 0); assert.equal(post().hold, 0);
  s.score = [1, 0]; s.scorers = [{ team: 0, id: 1 }]; assert.ok(run(j, s, [at('goal', { team: 0, id: 1 })])[0].hold > 0);
});
test('passes in a row are counted, and end when the ball is lost', () => {
  const s = scene(), j = createJuice(); let shouts = 0;
  for (let i = 0; i < 4; i++) { run(j, s, [at('kick', { id: i % 2, kind: 'pass', power: .5 })]); shouts += run(j, s, [at('trap', { id: 1 - i % 2 })]).filter(m => m.name === 'streak').length; }
  assert.equal(j.mood.streak.n, 4); assert.equal(shouts, 1); run(j, s, [at('trap', { id: 3 })]); assert.equal(j.mood.streak.n, 0);
});
test('a pass off the boards is a wall pass', () => {
  const s = scene(), j = createJuice(); run(j, s, [at('kick', { id: 0, kind: 'pass', power: .5 })]); run(j, s, [at('wall', { part: 'board', speed: 8 })]); assert.equal(run(j, s, [at('trap', { id: 1 })])[0].name, 'wallpass');
});
test('a trick counts once its man is beaten', () => {
  const s = scene(), j = createJuice(), p = s.players[1]; p.x = 0; s.ball.owner = 1; assert.equal(run(j, s, [at('trick', { id: 1, name: 'left', on: 2 })]).length, 0); p.x = 2.2; assert.equal(run(j, s, [])[0].name, 'skinned');
});
test('goals are told apart', () => {
  const how = (kick, change = () => {}) => { const s = scene(), j = createJuice(); s.score = [1, 0]; s.scorers = [{ team: 0, id: 1 }]; change(s); run(j, s, [at('kick', { id: 1, kind: 'shoot', power: .7, ...kick })]); return run(j, s, [at('goal', { team: 0, id: 1 })]).find(m => m.name === 'goal').how; };
  assert.equal(how({ x: -2 }), 'screamer'); assert.equal(how({ x: 12 }), 'tap'); assert.equal(how({ x: 6, kind: 'finesse' }), 'finesse'); assert.equal(how({ x: 6 }, s => { s.clock = 4; }), 'late'); assert.equal(how({ x: 6 }, s => { s.scorers = Array(3).fill({ team: 0, id: 1 }); }), 'hattrick');
});
test('a hat-trick is the third goal only, and at the death has to matter', () => {
  const how = (goals, score) => { const s = scene(), j = createJuice(); s.clock = goals ? 90 : 4; s.score = score; s.scorers = Array(goals || 1).fill({ team: 0, id: 1 }); run(j, s, [at('kick', { id: 1, kind: 'shoot', power: .7, x: 6 })]); return run(j, s, [at('goal', { team: 0, id: 1 })])[0].how; };
  assert.equal(how(3, [3, 0]), 'hattrick'); assert.notEqual(how(4, [4, 0]), 'hattrick'); assert.equal(how(0, [1, 1]), 'late'); assert.equal(how(0, [2, 1]), 'late'); assert.notEqual(how(0, [6, 0]), 'late'); assert.notEqual(how(0, [1, 5]), 'late');
});
test('nothing the ball does after a goal takes over the party', () => {
  const s = scene(), j = createJuice(); s.phase = 'goal'; assert.equal(run(j, s, [at('wall', { part: 'post', speed: 15 }), at('save', { id: 3, kind: 'parry' }), at('near')], 1).length, 0);
});
test('only a parried hard shot is a big save', () => {
  const save = (kind, power) => { const s = scene(), j = createJuice(); run(j, s, [at('kick', { id: 1, kind: 'shoot', power })], 1); return run(j, s, [at('save', { id: 3, kind })], 1).find(m => m.name === 'save'); };
  assert.equal(save('parry', .75).title, 'Big save'); assert.ok(save('parry', .75).slow > 0); assert.equal(save('catch', .75).title, ''); assert.equal(save('catch', .75).slow, 0);
});
test('a trick that fooled nobody is not a man beaten', () => {
  const s = scene(), j = createJuice(), p = s.players[1]; p.x = 0; s.ball.owner = 1; run(j, s, [at('trick', { id: 1, name: 'stepover', on: -1 })]); p.x = 2.2; assert.equal(run(j, s, []).length, 0);
});
test('in whole matches: mood stays in range, time is touched for only a few seconds, the match is not changed', () => {
  for (let seed = 1; seed <= 3; seed++) {
    const a = createMatch({ seed, auto: true }), b = createMatch({ seed, auto: true }), j = createJuice(); let lost = 0;
    for (let i = 0; i < 60 * 260 && a.state.phase !== 'over'; i++) {
      a.step(); b.step(); for (const m of j.step(1 / 60, a.drain(), a.state)) { assert.ok(m.size > 0 && m.size <= 1); assert.ok(Number.isFinite(m.x + m.y + m.z)); if (m.name !== 'goal') lost += m.hold + m.slow; }
      for (const v of [j.mood.tension, j.mood.danger, ...j.mood.heat]) assert.ok(v >= 0 && v <= 1);
    }
    assert.deepEqual(a.state, b.state); assert.ok(lost < 12, `${lost} s`);
  }
});
