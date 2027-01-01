// Shared by the checks of the pub (pub*.mjs): the game opened, in and out by the door, and a word for everything they all do.
import sharp from 'sharp'; import { play } from './game.mjs';
export const has = f => process.argv.includes('--' + f);
/** Pictures side by side in one file: files or buffers, so many across, each w by h. */
export async function sheet(out, pics, across, w, h) { await sharp({ create: { width: w * across, height: h * Math.ceil(pics.length / across), channels: 3, background: '#222' } }).composite(await Promise.all(pics.map(async (q, i) => ({ input: await sharp(q).resize(w, h, { fit: 'contain', background: '#222' }).toBuffer(), left: i % across * w, top: Math.floor(i / across) * h })))).toFile(out); console.log(out); }
export async function pub({ touch = has('touch'), ...size } = {}) {
  const g = await play(touch ? { w: 390, h: 844, dpr: 2, touch: true } : { w: 1280, h: 800, ...size }), { p } = g, js = (f, a) => p.evaluate(f, a), w = ms => p.waitForTimeout(ms), cdp = await p.context().newCDPSession(p); let bad = 0;
  await js(() => { LDN.A.traffic(0); LDN.ride(); });
  const until = (f, a, timeout = 25000) => p.waitForFunction(f, a, { timeout, polling: 'raf' }).then(() => true, () => false);
  const door = () => js(() => { const d = LDN.pub.door; LDN.ride(); LDN.bike.place(d.x + d.nx * 3.2, d.z + d.nz * 3.2, Math.atan2(-d.nx, d.nz)); });
  return { g, p, js, w, until, door, touch,
    pic: n => p.screenshot({ path: `work/${n}.png` }),
    /** f: a value, or something to work out in the page. */
    async ck(what, f, a) { const v = typeof f === 'function' ? await js(f, a) : f; if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what); return v; },
    /** Straight in, with so many pints, on a Thursday or not. */
    async enter({ pints = 0, thursday = false } = {}) { await until(() => !LDN.pub.wake.on); /* a ride with drink in you can end against a wall: up again first */ await door(); await js(([n, t]) => { history.replaceState(null, '', '?ride&thursday=' + (t ? 1 : 0)); LDN.pub.drunk.set(n); LDN.pub.enter(); }, [pints, thursday]); const ok = await until(() => LDN.pub.inside && !LDN.pub.busy); await w(500); return ok; },
    /** Stand somewhere in the pub, looking so many degrees round. The first is the place to order. */
    at: (x = -.3, z = -2.6, yaw = -90, pitch = 0) => js(([x, z, y, pitch]) => { Object.assign(LDN.pub.at, { x, z, yaw: y * Math.PI / 180, pitch, v: 0, s: 0 }); }, [x, z, yaw, pitch]),
    use: () => touch ? p.tap('.pubpads .go') : p.keyboard.press('e'), pick: n => touch ? p.tap(`.pubmenu button:nth-child(${n})`) : p.keyboard.press(String(n)), out: () => touch ? p.tap('.pubpads button:last-child') : p.keyboard.press('q'),
    /** Fingers on the glass: touchStart, touchMove or touchEnd, and where. */
    finger: (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }),
    async done() { if (g.errors.length) { bad++; console.log('ERRORS', [...new Set(g.errors)].slice(0, 6)); } await g.close(); process.exit(bad ? 1 : 0); } };
}
