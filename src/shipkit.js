// What CGV Shrike is made of (warship.js puts it together): her plating with the splinter camouflage cut into it, guns, radomes, the mast,
// the funnels, ground tackle, watertight doors, her engines. Each is a group standing on y = 0, facing -z, but for what is said to lie in her
// own metres (shrike.js).
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import * as R from './rigparts.js';
import { KEEL, MAIN, OPS, ROOF, SEA, STERN, stemAt, wide } from './shrike.js';

const { COL } = P, N = Math.PI, grp = () => new THREE.Group(), V = (x, y, z) => new THREE.Vector3(x, y, z);
export const C = {
  pale: '#a4aaab', mid: '#7e878a', dark: '#34393c', band: '#47525b', red: '#74302a', deck: '#4b5255', deck2: '#464d50', deck3: '#50575a', mark: '#c5c8c1', line: '#b08f33',
  rail: '#8e9698', white: '#cfd3cf', dome: '#c9ccc6', green: '#8d9a7c', gun: '#6d7679', steel: '#7f888b', black: '#1f2325', glass: '#1c262b', rust: '#6b4632', lag: '#b4b5ab',
  wall: '#c3c7c1', wall2: '#b4bab7', low: '#6d8078', lino: '#5e6e69', lino2: '#5a6762', ceil: '#d2d5cf', frame: '#a8aeaa', pipeB: '#47657a', pipeR: '#8a3528', pipeG: '#4d6b52', pipeY: '#ad8b35', eng: '#6f8077', eng2: '#64746c', plate: '#565d5f', grate: '#5f676a', yel: '#c79a2c',
  leaf: '#a9b1ad', leaf2: '#9da5a1', wallE: '#b2b8af', lowE: '#5c6f67', ceilE: '#999f9c', ceilD: '#8a9295', ceilB: '#7e8789', ceilH: '#a9b0b0', beam: '#a8aeac', beamH: '#b5bab5', beamE: '#8e9693', trim: '#59645f', skirt: '#3b4143', edge: '#454d50', edge2: '#4f585a', lino1: '#66706e', lino2b: '#4f5b62', streak: '#7d7166', soot: '#2b2927', soot2: '#393633', soot3: '#1d1c1b', char: '#54524e',
};
// (steel under many coats of paint is smooth, with a faint grain to it: the worn and pitted scan is for what is small and knocked about)
{ const worn = ['steel', 'yel', 'rust', 'line', 'pipeB', 'pipeR', 'pipeG', 'pipeY', 'grate', 'plate', 'rail', 'black']; P.made({ paint: worn.map((k) => C[k]), enamel: Object.keys(C).filter((k) => !worn.includes(k)).map((k) => C[k]) }); }

