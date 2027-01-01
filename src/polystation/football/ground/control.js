// The ring under the man you steer. It pops when control changes hands, points the way he faces, fills and tightens while a kick is charged, and shakes when it is nearly full.
import * as THREE from 'three';
import { OVER, white, quiet, clamp } from './paint.js';

const HALF = 1.5;                         // m, half the size of the patch it is drawn on
const POP = .28, FROM = 1.25;             // s of the pop; how much larger it starts
const EDGE = .8;                          // power from which it shakes
export function makeControl(rings) {
  const g = new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), u = { sun: { value: 1 }, look: { value: new THREE.Vector4(0, 0, 1, 0) }, t: { value: 0 } }; // look: solid, power, size, which way he faces
  const m = new THREE.ShaderMaterial({ ...OVER, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, uniforms: u,
    vertexShader: `varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float sun, t; uniform vec4 look; varying vec2 p;
      float band(float r, float at, float wide, float px) { return 1. - smoothstep(wide - px * .5, wide + px, abs(r - at)); }
      void main() { vec2 q = p / look.z; float c = cos(look.w), s = sin(look.w); q = vec2(q.x * c + q.y * s, -q.x * s + q.y * c); // his front is +x
        float r = length(q), px = fwidth(r) + .001, k = look.y, on = step(.001, k), full = smoothstep(${EDGE.toFixed(2)}, 1., k);
        float base = mix(.55, .47, k), a = band(r, base, .026, px), dark = band(r, base, .075, px) * .4;
        float turn = abs(atan(q.y, -q.x)) / 3.14159, at = mix(.98, .68, k), track = band(r, at, .08, px) * on, fill = track * step(turn, k); // fills from behind him round both sides to the front
        vec2 f = q - vec2(.86, 0.); float tip = (1. - on) * (1. - smoothstep(-px, px, max(abs(f.y) * 1.1 + f.x * .75 - .1, -f.x - .07)));
        vec3 violet = vec3(.4, .28, 1.), col = vec3(1.); float o = max(a, tip); col = mix(col, mix(violet, vec3(1.), full * .85), fill); o = max(o, fill); float shade = max(dark, track * .45) * (1. - o); // dark round it, so that it reads on sunny grass too
        float all = o + shade; if (all < .004) discard; gl_FragColor = vec4(col * sun * o / all, all * look.x * .95); }` }); m.name = 'football-control';
  const mesh = new THREE.Mesh(g, m); mesh.name = 'control'; mesh.renderOrder = 3; mesh.visible = false; let who = -1, since = 9;
  return {
    mesh,
    /** state: the match, or null for no ring at all. */
    update(dt, state, night) {
      const p = state?.players[state.controlled], live = !!p && (state.phase === 'play' || state.phase === 'golden' || state.phase === 'kickoff'); mesh.visible = live; if (!live) { who = -1; return; }
      if (p.id !== who) { if (who >= 0) rings.shock(p.x, 0, p.z, 0, .4, 1.5, .3, .55, .8); who = p.id; since = 0; } since += dt; u.t.value += dt;
      const power = state.charge ? Math.max(.02, state.charge.power) : 0, k = clamp(since / POP), shake = quiet.matches ? 0 : clamp((power - EDGE) / (1 - EDGE)) * .035;
      u.sun.value = white(night); u.look.value.set(.95, power, 1 + FROM * Math.exp(-k * 5) * Math.cos(k * 7), p.yaw); mesh.position.set(p.x + Math.sin(u.t.value * 97) * shake, .018, p.z + Math.cos(u.t.value * 121) * shake);
    },
  };
}
