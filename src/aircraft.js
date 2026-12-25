// The aircraft that stand about on Corvane's air base (airbase.js), and what keeps them flying: a twin-engined fighter, a
// ground-attack jet, a two-engined transport, a big transport helicopter, the anti-aircraft gun, the search radar on its truck
// and the carts of the flight line. Each faces -z and stands on y = 0; userData.boxes is what a man bumps into:
// [x, z, width, height, length, how far off the ground it starts].
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import * as P from './props.js';
import { add, line, loft } from './portparts.js';

const { COL } = P, N = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), grp = () => new THREE.Group();
const C = { air: '#8b9499', land: '#7c8063', cargo: '#868d86', radome: '#565d61', dark: '#26292b', metal: '#7a7470', burnt: '#4b423d', glass: '#1d2c34', red: '#a5302a', gear: '#b9bdbb', bomb: '#5b6248', missile: '#c9cdcb', prop: '#2c2f30', tip: '#c79a2c' };
P.made({ paint: Object.values(C) });

// ---- shapes ----
// a body through a few cross-sections [z, half width, half height, middle, squareness], with rings enough between them for its paint
function hull(keys, step = 0.4, seg = 28) {
  const out = [], n = keys.length;
  for (let i = 0; i < n - 1; i++) {
    const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[Math.min(n - 1, i + 2)], m = Math.max(1, Math.ceil((c[0] - b[0]) / step));
    for (let k = 0; k < m; k++) { // (through every key, never past the two it lies between)
      const t = k / m; out.push(b.map((v, q) => { if (!q) return b[0] + (c[0] - b[0]) * t; const s0 = (c[q] - a[q]) / 2, s1 = (d[q] - v) / 2, t2 = t * t, t3 = t2 * t, h = (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * s0 + (3 * t2 - 2 * t3) * c[q] + (t3 - t2) * s1, lo = Math.min(v, c[q]), hi = Math.max(v, c[q]); return Math.min(hi, Math.max(lo, h)); }));
    }
  }
  out.push(keys[n - 1]); return loft(out, seg);
}
// a wing, a tailplane or a fin: a: at the root, b: at the tip, each [x, y, leading edge, trailing edge, thickness]
function wing(a, b, parts = 6) {
  const prof = [[0, 0], [0.12, 0.8], [0.38, 1], [0.72, 0.62], [1, 0.06], [1, -0.06], [0.72, -0.5], [0.38, -0.8], [0.12, -0.66]], up = V(-(b[1] - a[1]), b[0] - a[0], 0).normalize(), R = [], T = [];
  for (let k = 0; k <= parts; k++) { const s = k / parts, q = a.map((v, i) => v + (b[i] - v) * s); R.push(prof.map(([c, h]) => [q[0] + up.x * h * q[4] / 2, q[1] + up.y * h * q[4] / 2, q[2] + (q[3] - q[2]) * c])); }
  const tri = (p, q, r) => T.push(...p, ...q, ...r), n = prof.length;
  for (let k = 0; k < parts; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(R[k][i], R[k + 1][i], R[k][j]); tri(R[k][j], R[k + 1][i], R[k + 1][j]); }
  for (const [r, f] of [[R[0], 1], [R[parts], 0]]) for (let i = 1; i < n - 1; i++) if (f) tri(r[0], r[i], r[i + 1]); else tri(r[0], r[i + 1], r[i]);
  let vol = 0; for (let i = 0; i < T.length; i += 9) vol += T[i] * (T[i + 4] * T[i + 8] - T[i + 5] * T[i + 7]) + T[i + 1] * (T[i + 5] * T[i + 6] - T[i + 3] * T[i + 8]) + T[i + 2] * (T[i + 3] * T[i + 7] - T[i + 4] * T[i + 6]);
  if (vol < 0) for (let i = 0; i < T.length; i += 9) for (let k = 3; k < 6; k++) { const t = T[i + k]; T[i + k] = T[i + k + 3]; T[i + k + 3] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); g.computeVertexNormals(); return toCreasedNormals(g, 0.7);
}
// its paint: two or three shades in broad patches over the top, pale from below, and streaked with soot and oil further aft
const hash = (x, z) => Math.sin(x * 1.31 + Math.sin(z * 0.83) * 1.7) + Math.sin(z * 0.97 + Math.cos(x * 0.71 + 2) * 1.9);
function camo(g, shades, under, belly = 1.7, sooty = 99) {
  const p = g.attributes.position, n = g.attributes.normal, t = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = hash(x + y * 0.5, z), s = n.getY(i) < -0.35 && y < belly + 0.4 ? under : shades[h > 0.75 ? 0 : h > -0.6 ? 1 : shades.length - 1], d = 1 - 0.34 * Math.min(1, Math.max(0, (z - sooty) / 3)) - 0.05 * (0.5 + 0.5 * Math.sin(z * 5.1 + x * 3));
    for (let k = 0; k < 3; k++) t[i * 3 + k] = s[k] * d;
  }
  g.setAttribute('tint', new THREE.BufferAttribute(t, 3)); return g;
}
const GREY = [[0.72, 0.77, 0.82], [0.95, 0.98, 1.0], [0.6, 0.66, 0.73]], PALE = [1.12, 1.14, 1.14], EARTH = [[0.62, 0.68, 0.5], [1.15, 1.05, 0.82], [0.8, 0.7, 0.52]], SKY = [1.2, 1.32, 1.5];

