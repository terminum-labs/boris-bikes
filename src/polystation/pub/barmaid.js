// The barmaid: one of the game's own people (src/people), with hands that have real fingers. What she wants comes from lady-motion.js; here it is drawn.
import * as THREE from 'three'; import { Crowd, loadBody } from '../../people/crowd.js'; import { palette } from '../../people/cast.js'; import { Motion } from './lady-motion.js'; import { Hand, Arm } from './hand.js'; import { opened, part } from './print.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = V(), W = V(), pole = V(), n = V(), away = new THREE.Matrix4();

export class Barmaid {
  /** twin(crowd, matrix): the same drawing again, seen in a mirror. */
  async load(scene, mirrors, twin) {
    const b = await loadBody('mum'), G = opened(b); part(b, i => G.n[i * 4 + 3] !== 1 || !G.on(i, [9, 13, 24, 25, 26, 27])); // her body without its own hands
    const C = this.crowd = new Crowd([b], [], 1); this.b = C.bodies[0]; C.colours(0, palette('mum', 0, 5)); C.castShadow = C.receiveShadow = false; C.under.position.y = -.03; this.arms = [new Arm(b.J, 7), new Arm(b.J, 11)]; this.motion = new Motion(b);
    const stage = this.stage = new THREE.Group(); stage.rotation.y = -Math.PI / 2; stage.add(this.cloth = towel()); this.hands = await Promise.all([true, false].map(left => new Hand().load(stage, SKIN, left))); scene.add(C, stage); for (const mx of mirrors) scene.add(twin(C, mx), ...this.hands.map(h => reflected(h.mesh, mx))); return this;
  }
  /** p: where she stands and what is going on { x, z, want, gap, speak, attend, cue }; you: the customer's eyes; job: null, or what the bar has her do; talking: seconds of speech left. */
  update(dt, p, you, job, talking) {
    const M = this.motion, C = this.crowd, out = C.bonesOf(0), { root, cloth } = M; M.update(dt, p, you, job, talking, out); this.cloth.visible = cloth.on; this.cloth.position.copy(cloth.at); this.cloth.rotation.y = cloth.turn;
    away.copy(M.matrix).invert(); this.arms.forEach((A, i) => {
      const h = M.hands[i], J = A.J[0], o = A.a * 12; S.set(...[0, 4, 8].map(r => out[o + r] * J.x + out[o + r + 1] * J.y + out[o + r + 2] * J.z + out[o + r + 3])); W.copy(h.P).applyMatrix4(away); A.reach(out, S, W, pole.copy(h.elbow), n.set(0, -1, 0).applyQuaternion(h.q).transformDirection(away)); this.hands[i].place(h.P, h.q, A.elbow.applyMatrix4(M.matrix)); this.hands[i].pose(h.pose); });
    C.begin(); C.place(0, -root.at.z, root.at.y, root.at.x, Math.PI / 2 - root.turn, M.size, 1, 0); C.add(C.main, this.b.lods[0], 0); C.stand(0, this.b, .9); C.end();
  }
}
const SKIN = [.2, .175, .146]; // over the picture of the hands, this is the colour of her face
/** In a mirror: the same bones, drawn again on the other side of the glass. */
function reflected(o, mx) { const m = new THREE.SkinnedMesh(o.geometry, o.material); m.bind(o.skeleton, o.bindMatrix); m.bindMode = THREE.DetachedBindMode; m.bindMatrixInverse = o.bindMatrixInverse; m.updateMatrixWorld = () => m.matrixWorld.multiplyMatrices(mx, o.matrixWorld); m.matrixAutoUpdate = m.frustumCulled = false; m.renderOrder = 12; return m; }
/** The bar towel: folded once and none too neatly, blue stripes at the edge. */
function towel() {
  const g = new THREE.PlaneGeometry(.17, .12, 16, 11).rotateX(-Math.PI / 2), P = g.attributes.position, k = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), e = Math.max(Math.abs(x) / .085, Math.abs(z) / .06); P.setXYZ(i, x + .004 * Math.sin(z * 90), .013 * Math.sqrt(Math.max(0, 1 - e ** 6)) + .005 * Math.sin(x * 70 + z * 45) * (1 - e * .7) + .001, z + .005 * Math.sin(x * 60)); k.set(Math.abs(Math.abs(x) - .062) < .007 ? [.03, .2, .42] : [.62, .57, .48], i * 3); } g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(k, 3));
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, fog: false, envMapIntensity: 0 })); o.name = 'towel'; o.visible = false; return o;
}
