// What an oil field at sea is made of: the lattice legs a platform stands on, a derrick, pressure vessels and columns, wellheads,
// pipework with its valves, coolers, cranes, lifeboats on their davits, a helideck. Each is a group standing on y = 0 (oilrig.js
// puts them down); long thin things are open tubes of few sides, for there are a great many of them.
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import { cage } from './cage.js';

const { COL } = P, N = Math.PI, grp = () => new THREE.Group(), V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const C = {
  leg: '#b18c33', brace: '#a5863b', splash: '#74452b', growth: '#3c4634', girder: '#66706f', under: '#4d5657',
  green: ['#53645a', '#4e5f55', '#586a5f'], red: ['#70483d', '#6a4338', '#764d42'], grey: ['#606a6d', '#5a6467', '#667073'],
  walk: '#b7973a', rail: '#bf9530', white: '#c8cac2', white2: '#b6b9b1', vessel: '#b3b6af', dark: '#33393b', steel: '#7b8487', zinc: '#959da0',
  tower: '#9c4334', towerW: '#c4c6be', pipe: '#8b9391', pipeY: '#ad8b35', pipeR: '#873d2f', pipeB: '#47657a', pipeG: '#4d6b52', orange: '#c05a22', heli: '#3d5a49', rust: '#6d4029', module: '#aeb4b0', module2: '#7f929b',
};
P.made({ chipped: [C.leg, C.brace, C.splash, C.rust], corrugated: [C.module, C.module2], bark: [C.growth], paint: [C.girder, C.under, ...C.green, ...C.red, ...C.grey, C.tower, C.towerW, C.heli, C.walk, C.rail, C.white, C.white2, C.vessel, C.dark, C.steel, C.zinc, C.pipe, C.pipeY, C.pipeR, C.pipeB, C.pipeG, C.orange] });

// ---------------- pieces ----------------
const _q = new THREE.Quaternion(), _d = V(0, 0, 0);
export function rod(g, c, r, a, b, seg = 6, open = true) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = _d.length(), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, seg, 1, open), P.paint(c));
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.quaternion.copy(_q.setFromUnitVectors(UP, _d.divideScalar(l))); g.add(m); return m;
}
// a run of pipe through points, a ball in each bend, a flange at either end
export function pipe(g, c, r, pts, seg = 10, flange = true) {
  for (let i = 0; i + 1 < pts.length; i++) { rod(g, c, r, pts[i], pts[i + 1], seg); if (i) K.add(g, new THREE.SphereGeometry(r * 1.03, seg, 6), c, ...pts[i]); }
  if (flange) for (const [a, b] of [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]]) { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().multiplyScalar(0.05); rod(g, C.steel, r * 1.5, a, [a[0] + d.x, a[1] + d.y, a[2] + d.z], 12, false); }
}
export function beam(g, c, along, len, x, y, z, w, h) { // an I-beam, its middle at x, y, z
  const s = (a, b, u, v) => (along === 'x' ? P.box(g, c, len, b, a, x, y + v, z + u) : P.box(g, c, a, b, len, x + u, y + v, z));
  s(0.05, h, 0, 0); s(w, 0.06, 0, h / 2 - 0.03); s(w, 0.06, 0, -h / 2 + 0.03);
}
// a hand-wheel valve in a pipe that runs along x or z
export function valve(g, x, y, z, along = 'x', r = 0.16, c = C.pipeR) {
  const t = along === 'x' ? [0, 0, N / 2] : [N / 2, 0, 0]; P.cyl(g, C.dark, r * 1.35, r * 1.35, r * 2.6, x, y, z, ...t, 10); for (const s of [-1, 1]) P.cyl(g, C.steel, r * 1.9, r * 1.9, 0.05, x + (along === 'x' ? s * r * 1.35 : 0), y, z + (along === 'x' ? 0 : s * r * 1.35), ...t, 12);
  P.cyl(g, C.steel, 0.03, 0.05, r * 3.4, x, y + r * 1.9, z, 0, 0, 0, 8); K.add(g, new THREE.TorusGeometry(r * 1.5, 0.018, 5, 14), c, x, y + r * 3.4, z, N / 2); for (const a of [0, N / 2]) P.box(g, c, r * 3, 0.02, 0.025, x, y + r * 3.4, z, 0, a);
}
// a tower of four corner posts leaning in, braced crosswise bay by bay; its foot in the middle at (x, y, z)
export function lattice(g, x, y, z, h, w0, w1, bays, r, colour, thin = 0.5) {
  const at = (t, i) => { const w = w0 + (w1 - w0) * t, s = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i & 3]; return [x + s[0] * w, y + h * t, z + s[1] * w]; };
  let t = 0; const L = []; for (let k = 0; k < bays; k++) L.push(1.25 - 0.5 * k / bays); const sum = L.reduce((a, b) => a + b, 0);
  for (let k = 0; k < bays; k++) {
    const u = t + L[k] / sum, c = colour(k);
    for (let i = 0; i < 4; i++) { rod(g, c, r, at(t, i), at(u, i), 6); rod(g, c, r * thin, at(t, i), at(u, i + 1), 4); rod(g, c, r * thin, at(t, i + 1), at(u, i), 4); rod(g, c, r * thin, at(u, i), at(u, i + 1), 4); }
    t = u;
  }
}

