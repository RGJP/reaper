// What stands about the bases, modelled part by part: munition crates, the fuel tank, the radome, lattice masts, the missile
// canisters, the power plant, concrete barriers, the command desk, field tables, sandbags and the supply case. Every one keeps the
// outline it is bumped into as (bases.js). props.js passes these on, and is itself needed here: only functions at the top level.
import * as THREE from 'three';
import { chamfer } from './body.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, COL, cyl, paint, truckBody, truckGlass, TRUCK, wheel } from './props.js';
import { cage } from './cage.js';

const PI = Math.PI, V = (p) => new THREE.Vector3(...p), grp = () => new THREE.Group();
const put = (g, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, paint(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
const soft = (g, c, w, h, d, x, y, z, r = 0.02, rx = 0, ry = 0, rz = 0) => put(g, chamfer(w, h, d, Math.min(r, w * 0.4, h * 0.4, d * 0.4)), c, x, y, z, rx, ry, rz);
const rod = (g, c, r, a, b, seg = 6) => { const A = V(a), D = V(b).sub(A), m = put(g, new THREE.CylinderGeometry(r, r, D.length(), seg), c); m.position.copy(A).addScaledVector(D, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); return m; };
const pipe = (g, c, r, pts, n = 14, seg = 7) => put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)), n, r, seg), c);
const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const ring = (g, c, R, r, x, y, z, rx = PI / 2, seg = 28, ry = 0) => put(g, new THREE.TorusGeometry(R, r, 6, seg), c, x, y, z, rx, ry);
const nut = (g, x, y, z, rx = 0, rz = 0, r = 0.02) => cyl(g, COL.steel, r, r, r, x, y, z, rx, 0, rz, 6);
// a pipe flange with its bolts, across x (axis 'x'), y or z
function flange(g, c, r, x, y, z, axis = 'y', n = 8) { const k = grp(); k.position.set(x, y, z); if (axis === 'x') k.rotation.z = PI / 2; if (axis === 'z') k.rotation.x = PI / 2; g.add(k); for (const s of [-1, 1]) cyl(k, c, r, r, 0.03, 0, s * 0.02, 0, 0, 0, 0, 20); for (let i = 0; i < n; i++) { const a = i / n * PI * 2; cyl(k, COL.steel, 0.012, 0.012, 0.1, Math.cos(a) * r * 0.82, 0, Math.sin(a) * r * 0.82, 0, 0, 0, 6); } }
// a gate valve on a pipe along x: its body, bonnet, stem and handwheel
function valve(g, c, x, y, z, k = 1) { flange(g, c, 0.2 * k, x - 0.17 * k, y, z, 'x'); flange(g, c, 0.2 * k, x + 0.17 * k, y, z, 'x'); put(g, new THREE.SphereGeometry(0.16 * k, 16, 10), c, x, y, z); cyl(g, c, 0.09 * k, 0.12 * k, 0.24 * k, x, y + 0.2 * k, z, 0, 0, 0, 14); cyl(g, c, 0.13 * k, 0.13 * k, 0.03, x, y + 0.3 * k, z, 0, 0, 0, 14); rod(g, COL.steel, 0.016 * k, [x, y + 0.3 * k, z], [x, y + 0.6 * k, z]); ring(g, '#9b2a1f', 0.17 * k, 0.016 * k, x, y + 0.54 * k, z); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; rod(g, '#9b2a1f', 0.009 * k, [x, y + 0.54 * k, z], [x + Math.cos(a) * 0.17 * k, y + 0.54 * k, z + Math.sin(a) * 0.17 * k], 5); } }

// ---------------- munitions ----------------
// A wooden crate for two heavy shells, 1.35 x 0.52 x 0.8: boards on battens and skids, steel bands, rope handles, catches.
function shellCrate(k, i) {
  const B = [COL.olive, '#5f6545', '#6c7250'], D = COL.oliveDark, at = (n) => B[(n + i) % 3];
  for (const x of [-0.5, 0.5]) box(k, D, 0.1, 0.05, 0.78, x, 0.025, 0);
  for (const s of [-1, 1]) { // long sides, and the ends
    for (let j = 0; j < 3; j++) soft(k, at(j + (s > 0)), 1.3, 0.118, 0.022, 0, 0.112 + j * 0.122, s * 0.366, 0.004);
    for (let j = 0; j < 3; j++) soft(k, at(j + 1), 0.022, 0.118, 0.71, s * 0.638, 0.112 + j * 0.122, 0, 0.004);
    for (const x of [-0.5, 0.5]) soft(k, D, 0.09, 0.37, 0.022, x, 0.235, s * 0.387, 0.004); for (const z of [-0.3, 0.3]) soft(k, D, 0.022, 0.37, 0.08, s * 0.659, 0.235, z, 0.004);
    soft(k, D, 0.026, 0.06, 0.5, s * 0.661, 0.34, 0, 0.006); pipe(k, '#a5946b', 0.013, [[s * 0.67, 0.32, -0.15], [s * 0.7, 0.25, -0.1], [s * 0.705, 0.225, 0], [s * 0.7, 0.25, 0.1], [s * 0.67, 0.32, 0.15]], 10, 6); // the rope handle
    for (const x of [-0.24, 0.24]) { box(k, COL.greyDark, 0.05, 0.1, 0.008, x, 0.4, s * 0.381); box(k, COL.steel, 0.03, 0.05, 0.016, x, 0.41, s * 0.386); if (s > 0) rod(k, COL.steel, 0.006, [x - 0.025, 0.385, 0.395], [x + 0.025, 0.385, 0.395], 5); } // hinges behind, catches in front
    // stencilled: two lines and a hazard diamond
    box(k, '#c8b04a', 0.34, 0.026, 0.002, 0.08, 0.3, s * 0.3785); box(k, '#c8b04a', 0.24, 0.026, 0.002, 0.03, 0.25, s * 0.3785); box(k, '#c8b04a', 0.12, 0.026, 0.002, -0.03, 0.2, s * 0.3785); box(k, '#b9641f', 0.085, 0.085, 0.002, -0.3, 0.235, s * 0.3785, 0, 0, PI / 4); box(k, COL.black, 0.03, 0.03, 0.003, -0.3, 0.238, s * 0.379, 0, 0, PI / 4);
  }
  box(k, D, 1.25, 0.3, 0.7, 0, 0.25, 0); // (whatever shows between the boards)
  for (let j = 0; j < 4; j++) soft(k, at(j), 1.35, 0.026, 0.192, 0, 0.447, -0.294 + j * 0.196, 0.004); for (const x of [-0.36, 0.36]) soft(k, D, 0.09, 0.024, 0.76, x, 0.471, 0, 0.004);
  for (const x of [-0.1, 0.62, -0.62].slice(0, 1 + (i % 3))) { box(k, COL.greyDark, 0.028, 0.004, 0.8, x, 0.462, 0); for (const s of [-1, 1]) box(k, COL.greyDark, 0.028, 0.45, 0.004, x, 0.24, s * 0.401); } // banding
}
export function ammoPile() {
  const g = grp(), at = [[-0.75, 0, 0, 0.1], [0.75, 0, 0.1, -0.06], [-0.7, 0, 1.0, 0], [0.8, 0, 1.1, 0.12], [-0.65, 0.485, 0.3, 0.12], [0.8, 0.485, 0.6, -0.1], [0, 0.97, 0.5, 0.05]];
  at.forEach(([x, y, z, r], i) => { const k = grp(); k.position.set(x, y, z - 0.5); k.rotation.y = r; g.add(k); shellCrate(k, i); });
  return g;
}

