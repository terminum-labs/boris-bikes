// Who is in the pub: the landlady, the regulars, George Orwell in his corner, and the whole club on a Thursday. They are the game's own people (src/people), drawn a second time for each mirror.
import * as THREE from 'three'; import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Crowd, loadBody } from '../../people/crowd.js'; import { solve, stride } from '../../people/pose.js'; import { palette, looks, CAST } from '../../people/cast.js'; import { lathe, merge } from '../../shapes.js'; import { hash, clamp, damp } from '../../data.js'; import { Barmaid } from './barmaid.js'; import { Hand, Arm, GRIP } from './hand.js'; import { Rosie } from './rosie.js'; import { print, INK, opened, part } from './print.js'; import { HERO } from '../../hero.js';
const S = new THREE.Vector3(), W = S.clone(), D = S.clone(), N = S.clone(), q = new THREE.Quaternion(), PI = Math.PI, TAU = PI * 2, wrap = a => a - Math.round(a / TAU) * TAU, thing = (id, bone, parts) => { const g = merge(parts.map(q => q.index ? q.toNonIndexed() : q)); for (const k in g.attributes) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return { id, bone, geo: mergeVertices(g, 1e-5), slot: 0, r: .3, tint: () => false }; };
const pint = (id, body, head, full) => { const y = -.075, top = y + .03 + .105 * full, r = h => .031 + (h - y) * .075; return thing(id, 22, [lathe([[0, y], [.031, y], [r(top), top]], body, 16), lathe([[r(top), top], [r(top + .015), top + .015], [0, top + .014]], head, 16), lathe([[r(top + .015) + .0004, top + .015], [.043, y + .152], [.041, y + .152], [r(top + .015) - .002, top + .015]], 0x8d8068, 16)]); };
const HELD = () => [pint('stout', 0x120705, 0xd9bf94, .9), pint('stoutlow', 0x120705, 0xd9bf94, .45), pint('lager', 0xc98a1a, 0xf6ecd4, .85), pint('lagerlow', 0xc98a1a, 0xf6ecd4, .4), pint('ale', 0x8a3f10, 0xe9d3a8, .7), pint('alelow', 0x8a3f10, 0xe9d3a8, .4)], DRINKS = ['stout', 'lager', 'ale', 'lagerlow', 'stoutlow'];
const REG = [
  { id: 'old_man', name: 'Len', says: ['That stool was mine in 1974. Still is.', 'They keep saying the Genius is better in Dublin. I keep not going.', 'London Ride. Four of them and you shouldn\'t.'] },
  { id: 'trench_woman', name: 'Ros', says: ['I only came in for one. That was Tuesday.', 'You rode here? On one of those? Brave.'] },
  { id: 'gilet_man', name: 'Giles', says: ['I am technically still in a meeting.', 'Try the Polygamy. Then sit down.'] },
  { id: 'shopper_woman', name: 'Pam', says: ['Look at those tiles. They do not make them like that now.', 'See the dog on the wall? He has been holding that duck since 1897.'] },
  { id: 'bomber_man', name: 'Dev', says: ['Who have you got at the weekend?', 'Nil nil. Do not talk to me about it.'] },
  { id: 'biker_woman', name: 'Jo', says: ['Do not even think about riding after three.', 'That table is reserved, before you ask.'] },
];
/** Pub Club's own: in every day of the week, and will tell you about it. */
const FAN = { id: 'hoodie_man', name: 'Pub Club regular', drink: 'lager', fan: true, says: ['You in Pub Club yet? It is pints on a Thursday. That is the whole thing.', 'We are on X. Have a look, I will mind your pint.', 'I am not on commission. I just really like Thursdays.'] };
const CLUB = ['office_woman', 'student_m', 'chore_man', 'trench_woman', 'hoodie_man', 'biker_woman', 'bomber_man', 'shopper_woman', 'gilet_man'], CLUBSAYS = ['It is Thursday. Where else would we be?', 'You found us, then.', 'New here? You are in the right pub.', 'I came last week. Different pub, same people.', 'Mind my pint.', 'pub club, innit.'];

