// The detention cell at a base: a field cage as an army puts one up. A cast slab, a back wall laid of concrete blocks, square steel posts bolted
// down to the slab, round bars run through flat rails, bars overhead, a tin roof on purlins that sheds to the back; a meal hatch in the front, a
// gate of its own with a slide bolt, a hasp and a padlock; and the little that is left to those inside. Its front is -z. Only looks: what stops a
// man, and where the prisoners kneel, is laid out in bases.js.
import * as THREE from 'three';
import * as P from './props.js';
import { COL } from './props.js';
import { chamfer } from './body.js';
import { tin } from './yardworks.js';
import { sign } from './outpost.js';

export const CELL = { W: 2.1, D: 1.5, H: 2.35, GATE: [0.55, 1.55] }; // metres: half its width, half its depth, how high it is, and where the gate is
const { W, D, H, GATE } = CELL, FLOOR = 0.12, PI = Math.PI, UP = new THREE.Vector3(0, 1, 0), V = (p) => new THREE.Vector3(...p);
const C = { frame: '#4d5555', bar: '#43494a', gate: '#58615f', zinc: '#6f7577', worn: '#574638', block: ['#8b8a83', '#949289', '#83827b', '#8f8a7f'], blockTan: ['#a8977a', '#b0a083', '#9d8d71', '#aa9a80'], joint: '#66645e', mat: '#4f5a48', seam: '#3b4437', wool: '#5a5650', stripe: '#8d8878', pail: '#6d7377', dark: '#17181a', can: '#5d6446', tray: '#a3a8a9', body: '#8d8f8c' };
P.made({ paint: [C.frame, C.gate, C.worn, C.bar, C.zinc, C.pail, C.can, C.tray, C.body], concrete: [...C.block, ...C.blockTan, C.joint], canvas: [C.mat, C.seam, C.wool, C.stripe], rubber: [C.dark] });

const RAILS = [0.2, 0.95, 1.65, 2.28], R = 0.011, GAP = 0.115; // the rails' heights; the bars' radius and how far apart they stand
const HATCH = [-0.98, -0.52, 0.95, 1.2];
const fall = -0.075, roofAt = (z) => H + 0.27 + z * fall; // (the roof goes down to the back)

const put = (g, geo, c, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, P.paint(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
const soft = (g, c, w, h, d, x, y, z, r = 0.01, rx = 0, ry = 0, rz = 0) => put(g, chamfer(w, h, d, Math.min(r, w * 0.4, h * 0.4, d * 0.4)), c, x, y, z, rx, ry, rz);
const rod = (g, c, r, a, b, seg = 6, open = true) => { const A = V(a), L = V(b).sub(A), m = put(g, new THREE.CylinderGeometry(r, r, L.length(), seg, 1, open), c, 0, 0, 0); m.position.copy(A).addScaledVector(L, 0.5); m.quaternion.setFromUnitVectors(UP, L.normalize()); return m; };
const bent = (g, c, r, pts, n = 12, seg = 6) => put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)), n, r, seg), c, 0, 0, 0);
// a plate or a tube with shades of its own: stain(x, y, z) says how far gone it is there, 0 to 1, towards `to`
const RUST = [1.05, 0.62, 0.4], DAMP = [0.62, 0.6, 0.57];
const stained = (g, c, w, h, d, x, y, z, seg, to, stain) => {
  const G = new THREE.BoxGeometry(w, h, d, ...seg), A = G.attributes.position, t = new Float32Array(A.count * 3);
  for (let i = 0; i < A.count; i++) { const k = Math.max(0, Math.min(1, stain(A.getX(i) + x, A.getY(i) + y, A.getZ(i) + z))); for (let j = 0; j < 3; j++) t[i * 3 + j] = 1 + (to[j] - 1) * k; }
  G.setAttribute('tint', new THREE.BufferAttribute(t, 3)); return put(g, G, c, x, y, z);
};
const patchy = (a, b) => 0.5 + 0.25 * Math.sin(a * 7.3 + b * 3.1) + 0.25 * Math.sin(b * 11.7 - a * 5.9 + 1);
const nut = (g, x, y, z, rx = 0, rz = 0, r = 0.013) => P.cyl(g, C.zinc, r, r, r * 1.1, x, y, z, rx, 0, rz, 6);

