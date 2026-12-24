// Military hardware: trucks, armour, helicopters, radar and base furniture. Every builder
// returns a Group of plain meshes facing -Z, which is either baked into the base's merged
// geometry (parked scenery) or into a single mesh (things that move or blow up).
import * as THREE from 'three';
import { boxGeo } from './quick.js';
import { LAY } from './surface.js';
import { jeepBody, jeepGlass, truckBody, truckGlass } from './motorpool.js';
export { NEAR, twoParts, apc, dusty, doorsOf, jeepBody, jeepGlass, truckBody, truckGlass } from './motorpool.js'; // (the vehicles' bodies)

const mats = new Map();
export const paint = (color) => { let m = mats.get(color); if (!m) { mats.set(color, (m = new THREE.MeshLambertMaterial({ color }))); const scan = MADE[color] ?? grey(color) ?? rest(color); if (scan) m.userData.lay = LAY[scan]; } return m; };
// anything else small: worn paint, or for the palest things (paper, linen) the faint grain of plaster
const rest = (color) => (color === COL.glass || color === COL.lamp ? null : new THREE.Color(color).getHSL(_h, THREE.SRGBColorSpace).l > 0.72 ? 'plaster' : 'paint');
const _h = {}, grey = (color) => { const k = new THREE.Color(color).getHSL(_h, THREE.SRGBColorSpace); return k.s < 0.17 && k.l > 0.27 && k.l < 0.66 ? 'concrete' : null; }; // a plain mid grey: concrete

export const COL = {
  olive: '#666c4a', oliveDark: '#4d5338', tan: '#9a8a66', tanDark: '#7d6f51', grey: '#70757a', greyDark: '#4a4f54', white: '#d3d6d4', black: '#1d1e1f',
  tire: '#19191a', glass: '#1b262c', steel: '#858b90', rust: '#7a4a30', red: '#8e2f28', yellow: '#c79a2c', canvas: '#757553', canvasTan: '#a3936d',
  concrete: '#908e87', concreteDark: '#6f6e69', wood: '#8a6b47', woodDark: '#5b452d', sand: '#a08d66', sandDark: '#89785a', asphalt: '#55565a', lamp: '#e9e2c4',
};
// what the painted things are made of: which scan each colour gets (surface.js)
const MADE = {};
export const made = (scans) => { for (const [scan, cols] of Object.entries(scans)) for (const c of cols) MADE[COL[c] || c] = scan; };
made({
  paint: ['olive', 'oliveDark', 'tan', 'tanDark', 'grey', 'greyDark', 'white', 'steel', 'red', 'yellow', '#5a6b4a', '#49573c', '#59613f', '#454b31', '#d7dad8', '#d4d5d0', 'rust'],
  rubber: ['tire', 'black', '#101011', '#242526'], canvas: ['canvas', 'canvasTan', '#8c7a52', '#4b5233', '#33382a'], burlap: ['sand', 'sandDark'], planks: ['wood', 'woodDark'],
  concrete: ['concrete', 'concreteDark', '#b4babd', '#a9b0b3', '#bcc2c4', '#a7adb0', '#b7bdbf', '#a69676', '#b0a283'], asphalt: ['asphalt', '#3f4144'],
  corrugated: ['#6f7a80', '#78807f', '#69716f', '#5d6664', '#7b8286', '#7a8076', '#667077'], // the bases' sheds and hangars
  nylon: ['#8f8058', '#847650', '#b59f74', '#a89268', '#7d704c'], // the earth-filled wall baskets
  soil: ['#a8977a', '#8a867c', '#a08458', '#6e5e45', '#a48a62'], snow: ['#dfe5e8', '#d4d9db', '#c3c8c9'],
});

export function box(g, c, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(boxGeo(w, h, d), paint(c));
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}
export function cyl(g, c, r1, r2, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 18) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), paint(c));
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}
function ball(g, c, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)), paint(c));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
}
// A side profile, given as [z, y] points, extruded across the vehicle's width.
export function side(g, c, pts, width, bevel = 0.05, x = 0) {
  const s = new THREE.Shape();
  pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1 });
  geo.rotateY(-Math.PI / 2); geo.translate(width / 2 - bevel + x, 0, 0);
  const m = new THREE.Mesh(geo, paint(c)); g.add(m); return m;
}
// A wheel: a tyre turned from its real profile (rounded shoulders, bulging sidewalls), two staggered rows of tread
// blocks, and a dished steel rim with its hub and nuts. Its axle runs along x.
export function wheel(g, r, w, x, y, z) {
  const k = new THREE.Group(); k.position.set(x, y, z); g.add(k);
  const turned = (c, pts, seg) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a * r, b * w / 2)), seg).rotateZ(-Math.PI / 2), paint(c)); k.add(m); };
  turned(COL.tire, [[0.6, -0.8], [0.66, -0.95], [0.8, -1.0], [0.91, -0.93], [0.965, -0.76], [0.98, -0.4], [0.98, 0.4], [0.965, 0.76], [0.91, 0.93], [0.8, 1.0], [0.66, 0.95], [0.6, 0.8]], 28);
  for (const s of [-1, 1]) {
    const dish = [[0.62, 0.86], [0.585, 0.9], [0.56, 0.78], [0.5, 0.5], [0.3, 0.42], [0.24, 0.6], [0.2, 0.74], [0, 0.76]].map(([a, b]) => [a, b * s]);
    turned(COL.greyDark, s > 0 ? dish : dish.reverse(), 22);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cyl(k, COL.steel, r * 0.035, r * 0.035, 0.03, s * w * 0.225, Math.sin(a) * r * 0.36, Math.cos(a) * r * 0.36, 0, 0, Math.PI / 2, 6); }
    for (let i = 0; i < 24; i++) { // tread
      const a = (i + (s > 0 ? 0.5 : 0)) / 24 * Math.PI * 2;
      box(k, '#101011', w * 0.45, r * 0.05, r * 0.185, s * w * 0.235, Math.sin(a) * r * 0.982, Math.cos(a) * r * 0.982, Math.PI / 2 - a, 0, 0);
    }
  }
  return k;
}

