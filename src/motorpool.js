// The army's vehicles: the armoured 4x4, the 6x6 cargo truck (and the missile launcher on its chassis) and the
// eight-wheeled carrier. Bodies are pressed and folded panels: rounded where metal is bent, open where a wheel turns,
// with what carries them showing underneath. Everything faces -z. props.js passes these on; nothing here may run before
// props.js has (they import each other), so there are only functions at the top level.
import * as THREE from 'three';
import { chamfer } from './body.js';
import { bakeGeometry } from './merge.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, COL, cyl, paint, wheel } from './props.js';

const PI = Math.PI, V = (p) => new THREE.Vector3(...p);
const put = (g, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, paint(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
// a box with its edges rounded over, as pressed steel or a packed bag has them
const soft = (g, c, w, h, d, x, y, z, r = 0.03, rx = 0, ry = 0, rz = 0) => put(g, chamfer(w, h, d, Math.min(r, w * 0.4, h * 0.4, d * 0.4)), c, x, y, z, rx, ry, rz);
// a round bar, or a flat one w by d, from one point to another
const rod = (g, c, r, a, b, seg = 7) => { const A = V(a), D = V(b).sub(A), m = put(g, new THREE.CylinderGeometry(r, r, D.length(), seg), c); m.position.copy(A).addScaledVector(D, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); return m; };
const beam = (g, c, w, d, a, b) => { const A = V(a), D = V(b).sub(A), m = put(g, new THREE.BoxGeometry(w, D.length(), d), c); m.position.copy(A).addScaledVector(D, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); return m; };
const pipe = (g, c, r, pts, n = 14, seg = 7) => put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)), n, r, seg), c);
// a side view, [z, y] points, cut out of plate between x0 and x1; curves in it shade as curves
const slab = (g, c, pts, x0, x1, bev = 0.02) => {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), w = Math.abs(x1 - x0), b = Math.min(bev, w * 0.4);
  const geo = new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2 });
  geo.rotateY(-PI / 2).translate(Math.max(x0, x1) - b, 0, 0); return put(g, toCreasedNormals(geo, 0.6), c);
};
const arc = (z, y, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [z + Math.cos(a) * r, y + Math.sin(a) * r]; });
// a skin over cross-sections, each a closed ring of [x, y, z] with the same number of points; ends closed
function loft(g, c, rings, crease = 0.5) {
  const P = [], n = rings[0].length, T = (a, b, d) => P.push(...a, ...b, ...d);
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = rings[r][i], b = rings[r][(i + 1) % n], p = rings[r + 1][i], q = rings[r + 1][(i + 1) % n]; T(a, p, b); T(b, p, q); }
  for (const [r, f] of [[rings[0], 1], [rings[rings.length - 1], 0]]) { const m = [0, 1, 2].map((k) => r.reduce((t, p) => t + p[k], 0) / n); for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; if (f) T(m, a, b); else T(m, b, a); } }
  let vol = 0; for (let i = 0; i < P.length; i += 9) vol += P[i] * (P[i + 4] * P[i + 8] - P[i + 5] * P[i + 7]) + P[i + 1] * (P[i + 5] * P[i + 6] - P[i + 3] * P[i + 8]) + P[i + 2] * (P[i + 3] * P[i + 7] - P[i + 4] * P[i + 6]);
  if (vol < 0) for (let i = 0; i < P.length; i += 9) for (let k = 3; k < 6; k++) { const t = P[i + k]; P[i + k] = P[i + k + 3]; P[i + k + 3] = t; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals(); return put(g, toCreasedNormals(geo, crease), c);
}
// one such cross-section: w half-width at the foot, t at the shoulder, corners of radius r, the top crowned by k
const sect = (z, w, t, y0, y1, r, k = 0) => {
  const R = []; R.push([w, y0, z]); for (let i = 0; i <= 3; i++) { const a = i / 3 * PI / 2; R.push([t - r + Math.cos(a) * r, y1 - r + Math.sin(a) * r, z]); }
  R.push([(t - r) * 0.5, y1 + k * 0.75, z], [0, y1 + k, z]); return [...R, ...R.slice(0, -1).reverse().map(([x, y, q]) => [-x, y, q])];
};
// panes of glass, each given by its corners
const GLASS_POLY = (list) => mergeGeometries(list.map((p) => { const geo = new THREE.BufferGeometry(), q = []; for (let i = 1; i < p.length - 1; i++) q.push(...p[0], ...p[i], ...p[i + 1]); geo.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); geo.computeVertexNormals(); return geo; }));
let GLASS = null, panesJ = null, panesT = null;
const glassMat = () => GLASS || (GLASS = new THREE.MeshPhongMaterial({ color: '#5f7a74', specular: '#ffffff', shininess: 110, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })); // thick, faintly green, seen through

