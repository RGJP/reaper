// The island as it looks from afar. Everything is there in full within REACH of the camera (or as far as a magnifier shows it), a
// SIDE of land at a time; beyond that each side is one solid lump of plain coloured triangles instead: the ground, a few faces
// to a tree, the larger pieces of what is built. All those lumps are drawn in a single call, with no textures, no shadows and
// nothing see-through, so one can look right across the island and it costs next to nothing. (Trees are cheap pictures from closer by
// than that already: those go on for WOOD times as far, and are lumps of their own.)
import * as THREE from 'three';
import { coarse } from './simplify.js';
import { COLD, RIME_GLSL, noiseMap } from './surface.js';
import { WORLD_AT } from './carry.js';
import { OFF, focal, lodReady, send } from './lod.js';
import { detail } from './perf.js';

export const SIDE = 80, REACH = 250, WOOD = 1.9; // metres (SIDE: the same as World's chunks)
// The lumps have simpler versions of their own (lod.js): how far those stray, in metres, and how much room in the index is kept for them.
const STRAY = [0.3, 0.7, 1.5], ROOM = 1.1;
const SLACK = 14, PIECE = 2.6, MANY = 60, _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _f = new THREE.Frustum(), _m = new THREE.Matrix4(), nearer = (a, b) => a.d - b.d;

// ---------------- simple shapes ----------------
// corners [x, y, z, how light], and triangles over them; `mid`: what the faces look away from
function shape(P, I, mid) { return { p: P, i: I, n: P.map(([x, y, z]) => { const v = new THREE.Vector3(x - mid[0], (y - mid[1]) * 0.6, z - mid[2]).normalize(); v.y += 0.55; v.normalize(); return [v.x, v.y, v.z]; }) }; }
function rings(list, sides, top, foot, mid, twist = 0.4) { // rings: [radius, y, light], from the bottom up, closed at the top and (foot) the bottom
  const P = [], I = []; list.forEach(([r, y, l], k) => { for (let s = 0; s < sides; s++) { const a = (s + (k & 1) * 0.5) / sides * Math.PI * 2 + twist, w = r * (1 + 0.13 * Math.sin(s * 2.7 + k * 1.9)); P.push([Math.cos(a) * w, y, Math.sin(a) * w, l]); } });
  for (let k = 0; k + 1 < list.length; k++) for (let s = 0; s < sides; s++) { const a = k * sides + s, b = k * sides + (s + 1) % sides, c = a + sides, d = b + sides; if (k & 1) I.push(a, d, b, a, c, d); else I.push(a, c, b, b, c, d); }
  const L = (list.length - 1) * sides; P.push([0, top[0], 0, top[1]]); for (let s = 0; s < sides; s++) I.push(L + s, P.length - 1, L + (s + 1) % sides);
  if (foot) { P.push([0, foot[0], 0, foot[1]]); for (let s = 0; s < sides; s++) I.push(s, (s + 1) % sides, P.length - 1); }
  return shape(P, I, mid);
}
const both = (a, b) => ({ p: [...a.p, ...b.p], n: [...a.n, ...b.n], i: [...a.i, ...b.i.map((k) => k + a.p.length)] });
const PLANTS = {
  pine: both(rings([[1.75, 1.3, 0.42]], 5, [6.6, 0.7], null, [0, 3, 0]), rings([[1.15, 4.8, 0.55]], 5, [10.2, 0.95], null, [0, 6, 0], 1)),
  round: rings([[1.5, 3.0, 0.42], [2.75, 4.6, 0.7], [2.2, 6.7, 0.95]], 6, [8.1, 1.05], [3.1, 0.35], [0, 4.9, 0]),
  bush: rings([[1.0, -0.2, 0.6]], 5, [0.85, 1.05], null, [0, -0.3, 0]),
  desert: rings([[0.12, 0.3, 0.6], [0.42, 0.72, 0.85]], 5, [1.0, 1.05], [0, 0.5], [0, 0.4, 0]),
  dead: both(rings([[0.3, 0, 0.8]], 3, [5.0, 1], null, [0, 1, 0]), rings([[0.1, 2.9, 0.9]], 3, [4.4, 1], null, [-0.6, 3, 0])),
};
PLANTS.dead.p.forEach((q, k) => { if (k === 7) { q[0] = 1.3; } });