const bar = (g, c, r, a, b, seg = 8) => { const p = V(...a), d = V(...b).sub(p), m = add(g, new THREE.CylinderGeometry(r, r, d.length(), seg), c); m.position.copy(p).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m; };
function leg(g, x, z, top, r, w, two = 0, lean = 0) { // an undercarriage leg: its strut, a drag brace, the torque link, wheels, its door
  bar(g, C.gear, 0.07, [x + lean, top, z], [x, r, z], 10); bar(g, C.gear, 0.035, [x + lean, top, z - 0.75], [x, r + 0.35, z], 6); P.box(g, C.gear, 0.05, 0.26, 0.16, x, r + 0.22, z + 0.12, 0.3);
  for (const s of two ? [-1, 1] : [lean ? -Math.sign(lean) || 1 : 0]) P.wheel(g, r, w, x + s * (two ? two : lean ? w * 0.75 : 0), r, z);
  bar(g, C.gear, 0.045, [x - (two || w * 0.75), r, z], [x + (two || w * 0.75), r, z], 8);
}
// a covered intake or exhaust, a red cover with its streamer
const cover = (g, x, y, z, w, h) => { P.box(g, C.red, w, h, 0.05, x, y, z); P.box(g, C.red, 0.05, 0.5, 0.012, x + w * 0.2, y - h / 2 - 0.22, z - 0.02); };
const missile = (g, x, y, z, l = 2.9, r = 0.085) => { P.cyl(g, C.missile, r, r, l, x, y, z, N / 2, 0, 0, 10); const n = new THREE.ConeGeometry(r, 0.32, 10); add(g, n, C.dark, x, y, z - l / 2 - 0.16, -N / 2); for (const [dz, s] of [[-l * 0.32, 0.2], [l * 0.42, 0.28]]) for (const a of [0, N / 2]) P.box(g, C.missile, s * 2 + r * 2, 0.014, 0.24, x, y, z + dz, 0, 0, a + N / 4); };
const bomb = (g, x, y, z, r = 0.17) => { add(g, loft([[-1.05, 0.01, 0.01, 0, 2], [-0.9, r * 0.5, r * 0.5, 0, 2], [-0.55, r, r, 0, 2], [0.25, r, r, 0, 2], [0.8, r * 0.42, r * 0.42, 0, 2], [1.0, r * 0.3, r * 0.3, 0, 2]], 12), C.bomb, x, y, z); for (const a of [N / 4, -N / 4]) P.box(g, C.bomb, r * 2.6, 0.015, 0.34, x, y, z + 0.86, 0, 0, a); P.cyl(g, C.tip, r * 0.98, r * 0.98, 0.05, x, y, z - 0.44, N / 2, 0, 0, 12); };
const pod = (g, x, y, z, r = 0.2, l = 1.7) => { P.cyl(g, C.bomb, r, r, l, x, y, z, N / 2, 0, 0, 14); add(g, new THREE.SphereGeometry(r, 12, 6), C.bomb, x, y, z + l / 2); for (let i = 0; i < 7; i++) { const a = i * N / 3; P.cyl(g, C.dark, 0.045, 0.045, 0.03, x + (i < 6 ? Math.cos(a) * r * 0.6 : 0), y + (i < 6 ? Math.sin(a) * r * 0.6 : 0), z - l / 2 - 0.005, N / 2, 0, 0, 8); } };
const pylon = (g, x, y, z, h = 0.34, l = 1.3) => P.side(g, C.radome, [[z - l / 2, y], [z - l / 2 + 0.3, y - h], [z + l / 2 - 0.1, y - h], [z + l / 2, y]], 0.09, 0.015, x);
const chock = (g, x, z) => { for (const s of [-1, 1]) P.box(g, C.tip, 0.3, 0.14, 0.14, x, 0.07, z + s * 0.46); };

