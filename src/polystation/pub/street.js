// The Dog and Duck from the street: the glasses going inside, the light it throws on the pavement, and one Pub Club poster on a wall round the corner.
import * as THREE from 'three';
import { project, clamp, hash, U } from '../../data.js';
import { FONT } from '../../kit.js';
import { KERB } from '../../ground.js';
import { meta, FRONTS } from '../../models/dog_and_duck.js';

const EAR = 46, BLUE = '#289ad7', CREAM = '#f8e7c9';
/** The blind brick flank on Frith Street, thirty metres down from the pub and square to whoever rides that way, between two windows: middle of the poster, y at its foot. */
const POST = { x: -250.288, z: -639.077, nx: -.4214, nz: -.9077, y: 1.02, w: 1.2, h: 1.8 };

export class Street {
  /** pub: the Pub. g: what it was given, with the props as well. */
  constructor(pub, g) {
    this.pub = pub; this.g = g; const [x, z] = project(...meta.at), L = g.props.L, D = pub.door; this.x = x; this.z = z; this.way = this.open = 1; this.t = 0; this.clink = 3;
    if (L.pub_front) L.pub_front = L.pub_front.filter(o => Math.hypot(o.x - D.x, o.z - D.z) > 9); // the pub makes its own sounds here, without the chatter, so the town's stock pub on the same spot is dropped from the list the ears go by
    g.scene.add(this.spill = this.light(), this.poster = this.paste());
  }
  /** Every frame, after the camera is set. on: whether anybody is out there to hear and see it. */
  update(dt, cam, on) {
    const D = this.pub.door, { x, y, z } = cam.position, dx = D.x - x, dz = D.z - z, d = Math.hypot(dx, dz), m = this.g.sound.m, S = this.g.bike.s; this.spill.visible = Math.hypot(this.x - x, this.z - z) < 70 && y < 40; this.poster.visible = Math.hypot(POST.x - x, POST.z - z) < 140 && y < 40;
    if (!m) return; if (!on || d > EAR || y > 25) return;
    if ((this.t -= dt) < 0) { this.t = .4; this.open = S.clear(x, z, D.x + D.nx * .8, D.z + D.nz * .8) ? 1 : 0; } this.way += (this.open - this.way) * Math.min(1, dt * 2.5); // round a corner it fades, rather than being cut
    const e = cam.matrixWorld.elements, late = { morning: .6, noon: .75, golden: .9, night: 1 }[this.g.sky.key] ?? .8, hush = .4 + .6 * this.way, pan = clamp((dx * e[0] + dz * e[2]) / (d || 1), -1, 1) * .85 * clamp(d / 4, 0, 1), gain = .5 * (1 - d / EAR) ** 2 / (1 + Math.max(0, d - 1.5) * .2) * hush * late, low = 420 + 3400 * Math.exp(-Math.max(0, d - 1) / 5.5) * hush; // through glass and brick only the low part gets out
    if (d < 26 && (this.clink -= dt) < 0) { this.clink = 3 + Math.random() * 7; m.shot('clink' + Math.floor(Math.random() * 3), { gain: Math.min(.4, gain * 1.5) * .32, pan, low: low * 1.6, bus: m.ui, send: .1 }); }
  }
  /** Light on the flagstones: what lies there is made brighter and warmer, so the stone still shows. It stops short of the kerb. */
  light() {
    const P = [], A = [], I = [], S = this.g.bike.s, STEP = .3, m = 12; FRONTS.forEach((f, side) => { const n = Math.ceil((f.len + 3) / STEP); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const a = i * STEP - 1.5, d = .03 + j * STEP, [x, z] = [0, 1].map(k => [this.x, this.z][k] + f.at[k] + f.along[k] * a + f.out[k] * d), v = P.length / 3; P.push(x, KERB + .012, z); A.push(a, d, side, +[0, .15, .3].every(e => S.height(x + f.out[0] * e, z + f.out[1] * e) > KERB - .02)); /* all at the height of the pavement, and dark before the kerb drops away */ if (i < n && j < m) I.push(v, v + 1, v + m + 1, v + 1, v + m + 2, v + m + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); const L = FRONTS.flatMap((f, side) => f.lit.map(q => ({ side, ...q }))), n = L.length, v4 = f => `vec4[${n}](${L.map(q => `vec4(${f(q).map(v => (+v).toFixed(3)).join(', ')})`).join(', ')})`;
    const ink = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uNight: U.uNight, uTime: U.uTime },
      vertexShader: 'attribute vec4 a; varying vec4 v; void main() { v = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // from, to, side of the house, how deep its light starts; then strength, panes
      fragmentShader: `varying vec4 v; uniform float uNight, uTime; const vec4 Q[${n}] = ${v4(q => [q.x0, q.x1, q.side, q.sill])}; const vec4 R[${n}] = ${v4(q => [q.k, q.panes, 0, 0])};
        void main() { float s = 0., d = v.y; for (int i = 0; i < ${n}; i++) { vec4 q = Q[i]; if (abs(q.z - v.z) > .1) continue; float e = .07 + d * .24, w = q.y - q.x, x = (v.x - q.x) / w, o = smoothstep(-e, e, v.x - q.x + d * .1) * smoothstep(-e, e, q.y - v.x + d * .1), bar = abs(fract(x * R[i].y + .5) - .5) * w / R[i].y; // the bars between the panes blur as the light travels
          float who = v.x + sin(uTime * .21 + q.x * 3.) * w * .5 - (q.x + q.y) * .5, far = smoothstep(q.w * .35, q.w + .35, d) * exp(-max(d - q.w, 0.) * .85); s += o * far * R[i].x * (1. - .5 * smoothstep(.05 + d * .07, 0., bar) / (1. + d * 1.5)) * (1. - .28 * exp(-who * who * 7.)); }
          s *= v.w * smoothstep(3.6, 2.2, d) * mix(.09, 1.9, uNight); gl_FragColor = vec4(vec3(1., .6, .27) * s, 1.); }` });
    return Object.assign(new THREE.Mesh(g, ink), { name: 'pub light', renderOrder: 1, matrixAutoUpdate: false });
  }
  /** One sheet, pasted up by hand: one corner has let go and curls. */
  paste() {
    const { x, y, z, nx, nz, w, h } = POST, g = new THREE.PlaneGeometry(w, h, 18, 27), P = g.attributes.position, cv = Object.assign(document.createElement('canvas'), { width: 768, height: 1152 }), t = new THREE.CanvasTexture(cv), logo = new Image(), R = .133;
    for (let i = 0; i < P.count; i++) { const c = Math.max(0, P.getX(i) + P.getY(i) - (w + h) / 2 + .25), a = Math.min(2, c / R), s = (R * Math.sin(a) - c) * Math.SQRT1_2; P.setXYZ(i, P.getX(i) + s, P.getY(i) + s, .006 + R * (1 - Math.cos(a))); } g.computeVertexNormals();
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; logo.onload = () => { print(cv, logo); t.needsUpdate = true; }; print(cv); logo.src = './brand/pubclub.png';
    const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: .78, side: THREE.DoubleSide })); o.name = 'poster'; o.castShadow = o.receiveShadow = true; o.position.set(x, y + h / 2, z); o.rotation.set(0, Math.atan2(nx, nz), -.012, 'YXZ'); return o;
  }
}
/** The sheet itself: two inks on cream paper, creased by the paste. The logo is the club's own file, laid on as it is. */
function print(cv, logo) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height, M = 34, w = W - M * 2, mid = 716, r = n => hash(n, 91); c.fillStyle = CREAM; c.fillRect(0, 0, W, H); c.fillStyle = BLUE; c.fillRect(M, M, w, mid - M); if (logo) { const h = (w - 56) * logo.naturalHeight / logo.naturalWidth; c.drawImage(logo, M + 28, (M + mid - h) / 2, w - 56, h); }
  c.textAlign = 'center'; for (const [t, y] of [['thursdays', 936], ['the dog and duck, 18 bateman street', 1052]]) { c.font = `700 100px ${FONT}`; c.font = `700 ${100 * (w - 6) / c.measureText(t).width}px ${FONT}`; c.fillText(t, W / 2, y); }
  // each crease is a soft dark fold with a thin light edge beside it
  c.lineCap = 'round'; for (let i = 0; i < 26; i++) for (const [ink, k, wide, off] of [['110,100,84', .05, 5, 0], ['255,250,235', .08, 1.4, 4]]) { const x = r(i) * W + off, y = r(i + 60) * H, l = 70 + r(i + 90) ** 2 * 420, a = 1.05 + r(i + 120) * 1.4, k2 = (r(i + 140) - .5) * .3 * l, dx = Math.cos(a) * l, dy = Math.sin(a) * l; c.strokeStyle = `rgba(${ink},${k * (.7 + r(i + 7))})`; for (const q of [1, 2]) { c.lineWidth = wide * q; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx / 2 - k2, y + dy / 2 + k2, x + dx, y + dy); c.stroke(); } }
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(248,231,201,${r(i + 300) * .22})`; c.fillRect(r(i + 400) * W, r(i + 1400) * H, 1 + r(i) * 2.4, 1 + r(i + 5) * 2.4); } // thin places in the ink
}
