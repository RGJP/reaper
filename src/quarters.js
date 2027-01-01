// Where the crew of the Ironwake rigs live, and the helideck over it (oilrig.js, platform Charlie). The ground floor is a house to walk into; the two
// floors over it are steel modules lifted aboard, with a walkway along the north side. Steel stairs go up the west end, a landing at every floor, to the
// roof, and one more flight from the roof to the deck. The deck is eight-sided, of plates on joists on three trusses that stand on the roof and reach out
// over its edges, with a safety net round it. In the rig's own metres, y = 0 the main deck.
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import * as R from './rigparts.js';
import { C } from './rigparts.js';
import { E, soft, strip } from './rigmodels.js';

const N = Math.PI, grp = () => new THREE.Group();
// the walls of the upper floors; the floors' levels; the middle of the deck, its height, how far its corners and its sides are from the middle
const X0 = 32.15, X1 = 49.85, Z0 = 42.05, Z1 = 52.75, LOW = 3.95, MID = 7.2, TOP = 10.5;
export const HELI = { x: 43.5, z: 47.6, y: 14, r: 9.6 };
export const UP = 44.3; // where along the south side the long ladder from the sea comes up (oilrig.js)
const { x: HX, z: HZ, y: HY, r: HR } = HELI, S = HR * Math.cos(N / 8), T = HR * Math.sin(N / 8);

// ---------------- letters painted on the deck ----------------
const ABC = {
  I: [[0.5, 0, 0.5, 1]], R: [[0, 0, 0, 1], [0, 1, 0.8, 1], [0.95, 0.9, 0.95, 0.6], [0.8, 0.5, 0, 0.5], [0.45, 0.5, 1, 0]], O: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0, 1, 0], [0, 1, 1, 1]], N: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 1, 1, 0]],
  W: [[0, 1, 0.22, 0], [0.22, 0, 0.5, 0.7], [0.5, 0.7, 0.78, 0], [0.78, 0, 1, 1]], A: [[0, 0, 0.5, 1], [0.5, 1, 1, 0], [0.2, 0.33, 0.8, 0.33]], K: [[0, 0, 0, 1], [0, 0.4, 1, 1], [0.3, 0.55, 1, 0]], E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5], [0, 0, 1, 0]],
  0: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0, 1, 0], [0, 1, 1, 1]], C: [[0, 0, 0, 1], [0, 0, 1, 0], [0, 1, 1, 1]], D: [[0, 0, 0, 1], [0, 1, 0.7, 1], [0, 0, 0.7, 0], [0.7, 1, 1, 0.75], [1, 0.75, 1, 0.25], [1, 0.25, 0.7, 0]], 1: [[0.5, 0, 0.5, 1]], 4: [[0.75, 0, 0.75, 1], [0.75, 1, 0, 0.35], [0, 0.35, 1, 0.35]], T: [[0.5, 0, 0.5, 1], [0, 1, 1, 1]], ' ': [],
};
// text lying flat at (x, z), h high, t thick, read by someone who looks along `a` (0: north)
function painted(g, c, text, x, z, h, t, a, y = 0.008) {
  const w = h * 0.62, step = w + h * 0.3, x0 = -(text.length * step - h * 0.3) / 2, co = Math.cos(a), si = Math.sin(a), to = (u, v) => [x + u * co + v * si, z + u * si - v * co];
  [...text].forEach((q, i) => { for (const [a0, b0, a1, b1] of ABC[q]) { const p = to(x0 + i * step + a0 * w, (b0 - 0.5) * h), r = to(x0 + i * step + a1 * w, (b1 - 0.5) * h); P.box(g, c, Math.hypot(r[0] - p[0], r[1] - p[1]) + t, 0.012, t, (p[0] + r[0]) / 2, y, (p[1] + r[1]) / 2, 0, -Math.atan2(r[1] - p[1], r[0] - p[0])); } });
}

