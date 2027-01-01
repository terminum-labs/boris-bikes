import { ahead, json, rest as wait, twice } from './net.js';
import FIRST from './first.js';
import * as THREE from 'three';
import { loadPack, loadRows, U, project, clamp, lerp } from './data.js';
import { makeTextures } from './textures.js';
import { buildGround } from './ground.js';
import { dressRoads } from './road/index.js';
import { loadOpen, openLand, openThings } from './road/open.js';
import { buildBuildings, signsOf } from './buildings.js';
import { Sky, Finish, TIMES } from './sky.js';
import { Streets, lightState } from './streets.js';
import { Plaques } from './plaques.js';
import { Props } from './props.js';
import { openBays } from './parking.js';
import { whole } from './step.js';
import { Bike } from './bike.js';
import { Fox, OFFER } from './fox/fox.js'; import { Pigeon, asked } from './pigeon/pigeon.js'; // with ?pigeon in the address, `fox` is a pigeon
import { Traffic } from './traffic.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { Together } from './together.js'; import { Shared } from './people/shared.js';
import { STARTS, SIGHTS } from './places.js';
import { World, replaced, forget, early } from './world.js';
import { Life } from './life.js';
import { Game } from './game.js';
import { Spill, THROW } from './spill.js';
import { Below } from './below.js';
import { Jar } from './jar.js';
import { setNoise, materials } from './kit.js';
import { Horizon } from './horizon.js';
import { Pace } from './pace.js';
import { wallSurface } from './facade/surface.js'; import { rooms } from './facade/shops.js';
import { Pieces } from './pieces.js'; import { pieceAt } from './outline.js';
import { Citrus } from './citrus/index.js'; import { CITRUS } from './citrus/mode.js';
import { settleDown, look as nearGround } from './settle.js';
import { lean, shedAll, send, phone, sunMap } from './lean.js';
import { LiveRoads } from './live.js'; import { Now } from './now.js'; import { Devices } from './devices.js'; import { Buttons } from './buttons.js'; import { Record } from './record.js';
import { Pub } from './polystation/pub/index.js';
import { Football } from './polystation/football/index.js';

const canvas = document.getElementById('view'), root = document.getElementById('ui');
const Q = { low: { dpr: .8, ms: 0, ao: false, sh: 2048, cars: .6, far: 900 }, medium: { dpr: 1, ms: 4, ao: true, sh: 3072, cars: .85, far: 1300 }, high: { dpr: 1.5, ms: 4, ao: true, sh: 4096, cars: 1, far: 2000 } };
let pub, football, door = null, horizon, mode = 'load', q = Q.high, renderer, scene, camera, finish, sky, ground, city, streets, props, bike, fox, traffic, ui, world, life, game, together, spill, below; const sound = new Sound();
const I = { steer: 0, go: false, brake: false, brakeHeld: 0, sprint: false, skid: false, hop: false, back: false, looking: false }, K = {}, touch = { on: false, x: 0, steer: 0 };

/** Whoever chose a place that is still being opened has thought better of it. Gives each choice its number. */
let going = 0; const stay = () => { pieces?.calm(); return ++going; };
const A = {
  map() { if (held()) return; if (mode === 'under') below.quit(); mode === 'aloft' ? A.resume() : mode === 'ride' && rise(); }, pause(tab) { if (held()) return; if (mode === 'photo') photo(false); if (mode === 'ride' || mode === 'docked' || mode === 'pub' || mode === 'under') { if (mode === 'pub') pub.pause(true); back = mode; if (mode === 'under') below.hold(true); mode = 'pause'; settled = 0; ui.riding(false); ui.receipt(null); root.classList.remove('bare'); ui.open(typeof tab === 'string' ? tab : undefined); } }, resume() { stay(); if (mode === 'pause') { mode = back; ui.close(); if (back === 'docked') ui.receipt(game.receipt); else if (back === 'pub') pub.pause(false); else if (back === 'under') below.hold(false); else ui.riding(true); canvas.focus(); } else if (mode === 'aloft') descend(); },
  async land(x, z, yaw) { const n = stay(), far = pieces?.at(x, z); if (far && far.state !== 'here') { ui.toast('Opening ' + far.name, 'One moment, please.', '', 6000); const p = await pieces.load(far, true); if (n !== going) return; if (!p) return ui.toast(far.name + ' did not open', 'Check your connection, then choose it again.'); } const g = (yaw !== undefined && streets.nearest(x, z, 70, 5, yaw * Math.PI / 180)) || streets.nearest(x, z, 260, 6) || streets.nearest(x, z, 600, 7); if (!g) return; put(g, yaw); descend(); }, weather() { settled = 0; now.apply(true); }, sky: () => now, traffic(k) { settled = 0; real.follow(k === 'live'); traffic.density = (k === 'live' ? 1 : +k) * q.cars; if (!traffic.density) traffic.clear(); }, roads: () => real,
  quality(k) {
    auto = k === 'auto';
    quality(auto ? (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high') : k);
    pace.top = finish.level;
    pace.reset();
    pace.tried = pace.stay = false;
  },
  volume(v) { sound.volume(v); below?.volume(v); }, dockCount: () => props.docks.length, photo(on) { photo(on); }, snap() { if (mode === 'photo') want = true; },
  company: () => together, beside(r) { A.land(r.x, r.z); ui.toast('Off to ' + r.name, 'Orange arrows on the dial point to other riders.', '', 5000); }, livery(id) { settled = 0; bike.dress(id); }, foxStats: () => fox.all,
  /** From the menu: 'bike', 'citrus' or, once it has been unlocked, 'fox'. */
  transport(k) { if (pub?.inside || football?.inside || held()) return ui.toast('Not in here', 'Step outside first.', '', 2500); if (k === (fox.on ? 'fox' : citrus.on ? 'citrus' : 'bike') || (k === 'fox' && !fox.saved.unlocked)) return; if (back === 'under') { below.quit(); back = 'ride'; } if (game.docked) { game.docked.slot.p.state.light = 0; game.docked = null; bike.rider(true); back = 'ride'; } A.resume(); citrus.stop(); k === 'fox' ? turnFox() : k === 'citrus' ? turnCitrus() : turnBike(); }, streamers(on) { pub.streamers.wear(on); },
  hire() { if (mode !== 'docked' && !(mode === 'pause' && game.docked)) return; if (!game.docked.in || pub?.gate(() => A.hire())) return; const { q: g, yaw } = game.undock(); ui.receipt(null); mode = 'ride'; let a = yaw * 180 / Math.PI + 90; put(g, a); bike.rider(true); fly = { t: 0, d: 1.1, from: cam0() }; ui.riding(true); canvas.focus(); },
  race() { if (fox.on || citrus.on) return null; if (mode === 'docked' && pub?.gate(() => A.race())) return; if (mode === 'docked') A.hire(); const j = game.random(); if (j) { ui.toast('Race to ' + j.dock.name, 'Dock there before the time runs out.', `Gold: ${Math.floor(j.par / 60)}:${String(j.par % 60).padStart(2, '0')}`, 4000); } return j; },
  job(id) { if (back === 'under' && mode === 'pause') { below.quit(); back = 'ride'; } if (game.docked && pub?.gate(() => A.job(id))) return; if (game.docked) { game.docked.slot.p.state.light = 0; game.docked = null; bike.rider(true); } ui.receipt(null); const p = game.start(id); if (!p) return; const g = streets.nearest(p.x, p.z, 90, 6); if (mode === 'pause') { mode = 'ride'; ui.close(); } put(g, p.to ? Math.atan2(p.to[0] - g.x, -(p.to[1] - g.z)) * 180 / Math.PI : undefined); fly = { t: 0, d: 1.6, from: cam0(), down: true }; ui.riding(true); ui.toast(game.job.j.name, game.job.j.go, '', 7000); canvas.focus(); }, key(k) { act(k); }, hold(k, v) { K[k] = !!v; },
};
const devices = A.devices = new Devices(new Buttons({ hold: A.hold, tap: k => { if (k === 'map') A.map(); else if (mode === 'ride' || mode === 'docked') act(k); }, chosen: () => ui.saved.buttons, shown: (b, on) => ui.pressed(b, on) }), lost => { ui.connected(); if (lost) ui.toast(`${lost} is gone`, 'It connects again by itself once it is back.'); }), record = A.record = new Record();
const real = new LiveRoads(), cars = () => (real.there && ui.saved.live ? 1 : +ui.saved.city) * q.cars; // asks at once, so that the answer is there before the first car
const now = new Now(real, () => sky, () => ui.saved, () => together?.time);
let pieces, cities = [], shownAt = {} /* where the houses in reach were last picked: 1,000 of them, so not in every frame */, roads, plaques, back = 'ride', auto = true, fly = null, frames = 0; const pace = new Pace();

function quality(k) {
  settled = 0;
  q = Q[k];
  const d = Math.min(devicePixelRatio, q.dpr), w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(d);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  finish.ao = q.ao;
  finish.level = { low: 0, medium: 1, high: 2 }[k];
  // Keep multisampling through Auto steps and resizes. Wet roads read the
  // previous resolved frame while the new one is drawn into the samples.
  finish.resize(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d)), auto ? 2 : q.ms);
  const s = sky.sun.shadow, sh = phone ? Math.min(2048, q.sh) : q.sh;
  if (s.mapSize.x !== sh || !s.map) {
    s.mapSize.set(sh, sh);
    s.map?.depthTexture?.dispose();
    s.map?.dispose();
    s.map = sunMap(sh);
    // Low skips alternate shadow passes. The new depth texture must be drawn before it can be sampled.
    s.needsUpdate = true;
  }
  sky.res = sh;
  if (traffic) traffic.density = cars();
  props?.clutter?.quality(finish.level);
  quality.k = k;
}
function put(g, yaw) { // join the left-hand side of the road
  below?.quit(true); spill?.stop(); let dx = g.dx, dz = g.dz; const h = Math.atan2(dx, -dz); if (!streets.one[g.e] && yaw !== undefined && Math.cos(h - yaw * Math.PI / 180) < 0) { dx = -dx; dz = -dz; } const off = streets.parking ? streets.parking.lane(g.e, g.s, dx * g.dx + dz * g.dz < 0 ? -1 : 1) : streets.one[g.e] ? 0 : streets.w[g.e] / 4 + .6; bike.place(g.x + dz * off, g.z - dx * off, Math.atan2(dx, -dz)); traffic.clear(); props.last = null; }