const STAND = [[-.6, -4.95], [-2.2, -7.85], [-.7, -7.55], [-.6, -9.55], [1, -.65], [-.7, -8.55], [-2.1, -5.35], [-1.8, -8.45], [.7, -2.55], [1.2, -6.55], [.6, -4.25], [-1, -8.05], [-1.5, -5.25], [-1.2, -9.85], [.8, -7.05], [.6, -4.75], [.6, -1.95], [0, -6.65], [-1.3, -8.95], [-.6, -5.55], [.9, -5.85], [.6, -5.45], [-1.8, -10.55], [.7, -3.45], [.1, -9.85], [-1.7, -9.45]];
/** The time in London, read with the UTC calls. Intl knows it too, but the first time it is asked it takes 12 ms. Summer time runs from one in the morning on the last Sunday of March to the last of October. */
const inLondon = d => { const y = d.getUTCFullYear(), last = m => { const e = new Date(Date.UTC(y, m + 1, 0, 1)); return e.setUTCDate(e.getUTCDate() - e.getUTCDay()); }; return new Date(+d + (d >= last(2) && d < last(9) ? 36e5 : 0)); };
const thursday = () => { const q = new URLSearchParams(location.search).get('thursday'); return q !== null ? q !== '0' : inLondon(new Date()).getUTCDay() === 4; };

/** The same drawing again, seen in a mirror. */
function twin(crowd, mx) { const o = Object.create(crowd); o.matrix = mx.clone(); o.matrixWorld = mx.clone(); o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.children = []; o.parent = null; o.renderOrder = 12; o.layers = new THREE.Layers(); o.updateMatrixWorld = () => {}; Object.defineProperty(o, 'visible', { get: () => crowd.main.n > 0, set() {} }); return o; }

