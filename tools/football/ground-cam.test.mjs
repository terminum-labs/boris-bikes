// The camera in numbers: same at any frame rate, no jitter, both men and the ball in the picture, never through the cage, and what a replay shows. node --test tools/football/ground-cam.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { createCam } from '../../src/polystation/football/ground/camera.js'; import { createMatch } from '../../src/polystation/football/sim/index.js';
import { createJuice } from '../../src/polystation/football/juice.js'; import { Tape, viewOf } from '../../src/polystation/football/tape.js';
import { mock } from './ground-mock.js'; import { makeBot } from './bot.mjs';

const place = new THREE.Group(), v = new THREE.Vector3(), PHONE = 390 / 844;
const lens = aspect => new THREE.PerspectiveCamera(30, aspect, .1, 500);
const on = (c, x, y, z, most = .97) => { v.set(x, y, z).project(c); return Math.abs(v.x) < most && Math.abs(v.y) < most && v.z < 1; };
const mateOf = (s, p) => { let m, d = 1e9; for (const q of s.players) if (q !== p && q.team === p.team && !q.keeper) { const e = Math.hypot(q.x - p.x, q.z - p.z); if (e < d) { d = e; m = q; } } return m; };
function run(aspect, hz, secs, each, mode = 'play') { const cam = createCam({ aspect }), c = lens(aspect); for (let i = 0; i <= secs * hz; i++) { const s = mock(i / hz); cam.update(i ? 1 / hz : 0, s, { mode }); cam.apply(c, place); c.updateMatrixWorld(); each?.(cam, c, s, i / hz); } return cam; }

for (const [name, aspect] of [['laptop', 1.6], ['phone', PHONE], ['phone on its side', 844 / 390]]) test(name, () => {
  const a = run(aspect, 30, 20), b = run(aspect, 60, 20), d = run(aspect, 144, 20); assert.ok(a.pos.distanceTo(b.pos) < .06, '30 against 60: ' + a.pos.distanceTo(b.pos)); assert.ok(d.pos.distanceTo(b.pos) < .04, '144 against 60: ' + d.pos.distanceTo(b.pos));
  let n = 0, ball = 0, man = 0, mate = 0, low = 99;
  run(aspect, 60, 60, (cam, c, s) => { const p = s.players[s.controlled]; if (Math.abs(p.x - s.ball.x) > 11) return; /* the pretend match sometimes leaves your man half a pitch behind, the real one switches */ n++; ball += on(c, s.ball.x, s.ball.y, s.ball.z); man += on(c, p.x, .9, p.z); const m = mateOf(s, p); mate += on(c, m.x, .9, m.z); low = Math.min(low, cam.pos.z); });
  if (aspect > 1) assert.ok(ball / n > .99 && man / n > .95 && mate / n > .95); /* on a phone only the real match counts, below: this pretend one hands you men half a pitch apart */ assert.ok(low > 12);
});

/** Plays real matches the way index.js does: holds, slow motion, mood, and the replay of every goal. each(cam, lens, view, what), what: 'play' | 'goal' | 'replay' */
function matches(aspect, seeds, seconds, each) {
  const cam = createCam({ aspect, calm: false }), c = lens(aspect), dt = 1 / 60;
  for (const seed of seeds) {
    const m = createMatch({ side: seed % 2, level: 'normal', seed, seconds }), bot = makeBot(seed % 2), juice = createJuice(), view = viewOf(m.state), tape = new Tape(360, view.players.length); tape.write(m.state); view.mood = juice.mood;
    let still = 0, slow = 0, of = 1, to = 1, owed = 0, heard = [], since = 0, goalAt = -1, joy = 0, guard = 0;
    const show = (mode, opts = {}) => { cam.update(dt, view, { mode, ...opts }); cam.apply(c, place); c.updateMatrixWorld(); each(cam, c, view, mode, opts.tape); };
    const hear = secs => { const events = m.drain(); for (const e of events) { cam.on(e); heard.push({ at: tape.head, e }); if (e.type === 'goal') { goalAt = tape.head; joy = 0; } } for (const o of juice.step(secs, events, m.state)) { if (o.hold) still = o.hold; if (o.slow) { slow = of = o.slow; to = o.pace; } cam.moment(o); } };
    while (m.state.phase !== 'over' && guard++ < 60 * 600) {
      let pace = 1; if (still > 0) { still -= dt; pace = 0; } else if (slow > 0) { slow -= dt; const k = Math.min(1, Math.max(0, 1 - slow / (of * .4))); pace = to + (1 - to) * k * k * (3 - 2 * k); }
      for (owed += pace; owed >= 1; owed--) { m.step(bot(m.state)); tape.write(m.state); if (m.state.phase === 'kickoff') since = tape.head; hear(dt); }
      tape.read(tape.head, view); for (const k of ['phase', 'phaseT', 'clock', 'score', 'side', 'controlled', 'charge', 'scorers']) view[k] = m.state[k];
      show(m.state.phase === 'goal' ? 'goal' : 'play');
      if (goalAt >= 0 && (joy += dt) > 2.4) {
        const goal = goalAt, strike = heard.findLast(h => h.e.type === 'kick' && h.at <= goal)?.at ?? goal, from = Math.max(tape.oldest, since, Math.min(goal - 168, strike - 36)), end = Math.min(tape.head, goal + 33), t = { from, to: end, at: from, strike, goal, seconds: 0, read: (at, w) => tape.read(at, w) };
        const off = (at, q, a, b) => { const s = (at - q) / 60; return s < -a ? -a - s : s > b ? s - b : 0; }, speed = at => { const k = Math.min(1, Math.min(off(at, strike, .1, .16), off(at, goal, .12, .2)) / .16); return .24 + .61 * k * k * (3 - 2 * k); };
        for (let rest = 0; rest < .31; rest += t.at >= end ? dt : 0) { tape.read(t.at, view); view.charge = null; show('replay', { tape: t }); t.at = Math.min(end, t.at + speed(t.at)); }
        goalAt = -1; m.skip(); tape.write(m.state); tape.write(m.state); since = tape.head; owed = still = slow = 0; hear(0);
      }
    }
  }
  return cam;
}

