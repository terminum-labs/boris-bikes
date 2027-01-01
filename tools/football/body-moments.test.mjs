// What the footballers make of a moment: node --test tools/football/body-moments.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.fetch = async f => { const b = fs.readFileSync(f); return { ok: true, status: 200, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const body = '../../src/polystation/football/body/', { load } = await import(body + 'load.js'), { Player } = await import(body + 'player.js'), { Skin } = await import(body + 'skin.js'), { FOOT, SOLE } = await import(body + 'rig.js');
const DIR = 'public/data/football/', data = await load(DIR), DT = 1 / 60, MOST = 1.5 * 1024 * 1024; // bytes
const man = (id, team, x = 0, z = 0, keeper = false) => ({ id, team, keeper, x, z, vx: 0, vz: 0, yaw: 0, stamina: 1, act: null });
function pitch() {
  const men = [man(0, 0, -14, 0, true), man(1, 0), man(2, 0, 2, 2), man(3, 1, 1, 0), man(4, 1, 14, 0, true)], bodies = [], ball = { x: 6, y: .11, z: 0, vx: 0, vy: 0, vz: 0, owner: -1 }; men.forEach((p, i) => bodies.push(new Player(data, new Skin(), 1, i, bodies)));
  const step = (n = 1) => { for (let i = 0; i < n; i++) { men.forEach((p, k) => { if (p.act) { p.act.t += DT; if (p.act.t >= p.act.dur) p.act = null; } bodies[k].update(DT, p, ball); }); } }, tell = m => { for (const b of bodies) b.moment({ size: 1, x: 0, y: 0, z: 0, id: -1, on: -1, team: 0, mine: true, title: '', ...m }); };
  step(5); return { men, bodies, ball, step, tell };
}
const act = (name, contact, dur, seq = 1) => ({ name, t: 0, contact, dur, dir: .1, foot: 'right', height: 0, seq });
const low = b => Math.min(...FOOT.map(j => b.P[j].y - SOLE)); // m under the lower foot

test('the download stays small', () => assert.ok(fs.readdirSync(DIR).reduce((s, f) => s + fs.statSync(DIR + f).size, 0) < MOST));
test('every moment leaves a sound pose, and passes', () => {
  for (const name of ['shot', 'thunder', 'post', 'save', 'crunch', 'skinned', 'nutmeg', 'wallpass', 'streak', 'near', 'kickoff', 'last', 'golden', 'over']) { const p = pitch(); p.tell({ name, id: 1, on: 3, n: 4 }); for (let i = 0; i < 240; i++) { p.step(); for (const b of p.bodies) assert.ok([...b.W, ...b.P].every(v => v.toArray().every(Number.isFinite)), name); } if (name !== 'over') for (const b of p.bodies) assert.ok(b.show.k < .01, `${name} is over after 4 s`); }
});
test('a thunderbolt takes both feet off the ground, again in the replay, and a pass does not', () => {
  const p = pitch(), high = (told) => { let most = 0; for (let i = 0; i < 40; i++) { p.step(); if (told && i === 5) p.tell({ name: 'thunder', id: 1 }); most = Math.max(most, low(p.bodies[1])); } return most; };
  p.men[1].act = act('shoot', .08, .58, 7); assert.ok(high(true) > .1); p.step(60); p.men[1].act = act('shoot', .08, .58, 7); assert.ok(high(false) > .1); p.step(60); p.men[1].act = act('pass', .07, .36, 8); assert.ok(high(false) < .05);
});
test('a new act cuts a reaction short', () => { const p = pitch(); p.bodies[1].show.play('handsHead', { time: 2 }); p.step(20); assert.ok(p.bodies[1].show.k > .9); p.men[1].act = act('trap', .03, .26); p.step(9); assert.ok(p.bodies[1].show.k < .01); });
test('the beaten man leans the way he was hit', () => { const p = pitch(); p.men[1].z = 1; p.men[3].x = 0; p.step(2); p.tell({ name: 'crunch', id: 1, on: 3 }); p.step(4); assert.ok(p.bodies[3].effort.r.x < -.1); assert.ok(p.bodies[1].effort.r.x < 0); });
test('how a goal was scored decides the party', () => {
  const seen = how => { const s = new Set(); for (let n = 0; n < 6; n++) { const p = pitch(); p.bodies.forEach(b => { b.goal.n = n; }); p.tell({ name: 'goal', how, id: 1 }); p.men[1].act = act('celebrate', .4, 3); p.men[3].act = act('dejected', .5, 3); p.step(90); s.add(p.bodies[1].act.spec.clip); assert.ok(p.bodies[3].act.free); } return [...s].join(); };
  assert.equal(seen('late'), 'kneeSlide'); assert.ok(seen('plain').split(',').length > 3); assert.ok(seen('hattrick').split(',').length > 1);
});
