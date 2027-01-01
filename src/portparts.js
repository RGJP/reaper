// What a working harbour is made of: roller shutters, steel doors, sheet piling, fuel tanks, a fork-lift truck, the crane, the
// barge's wheelhouse, benches and racks. Each is a group standing on y = 0 (put down and merged by port.js), or a bare shape.
import * as THREE from 'three';
import * as P from './props.js';

const { COL } = P, N = Math.PI, grp = () => new THREE.Group();
export const S = { frame: '#4b5053', zinc: '#8f979a', slat: '#77858a', door: '#4f5f5a', pipe: '#8d8f86', sdv: '#2f3536', sdvDark: '#1c2021', strap: '#8f7d4a', torp: '#4a5a50', gas: '#3d4a44', tank: '#c5c7bf', seam: '#adb0a8', crane: '#a07c2f', house: '#6b7477', deck: '#55585a', weed: '#3d4634', pile: '#5a5048', glass: '#22303a', orange: '#c2571f', hull: '#4b3330', cabin: '#b9b3a4', steel: '#6d7579' };
P.made({ paint: Object.values(S) });
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, PI = N;
// A skin drawn over f(u, v), both 0 to 1, turned to face away from c(p) (or away from the boat's own middle line).
export function skin(f, nu, nv, c = (p) => V(0, 0, p.z), inside = false) {
  const pos = [], idx = [], w = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, d = a + w, e = d + 1; idx.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  let k = 0; const n = g.attributes.normal.array; for (let i = 0; i < pos.length; i += 3) { const p = V(pos[i], pos[i + 1], pos[i + 2]), o = c(p); k += (p.x - o.x) * n[i] + (p.y - o.y) * n[i + 1] + (p.z - o.z) * n[i + 2]; }
  if ((k < 0) !== inside) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); } return g;
}
// A fin, from its leading edge at the root: S along its span, T across its thickness; its chord runs aft (+z).
export function fin(o, S, T, span, root, tip, thick, sweep) {
  const row = [[0, 1], [0.35, 1], [0.7, 1], [0.95, 0.9], [1, 0.45], [1.012, 0]];
  return skin((u, v) => { const [s, k] = row[Math.round(v * 5)], m = 2 * u - 1, c = Math.abs(m) ** 1.6, L = lerp(root, tip, Math.min(s, 1)), h = Math.sign(m) * 5 * thick * L * k * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1015 * c ** 4);
    return [o[0] + S[0] * span * s + T[0] * h, o[1] + S[1] * span * s + T[1] * h, o[2] + sweep * s + c * L]; }, 18, 5, (p) => V(p.x - T[0] * ((p.x - o[0]) * T[0] + (p.y - o[1]) * T[1]), p.y - T[1] * ((p.x - o[0]) * T[0] + (p.y - o[1]) * T[1]), p.z));
}
const extrude = (pts, depth) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(...q))), { depth, bevelEnabled: false });
export const add = (g, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, P.paint(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };

// the curtain of a roller shutter, w wide and h high, its slats standing out towards +z
export function slats(w, h, n) {
  const p = [[-0.04, 0]], s = h / n; for (let i = 0; i < n; i++) p.push([0, i * s], [0.035, (i + 0.25) * s], [0.035, (i + 0.72) * s], [0, (i + 0.97) * s]); p.push([-0.04, h]);
  const g = extrude(p, w); g.translate(0, 0, -w / 2); g.rotateY(-N / 2); return g;
}
// a loading door, shut: curtain, guides, the box it winds up into, buffers, posts that keep lorries off, a lamp, its number
const SEG = { 1: 'bc', 2: 'abged', 3: 'abgcd' };
export function shutter(num, w = 4.7, h = 4.2) {
  const g = grp(); add(g, slats(w, h, 24), S.slat, 0, 0, 0.1); P.box(g, '#1d1e1f', w, 0.09, 0.09, 0, 0.045, 0.12); P.box(g, S.steel, w, 0.12, 0.07, 0, 0.15, 0.13);
  for (const s of [-1, 1]) { P.box(g, S.frame, 0.16, h + 0.1, 0.2, s * (w / 2 + 0.07), h / 2, 0.1); P.box(g, '#1d1e1f', 0.3, 0.42, 0.2, s * (w / 2 - 0.5), -0.28, 0.22); P.box(g, S.frame, 0.12, 0.6, 0.5, s * (w / 2 + 0.24), h + 0.27, 0.25); post(g, s * (w / 2 + 0.55), 0.55); }
  P.box(g, S.zinc, w + 0.4, 0.52, 0.46, 0, h + 0.27, 0.23); P.box(g, S.frame, w + 0.5, 0.05, 0.56, 0, h + 0.55, 0.28); P.box(g, S.frame, 0.34, 0.3, 0.3, w / 2 + 0.42, h + 0.27, 0.25); // (the motor)
  for (const q of SEG[num]) { const [x, y, a] = { a: [0, 0.45, 1], b: [0.22, 0.23, 0], c: [0.22, -0.23, 0], d: [0, -0.45, 1], e: [-0.22, -0.23, 0], g: [0, 0, 1] }[q]; P.box(g, '#cfd0c8', a ? 0.34 : 0.1, a ? 0.1 : 0.34, 0.012, x, 2.75 + y, 0.142); }
  P.cyl(g, S.frame, 0.018, 0.018, 0.7, 0, h + 0.95, 0.35, N / 2, 0, 0, 6); P.cyl(g, S.frame, 0.06, 0.2, 0.16, 0, h + 0.9, 0.7, 0, 0, 0, 12); P.cyl(g, COL.lamp, 0.12, 0.12, 0.02, 0, h + 0.815, 0.7, 0, 0, 0, 10);
  return g;
}
export function post(g, x, z, h = 0.95) { P.cyl(g, COL.yellow, 0.085, 0.085, h, x, h / 2, z, 0, 0, 0, 10); for (const y of [0.35, 0.68]) P.cyl(g, '#1d1e1f', 0.088, 0.088, 0.12, x, y * h, z, 0, 0, 0, 10); add(g, new THREE.SphereGeometry(0.085, 10, 4, 0, N * 2, 0, N / 2), COL.yellow, x, h, z); }

// a plain steel door, shut, in its frame
export function steelDoor(c = S.door) {
  const g = grp(); P.box(g, S.frame, 1.24, 2.22, 0.1, 0, 1.11, 0.02); P.box(g, c, 1.02, 2.08, 0.06, 0, 1.06, 0.07); for (const y of [0.3, 1.02, 1.8]) P.box(g, c, 0.94, 0.07, 0.03, 0, y, 0.11); for (const x of [-0.4, 0.4]) P.box(g, c, 0.06, 1.9, 0.025, x, 1.06, 0.108);
  for (const y of [0.4, 1.06, 1.75]) P.cyl(g, '#26282a', 0.028, 0.028, 0.2, -0.53, y, 0.1, 0, 0, 0, 8); P.box(g, '#26282a', 0.09, 0.2, 0.03, 0.4, 1.14, 0.125); P.box(g, S.zinc, 0.2, 0.03, 0.03, 0.33, 1.16, 0.165); P.box(g, S.zinc, 0.94, 0.2, 0.01, 0, 0.14, 0.106); P.box(g, COL.yellow, 0.22, 0.16, 0.008, 0, 1.5, 0.104);
  P.box(g, S.frame, 1.5, 0.05, 0.5, 0, 2.36, 0.24, 0.12); P.box(g, '#26282a', 0.16, 0.2, 0.12, 0.86, 1.98, 0.06); P.box(g, COL.lamp, 0.11, 0.13, 0.03, 0.86, 1.96, 0.13); return g;
}

// steel sheet piles, driven side by side: a wall len long and h high whose troughs and ridges face -z (turned by whoever sets it)
export function piles(len, h, out = 0) {
  const n = Math.round(len / 1.1), s = len / n, a = -len / 2, p = [[a, -0.05]]; p[0][1] = -0.05;
  for (let i = 0; i < n; i++) p.push([a + i * s, out], [a + (i + 0.28) * s, out], [a + (i + 0.5) * s, 0.14 + out], [a + (i + 0.78) * s, 0.14 + out]); p.push([a + len, out], [a + len, -0.05]);
  const g = extrude(p, h); g.rotateX(-N / 2); return g;
}
// a motor tyre lying on its side: with a hole in it
export function tyre(r = 0.48, h = 0.26, seg = 16) { const v = [[0.56, -0.42], [0.72, -0.5], [0.93, -0.46], [1, -0.3], [1, 0.3], [0.93, 0.46], [0.72, 0.5], [0.56, 0.42], [0.6, 0], [0.56, -0.42]]; return new THREE.LatheGeometry(v.map(([a, b]) => new THREE.Vector2(a * r, b * h)), seg); }
// a rope or a cable hanging between two points
export function line(a, b, sag, r = 0.03, n = 8) { const p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), n * 2, r, 5); }

