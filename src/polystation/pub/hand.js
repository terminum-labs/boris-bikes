// Hands seen from close by: your own right one with its sleeve, and the barmaid's two. All are Rosie's hand (tools/pubhand.mjs makes public/data/hand.json from her sculpt); a left one is the right one mirrored.
import * as THREE from 'three'; import { json } from '../../net.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), Y = V(0, 1, 0), b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), FORE = 0, PALM = 1; // bones: forearm, hand, then three for each finger, the thumb first
const picture = async (s, srgb) => { const t = new THREE.Texture(await createImageBitmap(new Blob([b64(s)], { type: 'image/webp' }), { colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
const v = V(), w = V(), side = V(), up = V(), D = V(), E = V(), hinge = V(), palm = V(), q = Q(), m0 = new THREE.Matrix4(), scale = V();

/** How the fingers lie, in radians. For the index, middle, ring and little finger: spread, then how far each joint is bent; then a turn (axis times angle) for each joint of the thumb. */
export const POSE = {
  flat: [0.12, -0.242, 0.065, -0.118, 0.02, -0.127, -0.16, -0.047, -0.06, -0.067, -0.168, -0.073, -0.18, -0.073, -0.216, -0.105, -0.22, 0, -0.27, 0, 0, 0, 0, 0, 0],
  loose: [0.03, 0.108, 0.465, 0.132, 0, 0.263, 0.29, 0.233, 0, 0.383, 0.332, 0.227, 0, 0.387, 0.284, 0.195, 0, 0.2, 0.2, 0, 0.15, 0.1, 0, 0.15, 0.1],
  open: [0.08, -0.112, 0.265, 0.002, 0.02, 0.003, 0.06, 0.073, -0.04, 0.083, 0.082, 0.077, -0.12, 0.087, 0.084, 0.045, 0, 0.1, 0.1, 0, 0.1, 0, 0, 0.1, 0],
};
/** How a right hand goes round each thing: its wrist from the middle of the thing (x right, y up, -z away), which way it is turned, and its fingers, all fitted until the skin met it. */
export const GRIP = {
  glass: { at: V(0.0631, 0.0399, 0.0621), lift: 0.1377, turn: 0.1101, pose: [0.333, 0.653, 0.096, 0.16, 0.049, 0.893, 0.089, 0.558, -0.066, 0.878, 0.038, 0.534, -0.167, 0.787, -0.124, -0.004, 0.505, 0.457, 0.484, -0.037, 0.073, -0.128, -0.057, 0.138, 0.099] },
  bag: { at: V(0.1311, -0.0205, 0.0048), lift: -0.1889, turn: 1.1891, pose: [0.346, 0.119, -0.062, -0.079, 0.146, 0.117, 0.018, -0.084, 0.047, 0.127, -0.108, -0.029, -0.229, 0.185, 0.047, -0.051, 0.405, -0.126, 0.163, -0.05, 0.013, -0.136, -0.162, 0.14, 0.181] },
  lever: { at: V(0.046, -0.0129, 0.057), lift: 0.2988, turn: 0.0789, pose: [0.015, 1.607, 0.683, 0.083, 0.019, 1.358, 0.216, 0.946, -0.04, 1.201, 0.238, 0.728, -0.114, 1.107, 0.124, 0.353, 0.693, -0.283, 0.502, -0.095, -0.231, -0.267, -0.049, 0.085, -0.246] },
};
const TURN = Q().setFromRotationMatrix(new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1)); for (const g of Object.values(GRIP)) g.q = Q().setFromEuler(new THREE.Euler(g.lift, g.turn, 0, 'YXZ')).multiply(TURN); // in the file the hand lies along -x with its palm down; here the fingers point away, the palm to the left and the thumb up

/** The hand as it is in the file, unpacked once. */
let parts; const load = () => parts ??= (async () => {
  const j = await json('./data/hand.json'), [map, normalMap] = await Promise.all([picture(j.map, true), picture(j.bump)]), n = j.n, p = new Uint16Array(b64(j.p).buffer), P = Float32Array.from(p, (k, i) => j.lo[i % 3] + k * j.span / 65535), geo = new THREE.BufferGeometry();
  for (const [name, a, size, unit] of [['position', P, 3], ['normal', new Int8Array(b64(j.nor).buffer), 3, true], ['uv', new Uint16Array(b64(j.uv).buffer), 2, true], ['skinIndex', b64(j.b), 4], ['skinWeight', b64(j.w), 4, true]]) geo.setAttribute(name, new THREE.BufferAttribute(a, size, unit)); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(b64(j.i).buffer), 1));
  const J = j.joints.map(a => V(...a)), end = i => J[(i - 2) % 3 === 2 ? 17 + (i - 2) / 3 | 0 : i + 1]; return { geo, map, normalMap, J, bend: J.map((a, i) => i > 4 && i < 17 ? V().crossVectors(v.subVectors(end(i), a), w.set(0, -1, 0)).normalize() : null) };
})().catch(e => { parts = null; throw e; });

export class Hand {
  /** mirrored: a left one. skin: its colour, over the picture. */
  async load(scene, skin, mirrored) {
    const { geo, map, normalMap, J, bend } = await load(); this.J = J; this.bend = bend; this.size = V(1, 1, mirrored ? -1 : 1); const B = this.bones = J.slice(0, 17).map(() => new THREE.Bone());
    B.forEach((b, i) => { b.position.copy(J[i]); if (i === PALM) return; const p = i > PALM && (i - 2) % 3 ? i - 1 : PALM; b.position.sub(J[p]); B[p].add(b); });
    const m = this.mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ map, normalMap, color: new THREE.Color(...skin), roughness: .64, fog: false, envMapIntensity: 0 })); m.name = mirrored ? 'Left-hand' : 'Right-hand'; m.frustumCulled = m.matrixAutoUpdate = false; m.add(B[PALM]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(B)); scene.add(m); return this;
  }
  /** Lays the fingers: k 0 open .. 1 as the pose says. */
  pose(a, k = 1) {
    const B = this.bones; for (let i = 0; i < 4; i++) for (let n = 0; n < 3; n++) { const b = B[5 + i * 3 + n].quaternion.setFromAxisAngle(this.bend[5 + i * 3 + n], a[i * 4 + n + 1] * k); if (!n) b.premultiply(q.setFromAxisAngle(Y, a[i * 4] * k)); }
    for (let n = 0; n < 3; n++) { v.fromArray(a, 16 + n * 3); const l = v.length(); B[2 + n].quaternion.setFromAxisAngle(l ? v.divideScalar(l) : Y, l * k); }
  }
  /** Puts the wrist at P, turned by q. from: where the elbow is, for the end of the forearm. */
  place(P, turn, from) {
    const m = this.mesh, b = this.bones[FORE], J = this.J[FORE]; m.matrix.compose(P, turn, this.size); m.matrixWorldNeedsUpdate = true; v.copy(from).applyMatrix4(m0.copy(m.matrix).invert()).normalize(); b.quaternion.setFromUnitVectors(w.copy(J).normalize(), v); b.position.copy(J).applyQuaternion(b.quaternion); m.updateMatrixWorld(true);
  }
}