// ---------------- the drilling rig ----------------
export const DERRICK = 33; // from the drill floor to the crown
export function derrick() {
  const g = grp(), H = DERRICK, band = (k) => (k % 2 ? C.towerW : C.tower); lattice(g, 0, 0, 0, H, 4.6, 1.15, 8, 0.15, band, 0.5);
  // the crown: a platform with its rail, the sheaves, a mast light
  P.box(g, C.dark, 3.1, 0.14, 3.1, 0, H + 0.05, 0); K.rail(g, [-1.5, -1.5], [1.5, -1.5], H + 0.1, 1, C.rail); K.rail(g, [-1.5, 1.5], [1.5, 1.5], H + 0.1, 1, C.rail); K.rail(g, [-1.5, -1.5], [-1.5, 1.5], H + 0.1, 1, C.rail); K.rail(g, [1.5, -1.5], [1.5, 1.5], H + 0.1, 1, C.rail);
  for (let i = 0; i < 5; i++) P.cyl(g, i % 2 ? C.steel : C.dark, 0.55, 0.55, 0.1, -0.4 + i * 0.2, H + 0.6, 0, 0, 0, N / 2, 18); for (const s of [-1, 1]) P.box(g, C.tower, 0.14, 1.0, 0.5, s * 0.68, H + 0.5, 0); rod(g, C.steel, 0.04, [1.2, H, 1.2], [1.2, H + 3.2, 1.2], 6);
  // the travelling block on its lines, the hook, and the top drive on its rails
  const yb = 16.5; for (const s of [-0.34, -0.17, 0, 0.17, 0.34]) for (const e of [-0.2, 0.2]) rod(g, '#1b1c1c', 0.018, [s, H + 0.5, e], [s * 0.9, yb + 1.2, e * 1.4], 4);
  P.box(g, C.walk, 1.0, 1.7, 0.6, 0, yb + 0.6, 0); for (let i = 0; i < 4; i++) P.cyl(g, C.dark, 0.5, 0.5, 0.08, -0.3 + i * 0.2, yb + 1.0, 0, 0, 0, N / 2, 16); P.cyl(g, C.dark, 0.16, 0.22, 0.6, 0, yb - 0.5, 0, 0, 0, 0, 12); K.add(g, new THREE.TorusGeometry(0.3, 0.08, 8, 14, 4.4), C.dark, 0, yb - 1.0, 0, 0, N / 2, -2.6);
  P.box(g, C.pipeB, 1.1, 2.4, 0.9, 0, yb - 2.9, 0); P.cyl(g, C.steel, 0.26, 0.26, 0.9, 0.55, yb - 2.2, 0.35, 0, 0, 0, 12); P.cyl(g, C.steel, 0.12, 0.12, 0.9, 0, yb - 4.4, 0, 0, 0, 0, 10); for (const s of [-1, 1]) { rod(g, C.zinc, 0.07, [s * 0.75, 0, -0.75], [s * 0.75, H - 2, -0.75], 5); P.box(g, C.dark, 0.2, 0.3, 0.7, s * 0.7, yb - 2.8, -0.45); }
  rod(g, C.zinc, 0.075, [0, 0, 0], [0, yb - 4.7, 0], 8); // the drill string, down through the table
  { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14; p.push(V(0.5 + 2.4 * t, yb - 2.2 - Math.sin(t * N) * 6.5 + t * 1.5, 0.4 + t * 2.4)); } K.add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 20, 0.07, 6), '#1b1c1c', 0, 0, 0); } // the mud hose
  // the monkey board, and stands of pipe leaning in its fingers
  const ym = 18.6, wm = 4.6 - 3.45 * ym / H; P.box(g, C.grey[0], wm * 1.7, 0.08, 1.1, 0, ym, wm - 0.4); for (let i = 0; i < 8; i++) P.box(g, C.rail, 0.06, 0.08, 1.7, -wm * 0.75 + i * wm * 0.215, ym + 0.02, wm - 1.75); K.rail(g, [-wm * 0.85, wm + 0.1], [wm * 0.85, wm + 0.1], ym, 1, C.rail);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) rod(g, k % 2 ? '#5c5f5e' : '#6a5a4c', 0.065, [s * (1.5 + i * 0.21), 0.12, 2.0 + k * 0.2], [s * (0.62 + i * 0.19), ym + 1.8, 1.05 + k * 0.17], 5);
  // a ladder up one leg
  for (const s of [-0.2, 0.2]) rod(g, C.zinc, 0.025, [-4.75, 0, -4.1 + s], [-1.35, H, -1.0 + s], 4); for (let i = 0; i < 46; i++) { const t = (i + 0.5) / 46; P.box(g, C.zinc, 0.03, 0.03, 0.4, -4.75 + 3.4 * t, H * t, -4.1 + 3.1 * t); }
  return g;
}
// what stands on the floor round the hole: the rotary table, the draw-works and its brake, tongs hung on their lines, the driller's cabin
export function drillFloor() {
  const g = grp(); P.cyl(g, C.dark, 1.0, 1.05, 0.12, 0, 0.06, 0, 0, 0, 0, 24); P.cyl(g, C.steel, 0.62, 0.62, 0.16, 0, 0.09, 0, 0, 0, 0, 20); P.box(g, C.rust, 3.6, 0.03, 3.2, 0, 0.015, 0);
  P.box(g, C.grey[1], 4.4, 0.25, 1.9, 0, 0.13, -4.6); for (const s of [-1, 1]) { P.cyl(g, C.pipeG, 0.95, 0.95, 0.35, s * 1.35, 1.15, -4.6, 0, 0, N / 2, 20); P.box(g, C.pipeG, 0.4, 0.9, 1.5, s * 1.35, 0.5, -4.6); } P.cyl(g, '#2a2b2b', 0.6, 0.6, 2.4, 0, 1.15, -4.6, 0, 0, N / 2, 18); for (let i = 0; i < 9; i++) P.cyl(g, '#38393a', 0.63, 0.63, 0.1, -1.0 + i * 0.25, 1.15, -4.6, 0, 0, N / 2, 14); P.box(g, C.pipeB, 1.0, 1.1, 1.3, 2.3, 0.75, -4.6);
  for (const s of [-1, 1]) { rod(g, '#1b1c1c', 0.015, [s * 1.7, 1.25, 0.7], [s * 2.7, 9, 1.5], 4); P.box(g, C.pipeR, 1.4, 0.14, 0.16, s * 1.5, 1.2, 0.6, 0, s * 0.4); P.cyl(g, C.pipeR, 0.24, 0.24, 0.2, s * 0.85, 1.2, 0.35, 0, 0, 0, 10); }
  return g;
}
export function cabin(w = 3.4, d = 2.4, c = C.white) { // glass all round over a low wall
  const g = grp(); P.box(g, c, w, 1.0, d, 0, 0.5, 0); P.box(g, K.S.glass, w - 0.1, 1.0, d - 0.1, 0, 1.5, 0); P.box(g, c, w + 0.2, 0.35, d + 0.2, 0, 2.17, 0); for (const x of [-1, -0.33, 0.33, 1]) for (const s of [-1, 1]) P.box(g, c, 0.1, 1.0, 0.08, x * (w / 2 - 0.05), 1.5, s * (d / 2 - 0.02)); for (const z of [-0.33, 0.33]) for (const s of [-1, 1]) P.box(g, c, 0.08, 1.0, 0.1, s * (w / 2 - 0.02), 1.5, z * d);
  P.box(g, C.steel, 0.8, 0.4, 0.7, -w * 0.2, 2.55, 0); rod(g, C.steel, 0.02, [w * 0.35, 2.3, 0], [w * 0.35, 4.4, 0], 5); P.box(g, C.walk, w + 0.02, 0.14, d + 0.02, 0, 0.2, 0); return g;
}
// under the floor: the blow-out preventers, one on another over the well
export function bop(h) {
  const g = grp(); P.cyl(g, C.steel, 0.9, 1.0, 0.3, 0, 0.15, 0, 0, 0, 0, 20); let y = 0.3; for (const [r, k, c] of [[0.42, 0.5, C.steel], [0.62, 0.16, C.dark], [0.46, 0.55, C.pipeR], [0.62, 0.16, C.dark], [0.46, 0.55, C.pipeR], [0.62, 0.16, C.dark], [0.7, 0.95, C.pipeR], [0.5, 0.2, C.dark]]) { P.cyl(g, c, r, r, k, 0, y + k / 2, 0, 0, 0, 0, 18); y += k; }
  for (const k of [1.25, 1.95]) { P.box(g, C.pipeR, 2.7, 0.46, 0.55, 0, k, 0); for (const s of [-1, 1]) P.cyl(g, C.steel, 0.17, 0.17, 0.35, s * 1.5, k, 0, 0, 0, N / 2, 12); } P.cyl(g, C.pipe, 0.3, 0.3, h - y, 0, (h + y) / 2, 0, 0, 0, 0, 14);
  pipe(g, C.pipeB, 0.08, [[0.6, 1.25, 0.3], [0.6, 1.25, 1.5], [0.6, 0.3, 1.5], [3.4, 0.3, 1.5]], 8); valve(g, 2.0, 0.3, 1.5, 'x', 0.1); pipe(g, C.pipeY, 0.06, [[-0.6, 1.95, 0.3], [-0.6, 1.95, 1.8], [-0.6, h, 1.8]], 8, false); return g;
}
// a silo for cement or barite on four legs; an open mud tank with its stirrers; a pump on its skid; a rack of drill pipe
export function silo(r = 1.25, h = 5.4) {
  const g = grp(), y = 1.9; P.cyl(g, C.white, r, r, h - y - 0.5, 0, (h + y - 0.5) / 2, 0, 0, 0, 0, 22); P.cyl(g, C.white, r, 0.28, 1.2, 0, y - 0.6, 0, 0, 0, 0, 22); K.add(g, new THREE.SphereGeometry(r, 20, 6, 0, N * 2, 0, N / 2).scale(1, 0.4, 1), C.white2, 0, h - 0.5, 0); for (const k of [y + 0.1, h - 0.6]) P.cyl(g, C.steel, r + 0.02, r + 0.02, 0.07, 0, k, 0, 0, 0, 0, 22);
  for (let i = 0; i < 4; i++) { const a = N / 4 + i * N / 2; rod(g, C.steel, 0.09, [Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r, y + 0.4, Math.sin(a) * r], 8); P.box(g, C.steel, 0.35, 0.04, 0.35, Math.cos(a) * r, 0.02, Math.sin(a) * r); } pipe(g, C.pipe, 0.08, [[0, 0.75, 0], [0, 0.3, 0], [0, 0.3, r + 0.4]], 8); pipe(g, C.pipe, 0.06, [[r + 0.12, 0.3, 0], [r + 0.12, h - 0.1, 0], [0.2, h + 0.15, 0]], 8, false); return g;
}
export function mudTank(w, d, h) {
  const g = grp(); P.box(g, C.pipeB, w, h, d, 0, h / 2, 0); P.box(g, '#4a3d2f', w - 0.3, 0.03, d - 0.3, 0, h + 0.01, 0); for (let i = 0; i <= Math.round(w / 0.9); i++) for (const s of [-1, 1]) P.box(g, C.pipeB, 0.09, h, 0.09, -w / 2 + i * w / Math.round(w / 0.9), h / 2, s * (d / 2 + 0.04)); for (let i = 0; i <= Math.round(d / 0.9); i++) for (const s of [-1, 1]) P.box(g, C.pipeB, 0.09, h, 0.09, s * (w / 2 + 0.04), h / 2, -d / 2 + i * d / Math.round(d / 0.9));
  P.box(g, C.grey[2], w, 0.06, 0.9, 0, h + 0.12, 0); for (const s of [-1, 1]) { P.box(g, C.pipeG, 0.5, 0.45, 0.5, s * w * 0.26, h + 0.38, 0); P.cyl(g, C.pipeG, 0.2, 0.2, 0.6, s * w * 0.26, h + 0.85, 0, 0, 0, 0, 12); } K.rail(g, [-w / 2, 0.48], [w / 2, 0.48], h + 0.15, 0.95, C.rail); return g;
}
export function pump() {
  const g = grp(); P.box(g, C.dark, 4.6, 0.22, 1.9, 0, 0.11, 0); P.box(g, C.pipeR, 1.7, 1.15, 1.5, -1.2, 0.8, 0); P.cyl(g, C.pipeR, 0.62, 0.62, 1.3, -1.2, 1.35, 0, N / 2, 0, 0, 18); for (const z of [-0.45, 0, 0.45]) { P.cyl(g, C.steel, 0.17, 0.17, 1.0, 0.05, 0.75, z, 0, 0, N / 2, 12); P.box(g, C.dark, 0.45, 0.62, 0.36, 0.7, 0.75, z); P.cyl(g, C.steel, 0.12, 0.12, 0.2, 0.7, 1.14, z, 0, 0, 0, 10); }
  P.cyl(g, C.pipeY, 0.13, 0.13, 1.6, 0.98, 0.95, 0, N / 2, 0, 0, 12); K.add(g, new THREE.SphereGeometry(0.34, 14, 10), C.pipeY, 0.98, 1.4, -0.72); P.cyl(g, C.pipeG, 0.42, 0.42, 1.1, 1.75, 0.75, 0.2, 0, 0, N / 2, 16); for (let i = 0; i < 6; i++) P.box(g, C.pipeG, 0.95, 0.03, 0.9, 1.75, 0.5 + i * 0.1, 0.2); P.box(g, C.dark, 0.2, 0.9, 1.4, -2.15, 0.75, 0); return g;
}
export function pipeRack(L = 11.4) {
  const g = grp(); for (const x of [-0.36, 0, 0.36]) { P.box(g, C.under, 0.24, 0.5, 5.2, x * L, 0.25, 0); for (const z of [-2.6, 2.6]) P.box(g, C.under, 0.16, 1.75, 0.16, x * L, 0.87, z); }
  for (let k = 0; k < 4; k++) for (let i = 0; i < 17 - k * 2; i++) { const r = 0.135, z = (i - (16 - k * 2) / 2) * 0.292, o = ((i * 7 + k * 5) % 5 - 2) * 0.07, c = (i * 3 + k) % 4 === 0 ? '#6b5140' : '#5e6264'; rod(g, c, r, [-L / 2 + o, 0.5 + r + k * 0.255, z], [L / 2 + o, 0.5 + r + k * 0.255, z], 7, false); for (const s of [-1, 1]) if ((i + k) % 2) rod(g, C.walk, r * 1.04, [s * (L / 2 - 0.35) + o, 0.5 + r + k * 0.255, z], [s * (L / 2 + 0.02) + o, 0.5 + r + k * 0.255, z], 7, false); }
  return g;
}
export const stairs = (rise, run, w, n) => { // flights of treads between two stringers, going up towards -z; its top step at y = rise, z = -run
  const g = grp(), a = Math.atan2(rise, run), l = Math.hypot(rise, run); for (const s of [-1, 1]) { P.box(g, C.walk, 0.07, 0.3, l, s * w / 2, rise / 2 - 0.08, -run / 2, a); rod(g, C.rail, 0.024, [s * w / 2, 1.05, 0], [s * w / 2, rise + 1.05, -run], 6); rod(g, C.rail, 0.02, [s * w / 2, 0.55, 0], [s * w / 2, rise + 0.55, -run], 6); for (let i = 0; i <= 6; i++) rod(g, C.rail, 0.022, [s * w / 2, rise * i / 6, -run * i / 6], [s * w / 2, rise * i / 6 + 1.05, -run * i / 6], 6); }
  for (let i = 0; i < n; i++) P.box(g, C.grey[0], w, 0.05, run / n + 0.03, 0, rise * (i + 1) / n - 0.025, -run * (i + 0.5) / n); return g;
};

