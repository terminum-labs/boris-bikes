// Turning, placing and bending the joints of a body. A pose is one Quaternion per joint; places are Vector3, as seen from the player.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { OFFSET, PARENT } from './rig.js';

export const { clamp, lerp, damp } = MathUtils;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; // unlike MathUtils.smoothstep, b may be below a
export const hump = t => Math.sin(Math.PI * clamp(t, 0, 1)); // up and down again
export const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const N = PARENT.length, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
export const turns = () => PARENT.map(() => new Quaternion()), places = () => PARENT.map(() => new Vector3());
const O = OFFSET.map(o => new Vector3(...o)), T = new Quaternion(), T2 = new Quaternion(), D = new Vector3(), K = new Vector3(), M = new Vector3(), F = new Vector3();

export const turnBy = (q, axis, angle) => Math.abs(angle) < 1e-4 ? q : q.premultiply(T.setFromAxisAngle(axis, angle)); // about an axis of the parent
// The same about one axis: to the side, round, and backwards (below 0: forwards).
export const roll = (q, angle) => turnBy(q, X, angle), twist = (q, angle) => turnBy(q, Y, angle), tip = (q, angle) => turnBy(q, Z, angle);
/** Sets o between a and b the short way round. Cheaper than slerp, and as good for steps this small. */
export const blend = (o, a, b, t) => { const s = a.dot(b) < 0 ? -t : t, r = 1 - t; return o.set(a.x * r + b.x * s, a.y * r + b.y * s, a.z * r + b.z * s, a.w * r + b.w * s).normalize(); };
/** Adds a share w of turn number i of a packed list to o. */
export const add = (o, list, i, w) => { const { x, y, z, w: u } = o, a = list[i *= 4], b = list[i + 1], c = list[i + 2], d = list[i + 3], s = x * a + y * b + z * c + u * d < 0 ? -w : w; o.set(x + a * s, y + b * s, z + c * s, u + d * s); };
/** Turn number i of a packed list, on its way (t) to the one `next` further on. */
export const sample = (o, list, i, next, t) => blend(o, T.fromArray(list, i * 4), T2.fromArray(list, (i + next) * 4), t);

/** Turns W and places P of every joint from the local turns q. The place of the pelvis is already in P[0]. */
export function place(q, W, P) {
  W[0].copy(q[0]); for (let i = 1; i < N; i++) { const p = PARENT[i]; P[i].copy(O[i]).applyQuaternion(W[p]).add(P[p]); W[i].multiplyQuaternions(W[p], q[i]); }
}
const swing = (q, from, to) => q.premultiply(T.setFromUnitVectors(from.normalize(), to.normalize()));
/** Bends a limb so that its end lands on the target. qa, qb: the turns of its two bones; a, b, end: its joints; pole: where the middle joint points if the limb is straight. */
export function reach(qa, qb, a, b, end, target, la, lb, pole, longest = .995) {
  const d = D.subVectors(target, a).length() || 1e-6, len = clamp(d, Math.abs(la - lb) + .08, (la + lb) * longest), u = (la * la - lb * lb + len * len) / (2 * len); D.divideScalar(d);
  K.subVectors(b, a).addScaledVector(pole, .06).addScaledVector(D, -K.dot(D)); if (K.lengthSq() < 1e-10) K.copy(pole); K.normalize();
  M.copy(a).addScaledVector(D, u).addScaledVector(K, Math.sqrt(Math.max(0, la * la - u * u))); D.multiplyScalar(len).add(a);
  swing(qb, F.subVectors(end, b), K.subVectors(D, M)); swing(qa, F.subVectors(b, a), K.subVectors(M, a)); b.copy(M); end.copy(D);
}
