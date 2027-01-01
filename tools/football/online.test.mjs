// Two people on two computers, with a poor line between them, and the server's referee (world/football.mjs). No sockets: time and the line are pretend.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Football } from '../../world/football.mjs';
import { Duel } from '../../src/polystation/football/net/duel.js';
import { pack, unpack, held, also, writeUp, readUp, writeDown, readDown, fingerprint, toText, fromText, STILL, AWAY } from '../../src/polystation/football/net/wire.js';
import { makeRandom } from '../../src/polystation/football/sim/random.js';
import { createMatch } from '../../src/polystation/football/sim/index.js';
import { makeBot } from './bot.mjs';

/** ms: how long a message takes one way. jitter: ms more at worst. Messages never overtake each other, as on a real line. */
function game({ ms = 40, jitter = 15, fps = 60, seed = 3 } = {}) {
  const random = makeRandom(seed), wires = []; let now = 1000; performance.now = () => now; const riders = [], football = new Football((r, m) => r.to(JSON.stringify(m)), () => riders); football.timer = 1;
  const wire = take => { let last = 0; const w = { cut: false, put(m) { if (w.cut) return; last = Math.max(last, now + ms + random() * jitter); wires.push({ at: last, go: () => { if (!w.cut) take(m); } }); } }; return w; };
  function rider(name) {
    const down = wire(m => typeof m === 'string' ? p.told(JSON.parse(m)) : p.duel?.hear(m)), up = wire(m => typeof m === 'string' ? football.hear(r, JSON.parse(m), now) : football.bytes(r, Buffer.from(m), now));
    let r; const line = () => r = { id: name, code: name, name, to: m => down.put(m), ws: { readyState: 1, bufferedAmount: 0, send: b => down.put(b), close: (c, why) => { throw new Error(why); } } };
    const p = { name, up, down, get r() { return r; }, news: [], events: [], bot: null, idle: false, jumps: [], say: m => up.put(JSON.stringify({ t: 'pitch', ...m })), cut() { up.cut = down.cut = true; football.drop(r); riders.splice(riders.indexOf(r), 1); }, back() { up.cut = down.cut = false; riders.push(line()); football.hello(r); },
      told(m) { p.news.push(m); if (m.go && !(m.go.back && p.duel)) { p.bot = makeBot(m.go.side); p.duel = new Duel({ side: m.go.side, seed: m.go.seed, send: b => up.put(b), ask: () => p.say({ do: 'whole' }) }); } if (m.whole) p.duel.repair(m.whole); },
      frame(dt) { if (!p.duel || p.idle) return; const d = p.duel, s = d.state, n = d.redone; d.play(dt, () => ({ ...p.bot(s) }), e => p.events.push(...e)); if (d.redone !== n) p.jumps.push(...d.nudge.players.map(q => Math.hypot(q.x, q.z))); } };
    line(); riders.push(r); return p;
  }
  const a = rider('ann'), b = rider('bob'); let tick = 0;
  function run(secs, each) { for (const end = now + secs * 1000; now < end;) { now += 4; wires.sort((p, q) => p.at - q.at); while (wires[0]?.at <= now) wires.shift().go(); football.tick(now); if (now >= tick) { tick = (tick || now) + 1000 / fps; a.frame(1 / fps); b.frame(1 / fps); each?.(); } } }
  return { a, b, run, football, get room() { return [...football.rooms][0]; } };
}
const start = o => { const g = game(o); g.a.say({ do: 'wait', side: 0 }); g.run(.3); g.b.say({ do: 'wait', side: 0 }); g.run(.4); return g; };
/** Both copies of what is sure must be what the server had at that step; the server is ahead, so they are compared with each other. */
const same = (p, q) => { const known = Math.min(p.duel.known, q.duel.known); return p.duel.known === known && q.duel.known === known ? fingerprint(p.duel.sure) === fingerprint(q.duel.sure) : null; };

test('buttons survive the journey', () => {
  const i = { x: -.5, z: 1, pass: true, sprint: true, trick: { x: .2, z: -1 }, skip: true }, u = unpack(pack(i)); assert.ok(Math.abs(u.x + .5) < .01 && u.z === 1 && u.pass && u.sprint && u.skip && !u.shoot && u.trick.z === -1);
  assert.equal(unpack(AWAY), null); assert.deepEqual([unpack(STILL).x, unpack(STILL).trick], [0, null]); assert.equal(unpack(held(pack(i))).trick, null); assert.ok(unpack(held(pack(i))).skip);
  const j = unpack(also(pack({ shoot: true, trick: { x: 1, z: 0 } }), pack({ x: 1, pass: true, shoot: true }))); assert.ok(j.shoot && j.pass && j.trick.x === 1 && j.x === 1);
  assert.deepEqual(readUp(new DataView(writeUp(70000, [pack(i), STILL]))), { first: 70000, codes: [pack(i), STILL] }); assert.deepEqual(readDown(new DataView(writeDown(9, [[pack(i), AWAY]], -4, 4e9))), { first: 9, early: -4, print: 4e9, pairs: [[pack(i), AWAY]] });
  assert.equal(readUp(new DataView(new ArrayBuffer(9))), null); assert.equal(readUp(new DataView(writeUp(0, [AWAY]))), null, 'nobody can send that they are away');
});

