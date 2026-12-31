// The night vision on a helmet: an AN/PVS-31A after photographs of it, hung from a folding arm on the helmet's front mount.
//  - the foot (buildNods' group) stays on the mount, whatever the goggles do;
//  - the arm turns about a pin in the foot, and the goggles about a pin at the arm's other end: up, the arm is folded back along the
//    helmet and the tubes stand upright over the brow; down, the tubes are level before his eyes.
// All in the head bone's frame (its pivot at the origin, -z ahead, y up), in metres. Sizes of the goggles are off the photographs,
// scaled by the 64 mm between the tubes, their length by the maker's own 119 mm (4.7 x 4.2 x 3.4 in).
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { dress } from './surface.js';
import { NODS_AT } from './operator.js';

// He keeps both hands on his rifle and throws them down, or back up, with his head: it draws back a little the other way, snaps over and
// stops dead, and the goggles, left behind at first, swing on by their own weight till they lock. When each of these is, in seconds:
const T = { snap: 0.1, swing: 0.16, stop: 0.21, lock: 0.28, back: 0.3, end: 0.6 };
const NOD = [{ wind: -0.09, far: 0.42 }, { wind: 0.1, far: -0.56 }]; // how far the head goes, up and down (radians)
const FLIP = 0.32; // seconds, where there is no such nod
const PIN = [0, -0.007, -0.026]; // the arm's pin in the foot, from the middle of the mount's face
const ARM = [0, -0.0135, -0.029]; // from there to the goggles' pin, when they are down
const LONG = 1.145; // (drawn 104 mm long)
const DROP = 0.0705; // the tubes hang this far under their pin
const ARM_UP = 2.05, UP = 1.7; // how far the arm, and the goggles with it, are turned when up

