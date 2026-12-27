// The assault boat: a 4.7 m inflatable with a hard bottom and an outboard, steered by its tiller. This file holds its model,
// the way it moves on the water, and the foam and spray it throws up.
import { shatter } from './debris.js';
import * as THREE from 'three';
import { HULL, lodded, withLods } from './lod.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { box, cyl, side } from './props.js';
import { noiseMap } from './surface.js';
import { sit } from './vehicle.js';
import { HALF } from './world.js';
import { clamp, damp, lerp } from './util.js';

const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

// ---------------- the model ----------------
// Its middle is at 0, 0, 0 on the waterline; forward is -z.
const R = 0.25, X = 0.72, Y = 0.23, FLOOR = 0.13, PIVOT = [0, 0.3, 1.86], GRIP = [0.1, 0.72, 1.2];
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const HALF_PATH = [[X, Y, 2.36], [X, Y, 1.7], [X, Y, 0.6], [X, Y + 0.01, -0.5], [X - 0.02, Y + 0.05, -1.25], [X - 0.16, Y + 0.13, -1.82], [X - 0.42, Y + 0.2, -2.16]];
const PATH = new THREE.CatmullRomCurve3([...HALF_PATH.map(([x, y, z]) => V(-x, y, z)), V(0, Y + 0.23, -2.26), ...HALF_PATH.slice().reverse().map(([x, y, z]) => V(x, y, z))], false, 'centripetal');
const fat = (u) => { const e = Math.min(u, 1 - u) / 0.05; return e < 1 ? R * (0.2 + 0.8 * Math.sqrt(1 - (1 - e) ** 2)) : R; }; // (the tails come to blunt cones)

const mats = new Map(), plain = (c) => { let m = mats.get(c); if (!m) mats.set(c, (m = new THREE.MeshLambertMaterial({ color: c }))); return m; }; // rubber and rope: no worn paint on them
// rings of points joined into a skin; tint(k, i): a shade of its own at each point
function skin(g, c, rings, tint, caps = false) {
  const n = rings[0].length, pos = [], idx = [], col = [];
  rings.forEach((r, k) => r.forEach((p, i) => { pos.push(p.x, p.y, p.z); const t = tint ? tint(k, i) : 1; col.push(t, t, t); }));
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  if (caps) for (const k of [0, rings.length - 1]) { const m = rings[k].reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(n), at = pos.length / 3; pos.push(m.x, m.y, m.z); col.push(1, 1, 1); for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; k ? idx.push(at, a, b) : idx.push(at, b, a); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); if (tint) geo.setAttribute('tint', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, plain(c)); g.add(m); return m;
}
// where on the big tube: how far along, and round from the top (more than nothing: towards the inside of the boat)
const on = (u, a, out = 0) => {
  const c = PATH.getPointAt(clamp(u, 0, 1)), t = PATH.getTangentAt(clamp(u, 0, 1)), r = V(0, 0, 0).crossVectors(t, UP).normalize(), up = V(0, 0, 0).crossVectors(r, t), q = fat(u) + out;
  return c.addScaledVector(up, Math.cos(a) * q).addScaledVector(r, Math.sin(a) * q);
};
// a rope or a pipe through some points
function rope(g, c, pts, r, n = 5, steps = pts.length * 3) {
  const cv = pts.length > 2 ? new THREE.CatmullRomCurve3(pts) : new THREE.LineCurve3(...pts), m = new THREE.Mesh(new THREE.TubeGeometry(cv, pts.length > 2 ? steps : 1, r, n), plain(c)); g.add(m); return m;
}
const C = { tube: '#565b5b', band: '#474b4b', cone: '#3b3e3e', strake: '#2b2d2d', line: '#a3a9a8', rope: '#b9b49c', deck: '#5b605f', rib: '#424645', hull: '#33383a', alloy: '#848b8d', cowl: '#4a4e50', cowl2: '#303335', trim: '#a4abad', leg: '#4c5153', rubber: '#1f2121', red: '#b53a24', bag: '#3b3f38', strap: '#6b6c55' };

