// What goes wrong on the way home: falling off, and waking up somewhere else in London with the bike beside you.
import * as THREE from 'three';
import { project, clamp, lerp } from '../../data.js';
import { model } from '../../world.js';
import { single } from '../../kit.js';
import { merge, lathe, rbox } from '../../shapes.js';
import { OUT } from './drunk.js';

const HARD = 5, BLACK = 4; // metres a second into something solid: 11 mph. From this many pints on, you do not remember getting up
const CALM = 4, R = Math.PI / 180, quiet = matchMedia('(prefers-reduced-motion: reduce)'), smooth = t => (t = clamp(t, 0, 1)) * t * (3 - 2 * t), frame = () => new Promise(r => document.hidden ? setTimeout(r, 50) : requestAnimationFrame(r));
/** How shut the eyes are as they open, [second, how far]: two slow blinks. */
const BLINK = [[0, 1], [.8, .5], [1.15, 1], [1.2, 1], [1.9, .2], [2.1, 1], [2.15, 1], [2.75, 0], [99, 0]], blink = t => { const i = BLINK.findIndex(q => t < q[0]), [t0, a] = BLINK[i - 1], [t1, b] = BLINK[i]; return lerp(a, b, smooth((t - t0) / (t1 - t0))); };
/** eye: lat, lon, height, compass bearing, pitch and roll in degrees. boat: right, up and back on its deck, what to look at, pitch and roll. bike: lat, lon, bearing. by: something left beside you, as [what, forward, right]. */
const SPOTS = [
  { id: 'fountain', name: 'Trafalgar Square', line: 'In the fountain. Both shoes are still on.', eye: [51.508095, -.12848, 1, 150, 20, 9], bike: [51.50815, -.12856, 250] },
  { id: 'lion', name: 'Nelson’s Column', line: 'At the feet of a lion. It has seen worse.', eye: [51.50762, -.12812, .5, 40, 16, -10], bike: [51.50760, -.12822, 200], by: ['cone', 1.9, -.6] },
  { id: 'bench', name: 'Chelsea Embankment', line: 'A bench by the Thames. The camels held it up all night.', eye: [51.483559, -.164696, 1.15, 228, 7, 11], bike: [51.483585, -.164700, 258], street: true },
  { id: 'roundabout', name: 'Hyde Park Corner', line: 'The middle of the roundabout. Nobody could get across to wake you.', eye: [51.50235, -.15110, .5, 60, 16, -9], bike: [51.50232, -.15125, 90], by: ['cone', 2, .5] },
  { id: 'palace', name: 'Buckingham Palace', line: 'The guard saw everything, and is not allowed to say.', eye: [51.50155, -.14125, .5, 235, 11, 10], bike: [51.501526, -.141273, 150] },
  { id: 'park', name: 'St James’s Park', line: 'Deckchairs cost money. The grass was free.', eye: [51.50293, -.13194, .5, 250, 7, -11], bike: [51.50291, -.13190, 60], by: ['chips', 1.5, .3] },
  { id: 'harrods', name: 'Harrods', line: 'First in the queue. The sale starts in March.', eye: [51.50000, -.16285, .5, 215, 15, 9], bike: [51.50003, -.16281, 45] },
  { id: 'eros', name: 'Piccadilly Circus', line: 'Under Eros, with the lights left on all night.', eye: [51.51002, -.13455, .55, 340, 13, -8], bike: [51.50999, -.13450, 60], by: ['chips', 2, -.1] },
];
/** Only after the twelfth pint. These end with being put down by the bike. */
const RARE = [
  { id: 'barge', name: 'The Thames, off the Tower', line: 'A sailing barge. The crew took you for cargo.', boat: [1.5, 2.6, -5, [51.5055, -.0754], 10, 8], bike: [51.507524, -.078327, 0], then: 'They put you ashore at Tower Pier.' },
  { id: 'belfast', name: 'HMS Belfast', line: 'You seem to have joined the Navy.', eye: [51.506359, -.080419, .6, 100, 9, -9], bike: [51.507524, -.078327, 0], then: 'The Navy has put you off at the Tower.' },
  { id: 'nelson', name: 'The top of Nelson’s Column', line: 'Fifty metres up. Nelson has not said a word.', eye: [51.50771, -.12796, 47.5, 175, -6, 7], bike: [51.50752, -.12800, 180], then: 'Down again. Best not to ask how.' },
];

