// Where the loose ball is going, worked out with the real physics on a spare ball.
import { hypot } from './exact.js';
import { makeBall, stepBall } from './ball.js';
import { dist } from './maths.js';
import { runTime } from './movement.js';

export const PATH_DT = 1 / 15; // s between samples
const REFRESH = 0.1; // s
const PLAYABLE = 1.4; // m, highest ball a foot, thigh or chest can take
const RUN_ON = 1.2; // m from the spot when a runner stops heading for it and turns to the ball
const spare = makeBall();

export function updatePath(w) {
  const { path } = w;
  if (!path.stale && w.time - path.at < REFRESH) return;
  Object.assign(spare, w.state.ball);
  for (let i = 0; i < path.x.length; i++) {
    path.x[i] = spare.x; path.y[i] = spare.y; path.z[i] = spare.z;
    stepBall(spare, PATH_DT / 2); stepBall(spare, PATH_DT / 2);
  }
  path.at = w.time; path.stale = false;
}

// Seconds until player p can meet the ball. MEET says where.
export const MEET = { x: 0, z: 0 };
export function meetBall(w, p, reach = 0.45) {
  const { path } = w, late = w.time - path.at, last = path.x.length - 1;
  for (let i = 0; i <= last; i++) {
    const t = i * PATH_DT - late;
    if (i < last && (t < 0 || path.y[i] > PLAYABLE)) continue;
    const dx = path.x[i] - p.x, dz = path.z[i] - p.z, d = hypot(dx, dz), run = runTime(d - reach, (p.vx * dx + p.vz * dz) / (d || 1));
    MEET.x = path.x[i]; MEET.z = path.z[i];
    if (run <= t || i === last) return Math.max(t, run);
  }
  return 9;
}

// Where p should go to receive. A through ball is met in the space it was sent into, not by coming back for it.
export function receiveBall(w, p) {
  const { pass } = w, t = meetBall(w, p, 0.3);
  if (pass.on && pass.to === p.id && pass.kind === 'through' && dist(pass, p) > RUN_ON && dist(w.state.ball, p) > RUN_ON) { MEET.x = pass.x; MEET.z = pass.z; }
  return t;
}