// ---------------- vehicles ----------------
// Armoured 4x4, about 5.4 m long.
export const JEEP = { wheelR: 0.52, wheels: [[-0.95, -1.62], [0.95, -1.62], [-0.95, 1.6], [0.95, 1.6]], w: 2.3, l: 5.4, h: 2.3 };
// where its driver sits (his feet on the floor; the passenger the same, on the other side) and the wheel in front of him
export const JEEP_SEAT = [-0.45, 0.74, -0.42], JEEP_WHEEL = [-0.45, 1.4, -0.82];
export function jeep(c, dark) {
  const g = jeepBody(c, dark); g.add(jeepGlass()); g.userData.vehicle = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.016, 6, 18), paint(COL.black)); rim.position.set(...JEEP_WHEEL); rim.rotation.x = -0.35; g.add(rim);
  for (const [x, z] of JEEP.wheels) wheel(g, JEEP.wheelR, 0.36, x, JEEP.wheelR, z);
  return g;
}

// 6x6 cargo truck with a canvas tilt, about 7 m long.
export const TRUCK = { wheelR: 0.56, wheels: [[-0.98, -2.45], [0.98, -2.45], [-0.98, 1.2], [0.98, 1.2], [-0.98, 2.45], [0.98, 2.45]], w: 2.4, l: 7.2, h: 2.9 };
export const TRUCK_SEAT = [-0.5, 1.18, -1.78], TRUCK_WHEEL = [-0.5, 1.84, -2.18];
export function truck(c, dark, cover) {
  const g = truckBody(c, dark, cover); g.add(truckGlass()); g.userData.vehicle = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.016, 6, 18), paint(COL.black)); rim.position.set(...TRUCK_WHEEL); rim.rotation.x = -0.35; g.add(rim);
  for (const [x, z] of TRUCK.wheels) wheel(g, TRUCK.wheelR, 0.4, x, TRUCK.wheelR, z);
  return g;
}

