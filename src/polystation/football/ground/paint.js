// Colours of everything thrown, flashed or drawn at the pitch, in linear light, and how it is laid over the picture.
import * as THREE from 'three';

export const WHITE = [1, 1, 1], PALE = [.78, .72, 1], VIOLET = [.44, .31, 1], DEEP = [.14, .11, .42], STEEL = [.46, .49, .56], ASH = [.72, .74, .8];
export const RUBBER = [.028, .03, .028], TUFT_GREEN = [.2, .33, .09], EARTH = [.31, .3, .23], CHALK = [.6, .6, .62];
export const PAPERS = [VIOLET, [.62, .5, .98], DEEP, ASH, STEEL, WHITE];
/** Some people ask their computer for less movement: no pulses, flashes or shaking for them. */
export const quiet = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

/** See-through, and leaves the picture's own alpha alone: that is a note to the finishing pass. */
export const OVER = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
/** How bright a plain white must be to look white: the sun is far stronger than the masts. */
export const white = night => 2.1 - 1.35 * night;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