// what is seen from afar as well; and by itself what is only made out from near by
export function cellBody({ desert, snow }) {
  const g = new THREE.Group(), n = new THREE.Group(); n.userData.fine = true; let q = 4441; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  // ---- the slab, its edge taken off, a cut across it, and a drain ----
  soft(g, COL.concrete, W * 2 + 0.3, 0.32, D * 2 + 0.3, 0, FLOOR - 0.166, 0, 0.025);
  stained(g, COL.concrete, W * 2 + 0.25, 0.02, D * 2 + 0.25, 0, FLOOR - 0.01, 0, [30, 1, 22], DAMP, (x, y, z) => { const r = Math.hypot(x - 0.75, z + 0.55), back = Math.max(0, 1 - (D - 0.1 - z) / 0.5); return 0.75 * Math.max(0, 1 - r / 0.75) * patchy(x * 0.6, z * 0.6) + 0.6 * back * patchy(x, z) + 0.28 * patchy(x * 0.5, z * 0.45); }); // (darker round the drain and where the damp stands along the wall)
  P.box(n, C.joint, 0.012, 0.004, D * 2 + 0.2, 0.32, FLOOR + 0.001, 0); P.box(n, C.dark, 0.2, 0.006, 0.2, 0.75, FLOOR + 0.002, -0.55); for (let i = -4; i <= 4; i++) P.box(n, C.zinc, 0.009, 0.01, 0.2, 0.75 + i * 0.021, FLOOR + 0.005, -0.55); for (const s of [-1, 1]) { P.box(n, C.zinc, 0.012, 0.012, 0.224, 0.75 + s * 0.106, FLOOR + 0.006, -0.55); P.box(n, C.zinc, 0.2, 0.012, 0.012, 0.75, FLOOR + 0.006, -0.55 + s * 0.106); }
  // ---- the back wall: blocks in courses, every other one shifted by half, the joints struck back ----
  { const wide = W * 2 + 0.2, rows = 12, bw = 0.4, bh = 0.195, z = D, T = 0.2, paint = desert ? C.blockTan : C.block;
    P.box(g, C.joint, wide - 0.024, rows * bh, T - 0.024, 0, FLOOR + rows * bh / 2, z);
    for (let r = 0; r < rows; r++) for (let x = -wide / 2 - (r & 1 ? bw / 2 : 0); x < wide / 2 - 0.01; x += bw) { const a = Math.max(-wide / 2, x), b = Math.min(wide / 2, x + bw); if (b - a < 0.05) continue; P.box(g, paint[(rnd() * 4) | 0], b - a - 0.011, bh - 0.011, T + (rnd() - 0.5) * 0.004, (a + b) / 2, FLOOR + (r + 0.5) * bh, z); }
    soft(g, COL.concreteDark, wide + 0.03, 0.06, T + 0.05, 0, FLOOR + rows * bh + 0.03, z, 0.012); }
  // ---- posts: square tube on a plate, four bolts through each into the slab ----
  const post = (x, z, top, w = 0.08) => { stained(g, C.frame, w, top - FLOOR, w, x, (top + FLOOR) / 2, z, [2, 26, 2], RUST, (a, b, c) => 1.15 * Math.max(0, 1 - (b - FLOOR) / (0.16 + 0.3 * patchy(a * 9 + x, c * 9 + z))) + 0.5 * Math.max(0, patchy(a * 5 + x * 3, b * 1.1) - 0.72)); P.box(n, C.worn, w + 0.1, 0.012, w + 0.04, x, FLOOR + 0.006, z); for (const a of [-1, 1]) for (const b of [-1, 1]) nut(n, x + a * (w / 2 + 0.026), FLOOR + 0.02, z + b * w * 0.42); };
  const Z1 = D - 0.15; for (const s of [-1, 1]) { post(s * W, -D, roofAt(-D) - 0.1); post(s * W, Z1, roofAt(Z1) - 0.1); } post(GATE[0], -D, H + 0.05); post(GATE[1], -D, H + 0.05);
  // ---- flat rails with the bars run through them ----
  const panel = (at, a, b, skip) => { // at: a place along it and a height, to x y z
    const L = b - a, k = Math.max(1, Math.round(L / GAP)), flat = (u0, u1, y) => { const A = at(u0, y), B = at(u1, y), x = Math.abs(A[0] - B[0]) > 0.01; P.box(g, C.frame, x ? u1 - u0 : 0.042, 0.012, x ? 0.042 : u1 - u0, (A[0] + B[0]) / 2, y, (A[2] + B[2]) / 2); };
    for (const y of RAILS) if (skip && y > skip[2] - 0.01 && y < skip[3]) { flat(a, skip[0], y); flat(skip[1], b, y); } else flat(a, b, y);
    for (let i = 1; i < k; i++) { const u = a + L * i / k, lo = RAILS[0] - 0.035, hi = RAILS[3] + 0.035; if (skip && u > skip[0] - 0.02 && u < skip[1] + 0.02) { rod(g, C.bar, R, at(u, lo), at(u, skip[2])); rod(g, C.bar, R, at(u, skip[3]), at(u, hi)); } else rod(g, C.bar, R, at(u, lo), at(u, hi)); }
  };
  const h = 0.04, front = (u, y) => [u, y, -D]; panel(front, -W + h, GATE[0] - h, HATCH); panel(front, GATE[1] + h, W - h); for (const s of [-1, 1]) panel((u, y) => [s * W, y, u], -D + h, Z1 - h);
  soft(g, C.frame, W * 2 - 0.08, 0.07, 0.06, 0, H + 0.03, -D, 0.008); for (const s of [-1, 1]) soft(g, C.frame, 0.06, 0.07, Z1 + D - 0.08, s * W, H + 0.03, (Z1 - D) / 2, 0.008); // the header round the top, over the gate too
  for (const s of [-1, 1]) for (const [y, z] of [[0.5, Z1 + 0.045], [1.9, Z1 + 0.045]]) { P.box(n, C.frame, 0.12, 0.1, 0.01, s * (W - 0.09), y, D - 0.106); nut(n, s * (W - 0.12), y, D - 0.115, PI / 2); } // tied back to the wall
  // ---- overhead: nobody goes out that way either ----
  for (let i = 1; i < 14; i++) { const x = -W + i * W * 2 / 14; rod(g, C.bar, R, [x, H + 0.03, -D], [x, H + 0.03, D - 0.1], 5); } for (const z of [-0.55, 0.45]) P.box(g, C.frame, W * 2 - 0.06, 0.012, 0.042, 0, H + 0.03, z);
  // ---- the roof: purlins, sheets, a folded edge down either side, screws in lines ----
  const len = D * 2 + 0.75, mid = -0.1, tilt = -Math.atan(fall); for (const z of [-D, 0, D - 0.02]) soft(g, C.frame, W * 2 + 0.34, 0.07, 0.05, 0, roofAt(z) - 0.06, z, 0.008); for (const s of [-1, 1]) rod(g, C.frame, 0.022, [s * W, H, 0], [s * W, roofAt(0) - 0.05, 0], 6);
  for (const t of tin(W * 2 + 0.5, len, 0.15, 0.017)) put(g, t, '#6f7a80', 0, roofAt(mid), mid, tilt); for (const s of [-1, 1]) { P.box(g, '#69716f', 0.012, 0.1, len + 0.01, s * (W + 0.252), roofAt(mid) - 0.02, mid, tilt); P.box(g, '#69716f', 0.09, 0.006, len + 0.01, s * (W + 0.21), roofAt(mid) + 0.024, mid, tilt); }
  for (const z of [-D, 0, D - 0.02]) for (let x = -2.1; x <= 2.11; x += 0.3) { const y = roofAt(z) + 0.02; P.cyl(n, C.dark, 0.014, 0.014, 0.004, x + 0.0375, y, z, tilt, 0, 0, 8); nut(n, x + 0.0375, y + 0.006, z, tilt, 0, 0.008); }
  if (snow) { // what has lain on it since the last fall, thinner towards its edges
    const w = W * 2 + 0.46, nx = 22, nz = 14, G = new THREE.PlaneGeometry(w, len - 0.02, nx, nz).rotateX(-PI / 2), A = G.attributes.position; for (let i = 0; i < A.count; i++) { const x = A.getX(i), z = A.getZ(i), e = Math.min(w / 2 - Math.abs(x), len / 2 - 0.01 - Math.abs(z)); A.setY(i, e < 0.02 ? -0.012 : 0.03 + 0.055 * Math.min(1, e / 0.3) * (1 + 0.3 * Math.sin(x * 2.3 + z) + 0.2 * Math.sin(z * 4.1 - x * 1.7))); } G.computeVertexNormals(); put(g, G, '#dfe5e8', 0, roofAt(mid) + 0.012, mid, tilt); }
  // ---- the meal hatch: a frame in the bars, its flap let down as a shelf on two chains' stays ----
  { const [a, b, y0, y1] = HATCH, m = (a + b) / 2, w = b - a; for (const y of [y0, y1]) soft(g, C.frame, w + 0.06, 0.03, 0.05, m, y, -D, 0.005); for (const x of [a, b]) soft(g, C.frame, 0.03, y1 - y0, 0.05, x, (y0 + y1) / 2, -D, 0.005);
    P.box(g, C.gate, w - 0.02, 0.006, 0.2, m, y0 + 0.014, -D - 0.125); P.box(n, C.gate, w - 0.02, 0.022, 0.005, m, y0 + 0.022, -D - 0.225); rod(n, C.zinc, 0.008, [a + 0.03, y0 + 0.014, -D - 0.028], [b - 0.03, y0 + 0.014, -D - 0.028], 8, false); for (const x of [a + 0.03, b - 0.03]) rod(n, C.zinc, 0.004, [x, y0 + 0.02, -D - 0.21], [x, y1 - 0.02, -D - 0.028], 5); }
  // ---- on the gate's posts: the keeper the bolt goes into, the staple for the padlock ----
  soft(n, C.zinc, 0.03, 0.09, 0.03, GATE[1] - 0.01, 1.22, -D - 0.052, 0.004); for (const y of [0.5, 1.95]) soft(n, C.frame, 0.02, 0.06, 0.03, GATE[1] - 0.045, y, -D + 0.034, 0.003); // (and the stops it shuts against)
  // ---- a board wired to the bars ----
  P.box(g, C.zinc, 0.62, 0.42, 0.006, -1.52, 1.63, -D - 0.028); for (const a of [-1, 1]) for (const b of [-1, 1]) rod(n, C.zinc, 0.003, [-1.52 + a * 0.28, 1.63 + b * 0.175, -D - 0.036], [-1.52 + a * 0.28, 1.63 + b * 0.175, -D + 0.02], 4);
  // ---- inside ----
  const F = FLOOR;
  { const x = -1.52, z = 0.42; soft(g, C.mat, 0.72, 0.09, 1.76, x, F + 0.046, z, 0.035); for (const s of [-1, 1]) for (const y of [0.012, 0.078]) { rod(n, C.seam, 0.005, [x + s * 0.354, F + y, z - 0.85], [x + s * 0.354, F + y, z + 0.85], 5); rod(n, C.seam, 0.005, [x - 0.33, F + y, z + s * 0.874], [x + 0.33, F + y, z + s * 0.874], 5); } // a foam mattress with its piping
    for (let i = 0; i < 3; i++) soft(g, C.wool, 0.5 - i * 0.012, 0.034, 0.3 - i * 0.01, x + 0.02 * (i - 1), F + 0.108 + i * 0.034, z + 0.66 + (rnd() - 0.5) * 0.015, 0.014, 0, 0.04 * (i - 1)); for (const s of [-1, 1]) P.box(n, C.stripe, 0.03, 0.003, 0.285, x + 0.02 + s * 0.17, F + 0.1945, z + 0.66, 0, 0.04); } // a blanket, folded
  { const x = 1.78, z = 1.12, k = new THREE.Group(); k.position.set(x, F, z); g.add(k); P.cyl(k, C.pail, 0.145, 0.11, 0.29, 0, 0.147, 0, 0, 0, 0, 20); put(n, new THREE.TorusGeometry(0.146, 0.007, 6, 20).rotateX(PI / 2), C.zinc, x, F + 0.29, z); P.cyl(k, C.frame, 0.15, 0.15, 0.014, 0, 0.3, 0, 0, 0, 0, 20); soft(n, C.zinc, 0.09, 0.02, 0.018, x, F + 0.32, z, 0.005); bent(n, C.zinc, 0.004, [[x - 0.15, F + 0.25, z], [x - 0.13, F + 0.16, z - 0.1], [x, F + 0.11, z - 0.165], [x + 0.13, F + 0.16, z - 0.1], [x + 0.15, F + 0.25, z]], 14, 5); } // a pail with a lid
  { const x = 1.82, z = 0.62; soft(g, C.can, 0.17, 0.36, 0.3, x, F + 0.18, z, 0.03, 0, 0.1); for (const s of [-0.08, 0, 0.08]) rod(n, C.can, 0.009, [x, F + 0.4, z + s - 0.034], [x, F + 0.4, z + s + 0.034], 6, false); P.cyl(n, C.dark, 0.026, 0.026, 0.03, x, F + 0.372, z - 0.115, 0, 0, 0, 12); P.box(n, C.can, 0.012, 0.05, 0.2, x, F + 0.38, z); } // water
  { const x = -0.72, z = -1.24; soft(n, C.tray, 0.34, 0.018, 0.24, x, F + 0.011, z, 0.008, 0, 0.16); P.box(n, C.pail, 0.13, 0.003, 0.18, x - 0.08, F + 0.0215, z, 0, 0.16); P.box(n, C.pail, 0.12, 0.003, 0.08, x + 0.085, F + 0.0215, z - 0.05, 0, 0.16); P.cyl(n, C.tray, 0.037, 0.034, 0.075, x + 0.09, F + 0.056, z + 0.05, 0, 0, 0, 14); P.cyl(n, C.dark, 0.032, 0.032, 0.002, x + 0.09, F + 0.0945, z + 0.05, 0, 0, 0, 14); } // a tray pushed back to the hatch, a cup on it
  { const x = 0.45, y = 0.62, z = D - 0.1; soft(n, C.frame, 0.16, 0.16, 0.012, x, y, z - 0.008, 0.004); for (const a of [-1, 1]) for (const b of [-1, 1]) nut(n, x + a * 0.055, y + b * 0.055, z - 0.02, PI / 2); put(n, new THREE.TorusGeometry(0.038, 0.008, 6, 14), C.zinc, x, y - 0.03, z - 0.03, 0.25); // a ring in the wall, and the chain on it
    for (let i = 0; i < 13; i++) { const l = new THREE.TorusGeometry(0.014, 0.0038, 5, 9).scale(0.8, 1.35, 1); put(n, l, C.zinc, x + 0.003 * Math.sin(i * 2), y - 0.085 - i * 0.031, z - 0.036 - i * 0.0006, 0, i & 1 ? PI / 2 : 0); } for (const s of [-1, 1]) put(n, new THREE.TorusGeometry(0.036, 0.007, 6, 14), C.zinc, x + s * 0.045, F + 0.012, z - 0.09 - s * 0.02, PI / 2, 0, 0); }
  return [g, n];
}

