// The lights, the haze and where the sun's shadow maps lie are the same for everything in a picture. three.js hands them to every
// shader separately, one number at a time, each time it changes from one to the next; here they sit in one small block that all shaders
// read, written once a picture, before anything of it is drawn. The numbers are three.js's own, and so is the picture.
// ?loose in the address: the old way, to compare with.
import * as THREE from 'three';
import { BENCH, DIRECT } from './look.js';
import { SLOTS } from './torch.js';
import { GOING } from './sunshadow.js';

export const SHARED = !DIRECT && !BENCH && !/[?&]loose\b/.test(location.search); // (those two have a block of their own in the same place: look.js)
// Goggles turn up the light, not the picture: what falls on things is this many times stronger (main.js opticLight; the gun has its own,
// viewmodel.js), and all else is the same: the same shaders, the same buffer, the same finishing. A second way of drawing had every shader made twice.
export const AMP = { value: 1 };
const DIRS = 4, HEMIS = 2, POINTS = 2, SHADES = 4, C = THREE.ShaderChunk;
// where each begins, and how far apart they are, in numbers (std140: whatever has three parts begins on a multiple of four)
const DIR = 12, HEMI = DIR + DIRS * 8, POINT = HEMI + HEMIS * 12, SPOT = POINT + POINTS * 12, SHADE = SPOT + SLOTS * 16, PLACE = SHADE + SHADES * 8, GONE = PLACE + SHADES * 16, SIZE = GONE + 20;
const cut = (k, a, b) => { if (!C[k].includes(a)) console.error('shared: three.js shader changed', k, a); C[k] = C[k].replace(a, b); };

const BLOCK = `
#ifndef SHARED_LIGHT
#define SHARED_LIGHT
struct DirectionalLight { vec3 direction; vec3 color; };
struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
struct PointLight { vec3 position; vec3 color; float distance; float decay; };
struct SpotLight { vec3 position; vec3 direction; vec3 color; float distance; float decay; float coneCos; float penumbraCos; };
struct DirectionalLightShadow { float shadowIntensity; float shadowBias; float shadowNormalBias; float shadowRadius; vec2 shadowMapSize; };
layout( std140 ) uniform Shared {
  highp vec4 haze, reach, ambient;
  DirectionalLight dirs[ ${DIRS} ]; HemisphereLight hemis[ ${HEMIS} ]; PointLight points[ ${POINTS} ]; SpotLight spots[ ${SLOTS} ];
  DirectionalLightShadow shades[ ${SHADES} ]; highp mat4 places[ ${SHADES} ]; highp mat4 goingAt; highp vec4 going;
} shr;
#define LIGHT_AMP shr.ambient.w
#define fogColor shr.haze.rgb
#define fogNear shr.reach.x
#define fogFar shr.reach.y
#define ambientLightColor shr.ambient.rgb
#define directionalLights shr.dirs
#define hemisphereLights shr.hemis
#define pointLights shr.points
#define spotLights shr.spots
#define directionalLightShadows shr.shades
#define directionalShadowMatrix shr.places
#define SUN_GOING
#endif
`;

// Once all else that changes three.js's shaders has, but before carryLess() takes its copy of the haze.
export function shareLight() {
  if (!SHARED) return;
  cut('fog_pars_fragment', 'uniform vec3 fogColor;', ''); cut('fog_pars_fragment', 'uniform float fogNear;', ''); cut('fog_pars_fragment', 'uniform float fogFar;', ''); C.fog_pars_fragment = BLOCK + C.fog_pars_fragment;
  const L = 'lights_pars_begin', bare = (name) => { const m = C[L].match(new RegExp(`struct ${name} \\{[^}]*\\};`)); if (m) cut(L, m[0], ''); else console.error('shared: three.js shader changed', name); };
  for (const n of ['DirectionalLight', 'HemisphereLight', 'PointLight', 'SpotLight']) bare(n);
  cut(L, 'uniform vec3 ambientLightColor;', ''); cut(L, 'uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];', ''); cut(L, 'uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];', '');
  cut(L, 'uniform PointLight pointLights[ NUM_POINT_LIGHTS ];', ''); cut(L, 'uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];', '');
  cut(L, 'const in vec3 ambientLightColor', 'const in vec3 all'); cut(L, 'vec3 irradiance = ambientLightColor;', 'vec3 irradiance = all;'); C[L] = BLOCK + C[L];
  const S = 'shadowmap_pars_fragment', m = C[S].match(/struct DirectionalLightShadow \{[^}]*\};/); cut(S, m ? m[0] : 'struct DirectionalLightShadow', '');
  cut(S, 'uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];', ''); cut(S, 'uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];', ''); C[S] = BLOCK + C[S];
}

