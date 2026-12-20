// The forest seen from above: one small texture over the whole island holding how much crown covers
// each spot. The ground and the grass read it twice, once straight down (the sky's light is shut out
// under the trees: ambient occlusion) and once towards the sun (soft tree shadows past the end of the
// real shadow map, so far forests still sit on dark pools of shade). Baked once, after the trees.
import * as THREE from 'three/webgpu';
import { uniform, texture, vec2, float, clamp, smoothstep, length, cameraPosition, positionWorld } from 'three/tsl';
import { HALF } from './world.js';

const N = 512;
const data = new Uint8Array(N * N * 4);
export const CANOPY = new THREE.DataTexture(data, N, N);
CANOPY.magFilter = CANOPY.minFilter = THREE.LinearFilter; CANOPY.wrapS = CANOPY.wrapT = THREE.ClampToEdgeWrapping;
CANOPY.needsUpdate = true;
// the sun's slant over the ground (xz per metre of height) and where the real shadow map gives out
export const CANOPY_U = { slant: uniform(new THREE.Vector2(0.3, 0.2)), from: uniform(50), day: uniform(1) };

const at = (xz) => texture(CANOPY, xz.div(HALF * 2).add(0.5)).level(0);
// 0 in the open, up to 1 deep in a wood
export const canopyCover = (xz = positionWorld.xz) => at(xz).r;
// far shade cast by crowns about 5 m up, faded in where the shadow map ends
export const canopyShade = () => {
  const p = positionWorld.xz, fall = smoothstep(CANOPY_U.from, CANOPY_U.from.add(20), length(p.sub(cameraPosition.xz)));
  return clamp(at(p.add(CANOPY_U.slant.mul(5))).g, 0, 1).mul(fall).mul(CANOPY_U.day);
};

// trees: [{ x, z, r }] with r the crown's radius in metres
export function bakeCanopy(trees) {
  const cover = new Float32Array(N * N), m = N / (HALF * 2);
  for (const { x, z, r } of trees) {
    const cx = (x + HALF) * m, cz = (z + HALF) * m, R = r * 1.15 * m, n = Math.ceil(R + 1);
    for (let j = Math.max(0, Math.floor(cz - n)); j <= Math.min(N - 1, cz + n); j++)
      for (let i = Math.max(0, Math.floor(cx - n)); i <= Math.min(N - 1, cx + n); i++) {
        const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / R;
        if (d < 1) cover[j * N + i] += 0.75 * (1 - d * d);
      }
  }
  // the deep shade is a little softer than the crowns themselves
  const blur = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let s = 0, w = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
      const k = a || b ? (a && b ? 1 : 2) : 4; s += Math.min(1, cover[jj * N + ii]) * k; w += k;
    }
    blur[j * N + i] = s / w;
  }
  for (let k = 0; k < N * N; k++) {
    data[k * 4] = Math.round(Math.min(1, blur[k] * 1.1) * 255); // occlusion: broad
    data[k * 4 + 1] = Math.round(Math.min(1, cover[k]) * 255); // shade: the crowns' own shapes
    data[k * 4 + 3] = 255;
  }
  CANOPY.needsUpdate = true;
}
