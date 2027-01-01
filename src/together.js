// The other people riding through London right now. Sends where you are to the server in world/, and draws whoever is near. Without a server (see README.md) the game is played alone and none of this runs.
import * as THREE from 'three';
import { write, unpack, tidy, SIZE, VOICE, PEOPLE, unpackPeople } from '../world/wire.mjs';
import { FOOTBALL } from './polystation/football/net/wire.js';
import { angleTo, clamp, damp, lerp } from './data.js';
import { Fleet } from './world.js';
import { Voice } from './voice.js';

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), ASK = new URLSearchParams(location.search);
/** Where the server is: set when building (WORLD_URL), or ?world=ws://localhost:8080/world while developing. */
const ADDRESS = self.WORLD || (LOCAL && ASK.get('world')) || '';
const EVERY = .1, BEHIND = 220; // sends ten times a second; shows the others this many ms ago, so that there is always a next place to glide to
const TAG = 80, CAPSULE = 1.85;
const RAM = 4, TOUCH = 1; // m/s: how fast two riders must close for one to come off, and how fast if the one who rams is it
const BIKE = .75, REACH = .62; // half a bike's length, and how near its middle line another's front wheel must come (m)
export const COATS = [0x9b3b2d, 0xd2a63c, 0x2d5a8a, 0x3f7a4a, 0x7a3f78, 0xd0673a, 0x23262b, 0xc9c2b2, 0x2f8a88, 0xb84a6a, 0x5b4a3a, 0x6e7bb0];
// Whoever has not typed a name gets one put together from these lists.
const FIRST = ['Scarlet', 'Foggy', 'Brisk', 'Mellow', 'Rainy', 'Golden', 'Merry', 'Dapper', 'Nimble', 'Sleepy', 'Jolly', 'Quiet', 'Copper', 'Velvet', 'Breezy', 'Lucky', 'Amber', 'Plucky', 'Silver', 'Early', 'Gentle', 'Hasty', 'Misty', 'Royal'];
const LAST = ['Heron', 'Fox', 'Pigeon', 'Corgi', 'Raven', 'Swan', 'Otter', 'Badger', 'Magpie', 'Robin', 'Teapot', 'Crumpet', 'Bowler', 'Brolly', 'Lantern', 'Thimble', 'Muffin', 'Piccadilly', 'Barnaby', 'Kipper', 'Sparrow', 'Biscuit', 'Marmalade', 'Whistle'];
export const nameOf = n => typeof n === 'string' ? tidy(n) || nameOf(0) : FIRST[n % FIRST.length] + ' ' + LAST[Math.floor(n / FIRST.length) % LAST.length], anyName = () => Math.floor(Math.random() * FIRST.length * LAST.length);

