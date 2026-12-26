// Fox Mode: the red fox as a way of getting about. docs/FOX.md says how it fits in.
// The fox takes over the bike's place in the world (bike.pos, yaw, v, camYaw), so the map, traffic, streets, jobs and sound follow it without knowing.
// bike.js still decides everything about bikes: while the fox is out, bike.update and bike.pose are not called and the bike and its rider are out of sight.
import { clamp, damp, lerp, angleTo } from '../data.js';
import { fresh } from '../world.js';
import { single, streetAt } from '../kit.js';
import { shedAll } from '../lean.js';
import { strides } from '../models/red_fox.js';
import { Grid } from '../streets.js';
import { FEATS, FOUND, done, rummage } from './feats.js';

export const RUN = 12 / 3.6, SPRINT = 35 / 3.6; // m/s
export const RINGS = 3, WITHIN = 5, OFFER = '<kbd class="tap">E</kbd> Reject modernity. Return to fox.'; // the way in: ring this often, within this many seconds, by a dock, at night
const SIZE = 1.12, R = .2, FAR = 1.7, LENS = .82, ASIDE = .3, EYES = .35, PAWS = .18; // how big; how wide against walls; how far back, how high and how far to the right the camera hangs, so that the fox does not hide what it is after; how high the eyes are; how far the paws are from the middle, to the front and to the back
const quiet = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const pick = L => L[Math.floor(Math.random() * L.length)];
const EMPTY = { unlocked: false, bones: [], scraps: 0, bins: 0, intercepted: 0, screams: 0, overtaken: 0, metres: 0, docks: [], feats: [] };

export class Fox {
  /** o: { scene, bike, streets, props, traffic, sound, ui, lean, prepare } */
  constructor(o) {
    Object.assign(this, o); this.on = false; this.view = 0; this.t = 0; this.stride = 0; this.turn = 0; this.gallop = 0; this.cry = 0; this.eat = 0; this.dash = false; this.back = null; this.x0 = this.z0 = 1e9; this.rings = []; this.until = 0; this.emptied = new Set(); this.ahead = new WeakSet(); this.tell = 0;
    this.saved = this.ui.saved.fox = { ...structuredClone(EMPTY), ...this.ui.saved.fox };
  }
  get all() { return { docks: this.docks() }; }

  // ---- the model
  /** The street's own red fox, in brighter orange and with rather more tail. */
  load() { return this.loading ??= fresh('red_fox').then(async c => {
    for (const p of c.list) { const a = p.geo.attributes.color; if (!a) continue; for (let i = 0; i < a.count; i++) { const r = a.getX(i), g = a.getY(i), b = a.getZ(i), k = clamp((r - b * 2.2) / (r + 1e-4) * 1.6, 0, 1); /* rust only: chest, socks and ears stay as they are */ if (k) a.setXYZ(i, Math.min(1, r * lerp(1, 1.5, k)), g * lerp(1, 1.12, k), b * lerp(1, .6, k)); } }
    const m = this.model = single(c); m.name = 'fox'; m.rotation.order = 'YXZ'; m.scale.setScalar(SIZE); m.J.tail.scale.set(1.5, 1.45, 1.2); if (this.lean) shedAll(m); await this.prepare?.(m); m.visible = this.on; this.scene.add(m); return m;
  }).catch(e => { this.loading = null; /* the next try loads again */ throw e; }); }

  // ---- turning into a fox and back
  /** The rider rang at x, z. True once the bargain is on offer. */
  rung(t, night, dock) { if (!night || !dock) { this.rings.length = 0; return false; } this.rings = [...this.rings.filter(q => t - q <= WITHIN), t]; if (this.rings.length < RINGS) return false; this.rings.length = 0; this.until = t + 15; this.by = dock; this.load(); return true; }
  /** Only by the dock where she rang: riding on declines it, for good. */
  offered(t, dock) { if (dock !== this.by) this.until = 0; return !this.on && t < this.until; }
  async become() {
    if (this.on) return; this.until = 0; this.on = this.traffic.fox = this.traffic.people.fox = true; const B = this.bike, L = B.lampL; B.afoot = true; B.v = B.lean = 0; /* the other riders are told how far she leans */ B.air = B.vy = 0; this.reset(); this.saved.unlocked = true;
    this.scene.add(L, L.target); L.intensity = 0; /* the lamp goes dark but stays in the scene: one light fewer would rebuild every shader */ this.show(); this.check(); this.ui.save(); await this.load(); this.show();
  }
  leave() { if (!this.on) return; this.on = this.dash = this.traffic.fox = this.traffic.people.fox = false; const B = this.bike, L = B.lampL; B.afoot = false; B.root.add(L, L.target); this.show(); B.place(B.pos.x, B.pos.z, B.yaw); B.pose(.001); this.ui.save(); }
  show() { const B = this.bike; B.root.visible = !this.on; if (B.hero) B.hero.root.visible = !this.on; if (this.model) { this.model.visible = this.on; if (this.on) this.pose(0); } }
  reset() { this.turn = this.gallop = this.cry = this.eat = this.howl = this.nod = this.tilt = this.lift = 0; this.back = null; this.x0 = this.z0 = 1e9; /* what she rode since is not the fox's */ }