// Several buffers, taken in turn: one that the graphics chip may still be reading from is never written to. (Up to three pictures a
// frame, the magnifier's, the world and what is in his hands, and a chip runs a few frames behind.)
const TURNS = 16, _c = new THREE.Color();
export class Shared {
  constructor(renderer) {
    this.r = renderer; this.v = new Float32Array(SIZE); this.lit = new WeakMap(); this.frame = -1; this.at = 0; this.told = false; if (!SHARED) return;
    const gl = (this.gl = renderer.getContext()); this.bufs = Array.from({ length: TURNS }, () => { const b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, SIZE * 4, gl.DYNAMIC_DRAW); return b; });
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.bufs[0]); // (a shader's blocks all look in place 0 unless told otherwise)
    // Just before the first thing of a picture is drawn: its shadow maps are done by then, and three.js has worked out its lights.
    const draw = renderer.renderBufferDirect, count = renderer.info.render;
    renderer.renderBufferDirect = (cam, scene, geo, mat, obj, grp) => {
      if (!scene || (count.frame === this.frame && !this.asked)) { draw.call(renderer, cam, scene, geo, mat, obj, grp); return; } // (no scene: a shadow map)
      if (count.frame !== this.frame) { this.frame = count.frame; this.asked = true; const L = this.lit.get(scene); if (L || scene.fog) this.fill(scene, L); }
      draw.call(renderer, cam, scene, geo, mat, obj, grp);
      // Where three.js keeps this scene's lights is told by the first thing that is lit by them (always the same place, after that)
      const P = renderer.properties.get(mat); if (!P.needsLights) return; this.asked = false;
      const U = P.uniforms, L = this.lit.get(scene); if (L && L.dirs === U.directionalLights.value) return;
      const N = { ambient: U.ambientLightColor.value, dirs: U.directionalLights.value, hemis: U.hemisphereLights.value, points: U.pointLights.value, spots: U.spotLights.value, shades: U.directionalLightShadows.value, places: U.directionalShadowMatrix.value };
      this.lit.set(scene, N); this.fill(scene, N); draw.call(renderer, cam, scene, geo, mat, obj, grp); // (it was drawn in the dark: again)
    };
  }
  fill(scene, L) {
    const v = this.v, gl = this.gl, F = scene.fog, r = this.r;
    const k = v[11] = AMP.value, tint = (o) => { v[o] *= k; v[o + 1] *= k; v[o + 2] *= k; };
    if (F) { const t = r.getRenderTarget(); F.color.getRGB(_c, t === null ? r.outputColorSpace : t.isXRRenderTarget ? t.texture.colorSpace : THREE.ColorManagement.workingColorSpace); _c.toArray(v, 0); v[4] = F.near; v[5] = F.far; }
    if (L) {
      const { ambient: a, dirs, hemis, points, spots, shades, places } = L; v[8] = a[0]; v[9] = a[1]; v[10] = a[2]; tint(8);
      if (!this.told && (dirs.length > DIRS || hemis.length > HEMIS || points.length > POINTS || spots.length > SLOTS || shades.length > SHADES)) { this.told = true; console.error('shared: more lights than there is room for'); }
      for (let i = 0, o = DIR; i < dirs.length && i < DIRS; i++, o += 8) { dirs[i].direction.toArray(v, o); dirs[i].color.toArray(v, o + 4); tint(o + 4); }
      for (let i = 0, o = HEMI; i < hemis.length && i < HEMIS; i++, o += 12) { const h = hemis[i]; h.direction.toArray(v, o); h.skyColor.toArray(v, o + 4); h.groundColor.toArray(v, o + 8); tint(o + 4); tint(o + 8); }
      for (let i = 0, o = POINT; i < points.length && i < POINTS; i++, o += 12) { const p = points[i]; p.position.toArray(v, o); p.color.toArray(v, o + 4); tint(o + 4); v[o + 7] = p.distance; v[o + 8] = p.decay; }
      for (let i = 0, o = SPOT; i < spots.length && i < SLOTS; i++, o += 16) { const s = spots[i]; s.position.toArray(v, o); s.direction.toArray(v, o + 4); s.color.toArray(v, o + 8); tint(o + 8); v[o + 11] = s.distance; v[o + 12] = s.decay; v[o + 13] = s.coneCos; v[o + 14] = s.penumbraCos; }
      for (let i = 0, o = SHADE; i < shades.length && i < SHADES; i++, o += 8) { const s = shades[i]; v[o] = s.shadowIntensity; v[o + 1] = s.shadowBias; v[o + 2] = s.shadowNormalBias; v[o + 3] = s.shadowRadius; v[o + 4] = s.shadowMapSize.x; v[o + 5] = s.shadowMapSize.y; }
      for (let i = 0, o = PLACE; i < places.length && i < SHADES; i++, o += 16) places[i].toArray(v, o);
    }
    v.set(GOING, GONE); // (the sun's shadow map that is on its way out: sunshadow.js)
    this.at = (this.at + 1) % TURNS; gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.bufs[this.at]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, v);
  }
}
