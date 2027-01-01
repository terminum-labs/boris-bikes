// Keeps standing feet where they are on the pitch, lets them go again without a jump, and steps when a waiting player is turned or pushed.
import { Vector3 } from 'three';
import { FOOT, HEEL_X, SHIN, SHIN_LEN, SOLE, THIGH, THIGH_LEN, TOE_X } from './rig.js';
import { X, clamp, damp, hump, reach, smooth, twist, wrap } from './maths.js';

const PULL = .34; // m a planted foot may trail its place in the animation before it has to move
const LET_GO = 24.4, SETTLE = 28.6; // 1/s: how fast a lifted foot swings back to the animation, and a landing one reaches the ground
const STEP_AT = .13, STEP_TURN = .5, STEP_TIME = .2, STEP_LIFT = .07; // m, rad, s, m: a waiting player shuffles
const HOP = .13, HOP_LIFT = .06; // s, m: a foot left too far behind by a hard cut takes a quick extra step
const EARLY = .16, EARLY_LIFT = .035; // share of the stride, m: left behind later than this in its time on the ground, it starts its swing early instead (it would lift at .5)
const TWIST = .9; // rad a planted foot may turn against the leg
const MAX_DROP = .2, DROP_SPEED = 2; // m the hips may sink to reach a far foot; m/s
const LEG = (THIGH_LEN + SHIN_LEN) * .985; // m, as far as it stretches
const BALL = new Vector3(TOE_X, -SOLE, 0), HEEL = new Vector3(HEEL_X, -SOLE, 0), T = new Vector3(), H = new Vector3(), F = new Vector3(), NOW = new Vector3(), SPOT = new Vector3();

// Places on the pitch are Vector3 with the way the foot points as y. at: where it stands; off: how far it is from the animation; shown: where it was last drawn; to: where its ankle goes.
const fresh = () => ({ down: false, at: new Vector3(), off: new Vector3(), from: new Vector3(), shown: new Vector3(), to: new Vector3(), own: 0, w: 0, step: -1, hop: 0, early: false, left: 0, aimed: false, far: 0, turn: 0 });
export class Feet {
  constructor() { this.toe = [0, 0]; this.reset(); }
  reset() { this.f = [fresh(), fresh()]; this.first = true; this.drop = 0; }

