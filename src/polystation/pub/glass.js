// A pint glass and what is in it, seen from close up. The beer keeps level when the glass tips, the head sits on top, and stout settles from the bottom.
import * as THREE from 'three'; import { glassShape } from './drink.js';

export const BEERS = {
  genius: { deep: 0x070302, body: 0x160805, head: 0xd6a970, foam: .02, two: true },
  pilsner: { deep: 0xb9740c, body: 0xf0b62c, head: 0xfff6df, foam: .014, fizz: 1 },
  polygamy: { deep: 0x7a2f08, body: 0xc4651a, head: 0xf6e3be, foam: .016, fizz: .5 },
  ride: { deep: 0x6a2c06, body: 0xb8661a, head: 0xf0dfc0, foam: .008, fizz: .2 },
  water: { deep: 0x8fa6ad, body: 0xb9cdd2, head: 0xd8e6ea, foam: .0012, clear: true },
};
const H = .152, OUTER = [[0, 0], [.029, 0], [.031, .003], [.0335, .04], [.037, .095], [.0385, .104], [.0432, .114], [.0438, .122], [.0418, .132], [.0412, .142], [.0418, H]], INNER = [[0, .009], [.0285, .009], [.0312, .04], [.0348, .095], [.0364, .104], [.041, .114], [.0416, .122], [.0397, .132], [.0392, .142], [.0397, H - .002]];
/** The inside radius at a height, for the shader. */
const WIDE = INNER.slice(2).reduce((s, [r, y], i) => `mix(${s}, ${r.toFixed(5)}, clamp((y - ${INNER[i + 1][1].toFixed(4)}) / ${(y - INNER[i + 1][1]).toFixed(4)}, 0., 1.))`, INNER[1][0].toFixed(5));
const VERT = 'varying vec3 vW, vN, vL; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const keep = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }; // the finishing pass reads the picture's alpha, so glass leaves it alone
const lathe = (p, n) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n); let shapes;
export class Pint extends THREE.Group {
  constructor() {
    super(); shapes ??= [lathe(OUTER, 40), lathe(INNER, 36), glassShape(OUTER, INNER)]; this.shape = shapes[2]; this.held = false; /* in your hand: the surface is worked out from how much there is */ this.level = 0;
    this.u = { top: { value: 0 }, head: { value: .015 }, deep: { value: new THREE.Color() }, body: { value: new THREE.Color() }, foam: { value: new THREE.Color() }, settle: { value: 1 }, fizz: { value: 0 }, alpha: { value: 1 }, t: { value: 0 }, stout: { value: 0 }, uFoot: { value: new THREE.Vector3() }, uTurn: { value: this.matrixWorld } };
    this.beer = new THREE.Mesh(shapes[1], new THREE.ShaderMaterial({ side: THREE.DoubleSide, ...keep, depthWrite: true, uniforms: this.u, vertexShader: VERT, fragmentShader: `varying vec3 vW, vN, vL; uniform float top, head, settle, fizz, t, alpha, stout; uniform mat4 projectionMatrix; uniform vec3 deep, body, foam, uFoot; uniform mat4 uTurn; float wide(float y) { return ${WIDE}; } float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5); }
      float cloud(vec2 p, float n) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); float a = mod(i.x, n), b = mod(i.x + 1., n); return mix(mix(h(vec2(a, i.y)), h(vec2(b, i.y)), f.x), mix(h(vec2(a, i.y + 1.)), h(vec2(b, i.y + 1.)), f.x), f.y); } // soft blots that meet again behind the glass
      void main() { if (vW.y > top) discard; gl_FragDepth = gl_FragCoord.z; vec3 v = normalize(cameraPosition - vW), n = normalize(vN); if (!gl_FrontFacing) { // seen from above: this is the wall behind it, but what the eye meets first is the surface itself
          vec3 s = cameraPosition + (vW - cameraPosition) * clamp((top - cameraPosition.y) / min(-.0001, vW.y - cameraPosition.y), 0., 1.); vec3 q = (vec4(s - uFoot, 0.) * uTurn).xyz; vec4 sc = projectionMatrix * viewMatrix * vec4(s, 1.); gl_FragDepth = clamp(sc.z / sc.w * .5 + .5, 0., 1.); /* flat to the shading that looks for hollows, too */ float in_ = wide(q.y) - length(q.xz); if (in_ < -.0002) gl_FragDepth = gl_FragCoord.z; /* met before the near wall: then the wall is in front of it */ float edge = smoothstep(0., .011, in_), fine = cloud(s.xz * 2600. + 90., 1e4), big = cloud(s.xz * 420. + 90., 1e4);
          gl_FragColor = vec4(foam * (.86 + .09 * fine + .12 * big) * mix(.66, 1., edge), alpha); return; }
        float d = top - vW.y, e = 1. - abs(dot(n, v)), k = smoothstep(0., .15, vL.y); vec3 c = mix(deep, body, clamp(k * .7 + .45 - e * .55, 0., 1.)) * (.75 + .5 * pow(abs(dot(n, v)), 3.));
        float a = atan(vL.x, vL.z); if (stout < .5) { float wave = .5 + .5 * sin(vL.y * 260. + sin(a * 5. + t * 1.3) * 2.2 + t * 7.); c = mix(mix(c, foam * .42, (.25 + .6 * wave) * (1. - smoothstep(0., .13, d))), c, settle); }
        else if (settle < 1.) { // a fresh stout is all cream: soft clouds of it sink along the glass while the black comes up from the bottom
          vec2 q = vec2(a * 1.59155 + 5., vL.y * 34. + t * .55); float big = cloud(q, 10.), fine = cloud(vec2(q.x * 2. + big * 1.4, vL.y * 78. + t * 1.05 + 7.), 20.), m = big * .62 + fine * .38, up = mix(-.045, .2, settle);
          float cream = smoothstep(up - .035, up + .055, vL.y + (m - .5) * .06) * (1. - smoothstep(.85, 1., settle)); c = mix(c, foam * vec3(.5, .41, .31) * (.62 + .62 * m) * (1. - .45 * e), cream); }
        if (fizz > 0.) { vec2 q = vec2(a * 14., vL.y * 420. - t * 26.); vec2 i = floor(q), f = fract(q) - .5; float s = step(.93, h(i)); c += s * fizz * body * .9 * smoothstep(.35, .1, length(f)); }
        float line = head * (.35 + .65 * settle) + .0008 * sin(a * 9.); c = mix(foam * (.82 - .3 * e + .05 * h(floor(vec2(a * 60., vL.y * 1400.)))), c, smoothstep(line - .001, line + .001, d)); float spec = pow(max(0., dot(n, normalize(v + vec3(.35, .9, .2)))), 60.); gl_FragColor = vec4(c + spec * vec3(.22, .17, .11), alpha); }` }));
    this.glass = new THREE.Mesh(shapes[0], new THREE.ShaderMaterial({ side: THREE.DoubleSide, ...keep, vertexShader: VERT, fragmentShader: `varying vec3 vW, vN, vL; void main() { vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float d = abs(dot(n, v)), f = pow(1. - d, 2.6), base = smoothstep(.009, .0, vL.y), rim = smoothstep(.1495, .152, vL.y); vec3 r = reflect(-v, n); float lamp = smoothstep(.86, .97, r.y) + .5 * smoothstep(.9, .99, dot(r, normalize(vec3(.8, .25, .5)))); gl_FragColor = vec4(mix(vec3(.5, .42, .33), vec3(1.5, 1.2, .85), lamp), clamp(f * .3 + lamp * .3 + base * .25 + rim * .3 + .012, 0., .8)); }` }));
    this.beer.renderOrder = 30; this.glass.renderOrder = 31; this.add(this.beer, this.glass); for (const o of this.children) o.frustumCulled = false; this.matrixAutoUpdate = false; this.visible = false;
  }
  fill(kind) { const b = BEERS[kind]; this.u.deep.value.set(b.deep); this.u.body.value.set(b.body); this.u.foam.value.set(b.head); this.u.head.value = b.foam; this.u.fizz.value = b.fizz || 0; this.u.settle.value = 1; this.u.stout.value = b.two ? 1 : 0; this.u.alpha.value = b.clear ? .24 : 1; this.level = 0; }
  /** Where the top of the drink is, as a height inside the glass. */
  get high() { return this.rise(this.level); }
  rise(level) { return .009 + (H - .013) * level; }

