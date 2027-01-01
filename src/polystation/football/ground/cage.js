// Boards, fence and roof net. Two draws: everything solid, everything woven. Both shake outwards from where the ball hit, and drop out of the way on the side the camera looks in from.
import * as THREE from 'three';
import { PITCH, BAY, GATE, SIDE } from './size.js';
import { box, bar, join, dress } from './shapes.js';
import { noise, NET, patch } from './glsl.js';
import { floodlit } from './flood.js';
import { OVER } from './paint.js';

const L = PITCH.L / 2, W = PITCH.W / 2, G = PITCH.GOAL_W / 2, { WALL, CAGE, GOAL_H } = PITCH;
const VIOLET = 0x33305a, DEEP = 0x1b1830, BLACK = 0x0d0c14, STEEL = 0x8c919c, POST = 0x4b4f5c;
const THICK = .05, OUT = .11;             // of a board; of the fence behind it
const HITS = 6;                           // shakes that can run at once
const SHAKE = { board: [.075, 13, 6], mesh: [.27, 6.5, 2.7], roof: [.24, 5, 2.4] }; // metres at a hard hit, swings a second, how fast it dies
const RUN = 13;                           // m/s at which the shake runs outwards
const CUT_LOW = .07, CUT_TIME = 5.5;      // height left standing of a side that is out of the way, and how fast it drops (1/s)
const ROOF = { below: .5, above: .07 };   // how much of the roof net shows
const CUT_OF = 'uniform vec4 uCut; float cutOf(float s) { return s < .5 ? uCut.x : s < 1.5 ? uCut.y : s < 2.5 ? uCut.z : uCut.w; } ';
/** The front of the wave catches the light. */
const CREST = `
float crestAt(vec3 p) { float top = 0.; for (int i = 0; i < ${HITS}; i++) if (uHit[i].w > .012) { float d = distance(p, uHit[i].xyz), e = (uHow[i].x * ${RUN.toFixed(1)} - d) * 2.2; top = max(top, exp(-e * e) * exp(-d * .22) * min(1., uHit[i].w * (uHow[i].w > .5 ? 6. : 15.))); } return top; }`;
const PICS = [['wide', VIOLET], ['none', DEEP], ['mark', BLACK], ['none', DEEP]]; // the run of boards, again and again

