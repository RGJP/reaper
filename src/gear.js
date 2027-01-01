// Small kit the operator takes out for a job: a demolition charge and a rugged tactical phone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dress } from './surface.js';
import { chamfer } from './body.js';
import * as P from './props.js';
import { soft, rings } from './softgoods.js';

const lambert = (color, scan = 'rubber') => dress(new THREE.MeshLambertMaterial({ color }), scan, { tile: 0.25 });
const box = (g, w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
const cyl = (g, r, h, x, y, z, mat, seg = 8) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };

let M = null;
const mats = () => M || (M = {
  wrap: lambert('#6b6a4c', 'canvas'), tape: lambert('#2b2c27', 'nylon'), det: lambert('#1d1f1c'), steel: lambert('#8c9093', 'paint'),
  wireR: lambert('#9b2a20'), wireB: lambert('#23262e'), label: lambert('#c9b98c'),
  led: new THREE.MeshBasicMaterial({ color: '#ff2a12' }), ledOff: lambert('#3a0d08'),
  key: lambert('#4a4c48'), keyGo: lambert('#5c7a4a'), guard: lambert('#9b2318', 'paint'),
  phone: lambert('#1c1d1b'), bumper: lambert('#3b3e34'),
});

// How a charge is set, in seconds from its start: out of the pouch, pressed down hard so that it holds, the delay typed in on the
// timer (time, key), the cover over the arming switch flipped up and the switch thrown. Heard in campaign.js, seen in healanim.js.
export const SET = { time: 3.7, pouch: 0.1, out: 0.55, press: 1.42, keys: [[1.86, 10], [2.06, 10], [2.24, 10], [2.5, 8], [2.8, 11]], cover: 3.02, arm: 3.2 };

// The virus samples (4.2 s): two latches, the lid up, three vials out of the foam one after the other into a padded pouch, the pouch shut and
// put away. Seconds from the start; and in the case's own metres (its front towards him, +z) where each of them stands.
export const KIT = { time: 4.2, latch: [0.42, 0.55], lid: 0.68, pouch: 1.14, from: 1.4, each: 0.66, grab: 0.24, drop: 0.58, shut: 3.42, stow: 3.68, slot: [0.11, 0, -0.11], z: 0.045, foam: 0.105, stand: 0.62 };
export function sampleVial(g, i, x, y, z) { // its foot at y
  P.cyl(g, '#b9c3c2', 0.0145, 0.0135, 0.076, x, y + 0.038, z, 0, 0, 0, 14); P.cyl(g, '#d8d5c6', 0.0151, 0.0149, 0.03, x, y + 0.05, z, 0, 0, 0, 14); P.cyl(g, i === 1 ? '#3f6377' : '#8f3a2c', 0.0168, 0.0168, 0.022, x, y + 0.087, z, 0, 0, 0, 14);
}
export function makePouch() { // olive, padded, its mouth up and its flap hinged at the far edge. Its middle at 0. Returns { group, flap, vial }
  const m = mats(), g = new THREE.Group(), B = (w, h, d, x, y, z, mat, at = g, c = 0.006) => { const q = new THREE.Mesh(chamfer(w, h, d, c), mat); q.position.set(x, y, z); q.castShadow = true; at.add(q); return q; };
  B(0.15, 0.15, 0.066, 0, 0, 0, m.wrap, g, 0.014); B(0.126, 0.006, 0.044, 0, 0.0735, 0, m.det, g, 0.002); B(0.03, 0.12, 0.004, 0, -0.01, 0.0335, m.tape, g, 0.001); B(0.152, 0.012, 0.068, 0, -0.045, 0, m.tape, g, 0.004);
  const flap = new THREE.Group(); flap.position.set(0, 0.078, -0.031); g.add(flap); B(0.146, 0.008, 0.07, 0, 0.004, 0.035, m.wrap, flap, 0.003); B(0.04, 0.045, 0.006, 0, -0.018, 0.0705, m.tape, flap, 0.002);
  const vial = [0, 1, 2].map((i) => { const q = new THREE.Group(); sampleVial(q, i, 0, -0.087, 0); q.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return q; }); // (held by the cap)
  return { group: g, flap, vial };
}

