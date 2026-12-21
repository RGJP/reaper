// What things are made of: one small tiling noise texture, used to break up every flat colour
// in the world: soil and grass on the ground, weathering on walls, grain on rock.
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { SURF, SURF_MEAN } from './surfdata.js';

// r: soft clouds, g: fine speckle, b: vertical streaks. Tiles.
export const noiseMap = (() => {
  const N = 256, r = mulberry32(5), data = new Uint8Array(N * N * 4);
  const layer = (cx, cy) => { // smooth value noise, cx by cy cells, wrapping
    const g = Float32Array.from({ length: cx * cy }, r), out = new Float32Array(N * N), s = (k) => k * k * (3 - 2 * k);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = (x / N) * cx, fy = (y / N) * cy, x0 = fx | 0, y0 = fy | 0, tx = s(fx - x0), ty = s(fy - y0), x1 = (x0 + 1) % cx, y1 = (y0 + 1) % cy;
      const a = g[y0 * cx + x0], b = g[y0 * cx + x1], c = g[y1 * cx + x0], d = g[y1 * cx + x1];
      out[y * N + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
    return out;
  };
  const sum = (...l) => { const out = new Float32Array(N * N); let lo = 9, hi = -9; for (let i = 0; i < out.length; i++) { for (const [a, k] of l) out[i] += a[i] * k; lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); } return out.map((v) => (v - lo) / (hi - lo)); };
  const soft = sum([layer(4, 4), 0.5], [layer(8, 8), 0.27], [layer(16, 16), 0.14], [layer(32, 32), 0.07], [layer(64, 64), 0.04]);
  const fine = sum([layer(32, 32), 0.25], [layer(64, 64), 0.35], [layer(128, 128), 0.4]);
  const streak = sum([layer(64, 4), 0.5], [layer(128, 8), 0.3], [layer(32, 32), 0.2]);
  for (let i = 0; i < N * N; i++) { data[i * 4] = soft[i] * 255; data[i * 4 + 1] = fine[i] * 255; data[i * 4 + 2] = streak[i] * 255; data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
  return t;
})();

// ---- scanned surfaces ----
// Real grass, soil, rock, bark, concrete, sheet metal and so on (scripts/bake_surfaces.py), all in two texture
// arrays that every material shares: the colour of each as a ratio to its own average, so the game's palette
// still says what colour a thing is, and its relief (red, green: the normal map; blue: height).
export const LAY = Object.fromEntries(SURF.map((s, i) => [s.name, i]));
const blank = (r, g, b) => { const t = new THREE.DataArrayTexture(new Uint8Array(SURF.length * 4).map((_, i) => [r, g, b, 255][i % 4]), 1, 1, SURF.length); t.needsUpdate = true; return t; };
const NEUTRAL = Math.round(255 * (1.055 * SURF_MEAN ** (1 / 2.4) - 0.055));
export const surfA = { value: blank(NEUTRAL, NEUTRAL, NEUTRAL) }, surfN = { value: blank(128, 128, 128) };
surfA.value.colorSpace = THREE.SRGBColorSpace;
// Fetches the pictures and fills the arrays; until then (or if they cannot be had) everything is plain.
export async function loadSurfaces(base = './', small = false) {
  const load = async (suffix, size, srgb) => {
    const data = new Uint8Array(size * size * 4 * SURF.length), c = document.createElement('canvas'); c.width = c.height = size;
    const x = c.getContext('2d', { willReadFrequently: true });
    const imgs = await Promise.all(SURF.map((_, i) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = `${base}surf/${i}${suffix}.webp`; })));
    imgs.forEach((im, i) => {
      x.setTransform(1, 0, 0, -1, 0, size); x.drawImage(im, 0, 0, size, size); // (upside down: a texture's rows run upward)
      data.set(x.getImageData(0, 0, size, size).data, i * size * size * 4);
    });
    const t = new THREE.DataArrayTexture(data, size, size, SURF.length);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = srgb ? 4 : 2;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // on the graphics card now: no need of a second copy
    t.needsUpdate = true;
    return t;
  };
  try { [surfA.value, surfN.value] = await Promise.all([load('', small ? 512 : 1024, true), load('n', small ? 256 : 512, false)]); return true; } catch (e) { console.warn('surfaces', e); return false; }
}
export const SURF_GLSL = `
  uniform mediump sampler2DArray uSA, uSN;
  vec3 surfC(vec2 uv, float l) { return texture(uSA, vec3(uv, l)).rgb * ${(1 / SURF_MEAN).toFixed(4)}; }
  vec3 surfR(vec2 uv, float l) { vec3 t = texture(uSN, vec3(uv, l)).rgb; return vec3(t.xy * 2.0 - 1.0, t.z); }
`;
export const surfUniforms = (sh) => { sh.uniforms.uSA = surfA; sh.uniforms.uSN = surfN; };
// how much of each scan a made thing shows, and how deep its relief is
const TILE = SURF.map((s) => 1 / ({ sand: 3, concrete: 2.6, plaster: 2.4, corrugated: 1.6, paint: 1.4, planks: 1.5, bark: 1.1 }[s.name] || s.size));

