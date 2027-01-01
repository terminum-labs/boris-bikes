// Steering and buttons with the ball at speed, whatever moment of the stride they come at, and what a restart forgets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch } from '../../src/polystation/football/sim/index.js';
import { startTackle } from '../../src/polystation/football/sim/duel.js';
import { playing, put, scene, count, still } from './help.mjs';

const ME = 2, MOMENTS = 40; // stick or button after 40 to 79 steps of running
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const middle = (a) => a.sort((p, q) => p - q)[a.length >> 1];

function runner(sprint, k) {
  const { m, men, hold } = scene({ [ME]: [-11, 0] }, ME), p = men[ME]; m.state.controlled = ME;
  const go = (input) => { hold(); m.step(input); return m.drain(); };
  for (let i = 0; i < 40 + k; i++) go({ x: 1, z: 0, sprint });
  return { m, p, go };
}

test('the dribbler goes where the stick points, and the ball comes with him', (t) => {
  for (const [sprint, most, worstMost] of [[false, 15, 24], [true, 21, 30]]) for (const to of [Math.PI / 4, Math.PI / 2, 2.4, Math.PI]) {
    const took = [];
    for (let k = 0; k < MOMENTS; k++) {
      const { m, p, go } = runner(sprint, k); let at = 0;
      for (let i = 1; i <= 90; i++) {
        go({ x: Math.cos(to), z: Math.sin(to), sprint });
        if (!at && angle(Math.atan2(p.vz, p.vx), to) < 0.35 && Math.hypot(p.vx, p.vz) > 1.5) at = i;
        assert.equal(m.state.ball.owner, ME, `lost turning ${to} at step ${i}`);
      }
      took.push(at || 99);
    }
    const mid = middle(took), worst = took.at(-1);
    t.diagnostic(`${sprint ? 'sprint' : 'jog'} ${Math.round(to * 57.3)} degrees: ${mid} steps, worst ${worst}`);
    assert.ok(mid <= most && worst <= worstMost, `${sprint} ${to}: ${mid} ${worst}`);
  }
});

test('every pass, shot and trick asked for at a sprint happens, and soon', (t) => {
  for (const keep of [true, false]) for (const [name, hold] of [['pass', 3], ['through', 3], ['shoot', 3], ['shoot', 20], ['trick', 1]]) {
    const took = [];
    for (let k = 0; k < MOMENTS; k++) {
      const { go } = runner(true, k); let at = 99;
      for (let i = 1; i < 90 && at === 99; i++) {
        const input = { x: 1, z: 0, sprint: keep || i < 2 };
        if (name === 'trick') input.trick = i === 1 ? { x: 0, z: 0 } : null; else input[name] = i <= hold;
        if (go(input).some((e) => e.type === 'kick' || e.type === 'trick')) at = i - (name === 'shoot' ? hold : 0);
      }
      took.push(at);
    }
    const mid = middle(took), late = took.filter((s) => s > 12).length;
    t.diagnostic(`${name} held ${hold}, sprint ${keep ? 'kept' : 'let go'}: ${mid} steps, worst ${took.at(-1)}`);
    assert.ok(mid <= 6 && late <= 2 && took.at(-1) < 40, `${name} ${hold}: ${mid}, late ${late}, worst ${took.at(-1)}`);
  }
});

test('a shot half charged at the whistle is forgotten', () => {
  let restarts = 0;
  for (let seed = 1; seed < 80; seed++) {
    const m = createMatch({ side: 0, level: 'normal', seed, seconds: 4 }), s = m.state, input = { x: 0, z: 0, shoot: false }; let from = -1;
    for (let i = 0; i < 720 && (from < 0 || i - from < 40); i++) {
      if (s.phase === 'play' && s.clock < 0.4 && s.ball.owner === s.controlled) input.shoot = true;
      if (s.golden && s.phase === 'kickoff' && s.phaseT > 0.3) input.shoot = false;
      m.step(input);
      if (s.golden && s.phase === 'kickoff') assert.equal(s.charge, null);
      for (const e of m.drain()) { if (e.type === 'whistle' && e.kind === 'golden') { from = i; restarts++; } if (from >= 0 && e.kind === 'shoot') assert.ok(e.id > 4, 'nobody asked for that shot'); }
    }
  }
  assert.ok(restarts > 20);
});

test('a ball that rolls on to a tackling leg is won, not passed through', () => {
  const won = count(20, (seed) => {
    const { m, b, s, men, play } = scene({ [ME]: [0, 0] }, [2.4, 0.11, 0.1, -7], { seed }); s.controlled = 3; let got = false;
    startTackle(m.world, men[ME], 'tackle', 1, 0); play(30, still, null, () => { got ||= b.owner === ME; }); return got;
  });
  assert.ok(won >= 18, `${won} of 20`);
});

test('the celebration can be cut short: straight to the line-up, or to the end after a golden goal', () => {
  for (const golden of [false, true]) {
    const m = playing(), s = m.state; s.golden = golden; if (golden) s.phase = 'golden';
    Object.assign(s.ball, { x: 14.2, y: 0.4, z: 0, vx: 20, vz: 0, owner: -1 }); put(m, 5, 5, 8);
    for (let i = 0; i < 30 && s.phase !== 'goal'; i++) m.step(still);
    assert.equal(s.phase, 'goal'); m.skip(); assert.equal(s.phase, golden ? 'over' : 'kickoff'); m.skip(); assert.equal(s.phase, golden ? 'over' : 'kickoff');
  }
});
