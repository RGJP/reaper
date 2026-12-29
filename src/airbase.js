// Blackfrost Air Base, on the northern cape: a reinforced runway and its taxiway along the sea, three hardened shelters and the
// apron beside it, two maintenance hangars, the control tower, the command centre its commander runs it from, radomes and masts, a
// fuel depot, an earth-covered munitions bunker, quarters and a motor pool, inside a fence topped with concertina wire. It is one of
// Corvane's sites (bases.js), laid out by hand like the harbour: metres from its middle, x east, z south. The road comes in from the south.
import * as THREE from 'three';
import { SHINE } from './look.js';
import * as A from './aircraft.js';
import { AIRBASE } from './story.js';
import { bakeGeometry, vertexMat } from './merge.js';
import * as K from './portparts.js';
import * as P from './props.js';
import { cage } from './cage.js';
import { beam } from './torch.js';
import { falls, glow, LIGHT_MATS } from './lamps.js';
import { sign } from './outpost.js';
import { GLOW } from './interiors.js';

export { AIRBASE };
const { COL } = P, N = Math.PI, H = 100;
const C = { slab: '#8f8d86', slab2: '#99978f', slab3: '#86847d', tar: '#4b4d4f', tar2: '#525456', tar3: '#464849', rubber: '#3a3b3c', paint: '#d9dad4', yellow: '#c79a2c', wall: '#97958c', dark: '#6e6d66', earth: '#6f6a56', turf: '#5f6a4a', snow: '#dfe5e8', oil: '#74726b', oil2: '#5c5a55', deck: '#5b6063', cab: '#7f8784' };
P.made({ concrete: [C.slab, C.slab2, C.slab3, C.wall, C.dark, C.oil, C.oil2], asphalt: [C.tar, C.tar2, C.tar3, C.rubber], soil: [C.earth], grass: [C.turf] });
const face = (dx, dz) => Math.atan2(-dx, -dz); // the way a man looks who looks that way

// a coil of concertina wire len metres long, along x, its middle at y = 0
function coil(len, r = 0.34) { const n = Math.round(len / 0.24), pts = []; for (let i = 0; i <= n * 7; i++) { const a = i / 7 * N * 2; pts.push(new THREE.Vector3(-len / 2 + i / (n * 7) * len, Math.sin(a) * r, Math.cos(a) * r)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 7, 0.011, 3); }
// the half-round of a shelter's roof: across x, up y
const arch = (w, h, n = 22) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * N; return [Math.cos(a) * w, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.72 * h]; });