// ---------------- the helideck ----------------
const reach = (x) => S - Math.max(0, Math.abs(x) - T); // how far the deck goes along z at x from its middle
const corner = (i, r = HR) => [Math.cos((i + 0.5) * N / 4) * r, Math.sin((i + 0.5) * N / 4) * r];
export function helideck() { // (its surface at y = 0, its middle at the middle)
  const g = grp(), G = C.girder;
  // planks side by side, each its own shade of green, in lengths
  const n = 12, w = S * 2 / n; for (let i = 0; i < n; i++) {
    const a = -S + i * w + 0.006, b = a + w - 0.012, xs = [a, ...[-T, T].filter((q) => q > a && q < b), b], cuts = [-S, ...(i % 2 ? [-3.1, 2.9] : [-5.2, -0.4, 4.6]), S];
    for (let k = 0; k + 1 < cuts.length; k++) { const lo = cuts[k] + 0.006, hi = cuts[k + 1] - 0.006, s = new THREE.Shape(), pts = [...xs.map((x) => [x, Math.min(hi, reach(x))]), ...[...xs].reverse().map((x) => [x, Math.max(lo, -reach(x))])]; if (pts.every(([, z]) => z <= lo + 0.01) || pts.some(([, z], q) => q < xs.length && z < lo)) { if (Math.min(hi, reach((a + b) / 2)) <= lo) continue; }
      pts.forEach(([x, z], q) => (q ? s.lineTo(x, z) : s.moveTo(x, z))); s.closePath(); K.add(g, new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).rotateX(N / 2), C.green[(i * 5 + k * 2) % 3], 0, 0, 0); }
  }
  { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const [x, z] = corner(i, HR - 0.02); i ? s.lineTo(x, z) : s.moveTo(x, z); } s.closePath(); K.add(g, new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }).rotateX(N / 2), C.under, 0, -0.07, 0); } // (what shows between them, and from below)
  // the markings
  const flat = (geo, c, y) => K.add(g, geo.rotateX(-N / 2), c, 0, y, 0); flat(new THREE.RingGeometry(3.9, 4.7, 56), C.walk, 0.008);
  for (const e of [-1, 1]) P.box(g, C.white, 0.62, 0.012, 4, e * 1.19, 0.009, 0); P.box(g, C.white, 1.76, 0.012, 0.62, 0, 0.009, 0);
  painted(g, C.white, 'IRONWAKE C', 0, 6.35, 1.05, 0.17, 0); painted(g, C.white, 'D 10', 5.55, -5.0, 0.72, 0.13, N / 4); painted(g, C.white, '4T', -6.25, 4.7, 0.8, 0.14, -N * 0.75);
  for (let i = 0; i < 8; i++) { const A = corner(i, HR - 0.4), B = corner(i + 1, HR - 0.4); P.box(g, C.white, Math.hypot(B[0] - A[0], B[1] - A[1]) + 0.1, 0.012, 0.28, (A[0] + B[0]) / 2, 0.006, (A[1] + B[1]) / 2, 0, -Math.atan2(B[1] - A[1], B[0] - A[0])); }
  for (const r of [2.9, 6.9]) for (let i = 0; i < (r < 4 ? 4 : 8); i++) { const a = (i + 0.5) * N * 2 / (r < 4 ? 4 : 8), x = Math.cos(a) * r, z = Math.sin(a) * r; P.cyl(g, C.dark, 0.11, 0.11, 0.008, x, 0.01, z, 0, 0, 0, 14); P.box(g, C.zinc, 0.17, 0.016, 0.03, x, 0.01, z, 0, a); } // the eyes to lash a machine down to
  // edge beam, gutter, lights, and the net on its arms: not along the west, where the stairs come up
  for (let i = 0; i < 8; i++) {
    const A = corner(i), B = corner(i + 1), l = Math.hypot(B[0] - A[0], B[1] - A[1]), mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, ry = -Math.atan2(B[1] - A[1], B[0] - A[0]), out = Math.hypot(mx, mz), nx = mx / out, nz = mz / out;
    P.box(g, G, l + 0.06, 0.42, 0.07, mx, -0.24, mz, 0, ry); P.box(g, G, l, 0.05, 0.2, mx - nx * 0.08, -0.43, mz - nz * 0.08, 0, ry); P.box(g, C.walk, l + 0.05, 0.05, 0.1, mx, 0.02, mz, 0, ry);
    for (const t of [0.17, 0.5, 0.83]) { const x = A[0] + (B[0] - A[0]) * t - nx * 0.16, z = A[1] + (B[1] - A[1]) * t - nz * 0.16; P.cyl(g, C.steel, 0.085, 0.1, 0.05, x, 0.03, z, 0, 0, 0, 12); P.cyl(g, '#3f8f58', 0.055, 0.065, 0.06, x, 0.085, z, 0, 0, 0, 12); }
    if (i === 3) continue;
    const O = corner(i, HR + 1.6), Q = corner(i + 1, HR + 1.6), at = (t, k) => { const a = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], b = [O[0] + (Q[0] - O[0]) * t, O[1] + (Q[1] - O[1]) * t]; return [a[0] + (b[0] - a[0]) * k, -0.24 + 0.2 * k * k, a[1] + (b[1] - a[1]) * k]; };
    const way = i === 1 ? [UP - HX - 0.72, UP - HX + 0.72].map((x) => (A[0] - x) / (A[0] - B[0])).sort((a, b) => a - b) : null; // (open where the long ladder comes up)
    const arms = [0, 0.2, 0.4, 0.6, 0.8, ...(i === 4 || i === 2 ? [1] : [])].filter((t) => !way || t < way[0] - 0.05 || t > way[1] + 0.05); if (way) arms.push(...way); for (const t of arms) { const p = at(t, 0), q = at(t, 1); R.rod(g, C.zinc, 0.035, [p[0], -0.27, p[2]], [q[0], q[1] - 0.02, q[2]], 6); R.rod(g, C.zinc, 0.022, [p[0], -0.42, p[2]], [(p[0] + q[0]) / 2, -0.16, (p[2] + q[2]) / 2], 5); }
    const m = Math.round((l + 0.6) / 0.24); for (let k = 1; k < m; k++) { const t = k / m; if (way && t > way[0] && t < way[1]) continue; R.rod(g, '#7d8076', 0.008, at(t, 0), at(t, 0.55), 3); R.rod(g, '#7d8076', 0.008, at(t, 0.55), at(t, 1), 3); }
    for (const [a, b] of way ? [[0, way[0]], [way[1], 1]] : [[0, 1]]) { R.rod(g, C.zinc, 0.03, at(a, 1), at(b, 1), 6); R.rod(g, C.zinc, 0.02, at(a, 0.02), at(b, 0.02), 5); for (let k = 1; k < 7; k++) R.rod(g, '#7d8076', 0.008, at(a, k / 7), at(b, k / 7), 3); }
  }
  // joists across, on the three trusses
  for (let z = -7.8; z < 7.9; z += 1.3) R.beam(g, G, 'x', reach(z) * 2 - 0.12, 0, -0.27, z, 0.14, 0.3);
  for (const x of [-5.7, 0, 5.7]) {
    const e = x ? 6.4 : 8.3, top = -0.55, low = -1.45, nodes = (x ? [-6.4, -4.4, -2.2, 0, 2.2, 4.4, 6.4] : [-8.3, -6.4, -4.4, -2.2, 0, 2.2, 4.4, 6.4, 8.3]);
    R.beam(g, G, 'z', e * 2 + 0.3, x, top + 0.05, 0, 0.2, 0.2); R.rod(g, G, 0.09, [x, low, -6.4], [x, low, 6.4], 10, false);
    for (let i = 0; i + 1 < nodes.length; i++) { const a = nodes[i], b = nodes[i + 1], over = Math.abs(a) > 7 || Math.abs(b) > 7; if (over) { R.rod(g, G, 0.065, [x, top, Math.sign(a + b) * 8.3], [x, low, Math.sign(a + b) * 6.4], 8); continue; } const m = (a + b) / 2; R.rod(g, G, 0.055, [x, low, a], [x, top, m], 8); R.rod(g, G, 0.055, [x, top, m], [x, low, b], 8); }
    for (const z of nodes) if (Math.abs(z) < 7) { R.rod(g, G, 0.045, [x, low, z], [x, top, z], 7); P.box(g, G, 0.03, 0.3, 0.36, x, low + 0.04, z); }
  }
  for (const z of [-4.4, 4.4]) { R.rod(g, G, 0.06, [-5.7, -1.45, z], [0, -0.6, z], 8); R.rod(g, G, 0.06, [0, -0.6, z], [5.7, -1.45, z], 8); R.rod(g, G, 0.07, [-5.7, -1.45, z], [5.7, -1.45, z], 8); }
  return g;
}