// ---------------- fuel ----------------
// An upright storage tank on its ring of concrete: courses of plate, a shallow roof with a rail, vent and hatch, a caged ladder,
// a manway, the level gauge down its side, and the outlet with two valves.
export function fuelTank() {
  const g = grp(), P0 = '#b9bcb4', P1 = '#a6a9a2', P2 = '#989b94', S = COL.steel, F = COL.greyDark;
  put(g, lathe([[2.62, 0], [2.62, 0.13], [2.58, 0.17], [2.2, 0.17]], 40), COL.concrete); put(g, lathe([[2.3, 0.16], [2.3, 4.32], [2.36, 4.33], [2.36, 4.39], [2.3, 4.4], [0.24, 4.78], [0, 4.79]], 44), P0);
  for (const y of [0.98, 1.8, 2.62, 3.44]) put(g, lathe([[2.299, -0.02], [2.309, -0.008], [2.309, 0.008], [2.299, 0.02]], 44), P1, 0, y, 0); // the welds, lengthwise and round
  for (let i = 0; i < 25; i++) { const a = i * 1.257 + (i / 5 | 0) * 0.63, y = 0.57 + (i / 5 | 0) * 0.82; box(g, P1, 0.02, 0.8, 0.014, Math.sin(a) * 2.3, y, Math.cos(a) * 2.3, 0, a, 0); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; box(g, P2, 0.1, 0.012, 0.16, Math.sin(a) * 2.37, 0.18, Math.cos(a) * 2.37, 0, a, 0); nut(g, Math.sin(a) * 2.4, 0.2, Math.cos(a) * 2.4, 0, 0, 0.022); }
  // the roof: a rail round it, a breather with its hood, a hatch
  for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; cyl(g, S, 0.018, 0.018, 0.95, Math.sin(a) * 2.24, 4.84, Math.cos(a) * 2.24, 0, 0, 0, 6); } for (const y of [4.86, 5.3]) ring(g, S, 2.24, 0.018, 0, y, 0, PI / 2, 44);
  pipe(g, P1, 0.07, [[0.5, 4.7, -0.4], [0.5, 5.1, -0.4], [0.56, 5.24, -0.4], [0.7, 5.22, -0.4], [0.74, 5.1, -0.4]], 14, 10); cyl(g, F, 0.1, 0.1, 0.1, 0.5, 4.86, -0.4, 0, 0, 0, 14);
  cyl(g, P1, 0.3, 0.3, 0.14, 0.9, 4.72, 1.0, 0, 0, 0, 20); cyl(g, P2, 0.34, 0.34, 0.03, 0.9, 4.8, 1.0, 0, 0, 0, 20); box(g, F, 0.18, 0.03, 0.04, 0.9, 4.84, 1.0);
  // the ladder in its cage
  for (const s of [-1, 1]) { box(g, S, 0.05, 5.1, 0.014, s * 0.23 + 1.2, 2.75, 2.24); rod(g, S, 0.014, [s * 0.23 + 1.2, 1.2, 2.24], [s * 0.23 + 1.2, 1.2, 1.96]); rod(g, S, 0.014, [s * 0.23 + 1.2, 3.6, 2.24], [s * 0.23 + 1.2, 3.6, 1.96]); }
  for (let y = 0.35; y < 5.2; y += 0.3) rod(g, S, 0.012, [0.98, y, 2.24], [1.42, y, 2.24]);
  put(g, cage(0.23, 2.3, 5.2, { r: 0.35, deep: 0.68, step: 0.8 }), S, 1.2, 0, 2.24);
  // the manway, bolted shut
  { const k = grp(); k.rotation.y = -0.62; g.add(k); cyl(k, P1, 0.36, 0.36, 0.3, 0, 0.85, 2.36, PI / 2, 0, 0, 26); cyl(k, P2, 0.44, 0.44, 0.04, 0, 0.85, 2.49, PI / 2, 0, 0, 26); cyl(k, P1, 0.44, 0.44, 0.03, 0, 0.85, 2.53, PI / 2, 0, 0, 26); for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; nut(k, Math.cos(a) * 0.39, 0.85 + Math.sin(a) * 0.39, 2.555, PI / 2, 0, 0.022); } rod(k, F, 0.02, [-0.48, 1.3, 2.5], [-0.48, 0.5, 2.5]); rod(k, F, 0.018, [-0.12, 0.92, 2.6], [0.12, 0.92, 2.6]); }
  // the gauge board with its marks, and the plates: what is in it, and the diamond
  box(g, COL.white, 0.16, 3.2, 0.014, 0.42, 2.4, 2.29, 0, 0.18, 0); for (let i = 0; i < 16; i++) box(g, i % 4 ? F : '#a3221a', i % 4 ? 0.06 : 0.11, 0.016, 0.006, 0.4, 0.95 + i * 0.195, 2.3, 0, 0.18, 0); rod(g, S, 0.008, [0.54, 0.7, 2.27], [0.54, 4.2, 2.27], 5);
  { const k = grp(); k.rotation.y = -0.22; g.add(k); box(k, '#8e2f28', 0.9, 0.34, 0.012, 0, 2.55, 2.31); box(k, COL.white, 0.66, 0.05, 0.004, 0, 2.61, 2.318); box(k, COL.white, 0.44, 0.04, 0.004, 0, 2.5, 2.318); for (const [a, b, c] of [[0, 0.127, '#a3221a'], [-0.127, 0, '#2f5f95'], [0.127, 0, '#c8a52c'], [0, -0.127, COL.white]]) box(k, c, 0.17, 0.17, 0.012, a, 2.02 + b, 2.31, 0, 0, PI / 4); }
  // out at the foot: flange, valve, a second one, the riser, and the drip tray under them
  cyl(g, COL.yellow, 0.11, 0.11, 1.7, -3.05, 0.5, 0.6, 0, 0, PI / 2, 16); flange(g, COL.yellow, 0.2, -2.42, 0.5, 0.6, 'x'); valve(g, '#5c6468', -2.85, 0.5, 0.6); valve(g, '#5c6468', -3.45, 0.5, 0.6, 0.86); pipe(g, COL.yellow, 0.11, [[-3.8, 0.5, 0.6], [-3.93, 0.49, 0.6], [-4.0, 0.42, 0.6], [-4.02, 0.28, 0.6], [-4.02, 0, 0.6]], 12, 14);
  box(g, F, 1.3, 0.03, 0.6, -3.1, 0.03, 0.6); for (const s of [-1, 1]) box(g, F, 1.3, 0.1, 0.02, -3.1, 0.07, 0.6 + s * 0.3); for (const x of [-2.6, -3.7]) { box(g, F, 0.06, 0.38, 0.2, x, 0.2, 0.6); }
  return g;
}