// a fuel tank L long on its saddles, with dished ends, a manhole, a ladder, and its pipe and valve
export function tank(L) {
  const g = grp(), R = 1.45, y = 2.0; P.cyl(g, S.tank, R, R, L, 0, y, 0, 0, 0, N / 2, 26);
  for (const s of [-1, 1]) { const h = new THREE.SphereGeometry(R, 26, 7, 0, N * 2, 0, N / 2); h.scale(1, 0.36, 1); add(g, h, S.tank, s * L / 2, y, 0, 0, 0, -s * N / 2); for (const z of [-0.95, 0.95]) P.box(g, COL.concrete, 0.4, 0.95, 0.5, s * L * 0.32, 0.47, z); add(g, extrude([[-1.35, 0], [1.35, 0], [1.35, 0.55], [1.02, 0.42], [0.6, 0.17], [0, 0.07], [-0.6, 0.17], [-1.02, 0.42], [-1.35, 0.55]], 0.36), S.steel, s * L * 0.32 - 0.18, 0.92, 0, 0, N / 2); }
  for (let i = 0; i < 5; i++) P.cyl(g, S.seam, R + 0.012, R + 0.012, 0.05, -L / 2 + i * L / 4, y, 0, 0, 0, N / 2, 26);
  P.cyl(g, S.steel, 0.34, 0.34, 0.26, L * 0.12, y + R + 0.08, 0, 0, 0, 0, 14); P.cyl(g, S.steel, 0.4, 0.4, 0.06, L * 0.12, y + R + 0.23, 0, 0, 0, 0, 14); P.cyl(g, S.steel, 0.05, 0.05, 0.9, -L * 0.2, y + R + 0.4, 0, 0, 0, 0, 8); P.cyl(g, S.steel, 0.11, 0.11, 0.1, -L * 0.2, y + R + 0.86, 0, 0, 0, 0, 10);
  P.box(g, S.deck, L * 0.5, 0.04, 0.6, 0, y + R + 0.1, 0.62, 0.35); for (const x of [-0.2, 0.2]) P.box(g, S.steel, 0.04, 3.6, 0.04, L * 0.12 + x, 1.8, R + 0.14); for (let i = 0; i < 9; i++) P.box(g, S.steel, 0.4, 0.03, 0.03, L * 0.12, 0.3 + i * 0.38, R + 0.14);
  P.box(g, '#b03a2c', 0.75, 0.55, 0.02, -L * 0.22, y + 0.2, R + 0.01); P.box(g, '#cfd0c8', 1.7, 0.1, 0.02, -L * 0.22, y - 0.22, R + 0.0);
  const e = L / 2 - 0.5; P.cyl(g, S.pipe, 0.08, 0.08, 0.5, e, 0.42, 0, 0, 0, 0, 10); P.cyl(g, S.pipe, 0.08, 0.08, 1.75, e, 0.24, 0.87, N / 2, 0, 0, 10); P.cyl(g, S.steel, 0.15, 0.15, 0.05, e, 0.24, 0.9, N / 2, 0, 0, 12); P.cyl(g, S.steel, 0.02, 0.02, 0.3, e, 0.42, 1.1, 0, 0, 0, 6); add(g, new THREE.TorusGeometry(0.13, 0.018, 6, 14), '#b03a2c', e, 0.56, 1.1, N / 2);
  return g;
}

