// The smoke of a smoke grenade: heaps of thick cloud, lit by the sun from the side it stands on and dark underneath, though all there is to draw is some
// thirty flat pictures in a single call. The trick: four lumps of cloud are worked out once, in the round, while the game loads, and what is kept of each is
// how much light gets through it to the eye from each of six sides. A picture of one can then be lit from anywhere, and turned, for two lookups.
import * as THREE from 'three';
import { noiseMap } from './surface.js';
import { clamp, mulberry32, smoothstep } from './util.js';

const PUFFS = 34, JETS = 5, VEILS = 2, MOST = 10, CAP = MOST * (PUFFS + JETS) + VEILS, LIFE = 48;
const _f = new THREE.Vector3(), _c = new THREE.Color();

// Four lumps side by side: [right, left, top, bottom] in one picture, [from the eye, from behind, how thick] in the other
function lumps() {
  const N = 64, D = 32, S = N * 2, r = mulberry32(77), A = new Uint8Array(S * S * 4), B = new Uint8Array(S * S * 4);
  // cloudy noise in a cube that repeats
  const M = 32, vol = new Float32Array(M * M * M), s3 = (t) => t * t * (3 - 2 * t);
  for (const [n, k] of [[4, 0.55], [8, 0.3], [16, 0.15]]) {
    const g = Float32Array.from({ length: n * n * n }, r), at = (x, y, z) => g[((z % n) * n + (y % n)) * n + (x % n)], q = M / n;
    for (let z = 0, i = 0; z < M; z++) for (let y = 0; y < M; y++) for (let x = 0; x < M; x++, i++) {
      const X = x / q | 0, Y = y / q | 0, Z = z / q | 0, u = s3(x / q - X), v = s3(y / q - Y), w = s3(z / q - Z), l = (a, b, t) => a + (b - a) * t;
      vol[i] += k * l(l(l(at(X, Y, Z), at(X + 1, Y, Z), u), l(at(X, Y + 1, Z), at(X + 1, Y + 1, Z), u), v), l(l(at(X, Y, Z + 1), at(X + 1, Y, Z + 1), u), l(at(X, Y + 1, Z + 1), at(X + 1, Y + 1, Z + 1), u), v), w);
    }
  }
  const d = new Float32Array(N * N * D), six = Array.from({ length: 6 }, () => new Float32Array(N * N * D)), id = (x, y, z) => (z * N + y) * N + x;
  for (let t = 0; t < 4; t++) {
    // a heap of round heads on a round body
    const balls = [[0, 0, 0, 0.27]]; for (let i = 0; i < 13; i++) { const a = r() * 6.283, h = r() * 2 - 1, w = Math.sqrt(1 - h * h), R = 0.13 + r() * 0.12, o = 0.4 - R * 0.95; balls.push([Math.cos(a) * w * o, h * o, Math.sin(a) * w * o, R]); }
    const ox = r() * M | 0, oy = r() * M | 0;
    for (let z = 0; z < D; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = (x + 0.5) / N - 0.5, Y = (y + 0.5) / N - 0.5, Z = (z + 0.5) / D - 0.5; let e = -1; if (X * X + Y * Y + Z * Z < 0.235) for (const b of balls) e = Math.max(e, 1 - Math.hypot(X - b[0], Y - b[1], Z - b[2]) / b[3]);
      const n = vol[(((z * 2 + ox) & 31) * M + ((y + oy) & 31)) * M + (x & 31)], n2 = vol[(((z + oy) & 31) * M + (((y >> 1) + ox) & 31)) * M + ((x >> 1) & 31)];
      d[id(x, y, z)] = clamp((e * 0.8 + (n2 - 0.5) * 1.15 + (n - 0.5) * 0.95) * 1.7, 0, 1);
    }
    // the light that is left at each point, coming in from each side
    const k = 7 / N, sweep = (L, n, m, p, cell) => { for (let i = 0; i < m; i++) for (let j = 0; j < p; j++) { let T = 1; for (let q = 0; q < n; q++) { const c = cell(q, i, j), a = Math.exp(-d[c] * k * (n === D ? N / D : 1)); L[c] = T * (0.5 + 0.5 * a); T *= a; } } };
    sweep(six[0], N, N, D, (q, i, j) => id(N - 1 - q, i, j)); sweep(six[1], N, N, D, (q, i, j) => id(q, i, j)); sweep(six[2], N, N, D, (q, i, j) => id(i, N - 1 - q, j)); sweep(six[3], N, N, D, (q, i, j) => id(i, q, j)); sweep(six[4], D, N, N, (q, i, j) => id(i, j, D - 1 - q)); sweep(six[5], D, N, N, (q, i, j) => id(i, j, q));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let T = 1; const L = [0, 0, 0, 0, 0, 0]; for (let z = D - 1; z >= 0; z--) { const c = id(x, y, z), a = 1 - Math.exp(-d[c] * 0.62); if (a <= 0) continue; for (let q = 0; q < 6; q++) L[q] += T * a * six[q][c]; T *= 1 - a; }
      const o = (((t >> 1) * N + y) * S + (t & 1) * N + x) * 4, a = 1 - T, v = (q) => (a > 0.004 ? clamp(L[q] / a, 0, 1) * 255 : 128);
      for (let q = 0; q < 4; q++) A[o + q] = v(q); B[o] = v(4); B[o + 1] = v(5); B[o + 2] = a * 255; B[o + 3] = 255;
    }
  }
  return [A, B].map((a) => { const t = new THREE.DataTexture(a, S, S); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; });
}