export function hullGroup() {
  const g = new THREE.Group(), N = 76, turn = (n) => Array.from({ length: n }, (_, i) => i / n * Math.PI * 2);
  // the tube, in five chambers: the seams show, and the underside is darker where it is always wet
  const T = turn(16), rows = Array.from({ length: N + 1 }, (_, k) => k / N);
  skin(g, C.tube, rows.map((u) => T.map((a) => on(u, a))), (k, i) => (0.93 + 0.07 * Math.sin(Math.floor(k / N * 5.001) * 2.4)) * (0.82 + 0.18 * smooth(-0.8, 0.2, Math.cos(T[i]))), true);
  const band = (u, w, out, c) => skin(g, c, [-w, -w * 0.8, w * 0.8, w].map((d, k) => T.map((a) => on(u + d, a, k % 3 ? out : 0))));
  for (const u of [0.2, 0.36, 0.64, 0.8]) band(u, 0.0022, 0.004, C.band);
  for (const u of [0.05, 0.95]) band(u, 0.004, 0.007, C.cone);
  for (const u of [0.43, 0.57]) band(u, 0.0026, 0.009, C.cone); // straps over the bow
  // rubbing strakes outside, the lacing strip inside
  const strip = (c, a, w, out, u0 = 0.035) => { const S = Array.from({ length: 61 }, (_, k) => u0 + (1 - 2 * u0) * k / 60); skin(g, c, S.map((u) => [on(u, a - w), on(u, a - w * 0.7, out), on(u, a + w * 0.7, out), on(u, a + w)])); };
  strip(C.strake, -1.62, 0.13, 0.018); strip(C.line, -1.95, 0.05, 0.016); strip(C.strake, -2.2, 0.09, 0.016); strip(C.band, 0.42, 0.1, 0.006, 0.06);
  // the grab line: through a ring every half metre, hanging a little in between
  const rings = 17, L = []; for (let i = 0; i <= rings; i++) {
    const u = 0.075 + i / rings * 0.85; L.push(on(u, -0.72, 0.022)); if (i < rings) for (const k of [0.25, 0.5, 0.75]) L.push(on(u + k / rings * 0.85, -0.72 - 0.42 * Math.sin(k * Math.PI), 0.02));
    const p = on(u, -0.72, 0.001), q = on(u, -0.72, 0.014), pad = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.009, 9), plain(C.band)); pad.position.copy(p); pad.quaternion.setFromUnitVectors(UP, q.clone().sub(p).normalize()); g.add(pad);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 4, 8), plain(C.trim)); eye.position.copy(on(u, -0.72, 0.018)); eye.quaternion.setFromUnitVectors(V(0, 0, 1), PATH.getTangentAt(u)); g.add(eye);
  }
  rope(g, C.rope, L, 0.011, 5, L.length * 2);
  for (const u of [0.14, 0.27, 0.73, 0.86]) rope(g, C.rubber, [on(u - 0.013, 0.1, 0.004), on(u - 0.008, 0.1, 0.045), on(u + 0.008, 0.1, 0.045), on(u + 0.013, 0.1, 0.004)], 0.012, 6); // carrying handles
  for (const s of [-1, 1]) { const u = 0.5 + s * 0.035; rope(g, C.trim, [on(u - 0.006, -1.3, 0.002), on(u - 0.004, -1.3, 0.04), on(u + 0.004, -1.3, 0.04), on(u + 0.006, -1.3, 0.002)], 0.009, 5); } // towing rings
  for (const u of [0.11, 0.3, 0.7, 0.89]) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.014, 10), plain(C.cone)); v.position.copy(on(u, 0.95, 0.003)); v.quaternion.setFromUnitVectors(UP, on(u, 0.95, 0.1).sub(on(u, 0.95)).normalize()); g.add(v); } // valves

  // the hard bottom: a shallow V that sharpens and rises to the bow
  const H = []; for (let i = 0; i <= 14; i++) { const u = i / 14, z = 1.78 - u * 3.85, n = smooth(0.55, 1, u), w = lerp(0.6, 0.12, n ** 1.4), up = 0.32 * n * n; H.push([V(-w, 0.1 + up, z), V(-w, 0.0 + up, z), V(-w * 0.5, lerp(-0.1, -0.12, n) + up, z), V(0, -0.2 + up * 0.9, z), V(w * 0.5, lerp(-0.1, -0.12, n) + up, z), V(w, 0.0 + up, z), V(w, 0.1 + up, z), V(0, 0.1 + up, z)].reverse()); }
  skin(g, C.hull, H, null, true);
  // the deck: boards of black alloy with a grip on them, and stringers along the tubes
  const wide = (z) => (z > -1.05 ? 0.53 : lerp(0.53, 0.2, smooth(-1.05, -2.0, z)));
  for (let i = 0; i < 9; i++) { const z0 = 1.72 - i * 0.405, z1 = z0 - 0.393, y = FLOOR - 0.012 + 0.16 * smooth(-1.2, -2.1, (z0 + z1) / 2) ** 2; const a = wide(z0), b = wide(z1);
    skin(g, C.deck, [[V(-a, y, z0), V(-a, y - 0.03, z0), V(a, y - 0.03, z0), V(a, y, z0)].reverse(), [V(-b, y, z1), V(-b, y - 0.03, z1), V(b, y - 0.03, z1), V(b, y, z1)].reverse()], null, true);
    for (let k = 0; k < 5; k++) { const z = lerp(z0, z1, (k + 0.5) / 5); box(g, C.rib, wide(z) * 1.8, 0.005, 0.02, 0, y + 0.002, z); } }
  for (const s of [-1, 1]) box(g, C.alloy, 0.035, 0.05, 2.7, s * 0.5, FLOOR + 0.015, 0.36);
  // the transom, with the plate the engine hangs on
  box(g, C.deck, 1.0, 0.46, 0.05, 0, 0.3, 1.76); box(g, C.alloy, 0.4, 0.3, 0.012, 0, 0.4, 1.73); box(g, C.alloy, 1.0, 0.025, 0.06, 0, 0.53, 1.76); for (const s of [-1, 1]) { side(g, C.alloy, [[1.74, 0.15], [1.74, 0.45], [1.5, 0.15]], 0.025, 0, s * 0.4); for (const y of [0.3, 0.48]) cyl(g, C.trim, 0.012, 0.012, 0.02, s * 0.15, y, 1.722, Math.PI / 2, 0, 0, 6); }
  // fuel: two flat bladders strapped to the deck, their red taps, and the hose aft with its priming bulb
  for (const s of [-1, 1]) { const M = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), plain(C.bag)); M.scale.set(0.19, 0.085, 0.36); M.position.set(s * 0.2, FLOOR + 0.05, 0.02); g.add(M); for (const z of [-0.14, 0.18]) rope(g, C.strap, [V(s * 0.2 - 0.2, FLOOR, z), V(s * 0.2 - 0.12, FLOOR + 0.122, z), V(s * 0.2 + 0.12, FLOOR + 0.122, z), V(s * 0.2 + 0.2, FLOOR, z)], 0.012, 4); cyl(g, C.red, 0.026, 0.03, 0.045, s * 0.2, FLOOR + 0.14, 0.3, 0.3, 0, 0, 9); cyl(g, C.red, 0.013, 0.013, 0.08, s * 0.2, FLOOR + 0.165, 0.3, 0, 0, Math.PI / 2, 6); }
  rope(g, C.rubber, [V(0.2, FLOOR + 0.16, 0.32), V(0.1, FLOOR + 0.03, 0.55), V(-0.05, FLOOR + 0.02, 0.9), V(-0.12, FLOOR + 0.02, 1.4), V(-0.13, 0.36, 1.68), V(-0.11, 0.62, 1.74), V(-0.09, 0.66, 1.86)], 0.011, 5); rope(g, C.rubber, [V(-0.2, FLOOR + 0.16, 0.32), V(-0.14, FLOOR + 0.03, 0.5), V(0.02, FLOOR + 0.025, 0.72)], 0.011, 5);
  cyl(g, C.red, 0.024, 0.024, 0.09, -0.08, FLOOR + 0.03, 1.02, Math.PI / 2, 0, 0.1, 8);
  // kit lashed down in the bow: a waterproof bag, a coil of rope, and the boat's paddles along the sides
  { const M = [], B = 9; for (let i = 0; i <= B; i++) { const u = i / B, r = 0.17 * Math.min(1, 0.35 + 3.2 * Math.min(u, 1 - u)); M.push(Array.from({ length: 10 }, (_, j) => { const a = j / 10 * 6.2832; return V(-0.34 + u * 0.68, FLOOR + 0.2 + Math.cos(a) * r * 0.85 + 0.012 * Math.sin(u * 23 + a * 2), -1.42 + Math.sin(a) * r + 0.03 * Math.sin(u * 6)); })); } skin(g, C.bag, M, (k, i) => 0.9 + 0.18 * Math.sin(k * 2.1 + i * 1.3), true); }
  for (const x of [-0.17, 0.17]) rope(g, C.strap, Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI * 2; return V(x, FLOOR + 0.2 + Math.cos(a) * 0.15, -1.42 + Math.sin(a) * 0.178); }), 0.012, 4);
  for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.115 - i * 0.008, 0.013, 5, 16), plain(C.rope)); c.rotation.x = Math.PI / 2 + 0.05 * i; c.position.set(0.02 * (i % 2), FLOOR + 0.02 + i * 0.022, -0.92); g.add(c); }
  for (const s of [-1, 1]) { const x = s * 0.44, y = FLOOR + 0.075; rope(g, C.alloy, [V(x, y, 0.95), V(x, y + 0.02, -0.55)], 0.016, 7); side(g, C.cowl2, [[-0.5, y - 0.07], [-0.6, y - 0.09], [-0.95, y - 0.075], [-1.0, y], [-0.95, y + 0.1], [-0.6, y + 0.11], [-0.5, y + 0.09]], 0.016, 0.004, x); rope(g, C.rubber, [V(x, y, 0.95), V(x, y, 1.06)], 0.021, 7); for (const z of [0.6, -0.3]) box(g, C.strap, 0.045, 0.05, 0.03, x, y, z); }
  for (const s of [-1, 1]) for (const z of [0.72, -0.35]) rope(g, C.strap, [V(s * 0.12, FLOOR, z), V(s * 0.17, FLOOR + 0.085, z), V(s * 0.29, FLOOR + 0.085, z), V(s * 0.34, FLOOR, z)], 0.014, 4); // loops for their boots
  return g;
}