// ---------------- plating ----------------
// a convex outline cut by the line from a to b: what lies left of it, and what lies right
const cut = (q, a, b) => {
  const L = [], O = [], side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  q.forEach((p, i) => { const r = q[(i + 1) % q.length], u = side(p), v = side(r); if (u >= -1e-9) L.push(p); if (u <= 1e-9) O.push(p); if ((u > 1e-9 && v < -1e-9) || (u < -1e-9 && v > 1e-9)) { const k = u / (u - v), m = [p[0] + (r[0] - p[0]) * k, p[1] + (r[1] - p[1]) * k]; L.push(m); O.push(m); } });
  return [L.length > 2 ? L : null, O.length > 2 ? O : null];
};
const ccw = (q) => (q.reduce((s, p, i) => { const r = q[(i + 1) % q.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0) < 0 ? q.slice().reverse() : q);
// Triangles, each cut along the edges of the coats of paint that cross it: so an edge is as sharp from a hand's breadth as from the shore.
export class Plates {
  constructor() { this.m = new Map(); }
  // uv: where its corners lie in the side view the paint is drawn on; p, n: the corners themselves and which way they look; hole: outlines left out
  tri(uv, p, n, base, camo = [], hole = null) {
    const D = (uv[1][0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (uv[2][0] - uv[0][0]) * (uv[1][1] - uv[0][1]); if (Math.abs(D) < 1e-7) return;
    let list = [[ccw(uv), base]]; const span = (q) => [0, 1].flatMap((i) => [Math.min(...q.map((s) => s[i])), Math.max(...q.map((s) => s[i]))]);
    for (const [c, poly] of hole ? [...camo, [null, hole]] : camo) {
      const Q = ccw(poly), next = [], B = span(Q);
      for (const [q, was] of list) { const D2 = span(q); if (D2[0] >= B[1] || D2[1] <= B[0] || D2[2] >= B[3] || D2[3] <= B[2]) { next.push([q, was]); continue; } let left = q; for (let i = 0; i < Q.length && left; i++) { const [a, b] = cut(left, Q[i], Q[(i + 1) % Q.length]); if (b && a) next.push([b, was]); else if (!a) { next.push([left, was]); left = null; break; } left = a; } if (left && c) next.push([left, c]); }
      list = next;
    }
    for (const [q, c] of list) {
      let e = this.m.get(c); if (!e) this.m.set(c, (e = { p: [], n: [] }));
      const at = q.map((s) => { const v = ((s[0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (uv[2][0] - uv[0][0]) * (s[1] - uv[0][1])) / D, w = ((uv[1][0] - uv[0][0]) * (s[1] - uv[0][1]) - (s[0] - uv[0][0]) * (uv[1][1] - uv[0][1])) / D, u = 1 - v - w, mix = (k) => [0, 1, 2].map((i) => k[0][i] * u + k[1][i] * v + k[2][i] * w); return [mix(p), mix(n)]; });
      const flip = (() => { const [a, b, d] = [at[0][0], at[1][0], at[2][0]], x = [b[1] - a[1], b[2] - a[2], b[0] - a[0]], y = [d[1] - a[1], d[2] - a[2], d[0] - a[0]], f = [x[0] * y[1] - x[1] * y[0], x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2]], m = at[0][1]; return f[0] * m[0] + f[1] * m[1] + f[2] * m[2] < 0; })();
      for (let i = 1; i + 1 < at.length; i++) for (const k of flip ? [0, i + 1, i] : [0, i, i + 1]) { e.p.push(...at[k][0]); e.n.push(...at[k][1]); }
    }
  }
  quad(uv, p, n, base, camo, hole) { this.tri([uv[0], uv[1], uv[2]], [p[0], p[1], p[2]], [n[0], n[1], n[2]], base, camo, hole); this.tri([uv[0], uv[2], uv[3]], [p[0], p[2], p[3]], [n[0], n[2], n[3]], base, camo, hole); }
  // one flat face: its corners, in order round it, and where they lie in the side view
  flat(uv, p, base, camo, hole, toward = null) { const a = V(...p[0]), n = V(...p[1]).sub(a).cross(V(...p[2]).sub(a)).normalize(); if (toward && n.dot(V(...toward)) < 0) n.negate(); const m = n.toArray(); this.quad(uv, p, [m, m, m, m], base, camo, hole); }
  into(g) { for (const [c, e] of this.m) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(e.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(e.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(e.p.length / 3 * 2), 2)); g.add(new THREE.Mesh(q, P.paint(c))); } return g; }
}
// The coats of paint, seen from the side (z, y over the sea): long splinters of two greys and a near black. The two sides differ, as they do.
const Y = SEA, S = (c, ...q) => [C[c], q.map(([z, y]) => [z, y + Y])];
export const CAMO = {
  1: [S('mid', [-70, -1], [-47, -1], [-36, 9], [-62, 11]), S('dark', [-47, -1], [-33, -1], [-41, 9.4], [-46, 9.4]), S('mid', [-30, 22], [-12, 22], [-20, 6], [-27, 3]), S('dark', [-22, 22], [-15, 22], [3, 4], [-6, 2]), S('mid', [-4, -1], [15, -1], [6, 12], [0, 13]), S('dark', [14, 17.5], [25, 17.5], [25, 9], [21, 6]), S('mid', [22, -1], [48, -1], [40, 9.5], [29, 9.5]), S('dark', [47, -1], [56, -1], [66, 9.5], [57, 9.5]), S('mid', [-52, 9.5], [-49, 9.5], [-57, 4], [-60, 5]), S('dark', [5, 17.5], [9, 17.5], [13, 11], [11.4, 10])],
  '-1': [S('dark', [-70, 2], [-55, -1], [-49, 9.4], [-56, 9.4]), S('mid', [-52, -1], [-35, -1], [-26, 9], [-45, 9.4]), S('dark', [-34, -1], [-24, -1], [-20, 13], [-29, 17]), S('mid', [-19, 22], [-6, 22], [4, 8], [-9, 2]), S('dark', [2, -1], [12, -1], [5, 17.5], [-1, 17.5]), S('mid', [13, 17.5], [25, 17.5], [25, 3], [15, -1]), S('dark', [24, 9.5], [33, 9.5], [42, -1], [35, -1]), S('mid', [44, 9.5], [66, 9.5], [66, 3], [52, -1]), S('dark', [15, 17.5], [18, 17.5], [21, 9], [16.5, 10])],
};
// (where the water runs from her scuppers, rust has run with it; the paint itself is cut to it, nothing is laid over it)
export const SCUPPERS = [-24, -20, -9, 28, 36, 44, 52], RUNS = SCUPPERS.map((z) => [C.streak, [[z - 0.07, MAIN - 0.5], [z + 0.07, MAIN - 0.5], [z + 0.03, MAIN - 2.0 - (z & 3) * 0.5], [z - 0.02, MAIN - 2.0 - (z & 3) * 0.5]]]);
const LOWER = [[C.band, [[-80, -9], [80, -9], [80, Y + 2.7], [-20, Y + 2.5], [-80, Y + 3.2]]], [C.red, [[-80, -9], [80, -9], [80, Y + 0.34], [-80, Y + 0.34]]]];
// her hull from z0 to z1. fine: as it is seen from close by; else from half a mile
export function hull(z0, z1, fine) {
  const Q = new Plates(), rows = fine ? [KEEL, KEEL + 0.8, KEEL + 1.7, KEEL + 2.6, Y + 0.34, Y + 2.7, Y + 5.6, MAIN] : [KEEL + 2.6, Y + 0.34, MAIN], from = -16, L = [];
  if (z1 > from) { const a = Math.max(z0, from), n = fine ? Math.ceil((z1 - a) / 7) : 2; for (let i = 0; i < n; i++) L.push([a + (z1 - a) * i / n, a + (z1 - a) * (i + 1) / n, 0]); }
  if (z0 < from) { const n = fine ? 22 : 6; for (let i = 0; i < n; i++) L.push([i / n, (i + 1) / n, 1]); }
  const at = (v, y, bow, s) => { const z = bow ? from + (stemAt(y) - from) * v : v; return [s * wide(z, y), y, z]; };
  const look = (v, y, bow, s) => { const e = 0.02, d = bow ? 0.004 : 0.2, v0 = bow ? Math.max(0, v - d) : v, v1 = bow ? Math.min(1, v + d) : v + d, a = V(...at(v0, y, bow, s)), b = V(...at(v1, y, bow, s)), c = V(...at(v, Math.max(KEEL, y - e * 4), bow, s)), f = V(...at(v, Math.min(MAIN, y + e * 4), bow, s)), n = b.sub(a).cross(f.sub(c)).normalize(); if (n.x * s < 0) n.negate(); return n.toArray(); };
  for (const s of [-1, 1]) for (const [a, b, bow] of L) for (let j = 0; j + 1 < rows.length; j++) {
    const k = [[a, rows[j]], [b, rows[j]], [b, rows[j + 1]], [a, rows[j + 1]]], p = k.map(([v, y]) => at(v, y, bow, s)), n = k.map(([v, y]) => look(v, y, bow, s)); Q.quad(p.map((q) => [q[2], q[1]]), p, n, C.pale, [...CAMO[s], ...RUNS, ...LOWER]);
  }
  if (fine) for (const [a, b, bow] of L) { const p = [at(a, KEEL, bow, -1), at(b, KEEL, bow, -1), at(b, KEEL, bow, 1), at(a, KEEL, bow, 1)], d = [0, -1, 0]; Q.quad([[0, 0], [1, 0], [1, 1], [0, 1]], p, [d, d, d, d], C.red); }
  if (z1 >= STERN) for (let j = 0; j + 1 < rows.length; j++) { const a = rows[j], b = rows[j + 1], w = wide(STERN, a), v = wide(STERN, b), d = [0, 0, 1]; Q.quad([[-w, a], [w, a], [v, b], [-v, b]], [[-w, a, STERN], [w, a, STERN], [v, b, STERN], [-v, b, STERN]], [d, d, d, d], C.pale, [[C.mid, [[-14, 0], [-2, 0], [-7, 10], [-14, 10]]], [C.dark, [[4, 0], [10, 0], [14, 7], [9, 10], [7, 10]]], ...LOWER]); }
  return Q.into(grp());
}
// The block of decks above: its sides run up flush from the hull and lean in, its front is three great facets.
export const sideAt = (y) => 13 - (y - MAIN) * 0.175, frontAt = (y) => -31 + (y - MAIN) * 0.5, flatAt = (y) => 7 - (y - MAIN) * 0.1, cornerAt = (y) => -24 + (y - MAIN) * 0.3125;
export function tower(z0, z1, fine, aft) { // aft: how high the opening in its after face is (the hangar's), half its width
  const Q = new Plates(), rows = [MAIN, OPS, ROOF];
  for (let j = 0; j < 2; j++) { const a = rows[j], b = rows[j + 1];
    for (const s of [-1, 1]) {
      const lo = Math.max(z0, cornerAt(a)), hi = Math.max(z0, cornerAt(b)); Q.flat([[lo, a], [z1, a], [z1, b], [hi, b]], [[s * sideAt(a), a, lo], [s * sideAt(a), a, z1], [s * sideAt(b), b, z1], [s * sideAt(b), b, hi]], C.pale, CAMO[s], null, [s, 0, 0]);
      if (z0 < -24) Q.flat([[-36, a], [cornerAt(a), a], [cornerAt(b), b], [-34, b]], [[s * flatAt(a), a, frontAt(a)], [s * sideAt(a), a, cornerAt(a)], [s * sideAt(b), b, cornerAt(b)], [s * flatAt(b), b, frontAt(b)]], C.pale, CAMO[s], null, [s, 0, -1]);
    }
    if (z0 < -24) Q.flat([[-flatAt(a), a], [flatAt(a), a], [flatAt(b), b], [-flatAt(b), b]], [[-flatAt(a), a, frontAt(a)], [flatAt(a), a, frontAt(a)], [flatAt(b), b, frontAt(b)], [-flatAt(b), b, frontAt(b)]], C.pale, [[C.mid, [[-8, MAIN - 1], [-1, MAIN - 1], [3, ROOF + 1], [-4, ROOF + 1]]], [C.dark, [[4, MAIN - 1], [8, MAIN - 1], [8, ROOF - 2], [6, ROOF - 1]]]], fine ? [[-0.86, MAIN - 1], [0.86, MAIN - 1], [0.86, MAIN + 2.2], [-0.86, MAIN + 2.2]] : null, [0, 0.4, -1]);
    if (aft) { const h = [[-aft[1], MAIN - 1], [aft[1], MAIN - 1], [aft[1], MAIN + aft[0]], [-aft[1], MAIN + aft[0]]]; Q.flat([[-sideAt(a), a], [sideAt(a), a], [sideAt(b), b], [-sideAt(b), b]], [[-sideAt(a), a, z1], [sideAt(a), a, z1], [sideAt(b), b, z1], [-sideAt(b), b, z1]], C.pale, [[C.mid, [[-14, MAIN - 1], [-6, MAIN - 1], [-2, ROOF + 1], [-14, ROOF + 1]]], [C.dark, [[7, MAIN - 1], [14, MAIN - 1], [14, ROOF - 3], [9, ROOF + 1], [5, ROOF + 1]]]], h, [0, 0, 1]); }
  }
  return Q.into(grp());
}

// ---------------- on deck ----------------
// a rail of three wires on posts, from a to b, both [x, z]; the posts stand every two metres
export function wires(g, a, b, y, h = 1.05) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2)); for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; R.rod(g, C.rail, 0.022, [x, y, z], [x, y + h, z], 6, false); } strands(g, a, b, y, h); }
export function strands(g, a, b, y, h = 1.05) { for (const [k, r] of [[h, 0.02], [h * 0.68, 0.009], [h * 0.36, 0.009]]) R.rod(g, C.rail, r, [a[0], y + k, a[1]], [b[0], y + k, b[1]], 5); }
// The gun on the foredeck, a 57 mm in its flat-sided shield (as the Mk 110's): widest at the waist, the front laid far back, corners cut off; up
// the middle of the front a slot with the round cradle in it, which the barrel comes out of and turns up and down with; on a turning ring
export function gun() {
  const g = grp(), Q = new Plates(), U = [[0, 0], [1, 0], [1, 1], [0, 1]], ring = (y, w, f, b, c) => [[-w, y, -f + c], [-w + c * 0.8, y, -f], [w - c * 0.8, y, -f], [w, y, -f + c], [w, y, b - c], [w - c * 0.8, y, b], [-w + c * 0.8, y, b], [-w, y, b - c]];
  const A = ring(0.44, 1.3, 1.6, 1.75, 0.5), B = ring(1.12, 1.66, 1.95, 2.1, 0.62), T = ring(2.62, 0.98, 0.98, 1.42, 0.4);
  for (const [a, b, up] of [[A, B, 0], [B, T, 1]]) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; Q.flat(U, [a[i], a[j], b[j], b[i]], up ? (i % 2 ? C.gun : C.mid) : C.gun, [], null, [(a[i][0] + a[j][0]) / 2, 0, (a[i][2] + a[j][2]) / 2]); }
  for (const q of [[1, 2, 3, 0], [0, 3, 4, 7], [7, 4, 5, 6]]) { Q.flat(U, q.map((i) => T[i]), C.mid, [], null, [0, 1, 0]); Q.flat(U, q.map((i) => A[i]), C.dark, [], null, [0, -1, 0]); } Q.into(g);
  // the ring it turns on, bolted down
  P.cyl(g, C.dark, 1.5, 1.5, 0.08, 0, 0.04, 0, 0, 0, 0, 40); P.cyl(g, C.gun, 1.16, 1.2, 0.4, 0, 0.26, 0, 0, 0, 0, 40); for (let i = 0; i < 20; i++) { const a = i * N / 10; P.cyl(g, C.steel, 0.03, 0.03, 0.03, Math.cos(a) * 1.38, 0.095, Math.sin(a) * 1.38, 0, 0, 0, 6); }
  // the slot and the cradle in it, the barrel: all about one axle
  const m = grp(); m.position.set(0, 1.55, -0.6); m.rotation.x = 0.05; g.add(m); P.cyl(m, C.black, 1.07, 1.07, 0.58, 0, 0, 0, 0, 0, N / 2, 40); P.cyl(m, C.gun, 1.11, 1.11, 0.42, 0, 0, 0, 0, 0, N / 2, 40);
  const along = (c, r0, r1, z0, z1, n = 20) => P.cyl(m, c, r0, r1, z1 - z0, 0, 0, -(z0 + z1) / 2, N / 2, 0, 0, n); // (r0 nearer the shield)
  along(C.dark, 0.2, 0.2, 0.95, 1.2); along(C.gun, 0.165, 0.135, 1.2, 1.95); along(C.dark, 0.145, 0.145, 1.95, 2.02); along(C.gun, 0.1, 0.07, 2.02, 4.85); along(C.dark, 0.092, 0.092, 4.85, 5.1); along(C.gun, 0.08, 0.08, 5.1, 5.16); along(C.black, 0.045, 0.045, 5.155, 5.165, 14);
  // on its flat sides: a door in each, its frame, hinges and handle; the louvres behind; a hatch and lifting eyes on top
  const lean = Math.atan2(0.68, 1.5), on = (s, y, z) => { const q = grp(); q.position.set(s * (1.66 - (y - 1.12) * 0.68 / 1.5), y, z); q.rotation.z = s * lean; g.add(q); return q; };
  for (const s of [-1, 1]) { const q = on(s, 1.8, 0.35); P.box(q, C.dark, 0.02, 0.98, 0.74, 0, 0, 0); P.box(q, C.gun, 0.05, 0.92, 0.68, 0, 0, 0); for (const y of [-0.3, 0.3]) P.box(q, C.dark, 0.075, 0.1, 0.07, 0, y, 0.36); P.box(q, C.steel, 0.085, 0.16, 0.035, 0, 0, -0.26); for (const z of [-0.55, 0.75]) P.cyl(g, C.dark, 0.035, 0.035, 0.09, s * 0.8, 2.65, z, 0, 0, 0, 8); }
  { const q = grp(), k = Math.atan2(0.68, 1.5); q.position.set(0, 1.85, 2.1 - 0.73 * 0.68 / 1.5); q.rotation.x = -k; g.add(q); P.box(q, C.dark, 1.0, 0.72, 0.03, 0, 0, 0); for (let i = 0; i < 6; i++) P.box(q, C.gun, 0.9, 0.05, 0.07, 0, -0.27 + i * 0.108, 0.01, 0.5); }
  P.box(g, C.dark, 0.66, 0.05, 0.62, 0.35, 2.635, 0.75); P.box(g, C.gun, 0.6, 0.08, 0.56, 0.35, 2.64, 0.75); P.box(g, C.steel, 0.16, 0.05, 0.03, 0.35, 2.7, 0.55);
  return g;
}
// a close-in gun on a pedestal: the drum of its radar over six barrels
export function closeIn() {
  const g = grp(); P.cyl(g, C.dark, 0.95, 1.05, 0.5, 0, 0.25, 0, 0, 0, 0, 24); P.box(g, C.gun, 1.3, 0.35, 1.5, 0, 0.67, 0.05); for (const s of [-1, 1]) { P.box(g, C.gun, 0.2, 1.4, 0.95, s * 0.62, 1.45, 0.05); P.box(g, C.mid, 0.05, 0.9, 0.6, s * 0.74, 1.4, 0.05); }
  P.cyl(g, C.white, 0.46, 0.5, 1.35, 0, 2.55, 0.12, 0, 0, 0, 24); K.add(g, new THREE.SphereGeometry(0.46, 24, 8, 0, N * 2, 0, N / 2), C.white, 0, 3.22, 0.12); P.cyl(g, C.gun, 0.34, 0.34, 0.7, 0, 1.55, 0.15, N / 2, 0, 0, 20); P.cyl(g, C.dark, 0.5, 0.5, 0.62, 0, 1.2, 0.45, 0, 0, N / 2, 20);
  for (let i = 0; i < 6; i++) { const a = i * N / 3; P.cyl(g, C.black, 0.026, 0.026, 1.5, Math.cos(a) * 0.085, 1.55 + Math.sin(a) * 0.085, -0.9, N / 2, 0, 0, 8); } for (const z of [-0.35, -0.95, -1.5]) P.cyl(g, C.dark, 0.13, 0.13, 0.05, 0, 1.55, z, N / 2, 0, 0, 16); return g;
}
export function radome(r, c = C.dome) { const g = grp(); P.cyl(g, C.gun, r * 0.55, r * 0.7, r * 0.75, 0, r * 0.375, 0, 0, 0, 0, 20); P.cyl(g, C.dark, r * 0.86, r * 0.6, 0.12, 0, r * 0.78, 0, 0, 0, 0, 24); K.add(g, new THREE.SphereGeometry(r, 26, 16), c, 0, r * 1.45, 0); P.cyl(g, C.mid, r * 1.004, r * 1.004, 0.03, 0, r * 1.45, 0, 0, 0, 0, 30); return g; }
// The mast: a tapering four-sided tower, a yard with its aerials, two radars and whips over it
export function mast(h = 14) {
  const g = grp(), Q = new Plates(), w = [1.5, 1.25, 0.75, 0.5], y = [0, h * 0.34, h * 0.72, h * 0.86], sq = (i) => [[-w[i], y[i], -w[i]], [w[i], y[i], -w[i]], [w[i], y[i], w[i]], [-w[i], y[i], w[i]]];
  for (let i = 0; i < 3; i++) { const a = sq(i), b = sq(i + 1); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; Q.flat([[0, 0], [1, 0], [1, 1], [0, 1]], [a[k], a[j], b[j], b[k]], (i + k) % 3 ? C.pale : C.mid, i ? [] : [[C.dark, k % 2 ? [[0, 0], [0.5, 0], [0, 0.7]] : [[1, 1], [0.3, 1], [1, 0.4]]]], null, [a[k][0] + a[j][0], 0, a[k][2] + a[j][2]]); } } Q.into(g);
  P.cyl(g, C.steel, 0.09, 0.16, h * 0.42, 0, h * 1.02, 0, 0, 0, 0, 10); P.box(g, C.gun, 2.6, 0.12, 2.4, 0, y[1] + 0.02, -0.4); P.box(g, C.gun, 9.4, 0.14, 0.26, 0, y[2] + 0.1, 0); P.box(g, C.gun, 5.4, 0.12, 0.2, 0, y[3] + 0.5, 0); for (const s of [-1, 1]) { R.rod(g, C.gun, 0.05, [s * 0.7, y[2] - 1.5, 0], [s * 3.2, y[2] + 0.05, 0], 6); for (const [x, l] of [[4.6, 2.6], [3.5, 1.7], [2.3, 2.1]]) { R.rod(g, C.white, 0.022, [s * x, y[2] + 0.17, 0], [s * x, y[2] + 0.17 + l, 0], 6); P.cyl(g, C.dark, 0.05, 0.06, 0.2, s * x, y[2] + 0.22, 0, 0, 0, 0, 8); } for (const x of [4.2, 2.9]) { R.rod(g, C.white, 0.03, [s * x, y[2] - 1.0, 0], [s * x, y[2] + 0.04, 0], 6); } P.cyl(g, C.white, 0.2, 0.2, 0.34, s * 2.55, y[3] + 0.72, 0, 0, 0, 0, 14); K.add(g, new THREE.SphereGeometry(0.2, 14, 6, 0, N * 2, 0, N / 2), C.white, s * 2.55, y[3] + 0.89, 0); }
  // the search radar on its shelf, a bar turning radar over it, the wind vanes, lamps
  P.cyl(g, C.dark, 0.22, 0.26, 0.6, 0, y[1] + 0.38, -1.15, 0, 0, 0, 14); K.add(g, new THREE.SphereGeometry(1.5, 22, 8, N * 0.5 - 0.95, 1.9, N / 2 - 0.42, 0.84), C.steel, 0, y[1] + 1.3, -2.4, 0, N); P.box(g, C.steel, 2.3, 0.08, 0.08, 0, y[1] + 0.85, -1.05); P.box(g, C.white, 2.5, 0.16, 0.2, 0, y[3] + 1.0, 0.0, 0, 0.6); P.cyl(g, C.dark, 0.16, 0.2, 0.3, 0, y[3] + 0.78, 0, 0, 0, 0, 12);
  for (const s of [-1, 1]) { R.rod(g, C.white, 0.018, [s * 0.5, h * 1.0, 0], [s * 0.5, h * 1.36, 0], 5); } for (let k = 0; k < Math.floor(y[2] / 0.4); k++) P.box(g, C.rail, 0.42, 0.03, 0.03, 0, 0.4 + k * 0.4, 1.56 - (0.4 + k * 0.4) / y[2] * 0.78); for (const u of [0.2, 0.55]) P.cyl(g, C.red, 0.07, 0.07, 0.14, 0, h * 0.86 + u * 5, 0.16, 0, 0, 0, 10);
  return g;
}
// the funnels: one squat block, louvres in its sides, four uptakes leaning aft out of its top
export function funnel() {
  const g = grp(), Q = new Plates(), lo = [[-3.4, 0, -3.1], [3.4, 0, -3.1], [3.4, 0, 3.1], [-3.4, 0, 3.1]], hi = [[-2.7, 3.6, -2.1], [2.7, 3.6, -2.1], [2.7, 3.6, 2.9], [-2.7, 3.6, 2.9]]; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; Q.flat([[0, 0], [1, 0], [1, 1], [0, 1]], [lo[k], lo[j], hi[j], hi[k]], k % 2 ? C.pale : C.mid, [[C.dark, k % 2 ? [[0.55, 0], [1, 0], [1, 1], [0.8, 1]] : [[0, 0.2], [0.35, 1], [0, 1]]]], null, [lo[k][0] + lo[j][0], 0, lo[k][2] + lo[j][2]]); } Q.flat([[0, 0], [1, 0], [1, 1], [0, 1]], hi, C.black, [], null, [0, 1, 0]); Q.into(g);
  for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) P.box(g, C.black, 0.06, 0.1, 2.6, s * (3.28 - (0.7 + i * 0.26) * 0.195), 0.7 + i * 0.26, 0.1, 0, 0, s * 0.19); for (const z of [-0.9, 1.4]) { P.cyl(g, C.dark, 0.62, 0.66, 1.3, s * 1.35, 4.05, z, 0.28, 0, 0, 22); P.cyl(g, C.black, 0.56, 0.56, 0.05, s * 1.35, 4.68, z + 0.18, 0.28, 0, 0, 22); P.cyl(g, C.rust, 0.665, 0.665, 0.12, s * 1.35, 4.55, z + 0.145, 0.28, 0, 0, 22); } }
  R.rod(g, C.rail, 0.02, [-2.6, 4.5, -2.0], [2.6, 4.5, -2.0], 6); for (const x of [-2.6, 0, 2.6]) R.rod(g, C.rail, 0.02, [x, 3.6, -2.0], [x, 4.5, -2.0], 6); return g;
}
// ground tackle: a windlass with its chain, a bollard pair, a capstan
export function windlass() { const g = grp(); P.box(g, C.dark, 2.2, 0.12, 1.5, 0, 0.06, 0); for (const s of [-1, 1]) { P.box(g, C.gun, 0.22, 0.95, 0.9, s * 0.95, 0.55, 0); P.cyl(g, C.steel, 0.4, 0.4, 0.34, s * 0.55, 0.7, 0, 0, 0, N / 2, 18); for (const o of [-0.17, 0.17]) P.cyl(g, C.dark, 0.5, 0.5, 0.05, s * 0.55 + o, 0.7, 0, 0, 0, N / 2, 20); } P.cyl(g, C.steel, 0.14, 0.14, 2.2, 0, 0.7, 0, 0, 0, N / 2, 12); P.box(g, C.gun, 0.7, 0.62, 0.8, 0, 0.45, 0.75); P.cyl(g, C.pipeB, 0.24, 0.24, 0.6, 0, 0.95, 0.8, 0, 0, N / 2, 16); return g; }
export const capstan = () => { const g = grp(); P.cyl(g, C.dark, 0.55, 0.6, 0.14, 0, 0.07, 0, 0, 0, 0, 22); K.add(g, new THREE.LatheGeometry([[0.42, 0.14], [0.3, 0.3], [0.27, 0.55], [0.36, 0.8], [0.4, 0.84], [0, 0.88]].map(([a, b]) => new THREE.Vector2(a, b)), 22), C.steel); for (let i = 0; i < 6; i++) P.box(g, C.steel, 0.04, 0.46, 0.1, Math.cos(i * N / 3) * 0.31, 0.5, Math.sin(i * N / 3) * 0.31, 0, -i * N / 3); return g; };
// a chain of links from a to b, every other link turned across
export function chain(g, a, b, r = 0.13, c = C.dark) { const A = V(...a), B = V(...b), l = A.distanceTo(B), n = Math.max(2, Math.round(l / (r * 2.6))), d = B.clone().sub(A).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), t = new THREE.Quaternion(); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.3, 5, 10).scale(0.72, 1.18, 1), P.paint(c)); m.position.lerpVectors(A, B, (i + 0.5) / n); m.quaternion.copy(q).multiply(t.setFromAxisAngle(V(0, 1, 0), i % 2 ? N / 2 : 0)); g.add(m); } }
// a stockless anchor, stowed: its flukes up against the hull (which is at -z)
export function anchor() { const g = grp(); P.box(g, C.dark, 0.2, 2.0, 0.2, 0, -0.9, 0.12); P.box(g, C.dark, 1.5, 0.4, 0.42, 0, -1.95, 0.14); for (const s of [-1, 1]) { const m = P.box(g, C.dark, 0.24, 1.25, 0.16, s * 0.62, -1.4, 0.26, 0.1, 0, s * -0.12); m.scale.x = 1; } K.add(g, new THREE.TorusGeometry(0.16, 0.045, 6, 14), C.dark, 0, 0.12, 0.14); return g; }
// a life raft in its drum on a cradle, ready to roll over the side
export function raft() { const g = grp(); for (const s of [-0.5, 0.5]) { P.box(g, C.rail, 0.06, 0.4, 0.9, s, 0.2, 0); } P.cyl(g, C.white, 0.36, 0.36, 1.5, 0, 0.72, 0, 0, 0, N / 2, 22); for (const s of [-1, 1]) { K.add(g, new THREE.SphereGeometry(0.36, 22, 8, 0, N * 2, 0, N / 2).scale(1, 0.35, 1).rotateZ(-s * N / 2), C.white, s * 0.75, 0.72, 0); P.cyl(g, C.dark, 0.366, 0.366, 0.05, s * 0.4, 0.72, 0, 0, 0, N / 2, 22); } P.cyl(g, C.mid, 0.368, 0.368, 0.06, 0, 0.72, 0, 0, 0, N / 2, 22); return g; }
export const ventilator = (h = 1.1) => { const g = grp(); P.cyl(g, C.pale, 0.24, 0.26, h, 0, h / 2, 0, 0, 0, 0, 16); K.add(g, new THREE.SphereGeometry(0.42, 18, 7, 0, N * 2, 0, N / 2).scale(1, 0.62, 1), C.pale, 0, h, 0); P.cyl(g, C.black, 0.4, 0.4, 0.04, 0, h - 0.01, 0, 0, 0, 0, 18); return g; };
// staging against a side while she is painted: two tiers of planks in a frame of tubes; w along x
export function staging(w, h = 4) { const g = grp(), n = Math.round(w / 2.2); for (let i = 0; i <= n; i++) for (const z of [0, 1.1]) R.rod(g, C.steel, 0.03, [-w / 2 + i * w / n, 0, z], [-w / 2 + i * w / n, h, z], 7, false); for (const y of [1.9, 3.6]) if (y < h) { for (const z of [0, 1.1]) { R.rod(g, C.steel, 0.025, [-w / 2, y - 0.08, z], [w / 2, y - 0.08, z], 6); } R.rod(g, C.steel, 0.022, [-w / 2, y + 0.85, 1.1], [w / 2, y + 0.85, 1.1], 6); for (let k = 0; k < 4; k++) P.box(g, k % 2 ? COL.wood : '#7f6140', w + 0.3, 0.045, 0.24, 0, y - 0.03, 0.14 + k * 0.27); } for (let i = 0; i < n; i++) R.rod(g, C.steel, 0.022, [-w / 2 + i * w / n, 0.1, 1.13], [-w / 2 + (i + 1) * w / n, h - 0.3, 1.13], 6); return g; }
// a sheet of canvas pulled over something and lashed down, w by d by h: it hangs in folds between its corners
export function tarp(w, d, h, c = COL.canvas) { const pos = [], idx = [], m = 14, n = 10, at = (i, j) => { const u = i / m * 2 - 1, v = j / n * 2 - 1, e = Math.max(Math.abs(u) ** 5, Math.abs(v) ** 5), sag = 0.06 * Math.sin(u * 7 + v * 3) * (1 - e); return [u * (w / 2 + 0.16 * e), h * (1 - e * 0.93) + sag - 0.08 * Math.abs(Math.sin(u * 5)) * e, v * (d / 2 + 0.16 * e)]; }; for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) pos.push(...at(i, j)); for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i; idx.push(a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); const g = grp(); K.add(g, q, c); return g; }
// a steel drum of paint with its lid off, rollers across it
export function paintPots(c = C.white) { const g = grp(); for (const [x, z, k] of [[0, 0, 0], [0.5, 0.12, 1], [0.2, 0.46, 0]]) { P.cyl(g, C.steel, 0.17, 0.17, 0.36, x, 0.18, z, 0, 0, 0, 18); P.cyl(g, k ? C.steel : c, 0.155, 0.155, 0.012, x, 0.362, z, 0, 0, 0, 18); P.cyl(g, c, 0.172, 0.172, 0.05, x, 0.326, z, 0, 0, 0, 18); } R.rod(g, COL.wood, 0.014, [-0.2, 0.4, 0.05], [0.75, 0.42, -0.1], 6); P.cyl(g, c, 0.04, 0.04, 0.24, -0.22, 0.4, 0.05, 0, 0.6, N / 2, 10); return g; }

