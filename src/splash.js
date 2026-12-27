// Water struck by something: a round, a man, a blast. A thin white jet that shoots up and tears apart as it comes down, drops thrown round it that
// fly as drops do, and a ring of foam running out over the surface. Each splash is written down once, when it happens (where, how big, when);
// from then on the graphics chip works out where everything is, and all of them together are one draw call. Nothing is done for them from frame to frame.
import * as THREE from 'three';
import { noiseMap } from './surface.js';

const MAX = 72, DROPS = 26; // splashes at once (the oldest makes way), drops in each
export class Splashes {
  constructor(scene) {
    // one splash: the ring lying on the water (0), the jet and the finer spray round it (1, 2), the drops (3...)
    const P = [], K = [], I = []; for (let i = 0; i < DROPS + 3; i++) { const k = i * 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, 0); K.push(i); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(K, 1));
    for (const k of ['at', 'how', 'form']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(MAX * (k === 'form' ? 2 : 4)), k === 'form' ? 2 : 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    this.u = { uNow: { value: 0 }, uLight: { value: 1 }, uNoise: { value: noiseMap } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      // at: where, and how big (1: a rifle's round). how: when, a number of its own, how much of a jet, how far the drops go out. form: how high they go, how long the ring stays
      vertexShader: `attribute float part; attribute vec4 at; attribute vec4 how; attribute vec2 form; uniform float uNow; varying vec2 vQ; varying vec4 vK;
        float h1(float n) { return fract(sin(n * 12.9898 + how.y * 78.233) * 4375.5453); }
        void main() {
          float t = uNow - how.x, k = at.w, v = sqrt(19.6 * 1.25 * k) * form.x, T = v / 4.9; vQ = position.xy; vK = vec4(part, 0.0, 0.0, how.y); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          if (t < 0.0 || part > 2.5 && t > T + 0.1) return;
          if (part < 0.5) { // the ring
            float L = form.y, e = t / L; if (e > 1.0) return; float r = (0.1 + 0.62 * pow(k, 0.75) * (1.0 - exp(-t * 2.6))) * (0.6 + 0.4 * how.w);
            vK.y = (1.0 - e) * (1.0 - e); vK.z = e; gl_Position = projectionMatrix * viewMatrix * vec4(at.x + position.x * r, at.y + 0.035, at.z + position.y * r, 1.0); return;
          }
          if (part < 2.5) { // the jet, always turned to the eye about its own upright, leaning a little; the spray round it wider, lower, thinner
            float m = part - 1.0, e = t / (T * (0.8 + 0.3 * m)); if (e > 1.0 || how.z <= 0.0) return; float H = 1.0 * k * form.x * form.x * how.z * mix(1.0, 0.6, m) * (1.0 - exp(-t * 13.0 / sqrt(k))) * (1.0 - 0.45 * e * e);
            float w = pow(k, 0.65) * mix(0.085, 0.24, m) * (1.0 + 1.5 * e), y = position.y * 0.5 + 0.5; vec3 b = at.xyz; vec2 s = normalize(vec2(cameraPosition.z - b.z, b.x - cameraPosition.x) + 1e-4);
            b.xz += s * position.x * w * -1.0 + (vec2(h1(1.0), h1(2.0)) - 0.5) * 0.3 * y * H; b.y += y * H - 0.02; vK.y = mix(0.9, 0.42, m); vK.z = e; gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.0); return;
          }
          // a drop: thrown up and outward, falling; drawn as long as it is fast, and never thinner than a pixel, only fainter
          float a = h1(part) * 6.2832, up = v * (0.3 + 0.72 * h1(part + 40.0)), c = h1(part + 80.0), side = v * (0.04 + 0.26 * c * c) * how.w; t -= h1(part + 120.0) * 0.05; if (t < 0.0) return;
          vec3 d = vec3(cos(a) * side, up - 9.8 * t, sin(a) * side), p = vec3(cos(a) * side * t, up * t - 4.9 * t * t, sin(a) * side * t); if (p.y < -0.03) return;
          vec4 mv = viewMatrix * vec4(at.xyz + p, 1.0); vec2 f = (viewMatrix * vec4(d, 0.0)).xy; float s = length(f); f = s > 0.01 ? f / s : vec2(0.0, 1.0);
          float w = (0.009 + 0.021 * pow(h1(part + 160.0), 2.0)) * sqrt(k), px = -mv.z * 0.0024 / projectionMatrix[1][1], W = max(w, px); vK.y = 0.85 * clamp(w * 1.6 / W, 0.25, 1.0) * (1.0 - 0.5 * t / T);
          mv.xy += f * position.y * (W + s * 0.007) + vec2(f.y, -f.x) * position.x * W; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uLight; varying vec2 vQ; varying vec4 vK;
        void main() {
          float a, c = 0.95;
          if (vK.x > 2.5) { a = 1.0 - smoothstep(0.35, 1.0, length(vQ)); }
          else if (vK.x > 0.5) { // torn into strands that part from the top down as it falls
            float y = vQ.y * 0.5 + 0.5, n = texture2D(uNoise, vec2(vQ.x * 0.16 + vK.w, y * 0.22 - vK.z * 0.16 + vK.w * 3.0)).r * 0.6 + texture2D(uNoise, vec2(vQ.x * 0.5 - vK.w, y * 0.55 - vK.z * 0.3)).r * 0.4;
            n = clamp((n - 0.5) * 2.4 + 0.5, 0.0, 1.0); float w = 1.0 - abs(vQ.x + (n - 0.5) * 0.5 * y) / (0.5 + 0.4 * (1.0 - y) * (1.0 - y)); a = smoothstep(0.0, 0.5, w * 0.8 + (n - 0.55) * 1.25 - vK.z * 0.6 - y * y * y * 0.35) * smoothstep(0.0, 0.08, y); c = 0.66 + 0.42 * n;
          } else { // foam: a broken edge running out, and flecks left behind inside it
            float r = length(vQ), n = texture2D(uNoise, vQ * 0.21 + vK.w).r * 0.55 + texture2D(uNoise, vQ * 0.6 - vK.w).r * 0.45; n = clamp((n - 0.5) * 2.4 + 0.5, 0.0, 1.0); float o = (r - 0.72 - (texture2D(uNoise, vQ * 0.1 + vK.w * 2.0).r - 0.5) * 0.5) * 5.5;
            a = smoothstep(0.0, 0.5, 0.62 * exp(-o * o) + 0.75 * exp(-r * r * 7.0) * (1.0 - vK.z) + 0.16 - (1.0 - n) * 0.85 - vK.z * 0.12) * (1.0 - smoothstep(0.85, 1.0, r)) * 0.7;
          }
          a *= vK.y; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.93, 0.965, 0.98) * c * uLight, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 59; scene.add(this.mesh); this.i = 0; this.now = 0; this.till = 0;
  }
  // k: how big, 1 for a rifle's round (some 1.2 m high). jet: how much of a column, 0 for none; out: how far the drops fly outward; high: how high; ring: how long the foam stays, s
  add(x, y, z, k = 1, { jet = 1, out = 1, high = 1, ring = 1.1 + 0.35 * k } = {}) {
    const A = this.geo.attributes, i = this.i, r = Math.random; this.i = (i + 1) % MAX;
    A.at.setXYZW(i, x, y, z, k); A.how.setXYZW(i, this.now, r(), jet, out); A.form.setXY(i, high, ring);
    for (const [n, s] of [['at', 4], ['how', 4], ['form', 2]]) { const a = A[n]; a.addUpdateRange(i * s, s); a.needsUpdate = true; }
    if (this.geo.instanceCount < MAX) this.geo.instanceCount = Math.max(this.geo.instanceCount, i + 1);
    this.till = Math.max(this.till, this.now + Math.max(ring, Math.sqrt(24.5 * k) * high / 4.9 * 1.15) + 0.1); this.mesh.visible = true;
  }
  update(dt, light = 1) {
    if (!this.mesh.visible) return; this.now += dt; this.u.uNow.value = this.now; this.u.uLight.value = light;
    if (this.now > this.till) { this.mesh.visible = false; this.now = this.till = 0; this.i = 0; this.geo.instanceCount = 0; } // (all quiet: the clock starts over, so that it never runs into big numbers)
  }
}
