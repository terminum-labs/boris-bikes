// Two goals: white posts, a steel frame behind, and a net that gives where the ball strikes it. Two draws.
import * as THREE from 'three';
import { PITCH, BALL_R } from './size.js';
import { bar, join, dress } from './shapes.js';
import { NET, patch } from './glsl.js';
import { floodlit } from './flood.js';
import { OVER } from './paint.js';

const L = PITCH.L / 2, G = PITCH.GOAL_W / 2, H = PITCH.GOAL_H, D = PITCH.GOAL_D, R = .05;
const SPRING = 62, DRAG = 3.6;       // of the net: 1/s², 1/s. Slow enough to be seen going out and coming back
const GIVE = .062, MOST = 1.15;       // metres of bulge for each m/s, and the most
const WIDE = .82;                    // how far the pull spreads
const RIPPLE = [.28, 5.5, 2.4, 1.4]; // m high, m/s outwards, swings a second, how fast it dies (1/s)
const RING = [.075, 13, 3.4];        // of the frame when the ball comes off a post: m at the bar, swings a second, how fast it dies (1/s)
/** How far each goal frame is out of true now: x for the left one, y for the right. */
export const shiver = { value: new THREE.Vector4() };
export const goalFrame = () => [-1, 1].flatMap(s => { // joins the other solid things
  const X = s * (L + .02), B = s * (L + D), w = { rough: .35, seg: 12, give: 1 }, t = { rough: .45, metal: .6, seg: 6, give: 1 };
  return [bar([X, 0, -G - R], [X, H + R, -G - R], R, 0xe9e9e6, w), bar([X, 0, G + R], [X, H + R, G + R], R, 0xe9e9e6, w), bar([X, H + R, -G - R * 2], [X, H + R, G + R * 2], R, 0xe9e9e6, { ...w, cap: true }),
    ...[-1, 1].flatMap(k => [bar([B, 0, k * (G + R)], [B, H * .92, k * (G + R)], .025, 0x9a9da6, t), bar([X, H + R, k * (G + R)], [B, H * .92, k * (G + R)], .02, 0x9a9da6, t), bar([X, .03, k * (G + R)], [B, .03, k * (G + R)], .025, 0x9a9da6, t)]), bar([B, .03, -G], [B, .03, G], .025, 0x9a9da6, t), bar([B, H * .92, -G], [B, H * .92, G], .02, 0x9a9da6, t)];
});
export function makeNets() {
  const list = [];
  for (const s of [-1, 1]) {
    const top = H * .92, face = (w, h, nx, ny, f) => { const g = new THREE.PlaneGeometry(w, h, nx, ny), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, ...f(P.getX(i) / w + .5, P.getY(i) / h + .5)); g.computeVertexNormals(); return dress(g, 0xf2f2ee, { side: s, rough: .9 }); };
    const back = L + D, slack = (u, v) => .07 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), z = u => (u - .5) * 2 * (G + R);
    const uvs = (g, w, h) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); return g; };
    list.push(uvs(face(1, 1, 20, 12, (u, v) => [s * (back - slack(u, v)), v * top, z(u)]), G * 2, top), uvs(face(1, 1, 20, 6, (u, v) => [s * (L + v * D), H + R - v * (H + R - top) - slack(u, v), z(u)]), G * 2, D));
    for (const k of [-1, 1]) list.push(uvs(face(1, 1, 6, 12, (u, v) => [s * (L + u * D), v * (H + (top - H) * u), k * (G + R - slack(u, v) * .6)]), D, H));
  }
  const pull = [new THREE.Vector4(0, 1, 0, 0), new THREE.Vector4(0, 1, 0, 0)], speed = [0, 0], wave = [new THREE.Vector2(9, 0), new THREE.Vector2(9, 0)], ring = [{ t: 9, k: 0 }, { t: 9, k: 0 }]; // x: metres outwards, y and z: where; s since it was struck and how hard; the same for the frame
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...OVER, forceSinglePass: true, roughness: .9 }); m.name = 'football-net';
  patch(m, 'net2', s => {
    s.uniforms.uPull = { value: pull }; s.uniforms.uWave = { value: wave }; s.uniforms.uShiver = shiver;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC; uniform vec4 uPull[2], uShiver; uniform vec2 uWave[2]; varying vec2 vN; varying float vLit;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vN = uv; vec4 p = aC.x < 0. ? uPull[0] : uPull[1]; float deep = clamp((abs(position.x) - ${L.toFixed(2)}) / ${D.toFixed(2)}, 0., 1.); vec2 d = position.yz - p.yz; float r = length(d), near = exp(-r * r / ${(WIDE * WIDE).toFixed(3)}), all = exp(-r * r / 3.);
        float pin = smoothstep(0., .18, position.y); transformed.x += aC.x * p.x * (near + all * .25) * deep * deep * pin; transformed.yz -= d * near * p.x * .35 * deep;
        vec2 w = aC.x < 0. ? uWave[0] : uWave[1]; float late = w.x - r / ${RIPPLE[1].toFixed(1)}, go = late > 0. ? w.y * exp(-late * ${RIPPLE[3].toFixed(1)} - r * .35) * min(1., late * 14.) : 0., swing = go * sin(late * ${(RIPPLE[2] * 6.2832).toFixed(2)}); // and a ripple that runs out over all of it
        transformed.x += aC.x * swing * ${RIPPLE[0].toFixed(2)} * mix(.25, 1., deep) * pin; transformed.y += swing * ${(RIPPLE[0] * .7).toFixed(3)} * (1. - deep) * pin; transformed.x += (aC.x < 0. ? uShiver.x : uShiver.y) * position.y * .5; vLit = clamp(near * p.x + abs(swing) * .8, 0., 1.); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vN; varying float vLit;' + NET).replace('#include <map_fragment>', 'diffuseColor.a = min(1., netCover(vN / .11, .055 + .05 * vLit) * (1. + .5 * vLit)); if (diffuseColor.a < .003) discard;');
  });
  const mesh = new THREE.Mesh(join(list), floodlit(m)); mesh.name = 'nets'; mesh.renderOrder = 5;
  return {
    mesh,
    strike(end, y, z, v) { const i = end < 0 ? 0 : 1; pull[i].y = y; pull[i].z = z; speed[i] = Math.min(MOST, v * GIVE) * Math.sqrt(SPRING) * 1.4; wave[i].set(0, Math.min(1, .35 + v / 24)); },
    /** The frame rings, and the net trembles with it. k 0..1. */
    ring(end, k) { const i = end < 0 ? 0 : 1; ring[i].t = 0; ring[i].k = k; wave[i].set(0, .45 * k); pull[i].y = H; pull[i].z = 0; },
    rest() { for (let i = 0; i < 2; i++) { pull[i].x = speed[i] = 0; wave[i].set(9, 0); ring[i].t = 9; } },
    update(dt, ball) {
      for (let i = 0; i < 2; i++) {
        const q = ring[i]; q.t += dt; wave[i].x += dt; const swing = q.t < 2 ? RING[0] * q.k * Math.exp(-q.t * RING[2]) * Math.cos(q.t * RING[1] * 6.2832) : 0; if (i) shiver.value.y = swing; else shiver.value.x = swing;
        for (let left = dt; left > 1e-6; left -= 1 / 120) { const h = Math.min(left, 1 / 120); speed[i] += (-SPRING * pull[i].x - DRAG * speed[i]) * h; pull[i].x += speed[i] * h; }
        const s = i ? 1 : -1; if (!ball || Math.abs(ball.z) > G + .2 || ball.y > H + .2) continue;
        const deep = ball.x * s + BALL_R - (L + D - .06); if (deep > pull[i].x) { pull[i].y = ball.y; pull[i].z = ball.z; pull[i].x = Math.min(deep, MOST); } // never through the net
      }
    },
  };
}