// ---------------- below ----------------
const rounded = (w, h, r) => { const s = new THREE.Shape(), a = -w / 2; s.moveTo(a + r, 0); s.lineTo(-a - r, 0); s.absarc(-a - r, r, r, -N / 2, 0); s.lineTo(-a, h - r); s.absarc(-a - r, h - r, r, 0, N / 2); s.lineTo(a + r, h); s.absarc(a + r, h - r, r, N / 2, N); s.lineTo(a, r); s.absarc(a + r, r, r, N, N * 1.5); return s; };
// A watertight door standing open, in a wall along x with the opening's middle at 0: the frame with its rounded corners filled in, and the leaf
// folded back flat against the wall on the +z side, its six dogs, its wheel. w, h: the opening; t: how thick the wall is; hand: which side it hangs on
// swing: how far short of the wall it stops (something stands in its way), in radians
export function hatchDoor(w, h, t = 0.12, hand = 1, leaf = true, swing = 0) {
  const g = grp(), W = w / 2 + 0.1, out = new THREE.Shape([[-W, 0], [W, 0], [W, h + 0.1], [-W, h + 0.1]].map((q) => new THREE.Vector2(...q))), SILL = 0.03, hole = rounded(w - 0.04, h - SILL - 0.02, 0.2).getPoints(6).map((q) => q.setY(q.y + SILL)); out.holes.push(new THREE.Path(hole.slice().reverse()));
  // (a low sill, no higher than a boot's sole)
  const B = 0.012, geo = new THREE.ExtrudeGeometry(out, { depth: t + 0.06 - B * 2, bevelEnabled: true, bevelThickness: B, bevelSize: B, bevelOffset: -B, bevelSegments: 1, curveSegments: 6 }); geo.translate(0, 0, -t / 2 - 0.03 + B); K.add(g, geo, C.frame);
  { const n = 9, l = (w - 0.5) / n; for (let i = 0; i < n; i++) P.box(g, i % 2 ? C.black : C.yel, l, 0.03, t + 0.02, -w / 2 + 0.25 + (i + 0.5) * l, SILL, 0); }
  if (leaf) { const q = grp(), L = new THREE.ExtrudeGeometry(rounded(w + 0.06, h - 0.02, 0.24), { depth: 0.045, bevelEnabled: false, curveSegments: 5 }); K.add(q, L, C.leaf, 0, 0.05, 0); K.add(q, new THREE.ExtrudeGeometry(rounded(w + 0.1, h + 0.02, 0.26), { depth: 0.02, bevelEnabled: false, curveSegments: 5 }), C.skirt, 0, 0.03, -0.006); for (const y of [0.4, 1.0, 1.58]) P.box(q, C.leaf2, w - 0.12, 0.07, 0.03, 0, y, 0.06); P.box(q, C.leaf2, 0.07, 1.4, 0.028, 0, 0.88, 0.058); K.add(q, new THREE.TorusGeometry(0.15, 0.014, 6, 20), C.pipeR, 0, 1.2, 0.13); for (const a of [0, N / 2]) P.box(q, C.pipeR, 0.28, 0.018, 0.018, 0, 1.2, 0.13, 0, 0, a); P.cyl(q, C.steel, 0.022, 0.022, 0.08, 0, 1.2, 0.09, N / 2, 0, 0, 8); for (const y of [0.35, 1.1, 1.85]) for (const s of [-1, 1]) P.box(q, C.steel, 0.16, 0.04, 0.03, s * (w / 2 - 0.05), y, 0.07, 0, 0, s * 0.5); P.cyl(q, C.steel, 0.115, 0.115, 0.07, 0, 1.84, 0.025, N / 2, 0, 0, 18); P.cyl(q, C.glass, 0.085, 0.085, 0.078, 0, 1.84, 0.025, N / 2, 0, 0, 18);
    const pin = grp(), px = hand * (w / 2 + 0.12); pin.position.set(px, 0, t / 2 + 0.05); pin.rotation.y = -hand * swing; q.position.set(hand * (w + 0.22) - px, 0, -0.015); pin.add(q); g.add(pin); for (const y of [0.4, 1.75]) P.box(g, C.steel, 0.2, 0.09, 0.07, hand * (w / 2 + 0.12), y, t / 2 + 0.05); }
  return g;
}
// The main engines: sixteen cylinders in two banks, 9.4 m long, each on its bed. open: the near bank stripped, its bores empty
export function diesel(open = false) {
  const g = grp(), L = 9.4, E = C.eng, E2 = C.eng2; P.box(g, C.dark, 2.0, 0.34, L + 0.6, 0, 0.17, 0); for (const s of [-1, 1]) { P.box(g, C.plate, 0.12, 0.5, L + 0.57, s * 0.955, 0.45, 0); }
  P.box(g, E2, 1.7, 0.75, L, 0, 0.72, 0); P.box(g, E, 1.45, 0.75, L - 0.1, 0, 1.4, 0); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const z = -L / 2 + 0.72 + i * 1.13; P.box(g, C.eng, 0.05, 0.46, 0.72, s * 0.86, 0.74, z); for (const [a, b] of [[-0.29, -0.18], [0.29, -0.18], [-0.29, 0.18], [0.29, 0.18]]) P.cyl(g, C.steel, 0.025, 0.025, 0.04, s * 0.895, 0.74 + b, z + a, 0, 0, N / 2, 6); }
  for (const s of [-1, 1]) { const bare = open && s > 0; for (let i = 0; i < 8; i++) { const z = -L / 2 + 0.72 + i * 1.13, q = grp(); q.position.set(s * 0.52, 1.72, z); q.rotation.z = -s * 0.42; P.box(q, E2, 0.78, 0.5, 1.02, 0, 0.2, 0); if (bare && i > 1 && i < 6) { P.cyl(q, C.black, 0.27, 0.27, 0.02, 0, 0.455, 0, 0, 0, 0, 22); K.add(q, new THREE.TorusGeometry(0.29, 0.02, 6, 24), C.steel, 0, 0.46, 0, N / 2); for (let k = 0; k < 6; k++) P.cyl(q, C.steel, 0.022, 0.022, 0.24, Math.cos(k * N / 3 + 0.5) * 0.36, 0.55, Math.sin(k * N / 3 + 0.5) * 0.4, 0, 0, 0, 6); } else { P.box(q, E, 0.72, 0.3, 0.92, 0, 0.6, 0); P.box(q, C.lag, 0.5, 0.16, 0.78, 0, 0.82, 0); for (const a of [-0.3, 0.3]) P.cyl(q, C.steel, 0.035, 0.035, 0.07, 0, 0.93, a, 0, 0, 0, 8); R.rod(q, C.steel, 0.02, [-s * 0.38, 0.55, 0.2], [-s * 0.38, 0.05, 0.2], 6); } g.add(q); } R.rod(g, C.pipeY, 0.05, [s * 0.93, 1.42, -L / 2 + 0.2], [s * 0.93, 1.42, L / 2 - 0.2], 8); R.rod(g, C.pipeG, 0.075, [s * 0.95, 1.2, -L / 2 + 0.1], [s * 0.95, 1.2, L / 2 - 0.1], 10); }
  // the hot side, between the banks, in its lagging; the blowers at the forward end; the flywheel aft; the panel
  R.rod(g, C.lag, 0.27, [0, 2.45, -L / 2 + 0.3], [0, 2.45, L / 2 - 0.5], 16, false); for (let i = 0; i < 8; i++) P.cyl(g, C.steel, 0.29, 0.29, 0.05, 0, 2.45, -L / 2 + 0.72 + i * 1.13, N / 2, 0, 0, 18); for (const s of [-1, 1]) { P.cyl(g, C.steel, 0.42, 0.42, 0.34, s * 0.5, 2.5, -L / 2 - 0.2, N / 2, 0, 0, 24); K.add(g, new THREE.TorusGeometry(0.38, 0.13, 10, 24), C.gun, s * 0.5, 2.5, -L / 2 + 0.02); P.cyl(g, C.black, 0.22, 0.3, 0.2, s * 0.5, 2.5, -L / 2 - 0.44, N / 2, 0, 0, 20); }
  P.cyl(g, C.dark, 0.85, 0.85, 0.2, 0, 1.05, L / 2 + 0.16, N / 2, 0, 0, 30); P.cyl(g, C.yel, 0.862, 0.862, 0.05, 0, 1.05, L / 2 + 0.16, N / 2, 0, 0, 30); P.box(g, C.gun, 0.1, 0.8, 1.1, -1.02, 1.95, L / 2 - 1.0); for (let i = 0; i < 6; i++) { P.cyl(g, C.black, 0.075, 0.075, 0.03, -1.08, 2.14 - (i > 2 ? 0.3 : 0), L / 2 - 1.3 + (i % 3) * 0.3, 0, 0, N / 2, 14); P.cyl(g, C.white, 0.062, 0.062, 0.032, -1.081, 2.14 - (i > 2 ? 0.3 : 0), L / 2 - 1.3 + (i % 3) * 0.3, 0, 0, N / 2, 14); }
  return g;
}
export function gearbox() { const g = grp(); P.box(g, C.dark, 2.4, 0.4, 2.2, 0, 0.2, 0); P.box(g, C.eng2, 2.2, 1.2, 1.9, 0, 1.0, 0); K.add(g, new THREE.CylinderGeometry(0.95, 0.95, 1.7, 28, 1, false, 0, N).rotateX(N / 2).rotateZ(N / 2), C.eng2, 0, 1.6, 0, 0, 0, N / 2); P.box(g, C.eng, 2.36, 0.1, 2.0, 0, 1.6, 0); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) P.cyl(g, C.steel, 0.04, 0.04, 0.16, s * 1.12, 1.62, -0.85 + i * 0.34, 0, 0, 0, 8); P.cyl(g, C.steel, 0.34, 0.34, 0.5, 0, 1.05, 1.15, N / 2, 0, 0, 20); P.box(g, C.gun, 0.6, 0.3, 0.5, 0.4, 2.55, 0.2); return g; }
export function genset() { const g = grp(); P.box(g, C.dark, 1.5, 0.22, 3.6, 0, 0.11, 0); P.box(g, C.eng2, 0.95, 1.05, 1.9, 0, 0.78, -0.7); P.box(g, C.eng, 0.62, 0.32, 1.8, 0, 1.46, -0.7); for (let i = 0; i < 6; i++) P.box(g, C.lag, 0.5, 0.12, 0.24, 0, 1.66, -1.45 + i * 0.3); P.cyl(g, C.pipeB, 0.55, 0.55, 1.35, 0, 0.9, 1.0, N / 2, 0, 0, 26); for (let i = 0; i < 18; i++) { const a = i / 18 * N * 2; P.box(g, C.pipeB, 0.03, 0.06, 1.2, Math.sin(a) * 0.57, 0.9 + Math.cos(a) * 0.57, 1.0, 0, 0, -a); } P.box(g, C.gun, 0.7, 0.5, 0.6, 0, 1.62, 1.05); R.rod(g, C.lag, 0.13, [0.42, 1.4, -1.5], [0.42, 1.4, 0.1], 12); return g; }
// a piston and its rod, drawn, on a stand; the chain hoist over the open engine
export function piston() { const g = grp(); for (const s of [-1, 1]) { P.box(g, C.line, 0.06, 0.6, 0.06, s * 0.35, 0.3, 0); P.box(g, C.line, 0.06, 0.06, 0.7, s * 0.35, 0.03, 0); } P.box(g, C.line, 0.76, 0.06, 0.3, 0, 0.6, 0); P.cyl(g, C.steel, 0.26, 0.26, 0.42, 0, 0.88, 0, 0, 0, 0, 26); for (const y of [0.98, 1.02, 1.06]) P.cyl(g, C.black, 0.263, 0.263, 0.012, 0, y, 0, 0, 0, 0, 26); P.box(g, C.gun, 0.12, 0.7, 0.07, 0.62, 0.36, 0.1, 0, 0, 0.12); K.add(g, new THREE.TorusGeometry(0.13, 0.04, 8, 18), C.gun, 0.57, 0.06, 0.1, N / 2); return g; }
export function hoist(g, x, y, z, low) { P.box(g, C.yel, 0.3, 0.34, 0.26, x, y - 0.35, z); P.cyl(g, C.steel, 0.12, 0.12, 0.34, x, y - 0.35, z, 0, 0, N / 2, 12); chain(g, [x, y - 0.5, z], [x, low + 0.18, z], 0.03, C.steel); K.add(g, new THREE.TorusGeometry(0.07, 0.022, 6, 14, N * 1.5), C.dark, x, low + 0.08, z); }