// ---- the parts they share ----
const LENS = '#dfe4e2', RUBBER = () => COL.black;
function headlamp(g, c, x, y, z, r = 0.095) { // a bucket, the reflector and lens in it, a rim, and its guard
  cyl(g, c, r * 1.22, r * 0.95, 0.12, x, y, z + 0.05, -PI / 2, 0, 0, 16); put(g, new THREE.TorusGeometry(r * 1.08, 0.014, 6, 18), COL.greyDark, x, y, z - 0.012);
  put(g, new THREE.SphereGeometry(r * 1.25, 14, 5, 0, PI * 2, 0, 0.9), LENS, x, y, z + r * 0.72, -PI / 2);
  for (const e of [-0.4, 0.4]) rod(g, COL.greyDark, 0.007, [x + e * r * 1.6, y - r * 1.2, z - 0.055], [x + e * r * 1.6, y + r * 1.2, z - 0.055], 5); for (const e of [-1, 1]) rod(g, COL.greyDark, 0.007, [x - r, y + e * r * 0.75, z - 0.055], [x + r, y + e * r * 0.75, z - 0.055], 5);
}
const lampSmall = (g, c, x, y, z, s) => { cyl(g, COL.black, 0.052, 0.052, 0.05, x, y, z, PI / 2, 0, 0, 12); put(g, new THREE.SphereGeometry(0.043, 10, 5, 0, PI * 2, 0, PI / 2), c, x, y, z + s * 0.022, s * PI / 2); };
function mirror(g, s, x, y, z, h = 0.3, w = 0.17) { soft(g, COL.black, w, h, 0.07, s * (x + 0.19), y, z, 0.03, 0, s * 0.15); box(g, '#7e8b92', w * 0.84, h * 0.88, 0.006, s * (x + 0.19) - s * 0.005, y, z + 0.037, 0, s * 0.15); for (const e of [-0.3, 0.3]) rod(g, COL.black, 0.011, [s * (x - 0.02), y + e * h - 0.03, z + 0.03], [s * (x + 0.17), y + e * h, z], 6); }
function seat(g, x, y, z, w = 0.5) { // a frame, cushions with their seams, a headrest, the belt
  soft(g, COL.black, w * 0.84, 0.2, 0.42, x, y - 0.13, z, 0.03); soft(g, COL.canvas, w, 0.13, 0.5, x, y, z, 0.05); soft(g, COL.canvas, w, 0.64, 0.12, x, y + 0.34, z + 0.4, 0.05, 0.12); for (const e of [-1, 1]) soft(g, COL.canvas, 0.08, 0.5, 0.16, x + e * w * 0.45, y + 0.34, z + 0.37, 0.035, 0.12);
  soft(g, COL.canvas, w * 0.58, 0.17, 0.1, x, y + 0.77, z + 0.45, 0.04, 0.12); beam(g, COL.black, 0.045, 0.008, [x - w * 0.3, y + 0.62, z + 0.36], [x + w * 0.38, y + 0.09, z + 0.2]);
}
function dials(g, x, y, z, w) { // a binnacle with its instruments, switches and warning lamps
  soft(g, COL.black, w, 0.17, 0.12, x, y, z - 0.05, 0.03, -0.12); for (const [e, r] of [[-0.11, 0.05], [0.02, 0.05], [0.12, 0.032], [0.18, 0.026]]) { cyl(g, '#d9d8d0', r, r, 0.006, x + e, y + 0.01, z + 0.013, PI / 2 - 0.12, 0, 0, 14); put(g, new THREE.TorusGeometry(r, 0.006, 5, 14), COL.greyDark, x + e, y + 0.01, z + 0.015, -0.12); box(g, '#a33a30', 0.004, r * 0.8, 0.003, x + e, y + 0.01 + r * 0.3, z + 0.019, -0.12, 0, 0.6); }
}
function radioSet(g, x, y, z) { soft(g, COL.oliveDark, 0.36, 0.2, 0.2, x, y, z, 0.015); for (let i = 0; i < 4; i++) cyl(g, COL.black, 0.016, 0.018, 0.03, x - 0.13 + i * 0.07, y - 0.05, z + 0.11, PI / 2, 0, 0, 8); box(g, '#465a4c', 0.13, 0.05, 0.006, x - 0.07, y + 0.045, z + 0.102); pipe(g, COL.black, 0.008, [[x + 0.13, y - 0.02, z + 0.1], [x + 0.2, y - 0.16, z + 0.16], [x + 0.1, y - 0.2, z + 0.2], [x + 0.16, y + 0.04, z + 0.14]], 12, 5); soft(g, COL.black, 0.05, 0.16, 0.05, x + 0.15, y + 0.03, z + 0.125, 0.015); }
function jerry(g, x, y, z, ry = 0, c = COL.olive) { // a 20-litre can: the pressed cross on its sides, three handles, the spout
  const k = new THREE.Group(); k.position.set(x, y, z); k.rotation.y = ry; g.add(k); soft(k, c, 0.165, 0.4, 0.34, 0, 0.2, 0, 0.035); for (const s of [-1, 1]) { beam(k, COL.oliveDark, 0.012, 0.022, [s * 0.082, 0.08, -0.11], [s * 0.082, 0.32, 0.11]); beam(k, COL.oliveDark, 0.012, 0.022, [s * 0.082, 0.08, 0.11], [s * 0.082, 0.32, -0.11]); }
  for (const e of [-0.05, 0, 0.05]) pipe(k, COL.oliveDark, 0.009, [[e, 0.39, -0.08], [e, 0.45, -0.06], [e, 0.45, 0.06], [e, 0.39, 0.08]], 8, 5); cyl(k, COL.black, 0.032, 0.036, 0.06, 0, 0.42, 0.13, 0.4, 0, 0, 10);
}
function bag(g, c, w, h, d, x, y, z, ry = 0) { // a stuffed kit bag, its straps pulled tight
  const k = new THREE.Group(); k.position.set(x, y, z); k.rotation.y = ry; g.add(k); put(k, new THREE.SphereGeometry(0.5, 14, 9), c).scale.set(w, h * 1.12, d * 1.15); soft(k, c, w * 0.86, h * 0.86, d * 0.86, 0, -h * 0.04, 0, h * 0.3);
  for (const e of [-0.24, 0.24]) put(k, new THREE.TorusGeometry(0.5, 0.02, 4, 18), COL.oliveDark, e * w, 0, 0, 0, PI / 2).scale.set(d * 1.12, h * 1.1, 1.6);
}
function hook(g, x, y, z, s = 1) { put(g, new THREE.TorusGeometry(0.055, 0.018, 6, 12, PI * 1.6), COL.steel, x, y, z, 0, PI / 2, s > 0 ? 0 : PI); soft(g, COL.black, 0.09, 0.09, 0.08, x, y, z + s * 0.06, 0.01); }
// what carries it: two rails with their cross members, and at each axle a beam with its differential, leaf springs,
// shock absorbers and brake drums, and the shaft that drives it
function chassis(g, z0, z1, y, wx, axles, r) {
  for (const s of [-1, 1]) { slab(g, COL.black, [[z0, y - 0.08], [z1, y - 0.08], [z1, y + 0.08], [z0, y + 0.08]], s * 0.36, s * 0.45, 0.008); }
  for (let z = z0 + 0.3; z < z1; z += 1.05) box(g, COL.black, 0.74, 0.1, 0.07, 0, y, z);
  axles.forEach((z, i) => {
    rod(g, COL.greyDark, 0.065, [-wx + 0.15, r, z], [wx - 0.15, r, z], 10); put(g, new THREE.SphereGeometry(0.17, 12, 8), COL.greyDark, 0.08, r, z).scale.set(0.95, 1, 1.05); cyl(g, COL.greyDark, 0.05, 0.09, 0.2, 0.08, r, z + (i ? -0.22 : 0.22), i ? -PI / 2 : PI / 2, 0, 0, 10);
    for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) pipe(g, COL.black, 0.017, [[s * 0.5, r + 0.19 - k * 0.026, z - 0.5 + k * 0.12], [s * 0.5, r + 0.1 - k * 0.03, z], [s * 0.5, r + 0.19 - k * 0.026, z + 0.5 - k * 0.12]], 8, 5); rod(g, COL.steel, 0.022, [s * 0.58, r, z + 0.1], [s * 0.47, y + 0.16, z + 0.2], 7); rod(g, COL.black, 0.034, [s * 0.525, r + (y + 0.16 - r) * 0.5, z + 0.15], [s * 0.47, y + 0.16, z + 0.2], 8); cyl(g, COL.greyDark, r * 0.48, r * 0.48, 0.12, s * (wx - 0.14), r, z, 0, 0, PI / 2, 16); }
    if (i) rod(g, COL.greyDark, 0.036, [0.08, r + 0.03, z - 0.3], [0.05, y - 0.02, (axles[i - 1] + z) / 2], 8);
  }); rod(g, COL.greyDark, 0.036, [0.08, r + 0.03, axles[0] + 0.3], [0.05, y - 0.02, (axles[0] + axles[1]) / 2], 8); soft(g, COL.greyDark, 0.38, 0.3, 0.6, 0.05, y - 0.05, (axles[0] + axles[1]) / 2, 0.06);
}
const flap = (g, x, y, z) => { box(g, COL.black, 0.36, 0.34, 0.014, x, y, z, 0.06); box(g, COL.steel, 0.3, 0.025, 0.02, x, y - 0.13, z - 0.006, 0.06); };

