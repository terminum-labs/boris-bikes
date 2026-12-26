// The town's greenery, started by props.js: loads the leaf pictures, grows every kind of tree and plant, and puts them where place.js decided.
import { eased } from '../step.js';
import { json, fromBase64, rest } from '../net.js';
import { hash, loadPack } from '../data.js';
import { KERB } from '../ground.js';
import { Grid } from '../streets.js';
import { CAT } from '../models/index.js';
import { Forest, Copies, Plants } from './forest.js';
import { Lawn } from './lawn.js';
import { load } from './mat.js';
import * as P from './place.js';

function rows(layout) {
  return { trees: fromBase64(layout.trees), plants: fromBase64(layout.plants) };
}

async function loadRows(id) {
  const url = `./data/${id ? id + '/' : ''}green.json`;
  if (!import.meta.env?.PROD) return rows(await json(url));
  const pack = await loadPack(url);
  return { trees: pack.get('trees'), plants: pack.get('plants') };
}

export class Greenery {
  constructor(props) { this.p = props; this.scene = props.scene; this.s = props.s; this.forest = new Forest(this.scene); }
  /** Everything place.js works out. tools/green-place.mjs saves it. */
  layout() { const { p } = this, s = Object.create(this.s); /* the ride's own store of tiles keeps its limit */ s.rasters = Object.assign(new Map(), { delete: () => false }); const pond = new Grid(20); for (const q of p.ponds || []) pond.add(q, q[0], q[1], q[0], q[1]); const wet = (x, z) => { for (const q of pond.near(x, z, 8)) if (Math.hypot(q[0] - x, q[1] - z) < 8) return true; return false; }; return { trees: P.packTrees(P.trees(p.K.tree, s, wet)), plants: P.packPlants(P.plants(s, p.K.tree, p.L, wet)) }; }
  /** Another piece of the map uses the shapes of the forest that is there and keeps its trees and lawn edges ready for widen(). pause: breathes now and then, so that the ride stays smooth. */
  async build(say, pause) {
    const main = this.p.main?.green, breathe = async i => { if (pause && i % 500 === 499) await pause(); }, file = /[?&]bake/.test(location.search) || this.p.fresh ? null : loadRows(this.p.id).catch(e => { if (main) throw e; return null; }), pics = main ? null : load(); if (main) this.forest = main.forest; let L = await file; if (!L) L = rows(this.L = this.layout()); await pics; const F = this.forest, kinds = [];
    for (const k of P.KINDS) { const [id, v] = k.split('/'); if (!CAT[id]) { kinds.push(null); continue; } kinds.push(F.add(id, CAT[id])[+v]); if (kinds.length % 3 === 0) { say?.(); await rest(); } }
    const T = P.unpackTrees(L.trees), all = [], { bare } = this.p; for (const [i, o] of this.p.K.tree.entries()) { await breathe(i); if (bare?.(o.x, o.z)) continue; const [k, sx, sy, pit, tint] = T[i] || (o.grow ? [P.KINDS.indexOf(o.grow[0]), o.grow[1], o.grow[1], o.grow[2], o.grow[3]] : [1, 1, 1, 0, .5]), K = kinds[k]; if (!K) continue; Object.assign(o, { kind: K, sx, sy, scale: sy, tint, phase: hash(o.id, 12), yaw: hash(o.id, 7) * 6.283, y: KERB, tall: P.SIZE[P.KINDS[k]][0] * sy, pit }); all.push(o); this.s.post(o.x, o.z, Math.max(.1, (K.geo.userData.girth || .1) * sx * 1.15)); }
    const pot = F.add('tree_pit', CAT.tree_pit), more = P.PLANTS.map(k => { const [id, v] = k.split('/'); return F.add(id, CAT[id])[+v]; }), wide = o => (o.kind.geo.userData.girth || .1) * o.sx, extra = this.p.greenExtra || [], G = new Plants(all.filter(o => o.pit).length + L.plants.length / 10 + extra.length); say?.(); // every kind is grown now, never while riding
    for (const [i, o] of this.p.K.tree.entries()) { await breathe(i); if (!o.pit) continue; const w = wide(o), k = o.pit === 3 ? Math.max(.7, w / .3) : Math.min(1.5, Math.max(.8, w / .36)), q = o.pit === 3 ? 0 : (this.s.nearest(o.x, o.z, 20, 7)?.dx ?? 1); G.add(pot[o.pit - 1], o.x, o.pit === 3 ? KERB + .012 : KERB, o.z, o.pit === 3 ? o.yaw : Math.acos(Math.max(-1, Math.min(1, q))) * Math.sign(this.s.nearest(o.x, o.z, 20, 7)?.dz || 1), k, 1, o.tint, 0); }
    const plant = (k, x, z, y, yaw, s, tint) => { if (bare?.(x, z)) return; const K = more[k], hedge = K.id === 'hedge'; G.add(K, x, KERB + y + (/hedge|shrub|bed/.test(K.id) ? .01 : 0), z, hedge && tint > .5 ? yaw + Math.PI : yaw, s, hedge ? .95 + tint * .1 : s, hedge ? .4 + tint * .2 : tint, tint); if (/box_ball|planter/.test(K.id)) this.s.post(x, z, .3); else if (hedge && K.v) this.s.post(x, z, .75); };
    P.unpackPlants(L.plants, plant);
    for (const [kind, x, z, y, yaw, s, tint] of extra) plant(P.PLANTS.indexOf(kind), x, z, y, yaw, s, tint); this.p.greenExtra = null;
    if (main) { this.trees = await eased(F.apart(all, G, this.scene), pause); this.rims = await eased(main.lawn.rims(this.s.g), pause); main.lawn.paint(this.s.g); return this; }
    F.plant(all, G); this.lawn = new Lawn(this.s, (geo, max, name) => { const c = new Copies(this.scene, geo, geo.userData.a, max, name); c.m.castShadow = false; return c; }); this.show(); return this;
  }
  widen(G) { this.forest.widen(G.trees); this.lawn.widen(G.rims); }
  /** The camera, the album and the tests look through world.fleets: give them something that looks like one. */
  show() { for (const [id, L] of this.forest.by) { const F = this.forest, list = () => [...F.items.filter(o => o.kind.id === id), ...F.plants.flatMap(P => P.of(id))]; if (!F.items.some(o => o.kind.id === id) && !F.plants.some(P => P.has(id))) continue; const items = c => L.flatMap(k => k[c].items || []); this.p.w.fleets.push({ id, get list() { return list(); }, green: true, o: { live: true, near: 36, far: 84 }, size: L[0].geo.userData.h, a: { get items() { return items('near'); }, meshes: L.map(k => k.near.m) }, b: { get items() { return items('mid'); }, meshes: L.map(k => k.mid.m) } }); } }
  bake(renderer) { this.forest.bake(renderer); }
  update(x, z, t, high) { this.forest.update(x, z, high); this.lawn.update(x, z, high); }
}