// Two demolition blocks in their olive wrappers, side by side and strapped with tape, and on them a firing timer: a sealed box
// with a display, twelve rubber keys, a covered arming switch and a lamp, its two leads running to the caps in the ends of the
// blocks. Lies flat, its long side along x, its base at y = 0, read from +z.
// Returns { group, led, on, off, cover, key(i): where a key is, show(text) }.
const KEY = (i) => [-0.03 + (i % 3) * 0.0155, 0.0835, 0.0 + Math.floor(i / 3) * 0.0105];
let still = null, labelMat = null;
export function makeC4() {
  const m = mats(), g = new THREE.Group();
  if (!still) { // all that does not move, merged once: one mesh for each of its few materials
    const by = new Map(), put = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { geo = geo.index ? geo.toNonIndexed() : geo.clone(); if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); if (!by.has(mat)) by.set(mat, []); by.get(mat).push(geo); };
    const B = (w, h, d, c = 0.004) => chamfer(w, h, d, c);
    for (const s of [-1, 1]) { put(B(0.28, 0.048, 0.074, 0.007), m.wrap, 0, 0.024, s * 0.0385, 0, s * 0.006); for (const e of [-1, 1]) put(B(0.006, 0.04, 0.066, 0.002), m.wrap, e * 0.1425, 0.026, s * 0.0385, 0, 0, e * 0.22); } // the wrapper folded over at the ends
    for (const [x, r] of [[-0.098, 0.03], [0.102, -0.045]]) { put(B(0.047, 0.003, 0.157, 0.001), m.tape, x, 0.0495, 0, 0, r); for (const e of [-1, 1]) put(B(0.047, 0.05, 0.003, 0.001), m.tape, x + e * r * -0.078, 0.025, e * 0.0775, 0, r); }
    // the timer in its rubber boot
    put(B(0.122, 0.02, 0.092, 0.005), m.bumper, 0, 0.059, 0.004); put(B(0.112, 0.026, 0.082, 0.004), m.det, 0, 0.068, 0.004);
    put(B(0.062, 0.003, 0.024, 0.001), m.steel, -0.0145, 0.0815, -0.0185); // the display's frame
    for (let i = 0; i < 12; i++) { const [x, , z] = KEY(i); put(B(0.0125, 0.0045, 0.008, 0.0012), i === 11 ? m.keyGo : m.key, x, 0.0825, z); }
    for (const [x, z] of [[-0.052, -0.033], [0.052, -0.033], [-0.052, 0.041], [0.052, 0.041]]) put(new THREE.CylinderGeometry(0.0028, 0.0028, 0.003, 8), m.steel, x, 0.0815, z); // screws
    put(B(0.02, 0.004, 0.034, 0.001), m.steel, 0.037, 0.082, 0.018); put(new THREE.CylinderGeometry(0.0018, 0.0024, 0.013, 8), m.steel, 0.037, 0.089, 0.018, 0.45); // the switch on its plate
    put(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 12), m.steel, 0.037, 0.082, -0.02); // round the lamp
    // leads: out of the box's side, over the tape and down into a cap pushed into each block's end
    for (const [s, mat] of [[-1, m.wireR], [1, m.wireB]]) {
      const c = new THREE.CatmullRomCurve3([[s * 0.056, 0.066, -0.01], [s * 0.078, 0.074, -0.002], [s * 0.112, 0.062, s * 0.02], [s * 0.148, 0.05, s * 0.036], [s * 0.158, 0.034, s * 0.038], [s * 0.145, 0.027, s * 0.038]].map((q) => new THREE.Vector3(...q)));
      put(new THREE.TubeGeometry(c, 26, 0.0021, 6), mat, 0, 0, 0); put(new THREE.CylinderGeometry(0.0036, 0.0036, 0.024, 10), m.steel, s * 0.151, 0.027, s * 0.038, 0, 0, Math.PI / 2);
      put(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 10), m.det, s * 0.059, 0.066, -0.01, 0, 0, Math.PI / 2);
    }
    still = [...by].map(([mat, list]) => [mergeGeometries(list.map((q) => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; })), mat]);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#5f5f43'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#d2b84a'; x.font = 'bold 17px Arial'; x.fillText('CHARGE, DEMOLITION', 10, 23); x.fillText('BLOCK  M112', 10, 43); x.font = '11px Arial'; x.fillText('1 1/4 LB   COMP C-4', 10, 58); x.fillStyle = 'rgba(40,38,24,0.35)'; for (let i = 0; i < 60; i++) x.fillRect(Math.random() * 256, Math.random() * 64, 1 + Math.random() * 9, 1);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; labelMat = new THREE.MeshLambertMaterial({ map: t });
  }
  for (const [geo, mat] of still) { const q = new THREE.Mesh(geo, mat); q.castShadow = true; g.add(q); }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.026), labelMat); label.rotation.x = -Math.PI / 2; label.position.set(0, 0.0486, 0.0615); g.add(label);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 10, 6, 0, 7, 0, Math.PI / 2), m.ledOff); led.position.set(0.037, 0.084, -0.02); g.add(led);
  const cover = new THREE.Group(); cover.position.set(0.037, 0.084, 0.002); g.add(cover); const lid = new THREE.Mesh(chamfer(0.015, 0.014, 0.03, 0.002), m.guard); lid.position.set(0, 0.007, 0.0155); lid.castShadow = true; cover.add(lid); // the red cover, hinged at its far end
  // the display: dark figures on a grey-green glass
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 44; const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.054, 0.0185), new THREE.MeshLambertMaterial({ map: tex, emissive: '#26301f' })); lcd.rotation.x = -Math.PI / 2; lcd.position.set(-0.0145, 0.0833, -0.0185); g.add(lcd);
  let shown = null; const show = (text) => { if (text === shown) return; shown = text; x.fillStyle = text ? '#94a083' : '#6d7664'; x.fillRect(0, 0, 128, 44); x.font = 'bold 34px Consolas, monospace'; x.textAlign = 'center'; x.fillStyle = 'rgba(30,38,26,0.10)'; x.fillText('88:88', 64, 34); if (text) { x.fillStyle = '#161c12'; x.fillText(text, 64, 34); } tex.needsUpdate = true; };
  show('');
  return { group: g, led, on: m.led, off: m.ledOff, cover, key: KEY, show, dispose() { tex.dispose(); lcd.material.dispose(); } };
}

