// The map comes in pieces. The centre is there from the start; the others, listed here, are fetched and built while you ride towards them, a few milliseconds at a time.
// A piece shares no ground, house or street with the centre. Its files lie in public/data/<id>, made by the same tools (outline.json has the outlines). See docs/PIECES.md
import * as THREE from 'three';
import { fetchPack, readPack, loadRows, project } from './data.js';
import { json, rest, twice } from './net.js';
import { eased } from './step.js';
import { groundSteps } from './ground.js';
import { buildBuildings, signsOf } from './buildings.js';
import { Streets } from './streets.js';
import { settleMore } from './settle.js';
import { BOXES, pieceAt } from './outline.js';
import { lean, sending } from './lean.js';
import { Props } from './props.js';
import { hang } from './plaques.js';
import { Survey, surveyed } from './facade/survey.js';
import { World, forget, replaced } from './world.js';
import { baySteps } from './parking.js';
import { loadOpen, landSteps, openThings } from './road/open.js';
import { Ears } from './sound/ears.js';

/** docks: how many it has, known before it is loaded. */
const PIECES = [{ id: 'east', name: 'East London', docks: 104 }];
/** Where narrowboats lie: lat, lon, metres round it, at most so many. */
const MOORED = { east: [[51.5114, -.0362, 190, 14]] };
/** Metres before the border at which a piece is fetched: two minutes and more of hard pedalling. */
const AHEAD = 1500;
/** Which of a piece's files is being made: tools/piece-bake.mjs opens the game with ?make=layout, green or open. */
const MAKE = new URLSearchParams(location.search).get('make');
/** Until the next picture, or at once if the page is hidden, or becomes so: then there are no pictures. */
const picture = () => new Promise(r => { const ok = () => { cancelAnimationFrame(id); document.removeEventListener('visibilitychange', ok); r(); }, id = requestAnimationFrame(ok); document.addEventListener('visibilitychange', ok); });
const gap = (b, x, z) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));

