// An earth-covered magazine: a concrete storehouse with a bank of packed earth against three sides of it and over its roof. Its whole
// front is one thick headwall whose wings step down with the bank and hold it back; a steel blast door rolls aside on a rail. The bank is
// walked up as it is drawn (physics.js rockField), and a charge leaves a crater in it, never a hole into nothing (wreckage.js slump).
import * as THREE from 'three';
import { rockField } from './physics.js';
import * as P from './props.js';
import { COL } from './props.js';
import { sign } from './outpost.js';
import { mulberry32 } from './util.js';

const HW = 6, HD = 7;          // half the storehouse, across and back (its front looks along +x)
const CORE = 0.3, RUN = 6.0;   // the bank stands that much past its walls before it falls away, and how far out it reaches
const FACE = 0.45;             // the headwall's thickness
const END = 12.95, LOW = 0.6;  // where the wings end, and how high they are there
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; }, smax = (a, b, k) => -smin(-a, -b, k);
const C = { wall: '#97958c', cap: '#a09e95', joint: '#5f5e58', turf: '#5f6a4a', snow: '#dfe5e8', blade: ['#565f3b', '#666a42', '#4a5534', '#777350', '#5d6640'], door: '#4d5538', doorDark: '#3d442d', iron: '#33363a', zinc: '#7c8286' };