// ---------------- the armoured 4x4, about 5.4 m long ----------------
const LEAN = (y) => 0.985 - Math.max(0, y - 1.46) * 0.17; // its cabin leans in toward the roof
// doors: two groups for the front doors, left and right, to be drawn apart so that they can open (see doorsOf)
// top: two groups for what turns on the roof ring and for the gun that tips up and down in it, to be drawn apart (see vehicle.js)
export function jeepBody(c = COL.tan, dark = COL.tanDark, doors = null, top = null) {
  const g = new THREE.Group(), WX = -0.45, R = 0.61, AY = 0.5;
  chassis(g, -2.45, 2.5, 0.62, 0.95, [-1.62, 1.6], 0.52);
  // the engine under a crowned bonnet, wings either side of it cut round the wheels, a flared lip over each
  loft(g, c, [sect(-2.6, 0.7, 0.68, 0.74, 1.2, 0.07, 0.01), sect(-2.5, 0.73, 0.72, 0.7, 1.29, 0.06, 0.025), sect(-1.9, 0.73, 0.73, 0.66, 1.385, 0.05, 0.05), sect(-1.16, 0.73, 0.73, 0.62, 1.47, 0.04, 0.03)]);
  const a0 = Math.asin((0.62 - AY) / R), lipA = Math.asin((0.56 - AY) / R);
  for (const s of [-1, 1]) {
    slab(g, c, [[-0.97, 0.62], ...arc(-1.62, AY, R, a0, PI - a0), [-2.36, 0.66], [-2.56, 0.78], [-2.64, 0.98], [-2.62, 1.16], [-2.5, 1.285], [-1.9, 1.37], [-1.18, 1.465], [-0.97, 1.465]], s * 0.7, s * 1.0, 0.045);
    slab(g, c, [[0.98, 0.62], [0.98, 1.47], [2.45, 1.47], [2.6, 1.38], [2.64, 1.2], [2.6, 0.8], [2.44, 0.66], ...arc(1.6, AY, R, a0, PI - a0)], s * 0.7, s * 1.0, 0.045);
    for (const z of [-1.62, 1.6]) { slab(g, dark, [...arc(z, AY, R + 0.085, lipA, PI - lipA, 14), ...arc(z, AY, R + 0.012, PI - lipA, lipA, 14)], s * 0.965, s * 1.15, 0.022); slab(g, COL.black, [...arc(z, AY, R + 0.02, a0, PI - a0), ...arc(z, AY, R - 0.012, PI - a0, a0)], s * 0.6, s * 0.99, 0); flap(g, s * 0.94, 0.5, z + R + 0.03); }
  }
  // bonnet: shut lines, a raised middle with louvres, hinges, latches, an air intake with its cowl
  loft(g, c, [sect(-2.3, 0.34, 0.3, 1.33, 1.37, 0.02, 0.012), sect(-2.1, 0.4, 0.36, 1.36, 1.43, 0.025, 0.014), sect(-1.35, 0.42, 0.38, 1.44, 1.52, 0.025, 0.014), sect(-1.24, 0.38, 0.34, 1.45, 1.5, 0.02, 0.01)]);
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) box(g, COL.black, 0.16, 0.012, 0.032, s * 0.16, 1.452 + i * 0.0145, -1.98 + i * 0.1, 0.35); beam(g, COL.black, 0.008, 0.012, [s * 0.655, 1.318, -2.46], [s * 0.655, 1.487, -1.2]); for (const z of [-2.2, -1.5]) soft(g, COL.black, 0.09, 0.02, 0.05, s * 0.67, 1.355 + (z + 2.2) * 0.13, z, 0.008); }
  pipe(g, COL.black, 0.052, [[0.98, 1.36, -1.42], [1.06, 1.42, -1.38], [1.045, 1.6, -1.2], [0.99, 2.08, -0.86], [0.98, 2.26, -0.78]], 18, 9); soft(g, COL.black, 0.14, 0.17, 0.17, 0.98, 2.33, -0.77, 0.04); // snorkel
  // the face: a slatted grille set back in its frame, lamps, a winch in a folded bumper, bull bar, tow hooks, plate
  soft(g, dark, 1.0, 0.4, 0.06, 0, 1.02, -2.61, 0.02); box(g, COL.black, 0.9, 0.32, 0.02, 0, 1.02, -2.643); for (let i = -4; i <= 4; i++) soft(g, dark, 0.034, 0.34, 0.05, i * 0.1, 1.02, -2.655, 0.01);
  for (const s of [-1, 1]) { headlamp(g, dark, s * 0.67, 1.06, -2.66); lampSmall(g, '#c8791f', s * 0.86, 1.07, -2.645, -1); hook(g, s * 0.52, 0.7, -2.95); rod(g, COL.black, 0.026, [s * 0.46, 0.72, -2.86], [s * 0.42, 1.24, -2.84], 9); }
  slab(g, dark, [[-2.62, 0.56], [-2.8, 0.58], [-2.89, 0.66], [-2.89, 0.8], [-2.82, 0.85], [-2.6, 0.85]], -1.0, 1.0, 0.025); rod(g, COL.black, 0.026, [-0.44, 1.24, -2.84], [0.44, 1.24, -2.84], 9); rod(g, COL.black, 0.02, [-0.44, 1.0, -2.85], [0.44, 1.0, -2.85], 8);
  soft(g, COL.black, 0.42, 0.1, 0.06, 0, 0.72, -2.9, 0.01); for (const y of [0.69, 0.75]) cyl(g, COL.steel, 0.016, 0.016, 0.3, 0, y, -2.935, 0, 0, PI / 2, 8); hook(g, 0, 0.72, -2.99); box(g, '#cfccc0', 0.4, 0.1, 0.008, -0.62, 0.72, -2.896); slab(g, COL.black, [[-2.78, 0.56], [-2.1, 0.36], [-2.08, 0.4], [-2.74, 0.6]], -0.6, 0.6, 0);
  // the cab: floor, sills, doors, pillars, a roof with its ribs and gutter, the wall behind
  box(g, dark, 1.86, 0.1, 2.3, 0, 0.66, 0.02); for (const x of [-0.45, 0.45]) for (let i = 0; i < 5; i++) box(g, COL.black, 0.42, 0.012, 0.03, x, 0.716, -0.8 + i * 0.09);
  loft(g, c, [sect(-0.8, 0.86, 0.82, 2.1, 2.16, 0.03, 0.02), sect(-0.68, 0.89, 0.86, 2.1, 2.2, 0.05, 0.035), sect(1.2, 0.89, 0.86, 2.1, 2.2, 0.05, 0.035), sect(1.3, 0.87, 0.83, 2.1, 2.17, 0.03, 0.02)]); box(g, dark, 1.66, 0.02, 1.86, 0, 2.092, 0.24);
  for (const x of [-0.62, 0.62]) soft(g, c, 0.07, 0.03, 1.7, x, 2.215, 0.28, 0.012);
  slab(g, c, [[1.18, 0.7], [1.27, 0.7], [1.27, 1.7], [1.18, 1.7]], -0.93, 0.93, 0.01); beam(g, c, 1.78, 0.08, [0, 2.0, 1.225], [0, 2.11, 1.225]);
  for (const s of [-1, 1]) {
    const P = (y, z) => [s * (LEAN(y) - 0.035), y, z];
    beam(g, c, 0.075, 0.1, [s * 0.935, 1.455, -1.2], [s * 0.845, 2.13, -0.715]); beam(g, COL.black, 0.03, 0.03, [s * 0.885, 1.47, -1.2], [s * 0.8, 2.1, -0.735]);
    beam(g, c, 0.07, 0.13, P(1.45, 0.225), P(2.12, 0.225)); beam(g, c, 0.07, 0.17, P(1.45, 1.17), P(2.12, 1.17)); beam(g, c, 0.07, 0.06, P(2.08, -0.72), P(2.08, 1.25)); rod(g, dark, 0.013, [s * 0.885, 2.13, -0.74], [s * 0.885, 2.13, 1.28], 6);
    for (const [z0, z1] of [[-0.97, 0.205], [0.24, 0.975]]) { // each door: its skin with a pressed panel, inner trim, hinges, handle, a seal round the glass
      const D = doors && z0 < 0 ? doors[s < 0 ? 0 : 1] : g;
      slab(D, c, [[z0, 0.66], [z1, 0.66], [z1, 1.465], [z0, 1.465]], s * 0.91, s * 0.995, 0.018); slab(D, c, [[z0 + 0.12, 0.8], [z1 - 0.12, 0.8], [z1 - 0.12, 1.24], [z0 + 0.12, 1.24]], s * 0.98, s * 1.012, 0.012); slab(D, dark, [[z0 + 0.04, 0.74], [z1 - 0.04, 0.74], [z1 - 0.04, 1.4], [z0 + 0.04, 1.4]], s * 0.88, s * 0.912, 0.01);
      for (const y of [0.82, 1.32]) { cyl(D, dark, 0.02, 0.02, 0.12, s * 1.012, y, z0 + 0.012, 0, 0, 0, 8); soft(D, dark, 0.016, 0.07, 0.11, s * 1.0, y, z0 + 0.07, 0.006); }
      soft(D, COL.black, 0.02, 0.08, 0.2, s * 1.0, 1.345, z1 - 0.16, 0.008); rod(D, COL.black, 0.011, [s * 1.03, 1.35, z1 - 0.24], [s * 1.03, 1.35, z1 - 0.09], 6); rod(D, COL.black, 0.012, [s * 0.87, 1.22, z0 + 0.3], [s * 0.87, 1.22, z1 - 0.2], 6); beam(D, COL.black, 0.02, 0.018, P(1.478, z0 + 0.02), P(1.478, z1 - 0.02));
    }
    mirror(g, s, 0.97, 1.72, -0.92); seat(g, s * 0.45, 0.96, -0.36); seat(g, s * 0.45, 0.96, 0.7);
    // running board on its brackets, treads across it; a can or a shovel strapped to the back
    soft(g, COL.black, 0.24, 0.045, 1.68, s * 1.05, 0.5, 0.0, 0.015); for (let i = 0; i < 9; i++) box(g, COL.steel, 0.19, 0.008, 0.03, s * 1.05, 0.526, -0.72 + i * 0.18); for (const z of [-0.6, 0.6]) rod(g, COL.black, 0.018, [s * 0.42, 0.6, z], [s * 1.02, 0.49, z], 6);
    lampSmall(g, '#a3241c', s * 0.82, 1.13, 2.655, 1); lampSmall(g, '#c8791f', s * 0.82, 0.99, 2.655, 1); hook(g, s * 0.5, 0.66, 2.86, -1); rod(g, dark, 0.018, [s * 0.88, 1.5, 1.4], [s * 0.88, 1.68, 1.4], 7); rod(g, dark, 0.018, [s * 0.88, 1.5, 2.44], [s * 0.88, 1.68, 2.44], 7); rod(g, dark, 0.018, [s * 0.88, 1.68, 1.36], [s * 0.88, 1.68, 2.48], 7);
  }
  jerry(g, -1.09, 0.98, 2.38, 0, COL.oliveDark); box(g, COL.black, 0.19, 0.03, 0.4, -1.09, 0.965, 2.38); box(g, COL.black, 0.012, 0.035, 0.42, -1.18, 1.2, 2.38);
  rod(g, COL.wood, 0.016, [1.03, 1.28, 1.2], [1.03, 1.28, 2.15], 7); soft(g, COL.steel, 0.02, 0.2, 0.28, 1.03, 1.28, 2.28, 0.008); for (const z of [1.35, 2.05]) soft(g, COL.black, 0.04, 0.06, 0.03, 1.02, 1.28, z, 0.008);
  // windscreen frame, its divider, wipers; inside it the dash, the dials, a radio, the tunnel and its levers, pedals
  beam(g, c, 1.86, 0.06, [0, 1.44, -1.22], [0, 1.495, -1.18]); beam(g, c, 0.05, 0.06, [0, 1.47, -1.2], [0, 2.12, -0.73]); beam(g, c, 1.66, 0.07, [0, 2.07, -0.775], [0, 2.14, -0.725]); for (const x of [-0.5, 0.36]) { rod(g, COL.black, 0.008, [x, 1.5, -1.225], [x + 0.2, 1.8, -1.01], 5); beam(g, COL.black, 0.012, 0.02, [x + 0.06, 1.63, -1.13], [x + 0.3, 1.86, -0.965]); }
  soft(g, COL.black, 1.8, 0.2, 0.3, 0, 1.36, -1.07, 0.04); soft(g, COL.black, 1.74, 0.16, 0.2, 0, 1.2, -1.1, 0.03); dials(g, WX, 1.37, -0.92, 0.5); radioSet(g, 0.12, 1.24, -0.92); soft(g, COL.black, 0.4, 0.1, 0.02, 0.56, 1.3, -0.915, 0.008); rod(g, COL.black, 0.012, [0.4, 1.4, -0.9], [0.74, 1.4, -0.9], 6);
  rod(g, COL.black, 0.028, [WX, 1.4, -0.84], [WX, 1.2, -1.1], 8); soft(g, dark, 0.26, 0.22, 1.7, 0, 0.8, -0.18, 0.05); for (const [x, z, l] of [[-0.03, -0.55, 0.32], [0.06, -0.42, 0.22]]) { rod(g, COL.steel, 0.01, [x, 0.9, z], [x, 0.9 + l, z - 0.04], 6); put(g, new THREE.SphereGeometry(0.028, 8, 6), COL.black, x, 0.9 + l, z - 0.04); } for (const x of [-0.6, -0.48, -0.34]) { box(g, COL.black, 0.07, 0.09, 0.012, x, 0.86, -1.0, -0.5); rod(g, COL.black, 0.008, [x, 0.88, -1.01], [x, 1.1, -1.12], 5); }
  // the load bed: a deck, stowed bags, cans and a rolled tarpaulin; a tailgate with its spare on a carrier; bumper, exhaust, plate, aerials
  box(g, dark, 1.6, 0.05, 1.4, 0, 1.45, 1.85); slab(g, c, [[2.55, 0.74], [2.62, 0.74], [2.62, 1.46], [2.55, 1.46]], -0.72, 0.72, 0.015); bag(g, COL.canvas, 0.74, 0.34, 0.44, 0.28, 1.65, 1.62, 0.15); bag(g, COL.canvasTan, 0.6, 0.3, 0.4, 0.42, 1.62, 2.14, -0.2); soft(g, COL.oliveDark, 0.52, 0.34, 0.48, -0.48, 1.65, 1.66, 0.02); for (const z of [1.5, 1.82]) box(g, COL.black, 0.54, 0.35, 0.025, -0.48, 1.652, z); jerry(g, -0.62, 1.48, 2.2); jerry(g, -0.42, 1.48, 2.2);
  cyl(g, COL.canvas, 0.1, 0.1, 1.3, 0, 1.86, 1.42, 0, 0, PI / 2, 12); for (const x of [-0.4, 0.4]) put(g, new THREE.TorusGeometry(0.104, 0.012, 5, 14), COL.black, x, 1.86, 1.42, 0, PI / 2);
  { const k = new THREE.Group(); k.position.set(0.12, 1.16, 2.84); k.rotation.y = -PI / 2; g.add(k); wheel(k, 0.47, 0.28, 0, 0, 0); } for (const e of [-0.2, 0.2]) beam(g, COL.black, 0.05, 0.05, [0.12 + e, 0.85, 2.64], [0.12 + e, 1.3, 2.64]);
  slab(g, dark, [[2.6, 0.56], [2.82, 0.58], [2.86, 0.66], [2.84, 0.76], [2.6, 0.78]], -1.0, 1.0, 0.022); box(g, '#cfccc0', 0.36, 0.1, 0.008, -0.7, 0.67, 2.866); pipe(g, '#5a4a40', 0.036, [[0.5, 0.5, 0.2], [0.62, 0.42, 1.0], [0.7, 0.62, 2.0], [0.72, 0.5, 2.5], [0.74, 0.48, 2.78]], 18, 8); cyl(g, '#5a4a40', 0.09, 0.09, 0.5, 0.63, 0.45, 0.72, PI / 2, 0, 0, 12);
  for (const [x, z, l] of [[-0.8, 1.32, 1.9], [0.8, 1.32, 1.5]]) { cyl(g, COL.black, 0.03, 0.045, 0.12, x, 2.24, z - 0.12, 0, 0, 0, 10); rod(g, COL.black, 0.007, [x, 2.28, z - 0.12], [x, 2.28 + l, z + 0.08], 5); }
  // roof ring, its armoured shields and the machine gun
  cyl(g, dark, 0.5, 0.54, 0.07, 0, 2.255, 0.2, 0, 0, 0, 28); put(g, new THREE.TorusGeometry(0.49, 0.026, 6, 28), COL.black, 0, 2.3, 0.2, PI / 2); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; cyl(g, COL.steel, 0.012, 0.012, 0.02, Math.cos(a) * 0.52, 2.296, 0.2 + Math.sin(a) * 0.52, 0, 0, 0, 6); }
  const [T, G] = top || [g, g];
  for (const s of [-1, 1]) {
    slab(T, c, [[-0.2, 2.31], [0.52, 2.31], [0.5, 2.62], [0.3, 2.74], [-0.14, 2.74]], s * 0.45, s * 0.485, 0.01); slab(T, COL.glass, [[0.0, 2.5], [0.24, 2.5], [0.24, 2.64], [0.0, 2.64]], s * 0.445, s * 0.49, 0.004); beam(T, c, 0.36, 0.035, [s * 0.29, 2.31, -0.27], [s * 0.27, 2.75, -0.17]); beam(T, COL.glass, 0.2, 0.045, [s * 0.29, 2.52, -0.225], [s * 0.285, 2.66, -0.193]); beam(T, dark, 0.03, 0.03, [s * 0.47, 2.31, -0.24], [s * 0.45, 2.74, -0.15]);
  }
  soft(G, COL.black, 0.11, 0.15, 0.62, 0, 2.5, 0.02, 0.015); soft(G, COL.black, 0.12, 0.05, 0.3, 0, 2.595, 0.02, 0.012); cyl(G, COL.black, 0.04, 0.04, 0.42, 0, 2.52, -0.5, PI / 2, 0, 0, 12); for (let i = 0; i < 5; i++) for (const a of [0, PI / 2]) cyl(G, '#0e0f0f', 0.011, 0.011, 0.084, 0, 2.52, -0.36 - i * 0.07, 0, 0, a, 6); cyl(G, COL.black, 0.02, 0.022, 0.8, 0, 2.52, -1.08, PI / 2, 0, 0, 10); cyl(G, COL.black, 0.031, 0.026, 0.13, 0, 2.52, -1.52, PI / 2, 0, 0, 10);
  for (const s of [-1, 1]) { rod(G, COL.black, 0.014, [s * 0.04, 2.5, 0.33], [s * 0.09, 2.5, 0.42], 6); rod(G, COL.black, 0.018, [s * 0.09, 2.42, 0.42], [s * 0.09, 2.58, 0.42], 7); } soft(G, COL.oliveDark, 0.15, 0.2, 0.28, 0.17, 2.44, 0.04, 0.012); pipe(G, '#8a6f38', 0.02, [[0.13, 2.53, 0.04], [0.09, 2.57, 0.03], [0.04, 2.54, 0.02]], 5, 5); rod(T, COL.black, 0.03, [0, 2.3, 0.02], [0, 2.43, 0.02], 8);
  return g;
}
export function jeepGlass() {
  if (!panesJ) {
    const L = [[[-0.8, 1.72, 1.225], [0.8, 1.72, 1.225], [0.78, 2.0, 1.225], [-0.78, 2.0, 1.225]]], X = (y) => LEAN(y) - 0.035;
    for (const s of [-1, 1]) { L.push([[s * 0.03, 1.49, -1.187], [s * 0.89, 1.49, -1.187], [s * 0.815, 2.08, -0.76], [s * 0.03, 2.08, -0.76]]); for (const q of [[[-1.1, 1.475], [0.165, 1.475], [0.165, 2.07], [-0.72, 2.07]], [[0.285, 1.475], [1.09, 1.475], [1.09, 2.07], [0.285, 2.07]]]) L.push(q.map(([z, y]) => [s * X(y), y, z])); }
    panesJ = GLASS_POLY(L);
  }
  return new THREE.Mesh(panesJ, glassMat());
}