  tick(t) { this.updateMatrixWorld(true); this.beer.visible = this.level > .012; const e = this.matrixWorld.elements; this.u.uFoot.value.setFromMatrixPosition(this.matrixWorld); const lean = Math.acos(Math.min(1, Math.max(-1, e[5]))); this.u.top.value = e[13] + (this.held && lean > .02 ? Math.min(this.shape.brim(lean), this.shape.surface(this.shape.volume(this.high), lean)) : e[5] * this.high); this.u.t.value = t; }
}
const BAG = { lipAt: [0, .09, 0], mouth: [-.1, -.17], low: 0, tips: 1.75, shake: .07, grip: 'bag' };
/** A bag of crisps: a pillow of foil with the club's name on the front, exactly as drawn. */
export function crisps() {
  const g = new THREE.PlaneGeometry(.13, .18, 14, 20), P = g.attributes.position; const face = s => { const q = g.clone(), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = P.getX(i) / .065, v = P.getY(i) / .09, puff = (1 - u ** 4) * (1 - Math.abs(v) ** 6); p.setXYZ(i, s * P.getX(i) * (1 - .05 * puff), P.getY(i), s * (.02 * puff + .0015 * Math.sin(u * 9 + v * 13) * puff)); } q.computeVertexNormals(); return q; };
  const c = document.createElement('canvas'); c.width = 512; c.height = 704; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; x.fillStyle = '#289ad7'; x.fillRect(0, 0, 512, 704); x.fillStyle = '#f8e7c9'; x.fillRect(0, 150, 512, 330); x.fillStyle = '#ffffff30'; for (let i = 0; i < 46; i++) { x.fillRect(i * 11.4, 0, 5, 34); x.fillRect(i * 11.4, 670, 5, 34); } x.fillStyle = '#f8e7c9'; x.textAlign = 'center'; x.font = '700 52px Cabin, sans-serif'; x.fillText('ready salted', 256, 580); const im = new Image(); im.onload = () => { const k = Math.min(400 / im.width, 270 / im.height); x.drawImage(im, 256 - im.width * k / 2, 315 - im.height * k / 2, im.width * k, im.height * k); t.needsUpdate = true; }; im.src = './brand/pubclub.png';
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: t } }, vertexShader: VERT.replace('void main() {', 'varying vec2 vU; void main() { vU = uv;'), fragmentShader: 'varying vec3 vW, vN, vL; varying vec2 vU; uniform sampler2D map; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n; float l = .32 + .4 * max(0., dot(n, normalize(vec3(.3, .9, .3)))) + .5 * pow(max(0., dot(n, normalize(v + vec3(.2, .9, .1)))), 24.); gl_FragColor = vec4(texture2D(map, vU).rgb * l * 1.25, 1.); }' });
  const G = new THREE.Group(); G.add(new THREE.Mesh(face(1), m), new THREE.Mesh(face(-1), m)); G.children.forEach(o => o.frustumCulled = false); G.matrixAutoUpdate = false; G.visible = false; G.shape = BAG; return G;
}
