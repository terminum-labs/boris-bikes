// Every act in the match, in seconds. The animation is retimed to this table.
//   contact  when the foot, hand or body does its work
//   dur      whole length
//   free     when a new act or run may cut it short
//   move     share of running speed kept until then
export const MOVES = Object.freeze({
  pass:      { contact: 0.07, dur: 0.36, free: 0.14, move: 0.9 },
  through:   { contact: 0.07, dur: 0.40, free: 0.15, move: 0.9 },
  loft:      { contact: 0.08, dur: 0.46, free: 0.20, move: 0.75 },
  shoot:     { contact: 0.08, dur: 0.58, free: 0.26, move: 0.6 },
  finesse:   { contact: 0.08, dur: 0.58, free: 0.26, move: 0.6 },
  volley:    { contact: 0.08, dur: 0.54, free: 0.26, move: 0.55 },
  trap:      { contact: 0.03, dur: 0.26, free: 0.03, move: 0.85 },
  tackle:    { contact: 0.12, dur: 0.48, free: 0.40, move: 0.9 },
  slide:     { contact: 0.25, dur: 0.68, free: 0.68, move: 0 },
  stumble:   { contact: 0.05, dur: 0.46, free: 0.36, move: 0.5 },
  fall:      { contact: 0.08, dur: 0.42, free: 0.42, move: 0.12 },
  getup:     { contact: 0.10, dur: 0.40, free: 0.24, move: 0.3 },
  stepover:  { contact: 0.14, dur: 0.44, free: 0.22, move: 0.85 },
  dragback:  { contact: 0.10, dur: 0.46, free: 0.26, move: 0.45 },
  nutmeg:    { contact: 0.08, dur: 0.42, free: 0.24, move: 0.95 },
  dive:      { contact: 0.30, dur: 0.95, free: 0.85, move: 0 },
  catch:     { contact: 0.10, dur: 0.50, free: 0.45, move: 0.3 },
  parry:     { contact: 0.10, dur: 0.50, free: 0.40, move: 0.3 },
  throw:     { contact: 0.28, dur: 0.66, free: 0.50, move: 0.3 },
  celebrate: { contact: 0.40, dur: 3.00, free: 3.00, move: 0.8 },
  dejected:  { contact: 0.50, dur: 3.00, free: 3.00, move: 0.25 },
});
// The person's slide bites sooner. The computer's keeps the full table time, so it can be seen coming.
export const HUMAN_SLIDE_CONTACT = 0.13;

export const KICKS = { pass: 1, through: 1, loft: 1, shoot: 1, finesse: 1, volley: 1, throw: 1 };
export const SHOTS = { shoot: 1, finesse: 1, volley: 1 };
export const TRICKS = { stepover: 1, dragback: 1, nutmeg: 1 };

// The match only ever has one of these per player; seq lets the animation see a repeat.
export function startAct(p, mind, name, dir = 0, height = 0, contact = 0) {
  mind.seq++;
  p.act = { name, t: 0, dur: MOVES[name].dur, contact: contact || MOVES[name].contact, dir, foot: dir > 0 ? 'right' : 'left', height, seq: mind.seq };
  mind.done = false;
  return p.act;
}

export const canAct = (p) => p.act === null || p.act.t >= MOVES[p.act.name].free;
export const isActing = (p, name) => p.act !== null && p.act.name === name;
export const isDown = (p) => isActing(p, 'fall') || isActing(p, 'getup') || isActing(p, 'slide');
export const isTricking = (p) => p.act !== null && TRICKS[p.act.name] === 1 && p.act.t < MOVES[p.act.name].free;
