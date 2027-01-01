// The football: 12 deep violet and 20 white panels with stitched seams, all worked out in the shader. Rolls by its own spin, flattens against what it hits, stretches along a hard shot and glows after a thunderbolt.
import * as THREE from 'three';
import { BALL_R } from './size.js';
import { noise, patch } from './glsl.js';
import { floodlit } from './flood.js';
import { makeTrail } from './trail.js';

const HARD = 13, ARMED = .5, THUNDER = .82; // m/s: slower than this there is no trail; power of a shot that has one, and of one that glows
const FRESH = .06;                    // s of play a kick has to get the ball moving before its trail is given up: the picture runs a step behind the match
const COOL = 2.6;                     // 1/s, how fast the glow goes
const STRETCH = [13, 32, .5];         // from 13 to 32 m/s it is drawn up to half as long again along its flight. Never at rest
const SQUASH = .42, SPRING = 3000, DRAG = 26; // most it flattens; 1/s², 1/s: there and back in about a tenth of a second
const FAR = [16, 34, 1.22];           // from 16 to 34 m away the ball is drawn up to 1.22 times as large, so that it reads on a phone
export function makeBall() {
  const ico = new THREE.IcosahedronGeometry(1), P = ico.attributes.position, five = [], six = [], v = new THREE.Vector3(), seen = q => five.some(p => p.distanceTo(q) < .01);
  for (let i = 0; i < P.count; i += 3) { const c = new THREE.Vector3(); for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, i + k); c.add(v); if (!seen(v)) five.push(v.clone().normalize()); } six.push(c.normalize()); }
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .38 }); m.name = 'football-ball'; const hot = { value: 0 };
  patch(m, 'ball2', s => {
    Object.assign(s.uniforms, { uFive: { value: five }, uSix: { value: six }, tN: { value: noise() }, uHot: hot });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform vec3 uFive[12], uSix[20]; uniform sampler2D tN; uniform float uHot; float gSeam;').replace('#include <color_fragment>', `
      { vec3 o = normalize(vO); float a = -2., b = -2., five = 0.; // the two nearest panels; each kind has its own plane so that a truncated icosahedron comes out
        for (int i = 0; i < 12; i++) { float d = dot(o, uFive[i]) * 1.0245; if (d > a) { b = a; a = d; five = 1.; } else if (d > b) b = d; }
        for (int i = 0; i < 20; i++) { float d = dot(o, uSix[i]); if (d > a) { b = a; a = d; five = 0.; } else if (d > b) b = d; }
        float px = fwidth(a - b) + 1e-4; gSeam = 1. - smoothstep(.012, .03 + px, a - b); float dirt = texture2D(tN, o.xy * .7 + o.z * .3).g;
        diffuseColor.rgb = mix(vec3(.82, .82, .8), vec3(.045, .036, .115), five) * (.86 + .2 * dirt); diffuseColor.rgb *= 1. - gSeam * .62 * clamp(.05 / px, .25, 1.); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor += gSeam * .3;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rim = 1. - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += uHot * (vec3(.7, .66, .78) + vec3(.8, .5, 2.3) * rim * rim); }');
  });
  // the shape is pulled along `aim`, whatever way the ball has rolled: turned into that direction, stretched, and turned back
  const root = new THREE.Group(), aim = new THREE.Group(), back = new THREE.Group(), mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(BALL_R, 5), floodlit(m)); root.name = 'football'; mesh.castShadow = mesh.receiveShadow = true; root.add(aim); aim.add(back); back.add(mesh);
  const trail = makeTrail(), spin = new THREE.Quaternion(), axis = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), wall = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3();
  let armed = false, flat = 0, speed = 0, fresh = 0;
  return {
    root, mesh, trail: trail.mesh,
    /** A kick has been struck. kind: 'shoot' | 'finesse' | ... ; only shots leave a trail. */
    shot(power, kind) { armed = power > ARMED && /shoot|finesse|volley/.test(kind); hot.value = armed && power > THUNDER ? 1 : 0; trail.start(THREE.MathUtils.clamp((power - ARMED) / (1 - ARMED), 0, 1), kind === 'finesse'); fresh = armed ? FRESH : 0; },
    /** It has struck something whose face looks along (x, y, z). k 0..1. */
    hit(x, y, z, k) { if (x * x + y * y + z * z < 1e-6) return; wall.set(x, y, z).normalize(); flat = -SQUASH * Math.min(1, k); speed = 0; },
    jump(b) { trail.jump(b); hot.value = flat = speed = 0; },
    update(dt, b, away, night) {
      if (!b) return; if (Math.hypot(b.x - root.position.x, b.y - root.position.y, b.z - root.position.z) > 3) this.jump(b); root.position.set(b.x, b.y, b.z);
      const w = Math.hypot(b.wx, b.wy, b.wz); if (w > 1e-3 && dt > 0) mesh.quaternion.premultiply(spin.setFromAxisAngle(axis.set(b.wx / w, b.wy / w, b.wz / w), w * dt)).normalize();
      for (let left = dt; left > 1e-6; left -= .004) { const h = Math.min(left, .004); speed += (-SPRING * flat - DRAG * speed) * h; flat += speed * h; }
      const v = Math.hypot(b.vx, b.vy, b.vz), free = b.owner < 0, fast = v >= HARD && free; fresh = fast ? 0 : fresh - dt; if (!fast && fresh <= 0) armed = false; hot.value *= Math.exp(-COOL * (armed ? .4 : 3) * dt);
      const long = free ? STRETCH[2] * THREE.MathUtils.smoothstep(v, STRETCH[0], STRETCH[1]) : 0, hitting = Math.abs(flat) > Math.max(.04, long * .6), pull = 1 + (hitting ? flat : long), far = THREE.MathUtils.lerp(1, FAR[2], THREE.MathUtils.smoothstep(away, FAR[0], FAR[1])), slim = far / Math.sqrt(pull);
      if (hitting || v < 1) way.copy(wall); else way.set(b.vx, b.vy, b.vz).divideScalar(v); aim.quaternion.setFromUnitVectors(UP, way); back.quaternion.copy(aim.quaternion).invert(); aim.scale.set(slim, pull * far, slim);
      trail.update(dt, b, armed && fast, night);
    },
  };
}
