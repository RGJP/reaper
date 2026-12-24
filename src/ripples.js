// The shape of open water: a patch of sea with some seventy waves running over it, most of them roughly downwind, long ones high
// and short ones low, none of them alone enough to be seen. Kept as slopes (r, g) and height (b). Each fits the patch a whole
// number of times, so it joins up with itself; laid down several times over at sizes and angles that never fall into step
// (WAVES_GLSL), it shows no squares and no rows. One picture read four times: no dearer than the few plain waves it replaces.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

const N = 256;
export const waveMap = (() => {
  const r = mulberry32(77), sin = Float32Array.from({ length: N }, (_, i) => Math.sin(i / N * Math.PI * 2)), sx = new Float32Array(N * N), sz = new Float32Array(N * N), h = new Float32Array(N * N);
  for (let w = 0; w < 72; w++) {
    const k = 2.2 * 14 ** (w / 71), a = (r() + r() + r() - 1.5) * 1.5, kx = Math.round(Math.cos(a) * k), kz = Math.round(Math.sin(a) * k), l = Math.hypot(kx, kz), ph = (r() * N) | 0; if (!l) continue;
    const amp = (0.6 + 0.8 * r()) / l ** 1.25;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const q = (kx * x + kz * z + ph) & (N - 1), c = sin[(q + N / 4) & (N - 1)] * amp, i = z * N + x; h[i] += sin[q] * amp; sx[i] += c * kx; sz[i] += c * kz; }
  }
  const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length), s = rms(sx.map((v, i) => Math.hypot(v, sz[i]))), t = rms(h), px = new Uint8Array(N * N * 4), put = (v) => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5)));
  for (let i = 0; i < N * N; i++) { px[i * 4] = put(sx[i] / s / 3); px[i * 4 + 1] = put(sz[i] / s / 3); px[i * 4 + 2] = put(h[i] / t / 3); px[i * 4 + 3] = 255; }
  const m = new THREE.DataTexture(px, N, N); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.magFilter = THREE.LinearFilter; m.minFilter = THREE.LinearMipmapLinearFilter; m.generateMipmaps = true; m.anisotropy = 4; m.needsUpdate = true; return m;
})();

// one laying of it: `size` metres across, turned by `turn`, moving downwind at `speed` metres a second; slopes turned back
const lay = (size, turn, speed) => { const c = Math.cos(turn), s = Math.sin(turn), f = (v) => v.toFixed(5); return `{ vec2 u = vec2(${f(c)} * p.x + ${f(s)} * p.y - ${f(speed)} * t, ${f(-s)} * p.x + ${f(c)} * p.y) * ${f(1 / size)}; vec2 g = texture2D(uWaves, u).rg * 2.0 - 1.0; `
  + `g = vec2(${f(c)} * g.x - ${f(s)} * g.y, ${f(s)} * g.x + ${f(c)} * g.y);`; };
// xy: the slope of the small ripples; zw: of the swell under them (only out at sea)
export const WAVES_GLSL = `uniform sampler2D uWaves;
  vec4 wavesAt(vec2 p, float t, float open) {
    vec4 o = vec4(0.0);
    ${lay(3.7, 0.35, 0.42)} o.xy += g * 0.5; }
    ${lay(12.9, 1.25, 0.8)} o.xy += g * 0.6; }
    if (open > 0.0) {
      ${lay(47, 0.02, 2.1)} o.zw += g * 0.62; }
      ${lay(171, 0.83, 3.9)} o.zw += g * 0.5; }
    }
    return o;
  }`;
