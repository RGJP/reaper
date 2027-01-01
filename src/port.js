// Saltreach Harbour, above the water: the last site, and the biggest. A walled yard on the shore with a long warehouse, bunkers
// and a pillbox; a canal cut along its front, crossed by two footbridges; beyond it the quay, stacked with containers, with a
// crane, a barge alongside and the command centre (toc.js); and over the canal the old boat shed, in whose dock the
// divers' tunnel begins (berth.js). Laid out by hand, in metres from the middle of the yard: x out to sea, z along the shore.
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import { AT, CUT, DECK, DOCK, QUAY, SHORE } from './harbour.js';
import { Berth } from './berth.js';
import { CommandCentre } from './toc.js';
import { SEA } from './world.js';

const { COL } = P;
const C = { quay: '#8c8a82', quayDark: '#6c6b64', pave: '#a5a197', pave2: '#989489', pave3: '#b0aca1', pile: '#5b5148', bunker: '#87867b', bunkerTop: '#a19f92', shed: '#6e4b42', shedDark: '#dad7ce', roof: '#aaa59b', roof2: '#9f978b', roof3: '#94877a', rust: '#8a5038', wall: '#80898a' };
P.made({ corrugated: [C.shed, C.shedDark, C.roof, C.roof2, C.roof3, C.rust, C.wall, '#5f6f72'], concrete: [C.quay, C.quayDark, C.pave, C.pave2, C.pave3, C.bunker, C.bunkerTop], asphalt: ['#8b877c', '#76736a'] });
const toward = (dx, dz) => Math.atan2(-dx, -dz); // the way a man looks who looks that way

// a slab whose upper edges are rounded off, as poured bunkers' are: w along x, d along z
function rounded(w, h, d, r) {
  const s = new THREE.Shape(), a = d / 2; s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, h - r); s.quadraticCurveTo(a, h, a - r, h); s.lineTo(-a + r, h); s.quadraticCurveTo(-a, h, -a, h - r); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g;
}

