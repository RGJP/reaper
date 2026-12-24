// What has come to rest on the bottom of the sea: shells, starfish, driftwood, broken planks, bottles, tyres, oil drums, and
// stumps of coral. Each lies half sunk in the sand and no higher than a diver's belly clears (0.3 m or so).
import * as THREE from 'three';
import { mulberry32 } from './util.js';

const quad = (t, a, b, c, d) => t.push(a, b, c, a, c, d);
// rings along x: [x, radius, y, z], n round
function tube(t, rings, n, closed = true) {
  const at = (k, i) => { const [x, r, y = 0, z = 0] = rings[k], a = i / n * Math.PI * 2; return [x, y + Math.cos(a) * r, z + Math.sin(a) * r]; };
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) quad(t, at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i));
  if (closed) for (const [k, s] of [[0, 1], [rings.length - 1, -1]]) { const [x, , y = 0, z = 0] = rings[k]; for (let i = 0; i < n; i++) t.push([x, y, z], at(k, s > 0 ? i + 1 : i), at(k, s > 0 ? i : i + 1)); }
  return t;
}
const grey = (c) => [c, c, c];

export function seabedGeos(build) {
  const r = mulberry32(5), G = {};
  { // a scallop, ribbed, hinge at the back
    const t = [], N = 9, at = (i, k) => { const a = (i / N - 0.5) * 2.7, rib = i % 2 ? 1 : 0.9, R = [0.08, 0.6, 1][k] * rib; return [Math.sin(a) * R, [0.26, 0.4, 0.04][k] * (i % 2 ? 1.12 : 0.9), 0.5 - Math.cos(a) * R * 1.05]; };
    for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) quad(t, at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)); t.push([-0.28, 0.1, 0.62], [0.28, 0.1, 0.62], [0, 0.3, 0.36]);
    G.shell = build(t, (x, y, z) => { const c = 0.72 + 0.35 * Math.sin(Math.hypot(x, z - 0.5) * 17); return [c + 0.08, c * 0.93, c * 0.85]; });
  }
  G.whelk = build(tube([], [[-1, 0.06], [-0.55, 0.2, 0.02], [-0.3, 0.42, 0.06], [-0.18, 0.33, 0.05], [0.05, 0.52, 0.1], [0.18, 0.4, 0.08], [0.4, 0.3, 0.06], [0.55, 0.2, 0.05], [0.7, 0.23, 0.05], [0.95, 0.03, 0.04]], 7, false), (x) => { const c = 0.85 + 0.3 * Math.sin(x * 14); return [c, c * 0.88, c * 0.76]; });
  { // a starfish, arms a little curled
    const t = [], P = (a, R, y) => [Math.cos(a) * R, y, Math.sin(a) * R];
    for (let i = 0; i < 5; i++) { const a = i * 1.2566, b = 0.6283, k = 0.14 * Math.sin(i * 2.4), tip = P(a + k, 1, 0.02), mid = P(a + k * 0.4, 0.55, 0.17), c = [0, 0.24, 0]; t.push(c, mid, P(a - b, 0.3, 0.02), c, P(a + b, 0.3, 0.02), mid, mid, tip, P(a - b, 0.3, 0.02), mid, P(a + b, 0.3, 0.02), tip); }
    G.star = build(t, (x, y) => grey(0.7 + y * 2));
  }
  { // driftwood: a bent trunk with the stubs of its branches
    const t = [], R = []; for (let i = 0; i < 8; i++) { const u = i / 7; R.push([u * 2 - 1, (0.105 - 0.055 * u) * (0.88 + r() * 0.24), 0.05 * Math.sin(u * 5), 0.16 * Math.sin(u * 3.4)]); } tube(t, R, 6);
    for (const [x, z, dx, dy, dz, w] of [[-0.35, 0.12, 0.3, 0.1, 0.42, 0.05], [0.25, 0.13, 0.26, 0.13, -0.36, 0.04], [0.6, 0.05, 0.3, 0.05, 0.3, 0.03]]) {
      const a = (k, i) => { const q = i / 4 * 6.283; return [x + dx * k + Math.cos(q) * w * (1 - k * 0.65) * 0.8, 0.02 + dy * k + Math.sin(q) * w * (1 - k * 0.65), z + dz * k + Math.cos(q) * w * 0.4 * (1 - k * 0.65)]; };
      for (let i = 0; i < 4; i++) dz < 0 ? quad(t, a(0, i), a(1, i), a(1, i + 1), a(0, i + 1)) : quad(t, a(0, i), a(0, i + 1), a(1, i + 1), a(1, i));
    }
    G.log = build(t, (x, y, z) => { const c = 0.8 + 0.3 * Math.sin(z * 60 + y * 47) + 0.1 * Math.sin(x * 9); return [c, c * 0.92, c * 0.82]; });
  }
  { // a ship's plank, snapped off jagged
    const t = [], e = [[-1, -0.7], [-0.86, -0.2], [-1.06, 0.3], [-0.9, 1]], f = [[0.94, -0.8], [1.08, -0.3], [0.88, 0.25], [1, 0.9]], w = 0.11, h = 0.024;
    for (const [y, s] of [[h, 1], [-h, -1]]) for (let i = 0; i < 3; i++) { const a = (q) => [q[0], y, q[1] * w]; s > 0 ? quad(t, a(e[i]), a(e[i + 1]), a(f[i + 1]), a(f[i])) : quad(t, a(e[i]), a(f[i]), a(f[i + 1]), a(e[i + 1])); }
    const ring = [...e, ...f.slice().reverse()]; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; quad(t, [a[0], h, a[1] * w], [a[0], -h, a[1] * w], [b[0], -h, b[1] * w], [b[0], h, b[1] * w]); }
    G.plank = build(t, (x, y, z) => { const c = (y > 0 ? 1 : 0.6) * (0.85 + 0.25 * Math.sin(z * 75 + x)); return [c, c * 0.9, c * 0.78]; });
  }
  G.bottle = build(tube([], [[-0.5, 0.13], [-0.47, 0.15], [0.08, 0.15], [0.2, 0.11], [0.28, 0.055], [0.44, 0.05], [0.45, 0.065], [0.5, 0.06]], 8), (x, y) => grey(0.7 + y * 2.5));
  G.drum = build(tube([], [[-0.44, 0.285], [-0.42, 0.3], [-0.16, 0.285], [-0.145, 0.302], [-0.13, 0.285], [0.13, 0.285], [0.145, 0.302], [0.16, 0.285], [0.42, 0.3], [0.44, 0.27]], 14), (x, y, z) => { const k = Math.sin(x * 13 + y * 9) * Math.sin(z * 17 + x * 5) > 0.05; return k ? [0.95, 0.6, 0.42] : [0.6, 0.62, 0.56]; }); // rusted through its paint
  { // a tyre, flat on its side
    const t = [], N = 14, S = [[0.2, 0.09], [0.24, 0.1], [0.33, 0.085], [0.35, 0.03], [0.35, -0.05], [0.2, -0.05]], at = (i, k) => { const a = i / N * 6.2832, [R, y] = S[k]; return [Math.cos(a) * R, y, Math.sin(a) * R]; };
    for (let i = 0; i < N; i++) for (let k = 0; k < S.length - 1; k++) quad(t, at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1));
    G.tyre = build(t, (x, y, z) => grey(0.8 + 0.25 * Math.sin(Math.atan2(z, x) * 14) * (Math.hypot(x, z) > 0.3 ? 1 : 0)));
  }
  { // a stump of coral: blunt fingers spreading from one foot
    const t = []; for (let b = 0; b < 11; b++) {
      const a = b * 2.4, o = 0.15 + (b / 11) * 0.75, h = 1 - o * 0.45 - r() * 0.2, w = 0.1 + r() * 0.04, k = [0, 0.55, 1], at = (j, i) => { const u = k[j], q = i / 4 * 6.283, ww = w * [0.75, 1, 0.55][j]; return [Math.cos(a) * o * (0.25 + 0.75 * u) * 0.85 + Math.cos(q) * ww, h * u, Math.sin(a) * o * (0.25 + 0.75 * u) * 0.85 + Math.sin(q) * ww]; };
      for (let i = 0; i < 4; i++) { for (let j = 0; j < 2; j++) quad(t, at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1)); if (i < 2) t.push(at(2, i * 2), at(2, i * 2 + 2), at(2, (i * 2 + 1) % 4)); }
    }
    G.coral = build(t, (x, y) => grey(0.4 + y * 0.85));
  }
  return G;
}
export const SEABED_MAX = { shell: 540, whelk: 280, star: 100, log: 58, plank: 120, bottle: 68, drum: 27, tyre: 27, coral: 200 };