// a counterbalance fork-lift truck; its forks towards -z
export function forklift() {
  const g = grp(), Y = COL.yellow, D = '#2b2d2f'; P.box(g, Y, 1.1, 0.55, 1.5, 0, 0.62, 0.35); P.box(g, D, 1.12, 0.62, 0.5, 0, 0.7, 1.2); P.cyl(g, D, 0.56, 0.56, 0.62, 0, 0.7, 1.42, 0, 0, 0, 16); P.box(g, D, 1.0, 0.1, 0.9, 0, 0.42, -0.5);
  P.box(g, D, 0.5, 0.12, 0.5, 0, 0.98, 0.45); P.box(g, D, 0.5, 0.55, 0.1, 0, 1.3, 0.72, -0.12); P.box(g, Y, 0.9, 0.5, 0.18, 0, 0.98, -0.42, 0.3); P.cyl(g, D, 0.02, 0.02, 0.5, 0, 1.25, -0.22, 0.6, 0, 0, 6); add(g, new THREE.TorusGeometry(0.17, 0.018, 6, 16), D, 0, 1.45, -0.08, N / 2 - 0.55);
  for (const x of [-0.5, 0.5]) { P.box(g, D, 0.06, 1.35, 0.06, x, 1.5, -0.42, -0.12); P.box(g, D, 0.06, 1.3, 0.06, x, 1.5, 0.95); P.box(g, D, 0.06, 0.06, 1.5, x, 2.15, 0.22); P.box(g, D, 0.1, 2.3, 0.12, x * 0.72, 1.25, -0.92); P.box(g, S.steel, 0.11, 0.05, 1.05, x * 0.6, 0.12, -1.5); P.box(g, S.steel, 0.11, 0.6, 0.05, x * 0.6, 0.4, -1.0); }
  for (let i = 0; i < 6; i++) P.box(g, D, 1.0, 0.03, 0.05, 0, 2.17, -0.4 + i * 0.25); for (const y of [0.35, 0.75, 1.9, 2.36]) P.box(g, D, 0.84, 0.08, 0.06, 0, y, -0.94); P.cyl(g, S.steel, 0.05, 0.05, 1.7, 0, 1.2, -0.9, 0, 0, 0, 8);
  for (const [x, z, r] of [[-0.5, -0.5, 0.32], [0.5, -0.5, 0.32], [-0.48, 1.05, 0.25], [0.48, 1.05, 0.25]]) { P.cyl(g, COL.tire, r, r, 0.24, x, r, z, 0, 0, N / 2, 16); P.cyl(g, Y, r * 0.5, r * 0.5, 0.26, x, r, z, 0, 0, N / 2, 10); }
  P.cyl(g, S.orange, 0.06, 0.07, 0.1, 0.3, 2.24, 0.7, 0, 0, 0, 10); return g;
}

// a rail round the edge of something, from a to b, h high: posts, two rails and a kick plate
export function rail(g, a, b, y, h = 1.05, c = S.steel) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), n = Math.max(1, Math.round(l / 1.7)), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
  for (let i = 0; i <= n; i++) P.cyl(g, c, 0.022, 0.022, h, a[0] + dx * i / n, y + h / 2, a[1] + dz * i / n, 0, 0, 0, 6);
  for (const k of [h, h * 0.55]) add(g, new THREE.CylinderGeometry(0.022, 0.022, l, 6).rotateZ(N / 2), c, mx, y + k, mz, 0, ry); P.box(g, c, l, 0.12, 0.015, mx, y + 0.08, mz, 0, ry);
}

