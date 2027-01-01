import test from 'node:test';
import assert from 'node:assert/strict';
import { playing, put, looseBall, run, still, scene, count } from './help.mjs';

const XS = [3, 5.5, 8, 10, 12], ZS = [-6, -3, 0, 3, 6]; // m, 25 spots in front of the goal
const PER_SPOT = 60;

// One against the keeper. Corner, power and kind vary; the stick aims like a person would.
function shotFrom(x, z, k, level) {
  const corner = k % 2 ? 1.4 : -1.4, len = Math.hypot(15 - x, corner - z), hold = 6 + (k % 3 ? 16 + (k % 5) * 4 : 4 + (k % 5) * 2);
  const { play } = scene({ 4: [x, z, Math.atan2(-z, 15 - x)], 5: [14, z * 0.12, Math.PI] }, 4, { seed: k * 31 + 7, level });
  return play(130, (i) => (i < 6 ? still : { x: (15 - x) / len * 0.4, z: (corner - z) / len * 0.4, shoot: i < hold }), ['goal', 'save']).some((e) => e.type === 'goal');
}

for (const level of ['easy', 'normal', 'hard']) {
  test(`shooting grid, ${level}: no spot always or never scores`, (t) => {
    let all = 0; const rows = [];
    for (const x of XS) {
      rows.push(`${15 - x} m out: ` + ZS.map((z) => { let g = 0; for (let k = 0; k < PER_SPOT; k++) if (shotFrom(x, z, k, level)) g++; all += g; assert.ok(g > 0 && g < PER_SPOT, `${level} from ${x},${z}: ${g} of ${PER_SPOT}`); return String(Math.round(100 * g / PER_SPOT)).padStart(3); }).join(' '));
    }
    t.diagnostic(`${level} ${(100 * all / (PER_SPOT * 25)).toFixed(0)}% scored | ` + rows.join(' | '));
  });
}

const shotBy4 = (m) => Object.assign(m.world.shot, { on: true, id: 4, team: 0, at: m.world.time });

test('parried shots go wide of the goal, not back into the middle', (t) => {
  let n = 0, wide = 0;
  for (let k = 0; k < 400; k++) {
    const z = ((k % 9) - 4) * 0.33, { m, b, play } = scene({ 5: [13.6, 0, Math.PI] }, [6, 0.4 + (k % 4) * 0.3, z * 0.2, 23, 1.5, z * 2.2], { seed: k + 1 }); shotBy4(m);
    if (play(40, still, ['save', 'goal']).find((e) => e.type === 'save')?.kind !== 'parry') continue;
    play(30, still); n++; if (Math.abs(b.z) > 2.2) wide++;
  }
  t.diagnostic(`${wide} of ${n} parries ended wide of the posts after half a second`);
  assert.ok(n > 40 && wide / n > 0.9, `${wide} of ${n}`);
});

test('keepers catch soft balls, hold them, and throw within two seconds to a teammate', () => {
  const ok = count(30, (seed) => {
    const m = playing({ seed, auto: true }), thrown = (e) => e.some((x) => x.kind === 'throw'); put(m, 5, 14, 0, Math.PI); looseBall(m, 10, 0.11, 0.3, 7); m.world.lastTeam = 0; let held = 0;
    if (!thrown(run(m, 300, null, thrown, () => { if (m.state.ball.held) held++; }))) return false;
    assert.ok(held / 60 < 2.1, `held ${held / 60}`); return run(m, 150, null, (e) => e.some((x) => x.type === 'trap')).some((e) => e.type === 'trap' && e.id > 5);
  });
  assert.ok(ok >= 24, `${ok} of 30`);
});

test('a keeper does not move for a shot before his reaction time', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { m, men, play } = scene({ 5: [14, 0, Math.PI] }, [4, 0.4, 0, 20, 1, 3], { seed, level: 'hard' }); shotBy4(m); play(9, still, null, () => assert.equal(men[5].act, null));
  }
});