// ---------------- the 6x6 cargo truck, about 7.2 m long ----------------
const LEANT = (y) => 1.075 - Math.max(0, y - 1.88) * 0.11;
// load: false leaves the bed bare, for what is built on the chassis
export function truckBody(c = COL.olive, dark = COL.oliveDark, cover = COL.canvas, load = true, doors = null) {
  const g = new THREE.Group(), WX = -0.5, AY = 0.56, R = 0.68;
  chassis(g, -3.5, 3.5, 0.86, 0.98, [-2.45, 1.2, 2.45], 0.56);
  // bonnet and wings
  loft(g, c, [sect(-3.62, 0.66, 0.62, 0.98, 1.6, 0.09, 0.02), sect(-3.5, 0.72, 0.68, 0.94, 1.72, 0.1, 0.035), sect(-3.1, 0.74, 0.72, 0.92, 1.8, 0.1, 0.045), sect(-2.68, 0.76, 0.76, 0.92, 1.87, 0.09, 0.03)]);
  const a0 = Math.asin((0.8 - AY) / R);
  for (const s of [-1, 1]) {
    slab(g, c, [[-1.72, 0.92], ...arc(-2.45, AY, R, a0, PI - a0, 12), [-3.4, 0.84], [-3.58, 0.96], [-3.62, 1.16], [-3.5, 1.33], [-3.2, 1.4], [-2.7, 1.42], [-2.7, 1.3], [-1.72, 1.3]], s * 0.68, s * 1.06, 0.05); slab(g, dark, [...arc(-2.45, AY, R + 0.08, a0 - 0.1, PI - a0 + 0.1, 14), ...arc(-2.45, AY, R + 0.01, PI - a0 + 0.1, a0 - 0.1, 14)], s * 1.03, s * 1.2, 0.022);
    slab(g, COL.black, [...arc(-2.45, AY, R + 0.015, a0, PI - a0), ...arc(-2.45, AY, R - 0.015, PI - a0, a0)], s * 0.6, s * 1.05, 0); flap(g, s * 0.98, 0.62, -1.7);
    headlamp(g, dark, s * 0.86, 1.13, -3.64, 0.105); lampSmall(g, '#c8791f', s * 0.86, 1.34, -3.53, -1); hook(g, s * 0.62, 0.76, -3.96); mirror(g, s, 1.05, 2.2, -2.42, 0.42, 0.19);
    for (let i = 0; i < 6; i++) box(g, COL.black, 0.014, 0.03, 0.2, s * 0.735, 1.5 + i * 0.045, -3.06, 0, 0, s * 0.3); for (const z of [-3.3, -2.8]) soft(g, COL.black, 0.03, 0.08, 0.05, s * 0.74, 1.62, z, 0.01);
    // steps up to the door, a round fuel tank on its straps, tool boxes behind it
    for (const y of [0.62, 0.92]) { soft(g, COL.black, 0.24, 0.035, 0.46, s * 1.02, y, -1.4, 0.01); for (let i = 0; i < 4; i++) box(g, COL.steel, 0.2, 0.008, 0.03, s * 1.02, y + 0.02, -1.56 + i * 0.1); } for (const z of [-1.62, -1.18]) rod(g, COL.black, 0.014, [s * 1.1, 0.6, z], [s * 1.06, 1.16, z], 6);
    if (s < 0) { cyl(g, dark, 0.27, 0.27, 0.92, -0.84, 0.74, -0.52, PI / 2, 0, 0, 22); for (const z of [-0.8, -0.24]) put(g, new THREE.TorusGeometry(0.275, 0.013, 5, 22), COL.steel, -0.84, 0.74, z); cyl(g, COL.black, 0.05, 0.05, 0.06, -0.96, 1.01, -0.6, 0, 0, 0.35, 10); } else { soft(g, dark, 0.44, 0.42, 0.9, 0.86, 0.76, -0.52, 0.025); for (const z of [-0.74, -0.3]) soft(g, COL.black, 0.02, 0.07, 0.06, 1.085, 0.84, z, 0.006); slab(g, c, [[-0.92, 0.6], [-0.12, 0.6], [-0.12, 0.92], [-0.92, 0.92]], 1.07, 1.092, 0.01); }
    // mudguards over the back wheels
    slab(g, COL.black, [...arc(1.2, 0.6, 0.66, 0.9, PI - 0.25, 9).map(([z, y]) => [z, Math.min(y, 1.1)]), ...arc(1.2, 0.6, 0.64, PI - 0.25, 0.9, 9).map(([z, y]) => [z, Math.min(y, 1.085)])], s * 0.76, s * 1.2, 0); slab(g, COL.black, [...arc(2.45, 0.6, 0.66, 0.25, PI - 0.9, 9).map(([z, y]) => [z, Math.min(y, 1.1)]), ...arc(2.45, 0.6, 0.64, PI - 0.9, 0.25, 9).map(([z, y]) => [z, Math.min(y, 1.085)])], s * 0.76, s * 1.2, 0); flap(g, s * 0.98, 0.58, 3.12);
    lampSmall(g, '#a3241c', s * 0.92, 0.94, 3.6, 1); lampSmall(g, '#c8791f', s * 0.78, 0.94, 3.6, 1); hook(g, s * 0.42, 0.84, 3.72, -1);
  }
  // the face
  soft(g, dark, 0.98, 0.66, 0.06, 0, 1.28, -3.63, 0.025); box(g, COL.black, 0.86, 0.54, 0.02, 0, 1.28, -3.662); for (let i = -4; i <= 4; i++) soft(g, dark, 0.034, 0.56, 0.05, i * 0.096, 1.28, -3.675, 0.01); soft(g, c, 0.3, 0.09, 0.02, 0, 1.575, -3.675, 0.01);
  slab(g, dark, [[-3.62, 0.62], [-3.82, 0.64], [-3.88, 0.72], [-3.88, 0.92], [-3.8, 0.97], [-3.62, 0.97]], -1.14, 1.14, 0.03); box(g, '#cfccc0', 0.44, 0.11, 0.008, 0, 0.8, -3.886); for (const s of [-1, 1]) { rod(g, COL.black, 0.024, [s * 0.98, 0.95, -3.82], [s * 0.98, 1.3, -3.8], 8); rod(g, COL.black, 0.024, [s * 0.98, 1.3, -3.8], [s * 0.72, 1.3, -3.8], 8); rod(g, COL.black, 0.024, [s * 0.72, 1.3, -3.8], [s * 0.72, 0.95, -3.82], 8); }
  // the cab: floor, back wall, doors, pillars, roof; seats and dash inside
  box(g, dark, 2.02, 0.08, 1.67, 0, 1.12, -1.865); slab(g, c, [[-1.07, 0.95], [-0.98, 0.95], [-0.98, 2.62], [-1.07, 2.62]], -1.03, 1.03, 0.02); box(g, COL.glass, 0.8, 0.3, 0.1, 0, 2.3, -1.025);
  loft(g, c, [sect(-2.52, 0.96, 0.9, 2.56, 2.63, 0.03, 0.02), sect(-2.36, 1.0, 0.95, 2.56, 2.68, 0.06, 0.045), sect(-1.1, 1.0, 0.95, 2.56, 2.68, 0.06, 0.045), sect(-0.97, 0.98, 0.92, 2.56, 2.64, 0.03, 0.03)]); box(g, dark, 1.82, 0.02, 1.36, 0, 2.55, -1.72); for (const x of [-0.5, 0, 0.5]) soft(g, c, 0.07, 0.03, 1.1, x, 2.73, -1.72, 0.012);
  cyl(g, dark, 0.33, 0.35, 0.05, 0.42, 2.735, -1.6, 0, 0, 0, 22); cyl(g, c, 0.3, 0.3, 0.03, 0.42, 2.77, -1.6, 0, 0, 0, 22); rod(g, COL.black, 0.012, [0.34, 2.8, -1.44], [0.5, 2.8, -1.44], 6); // roof hatch
  for (const s of [-1, 1]) {
    const P = (y, z) => [s * (LEANT(y) - 0.035), y, z]; beam(g, c, 0.075, 0.1, [s * 1.03, 1.86, -2.74], [s * 0.955, 2.6, -2.4]); beam(g, c, 0.07, 0.17, P(1.85, -1.08), P(2.6, -1.08)); beam(g, c, 0.07, 0.06, P(2.56, -2.42), P(2.56, -1.02)); rod(g, dark, 0.014, [s * 1.0, 2.6, -2.42], [s * 1.0, 2.6, -1.0], 6);
    const D = doors ? doors[s < 0 ? 0 : 1] : g;
    slab(D, c, [[-2.7, 1.3], [-1.72, 1.3], [-1.72, 1.0], [-1.17, 1.0], [-1.17, 1.875], [-2.7, 1.875]], s * 1.0, s * 1.09, 0.018); slab(D, c, [[-2.52, 1.4], [-1.36, 1.4], [-1.36, 1.68], [-2.52, 1.68]], s * 1.075, s * 1.106, 0.012); slab(D, dark, [[-2.6, 1.24], [-1.24, 1.24], [-1.24, 1.8], [-2.6, 1.8]], s * 0.97, s * 1.004, 0.01);
    for (const y of [1.42, 1.76]) { cyl(D, dark, 0.022, 0.022, 0.13, s * 1.106, y, -2.685, 0, 0, 0, 8); soft(D, dark, 0.016, 0.08, 0.13, s * 1.093, y, -2.61, 0.006); } soft(D, COL.black, 0.02, 0.09, 0.22, s * 1.093, 1.76, -1.34, 0.008); rod(D, COL.black, 0.012, [s * 1.125, 1.765, -1.43], [s * 1.125, 1.765, -1.27], 6); rod(g, COL.black, 0.014, [s * 1.13, 1.95, -1.05], [s * 1.12, 2.45, -1.05], 7); beam(D, COL.black, 0.02, 0.018, P(1.888, -2.68), P(1.888, -1.18));
    seat(g, s * 0.5, 1.4, -1.68, 0.54);
  }
  beam(g, c, 2.02, 0.06, [0, 1.85, -2.755], [0, 1.9, -2.73]); beam(g, c, 0.05, 0.06, [0, 1.88, -2.74], [0, 2.6, -2.41]); beam(g, c, 1.86, 0.07, [0, 2.55, -2.44], [0, 2.62, -2.4]); for (const x of [-0.6, 0.36]) { rod(g, COL.black, 0.009, [x, 1.92, -2.76], [x + 0.2, 2.25, -2.61], 5); beam(g, COL.black, 0.012, 0.02, [x + 0.05, 2.06, -2.7], [x + 0.32, 2.36, -2.56]); }
  soft(g, COL.black, 2.0, 0.22, 0.32, 0, 1.79, -2.52, 0.04); soft(g, COL.black, 1.9, 0.2, 0.2, 0, 1.6, -2.56, 0.03); dials(g, WX, 1.8, -2.33, 0.52); radioSet(g, 0.14, 1.63, -2.36); rod(g, COL.black, 0.028, [WX, 1.84, -2.2], [WX, 1.62, -2.48], 8); for (const [x, z, l] of [[0.02, -2.02, 0.42], [0.12, -1.9, 0.26]]) { rod(g, COL.steel, 0.011, [x, 1.15, z], [x, 1.15 + l, z - 0.05], 6); put(g, new THREE.SphereGeometry(0.03, 8, 6), COL.black, x, 1.15 + l, z - 0.05); } for (const x of [-0.66, -0.53, -0.38]) box(g, COL.black, 0.08, 0.1, 0.012, x, 1.3, -2.42, -0.5);
  // exhaust stack in its heat shield, the air cleaner across from it, the spare behind the cab
  cyl(g, '#5a4a40', 0.055, 0.055, 1.95, 0.93, 2.02, -0.84, 0, 0, 0, 12); put(g, new THREE.CylinderGeometry(0.09, 0.09, 1.0, 12, 1, true, -0.6, PI + 1.2), COL.black, 0.93, 2.0, -0.84); for (let i = 0; i < 8; i++) box(g, '#0e0f0f', 0.1, 0.05, 0.012, 0.94, 1.58 + i * 0.12, -0.748); pipe(g, '#5a4a40', 0.055, [[0.93, 2.98, -0.84], [0.93, 3.06, -0.83], [0.93, 3.12, -0.75]], 5, 10); cyl(g, dark, 0.17, 0.17, 0.5, -0.86, 1.55, -0.8, 0, 0, 0, 18); cyl(g, COL.black, 0.19, 0.19, 0.06, -0.86, 1.83, -0.8, 0, 0, 0, 18);
  for (const [x, l] of [[-0.94, 1.7]]) { cyl(g, COL.black, 0.03, 0.045, 0.12, x, 2.74, -1.15, 0, 0, 0, 10); rod(g, COL.black, 0.007, [x, 2.8, -1.15], [x, 2.8 + l, -0.95], 5); }
  slab(g, dark, [[3.5, 0.62], [3.6, 0.62], [3.62, 0.8], [3.5, 0.8]], -1.1, 1.1, 0.015); box(g, '#cfccc0', 0.4, 0.1, 0.008, -0.4, 0.71, 3.622);
  // the bed on its bearers: a planked floor between pressed sides, each a row of drop panels with ribs, hinges and latches
  for (let z = -0.6; z < 3.5; z += 0.8) box(g, COL.black, 2.2, 0.1, 0.08, 0, 1.06, z); box(g, dark, 2.34, 0.06, 4.34, 0, 1.15, 1.35); for (let x = -1.0; x <= 1.0; x += 0.2) box(g, COL.woodDark, 0.185, 0.03, 4.26, x, 1.195, 1.35);
  if (!load) return g;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) { const z = -0.78 + k * 1.075, e = z + 1.045; slab(g, c, [[z, 1.2], [e, 1.2], [e, 1.8], [z, 1.8]], s * 1.13, s * 1.185, 0.012); for (const y of [1.3, 1.5, 1.7]) soft(g, c, 0.03, 0.055, 0.94, s * 1.186, y, (z + e) / 2, 0.012); for (const q of [z + 0.16, e - 0.16]) { cyl(g, COL.black, 0.02, 0.02, 0.1, s * 1.2, 1.195, q, PI / 2, 0, 0, 7); } }
    for (let k = 0; k < 5; k++) { const z = -0.795 + k * 1.075; soft(g, dark, 0.09, 0.68, 0.075, s * 1.16, 1.5, z, 0.012); soft(g, COL.black, 0.035, 0.09, 0.05, s * 1.215, 1.74, z, 0.01); } rod(g, dark, 0.022, [s * 1.16, 1.83, -0.8], [s * 1.16, 1.83, 3.5], 7);
  }
  slab(g, c, [[-0.84, 1.2], [-0.79, 1.2], [-0.79, 2.0], [-0.84, 2.0]], -1.13, 1.13, 0.012); slab(g, c, [[3.49, 1.2], [3.55, 1.2], [3.55, 1.8], [3.49, 1.8]], -1.13, 1.13, 0.012); for (const x of [-0.75, 0, 0.75]) soft(g, c, 0.06, 0.5, 0.03, x, 1.5, 3.558, 0.012); for (const x of [-0.95, 0.95]) { pipe(g, COL.steel, 0.009, [[x, 1.76, 3.56], [x * 1.12, 1.52, 3.62], [x * 1.18, 1.3, 3.52]], 8, 5); } rod(g, COL.black, 0.016, [-0.3, 1.32, 3.6], [0.3, 1.32, 3.6], 6);
  tilt(g, cover, dark, -0.8, 3.5); return g;
}
// A canvas tilt over five hoops: taut across them, hanging a little slack between, laced down along the sides, its back
// flap rolled up and tied
function tilt(g, cover, dark, z0, z1) {
  const N = 32, M = 18, B = 4, P = [], I = [], w = 1.17, y0 = 1.76, yS = 2.36, H = 0.58; // y0 the hem, yS where the hoops begin to bend
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) {
    const v = j / N, u = i / M * 2 - 1, bay = v * B % 1, sag = Math.sin(Math.PI * (v === 1 ? 0 : bay)) ** 0.8, k = Math.abs(u); let x, y;
    if (k > 0.62) { const q = (k - 0.62) / 0.38; x = w; y = yS + (y0 - yS) * q; x -= 0.035 * sag * Math.sin(q * 2.6) - 0.012 * Math.sin(v * 95) * q; } else { const a = (1 - k / 0.62) * Math.PI / 2; x = w * Math.cos(a) ** 0.72; y = yS + H * Math.sin(a) ** 0.95; x -= 0.03 * sag * Math.cos(a); y -= 0.055 * sag * Math.sin(a); }
    P.push(Math.sign(u) * x, y + 0.004 * Math.sin(v * 61 + u * 7), z0 + (z1 - z0) * v);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + M + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals(); const mid = Math.floor(N / 2) * (M + 1) + M / 2; if (geo.attributes.normal.getY(mid) < 0) { geo.setIndex(I.map((_, k) => I[k - k % 3 + [0, 2, 1][k % 3]])); geo.computeVertexNormals(); }
  put(g, geo, cover); const inn = geo.clone(), ix = inn.index.array.slice(); for (let k = 0; k < ix.length; k += 3) { const t = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = t; } inn.setIndex(new THREE.BufferAttribute(ix, 1)); const n = inn.attributes.normal; for (let k = 0; k < n.count; k++) { n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); inn.attributes.position.setXYZ(k, inn.attributes.position.getX(k) * 0.985, inn.attributes.position.getY(k) - 0.012, inn.attributes.position.getZ(k)); } put(g, inn, '#4a4836'); // its inside
  for (let k = 0; k <= B; k++) { const z = z0 + (z1 - z0) * k / B, pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; pts.push([Math.sign(Math.cos(a)) * (w + 0.008) * Math.abs(Math.cos(a)) ** 0.72, yS + (H + 0.008) * Math.sin(a) ** 0.95, z]); } pipe(g, cover, 0.021, [[w + 0.008, y0 + 0.05, z], ...pts, [-w - 0.008, y0 + 0.05, z]], 26, 6); }
  for (const s of [-1, 1]) for (let z = z0 + 0.14; z < z1; z += 0.27) { rod(g, '#b7a98a', 0.006, [s * (w + 0.012), y0 + 0.06, z], [s * (w + 0.05), y0 - 0.1, z + 0.05], 4); }
  put(g, new THREE.CylinderGeometry(0.075, 0.075, w * 1.9, 10), cover, 0, 2.52, z1 + 0.03, 0, 0, Math.PI / 2); for (const x of [-0.6, 0.6]) rod(g, COL.black, 0.082, [x - 0.012, 2.52, z1 + 0.03], [x + 0.012, 2.52, z1 + 0.03], 10); // the back flap, rolled
  { const e = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; e.push([Math.cos(a) < 0 ? -w * Math.abs(Math.cos(a)) ** 0.72 : w * Math.cos(a) ** 0.72, yS + H * Math.sin(a) ** 0.95]); } const s = new THREE.Shape([[w, y0 - 0.02], ...e, [-w, y0 - 0.02]].map(([a, b]) => new THREE.Vector2(a, b))), f = new THREE.ShapeGeometry(s); f.rotateY(Math.PI); put(g, f, cover, 0, 0, z0 - 0.004); } // the front, closed behind the cab
}
export function truckGlass() {
  if (!panesT) {
    const L = [], X = (y) => LEANT(y) - 0.035;
    for (const s of [-1, 1]) L.push([[s * 0.03, 1.9, -2.73], [s * 0.99, 1.9, -2.73], [s * 0.92, 2.56, -2.425], [s * 0.03, 2.56, -2.425]], [[-2.69, 1.885], [-1.16, 1.885], [-1.16, 2.55], [-2.4, 2.55]].map(([z, y]) => [s * X(y), y, z]));
    panesT = GLASS_POLY(L);
  }
  return new THREE.Mesh(panesT, glassMat());
}

