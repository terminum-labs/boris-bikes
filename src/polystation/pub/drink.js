// One sip: lift, touch, tip, swallow, lower. The glass turns about its rim at the lips, and the drink goes down because the glass is tipped, by as much as really runs out.
import * as THREE from 'three'; import { clamp } from '../../data.js';
const { PI, sin, cos, acos, sqrt, min, max, abs, tan } = Math, part = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }, mix = (a, b, t) => a + (b - a) * t;
export const LONG = 1.85, AWAY = 1.15; // seconds: a sip, and putting the empty down
const line = (P, y) => { for (let i = 1; i < P.length; i++) if (y <= P[i][1] && P[i][1] > P[i - 1][1]) return P[i - 1][0] + (P[i][0] - P[i - 1][0]) * max(0, y - P[i - 1][1]) / (P[i][1] - P[i - 1][1]); return P[P.length - 1][0]; };
/** What the hand and the drink need to know of a glass: its outline outside and inside ([radius, height], from the foot up). */
export function glassShape(outer, inner) {
  const H = outer[outer.length - 1][1], N = 40, y0 = inner[0][1], top = inner[inner.length - 1][1], dy = (top - y0) / N, r = Float64Array.from({ length: N }, (_, i) => line(inner, y0 + (i + .5) * dy)), rim = outer[outer.length - 1][0], lip = inner[inner.length - 1][0];
  /** How much lies under a flat surface at height h over the foot, with the glass leaning by the angle whose sine and cosine are s and c. */
  const under = (h, s, c) => { let v = 0; for (let i = 0; i < N; i++) { const y = y0 + (i + .5) * dy, R = r[i]; if (s < 1e-3) { v += PI * R * R * clamp((h / c - y0) / dy - i, 0, 1); continue; } const a = (y * c - h) / s; v += a >= R ? 0 : a <= -R ? PI * R * R : R * R * acos(a / R) - a * sqrt(R * R - a * a); } return v * dy; };
  const spill = t => under(top * cos(t) - lip * sin(t), sin(t), cos(t)); /* what a glass leaning by t can still hold */
  const find = (f, a, b, up) => { for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (f(m) > 0 === up) b = m; else a = m; } return (a + b) / 2; };
  let v = 0; const more = h => under(h, 0, 1) - v, less = t => spill(t) - v; let S = 0, C = 1; const flat = h => under(h, S, C) - v;
  return { H, rim, grip: 'glass', lipAt: [0, H, rim], mouth: [-.098, -.125], low: .074, brim: t => top * cos(t) - lip * sin(t),
    volume: h => under(h, 0, 1), height: q => { v = q; return find(more, y0, top, true); }, spill,
    /** The lean at which just q is left. */
    lean: q => { v = q; return find(less, .02, 1.72, false); },
    /** Height of the surface over the foot, leaning by t with q in it. */
    surface: (q, t) => { v = q; S = sin(t); C = cos(t); return find(flat, min(0, top * C) - .05, top * abs(C) + .05, true); } };
}
const R = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), O = new THREE.Vector3(), F = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(0, 0, 0, 'YXZ'), fromQ = new THREE.Quaternion(), NOD = [-.35, .15] /* how far down and up you can look and still drink */;
/** Where the thing in your hand is, from one frame to the next. */
export class Drink {
  constructor() { this.off = new THREE.Vector3(); this.hand = new THREE.Matrix4(); /* the thing as the hand has hold of it: a glass is round, so the hand need not go round with it */ this.start = new THREE.Matrix4(); this.t = 9; this.shut = 1; this.lift = this.tip = 0; this.theta = 0; this.gone = -1; this.spot = new THREE.Vector3(); this.there = false; }
  /** Taken from where it stands (a matrix): the hand comes up, closes, and brings it over. */
  take(from) { this.t = 0; this.gone = -1; this.start.copy(from); this.lift = this.tip = 0; }
  /** Empty: it goes down on to the spot given (a point in the room), or with none, out of sight at your side. */
  put(spot) { this.gone = 0; this.there = !!spot; if (spot) this.spot.copy(spot); }
  /** Before a sip: a and b are the heights of the drink before and after. */
  sip(shape, a, b) { this.a = shape.lean ? min(1.45, shape.lean(shape.volume(a))) : .1; this.to(shape, b); }
  /** How far it will be tipped: until b is left. */
  to(shape, b) { this.b = shape.lean ? min(1.66, shape.lean(shape.volume(b))) : shape.tips; }
  /** k: 0..1 through a sip, or 0. Writes the matrix of the thing into out. */
  place(shape, camera, dt, k, bob, out) {
    this.t += dt; if (this.gone >= 0) this.gone += dt; const e = camera.matrixWorld.elements, g = this.gone, bag = !!shape.shake, go = bag ? part(.08, .44, k) : part(0, .3, k), down = part(.73, .97, k), l = this.lift = go * (1 - down), run = bag ? part(0, .4, k) : part(.35, .62, k) /* a bag turns over before it comes up */, back = part(.67, bag ? .95 : .9, k), pre = this.a * .62 * part(.13, .35, k); this.tip = k > 0 ? run * (1 - back) : 0;
    // nobody drinks at the ceiling or at their shoes: the head comes most of the way level for the sip, and goes back to where you were looking. It follows an empty down, too
    const p0 = Math.asin(clamp(-e[9], -1, 1)), n0 = clamp(p0, NOD[0], NOD[1]); camera.rotateX((n0 - p0) * .75 * part(0, .34, k) * (1 - part(.7, 1, k)) - (g >= 0 ? (this.there ? clamp(p0 + .42, 0, .3) : .06) * part(0, .5, g) * (1 - part(.6, 1, g)) : 0));
    camera.rotateX(.075 * this.tip * min(1.2, this.b || 0)); camera.updateMatrixWorld();
    // the way you face; the mouth goes with the head, but not all the way up or down
    F.set(-e[8], -e[9], -e[10]); const pitch = Math.asin(clamp(F.y, -1, 1)), yaw = Math.atan2(-F.x, -F.z), p = clamp(pitch, -.75, .7), t = tan(camera.fov * PI / 360), wide = t * camera.aspect;
    O.setFromMatrixPosition(camera.matrixWorld); const lean = k > 0 ? (mix(pre, this.b, run)) * (1 - back) : 0, face = clamp(lean - p, .4 * run * (1 - back), 1.75), up = sin(PI * part(0, .34, k)), set = sin(PI * clamp((k - .88) / .12, 0, 1));
    // at rest: low on the right, upright whichever way you look
    const z = .43, x = min(.165, z * wide * .56); A.set(x, -.178 - bob * (1 - l) - set * .007, -z).applyMatrix4(camera.matrixWorld);
    // at the lips: B is where the rim rests on them
    E.set(p, yaw, 0); Q.setFromEuler(E); const mouth = shape.mouth; B.set(0, mouth[0] + .0025 * sin(k * 95) * part(.42, .5, k) * (1 - part(.62, .7, k)), mouth[1]).applyQuaternion(Q).add(O);
    // the lean is wanted against the world, but never so little that the glass would point back at you
    const shake = shape.shake ? shape.shake * sin(k * 62) * part(.42, .5, k) * (1 - part(.62, .7, k)) : 0, w = shake + mix(.05, mix(.05, face + p, part(.02, .25, k) * (1 - part(.8, .98, k))), 1); this.theta = w; E.set(w - .06 * up * (1 - l), yaw + .1 * (1 - l), -.05 * (1 - l)); T.setFromEuler(E);
    const L = shape.lipAt; R.makeRotationFromQuaternion(T); F.set(L[0], L[1], L[2]).applyQuaternion(T); /* from the foot to the lip */ A.y -= shape.low; A.add(F); A.lerp(B, l); A.y += .012 * up * (1 - l); A.sub(F);
    // fresh from the bar: the hand reaches it, shuts, and it comes along
    const s = this.t; this.shut = part(0, .36, s); let away = 0, aside = 1 - part(.1, .34, s), behind = 1 - part(0, .22, s); /* open, it comes up beside the thing, then in to it from the side */ const come = part(.32, .8, s); if (come < 1) { O.setFromMatrixPosition(this.start); A.lerp(O, 1 - come); A.y += .05 * sin(PI * come); fromQ.setFromRotationMatrix(this.start); T.slerp(fromQ, 1 - come); }
    // empty: down on to the bar, upright, let go, and the hand comes away. Or down at your side
    if (g >= 0) { const c = part(.04, this.there ? .56 : .9, g); if (this.there) { A.lerp(this.spot, c); A.y += .035 * sin(PI * c); fromQ.setFromAxisAngle(UP, yaw + .1); T.slerp(fromQ, c); this.shut = 1 - part(.57, .93, g); aside = part(.59, .83, g); behind = part(.71, 1, g); away = part(.8, AWAY, g); } else { E.set(0, yaw + .1, 0); T.slerp(fromQ.setFromEuler(E), min(1, c * 3)); F.set(.02, -.34, .02).applyMatrix4(R.extractRotation(camera.matrixWorld)); A.addScaledVector(F, c); } }
    this.off.set(.165 * aside + .05 * away, -.16 * behind * behind - .25 * away, .25 * behind + .3 * away).applyAxisAngle(UP, yaw); out.compose(A, T, one); this.hand.copy(out); if (!bag && come < 1) { const m = this.start.elements, d = yaw + .1 - Math.atan2(m[8], m[10]); this.hand.multiply(R.makeRotationY((d - Math.round(d / (2 * PI)) * 2 * PI) * (1 - come))); } return this;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
