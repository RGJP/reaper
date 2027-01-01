// Cheap rounded shapes, for what is upholstered, sewn, moulded or pressed: cushions, pillows, blankets that hang over the edge of a bed,
// coats, sacks, bags, boots. Few triangles and smooth corners (the light rounds them, not the outline). Each stands on y = 0, its middle at x = z = 0.
import * as THREE from 'three';

const TAU = Math.PI * 2, pw = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const made = (pos, idx, nor) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g; };

// A box with its edges taken off by r, shaded as if they were round: 44 triangles.
export function soft(w, h, d, r = 0.04) {
  r = Math.min(r, w * 0.49, h * 0.49, d * 0.49); const H = [w / 2, h / 2, d / 2], pos = [], nor = [], idx = [], at = (c, k) => c * 3 + k;
  for (let c = 0; c < 8; c++) { const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1]; for (let k = 0; k < 3; k++) { const p = [0, 1, 2].map((i) => s[i] * (H[i] - (i === k ? 0 : r))); pos.push(p[0], p[1] + h / 2, p[2]); nor.push(...[0, 1, 2].map((i) => (i === k ? s[i] : 0))); } }
  const tri = (a, b, c) => { const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1] - h / 2, pos[i * 3 + 2]), A = P(a), n = P(b).sub(A).cross(P(c).sub(A)); if (n.dot(A.add(P(b)).add(P(c))) < 0) idx.push(a, c, b); else idx.push(a, b, c); };
  for (let k = 0; k < 3; k++) { const i = 1 << ((k + 1) % 3), j = 1 << ((k + 2) % 3); for (const o of [0, 1 << k]) { const q = [o, o | i, o | i | j, o | j].map((c) => at(c, k)); tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); } // the faces
    for (const o of [0, i, j, i | j]) { const a = o, b = o | (1 << k), u = (k + 1) % 3, v = (k + 2) % 3; tri(at(a, u), at(b, u), at(b, v)); tri(at(a, u), at(b, v), at(a, v)); } } // the edges
  for (let c = 0; c < 8; c++) tri(at(c, 0), at(c, 1), at(c, 2)); return made(pos, idx, nor);
}

// Rings one over another, joined: [y, half width, half depth, middle x, middle z, squareness (2 round, 4 squarish)]. Both ends are closed.
export function rings(secs, seg = 10) {
  const pos = [], idx = []; secs.forEach(([y, rx, rz, cx = 0, cz = 0, n = 2]) => { for (let i = 0; i < seg; i++) { const a = i / seg * TAU; pos.push(cx + rx * pw(Math.cos(a), 2 / n), y, cz + rz * pw(Math.sin(a), 2 / n)); } });
  for (let j = 0; j + 1 < secs.length; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  for (const [j, up] of [[0, false], [secs.length - 1, true]]) { const [y, , , cx = 0, cz = 0] = secs[j], c = pos.length / 3; pos.push(cx, y, cz); for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; if (up) idx.push(a, c, b); else idx.push(a, b, c); } }
  return made(pos, idx);
}
// the same lying down, its length along x
export const along = (secs, seg) => rings(secs, seg).rotateZ(-Math.PI / 2);

// A pillow lying on something, its corners drawn out and its middle full (nothing under it: it is never seen from below)
export function pillow(w, d, h, nx = 6, nz = 4) {
  const pos = [], idx = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, v = j / nz * 2 - 1, e = (1 - u ** 4) * (1 - v ** 4); pos.push(w / 2 * u * (1 - 0.06 * (1 - v * v)), h * (0.12 + 0.88 * Math.sqrt(Math.max(0, e))) * (1 - 0.14 * Math.exp(-(u * u * 5 + v * v * 4))), d / 2 * v * (1 - 0.07 * (1 - u * u))); }
  const W = nx + 1; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); } return made(pos, idx);
}

// A blanket spread over something w wide and d long whose top is at y = 0, hanging down `drop` at either side and at its foot (+z), with folds in what hangs
export function drape(w, d, drop, { foot = drop, wave = 0.018, thick = 0.02, seed = 1, rows = 9 } = {}) {
  const hw = w / 2, X = [[-hw - 0.03, -drop, 1], [-hw - 0.018, -drop * 0.45, 0.6], [-hw + 0.005, -0.012, 0], [-hw + 0.06, thick, 0], [-hw * 0.35, thick, 0], [hw * 0.35, thick, 0], [hw - 0.06, thick, 0], [hw - 0.005, -0.012, 0], [hw + 0.018, -drop * 0.45, 0.6], [hw + 0.03, -drop, 1]], n = X.length;
  const Z = []; for (let j = 0; j < rows; j++) Z.push([-d / 2 + (d - 0.05) * j / (rows - 1), 0, 0]); if (foot) Z.push([d / 2, -0.03, 0], [d / 2 + 0.015, -foot * 0.5, 0.6], [d / 2 + 0.025, -foot, 1]); else Z.push([d / 2, -0.005, 0]);
  const pos = [], idx = []; Z.forEach(([z, zy, zk], j) => X.forEach(([x, y, k], i) => { const side = Math.sign(x), f = Math.sin(z * 9 + seed * 2 + side) * wave * k, q = Math.sin(x * 10 + seed) * wave * zk, hem = Math.sin(z * 5 + seed * 3) * 0.012 * k; // (folds run down, so they show along the hem)
    const lump = k || zk ? 0 : 0.006 * Math.sin(x * 7 + seed * 5) * Math.sin(z * 6 + seed); pos.push(x + side * f, zk || zy ? Math.min(y, zy) + hem : y + hem + lump, z + q); }));
  for (let j = 0; j + 1 < Z.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } return made(pos, idx);
}