// what is written on the board: a picture, so it hangs there by itself
export const BOARD = [-1.52, 1.63, -D - 0.0345]; export const cellSign = () => sign(['DETAINEES', 'NO ENTRY', 'NO CONTACT'], 0.6, 0.4, '#74241f');

// The gate, hung by its left edge at the origin: a frame of square tube, bars, a plate round the bolt so that no hand gets at it from inside
export function cellGate() {
  const g = new THREE.Group(), a = 0.03, b = GATE[1] - GATE[0] - 0.115, top = H - 0.06, low = 0.17, m = (a + b) / 2, t = 0.042;
  for (const x of [a + t / 2, b - t / 2]) soft(g, C.gate, t, top - low, t, x, (top + low) / 2, 0, 0.006); for (const y of [low + t / 2, top - t / 2]) soft(g, C.gate, b - a - t * 1.9, t, t, m, y, 0, 0.006); for (const y of [0.52, 1.65]) P.box(g, C.gate, b - a - t * 1.9, 0.012, 0.04, m, y, 0);
  const k = 7; for (let i = 1; i < k; i++) { const x = a + t + (b - a - t * 2) * i / k; rod(g, C.bar, R, [x, 0.52, 0], [x, top - t, 0]); }
  stained(g, C.gate, b - a - t * 1.8, 0.52 - low - t * 0.9, 0.006, m, (0.52 + low + t) / 2, 0.004, [16, 8, 1], RUST, (x, y) => 0.9 * Math.max(0, 1 - (y - low - t) / 0.13) * patchy(x * 2, y) + 0.8 * Math.max(0, patchy(x * 1.7 + 2, y * 1.6) - 0.7)); for (const s of [-1, 1]) P.box(g, C.frame, 0.012, 0.44, 0.012, m + s * 0.2, 0.4, -0.004, 0, 0, s * 0.9); // the kick plate, creased crosswise
  P.box(g, C.gate, 0.4, 0.3, 0.007, b - 0.215, 1.18, -0.014); for (const [x, y] of [[b - 0.39, 1.06], [b - 0.39, 1.3], [b - 0.05, 1.06], [b - 0.05, 1.3]]) nut(g, x, y, -0.02, PI / 2, 0, 0.009);
  rod(g, C.zinc, 0.012, [b - 0.34, 1.22, -0.043], [b + 0.028, 1.22, -0.043], 10, false); for (const x of [b - 0.3, b - 0.17, b - 0.04]) soft(g, C.frame, 0.028, 0.05, 0.046, x, 1.22, -0.04, 0.006); bent(g, C.zinc, 0.007, [[b - 0.235, 1.22, -0.045], [b - 0.235, 1.215, -0.075], [b - 0.235, 1.18, -0.085], [b - 0.235, 1.13, -0.083]], 8, 6); // the slide bolt and its handle
  P.box(g, C.zinc, 0.12, 0.045, 0.006, b - 0.035, 1.125, -0.022); put(g, new THREE.TorusGeometry(0.016, 0.0045, 6, 12, PI), C.zinc, b - 0.012, 1.125, -0.024, 0, PI / 2, -PI / 2); // the hasp over its staple
  for (const y of [0.4, 1.25, 2.05]) { rod(g, C.zinc, 0.015, [0.008, y - 0.055, -0.022], [0.008, y + 0.055, -0.022], 10, false); for (const e of [-0.019, 0.019]) P.cyl(g, C.frame, 0.0165, 0.0165, 0.003, 0.008, y + e, -0.022, 0, 0, 0, 10); P.box(g, C.zinc, 0.1, 0.08, 0.006, 0.06, y, -0.024); for (const x of [0.055, 0.09]) nut(g, x, y, -0.03, PI / 2, 0, 0.007); }
  for (const [x, y, w, hh] of [[b - 0.02, 0.75, 0.035, 0.12], [a + 0.02, 1.85, 0.03, 0.09]]) P.box(g, C.worn, w, hh, 0.001, x, y, -t / 2 - 0.0008); // paint gone where it is always taken hold of
  return g;
}
// the padlock, hung in the staple by its shackle: where it is on the gate, and what it looks like
export const LOCK = [GATE[1] - GATE[0] - 0.127, 1.075, -0.048];
export function padlock() {
  const g = new THREE.Group(); soft(g, C.body, 0.062, 0.052, 0.027, 0, -0.026, 0, 0.006); for (const y of [-0.012, -0.022, -0.032, -0.042]) P.box(g, C.pail, 0.0626, 0.0018, 0.0276, 0, y, 0); // (plates riveted together)
  for (const x of [-0.023, 0.023]) for (const y of [-0.007, -0.047]) P.cyl(g, C.zinc, 0.0032, 0.0032, 0.0286, x, y, 0, PI / 2, 0, 0, 8); P.cyl(g, C.dark, 0.008, 0.008, 0.003, 0, -0.053, 0, 0, 0, 0, 10);
  put(g, new THREE.TorusGeometry(0.0195, 0.0048, 8, 14, PI), C.zinc, 0, 0.026, 0); for (const s of [-1, 1]) rod(g, C.zinc, 0.0048, [s * 0.0195, -0.004, 0], [s * 0.0195, 0.026, 0], 8); return g;
}
