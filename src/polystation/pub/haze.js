// How the picture changes as the pints go down: one more pass after the finish, and only when there is something to show.
// Genius: dark, heavy edges, slow trails. Pub Club Pilsner: golden and glowing. London Ride: stars on the lights. Polygamy: a slight purple haze and two of everything, then three.
import * as THREE from 'three';
import { damp, clamp } from '../../data.js';
import { rise } from './drunk.js';
const still = matchMedia('(prefers-reduced-motion: reduce)'), KINDS = ['genius', 'pilsner', 'ride', 'polygamy'];
// at pints:      0  1     3     5     6     8     11
const DEEP = [0, .14, .50, .76, .87, .95, 1], // colour and edges
  SWIM = [0, 0, .0024, .0042, .0058, .0092, .0145], // how far straight lines bend, in picture heights
  SOFT = [0, 0, .14, .52, .60, .76, .9], // how much of the picture is out of focus
  WIDE = [0, 0, .7, 1.5, 1.8, 2.5, 3.2], // and how far, in halvings at 1440 lines
  TWO = [0, 0, 0, .003, .016, .024, .035], // half the gap between the two pictures
  POLY = [0, .002, .011, .017, .021, .029, .041], THREE_ = [0, 0, 0, .15, .8, 1, 1], // the same for Polygamy, and its third picture
  SLOW = [0, .16, .42, .58, .66, .76, .86], // Genius: how much of the last second stays
  LIDS = [0, 0, 0, 0, .12, .5, .85];
