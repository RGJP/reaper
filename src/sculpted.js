// The allied soldier, part by part, as scripts/sculpt_soldier.mjs made him (public/surf/soldier.bin): uniform, boots, hands, vest,
// pouches, pack, helmet. body.js picks the parts an outfit has and gives each its colour; here they are laid out for the shader:
// the shade in the creases goes into the colour, and the cloth is wrapped round each limb so that its pattern never stretches.
import * as THREE from 'three';
import { fetchRaw, file as named } from './files.js';

let file = null; const parts = new Map();
export const sculpted = () => !!file, hasPart = (n) => parts.has(n), handInfo = (n) => file.hands[n]; // (how a hand sits on its gun: scripts/hands.mjs)
export async function loadSoldier(base = './') {
  for (let go = 0; go < 3 && !file; go++) try {
    const buf = await new Response(new Response(await fetchRaw(named(base, 'surf/soldier.bin'))).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), L = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L))), n = h.nv;
    let o = 4 + L; const take = (T, k) => { const a = new T(buf, o, k); o += a.byteLength; return a; };
    file = { hands: h.hands, lo: h.lo, k: h.size / 65535, pos: take(Uint16Array, n * 4), nor: take(Int8Array, n * 4), ex: take(Uint8Array, n * 4), bi: take(Uint8Array, n * 4), bw: take(Uint8Array, n * 4), ix: take(Uint16Array, h.ni) }; for (const p of h.parts) parts.set(p.name, p);
  } catch (e) { /* (once more; without it he is put together from plain shapes) */ }
  return !!file;
}

// How the cloth runs over a part. `wrap`: round an upright middle [x, z, half width, half depth], the seam on its inner side ('in')
// or behind ('back'); `dome`: out from the crown; otherwise each face from its own side.
const TRUNK = { wrap: [0, 0, 0.19, 0.13], seam: 'back' }, NECK = { wrap: [0, 0.012, 0.09, 0.085], seam: 'back' }, ARM = { wrap: [0.215, 0.01, 0.072, 0.078], seam: 'in', top: 1.545 }, WRIST = { wrap: [0.215, 0.005, 0.045, 0.045], seam: 'in' }, LEG = { wrap: [0.1, 0.004, 0.09, 0.1], seam: 'in' }, DOME = { dome: [1.588 + 0.236, 0.008] };
const RUN = { viewSleeve: ARM, viewCuff: WRIST, viewFore: WRIST, viewGauntlet: WRIST, shirt: TRUNK, shirtIn: TRUNK, scarf: NECK, pants: LEG, sleeve: ARM, cuff: WRIST, fore: WRIST, gauntlet: WRIST, shell: DOME, loops: DOME, padding: DOME };

