// Everything that grows: trees and bushes out of leafy cards, and the grass round the camera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';
import { PHONE, detail } from './perf.js';
import { LAY, RIME, RIME_GLSL, SURF_GLSL, fetchNative, native, surfUniforms } from './surface.js';
import { fetchImage, file } from './files.js';

// ---------------- textures ----------------
// The sheet every plant is cut from: photographed twigs, leaves, fronds and grass (scripts/bake_plants.py), as
// ratios to their average colour, so each plant's own colour tints them. Cells: [0] a fir bough, [1] a spray of
// leaves, [2] a fern frond and a broad leaf, [3] two grass tufts.
const CELL = (i, u, v) => [((i & 1) + u) / 2, 1 - ((i >> 1) + 1 - v) / 2];
const SOLID = [0.752, 0.252]; // (wood takes its look from the bark scan instead)
const still = (w, h, px) => { const t = new THREE.DataTexture(px || new Uint8Array(w * h * 4).fill(140), w, h); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = PHONE ? 2 : 4; t.needsUpdate = true; return t; };
const sheet = still(2, 2);
// A picture's bytes, read through a small shader rather than a canvas: a canvas would throw away the colour under clear pixels
export async function readSheet(url) {
  const im = await fetchImage(url);
  const c = document.createElement('canvas'), gl = c.getContext('webgl2', { premultipliedAlpha: false }), w = im.width, h = im.height;
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
  return { data: px, width: w, height: h };
}
// Put into a sheet that is already in use everywhere, as its chip reads it (surface.js)
export async function nativeSheet(t, url, w, h) {
  if (!native()) return false; let mips; try { mips = await fetchNative(url, w, h, 1, 5); } catch (e) { console.warn(e); return false; }
  t.dispose(); t.isDataTexture = false; t.isCompressedTexture = true; t.mipmaps = mips; t.image = { width: w, height: h }; t.format = THREE.RGBA_ASTC_5x5_Format; t.generateMipmaps = false; t.flipY = false; t.unpackAlignment = 4;
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return true;
}
export async function loadPlants(base = './') {
  if (await nativeSheet(sheet, file(base, 'surf/plants.astc'), 1024, 1024)) return true;
  try { const im = await readSheet(file(base, 'surf/plants.webp')); sheet.dispose(); sheet.image = im; sheet.needsUpdate = true; return true; } catch (e) { console.warn('plants', e); return false; }
}
// The trees far off are flat pictures of the near ones, taken once at load: [0] a fir, [1] a leafy tree, [2] a bush.
const FAR = new THREE.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
FAR.texture.colorSpace = THREE.SRGBColorSpace;
export const PLANT = { fir: { half: 2.75, h: 10.4, y: 0 }, leafy: { half: 4.3, h: 9.2, y: 0 }, bush: { half: 1.15, h: 2.0, y: -0.85 } };
export function paintFar(renderer, geos) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: sheet } }, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'attribute float leaf; attribute vec3 color; varying vec2 vU; varying float vL; varying vec3 vC; void main() { vU = uv; vL = leaf; float up = normal.y * 0.5 + 0.5; vC = color * mix(1.0, 0.72 + 0.42 * up, leaf); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying float vL; varying vec3 vC; void main() { vec4 t = texture2D(map, vU); if (vL > 0.5 && t.a < 0.4) discard; gl_FragColor = vec4(mix(vec3(0.055, 0.045, 0.036) * vC * 3.0, t.rgb * vC, vL), 1.0); }',
  });
  const old = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()).clone(), al = renderer.getClearAlpha(), ac = renderer.autoClear;
  renderer.setRenderTarget(FAR); renderer.setClearColor(0x5a5a5a, 0); renderer.clear(); renderer.autoClear = false;
  ['fir', 'leafy', 'bush'].forEach((k, i) => {
    const { half, h, y } = PLANT[k], cam = new THREE.OrthographicCamera(-half, half, y + h, y, -20, 20), sc = new THREE.Scene();
    cam.updateProjectionMatrix(); sc.add(new THREE.Mesh(geos[i], mat));
    FAR.viewport.set((i & 1) * 512 + 2, i >> 1 ? 2 : 514, 508, 508); renderer.setRenderTarget(FAR); renderer.render(sc, cam);
  });
  FAR.viewport.set(0, 0, 1024, 1024); renderer.setRenderTarget(old); renderer.setClearColor(col, al); renderer.autoClear = ac; mat.dispose();
}

