// Saltreach Harbour, above the water: the last site, and the biggest. A walled yard on the shore with a long warehouse, bunkers
// and a pillbox; a canal cut along its front, crossed by two footbridges; beyond it the quay, stacked with containers, with a
// crane, a barge alongside and the bunker that talks to the submarines; and over the canal the old boat shed, in whose dock the
// divers' tunnel begins (berth.js). Laid out by hand, in metres from the middle of the yard: x out to sea, z along the shore.
import * as THREE from 'three';
import * as P from './props.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { AT, CUT, DECK, DOCK, QUAY, SHORE } from './harbour.js';
import { Berth } from './berth.js';
import { SEA } from './world.js';

const { COL } = P;
const C = { quay: '#8c8a82', quayDark: '#6c6b64', pave: '#a5a197', pave2: '#989489', pave3: '#b0aca1', pile: '#5b5148', bunker: '#87867b', bunkerTop: '#a19f92', shed: '#7d3a2c', shedDark: '#5c2d24', roof: '#b9b2a6', rust: '#8a5038', wall: '#8b8a80' };
P.made({ corrugated: [C.shed, C.shedDark, C.roof, C.rust, C.pile], concrete: [C.quay, C.quayDark, C.pave, C.pave2, C.pave3, C.bunker, C.bunkerTop, C.wall] });
const toward = (dx, dz) => Math.atan2(-dx, -dz); // the way a man looks who looks that way

// a slab whose upper edges are rounded off, as poured bunkers' are: w along x, d along z
function rounded(w, h, d, r) {
  const s = new THREE.Shape(), a = d / 2; s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, h - r); s.quadraticCurveTo(a, h, a - r, h); s.lineTo(-a + r, h); s.quadraticCurveTo(-a, h, -a, h - r); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g;
}

