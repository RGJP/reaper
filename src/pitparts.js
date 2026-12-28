// What stands in an open mine: a rigid haul truck, an excavator, a drill for the blast holes, the crusher and its conveyor, light masts,
// and what was left of the men who were brought here. Each is a group standing on y = 0, its front toward -z (quarry.js puts them down).
import * as THREE from 'three';
import * as P from './props.js';
import { lattice, rod } from './rigparts.js';

const { COL } = P, N = Math.PI, grp = () => new THREE.Group();
export const Q = { body: '#b58a2e', body2: '#a37a28', worn: '#8f6c2a', frame: '#3d4144', steel: '#6f7679', tin: '#7a8076', belt: '#1d1e1f', ore: '#7d5f43', ore2: '#66664f', dirt: '#8f7552', lime: '#d8d6cc', tarp: '#4b5a63', hat: '#c8661f', hat2: '#d3d6d4', vest: '#c05a22', rust: '#7a4a30' };
P.made({ soil: [Q.ore, Q.ore2, Q.dirt], canvas: [Q.tarp, Q.vest], plaster: [Q.lime], paint: [Q.body, Q.body2, Q.worn, Q.frame, Q.steel, Q.hat, Q.hat2], corrugated: [Q.tin] });

// A 60-ton haul truck: 9.4 m long, 5 m wide, its wheels as high as a man
export const HAUL = { w: 5.2, l: 9.4, h: 4.7 };
export function haulTruck(load = true) {
  const g = grp(), R = 1.12;
  for (const s of [-1, 1]) { P.wheel(g, R, 0.8, s * 2.0, R, -2.9); P.wheel(g, R, 0.8, s * 2.1, R, 2.0); P.wheel(g, R, 0.8, s * 1.22, R, 2.0); }
  for (const s of [-1, 1]) P.box(g, Q.frame, 0.32, 0.62, 8.2, s * 0.72, 1.5, 0); P.cyl(g, Q.frame, 0.34, 0.34, 3.2, 0, R, 2.0, 0, 0, N / 2, 12); P.box(g, Q.frame, 3.2, 0.3, 0.4, 0, 1.05, -2.9);
  // the nose: radiator, bumper, lamps, the deck over the engine with its rail, a ladder up either side
  P.box(g, Q.body, 2.3, 1.5, 1.5, 0, 2.35, -3.7); P.box(g, COL.black, 1.9, 1.15, 0.06, 0, 2.35, -4.47); for (let i = 0; i < 7; i++) P.box(g, Q.frame, 1.9, 0.04, 0.05, 0, 1.88 + i * 0.16, -4.51);
  P.box(g, Q.body2, 4.7, 0.5, 0.45, 0, 1.45, -4.45); P.box(g, Q.body2, 4.9, 0.14, 2.3, 0, 3.12, -3.4); for (const s of [-1, 1]) { P.box(g, Q.body2, 0.9, 0.16, 2.0, s * 2.0, 2.44, -2.95); P.box(g, COL.lamp, 0.34, 0.24, 0.04, s * 1.6, 1.5, -4.69); }
  for (const s of [-1, 1]) for (const e of [-0.24, 0.24]) rod(g, Q.steel, 0.022, [s * 1.75 + e, 0.65, -4.72], [s * 1.75 + e, 3.2, -4.5]); for (const s of [-1, 1]) for (let y = 0.85; y < 3.1; y += 0.32) P.box(g, Q.steel, 0.46, 0.03, 0.03, s * 1.75, y, -4.71 + (y - 0.65) * 0.085);
  for (const y of [3.65, 4.1]) { rod(g, Q.body2, 0.022, [2.4, y, -4.5], [2.4, y, -2.4]); rod(g, Q.body2, 0.022, [0.6, y, -4.5], [1.45, y, -4.5]); } for (const [x, z] of [[2.4, -4.5], [2.4, -2.4], [0.6, -4.5], [1.45, -4.5]]) rod(g, Q.body2, 0.025, [x, 3.18, z], [x, 4.1, z]);
  // the cab, on the left
  P.box(g, Q.body, 1.5, 0.75, 1.5, -1.45, 3.55, -3.35); P.box(g, COL.glass, 1.42, 0.72, 1.42, -1.45, 4.26, -3.35); P.box(g, Q.body, 1.6, 0.1, 1.7, -1.45, 4.66, -3.4); for (const s of [-1, 1]) for (const e of [-1, 1]) P.box(g, Q.body, 0.09, 0.75, 0.09, -1.45 + s * 0.71, 4.26, -3.35 + e * 0.71);
  // the skip: a trough of steel plate, ribbed, its lip out over the cab
  P.side(g, Q.worn, [[-2.35, 2.35], [3.2, 1.95], [4.6, 2.75], [4.55, 2.95], [3.1, 2.2], [-2.15, 2.6], [-2.3, 4.55], [-4.6, 4.85], [-4.6, 4.72], [-2.45, 4.4]], 4.5, 0.03);
  for (const s of [-1, 1]) { P.side(g, Q.body, [[-2.4, 2.35], [3.2, 1.95], [4.6, 2.75], [4.4, 4.0], [-2.35, 4.5]], 0.12, 0.02, s * 2.3); for (let i = 0; i < 6; i++) P.box(g, Q.body2, 0.16, 1.9, 0.18, s * 2.42, 3.2 - i * 0.03, -2.0 + i * 1.15); P.box(g, Q.body2, 0.22, 0.2, 6.6, s * 2.4, 4.2, 1.0, 0.055); }
  for (const s of [-1, 1]) rod(g, Q.steel, 0.13, [s * 0.75, 1.4, -0.6], [s * 0.75, 2.5, 0.9], 10);
  if (load) { let k = 7; const r = () => (k = (k * 16807) % 2147483647) / 2147483647; const m = new THREE.SphereGeometry(1, 11, 6, 0, N * 2, 0, N / 2); m.scale(2.0, 1.35, 3.0); const o = new THREE.Mesh(m, P.paint(Q.ore)); o.position.set(0, 3.25, 0.7); g.add(o); for (let i = 0; i < 16; i++) { const a = r() * N * 2, d = Math.sqrt(r()) * 0.85, s = 0.28 + r() * 0.4; const b = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), P.paint(i % 4 ? Q.ore : Q.ore2)); b.position.set(Math.cos(a) * d * 1.8, 3.2 + 1.35 * Math.sqrt(1 - d * d), 0.7 + Math.sin(a) * d * 2.7); b.rotation.set(r() * 6, r() * 6, 0); g.add(b); } }
  return g;
}

