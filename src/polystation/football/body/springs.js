// Things that swing past their mark and come back: a leaning trunk, a head, cloth and hair.
const TAU = Math.PI * 2, STEP = 1 / 120; // s, the longest step that stays steady

export class Spring {
  /** hz: how fast it swings. damp: 1 settles without passing its mark, .3 swings a few times. most: how far it may go. */
  constructor(hz, damp, most) { this.k = (TAU * hz) ** 2; this.c = 2 * damp * TAU * hz; this.most = most; this.still(); }
  still() { this.x = this.v = 0; }
  /** Moves towards a mark; push is an outside acceleration. */
  step(dt, mark = 0, push = 0) {
    for (let left = dt; left > 1e-6; left -= STEP) { const h = Math.min(left, STEP); this.v = (this.v + h * (push + this.k * (mark - this.x))) / (1 + h * this.c + h * h * this.k); this.x += this.v * h; }
    if (Math.abs(this.x) > this.most) { this.x = Math.sign(this.x) * this.most; if (this.v * this.x > 0) this.v = 0; }
    return this.x;
  }
}