// ---------------- radar and radio ----------------
export function radome() {
  const g = grp(), S = COL.steel, F = COL.greyDark;
  put(g, toCreasedNormals(new THREE.CylinderGeometry(2.6, 2.9, 2.4, 10), 0.3), COL.concrete, 0, 1.2, 0, 0, PI / 10); put(g, toCreasedNormals(new THREE.CylinderGeometry(3.02, 3.06, 0.22, 10), 0.3), COL.concreteDark, 0, 0.05, 0, 0, PI / 10);
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; const k = grp(); k.rotation.y = a; g.add(k); for (const x of [-0.45, 0.45]) for (const y of [0.7, 1.7]) if (i) cyl(k, COL.concreteDark, 0.03, 0.03, 0.02, x, y, 2.705 - y * 0.119, PI / 2 - 0.118, 0, 0, 10); if (i === 3 || i === 7) { box(k, F, 0.7, 0.5, 0.05, 0, 1.75, 2.53, -0.118); for (let j = 0; j < 6; j++) box(k, '#23272a', 0.6, 0.03, 0.05, 0, 1.56 + j * 0.076, 2.565 - j * 0.009, 0.5); } } // tie holes from the forms; louvres
  // the door, its frame, handle, lamp and step
  { const k = grp(); k.position.set(0, 0, 2.72); k.rotation.x = -0.118; g.add(k); box(k, COL.concreteDark, 1.24, 2.12, 0.1, 0, 1.06, 0.0); box(k, '#23272a', 1.04, 1.96, 0.1, 0, 0.99, 0.02); soft(k, '#59655f', 0.98, 1.9, 0.05, 0, 0.98, 0.06, 0.01); for (const y of [0.55, 1.4]) soft(k, '#4e5a54', 0.74, 0.62, 0.02, 0, y, 0.085, 0.008); for (const y of [0.35, 1.0, 1.65]) cyl(k, S, 0.018, 0.018, 0.13, -0.5, y, 0.085, 0, 0, 0, 8); box(k, S, 0.05, 0.16, 0.02, 0.38, 1.0, 0.095); rod(k, S, 0.012, [0.38, 1.03, 0.13], [0.27, 1.03, 0.13]); box(k, F, 0.2, 0.1, 0.12, 0, 2.24, 0.08); box(k, COL.yellow, 0.2, 0.2, 0.006, 0, 1.52, 0.1, 0, 0, PI / 4); } box(g, COL.concreteDark, 1.5, 0.16, 0.7, 0, 0.05, 3.2);
  // the platform on its brackets, with a kick plate and a rail
  put(g, lathe([[2.2, -0.1], [3.02, -0.1], [3.06, -0.06], [3.06, 0.08], [3.02, 0.08], [3.02, 0.02], [1.9, 0.02]], 40), F, 0, 2.55, 0); for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2, k = grp(); k.rotation.y = a; g.add(k); box(k, F, 0.05, 0.14, 0.75, 0, 2.38, 2.66); cyl(k, S, 0.02, 0.02, 1.02, 0, 3.12, 3.0, 0, 0, 0, 6); } for (const y of [3.14, 3.62]) ring(g, S, 3.0, 0.02, 0, y, 0, PI / 2, 44);
  { const k = grp(); k.rotation.y = 2.2; g.add(k); for (const s of [-1, 1]) box(k, S, 0.045, 3.5, 0.02, s * 0.22, 1.75, 3.14); for (let y = 0.3; y < 3.4; y += 0.3) rod(k, S, 0.013, [-0.22, y, 3.14], [0.22, y, 3.14]); }
  // the shell: flat panels bolted along their edges, no two quite the same white; its skirt; a lamp and a lightning rod on top
  put(g, lathe([[2.62, 0], [2.62, 0.34], [2.56, 0.38], [2.4, 0.38]], 36), '#aeb3b1', 0, 2.55, 0); for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; nut(g, Math.sin(a) * 2.63, 2.74, Math.cos(a) * 2.63, PI / 2, 0, 0.026); }
  const R = 3.3, src = new THREE.IcosahedronGeometry(R, 2), P = src.attributes.position, tones = ['#d7dad8', '#d1d5d3', '#dcdfdd'], heap = [[], [], []], seen = new Set(), a = new THREE.Vector3(), b = new THREE.Vector3(), key = (v) => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
  for (let i = 0; i < P.count; i += 3) { const low = Math.min(P.getY(i), P.getY(i + 1), P.getY(i + 2)); if (Math.max(P.getY(i), P.getY(i + 1), P.getY(i + 2)) < -2.1) continue; const t = heap[(i / 3 * 7 + (i / 27 | 0)) % 3]; for (let k = 0; k < 3; k++) t.push(P.getX(i + k), P.getY(i + k), P.getZ(i + k)); if (low > -2.4) for (let k = 0; k < 3; k++) { a.fromBufferAttribute(P, i + k); b.fromBufferAttribute(P, i + (k + 1) % 3); const n = [key(a), key(b)].sort().join(); if (!seen.has(n)) { seen.add(n); a.multiplyScalar(1.001); b.multiplyScalar(1.001); rod(g, '#b7bcba', 0.02, [a.x, a.y + 5, a.z], [b.x, b.y + 5, b.z], 4); } } }
  heap.forEach((t, i) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); q.computeVertexNormals(); put(g, q, tones[i], 0, 5, 0); });
  rod(g, S, 0.018, [0, 8.25, 0], [0, 9.2, 0]); cyl(g, F, 0.08, 0.1, 0.1, 0.35, 8.3, 0, 0, 0, 0, 12); cyl(g, '#a3221a', 0.06, 0.07, 0.14, 0.35, 8.42, 0, 0, 0, 0, 12);
  return g;
}
// A lattice mast of three legs, in bays of a metre: bolted sections painted red and white, a climbing ladder up the inside of
// one face, dishes in their shrouds on real mounts with their feeders, a sector of panel aerials, whips, the lamp.
export function mast(h = 22) {
  const g = grp(), S = COL.steel, F = COL.greyDark, L = [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]], bay = h > 12 ? 1.25 : 1, n = Math.round(h / bay), d = h / n, sec = Math.max(2, Math.round(3 / d)), k = (y) => 1 - 0.28 * y / h, c = (i) => ((i / sec | 0) & 1 ? COL.white : '#97352c'), at = (j, y) => [L[j][0] * k(y), y, L[j][1] * k(y)];
  box(g, COL.concreteDark, 1.7, 0.3, 1.7, 0, 0.1, 0); soft(g, COL.concrete, 1.5, 0.1, 1.5, 0, 0.28, 0, 0.03);
  for (const [x, z] of L) { cyl(g, F, 0.13, 0.13, 0.025, x, 0.34, z, 0, 0, 0, 14); for (let i = 0; i < 4; i++) nut(g, x + Math.cos(i * PI / 2 + 0.78) * 0.095, 0.37, z + Math.sin(i * PI / 2 + 0.78) * 0.095, 0, 0, 0.016); }
  for (let i = 0; i < n; i++) { const y0 = i * d + 0.3 * (i === 0), y1 = (i + 1) * d;
    for (let j = 0; j < 3; j++) { const q = (j + 1) % 3; if (i % sec === 0) { const e = Math.min(h, (i + sec) * d); rod(g, c(i), 0.045 - 0.016 * i / n, at(j, y0), at(j, e), 8); if (i) { const p = at(j, y0); cyl(g, F, 0.075, 0.075, 0.03, p[0], p[1], p[2], 0, 0, 0, 10); } } rod(g, c(i), 0.017, at(j, y1), at(q, y1), 5); rod(g, c(i), 0.015, at(i & 1 ? j : q, y0), at(i & 1 ? q : j, y1), 5); } }
  for (const s of [-1, 1]) rod(g, S, 0.012, [s * 0.16, 0.5, -0.44], [s * 0.16 * k(h), h, -0.44 * k(h)], 5); for (let y = 0.6; y < h - 0.2; y += 0.32) rod(g, S, 0.009, [-0.16 * k(y), y, -0.44 * k(y)], [0.16 * k(y), y, -0.44 * k(y)], 4); // the climb
  pipe(g, '#1d1e1f', 0.022, [[0.12, 0.4, 0.3], [0.09, h * 0.3, 0.26], [0.08, h * 0.6, 0.24], [0.07, h * 0.86, 0.22]], 16, 6); pipe(g, '#1d1e1f', 0.016, [[0.05, 0.4, 0.34], [0.03, h * 0.4, 0.3], [0.02, h * 0.75, 0.26]], 14, 5);
  soft(g, '#8f958f', 0.42, 0.6, 0.24, 0.12, 0.98, 0.6, 0.02); soft(g, '#7f857f', 0.36, 0.52, 0.02, 0.12, 0.98, 0.73, 0.01); box(g, F, 0.03, 0.09, 0.02, 0.24, 0.98, 0.747); // the box at its foot
  for (const [y, a, r] of [[h * 0.6, 0.4, 0.42], [h * 0.74, 2.4, 0.5], [h * 0.85, 4.2, 0.36]]) { // microwave dishes: a pole, a yoke, a deep shroud with its cover, the radio behind
    const m = grp(); m.position.set(Math.sin(a) * 0.52 * k(y), y, Math.cos(a) * 0.52 * k(y)); m.rotation.y = a; g.add(m);
    rod(m, S, 0.035, [0, -0.45, 0.04], [0, 0.45, 0.04], 10); for (const e of [-0.32, 0.32]) box(m, F, 0.3, 0.05, 0.05, 0, e, -0.06); box(m, F, 0.12, 0.26, 0.1, 0, 0, 0.1); put(m, lathe([[0, 0], [0.1, 0.0], [r * 0.7, 0.05], [r, 0.14], [r + 0.02, 0.15], [r + 0.02, 0.17], [r, 0.18], [r, 0.42], [r + 0.015, 0.43], [r + 0.012, 0.455], [r * 0.6, 0.475], [0, 0.48]], 28), COL.white, 0, 0, 0.14, PI / 2);
    soft(m, '#a9aea8', 0.2, 0.24, 0.1, -0.02, -0.02, 0.0, 0.02); pipe(m, '#1d1e1f', 0.014, [[-0.02, -0.14, 0], [-0.03, -0.35, -0.04], [-0.05, -0.55, -0.22]], 8, 5); }
  if (h > 7) for (let i = 0; i < 3; i++) { const m = grp(); m.rotation.y = i * PI * 2 / 3 + 0.5; m.position.y = h - 0.75; g.add(m); for (const e of [-0.4, 0.4]) rod(m, F, 0.016, [0, e, 0.1], [0, e, 0.62], 6); rod(m, S, 0.025, [0, -0.6, 0.62], [0, 0.6, 0.62], 8); soft(m, '#c9ccc8', 0.2, 1.15, 0.09, 0, 0, 0.71, 0.03); for (const x of [-0.05, 0.05]) cyl(m, F, 0.014, 0.014, 0.06, x, -0.6, 0.71, 0, 0, 0, 6); }
  cyl(g, F, 0.4, 0.4, 0.03, 0, h, 0, 0, 0, 0, 3); rod(g, S, 0.03, [0, h, 0], [0, h + 0.5, 0], 8); rod(g, COL.white, 0.02, [0, h + 0.5, 0], [0, h + 2.9, 0], 7); rod(g, COL.white, 0.012, [0.24, h, -0.1], [0.24, h + 1.6, -0.1], 5);
  cyl(g, F, 0.05, 0.06, 0.06, -0.24, h + 0.05, -0.12, 0, 0, 0, 12); put(g, lathe([[0.062, 0], [0.066, 0.05], [0.066, 0.12], [0.04, 0.17], [0, 0.18]], 14), '#a3221a', -0.24, h + 0.08, -0.12);
  return g;
}

// ---------------- missiles ----------------
// The launcher: four ribbed canisters in a cradle, raised off the truck's bed on two rams, its jacks down.
export function sam() {
  const g = grp(), O = COL.olive, D = COL.oliveDark, F = COL.greyDark, S = COL.steel;
  g.add(truckBody(undefined, undefined, undefined, false)); g.add(truckGlass()); g.userData.vehicle = true; for (const [x, z] of TRUCK.wheels) wheel(g, TRUCK.wheelR, 0.4, x, TRUCK.wheelR, z);
  const r = grp(); r.position.set(0, 1.6, 2.4); r.rotation.x = 0.6; g.add(r);
  const tube = [[0, 0.03], [0.17, 0.03], [0.235, 0.0], [0.255, 0.02], [0.255, 0.12], [0.235, 0.14]]; for (const y of [0.75, 1.5, 2.25, 3.0, 3.75]) tube.push([0.235, y - 0.04], [0.252, y - 0.03], [0.252, y + 0.03], [0.235, y + 0.04]); tube.push([0.235, 4.46], [0.265, 4.48], [0.265, 4.6], [0.235, 4.61], [0.21, 4.66], [0.12, 4.72], [0, 4.74]);
  for (const x of [-0.75, -0.25, 0.25, 0.75]) { put(r, lathe(tube, 22), O, x, 0.4, 0.3, -PI / 2); cyl(r, COL.yellow, 0.2375, 0.2375, 0.05, x, 0.4, -3.95, PI / 2, 0, 0, 22); cyl(r, D, 0.14, 0.14, 0.02, x, 0.4, 0.275, PI / 2, 0, 0, 16); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; nut(r, x + Math.cos(a) * 0.25, 0.4 + Math.sin(a) * 0.25, -4.2, PI / 2, 0, 0.014); } box(r, COL.white, 0.05, 0.003, 0.5, x, 0.637, -1.1); pipe(r, '#1d1e1f', 0.018, [[x, 0.32, 0.3], [x, 0.18, 0.42], [x * 0.7, 0.02, 0.3], [x * 0.4, -0.02, -0.1]], 10, 6); }
  for (const z of [-0.3, -1.6, -2.9, -3.7]) { box(r, D, 2.16, 0.07, 0.12, 0, 0.115, z); box(r, D, 2.1, 0.04, 0.08, 0, 0.665, z); for (const s of [-1, 1]) box(r, D, 0.06, 0.6, 0.1, s * 1.05, 0.39, z); } for (const x of [-0.62, 0.62]) box(r, D, 0.14, 0.18, 4.0, x, 0.0, -1.8); for (const z of [-0.9, -2.2]) rod(r, D, 0.03, [-0.62, 0, z], [0.62, 0, z - 0.8], 6);
  // hinge blocks, the two rams, the box that works them
  for (const s of [-1, 1]) { box(g, F, 0.16, 0.4, 0.4, s * 0.62, 1.48, 2.35); cyl(g, S, 0.06, 0.06, 0.24, s * 0.62, 1.6, 2.4, 0, 0, PI / 2, 14); rod(g, D, 0.085, [s * 0.36, 1.42, 0.35], [s * 0.36, 2.0, 0.6], 14); rod(g, S, 0.05, [s * 0.36, 1.98, 0.59], [s * 0.36, 2.78, 0.9], 12); cyl(g, F, 0.1, 0.1, 0.03, s * 0.36, 2.0, 0.6, 0.4, 0, 0, 14);
    for (const z of [-0.75, 3.35]) { box(g, D, 0.4, 0.14, 0.16, s * 1.02, 0.98, z); box(g, D, 0.16, 0.62, 0.16, s * 1.2, 0.78, z); cyl(g, S, 0.045, 0.045, 0.45, s * 1.2, 0.28, z, 0, 0, 0, 12); cyl(g, F, 0.18, 0.18, 0.04, s * 1.2, 0.03, z, 0, 0, 0, 16); } }
  soft(g, O, 0.8, 0.55, 0.42, -0.6, 1.62, -0.45, 0.02); for (let i = 0; i < 5; i++) box(g, D, 0.5, 0.02, 0.02, -0.6, 1.5 + i * 0.05, -0.23); soft(g, D, 0.3, 0.2, 0.02, 0.0, 1.55, -0.22, 0.01); pipe(g, '#1d1e1f', 0.022, [[-0.3, 1.45, -0.2], [0, 1.4, 0.2], [0.2, 1.42, 1.2], [0.3, 1.5, 2.2]], 14, 6);
  return g;
}