// what turns on top of the portal crane: a deck with a rail, the winch house, the driver's cab out in front, the weights behind
export function craneTop(t) {
  const Y = S.crane, D = S.deck; P.cyl(t, D, 1.5, 1.7, 0.7, 0, 0.35, 0, 0, 0, 0, 22); P.cyl(t, '#2b2d2f', 1.56, 1.56, 0.12, 0, 0.42, 0, 0, 0, 0, 22); P.box(t, D, 3.5, 0.18, 7.2, 0, 0.78, 1.0); for (const s of [-1, 1]) P.box(t, Y, 0.22, 0.42, 7.12, s * 1.3, 0.6, 1.0);
  P.box(t, S.house, 2.3, 2.1, 3.0, 0, 1.92, 1.9); P.box(t, S.frame, 2.6, 0.1, 3.3, 0, 3.02, 1.9); for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) P.box(t, '#34393b', 0.04, 0.05, 1.1, s * 1.17, 1.75 + i * 0.13, 2.5, 0, 0, s * 0.5); for (const z of [0.42, 3.38]) P.box(t, S.frame, 0.08, 2.1, 0.08, s * 1.14, 1.92, z); } P.box(t, S.frame, 0.03, 1.8, 0.8, -1.165, 1.8, 1.1); P.cyl(t, '#34393b', 0.1, 0.1, 0.7, 0.7, 3.35, 2.8, 0, 0, 0, 10); P.box(t, '#34393b', 0.8, 0.5, 0.7, -0.3, 3.3, 2.2);
  for (let i = 0; i < 3; i++) P.box(t, COL.concreteDark, 2.7, 0.52, 1.2, 0, 1.15 + i * 0.56, 4.15); for (const s of [-1, 1]) P.box(t, Y, 0.12, 1.9, 0.16, s * 1.1, 1.75, 4.78);
  // the cab: glass all round between its posts
  const x = -1.5, z = -2.1; P.box(t, Y, 1.35, 0.75, 1.6, x, 1.2, z); P.box(t, S.glass, 1.27, 1.05, 1.52, x, 2.1, z); P.box(t, Y, 1.45, 0.12, 1.75, x, 2.68, z); for (const a of [-1, 1]) for (const b of [-1, 0.1, 1]) P.box(t, Y, 0.08, 1.05, 0.08, x + a * 0.635, 2.1, z + b * 0.76); P.box(t, Y, 0.07, 1.05, 0.07, x, 2.1, z - 0.76); P.box(t, Y, 1.35, 0.05, 1.6, x, 1.95, z); P.box(t, D, 1.5, 0.12, 2.0, x, 0.78, z + 0.1);
  rail(t, [1.7, -2.5], [1.7, 4.5], 0.87); rail(t, [-1.7, 0.4], [-1.7, 4.5], 0.87); rail(t, [-0.7, -2.55], [1.7, -2.55], 0.87);
  for (const s of [-1, 1]) { P.box(t, Y, 0.26, 6.6, 0.26, s * 0.95, 6.0, 1.4, -0.1); P.box(t, Y, 0.18, 6.9, 0.18, s * 0.95, 6.05, 2.6, -0.415); P.box(t, Y, 0.3, 0.4, 0.5, s * 0.95, 2.95, 4.0); } for (const y of [5.2, 7.2]) P.box(t, Y, 1.8, 0.14, 0.14, 0, y, 1.4 - (y - 6) * 0.1); P.box(t, Y, 2.2, 0.3, 0.3, 0, 9.2, 1.1); for (const s of [-0.7, 0.7]) P.cyl(t, D, 0.28, 0.28, 0.1, s, 9.35, 1.1, 0, 0, N / 2, 14);
}
// the block and hook at the end of the crane's rope, hanging down from y
export function hook(t, y, z) {
  P.box(t, COL.yellow, 0.16, 0.75, 0.5, 0, y - 0.2, z); for (const s of [-0.11, 0.11]) P.box(t, S.frame, 0.05, 0.9, 0.36, s, y - 0.22, z); P.cyl(t, S.frame, 0.2, 0.2, 0.3, 0, y - 0.05, z, 0, 0, N / 2, 14); P.cyl(t, S.steel, 0.045, 0.045, 0.3, 0, y - 0.78, z, 0, 0, 0, 8); add(t, new THREE.TorusGeometry(0.19, 0.05, 8, 14, 4.3), S.steel, 0, y - 1.1, z, 0, N / 2, -2.6);
}

// the barge's wheelhouse, 4.4 by 4.2, its windows all the way round
export function wheelhouse() {
  const g = grp(), c = S.cabin; P.box(g, c, 4.4, 1.35, 4.2, 0, 0.675, 0); P.box(g, S.glass, 4.28, 0.9, 4.08, 0, 1.75, 0); P.box(g, c, 4.4, 0.55, 4.2, 0, 2.45, 0); for (const x of [-2.12, -1.05, 0, 1.05, 2.12]) for (const s of [-1, 1]) P.box(g, c, 0.16, 0.95, 0.12, x, 1.75, s * 2.045); for (const z of [-2.02, -1.0, 0.1, 1.0, 2.02]) for (const s of [-1, 1]) P.box(g, c, 0.12, 0.95, 0.16, s * 2.145, 1.75, z);
  P.box(g, '#7a3f31', 4.9, 0.14, 4.7, 0, 2.8, 0); P.box(g, '#7a3f31', 4.44, 0.14, 4.24, 0, 0.2, 0); P.box(g, '#6e6a5e', 0.06, 2.0, 0.85, -2.22, 1.05, 1.3); P.box(g, S.glass, 0.02, 0.5, 0.5, -2.26, 1.6, 1.3); P.box(g, S.zinc, 0.04, 0.03, 0.14, -2.28, 1.05, 1.02);
  rail(g, [-2.35, -2.25], [2.35, -2.25], 2.87, 0.8); rail(g, [-2.35, -2.25], [-2.35, 2.25], 2.87, 0.8); rail(g, [2.35, -2.25], [2.35, 2.25], 2.87, 0.8);
  P.cyl(g, '#34393b', 0.2, 0.24, 1.5, 1.5, 3.6, 1.6, 0, 0, 0, 14); P.cyl(g, '#7a3f31', 0.245, 0.245, 0.25, 1.5, 3.7, 1.6, 0, 0, 0, 14); P.cyl(g, S.steel, 0.05, 0.07, 3.2, 0, 4.4, 0.3, 0, 0, 0, 8); P.box(g, S.steel, 1.5, 0.05, 0.05, 0, 5.2, 0.3); P.box(g, '#cfd0c8', 1.3, 0.12, 0.16, 0, 4.4, 0.05, 0, 0.5); P.cyl(g, '#cfd0c8', 0.12, 0.12, 0.2, 0, 4.25, 0.1, 0, 0, 0, 10); P.box(g, '#a03a2c', 0.12, 0.16, 0.2, -2.3, 2.6, -1.7); P.box(g, '#3f7a4c', 0.12, 0.16, 0.2, 2.3, 2.6, -1.7);
  for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.3, 0.07, 8, 18), S.orange, s * 2.26, 0.85, -0.5, 0, N / 2); return g;
}
export function bitts() { const g = grp(); P.box(g, S.deck, 0.95, 0.07, 0.4, 0, 0.035, 0); for (const s of [-0.28, 0.28]) { P.cyl(g, S.frame, 0.1, 0.12, 0.42, s, 0.27, 0, 0, 0, 0, 12); P.cyl(g, S.frame, 0.15, 0.15, 0.05, s, 0.49, 0, 0, 0, 0, 12); } return g; }
// a life ring on its post, for the edge of the quay
export function lifering() { const g = grp(); P.box(g, '#cfd0c8', 0.09, 1.7, 0.09, 0, 0.85, 0); P.box(g, '#a03a2c', 0.86, 0.95, 0.05, 0, 1.35, 0.06); add(g, new THREE.TorusGeometry(0.3, 0.075, 8, 20), S.orange, 0, 1.36, 0.14); for (let i = 0; i < 4; i++) { const a = i * N / 2; P.box(g, '#cfd0c8', 0.17, 0.13, 0.165, Math.cos(a) * 0.3, 1.36 + Math.sin(a) * 0.3, 0.14, 0, 0, a); } return g; }