// The two front doors of a vehicle's cab as pieces of their own: each hung from its hinge, with its window. grip: where a hand
// takes hold of it, from the hinge. rest: the cab's glass without those two windows.
const HINGE = { jeep: [0.95, 0, -0.97], truck: [1.04, 0, -2.69] }, GRIP = { jeep: [0.02, 1.35, 1.1], truck: [0.03, 1.77, 1.42] };
export function doorsOf(kind, groups) {
  const T = kind === 'truck', H = HINGE[kind], all = (T ? truckGlass() : jeepGlass()).geometry.attributes, V = T ? [[6, 12], [18, 24]] : [[12, 18], [30, 36]]; // (which corners are theirs, in the order the panes are made)
  const cut = (from) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const a = []; for (const [i, j] of from) a.push(...all[k].array.slice(i * 3, j * 3)); g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); } return g; };
  const n = all.position.count, rest = cut([[0, V[0][0]], [V[0][1], V[1][0]], [V[1][1], n]]);
  return { rest, doors: groups.map((q, i) => { const s = i ? 1 : -1, at = [s * H[0], H[1], H[2]], body = dusty(bakeGeometry(q)).translate(-at[0], -at[1], -at[2]), pane = cut([V[i]]).translate(-at[0], -at[1], -at[2]); return { at, body, pane, grip: new THREE.Vector3(s * GRIP[kind][0], GRIP[kind][1], GRIP[kind][2]) }; }) };
}

