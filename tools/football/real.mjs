// The whole football, played in the real city through its own class. Until src/main.js knows about it, this file stands in for those hooks.
// Used by the ground-* checks.
import fs from 'node:fs'; import { play } from '../game.mjs';
export const OUT = 'work/football/real/'; fs.mkdirSync(OUT, { recursive: true });
export const PHONE = { w: 390, h: 844, touch: true, dpr: 2 };

export async function football(o = {}) {
  const g = await play({ w: 1280, h: 800, ...o });
  await g.p.evaluate(async night => {
    const L = window.LDN; if (night) { L.ui.saved.time = 'night'; L.A.weather(); }
    const { Football } = await import('/src/polystation/football/index.js'), { SITE } = await import('/src/polystation/football/ground/site.js');
    L.shot(51.51, -.1, 10, 0); L.camera.position.set(SITE.gate.x, 2, SITE.gate.z); L.bike.place(SITE.gate.x, SITE.gate.z, 0);
    const F = window.FB = new Football({ scene: L.scene, camera: L.camera, renderer: L.renderer, finish: L.finish, bike: L.bike, ui: L.ui, sound: L.sound, sky: L.sky, root: document.getElementById('ui'), streets: L.streets, props: L.props });
    let was = performance.now(); window.FT = []; window.FS = [];
    // our frame runs just before the game's own, as it will from src/main.js
    const ask = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => ask(f.name === 'tick' ? now => { ours(now); f(now); } : f);
    const ours = now => { const raw = now - was; was = now; FT.push(raw); const t = performance.now(); const dt = Math.min(.05, raw / 1000); F.sim(dt); F.draw(); F.idle(dt); FS.push(performance.now() - t); };
  }, !!o.night);
  g.ready = async () => { const t = Date.now(); const ok = await g.p.evaluate(() => FB.ready().then(r => !!r)); console.log('pitch ready', ok, Date.now() - t, 'ms'); return ok; };
  g.enter = async () => { await g.p.evaluate(() => FB.enter()); await g.p.waitForTimeout(500); };
  g.snap = n => g.p.screenshot({ path: `${OUT}${n}.png` });
  g.tell = () => g.p.evaluate(() => { const s = FB.match.state; return { screen: FB.screen, phase: s.phase, clock: +s.clock.toFixed(1), score: s.score, me: s.controlled, ball: [s.ball.x, s.ball.y, s.ball.z].map(v => +v.toFixed(2)), owner: s.ball.owner }; });
  return g;
}
