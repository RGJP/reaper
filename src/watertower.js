// The bases' water tower: a welded steel tank under a cone roof, on four leaning pipe legs braced with struts and
// crossed rods, a round gallery of steel plate with pipe rails, a caged ladder up to it, and its plumbing. Weathered as
// such tanks are: rust weeping from the seams, the rail feet and the roof's edge, dirt at the foot of the plates.
// Stands at the origin, the ladder on its +z side. The sizes are shared with what people walk into (bases.js).
import * as THREE from 'three';
import { COL, box, cyl, paint } from './props.js';
import { mulberry32 } from './util.js';

export const TOWER = { deck: 8, r: 2.75, tank: 1.5, wall: 3.0, foot: 1.95, head: 1.28, ladder: 2.86 };
const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

export function waterTower({ shell = '#7d8a7c', roof = '#5c6662', steel = COL.grey, seed = 1 } = {}) {
  const g = new THREE.Group(), r = mulberry32(seed), D = TOWER.deck, T = TOWER.tank, W = TOWER.wall, RUST = '#6b4029';
  const add = (geo, c) => { const m = new THREE.Mesh(geo, paint(c)); g.add(m); return m; };
  const rod = (c, q, a, b, seg = 8) => { const d = b.clone().sub(a), m = add(new THREE.CylinderGeometry(q, q, d.length(), seg), c); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m; };
  const pipe = (c, q, pts, n = 20, seg = 9) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2), n, q, seg), c);
  const ring = (c, R, q, y, a0 = 0, arc = TAU, seg = 48, sides = 7) => add(new THREE.TorusGeometry(R, q, sides, Math.max(6, Math.round(seg * arc / TAU)), arc).rotateX(Math.PI / 2).rotateY(-a0).translate(0, y, 0), c); // from angle a0 (0 = +x, toward +z), so far round
  const turned = (c, pts, seg = 56, tint = null) => {
    const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    if (tint) { const P = geo.attributes.position, k = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) k.set(tint(Math.atan2(P.getZ(i), P.getX(i)), P.getY(i)), i * 3); geo.setAttribute('tint', new THREE.BufferAttribute(k, 3)); }
    return add(geo, c);
  };

  // ---- the tank ----
  const base = D + 0.34, courses = 3, H = W / courses, top = base + W;
  // where rust runs down, how much and how far
  const runs = Array.from({ length: 26 }, () => ({ a: r() * TAU, w: 0.025 + r() * 0.05, from: Math.floor(r() * (courses + 1)), l: 0.35 + r() * 1.1, k: 0.35 + r() * 0.6 }));
  const weather = (a, y) => {
    let rust = 0; const h = y - base;
    for (const q of runs) { const s = Math.abs(Math.atan2(Math.sin(a - q.a), Math.cos(a - q.a))), d = q.from * H + 0.02 - h; if (d > 0 && d < q.l && s < q.w * 2) rust = Math.max(rust, q.k * (1 - d / q.l) * (1 - s / (q.w * 2))); }
    const seam = Math.min(...[0, 1, 2, 3].map((k) => Math.abs(h - k * H))); rust = Math.max(rust, 0.42 * Math.max(0, 1 - seam / 0.07) * (0.5 + 0.5 * Math.sin(a * 9 + h * 3)));
    const dirt = 0.62 + 0.38 * Math.min(1, Math.max(0, h / 0.55)), sheen = 0.94 + 0.08 * Math.sin(a * 5 + h * 1.7) * Math.sin(a * 2.3 + 1);
    return [1, 0.55, 0.33].map((c) => dirt * sheen * (1 - rust + rust * c * 0.72));
  };
  const wall = []; // each course of plate laps a little over the one below it
  for (let k = 0; k < courses; k++) { const R = T + k * 0.007; for (let i = 0; i <= 9; i++) wall.push([R, base + k * H + H * i / 9]); }
  turned(shell, wall, 96, weather);
  for (let k = 0; k < courses; k++) for (let i = 0; i < 4; i++) { const a = (i + (k % 2) * 0.5) / 4 * TAU + 0.3, R = T + k * 0.007 + 0.002; rod(shell, 0.009, V(Math.cos(a) * R, base + k * H, Math.sin(a) * R), V(Math.cos(a) * R, base + (k + 1) * H, Math.sin(a) * R), 5); } // upright welds, staggered
  for (const k of [1, 2]) ring(shell, T + k * 0.007, 0.011, base + k * H, 0, TAU, 64, 5);
  ring(steel, T + 0.015, 0.045, base + 0.03, 0, TAU, 56, 6); ring(steel, T + 0.035, 0.034, top - 0.01, 0, TAU, 56, 6); // the angle at foot and head
  // cone roof, with its ribs, a vent under a hood, and a hatch
  const rise = 0.52, over = T + 0.1, lean = Math.atan2(rise, over);
  turned(roof, [[over - 0.01, top - 0.035], [over, top + 0.012], [over * 0.8, top + rise * 0.2 + 0.012], [over * 0.55, top + rise * 0.45 + 0.012], [over * 0.3, top + rise * 0.7 + 0.012], [0.12, top + rise * 0.93]], 56, (a, y) => { const e = Math.max(0, 1 - (y - top) / 0.14) * (0.35 + 0.35 * Math.sin(a * 11) * Math.sin(a * 4 + 2)), k = 0.9 + 0.1 * Math.sin(a * 7); return [1, 0.55, 0.35].map((c) => k * (1 - e + e * c * 0.75)); });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a); rod(roof, 0.011, V(c * over, top + 0.022, s * over), V(c * 0.18, top + rise * 0.9 + 0.012, s * 0.18), 5); }
  cyl(g, steel, 0.09, 0.09, 0.24, 0, top + rise + 0.05, 0, 0, 0, 0, 14); turned(roof, [[0.2, top + rise + 0.13], [0.19, top + rise + 0.17], [0.1, top + rise + 0.24], [0, top + rise + 0.26]], 18);
  { const a = 2.3, R = 0.95, h = new THREE.Group(); h.position.set(Math.cos(a) * R, top + rise * (1 - R / over) + 0.05, Math.sin(a) * R); h.rotation.set(0, Math.PI / 2 - a, 0); const q = new THREE.Group(); q.rotation.x = lean; h.add(q); g.add(h); box(q, steel, 0.56, 0.09, 0.56, 0, 0, 0); box(q, roof, 0.62, 0.025, 0.62, 0, 0.055, 0); for (const e of [-0.2, 0.2]) cyl(q, COL.greyDark, 0.014, 0.014, 0.1, e, 0.06, -0.31, 0, 0, Math.PI / 2, 7); box(q, COL.greyDark, 0.12, 0.03, 0.03, 0, 0.085, 0.27); }
  // up the side of it and onto the roof: rungs on two bars, a grab hoop at the top
  { const a = -2.2, c = Math.cos(a), s = Math.sin(a), at = (R, y, e) => V(c * R - s * e, y, s * R + c * e); for (const e of [-0.19, 0.19]) { pipe(steel, 0.016, [at(T + 0.17, base - 0.08, e), at(T + 0.17, top - 0.4, e), at(T + 0.17, top + 0.62, e), at(T - 0.18, top + 0.72, e), at(T - 0.36, top + 0.18, e)], 22, 6); for (const y of [0.4, 1.4, 2.4]) rod(steel, 0.012, at(T, base + y, e), at(T + 0.17, base + y, e), 5); } for (let y = 0.18; y < W + 0.5; y += 0.3) rod(steel, 0.011, at(T + 0.17, base + y, -0.19), at(T + 0.17, base + y, 0.19), 6); }
  // the level board: a float inside pulls a pointer down a painted scale
  { const a = 0.62, k = new THREE.Group(); k.rotation.y = Math.PI / 2 - a; g.add(k); box(k, COL.white, 0.2, W - 0.7, 0.012, 0, base + W / 2, T + 0.07); for (let i = 0; i <= 10; i++) box(k, COL.black, i % 5 ? 0.06 : 0.13, 0.014, 0.004, i % 5 ? 0.06 : 0.025, base + 0.4 + i * (W - 0.8) / 10, T + 0.079); box(k, COL.red, 0.15, 0.05, 0.012, -0.02, base + 1.35, T + 0.086); for (const y of [0.5, W - 0.5]) box(k, steel, 0.1, 0.03, 0.08, 0, base + y, T + 0.035); }

  // ---- the gallery ----
  const R = TOWER.r, gap = 0.17; // half the way through the rail at the ladder, in radians
  { const s = new THREE.Shape(); s.absarc(0, 0, R, 0, TAU, false); const geo = new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: false, curveSegments: 56 }).rotateX(-Math.PI / 2).translate(0, D + 0.155, 0); add(geo, '#55595a'); }
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU, c = Math.cos(a), s = Math.sin(a), m = box(g, steel, 1.45, 0.11, 0.05, c * 2.0, D + 0.1, s * 2.0, 0, -a, 0); void m; box(g, steel, 1.45, 0.012, 0.09, c * 2.0, D + 0.045, s * 2.0, 0, -a, 0); } // brackets under it
  ring(steel, R - 0.01, 0.03, D + 0.13, 0, TAU, 64, 5);
  // two pairs of deep beams carry the tank from leg to leg, with joists across them
  const h0 = TOWER.head, ib = (x, z, l, along) => { for (const [w, h, y] of [[0.2, 0.024, D + 0.03], [0.02, 0.3, D - 0.12], [0.2, 0.024, D - 0.27]]) box(g, steel, along ? l : w, h, along ? w : l, x, y, z); };
  for (const s of [-1, 1]) { ib(s * h0, 0, 3.3, false); ib(0, s * h0, 2.5, true); } for (const x of [-0.7, 0, 0.7]) ib(x, 0, 2.4, false);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; box(g, steel, 0.12, 0.18, 0.16, Math.cos(a) * (T - 0.05), D + 0.25, Math.sin(a) * (T - 0.05), 0, -a, 0); } // the chairs it stands on
  const open = Math.PI / 2 + gap, arc = TAU - gap * 2, rr = R - 0.06, deck = D + 0.2;
  for (const [y, q] of [[1.08, 0.022], [0.56, 0.017]]) ring(steel, rr, q, deck + y, open, arc, 64, 7);
  add(new THREE.CylinderGeometry(rr + 0.02, rr + 0.02, 0.1, 60, 1, true, gap, arc).translate(0, deck + 0.055, 0), steel); add(new THREE.CylinderGeometry(rr + 0.012, rr + 0.012, 0.1, 60, 1, true, gap, arc).translate(0, deck + 0.055, 0).scale(-1, 1, 1), steel); // toe board, both faces
  for (let i = 0; i <= 15; i++) { const a = open + arc * i / 15, c = Math.cos(a) * rr, s = Math.sin(a) * rr; rod(steel, 0.02, V(c, deck, s), V(c, deck + 1.08, s), 8); box(g, steel, 0.09, 0.014, 0.09, c, deck + 0.007, s, 0, -a, 0); cyl(g, RUST, 0.034, 0.05, 0.012, c, deck + 0.018, s, 0, 0, 0, 8); }

  // ---- the legs ----
  const F = TOWER.foot, spread = (y) => F + (h0 - F) * y / (D - 0.25), leg = (a, b, y) => V(a * spread(y), y, b * spread(y)), at = [2.55, 5.2], C4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (const [a, b] of C4) {
    rod(steel, 0.115, leg(a, b, 0.2), leg(a, b, D - 0.24), 16);
    box(g, COL.concrete, 0.74, 0.62, 0.74, a * F, -0.2, b * F); box(g, COL.concreteDark, 0.62, 0.05, 0.62, a * F, 0.13, b * F); box(g, steel, 0.42, 0.03, 0.42, a * F, 0.17, b * F);
    for (const [e, f] of C4) { cyl(g, COL.greyDark, 0.014, 0.014, 0.1, a * F + e * 0.16, 0.21, b * F + f * 0.16, 0, 0, 0, 6); cyl(g, COL.greyDark, 0.027, 0.027, 0.024, a * F + e * 0.16, 0.2, b * F + f * 0.16, 0, 0, 0, 6); }
    for (const q of [0, Math.PI / 2]) { const m = box(g, steel, 0.36, 0.2, 0.014, a * (F - 0.01), 0.28, b * (F - 0.01), 0, q, 0); void m; }
    for (const y of [2.55, 5.2, 0.62, D - 0.62]) { const p = leg(a, b, y); for (const [dx, dz] of [[-a, 0], [0, -b]]) box(g, steel, dx ? 0.3 : 0.016, 0.3, dz ? 0.3 : 0.016, p.x + dx * 0.17, y, p.z + dz * 0.17); } // gusset plates
    cyl(g, steel, 0.17, 0.17, 0.03, ...leg(a, b, D - 0.25).toArray(), 0, 0, 0, 14); cyl(g, RUST, 0.121, 0.124, 0.16, ...leg(a, b, 0.29).toArray(), 0, 0, 0, 14);
  }
  for (let i = 0; i < 4; i++) {
    const [a, b] = C4[i], [c, d] = C4[(i + 1) % 4];
    for (const y of at) rod(steel, 0.055, leg(a, b, y), leg(c, d, y), 10);
    for (const [y0, y1] of [[0.62, 2.55], [2.55, 5.2], [5.2, D - 0.62]]) for (const [p, q] of [[leg(a, b, y0), leg(c, d, y1)], [leg(c, d, y0), leg(a, b, y1)]]) { // crossed rods, each with the turnbuckle that tightens it
      rod(COL.greyDark, 0.015, p, q, 6); const n = q.clone().sub(p).normalize(), m = p.clone().lerp(q, 0.26); rod(steel, 0.032, m.clone().addScaledVector(n, -0.13), m.clone().addScaledVector(n, 0.13), 8);
    }
  }

  // ---- the ladder, in its cage ----
  const lz = TOWER.ladder, up = deck + 1.1;
  for (const s of [-0.3, 0.3]) { pipe(steel, 0.024, [V(s, 0, lz), V(s, up - 0.35, lz), V(s, up - 0.08, lz - 0.05), V(s * 1.25, up - 0.02, lz - 0.2), V(s * 1.5, up - 0.02, rr * Math.cos(gap) - 0.02)], 40, 7); for (const y of [2.55, 5.2, D + 0.1]) rod(steel, 0.018, V(s, y, lz), V(s, y, y > D ? R - 0.1 : spread(y)), 6); box(g, COL.concreteDark, 0.2, 0.12, 0.2, s, 0.02, lz); }
  for (let y = 0.38; y < deck + 0.05; y += 0.4) rod(steel, 0.015, V(-0.3, y, lz), V(0.3, y, lz), 7);
  const hoop = 0.4, zc = lz + 0.38; let last = 0;
  for (let y = 2.5; y < up; y += 0.92) { last = y; const pts = [V(-0.3, y, lz)]; for (let i = 0; i <= 12; i++) { const a = Math.PI + 0.25 - (Math.PI + 0.5) * i / 12; pts.push(V(Math.cos(a) * hoop, y, zc + Math.sin(a) * hoop)); } pts.push(V(0.3, y, lz)); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.013, 5), steel); }
  for (const a of [0.1, 0.8, Math.PI / 2, Math.PI - 0.8, Math.PI - 0.1]) rod(steel, 0.011, V(Math.cos(a) * hoop, 2.42, zc + Math.sin(a) * hoop), V(Math.cos(a) * hoop, last + 0.03, zc + Math.sin(a) * hoop), 5);

  // ---- the plumbing ----
  cyl(g, steel, 0.13, 0.13, D - 0.5, 0, D / 2 + 0.55, 0, 0, 0, 0, 16); for (const y of [1.0, 3.1, 5.5, D - 0.2]) for (const e of [-0.022, 0.022]) cyl(g, COL.greyDark, 0.21, 0.21, 0.036, 0, y + e, 0, 0, 0, 0, 16);
  pipe(steel, 0.13, [V(0, 1.0, 0), V(0, 0.55, 0), V(0.12, 0.32, 0), V(0.4, 0.28, 0), V(0.85, 0.28, 0)], 18, 12); cyl(g, COL.greyDark, 0.2, 0.2, 0.07, 0.9, 0.28, 0, 0, 0, Math.PI / 2, 14);
  cyl(g, '#2f5a78', 0.15, 0.15, 0.26, 1.06, 0.28, 0, 0, 0, Math.PI / 2, 14); cyl(g, '#2f5a78', 0.06, 0.09, 0.3, 1.06, 0.5, 0, 0, 0, 0, 10); cyl(g, COL.greyDark, 0.016, 0.016, 0.24, 1.06, 0.74, 0, 0, 0, 0, 7); add(new THREE.TorusGeometry(0.15, 0.014, 6, 18).rotateX(Math.PI / 2).translate(1.06, 0.82, 0), COL.red); for (const q of [0, Math.PI / 2]) box(g, COL.red, 0.29, 0.012, 0.02, 1.06, 0.82, 0, 0, q, 0);
  pipe(steel, 0.075, [V(1.2, 0.28, 0), V(1.5, 0.28, 0), V(1.62, 0.1, 0), V(1.64, -0.25, 0)], 12, 9); box(g, COL.concreteDark, 0.7, 0.14, 0.5, 1.0, 0.05, 0);
  { const [a, b] = [-1, 1], o = (y) => { const p = leg(a, b, y); return V(p.x - 0.17, y, p.z + 0.02); }, n = Math.atan2(1, -1), x = Math.cos(n) * (T + 0.1), z = Math.sin(n) * (T + 0.1); pipe(steel, 0.038, [V(Math.cos(n) * T, top - 0.22, Math.sin(n) * T), V(x, top - 0.25, z), V(x, top - 0.6, z), V(x, D + 0.3, z), V(x - 0.1, D - 0.15, z + 0.05), o(D - 0.7), o(4), o(0.5), V(o(0.3).x - 0.12, 0.26, o(0.3).z)], 60, 7); } // the overflow, down a leg

  // a lamp for aircraft, a rod for lightning, its wire down a leg
  { const y = top + rise * 0.55; cyl(g, steel, 0.02, 0.02, 1.35, 0.6, y + 0.6, -0.35, 0, 0, 0, 7); cyl(g, COL.red, 0.055, 0.055, 0.13, 0.6, y + 1.33, -0.35, 0, 0, 0, 12); cyl(g, COL.greyDark, 0.07, 0.07, 0.03, 0.6, y + 1.25, -0.35, 0, 0, 0, 12); cyl(g, COL.steel, 0.004, 0.012, 1.1, 0, top + rise + 0.75, 0, 0, 0, 0, 6); }
  return g;
}
