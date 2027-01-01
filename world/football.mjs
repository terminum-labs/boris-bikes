// Five-a-side between two riders (src/polystation/football). The server plays the match itself, 60 steps a second, from what both ask
// for, and tells both what that was; so neither can cheat, and nobody has to wait for the other's computer.
// Whoever says nothing for a moment, because the line is down or the tab is hidden, has the computer play for them until they are back.
import { createMatch } from '../src/polystation/football/sim/index.js';
import { unpack, held, also, readUp, writeDown, fingerprint, toText, STILL, AWAY, JOY, SECONDS } from '../src/polystation/football/net/wire.js';

const LASTS = +process.env.FOOTBALL_SECONDS || SECONDS; // of play. Shorter for the tests
const STEP = 1000 / 60, SEND = 2 /* steps in a message */, BEHIND = 250 /* steps that are made up for after a hiccup */;
const START = 350;       // ms before the first step, so that both have got ready
const SILENT = 1500;     // ms without news before the computer takes over
const GONE = 45000;      // ms before a place is given up
const LINGER = 90000;    // ms after the last whistle in which they can still play again
const EARLY = 240;       // steps ahead of time that are taken at all
const RATE = 60, BURST = 120; // messages a second

class Room {
  constructor(a, b, now) { this.seats = [a, b].map(r => ({ r, code: r.code, name: r.name, news: new Map(), last: STILL, late: 0, top: -1, heard: now, gone: false, again: false })); this.fresh(now); }
  fresh(now) {
    this.seed = Math.floor(Math.random() * 2 ** 31); this.match = createMatch({ seed: this.seed, seconds: LASTS, both: true, joy: JOY }); this.n = 0; this.from = now + START; this.first = 0; this.pairs = []; this.over = 0;
    for (const s of this.seats) { s.news.clear(); s.last = STILL; s.late = 0; s.top = -1; s.heard = now + 3000; s.again = s.away = false; }
  }
  /** Buttons for steps to come. Those for a step already taken count for the next one. */
  hear(s, m, now) {
    s.heard = Math.max(s.heard, now); m.codes.forEach((c, i) => { const f = m.first + i; if (f >= this.n + EARLY) return; if (f < this.n) { s.late = s.late ? also(s.late, c) : c; s.last = held(c); } else s.news.set(f, c); if (f > s.top) s.top = f; });
  }
  code(s, now) {
    const f = this.n; let c = s.news.get(f); s.news.delete(f); if (s.gone || now - s.heard > SILENT) { s.late = 0; s.last = STILL; return AWAY; }
    c ??= s.last; if (s.late) { c = also(s.late, c); s.late = 0; s.last = held(s.news.get(f + 1) ?? s.last); } else s.last = held(c); return c;
  }
  step(now) { const [a, b] = this.seats.map(s => this.code(s, now)); this.match.stepBoth(unpack(a), unpack(b)); this.match.drain(); if (!this.pairs.length) this.first = this.n; this.pairs.push([a, b]); this.n++; if (this.pairs.length >= SEND) this.post(); }
  post() { const print = fingerprint(this.match); for (const s of this.seats) if (s.r && !s.gone && s.r.ws.readyState === 1 && s.r.ws.bufferedAmount < 65536) s.r.ws.send(writeDown(this.first, this.pairs, s.top + 1 - this.n, print)); this.pairs = []; }
  /** The match as it stands, with nothing on its way. */
  whole() { if (this.pairs.length) this.post(); return toText(this.match.copy()); }
}

export class Football {
  constructor(say, all) { this.say = say; this.all = all; this.queue = []; this.rooms = new Set(); this.timer = null; }

  /** What riders hear about the pitch: who is waiting for somebody to play. */
  board() { const q = this.queue[0]; return { t: 'pitch', wait: q ? q.r.id : 0, name: q ? q.r.name : 0, side: q ? q.side : 0, playing: this.rooms.size }; }
  tell() { const b = this.board(); for (const r of this.all()) if (r.code) this.say(r, b); }