// ---------------- artillery ----------------
// A towed 155 mm howitzer dug in and laid (after the American M198): on its firing base with the wheels just off the ground, the two box
// trails spread behind, the tube up. It looks along -z; the middle of the carriage is the middle of it. up: how far the tube is raised.
export function howitzer(up = 0.68) {
  const g = grp(), O = COL.olive, D = COL.oliveDark, F = COL.greyDark, S = COL.steel, K = '#1d1e1f', G = '#555b3f';
  // the firing base, a dished steel plate, and the bottom carriage over it with its turning ring and scale
  put(g, lathe([[0, 0.02], [0.78, 0.02], [0.84, 0.06], [0.84, 0.13], [0.5, 0.2], [0.42, 0.3], [0, 0.3]], 32), F, 0, 0, -0.1);
  put(g, lathe([[0, 0.3], [0.7, 0.3], [0.78, 0.34], [0.78, 0.62], [0.72, 0.66], [0, 0.66]], 36), O, 0, 0, 0); put(g, lathe([[0.781, 0.5], [0.79, 0.5], [0.79, 0.56], [0.781, 0.56]], 36), S);
  soft(g, D, 1.5, 0.3, 1.1, 0, 0.55, 0.1, 0.04); for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; nut(g, Math.sin(a) * 0.62, 0.67, Math.cos(a) * 0.62, 0, 0, 0.025); }
  // the axle: an arm down to each wheel, its brake drum and hub
  for (const s of [-1, 1]) {
    rod(g, D, 0.09, [s * 0.55, 0.62, -0.35], [s * 0.98, 0.7, -0.62], 12); rod(g, D, 0.05, [s * 0.6, 0.82, -0.1], [s * 0.96, 0.72, -0.58], 10); soft(g, O, 0.16, 0.34, 0.3, s * 0.93, 0.7, -0.62, 0.03); wheel(g, 0.56, 0.3, s * 1.2, 0.62, -0.62);
    // a trail: a tapering box beam with its flanges, straps, the lifting handle, tools clamped along it, the float and the spade dug in at its end
    const t = grp(); t.position.set(s * 0.62, 0.46, 0.45); t.rotation.y = s * 0.42; g.add(t);
    const L = 4.7, sh = new THREE.Shape([[0, 0.24], [L, 0.12], [L, -0.16], [0, -0.26]].map(([a, b]) => new THREE.Vector2(a, b))), beam = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 }); beam.rotateY(-PI / 2); beam.translate(0.15, 0, 0); put(t, beam, O);
    for (const y of [0, 1]) box(t, D, 0.36, 0.022, L, 0, y ? 0.193 : -0.222, L / 2, y ? 0.0255 : -0.0213); for (const z of [0.7, 1.9, 3.1, 4.2]) box(t, D, 0.335, 0.4 - z * 0.035, 0.06, 0, -0.01, z);
    pipe(t, F, 0.018, [[s * 0.2, 0.06, 2.3], [s * 0.27, 0.1, 2.36], [s * 0.27, 0.1, 2.84], [s * 0.2, 0.06, 2.9]], 12, 6); pipe(t, F, 0.018, [[s * 0.18, 0.03, 3.9], [s * 0.25, 0.06, 3.94], [s * 0.25, 0.06, 4.34], [s * 0.18, 0.03, 4.4]], 12, 6);
    rod(t, COL.wood, 0.02, [-s * 0.19, 0.08, 1.0], [-s * 0.19, 0.03, 2.7], 8); box(t, S, 0.02, 0.2, 0.26, -s * 0.2, 0.07, 0.86); for (const z of [1.2, 2.4]) box(t, K, 0.05, 0.08, 0.04, -s * 0.18, 0.06, z);
    soft(t, D, 0.62, 0.07, 0.5, 0, -0.33, L - 0.1, 0.02); for (const x of [-0.22, 0.22]) box(t, D, 0.03, 0.3, 0.36, x, -0.2, L - 0.05, 0.2); box(t, F, 0.86, 0.62, 0.05, 0, -0.32, L + 0.24, 0.3); for (const x of [-0.3, 0, 0.3]) box(t, F, 0.05, 0.4, 0.07, x, -0.2, L + 0.2, 0.3);
    if (s > 0) { put(t, new THREE.TorusGeometry(0.11, 0.032, 8, 18), F, 0, -0.02, L + 0.22, 0, PI / 2, 0); box(t, F, 0.1, 0.1, 0.14, 0, -0.02, L + 0.05); }
  }
  // the top carriage: two tall cheeks that carry the trunnions, braced across, the range card on the right one
  const TY = 1.66, TZ = 0.2, cheek = new THREE.Shape([[-0.42, 0.64], [0.46, 0.64], [0.5, 1.0], [0.42, TY + 0.22], [0.02, TY + 0.22], [-0.2, 1.36]].map(([a, b]) => new THREE.Vector2(a, b)));
  for (const s of [-1, 1]) {
    const c = new THREE.ExtrudeGeometry(cheek, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 }); c.rotateY(-PI / 2); put(g, c, O, s * 0.52 + 0.06, 0, 0); box(g, D, 0.05, 0.62, 0.2, s * 0.61, 1.1, 0.12, 0.12); cyl(g, S, 0.12, 0.12, 0.09, s * 0.63, TY, TZ, 0, 0, PI / 2, 18); cyl(g, F, 0.16, 0.16, 0.04, s * 0.6, TY, TZ, 0, 0, PI / 2, 18); for (let i = 0; i < 6; i++) nut(g, s * 0.625, TY + Math.sin(i * PI / 3) * 0.135, TZ + Math.cos(i * PI / 3) * 0.135, 0, PI / 2, 0.014);
    soft(g, O, 0.2, 0.42, 0.24, s * 0.56, TY + 0.34, TZ + 0.16, 0.03); box(g, '#c9c8bd', 0.13, 0.3, 0.006, s * 0.56, TY + 0.36, TZ + 0.284); for (let i = 0; i < 6; i++) box(g, '#55574f', 0.1, 0.006, 0.002, s * 0.56, TY + 0.25 + i * 0.04, TZ + 0.288);
    // the laying gear: a gearbox, a shaft and a handwheel each side, a seatless gunner's platform on the trail
    soft(g, F, 0.18, 0.22, 0.24, s * 0.74, 1.14, 0.3, 0.02); rod(g, S, 0.02, [s * 0.74, 1.14, 0.3], [s * 0.8, 1.2, 0.62], 8); { const k = grp(); k.position.set(s * 0.8, 1.2, 0.64); k.rotation.x = -0.25; g.add(k); put(k, new THREE.TorusGeometry(0.16, 0.014, 6, 24), K); for (const a of [0, PI / 2]) box(k, K, 0.32, 0.02, 0.012, 0, 0, 0, 0, 0, a); cyl(k, S, 0.014, 0.014, 0.09, 0.15, 0, 0.05, PI / 2, 0, 0, 8); }
  }
  box(g, D, 0.94, 0.18, 0.12, 0, 0.86, 0.36); box(g, D, 0.94, 0.1, 0.1, 0, 0.78, -0.3);
  { const x = -0.8, y = TY + 0.2; rod(g, F, 0.03, [-0.66, TY, 0.24], [x, y, 0.3], 8); soft(g, D, 0.13, 0.22, 0.16, x, y + 0.08, 0.3, 0.02); cyl(g, K, 0.035, 0.035, 0.2, x, y, 0.42, PI / 2, 0, 0, 12); cyl(g, K, 0.045, 0.04, 0.05, x, y, 0.53, PI / 2, 0, 0, 12); cyl(g, D, 0.036, 0.036, 0.26, x, y + 0.3, 0.3, 0, 0, 0, 12); soft(g, D, 0.1, 0.09, 0.12, x, y + 0.46, 0.28, 0.02); box(g, '#22323a', 0.07, 0.06, 0.005, x, y + 0.46, 0.217); } // the panoramic sight
  soft(g, D, 0.12, 0.14, 0.2, 0.78, TY + 0.22, 0.32, 0.02); rod(g, F, 0.03, [0.66, TY, 0.24], [0.78, TY + 0.18, 0.3], 8); cyl(g, K, 0.035, 0.035, 0.26, 0.78, TY + 0.26, 0.36, PI / 2, 0, 0, 12); // the elbow telescope
  // what rises with the tube. a: its own space, the bore along -z
  const a = grp(); a.position.set(0, TY, TZ); a.rotation.x = up; g.add(a);
  // the cradle: a long open trough of plate and struts under the tube, its yokes, the two equilibrators beside it
  for (const s of [-1, 1]) { box(a, O, 0.04, 0.24, 2.5, s * 0.27, -0.12, -1.05); box(a, D, 0.08, 0.035, 2.5, s * 0.28, 0.0, -1.05); box(a, D, 0.08, 0.035, 2.5, s * 0.28, -0.25, -1.05); for (let i = 0; i < 6; i++) box(a, D, 0.055, 0.22, 0.04, s * 0.29, -0.12, -0.05 - i * 0.42);
    cyl(a, O, 0.13, 0.13, 0.3, s * 0.38, 0, 0, 0, 0, PI / 2, 18); rod(g, G, 0.075, [s * 0.4, 0.8, -0.38], [s * 0.4, 1.5, -0.78], 16); rod(g, S, 0.042, [s * 0.4, 1.46, -0.76], [s * 0.4, TY + Math.sin(up) * 1.15 - Math.cos(up) * 0.18, TZ - Math.cos(up) * 1.15 - Math.sin(up) * 0.18], 12); }
  for (const z of [0.1, -0.9, -2.2]) { put(a, new THREE.TorusGeometry(0.245, 0.04, 8, 28), D, 0, 0.02, z); box(a, O, 0.5, 0.05, 0.14, 0, -0.26, z); }
  // the recoil gear over the tube: two long cylinders with their heads, the buffer between them
  for (const s of [-1, 1]) { put(a, lathe([[0, 0], [0.085, 0], [0.1, 0.02], [0.1, 0.12], [0.088, 0.14], [0.088, 2.16], [0.1, 2.18], [0.1, 2.28], [0.085, 2.3], [0, 2.3]], 20), G, s * 0.17, 0.31, 0.28, -PI / 2); for (const z of [-0.2, -1.0, -1.7]) box(a, D, 0.24, 0.05, 0.07, s * 0.17, 0.215, z); }
  put(a, lathe([[0, 0], [0.06, 0], [0.066, 0.02], [0.066, 1.5], [0.05, 1.54], [0, 1.54]], 16), D, 0, 0.44, 0.1, -PI / 2); for (const z of [0, -1.2]) box(a, D, 0.5, 0.07, 0.06, 0, 0.36, z);
  // the tube: breech ring, the swell over the chamber, the long taper; then the double-baffle brake with its two windows on each side
  put(a, lathe([[0.078, 5.7], [0.108, 5.7], [0.112, 5.6], [0.12, 4.6], [0.142, 2.9], [0.165, 1.8], [0.178, 0.6], [0.2, 0.55], [0.2, -0.32], [0.078, -0.32]], 32), O, 0, 0, 0.1, -PI / 2); put(a, lathe([[0.078, 5.7], [0.078, 4.9]], 24), K, 0, 0, 0.1, -PI / 2);
  soft(a, F, 0.54, 0.5, 0.34, 0, 0.0, 0.56, 0.05); cyl(a, K, 0.15, 0.15, 0.03, 0, 0, 0.735, PI / 2, 0, 0, 28); cyl(a, S, 0.115, 0.115, 0.05, 0, 0, 0.75, PI / 2, 0, 0, 24); { const k = grp(); k.position.set(-0.3, 0, 0.74); a.add(k); soft(k, F, 0.1, 0.3, 0.1, 0, 0, 0, 0.02); rod(k, S, 0.02, [0, 0.12, 0.02], [-0.2, 0.34, 0.06], 8); }
  { const Z = -5.6, B = '#3b3e33', w = 0.2, h = 0.17; for (const [z, d] of [[Z, 0.1], [Z - 0.3, 0.09], [Z - 0.6, 0.1]]) { const s = new THREE.Shape([[-w, -h * 0.55], [-w * 0.6, -h], [w * 0.6, -h], [w, -h * 0.55], [w, h * 0.55], [w * 0.6, h], [-w * 0.6, h], [-w, h * 0.55]].map(([x, y]) => new THREE.Vector2(x, y))); const o = new THREE.Path(); o.absarc(0, 0, 0.086, 0, PI * 2, true); s.holes.push(o); const q = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 14 }); q.translate(0, 0, -d / 2); put(a, q, B, 0, 0, z); }
    for (const s of [-1, 1]) for (const z of [Z - 0.15, Z - 0.45]) box(a, B, 0.26, 0.035, 0.24, 0, s * (h - 0.02), z); put(a, lathe([[0.11, 0], [0.15, 0.03], [0.15, 0.16], [0.13, 0.18]], 24), B, 0, 0, Z + 0.24, -PI / 2); }
  return g;
}
// Shells for it standing on a pallet, nose up: plain high explosive, olive with a yellow line, a lifting eye where the fuze will go
export function shells(nx = 4, nz = 3) {
  const g = grp(); for (let i = 0; i < 5; i++) box(g, COL.wood, nx * 0.21 + 0.06, 0.02, 0.09, 0, 0.13, (i - 2) * (nz * 0.21) / 5); for (const x of [-1, 0, 1]) box(g, COL.woodDark, 0.08, 0.11, nz * 0.21 + 0.04, x * nx * 0.094, 0.06, 0);
  const one = lathe([[0, 0], [0.068, 0], [0.074, 0.03], [0.0775, 0.07], [0.0775, 0.34], [0.07, 0.46], [0.052, 0.58], [0.03, 0.66], [0.028, 0.68], [0, 0.68]], 14), band = lathe([[0.0785, 0.3], [0.0785, 0.32]], 14), cu = lathe([[0.0765, 0.06], [0.08, 0.065], [0.08, 0.1], [0.0765, 0.105]], 14);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = (i - (nx - 1) / 2) * 0.205, z = (j - (nz - 1) / 2) * 0.205; put(g, one, '#5a6140', x, 0.14, z); put(g, band, COL.yellow, x, 0.14, z); put(g, cu, '#8a5a36', x, 0.14, z); ring(g, COL.steel, 0.028, 0.007, x, 0.85, z, 0, 12); }
  return g;
}