export function buildPort(k) {
  const { W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, parked, paints, fenceLine, y0, f0, rnd } = k, M = W.mats, N = Math.PI;
  const grp = () => new THREE.Group(), mesh = (geo, x, y, z, c, rx = 0, ry = 0, rz = 0) => W.fmesh(f0, geo, x, y, z, P.paint(c), rx, ry, rz);
  const deck = (x0, x1, z0, z1, y = DECK + 0.06) => (W.decks || (W.decks = [])).push({ minX: p.x + x0, maxX: p.x + x1, minZ: p.z + z0, maxZ: p.z + z1, y });
  const ladder = (x, z, nx, nz, top, foot = SEA - y0 - 1.2) => { // set against a wall, its rungs from under the water up to the edge
    for (const s of [-0.3, 0.3]) box(COL.yellow, x + (nx ? 0 : s), foot, z + (nz ? 0 : s), 0.06, top - foot + 0.95, 0.06, false);
    for (let y = foot + 0.3; y < top; y += 0.4) box(COL.steel, x, y, z, nx ? 0.05 : 0.6, 0.05, nz ? 0.05 : 0.6, false);
    W.ladders.push({ x: p.x + x, z: p.z + z, nx, nz, rung0: y0 + foot + 0.3, top: y0 + top, r: 0.85, minY: y0 + foot - 1.5, maxY: y0 + top + 0.3 });
  };
  const flood = (x, z, yaw, h = 7) => { put(P.floodlight(h), x, z, yaw); round(x, z, 0.3, h); lamp(x, z, yaw, h); };

  // ---- the walls in the water ----
  const depth = DECK - CUT + 1.5;
  for (const [a, b] of [[-72, -36], [-36, 0], [0, 36], [36, 72]]) box(C.quay, SHORE - 1.25, -depth, (a + b) / 2, 3.5, depth + 0.06, b - a);
  for (const [a, b] of [[-62.5, -31], [-31, 1], [1, DOCK - 7], [DOCK + 7, 62.5]]) box(C.quay, (QUAY[0] + QUAY[1]) / 2, -depth, (a + b) / 2, QUAY[1] - QUAY[0], depth + 0.06, b - a);
  box(C.quay, 47.5, -1.2, DOCK, 25, 1.26, 14); deck(19, 24.4, -72, 72); deck(35, 60, -62.4, 62.4); // (whatever the ground does under their edges)
  // over the dock's tunnel the quay is only a deck
  for (const x of [35.75, 59.25]) { for (const s of [-1, 1]) box(C.quayDark, x, -depth, DOCK + s * 5, 1.5, depth - 1.2, 4); box(C.quayDark, x, -7.3, DOCK, 1.5, 6.1, 6); }
  // sheet piling down their faces, a darker edge along the top, bollards
  for (let z = -71; z <= 71; z += 1.5) box(C.pile, SHORE + 0.56, -4.6, z, 0.16, 4.3, 0.75, false);
  for (let z = -61.5; z <= 61.5; z += 1.5) { if (Math.abs(z - DOCK) > 4) box(C.pile, QUAY[0] - 0.06, -4.6, z, 0.16, 4.3, 0.75, false); box(C.pile, QUAY[1] + 0.06, -4.6, z, 0.16, 4.3, 0.75, false); }
  for (const [x, a, b] of [[SHORE + 0.3, -72, 72], [QUAY[0] + 0.2, -62.5, 62.5], [QUAY[1] - 0.2, -62.5, 62.5]]) for (let z = a; z < b - 1; z += 24) { const l = Math.min(24, b - z); box(C.quayDark, x, -0.36, z + l / 2, 0.62, 0.52, l - 0.1); }
  for (let z = -56; z <= 60; z += 9) { const g = grp(); P.cyl(g, COL.greyDark, 0.16, 0.2, 0.5, 0, 0.25, 0, 0, 0, 0, 10); P.cyl(g, COL.greyDark, 0.26, 0.22, 0.12, 0, 0.52, 0, 0, 0, 0, 10); put(g, 58.9, z, 0, 0.06); round(58.9, z, 0.24, 0.65); if (z % 2 === 0) { const t = grp(); P.cyl(t, COL.tire, 0.55, 0.55, 0.26, 0, 0, 0, 0, 0, N / 2, 14); put(t, 60.28, z + 3, 0, -1.0); } }

  // ---- the yard: a pale concrete road in from the west, and the lanes ----
  const slab = (x, z, w, d) => { const q = rnd(); box(q < 0.4 ? C.pave : q < 0.75 ? C.pave2 : C.pave3, x, -0.3, z, w - 0.06, 0.335 + (q > 0.5 ? 0.012 : 0), d - 0.06, false); };
  for (let x = -86; x < 18; x += 5) for (const z of [-2.5, 2.5]) slab(x + 2.5, z, 5, 5);
  for (let z = -76; z < 76; z += 5) for (const x of [-2.5, 2.5]) if (Math.abs(z + 2.5) > 5) slab(x, z + 2.5, 5, 5);
  for (let x = -56; x < -6; x += 7) for (const z of [-12, -19, -26]) slab(x + 3.5, z, 7, 7);
  for (let z = -58; z < 22; z += 5) slab(16.2, z + 2.5, 6.4, 5);
  for (const [x, z, w, d] of [[-30, -16, 3, 1.6], [-12, 2, 2, 1.2], [3, 30, 1.4, 3], [16, -8, 1.8, 2.4]]) box('#3f4144', x, 0.03, z, w, 0.012, d, false); // oil

  // ---- the canal: chain-link along its bank, and two footbridges ----
  const BR = [-22, 12];
  for (const [a, b] of [[-61, BR[0] - 1.6], [BR[0] + 1.6, BR[1] - 1.6], [BR[1] + 1.6, 22]]) fenceLine(20.6, a, 20.6, b);
  for (const z of BR) {
    const w = 2.4, x0 = SHORE - 0.6, x1 = QUAY[0] + 0.8, mid = (x0 + x1) / 2, len = x1 - x0;
    box(COL.greyDark, mid, -0.12, z, len, 0.2, w); deck(x0 - 0.4, x1 + 0.4, z - w / 2, z + w / 2, DECK + 0.08);
    for (let x = x0 + 0.3; x < x1; x += 0.6) box(COL.steel, x, 0.085, z, 0.05, 0.012, w - 0.1, false); // the grating
    for (const s of [-1, 1]) {
      box(COL.rust, mid, -0.4, z + s * (w / 2 - 0.08), len, 0.3, 0.14, false); fenceLine(x0, z + s * w / 2, x1, z + s * w / 2);
      for (const x of [x0 + 3.4, x1 - 3.4]) mesh(new THREE.BoxGeometry(0.12, 4.4, 0.12), x + (x < mid ? -1.5 : 1.5), -2, z + s * 0.9, COL.rust, 0, 0, x < mid ? -0.75 : 0.75);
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
    for (let i = 0; i < 5; i++) box(C.quayDark, x + (rnd() - 0.5) * w * 0.9, top - 0.05, z + (d + 1.8) / 2 + 0.012, 0.3 + rnd() * 0.5, 0.9 + rnd() * 0.5, 0.03, false); // streaks
    for (const s of [-1, 1]) { mesh(rounded(2.2, 2.4, 1.6, 0.5), x + s * (w / 2 - 0.6), -0.1, z + d / 2 + 0.9, C.bunker); solid(x + s * (w / 2 - 0.6), z + d / 2 + 0.9, 2.2, 2.3, 1.6); } // buttresses either side of the front
    return top + 3.9;
  };
  // the submarine command post, at the seaward end of the quay
  const cz = -47, roof = stepped(48, cz, 0, 19, 13, { use: 'office', chest: true });
  { const g = P.mast(17); put(g, 54, cz - 1, 0.3, roof); round(54, cz - 1, 0.8, roof + 14); put(P.mast(11), 57.5, -58.5, 0.8, 0.06); round(57.5, -58.5, 0.8, 11); const d = P.dish(); put(d, 43.5, cz, -0.9, roof); solid(43.5, cz, 2.4, 1.6, 2.4, roof); }
  comms(k, 43.6, cz - 5.1, roof);
  put(P.console3(), 50.5, cz - 5.1, 0, 0.2); solid(50.5, cz - 5.1, 1.8, 1.1, 0.8); W.interiors.clear(p.x + 50.5, p.z + cz - 4.4, 1.6);
  bags(44.4, cz + 9.6, 3.2); bags(52, cz + 9.6, 3.2); flood(37, -39, toward(1, 0.6)); flood(58, -36, toward(-1, -0.3));
  // quarters, in the yard
  stepped(-38, -44, 0, 17, 10.5, { use: 'barracks' });

  // the pillbox over the canal, a gun on its roof
  { const x = 13.6, z = -44, w = 9, d = 9, h = 3.5;
    mesh(rounded(w, h, d, 0.35), x, -0.2, z, C.bunker); solid(x, z, w, h - 0.2, d); const t = h - 0.2;
    for (const s of [-1, 1]) { box(C.bunkerTop, x, t - 0.02, z + s * (d / 2 - 0.25), w, 0.85, 0.5); box(C.bunkerTop, x + (s > 0 ? w / 2 - 0.25 : 0), s > 0 ? t - 0.02 : t - 0.6, z, s > 0 ? 0.5 : 0.01, 0.6, s > 0 ? d - 1 : 0.01, s > 0); }
    for (const s of [-1, 1]) box(C.bunkerTop, x - w / 2 + 0.25, t - 0.02, z + s * 2.6, 0.5, 0.85, 2.9);
    for (const [a, b, ww, dd] of [[0, d / 2, 3.2, 0.2], [0, -d / 2, 3.2, 0.2], [w / 2, 0, 0.2, 3.2]]) { box('#191a18', x + a, 1.45, z + b, ww, 0.32, dd, false); box(C.bunkerTop, x + a * 1.02, 1.8, z + b * 1.02, ww + (ww > 1 ? 0.6 : 0.3), 0.16, dd + (dd > 1 ? 0.6 : 0.3), false); }
    ladder(x - w / 2 - 0.12, z, -1, 0, t, 0.05);
    const g = grp(); P.cyl(g, COL.greyDark, 0.5, 0.7, 0.35, 0, 0.17, 0, 0, 0, 0, 12); P.cyl(g, COL.oliveDark, 0.14, 0.2, 0.9, 0, 0.7, 0); P.box(g, COL.oliveDark, 0.45, 0.35, 1.0, 0, 1.25, 0.1); for (const s of [-0.13, 0.13]) P.cyl(g, COL.black, 0.045, 0.055, 2.1, s, 1.3, -1.35, N / 2, 0, 0, 8); P.box(g, COL.olive, 1.3, 0.8, 0.06, 0, 1.35, -0.45); P.box(g, COL.greyDark, 0.3, 0.3, 0.45, 0.42, 1.15, 0.2);
    put(g, x + 1.4, z - 0.6, toward(1, -0.4), t); round(x + 1.4, z - 0.6, 0.7, t + 1.5); post(x + 0.2, z + 1.4, toward(1, 0.4), 'sniper', t + 0.05); }

  // ---- the long warehouse: three doors on the yard, one of them open; a tin roof gone rusty, with skylights ----
  { const x = -33, z = 33.5, w = 45, d = 14, Hw = 5.4, f = house(x, z, 2, w, d, { H: Hw, door: 5, wall: P.paint(C.wall), parapet: false, use: 'storage', chest: true });
    const y = f.y - y0 + 0.2 + Hw + 0.5, half = d / 2 + 0.7, a = 0.3, len = half / Math.cos(a), rise = half * Math.tan(a);
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(w + 1.6, 0.14, len), x, y + rise / 2, z + s * half / 2, C.roof, s * a);
      for (let i = 0; i < 9; i++) { const sx = x - w / 2 + 4 + i * (w - 8) / 8, t = 0.34, yy = y + rise * (1 - t) + 0.1; if (s < 0) { mesh(new THREE.BoxGeometry(1.5, 0.1, 3.2), sx, yy, z + s * half * t * 1.2, '#26343b', s * a); mesh(new THREE.BoxGeometry(1.75, 0.07, 3.45), sx, yy, z + s * half * t * 1.2, COL.greyDark, s * a); }
        const r = rnd(), v = 0.25 + rnd() * 0.65; mesh(new THREE.BoxGeometry(1.2 + r * 3.4, 0.03, 0.9 + rnd() * 2.4), sx + rnd() * 3 - 1.5, y + rise * (1 - v) + 0.085, z + s * half * v, C.rust, s * a); }
    }
    box(C.rust, x, y + rise - 0.02, z, w + 1.7, 0.16, 0.5, false);
    for (const s of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, rise * 0.9); sh.closePath(); mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }), x + s * w / 2 - 0.15, y - 0.1, z, C.wall, 0, N / 2); }
    solid(x, z, w, rise * 0.7, d * 0.6, y);
    for (const s of [-1, 1]) { const dx = x + s * 13.2; box('#2b2f31', dx, 0.1, z - d / 2 - 0.06, 5, 4.4, 0.16, false); for (let i = 0; i < 9; i++) box('#3b4144', dx, 0.35 + i * 0.47, z - d / 2 - 0.15, 4.8, 0.06, 0.05, false); box(COL.yellow, dx, 4.5, z - d / 2 - 0.1, 5.3, 0.16, 0.24, false); }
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
    mesh(arch(w / 2 + 0.7, false), x, h, DOCK, C.shed); mesh(arch(w / 2 + 0.55, true), x, h - 0.02, DOCK, C.shedDark);
    for (let i = 0; i < 9; i++) { const zz = z0 + i * L / 8; for (let j = 0; j < 14; j++) { const a = -N / 2 + (j + 0.5) * N / 14, r = w / 2 + 0.3, px = Math.sin(a) * r, py = Math.cos(a) * r * sq, t = Math.atan2(Math.sin(a) * sq, Math.cos(a)); mesh(new THREE.BoxGeometry(r * N / 14 * Math.hypot(Math.cos(a), Math.sin(a) * sq) + 0.12, 0.2, 0.16), x + px, h + py, zz, COL.greyDark, 0, 0, -t); } }
    for (let i = 0; i < 16; i++) { const a = (rnd() - 0.5) * 2.2, r = w / 2 + 0.72, t = Math.atan2(Math.sin(a) * sq, Math.cos(a)); mesh(new THREE.BoxGeometry(1 + rnd() * 2, 0.02, 1.5 + rnd() * 4), x + Math.sin(a) * r, h + Math.cos(a) * r * sq + 0.01, z0 + 2 + rnd() * (L - 4), rnd() < 0.3 ? C.roof : C.rust, 0, 0, -t); }
    // side walls, each with a door to the yard or the quay
    for (const s of [-1, 1]) { const wx = s < 0 ? x0 : x1; for (const [a, b] of [[z0, DOCK - 10.5], [DOCK - 6.5, z1]]) box(C.shed, wx, -0.1, (a + b) / 2, 0.24, h + 0.4, b - a); box(C.shed, wx, 3.4, DOCK - 8.5, 0.24, h - 3.1, 4); for (const e of [-10.5, -6.5]) box(COL.yellow, wx, 0, DOCK + e, 0.34, 3.5, 0.2); for (let zz = z0; zz <= z1; zz += 4) if (Math.abs(zz - DOCK + 8.5) > 2.2) box(COL.greyDark, wx, -0.1, zz, 0.42, h + 0.5, 0.22); }
    for (const s of [-1, 1]) { const zz = s < 0 ? z0 : z1; // the ends: tin above and at the corners, a way in along each bank
      for (const [a, b] of [[x0, x0 + 1.4], [x0 + 4.6, SHORE - 1], [QUAY[0] + 0.6, x1 - 4], [x1 - 1.2, x1]]) box(C.shed, (a + b) / 2, -0.1, zz, b - a, h + 0.4, 0.22);
      for (const [a, b] of [[x0 + 1.4, x0 + 4.6], [x1 - 4, x1 - 1.2]]) box(C.shed, (a + b) / 2, 3, zz, b - a, h - 2.7, 0.22);
      const end = new THREE.CircleGeometry(w / 2 + 0.5, 26, 0, N); end.scale(1, sq, 1); const back = end.clone().rotateY(N); mesh(end, x, h, zz + 0.1, C.shed); mesh(back, x, h, zz - 0.1, C.shedDark); box(COL.greyDark, x, h - 0.25, zz, w, 0.4, 0.4, false);
      for (let i = -3; i <= 3; i++) box('#c9d8e6', x + i * 2.4, h + 1.4, zz + s * 0.13, 1.3, 1.1, 0.05, false); }
    // inside: the travelling hoist with a swimmers' sled hanging from it, and what divers need along the walls
    for (const xx of [17.6, 38.8]) box(COL.yellow, xx, h - 0.75, DOCK, 0.3, 0.45, L - 1, false); const hz = DOCK + 9; box(COL.yellow, x, h - 0.35, hz, 21.5, 0.5, 0.6, false); box(COL.greyDark, x - 1, h - 0.75, hz, 1.2, 0.5, 1.0, false); for (const s of [-1.6, 1.6]) box('#1d1e1f', x - 1, 1.95, hz + s, 0.04, h - 2.7, 0.04, false);
    { const g = grp(); P.cyl(g, '#3c4a44', 0.62, 0.62, 4.2, 0, 0, 0, N / 2, 0, 0, 16); P.cyl(g, '#3c4a44', 0.62, 0.14, 1.2, 0, 0, 2.7, N / 2, 0, 0, 16); P.cyl(g, '#2b3531', 0.2, 0.62, 0.8, 0, 0, -2.5, N / 2, 0, 0, 16); P.box(g, '#1b1f1d', 0.8, 0.5, 1.7, 0, 0.45, -0.5); P.box(g, '#2b3531', 1.9, 0.05, 0.5, 0, 0, 2.5); P.box(g, '#2b3531', 0.05, 1.5, 0.5, 0, 0, 2.6); P.cyl(g, COL.steel, 0.34, 0.34, 0.12, 0, 0, 3.4, N / 2, 0, 0, 12); put(g, x - 1, hz, 0, 1.45); }
    for (let i = 0; i < 9; i++) { const g = grp(); P.cyl(g, i % 3 ? '#2a2d28' : COL.yellow, 0.1, 0.1, 0.62, 0, 0.4, 0, 0, 0, 0, 10); P.cyl(g, COL.steel, 0.03, 0.03, 0.12, 0, 0.77, 0, 0, 0, 0, 6); put(g, 13.45, DOCK - 3 + i * 0.32, 0, 0.12); } box(COL.greyDark, 13.4, 0.1, DOCK - 1.7, 0.4, 0.5, 3.1); // bottles in their rack
    for (const zz of [DOCK + 3, DOCK + 6.4]) { const g = grp(); for (const s of [-1, 1]) { P.box(g, COL.greyDark, 0.5, 0.5, 0.14, 0, 0.35, s * 1.6); P.cyl(g, COL.tire, 0.16, 0.16, 0.12, 0.3, 0.16, s * 1.6, 0, 0, N / 2, 10); P.cyl(g, COL.tire, 0.16, 0.16, 0.12, -0.3, 0.16, s * 1.6, 0, 0, N / 2, 10); } P.cyl(g, '#4e5a52', 0.27, 0.27, 4.4, 0, 0.8, 0, N / 2, 0, 0, 16); P.cyl(g, COL.black, 0.27, 0.1, 0.4, 0, 0.8, 2.4, N / 2, 0, 0, 16); P.cyl(g, COL.yellow, 0.28, 0.28, 0.12, 0, 0.8, 1.4, N / 2, 0, 0, 16); P.box(g, '#8e2f28', 0.02, 0.4, 0.5, 0, 0.8, -2.3); P.box(g, '#8e2f28', 0.4, 0.02, 0.5, 0, 0.8, -2.3); put(g, 15.2, zz, 0, 0.06); solid(15.2, zz, 0.7, 1.1, 4.6); } // two torpedoes on their trolleys
    W.crate(p.x + 41.4, p.z + DOCK + 10, 1.2, 2); W.crate(p.x + 41.5, p.z + DOCK + 4, 1.1, 1); chest(14.4, z1 - 2, toward(1, 0)); loot(40.6, DOCK + 7);
    for (const zz of [DOCK - 12, DOCK - 3, DOCK + 6]) for (const xx of [SHORE + 0.45, QUAY[0] + 0.05]) box(COL.yellow, xx, 0.065, zz, 0.5, 0.02, 2.4, false); // the dock's edge, marked
    ladder(SHORE + 0.72, DOCK - 4, 1, 0, 0.06); ladder(QUAY[0] - 0.22, DOCK - 7.6, -1, 0, 0.06);
    lampIn(15, DOCK + 11, toward(1, -0.6)); lampIn(41.4, DOCK - 11.5, toward(-1, 0.6));
    function lampIn(a, b, yaw) { put(P.floodlight(4.6), a, b, yaw); round(a, b, 0.25, 4.6); lamp(a, b, yaw, 4.6); }
  }

  // ---- the quay ----
  const cols = { red: '#9b2f26', yellow: '#b58a2e', grey: '#6d7478', green: '#4d5d46', blue: '#3f5668', rust: '#7b4436' };
  const box20 = (x, z, turned, c, lvl = 0) => { const y = 0.06 + lvl * 2.6; put(P.container(cols[c]), x, z, turned ? N / 2 : 0, y); solid(x, z, turned ? 6.06 : 2.44, 2.6, turned ? 2.44 : 6.06, y); };
  for (const [x, z, t, c, l] of [[56, -30, 0, 'grey'], [53.3, -30, 0, 'blue'], [56, -30, 0, 'green', 1], [56, -23, 0, 'red'], [56, -23, 0, 'grey', 1], [53.2, -22.6, 0, 'yellow'], [49.6, -31.6, 1, 'red'], [55, 7.4, 1, 'yellow'], [55, 7.4, 1, 'red', 1], [55, 10.1, 1, 'grey'], [47.6, 9.4, 1, 'green'], [56, 15.6, 0, 'blue'], [53.2, 16, 0, 'grey'], [56, 15.6, 0, 'yellow', 1], [49.2, 20.2, 1, 'rust'], [55.4, 22.4, 1, 'grey'], [55.2, 58.6, 1, 'blue'], [49, 60.4, 1, 'yellow']]) box20(x, z, t, c, l);
  for (let i = 0; i < 16; i++) { const a = [[46.2, -27], [44.8, -17.5], [49.4, -18], [45.6, 5.8], [50.8, 14.6], [44.6, 16.4], [46.6, 24.6], [51.8, 26]][i % 8], s = 0.9 + rnd() * 0.4; W.crate(p.x + a[0] + (i > 7 ? 1.4 : 0), p.z + a[1] + (i > 7 ? 0.5 : 0), s, i % 3 === 0 ? 2 : 1); }
  { const x = 48.5, z = -6, g = grp(), Y = '#a5812f', D = COL.greyDark; // a portal crane, its jib out over the barge
    for (const a of [-1, 1]) for (const b of [-1, 1]) { P.box(g, Y, 0.55, 8.4, 0.55, a * 3.6, 4.2, b * 4); P.box(g, D, 0.9, 0.7, 2.2, a * 3.6, 0.35, b * 4); for (const o of [-0.6, 0.6]) P.cyl(g, COL.black, 0.3, 0.3, 0.3, a * 3.6, 0.3, b * 4 + o, 0, 0, N / 2, 10); solid(x + a * 3.6, z + b * 4, 0.9, 8.4, 2.2); }
    for (const b of [-1, 1]) { P.box(g, Y, 7.8, 0.7, 0.55, 0, 8.4, b * 4); P.box(g, Y, 0.18, 8.2, 0.18, 0, 4.4, b * 4, 0, 0, 0.72); P.box(g, Y, 0.18, 8.2, 0.18, 0, 4.4, b * 4, 0, 0, -0.72); } for (const a of [-1, 1]) P.box(g, Y, 0.55, 0.7, 8.4, a * 3.6, 8.4, 0); P.box(g, D, 6.4, 0.2, 7, 0, 8.8, 0);
    const t = grp(); t.position.y = 8.9; t.rotation.y = -1.25; g.add(t); P.cyl(t, D, 1.5, 1.7, 0.7, 0, 0.35, 0); P.box(t, Y, 3.0, 2.8, 5.4, 0, 2.1, 0.9); P.box(t, '#1f2a30', 1.3, 1.1, 0.1, -0.75, 2.6, -1.84); P.box(t, COL.concreteDark, 2.8, 1.8, 1.4, 0, 1.8, 4.2); P.box(t, Y, 0.3, 6.5, 0.3, -0.9, 6, 1.6, -0.1); P.box(t, Y, 0.3, 6.5, 0.3, 0.9, 6, 1.6, -0.1); P.box(t, Y, 2.1, 0.3, 0.3, 0, 9.2, 1.3);
    const jl = 23, ja = 0.62, j = grp(); j.position.set(0, 2.6, -1.8); j.rotation.x = ja; t.add(j); for (const [a, b] of [[-0.6, 0], [0.6, 0], [-0.35, 0.95], [0.35, 0.95]]) P.box(j, Y, 0.13, 0.13, jl, a, b, -jl / 2); for (let i = 0; i < 15; i++) { P.box(j, Y, 0.07, 1.25, 0.07, -0.48, 0.47, -0.8 - i * 1.52, 0.75 * (i % 2 ? 1 : -1)); P.box(j, Y, 0.07, 1.25, 0.07, 0.48, 0.47, -0.8 - i * 1.52, 0.75 * (i % 2 ? 1 : -1)); P.box(j, Y, 1.3, 0.07, 0.07, 0, 0, -0.8 - i * 1.52); }
    const tip = [2.6 + Math.sin(ja) * jl, -1.8 - Math.cos(ja) * jl]; P.box(t, '#1b1c1c', 0.05, 11, 0.05, 0, tip[0] - 5.5, tip[1]); P.box(t, COL.red, 0.4, 0.8, 0.3, 0, tip[0] - 11.2, tip[1]); { const a = new THREE.Vector3(0, 9.3, 1.3), b = new THREE.Vector3(0, tip[0], tip[1]), d = a.distanceTo(b); for (const s of [-0.7, 0.7]) P.box(t, '#1b1c1c', 0.05, 0.05, d, s, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.atan2(b.y - a.y, a.z - b.z)); }
    put(g, x, z, 0, 0.06); }
  // the barge alongside
  { const x = 66.3, z = -9, w = 10, L = 46; mesh(new THREE.BoxGeometry(w, 3.2, L), x, -1.9, z, '#4b3330'); box('#5a4a44', x, -0.32, z, w, 0.12, L); solid(x, z, w, 3.3, L, -3.2); for (const s of [-1, 1]) { box('#3a2a28', x + s * (w / 2 - 0.1), -0.25, z, 0.2, 0.55, L); box('#3a2a28', x, -0.25, z + s * (L / 2 - 0.1), w, 0.55, 0.2); mesh(new THREE.BoxGeometry(w - 0.4, 2.4, 2.6), x, -1.5, z + s * (L / 2 + 0.6), '#4b3330', s * 0.6); }
    for (const [a, b, t, c, l] of [[-2.4, -15, 0, 'rust'], [1.6, -15, 0, 'blue'], [-2.4, -15, 0, 'grey', 1], [-2, -7, 0, 'green'], [2, 12, 0, 'red'], [-2, 12.4, 0, 'yellow'], [2, 12, 0, 'grey', 1]]) { put(P.container(cols[c]), x + a, z + b, 0, -0.2 + (l || 0) * 2.6); solid(x + a, z + b, 2.44, 2.6, 6.06, -0.2 + (l || 0) * 2.6); }
    box('#b3ada0', x + 1.8, -0.2, z + 19.3, 4.4, 2.8, 4.2); box('#22303a', x + 1.8, 1.4, z + 17.15, 3.8, 0.8, 0.08, false); box('#7d3a2c', x + 1.8, 2.6, z + 19.3, 4.9, 0.16, 4.7, false); box(COL.greyDark, 60.7, -0.05, z - 1, 2.6, 0.12, 1.4); }
  base.boat = { x: p.x + 62.4, z: p.z - 50, yaw: 0 };

  // ---- vehicles, fuel, and what lies about ----
  parked(P.apc(...paints), { w: 2.8, l: 7, h: 2.8 }, -29, -20, 0.0); parked(P.truck(...paints), P.TRUCK, -21, -19.5, 0); parked(P.truck('#8a8f92', '#5b6064', '#9aa0a3'), P.TRUCK, -51, -14, N / 2); parked(P.jeep(...paints), P.JEEP, 9.4, 18, 0);
  const tank = (x, z, L) => { const g = grp(); P.cyl(g, '#a8aaa2', 1.45, 1.45, L, 0, 2.0, 0, 0, 0, N / 2, 22); for (const s of [-1, 1]) { P.cyl(g, '#989b94', s > 0 ? 0.7 : 1.45, s > 0 ? 1.45 : 0.7, 0.6, s * (L / 2 + 0.3), 2.0, 0, 0, 0, -N / 2, 22); P.box(g, COL.concrete, 0.6, 1.2, 2.4, s * L * 0.32, 0.6, 0); } for (let i = 0; i < 4; i++) P.cyl(g, C.rust, 1.47, 1.47, 0.08, -L / 2 + (i + 0.5) * L / 4, 2.0, 0, 0, 0, N / 2, 22); P.cyl(g, COL.greyDark, 0.4, 0.4, 0.3, 0, 3.5, 0); P.box(g, COL.red, 1.6, 0.4, 0.04, 0, 2.0, 1.46); P.cyl(g, COL.yellow, 0.09, 0.09, 2, L / 2 - 0.6, 0.6, 1.2, 0, 0, N / 2, 8); put(g, x, z); solid(x, z, L + 1.2, 3.5, 2.9); };
  tank(-15.5, -33.5, 9); tank(-46, 51, 8); tank(-46, 55.6, 8);
  bags(-15, -29.6, 6); bags(-22, -34, 5, N / 2); bags(-40, -30.2, 5); bags(-8.6, 14, 4, N / 2); bags(9, 8.6, 4); bags(-8.6, -9.4, 4); bags(40, 28.6, 3); bags(37.6, -33.4, 3); bags(-8.5, -40, 4, N / 2);
  for (const [x, z, t, c] of [[-24, 48, 0, 'grey'], [-27, 48, 0, 'red'], [-20, 55, 1, 'green'], [-54, -30, 0, 'rust'], [8.8, -20, 0, 'yellow']]) { put(P.container(cols[c]), x, z, t ? N / 2 : 0); solid(x, z, t ? 6.06 : 2.44, 2.6, t ? 2.44 : 6.06); }
  for (const [x, z] of [[-12, 47], [-35, 55], [-52, -22], [-10, -56]]) { put(P.barrels(4, COL.rust), x, z, 0.4); solid(x, z, 1.3, 0.9, 1.3); }
  W.crate(p.x - 34, p.z + 46.6, 1.2, 2); W.crate(p.x - 32.6, p.z + 47, 1.0, 1); W.crate(p.x + 9.5, p.z - 28, 1.2, 2); chest(-36, 56.4, 0); chest(-26, -56, 0); loot(-46, -26); loot(10, -53); loot(46, 27.4);
  for (const [x, z, s] of [[-57, 57, -1], [-57, -57, -1], [55, 53.6, 1]]) { W.tower(p.x + x, p.z + z, { H: 5.6, metal: true }); post(x, z, s < 0 ? toward(-1, -Math.sign(z) * -0.4) : toward(1, 0.4), 'sniper', 5.95); }
  flood(-8.6, -58, toward(0.4, 1)); flood(-9, 20, toward(-0.5, -1)); flood(-55, 8.6, toward(1, 0.2)); flood(8, 56, toward(-0.5, -1)); flood(-20, -36.8, toward(-0.2, 1)); flood(36.8, 20, toward(1, -0.4));

  // coils of wire out on the grass, and rubble where the banks run into the beach
  const wire = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 0.42), a = Math.atan2(x1 - x0, z1 - z0); for (let i = 0; i < n; i++) { const t = i / n; mesh(new THREE.TorusGeometry(0.5, 0.022, 3, 9), x0 + (x1 - x0) * t, W.heightAt(p.x + x0 + (x1 - x0) * t, p.z + z0 + (z1 - z0) * t) - y0 + 0.42, z0 + (z1 - z0) * t, COL.steel, 0, a + (i % 2 ? 0.3 : -0.3), 0); if (i % 9 === 0) box(COL.woodDark, x0 + (x1 - x0) * t, W.heightAt(p.x + x0 + (x1 - x0) * t, p.z + z0 + (z1 - z0) * t) - y0 - 0.3, z0 + (z1 - z0) * t, 0.08, 1.4, 0.08, false); } };
  wire(-76, -34, -70, -12); wire(-74, 16, -80, 38); wire(-40, -74, -14, -78); wire(-42, 75, -12, 79);

  // ---- who stands where, and who walks where ----
  for (const [x, z, dx, dz] of [[-12, -13, -1, 0.2], [18.6, -20, -1, 0], [44, cz + 7.8, 0.2, 1], [-33, 22.4, 0, -1], [16.6, DOCK - 14, -1, -0.3], [39.6, DOCK - 14.2, 1, -0.3], [41.5, 1, 1, 0.1], [50.5, -14.6, -0.2, -1], [41.5, DOCK + 18.6, 0.2, 1], [-38, -36.2, 0, 1], [-14, 51, 0.3, 1], [58, -12.5, 1, 0], [52, 48.6, 1, 0.2]]) post(x, z, toward(dx, dz));
  const way = (l) => base.loops.push(l.map(([x, z]) => ({ x: p.x + x, z: p.z + z })));
  way([[-55, -4], [-5, -4], [-4, -52], [4, -52], [5, -5], [17, -4], [17, 20], [5, 21], [4, 54], [-4, 54], [-5, 6], [-55, 5]]);
  way([[-68, 0], [-68, -56], [-56, -67], [0, -67], [15, -67], [0, -67], [-57, -67], [-68, -55], [-68, 0], [-68, 56], [-56, 67], [0, 67], [15, 67], [0, 67], [-57, 67], [-68, 55]]);
  way([[18, BR[0]], [38, BR[0]], [38, -32], [41, -32], [40, BR[1]], [18, BR[1]], [18, 0]]);

  p.berth = new Berth(W, p); base.tasks.push(p.berth.task);
}

