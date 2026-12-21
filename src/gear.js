// Small kit the operator takes out for a job: a demolition charge and a rugged tactical phone.
import * as THREE from 'three';
import { dress } from './surface.js';

const lambert = (color, scan = 'rubber') => dress(new THREE.MeshLambertMaterial({ color }), scan, { tile: 0.25 });
const box = (g, w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
const cyl = (g, r, h, x, y, z, mat, seg = 8) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };

let M = null;
const mats = () => M || (M = {
  wrap: lambert('#6b6a4c', 'canvas'), tape: lambert('#2b2c27', 'nylon'), det: lambert('#1d1f1c'), steel: lambert('#8c9093', 'paint'),
  wireR: lambert('#9b2a20'), wireB: lambert('#23262e'), label: lambert('#c9b98c'),
  led: new THREE.MeshBasicMaterial({ color: '#ff2a12' }), ledOff: lambert('#3a0d08'),
  phone: lambert('#1c1d1b'), bumper: lambert('#3b3e34'),
});

// Two olive blocks taped together, a detonator box on top with its wires, antenna and red light.
// Lies flat, its long side along x, its base at y = 0. Returns { group, led } so the light can blink.
export function makeC4() {
  const m = mats(), g = new THREE.Group();
  box(g, 0.27, 0.05, 0.075, 0, 0.025, -0.04, m.wrap);
  box(g, 0.27, 0.05, 0.075, 0, 0.025, 0.04, m.wrap);
  box(g, 0.035, 0.054, 0.165, -0.07, 0.026, 0, m.tape);
  box(g, 0.035, 0.054, 0.165, 0.07, 0.026, 0, m.tape);
  box(g, 0.1, 0.002, 0.05, 0.0, 0.051, 0.05, m.label);
  box(g, 0.075, 0.03, 0.05, 0.0, 0.066, -0.02, m.det);
  cyl(g, 0.004, 0.12, 0.03, 0.14, -0.035, m.steel, 5);
  const led = box(g, 0.012, 0.008, 0.012, -0.022, 0.084, -0.02, m.ledOff);
  // the wires run from the detonator down into the blocks
  const w1 = box(g, 0.006, 0.006, 0.07, -0.05, 0.055, 0.0, m.wireR); w1.rotation.y = 0.5;
  const w2 = box(g, 0.006, 0.006, 0.07, 0.05, 0.055, 0.0, m.wireB); w2.rotation.y = -0.5;
  return { group: g, led, on: m.led, off: m.ledOff };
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
  box(g, 0.09, 0.055, 0.22, 0, 0, 0, shell);
  box(g, 0.07, 0.02, 0.15, 0, 0.035, 0.01, olive);                 // battery on top
  box(g, 0.05, 0.012, 0.03, 0, 0.032, -0.085, black);              // antenna bump
  const gimbal = cyl(g, 0.022, 0.03, 0, -0.035, -0.095, black, 10); gimbal.rotation.x = Math.PI / 2;
  const lens = cyl(g, 0.012, 0.006, 0, -0.035, -0.112, glass, 8); lens.rotation.x = Math.PI / 2;
  const navR = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, 0.01), new THREE.MeshBasicMaterial({ color: '#ff3020' }));
  const navG = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, 0.01), new THREE.MeshBasicMaterial({ color: '#30ff60' }));
  const arms = [], rotors = [], discs = [];
  const blade = new THREE.BoxGeometry(0.15, 0.003, 0.016), disc = new THREE.CircleGeometry(0.078, 16).rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({ color: '#202220', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  for (const [sx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.047, fz < 0 ? 0.008 : -0.008, fz * 0.07); g.add(pivot);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.16), shell); arm.position.z = 0.08; arm.castShadow = true; pivot.add(arm);
    cyl(pivot, 0.016, 0.022, 0, 0.012, 0.155, black, 8);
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