// ---------------- the walls ----------------
function rounded(w, h, r) { const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; }
// a window in its bolted frame, facing +z from z = 0
function port(lit) {
  const g = grp(), f = rounded(1.14, 0.94, 0.2); f.holes.push(rounded(0.92, 0.72, 0.13)); const q = new THREE.ExtrudeGeometry(f, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 4 }); K.add(g, q, E.frame, 0, 0, 0.005);
  K.add(g, new THREE.ShapeGeometry(rounded(0.96, 0.76, 0.14), 4), lit ? '#d9c48a' : K.S.glass, 0, 0, 0.022); if (lit) { for (let i = 0; i < 5; i++) P.box(g, '#b8a878', 0.9, 0.018, 0.006, 0, 0.3 - i * 0.055, 0.028); } else P.box(g, '#39474c', 0.9, 0.2 + 0.0, 0.006, 0, 0.25, 0.026);
  P.box(g, E.wall, 1.26, 0.03, 0.15, 0, 0.55, 0.07, 0.18); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * N / 4; P.cyl(g, C.steel, 0.016, 0.016, 0.012, Math.sign(Math.cos(a)) * (Math.abs(Math.cos(a)) > 0.7 ? 0.515 : 0.28), Math.sign(Math.sin(a)) * (Math.abs(Math.sin(a)) > 0.7 ? 0.415 : 0.22), 0.07, N / 2, 0, 0, 6); } return g;
}
// an air handler: seams, a louvred side, a door with its handles, feet
function handler(w, h, d) {
  const g = grp(); for (const s of [-1, 1]) P.box(g, C.steel, w, 0.12, 0.1, 0, 0.06, s * (d / 2 - 0.1)); P.box(g, E.duct, w, h - 0.12, d, 0, h / 2 + 0.06, 0); P.box(g, E.davit2, w + 0.06, 0.05, d + 0.06, 0, h + 0.02, 0); for (const x of [-w / 2, -w / 6, w / 6, w / 2]) for (const s of [-1, 1]) P.box(g, E.davit2, 0.05, h - 0.14, 0.02, x * 0.985, h / 2 + 0.06, s * (d / 2 + 0.005));
  for (const s of [-1, 1]) { P.box(g, E.wire, w / 3 - 0.14, h - 0.5, 0.012, -w / 3, h / 2 + 0.08, s * (d / 2 + 0.004)); for (let i = 0; i < Math.round((h - 0.5) / 0.09); i++) P.box(g, E.davit2, w / 3 - 0.12, 0.012, 0.075, -w / 3, 0.36 + i * 0.09, s * (d / 2 + 0.025), s * 0.6); for (const y of [0.45, h - 0.25]) P.box(g, C.dark, 0.12, 0.03, 0.03, w / 3 + 0.12, y, s * (d / 2 + 0.02)); P.box(g, E.cabinet, 0.16, 0.12, 0.008, 0, h * 0.7, s * (d / 2 + 0.005)); }
  return g;
}
function duct(g, c, a, b, w, h) { // square trunking, flanged at every length; level, along x or z, or upright
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], k = d.findIndex((v) => Math.abs(v) > 0.01), l = Math.abs(d[k]), m = [0, 1, 2].map((i) => (a[i] + b[i]) / 2), size = (e, t) => (k === 0 ? [t, h + e, w + e] : k === 1 ? [w + e, t, h + e] : [w + e, h + e, t]); P.box(g, c, ...size(0, l), ...m);
  const n = Math.max(1, Math.round(l / 1.25)); for (let i = 0; i <= n; i++) { const p = [...m]; p[k] = Math.min(a[k], b[k]) + l * i / n; P.box(g, E.davit2, ...size(0.07, 0.035), ...p); }
}