// The trunk of cables that ties the command post to its submarines: whole, and cut.
function comms(k, x, z, roof) {
  const { W, p, base, box, solid, y0 } = k, N = Math.PI, whole = new THREE.Group(), cut = new THREE.Group();
  for (let i = 0; i < 3; i++) { box('#4c5452', x + (i - 1) * 1.02, 0.2, z, 0.98, 2.1, 0.7, false); box('#2a2f2e', x + (i - 1) * 1.02, 1.35, z + 0.36, 0.7, 0.6, 0.03, false); for (let j = 0; j < 5; j++) box(['#59d16a', '#e0a63a', '#59d16a', '#c0392b', '#59d16a'][(i + j) % 5], x + (i - 1) * 1.02 - 0.26 + j * 0.13, 1.72, z + 0.385, 0.05, 0.05, 0.02, false); }
  solid(x, z, 3.1, 2.3, 0.75); box('#23251f', x, 0.21, z + 0.95, 2.4, 0.03, 1.0, false); // the hatch they go down into
  const strand = (g, c, a, pts, r) => g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([u, v, w]) => new THREE.Vector3(a + u, v, w))), 14, r, 7), P.paint(c)));
  ['#1b1c1b', '#8e2f28', '#1b1c1b', '#c79a2c', '#1b1c1b', '#33424c'].forEach((c, i) => { const a = -0.95 + i * 0.38;
    strand(whole, c, a, [[0, 1.15, 0.36], [0, 1.0, 0.62], [0.03, 0.6, 0.78], [0, 0.2, 0.95]], 0.055);
    strand(cut, c, a, [[0, 1.15, 0.36], [0, 1.05, 0.6], [0.06, 0.84, 0.72 + (i % 3) * 0.05]], 0.055); strand(cut, c, a, [[0.04, 0.5 + (i % 2) * 0.08, 1.05 + (i % 3) * 0.1], [0.02, 0.34, 0.94], [0, 0.2, 0.95]], 0.055); });
  P.box(whole, '#b08a2c', 2.4, 0.1, 0.16, 0, 0.78, 0.76); P.box(cut, '#b08a2c', 2.4, 0.1, 0.16, 0.25, 0.27, 1.3, 0, 0.3, 0);
  const at = [p.x + x, y0 + 0.2, p.z + z], make = (g, on) => { const m = new THREE.Mesh(bakeGeometry(g), vertexMat); m.position.set(...at); m.castShadow = m.receiveShadow = true; W.scene.add(m); const e = W.cull(m, at[0], at[2], 4, 60); m.scale.setScalar(on ? 1 : 0.0001); m.updateMatrix(); return { m, e }; };
  const a = make(whole, true), b = make(cut, false), swap = (off) => { for (const [q, on] of [[a, !off], [b, off]]) { q.m.scale.setScalar(on ? 1 : 0.0001); q.m.updateMatrix(); } W.stirred++; };
  W.interiors.clear(at[0], at[2] + 1.2, 2.4);
  base.tasks.push({ kind: 'comms', label: 'Cut the submarine communications', pos: new THREE.Vector3(at[0], y0, at[2] + 1.55), reach: 2.2, done: false, spark: new THREE.Vector3(at[0], y0 + 0.95, at[2] + 0.8), wreck() { swap(true); }, restore() { swap(false); } });
}
