// The playing surface: worn artificial grass with painted lines, and the old tarmac round it. One quad, everything else is in the shader.
import * as THREE from 'three';
import { PITCH, APRON, D_R, CIRCLE_R, LINE } from './size.js';
import { noise, patch } from './glsl.js';
import { floodlit, flood } from './flood.js';

const f = v => v.toFixed(3), L = PITCH.L / 2, W = PITCH.W / 2;
export function makeTurf() {
  const g = new THREE.PlaneGeometry(PITCH.L + APRON * 2, PITCH.W + APRON * 2).rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }); m.name = 'football-turf';
  patch(m, 'turf2', s => {
    s.uniforms.tN = { value: noise() }; s.uniforms.uNerve = flood.uFocus;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vT; uniform sampler2D tN; uniform vec4 uNerve; float gGrass, gPaint;
      float under(float d, float e, float px) { return 1. - smoothstep(e - px, e + px, d); }
      float stripe(float d, float px) { return under(abs(d), ${f(LINE / 2)}, px); }`)
      .replace('#include <color_fragment>', `
      { vec2 p = vT, q = abs(p); float px = length(fwidth(p)) * .5 + .002, lod = smoothstep(.004, .03, px);
        vec4 big = texture2D(tN, p / 31.), mid = texture2D(tN, p / 7.3 + .37), small = texture2D(tN, p / 1.9), fibre = texture2D(tN, vec2(p.x * 1.7, p.y * .45)); // the fibres lie along the pitch
        float inside = max(under(max(q.x - ${f(L)}, q.y - ${f(W)}), 0., px), under(max(q.x - ${f(L + PITCH.GOAL_D)}, q.y - ${f(PITCH.GOAL_W / 2)}), 0., px)); gGrass = inside;
        // where feet turn most: both goal mouths, the spot, and along the boards
        vec2 mo = (q - vec2(${f(L - 1)}, 0.)) * vec2(.42, .3); float mouth = exp(-dot(mo, mo)), middle = exp(-dot(p, p) * .1), edge = 1. - smoothstep(0., 1.1, min(${f(L)} - q.x, ${f(W)} - q.y));
        float wear = clamp((mouth * 1.15 + middle * .7 + edge * .45) * (.3 + 1.2 * mid.b) + (big.b + mid.g * .3 - .62) * .9, 0., 1.);
        vec3 grass = mix(vec3(.05, .092, .038), vec3(.082, .125, .05), smoothstep(.25, .75, big.b * .6 + mid.b * .4)); float roll = floor((p.x + 41.25) / 3.75); grass *= mod(roll, 2.) < .5 ? .9 : 1.08; // laid in rolls, each with its own lie
        float seam = (1. - smoothstep(.006, .018 + px, abs(fract((p.x + 41.25) / 3.75 + .5) - .5) * 3.75)) * .3 * (1. - lod * .6); grass *= 1. - seam;
        grass *= mix(.5 + .55 * fibre.r + .5 * small.a, 1.03, lod) * (.8 + .4 * small.g);
        grass = mix(grass, vec3(.125, .124, .078) * (.7 + .5 * small.g), wear * .75);
        float crumb = smoothstep(.62, .8, small.g * .5 + mid.g * .3 + wear * .32); grass = mix(grass, vec3(.024, .025, .023), crumb * .55 * mix(step(.45, fibre.a), .55, lod)); // black rubber collects where it is worn
        float goalSide = ${f(L)} - q.x, r = length(p), d = length(vec2(goalSide, p.y));
        float line = max(max(stripe(p.x, px), stripe(r - ${f(CIRCLE_R)}, px)), step(0., goalSide + .02) * stripe(d - ${f(D_R)}, px));
        line = max(line, max(under(r, .11, px), under(length(vec2(goalSide - 6., p.y)), .09, px)));
        line = max(line, max(stripe(goalSide - ${f(LINE / 2)}, px), stripe(${f(W - LINE / 2)} - q.y, px) * step(q.x, ${f(L)})));
        gPaint = line * inside * (1. - smoothstep(.45, .95, wear * .6 + small.g * .35 + mid.g * .22) * .55); grass = mix(grass, vec3(.66, .67, .65) * (.8 + .25 * small.g), gPaint * mix(.72 + .28 * fibre.r, .88, lod));
        vec3 tar = vec3(.058, .057, .06) * (.62 + .5 * mid.b + .3 * mix(small.r, .5, lod)); tar *= 1. - .16 * smoothstep(.5, .8, mid.g); // damp patches, never a flat grey
        diffuseColor.rgb = mix(tar, grass, inside);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.9, .97 - gPaint * .1, gGrass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gPaint * (uNerve.z * .5 + uNerve.w * .75) * vec3(.86, .84, 1.);') // when it is close the lines beat
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 k = (texture2D(tN, vT * vec2(1.7, .45)).ra - .5) * .5 * gGrass * (1. - smoothstep(.004, .03, length(fwidth(vT)))); normal = normalize(normal + (viewMatrix * vec4(k.x, 0., k.y, 0.)).xyz); }');
  });
  const mesh = new THREE.Mesh(g, floodlit(m)); mesh.name = 'turf'; mesh.receiveShadow = true; return mesh;
}
