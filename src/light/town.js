// A coarse map of the whole town for light: how much sky each spot sees, where the sun reaches, what bounces, and where the lamps are.
// Made on the graphics card from the building footprints while the game loads; the sunny part again (a slice each frame) when the hour changes.
import * as THREE from 'three';
import { shed, phone, plainColour } from '../lean.js';
import { hash } from '../data.js';
import { whole } from '../step.js';
import { L, WALL_H } from './chunks.js';
export const RES = 2.5, SUN_H = 80;
const COL = { 0: [174, 148, 106], 1: [146, 74, 56], 2: [226, 220, 206], 3: [200, 192, 176], 4: [112, 132, 144], 5: [160, 156, 146], 6: [200, 190, 164], 7: [184, 190, 194], 8: [127, 139, 140] }, VS = 'varying vec2 u; void main() { u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

export class Town {
  /** pack: buildings.json. lamps, trees: [{x, z, tall}], streets: a list of Streets; of the neighbours too, or the light would jump where one map takes over from the next. bounds: [x0, z0, x1, z1] */
  constructor(r, pack, bounds, lamps, trees, streets, later) {
    this.r = r; this.scrap = []; const [x0, z0, x1, z1] = bounds, W = this.W = Math.ceil((x1 - x0) / RES), H = this.H = Math.ceil((z1 - z0) / RES); this.x0 = x0; this.z0 = z0;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.tri = new THREE.BufferGeometry(); this.tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.mesh = new THREE.Mesh(this.tri); this.mesh.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.mesh);
    this.rt = new THREE.WebGLArrayRenderTarget(W, H, 5, { depthBuffer: false, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.job = null; this.todo = this.make(pack, lamps, trees, streets); if (!later) { whole(this.steps()); this.use(); }
  }
  /** Draws the map bit by bit, leaving the renderer as it was at every stop. later in the constructor: the caller does this. */
  *steps() { try { for (;;) { let r; this.keep(() => { r = this.todo.next(); }); if (r.done) break; yield r.value; } } finally { this.tidy(); } this.todo = null; }
  dispose() { for (const t of [this.rt, this.a, this.b, this.walls, this.tri]) t?.dispose(); }
  /** Something that only the drawing of the map needs. tidy() takes it off the graphics card, also when a drawing fails. The materials stay: they hold nothing there but shaders, and the next piece would have to compile those again, in the middle of a ride. */
  brief(o) { this.scrap.push(o); return o; }
  tidy() { for (const o of this.scrap.splice(0)) o.dispose(); }
  /** The town is lit by this map from now on. */
  use() { L.lTown.value = this.rt.texture; L.lMap.value.set(this.x0, this.z0, 1 / (this.W * RES), 1 / (this.H * RES)); }
  keep(f) { const r = this.r, t = r.getRenderTarget(), a = r.autoClear, c = r.getClearColor(new THREE.Color()), k = r.getClearAlpha(), s = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; try { f(); } finally { r.setRenderTarget(t); r.autoClear = a; r.setClearColor(c, k); r.shadowMap.autoUpdate = s; } }
  pass(mat, to, layer = 0, y0 = 0, y1 = this.H) { this.mesh.material = mat; to.scissorTest = true; to.scissor.set(0, y0, this.W, y1 - y0); this.r.setRenderTarget(to, layer); this.r.render(this.sc, this.cam); }
  mat(uniforms, body, head = '') { return new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: VS, fragmentShader: `varying vec2 u; uniform vec2 sz; ${head}\n${body}` }); }
  *make(P, lamps, trees, streets) {
    const { W, H, x0, z0 } = this, ring = P.lines('ring'), rings = P.get('rings'), h = P.get('h'), mh = P.get('mh'), rh = P.get('rh'), mat = P.get('mat'), col = P.get('col'), use = P.get('use'), order = [...h.keys()].filter(i => mh[i] < 6 && h[i] > 2).sort((a, b) => h[a] - h[b]);
    // heights and wall colours, drawn flat from above, tallest last. No pause inside a drawing: the browser would smooth its edges a little differently
    const draw = f => { const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { alpha: false }); g.fillStyle = f(-1); g.fillRect(0, 0, W, H); for (const i of order) { g.fillStyle = f(i); g.beginPath(); for (let q = rings[i]; q < rings[i + 1]; q++) { const p = ring.of(q); for (let k = 0; k < p.length; k += 2) k ? g.lineTo((p[k] - x0) / RES, (p[k + 1] - z0) / RES) : g.moveTo((p[0] - x0) / RES, (p[1] - z0) / RES); g.closePath(); } g.fill('evenodd'); } const t = this.brief(new THREE.CanvasTexture(c)); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t; };
    const tH = draw(i => { const v = i < 0 ? 0 : Math.round(Math.sqrt(Math.min(1, (h[i] - rh[i] * .4) / WALL_H)) * 255); return `rgb(${v},${v},${v})`; }); yield; const tC = draw(i => { if (i < 0) return 'rgb(92,91,90)'; const c = col[i], q = c >= 0 ? [c >> 16, c >> 8 & 255, c & 255] : COL[mat[i]] || COL[3]; return `rgb(${q.join()})`; });
    // Read walls from layer 4 while drawing sky and sunlight into separate targets.
    const sz = { value: new THREE.Vector2(W, H) };
    const A = this.a = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
    const B = this.b = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, format: THREE.RGFormat }); // sunlight and shade height
    const copy = this.copy = this.mat({ sz, a: { value: null } }, 'uniform sampler2D a; void main() { gl_FragColor = texture2D(a, u); }'); this.put = (t, layer, y0, y1) => { copy.uniforms.a.value = t.texture; this.pass(copy, this.rt, layer, y0, y1); };
    this.pass(this.mat({ sz, a: { value: tH }, b: { value: tC } }, 'uniform sampler2D a, b; void main() { gl_FragColor = vec4(texture2D(b, u).rgb, texture2D(a, u).r); }'), this.rt, 4); const tW = { value: this.rt.texture };
    const HH = `uniform highp sampler2DArray tW; float hh(vec2 q) { float a = texture(tW, vec3(q, 4.)).a; return a * a * ${WALL_H.toFixed(1)}; }
      vec2 way(vec2 q) { if (hh(q) < 2.5) return q; float b = 9.; vec2 o = q; for (int j = -4; j <= 4; j++) for (int i = -4; i <= 4; i++) { vec2 e = vec2(i, j); float l = length(e); if (l < b && hh(q + e / sz) < 2.5) { b = l; o = q + e / sz; } } return o; }`; // a spot inside a building borrows the nearest open ground
    const sky = this.mat({ sz, tW, eye: { value: 1.5 } }, `uniform float eye; void main() { vec2 q = way(u); float own = hh(q), y = max(eye, own + .5); float up = 0., side = 0.; vec2 dir = vec2(0.); for (int k = 0; k < 16; k++) { float an = (float(k) + .5) / 16. * 6.2831853; vec2 d = vec2(cos(an), sin(an)); float t = 0., l = 2.2; for (int i = 0; i < 13; i++) { t = max(t, (hh(q + d * l / ${RES.toFixed(1)} / sz) - y) / l); l *= 1.37; }
        float el = atan(t), s = sin(el), b = 1. - (el + s * cos(el)) / 1.5707963; up += 1. - s * s; side += b; dir += d * b; } gl_FragColor = vec4(up / 16., side / 16., dir / 16. * .5 + .5); }`, HH);
    yield true; this.pass(sky, A); this.canopy(A, trees); this.put(A, 0); yield true; sky.uniforms.eye.value = 14; this.pass(sky, A); this.put(A, 1); yield true;
    // where the sun gets to: for each spot, the height below which the walls are in shade
    this.mSun = this.mat({ sz, tW, sun: { value: new THREE.Vector4() } }, `uniform vec4 sun; void main() { vec2 q = way(u); float s = 0., l = 1.5; for (int i = 0; i < 48; i++) { s = max(s, hh(q + sun.xz * l / ${RES.toFixed(1)} / sz) - l * sun.w); l += 2.2 + l * .012; } gl_FragColor = vec4(1. - smoothstep(.3, 2.5, s), s / ${SUN_H}., 0., 1.); }`, HH);
    // light thrown back by sunny walls and paving
    this.mBounce = this.mat({ sz, tW, tS: { value: B.texture }, sun: this.mSun.uniforms.sun }, `uniform vec4 sun; uniform sampler2D tS; void main() { vec2 q = way(u); vec3 c = vec3(0.); vec4 me = texture2D(tS, q); float g = me.r, gw = 1.; for (int k = 0; k < 12; k++) { float an = (float(k) + .5) / 12. * 6.2831853, l = 2.6, face; vec2 d = vec2(cos(an), sin(an)), p = q; face = max(dot(-d, sun.xz), 0.); for (int i = 0; i < 9; i++) { vec2 o = p; p = q + d * l / ${RES.toFixed(1)} / sz; float h = hh(p); if (h > 3.) { float s = texture2D(tS, o).g * ${SUN_H}., lit = clamp((min(h, 26.) - s) / max(l * 1.1, 6.), 0., 1.); vec3 a = texture(tW, vec3(p, 4.)).rgb; c += a * a * face * lit * .62; break; } g += texture2D(tS, p).r / (1. + l * .1); gw += 1. / (1. + l * .1); l *= 1.45; } }
      c = c / 12. * 1.9 + vec3(.20, .19, .175) * g / gw * max(sun.y, 0.) * .85; gl_FragColor = vec4(sqrt(clamp(c, 0., 1.)), me.g); }`, HH);
    this.lampLight(lamps, order, ring, rings, use, streets); this.tidy(); for (const t of [tH, tC]) t.image.width = t.image.height = 0; yield; // the drawings are on the card now; an emptied canvas gives its memory back at once
    if (phone) return; // its shadow map is never fine enough for the far shadows to be read
    // plain walls of every building, for the far shadows
    let m = 0; for (const i of order) for (let q = rings[i]; q < rings[i + 1]; q++) m += ring.of(q).length / 2; const p = new Float32Array(m * 6), ix = new Uint32Array(m * 6); let v = 0, t = 0; for (const i of order) for (let q = rings[i]; q < rings[i + 1]; q++) { const a = ring.of(q), N = a.length / 2, y = h[i] - rh[i] * .4, b = v; for (let k = 0; k < N; k++) { p.set([a[k * 2], mh[i], a[k * 2 + 1], a[k * 2], y, a[k * 2 + 1]], v * 3); const e = b + (k + 1) % N * 2; ix.set([v, e, v + 1, v + 1, e, e + 1], t); v += 2; t += 6; } }
    const g = this.walls = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  }
  spots(list, f, mat) { // soft round marks on the map, all in one draw
    const g = this.brief(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(list.length * 3), c = new Float32Array(list.length * 3); list.forEach((o, i) => { const q = o.bare ? [0, [0, 0, 0]] : f(o, i); a.set([(o.x - this.x0) / RES / this.W * 2 - 1, (o.z - this.z0) / RES / this.H * 2 - 1, q[0] / RES], i * 3); c.set(q[1], i * 3); }); g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 3)); g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = list.length; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return s;
  }
  canopy(to, trees) { const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { s: { value: new THREE.Vector2(this.W, this.H) } }, vertexShader: 'attribute vec3 a; uniform vec2 s; varying vec2 v; void main() { v = position.xy; gl_Position = vec4(a.xy + position.xy * a.z / s * 2., 0., 1.); }', fragmentShader: 'varying vec2 v; void main() { float k = smoothstep(1., .3, length(v)); gl_FragColor = vec4(1. - k * .42, 1. - k * .34, 1., 1.); }' }); to.scissorTest = false; this.r.setRenderTarget(to); this.r.render(this.spots(trees, o => [(o.tall || 13) * .42, [0, 0, 0]], m), this.cam); }
  lampLight(lamps, order, ring, rings, use, streets) {
    const sum = this.brief(new THREE.WebGLRenderTarget(this.W, this.H, { depthBuffer: false, type: THREE.HalfFloatType })), r = this.r; r.setRenderTarget(sum); r.setClearColor(0, 0); r.clear(); const add = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
    // street lamps: a few old and orange, many warm white, many newer and nearly neutral, as in London now
    const pool = new THREE.ShaderMaterial({ ...add, uniforms: { s: { value: new THREE.Vector2(this.W, this.H) } }, vertexShader: 'attribute vec3 a, c; uniform vec2 s; varying vec2 v; varying vec3 k; void main() { v = position.xy; k = c; gl_Position = vec4(a.xy + position.xy * a.z / s * 2., 0., 1.); }', fragmentShader: `varying vec2 v; varying vec3 k; void main() { float d = length(v); if (d > 1.) discard; float x = d * 24. / 4.9; gl_FragColor = vec4(k * pow(1. + x * x, -1.35) * (1. - d * d), 1.); }` });
    r.render(this.spots(lamps, (o, i) => { const t = hash(i, 71), b = 3.8 + hash(i, 72) * 1.5, c = t < .18 ? [1, .5, .2] : t < .55 ? [1, .73, .46] : [1, .87, .7]; return [24, c.map(q => q * b)]; }, pool), this.cam);
    // the map misses many of the tall lamps over the carriageways, so every road gets some light of its own
    { const road = []; for (const S of streets) for (let e = 0; e < S.n; e++) if (S.rank[e] <= 7) for (let q = 8 + hash(e, 75) * 12, k = 0; q < S.len[e]; q += 27, k++) { const o = S.at(e, q), d = (k & 1 ? 1 : -1) * S.w[e] / 2; road.push({ x: o.x - o.dz * d, z: o.z + o.dx * d, big: S.rank[e] < 4, lane: S.rank[e] > 6 }); } r.render(this.spots(road, (o, i) => { const b = o.big ? 2.7 : o.lane ? 1.3 : 2; return [o.big ? 32 : 24, o.big ? [b, b * .84, b * .68] : [b, b * .75, b * .5]]; }, pool), this.cam); }
    // shop windows spill onto the pavement in front of them
    const p = [], q = []; for (const i of order) { if (!use[i]) continue; const a = ring.of(rings[i]), n = a.length / 2, t = hash(i, 73), b = (use[i] > 1 ? 1.7 : 1.9) * (.55 + hash(i, 74) * .8), c = use[i] > 1 ? [1, .62, .3] : t < .5 ? [1, .8, .55] : [.95, .93, .86]; for (let k = 0; k < n; k++) { const e = (k + 1) % n, x1 = a[k * 2], z1 = a[k * 2 + 1], x2 = a[e * 2], z2 = a[e * 2 + 1], l = Math.hypot(x2 - x1, z2 - z1); if (l < 2.5) continue; const nx = (z2 - z1) / l * 8, nz = -(x2 - x1) / l * 8, bx = nx * .3, bz = nz * .3; const A = [x1 - bx, z1 - bz, -.3], B = [x2 - bx, z2 - bz, -.3], C = [x1 + nx, z1 + nz, 1], D = [x2 + nx, z2 + nz, 1]; for (const v of [A, B, C, C, B, D]) { p.push(...v); q.push(c[0] * b, c[1] * b, c[2] * b); } } }
    const g = this.brief(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('c', new THREE.Float32BufferAttribute(q, 3)); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, uniforms: { m: { value: new THREE.Vector4(this.x0, this.z0, 1 / (this.W * RES), 1 / (this.H * RES)) } }, vertexShader: 'attribute vec3 c; uniform vec4 m; varying float d; varying vec3 k; void main() { d = position.z; k = c; gl_Position = vec4((position.xy - m.xy) * m.zw * 2. - 1., 0., 1.); }', fragmentShader: 'varying float d; varying vec3 k; void main() { float x = max(d, 0.); gl_FragColor = vec4(k * (1. - x) * (1. - x) / (1. + x * 3.), 1.); }' })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); r.render(s, this.cam);
    this.pass(this.mat({ sz: { value: new THREE.Vector2(this.W, this.H) }, a: { value: sum.texture } }, 'uniform sampler2D a; void main() { gl_FragColor = vec4(sqrt(clamp(texture2D(a, u).rgb / 5., 0., 1.)), 1.); }'), this.rt, 3);
  }
  /** The sun moved: work out shade and bounce again. now = all at once (loading), otherwise a slice per tick(). */
  sun(dir, now) { const l = Math.hypot(dir.x, dir.z); this.mSun.uniforms.sun.value.set(dir.x / l, dir.y, dir.z / l, dir.y / l); this.job = 0; if (now) while (this.job !== null) this.tick(); }
  tick() {
    if (this.job === null) return;
    const N = 12, j = this.job++, k = j % N, y0 = Math.floor(this.H * k / N), y1 = Math.floor(this.H * (k + 1) / N);
    this.keep(() => {
      if (j < N) this.pass(this.mSun, this.b, 0, y0, y1);
      else if (j < N * 2) this.pass(this.mBounce, this.a, 0, y0, y1);
      else {
        this.put(this.a, 2);
        this.job = null;
        // Three allocates the targets again on the next draw. Film shots change the sun often.
        if (!/[?&]film/.test(location.search)) { this.a.dispose(); this.b.dispose(); }
      }
    });
  }
}

/** Shadows of buildings far from the rider: one wide map, drawn again only after a good stretch of road. */
export class FarShade {
  constructor(r, town, size = 3072, half = 620) {
    this.r = r; this.town = town; this.half = half; this.size = size; this.rt = plainColour(new THREE.WebGLRenderTarget(size, size)); const d = this.rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    this.cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 2400); this.sc = new THREE.Scene(); this.m = new THREE.Mesh(shed(town.walls), new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' })); this.m.frustumCulled = false; this.sc.add(this.m); this.at = null;
  }
  update(x, z, dir) {
    if (this.at && Math.hypot(this.at[0] - x, this.at[1] - z) < 130 && this.at[2].equals(dir)) return; this.at = [x, z, dir]; const c = this.cam; c.position.set(x, 0, z).addScaledVector(dir, 1200); c.lookAt(x, 0, z); c.updateMatrixWorld(); this.town.keep(() => { this.r.setRenderTarget(this.rt); this.r.clear(); this.r.render(this.sc, c); });
    L.lFar.value = this.rt.depthTexture; L.lFarM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); L.lSh.value.w = 1.3 / this.size;
  }
}
