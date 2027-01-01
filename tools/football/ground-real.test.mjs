// The camera against the real match: is what matters in the picture? node --test tools/football/ground-real.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { createCam } from '../../src/polystation/football/ground/camera.js'; import { createMatch } from '../../src/polystation/football/sim/index.js';
const place = new THREE.Group(), v = new THREE.Vector3(), on = (c, x, y, z) => { v.set(x, y, z).project(c); return Math.abs(v.x) < .98 && Math.abs(v.y) < .98; };
for (const [name, aspect] of [['laptop', 1.6], ['phone', 390 / 844]]) test(name, () => {
  const cam = createCam({ aspect }), c = new THREE.PerspectiveCamera(30, aspect, .1, 500), sum = { ball: 0, man: 0, mate: 0 }; let n = 0, w0, p0, push = [];
  for (const seed of [1, 2, 3]) { const m = createMatch({ side: 0, level: 'normal', seed, seconds: 90 }), input = { x: 0, z: 0, pass: false, through: false, loft: false, shoot: false, sprint: false, switch: false, trick: null };
    for (let i = 0; i < 90 * 60; i++) { const s = m.state, p = s.players[s.controlled], mine = s.ball.owner === p.id, tx = mine ? 14 : s.ball.x, tz = mine ? 0 : s.ball.z, d = Math.hypot(tx - p.x, tz - p.z) || 1; input.x = (tx - p.x) / d; input.z = (tz - p.z) / d; input.pass = mine && i % 100 < 12; input.shoot = mine && p.x > 6 && i % 100 > 50 && i % 100 < 75; m.step(input);
      for (const e of m.drain()) cam.on(e); cam.update(1 / 60, m.state, { mode: 'play' }); cam.apply(c, place); c.updateMatrixWorld(); if (m.state.phase !== 'play' || i < 60) { w0 = p0 = null; continue; }
      const q = m.state.players[m.state.controlled]; let best, bd = 1e9; for (const o of m.state.players) if (o !== q && o.team === q.team && !o.keeper) { const e = Math.hypot(o.x - q.x, o.z - q.z); if (e < bd) { bd = e; best = o; } } n++; sum.ball += on(c, m.state.ball.x, m.state.ball.y, m.state.ball.z); sum.man += on(c, q.x, .9, q.z); sum.mate += on(c, best.x, .9, best.z);
      const w = p0 && cam.pos.clone().sub(p0); if (w && w0) push.push(w.clone().sub(w0).length() * 3600); w0 = w; p0 = cam.pos.clone(); } }
  push.sort((a, b) => a - b); console.log(name, n, 'ball', (sum.ball / n).toFixed(3), 'player', (sum.man / n).toFixed(3), 'mate', (sum.mate / n).toFixed(3), 'push m/s² 95%', push[push.length * .95 | 0]?.toFixed(1), 'worst', push.at(-1)?.toFixed(1)); assert.ok(sum.ball / n > .95 && sum.man / n > .95);
});

// ---- what flies, glows and rings at the pitch, without a picture
import { makeAir } from '../../src/polystation/football/ground/air.js'; import { makeEffects, PAPER } from '../../src/polystation/football/ground/effects.js'; import { makeRings } from '../../src/polystation/football/ground/rings.js'; import { makeStrikes } from '../../src/polystation/football/ground/strikes.js'; import { makeFeet } from '../../src/polystation/football/ground/feet.js';
import { makeJoy } from '../../src/polystation/football/ground/joy.js'; import { makeTension } from '../../src/polystation/football/ground/tension.js'; import { makeBall } from '../../src/polystation/football/ground/ball.js'; import { makeControl } from '../../src/polystation/football/ground/control.js';
const counted = () => { const air = makeAir(), bits = makeEffects(air), real = bits.put, n = { all: 0, paper: 0 }; bits.put = (kind, ...r) => { n.all++; if (kind === PAPER) n.paper++; for (const v of r.flat()) assert.ok(Number.isFinite(v)); real(kind, ...r); }; return { air, bits, n }; }, spots = [{ x: 1, z: -10.6 }], streamers = { throw() {} };
test('a goal against is far quieter, and the biggest goal fits the pool', () => {
  const party = (k, how, mine) => { const { bits, n } = counted(); makeJoy(bits, streamers, makeRings(), spots).goal(1, k, how, mine); return n; };
  const best = party(1, 'golden', true), plain = party(.92, 'plain', true), against = party(1, 'golden', false); assert.ok(best.paper > plain.paper && plain.paper > 10 * against.paper, JSON.stringify([best, plain, against])); assert.ok(best.all < 2400);
});
test('a replay throws no paper', () => { const { bits, n } = counted(); let ribbons = 0; makeJoy(bits, { throw() { ribbons++; } }, makeRings(), spots).again(1, 1, true); assert.equal(n.paper + ribbons, 0); assert.ok(n.all > 0); });
test('strikes form a ladder: pass < shot < thunderbolt', () => {
  const kick = (power, shot) => { const { bits, n } = counted(); makeStrikes(bits, makeRings()).kick(0, .1, 0, 25, 2, 3, power, shot, true); return n.all; }, a = kick(.4, false), b = kick(.7, true), c = kick(1, true); assert.ok(a < 10 && b > 3 * a && c > 1.5 * b, [a, b, c].join());
});
test('the lamps pulse under three times a second and settle', () => {
  const t = makeTension(), ball = { x: 0, z: 0 }; for (let i = 0; i < 60; i++) t.update(1 / 60, 1, 0, ball); t.pulse(3.4, 1); let was = 1, up = false, peaks = []; for (let i = 0; i < 300; i++) { const v = t.update(1 / 60, 1, 0, ball); if (up && v < was) peaks.push(i / 60); up = v > was; was = v; } for (let i = 1; i < peaks.length; i++) assert.ok(peaks[i] - peaks[i - 1] > 1 / 3); assert.ok(peaks.length > 2 && Math.abs(was - 1) < .01);
});
test('the ball is round at rest and long on a hard shot', () => {
  const b = makeBall(), at = (o, n) => { for (let i = 0; i < n; i++) b.update(1 / 60, { x: 0, y: .11, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, owner: -1, ...o }, 12, 0); const s = b.root.children[0].scale; return s.y / s.x; };
  at({}, 5); b.hit(0, 1, 0, 1); assert.ok(at({}, 1) < .95); assert.ok(Math.abs(at({}, 60) - 1) < .01); assert.ok(at({ vx: 30 }, 60) > 1.3); assert.equal(at({ vx: 30, owner: 3 }, 60) > 1.01, false);
});
test('a whole match: nothing breaks, and feet stay modest', () => {
  const { air, bits, n } = counted(), rings = makeRings(), strikes = makeStrikes(bits, rings), feet = makeFeet(bits, { skid() {} }, strikes), ring = makeControl(rings), m = createMatch({ seed: 7, auto: true, seconds: 60 }); let steps = 0, slowest = 0; const t0 = performance.now();
  while (m.state.phase !== 'over' && steps++ < 60 * 200) { m.step(); m.drain(); feet.update(1 / 60, m.state); ring.update(1 / 60, m.state, 0); rings.update(1 / 60, 0); air.update(1 / 60, 0, m.state.ball, null, 1); } slowest = (performance.now() - t0) / steps;
  const each = n.all / steps * 60; console.log('pieces a second', each.toFixed(0), 'ms a step, match included', slowest.toFixed(3)); assert.ok(each > 10 && each < 500);
});
