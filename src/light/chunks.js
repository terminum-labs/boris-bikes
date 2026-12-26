// The shared light rules. three.js builds every lit shader from the same few text blocks, so changing the blocks here changes how light falls on everything,
// and no material or model has to know. Read docs/LIGHT.md first.
import * as THREE from 'three';

const open = new THREE.DataArrayTexture(new Uint8Array([255, 255, 128, 128, 255, 255, 128, 128, 0, 0, 0, 0, 0, 0, 0, 0, 90, 90, 90, 0]), 1, 1, 5); open.minFilter = open.magFilter = THREE.LinearFilter; open.needsUpdate = true;
const dark = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType); dark.compareFunction = THREE.LessEqualCompare; dark.needsUpdate = true;
/** Uniforms that every lit or hazy material shares. The town map (lTown) has five layers: sky seen at 1.5 m, sky seen at 14 m, bounced sun + shade height, lamps, walls (colour and height). lAir: haze height, night, wet. Keep every loop here a fixed length: one that ends at a uniform costs 7 to 10 ms a frame on Apple chips. */
export const L = {
  lTown: { value: open }, lMap: { value: new THREE.Vector4(-1e4, -1e4, 5e-5, 5e-5) }, lSun: { value: new THREE.Vector4(0, 1, 0, 0) }, lSunC: { value: new THREE.Vector3() }, lSky: { value: new THREE.Vector3(.4, .45, .5) }, lGlow: { value: new THREE.Vector4() }, lAir: { value: new THREE.Vector4(60, 0, 0, 0) },
  lFar: { value: dark }, lFarM: { value: new THREE.Matrix4().makeTranslation(-9, -9, 0) }, lSh: { value: new THREE.Vector4(1, 1, 8, 0) }, lQ: { value: new THREE.Vector4(1, 1, 1, 1) },
  lLampP: { value: new Float32Array(24).fill(17) }, lLampC: { value: new Float32Array(24).map((_, i) => i % 4 < 3 ? 0 : 1.6) }, // the six nearest lamps: place as the camera sees it and reach; colour and falloff. As lights of three.js they were sent one number at a time for every material
};
export const WALL_H = 200; // the tallest height the map can hold; stored as a square root, so low walls stay exact

const C = THREE.ShaderChunk, swap = (k, a, b) => { if (!C[k].includes(a)) throw new Error('light: three.js changed ' + k); C[k] = C[k].replaceAll(a, b); };
// uniforms are copied when a material is first compiled: hand every copy the same shared objects
const clone = THREE.UniformsUtils.clone; THREE.UniformsUtils.clone = s => { const d = clone(s); if (s.fogColor) for (const k in L) if (!d[k]) d[k] = L[k]; return d; };