// ---------------- the eight-wheeled carrier, about 7 m long ----------------
export function apc(c = COL.olive, dark = COL.oliveDark) {
  const g = new THREE.Group(), AX = [-2.2, -0.75, 0.8, 2.25];
  g.userData.vehicle = true;
  // welded plate: a keel between the wheels, sponsons over them, sides leaning in to a flat roof, a long sloping nose
  const ring = (z, k, b, m, t, y0, ym, yt) => [[k, y0, z], [b, ym - 0.16, z], [m, ym - 0.02, z], [m, ym + 0.1, z], [t, yt, z], [-t, yt, z], [-m, ym + 0.1, z], [-m, ym - 0.02, z], [-b, ym - 0.16, z], [-k, y0, z]];
  loft(g, c, [ring(-3.62, 0.62, 0.7, 0.92, 0.88, 1.1, 1.36, 1.5), ring(-3.42, 0.7, 0.76, 1.08, 1.0, 0.86, 1.36, 1.62), ring(-2.35, 0.78, 0.8, 1.3, 1.04, 0.6, 1.36, 2.04), ring(3.1, 0.78, 0.8, 1.3, 1.06, 0.6, 1.36, 2.12), ring(3.42, 0.76, 0.78, 1.24, 1.02, 0.74, 1.36, 2.0)], 0.2);
  for (const z of AX) for (const s of [-1, 1]) {
    wheel(g, 0.58, 0.4, s * 1.18, 0.58, z); rod(g, COL.greyDark, 0.055, [s * 0.4, 0.62, z], [s * 1.02, 0.58, z], 9); beam(g, COL.greyDark, 0.16, 0.05, [s * 0.76, 0.72, z - 0.2], [s * 1.0, 0.52, z]); beam(g, COL.greyDark, 0.16, 0.05, [s * 0.76, 0.72, z + 0.2], [s * 1.0, 0.52, z]);
    { const n = 9; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; put(g, new THREE.TorusGeometry(0.075, 0.014, 5, 10), COL.steel, s * 0.86, 0.72 + i * 0.045, z, PI / 2 + a * 0); } } slab(g, dark, [...arc(z, 0.66, 0.72, 0.62, PI - 0.62, 9), ...arc(z, 0.66, 0.68, PI - 0.62, 0.62, 9)], s * 1.12, s * 1.36, 0.01);
  }
  for (const s of [-1, 1]) {
    // plates bolted on over the sides, a grab rail, a tow cable clipped along, tools, smoke dischargers
    for (let k = 0; k < 4; k++) { const z = -1.55 + k * 1.22, q = (y) => s * (1.3 - (y - 1.46) * 0.38 + 0.03), pl = beam(g, c, 0.035, 1.1, [q(1.5), 1.5, z], [q(2.0), 2.0, z]); pl.updateMatrix(); for (const e of [-0.47, 0.47]) for (const y of [1.57, 1.93]) cyl(g, COL.steel, 0.02, 0.02, 0.05, q(y) + s * 0.015, y, z + e, 0, 0, s * (PI / 2 - 0.36), 6); }
    pipe(g, '#4a4c4d', 0.017, [[s * 1.33, 1.5, -2.2], [s * 1.36, 1.44, -1.2], [s * 1.36, 1.46, 0.4], [s * 1.36, 1.43, 1.9], [s * 1.31, 1.55, 2.9]], 26, 6); for (const z of [-1.6, 0.2, 1.9]) soft(g, COL.black, 0.04, 0.06, 0.05, s * 1.34, 1.45, z, 0.01);
    for (let k = 0; k < 4; k++) { const z = -2.05 + k * 0.17; cyl(g, dark, 0.045, 0.045, 0.24, s * (1.05 + k * 0.012), 2.14, z, -0.5, 0, -s * 0.5, 10); cyl(g, COL.black, 0.047, 0.047, 0.02, s * (1.105 + k * 0.012), 2.245, z - 0.056, -0.5, 0, -s * 0.5, 10); }
    headlamp(g, dark, s * 0.8, 1.52, -3.42, 0.085); beam(g, dark, 0.02, 0.02, [s * 0.94, 1.42, -3.5], [s * 0.94, 1.66, -3.36]); beam(g, dark, 0.02, 0.02, [s * 0.66, 1.42, -3.5], [s * 0.66, 1.66, -3.36]); beam(g, dark, 0.02, 0.02, [s * 0.66, 1.66, -3.36], [s * 0.94, 1.66, -3.36]); hook(g, s * 0.5, 1.12, -3.68); hook(g, s * 0.6, 0.9, 3.5, -1);
    mirror(g, s, 1.0, 1.98, -2.5, 0.24, 0.14); lampSmall(g, '#a3241c', s * 1.08, 1.5, 3.41, 1); lampSmall(g, '#c8791f', s * 1.08, 1.63, 3.39, 1); flap(g, s * 1.18, 0.62, 2.98); rod(g, COL.black, 0.016, [s * 1.0, 2.2, 1.0], [s * 1.0, 2.2, 2.6], 6); for (const z of [1.02, 1.8, 2.58]) rod(g, COL.black, 0.014, [s * 1.0, 2.08, z], [s * 1.0, 2.2, z], 6);
  }
  cyl(g, '#5a4a40', 0.09, 0.09, 1.3, 1.16, 2.02, 2.15, PI / 2, 0, 0, 14); put(g, new THREE.CylinderGeometry(0.13, 0.13, 1.0, 14, 1, true, 0, PI), COL.black, 1.16, 2.02, 2.1, PI / 2, 0, -PI / 2); // silencer and its guard
  // the nose: a wave-board folded down on it, ribs, the driver's hatch and periscopes, two armoured windows
  beam(g, dark, 1.9, 0.035, [0, 1.55, -3.52], [0, 1.88, -2.78]); for (const x of [-0.7, 0, 0.7]) beam(g, dark, 0.06, 0.05, [x, 1.57, -3.52], [x, 1.9, -2.78]);
  for (const s of [-1, 1]) { beam(g, dark, 0.56, 0.05, [s * 0.5, 1.93, -2.7], [s * 0.5, 2.05, -2.42]); beam(g, COL.glass, 0.44, 0.07, [s * 0.5, 1.955, -2.65], [s * 0.5, 2.03, -2.47]); }
  const hatch = (x, y, z, r) => { cyl(g, dark, r + 0.04, r + 0.06, 0.05, x, y, z, 0, 0, 0, 24); put(g, new THREE.SphereGeometry(r * 1.6, 24, 4, 0, PI * 2, 0, 0.68), c, x, y + 0.05 - r * 1.24, z); soft(g, dark, 0.14, 0.05, 0.1, x, y + 0.05, z + r + 0.02, 0.012); rod(g, COL.black, 0.012, [x - 0.08, y + 0.14, z - 0.06], [x + 0.08, y + 0.14, z - 0.06], 6); };
  hatch(-0.55, 2.09, -1.75, 0.28); for (const a of [-0.7, 0, 0.7]) { const x = -0.55 + Math.sin(a) * 0.42, z = -1.75 - Math.cos(a) * 0.42; soft(g, dark, 0.19, 0.1, 0.1, x, 2.12, z, 0.015, 0, -a); box(g, COL.glass, 0.14, 0.05, 0.012, x + Math.sin(a) * 0.05, 2.13, z - Math.cos(a) * 0.05, 0, -a); } hatch(0.55, 2.12, 2.3, 0.3); hatch(-0.55, 2.12, 2.3, 0.3); hatch(0.62, 2.09, -1.6, 0.26);
  for (let i = 0; i < 9; i++) box(g, COL.black, 0.6, 0.02, 0.035, 0.0, 2.092, -1.15 - i * 0.06, 0.4); // engine louvres
  // turret: faceted armour on its ring, the autocannon in a sleeve with a muzzle brake, a coaxial gun, sights, a machine gun on top
  cyl(g, dark, 0.84, 0.88, 0.1, 0, 2.15, 0.15, 0, 0, 0, 30); const tr = (y, a, b, z0, z1, d) => [[-a, y, z0], [a, y, z0], [b, y, z0 + d], [b, y, z1 - 0.2], [a * 1.15, y, z1], [-a * 1.15, y, z1], [-b, y, z1 - 0.2], [-b, y, z0 + d]];
  loft(g, c, [tr(2.2, 0.34, 0.78, -0.92, 1.02, 0.62), tr(2.42, 0.34, 0.8, -0.98, 1.06, 0.6), tr(2.74, 0.26, 0.6, -0.55, 0.92, 0.45)], 0.2); soft(g, dark, 1.0, 0.3, 0.36, 0, 2.45, 1.2, 0.03); for (let x = -0.45; x <= 0.45; x += 0.15) rod(g, COL.black, 0.009, [x, 2.32, 1.42], [x, 2.62, 1.42], 5); for (const y of [2.32, 2.62]) rod(g, COL.black, 0.011, [-0.5, y, 1.42], [0.5, y, 1.42], 5); bag(g, COL.canvas, 0.8, 0.26, 0.34, 0, 2.7, 1.2);
  soft(g, dark, 0.4, 0.34, 0.4, 0, 2.47, -0.98, 0.05); cyl(g, dark, 0.085, 0.1, 0.7, 0, 2.48, -1.45, PI / 2, 0, 0, 16); cyl(g, COL.black, 0.042, 0.05, 1.7, 0, 2.48, -2.55, PI / 2, 0, 0, 14); for (let i = 0; i < 3; i++) cyl(g, COL.black, 0.066, 0.066, 0.045, 0, 2.48, -3.2 - i * 0.075, PI / 2, 0, 0, 14); cyl(g, COL.black, 0.02, 0.022, 0.5, 0.15, 2.45, -1.3, PI / 2, 0, 0, 8);
  soft(g, dark, 0.28, 0.32, 0.36, 0.42, 2.86, -0.1, 0.03); box(g, COL.glass, 0.2, 0.17, 0.02, 0.42, 2.9, -0.285); soft(g, dark, 0.32, 0.03, 0.14, 0.42, 3.03, -0.32, 0.01); hatch(-0.3, 2.745, 0.42, 0.25); rod(g, COL.black, 0.025, [-0.3, 2.78, 0.05], [-0.3, 2.95, 0.02], 7); soft(g, COL.black, 0.08, 0.11, 0.46, -0.3, 3.0, -0.04, 0.012); cyl(g, COL.black, 0.014, 0.018, 0.62, -0.3, 3.01, -0.55, PI / 2, 0, 0, 8); soft(g, COL.oliveDark, 0.12, 0.13, 0.2, -0.18, 2.97, -0.04, 0.012);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) cyl(g, dark, 0.04, 0.04, 0.22, s * (0.72 + k * 0.01), 2.62, -0.02 + k * 0.13, -0.7, 0, -s * 0.6, 10); for (const [x, z, l] of [[-0.62, 0.85, 2.2], [0.62, 0.85, 1.6]]) { cyl(g, COL.black, 0.03, 0.045, 0.12, x * 0.9, 2.77, z, 0, 0, 0, 10); rod(g, COL.black, 0.007, [x * 0.9, 2.82, z], [x * 0.9, 2.82 + l, z + 0.25], 5); }
  // the back: a ramp with a door in it, its hinges and rams, stowage either side
  soft(g, dark, 1.42, 1.02, 0.07, 0, 1.36, 3.42, 0.02); soft(g, c, 0.62, 0.82, 0.05, 0, 1.36, 3.455, 0.02); rod(g, COL.black, 0.014, [0.2, 1.3, 3.5], [0.2, 1.46, 3.5], 6); box(g, COL.glass, 0.2, 0.07, 0.03, 0, 1.62, 3.475); for (const x of [-0.5, 0.5]) cyl(g, COL.black, 0.035, 0.035, 0.18, x, 0.86, 3.45, 0, 0, PI / 2, 10);
  jerry(g, -0.92, 1.62, 3.5, PI / 2); jerry(g, 0.92, 1.62, 3.5, PI / 2); for (const s of [-1, 1]) box(g, COL.black, 0.38, 0.03, 0.2, s * 0.92, 1.605, 3.5); bag(g, COL.canvas, 0.9, 0.32, 0.5, 0, 2.28, 2.95, 0.05); cyl(g, COL.canvasTan, 0.1, 0.1, 1.1, 0, 2.2, 1.72, 0, 0, PI / 2, 12);
  return g;
}