// A rugged phone: dark body, thick corners, and a screen with a map, own and marked positions and,
// while downloading, a growing bar. Screen faces +z. Returns { group, bar } so the bar can grow.
let screenTex = null;
function mapTexture() {
  if (screenTex) return screenTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#26301f'; x.fillRect(0, 0, 64, 128);
  x.fillStyle = '#3b4a2c';
  for (let i = 0; i < 14; i++) { x.beginPath(); x.ellipse(Math.random() * 64, 12 + Math.random() * 100, 6 + Math.random() * 14, 4 + Math.random() * 10, Math.random() * 3, 0, 7); x.fill(); }
  x.strokeStyle = '#8b8063'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(0, 90); x.bezierCurveTo(20, 70, 40, 100, 64, 60); x.stroke(); // a road
  x.strokeStyle = 'rgba(160,190,150,0.25)'; x.lineWidth = 0.6;
  for (let i = 8; i < 64; i += 10) { x.beginPath(); x.moveTo(i, 10); x.lineTo(i, 118); x.stroke(); }
  for (let i = 10; i < 118; i += 10) { x.beginPath(); x.moveTo(0, i); x.lineTo(64, i); x.stroke(); }
  x.fillStyle = '#2f6fe0'; x.beginPath(); x.arc(30, 80, 3.2, 0, 7); x.fill();
  x.fillStyle = '#e2392b';
  for (const [a, b] of [[14, 40], [44, 32], [50, 52], [22, 58], [38, 46]]) x.fillRect(a - 2.5, b - 2.5, 5, 5);
  x.fillStyle = '#0c0f0b'; x.fillRect(0, 0, 64, 9); x.fillRect(0, 112, 64, 16);
  x.fillStyle = '#9fb59a'; x.fillRect(3, 3, 18, 3); x.fillRect(48, 3, 13, 3);
  x.fillStyle = '#2a3326'; x.fillRect(4, 117, 56, 6);
  screenTex = new THREE.CanvasTexture(c); screenTex.colorSpace = THREE.SRGBColorSpace;
  return screenTex;
}
// Wire cutters, jaws up, a hand's length and a half: two forged arms on one bolt, their grips in black rubber. squeeze(k): 0 open, 1 shut
// several shapes of one material as one mesh: [shape, x, y, z, rx, ry, rz]
const fuse = (mat, list) => new THREE.Mesh(mergeGeometries(list.map(([q, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) => { const k = q.index ? q.toNonIndexed() : q.clone(); for (const n of Object.keys(k.attributes)) if (n !== 'position' && n !== 'normal') k.deleteAttribute(n); return k.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); })), mat);
const plateOf = (pts, d, bev = 0) => { const k = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? k.lineTo(x, y) : k.moveTo(x, y))); return new THREE.ExtrudeGeometry(k, { depth: d - bev * 2, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelOffset: -bev, bevelSegments: 1 }).translate(0, 0, -d / 2 + bev); };
export function makeCutters() { // forged jaws that meet along the middle, bowed handles in rubber grips with a flared end
  const m = mats(), g = new THREE.Group(), arms = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); g.add(a); arms.push(a); const f = (l) => (s > 0 ? l : l.map(([x, y]) => [-x, y]).reverse()), along = (l) => new THREE.CatmullRomCurve3(l.map(([x, y]) => new THREE.Vector3(s * x, y, 0)));
    a.add(fuse(m.steel, [[plateOf(f([[-0.0004, 0.055], [-0.006, 0.05], [-0.0115, 0.038], [-0.0135, 0.022], [-0.0125, 0.006], [-0.004, -0.014], [0.009, -0.03], [0.015, -0.022], [0.0125, 0.0], [0.006, 0.011], [-0.0004, 0.015]]), 0.011, 0.0018), 0, 0, s * 0.0012], [new THREE.TubeGeometry(along([[0.0085, -0.018], [0.0125, -0.05], [0.0195, -0.088], [0.0235, -0.115]]), 8, 0.0062, 7)]]));
    a.add(fuse(m.tape, [[new THREE.TubeGeometry(along([[0.0185, -0.088], [0.0235, -0.115], [0.0275, -0.15], [0.03, -0.185], [0.0305, -0.212]]), 8, 0.0102, 9)], [new THREE.CylinderGeometry(0.0125, 0.0108, 0.007, 10), s * 0.0188, -0.09, 0, 0, 0, s * 0.16], [new THREE.SphereGeometry(0.0128, 10, 6).scale(1, 0.62, 1), s * 0.0305, -0.213, 0]]));
  }
  g.add(fuse(m.steel, [[new THREE.CylinderGeometry(0.0085, 0.0085, 0.0165, 12).rotateX(Math.PI / 2)], [new THREE.CylinderGeometry(0.0058, 0.0058, 0.0205, 6).rotateX(Math.PI / 2)]]));
  return { group: g, squeeze(k) { arms[0].rotation.z = -0.2 * (1 - k); arms[1].rotation.z = 0.2 * (1 - k); } };
}
export function makePhone() {
  const m = mats(), g = new THREE.Group();
  box(g, 0.078, 0.152, 0.014, 0, 0, 0, m.phone);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) box(g, 0.018, 0.022, 0.02, sx * 0.034, sy * 0.069, 0, m.bumper);
  box(g, 0.05, 0.035, 0.01, 0, -0.03, -0.011, m.bumper); // the chest-mount plate
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.132), new THREE.MeshBasicMaterial({ map: mapTexture() }));
  scr.position.z = 0.0075; g.add(scr);
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.054, 0.004), new THREE.MeshBasicMaterial({ color: '#59d36a' }));
  bar.geometry.translate(0.027, 0, 0); bar.position.set(-0.027, -0.0535, 0.008); g.add(bar);
  return { group: g, bar };
}