// ---- haze: thicker near the ground, brighter towards the sun, the same colour as the bottom of the sky
swap('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vHz;');
swap('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vHz = mvPosition.xyz;');
swap('fog_pars_fragment', 'varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vHz;');
export const HAZE = /* glsl */`
vec3 hazeAt(vec3 d, vec3 base, vec3 sun, vec4 glow) { float s = max(dot(d, sun), 0.); return base + glow.rgb * (pow(s, 5.) * .3 + pow(s, 40.) * .5) * smoothstep(-.35, .1, d.y); }
float hazeDepth(vec3 v, float eye, float k, float h) { float l = length(v), a = max(eye, 0.) / h, b = v.y / h; return k * l * exp(-min(a, 20.)) * (abs(b) < .01 ? 1. - b * .5 : (1. - exp(-clamp(b, -20., 20.))) / clamp(b, -20., 20.)); }`;
C.fog_pars_fragment = `
#ifndef LIGHT_PARS
#define LIGHT_PARS
uniform highp sampler2DArray lTown; uniform vec4 lMap, lSun, lGlow, lAir, lSh, lQ; uniform vec3 lSunC, lSky; uniform mat4 lFarM;
${HAZE}
vec3 lUv(vec2 p, float k) { return vec3((p - lMap.xy) * lMap.zw, k); }
// how much of the sky a surface sees over the roofs around it: 1 in an open square, about .3 at the foot of a narrow street
float skySeen(vec3 p, vec3 n) { vec3 q = lUv(p.xz + n.xz * 3.2, 0.); vec4 a = texture(lTown, q), b = texture(lTown, vec3(q.xy, 1.)); float t = (p.y + n.y - 1.5) / 12.5; a = mix(a, b, clamp(t, 0., 1.)); float side = clamp(a.g + dot(n.xz, a.ba * 2. - 1.) * 1.15, 0., 1.), v = mix(side, a.r, clamp(n.y * n.y + .12, 0., 1.)); return 1. - (1. - v) * exp(-max(t - 1., 0.) * 1.15); }
// what a shiny surface mirrors: the sky, unless a building stands in the way (found by walking over the town map)
vec3 mirrored(vec3 sky, vec3 p, vec3 n, vec3 r, float rough, float v) {
  float seen = clamp(v * 1.15 + max(r.y, 0.) * .5, 0., 1.); vec3 wall = lSky * (.1 + .16 * v); float wide = length(fwidth(r)) + rough * .5; // wide: how much of the street one pixel mirrors
  if (rough < .45 && lQ.z > .5) { float l = max(length(r.xz), .05), d = 2.6, hit = 0., k = r.y / l; vec2 g = r.xz / l; vec3 o = p + n * .6; vec4 e = vec4(0.);
    for (int i = 0; i < 11; i++) { e = texture(lTown, lUv(o.xz + g * d, 4.)); float h = e.a * e.a * ${WALL_H.toFixed(1)}, y = o.y + k * d; if (h > max(y, 1.5)) { hit = smoothstep(0., 1.5 + wide * d, h - y); break; } d *= 1.42; }
    if (hit > 0.) { float s = texture(lTown, lUv(o.xz + g * (d - 2.5), 2.)).a * 80., y = o.y + k * d, face = max(dot(-g, lSun.xz), 0.), fa = abs(fract(y / 3.4) - .5) * 3.4, fb = abs(fract((abs(g.x) > abs(g.y) ? o.z + g.y * d : o.x + g.x * d) / 2.7) - .5) * 2.7, sp = wide * d, w = mix(smoothstep(.95 + .12, .95 - .12, fa) * smoothstep(.62 + .12, .62 - .12, fb), .26, smoothstep(.25, 1.1, sp)); wall = e.rgb * e.rgb * (1. - w * .6) * (lSky * .3 + lSunC * face * smoothstep(-1., 1., y - s) * .3) + vec3(1., .75, .42) * w * lAir.y * .35; }
    else if (r.y < 0.) { wall = lSky * .05; hit = smoothstep(0., -.12, r.y); } seen = mix(1. - hit, seen, smoothstep(.12, .45, rough)); }
  return mix(wall, sky, seen); }
#endif
` + C.fog_pars_fragment;
C.fog_fragment = `#ifdef USE_FOG
  { vec3 hv = vHz * mat3(viewMatrix); float hd = hazeDepth(hv, cameraPosition.y, fogDensity, max(lAir.x, 1.)); gl_FragColor.rgb = mix(hazeAt(normalize(hv), fogColor, lSun.xyz, lGlow), gl_FragColor.rgb, exp(-hd)); }
#endif`;