// Utility helicopter, 15 m nose to tail.
// An MH-6M Little Bird: the small, quick special-operations helicopter. An egg of a cabin with a wrap-round
// canopy and the doors off, a slim boom to a T of a tail with its rotor on the left, skids, and an M134
// minigun outboard on each side with its ammunition can. About 7.3 m from nose to tail, 2.7 m tall;
// the six-blade main rotor, 8.2 m across, turns on a hub at 2.7 m, over the front seats. Faces -Z.
export function helicopter(c = '#4a4c40', dark = '#33352d', rotors = true) {
  const g = new THREE.Group(), V3 = (x, y, z) => new THREE.Vector3(x, y, z), glass = '#4a5a60';
  // The cabin, turned on a lathe about its own length: a blunt round nose, the fullest a little ahead of the
  // middle, the back rounded off and swept up into the boom (each ring lifted more towards the rear), as
  // in side-on photographs of the MH-6M.
  const Z0 = -2.0, L = 3.75, R = 0.92, Y = 1.5, SX = 0.8;
  const rad = (u) => R * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.8))), 0.5);
  const lift = (u) => 0.6 * Math.pow(Math.max(0, (u - 0.5) / 0.5), 1.6);
  const shell = (u0, u1, k, col, phi0 = 0, phiL = Math.PI * 2, n = 24, inside = false) => {
    const pts = [];
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; pts.push(new THREE.Vector2(Math.max(0.002, rad(u) * k), Z0 + L * u)); }
    const geo = new THREE.LatheGeometry(pts, 28, phi0, phiL); geo.rotateX(Math.PI / 2); geo.scale(SX, 1, 1);
    const P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + Y + lift((P.getZ(i) - Z0) / L));
    if (inside) { const I = geo.index; for (let i = 0; i < I.count; i += 3) { const t = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, t); } }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, paint(col)); g.add(m); return m;
  };
  // (on the lathe, phi = PI is the top of the cabin, PI -/+ a quarter turn its sides)
  // The skin, open where the canopy is and at both doorways (flown doors-off), and lined inside.
  const G0 = Math.PI - 1.95, GL = 3.9, DW = 2.0;
  shell(0, 0.03, 1, c);
  shell(0.03, 0.4, 1, c, G0 + GL, Math.PI * 2 - GL, 16); // the belly under the canopy
  shell(0.4, 0.43, 1.006, dark, 0, Math.PI * 2, 2); // the frame between the canopy and the doorways
  shell(0.43, 0.64, 1, c, Math.PI - 0.32, 0.64, 8); // the roof between the doorways
  shell(0.43, 0.64, 1, c, Math.PI + 0.32 + DW, Math.PI * 2 - 0.64 - 2 * DW, 12); // and the floor
  shell(0.64, 1, 1, c);
  shell(0.02, 0.64, 0.965, '#2b2d2b', 0, Math.PI * 2, 20, true); // the lining, seen from inside
  shell(0.03, 0.4, 1.012, glass, G0, GL, 16).userData.glass = true; // the canopy
  box(g, dark, 0.05, 0.05, 1.45, 0, 2.2, -1.05, -0.42); // its centre frame
  // inside: floor, the bulkhead behind the seats, two seats, the instrument panel, dual controls
  box(g, '#262826', 0.8, 0.04, 1.65, 0, 0.8, -0.38); box(g, '#262826', 0.42, 0.04, 0.3, 0, 0.84, -1.34); // floor, narrowing into the chin
  const bh = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.03, 22), paint('#30322f')); bh.scale.x = SX; bh.rotation.x = Math.PI / 2; bh.position.set(0, Y + lift(0.64), Z0 + L * 0.64); g.add(bh);
  for (const s of [-1, 1]) {
    // the front seats are right up in the glass bubble, as in the real thing
    box(g, '#3b3c37', 0.42, 0.09, 0.46, s * 0.3, 1.02, -0.74); // seat pan
    box(g, '#3b3c37', 0.42, 0.62, 0.09, s * 0.3, 1.36, -0.47, -0.12); // and back
    box(g, '#55574c', 0.36, 0.05, 0.4, s * 0.3, 1.075, -0.74); // cushion
    rod(g, COL.black, 0.018, V3(s * 0.33, 0.8, -1.08), V3(s * 0.33, 1.33, -1.13), 6); // cyclic
    box(g, COL.black, 0.045, 0.09, 0.045, s * 0.33, 1.37, -1.135);
    rod(g, COL.black, 0.016, V3(s * 0.3 - 0.22, 0.92, -0.65), V3(s * 0.3 - 0.22, 1.2, -0.91), 6); // collective
    for (const e of [-1, 1]) box(g, '#1d1e1d', 0.08, 0.03, 0.16, s * 0.3 + e * 0.12, 0.86, -1.36); // pedals
  }
  box(g, '#1f2120', 0.86, 0.28, 0.08, 0, 1.32, -1.56, 0.45); // instrument panel, low in the nose
  box(g, '#151615', 0.88, 0.04, 0.24, 0, 1.48, -1.47, 0.1); // glare shield
  box(g, '#465a4c', 0.22, 0.15, 0.012, -0.19, 1.33, -1.61, 0.45); box(g, '#465a4c', 0.22, 0.15, 0.012, 0.19, 1.33, -1.61, 0.45); // the displays
  // engine fairing along the roof into the boom, mast and hub over the front seats, the exhaust out the back
  const cow = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), paint(c)); cow.scale.set(0.46, 0.4, 1.6); cow.position.set(0, 2.14, 0.75); g.add(cow);
  box(g, c, 0.62, 0.2, 1.1, 0, 2.38, 0.15); // the flat top of the fairing under the mast
  cyl(g, dark, 0.12, 0.16, 0.3, 0, 2.55, -0.4, 0, 0, 0, 10); cyl(g, COL.black, 0.09, 0.09, 0.3, 0, 2.1, 2.2, Math.PI / 2 + 0.35, 0, 0, 8);
  cyl(g, dark, 0.3, 0.3, 0.12, 0, 2.7, -0.4, 0, 0, 0, 14); cyl(g, COL.black, 0.12, 0.12, 0.14, 0, 2.82, -0.4, 0, 0, 0, 10);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; box(g, dark, 0.44, 0.08, 0.1, Math.cos(a) * 0.36, 2.7, -0.4 - Math.sin(a) * 0.36, 0, a); } // the blade grips
  // the boom, thick where it leaves the cabin; the tail: a tall swept fin with the stabiliser on top and
  // its end plates, a short lower fin with the tail skid hooked under it, the rotor on the left
  cyl(g, c, 0.08, 0.3, 3.4, 0, 2.17, 3.45, Math.PI / 2 - 0.03, 0, 0, 14);
  box(g, c, 0.05, 1.2, 0.5, 0, 2.82, 4.86, 0.45); // upper fin
  box(g, c, 1.4, 0.05, 0.36, 0, 3.38, 5.14); // stabiliser
  for (const s of [-1, 1]) box(g, c, 0.04, 0.36, 0.3, s * 0.7, 3.27, 5.14, 0, 0, s * 0.3); // end plates, drooping
  box(g, c, 0.05, 0.7, 0.36, 0, 1.85, 4.92, -0.55); // lower fin
  rod(g, dark, 0.02, V3(0, 1.53, 5.06), V3(0, 1.32, 5.28), 5); rod(g, dark, 0.02, V3(0, 1.32, 5.28), V3(0, 1.4, 5.4), 5); // tail skid
  box(g, dark, 0.14, 0.18, 0.22, -0.1, 2.2, 4.8); // tail rotor gearbox
  // skids on their bent cross tubes
  for (const s of [-1, 1]) {
    rod(g, dark, 0.05, V3(s * 0.95, 0.07, -1.6), V3(s * 0.95, 0.07, 1.55), 8);
    rod(g, dark, 0.05, V3(s * 0.95, 0.07, -1.6), V3(s * 0.95, 0.3, -1.98), 8);
    for (const z of [-0.75, 0.85]) { rod(g, dark, 0.055, V3(s * 0.95, 0.07, z), V3(s * 0.62, 0.62, z), 8); rod(g, dark, 0.055, V3(s * 0.62, 0.62, z), V3(s * 0.3, 0.82, z), 8); }
  }
  // the miniguns: a pylon through the cabin floor, the six barrels forward, the ammunition can and its feed
  rod(g, dark, 0.05, V3(-1.4, 0.98, -0.2), V3(1.4, 0.98, -0.2), 8);
  for (const s of [-1, 1]) {
    const x = s * 1.42;
    box(g, COL.black, 0.2, 0.22, 0.55, x, 0.95, -0.3); // gun body
    cyl(g, COL.black, 0.085, 0.085, 0.8, x, 0.95, -0.95, Math.PI / 2, 0, 0, 10); // barrel cluster
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; cyl(g, '#2a2b2c', 0.018, 0.018, 0.82, x + Math.cos(a) * 0.055, 0.95 + Math.sin(a) * 0.055, -0.98, Math.PI / 2, 0, 0, 4); }
    cyl(g, '#2a2b2c', 0.1, 0.1, 0.05, x, 0.95, -1.36, Math.PI / 2, 0, 0, 10); // muzzle clamp
    box(g, dark, 0.3, 0.34, 0.5, s * 1.18, 1.3, 0.25); // ammunition can
    rod(g, COL.black, 0.04, V3(s * 1.2, 1.12, 0.1), V3(x, 1.0, -0.2), 6); // feed chute
  }
  // under the nose, the FLIR ball on its mount; a landing light; antennas
  cyl(g, dark, 0.08, 0.08, 0.16, 0, 0.82, -1.45, 0, 0, 0, 8);
  const flir = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), paint('#6c6f6a')); flir.position.set(0, 0.62, -1.45); g.add(flir);
  box(g, COL.black, 0.16, 0.14, 0.04, 0, 0.62, -1.66);
  cyl(g, COL.lamp, 0.07, 0.07, 0.03, 0.3, 1.05, -1.85, Math.PI / 2 - 0.5, 0, 0, 10);
  rod(g, COL.black, 0.012, V3(0, 2.25, 1.0), V3(0, 2.65, 1.25), 4); rod(g, COL.black, 0.01, V3(0.35, 0.72, -0.4), V3(0.35, 0.45, -0.5), 4);
  if (!rotors) return g;
  // parked: six blades drooping on the hub, the tail rotor's two
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Group(); b.position.set(0, 2.7, -0.4); b.rotation.y = i * Math.PI / 3 + 0.3; g.add(b);
    box(b, '#26282a', 1.95, 0.04, 0.2, 1.17, -0.03, 0, 0, 0, -0.02); box(b, '#26282a', 1.95, 0.04, 0.2, 3.1, -0.12, 0, 0, 0, -0.07);
  }
  box(g, '#26282a', 0.04, 1.4, 0.13, -0.22, 2.2, 4.8, 0.4);
  return g;
}

