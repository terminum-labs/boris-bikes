// Drinks in the pub for real: orders, watches the pour, sips until empty. node tools/pubbar.mjs [drink 1-6] [--thursday] [--touch]
import { pub, has } from './pub.mjs';
const n = +(process.argv.find(q => /^\d$/.test(q)) || 1), thursday = has('thursday'), { js, w, ck, until, at, use, pick, enter, touch, ...t } = await pub(), pic = q => t.pic(`${touch ? 'touch' : 'bar'}${n}${thursday ? 'thu' : ''}-${q}`);
if (!await ck('Inside', await enter({ thursday }))) await t.done(); await pic('in');
await at(); await w(500); await pic('lady'); await ck('Order is offered', () => /Order/.test(LDN.ui.h0 || ''));
await use(); await w(500); await pic('menu'); await ck('The menu opens', () => LDN.pub.bar.state === 'choose'); await pick(n); await w(n < 5 ? 3300 : 900); await pic('pour'); if (n === 1) { await w(2600); await pic('settle'); } await ck('It ends up in your hand', await until(() => LDN.pub.bar.holding)); await w(700); await pic('hand');
const row = await js(() => LDN.pub.drunk.row), sips = n === 6 ? 5 : n === 5 ? 3 : 6; for (let i = 0; i < sips; i++) { await use(); await w(720); if (i === 0 || i === 3) await pic('sip' + i); await w(1150); if (i === 2) await pic('half'); }
await w(300); await ck('Finished after the right number', () => !LDN.pub.bar.state); if (n < 5) await ck('It counts as a pint', r => LDN.pub.drunk.row === r + 1 && LDN.pub.drunk.level > .9, row);
for (const [q, ...where] of [['orwell', .1, -9.35, 52, -.14], ['back', .1, -5.4, 0], ['front', -.2, -4.9, 150]]) { await at(...where); await w(600); await pic(q); }
await ck('Everybody is drawn', () => LDN.pub.people.all.length >= 8 && LDN.pub.people.all.every(q => q.b || q.lady) && !!LDN.pub.people.own1);
console.log(JSON.stringify(await js(() => new Promise(ok => { let n = 0; const t0 = performance.now(), f = t => { if (++n && t - t0 > 1500) ok({ fps: Math.round(n / (t - t0) * 1000), people: LDN.pub.people.all.length, calls: LDN.renderer.info.render.calls, tris: LDN.renderer.info.render.triangles }); else requestAnimationFrame(f); }; requestAnimationFrame(f); })))); await t.done();
