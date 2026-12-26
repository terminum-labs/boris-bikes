// A made-up street with five plots of one style, for tools/facade.mjs. Not part of the game.
import * as THREE from 'three';
import { makeTextures, makeSigns } from '../textures.js';
import { setNoise } from '../kit.js';
import { Sky, Finish } from '../sky.js';
import { STYLES } from './index.js';
import { PLAIN } from './plain.js';
import { MATS } from './place.js';
const cv = document.getElementById('view'), W = 1440, H = 900, R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, preserveDrawingBuffer: true }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.autoClear = false; R.info.autoReset = false; R.setPixelRatio(1); R.setSize(W, H, false);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(66, W / H, .08, 4000), fin = new Finish(R); fin.resize(W, H, 4); const T = makeTextures(); setNoise(T.noise); const sky = new Sky(R, scene, T.noise); sky.res = 4096; let city, FRONT = -6.6, fronts = [], len = 0;
const plane = (w, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, roughness: .92 })); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
const packOf = (head, s) => ({ head, get: k => s[k], lines: k => ({ n: s[k + '.at'].length - 1, at: s[k + '.at'], xy: s[k + '.xy'], of: i => s[k + '.xy'].subarray(s[k + '.at'][i] * 2, s[k + '.at'][i + 1] * 2) }) });
window.FS = {
  async load(id, o = {}) {
    const st = STYLES[id] ?? (id === 'plain' ? PLAIN : null); if (!st) return { error: `no style "${id}". Known: ${Object.keys(STYLES).join(', ')}. Run node tools/catalogue.mjs after adding a file` }; window.STYLE = id; const S = { w: 6, h: 13.5, d: 10, mat: 'stock', use: 'house', gap: 0, ...st.meta.sample, ...o }, n = 5, at = (v, i) => Array.isArray(v) ? v[i % v.length] : v; window.SAMPLE = S;
    const ws = Array.from({ length: n }, (_, i) => at(S.w, i)); len = ws.reduce((a, b) => a + b, 0) + S.gap * (n - 1); const xy = [], ringAt = [0]; let x = -len / 2; for (let i = 0; i < n; i++) { const a = x, b = x + ws[i], d = at(S.d, i); xy.push(b, FRONT, a, FRONT, a, FRONT - d, b, FRONT - d); ringAt.push(ringAt[i] + 4); fronts.push([a, b]); x = b + S.gap; }
    // houses over the road, so that shadows and party walls are right
    const col = (f, K = Float32Array) => K.from({ length: n }, (_, i) => f(i)), pack = packOf({}, { 'ring.at': Uint32Array.from(ringAt), 'ring.xy': Float32Array.from(xy), rings: Uint32Array.from({ length: n + 1 }, (_, i) => i), h: col(i => at(S.h, i)), mh: col(() => 0), rh: col(() => 3), rdir: col(() => -1), mat: col(i => MATS.indexOf(at(S.mat, i))), col: col(() => -1, Int32Array), rcol: col(() => -1, Int32Array), roof: col(i => at(S.roof ?? 0, i)), use: col(i => ['house', 'shop', 'pub', 'theatre'].indexOf(at(S.use, i))), name: col(() => 0), seed: col(i => (S.seed ?? 0) * 997 + i * 7919 + 1213), lm: col(() => 0) });
    const sp = packOf({ names: [S.street ?? 'Sample Street'], hoods: [] }, { edges: Int32Array.from([0, 1, 1, S.rank ?? 4, 0, 72, 0, 0]), 'edge.at': Uint32Array.from([0, 2]), 'edge.xy': Float32Array.from([-160, 0, 160, 0]) });
    await document.fonts?.ready; const { buildBuildings } = await import('../buildings.js'); city = buildBuildings(pack, sp, T, makeSigns(['The Red Lion']), scene, null, new Set()); while (!city.step(60)) await new Promise(f => setTimeout(f, 0)); plane(400, 7.2, 0, 0, 0, 0x4c4c4e); plane(400, 40, 0, .12, -23.6, 0x8d897f); plane(400, 40, 0, .12, 23.6, 0x8d897f);
    await new Promise(f => setTimeout(f, 2500)); const t = performance.now(); city.relief.fill(0, 0); const ms = performance.now() - t; return { style: id, ...city.relief.audit(FRONT), fillMs: Math.round(ms), plots: city.plots };
  },
  async light(k, wet = 0) { sky.set(k, wet); for (let i = 0; i < 40; i++) { sky.follow(new THREE.Vector3(0, 0, 0), 0, -1, 0); await new Promise(f => setTimeout(f, 40)); } },
  view({ from, to, fov = 66, relief = true, high = 0 }) { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(...from); cam.lookAt(...to); cam.updateMatrixWorld(); city.relief.update(from[0], from[2], false, 1e4); while (city.relief.update(from[0], from[2], false, 1e4)); city.relief.group.visible = relief; city.group.children.forEach(m => m.visible = true); const f = cam.getWorldDirection(new THREE.Vector3()), l = Math.hypot(f.x, f.z) || 1; sky.follow(new THREE.Vector3(...from), f.x / l, f.z / l, high); R.info.reset(); fin.render(scene, cam, sky.exposure); return { draws: R.info.render.calls, tris: R.info.render.triangles, png: cv.toDataURL('image/png') }; },
  get plots() { return { fronts, len, FRONT }; },
};
document.title = 'ready';
