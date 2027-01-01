// Tinsel streamers for the handlebar ends, Pub Club blue and cream: the prize for the first pint. One mesh, one draw for both sides.
// Each side hangs on two small weights that swing in the street's own air (six numbers a side); the strands are bent along them in the vertex shader.
import * as THREE from 'three';
import { U, clamp, damp, hash } from '../../data.js';

const EACH = 64, SEG = 11, LONG = .29, END = [.334, 1.0925, -.058], CAP = 1 / 90, BLUE = 0x289ad7, CREAM = 0xf8e7c9, G = 9.81;
const quiet = matchMedia('(prefers-reduced-motion: reduce)'), V = (...a) => new THREE.Vector3(...a);

const HEAD = /* glsl */`
attribute vec4 aS, aD; uniform vec3 uF[4]; uniform vec3 uAir; uniform float uWet, uPx, uFat; varying vec3 vT;
vec3 strand(float u) { // where a strand is at u (0 the grip, 1 its tip), in the frame of the handlebars
  int k = aS.x > 0. ? 2 : 0; float h = aS.w, i = 1. - u, a = (1. - i * i * i * i) * .25, c = u * u * u / 3., b = u - a - c, blow = uAir.x;
  vec3 own = vec3(fract(h * 17.3) - .5, fract(h * 41.9) - .5, fract(h * 73.1) - .5) * mix(1.15, .55, min(blow, 1.)) * (1. - .5 * uWet);
  vec3 p = aD.xyz * a * mix(1., .75, uWet) + normalize(uF[k] + own * .8) * b + normalize(uF[k + 1] + own * 1.3) * c;
  float w = pow(u, 1.4) * (.018 + .085 * blow) * uAir.z * (1. - .55 * uWet), f = uAir.y * (.8 + .5 * fract(h * 9.7)) + h * 40.;
  p += w * vec3(sin(u * 7. - f), sin(u * 9. - f * 1.31 + 2.) * .8, sin(u * 6. - f * .77 + 4.) * .5); p.xz += .012 * u * vec2(sin(u * 23. + h * 50.), cos(u * 19. + h * 80.)); // the set it keeps from the packet
  p = vec3(aS.x * ${END[0]}, ${END[1]}, ${END[2]}) + p * aD.w;
  // round the hand, the brake lever and the rider's knees, never through them
  float s = p.x * aS.x, under = mix(1.028, 1.082, smoothstep(-.085, -.05, p.z)); if (s < .3) s = .3 - (.3 - s) * .2; p.x = s * aS.x; if (p.y > under) p.y = under + (p.y - under) * .25; return p; }`;
const BODY = /* glsl */`
vec3 sP = strand(aS.y), sT = normalize(strand(aS.y + .03) - sP), sB = normalize(cross(sT, abs(sT.x) < .9 ? vec3(1., 0., 0.) : vec3(0., 0., 1.))), sC = cross(sT, sB);
float sA = aS.w * 40. + aS.y * (6. + 12. * fract(aS.w * 31.)) + sin(aS.y * 14. + aS.w * 9.) * .6; vec3 sW = sB * cos(sA) + sC * sin(sA);
float far = -(modelViewMatrix * vec4(sP, 1.)).z * uPx, half_ = max(.0019 + .0011 * fract(aS.w * 53.), far * .62) * uFat * step(fract(aS.w * 97.), 1.25 - far * 110.); // never thinner than a dot; fewer of them far away
sP += sW * aS.z * half_; vT = vec3(aS.z, aS.y * aD.w, aS.w);`;
// foil is a string of tiny flat faces: each leans its own way, so one after another flashes as it turns
const FACE = /* glsl */`{ float cell = max(.0055, length(vec2(dFdx(vT.y), dFdy(vT.y))) * 1.6), n = floor(vT.y / cell) + floor(vT.z * 977.); vec3 r = fract(sin(vec3(n, n + 7.7, n + 19.3) * vec3(12.99, 78.23, 37.72)) * 43758.5453) - .5; normal = normalize(normal + r * 1.25); vG = r; }`;
// after dark the street lamps are no real lights, so their flash in the foil is worked out here: one lamp ahead, one behind, as bright as the lamp map says it is on this spot
const GLINT = /* glsl */`if (uNight > .05) { vec3 lp = texture(lTown, lUv(lW.xz, 3.)).rgb, V = normalize(vViewPosition) * mat3(viewMatrix), h1 = normalize(V + vec3(.45, .85, .28)), h2 = normalize(V + vec3(-.5, .8, -.33)); float g = pow(max(abs(dot(lN, h1)), 0.), 70.) + pow(max(abs(dot(lN, h2)), 0.), 70.); outgoingLight += (diffuseColor.rgb * .8 + .2) * lp * lp * g * uNight * 9.; }`;