export class People {
  constructor(room, bike) { this.room = room; this.bike = bike; this.all = []; this.t = 0; }
  /** rest: waits until the next frame, so that making the crowd does not hold the street up. */
  async load(rest) {
    const { room: R } = this, busy = this.busy = thursday(), ids = [...new Set([...REG.map(r => r.id), FAN.id, ...(busy ? CLUB : [])])], get = L => Promise.all(L.map(loadBody)), [own, A, B, me] = await Promise.all([rest().then(() => new Barmaid().load(R.scene, R.mirrors, twin)), get(ids), get(['orwell']), loadBody('student_f')]); this.own1 = own;
    const G = opened(me), arm = { ...me, id: 'arm', v: me.v.slice() }; part(arm, i => G.on(i, [11, 12, 13]) && G.n[i * 4 + 3] !== 1); for (let i = 0; i < me.n; i++) for (let k = 20; k < 24; k++) if (![12, 13].includes(arm.v[i * 24 + k])) arm.v[i * 24 + k] = 11; /* the sleeve alone, up to the shoulder; the hand is hand.js */
    await rest(); const logo = await print(A.find(b => b.id === FAN.id)).catch(e => (console.error('print', e), null)); await rest(); this.crowds = []; const done = new Set([...A, ...B, me].flatMap(b => [b.a, b.x, b.v, b.i]).filter(Boolean).map(d => d.buffer)); for (let i = 0; i < A.length; i += 3) { this.crowds.push(new Crowd(A.slice(i, i + 3), HELD(), 48)); await rest(); } /* three bodies at a time: all of them in one go held the street up for 20 ms */ this.crowds.push(new Crowd(B, HELD(), 2)); await rest(); if (logo) { this.logo = new Crowd([logo], [], 1); this.logo.colours(0, INK); Object.assign(this.logo.material, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); this.crowds.push(this.logo); await rest(); } this.me = new Crowd([{ ...me }], HELD(), 1); await rest(); this.arm = new Crowd([{ ...arm }], [], 1); R.bin?.([...done]); /* the crowds have copied all they need: left lying, these cost a long frame the next time the browser sweeps up */ this.own = palette('student_f', 0, 3); { const c = new THREE.Color(HERO.sleeve); [c.r, c.g, c.b].forEach((v, i) => this.own[16 + i] = v); } /* Rosie's sleeve */ for (const c of [this.me, this.arm]) c.colours(0, this.own); await rest(); this.fist = await new Hand().load(R.scene, [1, 1, 1]); this.sleeve = new Arm(me.J, 11); await rest();
    const S = R.scene; for (const c of [...this.crowds, this.me, this.arm]) { c.castShadow = c.receiveShadow = false; c.under.position.y = -.03; } S.add(...this.crowds, this.arm); this.arm.under.visible = false; this.arm.matrixAutoUpdate = false; for (const mx of R.mirrors) for (const c of [...this.crowds, this.me]) S.add(twin(c, mx));

    this.mirrored(); const { spots } = R; this.lady = this.join('her', { ...spots.bartender, name: 'The landlady', lady: true, home: spots.bartender.z });
    spots.regulars.forEach((s, i) => { const r = REG[i]; this.join(r.id, { ...s, ...r, drink: DRINKS[i % 5], scale: .97 + hash(i, 5) * .06 }); }); this.join('orwell', { ...spots.orwell, name: 'George Orwell', says: ['Ten things make a perfect pub. This one has about eight.', 'I would ask for a quieter table, but this is the quieter table.', 'I hear they number everybody now. At least it is only the bikes.'], drink: 'stout' });
    this.join(FAN.id, { ...spots.fan, ...FAN });
    for (const p of this.all) if (!p.lady && !p.sit) this.block(p); if (busy) this.club(); return this;
  }
  /** Your own hand on what you have, seen past the camera. grip: which of GRIP. thing: where it is. off: how far the hand still is from it. shut: 0 open .. 1 holding. */
  hold(grip, thing, off, shut, camera) {
    const { fist, sleeve } = this, G = GRIP[grip], M = camera.matrixWorld; fist.mesh.visible = true; W.copy(G.at).applyMatrix4(thing).add(off); q.setFromRotationMatrix(thing).multiply(G.q); S.set(.2, -.27, .1).applyMatrix4(M); D.subVectors(W, S); const l = D.length(), most = (sleeve.L1 + sleeve.L2) * .985; if (l > most) S.addScaledVector(D, 1 - most / l); // the shoulder comes along: it is never seen
    sleeve.reach(this.arm.bonesOf(0), S, W, D.set(.75, -1, .1).transformDirection(M), N.set(0, -1, 0).applyQuaternion(q)); fist.place(W, q, sleeve.elbow); fist.pose(G.pose, shut);
  }
  /** You in the mirrors are Rosie, once the street has her; until then somebody of the crowd. */
  mirrored() { const h = this.bike?.hero; if (!this.rosie && h?.L?.play) this.rosie = new Rosie(this.room.scene, h, this.room.mirrors); return this.rosie; }
  block(p) { this.room.walk.blocks.push({ x0: p.x - .13, x1: p.x + .13, z0: p.z - .13, z1: p.z + .13 }); }
  join(id, o) { const C = this.crowds.find(q => q.bodies.some(b => b.id === id)), row = this.all.filter(p => p.c === C).length, b = C?.bodies.find(b => b.id === id), n = this.all.length, p = { id, c: C, b, row, sit: o.seat || 0, look: 0, gest: 0, sip: 0, seed: n * 1.37 + .4, next: 3 + hash(n, 2) * 12, says: [], said: 0, scale: 1, ...o }; this.all.push(p); if (!b) return p; C.colours(row, palette(id, Math.floor(hash(n, 9) * looks(id)), n)); p.s = { ph: 0, v: 0, go: 0, t: 0, seed: p.seed, scale: p.scale, gait: 1, stoop: CAST[id].stoop || 0, sway: .8, L: p.sit ? 'lap' : null, R: 'coffee', sit: p.sit, wide: 0, nod: 0, lean: p.sit ? .04 : 0 }; return p; }
  /** Thursday: the club stands wherever that leaves a way from the door to the bar, the back room and out again, and nobody between the customer and the pumps. */
  club() {
    const put = STAND.map(([x, z], n) => { const p = this.join(CLUB[n % CLUB.length], { x, z, yaw: 0, name: 'pub club', says: [CLUBSAYS[n % CLUBSAYS.length]], drink: DRINKS[(n * 3 + 1) % 5], scale: .95 + hash(n, 71) * .09 }); this.block(p); return p; });
    for (const p of put) { const m = this.all.filter(q => q !== p && !q.lady).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; p.yaw = Math.atan2(m.x - p.x, -(m.z - p.z)) + (hash(p.seed, 3) - .5) * .5; p.chat = 1; }
  }
  /** Whoever you have walked up to and are looking at, if they have something to say. */
  facing(a) { let best = null, bd = 1.55; for (const p of this.all) { if (!p.says.length) continue; const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz); if (d < bd && (dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw)) / (d || 1) > .82) { best = p; bd = d; } } return best; }
  /** Whether you are looking at Pub Club's regular, or at one of their chalkboards. */
  advert(a) { return !!this.facing(a)?.fan || this.room.boards.some(([x, z, n]) => { const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); return d < 1.5 && -dz * n > .1 && (dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw)) / d > .86; }); }
  line(p) { return p.says[p.said++ % p.says.length]; }
  /** a: you { x, z, yaw, v }. hand: null or { sip } while you hold something. */
  update(dt, a, hand) {
    this.t += dt; const L = this.lady, want = L.want ?? L.home, gap = want - L.z, fast = Math.sign(gap) * Math.min(1, 2.1 * Math.sqrt(Math.abs(gap))); L.vz = (L.vz || 0) + clamp(fast - (L.vz || 0), -3.2 * dt, 3.2 * dt); /* sets off and pulls up like somebody with weight */ let step = L.vz * dt; if (Math.abs(gap) < .004 && Math.abs(L.vz) < .15 || step * gap > gap * gap) { step = gap; L.vz = 0; } L.z += step; L.gap = want - L.z; this.own1.update(dt, L, { x: a.x, y: 1.62 - (a.dip || 0) * .2, z: a.z }, L.job, Math.max(0, (L.speak || 0) - this.t));
    for (const c of [...this.crowds, this.me, this.arm]) c.begin();
    for (const p of this.all) {
      const { c: C, b, s } = p; if (!b) continue; const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz), rel = wrap(Math.atan2(dx, -dz) - p.yaw), see = d < 1.9 && Math.abs(rel) < 1.5; p.look = damp(p.look, see ? clamp(-rel, -1.1, 1.1) : Math.sin(this.t * .23 + p.seed * 7) * .28, see ? 6 : 2, dt); s.nod = damp(s.nod, see ? -.03 : 0, 4, dt); p.gest = damp(p.gest, p.chat && Math.sin(this.t * .5 + p.seed * 3) > .2 || p.speak > this.t ? .8 : 0, 4, dt);
      { p.next -= dt; if (p.next < 0) p.next = 9 + hash(p.row, Math.floor(this.t)) * 14; const u = 2.6 - p.next; p.sip = p.next < 2.6 ? Math.sin(clamp(u / 2.6, 0, 1) * PI) ** .7 : 0; }
      s.t = this.t + p.seed * 20; s.look = p.look * (1 - p.sip * .8); s.sip = p.sip; s.gest = p.gest;
      if (d < 4.5 || !((this.frame + p.row) % 3) || !p.done) { solve(b, s, C.bonesOf(p.row)); p.done = 1; } C.place(p.row, p.x, 0, p.z, p.yaw, p.scale, 1, b.layer); C.add(C.main, b.lods[0], p.row); C.add(C.main, C.items[p.drink], p.row); C.stand(p.row, b, .9, p.sit); if (p.fan && this.logo) { const L = this.logo; L.bonesOf(0).set(C.bonesOf(p.row)); L.place(0, p.x, 0, p.z, p.yaw, p.scale, 1, 0); L.add(L.main, L.bodies[0].lods[0], 0); } }
    this.frame = (this.frame || 0) + 1;
    { const C = this.me, b = C.bodies[0], q = this.mine ??= { ph: 0, v: 0, go: 0, t: 0, seed: 3, scale: 1, gait: 1, stoop: 0, sway: 1 }; q.t = this.t; const v = Math.hypot(a.v, a.s); q.go = damp(q.go, v > .15 ? 1 : 0, 9, dt); q.v = v; q.skew = v > .15 ? Math.atan2(a.s, a.v) : q.skew || 0; q.ph = (q.ph + v * dt / stride(Math.max(v, .4), b.H, 1)) % 1; q.R = hand ? 'coffee' : null; q.sip = hand?.sip || 0; q.nod = -a.pitch * .6; solve(b, q, C.bonesOf(0)); if (this.mirrored()) this.rosie.update(dt, this.t, b, C.bonesOf(0), q, a, hand); C.place(0, a.x, 0, a.z, a.yaw, 1, 1, 0); if (!this.rosie) C.add(C.main, b.lods[0], 0); if (hand?.held && C.items[hand.held]) C.add(C.main, C.items[hand.held], 0); }
    if (hand) { const C = this.arm; C.place(0, 0, 0, 0, 0, 1, 1, 0); C.add(C.main, C.bodies[0].lods[0], 0); } else this.fist.mesh.visible = false;
    for (const c of [...this.crowds, this.me, this.arm]) c.end(); this.arm.under.visible = false;
  }
}
