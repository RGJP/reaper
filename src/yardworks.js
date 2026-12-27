// What the camps are built of, piece by piece: the watchtower, the earth-filled wall baskets, razor wire, wooden crates, felled
// trunks and the farm's silo. Only looks: what stops a man or a round is laid out where each is put up (world.js, bases.js).
import * as THREE from 'three';
import { chamfer } from './body.js';
import { box, COL, cyl, paint } from './props.js';

const PI = Math.PI, V = (p) => new THREE.Vector3(...p), grp = () => new THREE.Group(), UP = new THREE.Vector3(0, 1, 0);
const put = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, typeof m === 'string' ? paint(m) : m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
const soft = (g, c, w, h, d, x, y, z, r = 0.02, rx = 0, ry = 0, rz = 0) => put(g, chamfer(w, h, d, Math.min(r, w * 0.4, h * 0.4, d * 0.4)), c, x, y, z, rx, ry, rz);
const plain = (g, m, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => put(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);
const rod = (g, c, r, a, b, seg = 6) => { const A = V(a), D = V(b).sub(A), m = put(g, new THREE.CylinderGeometry(r, r, D.length(), seg), c); m.position.copy(A).addScaledVector(D, 0.5); m.quaternion.setFromUnitVectors(UP, D.normalize()); return m; };
const pipe = (g, c, r, pts, n = 14, seg = 6) => put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)), n, r, seg), c);
// a steel angle from a to b: two thin legs at right angles
const angle = (g, c, w, a, b) => { const A = V(a), D = V(b).sub(A), k = grp(), L = D.length(); k.position.copy(A).addScaledVector(D, 0.5); k.quaternion.setFromUnitVectors(UP, D.normalize()); g.add(k); plain(k, c, w, L, 0.012, 0, 0, w / 2); plain(k, c, 0.012, L, w, w / 2, 0, 0); };
const nut = (g, x, y, z, rx = 0, rz = 0, r = 0.018) => cyl(g, COL.steel, r, r, r, x, y, z, rx, 0, rz, 6);
const some = (n) => { let q = n * 7919 + 17; return () => (q = (q * 16807) % 2147483647) / 2147483647; };
// tin with its waves in it, w wide (along x) by d
function tin(w, d, wave = 0.15, deep = 0.018) { const n = Math.round(w / wave) * 4, g = new THREE.PlaneGeometry(w, d, n, 1).rotateX(-PI / 2), A = g.attributes.position; for (let i = 0; i < A.count; i++) { const k = i % (n + 1); A.setY(i, Math.sin(k * PI / 2) * deep); } const b = g.clone(), I = b.index; for (let i = 0; i < I.count; i += 3) { const t = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, t); } b.translate(0, -0.003, 0); g.computeVertexNormals(); b.computeVertexNormals(); return [g, b]; }

