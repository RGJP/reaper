// What the corners of a triangle hand on to its pixels. A phone's graphics chip writes all of that out to memory for the whole picture
// before it draws any of it, and slows down sharply once there is more than it has set aside: so each corner carries what cannot be
// had any other way (where it is as the eye sees it, which way it faces, its colour) and the rest is worked out from that, pixel by
// pixel: how deep in the haze, where in the world, where on the thing itself. The picture is the same.
import * as THREE from 'three';

const C = THREE.ShaderChunk, cut = (o, k, a, b) => { if (!o[k].includes(a)) console.error('carry: three.js shader changed', k, a); o[k] = o[k].replaceAll(a, b); };
export function carryLess() {
  for (const n of ['lambert', 'phong', 'standard', 'physical']) {
    const L = THREE.ShaderLib[n]; cut(L, 'vertexShader', '#include <fog_pars_vertex>', ''); cut(L, 'vertexShader', '#include <fog_vertex>', '');
    if (!C.fog_pars_fragment.includes('varying float vFogDepth;')) console.error('carry: three.js fog changed');
    cut(L, 'fragmentShader', '#include <fog_pars_fragment>', C.fog_pars_fragment.replace('varying float vFogDepth;', ''));
    cut(L, 'fragmentShader', '#include <fog_fragment>', '#ifdef USE_FOG\n float vFogDepth = length( vViewPosition );\n#endif\n#include <fog_fragment>');
  }
  // (nothing here is see-through by its corners; and half the usual number of digits is plenty for a colour or a direction)
  cut(C, 'color_pars_vertex', 'varying vec4 vColor;', 'varying mediump vec3 vColor;'); cut(C, 'color_pars_fragment', 'varying vec4 vColor;', 'varying mediump vec3 vColor;');
  cut(C, 'color_vertex', 'vColor = vec4( 1.0 );', 'vColor = vec3( 1.0 );'); cut(C, 'color_vertex', 'vColor *= color;', 'vColor *= color.rgb;'); cut(C, 'color_vertex', 'getIndirectIndex( gl_DrawID ) )', 'getIndirectIndex( gl_DrawID ) ).rgb');
  cut(C, 'color_fragment', 'diffuseColor *= vColor;', 'diffuseColor.rgb *= vColor;');
  cut(C, 'normal_pars_vertex', 'varying vec3 vNormal;', 'varying mediump vec3 vNormal;'); cut(C, 'normal_pars_fragment', 'varying vec3 vNormal;', 'varying mediump vec3 vNormal;');
  cut(C, 'normal_fragment_begin', 'vec3 normal = normalize( vNormal );', 'highp vec3 vNfull = vNormal; vec3 normal = normalize( vNfull );');
}
// in the pixel: where it is in the world, and which way its surface faces there
export const WORLD_AT = '( vec4( - vViewPosition - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz';
// the same in the measures of the thing itself (one thing at a time, not many copies drawn at once)
export const OWN_GLSL = 'uniform mat4 modelMatrix;\n';
export const OWN_AT = (at, face) => `highp vec3 ownN = vNormal; mat3 ownM = mat3(modelMatrix); vec3 ${at} = ((${WORLD_AT} - modelMatrix[3].xyz) * ownM) / vec3(dot(ownM[0], ownM[0]), dot(ownM[1], ownM[1]), dot(ownM[2], ownM[2])), ${face} = normalize((vec4(ownN, 0.0) * viewMatrix).xyz * ownM);`;