/** One arm of the game's people, from the shoulder (bone a: 7 left, 11 right) to the wrist. */
export class Arm {
  constructor(J, a) { this.a = a; this.side = a > 9 ? 1 : -1; const P = this.J = [0, 1, 2].map(i => V(...J[a + i])), up = V(-this.side); this.L1 = P[0].distanceTo(P[1]); this.L2 = P[1].distanceTo(P[2]); this.rest = [0, 1, 1].map(i => frame(w.subVectors(P[i + 1], P[i]).normalize(), up, new THREE.Matrix4()).transpose()); this.elbow = V(); }
  /** From S to W, with the elbow towards `pole` and the palm facing n, into the crowd's bones. What is too far stretches it a little. */
  reach(out, S, W, pole, n) {
    D.subVectors(W, S); const l = D.length(), f = Math.max(1, l / ((this.L1 + this.L2) * .998)), A = this.L1 * f, C = this.L2 * f, t = (A * A - C * C + l * l) / (2 * l); D.divideScalar(l); hinge.crossVectors(D, pole).normalize().multiplyScalar(this.side); E.copy(pole).addScaledVector(D, -pole.dot(D)).normalize().multiplyScalar(Math.sqrt(Math.max(0, A * A - t * t))).addScaledVector(D, t).add(S); this.elbow.copy(E);
    this.bone(out, 0, 0, S, v.subVectors(E, S).normalize(), hinge); v.subVectors(W, E).normalize(); D.copy(W).addScaledVector(v, -.006); this.bone(out, 1, 2, D, v, palm.copy(n).multiplyScalar(1.6).add(hinge)); this.bone(out, 2, 2, D, v, n);
  }
  /** Puts bone i so that its joint j lies at p, running along d with the palm side to n. */
  bone(out, i, j, p, d, n) { const m = frame(d, n, m0).multiply(this.rest[i]), e = m.elements, o = (this.a + i) * 12; scale.copy(this.J[j]).applyMatrix4(m).negate().add(p); for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) out[o + r * 4 + c] = e[c * 4 + r]; out[o + r * 4 + 3] = scale.getComponent(r); } }
}
/** Axes: the first along d, the second as near n as it can be. */
const frame = (d, n, out) => { side.crossVectors(d, n).normalize(); return out.makeBasis(d, up.crossVectors(side, d), side); };