// ---- the sun's shadows: crisp at the foot, softer the further the shade has travelled, and a second wide map for the far streets
C.shadowmap_pars_fragment += /* glsl */`
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF) && defined(LIGHT_PARS)
uniform sampler2DShadow lFar;
// soft samples on a turning spiral
${[3, 4, 5, 7].map(n => `float ring${n}(sampler2DShadow m, vec3 c, float r, float phi) { float s = 0.; vec2 o = vec2(cos(phi), sin(phi)); for (int i = 0; i < ${n}; i++) { s += texture(m, vec3(c.xy + o * (r * sqrt((float(i) + .5) / ${n}.)), c.z)); o = vec2(o.x * -.7374 - o.y * .6755, o.x * .6755 + o.y * -.7374); } return s / ${n}.; }`).join('\n')}
float farShade(vec3 w, vec3 n, float phi) { vec3 c = (lFarM * vec4(w + n * .9, 1.)).xyz; vec2 e = abs(c.xy - .5); if (max(e.x, e.y) > .495) return smoothstep(-1.5, 1.5, w.y - 1.2 + n.y - texture(lTown, lUv(w.xz + n.xz * 2.5, 2.)).a * 80.); return ring4(lFar, c, lSh.w, phi); }
float sunShade(sampler2DShadow m, vec4 sc, float bias, vec2 size, vec3 w, vec3 n) {
  vec3 c = sc.xyz / sc.w; c.z += bias; vec2 q = abs(c.xy - .5); float e = max(q.x, q.y) * 2., phi = interleavedGradientNoise(gl_FragCoord.xy) * PI2, s = 1.; if (e < 1. && c.z <= 1.) {
    float r = 2.2 / size.x; if (lQ.x > 1.5) { float b = (1. - ring3(m, c - vec3(0., 0., 1.5 * lSh.y), .2 * lSh.x, phi)) * 15. + (1. - ring3(m, c - vec3(0., 0., 9. * lSh.y), .2 * lSh.x, phi)) * 54.; r = (.028 + b * .0024) * lSh.x; }
    s = lQ.x > 1.5 ? ring7(m, c, r, phi) : ring5(m, c, r, phi); }
  float k = smoothstep(.86, .98, e); if (k > 0. && lQ.y > .5) s = mix(s, farShade(w, n, phi), k);
  vec2 o = 1. - 2. * floor(fract(gl_FragCoord.xy * .5) * 2.); float sx = s + dFdx(s) * o.x * .5; return clamp(sx + dFdy(sx) * o.y * .5, 0., 1.); } // each block of four pixels shares its findings, so that the scatter does not show as a weave
#endif`;
{ const at = C.lights_fragment_begin, a = at.indexOf('getShadow( directionalShadowMap'), b = at.indexOf(': 1.0;', a); if (a < 0) throw new Error('light: three.js changed the sun'); C.lights_fragment_begin = at.slice(0, a) + 'sunShade( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ], directionalLightShadow.shadowBias, directionalLightShadow.shadowMapSize, lW, lN ) ' + at.slice(b); }
C.lights_fragment_begin = `vec3 lW = cameraPosition - vViewPosition * mat3( viewMatrix ), lN = normal * mat3( viewMatrix ); float lV = 1.;\n` + C.lights_fragment_begin;
// the few real lamp lights share the work with the lamps in the town map
// (a true loop instead of six written-out copies: every shader builds faster, and by day no lamp is worked out at all; lamps never cast shadows here)
{ const s = C.lights_fragment_begin, a = s.indexOf('#pragma unroll_loop_start'), e = '#pragma unroll_loop_end', b = s.indexOf(e, a) + e.length; if (a < 0 || !s.slice(a, b).includes('getPointLightInfo')) throw new Error('light: three.js changed the lamps'); C.lights_fragment_begin = s.slice(0, a) + `if ( lSh.z > .5 ) for ( int i = 0; i < 6; i ++ ) { pointLight = lampAt( i ); getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= .55; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }` + s.slice(b); }

// only the street has them: props.js puts one dark lamp of three.js there, so in all other scenes NUM_POINT_LIGHTS is 0
swap('lights_pars_begin', 'uniform PointLight pointLights[ NUM_POINT_LIGHTS ];', 'uniform vec4 lLampP[ 6 ], lLampC[ 6 ]; PointLight lampAt( int i ) { return PointLight( lLampP[ i ].xyz, lLampC[ i ].rgb, lLampP[ i ].w, lLampC[ i ].w ); }');

// a real bicycle lamp has no hard rim
swap('lights_pars_begin', 'return smoothstep( coneCosine, penumbraCosine, angleCosine );', 'float s = smoothstep( coneCosine, penumbraCosine, angleCosine ); return s * s * s;');

