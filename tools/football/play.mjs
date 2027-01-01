// Plays the football as a visitor would: finds it on the map, rides to the gate, plays with the keyboard, pauses, leaves and rides away.
// node tools/football/play.mjs   (SITE=dist plays the built copy)
import fs from 'node:fs'; import { play } from '../game.mjs';
const OUT = 'work/football/play/'; fs.mkdirSync(OUT, { recursive: true });
const g = await play({ w: 1280, h: 800 }), p = g.p, wait = ms => p.waitForTimeout(ms), snap = n => p.screenshot({ path: `${OUT}${n}.png` }); let bad = 0;
const check = (what, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what, more); };
const at = () => p.evaluate(() => ({ mode: LDN.mode, x: LDN.bike.pos.x, z: LDN.bike.pos.z, v: LDN.bike.v, far: LDN.football.far(LDN.bike.pos.x, LDN.bike.pos.z), hint: LDN.ui.h0 }));

await wait(1500); await p.keyboard.press('KeyM'); await wait(2500);
const marker = p.locator('button.pitch'); check('marker on the map', await marker.count() === 1); await snap('map'); await p.evaluate(() => document.querySelector('button.pitch').click()); await wait(4500);
let a = await at(); check('landed near the pitch', a.far < 60 && a.mode === 'ride', JSON.stringify(a)); await snap('street');
// ride to the gate: hold W and steer towards it
await p.evaluate(() => { const L = LDN, F = L.football, d = F.door; window.pilot = setInterval(() => { const b = L.bike, gx = d.x + d.nx * 1.5, gz = d.z + d.nz * 1.5, far = Math.hypot(gx - b.pos.x, gz - b.pos.z), want = Math.atan2(gx - b.pos.x, -(gz - b.pos.z)), e = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)); L.K.right = e > .08; L.K.left = e < -.08; L.K.go = far > 3.5 && b.v < 3.5; L.K.brake = far < 3.5 && b.v > .5; }, 30); });
for (let i = 0; i < 40 && (a = await at(), a.far > 4.5); i++) await wait(500);
await p.evaluate(() => { clearInterval(pilot); for (const k in LDN.K) LDN.K[k] = false; }); await wait(900); a = await at(); check('rode to the gate', a.far < 7, JSON.stringify(a)); check('is told to press E', /five-a-side/.test(a.hint || ''), a.hint); await snap('gate');
await p.keyboard.press('KeyE'); await wait(2500); check('inside', (await at()).mode === 'football'); await snap('setup');
await p.keyboard.press('Enter'); await wait(400); let s = await p.evaluate(() => LDN.football.screen);
for (let i = 0; i < 6 && s !== 'play'; i++) { await p.keyboard.press(i % 2 ? 'Enter' : 'ArrowDown'); await wait(250); s = await p.evaluate(() => LDN.football.screen); } check('kicked off with the keyboard', s === 'play', s);
await wait(1800); await p.keyboard.down('KeyD'); await p.keyboard.down('ShiftLeft'); let ran = [];
for (let i = 0; i < 6 && !(ran[0] > .5); i++) { // control may pass to another man, so a run only counts while it is the same one
  await wait(300); const who = () => p.evaluate(() => { const s = LDN.football.match.state, q = s.players[s.controlled]; return [s.controlled, q.x, q.act?.name ?? '']; });
  const m0 = await who(); await wait(350); const m1 = await who(); if (m0[0] === m1[0]) ran = [m1[1] - m0[1], m0, m1];
}
await p.keyboard.up('KeyD'); await p.keyboard.up('ShiftLeft'); check('D runs to the right of the picture', ran[0] > .5, JSON.stringify(ran)); await snap('play');
await p.keyboard.press('Escape'); await wait(300); const c0 = await p.evaluate(() => [LDN.football.screen, LDN.football.match.state.clock]); await wait(700); const c1 = await p.evaluate(() => LDN.football.match.state.clock); check('Esc pauses the match only', c0[0] === 'pause' && c0[1] === c1 && (await at()).mode === 'football'); await snap('pause');
await p.keyboard.press('Escape'); await wait(300); check('Esc again goes on', await p.evaluate(() => LDN.football.screen) === 'play'); await p.keyboard.press('KeyM'); await wait(200); check('M does not open the map in a match', (await at()).mode === 'football');
await p.evaluate(() => LDN.pub.drunk.set?.(4)); await wait(2500); await snap('drunk'); check('drunk, still in the match', (await at()).mode === 'football'); await p.evaluate(() => LDN.pub.drunk.set?.(0));
// a goal just before would be cheered and replayed first, so full time is asked for in open play, and waited for
const until = (f) => p.waitForFunction(f, null, { timeout: 30000 }).catch(() => {});
await until(() => { const F = LDN.football, s = F.match.state; if (F.screen !== 'play' || s.phase !== 'play') return false; s.score[0] = s.score[1] + 2; s.clock = .3; return true; });
await until(() => LDN.football.screen === 'over'); await wait(500); check('full time', await p.evaluate(() => LDN.football.screen) === 'over'); await snap('over');
await p.evaluate(() => [...document.querySelectorAll('.fb-over button')].find(b => /bike/i.test(b.textContent)).click()); await wait(1500); a = await at(); check('back on the bike', a.mode === 'ride' && a.far < 8, JSON.stringify(a)); await snap('left');
await p.keyboard.down('KeyS'); await wait(1200); await p.keyboard.up('KeyS'); const b = await at(); check('the bike moves again', Math.hypot(b.x - a.x, b.z - a.z) > .2, JSON.stringify(b));
check('win remembered', await p.evaluate(() => JSON.parse(localStorage.getItem('polystation-football')).wins) === 1); check('nothing left behind', await p.evaluate(() => document.querySelectorAll('.fb, .fb-input').length) === 0);
check('no errors', !g.errors.length, JSON.stringify([...new Set(g.errors)].slice(0, 5))); console.log(bad ? `${bad} failed` : 'all passed'); await g.close(); process.exit(bad ? 1 : 0);
