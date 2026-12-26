// Draws every tree and plant in town. Close by: the full shape. A little further: the same shape with fewer, larger leaf cards (they shrink and grow smoothly).
// Beyond that: pictures of the tree taken at load from eight sides and from above, lit like the real thing. One draw call per kind, and one for all the pictures.
import * as THREE from 'three';
import { phone } from '../lean.js';
import { U, clamp, hash } from '../data.js';
import { rimAt, covered } from '../outline.js';
import { Grid } from '../streets.js';
import { L } from '../light/chunks.js';
import { SUN } from '../sky.js';
import { mat, depthMat, load, G, FAR, LIGHT, NOISE, TINT } from './mat.js';
const VIEWS = 8, PX = phone ? 128 : 256, COLS = 16, ROWS = 10, SHADE = 178, SQ = 48, SEE = 113; // pictures per tree, their size, the sheet; how far trees still throw a shadow; plants: the squares they are filed by, how far the largest is drawn

const view = (geo, [s, n]) => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.setDrawRange(s, n); g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; return g; };
export class Copies { // one InstancedMesh with a tint, a reach and a wind phase for each copy
  constructor(scene, geo, range, max, name) { const g = this.g = view(geo, range); this.max = max; this.I = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.I.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aI', this.I); const m = this.m = new THREE.InstancedMesh(g, mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = depthMat; m.name = 'green:' + name; m.frustumCulled = false; m.receiveShadow = m.castShadow = true; m.count = 0; m.visible = false; m.renderOrder = 2; scene.add(m); this.n = 0; }
  begin() { this.n = 0; this.items = []; }
  add(o, tree, reach) { const i = this.n; if (i >= this.max) return false; const M = this.m.instanceMatrix.array, k = i * 16, c = Math.cos(o.yaw), s = Math.sin(o.yaw), w = o.sx, h = o.sy; M[k] = c * w; M[k + 1] = 0; M[k + 2] = s * w; M[k + 4] = 0; M[k + 5] = h; M[k + 6] = 0; M[k + 8] = -s * w; M[k + 9] = 0; M[k + 10] = c * w; M[k + 12] = o.x; M[k + 13] = o.y; M[k + 14] = o.z; M[k + 15] = 1; const A = this.I.array; A[i * 4] = o.tint; A[i * 4 + 1] = reach; A[i * 4 + 2] = tree; A[i * 4 + 3] = o.phase; this.items.push(o); this.n++; return true; }
  end() { const m = this.m; m.count = this.n; m.visible = this.n > 0; if (this.n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true; this.I.clearUpdateRanges(); this.I.addUpdateRange(0, this.n * 4); this.I.needsUpdate = true; } }
}

/** One kind of tree or plant: near copies, thinned copies, and shapes that only throw a shadow. */
class Kind {
  constructor(scene, id, v, geo, o) { this.id = id; this.v = v; this.geo = geo; this.o = o; const R = geo.userData; this.near = new Copies(scene, geo, R.a, o.max ?? 36, id); this.mid = new Copies(scene, geo, R.b, o.maxMid ?? 170, id + ':mid'); this.all = [this.near, this.mid]; for (const [q, a] of [[this.near, R.a], [this.mid, R.b]]) { q.m.onBeforeShadow = () => q.g.setDrawRange(R.s[0], R.s[1]); q.m.onBeforeRender = () => { const w = q === this.mid && !G.uFull.value ? R.b2 : a; q.g.setDrawRange(w[0], w[1]); }; }
    if (o.pic) { const f = this.far = new Copies(scene, geo, R.c, 260, id + ':shade'), m = f.m; m.frustumCulled = true; m.intersectsFrustum = f => f === SUN; /* only the sun draws them */ this.all.push(f); } else { this.mid.m.castShadow = (o.see ?? 60) > 50 && o.shadow !== false; if (o.shadow === false) this.near.m.castShadow = false; } }
}

// ---------- the pictures. Colour is kept multiplied by its cover, so that small versions average correctly; the shader divides it again
const pic = { tC: { value: null }, tN: { value: null }, uSun: { value: new THREE.Vector3(0, 1, 0) } };
const bakeMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { mode: { value: 0 }, tLeaf: G.tLeaf, tTilt: G.tTilt, tBark: G.tBark },
  vertexShader: 'in vec3 aC; in vec4 aT, aG; out vec2 vU, vB; out vec3 vN, vP; out vec4 vT; flat out float vK; void main() { vU = uv; vB = aC.xy; vN = normal; vT = vec4(aT.rgb * aT.rgb * 2., aT.a); vK = aG.x; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `precision highp sampler2DArray; in vec2 vU, vB; in vec3 vN, vP; in vec4 vT; flat in float vK; out vec4 o; uniform float mode; uniform sampler2D tLeaf, tTilt; uniform sampler2DArray tBark;
    void main() { vec3 c = vT.rgb, n = normalize(vN); if (vK < .5) { vec4 t = texture(tLeaf, vU); vec3 fn = normalize(cross(dFdx(vP), dFdy(vP))); if (t.a * smoothstep(.0, .3, abs(fn.z)) < .4) discard; c *= t.rgb; vec3 k = texture(tTilt, vU).rgb; n = normalize(n + vec3(k.x * 2. - 1., 0., k.y * 2. - 1.) * .5); } else if (vK < 6.5) c *= texture(tBark, vec3(vB, vK - 1.)).rgb;
      o = mode < .5 ? vec4(sqrt(clamp(c, 0., 1.)), 1.) : vec4(n * .5 + .5, max(vT.a, .06)); }` });
const farMat = new THREE.MeshStandardMaterial({ roughness: 1, alphaToCoverage: true, side: THREE.DoubleSide }); farMat.name = 'green-far';
farMat.onBeforeCompile = s => {
  Object.assign(s.uniforms, pic, { uEye: G.uEye, uNight: U.uNight, uWet: U.uWet });
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aP, aQ; attribute vec3 aR; uniform vec4 uEye; uniform vec3 uSun; varying vec2 vA, vA2; varying float vMix, vFade, vTint, vYaw; varying vec3 vSide;`)
    .replace('#include <begin_vertex>', `
      vec2 to = cameraPosition.xz - aP.xz; float d = distance(uEye.xy, aP.xz), flat_ = length(to), up = cameraPosition.y - aP.y - aQ.y * aR.x * .4; vec2 dir = to / max(flat_, .01); bool top = up > flat_ * .95;
      vFade = uEye.w > .5 ? 1. - aR.z : aR.z > .5 ? smoothstep(24., 40., d) : smoothstep(${(FAR.b - 6).toFixed(1)}, ${FAR.b.toFixed(1)}, d); vYaw = aP.w; vTint = aQ.w;
      vec3 transformed; vec2 c = position.xy; float w = aR.x * aQ.x, h = aR.x * aQ.y, a = atan(dir.x, dir.y) + aP.w, k = mod(a / 6.2831853 * ${VIEWS.toFixed(1)}, ${VIEWS.toFixed(1)}), f0 = floor(k), row = aQ.z * ${(VIEWS + 1).toFixed(1)};
      vec2 q = vec2(c.x + .5, c.y); if (top) { f0 = ${VIEWS.toFixed(1)}; vec2 r = vec2(c.x, c.y - .5) * aR.x; float cs = cos(aP.w), sn = sin(aP.w); r *= vec2(aQ.x, aQ.x); transformed = aP.xyz + vec3(cs * r.x + sn * r.y, h * .55, sn * r.x - cs * r.y); vMix = 0.; } else { transformed = aP.xyz + vec3(dir.y * c.x * w, (c.y - .02) * h, -dir.x * c.x * w); vMix = smoothstep(.3, .7, fract(k)); }
      if (vFade <= 0. || d > 2600.) transformed = vec3(0., -900., 0.);
      float t0 = row + f0, t1 = row + (top ? f0 : mod(f0 + 1., ${VIEWS.toFixed(1)})); vec2 g = vec2(${COLS.toFixed(1)}, ${ROWS.toFixed(1)}), e = clamp(q, .004, .996); vA = (vec2(mod(t0, g.x), floor(t0 / g.x)) + e) / g; vA2 = (vec2(mod(t1, g.x), floor(t1 / g.x)) + e) / g;`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed + uSun * aR.y * aQ.x * 1.25, 1.);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n uniform sampler2D tC, tN; uniform float uNight, uWet; varying vec2 vA, vA2; varying float vMix, vFade, vTint, vYaw; vec4 gN; float gLeafy; ${NOISE} ${TINT}`).replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + LIGHT)
    .replace('#include <map_fragment>', `
      if (vFade < 1. && gh(vec3(gl_FragCoord.xy, 7.)) > vFade) discard; vec4 c = mix(texture2D(tC, vA, -.4), texture2D(tC, vA2, -.4), vMix); if (c.a < .08) discard; vec2 px = dFdx(vA) * vec2(${COLS * PX}., ${ROWS * PX}.), py = dFdy(vA) * vec2(${COLS * PX}., ${ROWS * PX}.); float lod = max(0., .5 * log2(max(dot(px, px), dot(py, py))) - .6);
      gN = mix(texture2D(tN, vA, -.4), texture2D(tN, vA2, -.4), vMix) / c.a; c.rgb /= c.a; float a = clamp((c.a - max(.22, .42 - lod * .05)) / max(fwidth(c.a), .25) + .5, 0., 1.); if (a < .05) discard; c.rgb *= c.rgb; gLeafy = smoothstep(.03, .13, (c.g - c.r) / max(c.g, .01)); diffuseColor = vec4(c.rgb * mix(vec3(1.), treeTint(vTint) * mix(1., .82, uWet), gLeafy), a); // the tint of a tree is for its leaves, not for the trunk`)
    .replace('#include <alphatest_fragment>', '').replace('#include <normal_fragment_begin>', 'vec3 wn = normalize(gN.xyz * 2. - 1.); { float cs = cos(vYaw), sn = sin(vYaw); wn = vec3(cs * wn.x - sn * wn.z, wn.y, sn * wn.x + cs * wn.z); } vec3 normal = normalize((viewMatrix * vec4(wn, 0.)).xyz), nonPerturbedNormal = normal; float faceDirection = 1.;')
    .replace('#include <lights_physical_fragment>', '').replace('#include <lights_fragment_begin>', `float leafy = gLeafy; // trunks and limbs do not glow, and stand in the shade of the crown
      reflectedLight.directDiffuse = greenLight(diffuseColor.rgb * mix(.42, .78, clamp(gN.a * 1.1, 0., 1.)) * mix(.8, 1., leafy), normal, normalize(vViewPosition), .5 * leafy, gN.a, 0., -vViewPosition, normal);`).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '').replace('#include <aomap_fragment>', '');
}; farMat.customProgramCacheKey = () => 'green-far';