// A coat on a hook, h from its hem to the loop at its neck; two sleeves hanging by it. Its back is at z = 0, against the wall. Returns its shapes
export function coat(h = 0.9, w = 0.36) {
  const k = w / 2, body = rings([[0, k * 0.86, 0.055, 0, 0.07], [h * 0.3, k * 0.9, 0.06, 0, 0.07], [h * 0.62, k * 0.8, 0.07, 0, 0.075], [h * 0.82, k * 0.86, 0.06, 0, 0.07], [h * 0.91, k * 0.55, 0.05, 0, 0.065], [h, 0.035, 0.03, 0, 0.05]], 10);
  return [body, ...[-1, 1].map((s) => rings([[h * 0.24, 0.042, 0.04, s * k * 1.13, 0.085], [h * 0.5, 0.052, 0.046, s * k * 1.1, 0.085], [h * 0.76, 0.06, 0.05, s * k * 0.95, 0.075], [h * 0.9, 0.035, 0.035, s * k * 0.6, 0.065]], 7))];
}
// A boot, its toe towards +z: 0.3 long, `up` high
export const boot = (up = 0.24) => [rings([[0.02, 0.05, 0.135, 0, 0, 3], [0.055, 0.052, 0.14, 0, 0.002, 2.6], [0.085, 0.048, 0.115, 0, -0.018, 2.4], [0.11, 0.045, 0.075, 0, -0.055], [up * 0.7, 0.044, 0.056, 0, -0.078], [up, 0.05, 0.062, 0, -0.08]], 9), rings([[0, 0.053, 0.143, 0, 0, 3], [0.024, 0.055, 0.147, 0, 0, 3]], 9)];
// A full sack standing, tied at the neck; or lying (laid: its length along x)
export const sack = (h = 0.6, r = 0.2) => rings([[0, r * 0.82, r * 0.7, 0, 0, 3], [h * 0.12, r, r * 0.84, 0, 0, 2.6], [h * 0.5, r * 1.04, r * 0.88], [h * 0.76, r * 0.82, r * 0.7], [h * 0.86, r * 0.3, r * 0.27], [h, r * 0.48, r * 0.4]], 10);
export const laid = (l = 0.6, w = 0.34, h = 0.2) => along([[-l / 2, h * 0.16, w * 0.46, -h * 0.5, 0, 3], [-l * 0.42, h * 0.42, w * 0.5, -h * 0.46], [-l * 0.15, h * 0.5, w * 0.48, -h * 0.5], [l * 0.18, h * 0.49, w * 0.49, -h * 0.5], [l * 0.42, h * 0.42, w * 0.5, -h * 0.46], [l / 2, h * 0.16, w * 0.46, -h * 0.5, 0, 3]], 10);
// A tyre lying on its side
export const tyre = (r = 0.48, h = 0.27, seg = 16) => new THREE.LatheGeometry([[0.58, 0.14], [0.7, 0], [0.92, 0.02], [1, 0.2], [1, 0.8], [0.92, 0.98], [0.7, 1], [0.58, 0.86], [0.58, 0.14]].map(([a, b]) => new THREE.Vector2(a * r, b * h)), seg);
// A rifle standing on its butt, its muzzle up, seen from the side along z: stock, grip, magazine, sight and barrel, in two pieces
export const rifle = () => { const s = new THREE.Shape([[-0.055, 0], [0.055, 0.015], [0.03, 0.2], [0.03, 0.27], [0.085, 0.235], [0.1, 0.265], [0.038, 0.33], [0.038, 0.36], [0.13, 0.4], [0.12, 0.455], [0.036, 0.43], [0.034, 0.74], [-0.03, 0.74], [-0.034, 0.5], [-0.062, 0.49], [-0.062, 0.36], [-0.03, 0.35], [-0.03, 0.22]].map(([z, y]) => new THREE.Vector2(-z, y))); return [new THREE.ExtrudeGeometry(s, { depth: 0.036, bevelEnabled: false }).translate(0, 0, -0.018).rotateY(Math.PI / 2), new THREE.CylinderGeometry(0.009, 0.01, 0.26, 6).translate(0, 0.86, 0)]; };
