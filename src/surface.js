// What things are made of: one small tiling noise texture, used to break up every flat colour
// in the world: soil and grass on the ground, weathering on walls, grain on rock.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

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

// Weather a plain material: the noise is laid over each face in the object's own space.
export function weathered(mat, { scale = 0.45, amount = 0.5 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseMap };
    sh.vertexShader = 'varying vec3 vOp; varying vec3 vOn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vOp = position; vOn = abs(normal);
      #ifdef USE_INSTANCING
      vOp *= length(instanceMatrix[0].xyz);
      #endif`);
    sh.fragmentShader = 'uniform sampler2D uNoise; varying vec3 vOp; varying vec3 vOn;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 wq = (vOn.y > 0.6 ? vOp.xz : vOn.x > vOn.z ? vOp.zy : vOp.xy) * ${scale.toFixed(3)};
      vec3 wn = texture2D(uNoise, wq).rgb, wb = texture2D(uNoise, wq * 0.19).rgb;
      float grit = wb.r * 0.5 + wn.g * 0.28 + (vOn.y > 0.6 ? wn.r : wn.b) * 0.22;
      diffuseColor.rgb *= 1.0 + (grit - 0.5) * ${(amount * 2).toFixed(2)};`);
  };
  return mat;
}
