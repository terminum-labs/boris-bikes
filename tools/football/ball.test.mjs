import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBall, stepBall, setRolling, goalAt, ballSpeed, GRAVITY } from '../../src/polystation/football/sim/ball.js';
import { PITCH, BALL_R, DT, HALF_L, HALF_W, MOUTH } from '../../src/polystation/football/sim/pitch.js';
import { makeRandom } from '../../src/polystation/football/sim/random.js';

const ball = (o) => Object.assign(makeBall(), o);
const go = (b, secs, hit) => { for (let i = 0; i < secs * 60; i++) stepBall(b, DT, hit); return b; };
const inside = (b) => {
  const e = 1e-6;
  if (![b.x, b.y, b.z, b.vx, b.vy, b.vz].every(Number.isFinite)) return false;
  if (b.y < BALL_R - e || b.y > PITCH.CAGE - BALL_R + e || Math.abs(b.z) > HALF_W - BALL_R + e) return false;
  if (Math.abs(b.x) <= HALF_L - BALL_R + e) return true;
  return Math.abs(b.x) <= HALF_L + PITCH.GOAL_D - BALL_R + e && Math.abs(b.z) < MOUTH && b.y < PITCH.GOAL_H;
};

test('a rolling ball slows steadily and stops', () => {
  const b = ball({ x: -14, vx: 8 }); setRolling(b);
  go(b, 1); assert.ok(b.vx > 5.5 && b.vx < 7.5, `after 1 s ${b.vx}`);
  go(b, 12); assert.ok(ballSpeed(b) < 0.01);
});

test('gravity, bounce height and settling', () => {
  const b = ball({ y: 2 + BALL_R }); let top = 0, bounced = false;
  for (let i = 0; i < 120; i++) { stepBall(b, DT, (p) => { if (p === 'ground') bounced = true; }); if (bounced && b.vy > -0.2) top = Math.max(top, b.y - BALL_R); }
  assert.ok(top > 0.4 && top < 0.95, `bounce ${top}`);
  go(b, 5); assert.equal(b.y, BALL_R); assert.ok(GRAVITY > 9);
});

test('drag slows a fast ball, side spin bends it, back spin holds it up', () => {
  const a = go(ball({ x: -14, y: 1, vx: 28, vy: 4 }), 0.5);
  assert.ok(a.vx < 25 && a.vx > 20);
  const c = go(ball({ x: -14, y: 1, vx: 20, vy: 4, wy: 75 }), 0.7), d = go(ball({ x: -14, y: 1, vx: 20, vy: 4, wy: -75 }), 0.7);
  assert.ok(c.z < -0.8 && d.z > 0.8, `${c.z} ${d.z}`);
  const flat = go(ball({ x: -14, y: 1, vx: 20, vy: 2 }), 0.3), held = go(ball({ x: -14, y: 1, vx: 20, vy: 2, wz: 40 }), 0.3);
  assert.ok(held.y > flat.y);
});

test('boards return more than mesh, and each reports its part', () => {
  const parts = [];
  const low = ball({ z: 9, y: 0.6, vz: 15 }), high = ball({ z: 9, y: 2.6, vz: 15 });
  for (let i = 0; i < 10; i++) { stepBall(low, DT, (p) => parts.push(p)); stepBall(high, DT, (p) => parts.push(p)); }
  assert.ok(-low.vz > -high.vz + 2); assert.ok(parts.includes('board') && parts.includes('mesh'));
  const roof = []; go(ball({ y: 3, vy: 12 }), 0.4, (p) => roof.push(p)); assert.ok(roof.includes('roof'));
});

test('posts and crossbar turn the fastest shot, a shot just inside goes in', () => {
  for (const v of [8, 20, 37]) {
    for (const z of [MOUTH, -MOUTH, MOUTH + 0.05]) {
      const parts = [], b = ball({ x: 13, y: 0.8, z, vx: v }); go(b, 0.3, (p) => parts.push(p));
      assert.ok(parts.includes('post'), `post at ${v}`);
    }
    const bar = [], b = ball({ x: 14.2, y: PITCH.GOAL_H, vx: v, vy: 0.3 }); go(b, 0.12, (p) => bar.push(p));
    assert.ok(bar.includes('post'), `bar at ${v}`);
    const g = ball({ x: 13, y: 0.8, z: MOUTH - 0.25, vx: v }); let scored = -1;
    for (let i = 0; i < 30; i++) { stepBall(g, DT); if (goalAt(g) >= 0) scored = goalAt(g); }
    assert.equal(scored, 0);
  }
  assert.equal(goalAt(ball({ x: 15.05 })), -1, 'on the line is not a goal');
  assert.equal(goalAt(ball({ x: -15.2 })), 1);
});

test('20000 hard random shots never leave the cage, at any step size', () => {
  const r = makeRandom(5);
  for (let i = 0; i < 20000; i++) {
    const a = r() * 6.283, up = r() * 1.4 - 0.4, v = 5 + r() * 33;
    const b = ball({ x: (r() - 0.5) * 29.7, y: BALL_R + r() * 4.2, z: (r() - 0.5) * 19.7, vx: Math.cos(a) * Math.cos(up) * v, vz: Math.sin(a) * Math.cos(up) * v, vy: Math.sin(up) * v, wx: (r() - 0.5) * 200, wy: (r() - 0.5) * 200, wz: (r() - 0.5) * 200 });
    const dt = i % 4 ? DT : 1 / 15;
    for (let k = 0; k < 25; k++) { stepBall(b, dt); if (!inside(b)) assert.fail(`shot ${i} step ${k} at ${b.x} ${b.y} ${b.z}`); }
  }
});

test('the ball only gets into a goal through its mouth', () => {
  const r = makeRandom(8);
  for (let i = 0; i < 8000; i++) {
    const b = ball({ x: 11 + r() * 3.8, y: 0.2 + r() * 3.6, z: (r() - 0.5) * 9, vx: 20 + r() * 18, vy: (r() - 0.5) * 10, vz: (r() - 0.5) * 12 });
    for (let k = 0; k < 14; k++) {
      const px = b.x, py = b.y, pz = b.z; stepBall(b, DT);
      if (px < 14.5 && b.x > HALF_L) { const t = (HALF_L - px) / (b.x - px), z = pz + (b.z - pz) * t, y = py + (b.y - py) * t; assert.ok(Math.abs(z) < MOUTH + 0.05 && y < PITCH.GOAL_H + 0.05, `through the wall at z ${z} y ${y}`); }
    }
  }
});

test('50 passes into the boards at set angles come back as expected', () => {
  let worst = 0;
  for (let i = 0; i < 50; i++) {
    const a = (0.35 + 0.0275 * i) * 1, side = i % 2 ? 1 : -1; // 20 to 97 degrees to the wall
    const b = ball({ x: -4, z: side * 6, vx: Math.cos(a) * 11, vz: side * Math.sin(a) * 11 }); setRolling(b);
    let hits = 0, before = 0;
    for (let k = 0; k < 90 && !hits; k++) { before = Math.atan2(Math.abs(b.vz), b.vx); stepBall(b, DT, (p) => { if (p === 'board') hits++; }); }
    assert.equal(hits, 1); assert.ok(b.vz * side < 0, 'comes back'); assert.ok(inside(b));
    const after = Math.atan2(Math.abs(b.vz), b.vx), ideal = Math.atan2(0.66 * Math.sin(before), Math.cos(before));
    worst = Math.max(worst, Math.abs(after - ideal));
  }
  assert.ok(worst < 0.2, `worst angle error ${worst.toFixed(3)} rad`);
});