function rise() { if (spill.on) act('recover'); mode = 'aloft'; ui.riding(false); ui.mapOn(true); ui.hint(''); const p = bike.pos; aloft.x = p.x; aloft.z = p.z; aloft.h = 1500; fly = { t: 0, d: 1.5, from: cam0(), to: null }; }
function descend() { if (game.docked) { game.docked.slot.p.state.light = 0; game.docked = null; bike.rider(true); } mode = 'ride'; ui.mapOn(false); fly = { t: 0, d: 2.3, from: cam0(), down: true }; ui.close(); setTimeout(() => mode === 'ride' && ui.riding(true), 1500); canvas.focus(); }
const cam0 = () => ({ p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov }), aloft = { x: 0, z: 0, h: 1100, zx: 0, zz: 0 };
function aloftCam(c) { const t = .42; c.position.set(aloft.x, aloft.h, aloft.z + aloft.h * t); c.rotation.set(-Math.atan2(1, t), 0, 0, 'YXZ'); c.fov = 46; c.updateProjectionMatrix(); }
let want = false, citrus = null;
/** Out of the saddle and onto four paws, on the spot. */
function turnFox() { const first = !fox.saved.unlocked; citrus.stop(); if (spill.on) spill.stop(); game.stop(); ui.hint(''); ui.afoot(true); const from = cam0(); fox.become(); fly = { t: 0, d: .9, from }; sound.scream(); ui.toast(first ? 'You are a fox' : 'Fox Mode', ui.root.classList.contains('touch') ? 'Hold anywhere to run. Sprint and Scream are on the right.' : 'W to run, Shift to sprint, B to scream. No fare, no docking.', first ? 'It stays in the menu, under Ride' : '', 3300); }
/** Onto the e-bike without docks (src/citrus/). */
async function turnCitrus() { if (fox.on) turnBike(); if (spill.on) spill.stop(); game.stop(); if (await citrus.start(() => mode === 'ride' && !spill.on)) ui.toast('Citrus', 'Shift for the motor. E to leave it anywhere.', '£1 to unlock, 29p a minute', 5000); }
/** Back on the bike, on the left of the nearest road, with a fresh hire. */
function turnBike(from = 'the street') { const p = bike.pos, yaw = bike.yaw * 180 / Math.PI, g = streets.nearest(p.x, p.z, 400, 6), view = cam0(); game.stop(); fox.leave(); fly = { t: 0, d: .9, from: view }; ui.afoot(false); ui.hint(''); if (g) put(g, yaw); game.trip = { from, t: 0, m: 0 }; ui.toast('Back on the bike', 'Welcome back to modernity.', '', 2600); }
function act(k) {
  if (mode === 'pub') return pub.key(k); if (mode === 'docked' && k === 'use') return A.hire(); if (mode === 'photo' && (k === 'hop' || k === 'use')) return A.snap(); if (mode === 'under') { if (k === 'use') below.use(); return; } if (mode !== 'ride' || held()) return; if (k === 'use' && below.use()) return; if (spill.on) { if (k === 'use') spill.use(); if (['use', 'hop', 'view', 'bell'].includes(k)) return; } if (fox.on && foxAct(k)) return; if (k === 'use' && fox.offered(clock, game.near(bike.pos.x, bike.pos.z))) return turnFox(); if (k === 'use' && citrus.on && !fly) return citrus.use(); if (k === 'bell') { sound.bell(); together.bell(); traffic.people.bell(bike.pos.x, bike.pos.z); bike.hero?.bell(); if (!fly && fox.rung(clock, U.uNight.value > .5, game.near(bike.pos.x, bike.pos.z))) ui.hint(OFFER); } if (k === 'sorry') { sound.sorry(); together.sorry(); traffic.people.bell(bike.pos.x, bike.pos.z); ui.said('Sorry!'); } if (k === 'hop') I.hop = true; if (k === 'view') bike.setView(bike.view ? 0 : 1); if (k === 'recover') { const g = streets.nearest(bike.pos.x, bike.pos.z, 400, 6); if (g) put(g, bike.yaw * 180 / Math.PI); }
  if (k === 'time') { const o = ['now', 'morning', 'noon', 'golden', 'night']; ui.saved.time = o[(o.indexOf(ui.saved.time) + 1) % 5]; A.weather(); ui.save(); ui.toast(TIMES[ui.saved.time]?.name || 'As in London now', TIMES[ui.saved.time] ? '' : now.words.hour, '', 1600); } if (k === 'use' && door && !fly) { const d = door; door = null; stay(); /* a jump that still waits for its piece of the map is off */ d.enter(); return; } if (k === 'use' && dock && !fly) { if (!game.dock(dock)) return ui.toast('No free docking point', 'Try the next dock along.', '', 2500); const J = game.job; if (J?.dock === dock) { const f = game.finish(); if (f) game.receipt.done = f; } game.unlocks(); mode = 'docked'; bike.rider(false); ui.riding(false); ui.hint(''); } if (k === 'drop' && game.job) { game.stop(); ui.toast('Job dropped', '', '', 1600); }
}
/** Keys that mean something else to a fox. True if it dealt with this one. */
function foxAct(k) {
  if (fox.bird) return fox.act(k);
  if (k === 'bell') fox.scream(); else if (k === 'view') fox.look(); else if (k === 'dash') fox.dash = !fox.dash; else if (k === 'use') { const b = fox.bin(bike.pos.x, bike.pos.z); if (fly) return true; if (b) { ui.hint(''); fox.scavenge(b); } else if (dock) turnBike(dock.name); } else return false; ui.dash(fox.dash); return true;
}
let talking = false, dock = null, W = { street: '', cross: '', hood: '' }, clock = 0, tW = 0, tD = 0, tS = 0;
const bus = (e, v) => { sound.event(e, v); if (e === 'bump' && !fox.on && !spill?.on) pub?.wake.bump(v); };