// ---------------- power ----------------
// A base's power plant: a big genset on a twin-axle trailer in its silenced hood. One to a base, and the one that feeds it.
// skid: the same set bolted down in a plant room (lab.js): no wheels, on rails and rubber, in grey, its exhaust up through the ceiling
export function powerGen(skid = false) {
  const g = grp(), O = skid ? '#7c8683' : '#59613f', D = skid ? '#5f6967' : '#454b31', F = COL.greyDark, S = COL.steel, K = '#1d1e1f';
  for (const z of [-0.6, 0.6]) box(g, F, 3.5, 0.16, 0.12, 0, 0.42, z); for (const x of [-1.6, -0.6, 0.9, 1.65]) box(g, F, 0.1, 0.12, 1.3, x, 0.41, 0); box(g, F, 3.44, 0.03, 1.5, 0, 0.5, 0); // chassis
  if (skid) { for (const z of [-0.6, 0.6]) box(g, F, 3.7, 0.2, 0.16, 0, 0.24, z); for (const x of [-1.5, -0.5, 0.5, 1.5]) for (const z of [-0.6, 0.6]) { cyl(g, K, 0.09, 0.09, 0.1, x, 0.09, z, 0, 0, 0, 14); cyl(g, S, 0.13, 0.13, 0.04, x, 0.02, z, 0, 0, 0, 14); } for (const x of [-1.7, 0, 1.7]) box(g, F, 0.14, 0.16, 1.1, x, 0.24, 0); rod(g, '#4e3c32', 0.06, [-1.36, 2.88, -0.34], [-1.36, 4.2, -0.34], 14); for (const y of [3.2, 4.16]) cyl(g, S, 0.12, 0.12, 0.05, -1.36, y, -0.34, 0, 0, 0, 16); }
  else for (const s of [-1, 1]) for (const x of [0.52, -0.22]) { const w = wheel(g, 0.33, 0.2, x, 0.33, s * 0.78); w.rotation.y = PI / 2; } for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 10; i++) { const a = PI * i / 10; p.push([Math.cos(a) * 0.83, Math.sin(a) * 0.2]); } const sh = new THREE.Shape(p.map(([a, b]) => new THREE.Vector2(a, b + 0.02))); for (let i = 10; i >= 0; i--) sh.lineTo(p[i][0] * 0.97, p[i][1] * 0.9); put(g, new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: false }), D, 0.15, 0.56, s * 0.78 - 0.12); } // wheels under their mudguards
  if (!skid) { for (const s of [-1, 1]) rod(g, F, 0.045, [1.72, 0.42, s * 0.5], [2.5, 0.42, 0.05 * s], 8); soft(g, F, 0.3, 0.1, 0.12, 2.6, 0.42, 0, 0.02); cyl(g, S, 0.05, 0.05, 0.1, 2.74, 0.42, 0, 0, 0, 0, 12); rod(g, S, 0.03, [2.3, 0.75, 0.12], [2.3, 0.1, 0.12], 10); cyl(g, F, 0.09, 0.09, 0.02, 2.3, 0.08, 0.12, 0, 0, 0, 12); rod(g, S, 0.012, [2.3, 0.75, 0.12], [2.42, 0.75, 0.12]); } // the drawbar and its jack
  if (!skid) for (const x of [-1.6, 1.5]) for (const s of [-1, 1]) { rod(g, S, 0.03, [x, 0.5, s * 0.8], [x, 0.08, s * 0.8], 8); box(g, F, 0.18, 0.02, 0.18, x, 0.04, s * 0.8); box(g, F, 0.09, 0.14, 0.14, x, 0.46, s * 0.75); }
  // the hood: rolled edges, a lid with its lip, doors on both sides, louvres that are cut, not painted
  soft(g, O, 3.24, 1.42, 1.46, 0, 1.25, 0, 0.06); soft(g, D, 3.32, 0.07, 1.56, 0, 1.985, 0, 0.03); soft(g, D, 3.3, 0.1, 1.52, 0, 0.57, 0, 0.02);
  for (const s of [-1, 1]) {
    box(g, K, 0.96, 1.0, 0.012, -1.0, 1.22, s * 0.728); soft(g, D, 1.04, 0.05, 0.03, -1.0, 1.74, s * 0.737, 0.01); soft(g, D, 1.04, 0.05, 0.03, -1.0, 0.7, s * 0.737, 0.01); for (const e of [-0.51, 0.51]) soft(g, D, 0.05, 1.06, 0.03, -1.0 + e, 1.22, s * 0.737, 0.01); for (let i = 0; i < 11; i++) box(g, O, 0.96, 0.075, 0.014, -1.0, 0.77 + i * 0.09, s * 0.742, s * 0.65);
    for (const [x, w] of s > 0 ? [[-0.12, 0.6]] : [[-0.12, 0.6], [0.55, 0.6]]) { soft(g, O, w, 1.12, 0.025, x, 1.24, s * 0.735, 0.012); soft(g, D, w - 0.14, 0.42, 0.01, x, 1.5, s * 0.75, 0.008); soft(g, D, w - 0.14, 0.42, 0.01, x, 0.97, s * 0.75, 0.008); for (const y of [0.84, 1.24, 1.64]) cyl(g, S, 0.014, 0.014, 0.1, x - w / 2 - 0.004, y, s * 0.748, 0, 0, 0, 8); soft(g, K, 0.09, 0.15, 0.02, x + w / 2 - 0.09, 1.24, s * 0.752, 0.01); box(g, S, 0.03, 0.09, 0.024, x + w / 2 - 0.09, 1.24, s * 0.76); }
    box(g, COL.yellow, 0.24, 0.21, 0.004, 1.3, 1.55, s * 0.733); put(g, new THREE.CylinderGeometry(0.085, 0.085, 0.003, 3), K, 1.3, 1.545, s * 0.737, s * PI / 2); for (const x of [-1.45, 1.45]) { box(g, S, 0.12, 0.02, 0.1, x, 2.03, s * 0.55); ring(g, S, 0.045, 0.012, x, 2.075, s * 0.55, 0, 14); }
  }
  // the panel: a hooded recess with its gauges, breakers, stop button and sockets, the cables plugged in under it
  box(g, K, 0.62, 0.56, 0.02, 0.58, 1.46, 0.732); soft(g, D, 0.7, 0.03, 0.12, 0.58, 1.76, 0.78, 0.01, 0.2); box(g, '#33393c', 0.56, 0.5, 0.02, 0.58, 1.46, 0.742); for (const x of [0.4, 0.55, 0.7]) { cyl(g, S, 0.055, 0.055, 0.012, x, 1.61, 0.756, PI / 2, 0, 0, 18); cyl(g, COL.white, 0.046, 0.046, 0.004, x, 1.61, 0.764, PI / 2, 0, 0, 18); box(g, K, 0.005, 0.04, 0.003, x + 0.008, 1.618, 0.768, 0, 0, -0.7 + x); }
  box(g, '#8fb39a', 0.2, 0.08, 0.004, 0.44, 1.47, 0.754); cyl(g, COL.yellow, 0.045, 0.045, 0.01, 0.76, 1.46, 0.757, PI / 2, 0, 0, 16); cyl(g, '#a3221a', 0.032, 0.026, 0.04, 0.76, 1.46, 0.775, PI / 2, 0, 0, 16); for (let i = 0; i < 6; i++) { box(g, K, 0.034, 0.07, 0.012, 0.36 + i * 0.055, 1.35, 0.756); box(g, COL.white, 0.014, 0.024, 0.014, 0.36 + i * 0.055, 1.357, 0.762); } box(g, '#3fae4a', 0.018, 0.018, 0.006, 0.62, 1.49, 0.755); box(g, '#c0392b', 0.018, 0.018, 0.006, 0.66, 1.49, 0.755);
  for (let i = 0; i < 4; i++) { const x = 0.37 + i * 0.14; cyl(g, ['#8e2f28', '#3a4a8a', '#7a6a2a', K][i], 0.04, 0.04, 0.05, x, 1.02, 0.75, PI / 2, 0, 0, 14); pipe(g, K, 0.022, [[x, 1.02, 0.79], [x + 0.01, 0.86, 0.9], [x - 0.1, 0.4, 0.93], [x - 0.35, 0.05, 0.9], [x - 1.3 - i * 0.05, 0.03, 0.84 + i * 0.05], [x - 2.2, 0.03, 0.8 + i * 0.05]], 26, 6); }
  // on top: the silencer lying in its cradle, the stack with a flap; the filler; the radiator's grille at the front
  put(g, lathe([[0, -0.5], [0.1, -0.49], [0.13, -0.45], [0.13, 0.45], [0.1, 0.49], [0, 0.5]], 18), '#5a4438', -0.7, 2.2, -0.34, 0, 0, PI / 2); for (const x of [-1.0, -0.4]) box(g, F, 0.05, 0.1, 0.26, x, 2.06, -0.34); pipe(g, '#4e3c32', 0.06, [[-1.18, 2.2, -0.34], [-1.3, 2.21, -0.34], [-1.36, 2.3, -0.34], [-1.36, 2.9, -0.34]], 12, 12); if (!skid) put(g, new THREE.CylinderGeometry(0.075, 0.075, 0.012, 14), '#4e3c32', -1.4, 2.95, -0.34, 0, 0, 0.7);
  cyl(g, F, 0.08, 0.08, 0.05, 1.2, 2.04, 0.3, 0, 0, 0, 16); cyl(g, '#a3221a', 0.06, 0.06, 0.04, 1.2, 2.08, 0.3, 0, 0, 0, 16); box(g, K, 0.012, 0.95, 1.1, -1.618, 1.28, 0); for (let i = 0; i < 12; i++) box(g, D, 0.02, 0.018, 1.1, -1.628, 0.86 + i * 0.077, 0); for (const z of [-0.36, 0, 0.36]) box(g, D, 0.022, 0.95, 0.02, -1.63, 1.28, z);
  if (!skid) soft(g, D, 0.36, 0.5, 1.0, 1.82, 0.78, 0, 0.05); if (!skid) cyl(g, K, 0.06, 0.06, 0.05, 1.82, 1.05, 0.3, 0, 0, 0, 14); if (!skid) for (const z of [-0.3, 0.3]) box(g, F, 0.38, 0.02, 0.04, 1.82, 1.035, z); // the spare tank
  g.userData.skid = skid; g.userData.gen = true;
  return g;
}