// ---------- the pictures on the boards: the supplied logos as they are, white on dark
async function boards() {
  const get = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('logo ' + src)); i.src = src; });
  const [wide, mark] = await Promise.all(['./brand/polystation-white.png', './brand/p-logomark.svg'].map(get));
  const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d');
  PICS.forEach(([what, hex], i) => {
    const x = i % 2 * w, y = (i >> 1) * h; g.fillStyle = '#' + hex.toString(16).padStart(6, '0'); g.fillRect(x, y, w, h);
    const im = { wide, mark }[what]; if (!im) return;
    const share = im.width / im.height, bw = BAY, bh = WALL, high = what === 'wide' ? .6 : .56, H = high * h, Wd = H * share * (bh / h) / (bw / w); // a board is 2.5 by 1.2 m and its cell 2 by 1, so the width is worked out in metres
    g.drawImage(im, x + (w - Wd) / 2, y + (h - H) / 2, Wd, H);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
/** One board standing from a to b (along the wall), picture on both faces. */
function board(turn, side, a, b, n) {
  const w = b - a, cell = n % 4, u0 = (cell % 2) / 2, v0 = cell < 2 ? .5 : 0, g = new THREE.BoxGeometry(w - .012, WALL - .06, THICK, 3, 1, 1), uv = g.attributes.uv, nor = g.attributes.normal, crop = w / BAY;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (.5 + (Math.abs(nor.getZ(i)) > .5 ? (uv.getX(i) - .5) * Math.min(1, crop) : .47)) * .5 * .996 + .001, v0 + (Math.abs(nor.getZ(i)) > .5 ? uv.getY(i) : .02) * .5 * .99 + .0025);
  g.translate((a + b) / 2, .03 + (WALL - .06) / 2, THICK / 2); g.applyMatrix4(turn); return dress(g, 0xffffff, { side, give: 1, rough: .5, pic: 1 });
}

export async function makeCage() {
  const solid = [], woven = [], logo = await boards();
  // each side is drawn as if it ran along x with the outside at +z, then turned into place
  const sides = [[SIDE.near, L, W, 0], [SIDE.far, L, W, Math.PI], [SIDE.left, W, L, -Math.PI / 2], [SIDE.right, W, L, Math.PI / 2]];
  let n = 0;
  for (const [side, half, out, a] of sides) {
    const T = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 0, out)), end = side > 1;
    const put = g => { g.applyMatrix4(T); solid.push(g); }, o = { side, give: 1, rough: .42, metal: .75 };
    const gaps = end ? [-G, G] : side === SIDE.near ? [GATE.x - GATE.w / 2, GATE.x + GATE.w / 2] : null;
    const runs = gaps ? [[-half, gaps[0]], [gaps[1], half]] : [[-half, half]];
    for (const [p, q] of runs) {
      const k = Math.max(1, Math.round((q - p) / BAY)), step = (q - p) / k; for (let i = 0; i < k; i++) solid.push(board(T, side, p + i * step, p + (i + 1) * step, n++));
      put(box(q - p, .05, .09, (p + q) / 2, WALL - .02, THICK / 2 + .01, STEEL, o));
      for (let i = 0; i <= k; i++) { const x = p + i * step; put(bar([x, 0, OUT], [x, CAGE, OUT], .034, POST, o)); }
    }
    if (side === SIDE.near) { // the gate: a violet frame with its own board and fence
      const [p, q] = gaps, v = { side, give: 1, rough: .45, metal: .3 }; for (const x of [p + .04, q - .04]) put(box(.05, GATE.h, .05, x, GATE.h / 2, OUT, 0x6f5cc4, v)); for (const y of [.06, WALL, GATE.h]) put(box(GATE.w, .05, .05, (p + q) / 2, y, OUT, 0x6f5cc4, v));
      put(box(GATE.w - .1, WALL - .1, .03, (p + q) / 2, WALL / 2, OUT, DEEP, { side, give: 1, rough: .5 })); put(box(.05, .16, .09, q - .12, 1.08, OUT + .04, STEEL, o)); put(bar([p, GATE.h, OUT], [p, CAGE, OUT], .034, POST, o)); put(bar([q, GATE.h, OUT], [q, CAGE, OUT], .034, POST, o));
    }
    for (const y of [2.85, CAGE]) for (let x = -half; x < half - .01; x += BAY) put(bar([x, y, OUT], [x + BAY, y, OUT], .026, POST, { ...o, seg: 5 }));
    // the fence reaches the ground, so that it can show where the ball touched a side that has dropped away
    const cols = Math.round(half * 2 / .625), rows = 9, g = new THREE.PlaneGeometry(half * 2, CAGE, cols, rows); g.translate(0, CAGE / 2, OUT);
    if (end) { const ix = g.index.array, keep = [], P = g.attributes.position; for (let i = 0; i < ix.length; i += 3) { const x = (P.getX(ix[i]) + P.getX(ix[i + 1]) + P.getX(ix[i + 2])) / 3, y = (P.getY(ix[i]) + P.getY(ix[i + 1]) + P.getY(ix[i + 2])) / 3; if (!(Math.abs(x) < G && y < GOAL_H)) keep.push(ix[i], ix[i + 1], ix[i + 2]); } g.setIndex(keep); }
    g.applyMatrix4(T); woven.push(dress(g, 0x767a84, { side, give: 1, rough: .75, metal: .4 }));
  }
  const roof = new THREE.PlaneGeometry(PITCH.L + OUT * 2, PITCH.W + OUT * 2, 24, 16).rotateX(-Math.PI / 2), P = roof.attributes.position, sag = (x, z) => .16 * (1 - Math.abs(((x + L) / 7.5 % 1 + 1) % 1 * 2 - 1) ** 2) * (1 - (z / W) ** 2); for (let i = 0; i < P.count; i++) P.setY(i, CAGE + .02 - sag(P.getX(i), P.getZ(i))); roof.computeVertexNormals(); woven.push(dress(roof, 0x20212a, { side: SIDE.roof, give: 1, rough: .9 }));
  for (const x of [-7.5, 0, 7.5]) solid.push(bar([x, CAGE, -W - OUT], [x, CAGE, W + OUT], .012, POST, { side: SIDE.roof, give: 0, rough: .5, metal: .6, seg: 4 })); // the wires that carry it

  const vectors = () => Array.from({ length: HITS }, () => new THREE.Vector4(0, 0, 0, 0)), u = { uHit: { value: vectors() }, uHow: { value: vectors() }, uCut: { value: new THREE.Vector4(9, 9, 9, 9) }, uRoof: { value: ROOF.below }, tN: { value: noise() } };
  const vert = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aC; attribute vec2 aD; uniform vec4 uHit[${HITS}], uHow[${HITS}]; varying vec3 vP; varying vec4 vC; varying vec2 vD, vA;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vP = position; vC = aC; vD = aD; float sd = aC.x; vec3 out_ = sd < .5 ? vec3(0., 0., 1.) : sd < 1.5 ? vec3(0., 0., -1.) : sd < 2.5 ? vec3(-1., 0., 0.) : sd < 3.5 ? vec3(1., 0., 0.) : vec3(0., 1., 0.); vA = sd > 3.5 ? position.xz : vec2(sd < 1.5 ? position.x : position.z, position.y); float push = 0.;
        for (int i = 0; i < ${HITS}; i++) { vec4 h = uHit[i], q = uHow[i]; if (h.w <= 0.) continue; float d = distance(position, h.xyz), late = q.x - d / ${RUN.toFixed(1)}; if (late > 0.) push += h.w * exp(-d * .36 - late * q.z) * cos(late * q.y * 6.2832) * min(1., late * 30.); }
        if (sd >= 0.) transformed += out_ * push * aC.y * (sd > 3.5 ? 1. : smoothstep(0., .5, position.y)); }`); };
  const look = s => { vert(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + CUT_OF + 'uniform vec4 uHit[' + HITS + '], uHow[' + HITS + ']; uniform float uRoof; uniform sampler2D tN; varying vec3 vP; varying vec4 vC; varying vec2 vD, vA;' + CREST + NET)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vC.z;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vC.w;'); };

  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: logo }); m.name = 'football-boards';
  patch(m, 'boards2', s => { look(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if (vC.x < 3.5 ? vP.y > cutOf(vC.x) : uRoof < .2) discard; if (vD.x > .5) diffuseColor *= texture2D(map, vMapUv);').replace('#include <color_fragment>', `#include <color_fragment>
      { vec4 a = texture2D(tN, vA / 2.7), b = texture2D(tN, vA * vec2(.62, .13) + .4), c = texture2D(tN, vA * vec2(.16, 1.1)); float low = 1. - smoothstep(0., .6, vP.y); if (vD.x > .5) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .115, .11), low * low * (.25 + .5 * a.b)); // splashed earth
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.26, .255, .27), smoothstep(.62, .95, c.g) * (.1 + .22 * low) * (.4 + .6 * b.r)); diffuseColor.rgb *= .9 + .2 * b.b; // long scrapes from boots and balls
      } else diffuseColor.rgb *= .8 + .35 * a.g; diffuseColor.rgb += vec3(.6, .57, .75) * crestAt(vP) * .5; }`); });
  const hard = new THREE.Mesh(join(solid), floodlit(m)); hard.name = 'boards'; hard.castShadow = hard.receiveShadow = true;
  const d = hard.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking }); d.name = 'football-boards-shadow'; // a side that has dropped away throws no shadow either
  patch(d, 'boards-shadow2', s => { vert(s); s.fragmentShader = s.fragmentShader.replace('void main() {', CUT_OF + 'varying vec3 vP; varying vec4 vC;\nvoid main() { if (vC.x < 3.5 && vP.y > cutOf(vC.x)) discard;'); });

  const w = new THREE.MeshStandardMaterial({ vertexColors: true, ...OVER, forceSinglePass: true }); w.name = 'football-fence';
  patch(w, 'fence2', s => { look(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      { float roof = step(3.5, vC.x), near = 0., crest = crestAt(vP);
        for (int i = 0; i < ${HITS}; i++) near = max(near, step(.001, uHit[i].w) * exp(-dot(vP - uHit[i].xyz, vP - uHit[i].xyz) * .6) * exp(-uHow[i].x * 2.6));
        vec2 q = roof > .5 ? vA / .13 : vec2(vA.x + vA.y, vA.x - vA.y) / .085; float c = netCover(q, (roof > .5 ? .05 : .062) * (1. + crest * 1.5));
        float gone = roof > .5 ? 0. : step(cutOf(vC.x), vP.y), up = smoothstep(${WALL.toFixed(2)} - .04, ${WALL.toFixed(2)}, vP.y); // behind a standing board there is nothing to see
        float show = roof > .5 ? uRoof : mix(up, near * .9, gone); diffuseColor.a = min(1., c * show * (1. + crest * 1.7)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .76, 1.), crest * .9); if (diffuseColor.a < .003) discard; }`); });
  const net = new THREE.Mesh(join(woven), floodlit(w)); net.name = 'fence'; net.renderOrder = 6;

  let next = 0;
  return {
    hard, net,
    /** Shake outwards from a point. how: 'board' | 'mesh' | 'roof'; strength 0..1. */
    hit(x, y, z, how, strength) { const [far, rate, die] = SHAKE[how]; u.uHit.value[next].set(x, y, z, far * strength); u.uHow.value[next].set(0, rate, die, how === 'board' ? 0 : 1); next = (next + 1) % HITS; },
    rest() { for (const q of u.uHit.value) q.w = 0; },
    /** eye: camera in pitch space. live: may a side be dropped? jump: the camera has cut, so do it at once. */
    update(dt, eye, live, jump) {
      for (const q of u.uHow.value) q.x += dt;
      const k = jump ? 1 : 1 - Math.exp(-CUT_TIME * dt), cut = u.uCut.value, side = (now, outside) => now + ((live && outside ? CUT_LOW : CAGE + .1) - now) * k;
      cut.set(side(cut.x, eye.z > W), side(cut.y, eye.z < -W), side(cut.z, eye.x < -L), side(cut.w, eye.x > L));
      u.uRoof.value += ((live && eye.y > CAGE ? ROOF.above : ROOF.below) - u.uRoof.value) * k;
    },
  };
}
