// Everything small that flies: dust, crumb, paper, sparks, streaks, smoke and glints. One pool, one draw: a piece is written once when it starts, and its whole flight is worked out in the shader.
import * as THREE from 'three';
import { OVER } from './paint.js';
import { quads } from './air.js';

const MAX = 3000;                         // pieces; the oldest make room
const EARLY = .02;                        // s: a piece starts this old, so that it already shows if time stops on the blow
export const DUST = 0, CRUMB = 1, PAPER = 2, SPARK = 3, STREAK = 4, SMOKE = 5, GLINT = 6;

const VERT = `
attribute vec4 from, go, hue; attribute vec2 how; // where and when; which way and how long; colour and kind; size in m and how solid
uniform float uT, uParty; uniform vec3 uBall, uMan;
varying vec2 v, nearBall, nearMan; varying vec4 c; varying float kind, own, front;
float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  v = position.xy; kind = hue.w; own = h(float(gl_InstanceID) + 1.); float t = uT - from.w, life = go.w, id = float(gl_InstanceID);
  if (t < 0. || t > life) { gl_Position = vec4(0., 0., 2., 1.); return; }
  float k = t / life, size = how.x; vec3 p = from.xyz; c = vec4(hue.rgb, how.y); vec4 q;
  if (kind < .5) { // dust: slows, swells and thins out
    p += go.xyz * (1. - exp(-3. * t)) / 3.; p.y = max(p.y, .02); size *= .5 + 1.7 * sqrt(k); c.a *= 1.7 * (1. - k) * (1. - k) * smoothstep(0., .06, k + .03);
    q = modelViewMatrix * vec4(p, 1.); q.xy += position.xy * size;
  } else if (kind < 1.5) { // crumb: falls and lies still
    p += go.xyz * t; p.y -= 4.9 * t * t; p.y = max(p.y, .015); c.a *= 1. - smoothstep(.7, 1., k);
    q = modelViewMatrix * vec4(p, 1.); q.xy += position.xy * max(size * .75, -q.z * .0016);
  } else if (kind < 2.5) { // paper: shot out, held by the air, then flutters down
    float drag = 1.9, away = (1. - exp(-drag * t)) / drag, fall = 1.15 + .5 * h(id); p += go.xyz * away; p.y -= fall * (t - away); p.xz += .16 * vec2(sin(t * 3.1 + id), cos(t * 2.7 + id * 1.7)) * min(t, 1.);
    bool down = p.y < .02; p.y = max(p.y, .02); float a = id * 2.4 + (down ? 0. : t * (4. + 5. * h(id + 3.))), b = down ? 1.5708 : id + t * (3. + 4. * h(id + 9.));
    vec2 s = position.xy * size * vec2(.68, 1.); vec3 e = vec3(s.x, s.y * cos(b), s.y * sin(b)); e.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * e.xz;
    c.a *= uParty * (1. - smoothstep(.8, 1., k)); c.rgb *= down ? .8 : .66 + .5 * abs(cos(b)); q = modelViewMatrix * vec4(p + e, 1.);
  } else if (kind < 4.5) { // spark and streak: a line along the way it flies
    bool spark = kind < 3.5; vec3 w = go.xyz; if (spark) { p += w * t; p.y -= 4.9 * t * t; w.y -= 9.8 * t; if (p.y < .02) { p.y = .02 + .25 * (.02 - p.y); w.y = -w.y * .4; } } else p += w * (1. - exp(-6. * t)) / 6.;
    float len = spark ? .012 + length(w) * .022 : size * smoothstep(0., .25, k + .1); vec3 u = normalize(w + vec3(1e-5));
    vec4 a = modelViewMatrix * vec4(p - u * len, 1.), b = modelViewMatrix * vec4(p + u * len * .3, 1.); vec2 d = b.xy - a.xy; d = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.);
    q = mix(a, b, position.x * .5 + .5); float wide = spark ? size : .016 + size * .012; q.xy += vec2(-d.y, d.x) * position.y * max(wide, -q.z * .0009); c.a *= spark ? 1. - k * k : (1. - k) * (1. - k);
    if (spark) c.rgb *= 1.5 - .7 * k;
  } else if (kind < 5.5) { // smoke
    p += go.xyz * (1. - exp(-1.3 * t)) / 1.3; size *= .3 + .9 * sqrt(k); c.a *= smoothstep(0., .14, k) * pow(1. - k, 1.4);
    float a = id + (own - .5) * t * .7; q = modelViewMatrix * vec4(p, 1.); q.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
  } else { q = modelViewMatrix * vec4(p, 1.); q.z += .15; q.xy += position.xy * size * (.6 + .6 * sqrt(k)); c.a *= (1. - k) * (1. - k); }
  c.a *= smoothstep(1.2, 3.6, -q.z); // nothing flies into the lens
  vec4 b = modelViewMatrix * vec4(uBall, 1.), m = modelViewMatrix * vec4(uMan, 1.); nearBall = q.xy * b.z / q.z - b.xy; nearMan = q.xy * m.z / q.z - m.xy; front = smoothstep(-.5, .1, q.z - b.z);
  gl_Position = projectionMatrix * q;
}`;
const FRAG = `
uniform float uSun; varying vec2 v, nearBall, nearMan; varying vec4 c; varying float kind, own, front;
void main() {
  float a = c.a, r = length(v); vec3 rgb = c.rgb;
  if (kind < .5) a *= pow(max(0., 1. - r), 1.4);
  else if (kind < 1.5) a *= 1. - smoothstep(.6, 1., r);
  else if (kind > 2.5 && kind < 4.5) { float e = 1. - v.y * v.y, tail = smoothstep(-1., .7, v.x); a *= e * tail * (1. - smoothstep(.85, 1., v.x) * .6); rgb = mix(rgb, vec3(1.), .7 * e * tail); }
  else if (kind > 4.5 && kind < 5.5) { float s = own * 40., n = .5 + .25 * sin(v.x * 4.3 + s + sin(v.y * 3.7 + s * 1.3) * 1.6) + .25 * sin(v.y * 5.1 - s + sin(v.x * 4.9 + s) * 1.4); a *= smoothstep(1., .15, r + n * .35); rgb *= .78 + .35 * n; }
  else if (kind > 5.5) { vec2 q = abs(v); float star = max(0., 1. - q.x * 1.05) * exp(-q.y * 22.) + max(0., 1. - q.y * 1.05) * exp(-q.x * 22.), core = exp(-r * r * 26.); a *= clamp(star * .8 + core * 1.4, 0., 1.); rgb = mix(rgb, vec3(1.), core) * 1.6; }
  if (kind < 2.5 || abs(kind - 5.) < .5) { a *= mix(1., .12 + .88 * smoothstep(.16, .55, length(nearBall)), front); a *= .45 + .55 * smoothstep(.3, .95, length(nearMan * vec2(1., .6))); } // never over the ball, and thin over the man in control
  if (a < .004) discard; gl_FragColor = vec4(rgb * uSun, a);
}`;

export function makeEffects(air) {
  const m = new THREE.ShaderMaterial({ ...OVER, uniforms: air.u, vertexShader: VERT, fragmentShader: FRAG }); m.name = 'football-bits';
  const mesh = new THREE.Mesh(quads(MAX), m); mesh.name = 'bits'; const pool = air.pool(mesh, MAX, { from: 4, go: 4, hue: 4, how: 2 }), [from, go, hue, how] = pool.lists;
  let seed = 1; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return {
    mesh, any: (a, b) => a + (b - a) * r(),
    /** One piece. at m, speed m/s, colour [r, g, b], size m, solid 0..1, life s, late: s from now until it starts. */
    put(kind, x, y, z, vx, vy, vz, colour, size, solid, life, late = 0) {
      late -= EARLY; const i = pool.take(late + life), o = i * 4;
      from[o] = x; from[o + 1] = y; from[o + 2] = z; from[o + 3] = air.u.uT.value + late; go[o] = vx; go[o + 1] = vy; go[o + 2] = vz; go[o + 3] = life; hue[o] = colour[0]; hue[o + 1] = colour[1]; hue[o + 2] = colour[2]; hue[o + 3] = kind; how[i * 2] = size; how[i * 2 + 1] = solid;
    },
  };
}