const BLACK = '#3b3d40', RUBBER = '#26272a', STEEL = '#55585b', BRASS = '#7d6a3c';
const V2 = (x, y) => new THREE.Vector2(x, y);
// a block with its edges taken off
export function block(w, h, d, r = 0.003, b = 0.0008) {
  const x = w / 2 - b, y = h / 2 - b, s = new THREE.Shape(); r = Math.min(r, x * 0.98, y * 0.98);
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 3 }).translate(0, 0, -d / 2 + b);
}
// turned on a lathe about z: [radius, z] from the back to the front
export const turned = (P, n = 20) => new THREE.LatheGeometry(P.map(([r, z]) => V2(r, z)).reverse(), n).rotateX(Math.PI / 2);
// a grip ring about z: `n` broad lands with narrow grooves between them
export function grip(r, len, n, deep = 0.001) {
  const s = new THREE.Shape(), a = (Math.PI * 2) / n; for (let i = 0; i < n; i++) for (const [t, q] of [[0, r], [0.7, r], [0.76, r - deep], [0.94, r - deep]]) { const x = Math.cos((i + t) * a) * q, y = Math.sin((i + t) * a) * q; if (i || t) s.lineTo(x, y); else s.moveTo(x, y); }
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}
// a flat link in the plane of the side view, from a to b ([y, z]), thicker at a
function link(a, b, ra, rb, w) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = new THREE.Shape(), k = Math.asin((ra - rb) / l), N = 6;
  for (let i = 0; i <= N; i++) { const t = Math.PI / 2 - k + (Math.PI + 2 * k) * (i / N), x = Math.cos(t) * ra, y = Math.sin(t) * ra; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  for (let i = 0; i <= N; i++) { const t = -Math.PI / 2 + k + (Math.PI - 2 * k) * (i / N); s.lineTo(l + Math.cos(t) * rb, Math.sin(t) * rb); }
  const h = new THREE.Path(); h.absellipse(l * 0.52, 0, l * 0.17, rb * 0.42, 0, Math.PI * 2, true); s.holes.push(h); // (skeletonised)
  // the shape's x runs from a to b, its thickness along the head's x
  const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.001, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0005, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -w / 2 + 0.0005);
  const d = new THREE.Vector3(0, b[0] - a[0], b[1] - a[1]).normalize(), X = new THREE.Vector3(1, 0, 0);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(d, new THREE.Vector3().crossVectors(X, d), X)).translate(0, a[0], a[1]);
}
const pin = (r, w, n = 14) => new THREE.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2);
// what one moving part is made of, joined, every face in its own colour
class Part {
  constructor() { this.l = []; }
  add(g, col, x = 0, y = 0, z = 0) {
    g = toCreasedNormals(g.translate(x, y, z), 0.7); g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new THREE.Color(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.l.push(g); return this;
  }
  mesh(mat, shadow = true, long = 1) { const m = new THREE.Mesh(mergeGeometries(this.l).scale(1, 1, long), mat); m.castShadow = shadow; return m; }
}

function foot() { // its stem goes well into the helmet's mount, so that it still holds when the whole is drawn forward for a diving mask
  const p = new Part(); p.add(block(0.0245, 0.031, 0.036, 0.003), BLACK, 0, 0, 0.0085); p.add(block(0.033, 0.0385, 0.0062, 0.005), BLACK, 0, 0.0004, -0.0082);
  p.add(block(0.0165, 0.007, 0.009, 0.002), STEEL, 0, 0.0195, -0.0125); // the release at the top
  for (const s of [-1, 1]) p.add(link([PIN[1] - 0.001, -0.0075], [PIN[1], PIN[2]], 0.0088, 0.0066, 0.0036), BLACK, s * 0.0137);
  return p.add(pin(0.0032, 0.0345), STEEL, 0, PIN[1], PIN[2]).add(grip(0.0062, 0.0055, 9, 0.0007).rotateY(Math.PI / 2), RUBBER, 0.0185, PIN[1], PIN[2]);
}
function arm() {
  const p = new Part(), to = [ARM[1], ARM[2]]; for (const s of [-1, 1]) p.add(link([0, 0], to, 0.0074, 0.0062, 0.0042), BLACK, s * 0.0092);
  p.add(block(0.0162, 0.0082, 0.0074, 0.002).rotateX(Math.PI / 4), BLACK, 0, to[0] * 0.27, to[1] * 0.27);
  return p.add(pin(0.0029, 0.0262), STEEL, 0, ...to).add(grip(0.0054, 0.0046, 8, 0.0007).rotateY(Math.PI / 2), RUBBER, -0.0145, ...to);
}
// The goggles: here the tubes' axes are at height 0 and the pin at DROP
function goggles() {
  const p = new Part();
  p.add(link([DROP, 0], [0.0632, 0.0004], 0.0058, 0.0053, 0.0128), BLACK).add(block(0.0335, 0.0062, 0.037, 0.002), BLACK, 0, 0.0621, 0); // the shoe they are clipped into, its lever at the side
  p.add(block(0.0046, 0.0048, 0.021, 0.0015), STEEL, 0.0182, 0.0624, -0.004);
  { const s = new THREE.Shape(); s.moveTo(-0.0085, -0.0165).lineTo(0.0085, -0.0165).lineTo(0.0142, -0.0085).lineTo(0.0142, 0.0125).lineTo(-0.0142, 0.0125).lineTo(-0.0142, -0.0085).closePath(); // the dovetail plate, with its nose cut to a point
    p.add(new THREE.ExtrudeGeometry(s, { depth: 0.0034, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0008, bevelSegments: 1 }).rotateX(Math.PI / 2), STEEL, 0, 0.0587, -0.0065); }
  p.add(block(0.0172, 0.0095, 0.021, 0.002), BLACK, 0, 0.0515, -0.0045); // its neck
  p.add(block(0.0292, 0.0275, 0.0385, 0.006, 0.0014), BLACK, 0, 0.0365, -0.0066); // the housing in the middle
  p.add(turned([[0, 0.0155], [0.0105, 0.0155], [0.0122, 0.0135], [0.0122, -0.0275], [0, -0.0275]], 18), BLACK, 0, 0.0186, 0); // the battery's chamber under it, and its screw cap on a strap
  p.add(grip(0.0129, 0.0105, 14, 0.0009), RUBBER, 0, 0.0186, -0.0318).add(turned([[0.0112, -0.036], [0.0112, -0.0382], [0.0096, -0.0394], [0, -0.0394]], 18), RUBBER, 0, 0.0186, 0);
  p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.0006, 0.0072, -0.0335], [0.001, 0.0005, -0.0345], [0.0012, -0.0045, -0.0315], [0.0008, -0.0022, -0.024], [0, 0.0074, -0.018]].map((q) => new THREE.Vector3(...q))), 9, 0.0017, 5), RUBBER);
  p.add(grip(0.0068, 0.0088, 10, 0.0008), RUBBER, 0, 0.0424, -0.0294).add(turned([[0.0052, -0.0325], [0.0052, -0.0347], [0.0042, -0.0355], [0, -0.0355]], 12), BLACK, 0, 0.0424, 0); // the switch, and gain
  p.add(turned([[0, 0.0172], [0.0036, 0.0172], [0.0036, 0.013]], 10), STEEL, 0.0068, 0.0405, 0); // the socket for the battery pack's lead
  for (const s of [-1, 1]) {
    const x = s * 0.032;
    p.add(block(0.0262, 0.0128, 0.0235, 0.003), BLACK, s * 0.0232, 0.0343, -0.0052); // the bridge out to the hinge
    p.add(turned([[0, 0.0115], [0.0062, 0.0115], [0.0074, 0.0102], [0.0074, -0.0208], [0.0062, -0.0221], [0, -0.0221]], 14), BLACK, s * 0.0368, 0.0331, 0);
    for (const z of [0.0088, -0.0188]) p.add(turned([[0.0070, z + 0.0006], [0.0078, z + 0.0006], [0.0078, z - 0.0006], [0.0070, z - 0.0006]], 14), BRASS, s * 0.0368, 0.0331, 0); // the witness lines on it
    p.add(grip(0.0064, 0.0102, 10, 0.0008).rotateY(Math.PI / 2), RUBBER, s * 0.0482, 0.0318, -0.0049).add(pin(0.0042, 0.0062, 10), STEEL, s * 0.0418, 0.0318, -0.0049); // the hinge's knob
    p.add(block(0.0132, 0.0235, 0.0262, 0.003), BLACK, s * 0.0347, 0.0206, -0.0053); // and down from it to the tube
    // the tube: eyepiece with its focus ring behind, plain barrel, collar, grooved focus ring and the objective's bezel ahead
    p.add(turned([[0.0126, 0.0445], [0.0134, 0.0498], [0.0162, 0.0503], [0.0172, 0.0488], [0.0172, 0.0462], [0.0184, 0.0452], [0.0184, 0.0318], [0.0174, 0.0306], [0.0174, 0.0266], [0.0154, 0.0246], [0.0154, -0.0202], [0.0170, -0.0216], [0.0170, -0.0262], [0.0158, -0.0274], [0.0158, -0.0478], [0.0166, -0.0486], [0.0166, -0.0510], [0.0156, -0.0520], [0.0136, -0.0520], [0.0126, -0.0462]], 20), BLACK, x);
    p.add(grip(0.0188, 0.0078, 18, 0.0009), RUBBER, x, 0, 0.0386);
    for (const z of [-0.0322, -0.0422]) p.add(grip(0.0178, 0.0086, 14, 0.0015), RUBBER, x, 0, z);
  }
  return p;
}
// The coated glass: a blue sheen, brighter low down, dark at the rim
function glasses() {
  const l = [], rim = new THREE.Color('#04050a'), mid = new THREE.Color('#111c46'), low = new THREE.Color('#2a4a94'), c = new THREE.Color();
  for (const s of [-1, 1]) for (const [z, way, dim] of [[-0.0478, -1, 1], [0.0462, 1, 0.45]]) {
    const g = new THREE.SphereGeometry(0.024, 18, 5, 0, Math.PI * 2, 0, 0.568).rotateX(way * Math.PI / 2), P = g.attributes.position, a = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), r = Math.hypot(x, y) / 0.0129; c.copy(mid).lerp(low, THREE.MathUtils.smoothstep(-y / 0.0129, 0.05, 0.6)).lerp(rim, THREE.MathUtils.smoothstep(r, 0.66, 0.9)).multiplyScalar(dim).toArray(a, i * 3); }
    g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); l.push(g.translate(s * 0.032, 0, z - way * 0.0232));
  }
  return mergeGeometries(l).scale(1, 1, LONG);
}