// ---------------- barriers, bags ----------------
// A concrete road barrier: the true profile with its edges broken, pockets for the forks, a loop and pin at either end, chips.
export function barrier() {
  const g = grp(), sh = new THREE.Shape(), P = [[-0.29, 0], [-0.3, 0.02], [-0.3, 0.09], [-0.29, 0.11], [-0.155, 0.33], [-0.145, 0.36], [-0.105, 0.88], [-0.085, 0.9]]; P.forEach(([a, b], i) => (i ? sh.lineTo(a, b) : sh.moveTo(a, b))); for (const [a, b] of [...P].reverse()) sh.lineTo(-a, b);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 2.34, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.02, bevelOffset: -0.018, bevelSegments: 1 }); geo.translate(0, 0, -1.17); geo.rotateY(PI / 2); put(g, toCreasedNormals(geo, 0.5), COL.concrete);
  for (const x of [-0.62, 0.62]) for (const s of [-1, 1]) { box(g, '#3b3a37', 0.34, 0.08, 0.006, x, 0.045, s * 0.2985); } // (the pockets, dark)
  for (const s of [-1, 1]) for (const y of [0.32, 0.72]) { const k = grp(); k.position.set(s * 1.175, y, 0); g.add(k); ring(k, COL.rust, 0.05, 0.011, s * 0.02, 0, 0, PI / 2, 14); } cyl(g, COL.rust, 0.018, 0.018, 0.62, 1.225, 0.52, 0, 0, 0, 0, 8); cyl(g, COL.rust, 0.03, 0.03, 0.015, 1.225, 0.835, 0, 0, 0, 0, 8);
  for (const s of [-1, 1]) for (const x of [-0.8, 0, 0.8]) { box(g, COL.greyDark, 0.11, 0.075, 0.008, x, 0.76, s * 0.117, s * -0.077); box(g, x ? '#c08a22' : COL.white, 0.09, 0.055, 0.006, x, 0.76, s * 0.122, s * -0.077); } // reflectors
  for (const [x, y, z, r] of [[-1.13, 0.1, 0.285, 0.06], [0.3, 0.1, -0.29, 0.05]]) put(g, new THREE.DodecahedronGeometry(r, 0).scale(1.5, 0.35, 0.5), COL.concreteDark, x, y, z, 0.6, x * 3, 0.3); // where it has been knocked
  for (const x of [-0.6, 0.6]) { ring(g, COL.steel, 0.045, 0.008, x, 0.9, 0, 0, 12); }
  return g;
}
// Filled bags as they lie: flat below, slumped at the sides, the sewn mouth folded at one end. A few shapes, laid like bricks.
let bagGeos = null;
function bag(i) {
  if (!bagGeos) bagGeos = [0, 1, 2, 3].map((n) => { const G = new THREE.SphereGeometry(1, 10, 6), A = G.attributes.position, pw = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e); for (let k = 0; k < A.count; k++) { const x = A.getX(k), y = A.getY(k), z = A.getZ(k), X = pw(x, 0.62), Z = pw(z, 0.68), w = 1 + 0.05 * Math.sin(X * 4 + n * 2) + 0.04 * Math.sin(Z * 5 + n); let Y = pw(y, y < 0 ? 0.55 : 0.8); Y *= 1 - 0.12 * X * X * (n & 1 ? 1 : 0.4) + 0.06 * Math.sin(X * 5 + n * 1.7); A.setXYZ(k, X * 0.292 * (1 - 0.05 * Z * Z), Y * 0.128 * w, Z * 0.205 * w * (1 - 0.1 * X * X)); } G.computeVertexNormals(); return G; });
  return bagGeos[i & 3].clone();
}
export function sandbags(len, rows = 4) {
  const g = grp(), n = Math.max(1, Math.round(len / 0.55)), w = len / n, C = [COL.sand, '#a6946f', COL.sandDark, '#98875f'];
  box(g, COL.sandDark, Math.max(0.15, len - 0.85), rows * 0.223 - 0.16, 0.16, 0, rows * 0.1115 - 0.03, 0); // (the bags behind, where one would see between these)
  for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) {
    const q = i * 7 + r * 13, x = -len / 2 + (i + 0.5 + (r % 2) * 0.5) * w, z = ((i * 13 + r) % 3 - 1) * 0.022, t = ((q % 5) - 2) * 0.035, y = 0.12 + r * 0.223, e = q % 2 ? 1 : -1; const m = put(g, bag(q % 4), C[(q * 3 + r) % 4], x, y, z, ((q % 3) - 1) * 0.05, t, ((q % 7) - 3) * 0.012); m.scale.x = w / 0.55;
    put(g, new THREE.BoxGeometry(0.035, 0.05, 0.2), C[(q * 3 + r) % 4], x + e * w * 0.5, y + 0.01, z + 0.0, 0.2, t, e * 0.5);
  }
  return g;
}