export class Wake {
  constructor(pub, g) {
    this.pub = pub; this.g = g; this.on = false; this.phase = null; this.t = this.calm = this.lid = 0; this.P = new THREE.Vector3(); this.V = new THREE.Vector3(); this.Q = new THREE.Quaternion(); this.q = new THREE.Quaternion(); this.E = new THREE.Euler(0, 0, 0, 'YXZ');
    this.lids = document.createElement('div'); this.lids.className = 'lids'; this.lids.innerHTML = '<i></i><i></i>'; g.root.append(this.lids);
    // a traffic cone, made now so that its material is ready with all the others
    const O = 0xe84a17, cone = new THREE.Mesh(merge([rbox(.4, .4, .045, .05, 0x1d1e20, 0, .023, 0, Math.PI / 2), lathe([[.15, .045], [.115, .25]], O, 20), lathe([[.115, .25], [.083, .44]], 0xe8e6de, 20), lathe([[.083, .44], [.032, .74], [0, .745]], O, 20)]), g.bike.simple.material); cone.castShadow = cone.receiveShadow = true; cone.visible = false; g.scene.add(cone); this.things = { cone };
    pub.onPint.push(() => { if (pub.drunk.row >= OUT) this.out(); });
  }
  // ---- how it starts
  /** The bike hit something at v metres a second. */
  bump(v) { const { drunk, inside } = this.pub; if (this.on || this.calm > 0 || v < HARD || !drunk.level || inside) return; if (drunk.level >= BLACK) this.out(true); else this.fall(); }
  begin(phase) { this.on = true; this.phase = phase; this.t = 0; }
  fall() {
    const { bike: B, streets, sound, ui } = this.g, { pos } = B, [fx, fz] = B.fwd(), free = s => !streets.resolve(this.V.set(pos.x - fz * s, 0, pos.z + fx * s), .35); this.begin('fall'); this.side = !free(1) && free(-1) ? -1 : 1; sound.thud(.5); ui.hint('');
  }
  /** Out cold: after a hard knock, or slowly, at the end of the last pint. */
  out(knock = false) { if (this.on) return; this.rare = !knock; this.knock = knock; if (knock) this.fall(); else this.begin('tip'); }

  // ---- while it lasts
  update(dt) {
    if (!this.on) { if (this.calm > 0) this.calm -= dt; return; } const T = this.t += dt, { bike, sound, ui } = this.g, Z = this.pub.haze, p = this.phase, still = quiet.matches, at = t => T > t && T - dt <= t, fade = (t, sec) => clamp((T - t) / sec, 0, 1); bike.v = 0;
    if (p === 'fall') { if (at(.3)) sound.event('bump', 9); if (this.knock) { this.shut(fade(.55, .3)); if (T > .95) this.dark(); } else { if (still) this.shut(fade(0, .25) - fade(1.7, .4)); if (T > 2.7) this.end(); } }
    else if (p === 'tip') { if (at(2.2)) sound.thud(.5); const k = fade(.7, 2.3); if (!still) Z.tip = k; this.shut(still ? k : fade(2.54, .46)); if (T > 3.15) this.dark(); }
    else if (p === 'look') { const s = this.spot; this.shut(still ? 1 - fade(0, .8) : blink(T)); if (at(.9)) ui.toast(s.name, s.line, this.lost ? 'Your job went to somebody else.' : '', 7500); if (T > (s.then ? 6.2 : 4.6)) this.begin(s.then ? 'close' : 'rise'); }
    else if (p === 'close') { this.shut(fade(0, .35)); if (T > .4) this.ashore(); }
    else if (p === 'rise') { if (T > 2) { bike.rider(true); this.end(); } }
    else if (p === 'land') { this.shut(1 - fade(0, .7)); if (T > .9) this.end(); }
  }
  /** 0 open, 1 shut. With reduced motion a plain fade. */
  shut(k) { if (k === this.lid) return; this.lid = k; const { style, children } = this.lids; style.visibility = k ? 'visible' : 'hidden'; style.opacity = quiet.matches ? k : ''; [...children].forEach((e, i) => { e.style.transform = `translateY(${quiet.matches ? 0 : ((1 - k) * (i ? 118 : -118)).toFixed(1)}%)`; }); }
  end() { this.on = false; this.phase = null; this.calm = CALM; this.shut(0); this.g.ui.riding(true); }