for (const [name, aspect] of [['laptop', 1.6], ['phone', PHONE]]) test('real matches, everything on: ' + name, () => {
  let n = 0, ball = 0, man = 0, mate = 0, turned = 0, shook = 0, w0, p0; const q0 = new THREE.Quaternion(), M = new THREE.Matrix4(), push = [], looks = {}, replays = []; let r = null, near = 99, lost = 0, frames = 0, walls = 0, hid = 0, seenHim = 0, joys = 0;
  matches(aspect, [1, 2, 3, 4, 5, 6], 90, (cam, c, s, what, tape) => {
    if (what === 'replay') {
      if (r?.tape !== tape) replays.push(r = { tape, cuts: [] }); if (cam.cut) r.cuts.push([cam.angle, tape.at]); frames++; looks[cam.angle] = (looks[cam.angle] || 0) + 1; const B = s.ball, P = cam.pos; if (!on(c, B.x, B.y, B.z, .92)) lost++; const dx = B.x - P.x, dz = B.z - P.z, len = Math.hypot(dx, dz); if (s.players.some(p => { const u = ((p.x - P.x) * dx + (p.z - P.z) * dz) / len; return u > 0 && u < len - .4 && Math.abs((p.x - P.x) * dz - (p.z - P.z) * dx) / len < .3 && P.y + (B.y - P.y) * u / len < 1.8; })) hid++;
      for (const p of s.players) if (P.y < 1.95) near = Math.min(near, Math.hypot(P.x - p.x, P.z - p.z)); const outside = Math.abs(P.x) > 16.4; if (Math.abs(P.z) > 9.5 || P.x > 17 || P.x < -18 || (!outside && Math.abs(P.x) > 14.5)) walls++; return;
    }
    if (what === 'goal') { const g = s.players[s.scorers.at(-1).id], P = cam.pos, dx = g.x - P.x, dz = g.z - P.z, len = Math.hypot(dx, dz); if (len < 9) { joys++; seenHim += on(c, g.x, 1.2, g.z) && !s.players.some(p => { const u = ((p.x - P.x) * dx + (p.z - P.z) * dz) / len; return p !== g && u > 0 && u < len - .5 && Math.abs((p.x - P.x) * dz - (p.z - P.z) * dx) / len < .4; }); } }
    if (what !== 'play' || s.phase === 'kickoff') { p0 = w0 = null; return; }
    const p = s.players[s.controlled], m = mateOf(s, p), B = s.ball; n++; ball += on(c, B.x, B.y, B.z, .98); man += on(c, p.x, .9, p.z, .98); mate += on(c, m.x, .9, m.z, .98); assert.equal(cam.yaw, -Math.PI / 2); turned = Math.max(turned, Math.abs(cam.aim.x - cam.pos.x));
    M.lookAt(cam.pos, cam.aim, c.up); q0.setFromRotationMatrix(M); shook = Math.max(shook, q0.angleTo(c.quaternion) * 57.3); const w = p0 && cam.pos.clone().sub(p0); if (w && w0) push.push(w.clone().sub(w0).length() * 3600); w0 = w; p0 = cam.pos.clone();
  });
  push.sort((a, b) => a - b); const seen = [ball, man, mate].map(k => +(k / n).toFixed(3)), cuts = replays.map(q => q.cuts.map(k => k[0]).join('>'));
  console.log(name, n, 'ball, player, mate', seen.join(' '), '| turn with bank', shook.toFixed(2), '| push 95%', push[push.length * .95 | 0].toFixed(1), 'worst', push.at(-1).toFixed(1), '| replays', replays.length, 'nearest', near.toFixed(2), 'scorer clear', (seenHim / joys).toFixed(2), 'ball hidden', (hid / frames).toFixed(3), 'ball lost', (lost / frames).toFixed(4), 'frames', JSON.stringify(looks), '\n', cuts.join('  '));
  assert.ok(seen.every(k => k > .95), 'in the picture'); assert.ok(turned < 1e-6, 'never turns sideways'); assert.ok(shook < 1.1 + 1.7 + .1, 'shake and bank');
  assert.ok(replays.length > 5); assert.ok(replays.every(q => q.cuts.length >= 2), 'two angles'); assert.ok(replays.every(q => q.cuts[1][1] < q.tape.strike || q.cuts[0][0].startsWith('boot')), 'cuts before the strike'); assert.ok(near > .7, 'nobody in the lens'); assert.equal(walls, 0); assert.ok(lost / frames < .01 && hid / frames < .15, 'ball in the replay'); assert.ok(seenHim / joys > .8, 'scorer in the clear'); assert.ok(cuts.every((q, i) => q !== cuts[i - 1]), 'not the same replay twice running');
});

