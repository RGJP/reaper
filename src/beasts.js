// The shapes and coats of the wild things: each part is a smooth skin drawn over rings along the line of a body, neck,
// head or limb, coloured point by point (dark along the back, pale beneath), and covered in photographed fibre combed
// the way hair lies. Everything faces -z. See wildlife.js (how they move) and lakelife.js (the birds).
import * as THREE from 'three';
import { ANY_GLSL, LAY, SHEEN_GLSL, surfUniforms } from './surface.js';
import { HEAT } from './body.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const cols = new Map(), C = (c) => { let k = cols.get(c); if (!k) cols.set(c, (k = new THREE.Color(c))); return k; };
const _c = new THREE.Color();

class Skin {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.f = []; this.i = []; }
  // rings: [x, y, z, half-width, half-height above the line, below it], from the tail end forward (or from the top of a
  // leg down). coat(c, up, t, x, y, z) colours a point: up is 1 along the back and -1 beneath. fur: 1 hair, 0 bare.
  tube(rings, coat, { seg = 12, fur = 1 } = {}) {
    const base = this.p.length / 3, N = seg + 1, P = [], len = [0], R = rings.length;
    for (let r = 1; r < R; r++) len.push(len[r - 1] + Math.hypot(rings[r][1] - rings[r - 1][1], rings[r][2] - rings[r - 1][2]));
    rings.forEach(([x, y, z, w, a, b = a], r) => {
      const q = rings[Math.min(R - 1, r + 1)], o = rings[Math.max(0, r - 1)]; let ty = q[1] - o[1], tz = q[2] - o[2]; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l;
      for (let i = 0; i < N; i++) {
        const t = i / seg * Math.PI * 2, up = Math.cos(t), sd = Math.sin(t), h = (up > 0 ? a : b) * up, v = V(x + sd * w, y - tz * h, z + ty * h);
        P.push(v); this.p.push(v.x, v.y, v.z); coat(_c, up, len[r] / len[R - 1], v.x, v.y, v.z); this.c.push(_c.r, _c.g, _c.b);
        this.u.push(i / seg * (w + a) * 3.2, len[r]); this.f.push(fur); this.n.push(0, 0, 0);
      }
    });
    const nn = P.map(() => V(0, 0, 0)), e = V(0, 0, 0), g = V(0, 0, 0), T = [];
    for (let r = 0; r < R - 1; r++) for (let i = 0; i < seg; i++) { const a = r * N + i, b = a + N; T.push(a, b, a + 1, a + 1, b, b + 1); }
    let vol = 0; const mid = V(0, 0, 0); for (const v of P) mid.addScaledVector(v, 1 / P.length);
    for (let k = 0; k < T.length; k += 3) { const [a, b, d] = [P[T[k]], P[T[k + 1]], P[T[k + 2]]]; e.copy(b).sub(a).cross(g.copy(d).sub(a)); for (let j = 0; j < 3; j++) nn[T[k + j]].add(e); vol += e.dot(g.copy(a).sub(mid)); }
    const s = vol < 0 ? -1 : 1; for (let k = 0; k < T.length; k += 3) this.i.push(base + T[k], base + T[k + (s > 0 ? 1 : 2)], base + T[k + (s > 0 ? 2 : 1)]);
    for (let r = 0; r < R; r++) { nn[r * N].add(nn[r * N + seg]); nn[r * N + seg].copy(nn[r * N]); }
    nn.forEach((n, k) => { n.normalize().multiplyScalar(s); this.n[(base + k) * 3] = n.x; this.n[(base + k) * 3 + 1] = n.y; this.n[(base + k) * 3 + 2] = n.z; });
    return this;
  }
  add(geo, color, at, { r = [0, 0, 0], s = [1, 1, 1], fur = 0 } = {}) {
    const m = new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s)), k = new THREE.Matrix3().getNormalMatrix(m);
    const base = this.p.length / 3, P = geo.attributes.position, N = geo.attributes.normal, c = C(color), v = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); this.u.push(v.x + v.z, v.y);
      v.fromBufferAttribute(N, i).applyMatrix3(k).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(c.r, c.g, c.b); this.f.push(fur);
    }
    for (let i = 0, n = geo.index ? geo.index.count : P.count; i < n; i++) this.i.push(base + (geo.index ? geo.index.getX(i) : i));
    return this;
  }
  // hair: how long it is, in metres. Four more layers of the skin stand off it, each combed back a little further, and
  // the material lets only the strands through, fewer the further out: a soft, broken edge in place of a hard one.
  // `bare` is how much of the index is the skin alone, all that is drawn from afar (wildlife.js draw).
  geometry(hair = 0) {
    const n = this.p.length / 3, bare = this.i.length, sh = new Array(n).fill(0), P = this.p, N = this.n, ix = this.i.slice();
    if (hair) for (let l = 1; l <= 4; l++) {
      const s = l / 4, at = P.length / 3;
      for (let k = 0; k < n; k++) {
        const f = this.f[k] * hair * s; P.push(P[k * 3] + N[k * 3] * f, P[k * 3 + 1] + (N[k * 3 + 1] - 0.45 * s) * f, P[k * 3 + 2] + (N[k * 3 + 2] + 0.9 * s) * f); N.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]);
        this.c.push(this.c[k * 3], this.c[k * 3 + 1], this.c[k * 3 + 2]); this.u.push(this.u[k * 2], this.u[k * 2 + 1]); this.f.push(this.f[k]); sh.push(s);
      }
      for (let k = 0; k < bare; k += 3) if (this.f[ix[k]] > 0.9) this.i.push(at + ix[k], at + ix[k + 1], at + ix[k + 2]);
    }
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('fuv', this.u, 2); f('fur', this.f, 1); f('shell', sh, 1); g.setIndex(this.i); g.userData.bare = bare; g.computeBoundingSphere(); return g;
  }
}
const BALL = new THREE.SphereGeometry(1, 10, 8), SPIKE = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
const LEAF = new THREE.LatheGeometry([[0, 0], [0.42, 0.12], [0.55, 0.38], [0.42, 0.68], [0.17, 0.92], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
// the usual coat: dark along the spine, pale beneath, and a little uneven everywhere
const coat = (mid, back, belly, extra = null) => (c, up, t, x, y, z) => {
  c.copy(C(mid)).lerp(C(back), 0.75 * ss(0.45, 1, up)).lerp(C(belly), ss(-0.35, -0.85, up)).multiplyScalar(0.94 + 0.12 * Math.sin(x * 31 + z * 23 + Math.sin(y * 29)));
  if (extra) extra(c, up, t, x, y, z);
};
// the same rings, larger by k about a point in the middle plane
const grow = (k, y0, z0, rings) => rings.map(([x, y, z, w, a, b = a]) => [x * k, y0 + (y - y0) * k, z0 + (z - z0) * k, w * k, a * k, b * k]);
// antler or tusk: a curve tapering to its point
function horn(S, pts, r, color) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 9, r, 5), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const k = Math.floor(i / 6) / 9, q = g.parameters.path.getPointAt(k), f = 1 - 0.8 * k * k; P.setXYZ(i, q.x + (P.getX(i) - q.x) * f, q.y + (P.getY(i) - q.y) * f, q.z + (P.getZ(i) - q.z) * f); }
  S.add(g, color, [0, 0, 0], { fur: 0.5 });
}