export function buildMagazine({ W, p, x: X, z: Z, y0, f0, roof, box, solid, put, round, snow }) {
  const crown = roof + 0.72, ox = p.x + X, oz = p.z + Z, dents = [];
  const mesh = (geo, c) => W.fmesh(f0, geo, X, 0, Z, P.paint(c));
  // how high the earth is at a spot of its own (x back to front, z across)
  const bank = (x, z) => {
    const q = Math.hypot(Math.max(-HD - CORE - x, 0), Math.max(Math.abs(z) - HW - CORE, 0)), r = q + Math.min(1, q / 4) * Math.max(0, Math.min(1, (HD - 1 - x) / 4)) * (0.34 * Math.sin(x * 0.62 + z * 0.41 + 0.7) + 0.2 * Math.sin(z * 1.13 - x * 0.93)) /* (its foot wanders) */, f = smax(smin(1, 1.06 - r / RUN, 0.2), -0.09, 0.14), lie = Math.min(1, r / 1.5);
    return crown * f + 0.16 * (1 - Math.min(1, Math.abs(z) / HW) ** 2) * f + lie * (0.075 * Math.sin(x * 0.83 + 1.3) * Math.sin(z * 0.71 + 0.4) + 0.04 * Math.sin(x * 1.9 + z * 1.45));
  };
  const height = (x, z) => { let y = bank(x, z); for (const d of dents) { const k = Math.hypot(x - d.x, z - d.z) / d.r; if (k < 1.5) y += k < 1 ? -d.deep * (1 - k * k) ** 1.4 + 0.1 * k * k : 0.1 * (1 - (k - 1) / 0.5) ** 2; } if (Math.abs(z) < HW + 0.4 && x > -HD - 0.4) y = Math.max(y, roof + 0.14); return y; };

  // ---- the bank ----
  const STEP = 0.62, x0 = -HD - CORE - RUN - 1.0, x1 = HD + 0.1, nx = Math.ceil((x1 - x0) / STEP), nz = Math.ceil((END + 0.5) * 2 / STEP), xs = Array.from({ length: nx + 1 }, (_, i) => x0 + (x1 - x0) * i / nx), zs = Array.from({ length: nz + 1 }, (_, i) => -END - 0.5 + (END + 0.5) * 2 * i / nz);
  // which: 0 all of it, 1 what stands on the ground, 2 what lies on the roof (with an underside, or nobody could stand in the house)
  const sheet = (which) => {
    const V = [], T = [], I = [], at = new Map(), id = (i, j) => { const k = i * 1000 + j; if (!at.has(k)) { at.set(k, V.length / 3); const a = xs[i], b = zs[j], y = height(a, b); V.push(a, y, b); const wear = 0.93 + 0.1 * Math.sin(a * 1.1 + b * 0.6) * Math.sin(b * 0.9 - 0.5) + 0.04 * Math.sin(a * 2.7 - b * 2.2), dry = Math.max(0, 1 - y / 0.55) * 1.1 + Math.max(0, 1 - (x1 - a) / 0.9) * 0.3; T.push(Math.min(1.5, wear * (1 + dry * 0.34)), wear * (1 - dry * 0.02), wear * (1 - dry * 0.14)); } return at.get(k); };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const a = (xs[i] + xs[i + 1]) / 2, b = (zs[j] + zs[j + 1]) / 2, over = a > -HD - 0.05 && Math.abs(b) < HW + 0.05; if (which && over !== (which === 2)) continue; if (Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => height(xs[i + u], zs[j + v]))) < -0.2) continue;
      const q = [id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)]; if ((i + j) & 1) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[1], q[3], q[1], q[2], q[3]);
      if (which === 2) { const n = V.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { V.push(xs[i + u], roof - 0.1, zs[j + v]); T.push(1, 1, 1); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(T, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(V.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  };
  const m = new THREE.Matrix4().makeTranslation(ox, y0, oz), sides = [];
  for (let k = -9; k <= 6; k += 3) for (const s of [-1, 1]) sides.push({ x: ox + k, z: oz + s * (HW + 3.4), r: 2.7, maxY: y0 + 3 }); for (let k = -7; k <= 7; k += 3.5) sides.push({ x: ox - HD - 3.4, z: oz + k, r: 2.7, maxY: y0 + 3 });
  const stand = () => [1, 2].map((w) => { const g = sheet(w), c = rockField(g, m, ox, oz, () => -1e9); c.kind = 'static'; c.surf = 'soil'; c.earth = true; c.shape = { geo: g, m: m.clone() }; c.round = w === 1 ? sides : []; return c; });
  const mound = { x: ox, z: oz, dents, thing: W.things.length, cols: stand(), stand, bank, height: (x, z) => y0 + height(x - ox, z - oz), box: [ox + x0, ox + x1 + 0.5, oz - END - 1, oz + END + 1] };
  W.tag(() => mesh(sheet(0), snow ? C.snow : C.turf)); for (const c of mound.cols) W.physics.add(c); (W.mounds || (W.mounds = [])).push(mound);

  // ---- the headwall and its wings, in one piece, under a coping ----
  const top = crown + 0.42, line = (a) => crown * (1.06 - (a - HW - CORE) / RUN) + 0.34, knee = HW + CORE + RUN * (1.06 - (top - 0.34) / crown), foot = HW + CORE + RUN * (1.06 - (LOW - 0.34) / crown), DOOR = [1.5, 2.65];
  const edge = [[-END, LOW], [-foot, LOW], [-knee, top], [knee, top], [foot, LOW], [END, LOW]], rise = (a) => (a < knee ? top : a > foot ? LOW : line(a)); // (along it, up)
  const slab = (pts, from, deep) => { const s = new THREE.Shape(); pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(from, 0, 0); return g; };
  W._wall = { y: y0, H: top };
  mesh(slab([[-END, -0.4], [-DOOR[0], -0.4], [-DOOR[0], DOOR[1]], [DOOR[0], DOOR[1]], [DOOR[0], -0.4], [END, -0.4], ...edge.slice().reverse()], HD, FACE), C.wall); W._wall = null;
  { const up = edge.map(([a, b]) => [a, b]), t = 0.13, n = up.map((q, i) => { const d = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]); return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]; }, a = i ? d(up[i - 1], q) : null, b = i < up.length - 1 ? d(q, up[i + 1]) : a, c = a || b, e = [(c[0] + b[0]) / 2, (c[1] + b[1]) / 2], l = e[0] ** 2 + e[1] ** 2; return [q[0] + e[0] / l * t, q[1] + e[1] / l * t]; }); n[0][0] -= 0.06; n[n.length - 1][0] += 0.06; const lo = up.map((q) => [q[0], q[1] - 0.012]); lo[0][0] -= 0.06; lo[lo.length - 1][0] += 0.06; mesh(slab([...lo, ...n.reverse()], HD - 0.08, FACE + 0.16), C.cap); }
  // what stops a man, a wheel and a round: in lengths, each as high as the wall is there
  const F = X + HD + FACE / 2, wall = (a, b, y, h) => { for (const s of [-1, 1]) solid(F, Z + s * (a + b) / 2, FACE, h - y, b - a, y); };
  solid(F, Z, FACE, top + 0.1 - DOOR[1], DOOR[0] * 2, DOOR[1] + 0.3); wall(DOOR[0], knee, 0, top + 0.1); for (let a = knee; a < END - 0.01;) { const b = Math.min(END, a + 0.8); wall(a, b, 0, rise((a + b) / 2) + 0.1); a = b; }
  // the marks of its shuttering, weep holes along the foot of the wings, a chamfer round the doorway in steel
  W._fine = true;
  for (const a of [2.95, 5.4, 7.85, 10.3]) for (const s of [-1, 1]) box(C.joint, X + HD + FACE + 0.002, 0.02, Z + s * a, 0.012, rise(a) - 0.04, 0.028, false);
  for (const s of [-1, 1]) { const y = 2.86, far = HW + CORE + RUN * (1.06 - (y + 0.02 - 0.34) / crown) - 0.05; box(C.joint, X + HD + FACE + 0.002, y, Z + s * (far + (s > 0 ? 5.35 : 1.75)) / 2, 0.011, 0.028, far - (s > 0 ? 5.35 : 1.75), false); for (const a of [6.7, 8.6, 10.5]) { const g = new THREE.Group(); P.cyl(g, C.iron, 0.045, 0.045, 0.09, 0, 0, 0, 0, 0, Math.PI / 2, 10); put(g, X + HD + FACE, Z + s * a, 0, 0.32); box('#7b786c', X + HD + FACE + 0.002, 0.04, Z + s * a, 0.008, 0.26, 0.07, false); } }
  W._fine = false;
  for (const s of [-1, 1]) box(C.iron, X + HD + FACE / 2 + 0.02, 0.0, Z + s * (DOOR[0] - 0.035), FACE + 0.05, DOOR[1], 0.07, false); box(C.iron, X + HD + FACE / 2 + 0.02, DOOR[1] - 0.07, Z, FACE + 0.05, 0.07, DOOR[0] * 2, false);

  // ---- the blast door, rolled aside on its rail ----
  const dx = X + HD + FACE + 0.17, dz = Z + 3.42, w = 3.3, h = 2.78; W.tag(() => {
    box(C.door, dx, 0.1, dz, 0.1, h, w, false);
    for (const y of [0.1, 0.95, 1.85, h - 0.04]) box(C.doorDark, dx + 0.07, y, dz, 0.05, 0.13, w, false); for (const k of [-1, -0.34, 0.34, 1]) box(C.doorDark, dx + 0.065, 0.1, dz + k * (w / 2 - 0.07), 0.045, h, 0.13, false);
    for (const k of [-1, 1]) { box(C.iron, dx + 0.02, h + 0.02, dz + k * 1.15, 0.05, 0.36, 0.16, false); const g = new THREE.Group(); P.cyl(g, C.zinc, 0.085, 0.085, 0.05, 0, 0, 0, 0, 0, Math.PI / 2, 14); put(g, dx, dz + k * 1.15, 0, h + 0.36); }
    box(C.iron, dx + 0.1, 1.2, dz - w / 2 + 0.3, 0.03, 0.34, 0.035, false); for (const y of [1.2, 1.51]) box(C.iron, dx + 0.075, y, dz - w / 2 + 0.3, 0.06, 0.03, 0.035, false); // its handle
  });
  box(C.zinc, dx, h + 0.24, Z + 1.55, 0.06, 0.1, 7.3, false); for (let k = 0; k < 6; k++) box(C.iron, dx - 0.08, h + 0.2, Z - 2.0 + k * 1.42, 0.14, 0.24, 0.09, false); // the rail on its brackets
  box(C.zinc, dx + 0.02, h + 0.5, Z + 1.55, 0.36, 0.03, 7.5, false); box(C.iron, dx, 0.02, Z + 1.7, 0.12, 0.05, 6.9, false); // a strip of flashing over it, and the guide in the ground
  solid(dx + 0.02, dz, 0.2, h, w);
  for (const [lines, w, h, c, a, y] of [[['EXPLOSIVES', '1.1 D'], 0.62, 0.62, '#b4531c', -2.3, 1.75], [['MAGAZINE 1'], 1.5, 0.34, '#3c4038', 0, 3.95]]) { const m = sign(lines, w, h, c); m.position.set(ox + HD + FACE + 0.012, y0 + y, oz + a); m.rotation.y = Math.PI / 2; W.scene.add(m); W.cull(m, m.position.x, m.position.z, 1.6); }
  for (const s of [-1, 1]) { const g = new THREE.Group(); P.cyl(g, COL.yellow, 0.1, 0.1, 1.15, 0, 0.45, 0, 0, 0, 0, 14); P.cyl(g, COL.black, 0.103, 0.103, 0.16, 0, 0.72, 0, 0, 0, 0, 14); const q = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), P.paint(COL.yellow)); q.position.y = 1.025; g.add(q); put(g, X + HD + 2.0, Z + s * 1.95, 0); round(X + HD + 2.0, Z + s * 1.95, 0.12, 1.1); }

  // ---- on top: two ventilators coming up through the earth, lightning rods ----
  for (const a of [-3.6, 2.4]) { const y = height(a, 0.4), g = new THREE.Group(); P.box(g, C.cap, 0.82, 0.5, 0.82, 0, -0.02, 0); P.cyl(g, C.zinc, 0.21, 0.21, 0.7, 0, 0.5, 0, 0, 0, 0, 18); P.cyl(g, C.iron, 0.25, 0.25, 0.2, 0, 0.86, 0, 0, 0, 0, 18); P.cyl(g, C.zinc, 0.1, 0.41, 0.17, 0, 1.03, 0, 0, 0, 0, 18); P.cyl(g, C.zinc, 0.41, 0.41, 0.04, 0, 0.93, 0, 0, 0, 0, 18); W.tag(() => put(g, X + a, Z + 0.4, 0, y)); solid(X + a, Z + 0.4, 0.8, 1.35, 0.8, y); }
  for (const s of [-1, 1]) { const g = new THREE.Group(); P.cyl(g, C.zinc, 0.009, 0.014, 1.5, 0, 0.75, 0, 0, 0, 0, 6); P.cyl(g, C.iron, 0.035, 0.045, 0.08, 0, 0.02, 0, 0, 0, 0, 8); put(g, X + HD + FACE / 2, Z + s * (knee - 0.5), 0, top + 0.12); W._fine = true; box('#8a5f42', X + HD - 0.095, 1.5, Z + s * (knee - 0.5), 0.01, top - 1.4, 0.04, false); W._fine = false; }

  // ---- grass standing on it, thickest where nobody walks and along the foot of it ----
  if (!snow) {
    const r = mulberry32(7331); W._fine = true;
    const tuft = (x, z, big) => {
      const V = [], y = height(x, z) - 0.05, n = 6 + (r() * 4 | 0); for (let i = 0; i < n; i++) { const a = r() * 6.283, d = r() * 0.13, h = (0.17 + r() * 0.3) * big, l = 0.05 + r() * 0.17, w = 0.013 + r() * 0.012, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, ux = -Math.sin(a) * w, uz = Math.cos(a) * w, b = [Math.cos(a) * l * 0.35, h * 0.62, Math.sin(a) * l * 0.35], e = [Math.cos(a) * l, h, Math.sin(a) * l]; const A = [cx - ux, y, cz - uz], B = [cx + ux, y, cz + uz], D = [cx + b[0] - ux * 0.7, y + b[1], cz + b[2] - uz * 0.7], E = [cx + b[0] + ux * 0.7, y + b[1], cz + b[2] + uz * 0.7], G = [cx + e[0], y + e[1], cz + e[2]]; for (const t of [[A, B, E], [A, E, D], [D, E, G]]) { V.push(...t[0], ...t[1], ...t[2], ...t[0], ...t[2], ...t[1]); } }
      const g = new THREE.BufferGeometry(), N = new Float32Array(V.length); for (let i = 1; i < N.length; i += 3) { N[i] = 0.92; N[i - 1] = 0.25; N[i + 1] = 0.3; } g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(V.length / 3 * 2), 2)); mesh(g, C.blade[r() * C.blade.length | 0]);
    };
    for (let i = 0, t = 0; i < 260 && t < 6000; t++) { const x = x0 + 0.4 + r() * (x1 - x0 - 0.8), z = (r() * 2 - 1) * (END - 0.2), y = height(x, z), low = y < 0.45; if (y < -0.07 || !low && r() < 0.88) continue; tuft(x, z, low ? 0.75 + r() * 0.5 : 0.8); i++; }
    for (const s of [-1, 1]) for (let a = 7; a < END - 0.4; a += 0.45 + r() * 0.5) tuft(HD - 0.1 - r() * 0.25, s * a, 1);
    W._fine = false;
  }
  return mound;
}
