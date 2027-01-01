// Small shapes with everything the merged meshes need. aC: which side of the cage, how far it gives when hit, roughness, metalness. aD: takes the board picture, glow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const col = new THREE.Color();
export function dress(g, hex, { side = -1, give = 0, rough = .7, metal = 0, pic = 0, glow = 0 } = {}) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, C = new Float32Array(n * 3), A = new Float32Array(n * 4), D = new Float32Array(n * 2); col.set(hex);
  for (let i = 0; i < n; i++) { col.toArray(C, i * 3); A.set([side, give, rough, metal], i * 4); D.set([pic, glow], i * 2); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aC', new THREE.BufferAttribute(A, 4)); g.setAttribute('aD', new THREE.BufferAttribute(D, 2));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
export const box = (w, h, d, x, y, z, hex, o = {}) => { const g = new THREE.BoxGeometry(w, h, d); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); return dress(g, hex, o); };
const Y = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
/** A round bar from one point to another. */
export const bar = (p0, p1, r, hex, o = {}) => { a.set(...p0); b.set(...p1); const l = a.distanceTo(b), g = new THREE.CylinderGeometry(o.r2 ?? r, r, l, o.seg ?? 7, 1, !o.cap); g.applyQuaternion(q.setFromUnitVectors(Y, b.sub(a).normalize())); g.translate((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2); return dress(g, hex, o); };
export const blob = (rx, ry, rz, x, y, z, hex, o = {}) => { const g = new THREE.SphereGeometry(1, o.seg ?? 10, 7); g.scale(rx, ry, rz); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); return dress(g, hex, o); };
export const join = list => { const g = mergeGeometries(list); g.computeBoundingSphere(); g.computeBoundingBox(); return g; };