// ---- light from the sky, from sunlit walls and paving, and from lamps
swap('lights_fragment_maps', 'irradiance += getIBLIrradiance( geometryNormal );', /* glsl */`
  { lV = skySeen(lW, lN); vec4 lB = texture(lTown, lUv(lW.xz + lN.xz * 3.2, 2.)); float hi = exp(-max(lW.y - 5., 0.) * .035);
    irradiance = irradiance * mix(.3, 1., lV) + getIBLIrradiance(geometryNormal) * lV + lSky * (1. - lV) * lQ.w * vec3(1., .95, .87) + mix(vec3(dot(lB.rgb * lB.rgb, vec3(.3, .59, .11))), lB.rgb * lB.rgb, .55) * lSunC * hi * (1. - .45 * max(lN.y, 0.));
    if (lAir.y > .05) { vec3 g = texture(lTown, lUv(lW.xz + lN.xz * 2.4, 3.)).rgb, o = texture(lTown, lUv(lW.xz - lN.xz * 2.4, 3.)).rgb; float y = max(lW.y - 4., 0.) / 4.5, f = dot(g, g), side = f / (f + dot(o, o) + .002); irradiance += g * g * 5. * lAir.y * (.62 + .38 * lN.y) * (.24 + 1.52 * side * side * (3. - 2. * side)) / (1. + y * y); } }`); // side: which way the light lies, so that faces, coats and cars have a bright and a dark side at night
swap('lights_fragment_maps', 'radiance += iblRadiance;', /* glsl */`
  #ifdef STANDARD
  #ifdef USE_CLEARCOAT
  iblRadiance *= lV;
  #else
  iblRadiance = mirrored(iblRadiance, lW, lN, reflect(-geometryViewDir, geometryNormal) * mat3(viewMatrix), material.roughness, lV);
  #endif
  #endif
  radiance += iblRadiance;`);
// a camera set for a lit street at night finds shop windows much brighter than the walls round them. Dark corners of a lit room stay dark, or the window turns into flat paper; pure colours (coloured floodlight, tail lamps) have their full strength already
C.lights_fragment_end += `\n#ifdef LIGHT_PARS\n{ float eM = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b)), eS = 1. - min(totalEmissiveRadiance.r, min(totalEmissiveRadiance.g, totalEmissiveRadiance.b)) / max(eM, 1e-4); totalEmissiveRadiance *= 1. + smoothstep(.3, 1., lAir.y) * 2.8 * smoothstep(.03, .5, eM) / (1. + eM * 1.4) * (1. - .9 * smoothstep(.72, .95, eS)); }\n#endif`;
swap('lights_fragment_maps', 'clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );', 'clearcoatRadiance += mirrored(getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ), lW, lN, reflect(-geometryViewDir, geometryClearcoatNormal) * mat3(viewMatrix), material.clearcoatRoughness, lV);');

// ---- alpha of solid things carries a note to the finishing pass. Dry: 1 = lit by the sky only, 0 = by sun or lamp only (soft shade must not dirty sunshine). Wet: 1 - how strongly the ground mirrors. At wetness .3, where the meaning changes, it is 1 everywhere, so nothing jumps while a street dries.
C.opaque_fragment += /* glsl */`
#if defined(OPAQUE) && defined(STANDARD) && defined(LIGHT_PARS)
  { const vec3 lum = vec3(.3, .59, .11); float all = dot(outgoingLight, lum) + 1e-4; gl_FragColor.a = clamp(dot(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, lum) / all, 0., 1.);
    if (lAir.z <= .3) gl_FragColor.a = mix(gl_FragColor.a, 1., smoothstep(.15, .3, lAir.z)); else { float f = clamp(dot(material.specularColor, vec3(.333)) * material.dfg.x + material.dfg.y, 0., 1.); gl_FragColor.a = 1. - smoothstep(.3, .45, lAir.z) * (lN.y > .85 && lW.y < .6 ? f * (1. - smoothstep(.1, .62, material.roughness) * .55) : 0.); } }
#endif`;
