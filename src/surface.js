// What things are made of: one small tiling noise texture, used to break up every flat colour
// in the world: soil and grass on the ground, weathering on walls, grain on rock. And the shading
// that lays it over a surface (TSL node graphs: they compile to WGSL on WebGPU, GLSL on WebGL 2).
import * as THREE from 'three/webgpu';
import {
  texture, attribute, positionGeometry, normalGeometry, select, vec2, vec3, float, materialColor, bumpMap, smoothstep, positionView,
  clamp, Fn, fract, floor, mix, dot,
} from 'three/tsl';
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
  // a: cells (worn stone, cracked paint): distance to the nearest of a few hundred scattered points
  const pts = Array.from({ length: 180 }, () => [r() * N, r() * N]), cell = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let d1 = 1e9, d2 = 1e9;
    for (const [px, py] of pts) { let dx = Math.abs(x - px), dy = Math.abs(y - py); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy); const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    cell[y * N + x] = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / 9);
  }
  for (let i = 0; i < N * N; i++) { data[i * 4] = soft[i] * 255; data[i * 4 + 1] = fine[i] * 255; data[i * 4 + 2] = streak[i] * 255; data[i * 4 + 3] = cell[i] * 255; }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
})();
export const noise = (uv) => texture(noiseMap, uv);

// Cheap 3D value noise (hash on the lattice): for surfaces with no good UVs, like the guns.
const hash3 = Fn(([p0]) => { const p = fract(p0.mul(0.3183099).add(0.1)).mul(17.0); return fract(p.x.mul(p.y).mul(p.z).mul(p.x.add(p.y).add(p.z))); });
export const vnoise3 = Fn(([x]) => {
  const i = floor(x), f0 = fract(x), f = f0.mul(f0).mul(f0.mul(-2).add(3));
  const h = (o) => hash3(i.add(vec3(...o)));
  return mix(mix(mix(h([0, 0, 0]), h([1, 0, 0]), f.x), mix(h([0, 1, 0]), h([1, 1, 0]), f.x), f.y),
    mix(mix(h([0, 0, 1]), h([1, 0, 1]), f.x), mix(h([0, 1, 1]), h([1, 1, 1]), f.x), f.y), f.z);
});

// Weather a plain material: the noise is laid over each face in the object's own space (projected from
// whichever axis the face looks along), darkening and lightening the paint, roughening it in patches and
// raising a fine relief that catches the low sun. The relief fades out with distance, where it would
// only shimmer. `surf` reads roughness and metalness per vertex (see painted() in merge.js).
export function weathered(mat, { scale = 0.45, amount = 0.5, bump = 1, surf = false } = {}) {
  const p = positionGeometry, n = normalGeometry.abs();
  const up = n.y.greaterThan(0.6);
  const wq = select(up, p.xz, select(n.x.greaterThan(n.z), p.zy, p.xy)).mul(scale);
  const wn = noise(wq), wb = noise(wq.mul(0.19));
  const grit = wb.r.mul(0.5).add(wn.g.mul(0.28)).add(select(up, wn.r, wn.b).mul(0.22));
  mat.colorNode = materialColor.mul(float(1).add(grit.sub(0.5).mul(amount * 2)));
  const s = surf ? attribute('surf', 'vec2') : vec2(mat.roughness ?? 0.85, mat.metalness ?? 0);
  mat.roughnessNode = clamp(s.x.add(grit.sub(0.5).mul(0.3)).add(wn.a.oneMinus().mul(0.08)), 0.05, 1);
  mat.metalnessNode = s.y;
  if (bump > 0) {
    const fade = smoothstep(12, 45, positionView.z.negate()).oneMinus();
    const h = wn.g.mul(0.55).add(wn.a.mul(0.45));
    mat.normalNode = bumpMap(h, fade.mul(0.012 * bump));
  }
  return mat;
}