// A tracked excavator, its arm out ahead and its bucket on the ground
export const DIGGER = { w: 3.2, l: 5.0, h: 3.2 };
export function excavator() {
  const g = grp();
  for (const s of [-1, 1]) { P.side(g, COL.black, [[-2.1, 0], [2.1, 0], [2.5, 0.35], [2.5, 0.6], [2.1, 0.95], [-2.1, 0.95], [-2.5, 0.6], [-2.5, 0.35]], 0.6, 0.03, s * 1.25); for (let i = 0; i < 6; i++) P.cyl(g, Q.steel, 0.17, 0.17, 0.66, s * 1.25, 0.24, -1.75 + i * 0.7, 0, 0, N / 2, 10); for (let i = 0; i < 13; i++) P.box(g, Q.frame, 0.64, 0.05, 0.12, s * 1.25, 0.97, -2.05 + i * 0.342); }
  P.box(g, Q.frame, 1.9, 0.5, 2.4, 0, 0.75, 0); P.cyl(g, Q.steel, 0.85, 0.85, 0.24, 0, 1.12, 0);
  P.box(g, Q.body, 2.9, 1.15, 2.5, 0, 1.85, 1.0); P.box(g, Q.frame, 2.8, 1.0, 0.5, 0, 1.75, 2.45); for (let i = 0; i < 6; i++) P.box(g, Q.frame, 0.03, 0.06, 1.3, 1.46, 1.55 + i * 0.13, 1.1); P.cyl(g, COL.black, 0.08, 0.08, 0.6, 0.9, 2.7, 1.7, 0, 0, 0, 10);
  P.box(g, Q.body, 1.0, 0.7, 1.6, -0.9, 1.65, -0.95); P.box(g, COL.glass, 0.94, 1.0, 1.5, -0.9, 2.45, -0.95); P.box(g, Q.body, 1.06, 0.1, 1.7, -0.9, 3.0, -0.95); for (const s of [-1, 1]) for (const e of [-1, 1]) P.box(g, Q.body, 0.08, 1.0, 0.08, -0.9 + s * 0.48, 2.45, -0.95 + e * 0.76);
  P.side(g, Q.body, [[-0.6, 1.5], [-0.1, 1.9], [-2.4, 4.75], [-3.0, 4.95], [-5.2, 3.95], [-5.2, 3.6], [-3.0, 4.35], [-2.6, 4.1]], 0.5, 0.03, 0.15); P.side(g, Q.body2, [[-4.6, 4.5], [-4.95, 4.55], [-5.75, 1.5], [-5.45, 1.35]], 0.4, 0.03, 0.15);
  rod(g, Q.steel, 0.09, [0.15, 1.6, -1.1], [0.15, 3.6, -2.35], 10, false); rod(g, Q.steel, 0.08, [0.15, 5.0, -3.0], [0.15, 4.65, -4.7], 10, false);
  P.side(g, Q.frame, [[-5.95, 1.6], [-5.3, 1.45], [-4.75, 0.75], [-4.95, 0.15], [-5.6, 0.02], [-6.05, 0.3], [-5.95, 0.45], [-5.55, 0.22], [-5.1, 0.32], [-4.98, 0.75], [-5.4, 1.25]], 1.1, 0.02, 0.15); for (let i = 0; i < 5; i++) P.box(g, Q.steel, 0.1, 0.08, 0.3, -0.27 + i * 0.21, 0.32, -6.1, 0.5);
  return g;
}

