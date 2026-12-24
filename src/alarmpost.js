// The alarm post as it is built (what it does is in alarms.js): a galvanised mast bolted to its footing, the control cabinet
// with its strike button, the cable up the side in clips, and on top two horn loudspeakers back to back with a red strobe
// in a wire cage over them. Three shapes, the same for every base: the post, the head (which gets knocked askew) and the
// strobe's dome, whole and shot out.
import * as THREE from 'three';
import { bakeGeometry } from './merge.js';
import { HULL, withLods } from './lod.js';
import * as K from './portparts.js';
import * as P from './props.js';

const { COL } = P, N = Math.PI, C = { zinc: '#8d9496', zincDark: '#6d7476', horn: '#767d6c', hornIn: '#3b3f37', cast: '#5e6459', cab: '#7c8375', cabDark: '#5d6358', seal: '#1f2122', bolt: '#a3a9aa', brass: '#a58a4d' };
P.made({ paint: [C.zinc, C.zincDark, C.horn, C.hornIn, C.cast, C.cab, C.cabDark, C.bolt], rubber: [C.seal] });
const V2 = (x, y) => new THREE.Vector2(x, y), lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg);
const bolt = (g, x, y, z, rx = 0, rz = 0, r = 0.016) => P.cyl(g, C.bolt, r, r, 0.016, x, y, z, rx, 0, rz, 6);
export const POLE = 4.2; // how high the horns are

function post() {
  const g = new THREE.Group();
  // footing, plate, gussets and nuts
  P.box(g, '#8b8982', 0.62, 0.12, 0.62, 0, 0.0, 0); P.box(g, C.zinc, 0.36, 0.022, 0.36, 0, 0.071, 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { P.cyl(g, C.bolt, 0.011, 0.011, 0.075, a * 0.14, 0.115, b * 0.14, 0, 0, 0, 8); P.cyl(g, C.bolt, 0.022, 0.022, 0.02, a * 0.14, 0.092, b * 0.14, 0, 0, 0, 6); }
  for (let i = 0; i < 4; i++) { const s = new THREE.Shape([V2(0.05, 0), V2(0.165, 0), V2(0.165, 0.02), V2(0.05, 0.17)]), q = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }); q.translate(0, 0.08, -0.005); q.rotateY(i * N / 2); K.add(g, q, C.zinc); }
  // the mast: a wide tube, a collar, a narrower one let into it
  K.add(g, lathe([[0.066, 0.08], [0.066, 2.35], [0.078, 2.36], [0.078, 2.46], [0.066, 2.47], [0.05, 2.5], [0.05, POLE - 0.13], [0, POLE - 0.13]], 18), C.zinc);
  for (const a of [0.6, 0.6 + N]) bolt(g, Math.cos(a) * 0.082, 2.41, Math.sin(a) * 0.082, 0, N / 2, 0.013);
  // the cabinet, on two straps round the mast: a rain hood, a door with its hinges and lock, the strike button under a flap
  for (const y of [1.2, 1.58]) { K.add(g, new THREE.TorusGeometry(0.07, 0.008, 6, 18).rotateX(N / 2), C.zincDark, 0, y, 0); P.box(g, C.zincDark, 0.24, 0.032, 0.02, 0, y, 0.075); }
  P.box(g, C.cab, 0.36, 0.52, 0.17, 0, 1.39, 0.17); P.box(g, C.cab, 0.4, 0.014, 0.24, 0, 1.662, 0.185, 0.12); P.box(g, C.seal, 0.312, 0.472, 0.008, 0, 1.39, 0.256); P.box(g, C.cab, 0.3, 0.46, 0.016, 0, 1.39, 0.265);
  for (const y of [1.24, 1.54]) P.cyl(g, C.cabDark, 0.01, 0.01, 0.055, -0.153, y, 0.272, 0, 0, 0, 8); P.box(g, C.bolt, 0.022, 0.075, 0.018, 0.118, 1.36, 0.282); P.cyl(g, C.seal, 0.008, 0.008, 0.02, 0.118, 1.38, 0.29, N / 2, 0, 0, 8);
  P.box(g, COL.yellow, 0.1, 0.1, 0.006, -0.03, 1.49, 0.275); P.cyl(g, C.cabDark, 0.03, 0.03, 0.022, -0.03, 1.49, 0.286, N / 2, 0, 0, 16); K.add(g, lathe([[0, 0.026], [0.017, 0.024], [0.027, 0.016], [0.028, 0.007], [0.016, 0], [0, 0]], 16).rotateX(N / 2), '#a3221a', -0.03, 1.49, 0.294);
  P.box(g, COL.white, 0.13, 0.055, 0.004, -0.03, 1.3, 0.275); for (const y of [1.312, 1.298, 1.286]) P.box(g, C.seal, 0.1, 0.005, 0.002, -0.03, y, 0.278);
  for (let i = 0; i < 4; i++) P.box(g, C.seal, 0.004, 0.012, 0.09, 0.181, 1.27 + i * 0.03, 0.17); // vents
  // the supply comes out of the ground in a conduit; from the cabinet a cable goes up the mast in clips
  P.cyl(g, C.zincDark, 0.018, 0.018, 1.12, 0.09, 0.57, 0.13, 0, 0, 0, 8); P.cyl(g, C.bolt, 0.026, 0.026, 0.035, 0.09, 1.12, 0.13, 0, 0, 0, 8); P.box(g, C.zincDark, 0.09, 0.02, 0.05, 0.06, 0.7, 0.09);
  const V = (x, y, z) => new THREE.Vector3(x, y, z); K.add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.08, 1.64, 0.15), V(0.085, 1.75, 0.12), V(0.07, 1.95, 0.06), V(0.068, 2.3, 0.045), V(0.07, 2.42, 0.06), V(0.052, 2.6, 0.035), V(0.05, 3.4, 0.032), V(0.05, POLE - 0.2, 0.032)]), 40, 0.009, 6), C.seal);
  for (const y of [2.0, 2.24, 2.7, 3.05, 3.4, 3.75]) K.add(g, new THREE.TorusGeometry(y < 2.4 ? 0.07 : 0.054, 0.005, 5, 14).rotateX(N / 2), C.zincDark, 0, y, 0);
  return g;
}