test('a copied match goes on exactly like the first, also after a journey as text', () => {
  for (const seed of [1, 2, 3]) { const o = { seed, both: true, joy: 9 }, m = createMatch(o), n = createMatch({ ...o, side: 1 }), bots = [makeBot(0), makeBot(1)];
    const act = t => unpack(pack(bots[t]({ ...m.state, side: t, controlled: m.world.seats[t].controlled })));
    for (let i = 0; i < 6000; i++) { if (i % 97 === 0) n.put(i % 2 ? m.copy() : fromText(toText(m.copy()))); const p = i % 1500 < 200 ? null : act(0), q = act(1); m.stepBoth(p, q); n.stepBoth(p, q); assert.equal(fingerprint(m), fingerprint(n), `step ${i}`); } }
});

for (const [name, o] of [['a good line', { ms: 12, jitter: 4 }], ['a phone', { ms: 45, jitter: 30, fps: 30 }], ['across the sea', { ms: 95, jitter: 40 }]]) test(`a whole match over ${name}`, () => {
  const g = start(o), { a, b } = g; assert.deepEqual([a.duel.side, b.duel.side], [0, 1], 'who waited longest gets the side they asked for'); let compared = 0, over = 0, stuck = 0, ahead = [], late = 0, news = 0;
  g.run(330, () => { if (over) return; const s = same(a, b); if (s !== null) { compared++; assert.ok(s, 'the two computers have drifted apart'); } if (a.duel.stuck || b.duel.stuck) stuck++; ahead.push(a.duel.at - a.duel.known); if (a.duel.at > 600) { news++; if (a.duel.early.at(-1) < 0) late++; } if (a.duel.facts.phase === 'over' && !over) over = 1; });
  assert.ok(over, 'it comes to an end'); assert.ok(compared > 500); assert.equal(a.duel.repaired + b.duel.repaired, 0); assert.equal(stuck, 0); assert.deepEqual(a.duel.facts.score, b.duel.facts.score);
  for (const p of [a, b]) { const n = t => p.events.filter(e => e.type === t).length; assert.equal(n('goal'), p.duel.facts.score[0] + p.duel.facts.score[1]); assert.equal(n('over'), 1); }
  const jumps = [...a.jumps, ...b.jumps].sort((p, q) => p - q), at = k => jumps[Math.floor(jumps.length * k)] ?? 0; ahead.sort((p, q) => p - q);
  const real = createCount(a.events), kicks = Math.abs(createCount(a.events).kick - createCount(b.events).kick) / real.kick; assert.ok(kicks < .12, `both hear about the same kicks: ${kicks}`);
  console.log(`# ${name}: ${a.duel.facts.score.join(':')}, ${ahead[ahead.length >> 1]} steps ahead (most ${ahead.at(-1)}), late ${(late / news * 100).toFixed(1)}%, redone ${a.duel.redone}, jumps 95% ${at(.95).toFixed(3)} m, 99% ${at(.99).toFixed(3)} m, kicks ${real.kick}`);
  assert.ok(late / news < .02, 'buttons reach the server in time'); assert.ok(at(.95) < (o.ms > 60 ? .7 : .35) && at(.99) < (o.ms > 60 ? 1.5 : .8), 'corrections stay small');
});
const createCount = E => E.reduce((c, e) => { c[e.type] = (c[e.type] || 0) + 1; return c; }, {});

test('somebody whose line drops is played for by the computer, and carries on when they are back', () => {
  const g = start(), { a, b } = g; g.run(12); b.cut(); g.run(3); assert.ok(a.duel.away, 'ann is told'); const at = a.duel.known; g.run(5); assert.ok(a.duel.known > at + 280, 'the match goes on for ann');
  b.back(); g.run(3); assert.ok(!a.duel.away); let ok = 0; g.run(10, () => { const s = same(a, b); if (s !== null) { ok++; assert.ok(s); } }); assert.ok(ok > 50); assert.ok(!b.duel.stuck);
});

test('somebody who leaves for good', () => {
  const g = start(), { a, b } = g; g.run(5); b.say({ do: 'stop' }); g.run(1); assert.ok(a.news.some(m => m.gone)); const at = a.duel.known; g.run(5); assert.ok(a.duel.known > at + 280 && a.duel.away); a.say({ do: 'stop' }); g.run(1); assert.equal(g.football.rooms.size, 0);
});

test('a hidden tab is played for, and picks up where the match is', () => {
  const g = start(), { a, b } = g; g.run(10); b.idle = true; g.run(20); assert.ok(a.duel.away); b.idle = false; g.run(4); assert.ok(!a.duel.away); assert.ok(b.duel.at >= b.duel.known && b.duel.at - b.duel.known < 45, `${b.duel.at} ${b.duel.known}`);
});

test('waiting, and playing again', () => {
  const g = game(), { a, b } = g; a.say({ do: 'wait', side: 1 }); g.run(.5); assert.equal(b.news.at(-1).wait, 'ann'); a.say({ do: 'stop' }); g.run(.5); assert.equal(b.news.at(-1).wait, 0);
  a.say({ do: 'wait', side: 1 }); g.run(.2); a.cut(); g.run(.2); assert.equal(g.football.queue.length, 0, 'nobody is paired with somebody who left'); a.back(); a.say({ do: 'wait', side: 1 }); g.run(.2); b.say({ do: 'wait', side: 1 }); g.run(.5); assert.deepEqual([a.duel.side, b.duel.side], [1, 0]);
  g.room.match.state.clock = .5; g.room.match.state.score[0] = 1; g.run(4); assert.ok(g.room.over); assert.ok(a.duel.repaired, 'a match that was changed behind its back is mended'); assert.equal(a.duel.facts.phase, 'over'); const first = a.duel; a.say({ do: 'again' }); g.run(.5); assert.ok(b.news.at(-1).again); b.say({ do: 'again' }); g.run(1); assert.notEqual(a.duel, first); assert.equal(a.duel.state.score[0], 0); g.run(5); assert.ok(same(a, b) !== false);
});
