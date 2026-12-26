// Sky, sun, clouds, haze and rain. How light falls on things is in src/light/chunks.js, the finishing pass in src/light/finish.js; docs/LIGHT.md explains them. The clouds are photographs (public/data/sky-*.webp), with a drawn sky until they arrive.
import * as THREE from 'three';
import { U, lerp, clamp, project, hash } from './data.js';
import { L, HAZE } from './light/chunks.js';
import { Town, FarShade, RES } from './light/town.js';
import { Finish, LOOK } from './light/finish.js';
import { Beams } from './light/beams.js';
import { Rain } from './light/rain.js';
export { Finish };

// az is measured clockwise from north, like a compass. si: sun, amb: skylight, exp: exposure, fog: haze per metre, pg: brightness of the photograph, eg: how strongly it lights the town. src/now.js mixes these for the real hour, and adds pic: whose photograph, turn: where in it the sun stands, disc: how much of the sun or moon is up
// look: con film contrast, sat colour, cool blue in the shade, warm in the light, bloom glow, key how bright the eye wants the street
export const TIMES = {
  morning: { name: 'Morning', az: 118, el: 24, sun: 0xffedd6, si: 9.6, zen: 0x4a7fb8, hor: 0xc9d7df, glow: 0xffe3bf, amb: .95, exp: 1.62, cloud: .47, night: 0, fog: .00042, pg: 1, eg: 1, look: { con: 1.68, sat: 1.15, cool: 1.1, warm: .9, bloom: .03, key: .45 } },
  noon: { name: 'Midday', az: 196, el: 44, sun: 0xfff7ee, si: 9.8, zen: 0x3a73b4, hor: 0xc3d5e2, glow: 0xfff3dd, amb: .95, exp: 1.2, cloud: .5, night: 0, fog: .0003, pg: 1, eg: .9, look: { con: 1.6, sat: 1.16, cool: .9, warm: .45, bloom: .026, key: .34 } },
  golden: { name: 'Golden hour', az: 248, el: 12, sun: 0xffc07c, si: 9.6, zen: 0x4a6f9f, hor: 0xe6cdb2, glow: 0xffbe7c, amb: .9, exp: 1.55, cloud: .45, night: .12, fog: .0007, pg: [1, .97, 1.04], eg: .95, look: { con: 1.75, sat: 1.14, cool: 1.9, warm: 1.1, bloom: .05, key: .4 } },
  night: { name: 'Night', az: 140, el: 38, sun: 0x8fa6d8, si: .3, zen: 0x080d1c, hor: 0x2b2b3a, glow: 0x4a4458, amb: .85, exp: 1.72, cloud: .5, night: 1, fog: .0007, pg: .075, eg: .42, look: { con: 1.74, sat: 1.1, cool: 1.1, warm: .1, bloom: .12, key: .18 } },
};