const HIT = { name: 'thunder', size: 1, mine: true, team: 0, x: 3, y: .2, z: 0, vx: 24, vy: 2, vz: 3, hold: .085, slow: 0 };
const POST = { name: 'post', size: 1, mine: true, team: 0, x: 15, y: 1, z: 1.8, hold: .09, slow: .3 };
test('a hard shot kicks, punches and settles, the same at any frame rate', () => {
  const go = hz => { const cam = createCam({ calm: false }), c = lens(1.6), s = mock(3), far = [], zoom = []; cam.update(0, s, { mode: 'play' }); cam.moment(HIT); for (let i = 1; i <= hz * 2; i++) { cam.update(1 / hz, s, { mode: 'play' }); cam.apply(c, place); if (i % (hz / 30) === 0) { far.push(c.position.x - cam.pos.x); zoom.push(c.fov / cam.fov); } } return { far, zoom }; }, a = go(30), b = go(120);
  assert.ok(Math.max(...b.far) > .7 && Math.min(...b.far) < -.05, 'along the shot, then back past it'); assert.ok(Math.min(...b.zoom) < .93 && Math.max(...b.zoom) > 1.005); assert.ok(Math.abs(b.far.at(-1)) < .01 && Math.abs(b.zoom.at(-1) - 1) < .001); b.zoom.forEach((k, i) => assert.ok(Math.abs(k - a.zoom[i]) < 1e-5));
});
test('shake stays under 1.1 degrees, and there is none with reduced motion', () => {
  for (const calm of [false, true]) { const cam = createCam({ calm }), c = lens(1.6), s = mock(3), q = new THREE.Quaternion(), M = new THREE.Matrix4(); s.players.forEach(p => { p.vx = 0; }); let most = 0; cam.update(0, s, { mode: 'play' }); for (let i = 0; i < 240; i++) { if (i % 40 === 0) cam.moment(i % 80 ? HIT : POST); cam.update(1 / 60, s, { mode: 'play' }); cam.apply(c, place); M.lookAt(cam.pos, cam.aim, c.up); most = Math.max(most, q.setFromRotationMatrix(M).angleTo(c.quaternion) * 57.3); if (calm) assert.ok(c.position.distanceTo(cam.pos) < 1e-9 && Math.abs(c.fov - cam.fov) < 1e-3); } console.log(calm ? 'calm' : 'shake', most.toFixed(2)); assert.ok(calm ? most < .01 : most > .6 && most < 1.12); }
});
test('slow motion pushes in and out without a cut', () => {
  const cam = createCam({ calm: false }), s = mock(3); for (let i = 0; i < 300; i++) cam.update(i && 1 / 60, s, { mode: 'play' }); const p0 = cam.pos.clone(), last = cam.pos.clone(); let near = 0, step = 0; cam.moment({ name: 'nutmeg', size: 1, mine: true, x: s.ball.x, y: 0, z: s.ball.z, hold: .04, slow: .42 });
  for (let i = 0; i < 180; i++) { cam.update(1 / 60, s, { mode: 'play' }); near = Math.max(near, p0.distanceTo(cam.pos)); step = Math.max(step, last.distanceTo(cam.pos)); last.copy(cam.pos); assert.ok(!cam.cut); } assert.ok(near > 3 && step < .9, `${near} ${step}`); assert.ok(p0.distanceTo(cam.pos) < .3);
});
test('other shots keep out of the walls', () => { for (const mode of ['goal', 'replay', 'over', 'intro']) for (const aspect of [1.6, .46]) { const cam = createCam({ aspect }); cam.on({ type: 'goal', x: 15 }); cam.update(0, mock(0), { mode: 'play' }); for (let i = 0; i < 480; i++) { cam.update(1 / 60, mock(i / 60), { mode }); const { x, y, z } = cam.pos; if (y < 4.6 && y > 0) for (const [p, w] of [[Math.abs(x), 15], [-z, 10]]) assert.ok(Math.abs(p - w) > .15 || (p === Math.abs(x) && Math.abs(z) > 10.5), `${mode} ${x} ${y} ${z}`); assert.ok([x, y, z].every(Number.isFinite)); } } });
test('stands still while time stands still', () => { const cam = createCam({}); cam.update(0, mock(3), { mode: 'play' }); const p = cam.pos.clone(); for (let i = 0; i < 9; i++) cam.update(0, mock(3), { mode: 'play' }); assert.ok(p.distanceTo(cam.pos) < 1e-9); });