export function buildAirbase(k) {
  const { W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, parked, paints, target, y0, f0, rnd, snow } = k, M = W.mats;
  const mesh = (geo, x, y, z, c, rx = 0, ry = 0, rz = 0) => W.fmesh(f0, geo, x, y, z, P.paint(c), rx, ry, rz), grp = () => new THREE.Group();
  const flood = (x, z, yaw, h = 8) => { put(P.floodlight(h), x, z, yaw); round(x, z, 0.3, h); lamp(x, z, yaw, h); };
  // what a thing is bumped into as (aircraft.js), turned by whole quarters
  const blocks = (g, x, z, yaw) => { const s = Math.round(Math.sin(yaw)), c = Math.round(Math.cos(yaw)), all = []; for (const [bx, bz, w, h, d, up] of g.userData.boxes || []) { const X = bx * c + bz * s, Z = -bx * s + bz * c; all.push(solid(x + X, z + Z, s ? d : w, h, s ? w : d, up ? up + 0.3 : 0)); } return all; };
  const cart = (g, x, z, yaw = 0) => { const q = Math.round(yaw / (N / 2)) * N / 2; blocks(g, x, z, q); put(g, x, z, yaw); };

  // ---- the ground: runway, taxiway and its links, the apron, the roads ----
  const T = 0.335, strip = (x0, x1, z0, z1, sx, sz, cols, up = 0) => { const nx = Math.max(1, Math.round((x1 - x0) / sx)), nz = Math.max(1, Math.round((z1 - z0) / sz)), w = (x1 - x0) / nx, d = (z1 - z0) / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) box(cols[rnd() * cols.length | 0], x0 + (i + 0.5) * w, -0.3 + up, z0 + (j + 0.5) * d, w - 0.05, T, d - 0.05, false); };
  const TAR = [C.tar, C.tar2, C.tar3], SLAB = [C.slab, C.slab2, C.slab3], line = (x, z, w, d, c = C.paint, up = 0) => box(c, x, 0.02 + up, z, w, 0.022, d, false);
  const RZ = -76, TZ = -51; // the middle of the runway, of the taxiway
  strip(-96, 96, RZ - 11, RZ + 11, 12, 11, TAR); strip(-94, 94, TZ - 4.5, TZ + 4.5, 12, 9, TAR);
  for (const x of [-86, 0, 86]) strip(x - 5, x + 5, RZ + 11, TZ - 4.5, 10, 9.5, TAR);
  strip(-90, 94, TZ + 4.5, -13, 6.2, 6.7, SLAB); strip(-94, 94, -13, -4, 7, 4.5, TAR); // (apron and flight line; the road behind them)
  strip(-4, 4, -4, 97, 4, 6, TAR); strip(-94, -4, 53, 60, 7, 7, TAR); strip(4, 94, 47, 53, 7, 6, TAR); strip(-94, -88, -4, 53, 6, 7, TAR); strip(88, 94, -4, 47, 6, 7, TAR);
  // painted on it: thresholds, the numbers, the centre line, touchdown marks; rubber where they land
  for (const s of [-1, 1]) { for (let i = -4; i <= 4; i++) if (i) line(s * 90, RZ + i * 2.2, 8, 1.1); for (const e of [-1, 1]) { line(s * 58, RZ + e * 4.2, 12, 1.6); line(0, RZ + s * 10.2, 190, 0.35); for (let i = 0; i < 3; i++) box(C.rubber, s * (66 - i * 7), 0.012, RZ + e * (1.6 + i * 0.5), 15, 0.026, 0.8, false); } }
  const SEG = { 0: 'abcdef', 2: 'abged', 7: 'abc', 9: 'abcdfg' }, digit = (n, x, z, s) => { for (const q of SEG[n]) { const [u, v, a] = { a: [0, 2.2, 1], b: [1.1, 1.1, 0], c: [1.1, -1.1, 0], d: [0, -2.2, 1], e: [-1.1, -1.1, 0], f: [-1.1, 1.1, 0], g: [0, 0, 1] }[q]; line(x + s * v, z + s * u, a ? 0.6 : 2.6, a ? 2.6 : 0.6); } };
  digit(0, -78, RZ - 1.9, 1); digit(9, -78, RZ + 1.9, 1); digit(2, 78, RZ + 1.9, -1); digit(7, 78, RZ - 1.9, -1);
  for (let x = -66; x <= 66; x += 11) if (Math.abs(x) < 70) line(x, RZ, 6, 0.45);
  for (let x = -90; x < 92; x += 8) line(x + 4, TZ, 7.6, 0.16, C.yellow, 0.003); for (const x of [-86, 0, 86]) { line(x, (RZ + TZ) / 2 + 3.2, 0.16, 9, C.yellow, 0.003); for (const e of [0, 0.5]) line(x, RZ + 12.4 + e, 9.6, 0.2, C.yellow, 0.003); }
  for (let x = -92; x <= 92; x += 11.5) for (const z of [RZ - 11.6, RZ + 11.6]) if (!(z > RZ && [-86, 0, 86].some((v) => Math.abs(v - x) < 6))) { const g = grp(); P.cyl(g, COL.greyDark, 0.09, 0.12, 0.14, 0, 0.07, 0, 0, 0, 0, 8); K.add(g, new THREE.SphereGeometry(0.08, 8, 5), COL.lamp, 0, 0.18, 0); put(g, x, z); (base.edge || (base.edge = [])).push({ x: p.x + x, y: y0, z: p.z + z, end: Math.abs(x) > 91 }); }
  for (const [x, z, r] of [[-3, -28, 1.4], [14, -31, 1.8], [38, -22, 1.2], [-70, -20, 1.1], [-26, -36, 1.0], [70, -45, 1.3], [66, 18, 1.2]]) { // (old oil: a wide faint stain, darker where it dripped)
    const f = [rnd() * 6, rnd() * 6, rnd() * 6]; [[1, C.oil, 0], [0.55, C.oil2, 0.12]].forEach(([k, c, o], j) => { const pts = []; for (let i = 0; i < 36; i++) { const a = i / 36 * N * 2, l = r * k * (0.86 + 0.13 * Math.sin(a * 2 + f[0]) + 0.08 * Math.sin(a * 3 + f[1] + j) + 0.05 * Math.sin(a * 7 + f[2])); pts.push(new THREE.Vector2(Math.cos(a) * l + o * r, Math.sin(a) * l * 0.8)); } mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)).rotateX(-N / 2), x, 0.05 + j * 0.005, z, c); });
  }

  // ---- the aircraft: each an objective of its own, all of them one on the list ----
  let n = 0; const plane = (g, x, z, yaw, reach = 6.5, ly = 0) => { const own = blocks(g, x, z, yaw), t = target(`air${++n}`, 'Destroy the aircraft', g, x, z, yaw, 13, ly); t.reach = reach; t.set = 'air'; t.own = own; t.hulk = { drop: g.userData.boxes[0][5] - 0.1, boxes: g.userData.boxes, seed: n, rotor: g.userData.rotor }; return t; };

  // ---- three hardened shelters on the flight line, open to the north ----
  const room = (x0, x1, z0, z1, fl, high, open, door) => W.houses.push({ open, minX: p.x + x0, maxX: p.x + x1, minZ: p.z + z0, maxZ: p.z + z1, y0: y0 + fl - 1.2, top: y0 + fl + high + 0.3, door, poi: p, firm: true });
  // a lit tube along z, hung on two wires `up` long; it can be shot out (lights.js)
  const tube = (x, y, z, up) => { for (const e of [-0.5, 0.5]) box(COL.greyDark, x, y + 0.04, z + e, 0.02, up, 0.02, false); box(COL.steel, x, y, z, 0.24, 0.06, 1.3, false); W.fbox(f0, x, y - 0.03, z, 0.08, 0.03, 1.2, GLOW, false); (W.lights || (W.lights = [])).push({ kind: 'tube', yaw: 0, at: new THREE.Vector3(p.x + x, y0 + y - 0.015, p.z + z), cover: [0.09, 0.034, 1.21], c: new THREE.Vector3(p.x + x, y0 + y + 0.015, p.z + z), h: new THREE.Vector3(0.12, 0.05, 0.65), r: 0.68 }); };
  const has = (x) => {
    const w = 7.5, h = 6.3, D = 19, z = -29.5, out = arch(w + 0.85, h + 0.85), inn = arch(w, h).reverse();
    const shell = (a, b, d) => { const s = new THREE.Shape([...a, ...b].map(([u, v]) => new THREE.Vector2(u, v))); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); };
    W.tag(() => {
      mesh(shell(out, inn, D), x, -0.2, z - D / 2, C.wall); for (const o of [0.1, 0.36, 0.62, 0.9]) mesh(shell(arch(w + 1.25, h + 1.2), arch(w + 0.6, h + 0.6).reverse(), 0.9), x, -0.2, z - D / 2 + o * (D - 0.9), C.dark);
      mesh(new THREE.ExtrudeGeometry(new THREE.Shape(out.map(([u, v]) => new THREE.Vector2(u, v))), { depth: 0.6, bevelEnabled: false }), x, -0.2, z + D / 2, C.wall); box(C.dark, x, 0, z + D / 2 + 0.6, 3.4, 3.2, 0.5, false); box('#232423', x, 0.6, z + D / 2 + 0.86, 2.6, 2.2, 0.06, false); // (where the jets blow out)
      if (snow) mesh(shell(arch(w + 1.05, h + 1.0).slice(4, 19), arch(w + 0.75, h + 0.8).slice(4, 19).reverse(), D * 0.84), x, -0.12, z - D / 2 + 1.4, C.snow);
      for (const s of [-1, 1]) { box(C.dark, x + s * 7.9, 0, z - D / 2 - 0.55, 3.1, 6.2, 0.55); for (let i = 0; i < 3; i++) box('#55544f', x + s * (6.9 + i), 0.1, z - D / 2 - 0.86, 0.16, 6, 0.08, false); } // the blast doors, rolled back
      box(COL.steel, x, 0.0, z - D / 2 - 0.55, 21, 0.06, 0.3, false);
    });
    for (let i = 0; i < 22; i += 2) { const a = out[i], b = out[Math.min(22, i + 2)], c = arch(w, h)[i], d = arch(w, h)[Math.min(22, i + 2)], u0 = Math.min(a[0], b[0], c[0], d[0]), u1 = Math.max(a[0], b[0], c[0], d[0]), v0 = Math.min(a[1], b[1], c[1], d[1]), v1 = Math.max(a[1], b[1], c[1], d[1]); solid(x + (u0 + u1) / 2, z, u1 - u0, v1 - v0 - 0.2, D, v0); }
    solid(x, z + D / 2 + 0.3, 16, 6.8, 0.6); line(x, z - 16.8, 0.16, 14.4, C.yellow, 0.003); line(x, z - 6.7, 0.16, 5.4, C.yellow, 0.018);
    // Inside it is a room like any other (rooms.js): its own light by night, daylight only from the mouth, and no snow.
    box(C.slab2, x, -0.3, z, w * 2 - 0.05, 0.345, D - 0.05, false); for (const s of [-1, 1]) box(C.dark, x + s * (w - 0.13), 0, z, 0.3, 0.36, D - 0.1, false);
    room(x - w, x + w, z - D / 2, z + D / 2, 0.045, h, [{ x: p.x + x, y: y0 + 3, z: p.z + z - D / 2 + 0.3, area: 9.9, dir: 2 }], { x: p.x + x, z: p.z + z - D / 2, ox: 0, oz: -1, sx: 1, sz: 0, w: 14 });
    for (const s of [-1, 1]) for (const c of [-6, 0, 6]) tube(x + s * 5.7, 4.1, z + c, 0.6);
    cart(K.palletStack(5), x - 5.6, z + 7.4); W.crate(p.x + x + 5.6, p.z + z + 7.2, 1.0, 2); put(P.barrels(4, COL.yellow), x + 5.4, z + 4.6); solid(x + 5.4, z + 4.6, 1.3, 0.9, 1.3); loot(x - 4.9, z + 5.6, 0.05);
  };
  for (const x of [-78, -54, -30]) has(x);
  plane(A.fighter(), -78, -29, 0); plane(A.attacker(), -54, -29.5, 0); cart(A.bombCart(), -30, -31, 0); cart(A.bombCart(), -27.4, -26, 0); cart(A.powerCart(), -33.5, -27, N); chest(-30, -21.4, 0);
  put(K.bench(), -35.6, -33, N / 2); solid(-35.6, -33, 1.0, 0.95, 2.2);

  // ---- the apron: a transport loading, a jet armed and waiting ----
  plane(A.transport(), 22, -29, 0, 7.5); plane(A.fighter(), -5, -28, 0);
  cart(A.powerCart(), 2.6, -34, N); cart(A.tug(), 8, -17.5, N / 2); cart(A.bombCart(), -11.5, -23.5, 0); cart(A.bombCart(), 39, -20, N / 2);
  put(K.forklift(), 18.6, -14.6, N / 2); solid(18.6, -14.6, 2.8, 2.1, 1.3); put(A.fireTruck(), 45, -26, 0); solid(45, -26, 2.4, 2.9, 7.2);
  for (const [x, z] of [[25.5, -14.4], [27.5, -15.2], [30, -17], [33, -14.6]]) { const g = K.palletStack(1); P.box(g, COL.canvas, 1.1, 1.0, 1.1, 0, 0.66, 0); P.box(g, COL.oliveDark, 0.06, 1.02, 1.12, 0.2, 0.665, 0); put(g, x, z, (rnd() - 0.5) * 0.4); solid(x, z, 1.3, 1.2, 1.3); }
  for (const [x, z] of [[-13.4, -28], [3.4, -21], [9.6, -39], [34.5, -39], [36, -16]]) { const g = grp(); P.cyl(g, '#d2561e', 0.03, 0.16, 0.6, 0, 0.3, 0); P.box(g, COL.white, 0.2, 0.06, 0.2, 0, 0.36, 0); put(g, x, z); }
  for (const x of [-17, 38]) flood(x, -12.4, 0, 9);

  // ---- two maintenance hangars, open to the north ----
  const hangar = (x) => {
    const w = 21, d = 21, z = -24, f = house(x, z, 2, w, d, { H: 6.4, door: 14.5, wall: P.paint('#78807f'), parapet: false, chest: false, use: 'hangar' });
    W.tag(() => { const geo = new THREE.CylinderGeometry(w / 2 + 0.3, w / 2 + 0.3, d + 0.6, 28, 1, true, -N / 2, N); geo.rotateX(-N / 2); geo.scale(1, 0.36, 1); W.fmesh(f, geo, 0, 7.0, 0, P.paint(snow ? '#cfd6da' : '#6b7475')); const end = new THREE.CircleGeometry(w / 2 + 0.2, 24, 0, N); end.scale(1, 0.36, 1); W.fmesh(f, end.clone(), 0, 7.0, d / 2 + 0.2, P.paint('#69716f')); W.fmesh(f, end, 0, 7.0, -d / 2 - 0.2, P.paint('#69716f'), 0, N); for (const e of [-1, 1]) for (let i = 0; i < 4; i++) W.fbox(f, e * (7.6 + i * 0.85), 0.2, d / 2 + 0.3, 0.1, 5.4, 0.08, P.paint('#50595a'), false); });
  };
  hangar(61); hangar(84); plane(A.fighter({ armed: false, covers: false }), 61, -23, 0, 6.5, 0.15); plane(A.lifter({ folded: true }), 84, -27, 0, 6.5, 0.15); cart(A.stand(), 58.2, -18.6, 0); cart(A.stand(), 81.3, -25.6, 0); flood(72.5, -12.2, 0, 9);

  // ---- the control tower: a shaft, a gallery round the cab, a caged ladder up its back ----
  {
    const x = 14, z = 6, top = 11.2; W.tag(() => {
      box(C.dark, x, -0.4, z, 6.4, 0.7, 6.4); box(C.wall, x, 0, z, 5.2, top - 0.3, 5.2); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { box(COL.glass, x + s * 2.62, 2.6 + i * 3, z, 0.05, 1.5, 0.8, false); box(COL.glass, x, 2.6 + i * 3, z + s * 2.62, 0.8, 1.5, 0.05, false); } for (const e of [-1, 1]) box(C.dark, x + s * 2.5, 0, z + e * 2.5, 0.5, top - 0.4, 0.5, false); }
      put(K.steelDoor(), x - 2.62, z + 1.4, -N / 2, 0.02); mesh(new THREE.CylinderGeometry(6.0, 3.6, 1.4, 4).rotateY(N / 4), x, top - 1.05, z, C.dark); box(C.deck, x, top - 0.3, z, 9.4, 0.3, 9.4);
      const rail = (lx, lz, w, d) => { for (const y of [0.55, 1.05]) box(COL.yellow, lx, top + y, lz, w, 0.05, d, false); const l = Math.max(w, d), m = Math.max(1, Math.round(l / 1.5)); for (let i = 0; i <= m; i++) box(COL.yellow, w > d ? lx - w / 2 + i * w / m : lx, top, w > d ? lz : lz - d / 2 + i * d / m, 0.05, 1.08, 0.05, false); solid(lx, lz, Math.max(w, 0.08), 1.1, Math.max(d, 0.08), top); };
      rail(x, z - 4.62, 9.3, 0.05); rail(x - 4.62, z, 0.05, 9.2); rail(x + 4.62, z, 0.05, 9.2); for (const s of [-1, 1]) rail(x + s * 2.7, z + 4.62, 3.8, 0.05);
      // the cab: a low wall, glass all round it leaning out, consoles under the glass, a way in at the back
      const c = 2.9; for (const [lx, lz, w, d] of [[0, -c, 5.9, 0.14], [-c, 0, 0.14, 5.7], [c, 0, 0.14, 5.7], [-1.85, c, 2.2, 0.14], [1.85, c, 2.2, 0.14]]) { box(C.cab, x + lx, top, z + lz, w, 0.95, d); box(COL.greyDark, x + lx, top + 0.95, z + lz, w + 0.06, 0.07, d + 0.1, false); W.fbox(f0, x + lx, top + 1.02, z + lz, Math.max(0.03, w - 0.1), 1.6, Math.max(0.03, d - 0.1) * (d > 1 ? 1 : 0.4), M.glass, false); W.physics.add({ type: 'box', kind: 'glass', minX: p.x + x + lx - w / 2, maxX: p.x + x + lx + w / 2, minY: y0 + top + 0.95, maxY: y0 + top + 2.6, minZ: p.z + z + lz - d / 2, maxZ: p.z + z + lz + d / 2 }); }
      for (const a of [-1, 1]) { for (const b of [-1, 1]) box(COL.greyDark, x + a * c, top, z + b * c, 0.16, 2.65, 0.16); for (const v of [-1, 1]) { box(COL.greyDark, x + a * c, top + 1, z + v, 0.08, 1.65, 0.08, false); box(COL.greyDark, x + v, top + 1, z - c, 0.08, 1.65, 0.08, false); } box(COL.greyDark, x + a * 0.75, top, z + c, 0.1, 2.65, 0.18, false); }
      room(x - c, x + c, z - c, z + c, top, 2.62, [[0, -c + 0.3, 2], [0, c - 0.3, 3], [-c + 0.3, 0, 0], [c - 0.3, 0, 1]].map(([u, v, dir]) => ({ x: p.x + x + u, y: y0 + top + 1.8, z: p.z + z + v, area: 6, dir })), { x: p.x + x, z: p.z + z + c, ox: 0, oz: 1, sx: 1, sz: 0, w: 1.4 }); tube(x, top + 2.4, z, 0.22);
      box(C.dark, x, top + 2.65, z, 6.9, 0.3, 6.9); box(snow ? C.snow : COL.greyDark, x, top + 2.95, z, 6.6, 0.08, 6.6, false);
      box('#3a4043', x, top, z - 2.35, 5.4, 0.8, 0.75); box('#3a4043', x + 2.4, top, z + 0.3, 0.75, 0.8, 4.2); box('#2c3133', x, top + 0.8, z - 2.5, 5.2, 0.14, 0.3, false); for (let i = 0; i < 5; i++) { box('#4a86a0', x - 2 + i, top + 0.88, z - 2.33, 0.62, 0.34, 0.03, false); box(COL.black, x - 2 + i, top + 0.84, z - 2.36, 0.7, 0.42, 0.04, false); } mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 20), x + 2.35, top + 0.83, z + 0.9, '#2f6a4a'); for (const lx of [-1.2, 0.9]) { box(COL.black, x + lx, top, z - 1.3, 0.5, 0.5, 0.5); box(COL.black, x + lx, top + 0.5, z - 1.08, 0.5, 0.55, 0.08, false); }
      // on its roof: aerials, a beacon, the wind-sock's mast beside it
      for (const [a, b, h] of [[-2.4, -2.4, 4.2], [2.2, 2.4, 3.2], [-2.2, 2.2, 2.4]]) mesh(new THREE.CylinderGeometry(0.02, 0.04, h, 6), x + a, top + 3 + h / 2, z + b, COL.white); mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 12), x, top + 3.15, z, COL.red); box(COL.greyDark, x + 0.9, top + 3, z - 1.4, 1.2, 0.8, 0.9, false); { const g = P.radome(); g.scale.setScalar(0.24); put(g, x - 1.2, z + 0.6, 0, top + 2.98); }
      for (const k2 of [-0.35, 0.35]) box(COL.greyDark, x + k2, 0, z + 5.05, 0.07, top + 1.1, 0.07, false); for (let y = 0.38; y < top + 1; y += 0.4) box(COL.steel, x, y, z + 5.05, 0.7, 0.05, 0.05, false); mesh(cage(0.35, 2.5, top + 1.0, { r: 0.46, deep: 0.88 }), x, 0, z + 5.05, COL.greyDark); box(COL.greyDark, x, top - 0.05, z + 4.87, 0.64, 0.04, 0.34, false); for (const y of [3.5, 7]) for (const k2 of [-0.35, 0.35]) box(COL.greyDark, x + k2, y, z + 3.8, 0.05, 0.05, 2.5, false);
    });
    W.ladders.push({ x: p.x + x, z: p.z + z + 5.05, nx: 0, nz: 1, rung0: y0 + 0.4, top: y0 + top, r: 0.8, minY: y0 - 0.5, maxY: y0 + top + 0.3 });
    post(x - 3.8, z - 3.8, face(-1, -0.4), 'sniper', top + 0.02); loot(x - 1.9, z + 1.6, top); chest(x + 1.2, z + 2.2, N, top);
  }
  { const g = grp(); P.cyl(g, COL.white, 0.04, 0.06, 5, 0, 2.5, 0, 0, 0, 0, 8); for (let i = 0; i < 5; i++) K.add(g, new THREE.CylinderGeometry(0.34 - i * 0.045, 0.295 - i * 0.045, 0.6, 14, 1, true).rotateX(N / 2), i % 2 ? COL.white : '#d2561e', 0, 4.8 - i * i * 0.05, 0.3 + i * 0.58, i * 0.1); put(g, -24, -60.5, 0.7); round(-24, -60.5, 0.15, 4); }

  // ---- command: the operations centre behind T-walls, base operations, the flag, the communications field ----
  const tw = (x, z, len, along) => { const m = Math.round(len / 1.5), w = len / m; for (let i = 0; i < m; i++) { const t = -len / 2 + (i + 0.5) * w, X = along ? x : x + t, Z = along ? z + t : z, c = rnd() < 0.5 ? '#8d8b84' : '#979590'; box(c, X, -0.3, Z, along ? 0.35 : w - 0.05, 3.4, along ? w - 0.05 : 0.35, false); box('#84827b', X, -0.3, Z, along ? 1.0 : w - 0.08, 0.75, along ? w - 0.08 : 1.0, false); } solid(x, z, along ? 0.5 : len, 3.1, along ? len : 0.5); };
  {
    const x = 41, z = 18, f = house(x, z, 0, 19, 13, { H: 3.8, door: 2.2, use: 'toc', chest: false, blind: true }), top = f.y - y0 + 4.5;
    { const g = P.mast(8); put(g, x + 6, z - 3, 0.3, top); put(P.dish(), x - 5, z - 1, 2.4, top); } tw(x - 6, z + 11, 9, false); tw(x + 6, z + 11, 9, false); tw(x - 12, z - 1, 12, true); tw(x + 12, z - 1, 12, true);
    bags(x - 3.4, z + 8, 2.6, N / 2); bags(x + 3.4, z + 8, 2.6, N / 2); base.boss = { x: p.x + x + 1.2, z: p.z + z + 3.9, y: y0 + 0.2, yaw: N };
    // his security: two at the door, one inside with him
    post(x - 2.1, z + 7.9, face(0, 1), 'detail'); post(x + 2.1, z + 7.9, face(0, 1), 'detail'); post(x - 5.6, z + 4.4, face(1, 0.2), 'detail', 0.2);
    box(COL.steel, x + 12, 0, z + 11, 0.09, 10, 0.09, false); box('#2e2f2c', x + 13, 8.5, z + 11, 1.9, 1.2, 0.03, false); box('#8e2f28', x + 13, 9.0, z + 11, 1.9, 0.24, 0.04, false); base.vehicles.push({ kind: 'jeep', x: p.x + 24, z: p.z + 12, yaw: N });
  }
  house(17, 31, 3, 12, 8, { H: 3.2, use: 'office', chest: true }); post(10.6, 34.6, face(-1, 0), 'guard'); { put(P.campTable(), 26.5, 38, 0.3); solid(26.5, 38, 1.9, 0.85, 1.8); }
  put(P.radome(), 66, 8, N); round(66, 8, 3, 7.5); put(P.radome(), 77, 17, N); round(77, 17, 3, 7.5); put(P.mast(30), 80, 3, 0.4); round(80, 3, 0.9, 26); put(P.mast(24), 61, 22, 1.1); round(61, 22, 0.9, 20); put(P.dish(), 70, 25, 0.5); solid(70, 25, 2.8, 1.5, 3); put(P.dish(), 77.5, 30, 0.9); solid(77.5, 30, 2.8, 1.5, 3); { const g = grp(); P.box(g, COL.concreteDark, 5.16, 0.4, 2.76, 0, 0.0, 0); P.box(g, '#7f8274', 5, 2.5, 2.6, 0, 1.4, 0); P.box(g, COL.greyDark, 5.3, 0.14, 2.9, 0, 2.7, 0); P.box(g, COL.greyDark, 0.9, 1.9, 0.05, -1.4, 1.1, 1.32); P.box(g, COL.steel, 0.9, 0.7, 0.5, 1.6, 1.4, 1.5); put(g, 68, 34); solid(68, 34, 5.1, 2.8, 2.7); } post(71.5, 12.5, face(-0.6, 0.5), 'guard');
  put(P.powerGen(), 58, 35, 0); solid(58, 35, 3.6, 2.05, 1.7); put(P.generator(), 61.5, 35); solid(61.5, 35, 2.2, 1.3, 1.2); bags(58.6, 37.6, 7, 0, 4); flood(56.5, 10, N / 2); flood(83, 38, N * 0.75);

  // ---- fuel: four tanks in a bund, the pumps, the bowser filling up ----
  for (const x of [-79, -70]) for (const z of [7, 16]) { put(P.fuelTank(), x, z, x < -75 ? N : 0); round(x, z, 2.35, 4.6); }
  for (const s of [-1, 1]) { box(C.wall, -74.5, -0.3, 11.5 + s * 9.5, 20, 1.15, 0.35); box(C.wall, -74.5 + s * 10, -0.3, 11.5, 0.35, 1.15, 19); } box(C.slab3, -74.5, -0.3, 11.5, 19.6, 0.33, 18.6, false);
  { const g = grp(); P.box(g, C.slab2, 5.2, 0.4, 1.5, 0.1, -0.08, -0.1); for (const x of [-2.2, -0.4, 0.8, 2.3]) P.box(g, COL.greyDark, 0.12, 0.3, 0.16, x, 0.2, -0.5); for (const x of [-1, 0.2, 1.4]) { P.box(g, '#a5302a', 0.7, 1.3, 0.5, x, 0.75, 0); P.cyl(g, COL.white, 0.17, 0.17, 0.05, x, 1.6, 0.05, N / 2, 0, 0, 14); K.add(g, K.line([x + 0.3, 1.0, 0.28], [x + 0.6, 0.05, 1.5], 0.25, 0.04), '#1d1e1f'); } P.cyl(g, COL.yellow, 0.12, 0.12, 5, 0, 0.35, -0.5, 0, 0, N / 2, 10); put(g, -60.6, 14, N / 2); solid(-60.6, 14, 0.8, 1.5, 4); }
  put(A.bowser(), -56, 14, 0); solid(-56, 14, 2.4, 2.9, 7.4); put(P.barrels(4, COL.red), -60.8, 21.4); solid(-60.8, 21.4, 1.3, 0.9, 1.3); post(-60, 6.5, face(1, 0.3), 'guard'); flood(-63, 24.4, N * 0.25);

  // ---- quarters: two barracks, the mess hall, the aid station, tents, a wash-house ----
  house(-42, 10, 0, 14, 7.4, { H: 3.0, use: 'abbunks', chest: true }); house(-42, 28, 2, 14, 7.4, { H: 3.0, use: 'abbunks', chest: false }); house(-18, 9.5, 0, 14, 10, { H: 3.4, use: 'abmess', chest: false, door: 2.0 }); house(-17, 30, 3, 8, 6.4, { H: 3.0, use: 'aid', chest: true });
  for (const x of [-72, -64]) W.tag(() => { W.armyTent(p.x + x, p.z + 38, 0, 5, 9, paints[2], 'tent'); W.houses[W.houses.length - 1].poi = p; }); put(P.campTable(), -40, 19.4, 0.1); solid(-40, 19.4, 1.9, 0.85, 1.8); put(P.campTable(), -45, 18.6, 0.4); solid(-45, 18.6, 1.9, 0.85, 1.8); post(-28.5, 19, face(-1, 0), 'guard');
  { const g = grp(); P.box(g, COL.concreteDark, 7.16, 0.34, 3.16, 0, 0.0, 0); P.box(g, '#8f9296', 7, 2.4, 3, 0, 1.3, 0); P.box(g, COL.greyDark, 7.3, 0.14, 3.3, 0, 2.56, 0); for (const x of [-2.4, -0.8, 0.8, 2.4]) { P.box(g, '#5d6664', 0.8, 1.9, 0.05, x, 1.1, 1.52); P.box(g, COL.white, 0.2, 0.2, 0.02, x, 1.75, 1.55); } put(g, -42, 43, 0); solid(-42, 43, 7.1, 2.6, 3.1); } flood(-55, 33, -N * 0.6);
  for (const [x, z, y, c] of [[-28, 44, 0, '#5f6f7c'], [-28, 47.2, 0, '#7b4436'], [-28, 45.6, 2.6, '#5d6446'], [-19, 46, 0, '#8a7650']]) { put(P.container(c), x, z, N / 2, y); solid(x, z, 6.06, 2.6, 2.44, y); }

  // ---- munitions: a concrete magazine under a mound of earth, its door behind a blast wall ----
  {
    const x = -78, z = 78, f = house(x, z, 1, 12, 14, { H: 3.4, door: 3.0, use: 'storage', chest: true, blind: true, parapet: false, wall: P.paint(C.wall) }), top = f.y - y0 + 4.2, turf = snow ? C.snow : C.turf;
    // (the mound: sloping faces on three sides of it and over its roof)
    const hull = (y1, inn) => { const a = [[-13, 0, -12], [6.9, 0, -12], [6.9, 0, 12], [-13, 0, 12]], b = [[-7 - inn, y1, -6 - inn], [6.9, y1, -6 - inn], [6.9, y1, 6 + inn], [-7 - inn, y1, 6 + inn]], T2 = [], tri = (u, v, w) => T2.push(...u, ...v, ...w); for (const i of [0, 2, 3]) { const j = (i + 1) % 4; tri(a[i], b[i], a[j]); tri(a[j], b[i], b[j]); } tri(b[0], b[3], b[2]); tri(b[0], b[2], b[1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(T2.length / 3 * 2), 2)); g.computeVertexNormals(); return g; };
    mesh(hull(top + 0.55, 1.2), x, -0.1, z, turf); solid(x - 0.65, z, 15.1, 0.65, 14.4, top - 0.2); // (and the earth on its roof)
    for (const [w, d, y0b, y1b] of [[1, 1, 0, 1.2], [0.72, 0.72, 1.2, 2.5], [0.42, 0.42, 2.5, 3.8]]) { const o = 5.2 * w; for (const s of [-1, 1]) solid(x - 2.9, z + s * (6.6 + o / 2), 19.4, y1b - y0b, o, y0b); solid(x - 7.4 - o / 2, z, o, y1b - y0b, 13, y0b); }
    for (const s of [-1, 1]) { mesh(K.buttress(5.4, 0.5, 4.6, 0.5), x + 7.1, -0.1, z + s * 6.3, C.wall, 0, s > 0 ? 0 : N); solid(x + 7.1, z + s * 8.6, 0.5, 3.0, 4.6); } tw(x + 13, z, 9, true); put(P.ammoPile(), x + 9.4, z - 4.6, 0.2); solid(x + 9.4, z - 4.6, 2.6, 1.3, 2.4); W.crate(p.x + x + 9.5, p.z + z + 4.4, 1.1, 2); cart(A.bombCart(), x + 16, z - 1, 0); post(x + 10.4, z + 1.8, face(1, 0), 'guard'); flood(x + 15.4, z - 6, N * 0.7);
  }

  // ---- the motor pool and the men who stand by there ----
  {
    const x = -40, z = 84, w = 24, d = 8; (W.covers || (W.covers = [])).push({ minX: p.x + x - w / 2 - 0.5, maxX: p.x + x + w / 2 + 0.5, minZ: p.z + z - d / 2 - 0.7, maxZ: p.z + z + d / 2 + 0.7, y0: y0 - 1, top: y0 + 3.9 }); W.tag(() => { for (let i = 0; i <= 3; i++) for (const b of [-1, 1]) box(COL.greyDark, x - w / 2 + 0.3 + i * (w - 0.6) / 3, -0.3, z + b * (d / 2 - 0.3), 0.25, b > 0 ? 3.9 : 4.6, 0.25); const r = new THREE.BoxGeometry(w + 1, 0.14, d + 1.4); r.rotateX(0.09); mesh(r, x, 4.05, z, snow ? '#d5dcdf' : '#5f6668'); for (let i = 0; i <= 10; i++) { const g = new THREE.BoxGeometry(0.1, 0.08, d + 1.4); g.rotateX(0.09); mesh(g, x - w / 2 + i * w / 10, 4.16, z, '#535a5c'); } }); box(C.slab3, x, -0.3, z - 2, w + 3, 0.33, d + 8, false);
    parked(P.truck(...paints), P.TRUCK, x - 8, z, 0); parked(P.apc(...paints), { w: 2.8, l: 7, h: 2.8 }, x - 0.2, z, 0); parked(P.jeep(...paints), P.JEEP, x + 8, z, 0); parked(P.apc(...paints), { w: 2.8, l: 7, h: 2.8 }, -56, 70, N / 2); base.vehicles.push({ kind: 'jeep', x: p.x - 30, z: p.z + 70, yaw: N / 2 });
    house(-15.5, 74, 1, 12, 8, { H: 3.0, use: 'barracks', chest: true }); put(P.barrels(4), -24.6, 88); solid(-24.6, 88, 1.3, 0.9, 1.3); put(P.campTable(), -24.5, 72.4, 0.2); solid(-24.5, 72.4, 1.9, 0.85, 1.8);
    for (const [px, pz, yaw] of [[-27, 74.4, 1.2], [-26.8, 70, 2.4], [-22, 69.4, -2.2], [-29.5, 78, 0.4]]) post(px, pz, yaw, 'qrf'); flood(-25, 92.6, N * 0.2);
  }

  // ---- the helicopters: the attack machine crewed and ready, a big one beside it ----
  const pad = (x, z, r) => { box(C.tar, x, -0.4, z, r * 2, 0.45, r * 2); for (let i = 0; i < 28; i++) { const a = i / 28 * N * 2, g = new THREE.BoxGeometry(r * 0.2, 0.02, 0.3); g.rotateY(-a + N / 2); mesh(g, x + Math.cos(a) * r * 0.86, 0.07, z + Math.sin(a) * r * 0.86, COL.white); } line(x - 1.3, z, 0.5, 4, COL.white, 0.05); line(x + 1.3, z, 0.5, 4, COL.white, 0.05); line(x, z, 2.2, 0.5, COL.white, 0.05); };
  pad(24, 72, 8.5); { const t = target('heli', 'Destroy or steal the attack helicopter', P.helicopter(), 24, 71, 0, 13); t.solids = [solid(24, 70.8, 2.4, 2.7, 4.2), solid(24, 74.4, 0.6, 2.6, 3.9)]; t.set = 'air'; }
  pad(52, 73, 11); plane(A.lifter(), 52, 70.4, 0, 6.5, 0.05); put(P.barrels(4, COL.red), 37, 80); solid(37, 80, 1.3, 0.9, 1.3); put(K.palletStack(6), 37.6, 65); solid(37.6, 65, 1.3, 1, 1.1); post(37.4, 72.5, face(-1, 0), 'guard'); flood(38, 90, 0);

  // ---- air defence round the edge: two launchers, the radar that guides them, three guns; behind sandbags ----
  const sam = (x, z, yaw) => { put(P.sam(), x, z, yaw); solid(x, z, 2.6, 2.8, 7.4); for (const e of [-1, 1]) bags(x + e * 4.4, z, 9, N / 2); bags(x, z + (yaw ? -6 : 6), 6, 0); };
  sam(80, 72, 0); sam(-62, 89, N); put(A.radarTruck(), 80, 89.5, N / 2); solid(80, 89.5, 7.4, 2.9, 2.6); post(74, 82, face(-1, -0.3), 'guard');
  const gun = (x, z, yaw) => { cart(A.flak(), x, z, yaw); for (const [a, b, l, y] of [[0, -2.7, 4.6, 0], [-2.7, 0, 4.6, 1], [2.7, 0, 4.6, 1]]) bags(x + a, z + b * (Math.cos(yaw) < 0 ? -1 : 1), l, y ? N / 2 : 0, 4); W.crate(p.x + x + 1.7, p.z + z + (Math.cos(yaw) < 0 ? -1.4 : 1.4), 0.7); };
  gun(-46, -94, 0); gun(46, -94, 0); gun(-82, 30, 0); post(46, -91.4, face(0, -1), 'guard'); post(-46, -91.4, face(0, -1), 'guard');

  // ---- the way in: T-walls along the road, a search bay, and outside it teeth that no lorry gets over ----
  tw(-6.6, 88, 12, true); tw(6.6, 88, 12, true); for (const x of [-1, 1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const X = x * (10 + i * 2.6 + j * 1.3), Z = 105 + j * 2.4; mesh(new THREE.ConeGeometry(0.75, 1.1, 4).rotateY(N / 4), X, 0.5, Z, C.dark); solid(X, Z, 1, 1, 1); }
  { const g = grp(); P.box(g, COL.white, 3.2, 1.5, 0.06, 0, 2.0, 0); for (const s of [-1.4, 1.4]) P.box(g, COL.greyDark, 0.09, 2.9, 0.09, s, 1.35, -0.07); put(g, 9.4, 109.5, 0); const m = sign(['BLACKFROST AIR BASE', 'CORVANE DEFENCE - RESTRICTED', 'TRESPASSERS WILL BE SHOT'], 3.1, 1.4, '#74241f'); m.position.set(p.x + 9.4, y0 + 2.0, p.z + 109.56); W.scene.add(m); W.cull(m, m.position.x, m.position.z, 3.2); }
  // fighting positions of sandbags over the ways in
  const nest = (x, z, dx, dz) => { const v = dx !== 0; for (const [a, b, l, y] of v ? [[dx * 1.6, 0, 4.4, 1], [0, -2, 3, 0], [0, 2, 3, 0]] : [[0, dz * 1.6, 4.4, 0], [-2, 0, 3, 1], [2, 0, 3, 1]]) bags(x + a, z + b, l, y ? N / 2 : 0, 4); W.crate(p.x + x - dx * 1.2 + (v ? 0 : 1), p.z + z - dz * 1.2 + (v ? 1 : 0), 0.6); };
  nest(-34, 111, 0, 1); nest(36, 111, 0, 1); nest(111, 24, 1, 0); nest(-111, 0, -1, 0); post(36, 111, face(-0.4, 1), 'guard');
  for (const [x, z] of [[-9, 66], [9, 60], [-86, 58], [86, 44]]) { put(P.barrier(), x, z, N / 2); solid(x, z, 0.6, 0.95, 2.4); }

  // ---- concertina along the top of the wire, one coil on the posts and another at its foot, inside ----
  const one = coil(10.04); one.computeBoundingBox(); W._fine = true;
  for (let i = -9; i <= 9; i++) { const t = i * 10; for (const [x, z, ry, gate] of [[t, -H, 0], [t, H, 0, 1], [-H, t, N / 2], [H, t, N / 2]]) { if (gate && Math.abs(t) < 12) continue; const b = p.breach; if (b && ((b.s < 2 && Math.abs(x) === H && Math.sign(x) === [1, -1][b.s] || b.s > 1 && Math.abs(z) === H && Math.sign(z) === [1, -1][b.s - 2]) && Math.abs(t - b.t) < 8)) continue; mesh(one.clone(), x, 2.75, z, COL.steel, 0, ry); } }
  W._fine = false;

  // ---- who walks where: along the flight line, round the outside, through the southern half ----
  const way = (a) => a.map(([x, z]) => ({ x: p.x + x, z: p.z + z })), o = H + 7;
  base.loops.push(way([[-88, -43.5], [-20, -43.5], [47, -43], [92, -43], [92, -9], [35, -9], [-15, -9], [-88, -9]])); base.loops.push(way([[o, 0], [o, o], [0, o + 7], [-o, o], [-o, 0], [-o, -o + 2], [0, -o + 2], [o, -o + 2]])); base.loops.push(way([[-90, 56], [-45, 56], [0, 56], [0, 78], [0, 50], [45, 50], [91, 50], [91, 10], [55, -8], [0, -8], [0, 40], [-50, 50]]));
  base.air = true; base.lights = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ x: p.x + a * (H - 4), z: p.z + b * (H - 4.6), y: y0 + 8.9, yaw: face(-a, -b), poi: p }));
}