// ---------------- the whole of it ----------------
// t: what oilrig.js builds with (its walls to run into, its rails, lights, signs)
export function buildQuarters(t) {
  const { W, X, Z, y0, put, hard, solid, pole, railed, plate, bulbs, reds, house, pale } = t, ph = W.physics, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  house(41, 47.4, 2, 17, 10, { use: 'barracks', H: 3.3, door: 2.2, parapet: false, ...pale }); hard(X0, X1, LOW, TOP, Z0, Z1);

  // the two floors over it: pressed panels between the posts of the modules, a belt at every floor
  { const g = grp(), w = X1 - X0, d = Z1 - Z0; P.box(g, E.wall, w, TOP - LOW, d, cx, (TOP + LOW) / 2, cz);
    for (const [y, h, o, c] of [[LOW + 0.1, 0.26, 0.1, E.trim], [LOW + 0.26, 0.05, 0.16, E.wall2], [MID, 0.2, 0.08, E.trim], [MID + 0.13, 0.05, 0.13, E.wall2], [TOP - 0.1, 0.22, 0.12, E.trim], [TOP + 0.03, 0.06, 0.18, E.wall2]]) P.box(g, c, w + o, h, d + o, cx, y, cz);
    const xs = Array.from({ length: 6 }, (_, i) => cx - 6.8 + i * 2.72), rows = [5.62, 8.92];
    const near = (v, list, m) => list.some((q) => Math.abs(q - v) < m);
    for (const [y, h] of [[(LOW + 0.29 + MID - 0.1) / 2, MID - LOW - 0.41], [(MID + 0.16 + TOP - 0.21) / 2, TOP - MID - 0.39]]) {
      for (let x = X0 + 0.34; x < X1 - 0.2; x += 0.34) if (!near(x, xs, 0.66)) for (const s of [-1, 1]) P.cyl(g, E.wall, 0.045, 0.045, h, x, y, cz + s * (d / 2 - 0.018), 0, 0, 0, 6); // the pressings
      for (let z = Z0 + 0.34; z < Z1 - 0.2; z += 0.34) { if (!near(z, [44.4, 47.4, 50.4], 0.66)) P.cyl(g, E.wall, 0.045, 0.045, h, X1 - 0.018, y, z, 0, 0, 0, 6); if (!near(z, [46.1, y < MID ? 49.35 : 42.85], 0.72)) P.cyl(g, E.wall, 0.045, 0.045, h, X0 + 0.018, y, z, 0, 0, 0, 6); }
      for (const a of [X0, X1]) for (const b of [Z0, Z1]) P.box(g, E.wall2, 0.24, h, 0.24, a + Math.sign(cx - a) * 0.08, y, b + Math.sign(cz - b) * 0.08);
      for (const s of [-1, 1]) P.box(g, E.wall2, 0.16, h, 0.1, cx, y, cz + s * d / 2); // (where one module meets the next)
    }
    put(g, 0, 0);
    rows.forEach((y, r) => { xs.forEach((x, i) => { for (const s of [-1, 1]) { const q = (i * 3 + r * 2 + (s > 0 ? 1 : 0)) % 5; put(port(q === 0), x, cz + s * d / 2, s > 0 ? 0 : N, y); } }); for (const z of [44.4, 47.4, 50.4]) put(port((z * 10 | 0) % 4 === r), X1, z, N / 2, y); put(port(r === 0), X0, 46.1, -N / 2, y); });
    // doors: one at each landing, one onto the walkway
    for (const [x, y, z, yaw] of [[X0 - 0.02, LOW, 49.35, -N / 2], [X0 - 0.02, MID, 42.85, -N / 2], [cx, MID, Z0 - 0.02, N]]) put(K.steelDoor(), x, z, yaw, y + 0.01);
  }

  // down the walls: rainwater, cables in their tray, trunking up to the roof, lamps
  { const g = grp(); for (const x of [33.0, 48.9]) { R.pipe(g, E.wall2, 0.06, [[x, TOP - 0.3, Z0 - 0.13], [x, 0.25, Z0 - 0.13], [x, 0.12, Z0 - 0.4]], 8, false); for (const y of [1.6, 5.2, 8.4, 9.9]) P.box(g, C.steel, 0.19, 0.05, 0.16, x, y, Z0 - 0.07); }
    for (const s of [-0.13, 0.13]) P.box(g, C.zinc, 0.02, TOP - 0.3, 0.07, 42.36 + s, TOP / 2, Z1 + 0.12); for (let y = 0.5; y < TOP - 0.3; y += 0.5) P.box(g, C.zinc, 0.26, 0.03, 0.02, 42.36, y, Z1 + 0.11); for (let i = 0; i < 5; i++) P.box(g, ['#1f2122', '#2f4a3a', '#1f2122', '#5a3a24', '#1f2122'][i], 0.03, TOP - 0.3, 0.03, 42.28 + i * 0.04, TOP / 2, Z1 + 0.14);
    duct(g, E.duct, [X1 + 0.3, LOW + 0.6, 45.9], [X1 + 0.3, TOP + 0.75, 45.9], 0.42, 0.5); duct(g, E.duct, [X1 + 0.3, TOP + 0.55, 45.9], [47.9, TOP + 0.55, 45.9], 0.5, 0.4); for (const y of [5.0, 7.5, 9.8]) P.box(g, C.steel, 0.5, 0.05, 0.62, X1 + 0.3, y, 45.9); P.box(g, E.wire, 0.02, 0.36, 0.36, X1 + 0.52, LOW + 0.9, 45.9); for (let i = 0; i < 5; i++) P.box(g, E.davit2, 0.05, 0.012, 0.4, X1 + 0.53, LOW + 0.76 + i * 0.075, 45.9, 0, 0, -0.5);
    strip(g, 36.9, 3.72, Z0 - 0.35); strip(g, 45.1, 3.72, Z0 - 0.35); for (const x of [36.9, 45.1]) P.box(g, C.steel, 0.06, 0.05, 0.4, x, 3.75, Z0 - 0.18); for (const x of [36.9, 45.1]) { P.box(g, C.steel, 0.06, 0.05, 0.3, x, 9.72, Z0 - 0.14); strip(g, x, 9.7, Z0 - 0.3); bulbs.push([x, 9.5, Z0 - 0.35]); } put(g, 0, 0); hard(X1, X1 + 0.55, LOW + 0.6, TOP, 45.6, 46.2); }

  // the way up. Landings and walkways are plates in a frame of channel
  const G = C.girder, floor = (g, x0, x1, z0, z1, y, name) => { P.box(g, C.grey[1], x1 - x0, 0.05, z1 - z0, (x0 + x1) / 2, y - 0.025, (z0 + z1) / 2); for (const z of [z0, z1]) P.box(g, G, x1 - x0, 0.2, 0.07, (x0 + x1) / 2, y - 0.14, z + Math.sign((z0 + z1) / 2 - z) * 0.035); for (const x of [x0, x1]) P.box(g, G, 0.07, 0.2, z1 - z0, x + Math.sign((x0 + x1) / 2 - x) * 0.035, y - 0.14, (z0 + z1) / 2); for (let k = 1; k < Math.round((x1 - x0) / 0.35); k++) P.box(g, C.dark, 0.012, 0.006, z1 - z0 - 0.16, x0 + k * (x1 - x0) / Math.round((x1 - x0) / 0.35), y + 0.002, (z0 + z1) / 2); for (let x = x0 + 1.5; x < x1 - 0.5; x += 1.5) P.box(g, G, 0.06, 0.14, z1 - z0 - 0.1, x, y - 0.12, (z0 + z1) / 2); hard(x0, x1, y - 0.2, y, z0, z1); };
  const climb = (x, z0, run, y, rise, w, n, way) => { // its foot at z0, going up towards -z (way 0) or +z (way 1)
    const s = way ? 1 : -1; put(R.stairs(rise, run, w, n), x, z0, way ? N : 0, y);
    for (let i = 0; i < n; i++) { const a = z0 + s * run * i / n, b = z0 + s * run * (i + 1) / n; hard(x - w / 2, x + w / 2, y + Math.max(-0.05, rise * (i + 1) / n - 0.35), y + rise * (i + 1) / n, Math.min(a, b), Math.max(a, b), 'metal', { tread: true }); }
    ph.flight(X + x - w / 2, X + x + w / 2, Z + z0, run, y0 + y, rise, n, way); for (const e of [-1, 1]) for (let i = 0; i < 6; i++) solid(x + e * (w / 2 + 0.02), z0 + s * run * (i + 0.5) / 6, 0.06, 1.0, run / 6, y + rise * (i + 0.5) / 6 + 0.1).banister = true;
  };
  const IN = 31.4, OUT = 30.2, LANE = 1.06, WEST = 29.6;
  climb(OUT, 43.4, 5.4, 0, LOW, LANE, 20, 1); climb(IN, 48.8, 5.4, LOW, MID - LOW, LANE, 16, 0); climb(OUT, 43.4, 5.4, MID, TOP - MID, LANE, 16, 1);
  { const g = grp(), r = grp(); floor(g, WEST, X0, 48.56, 50.1, LOW); floor(g, WEST, X0, 40.85, 43.64, MID); floor(g, WEST, X0, 48.56, 50.1, TOP); floor(g, X0, 49.5, 40.85, Z0, MID);
    railed(r, 'x', 50.05, WEST, X0 - 0.1, [], LOW); railed(r, 'z', WEST + 0.05, 48.56, 50.1, [], LOW); railed(r, 'x', 50.05, WEST, X0, [], TOP); railed(r, 'z', WEST + 0.05, 48.56, 50.1, [], TOP); railed(r, 'x', 48.6, 30.82, X0, [], TOP);
    railed(r, 'z', WEST + 0.05, 40.9, 43.5, [], MID); railed(r, 'x', 40.9, WEST, 49.5, [], MID); railed(r, 'z', 49.45, 40.9, Z0, [], MID);
    // the tower that carries them: four posts, tied to the wall, crossed bracing on the outside
    for (const z of [41.0, 43.5, 48.7, 50.0]) { const h = z < 44 ? MID : TOP; P.box(g, G, 0.16, h - 0.2, 0.16, WEST + 0.02, (h - 0.2) / 2, z); P.box(g, G, 0.36, 0.04, 0.36, WEST + 0.02, 0.02, z); pole(WEST + 0.02, z, 0.1, 0, h - 0.2); } for (const z of [43.5]) { P.box(g, G, 0.16, TOP - MID, 0.16, WEST - 0.02, (TOP + MID) / 2, z); }
    for (const [a, b] of [[0.25, LOW - 0.25], [LOW + 0.1, MID - 0.3], [MID + 0.1, TOP - 0.3]]) { R.rod(g, G, 0.035, [WEST - 0.1, a, 43.5], [WEST - 0.1, b, 48.7], 6); R.rod(g, G, 0.035, [WEST - 0.14, b, 43.5], [WEST - 0.14, a, 48.7], 6); } for (const y of [LOW - 0.14, MID - 0.14, TOP - 0.14]) P.box(g, G, 0.1, 0.14, 5.2, WEST + 0.02, y, 46.1);
    for (const y of [LOW, TOP]) for (const z of [48.75, 49.9]) R.rod(g, G, 0.04, [WEST + 0.5, y - 0.2, z], [X0, y - 1.3, z], 6);
    for (const x of [33.2, 36.4, 39.6, 42.8, 46, 49.2]) { P.box(g, G, 0.08, 0.1, 1.2, x, MID - 0.25, 41.45); R.rod(g, G, 0.035, [x, MID - 0.28, 40.95], [x, MID - 1.15, Z0], 6); P.box(g, G, 0.16, 0.3, 0.03, x, MID - 1.15, Z0 - 0.01); }
    for (const [x, y, z] of [[30.9, LOW - 0.22, 49.3], [30.9, MID - 0.22, 42.2], [30.9, TOP - 0.22, 49.3]]) { strip(g, x, y, z); bulbs.push([x, y - 0.2, z]); } put(g, 0, 0); put(r, 0, 0); }

  // the roof: its rail, the last flight up beside the deck, the plant, in the shade of it
  const SX = 33.95; climb(SX, 50.0, 4.4, TOP, HY - TOP, 1.0, 17, 0);
  { const g = grp(), r = grp(); P.box(g, C.grey[2], X1 - X0 - 0.3, 0.02, Z1 - Z0 - 0.3, cx, TOP + 0.07, cz); hard(X0 + 0.1, X1 - 0.1, TOP, TOP + 0.08, Z0 + 0.1, Z1 - 0.1); railed(r, 'x', Z0 + 0.06, X0, X1, [], TOP + 0.06); railed(r, 'x', Z1 - 0.06, X0, X1, [], TOP + 0.06); railed(r, 'z', X0 + 0.06, Z0, Z1, [[48.5, 50.15]], TOP + 0.06); railed(r, 'z', X1 - 0.06, Z0, Z1, [[45.6, 46.2]], TOP + 0.06);
    floor(g, 33.3, HX - S + 0.1, 44.0, 45.84, HY); railed(r, 'z', 33.35, 44.0, 45.84, [], HY); railed(r, 'x', 44.05, 33.3, HX - S, [], HY); for (const z of [44.1, 45.7]) { P.box(g, G, 0.13, HY - TOP - 0.2, 0.13, 33.38, (HY + TOP - 0.2) / 2, z); pole(33.38, z, 0.08, TOP, HY - 0.2); } R.rod(g, G, 0.035, [33.38, TOP + 0.2, 44.1], [33.38, HY - 0.3, 45.7], 6); R.rod(g, G, 0.035, [33.38, HY - 0.3, 44.1], [33.38, TOP + 0.2, 45.7], 6);
    put(handler(3.0, 1.45, 1.5), 46.3, 45.3, 0, TOP + 0.08); solid(46.3, 45.3, 3.0, 1.5, 1.5, TOP); put(handler(2.2, 1.25, 1.2), 46.6, 50.6, N, TOP + 0.08); solid(46.6, 50.6, 2.2, 1.3, 1.2, TOP); duct(g, E.duct, [44.8, TOP + 0.5, 45.3], [41.2, TOP + 0.5, 45.3], 0.5, 0.45); duct(g, E.duct, [41.2, TOP + 0.5, 45.07], [41.2, TOP + 0.5, 49.4], 0.5, 0.45); duct(g, E.duct, [45.5, TOP + 0.45, 50.6], [41.0, TOP + 0.45, 50.6], 0.45, 0.4); solid(43, 45.3, 3.6, 0.75, 0.55, TOP); solid(41.2, 47.3, 0.55, 0.75, 4.2, TOP); solid(43.2, 50.6, 4.6, 0.7, 0.5, TOP);
    for (const [x, z] of [[36.2, 50.9], [37.1, 50.9], [39.4, 43.5]]) { P.cyl(g, E.duct, 0.13, 0.13, 0.7, x, TOP + 0.4, z, 0, 0, 0, 14); P.cyl(g, E.duct, 0.05, 0.27, 0.13, x, TOP + 0.84, z, 0, 0, 0, 14); P.cyl(g, E.duct, 0.27, 0.27, 0.05, x, TOP + 0.75, z, 0, 0, 0, 14); pole(x, z, 0.2, TOP, TOP + 0.9); } put(g, 0, 0); put(r, 0, 0); }

  // the helideck on its columns; struts from its ends to the walls below; posts under the west edge
  put(helideck(), HX, HZ, 0, HY);
  { const g = grp(), low = HY - 1.45; for (const dx of [-5.7, 0, 5.7]) for (const dz of [-4.4, 4.4]) { const x = HX + dx, z = HZ + dz, s = Math.sign(dz); P.cyl(g, G, 0.16, 0.16, low - TOP, x, (low + TOP) / 2, z, 0, 0, 0, 16); pole(x, z, 0.17, TOP, low); P.box(g, G, 0.56, 0.05, 0.56, x, TOP + 0.1, z); for (const a of [0, N / 2]) P.box(g, G, 0.46, 0.26, 0.025, x, TOP + 0.24, z, 0, a); for (const a of [-1, 1]) for (const b of [-1, 1]) P.cyl(g, C.steel, 0.03, 0.03, 0.05, x + a * 0.22, TOP + 0.14, z + b * 0.22, 0, 0, 0, 6);
      P.cyl(g, G, 0.2, 0.2, 0.12, x, low - 0.06, z, 0, 0, 0, 16); const wall = s < 0 ? Z0 : Z1; R.rod(g, G, 0.085, [x, low, HZ + s * 6.4], [x, 9.95, wall], 10); P.box(g, G, 0.42, 0.55, 0.05, x, 9.95, wall + s * 0.02); for (const q of [-0.07, 0.07]) P.box(g, G, 0.03, 0.34, 0.26, x + q, 9.97, wall + s * 0.12); }
    for (const dz of [-4.4, 0, 4.4]) { R.rod(g, G, 0.075, [HX + 8.1 - (dz ? 0.5 : 0), HY - 0.45, HZ + dz], [X1, 10.1, HZ + dz], 10); P.box(g, G, 0.05, 0.5, 0.4, X1 + 0.02, 10.1, HZ + dz); } // the east end
    R.beam(g, G, 'z', T * 2, 35.3, HY - 0.53, HZ, 0.16, 0.22); for (const dz of [-3.3, 0, 3.3]) { P.cyl(g, G, 0.09, 0.09, HY - 0.64 - TOP, 35.3, (HY - 0.64 + TOP) / 2, HZ + dz, 0, 0, 0, 12); P.box(g, G, 0.34, 0.04, 0.34, 35.3, TOP + 0.1, HZ + dz); pole(35.3, HZ + dz, 0.1, TOP, HY - 0.6); }
    for (const a of [-4.4, 4.4]) { R.rod(g, G, 0.05, [HX - 5.7, TOP + 0.3, HZ + a], [HX, low - 0.1, HZ + a], 8); R.rod(g, G, 0.05, [HX, low - 0.1, HZ + a], [HX + 5.7, TOP + 0.3, HZ + a], 8); }
    for (const [x, z] of [[39.8, 44.6], [47.2, 47.9], [39.8, 50.6]]) { strip(g, x, HY - 0.44, z, 'z'); bulbs.push([x, HY - 0.65, z]); }
    // the windsock and the red lamp on a mast at the corner of the roof, clear of everything that lands
    const mx = 32.45, mz = 42.4, mt = HY + 3.1; R.rod(g, C.white, 0.06, [mx, TOP, mz], [mx, mt, mz], 10, false); for (let i = 0; i < 4; i++) P.cyl(g, C.orange, 0.063, 0.063, 0.45, mx, HY + 0.2 + i * 0.9, mz, 0, 0, 0, 10); P.box(g, C.steel, 0.3, 0.05, 0.3, mx, TOP + 0.09, mz); pole(mx, mz, 0.08, TOP, mt); P.cyl(g, E.cabinet, 0.07, 0.08, 0.16, mx, mt + 0.08, mz, 0, 0, 0, 12); reds.push([mx, mt + 0.15, mz]);
    K.add(g, new THREE.TorusGeometry(0.24, 0.014, 5, 18), C.steel, mx - 0.1, mt - 0.35, mz + 0.12, 0, -N / 2 + 0.5); const dir = [-Math.cos(0.5) * 0.93, -0.36, Math.sin(0.5) * 0.93]; for (let i = 0; i < 5; i++) { const q = 0.1 + i * 0.44, at = (v) => [mx + dir[0] * v, mt - 0.35 + dir[1] * v * v * 0.55, mz + dir[2] * v], a = at(q), b = at(q + 0.45), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = new THREE.Mesh(new THREE.CylinderGeometry(0.24 - (i + 1) * 0.025, 0.24 - i * 0.025, l, 14, 1, i < 4), P.paint(i % 2 ? '#d5d6cf' : '#c4602a')); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3((b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l)); g.add(m); }
    put(g, 0, 0); }
  // what one stands on up there, and what stops a man at the trusses; the net catches whoever steps off
  { const D = 0.45; hard(HX - S, HX + S, HY - D, HY, HZ - T, HZ + T); hard(HX - T, HX + T, HY - D, HY, HZ - S, HZ + S); for (let i = 0; i < 8; i++) { const w = S - (S - T) * (i + 0.5) / 8, e = T + (S - T) * (i + 1) / 8; hard(HX - w, HX + w, HY - D, HY, HZ - e, HZ + e); }
    for (const dx of [-5.7, 0, 5.7]) hard(HX + dx - 0.1, HX + dx + 0.1, HY - 1.55, HY - D, HZ - 6.4, HZ + 6.4);
    const net = (x0, x1, z0, z1) => ph.addBody(X + x0, Z + z0, x1 - x0, z1 - z0, y0 + HY - 0.34, 0.2); net(HX - T, HX + T, HZ - S - 1.45, HZ - S); net(HX - T, UP - 0.75, HZ + S, HZ + S + 1.45); net(UP + 0.75, HX + T, HZ + S, HZ + S + 1.45); net(HX + S, HX + S + 1.45, HZ - T, HZ + T); for (const [a, b] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) for (let i = 0; i < 6; i++) { const u = T + (S - T) * i / 6, v = T + (S - T) * (i + 1) / 6, r = S + T - (u + v) / 2; /* (a strip across the slanting side) */ const x0 = HX + a * u, x1 = HX + a * v, z0 = HZ + b * (r - 0.3), z1 = HZ + b * (r + 2.0); net(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)); } }
  for (let i = 0; i < 8; i++) { const [x, z] = corner(i, HR - 0.3); bulbs.push([HX + x, HY + 0.14, HZ + z]); }
  plate(['IRONWAKE C', 'CREW QUARTERS'], 4.2, 0.95, 38.3, MID + 0.02, Z1 + 0.13, 0, '#23424f'); plate(['HELIDECK', 'HEAD DOWN. WAIT FOR THE CREW'], 1.9, 0.55, WEST - 0.13, 2.3, 42.2 + 0.4, -N / 2, '#23424f');
}