// ---------------- the watchtower ----------------
// Four H-beams on footings, braced with angles bolted to gussets; a planked deck on joists; plated sides with canvas laced to
// them; a tin roof; a ladder on +z; a lamp on the corner; a field telephone, a water can and a box for him who stands there.
export function watchtower(H, deck) {
  const g = grp(), S = '#5a6052', D = '#474d42', F = COL.greyDark, top = H + 0.3, R = some(Math.round(H * 10));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const k = grp(); k.position.set(sx * 2, 0, sz * 2); g.add(k);
    for (const e of [-1, 1]) plain(k, S, 0.3, H + 0.9, 0.03, 0, H / 2 - 0.4, e * 0.135); plain(k, S, 0.02, H + 0.9, 0.25, 0, H / 2 - 0.4, 0); // flanges and web
    soft(k, COL.concrete, 0.78, 0.7, 0.78, 0, -0.19, 0, 0.04); plain(k, F, 0.52, 0.03, 0.52, 0, 0.175, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) { nut(k, a * 0.2, 0.205, b * 0.2, 0, 0, 0.03); cyl(k, COL.steel, 0.011, 0.011, 0.09, a * 0.2, 0.22, b * 0.2, 0, 0, 0, 6); }
    for (const e of [-1, 1]) { const t = new THREE.Shape([new THREE.Vector2(0.15, 0), new THREE.Vector2(0.25, 0), new THREE.Vector2(0.15, 0.24)]); const G = new THREE.ExtrudeGeometry(t, { depth: 0.016, bevelEnabled: false }); put(k, e > 0 ? G : G.rotateY(PI), F, 0, 0.19, e * -0.008); }
  }
  // the four faces: channels round it at two heights, crossed angles with a plate where they meet; the climbing side is left open below
  const mid = H * 0.5;
  for (let s = 0; s < 4; s++) { const k = grp(); k.rotation.y = s * PI / 2; g.add(k); // (s = 0: the +z face)
    for (const y of [mid, H - 0.12]) { plain(k, D, 3.72, 0.17, 0.02, 0, y, 2.16); for (const e of [-1, 1]) plain(k, D, 3.72, 0.02, 0.08, 0, y + e * 0.075, 2.12); }
    for (const [y0, y1] of s ? [[0.35, mid], [mid, H - 0.12]] : [[mid, H - 0.12]]) {
      angle(k, D, 0.075, [-1.88, y0 + 0.12, 2.14], [1.88, y1 - 0.14, 2.14]); angle(k, D, 0.075, [1.88, y0 + 0.12, 2.18], [-1.88, y1 - 0.14, 2.18]); plain(k, F, 0.26, 0.26, 0.016, 0, (y0 + y1) / 2, 2.172, 0, 0, PI / 4); for (const e of [-1, 1]) for (const v of [-1, 1]) nut(k, e * 0.08, (y0 + y1) / 2 + v * 0.05, 2.185, PI / 2);
      for (const e of [-1, 1]) for (const y of [y0 + 0.18, y1 - 0.2]) { plain(k, F, 0.24, 0.26, 0.014, e * 1.82, y, 2.167); for (const v of [-0.07, 0.07]) nut(k, e * 1.8, y + v, 2.178, PI / 2); }
    }
  }
  // the deck: joists, an edge channel, boards
  for (let i = -3; i <= 3; i++) plain(g, D, 0.07, 0.14, 4.66, i * 0.72, H + 0.04, 0); for (const s of [-1, 1]) { plain(g, S, 4.84, 0.24, 0.05, 0, H + 0.1, s * 2.4); plain(g, S, 0.05, 0.24, 4.84, s * 2.4, H + 0.1, 0); }
  for (let i = 0; i < 20; i++) plain(g, deck, 4.74, 0.05 + R() * 0.006, 0.232, 0, top - 0.025, -2.256 + i * 0.2375); plain(g, '#2b2c28', 4.6, 0.02, 4.6, 0, H + 0.2, 0);
  // the sides: plates on posts, their stiffeners, a rail over, a gap at the ladder; canvas laced on two of them
  const wall = (k, a, b, z, cloth) => { const w = b - a, m = (a + b) / 2; plain(k, S, w, 0.86, 0.02, m, top + 0.53, z); for (const y of [0.08, 0.96]) plain(k, D, w, 0.05, 0.07, m, top + y, z); rod(k, COL.steel, 0.022, [a, top + 1.0, z], [b, top + 1.0, z], 8); const n = Math.max(1, Math.round(w / 0.78)); for (let i = 0; i <= n; i++) { const x = a + 0.03 + (w - 0.06) * i / n; plain(k, D, 0.05, 0.92, 0.055, x, top + 0.5, z + 0.03); for (const y of [0.2, 0.55, 0.85]) nut(k, x, top + y, z + 0.06, PI / 2, 0, 0.013); }
    if (cloth) { const G = new THREE.PlaneGeometry(w - 0.1, 0.8, 24, 5), A = G.attributes.position; for (let i = 0; i < A.count; i++) A.setZ(i, 0.018 * Math.sin(A.getX(i) * 7 + A.getY(i) * 2) + 0.012 * Math.sin(A.getX(i) * 17) - (A.getY(i) < -0.39 ? 0.02 : 0)); G.computeVertexNormals(); put(k, G, '#757553', m, top + 0.55, z + 0.095); for (let x = a + 0.2; x < b - 0.1; x += 0.4) { pipe(k, '#a5946b', 0.006, [[x, top + 0.9, z + 0.1], [x + 0.02, top + 1.03, z + 0.03], [x + 0.03, top + 0.98, z - 0.03]], 5, 4); } } };
  for (let s = 0; s < 4; s++) { const k = grp(); k.rotation.y = s * PI / 2; g.add(k); if (s) wall(k, -2.38, 2.38, 2.33, s !== 2); else { wall(k, -2.38, -0.7, 2.33, false); wall(k, 0.7, 2.38, 2.33, false); } }
  // the roof: angle posts, a frame, rafters falling to the back, tin on them, its ridge cap and a gutter
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = sz > 0 ? 2.62 : 2.3; plain(g, S, 0.1, h, 0.016, sx * 2.2, top + h / 2, sz * 2.24); plain(g, S, 0.016, h, 0.1, sx * 2.24, top + h / 2, sz * 2.2); rod(g, D, 0.02, [sx * 2.2, top + h - 0.45, sz * 2.2], [sx * 1.75, top + h - 0.02, sz * 2.2]); }
  const lift = (z) => top + 2.46 + z * 0.0727; for (const x of [-2.2, -0.75, 0.75, 2.2]) { const m = plain(g, D, 0.06, 0.1, 5.3, x, lift(0), 0, -0.0726); m.name = ''; } for (const z of [-2.2, -0.75, 0.75, 2.2]) plain(g, D, 5.2, 0.05, 0.06, 0, lift(z) + 0.075, z);
  for (const q of tin(5.5, 5.5)) put(g, q, '#6f7a80', 0, lift(0) + 0.125, 0, -0.0726); for (const z of [-2.2, -0.75, 0.75, 2.2]) for (let x = -2.6; x <= 2.6; x += 0.6) nut(g, x, lift(z) + 0.148, z, 0, 0, 0.014); for (const s of [-1, 1]) plain(g, D, 0.03, 0.12, 5.5, s * 2.75, lift(0) + 0.12, 0, -0.0726);
  put(g, new THREE.CylinderGeometry(0.06, 0.06, 5.5, 10, 1, true, PI / 2, PI).rotateZ(PI / 2), F, 0, lift(-2.78) + 0.1, -2.8); pipe(g, F, 0.035, [[2.6, lift(-2.78) + 0.05, -2.8], [2.6, lift(-2.78) - 0.12, -2.76], [2.42, lift(-2.78) - 0.5, -2.46], [2.42, top - 0.2, -2.46]], 12, 8);
  // the ladder: rails on stand-offs, round rungs, the rails carried up past the deck to hold on by
  for (const sx of [-0.35, 0.35]) { plain(g, F, 0.022, top + 1.05, 0.07, sx, (top + 1.05) / 2, 2.75); for (const y of [mid, H - 0.1]) rod(g, F, 0.016, [sx, y, 2.74], [sx, y, 2.16]); pipe(g, F, 0.02, [[sx, top + 1.03, 2.75], [sx, top + 1.13, 2.7], [sx, top + 1.12, 2.55], [sx, top + 1.0, 2.36]], 8, 6); }
  for (let y = 0.38; y < top + 0.2; y += 0.4) cyl(g, COL.steel, 0.017, 0.017, 0.7, 0, y, 2.75, 0, 0, PI / 2, 8);
  // a searchlight on the corner, its cable down the leg to a box
  { const k = grp(); k.position.set(-2.33, top + 1.02, -2.33); k.rotation.y = PI * 0.25; g.add(k); cyl(k, F, 0.05, 0.07, 0.05, 0, 0.02, 0, 0, 0, 0, 12); rod(k, F, 0.02, [0, 0, 0], [0, 0.16, 0], 8); for (const s of [-1, 1]) plain(k, F, 0.014, 0.3, 0.05, s * 0.2, 0.3, 0); plain(k, F, 0.41, 0.02, 0.05, 0, 0.16, 0); put(k, new THREE.LatheGeometry([[0, -0.16], [0.09, -0.15], [0.16, -0.06], [0.185, 0.1], [0.195, 0.11], [0.195, 0.14], [0.17, 0.14]].map(([a, b]) => new THREE.Vector2(a, b)), 22), S, 0, 0.36, 0, -PI / 2 - 0.35); cyl(k, '#aeb6b8', 0.172, 0.172, 0.008, 0, 0.32, -0.12, PI / 2 - 0.35, 0, 0, 22); }
  pipe(g, COL.black, 0.014, [[-2.3, top + 1.0, -2.3], [-2.22, top + 0.4, -2.2], [-2.2, H - 0.3, -2.18], [-2.19, H * 0.5, -2.18], [-2.19, 1.6, -2.18]], 16, 5); soft(g, '#8f958f', 0.24, 0.34, 0.14, -2.0, 1.45, -2.24, 0.015);
  // what he has with him: a shelf with the telephone, a water can, an ammunition box, a mug
  { plain(g, deck, 0.34, 0.025, 0.9, -2.12, top + 0.8, 0.2); for (const z of [-0.1, 0.5]) rod(g, D, 0.01, [-2.28, top + 0.55, z], [-2.0, top + 0.79, z], 5); soft(g, COL.olive, 0.2, 0.12, 0.26, -2.13, top + 0.875, 0.05, 0.02); soft(g, COL.black, 0.05, 0.045, 0.22, -2.13, top + 0.96, 0.05, 0.015); cyl(g, COL.black, 0.02, 0.02, 0.04, -2.02, top + 0.88, 0.0, 0, 0, PI / 2, 10); cyl(g, '#7a8a80', 0.038, 0.036, 0.085, -2.08, top + 0.855, 0.46, 0, 0, 0, 14); }
  soft(g, '#4d5338', 0.17, 0.42, 0.34, -2.08, top + 0.21, -1.5, 0.03); for (const e of [-0.08, 0, 0.08]) rod(g, '#434930', 0.011, [-2.08, top + 0.45, -1.5 + e - 0.03], [-2.08, top + 0.45, -1.5 + e + 0.03], 5); soft(g, COL.oliveDark, 0.15, 0.18, 0.28, -2.1, top + 0.09, -1.1, 0.01);
  return g;
}

