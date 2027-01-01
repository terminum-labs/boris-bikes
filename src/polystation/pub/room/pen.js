/** Drawing shorthand: a round dot, an oval, a filled block, and whatever f draws moved to x, y and turned by a. */
export const dot = (g, x, y, r, how = 'fill') => { g.beginPath(); g.arc(x, y, r, 0, 7); g[how](); }, oval = (g, x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
export const slab = (g, ink, ...box) => { g.fillStyle = ink; g.fillRect(...box); }, turned = (g, x, y, a, f) => { g.save(); g.translate(x, y); g.rotate(a); f(); g.restore(); };
export const edge = (g, ink, wide, ...box) => { g.strokeStyle = ink; g.lineWidth = wide; g.strokeRect(...box); }, hoop = (g, ink, wide, x, y, r) => { g.strokeStyle = ink; g.lineWidth = wide; dot(g, x, y, r, 'stroke'); };