// The drill that bores the blast holes, its mast up
export function drill() {
  const g = grp(); for (const s of [-1, 1]) P.side(g, COL.black, [[-1.5, 0], [1.5, 0], [1.8, 0.3], [1.5, 0.7], [-1.5, 0.7], [-1.8, 0.3]], 0.42, 0.03, s * 0.95);
  P.box(g, Q.hat2, 1.9, 1.0, 2.6, 0, 1.25, 0.5); P.box(g, COL.glass, 0.95, 0.8, 0.9, -0.45, 2.15, -0.3); P.box(g, Q.hat2, 1.02, 0.08, 1.0, -0.45, 2.58, -0.3); lattice(g, 0.35, 0.1, -1.75, 7.6, 0.24, 0.24, 7, 0.035, () => Q.rust, 0.6); rod(g, Q.steel, 0.06, [0.35, 0, -1.75], [0.35, 7.2, -1.75], 8); rod(g, Q.steel, 0.07, [0.35, 1.2, -0.6], [0.35, 3.4, -1.5], 8);
  return g;
}

// The crusher: a hopper of plate on a steel frame, the drum and its motor under it, a tin roof over the men's gallery
export const CRUSH = { w: 6.4, d: 6.0, h: 6.2, out: 3.5 };
export function crusher() {
  const g = grp(), w = CRUSH.w, d = CRUSH.d;
  for (const x of [-1, 1]) for (const z of [-1, 1]) { P.box(g, Q.frame, 0.3, 4.2, 0.3, x * (w / 2 - 0.3), 2.1, z * (d / 2 - 0.3)); P.box(g, COL.concrete, 0.8, 0.4, 0.8, x * (w / 2 - 0.3), 0.1, z * (d / 2 - 0.3)); }
  for (const y of [2.3, 4.1]) { for (const z of [-1, 1]) P.box(g, Q.frame, w - 0.3, 0.24, 0.2, 0, y, z * (d / 2 - 0.3)); for (const x of [-1, 1]) P.box(g, Q.frame, 0.2, 0.24, d - 0.3, x * (w / 2 - 0.3), y, 0); }
  for (const s of [-1, 1]) { rod(g, Q.frame, 0.06, [s * (w / 2 - 0.3), 0.3, -d / 2 + 0.3], [s * (w / 2 - 0.3), 2.2, d / 2 - 0.3]); rod(g, Q.frame, 0.06, [s * (w / 2 - 0.3), 0.3, d / 2 - 0.3], [s * (w / 2 - 0.3), 2.2, -d / 2 + 0.3]); }
  P.box(g, Q.body, 1.3, 1.1, 1.0, -2.1, 0.75, 1.7); P.cyl(g, Q.steel, 0.4, 0.4, 0.9, -2.1, 1.6, 1.7, 0, 0, N / 2, 14); P.box(g, Q.frame, 3.8, 0.5, 2.4, 0, 0.35, 0);
  { const h = new THREE.CylinderGeometry(3.7, 1.5, 2.0, 4, 1, true); h.rotateY(N / 4); const m = new THREE.Mesh(h, P.paint(Q.worn)); m.position.set(0, 5.2, 0); g.add(m); const n = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 1.42, 1.95, 4, 1, true).rotateY(N / 4).scale(-1, 1, 1), P.paint(Q.rust)); n.position.set(0, 5.2, 0); g.add(n); }
  { const o = new THREE.Mesh(new THREE.ConeGeometry(2.6, 0.9, 9), P.paint(Q.ore)); o.position.set(0, 5.6, 0); g.add(o); } P.box(g, Q.tin, w + 0.4, 0.06, 1.5, 0, 4.3, d / 2 + 0.3, 0.12);
  return g;
}

