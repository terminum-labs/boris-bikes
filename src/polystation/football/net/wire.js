// How a match between two people travels. The game and the server (world/football.mjs) both use this file.
// What somebody asks for in one step of the match is five bytes, kept as one whole number so that two are quick to compare:
//   0 x   1 z of the stick (1/127)   2 buttons   3 x   4 z of a trick's side
// Only these travel. Both computers work out the same match from them, to the last bit (sim/exact.js).
//   game to server   252, how many, number of the first step (u32), then 5 bytes a step
//   server to game   252, how many, number of the first step (u32), how early your news comes in steps (i8), 0, fingerprint after the last step (u32), then 10 bytes a step: light, dark
export const FOOTBALL = 252, EACH = 5, UP = 6, DOWN = 12;
export const MOST_UP = 60;                       // steps in one message
export const JOY = 9;                            // s a goal is celebrated and seen again at most, before play goes on without whoever is still watching
export const SECONDS = 180;                      // s of play

const BITS = { pass: 1, through: 2, loft: 4, shoot: 8, sprint: 16, switch: 32 }, TRICK = 64, SKIP = 128;
const B = 256, B2 = B * B, B3 = B2 * B, B4 = B3 * B;
const small = v => Math.round(Math.min(1, Math.max(-1, v || 0)) * 127) + 128;

/** Nobody is playing this side: the computer does. No stick can say it, as they never go below 1. */
export const AWAY = 0;
export function pack(i) {
  let b = i.skip ? SKIP : 0; for (const k in BITS) if (i[k]) b |= BITS[k]; if (i.trick) b |= TRICK;
  return small(i.x) + small(i.z) * B + b * B2 + (i.trick ? small(i.trick.x) * B3 + small(i.trick.z) * B4 : 0);
}
const byte = (c, unit) => Math.floor(c / unit) % B, big = v => (v - 128) / 127;
export function unpack(c) {
  if (c === AWAY) return null; const b = byte(c, B2), i = { x: big(byte(c, 1)), z: big(byte(c, B)), skip: !!(b & SKIP), trick: b & TRICK ? { x: big(byte(c, B3)), z: big(byte(c, B4)) } : null };
  for (const k in BITS) i[k] = !!(b & BITS[k]); return i;
}
export const STILL = pack({});
/** The same again for one more step. A trick is asked for once. */
export const held = c => { const b = byte(c, B2); return b & TRICK ? byte(c, 1) + byte(c, B) * B + (b - TRICK) * B2 : c; };
/** b, with the buttons that a asked for as well: a tap that came too late still counts. */
export function also(a, b) { const p = byte(a, B2), q = byte(b, B2), t = p & TRICK && !(q & TRICK); return b + ((p | q) - q) * B2 + (t ? byte(a, B3) * B3 + byte(a, B4) * B4 : 0); }

const put = (d, o, c) => { for (let k = 0; k < EACH; k++) { d.setUint8(o + k, c % B); c = Math.floor(c / B); } };
const get = (d, o) => { let c = 0; for (let k = EACH; k--;) c = c * B + d.getUint8(o + k); return c; };

export function writeUp(first, codes) {
  const d = new DataView(new ArrayBuffer(UP + codes.length * EACH)); d.setUint8(0, FOOTBALL); d.setUint8(1, codes.length); d.setUint32(2, first, true); codes.forEach((c, i) => put(d, UP + i * EACH, c)); return d.buffer;
}
/** Null if it makes no sense. */
export function readUp(d) {
  const n = d.byteLength > UP ? d.getUint8(1) : 0; if (!n || n > MOST_UP || d.byteLength !== UP + n * EACH) return null;
  const codes = []; for (let i = 0; i < n; i++) { const c = get(d, UP + i * EACH); if (!byte(c, 1) || !byte(c, B)) return null; codes.push(c); } return { first: d.getUint32(2, true), codes };
}
export function writeDown(first, pairs, early, print) {
  const d = new DataView(new ArrayBuffer(DOWN + pairs.length * EACH * 2)); d.setUint8(0, FOOTBALL); d.setUint8(1, pairs.length); d.setUint32(2, first, true); d.setInt8(6, Math.max(-127, Math.min(127, early))); d.setUint32(8, print, true);
  pairs.forEach((p, i) => { put(d, DOWN + i * EACH * 2, p[0]); put(d, DOWN + i * EACH * 2 + EACH, p[1]); }); return d.buffer;
}
export function readDown(d) {
  const pairs = []; for (let o = DOWN; o < d.byteLength; o += EACH * 2) pairs.push([get(d, o), get(d, o + EACH)]);
  return { first: d.getUint32(2, true), early: d.getInt8(6), print: d.getUint32(8, true), pairs };
}

/** A number that differs as soon as two copies of a match do. */
const F = new Float64Array(1), I = new Int32Array(F.buffer);
export function fingerprint(match) {
  const w = match.world, s = w.state, b = s.ball; let h = 2166136261; const add = v => { F[0] = (v ?? 0) + 0; h = Math.imul(h ^ I[0], 16777619); h = Math.imul(h ^ I[1], 16777619); h ^= h >>> 13; };
  add(w.step); add(w.random.at); add(s.clock); add(s.score[0] * 100 + s.score[1]); for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'owner']) add(b[k]);
  for (const p of s.players) { add(p.x); add(p.z); add(p.vx); add(p.vz); add(p.yaw); add(p.stamina); add(p.act?.t); } return h >>> 0;
}

/** A whole match as text, for somebody who comes back to it. Text has no lists of a fixed kind and no Infinity. */
export const toText = copy => JSON.stringify(copy, (k, v) => v === Infinity ? '~' : ArrayBuffer.isView(v) ? { '~': v instanceof Int8Array ? 1 : 8, a: [...v] } : v);
export const fromText = text => JSON.parse(text, (k, v) => v === '~' ? Infinity : v && v['~'] ? v['~'] === 1 ? Int8Array.from(v.a) : Float64Array.from(v.a) : v);