// The skirt of a square of land (Horizon.ground) hung anew on its simplified surface: made simpler along with it, it was thrown out, and the sky
// came through between the squares in thin white lines. W corners to a side; the surface's corners come first, then those of its hem, side by side.
const W = SIDE / 2.5 / 2 + 1, TOP = W * W, HEM = TOP + 4 * W, isHem = (k) => k >= TOP && k < HEM;
function hemmed(ix, pos) {
  const out = Array.from(ix), side = [(k) => k < W && k, (k) => k >= TOP - W && k - TOP + W, (k) => k % W === 0 && k / W, (k) => k % W === W - 1 && (k - W + 1) / W], away = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = ix[t + e], b = ix[t + (e + 1) % 3]; if (a >= TOP || b >= TOP) continue;
    for (let s = 0; s < 4; s++) { const p = side[s](a), q = side[s](b); if (p === false || q === false || p === q) continue; const c = TOP + s * W + p, d = TOP + s * W + q;
      const ux = pos[b * 3] - pos[a * 3], uz = pos[b * 3 + 2] - pos[a * 3 + 2]; // (faces outward: that is where it is seen from)
      if (uz * away[s][0] - ux * away[s][1] > 0) out.push(a, b, c, b, d, c); else out.push(a, c, b, b, c, d); }
  }
  return out;
}

class Lump { constructor() { this.land = 0; this.p = []; this.n = []; this.c = []; this.i = []; } }