// ---------------- walls ----------------
// One basket of an earth-filled wall, w long, its foot at y = 0: the lining bulging between the wires, the fill heaped above it.
export function basket(w, h, thick, c, seed) {
  const g = grp(), R = some(seed), nx = 4, ny = 5, G = new THREE.BoxGeometry(w, h, thick, nx, ny, 2), A = G.attributes.position, a = R() * 6;
  for (let i = 0; i < A.count; i++) {
    const x = A.getX(i), y = A.getY(i), z = A.getZ(i), u = x / w + 0.5, v = y / h + 0.5, side = Math.abs(Math.abs(z) - thick / 2) < 1e-4;
    if (side) A.setZ(i, z + Math.sign(z) * (0.075 * Math.sin(u * PI) * (1.15 - v * 0.8) + 0.018 * Math.sin(u * 9 + v * 7 + a))); if (v > 0.99) A.setY(i, y - 0.03 - 0.05 * Math.abs(Math.sin(u * 6 + a)) * (side ? 1.3 : 0.2));
  }
  G.computeVertexNormals(); put(g, G, c, 0, h / 2, 0);
  const T = new THREE.PlaneGeometry(w * 0.98, thick * 0.94, 5, 3).rotateX(-PI / 2), B = T.attributes.position; for (let i = 0; i < B.count; i++) { const u = B.getX(i) / w * 2, v = B.getZ(i) / thick * 2; B.setY(i, (1 - u * u * 0.7) * (1 - v * v) * (0.09 + R() * 0.1) - 0.015); } T.computeVertexNormals(); put(g, T, '#6e5e45', 0, h - 0.02, 0);
  return g;
}
// and its welded mesh, both faces and the ends it is pinned at (fine: only drawn from near)
export function mesh(w, h, thick) {
  const P = [], z = thick / 2 + 0.052, out = (u) => 0.05 * Math.sin(Math.min(1, Math.max(0, u)) * PI), quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d); // (strips, facing outward: all a wire is from any distance)
  for (const s of [-1, 1]) {
    const at = (x, y, o = 0) => [s * x, y, s * (z + out(x / w + 0.5) + o)], e = 0.0055; // (turned round for the far face, so that both face out)
    for (let i = 1; i < 6; i++) { const x = -w / 2 + i * w / 6; quad(at(x - e, 0.3), at(x + e, 0.3), at(x + e, h), at(x - e, h)); }
    for (let j = 0; j < 7; j++) { const y = 0.42 + j * (h - 0.47) / 6; for (let i = 0; i < 4; i++) { const x0 = -w / 2 + i * w / 4, x1 = x0 + w / 4; quad(at(x0, y - e), at(x1, y - e), at(x1, y + e), at(x0, y + e)); } }
    for (let i = 0, n = 22; i < n; i++) { const y0 = 0.4 + i * (h - 0.42) / n, y1 = y0 + (h - 0.42) / n, a = i & 1 ? 0.022 : -0.022; quad(at(-w / 2 + a - e, y0, 0.012), at(-w / 2 + a + e, y0, 0.012), at(-w / 2 - a + e, y1, 0.012), at(-w / 2 - a - e, y1, 0.012)); } // the spiral pin it is joined by
  }
  const g = grp(), G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.computeVertexNormals(); put(g, G, '#77776e'); return g;
}
// Razor wire, len metres of it along x: a coil with its barbs, laid between arms.
export function razor(len, r = 0.24) {
  const g = grp(), n = Math.round(len / 0.26), p = []; for (let i = 0; i <= n * 7; i++) { const a = i / 7 * PI * 2; p.push(new THREE.Vector3(-len / 2 + i / (n * 7) * len, Math.sin(a) * r, Math.cos(a) * r * 0.92)); }
  put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), n * 7, 0.007, 3), COL.steel); for (const v of [-0.6, 0.6]) rod(g, COL.steel, 0.005, [-len / 2, v * r, 0], [len / 2, v * r, 0], 4);
  const B = []; for (let i = 0; i < n * 5; i++) { const a = i / 5 * PI * 2 + 0.3, x = -len / 2 + i / (n * 5) * len, y = Math.sin(a) * r, z = Math.cos(a) * r * 0.92, t = 0.011, q = [[x - 0.028, y - t, z], [x + 0.028, y + t, z], [x, y - t, z + 0.02]]; B.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[1]); } // its barbs
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); G.computeVertexNormals(); put(g, G, COL.steel);
  return g;
}