// ---------------- base furniture ----------------
// A 20-foot shipping container: pressed ribs down its sides, castings at its corners, the doors at +z with their locking bars.
export function container(c) {
  const g = new THREE.Group(), k = (f) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString(), d = k(0.8), e = k(0.62), S = COL.steel;
  box(g, c, 2.3, 2.36, 5.9, 0, 1.3, 0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 20; i++) box(g, i % 2 ? c : d, 0.05, 2.2, 0.17, s * 1.165, 1.3, -2.76 + i * 0.29);
    for (const z of [-2.97, 2.97]) box(g, d, 0.14, 2.6, 0.14, s * 1.15, 1.3, z); // posts, and the rails between them
    box(g, d, 0.1, 0.15, 5.9, s * 1.17, 0.12, 0); box(g, d, 0.1, 0.1, 5.9, s * 1.17, 2.53, 0); for (const z of [-0.45, 0.45]) box(g, '#1d1e1f', 0.02, 0.1, 0.3, s * 1.215, 0.12, z);
    for (const z of [-2.95, 2.95]) for (const y of [0.06, 2.56]) { box(g, e, 0.19, 0.13, 0.19, s * 1.145, y, z); box(g, '#1d1e1f', 0.01, 0.06, 0.09, s * 1.243, y, z); }
    box(g, '#b9bab2', 0.012, 0.09, 0.75, s * 1.196, 2.2, s * 2.2); box(g, '#b9bab2', 0.012, 0.09, 0.4, s * 1.196, 2.05, s * 2.375); // its number, too worn to read
  }
  for (let i = 0; i < 9; i++) box(g, d, 2.2, 0.03, 0.22, 0, 2.5, -2.6 + i * 0.65); for (let i = 0; i < 8; i++) box(g, i % 2 ? c : d, 0.16, 2.2, 0.05, -0.95 + i * 0.27, 1.3, -2.97);
  for (const s of [-1, 1]) { // the two leaves of the door
    box(g, d, 1.09, 2.28, 0.05, s * 0.555, 1.3, 2.97); for (const y of [0.62, 1.3, 1.98]) box(g, c, 0.98, 0.5, 0.02, s * 0.555, y, 3.0); for (const y of [0.4, 1.0, 1.65, 2.25]) box(g, e, 0.1, 0.09, 0.05, s * 1.1, y, 3.01);
    for (const x of [0.3, 0.78]) { cyl(g, S, 0.018, 0.018, 2.4, s * x, 1.3, 3.045, 0, 0, 0, 6); for (const y of [0.16, 0.75, 1.9, 2.45]) box(g, S, 0.1, 0.06, 0.05, s * x, y, 3.03); box(g, S, 0.34, 0.035, 0.03, s * (x + (x < 0.5 ? 0.12 : -0.12)), 1.08 + (x > 0.5 ? 0.12 : 0), 3.065); }
  }
  box(g, '#1d1e1f', 0.03, 2.28, 0.02, 0, 1.3, 2.995); box(g, '#b9bab2', 0.5, 0.08, 0.01, 0.6, 2.2, 3.013); box(g, '#b9bab2', 0.36, 0.05, 0.01, 0.67, 2.06, 3.013); box(g, d, 2.3, 0.12, 0.12, 0, 2.52, 2.96); box(g, d, 2.3, 0.14, 0.12, 0, 0.1, 2.96);
  return g;
}
// 200-litre steel drums: rolled hoops, a rim standing up round the lid, two bungs
const DRUM = [[0, 0.02], [0.27, 0.02], [0.285, 0], [0.297, 0.015], [0.287, 0.04], [0.287, 0.27], [0.302, 0.295], [0.287, 0.32], [0.287, 0.58], [0.302, 0.605], [0.287, 0.63], [0.287, 0.855], [0.297, 0.88], [0.285, 0.895], [0.272, 0.88], [0.27, 0.862], [0, 0.862]];
export function drum(g, c, x, y, z, seg = 16) {
  const m = new THREE.Mesh(new THREE.LatheGeometry(DRUM.map((q) => new THREE.Vector2(...q)), seg), paint(c)); m.position.set(x, y, z); g.add(m); cyl(g, COL.greyDark, 0.032, 0.032, 0.02, x + 0.17, y + 0.87, z, 0, 0, 0, 8); cyl(g, COL.greyDark, 0.02, 0.02, 0.02, x - 0.18, y + 0.87, z + 0.03, 0, 0, 0, 6); return m;
}
export function barrels(n = 4, c = COL.olive) {
  const g = new THREE.Group(); for (let i = 0; i < n; i++) drum(g, i === 2 ? COL.rust : c, (i % 2) * 0.66 - 0.33 + (i === 3 ? 0.05 : 0), 0, (i >> 1) * 0.66 - 0.33 + (i === 1 ? 0.04 : 0));
  return g;
}
export function ammoPile() {
  const g = new THREE.Group();
  const at = [[-0.75, 0, 0, 0.1], [0.75, 0, 0.1, -0.06], [-0.7, 0, 1.0, 0], [0.8, 0, 1.1, 0.12], [-0.4, 0.52, 0.3, 0.3], [0.7, 0.52, 0.6, -0.1], [0, 1.04, 0.5, 0.05]];
  for (const [x, y, z, r] of at) {
    const k = new THREE.Group(); k.position.set(x, y, z - 0.5); k.rotation.y = r; g.add(k);
    box(k, COL.olive, 1.35, 0.52, 0.8, 0, 0.27, 0); box(k, COL.oliveDark, 1.38, 0.06, 0.83, 0, 0.45, 0); for (const s of [-1, 1]) box(k, COL.woodDark, 0.08, 0.1, 0.5, s * 0.7, 0.3, 0);
    box(k, COL.yellow, 0.4, 0.1, 0.02, 0, 0.25, 0.41);
  }
  return g;
}
export function fuelTank() {
  const g = new THREE.Group();
  cyl(g, '#b9bcb4', 2.3, 2.3, 4.2, 0, 2.2, 0, 0, 0, 0, 22); cyl(g, '#a6a9a2', 0.3, 2.3, 0.5, 0, 4.55, 0, 0, 0, 0, 22);
  for (const y of [0.3, 1.6, 2.9, 4.2]) cyl(g, '#989b94', 2.34, 2.34, 0.08, 0, y, 0, 0, 0, 0, 22);
  box(g, COL.red, 1.6, 0.45, 0.05, 0, 2.3, 2.31); box(g, COL.white, 1.2, 0.12, 0.06, 0, 2.3, 2.32);
  for (const s of [-1, 1]) cyl(g, COL.steel, 0.03, 0.03, 4.6, s * 0.22 + 1.2, 2.4, 2.2, 0, 0, 0, 6);
  for (let y = 0.3; y < 4.6; y += 0.4) box(g, COL.steel, 0.45, 0.03, 0.03, 1.2, y, 2.2);
  cyl(g, COL.yellow, 0.14, 0.14, 2.4, -2.8, 0.5, 0.6, 0, 0, Math.PI / 2, 8); cyl(g, COL.yellow, 0.14, 0.14, 0.8, -3.9, 0.3, 0.6, 0, 0, 0, 8); cyl(g, COL.red, 0.28, 0.28, 0.05, -3.1, 0.8, 0.6);
  return g;
}
export function radome() {
  const g = new THREE.Group();
  cyl(g, COL.concrete, 2.6, 2.9, 2.4, 0, 1.2, 0, 0, Math.PI / 10, 0, 10); box(g, COL.concreteDark, 1.2, 2.02, 0.06, 0, 1.0, 2.65, -0.118); box(g, COL.greyDark, 1.0, 1.9, 0.1, 0, 0.95, 2.66, -0.118); box(g, COL.steel, 0.05, 0.14, 0.06, 0.38, 1.0, 2.72, -0.118); // (the door on a flat of the wall, leaning with it)
  cyl(g, COL.greyDark, 3.0, 3.0, 0.2, 0, 2.5, 0, 0, 0, 0, 16);
  const s = new THREE.Mesh(new THREE.IcosahedronGeometry(3.3, 2), paint('#d7dad8')); s.position.y = 5.0; g.add(s);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; cyl(g, COL.steel, 0.03, 0.03, 0.9, Math.cos(a) * 2.95, 3.0, Math.sin(a) * 2.95, 0, 0, 0, 5); }
  return g;
}
export function mast(h = 22) {
  const g = new THREE.Group(), n = Math.round(h / 2);
  for (const [sx, sz] of [[-1, -1], [1, -1], [0, 1]]) cyl(g, COL.red, 0.04, 0.08, h, sx * 0.5, h / 2, sz * 0.5, 0, 0, 0, 5);
  for (let i = 0; i < n; i++) {
    const y = i * 2 + 1, c = i % 4 < 2 ? COL.red : COL.white;
    box(g, c, 1.0, 0.05, 0.05, 0, y, -0.5); box(g, c, 1.1, 0.05, 0.05, 0.25, y, 0, 0, 1.1); box(g, c, 1.1, 0.05, 0.05, -0.25, y, 0, 0, -1.1); box(g, c, 2.1, 0.04, 0.04, 0, y + 1, -0.5, 0, 0, i % 2 ? 1.05 : -1.05);
  }
  for (const [y, a] of [[h * 0.6, 0.4], [h * 0.75, 2.4], [h * 0.85, 4.2]]) {
    const d = new THREE.Group(); d.position.set(Math.sin(a) * 0.7, y, Math.cos(a) * 0.7); d.rotation.y = a; g.add(d);
    cyl(d, COL.white, 0.6, 0.3, 0.4, 0, 0, 0.25, Math.PI / 2, 0, 0, 14);
  }
  cyl(g, COL.white, 0.02, 0.04, 3, 0, h + 1.4, 0, 0, 0, 0, 5); ball(g, COL.red, 0.14, 0, h + 0.1, 0);
  box(g, COL.concreteDark, 2.2, 0.3, 2.2, 0, 0.1, 0);
  return g;
}
// A rod from point a to point b (THREE.Vector3s), for struts and braces.
function rod(g, c, r, a, b, seg = 6) {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), paint(c));
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); return m;
}
// A satellite-communications trailer: a single-axle trailer on its levelling jacks, the equipment
// cabinet at the back, and a 2.6 m parabolic dish on a turntable and yoke, raised 35 degrees and held
// with its feed horn out at the focus on three struts.
export function dish() {
  const g = new THREE.Group(), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // trailer: rails, deck, drawbar and hitch, axle, wheels and mudguards, jacks
  for (const s of [-1, 1]) box(g, COL.black, 0.12, 0.16, 3.4, s * 0.7, 0.72, 0.2);
  box(g, COL.oliveDark, 1.95, 0.1, 3.3, 0, 0.85, 0.2);
  for (const s of [-1, 1]) box(g, COL.olive, 0.05, 0.22, 3.3, s * 0.97, 0.9, 0.2); // deck edge
  for (const s of [-1, 1]) rod(g, COL.black, 0.045, V3(s * 0.7, 0.72, -1.4), V3(0, 0.62, -2.75));
  box(g, COL.greyDark, 0.16, 0.12, 0.3, 0, 0.6, -2.85); cyl(g, COL.steel, 0.07, 0.07, 0.08, 0, 0.6, -2.97, Math.PI / 2, 0, 0, 10);
  cyl(g, COL.greyDark, 0.04, 0.04, 0.6, 0.12, 0.45, -2.35, 0, 0, 0, 6); cyl(g, COL.tire, 0.09, 0.09, 0.06, 0.12, 0.12, -2.35, 0, 0, Math.PI / 2, 10); // jockey wheel
  box(g, COL.black, 1.7, 0.1, 0.1, 0, 0.42, 0.5);
  for (const s of [-1, 1]) {
    wheel(g, 0.4, 0.26, s * 1.1, 0.4, 0.5);
    box(g, COL.black, 0.32, 0.04, 1.0, s * 1.1, 0.88, 0.5); box(g, COL.black, 0.32, 0.3, 0.04, s * 1.1, 0.74, 0.0); box(g, COL.black, 0.32, 0.3, 0.04, s * 1.1, 0.74, 1.0);
    for (const z of [-1.3, 1.7]) { // levelling jacks, wound down onto their pads
      box(g, COL.yellow, 0.1, 0.1, 0.34, s * 0.82, 0.74, z); cyl(g, COL.steel, 0.035, 0.035, 0.7, s * 0.82, 0.38, z, 0, 0, 0, 6);
      box(g, COL.greyDark, 0.22, 0.04, 0.22, s * 0.82, 0.02, z); cyl(g, COL.black, 0.02, 0.02, 0.14, s * 0.82, 0.86, z, 0, 0, 0, 5);
    }
  }
  // the equipment cabinet: doors, louvres, an air conditioner, a cable to the pedestal
  box(g, COL.olive, 1.7, 1.05, 0.9, 0, 1.425, 1.35);
  box(g, COL.oliveDark, 1.76, 0.06, 0.96, 0, 1.98, 1.35);
  box(g, COL.black, 0.02, 0.9, 0.02, 0, 1.42, 1.81);
  for (const x of [-0.42, 0.42]) { box(g, COL.greyDark, 0.06, 0.12, 0.04, x * 0.2 + (x > 0 ? 0.06 : -0.06), 1.45, 1.82); for (let i = 0; i < 5; i++) box(g, COL.black, 0.5, 0.025, 0.02, x, 1.12 + i * 0.07, 1.81); }
  box(g, '#c9c6bd', 0.6, 0.42, 0.3, 0.45, 1.5, 0.75); box(g, COL.greyDark, 0.5, 0.3, 0.02, 0.45, 1.5, 0.59); cyl(g, COL.black, 0.13, 0.13, 0.03, 0.45, 1.5, 0.585, Math.PI / 2, 0, 0, 12);
  rod(g, COL.black, 0.03, V3(-0.5, 0.92, 0.9), V3(-0.25, 0.92, -0.1));
  // pedestal, turntable and yoke
  cyl(g, COL.greyDark, 0.42, 0.48, 0.18, 0, 0.99, -0.3, 0, 0, 0, 16);
  cyl(g, '#bdbfb9', 0.3, 0.34, 0.75, 0, 1.45, -0.3, 0, 0, 0, 14);
  cyl(g, COL.greyDark, 0.44, 0.44, 0.1, 0, 1.87, -0.3, 0, 0, 0, 16);
  for (const s of [-1, 1]) { box(g, '#bdbfb9', 0.1, 0.55, 0.36, s * 0.36, 2.18, -0.3); cyl(g, COL.greyDark, 0.1, 0.1, 0.06, s * 0.43, 2.36, -0.3, 0, 0, Math.PI / 2, 10); }
  // the antenna, raised 35 degrees towards -Z about the yoke's axis
  const el = new THREE.Group(); el.position.set(0, 2.36, -0.3); el.rotation.x = -(Math.PI / 2 - 0.61); g.add(el);
  cyl(el, '#bdbfb9', 0.08, 0.08, 0.76, 0, 0, 0, 0, 0, Math.PI / 2, 10); // elevation shaft
  box(el, '#bdbfb9', 0.5, 0.28, 0.5, 0, 0.16, 0); // the hub mount
  const R = 1.3, F = 0.78, D = R * R / (4 * F), y0 = 0.32, rims = 18, pts = [];
  for (let i = 0; i <= rims; i++) { const r = (i / rims) * R; pts.push(new THREE.Vector2(r, r * r / (4 * F))); } // the reflecting face
  pts.push(new THREE.Vector2(R + 0.04, D - 0.01), new THREE.Vector2(R + 0.04, D - 0.07)); // the rolled rim
  for (let i = rims; i >= 0; i--) { const r = (i / rims) * R; pts.push(new THREE.Vector2(Math.max(r, 0.001), r * r / (4 * F) - 0.05)); } // the back skin
  const face = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), Object.assign(new THREE.MeshLambertMaterial({ color: '#d4d5d0', side: THREE.DoubleSide }), { userData: { lay: LAY.paint } }));
  face.position.y = y0; el.add(face);
  cyl(el, '#bdbfb9', 0.3, 0.22, 0.12, 0, y0 - 0.1, 0, 0, 0, 0, 14); // hub behind the vertex
  for (let k = 0; k < 8; k++) { // back ribs from the hub out to near the rim
    const a = (k / 8) * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a), r1 = 0.28, r2 = R - 0.08;
    rod(el, '#a9aba5', 0.025, V3(c * r1, y0 - 0.14, s2 * r1), V3(c * r2, y0 + r2 * r2 / (4 * F) - 0.08, s2 * r2), 4);
  }
  const focus = V3(0, y0 + F, 0);
  for (const a of [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 + 4.189]) rod(el, '#a9aba5', 0.022, V3(Math.cos(a) * (R - 0.05), y0 + D, Math.sin(a) * (R - 0.05)), focus.clone().add(V3(0, 0.06, 0)), 5);
  cyl(el, COL.greyDark, 0.05, 0.13, 0.22, 0, y0 + F - 0.05, 0, 0, 0, 0, 10); // feed horn, mouth to the dish
  box(el, COL.white, 0.12, 0.2, 0.12, 0, y0 + F + 0.15, 0); // the LNB / transceiver behind it
  return g;
}
// Surface-to-air launcher: a truck bed with four raised tubes.
export function sam() {
  const g = new THREE.Group();
  g.add(truckBody(undefined, undefined, undefined, false)); g.add(truckGlass()); g.userData.vehicle = true;
  for (const [x, z] of TRUCK.wheels) wheel(g, TRUCK.wheelR, 0.4, x, TRUCK.wheelR, z);
  const r = new THREE.Group(); r.position.set(0, 1.6, 2.4); r.rotation.x = 0.6; g.add(r);
  for (const x of [-0.75, -0.25, 0.25, 0.75]) { cyl(r, COL.olive, 0.24, 0.24, 4.6, x, 0.4, -2.0, Math.PI / 2, 0, 0, 10); cyl(r, COL.white, 0.02, 0.2, 0.5, x, 0.4, -4.5, -Math.PI / 2, 0, 0, 10); }
  box(r, COL.oliveDark, 2.2, 0.2, 0.3, 0, 0.1, -0.8); box(r, COL.oliveDark, 2.2, 0.2, 0.3, 0, 0.1, -3.2);
  return g;
}
export function generator() { // a silenced set on its skid: a hood with doors, louvres and a sloped end, the exhaust, the panel, lifting eyes
  const g = new THREE.Group(), O = COL.olive, D = COL.oliveDark, F = COL.greyDark;
  for (const z of [-0.45, 0.45]) box(g, F, 2.4, 0.14, 0.12, 0, 0.07, z); for (const x of [-1.05, 1.05]) box(g, F, 0.12, 0.1, 0.95, x, 0.09, 0); side(g, O, [[-1.05, 0.16], [-1.05, 1.02], [-0.85, 1.28], [1.05, 1.28], [1.05, 0.16]], 1.08, 0.03).rotation.y = -Math.PI / 2;
  for (const s of [-1, 1]) { for (const x of [-0.42, 0.34]) { box(g, D, 0.7, 0.86, 0.02, x, 0.68, s * 0.545); box(g, O, 0.66, 0.82, 0.02, x, 0.68, s * 0.551); box(g, F, 0.04, 0.14, 0.03, x + 0.27, 0.7, s * 0.567); for (let i = 0; i < 6; i++) box(g, D, 0.44, 0.025, 0.03, x - 0.05, 0.42 + i * 0.07, s * 0.565, s * 0.5); } box(g, F, 2.16, 0.05, 0.02, 0, 0.19, s * 0.55); }
  box(g, F, 0.02, 0.44, 0.66, 1.065, 0.9, 0); box(g, COL.black, 0.02, 0.16, 0.42, 1.077, 0.98, 0.03); for (const z of [-0.18, 0, 0.18]) cyl(g, COL.steel, 0.035, 0.035, 0.03, 1.08, 0.79, z, 0, 0, Math.PI / 2, 10); for (let i = 0; i < 8; i++) box(g, COL.black, 0.02, 0.03, 0.8, -1.065, 0.3 + i * 0.085, 0, 0, 0, 0.4);
  cyl(g, F, 0.05, 0.05, 0.42, -0.5, 1.46, -0.22, 0, 0, 0, 10); cyl(g, F, 0.09, 0.09, 0.05, -0.5, 1.3, -0.22, 0, 0, 0, 12); box(g, F, 0.13, 0.015, 0.13, -0.47, 1.69, -0.22, 0, 0, 0.5); for (const x of [-0.7, 0.9]) box(g, F, 0.05, 0.12, 0.16, x, 1.33, 0); return g;
}
// A base's power plant: a big trailer-mounted genset in a sound-proofed enclosure, 3.4 m long and 2 m high,
// with its exhaust stack, a fuel tank on the drawbar, the control panel door and a yellow warning plate.
// One per base, the one that feeds it (see bases.js powerPlant, campaign.js cutPower / blowGen).
export function powerGen() {
  const g = new THREE.Group(), O = '#59613f', OD = '#454b31';
  box(g, COL.greyDark, 3.5, 0.22, 1.7, 0, 0.3, 0); // the trailer bed
  for (const s of [-1, 1]) { cyl(g, COL.tire, 0.3, 0.3, 0.2, 0.45, 0.3, s * 0.88, Math.PI / 2); cyl(g, COL.tire, 0.3, 0.3, 0.2, -0.3, 0.3, s * 0.88, Math.PI / 2); }
  box(g, COL.greyDark, 0.9, 0.08, 0.08, 2.15, 0.32, 0); box(g, COL.black, 0.12, 0.1, 0.12, 2.6, 0.32, 0); // drawbar
  box(g, O, 3.3, 1.55, 1.55, 0, 1.2, 0); // the enclosure
  box(g, OD, 3.36, 0.08, 1.6, 0, 2.0, 0); box(g, OD, 3.36, 0.08, 1.6, 0, 0.44, 0); // its rails
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) box(g, COL.black, 0.9, 0.05, 0.02, -0.95, 0.75 + i * 0.13, s * 0.785); // louvres both sides
    box(g, OD, 1.0, 1.15, 0.02, 0.5, 1.2, s * 0.785); box(g, COL.steel, 0.04, 0.16, 0.03, 0.08, 1.2, s * 0.8); // service doors and handles
  }
  box(g, '#1f2326', 0.5, 0.42, 0.02, 0.5, 1.45, 0.8); box(g, '#3fae4a', 0.05, 0.05, 0.02, 0.38, 1.56, 0.812); box(g, '#c0392b', 0.05, 0.05, 0.02, 0.48, 1.56, 0.812); // control panel and lamps
  box(g, '#d8b12a', 0.34, 0.24, 0.02, 1.3, 1.5, 0.79); box(g, COL.black, 0.12, 0.12, 0.022, 1.3, 1.5, 0.8, 0, 0, Math.PI / 4); // warning plate
  cyl(g, COL.black, 0.09, 0.09, 1.1, -1.25, 2.55, -0.4); cyl(g, COL.black, 0.11, 0.11, 0.12, -1.25, 3.1, -0.4); // exhaust stack and rain cap
  box(g, OD, 0.7, 0.55, 1.2, 1.85, 0.7, 0); // fuel tank
  cyl(g, COL.black, 0.07, 0.07, 0.06, 1.85, 1.0, 0.3); // filler cap
  for (let i = 0; i < 3; i++) cyl(g, COL.black, 0.025, 0.025, 1.4, -1.68, 0.5, -0.5 + i * 0.1, 0, 0, Math.PI / 2); // cables off the back
  g.userData.gen = true;
  return g;
}
export function floodlight(h = 6) { // a steel post bolted to its footing, three lamps on yokes along the arm, the cable down to its box
  const g = new THREE.Group(), F = COL.greyDark, B = '#2a2c2e'; box(g, COL.concreteDark, 0.6, 0.3, 0.6, 0, 0.15, 0); box(g, F, 0.36, 0.03, 0.36, 0, 0.315, 0); for (const x of [-0.13, 0.13]) for (const z of [-0.13, 0.13]) cyl(g, COL.steel, 0.02, 0.02, 0.06, x, 0.35, z, 0, 0, 0, 6);
  cyl(g, F, 0.055, 0.095, h - 0.3, 0, h / 2 + 0.15, 0, 0, 0, 0, 12); box(g, F, 1.6, 0.07, 0.07, 0, h, 0); for (const s of [-1, 1]) box(g, F, 0.5, 0.035, 0.035, s * 0.2, h - 0.17, 0, 0, 0, s * 0.72); box(g, '#5f6a62', 0.2, 0.3, 0.12, 0, 1.4, 0.13); cyl(g, B, 0.012, 0.012, h - 1.6, 0.05, h / 2 + 0.75, 0.085, 0, 0, 0, 5);
  for (const x of [-0.56, 0, 0.56]) { box(g, F, 0.05, 0.12, 0.05, x, h + 0.08, 0); const k = new THREE.Group(); k.position.set(x, h + 0.28, -0.06); k.rotation.x = -0.42; g.add(k); for (const s of [-1, 1]) box(k, F, 0.02, 0.24, 0.04, s * 0.23, -0.04, 0.04); box(k, F, 0.46, 0.02, 0.04, 0, -0.16, 0.04);
    box(k, B, 0.42, 0.32, 0.09, 0, 0, 0.0); box(k, B, 0.3, 0.22, 0.09, 0, 0, 0.08); for (let i = 0; i < 5; i++) box(k, B, 0.02, 0.2, 0.05, -0.12 + i * 0.06, 0, 0.14); box(k, F, 0.44, 0.03, 0.07, 0, 0.165, -0.06); box(k, F, 0.44, 0.02, 0.03, 0, -0.16, -0.05); for (const s of [-1, 1]) box(k, F, 0.02, 0.32, 0.03, s * 0.215, 0, -0.05); box(k, COL.lamp, 0.38, 0.27, 0.02, 0, 0, -0.047); }
  return g;
}
export function sandbags(len, rows = 4) {
  const g = new THREE.Group(), n = Math.max(1, Math.round(len / 0.55));
  box(g, COL.sandDark, Math.max(0.2, len - 0.5), rows * 0.23 - 0.04, 0.2, 0, rows * 0.115, 0); // (the bags behind, where one would see between these)
  for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) {
    const x = -len / 2 + (i + 0.5 + (r % 2) * 0.5) * (len / n);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.33, 3, 9), paint((i * 7 + r * 3) % 4 ? COL.sand : COL.sandDark));
    m.rotation.z = Math.PI / 2; m.scale.z = 1.45; m.position.set(x, 0.13 + r * 0.23, ((i * 13 + r) % 3 - 1) * 0.02); g.add(m);
  }
  return g;
}
export function barrier() { // concrete jersey barrier, 2.4 m
  const g = new THREE.Group();
  side(g, COL.concrete, [[-0.3, 0], [-0.3, 0.12], [-0.14, 0.4], [-0.1, 0.9], [0.1, 0.9], [0.14, 0.4], [0.3, 0.12], [0.3, 0]], 2.4, 0.01);
  for (let k = -2; k <= 2; k += 2) box(g, COL.yellow, 0.35, 0.12, 0.3, k * 0.45, 0.72, 0);
  return g;
}
export function console3() { // field command desk: the two monitors' pictures are live, drawn by the campaign
  const g = new THREE.Group();
  box(g, COL.greyDark, 1.8, 0.08, 0.8, 0, 0.8, 0); for (const s of [-1, 1]) box(g, COL.black, 0.08, 0.8, 0.7, s * 0.85, 0.4, 0);
  for (const x of [-0.5, 0.15]) { box(g, COL.black, 0.6, 0.42, 0.06, x, 1.14, -0.2); box(g, COL.black, 0.08, 0.24, 0.06, x, 0.96, -0.26); box(g, COL.black, 0.24, 0.02, 0.16, x, 0.85, -0.26); }
  box(g, COL.black, 0.5, 0.03, 0.2, -0.3, 0.86, 0.12); box(g, COL.olive, 0.4, 0.5, 0.4, 0.65, 1.1, -0.1); cyl(g, COL.black, 0.01, 0.01, 0.8, 0.8, 1.6, -0.2, 0, 0, 0, 4);
  return g;
}
export function campTable() {
  const g = new THREE.Group();
  box(g, COL.wood, 1.9, 0.07, 0.8, 0, 0.75, 0); for (const s of [-1, 1]) { box(g, COL.woodDark, 0.08, 0.75, 0.7, s * 0.8, 0.37, 0); box(g, COL.wood, 1.9, 0.06, 0.28, 0, 0.45, s * 0.75); }
  box(g, COL.olive, 0.4, 0.2, 0.3, 0.4, 0.88, 0.1); box(g, '#d7d2bf', 0.5, 0.01, 0.4, -0.3, 0.79, 0);
  return g;
}
export function generatorLight() { const g = new THREE.Group(); g.add(generator()); const f = floodlight(5); f.position.set(0, 0, -0.9); g.add(f); return g; }
