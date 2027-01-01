// Ordering, pouring and drinking. Pick from the bar, watch it poured, then one press a sip. Pints stay in the pub.
import * as THREE from 'three'; import { clamp, damp } from '../../data.js'; import { Pint, crisps, BEERS } from './glass.js'; import { Drink, LONG, AWAY } from './drink.js'; import { OUT } from './drunk.js';
const TAP = -1.37, MAT = -1.07, TOP = 1.1, TRAY = 1.108, LOW = .885, LOW_X = -1.565, /* out of sight behind the counter */ SIPS = 6, BITES = 5, GAPS = [-1.92, -2.26, -2.58, -3.3], /* between the pumps, where an empty can be stood and fetched */ smooth = t => (t = clamp(t, 0, 1)) * t * (3 - 2 * t), part = (a, b, t) => smooth((t - a) / (b - a)), ease = t => (t = clamp(t, 0, 1)) * t * t * (t * (t * 6 - 15) + 10), UP = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(), turn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), slant = new THREE.Euler(-.25, Math.PI / 2, 0, 'YXZ');
export const MENU = [['genius', 'Genius'], ['pilsner', 'Pub Club Pilsner'], ['polygamy', 'Polygamy IPA'], ['ride', 'London Ride'], ['water', 'Tap water'], ['crisps', 'Crisps']];
const HELD = { genius: ['stout', 'stoutlow'], pilsner: ['lager', 'lagerlow'], ride: ['ale', 'alelow'], polygamy: ['ale', 'lagerlow'] };
const FULL = .97, NECK = .35 /* of a glass a second, for as long as the button is held */, LONGER = .33 /* seconds: a tap is shorter */, QUICK = 5 /* seconds from full to empty, or quicker: that comes back up */, WAIT = 1.2, EMPTY = -1.03, BIN = -1.7;
export class Bar {
  constructor(pub) {
    this.pub = pub; this.state = null; this.pick = 0; this.t = 0; this.drinking = new Drink(); this.sip = 0; const R = pub.room; this.glass = new Pint(); this.bag = crisps(); this.jet = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .003, 1, 8).translate(0, -.5, 0), new THREE.MeshBasicMaterial({ color: 0, fog: false })); this.jet.visible = false; this.jet.frustumCulled = false; R.scene.add(this.glass, this.bag, this.jet);
    const m = this.menu = document.createElement('div'); m.className = 'pubmenu off'; MENU.forEach(([id, name], i) => { const b = document.createElement('button'); b.innerHTML = `<i class="${id}"></i>${name}`; b.onclick = () => { this.pick = i; this.order(); }; b.onpointerenter = () => { this.pick = i; this.mark(); }; m.append(b); }); pub.g.root.append(m); this.mark(); this.levers = levers(R);
    /** What she has in hand, for lady-motion.js: which side she works on, whether each hand holds on, where the glass stands and leans, how far the lever is pulled, how far she stoops or leans out, what she looks at. */
    this.job = { kind: '', side: 1, hold: false, lever: false, rest: false, fast: 0, x: 0, y: 0, z: 0, tilt: 0, nod: 0, la: 0, lx: 0, ly: 0, lz: 0, lh: 0, low: 0, out: 0, fetch: false, watch: 'glass' }; this.met = 0; this.been = false; this.tidy = -1; /* seconds since she set about the empty on the bar; less than nought: there is none */ this.tz = 0; this.goes = 0;
    // a real burp, someone's own: a public domain recording. Without it nothing is heard, and the landlady still minds
    fetch('./data/pub-sound/burp.mp3').then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then(b => { this.belch = { sr: b.sampleRate, ch: [b.getChannelData(0)] }; }).catch(e => console.warn('burp', e));
  }
  get holding() { return this.state === 'hold'; }
  mark() { [...this.menu.children].forEach((b, i) => b.classList.toggle('on', i === this.pick)); }
  /** Close enough to the counter to be served, and turned to it. */
  near(a) { const b = this.pub.room.bar; return a.x < .15 && a.z < -1.35 && a.z > -4.3 && Math.sin(a.yaw) < -.25 && a.x > b.x - 1; }
  /** The one button. Returns true when it was for the bar. */
  use() {
    const a = this.pub.at; if (this.state === 'choose') { this.order(); return true; } if (this.state === 'pour') return true; if (this.state === 'hold') { this.down = this.pub.pressed; this.since = 0; this.drink(); return true; }
    if (!this.near(a)) return false; this.state = 'choose'; this.menu.classList.remove('off'); this.pub.say('The landlady', this.pub.drunk.row > 7 ? 'Another? Go on, then.' : 'What are you having?', 3); return true;
  }
  back() { if (this.state !== 'choose') return false; this.state = null; this.menu.classList.add('off'); this.pub.hush(); return true; }
  move(d) { if (this.state !== 'choose') return; this.pick = (this.pick + d + MENU.length) % MENU.length; this.mark(); }
  order() {
    if (this.state !== 'choose') return; const [id] = MENU[this.pick]; this.kind = id; this.state = 'pour'; this.t = 0; this.menu.classList.add('off'); this.pub.hush(); const P = this.pub.room.pumps.find(p => p.id === id); this.z = P ? P.at[2] : this.pub.room.bar.z; const L = this.pub.people.lady; L.speak = 0; this.side = P && id !== 'ride' ? 1 : -1; /* the post by the last pump is in the way of one side; and with nothing to pour, her face is clear of the badges on this one */ this.goes = this.z + (P ? this.side * .06 : 0) - (id === 'ride' ? .04 : 0); L.cue = this.pub.drunk.row > 3 ? 'amused' : 'yes';  this.said = 0; this.set = false;
    if (this.tidy < 0) this.begin(); /* or else the empty goes first */
  }
  /** The empty is out of the way: she turns to what you asked for. */
  begin() { this.clear(); this.pub.people.lady.want = this.goes; if (this.kind !== 'crisps') { this.glass.fill(this.kind); this.glass.level = 0; } }
  drink() { if (this.busy) { if (this.sip > .7 && this.left > 0) this.again = true; return; } if (this.drinking.t < .8) { this.again = true; return; } this.busy = 1; this.sip = 0; this.bit = this.again = false; const G = this.glass, was = G.high; this.goal = this.least = this.kind === 'crisps' || this.left < 1.2 ? 0 : FULL * (this.left - 1) / this.sips; this.drinking.sip(this.shape, was, G.rise(this.goal)); }
  /** How many sips there are in a full one. */
  get sips() { return this.kind === 'crisps' ? BITES : this.kind === 'water' ? 3 : SIPS; }
  /** The button is up, or something took the player away: the glass comes down with what is left in it. */
  letGo() { if (this.necking) { const v = Math.min(this.least, this.glass.level); this.goal = v < .03 ? 0 : v; } this.down = this.necking = false; }
  /** What is in your hand, as the hand feels it. */
  get shape() { return (this.kind === 'crisps' ? this.bag : this.glass).shape; }
  /** Nothing in your hand, and no empty on the bar. */
  clear() { this.away = false; this.tidy = -1; this.glass.held = false; this.glass.visible = this.bag.visible = false; }
  /** Leaves whatever is in hand behind. */
  drop() { this.back(); this.letGo(); this.state = null; this.wind = this.busy = 0; this.sip = 0; this.clear(); this.jet.visible = false; const L = this.pub.people.lady; L.want = L.home; L.job = null; this.job.fetch = false; L.attend = false; this.met = 0; this.hi = this.been = false; this.ease(); this.pub.g.sound.m?.set('spray', 0, 1, 2000, this.pub.g.sound.m.ui); }
  sound(n, o) { const m = this.pub.g.sound.m; m?.shot(n, { bus: m.ui, send: 0, ...o }); }
  /** The view while you stand at the bar. Returns true while it has hold of you. */
  steer(dt) { if (this.state !== 'choose' && this.state !== 'pour') return false; const a = this.pub.at, b = this.pub.room.bar, q = v => Math.round((a.yaw - v) / 6.28318) * 6.28318 + v, pour = this.state === 'pour' && BEERS[this.kind] && !BEERS[this.kind].clear, z = pour ? this.z + .3 * this.side : this.state === 'pour' ? clamp(this.z, -3, -2.3) : b.z; this.dip = damp(this.dip || 0, pour && this.t > .1 ? 1 : 0, 3.2, dt); a.x = damp(a.x, b.x - .02, 5, dt); a.z = damp(a.z, z, 4, dt); a.yaw = damp(a.yaw, q(-Math.PI / 2 + (pour ? .3 * this.side : 0)), 5, dt); a.pitch = damp(a.pitch, pour ? -.16 : this.state === 'pour' && this.t > .4 ? -.3 : -.12, 3, dt); a.v = a.s = 0; return true; }
  update(dt, t) {
    if (this.state !== 'pour') { this.up = Math.min(4, (this.up || 0) + dt * 12); this.dip = damp(this.dip || 0, 0, this.up, dt); } else this.up = 0; this.pub.at.dip = this.dip; // you straighten up without a jerk
    const { people: Q, drunk } = this.pub, L = Q.lady, G = this.glass, m = this.pub.g.sound.m; let run = 0;
    if (this.wind > 0 && (this.wind -= dt) <= 0) this.burp(L);
    if (this.tidy >= 0) this.fetch(dt, L);
    else if (this.state === 'pour') {
      if (Math.abs(L.z - L.want) < .1) this.t += dt; const T = this.t, id = this.kind, beer = BEERS[id], j = this.job, S = this.side, z = this.z; j.kind = id; j.side = S; j.la = j.tilt = j.nod = 0; j.lever = j.rest = false; j.fast = .42;
      if (id === 'crisps' || id === 'water') {
        // both come from under the counter: she stoops for the bag, or for a glass and runs the tap down there
        const wet = id === 'water', A = wet ? 1.2 : .5, k = ease((T - A) / .85), end = A + .85, up = part(A, A + .5, T); j.low = part(0, .4, T) * (1 - part(A, A + .5, T)); j.out = part(A - .1, A + .5, T) * (1 - part(end + .15, end + .5, T)); j.hold = T < end + .12; j.watch = T < A + .55 ? 'glass' : 'you'; run = wet && T > .5 && T < A - .1 ? .6 : 0;
        const x = LOW_X + (MAT - LOW_X) * part(.34, 1, k), y = LOW + (TOP - LOW) * up + .035 * Math.sin(k * Math.PI) * up, dz = S * .2 * (1 - part(.0, .8, k)); if (T > .4) { if (!this.set) { this.set = true; this.sound('knock', { gain: .07, rate: 1.9 }); } (wet ? G : this.bag).visible = true; }
        if (wet) { G.level = .93 * clamp((T - .5) / (A - .6), 0, 1); this.stand(x, y, z + dz, 0, 0); } else { this.bag.matrix.makeRotationFromEuler(slant).setPosition(x, y + .092, z + dz); j.x = x; j.y = y + .092; j.z = z + dz; }
        if (T > end - .1 && !this.said) { this.said = 1; L.cue = 'served'; this.pub.say('The landlady', wet ? 'Sensible.' : 'Ready salted. It is all we have got.', 3); } if (T > end && this.said < 2) { this.said = 2; this.sound('knock', { gain: .1, rate: 1.6 }); } if (T > end + .6) this.take();
      } else {
        // a glass from under the counter, tilted to the tap, straightened as it fills. A hand pump takes three long pulls; stout is left to settle and topped up with the lever pushed the other way
        const two = beer.two, pull = id === 'polygamy', T0 = .95, A = two ? 2.9 : 3.4, wait = two ? 3.2 : 0, B = two ? 1.3 : 0, end = T0 + A + wait + B, p = T - T0, nx = pull ? -1.34 : TAP, ny = pull ? 1.15 : 1.285; if (T > .4) { G.visible = true; if (!this.set) { this.set = true; this.sound('knock', { gain: .06, rate: 1.9 }); } }
        let lv, la = 0; if (pull) { const n = A / 3, i = clamp(Math.floor(p / n), 0, 2), f = clamp(p / n - i, 0, 1), d = smooth(f / .66); lv = p < 0 ? 0 : (i + d) / 3 * .97; run = p > 0 && p < A && f > .08 && f < .6 ? 1 : 0; la = p < 0 || p > A ? 0 : .95 * d * (1 - part(.68, 1, f)); }
        else { lv = p < 0 ? 0 : p < A ? (two ? .76 : .97) * p / A : !two ? .97 : p < A + wait ? .76 : Math.min(.97, .76 + .21 * (p - A - wait) / (B || 1)); run = (p > 0 && p < A) || (two && p > A + wait && p < A + wait + B) ? 1 : 0; la = .5 * part(-.1, .08, p) * (1 - part(A - .06, A + .14, p)) - (two ? .3 * part(A + wait - .1, A + wait + .08, p) * (1 - part(A + wait + B - .06, A + wait + B + .14, p)) : 0); }
        G.level = Math.max(0, lv); G.u.settle.value = two ? (p < A ? 0 : clamp((p - A) / (wait + 1.6), 0, 1)) : clamp(p / A, 0, 1) * .5 + .5; if (two && p > A + .2 && !this.said) { this.said = 1; this.pub.say('The landlady', 'Let it settle.', 2.8); }
        const settling = two && p > A + .45 && p < A + wait - .62, q = ease((T - .42) / .53), up = part(0, .66, q), th = pull ? 0 : .72 * part(.45, 1, q) * (1 - part(.3 * A, .86 * A, p)), nod = pull ? -.5 * part(.2, .6, q) * (1 - part(.62, 1, q)) : 0, k = ease((T - end - .2) / .85);
        const over = part(.42, 1, q), bx = LOW_X + (nx - LOW_X) * over, by = LOW + (TRAY - (pull ? .009 : 0) + .031 * Math.sin(th) - LOW) * up, bz = S * (.2 * (1 - over) + .137 * Math.sin(th)); j.low = part(0, .38, T) * (1 - part(.42, .85, T)); j.out = part(end - .3, end + .5, T) * (1 - part(end + 1.15, end + 1.6, T)); /* she leans before the glass goes */
        this.stand(bx + (MAT - nx) * part(.2, 1, k), by + (TOP - TRAY + (pull ? .009 : 0)) * k + .022 * Math.sin(k * Math.PI), z + bz + S * .155 * part(0, .55, k), th, nod); j.hold = T < end + 1.13 && !settling; j.lever = T > .3 && T < end + .12 && !settling; j.rest = settling; j.la = la;
        j.watch = settling ? 'you' : p < -.35 && T > .5 ? 'lever' : p > A * .5 && p < A * .5 + .95 && !two ? 'you' : k > .62 ? 'you' : 'glass'; const V = this.levers[id]; [j.lx, j.ly, j.lz] = V.position; j.lh = V.grip; V.rotation.z = la;
        this.jet.visible = run > 0; if (run) { const s = Math.sin(th), low = by + Math.max(s > .05 ? .137 * Math.cos(th) - .036 / s : 0, .009), top = by + Math.cos(th) * G.high; this.jet.position.set(nx, ny, z); this.jet.scale.y = Math.max(.004, ny - Math.max(low, top)); this.jet.material.color.set(beer.body).multiplyScalar(1.1); }
        if (T > end + .95 && this.said < 2) { this.said = 2; L.cue = 'served'; this.pub.say('The landlady', ['There you go.', 'Get that down you.', 'Enjoy.'][drunk.row % 3], 2.5); this.sound('clink0', { gain: .08 }); } if (T > end + 1.55) this.take();
      }
    }
    L.job = this.tidy > WAIT || this.state === 'pour' && this.tidy < 0 && this.t > 0 ? this.job : null; L.attend = this.state === 'choose'; this.manners(dt, L);
    m?.set('spray', Math.min(1, run) * .07, .75 + G.level * .5, 1500 + G.level * 1600, m.ui);
    if (this.state === 'hold') {
      const crisp = this.kind === 'crisps'; this.since += dt; if (this.busy || this.left < this.sips) this.took += dt; if (this.busy) {
        // held down, the sip stops where the glass is tipped, and goes on tipping as it empties
        this.necking = this.down && !crisp && this.since > LONGER && this.sip > .45 && this.sip < .67 && this.goal > 0; const next = this.sip + dt / LONG; if (this.necking) { this.goal = Math.max(0, this.goal - NECK * dt); this.drinking.to(G.shape, G.rise(this.goal)); if ((this.gulp -= dt) < 0) this.swallow(); } this.sip = this.necking ? Math.max(this.sip, Math.min(next, .62)) : next;
        if (this.sip > .45 && !this.bit) { this.bit = true; if (crisp) { this.left--; this.sound('gravel', { gain: .16, rate: 1.7 }); } else this.swallow(); }
        if (this.bit && !crisp) this.left = this.goal * this.sips / FULL; if (this.sip >= 1) { this.busy = 0; this.sip = 0; if (this.left <= 0) return this.empty(); } }
      if ((this.again || this.down && !crisp && this.since > LONGER) && !this.busy && this.drinking.t >= .8) this.drink(); // pressed a little early
      // it goes down as fast as it runs over the rim, and stops at what this sip was to leave
      if (!crisp && this.busy && this.sip > .3) { const S = G.shape, D = this.drinking, can = D.theta > .1 && this.sip < .7 ? S.height(S.spill(D.theta)) : 1, low = (can - .009) / (G.shape.H - .013); if (this.sip < .7 && low < G.level) G.level = Math.max(this.goal, low); if (this.sip > .56) G.level = damp(G.level, this.goal, 9, dt); if (this.sip > .75) G.level = this.goal; }
    }
    if (this.state !== 'pour' && this.state !== 'choose' && this.tidy < 0) L.want = L.home;
  }
  /** She takes the empty off the bar and puts it down under the counter: the way a glass of water comes up, backwards. */
  fetch(dt, L) {
    if (this.away) return; if (this.tidy < WAIT) { this.tidy = this.state === 'pour' ? WAIT : Math.min(WAIT, this.tidy + dt); return; } L.want = this.tz + .22; if (Math.abs(L.z - L.want) > .05) return; const u = (this.tidy += dt) - WAIT, j = this.job, S = -1, v = u - .2, b = 1.7 - v, k = ease(b / .85), up = part(0, .5, b);
    j.kind = 'water'; j.side = S; j.la = 0; j.lever = j.rest = false; j.fast = .8; j.watch = 'glass'; j.hold = u > .08 && v < 2; j.fetch = true; j.out = part(0, .4, u) * (1 - part(.98, 1.48, v)); j.low = part(1, 1.45, v);
    if (v < 2.02) this.stand(BIN + (EMPTY - BIN) * part(.34, 1, k), LOW + (TOP - LOW) * up + .035 * Math.sin(k * Math.PI) * up, this.tz + S * .2 * (1 - part(0, .8, k)), 0, 0); else this.glass.visible = false;
    if (v > 2.12) { this.tidy = -1; j.fetch = false; if (this.state === 'pour') this.begin(); }
  }
  /** Stands the glass there, leaning `tilt` to her working side and `nod` to or from her, and tells her hand. */
  stand(x, y, z, tilt, nod) { const j = this.job, s = Math.sin(tilt * this.side), c = Math.cos(tilt); ax.set(-c * Math.sin(nod), c * Math.cos(nod), -s).normalize(); this.glass.matrix.compose(at.set(x, y, z), turn.setFromUnitVectors(UP, ax), one); j.x = x; j.y = y; j.z = z; j.tilt = tilt; j.nod = nod; }
  /** All the levers back upright. */
  ease() { for (const k in this.levers) this.levers[k].rotation.z = 0; }
  /** A word when you come in, and another when you go. */
  manners(dt, L) {
    const a = this.pub.at, e = this.pub.room.exit, quiet = !(this.pub.saying > 0) && !this.state; this.met += dt; if (this.met < 1) return; if (!this.hi) { this.hi = true; if (quiet) { L.cue = 'hello'; this.pub.say('The landlady', 'Hello, love.', 2.6); } return; }
    if (!this.been) { this.been = a.z < e.z - 2; return; } if (quiet && a.z > e.z - 1.5 && Math.cos(a.yaw) < .2) { this.been = false; L.cue = 'bye'; this.pub.say('The landlady', 'Mind how you go.', 2.6); }
  }
  take() { this.state = 'hold'; this.glass.held = true; this.drinking.take((this.kind === 'crisps' ? this.bag : this.glass).matrix); this.left = this.sips; this.took = this.busy = 0; this.sip = 0; this.again = this.down = false; }
  swallow() { this.sound('knock', { gain: .07, rate: .52 + Math.random() * .06, low: 500 }); this.gulp = .42 + Math.random() * .1; }
  /** A whole pint gone too fast. */
  burp(L) { this.burps = (this.burps || 0) + 1; const m = this.pub.g.sound.m; if (m && this.belch) m.bank.burp ??= this.belch; this.sound('burp', { gain: .55, rate: .9 + Math.random() * .18 }); L.cue = 'amused'; if (!(this.pub.saying > 0) && !this.state) this.pub.say('The landlady', ['Charming.', 'Better out than in.', 'Pardon you.'][this.burps % 3], 2.6); }
  empty() { const D = this.pub.drunk, k = this.kind; this.state = null; this.down = this.necking = false; const a = this.pub.at, bar = k !== 'crisps' && this.near(a) && a.x < -.1; this.away = true; this.landed = false; /* at the bar the empty is left standing on it; anywhere else it goes down at your side */ if (bar) { const z = clamp(a.z - .13, -4.1, -1.35); this.tz = z > GAPS[0] || z < GAPS[3] ? z : GAPS.reduce((p, q) => Math.abs(q - z) < Math.abs(p - z) ? q : p); this.tidy = 0; } this.drinking.put(bar ? at.set(EMPTY, TOP, this.tz) : null); if (k === 'water') D.water(); else if (k === 'crisps') D.crisps(); else { D.pint(k); if (this.took < QUICK && D.row < OUT) this.wind = .95; this.pub.finished(k); if (D.row > 2) this.pub.people.lady.cue = 'amused'; } }
  /** What the people module needs to draw your arm. */
  get arm() { if (this.state !== 'hold' && !this.away) return null; const d = this.drinking, o = this.shown ??= { sip: 0, held: null }; o.sip = d.lift * (.5 + .5 * d.tip); o.held = this.away || this.kind === 'crisps' || this.kind === 'water' ? null : HELD[this.kind][this.left > SIPS / 2 ? 0 : 1]; return o; }
  /** Puts the glass in the hand, after the camera has moved. */
  draw(camera, dt, t) {
    if (this.state === 'hold' || this.away) { const a = this.pub.at, o = this.kind === 'crisps' && this.tidy < 0 ? this.bag : this.glass, d = this.drinking; o.visible = true; d.place(o.shape, camera, dt, this.sip, Math.sin(a.step * 4.4) * .005 * a.bob, o.matrix); this.pub.people.hold(o.shape.grip, d.hand, d.off, d.shut, camera);
      if (this.away) { if (!this.landed && d.gone > (d.there ? .52 : .78)) { this.landed = true; if (this.kind !== 'crisps') this.sound('knock', { gain: .13, rate: 1.3 }); } if (d.gone > AWAY) { this.away = false; this.glass.held = false; if (!d.there) this.glass.visible = this.bag.visible = false; } } }
    if (this.glass.visible) this.glass.tick(t);
  }
}
/** The four levers are built into the room; here each is cut loose, so that it can be pulled. The copies in the mirrors keep theirs. */
function levers(R) {
  let room; R.scene.traverse(o => { if (!room && o.isMesh && o.geometry.attributes.surf && o.geometry.index?.array && !o.material.transparent) room = o; });
  const g = room.geometry, P = g.attributes.position.array, I = g.index.array, near = [], mine = new Set(), out = {}, only = ix => { const h = new THREE.BufferGeometry(); for (const n in g.attributes) h.setAttribute(n, g.attributes[n]); h.setIndex(new THREE.BufferAttribute(Uint32Array.from(ix), 1)); h.boundingSphere = g.boundingSphere; return h; };
  for (let i = 0; i < I.length; i += 3) { const [x, y, z] = P.subarray(I[i] * 3); if (x > -1.31 && x < -1.2 && y > 1.3 && y < 1.7 && z < -2 && z > -3.2) near.push(i); }
  for (const { id, at: [, , z] } of R.pumps) {
    const pump = id === 'polygamy', x = pump ? -1.24 : -1.27, y = pump ? 1.31 : 1.4, on = new Set(), ix = []; for (const i of near) for (const v of I.subarray(i, i + 3)) if (P[v * 3 + 1] > y + .16 /* clear of the badge */ && P[v * 3 + 1] < y + .33 && Math.hypot(P[v * 3] - x, P[v * 3 + 2] - z) < .035) on.add(v);
    for (let n = 0; n !== on.size;) { n = on.size; for (const i of near) { const t = I.subarray(i, i + 3); if (t.some(v => on.has(v))) t.forEach(v => on.add(v)); } } // all that hangs together with the handle
    for (const i of near) if (on.has(I[i])) { mine.add(i); ix.push(...I.subarray(i, i + 3)); }
    const lever = out[id] = new THREE.Group(), m = new THREE.Mesh(only(ix), room.material); m.frustumCulled = false; m.position.set(-x, -y, -z); lever.position.set(x, y, z); lever.grip = pump ? .185 : .165; lever.add(m); R.scene.add(lever);
  }
  room.geometry = only(I.filter((_, i) => !mine.has(i - i % 3))); return out;
}