const TURN = { ArrowLeft: 'turnL', ArrowRight: 'turnR' }, CODE = { KeyW: 'go', ArrowUp: 'go', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyC: 'skid', KeyQ: 'back', KeyG: 'talk' }, TAP = { Space: 'hop', KeyB: 'bell', KeyV: 'view', KeyR: 'recover', KeyE: 'use', KeyT: 'time', KeyJ: 'drop', KeyF: 'sorry', KeyX: 'plop' /* only a pigeon knows what this is for */ };
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || mode === 'load') return; if (e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return; if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return; sound.start(); if (mode === 'football') return; /* the match reads its own keys */ if (mode === 'pub' && !e.repeat && pub.choose(e.code)) return e.preventDefault(); const c = (mode === 'pub' && TURN[e.code]) || CODE[e.code]; if (c) { K[c] = true; if (e.code.startsWith('Arrow')) e.preventDefault(); } else if (!e.repeat && TAP[e.code]) { act(TAP[e.code]); e.preventDefault(); } else if (!e.repeat) { if (e.code === 'KeyM') A.map(); if (e.code === 'Escape') mode === 'ride' || mode === 'docked' || mode === 'pub' || mode === 'under' ? A.pause() : mode === 'photo' ? photo(false) : A.resume(); if (e.code === 'KeyH') root.classList.toggle('bare'); if (e.code === 'KeyP') photo(mode === 'ride'); } });
addEventListener('keyup', e => { const c = CODE[e.code]; if (c) K[c] = false; if (TURN[e.code]) K[TURN[e.code]] = false; }); addEventListener('blur', () => { for (const k in K) K[k] = false; if (talking) together.talk(talking = false); /* at once: a hidden tab draws no more pictures, and render() would not notice */ });
function photo(on) { if (on && mode === 'ride' && !fly?.intro && !held()) { fly = null; mode = 'photo'; ui.toastEl.classList.add('off'); ui.riding(false); ui.hint(''); ui.finder(true); game.lens = 1; canvas.focus(); } else if (!on && mode === 'photo') { mode = 'ride'; ui.finder(false); ui.riding(true); canvas.focus(); } }
const ptr = new Map(); let moved = 0;
canvas.addEventListener('pointerdown', e => { sound.start(); canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (e.pointerType === 'touch' && (mode === 'ride' || mode === 'pub') && ptr.size === 1) { touch.on = true; touch.x = e.clientX; } });
canvas.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (mode === 'aloft' && ptr.size === 2) { const o = [...ptr.entries()].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); aloft.h = clamp(aloft.h * a / (b || 1), 160, 3200); } p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (mode === 'aloft') { const k = aloft.h * 1.1 / innerHeight; const b = pieces ? pieces.around(ground.bounds) : ground.bounds; aloft.x = clamp(aloft.x - dx * k, b[0], b[2]); aloft.z = clamp(aloft.z - dy * k * 1.1, b[1], b[3]); } else if (touch.on) { touch.steer = clamp((e.clientX - touch.x) / 90, -1, 1); if (mode === 'pub') pub.drag(0, dy); } else if (mode === 'pub') pub.drag(dx, dy); else if (mode === 'ride' || mode === 'photo') { I.looking = true; bike.look += dx * .0042; bike.camPitch = clamp(bike.camPitch - dy * .0034, -1, 1.1); } });
const up = e => { ptr.delete(e.pointerId); if (!ptr.size) { I.looking = false; touch.on = false; touch.steer = 0; } if (mode === 'aloft' && moved < 6 && e.type === 'pointerup') { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); const o = r.ray.origin, d = r.ray.direction, t = -o.y / d.y; A.land(o.x + d.x * t, o.z + d.z * t); } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'aloft') aloft.h = clamp(aloft.h * Math.exp(e.deltaY * .0012), 160, 3200); if (mode === 'photo') game.lens = clamp(game.lens * Math.exp(-e.deltaY * .0012), .8, 5); }, { passive: false }); addEventListener('contextmenu', e => { if (e.target === canvas) e.preventDefault(); });