// ---------------- geometry ----------------
// A pile of cards and solid pieces: `leaf` is 1 where a plant's own colour and the picture apply.
class Pile {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.l = []; this.x = []; }
  vert(p, n, c, u, l) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c, c, c); this.u.push(...u); this.l.push(l); return this.p.length / 3 - 1; }
  // four corners, with normals and brightness for each
  card(cell, [a, b, c, d], [na, nb, nc, nd], [ka, kb, kc, kd]) {
    const i = this.vert(a, na, ka, CELL(cell, 0.01, 0.01), 1); this.vert(b, nb, kb, CELL(cell, 0.99, 0.01), 1); this.vert(c, nc, kc, CELL(cell, 0.99, 0.99), 1); this.vert(d, nd, kd, CELL(cell, 0.01, 0.99), 1);
    this.x.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  solid(geo, color, leaf = 0) {
    const at = this.p.length / 3, P = geo.attributes.position, N = geo.attributes.normal, c = new THREE.Color(color);
    for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); const k = leaf ? 0.4 : 1, n = new THREE.Vector3(N.getX(i) * k, N.getY(i) * k + (leaf ? 0.8 : 0), N.getZ(i) * k).normalize(); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.u.push(...SOLID); this.l.push(leaf); }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.x.push(at + geo.index.getX(i)); else for (let i = 0; i < P.count; i++) this.x.push(at + i);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('uv', this.u, 2); f('leaf', this.l, 1); g.setIndex(this.x);
    g.computeBoundingSphere();
    return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), BARK = '#6c5f50';
const SPRIG = [[0.31, 0], [0.75, 0], [1, 0.25], [1, 0.66], [0.66, 1], [0.36, 1], [0, 0.64], [0, 0.31]]; // the outline of cell [1]
// a leafy card facing outwards, `n` the light it catches
function spray(P, at, out, size, n, k, r) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.1, (r() - 0.5) * 1.1, r() * 6.3)));
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => V((x * size) / 2, (y * size) / 2, 0).applyQuaternion(q).add(at));
  const nn = c.map((p) => p.clone().sub(at).multiplyScalar(0.35).add(n).normalize());
  // (its corners, where the picture is empty, are cut off: what is clear costs as much to draw as what is not)
  const mix = ([a, b, c, d], u, v) => a.clone().multiplyScalar((1 - u) * (1 - v)).addScaledVector(b, u * (1 - v)).addScaledVector(c, u * v).addScaledVector(d, (1 - u) * v);
  const j = SPRIG.map(([u, v]) => P.vert(mix(c, u, v), mix(nn, u, v).normalize(), k, CELL(1, 0.01 + 0.98 * u, 0.01 + 0.98 * v), 1)); for (let i = 1; i < 7; i++) P.x.push(j[0], j[i], j[i + 1]);
}
// Upright crossed pictures of the whole plant.
// near: the plant itself. The pictures are cut to its outline, as the empty corners cost as much to draw as the leaves do.
function crossed(cell, half, h, n, y0, near) {
  const P = new Pile(), N = 40, wide = new Float32Array(N + 1), A = near.attributes.position, I = near.index.array, a = V(0, 0, 0), b = V(0, 0, 0);
  for (let t = 0; t < I.length; t++) { a.fromBufferAttribute(A, I[t]); b.fromBufferAttribute(A, I[t % 3 === 2 ? t - 2 : t + 1]).sub(a); for (let s = 0; s <= 24; s++) { const y = (a.y + b.y * s / 24 - y0) / (h - y0) * N, x = Math.abs(a.x + b.x * s / 24) + 0.06; for (const i of [Math.floor(y), Math.ceil(y)]) if (i >= 0 && i <= N && x > wide[i]) wide[i] = x; } }
  const at = [0, 0.12, 0.2, 0.45, 0.72, 1], w = at.map((t) => wide[Math.round(t * N)]); // (then let out wherever the plant is wider than a straight line from one to the next)
  for (let go = 0; go < 3; go++) for (let k = 0; k < at.length - 1; k++) for (let i = Math.round(at[k] * N); i <= at[k + 1] * N; i++) { const t = (i / N - at[k]) / (at[k + 1] - at[k]), d = wide[i] - w[k] - (w[k + 1] - w[k]) * t; if (d > 0) { w[k] += d; w[k + 1] += d; } }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI, x = Math.cos(a) * half, z = Math.sin(a) * half, o = V(x, 0, z).normalize(), l = o.clone().negate().addScaledVector(UP, 0.9).normalize(), q = o.addScaledVector(UP, 0.9).normalize();
    const j = at.map((t, m) => { const e = Math.min(1, w[m] / half); return [-e, e].map((s) => P.vert(V(x * s, y0 + (h - y0) * t, z * s), l.clone().lerp(q, 0.5 + s / 2).normalize(), 0.7 + 0.3 * t, CELL(cell, 0.5 + 0.49 * s, 0.01 + 0.98 * t), 1)); });
    for (let m = 0; m < at.length - 1; m++) P.x.push(j[m][0], j[m][1], j[m + 1][1], j[m][0], j[m + 1][1], j[m + 1][0]);
  }
  return P.geometry();
}

