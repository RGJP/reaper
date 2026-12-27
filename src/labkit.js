// What a sealed medical site is furnished with (lab.js): hospital beds, isolation cells, pressure chambers, glove-box cabinets, air lines,
// steel tables, bodies in their bags. Each is built into `g` at x, y, z, turned by yaw; its head, or its back, is towards -z.
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import * as R from './rigparts.js';

const N = Math.PI, { COL } = P, STEEL = COL.steel, WHITE = '#d7dad8', PANEL = '#b7bcba', DARK = '#242526', LINEN = '#d2d6d2', BLANKET = '#6f7f86', BAG = '#1d1e1f', SCREEN = '#13211f';
const at = (g, x, y, z, yaw = 0) => { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.y = yaw; g.add(q); return q; };
const blob = (g, c, x, y, z, a, b, d, seg = 14) => { const m = K.add(g, new THREE.SphereGeometry(1, seg, 9), c, x, y, z); m.scale.set(a, b, d); return m; };
const castors = (q, w, l, h) => { for (const a of [-w, w]) for (const b of [-l, l]) { R.rod(q, STEEL, 0.022, [a, 0.1, b], [a, h, b], 6); P.cyl(q, DARK, 0.055, 0.055, 0.035, a, 0.055, b, 0, 0, N / 2, 10); } };

export function drip(g, x, y, z) {
  const q = at(g, x, y, z); P.cyl(q, DARK, 0.17, 0.19, 0.04, 0, 0.04, 0, 0, 0, 0, 10); R.rod(q, STEEL, 0.013, [0, 0.05, 0], [0, 1.95, 0], 6); R.rod(q, STEEL, 0.009, [-0.12, 1.95, 0], [0.12, 1.95, 0], 5);
  P.box(q, '#c9d8d6', 0.1, 0.19, 0.035, 0.1, 1.82, 0); P.box(q, WHITE, 0.13, 0.2, 0.1, 0, 1.25, 0.06); P.box(q, SCREEN, 0.09, 0.05, 0.005, 0, 1.3, 0.113); R.rod(q, '#c9d8d6', 0.005, [0.1, 1.72, 0], [0.03, 1.3, 0.07], 4);
}
export function monitor(g, x, y, z, yaw = 0) { // pulse and breath, on a pole
  const q = at(g, x, y, z, yaw); P.cyl(q, DARK, 0.18, 0.2, 0.04, 0, 0.04, 0, 0, 0, 0, 10); R.rod(q, STEEL, 0.018, [0, 0.05, 0], [0, 1.3, 0], 6); P.box(q, WHITE, 0.38, 0.3, 0.09, 0, 1.42, 0); P.box(q, SCREEN, 0.32, 0.23, 0.006, 0, 1.43, 0.048);
  for (const [i, c] of ['#5f9a72', '#8a8f55', '#6f8f9f'].entries()) for (let k = 0; k < 5; k++) P.box(q, c, 0.034, 0.006, 0.003, -0.13 + k * 0.042, 1.5 - i * 0.06 + (k === 2 ? 0.018 : 0), 0.053);
}
// how: '' made up, 'used' with the covers thrown back, 'held' with straps, 'dead' someone under the sheet
export function bed(g, x, y, z, yaw = 0, how = '') {
  const q = at(g, x, y, z, yaw); castors(q, 0.38, 0.85, 0.45); P.box(q, STEEL, 0.86, 0.06, 2.0, 0, 0.47, 0); P.box(q, LINEN, 0.84, 0.14, 1.92, 0, 0.57, 0); P.box(q, WHITE, 0.52, 0.09, 0.34, 0, 0.685, -0.74, -0.12);
  P.box(q, PANEL, 0.9, 0.52, 0.045, 0, 0.78, -1.02); P.box(q, PANEL, 0.9, 0.34, 0.045, 0, 0.68, 1.02); for (const s of [-1, 1]) { for (const h of [0.72, 0.84]) R.rod(q, STEEL, 0.013, [s * 0.46, h, -0.65], [s * 0.46, h, 0.35], 6); for (const l of [-0.65, -0.15, 0.35]) R.rod(q, STEEL, 0.013, [s * 0.46, 0.47, l], [s * 0.46, 0.84, l], 6); }
  if (how === 'dead') { blob(q, LINEN, 0, 0.68, -0.72, 0.14, 0.13, 0.17); blob(q, LINEN, 0, 0.66, -0.2, 0.28, 0.17, 0.5); blob(q, LINEN, 0, 0.65, 0.45, 0.22, 0.13, 0.58); return; }
  P.box(q, BLANKET, 0.88, 0.045, how === 'used' ? 0.6 : 1.15, how === 'used' ? 0.05 : 0, 0.66, how === 'used' ? 0.6 : 0.36, 0, how === 'used' ? 0.16 : 0); if (how === 'held') for (const l of [-0.3, 0.15, 0.7]) { P.box(q, '#4a3a2a', 0.92, 0.02, 0.06, 0, 0.69, l); P.box(q, STEEL, 0.07, 0.028, 0.075, 0.2, 0.69, l); }
}
export function bodyBag(g, x, y, z, yaw = 0) {
  const q = at(g, x, y, z, yaw); P.box(q, BAG, 0.58, 0.05, 2.0, 0, 0.03, 0); blob(q, BAG, 0, 0.1, -0.76, 0.15, 0.13, 0.2); blob(q, BAG, 0, 0.1, -0.22, 0.27, 0.17, 0.52); blob(q, BAG, 0, 0.09, 0.48, 0.21, 0.13, 0.55);
  for (const s of [-1, 1]) for (const l of [-0.6, 0, 0.6]) P.box(q, '#3a3d3a', 0.05, 0.02, 0.2, s * 0.3, 0.05, l); P.box(q, '#c9c5b6', 0.09, 0.01, 0.14, 0.18, 0.2, 0.42, 0, 0, -0.5);
}
export function gurney(g, x, y, z, yaw = 0, load = true) { const q = at(g, x, y, z, yaw); castors(q, 0.27, 0.75, 0.78); P.box(q, STEEL, 0.6, 0.04, 2.0, 0, 0.78, 0); P.box(q, STEEL, 0.5, 0.02, 1.4, 0, 0.3, 0); for (const e of [-1, 1]) R.rod(q, STEEL, 0.015, [-0.27, 0.95, e * 1.0], [0.27, 0.95, e * 1.0], 6); if (load) bodyBag(q, 0, 0.8, 0); else { P.box(q, '#2f3a40', 0.56, 0.07, 1.9, 0, 0.835, 0); } }
// cloth on a rail, in folds, from z0 to z1
export function curtain(g, x, y, z0, z1, c = '#7f918f') { const n = Math.max(4, Math.round((z1 - z0) / 0.2)), l = (z1 - z0) / n; R.rod(g, STEEL, 0.015, [x, y + 2.2, z0], [x, y + 2.2, z1], 6); for (const z of [z0, z1]) R.rod(g, STEEL, 0.01, [x, y + 2.2, z], [x, y + 4.15, z], 5); for (let i = 0; i < n; i++) P.box(g, c, 0.018, 1.82, l * 1.1, x, y + 1.27, z0 + (i + 0.5) * l, 0, i % 2 ? 0.42 : -0.42); }

