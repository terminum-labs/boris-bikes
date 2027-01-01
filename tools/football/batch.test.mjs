// Whole matches, computer against computer and against a scripted person. Prints what it measured.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch } from '../../src/polystation/football/sim/index.js';
import { makeBot } from './bot.mjs';

const MATCHES = 200; // goals a match wander by 0.18 either way at this many; at 80 it was 0.3, and the limits below came and went

function batch(n, make, bot) {
  const r = { goals: [0, 0], wins: [0, 0], shots: [0, 0], target: [0, 0], passes: [0, 0], done: [0, 0], poss: [0, 0], tackles: [0, 0], golden: 0, stall: 0, flicker: 0, switches: 0 };
  let steps = 0, ms = 0;
  for (let s = 1; s <= n; s++) {
    const m = createMatch(make(s)), play = bot ? bot(s) : null, S = m.state; let last = 0, seen = 0, t = 0, from = -1, at = -99, before = -1;
    while (S.phase !== 'over') {
      const inp = play ? play(S) : null, t0 = performance.now(); m.step(inp); ms += performance.now() - t0; steps++; t++;
      if (t > 60 * 900) throw new Error(`match ${s} never ends`);
      if ((S.phase !== 'play' && S.phase !== 'golden') || m.world.touchedAt !== seen) { seen = m.world.touchedAt; last = t; }
      r.stall = Math.max(r.stall, (t - last) / 60);
      for (const e of m.drain()) if (e.type === 'switch') { r.switches++; // flicker: back to the last man within a third of a second, not by your own pass or switch press
        if (e.id === before && t - at < 20 && !(inp && inp.switch) && m.world.pass.at !== m.world.time) r.flicker++; before = from; from = e.id; at = t; }
    }
    if (S.golden) r.golden++;
    r.wins[S.score[0] > S.score[1] ? 0 : 1]++;
    for (let i = 0; i < 2; i++) { const q = S.stats[i]; r.goals[i] += S.score[i]; r.shots[i] += q.shots; r.target[i] += q.onTarget; r.passes[i] += q.passes; r.done[i] += q.passesDone; r.poss[i] += q.possession; r.tackles[i] += q.tackles; }
  }
  const per = (a) => a.map((v) => +(v / n).toFixed(1)).join('-');
  r.each = (r.goals[0] + r.goals[1]) / n; r.pass = (r.done[0] + r.done[1]) / (r.passes[0] + r.passes[1]); r.cost = ms / steps;
  r.text = `goals ${per(r.goals)} (${r.each.toFixed(2)}), wins ${r.wins.join('-')}, golden ${r.golden}/${n}, shots ${per(r.shots)}, on target ${per(r.target)}, passes ${per(r.passes)}, completion ${(100 * r.pass).toFixed(1)}%, possession ${r.poss.map((v) => Math.round(100 * v / n)).join('-')}, tackles ${per(r.tackles)}, longest untouched ${r.stall.toFixed(2)} s, step ${r.cost.toFixed(4)} ms`;
  return r;
}
const auto = (a, b) => (seed) => ({ seed, auto: true, levels: [a, b] });

test('Normal against Normal feels like a match', (t) => {
  const r = batch(MATCHES, auto('normal', 'normal')); t.diagnostic(r.text);
  assert.ok(r.each >= 3 && r.each <= 8, 'goals'); assert.ok(r.pass >= 0.65 && r.pass <= 0.85, 'passes'); assert.ok(r.stall < 5, 'stall'); assert.ok(r.cost < 0.3, 'cost');
  assert.ok(Math.min(...r.wins) / MATCHES > 0.33, 'neither end is favoured');
});

for (const [better, worse] of [['hard', 'normal'], ['normal', 'easy']]) {
  test(`${better} beats ${worse} from either end`, (t) => {
    const a = batch(MATCHES / 2, auto(better, worse)), b = batch(MATCHES / 2, auto(worse, better)); t.diagnostic(`${better} first: ${a.text}`);
    assert.ok(a.wins[0] / (MATCHES / 2) > 0.6 && b.wins[1] / (MATCHES / 2) > 0.6, `${a.wins} ${b.wins}`); assert.ok(a.goals[0] / a.goals[1] > 1.4); assert.ok(a.stall < 5 && b.stall < 5);
  });
}

test('a scripted person finds each level harder than the last', (t) => {
  const diff = [];
  for (const level of ['easy', 'normal', 'hard']) {
    const r = batch(MATCHES / 2, (seed) => ({ seed, side: 0, level }), () => makeBot(0)); t.diagnostic(`person v ${level}: ${r.text}, switches ${(r.switches / (MATCHES / 2)).toFixed(0)}, unasked there-and-back ${(r.flicker / (MATCHES / 2)).toFixed(1)}`);
    diff.push((r.goals[0] - r.goals[1]) / (MATCHES / 2)); assert.ok(r.stall < 5, `stall ${r.stall}`); assert.ok(r.cost < 0.3); assert.ok(r.goals[0] > 0);
    assert.ok(r.flicker / (MATCHES / 2) < 2, `flicker ${r.flicker}`);
  }
  assert.ok(diff[0] > diff[1] + 0.4 && diff[1] > diff[2] + 0.7, `goal difference ${diff}`); assert.ok(diff[0] > 0, 'Easy can be won');
});

test('a person who never touches the controls does not stall the match', (t) => {
  const r = batch(10, (seed) => ({ seed, side: 1, level: 'normal' }), () => () => ({ x: 0, z: 0 })); t.diagnostic(r.text); assert.ok(r.each > 0 && r.stall < 12, r.text);
});
