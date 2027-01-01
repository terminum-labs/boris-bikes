// Seeded random numbers (mulberry32, as in Garuda Street Cup), so a match replays exactly.
export function makeRandom(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Bell-shaped, mean 0, spread about 1, never beyond 3: errors look human, with no wild outliers.
  next.bell = () => (next() + next() + next() + next() + next() + next() - 3) * 1.41;
  Object.defineProperty(next, 'at', { get: () => a, set(v) { a = v | 0; } }); // where it has got to, so a match can be copied
  return next;
}