let kit = null; // (both men's are the same shapes)
export function buildNods() {
  if (!kit) {
    const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0 }); dress(body, 'paint', { tile: 0.25 });
    kit = { foot: foot().mesh(body, false), arm: arm().mesh(body, false), gog: goggles().mesh(body, true, LONG), glass: new THREE.Mesh(glasses(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0 })) };
  }
  const root = new THREE.Group(), a = new THREE.Group(), g = new THREE.Group(), hung = [kit.gog.clone(), kit.glass.clone()];
  root.add(kit.foot.clone(), a); a.position.set(...PIN); a.add(kit.arm.clone(), g); g.position.set(...ARM); for (const m of hung) { m.position.y = -DROP; g.add(m); }
  root.userData = { a, g }; return root;
}
const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
function nodAt(t, way, from) {
  const { wind, far } = NOD[way];
  if (t < 0) return from; if (t < T.snap) return from + (wind - from) * sm(t / T.snap);
  if (t < T.stop) return wind + (far - wind) * ((t - T.snap) / (T.stop - T.snap)) ** 1.6;
  return far * (1 - sm((t - T.back) / (T.end - T.back))) * (t < T.back ? 1 - 0.09 * Math.sin(Math.PI * (t - T.stop) / (T.back - T.stop)) : 1);
}
// One man's goggles, for this moment: o.nodT goes to `want` (1 down, 0 up), o.nod is how far his head is thrown (Actor.updateModel puts it on).
// wait: how much later than asked he starts. Gives how far down they hang.
export function flipNods(o, want, dt, wait = 0) {
  if (o.nodTo !== want) { o.nodAge = o.nodTo !== undefined && o.nodT !== want && o.alive ? -wait : null; o.nodFrom = o.nod || 0; o.nodTo = want; }
  if (!o.alive) o.nodAge = null;
  if (o.nodAge === null) { o.nodT = want ? Math.min(1, o.nodT + dt / FLIP) : Math.max(0, o.nodT - dt / FLIP); o.nod = Math.abs(o.nod || 0) < 0.002 ? 0 : o.nod * Math.exp(-12 * dt); } else {
    const t = o.nodAge += dt, u = Math.min(1, Math.max(0, (t - T.swing) / (T.lock - T.swing)));
    o.nodT = want ? Math.max(o.nodT, u) : Math.min(o.nodT, 1 - u); o.nod = nodAt(t, want, o.nodFrom); if (t >= T.end) o.nodAge = null;
  }
  return want ? o.nodT ** 1.8 : 1 - (1 - o.nodT) ** 1.8; // (faster and faster, into the stop)
}
// e: how far down they are (0 to 1); under: clear of a diving mask
export function poseNods(model, nods, e, under) {
  const { a, g } = nods.userData, at = model.look.sh ? NODS_AT.now : NODS_AT.old; nods.position.set(at[0], at[1], at[2] - (under ? 0.018 * e : 0));
  a.rotation.x = ARM_UP * (1 - e); g.rotation.x = UP * (1 - e) - a.rotation.x;
}