  // ---- moving
  update(dt, I, bus) {
    const B = this.bike, S = this.streets, p = B.pos, fast = I.sprint || this.dash; this.t += dt; const x0 = p.x, z0 = p.z, went = Math.hypot(x0 - this.x0, z0 - this.z0); this.x0 = x0; this.z0 = z0; if (went < 2) { B.dist += went; this.saved.metres += went; } /* since the step before, whose end the edge of the map may have moved */ this.cry = Math.max(0, this.cry - dt); this.eat = Math.max(0, this.eat - dt); const want = this.eat > 0 ? 0 : I.go ? fast ? SPRINT : RUN : 0;
    if (I.brake) B.v = B.v > .1 ? Math.max(0, B.v - 16 * dt) : damp(B.v, I.brakeHeld > .5 ? -.9 : 0, 5, dt); else if (B.air <= 0) B.v += clamp(want - B.v, -(want ? 7 : 9) * dt, 9 * dt);
    // paws grip where tyres would lean: a turn starts at once, and works standing still
    const q = clamp(Math.abs(B.v) / SPRINT, 0, 1); this.turn = damp(this.turn, I.steer * lerp(3.3, 2.1, q) * (B.air > 0 ? .4 : 1), 13, dt); B.yaw += this.turn * dt; B.steer = this.turn * .1;
    // small steps, so that a sprint cannot pass through a railing
    const n = Math.max(1, Math.ceil(Math.abs(B.v) * dt / .12)); for (let i = 0; i < n; i++) { const [fx, fz] = B.fwd(), x = p.x, z = p.z; p.x += fx * B.v * dt / n; p.z += fz * B.v * dt / n; const h = S.resolve(p, R) || S.bumpPosts(p, R * .7); if (!h) continue; if (!S.clear(x, z, p.x, p.z)) { p.x = x; p.z = z; B.v = 0; break; } /* pushed out of one wall and into the next: stay put */ const into = -(fx * h.nx + fz * h.nz) * Math.sign(B.v || 1); if (into > .8) { if (B.v > 5) bus('bump', B.v * .5); B.v *= .1; break; } if (into > 0) B.v *= 1 - into * .25 / n; }
    const g = S.height(p.x, p.z); if (I.hop && B.air <= 0) { B.vy = 3.4; B.air = .01; } if (B.air > 0) { B.air += dt; B.y += (B.vy - 4.905 * dt) * dt; /* as high at any frame rate */ B.vy -= 9.81 * dt; if (B.y <= g && B.vy < 0) { B.y = g; B.air = 0; this.sound.paw(0, 9); } } else B.y = damp(B.y, g, 18, dt);
    const v = Math.abs(B.v); this.gallop = damp(this.gallop, B.air > 0 ? 1 : clamp((v - 4.2) / 2.6, 0, 1), 7, dt); const was = Math.floor(this.stride * 4), k = this.pace(); if (k > .1 && B.air <= 0) this.stride += strides(k, this.gallop) * dt * (B.v < 0 ? -1 : 1); /* backwards, the paws go the other way round */ const now = Math.floor(this.stride * 4); if (now !== was) this.sound.paw(Math.abs(now), v);
    B.mph = Math.round(v * 2.23694); this.overtake(); this.pose(dt); if ((this.tell -= dt) <= 0) { this.tell = 1; this.check(); }
  }
  /** How fast the paws have to go, by the model's own measure: a larger fox needs fewer strides, and one that turns on the spot still has to step round. */
  pace() { return (Math.abs(this.bike.v) + Math.abs(this.turn) * PAWS) / SIZE; }
  pose(dt) {
    const m = this.model, B = this.bike, S = this.streets, p = B.pos; streetAt(dt, p.x, p.z, S); if (!m) return; const v = Math.abs(B.v), up = B.air > 0, [fx, fz] = B.fwd();
    // front and hind paws can stand on different levels: across a kerb the body slopes with them
    const hf = S.height(p.x + fx * PAWS, p.z + fz * PAWS), hh = S.height(p.x - fx * PAWS, p.z - fz * PAWS); this.tilt = damp(this.tilt, up ? clamp(B.vy * .12, -.35, .4) : Math.atan((hf - hh) / (PAWS * 2)), 22, dt); this.lift = damp(this.lift, up ? 0 : (hf + hh) / 2 - B.y, 22, dt);
    m.position.set(p.x, B.y + this.lift, p.z); m.rotation.set(this.tilt, -B.yaw - this.turn * .05, -this.turn * v * .011);
    m.tick(this.t, { speed: this.pace(), gallop: this.gallop, stride: this.stride }); const J = m.J, h = J.head.rotation; J.tail.rotation.y -= this.turn * .16;
    const k = this.howl = damp(this.howl, this.cry > .15 ? 1 : 0, 12, dt), e = this.nod = damp(this.nod, this.eat > .15 ? 1 : 0, 12, dt); // into a scream or a bin and out again, without a jump
    if (k > .001) h.set(lerp(h.x, .62 + .03 * Math.sin(this.t * 60), k), h.y * (1 - k), h.z * (1 - k)); if (e > .001) h.set(lerp(h.x, -.95 + .13 * Math.sin(this.t * 22), e), lerp(h.y, .12 * Math.sin(this.t * 5), e), h.z * (1 - e));
  }
  /** V: from behind, or through the fox's own eyes. */
  look() { this.view = this.view ? 0 : 1; }
  /** How far the camera can go from x, z before it meets a wall, up to far. The bike's own rule (feel.js) keeps 34 cm away from walls, but a fox runs along them at 20. */
  free(x, z, dx, dz, far) { const q = {}, shut = d => { q.x = x + dx * d; q.z = z + dz * d; return this.streets.resolve(q, .16); }; for (let b = .08; b < far; b += .12) if (shut(b)) { let a = Math.max(0, b - .12); for (let i = 0; i < 5; i++) { const d = (a + b) / 2; if (shut(d)) b = d; else a = d; } return a; } return far; }
  camera(cam, dt, I) {
    const B = this.bike, S = this.streets, p = B.pos, v = Math.abs(B.v), m = quiet.matches ? 0 : 1; B.camYaw += angleTo(B.camYaw, B.yaw) * (1 - Math.exp(-dt * 7)); if (!I.looking) { B.look = damp(B.look, I.back ? 2.9 : 0, I.back ? 9 : 2.6, dt); B.camPitch = damp(B.camPitch, 0, 2.2, dt); }
    let c = this.back; if (!c || Math.hypot(c.x - p.x, c.z - p.z) > 4) c = this.back = { x: p.x, z: p.z, y: B.y, d: FAR, o: ASIDE }; c.x = damp(c.x, p.x, 26, dt); c.z = damp(c.z, p.z, 26, dt); c.y = damp(c.y, B.y, 9, dt); const a = B.camYaw + B.look, sx = Math.sin(a), sz = -Math.cos(a); cam.rotation.order = 'YXZ';
    const room = (q, dx, dz, far) => Math.min(this.free(q.x, q.z, dx, dz, far), B.feel.room(q.x, .5, q.z, dx, dz, far, 1e-9 /* only what drives and parks */));
    if (this.view) { const n = Math.min(.52, room(p, sx, sz, .6)); if (this.model) this.model.visible = n > .4 && Math.cos(a - B.yaw) > -.3; /* pushed back by a wall, or looking round, the eyes would be inside its own head or tail */ cam.position.set(p.x + sx * n, c.y + EYES + Math.sin(this.stride * 6.283) * .012 * this.gallop * m, p.z + sz * n); cam.rotation.set(-.02 + B.camPitch, -a, -this.turn * .012 * m); B.feel.zoom(cam, 72 + v * .8 * (m || .3), dt); cam.updateProjectionMatrix(); return; }
    if (this.model) this.model.visible = true; const free = room(c, -sx, -sz, FAR); c.d = free < c.d ? free : damp(c.d, free, 3, dt); const sees = (o, d = c.d) => S.clear(p.x, p.z, c.x - sx * d - sz * o, c.z - sz * d + sx * o); /* from where she is: c lags behind when she runs */ if (!sees(0)) { let a = 0, b = c.d; for (let i = 0; i < 5; i++) { const d = (a + b) / 2; if (sees(0, d)) a = d; else b = d; } c.d = a; } const w = { x: c.x - sx * c.d, z: c.z - sz * c.d }; let side = this.free(w.x, w.z, -sz, sx, ASIDE * c.d / FAR * (cam.aspect < .8 ? .5 : 1)); if (!sees(side)) { /* past a corner, and the corner is in between */ let a = 0; for (let i = 0; i < 5; i++) { const o = (a + side) / 2; if (sees(o)) a = o; else side = o; } side = a; } c.o = side < c.o ? side : damp(c.o, side, 3, dt); const x = w.x -= sz * c.o, z = w.z += sx * c.o; S.bumpPosts(w, .14); S.resolve(w, .16); if (!S.clear(x, z, w.x, w.z) || !S.clear(p.x, p.z, w.x, w.z)) { w.x = x; w.z = z; } /* a post pushed it into the wall: rather close to the post */
    cam.position.set(w.x, Math.max(c.y + .12, S.height(w.x, w.z) + .12, c.y + LENS + (1 - c.d / FAR) * .5 - B.camPitch * 1.1), w.z); cam.rotation.set(-.24 - (1 - c.d / FAR) * .3 + B.camPitch * .8, -a, 0); B.feel.zoom(cam, (cam.aspect < .8 ? 76 : 66) + v * .9 * (m || .3), dt); cam.updateProjectionMatrix();
  }