// ---- cockpits ----
// The glass: clear when looked straight through, a greenish grey that takes the sky where it curves away.
let GLASS = null;
function canopyGlass() {
  if (GLASS) return GLASS;
  GLASS = new THREE.MeshPhongMaterial({ color: '#a9bcbd', specular: '#ffffff', shininess: 140, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  GLASS.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6); diffuseColor.a = mix(0.1, 0.62, rim); diffuseColor.rgb *= mix(0.55, 1.1, rim); }`); };
  return GLASS;
}
// The skin sunk in where the cockpit is: the corners of it inside the opening go down to the floor.
function sink(geo, x, z0, z1, over, floor) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < x && p.getZ(i) > z0 && p.getZ(i) < z1 && p.getY(i) > over) p.setY(i, floor); return geo; }
// keys: the canopy's sections, as for a hull, each with its middle at the sill. bows: where a frame goes over it. front, back: the
// ends of the well; x: half its width; floor: how high its floor lies.
function cockpit(g, skin, keys, { bows, front, back, x, floor }) {
  const at = (z) => { let i = 0; while (i < keys.length - 2 && keys[i + 1][0] < z) i++; const a = keys[i], b = keys[i + 1], k = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))); return a.map((v, q) => v + (b[q] - v) * k); };
  // only what is above the sill is glass
  const geo = hull(keys, 0.12, 36).toNonIndexed(), P0 = geo.attributes.position, T = [], ys = (z) => at(z)[3];
  for (let i = 0; i < P0.count; i += 3) { const q = [0, 1, 2].map((k) => [P0.getX(i + k), P0.getY(i + k), P0.getZ(i + k)]); if (q.every((v) => v[1] <= ys(v[2]) + 1e-3)) continue; for (const v of q) T.push(v[0], Math.max(v[1], ys(v[2])), v[2]); }
  let pane = new THREE.BufferGeometry(); pane.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); pane = mergeVertices(pane, 1e-3); pane.computeVertexNormals();
  const glass = (q) => { const m = new THREE.Mesh(q, canopyGlass()); m.renderOrder = 2; g.add(m); return m; }; glass(pane);
  // its frame: a rail along either side, the bows over the top
  const z0 = keys[0][0], z1 = keys[keys.length - 1][0], tube = (pts, r, n) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 6), skin);
  for (const s of [-1, 1]) { const L = []; for (let i = 0; i <= 14; i++) { const q = at(z0 + (z1 - z0) * i / 14); L.push(V(s * q[1], q[3] - 0.012, q[0])); } tube(L, 0.034, 40); }
  for (const z of bows) { const q = at(z), L = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * N; L.push(V(Math.cos(a) * (q[1] + 0.004), q[3] + Math.sin(a) * (q[2] + 0.004), z)); } tube(L, 0.021, 24); }
  // the well: floor, sides, ends, and the sill between it and the skin
  const len = back - front, mid = (front + back) / 2, sill = (z) => ys(z) - 0.03, top = Math.min(sill(front), sill(back)), tub = '#3f4649', deck = '#1c1f21', h = top - floor;
  P.box(g, deck, x * 2, 0.03, len, 0, floor + 0.05, mid); for (const z of [front, back]) P.box(g, tub, x * 2.02, h, 0.03, 0, floor + h / 2, z); for (const s of [-1, 1]) { P.box(g, tub, 0.02, h, len, s * x, floor + h / 2, mid); P.box(g, deck, 0.11, 0.05, len * 0.62, s * (x - 0.06), top - 0.2, mid + 0.06); P.box(g, tub, 0.1, 0.17, len * 0.62, s * (x - 0.05), top - 0.31, mid + 0.06); for (let i = 0; i < 5; i++) P.box(g, i % 2 ? '#8d9496' : '#b8bcb8', 0.02, 0.015, 0.035, s * (x - 0.06), top - 0.17, mid - 0.25 + i * 0.13);
    const n = 10, R = []; for (let i = 0; i <= n; i++) { const z = z0 + 0.12 + (z1 - z0 - 0.24) * i / n, q = at(z); R.push([s * Math.min(x - 0.012, q[1] * 0.8), s * q[1], q[3] - 0.022, z]); } const v = []; for (let i = 0; i < n; i++) { const a = R[i], b = R[i + 1], f = (...e) => v.push(...e); const A0 = [a[0], a[2], a[3]], A1 = [a[1], a[2], a[3]], B0 = [b[0], b[2], b[3]], B1 = [b[1], b[2], b[3]]; if (s > 0) f(...A0, ...B0, ...A1, ...A1, ...B0, ...B1); else f(...A0, ...A1, ...B0, ...A1, ...B1, ...B0); } const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); r.computeVertexNormals(); add(g, r, deck); }
  // the panel under its hood, three screens on it, and the sight glass on top
  const py = ys(front + 0.2), w = Math.min(x, at(front + 0.1)[1]) * 1.86, hz = front + 0.18; { const c = new THREE.CylinderGeometry(w / 2, w / 2 * 0.72, 0.62, 16, 1, false, -N / 2, N); c.rotateX(-N / 2); c.scale(1, 0.42, 1); add(g, c.toNonIndexed(), deck, 0, py - 0.035, hz - 0.14); }
  P.box(g, deck, x * 1.99, py - 0.3 - floor, 0.03, 0, (floor + py - 0.3) / 2, hz + 0.13); P.box(g, deck, w, 0.4, 0.05, 0, py - 0.21, hz + 0.1, -0.18); for (const [a, b, e] of [[-0.34, -0.13, 0.27], [0.34, -0.13, 0.27], [0, -0.2, 0.25]]) { P.box(g, '#5c6467', e * w + 0.02, e * w + 0.02, 0.012, a * w * 0.95, py + b, hz + 0.128 - (b + 0.21) * 0.18, -0.18); P.box(g, '#17403a', e * w - 0.015, e * w - 0.015, 0.012, a * w * 0.95, py + b, hz + 0.136 - (b + 0.21) * 0.18, -0.18); }
  { const q = new THREE.PlaneGeometry(0.17, 0.17); q.rotateX(-0.55); glass(q).position.set(0, py + 0.15, hz + 0.04); P.box(g, deck, 0.15, 0.07, 0.16, 0, py + 0.05, hz); for (const s of [-1, 1]) bar(g, deck, 0.007, [s * 0.088, py + 0.05, hz + 0.09], [s * 0.088, py + 0.225, hz - 0.01], 4); }
  // the ejection seat: pan, back, head box with its two handles, the straps; the stick between his knees
  const seat = grp(); seat.position.set(0, floor + 0.06, back - 0.14); seat.rotation.x = 0.24; g.add(seat); const up = top - floor + 0.32, cloth = '#4e5440';
  P.box(seat, '#2b2f31', 0.44, up - 0.06, 0.12, 0, up / 2, 0); P.box(seat, cloth, 0.36, up - 0.42, 0.09, 0, up / 2 + 0.02, -0.09); P.box(seat, '#2b2f31', 0.44, 0.24, 0.5, 0, 0.12, -0.27); P.box(seat, cloth, 0.37, 0.08, 0.46, 0, 0.27, -0.29); P.box(seat, '#34383a', 0.27, 0.2, 0.17, 0, up - 0.05, -0.02); P.box(seat, cloth, 0.21, 0.15, 0.05, 0, up - 0.06, -0.125);
  for (const s of [-1, 1]) { P.box(seat, '#8a8263', 0.045, up - 0.44, 0.012, s * 0.09, up / 2 + 0.03, -0.142); bar(seat, C.tip, 0.009, [s * 0.03, up + 0.05, -0.08], [s * 0.05, up + 0.085, -0.11], 5); bar(seat, C.tip, 0.009, [s * 0.05, up + 0.085, -0.11], [s * 0.08, up + 0.05, -0.08], 5); }
  bar(g, deck, 0.016, [0, floor + 0.05, hz + 0.62], [0, floor + 0.46, hz + 0.56], 6); P.box(g, deck, 0.045, 0.12, 0.05, 0, floor + 0.5, hz + 0.555);
  P.box(g, deck, x * 1.9, 0.03, 0.42, 0, sill(back) - 0.005, back + 0.16); // the shelf behind him
}

// ---- the fighter: 16 metres long, 11 across, two engines, two fins ----
export function fighter({ shades = GREY, armed = true, covers = true } = {}) {
  const g = grp(), A = C.air, Y = 2.05, skin = (geo, soot = 5) => add(g, camo(geo, shades, PALE, Y, soot), A);
  skin(sink(hull([[-6.7, 0.36, 0.33, Y - 0.12, 2], [-5.4, 0.55, 0.52, Y - 0.03, 2.1], [-3.8, 0.66, 0.68, Y + 0.05, 2.2], [-2.2, 0.72, 0.72, Y + 0.12, 2.3], [-0.4, 0.95, 0.62, Y + 0.1, 2.4], [2, 1.15, 0.5, Y + 0.08, 2.6], [5, 0.95, 0.32, Y + 0.05, 2.4], [6.9, 0.4, 0.14, Y + 0.05, 2.2]]), 0.33, -4.7, -2.5, Y + 0.3, Y - 0.2));
  add(g, hull([[-8.3, 0.012, 0.012, Y - 0.24, 2], [-7.9, 0.13, 0.12, Y - 0.22, 2], [-7.3, 0.26, 0.24, Y - 0.17, 2], [-6.7, 0.362, 0.332, Y - 0.12, 2]], 0.3, 20), C.radome); bar(g, C.gear, 0.014, [0, Y - 0.24, -8.25], [0, Y - 0.24, -8.95], 6);
  // the strakes that run the wing up beside the cockpit, the wings, and the tail
  for (const s of [-1, 1]) {
    skin(wing([s * 0.55, Y + 0.12, -4.0, 4, 0.12], [s * 1.55, Y + 0.12, -0.9, 4.2, 0.16], 3), 9); skin(wing([s * 1.5, Y + 0.12, -0.95, 4.25, 0.24], [s * 5.5, Y + 0.02, 2.55, 4.35, 0.08], 8), 9);
    add(g, wing([s * 1.62, Y + 0.125, 4.24, 4.8, 0.09], [s * 3.6, Y + 0.075, 4.3, 4.72, 0.06], 2), C.radome); // the flaps, down a little
    skin(wing([s * 1.75, Y - 0.02, 5.0, 7.35, 0.13], [s * 3.7, Y - 0.06, 6.95, 7.95, 0.05], 5), 9);
    skin(wing([s * 1.42, Y + 0.3, 3.6, 6.75, 0.17], [s * 1.95, Y + 2.65, 6.15, 7.15, 0.05], 6), 9); P.box(g, C.radome, 0.06, 0.28, 0.85, s * 1.96, Y + 2.72, 6.66);
    // each engine in its own trunk from the intake to the nozzle
    skin(hull([[-1.35, 0.4, 0.44, Y - 0.46, 5], [0.4, 0.46, 0.48, Y - 0.46, 4.4], [2.6, 0.54, 0.54, Y - 0.38, 3], [4.8, 0.56, 0.56, Y - 0.2, 2.2], [6.5, 0.5, 0.5, Y - 0.12, 2]], 0.45, 22), 4.2).position.x = s * 1.08;
    P.box(g, C.dark, 0.66, 0.74, 0.04, s * 1.08, Y - 0.46, -1.36); for (const e of [-1, 1]) P.box(g, C.radome, 0.05, 0.86, 0.5, s * 1.08 + e * 0.38, Y - 0.45, -1.5); P.box(g, C.radome, 0.8, 0.05, 0.75, s * 1.08, Y - 0.02, -1.6);
    const noz = new THREE.CylinderGeometry(0.5, 0.36, 0.85, 20, 1, true); add(g, noz, C.burnt, s * 1.08, Y - 0.12, 6.92, -N / 2); const inn = noz.clone(); { const I = inn.index; for (let i = 0; i < I.count; i += 3) { const t = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, t); } } add(g, inn.scale(0.95, 1, 0.95), C.dark, s * 1.08, Y - 0.12, 6.92, -N / 2); P.cyl(g, C.dark, 0.4, 0.4, 0.03, s * 1.08, Y - 0.12, 6.62, N / 2, 0, 0, 18); for (let i = 0; i < 14; i++) { const a = i / 14 * N * 2; bar(g, C.metal, 0.018, [s * 1.08 + Math.cos(a) * 0.505, Y - 0.12 + Math.sin(a) * 0.505, 6.5], [s * 1.08 + Math.cos(a) * 0.37, Y - 0.12 + Math.sin(a) * 0.37, 7.34], 4); }
    if (covers) { cover(g, s * 1.08, Y - 0.46, -1.8, 0.74, 0.82); }
    leg(g, s * 1.75, 1.7, Y - 0.3, 0.42, 0.26, 0, -s * 0.35); P.box(g, A, 0.04, 0.72, 0.9, s * 1.32, 1.18, 1.72, 0, 0, s * 0.2); chock(g, s * 1.95, 1.7);
    if (armed) { for (const [x, m] of [[2.75, 1], [4.05, 1]]) { pylon(g, s * x, Y + 0.06, 1.9 + (x - 2.7) * 0.75, 0.3); missile(g, s * x, Y - 0.34, 1.7 + (x - 2.7) * 0.75, m ? 2.9 : 2.4); } missile(g, s * 5.6, Y + 0.02, 3.1, 2.5, 0.07); }
  }
  leg(g, 0, -4.2, Y - 0.5, 0.3, 0.16, 0.15); P.box(g, A, 0.03, 0.5, 0.8, 0.28, 1.3, -4.4, 0, 0, 0.2); chock(g, 0, -4.2); P.cyl(g, COL.lamp, 0.07, 0.07, 0.04, 0, 1.0, -4.34, N / 2, 0, 0, 10);
  cockpit(g, A, [[-5.45, 0.04, 0.03, Y + 0.5, 2], [-5.0, 0.29, 0.25, Y + 0.55, 2], [-4.3, 0.41, 0.52, Y + 0.6, 2], [-3.4, 0.43, 0.6, Y + 0.64, 2], [-2.5, 0.32, 0.4, Y + 0.72, 2], [-1.75, 0.05, 0.05, Y + 0.8, 2]], { bows: [-4.5, -2.5], front: -4.68, back: -2.62, x: 0.3, floor: Y - 0.2 });
  for (const [y, z, w] of [[Y + 0.79, 1.4, 0.7], [Y + 0.62, 3.4, 0.6]]) P.box(g, C.radome, w, 0.02, 0.5, 0, y - 0.21, z); bar(g, C.dark, 0.012, [0, Y + 0.7, -0.7], [0, Y + 1.05, -0.5], 4); // panels, an aerial
  g.userData.boxes = [[0, -4.4, 1.3, 2.9, 7.4, 1.2], [0, 1.4, 3.1, 1.4, 5.6, 1.25], [0, 5.4, 3.1, 1.4, 3.2, 1.3], [-3.3, 2.6, 3.4, 0.3, 3, 2.0], [3.3, 2.6, 3.4, 0.3, 3, 2.0], [-1.95, 1.7, 0.4, 1.9, 0.9, 0], [1.95, 1.7, 0.4, 1.9, 0.9, 0], [0, -4.2, 0.5, 1.6, 0.7, 0]];
  return g;
}

// ---- the ground-attack jet: straight wings, heavy with what hangs under them, two engines along its back ----
export function attacker({ shades = EARTH, armed = true } = {}) {
  const g = grp(), A = C.land, Y = 1.95, skin = (geo, soot = 4) => add(g, camo(geo, shades, SKY, Y - 0.1, soot), A);
  skin(sink(hull([[-7.0, 0.2, 0.2, Y - 0.12, 2.2], [-6.5, 0.42, 0.42, Y - 0.1, 2.4], [-5.2, 0.58, 0.66, Y - 0.02, 3], [-3.4, 0.62, 0.82, Y + 0.1, 3], [-1.4, 0.66, 0.84, Y + 0.12, 3], [1.5, 0.66, 0.74, Y + 0.12, 2.8], [4.5, 0.48, 0.52, Y + 0.24, 2.4], [7.2, 0.16, 0.26, Y + 0.44, 2]]), 0.31, -4.5, -2.9, Y + 0.4, Y - 0.05));
  P.box(g, C.glass, 0.4, 0.24, 0.04, 0, Y - 0.06, -6.98, 0.6); for (const s of [-0.1, 0.1]) bar(g, C.gear, 0.013, [s, Y - 0.14, -6.9], [s * 1.6, Y - 0.12, -8.3], 5); // the sight in the nose, its two probes
  cockpit(g, A, [[-5.15, 0.05, 0.03, Y + 0.66, 2], [-4.75, 0.29, 0.26, Y + 0.76, 2.1], [-4.1, 0.39, 0.46, Y + 0.84, 2.2], [-3.3, 0.4, 0.46, Y + 0.89, 2.2], [-2.62, 0.33, 0.27, Y + 0.92, 2.1]], { bows: [-4.3, -3.0], front: -4.48, back: -2.8, x: 0.29, floor: Y - 0.05 });
  skin(hull([[-2.75, 0.32, 0.36, Y + 0.76, 2.2], [0, 0.34, 0.3, Y + 0.76, 2.2], [4.6, 0.2, 0.16, Y + 0.66, 2]], 0.5, 16)); // the spine
  skin(wing([0, Y + 0.55, 3.2, 6.9, 0.2], [0, Y + 3.1, 5.8, 7.3, 0.07], 6), 9); skin(wing([0, Y + 0.72, 1.8, 3.6, 0.1], [0, Y + 1.15, 3.2, 3.9, 0.05], 2), 9); P.box(g, C.tip, 0.075, 0.24, 1.1, 0, Y + 2.72, 6.55);
  for (const s of [-1, 1]) {
    skin(wing([s * 0.6, Y + 0.62, -1.35, 2.05, 0.38], [s * 6.5, Y + 0.32, 0.1, 1.6, 0.13], 10), 9); skin(wing([s * 0.3, Y + 0.5, 5.0, 6.7, 0.15], [s * 2.5, Y + 0.62, 5.7, 6.7, 0.07], 4), 9); add(g, hull([[-0.5, 0.05, 0.05, 0, 2], [0.1, 0.15, 0.17, 0, 2], [1.6, 0.14, 0.17, 0, 2], [2.1, 0.05, 0.12, 0, 2]], 0.4, 12), A, s * 6.55, Y + 0.31, 0);
    skin(hull([[-2.5, 0.4, 0.45, Y + 0.12, 2.6], [-1, 0.48, 0.52, Y + 0.14, 2.6], [1.6, 0.46, 0.5, Y + 0.18, 2.4], [3.8, 0.32, 0.34, Y + 0.26, 2]], 0.4, 20), 2).position.x = s * 0.98; P.cyl(g, C.dark, 0.36, 0.36, 0.04, s * 0.98, Y + 0.12, -2.51, N / 2, 0, 0, 18); cover(g, s * 0.98, Y + 0.12, -2.6, 0.62, 0.66); P.cyl(g, C.burnt, 0.33, 0.27, 0.6, s * 0.98, Y + 0.27, 4.0, N / 2, 0, 0, 18); P.cyl(g, C.dark, 0.25, 0.25, 0.02, s * 0.98, Y + 0.27, 4.31, N / 2, 0, 0, 16);
    leg(g, s * 1.25, 0.6, Y - 0.1, 0.46, 0.3, 0, -s * 0.2); chock(g, s * 1.45, 0.6);
    if (armed) [[2.1, bomb], [2.95, pod], [3.8, bomb], [4.65, pod], [5.5, missile]].forEach(([x, what]) => { const y = Y + 0.62 - (x - 0.6) * 0.051 - 0.14; pylon(g, s * x, y, 0.45, 0.3, 1.4); if (what === missile) missile(g, s * x, y - 0.4, 0.2, 2.0, 0.07); else what(g, s * x, y - 0.5, 0.3); });
  }
  leg(g, 0.12, -4.6, Y - 0.5, 0.34, 0.2); chock(g, 0.12, -4.6);
  { const x = 0.95; for (const e of [0, 0.36]) bar(g, C.tip, 0.02, [x, 0, -3.7 + e], [0.68, Y + 0.72, -3.7 + e], 6); for (let i = 1; i < 8; i++) P.box(g, C.tip, 0.03, 0.03, 0.36, x - (x - 0.68) * i / 8, (Y + 0.72) * i / 8, -3.52); } // the pilot's ladder
  g.userData.boxes = [[0, -4.5, 1.25, 3, 5.6, 0.9], [0, 0.6, 2.9, 1.7, 6.2, 1.0], [0, 5, 0.9, 1.5, 4.4, 1.6], [-4, 0.4, 5, 0.35, 2.6, 2.1], [4, 0.4, 5, 0.35, 2.6, 2.1], [-1.45, 0.6, 0.45, 1.8, 0.95, 0], [1.45, 0.6, 0.45, 1.8, 0.95, 0], [0.12, -4.6, 0.4, 1.5, 0.75, 0]];
  return g;
}

// ---- the transport: a high wing, two propellers, the ramp at the back down with a pallet on its way in ----
export function transport() {
  const g = grp(), A = C.cargo, Y = 2.35, sh = [[0.78, 0.86, 0.8], [1.02, 1.04, 0.98], [0.68, 0.72, 0.66]], skin = (geo, soot = 99) => add(g, camo(geo, sh, [1.2, 1.25, 1.25], Y - 0.7, soot), A);
  skin(hull([[-10.2, 0.1, 0.1, Y - 0.45, 2], [-9.8, 0.62, 0.58, Y - 0.38, 2], [-8.9, 1.08, 1.05, Y - 0.2, 2.1], [-7.4, 1.38, 1.42, Y, 2.2], [-5, 1.45, 1.5, Y, 2.3], [3.0, 1.45, 1.5, Y, 2.3], [5.4, 1.25, 1.05, Y + 0.42, 2.3], [8, 0.8, 0.62, Y + 0.92, 2.2], [10.6, 0.2, 0.26, Y + 1.3, 2]], 0.5, 32));
  // the cockpit's windows, the cabin's, a stripe, the door behind the cockpit
  for (const [x, y, z, w, h, ry, rx] of [[0, Y + 0.62, -9.0, 0.7, 0.42, 0, 0.75], [0.55, Y + 0.58, -8.75, 0.5, 0.42, -0.65, 0.6], [-0.55, Y + 0.58, -8.75, 0.5, 0.42, 0.65, 0.6]]) { const m = P.box(g, C.glass, w, h, 0.05, x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); }
  for (const s of [-1, 1]) { P.box(g, C.glass, 0.04, 0.38, 0.6, s * 1.02, Y + 0.62, -8.05, 0, s * 0.24, s * 0.5); for (let i = 0; i < 6; i++) P.cyl(g, C.glass, 0.15, 0.15, 0.03, s * 1.435, Y + 0.35, -5.4 + i * 1.5, 0, 0, N / 2, 12); }
  P.box(g, C.radome, 0.03, 1.6, 0.8, -1.44, Y - 0.35, -6.7);
  // wings, engines and their propellers
  skin(wing([0, Y + 1.5, -2.6, 0.7, 0.42], [2.9, Y + 1.5, -2.6, 0.7, 0.4], 3)); skin(wing([0, Y + 1.5, -2.6, 0.7, 0.42], [-2.9, Y + 1.5, -2.6, 0.7, 0.4], 3));
  for (const s of [-1, 1]) {
    skin(wing([s * 2.9, Y + 1.5, -2.6, 0.7, 0.4], [s * 11.4, Y + 1.25, -1.7, 0.1, 0.14], 10));
    skin(hull([[-5.0, 0.3, 0.32, Y + 1.12, 2], [-4.4, 0.46, 0.52, Y + 1.12, 2.2], [-2.4, 0.5, 0.62, Y + 1.1, 2.3], [0.2, 0.44, 0.5, Y + 1.15, 2.2], [1.9, 0.1, 0.14, Y + 1.3, 2]], 0.45, 20), -1).position.x = s * 3.6; add(g, new THREE.SphereGeometry(0.3, 14, 10).scale(1, 1, 1.5), C.prop, s * 3.6, Y + 1.12, -5.05); P.cyl(g, C.dark, 0.13, 0.16, 0.6, s * 3.6 + 0.5, Y + 0.85, -1.4, N / 2 - 0.3, 0, 0, 10);
    for (let i = 0; i < 4; i++) { const b = grp(); b.position.set(s * 3.6, Y + 1.12, -5.25); b.rotation.z = i * N / 2 + 0.4 + s * 0.3; g.add(b); add(b, new THREE.BoxGeometry(0.24, 1.5, 0.045), C.prop, 0, 0.98, 0, 0, 0.5); add(b, new THREE.BoxGeometry(0.262, 0.16, 0.07), C.tip, 0, 1.655, 0, 0, 0.5); }
    skin(wing([s * 0.1, Y + 1.5, 8.2, 10.4, 0.2], [s * 4.1, Y + 1.62, 9.3, 10.5, 0.09], 4));
    add(g, camo(hull([[-1.6, 0.1, 0.2, Y - 1.1, 2.6], [-0.7, 0.42, 0.5, Y - 1.1, 2.8], [1.6, 0.42, 0.5, Y - 1.1, 2.8], [2.8, 0.1, 0.2, Y - 1.0, 2.6]], 0.5, 18), sh, [1, 1, 1], 0), A, s * 1.45, 0, 0); P.wheel(g, 0.48, 0.34, s * 1.5, 0.48, -0.1); P.wheel(g, 0.48, 0.34, s * 1.5, 0.48, 1.05); for (const z of [-0.8, 1.75]) P.box(g, C.tip, 0.34, 0.16, 0.16, s * 1.5, 0.08, z);
  }
  skin(wing([0, Y + 1.35, 5.9, 10.2, 0.3], [0, Y + 5.1, 9.2, 11.0, 0.12], 6)); skin(wing([0, Y + 1.35, 3.2, 6.8, 0.14], [0, Y + 2.25, 6.0, 7.4, 0.1], 2)); leg(g, 0, -7.6, Y - 1.3, 0.36, 0.2, 0.22);
  // the hold, dark, and its ramp
  P.box(g, C.dark, 1.9, 1.5, 0.06, 0, Y - 0.35, 3.85, 0.25); P.box(g, C.radome, 2.0, 0.1, 3.1, 0, 0.62, 5.0, 0.4); for (const s of [-1, 1]) bar(g, C.gear, 0.03, [s * 0.98, Y + 0.35, 4.3], [s * 0.98, 0.45, 5.6], 6);
  { const k = grp(); k.position.set(0, 0, 8.0); P.box(k, COL.wood, 1.3, 0.14, 1.3, 0, 0.09, 0); P.box(k, COL.canvas, 1.2, 0.95, 1.2, 0, 0.64, 0); for (const e of [-0.3, 0.3]) P.box(k, C.dark, 0.05, 0.98, 1.23, e, 0.645, 0); g.add(k); }
  for (const [x, z] of [[0, -7.6]]) chock(g, x, z);
  g.userData.boxes = [[0, -6.4, 2.6, 3.6, 7.4, 0.8], [0, 0.4, 2.8, 3.6, 6.4, 0.9], [0, 7.3, 1.6, 1.6, 6, 2.7], [-1.5, 0.5, 0.9, 1.6, 4, 0], [1.5, 0.5, 0.9, 1.6, 4, 0], [0, -7.6, 0.7, 1.4, 0.8, 0], [0, 8, 1.3, 1.15, 1.3, 0], [0, 5, 2, 0.75, 2.4, 0]];
  return g;
}

// ---- the big helicopter: 17 metres from nose to tail, five blades hanging, rocket pods on its outriggers ----
export function lifter({ folded = false } = {}) {
  const g = grp(), A = C.land, Y = 1.95, sh = [[0.62, 0.7, 0.55], [0.9, 0.92, 0.74], [0.72, 0.7, 0.56]], skin = (geo, soot = 99) => add(g, camo(geo, sh, SKY, Y - 0.4, soot), A);
  skin(hull([[-5.6, 0.3, 0.3, Y - 0.25, 2], [-5.3, 0.78, 0.72, Y - 0.15, 2.1], [-4.6, 1.1, 1.05, Y, 2.4], [-3.4, 1.22, 1.2, Y + 0.04, 2.8], [2.0, 1.22, 1.2, Y + 0.04, 2.8], [3.6, 1.0, 0.98, Y + 0.26, 2.6], [5.0, 0.52, 0.5, Y + 0.72, 2.2], [9.9, 0.22, 0.26, Y + 1.08, 2]], 0.45, 30));
  for (const [x, y, z, w, h, ry, rx] of [[0.34, Y + 0.42, -5.15, 0.6, 0.72, -0.12, 0.55], [-0.34, Y + 0.42, -5.15, 0.6, 0.72, 0.12, 0.55], [0.92, Y + 0.38, -4.75, 0.55, 0.7, -0.8, 0.35], [-0.92, Y + 0.38, -4.75, 0.55, 0.7, 0.8, 0.35], [0.3, Y - 0.5, -5.42, 0.42, 0.34, -0.1, -0.35], [-0.3, Y - 0.5, -5.42, 0.42, 0.34, 0.1, -0.35]]) { const m = P.box(g, C.glass, w, h, 0.05, x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) P.cyl(g, C.glass, 0.2, 0.2, 0.03, s * 1.215, Y + 0.42, -2.6 + i * 1.05, 0, 0, N / 2, 14); P.box(g, C.dark, 0.05, 1.55, 1.15, -1.21, Y - 0.12, -3.2);
  // engines over the cabin, their filters, exhausts, the gearbox and the rotor
  for (const s of [-1, 1]) { skin(hull([[-3.6, 0.32, 0.34, Y + 1.5, 2.2], [-2.6, 0.4, 0.4, Y + 1.52, 2.4], [0.2, 0.42, 0.42, Y + 1.5, 2.6], [1.0, 0.36, 0.36, Y + 1.46, 2.4]], 0.5, 16)).position.x = s * 0.45; add(g, new THREE.SphereGeometry(0.33, 14, 8).scale(1, 1, 0.7), C.radome, s * 0.45, Y + 1.5, -3.65); P.cyl(g, C.burnt, 0.2, 0.24, 0.55, s * 0.98, Y + 1.5, -0.4, 0, 0, -s * (N / 2 - 0.3), 14); }
  skin(hull([[-1.2, 0.3, 0.2, Y + 1.8, 2.4], [-0.4, 0.62, 0.45, Y + 1.85, 2.4], [1.6, 0.62, 0.45, Y + 1.8, 2.4], [3.8, 0.3, 0.3, Y + 1.35, 2.2]], 0.5, 18)); const M = Y + 2.75; g.userData.rotor = [M, -0.2, 8.7]; P.cyl(g, C.dark, 0.17, 0.24, 0.7, 0, M - 0.32, -0.2, 0, 0, 0, 14); P.cyl(g, C.radome, 0.42, 0.42, 0.2, 0, M, -0.2, 0, 0, 0, 18); P.cyl(g, C.dark, 0.2, 0.26, 0.22, 0, M + 0.2, -0.2, 0, 0, 0, 14);
  for (let i = 0; i < 5; i++) { const b = grp(); b.position.set(0, M, -0.2); b.rotation.y = folded ? -N / 2 + (i - 2) * 0.075 : i * N * 0.4 + 0.35; g.add(b); P.box(b, C.radome, 0.9, 0.12, 0.16, 0.7, 0, 0); let x = 1.1, y = 0, a = -0.02; for (let k = 0; k < 5; k++) { const l = 1.46; P.box(b, C.prop, l + 0.03, 0.05, 0.42, x + Math.cos(a) * l / 2, y + Math.sin(a) * l / 2 + (folded ? i * 0.03 : 0), 0, 0, 0, a); x += Math.cos(a) * l; y += Math.sin(a) * l; a -= folded ? 0.012 : 0.022; } P.box(b, C.tip, 0.3, 0.052, 0.424, x - 0.1, y + 0.005 + (folded ? i * 0.03 : 0), 0, 0, 0, a); }
  // the tail: its fin swept up, stabilisers, the small rotor
  skin(wing([0, Y + 0.9, 8.6, 10.6, 0.34], [0, Y + 2.7, 10.3, 11.3, 0.24], 4)); for (const s of [-1, 1]) skin(wing([s * 0.15, Y + 1.0, 7.7, 8.6, 0.12], [s * 1.5, Y + 1.0, 7.9, 8.6, 0.07], 3)); P.cyl(g, C.dark, 0.12, 0.12, 0.4, -0.3, Y + 2.55, 10.75, 0, 0, N / 2, 12); for (let i = 0; i < 3; i++) { const b = grp(); b.position.set(-0.46, Y + 2.55, 10.75); b.rotation.x = i * N * 2 / 3 + 0.3; g.add(b); P.box(b, C.prop, 0.05, 1.7, 0.24, 0, 0.95, 0); P.box(b, C.tip, 0.052, 0.22, 0.244, 0, 1.65, 0); }
  bar(g, C.gear, 0.03, [0, Y + 0.75, 9.0], [0, Y - 0.35, 9.7], 6);
  for (const s of [-1, 1]) { // outriggers, their pods, the fuel tanks along the sides, wheels
    bar(g, C.radome, 0.06, [s * 1.1, Y + 0.05, 0.1], [s * 2.6, Y - 0.12, 0.1]); bar(g, C.radome, 0.06, [s * 1.1, Y + 0.05, 0.9], [s * 2.6, Y - 0.12, 0.9]); bar(g, C.radome, 0.04, [s * 1.1, Y + 0.9, 0.5], [s * 2.5, Y - 0.1, 0.5]); P.box(g, C.radome, 1.5, 0.07, 0.95, s * 1.85, Y - 0.02, 0.5, 0, 0, -s * 0.11); for (const x of [1.75, 2.4]) { pylon(g, s * x, Y - 0.06, 0.5, 0.2, 1.0); pod(g, s * x, Y - 0.48, 0.4, 0.23, 1.8); }
    add(g, hull([[-2.6, 0.05, 0.15, Y - 0.72, 2.2], [-2.1, 0.28, 0.4, Y - 0.72, 2.4], [-0.6, 0.28, 0.4, Y - 0.72, 2.4], [-0.1, 0.05, 0.15, Y - 0.72, 2.2]], 0.5, 14), A, s * 1.3, 0, 0);
    bar(g, C.gear, 0.05, [s * 1.0, Y - 0.75, 2.3], [s * 1.85, 0.46, 2.0]); bar(g, C.gear, 0.05, [s * 1.15, Y + 0.3, 2.0], [s * 1.8, 0.5, 2.0]); P.wheel(g, 0.44, 0.28, s * 1.95, 0.44, 2.0); chock(g, s * 1.95, 2.0);
  }
  leg(g, 0, -4.1, Y - 0.9, 0.3, 0.18, 0.17); P.box(g, C.radome, 2.0, 0.03, 0.03, 0, Y + 0.9, 3.3);
  g.userData.boxes = [[0, -1.6, 2.5, 3.3, 8, 0.7], [0, 3.6, 1.8, 2.4, 2.4, 1.0], [0, 7.6, 0.6, 1, 5.6, 2.4], [0, 10.2, 0.6, 3.2, 1.8, 2.2], [-2.05, 0.5, 1.7, 1, 2, 1.1], [2.05, 0.5, 1.7, 1, 2, 1.1], [-1.95, 2, 0.4, 0.9, 0.95, 0], [1.95, 2, 0.4, 0.9, 0.95, 0], [0, -4.1, 0.6, 1, 0.7, 0]];
  return g;
}

// ---- the twin 23 mm gun on its four-legged mount, a seat each side of it ----
export function flak(up = 0.55) {
  const g = grp(), O = COL.olive, D = COL.oliveDark;
  for (let i = 0; i < 4; i++) { const a = i * N / 2 + N / 4; bar(g, D, 0.07, [Math.cos(a) * 0.35, 0.42, Math.sin(a) * 0.35], [Math.cos(a) * 1.35, 0.1, Math.sin(a) * 1.35]); P.cyl(g, COL.greyDark, 0.2, 0.24, 0.08, Math.cos(a) * 1.38, 0.04, Math.sin(a) * 1.38, 0, 0, 0, 12); }
  P.cyl(g, D, 0.5, 0.55, 0.2, 0, 0.48, 0, 0, 0, 0, 20); P.cyl(g, O, 0.42, 0.42, 0.14, 0, 0.64, 0, 0, 0, 0, 20); for (const s of [-1, 1]) { P.box(g, O, 0.08, 0.72, 0.5, s * 0.34, 1.0, 0.08); P.box(g, D, 0.4, 0.06, 0.36, s * 0.78, 0.86, 0.62); P.box(g, D, 0.4, 0.4, 0.05, s * 0.78, 1.08, 0.82, -0.15); bar(g, D, 0.03, [s * 0.36, 0.72, 0.4], [s * 0.78, 0.84, 0.6]); P.cyl(g, COL.black, 0.13, 0.13, 0.03, s * 0.62, 1.1, 0.3, N / 2 - 0.4, 0, 0, 14); }
  const t = grp(); t.position.set(0, 1.28, 0); t.rotation.x = up; g.add(t); P.cyl(t, D, 0.09, 0.09, 0.95, 0, 0, 0, 0, 0, N / 2, 12);
  for (const s of [-1, 1]) { P.box(t, COL.greyDark, 0.17, 0.22, 1.05, s * 0.2, 0, -0.05); P.cyl(t, COL.black, 0.032, 0.045, 1.75, s * 0.2, 0.02, -1.4, N / 2, 0, 0, 12); P.cyl(t, COL.black, 0.055, 0.035, 0.28, s * 0.2, 0.02, -2.35, N / 2, 0, 0, 12); P.box(t, O, 0.36, 0.4, 0.62, s * 0.58, -0.02, 0.0); P.box(t, D, 0.37, 0.05, 0.63, s * 0.58, 0.18, 0); }
  P.box(t, D, 0.1, 0.24, 0.3, 0, 0.26, 0.2); for (const r of [0.08, 0.15]) add(t, new THREE.TorusGeometry(r, 0.006, 4, 18), COL.black, -0.05, 0.42, -0.1);
  g.userData.boxes = [[0, 0, 1.5, 1.5, 1.7, 0]]; return g;
}

// a lorry's chassis, its cab and its wheels, with nothing on the bed
const flatbed = (c, dark) => { const g = P.truckBody(c, dark, undefined, false); g.add(P.truckGlass()); for (const [x, z] of P.TRUCK.wheels) P.wheel(g, P.TRUCK.wheelR, 0.4, x, P.TRUCK.wheelR, z); g.userData.vehicle = true; return g; };
// ---- the search radar: a truck with a flat aerial raised over its bed on a folding mast ----
export function radarTruck() {
  const g = flatbed(COL.olive, COL.oliveDark); P.box(g, COL.olive, 2.1, 1.35, 2.5, 0, 1.95, 2.2); P.box(g, COL.oliveDark, 2.16, 0.07, 2.56, 0, 2.66, 2.2); P.box(g, COL.greyDark, 0.8, 1.05, 0.04, 0, 1.9, 3.47); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) P.box(g, COL.black, 0.02, 0.04, 0.7, s * 1.06, 1.9 + i * 0.1, 1.6); for (const s of [-1, 1]) for (const z of [-0.8, 3.3]) { bar(g, COL.greyDark, 0.05, [s * 0.9, 0.75, z], [s * 1.5, 0.75, z]); bar(g, COL.steel, 0.05, [s * 1.5, 0.85, z], [s * 1.5, 0.05, z]); P.cyl(g, COL.greyDark, 0.2, 0.2, 0.05, s * 1.5, 0.03, z, 0, 0, 0, 12); }
  P.cyl(g, COL.greyDark, 0.34, 0.4, 0.4, 0, 1.45, 0.2, 0, 0, 0, 18); bar(g, COL.olive, 0.14, [0, 1.5, 0.2], [0, 5.3, 0.2], 14); bar(g, COL.oliveDark, 0.05, [0.3, 2.65, 1.2], [0.05, 4.4, 0.25]);
  const a = grp(); a.position.set(0, 5.6, 0.2); a.rotation.set(-0.12, 0.7, 0, 'YXZ'); g.add(a); P.box(a, COL.oliveDark, 4.4, 1.9, 0.14, 0, 0.3, 0); P.box(a, '#7f8468', 4.24, 1.74, 0.03, 0, 0.3, -0.08); for (let i = 0; i < 8; i++) P.box(a, COL.oliveDark, 4.24, 0.025, 0.05, 0, -0.45 + i * 0.215, -0.1); for (let i = 0; i < 11; i++) P.box(a, COL.oliveDark, 0.03, 1.74, 0.045, -2 + i * 0.4, 0.3, -0.1); P.box(a, COL.greyDark, 0.9, 0.7, 0.4, 0, 0.1, 0.24); P.box(a, COL.oliveDark, 2.6, 0.22, 0.2, 0, 1.42, 0);
  return g;
}

// ---- the flight line's own carts ----
export function bombCart() { const g = grp(); P.box(g, C.tip, 1.1, 0.1, 2.6, 0, 0.42, 0); for (const s of [-1, 1]) for (const z of [-0.9, 0.9]) P.wheel(g, 0.24, 0.14, s * 0.52, 0.24, z); bar(g, C.tip, 0.035, [0, 0.4, -1.3], [0, 0.3, -2.4]); for (const x of [-0.3, 0.3]) { for (const z of [-0.5, 0.5]) P.box(g, C.dark, 0.36, 0.08, 0.1, x, 0.51, z); bomb(g, x, 0.7, 0, 0.16); } g.userData.boxes = [[0, 0, 1.1, 0.9, 2.6, 0]]; return g; }
export function powerCart() { const g = grp(); P.box(g, C.tip, 1.35, 0.85, 2.0, 0, 0.8, 0); P.box(g, C.dark, 1.2, 0.05, 1.8, 0, 1.25, 0); for (let i = 0; i < 6; i++) P.box(g, C.dark, 0.02, 0.05, 1.0, 0.68, 0.6 + i * 0.1, 0.3); P.box(g, C.dark, 0.6, 0.4, 0.03, 0, 0.95, -1.01); for (const s of [-1, 1]) for (const z of [-0.65, 0.65]) P.wheel(g, 0.27, 0.16, s * 0.6, 0.27, z); bar(g, C.tip, 0.035, [0, 0.4, -1.0], [0, 0.35, -1.9]); add(g, line([0.4, 0.9, -1.05], [1.6, 0.05, -2.4], 0.1, 0.035), C.dark); add(g, line([1.6, 0.05, -2.4], [1.1, 0.05, -4.4], -0.02, 0.035), C.dark); g.userData.boxes = [[0, 0, 1.4, 1.25, 2.1, 0]]; return g; }
export function tug() { const g = grp(); P.side(g, C.tip, [[-1.7, 0.35], [-1.7, 0.85], [-0.4, 0.95], [-0.3, 0.75], [1.0, 0.75], [1.1, 0.95], [1.7, 0.95], [1.7, 0.35]], 1.7, 0.05); for (const s of [-1, 1]) for (const z of [-1.0, 1.0]) P.wheel(g, 0.38, 0.28, s * 0.78, 0.38, z); P.box(g, C.dark, 0.5, 0.12, 0.5, -0.35, 0.86, 0.45); P.box(g, C.dark, 0.5, 0.5, 0.1, -0.35, 1.15, 0.75, -0.12); P.box(g, C.dark, 0.9, 0.22, 0.12, -0.2, 1.0, -0.35, 0.3); add(g, new THREE.TorusGeometry(0.17, 0.02, 6, 16), C.dark, -0.35, 1.16, -0.12, -0.6); bar(g, C.gear, 0.02, [0.7, 0.9, 1.4], [0.7, 1.9, 1.4], 6); P.cyl(g, '#d9821f', 0.09, 0.09, 0.14, 0.7, 1.97, 1.4, 0, 0, 0, 10); g.userData.boxes = [[0, 0, 1.8, 1.1, 3.4, 0]]; return g; }
// aircrew steps on wheels, for working on an engine
export function stand() { const g = grp(); for (const s of [-1, 1]) for (const z of [-0.8, 0.8]) bar(g, C.tip, 0.03, [s * 0.5, 0, z], [s * 0.5, 1.45 + (z < 0 ? 0 : 0.9), z * (z < 0 ? 0.6 : 1)], 6); P.box(g, COL.greyDark, 1.05, 0.05, 1.3, 0, 1.45, 0.15); for (const y of [1.9, 2.35]) { bar(g, C.tip, 0.02, [-0.5, y, -0.5], [-0.5, y, 0.8], 5); bar(g, C.tip, 0.02, [0.5, y, -0.5], [0.5, y, 0.8], 5); bar(g, C.tip, 0.02, [-0.5, y, 0.8], [0.5, y, 0.8], 5); } for (let i = 1; i < 5; i++) P.box(g, C.tip, 0.95, 0.04, 0.2, 0, i * 0.3, -0.95 + i * 0.09); g.userData.boxes = [[0, 0, 1.1, 1.5, 1.8, 0]]; return g; }
// a red fire tender: the lorry with a tank, lockers and a monitor on its roof
export function fireTruck() { const g = flatbed('#9c2f28', '#7c2620'); P.box(g, '#9c2f28', 2.25, 1.25, 4.4, 0, 1.78, 1.35); P.box(g, C.missile, 2.29, 0.22, 4.4, 0, 1.5, 1.15); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) P.box(g, COL.greyDark, 0.03, 0.62, 0.92, s * 1.14, 2.0, -0.45 + i * 1.06); P.cyl(g, C.tip, 0.09, 0.12, 0.35, 0, 2.5, 0.0, 0, 0, 0, 12); bar(g, C.tip, 0.06, [0, 2.65, 0.1], [0, 2.95, -1.3]); for (const s of [-0.3, 0.3]) bar(g, C.missile, 0.03, [s + 0.6, 2.42, -0.7], [s + 0.6, 2.42, 3.3], 6); for (let i = 0; i < 8; i++) P.box(g, C.missile, 0.6, 0.03, 0.04, 0.6, 2.42, -0.5 + i * 0.5); P.box(g, '#2f63b8', 1.5, 0.12, 0.22, 0, 2.72, -1.6); return g; }
// the fuel bowser: a tank on the same lorry
export function bowser() { const g = flatbed(COL.olive, COL.oliveDark); add(g, hull([[-0.79, 0.02, 0.02, 1.92, 2.0], [-0.75, 1.0, 0.6, 1.92, 2.6], [-0.7, 1.08, 0.68, 1.92, 2.8], [3.3, 1.08, 0.68, 1.92, 2.8], [3.36, 1.0, 0.6, 1.92, 2.6], [3.4, 0.02, 0.02, 1.92, 2.0]], 0.8, 26), '#7d8364'); for (const z of [0.2, 1.4, 2.6]) add(g, loft([[z - 0.05, 1.1, 0.7, 1.92, 2.8], [z + 0.05, 1.1, 0.7, 1.92, 2.8]], 26), COL.oliveDark); for (const z of [0.2, 1.8]) P.cyl(g, COL.greyDark, 0.24, 0.24, 0.12, 0, 2.62, z, 0, 0, 0, 14); P.box(g, C.red, 1.3, 0.3, 0.05, 0, 1.9, 3.39); for (const s of [-1, 1]) P.box(g, COL.greyDark, 0.24, 0.05, 3.9, s * 0.98, 1.42, 1.35); return g; }