export class Smoke {
  constructor(scene) {
    this.list = []; this.order = []; const [a, b] = (this.maps = lumps());
    const q = new THREE.CircleGeometry(0.541, 8, Math.PI / 8), g = (this.geo = new THREE.InstancedBufferGeometry()); g.index = q.index; g.setAttribute('position', q.attributes.position); // (eight corners: a square's own are empty, and cost as much as the rest)
    const attr = (k, n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(CAP * n), n); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; };
    this.A = attr('place', 4); this.B = attr('look', 4); this.C = attr('ball', 4); this.D = attr('foot', 2); g.instanceCount = 0;
    this.u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSix: { value: a }, uTwo: { value: b }, uNoise: { value: noiseMap }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uEarth: { value: new THREE.Color() } };
    // place: where, how wide. look: which lump (less than 0: the murk before the eyes of who stands in it), how it is turned, how thick, how much of the sun gets to the cloud. ball: the cloud it is part of. foot: the ground there, its own number
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: this.u,
      vertexShader: `attribute vec4 place, look, ball; attribute vec2 foot; uniform vec3 uSun; uniform float uTime;
        varying vec2 vUv, vN, vQ; varying vec4 vS, vU; varying vec4 vZ; varying vec4 vK; varying float vY;
        #include <fog_pars_vertex>
        void main() {
          float c = cos(look.y), s = sin(look.y); vec2 q = position.xy; vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.0);
          mvPosition.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * place.w; gl_Position = projectionMatrix * mvPosition;
          float t = max(look.x, 0.0); vQ = clamp(q + 0.5, 0.004, 0.996); vUv = vec2(mod(t, 2.0), floor(t * 0.5)); vN = q * 0.34 + foot.y * vec2(0.37, 0.61) + uTime * vec2(0.006, -0.011);
          vec3 w = place.xyz + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * (c * q.x - s * q.y) + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * (s * q.x + c * q.y)) * place.w; vY = w.y - foot.x;
          // the sun and the sky as this picture sees them, turned as it is turned
          vec3 l = (viewMatrix * vec4(uSun, 0.0)).xyz, u = viewMatrix[1].xyz; l.xy = vec2(c * l.x + s * l.y, c * l.y - s * l.x); u.xy = vec2(c * u.x + s * u.y, c * u.y - s * u.x);
          vec3 a = max(l, 0.0), b = max(-l, 0.0), d = max(u, 0.0), e = max(-u, 0.0); a *= a; b *= b; d *= d; e *= e; vS = vec4(a.x, b.x, a.y, b.y); vU = vec4(d.x, e.x, d.y, e.y); vZ = vec4(a.z, b.z, d.z, e.z);
          // how much of the cloud lies between here and the sun, and how deep inside it this is
          vec3 o = w - ball.xyz; o.y *= 1.25; float h = dot(o, uSun), k = h * h - dot(o, o) + ball.w * ball.w, way = k > 0.0 ? max(0.0, sqrt(k) - h) - max(0.0, -sqrt(k) - h) : 0.0;
          vK = vec4(look.w * (0.3 + 0.7 * exp(-way * 0.24)), mix(0.72, 1.0, clamp(0.35 + o.y / ball.w * 0.8, 0.0, 1.0)), look.z, step(look.x, -0.5));
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D uSix, uTwo, uNoise; uniform vec3 uSunC, uSky, uEarth; varying vec2 vUv, vN, vQ; varying vec4 vS, vU; varying vec4 vZ; varying vec4 vK; varying float vY;
        #include <fog_pars_fragment>
        void main() {
          float n = texture2D(uNoise, vN).r, f = texture2D(uNoise, vN * 3.1 + 0.3).r; vec2 at = (vUv + clamp(vQ + vec2(n - 0.5, f - 0.5) * 0.15, 0.004, 0.996)) * 0.5; vec4 p = texture2D(uSix, at); vec3 q = texture2D(uTwo, at).rgb;
          if (vK.w > 0.5) { p = vec4(0.6); q = vec3(0.6, 0.6, 0.75 + 0.5 * n); }
          float a = smoothstep(0.03, 0.85, q.b - (1.0 - q.b) * (n * 0.9 + f * 0.7 - 0.75)) * vK.z * smoothstep(0.0, 0.7, vY + (n - 0.5) * 0.5); a *= smoothstep(0.5, 0.36, length(vQ - 0.5) + (f - 0.5) * 0.1) * (1.0 - vK.w) + vK.w; if (a < 0.012) discard;
          float sun = dot(p, vS) + dot(q.rg, vZ.xy), sky = dot(p, vU) + dot(q.rg, vZ.zw);
          vec3 c = uSunC * ((0.22 + 0.78 * sun) * vK.x) + mix(uEarth, uSky, 0.35 + 0.65 * sky) * (0.62 + 0.38 * sky) * vK.y; // (what light goes in bounces about in there: the dark side is never black)
          gl_FragColor = vec4(c * (0.86 + 0.16 * n + 0.12 * f), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    m.name = 'smoke'; m.frustumCulled = false; m.visible = false; m.renderOrder = 59; this.mesh = m; scene.add(m);
  }

  // One goes off at p: a cloud some fifteen metres across that hangs for most of a minute. It keeps to the room it is in.
  add(p, g) {
    const W = g.world, wet = (x, z) => (W.inWater(x, z, p.y) ? W.waterLevel(x, z, p.y) : -1e9); p.y = Math.max(p.y, wet(p.x, p.z)); // (over water it lies on the water)
    if (this.list.length >= MOST) this.list.shift(); const R = Math.random, P = g.physics, from = new THREE.Vector3(p.x, p.y + 0.9, p.z), puffs = [];
    const floor = (x, z) => { const y = Math.max(W.heightAt(x, z), wet(x, z)); return Math.abs(y - p.y) < 1.8 ? y : p.y; };
    const up = P.raycast(from, _f.set(0, 1, 0), 9, (c) => c.kind === 'tree', false), top = up ? up.t + 0.9 : 99;
    for (let i = 0; i < PUFFS; i++) {
      const core = i < 12, a = i * 2.4 + R() * 0.7, h = core ? R() * 0.5 : R() ** 1.25, r = core ? 0.45 * Math.sqrt(R()) : (0.62 + 0.38 * R()) * Math.sqrt(1 - h * h * 0.8), x = Math.cos(a), z = Math.sin(a), hit = P.raycast(from, _f.set(x, 0, z), 9, (c) => c.kind === 'tree' || c.kind === 'fence', false), far = hit ? Math.max(0.2, hit.t - 1.1) : 99;
      puffs.push({ x, z, r, h, far, sz: core ? 7 + R() * 1.8 : 4.6 + R() * 2.2, tile: i & 3, a: R() * 6.3, spin: (R() - 0.5) * 0.14, late: core ? R() * 0.7 : 0.3 + R() * 1.7, n: R() * 10, y: floor(p.x + x * Math.min(far, r * 6.5), p.z + z * Math.min(far, r * 6.5)) });
    }
    const c = { p, puffs, top, t: 0, life: LIFE, r: 0, c: new THREE.Vector3(p.x, p.y, p.z), sun: 1, sunT: 0, foot: floor(p.x, p.z), lean: R() * 6.3 }; this.list.push(c); return c;
  }

  update(dt, g) {
    const L = this.list, O = this.order; if (!L.length) { if (this.mesh.visible) this.mesh.visible = false; return; }
    const eye = g.camera.position, u = this.u; O.length = 0; u.uTime.value += dt; let murk = 0, din = null;
    const put = (x, y, z, size, tile, turn, alpha, c, foot, n, veil = 0) => { const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z); if (!veil) alpha *= smoothstep(0.5, 2.6, d); if (alpha > 0.012 && O.length < CAP) O.push({ x, y, z, size, tile, turn, alpha, c, foot, n, d: veil || d }); };
    for (let i = L.length - 1; i >= 0; i--) {
      const c = L[i]; c.t += dt; if (c.t > c.life) { L.splice(i, 1); continue; }
      // it spreads, and the air carries it off a little
      const grow = 1 - Math.exp(-c.t / 2.8), fade = clamp((c.life - c.t) / 12, 0, 1), R = (2 + 5.5 * grow + c.t * 0.025) * (0.75 + 0.25 * fade), drift = c.t * 0.12, thin = fade * (0.35 + 0.65 * fade);
      c.r = R * Math.min(1, fade * 1.6); c.c.set(c.p.x + drift, c.p.y + R * 0.45, c.p.z + drift * 0.5);
      if ((c.sunT -= dt) <= 0) { c.sunT = 1.5; const s = g.sunDir, o = _f.copy(c.p); o.y += 3; c.shade = s.y > 0.02 && !g.physics.raycast(o, s, 60, (q) => q.kind === 'tree' || q.kind === 'fence') ? 1 : 0.12; } c.sun += (c.shade - c.sun) * Math.min(1, dt * 3);
      const k = clamp((R * 0.95 - Math.hypot(eye.x - c.c.x, (eye.y - c.c.y) * 1.2, eye.z - c.c.z)) / 2.5, 0, 1) * thin * grow; if (k > murk) { murk = k; din = c; } c.k = k;
      for (const q of c.puffs) {
        const age = c.t - q.late; if (age <= 0) continue; const e = 1 - Math.exp(-age / 1.1), out = Math.min(q.far, q.r * R * e), w = Math.sin(c.t * 0.21 + q.n) * 0.35 * e, open = q.far > 90 ? 1 : 0, size = q.sz * (0.22 + 0.78 * e) * (0.8 + 0.2 * R / 7.5) * 1.12;
        put(c.p.x + q.x * out - q.z * w + drift * open, q.y + Math.min(c.top - 0.6, 0.55 + q.h * R * 0.82 * e + size * 0.16), c.p.z + q.z * out + q.x * w + drift * 0.5 * open, size, q.tile, q.a + q.spin * c.t, 0.96 * Math.min(1, age * 1.6) * thin, c, q.y, q.n);
      }
      if (c.t < 24) for (let j = 0; j < JETS; j++) { const s = (c.t * 0.85 + j / JETS) % 1, a = clamp((24 - c.t) / 5, 0, 1); put(c.p.x + Math.cos(c.lean) * s * 0.9, c.p.y + 0.12 + s * 1.7, c.p.z + Math.sin(c.lean) * s * 0.9, 0.35 + s * 1.9, j & 3, j * 1.9 + s * 1.5, 0.85 * (1 - s) * Math.min(1, s * 9) * a, c, c.p.y - 0.5, j * 2.3); } // (what still pours out of the can)
    }
    // Who stands in it sees his hand before his eyes and little more: the murk does what a dozen layers of cloud would have to, and those behind it are left out
    if (murk > 0.02) { g.camera.getWorldDirection(_f); for (const [d, a] of [[4.4, 0.6], [6.8, 0.9]]) put(eye.x + _f.x * d, eye.y + _f.y * d, eye.z + _f.z * d, d * 5, -1, 0, a * murk, din, din.foot, d, d); if (murk > 0.85) { let n = 0; for (const o of O) if (o.d < 9 || o.c.k < 0.5 && o.d < 14) O[n++] = o; O.length = n; } }
    O.sort((a, b) => b.d - a.d); const { A, B, C, D } = this;
    for (let i = 0; i < O.length; i++) { const o = O[i], j = i * 4; A.array[j] = o.x; A.array[j + 1] = o.y; A.array[j + 2] = o.z; A.array[j + 3] = o.size; B.array[j] = o.tile; B.array[j + 1] = o.turn; B.array[j + 2] = o.alpha; B.array[j + 3] = o.c.sun; C.array[j] = o.c.c.x; C.array[j + 1] = o.c.c.y; C.array[j + 2] = o.c.c.z; C.array[j + 3] = Math.max(1, o.c.r); D.array[i * 2] = o.foot; D.array[i * 2 + 1] = o.n; }
    for (const a of [A, B, C, D]) { a.clearUpdateRanges(); a.addUpdateRange(0, O.length * a.itemSize); a.needsUpdate = true; }
    this.geo.instanceCount = O.length; this.mesh.visible = O.length > 0;
    lightUp(u, g);
  }
}

// Pale grey smoke in whatever light there is
export function lightUp(u, g) {
  u.uSun.value.copy(g.sunDir); const s = g.sun, h = g.hemi, dark = g.tod && g.tod.night, k = (dark ? 0.5 : 0.8) / Math.PI; u.uSunC.value.copy(s.color).multiplyScalar(s.intensity * k * 1.15); u.uSky.value.copy(h.color).multiplyScalar(h.intensity * k); u.uEarth.value.copy(h.groundColor).lerp(_c.copy(h.color), 0.35).multiplyScalar(h.intensity * k);
  if (dark) for (const c of [u.uSunC.value, u.uSky.value, u.uEarth.value]) { const v = 0.21 * c.r + 0.72 * c.g + 0.07 * c.b; c.lerp(_c.setRGB(v, v, v), 0.45); } // (by the moon it is grey, not blue)
}