// A small folding recon quadcopter. Front is -z. set(open, spin): open 0 folded along the body,
// 1 arms out; spin is how far the rotors have turned (they blur into discs once up to speed).
export function makeDrone() {
  const g = new THREE.Group(), shell = lambert('#2c2f2a'), olive = lambert('#4c5239'), black = lambert('#141514'), glass = lambert('#2a3a48');
  // a body that narrows towards its nose, the battery let into its back, vents, the camera in its yoke, sensors, feet
  const hull = [[-0.118, 0.026, 0.014, 0, -0.002, 3], [-0.108, 0.036, 0.021, 0, 0, 3.4], [-0.06, 0.045, 0.027, 0, 0, 4], [0.055, 0.045, 0.0275, 0, 0, 4], [0.1, 0.038, 0.024, 0, 0, 3.6], [0.112, 0.028, 0.016, 0, 0, 3]];
  g.add(fuse(shell, [[rings(hull, 16).rotateX(Math.PI / 2)], [soft(0.034, 0.008, 0.05, 0.003), 0, 0.027, -0.066], ...[-0.03, 0.03].map((x) => [soft(0.006, 0.022, 0.03, 0.002), x * 0.72, -0.046, -0.094]), ...[-1, 1].map((e) => [soft(0.008, 0.02, 0.014, 0.003), e * 0.03, -0.045, 0.075])]));
  g.add(fuse(olive, [[soft(0.066, 0.022, 0.135, 0.007), 0, 0.0235, 0.03]]));
  g.add(fuse(black, [[new THREE.BoxGeometry(0.05, 0.002, 0.004), 0, 0.0465, 0.09], [new THREE.BoxGeometry(0.018, 0.003, 0.008), 0, 0.0465, 0.07], [new THREE.SphereGeometry(0.0185, 12, 9), 0, -0.036, -0.096], [new THREE.CylinderGeometry(0.0115, 0.0135, 0.014, 12), 0, -0.036, -0.113, Math.PI / 2], ...[-1, 1].flatMap((e) => [[new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 8), e * 0.017, 0.006, -0.117, Math.PI / 2], ...[0, 1, 2, 3].map((i) => [new THREE.BoxGeometry(0.002, 0.016, 0.004), e * 0.0445, 0.002, -0.014 + i * 0.011])]), [new THREE.CylinderGeometry(0.012, 0.012, 0.004, 10), 0, -0.028, 0.02]]));
  g.add(fuse(glass, [[new THREE.CylinderGeometry(0.0085, 0.0085, 0.003, 12), 0, -0.036, -0.1195, Math.PI / 2], ...[-1, 1].map((e) => [new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 8), e * 0.017, 0.006, -0.1185, Math.PI / 2])]));
  const navR = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, 0.01), new THREE.MeshBasicMaterial({ color: '#ff3020' }));
  const navG = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, 0.01), new THREE.MeshBasicMaterial({ color: '#30ff60' }));
  const arms = [], rotors = [], discs = [];
  const half = plateOf([[0.004, -0.004], [0.022, -0.0085], [0.05, -0.0075], [0.075, -0.003], [0.0765, 0.001], [0.05, 0.0045], [0.02, 0.0055], [0.004, 0.004]], 0.0014).rotateX(-Math.PI / 2 + 0.22), blade = fuse(black, [[half], [half, 0, 0, 0, 0, Math.PI], [new THREE.CylinderGeometry(0.006, 0.0075, 0.007, 10)]]).geometry, disc = new THREE.CircleGeometry(0.078, 16).rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({ color: '#202220', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  for (const [sx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.047, fz < 0 ? 0.008 : -0.008, fz * 0.07); g.add(pivot);
    pivot.add(fuse(shell, [[rings([[0, 0.0105, 0.0085, 0, 0, 3], [0.03, 0.0088, 0.0068, 0, 0, 3], [0.125, 0.0068, 0.0055, 0, 0, 3], [0.148, 0.0115, 0.0065, 0, 0, 2.4], [0.166, 0.0105, 0.006, 0, 0, 2.2]], 10).rotateX(Math.PI / 2)], [new THREE.CylinderGeometry(0.0125, 0.0125, 0.019, 12), 0, 0, 0]]));
    pivot.add(fuse(black, [[new THREE.CylinderGeometry(0.0142, 0.0152, 0.014, 14), 0, 0.0125, 0.155], [new THREE.CylinderGeometry(0.0032, 0.0032, 0.01, 6), 0, 0.022, 0.155], [new THREE.CylinderGeometry(0.0055, 0.004, 0.022, 8), 0, -0.014, 0.155]]));
    const rotor = new THREE.Group(); rotor.position.set(0, 0.026, 0.155); pivot.add(rotor);
    const b = new THREE.Mesh(blade, black); rotor.add(b);
    const d = new THREE.Mesh(disc, discMat); d.position.copy(rotor.position); d.visible = false; pivot.add(d);
    // folded: lying along the body, front arms pointing back and rear arms forward; open: out at 45°
    arms.push({ pivot, folded: fz < 0 ? 0 : sx * Math.PI, open: Math.atan2(sx, fz) }); rotors.push(rotor); discs.push(d);
    if (sx < 0 && fz < 0) { navR.position.set(0, 0.0, 0.17); pivot.add(navR); }
    if (sx > 0 && fz < 0) { navG.position.set(0, 0.0, 0.17); pivot.add(navG); }
  }
  g.traverse((o) => { if (o.isMesh && o.material !== discMat) o.castShadow = true; });
  const set = (f, spin, fast = false) => {
    arms.forEach((a, i) => {
      const k = Math.min(1, Math.max(0, f * 4 - i * 0.75)); // one arm after the other
      const e = k * k * (3 - 2 * k);
      a.pivot.rotation.y = a.folded + (a.open - a.folded) * e;
      rotors[i].rotation.y = (i % 2 ? spin : -spin) + i;
      rotors[i].visible = !fast; discs[i].visible = fast;
    });
  };
  set(0, 0);
  return { group: g, set };
}