// The outboard, turning about its own pin (PIVOT): clamp, leg, propeller, a black cowl and the tiller that reaches in to the helmsman.
export function motorGroup() {
  const g = new THREE.Group(), [, py, pz] = PIVOT, at = (y) => y - py;
  for (const s of [-1, 1]) side(g, C.leg, [[-0.14, at(0.58)], [0.0, at(0.6)], [0.03, at(0.3)], [-0.04, at(0.24)], [-0.06, at(0.5)], [-0.14, at(0.5)]], 0.035, 0.005, s * 0.11);
  cyl(g, C.alloy, 0.03, 0.03, 0.3, 0, at(0.44), 0, 0, 0, 0, 10);
  // slices of a rounded box, [height, half width, front, back]
  const slab = (c, S, n = 20, e = 3.2) => skin(g, c, S.map(([y, w, z0, z1]) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.2832, q = (v) => Math.sign(v) * Math.abs(v) ** (2 / e); return V(q(Math.sin(a)) * w, at(y), (z0 + z1) / 2 + q(Math.cos(a)) * (z1 - z0) / 2); })), null, true);
  slab(C.leg, [[-0.52, 0.02, 0.06, 0.2], [-0.34, 0.03, 0.03, 0.25], [-0.2, 0.04, 0.02, 0.27], [0.15, 0.06, 0.02, 0.27], [0.45, 0.085, 0.01, 0.31], [0.6, 0.12, -0.03, 0.36]], 14, 2.4);
  slab(C.cowl2, [[0.585, 0.13, -0.08, 0.38], [0.61, 0.165, -0.13, 0.43], [0.69, 0.175, -0.145, 0.445]]);
  slab(C.trim, [[0.69, 0.177, -0.147, 0.447], [0.705, 0.177, -0.147, 0.447]]);
  slab(C.cowl, [[0.705, 0.174, -0.144, 0.444], [0.86, 0.17, -0.135, 0.44], [0.99, 0.158, -0.105, 0.425], [1.05, 0.135, -0.07, 0.39], [1.075, 0.09, -0.02, 0.32]]);
  for (const s of [-1, 1]) { box(g, C.trim, 0.004, 0.028, 0.3, s * 0.1735, at(0.83), 0.15, 0, 0, 0); box(g, C.cowl2, 0.006, 0.05, 0.12, s * 0.168, at(0.93), 0.33); } box(g, C.cowl2, 0.2, 0.035, 0.03, 0, at(1.0), 0.41); box(g, C.trim, 0.12, 0.05, 0.006, 0, at(0.86), -0.139);
  slab(C.leg, [[-0.215, 0.1, -0.02, 0.42], [-0.2, 0.1, -0.02, 0.42]], 14, 2.2); // the plate over the propeller
  { const S = [[-0.12, 0.012], [-0.08, 0.045], [0, 0.062], [0.16, 0.06], [0.25, 0.045]]; skin(g, C.leg, S.map(([z, r]) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.2832; return V(Math.sin(a) * r, at(-0.42) + Math.cos(a) * r, 0.08 + z); })).reverse(), null, true); }
  side(g, C.leg, [[0.06, at(-0.46)], [0.24, at(-0.46)], [0.22, at(-0.64)], [0.16, at(-0.62)]], 0.018, 0.004); // skeg
  cyl(g, C.alloy, 0.04, 0.03, 0.12, 0, at(-0.42), 0.39, Math.PI / 2, 0, 0, 10); for (let i = 0; i < 3; i++) { const b = new THREE.Group(); b.position.set(0, at(-0.42), 0.38); b.rotation.z = i * 2.0944; const m = box(b, C.alloy, 0.085, 0.13, 0.009, 0.01, 0.09, 0, 0, 0.55, 0.15); m.scale.x = 1; g.add(b); }
  // the tiller: an arm forward out of the cowl, a twist grip, the red stop cord
  const G = V(GRIP[0], GRIP[1] - py, GRIP[2] - pz); rope(g, C.leg, [V(0.05, at(0.63), -0.1), V(0.07, at(0.66), -0.26), V(0.09, G.y - 0.005, G.z + 0.13)], 0.024, 8); rope(g, C.rubber, [V(0.09, G.y - 0.004, G.z + 0.14), V(G.x, G.y, G.z - 0.07)], 0.021, 9); cyl(g, C.trim, 0.027, 0.027, 0.012, 0.0925, G.y - 0.004, G.z + 0.13, Math.PI / 2, 0, 0, 10);
  rope(g, C.red, [V(0.05, at(0.66), -0.14), V(0.13, at(0.58), -0.2), V(0.18, at(0.57), -0.32), V(0.15, at(0.64), -0.44), V(0.11, G.y + 0.02, G.z + 0.03)], 0.005, 4);
  return g;
}
let geos = null;
export function buildBoatMesh() {
  if (!geos) geos = [hullGroup(), motorGroup()].map((g) => withLods(bakeGeometry(g), HULL));
  const root = new THREE.Group(), body = new THREE.Group(), motor = new THREE.Group(); root.add(body); body.add(motor); motor.position.set(...PIVOT);
  [body, motor].forEach((to, i) => { const m = lodded(new THREE.Mesh(geos[i], vertexMat), 0.02); m.castShadow = m.receiveShadow = true; to.add(m); });
  const grip = new THREE.Object3D(); grip.position.set(GRIP[0], GRIP[1] - PIVOT[1], GRIP[2] - PIVOT[2]); motor.add(grip);
  const seat = (x, z, yaw) => { const o = new THREE.Group(); o.position.set(x, FLOOR + 0.03, z); o.rotation.y = yaw; body.add(o); return o; };
  return { root, body, motor, grip, cab: { seats: [seat(0.68, 1.12, 0.3), seat(-0.68, -0.25, -0.3)] } }; // the helmsman on the right by the engine, the other man further forward on the left
}