export class Together {
  /** ui: the game's UI, whose `saved` holds the rider's name and whether they want company. */
  constructor(ui, sound) {
    this.ui = ui; this.sound = sound; this.there = !!ADDRESS; this.near = new Map(); this.online = 0; this.code = ''; this.list = []; this.all = []; this.wait = 0; this.tries = 0; this.buf = new DataView(new ArrayBuffer(SIZE)); this.with = ASK.get('with') || ''; this.safe = this.it = this.plays = false; this.calm = undefined; this.round = null;
    const s = ui.saved; if (!(Number.isInteger(s.name) && s.name >= 0) && !tidy(s.name)) s.name = anyName(); s.coat ??= Math.floor(Math.random() * COATS.length);
    // the same secret for as long as this tab is open, so that an invitation still works after a reload
    try { this.key = sessionStorage.getItem('london-bike-rider'); } catch {} if (!this.key) { this.key = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); try { sessionStorage.setItem('london-bike-rider', this.key); } catch {} }
    this.voice = new Voice(s, b => { if (this.ws?.readyState === 1 && this.code && this.ws.bufferedAmount < 8192) this.ws.send(b); }, () => this.on && !this.elsewhere);
    addEventListener('visibilitychange', () => { if (document.hidden) this.talk(false); else if (this.asleep) { this.asleep = false; this.open(); } });
    this.first = new Promise(r => this.met = r); if (this.on) this.open(); else this.met(null);
  }
  get on() { return this.there && !this.ui.saved.alone; }
  get link() { if (!this.code) return ''; const u = new URL(location.href); u.search = u.hash = ''; u.searchParams.set('with', this.code); if (LOCAL && ASK.get('world')) u.searchParams.set('world', ASK.get('world')); return u.href; }
  /** Where to start: beside a friend or near other riders, or null. Does not wait long: London opens without company too. */
  start(ms = 1500) { return Promise.race([this.first, new Promise(r => setTimeout(r, ms, null))]); }

  /** next: opens a second line and moves over to it once it is ready. Many hosts cut every line after five minutes; this way nobody blinks out of London when they do. */
  open(next = false) {
    if (!next) clearTimeout(this.again); if (!this.on || (next ? this.next || !this.ws : this.ws)) return; let ws; try { const u = new URL(ADDRESS, document.baseURI); u.protocol = u.protocol.replace('http', 'ws'); ws = new WebSocket(u); if (next) this.next = ws; else this.ws = ws; } catch { this.met(null); return; }
    ws.binaryType = 'arraybuffer'; ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', key: this.key, name: this.ui.saved.name, coat: this.ui.saved.coat, people: 1, with: this.with || undefined }));
    ws.onmessage = e => { if (this.next === ws && typeof e.data === 'string') { const o = this.ws; this.ws = ws; this.next = null; for (const r of this.near.values()) r.old = true; setTimeout(() => { for (const r of this.near.values()) if (r.old) { this.forget(r.id); } }, 1500); o?.close(); } if (this.ws === ws) typeof e.data === 'string' ? this.hear(JSON.parse(e.data)) : this.take(e.data); };
    ws.onclose = e => { if (this.next === ws) { this.next = null; if (this.ws?.readyState > 1) { this.drop(); this.open(); } else this.turn = setTimeout(() => this.open(true), 10000); return; } if (this.ws !== ws || e.code === 4001 && this.next) return; this.drop(); this.met(null); if (e.code === 4001) { this.elsewhere = true; this.voice.close(); return; } if (e.code === 4003 && document.hidden) { this.asleep = true; return; } /* nobody has looked at this tab for minutes: the place is for somebody else until they do */ this.full = e.code === 4002; this.again = setTimeout(() => this.open(), e.code === 4002 ? 60000 : Math.min(20000, 400 * 2 ** this.tries++) * (.7 + Math.random() * .6)); };
  }
  take(b) { const k = new Uint8Array(b, 0, 1)[0]; if (k === VOICE) this.voice.hear(b); else if (k === FOOTBALL) this.pitch?.kicks(b); else if (k === PEOPLE) this.shared?.hear(unpackPeople(b)); else this.see(unpack(b)); }
  send(m) { if (this.ws?.readyState === 1 && this.code && this.ws.bufferedAmount < 32768) this.ws.send(m); }
  /** Seconds on the server's clock, the same for everybody; undefined until it is known. */
  get time() { return this.clock === undefined ? undefined : (performance.now() - this.clock) / 1000; }
  drop() { this.pitch?.line(false); clearTimeout(this.turn); this.ws = null; this.online = 0; this.code = ''; this.all = []; this.clock = undefined; this.safe = this.it = this.plays = false; this.round = null; for (const id of [...this.near.keys()]) this.forget(id); }
  forget(id) { const r = this.near.get(id); if (!r) return; r.tag?.remove(); if (r.fell) this.upright(r); this.near.delete(id); }
  /** Ride alone, or with the others again. */
  alone(yes) { this.ui.saved.alone = !!yes; this.elsewhere = this.asleep = false; if (yes) this.voice.close(); else this.voice.wake(); clearTimeout(this.again); const { ws, next } = this; this.next = null; next?.close(); this.drop(); ws?.close(); this.tries = 0; this.open(); }
  /** Takes the name somebody typed, or without one makes one up. */
  rename(name) { const n = this.ui.saved.name = tidy(name) || anyName(); clearTimeout(this.soon); this.soon = setTimeout(() => { if (this.ws?.readyState === 1 && this.code) this.ws.send(JSON.stringify({ t: 'name', name: n })); }, 400); return nameOf(n); }
  /** How it is going, in words, for the menu. */
  get news() { return this.elsewhere ? 'You are riding in another window.' : this.code ? this.online > 1 ? `${this.online} riding now` : 'Nobody else is riding just now' : this.full ? 'London is full. Trying again soon' : this.tries > 2 ? 'Cannot reach the others. Trying again' : 'Looking for the others'; }

  hear(m) {
    if (m.t === 'welcome') { this.tries = 0; this.full = false; this.id = m.id; this.code = m.code; this.ears(); this.asked = 0; this.calm = undefined; this.online = Math.max(1, m.online); clearTimeout(this.turn); this.turn = setTimeout(() => this.open(true), this.lasts || 200000 + Math.random() * 40000); if (this.with) this.friend = m.friend; this.with = ''; this.met(m.at); this.pitch?.line(true); }
    if (m.t === 'pitch') this.pitch?.told(m);
    if (m.t === 'meet' && this.near.has(m.id)) { const r = this.near.get(m.id); r.old = false; r.name = nameOf(m.name); if (r.tag) r.tag.textContent = r.name; }
    else if (m.t === 'meet') { this.near.get(m.id)?.tag?.remove(); this.near.set(m.id, { id: m.id, name: nameOf(m.name), color: COATS[m.coat] ?? COATS[0], S: [], x: 0, y: 0, z: 0, yaw: 0, roll: 0, v: 0, gone: true, state: { roll: 0, crank: 0, speed: 0 }, look: Math.random() * .25 }); }
    if (m.t === 'name') { const r = this.near.get(m.id); if (r) { r.name = nameOf(m.name); if (r.tag) r.tag.textContent = r.name; } }
    if (m.t === 'map') this.all = m.all.filter(q => q[0] !== this.id).map(([id, name, x, z, off]) => ({ id, name: nameOf(name), x, z, off: !!off }));
    if (m.t === 'part') this.forget(m.id);
    if (m.t === 'knock') this.struck(m); if (m.t === 'miss') { const r = this.near.get(m.id); if (r) r.hit = null; } if (m.t === 'tag') this.game(m);
    if (m.t === 'fall') this.shared?.fall(m);
    if (m.t === 'bell' || m.t === 'sorry') { const r = this.near.get(m.id); if (!r || r.gone) return; this.shared?.P.bell(r.x, r.z); if (m.t === 'bell') this.from(r, 'bell', .34, 120); else { r.sorry = performance.now() + 1600; this.from(r, 'sorry' + (1 + r.id % 3), .5, 60); } }
  }
  see({ online, now, list, safe, it, plays }) {
    this.online = online; this.safe = safe; this.it = it; this.plays = plays; const lag = performance.now() - now; this.clock = this.clock === undefined || Math.abs(lag - this.clock) > 3000 ? lag : lag < this.clock ? lag : this.clock + (lag - this.clock) * .01; // the quickest message says best how the two clocks differ
    for (const q of list) { const r = this.near.get(q.id); if (!r) continue; q.t = now; if (r.S.length && (q.down || q.foot) !== (r.S.at(-1).down || r.S.at(-1).foot) && !(q.down || q.foot)) r.S.length = 0; /* on the bike again, which lay somewhere else */ const l = r.S.at(-1); if (l && Math.hypot(q.x - l.x, q.z - l.z) > 12) r.S.length = 0; /* went somewhere on the map: do not fly there */ r.S.push(q); if (r.S.length > 8) r.S.shift(); }
  }

  async load(scene, streets) { this.streets = streets; if (!this.there) return; this.fleet = await new Fleet(scene, 'hire_cyclist', [], { live: true, near: 35, far: 320, maxNear: 8, maxFar: 30 }).load(); this.bikes = await new Fleet(scene, 'boris_bike', [], { live: true, near: 20, far: 200, maxNear: 3, maxFar: 12 }).load(); this.tags = document.createElement('div'); this.tags.className = 'riders'; this.ui.root.prepend(this.tags); }
  /** Tells the server whether you want to hear voices. */
  ears() { if (this.ws?.readyState === 1 && this.code) this.ws.send(JSON.stringify({ t: 'ears', on: this.voice.on })); }
  /** Voices: '' off, 'hold' or 'open'. */
  async speak(how) { const p = this.voice.set(how); this.ears(); await p; }
  /** The key to talk goes down or up. The first time, that turns voices on. */
  talk(down) { const v = this.voice; if (!v.among() || !v.can) return; if (down && !v.on) { v.set('hold'); this.ears(); this.ui.save(); } else if (down) { v.open(); v.listen(); } v.hold = down; }
  bell() { this.send('{"t":"bell"}'); }
  sorry() { this.send('{"t":"sorry"}'); }
  /** A sound that another rider makes, heard from where they are. */
  from(r, name, gain, far) { const e = this.ear; if (!e) return; const dx = r.x - e.x, dz = r.z - e.z, d = Math.hypot(dx, dz); if (d < far) this.sound.one(name, gain / (1 + d / 9), { send: .35, low: clamp(14000 - d * 110, 1500, 14000), pan: d < 1 ? 0 : clamp((dx * e.rx + dz * e.rz) / d, -1, 1) * .8 }); }

  // ---- running into each other (the server has the last word: world/tag.mjs)
  /** Is somebody in the way of the front wheel? Then they come off, at once on this screen and a moment later on theirs. Returns how fast it was, or 0. */
  ram(B) {
    if (!this.fleet || !this.code || this.safe || this.calm || B.v < 2) return 0; const [fx, fz] = B.fwd(), x = B.pos.x + fx * BIKE, z = B.pos.z + fz * BIKE, now = performance.now();
    for (const r of this.near.values()) {
      if (r.gone || r.fell || r.safe || r.hit || now < (r.spared || 0) || Math.abs(r.x - x) > 3 || Math.abs(r.z - z) > 3 || Math.abs(r.y - B.y) > .9) continue; const ox = Math.sin(r.yaw), oz = -Math.cos(r.yaw), k = clamp((x - r.x) * ox + (z - r.z) * oz, -BIKE, BIKE), dx = r.x + ox * k - x, dz = r.z + oz * k - z; if (Math.hypot(dx, dz) > REACH) continue;
      const nx = r.x + ox * k - B.pos.x, nz = r.z + oz * k - B.pos.z, l = Math.hypot(nx, nz) || 1, mine = B.v * (fx * nx + fz * nz) / l, shut = mine - r.v * (ox * nx + oz * nz) / l; if (mine < 2 || shut < (this.it ? TOUCH : RAM)) continue;
      r.spared = now + 1500; r.hit = { till: now + 900, down: true, foot: false, off: false, guess: true, v: Math.min(16, B.v * .8 + 2), yaw: B.yaw, hop: .8, bx: 0, bz: 0 }; this.send(JSON.stringify({ t: 'knock', id: r.id, nx: +(nx / l).toFixed(2), nz: +(nz / l).toFixed(2) })); return Math.max(shut, 5);
    }
    return 0;
  }
  /** The server says that somebody was knocked off: this rider, or one whom this rider ran into. */
  struck(m) { const other = this.near.get(m.by === this.id ? m.id : m.by), name = other?.name || 'Somebody'; if (m.id === this.id) this.onknock?.({ n: [m.nx, m.nz], by: [m.vx * .75, m.vz * .75], low: true }, name); else this.onram?.(name); }
  /** News about the game of tag. */
  game(m) {
    const was = this.round, ui = this.ui; if (!m.it) { this.round = null; if (m.lost && was) ui.toast(m.lost === this.id ? 'Time! You were it' : `Time! ${nameOf(m.name)} was it`, m.lost === this.id ? 'So you lose this round.' : 'You got away this time.'); else if (m.alone && was) ui.toast('Tag is over', 'Nobody is left to play with.', '', 3000); return; }
    const me = m.it === this.id, name = nameOf(m.name); this.round = { it: m.it, me, name, ends: performance.now() + m.left * 1000 }; if (was?.it === m.it) return;
    if (me) ui.toast('You’re it!', 'Ram another rider before the time runs out.', ui.saved.tagged ? '' : 'Rather not play? Choose “Leave me be” in the Menu.', 5000), ui.saved.tagged = 1; else if (was?.me) ui.toast(`${name} is it now`, 'Get away!', '', 3500); else ui.toast(`${name} is it`, was ? 'Keep clear.' : 'A game of tag: keep clear of them until the time runs out.', '', was ? 3000 : 5500);
  }
  /** The line about tag at the top of the screen, or null. */
  get tag() { const R = this.round; if (!R || !this.plays) return null; const r = this.near.get(R.it), p = this.ear, d = !R.me && r && !r.gone && p ? Math.hypot(r.x - p.x, r.z - p.z) : 0; return { me: R.me, left: Math.max(0, Math.ceil((R.ends - performance.now()) / 1000)), text: R.me ? 'You’re it' : `${R.name} is it`, far: d > 0 ? Math.round(d / 5) * 5 : 0, safe: this.safe }; }
  /** Tells the server whether this rider can be run into: not if they would rather not, nor while they look at the map or the menu. */
  mood(calm) { if (calm === this.calm || this.ws?.readyState !== 1 || !this.code) return; this.calm = calm; this.ws.send(JSON.stringify({ t: 'calm', on: calm })); }

  /** Once a frame. off: not on the bike just now. high: looking down from the map. */
  update(dt, t, bike, camera, { off = false, high = false, spill = null, people = null, busy = false } = {}) {
    this.people = people; this.mood(!!this.ui.saved.calm || busy);
    if (!this.fleet) return; const p = bike.pos, ws = this.ws; this.wait += dt; if (this.wait >= EVERY && ws?.readyState === 1 && this.code && ws.bufferedAmount < 4096) { this.wait = Math.min(this.wait - EVERY, EVERY); write(this.buf, 0, { x: p.x, z: p.z, yaw: bike.yaw, v: bike.v, lean: bike.lean, hop: bike.air > 0 ? bike.y : 0, off, ...spill }); ws.send(this.buf.buffer); }
    if (this.code && ws?.readyState === 1 && performance.now() - (this.asked || -1e9) > (high ? 1000 : 4000)) { this.asked = performance.now(); ws.send('{"t":"map"}'); } // where everybody is: often while looking at the city map, now and then while riding
    this.ear = { x: p.x, z: p.z, rx: Math.cos(bike.camYaw + bike.look), rz: Math.sin(bike.camYaw + bike.look) }; const at = performance.now() - this.clock - BEHIND; this.list.length = 0;
    this.voice.update(this.near, this.ear, this.ui.saved.vol); for (const r of this.near.values()) { this.glide(r, at, dt); if (!r.gone) this.list.push(r); }
    for (const q of this.all) { const r = this.near.get(q.id); if (r && !r.gone) { q.x = r.x; q.z = r.z; } } this.fleet.list = this.list.filter(r => !r.fell); this.fleet.place(p.x, p.z, high); this.fleet.draw(t); this.bikes.list = this.list.filter(r => r.fell).map(r => r.bike); this.bikes.place(p.x, p.z, high); this.bikes.draw(t); this.size = null; for (const r of this.near.values()) this.label(r, dt, camera, high);
  }
  /** Puts a rider where they were at that moment, between the two places known around it. If the news is late they roll on for a moment, then wait. */
  glide(r, at, dt) {
    const S = r.S; while (S.length > 2 && S[1].t <= at) S.shift(); const a = S[0], b = S[1]; if (!a) { r.gone = true; return; } let x, z, yaw, v, lean, hop;
    { const q = b && at >= b.t ? b : a, h = r.hit; r.safe = S.at(-1).safe; r.it = S.at(-1).it; if (h && (q.down || q.foot || performance.now() > h.till)) r.hit = null; this.fallen(r, r.hit || q, dt); }
    if (b && at < b.t) { const k = clamp((at - a.t) / (b.t - a.t), 0, 1); x = lerp(a.x, b.x, k); z = lerp(a.z, b.z, k); yaw = a.yaw + angleTo(a.yaw, b.yaw) * k; v = lerp(a.v, b.v, k); lean = lerp(a.lean, b.lean, k); hop = lerp(a.hop, b.hop, k); }
    else { const q = b || a, late = q.down ? 0 : clamp((at - q.t) / 1000, 0, .4); x = q.x + Math.sin(q.yaw) * q.v * late; z = q.z - Math.cos(q.yaw) * q.v * late; yaw = q.yaw; v = late < .4 ? q.v : 0; lean = q.lean; hop = late < .3 ? q.hop : 0; }
    if (r.fell) { yaw = r.who?.yaw ?? yaw; hop = lean = 0; } const g = this.streets.height(x, z); r.y = r.gone || hop > g ? Math.max(g, hop) : damp(r.y, g, 18, dt); r.x = x; r.z = z; r.yaw = yaw; r.v = v; r.roll = -lean; r.state.speed = v; r.state.roll += v * dt / .31; r.state.crank += Math.max(0, v) * dt / 1.05; r.gone = a.off;
    if (r.fell && r.who && !r.who.down) { const p = r.who; p.v = Math.hypot(x - p.x, z - p.z) / (dt || 1) < 9 ? v : 0; p.yaw += angleTo(p.yaw, (b || a).yaw) * Math.min(1, dt * 12); p.x = damp(p.x, x, 14, dt); p.z = damp(p.z, z, 14, dt); } if (r.fell && r.who) { r.x = r.who.x; r.z = r.who.z; }
  }
  /** Somebody who has come off: their bike lies there, and they themselves are drawn as one of the people on foot, first thrown by the physics on this computer and then led to wherever they say they are. */
  fallen(r, q, dt) {
    const P = this.people; if (!q.down && !q.foot || q.off) { if (r.fell) this.upright(r); return; }
    if (!r.fell) { r.fell = true; r.t = 0; r.bike = { x: r.gone ? q.x + q.bx : r.x, y: r.y || 0, z: r.gone ? q.z + q.bz : r.z, yaw: r.gone ? 0 : r.yaw, roll: 0, state: {}, side: r.id & 1 ? 1 : -1 }; } r.t += dt; const b = r.bike, tx = q.guess ? b.x : q.x + q.bx, tz = q.guess ? b.z : q.z + q.bz; if (q.guess) q = { ...q, x: r.x, z: r.z }; if (Math.hypot(tx - b.x, tz - b.z) > .7) { b.x = damp(b.x, tx, 6, dt); b.z = damp(b.z, tz, 6, dt); } b.y = this.streets.height(b.x, b.z) + .06 * Math.min(1, r.t * 2); b.roll = b.side * 1.38 * Math.min(1, r.t * 2.2) ** 2;
    if (r.who?.gone) r.who = null; if (!P?.crowd || !P.near(q.x, q.z)) return; r.who ??= P.guest(r.id, r.gone ? q.x : r.x, r.gone ? q.z : r.z, r.gone ? q.yaw : r.yaw, r.gone || q.foot); const p = r.who; if (!p) return;
    if (q.down && !p.down && !r.flown) { r.flown = true; const f = [Math.sin(q.yaw) * q.v, -Math.cos(q.yaw) * q.v]; P.toss(p, [f[0], q.hop * 4, f[1]]); } if (q.foot) { r.flown = false; if (p.down && (p.down.up > .1 || (r.wait = (r.wait || 0) + dt) > 2.5)) { P.rise(p); r.wait = 0; } }
  }
  /** Back on the bike, or gone. */
  upright(r) { r.fell = r.flown = false; if (r.who) this.people.leave(r.who); r.who = null; }
  /** The name over their head: only close by, and not through walls. */
  label(r, dt, camera, high) {
    const c = camera.position, d = Math.hypot(r.x - c.x, r.z - c.z); let on = !r.gone && !high && d < TAG; if (on && (r.look -= dt) < 0) { r.look = .25; r.open = this.streets.clear(c.x, c.z, r.x, r.z); } on &&= r.open;
    let x, y; if (on) { const v = this.V ??= new THREE.Vector3(); v.set(r.x, r.y + CAPSULE + .22, r.z).project(camera); const [w, h] = this.size ||= [innerWidth, innerHeight]; /* once a frame: on a phone, asking after a name has moved makes the browser work out the page again */ x = (v.x + 1) / 2 * w; y = (1 - v.y) / 2 * h; on = v.z < 1 && x > -60 && x < w + 60 && y > 0 && y < h; }
    if (!on) { if (r.tag) r.tag.style.display = 'none'; return; } if (!r.tag) { r.tag = document.createElement('span'); r.tag.textContent = r.name; this.tags.append(r.tag); } r.tag.classList.toggle('talk', this.voice.speaking(r.id)); r.tag.classList.toggle('it', !!r.it); r.tag.classList.toggle('sorry', r.sorry > performance.now()); const s = r.tag.style; s.display = ''; s.opacity = clamp((TAG - d) / 20, 0, 1).toFixed(2); s.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
  }
}