// The searchlights on the corner towers: by night each swings slowly over the ground about its corner, inside the wire and out.
// Caught in one, the player is as plain to see as by day.
export class Searchlights {
  constructor(g) { this.g = g; this.list = g.world.pois.flatMap((p) => (p.base && p.base.lights) || []); this.runs = []; this.made = false; }
  // the lamps along the runway: a point of light each, and a little of it on the ground; all of a base's in two draws
  edges(p) {
    const E = p.base.edge, pt = new THREE.BufferGeometry(), fl = new THREE.BufferGeometry(), at = [], col = [], P2 = [], C2 = [], U = [], I = [];
    E.forEach((e, i) => { const c = e.end ? [0.35, 1, 0.5] : [1, 0.93, 0.76]; at.push(e.x, e.y + 0.2, e.z); col.push(...c); for (const [u, v] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { P2.push(e.x + u * 2.2, e.y + 0.06, e.z + v * 2.2); U.push(u / 2 + 0.5, v / 2 + 0.5); C2.push(...c); } I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
    const A = (g, k, d, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, n)); A(pt, 'position', at, 3); A(pt, 'color', col, 3); A(fl, 'position', P2, 3); A(fl, 'color', C2, 3); A(fl, 'uv', U, 2); fl.setIndex(I);
    const o = { map: glow(), vertexColors: true, ...SHINE, depthWrite: false, transparent: true, fog: false }, a = new THREE.Points(pt, new THREE.PointsMaterial({ ...o, size: 0.8 })), b = new THREE.Mesh(fl, new THREE.MeshBasicMaterial({ ...o, opacity: 0.35, polygonOffset: true, polygonOffsetFactor: -4 }));
    a.renderOrder = 64; LIGHT_MATS.add(a.material); LIGHT_MATS.add(b.material); const g = new THREE.Group(); g.add(a, b); g.visible = false; this.g.scene.add(g);
    // (each can be shot out: lights.js)
    const L = this.g.world.lights; if (L) E.forEach((e, i) => L.push({ kind: 'dot', poi: p, yaw: 0, c: new THREE.Vector3(e.x, e.y + 0.18, e.z), h: new THREE.Vector3(0.12, 0.13, 0.12), r: 0.22, shell: 0.088, show: (on) => { const c = on ? C2.slice(i * 12, i * 12 + 12) : new Array(12).fill(0); pt.attributes.position.setY(i, on ? e.y + 0.2 : -900); pt.attributes.position.needsUpdate = true; fl.attributes.color.array.set(c, i * 12); fl.attributes.color.needsUpdate = true; } }));
    a.frustumCulled = false; return { p, g };
  }
  // where a searchlight falls: a patch of light laid over the ground, longer the lower it looks
  pool(l, x, z, a, long) {
    const W = this.g.world, P = l.pool.geometry.attributes.position, fx = -Math.sin(a), fz = -Math.cos(a), n = 8; let i = 0;
    for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) { const s = (u / n - 0.5) * 11, t = (v / n - 0.5) * 11 * long, X = x + fx * t - fz * s, Z = z + fz * t + fx * s; P.setXYZ(i++, X, W.heightAt(X, Z) + 0.12, Z); } P.needsUpdate = true;
  }
  make() {
    this.made = true; const box = grpHead(), pm = new THREE.MeshBasicMaterial({ map: glow(), color: '#dfe8ff', ...SHINE, depthWrite: false, transparent: true, opacity: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }); LIGHT_MATS.add(pm);
    for (const p of this.g.world.pois) if (p.base && p.base.edge) this.runs.push(this.edges(p));
    this.list.forEach((l, i) => { l.b = beam({ haze: 26, spread: 0.06, w: 0.22, range: 130, angle: 0.1, power: 1100, bright: 1.3, lens: 7 }); l.b.position.set(l.x, l.y, l.z); l.b.rotation.order = 'YXZ'; l.t = i * 7.3; this.g.scene.add(l.b); l.head = new THREE.Mesh(box, vertexMat); l.head.rotation.order = 'YXZ'; this.g.scene.add(l.head); l.pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8), pm); l.pool.frustumCulled = false; this.g.scene.add(l.pool); l.b.visible = l.pool.visible = l.head.visible = false; });
  }
  update(dt) {
    const g = this.g; if (!this.list.length) return; const p = g.player.pos, near = this.list.some((l) => Math.hypot(l.x - g.camera.position.x, l.z - g.camera.position.z) < 420), night = !!(g.tod && g.tod.night) && near; if (!night && !this.made) return; if (!this.made) this.make(); this.lit = false; for (const r of this.runs) r.g.visible = night && r.p.power !== false;
    for (const l of this.list) {
      l.b.visible = night && l.poi.power !== false && !l.poi.base.cleared && !(l.L && l.L.dead); l.head.visible = near && !(l.L && l.L.gone); l.pool.visible = l.b.visible; if (!near) continue;
      if (l.b.visible) l.t += dt; const a = l.yaw + Math.PI + Math.sin(l.t * 0.21) * 1.9, down = 0.2 + 0.09 * Math.sin(l.t * 0.13 + 1);
      l.b.rotation.set(-down, a, 0); l.head.rotation.set(-down, a, 0); l.head.position.set(l.x, l.y, l.z); if (!l.b.visible) continue;
      let len = 4; const sd = Math.sin(down), cd = Math.cos(down); while (len < 80 && l.y - sd * len > g.world.heightAt(l.x - Math.sin(a) * cd * len, l.z - Math.cos(a) * cd * len)) len += 2; // (to where it meets the ground, which may be a hillside)
      l.b.userData.hit = Math.min(len, 60); const X = l.x - Math.sin(a) * len * Math.cos(down), Z = l.z - Math.cos(a) * len * Math.cos(down); this.pool(l, X, Z, a, 1.6); if (Math.hypot(p.x - X, p.z - Z) < 5 && falls(g, l)) this.lit = true;
    }
  }
}
function grpHead() { const g = new THREE.Group(); P.cyl(g, '#33373a', 0.34, 0.28, 0.5, 0, 0, 0.3, N / 2, 0, 0, 18); P.box(g, '#33373a', 0.08, 0.6, 0.12, -0.42, -0.1, 0.25); P.box(g, '#33373a', 0.08, 0.6, 0.12, 0.42, -0.1, 0.25); P.cyl(g, COL.lamp, 0.29, 0.29, 0.02, 0, 0, 0.045, N / 2, 0, 0, 18); P.box(g, '#33373a', 0.9, 0.08, 0.14, 0, -0.42, 0.25); return bakeGeometry(g); }