export class Horizon {
  constructor(half) { this.half = half; this.N = Math.round(half * 2 / SIDE); this.near = new Uint8Array(this.N * this.N).fill(1); this.tall = new Float32Array(this.N * this.N); this.lumps = new Map(); this.trees = new Map(); this.wood = new Uint8Array(this.N * this.N).fill(1); this.id = new Int16Array(this.N * this.N).fill(-1); this.idWood = new Int16Array(this.N * this.N).fill(-1); this.marks = []; this.reach = REACH; this.turn = 0; this.seen = []; this.eye = null; }
  at(x, z) { const N = this.N, c = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + this.half) / SIDE))); return c(z) * N + c(x); }
  isNear(x, z) { return this.near[this.at(x, z)] === 1; }
  hasTrees(x, z) { return this.wood[this.at(x, z)] === 1; }
  lump(x, z, all = this.lumps) { const k = this.at(x, z); let L = all.get(k); if (!L) all.set(k, (L = new Lump())); return L; }

  // the ground: every other corner of the height grid, with a skirt let down all round so that no gap shows beside its neighbours
  ground(H, col, nrm, W1, CS, sea) { if (this.isle) return;
    const n = Math.round(SIDE / CS), S = 2, m = n / S, N = this.N;
    for (let tz = 0; tz < N; tz++) for (let tx = 0; tx < N; tx++) {
      let top = -1e9; for (let j = 0; j <= n; j += S) for (let i = 0; i <= n; i += S) top = Math.max(top, H[(tz * n + j) * W1 + tx * n + i]);
      this.tall[tz * N + tx] = Math.max(top, sea); if (top < sea - 3.2) continue; // (out where the sea hides its bed)
      const L = this.lump(-this.half + (tx + 0.5) * SIDE, -this.half + (tz + 0.5) * SIDE), base = L.p.length / 3, w = m + 1;
      const put = (i, j, down) => {
        const q = (tz * n + j * S) * W1 + tx * n + i * S, ny = nrm[q * 3 + 1], y = H[q] - down; L.p.push(-this.half + (tx * n + i * S) * CS, y, -this.half + (tz * n + j * S) * CS); L.n.push(nrm[q * 3], ny, nrm[q * 3 + 2]);
        L.c.push(col[q * 3], col[q * 3 + 1], col[q * 3 + 2]);
      };
      for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) put(i, j, 0);
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = base + j * w + i, b = a + w, h = (k) => L.p[k * 3 + 1]; if (Math.abs(h(a + 1) - h(b)) - Math.abs(h(a) - h(b + 1)) > 1.4) L.i.push(a, b, b + 1, a, b + 1, a + 1); else L.i.push(a, b, a + 1, b, b + 1, a + 1); }
      const edge = (at, ix) => { const s = L.p.length / 3; for (let k = 0; k <= m; k++) put(...at(k), 3); for (let k = 0; k < m; k++) { const a = base + ix(k), b = base + ix(k + 1), c = s + k, d = s + k + 1; L.i.push(a, c, b, b, c, d, a, b, c, b, d, c); } };
      edge((k) => [k, 0], (k) => k); edge((k) => [k, m], (k) => m * w + k); edge((k) => [0, k], (k) => k * w); edge((k) => [m, k], (k) => k * w + m); L.land = L.p.length / 3;
    }
  }
  plants(kind, entries, tint = null) { if (this.isle) return;
    const S = PLANTS[kind]; if (!S) return;
    for (const e of entries) {
      const L = this.lump(e.x, e.z, kind === 'dead' ? this.lumps : this.trees), base = L.p.length / 3, c = tint ? tint(e, _c) : e.c, E = e.m.elements;
      for (let k = 0; k < S.p.length; k++) {
        const [x, y, z, l] = S.p[k], [a, b, d] = S.n[k]; _v.set(x, y, z).applyMatrix4(e.m); L.p.push(_v.x, _v.y, _v.z);
        const sx = Math.hypot(E[0], E[1], E[2]) || 1, sz = Math.hypot(E[8], E[9], E[10]) || 1; _n.set((E[0] * a) / sx + (E[8] * d) / sz, b, (E[2] * a) / sx + (E[10] * d) / sz).normalize(); L.n.push(_n.x, _n.y, _n.z);
        L.c.push(c.r * l, c.g * l, c.b * l);
      }
      for (const i of S.i) L.i.push(base + i);
    }
  }
  // a loose heap of triangles, in one colour, each face flat
  faces(L, T, r, g, b) {
    for (let i = 0; i + 8 < T.length; i += 9) {
      const ux = T[i + 3] - T[i], uy = T[i + 4] - T[i + 1], uz = T[i + 5] - T[i + 2], vx = T[i + 6] - T[i], vy = T[i + 7] - T[i + 1], vz = T[i + 8] - T[i + 2]; _n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); if (_n.lengthSq() < 1e-8) continue; _n.normalize();
      const o = L.p.length / 3; for (let k = 0; k < 9; k++) L.p.push(T[i + k]); for (let k = 0; k < 3; k++) { L.n.push(_n.x, _n.y, _n.z); L.c.push(r, g, b); } L.i.push(o, o + 1, o + 2);
    }
  }
  // What is built (lod.js, heaps: its pieces from the largest down). Taken over as they are, and the few elaborate ones made simpler;
  // nothing small, nothing thin, and nothing that is inside a house.
  built(geo, x, z, houses) { if (this.isle) return;
    const C = geo.userData.cut, A = geo.attributes, P = A.position, N = A.normal, K = A.color, I = geo.index; if (!C || !N || !K) return; const L = this.lump(x, z), hs = houses.filter((h) => Math.abs((h.minX + h.maxX) / 2 - x) < 90 && Math.abs((h.minZ + h.maxZ) / 2 - z) < 90);
    const ix = (k) => (I ? I.array[k] : k);
    for (let i = 0; i < C.size.length && C.size[i] >= PIECE; i++) {
      const from = i ? C.upto[i - 1] : 0, to = C.upto[i], n = (to - from) / 3; if (!n) continue;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, r = 0, g = 0, b = 0;
      for (let k = from; k < to; k++) { const v = ix(k), X = P.getX(v), Y = P.getY(v), Z = P.getZ(v); if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; r += K.getX(v); g += K.getY(v); b += K.getZ(v); }
      const s = [x1 - x0, y1 - y0, z1 - z0].sort((p, q) => q - p); if (s[1] < (s[0] > 7 ? 0.09 : 0.3)) continue;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2; if (hs.some((h) => x0 > h.minX + 0.15 && x1 < h.maxX - 0.15 && z0 > h.minZ + 0.15 && z1 < h.maxZ - 0.15 && cy < h.top - 0.35 && cy > h.y0)) continue;
      const a = L.i.length;
      if (n <= MANY) { const seen = new Map(); for (let k = from; k < to; k++) { const v = ix(k); let o = seen.get(v); if (o === undefined) { o = L.p.length / 3; seen.set(v, o); L.p.push(P.getX(v), P.getY(v), P.getZ(v)); L.n.push(N.getX(v), N.getY(v), N.getZ(v)); L.c.push(K.getX(v), K.getY(v), K.getZ(v)); } L.i.push(o); } }
      else { const T = new Float32Array((to - from) * 3); for (let k = from; k < to; k++) { const v = ix(k), o = (k - from) * 3; T[o] = P.getX(v); T[o + 1] = P.getY(v); T[o + 2] = P.getZ(v); } const m = to - from; this.faces(L, coarse(T, Math.max(0.12, s[0] * 0.03)), r / m, g / m, b / m); }
      if (L.i.length > a) this.marks.push({ geo, i, L, a, n: L.i.length - a });
    }
  }
  stones(list, x, z) { if (this.isle) return; // [shape, { m, c }]: the simplest version of each, the large ones only
    const L = this.lump(x, z);
    for (const [geo, { m, c }] of list) {
      if (m.getMaxScaleOnAxis() < 0.9) continue; const O = geo.userData.lods, U = O[O.length - 1], P = geo.attributes.position, I = geo.index.array, T = new Float32Array(U.count * 3);
      for (let k = 0; k < U.count; k++) { _v.fromBufferAttribute(P, I[U.start + k]).applyMatrix4(m); T[k * 3] = _v.x; T[k * 3 + 1] = _v.y; T[k * 3 + 2] = _v.z; } this.faces(L, U.count > 120 ? coarse(T, 0.16 * m.getMaxScaleOnAxis()) : T, c.r, c.g, c.b);
    }
  }

  // All of it into one mesh.
  finish(scene) {
    const mat = (this.mat = new THREE.MeshLambertMaterial({ vertexColors: true }));
    mat.onBeforeCompile = (sh) => { // the sun and the sky, and nothing else there is: no shadows, no torches
      sh.uniforms.uNoise = { value: noiseMap };
      sh.vertexShader = '#undef USE_BATCHING\nvarying mediump float vLand;\n' + sh.vertexShader.replace('#include <shadowmap_pars_vertex>', '').replace('#include <shadowmap_vertex>', '').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLand = color.a * (1.0 - smoothstep(0.7, 0.9, normal.y));');
      sh.uniforms.uRime = COLD; sh.fragmentShader = 'uniform sampler2D uNoise; uniform float uRime; varying mediump float vLand;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a = 1.0; if (vLand > 0.0) { vec3 lP = ' + WORLD_AT + '; vec2 q = vec2(lP.x + lP.z * 0.6, lP.y * 1.7 + lP.z * 0.4); float a = texture2D(uNoise, q * 0.037).r, b = texture2D(uNoise, q.yx * 0.23).g; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.2 + 0.7 * a + 0.9 * b), vLand); } // (the grain of bare rock)\n' + RIME_GLSL).replace('#include <shadowmap_pars_fragment>', '').replace('#include <shadowmask_pars_fragment>', '').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '').replace('#include <lights_fragment_begin>', `
        reflectedLight.directDiffuse += saturate(dot(normal, directionalLights[0].direction)) * directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb);
        reflectedLight.indirectDiffuse += (ambientLightColor + getHemisphereLightIrradiance(hemisphereLights[0], normal)) * BRDF_Lambert(diffuseColor.rgb);`);
    };
    mat.customProgramCacheKey = () => 'horizon';
    for (const [x, z, top] of this.high || []) { const k = this.at(x, z); this.tall[k] = Math.max(this.tall[k], top); } // (what stands in the sea)
    if (this.isle) { [this.mesh, this.treeMesh] = [this.id, this.idWood].map((ids, i) => this.again(i, ids, mat, scene)); this.hook(scene); this.near.fill(0); this.wood.fill(1); for (const L of this.mesh.userData.lumps) this.mesh.setVisibleAt(L.at, true); this.turn++; this.lumps = this.trees = this.marks = null; this.thinned = true; return; }
    this.size = []; this.mesh = this.join(this.lumps, this.id, mat, scene); this.treeMesh = this.join(this.trees, this.idWood, mat, scene);
    this.hook(scene);
    this.lumps = this.trees = this.marks = null; this.near.fill(1); this.wood.fill(1); this.turn++; this.thin();
  }
  hook(scene) { const before = scene.onBeforeRender; scene.onBeforeRender = (r, s, cam, t) => { before(r, s, cam, t); this.ready(cam); }; }
  bare(n, nv, ni, mat) { const B = new THREE.BatchedMesh(n, nv, ni, mat); B.name = 'horizon'; B.castShadow = B.receiveShadow = false; B.frustumCulled = false; B.matrixAutoUpdate = false; B.renderOrder = 21; B.onBeforeRender = () => {}; return B; } // (last of what is solid: all that is near hides much of it)
  // the same, made ready beforehand (isle.js)
  again(i, ids, mat, scene) {
    const D = this.isle.d.far[i], [P, N, C, I] = ['farP', 'farN', 'farC', 'farI'].map((k) => this.isle.get(k + i)), B = this.bare(D.lumps.length, D.nv, D.free, mat), one = new THREE.Matrix4(), boxes = [];
    for (const l of D.lumps) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P.subarray(l.v * 3, (l.v + l.n) * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N.subarray(l.v * 4, (l.v + l.n) * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C.subarray(l.v * 4, (l.v + l.n) * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(l.count), 1));
      const id = B.addGeometry(g), at = B.addInstance(id); B.setMatrixAt(at, one); B.setVisibleAt(at, false); ids[l.k] = at; boxes[at] = { box: new THREE.Box3(new THREE.Vector3(...l.b), new THREE.Vector3(...l.b.slice(3))), start: l.start, count: l.count, at, d: 0, hid: false, lods: l.lods, hurt: 0, v: l.v, n: l.n };
    }
    const G = B.geometry; G.index.array.set(I); for (const q of [G.index, ...Object.values(G.attributes)]) q.clearUpdateRanges(); B.userData.lumps = boxes; B.userData.due = []; B.userData.free = D.free; scene.add(B); return B;
  }
  join(lumps, ids, mat, scene) {
    let nv = 0, ni = 0; for (const L of lumps.values()) { nv += L.p.length / 3; ni += L.i.length; } this.size.push(nv, ni / 3);
    const B = this.bare(lumps.size, nv, ni + Math.ceil(ni * ROOM), mat); B.userData.free = ni;
    const one = new THREE.Matrix4(), start = new Map(), boxes = [], lumpAt = new Map();
    for (const [k, L] of lumps) {
      const g = new THREE.BufferGeometry(), n = L.p.length / 3, N = new Int8Array(n * 4), C = new Uint16Array(n * 4); for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { N[i * 4 + q] = Math.round(L.n[i * 3 + q] * 127); C[i * 4 + q] = Math.round(Math.max(0, Math.min(1, L.c[i * 3 + q])) * 65535); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(L.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); for (let i = 0; i < L.land; i++) C[i * 4 + 3] = 65535; /* (the fourth: whether it is ground) */ g.setIndex(new THREE.BufferAttribute(new Uint32Array(L.i), 1));
      const id = B.addGeometry(g), at = B.addInstance(id); B.setMatrixAt(at, one); B.setVisibleAt(at, false); ids[k] = at; const q = B.getGeometryRangeAt(id); start.set(L, q.start); lumpAt.set(L, k); g.computeBoundingBox(); boxes[at] = { box: g.boundingBox, start: q.start, count: q.count, at, d: 0, hid: false, lods: null, hurt: 0, v: q.vertexStart, n }; g.dispose();
    }
    if (lumps === this.lumps) for (const m of this.marks) { const F = m.geo.userData.cut.far || (m.geo.userData.cut.far = new Map()); F.set(m.i, [start.get(m.L) + m.a, m.n, null, boxes[ids[lumpAt.get(m.L)]]]); }
    B.userData.lumps = boxes; const due = (B.userData.due = []);
    B.onBeforeRender = () => { let n = 0; while (due.length && n < 6e4) { const { L, l } = due.shift(), at = l[0].start, k = l[l.length - 1].start + l[l.length - 1].count - at; list.addUpdateRange(at, k); list.needsUpdate = true; L.lods = l; n += k; } }; const list = B.geometry.index; for (const q of [list, ...Object.values(B.geometry.attributes)]) q.clearUpdateRanges(); /* (all of it goes over when it is first drawn: without this, a second time with the first change) */ // (the simpler versions are sent a few at a time, and used from then on: while none of it is in the picture they pile up)
    scene.add(B); return B; // (ready: which of them this camera sees)
  }
  // the simpler versions, one lump after another in the background
  async thin() {
    await lodReady; for (const B of [this.treeMesh, this.mesh]) for (const L of B.userData.lumps) await new Promise((next) => {
      const G = B.geometry, I = G.index, N = G.attributes.normal, C = G.attributes.color, n = L.n, v = L.v, nor = new Float32Array(n * 3), col = new Float32Array(n * 3), land = new Float32Array(n);
      for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { nor[i * 3 + j] = N.array[(v + i) * 4 + j] / 127; col[i * 3 + j] = C.array[(v + i) * 4 + j] / 65535; } land[i] = C.array[(v + i) * 4 + 3]; }
      if (L.hurt) { next(); return; } // (it was blown up already: left as it is)
      let own = Uint32Array.from(I.array.subarray(L.start, L.start + L.count), (k) => k - v); const ground = n >= HEM && land[0] > 0; if (ground) { const k = []; for (let t = 0; t < own.length; t += 3) if (!isHem(own[t]) && !isHem(own[t + 1]) && !isHem(own[t + 2])) k.push(own[t], own[t + 1], own[t + 2]); own = Uint32Array.from(k); } const shape = G.attributes.position.array.slice(v * 3, (v + n) * 3);
      send({ index: own, pos: G.attributes.position.array.slice(v * 3, (v + n) * 3), others: [[nor, 3, 0.5], [col, 3, 1.5]], joins: [land], errs: STRAY }, (lists) => {
        const l = []; for (const [err, ix0] of lists) { const ix = ground ? hemmed(ix0, shape) : ix0, at = B.userData.free; if (at + ix.length > I.array.length) break; for (let k = 0; k < ix.length; k++) I.array[at + k] = ix[k] + v; B.userData.free = at + ix.length; l.push({ err, start: at, count: ix.length }); }
        if (l.length) B.userData.due.push({ L, l }); next();
      });
    }); this.thinned = true;
  }
  // a piece of a building blown away (wreckage.js), or put back
  piece(geo, i, gone) {
    const F = geo.userData.cut && geo.userData.cut.far, q = F && F.get(i); if (!q || !this.mesh) return; const I = this.mesh.geometry.index, [a, n] = q;
    if (gone && !q[2]) { q[2] = I.array.slice(a, a + n); I.array.fill(q[2][0], a, a + n); q[3].hurt++; } else if (!gone && q[2]) { I.array.set(q[2], a); q[2] = null; q[3].hurt--; } else return; I.addUpdateRange(a, n); I.needsUpdate = true;
  }

  // Which lumps this camera sees, the nearest first. (All of them stand where their corners say: three.js's own way looks up a place
  // for each corner in two textures, sent anew every frame. Here there is only the list of what to draw.)
  // `hid` is told by skyline.js, for whoever looks from `eye`: what stands behind a hill or a wall.
  ready(cam) {
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const e = cam.position, same = this.eye && e.distanceToSquared(this.eye) < 0.01;
    for (const B of [this.mesh, this.treeMesh]) {
      const seen = this.seen; seen.length = 0; for (const L of B.userData.lumps) if (B.getVisibleAt(L.at) && !(same && L.hid) && _f.intersectsBox(L.box)) { L.d = L.box.distanceToPoint(e); seen.push(L); }
      seen.sort(nearer); const b = B.geometry.index.array.BYTES_PER_ELEMENT, far = OFF * detail.slop / focal(cam);
      for (let i = 0; i < seen.length; i++) { const L = seen[i]; let u = L; if (L.lods && !L.hurt) for (const l of L.lods) if (l.err <= L.d * far) u = l; B._multiDrawStarts[i] = u.start * b; B._multiDrawCounts[i] = u.count; } /* (one that has lost a building stays as it is: `hurt`) */ B._multiDrawCount = seen.length;
    }
  }

  // Which sides of land are there in full. zoom { mag, wide, dir }: what is looked through, if it magnifies: all within that angle of
  // where it points is, that many times further out
  update(eye, reach, zoom = null) {
    if (!this.mesh) return false; const a = this.sort(this.near, this.id, this.mesh, eye, reach, zoom), b = this.sort(this.wood, this.idWood, this.treeMesh, eye, reach * WOOD, zoom); if (a || b) this.turn++; return a;
  }
  sort(near, ids, mesh, eye, reach, zoom) {
    const N = this.N; let changed = false; const z = zoom ? zoom.mag : 1, wide = zoom ? zoom.wide + 0.1 : 0, far = Math.min(reach * z, 900);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x0 = -this.half + i * SIDE, z0 = -this.half + j * SIDE, dx = Math.max(x0 - eye.x, 0, eye.x - x0 - SIDE), dz = Math.max(z0 - eye.z, 0, eye.z - z0 - SIDE), dy = Math.max(0, eye.y - this.tall[k] - 12), d = Math.sqrt(dx * dx + dz * dz + dy * dy);
      let on = d < reach + (near[k] ? SLACK : 0);
      if (!on && z > 1.2 && d < far + (near[k] ? SLACK : 0)) { _v.set(x0 + SIDE / 2 - eye.x, this.tall[k] - eye.y, z0 + SIDE / 2 - eye.z); const l = _v.length(); on = Math.acos(Math.max(-1, Math.min(1, _v.dot(zoom.dir) / l))) < wide + Math.atan(62 / l) + (near[k] ? 0.06 : 0); }
      if (on && this.isle && near === this.near && !this.isle.ready(k)) on = false; // (not till all of it is here)
      if (on !== (near[k] === 1)) { near[k] = on ? 1 : 0; changed = true; if (ids[k] >= 0) mesh.setVisibleAt(ids[k], !on); }
    }
    return changed;
  }
}