// The surface of made things (buildings, props, vehicles): `lay` on each vertex is the scan it is made of plus
// one, or 0 for plain paint, which gets only the noise. Laid flat over each face, from above or from the side.
export function weathered(mat, { scale = 0.45, amount = 0.5 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseMap }; surfUniforms(sh);
    sh.vertexShader = 'attribute float lay; flat varying float vLay; varying vec3 vOp; varying vec3 vOn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vOp = position; vOn = normal; vLay = lay;
      #ifdef USE_INSTANCING
      if (lay > 0.5) { vOp = (instanceMatrix * vec4(position, 1.0)).xyz; vOn = normalize(mat3(instanceMatrix) * normal); }
      else vOp *= length(instanceMatrix[0].xyz);
      #endif`);
    sh.fragmentShader = 'uniform sampler2D uNoise; uniform mat3 normalMatrix; flat varying float vLay; varying vec3 vOp; varying vec3 vOn;\nconst float LT[' + SURF.length + '] = float[](' + TILE.map((v) => v.toFixed(4)).join(', ') + ');\n' + SURF_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 an = abs(vOn); int ax = an.y > max(an.x, an.z) ? 1 : an.x > an.z ? 0 : 2;
      vec2 fp = ax == 1 ? vOp.xz : ax == 0 ? vOp.zy : vOp.xy, wq = fp * ${scale.toFixed(3)};
      float made = step(0.5, vLay), li = max(0.0, floor(vLay - 0.5));
      vec3 wn = texture2D(uNoise, wq).rgb, wb = texture2D(uNoise, wq * 0.19).rgb;
      float grit = wb.r * 0.5 + wn.g * 0.28 + (ax == 1 ? wn.r : wn.b) * 0.22;
      diffuseColor.rgb *= 1.0 + (grit - 0.5) * mix(${(amount * 2).toFixed(2)}, 0.7, made);
      vec2 suv = fp * LT[int(li)];
      vec3 sr = surfR(suv, li);
      diffuseColor.rgb *= mix(vec3(1.0), surfC(suv, li), made * (li == ${LAY.plaster}.0 ? 0.55 : 1.0));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 su = ax == 0 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), sv = ax == 1 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
        vec3 dn = (su * sr.x + sv * sr.y) * made;
        #ifdef WORLD_SURF
        normal = normalize(normal + mat3(viewMatrix) * dn);
        #else
        normal = normalize(normal + normalMatrix * dn);
        #endif
      }`);
  };
  return mat;
}

// Rock: the scan from the two sides it faces most, and on its upper faces what has settled there: moss in the
// woods, snow in the mountains, sand in the desert. Placed by the world, so no two boulders look alike.
export function rockMaterial(cap, capCol, capFrom) {
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseMap }; surfUniforms(sh); sh.uniforms.uCap = { value: new THREE.Color(capCol) };
    sh.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vWp = (instanceMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));
      #else
      vWp = position; vWn = normal;
      #endif`);
    sh.fragmentShader = 'uniform sampler2D uNoise; uniform vec3 uCap; varying vec3 vWp; varying vec3 vWn;\n' + SURF_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 wN = normalize(vWn), bw = pow(abs(wN), vec3(5.0)); bw /= bw.x + bw.y + bw.z;
      vec2 ux = vWp.zy * 0.36, uy = vWp.xz * 0.36, uz = vWp.xy * 0.36;
      float hside = step(bw.z, bw.x), ws = bw.x + bw.z; vec2 us = mix(uz, ux, hside);
      vec3 rs = surfR(us, ${LAY.rock}.0), rt = surfR(uy, ${LAY.rock}.0);
      vec3 rc = surfC(us, ${LAY.rock}.0) * ws + surfC(uy, ${LAY.rock}.0) * bw.y;
      float big = texture2D(uNoise, (vWp.xz + vWp.y) * 0.045).r;
      vec3 dn = (mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), hside) * rs.x + vec3(0.0, 1.0, 0.0) * rs.y) * ws + vec3(rt.x, 0.0, rt.y) * bw.y;
      dn *= 1.5;
      float hgt = rs.z * ws + rt.z * bw.y;
      float cap = smoothstep(${capFrom.toFixed(2)}, ${(capFrom + 0.22).toFixed(2)}, wN.y + dn.y * 0.25 + (big - 0.5) * 0.7 - (hgt - 0.5) * 0.25);
      vec3 cr = surfR(uy * 1.3, ${LAY[cap]}.0);
      diffuseColor.rgb *= rc * (0.72 + 0.56 * big);
      diffuseColor.rgb = mix(diffuseColor.rgb, uCap * surfC(uy * 1.3, ${LAY[cap]}.0), cap);
      dn = mix(dn, vec3(cr.x, 0.0, cr.y), cap);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + mat3(viewMatrix) * dn);`);
  };
  mat.customProgramCacheKey = () => 'rock' + cap;
  return mat;
}
