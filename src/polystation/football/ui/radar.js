// The whole pitch in one small canvas. Light is a solid white dot, dark is a hollow ring, so the sides read without colour.
import { PITCH, HALF_L, HALF_W, MOUTH } from '../sim/pitch.js';
const W = 156, H = 108, PAD = 8;       // css px; the pitch is 3:2 inside
const EVERY = 2;                       // drawn every second frame
const LIGHT = '#f4f2fb', DARK = '#0d0c14', VIOLET = '#a58bff', BALL = '#ffd23a', LINE = '#6d6a86';
const DOT = 3.6, KEEPER = 3, MINE = 5, RING = 8, TAU = Math.PI * 2;

export function createRadar(parent) {
  const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1); c.className = 'fb-radar'; c.width = W * dpr; c.height = H * dpr; c.setAttribute('aria-hidden', 'true'); parent.append(c);
  const g = c.getContext('2d'), back = pitch(dpr), kx = (W - PAD * 2) / PITCH.L, kz = (H - PAD * 2) / PITCH.W; let n = 0;
  return {
    /** flip: the camera looks from the other side, so the radar turns to match. */
    draw(state, flip) {
      if (n++ % EVERY) return; const s = flip ? -1 : 1, X = x => W / 2 + x * s * kx, Y = z => H / 2 + z * s * kz;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(back, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const p of state.players) {
        const x = X(p.x), y = Y(p.z), me = p.id === state.controlled; g.beginPath(); g.arc(x, y, me ? MINE : p.keeper ? KEEPER : DOT, 0, TAU);
        if (p.team === 0) { g.fillStyle = LIGHT; g.fill(); } else { g.fillStyle = DARK; g.fill(); g.lineWidth = 2; g.strokeStyle = VIOLET; g.stroke(); }
        if (me) { g.beginPath(); g.arc(x, y, RING, 0, TAU); g.lineWidth = 2; g.strokeStyle = LIGHT; g.stroke(); }
      }
      g.beginPath(); g.arc(X(state.ball.x), Y(state.ball.z), 3, 0, TAU); g.fillStyle = BALL; g.fill(); g.lineWidth = 1.2; g.strokeStyle = DARK; g.stroke();
    },
  };
}
/** The markings never change, so they are drawn once. */
function pitch(dpr) {
  const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr);
  const kx = (W - PAD * 2) / PITCH.L, kz = (H - PAD * 2) / PITCH.W, l = HALF_L * kx, w = HALF_W * kz, m = MOUTH * kz; g.translate(W / 2, H / 2); g.strokeStyle = LINE; g.lineWidth = 1.2;
  g.strokeRect(-l, -w, l * 2, w * 2); g.beginPath(); g.moveTo(0, -w); g.lineTo(0, w); g.stroke(); g.beginPath(); g.arc(0, 0, 12, 0, TAU); g.stroke();
  g.strokeStyle = LIGHT; g.lineWidth = 3; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(l * s, -m); g.lineTo(l * s, m); } g.stroke(); return c;
}