// a corner for the divers: a bench with a vice and tools on their board; suits on a rail; steel lockers; an air compressor
export function bench() {
  const g = grp(); P.box(g, COL.wood, 2.6, 0.08, 0.8, 0, 0.88, 0.42); for (const x of [-1.2, 1.2]) for (const z of [0.1, 0.74]) P.box(g, S.frame, 0.08, 0.84, 0.08, x, 0.42, z); P.box(g, COL.wood, 2.4, 0.04, 0.6, 0, 0.25, 0.42); P.box(g, '#8f8468', 2.5, 1.0, 0.04, 0, 1.6, 0.03); for (const x of [-1.2, 1.2]) P.box(g, S.frame, 0.07, 2.1, 0.05, x, 1.05, 0.0);
  for (let i = 0; i < 11; i++) P.box(g, ['#8e2f28', '#26282a', S.zinc][i % 3], 0.045, 0.2 + (i % 4) * 0.07, 0.03, -1.1 + i * 0.22, 1.5 + (i % 3) * 0.16, 0.07); P.box(g, '#3f5668', 0.2, 0.14, 0.28, 0.95, 0.99, 0.5); P.box(g, '#3f5668', 0.24, 0.1, 0.08, 0.95, 1.1, 0.68); P.cyl(g, S.zinc, 0.09, 0.09, 0.62, -0.7, 1.02, 0.45, 0, 0, N / 2, 12); P.box(g, '#8e2f28', 0.5, 0.24, 0.26, 0.1, 1.04, 0.36); P.box(g, '#5f6a62', 0.7, 0.3, 0.45, -0.5, 0.42, 0.42); return g;
}
export function suits() {
  const g = grp(); for (const s of [-1.25, 1.25]) { P.box(g, S.frame, 0.06, 1.95, 0.06, s, 0.98, 0.3); P.box(g, S.frame, 0.06, 0.06, 0.6, s, 0.03, 0.3); } P.cyl(g, S.zinc, 0.022, 0.022, 2.5, 0, 1.9, 0.3, 0, 0, N / 2, 8);
  for (let i = 0; i < 5; i++) { const x = -0.96 + i * 0.48, c = i % 2 ? '#1f2224' : '#26292b'; P.box(g, c, 0.4, 0.62, 0.16, x, 1.5, 0.3); for (const s of [-1, 1]) { P.box(g, c, 0.11, 0.6, 0.12, x + s * 0.25, 1.45, 0.3 + s * 0.012, 0, 0, s * 0.1); P.box(g, c, 0.16, 0.8, 0.14, x + s * 0.1, 0.82, 0.3); } P.box(g, i % 2 ? COL.yellow : '#3f5668', 0.05, 0.6, 0.165, x + 0.12, 1.5, 0.3); P.box(g, '#1f2224', 0.24, 0.05, 0.62, x, 0.09, 0.5, 0.05); } return g;
}
export function lockers(n = 4) { const g = grp(); P.box(g, '#5f6a62', n * 0.42, 1.9, 0.5, 0, 0.98, 0.26); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.42; P.box(g, '#6a766d', 0.38, 1.78, 0.02, x, 0.98, 0.515); for (let j = 0; j < 4; j++) P.box(g, '#3a403b', 0.2, 0.02, 0.01, x, 1.55 + j * 0.06, 0.527); P.box(g, S.zinc, 0.025, 0.12, 0.03, x + 0.14, 1.0, 0.535); } return g; }
export function compressor() { const g = grp(); P.cyl(g, '#3f5668', 0.3, 0.3, 1.5, 0, 0.55, 0, 0, 0, N / 2, 16); for (const x of [-0.55, 0.55]) { P.box(g, S.frame, 0.08, 0.3, 0.45, x, 0.15, 0); P.cyl(g, COL.tire, 0.16, 0.16, 0.08, x, 0.16, 0.3, N / 2, 0, 0, 12); } P.box(g, S.frame, 0.9, 0.06, 0.4, 0, 0.87, 0); P.cyl(g, S.zinc, 0.17, 0.17, 0.42, -0.2, 1.08, 0, 0, 0, N / 2, 12); P.box(g, '#26282a', 0.3, 0.42, 0.3, 0.28, 1.1, 0); P.cyl(g, '#8e2f28', 0.24, 0.24, 0.05, 0.05, 1.12, 0.22, N / 2, 0, 0, 16); P.cyl(g, '#cfd0c8', 0.07, 0.07, 0.03, 0.6, 0.95, 0.12, N / 2, 0, 0, 12); return g; }
export function cableReel() { const g = grp(); for (const s of [-1, 1]) { P.cyl(g, COL.wood, 0.85, 0.85, 0.09, s * 0.5, 0.85, 0, 0, 0, N / 2, 18); P.cyl(g, S.frame, 0.1, 0.1, 0.12, s * 0.5, 0.85, 0, 0, 0, N / 2, 10); } P.cyl(g, '#1d1e1f', 0.62, 0.62, 0.92, 0, 0.85, 0, 0, 0, N / 2, 18); return g; }
export function palletStack(n = 7) { const g = grp(); for (let k = 0; k < n; k++) { const y = k * 0.15, r = ((k * 7) % 5 - 2) * 0.02; for (const x of [-0.5, 0, 0.5]) P.box(g, COL.woodDark, 0.1, 0.09, 1.0, x + r, y + 0.06, r); for (let i = 0; i < 5; i++) P.box(g, COL.wood, 1.2, 0.022, 0.14, r, y + 0.125, -0.42 + i * 0.21 + r); } return g; }
// a blast door's worth of concrete leaning against a wall: out from it at the foot, less at the top
export function buttress(out, top, h, w) { const g = extrude([[0, 0], [out, 0], [out, 0.25], [top, h], [0, h]], w); g.translate(0, 0, -w / 2); g.rotateY(-N / 2); return g; } // (leans out towards +z)

