// Soft dark under everybody and under the ball, the four faint shadows the masts throw at night, and skid marks. One draw; only uniforms change.
import * as THREE from 'three';
import { MAST, BALL_R } from './size.js';
import { flood } from './flood.js';
import { OVER } from './paint.js';
import { quads } from './air.js';

const WHO = 11, LAMPS = 4, SKIDS = 32;    // ten players, then the ball
const SKID_LIFE = 26;                      // seconds until a skid mark has gone
const LIFT = .012, f = v => v.toFixed(3);
const vectors = n => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));
export function makeMarks() {
  const n = WHO * (1 + LAMPS) + SKIDS, kind = new Float32Array(n * 3); let i = 0;
  for (let w = 0; w < WHO; w++) for (let l = 0; l <= LAMPS; l++) kind.set([0, w, l], i++ * 3);
  for (let k = 0; k < SKIDS; k++) kind.set([1, k, 0], i++ * 3);
  const g = quads(n, [-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]); g.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 3));
  const who = vectors(WHO), skid = vectors(SKIDS), long = new Float32Array(SKIDS).fill(1);
  const m = new THREE.ShaderMaterial({
    ...OVER, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { who: { value: who }, skid: { value: skid }, span: { value: long }, uFlood: flood.uFlood },
    vertexShader: `attribute vec3 kind; uniform vec4 who[${WHO}], skid[${SKIDS}]; uniform float uFlood, span[${SKIDS}]; varying vec2 v; varying vec3 k;
      void main() { v = position.xz; vec2 at, ax; float a, b; int i = int(kind.y + .5);
        if (kind.x < .5) { vec4 w = who[i]; bool ball = i == ${WHO - 1}; at = w.xy; float h = w.z; ax = vec2(1., 0.); int l = int(kind.z + .5);
          if (l == 0) { a = b = ball ? .13 + h * .16 : .34; k = vec3((ball ? .62 / (1. + h * h * 5.) : .42) * w.w, 0., 0.); }
          else { vec2 lamp = vec2(l < 3 ? -${f(MAST.x)} : ${f(MAST.x)}, (l == 1 || l == 3) ? -${f(MAST.z)} : ${f(MAST.z)}), d = at - lamp; float far = length(d); ax = d / far; float tall = ball ? .22 : 1.7, s = far / ${f(MAST.h)}; at += ax * h * s; a = min(tall * s, 3.6) * .5; b = ball ? .11 : .2; at += ax * a; k = vec3(.2 * w.w * min(uFlood, 1.) * (1. - smoothstep(12., 34., far)), 1., 0.); } }
        else { vec4 q = skid[i]; at = q.xy; ax = vec2(cos(q.z), sin(q.z)); a = .75 * span[i]; b = .2 * mix(.7, 1., span[i]); k = vec3(q.w * .72, 2., kind.y); }
        vec2 p = at + ax * position.x * a + vec2(-ax.y, ax.x) * position.z * b; gl_Position = k.x < .004 ? vec4(0., 0., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(p.x, ${LIFT}, p.y, 1.); }`,
    fragmentShader: `varying vec2 v; varying vec3 k; float h(float x) { return fract(sin(x * 91.7 + k.z * 7.) * 4375.5); }
      void main() { float a; if (k.y < .5) { float d = max(0., 1. - length(v)); a = d * d * (3. - 2. * d); } else if (k.y < 1.5) a = (1. - smoothstep(.3, 1., abs(v.y) * (1.25 - .3 * v.x))) * (1. - smoothstep(.1, 1., v.x)) * smoothstep(-1., -.92, v.x); else { float s = v.y * 7.; a = (1. - smoothstep(.5, 1., length(v))) * (.35 + .65 * h(floor(s))) * (1. - smoothstep(-.4, 1., v.x)); }
        gl_FragColor = vec4(.012, .013, .012, a * k.x); }`,
  }); m.name = 'football-marks';
  const mesh = new THREE.Mesh(g, m); mesh.name = 'marks'; mesh.frustumCulled = false; mesh.renderOrder = 1; let next = 0;
  return {
    mesh,
    /** size: 1 is a mark of 1.5 m. */
    skid(x, z, angle, strength, size = 1) { long[next] = size; skid[next].set(x, z, angle, strength); next = (next + 1) % SKIDS; },
    update(dt, ball, players) {
      for (const q of skid) q.w = Math.max(0, q.w - dt / SKID_LIFE);
      for (let i = 0; i < WHO - 1; i++) { const p = players?.[i]; if (p) who[i].set(p.x, p.z, 0, 1); else who[i].w = 0; }
      if (ball) who[WHO - 1].set(ball.x, ball.z, Math.max(0, ball.y - BALL_R), 1); else who[WHO - 1].w = 0;
    },
  };
}