// its drum, which turns while there is power (about its own middle)
export function drum() { const g = grp(); P.cyl(g, Q.rust, 1.25, 1.25, 3.4, 0, 0, 0, 0, 0, N / 2, 22); for (const x of [-1.5, 0, 1.5]) P.cyl(g, Q.frame, 1.34, 1.34, 0.14, x, 0, 0, 0, 0, N / 2, 22); for (let i = 0; i < 9; i++) { const a = i / 9 * N * 2; for (const x of [-0.75, 0.75]) P.box(g, Q.frame, 1.3, 0.1, 0.09, x, Math.cos(a) * 1.27, Math.sin(a) * 1.27, a); } return g; }

// A stretch of conveyor going up toward +z: L along the ground, rise over it, standing on trestles down to the ground (feet: how far under its low end, by z)
export function conveyor(L, rise, feet) {
  const g = grp(), a = Math.atan2(rise, L), len = Math.hypot(L, rise), at = (t) => [t * L, t * rise];
  const lay = (c, w, h, x, y) => P.box(g, c, w, h, len, x, rise / 2 + y, L / 2, -a);
  lay(Q.belt, 1.2, 0.05, 0, -0.03); lay(Q.ore, 0.72, 0.1, 0, 0.03); lay(Q.belt, 1.1, 0.04, 0, -0.5); for (const s of [-1, 1]) { lay(Q.body2, 0.1, 0.34, s * 0.72, -0.14); lay(Q.steel, 0.09, 0.09, s * 0.72, -0.72); lay(Q.steel, 0.6, 0.04, s * 1.1, -0.06); lay(Q.steel, 0.035, 0.035, s * 1.38, 1.0); lay(Q.steel, 0.035, 0.035, s * 1.38, 0.52); }
  const n = Math.round(len / 1.35); for (let i = 0; i <= n; i++) { const [z, y] = at(i / n); P.cyl(g, Q.steel, 0.055, 0.055, 1.3, 0, y - 0.1, z, 0, 0, N / 2, 6); for (const s of [-1, 1]) { P.box(g, Q.steel, 0.05, 0.62, 0.05, s * 0.72, y - 0.42, z); if (i % 2 === 0) P.box(g, Q.steel, 0.035, 1.08, 0.035, s * 1.38, y + 0.46, z); if (i < n) { const [z1, y1] = at((i + 1) / n); rod(g, Q.steel, 0.022, [s * 0.72, y - 0.7, z], [s * 0.72, y1 - 0.2, z1], 4); } } }
  for (const [z, foot] of feet) { const y = z / L * rise - 0.75; for (const s of [-1, 1]) { rod(g, Q.frame, 0.09, [s * 1.25, foot - 0.4, z], [s * 0.66, y, z], 6); P.box(g, COL.concrete, 0.6, 0.35, 0.6, s * 1.25, foot + 0.05, z); } for (let h = foot + 1.6, k = 0; h < y - 0.4; h += 2.2, k++) { const w = (v) => 1.25 - 0.59 * (v - foot) / (y - foot); P.box(g, Q.frame, w(h) * 2, 0.09, 0.09, 0, h, z); rod(g, Q.frame, 0.035, [-w(h), h, z], [w(Math.min(y, h + 2.2)), Math.min(y, h + 2.2), z], 4); } }
  return g;
}

// A portable light mast on its trailer; the lamp heads are props.js floodlight's
export function lightCart() { const g = P.floodlight(6); P.box(g, Q.body, 1.1, 0.8, 1.7, 0, 0.75, 0.75); P.box(g, Q.frame, 1.2, 0.1, 2.2, 0, 0.32, 0.6); for (const s of [-1, 1]) P.cyl(g, COL.tire, 0.3, 0.3, 0.18, s * 0.68, 0.3, 0.9, 0, 0, N / 2, 14); rod(g, Q.steel, 0.035, [0, 0.35, 1.6], [0, 0.35, 2.4]); return g; }

// a heap of broken rock tipped from above
export function heap(r, h, c = Q.ore, seed = 3) { const g = grp(); let k = seed; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; const q = new THREE.ConeGeometry(r, h, 13, 3), v = q.attributes.position; for (let i = 0; i < v.count; i++) { const f = 1 + (rnd() - 0.5) * 0.12; if (v.getY(i) > -h / 2 + 0.01 && v.getY(i) < h / 2 - 0.01) { v.setX(i, v.getX(i) * f); v.setZ(i, v.getZ(i) * f); } } q.computeVertexNormals(); const m = new THREE.Mesh(q, P.paint(c)); m.position.y = h / 2 - 0.1; g.add(m); for (let i = 0; i < 9; i++) { const a = rnd() * 7, d = r * (0.75 + rnd() * 0.35), s = 0.14 + rnd() * 0.26, b = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), P.paint(c)); b.position.set(Math.cos(a) * d, s * 0.5, Math.sin(a) * d); b.rotation.set(rnd() * 6, rnd() * 6, 0); g.add(b); } return g; }

