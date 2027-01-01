// After a goal and at full time: who celebrates, who hangs his head, when each one starts and where he goes.
import { sin, cos, atan2, hypot } from './exact.js';
import { clamp, wrap, bearing, TAU } from './maths.js';
import { startAct, canAct, isActing, isDown } from './moves.js';
import { HALF_L, HALF_W, attack } from './pitch.js';

const CORNER_X = 4, CORNER_Z = 2.5; // m from the end and side walls, where the scorer runs to
const GET_UP = 0.6; // s a man who was on the ground needs first
const RING = 1.3; // m from the scorer to the men round him
const CAMERA = { along: 3, across: 5.9, most: 9.3 }; // m, where the goal picture is taken from: back from the scorer, towards the near side, and never beyond
const IN_VIEW = 0.9, RING_GAP = 1.1; // rad either side of that line that stays clear of team-mates, and between two of them
const JOY_RUN = 0.75, JOY_FAR = 3; // share of a run; m from his place where a team-mate still runs flat out
const FAN = 0.85; // rad between the ways two beaten men walk off

/** Gives every player his own mood. Nobody but the scorer starts yet: each has his own moment. */
export function setMoods(w, happy) {
  const { players, phase } = w.state, star = players[w.star], stays = phase === 'over', side = attack(happy), r = w.random;
  const cx = stays ? star.x : side * (HALF_L - CORNER_X), cz = stays ? star.z : (star.z < 0 ? -1 : 1) * (HALF_W - CORNER_Z);
  const eye = atan2(Math.min(CAMERA.most, cz + CAMERA.across) - cz, -side * CAMERA.along); // from the scorer to the camera
  const round = (p) => { const a = bearing({ x: cx, z: cz }, p) - eye; return a - Math.floor(a / TAU) * TAU; };
  const set = (p, name, wait, x, z, yaw, pace) => {
    const mind = w.minds[p.id];
    mind.wish.kind = ''; mind.turning = false; mind.offFoot = 0;
    mind.feel = { name, at: w.time + wait, x, z, yaw, pace };
    if (!wait && !isDown(p)) begin(p, mind);
  };
  set(star, 'celebrate', 0, cx, cz, 0, 0);
  // Team-mates each get a place round the scorer, on the side they come from, with a gap towards the camera.
  let last = IN_VIEW - RING_GAP;
  w.men[happy].filter((p) => p !== star).sort((a, b) => round(a) - round(b)).forEach((p, i, mates) => {
    last = clamp(round(p), last + RING_GAP, TAU - IN_VIEW - (mates.length - 1 - i) * RING_GAP);
    const a = eye + last;
    set(p, 'celebrate', 0.15 + 0.5 * r(), clamp(cx + cos(a) * RING, 1 - HALF_L, HALF_L - 1), clamp(cz + sin(a) * RING, 1 - HALF_W, HALF_W - 1), 0, 0);
  });
  // Beaten men turn from the goal and walk off, fanned out so that no two go the same way.
  const sad = (p, turn) => set(p, 'dejected', 0.1 + 0.8 * r(), p.x, p.z, wrap((side < 0 ? 0 : Math.PI) - side * turn), 0.55 + 0.45 * r());
  [...w.men[1 - happy]].sort((a, b) => a.z - b.z).forEach((p, i) => sad(p, (i - 1.5 + (r() - 0.5) * 0.5) * FAN));
  for (const p of players) if (p.keeper && p !== star) { if (p.team === happy) set(p, 'celebrate', 0.15 + 0.5 * r(), p.x, p.z, 0, 0); else sad(p, 0); }
}

function begin(p, mind) {
  mind.drive.t = 0; mind.feel.at = Infinity;
  startAct(p, mind, mind.feel.name);
}

/** Every step between plays: starts each man's mood when his moment comes, and says where he goes. */
export function followMoods(w) {
  const star = w.state.players[w.star];
  for (const p of w.state.players) {
    const mind = w.minds[p.id], f = mind.feel, o = mind.order, waits = f.at < Infinity;
    o.x = o.z = 0; o.sprint = o.face = false;
    if (isDown(p) || isActing(p, 'dive')) { if (waits) f.at = Math.max(f.at, w.time + GET_UP); continue; }
    if (waits) { if (w.time < f.at || !canAct(p)) continue; begin(p, mind); }
    if (f.name === 'dejected') { o.x = cos(f.yaw) * f.pace; o.z = sin(f.yaw) * f.pace; continue; }
    const dx = f.x - p.x, dz = f.z - p.z, d = hypot(dx, dz), k = (p !== star && d > JOY_FAR ? 1 : JOY_RUN) / Math.max(1, d);
    if (d > 0.25) { o.x = dx * k; o.z = dz * k; }
    if (d < 1 && p !== star && !p.keeper) { o.face = true; o.yaw = bearing(p, star); }
  }
}