// ---------------- timber ----------------
// A packing crate, s metres each way, standing on y = 0: boards within a frame, a brace across each side, nails, a stencil.
export function crate(s, wood, pale, seed) {
  const g = grp(), R = some(seed), n = 6, b = s * 0.105, H = s / 2, w = (s - 0.03) / n, T = [wood, pale];
  for (let f = 0; f < 4; f++) { const k = grp(); k.rotation.y = f * PI / 2; k.position.y = 0; g.add(k);
    for (let i = 0; i < n; i++) plain(k, T[(R() * 1.6) | 0], w - 0.006, s - 0.02, 0.02, -s / 2 + 0.015 + w * (i + 0.5), H, H - 0.012 + R() * 0.004);
    for (const y of [b / 2 + 0.004, s - b / 2 - 0.004]) soft(k, pale, s + 0.04, b, 0.032, 0, y, H + 0.014, 0.005); for (const e of [-1, 1]) soft(k, pale, b, s - b * 2 - 0.01, 0.03, e * (H - b / 2 + 0.014), H, H + 0.013, 0.005);
    const L = Math.hypot(s - b * 2, s - b * 2) - b * 0.9; soft(k, pale, b * 0.9, L, 0.024, 0, H, H + 0.01, 0.004, 0, 0, f & 1 ? PI / 4 : -PI / 4);
    for (const e of [-1, 1]) for (const y of [b * 0.5, s - b * 0.5]) for (const v of [-0.25, 0.25]) cyl(k, COL.greyDark, 0.007, 0.007, 0.004, e * (H - b * 0.5) + v * b, y + v * b, H + 0.031, PI / 2, 0, 0, 6);
    if (f === 0 || f === 2) { box(k, COL.black, s * 0.26, s * 0.022, 0.002, s * 0.16, s * 0.24, H + 0.005); box(k, COL.black, s * 0.18, s * 0.022, 0.002, s * 0.12, s * 0.19, H + 0.005); }
  }
  for (let i = 0; i < n; i++) plain(g, T[(R() * 1.6) | 0], w - 0.006, 0.02, s - 0.01, -s / 2 + 0.015 + w * (i + 0.5), s - 0.008 + R() * 0.004, 0); for (const z of [-0.3, 0.3]) soft(g, pale, s - 0.02, 0.024, b, 0, s + 0.008, z * s, 0.004); plain(g, '#2e261d', s - 0.05, s - 0.05, s - 0.05, 0, H, 0);
  return g;
}
// A felled trunk along z: not quite round or straight, thicker at the butt, knots, and its sawn ends with the rings in them.
export function trunk(r, len, seed, bark, cut = '#b08d5f') {
  const g = grp(), R = some(seed), G = new THREE.CylinderGeometry(r * 0.92, r * 1.05, len, 14, 5, true).rotateX(PI / 2), A = G.attributes.position, a = R() * 6, f = (t, z) => 1 + 0.035 * Math.sin(t * 2 + a + z) + 0.03 * Math.sin(t * 5 + a * 2 + z * 2) + 0.018 * Math.sin(t * 9 + z * 5);
  const bend = (z) => 0.05 * r * Math.sin(z / len * PI + a); for (let i = 0; i < A.count; i++) { const x = A.getX(i), y = A.getY(i), z = A.getZ(i), k = f(Math.atan2(y, x), z); A.setXY(i, x * k + bend(z), y * k); } G.computeVertexNormals(); put(g, G, bark);
  for (const s of [-1, 1]) { const q = r * (s > 0 ? 1.05 : 0.92), D = new THREE.CircleGeometry(q, 14), B = D.attributes.position; for (let i = 1; i < B.count; i++) { const k = f(Math.atan2(B.getY(i), B.getX(i) * s), s * len / 2) * 0.998; B.setXY(i, B.getX(i) * k + bend(s * len / 2) * s, B.getY(i) * k); } put(g, D, cut, 0, 0, s * len / 2, 0, s > 0 ? 0 : PI); for (const e of [0.3, 0.52, 0.74, 0.9]) put(g, new THREE.RingGeometry(q * e - 0.004, q * e + 0.004, 16), '#8a6a42', 0, 0, s * (len / 2 + 0.002), 0, s > 0 ? 0 : PI); for (let i = 0; i < 2; i++) plain(g, '#6d5232', q * 0.7, 0.006, 0.002, 0, 0, s * (len / 2 + 0.002), 0, 0, a + i * 1.3).geometry.translate(q * 0.35, 0, 0); }
  for (let i = 0; i < len / 1.4; i++) { const t = R() * PI * 2, z = (R() - 0.5) * len * 0.86, d = r * f(t, z); const m = put(g, new THREE.CylinderGeometry(r * 0.1, r * 0.16, r * 0.3, 7), bark, Math.cos(t) * d, Math.sin(t) * d, z); m.quaternion.setFromUnitVectors(UP, new THREE.Vector3(Math.cos(t), Math.sin(t), 0.4).normalize()); const e = put(g, new THREE.CircleGeometry(r * 0.09, 7), cut); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(t), Math.sin(t), 0.4).normalize()); e.position.copy(m.position).add(new THREE.Vector3(Math.cos(t), Math.sin(t), 0.4).normalize().multiplyScalar(r * 0.152)); }
  return g;
}
// The stakes and wedges that hold a pile of them, w wide, h high, on y = 0
export function stakes(w, h, len, c) { const g = grp(); for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) { cyl(g, c, 0.05, 0.06, h + 0.5, s * (w / 2 + 0.06), h / 2 - 0.1, z * len, 0, 0, s * -0.06, 8); } return g; }