/** Everything green that is not a tree: 390,000 in the centre. They stay rows of numbers, and only those in the squares round the rider become objects. */
export class Plants {
  constructor(n) { this.a = new Float32Array(n * 8); this.kind = new Array(n); this.next = new Int32Array(n); this.last = new Map(); this.n = 0; }
  key(i, j) { return i * 65536 + j; }
  add(kind, x, y, z, yaw, sx, sy, tint, phase) { const i = this.n++, k = this.key(Math.floor(x / SQ), Math.floor(z / SQ)); this.a.set([x, y, z, yaw, sx, sy, tint, phase], i * 8); this.kind[i] = kind; this.next[i] = this.last.get(k) ?? -1; this.last.set(k, i); }
  row(i) { const [x, y, z, yaw, sx, sy, tint, phase] = this.a.subarray(i * 8, i * 8 + 8); return { x, y, z, yaw, sx, sy, tint, phase, kind: this.kind[i] }; }
  /** Those of one square, in the order they were planted. */
  at(k) { const L = []; for (let i = this.last.get(k) ?? -1; i >= 0; i = this.next[i]) L.push(this.row(i)); return L.reverse(); }
  has(id) { return this.kind.some(k => k.id === id); }
  of(id) { const L = []; for (let i = 0; i < this.n; i++) if (this.kind[i].id === id) L.push(this.row(i)); return L; }
}

