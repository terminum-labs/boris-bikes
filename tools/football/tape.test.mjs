import test from 'node:test';
import assert from 'node:assert/strict';
import { Tape, viewOf } from '../../src/polystation/football/tape.js';

const state = (x, yaw = 0, act = null) => ({ ball: { x, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, owner: 1 }, players: [{ id: 0, x, z: 0, vx: 0, vz: 0, yaw, stamina: 1, act }] });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} is not ${b}`);

test('smooths between two steps', () => { const t = new Tape(10, 1), v = viewOf(state(0)); t.write(state(0)); t.write(state(.2)); t.read(.5, v); near(v.ball.x, .1); near(v.players[0].x, .1); });
test('turns the short way round', () => { const t = new Tape(10, 1), v = viewOf(state(0)); t.write(state(0, 3)); t.write(state(0, -3)); t.read(.5, v); near(Math.abs(v.players[0].yaw), Math.PI); });
test('does not slide players who were put somewhere', () => { const t = new Tape(10, 1), v = viewOf(state(0)); t.write(state(0)); t.write(state(9)); t.read(.4, v); near(v.players[0].x, 0); t.read(.6, v); near(v.players[0].x, 9); });
test('keeps only the newest frames', () => { const t = new Tape(4, 1), v = viewOf(state(0)); for (let i = 0; i < 9; i++) t.write(state(i * .1)); assert.equal(t.oldest, 5); t.read(0, v); near(v.ball.x, .5); t.read(99, v); near(v.ball.x, .8); });
test('carries acts, and never blends two different ones', () => {
  const a = (name, s, seq) => ({ name, t: s, dur: .5, contact: .1, dir: 0, foot: 'R', height: 0, seq }), t = new Tape(10, 1), v = viewOf(state(0));
  t.write(state(0)); t.write(state(0, 0, a('pass', .1, 1))); t.write(state(0, 0, a('pass', .2, 1))); t.write(state(0, 0, a('trap', 0, 2)));
  t.read(0, v); assert.equal(v.players[0].act, null); t.read(1.5, v); near(v.players[0].act.t, .15); assert.equal(v.players[0].act.foot, 'R'); t.read(2.5, v); assert.equal(v.players[0].act.name, 'pass'); near(v.players[0].act.t, .2); t.read(3, v); assert.equal(v.players[0].act.name, 'trap');
});