// A body drawn through cross-sections [z, half width, half height, middle, squareness], z increasing.
export function loft(secs, seg = 24) {
  return skin((u, v) => { const [z, w, h, y, n] = secs[Math.round(v * (secs.length - 1))], t = u * N * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / n; return [Math.sign(c) * Math.abs(c) ** e * w, y + Math.sign(s) * Math.abs(s) ** e * h, z]; }, seg, secs.length - 1);
}
const iBeam = (g, c, axis, l, x, y, z, w = 0.3, h = 0.5) => { const b = (bw, bh, by) => (axis === 'x' ? P.box(g, c, l, bh, bw, x, by, z) : P.box(g, c, bw, bh, l, x, by, z)); b(w, 0.05, y - h / 2 + 0.025); b(w, 0.05, y + h / 2 - 0.025); b(0.04, h - 0.1, y); };

// The divers' sled: a wet submersible for six men, seven metres long, its nose towards -z. It hangs in two slings from a
// spreader beam; its own middle is at y = 0, the hook's eye at y = 1.9.
export function sled() {
  const g = grp(), B = S.sdv, D = S.sdvDark, hull = [[-3.45, 0.02, 0.02, -0.12, 2], [-3.42, 0.16, 0.13, -0.12, 2.2], [-3.3, 0.33, 0.27, -0.1, 2.4], [-3.05, 0.48, 0.42, -0.06, 2.7], [-2.65, 0.6, 0.54, -0.02, 3.2], [-2.1, 0.67, 0.61, 0, 3.8], [-1, 0.69, 0.63, 0, 4], [0.6, 0.69, 0.63, 0, 4], [1.5, 0.67, 0.61, 0, 3.8], [2.2, 0.57, 0.52, 0.02, 3.2], [2.8, 0.4, 0.37, 0.04, 2.6], [3.25, 0.22, 0.21, 0.05, 2.2], [3.5, 0.13, 0.13, 0.05, 2]];
  add(g, loft(hull, 32), B);
  add(g, loft([[-1.95, 0.3, 0.02, 0.56, 3], [-1.55, 0.47, 0.2, 0.56, 3], [-1.2, 0.5, 0.29, 0.56, 3], [1.0, 0.5, 0.29, 0.56, 3], [1.5, 0.46, 0.2, 0.56, 3], [2.05, 0.3, 0.02, 0.54, 3]], 24), B); // the canopies
  add(g, loft([[-1.93, 0.27, 0.03, 0.575, 3], [-1.6, 0.42, 0.185, 0.575, 3], [-1.3, 0.45, 0.268, 0.575, 3]], 20), S.glass); for (const x of [-0.16, 0.16]) P.box(g, D, 0.03, 0.02, 0.72, x, 0.76, -1.6, 0.42);
  for (const z of [-1.25, -0.12, 0.05, 1.12]) add(g, loft([[z - 0.02, 0.51, 0.3, 0.56, 3], [z + 0.02, 0.51, 0.3, 0.56, 3]], 24), D); // where they slide apart
  for (const s of [-1, 1]) { for (const [z, l] of [[-0.68, 1.02], [0.58, 1.0]]) { P.box(g, D, 0.012, 0.6, l, s * 0.692, 0.08, z); P.box(g, B, 0.02, 0.55, l - 0.05, s * 0.692, 0.08, z); P.box(g, S.steel, 0.03, 0.03, 0.16, s * 0.706, 0.2, z + 0.3); } P.box(g, D, 0.04, 0.05, 3.4, s * 0.69, -0.32, -0.1); P.box(g, D, 0.09, 0.1, 3.8, s * 0.42, -0.66, -0.1); for (const z of [-1.5, 1.2]) P.box(g, D, 0.07, 0.12, 0.12, s * 0.42, -0.6, z);
    add(g, fin([s * 0.55, -0.1, -2.75], [s, 0, 0], [0, 1, 0], 0.62, 0.55, 0.36, 0.13, 0.12), D); for (const e of [-1, 1]) { const q = Math.SQRT1_2; add(g, fin([s * 0.16, 0.05 + e * 0.16, 2.45], [s * q, e * q, 0], [-e * q * s, q, 0], 0.72, 0.62, 0.4, 0.13, 0.2), D); }
    P.cyl(g, S.zinc, 0.07, 0.06, 0.05, s * 0.2, -0.02, -3.36, N / 2, 0, 0, 12); P.cyl(g, COL.lamp, 0.055, 0.055, 0.02, s * 0.2, -0.02, -3.392, N / 2, 0, 0, 12); }
  P.box(g, '#0e1011', 0.34, 0.09, 0.08, 0, -0.24, -3.37, 0.25); P.cyl(g, S.steel, 0.012, 0.012, 0.5, 0.24, 0.62, -2.5, 0, 0, 0, 6); P.box(g, '#b9bab2', 0.012, 0.09, 0.44, 0.697, -0.2, 1.42); P.box(g, '#b9bab2', 0.012, 0.09, 0.44, -0.697, -0.2, 1.42);
  { const r = new THREE.LatheGeometry([[0.4, -0.13], [0.44, -0.12], [0.46, 0], [0.42, 0.14], [0.4, 0.13], [0.4, -0.13]].map((q) => new THREE.Vector2(...q)), 24); add(g, r, D, 0, 0.05, 3.62, N / 2); P.cyl(g, S.steel, 0.07, 0.1, 0.3, 0, 0.05, 3.62, N / 2, 0, 0, 12); for (let i = 0; i < 5; i++) for (const back of [false, true]) { const m = add(g, skin((u, v) => { const q = lerp(0.07, 0.385, v), c = (u * 2 - 1) * (0.05 + 0.05 * v), t = i / 5 * N * 2 + v * 0.35 + c * 0.6 / q; return [Math.cos(t) * q, Math.sin(t) * q, c * 0.8 + (back ? 0.004 : -0.004)]; }, 3, 5, (p) => V(p.x, p.y, -9), !back), '#6b5732'); m.position.set(0, 0.05, 3.62); } for (const a of [0, N / 2]) P.box(g, D, 0.03, 0.82, 0.05, 0, 0.05, 3.5, 0, 0, a); }
  // its slings
  for (const z of [-1.75, 1.45]) { add(g, loft([[z - 0.07, 0.705, 0.645, 0, 3.8], [z + 0.07, 0.705, 0.645, 0, 3.8]], 32), S.strap); for (const s of [-1, 1]) { const a = Math.atan2(0.42, 1.0); P.box(g, S.strap, 0.012, 1.14, 0.14, s * 0.49, 0.98, z, 0, 0, s * a); } P.cyl(g, S.steel, 0.05, 0.05, 0.3, 0, 1.5, z, N / 2, 0, 0, 10); }
  iBeam(g, COL.yellow, 'z', 3.7, 0, 1.6, -0.15, 0.16, 0.22); for (const s of [-1, 1]) { const m = add(g, new THREE.CylinderGeometry(0.018, 0.018, 1.62, 6), S.steel, 0, 1.98, -0.15 + s * 0.74); m.rotation.x = s * -1.17; } add(g, new THREE.TorusGeometry(0.09, 0.022, 6, 14), S.steel, 0, 2.32, -0.15, 0, N / 2);
  return g;
}
// The travelling crane over the dock: two girders w apart from rail to rail, a crab between them whose rope reaches down to `eye`
// below the girders; at x = crab.
export function gantry(w, crab, eye) {
  const g = grp(), Y = COL.yellow, D = S.frame; for (const z of [-0.55, 0.55]) { iBeam(g, Y, 'x', w, 0, 0, z, 0.26, 0.55); for (let i = 0; i < 9; i++) P.box(g, Y, 0.03, 0.46, 0.2, -w / 2 + 1 + i * (w - 2) / 8, 0, z); }
  for (const s of [-1, 1]) { P.box(g, Y, 0.34, 0.36, 2.5, s * (w / 2 - 0.1), -0.06, 0); for (const z of [-0.95, 0.95]) P.cyl(g, D, 0.17, 0.17, 0.12, s * (w / 2 - 0.1), -0.2, z, 0, 0, N / 2, 14); P.box(g, '#1d1e1f', 0.2, 0.2, 0.12, s * (w / 2 - 0.1), -0.05, 1.31); P.box(g, '#1d1e1f', 0.2, 0.2, 0.12, s * (w / 2 - 0.1), -0.05, -1.31); }
  P.box(g, D, 1.3, 0.1, 1.5, crab, 0.36, 0); for (const x of [-0.45, 0.45]) for (const z of [-0.55, 0.55]) P.cyl(g, S.steel, 0.11, 0.11, 0.09, crab + x, 0.36, z, N / 2, 0, 0, 12); P.cyl(g, S.steel, 0.19, 0.19, 0.8, crab, 0.6, 0, N / 2, 0, 0, 16); for (const z of [-0.42, 0.42]) P.cyl(g, D, 0.26, 0.26, 0.04, crab, 0.6, z, N / 2, 0, 0, 16); P.cyl(g, '#3f5668', 0.15, 0.15, 0.42, crab + 0.42, 0.56, 0.35, N / 2, 0, 0, 14); P.box(g, D, 0.3, 0.34, 0.24, crab + 0.42, 0.56, 0.02); P.box(g, '#5f6a62', 0.34, 0.42, 0.3, crab - 0.42, 0.6, 0.35);
  for (const z of [-0.07, 0.07]) P.cyl(g, '#1d1e1f', 0.012, 0.012, eye - 0.4, crab, 0.5 - eye / 2 - 0.1, z, 0, 0, 0, 5); P.box(g, Y, 0.16, 0.34, 0.24, crab, 0.2 - eye + 0.3, 0); P.cyl(g, S.steel, 0.12, 0.12, 0.18, crab, 0.2 - eye + 0.36, 0, 0, 0, N / 2, 12); { const h = add(g, new THREE.TorusGeometry(0.085, 0.024, 6, 12, 4.4), S.steel, crab, 0.2 - eye + 0.04, 0, 0, N / 2, -2.6); void h; }
  P.cyl(g, '#1d1e1f', 0.012, 0.012, 3.0, crab + 2.4, -1.75, 0.75, 0, 0, 0, 5); P.box(g, Y, 0.09, 0.3, 0.07, crab + 2.4, -3.35, 0.75); for (let i = 0; i < 3; i++) P.cyl(g, ['#8e2f28', '#1d1e1f', '#1d1e1f'][i], 0.018, 0.018, 0.02, crab + 2.4, -3.27 - i * 0.07, 0.79, N / 2, 0, 0, 8); return g;
}
export function runway(L) { const g = grp(); iBeam(g, COL.yellow, 'z', L, 0, 0, 0, 0.28, 0.45); P.box(g, S.steel, 0.07, 0.06, L, 0, 0.255, 0); for (let i = 0; i <= 5; i++) P.box(g, S.frame, 0.36, 0.1, 0.3, 0, -0.27, -L / 2 + 0.3 + i * (L - 0.6) / 5); return g; }