// ---------------- desks and tables ----------------
// The field command desk: two monitors (what is on them is live, drawn by the campaign), a keyboard, a radio in its rack with the
// handset on its cord, a lamp, papers, a mug, and the cables behind.
export function console3() {
  const g = grp(), F = COL.greyDark, K = '#1d1e1f', S = COL.steel;
  soft(g, '#5a5f63', 1.8, 0.035, 0.8, 0, 0.822, 0, 0.012); box(g, F, 1.72, 0.05, 0.04, 0, 0.785, 0.34); box(g, F, 1.72, 0.05, 0.04, 0, 0.785, -0.34);
  for (const s of [-1, 1]) { for (const z of [-0.33, 0.33]) box(g, F, 0.045, 0.8, 0.045, s * 0.82, 0.4, z); for (const y of [0.05, 0.74]) box(g, F, 0.04, 0.04, 0.68, s * 0.82, y, 0); rod(g, F, 0.014, [s * 0.82, 0.08, -0.3], [s * 0.82, 0.7, 0.3], 6); for (const z of [-0.36, 0.36]) cyl(g, K, 0.03, 0.03, 0.02, s * 0.82, 0.012, z, 0, 0, 0, 10); } box(g, F, 1.64, 0.3, 0.012, 0, 0.6, -0.33); // the modesty panel
  for (const x of [-0.5, 0.15]) { soft(g, K, 0.6, 0.41, 0.03, x, 1.14, -0.186, 0.012); soft(g, '#26292b', 0.4, 0.27, 0.05, x, 1.14, -0.215, 0.02); for (let i = 0; i < 5; i++) box(g, K, 0.26, 0.006, 0.004, x, 1.2 - i * 0.02, -0.242); soft(g, F, 0.055, 0.3, 0.03, x, 0.98, -0.25, 0.01); soft(g, F, 0.26, 0.016, 0.19, x, 0.85, -0.23, 0.007); box(g, '#3fae4a', 0.008, 0.005, 0.003, x + 0.27, 0.95, -0.169); }
  soft(g, K, 0.46, 0.02, 0.16, -0.34, 0.852, 0.14, 0.006, 0.05); for (let r = 0; r < 5; r++) for (let i = 0; i < 14; i++) if (r < 4 || i < 3 || i > 9 || i === 4) box(g, '#3a3e41', r === 4 && i === 4 ? 0.17 : 0.025, 0.008, 0.024, -0.545 + i * 0.0315 + (r === 4 && i === 4 ? 0.062 : 0), 0.8675 - r * 0.0014, 0.082 + r * 0.0285); soft(g, K, 0.06, 0.03, 0.1, 0.02, 0.853, 0.15, 0.012); box(g, '#2c3033', 0.22, 0.004, 0.2, 0.03, 0.841, 0.16);
  // the rack: two sets, knobs, a dial, a grille
  soft(g, COL.olive, 0.42, 0.52, 0.4, 0.65, 1.1, -0.12, 0.015); box(g, '#2b2f26', 0.37, 0.46, 0.01, 0.65, 1.1, 0.082); for (const y of [1.21, 0.99]) { soft(g, COL.oliveDark, 0.355, 0.205, 0.02, 0.65, y, 0.09, 0.006); box(g, '#87a08a', 0.11, 0.035, 0.004, 0.6, y + 0.055, 0.102); for (const [a, r] of [[-0.13, 0.022], [-0.06, 0.016], [0.0, 0.016], [0.07, 0.028]]) { cyl(g, K, r, r, 0.024, 0.65 + a, y - 0.035, 0.112, PI / 2, 0, 0, 14); box(g, COL.white, 0.003, r * 0.8, 0.002, 0.65 + a, y - 0.035 + r * 0.5, 0.125); } for (let i = 0; i < 5; i++) box(g, K, 0.05, 0.004, 0.004, 0.775, y + 0.03 + i * 0.012, 0.101); for (const a of [-0.165, 0.165]) box(g, S, 0.012, 0.1, 0.02, 0.65 + a, y, 0.108); }
  soft(g, K, 0.05, 0.05, 0.2, 0.36, 0.866, 0.24, 0.016, 0, 0.5); for (const e of [-0.08, 0.08]) cyl(g, K, 0.032, 0.032, 0.03, 0.36 + e * 0.48, 0.857, 0.24 + e * 0.88, 0, 0, 0, 14); { const p = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * PI * 2 * 9; p.push([0.42 + t * 0.12 + Math.cos(a) * 0.012, 0.85 + Math.sin(a) * 0.012 + t * t * 0.08, 0.32 - t * 0.2]); } pipe(g, K, 0.004, p, 100, 4); }
  rod(g, K, 0.006, [0.8, 1.36, -0.25], [0.8, 2.0, -0.25], 5); cyl(g, F, 0.018, 0.018, 0.05, 0.8, 1.38, -0.25, 0, 0, 0, 8);
  box(g, '#d9d5c4', 0.21, 0.004, 0.297, -0.74, 0.842, 0.16, 0, 0.25); box(g, '#cfcab6', 0.21, 0.004, 0.297, -0.72, 0.846, 0.15, 0, -0.1); for (let i = 0; i < 7; i++) box(g, '#6a6c68', 0.14 - (i % 3) * 0.025, 0.001, 0.005, -0.73, 0.849, 0.05 + i * 0.028, 0, -0.1); rod(g, '#24406a', 0.004, [-0.62, 0.853, 0.1], [-0.66, 0.853, 0.24], 6);
  put(g, lathe([[0, 0], [0.036, 0], [0.04, 0.008], [0.04, 0.09], [0.036, 0.09], [0.034, 0.02], [0, 0.018]], 18), '#7a8a80', 0.2, 0.841, 0.28); ring(g, '#7a8a80', 0.024, 0.005, 0.248, 0.885, 0.28, 0, 12); cyl(g, '#2a1a10', 0.034, 0.034, 0.002, 0.2, 0.915, 0.28, 0, 0, 0, 16);
  pipe(g, K, 0.008, [[-0.5, 1.02, -0.25], [-0.4, 0.88, -0.37], [-0.2, 0.7, -0.4], [0.2, 0.62, -0.4], [0.6, 0.8, -0.38], [0.6, 0.9, -0.33]], 22, 5); pipe(g, K, 0.008, [[0.15, 1.02, -0.25], [0.2, 0.86, -0.38], [0.36, 0.5, -0.4], [0.5, 0.04, -0.42]], 14, 5);
  return g;
}
// A folding field table and its benches, slats on steel legs, with whatever was being done at it: a map, a radio, a lantern, a mug.
export function campTable() {
  const g = grp(), W = [COL.wood, '#7f6140', '#94734d'], F = '#4f554d', K = '#1d1e1f';
  for (let i = 0; i < 6; i++) soft(g, W[i % 3], 1.9, 0.03, 0.126, 0, 0.765, -0.335 + i * 0.134, 0.006); for (const x of [-0.78, 0, 0.78]) box(g, COL.woodDark, 0.06, 0.035, 0.76, x, 0.733, 0);
  for (const s of [-1, 1]) { for (const e of [-1, 1]) rod(g, F, 0.017, [s * 0.78, 0.72, e * 0.32], [s * 0.78, 0.02, -e * 0.34], 8); rod(g, F, 0.012, [s * 0.78, 0.2, -0.24], [s * 0.78, 0.2, 0.24], 6); rod(g, F, 0.01, [s * 0.76, 0.36, 0], [s * 0.3, 0.72, 0], 6); }
  for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) soft(g, W[(i + (s > 0)) % 3], 1.8, 0.03, 0.13, 0, 0.45, s * 0.75 + (i - 0.5) * 0.138, 0.006); for (const x of [-0.7, 0.7]) { box(g, COL.woodDark, 0.05, 0.03, 0.26, x, 0.42, s * 0.75); for (const e of [-1, 1]) rod(g, F, 0.014, [x, 0.41, s * 0.75 + e * 0.1], [x, 0.01, s * 0.75 - e * 0.13], 8); } rod(g, F, 0.01, [-0.7, 0.2, s * 0.75], [0.7, 0.2, s * 0.75], 6); }
  // the map, folded and opened out again, weighed down
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(g, (i + j) % 2 ? '#cfc9ae' : '#c5bf9f', 0.158, 0.002, 0.23, -0.58 + i * 0.156, 0.787, -0.1 + j * 0.228, 0, 0, i % 2 ? 0.035 : -0.035); for (const [a, b, c] of [['#6f8a5a', -0.5, 0.05], ['#5a7f96', -0.3, -0.1], ['#6f8a5a', -0.2, 0.1]]) box(g, a, 0.16, 0.002, 0.11, b, 0.791, c, 0, a.length + b, 0); rod(g, '#a3221a', 0.003, [-0.55, 0.794, -0.12], [-0.18, 0.794, 0.14], 4); rod(g, '#24406a', 0.004, [-0.1, 0.793, 0.16], [-0.02, 0.793, 0.28], 6);
  // a field radio: case, front panel, knobs, handset, whip
  soft(g, COL.olive, 0.36, 0.2, 0.27, 0.42, 0.885, 0.06, 0.02); box(g, '#2b2f26', 0.3, 0.14, 0.008, 0.42, 0.89, 0.197); for (const [a, r] of [[-0.1, 0.02], [-0.04, 0.014], [0.1, 0.024]]) cyl(g, K, r, r, 0.022, 0.42 + a, 0.87, 0.21, PI / 2, 0, 0, 12); box(g, '#87a08a', 0.08, 0.025, 0.004, 0.4, 0.93, 0.202); pipe(g, K, 0.008, [[0.3, 0.985, 0.06], [0.33, 1.02, 0.06], [0.51, 1.02, 0.06], [0.54, 0.985, 0.06]], 10, 6); rod(g, K, 0.004, [0.56, 0.98, -0.04], [0.56, 1.62, -0.04], 5);
  soft(g, K, 0.18, 0.035, 0.045, 0.3, 0.8, 0.29, 0.014, 0, 0.3); for (const e of [-0.07, 0.07]) cyl(g, K, 0.026, 0.026, 0.024, 0.3 + e, 0.793, 0.29 - e * 0.3, 0, 0, 0, 12);
  // a lantern, a mug, a tin of pencils, a can of ammunition
  cyl(g, '#6b2f28', 0.055, 0.065, 0.05, 0.08, 0.806, -0.22, 0, 0, 0, 16); cyl(g, '#d9dcc8', 0.042, 0.042, 0.1, 0.08, 0.88, -0.22, 0, 0, 0, 14); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.7; rod(g, '#6b2f28', 0.004, [0.08 + Math.cos(a) * 0.05, 0.83, -0.22 + Math.sin(a) * 0.05], [0.08 + Math.cos(a) * 0.05, 0.94, -0.22 + Math.sin(a) * 0.05], 4); } put(g, lathe([[0.055, 0], [0.05, 0.02], [0.02, 0.04], [0, 0.045]], 14), '#6b2f28', 0.08, 0.93, -0.22); ring(g, COL.steel, 0.05, 0.003, 0.08, 0.98, -0.22, 0, 14);
  put(g, lathe([[0, 0], [0.036, 0], [0.04, 0.008], [0.04, 0.085], [0.036, 0.085], [0.034, 0.02], [0, 0.018]], 16), '#586a72', 0.74, 0.78, 0.26); ring(g, '#586a72', 0.022, 0.005, 0.786, 0.822, 0.26, 0, 10);
  soft(g, '#4d5338', 0.28, 0.17, 0.14, 0.74, 0.865, -0.24, 0.008); soft(g, '#434930', 0.29, 0.02, 0.15, 0.74, 0.955, -0.24, 0.006); pipe(g, '#434930', 0.006, [[0.66, 0.965, -0.24], [0.68, 0.99, -0.24], [0.8, 0.99, -0.24], [0.82, 0.965, -0.24]], 8, 5); box(g, '#c8b04a', 0.12, 0.012, 0.002, 0.74, 0.89, -0.169); box(g, '#c8b04a', 0.08, 0.012, 0.002, 0.74, 0.865, -0.169);
  return g;
}

