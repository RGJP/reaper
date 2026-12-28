// Round the rim of Redwater Copper Mine: the shed where the trucks are mended, the geologist's cores, the diesel, how the men live, what the store is loaded with.
// (all of it out past the way the guards walk, 70 m from the middle; positions in the pit's own metres, the ground at 0)
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import * as R from './rigparts.js';
import { Q, sack } from './pitparts.js';
import { put1, soft, tube } from './pitworks.js';

const { COL } = P, N = Math.PI, grp = () => new THREE.Group(), { rod } = R;
P.made({ canvas: ['#6f7a80', '#a39f93', '#5c4238'], paint: ['#4d5a52'] });

// ---- the repair shed: posts, a roof falling to the back, tin on three sides, open towards the pit (+z). 10 x 6 m ----
export const SHED = { w: 10, d: 6, front: 4.1, back: 3.4 };
export function shed() {
  const g = grp(), { w, d, front, back } = SHED, fall = Math.atan2(front - back, d), slope = Math.hypot(d + 0.9, front - back) + 0.05;
  P.box(g, COL.concrete, w + 0.3, 0.16, d + 0.3, 0, 0.0, 0);
  for (let i = 0; i <= 3; i++) { const x = -w / 2 + 0.1 + i * (w - 0.2) / 3; for (const [z, h] of [[d / 2 - 0.1, front], [-d / 2 + 0.1, back]]) { P.box(g, Q.frame, 0.14, h, 0.14, x, h / 2, z); P.box(g, Q.steel, 0.3, 0.02, 0.3, x, 0.09, z); } P.box(g, Q.frame, 0.1, 0.2, d + 0.7, x, (front + back) / 2 + 0.02, 0, -fall); rod(g, Q.frame, 0.035, [x, front - 0.9, d / 2 - 0.1], [x, front - 0.2, d / 2 - 1.0]); }
  for (let i = 0; i < 5; i++) { const t = (i + 0.5) / 5, z = d / 2 - t * d; P.box(g, Q.frame, w + 0.2, 0.07, 0.06, 0, front + 0.15 - t * (front - back), z, -fall); }
  P.box(g, Q.tin, w + 0.7, 0.05, slope, 0, (front + back) / 2 + 0.21, 0, -fall); P.box(g, Q.frame, w + 0.7, 0.14, 0.04, 0, front + 0.2, d / 2 + 0.43);
  P.box(g, Q.tin, w, back - 0.25, 0.05, 0, (back + 0.25) / 2, -d / 2 + 0.02); for (const s of [-1, 1]) { const q = new THREE.Shape(); q.moveTo(-d / 2, 0.25); q.lineTo(d / 2 - 1.7, 0.25); q.lineTo(d / 2 - 1.7, back + (front - back) * (d - 1.7) / d - 0.02); q.lineTo(-d / 2, back - 0.02); const e = new THREE.ExtrudeGeometry(q, { depth: 0.05, bevelEnabled: false }); e.rotateY(-N / 2); put1(g, e, Q.tin, s * (w / 2 - 0.02) + 0.025, 0, 0); for (const y of [1.2, 2.4]) P.box(g, Q.frame, 0.05, 0.08, d - 1.8, s * (w / 2 - 0.09), y, -0.8); }
  return g;
}
// a bench with a vice, what lies on it, and the board behind it with the spanners in their order
function workbench() {
  const g = grp(); P.box(g, COL.woodDark, 2.6, 0.08, 0.75, 0, 0.9, 0); P.box(g, COL.wood, 2.5, 0.04, 0.6, 0, 0.3, 0); for (const x of [-1.2, 1.2]) for (const z of [-0.3, 0.3]) P.box(g, Q.frame, 0.08, 0.86, 0.08, x, 0.43, z); soft(g, '#4d5a52', 0.62, 0.42, 0.55, 0.75, 0.62, 0.02, 0.02); for (let i = 0; i < 3; i++) { P.box(g, Q.frame, 0.56, 0.01, 0.01, 0.75, 0.5 + i * 0.13, 0.3); P.box(g, Q.steel, 0.16, 0.02, 0.02, 0.75, 0.56 + i * 0.13, 0.305); }
  P.cyl(g, Q.frame, 0.09, 0.11, 0.08, -0.85, 0.98, 0.18); soft(g, '#3f5668', 0.13, 0.13, 0.26, -0.85, 1.08, 0.12, 0.02); soft(g, '#3f5668', 0.17, 0.12, 0.06, -0.85, 1.11, 0.3, 0.015); P.cyl(g, Q.steel, 0.018, 0.018, 0.2, -0.85, 1.07, 0.42, N / 2, 0, 0, 8); P.cyl(g, Q.steel, 0.008, 0.008, 0.24, -0.85, 1.07, 0.5, 0, 0, N / 2, 6);
  P.box(g, COL.woodDark, 2.4, 0.9, 0.03, 0, 1.75, -0.36); for (let i = 0; i < 11; i++) { const h = 0.18 + i * 0.022, x = -1.0 + i * 0.13; P.box(g, Q.steel, 0.018 + i * 0.0012, h, 0.008, x, 2.05 - h / 2, -0.335); P.cyl(g, Q.steel, 0.022 + i * 0.002, 0.022 + i * 0.002, 0.009, x, 2.05, -0.335, N / 2, 0, 0, 8); P.cyl(g, Q.steel, 0.02 + i * 0.002, 0.02 + i * 0.002, 0.009, x, 2.05 - h, -0.335, N / 2, 0, 0, 8); }
  for (const [x, l] of [[0.62, 0.5], [0.78, 0.42]]) { P.cyl(g, COL.wood, 0.014, 0.017, l, x, 1.72, -0.325, 0, 0, 0, 8); P.box(g, Q.frame, 0.13, 0.05, 0.05, x, 1.72 + l / 2, -0.32); } put1(g, new THREE.TorusGeometry(0.13, 0.016, 6, 20), Q.hat, 1.02, 1.78, -0.32);
  soft(g, Q.rust, 0.3, 0.16, 0.22, 0.2, 1.02, 0.05, 0.03, 0, 0.3); P.cyl(g, Q.steel, 0.07, 0.07, 0.12, 0.2, 1.14, 0.05, 0, 0, 0, 12); P.cyl(g, COL.red, 0.05, 0.05, 0.15, 1.1, 1.02, -0.1, 0, 0, 0, 12); P.cyl(g, '#3f5668', 0.045, 0.045, 0.2, 1.0, 1.04, 0.1, 0, 0, 0, 12); P.box(g, '#a39f93', 0.3, 0.02, 0.24, -0.3, 0.95, 0.1, 0, 0.5); return g;
}
// a truck's diesel, out of the truck: block, heads, sump, fan and pulleys, on its stand
function engine() {
  const g = grp(); for (const z of [-0.55, 0.55]) { P.box(g, Q.frame, 0.9, 0.08, 0.1, 0, 0.12, z); for (const s of [-1, 1]) rod(g, Q.frame, 0.03, [s * 0.4, 0.14, z], [s * 0.25, 0.5, z * 0.8]); } for (const s of [-1, 1]) P.box(g, Q.frame, 0.08, 0.06, 1.3, s * 0.4, 0.07, 0); const c = '#4d5a52';
  soft(g, c, 0.5, 0.5, 1.25, 0, 0.78, 0, 0.04); soft(g, Q.frame, 0.4, 0.2, 1.1, 0, 0.46, 0, 0.05); for (const s of [-1, 1]) { soft(g, c, 0.24, 0.3, 1.2, s * 0.24, 1.12, 0, 0.03, 0, 0, -s * 0.55); for (let i = 0; i < 4; i++) { soft(g, Q.steel, 0.2, 0.08, 0.22, s * 0.33, 1.28, -0.44 + i * 0.29, 0.02, 0, 0, -s * 0.55); P.cyl(g, Q.rust, 0.04, 0.04, 0.16, s * 0.4, 0.98, -0.44 + i * 0.29, 0, 0, N / 2 - s * 0.3, 8); } P.cyl(g, Q.rust, 0.055, 0.055, 1.15, s * 0.48, 0.96, 0, N / 2, 0, 0, 10); }
  P.cyl(g, Q.steel, 0.13, 0.13, 0.5, 0, 1.24, 0.1, N / 2, 0, 0, 12); for (const [x, y, r] of [[0, 0.62, 0.13], [0.0, 0.92, 0.1], [0.2, 0.8, 0.06]]) P.cyl(g, Q.steel, r, r, 0.05, x, y, 0.68, N / 2, 0, 0, 16); for (let i = 0; i < 6; i++) { const a = i / 6 * N * 2; soft(g, Q.frame, 0.11, 0.26, 0.012, Math.cos(a) * 0.2, 0.92 + Math.sin(a) * 0.2, 0.74, 0.004, 0, 0.35, a - N / 2); } return g;
}
// cores out of the drill, each metre in its tray, the trays on trestles: what the geologist reads
function cores(len = 3.2) {
  const g = grp(), c = ['#8d8a80', '#9a7f63', '#7a4a30', '#6f7679', '#867358']; for (const x of [-len / 2 + 0.3, len / 2 - 0.3]) { for (const z of [-0.45, 0.45]) rod(g, COL.woodDark, 0.035, [x, 0, z * 1.1], [x, 0.74, z * 0.8], 6, false); P.box(g, COL.woodDark, 0.09, 0.07, 1.25, x, 0.75, 0); }
  for (let k = 0; k < 2; k++) { const z = -0.31 + k * 0.62, n = 5; P.box(g, COL.wood, len, 0.02, 0.56, 0, 0.8, z); for (let i = 0; i <= n; i++) P.box(g, COL.wood, len, 0.06, 0.012, 0, 0.83, z - 0.275 + i * 0.11); for (const s of [-1, 1]) P.box(g, COL.wood, 0.02, 0.07, 0.56, s * len / 2, 0.83, z);
    for (let i = 0; i < n; i++) { let x = -len / 2 + 0.03, j = i * 3 + k * 7; while (x < len / 2 - 0.12) { const l = Math.min(len / 2 - 0.03 - x, 0.14 + ((j * 37) % 11) * 0.035); if ((j * 13) % 9) P.cyl(g, c[Math.floor(j / 3) % 5], 0.04, 0.04, l - 0.008, x + l / 2, 0.853, z - 0.22 + i * 0.11, 0, 0, N / 2, 10); x += l; j++; } } } return g;
}
// planks, a tin roof, a door that does not quite shut. Its front towards -z
function privy(k) {
  const g = grp(); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { P.box(g, (i + k) % 3 ? COL.wood : COL.woodDark, 0.03, 2.05 + (i % 2) * 0.02, 0.165, s * 0.56, 1.06, -0.51 + i * 0.17); if (s > 0) P.box(g, i % 3 ? COL.wood : COL.woodDark, 0.155, 2.0, 0.03, -0.5 + i * 0.167, 1.04, 0.6); }
  const d = grp(); d.position.set(-0.45, 0, -0.6); d.rotation.y = k ? -0.12 : 0.02; g.add(d); for (let i = 0; i < 5; i++) P.box(d, i === 2 ? COL.woodDark : COL.wood, 0.17, 1.85, 0.028, 0.09 + i * 0.178, 1.02, 0); for (const y of [0.4, 1.65]) P.box(d, COL.woodDark, 0.86, 0.1, 0.025, 0.45, y, -0.025); P.box(d, COL.woodDark, 1.45, 0.09, 0.022, 0.45, 1.02, -0.024, 0, 0, 0.98); P.cyl(d, Q.steel, 0.012, 0.012, 0.12, 0.8, 1.05, -0.05, 0, 0, 0, 6); for (const s of [-1, 1]) P.box(g, COL.woodDark, 0.08, 2.15, 0.08, s * 0.52, 1.07, -0.58);
  P.box(g, COL.woodDark, 1.1, 0.24, 0.05, 0, 2.03, -0.58); P.box(g, Q.tin, 1.45, 0.03, 1.6, 0, 2.21, 0, 0.09); P.cyl(g, Q.frame, 0.05, 0.05, 1.0, 0.36, 2.2, 0.68, 0, 0, 0, 10); P.box(g, COL.black, 1.05, 0.02, 1.1, 0, 0.03, 0); return g;
}
// shirts and trousers on a line, l long
function washing(l) {
  const g = grp(); for (const s of [-1, 1]) { P.cyl(g, COL.woodDark, 0.045, 0.055, 2.2, s * l / 2, 1.1, 0, 0, 0, s * 0.05, 8); P.box(g, COL.woodDark, 0.06, 0.06, 0.7, s * (l / 2 - 0.05), 2.1, 0); } for (const z of [-0.28, 0.28]) put1(g, K.line([-l / 2 + 0.05, 2.13, z], [l / 2 - 0.05, 2.13, z], 0.12, 0.006, 10), '#a39f93');
  const cloth = (pts, c, x, z, k) => { const q = new THREE.Shape(); pts.forEach(([a, b], i) => (i ? q.lineTo(a, b) : q.moveTo(a, b))); const e = new THREE.ExtrudeGeometry(q, { depth: 0.012, bevelEnabled: false, curveSegments: 1 }), v = e.attributes.position; for (let i = 0; i < v.count; i++) v.setZ(i, v.getZ(i) + 0.05 * v.getY(i) * Math.sin(v.getX(i) * 6 + k) + 0.05 * v.getY(i)); e.computeVertexNormals(); const sag = 2.13 - 0.12 * (1 - (2 * x / l) ** 2); put1(g, e, c, x, sag, z); for (const a of [-0.2, 0.2]) P.box(g, COL.wood, 0.016, 0.07, 0.022, x + a, sag + 0.01, z); };
  const shirt = [[-0.24, 0], [0.24, 0], [0.46, -0.08], [0.42, -0.36], [0.27, -0.3], [0.26, -0.72], [-0.26, -0.72], [-0.27, -0.3], [-0.42, -0.36], [-0.46, -0.08]], legs = [[-0.21, 0], [0.21, 0], [0.24, -0.95], [0.05, -0.95], [0, -0.36], [-0.05, -0.95], [-0.24, -0.95]], towel = [[-0.3, 0], [0.3, 0], [0.3, -0.62], [-0.3, -0.62]];
  const n = Math.floor((l - 0.9) / 0.95); for (let i = 0; i < n; i++) { cloth([shirt, legs, towel, shirt][i % 4], ['#4b4a3c', '#6f7a80', '#a39f93', '#5c4238', '#3d4f63'][i % 5], -l / 2 + 0.95 + i * 0.95, -0.28, i); if (i % 2) cloth([legs, shirt][(i >> 1) % 2], ['#6a5a44', '#6f7a80'][(i >> 1) % 2], -l / 2 + 0.95 + i * 0.95, 0.28, i + 3); } return g;
}
// drinking water: a tank on a timber stand, a tap, the bucket under it
function water() {
  const g = grp(); for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) P.box(g, COL.woodDark, 0.14, 1.1, 0.14, x, 0.55, z); for (const s of [-1, 1]) { P.box(g, COL.woodDark, 1.6, 0.12, 0.08, 0, 1.04, s * 0.7); rod(g, COL.woodDark, 0.04, [-0.65, 0.15, s * 0.74], [0.65, 1.0, s * 0.74], 6, false); } for (let i = 0; i < 8; i++) P.box(g, COL.wood, 0.18, 0.05, 1.65, -0.72 + i * 0.205, 1.13, 0);
  put1(g, new THREE.LatheGeometry([[0, 0], [0.7, 0], [0.75, 0.05], [0.75, 0.4], [0.73, 0.42], [0.75, 0.44], [0.75, 0.8], [0.73, 0.82], [0.75, 0.84], [0.75, 1.2], [0.7, 1.28], [0.3, 1.42], [0.24, 1.42], [0.24, 1.48], [0, 1.48]].map((q) => new THREE.Vector2(...q)), 28), '#4d5a52', 0, 1.16, 0); put1(g, tube([[0, 1.28, -0.72], [0, 1.27, -0.92], [0, 1.15, -0.96], [0, 0.82, -0.96]], 0.022, 8, 3), Q.steel); P.box(g, Q.hat, 0.1, 0.02, 0.025, 0, 0.98, -0.99);
  put1(g, new THREE.LatheGeometry([[0, 0.01], [0.12, 0.01], [0.16, 0.3], [0.172, 0.3], [0.13, 0]].map((q) => new THREE.Vector2(...q)), 18), Q.steel, 0, 0, -0.96); P.cyl(g, '#3a4a50', 0.145, 0.145, 0.005, 0, 0.2, -0.96, 0, 0, 0, 16); return g;
}
// split logs, stacked between two stakes, the block and what lies round it
function firewood(l = 2.4) {
  const g = grp(); for (const s of [-1, 1]) for (const z of [-0.18, 0.18]) P.cyl(g, COL.woodDark, 0.035, 0.04, 1.25, s * l / 2, 0.6, z, 0, 0, s * 0.04, 6); let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let j = 0; j < 6; j++) for (let i = 0; i < l / 0.17 - 1; i++) { const m = put1(g, new THREE.CylinderGeometry(0.085, 0.085, 0.48 + r() * 0.08, 5 + (i % 2)), (i + j) % 3 ? COL.wood : COL.woodDark, -l / 2 + 0.13 + i * 0.17 + (j % 2) * 0.05, 0.09 + j * 0.15, (r() - 0.5) * 0.05, N / 2, 0, 0); m.rotation.order = 'YXZ'; m.rotation.z = r() * 6; }
  P.cyl(g, COL.woodDark, 0.24, 0.27, 0.42, l / 2 + 0.95, 0.2, 0.5, 0, 0, 0, 12); for (let i = 0; i < 6; i++) { const m = put1(g, new THREE.CylinderGeometry(0.08, 0.08, 0.46, 5), COL.wood, l / 2 + 0.6 + r() * 0.9, 0.06, 0.85 + r() * 0.6); m.rotation.set(N / 2, 0, r() * 3, 'YXZ'); m.rotation.y = r() * 6; } rod(g, COL.wood, 0.016, [l / 2 + 0.93, 0.46, 0.5], [l / 2 + 1.5, 0.86, 0.42], 8, false); soft(g, Q.steel, 0.17, 0.09, 0.03, l / 2 + 0.95, 0.45, 0.5, 0.01, 0, 0, 0.62); return g;
}