// a leg in two parts, hanging from its top: `up` to the elbow or stifle, `low` to the ground, with its knee or hock, the
// joint above the foot, and a cloven hoof or a paw. k: thickness.
function leg(L1, L2, hind, k, tone, foot, paw, hair = 0.01) {
  const U = new Skin(), W = new Skin(), sh = hind ? 1.25 : 1, h = hind ? 0.012 * k : 0;
  const cu = coat(tone[0], tone[0], tone[0]), cl = coat(tone[0], tone[2], tone[0], (c, up, t) => c.lerp(C(tone[2]), 0.5 * ss(0.4, 1, t)));
  U.tube([[0, 0.2 * k, 0, 0.008 * k, 0.03 * k], [0, 0.15 * k, 0, 0.034 * k, 0.09 * k * sh, 0.1 * k * sh], [0, 0.04 * k, 0, 0.054 * k, 0.118 * k * sh, 0.13 * k * sh], [0, -L1 * 0.12, 0, 0.056 * k, 0.108 * k * sh, 0.12 * k * sh], [0, -L1 * 0.4, h, 0.049 * k, 0.074 * k * sh, 0.088 * k * sh],
    [0, -L1 * 0.7, h, 0.04 * k, 0.05 * k * sh, 0.056 * k * sh], [0, -L1, 0, 0.032 * k, 0.038 * k, 0.041 * k], [0, -L1 - 0.02 * k, 0, 0.02 * k, 0.024 * k]], cu, { seg: 10 });
  const b = hind ? 0.045 * k : 0, y = (f) => -L2 * f;
  W.tube([[0, 0.02 * k, 0, 0.02 * k, 0.025 * k], [0, 0, 0, 0.031 * k, 0.037 * k], [0, y(0.14), b * 0.8, 0.028 * k, 0.03 * k, 0.034 * k], [0, y(0.26), b, 0.022 * k, 0.024 * k, 0.027 * k], [0, y(0.55), b * 0.55, 0.0185 * k, 0.0205 * k],
    [0, y(0.8), b * 0.15, 0.0195 * k, 0.021 * k, 0.023 * k], [0, y(0.87), 0, 0.024 * k, 0.025 * k, 0.028 * k], [0, y(0.93), -0.012 * k, 0.021 * k, 0.023 * k], [0, y(0.96), -0.018 * k, 0.018 * k, 0.02 * k]], cl, { seg: 9 });
  if (paw) {
    W.add(BALL, foot, [0, -L2 + 0.02, -0.022], { s: [0.03, 0.02, 0.044], fur: 1 });
    for (const e of [-0.016, 0, 0.016]) W.add(BALL, foot, [e, -L2 + 0.013, -0.056 + Math.abs(e) * 0.6], { s: [0.011, 0.012, 0.016], fur: 1 });
  } else for (const e of [-1, 1]) {
    W.tube([[e * 0.013 * k, y(0.93), -0.014 * k, 0.012 * k, 0.018 * k, 0.02 * k], [e * 0.015 * k, y(0.975), -0.024 * k, 0.0145 * k, 0.03 * k, 0.021 * k], [e * 0.015 * k, -L2, -0.03 * k, 0.015 * k, 0.038 * k, 0.02 * k], [e * 0.015 * k, -L2 - 0.001, -0.03 * k, 0.001, 0.001]], (c) => c.copy(C(foot)), { seg: 7, fur: 0 });
  }
  return { up: U.geometry(hair), low: W.geometry(hair * 0.4) };
}
const eyes = (S, x, y, z, r) => { for (const s of [-1, 1]) S.add(BALL, '#0b0806', [s * x, y, z], { s: [r * 0.6, r, r] }); };
const ears = (S, x, y, z, w, h, lean, out, inner, tilt = 0) => {
  for (const s of [-1, 1]) {
    S.add(LEAF, out, [s * x, y, z], { r: [tilt, s * 0.5, -s * lean], s: [w, h, w * 0.42], fur: 1 });
    S.add(LEAF, inner, [s * x * 1.02, y + h * 0.1, z - w * 0.24], { r: [tilt, s * 0.5, -s * lean], s: [w * 0.62, h * 0.8, w * 0.2], fur: 1 });
  }
};