// a trunk: wider at the root, where it spreads into the ground
const bole = (r0, r1, h, seg = 9) => { const g = new THREE.CylinderGeometry(r1, r0, h, seg, 5, true).translate(0, h / 2 - 0.3, 0), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = 1 + 0.75 * Math.max(0, 1 - (y + 0.3) / 1.1) ** 2 * (1 + 0.35 * Math.sin(Math.atan2(P.getZ(i), P.getX(i)) * 4)); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } g.computeVertexNormals(); return g; };
export function firGeometry() {
  const P = new Pile(), r = mulberry32(3);
  P.solid(bole(0.24, 0.03, 9.7), BARK);
  const T = 11; // (as few boughs as still make a full fir: each is a see-through card, and under the trees they are most of what a phone has to draw)
  for (let t = 0; t < T; t++) {
    const f = t / (T - 1), y = 1.9 + f * 7.3, R = 2.5 * (1 - f) ** 0.82 + 0.34, n = f > 0.8 ? 4 : 5, turn = t * 2.4;
    for (let i = 0; i < n; i++) {
      const a = turn + ((i + (r() - 0.5) * 0.5) / n) * Math.PI * 2, L = R * (0.8 + r() * 0.34), w = L * 0.5 + 0.21, roll = (r() - 0.5) * 0.7;
      const d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z * Math.cos(roll), Math.sin(roll), d.x * Math.cos(roll)), lift = 0.12 * L, drop = (0.30 - 0.12 * f) * L;
      // each bough rises a little from the trunk, then bends down under its own weight and turns up at the tip
      const at = (l, k) => { const v = d.clone().multiplyScalar(l * L).addScaledVector(s, k); v.y += y + lift * Math.sin(l * 2.2) - drop * l * l + 0.06 * L * l ** 6; return v; };
      const nn = (l, k) => d.clone().multiplyScalar(0.25 + 0.6 * l).addScaledVector(s, k * 0.35).addScaledVector(UP, 0.85).normalize(), k = 0.6 + 0.4 * f, dark = [0.5, 0.85, 1.15], L3 = [0, 0.55, 1], H3 = [0.34, 0.34, 0.11]; // (H3: half the width of the picture's bough at the root, the middle and the tip: no more of the card than that)
      for (let q = 0; q < 2; q++) {
        const j = [[q, -1], [q + 1, -1], [q + 1, 1], [q, 1]].map(([i, e]) => P.vert(at(L3[i], e * w * H3[i] / 0.38), nn(L3[i], e), k * dark[i], CELL(0, 0.01 + L3[i] * 0.98, 0.5 + e * H3[i]), 1));
        P.x.push(j[0], j[1], j[2], j[0], j[2], j[3]);
      }
    }
  }
  for (const a of [0.3, 1.87]) { const s = V(Math.cos(a), 0, Math.sin(a)), p = (y, k) => V(0, y, 0).addScaledVector(s, k); P.card(0, [p(8.5, -0.42), p(10.3, -0.36), p(10.3, 0.36), p(8.5, 0.42)], [UP, UP, UP, UP], [0.7, 1, 1, 0.7]); }
  return P.geometry();
}
export function leafyGeometry(balls) {
  const P = new Pile(), r = mulberry32(8), mid = V(0, 5, 0);
  P.solid(bole(0.3, 0.14, 4.9), BARK);
  for (const [R, x, y, z] of balls) {
    const c = V(x, y, z), b = c.clone().sub(V(0, 2.9, 0)), l = b.length();
    P.solid(new THREE.CylinderGeometry(0.04, 0.13, l, 5, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.normalize())).translate(0, 2.9, 0), BARK);
    const n = Math.round(R * 10);
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.4 + r(), s = Math.sqrt(1 - h * h), o = V(Math.cos(a) * s, h, Math.sin(a) * s);
      // boughs reach out unevenly, with gaps of sky between them, and the crown is open underneath
      const lobe = 0.86 + 0.26 * Math.sin(a * 3 + x * 2 + h * 4) * Math.cos(h * 5 + z * 3), q = 0.35 + 0.7 * Math.sqrt(r()) * lobe, at = o.clone().multiplyScalar(R * q).add(c);
      if (h < -0.35 && r() < 0.6) continue;
      if (at.y < 3.3) { for (let q = 0; q < 4; q++) r(); continue; } // (not the odd one lying flat on the air below the crown; the dice are thrown all the same, so the rest of the tree stays as it is)
      const light = at.clone().sub(mid).normalize().addScaledVector(UP, 0.45).normalize();
      const deep = 0.5 + 0.62 * Math.min(1, Math.max(0, (q - 0.4) / 0.5)); // the sprays further in are in the crown's own shade
      spray(P, at, o, R * (0.54 + r() * 0.3) + 0.27, light, deep * (0.55 + 0.45 * Math.min(1, Math.max(0, (at.y - 2.6) / 4.4))), r);
    }
  }
  return P.geometry();
}
export function bushGeometry() {
  const P = new Pile(), r = mulberry32(21);
  for (let i = 0; i < 19; i++) {
    const h = 1 - (i + 0.3) / 13.5, a = i * 2.4, s = Math.sqrt(Math.max(0, 1 - h * h)), o = V(Math.cos(a) * s, h, Math.sin(a) * s), q = 0.35 + r() * 0.38;
    spray(P, o.clone().multiplyScalar(q), o, 0.85 + r() * 0.25, o.clone().addScaledVector(UP, 0.6).normalize(), (0.4 + 1.6 * (q - 0.35)) * (0.6 + 0.4 * Math.max(0, h)), r);
  }
  return P.geometry();
}
// the plain ones, for further off: whole cards
export const plainFar = (k) => { const { half, h, y } = PLANT[k], P = new Pile(), n = k === 'fir' ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI, x = Math.cos(a) * half, z = Math.sin(a) * half, o = V(x, 0, z).normalize(), l = o.clone().negate().addScaledVector(UP, 0.9).normalize(), q = o.addScaledVector(UP, 0.9).normalize();
    P.card(['fir', 'leafy', 'bush'].indexOf(k), [V(-x, y, -z), V(x, y, z), V(x, y + h, z), V(-x, y + h, -z)], [l, q, q, l], [0.7, 0.7, 1, 1]);
  }
  return P.geometry();
};
const far = (cell, k, near, n = 2) => crossed(cell, PLANT[k].half, PLANT[k].y + PLANT[k].h, n, PLANT[k].y, near);
export const firFar = () => far(0, 'fir', firGeometry(), 3), leafyFar = (balls) => far(1, 'leafy', leafyGeometry(balls)), bushFar = () => far(2, 'bush', bushGeometry());