// ---------------- foam and spray ----------------
const ROWS = 60, ACROSS = 5, STEP = 0.75, LAST = 6.5, DROPS = 260;
export class Wake {
  constructor(scene, world) {
    this.world = world; this.rows = Array.from({ length: ROWS }, () => ({ x: 0, z: 0, nx: 1, nz: 0, t: -99, k: 0 })); this.time = 0; this.lastK = -99; this.y = 0;
    const g = (this.geo = new THREE.BufferGeometry()), n = ROWS * ACROSS, idx = [], at = (name, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.pos = at('position', 3); this.way = at('way', 4); const sd = new Float32Array(n);
    for (let k = 0; k < ROWS; k++) for (let i = 0; i < ACROSS; i++) { sd[k * ACROSS + i] = i / (ACROSS - 1) * 2 - 1; if (k < ROWS - 1 && i < ACROSS - 1) { const a = k * ACROSS + i; idx.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS); } }
    g.setAttribute('sd', new THREE.BufferAttribute(sd, 1)); g.setIndex(idx);
    this.u = { uNoise: { value: noiseMap }, uTime: { value: 0 }, uLight: { value: 1 }, uNear: { value: 50 }, uFar: { value: 200 }, uPx: { value: 400 } };
    this.trail = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 way; attribute float sd; uniform float uTime, uNear, uFar; varying vec3 vP; varying float vS, vA, vK;
        void main() { // way: across it, when it was made, how strong
          float age = uTime - way.z, w = 0.95 + min(age, 6.0) * 0.95 * way.w; vec3 p = position + vec3(way.x, 0.0, way.y) * sd * w;
          vec4 v = viewMatrix * vec4(p, 1.0); vP = vec3(p.xz, age); vS = sd; vA = age / ${LAST.toFixed(1)}; vK = way.w * (1.0 - smoothstep(uNear, uFar, length(v.xyz))); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uLight; varying vec3 vP; varying float vS, vA, vK;
        void main() {
          if (vA >= 1.0 || vK < 0.01) discard;
          float a = texture2D(uNoise, vP.xy * 0.13 + vec2(0.0, uTime * 0.012)).r, b = texture2D(uNoise, vP.yx * 0.41 - uTime * 0.02).r, c = texture2D(uNoise, vP.xy * 1.15 + uTime * 0.03).r, n = a * 0.42 + b * 0.42 + c * 0.32, s = abs(vS) + (b - 0.5) * 0.22;
          float mid = 1.0 - smoothstep(0.1, 0.72, s), edge = smoothstep(0.48, 0.8, s) * (1.0 - smoothstep(0.84, 1.0, s));
          float cover = mid * (0.88 - vA * 0.62) + edge * (0.8 - vA * 0.75), f = smoothstep(1.0 - cover * 0.72, 1.22 - cover * 0.5, n + 0.2);
          float fade = (1.0 - vA) * (1.0 - vA * 0.4); gl_FragColor = vec4(vec3(0.80, 0.86, 0.88) * (0.62 + 0.5 * c) * uLight, f * fade * vK * 0.86);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.drops = Array.from({ length: DROPS }, () => ({ p: V(0, -99, 0), v: V(0, 0, 0), t: 1, max: 1, s: 0.1, a: 0.5 })); this.di = 0;
    const dg = new THREE.BufferGeometry(); this.dp = new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3); this.dw = new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3); for (const a of [this.dp, this.dw]) a.setUsage(THREE.DynamicDrawUsage); dg.setAttribute('position', this.dp); dg.setAttribute('way', this.dw);
    this.spray = new THREE.Points(dg, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 way; uniform float uPx; varying float vA, vR; void main() { vec4 v = viewMatrix * vec4(position, 1.0); vA = way.y * smoothstep(0.4, 1.6, -v.z); vR = way.z; gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * way.x / max(-v.z, 0.1), 1.0, 90.0); }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uLight; varying float vA, vR;
        void main() { vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0, n = texture2D(uNoise, gl_PointCoord * 0.16 + vR).r, a = (1.0 - smoothstep(0.25, 1.0, r + (n - 0.5) * 0.9)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.84, 0.89, 0.91) * uLight, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    for (const [m, o] of [[this.trail, 26], [this.spray, 61]]) { m.frustumCulled = false; m.visible = false; m.renderOrder = o; scene.add(m); }
  }
  // mostly fine drops, and here and there a breath of mist
  drop(x, y, z, vx, vy, vz, size, life) { const d = this.drops[this.di++ % DROPS]; d.p.set(x, y, z); d.v.set(vx, vy, vz); d.t = 0; const mist = Math.random() < 0.22; d.max = life * (mist ? 1.15 : 1); d.s = size * (mist ? 1.7 : 0.13 + Math.random() * 0.22); d.a = mist ? 0.17 : 0.75; if (mist) d.v.multiplyScalar(0.7); }
  // b: the boat that is making it, if there is one (k: how hard it is going, 0 to 1)
  update(dt, g, b, k) {
    this.time += dt; if (b && k > 0.02) this.lastK = this.time;
    const live = this.time - this.lastK < LAST && !(g.player && g.player.under); this.trail.visible = this.spray.visible = live; if (!live) { if (this.time - this.lastK >= LAST) for (const r of this.rows) r.t = -99; return; }
    const F = g.scene.fog, u = this.u; u.uTime.value = this.time; u.uLight.value = Math.max(0.05, this.world.skyUniforms.uLight.value) * 0.95; u.uNear.value = F.near + (F.far - F.near) * 0.2; u.uFar.value = F.far; u.uPx.value = g.renderer.domElement.height * 0.6;
    const T = this.rows;
    if (b) { // its newest end is under the bow
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), x = b.pos.x + fx * 1.35, z = b.pos.z + fz * 1.35, far = Math.hypot(x - T[1].x, z - T[1].z);
      if (far > 12) for (const r of T) { r.x = x; r.z = z; r.t = -99; r.k = 0; }
      else if (far > STEP) { const r = T.pop(); T.splice(1, 0, r); Object.assign(r, T[0]); }
      Object.assign(T[0], { x, z, nx: -fz, nz: fx, t: this.time, k }); this.y = b.level;
    }
    const P = this.pos.array, W = this.way.array; for (let i = 0, a = 0; i < ROWS; i++) { const r = T[i]; for (let j = 0; j < ACROSS; j++, a++) { P[a * 3] = r.x; P[a * 3 + 1] = this.y + 0.025; P[a * 3 + 2] = r.z; W[a * 4] = r.nx; W[a * 4 + 1] = r.nz; W[a * 4 + 2] = r.t; W[a * 4 + 3] = r.k; } }
    this.pos.needsUpdate = this.way.needsUpdate = true;
    const A = this.dp.array, B = this.dw.array; for (let i = 0; i < DROPS; i++) {
      const d = this.drops[i]; if (d.t < d.max) { d.t += dt; d.v.y -= 9.8 * dt; const q = Math.exp(-1.6 * dt); d.v.x *= q; d.v.z *= q; d.p.addScaledVector(d.v, dt); if (d.p.y < this.y) d.t = d.max; }
      const e = clamp(d.t / d.max, 0, 1); A[i * 3] = d.p.x; A[i * 3 + 1] = e < 1 ? d.p.y : -99; A[i * 3 + 2] = d.p.z; B[i * 3] = d.s * (d.a < 0.3 ? 0.6 + e * 1.6 : 1 - e * 0.35); B[i * 3 + 1] = e < 1 ? d.a * (1 - e * e) : 0; B[i * 3 + 2] = i * 0.137;
    }
    this.dp.needsUpdate = this.dw.needsUpdate = true;
  }
}

