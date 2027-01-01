// What stands round the pitch: kerb, masts with lamps, bench, bags, bottles. And the cheap version of the whole place for the far end of the street.
import * as THREE from 'three';
import { PITCH, APRON, MAST, BAY, STEP } from './size.js';
import { box, bar, blob, join, dress } from './shapes.js';
import { goalFrame, shiver } from './goals.js';
import { noise, patch } from './glsl.js';
import { floodlit, flood } from './flood.js';
import { OVER } from './paint.js';
import { quads } from './air.js';

const L = PITCH.L / 2, W = PITCH.W / 2, X = L + APRON, Z = W + APRON, SLAB = .2;
const CONCRETE = 0x8b8982, STEEL = 0x7d828d, DARK = 0x23242b, LAMP = 0xfff4e0;
const GLOW = 5.5;                       // how bright the lamp faces are at night
const heads = [-1, 1].flatMap(i => [-1, 1].flatMap(k => [-.42, .42].map(o => ({ i, k, x: i * MAST.x - i * .16 + (k * i) * o * .6, y: MAST.h, z: k * MAST.z - k * .16 - o * .75 }))));

function lamp({ i, k, x, y, z }, glow) { const g = [], a = Math.atan2(-x, -z), o = { ry: a, rx: .62 }; g.push(box(.5, .34, .1, x, y, z, DARK, { ...o, rough: .4, metal: .5 })); const f = new THREE.Vector3(0, 0, .058).applyEuler(new THREE.Euler(.62, 0, 0)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); g.push(box(.44, .28, .012, x + f.x, y + f.y, z + f.z, LAMP, { ...o, rough: .25, glow })); return g; }
function mast(i, k) { const x = i * MAST.x, z = k * MAST.z; return [box(.42, .3, .42, x, .1, z, CONCRETE, { rough: .95 }), bar([x, .2, z], [x, MAST.h - .1, z], .075, STEEL, { r2: .05, seg: 10, rough: .45, metal: .7 }), bar([x - i * .16 - k * i * .3, MAST.h - .14, z - k * .16 + .37], [x - i * .16 + k * i * .3, MAST.h - .14, z - k * .16 - .37], .03, STEEL, { rough: .45, metal: .7 })]; }
/** A holdall lying on the ground. */
const bag = (x, z, a, hex, s = 1) => [blob(.34 * s, .17 * s, .17 * s, x, .16 * s, z, hex, { ry: a, rough: .92, seg: 12 }), box(.05 * s, .012, .37 * s, x, .325 * s, z, 0x15151a, { ry: a, rough: .8 }), box(.3 * s, .03, .02, x, .35 * s, z, 0x15151a, { ry: a, rough: .8 })];
const bottle = (x, z, hex) => [bar([x, 0, z], [x, .19, z], .034, hex, { seg: 8, rough: .25, cap: true }), bar([x, .19, z], [x, .235, z], .016, 0xe8e8ec, { seg: 8, rough: .5, cap: true })];
function bench(x, z, a) { const g = [], c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + u * c + v * s, z - u * s + v * c]; for (const v of [-.13, 0, .13]) { const [p, q] = at(0, v); g.push(box(1.9, .035, .105, p, .45, q, 0x7a5a3c, { ry: a, rough: .75 })); } for (const u of [-.75, .75]) { const [p, q] = at(u, 0); g.push(box(.05, .43, .36, p, .215, q, DARK, { ry: a, rough: .5, metal: .5 })); } return g; }

