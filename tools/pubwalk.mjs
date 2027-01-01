// Plays the pub for real: rides to the door, goes in with E, walks with the keys, leaves. node tools/pubwalk.mjs [--touch] [--nophotos: none of the scanned materials arrive]
import { pub, has } from './pub.mjs';
const { p, js, w, ck, until, door, touch, finger, out, ...t } = await pub(), pic = n => t.pic(`walk-${touch ? 'touch-' : ''}${n}`), hold = async (k, ms) => { await p.keyboard.down(k); await w(ms); await p.keyboard.up(k); await w(250); };
let kept = 0; if (has('nophotos')) await p.context().route(/pub-pbr/, r => { kept++; return r.fulfill({ status: 404 }); });
await door(); await w(1500); await pic('door'); await ck('The door is offered', () => /Dog and Duck/.test(LDN.ui.h0 || ''));
if (touch) await p.tap('.hint'); else await p.keyboard.press('e'); await until(() => LDN.pub.inside && !LDN.pub.busy); await w(700); await pic('in'); await ck('Inside', () => LDN.mode === 'pub');
const was = await js(() => ({ ...LDN.pub.at })), moved = (far, a = was) => js(([a, far]) => Math.hypot(LDN.pub.at.x - a.x, LDN.pub.at.z - a.z) > far, [a, far]), yaw = () => js(() => LDN.pub.at.yaw);
if (touch) {
  await finger('touchStart', [190, 420]); await w(1500); await ck('Holding walks', await moved(.8)); await finger('touchMove', [270, 420]); await w(500); await ck('Sliding turns', await yaw() > was.yaw + .3); await finger('touchEnd'); await w(300); await pic('turned');
} else {
  await hold('w', 2500); await pic('mid'); await ck('W walks', await moved(1.5)); await hold('w', 6000); await pic('far'); await ck('Never through a wall', () => LDN.pub.free(LDN.pub.at.x, LDN.pub.at.z));
  const y0 = await yaw(); await p.mouse.move(600, 400); await p.mouse.down(); await p.mouse.move(800, 400, { steps: 5 }); await p.mouse.up(); await ck('Dragging looks round', await yaw() > y0 + .3); await hold('ArrowLeft', 500); await ck('Arrows turn', await yaw() < y0 + .4);
  for (const [mode, what] of [['pause', 'Pause opens'], ['pub', 'Back in the pub after the menu']]) { await p.keyboard.press('Escape'); await w(300); await ck(what, m => LDN.mode === m, mode); }
  await ck('Bar, back room and door can all be reached', () => { const P = LDN.pub, { spawn, bar, spots, exit } = P.room, S = .1, seen = new Set(), Q = [[Math.round(spawn.x / S), Math.round(spawn.z / S)]]; for (const [a, b] of Q) { const k = a + ',' + b; if (seen.has(k) || !P.free(a * S, b * S)) continue; seen.add(k); Q.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); } return [bar, spots.orwell, exit].every(o => [...seen].some(k => { const [a, b] = k.split(','); return Math.hypot(a * S - o.x, b * S - o.z) < 1.3; })); });
}
await out(); await w(1200); await pic('out'); await ck('Back on the bike', () => LDN.mode === 'ride' && !LDN.pub.inside);
if (has('nophotos')) { const E = t.g.errors; E.splice(0, E.length, ...E.filter(e => !/Failed to load resource/.test(e))); await ck(kept + ' materials kept away', kept > 0); } await t.done();
