// A match against another person, on this computer. It looks like the match in sim/ to the rest of the game.
//
// There are two copies of it. `sure` has only taken steps for which the server has said what both of you did. `guess` runs ahead of
// it, so that your own man answers at once: it knows your buttons and supposes the other goes on as before. When that turns out wrong,
// `guess` starts again from `sure` and catches up within the same frame; what jumped is eased over a few frames (nudge).
// Things that must never be taken back, a goal and the whistle, wait until they are sure.
import { createMatch } from '../sim/index.js';
import { pack, unpack, held, writeUp, readDown, fingerprint, fromText, STILL, AWAY, JOY, SECONDS } from './wire.js';

export const STEP = 1 / 60;
const DELAY = 2;                  // steps between a button and its effect: hides most of the wrong guesses, and nobody can feel it
const MOST_AHEAD = 45;            // steps the guess may run ahead. Further than this the line is as good as down, and the match waits
const MOST_STEPS = 10;            // a frame
const SEND = 2;                   // steps in a message
const WANT = 2.5, WINDOW = 45;    // steps by which your news should reach the server early, at the worst moment among so many messages
const PULL = .02, MOST_PULL = .1; // how much faster or slower time runs for each step off that, and at most
const EASE = 11;                  // 1/s, how fast a jump is eased away
const TOO_FAR = 4;                // m, a jump that is not eased
const SAME = 20;                  // steps between two guesses at one and the same event
const LATE = 30;                  // steps after which an event is not worth showing any more
const KEEP = 512;                 // steps remembered
const FINAL = new Set(['goal', 'whistle', 'over']);
const turn = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export class Duel {
  /** send(bytes), ask(): wants the whole match again. */
  constructor({ side, seed, seconds = SECONDS, send, ask }) {
    this.side = side; this.send = send; this.ask = ask; const o = { side, seed, seconds, both: true, joy: JOY };
    this.sure = createMatch(o); this.guess = createMatch(o); this.at = this.known = 0; // steps taken by each
    this.mine = new Array(KEEP).fill(STILL); this.used = new Array(KEEP).fill(STILL); this.theirs = STILL; // what you asked for, what the guess supposed the other did, and what they did last
    this.outbox = []; this.early = []; this.owed = 0; this.pace = 1; this.wrong = false; this.seen = []; this.round = 0; this.fresh = []; this.asked = -1e9; this.repaired = 0; this.redone = 0;
    this.nudge = { ball: { x: 0, y: 0, z: 0 }, players: this.guess.state.players.map(() => ({ x: 0, z: 0, yaw: 0 })), on: false }; this.away = false; this.heardAt = performance.now();
  }
  get state() { return this.guess.state; }
  /** What may be said about the match: never a goal that is only a guess. */
  get facts() { const g = this.guess.state, s = this.sure.state; return (g.phase === 'goal' || g.phase === 'over') && g.phase !== s.phase ? s : g; }
  /** Share of a step that the picture is past the last one. */
  get part() { return Math.min(1, this.owed / STEP); }
  /** The line has been silent for so long that the match stands still. */
  get stuck() { return this.at - this.known >= MOST_AHEAD; }

  /** News from the server: what both of you did. */
  hear(bytes) {
    const m = readDown(new DataView(bytes)); this.heardAt = performance.now(); if (m.first > this.known) return this.lost(); // something went missing, as when the line was changed
    this.early.push(m.early); if (this.early.length > WINDOW) this.early.shift(); const other = 1 - this.side;
    m.pairs.forEach((p, i) => {
      const f = m.first + i; if (f !== this.known) return; this.sure.stepBoth(unpack(p[0]), unpack(p[1])); this.known++;
      if (f >= this.at || p[other] !== this.used[f % KEEP] || p[this.side] !== this.mine[f % KEEP]) this.wrong = true;
      this.theirs = p[other]; this.away = p[other] === AWAY; for (const e of this.sure.drain()) this.tell(e, f, true);
    });
    if (this.known === m.first + m.pairs.length && fingerprint(this.sure) !== m.print) { this.repaired++; this.lost(); }
  }
  lost() { const now = performance.now(); if (now - this.asked < 1000) return; this.asked = now; this.ask(); }
  /** The whole match, after the line was down. */
  repair(text) { this.sure.put(fromText(text)); this.sure.drain(); this.known = this.sure.world.step; this.theirs = STILL; this.wrong = true; this.asked = -1e9; this.heardAt = performance.now(); }

  /** Once a frame. input(): asked for once, when a step needs it, so that a quick tap is never lost. each(events, late): after every step, and once more for news about steps gone by. */
  play(dt, input, each) {
    if (this.wrong) this.again(); this.ease(dt); this.pull();
    this.owed += dt * this.pace; let n = Math.min(MOST_STEPS, Math.floor(this.owed / STEP)); if (this.owed > MOST_STEPS * STEP) this.owed = n * STEP;
    let ask = null; for (; n > 0; n--) {
      this.owed -= STEP; if (this.stuck) { this.owed = 0; break; }
      ask ??= input(); const to = this.at + DELAY; this.mine[to % KEEP] = pack(ask); ask.trick = null; if (!this.outbox.length) this.first = to; this.outbox.push(this.mine[to % KEEP]); if (this.outbox.length >= SEND) this.post();
      this.step(this.guess, this.at++, false); each(this.take());
    }
    if (this.fresh.length) each(this.take(), true);
  }
  post() { this.send(writeUp(this.first, this.outbox)); this.outbox.length = 0; }
  take() { const e = this.fresh; this.fresh = []; return e; }

  step(match, f) {
    const mine = unpack(this.mine[f % KEEP]), code = this.used[f % KEEP] = held(this.theirs), theirs = unpack(code);
    if (this.side) match.stepBoth(theirs, mine); else match.stepBoth(mine, theirs);
    for (const e of match.drain()) if (!FINAL.has(e.type)) this.tell(e, f, false);
  }

  /** The guess was wrong: from what is sure to where we were. */
  again() {
    this.wrong = false; this.redone++; this.round++; const { ball: B, players: P } = this.nudge, s = this.guess.state; // where everything is drawn now
    B.x += s.ball.x; B.y += s.ball.y; B.z += s.ball.z; s.players.forEach((p, i) => { P[i].x += p.x; P[i].z += p.z; P[i].yaw += p.yaw; });
    this.guess.put(this.sure.copy()); if (this.known > this.at) { this.at = this.known; this.outbox.length = 0; for (let i = 0; i < DELAY; i++) this.mine[(this.at + i) % KEEP] = STILL; } for (let f = this.known; f < this.at; f++) this.step(this.guess, f);
    const q = this.guess.state, b = q.ball; B.x -= b.x; B.y -= b.y; B.z -= b.z; if (Math.hypot(B.x, B.y, B.z) > TOO_FAR) B.x = B.y = B.z = 0;
    q.players.forEach((p, i) => { const n = P[i]; n.x -= p.x; n.z -= p.z; n.yaw = turn(n.yaw - p.yaw); if (Math.hypot(n.x, n.z) > TOO_FAR) n.x = n.z = n.yaw = 0; });
  }
  ease(dt) { const k = Math.exp(-EASE * dt), { ball: B, players } = this.nudge; B.x *= k; B.y *= k; B.z *= k; for (const n of players) { n.x *= k; n.z *= k; n.yaw *= k; } }
  /** Keeps this computer as far ahead of the server as the line needs, and no further. */
  pull() { if (!this.early.length) { this.pace = 1; return; } const off = WANT - Math.min(...this.early); this.pace = 1 + Math.max(-MOST_PULL, Math.min(MOST_PULL, Math.abs(off) < 1 ? 0 : off * PULL)); }

  /** An event is shown once, however often it is guessed at. */
  tell(e, f, sure) {
    if (e.type === 'switch' && e.team !== this.side) return; const key = `${e.type} ${e.id ?? ''} ${e.kind ?? e.part ?? ''}`, S = this.seen; while (S.length && S[0].f < this.known - KEEP / 4) S.shift();
    const was = S.find(q => q.key === key && !q.sure && q.round !== this.round && Math.abs(q.f - f) <= SAME) || (sure && S.find(q => q.key === key && !q.sure && Math.abs(q.f - f) <= SAME));
    if (was) { was.round = this.round; was.f = f; was.sure = sure; return; }
    S.push({ key, f, round: this.round, sure }); if (FINAL.has(e.type) || this.at - f < LATE) { e.ago = Math.max(0, this.at - f - 1); this.fresh.push(e); }
  }
  drain() { return this.take(); }
  skip() {}
}