// Ferns: a dozen fronds arching out from the middle. Broad-leaved plants: the same, fewer, wider and flatter.
export function fernGeometry(broad = false) {
  const P = new Pile(), r = mulberry32(broad ? 9 : 5), n = broad ? 8 : 12;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.4, L = (broad ? 0.42 : 0.72) * (0.75 + r() * 0.45), w = L * (broad ? 0.3 : 0.2), rise = (broad ? 0.75 : 1.05) - (i / n) * 0.55, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), N = broad ? 2 : 3;
    let p = V(0, 0, 0), e = rise; const pts = [p.clone()]; for (let k = 0; k < N; k++) { p.addScaledVector(d, Math.cos(e) * L / N).addScaledVector(UP, Math.sin(e) * L / N); pts.push(p.clone()); e -= broad ? 0.6 : 0.52; }
    const ids = pts.map((q, k) => { const t = k / N, nn = d.clone().multiplyScalar(0.35).addScaledVector(UP, 1).normalize(), b = 0.35 + 0.65 * t; return [-1, 1].map((m) => P.vert(q.clone().addScaledVector(s, m * w).addScaledVector(UP, broad ? 0.04 * L : 0), nn, b, CELL(2, (broad ? 0.75 : 0.25) + m * (broad ? 0.245 : 0.19), 0.01 + t * 0.98), 1)); });
    for (let k = 0; k < N; k++) P.x.push(ids[k][0], ids[k][1], ids[k + 1][1], ids[k][0], ids[k + 1][1], ids[k + 1][0]);
  }
  return P.geometry();
}

// A clump of reeds: tall blades from the grass pictures, drawn out long, with bulrushes standing among them.
export function reedGeometry() {
  const P = new Pile(), r = mulberry32(5);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = 0.06 + r() * 0.3, h = 1.25 + r() * 0.85, w = 0.34 + r() * 0.16, x = Math.cos(a) * d, z = Math.sin(a) * d, b = a + 1.2 + r(), cx = Math.cos(b) * w, cz = Math.sin(b) * w, lx = Math.cos(a) * 0.16, lz = Math.sin(a) * 0.16, v0 = i & 1 ? 0.03 : 0.53, n = V(Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4).normalize();
    const j = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([s, k]) => P.vert(V(x + s * cx + lx * k, -0.35 + (h + 0.35) * k, z + s * cz + lz * k), n, 0.45 + 0.6 * k, CELL(3, s < 0 ? 0.02 : 0.98, v0 + k * 0.45), 1));
    P.x.push(j[0], j[1], j[2], j[0], j[2], j[3]);
  }
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.34, h = 1.5 + r() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d;
    P.solid(new THREE.CylinderGeometry(0.005, 0.008, h, 4, 1, true).translate(x, h / 2 - 0.35, z), '#8a8a52'); P.solid(new THREE.CapsuleGeometry(0.021, 0.15, 3, 8).translate(x, h - 0.46, z), '#7a4f30');
  }
  return P.geometry();
}

// Gusts: wide bands of stronger wind rolling over the island, about 6 m/s from the south-west, each
// one bending the grass and leaning the plants as it passes. The same in every shader that sways.
export const GUST_GLSL = `
  const vec2 WIND = vec2(0.8, 0.6);
  float gust(vec2 p, float t) {
    float ph = dot(p, WIND) * 0.09 - t * 0.55 + sin(dot(p, vec2(-0.6, 0.8)) * 0.045 + t * 0.1) * 1.6;
    float g = 0.5 + 0.5 * sin(ph); g *= g; return g * g;
  }
`;

// the same gust, read on the CPU (for the sound of the wind)
export function gustAt(x, z, t) {
  const ph = (x * 0.8 + z * 0.6) * 0.09 - t * 0.55 + Math.sin((-x * 0.6 + z * 0.8) * 0.045 + t * 0.1) * 1.6;
  const g = 0.5 + 0.5 * Math.sin(ph); return g * g * g * g;
}

