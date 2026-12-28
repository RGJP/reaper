// The sea mines: old contact mines moored at the surface like buoys, black steel gone chalky and rusty, thick horns, white
// stencilled numbers. They lie in staggered rows across every way in to Saltreach Harbour, with one swept lane through, and in
// short strings off the other coasts. Swimmers and rounds do not set
// them off, a boat does: it only has to run into one, and nothing is left of it or of whoever is aboard.
import * as THREE from 'three';
import { AT, BASIN } from './harbour.js';
import { swell } from './boat.js';
import { noiseMap } from './surface.js';
import { SEA } from './world.js';
import { clamp, lerp, mulberry32, smoothstep } from './util.js';
import { fetchImage } from './files.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), PI = Math.PI, RAD = PI / 180;
const R = 0.5, RIDE = 0.08, TILT = 42 * RAD, HORNS = [45, 135, 225, 315]; // its size, how high its middle floats, where the horns stand
const NEAR = 20, MID = 80;
const dir = (az, el) => V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

// ---------------- its paint ----------------
// One picture, 1024 square: the top three quarters go round the body twice, the bottom quarter holds four squares: rust, red
// lead, black steel, old wire. A second one holds the relief (red) and how dull it is (green).
const W = 1024, H = 768;
export function paint() {
  const r = mulberry32(730), T = new Float32Array(65536).map(() => r());
  const n = (x, y, per) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), i0 = ((i % per) + per) % per, i1 = (i0 + 1) % per, y0 = (j & 255) * 256, y1 = ((j + 1) & 255) * 256; return (T[y0 + i0] * (1 - a) + T[y0 + i1] * a) * (1 - b) + (T[y1 + i0] * (1 - a) + T[y1 + i1] * a) * b; };
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = W; return c; }, A = make(), B = make(), a = A.getContext('2d'), b = B.getContext('2d'), I = a.createImageData(W, W), J = b.createImageData(W, W), p = I.data, q = J.data;
  const put = (k, x, y, z, h, d) => { p[k] = x; p[k + 1] = y; p[k + 2] = z; q[k] = h * 255; q[k + 1] = d * 255; q[k + 2] = 0; p[k + 3] = q[k + 3] = 255; };
  const drip = Array.from({ length: 26 }, () => [r() * W, 78 - r() * 62, 2 + r() * 7, 12 + r() * 34, 0.25 + r() * 0.5]); // where rust runs down from: across, from what height, how wide, how far, how strongly
  for (const h of [0.25, 0.75]) for (let i = 0; i < 6; i++) drip.push([h * W + (r() - 0.5) * 66, 37, 4 + r() * 7, 18 + r() * 32, 0.5 + r() * 0.4]);
  for (let y = 0; y < H; y++) {
    const lat = 90 - (y + 0.5) / H * 180, run = drip.filter((d) => lat < d[1] && lat > d[1] - d[3]);
    for (let x = 0; x < W; x++) {
      const u = x / W, big = n(u * 8, y / 96, 8), mid = n(u * 32 + 5, y / 26 + 40, 32), fine = n(u * 170, y / 5.2, 170), grit = n(u * 256, y / 1.7, 256);
      let c0 = 35 + grit * 9, c1 = 39 + grit * 9, c2 = 43 + grit * 9, h = 0.5 + (fine - 0.5) * 0.1 + (grit - 0.5) * 0.06, d = 0.56 + fine * 0.14;
      const mix = (k, x0, x1, x2) => { c0 += (x0 - c0) * k; c1 += (x1 - c1) * k; c2 += (x2 - c2) * k; };
      mix(smoothstep(4, 62, lat) * (0.24 + 0.52 * smoothstep(0.3, 0.75, big * 0.6 + mid * 0.4)), 104, 107, 106); // the sun has chalked the top of it
      const rust = smoothstep(0.7, 0.84, mid * 0.62 + fine * 0.26 + big * 0.16); mix(rust * 0.85, 92 + fine * 44, 54 + fine * 22, 32); h -= rust * 0.13 * fine; d += rust * 0.2;
      let s = 0; for (const e of run) { let dx = Math.abs(x - e[0]); dx = Math.min(dx, W - dx); const t = (e[1] - lat) / e[3], w = e[2] * (1 - t * 0.55); if (dx < w) s = Math.max(s, e[4] * (1 - dx / w) ** 0.7 * (1 - t) ** 0.8); }
      if (s > 0) mix(s * (0.45 + 0.55 * n(u * 256, y / 60, 256)), 118, 68, 36);
      for (const e of [0.25, 0.75]) { const near = Math.hypot((u - e) * 180 * 0.74, lat - 42); if (near < 15) { mix(smoothstep(13.5, 8.5, near + (mid - 0.5) * 7) * 0.9, 104 + fine * 40, 62 + fine * 20, 36); const shade = 1 - 0.45 * smoothstep(14, 8, near); c0 *= shade; c1 *= shade; c2 *= shade; } } // rusted and shadowed round the foot of each horn
      const seam = Math.max(0, 1 - Math.abs(lat - 0.6) / 1.1); if (seam > 0) { h += seam * 0.3 * (0.8 + 0.4 * fine); mix(seam * 0.35, 74, 58, 46); } // the weld round the middle
      if (lat < -4) { // under the water: slime, and barnacles in patches
        const k = smoothstep(-6, -15, lat + (mid - 0.5) * 7); mix(k * 0.82, 50 + mid * 26, 56 + mid * 24, 36 + mid * 10); const bn = smoothstep(0.62, 0.74, n(u * 120, y / 7, 120)) * smoothstep(0.45, 0.62, mid) * k; mix(bn * 0.75, 150, 146, 128); h += bn * 0.35;
      } else { const salt = smoothstep(-4, 1, lat) * smoothstep(9, 2, lat + (fine - 0.5) * 6); mix(salt * 0.24, 128, 130, 124); }
      put((y * W + x) * 4, c0, c1, c2, h, clamp(d, 0, 1));
    }
  }
  for (let y = H; y < W; y++) for (let x = 0; x < W; x++) {
    const s = x >> 8, big = n(x / 40, y / 40, 256), mid = n(x / 11 + 60, y / 11, 256), fine = n(x / 3, y / 3, 256), t = big * 0.45 + mid * 0.35 + fine * 0.2, k = (y * W + x) * 4;
    if (s === 0) { const m = smoothstep(0.36, 0.64, t); const o = smoothstep(0.6, 0.72, t); put(k, lerp(lerp(58, 104, m), 134, o) + fine * 16, lerp(lerp(53, 80, m), 80, o) + fine * 13, lerp(lerp(48, 62, m), 50, o) + fine * 10, 0.4 + t * 0.4, 0.86); }
    else if (s === 1) { const m = smoothstep(0.4, 0.66, t); put(k, lerp(136, 96, m) + fine * 20, lerp(62, 55, m) + fine * 10, lerp(42, 38, m), 0.4 + t * 0.35, 0.8); }
    else if (s === 2) { const m = smoothstep(0.55, 0.72, t); put(k, lerp(34, 104, m) + fine * 8, lerp(36, 62, m) + fine * 8, lerp(38, 38, m) + fine * 8, 0.45 + fine * 0.2, 0.62 + m * 0.24); }
    else { const w = Math.sin((x + y) * 0.9) * 0.5 + 0.5; put(k, 52 + w * 34 + mid * 22, 42 + w * 24 + mid * 14, 32 + w * 16, w, 0.85); }
  }
  a.putImageData(I, 0, 0); b.putImageData(J, 0, 0);
  // scraped by hulls and chains: bright scratches through the paint
  for (let i = 0; i < 70; i++) { const x = r() * W, y = H * (0.18 + r() * 0.34), l = 6 + r() * 46, t = r() * 6.3; a.strokeStyle = r() < 0.5 ? 'rgba(150,150,146,0.32)' : 'rgba(128,78,44,0.42)'; a.lineWidth = 0.6 + r() * 1.3; a.beginPath(); a.moveTo(x, y); a.quadraticCurveTo(x + Math.cos(t) * l * 0.5 + r() * 6, y + Math.sin(t) * l * 0.4, x + Math.cos(t) * l, y + Math.sin(t) * l * 0.7); a.stroke(); }
  // the stencilled numbers, bridged and half worn off
  const S = make(), s = S.getContext('2d'); s.fillStyle = '#e4e7e4'; s.textBaseline = 'alphabetic';
  const line = (text, x, lat, size, wide) => {
    const y = (90 - lat) / 180 * H, sx = wide / Math.cos(lat * RAD) * (W / 180) / (H / 180); s.save(); s.translate(x, y); s.scale(sx, 1); s.font = `bold ${size}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
    let at = 0; for (const c of text) { const w = s.measureText(c).width; s.globalCompositeOperation = 'source-over'; s.fillText(c, at, 0); if (/[0689ВРПO]/.test(c)) { s.globalCompositeOperation = 'destination-out'; s.fillRect(at + w * 0.45, -size, w * 0.11, size * 1.2); } at += w + size * 0.16; } s.restore();
  };
  line('ВИР.730.00.000', W * 0.33, 21, 27, 0.8); line('П. 11', W * 0.335, 12.5, 25, 0.8); line('№ 009', W * 0.5, 14, 28, 0.86); line('ПР-П-20', W * 0.4, 1.8, 31, 0.76);
  const D = s.getImageData(0, 0, W, H), e = D.data; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 4 + 3; if (e[k]) e[k] *= smoothstep(0.18, 0.36, n(x / 7, y / 7, 256) * 0.55 + n(x / 2.2, y / 2.2, 256) * 0.45) * 0.93; } s.putImageData(D, 0, 0); a.drawImage(S, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return [tex(A, true), tex(B, false)];
}

// the same two, painted when the game was published (islebake.js)
const made = (at) => ['mine0', 'mine1'].map((k, i) => {
  const c = document.createElement('canvas'); c.width = c.height = 4; const t = new THREE.Texture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; if (!i) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  fetchImage(at(`${k}.webp`)).then((im) => { t.dispose(); t.image = im; t.needsUpdate = true; }, (e) => console.warn(e)); return t;
});
// ---------------- its shape ----------------
// fine 2: beside him; 1: across the water; 0: a dot with horns
function shape(fine) {
  const P = [], N = [], U = [], X = [], r = mulberry32(9);
  // s: which of the four squares it is painted from; none: the body's own picture
  const add = (g, s, m) => { if (m) g.applyMatrix4(m); const at = P.length / 3, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); if (s === undefined) U.push(u.getX(i), u.getY(i)); else U.push((s + 0.06 + 0.88 * u.getX(i)) / 4, (0.06 + 0.88 * u.getY(i)) / 4); } const I = g.index; for (let i = 0; i < (I ? I.count : p.count); i++) X.push(at + (I ? I.getX(i) : i)); };
  const set = (at, to, roll = 0) => new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(UP, to).multiply(new THREE.Quaternion().setFromAxisAngle(UP, roll)), V(1, 1, 1));
  const on = (az, el, out = 0) => dir(az, el).multiplyScalar(R + out), tube = (pts, rad, s, seg = pts.length * 4, k = 6) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, rad, k), s);
  { // the body
    const nu = [10, 20, 48][fine], nv = [6, 12, 28][fine], g = new THREE.BufferGeometry(), p = [], n = [], u = [], x = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const az = i / nu * 2 * PI, el = PI / 2 - j / nv * PI, d = dir(az, el); p.push(d.x * R, d.y * R, d.z * R); n.push(d.x, d.y, d.z); u.push(i / nu * 2 + 0.5, 1 - 0.75 * j / nv); if (j < nv && i < nu) { const a = j * (nu + 1) + i, b = a + nu + 1; x.push(a, b, a + 1, b, b + 1, a + 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(x); add(g);
  }
  HORNS.forEach((deg, i) => { // thick horns with round ends, each a little out of true
    const az = deg * RAD, d = dir(az + (r() - 0.5) * 0.07, TILT + (r() - 0.5) * 0.08), L = 0.27 + r() * 0.03, a = 0.056, seg = [5, 8, 18][fine], prof = fine ? [[a * 1.02, -0.06], [a, L], ...(fine === 2 ? [15, 32, 50, 68, 84] : [40, 75]).map((q) => [a * Math.cos(q * RAD), L + a * Math.sin(q * RAD)]), [0.0005, L + a]] : [[a, -0.05], [a, L], [0.001, L + a]];
    add(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), seg), 0, set(on(az, TILT), d, r() * 6)); if (!fine) return;
    const foot = on(az, TILT), n = dir(az, TILT); add(new THREE.CylinderGeometry(0.082, 0.094, 0.03, seg), 0, set(foot.clone().multiplyScalar(1.012), n)); if (fine < 2) return;
    for (let k = 0; k < 6; k++) { const q = k / 6 * 2 * PI, m = set(foot.clone().multiplyScalar(1.035), n); add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.02, 6), 0, m.multiply(new THREE.Matrix4().makeTranslation(Math.cos(q) * 0.074, 0.003, Math.sin(q) * 0.074))); }
    for (let k = 0; k < 5; k++) { const g = new THREE.TorusGeometry(a + 0.006, 0.0062, 4, 14); g.rotateX(PI / 2 + (r() - 0.5) * 0.3); g.translate(0, 0.045 + k * 0.012 + r() * 0.006, 0); add(g, 3, set(foot, d)); } // wire wound round its foot
  });
  // the plate on top: red lead gone to rust, a ring of bolts, the plug, a pin
  const top = R - 0.022; add(new THREE.CylinderGeometry(0.165, 0.175, 0.026, [8, 14, 40][fine]), 1, new THREE.Matrix4().makeTranslation(0, top, 0));
  if (fine) add(new THREE.CylinderGeometry(0.036, 0.04, 0.062, fine > 1 ? 6 : 5), 0, new THREE.Matrix4().makeTranslation(-0.035, top + 0.04, 0.03));
  if (fine > 1) {
    add(new THREE.TorusGeometry(0.128, 0.007, 6, 40).rotateX(PI / 2), 1, new THREE.Matrix4().makeTranslation(0, top + 0.013, 0)); add(new THREE.CylinderGeometry(0.058, 0.058, 0.016, 18), 1, new THREE.Matrix4().makeTranslation(-0.035, top + 0.02, 0.03));
    for (let k = 0; k < 10; k++) { const q = (k + 0.3) / 10 * 2 * PI; add(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 6), 0, new THREE.Matrix4().makeTranslation(Math.cos(q) * 0.147, top + 0.02, Math.sin(q) * 0.147)); }
    add(new THREE.CylinderGeometry(0.003, 0.007, 0.05, 6), 3, new THREE.Matrix4().makeTranslation(0.105, top + 0.036, 0.045));
  }
  // a bracket of bent plate beside one horn
  if (fine) { const n = dir(0.36, 60 * RAD), m = set(on(0.36, 60 * RAD), n, 0.7), bx = (w, h, d, x, y, z, s) => add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), s, m); bx(0.12, 0.012, 0.09, 0, 0.004, 0, 2); bx(0.012, 0.075, 0.09, -0.054, 0.036, 0, 2); bx(0.012, 0.055, 0.09, 0.054, 0.028, 0, 0); }
  // lifting rings, one each side
  for (const s of fine ? [-1, 1] : []) {
    const q = []; for (let k = 0; k <= 8; k++) { const t = -0.62 + k / 8 * (PI + 1.24); q.push(V(s * (R + 0.036 + 0.058 * Math.sin(t)), 0.085 - 0.068 * Math.cos(t), 0)); } q[0].x = q[8].x = s * (R - 0.02); tube(q, 0.0125, 2, fine > 1 ? 22 : 8, fine > 1 ? 7 : 4);
    if (fine > 1) for (const y of [q[0].y, q[8].y]) { const n = V(s, y / R, 0).normalize(); add(new THREE.CylinderGeometry(0.024, 0.03, 0.02, 10), 0, set(n.clone().multiplyScalar(R + 0.004), n)); }
  }
  add(new THREE.CylinderGeometry(0.05, 0.075, 0.09, fine ? 10 : 5), 2, new THREE.Matrix4().makeTranslation(0, -R - 0.02, 0)); // what the mooring is shackled to
  // the wire from horn to horn, hanging slack on the shell, its clamps, and one end adrift
  if (fine > 1) {
    for (let i = 0; i < 4; i++) for (const k of i === 1 ? [0] : [0, 1]) { const a0 = HORNS[i] * RAD, q = []; for (let j = 0; j <= 7; j++) { const t = j / 7; q.push(on(a0 + t * PI / 2, TILT - (0.055 + 0.03 * k) - Math.sin(t * PI) * (0.02 + 0.1 * k + r() * 0.02) + (Math.sin(t * PI) ** 2) * 0.16, 0.008 + 0.045 * (1 - Math.sin(t * PI)) ** 3)); } tube(q, 0.0052, 3, 20, 4); }
    for (const [az, el] of [[-0.02, 46], [1.6, 45], [3.2, 45]]) { const n = dir(az, el * RAD); add(new THREE.BoxGeometry(0.062, 0.03, 0.036), 0, set(n.clone().multiplyScalar(R + 0.014), n, 0.2)); add(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 6), 1, set(n.clone().multiplyScalar(R + 0.036), n)); }
    const h = on(45 * RAD, TILT, 0.06); tube([h, h.clone().add(V(0.09, -0.015, 0.02)), h.clone().add(V(0.19, 0.0, 0.03)), h.clone().add(V(0.3, 0.045, 0.02))], 0.0048, 3, 14, 5);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(X); return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = V(0, 0, 0), _s = V(1, 1, 1), _f = V(0, 0, 0);

export class SeaMines {
  constructor(game) {
    this.g = game; this.t = 0; this.list = []; this.lay();
    const [map, relief] = game.world.isle ? made(game.world.isle.at) : paint(), n = this.list.length, scene = game.scene, u = (this.u = { uTime: { value: 0 }, uLight: { value: 1 }, uNoise: { value: noiseMap }, uMap: { value: map }, fogNear: { value: 1 }, fogFar: { value: 400 } });
    const mat = new THREE.MeshStandardMaterial({ map, bumpMap: relief, bumpScale: 1.6, roughnessMap: relief, roughness: 1, metalness: 0.12 });
    mat.onBeforeCompile = (sh) => { // wet to a hand's breadth over the water, which laps at it in a thin bright line
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <project_vertex>', `#include <project_vertex>\nvHigh = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y - ${SEA.toFixed(1)};`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat wet = 1.0 - smoothstep(0.015, 0.085, vHigh + (diffuseColor.g - 0.05) * 0.25); diffuseColor.rgb *= 1.0 - 0.5 * wet; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.47, 0.48), 0.5 * (1.0 - smoothstep(0.0, 0.011, abs(vHigh - 0.004))));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.2, wet);');
    };
    const inst = (geo, m, order = 0) => { const k = new THREE.InstancedMesh(geo, m, n); k.frustumCulled = false; k.castShadow = k.receiveShadow = false; k.renderOrder = order; k.count = 0; k.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(k); return k; };
    const low = shape(1); this.lods = [inst(shape(2), mat), inst(low, mat), inst(shape(0), mat)];
    // its picture in the water, broken up by the ripples the further down it goes
    this.mirror = inst(low, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime; varying vec3 vW; varying vec2 vU; varying float vD;
        void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); w.y = ${(2 * SEA).toFixed(1)} - w.y; vD = ${SEA.toFixed(1)} - w.y; vU = uv; vW = w.xyz;
          if (vD > 0.0) { vec3 e = w.xyz - cameraPosition; w.xyz = cameraPosition + e * ((cameraPosition.y - 1.012) / max(-e.y, 1e-3)); } // (laid on the surface itself, along the same line of sight, as the sea hides what is below)
          vec4 v = viewMatrix * w; float d = max(vD, 0.0); v.x += (sin(vD * 21.0 - uTime * 2.1 + w.x) + 0.6 * sin(vD * 47.0 + uTime * 3.3)) * 0.045 * min(1.0, d * 2.5); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform sampler2D uNoise, uMap; uniform float uTime, uLight, fogNear, fogFar; varying vec3 vW; varying vec2 vU; varying float vD;
        void main() { if (vD < 0.004) discard; vec3 e = vW - cameraPosition; float far = length(e), low = 1.0 - abs(e.y) / far;
          float n = texture2D(uNoise, vec2(vW.x + vW.z, vD * 7.0 - uTime * 0.22) * 0.33).r, keep = smoothstep(vD * 1.25 - 0.34, vD * 1.25 - 0.02, n);
          float a = 0.9 * low * keep * (1.0 - smoothstep(0.35, 0.85, vD)) * (1.0 - smoothstep(fogNear, fogFar, far)); if (a < 0.01) discard;
          gl_FragColor = vec4(texture2D(uMap, vU).rgb * 0.42 * uLight + vec3(0.004, 0.009, 0.012) * uLight, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), 12);
    // the mooring, for whoever dives beneath
    const rope = new THREE.CylinderGeometry(0.014, 0.014, 1, 5, 1, true); rope.translate(0, -0.5, 0); this.moor = inst(rope, new THREE.MeshLambertMaterial({ color: '#4a4a44' }));
  }

  // ---------------- where they lie ----------------
  lay() {
    const g = this.g, World = g.world, P = g.physics, r = mulberry32(41107), L = this.list, boats = g.campaign.vehicles.filter((v) => v.boat);
    const put = (x, z, apart) => {
      const port = [x - AT.x, z - AT.z], foot = World.heightAt(x, z); if (World.waterLevel(x, z) !== SEA || SEA - foot < 2.4 || L.some((m) => Math.hypot(m.x - x, m.z - z) < apart)) return false;
      if (World.pois.some((p) => p.sea && Math.hypot(x - p.x, z - p.z) < 105)) return false; // nor about their oil rigs, where their own supply boats come and go
      if (port[0] > BASIN.x0 - 5 && port[0] < BASIN.x1 && Math.abs(port[1]) < 86) return false; // never over their own boats
      if (P.blockedAt(x, z, SEA - 0.4, 1.8) || boats.some((b) => Math.hypot(b.pos.x - x, b.pos.z - z) < 14)) return false;
      L.push({ x, z, foot, y: SEA + RIDE, yaw: r() * 6.28, ph: r() * 6.28, turn: (r() - 0.5) * 0.05, body: P.add({ type: 'cyl', kind: 'static', surf: 'metal', buoy: true, keep: true, x, z, r: 0.58, minX: x - 0.58, maxX: x + 0.58, minZ: z - 0.58, maxZ: z + 0.58, minY: SEA - 0.45, maxY: SEA + 0.5 }) }); return true;
    };
    // round the harbour: two staggered rows right across, from shore to shore, open only at the swept lane to the south-east
    const way = new THREE.CatmullRomCurve3([[50, -128], [112, -122], [190, -128], [272, -92], [296, 0], [272, 92], [190, 128], [112, 122], [50, 128]].map(([x, z]) => V(x, 0, z)), false, 'centripetal'), len = way.getLength(), n = Math.round(len / 17);
    for (let row = 0; row < 2; row++) for (let i = 0; i <= n; i++) { const t = (i + row * 0.5) / n; if (t > 1 || Math.abs(t - 0.68) < 15 / len) continue; const p = way.getPointAt(t), d = way.getTangentAt(t), out = row * 15 + (r() - 0.5) * 7, al = (r() - 0.5) * 7; put(AT.x + p.x + d.z * out + d.x * al, AT.z + p.z - d.x * out + d.z * al, 9); }
    for (const [x, z] of [[72, -66], [81, -44], [70, -21], [82, -4], [73, 13], [80, 66], [69, 78]]) put(AT.x + x, AT.z + z, 9); // and off the quay itself
    this.harbour = L.length;
    // strings of four or five along the other shores
    for (let k = 0, tries = 0; k < 19 && tries < 600; tries++) {
      const a = r() * 2 * PI, s = Math.sin(a), c = Math.cos(a); let d = 600; while (d < 1420 && World.coastAt(s * d, c * d) > -(45 + (tries % 5) * 18)) d += 4;
      const x = s * d, z = c * d; if (Math.hypot(x - AT.x - 130, z - AT.z) < 290 || L.some((m, i) => i >= this.harbour && Math.hypot(m.x - x, m.z - z) < 170)) continue;
      const e = 6, gx = World.coastAt(x + e, z) - World.coastAt(x - e, z), gz = World.coastAt(x, z + e) - World.coastAt(x, z - e), l = Math.hypot(gx, gz) || 1, q = 4 + (r() * 2 | 0); let laid = 0;
      for (let i = 0; i < q; i++) { const al = (i - (q - 1) / 2) * (21 + r() * 5), off = (i % 2) * 11 + r() * 5; if (put(x - gz / l * al - gx / l * off, z + gx / l * al - gz / l * off, 10)) laid++; } if (laid) k++;
    }
  }
  near(x, z, d) { return this.list.filter((m) => Math.abs(m.x - x) < d && Math.abs(m.z - z) < d); }
  // One goes off: three hundred kilos of it. The hull that struck it, and any other boat close by, goes with it.
  blow(m, boat) {
    const g = this.g, i = this.list.indexOf(m); if (i < 0) return; this.list.splice(i, 1); g.minedAt = g.time; g.minedBoat = !!boat; if (m.body) g.physics.remove(m.body);
    const p = V(m.x, SEA + 0.7, m.z); for (const b of g.campaign.vehicles) if (b.boat && !b.dead && (b === boat || Math.hypot(b.pos.x - m.x, b.pos.z - m.z) < 9)) b.wreck(p);
    g.campaign.explode(p.clone(), 30, 420); g.effects.waterspout(p, 1); g.audio.explosion(p); g.audio.splash(p, 1);
    const d = g.player.pos.distanceTo(p); if (d < 160) g.player.shakeT = Math.max(g.player.shakeT, 1.1 * (1 - d / 160));
    (this.after || (this.after = [])).push({ p, t: 0, n: 0 });
  }
  // what follows on the first flash: fuel and more of the fire climbing through the water, then smoke for a while
  burn(dt) {
    const E = this.g.effects; for (const q of this.after || []) { q.t += dt; const due = [0.12, 0.3, 0.55]; if (q.n < 3 && q.t > due[q.n]) { E.explosion(V(q.p.x + (Math.random() - 0.5) * 4, q.p.y + 2 + q.n * 2.5, q.p.z + (Math.random() - 0.5) * 4), [2.6, 2.2, 1.6][q.n]); q.n++; } if (q.t > 1 && (q.s = (q.s || 0) - dt) <= 0) { q.s = 0.16; E.smoke(q.p); } }
    if (this.after && this.after.length && this.after[0].t > 9) this.after.shift();
  }
  clear(x, z, d) { return !this.list.some((m) => Math.hypot(m.x - x, m.z - z) < d); }

  // ---------------- each frame ----------------
  update(dt) {
    const g = this.g, c = g.camera, F = g.scene.fog, u = this.u, t = (this.t += dt), pl = g.player, under = !!pl.under, far = Math.min(F.far + 5, 520), zoom = Math.tan(c.fov * RAD / 2) / 0.7, C = [0, 0, 0, 0, 0], sky = g.skyline && g.skyline.ready ? g.skyline : null, wide = Math.cos(Math.atan(Math.tan(c.fov * RAD / 2) * Math.hypot(1, c.aspect)) + 0.06);
    this.burn(dt); u.uTime.value = t % 3600; u.uLight.value = Math.max(0.05, g.world.skyUniforms.uLight.value); u.fogNear.value = F.near; u.fogFar.value = F.far; c.getWorldDirection(_f);
    for (const m of this.list) {
      const dx = m.x - c.position.x, dz = m.z - c.position.z, d = Math.hypot(dx, dz); if (d > far) continue;
      const k = 0.7 * Math.sin(t * 1.13 + m.ph), y = (m.y = SEA + RIDE + swell(m.x, m.z, t) * 0.9);
      if (dx * _f.x + (m.y - c.position.y) * _f.y + dz * _f.z < Math.hypot(d, m.y - c.position.y) * wide - 3) continue; // out of the picture
      if (sky && sky.hides(m.x - 1.5, m.x + 1.5, m.z - 1.5, m.z + 1.5, y + 2.5)) continue; // the land is in between
      _e.set(0.05 * k + 0.035 * Math.sin(t * 0.71 + m.ph * 2), m.yaw + 0.22 * Math.sin(t * 0.09 + m.ph) + m.turn * t, 0.05 * Math.cos(t * 0.97 + m.ph * 1.7)); _m.compose(_p.set(m.x, y, m.z), _q.setFromEuler(_e), _s.set(1, 1, 1));
      const l = d * zoom < NEAR ? 0 : d * zoom < MID ? 1 : 2; this.lods[l].setMatrixAt(C[l]++, _m); if (!under && d * zoom < MID) this.mirror.setMatrixAt(C[3]++, _m);
      if (under && d < 110) this.moor.setMatrixAt(C[4]++, _m.compose(_p.set(m.x, y - R - 0.05, m.z), _q.identity(), _s.set(1, y - R - m.foot, 1)));
    }
    [...this.lods, this.mirror, this.moor].forEach((k, i) => { k.count = C[i]; k.visible = C[i] > 0; if (C[i]) k.instanceMatrix.needsUpdate = true; });
  }
}