/** A pass over the whole picture. types: its uniforms, as { float: 'a b' }. */
const pass = (types, main, o) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: Object.fromEntries(Object.values(types).join(' ').split(' ').map(n => [n, { value: null }])), vertexShader: 'varying vec2 u; void main() { u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 u; ${Object.entries(types).map(([t, n]) => `uniform ${t} ${n.replaceAll(' ', ', ')};`).join(' ')}\nfloat lu(vec3 c) { return dot(c, vec3(.3, .59, .11)); }\n${main}`, ...o });
const put = (m, v) => { for (const k in v) m.uniforms[k].value = v[k]; return m; };
export class Haze {
  /** g = { finish, camera } */
  constructor(g, drunk) {
    this.g = g; this.drunk = drunk; this.tip = 0; /* blackout: 0 as normal, 1 the view rolled right over and black. Anybody may animate it, drunk or sober */ this.on = this.hide = false; /* hide: the city map is always sober */ this.level = this.t = this.lid = this.dt = 0; this.blink = 6; this.w = new THREE.Vector4(); this.eye = new THREE.Vector3(); this.e = new THREE.Vector2(); g.finish.haze = this;
    // the last moments of the picture at half size, laid over each other; its smaller copies are the blur
    this.mOld = pass({ sampler2D: 't', float: 'k' }, 'void main() { gl_FragColor = vec4(texture2D(t, u).rgb, k); }', { transparent: true });
    // stars, in two small steps: find the points of light (brighter than everything a little way off, so sky, walls, signs and handlebars have none), then draw each out along three lines
    this.mDot = pass({ sampler2D: 't tE', float: 'ex ao', vec2: 'e' }, `void main() { vec3 c = texture2D(t, u).rgb; float x = ao > .5 ? ex * texture2D(tE, vec2(.5)).r : ex, l = lu(c), m = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .2; m = max(m, lu(texture2D(t, u + vec2(cos(a), sin(a)) * e).rgb)); } gl_FragColor = vec4(c / (l + .001) * max(0., l - m * 1.3) * x * smoothstep(.35, 1.2, l * x), 1.); }`);
    this.mStar = pass({ sampler2D: 't', float: 'turn far', vec2: 'e' }, `void main() { vec3 s = vec3(0.); for (int a = 0; a < 3; a++) { float q = turn + float(a) * 1.0471976, big = a == 0 ? 1. : .62; vec2 d = vec2(cos(q), sin(q)) * e * far; for (int i = -15; i <= 15; i++) { float n = abs(float(i)); s += texture2D(t, u + d * float(i) * (1. + n * .05)).rgb * exp(-n * .15 / big) * big; } } gl_FragColor = vec4(s * .5, 1.); }`);
    this.mHaze = pass({ sampler2D: 't old tB tS tE', float: 'ex ao T asp deep swim soft lod lid tip', vec2: 'px', vec3: 'share', vec4: 'kind d' }, `vec3 over(vec3 a, vec3 b) { return 1. - (1. - a) * (1. - clamp(b, 0., 1.)); } vec3 punch(vec3 c, float k) { return mix(c, c * c * (3. - 2. * c), k * deep); }
      vec3 see(vec2 q, float m) { vec3 c = texture2D(t, q).rgb, s = vec3(0.); if (m < .004) return c; vec2 o = px * exp2(lod) * .75 * vec2(.38, .92); for (int i = 0; i < 4; i++) { s += textureLod(old, q + o, lod).rgb; o = vec2(-o.y, o.x); } return mix(c, s * .25, m); }
      void main() { vec2 p = u - .5; float r = length(p) * 2., rim = smoothstep(.15, 1.15, r);
        // the room swims: long slow bends, a little stronger away from where you look
        vec2 q = p * (1. - swim * 3.2) + vec2((sin(p.y * 5.1 + T * .92) + .45 * sin(p.y * 10.3 - T * 1.27 + p.x * 4.)) / asp, sin(p.x * 4.3 + T * .71) + .45 * sin(p.x * 9.1 + T * 1.09 - p.y * 5.)) * swim * (.55 + .75 * rim) + .5;
        float m = soft * mix(.72, 1., rim); vec3 c = see(q + d.xy, m);
        if (share.y > 0.) { float k = kind.w * deep; vec3 b = see(q - d.xy, m) * mix(vec3(1.), vec3(.88, .98, 1.12), k); c *= mix(vec3(1.), vec3(1.10, .98, .97), k); vec3 e = share.z > 0. ? see(q + d.zw, m) : c, s = min(vec3(1.), share * 1.75); c = mix(c * share.x + b * share.y + e * share.z, max(c * s.x, max(b * s.y, e * s.z)), .55 * min(1., share.y * 2.5)); }
        float l = lu(c), n = 1. - rim * .4 * deep; vec3 g = texture2D(tB, q).rgb * (ao > .5 ? ex * texture2D(tE, vec2(.5)).r : ex), to = vec3(0.), a; g /= 1. + g; float gl = lu(g);
        if (kind.x > 0.) { float e = smoothstep(.5, 1.38, r + .05 * sin(atan(p.y, p.x) * 3. + T * .5) + .04 * sin(T * .8)); a = mix(c, vec3(l), .42 * deep); a = mix(a, a * a * (1.9 - .9 * a), .42 * deep); a *= mix(vec3(1.), mix(vec3(.92, .74, .58), vec3(1.16, 1.07, .92), smoothstep(.05, .6, l)), deep); to += a * (1. - e * deep * .95) * kind.x; }
        if (kind.y > 0.) { a = punch(mix(c, c * mix(vec3(1.02, .99, .96), vec3(1.15, .99, .74), smoothstep(.05, .5, l)), deep), .28); a = over(a, vec3(1., .72, .32) * (.75 * smoothstep(.34, .92, gl) + .10 * gl) * deep); to += over(a, vec3(1., .66, .20) * rim * rim * (.03 + .5 * gl) * deep) * kind.y; }
        if (kind.z > 0.) { a = punch(c, .3) * mix(vec3(1.), vec3(.95, 1., 1.07), deep); a = over(a, (1. - exp(-texture2D(tS, q + d.xy * .5).rgb * 1.6)) * (.35 + .9 * deep)); to += over(a, g * g * vec3(.8, .92, 1.1) * .35 * deep) * n * kind.z; }
        if (kind.w > 0.) { float k = sqrt(deep); a = punch(mix(c, c * vec3(1.05, .92, 1.16), k), .22); to += over(a, vec3(.40, .24, .72) * (.045 + .10 * rim + .22 * gl) * k) * n * kind.w; } // a thin violet mist, thicker round the lights and the edges
        c = mix(c, to, min(1., dot(kind, vec4(1.))));
        // eyelids, then the long way down
        float shut = max(lid, smoothstep(.1, .85, tip)); if (shut > 0.) c *= 1. - smoothstep(1.35 - shut * 1.75, 1.75 - shut * 1.75, abs(p.y * 2.) + p.x * p.x * .7); c *= 1. - smoothstep(.55, .97, tip);
        gl_FragColor = vec4(clamp(c + (fract(sin(dot(gl_FragCoord.xy + fract(T) * 61., vec2(12.9898, 78.233))) * 43758.5) - .5) / 255., 0., 1.), 1.); }`);
    // every shader once, at the size of a stamp, behind the loading screen
    this.w.setScalar(.25); this.set(); this.open({ size: { x: 8, y: 8 } }); this.close(g.finish, 1); this.w.setScalar(0);
  }
  /** At once, without the slow change: after a blackout, and for the tests. */
  snap() { this.level = this.drunk.level; this.aim(1e3); this.fresh = true; this.set(); }
  /** The look turns into that of the latest pint. */
  aim(dt) { const k = KINDS.indexOf(this.drunk.kind), a = this.w; if (k < 0) return; const to = new THREE.Vector4(0, 0, 0, 0).setComponent(k, 1); if (!a.length() || a.lerp(to, 1 - Math.exp(-1.5 * dt)).dot(to) > .997) a.copy(to); }
  update(dt) {
    const L = this.drunk.level, tip = this.tip; if (!L && !this.level && !tip) { if (this.on) { this.on = false; this.lid = 0; this.w.setScalar(0); } return; }
    this.on = true; this.dt = dt; this.t += dt; this.level = tip > .97 ? L : damp(this.level, L, L > this.level ? .9 : 1.6, dt); if (!L && this.level < .004) this.level = 0; this.aim(dt);
    // heavy eyes: a slow blink now and then
    if ((this.blink -= dt) < -.9) this.blink = 5 + Math.random() * 6; this.lid = still.matches || this.blink > 0 ? 0 : Math.sin(-this.blink / .9 * Math.PI) * rise(this.level, LIDS); this.set();
  }
  set() {
    const L = this.level, m = still.matches ? .3 : 1, w = this.w, t = this.t, { x, y } = this.g.finish.size, asp = x / Math.max(1, y), V = THREE.Vector4;
    // focus comes and goes; Genius holds on to the last second
    const far = .8 + .2 * Math.sin(t * .53) * Math.sin(t * .23 + 1); this.keep = w.x * rise(L, SLOW) * m;
    // the two pictures drift apart and nearly meet again
    const gap = (rise(L, TWO) * (1 - w.w) + rise(L, POLY) * w.w) * m * (.72 + .28 * Math.sin(t * .67)), a = .16 * Math.sin(t * .41), b = t * .19 + 1.2, two = clamp(gap / .006, 0, 1), s2 = two * (.40 + .08 * w.w), s3 = rise(L, THREE_) * w.w * two * .27;
    put(this.mHaze, { T: t, asp, kind: w, deep: rise(L, DEEP), swim: rise(L, SWIM) * m, lid: this.lid, tip: this.tip, soft: clamp(Math.max(rise(L, SOFT) * far, this.keep) + this.tip * .8, 0, .96), lod: Math.max(0, rise(L, WIDE) * far + this.tip * 3 + Math.log2(y / 1440)),
      d: new V(Math.cos(a) * gap / asp, Math.sin(a) * gap, Math.sin(b) * gap * .5 / asp, (1.25 + .3 * Math.cos(b)) * gap), share: new THREE.Vector3((1 - s2) * (1 - s3), s2 * (1 - s3), s3) });
  }
  /** The finish draws into this instead of the screen. The pictures get their full size as the first glass goes down, so that no ride pays for it. */
  open({ size: { x: w, y: h } }) {
    const make = (type, o) => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, ...o }), H = THREE.HalfFloatType; if (!this.src) { this.src = make(THREE.UnsignedByteType); this.old = make(H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.star = make(H); this.dots = make(H); }
    if (this.src.width !== w || this.src.height !== h) { this.src.setSize(w, h); this.old.setSize(w >> 1, h >> 1); this.star.setSize(w >> 2, h >> 2); this.dots.setSize(w >> 2, h >> 2); this.fresh = true; } return this.src;
  }
  close(F, ex) {
    const c = this.g.camera.position, y = F.size.y / 1440, light = { tE: F.eye[0].texture, ex: F.ao ? ex : ex * 1.25, ao: +F.ao }, t = this.src.texture; if (this.eye.distanceToSquared(c) > 6) this.fresh = true; this.eye.copy(c); // a jump, not a move: nothing trails across a cut
    F.draw(put(this.mOld, { t, k: this.fresh ? 1 : 1 - Math.exp(-this.dt * 34 / (1 + this.keep * 13)) }), this.old); this.fresh = false;
    if (this.w.z > 0) { const { width: W, height: H } = this.dots, ring = Math.max(2.5, 9 * y); F.draw(put(this.mDot, { ...light, t: F.dn[1].texture, e: this.e.set(ring / W, ring / H) }), this.dots); F.draw(put(this.mStar, { t: this.dots.texture, e: this.e.set(1 / W, 1 / H), turn: .26 + Math.sin(this.t * .21) * .12, far: (.8 + .8 * rise(this.level, DEEP)) * Math.max(.6, y) }), this.star); }
    F.draw(put(this.mHaze, { ...light, t, old: this.old.texture, tB: F.up[0].texture, tS: this.star.texture, px: this.e.set(2 / F.size.x, 2 / F.size.y) }), null);
  }
}
