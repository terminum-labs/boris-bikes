// Shock rings: quick circles that run outwards over the turf, or over a board. One draw.
import * as THREE from 'three';
import { PITCH } from './size.js';
import { OVER, white } from './paint.js';
import { quads } from './air.js';

const MAX = 12, LIFT = .02;               // rings at once; m off the surface
export const FLAT = 0, ALONG_X = 1, ALONG_Z = 2; // which way the ring looks: up, along the pitch, across it
export function makeRings() {
  const g = quads(MAX); g.setAttribute('n', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MAX }, (_, i) => i), 1));
  const at = Array.from({ length: MAX }, () => new THREE.Vector4()), look = Array.from({ length: MAX }, () => new THREE.Vector4()), sun = { value: 1 }; // x, y, z, which way; radius, width, solid, how violet
  const m = new THREE.ShaderMaterial({ ...OVER, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { at: { value: at }, look: { value: look }, sun },
    vertexShader: `attribute float n; uniform vec4 at[${MAX}], look[${MAX}]; varying vec2 v, at2; varying vec4 l;
      void main() { int i = int(n + .5); vec4 a = at[i]; l = look[i]; v = position.xy; vec2 q = v * l.x; vec3 p = a.w < .5 ? vec3(q.x, 0., q.y) : a.w < 1.5 ? vec3(0., q.x, q.y) : vec3(q.x, q.y, 0.); at2 = a.w < .5 ? abs(a.xz + q) : vec2(0.); gl_Position = l.z < .004 ? vec4(0., 0., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(a.xyz + p, 1.); }`,
    fragmentShader: `uniform float sun; varying vec2 v, at2; varying vec4 l;
      void main() { if (at2.x > ${(PITCH.L / 2).toFixed(1)} || at2.y > ${(PITCH.W / 2).toFixed(1)}) discard; float d = (1. - length(v)) * l.x, px = fwidth(d) + .004; if (d < 0.) discard; float a = smoothstep(0., px * 1.5, d) * (exp(-d * d / (l.y * l.y)) + .16 * min(1., 1.6 / l.x) * exp(-d / (l.x * .3))); gl_FragColor = vec4(mix(vec3(1.), vec3(.5, .37, 1.), l.w * smoothstep(0., l.y * 1.6, d)) * sun, a * l.z); }` }); m.name = 'football-rings';
  const mesh = new THREE.Mesh(g, m); mesh.name = 'rings'; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false;
  const run = Array.from({ length: MAX }, () => ({ t: 9, life: 1, r0: 0, r1: 1, solid: 0 })); let next = 0;
  return {
    mesh,
    /** From r0 to r1 metres in `life` s, starting `late` s from now. */
    shock(x, y, z, way, r0, r1, life, solid, violet = .7, late = 0) {
      const q = run[next]; q.t = -late; q.life = life; q.r0 = r0; q.r1 = r1; q.solid = solid; at[next].set(x, way === FLAT ? Math.max(y, LIFT) : y, z, way); look[next].set(r0, Math.min(.3, .035 + r1 * .028), 0, violet); next = (next + 1) % MAX;
    },
    clear() { for (const q of run) q.t = 9; },
    update(dt, night) {
      sun.value = white(night); let any = false;
      for (let i = 0; i < MAX; i++) { const q = run[i]; q.t += dt; const k = q.t / q.life; if (k < 0 || k >= 1) { look[i].z = 0; if (k < 0) any = true; continue; } const out = 1 - (1 - k) ** 3; look[i].x = q.r0 + (q.r1 - q.r0) * out; look[i].z = q.solid * (1 - k) ** 1.3; any = true; }
      mesh.visible = any;
    },
  };
}