export function buildPort(k) {
  const { W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, parked, paints, fenceLine, y0, f0, rnd } = k, M = W.mats, N = Math.PI;
  const grp = () => new THREE.Group(), mesh = (geo, x, y, z, c, rx = 0, ry = 0, rz = 0) => W.fmesh(f0, geo, x, y, z, P.paint(c), rx, ry, rz);
  const deck = (x0, x1, z0, z1, y = DECK + 0.06) => (W.decks || (W.decks = [])).push({ minX: p.x + x0, maxX: p.x + x1, minZ: p.z + z0, maxZ: p.z + z1, y, solid: true });
  const ladder = (x, z, nx, nz, top, foot = SEA - y0 - 1.2) => { // set against a wall, its rungs from under the water up to the edge
    for (const s of [-0.3, 0.3]) box(K.S.zinc, x + (nx ? 0 : s), foot, z + (nz ? 0 : s), 0.06, top - foot + 0.95, 0.06, false);
    for (const s of [-0.3, 0.3]) for (const y of [top - 0.35, top - 1.1]) box(K.S.zinc, x + (nx ? -nx * 0.11 : s), y, z + (nz ? -nz * 0.11 : s), nx ? 0.22 : 0.05, 0.05, nz ? 0.22 : 0.05, false); // held off the wall
    for (let y = foot + 0.3; y < top; y += 0.4) box(COL.steel, x, y, z, nx ? 0.05 : 0.6, 0.05, nz ? 0.05 : 0.6, false);
    W.ladders.push({ x: p.x + x, z: p.z + z, nx, nz, rung0: y0 + foot + 0.3, top: y0 + top, r: 0.85, minY: y0 + foot - 1.5, maxY: y0 + top + 0.3 });
  };
  const flood = (x, z, yaw, h = 7) => { put(P.floodlight(h), x, z, yaw); round(x, z, 0.3, h); lamp(x, z, yaw, h); };

  // oil and grime on the concrete: ragged rounds, a darker one within
  const stain = (x, z, r) => { for (const [q, c, y] of [[1, '#8b877c', 0.05], [0.55, '#76736a', 0.054]]) { const n = 13, pts = []; for (let i = 0; i < n; i++) { const a = i / n * N * 2, l = r * q * (0.7 + rnd() * 0.45); pts.push(new THREE.Vector2(Math.cos(a) * l, Math.sin(a) * l * 0.7)); } mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), x, y, z, c, -N / 2, 0, 0); } };
  const paved = (x0, x1, z0, z1) => W.footprints.push({ minX: p.x + x0, maxX: p.x + x1, minZ: p.z + z0, maxZ: p.z + z1, bare: true }); // (nothing grows through it; not on the map)

  // ---- the walls in the water ----
  const depth = DECK - CUT + 1.5;
  for (const [a, b] of [[-72, -36], [-36, 0], [0, 36], [36, 72]]) box(C.quay, SHORE - 1.25, -depth, (a + b) / 2, 3.5, depth + 0.06, b - a);
  for (const [a, b] of [[-62.5, -31], [-31, 1], [1, DOCK - 7], [DOCK + 7, 62.5]]) box(C.quay, (QUAY[0] + QUAY[1]) / 2, -depth, (a + b) / 2, QUAY[1] - QUAY[0], depth + 0.06, b - a);
  box(C.quay, 47.5, -1.2, DOCK, 25, 1.26, 14); deck(19, 24.4, -72, 72); deck(35, 60, -62.4, 62.4); // (whatever the ground does under their edges)
  // over the dock's tunnel the quay is only a deck
  for (const x of [35.75, 59.25]) { for (const s of [-1, 1]) box(C.quayDark, x, -depth, DOCK + s * 5, 1.5, depth - 1.2, 4); box(C.quayDark, x, -7.3, DOCK, 1.5, 6.1, 6); box(C.quayDark, x, -depth, DOCK, 1.5, depth - 11.52, 6); } // (its sides, what is over it, and the sill it stands on, down into the bed)
  // sheet piling down their faces, a darker edge along the top, bollards
  const pile = (x, a, b, face) => { const n = Math.ceil((b - a) / 24), l = (b - a) / n; for (let i = 0; i < n; i++) { const z = a + (i + 0.5) * l, ry = face > 0 ? -N / 2 : N / 2; x += face * 0.09; mesh(K.piles(l, 4.3), x, -4.6, z, K.S.pile, 0, ry); mesh(K.piles(l, 0.5, 0.035), x, -1.95, z, K.S.weed, 0, ry); mesh(K.piles(l, 0.1, 0.03), x, -1.38, z, '#77736a', 0, ry); } };
  pile(SHORE + 0.5, -72, 72, 1); pile(QUAY[0], -62.5, DOCK - 4, -1); pile(QUAY[0], DOCK + 4, 62.5, -1); pile(QUAY[1], -62.5, 62.5, 1); // (weed as high as the tide comes)
  for (const [x, a, b] of [[SHORE + 0.3, -72, 72], [QUAY[0] + 0.2, -62.5, 62.5], [QUAY[1] - 0.2, -62.5, 62.5]]) for (let z = a; z < b - 1; z += 24) { const l = Math.min(24, b - z); box(C.quayDark, x, -0.36, z + l / 2, 0.62, 0.52, l - 0.1); }
  for (let z = -56; z <= 60; z += 9) { put(K.bollard(), 58.9, z, 0, 0.06); round(58.9, z, 0.24, 0.65); for (const o of [2.5, 6]) { mesh(K.tyre(0.55, 0.3), 60.42, -0.95, z + o, '#242526', 0, 0, N / 2); for (const e of [-0.16, 0.16]) mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.75, 5), 60.4, -0.3, z + o + e, K.S.frame); } }

  // ---- the yard: a pale concrete road in from the west, and the lanes ----
  const slab = (x, z, w, d, low = 0) => { const q = rnd(); box(q < 0.4 ? C.pave : q < 0.75 ? C.pave2 : C.pave3, x, -0.3 - low, z, w - 0.06, 0.335 + (q > 0.5 ? 0.012 : 0), d - 0.06, false); };
  for (let x = -86; x < 18; x += 5) for (const z of [-2.5, 2.5]) slab(x + 2.5, z, 5, 5);
  for (let z = -76; z < 76; z += 5) for (const x of [-2.5, 2.5]) if (Math.abs(z + 2.5) > 5) slab(x, z + 2.5, 5, 5, 0.003);
  for (let x = -56; x < -6; x += 7) for (const z of [-12, -19, -26]) slab(x + 3.5, z, 7, 7, 0.006);
  for (let z = -58; z < 22; z += 5) slab(16.35, z + 2.5, 6.7, 5, 0.006); // (where two lanes meet, one lies a hair lower)
  for (let z = 24; z < 56; z += 4) slab(16.4, z + 2, 6.6, 4); for (const z of [-68, -63, 58.5, 63.5, 68.5]) slab(18.4, z, 2.6, 5);
  box('#5f5c54', -74, -0.3, 0, 25, 0.315, 0.4, false); for (const s of [-1, 1]) box('#5f5c54', 0, -0.3, s * 69, 0.4, 0.315, 15, false); // (what shows down the joints of the ways in)
  paved(-87, -60, -5.4, 5.4); paved(-5.4, 5.4, -77, -60); paved(-5.4, 5.4, 60, 77);
  for (const [x, z, r] of [[-29.4, -17, 1.5], [-21, -16.4, 1.1], [-12, 2, 1.0], [3, 30, 1.2], [16, -8, 1.3], [-50, -12.6, 1.2], [9.6, 15, 0.9], [2, -36, 1.4], [-40, 2.6, 1.3]]) stain(x, z, r);

  // ---- the canal: chain-link along its bank, and two footbridges ----
  const BR = [-22, 12];
  for (const [a, b] of [[-61, BR[0] - 1.6], [BR[0] + 1.6, BR[1] - 1.6], [BR[1] + 1.6, 22]]) fenceLine(20.6, a, 20.6, b);
  for (const z of BR) {
    const w = 2.4, x0 = SHORE - 0.6, x1 = QUAY[0] + 0.8, mid = (x0 + x1) / 2, len = x1 - x0;
    box(COL.greyDark, mid, -0.12, z, len, 0.2, w); deck(x0 - 0.4, x1 + 0.4, z - w / 2, z + w / 2, DECK + 0.08);
    for (let x = x0 + 0.3; x < x1; x += 0.6) box(COL.steel, x, 0.085, z, 0.05, 0.012, w - 0.1, false); // the grating
    for (const s of [-1, 1]) {
      box(COL.rust, mid, -0.4, z + s * (w / 2 - 0.08), len, 0.3, 0.14, false); { const g = grp(); K.rail(g, [x0, z + s * (w / 2 - 0.04)], [x1, z + s * (w / 2 - 0.04)], 0.08, 1.1); put(g, 0, 0); solid(mid, z + s * w / 2, len, 1.15, 0.12); }
      for (const x of [x0 + 3.4, x1 - 3.4]) mesh(new THREE.BoxGeometry(0.14, 4.4, 0.14), x + (x < mid ? -1.5 : 1.5), -2, z + s * 0.9, COL.rust, 0, 0, x < mid ? -0.75 : 0.75);
    }
    W.footprints.push({ minX: p.x + 14, maxX: p.x + 43, minZ: p.z + z - 2.5, maxZ: p.z + z + 2.5 });
  }
  for (const z of [-46, -8, 20]) ladder(SHORE + 0.72, z, 1, 0, 0.06);
  for (const z of [-34, 6]) ladder(QUAY[1] + 0.22, z, 1, 0, 0.06);

  // ---- bunkers: poured concrete in steps, their edges rounded ----
  const stepped = (x, z, rot, w, d, o) => {
    const f = house(x, z, rot, w, d, { H: 3.3, door: 2.4, wall: P.paint(C.bunker), roof: P.paint(C.bunkerTop), parapet: false, ...o }), top = f.y - y0 + 0.2 + 3.3 + 0.25;
    mesh(rounded(w + 1.8, 1.7, d + 1.8, 0.9), x, top, z, C.bunkerTop); solid(x, z, w + 1.2, 1.6, d + 1.2, top + 0.3);
    mesh(rounded(w - 4, 2.2, d - 3.6, 1.0), x, top + 1.7, z, C.bunker); solid(x, z, w - 4.2, 2.1, d - 3.8, top + 2);
    for (let i = 0; i < 3; i++) box('#23241f', x + (i - 1) * w * 0.28, top + 2.6, z + (d - 3.6) / 2 + 0.02, 1.3, 0.24, 0.06, false); // slits
    for (let i = 0; i < 16; i++) { const h = 0.25 + rnd() * 0.75; box(i % 3 ? '#928f83' : '#85837a', x + (rnd() - 0.5) * w * 1.02, top + 0.82 - h, z + (d + 1.8) / 2 + 0.004, 0.03 + rnd() * 0.05, h, 0.012, false); } // where the rain runs off it
    for (const s of [-1, 1]) { for (const e of [w / 2 - 0.35]) { mesh(K.buttress(1.5, 0.45, 2.9, 0.6), x + s * e, -0.1, z + d / 2, C.bunker); solid(x + s * e, z + d / 2 + 0.55, 0.6, 2.2, 1.1); } for (const e of [-0.3, 0.3]) { mesh(K.buttress(1.3, 0.35, 2.9, 0.6), x + s * w / 2, -0.1, z + e * d, C.bunker, 0, s * N / 2); solid(x + s * (w / 2 + 0.48), z + e * d, 0.96, 2.2, 0.6); } }
    return top + 3.9;
  };
  // the command centre, at the seaward end of the quay (toc.js): what is built between these lines goes up with it
  const cz = -47, toc = new CommandCentre(k, 48, cz), spots = W.lootSpots.length, roof = stepped(48, cz, 0, 19, 13, { use: 'toc', chest: false, blind: true }); W.lootSpots.length = spots;
  for (const [x, z, yaw] of [[43.5, cz, -0.9], [47.6, cz + 1.8, 0.5]]) put(P.dish(), x, z, yaw, roof); solid(43.5, cz, 2.4, 1.6, 2.4, roof); box(COL.greyDark, 50.6, roof - 0.1, cz - 1.6, 1.8, 1.0, 1.4, false); box(COL.steel, 50.6, roof + 0.9, cz - 1.6, 1.5, 0.08, 1.1, false);
  toc.finish(k, roof, [6, -1]); post(50.4, cz + 3.4, toward(-0.2, 1), 'guard', 0.15); post(41.4, cz + 3.2, toward(1, 0.1), 'guard', 0.15);
  put(P.mast(11), 57.5, -58.5, 0.8, 0.06); round(57.5, -58.5, 0.8, 11); loot(39.6, cz + 9.4); chest(56.4, cz + 9.6, toward(0, 1));
  bags(44.4, cz + 9.6, 3.2); bags(52, cz + 9.6, 3.2); flood(37, -39, toward(1, 0.6)); flood(58, -36, toward(-1, -0.3));
  // quarters, in the yard
  stepped(-38, -44, 0, 17, 10.5, { use: 'barracks' });

  // the pillbox over the canal, a gun on its roof
  { const x = 13.6, z = -44, w = 9, d = 9, h = 3.5;
    mesh(rounded(w, h, d, 0.35), x, -0.2, z, C.bunker); solid(x, z, w, h - 0.2, d); const t = h - 0.2;
    for (const s of [-1, 1]) { box(C.bunkerTop, x, t - 0.02, z + s * (d / 2 - 0.24), w + 0.02, 0.85, 0.5); box(C.bunkerTop, x + (s > 0 ? w / 2 - 0.24 : 0), s > 0 ? t - 0.02 : t - 0.6, z, s > 0 ? 0.5 : 0.01, 0.6, s > 0 ? d - 1 : 0.01, s > 0); }
    for (const s of [-1, 1]) box(C.bunkerTop, x - w / 2 + 0.24, t - 0.02, z + s * 2.6, 0.5, 0.85, 2.9);
    for (const [a, b, ww, dd] of [[0, d / 2, 3.2, 0.2], [0, -d / 2, 3.2, 0.2], [w / 2, 0, 0.2, 3.2]]) { const L = ww > 1, q = (c, y, l, h, o) => box(c, x + a, y, z + b, L ? l : o, h, L ? o : l, false); q(C.bunkerTop, 1.18, 3.9, 0.88, 0.16); q('#5b5a53', 1.3, 3.6, 0.62, 0.2); q('#191a18', 1.45, 3.2, 0.3, 0.22); q(C.bunkerTop, 2.02, 4.1, 0.12, 0.5); }
    for (const y of [1.05, 2.25]) { for (const s of [-1, 1]) box('#6f6e65', x, y, z + s * (d / 2 + 0.001), w - 0.6, 0.025, 0.012, false); for (const s of [-1, 1]) box('#6f6e65', x + s * (w / 2 + 0.001), y, z, 0.012, 0.025, d - 0.6, false); }
    for (let i = -1; i <= 1; i++) { for (const s of [-1, 1]) { box('#6f6e65', x + i * 2.3 + 1.15, 0, z + s * (d / 2 + 0.001), 0.025, t, 0.012, false); box('#6f6e65', x + s * (w / 2 + 0.001), 0, z + i * 2.3 + 1.15, 0.012, t, 0.025, false); } }
    put(K.steelDoor(), x - w / 2, z - 2.5, -N / 2); box(C.quayDark, x - w / 2 - 0.5, -0.1, z - 2.5, 1.0, 0.14, 1.7, false); for (const [a, b] of [[-3, 2.6], [-3, -2.6]]) { mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 10), x + a, t + 0.35, z + b, K.S.steel); mesh(new THREE.ConeGeometry(0.2, 0.16, 12), x + a, t + 0.76, z + b, K.S.steel); }
    ladder(x - w / 2 - 0.12, z, -1, 0, t, 0.05);
    const g = grp(); P.cyl(g, COL.greyDark, 0.5, 0.7, 0.35, 0, 0.17, 0, 0, 0, 0, 12); P.cyl(g, COL.oliveDark, 0.14, 0.2, 0.9, 0, 0.7, 0); P.box(g, COL.oliveDark, 0.45, 0.35, 1.0, 0, 1.25, 0.1); for (const s of [-0.13, 0.13]) P.cyl(g, COL.black, 0.045, 0.055, 2.1, s, 1.3, -1.35, N / 2, 0, 0, 8); P.box(g, COL.olive, 1.3, 0.8, 0.06, 0, 1.35, -0.45); P.box(g, COL.greyDark, 0.3, 0.3, 0.45, 0.42, 1.15, 0.2);
    put(g, x + 1.4, z - 0.6, toward(1, -0.4), t); round(x + 1.4, z - 0.6, 0.7, t + 1.5); post(x + 0.2, z + 1.4, toward(1, 0.4), 'sniper', t + 0.05); }

  // ---- the long warehouse: three doors on the yard, one of them open; a tin roof gone rusty, with skylights ----
  { const x = -33, z = 33.5, w = 45, d = 14, Hw = 5.4, f = house(x, z, 2, w, d, { H: Hw, door: 5, wall: P.paint(C.wall), parapet: false, use: 'depot', chest: true, front: [] });
    const y = f.y - y0 + 0.2 + Hw + 0.5, half = d / 2 + 0.7, a = 0.3, len = half / Math.cos(a), rise = half * Math.tan(a);
    W.shell(f0, [-1, 1].map((s) => [new THREE.BoxGeometry(w + 1.6, 0.14, len).rotateX(s * a), x, y + rise / 2, z + s * half / 2, 0]));
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(w + 1.6, 0.14, len), x, y + rise / 2, z + s * half / 2, C.roof, s * a);
      for (let i = 0; i < 9; i++) { const sx = x - w / 2 + 4 + i * (w - 8) / 8, t = 0.34, yy = y + rise * (1 - t) + 0.1; if (s < 0) { mesh(new THREE.BoxGeometry(1.5, 0.1, 3.2), sx, yy, z + s * half * t * 1.2, '#8fa0a3', s * a); mesh(new THREE.BoxGeometry(1.7, 0.07, 3.4), sx, yy, z + s * half * t * 1.2, K.S.frame, s * a); }
        for (const o of [1.9, 3.1, -1.7]) { if (rnd() < 0.35 || Math.abs(sx + o - x) > w / 2) continue; const l = len * (0.3 + rnd() * 0.65), v = 0.5 * l / len + rnd() * (1 - l / len); mesh(new THREE.BoxGeometry(1.0, 0.012, l), sx + o, y + rise * (1 - v) + (o < 0 ? 0.1 : 0.082), z + s * half * v, rnd() < 0.5 ? C.roof2 : C.roof3, s * a); } } // sheets that have been changed, or have gone dull
    }
    box(K.S.zinc, x, y + rise - 0.02, z, w + 1.7, 0.12, 0.5, false); for (let i = 0; i < 5; i++) { const vx = x - 18 + i * 9; mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.4, 12), vx, y + rise + 0.25, z, K.S.zinc); mesh(new THREE.SphereGeometry(0.32, 14, 8), vx, y + rise + 0.62, z, K.S.zinc); }
    for (const s of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, rise * 0.9); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }); W.shell(f0, [[g.clone(), x + s * w / 2 - 0.15, y - 0.1, z, N / 2]]); mesh(g, x + s * w / 2 - 0.15, y - 0.1, z, C.wall, 0, N / 2); }
    for (const s of [-1, 1]) { put(K.shutter(s > 0 ? 1 : 3), x + s * 13.2, z - d / 2, N, 0.25); for (const e of [-1, 1]) round(x + s * 13.2 + e * 2.9, z - d / 2 - 0.55, 0.12, 1.2); } { const g = grp(); K.post(g, -3.1, 0.55); K.post(g, 3.1, 0.55); put(g, x, z - d / 2, N, 0.25); for (const e of [-1, 1]) round(x + e * 3.1, z - d / 2 - 0.55, 0.12, 1.2); }
    put(K.steelDoor(), x - 8, z - d / 2, N, 0.22); put(K.steelDoor(), x + 19.4, z - d / 2, N, 0.22);
    for (let i = 0; i < 8; i++) { const sx = x - w / 2 + 3.2 + i * 5.5; box('#a3b0b0', sx, 3.9, z + d / 2 + 0.03, 3.6, 0.95, 0.05, false); for (const e of [-1.2, 0, 1.2]) box(K.S.zinc, sx + e, 3.88, z + d / 2 + 0.045, 0.05, 0.99, 0.05, false); if (Math.abs(sx - x) > 3.4 && Math.abs(Math.abs(sx - x) - 13.2) > 4.6) box('#a3b0b0', sx, 3.9, z - d / 2 - 0.03, 2.6, 0.95, 0.05, false); } // translucent sheets, high up
    // inside: the steel frame it hangs on, lanes marked on the floor, a fork-lift truck
    for (let i = 0; i <= 8; i++) { const cx = x - w / 2 + 0.4 + i * (w - 0.8) / 8; if (i !== 4) box(K.S.steel, cx, 0.15, z - d / 2 + 0.34, 0.2, Hw, 0.16, false); box(K.S.steel, cx, 0.15, z + d / 2 - 0.34, 0.2, Hw, 0.16, false); box(K.S.steel, cx, Hw - 0.2, z, 0.16, 0.3, d - 0.6, false); for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), cx, Hw - 0.55, z + s * (d / 2 - 0.85), K.S.steel, s * 0.75); }
    for (const [a, b, c, e] of [[x, z - 1.9, w - 5, 0.1], [x, z + 1.9, w - 5, 0.1], [x - 3.1, z - 4.4, 0.1, 4.6], [x + 3.1, z - 4.4, 0.1, 4.6]]) box('#a98a3a', a, 0.152, b, c, 0.006, e, false);
    put(K.forklift(), x + 5.6, z + 3.6, 0.5, 0.15); solid(x + 5.6, z + 3.6, 1.7, 2.1, 2.7); W.interiors.clear(p.x + x + 5.6, p.z + z + 3.6, 2.2); W.interiors.clear(p.x + x + 4, p.z + z + 2, 1.4);
    box(C.quay, x, -0.3, z - d / 2 - 2.0, w + 2, 0.55, 3.2, false); // the loading apron
    // the harbour's records, on the machines at the far end
    const tx = x - w / 2 + 1.3, tz = z + 1.5; put(P.console3(), tx, tz, N / 2, 0.2); solid(tx, tz, 0.8, 1.1, 1.8); W.interiors.clear(p.x + tx + 0.8, p.z + tz, 2.2);
    for (let i = 0; i < 3; i++) { const g = grp(); P.box(g, '#22262a', 0.7, 2.0, 0.75, 0, 1.0, 0); for (let j = 0; j < 7; j++) { P.box(g, '#343a40', 0.02, 0.2, 0.64, 0.36, 0.3 + j * 0.25, 0); P.box(g, j % 3 ? '#59d16a' : '#e0a63a', 0.02, 0.03, 0.05, 0.375, 0.3 + j * 0.25, 0.22); } put(g, tx + 0.1, tz - 2.2 - i * 0.82, 0, 0.2); } solid(tx + 0.1, tz - 3, 0.8, 2.1, 2.5); W.interiors.clear(p.x + tx, p.z + tz - 3, 1.9);
    base.tasks.push({ kind: 'hack', label: 'Download the data logs', pos: new THREE.Vector3(p.x + tx + 0.75, y0, p.z + tz), reach: 2.4, done: false, screen: { x: p.x + tx, y: y0 + 0.2, z: p.z + tz, yaw: N / 2 } });
    base.boss = { x: p.x + x + 4, z: p.z + z + 2, y: y0 + 0.2, yaw: 0 };
    for (const [gx, gz] of [[-50, 23.2], [-24, 23]]) { put(P.barrels(4), gx, gz, 0.3, 0.2); solid(gx, gz, 1.3, 1.1, 1.3); } W.crate(p.x - 41, p.z + 23, 1.2, 2); W.crate(p.x - 14, p.z + 23.4, 1.1, 1);
  }

  // ---- the boat shed: a rusted arch over the canal, open at both ends to the water ----
  { const x0 = 13, x1 = 43, x = 28, z0 = DOCK - 16, z1 = DOCK + 16, w = x1 - x0, L = z1 - z0, h = 5.6, sq = 0.36;
    const arch = (r, inward) => { const g = new THREE.CylinderGeometry(r, r, L + 1.4, 30, 8, true, -N / 2, N); g.rotateX(-N / 2); g.scale(1, sq, 1); if (inward) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } const n = g.attributes.normal.array; for (let i = 0; i < n.length; i++) n[i] *= -1; } return g; };
    { const e = new THREE.CircleGeometry(w / 2 + 0.5, 26, 0, N).scale(1, sq, 1); W.shell(f0, [[arch(w / 2 + 0.7, false), x, h, DOCK, 0, true], [e, x, h, z1 + 0.1, 0], [e, x, h, z0 - 0.1, N]]); }
    mesh(arch(w / 2 + 0.7, false), x, h, DOCK, C.shed); mesh(arch(w / 2 + 0.55, true), x, h - 0.02, DOCK, C.shedDark);
    for (let i = 0; i < 9; i++) { const zz = z0 + i * L / 8; for (let j = 0; j < 14; j++) { const a = -N / 2 + (j + 0.5) * N / 14, r = w / 2 + 0.3, px = Math.sin(a) * r, py = Math.cos(a) * r * sq, t = Math.atan2(Math.sin(a) * sq, Math.cos(a)); mesh(new THREE.BoxGeometry(r * N / 14 * Math.hypot(Math.cos(a), Math.sin(a) * sq) + 0.12, 0.2, 0.16), x + px, h + py, zz, COL.greyDark, 0, 0, -t); } }
    for (let i = 0; i < 26; i++) { const j = Math.floor(rnd() * 14), a = -N / 2 + (j + 0.5) * N / 14, r = w / 2 + 0.71, t = Math.atan2(Math.sin(a) * sq, Math.cos(a)), l = 2 + rnd() * 5; mesh(new THREE.BoxGeometry(r * N / 14 * Math.hypot(Math.cos(a), Math.sin(a) * sq) * 0.9, 0.012, 1.0), x + Math.sin(a) * r, h + Math.cos(a) * r * sq + 0.006 + i * 0.001, z0 + 1 + Math.floor(rnd() * (L - 2)), i % 5 ? (i % 2 ? '#6b4237' : '#7f5040') : '#93a0a0', 0, 0, -t); void l; } // sheets of another age, and a few that let the light in
    // side walls, each with a door to the yard or the quay
    for (const s of [-1, 1]) { const wx = s < 0 ? x0 : x1; for (const [a, b] of [[z0, DOCK - 10.5], [DOCK - 6.5, z1]]) box(C.shed, wx, -0.1, (a + b) / 2, 0.24, h + 0.4, b - a); box(C.shed, wx, 3.4, DOCK - 8.5, 0.24, h - 3.1, 4); for (const e of [-10.5, -6.5]) box(K.S.frame, wx, 0, DOCK + e, 0.36, 3.5, 0.18, false); box(K.S.frame, wx, 3.42, DOCK - 8.5, 0.36, 0.16, 4.2, false); box(K.S.frame, wx + s * 0.2, 3.62, DOCK - 6.5, 0.1, 0.12, 8.3, false); { const lz = DOCK - 4.25, X = wx + s * 0.27; box('#5f6f72', X, 0.08, lz, 0.07, 3.5, 4.1); for (const y of [0.1, 1.75, 3.42]) box(K.S.frame, X + s * 0.05, y, lz, 0.05, 0.13, 4.1, false); for (const e of [-2, 2]) box(K.S.frame, X + s * 0.05, 0.1, lz + e, 0.05, 3.45, 0.13, false); for (const e of [-1, 1]) { mesh(new THREE.BoxGeometry(0.04, 0.1, 4.3), X + s * 0.05, 1 + (e > 0 ? 1.66 : 0), lz, K.S.frame, e * 0.36); mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), X, 3.66, lz + e * 1.5, K.S.frame, 0, 0, N / 2); } box('#26282a', X + s * 0.09, 1.2, lz - 1.8, 0.05, 0.35, 0.05, false); } for (let zz = z0; zz <= z1; zz += 4) if (Math.abs(zz - DOCK + 8.5) > 2.2) box(COL.greyDark, wx, -0.1, zz, 0.42, h + 0.5, 0.26); }
    for (const s of [-1, 1]) { const zz = s < 0 ? z0 : z1; // the ends: tin above and at the corners, a way in along each bank
      for (const [a, b] of [[x0, x0 + 1.4], [x0 + 4.6, SHORE - 1], [QUAY[0] + 0.6, x1 - 4], [x1 - 1.2, x1]]) box(C.shed, (a + b) / 2, -0.1, zz, b - a, h + 0.4, 0.22);
      for (const [a, b] of [[x0 + 1.4, x0 + 4.6], [x1 - 4, x1 - 1.2]]) { box(C.shed, (a + b) / 2, 3, zz, b - a, h - 2.7, 0.22); for (const e of [a, b]) box(K.S.frame, e, 0, zz, 0.14, 3.05, 0.32, false); box(K.S.frame, (a + b) / 2, 2.95, zz, b - a + 0.14, 0.14, 0.32, false); }
      const end = new THREE.CircleGeometry(w / 2 + 0.5, 26, 0, N); end.scale(1, sq, 1); const back = end.clone().rotateY(N); mesh(end, x, h, zz + 0.1, C.shed); mesh(back, x, h, zz - 0.1, C.shedDark); box(COL.greyDark, x, h - 0.25, zz, w, 0.4, 0.4, false);
      for (let i = -3; i <= 3; i++) { const X = x + i * 2.4, Z = zz + s * 0.12; box(K.S.frame, X, h + 1.32, Z, 1.6, 1.26, 0.05, false); box(i === 1 && s < 0 ? '#1b2226' : K.S.glass, X, h + 1.4, Z + s * 0.02, 1.44, 1.1, 0.04, false); for (const e of [-0.24, 0.24]) box(K.S.frame, X + e, h + 1.4, Z + s * 0.035, 0.035, 1.1, 0.04, false); box(K.S.frame, X, h + 1.94, Z + s * 0.035, 1.44, 0.035, 0.04, false); box(K.S.zinc, X, h + 1.27, Z + s * 0.08, 1.7, 0.05, 0.16, false); } }
    // inside: the travelling hoist with a swimmers' sled hanging from it, and what divers need along the walls
    const hz = DOCK + 9; for (const xx of [17.6, 38.8]) put(K.runway(L - 1), xx, DOCK, 0, h - 0.72); put(K.gantry(21.2, -1.2, 1.7), 28.2, hz, 0, h - 0.2); for (let i = 0; i < 5; i++) { const lz = z0 + 4 + i * 6; mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 5), x + (i % 2 ? 5 : -5), h + 3.2, lz, K.S.frame); mesh(new THREE.CylinderGeometry(0.08, 0.34, 0.3, 14), x + (i % 2 ? 5 : -5), h + 2.4, lz, K.S.zinc); mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), x + (i % 2 ? 5 : -5), h + 2.25, lz, COL.lamp); }
    put(K.sled(), x - 1, hz + 0.15, 0, 1.6);
    put(K.bottles(9), 13.45, DOCK - 1.7, 0, 0.06); solid(13.45, DOCK - 1.7, 0.4, 0.9, 2.9);
    put(K.torpedo(), 15.2, DOCK + 2.7, 0, 0.06); solid(15.2, DOCK + 2.7, 0.9, 1.1, 5); put(K.torpedo(), 16.4, DOCK + 7.6, 0.05, 0.06); solid(16.4, DOCK + 7.6, 0.9, 1.1, 5);
    for (const [g, a, b, yaw, ww, hh, dd] of [[K.bench(), 42.75, DOCK - 1, -N / 2, 0.9, 2.1, 2.6], [K.suits(), 42.7, DOCK + 13.2, -N / 2, 0.8, 1.9, 2.7], [K.lockers(5), 13.25, DOCK + 11.6, N / 2, 0.6, 1.9, 2.2], [K.compressor(), 13.9, DOCK - 5, N / 2, 0.7, 1.2, 1.6], [K.cableReel(), 41.6, DOCK + 7.6, 0.2, 1.3, 1.7, 1.8]]) { put(g, a, b, yaw, 0.06); solid(a + (yaw < 0 ? -0.4 : yaw > 1 && ww < 0.65 ? 0.27 : 0), b, ww, hh, dd); }
    { const was = W._floor; W._floor = DECK + 0.06; W.crate(p.x + 41.4, p.z + DOCK + 10, 1.2, 2); W.crate(p.x + 41.5, p.z + DOCK + 4, 1.1, 1); W._floor = was; } // (on the deck: the ground there is the canal's bed)
     chest(14.4, z1 - 2, toward(1, 0)); loot(39.4, DOCK + 6.4);
    for (const zz of [DOCK - 12, DOCK - 3, DOCK + 6]) for (const xx of [SHORE + 0.45, QUAY[0] + 0.05]) box(COL.yellow, xx, 0.065, zz, 0.5, 0.02, 2.4, false); // the dock's edge, marked
    ladder(SHORE + 0.72, DOCK - 4, 1, 0, 0.06); ladder(QUAY[0] - 0.22, DOCK - 7.6, -1, 0, 0.06);
    lampIn(15, DOCK + 11, toward(1, -0.6)); lampIn(41.4, DOCK - 11.5, toward(-1, 0.6));
    function lampIn(a, b, yaw) { put(P.floodlight(4.6), a, b, yaw); round(a, b, 0.25, 4.6); lamp(a, b, yaw, 4.6); }
  }

  // ---- the quay ----
  const cols = { red: '#74443a', yellow: '#a07c36', grey: '#737a7c', green: '#4f5e4a', blue: '#435a69', rust: '#74473a' }; P.made({ paint: Object.values(cols).flatMap((c) => [c, ...[0.8, 0.62].map((f) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString())]) });
  const box20 = (x, z, turned, c, lvl = 0) => { const y = 0.06 + lvl * 2.6; put(P.container(cols[c]), x, z, turned ? N / 2 : 0, y); solid(x, z, turned ? 6.06 : 2.44, 2.6, turned ? 2.44 : 6.06, y); };
  for (const [x, z, t, c, l] of [[56, -30, 0, 'grey'], [53.3, -30, 0, 'blue'], [56, -30, 0, 'green', 1], [56, -23, 0, 'red'], [56, -23, 0, 'grey', 1], [53.2, -22.6, 0, 'yellow'], [49, -31.6, 1, 'red'], [55, 7.4, 1, 'yellow'], [55, 7.4, 1, 'red', 1], [55, 10.1, 1, 'grey'], [47.6, 9.4, 1, 'green'], [56, 15.6, 0, 'blue'], [53.2, 16, 0, 'grey'], [56, 15.6, 0, 'yellow', 1], [49.2, 20.2, 1, 'rust'], [55.4, 22.4, 1, 'grey'], [55.2, 58.6, 1, 'blue'], [49, 60.4, 1, 'yellow']]) box20(x, z, t, c, l);
  for (let i = 0; i < 16; i++) { const a = [[46.2, -27], [42.4, -17.5], [48.6, -18], [45.6, 5.8], [50.8, 14.6], [44.6, 16.4], [46.6, 24.6], [51.8, 26]][i % 8], s = 0.9 + rnd() * 0.4; W.crate(p.x + a[0] + (i > 7 ? 1.4 : 0), p.z + a[1] + (i > 7 ? 0.5 : 0), s, i % 3 === 0 ? 2 : 1); }
  for (let z = -56; z < 62; z += 6) if (Math.abs(z - cz) > 9) box('#74726a', 47.5, 0.062, z, 24.4, 0.002, 0.035, false); box('#74726a', 47.5, 0.062, 0, 0.035, 0.002, 108, false); box('#a98a3a', 59.15, 0.062, 0, 0.12, 0.006, 124, false); // joints, and the line to stay behind
  for (const rx of [44.9, 52.1]) { box('#4c4a45', rx, 0.062, -11.5, 0.34, 0.009, 30, false); for (const e of [-0.05, 0.05]) box(K.S.steel, rx + e * 0.1, 0.066, -11.5, 0.07, 0.03, 30, false); for (const e of [-26.4, 3.4]) { box(K.S.frame, rx, 0.06, e, 0.5, 0.75, 0.3); box(COL.yellow, rx, 0.5, e, 0.54, 0.16, 0.34, false); } } // what the crane runs on
  for (const [a, b, r] of [[47, -12, 1.3], [54, -4, 1.0], [43, 2, 1.1], [50, 24.6, 1.2], [57, 34, 1.4], [41, 47, 1.0], [40, -28, 1.2]]) stain(a, b, r);
  for (const [a, b] of [[58.3, -38], [58.3, -12.6], [58.3, 31]]) { put(K.lifering(), a, b, N / 2, 0.06); round(a, b, 0.12, 1.8); }
  put(K.cableReel(), 41.2, -24.6, 0.4, 0.06); solid(41.2, -24.6, 1.3, 1.7, 1.8); put(K.palletStack(8), 43.4, 8.6, 0.12, 0.06); solid(43.4, 8.6, 1.3, 1.25, 1.1); put(K.palletStack(5), 44.9, 9.0, -0.3, 0.06); solid(44.9, 9.0, 1.3, 0.8, 1.2); put(K.forklift(), 50.2, 6.6, 1.2, 0.06); solid(50.2, 6.6, 2.7, 2.1, 1.9);
  { const x = 48.5, z = -6, g = grp(), Y = K.S.crane, D = COL.greyDark; // a portal crane, its jib out over the barge
    for (const a of [-1, 1]) for (const b of [-1, 1]) { P.box(g, Y, 0.55, 8.4, 0.55, a * 3.6, 4.2, b * 4); P.box(g, D, 0.9, 0.7, 2.2, a * 3.6, 0.35, b * 4); for (const o of [-0.6, 0.6]) P.cyl(g, COL.black, 0.3, 0.3, 0.3, a * 3.6, 0.3, b * 4 + o, 0, 0, N / 2, 10); solid(x + a * 3.6, z + b * 4, 0.9, 8.4, 2.2); }
    for (const b of [-1, 1]) { P.box(g, Y, 7.8, 0.7, 0.55, 0, 8.4, b * 4); P.box(g, Y, 0.2, 9.6, 0.2, 0, 4.6, b * (4 + 0.06), 0, 0, N / 4); P.box(g, Y, 0.2, 9.6, 0.2, 0, 4.6, b * (4 + -0.06), 0, 0, -N / 4); } for (const a of [-1, 1]) P.box(g, Y, 0.55, 0.7, 8.4, a * 3.6, 8.4, 0); P.box(g, D, 6.4, 0.2, 7, 0, 8.8, 0); for (const b of [-1, 1]) { P.box(g, D, 0.5, 0.5, 0.34, 0, 4.6, b * 4); for (const a of [-1, 1]) for (const y of [1.45, 7.75]) P.box(g, D, 0.5, 0.6, 0.3, a * 3.2, y, b * 4); } // (a plate where the braces cross and where they meet the legs)
    const t = grp(); t.position.y = 8.9; t.rotation.y = -1.25; g.add(t); K.craneTop(t);
    for (let i = 0; i < 20; i++) P.box(g, K.S.steel, 0.4, 0.035, 0.035, -3.6, 0.7 + i * 0.4, 4.42); for (const e of [-0.2, 0.2]) P.box(g, K.S.steel, 0.04, 9.4, 0.04, -3.6 + e, 5.0, 4.42); for (let i = 0; i < 6; i++) K.add(g, new THREE.TorusGeometry(0.36, 0.016, 5, 12), K.S.steel, -3.6, 3 + i * 1.05, 4.72, N / 2); K.rail(g, [-3.2, 3.5], [3.2, 3.5], 8.9); K.rail(g, [-3.2, -3.5], [3.2, -3.5], 8.9);
    const jl = 23, ja = 0.62, j = grp(); j.position.set(0, 2.6, -1.8); j.rotation.x = ja; t.add(j); for (const [a, b] of [[-0.6, 0], [0.6, 0], [-0.35, 0.95], [0.35, 0.95]]) P.box(j, Y, 0.13, 0.13, jl, a, b, -jl / 2); for (let i = 0; i < 15; i++) { P.box(j, Y, 0.07, 1.25, 0.07, -0.48, 0.47, -0.8 - i * 1.52, 0.75 * (i % 2 ? 1 : -1)); P.box(j, Y, 0.07, 1.25, 0.07, 0.48, 0.47, -0.8 - i * 1.52, 0.75 * (i % 2 ? 1 : -1)); P.box(j, Y, 1.3, 0.07, 0.07, 0, 0, -0.8 - i * 1.52); }
    const tip = [2.6 + Math.sin(ja) * jl, -1.8 - Math.cos(ja) * jl]; P.box(t, '#1b1c1c', 0.05, 11, 0.05, 0, tip[0] - 5.5, tip[1]); K.hook(t, tip[0] - 11.2, tip[1]); { const a = new THREE.Vector3(0, 9.3, 1.3), b = new THREE.Vector3(0, tip[0], tip[1]), d = a.distanceTo(b); for (const s of [-0.7, 0.7]) P.box(t, '#1b1c1c', 0.05, 0.05, d, s, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.atan2(b.y - a.y, a.z - b.z)); }
    put(g, x, z, 0, 0.06); }
  // the barge alongside
  { const x = 66.3, z = -9, w = 10, L = 46; const E = L / 2 + 2.3; // raked at both ends
    { const sh = new THREE.Shape([[-E, -0.3], [-E, -0.95], [-E + 3.6, -3.4], [E - 3.6, -3.4], [E, -0.95], [E, -0.3]].map((q) => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(-N / 2); mesh(g, x, 0, z, K.S.hull); }
    box('#5d4e47', x, -0.3, z, w, 0.1, E * 2); solid(x, z, w, 3.3, L, -3.2); solid(x, z, w, 0.8, E * 2, -0.6); for (const s of [-1, 1]) { box('#3a2a28', x + s * (w / 2 - 0.09), -0.25, z, 0.2, 0.55, E * 2 + 0.02); box('#3a2a28', x, -0.25, z + s * (E - 0.09), w, 0.55, 0.2); box('#26201f', x + s * (w / 2 + 0.05), -0.72, z, 0.12, 0.22, E * 2 - 0.4, false); for (let i = 0; i < 24; i++) box('#3a2a28', x + s * (w / 2 - 0.3), -0.22, z - 22 + i * 1.9, 0.24, 0.42, 0.07, false); }
    for (let i = 0; i < 7; i++) mesh(K.tyre(0.5, 0.28), x - w / 2 - 0.2, -0.95, z - 20 + i * 6.4, '#242526', 0, 0, N / 2); // tyres between her and the quay
    { box('#6b5b52', x, -0.2, z + 3.4, 7.2, 0.6, 8.4); box('#7a3f31', x, 0.4, z + 3.4, 7.5, 0.1, 8.7); for (let i = 0; i < 6; i++) box('#5d4e47', x, 0.5, z - 0.1 + i * 1.4, 7.5, 0.06, 0.1, false); } // her hatch
    for (const b of [-21, -8, 8.4, 21.6]) { put(K.bitts(), x - 4.2, z + b, N / 2, -0.2); const q = Math.round((z + b + 56) / 9) * 9 - 56; for (const e of [0, 0.12]) mesh(K.line([58.9, 0.42 + e * 0.6, q], [x - 4.2, 0.12, z + b + e * 3], 0.16 + e, 0.032), 0, 0, 0, '#9a8a66'); } // made fast
    for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.42 - i * 0.07, 0.035, 6, 18), x + 3.4, -0.15 + i * 0.05, z - 21, '#9a8a66', N / 2);
    for (const [a, b, t, c, l] of [[-2.4, -15, 0, 'rust'], [1.6, -15, 0, 'blue'], [-2.4, -15, 0, 'grey', 1], [-2, -7, 0, 'green'], [2, 12, 0, 'red'], [-2, 12.4, 0, 'yellow'], [2, 12, 0, 'grey', 1]]) { put(P.container(cols[c]), x + a, z + b, 0, -0.2 + (l || 0) * 2.6); solid(x + a, z + b, 2.44, 2.6, 6.06, -0.2 + (l || 0) * 2.6); }
    put(K.wheelhouse(), x + 1.8, z + 19.3, 0, -0.2); solid(x + 1.8, z + 19.3, 4.4, 2.9, 4.2, -0.2); box(COL.greyDark, 60.7, -0.05, z - 1, 2.6, 0.12, 1.4); }
  base.boat = { x: p.x + 62.4, z: p.z - 50, yaw: 0 };

  // ---- vehicles, fuel, and what lies about ----
  parked(P.apc(...paints), { w: 2.8, l: 7, h: 2.8 }, -29, -20, 0.0); parked(P.truck(...paints), P.TRUCK, -21, -19.5, 0); parked(P.truck('#8a8f92', '#5b6064', '#9aa0a3'), P.TRUCK, -51, -14, N / 2); parked(P.jeep(...paints), P.JEEP, 9.4, 18, 0);
  const tank = (x, z, L) => { // in its bund: a low wall that would hold what leaked out of it
    put(K.tank(L), x, z, 0, 0.1); solid(x, z, L + 1.0, 3.6, 2.9); box(C.pave2, x, -0.2, z, L + 2.6, 0.29, 4.1, false); for (const s of [-1, 1]) { box(C.quay, x, -0.2, z + s * 2.05, L + 2.8, 0.62, 0.2); box(C.quay, x + s * (L / 2 + 1.3), -0.2, z, 0.2, 0.62, 3.9); } stain(x + L / 2 - 0.6, z + 1.2, 0.7);
  };
  tank(-15.5, -33.5, 9); tank(-46, 51, 8); tank(-46, 55.6, 8);
  bags(-15, -29.6, 6); bags(-22, -34, 5, N / 2); bags(-40, -30.2, 5); bags(-8.6, 14, 4, N / 2); bags(9, 8.6, 4); bags(-8.6, -9.4, 4); bags(40, 28.6, 3); bags(37.6, -33.4, 3); bags(-8.5, -40, 4, N / 2);
  for (const [x, z, t, c] of [[-24, 48, 0, 'grey'], [-27, 48, 0, 'red'], [-20, 55, 1, 'green'], [-54, -30, 0, 'rust'], [8.8, -20, 0, 'yellow']]) { put(P.container(cols[c]), x, z, t ? N / 2 : 0); solid(x, z, t ? 6.06 : 2.44, 2.6, t ? 2.44 : 6.06); }
  for (const [x, z] of [[-12, 47], [-35, 55], [-52, -22], [-10, -56]]) { put(P.barrels(4, COL.rust), x, z, 0.4); solid(x, z, 1.3, 0.9, 1.3); }
  W.crate(p.x - 34, p.z + 46.6, 1.2, 2); W.crate(p.x - 32.6, p.z + 47, 1.0, 1); W.crate(p.x + 9.5, p.z - 28, 1.2, 2); chest(-36, 56.4, 0); chest(-26, -56, 0); loot(-46, -26); loot(10, -53); loot(46, 27.4);
  for (const [x, z, s] of [[-57, 57, -1], [-57, -57, -1], [55, 53.6, 1]]) { W.tower(p.x + x, p.z + z, { H: 5.6, metal: true }); post(x, z, s < 0 ? toward(-1, -Math.sign(z) * -0.4) : toward(1, 0.4), 'sniper', 5.95); }
  flood(-8.6, -58, toward(0.4, 1)); flood(-9, 20, toward(-0.5, -1)); flood(-55, 8.6, toward(1, 0.2)); flood(8, 56, toward(-0.5, -1)); flood(-20, -36.8, toward(-0.2, 1)); flood(36.8, 20, toward(1, -0.4));

  // coils of wire out on the grass, and rubble where the banks run into the beach
  const wire = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 0.27), a = Math.atan2(x1 - x0, z1 - z0); for (let i = 0; i < n; i++) { const t = i / n; mesh(new THREE.TorusGeometry(0.47, 0.014, 3, 10), x0 + (x1 - x0) * t, W.heightAt(p.x + x0 + (x1 - x0) * t, p.z + z0 + (z1 - z0) * t) - y0 + 0.42, z0 + (z1 - z0) * t, COL.steel, 0, a + (i % 2 ? 0.42 : -0.42), 0); if (i % 14 === 0) box(COL.woodDark, x0 + (x1 - x0) * t, W.heightAt(p.x + x0 + (x1 - x0) * t, p.z + z0 + (z1 - z0) * t) - y0 - 0.3, z0 + (z1 - z0) * t, 0.08, 1.4, 0.08, false); } };
  wire(-76, -34, -70, -12); wire(-74, 16, -80, 38); wire(-40, -74, -14, -78); wire(-42, 75, -12, 79);

  // ---- who stands where, and who walks where ----
  for (const [x, z, dx, dz] of [[-12, -13, -1, 0.2], [18.6, -20, -1, 0], [44, cz + 7.8, 0.2, 1], [-33, 22.4, 0, -1], [16.6, DOCK - 14, -1, -0.3], [39.6, DOCK - 14.2, 1, -0.3], [50.5, -14.6, -0.2, -1], [41.5, DOCK + 18.6, 0.2, 1], [-38, -36.2, 0, 1], [-14, 51, 0.3, 1], [52, 48.6, 1, 0.2]]) post(x, z, toward(dx, dz));
  const way = (l) => base.loops.push(l.map(([x, z]) => ({ x: p.x + x, z: p.z + z })));
  way([[-55, -4], [-5, -4], [-4, -52], [4, -52], [5, -5], [17, -4], [17, 20], [5, 21], [4, 54], [-4, 54], [-5, 6], [-55, 5]]);
  way([[-68, 0], [-68, -56], [-56, -67], [0, -67], [15, -67], [0, -67], [-57, -67], [-68, -55], [-68, 0], [-68, 56], [-56, 67], [0, 67], [15, 67], [0, 67], [-57, 67], [-68, 55]]);
  way([[18, BR[0]], [38, BR[0]], [38, -32], [41, -32], [40, BR[1]], [18, BR[1]], [18, 0]]);

  p.berth = new Berth(W, p); base.tasks.push(p.berth.task);
}
