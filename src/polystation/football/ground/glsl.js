// Shader pieces the ground shares, and the one small noise picture behind all its dirt and wear.
import * as THREE from 'three';
import { hash } from '../../../data.js';

const N = 256;
let tex;
/** r: single specks, g: blotches of 1/32, b: large patches of 1/8, a: other specks. Repeats without a seam. */
export function noise() {
  if (tex) return tex;
  const d = new Uint8Array(N * N * 4), smooth = t => t * t * (3 - 2 * t);
  const cloud = (x, y, cells, seed) => { const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j), h = (p, q) => hash((p % cells) + seed, (q % cells) + seed * 3); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    d[o] = hash(x + 11, y + 5) * 255; d[o + 3] = hash(x + 911, y + 77) * 255;
    d[o + 1] = (cloud(x, y, 32, 3) * .6 + cloud(x, y, 64, 9) * .4) * 255;
    d[o + 2] = (cloud(x, y, 8, 21) * .55 + cloud(x, y, 16, 33) * .3 + cloud(x, y, 32, 41) * .15) * 255;
  }
  tex = new THREE.DataTexture(d, N, N); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  return tex;
}

/** How much of this pixel a net covers. p counts cells, wide is the cord as a share of a cell. Never shimmers: far off it settles at the average. */
export const NET = `
float netCover(vec2 p, float wide) {
  vec2 px = max(fwidth(p), 1e-5), w = clamp(vec2(wide), px, vec2(.5)), aa = px * 1.5, g = 1. - abs(fract(p) * 2. - 1.);
  vec2 l = (1. - smoothstep(w - aa, w + aa, g)) * clamp(vec2(wide) / w, 0., 1.);
  l = mix(l, vec2(wide), clamp(px * 2. - 1., 0., 1.));
  return l.x + l.y * (1. - l.x);
}`;

/** Adds to what a material already does to its shader, and names the result so that programs are not mixed up. */
export function patch(material, name, change) {
  const was = material.onBeforeCompile, own = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey() : '';
  material.onBeforeCompile = (s, r) => { was?.call(material, s, r); change(s); };
  material.customProgramCacheKey = () => own + name;
  return material;
}
