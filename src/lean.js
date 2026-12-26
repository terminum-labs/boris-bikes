// Shapes and pictures live on the graphics card. Once they are there, the game's own copy is let go, or London would sit in memory twice.
import * as THREE from 'three';

export const lean = typeof location !== 'undefined' && !/[?&](film|keep)/.test(location.search);

/** A painted picture, let go once it is on the card. Given a function, it is painted when a renderer first asks for it, and again for the album (viewer.js), which has a renderer of its own. */
export function lettering(from) {
  const paint = typeof from === 'function' ? from : () => null, texture = new THREE.CanvasTexture(); let canvas = paint === from ? null : from;
  Object.defineProperty(texture.source, 'data', { get: () => canvas ??= paint(), set: c => { canvas = c; } });
  if (lean) texture.onUpdate = () => { canvas = null; };
  return texture;
}

/** Phones and tablets: the largest pictures come in half size there, where the difference is too small to see. */
export const phone = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || /[?&]phone/.test(location.search));
/** A shadow map is read from its depth. The colour picture that must come with it is never looked at: keep it to one byte a dot. */
export const plainColour = rt => { rt.texture.format = THREE.RedFormat; rt.texture.generateMipmaps = false; return rt; };
export function sunMap(n) { const rt = plainColour(new THREE.WebGLRenderTarget(n, n)), d = rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return rt; }
// three measures a shape corner by corner through several calls each; plain numbers go four times as fast and give the same answer
{ const P = THREE.BufferGeometry.prototype, box = P.computeBoundingBox, ball = P.computeBoundingSphere, plain = g => { const a = g.attributes.position; return a && !g.morphAttributes.position && a.isBufferAttribute && a.itemSize === 3 && !a.normalized && a.array instanceof Float32Array && a.count ? a : null; };
  const span = (a, b) => { const v = a.array, n = a.count * 3; let x0 = Infinity, y0 = x0, z0 = x0, x1 = -x0, y1 = x1, z1 = x1; for (let i = 0; i < n; i += 3) { const x = v[i], y = v[i + 1], z = v[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } b.min.set(x0, y0, z0); b.max.set(x1, y1, z1); return b; }, B = new THREE.Box3();
  P.computeBoundingBox = function () { const a = plain(this); if (!a) return box.call(this); span(a, this.boundingBox ??= new THREE.Box3()); };
  P.computeBoundingSphere = function () { const a = plain(this); if (!a) return ball.call(this); const s = this.boundingSphere ??= new THREE.Sphere(), c = span(a, B).getCenter(s.center), v = a.array, n = a.count * 3; let m = 0; for (let i = 0; i < n; i += 3) { const x = c.x - v[i], y = c.y - v[i + 1], z = c.z - v[i + 2], d = x * x + y * y + z * z; if (d > m) m = d; } s.radius = Math.sqrt(m); }; }
export function releaseArray() { this.array = null; }
/** Lets go of a shape's numbers as soon as they are drawn for the first time. Not for shapes that change later, or that anything still measures. */
export function shed(g) {
  if (!g || g.userData.shed || Object.values(g.attributes).some(a => a.usage === THREE.DynamicDrawUsage)) return g; g.userData.shed = true; if (Object.values(g.attributes).some(a => !a.array) || (g.index && !g.index.array)) return g; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox();
  for (const a of [...Object.values(g.attributes), g.index]) if (a && a.isBufferAttribute && !a.isInstancedBufferAttribute && !a.isInterleavedBufferAttribute && a.usage === THREE.StaticDrawUsage) a.onUpload(releaseArray); return g;
}
/** The same for a picture made of plain numbers. It may be given new numbers later; those are let go too. */
export function drop(t) { t.onUpdate = () => { if (t.image?.data) t.image.data = null; if (t.mipmaps?.length) t.mipmaps = []; }; return t; }
/** Everything in the scene that stands still. */
export function shedAll(root) {
  root.traverse(o => { if (!(o.isMesh || o.isPoints || o.isLine) || !o.geometry?.attributes?.position || o.isSkinnedMesh || o.userData.keep) return;
    if (o.isBatchedMesh && o._geometryInfo?.length) { const s = new THREE.Sphere(); o._geometryInfo.forEach((q, i) => { if (q.active) { o.getBoundingSphereAt(i, s); } }); }
    shed(o.geometry);
    // Indexed BatchedMesh still reads array.BYTES_PER_ELEMENT for each draw offset.
    const index = o.geometry.index;
    if (o.isBatchedMesh && index?.onUploadCallback === releaseArray) index.onUpload(function () { this.array = new this.array.constructor(0); });
  });
}
let flat, stage;
/** Sends shapes to the graphics card now, in one invisible draw, so that loading never holds all of them at once. */
export function send(renderer, scene, camera, roots) {
  const T = new THREE.WebGLRenderTarget(1, 1), t = renderer.getRenderTarget(), s = renderer.shadowMap.autoUpdate, vis = [], cull = []; flat ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); stage ??= Object.assign(new THREE.Scene(), { overrideMaterial: flat, matrixWorldAutoUpdate: false });
  for (const r of roots) { shedAll(r); r.traverse(o => { vis.push([o, o.visible]); o.visible = true; if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } }); }
  renderer.shadowMap.autoUpdate = false; stage.fog = scene.fog; /* or the material is compiled once more without it */ stage.children = roots; try { renderer.setRenderTarget(T); renderer.render(stage, camera); } finally { stage.children = []; renderer.setRenderTarget(t); renderer.shadowMap.autoUpdate = s; for (const o of cull) o.frustumCulled = true; for (const [o, v] of vis) o.visible = v; T.dispose(); }
}
const bytes = o => { let n = o.instanceMatrix?.array.byteLength || 0; for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) n += (a?.data || a)?.array?.byteLength || 0; return n; };
/** The same for all that hangs under root, about a megabyte at a time. */
export function* sending(renderer, scene, camera, root) { const all = []; root.traverse(o => { if (o.geometry) all.push(o); }); let L = [], n = 0; for (const o of all) { L.push(o); if ((n += bytes(o)) < 1e6) continue; send(renderer, scene, camera, L); L = []; n = 0; yield; } if (L.length) send(renderer, scene, camera, L); }