  // ---- in the dark
  /** Nothing repeats until every place has been seen. */
  choose() { const S = this.g.ui.saved, [k, L] = this.rare ? ['wokeRare', RARE] : ['woke', SPOTS], full = (S[k] || []).length >= L.length, seen = full ? [] : S[k] || [], not = full ? S[k].slice(-1) : seen, free = L.filter(s => !not.includes(s.id)), s = this.next || free[Math.floor(Math.random() * free.length)]; this.next = null; S[k] = [...seen, s.id]; return s; }
  async dark() {
    this.begin('dark'); this.shore = this.knock = false; this.shut(1); const { pub, g } = this, { bike: B, ui, game, streets, traffic, props } = g, s = this.spot = this.choose(), J = game.job, [x, z] = project(...s.bike), q = s.street && streets.nearest(x, z, 200, 5); pub.haze.tip = 0; if (pub.inside) pub.out(); pub.drunk.set(1); ui.riding(false); ui.hint(''); ui.toastEl.classList.add('off');
    if (q) B.place(q.x + q.dz * 1.6, q.z - q.dx * 1.6, Math.atan2(q.dx, -q.dz)); else B.place(x, z, s.bike[2] * R); B.rider(false); traffic.clear(); props.last = null; this.lost = !!J && !J.tour; if (this.lost) game.stop(); else if (J) game.route = game.path(x, z, J.x, J.z); /* a timed job is over. The startup tour has no clock, so it goes on from here */ ui.save();
    this.stand(s); await this.leave(s); await this.ready(this.P.x, this.P.z); this.begin('look');
  }
  /** Everything near is built and has been drawn a few times before the eyes open. */
  async ready(x, z) {
    const { world, city } = this.g, t = performance.now(), gone = () => performance.now() - t; while (world.busy && gone() < 14000) await frame(); world.busy = true; try { await world.preload(x, z, 40, 9000); } catch (e) { console.error('wake', e); } world.busy = false; city.relief.fill(x, z);
    for (let calm = 0, was = gone(); calm < 14 && was < 14000 && !(was > 5000 && calm > 3);) { await frame(); const now = gone(); calm = !world.busy && now - was < 40 ? calm + 1 : 0; was = now; }
  }
  /** Puts a cone or a supper beside you. */
  async leave({ by, eye }) {
    const { things: T, P, g } = this; for (const k in T) T[k].visible = false; if (!by) return; const [k, f, r] = by, a = eye[3] * R, x = P.x + Math.sin(a) * f + Math.cos(a) * r, z = P.z - Math.cos(a) * f + Math.sin(a) * r, y = g.streets.height(x, z);
    if (!T[k]) { const c = await model('fish_and_chips', 0, false); if (!c || c === 'later') return; await g.world.prepare?.(T[k] = single(c)); g.scene.add(T[k]); } const o = T[k]; if (k === 'cone') { o.position.set(x, y + .2, z); o.rotation.set(Math.PI / 2 - .12, 0, a + .9, 'YXZ'); } else { o.position.set(x, y, z); o.rotation.set(0, 2.4, 0); } o.visible = true;
  }
  async ashore() { this.begin('dark'); this.shore = true; this.shut(1); const { bike: B, ui } = this.g; B.rider(true); await this.ready(B.pos.x, B.pos.z); this.begin('land'); ui.toast('Back on your feet', this.spot.then, '', 5000); }

  // ---- what you see
  /** Lying there: sets P and Q. */
  stand({ boat, eye }) {
    const { P, E } = this, y = quiet.matches ? 0 : Math.sin(this.t * 1.5) * .008; if (boat) { const o = this.g.life.barge[0], [r, h, f, to, pitch, roll] = boat, sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), [tx, tz] = project(...to); P.set(o.x + cs * r - sn * f, o.y + h + y, o.z + sn * r + cs * f); E.set(pitch * R, -Math.atan2(tx - P.x, P.z - tz), roll * R); }
    else { const [lat, lon, h, yaw, pitch, roll] = eye, [x, z] = project(lat, lon); P.set(x, h + y, z); E.set(pitch * R, -yaw * R, roll * R); } this.Q.setFromEuler(E);
  }
  /** Called after the bike has placed the camera. */
  view(cam) {
    const { t: T, phase: p, side: s, V, q, P, g: { bike: B } } = this, { position: c, quaternion: turn } = cam, wide = cam.aspect < 1 ? 78 : 66, lens = f => { cam.fov = f; cam.updateProjectionMatrix(); }; if (p === 'fall') {
      const up = this.knock ? 0 : smooth((T - 1.5) / 1.1), k = (T < .42 ? (T / .42) ** 2 : 1 - .07 * Math.abs(Math.sin((T - .42) * 9)) * Math.exp(-(T - .42) * 6)) * (1 - up), H = B.hero?.root, [fx, fz] = B.fwd(); B.root.rotation.z = -s * 1.36 * k; B.root.position.y += .1 * k; if (H && B.view) { /* she was put on the bike before it went over */ H.position.copy(B.root.position); H.position.y += .1 * k; H.quaternion.copy(B.root.quaternion); } if (B.view || quiet.matches) return;
      B.hands.visible = B.arms.visible = k < .35; c.x += (-fz * s * .85 + fx * .25) * k; c.z += (fx * s * .85 + fz * .25) * k; c.y = lerp(c.y, B.y + .34, k); turn.multiply(q.setFromEuler(this.E.set(.1 * k, -.35 * s * k, -s * 1.15 * k)));
    } else if (p === 'look' || p === 'close' || p === 'dark' && !this.shore) { this.stand(this.spot); c.copy(P); turn.copy(this.Q); lens(wide); }
    else if (p === 'rise') { const k = smooth(T / 2), y = lerp(P.y, c.y, smooth(T / 1.1)); V.copy(c); q.copy(turn); c.lerpVectors(P, V, k); c.y = y + Math.sin(k * Math.PI) * .05; turn.slerpQuaternions(this.Q, q, k); lens(lerp(wide, cam.fov, k)); }
  }
}
