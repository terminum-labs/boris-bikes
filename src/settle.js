// Thousands of shapes never move, and are not worked out again in every frame. The ground lies in squares of 512 m, and the squares far away are skipped as a whole.
import * as THREE from 'three';
const Q = 512, SEEN = 2500 /* no pixel changes, not even through the longest lens */, LOW = 1500, still = () => {}; let cells = null, last = null;
/** Gathers the shapes of the ground by squares. */
function squares(ground) {
  const by = new Map(), sphere = new THREE.Sphere();
  function cell(sphere) {
    const i = Math.floor(sphere.center.x / Q), j = Math.floor(sphere.center.z / Q), k = i * 4096 + j;
    if (!by.has(k)) {
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      g.userData = { at: [(i + .5) * Q, (j + .5) * Q], tiles: [], near: true, bounds: new THREE.Sphere() };
      by.set(k, g);
    }
    return by.get(k);
  }
  const matrix = new THREE.Matrix4();
  for (const o of [...ground.children]) {
    if (o.isBatchedMesh) {
      for (let i = 0; i < o.instanceCount; i++) {
        o.getMatrixAt(i, matrix);
        o.getBoundingSphereAt(o.getGeometryIdAt(i), sphere).applyMatrix4(matrix);
        if (sphere.radius <= 700) cell(sphere).userData.tiles.push([o, i]);
      }
      continue;
    }
    const s = o.geometry?.boundingSphere;
    if (!s || s.radius > 700 || o.children.length) continue;
    sphere.copy(s).applyMatrix4(o.matrixWorld);
    const g = cell(sphere);
    g.userData.bounds.union(sphere);
    g.add(o);
  }
  for (const g of by.values()) { if (!g.children.length) continue; ground.add(g); g.updateMatrixWorld(true); g.updateMatrixWorld = still; }
  return [...by.values()];
}
/** Once everything is loaded. ground: the group of all ground shapes; groups: others that stand still; see(view, camera): told before each drawing what the camera sees. */
export function settleDown(scene, ground, groups, see = still) {
  scene.updateMatrixWorld(true);
  // The scene stays at the origin. Rebuilding its matrix would force an update
  // of every descendant, including meshes that move only through instancing.
  scene.matrixAutoUpdate = false;
  cells = squares(ground);
  // Test each square once per camera. Keep off-screen casters for the sun.
  const view = new THREE.Frustum(), pv = new THREE.Matrix4();
  const keep = o => o.castShadow || !o.frustumCulled;
  scene.onBeforeRender = (_renderer, _scene, camera) => {
    view.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const g of cells) g.visible = g.userData.near && (view.intersectsSphere(g.userData.bounds) || g.children.some(keep));
    see(view, camera);
  };
  for (const g of [ground, ...groups]) placed(g);
}
/** Another piece of the map has been built: settles it, and gives back what puts it with the rest. */
export function settleMore(ground, groups) { const all = [ground, ...groups]; for (const g of all) g.updateMatrixWorld(true); const own = squares(ground); for (const g of all) placed(g); return () => { cells.push(...own); last = null; }; }
/** What is added later is placed once. */
function placed(g) { g.matrixAutoUpdate = false; g.updateMatrixWorld = still; const add = g.add; g.add = function (...L) { add.apply(this, L); for (const o of L) o.updateMatrixWorld(true); return this; }; }
export function look(x, y, z, low) {
  const limit = y > 25 ? Infinity : low ? LOW : SEEN;
  if (!cells || last && last.limit === limit && (limit === Infinity || Math.abs(last.x - x) + Math.abs(last.z - z) < 20)) return;
  last = { x, z, limit };
  for (const { userData: cell } of cells) {
    const near = Math.hypot(cell.at[0] - x, cell.at[1] - z) < limit;
    if (cell.near === near) continue;
    cell.near = near;
    for (const [batch, i] of cell.tiles) batch.setVisibleAt(i, near);
  }
}