// Mud and dust: thrown up from the wheels and thickest low down, uneven, thinning out toward the roof. Written into the
// colours of a finished vehicle; `y0` is the height of the ground it stands on in the geometry's own space.
export function dusty(geo, y0 = 0) {
  const P = geo.attributes.position, C = geo.attributes.color, N = geo.attributes.normal, m = new THREE.Color('#7b6a4e');
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i) - y0, n = Math.sin(P.getX(i) * 9.1 + P.getZ(i) * 7.3) * Math.sin(P.getZ(i) * 4.7 - y * 6) * 0.5 + 0.5, low = 1 - Math.min(1, Math.max(0, (y - 0.25 - n * 0.35) / 1.05)), k = Math.min(0.62, low * low * 0.62 + (N.getY(i) > 0.7 ? 0.1 : 0.03) * (0.5 + n));
    C.setXYZ(i, C.getX(i) + (m.r - C.getX(i)) * k, C.getY(i) + (m.g - C.getY(i)) * k, C.getZ(i) + (m.b - C.getZ(i)) * k);
  }
  return geo;
}

// A body in two: what makes its shape, and the small fittings (handles, bolts, lamps' guards, straps) that nobody can
// make out from further off, so they are only drawn near.
export function twoParts(group) {
  const small = [], b = new THREE.Box3(), s = new THREE.Vector3(); group.updateWorldMatrix(true, true);
  group.traverse((o) => { if (o.isMesh && !o.material.transparent) { b.setFromObject(o, false).getSize(s); const m = [s.x, s.y, s.z].sort((p, q) => q - p); if (m[0] < 0.3 || (m[1] < 0.05 && m[0] < 1.3)) small.push(o); } });
  const fine = new THREE.Group(); for (const o of small) { o.updateWorldMatrix(true, false); const q = new THREE.Mesh(o.geometry, o.material); q.applyMatrix4(o.matrixWorld); fine.add(q); o.removeFromParent(); }
  return [group, fine];
}
export const NEAR = 48; // metres
