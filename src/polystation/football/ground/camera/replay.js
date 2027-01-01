// The replay: the build-up, a cut to the strike, a cut to the ball going in. What it will show is on the tape, so every angle is picked beforehand, and it differs from the last goals.
import * as THREE from 'three';
import { Glide } from './springs.js';
import { KINDS, PARTS, stand, fault } from './angles.js';
import { clear, overHeads, blocked, inside, INSIDE } from './bodies.js';

const { clamp, smoothstep } = THREE.MathUtils;
const HZ = 60;                                   // frames of tape a second
const BEFORE = .2;                               // s before the strike that the picture cuts to the boot
const FLIGHT = { least: .2, share: .4, soon: .1, late: .4 }; // a shorter flight has no picture of its own for the strike. Else the ball is followed for a share of it, within these s
const BUILD = .7;                                // s of build-up that are worth a picture
const LOOKS = 14;                                // moments of the tape on which an angle is tried
const TIRED = 1.4, REST = .8;                     // how much worse a look counts when it was used last, and what is left of that a cut later
const LAG = { most: .8, share: .13 };            // metres the aim may trail behind the ball, and as a share of the distance. Less on a narrow screen
const OVER = 2.1;                                // metres from which it starts to rise over a head
const CREEP = .012, TIGHT = .86;                 // the lens closes in: share a second, and the most
const REACH = 3.3, FOV = [32, 58];               // metres of pitch to either side of the ball that a trailing camera shows, and its lens in degrees

export function createReplay(feel) {
  const slowX = new Glide(3), slowZ = new Glide(3), aimX = new Glide(15), aimY = new Glide(15), aimZ = new Glide(15), asideX = new Glide(9), asideZ = new Glide(9), lift = new Glide(3.5);
  const cuts = Array.from({ length: 3 }, () => ({ from: 0, angle: PARTS.build[0] })), used = {}, o = { end: 1, x: 0, z: 0, goalZ: 0 }, p = new THREE.Vector3(), b = new THREE.Vector3(), soft = { x: 0, y: 0, z: 0 }, fly = { vx: 0, vz: 0 }; let n = 0, now = -1, on = 0, was = 0;

  /** The angle with the clearest view from frame a to frame z of the tape. */
  function choose(part, tape, s, a, z) {
    let best = 1e9, pick = PARTS[part][0]; const cost = PARTS[part].map(q => used[q.look] || 0);
    for (let i = 0; i <= LOOKS; i++) { const f = a + (z - a) * i / LOOKS; tape.read(f, s); PARTS[part].forEach((q, j) => { cost[j] += fault(stand(p, q, s.ball, o, (f - a) / HZ * 1.6), q, s) / LOOKS; }); }
    PARTS[part].forEach((q, j) => { if (cost[j] < best) { best = cost[j]; pick = q; } });
    for (const k in used) used[k] *= REST;
    used[pick.look] = (used[pick.look] || 0) + TIRED; return pick;
  }
  const cut = (from, part, tape, s, to) => { const c = cuts[n++]; c.from = from; c.angle = choose(part, tape, s, from, to); };

  return {
    get angle() { return cuts[Math.max(0, now)].angle.kind; },
    plan(s, tape, end) {
      n = 0; now = -1; was = tape?.from ?? 0; o.end = end; if (!tape) { cuts[n++].angle = PARTS.build[2]; return; }
      const { from, to, strike, goal } = tape, flight = (goal - strike) / HZ, swing = strike - BEFORE * HZ, short = flight < FLIGHT.least;
      tape.read(goal, s); o.goalZ = s.ball.z; tape.read(strike, s); o.x = s.ball.x; o.z = s.ball.z; fly.vx = end; fly.vz = 0;
      const line = short ? swing : strike + clamp(flight * FLIGHT.share, FLIGHT.soon, FLIGHT.late) * HZ, build = swing - from > BUILD * HZ;
      if (build || short) cut(from, 'build', tape, s, Math.max(swing, from + 1)); if (!short) cut(build ? swing : from, 'strike', tape, s, line); if (line > from) cut(line, 'finish', tape, s, Math.min(to, goal + .3 * HZ));
      tape.read(from, s);
    },
    /** Writes into `out`. True when the picture has cut. */
    step(out, dt, s, tape, aspect) {
      const at = tape?.at ?? 0, B = s.ball; let next = now < 0 ? 0 : now; while (next + 1 < n && at >= cuts[next + 1].from) next++;
      const fresh = next !== now; now = next; on = fresh ? 0 : on + dt; const { angle } = cuts[now], K = KINDS[angle.kind];
      if (fresh) { slowX.set(B.x); slowZ.set(B.z); aimX.set(B.x); aimY.set(B.y); aimZ.set(B.z); }
      if (tape) { if (was < tape.strike && at >= tape.strike) feel.hit('strike', 1, true, fly); if (was < tape.goal && at >= tape.goal) feel.hit('line', 1, true); was = at; }
      soft.x = slowX.step(dt, B.x); soft.y = B.y; soft.z = slowZ.step(dt, B.z); stand(p, angle, soft, o, on);
      if (!K.out) { // step aside for bodies, look over whoever is in the way, rise over heads
        b.copy(p); clear(s, b, K.grip); if (fresh) { asideX.set(b.x - p.x); asideZ.set(b.z - p.z); } p.x += asideX.step(dt, b.x - p.x); p.z += asideZ.step(dt, b.z - p.z); inside(p);
        const over = angle.kind === 'trail' || angle.kind === 'wide' ? blocked(s, p, B.x, B.z) : 0; if (fresh) lift.set(over); p.y = Math.min(INSIDE.top, Math.max(p.y + lift.step(dt, over), overHeads(s, p, Math.min(OVER, K.grip + .6))));
      }
      const far = Math.hypot(p.x - B.x, p.z - B.z), lag = Math.min(LAG.most, far * LAG.share * Math.min(1, aspect * 1.2)); out.pos.copy(p); out.aim.set(clamp(aimX.step(dt, B.x), B.x - lag, B.x + lag), Math.max(K.low, clamp(aimY.step(dt, B.y), B.y - lag, B.y + lag) * .85), clamp(aimZ.step(dt, B.z), B.z - lag, B.z + lag));
      const fov = K.fov || clamp(2 * Math.atan(REACH / Math.max(Math.hypot(p.x - soft.x, p.z - soft.z), 2.5)) * 57.3, ...FOV); out.fov = Math.min(74, fov * (aspect < 1 ? 1.2 : 1)) * Math.max(TIGHT, 1 - on * CREEP); out.roll = feel.calm ? 0 : angle.side * .035 * (1 - smoothstep(on, 0, 2.5) * .6);
      return fresh;
    },
  };
}