// ---- what was left of the rig crews ----
// a long low grave, limed, its earth thrown up round it; what lies in it is under tarpaulin
export function grave() {
  const g = grp(); P.box(g, '#5a4634', 8.6, 0.06, 2.7, 0, 0.02, 0); let k = 11; const r = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) { const side = i % 2 ? 1 : -1, x = -4.7 + (i >> 1) * 0.67, m = new THREE.Mesh(new THREE.SphereGeometry(0.6 + r() * 0.25, 8, 5), P.paint(Q.dirt)); m.scale.set(1.1, 0.62, 0.9); m.position.set(x, 0.05, side * (1.75 + r() * 0.2)); g.add(m); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 5), P.paint(Q.dirt)); m.scale.y = 0.6; m.position.set(s * 4.75, 0.05, -1.2 + i * 0.8); g.add(m); }
  for (let i = 0; i < 19; i++) { const x = -3.96 + i * 0.44, m = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.25, 3, 8).rotateX(N / 2), P.paint(Q.tarp)); m.scale.set(1.15, 0.8, 1); m.position.set(x, 0.17, (r() - 0.5) * 0.3); m.rotation.y = (r() - 0.5) * 0.1; g.add(m); for (const e of [-0.45, 0.42]) P.box(g, '#a58a62', 0.42, 0.03, 0.03, x, 0.335, e); }
  for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35 + r() * 0.35, 0.4 + r() * 0.4, 0.02, 9), P.paint(Q.lime)); m.position.set(-3.9 + r() * 7.8, 0.055 + i * 0.001, (r() - 0.5) * 1.9); g.add(m); }
  return g;
}
// their hard hats and boots, set down in rows as they were taken off
export function helmets() {
  const g = grp(); for (let i = 0; i < 19; i++) { const x = -1.8 + (i % 7) * 0.6, z = -0.7 + Math.floor(i / 7) * 0.75, t = i * 2.4; const m = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 6, 0, N * 2, 0, N / 2), P.paint(i % 5 === 2 ? Q.hat2 : Q.hat)); m.scale.set(1, 0.95, 1.18); m.position.set(x, 0.015, z); m.rotation.y = t; g.add(m); P.cyl(g, i % 5 === 2 ? Q.hat2 : Q.hat, 0.17, 0.17, 0.014, x, 0.014, z, 0, 0, 0, 14); for (const s of [-1, 1]) { P.box(g, '#4a3626', 0.09, 0.2, 0.11, x + s * 0.075, 0.1, z + 0.33); P.box(g, '#4a3626', 0.09, 0.08, 0.16, x + s * 0.075, 0.04, z + 0.25); } }
  return g;
}
// their bags, coveralls and life jackets, thrown in a heap by a drum that papers were burnt in
export function belongings() {
  const g = grp(); let k = 5; const r = () => (k = (k * 16807) % 2147483647) / 2147483647; const cols = [Q.vest, '#3d4f63', '#4b4a3c', Q.vest, '#6a5a44', '#2f3b46'];
  for (let i = 0; i < 26; i++) { const a = r() * 7, d = Math.sqrt(r()) * 1.25, y = (1.25 - d) * 0.42, m = new THREE.Mesh(i % 3 ? new THREE.CapsuleGeometry(0.15 + r() * 0.06, 0.36, 3, 8).rotateZ(N / 2) : new THREE.BoxGeometry(0.42, 0.13, 0.5), P.paint(cols[i % 6])); m.position.set(Math.cos(a) * d, 0.13 + y * r(), Math.sin(a) * d); m.rotation.set((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7); g.add(m); }
  P.cyl(g, Q.rust, 0.29, 0.29, 0.85, 1.85, 0.42, 0.2, 0, 0, 0, 16); P.cyl(g, COL.black, 0.26, 0.26, 0.02, 1.85, 0.84, 0.2, 0, 0, 0, 16); for (let i = 0; i < 7; i++) P.box(g, Q.lime, 0.2, 0.006, 0.28, 1.2 + r() * 1.3, 0.02 + i * 0.001, -0.7 + r() * 0.6, 0, r() * 6);
  return g;
}