// The edges of leaves are smoothed by the samples the picture is drawn with (alphaToCoverage), as every other edge is. And
// what melts away does so in the same way: `k`, from 1 to 0, is how much of each pixel is left, a little uneven from one to the
// next so that it goes in more than four steps.
// A plant that is wholly dissolved is dropped at its corners, before any of its pixels are worked out and thrown away.
export const gone = (k) => `if (${k}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`;
export const thin = (k) => `{ float left = ${k}; if (left < 0.995) { left += (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) - 0.5) * 0.24 * min(1.0, left * 6.0); if (left < 0.1) discard; diffuseColor.a *= min(1.0, left); } }`;

// The light on leaves, worked out at the corners of each card and blended across it, instead of anew at every pixel: most of those lie behind
// other leaves, and a phone's chip cannot tell which until it has worked them all out. The sun, the sky, the sun coming through (`glow`), and
// the floodlights by night; a torch or a shot is still worked out pixel by pixel, while there is one. For what no shadow is drawn on.
// wood: `vLeaf` tells the wood, which is lit in full, from the leaves.
// far: a flat picture, so far off that torches, tint and haze can be had from its corners as well. A leaf's pixel is then a look at the
// picture and little else (and a forest is mostly leaves behind leaves: it is what a phone's graphics chip has most to do with).
export function cornerLight(sh, glow, wood = false, far = false) {
  const L = THREE.ShaderChunk.lights_fragment_begin, cut = L.indexOf('#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n\tvec3 sunAt'); if (cut < 0) { console.error('leaves: three.js shader changed'); return; }
  const put = (k, a, b) => { if (!sh[k].includes(a)) console.error('leaves: nowhere to put', a); sh[k] = sh[k].replace(a, b); };
  sh.vertexShader = 'varying mediump vec3 vLit;\n' + sh.vertexShader; sh.fragmentShader = 'varying mediump vec3 vLit;\n' + sh.fragmentShader;
  put('vertexShader', 'void main() {', '#include <lights_pars_begin>\nvoid main() {');
  put('vertexShader', '#include <shadowmap_pars_vertex>', ''); // (it would name the lights a second time; the corners hand nothing on for the shadows: main.js)
  put('vertexShader', '#include <shadowmap_vertex>', `{ vec3 nrm = normalize( transformedNormal ), eye = - mvPosition.xyz; vLit = ambientLightColor;
      #if NUM_DIR_LIGHTS > 0
      vLit += max( dot( nrm, directionalLights[ 0 ].direction ), 0.0 ) * directionalLights[ 0 ].color;
      #endif
      #if NUM_HEMI_LIGHTS > 0
      vLit += getHemisphereLightIrradiance( hemisphereLights[ 0 ], nrm );
      #endif
      vLit *= RECIPROCAL_PI;
      if ( uPoolAt.w > 0.0 ) { vec3 lit = poolLight( ( vec4( mvPosition.xyz - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz, normalize( ( vec4( nrm, 0.0 ) * viewMatrix ).xyz ) );
        #ifdef LIGHT_AMP
        lit *= LIGHT_AMP / ( 1.0 + 0.7 * max( 0.0, LIGHT_AMP - 1.0 ) * lit.r );
        #endif
        vLit += lit; }
      #if NUM_DIR_LIGHTS > 0
      { float tr = 1.0 - clamp( dot( normalize( eye ), directionalLights[ 0 ].direction ) * 0.5 + 0.5, 0.0, 1.0 ); tr *= tr; vLit += directionalLights[ 0 ].color * ( tr * tr ) * ${glow}; }
      #endif
      ${far ? `IncidentLight dl; vec3 at = mvPosition.xyz;
      #if NUM_POINT_LIGHTS > 0
      for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) if ( pointLights[ i ].distance > 0.01 ) { getPointLightInfo( pointLights[ i ], at, dl ); vLit += max( dot( nrm, dl.direction ), 0.0 ) * dl.color * RECIPROCAL_PI; }
      #endif
      #if NUM_SPOT_LIGHTS > 0
      for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) if ( spotLights[ i ].distance > 0.01 ) { getSpotLightInfo( spotLights[ i ], at, dl ); if ( dl.visible ) vLit += smoothstep( -0.12, 0.1, dot( nrm, dl.direction ) ) * max( dot( nrm, normalize( dl.direction + nrm * 0.42 ) ), 0.0 ) * dl.color * RECIPROCAL_PI; }
      #endif
      vLit *= vColor;
      #ifdef USE_FOG
      vMist = smoothstep( fogNear, fogFar, length( mvPosition.xyz ) );
      #endif` : ''}
    }`);
  if (far) {
    const own = 'varying mediump float vMist;\n'; sh.vertexShader = own + sh.vertexShader.replace('void main() {', '#if defined( USE_FOG ) && ! defined( SHARED_LIGHT )\nuniform float fogNear, fogFar;\n#endif\nvoid main() {'); sh.fragmentShader = own + sh.fragmentShader;
    put('fragmentShader', '#include <color_fragment>', ''); put('fragmentShader', 'float vFogDepth = length( vViewPosition );', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, vMist );'); put('fragmentShader', '#include <fog_fragment>', '');
    put('fragmentShader', '#include <lights_fragment_begin>', 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vLit;'); put('fragmentShader', '#include <lights_fragment_maps>', ''); put('fragmentShader', '#include <lights_fragment_end>', ''); return;
  }
  put('fragmentShader', '#include <lights_fragment_begin>', L.slice(0, cut) + (wood ? 'if ( vLeaf > 0.5 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * vLit; else {\n' + L.slice(cut) : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vLit;'));
  put('fragmentShader', '#include <lights_fragment_maps>', wood ? '#include <lights_fragment_maps>' : ''); put('fragmentShader', '#include <lights_fragment_end>', wood ? '#include <lights_fragment_end>\n}' : '');
}

// Their one material: wood keeps its colour, leaves take the plant's.
const BARK_L = LAY.bark.toFixed(1);
// corner: lit at the corners (what no shadow is drawn on: the trees and the bushes)
export function leafMaterial(distant = false, corner = false) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: distant ? FAR.texture : sheet, alphaTest: 0.37, alphaToCoverage: true, side: THREE.DoubleSide });
  const time = { value: 0 };
  m.userData.time = time;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uRime = RIME; surfUniforms(sh);
    sh.vertexShader = 'attribute float leaf; varying float vLeaf; varying vec2 vBk; uniform float uTime;\n' + GUST_GLSL + sh.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        vLeaf = leaf; vBk = vec2((abs(normal.x) > abs(normal.z) ? position.z : position.x) * 1.1, position.y * 0.55);
        #ifdef USE_INSTANCING_COLOR
        vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, leaf);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float sway = leaf * 0.012 * position.y;
        transformed.xz += sway * vec2(sin(uTime * 1.3 + instanceMatrix[3].x + position.y * 0.6), cos(uTime * 1.1 + instanceMatrix[3].z + position.x));
        // a gust leans the whole crown downwind (the wind's way turned into the plant's own frame)
        float gs = gust(instanceMatrix[3].xz, uTime);
        float sc = length(instanceMatrix[0].xyz); vec3 lw = transpose(mat3(instanceMatrix)) * vec3(WIND.x, 0.0, WIND.y) / max(1e-4, sc * sc);
        transformed.xz += lw.xz * gs * leaf * 0.022 * position.y * (1.0 + 0.25 * sin(uTime * 4.0 + instanceMatrix[3].x));
        #endif`);
    sh.fragmentShader = 'varying float vLeaf; varying vec2 vBk; uniform float uRime;\n' + SURF_GLSL + sh.fragmentShader
      // sun through the leaves: looking toward it, a crown glows a warm green at its edges and thin parts
      .replace('#include <lights_fragment_end>', corner ? '#include <lights_fragment_end>' : `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float tr = pow(1.0 - clamp(dot(normalize(vViewPosition), directionalLights[0].direction) * 0.5 + 0.5, 0.0, 1.0), 4.0);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * tr * vLeaf * 0.8 * vec3(1.05, 1.15, 0.7); }
        #endif`)
      .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv);
        // a crown's picture thins out as it shrinks with distance: let more of its edges through, to keep it full
        vec2 px = vMapUv * vec2(textureSize(map, 0)), ddx = dFdx(px), ddy = dFdy(px); tx.a *= 1.0 + 0.16 * max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy))));
        ${distant ? 'vec3 br = vec3(0.0); diffuseColor.rgb *= tx.rgb * 2.7; diffuseColor.a *= tx.a; // (a picture is all leaf)' : `vec3 bk = vec3(1.0), br = vec3(0.0); vec2 bx = dFdx(vBk), by = dFdy(vBk); if (vLeaf < 0.5) { bk = surfCG(vBk, bx, by, ${BARK_L}); br = surfRG(vBk, bx, by, ${BARK_L}); } // (the bark is only looked up where there is bark: leaves are most of what is drawn)
        diffuseColor.rgb *= mix(bk, tx.rgb * 2.7, vLeaf); diffuseColor.a *= mix(1.0, tx.a, vLeaf);`}
        ${RIME_GLSL}`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        ${distant && corner ? '' : thin('mix(1.0, smoothstep(1.3, 2.2, vViewPosition.z), vLeaf)')} // leaves right in front of the eye melt away`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (vLeaf < 0.5) normal = normalize(normal + (vec3(1.0, 0.0, 0.0) * br.x + mat3(viewMatrix) * vec3(0.0, 1.0, 0.0) * br.y) * 1.4 * (1.0 - vLeaf));')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    if (corner) cornerLight(sh, '0.8 * vec3(1.05, 1.15, 0.7)', !distant, distant);
  };
  return m;
}