// a heavy torpedo strapped down on its handling trolley, its nose towards +z
export function torpedo() {
  const g = grp(), r = 0.267, y = 0.86, C = S.torp, D = '#1d1e1f', prof = [[0, 2.62], [0.09, 2.615], [0.17, 2.57], [0.225, 2.47], [0.255, 2.32], [r, 2.1], [r, -1.5], [0.24, -1.78], [0.17, -2.1], [0.1, -2.34], [0.07, -2.4]].map(([a, b]) => new THREE.Vector2(a, b));
  const part = (lo, hi, c) => { const p = prof.filter((q) => q.y <= hi + 1e-6 && q.y >= lo - 1e-6); if (p[0].y < hi) p.unshift(new THREE.Vector2(r, hi)); if (p[p.length - 1].y > lo) p.push(new THREE.Vector2(r, lo)); add(g, new THREE.LatheGeometry(p.reverse(), 22), c, 0, y, 0, N / 2); }; part(1.72, 2.62, D); part(-1.5, 1.72, C); part(-2.4, -1.5, '#6f6a5c');
  for (const z of [1.72, 1.1, 0.1, -0.9, -1.5]) P.cyl(g, S.steel, r + 0.004, r + 0.004, 0.025, 0, y, z, N / 2, 0, 0, 22); P.cyl(g, '#a98a3a', r + 0.003, r + 0.003, 0.09, 0, y, 1.45, N / 2, 0, 0, 22); for (const a of [0.7, -0.7]) for (const z of [0.5, -0.4]) P.box(g, D, 0.09, 0.012, 0.2, Math.sin(a) * r, y + Math.cos(a) * r, z, 0, 0, -a);
  for (let i = 0; i < 4; i++) { const a = i * N / 2, S2 = [Math.cos(a), Math.sin(a), 0]; const m = add(g, fin([S2[0] * 0.1, S2[1] * 0.1, 0], S2, [-S2[1], S2[0], 0], 0.2, 0.52, 0.3, 0.1, 0.12), '#5c574a', 0, y, -1.72); m.rotation.y = N; } for (const [z, d] of [[-2.36, 1], [-2.48, -1]]) { P.cyl(g, '#7a6335', 0.07, 0.06, 0.09, 0, y, z, N / 2, 0, 0, 12); for (let i = 0; i < 6; i++) { const a = i / 6 * N * 2, m = P.box(g, '#7a6335', 0.07, 0.19, 0.012, Math.sin(a) * 0.14, y + Math.cos(a) * 0.14, z, 0, d * 0.6, 0); m.rotation.set(0, d * 0.6, -a, 'ZYX'); } }
  for (const x of [-0.3, 0.3]) P.box(g, COL.yellow, 0.07, 0.1, 3.7, x, 0.4, 0); for (const z of [-1.7, -0.6, 0.6, 1.7]) P.box(g, COL.yellow, 0.6, 0.08, 0.08, 0, 0.4, z);
  for (const z of [-1.25, 1.15]) { for (const s of [-1, 1]) { P.box(g, COL.yellow, 0.07, 0.36, 0.14, s * 0.24, 0.6, z, 0, 0, s * -0.35); P.box(g, D, 0.05, 0.2, 0.16, s * 0.215, 0.7, z, 0, 0, s * -0.75); } P.cyl(g, S.strap, r + 0.012, r + 0.012, 0.07, 0, y, z, N / 2, 0, 0, 22); P.box(g, S.steel, 0.05, 0.1, 0.09, 0.275, y - 0.02, z); }
  for (const z of [-1.5, 1.5]) for (const s of [-1, 1]) { P.cyl(g, COL.tire, 0.17, 0.17, 0.1, s * 0.42, 0.17, z, 0, 0, N / 2, 16); P.cyl(g, S.zinc, 0.09, 0.09, 0.11, s * 0.42, 0.17, z, 0, 0, N / 2, 10); P.box(g, S.frame, 0.12, 0.22, 0.1, s * 0.3, 0.27, z); } P.cyl(g, COL.yellow, 0.022, 0.022, 0.95, 0, 0.62, 2.2, -0.75, 0, 0, 8); P.cyl(g, D, 0.024, 0.024, 0.4, 0, 0.97, 2.53, 0, 0, N / 2, 8); return g;
}
// divers' bottles standing chained in their rack, open towards +x, along z
export function bottles(n = 9) {
  const g = grp(), L = n * 0.3 + 0.1, prof = [[0, 0], [0.09, 0], [0.105, 0.025], [0.105, 0.58], [0.09, 0.645], [0.05, 0.69], [0.03, 0.7], [0.03, 0.74]].map((q) => new THREE.Vector2(...q)); P.box(g, S.frame, 0.36, 0.05, L, 0, 0.06, 0); for (const z of [-L / 2, L / 2]) { P.box(g, S.frame, 0.05, 0.85, 0.05, -0.15, 0.44, z); P.box(g, S.frame, 0.05, 0.5, 0.05, 0.15, 0.27, z); P.box(g, S.frame, 0.34, 0.04, 0.04, 0, 0.5, z); } for (const h of [0.42, 0.84]) P.box(g, S.frame, 0.04, 0.04, L, -0.15, h, 0); P.box(g, S.steel, 0.02, 0.03, L, 0.135, 0.46, 0);
  for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 0.3, c = i % 4 === 1 ? '#a98a3a' : i % 3 ? S.gas : '#33383a'; add(g, new THREE.LatheGeometry(prof, 14), c, 0, 0.085, z); P.cyl(g, S.zinc, 0.022, 0.022, 0.08, 0, 0.85, z, 0, 0, 0, 8); P.cyl(g, '#1d1e1f', 0.03, 0.03, 0.05, 0.05, 0.86, z, 0, 0, N / 2, 8); P.cyl(g, S.steel, 0.107, 0.107, 0.02, 0, 0.3, z, 0, 0, 0, 14); } return g;
}
export function bollard() { const g = grp(); add(g, new THREE.LatheGeometry([[0, 0.62], [0.16, 0.61], [0.25, 0.57], [0.285, 0.5], [0.27, 0.43], [0.19, 0.37], [0.165, 0.28], [0.17, 0.12], [0.22, 0.05], [0.34, 0.04], [0.34, 0]].reverse().map((q) => new THREE.Vector2(...q)), 18), S.frame); for (let i = 0; i < 6; i++) { const a = i / 6 * N * 2; P.cyl(g, S.steel, 0.028, 0.028, 0.03, Math.cos(a) * 0.285, 0.05, Math.sin(a) * 0.285, 0, 0, 0, 6); } return g; }
