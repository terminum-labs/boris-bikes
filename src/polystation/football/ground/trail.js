// What a hard shot leaves in the air: a ribbon, white in the middle and violet at the edge, that narrows to nothing. A finesse shot has two thin threads winding round it as well.
import * as THREE from 'three';
import { BALL_R } from './size.js';
import { OVER } from './paint.js';

const TAIL = 20, EVERY = .0125;           // points kept, s between them
const FADE = 6;                           // 1/s, how fast it goes out once the shot is over
const HELIX = .2;                         // m, how far the threads of a finesse shot swing out at the tail
export function makeTrail() {
  const at = Array.from({ length: TAIL }, () => new THREE.Vector3()), id = [], ix = []; // position: which point, which edge, which strand
  for (let s = 0; s < 3; s++) for (let i = 0; i < TAIL; i++) { const o = (s * TAIL + i) * 2; id.push(i, -1, s, i, 1, s); if (i < TAIL - 1) ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(id, 3)); g.setIndex(ix);
  const u = { at: { value: at }, hot: { value: 0 }, power: { value: 1 }, curl: { value: 0 }, bright: { value: 1 }, turn: { value: 0 } };
  const m = new THREE.ShaderMaterial({ ...OVER, uniforms: u,
    vertexShader: `uniform vec3 at[${TAIL}]; uniform float power, curl, turn; varying float k, e, strand;
      void main() { int i = int(position.x + .5); vec4 p = modelViewMatrix * vec4(at[i], 1.), q = modelViewMatrix * vec4(at[i > 0 ? i - 1 : 1], 1.); vec2 d = (q.xy - p.xy) * (i > 0 ? 1. : -1.); d = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.); vec2 side = vec2(-d.y, d.x);
        k = 1. - position.x / ${(TAIL - 1).toFixed(1)}; e = position.y; strand = position.z; float wide = ${BALL_R.toFixed(3)} * (.85 + .95 * power) * pow(k, .8);
        if (strand > .5) { float a = position.x * .62 + turn + strand * 3.14159, far = ${HELIX.toFixed(2)} * curl * smoothstep(0., .5, 1. - k) + ${BALL_R.toFixed(3)}; p.xy += side * sin(a) * far; p.z += cos(a) * far; wide = max(.022 * k, -p.z * .0011) * step(.01, curl); }
        p.xy += side * e * wide; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float hot, power, curl, bright; varying float k, e, strand;
      void main() { float edge = 1. - e * e, core = 1. - smoothstep(.08, .5, abs(e)), clear = 1. - smoothstep(.9, 1., k), a = strand > .5 ? curl * .9 * k * edge : (.4 + .5 * power) * pow(k, 1.25) * edge * (.5 + .5 * core); // clear just behind the ball, so the ball itself stays sharp
        vec3 c = strand > .5 ? mix(vec3(.5, .37, 1.), vec3(1.), k * k) : mix(vec3(.36, .25, 1.), vec3(1.), core * (.25 + .75 * k)); gl_FragColor = vec4(c * bright, hot * a * clear); }` }); m.name = 'football-trail';
  const mesh = new THREE.Mesh(g, m); mesh.name = 'trail'; mesh.frustumCulled = false; mesh.renderOrder = 7; let since = 0;
  return {
    mesh,
    /** power 0..1; curl: a finesse shot. */
    start(power, curl) { u.power.value = power; u.curl.value = curl ? 1 : 0; },
    jump(b) { for (const p of at) p.copy(b); u.hot.value = 0; },
    update(dt, b, on, night) {
      u.hot.value = on ? 1 : u.hot.value * Math.exp(-FADE * dt); u.bright.value = 2 - 1.25 * night; u.turn.value += dt * 14; mesh.visible = u.hot.value > .02;
      since += dt; at[0].copy(b); if (since > EVERY) { since = 0; for (let i = TAIL - 1; i > 0; i--) at[i].copy(at[i - 1]); }
    },
  };
}