const PI2 = Math.PI * 2, made = new Map(), KEEP = new Set(['pack', 'packWeb', 'packBits', 'velcro', 'packStraps', 'harness', 'harnessWeb', 'pouchWeb', 'vest', 'vestWeb', 'beltPouch', 'beltMags', 'holster', 'battery']);
// Part `name` ready for use, wrapped and shaded; made once and shared by every outfit that has it.
function ready(name, scale, bare, hard) {
  const id = `${name} ${scale} ${bare} ${hard}`; let m = made.get(id); if (m) return m;
  const p = parts.get(name), { lo, k, pos, nor, ex, bi, bw, ix } = file, run = RUN[name] || RUN[name.replace(/[RL]$/, '')], now = new Map(), U = 1.9 * scale, from = [], uv = [], idx = new Uint32Array(p.m); // (1.9: body.js UVS, how often the camouflage repeats in a metre)
  const at = (v, j) => lo[j] + pos[v * 4 + j] * k, X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], T = [0, 0, 0];
  const angle = (x, z, side) => { const [cx, cz, a, b] = run.wrap; return run.seam === 'back' ? Math.atan2((x - cx) / a, -(z - cz) / b) : Math.atan2((z - cz) / b, (x * side - cx) / a); };
  let n = 0; const add = (v, key, u, w) => { const id = v * 32 + key; let q = now.get(id); if (q === undefined) { now.set(id, (q = from.length)); from.push(v); uv.push(u * U, w * U); } idx[n++] = q; }; // (the same corner again where the pattern has a seam)
  for (let t = p.i; t < p.i + p.m; t += 3) {
    for (let j = 0; j < 3; j++) { const v = (T[j] = p.v + ix[t + j]); X[j] = at(v, 0); Y[j] = at(v, 1); Z[j] = at(v, 2); }
    if (run && run.wrap) {
      const side = run.seam === 'in' && X[0] + X[1] + X[2] < 0 ? -1 : 1, R = (run.wrap[2] + run.wrap[3]) / 2, mid = angle((X[0] + X[1] + X[2]) / 3, (Z[0] + Z[1] + Z[2]) / 3, side);
      for (let j = 0; j < 3; j++) { let a = angle(X[j], Z[j], side), c = 1; if (a - mid > Math.PI) { a -= PI2; c = 0; } else if (mid - a > Math.PI) { a += PI2; c = 2; } let y = Y[j]; if (run.top && y > run.top) y = run.top + 0.075 * Math.asin(Math.min(1, (y - run.top) / 0.075)); add(T[j], c + (side < 0 ? 4 : 0), side * a * R + side * 0.9, y); }
    } else if (run) {
      const [cy, cz] = run.dome; for (let j = 0; j < 3; j++) { const x = X[j], z = Z[j] - cz, l = Math.hypot(x, z), th = Math.atan2(l, Y[j] - cy) * 0.13 / (l || 1); add(T[j], 0, x * th, z * th); }
    } else {
      const ux = X[1] - X[0], uy = Y[1] - Y[0], uz = Z[1] - Z[0], vx = X[2] - X[0], vy = Y[2] - Y[0], vz = Z[2] - Z[0], A = uy * vz - uz * vy, B = uz * vx - ux * vz, C = ux * vy - uy * vx, a = Math.abs(A), b = Math.abs(B), d = Math.abs(C), g = a > d && a > b ? 0 : b > d ? 1 : 2, s = (g === 0 ? A : g === 1 ? B : C) < 0 ? 1 : 0;
      for (let j = 0; j < 3; j++) add(T[j], 8 + g * 2 + s, g === 0 ? (s ? 1 : -1) * Z[j] + 0.37 : (g === 2 && s ? -1 : 1) * X[j], g === 1 ? Z[j] : Y[j]);
    }
  }
  const c = from.length; m = { n: c, idx, uv: Float32Array.from(uv), pos: new Float32Array(c * 3), nrm: new Float32Array(c * 3), dim: new Float32Array(c), si: new Uint8Array(c * 4), sw: new Uint8Array(c * 4) };
  for (let q = 0; q < c; q++) {
    const v = from[q], i = v * 4, e = (ex[i + 2] - 128) / 128; m.dim[q] = (0.36 + 0.64 * ex[i + (bare ? 1 : 0)] / 255) * (1 + (e > 0 ? Math.min(e, 0.8) * (hard ? 0.4 : 0.16) : Math.max(e, -0.8) * 0.4)); // (dark in the creases, worn at the edges)
    for (let j = 0; j < 3; j++) { m.pos[q * 3 + j] = at(v, j); m.nrm[q * 3 + j] = nor[i + j] / 127; } for (let j = 0; j < 4; j++) { m.si[q * 4 + j] = bi[i + j]; m.sw[q * 4 + j] = bw[i + j]; }
  }
  m.name = name; made.set(id, m); return m;
}
// Add part `name` to a Sculpt in a colour. `cam`: how much of the camouflage; `lay`: what it is made of; `bare`: shaded as on a man with
// no kit on; `scale`: how many times the pattern is repeated; `hard`: its edges show wear.
export function putPart(S, name, color, lay, { cam = 0, bare = false, scale = 1, hard = false } = {}) { if (parts.has(name)) (S.baked || (S.baked = [])).push({ m: ready(name, scale, bare, hard), c: new THREE.Color(color), cam, lay }); }
// Everything in a Sculpt, its own shapes first, as one geometry
export function joined(S) {
  const n0 = S.pos.length / 3, i0 = S.idx.length, L = S.baked; let n = n0, i = i0; for (const b of L) { n += b.m.n; i += b.m.idx.length; }
  const A = { position: [3, S.pos], normal: [3, S.nrm], color: [3, S.col], uv: [2, S.uv], cam: [1, S.cam], lay: [1, S.lay] }, g = new THREE.BufferGeometry(), out = {}; for (const k in A) { out[k] = new Float32Array(n * A[k][0]); out[k].set(A[k][1]); g.setAttribute(k, new THREE.BufferAttribute(out[k], A[k][0])); }
  const keep = new Uint8Array(n).fill(2, 0, n0); // (which corners stay in his simpler versions: lod.js. Face, beard and glasses, twice as far off as the webbing on his back with what it lies on)
  const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ix = new (n > 65535 ? Uint32Array : Uint16Array)(i); si.set(S.si); sw.set(S.sw); ix.set(S.idx); let v = n0, t = i0;
  for (const { m, c, cam, lay } of L) {
    if (KEEP.has(m.name)) keep.fill(1, v, v + m.n); out.position.set(m.pos, v * 3); out.normal.set(m.nrm, v * 3); out.uv.set(m.uv, v * 2); si.set(m.si, v * 4); sw.set(m.sw, v * 4); out.cam.fill(cam, v, v + m.n); out.lay.fill(lay, v, v + m.n);
    for (let q = 0, w = v * 3; q < m.n; q++) { const d = m.dim[q]; out.color[w++] = Math.min(1, c.r * d); out.color[w++] = Math.min(1, c.g * d); out.color[w++] = Math.min(1, c.b * d); }
    for (let q = 0; q < m.idx.length; q++) ix[t++] = m.idx[q] + v; v += m.n;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.userData.keep = keep; return g;
}
// The same in 44 bytes a corner instead of 60 (once its simpler versions have been asked for: those are worked out from the full numbers)
export function slim(g) {
  const A = g.attributes, n = A.position.count, N = new Int8Array(n * 4), C = new Uint16Array(n * 4), a = A.normal.array, c = A.color.array, k = A.cam.array;
  for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { N[i * 4 + j] = Math.round(a[i * 3 + j] * 127); C[i * 4 + j] = Math.round(c[i * 3 + j] * 65535); } C[i * 4 + 3] = Math.round(Math.min(1, k[i]) * 65535); }
  const p = new THREE.InterleavedBuffer(N, 4), q = new THREE.InterleavedBuffer(C, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(p, 3, 0, true)); g.setAttribute('color', new THREE.InterleavedBufferAttribute(q, 3, 0, true)); g.setAttribute('cam', new THREE.InterleavedBufferAttribute(q, 1, 3, true)); return g;
}