  // ---- what foxes do
  scream() { if (this.cry > .45) return; this.cry = 1; this.saved.screams++; const p = this.bike.pos; this.sound.scream(); this.traffic.people.bell(p.x, p.z); this.check(); }
  munch() { this.eat = 1.1; this.bike.v = 0; this.sound.munch(); }
  bin(x, z) { const { L } = this.props, all = [L.litter_bin, L.things?.wheelie_bin, L.things?.trade_bin].filter(Boolean), n = all.reduce((a, l) => a + l.length, 0); if (this.binned !== n) { /* 14,221 of them in the centre, more with every piece of the map: 1 MB that riders do without */ this.binned = n; this.bins = new Grid(16); for (const l of all) for (const b of l) this.bins.add(b, b.x, b.z, b.x, b.z); } let b = null, bd = 2.4; for (const q of this.bins.near(x, z, bd)) { if (this.emptied.has(q)) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } return b; }
  /** Heads into the bin. r decides what is there. A bin stays empty until the next visit to London. */
  scavenge(b, r = Math.random()) { const s = this.saved, what = rummage(r), [name, line] = pick(FOUND[what]); this.emptied.add(b); s.bins++; if (what === 'bone') s.scraps++; this.munch(); this.ui.save(); this.ui.toast(name, line, `${s.bins} ${s.bins === 1 ? 'bin' : 'bins'} scavenged`, 3200); this.check(); return what; }
  /** Passing a dock is enough. Nothing is hired, returned or paid. */
  visit(d) { const L = this.saved.docks; if (!L.includes(d.name)) { L.push(d.name); this.check(); } }
  /** A cyclist who was in front, going the same way and pedalling, is now behind. */
  overtake() { const B = this.bike, [fx, fz] = B.fwd(); for (const c of this.traffic.v) { if (this.traffic.types[c.t].id !== 'hire_cyclist') continue; const x = c.x - B.pos.x, z = c.z - B.pos.z, f = x * fx + z * fz, side = Math.abs(x * -fz + z * fx); if (side > 6 || Math.abs(f) > 9 || c.v < 1 || Math.sin(c.yaw) * fx - Math.cos(c.yaw) * fz < .75) { this.ahead.delete(c); continue; } if (f > .8) this.ahead.add(c); else if (f < -.8 && this.ahead.delete(c) && B.v > c.v) { this.saved.overtaken++; this.check(); } } }
  /** Hands out what has been earned, one notice at a time. */
  check() { const s = this.saved, L = FEATS.filter(f => !s.feats.includes(f.id) && done(f, s, this.all)); if (!L.length) return; for (const f of L) s.feats.push(f.id); this.ui.save(); L.forEach((f, i) => setTimeout(() => { this.ui.toast(f.name, f.why + '.', `${s.feats.length} of ${FEATS.length} fox achievements`, 4200); this.sound.found(); }, 3400 * (i + 1))); }
}