export function buildYards({ y0, put, solid, round, post, loot, cover }) {
  const metal = (...a) => { solid(...a).surf = 'metal'; }, wood = (...a) => { solid(...a).surf = 'wood'; };
  // ---- the shed, west of the gate, and the work in it ----
  { const cx = -27, cz = -71.6, { w, d, front, back } = SHED, h = (z) => back + (front - back) * (z + d / 2) / d; put(shed(), cx, cz); metal(cx, cz - d / 2 + 0.05, w, back, 0.14); for (const s of [-1, 1]) { metal(cx + s * (w / 2 - 0.05), cz - 0.85, 0.14, 3.6, d - 1.7); } for (let i = 0; i <= 3; i++) metal(cx - w / 2 + 0.1 + i * (w - 0.2) / 3, cz + d / 2 - 0.1, 0.16, front, 0.16);
    for (let i = 0; i < 4; i++) { const z = -d / 2 + (i + 0.5) * d / 4; const s = solid(cx, cz + z, w + 0.6, 0.4, d / 4 + 0.05, h(z) + 0.42); s.minY = y0 + h(z) + 0.12; s.maxY = y0 + h(z) + 0.26; s.surf = 'metal'; } const F = 0.08; solid(cx, cz, w + 0.3, F, d + 0.3);
    put(workbench(), cx - 2.6, cz - 2.5, 0, F); wood(cx - 2.6, cz - 2.5, 2.6, 1.05, 0.8); put(K.lockers(3), cx - 0.4, cz - 2.95, 0, F); metal(cx - 0.4, cz - 2.68, 1.3, 2.0, 0.55); put(engine(), cx + 1.9, cz - 0.7, 0.35, F); metal(cx + 1.9, cz - 0.7, 1.2, 1.3, 1.5); put(K.compressor(), cx - 4.2, cz - 0.4, N / 2, F); metal(cx - 4.2, cz - 0.4, 0.7, 1.2, 1.6); put(K.bottles(4), cx + 4.55, cz - 2.0, N, F); metal(cx + 4.55, cz - 2.0, 0.45, 0.9, 1.4); put(P.barrels(3, '#3f5668'), cx + 3.9, cz + 0.6, 0.4, F); metal(cx + 3.9, cz + 0.6, 1.3, 0.9, 1.3);
    { const g = grp(); P.box(g, Q.frame, 0.12, 0.22, d - 0.4, 0, 0, 0); for (const z of [-0.62]) { soft(g, Q.hat, 0.2, 0.26, 0.24, 0, -0.26, z, 0.04); P.cyl(g, Q.steel, 0.012, 0.012, 1.25, 0.03, -0.98, z, 0, 0, 0, 6); P.cyl(g, Q.steel, 0.012, 0.012, 0.9, -0.06, -0.84, z + 0.05, 0, 0, 0, 6); put1(g, new THREE.TorusGeometry(0.06, 0.017, 6, 14, N * 1.45), Q.steel, 0.03, -1.68, z, 0, 0, -N * 0.75); } put(g, cx + 1.9, cz, 0, 3.52); }
    cover({ minX: cx - w / 2 - 0.35, maxX: cx + w / 2 + 0.35, minZ: cz - d / 2 - 0.4, maxZ: cz + d / 2 + 0.4 }, back + 0.1); post(cx - 0.6, cz + 0.9, 0, 'guard', F); loot(cx - 1.2, cz - 1.5, F);
    for (const [x, z, k, y, t] of [[-7.4, 1.4, 0, 0.33, 0], [-7.4, 1.4, 1, 0.99, 0], [-7.1, -1.2, 2, 0.33, 0]]) { const g = grp(); put1(g, K.tyre(1.05, 0.66, 26), COL.black); for (let j = 0; j < 24; j++) for (const s of [-1, 1]) { const b = (j + (s > 0 ? 0.5 : 0)) / 24 * N * 2, m = P.box(g, '#26282a', 0.1, 0.3, 0.07, Math.sin(b) * 1.045, s * 0.165, Math.cos(b) * 1.045); m.rotation.set(0, b, s * 0.45); } put(g, cx + x + k * 0.03, cz + z, k * 0.8 + t, y); if (k !== 1) solid(cx + x, cz + z, 1.75, k ? 0.68 : 1.34, 1.75); } }

  // ---- by the office: the cores on their trestles, the diesel ----
  put(cores(), 46.4, -71.8); wood(46.4, -71.8, 3.2, 0.9, 1.2); put(cores(), 46.4, -74.0, N); wood(46.4, -74.0, 3.2, 0.9, 1.2); { const g = K.palletStack(1); for (let i = 0; i < 5; i++) { P.box(g, i % 2 ? COL.wood : COL.woodDark, 1.14, 0.09, 0.56, (i % 2) * 0.03, 0.2 + i * 0.095, -0.28); P.box(g, i % 2 ? COL.woodDark : COL.wood, 1.14, 0.09, 0.56, (i % 3) * 0.02, 0.2 + i * 0.095, 0.29); } put(g, 49.6, -73.0, 0.1); wood(49.6, -73.0, 1.25, 0.7, 1.2); }
  put(P.fuelTank(), 70.6, -53.5, -N / 2); round(70.6, -53.5, 2.35, 4.6).surf = 'metal'; put(P.barrels(4, Q.rust), 66.6, -49.6); metal(66.6, -49.6, 1.3, 0.9, 1.3); for (const [x, z, t] of [[66.8, -52.6, 1], [66.8, -56.0, 1]]) { put(P.barrier(), x, z, N / 2); solid(x, z, 0.6, 0.95, 2.4); }

  // ---- round the men's quarters ----
  { const g = washing(5.6); put(g, 68.4, 53.6, N / 2); for (const s of [-1, 1]) solid(68.4, 53.6 + s * 2.8, 0.14, 2.1, 0.14).surf = 'wood'; } for (const [z, k] of [[59.4, 0], [61.1, 1]]) { put(privy(k), 73.4, z, N / 2); wood(73.4, z, 1.3, 2.25, 1.25); } put(water(), 65.2, 61.2); wood(65.2, 61.2, 1.65, 2.6, 1.65); put(firewood(), 57.4, 65.2, N); wood(57.4, 65.2, 2.55, 1.0, 0.56); wood(55.25, 64.7, 0.5, 0.42, 0.5);

  // ---- the store: what has been brought and not put away ----
  put(K.forklift(), -49.2, 65.6, N / 2 + 0.2); metal(-49.2, 65.6, 2.9, 2.1, 1.5); for (const [x, z, n, t] of [[-51.4, 69.4, 7, 0.1], [-49.7, 69.6, 4, -0.15]]) { put(K.palletStack(n), x, z, t); wood(x, z, 1.35, n * 0.15, 1.15); } for (const [x, z] of [[-66.6, 55.6], [-66.8, 57.6]]) { const g = K.palletStack(1); for (let i = 0; i < 12; i++) { const b = sack(i % 5 ? '#a6946f' : '#98875f'), l = Math.floor(i / 4); b.position.set((i % 2 ? 0.29 : -0.29) * (l % 2 ? 1 : 1.02), 0.15 + l * 0.17, ((i >> 1) % 2 ? 0.25 : -0.25)); b.scale.x = 0.7; b.rotation.y = (i * 7 % 5 - 2) * 0.03; g.add(b); } put(g, x, z, 0.05); solid(x, z, 1.25, 0.68, 1.1).surf = 'cloth'; }

  // ---- the western rim: rods for the drill on their racks ----
  { const g = grp(); for (const z of [-2.4, 0, 2.4]) { for (const s of [-1, 1]) { P.box(g, Q.frame, 0.1, 0.95, 0.1, s * 0.62, 0.47, z); } P.box(g, Q.frame, 1.3, 0.1, 0.1, 0, 0.22, z); P.box(g, Q.frame, 1.3, 0.06, 0.08, 0, 0.6, z); } for (let l = 0; l < 2; l++) for (let i = 0; i < 8 - l * 3; i++) { const m = P.cyl(g, i % 3 ? Q.steel : Q.rust, 0.062, 0.062, 6.1 - (i % 3) * 0.15, -0.5 + i * 0.137, 0.335 + l * 0.36, 0, N / 2, 0, 0, 12); if (m) P.cyl(g, Q.frame, 0.075, 0.075, 0.3, -0.5 + i * 0.137, 0.335 + l * 0.36, 3.0 - (i % 3) * 0.07, N / 2, 0, 0, 12); } put(g, -74.2, -14); metal(-74.2, -14, 1.4, 0.95, 6.1); }
}