// ---------------- on the water ----------------
const TOP = 15.5, BOOST = 20, EDGE = 950, DRAFT = 0.42; // m/s (56 and 72 km/h); how far out; the least water it floats in
const _round = new THREE.Quaternion(), _end = { pos: V(0, 0, 0), radius: 0.85, height: 0.9 }, _g = V(0, 0, 0);
export const swell = (x, z, t) => 0.05 * Math.sin(0.36 * x + 0.17 * z + 1.5 * t) + 0.035 * Math.sin(-0.21 * x + 0.52 * z + 1.9 * t);

// Is there water for it here, all the way round?
export function floats(W, x, z, yaw) {
  const level = W.waterLevel(x, z); if (level === -Infinity) return false; const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  for (const [a, b, d] of [[0, 0, 0.7], [2.3, 0, 0.45], [-2, 0, 0.75], [0, 1, 0.5], [0, -1, 0.5]]) { const px = x + fx * a - fz * b, pz = z + fz * a + fx * b; if (W.waterLevel(px, pz) !== level || level - W.heightAt(px, pz) < d) return false; }
  return true;
}

export class Boat {
  constructor(game, x, z, yaw) {
    this.game = game; this.name = 'Assault boat'; this.boat = true; this.enterR = 3.6;
    this.level = game.world.waterLevel(x, z); this.pos = V(x, this.level, z); this.vel = V(0, 0, 0); this.yaw = yaw; this.speed = 0; this.steer = 0; this.onGround = true; this.rider = null;
    this.radius = 1; this.height = 1; this.gas = 0; this.turn = 0; this.lift = 0; this.liftV = 0; this.pitch = 0; this.roll = 0; this.push = 0; this.run = 0; this.slamT = 0; this.squat = 0; this.dead = false; this.home = { x, z, yaw };
    this.mesh = buildBoatMesh(); game.scene.add(this.mesh.root); this.pose(0.016);
  }
  dispose() { this.mesh.root.removeFromParent(); }
  // Blown out of the water by a mine: in pieces, and whoever was aboard is dead before he knows it.
  wreck(from) {
    if (this.dead) return; const g = this.game, pl = g.player, m = this.mesh; this.dead = true; this.deadAt = g.time;
    shatter(m.root, _g.copy(from || this.pos).setY(this.level + 0.2), { keep: 0, pieces: 40, force: 1.8 }); m.root.visible = false; this.vel.set(0, 0, 0); this.speed = this.gas = this.turn = this.steer = 0;
    if (pl.ride === this) { pl.dismount(); pl.takeRaw(9999, 'blast'); }
    if (this.manned) { for (const m of this.patrol.men) if (m.alive) m.takeDamage(9999, pl, false, this.pos.clone(), 'blast'); if (this.manned) this.patrol.lost(); }
  }
  // The helicopter's guns: a burst of them that finds the boat and it goes up, petrol and all.
  strike(p) {
    if (this.dead || this.game.player.ride === this || Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 2.2 || Math.abs(p.y - this.level) > 1.6 || (this.holes = (this.holes || 0) + 1) < 12) return;
    this.holes = 0; this.wreck(p); this.game.campaign.explode(this.pos.clone().setY(this.level + 0.5), 6, 200);
  }
  // Another one is moored where it lay, once he is well away and some time has gone by.
  renew() {
    const g = this.game, h = this.home, p = g.player.pos; if (g.time - this.deadAt < 45 || !g.player.alive || Math.hypot(p.x - h.x, p.z - h.z) < 130) return;
    this.dead = false; this.pos.set(h.x, this.level, h.z); this.yaw = h.yaw; this.lift = this.liftV = this.pitch = this.roll = 0; this.pose(0.016);
  }
  // his place on the tube, and where the grip of the tiller is from there
  seatRider(model, s, i = 0) { const m = this.mesh; sit(m.cab.seats[i], model); if (s.psi) model.root.quaternion.multiply(_round.setFromAxisAngle(UP, s.psi)); if (i) return; m.grip.getWorldPosition(_g); s.tiller = (s.tiller || V(0, 0, 0)).copy(m.cab.seats[0].worldToLocal(_g)); }
  // Left to itself it drifts to a stop and rides the swell; whoever swims against it is kept outside the tubes.
  idle(dt) {
    if (this.patrol && (this.manned || this.dead)) return; // (seapatrol.js)
    if (this.dead) { this.renew(); return; }
    const g = this.game, c = g.camera.position, d2 = (this.pos.x - c.x) ** 2 + (this.pos.z - c.z) ** 2; this.mesh.root.visible = d2 < Math.min(450, g.scene.fog.far) ** 2 && !(g.player.under && d2 > 900);
    if (Math.hypot(this.vel.x, this.vel.z) > 0.03 || Math.abs(this.turn) > 0.01) { this.move(dt, 0, 0, false, false); if (this.dead) return; } else this.vel.set(0, 0, 0);
    if (this.mesh.root.visible) this.pose(dt);
    if (d2 < 900) this.fend();
  }
  fend() {
    const g = this.game; for (const a of [g.player, g.mate]) if (a && !a.riding && !a.seat && Math.abs(a.pos.y + 0.6 - this.level) < 1.1) {
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), dx = a.pos.x - this.pos.x, dz = a.pos.z - this.pos.z, al = clamp(dx * fx + dz * fz, -1.4, 1.35), ox = dx - fx * al, oz = dz - fz * al, d = Math.hypot(ox, oz) || 0.01, need = 1.28; if (d < need) { a.pos.x += ox / d * (need - d); a.pos.z += oz / d * (need - d); }
    }
  }
  update(dt, input) {
    const k = (c) => !!input && input.down(c), f = (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0), s = (k('KeyA') ? 1 : 0) - (k('KeyD') ? 1 : 0);
    this.move(dt, f, s, k('ShiftLeft') && f > 0, k('Space')); if (this.dead) return; this.mesh.root.visible = true; this.pose(dt);
    const p = clamp(Math.abs(this.speed) / 10, 0, 1); this.game.wake.update(dt, this.game, this, Math.max(smooth(1.2, 7, Math.abs(this.speed)), 0.3 * Math.abs(this.gas)) * (0.75 + 0.25 * p)); this.foam = true; this.throwSpray(dt);
  }
  // The engine pushes along the way it points; the water takes speed off it, much faster sideways than along its keel, so
  // that it slides wide in a turn, carries its way when the throttle is let go, and climbs over its own bow wave to plane.
  move(dt, f, s, boost, brake) {
    if (!(dt > 0)) return; // (two pictures in the same instant)
    const g = this.game, W = g.world, P = g.physics, n = clamp(Math.ceil(dt / 0.017), 1, 4), h = dt / n, v0 = this.speed, mines = g.mines ? g.mines.near(this.pos.x, this.pos.z, 7) : []; let bump = 0;
    this.gas = damp(this.gas, f, f ? 2.4 : 4, dt); this.steer = damp(this.steer, s, 5, dt);
    for (let i = 0; i < n; i++) {
      let fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), v = this.vel.x * fx + this.vel.z * fz; const a = Math.abs(v);
      const want = this.steer * (Math.sign(v + 0.3) * smooth(0, 5, a) * 0.98 / (1 + a / 34) + 0.45 * Math.max(0, this.gas) * (1 - smooth(1, 6, a))); // (the propeller's wash turns it on the spot)
      this.turn = damp(this.turn, want, 3, h); this.yaw += this.turn * h; fx = -Math.sin(this.yaw); fz = -Math.cos(this.yaw); v = this.vel.x * fx + this.vel.z * fz; let u = this.vel.x * -fz + this.vel.z * fx;
      const A = boost ? 6.4 : 5.1, top = boost ? BOOST : TOP; let pull = this.gas > 0 ? A * this.gas : 2.6 * this.gas; if (brake) pull = -clamp(v * 2, -5.5, 5.5);
      const drag = 0.18 * Math.abs(v) + (A - 0.18 * top) / (top * top) * v * v * (v < 0 ? 9 : 1) + Math.abs(this.turn * v) * 0.1;
      v += (pull - Math.sign(v) * Math.min(Math.abs(v) / h, drag)) * h; u *= Math.exp(-(1.3 + 0.13 * Math.abs(v)) * h);
      // its bow on the sand: it drags, and stops where there is too little water under the middle
      const bx = this.pos.x + fx * 2.1, bz = this.pos.z + fz * 2.1, bow = W.heightAt(bx, bz) - this.level; if (bow > -0.1 && v > 0) v -= Math.min(v, 9 * h);
      this.vel.set(fx * v - fz * u, 0, fz * v + fx * u); const x0 = this.pos.x, z0 = this.pos.z, hs = Math.hypot(this.vel.x, this.vel.z);
      let x = clamp(x0 + this.vel.x * h, -EDGE, EDGE), z = clamp(z0 + this.vel.z * h, -EDGE, EDGE);
      if (hs > 0.15) for (const m of mines) if ([-1.35, 0, 1.3].some((k) => Math.hypot(x + fx * k - m.x, z + fz * k - m.z) < 1.47)) { g.mines.blow(m, this); return; } // (however gently)
      for (const k of [-1.35, 0, 1.3]) { const q = _end.pos.set(x + fx * k, this.level - 0.15, z + fz * k); P.resolveH(_end); x = q.x - fx * k; z = q.z - fz * k; }
      const depth = (px, pz) => (W.waterLevel(px, pz) === this.level ? this.level - W.heightAt(px, pz) : -9);
      for (const [k, need] of [[0, DRAFT], [2.1, -0.32], [-1.7, 0.5]]) { const d = depth(x + fx * k, z + fz * k); if (d < need && d < depth(x0 + fx * k, z0 + fz * k)) { x = x0; z = z0; break; } } // (it can always go back the way it came)
      if (hs > 0.4) { const got = ((x - x0) * this.vel.x + (z - z0) * this.vel.z) / (hs * h); if (got < hs * 0.5) { bump = Math.max(bump, hs - got); const q = Math.max(0, got / hs) * 0.3; this.vel.multiplyScalar(q); this.turn *= 0.6; } }
      this.pos.x = x; this.pos.z = z; this.speed = this.vel.x * fx + this.vel.z * fz;
    }
    this.run += Math.abs(this.speed) * dt; this.push = damp(this.push, dt > 0 ? clamp((this.speed - v0) / dt, -8, 8) : 0, 5, dt);
    if (bump > 3.5) { g.audio.bump(this.pos, bump); if (this.rider && this.rider.isPlayer) this.rider.shakeT = Math.min(0.35, bump * 0.02); }
  }
  // How it sits: bow up while it gathers way, flatter once it planes, leaning into a turn, skipping over the chop at speed.
  pose(dt) {
    const g = this.game, W = g.world, t = g.time || 0, m = this.mesh, { x, z } = this.pos, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), v = this.speed, a = Math.abs(v), h = Math.min(dt, 0.04);
    const F = swell(x + fx * 1.8, z + fz * 1.8, t), B = swell(x - fx * 1.6, z - fz * 1.6, t), S = swell(x - fz * 0.8, z + fx * 0.8, t) - swell(x + fz * 0.8, z - fx * 0.8, t);
    const fast = smooth(7, 14, a), q = this.run, chop = fast * (Math.sin(q * 0.83) * 0.6 + Math.sin(q * 0.37 + 1) * 0.7) * (0.5 + 0.5 * Math.sin(q * 0.061)), goal = (F + B) / 2 + 0.1 * fast + 0.1 * chop;
    this.liftV += ((goal - this.lift) * 46 - this.liftV * 6) * h; this.lift += this.liftV * h;
    const bow = W.heightAt(x + fx * 2, z + fz * 2) - this.level + 0.12, hump = Math.exp(-(((a - 5) / 3) ** 2)), pitch = (v > 0 ? 0.13 * hump : 0) + 0.045 * fast + 0.012 * this.push + (F - B) / 3.4 + 0.035 * fast * Math.sin(q * 0.83 + 1.1) + Math.atan(Math.max(0, bow) / 2.2);
    this.pitch = damp(this.pitch, pitch, 5, dt); this.roll = damp(this.roll, clamp(this.turn * v * 0.026, -0.3, 0.3) - S * 0.5 + 0.02 * chop, 5, dt);
    const low = FLOOR - 0.03 - Math.abs(Math.sin(this.roll)) * 0.5 - Math.max(Math.sin(this.pitch) * 1.75, -Math.sin(this.pitch) * 1.6), y = Math.max(this.lift, 0.035 - low); // (the sea never comes up through the deck: it pivots on its stern)
    this.pos.y = this.level + clamp(this.lift, -0.1, 0.3);
    m.root.position.set(x, this.level + y, z); m.root.rotation.set(0, this.yaw, 0); m.body.rotation.set(this.pitch, 0, this.roll); m.motor.rotation.y = -this.steer * 0.36;
    // coming down off a wave: a slap, and water thrown out from under the bow
    if (this.rider && fast > 0.4 && this.liftV < -0.33 && t - this.slamT > 0.55) { this.slamT = t; this.slam = 1; g.audio.wade(null); }
  }
  throwSpray(dt, K = this.game.wake) {
    const v = Math.abs(this.speed), fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx, y = this.level, R = Math.random, vx = this.vel.x, vz = this.vel.z;
    this.jet = (this.jet || 0) + dt * (v > 2.5 ? 12 + v * 13 : 0) + (this.slam ? 34 : 0); this.slam = 0; let n = Math.min(44, this.jet | 0); this.jet -= n; if (this.jet > 1) this.jet = 0;
    while (n-- > 0) {
      if (R() < 0.68) { // sheets thrown out from both sides of the bow, more on the outside of a turn
        const s = R() < 0.5 + clamp(this.turn * 0.4, -0.35, 0.35) ? 1 : -1, al = 1.5 - R() * 1.7, out = (1.1 + v * 0.13) * (0.6 + R() * 0.7);
        K.drop(this.pos.x + fx * al + rx * s * 0.86, y + 0.06, this.pos.z + fz * al + rz * s * 0.86, vx * 0.45 + rx * s * out, 0.7 + v * 0.1 * (0.5 + R() * 0.8), vz * 0.45 + rz * s * out, 0.1 + R() * 0.12 + v * 0.006, 0.4 + R() * 0.4);
      } else K.drop(this.pos.x - fx * 2.45 + rx * (R() - 0.5) * 0.3, y + 0.03, this.pos.z - fz * 2.45 + rz * (R() - 0.5) * 0.3, vx * 0.35 + (R() - 0.5) * 0.9, 1.0 + v * 0.11 * (0.4 + R()), vz * 0.35 + (R() - 0.5) * 0.9, 0.13 + R() * 0.14 + v * 0.007, 0.45 + R() * 0.45); // and up behind the propeller
    }
  }
}