export class Streamers {
  /** b: the bike. ui: for what is saved, 'on' or 'off' once they have been won. */
  constructor(b, ui, sound) {
    this.b = b; this.ui = ui; this.sound = sound; this.air = 0; this.o = V(); this.u = { uF: { value: [0, 1, 2, 3].map(() => V(0, -1, 0)) }, uAir: { value: V(0, 0, 1) }, uWet: U.uWet, uNight: U.uNight, uPx: { value: .001 }, uFat: { value: 1 } }; this.sides = [-1, 1].map(s => ({ s, at: V(), was: V(), now: V(), p: [V(), V()], v: [V(), V()], fresh: true }));
    const m = this.mesh = new THREE.Mesh(shape(), this.look()); m.customDepthMaterial = this.shade(); m.castShadow = m.receiveShadow = true; m.name = 'streamers'; m.visible = false; b.head.add(m); this.wear();
  }
  get won() { return !!this.ui.saved.streamers; }
  /** Puts them on or takes them off; without a word, as saved. */
  wear(on) { const S = this.ui.saved; if (on !== undefined && this.won) S.streamers = on ? 'on' : 'off'; this.mesh.visible = S.streamers === 'on'; for (const a of this.sides) a.fresh = true; }
  /** The first pint is finished. */
  win() { if (this.won) return; this.ui.saved.streamers = 'on'; this.ui.save(); this.wear(); setTimeout(() => { this.sound.found(); this.ui.toast('New for your bike: tinsel streamers', 'On your handlebars now. Take them off under Menu, Bike.', ''); }, 900); }
  look() {
    const after = (at, code) => [`#include <${at}>`, `#include <${at}>\n${code}`], m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .82, roughness: .27, side: THREE.DoubleSide }); m.name = 'tinsel';
    return this.bend(m, 'tinsel', this.u, [['#include <beginnormal_vertex>', BODY + '\nvec3 objectNormal = cross(sW, sT);'], ['#include <begin_vertex>', 'vec3 transformed = sP;']], [after('common', 'varying vec3 vT; uniform float uWet, uNight; vec3 vG = vec3(0.);'), after('color_fragment', 'diffuseColor.rgb *= 1. - .25 * uWet;'), after('roughnessmap_fragment', 'roughnessFactor -= .1 * uWet;'), ['#include <metalnessmap_fragment>', 'float metalnessFactor = mix(.84 - .34 * uNight, .42, smoothstep(.3, .6, vColor.r));'], after('normal_fragment_maps', FACE), ['#include <opaque_fragment>', GLINT + '\n#include <opaque_fragment>']]);
  }
  /** The same strands for the sun, fatter: a foil strip is narrower than the shadow map can tell. */
  shade() { return this.bend(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), 'tinselShade', { ...this.u, uFat: { value: 2.4 }, uPx: { value: 0 } }, [['#include <begin_vertex>', BODY + '\nvec3 transformed = sP;']]); }
  bend(m, name, u, vert, frag = []) { m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = [['#include <common>', '#include <common>\n' + HEAD], ...vert].reduce((t, q) => t.replace(...q), s.vertexShader); s.fragmentShader = frag.reduce((t, q) => t.replace(...q), s.fragmentShader); }; m.customProgramCacheKey = () => name; return m; }
  update(dt, cam, tall) {
    if (!this.mesh.visible) return; const { o, u, mesh } = this, t = U.uTime.value; mesh.updateWorldMatrix(true, false); u.uPx.value = 2 / (cam.projectionMatrix.elements[5] * tall); if (dt <= 0) return;
    // the wind in the street: light, and in gusts
    const calm = quiet.matches, gust = .5 + .5 * Math.sin(t * .7) * Math.sin(t * .31 + 2), wind = V(.9 * gust, 0, -.6 * gust), n = Math.min(5, Math.ceil(dt / CAP)), h = dt / n, R = LONG * .5, back = mesh.matrixWorld.clone().transpose(); /* turns the street's directions into the handlebars' */ let air = 0;
    for (const a of this.sides) {
      const { at, was, now, p: P, v: S } = a; now.set(a.s * END[0], END[1], END[2]).applyMatrix4(mesh.matrixWorld); if (a.fresh || now.distanceToSquared(was) > 4) { a.fresh = false; was.copy(now); P.forEach((p, j) => { p.copy(now).y -= R * (j + 1); S[j].set(0, 0, 0); }); }
      for (let k = 1; k <= n; k++) { let up = at.lerpVectors(was, now, k / n); P.forEach((p, j) => { const v = S[j]; o.subVectors(wind, v); v.addScaledVector(o, 1 - Math.exp(-h * (3.2 + .95 * o.length()))).y -= G * h; o.copy(p); p.addScaledVector(v, h).sub(up).setLength(R).add(up); v.subVectors(p, o).divideScalar(h); up = p; }); }
      air = o.subVectors(now, was).divideScalar(dt).sub(wind).length(); was.copy(now); P.forEach((p, j) => { const F = u.uF.value[(a.s > 0 ? 2 : 0) + j].subVectors(p, j ? P[0] : at).divideScalar(R).transformDirection(back); F.y = Math.min(.15, F.y); F.z = Math.max(-.6, F.z); });
    }
    this.air = damp(this.air, clamp(air / 11, 0, 1.2), 5, dt); u.uAir.value.set(this.air, u.uAir.value.y + dt * (2.2 + this.air * 30) * (calm ? .3 : 1), calm ? .35 : 1);
  }
}
/** All the strands of both sides. aS: side, place along it, edge, its own number. aD: the way it leaves the grip, and its length. */
function shape() {
  const g = new THREE.BufferGeometry(), A = { position: [3, []], aS: [4, []], aD: [4, []], color: [3, []] }, I = [], col = new THREE.Color(); for (let n = 0; n < EACH * 2; n++) {
    const s = n < EACH ? -1 : 1, a = hash(n, 1) * 6.283, r = Math.sqrt(hash(n, 2)) * 1.05, y = Math.sin(a) * Math.sin(r), l = LONG * (.72 + .42 * hash(n, 3)), q = hash(n, 4); col.set(n % 5 < 3 ? BLUE : CREAM).multiplyScalar(.86 + .2 * q);
    for (let i = 0; i <= SEG; i++) { const v = A.position[1].length / 3; if (i < SEG) I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); for (const e of [-1, 1]) { A.position[1].push(s * END[0], END[1], END[2]); A.aS[1].push(s, i / SEG, e, q); A.aD[1].push(Math.cos(a) * Math.sin(r) + s * .12, y > 0 ? y * .25 : y, Math.cos(r), l); A.color[1].push(...col); } }
  }
  for (const k in A) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k][1], A[k][0])); g.setIndex(I); g.boundingSphere = new THREE.Sphere(V(0, 1.05, 0), .75); g.boundingBox = new THREE.Box3(V(-.75, .6, -.45), V(.75, 1.3, .4)); return g;
}