  /**
   * W, P: the pose. where: { x, z, yaw, scale } of the player. want: bit per foot that should stand. waiting: standing still, so feet step by themselves.
   * aim[l]: a place seen from the player that pulls the ball of a foot, by its share w. lead: how far ahead (m, pitch) to put a landing foot; swing: how far through its stride each leg is.
   */
  solve(dt, W, P, where, want, waiting, aim, lead, swing, loose) {
    const c = Math.cos(where.yaw), s = Math.sin(where.yaw), k = where.scale; let need = 0;
    this.f.forEach((f, l) => {
      const A = aim[l], q = W[FOOT[l]], ankle = P[FOOT[l]], other = this.f[1 - l], u = swing?.[l]; T.copy(BALL).applyQuaternion(q); H.copy(HEEL).applyQuaternion(q); F.copy(X).applyQuaternion(q);
      if (Math.hypot(F.x, F.z) > .25) f.own = Math.atan2(F.z, F.x); const x = T.x + ankle.x, z = T.z + ankle.z; NOW.set(where.x + (x * c - z * s) * k, where.yaw + f.own, where.z + (x * s + z * c) * k);

      if (f.early && !(u < .5 && u >= f.left)) f.early = false;
      const hops = f.hop > 0, plant = (want >> l & 1) && A.w < .05 && !f.early && !(hops && f.high === HOP_LIFT); let lift = 0; if (hops) { f.hop -= dt / HOP; lift = hump(f.hop) * f.high; }
      if (this.first) { f.down = plant; f.at.copy(NOW); f.w = +plant; }
      const near = !swing ? 0 : u < .4 ? 1 : smooth(.62, .98, u); f.off.multiplyScalar(Math.exp(-dt * LET_GO)); if (f.aimed && !(A.w > 0) || f.down && !plant) { f.off.subVectors(f.shown, NOW).addScaledVector(lead, -near).y = wrap(f.turn); f.down = f.aimed = false; f.step = -1; } // let go of, by the ball or by the ground
      SPOT.addVectors(NOW, f.off); if (!f.down) SPOT.addScaledVector(lead, near);
      if (plant && !f.down) { f.down = true; f.step = -1; f.at.copy(SPOT); f.off.set(0, 0, 0); }
      if (f.down) {
        const far = Math.hypot(NOW.x - f.at.x, NOW.z - f.at.z); f.far = far;
        if (!waiting) f.step = -1; else if (f.step < 0 && other.step < 0 && (far > STEP_AT * k || Math.abs(wrap(NOW.y - f.at.y)) > STEP_TURN) && !(other.down && other.far > far)) { f.step = 0; f.from.copy(f.at); }
        if (f.step >= 0) { f.step += dt / STEP_TIME; const t = smooth(0, 1, f.step); f.at.lerpVectors(f.from, NOW, t).y = f.from.y + wrap(NOW.y - f.from.y) * t; lift += hump(f.step) * STEP_LIFT; if (f.step >= 1) f.step = -1; }
        else if (far > PULL * k) { f.w = Math.min(f.w, .6); f.hop = 1; f.early = u > EARLY; f.left = u; f.high = f.early ? EARLY_LIFT : HOP_LIFT; }
        const turn = wrap(f.at.y - NOW.y); if (Math.abs(turn) > TWIST) f.at.y = NOW.y + Math.sign(turn) * TWIST; SPOT.copy(f.at);
      }
      f.w = this.first ? f.w : damp(f.w, +f.down, SETTLE, dt); f.shown.copy(SPOT); f.turn = wrap(SPOT.y - NOW.y);

      // Back to the player's own view, turn the foot, keep the sole out of the ground
      twist(q, -f.turn); const y = T.y + ankle.y, low = y + Math.min(0, H.y - T.y), rx = (SPOT.x - where.x) / k, rz = (SPOT.z - where.z) / k; f.to.set(rx * c + rz * s, y - (low < 0 ? low : low * f.w) + lift, -rx * s + rz * c);
      if (A.w > 0) { f.to.lerp(H.set(A.x, Math.max(A.y, .02), A.z), A.w); f.shown.set(where.x + (f.to.x * c - f.to.z * s) * k, 0, where.z + (f.to.x * s + f.to.z * c) * k); f.aimed = true; }
      this.toe[l] = clamp(-Math.asin(clamp(F.y, -1, 1)), 0, .85) * smooth(.07, .01, f.to.y); f.to.sub(T.copy(BALL).applyQuaternion(q)); // heel up, toes still flat on the ground
      if ((f.w > .4 || A.w > .3) && !loose) { const hip = P[THIGH[l]], h = Math.hypot(f.to.x - hip.x, f.to.z - hip.z); need = Math.max(need, (hip.y - f.to.y - Math.sqrt(Math.max(.01, LEG * LEG - h * h))) * Math.max(smooth(.4, .9, f.w), smooth(.3, .9, A.w))); }
    });
    need = clamp(need, 0, MAX_DROP); this.drop = this.first ? need : this.drop + clamp(damp(0, need - this.drop, need > this.drop ? 40 : 14, dt), -DROP_SPEED * dt, DROP_SPEED * dt); for (const p of P) p.y -= this.drop;
    this.f.forEach((f, l) => { const [a, b, e] = [THIGH[l], SHIN[l], FOOT[l]]; F.copy(X).applyQuaternion(W[e]); F.x += .6; F.y = Math.max(0, F.y); reach(W[a], W[b], P[a], P[b], P[e], f.to, THIGH_LEN, SHIN_LEN, F); }); this.first = false;
  }
}