export const BEASTS = {
  deer() {
    const body = new Skin(), neck = new Skin(), rack = new Skin(), M = '#7f6a52', B = '#4a3a2c', P = '#c4b397';
    body.tube([[0, 1.05, 0.655, 0.02, 0.03], [0, 1.03, 0.63, 0.075, 0.1, 0.11], [0, 1.0, 0.56, 0.135, 0.165, 0.17], [0, 0.985, 0.43, 0.168, 0.195, 0.175], [0, 0.985, 0.26, 0.174, 0.182, 0.172], [0, 0.98, 0.05, 0.186, 0.17, 0.212],
      [0, 0.985, -0.16, 0.184, 0.178, 0.23], [0, 0.995, -0.34, 0.176, 0.205, 0.245], [0, 1.0, -0.47, 0.15, 0.2, 0.225], [0, 1.01, -0.56, 0.1, 0.14, 0.17], [0, 1.02, -0.61, 0.03, 0.05, 0.06]],
    coat(M, B, P, (c, up, t, x, y, z) => c.lerp(C('#e9e0cf'), ss(0.56, 0.64, z) * ss(0.02, 0.06, 0.13 - Math.abs(x)) * 0.9)), { seg: 18 });
    body.tube([[0, 0.9, 0.71, 0.006, 0.006], [0, 0.95, 0.705, 0.035, 0.014], [0, 1.05, 0.67, 0.045, 0.02], [0, 1.1, 0.63, 0.03, 0.02]], coat(B, B, '#f0ebe0'), { seg: 8 });
    neck.tube([[0, -0.15, 0.13, 0.05, 0.06], [0, -0.1, 0.07, 0.135, 0.16, 0.2], [0, 0.03, -0.03, 0.118, 0.14, 0.175], [0, 0.17, -0.12, 0.093, 0.11, 0.13], [0, 0.3, -0.195, 0.076, 0.088, 0.1], [0, 0.4, -0.25, 0.067, 0.072, 0.075], [0, 0.45, -0.28, 0.03, 0.03]],
      coat(M, B, '#a98c68', (c, up, t) => c.lerp(C('#e4d9c5'), ss(-0.6, -0.95, up) * ss(0.62, 0.8, t) * 0.8)), { seg: 14 });
    neck.tube(grow(1.14, 0.45, -0.22, [[0, 0.452, -0.195, 0.02, 0.02], [0, 0.462, -0.225, 0.05, 0.04, 0.06], [0, 0.455, -0.285, 0.061, 0.052, 0.074], [0, 0.435, -0.345, 0.056, 0.047, 0.066], [0, 0.405, -0.41, 0.04, 0.037, 0.046], [0, 0.375, -0.475, 0.032, 0.031, 0.034],
      [0, 0.35, -0.53, 0.031, 0.029, 0.031], [0, 0.338, -0.555, 0.023, 0.02, 0.022], [0, 0.333, -0.565, 0.004, 0.004]]),
    coat('#76614a', '#493a2d', '#d6cab4', (c, up, t) => { c.lerp(C('#cfc0a6'), ss(0.72, 0.8, t) * ss(0.95, 0.86, t) * 0.75); c.lerp(C('#17110d'), ss(0.9, 0.95, t) * ss(-0.5, 0, up)); }), { seg: 14 });
    eyes(neck, 0.0605, 0.464, -0.34, 0.016); ears(neck, 0.052, 0.495, -0.235, 0.085, 0.19, 1.0, '#66543f', '#d6c6ab', -0.15);
    neck.add(BALL, '#0f0b09', [0, 0.336, -0.606], { s: [0.022, 0.015, 0.012] });
    const A = '#9a8264', tines = [[[0.05, 0.56, -0.215], [0.075, 0.64, -0.34]], [[0.17, 0.71, -0.18], [0.16, 0.87, -0.15]], [[0.235, 0.81, -0.24], [0.26, 0.97, -0.2]]];
    for (const s of [-1, 1]) {
      horn(rack, [[s * 0.03, 0.5, -0.24], [s * 0.085, 0.62, -0.19], [s * 0.2, 0.74, -0.18], [s * 0.25, 0.86, -0.3], [s * 0.2, 0.93, -0.42]], 0.0155, A);
      for (const [a, b] of tines) horn(rack, [[s * a[0], a[1], a[2]], [s * (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.02, (a[2] + b[2]) / 2], [s * b[0], b[1], b[2]]], 0.0105, A);
    }
    const T = [M, '#c7b08e', '#5a4a39'];
    return { body: body.geometry(0.016), neck: neck.geometry(0.018), rack: rack.geometry(), front: leg(0.42, 0.48, false, 1, T, '#1a1512'), hind: leg(0.42, 0.48, true, 1.08, T, '#1a1512') };
  },
  boar() {
    const body = new Skin(), neck = new Skin(), M = '#463a2f', B = '#231c17', P = '#5b4c3e';
    body.tube([[0, 0.63, 0.6, 0.02, 0.03], [0, 0.625, 0.56, 0.095, 0.1, 0.11], [0, 0.615, 0.44, 0.17, 0.165, 0.18], [0, 0.61, 0.25, 0.2, 0.2, 0.215], [0, 0.605, 0.04, 0.218, 0.225, 0.245], [0, 0.61, -0.17, 0.225, 0.275, 0.245],
      [0, 0.62, -0.33, 0.205, 0.265, 0.23], [0, 0.62, -0.47, 0.16, 0.19, 0.18], [0, 0.61, -0.54, 0.05, 0.06, 0.06]], coat(M, B, P), { seg: 18 });
    for (let i = 0; i < 26; i++) { // the bristling mane
      const z = 0.3 - i * 0.03, k = Math.sin(Math.PI * Math.min(1, (i + 3) / 26));
      body.add(SPIKE, B, [Math.sin(i * 7) * 0.016, 0.755 + 0.085 * k, z], { r: [0.85, 0, Math.sin(i * 5) * 0.25], s: [0.014, 0.115 * (0.6 + 0.6 * k), 0.03], fur: 1 });
    }
    body.tube([[0, 0.45, 0.66, 0.014, 0.014], [0, 0.5, 0.65, 0.009, 0.009], [0, 0.6, 0.62, 0.012, 0.012], [0, 0.68, 0.57, 0.018, 0.018]], coat(M, B, M), { seg: 6 });
    neck.tube([[0, 0.0, 0.17, 0.08, 0.1], [0, 0.01, 0.1, 0.19, 0.22, 0.19], [0, 0, -0.03, 0.185, 0.2, 0.19], [0, -0.025, -0.14, 0.16, 0.16, 0.165], [0, -0.055, -0.24, 0.118, 0.112, 0.13], [0, -0.08, -0.34, 0.076, 0.07, 0.09],
      [0, -0.1, -0.43, 0.056, 0.052, 0.06], [0, -0.108, -0.5, 0.052, 0.049, 0.05], [0, -0.108, -0.525, 0.056, 0.053, 0.053], [0, -0.108, -0.534, 0.004, 0.004]],
    coat(M, B, P, (c, up, t) => c.lerp(C('#7b655a'), ss(0.93, 0.97, t)).lerp(C('#6b5b4c'), 0.5 * ss(0.55, 0.75, t) * ss(0.92, 0.8, t))), { seg: 16 });
    for (const s of [-1, 1]) {
      neck.add(BALL, '#241a16', [s * 0.02, -0.105, -0.534], { s: [0.011, 0.014, 0.004] });
      horn(neck, [[s * 0.045, -0.145, -0.38], [s * 0.088, -0.135, -0.41], [s * 0.1, -0.075, -0.405], [s * 0.088, -0.03, -0.38]], 0.0115, '#ddd2b8');
    }
    eyes(neck, 0.099, 0.012, -0.255, 0.012); ears(neck, 0.1, 0.12, -0.1, 0.085, 0.14, 0.45, '#2c241d', '#6d5a4c', -0.35);
    const T = [M, '#54463a', '#241d18'];
    return { body: body.geometry(0.034), neck: neck.geometry(0.022), front: leg(0.23, 0.25, false, 0.95, T, '#15110e', false, 0.02), hind: leg(0.23, 0.25, true, 1, T, '#15110e', false, 0.02) };
  },
  coyote() {
    const body = new Skin(), neck = new Skin(), M = '#94866f', B = '#4f463b', P = '#d2c8b4';
    body.tube([[0, 0.575, 0.45, 0.02, 0.03], [0, 0.575, 0.42, 0.065, 0.075, 0.08], [0, 0.57, 0.33, 0.095, 0.1, 0.11], [0, 0.57, 0.17, 0.094, 0.1, 0.095], [0, 0.565, 0, 0.106, 0.105, 0.125], [0, 0.565, -0.17, 0.112, 0.118, 0.16],
      [0, 0.57, -0.3, 0.1, 0.115, 0.155], [0, 0.58, -0.39, 0.07, 0.085, 0.11], [0, 0.585, -0.43, 0.02, 0.03]], coat(M, B, P, (c, up) => c.lerp(C('#a07a55'), 0.35 * ss(0.1, 0.5, 0.5 - Math.abs(up - 0.1)))), { seg: 16 });
    body.tube([[0, 0.2, 0.7, 0.006, 0.006], [0, 0.25, 0.695, 0.036, 0.036], [0, 0.34, 0.665, 0.052, 0.052], [0, 0.45, 0.6, 0.05, 0.05], [0, 0.54, 0.51, 0.036, 0.036], [0, 0.6, 0.42, 0.028, 0.028]],
      (c, up, t) => c.copy(C('#1d1813')).lerp(C(M), ss(0.1, 0.35, t)).lerp(C(B), 0.4 * ss(0.3, 1, up)), { seg: 10 });
    neck.tube([[0, -0.08, 0.14, 0.04, 0.05], [0, -0.05, 0.09, 0.1, 0.12, 0.15], [0, 0.05, -0.01, 0.1, 0.11, 0.135], [0, 0.14, -0.09, 0.086, 0.09, 0.105], [0, 0.2, -0.15, 0.06, 0.06]], coat(M, B, P), { seg: 13 });
    neck.tube(grow(1.18, 0.22, -0.13, [[0, 0.232, -0.09, 0.015, 0.02], [0, 0.236, -0.12, 0.052, 0.044, 0.056], [0, 0.23, -0.175, 0.068, 0.052, 0.062], [0, 0.212, -0.225, 0.056, 0.044, 0.05], [0, 0.189, -0.262, 0.036, 0.031, 0.036], [0, 0.173, -0.31, 0.027, 0.025, 0.028],
      [0, 0.162, -0.352, 0.022, 0.02, 0.022], [0, 0.159, -0.37, 0.004, 0.004]]), coat('#92795c', '#665645', '#ddd4c2', (c, up, t) => c.lerp(C('#e4dac6'), ss(0.5, 0.65, t) * ss(0.3, -0.3, up) * 0.8)), { seg: 13 });
    eyes(neck, 0.053, 0.234, -0.236, 0.0105); neck.add(BALL, '#0d0a09', [0, 0.158, -0.412], { s: [0.015, 0.012, 0.012] }); ears(neck, 0.052, 0.272, -0.15, 0.085, 0.13, 0.28, '#7d6750', '#d9ccb4', -0.05);
    const T = [M, '#d3c5aa', '#a18a6c'];
    return { body: body.geometry(0.026), neck: neck.geometry(0.02), front: leg(0.23, 0.25, false, 0.62, T, '#857158', true, 0.014), hind: leg(0.23, 0.25, true, 0.72, T, '#857158', true, 0.014) };
  },
};

// a hare, sat or bounding: nearly white, as the ground it lives on gives it its colour
export function hareGeometry() {
  const S = new Skin(), W = '#f2ece2', P = '#ffffff', k = coat(W, '#a39a8e', P);
  S.tube([[0, 0.14, 0.215, 0.02, 0.02], [0, 0.145, 0.18, 0.07, 0.075, 0.08], [0, 0.165, 0.09, 0.094, 0.105, 0.115], [0, 0.17, -0.01, 0.09, 0.1, 0.11], [0, 0.175, -0.1, 0.07, 0.075, 0.09], [0, 0.205, -0.15, 0.05, 0.05, 0.06], [0, 0.23, -0.18, 0.02, 0.02]], k, { seg: 13 });
  S.tube([[0, 0.262, -0.09, 0.015, 0.015], [0, 0.268, -0.12, 0.042, 0.04, 0.045], [0, 0.262, -0.165, 0.046, 0.042, 0.045], [0, 0.245, -0.205, 0.034, 0.032, 0.034], [0, 0.23, -0.235, 0.02, 0.019, 0.02], [0, 0.226, -0.245, 0.004, 0.004]], k, { seg: 11 });
  eyes(S, 0.041, 0.272, -0.18, 0.0105); S.add(BALL, '#6b4a40', [0, 0.236, -0.243], { s: [0.007, 0.005, 0.005] });
  for (const s of [-1, 1]) {
    const r = [0.45, s * 0.4, -s * 0.16];
    S.add(LEAF, W, [s * 0.02, 0.295, -0.115], { r, s: [0.052, 0.17, 0.02], fur: 1 }); S.add(LEAF, '#cdb3a4', [s * 0.021, 0.31, -0.121], { r, s: [0.03, 0.13, 0.009], fur: 1 }); S.add(BALL, '#1c1714', [s * 0.046, 0.442, -0.047], { s: [0.007, 0.02, 0.007], fur: 1 });
    S.add(BALL, W, [s * 0.066, 0.11, 0.1], { r: [0.3, 0, 0], s: [0.038, 0.085, 0.1], fur: 1 }); S.add(BALL, W, [s * 0.066, 0.022, 0.05], { s: [0.024, 0.021, 0.095], fur: 1 }); // haunch and long hind foot
    S.tube([[s * 0.035, 0.15, -0.105, 0.026, 0.03], [s * 0.035, 0.08, -0.115, 0.018, 0.02], [s * 0.035, 0.02, -0.12, 0.016, 0.018], [s * 0.035, 0.004, -0.135, 0.017, 0.026]], k, { seg: 7 });
  }
  S.add(BALL, P, [0, 0.18, 0.215], { s: [0.028, 0.034, 0.024], fur: 1 }); return S.geometry(0.015);
}

// ---- birds ----
export function duckGeometry() { // a mallard drake on the water
  const S = new Skin();
  S.tube([[0, 0.125, 0.275, 0.006, 0.004], [0, 0.112, 0.225, 0.034, 0.016, 0.02], [0, 0.085, 0.16, 0.068, 0.045, 0.05], [0, 0.065, 0.06, 0.102, 0.066, 0.065], [0, 0.058, -0.05, 0.112, 0.07, 0.07], [0, 0.062, -0.13, 0.092, 0.062, 0.065], [0, 0.075, -0.185, 0.05, 0.04, 0.045], [0, 0.085, -0.205, 0.01, 0.01]], (c, up, t, x, y, z) => {
    c.copy(C('#a9a59c')).lerp(C('#5f5347'), 0.8 * ss(0.35, 0.8, up)); c.lerp(C('#3b241a'), ss(-0.07, -0.12, z)); c.lerp(C('#141515'), ss(0.13, 0.17, z) * ss(0.24, 0.21, z)); c.lerp(C('#e8e5dc'), ss(0.21, 0.24, z));
    if (Math.abs(z - 0.06) < 0.03 && up > -0.1 && up < 0.35) c.copy(C('#2f4f8a'));
  }, { seg: 14 });
  S.tube([[0, 0.075, -0.115, 0.03, 0.03], [0, 0.115, -0.14, 0.041, 0.04], [0, 0.15, -0.152, 0.032, 0.033], [0, 0.185, -0.158, 0.034, 0.036], [0, 0.208, -0.175, 0.036, 0.034, 0.034], [0, 0.205, -0.21, 0.025, 0.022, 0.024], [0, 0.198, -0.226, 0.006, 0.006]],
    (c, up, t, x, y) => c.copy(C('#3b241a')).lerp(C('#e6e4dc'), ss(0.13, 0.138, y)).lerp(C('#16402a'), ss(0.146, 0.152, y)), { seg: 12, fur: 0.5 });
  S.tube([[0, 0.2, -0.215, 0.013, 0.012, 0.01], [0, 0.192, -0.245, 0.0145, 0.007, 0.007], [0, 0.187, -0.272, 0.017, 0.005, 0.005], [0, 0.186, -0.284, 0.004, 0.002]], (c) => c.copy(C('#b8a03a')), { seg: 8, fur: 0 });
  eyes(S, 0.0315, 0.215, -0.193, 0.0055); return S.geometry();
}
export function heronGeometry() { // standing in the shallows, neck folded, waiting
  const S = new Skin(), W = '#dfe1df';
  S.tube([[0, 0.6, 0.27, 0.008, 0.006], [0, 0.66, 0.2, 0.045, 0.03], [0, 0.74, 0.09, 0.088, 0.075, 0.075], [0, 0.82, -0.03, 0.1, 0.09, 0.1], [0, 0.88, -0.12, 0.07, 0.065, 0.075], [0, 0.91, -0.17, 0.03, 0.03]], coat('#8f979c', '#737c82', W, (c, up, t) => c.lerp(C('#3f474d'), ss(0.35, 0.05, t))), { seg: 13 });
  S.tube([[0, 0.86, -0.1, 0.045, 0.05], [0, 0.93, -0.19, 0.036, 0.038], [0, 1.0, -0.2, 0.026, 0.027], [0, 1.07, -0.155, 0.021, 0.022], [0, 1.14, -0.14, 0.02, 0.021], [0, 1.195, -0.17, 0.023, 0.023], [0, 1.21, -0.21, 0.026, 0.024, 0.024], [0, 1.2, -0.255, 0.017, 0.015], [0, 1.197, -0.27, 0.004, 0.004]],
    (c, up, t) => c.copy(C(W)).lerp(C('#24282b'), Math.max(ss(-0.75, -0.95, up) * 0.6 * ss(0.75, 0.6, t), ss(0.72, 0.8, t) * ss(0.35, 0.7, up) * ss(0.97, 0.9, t))), { seg: 11 });
  S.add(SPIKE, '#1c1f21', [0, 1.21, -0.17], { r: [2.05, 0, 0], s: [0.007, 0.15, 0.007] });
  S.tube([[0, 1.2, -0.25, 0.012, 0.012], [0, 1.193, -0.32, 0.008, 0.009], [0, 1.186, -0.41, 0.002, 0.002]], (c) => c.copy(C('#b8923a')), { seg: 7, fur: 0 }); eyes(S, 0.0215, 1.212, -0.235, 0.0055);
  for (const s of [-1, 1]) S.tube([[s * 0.035, 0.76, 0.03, 0.022, 0.026], [s * 0.037, 0.62, 0.02, 0.011, 0.012], [s * 0.04, 0.4, 0.045, 0.0085, 0.0085], [s * 0.04, 0.37, 0.045, 0.012, 0.012], [s * 0.04, 0.2, 0.03, 0.007, 0.007], [s * 0.04, 0, 0.02, 0.008, 0.008]], (c) => c.copy(C('#6f6650')), { seg: 7, fur: 0 });
  return S.geometry();
}
export function gullGeometry() { // (its wings are apart, so they can beat: lakelife.js)
  const S = new Skin();
  S.tube([[0, 0.012, 0.31, 0.045, 0.003], [0, 0.01, 0.24, 0.04, 0.012], [0, 0.005, 0.15, 0.04, 0.034, 0.03], [0, 0, 0.03, 0.058, 0.052, 0.05], [0, 0, -0.08, 0.055, 0.05, 0.05], [0, 0.012, -0.145, 0.04, 0.038, 0.036], [0, 0.022, -0.19, 0.036, 0.036, 0.033], [0, 0.017, -0.225, 0.02, 0.02], [0, 0.014, -0.238, 0.005, 0.005]],
    (c, up, t, x, y, z) => c.copy(C('#e8eae8')).lerp(C('#aab1b6'), ss(0.45, 0.9, up) * ss(0.16, 0.1, z) * ss(-0.12, -0.08, z)), { seg: 12 });
  S.tube([[0, 0.015, -0.23, 0.009, 0.01], [0, 0.011, -0.265, 0.006, 0.008], [0, 0.004, -0.282, 0.002, 0.002]], (c) => c.copy(C('#c99a2c')), { seg: 6, fur: 0 }); eyes(S, 0.031, 0.033, -0.2, 0.005); return S.geometry();
}

// Hair, feathers and bare skin: `fuv` runs round and along each part, so the fibre lies along the body and is stretched
// that way into strands. Warm-blooded, so bright through a thermal sight.
export function coatMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    surfUniforms(sh); sh.uniforms.uHeat = HEAT;
    sh.vertexShader = 'attribute vec2 fuv; attribute float fur, shell; varying vec2 vF; varying float vK, vS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = fuv; vK = fur; vS = shell;');
    sh.fragmentShader = 'varying vec2 vF; varying float vK, vS; uniform float uHeat;\n' + ANY_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q1 = vF.yx * vec2(2.4, 13.0), q2 = vF * vec2(1.7, 1.1) + 0.31, d1 = dFdx(q1), e1 = dFdy(q1), d2 = dFdx(q2), e2 = dFdy(q2);
      vec3 hr = anyR(q1, ${LAY.carpet}.0, d1, e1); float tuft = anyC(q2, ${LAY.knit}.0, d2, e2).g * 0.5 + anyR(q2, ${LAY.canvas}.0, d2, e2).z * 0.5;
      if (vS > 0.01) { // a layer of the coat: only the strands that reach this far out
        vec2 q3 = vF.yx * vec2(7.0, 42.0); if (anyR(q3, ${LAY.carpet}.0, dFdx(q3), dFdy(q3)).z * 0.75 + hr.z * 0.35 < 0.16 + vS * 0.62) discard;
      }
      diffuseColor.rgb *= mix(1.0, (0.42 + 1.05 * hr.z) * (0.55 + 0.6 * tuft) * mix(0.78, 1.28, vS), vK); float gloss = 0.55 * (1.0 - smoothstep(0.0, 0.4, vK));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), p1 = cross(b, normal), p2 = cross(normal, a), T = p1 * dFdx(vF.x) + p2 * dFdy(vF.x), B = p1 * dFdx(vF.y) + p2 * dFdy(vF.y);
        normal = normalize(normal + (B * hr.x * 0.4 + T * hr.y) * inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)) * vK * 0.7 * faceDirection); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_HEMI_LIGHTS > 0
      { // the light catches in the ends of the hairs round the edge
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * vK;
        reflectedLight.indirectDiffuse += (diffuseColor.rgb * hemisphereLights[0].skyColor * 0.25 + reflectedLight.directDiffuse * 0.6) * rim; }
      #endif
      ` + SHEEN_GLSL)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, LENS(vec3(0.74 + 0.1 * vNormal.z)), uHeat);\n #ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, FOG_COLOR, fogFactor * uHeat);\n #endif');
  };
  return m;
}
