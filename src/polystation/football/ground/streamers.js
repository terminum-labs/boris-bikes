// Paper streamers out of the cannons: long curling ribbons that unroll, hang and come down. One draw, the whole flight in the shader.
import * as THREE from 'three';
import { OVER, WHITE, VIOLET, STEEL } from './paint.js';

const MAX = 48, PARTS = 18;               // streamers at once; pieces along each
const LIFE = 4.6;                         // s
const TINTS = [WHITE, VIOLET, STEEL];
export function makeStreamers(air) {
  const p = [], ix = []; for (let i = 0; i <= PARTS; i++) { p.push(i / PARTS, -1, 0, i / PARTS, 1, 0); if (i < PARTS) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = MAX;
  const m = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...air.u, tint: { value: TINTS.map(c => new THREE.Vector3(...c)) } },
    vertexShader: `attribute vec4 from, go; uniform float uT, uParty; uniform vec3 tint[3], uBall; varying vec3 c; varying float a; varying vec2 near; float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      vec3 fly(float t) { float away = (1. - exp(-1.7 * t)) / 1.7; vec3 q = from.xyz + go.xyz * away; q.y -= .95 * (t - away); return q; }
      void main() { float t = uT - from.w, id = float(gl_InstanceID); if (t < 0. || t > ${LIFE.toFixed(1)}) { gl_Position = vec4(0., 0., 2., 1.); return; }
        float s = position.x, back = s * (.22 + .3 * smoothstep(0., 1.2, t)), late = max(0., t - back); vec3 q = fly(late); // the tail comes the same way a little later
        float w = s * (9. + 5. * h(id)) + t * (3. + 3. * h(id + 4.)), r = (.05 + .16 * s) * smoothstep(0., .8, t); q += vec3(cos(w), .5 * sin(w * .7), sin(w)) * r; q.y -= s * .45 * smoothstep(.4, 2., t); q.y = max(q.y, .02 + .004 * h(id + s));
        vec3 wide = normalize(vec3(sin(w * .5), .35, cos(w * .5))); vec4 v = modelViewMatrix * vec4(q + wide * position.y * .04, 1.), b = modelViewMatrix * vec4(uBall, 1.); near = v.xy * b.z / v.z - b.xy;
        c = tint[int(mod(go.w, 3.) + .5)] * (.7 + .4 * abs(cos(w * .5))); a = uParty * (1. - smoothstep(.8, 1., t / ${LIFE.toFixed(1)})) * smoothstep(1.2, 3.6, -v.z); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'uniform float uSun; varying vec3 c; varying float a; varying vec2 near; void main() { gl_FragColor = vec4(c * uSun, a * (.15 + .85 * smoothstep(.16, .5, length(near)))); }' }); m.name = 'football-streamers';
  const mesh = new THREE.Mesh(g, m); mesh.name = 'streamers'; const pool = air.pool(mesh, MAX, { from: 4, go: 4 }), [from, go] = pool.lists;
  return {
    mesh,
    throw(x, y, z, vx, vy, vz, tint, late) { const o = pool.take(late + LIFE) * 4; from[o] = x; from[o + 1] = y; from[o + 2] = z; from[o + 3] = air.u.uT.value + late; go[o] = vx; go[o + 1] = vy; go[o + 2] = vz; go[o + 3] = tint; },
  };
}
