// You, in the pub's mirrors: Rosie, the game's own lead (src/hero.js), off her bike. Her shapes and paint are the ones the street has already loaded; only the bones are new.
// How she stands, walks and drinks comes from the walkers' own movements (src/people/pose.js), worked out on a body nobody sees; her bones follow it, and her hand closes on the glass by itself.
import * as THREE from 'three'; import { Body, REST, SIDE, RELAX, FIST, wrap, turn, mixGrip } from '../../hero/body.js'; import { INDEX } from '../../hero/rig.js'; import { blink } from '../../hero/acts.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), R = n => REST[INDEX[n]], m0 = new THREE.Matrix4(), ONE = V(1, 1, 1), UP = V(0, 1, 0), NONE = Array.from({ length: 30 }, () => [0, 0, 0]), hip = V(), d = V(), hq = Q(), kq = Q();
const LEG = { L: 14, R: 18 }, ARM = { L: 7, R: 11 }, THICK = .0366; // the glass where she holds it: its radius
const H = SIDE.R, AXIS = H.t.clone().addScaledVector(H.d, .12).normalize(), AT = H.pt(6.9, .4, -4.75), OFF = AT.clone().sub(H.pt(0, 0, 0)); let shut = null; const grip = () => shut ??= { ...wrap('R', AT, AXIS, THICK), thumb: [.3, .3, .3, .8] }, LOOSE = mixGrip(RELAX, FIST, .45), MOUTH = V(0, 1.594, -.098), RIM = V(0, .075, .04); // her lips, and the near edge of the glass from where it is held

export class Rosie {
  /** hero: the rider in the street. mirrors: what each mirror does to a place. */
  constructor(scene, hero, mirrors) {
    const B = this.B = new Body(), S = new THREE.Skeleton(B.bones), I = new THREE.Matrix4(); this.place = new THREE.Matrix4(); this.held = 0; this.last = { p: V(), q: Q(), pole: V(), grip: null }; this.q = {}; this.p = {};
    this.seen = mirrors.map(mx => { const g = new THREE.Group(); g.name = 'rosie-mirrored'; g.matrixAutoUpdate = g.matrixWorldAutoUpdate = false; g.matrix.copy(mx); g.matrixWorld.copy(mx); g.updateMatrixWorld = () => {};
      for (const o of hero.L.play) { const m = new THREE.SkinnedMesh(o.geometry, o.material); if (o.geometry.morphAttributes.position) m.morphTargetInfluences = B.morph; m.bind(S, I); m.bindMode = THREE.DetachedBindMode; m.bindMatrixInverse.identity(); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.updateMatrixWorld = () => {}; m.frustumCulled = m.castShadow = m.receiveShadow = false; m.renderOrder = 12; g.add(m); }
      scene.add(g); return g; });
  }
  /** Where joint i of the unseen body is, and how it is turned. */
  joint(J, out, i) { const o = i * 12, j = J[i], p = this.p[i] ??= V(), q = this.q[i] ??= Q(); m0.set(out[o], out[o + 1], out[o + 2], 0, out[o + 4], out[o + 5], out[o + 6], 0, out[o + 8], out[o + 9], out[o + 10], 0, 0, 0, 0, 1); q.setFromRotationMatrix(m0); p.set(...j).applyMatrix4(m0); p.x += out[o + 3]; p.y += out[o + 7]; p.z += out[o + 11]; return p; }
  /** b, out: the unseen body and its bones, already worked out. s: what it was asked to do. a: where you are. holding: something is in the right hand. Moves the glass in `out` to where she has it. */
  update(dt, t, b, out, s, a, holding) {
    const { B, p, q } = this, J = b.J; for (const i of [0, 3, 5, 7, 9, 11, 13, 14, 16, 18, 20]) this.joint(J, out, i);
    // hips and feet move as far as that body's do, from her own places, so her soles stay on the floor and do not slide
    hip.set(...J[0]).negate().add(p[0]).add(REST[0]); const feet = {}; for (const f of 'LR') { const i = LEG[f] + 2; feet[f] = V(...J[i]).negate().add(p[i]).add(R('foot' + f)); }
    let drop = 0; for (const f of 'LR') { const j = d.copy(R('thigh' + f)).sub(REST[0]).applyQuaternion(q[0]).add(hip), T = feet[f], L = (SIDE[f].lt + SIDE[f].ls) * .998, h = Math.hypot(T.x - j.x, T.z - j.z); drop = Math.max(drop, j.y - T.y - Math.sqrt(Math.max(.01, L * L - h * h))); } hip.y -= Math.min(drop, .12);
    B.spine(hip, q[0], q[3], q[5]);
    for (const f of 'LR') { const o = LEG[f] * 12, g = f === 'L' ? -1 : 1, toe = this.toe(out, LEG[f] + 2); B.leg(f, feet[f], q[LEG[f] + 2], toe, V(g * .1, 0, -1)); }
    this.held += ((holding ? 1 : 0) - this.held) * (1 - Math.exp(-12 * dt)); const k = this.held;
    for (const f of 'LR') {
      const g = f === 'L' ? -1 : 1, i = ARM[f], sh = B.at('arm' + f).clone(), long = (SIDE[f].la + SIDE[f].lf) / (V(...J[i + 1]).distanceTo(V(...J[i])) + V(...J[i + 2]).distanceTo(V(...J[i + 1]))), W = p[i + 2].clone().sub(p[i]).multiplyScalar(long).add(sh), pole = V(g * .35, -.1, 1);
      W.x = g * Math.max(g * W.x, .285); B.arm(f, W, B.Q('chest').clone(), pole); hq.copy(B.Q('fore' + f)).multiply(kq.setFromAxisAngle(V(0, 0, 1), -g * .1)); let F = RELAX;
      if (f === 'R') { const T = this.last;
        if (holding) { // the glass goes where that body has it, measured from her shoulder, and to her lips as she drinks
          const e = 22 * 12, up = this.joint(NONE, out, 22), G = this.glass ??= V(), sip = s.sip || 0; G.copy(up).sub(p[i]).multiplyScalar(long).add(sh); d.copy(RIM).applyQuaternion(q[22]).negate().add(B.carry('head', MOUTH, hip)); G.lerp(d, sip); out[e + 3] = G.x; out[e + 7] = G.y; out[e + 11] = G.z;
          turn(AXIS, H.n, V(0, 1, 0).applyQuaternion(q[22]), V(-.86, .02, -.1 - .3 * sip), T.q); T.p.copy(G).sub(OFF.clone().applyQuaternion(T.q)); T.pole.set(.55, -1, .35 - .4 * sip); T.grip = holding.held ? grip() : LOOSE;
        } // once it is put down, the hand sinks from where it last was
        if (k > .001 && T.grip) { W.lerp(T.p, k); hq.slerp(T.q, k); pole.lerp(T.pole, k); F = mixGrip(RELAX, T.grip, k); } }
      B.arm(f, W, hq.clone(), pole); B.fingers(f, F);
    }
    B.face({ blink: Math.max(blink(t), .02), smile: .3, squint: .1, brow: 0, look: [.03 * Math.sin(t * .9), a.pitch * .35] }); B.commit(); B.root.updateMatrixWorld(true);
    this.place.compose(d.set(a.x, 0, a.z), hq.setFromAxisAngle(UP, -a.yaw), ONE); for (const g of this.seen) for (const m of g.children) m.matrixWorld.multiplyMatrices(g.matrix, this.place);
  }
  toe(out, i) { this.joint(NONE, out, i + 1); kq.copy(this.q[i]).invert().multiply(this.q[i + 1]); return 2 * Math.atan2(kq.x, kq.w); }
}