export class Pieces {
  /** g: what main.js has built: { renderer, scene, camera, ground, cities, streets, sky, horizon, T, ... } */
  constructor(g) { this.g = g; this.next = 0; this.last = null; this.list = PIECES.map(p => ({ ...p, boxes: BOXES[p.id], state: 'far' })); }
  /** Metres to a piece, 0 inside it. */
  far(p, x, z) { return Math.min(...p.boxes.map(b => gap(b, x, z))); }
  /** The piece that has x, z in it, if any. */
  at(x, z) { const id = pieceAt(x, z); return this.list.find(p => p.id === id); }
  /** The corners of all of it, whether loaded or not: [x0, z0, x1, z1]. */
  around(b) { return this.list.flatMap(p => p.boxes).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])], b); }
  /** Docks in the pieces that are not here yet. */
  get waiting() { return this.list.reduce((n, p) => n + (p.state === 'here' ? 0 : p.docks), 0); }
  get busy() { return this.list.some(p => p.state === 'coming'); }
  /** Called all the time with where the rider is, or what the map shows (ahead: 0). */
  update(x, z, ahead = AHEAD) { const t = performance.now(); if (t < this.next) return; this.next = t + 500; for (const p of this.list) if (p.state === 'far' && this.far(p, x, z) <= ahead) this.load(p); }
  /** Fetches and builds a piece, one after the other. hurry: behind a curtain, so without pauses for smooth riding; calm() ends that. */
  load(p, hurry) {
    if (typeof p === 'string') p = this.list.find(q => q.id === p); if (!p.done) { p.state = 'coming'; p.done = this.last = Promise.resolve(this.last).then(() => this.build(p)).then(() => p, e => { const here = p.state === 'here'; console[here ? 'error' : 'warn'](`${p.name}: ${e.stack || e}`); if (here) return p; p.state = 'lost'; p.done = null; /* the edge stays where it was; another try in a minute */ setTimeout(() => { if (p.state === 'lost') p.state = 'far'; }, 60000); return null; }); }
    if (hurry) this.wanted = p; return p.done;
  }
  calm() { this.wanted = null; }
  get quick() { return this.wanted?.state === 'coming' || document.hidden; }
  /** Everything about a piece is made apart from the ride, in a scene, a world and lists of its own. Then it joins the city in one go: nobody ever rides through half of it, and if anything goes wrong before that, the city has not changed. */
  async build(p) {
    const { g } = this, { id } = p, t0 = performance.now(), log = p.log = [], mark = n => log.push([n, Math.round(performance.now() - t0)]); let t = t0, city, light;
    // hands the computer back to the ride whenever a few milliseconds are used up
    const breath = async force => { if (!force && performance.now() - t < (this.quick ? 60 : 7)) return; await (this.quick ? rest() : picture()); t = performance.now(); };
    const scene = new THREE.Group();
    try {
      const pack = n => twice(() => fetchPack(`./data/${id}/${n}.json`)), [g0, b0, s0, extras, layout, open] = await Promise.all([pack('ground'), pack('buildings'), pack('streets'), json(`./data/${id}/extras.json`), MAKE === 'layout' ? null : loadRows(`./data/${id}/layout.json`), MAKE ? null : loadOpen(id)]); await breath(true); const gp0 = readPack(g0, id); await breath(true); const bp = readPack(b0, id); await breath(true); const sp = readPack(s0, id); mark('fetched'); await breath(true);
      const plan = survey(bp, sp, replaced(id)); plan.catch(() => {}); // asked for again below
      const gp = await eased(landSteps(await eased(baySteps(gp0, sp, layout?.rows), breath), open), breath); mark('lawns'); await breath(true);
      const land = await eased(groundSteps(gp, g.T, scene, true), breath); mark('ground'); await breath(true);
      city = buildBuildings(bp, sp, g.T, signsOf(bp, sp), scene, null, replaced(id), await plan); while (!city.step(this.quick ? 60 : 7)) await breath(true); mark('buildings');
      const S = new Streets(sp, land, city.walls, gp); city.walls.length = 0; mark('streets'); await breath(true);
      const world = await new World(scene, S).build(breath, id); mark('landmarks'); await breath(true);
      const P = new Props(sp, scene, g.T, S, world, extras, g.props, id); P.fresh = MAKE === 'layout' || MAKE === 'green'; /* its trees are to be placed anew */ P.ponds = []; { const L = gp.lines('pondedge'); for (let i = 0; i < L.n; i++) { const q = L.of(i); for (let k = 0; k < q.length; k += 2) P.ponds.push([q[k], q[k + 1]]); } }
      openThings(P, open); await P.build(breath, layout); const boats = moored(id, gp); if (boats.length) await world.add('narrowboat', boats, { near: 90, far: 700, maxNear: 3, maxFar: 14 }); mark('things'); await breath(true); const life = await eased(g.life.apart(P, S), breath); await breath(true);
      const joins = sp.head.join, all = await eased(g.streets.joined(S, joins), breath), parked = await eased(g.props.parking.joined(P.parking, all), breath), signs = hang(scene, P.L.plaque || [], extras.plaque || [], id); mark('joints'); await breath(true);
      const road = await g.ground.road.more({ ground: land, streets: S, props: P, gp, sp, all, joins }, breath); mark('paint'); await breath(true);
      const map = await eased(g.map(S, gp), breath), settled = settleMore(land.group, [city.group]); mark('map'); await breath(true);
      const heard = await Ears.survey({ props: P, gp, bp, bounds: land.bounds }, () => breath(true)); mark('ears'); await breath(true); const town = g.traffic.people.town(P.whole, gp.get('cross'), P.bare, S); await breath(true);
      light = await eased(g.sky.apart([bp, g.bp], land.bounds, p.boxes, [...g.props.K.lamp, ...P.K.lamp], [...g.props.K.tree, ...P.K.tree], [g.streets, S], g.props.K.lamp.length), breath); mark('light'); await breath(true);
      await eased(S.tightening(), breath); scene.updateMatrixWorld(true); mark('tight'); await breath(true);
      if (lean) { await eased(sending(g.renderer, g.scene, g.camera, scene), breath); city.uploadTextures(g.renderer); } mark('sent'); await breath(true); await eased(g.streets.ready(S), breath); mark('ready');
      // It is ready. The join waits for nothing, and starts after a picture, so as not to make that one late as well. It only puts lists together: what can fail has been done
      await breath(true); await rest(); const e = g.streets.n; g.streets.extend(S, joins, all); p.state = 'here'; P.s = g.streets; for (const o of [...scene.children]) g.scene.add(o); g.cities.push(city); settled();
      g.world.widen(world); g.props.widen(P, e); g.props.parking.widen(parked); g.life.widen(life); g.ground.widen(land); g.ground.road.widen(road, e); g.traffic.people.widen(town); map(); g.ui.widen(P.docks); g.plaques()?.widen(signs); Ears.widen(g.sound.world.map, heard); g.horizon.widen(p.boxes, city.roofs); city.roofs = null; g.sky.widen(light); g.real.widen(P.L.road_works || []); if (MAKE) Object.assign(p, { ground: land, props: P }); /* for the tools */ mark('joined');
    } catch (e) {
      if (p.state !== 'here') { scene.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh || o.isBatchedMesh) o.dispose(); }); city?.dispose(); light?.town.dispose(); forget(); /* its models have let go of their shapes */ } throw e;
    }
  }
}
/** surveyed() in a worker, or here where there are none. */
const survey = (bp, sp, skip) => new Promise((ok, no) => {
  const some = (p, get, lines) => ({ head: { names: p.head.names }, get: Object.fromEntries(get.map(k => [k, p.get(k)])), lines: Object.fromEntries(lines.map(k => { const { n, at, xy } = p.lines(k); return [k, { n, at, xy }]; })) }); let w; const here = () => { w?.terminate(); try { ok(surveyed(bp, sp, skip, true)); } catch (e) { no(e); } };
  try { w = new Worker(new URL('./facade/survey-worker.js', import.meta.url), { type: 'module' }); w.onerror = here; w.onmessage = ({ data: { survey: s, twice, mh } }) => { w.terminate(); bp.get('mh').set(mh); ok({ survey: Object.assign(Object.setPrototypeOf(s, Survey.prototype), { E: sp.get('edges'), H: bp.get('h'), names: sp.head.names }), twice }); }; w.postMessage({ bp: some(bp, ['rings', 'h', 'mh', 'lm', 'mat'], ['ring']), sp: some(sp, ['edges'], ['edge']), skip }); } catch { here(); }
});
/** Narrowboats along the edge of a dock. */
function moored(id, gp) {
  const L = gp.lines('pondedge'), list = []; for (const [lat, lon, r, most] of MOORED[id] || []) { const [cx, cz] = project(lat, lon), n0 = list.length; for (let i = 0; i < L.n; i++) { const q = L.of(i); for (let k = 2; k < q.length; k += 2) { const [ax, az, bx, bz] = q.slice(k - 2, k + 2), l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, mx = (ax + bx) / 2, mz = (az + bz) / 2; if (l < 24 || Math.hypot(mx - cx, mz - cz) > r) continue; const s = Math.sign((cx - mx) * -uz + (cz - mz) * ux) || 1; for (let j = 0, m = Math.floor(l / 23); j < m && list.length - n0 < most; j++) { const u = (j + .5) * l / m; list.push({ x: ax + ux * u - uz * s * 1.9, y: -.45, z: az + uz * u + ux * s * 1.9, yaw: Math.atan2(ux, -uz) + (j % 3 ? 0 : Math.PI), state: {}, phase: list.length }); } } } }
  return list;
}