// What there is in one square. spot(n): a place in it {x, y, z, d}; add(kind, spot, size, sink, colour [h, s, l], stretch)
export function strew(r, spot, add, sea) {
  const near = (p, k) => ({ x: p.x + (r() - 0.5) * k, z: p.z + (r() - 0.5) * k });
  if (r() < 0.5) { const c = spot(0.8); for (let k = 1 + (r() * r() * 7 | 0); k > 0; k--) r() < 0.68 ? add('shell', near(c, 1.8), 0.065 + r() * 0.08, 0.05, [0.04 + r() * 0.08, 0.1 + r() * 0.25, 0.5 + r() * 0.2]) : add('whelk', near(c, 1.8), 0.06 + r() * 0.08, 0, [0.06 + r() * 0.05, 0.25, 0.42 + r() * 0.2]); }
  if (r() < 0.15) add('star', spot(0.9), 0.13 + r() * 0.11, 0, [r() < 0.7 ? 0.02 + r() * 0.05 : 0.94, 0.4, 0.27 + r() * 0.08]);
  if (r() < 0.07) add('log', spot(0.6), 0.6 + r() * 0.75, 0.035, [0.075, 0.42, 0.2 + r() * 0.1]);
  if (r() < 0.09) { const c = spot(0.6); for (let k = 1 + (r() * 3.4 | 0); k > 0; k--) add('plank', near(c, 1.7), 0.45 + r() * 0.75, -0.012 - r() * 0.014, [0.07, 0.45, 0.15 + r() * 0.09]); }
  if (r() < 0.08) add('bottle', spot(0.9), 0.26 + r() * 0.08, 0.01, r() < 0.6 ? [0.33, 0.35, 0.16] : [0.08, 0.45, 0.17]);
  if (r() < 0.022) add('drum', spot(0.6), 1, 0.05, [0.05, 0.04, 0.3]);
  if (r() < 0.025) add('tyre', spot(0.6), 1, -0.01, [0.6, 0.05, 0.075]);
  if (sea && r() < 0.1) { const c = spot(0.5), h = r() < 0.5 ? 0.02 + r() * 0.05 : r() < 0.6 ? 0.92 : 0.12; for (let k = 1 + (r() * 3.6 | 0); k > 0; k--) add('coral', near(c, 1.5), 0.15 + r() * 0.16, 0.02, [h, 0.32, 0.3 + r() * 0.12]); }
}