// A pressure chamber for treating divers, lying along x: 4.8 long, portholes down both sides, its door at the +x end.
export function chamber(g, x, y, z, yaw = 0) {
  const q = at(g, x, y, z, yaw), r = 1.12, h = 1.35; P.cyl(q, WHITE, r, r, 4.0, 0, h, 0, 0, 0, N / 2, 32); blob(q, WHITE, -2.0, h, 0, 0.42, r, r, 24); P.cyl(q, STEEL, r + 0.07, r + 0.07, 0.16, 2.02, h, 0, 0, 0, N / 2, 32); for (const a of [-1.9, -0.65, 0.65]) P.cyl(q, STEEL, r + 0.035, r + 0.035, 0.1, a, h, 0, 0, 0, N / 2, 32);
  P.cyl(q, PANEL, 0.8, 0.8, 0.1, 2.14, h, 0, 0, 0, N / 2, 28); K.add(q, new THREE.TorusGeometry(0.26, 0.022, 6, 22).rotateY(N / 2), '#8e2f28', 2.27, h, 0); for (const a of [0, 1, 2]) P.box(q, '#8e2f28', 0.02, 0.5, 0.03, 2.27, h, 0, a * N / 3); R.rod(q, STEEL, 0.03, [2.18, h, 0], [2.29, h, 0], 8); for (const s of [-1, 1]) P.box(q, STEEL, 0.12, 0.2, 0.16, 2.12, h + s * 0.45, -0.86);
  for (const s of [-1, 1]) for (const a of [-1.28, 0, 1.28]) { const u = h + 0.32, w = s * Math.sqrt(r * r - 0.32 * 0.32); P.cyl(q, STEEL, 0.26, 0.26, 0.16, a, u, w, N / 2, 0, 0, 20); P.cyl(q, '#31454b', 0.18, 0.18, 0.17, a, u, w + s * 0.004, N / 2, 0, 0, 20); }
  for (const a of [-1.3, 1.3]) { P.box(q, DARK, 0.3, 0.5, 1.7, a, 0.25, 0); } R.rod(q, '#4f6a78', 0.05, [-1.6, h + r + 0.12, 0.3], [1.6, h + r + 0.12, 0.3], 8); R.rod(q, '#7d5138', 0.035, [-1.6, h + r + 0.1, 0.12], [1.6, h + r + 0.1, 0.12], 8); for (const a of [-1.2, 0.2, 1.2]) R.rod(q, STEEL, 0.03, [a, h + r - 0.05, 0.3], [a, h + r + 0.12, 0.3], 6); R.rod(q, '#4f6a78', 0.05, [-1.6, h + r + 0.12, 0.3], [-1.6, 4.2, 0.3], 8);
  // the attendant's panel: gauges, valves, a seat
  P.box(q, PANEL, 1.3, 1.5, 0.35, -0.2, 0.85, 1.72); P.box(q, DARK, 1.2, 0.62, 0.02, -0.2, 1.2, 1.9); for (let i = 0; i < 4; i++) { P.cyl(q, WHITE, 0.1, 0.1, 0.02, -0.65 + i * 0.3, 1.32, 1.915, N / 2, 0, 0, 16); P.box(q, '#8e2f28', 0.008, 0.075, 0.004, -0.65 + i * 0.3, 1.34, 1.928, 0, 0, i * 0.7 - 1); P.cyl(q, i % 2 ? '#4f6a78' : '#7d5138', 0.04, 0.04, 0.06, -0.65 + i * 0.3, 1.03, 1.93, N / 2, 0, 0, 10); }
}
// A sealed cabinet that is worked in through its gloves, from both sides: 2.4 long, its air drawn off through the ceiling (top)
export function isolator(g, x, y, z, yaw = 0, top = 4.2) {
  const q = at(g, x, y, z, yaw); for (const a of [-1.1, 1.1]) for (const b of [-0.32, 0.32]) P.box(q, STEEL, 0.05, 0.85, 0.05, a, 0.425, b); P.box(q, STEEL, 2.2, 0.03, 0.62, 0, 0.25, 0); P.box(q, WHITE, 2.4, 0.12, 0.95, 0, 0.9, 0); P.box(q, WHITE, 2.4, 0.16, 0.52, 0, 1.82, 0); for (const a of [-1.17, 1.17]) P.box(q, WHITE, 0.06, 0.82, 0.72, a, 1.36, 0); P.box(q, '#2a3336', 2.28, 0.76, 0.06, 0, 1.36, 0);
  for (const s of [-1, 1]) { P.box(q, '#3a4a4f', 2.28, 0.86, 0.025, 0, 1.36, s * 0.33, -s * 0.24); for (const a of [-0.8, -0.38, 0.38, 0.8]) { P.cyl(q, STEEL, 0.125, 0.125, 0.05, a, 1.2, s * 0.385, N / 2 - s * 0.24, 0, 0, 16); P.cyl(q, BAG, 0.095, 0.06, 0.3, a, 1.1, s * 0.5, s * 0.9, 0, 0, 10); } }
  P.box(q, STEEL, 0.75, 0.34, 0.5, 0, 2.07, 0); R.rod(q, STEEL, 0.15, [0, 2.2, 0], [0, top, 0], 14); P.cyl(q, STEEL, 0.19, 0.19, 0.06, 0, 2.8, 0, 0, 0, 0, 14); P.box(q, DARK, 0.3, 0.16, 0.03, 0.85, 1.83, 0.27); P.box(q, '#8a8f55', 0.1, 0.03, 0.005, 0.85, 1.85, 0.288); P.box(q, STEEL, 0.4, 0.5, 0.5, 1.4, 1.3, 0);
}
// the coiled line a sealed suit is fed through, down from its rail in the ceiling
export function airLine(g, x, y, z, top = 4.2, c = '#a5822f') { let a = [x, y + top, z]; for (let i = 1; i <= 34; i++) { const t = i / 34, k = t * 4.5 * N * 2, r = 0.09 * Math.min(1, t * 6), b = [x + Math.cos(k) * r, y + top - 0.25 - t * 2.1, z + Math.sin(k) * r]; R.rod(g, c, 0.014, a, b, 5); a = b; } P.cyl(g, STEEL, 0.03, 0.025, 0.12, a[0], a[1] - 0.05, a[2], 0, 0, 0, 8); }
export function suit(g, x, y, z, yaw = 0, c = '#aab8be') { // hung up by its hood
  const q = at(g, x, y, z, yaw), limb = (r0, r1, a, b) => { const m = R.rod(q, c, r0, a, b, 9, false); return m; }; R.rod(q, STEEL, 0.01, [0, 1.98, 0], [0, 2.2, 0], 5); blob(q, c, 0, 1.78, 0, 0.17, 0.21, 0.17); blob(q, '#2c3538', 0, 1.79, 0.065, 0.13, 0.13, 0.12); const t = P.cyl(q, c, 0.21, 0.25, 0.72, 0, 1.27, 0, 0, 0, 0, 14); t.scale.z = 0.62; blob(q, c, 0, 1.6, 0, 0.23, 0.1, 0.14); blob(q, c, 0, 0.92, 0, 0.24, 0.1, 0.15);
  for (const s of [-1, 1]) { limb(0.085, 0, [s * 0.2, 1.6, 0], [s * 0.31, 1.0, 0.03]); P.box(q, DARK, 0.09, 0.2, 0.07, s * 0.32, 0.9, 0.03); limb(0.1, 0, [s * 0.11, 0.95, 0], [s * 0.13, 0.28, 0]); P.box(q, DARK, 0.12, 0.13, 0.28, s * 0.13, 0.2, 0.05); } P.cyl(q, DARK, 0.04, 0.04, 0.05, 0.14, 1.15, 0.15, N / 2, 0, 0, 10);
}
export function steelTable(g, x, y, z, yaw = 0, load = false, top = 4.2) { // for looking into why someone died: a rim, a drain, a sink at its foot, a lamp over it
  const q = at(g, x, y, z, yaw); P.box(q, STEEL, 0.34, 0.8, 0.9, 0, 0.4, 0); P.box(q, PANEL, 0.86, 0.05, 2.22, 0, 0.85, 0); for (const s of [-1, 1]) { P.box(q, STEEL, 0.03, 0.06, 2.25, s * 0.43, 0.9, 0); P.box(q, STEEL, 0.83, 0.06, 0.03, 0, 0.9, s * 1.11); } P.box(q, STEEL, 0.7, 0.3, 0.5, 0, 0.72, 1.4); P.box(q, DARK, 0.58, 0.01, 0.38, 0, 0.876, 1.4); R.pipe(q, STEEL, 0.018, [[0, 0.87, 1.6], [0, 1.2, 1.6], [0, 1.2, 1.42]], 6, false); if (load) bodyBag(q, 0, 0.88, -0.05);
  R.rod(q, STEEL, 0.03, [0.5, top, 0], [0.5, 2.75, 0], 8); R.rod(q, STEEL, 0.025, [0.5, 2.75, 0], [0.05, 2.45, 0], 8); P.cyl(q, WHITE, 0.16, 0.34, 0.14, 0, 2.36, 0, 0, 0, 0, 24); P.cyl(q, '#d9dcd2', 0.29, 0.29, 0.01, 0, 2.286, 0, 0, 0, 0, 24);
}
export function counter(g, x0, x1, y, z, seed = 5) { // a bench along a wall that lies to -z, and what is used at it
  let k = seed; const r = () => (k = (k * 16807) % 2147483647) / 2147483647, l = x1 - x0, m = (x0 + x1) / 2; P.box(g, PANEL, l, 0.84, 0.66, m, y + 0.42, z); P.box(g, DARK, l + 0.04, 0.05, 0.74, m, y + 0.865, z + 0.02); for (let x = x0 + 0.5; x < x1; x += 1) { P.box(g, STEEL, 0.012, 0.7, 0.012, x, y + 0.45, z + 0.336); P.box(g, STEEL, 0.2, 0.02, 0.03, x - 0.3, y + 0.68, z + 0.35); } const h = y + 0.89;
  for (let x = x0 + 0.45; x < x1 - 0.4; x += 0.95 + r() * 0.35) { const w = r(); if (w < 0.24) { P.box(g, WHITE, 0.5, 0.32, 0.5, x, h + 0.16, z); P.cyl(g, DARK, 0.17, 0.17, 0.02, x, h + 0.33, z, 0, 0, 0, 18); P.box(g, SCREEN, 0.16, 0.06, 0.01, x + 0.1, h + 0.1, z + 0.253); }
    else if (w < 0.45) { P.box(g, DARK, 0.18, 0.03, 0.24, x, h + 0.015, z); P.box(g, WHITE, 0.05, 0.3, 0.05, x, h + 0.17, z - 0.09); P.box(g, WHITE, 0.07, 0.08, 0.2, x, h + 0.3, z - 0.01); R.rod(g, STEEL, 0.02, [x, h + 0.26, z + 0.05], [x, h + 0.16, z + 0.05], 8); R.rod(g, DARK, 0.022, [x, h + 0.33, z + 0.08], [x, h + 0.42, z + 0.16], 8); P.box(g, DARK, 0.12, 0.012, 0.12, x, h + 0.12, z + 0.03); }
    else if (w < 0.7) { P.box(g, STEEL, 0.36, 0.02, 0.2, x, h + 0.05, z + 0.05); for (let i = 0; i < 6; i++) P.cyl(g, i % 3 ? '#c9d3d0' : '#7a4a30', 0.014, 0.014, 0.13, x - 0.14 + i * 0.056, h + 0.075, z + 0.05, 0, 0, 0, 7); } else { P.box(g, WHITE, 0.4, 0.42, 0.36, x, h + 0.21, z - 0.08); P.box(g, SCREEN, 0.3, 0.18, 0.01, x, h + 0.27, z + 0.103); } }
}
export function shower(g, x, y, z) { for (const a of [-0.7, 0.7]) for (const b of [-0.7, 0.7]) P.box(g, STEEL, 0.05, 2.3, 0.05, x + a, y + 1.15, z + b); for (const h of [0.05, 2.28]) { for (const s of [-0.7, 0.7]) { P.box(g, STEEL, 1.4, 0.05, 0.05, x, y + h, z + s); P.box(g, STEEL, 0.05, 0.05, 1.4, x + s, y + h, z); } } P.box(g, DARK, 1.34, 0.02, 1.34, x, y + 0.02, z); for (let i = 0; i < 7; i++) P.box(g, STEEL, 1.3, 0.015, 0.03, x, y + 0.036, z - 0.6 + i * 0.2); R.pipe(g, STEEL, 0.025, [[x, y + 4.2, z], [x, y + 2.35, z]], 8, false); P.cyl(g, STEEL, 0.05, 0.16, 0.06, x, y + 2.32, z, 0, 0, 0, 16); for (const h of [1.0, 1.6]) P.cyl(g, STEEL, 0.05, 0.03, 0.08, x - 0.64, y + h, z, 0, 0, -N / 2, 8); }
export function dewar(g, x, y, z, s = 1) { P.cyl(g, PANEL, 0.3 * s, 0.3 * s, 0.75 * s, x, y + 0.45 * s, z, 0, 0, 0, 22); blob(g, PANEL, x, y + 0.82 * s, z, 0.3 * s, 0.13 * s, 0.3 * s, 20); P.cyl(g, DARK, 0.09 * s, 0.11 * s, 0.14 * s, x, y + 0.98 * s, z, 0, 0, 0, 14); P.cyl(g, STEEL, 0.31 * s, 0.31 * s, 0.04, x, y + 0.6 * s, z, 0, 0, 0, 22); P.cyl(g, DARK, 0.34 * s, 0.34 * s, 0.05, x, y + 0.06, z, 0, 0, 0, 18); for (const a of [-1, 1]) R.rod(g, STEEL, 0.012, [x + a * 0.2 * s, y + 0.86 * s, z], [x + a * 0.12 * s, y + 1.0 * s, z], 5); }