// Fetches one photographed sky. Each covers the upper half, sun in the middle, with a small overlap at both ends.
const PAD = 16 / 4096, VEIL = .85; // VEIL: how grey it is once no sun comes through, as under a closed cloud: no disc, no shadows, no glare on a wet road
async function picture(id) {
  const r = await fetch(`./data/sky-${id}.webp`); if (!r.ok) throw new Error('sky ' + r.status); const b = await r.blob(); let im;
  try { im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { im = new Image(); im.src = URL.createObjectURL(b); await im.decode(); URL.revokeObjectURL(im.src); }
  const t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
}

/** What the sun draws: the box of its shadow map. A shape can ask `f === SUN` in intersectsFrustum(f) to tell the sun's pass from the camera's. */
export let SUN;

/** The houses of several packs within bounds, read like one pack. */
function together(packs, [x0, z0, x1, z1]) {
  const K = ['h', 'mh', 'rh', 'mat', 'col', 'use'], out = Object.fromEntries(K.map(k => [k, []])), L = [], rings = [0];
  for (const P of packs) { const ring = P.lines('ring'), rs = P.get('rings'), A = K.map(k => P.get(k)); for (let i = 0; i < rs.length - 1; i++) { const p = ring.of(rs[i]); if (p[0] < x0 || p[0] > x1 || p[1] < z0 || p[1] > z1) continue; for (let q = rs[i]; q < rs[i + 1]; q++) L.push(ring.of(q)); rings.push(L.length); K.forEach((k, j) => out[k].push(A[j][i])); } }
  out.rings = rings; return { get: k => out[k], lines: () => ({ n: L.length, of: i => L[i] }) };
}

export class Sky {
  constructor(renderer, scene, noise) {
    this.r = renderer; this.scene = scene; this.wet = 0; this.wetTo = 0;
    this.u = { lGlow: L.lGlow, zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, dir: { value: new THREE.Vector3(0, 1, 0) }, cov: { value: .5 }, grey: { value: 0 }, env: { value: 0 }, night: U.uNight, t: U.uTime, tN: { value: noise }, tP: { value: noise }, pic: { value: 0 }, turn: { value: 0 }, pg: { value: new THREE.Vector3(1, 1, 1) }, old: { value: 0 }, tO: { value: noise }, turnO: { value: 0 }, pgO: { value: new THREE.Vector3(1, 1, 1) }, eg: { value: 1 }, haze: { value: new THREE.Color() } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 zen, hor, glow, sunC, dir; uniform float cov, grey, night, t, env, pic, turn, eg, old, turnO; uniform vec3 pg, pgO, haze; uniform vec4 lGlow; uniform sampler2D tN, tP, tO; ${HAZE}
      float cl(vec2 p) { return texture2D(tN, p).r * .55 + texture2D(tN, p * 2.7 + .3).g * .28 + texture2D(tN, p * 7.1).r * .12 + texture2D(tN, p * 19.).a * .05; }
      vec3 photo(sampler2D tP, float turn, vec3 pg, vec3 v, float s) { // clouds sway a little with the wind, but never next to the sun
        v = normalize(v + vec3(.8, 0., .6) * .07 * sin(t * .009) * (v.y + .04) * (1. - smoothstep(.8, .985, s))); vec2 q = vec2(fract((atan(v.x, -v.z) - turn) / 6.2831853 + .5) * ${(1 - 2 * PAD).toFixed(7)} + ${PAD.toFixed(7)}, clamp(1. - asin(clamp(v.y, 0., 1.)) / 1.5707963, .0005, .9995));
        vec3 p = texture2D(tP, q).rgb + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; return p * p * 1.8 * pg; }
      vec3 drawn(vec3 v, float y, float s) { vec3 c = mix(hor, zen, 1. - exp(-y * 3.6)); c += glow * (pow(s, 6.) * .22 + pow(s, 48.) * .4) * (1. - grey * .8) * (1. - night * .6);
        c += sunC * smoothstep(.99965, .9998, s) * 26. * max(1. - grey / ${VEIL}, 0.) * (1. - night * .75);
        if (night > .7) { vec3 g = floor(v * 260.); float st = fract(sin(dot(g, vec3(12.98, 78.23, 37.7))) * 43758.5); c += vec3(.8, .85, 1.) * step(.9988, st) * smoothstep(.7, 1., night) * .35 * y; }
        if (v.y > .012) { vec2 p = v.xz / (v.y + .11) * .062 + t * .00016; float n = cl(p), k = mix(cov, .3, grey), a = smoothstep(k, k + .17, n), n2 = cl(p + dir.xz * .012), sh = clamp((n - n2) * 6. + .62, 0., 1.); vec3 lit = mix(mix(hor, zen, .3) * .82, sunC * .62 + hor * .42, sh); lit = mix(lit, vec3(dot(hor, vec3(.33))) * mix(.62, .96, sh), grey); lit += glow * pow(s, 5.) * .3 * (1. - a * .6); lit *= mix(1., .55, night); c = mix(c, lit, a * smoothstep(.012, .13, v.y) * .95); } return c; }
      void main() { vec3 v = normalize(d), c = vec3(0.); float y = max(v.y, 0.), s = max(dot(v, dir), 0.); if (pic < 1.) c = drawn(v, y, s);
        if (pic > 0.) { vec3 p = photo(tP, turn, pg, v, s), m = pg; if (old > 0.) { p = mix(p, photo(tO, turnO, pgO, v, s), old); m = mix(pg, pgO, old); } float q = length(v - dir), k = max(1. - grey / ${VEIL}, 0.) * (1. - night * .75);
          if (night > .7) { vec3 g = floor(v * 260.); float st = fract(sin(dot(g, vec3(12.98, 78.23, 37.7))) * 43758.5); p += vec3(.8, .85, 1.) * step(.9988, st) * smoothstep(.7, 1., night) * .3 * y * (1. - smoothstep(.3, .46, dot(p / m, vec3(.3, .59, .11)))); }
          if (env > .5) p *= eg; else { float b = dot(p / m, vec3(.3, .59, .11)), up = 1. - night, low = 1. - smoothstep(.15, .55, dir.y); p = mix(p, m * 1.1, grey * .5 * up) * (1. + .35 * grey * up); // the small file could not hold how bright a sunlit cloud is; air near the ground is pale
            p *= mix(1., 1.2 + 1.5 * (1. - .45 * low) * smoothstep(.3, 1.25, b) * (1. - grey), up); p = mix(p, vec3(dot(p, vec3(.3, .59, .11))) * mix(vec3(1., 1.02, 1.05), hor / dot(hor, vec3(.3, .59, .11)), .7) * 1.25, up * (.42 * exp(-y * 5.) + .1) * (1. - .5 * low)); p = mix(p, mix(vec3(1.), glow, .45) * 1.7, up * (1. - grey) * (.5 * pow(s, 7.) + .12 * pow(s, 2.)) * (1. - .75 * low)); p += sunC * k * (smoothstep(.0088, .0068, q) * 26. + (exp(-q * 60.) * 7. * up + exp(-q * 85.) * 1.6 * night + exp(-q * 13.) * mix(1.1, .45, night) + exp(-q * 4.) * .16 * up) * (1. - night * .7)); }
          c = mix(c, p, pic); } if (env < .5) c = mix(c, hazeAt(v, haze, dir, lGlow), exp(-y * 16.)); else c = mix(c, haze, exp(-y * 20.));
        if (v.y < 0.) c = haze; if (env > .5) { float l = dot(c, vec3(.3, .59, .11)); c = mix(c, vec3(l) * vec3(1.04, 1., .95), mix(.5, .28, pic)); if (v.y < 0.) c = mix(c, vec3(dot(hor, vec3(.33))) * vec3(.34, .31, .27) * mix(1., .6, night), smoothstep(0., -.25, v.y)); } gl_FragColor = vec4(c, 1.); }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const sh = this.sun.shadow; sh.mapSize.set(4096, 4096); sh.camera.near = 1; sh.camera.far = 900; sh.bias = -.00018; sh.normalBias = .035; sh.radius = 2.2; SUN = sh.getFrustum(); scene.add(this.sun, this.sun.target); this.half = 0; this.setReach(82);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x665f55, .3); scene.add(this.hemi); scene.fog = new THREE.FogExp2(0xffffff, .0005);
    this.pm = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envDome = new THREE.Mesh(this.dome.geometry, this.dome.material); this.envDome.frustumCulled = false; this.envScene.add(this.envDome);
    this.rain = new Rain(); scene.add(this.rain); this.beams = new Beams(scene); this.pics = new Map(); this.set('morning', 0); this.live = true;
  }
  setReach(h) { if (h === this.half) return; this.half = h; const c = this.sun.shadow.camera; c.left = c.bottom = -h; c.right = c.top = h; c.updateProjectionMatrix(); }
  /** Makes the town's light map; call once, when buildings, lamps and trees are known. */
  raise(pack, bounds, lamps, trees, streets) { this.town = new Town(this.r, pack, bounds, lamps, trees, [streets]); if (this.town.walls) this.far = new FarShade(this.r, this.town); this.town.sun(this.dir, true); this.towns = [{ town: this.town, far: this.far, boxes: [] }]; this.scene.add(this.halo = this.halos(lamps)); this.halo.visible = this.t.night > .5; }
  /** The light map of another piece of the map. packs: the buildings of all pieces that reach into its bounds, so that near the border both maps show the same. lamps, trees, streets: of all pieces too, for the light that crosses the border; its own lamps begin at `from`. */
  *apart(packs, bounds, boxes, lamps, trees, streets, from) { const dir = this.dir, town = new Town(this.r, together(packs, bounds), bounds, lamps, trees, streets, true); try { yield* town.steps(); town.sun(dir); while (town.job !== null) { town.tick(); yield town.job % 3 === 0; } return { town, far: town.walls ? new FarShade(this.r, town) : null, boxes, dir, halo: this.halos(lamps, from) }; } catch (e) { town.dispose(); throw e; } }
  /** It is part of the city from now on. If the sun has moved since, its light is worked out again like that of the others. */
  widen(q) { if (!q.dir.equals(this.dir)) q.town.sun(this.dir); this.towns.push(q); this.halo.add(q.halo); }
  /** Which light map to use: that of the piece the camera is in, and 200 m before it already, wherever its map reaches as far. The map of a later piece knows the lamps and houses on both sides of the border, the older one only its own: changed at the border itself, the street ahead would light up or go dark.
   * The sun may just have moved. Then the map in use stays until the other one is ready, a slice a frame: whoever crosses the border sees one change, not one back and one forth. After a jump to where the map in use does not reach, the other one is finished at once. True if it has worked on a map. */
  pick(x, z) {
    const L = this.towns; if (!L || L.length < 2) return false; const M = 200, by = (b, m) => x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m, on = (t, m) => by([t.x0, t.z0, t.x0 + t.W * RES, t.z0 + t.H * RES], m), q = L.findLast(({ boxes, town: t }) => boxes.some(b => by(b, M)) && (boxes.some(b => by(b, 0)) || on(t, -M))) || L[0]; if (q.town === this.town) return false;
    const late = q.town.job !== null; if (late) { do q.town.tick(); while (q.town.job !== null && !on(this.town, 0)); if (q.town.job !== null) return true; }
    this.town = q.town; this.far = q.far; q.town.use(); if (q.far) q.far.at = null; return late;
  }
  /** key: one of TIMES, or a record like them (src/now.js). wet: the ground. grey: the clouds; rain: how hard it falls; see: how many metres one can see in fog. Plain rain is all three at once. soft: London's own sky moves on by itself, so nothing may jump: everything goes there in a few seconds. */
  set(key, wet = this.wetTo, { grey = wet, rain = wet, see = 0, wind = 1, soft = false } = {}) {
    const u = this.u; let from = soft && this.hung && { v: this.values(), dir: u.dir.value.clone(), si: this.sun.intensity, t: u.tP.value, turn: u.turn.value, pg: u.pg.value.clone(), grey: this.grey, wet: this.wet }; this.end();
    const t = typeof key === 'string' ? TIMES[key] : key; key = t.key || key; this.key = key; this.t = t; this.wetTo = wet; this.wet = wet; this.grey = grey; this.pour = rain; this.rain.much(rain); U.uWet.value = wet; U.uRain.value = rain; U.uWind.value = wind; U.uNight.value = t.night; U.uDay.value = 1 - t.night;
    const az = t.az * Math.PI / 180, el = t.el * Math.PI / 180, previous = this.dir; this.dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); this.u.dir.value.copy(this.dir);
    // The weather changes the light's strength. Only a new angle changes the shade map.
    if (!previous?.equals(this.dir)) { this.sun.shadow.needsUpdate = true; for (const q of this.towns || []) q.town.sun(this.dir); }
    const g = c => { const q = new THREE.Color(c), l = q.r * .3 + q.g * .59 + q.b * .11; return q.lerp(new THREE.Color(l, l * 1.01, l * 1.04), grey * .85); };
    this.u.zen.value.copy(g(t.zen)).lerp(g(t.hor), grey * .55).multiplyScalar(lerp(1, .72, grey)); this.u.hor.value.copy(g(t.hor)).multiplyScalar(lerp(1, .74, grey)); this.u.glow.value.set(t.glow); this.u.sunC.value.set(t.sun).multiplyScalar(t.disc ?? 1); this.u.cov.value = t.cloud; this.u.grey.value = grey;
    this.sun.color.set(t.sun); this.sun.intensity = t.si * lerp(1, 5e-4, Math.min(grey / VEIL, 1)); /* clouds never make it nought: src/horizon.js divides by it */ if (from && Math.max(from.si, this.sun.intensity) > .01 && from.dir.dot(this.dir) < .9986) { from = null; while (this.town && this.town.job !== null) this.town.tick(); } /* over 3 degrees, as after hours in a hidden tab: the light maps do not swing, so neither may a sun that throws shadows, and the map in sight is there at once */ this.hemi.color.copy(this.u.zen.value).lerp(this.u.hor.value, .5); this.hemi.color.lerp(new THREE.Color(1, 1, 1).multiplyScalar(.7), .6 * clamp(1 - t.night * 8.4, 0, 1)); this.hemi.intensity = t.night > .5 ? .3 : .12; this.scene.fog.color.copy(this.u.hor.value).lerp(this.u.zen.value, .12); this.fog = Math.max(t.fog * lerp(1, 2, grey), see ? 1.98 / see : 0); /* at that distance two hundredths of the light come through */ this.scene.environmentIntensity = t.amb * lerp(1, 1.32, grey); this.exposure = t.exp * lerp(1, 1.6, grey * (1 - t.night));
    this.u.haze.value.copy(this.scene.fog.color); const dry = 1 - grey * .92, gl = L.lGlow.value, sc = this.sun.color, si = this.sun.intensity; L.lSun.value.set(this.dir.x, this.dir.y, this.dir.z, t.night > .5 ? 0 : si); L.lSunC.value.set(sc.r, sc.g, sc.b).multiplyScalar(si); gl.set(this.u.glow.value.r, this.u.glow.value.g, this.u.glow.value.b, 0).multiplyScalar(dry * lerp(.75, .1, t.night)); L.lAir.value.set(90, t.night, wet, 0); L.lSh.value.z = t.night > .3 ? 8 : 0; Object.assign(LOOK, t.look); if (grey > .5) { LOOK.sat *= .92; LOOK.warm *= .4; LOOK.bloom *= 1.25; } this.tint();
    this.rain.visible = rain > .1; if (this.halo) this.halo.visible = t.night > .5; this.id = grey > .5 ? 'rain' : t.pic || key; this.u.turn.value = t.turn === undefined ? az : t.turn * Math.PI / 180; this.u.eg.value = t.eg / (grey > .5 ? lerp(1, .9, t.night) : 1); if (grey > .5) this.u.pg.value.setFromColor(this.u.hor.value).multiplyScalar(lerp(1.15, 2.4, t.night)); else this.u.pg.value.set(...(Array.isArray(t.pg) ? t.pg : [t.pg, t.pg, t.pg]));
    const p = this.pics.get(this.id); if (p?.isTexture) { this.hang(p, 1, !from); if (from) this.leave(from, p); } else { this.u.pic.value = this.show = this.at = 0; this.light(); if (this.live) this.load(); }
  }
  /** Whatever can go from one sky to the next without a jump: pairs of a thing and the name of its number. */
  values() {
    const u = this.u, c = ['r', 'g', 'b'], A = this.all ??= [[u.zen.value, c], [u.hor.value, c], [u.glow.value, c], [u.sunC.value, c], [u.haze.value, c], [u.dir.value, ['x', 'y', 'z']], [u.cov, ['value']], [u.grey, ['value']], [u.eg, ['value']], [u.pic, ['value']], [U.uWet, ['value']], [U.uRain, ['value']], [U.uNight, ['value']], [U.uDay, ['value']], [U.uWind, ['value']], [this.sun, ['intensity']], [this.sun.color, c], [this.hemi, ['intensity']], [this.hemi.color, c], [this.scene, ['environmentIntensity']], [this.scene.fog.color, c], [this, ['fog', 'exposure', 'grey', 'wet', 'pour']], [L.lSun.value, ['w']], [L.lSunC.value, ['x', 'y', 'z']], [L.lSky.value, ['x', 'y', 'z']], [L.lGlow.value, ['x', 'y', 'z']], [L.lAir.value, ['y', 'z']], [LOOK, ['con', 'sat', 'cool', 'warm', 'bloom', 'key']]].flatMap(([o, k]) => k.map(q => [o, q]));
    return A.map(([o, q]) => o[q]);
  }
  /** set() has arrived already; go back and walk there. The photograph on show fades into the next; so does one that would have to swing round, as when the moon takes over from the sun. */
  leave(from, p) {
    const u = this.u, d = Math.atan2(Math.sin(u.turn.value - from.turn), Math.cos(u.turn.value - from.turn)), fade = p !== from.t || Math.abs(d) > .2; if (fade) { u.tO.value = from.t; u.turnO.value = from.turn; u.pgO.value.copy(from.pg); }
    this.way = { a: from.v, b: this.values(), fade, turn: u.turn.value, d, pa: from.pg, pb: u.pg.value.clone(), lit: fade || from.grey !== this.grey || from.wet !== this.wet ? [.3, .6, 1] : [1] /* when the town's light is taken from the sky anew */ }; this.show = 0; this.step(0);
  }
  step(k) {
    const { a, b, fade, turn, d, pa, pb, lit } = this.way, u = this.u, A = this.all; for (let i = 0; i < A.length; i++) A[i][0][A[i][1]] = a[i] + (b[i] - a[i]) * k; const s = u.dir.value.normalize(), w = L.lSun.value; w.x = s.x; w.y = s.y; w.z = s.z; this.rain.much(this.pour); this.rain.visible = this.pour > .1;
    if (fade) u.old.value = 1 - k; else { u.turn.value = turn + d * (k - 1); u.pg.value.lerpVectors(pa, pb, k); } if (k >= lit[0]) { lit.shift(); this.light(); } if (k >= 1) this.end();
  }
  end() { this.way = null; this.u.old.value = 0; this.u.tO.value = this.u.tN.value; /* a photograph that is let go must not stay in a shader */ this.spare(); }
  load() { const id = this.id; this.asked = true; this.ready(id).then(t => { if (this.id === id && this.u.tP.value !== t) this.hang(t, 0); }, () => {}); }
  /** Fetches a photograph, once however many ask for it. */
  async ready(id) { const p = this.pics.get(id) || picture(id).then(t => { this.r.initTexture(t); this.pics.set(id, t); this.spare(); return t; }).catch(e => { this.pics.delete(id); throw e; }); this.pics.delete(id); this.pics.set(id, p); return p; }
  /** Two photographs stay: those on show, or the one on show and the one asked for last. The others go, also when they come late. */
  spare() { const L = [...this.pics].filter(([, q]) => q.isTexture), last = [...this.pics.keys()].pop(); let n = L.length; for (const [i, q] of L) if (n > 2 && i !== this.id && i !== last && q !== this.u.tP.value && q !== this.u.tO.value) { q.dispose(); q.image.close?.(); this.pics.delete(i); n--; } }
  hang(t, k, lit = true) { // light the town by the picture, then fade it in
    this.pics.delete(this.id); this.pics.set(this.id, t); this.spare();
    this.hung = true; this.u.tP.value = t; this.u.pic.value = 1; this.measure(t); this.tint(); if (lit) this.light(); this.u.pic.value = k; this.show = k; this.at = performance.now(); this.asked = true;
  }
  /** The sky's mean colour lights whatever cannot see the sky, after a bounce or two off the walls. */
  tint() { const m = this.mean?.[this.id] || [.42, .47, .52], p = this.u.pg.value, k = Math.PI * this.t.amb * .19; L.lSky.value.set(m[0] * p.x, m[1] * p.y, m[2] * p.z).multiplyScalar(k); }
  measure(t) { this.mean ??= {}; if (this.mean[this.id]) return; try { const c = new OffscreenCanvas(32, 16), g = c.getContext('2d'); g.drawImage(t.image, 0, 0, 32, 16); const d = g.getImageData(0, 0, 32, 16).data, s = [0, 0, 0]; let w = 0; for (let i = 0; i < 512; i++) { const e = (1 - ((i >> 5) + .5) / 16) * 1.5708, k = Math.sin(e) * Math.cos(e); w += k; for (let q = 0; q < 3; q++) s[q] += (d[i * 4 + q] / 255) ** 2 * 1.8 * k; } this.mean[this.id] = s.map(q => q / w); } catch { } }
  light() {
    const old = this.scene.environment; this.u.env.value = 1; const rt = this.pm.fromScene(this.envScene, .02, .1, 9000); this.u.env.value = 0; this.scene.environment = rt.texture; this.rt?.dispose(); this.rt = rt; if (old && old !== rt.texture) old.dispose?.();
  }
  /** The glow in the air round every street lamp, one draw for all; far lamps stay visible as points of light. */
  halos(lamps, from = 0) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const [tx, tz] = project(51.50775, -.12795), q = []; lamps.forEach((o, i) => { if (i < from || o.bare) return; const h = hash(i, 71); if (Math.hypot(o.x - tx, o.z - tz) > 95) q.push([o.x, 3.62, o.z, h]); else for (let k = 0; k < 3; k++) { const t = (o.yaw || 0) + k * 2.0944; q.push([o.x + Math.sin(t) * .84, 5.5, o.z - Math.cos(t) * .84, h * .55]); } }); const n = q.length, a = new Float32Array(n * 3), c = new Float32Array(n); q.forEach((o, i) => { a.set(o.slice(0, 3), i * 3); c[i] = o[3]; }); // the lamps of Trafalgar Square have three arms
    g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 3)); g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 1)); g.instanceCount = n;
    // alpha is a note to the finishing pass, so it is left alone
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { n: U.uNight, w: U.uWet }, vertexShader: 'attribute vec3 a; attribute float c; uniform float w; varying vec2 v; varying vec3 k; void main() { v = position.xy; k = c < .18 ? vec3(1., .42, .12) : c < .55 ? vec3(1., .6, .26) : vec3(1., .8, .56); vec4 p = viewMatrix * vec4(a, 1.); float d = -p.z; if (d < 1. || d > 600.) { gl_Position = vec4(0., 0., 2., 1.); return; } p.xyz *= 1. - .35 / d; float r = max(1.5 + w * .9, d * .014); p.xy += position.xy * r; k *= smoothstep(1.5, 7., d) * smoothstep(600., 350., d); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 v; varying vec3 k; uniform float n, w; void main() { float d = length(v); if (d > 1.) discard; float e = 1. - d; gl_FragColor = vec4(k * n * (exp(-d * d * 90.) * 2. + e * e * e * (.2 + w * .08)), 0.); }' }));
    m.frustumCulled = false; m.renderOrder = 12; return m;
  }
  follow(at, fx, fz, high = 0) { // keep the shadow box on the rider, snapped to its own texels
    if (!this.asked) this.load(); if (this.at && this.show < 1) { this.show = Math.min(1, (performance.now() - this.at) / (this.way ? 5000 : 900)); const k = this.show * this.show * (3 - 2 * this.show); if (this.way) this.step(k); else this.u.pic.value = k; }
    this.setReach(high > 60 ? 900 : high > 14 ? 260 : 82); const h = this.half, a = high > 14 ? 0 : h * .62, tx = at.x + fx * a, tz = at.z + fz * a, s = h * 2 / (this.res || 4096), d = this.u.dir.value; /* the sun as it moves; the wide maps go by this.dir, where it is going */ const r = new THREE.Vector3(0, 1, 0).cross(d).normalize(), u = new THREE.Vector3().crossVectors(d, r); const c = new THREE.Vector3(tx, 0, tz), cr = Math.round(c.dot(r) / s) * s, cu = Math.round(c.dot(u) / s) * s, cd = c.dot(d); c.copy(r).multiplyScalar(cr).addScaledVector(u, cu).addScaledVector(d, cd);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(d, h > 300 ? 800 : 420); const cam = this.sun.shadow.camera; const f = h > 300 ? 1900 : 900; if (cam.far !== f) { cam.far = f; cam.updateProjectionMatrix(); } if (high < 60) this.sun.shadow.autoUpdate = true; /* the horizon stops the shadow map high up, and starts it again only if a frame falls between 20 and 60 m: after a jump to the street all sun shadows stayed those of the air */
    this.sun.shadow.normalBias = h > 300 ? 1.3 : h > 100 ? .25 : .035; if (!this.pick(at.x, at.z)) (this.town?.job != null ? this : this.towns?.find(q => q.town.job !== null))?.town.tick(); /* first the one that is seen, or about to be */ this.beams.update(this.cars, at.x, at.z, this.t.night > .5 && high < 60); const q = this.res || 4096; if (high < 200 && q > 2500) this.far?.update(at.x + fx * 200, at.z + fz * 200, this.dir); L.lSh.value.x = .5 / h; L.lSh.value.y = 1 / (f - 1); L.lQ.value.set(q > 3500 ? 3 : 1, this.far && q > 2500 ? 1 : 0, q > 2500 ? 1 : 0, 1);
    this.scene.fog.density = high > 60 ? Math.max(this.fog * .45, .00021) : this.fog;
  }
}
