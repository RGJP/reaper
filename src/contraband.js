// What Corvane moves through the old city: crates on pallets, lashed down and under nets, each lot of one sort (oldcity.js sets them out). Modelled
// on what such shipments look like when they are seized: long rifle chests, boxed rounds, launchers in their cases, field radios, dressings.
import * as THREE from 'three';
import * as P from './props.js';
import { soft } from './softgoods.js';
import { mulberry32 } from './util.js';

const { COL } = P, N = Math.PI, grp = () => new THREE.Group(), rod = (g, c, r, a, b, seg) => P.rod(g, c, r, new THREE.Vector3(...a), new THREE.Vector3(...b), seg);
const lump = (g, c, w, h, d, x, y, z, ry = 0, r = 0.012) => { const m = new THREE.Mesh(soft(w, h, d, r), P.paint(c)); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
function pallet(g) { // 1.2 by 1.0, 14.4 cm high
  for (const z of [-0.43, 0, 0.43]) P.box(g, '#8f7650', 1.2, 0.022, 0.1, 0, 0.011, z); for (const x of [-0.53, 0, 0.53]) for (const z of [-0.43, 0, 0.43]) P.box(g, '#7d6645', 0.14, 0.078, 0.1, x, 0.061, z); for (const x of [-0.53, 0, 0.53]) P.box(g, '#8a7150', 0.1, 0.022, 1.0, x, 0.111, 0);
  for (let i = 0; i < 7; i++) P.box(g, ['#a0855c', '#927850', '#a88d63'][i % 3], 1.2, 0.022, 0.105, 0, 0.133, -0.447 + i * 0.149);
}
const Y = 0.144;
const strap = (g, x, w, h, d, c = '#2b2e2b') => { P.box(g, c, 0.035, 0.006, d + 0.02, x, Y + h + 0.004, 0); for (const s of [-1, 1]) P.box(g, c, 0.035, h, 0.006, x, Y + h / 2, s * (d / 2 + 0.006)); P.box(g, COL.steel, 0.05, 0.05, 0.02, x, Y + h * 0.6, d / 2 + 0.014); };
// a wooden chest: boards, two battens with the rope handle between them at each end, its mark on the long side
function chest(g, c, c2, w, h, d, x, y, z, r, mark = '#d8d2ae') {
  const k = grp(); k.position.set(x, y, z); k.rotation.y = (r() - 0.5) * 0.05; g.add(k); const n = Math.max(1, Math.round(h / 0.13));
  for (let i = 0; i < n; i++) lump(k, i % 2 ? c : c2, w, h / n - 0.004, d, 0, i * h / n, 0, 0, 0.006); for (const s of [-1, 1]) { for (const e of [-1, 1]) P.box(k, c2, 0.05, h * 0.96, 0.018, s * w * 0.36, h / 2, e * (d / 2 + 0.008)); P.box(k, c2, 0.02, 0.05, d * 0.8, s * (w / 2 + 0.01), h * 0.62, 0); rod(k, '#b3a071', 0.009, [s * (w / 2 + 0.03), h * 0.5, -d * 0.2], [s * (w / 2 + 0.03), h * 0.5, d * 0.2], 5); }
  for (const e of [-1, 1]) { P.box(k, mark, w * 0.3, 0.016, 0.002, -w * 0.04, h * 0.62, e * (d / 2 + 0.002)); P.box(k, mark, w * 0.2, 0.014, 0.002, -w * 0.09, h * 0.42, e * (d / 2 + 0.002)); P.box(k, COL.steel, 0.04, 0.06, 0.012, w * 0.2, h * 0.86, e * (d / 2 + 0.006)); }
}
// Each: what stands on one pallet, and how high it is with it
export const KIND = {
  rifles(g, r) { for (let j = 0; j < 4; j++) for (const s of [-1, 1]) if (j < 3 || s < 0) chest(g, '#4d5537', '#454d32', 1.16, 0.25, 0.44, 0, Y + j * 0.256, s * 0.235, r); strap(g, -0.3, 0, 0.77, 0.92); strap(g, 0.32, 0, 0.77, 0.92); return 1.17; },
  rounds(g, r) { for (let j = 0; j < 4; j++) for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) if (j < 3 || a + b < 2) chest(g, '#97805a', '#8b744f', 0.54, 0.22, 0.29, -0.29 + a * 0.58, Y + j * 0.226, -0.32 + b * 0.32, r, '#2f3128'); strap(g, -0.29, 0, 0.68, 0.96); strap(g, 0.29, 0, 0.68, 0.96); return 1.05; },
  launchers(g, r) { for (let j = 0; j < 3; j++) for (const s of [-1, 1]) { const y = Y + j * 0.345, k = grp(); k.position.set(0, y, s * 0.24); k.rotation.y = (r() - 0.5) * 0.04; g.add(k); lump(k, '#3e4733', 1.14, 0.33, 0.44, 0, 0, 0, 0, 0.03); P.box(k, '#2c3126', 1.145, 0.012, 0.445, 0, 0.2, 0); for (const e of [-1, 1]) { for (const x of [-0.4, 0, 0.4]) P.box(k, '#23261f', 0.05, 0.07, 0.016, x, 0.2, e * 0.226); P.box(k, '#c9b14a', 0.3, 0.02, 0.002, -0.2, 0.09, e * 0.2215); } for (const e of [-1, 1]) rod(k, '#1f211c', 0.011, [e * 0.59, 0.17, -0.09], [e * 0.59, 0.17, 0.09], 5); } strap(g, 0.05, 0, 1.035, 0.92); return 1.18; },
  radios(g, r) { for (let j = 0; j < 3; j++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { if (j === 2 && a + b === 2) continue; const c = (a + b + j) % 3 ? '#33383a' : '#54573f', k = grp(); k.position.set(-0.29 + a * 0.58, Y + j * 0.305, -0.24 + b * 0.48); k.rotation.y = (r() - 0.5) * 0.06; g.add(k); lump(k, c, 0.55, 0.29, 0.45, 0, 0, 0, 0, 0.035); P.box(k, '#16181a', 0.556, 0.01, 0.456, 0, 0.19, 0); for (const e of [-1, 1]) { for (const x of [-0.16, 0.16]) P.box(k, '#16181a', 0.05, 0.06, 0.018, x, 0.185, e * 0.228); P.box(k, '#cfd0c4', 0.12, 0.06, 0.002, 0, 0.09, e * 0.2265); } } strap(g, 0, 0, 0.915, 0.94); return 1.06; },
  dressings(g, r) { for (let j = 0; j < 3; j++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { if (j === 2 && !a && b) continue; const k = grp(); k.position.set(-0.29 + a * 0.58, Y + j * 0.345, -0.24 + b * 0.48); k.rotation.y = (r() - 0.5) * 0.07; g.add(k); lump(k, (a + j) % 2 ? '#a88d66' : '#9f845d', 0.56, 0.335, 0.46, 0, 0, 0, 0, 0.008); P.box(k, '#c8b48c', 0.561, 0.002, 0.06, 0, 0.336, 0); for (const e of [-1, 1]) { P.box(k, '#8e2a22', 0.1, 0.03, 0.002, 0.14, 0.2, e * 0.2312); P.box(k, '#8e2a22', 0.03, 0.1, 0.002, 0.14, 0.2, e * 0.2312); P.box(k, '#4a4236', 0.18, 0.012, 0.002, -0.1, 0.23, e * 0.2312); P.box(k, '#4a4236', 0.13, 0.012, 0.002, -0.125, 0.2, e * 0.2312); } } strap(g, 0.02, 0, 1.03, 0.95, '#c5c2b4'); return 1.18; },
  drones(g) { const h = 1.02; for (let i = 0; i < 6; i++) P.box(g, i % 2 ? '#b39769' : '#ab8f62', 1.08, h / 6 - 0.005, 0.9, 0, Y + (i + 0.5) * h / 6, 0); for (const e of [-1, 1]) { for (const x of [-0.5, 0, 0.5]) P.box(g, '#927850', 0.08, h, 0.03, x, Y + h / 2, e * 0.462); for (const y of [0.05, h - 0.05]) P.box(g, '#927850', 1.08, 0.08, 0.03, 0, Y + y, e * 0.478); for (const z of [-0.4, 0.4]) P.box(g, '#927850', 0.03, h, 0.08, e * 0.553, Y + h / 2, z); P.box(g, '#2f3128', 0.3, 0.03, 0.002, -0.24, Y + 0.66, e * 0.452); P.box(g, '#2f3128', 0.2, 0.025, 0.002, -0.28, Y + 0.58, e * 0.452); P.box(g, '#2f3128', 0.02, 0.16, 0.002, 0.28, Y + 0.6, e * 0.452); P.box(g, '#2f3128', 0.07, 0.07, 0.002, 0.28, Y + 0.69, e * 0.452, 0, 0, N / 4); } strap(g, -0.25, 0, h, 0.99); strap(g, 0.25, 0, h, 0.99); return Y + h; },
};
export function lot(kind, seed = 1) { const g = grp(); pallet(g); g.userData.high = KIND[kind](g, mulberry32(seed)); return g; }

// A camouflage net: cut into leaves and garnished onto cord, so that the sky shows through it and its shade is broken
let netMat = null; export function netting() {
  if (netMat) return netMat; const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = mulberry32(97); x.strokeStyle = '#4e462f'; x.lineWidth = 2.5; for (let i = 0; i <= 512; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
  for (let i = 0; i < 1150; i++) { const u = r() * 512, v = r() * 512, s = 9 + r() * 15, a = r() * 6.3, k = r(); x.fillStyle = k < 0.42 ? '#8d7a52' : k < 0.72 ? '#a5916a' : k < 0.9 ? '#6d6142' : '#57503a'; for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { if (u + ox < -50 || u + ox > 562 || v + oy < -50 || v + oy > 562) continue; x.save(); x.translate(u + ox, v + oy); x.rotate(a); x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(-s * 0.4, -s * 0.75, 0, -s * 0.2); x.quadraticCurveTo(s * 0.5, -s * 0.7, s, 0); x.quadraticCurveTo(s * 0.3, s * 0.15, 0, s * 0.55); x.quadraticCurveTo(-s * 0.3, s * 0.1, -s, 0); x.fill(); x.restore(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  netMat = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide });
  // seen from below the sun comes through the cloth: it is lit, and not a black lid
  netMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    if (!gl_FrontFacing) { reflectedLight.indirectDiffuse *= 1.7;
    #if NUM_DIR_LIGHTS > 0
      reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color * 0.22;
    #endif
    }`); }; netMat.customProgramCacheKey = () => 'netting'; return netMat;
}
// w by d between its poles, at each corner (low) and one in the middle (high); past the poles it runs down toward its pegs. Returns the shape, and how high it is anywhere
export function netShape(w, d, low = 2.5, high = 3.3, out = 1.5, seed = 3) {
  const nx = Math.round((w + out * 2) / 0.62), nz = Math.round((d + out * 2) / 0.62), r = mulberry32(seed), up = (x, z) => { const u = Math.abs(x) / (w / 2), v = Math.abs(z) / (d / 2), m = Math.max(u, v); if (m > 1) { const e = Math.max((Math.abs(x) - w / 2) / out, (Math.abs(z) - d / 2) / out, 0), c = Math.min(u, v); return low - 0.2 * (1 - Math.min(1, c) ** 4) - e * 0.38; } const q = Math.hypot(x / (w / 2), z / (d / 2)); return low + (high - low) * Math.exp(-q * 2.6) - 0.2 * (1 - Math.min(u, v) ** 4) * m ** 2 - 0.18 * Math.sin(Math.min(1, q) * N); };
  const g = new THREE.PlaneGeometry(w + out * 2, d + out * 2, nx, nz).rotateX(-N / 2), A = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < A.count; i++) { const x = A.getX(i), z = A.getZ(i); A.setY(i, up(x, z) + (r() - 0.5) * 0.07); U.setXY(i, x / 1.5, z / 1.5); } g.computeVertexNormals(); return { geo: g, up };
}