// ---------------- the silo ----------------
// Curved sheets bolted in rings, stiffeners up the outside, a ribbed cone with its cap, a ladder in hoops, the door and the auger.
export function silo(R, H, tinMat, roof) {
  const g = grp(), S = COL.steel, F = COL.greyDark, L = (p, n = 40) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), n);
  put(g, L([[R + 0.3, -1], [R + 0.3, 0.12], [R + 0.25, 0.16], [R - 0.1, 0.16]]), COL.concrete); const p = []; const n = Math.round(H / 0.2); for (let i = 0; i <= n * 2; i++) p.push([R - 0.01 + (i & 1 ? 0.022 : 0), 0.1 + (H - 0.1) * i / (n * 2)]); put(g, L(p, 44), tinMat); // the waves run round it
  for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; plain(g, S, 0.07, H - 0.2, 0.035, Math.sin(a) * (R + 0.025), H / 2 + 0.1, Math.cos(a) * (R + 0.025), 0, a); } for (let y = 1.25; y < H - 0.4; y += 1.25) { put(g, L([[R + 0.012, -0.03], [R + 0.018, -0.03], [R + 0.018, 0.03], [R + 0.012, 0.03]], 44), S, 0, y, 0); for (let i = 0; i < 44; i++) { const a = (i + 0.5) / 44 * PI * 2; nut(g, Math.sin(a) * (R + 0.02), y, Math.cos(a) * (R + 0.02), PI / 2, 0, 0.014); } }
  put(g, L([[R + 0.16, H - 0.06], [R + 0.17, H - 0.02], [0.42, H + 1.5], [0.42, H + 1.66], [0, H + 1.66]], 44), roof); for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; const k = grp(); k.rotation.y = a; g.add(k); rod(k, S, 0.022, [0, H + 0.01, R + 0.15], [0, H + 1.52, 0.42], 5); } put(g, L([[0.5, H + 1.66], [0.52, H + 1.72], [0.2, H + 1.94], [0, H + 1.96]], 24), S); cyl(g, F, 0.4, 0.4, 0.1, 0, H + 1.62, 0, 0, 0, 0, 20);
  { const k = grp(); k.rotation.y = 0.5; g.add(k); for (const s of [-1, 1]) { plain(k, S, 0.045, H + 0.3, 0.014, s * 0.22, H / 2 + 0.5, R + 0.2); } for (let y = 0.7; y < H + 0.6; y += 0.3) rod(k, S, 0.012, [-0.22, y, R + 0.2], [0.22, y, R + 0.2], 5); for (let y = 2.4; y < H + 0.6; y += 0.75) { const q = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; q.push([-Math.cos(a) * 0.34, y, R + 0.2 + Math.sin(a) * 0.6]); } pipe(k, S, 0.012, q, 12, 5); } for (const a of [0.6, 1.57, 2.54]) rod(k, S, 0.01, [-Math.cos(a) * 0.34, 2.4, R + 0.2 + Math.sin(a) * 0.6], [-Math.cos(a) * 0.34, H + 0.5, R + 0.2 + Math.sin(a) * 0.6], 5); for (let y = 1; y < H; y += 2) for (const s of [-1, 1]) rod(k, S, 0.012, [s * 0.22, y, R], [s * 0.22, y, R + 0.2], 5); }
  { const k = grp(); k.rotation.y = -0.7; g.add(k); plain(k, S, 1.0, 1.5, 0.1, 0, 1.05, R + 0.02); soft(k, '#8c989c', 0.84, 1.34, 0.05, 0, 1.05, R + 0.08, 0.01); for (const y of [0.6, 1.5]) { rod(k, F, 0.02, [-0.4, y, R + 0.13], [0.4, y, R + 0.13], 7); } for (const y of [0.6, 1.5]) cyl(k, F, 0.025, 0.025, 0.12, -0.45, y, R + 0.1, 0, 0, 0, 8); plain(k, COL.yellow, 0.24, 0.24, 0.006, 0, 1.06, R + 0.11, 0, 0, PI / 4); }
  { const k = grp(); k.rotation.y = 2.3; g.add(k); rod(k, '#8c989c', 0.12, [0, 0.45, R - 0.2], [0, 1.6, R + 1.7], 14); cyl(k, F, 0.17, 0.17, 0.3, 0, 1.66, R + 1.8, PI / 2 - 0.55, 0, 0, 16); soft(k, '#8e2f28', 0.26, 0.26, 0.42, 0, 1.92, R + 1.62, 0.03, 0.55); rod(k, F, 0.03, [0, 1.4, R + 1.4], [-0.45, 0, R + 1.5]); rod(k, F, 0.03, [0, 1.4, R + 1.4], [0.45, 0, R + 1.5]); }
  return g;
}