// ---------------- signs: painted on a sheet of tiles, 4 across, 8 down ----------------
export const SIGN = { level: 0, staff: 6, bio: 7, suit: 8, fume: 9, cold: 10, valve: 11, cell: 12 };
const NAMES = [['DIVE LOCK', 'DECONTAMINATION'], ['CONTROL', 'OPERATIONS'], ['CLINICAL WARD', 'ISOLATION'], ['CONTAINMENT', 'BIOSAFETY LEVEL 4'], ['COLD STORAGE', 'SPECIMENS'], ['PUMP HALL', 'SEA VALVES']];
let sheet = null;
export function signSheet() {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'), W = 256, H = 128; x.textBaseline = 'middle';
  const tile = (n, bg, draw) => { x.save(); x.translate((n % 4) * W, Math.floor(n / 4) * H); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.fillStyle = bg; x.fillRect(0, 0, W, H); draw(); x.restore(); };
  const text = (s, a, b, size, col, bold = true, w = 1000) => { x.fillStyle = col; x.font = `${bold ? 'bold ' : ''}${size}px "Arial Narrow", Arial, sans-serif`; x.fillText(s, a, b, w); };
  const trefoil = (a, b, r, col) => { x.strokeStyle = col; x.lineWidth = r * 0.17; for (let i = 0; i < 3; i++) { const t = -Math.PI / 2 + i * Math.PI * 2 / 3; x.beginPath(); x.arc(a + Math.cos(t) * r * 0.46, b + Math.sin(t) * r * 0.46, r * 0.42, t + 0.55, t - 0.55 + Math.PI * 2); x.stroke(); } x.lineWidth = r * 0.09; x.beginPath(); x.arc(a, b, r * 0.42, 0, 7); x.stroke(); x.fillStyle = col; x.beginPath(); x.arc(a, b, r * 0.1, 0, 7); x.fill(); };
  NAMES.forEach(([a, b], i) => tile(i, '#c3c6c0', () => { x.fillStyle = '#2c3336'; x.fillRect(0, 0, 78, H); text(String(i + 1), 22, 68, 78, '#c3c6c0'); text(a, 90, 50, 27, '#2c3336', true, 156); text(b, 90, 84, 16, '#4a5257', false, 156); }));
  const warn = (n, head, col, l1, l2, bio) => tile(n, '#c3c6c0', () => { x.fillStyle = col; x.fillRect(0, 0, W, 36); text(head, 12, 20, 25, col === '#b98f22' ? '#1c1d1d' : '#d8dad4'); if (bio) trefoil(46, 82, 34, '#1c1d1d'); text(l1, bio ? 92 : 14, 66, 21, '#1c1d1d', true, bio ? 156 : 230); text(l2, bio ? 92 : 14, 96, 16, '#3a3f40', false, bio ? 156 : 230); x.strokeStyle = '#1c1d1d'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, W - 3, H - 3); });
  warn(6, 'RESTRICTED AREA', '#7d2a22', 'AUTHORISED PERSONNEL ONLY', 'Badge and escort required'); warn(7, 'BIOHAZARD', '#b98f22', 'NO ENTRY', 'Isolation in force', true); warn(8, 'WARNING', '#b98f22', 'SEALED SUIT REQUIRED', 'Connect air line before entry', true); warn(9, 'DANGER', '#7d2a22', 'FUMIGATION IN PROGRESS', 'Toxic vapour. Run fans before entry'); warn(10, 'CAUTION', '#b98f22', 'SPECIMENS -80 C', 'Cryogenic gloves required', true); warn(11, 'DANGER', '#7d2a22', 'EMERGENCY FLOODING', 'Loss of containment only. No return');
  for (let i = 0; i < 8; i++) tile(12 + i, '#c3c6c0', () => { text(`CELL 0${i + 1}`, 18, 48, 46, '#2c3336'); text(i % 3 === 1 ? 'DECEASED' : 'OBSERVATION', 18, 94, 26, i % 3 === 1 ? '#7d2a22' : '#4a5257', false); });
  sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4; return sheet;
}
export function signGeometry(n, w, h, round = 0) { // flat, or wrapped round a column of that radius, its middle towards +z
  const g = round ? new THREE.CylinderGeometry(round, round, h, 8, 1, true, -w / round / 2, w / round) : new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, ((n % 4) + 0.006 + uv.getX(i) * 0.988) / 4, 1 - (Math.floor(n / 4) + 0.012 + (1 - uv.getY(i)) * 0.976) / 8); return g;
}