// ---------------- grass ----------------
// A square of tufts that stays round the camera; each tuft has its fixed place in the world, and
// reads the ground's height and colour there from two small textures. One draw call.
const SPAN = 56, PATCHES = 8, PATCH = SPAN / PATCHES;
const wrap = (i) => (((i + PATCHES / 2) % PATCHES) + PATCHES) % PATCHES; // which patch lies on a cell (the shader has the square's middle at the seed's 0.5)
const _e = new THREE.Vector3(), _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _b = new THREE.Sphere();
const f1 = (v) => v.toFixed(6);
// a card of grass without its two upper corners, where neither picture has a blade
function blades(w, h) {
  const at = [[0, 0], [1, 0], [1, 0.67], [0.67, 1], [0.28, 1], [0, 0.72]], g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  f('position', at.flatMap(([u, v]) => [(u - 0.5) * w, (v - 0.5) * h, 0]), 3); f('normal', at.flatMap(() => [0, 0, 1]), 3); f('uv', at.flat(), 2); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]); return g;
}
export class Grass {
  // geo, tint: another plant in place of grass, of its own colour (ferns, broad leaves); hTex: a height texture to share
  constructor(heights, ground, W1, half, count = 7000, { geo: own = null, tint = null, hTex: shared = null, seed: dice = 77 } = {}) {
    const hTex = shared || new THREE.DataTexture(heights, W1, W1, THREE.RedFormat, THREE.FloatType); if (!shared) hTex.needsUpdate = true; this.hTex = hTex;
    const gTex = new THREE.DataTexture(ground, W1, W1); gTex.magFilter = gTex.minFilter = THREE.LinearFilter; gTex.needsUpdate = true; this.gTex = gTex;
    const one = blades(0.86, 0.43).translate(0, 0.195, 0), base = own || mergeGeometries([one, one.clone().rotateY(1.57)]);
    const geo = (this.geo = new THREE.InstancedBufferGeometry()); geo.index = base.index; for (const k of own ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv']) geo.setAttribute(k, base.attributes[k]);
    const r = mulberry32(dice), seed = new Float32Array(count * 4); for (let i = 0; i < seed.length; i++) seed[i] = r();
    this.patches(seed, count, ground, W1, half);
    geo.setAttribute('seed', this.shown = new THREE.InstancedBufferAttribute(new Float32Array(this.seed), 4).setUsage(THREE.DynamicDrawUsage)); geo.instanceCount = count;
    const mat = new THREE.MeshLambertMaterial({ map: sheet, alphaTest: 0.36, alphaToCoverage: true, side: THREE.DoubleSide });
    this.time = { value: 0 }; this.eye = { value: new THREE.Vector2() };
    mat.customProgramCacheKey = () => `grass ${own ? tint.join() : ''}`; // (or all of them would share the first one's shader, and the ferns come out as black grass)
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: this.time, uEye: this.eye, uH: { value: hTex }, uG: { value: gTex } });
      sh.vertexShader = `${own ? 'attribute vec3 color; ' : ''}attribute vec4 seed; uniform float uTime; uniform vec2 uEye; uniform sampler2D uH, uG; varying vec3 vGround;${GUST_GLSL}
        float ground(vec2 p) { // exactly on the terrain's triangles
          vec2 f = clamp((p + ${f1(half)}) / ${f1((half * 2) / (W1 - 1))}, 0.0, ${f1(W1 - 1.001)}); ivec2 i = ivec2(f); f -= vec2(i);
          float b = texelFetch(uH, i + ivec2(0, 1), 0).r, d = texelFetch(uH, i + ivec2(1, 0), 0).r;
          float lower = step(f.x + f.y, 1.0), a = texelFetch(uH, i + ivec2(1.0 - lower), 0).r; // the triangle's third corner
          vec2 k = mix(1.0 - f, f, lower);
          return a + mix((b - a) * k.x + (d - a) * k.y, (d - a) * k.x + (b - a) * k.y, lower);
        }\n` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `float sa = sin(seed.z * 6.283), ca = cos(seed.z * 6.283); vec3 objectNormal = ${own ? 'vec3(normal.x * ca + normal.z * sa, normal.y, normal.z * ca - normal.x * sa)' : 'vec3(0.0, 1.0, 0.0)'};`)
        .replace('#include <begin_vertex>', `
          float up = ${own ? 'color.r * 0.8' : 'uv.y'};
          ${own ? '' : 'vMapUv = vec2(0.5 + 0.5 * clamp(uv.x, 0.01, 0.99), (seed.z < 0.5 ? 0.25 : 0.0) + 0.25 * clamp(uv.y, 0.03, 0.98));'}
          vec2 spot = uEye + (fract(seed.xy - uEye / ${f1(SPAN)}) - 0.5) * ${f1(SPAN)};
          float far = length(spot - uEye);
          vec4 gr = texture2D(uG, (spot + ${f1(half)}) / ${f1(half * 2)} * ${f1((W1 - 1) / W1)} + ${f1(0.5 / W1)});
          float rnd = fract(seed.z * 7.13 + seed.w * 3.71), size = (1.0 - smoothstep(${f1(SPAN * 0.3)}, ${f1(SPAN * 0.5)}, far)) * step(seed.w, gr.a * 1.1) * (0.6 + 0.8 * rnd);
          vGround = ${tint ? `mix(vec3(${tint.map(f1).join(', ')}), gr.rgb * gr.rgb, 0.3)` : 'gr.rgb * gr.rgb * vec3(1.12, 1.2, 0.95)'} * (0.42 + 0.95 * up) * (0.8 + 0.45 * seed.z);
          vec3 transformed = vec3(position.x * ca + position.z * sa, position.y, position.z * ca - position.x * sa) * size;
          transformed.xz += vec2(sin(uTime * 1.9 + spot.x * 0.35), cos(uTime * 1.6 + spot.y * 0.3)) * up * 0.06 * size;
          // a gust flattens it downwind and sets it shivering; the bent blades catch the light
          float gs = gust(spot, uTime);
          transformed.xz += (WIND * (0.2 + 0.03 * sin(uTime * 9.0 + seed.z * 40.0)) * gs) * up * size;
          transformed.y -= gs * 0.05 * up * size;
          vGround *= 1.0 + 0.4 * gs * up;
          transformed += vec3(spot.x, ground(spot) - 0.02, spot.y);`);
      sh.fragmentShader = 'varying vec3 vGround;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', 'diffuseColor.rgb *= vGround * 2.5;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false;
  }
  // The square is made up of patches, each the same tufts wherever it falls: those behind the camera, and those where
  // nothing grows, are left out. (A patch is a cell of a grid over the whole island, so what grows in each is known.)
  patches(seed, count, ground, W1, half) {
    const at = Array.from({ length: PATCHES * PATCHES }, () => []); for (let i = 0; i < count; i++) at[Math.floor(seed[i * 4] * PATCHES) + PATCHES * Math.floor(seed[i * 4 + 1] * PATCHES)].push(i);
    this.seed = new Float32Array(count * 4); this.from = [0]; let n = 0; for (const l of at) { for (const i of l) { this.seed.set(seed.subarray(i * 4, i * 4 + 4), n * 4); n++; } this.from.push(n); }
    const cs = (half * 2) / (W1 - 1), M = (this.M = Math.ceil(half / PATCH) + 1); this.grows = new Uint8Array(4 * M * M);
    for (let z = 0; z < W1; z++) for (let x = 0; x < W1; x++) if (ground[(z * W1 + x) * 4 + 3]) for (const dz of [-cs, cs]) for (const dx of [-cs, cs]) { // (what grows at one point of the map is felt as far as the next)
      const i = Math.floor((x * cs - half + dx) / PATCH) + M, j = Math.floor((z * cs - half + dz) / PATCH) + M; if (i >= 0 && j >= 0 && i < 2 * M && j < 2 * M) this.grows[j * 2 * M + i] = 1;
    }
    this.was = ''; this.have = new Set(); this.age = 0; this.thick = 0;
  }
  // (Those just out of the picture are taken along, so that turning round does not hand the card a new list every frame.)
  pick(cam, height) {
    const e = _e.setFromMatrixPosition(cam.matrixWorld), M = this.M, list = [], have = this.have; let miss = false; _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const i0 = Math.floor((e.x - SPAN / 2) / PATCH), j0 = Math.floor((e.z - SPAN / 2) / PATCH);
    for (let j = j0; j <= j0 + PATCHES; j++) for (let i = i0; i <= i0 + PATCHES; i++) {
      if (i < -M || j < -M || i >= M || j >= M || !this.grows[(j + M) * 2 * M + i + M]) continue;
      const x = (i + 0.5) * PATCH, z = (j + 0.5) * PATCH, dx = Math.max(0, Math.abs(x - e.x) - PATCH / 2), dz = Math.max(0, Math.abs(z - e.z) - PATCH / 2), d = dx * dx + dz * dz; if (d > SPAN * SPAN / 4) continue;
      _b.center.set(x, height(x, z) + 0.4, z); _b.radius = PATCH + 6; if (!_f.intersectsSphere(_b)) continue; const id = wrap(i) + PATCHES * wrap(j); list.push([d, id]);
      if (!miss && !have.has(id)) { _b.radius = PATCH; miss = _f.intersectsSphere(_b); }
    }
    if (!miss && ++this.age < 45 && this.thick === detail.grass) return; this.age = 0;
    list.sort((a, b) => a[0] - b[0]); // nearest first: they hide what is behind them
    const on = [...new Set(list.map((l) => l[1]))], key = on.slice().sort().join() + '|' + detail.grass; this.thick = detail.grass; if (key === this.was) return; this.was = key; have.clear(); for (const k of on) have.add(k);
    let n = 0; for (const k of on) { const a = this.from[k], b = a + Math.ceil((this.from[k + 1] - a) * detail.grass); this.shown.array.set(this.seed.subarray(a * 4, b * 4), n * 4); n += b - a; }
    this.geo.instanceCount = n; this.shown.clearUpdateRanges(); this.shown.addUpdateRange(0, n * 4); this.shown.needsUpdate = n > 0;
  }
}
