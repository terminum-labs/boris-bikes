// A jump on the map that waits for East London, and a rider who goes into the pub or onto the pitch meanwhile: the jump is off, and the bike stays at the door. node tools/publate.mjs
import { play } from './game.mjs';
const run = async what => {
  const g = await play({ wait: 60000 }), r = await g.p.evaluate(async what => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), P = LDN.pieces, far = P.list[0], load = P.load.bind(P), H = LDN[what], spot = () => [LDN.bike.pos.x, LDN.bike.pos.z].map(Math.round).join(); let open;
    P.load = async (...a) => { if (a[0] !== far) return load(...a); await new Promise(r => { open = r; }); return load(...a); }; LDN.fly = null; LDN.A.land(0, 0); await wait(300); LDN.fly = null; LDN.A.land(7481, 371); await wait(300); // Canary Wharf, which only comes when open() is called
    const near = H.near; H.near = () => true; LDN.fly = null; LDN.bike.v = 0; LDN.see(); LDN.act('use'); H.near = near; for (let i = 0; i < 80 && !H.inside; i++) await wait(250); const was = spot(), waited = !!open; open?.(); for (let i = 0; i < 80 && far.state !== 'here'; i++) await wait(250); await wait(1500); return { waited, came: far.state === 'here', inside: H.inside, mode: LDN.mode, was, now: spot() }; }, what);
  const ok = r.waited && r.came && r.inside && r.mode === what && r.was === r.now && !g.errors.length; console.log(ok ? 'ok  ' : 'FAIL', `Going in (${what}) calls off a jump that still waits`, ok ? '' : JSON.stringify(r), g.errors.slice(0, 2).join()); await g.close(); return ok; };
const all = await Promise.all(['pub', 'football'].map(run)); process.exit(all.every(Boolean) ? 0 : 1);