  hear(r, m, now = Date.now()) {
    const p = r.pitch;
    if (m.do === 'wait') { if (p) return; const side = m.side === 1 ? 1 : 0, i = this.queue.findIndex(q => q.r !== r); this.queue = this.queue.filter(q => q.r !== r); if (i < 0) this.queue.push({ r, side }); else this.pair(this.queue.shift(), { r, side }, now); this.tell(); }
    if (m.do === 'stop') this.leave(r, now);
    if (m.do === 'whole' && p && now - (p.s.asked || 0) > 500) { p.s.asked = now; const whole = p.room.whole(); this.say(r, { t: 'pitch', whole }); }
    if (m.do === 'again' && p?.room.over) { p.s.again = true; const o = p.room.seats.find(s => s !== p.s); if (o.gone) return this.say(r, { t: 'pitch', gone: 1 }); if (o.again) { p.room.fresh(now); this.start(p.room); } else if (o.r) this.say(o.r, { t: 'pitch', again: 1 }); }
  }
  bytes(r, data, now = Date.now()) {
    r.balls = Math.min(BURST, (r.balls ?? BURST) + (now - (r.balled || now)) / 1000 * RATE); r.balled = now; if (r.balls < 1) return; r.balls--;
    const m = readUp(new DataView(data.buffer, data.byteOffset, data.length)); if (!m) return r.ws.close(1008, 'bad football'); if (r.pitch) r.pitch.room.hear(r.pitch.s, m, now); // or the match has just ended
  }

  /** Who waited longest gets the side they asked for. */
  pair(q, z, now) { const [a, b] = q.side ? [z.r, q.r] : [q.r, z.r], room = new Room(a, b, now); this.rooms.add(room); room.seats.forEach(s => { s.r.pitch = { room, s }; }); this.start(room); this.timer ??= setInterval(() => this.tick(), 8); }
  start(room, only = null, whole) { room.seats.forEach((s, side) => { if (s.r && (!only || s === only)) this.say(s.r, { t: 'pitch', go: { side, seed: room.seed, seconds: LASTS, names: room.seats.map(q => q.name), back: !!only }, whole }); }); }

  tick(now = Date.now()) {
    for (const room of this.rooms) {
      const due = Math.floor((now - room.from) / STEP); if (due - room.n > BEHIND) room.from = now - room.n * STEP; else if (!room.over || now - room.over < 9000) while (room.n < due) room.step(now);
      if (!room.over && room.match.state.phase === 'over') room.over = now;
      if (!room.over) for (const s of room.seats) if (!s.gone && now - s.heard > GONE) this.quit(room, s);
      if (room.seats.every(s => s.gone) || (room.over && now - room.over > LINGER)) this.close(room);
    }
    if (!this.rooms.size) { clearInterval(this.timer); this.timer = null; }
  }
  quit(room, s) { s.gone = true; if (s.r) s.r.pitch = null; s.r = null; const o = room.seats.find(q => q !== s); if (!o.gone && o.r) this.say(o.r, { t: 'pitch', gone: 1 }); }
  close(room) { this.rooms.delete(room); for (const s of room.seats) if (s.r) s.r.pitch = null; }
  leave(r) { const n = this.queue.length; this.queue = this.queue.filter(q => q.r !== r); if (r.pitch) this.quit(r.pitch.room, r.pitch.s); if (n !== this.queue.length) this.tell(); }

  /** The line is down. Whoever was playing keeps their place for a while; whoever was only waiting does not. */
  drop(r) { if (r.pitch) { r.pitch.s.r = null; r.pitch = null; } else this.leave(r); }
  /** The same rider on a new line. */
  swap(old, r) { for (const q of this.queue) if (q.r === old) q.r = r; }
  /** Somebody has come, perhaps back to a match that still goes on. */
  hello(r) {
    for (const room of this.rooms) for (const s of room.seats) if (!s.gone && s.code === r.code) { s.r = r; r.pitch = { room, s }; this.start(room, s, room.whole()); }
    if (this.queue.length) this.say(r, this.board());
  }
}