async function boot() {
  canvas.addEventListener('webglcontextlost', () => { if (!document.hidden) location.reload(); else addEventListener('visibilitychange', () => location.reload(), { once: true }); }); // the shapes live only on the graphics card: if it is taken away, start afresh. What was found is saved
  ui = new UI(root, A); together = new Together(ui, sound); if (window.MARK) { const f = ui.progress.bind(ui); let l; ui.progress = (k, n) => { f(k, n); if (n !== l || !n) MARK((l = n) + ' ' + k.toFixed(2)); }; } renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false; renderer.info.autoReset = false; renderer.debug.checkShaderErrors = !import.meta.env?.PROD; // asking every program for its errors makes the graphics card finish it first
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, .08, 9000); finish = new Finish(renderer); let got = 0; const total = 21296816, on = n => { got += n; ui.progress(Math.min(.6, got / total * .6), 'Unfolding the map'); };
  const map = Promise.all([
    ...['ground', 'buildings', 'streets'].map(n => twice(() => loadPack(`./data/${n}.json`, on))),
    json('./data/extras.json'),
    /[?&]bake/.test(location.search) ? null : loadRows('./data/layout.json').catch(() => null),
    loadOpen(),
  ]);
  ahead('./data/', FIRST, map).then(rooms); // the shop windows' sheet comes last, and still in time to be on the card before the ride starts
  const T = makeTextures(); T.wall = wallSurface(); setNoise(T.noise); early();
  const [gp, bp, sp, extras, baked, open] = await map;
  ui.progress(.62, 'Mixing brick, stone and tarmac'); await wait(); ui.progress(.72); await wait(); sky = new Sky(renderer, scene, T.noise);
  ground = buildGround(openLand(openBays(gp, sp, baked?.rows), open), T, scene);
  ui.progress(.76, 'Laying bricks');
  await wait();
  city = buildBuildings(bp, sp, T, signsOf(bp, sp), scene, f => ui.progress(.76 + f * .06), replaced());
  while (!city.step(60)) await wait();
  if (lean) {
    send(renderer, scene, camera, [ground.group, city.group]);
    city.uploadTextures(renderer);
  }
  ui.progress(.82, 'Raising the landmarks');
  await wait();
  await Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1500))]); // the models' lettering is painted once
  streets = new Streets(sp, ground, city.walls, gp);
  cities.push(city); if (lean) city.walls.length = 0; // Streets has copied the collision segments.
  bike = new Bike(scene, streets); world = new World(scene, streets); world.lean = lean; await world.build(f => ui.progress(.82 + f * .06)); let nn = 0; const step = name => () => { nn++; ui.progress(.88 + .11 * Math.min(1, nn / 70), name); };
  if (lean) send(renderer, scene, camera, scene.children.filter(o => o.isBatchedMesh));
  props = new Props(sp, scene, T, streets, world, extras); { const L = gp.lines('pondedge'); props.ponds = []; for (let i = 0; i < L.n; i++) { const p = L.of(i); for (let k = 0; k < p.length; k += 2) props.ponds.push([p[k], p[k + 1]]); } } openThings(props, open); await props.build(step('Setting out the docks'), baked); if (lean) send(renderer, scene, camera, scene.children.filter(o => !o.isLight && !o.isCamera && o !== ground.group && o !== city.group && !o.isBatchedMesh)); await dressRoads(ground, { renderer, camera, finish, streets, props, gp, sp, T, scene }); props.green.bake(renderer); traffic = new Traffic(scene, streets); await traffic.load(step('Starting the buses')); for (const t of traffic.people.crowd.tex) renderer.initTexture(t); /* not in the frame that first shows somebody */ await together.load(scene, streets); if (together.there) new Shared(traffic.people, together); traffic.people.cam = camera; traffic.people.town(props.whole, gp.get('cross'), props.bare); life = await new Life(scene, streets, world, props).build(step('Feeding the pigeons')); await bike.load(); game = new Game({ scene, ui, bike, streets, props, traffic, world, life, sound, bounds: ground.bounds, keepIn: p => ground.keepIn(p) }); await game.build(); bike.dress(ui.saved.livery); fox = game.fox = new (asked() ? Pigeon : Fox)({ scene, bike, streets, props, traffic, sound, ui, lean, docks: () => props.docks.length + pieces.waiting, prepare: o => world.prepare?.(o), renderer, world, life, cities, ground }); ui.build(streets, props); ui.water = whole(waterPath(gp)); citrus = new Citrus({ scene, ui, bike, streets, props, traffic, world, game, sound }); if (CITRUS && !fox.bird) await citrus.start();
  scene.add(roads = roadMap(streets)); roads.visible = false; A.quality(ui.saved.quality); A.weather(); sound.volume(ui.saved.vol); traffic.density = cars(); real.begin({ streets, traffic, props, world, bike, game }, !!ui.saved.live); addEventListener('resize', () => quality(quality.k)); const s = STARTS[0], [x, z, to, picked] = self.FROM || project(s[1], s[2]) /* FROM: a place from the landing page, perhaps with the way to face, and whether somebody picked it: then it counts for more than company */, by = await together.start(), there = by && !picked && [by.x - Math.sin(by.yaw) * 9, by.z + Math.cos(by.yaw) * 9], beside = there && (together.friend || !pieceAt(...there)) && there /* strangers in a piece that is not here yet are not worth a wait: only a friend is, or a place that was asked for */, far = pieceAt(...beside || [x, z]);
  const begin = () => { const g = beside && streets.nearest(...beside, 60, 6); g ? put(g, by.yaw * 180 / Math.PI) : put((self.FROM && to !== undefined && streets.nearest(x, z, 80, 5, to * Math.PI / 180)) || streets.nearest(x, z, 80, 5) || streets.nearest(x, z, 260, 6), self.FROM ? to : s[3]); }; // near other riders, if there are any
  pub = new Pub({ scene, camera, renderer, finish, bike, ui, sound, sky, root, game, world, streets, traffic, props, city, life });
  football = new Football({ scene, camera, renderer, finish, bike, ui, sound, sky, root, streets, props, together });
  if (far) put(streets.nearest(...project(s[1], s[2]), 80, 5), s[3]); else begin(); // in a piece of the map that is not here yet: from the usual place until it is, below
  if (props.L.plaque) plaques = new Plaques(scene, props.L.plaque, extras.plaque);
  spill = new Spill({ bike, camera, streets, people: traffic.people, sound, ui, keepIn: p => ground.keepIn(p) }); spill.done = () => { fly = { t: 0, d: .7, from: cam0() }; };
  together.onknock = (how, name) => { if (mode !== 'ride' || spill.on || held() || fox.on || citrus.busy) return; const v = Math.hypot(...how.by); if (!spill.start(how)) { bus('bump', v); jar.hit(.5, 0, how.by); bike.v *= .3; } else thrown(v); ui.toast(`${name} knocked you off`, ui.saved.rammed ? '' : 'Rather not? Choose “Leave me be” in the Menu.', '', 3500); ui.saved.rammed = 1; ui.save(); };
  together.onram = name => { if (!together.round) ui.toast(`You knocked ${name} off`, '', '', 2200); };
  below = new Below({ renderer, canvas, scene, camera, finish, sky, bike, spill, fox, citrus: () => !!citrus?.on, game, ui, props, streets, A, phone, set: m => { mode = m; }, mode: () => mode, lift: () => horizon?.lift || 1, quality: () => quality(quality.k), clear: () => traffic.clear(),
    /** Brings the town up to date around a place nobody rides at, for the picture of the street seen from the stairs. */
    peek(x, y, z) { const m = mode, d = dry, q = camera.quaternion.clone(), f = camera.fov; mode = 'still'; dry = peeking = true; camera.position.set(x, y, z); camera.rotation.set(0, 0, 0, 'YXZ'); camera.fov = 90; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); try { props.last = null; render(.001, .001); } finally { mode = m; dry = d; peeking = false; camera.quaternion.copy(q); camera.fov = f; camera.updateProjectionMatrix(); } },
    draw(dt) { render(dt, dt); }, company: raw => company(raw), others: () => together ? [...together.near.values()] : [], pieces: () => pieces, release() { for (const k in K) K[k] = false; touch.on = false; }, put(g, yaw) { put(g, yaw); fly = null; } });
  bike.traffic = traffic; sound.attach({ now, traffic, life, props, streets, sky, camera, gp, bp, bounds: ground.bounds });
  world.prepare = async o => { await compile(o); o.traverse(q => { for (const m of matsOf(q)) if (waiting.delete(m)) m.visible = true; }); };
  sky.raise(bp, ground.bounds, props.K.lamp, props.K.tree, streets); sky.cars = traffic;
  ui.progress(.98, 'Polishing the brass'); await world.preload(bike.pos.x, bike.pos.z); window.MARK?.('preloaded'); city.relief.fill(bike.pos.x, bike.pos.z); horizon = new Horizon(scene, sky, { renderer, ground, roofs: city.roofs }); city.roofs = null; /* they are the horizon's now */ window.MARK?.('horizon'); for (const t = performance.now(); !city.surface.real && performance.now() - t < 3000;) await new Promise(r => setTimeout(r, 30)); window.MARK?.('walls ' + city.surface.real); await warm(); settleDown(scene, ground.group, [city.group, horizon.air], (view, camera) => { world.cull(view); props.shine(camera); });
  pieces = new Pieces({ renderer, scene, camera, ground, cities, streets, sky, horizon, T, bp, world, props, life, traffic, ui, real, sound, plaques: () => plaques, map: function* (S, gp) { const m = roadMap(S); yield; const w = new Path2D(ui.water); w.addPath(yield* waterPath(gp)); return () => { roads.add(m); ui.water = w; }; } });
  if (far) { const p = pieces.list.find(p => p.id === far); ui.progress(.99, `Opening ${p.name}`); if (await pieces.load(p, true)) { begin(); await world.preload(bike.pos.x, bike.pos.z); } else setTimeout(() => ui.toast(p.name + ' did not open', 'So you start at ' + s[0] + '.'), 7000); }
  window.LDN = { pub, football, citrus, below, real, pieces, cities, now, spill, jar, together, warm: allWarm, waiting, get plaques() { return plaques; }, sound, light: lightState, get clock() { return clock; }, set clock(v) { clock = v; }, Props, world, life, game, act, set fly(v) { fly = v; }, get dock() { return dock; }, step: advance, see, hold(v) { frozen = v; }, A, bike, fox, sky, streets, props, traffic, city, ui, camera, scene, renderer, finish, I, K, ground, get mode() { return mode; }, go(lat, lon, yaw) { const [a, b] = project(lat, lon); A.land(a, b, yaw); fly = null; ui.riding(true); }, shot(lat, lon, y, yaw, pitch = 0, fov = 60) { const [a, b] = project(lat, lon); mode = 'still'; camera.position.set(a, y, b); camera.rotation.set(pitch, -yaw * Math.PI / 180, 0, 'YXZ'); camera.fov = fov; camera.updateProjectionMatrix(); }, ride() { mode = 'ride'; } };
  if (fox.bird) { ui.afoot(true, true); await fox.become(); }
  ui.progress(1, 'Ready'); mode = 'ride'; fly = intro(); prev = performance.now(); tick(prev); requestAnimationFrame(() => { ui.ready(); self.COUNT?.('ride'); }); setTimeout(greet, 7000); warmed(); if (fox.saved.unlocked) allWarm.then(() => fox.load()); setTimeout(() => { ui.riding(mode === 'ride'); ui.hint(fox.hint || root.classList.contains('touch') ? fox.hint || 'Hold anywhere to pedal. Slide to steer.' : '<kbd>W</kbd> to pedal, <kbd>Shift</kbd> to sprint, <kbd>A</kbd> <kbd>D</kbd> to steer, <kbd>S</kbd> to brake, <kbd>M</kbd> for the map', 12000); }, 6200);
  if (/[?&]film/.test(location.search)) (await import('./film.js')).start(window.LDN);
}
/** Says who else is about, once the opening flight has landed. */
let greeted = false, said = false;
/** What a rider is told first: the hour and the weather in London, then its roads. */
function today() { const a = now.news, b = real.news; return a && b ? [a[0], `${a[1]} ${b[0].replace('should be', 'are probably')}.${b[1].includes('No buses') ? ' No buses run today.' : ''}`.trim(), b[2]] : a ? [...a, ''] : b; }
function greet() { greeted = true; const n = together.online - 1, f = together.friend; if (f === false) ui.toast('Your friend is not riding just now', n > 0 ? 'Others are, so you start near them.' : 'Send them a link from the Menu.'); else if (f) ui.toast('You are beside your friend', `Ring your bell, or hold ${root.classList.contains('touch') ? 'Talk' : 'G'} to talk.`); else if (n > 0) ui.toast(n === 1 ? 'One other person is riding' : n + ' other people are riding', 'Invite a friend from the Menu.'); }
/** Shaders are most of the wait on a first visit. So the loading screen only waits for what the opening flight can see; the rest is compiled in the background during the ride, and each thing appears once the graphics card is ready for it. */
const waiting = new Set(); let warmed = null, release; const allWarm = new Promise(r => release = r);
const kindOf = o => { const a = o.geometry?.attributes || {}; return [o.isInstancedMesh, o.isBatchedMesh, o.isSkinnedMesh, !!o.instanceColor, !!o._colorsTexture, o.receiveShadow, a.color?.itemSize, !!a.uv, !!a.uv1, !!a.tangent, !!a.normal, o.type].join(); }, few = L => ({ traverse: f => L.forEach(f), traverseVisible() {} }), matsOf = o => o.material ? [].concat(o.material) : [];
/** If the graphics card is still busy with the opening's materials after this long, the ride starts with plain stand-ins, and each real one appears as soon as it is ready. */
const PATIENCE = 3500, made = m => { if (window.UNMADE?.(m)) return false; const P = renderer.properties.get(m).programs; return !P || [...P.values()].every(q => q.isReady()); };
function standIn(L) {
  if (!L.length) return null; const back = new Map(); for (const m of L) { back.set(m, []); m.visible = false; waiting.add(m); } const lands = new Set(); ground.group.traverse(o => lands.add(o)); const air = scene.background; scene.background = new THREE.Color(0xa9c4dd);
  scene.traverse(o => { const m = o.material, L = o.isMesh && back.get(m); if (!L || m.transparent || !m.isMeshStandardMaterial || m.colorWrite === false) return; const tint = (o.geometry.attributes.color?.itemSize || 0) > 2, k = tint ? 'tint' : 'plain'; (m.userData.stand ??= {})[k] ??= new THREE.MeshLambertMaterial({ color: tint ? 0xffffff : o === ground.river ? 0x4d5a58 : lands.has(o) ? 0x6f6f6e : m.color.getHex() === 0xffffff ? 0xa59a88 : m.color.getHex(), vertexColors: tint, side: m.side }); o.material = m.userData.stand[k]; L.push(o); });
  return (async () => { while (back.size) { await new Promise(r => setTimeout(r, 120)); for (const [m, L] of back) if (made(m)) { for (const o of L) o.material = m; m.visible = true; waiting.delete(m); back.delete(m); for (const k in m.userData.stand) m.userData.stand[k].dispose(); delete m.userData.stand; await wait(); } } scene.background = air; })();
}
const start = o => { const t = renderer.getRenderTarget(); renderer.setRenderTarget(finish.rt); renderer.compile(o, camera, scene); renderer.setRenderTarget(t); };
const compile = o => { const t = renderer.getRenderTarget(); renderer.setRenderTarget(finish.rt); const p = renderer.compileAsync(o, camera, scene); renderer.setRenderTarget(t); return p; };
async function warm() {
  const M = materials(), g = new THREE.BoxGeometry(.01, .01, .01).toNonIndexed(), n = g.attributes.position.count, extra = new THREE.Group(), shown = [], culled = []; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); for (const k in M) { const m = new THREE.Mesh(g, M[k]); m.castShadow = m.receiveShadow = true; extra.add(m); }
  // fly the opening once without drawing, and note every material that comes into the picture
  const first = new Set(), P = new THREE.Vector3(), F = new THREE.Frustum(), V = new THREE.Matrix4(), look = () => { camera.updateMatrixWorld(); F.setFromProjectionMatrix(V.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); scene.traverseVisible(o => { if (!o.material || o.count === 0) return; if (o.frustumCulled && o.geometry) { if (!F.intersectsObject(o)) return; const b = o.boundingSphere ?? o.geometry.boundingSphere, d = b && P.copy(b.center).applyMatrix4(o.matrixWorld).distanceTo(camera.position) - b.radius; if (b && d > 60 && b.radius / d < .045) return; } /* a few pixels on the skyline can wait */ for (const m of matsOf(o)) { first.add(m); } }); };
  mode = 'ride'; dry = true; for (let i = 0; i < 60; i++) sim(1 / 30); for (const t of [0, 1.6, 3.2, 4.8, 6, 6.4, 9]) { fly = t < 6.5 ? { ...intro(), t } : null; props.last = null; render(.001, .001); look(); } dry = false; fly = null; mode = 'load';
  window.MARK?.('looked'); const by = new Map(); scene.add(extra); scene.traverse(o => { if (o.isLight || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return; for (const m of matsOf(o)) { if (!by.has(m)) by.set(m, new Map()); const L = by.get(m), k = kindOf(o); if (!L.has(k)) L.set(k, o); } });
  const now = [], late = []; for (const [m, L] of by) { if (first.has(m) || !m.visible) now.push(...L.values()); else { late.push([m, [...L.values()]]); m.visible = false; waiting.add(m); } }
  window.MARK?.(`compiling ${by.size - late.length} of ${by.size} materials, ${new Set(now).size} objects`); const mine = [...by.keys()].filter(m => !waiting.has(m)); start(few([...new Set(now)])); for (const t = performance.now(); mine.some(m => !made(m)) && performance.now() - t < PATIENCE;) await new Promise(r => setTimeout(r, 10)); const behind = standIn(mine.filter(m => !made(m))); window.MARK?.('compiled' + (behind ? ', some still to come' : ''));
  scene.traverse(o => { if (o.isLight) return; if (!o.visible) { shown.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } }); camera.position.set(bike.pos.x, 2, bike.pos.z); camera.updateMatrixWorld();
  if (lean) shedAll(scene); finish.render(scene, camera, sky.exposure); if (lean) forget(); streets.tight(); window.MARK?.('drawn'); for (const o of shown) o.visible = false; for (const o of culled) o.frustumCulled = true; scene.remove(extra); await wait();
  warmed = async () => { let i = 0, gate = Promise.resolve(); const turn = () => gate = gate.then(() => new Promise(r => document.hidden ? setTimeout(r) : requestAnimationFrame(() => r()))), one = async () => { while (i < late.length) { const [m, L] = late[i++]; await turn(); /* one a frame, so that riding stays smooth */ await compile(few(L)); /* also what is there already for the player's fox or a landmark: that was one kind of object */ m.visible = true; waiting.delete(m); await wait(); } }; await Promise.all([one(), one(), one(), behind]); g.dispose(); release(late.length); };
}
const intro = () => { const [x, z] = project(51.5078, -.1165); return { t: 0, d: matchMedia('(prefers-reduced-motion: reduce)').matches ? .01 : 6.5, down: true, intro: true, from: { p: new THREE.Vector3(x, 210, z), q: null, f: 50 } }; };
function* waterPath(gp) { const p = new Path2D(); for (const k of ['river', 'pond']) { const v = gp.get(k + '.v'), ix = gp.get(k + '.i'); for (let i = 0; i < ix.length; i += 3) { if (i % 6000 === 0) yield; p.moveTo(v[ix[i] * 2], v[ix[i] * 2 + 1]); p.lineTo(v[ix[i + 1] * 2], v[ix[i + 1] * 2 + 1]); p.lineTo(v[ix[i + 2] * 2], v[ix[i + 2] * 2 + 1]); p.closePath(); } } return p; }
function roadMap(S) { // pale street lines, only seen from the city map
  const p = []; for (const [e, x1, z1, x2, z2, L] of S.segs) { if (S.rank[e] > 6) continue; const w = S.w[e] / 2 + 1, dx = (x2 - x1) / L, dz = (z2 - z1) / L, a = -dz * w, b = dx * w, ex = dx * w * .5, ez = dz * w * .5, q = [[x1 - ex + a, z1 - ez + b], [x2 + ex + a, z2 + ez + b], [x2 + ex - a, z2 + ez - b], [x1 - ex - a, z1 - ez - b]]; for (const i of [0, 1, 2, 0, 2, 3]) p.push(q[i][0], 1, q[i][1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf2ead6, side: THREE.DoubleSide, fog: false, depthTest: false })); m.renderOrder = 15; m.frustumCulled = false; return m; }
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
let prev = 0, settled = 0;
function updateSound(dt) {
  sound.update(dt, bike, traffic.near ?? 99, mode === 'ride' || mode === 'docked', traffic.siren, life.flap, mode === 'under' ? 'pause' : mode);
}
function resting(dt) {
  if (mode !== 'pause') return false;
  // Let the exposure settle after a change. A late sky or tile can wake the view again.
  if (fly || waiting.size || world.busy || together.list.length /* somebody rides past */ || sky.town?.job != null || (sky.at && sky.show < 1)
    || cities.some(c => !c.relief.high && (c.relief.wait || c.relief.job)) || pieces?.busy
    || (horizon && (!horizon.started || horizon.queue.length || horizon.fresh.length))) settled = 0;
  else settled += dt;
  return settled > 2;
}
function tick(now) {
  const raw = Math.min(.1, (now - prev) / 1000 || .016), dt = jar.pass(raw, Math.min(.05, raw)); prev = now; if (frozen) return requestAnimationFrame(tick);
  if (under()) { below.frame(raw); return requestAnimationFrame(tick); }
  sim(dt);
  if (resting(dt)) { company(raw); updateSound(dt); }
  else render(raw, dt);
  requestAnimationFrame(tick);
}
/** Down in the Tube, or in the menu down there: the street stands still meanwhile. */
const under = () => mode === 'under' || mode === 'pause' && back === 'under';
let frozen = false, dry = false, peeking = false, nod = false; const jar = new Jar();
/** Tests run the world quickly through this: same rules, no pictures. */
function advance(sec, dt = 1 / 30, each) { dry = true; try { for (let i = Math.round(sec / dt); i > 0; i--) { each?.(); if (under()) below.frame(dt, false); else { sim(dt); render(dt, dt); } } } finally { dry = false; } }
/** The pub or the pitch has the rider: lying in the road, at the STOP test, going in or out. Then nothing throws her off. */
const held = () => pub?.busy || football?.busy;
/** What the rider has just run into, and whether that throws her off. */
function knocks(p, dt) {
  if (citrus.busy) { bike.crash = null; return; }
  const c = spill.on ? null : bike.crash, v = bike.v, { x, z } = p; bike.crash = null; traffic.afoot = !!spill.on; if (traffic.hit(p, v)) { const k = traffic.smash; if (!fox.on && !spill.on) pub?.wake.bump(Math.max(v, k?.v || 0)); if (k && !fox.on && !held() && k.v > (spill.on ? 3.5 : THROW) && spill.start({ n: [k.nx, k.nz], by: [k.cx, k.cz], low: true })) return thrown(k.v); if (spill.on) { spill.p.x = p.x; spill.p.z = p.z; return; } /* on foot she cannot run through it either */ if (k) { bus('bump', k.v); jar.hit(.2 + k.v * .05, 0, bike.fwd()); } else if (v > 2) sound.thud(.35); if (fox.on) bike.v *= .3; else bike.shoved(p.x - x, p.z - z, dt); }
  if (c && c.v > THROW && !held() && spill.start(c)) thrown(c.v); else if (c && c.v > 2.5) jar.hit(.2 + c.v * .04, 0, bike.fwd());
}
/** She is off: the harder, the longer the world stops and the more the picture is jolted. */
function thrown(v) { jar.hit(.6 + v * .03, .05 + v * .006, spill.vel.some(Boolean) ? spill.vel : bike.fwd()); }
/** One step of the world, without drawing it. */
function sim(dt) {
  const live = mode !== 'pause' && mode !== 'load' && mode !== 'photo'; if (live) { clock += dt; const T = together.time; if (T !== undefined) { const e = ((T - clock) % 34 + 51) % 34 - 17; clock += Math.abs(e) < .1 ? 0 : clamp(e, -.3 * dt, .3 * dt); } pub?.drunk.update(dt); pub?.sway.update(dt); pub?.haze.update(dt); if (!football?.inside && !football?.busy) pub?.wake.update(dt); /* nobody blacks out in the middle of a match */  } /* the lights change every 34 s, for everybody at the same moment: a game that is out of step drifts there */ U.uTime.value = clock; const p = bike.pos;
  I.go = !!K.go || touch.on; const pinch = devices.brake; I.brake = !!K.brake || pinch > 0; I.grip = K.brake ? 1 : pinch; I.brakeHeld = !I.brake ? 0 : (devices.buttons.doing('brake') || pinch) && bike.v > .1 ? -.8 /* a lever is held to stop, so wait longer before rolling back */ : I.brakeHeld + dt; I.sprint = !!K.sprint || touch.on && !!together?.plays; /* on a touchscreen there is no key for it, and in tag it matters */ I.skid = !!K.skid; I.back = !!K.back; I.steer = clamp((K.right ? 1 : 0) - (K.left ? 1 : 0) + touch.steer + devices.steer, -1, 1); if (fly && mode === 'ride') { I.go = I.hop = false; I.steer = 0; } devices.drive(I, bike.v, !!fly);
  if (K.up || K.down) { nod = I.looking = true; bike.camPitch = clamp(bike.camPitch + ((K.up ? 1 : 0) - (K.down ? 1 : 0)) * 1.5 * dt, -1, 1.1); } else if (nod) nod = I.looking = false; // from the buttons of a smart bike or a controller; the head comes back by itself
  if (mode === 'ride' || mode === 'docked') pieces?.update(p.x, p.z); else if (mode === 'aloft' && !fly) pieces?.update(aloft.x, aloft.z, 0);
  if (mode !== 'pause') for (const [m, o] of [['pub', pub], ['football', football]]) if (o && o.inside !== (mode === m)) mode = o.inside ? m : mode === m ? 'ride' : mode;
  if (mode === 'football') football.sim(dt);
  if (mode === 'pub') return pub.sim(dt, { go: K.go || touch.on, back: K.brake, left: K.left, right: K.right, turnL: K.turnL, turnR: K.turnR, sprint: K.sprint, slide: touch.steer });
  if (mode === 'ride' && !fly && !spill.on) pub?.sway.ride(I, dt, bike.v);
  if (held()) { I.go = I.hop = false; I.steer = I.brakeHeld = 0; I.brake = bike.v > .1; /* a held brake creeps backwards */ I.grip = 1; if (I.push !== undefined) I.push = 0; }
  if (mode === 'ride') { if (spill.on) spill.update(dt, I); else (fox.on ? fox : bike).update(dt, I, bus); I.hop = false; if (spill.on !== 'fall' && spill.on !== 'mount') knocks(p, dt); const [x0, z0, x1, z1] = ground.bounds; p.x = clamp(p.x, x0 + 6, x1 - 6); p.z = clamp(p.z, z0 + 6, z1 - 6); ground.keepIn(p); if (!spill.on && !fly && !citrus.busy) { const v = together.ram(bike); if (v) { sound.one('crash', clamp(.25 + v * .03, .3, .65)); jar.hit(.35 + v * .03, .03 + v * .004, bike.fwd()); bike.v *= .6; } } bike.boost = together.it && !touch.on ? 1.12 : 1; if (traffic.touch && bike.v > 1) bike.v *= Math.exp(-dt * 7); if (!fox.on) ui.saved.metres += Math.abs(bike.v) * dt; const n = game.update(dt, clock, !fly, !!spill.on); if (n) ui.toast(n.title, n.text, n.note); fox.on ? ui.bones(fox.saved) : ui.trip(game.trip); if (I.push !== undefined && !fly) record.add(dt, p, bike.v, devices.watts, devices.rpm, devices.bpm); ui.sign.tick(dt, bike.v, devices, record); ui.route = game.route; } else if (mode === 'docked') game.update(dt, clock, false);
  traffic.bf = bike.fwd(); traffic.bv = fox.high ? 0 : Math.abs(bike.v); /* 0 on foot: people step round a runner */ if (live) traffic.update(dt, mode === 'still' ? camera.position : p, clock, mode !== 'aloft'); for (const q of traffic.crash.bangs) sound.ears?.once('crash', q.x, q.z, { gain: clamp(q.v / 14, .2, .7), ref: 7, far: 140 }); traffic.crash.bangs.length = 0; { const f = traffic.people; if (f.knock && mode === 'ride') { sound.event('bump', f.knock); /* walking into somebody never ends a drunk ride */ jar.hit(.3 + f.knock * .03, .02 + f.knock * .003, bike.fwd()); bike.v *= .55; } f.knock = 0; if (live && f.falls?.thump) { sound.thud(Math.min(.5, f.falls.thump * .07)); if (spill.on === 'fall') jar.hit(Math.min(.55, f.falls.thump * .08)); } } ground.update(live ? dt : 0); if (live && mode !== 'still') life.update(dt, p.x, p.z, clock, mode === 'aloft', fox.bird ? 0 /* one of them */ : Math.abs(bike.v)); else if (mode === 'still') life.update(dt, camera.position.x, camera.position.z, clock, false, 0);
}
/** The other riders. Runs behind the pause menu too: the server drops whoever says nothing for 5 s. */
function company(raw) {
  const p = bike.pos;
  if (mode !== 'load') together.update(raw, clock, bike, camera, { off: mode === 'docked' || under() || !!citrus?.left || !!fly?.intro || !!fox.bird && fox.on && fox.high /* there is no bird to draw, and a cyclist would ride through the houses below it */, high: mode === 'aloft' || !!fly?.intro, spill: spill.on && !under() && spill.news, people: traffic.people, busy: mode !== 'ride' || fox.on /* nothing knocks a fox or a pigeon off, so they knock nobody off either */ || !!citrus?.busy || !!fly && !spill.on }); ui.tagged(mode === 'ride' && !fly?.intro ? together.tag : null); ui.mine = spill.on ? spill.lie : null; ui.riders = together.list; ui.all = together.all; ui.me = p; if (!!K.talk !== talking) together.talk(talking = !!K.talk); { const v = together.voice; ui.talking(!!(v.talking && v.on && together.code), !!(v.can && together.on)); } ui.online = together.online;
}
function render(raw, dt) {
  const p = bike.pos, live = mode !== 'pause';
  if (pub?.inside) { pub.draw(dt); updateSound(dt); company(raw); if (dry) return; renderer.info.reset(); pub.render(); return keepUp(raw); }
  // camera
  const high0 = camera.position.y; if (mode === 'aloft') aloftCam(camera); else if (mode === 'docked') game.dockTick(dt, camera); else if (mode === 'football') football.draw(); else if ((mode === 'ride' || mode === 'photo') && spill.on) spill.camera(camera, dt, I); else if (mode === 'ride' || mode === 'photo') (fox.on ? fox : bike).camera(camera, dt, I); football?.idle(live ? dt : 0); if (mode === 'photo') { camera.fov = clamp(60 / game.lens, 10, 74); camera.updateProjectionMatrix(); }
  if (fly) { fly.t += dt / fly.d; const k = ease(clamp(fly.t, 0, 1)), to = cam0(); if (fly.t >= 1) fly = null; else { const P = new THREE.Vector3().lerpVectors(fly.from.p, to.p, k); if (fly.intro && self.FROM) { const y = new THREE.Euler().setFromQuaternion(to.q, 'YXZ').y, u = 320 * (1 - k) ** 3; P.set(to.p.x + Math.sin(y) * u, to.p.y + 210 * (1 - k), to.p.z + Math.cos(y) * u); fly.from.q ??= new THREE.Quaternion().setFromEuler(new THREE.Euler(-.6, y, 0, 'YXZ')); } /* a picked start: over the street first, then down, clear of the houses */ else if (fly.intro) { P.y = lerp(fly.from.p.y, to.p.y, 1 - (1 - k) ** 1.6); const a = (1 - k) * 1.1; P.x += Math.sin(a) * 260 * (1 - k); P.z += (1 - k) * -120 * Math.sin(k * 3.1); fly.from.q ??= new THREE.Quaternion().setFromEuler(new THREE.Euler(-.42, Math.PI / 2 + .45, 0, 'YXZ')); } camera.position.copy(P); camera.quaternion.slerpQuaternions(fly.from.q, to.q, fly.intro ? clamp(k * 1.15, 0, 1) : k); camera.fov = lerp(fly.from.f, to.f, k); camera.updateProjectionMatrix(); } }
  if (pub) { if (mode === 'ride' || mode === 'photo') pub.sway.view(camera, pub.haze.tip); pub.haze.hide = mode === 'aloft' || mode === 'football'; }
  if (pub?.wake.on && mode === 'ride') pub.wake.view(camera);
  pub?.outdoors(live ? dt : 0, live && !dry && (mode === 'ride' || mode === 'docked' || mode === 'photo'));
  const high = camera.position.y; const nr = high > 30 ? fox.bird && fox.on && mode !== 'aloft' && !fly ? .2 /* the bird is a metre away, however high it sits */ : clamp(high * .03, 1, 30) : .08; if (Math.abs(camera.near - nr) > nr * .1) { camera.near = nr; camera.updateProjectionMatrix(); } const f = camera.getWorldDirection(new THREE.Vector3()), l = Math.hypot(f.x, f.z) || 1; traffic.look = [f.x / l, f.z / l]; sky.follow(high > 14 && mode === 'aloft' ? { x: aloft.x, z: aloft.z } : camera.position, f.x / l, f.z / l, high); horizon?.update(camera); nearGround(camera.position.x, high, camera.position.z, !finish.level); const far = high > 14 ? 1e9 : q.far, P = camera.position, S = shownAt; if (S.far !== far || S.low !== high < 60 || S.n !== cities.length || Math.abs(P.x - S.x) + Math.abs(P.z - S.z) > 4) { shownAt = { far, low: high < 60, n: cities.length, x: P.x, z: P.z }; for (const c of cities) for (const m of c.group.children) { const s = m.geometry.boundingSphere, d = Math.hypot(s.center.x - camera.position.x, s.center.z - camera.position.z) - s.radius; m.visible = m.userData.near ? d < m.userData.near && high < 60 : d < far || m.geometry.boundingBox.max.y > 70; } }
  { const cx = mode === 'aloft' ? aloft.x : camera.position.x, cz = mode === 'aloft' ? aloft.z : camera.position.z; props.update(cx, cz, clock, high > 60); for (const c of cities) c.update(cx, cz, high > 60); const h = { hours: now.hours }; world.update(cx, cz, clock, high > 60, { elizabeth_tower: h, fortnum_clock: h }); } if (sky.rain.visible = high < 60 && sky.pour > .1) { const [fx, fz] = bike.fwd(), v = mode === 'ride' ? bike.v : 0; sky.rain.update(camera, streets, fx * v, fz * v); }
  if (mode === 'aloft') { ui.mapEl.style.opacity = fly ? 0 : 1; ui.mapEl.style.pointerEvents = fly ? 'none' : ''; if (!fly) ui.layout(camera); } roads.visible = mode === 'aloft' && !fly; if (mode === 'ride') { tW += dt; if (tW > .3) { tW = 0; const [fx, fz] = bike.fwd(); W = streets.where(p.x, p.z, fx, fz); } const q = plaques?.update(dt, p.x, p.z); if (q && !fly && !fox.bird && Math.abs(bike.v) < 3.2 && !ui.saved.plaques.includes(q.id)) { ui.saved.plaques.push(q.id); ui.save(); ui.toast(q.name, q.text && q.text !== q.name ? q.text : 'A plaque on the wall marks this place.', `${ui.saved.plaques.length} of ${plaques.list.length} plaques read`, 7000); } ui.tick(bike, W); tD += dt; if (tD > .066 && !fly) { tD = 0; ui.dial(bike); } tS += dt; if (tS > .4 && !fly) { tS = 0; see(); } below.fadeIn(dt); } if (!peeking) updateSound(dt); if (mode === 'photo') { tS += dt; if (tS > .15) { tS = 0; game.seen = game.subjects(camera); } ui.tags(game.seen || [], camera, ui.saved.album); }
  if (!peeking) company(raw); real.tick(p.x, p.z);
  if (dry) return;
  renderer.info.reset();
  // Rain at night leaves just 0.009 directional light, and dusk none. Auto can reuse that
  // shadow for three frames on the street, between flights and light changes.
  const dim = auto && !fly && high < 14 && sky.sun.intensity < .01;
  renderer.shadowMap.autoUpdate = mode !== 'ride' || sky.sun.shadow.needsUpdate ||
    (dim ? frames % 4 === 0 : finish.level > 0 || frames % 2 === 1);
  jar.draw(camera, () => finish.render(scene, camera, sky.exposure * (horizon?.lift || 1)));
  if (want) { want = false; ui.snapped(game.snap(camera, canvas)); }
  // step down if this machine cannot keep up
  keepUp(raw);
}
function keepUp(raw) {
  if ((mode === 'ride' || mode === 'pub' && !pub.busy) && !document.hidden) { frames++; const d = auto ? pace.frame(raw * 1000, finish.level, !waiting.size && !world.busy && !pieces?.busy) : 0; if (d) quality(['low', 'medium', 'high'][finish.level + d]); }
  else if (mode === 'football' && auto && !document.hidden && football.calm && pace.frame(raw * 1000, finish.level, false) < 0) quality(['low', 'medium', 'high'][finish.level - 1]); // only down, and never in the middle of play
}
function see() {
  if (held()) { door = dock = null; return ui.hint(''); }
  const p = bike.pos; if (!fox.bird) for (const s of SIGHTS) if (!ui.saved.found.includes(s[0])) { const [x, z] = project(s[1], s[2]); if (Math.hypot(x - p.x, z - p.z) < s[3]) { ui.saved.found.push(s[0]); ui.save(); game.unlocks(); ui.marks(); sound.found(); if (s[0] === 'Elizabeth Tower') setTimeout(() => sound.chime(), 700); ui.toast(s[0], s[4], `${ui.saved.found.length} of ${SIGHTS.length} sights`); break; } }
  below.look(); if (spill.on) { dock = door = null; return; }
  now.tick(); const struck = now.struck(); if (ui.toastEl.classList.contains('off')) { const n = !greeted ? null : struck ? [struck(), 'Big Ben is striking the hour.', ''] : real.near(p.x, p.z) || (!said && (said = true, today())); if (n) ui.toast(...n, 8000); }
  dock = game.near(p.x, p.z); const free = !fox.on && !citrus.on && !fox.offered(clock, dock); // a fox is not served, nor given a game, and on a Citrus E leaves the bike
  door = !free ? null : pub?.near(p.x, p.z, bike.v) ? pub : !pub?.wake.on && football?.near(p.x, p.z, bike.v) ? football : null; if (door) ui.hint('<kbd class="tap">E</kbd> ' + (door === pub ? 'Go into the Dog and Duck' : football.invite)); else if (/Dog and Duck|five-a-side/.test(ui.h0 || '')) ui.hint(''); if (door) dock = null; else if (fox.bird) fox.see(); else if (fox.on) { if (dock) fox.visit(dock); const b = fox.bin(p.x, p.z), h = b ? '<kbd class="tap">E</kbd> Scavenge the bin' : dock && Math.abs(bike.v) < 4 ? '<kbd class="tap">E</kbd> Return to cycling' : ''; if (h || /Scavenge|Return to/.test(ui.h0 || '')) ui.hint(h); } else if (fox.offered(clock, dock)) ui.hint(OFFER); else if (ui.h0 === OFFER) ui.hint(''); else if (below.offer(dock)) ui.hint(below.offer(dock)); else if (dock && Math.abs(bike.v) < 6) ui.hint(`<kbd class="tap">E</kbd> Dock at ${dock.name.replace(/[<&]/g, '')}`); else if (/Dock at|the Tube|No Tube/.test(ui.h0 || '')) ui.hint(''); if ((frames & 31) === 0) ui.save();
}
boot().catch(e => { console.error(e); root.innerHTML = '<div class="err"><h1>London could not load</h1><p></p></div>'; root.querySelector('p').textContent = /webgl/i.test(e.message) ? 'This needs a browser with WebGL 2 turned on.' : 'Check your connection, then reload the page.'; });
