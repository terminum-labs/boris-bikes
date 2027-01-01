// Floodlight without lights: four masts worked out in the shader of whatever stands on the pitch. Nothing is added to the scene, so no program is ever rebuilt.
import * as THREE from 'three';
import { PITCH, MAST } from './size.js';
import { patch } from './glsl.js';

const SPILL = 7;            // metres beyond the boards until it is dark
export const flood = { uPitch: { value: new THREE.Matrix4() }, uFlood: { value: 0 }, uFocus: { value: new THREE.Vector4() } }; // uFlood is set by tension.js. uFocus: the ball, how much is taken from what lies far from it, and the heartbeat (for turf.js)
const FOCUS = [4.5, 13];    // metres from the ball: where it begins to get darker, and where it is darkest

const HEAD = `
uniform mat4 uPitch; uniform float uFlood; uniform vec4 uFocus;
vec3 floodAt(vec3 p, vec3 n, vec3 toEye, float rough, out float shine) {
  float sum = 0.; shine = 0.;
  for (int i = 0; i < 4; i++) {
    vec3 l = vec3(i < 2 ? -${MAST.x.toFixed(2)} : ${MAST.x.toFixed(2)}, ${MAST.h.toFixed(2)}, (i == 0 || i == 2) ? -${MAST.z.toFixed(2)} : ${MAST.z.toFixed(2)}) - p; float d2 = dot(l, l); l /= sqrt(d2);
    float fall = 260. / (190. + d2); sum += max(dot(n, l) * .85 + .15, 0.) * fall; shine += pow(max(dot(n, normalize(l + toEye)), 0.), mix(90., 6., rough)) * fall * (1. - rough);
  }
  vec2 o = max(abs(p.xz) - vec2(${(PITCH.L / 2).toFixed(1)}, ${(PITCH.W / 2).toFixed(1)}), 0.); float off = length(o), reach = exp(-off * off / ${(SPILL * SPILL / 3).toFixed(2)}) * smoothstep(9., 5., p.y);
  shine *= reach; return vec3(1., .985, .94) * sum * reach;
}`;
const BODY = `
#include <lights_fragment_end>
vec3 fp = (uPitch * vec4(cameraPosition - vViewPosition * mat3(viewMatrix), 1.)).xyz;
if (uFlood > .001) {
  float fs; vec3 fl = floodAt(fp, mat3(uPitch) * (normal * mat3(viewMatrix)), mat3(uPitch) * (normalize(vViewPosition) * mat3(viewMatrix)), roughnessFactor, fs);
  reflectedLight.directDiffuse += fl * uFlood * diffuseColor.rgb * (1. - metalnessFactor * .7) * .3183; reflectedLight.directSpecular += fs * uFlood * mix(vec3(.05), diffuseColor.rgb, metalnessFactor);
}
if (uFocus.z > .001) { float fd = 1. - uFocus.z * smoothstep(${FOCUS[0].toFixed(1)}, ${FOCUS[1].toFixed(1)}, distance(fp.xz, uFocus.xy)); reflectedLight.directDiffuse *= fd; reflectedLight.indirectDiffuse *= fd; reflectedLight.directSpecular *= fd; reflectedLight.indirectSpecular *= fd; }`;
/** Lets any standard material be lit by the masts at night. Call it once, before the material is first drawn. */
export const floodlit = material => patch(material, 'flood2', s => {
  Object.assign(s.uniforms, flood);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <lights_fragment_end>', BODY);
});
/** Called every frame: where the pitch is. */
export function shine(root) { flood.uPitch.value.copy(root.matrixWorld).invert(); }
