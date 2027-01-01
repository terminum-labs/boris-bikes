// The Dog and Duck, Soho: park at the door, step in, walk about. The room is a scene of its own, drawn instead of the street while you are inside.
import * as THREE from 'three';
import { project, clamp, damp, U } from '../../data.js';
import { L } from '../../light/chunks.js';
import { meta, DOOR } from '../../models/dog_and_duck.js';
import { Drunk } from './drunk.js';
import { Haze } from './haze.js';
import { Stop } from './stop.js';
import { Wake } from './wake.js';
import { Sway } from './sway.js';
import { Streamers } from './streamers.js';
import { Street } from './street.js';
import { Outlook } from './outlook.js';

const EYE = 1.62, BODY = .22, WALK = 1.7, HURRY = 2.7, REACH = 6.5, WAKE = 300, FADE = .28;
const XPAGE = 'https://x.com/pubclublondon'; // Pub Club
const wait = s => new Promise(r => setTimeout(r, s * 1000));

export class Pub {
  /** g = { scene, camera, renderer, finish, bike, ui, sound, sky, root, game, world, streets, traffic, props, city, life } */
  constructor(g) {
    const { root, sound, ui, bike } = this.g = g, [x, z] = project(...meta.at), [nx, nz] = DOOR.out, box = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; root.append(e); return e; }; this.door = { x: x + DOOR.x, z: z + DOOR.z, nx, nz };
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./pub.css', import.meta.url).href }));
    this.at = { x: 0, z: 0, yaw: 0, pitch: 0, v: 0, s: 0, step: 0, bob: 0 }; this.rush = { on: false }; this.inside = this.moving = false; this.onPint = []; this.clink = 2; this.t = this.shy = 0;
    this.pads = box('pads pubpads off', '<button class="go">Order</button><button>Leave</button>'); this.sayEl = box('pubsay off'); this.sayEl.setAttribute('role', 'status'); this.dark = box('pubdark', '<div class="pubsign" aria-hidden="true"><b>The Dog</b><i>and</i><b>Duck</b><span></span></div>');
    this.drunk = new Drunk(); this.haze = new Haze(g, this.drunk); this.sway = new Sway(this.drunk, sound); this.stop = new Stop(root, sound, this.drunk); this.wake = new Wake(this, g); this.streamers = new Streamers(bike, ui, sound); this.onPint.push(() => this.streamers.win()); this.outside = new Street(this, g);
    // a sip starts as the button goes down and can be held on; everything else waits for the click
    const [go, out] = this.pads.children; let sipped = false; this.go = go; out.onclick = () => this.key('back'); go.onpointerdown = e => { sipped = !!this.bar?.holding && !this.advert(); if (sipped) { go.setPointerCapture(e.pointerId); this.pressed = true; this.key('use'); } }; go.onlostpointercapture = () => this.letGo(); go.onclick = () => { if (!sipped) this.key('use'); };
    addEventListener('keydown', e => { if (e.code === 'KeyE') this.pressed = true; }, true); addEventListener('keyup', e => { if (e.code === 'KeyE') this.letGo(); }); addEventListener('blur', () => this.letGo());
  }
  /** Busy: going in or out, unlocking the bike, or lying in the road. The bike is held and the keys do nothing. */
  get busy() { return this.moving || this.stop.on || this.wake.on; }
  /** Every frame in the street, once the camera is set. on: somebody is out there on a bike. */
  outdoors(dt, on) { const { camera, finish } = this.g; this.streamers.update(dt, camera, finish.rt.height); this.outside.update(dt, camera, on); }
  /** Nobody is holding the button any more. */
  letGo() { this.pressed = false; this.bar?.letGo(); }
  /** A pint is finished. Add a listener to onPint to hear of it. */
  finished(kind) { for (const f of this.onPint) f(kind); }
  /** Before riding off: true if the test comes first. then() runs once it is passed; nothing happens if it is given up. */
  gate(then, back = 'Leave it in the dock', cancel) { if (this.passed || !(this.drunk.level > 0)) return false; if (!this.stop.on) this.stop.open({ back, cancel, pass: () => { this.passed = true; try { then(); } finally { this.passed = false; } } }); return true; }
  /** Called a few times a second while riding: fetches the room ahead of time, and says whether the door is in reach. */
  near(x, z, v) { const D = this.door, d = Math.hypot(x - D.x - D.nx * 2, z - D.z - D.nz * 2); if (d < WAKE) this.ready(); return d < REACH && Math.abs(v) < 6 && !this.busy; }
  ready() { return this.loading ??= this.load().catch(e => { console.error('pub', e); this.loading = null; return null; }); }
  /** Words from somebody in the pub, for a few seconds. */
  say(who, line, sec = 4.5) { const e = this.sayEl; e.replaceChildren(Object.assign(document.createElement('b'), { textContent: who }), document.createTextNode(line)); e.classList.remove('off'); this.saying = sec; if (who === 'The landlady') Object.assign(this.people.lady, { line, speak: this.people.t + Math.min(sec, .5 + line.length * .06) }); }
  hush() { this.saying = 0; this.sayEl.classList.add('off'); }
  /** Until the next frame; when somebody is waiting in the dark, only until the page has had a breath. */
  next() { return new Promise(r => this.rush.on || document.hidden ? setTimeout(r) : requestAnimationFrame(() => setTimeout(r))); }
  /** Until the graphics card has done all it was given. Asking it anything before that (a shader's first use does) holds the page up while the whole queue is worked off. */
  async calm(last) { if (this.rush.on && !last) return; /* nobody sees the street: let it queue */ const gl = this.g.renderer.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let i = 0; i < 40; i++) { await this.next(); if (gl.clientWaitSync(f, 0, 0) !== gl.TIMEOUT_EXPIRED) break; } gl.deleteSync(f); }
  async load() {
    const next = () => this.next(), [{ buildRoom }, { People }, { Bar }] = await Promise.all([import('./room.js'), import('./people.js'), import('./bar.js')]); await next(); const R = await buildRoom({ THREE, renderer: this.g.renderer, rush: this.rush, calm: () => this.calm() }); await next();
    this.outlook = new Outlook(this, this.g, R); await this.outlook.first(next); const P = new People(R, this.g.bike), room = R.finish(); if (!this.rush.on) await Promise.race([room, new Promise(r => { this.rush.go = r; })]); /* until it is done, or somebody presses E at the door */ [this.people] = await Promise.all([P.load(next), room]); await next();
    this.room = R; this.bar = new Bar(this); await next(); P.update(.016, { ...R.spawn, v: 0, s: 0, pitch: 0 }, { sip: 0 }); this.room = null; const hid = []; R.scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } });
    await this.first(R); await this.calm(true); this.outlook.rest(); for (const o of hid) o.visible = false; this.behind = R.openings.map((q, i) => ({ box: new THREE.Box3(new THREE.Vector3(...q), new THREE.Vector3(...q.slice(3))), seen: true, all: R.scene.children.filter(o => o.matrix.equals(R.mirrors[i])) })); return this.room = R;
  }
  /** The graphics card unpacks a picture, and finishes a shader, the first time a thing is drawn. So everything in the room is made ready and drawn once here, one thing a frame, into the picture the street is about to be drawn over. */
  async first(R) {
    const { renderer, finish, camera } = this.g, { rush } = this, L = [], T = new Set(), round = new Map(), P = [], cam = new THREE.PerspectiveCamera(66, 1.6, .08, 100), pics = o => { for (const k in o) if (k !== 'skeleton') for (const v of [o[k]].flat()) if (v?.isTexture && !v.isRenderTargetTexture && (v.image || v.source?.data)) T.add(v); }, into = f => { const t = renderer.getRenderTarget(); renderer.setRenderTarget(finish.rt); try { return f(); } finally { renderer.setRenderTarget(t); } }, draw = () => into(() => renderer.render(R.scene, cam));
    cam.position.set(R.spawn.x, EYE, R.spawn.z); cam.updateMatrixWorld(); R.scene.traverse(o => { if (!o.isMesh) return; L.push([o, o.layers.mask, o.frustumCulled]); pics(o); for (const m of [o.material].flat()) { pics(m); for (const k in m.uniforms) pics(m.uniforms[k]); } });
    for (const [o] of L) {
      // the shaders are asked for a few at a time, and are built on the card's side meanwhile
      const n = renderer.info.programs.length; P.push(into(() => renderer.compileAsync(o, camera, R.scene))); let wait = renderer.info.programs.length > n;
      // how far a figure reaches is worked out from every point of her skin: once, not again for each mirror
      if (o.isSkinnedMesh && !o.boundingSphere) { const k = o.geometry.uuid + o.skeleton.uuid; if (round.has(k)) o.boundingSphere = round.get(k).clone(); else { o.computeBoundingSphere(); round.set(k, o.boundingSphere); wait = true; } } if (wait && !rush.on) await this.next();
    }
    for (const t of T) { const d = t.image?.data?.buffer; await this.hang(t); if (d?.byteLength > 1e6 && !t.image.data) R.bin?.([d]); await this.calm(); } R.shut?.(); await Promise.all(P);
    try { for (const [o] of L) { o.layers.mask = 0; o.frustumCulled = false; } for (const [o] of L) { if (rush.on) { for (const [q] of L) q.layers.mask = 1; draw(); break; } o.layers.mask = 1; draw(); o.layers.mask = 0; await this.calm(); } } finally { for (const [o, m, f] of L) { o.layers.mask = m; o.frustumCulled = f; } }
  }
  /** Sends a picture to the graphics card, a big one in strips, one a frame: 16 MB at once is a stutter. */
  async hang(t) {
    const { renderer } = this.g, im = t.source.data, S = 256; if (!(typeof ImageBitmap === 'function' && im instanceof ImageBitmap) || t.flipY || im.width * im.height < 1e6 || renderer.properties.get(t).__version === t.version || this.rush.on) return renderer.initTexture(t);
    const mips = t.generateMipmaps, box = new THREE.Box2(), to = new THREE.Vector2(); t.source.dataReady = false; renderer.initTexture(t); t.source.dataReady = true;
    try { for (let y = 0; y < im.height; y += S) { await this.next(); t.generateMipmaps = mips && y + S >= im.height; box.min.set(0, y); box.max.set(im.width, Math.min(im.height, y + S)); renderer.copyTextureToTexture(new THREE.Texture(im), t, box, to.set(0, y)); /* a texture the card has not met: from one it knows, three.js copies the card's own, still empty, picture */ } } finally { t.generateMipmaps = mips; }
  }
  /** The room behind a mirror is only drawn while some of that mirror is in the picture. */
  glance(camera) {
    const F = this.frustum ??= new THREE.Frustum(), M = this.lens ??= new THREE.Matrix4(); F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const b of this.behind) { const s = F.intersectsBox(b.box); if (s === b.seen) continue; b.seen = s; for (const o of b.all) if (o.isMesh) o.layers.mask = s ? 1 : 0; else o.visible = s; }
  }
  /** Holds the dark until the picture runs evenly again: two quick frames in a row, half a second at the most. The first frames after a change of place can be long, when the graphics card fetches back what it had put away. */
  async steady() { let was = 0, good = 0; const t0 = performance.now(); while (good < 2 && performance.now() - t0 < 500) { const t = await new Promise(r => document.hidden ? setTimeout(() => r(performance.now()), 16) : requestAnimationFrame(r)); if (was) good = t - was < 25 ? good + 1 : 0; was = t; } }
  async enter() {
    if (this.busy || this.inside) return; this.moving = true; const { ui, sound, bike, root, finish } = this.g, touch = root.classList.contains('touch'); ui.hint(''); this.dark.classList.toggle('wait', !this.room); this.dark.classList.add('on'); sound.thud(.25); bike.v = 0;
    this.rush.on = true; this.rush.go?.(); const [R] = await Promise.all([Promise.all([this.ready(), wait(FADE * .7)]).then(async ([R]) => { if (R) /* by now it is nearly dark */ await this.outlook.survey(() => this.next(), () => this.calm(true)); return R; }), wait(FADE)]); this.rush.on = false; this.dark.classList.remove('wait'); if (!R) { this.moving = false; this.dark.classList.remove('on'); ui.toast('The pub is shut', 'It could not load. Try the door again.', '', 3000); return; }
    Object.assign(this.at, R.spawn, { pitch: 0, v: 0, s: 0 }); this.inside = true; bike.rider(false); root.classList.add('inpub'); ui.riding(false); ui.toastEl.classList.add('off'); this.pads.classList.remove('off'); this.look = finish.look; finish.look = R.look; finish.fresh = true;
    ui.hint(touch ? 'Hold anywhere to walk. Slide to turn.' : '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to walk, drag to look round, <kbd>Q</kbd> to leave', 7000); this.told = performance.now() + 7000; await this.lift();
  }
  async leave() {
    if (this.busy || !this.inside) return; this.moving = true; const { ui, sound } = this.g, ride = () => ui.riding(true); this.letGo(); ui.hint(''); this.dark.classList.add('on'); sound.thud(.25); await wait(FADE); this.out(); this.turn(); if (!this.gate(ride, 'Back into the pub', () => { ride(); this.enter(); })) ride(); await this.lift(); if (document.pointerLockElement) document.exitPointerLock();
  }
  async lift() { await wait(.05); await this.steady(); this.dark.classList.remove('on'); this.moving = false; }
  /** The bike was left nose to the door. While the screen is dark it is turned along the street, the way the traffic goes if that way is clear; hemmed in by posts or parked cars, it is wheeled out to the lane. */
  turn() {
    const { bike, streets: S } = this.g, { x, z } = bike.pos, g = S.nearest(x, z, 60, 6), CLEAR = 20; if (!g) return; const q = { x, z }; let best = -1, to = null;
    for (const [lane, k] of S.one[g.e] ? [[0, 1], [1, 1], [0, -1]] : [[0, 1], [0, -1], [1, 1], [1, -1]]) {
      const dx = g.dx * k, dz = g.dz * k, off = lane ? S.parking ? S.parking.lane(g.e, g.s, k) : S.one[g.e] ? 0 : S.w[g.e] / 4 + .6 : 0, x0 = lane ? g.x + dz * off : x, z0 = lane ? g.z - dx * off : z; q.x = x0; q.z = z0; let run = 0; while (run < CLEAR && !S.resolve(q, .42) && !S.bumpPosts(q, .3) && !S.parking?.bump(q, .3)) { q.x += dx * .4; q.z += dz * .4; run += .4; }
      if (run > best) { best = run; to = [x0, z0, Math.atan2(dx, -dz)]; } if (run >= CLEAR) break;
    }
    bike.place(...to);
  }
  /** From the room to the street, at once. */
  out() { const { finish, bike, root } = this.g; this.bar.drop(); this.hush(); this.inside = false; this.outlook.rest(); bike.rider(true); root.classList.remove('inpub'); this.letGo(); finish.look = this.look; finish.fresh = true; this.pads.classList.add('off'); }
  /** The menu opens over the pub, or closes again. */
  pause(on) { this.pads.classList.toggle('off', on); if (on) { this.letGo(); this.bar.back(); this.g.ui.hint(''); } }
  drag(dx, dy) { const a = this.at; a.yaw += dx * .0034; a.pitch = clamp(a.pitch - dy * .003, -1.2, 1.1); }
  key(k) { if (this.busy) return; if (k === 'back') return this.bar.back() || this.leave(); if (k === 'use' && this.advert()) return this.follow(); if (k === 'use' && !this.bar.use() && this.byDoor()) this.leave(); }
  /** A key as it goes down: Q to leave, and those that mean something else while you choose. Returns true when taken. */
  choose(code) {
    if (code === 'KeyQ') { this.key('back'); return true; } const B = this.bar, n = +/^Digit([1-6])$/.exec(code)?.[1], step = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[code]; if (B?.state !== 'choose') return false;
    if (step) B.move(step); else if (n || code === 'Enter' || code === 'Space') { if (n) { B.pick = n - 1; B.mark(); } B.order(); } else return false; return true;
  }
  /** Pub Club's regular or chalkboard in front of you. With a drink in hand it is offered once, so that sipping never opens the page again. */
  advert() { const B = this.bar; return !this.wake.on && (!B.state || B.state === 'hold' && !this.followed) && this.people.advert(this.at); }
  follow() { this.followed = true; window.open(XPAGE, '_blank', 'noopener'); this.say('Pub Club regular', 'See you Thursday, then.'); this.shy = 7; }
  byDoor() { const e = this.room.exit, a = this.at; return Math.hypot(a.x - e.x, a.z - e.z) < e.r; }
  /** I = { go, back, left, right, turnL, turnR, sprint, slide }: held keys, and how far a thumb has slid. */
  sim(dt, I) {
    if (!this.inside) return; const a = this.at, B = this.bar, { root, sound, ui } = this.g, held = B.steer(dt) || this.busy, top = I.sprint ? HURRY : WALK; a.yaw += (!!I.turnR - !!I.turnL) * 2.1 * dt + I.slide * 1.9 * dt;
    let f = held ? 0 : !!I.go - !!I.back, s = held ? 0 : !!I.right - !!I.left; const l = Math.hypot(f, s) || 1; if (this.sway.on && (f || s)) { s += this.sway.stray * .55; a.yaw += this.sway.stray * .6 * dt; } a.v = damp(a.v, f / l * top, 11, dt); a.s = damp(a.s, s / l * top, 11, dt);
    const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), dx = (sn * a.v + cs * a.s) * dt, dz = (-cs * a.v + sn * a.s) * dt, { x, z } = a, n = Math.floor(a.step / .72); if (this.free(x + dx, z)) a.x += dx; if (this.free(a.x, z + dz)) a.z += dz;
    const went = Math.hypot(a.x - x, a.z - z); a.step += went; a.bob = damp(a.bob, clamp(went / dt / WALK, 0, 1.3), 8, dt); if (Math.floor(a.step / .72) !== n) sound.m?.shot('knock', { gain: .055, rate: .8 + (n % 3) * .07, low: 900, bus: sound.m.ui, send: 0 });
    this.t += dt; B.update(dt, this.t); this.people.update(dt, a, B.arm); this.outlook.live(dt); this.hear(dt); if (this.saying > 0 && (this.saying -= dt) <= 0) this.sayEl.classList.add('off');
    this.shy -= dt; if (this.shy < 0 && this.saying <= 0 && !['choose', 'pour'].includes(B.state)) { const p = this.people.facing(a); if (p) { this.say(p.name, this.people.line(p)); p.speak = this.people.t + 4; this.shy = 7; } }
    // the round button, the hint, and the hint on a phone if it is another
    const E = '<kbd class="tap">E</kbd> ', door = this.byDoor(), [word, hint, tap = hint] = this.wake.on || B.state === 'pour' ? ['', ''] : B.state === 'choose' ? ['Pour', '<kbd>A</kbd> <kbd>D</kbd> to choose, <kbd>E</kbd> to order', 'Tap what you want'] : this.advert() ? ['Follow', E + 'Follow Pub Club on X']
      : B.holding ? [B.kind === 'crisps' ? 'Eat' : 'Sip', ...(door ? ['Pints stay in the pub'] : B.kind === 'crisps' ? [E + 'Have a crisp'] : [E + 'Take a sip, hold to neck it', 'Tap Sip, or hold it to neck the lot'])] : B.state ? [''] : B.near(a) ? ['Order', E + 'Order at the bar'] : door ? ['', E + 'Back to your bike'] : [''];
    if (word !== this.word) { this.word = word; this.go.textContent = word || 'Order'; this.go.classList.toggle('off', !word); } if (hint !== undefined) { ui.hint(root.classList.contains('touch') ? tap : hint); this.told = 0; } else if (performance.now() > this.told) ui.hint('');
  }
  /** Whether a person fits here: a circle against the floor and the furniture. */
  free(x, z) {
    const { blocks, inside } = this.room.walk; return !blocks.some(b => Math.hypot(x - clamp(x, b.x0, b.x1), z - clamp(z, b.z0, b.z1)) < BODY) && inside.some(b => x > b.x0 + BODY && x < b.x1 - BODY && z > b.z0 + BODY && z < b.z1 - BODY);
  }
  hear(dt) {
    const m = this.g.sound.m; if (!m) return;
    if ((this.clink -= dt) < 0) { this.clink = 4 + Math.random() * 9; m.shot('clink' + Math.floor(Math.random() * 3), { gain: .035, low: 3200, pan: (Math.random() - .5) * 1.4, bus: m.ui }); }
  }
  draw(dt) {
    const { camera, finish } = this.g, a = this.at, s = a.step / .72 * Math.PI, up = Math.sin(s * 2) * .014 * a.bob, side = Math.sin(s) * .009 * a.bob; const dip = this.bar.dip || 0; camera.position.set(a.x + Math.cos(a.yaw) * side - dip * .2, EYE + up - dip * .2, a.z + Math.sin(a.yaw) * side); camera.rotation.set(a.pitch, -a.yaw, 0, 'YXZ'); this.sway.view(camera, this.haze.tip);
    const fov = camera.aspect < 1 ? 78 : 66; if (camera.fov !== fov || camera.near !== .08) { camera.fov = fov; camera.near = .08; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); this.bar.draw(camera, dt, this.t);
  }
  /** Indoors there is no sun, rain or night: they are set aside for this one picture. Nor do the lamps that only burn after dark (lSh.z): the room is lit without them, and with them every coat and shirt in it glowed at night. */
  render() { const { camera, finish } = this.g; this.outlook.draw(camera); const w = U.uWet.value, n = U.uNight.value, s = L.lSun.value.w, lit = L.lSh.value.z; U.uWet.value = U.uNight.value = L.lSun.value.w = L.lSh.value.z = 0; this.glance(camera); try { finish.render(this.room.scene, camera, 1); } finally { U.uWet.value = w; U.uNight.value = n; L.lSun.value.w = s; L.lSh.value.z = lit; } }
}
