// The last few seconds of the match, one frame per step. The live picture and the replay are both read from here,
// so in-between frames are smoothed the same way. No three.js: tested with node.

const BALL = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'owner'];
const BODY = ['x', 'z', 'vx', 'vz', 'yaw', 'stamina'];
const ACT = ['t', 'dur', 'contact', 'dir', 'height', 'seq'];
const YAW = BODY.indexOf('yaw');
const PER_PLAYER = BODY.length + ACT.length;
const JUMP = 1.5; // metres in one step: further than anybody runs or a ball flies, so it was put there. Do not smooth it

const mix = (a, b, k) => a + (b - a) * k;
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Tape {
  constructor(frames, players) {
    this.frames = frames; this.players = players; this.size = BALL.length + players * PER_PLAYER;
    this.data = new Float32Array(frames * this.size);
    this.names = new Array(frames * players).fill(null); // what each player was doing
    this.feet = new Array(frames * players).fill(null);
    this.head = -1; // number of the newest frame, counted from kick-off
  }

  get oldest() { return Math.max(0, this.head - this.frames + 1); }

  clear() { this.head = -1; }

  /** nudge: how far off each is to be drawn, for a match over the line (net/duel.js). */
  write(state, nudge = null) {
    const slot = ++this.head % this.frames, D = this.data; let o = slot * this.size;
    for (const k of BALL) D[o++] = (state.ball[k] ?? 0) + (nudge?.ball[k] ?? 0);
    for (let i = 0; i < this.players; i++) {
      const p = state.players[i], act = p.act, j = slot * this.players + i;
      for (const k of BODY) D[o++] = p[k] + (nudge?.players[i][k] ?? 0);
      for (const k of ACT) D[o++] = act ? act[k] ?? 0 : 0;
      this.names[j] = act ? act.name : null; this.feet[j] = act ? act.foot : null;
    }
  }

  /** Puts the moment `at` (a frame number, may lie between two) into `view`, made by viewOf(). */
  read(at, view) {
    if (this.head < 0) return;
    const late = Math.min(this.head, Math.max(this.oldest, at)), n = Math.floor(late), k = late - n, m = Math.min(this.head, n + 1);
    const D = this.data, sa = n % this.frames, sb = m % this.frames; let a = sa * this.size, b = sb * this.size;
    const ball = view.ball, cut = Math.hypot(D[a] - D[b], D[a + 1] - D[b + 1], D[a + 2] - D[b + 2]) > JUMP ? Math.round(k) : k;
    for (const key of BALL) { ball[key] = key === 'owner' ? D[a] : mix(D[a], D[b], cut); a++; b++; }
    for (let i = 0; i < this.players; i++) {
      const p = view.players[i], act = p.held, put = Math.hypot(D[a] - D[b], D[a + 1] - D[b + 1]) > JUMP ? Math.round(k) : k;
      for (let f = 0; f < BODY.length; f++, a++, b++) p[BODY[f]] = f === YAW ? turn(D[a], D[b], put) : mix(D[a], D[b], put);
      const name = this.names[sa * this.players + i], same = D[a + 5] === D[b + 5] && this.names[sb * this.players + i] === name;
      if (name) {
        for (let f = 0; f < ACT.length; f++) act[ACT[f]] = D[a + f];
        if (same) act.t = mix(D[a], D[b], k);
        act.name = name; act.foot = this.feet[sa * this.players + i];
      }
      p.act = name ? act : null; a += ACT.length; b += ACT.length;
    }
  }
}

/** A copy of the match state for drawing. Everything but positions is shared with the real one. */
export function viewOf(state) {
  return { ...state, ball: { ...state.ball }, players: state.players.map(p => ({ ...p, act: null, held: {} })) };
}
