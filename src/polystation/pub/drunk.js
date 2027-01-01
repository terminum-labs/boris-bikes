// How much has been drunk, and how it wears off: three minutes a pint. Water takes one off at once; crisps soften the next one.
export const WEAR = 180, OUT = 12;
/** The pints at which the tables in haze.js and sway.js say how strong each thing is. rise() reads between them, and is exactly nought at nought. */
const PINTS = [0, 1, 3, 5, 6, 8, 11];
export const rise = (level, table) => { for (let i = 1; i < PINTS.length; i++) if (level < PINTS[i]) { const a = PINTS[i - 1]; return table[i - 1] + (table[i] - table[i - 1]) * (level - a) / (PINTS[i] - a); } return table[PINTS.length - 1]; };
export class Drunk {
  constructor() { this.level = 0; /* pints still at work, falls smoothly */ this.row = 0; /* pints since last fully sober */ this.kind = null; this.soft = false; }
  pint(kind) { this.level += this.soft ? .6 : 1; this.soft = false; this.row++; this.kind = kind; return this.row; }
  water() { this.level = Math.max(0, this.level - 1); if (!this.level) this.row = 0; }
  /** Set outright: waking up somewhere, and the tests. Leaves the kind alone. */
  set(level, row = level) { this.level = Math.max(0, level); this.row = this.level ? Math.max(0, row) : 0; if (!this.level) this.kind = null; }
  crisps() { this.soft = true; }
  update(dt) { if (!this.level) return; this.level = Math.max(0, this.level - dt / WEAR); if (!this.level) { this.row = 0; this.kind = null; } }
}