// ---------------- the production platform ----------------
export function vessel(L, r, c = C.vessel) { // a separator lying on two saddles
  const g = grp(), y = r + 0.75; P.cyl(g, c, r, r, L, 0, y, 0, 0, 0, N / 2, 26); for (const s of [-1, 1]) { K.add(g, new THREE.SphereGeometry(r, 24, 7, 0, N * 2, 0, N / 2).scale(1, 0.42, 1), c, s * L / 2, y, 0, 0, 0, -s * N / 2); P.box(g, COL.concrete, 0.5, 0.55, r * 1.5, s * L * 0.31, 0.27, 0); P.box(g, C.steel, 0.4, r * 0.75, r * 1.7, s * L * 0.31, 0.55 + r * 0.34, 0); P.cyl(g, C.steel, r + 0.015, r + 0.015, 0.4, s * L * 0.31, y, 0, 0, 0, N / 2, 26); }
  for (let i = 0; i < 4; i++) P.cyl(g, C.white2, r + 0.012, r + 0.012, 0.05, -L * 0.42 + i * L * 0.28, y, 0, 0, 0, N / 2, 26); // (the bands of its lagging)
  for (const [x, k] of [[-0.38, 0.13], [-0.14, 0.2], [0.12, 0.11], [0.4, 0.16]]) { P.cyl(g, C.steel, k, k, 0.5, x * L, y + r + 0.15, 0, 0, 0, 0, 12); P.cyl(g, C.steel, k * 1.6, k * 1.6, 0.06, x * L, y + r + 0.4, 0, 0, 0, 0, 14); }
  P.box(g, C.grey[0], L * 0.72, 0.05, 0.75, 0, y + r + 0.05, r * 0.55, 0.28); K.rail(g, [-L * 0.36, r * 0.55 + 0.42], [L * 0.36, r * 0.55 + 0.42], y + r - 0.02, 1.0, C.rail);
  for (const s of [-0.19, 0.19]) rod(g, C.zinc, 0.022, [L * 0.3 + s, 0, r + 0.25], [L * 0.3 + s, y + r + 0.9, r * 0.55 + 0.45], 5); for (let i = 0; i < 9; i++) P.box(g, C.zinc, 0.38, 0.025, 0.025, L * 0.3, 0.35 + i * 0.36, r + 0.25 - i * 0.02 * r);
  rod(g, C.zinc, 0.03, [-L * 0.1, y - r * 0.5, r + 0.12], [-L * 0.1, y + r * 0.5, r + 0.12], 8); P.box(g, '#7fae9a', 0.05, r * 0.8, 0.02, -L * 0.1, y, r + 0.16); for (const x of [-0.24, 0.02]) { P.cyl(g, C.white, 0.13, 0.13, 0.05, x * L, y + 0.35, r + 0.05, N / 2, 0, 0, 14); P.cyl(g, C.dark, 0.14, 0.14, 0.03, x * L, y + 0.35, r + 0.03, N / 2, 0, 0, 14); }
  P.box(g, C.pipeR, 1.3, 0.35, 0.02, L * 0.12, y + 0.1, r + 0.02); return g;
}
export function column(r, h, c = C.vessel) { // one that stands: its skirt, a walkway round it, a caged ladder
  const g = grp(); P.cyl(g, C.steel, r * 1.02, r * 1.15, 0.9, 0, 0.45, 0, 0, 0, 0, 22); P.cyl(g, c, r, r, h - 0.9 - r * 0.4, 0, (h + 0.9 - r * 0.4) / 2, 0, 0, 0, 0, 24); K.add(g, new THREE.SphereGeometry(r, 22, 7, 0, N * 2, 0, N / 2).scale(1, 0.42, 1), c, 0, h - r * 0.4, 0); for (let i = 1; i < 5; i++) P.cyl(g, C.white2, r + 0.012, r + 0.012, 0.05, 0, 0.9 + i * (h - 1.6) / 5, 0, 0, 0, 0, 24);
  const y = h * 0.68; P.cyl(g, C.grey[0], r + 0.95, r + 0.95, 0.07, 0, y, 0, 0, 0, 0, 20); for (let i = 0; i < 10; i++) { const a = i / 10 * N * 2, b = (i + 1) / 10 * N * 2, q = r + 0.9, A = [Math.cos(a) * q, Math.sin(a) * q], B = [Math.cos(b) * q, Math.sin(b) * q]; rod(g, C.rail, 0.022, [A[0], y, A[1]], [A[0], y + 1.05, A[1]], 5); for (const k of [0.55, 1.05]) rod(g, C.rail, 0.022, [A[0], y + k, A[1]], [B[0], y + k, B[1]], 5); if (i % 2) rod(g, C.steel, 0.04, [Math.cos(a) * r, y - 0.9, Math.sin(a) * r], [A[0], y, A[1]], 5); }
  for (const s of [-0.2, 0.2]) rod(g, C.zinc, 0.022, [s, 0.2, r + 0.22], [s, y + 1, r + 0.22], 5); for (let i = 0; i < y / 0.4; i++) P.box(g, C.zinc, 0.4, 0.025, 0.025, 0, 0.4 + i * 0.4, r + 0.22); if (y > 3.4) K.add(g, cage(0.2, 2.4, y - 0.2, { r: 0.34, deep: 0.68 }), C.zinc, 0, 0, r + 0.22); for (let q = 1.1; q < y; q += 1.6) for (const s of [-0.2, 0.2]) rod(g, C.zinc, 0.016, [s, q, r + 0.22], [s, q, Math.sqrt(r * r - s * s) - 0.02], 5); P.box(g, C.dark, 0.6, 0.02, 0.62, 0, y + 0.045, r + 0.5); // (its cage, the brackets that hold it to the shell, and the hatch it comes up through)
  pipe(g, C.pipe, 0.13, [[0, h, 0], [0, h + 0.5, 0], [-r - 0.45, h + 0.5, 0], [-r - 0.45, 0.4, 0]], 10); pipe(g, C.pipeY, 0.09, [[r, h * 0.35, 0], [r + 0.5, h * 0.35, 0], [r + 0.5, 0.4, 0]], 8); return g;
}
export function wellhead(k = 0) { // a Christmas tree: valve on valve, a wing to one side
  const g = grp(), c = [C.pipeY, C.pipeR, C.pipeG][k % 3]; P.cyl(g, C.steel, 0.36, 0.4, 0.35, 0, 0.17, 0, 0, 0, 0, 16); for (const y of [0.38, 0.92, 1.46, 2.0]) P.cyl(g, C.steel, 0.27, 0.27, 0.09, 0, y, 0, 0, 0, 0, 14); for (const y of [0.65, 1.19, 1.73]) { P.box(g, c, 0.34, 0.42, 0.34, 0, y, 0); }
  for (const [y, z] of [[0.65, 1], [1.19, 1]]) { rod(g, C.steel, 0.04, [0, y, 0.15], [0, y, 0.45], 6); K.add(g, new THREE.TorusGeometry(0.19, 0.02, 5, 14), C.dark, 0, y, 0.46 * z); P.box(g, C.dark, 0.36, 0.02, 0.02, 0, y, 0.46); }
  for (const s of [-1, 1]) { P.cyl(g, c, 0.11, 0.11, 0.6, s * 0.42, 1.73, 0, 0, 0, N / 2, 10); P.box(g, c, 0.26, 0.3, 0.28, s * 0.62, 1.73, 0); K.add(g, new THREE.TorusGeometry(0.15, 0.018, 5, 12), C.dark, s * 0.62, 1.73, 0.32); } P.cyl(g, C.steel, 0.1, 0.14, 0.45, 0, 2.27, 0, 0, 0, 0, 10); P.cyl(g, C.white, 0.09, 0.09, 0.05, 0, 2.5, 0.05, N / 2, 0, 0, 12); pipe(g, C.pipe, 0.08, [[0.75, 1.73, 0], [1.05, 1.73, 0], [1.05, 0.25, 0], [1.05, 0.25, -1.2]], 8); return g;
}
export function cooler(w, d) { // a bank of fans in a steel box
  const g = grp(); P.box(g, C.white2, w, 0.75, d, 0, 0.75, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) P.box(g, C.steel, 0.12, 0.5, 0.12, a * (w / 2 - 0.1), 0.2, b * (d / 2 - 0.1)); for (let i = 0; i < 12; i++) for (const s of [-1, 1]) P.box(g, C.dark, w / 12 - 0.08, 0.5, 0.02, -w / 2 + (i + 0.5) * w / 12, 0.75, s * (d / 2 + 0.005));
  const n = Math.max(1, Math.round(w / d)); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n, r = Math.min(w / n, d) * 0.42; P.cyl(g, C.white, r, r * 1.05, 0.32, x, 1.28, 0, 0, 0, 0, 22); P.cyl(g, '#1b1e1f', r * 0.94, r * 0.94, 0.02, x, 1.445, 0, 0, 0, 0, 22); for (let k = 0; k < 5; k++) P.box(g, C.steel, r * 1.8, 0.02, 0.16, x, 1.46, 0, 0.0, k * N / 5); P.cyl(g, C.steel, 0.14, 0.14, 0.12, x, 1.49, 0, 0, 0, 0, 10); } return g;
}
// pipes in rows overhead, on portal frames along x
export function rackway(L, n, h = 4.1, w = 3.4) {
  const g = grp(); for (let i = 0; i < n; i++) { const x = -L / 2 + i * L / (n - 1); for (const s of [-1, 1]) { P.box(g, C.girder, 0.22, h, 0.22, x, h / 2, s * w / 2); P.box(g, C.girder, 0.45, 0.05, 0.45, x, 0.03, s * w / 2); } beam(g, C.girder, 'z', w + 0.2, x, h - 0.62, 0, 0.2, 0.24); beam(g, C.girder, 'z', w + 0.2, x, h, 0, 0.2, 0.24); }
  const cols = [C.pipe, C.pipeY, C.pipe, C.pipeR, C.pipeB, C.pipe, C.pipeG]; let z = -w / 2 + 0.3; for (let i = 0; i < 7; i++) { const r = [0.16, 0.1, 0.22, 0.08, 0.12, 0.19, 0.1][i]; z += r; rod(g, cols[i], r, [-L / 2 - 0.6, h + 0.12 + r, z], [L / 2 + 0.6, h + 0.12 + r, z], 9, false); z += r + 0.12; if (i % 2 === 0) { rod(g, cols[(i + 3) % 7], r * 0.8, [-L / 2 - 0.4, h - 0.5 + r * 0.8, z - 0.3], [L / 2 + 0.4, h - 0.5 + r * 0.8, z - 0.3], 9, false); } }
  for (let i = 1; i < n - 1; i += 2) { const x = -L / 2 + i * L / (n - 1) + 1.4; pipe(g, C.pipe, 0.13, [[x, h + 0.2, -0.4], [x, h + 0.2, w / 2 + 0.6], [x, 0, w / 2 + 0.6]], 9); P.cyl(g, C.steel, 0.27, 0.27, 0.08, x, 0.04, w / 2 + 0.6, 0, 0, 0, 14); valve(g, x, 1.35, w / 2 + 0.6, 'x', 0.1); } return g;
}
export function manifold(n = 6) { // rows of valves between two headers
  const g = grp(), L = n * 0.95; P.box(g, C.dark, L + 0.6, 0.12, 2.6, 0, 0.06, 0); for (const [y, z] of [[0.6, -0.95], [0.6, 0.95]]) { rod(g, z < 0 ? C.pipe : C.pipeY, 0.2, [-L / 2 - 0.2, y, z], [L / 2 + 0.2, y, z], 12, false); for (const s of [-1, 1]) P.cyl(g, C.steel, 0.31, 0.31, 0.07, s * (L / 2 + 0.2), y, z, 0, 0, N / 2, 14); }
  for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * 0.95; pipe(g, C.pipe, 0.09, [[x, 0.6, -0.95], [x, 1.05, -0.6], [x, 1.05, 0.6], [x, 0.6, 0.95]], 8, false); valve(g, x, 1.05, 0, 'z', 0.12, i % 3 ? C.pipeR : C.pipeB); for (const z of [-0.6, 0.6]) P.box(g, C.steel, 0.07, 1.0, 0.07, x, 0.5, z); } return g;
}
// a steel frame of two floors with plant on them; the top one is a lookout (top: its height)
export function frame(w, d, top) {
  const g = grp(), c = C.girder; for (const a of [-1, 1]) for (const b of [-1, 1]) { P.box(g, c, 0.26, top, 0.26, a * w / 2, top / 2, b * d / 2); P.box(g, c, 0.55, 0.05, 0.55, a * w / 2, 0.03, b * d / 2); } const mid = top / 2;
  for (const y of [mid, top]) { for (const s of [-1, 1]) { beam(g, c, 'x', w, 0, y - 0.18, s * d / 2, 0.18, 0.28); beam(g, c, 'z', d, s * w / 2, y - 0.18, 0, 0.18, 0.28); } P.box(g, C.grey[1], w + 0.3, 0.06, d + 0.3, 0, y - 0.03, 0); } for (const s of [-1, 1]) { rod(g, c, 0.06, [s * w / 2, 0.2, -d / 2], [s * w / 2, mid - 0.3, d / 2], 6); rod(g, c, 0.06, [s * w / 2, mid, d / 2], [s * w / 2, top - 0.3, -d / 2], 6); } rod(g, c, 0.06, [-w / 2, 0.2, -d / 2], [w / 2, mid - 0.3, -d / 2], 6); rod(g, c, 0.06, [w / 2, mid, -d / 2], [-w / 2, top - 0.3, -d / 2], 6);
  for (const x of [-1, 1]) { P.cyl(g, C.vessel, 0.45, 0.45, d * 0.72, x * w * 0.22, mid + 0.75, 0, N / 2, 0, 0, 16); for (const z of [-1, 1]) { P.box(g, C.steel, 0.7, 0.4, 0.12, x * w * 0.22, mid + 0.2, z * d * 0.24); P.cyl(g, C.steel, 0.56, 0.56, 0.08, x * w * 0.22, mid + 0.75, z * d * 0.36, N / 2, 0, 0, 16); } } return g;
}