// ---------------- the supply case ----------------
// A hard-shelled case, 0.95 x 0.62 x 0.6, its front toward -z: a hollow body with what is in it bedded in foam, and the lid, hinged
// along the back (its own space: the hinge at the origin).
export function supplyCase() {
  const body = grp(), lid = grp(), C = '#50573c', D = '#3f4530', K = '#1f2120', S = COL.steel;
  const wall = (w, h, d, x, y, z) => soft(body, C, w, h, d, x, y, z, 0.012); wall(0.95, 0.03, 0.6, 0, 0.035, 0); for (const s of [-1, 1]) { wall(0.03, 0.46, 0.6, s * 0.46, 0.26, 0); wall(0.95, 0.46, 0.03, 0, 0.26, s * 0.285); }
  for (const x of [-0.36, 0.36]) box(body, K, 0.12, 0.022, 0.52, x, 0.011, 0); for (const s of [-1, 1]) for (const x of [-0.33, -0.11, 0.11, 0.33]) soft(body, D, 0.045, 0.4, 0.022, x, 0.25, s * 0.305, 0.008); for (const s of [-1, 1]) for (const z of [-0.18, 0, 0.18]) soft(body, D, 0.022, 0.4, 0.045, s * 0.48, 0.25, z, 0.008); // ribs moulded into it
  for (const a of [-1, 1]) for (const b of [-1, 1]) soft(body, K, 0.07, 0.09, 0.07, a * 0.452, 0.055, b * 0.277, 0.014); put(body, new THREE.BoxGeometry(0.97, 0.035, 0.62), D, 0, 0.4705, 0);
  // foam, and in it a rifle's magazines, a dressing, grenades' tubes, a box of rounds
  box(body, '#2a2c2b', 0.89, 0.02, 0.54, 0, 0.488, 0); for (let i = 0; i < 4; i++) soft(body, '#33383a', 0.03, 0.03, 0.17, -0.36 + i * 0.055, 0.505, -0.12, 0.006); soft(body, '#6b7050', 0.2, 0.03, 0.13, -0.27, 0.505, 0.13, 0.01); box(body, '#a3221a', 0.05, 0.003, 0.016, -0.27, 0.522, 0.13); box(body, '#a3221a', 0.016, 0.003, 0.05, -0.27, 0.522, 0.13); for (let i = 0; i < 3; i++) cyl(body, '#4d5338', 0.033, 0.033, 0.2, 0.0 + i * 0.075, 0.503, 0.12, PI / 2, 0, 0, 14); soft(body, '#7d6f51', 0.24, 0.035, 0.15, 0.27, 0.507, -0.12, 0.006); box(body, COL.white, 0.12, 0.002, 0.05, 0.27, 0.526, -0.12); soft(body, '#4a5236', 0.12, 0.03, 0.18, -0.06, 0.505, -0.12, 0.008);
  for (const s of [-1, 1]) { box(body, K, 0.02, 0.07, 0.2, s * 0.488, 0.33, 0); pipe(body, K, 0.013, [[s * 0.497, 0.35, -0.085], [s * 0.525, 0.31, -0.07], [s * 0.53, 0.295, 0], [s * 0.525, 0.31, 0.07], [s * 0.497, 0.35, 0.085]], 12, 7); } // the handles
  box(body, '#c9c9b4', 0.17, 0.09, 0.003, 0, 0.3, -0.302); for (const [w, y] of [[0.13, 0.322], [0.1, 0.302], [0.13, 0.282]]) box(body, K, w, 0.008, 0.002, 0, y, -0.3045);
  // the lid
  soft(lid, C, 0.97, 0.115, 0.62, 0, 0.068, -0.3, 0.03); for (const x of [-0.33, -0.11, 0.11, 0.33]) soft(lid, D, 0.045, 0.02, 0.54, x, 0.127, -0.3, 0.008); for (const z of [-0.12, -0.48]) soft(lid, D, 0.86, 0.016, 0.04, 0, 0.124, z, 0.006); box(lid, K, 0.95, 0.012, 0.6, 0, 0.004, -0.3); box(lid, '#2a2c2b', 0.88, 0.01, 0.53, 0, -0.002, -0.3);
  for (const x of [-0.27, 0.27]) { soft(lid, K, 0.075, 0.1, 0.022, x, 0.0, -0.617, 0.008); box(lid, S, 0.045, 0.012, 0.012, x, 0.03, -0.63); cyl(lid, S, 0.007, 0.007, 0.08, x, 0.048, -0.625, 0, 0, PI / 2, 8); cyl(body, K, 0.014, 0.014, 0.14, x, 0.5, 0.312, 0, 0, PI / 2, 10); } // latches in front, hinges behind
  soft(lid, K, 0.06, 0.07, 0.02, 0, 0.0, -0.615, 0.006); ring(lid, S, 0.016, 0.004, 0, -0.012, -0.632, 0, 10);
  box(lid, '#c8b04a', 0.26, 0.002, 0.03, 0, 0.1265, -0.34); box(lid, '#c8b04a', 0.18, 0.002, 0.03, 0, 0.1265, -0.28);
  return { body, lid };
}