export function makeScenery() {
  const g = [...goalFrame()], stone = { rough: .93 };
  for (const s of [-1, 1]) { for (let x = -X; x < X - .01; x += X / 9) g.push(box(X / 9 - .012, SLAB, .16, x + X / 18, .012 - SLAB / 2, s * Z, CONCRETE, stone)); for (let z = -Z; z < Z - .01; z += Z / 6) g.push(box(.16, SLAB, Z / 6 - .012, s * X, .012 - SLAB / 2, z + Z / 12, CONCRETE, stone)); }
  for (const i of [-1, 1]) for (const k of [-1, 1]) g.push(...mast(i, k));
  for (const h of heads) g.push(...lamp(h, 1));
  for (const [a, b] of STEP.runs) g.push(box(b - a, STEP.h, STEP.deep, (a + b) / 2, STEP.h / 2, -W - STEP.z, CONCRETE, stone), box(b - a, .05, .06, (a + b) / 2, STEP.h - .02, -W - STEP.z + STEP.deep / 2, 0x33305a, { rough: .5 }));
  g.push(...bench(-4.6, -W - 1.05, 0), ...bench(5.6, -W - 1.05, 0), ...bag(-6.1, -W - 1, .5, 0x2b2748), ...bag(-3.1, -W - .75, -.4, 0x31343d, .9), ...bag(3.9, -W - .95, 1.2, 0x6d6f78), ...bag(7.3, -W - .8, .2, 0x1d1b2b, 1.05), ...bag(-9.6, W + .75, .3, 0x353a46), ...bag(-L - .8, 4.6, 1.4, 0x2b2748, .95));
  for (const [x, z, h] of [[-5.55, -W - .7, 0x9fb4c4], [-5.42, -W - .78, 0x5b4fae], [-3.75, -W - .6, 0x9fb4c4], [4.55, -W - .66, 0xb9c4cc], [6.75, -W - .6, 0x5b4fae], [6.9, -W - .72, 0x9fb4c4], [-9.05, W + .62, 0x9fb4c4]]) g.push(...bottle(x, z, h));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true }), glow = { value: 0 }; m.name = 'football-things';
  patch(m, 'things2', s => {
    Object.assign(s.uniforms, { uGlow: glow, uShiver: shiver, tN: { value: noise() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC; attribute vec2 aD; uniform vec4 uShiver; varying vec3 vK, vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = vec3(aC.zw, aD.y); vP = position; if (aC.y > .5) { float sh = position.x < 0. ? uShiver.x : uShiver.y; transformed.x += sh * position.y * .5; transformed.y += sh * .55 * smoothstep(1.9, 2., position.y) * cos(position.z * .87); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK, vP; uniform float uGlow; uniform sampler2D tN;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vK.x > .7) { float n = texture2D(tN, (vP.xz + vP.y * .7) / 1.7).g * .6 + texture2D(tN, (vP.xz + vP.y) / 6.).b * .4; diffuseColor.rgb *= .62 + .7 * n; } diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3), vK.z * .5);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vK.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vK.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vK.z * uGlow * vec3(1., .96, .87);');
  });
  const near = new THREE.Mesh(join(g), floodlit(m)); near.name = 'things'; near.castShadow = near.receiveShadow = true;

  // far away: plain boards, a few posts, the lamps
  const f = [], V = 0x2a2750, P = 0x4b4f5c; for (const s of [-1, 1]) { f.push(box(L * 2, 1.2, .06, 0, .6, s * W, V, { rough: .6 })); for (const y of [2.85, 4.5]) f.push(box(L * 2, .05, .05, 0, y, s * W, P)); for (const k of [-1, 1]) f.push(box(.06, 1.2, W - 1.8, s * L, .6, k * (W + 1.8) / 2, V, { rough: .6 })); f.push(box(.05, .05, W * 2, s * L, 4.5, 0, P), box(.05, .05, W * 2, s * L, 2.85, 0, P), box(.08, .08, 3.7, s * L, 2, 0, 0xe9e9e6)); for (let x = -L; x <= L; x += BAY * 2) f.push(box(.06, 4.5, .06, x, 2.25, s * W, P)); for (const z of [-5, 0, 5]) f.push(box(.06, z ? 4.5 : 2.5, .06, s * L, z ? 2.25 : 3.25, z, P)); for (const k of [-1, 1]) f.push(box(.13, MAST.h, .13, s * MAST.x, MAST.h / 2, k * MAST.z, STEEL)); }
  for (const h of heads) f.push(...lamp(h, 1)); const far = new THREE.Mesh(join(f), near.material); far.name = 'far'; far.visible = false; far.castShadow = true;

  // a small glow in the air at each pair of lamps, night only
  const q = quads(heads.length); q.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(heads.flatMap(h => [h.x, h.y, h.z])), 3));
  const halo = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...OVER, side: THREE.FrontSide, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { k: flood.uFlood }, vertexShader: 'attribute vec3 a; varying vec2 v; varying float s; void main() { v = position.xy; vec4 p = modelViewMatrix * vec4(a, 1.); float d = -p.z; s = smoothstep(2., 8., d); p.xy += position.xy * max(.62, d * .011); p.z += .3; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float k; varying vec2 v; varying float s; void main() { float r = max(0., 1. - length(v)); gl_FragColor = vec4(vec3(1., .95, .84) * (r * r * r * .5 + pow(r, 9.) * 1.2) * k * .2 * s, 0.); }' })); halo.material.name = 'football-halo'; halo.name = 'halo'; halo.frustumCulled = false; halo.renderOrder = 9; halo.visible = false;
  return { near, far, halo, /** level: how bright the lamps are, 1 on an ordinary night. */
    update(level) { glow.value = level * GLOW; halo.visible = glow.value > .01; } };
}