// ---------------- on every platform ----------------
// a pedestal crane, its boom up at `lift` and swung round by `turn`
export function crane(h, jl, lift, turn, drop = 7) {
  const g = grp(), Y = K.S.crane; P.cyl(g, C.white, 1.05, 1.15, h, 0, h / 2, 0, 0, 0, 0, 24); P.cyl(g, C.steel, 1.6, 1.6, 0.12, 0, 0.06, 0, 0, 0, 0, 24); P.cyl(g, C.steel, 1.75, 1.2, 0.5, 0, h - 0.2, 0, 0, 0, 0, 24); for (let i = 0; i < 12; i++) { const a = i / 12 * N * 2; P.box(g, C.steel, 0.05, 0.4, 0.4, Math.cos(a) * 1.25, 0.25, Math.sin(a) * 1.25, 0, -a); }
  for (const s of [-0.2, 0.2]) rod(g, C.zinc, 0.025, [s, 0.1, 1.32], [s, h + 0.8, 1.32], 5); for (let i = 0; i < h / 0.4; i++) P.box(g, C.zinc, 0.4, 0.025, 0.025, 0, 0.3 + i * 0.4, 1.32);
  const t = grp(); t.position.y = h; t.rotation.y = turn; g.add(t); K.craneTop(t); const j = grp(); j.position.set(0, 2.6, -1.8); j.rotation.x = lift; t.add(j); const n = Math.round(jl / 1.5);
  for (const [a, b] of [[-0.6, 0], [0.6, 0], [-0.35, 0.95], [0.35, 0.95]]) P.box(j, Y, 0.13, 0.13, jl, a, b, -jl / 2); for (let i = 0; i < n; i++) { for (const s of [-0.48, 0.48]) P.box(j, Y, 0.07, 1.25, 0.07, s, 0.47, -0.8 - i * jl / n, 0.75 * (i % 2 ? 1 : -1)); P.box(j, Y, 1.3, 0.07, 0.07, 0, 0, -0.8 - i * jl / n); }
  const tip = [2.6 + Math.sin(lift) * jl, -1.8 - Math.cos(lift) * jl]; P.box(t, '#1b1c1c', 0.05, drop, 0.05, 0, tip[0] - drop / 2, tip[1]); K.hook(t, tip[0] - drop - 0.2, tip[1]); { const a = V(0, 9.3, 1.3), b = V(0, tip[0], tip[1]), d = a.distanceTo(b); for (const s of [-0.7, 0.7]) P.box(t, '#1b1c1c', 0.05, 0.05, d, s, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.atan2(b.y - a.y, a.z - b.z)); }
  g.userData.tip = [Math.sin(turn) * tip[1], h + tip[0], Math.cos(turn) * tip[1]]; return g;
}
export function lifeboat() { // closed in, hung from two davits; its side to the rail, which is towards -z
  const g = grp(), O = C.orange, h = new THREE.SphereGeometry(1, 22, 14); h.scale(3.7, 1.15, 1.35); K.add(g, h, O, 0, 1.2, 0); const c = new THREE.SphereGeometry(1, 20, 10, 0, N * 2, 0, N / 2); c.scale(2.7, 1.25, 1.15); K.add(g, c, O, 0.1, 1.7, 0); P.box(g, O, 1.0, 0.75, 1.0, 1.55, 2.75, 0); for (const s of [-1, 1]) { P.box(g, K.S.glass, 0.75, 0.35, 0.02, 1.55, 2.85, s * 0.505); for (const x of [-1.5, -0.7, 0.1]) P.cyl(g, K.S.glass, 0.16, 0.16, 0.06, x, 2.2, s * 1.02, N / 2 - s * 0.35, 0, 0, 12); } P.box(g, K.S.glass, 0.02, 0.35, 0.75, 2.06, 2.85, 0);
  { const b = new THREE.TorusGeometry(1, 0.05, 5, 30); b.rotateX(N / 2); b.scale(3.7, 1, 1.37); K.add(g, b, C.dark, 0, 1.25, 0); } K.add(g, new THREE.TorusGeometry(0.24, 0.04, 6, 14), C.steel, -3.55, 0.75, 0, 0, N / 2); P.box(g, C.white, 1.5, 0.28, 0.02, -0.4, 1.55, 1.37);
  for (const x of [-2.7, 2.7]) { P.box(g, C.white, 0.28, 0.35, 3.2, x, -0.1, -1.7); P.box(g, C.white, 0.28, 4.4, 0.32, x, 2.0, -2.2); P.box(g, C.white, 0.26, 0.3, 2.9, x, 4.2, -0.95, 0.1); rod(g, C.white, 0.09, [x, 2.2, -2.2], [x, 4.1, -0.5], 6); for (const s of [-0.08, 0.08]) rod(g, '#1b1c1c', 0.015, [x + s, 4.2, 0.2], [x * 0.88 + s, 2.0, 0], 4); P.box(g, C.dark, 0.3, 0.3, 0.3, x * 0.88, 2.0, 0); } P.box(g, C.pipeB, 0.9, 0.7, 0.8, 0, 0.4, -2.7); return g;
}
export function liferaft() { const g = grp(); P.cyl(g, C.white, 0.34, 0.34, 1.25, 0, 0.62, 0, 0, 0, N / 2, 16); for (const s of [-1, 1]) { P.cyl(g, C.white2, 0.36, 0.36, 0.06, s * 0.3, 0.62, 0, 0, 0, N / 2, 16); P.box(g, C.steel, 0.07, 0.5, 0.75, s * 0.42, 0.25, 0); K.add(g, new THREE.SphereGeometry(0.34, 14, 6, 0, N * 2, 0, N / 2).scale(1, 0.3, 1), C.white, s * 0.62, 0.62, 0, 0, 0, -s * N / 2); } return g; }
export function tote(k = 0) { const g = grp(); P.box(g, C.dark, 1.2, 0.13, 1.0, 0, 0.07, 0); P.box(g, ['#c3c6bd', '#9fb0b8', '#b9ae8c'][k % 3], 1.12, 0.95, 0.94, 0, 0.62, 0); for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) { rod(g, C.zinc, 0.012, [-0.59 + i * 0.197, 0.13, s * 0.5], [-0.59 + i * 0.197, 1.13, s * 0.5], 4); if (i < 6) rod(g, C.zinc, 0.012, [s * 0.6, 0.13, -0.49 + i * 0.196], [s * 0.6, 1.13, -0.49 + i * 0.196], 4); } for (const y of [0.35, 0.75, 1.13]) { for (const s of [-1, 1]) { P.box(g, C.zinc, 1.2, 0.025, 0.02, 0, y, s * 0.5); P.box(g, C.zinc, 0.02, 0.025, 1.0, s * 0.6, y, 0); } } P.cyl(g, C.dark, 0.12, 0.12, 0.08, 0, 1.13, 0, 0, 0, 0, 12); return g; }
export function basket(w = 3.4, d = 1.5) { // an open cargo basket with what came in it
  const g = grp(), c = C.pipeB; P.box(g, c, w, 0.1, d, 0, 0.12, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) P.box(g, c, 0.1, 1.15, 0.1, a * (w / 2 - 0.05), 0.62, b * (d / 2 - 0.05)); for (const y of [0.45, 0.8, 1.16]) for (const s of [-1, 1]) { P.box(g, c, w, 0.07, 0.05, 0, y, s * (d / 2 - 0.04)); P.box(g, c, 0.05, 0.07, d, s * (w / 2 - 0.04), y, 0); }
  P.box(g, COL.wood, 1.1, 0.6, 0.9, -w * 0.26, 0.48, 0, 0, 0.06); P.box(g, C.pipeR, 0.6, 0.5, 0.6, w * 0.06, 0.42, 0.12); for (let i = 0; i < 4; i++) rod(g, C.steel, 0.07, [w * 0.2, 0.24 + (i % 2) * 0.14, -0.35 + i * 0.2], [w * 0.46, 0.24 + (i % 2) * 0.14, -0.35 + i * 0.2], 7, false); return g;
}
// the helideck: eight sides, green, a white ring and an H, netting out round it on arms, and the truss that carries it
export function helideck(R, under) {
  const g = grp(), s = new THREE.Shape(), at = (i, r) => [Math.cos((i + 0.5) * N / 4) * r, Math.sin((i + 0.5) * N / 4) * r]; for (let i = 0; i < 8; i++) { const [x, z] = at(i, R); i ? s.lineTo(x, z) : s.moveTo(x, z); } s.closePath(); const slab = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false }); slab.rotateX(N / 2); K.add(g, slab, C.heli, 0, 0, 0);
  const flat = (geo, c, y) => K.add(g, geo.rotateX(-N / 2), c, 0, y, 0); flat(new THREE.RingGeometry(R * 0.55, R * 0.62, 40), C.walk, 0.012); for (const e of [-1, 1]) P.box(g, C.white, 0.55, 0.012, 4.0, e * 1.35, 0.008, 0); P.box(g, C.white, 2.4, 0.012, 0.55, 0, 0.008, 0);
  for (let i = 0; i < 8; i++) { const A = at(i, R - 0.14), B = at(i + 1, R - 0.14), O = at(i, R + 1.35), Q = at(i + 1, R + 1.35); P.box(g, C.white, Math.hypot(B[0] - A[0], B[1] - A[1]), 0.012, 0.22, (A[0] + B[0]) / 2, 0.008, (A[1] + B[1]) / 2, 0, -Math.atan2(B[1] - A[1], B[0] - A[0]));
    rod(g, C.steel, 0.045, [O[0], -0.05, O[1]], [Q[0], -0.05, Q[1]], 6); for (let k = 0; k < 5; k++) { const t = k / 5, a = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], b = [O[0] + (Q[0] - O[0]) * t, O[1] + (Q[1] - O[1]) * t]; rod(g, C.steel, 0.04, [a[0], -0.2, a[1]], [b[0], -0.05, b[1]], 5); } for (const k of [0.33, 0.66]) rod(g, C.zinc, 0.016, [A[0] + (O[0] - A[0]) * k, -0.13, A[1] + (O[1] - A[1]) * k], [B[0] + (Q[0] - B[0]) * k, -0.13, B[1] + (Q[1] - B[1]) * k], 4); }
  for (const z of [-R * 0.6, 0, R * 0.6]) beam(g, C.girder, 'x', R * 1.7, 0, -0.5, z, 0.2, 0.5); for (const x of [-R * 0.6, 0, R * 0.6]) beam(g, C.girder, 'z', R * 1.7, x, -0.85, 0, 0.2, 0.3); for (const [x, z] of under || []) { rod(g, C.white, 0.16, [x[0], x[1], x[2]], z, 8); } return g;
}
// the lifebuoy, the fire point: small red and orange things at the rail
export function firePoint() { const g = grp(); P.box(g, C.pipeR, 0.95, 1.05, 0.4, 0, 0.75, 0); P.box(g, C.white, 0.6, 0.12, 0.01, 0, 1.12, 0.205); for (const s of [-0.4, 0.4]) P.box(g, C.steel, 0.06, 0.24, 0.3, s, 0.12, 0); for (const x of [0.7, 0.95]) { P.cyl(g, C.pipeR, 0.09, 0.09, 0.5, x, 0.33, 0, 0, 0, 0, 12); P.cyl(g, C.dark, 0.03, 0.05, 0.12, x, 0.64, 0, 0, 0, 0, 8); } return g; }
export function monitor() { const g = grp(); P.cyl(g, C.pipeR, 0.1, 0.12, 1.15, 0, 0.57, 0, 0, 0, 0, 10); K.add(g, new THREE.SphereGeometry(0.17, 12, 8), C.pipeR, 0, 1.2, 0); P.cyl(g, C.pipeR, 0.06, 0.1, 0.95, 0, 1.42, -0.42, -1.15, 0, 0, 10); K.add(g, new THREE.TorusGeometry(0.15, 0.018, 5, 12), C.dark, 0.2, 1.2, 0, 0, N / 2); return g; }