// ---------------- the plates on her doors ----------------
const PLATES = ['MAIN ENGINE ROOM', 'MISSION BAY', 'MAGAZINE', 'MESS DECK', 'GALLEY', 'SICK BAY', 'CREW BERTHING', 'READY ROOM', 'TO ENGINE ROOM', 'WARDROOM', 'ARMOURY', "SHIP'S OFFICE", 'DAMAGE CONTROL', 'OFFICERS', 'OFFICERS 2', 'WORKSHOP', 'OPERATIONS ROOM', 'COMMUNICATIONS', 'COMMANDING OFFICER', 'BRIEFING ROOM', 'ELECTRONICS', 'BRIDGE', 'HANGAR', 'NO SMOKING', 'HEARING PROTECTION', 'HEADS', '2 DECK', 'MAIN DECK', '01 DECK', '02 DECK', 'TO FORECASTLE', 'TO FLIGHT DECK'];
let sheet = null; export function plates() { if (sheet) return sheet; const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const x = c.getContext('2d'); arrows(x); PLATES.forEach((t, i) => { const a = (i % 4) * 256, b = Math.floor(i / 4) * 64, warn = i > 22 && i < 25, deck = i > 25 && i < 30; x.fillStyle = warn ? '#c79a2c' : deck ? '#7a2c25' : '#23424f'; x.fillRect(a, b, 256, 64); x.strokeStyle = warn ? '#1f2325' : '#d8dcd4'; x.lineWidth = 3; x.strokeRect(a + 5, b + 5, 246, 54); x.fillStyle = warn ? '#1f2325' : '#e6e9e1'; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 32; do x.font = `bold ${s}px Arial, Helvetica, sans-serif`; while (x.measureText(t).width > 224 && --s > 10); x.fillText(t, a + 128, b + 34); }); sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4; return sheet; }
export function plateGeo(t, w) { const i = PLATES.indexOf(t); if (i < 0) throw new Error('no plate: ' + t); const g = new THREE.PlaneGeometry(w, w / 4), uv = g.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (i % 4 + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / 10); return g; }
// Where the stairs are, with no word on it: an arrow up, an arrow down, or both, white on green
export const WAYS = ['both', 'up', 'down'];
const arrows = (x) => WAYS.forEach((k, i) => { const a = i * 256, b = 512; x.fillStyle = '#1f5a3d'; x.fillRect(a, b, 256, 128); x.strokeStyle = '#e6e9e1'; x.lineWidth = 5; x.strokeRect(a + 6, b + 6, 244, 116); x.fillStyle = '#eef0ea'; const one = (cx, s) => { x.beginPath(); for (const [u, v] of [[0, -46], [40, -4], [16, -4], [16, 44], [-16, 44], [-16, -4], [-40, -4]]) x.lineTo(a + cx + u, b + 64 + v * s); x.closePath(); x.fill(); }; if (k === 'both') { one(76, 1); one(180, -1); } else one(128, k === 'up' ? 1 : -1); });
export function wayGeo(k, w) { const i = WAYS.indexOf(k), g = new THREE.PlaneGeometry(w, w / 2), uv = g.attributes.uv; for (let q = 0; q < 4; q++) uv.setXY(q, (i + uv.getX(q)) / 4, 0.2 * uv.getY(q)); return g; }
// her name and number, in letters on the plating itself
export function lettering(t, w, h, c = '#d3d6d0', bg = null) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const x = cv.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, 512, cv.height); } let s = cv.height * 0.95; do x.font = `bold ${s}px Arial, Helvetica, sans-serif`; while (x.measureText(t).width > 500 && --s > 8); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = s * 0.05; x.strokeStyle = 'rgba(30,34,36,0.9)'; x.strokeText(t, 256, cv.height * 0.54); x.fillStyle = c; x.fillText(t, 256, cv.height * 0.54); const m = new THREE.CanvasTexture(cv); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: m, transparent: !bg, alphaTest: bg ? 0 : 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); }