/** Flat pictures do not bear a rider closer than 45 m. */
const close = (x, z) => rimAt(x, z) > -45;
export class Forest {
  constructor(scene) { this.scene = scene; this.kinds = []; this.by = new Map(); this.items = []; this.plants = []; this.near = new Map(); this.last = null; }
  /** Grows the shapes of one model file. Returns its kinds, one for each variant. */
  add(id, mod) { if (this.by.has(id)) return this.by.get(id); const g = mod.green, L = []; for (let v = 0; v < (g.variants || 1); v++) { const k = new Kind(this.scene, id, v, g.make(v), g); if (g.pic) { k.row = this.rows = (this.rows ?? -1) + 1; } this.kinds.push(k); L.push(k); } this.by.set(id, L); return L; }
  /** list: the trees, {x, y, z, yaw, sx, sy, tint 0..1, phase 0..1, kind: Kind}; plants: Plants */
  plant(list, plants) { this.items = list; this.plants.push(plants); const near = this.grid = new Grid(48); for (const o of list) near.add(o, o.x, o.z, o.x, o.z); const T = list.slice(), n = T.length, P = new Float32Array(n * 4), Q = new Float32Array(n * 4), R = new Float32Array(n * 3); T.forEach((o, i) => { P.set([o.x, o.y, o.z, o.yaw], i * 4); Q.set([o.sx, o.sy, o.kind.row, o.tint], i * 4); R.set([o.kind.size ?? 20, o.kind.geo.userData.crown?.r ?? 4, 0], i * 3); }); this.T = T;
    const m = this.far = this.sheet(P, Q, R, n); this.scene.add(m); this.quad = m.geometry; }
  /** Trees and plants of another piece of the map, planted after bake(), in a scene of its own: gives back what widen() takes in. */
  *apart(list, plants, scene) { const grid = new Grid(48); let n = 0; for (const o of list) { grid.add(o, o.x, o.z, o.x, o.z); if (++n % 2000 === 0) yield; } const T = list; scene.add(this.sheet(new Float32Array(T.flatMap(o => [o.x, o.y, o.z, o.yaw])), new Float32Array(T.flatMap(o => [o.sx, o.sy, o.kind.row, o.tint])), new Float32Array(T.flatMap(o => [o.kind.size ?? 20, o.kind.geo.userData.crown?.r ?? 4, 0])), T.length)); return { list, grid, plants }; }
  widen({ list, grid, plants }) { this.plants.push(plants); for (const o of list) this.items.push(o); this.grid.join(grid); this.last = null; }
  /** All far trees in one draw. */
  sheet(P, Q, R, n) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(Q, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 3)); g.instanceCount = n; const m = new THREE.Mesh(g, farMat); m.name = 'green:far'; m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1; return m; }
  /** Photographs every kind of tree. Called once, while the loading screen is up. */
  bake(r) {
    const K = this.kinds.filter(k => k.o.pic); if (!K.length || pic.tC.value) return; const was = r.getRenderTarget(), auto = r.autoClear, tone = r.toneMapping, col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), sh = r.shadowMap.enabled; r.autoClear = false; r.shadowMap.enabled = false; r.setClearColor(0, 0);
    const mk = () => { const t = new THREE.WebGLRenderTarget(COLS * PX, ROWS * PX, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }); r.setRenderTarget(t); r.clear(); return t; }, sheets = [mk(), mk()], S = PX * 2, tmp = new THREE.WebGLRenderTarget(S, S, { minFilter: THREE.LinearFilter }), one = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 200), tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: tmp.texture } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { gl_FragColor = texture2D(t, u); }' })), flat = new THREE.Scene(); tri.frustumCulled = false; flat.add(tri); const oc = new THREE.Camera();
    for (const k of K) { const b = k.geo.boundingBox, R = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), size = k.size = Math.max(R * 2, b.max.y) * 1.03, g = view(k.geo, k.geo.userData.a), m = new THREE.Mesh(g, bakeMat); m.frustumCulled = false; one.add(m);
      for (const mode of [0, 1]) { bakeMat.uniforms.mode.value = mode; for (let v = 0; v <= VIEWS; v++) { const a = v / VIEWS * Math.PI * 2, h = size / 2, tile = k.row * (VIEWS + 1) + v; if (v < VIEWS) { cam.position.set(Math.sin(a) * 60, h * .96, Math.cos(a) * 60); cam.up.set(0, 1, 0); cam.lookAt(0, h * .96, 0); } else { cam.position.set(0, 60, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); } cam.left = cam.bottom = -h; cam.right = cam.top = h; cam.near = -200; cam.far = 200; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        r.setRenderTarget(tmp); r.clear(); r.render(one, cam); const t = sheets[mode], X = (tile % COLS) * PX, Y = Math.floor(tile / COLS) * PX; t.viewport.set(X, Y, PX, PX); t.scissor.set(X, Y, PX, PX); t.scissorTest = true; r.setRenderTarget(t); r.render(flat, oc); } }
      one.remove(m); }
    for (const t of sheets) { t.viewport.set(0, 0, 1, 1); t.scissor.set(0, 0, 1, 1); t.texture.generateMipmaps = true; r.setRenderTarget(t); r.render(new THREE.Scene(), oc); } pic.tC.value = sheets[0].texture; pic.tN.value = sheets[1].texture; tmp.dispose(); tri.geometry.dispose(); tri.material.dispose(); bakeMat.dispose();
    const R = this.far.geometry.attributes.aR; this.T.forEach((o, i) => { R.array[i * 3] = o.kind.size; }); R.needsUpdate = true; r.setRenderTarget(was); r.autoClear = auto; r.toneMapping = tone; r.shadowMap.enabled = sh; r.setClearColor(col, al);
  }
  /** Beyond the edge of the map horizon.js stands every tree as a round lump, which is right from the air and looks like a row of green balls from the saddle. Near the edge, and only from the street, the same trees get our pictures instead. */
  beyond(x, z, moved, high) {
    const H = this.scene.userData.horizon; if (!H?.done || !pic.tC.value) return; const E = this.edge ??= new Map(); if (this.covered !== covered) { this.covered = covered; for (const m of E.values()) this.thin(m); }
    let made = 0; if (moved) for (const o of H.tiles) { const q = o.userData; if (q.kind !== 'tree' || q.far) continue; const on = !high && Math.max(0, Math.hypot(q.x - x, q.z - z) - q.r) < 500; let m = E.get(o); if (on && !m) { if (made++) { this.wait = 59; continue; } m = this.lumps(o); E.set(o, m); } /* one square a frame, or the ride would hitch */ if (m) m.visible = on; }
    if (!high) for (const [o, m] of E) if (m.visible) o.visible = false;
  }
  lumps(o) {
    const a = o.geometry.attributes.iA.array, q = o.userData, by = id => this.by.get(id) || [], plane = by('plane_tree'), K = [plane[0], plane[3], by('lime_tree')[0], by('park_tree')[0], by('lime_tree')[0], by('birch_tree')[0]].filter(Boolean), P = [], Q = [], R = [];
    for (let i = 0; i < a.length; i += 4) { const X = a[i] + q.x, Z = a[i + 2] + q.z, h = hash(Math.round(X * 3), Math.round(Z * 3)); const g = hash(Math.floor(X / 45), Math.floor(Z / 45)), p = .12 + .5 * g * g; if (close(X, Z) || h > p) continue; const k = K[Math.floor(((g * .7 + h / p * .3) % 1) * K.length)], s = clamp(a[i + 3] * 1.5 / (k.geo.userData.crown?.r ?? 5), .55, 1.1); P.push(X, a[i + 1], Z, h * 60); Q.push(s, s * (.9 + g * .25), k.row, h / p); R.push(k.size ?? 20, k.geo.userData.crown?.r ?? 4, 1); }
    const g = new THREE.InstancedBufferGeometry(); for (const n of ['position', 'normal']) g.setAttribute(n, this.quad.attributes[n]); g.setIndex(this.quad.index); [['aP', P, 4], ['aQ', Q, 4], ['aR', R, 3]].forEach(([n, d, c]) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(d), c))); g.instanceCount = P.length / 4; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.x, 10, q.z), q.r + 60);
    const m = new THREE.Mesh(g, farMat); m.name = 'green:beyond'; m.receiveShadow = true; m.renderOrder = 1; if (P.length) this.scene.add(m); return m;
  }
  /** Part of a square can be ridden now, and has trees of its own. The other pictures move up. Not made anew: all squares share the four corners, and dispose() would take those from the rest. */
  thin(m) { const g = m.geometry, A = ['aP', 'aQ', 'aR'].map(n => g.attributes[n]), P = A[0].array; let n = 0; for (let i = 0; i < g.instanceCount; i++) if (!close(P[i * 4], P[i * 4 + 2])) { for (const { array, itemSize: k } of A) array.copyWithin(n * k, i * k, i * k + k); n++; } if (n < g.instanceCount) { g.instanceCount = n; for (const a of A) a.needsUpdate = true; } }
  /** The plants of the squares within r. Those that were near before are the same objects as before. */
  *round(x, z, r) {
    const was = this.near, now = this.near = new Map(), i1 = Math.floor((x + r) / SQ), j1 = Math.floor((z + r) / SQ);
    for (const [q, P] of this.plants.entries()) for (let i = Math.floor((x - r) / SQ); i <= i1; i++) for (let j = Math.floor((z - r) / SQ); j <= j1; j++) { const k = P.key(i, j), id = q + ':' + k, L = was.get(id) ?? P.at(k); now.set(id, L); yield* L; }
  }
  update(x, z, high) {
    G.uEye.value.set(x, z, 0, high ? 1 : 0); G.uFull.value = L.lQ.value.x > 1.5 ? 1 : 0; const sun = this.sun ??= this.scene.children.find(o => o.isDirectionalLight); if (sun) pic.uSun.value.copy(sun.position).sub(sun.target.position).normalize();
    const still = this.last && Math.hypot(this.last[0] - x, this.last[1] - z) < 3 && this.high === high; this.beyond(x, z, !still || (this.wait = (this.wait || 0) + 1) % 60 === 0, high); if (still) return; this.last = [x, z]; this.high = high; for (const k of this.kinds) for (const c of k.all) c.begin();
    if (!high) { const N = []; for (const o of this.grid.near(x, z, SHADE)) { const d = Math.hypot(o.x - x, o.z - z), k = o.kind; if (d < FAR.b + FAR.band + 3) { o.d = d; N.push(o); } else if (d < SHADE) k.far.add(o, 1, 0); } for (const o of this.round(x, z, SEE)) { const d = Math.hypot(o.x - x, o.z - z); if (d < o.kind.o.see + 3 && !this.bare?.(o.x, o.z)) { o.d = d; N.push(o); } } N.sort((a, b) => a.d - b.d); for (const o of N) { const k = o.kind, t = k.o.pic ? 1 : 0; if (!(o.d < FAR.a + 4 && k.near.add(o, t, k.o.see ?? 0))) k.mid.add(o, t, k.o.see ?? 0); } }
    for (const k of this.kinds) for (const c of k.all) c.end();
  }
}
