// Hands the pose to the graphics card. Most bones follow a joint or stay half-way between two, which keeps bends round; three soft ones trail for cloth.
import { Bone, Quaternion, Skeleton, Vector3 } from 'three';
import { BONES, B, CHEST, FOOT, HEAD, OFFSET, PARENT, REST_ARM, REST_LEG, SHIN, SOLE, THIGH, ARM, FORE, TOE_X } from './rig.js';
import { X, Z, blend, places, tip, turns } from './maths.js';

const LEAN = [0, 0, 0, 1, 1, -1, -1, 1, 1, 1, -1, -1, -1], restQ = turns(), restP = places(), back = turns(), TOE = new Vector3(TOE_X, .012 - SOLE, 0);
for (const [i, p] of PARENT.entries()) { restQ[i].setFromAxisAngle(X, LEAN[i] * (i < 7 ? REST_ARM : REST_LEG)); back[i].copy(restQ[i]).invert(); restP[i].set(...OFFSET[i]); if (p >= 0) restP[i].applyQuaternion(restQ[p]).add(restP[p]); }
const toeRest = FOOT.map(j => TOE.clone().applyQuaternion(restQ[j]).add(restP[j]));
const FOLLOW = [[B.pelvis, 0], [B.spine, CHEST, 0], [B.chest, CHEST], [B.neck, HEAD, CHEST], [B.head, HEAD], [B.hair, HEAD]]; // bone, joint, and the joint it shares its turn with
['L', 'R'].forEach((n, s) => { for (const [name, j, other] of [['shoulder', ARM, CHEST], ['arm', ARM], ['elbow', FORE, ARM], ['fore', FORE], ['hand', FORE], ['hip', THIGH, 0], ['thigh', THIGH], ['knee', SHIN, THIGH], ['shin', SHIN], ['foot', FOOT]]) FOLLOW.push([B[name + n], j[s], other?.[s] ?? other]); });
const Q = turns(), H = new Quaternion(), V = new Vector3();

export class Skin extends Skeleton {
  constructor() { super(BONES.map(() => new Bone())); super.update(); this.computeBoneTexture(); }
  update() {} // the bones themselves never move: write() fills their matrices
  /** The bone turns by q about its resting place r, which lands on p. */
  put(bone, q, p, r) { // the work of Matrix4.compose, straight into the picture: this runs 310 times a frame
    const m = this.boneMatrices, o = bone * 16, { x, y, z, w } = q, a = 1 - 2 * (y * y + z * z), b = 2 * (x * y + w * z), c = 2 * (x * z - w * y), d = 2 * (x * y - w * z), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z + w * x), g = 2 * (x * z + w * y), h = 2 * (y * z - w * x), i = 1 - 2 * (x * x + y * y);
    m[o] = a; m[o + 1] = b; m[o + 2] = c; m[o + 4] = d; m[o + 5] = e; m[o + 6] = f; m[o + 8] = g; m[o + 9] = h; m[o + 10] = i;
    m[o + 12] = p.x - a * r.x - d * r.y - g * r.z; m[o + 13] = p.y - b * r.x - e * r.y - h * r.z; m[o + 14] = p.z - c * r.x - f * r.y - i * r.z;
  }
  /** W turns and P places from maths.place; toe: how far each shoe bends (rad). */
  write(W, P, toe, cloth) {
    for (let i = 0; i < Q.length; i++) Q[i].multiplyQuaternions(W[i], back[i]);
    for (const [bone, j, other] of FOLLOW) this.put(bone, other === undefined ? Q[j] : blend(H, Q[other], Q[j], .5), P[j], restP[j]);
    this.put(B.hem, Q[0], V.addVectors(P[0], cloth.shirt), restP[0]);
    ['L', 'R'].forEach((n, s) => {
      const f = FOOT[s], t = THIGH[s]; this.put(B['toe' + n], H.setFromAxisAngle(Z, toe[s]).premultiply(W[f]).multiply(back[f]), V.copy(TOE).applyQuaternion(W[f]).add(P[f]), toeRest[s]);
      this.put(B['cloth' + n], tip(H.copy(Q[t]), cloth.leg[s]), P[t], restP[t]);
    });
    this.boneTexture.needsUpdate = true;
  }
}