// A loudspeaker horn, its mouth towards +z: the flare inside and out, a rolled lip, the bell that sends the sound back and
// forth before it comes out, and the driver in its finned case behind.
function horn(g, side) {
  const h = new THREE.Group(), r = (t) => 0.034 + 0.216 * Math.pow(t, 2.1), out = [], inn = []; for (let i = 0; i <= 12; i++) { const t = i / 12; out.push([r(t) + 0.006, t * 0.36]); inn.push([r(1 - t), (1 - t) * 0.36]); }
  const lay = (geo, c, z = 0) => K.add(h, geo.rotateX(N / 2), c, 0, 0, z);
  lay(lathe(out, 32), C.horn); lay(lathe([...inn, [0, 0.0]], 32), C.hornIn); K.add(h, new THREE.TorusGeometry(0.254, 0.0085, 8, 36), C.horn, 0, 0, 0.36);
  lay(lathe([[0.03, 0.02], [0.05, 0.1], [0.088, 0.2], [0.094, 0.216], [0.09, 0.228], [0.07, 0.24], [0.03, 0.25], [0, 0.252]], 24), C.horn); P.cyl(h, C.bolt, 0.012, 0.012, 0.012, 0, 0, 0.254, N / 2, 0, 0, 6); // the bell
  for (let i = 0; i < 3; i++) { const a = i / 3 * N * 2 + 0.5; P.box(h, C.cast, 0.1, 0.006, 0.02, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.17, 0, 0, a); }
  lay(lathe([[0, -0.17], [0.05, -0.168], [0.068, -0.155], [0.07, -0.14], [0.07, -0.03], [0.058, -0.012], [0.04, 0], [0.036, 0.03]], 22), C.cast); for (let i = 0; i < 4; i++) K.add(h, new THREE.CylinderGeometry(0.078, 0.078, 0.009, 22).rotateX(N / 2), C.cast, 0, 0, -0.135 + i * 0.027);
  for (let i = 0; i < 4; i++) { const a = i * N / 2 + 0.78; P.cyl(h, C.bolt, 0.006, 0.006, 0.012, Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.17, N / 2, 0, 0, 6); }
  // the yoke it is tilted in, with a wing bolt either side
  for (const s of [-1, 1]) { P.box(h, C.zinc, 0.006, 0.05, 0.17, s * 0.09, 0, -0.03); P.cyl(h, C.bolt, 0.017, 0.017, 0.014, s * 0.099, 0, 0.02, 0, 0, N / 2, 8); P.box(h, C.bolt, 0.008, 0.045, 0.012, s * 0.11, 0, 0.02, 0.5); }
  P.box(h, C.zinc, 0.186, 0.05, 0.006, 0, 0, -0.115); // (behind the driver's fins)
  h.rotation.set(side > 0 ? 0.07 : -0.07, side > 0 ? 0 : N, 0, 'YXZ'); h.rotation.x = 0.07; h.position.set(0, 0.0, side * 0.235); g.add(h);
}
function head() {
  const g = new THREE.Group();
  // the clamp on the mast's end and the arm across it
  K.add(g, lathe([[0, 0.07], [0.055, 0.07], [0.062, 0.06], [0.062, -0.24], [0.055, -0.25], [0.05, -0.25]], 18), C.cast); for (const y of [-0.19, -0.08]) for (const s of [-1, 1]) bolt(g, s * 0.066, y, 0, 0, N / 2, 0.012);
  P.box(g, C.zinc, 0.07, 0.05, 0.26, 0, 0, 0); for (const s of [-1, 1]) horn(g, s);
  // the junction box, and a lead round to each driver
  P.box(g, C.cab, 0.13, 0.16, 0.09, 0.125, -0.06, 0); P.box(g, C.cabDark, 0.012, 0.14, 0.075, 0.194, -0.06, 0); for (const y of [-0.12, 0]) for (const z of [-0.028, 0.028]) bolt(g, 0.202, y, z, 0, N / 2, 0.006);
  const V = (x, y, z) => new THREE.Vector3(x, y, z); for (const s of [-1, 1]) K.add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.125, -0.13, s * 0.03), V(0.13, -0.2, s * 0.06), V(0.09, -0.19, s * 0.12), V(0.05, -0.06, s * 0.13)]), 14, 0.007, 6), C.seal);
  // the strobe: its mount, a gasket, the lamp inside, and the wire cage over the dome
  P.cyl(g, C.zinc, 0.024, 0.024, 0.09, 0, 0.11, 0, 0, 0, 0, 12); K.add(g, lathe([[0, 0.0], [0.05, 0.0], [0.095, 0.018], [0.1, 0.03], [0.1, 0.052], [0.092, 0.06], [0, 0.06]], 26).translate(0, 0.15, 0), C.cast); K.add(g, new THREE.TorusGeometry(0.083, 0.008, 6, 26).rotateX(N / 2), C.seal, 0, 0.213, 0);
  P.cyl(g, COL.white, 0.022, 0.03, 0.03, 0, 0.225, 0, 0, 0, 0, 14); P.cyl(g, COL.lamp, 0.013, 0.013, 0.075, 0, 0.272, 0, 0, 0, 0, 10);
  for (const [y, r] of [[0.25, 0.101], [0.31, 0.099]]) K.add(g, new THREE.TorusGeometry(r, 0.0035, 5, 28).rotateX(N / 2), C.zinc, 0, y, 0);
  for (let i = 0; i < 4; i++) { const pts = []; for (let k = 0; k <= 12; k++) { const a = k / 12 * N; pts.push(V(Math.cos(a) * 0.1, 0.205 + Math.pow(Math.sin(a), 0.7) * 0.186, 0)); } K.add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.0035, 5).rotateY(i * N / 4), C.zinc); }
  return g;
}
// a ribbed glass dome; broken, only a jagged stump of it
function dome() { const p = []; for (let i = 0; i <= 16; i++) p.push([0.077 + (i & 1) * 0.0028, 0.212 + i * 0.0068]); for (let i = 1; i <= 7; i++) { const a = i / 7 * N / 2; p.push([Math.cos(a) * 0.077, 0.3208 + Math.sin(a) * 0.045]); } return lathe(p, 30); }
function stump() { const q = lathe([[0.075, 0.212], [0.0785, 0.212], [0.0785, 0.25], [0.075, 0.25]], 22), A = q.attributes.position; for (let i = 0; i < A.count; i++) if (A.getY(i) > 0.24) { const a = Math.atan2(A.getZ(i), A.getX(i)); A.setY(i, 0.232 + 0.032 * Math.abs(Math.sin(a * 5.3 + 1) * Math.sin(a * 2.1))); } q.computeVertexNormals(); return q; }

let made = null;
export function alarmShapes() { return made || (made = { post: withLods(bakeGeometry(post()), HULL), head: withLods(bakeGeometry(head()), HULL), dome: dome(), stump: stump() }); }
