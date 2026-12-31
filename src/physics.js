// Lightweight collision world: a uniform grid of colliders (vertical cylinders,
// axis-aligned boxes and ramps) plus the terrain heightfield.
import * as THREE from 'three';
import { clamp } from './util.js';
import { HALF } from './world.js';
import { coarse } from './simplify.js';
import { touching } from './spacing.js';
import { FINE, SURF } from './surfdata.js';

const MADE = ['-', ...[...SURF, ...FINE].map((s) => ({ corrugated: 'metal', paint: 'metal', tread: 'metal', chipped: 'metal', planks: 'wood', bark: 'wood', table: 'wood' })[s.name] || '-')]; // by the 'lay' of a drawn point (merge.js)
export const CELL = 8;
export const STEP = 0.5;
export const BOUND = HALF - 3;
export const LIMIT = HALF + 140; // the end of the map for him: here he is turned round, whatever he is in (player.js turnBack), before he comes to the last stop at SWIM
const SWIM = HALF + 160; // how far out a man can go: he can swim on well past the edge of the land
// chain-link fences and window panes stop people, not eyes or bullets
// (a railing keeps a man from falling, and is all gaps: what is thrown, fired or looked at goes between its bars)
export const slim = (c) => !!(c.rail || c.banister);
export const seeThrough = (c) => c.kind === 'fence' || c.kind === 'glass' || !!(c.rail || c.banister);

// a geometry's triangles as one flat list of corners, shared by every collider that uses it
const _stack = new Int32Array(64), _tris = new WeakMap(), _nm = new THREE.Matrix3();
function shapeTris(g) {
  let T = _tris.get(g);
  if (T) return T;
  const P = g.attributes.position, I = g.index, n = g.userData.lods ? g.userData.lods[0].count : I ? I.count : P.count;
  if (g.userData.heap) T = P.array; // (already just that)
  else { T = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const i = I ? I.getX(k) : k; T[k * 3] = P.getX(i); T[k * 3 + 1] = P.getY(i); T[k * 3 + 2] = P.getZ(i); } }
  if (n > 72) T.tree = tree(T);
  _tris.set(g, T);
  return T;
}
// The big ones made ready behind the loading screen: left to the first round that comes near, a vehicle's stalled the game.
export async function treesAhead(P, more = []) {
  const many = new Map(), all = new Set(more); for (const cell of P.grid.values()) for (const c of cell) if (c.shape) all.add(c.shape.geo); for (const g of all) { if (g && !_tris.has(g) && g.attributes && g.attributes.position && !g.userData.heap && !g.userData.late) { const I = g.index, n = (g.userData.lods ? g.userData.lods[0].count : I ? I.count : g.attributes.position.count) / 3; if (n > 400) many.set(g, n); } }
  const t0 = performance.now(); let t = t0; for (const g of many.keys()) { shapeTris(g); if (performance.now() - t > 40) { await new Promise((go) => setTimeout(go, 0)); t = performance.now(); } }
  P.treesLeft = 0; P.treesMs = [many.size, Math.round(performance.now() - t0)];
}
// A shape of many triangles is searched as a tree of boxes: split in half along its longest side until a dozen are
// left in each. Sorts the triangles in place. A node is its box, then its first triangle and how many (or, below 0, the
// node its second half starts at; the first half comes right after it).
function tree(T) {
  const n = T.length / 9, mid = new Float32Array(n * 3), ix = Uint32Array.from({ length: n }, (_, i) => i), out = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mid[i * 3 + k] = (T[i * 9 + k] + T[i * 9 + 3 + k] + T[i * 9 + 6 + k]) / 3;
  const split = (a, b) => {
    const at = out.length, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let q = a; q < b; q++) for (let j = ix[q] * 9, e = 0; e < 9; e++) { const v = T[j + e], k = e % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    out.push(...lo, ...hi, a, b - a); if (b - a <= 12) return;
    const s = [0, 1, 2].map((k) => hi[k] - lo[k]), k = s.indexOf(Math.max(...s)), m = (a + b) >> 1;
    for (let l = a, r = b - 1; l < r;) { // the lower half to the front (no need to sort either half)
      const v = mid[ix[(l + r) >> 1] * 3 + k]; let i = l, j = r;
      while (i <= j) { while (mid[ix[i] * 3 + k] < v) i++; while (mid[ix[j] * 3 + k] > v) j--; if (i <= j) { const t = ix[i]; ix[i++] = ix[j]; ix[j--] = t; } }
      if (m <= j) r = j; else if (m >= i) l = i; else break;
    }
    split(a, m); out[at + 7] = -out.length / 8; split(m, b);
  };
  split(0, n);
  const was = T.slice(); for (let q = 0; q < n; q++) T.set(was.subarray(ix[q] * 9, ix[q] * 9 + 9), q * 9);
  return Float32Array.from(out);
}

export function rampH(c, x, z) {
  return clamp(c.A + c.kx * x + c.kz * z, c.minY, c.maxY);
}

// A boulder underfoot: the height of its upper side on a fine square grid, read off its own triangles. So it is walked up,
// over and round just as it is drawn. (c.H; -Infinity off the stone.)
export function rockField(g, m, x, z, ground) {
  const P = g.attributes.position, I = g.index, V = new Float32Array(P.count * 3), v = new THREE.Vector3(), B = [Infinity, -Infinity, Infinity, -Infinity, -Infinity]; let low = Infinity;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(V, i * 3); low = Math.min(low, Math.fround(v.y - 0.01)); if (v.y < ground(v.x, v.z)) continue; B[0] = Math.min(B[0], v.x); B[1] = Math.max(B[1], v.x); B[2] = Math.min(B[2], v.z); B[3] = Math.max(B[3], v.z); B[4] = Math.max(B[4], v.y); }
  if (B[4] === -Infinity) return null;
  return { type: 'rock', x, z, minX: B[0], maxX: B[1], minZ: B[2], maxZ: B[3], minY: low, maxY: B[4], r: Math.max(B[1] - B[0], B[3] - B[2]) / 2, H: null, raw: { I, V, B, low, count: P.count } };
}
// (drawn up the first time somebody comes near)
function fieldOf(c) {
  const { I, V, B, low, count } = c.raw; c.raw = null;
  const s = clamp(Math.max(B[1] - B[0], B[3] - B[2]) / 48, 0.08, 0.2), x0 = B[0] - s, z0 = B[2] - s, w = Math.ceil((B[1] - x0) / s) + 2, d = Math.ceil((B[3] - z0) / s) + 2, h = new Float32Array(w * d).fill(low), under = new Float32Array(w * d).fill(Infinity);
  for (let t = 0, n = I ? I.count : count; t < n; t += 3) {
    const a = (I ? I.getX(t) : t) * 3, b = (I ? I.getX(t + 1) : t + 1) * 3, c = (I ? I.getX(t + 2) : t + 2) * 3;
    const ax = (V[a] - x0) / s, az = (V[a + 2] - z0) / s, bx = (V[b] - x0) / s, bz = (V[b + 2] - z0) / s, cx = (V[c] - x0) / s, cz = (V[c + 2] - z0) / s, D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(D) < 1e-9) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))), j1 = Math.min(d - 1, Math.floor(Math.max(az, bz, cz))); j <= j1; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))); i <= i1; i++) {
      const p = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / D, q = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / D;
      if (p < -1e-6 || q < -1e-6 || p + q > 1 + 1e-6) continue;
      const e = V[a + 1] + (V[b + 1] - V[a + 1]) * p + (V[c + 1] - V[a + 1]) * q; const k = j * w + i; if (e > h[k]) h[k] = e;
      if (D > 0) under[k] = Math.min(under[k], e); // (a face that looks down)
    }
  }
  for (let k = 0; k < h.length; k++) if (h[k] > low && under[k] === Infinity) under[k] = -Infinity; // open at the bottom: solid all the way down
  return (c.H = { x0, z0, s, w, d, h, low, under });
}
export function rockH(c, x, z) {
  if (x < c.minX - 0.2 || x > c.maxX + 0.2 || z < c.minZ - 0.2 || z > c.maxZ + 0.2) return -Infinity;
  const H = c.H || fieldOf(c), u = (x - H.x0) / H.s, v = (z - H.z0) / H.s, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= H.w - 1 || j >= H.d - 1) return -Infinity;
  const k = j * H.w + i, a = u - i, b = v - j, h = H.h, o = H.low;
  if (h[k] === o && h[k + 1] === o && h[k + H.w] === o && h[k + H.w + 1] === o) return -Infinity;
  return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + H.w] * (1 - a) + h[k + H.w + 1] * a) * b;
}
// Is the stone there in the way of someone who can step up to `lim` and whose head is at `head`? Not where it hangs over him.
function rockIn(c, x, z, lim, head) {
  if (!(rockH(c, x, z) > lim)) return false;
  const H = c.H, k = Math.floor((z - H.z0) / H.s) * H.w + Math.floor((x - H.x0) / H.s), u = H.under;
  return Math.min(u[k], u[k + 1], u[k + H.w], u[k + H.w + 1]) < head;
}
// Loose earth heaped up (a bank along an edge): whoever is on foot goes up and over it as it is drawn. The boxes along it are there for wheels, rounds and the
// ways of the guards. c.heap: { f: the fields (rockField) of what is drawn there, x, z, tx, tz: where it lies and which way it runs, a, b: from where to where along it }
function heapH(c, x, z) {
  const q = c.heap, t = (x - q.x) * q.tx + (z - q.z) * q.tz; let top = -Infinity; if (t < q.a || t > q.b) return top;
  for (const f of q.f) {
    if (x < f.minX - 0.1 || x > f.maxX + 0.1 || z < f.minZ - 0.1 || z > f.maxZ + 0.1) continue;
    const H = f.H || fieldOf(f), u = (x - H.x0) / H.s, v = (z - H.z0) / H.s, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= H.w - 1 || j >= H.d - 1) continue;
    const k = j * H.w + i, a = u - i, b = v - j; let sum = 0, all = 0; // (only of the corners that lie on it: no notch where two lengths of it meet)
    for (const [n, e] of [[k, (1 - a) * (1 - b)], [k + 1, a * (1 - b)], [k + H.w, (1 - a) * b], [k + H.w + 1, a * b]]) if (H.h[n] > H.low) { sum += H.h[n] * e; all += e; }
    if (all > 1e-3) top = Math.max(top, sum / all);
  }
  return top;
}
const RING = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
const CUT = { type: 'cut', kind: 'static', alive: true, minX: 0, maxX: 0, minY: 0, maxY: 1e3, minZ: 0, maxZ: 0 }; // (what stands in the way at the foot of a cut face)
const rockStep = (r) => (r < 0.5 ? STEP + 0.2 : STEP); // a man on foot gets up a slope of some 60 degrees; wheels less

export class Physics {
  constructor(world) {
    this.world = world;
    this.grid = new Map();
    this.leaves = new Map(); // foliage: nothing collides with it, but it can't be seen through
    this.stamp = 1;
    this._q = [];
  }

  _key(cx, cz) { return (cx + 500) * 2000 + (cz + 500); }

  add(c) {
    this.turn = (this.turn || 0) + 1; // (something has been built or knocked down: skyline.js)
    if (c.type === 'cyl') { c.minX = c.x - c.r; c.maxX = c.x + c.r; c.minZ = c.z - c.r; c.maxZ = c.z + c.r; }
    if (c.type === 'ramp') {
      const dy = c.maxY - c.minY, w = c.maxX - c.minX, d = c.maxZ - c.minZ;
      c.kx = 0; c.kz = 0;
      switch (c.dir) {
        case 0: c.kx = dy / w; c.A = c.minY - c.kx * c.minX; break;
        case 1: c.kx = -dy / w; c.A = c.minY + (dy / w) * c.maxX; break;
        case 2: c.kz = dy / d; c.A = c.minY - c.kz * c.minZ; break;
        default: c.kz = -dy / d; c.A = c.minY + (dy / d) * c.maxZ; break;
      }
    }
    c.keys = []; c.alive = true; c._s = 0;
    const lo = (k, v) => (c.round || []).reduce((m, q) => Math.min(m, q[k] - q.r), v), hi = (k, v) => (c.round || []).reduce((m, q) => Math.max(m, q[k] + q.r), v);
    const x0 = Math.floor(lo('x', c.minX) / CELL), x1 = Math.floor(hi('x', c.maxX) / CELL);
    const z0 = Math.floor(lo('z', c.minZ) / CELL), z1 = Math.floor(hi('z', c.maxZ) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = this._key(cx, cz);
      let a = this.grid.get(k);
      if (!a) { a = []; this.grid.set(k, a); }
      a.push(c); c.keys.push(k);
    }
    return c;
  }

  // (when all is laid out: nothing is to lie differently for it)
  heap(c, q) { if (!c.alive) return; c.heap = q; this.remove(c); c.round = [{ x: q.x, z: q.z, r: 2.6 }]; this.add(c); } // (round: it reaches out further than its box)

  // Keeps a man's body out of what is drawn but was never solid, and nothing else (bodies.js): a round, a look, a wheel and a boot go by as if it were not there
  addBody(x0, z0, w, d, y0, h) { return this.add({ type: 'box', kind: 'static', body: true, minX: x0, maxX: x0 + w, minY: y0, maxY: y0 + h, minZ: z0, maxZ: z0 + d }); }

  // A blob of leaves: an ellipsoid round (x, y, z), or a cone with its base at y and height ry.
  addLeaves(x, y, z, r, ry, cone = false) {
    const L = { x, y, z, r, ry, cone };
    const k = this._key(Math.floor(x / CELL), Math.floor(z / CELL)), a = this.leaves.get(k);
    if (a) a.push(L); else this.leaves.set(k, [L]);
  }
  // Give things that were blocked out roughly, to keep people from walking through them, their true shape for rays:
  // whatever is drawn in each one's space. `drawn`: geometries, placed in the world.
  trueShapes(list, drawn) {
    const W = this.world, call = this.shaped = (this.shaped || 0) + 1; if (W.isle) { const P = W.isle.get('triP'), I = W.isle.get('triI'); for (const [n, i, surf, v, nv, at, ni] of W.isle.d.shapes) if (n === call) { const c = list[i]; if (surf && !c.surf) c.surf = surf; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P.subarray(v * 3, (v + nv) * 3), 3)); g.setIndex(new THREE.BufferAttribute(I.subarray(at, at + ni), 1)); g.userData.late = true; c.shape = { geo: g, m: new THREE.Matrix4() }; } return; } // (late: laid out as one list when the first round comes near)
    const id = new THREE.Matrix4(), N = drawn.length, B = new Float64Array(N * 6);
    drawn.forEach((g, i) => { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; B.set([b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z], i * 6); });
    for (const c of list) {
      if (c.kind !== 'static' || c.shape) continue;
      const x0 = c.minX - 0.1, x1 = c.maxX + 0.1, y0 = c.minY - 0.1, y1 = c.maxY + 0.1, z0 = c.minZ - 0.1, z1 = c.maxZ + 0.1, out = [], made = {};
      for (let q = 0, o = 0; q < N; q++, o += 6) {
        if (B[o + 1] < x0 || B[o] > x1 || B[o + 3] < y0 || B[o + 2] > y1 || B[o + 5] < z0 || B[o + 4] > z1) continue; const g = drawn[q];
        const P = g.attributes.position.array, L = g.attributes.lay && g.attributes.lay.array, I = g.index ? g.index.array : null, n = g.userData.lods ? g.userData.lods[0].count : I ? I.length : P.length / 3;
        for (let t = 0; t < n; t += 3) {
          const i = (I ? I[t] : t) * 3, j = (I ? I[t + 1] : t + 1) * 3, k = (I ? I[t + 2] : t + 2) * 3;
          if (Math.max(P[i], P[j], P[k]) < x0 || Math.min(P[i], P[j], P[k]) > x1 || Math.max(P[i + 1], P[j + 1], P[k + 1]) < y0 || Math.min(P[i + 1], P[j + 1], P[k + 1]) > y1 || Math.max(P[i + 2], P[j + 2], P[k + 2]) < z0 || Math.min(P[i + 2], P[j + 2], P[k + 2]) > z1) continue;
          if (L) { const ax = P[j] - P[i], ay = P[j + 1] - P[i + 1], az = P[j + 2] - P[i + 2], bx = P[k] - P[i], by = P[k + 1] - P[i + 1], bz = P[k + 2] - P[i + 2], m = MADE[L[i / 3]] || '-'; if (Math.max(P[i + 1], P[j + 1], P[k + 1]) > c.minY + 0.4) made[m] = (made[m] || 0) + Math.min(4, Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)); } // (not the ground it stands on)
          out.push(P[i], P[i + 1], P[i + 2], P[j], P[j + 1], P[j + 2], P[k], P[k + 1], P[k + 2]);
        }
      }
      if (!out.length) continue;
      if (!c.surf) { let all = 0, top = null; for (const m in made) { all += made[m]; if (!top || made[m] > made[top]) top = m; } if (top && top !== '-' && made[top] > all * 0.4) c.surf = top; } // (and what a round strikes there: steel or wood)
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out.length > 900 ? coarse(new Float32Array(out), 0.015) : new Float32Array(out), 3)); g.userData.heap = true; c.shape = { geo: g, m: id }; if (W.rec) W.rec.shapes.push({ call, i: list.indexOf(c), surf: c.surf || '', tri: g.attributes.position.array });
    }
  }
  // How many metres of leaves lie between two points. Blobs around the viewer's own head don't count.
  leavesBetween(o, p) {
    const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, len = Math.hypot(dx, dy, dz), flat = dx * dx + dz * dz;
    if (flat < 0.01) return 0;
    const M = 4; // no blob is wider than this
    const x0 = Math.floor((Math.min(o.x, p.x) - M) / CELL), x1 = Math.floor((Math.max(o.x, p.x) + M) / CELL);
    const z0 = Math.floor((Math.min(o.z, p.z) - M) / CELL), z1 = Math.floor((Math.max(o.z, p.z) + M) / CELL);
    let sum = 0;
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      // skip cells well off the line
      const mx = (cx + 0.5) * CELL - o.x, mz = (cz + 0.5) * CELL - o.z, off = mx * dz - mz * dx;
      if (off * off > (CELL * 0.71 + M) ** 2 * flat) continue;
      const a = this.leaves.get(this._key(cx, cz));
      if (!a) continue;
      for (const L of a) {
        // as if it were a ball (or, for a cone, an upright pillar) of radius r
        const sy = L.cone ? 0 : L.r / L.ry;
        const ox = o.x - L.x, oy = (o.y - L.y) * sy, oz = o.z - L.z, vy = dy * sy;
        const A = flat + vy * vy, B = ox * dx + oy * vy + oz * dz, C = ox * ox + oy * oy + oz * oz - L.r * L.r, D = B * B - A * C;
        if (D <= 0) continue;
        const q = Math.sqrt(D), t0 = Math.max(0, (-B - q) / A), t1 = Math.min(1, (-B + q) / A);
        if (t1 <= t0) continue;
        if (!L.cone) { if (C > 0) sum += (t1 - t0) * len; continue; }
        const inside = (t) => { const h = o.y + dy * t - L.y; return h > 0 && h < L.ry && Math.hypot(ox + dx * t, oz + dz * t) < L.r * (1 - h / L.ry); };
        if (inside(0)) continue;
        for (let i = 0; i < 8; i++) if (inside(t0 + (t1 - t0) * (i + 0.5) / 8)) sum += (t1 - t0) * len / 8;
      }
    }
    return sum;
  }

  remove(c) {
    if (!c.alive) return;
    c.alive = false; this.turn++;
    for (const k of c.keys) {
      const a = this.grid.get(k);
      if (!a) continue;
      const i = a.indexOf(c);
      if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); }
    }
  }

  // NOTE: returns a shared array; do not nest calls.
  query(minX, minZ, maxX, maxZ) {
    const out = this._q; out.length = 0;
    const s = ++this.stamp;
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const a = this.grid.get(this._key(cx, cz));
      if (!a) continue;
      for (const c of a) if (c._s !== s) { c._s = s; out.push(c); }
    }
    return out;
  }

  // A flight of stairs going up towards -z. It is walked as one even slope, so that neither he nor the view is jolted at every tread; the
  // treads themselves (boxes marked `tread`) still stop a bullet, and give the feet something to stand on (footAt).
  // x0, x1: from side to side; z0: its foot, run: how far it goes, y: its foot's height, rise, n: treads. way: 0 up towards -z, 1 towards +z,
  // and 2 towards -x, 3 towards +x (those two with x0, x1 along z, and z0 along x)
  flight(x0, x1, z0, run, y, rise, n, way = 0) { (this.flights || (this.flights = [])).push({ x0, x1, z0, run, y, rise, n, way }); }
  // how far up it he is, from its foot; and where from side to side
  up(f, x, z) { return f.way === 0 ? f.z0 - z : f.way === 1 ? z - f.z0 : f.way === 2 ? f.z0 - x : x - f.z0; }
  side(f, x, z) { return f.way < 2 ? x : z; }
  flightAt(x, z, y) {
    for (const f of this.flights || []) { const s = this.side(f, x, z), u = this.up(f, x, z); if (s < f.x0 || s > f.x1 || u < -0.12 || u > f.run) continue; const h = this.slope(f, u); if (Math.abs(h - y) < 0.7) return f; }
    return null;
  }
  // (it begins a little before the first tread and is up just before the landing, whose edge reaches 0.24 m out to meet him)
  slope(f, u) { return f.y + f.rise * clamp((u + 0.12) / (f.run - 0.12), 0, 1); }
  // What the view rides on there: the same slope with its two ends rounded off, so that it neither sets off nor stops with a jerk. How much
  // higher or lower that is than where he stands, x, z; nothing away from any stairs.
  easeAt(x, z, y) {
    for (const f of this.flights || []) {
      const s = this.side(f, x, z), at = this.up(f, x, z), side = 1 - Math.max(f.x0 - s, s - f.x1, 0) / 0.6; if (side <= 0 || at < -1.2 || at > f.run + 1.2) continue; const h = this.slope(f, at); if (Math.abs(h - y) > 0.7) continue;
      const L = f.run - 0.12, u = at + 0.12, w = 0.9, I = (v) => (v < 0 ? 0 : v < L ? v * v / 2 : L * L / 2 + L * (v - L));
      return (f.y + f.rise * (I(u + w) - I(u - w)) / (2 * w * L) - h) * side;
    }
    return 0;
  }
  // the flight he is on, or has just come off or is about to step on (the view behind him may still be over it)
  flightBy(x, z, y) { for (const f of this.flights || []) { const s = this.side(f, x, z), u = this.up(f, x, z); if (s > f.x0 - 0.5 && s < f.x1 + 0.5 && u > -4 && u < f.run + 4 && Math.abs(this.slope(f, u) - y) < 0.9) return f; } return null; }
  footAt(x, z, maxTop, fr) {
    const h = this.groundAt(x, z, maxTop, fr), f = this.flights && this.flightAt(x, z, h); if (!f) return h;
    const i = Math.ceil(this.up(f, x, z) / f.run * f.n); return i < 1 ? h : f.y + f.rise * Math.min(i, f.n) / f.n;
  }

  groundAt(x, z, maxTop, fr = 0.25) {
    let h = this.world.heightAt(x, z); if (this.world.pits) { const s = this.world.scars.over(x, z, -1e9); if (s <= maxTop + 1.2 && s > h) h = s; } // (as on any ground, however steep: or he slips in between two layers of the concrete)
    for (const f of this.flights || []) { const q = this.side(f, x, z), u = this.up(f, x, z); if (q >= f.x0 && q <= f.x1 && u >= -0.12 && u <= f.run) { const s = this.slope(f, u); if (s <= maxTop && s > h) h = s; } }
    const list = this.query(x - fr, z - fr, x + fr, z + fr);
    for (const c of list) {
      if (!c.alive || c.body || c.bowl) continue; // (bowl: a crater's floor as a bullet meets it; it is walked as it is drawn)
      if (c.type === 'cyl') {
        if (c.maxY > maxTop || c.maxY <= h) continue;
        const dx = x - c.x, dz = z - c.z, rr = c.r + fr * 0.5;
        if (dx * dx + dz * dz <= rr * rr) h = c.maxY;
      } else if (c.type === 'box') {
        if (c.heap) { const s = heapH(c, x, z); if (s <= maxTop + 1.2 && s > h) h = s; continue; }
        if (c.maxY > maxTop || c.maxY <= h || c.tread) continue;
        if (x >= c.minX - fr && x <= c.maxX + fr && z >= c.minZ - fr && z <= c.maxZ + fr) h = c.maxY;
      } else if (c.type === 'ramp') {
        if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
          const s = rampH(c, x, z);
          if (s <= maxTop && s > h) h = s;
        }
      } else if (c.type === 'rock') { const s = rockH(c, x, z); if (s <= maxTop && s > h) h = s; }
    }
    return h;
  }

  resolveH(ch) {
    const r = ch.radius, feet = ch.pos.y, head = feet + ch.height;
    const list = this.query(ch.pos.x - r - 0.5, ch.pos.z - r - 0.5, ch.pos.x + r + 0.5, ch.pos.z + r + 0.5), brim = this.world.brim(ch.pos.x, ch.pos.z, feet) + 0.35; // (nobody is shut in by a crater)
    for (let it = 0; it < 2; it++) {
      for (const c of list) {
        if (!c.alive || c.owner === ch || (c.heap && r < 0.5) || c.minY >= head || c.maxY <= feet + (c.tread ? 1.1 : STEP) || c.maxY <= brim) continue; // (the next treads up are no wall)
        const px = ch.pos.x, pz = ch.pos.z;
        if (c.type === 'rock') { this._offRock(c, ch, feet + rockStep(r), head); continue; }
        if (c.type === 'cyl') {
          let dx = px - c.x, dz = pz - c.z;
          const rr = r + c.r, d2 = dx * dx + dz * dz;
          if (d2 >= rr * rr) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-4) { dx = 1; dz = 0; d = 1; ch.pos.x += rr; continue; }
          ch.pos.x += (dx / d) * (rr - d); ch.pos.z += (dz / d) * (rr - d);
        } else {
          const cx = clamp(px, c.minX, c.maxX), cz = clamp(pz, c.minZ, c.maxZ);
          if (c.type === 'ramp') {
            const s = rampH(c, cx, cz);
            if (s <= feet + STEP || s - 0.3 >= head) continue;
          }
          const dx = px - cx, dz = pz - cz, d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          if (d2 > 1e-10) {
            const d = Math.sqrt(d2);
            ch.pos.x += (dx / d) * (r - d); ch.pos.z += (dz / d) * (r - d);
          } else {
            const l = px - c.minX, rt = c.maxX - px, b = pz - c.minZ, f = c.maxZ - pz;
            const m = Math.min(l, rt, b, f);
            if (m === l) ch.pos.x = c.minX - r;
            else if (m === rt) ch.pos.x = c.maxX + r;
            else if (m === b) ch.pos.z = c.minZ - r;
            else ch.pos.z = c.maxZ + r;
          }
        }
      }
    }
    if (this.world.cut(ch.pos.x, ch.pos.z)) this._offCut(ch, feet + r * ((ch.group && !ch.mate) || r >= 0.5 ? 1.12 : 2.6)); // (he scrambles up anything but a sheer drop; a guard keeps to the road)
  }

  // The same for a face men have cut into the ground (world.js cut): up to `lim` he steps, above that it is a wall. From above, he walks off the edge; a guard, who knows the place, does not.
  _offCut(ch, lim) {
    const W = this.world, { x, z } = ch.pos, r = ch.radius;
    if (W.heightAt(x, z) > lim) { let gx = W.heightAt(x - 0.6, z) - W.heightAt(x + 0.6, z), gz = W.heightAt(x, z - 0.6) - W.heightAt(x, z + 0.6); const l = Math.hypot(gx, gz); if (l > 0.05) { ch.pos.x += gx / l * 0.2; ch.pos.z += gz / l * 0.2; } return; }
    let x0 = 0, x1 = 0, z0 = 0, z1 = 0;
    for (const [ux, uz] of RING) {
      if (!(W.heightAt(x + ux * r, z + uz * r) > lim)) continue;
      let lo = 0, hi = r; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (W.heightAt(x + ux * m, z + uz * m) > lim) hi = m; else lo = m; }
      const dx = -ux * (r - lo), dz = -uz * (r - lo); x0 = Math.min(x0, dx); x1 = Math.max(x1, dx); z0 = Math.min(z0, dz); z1 = Math.max(z1, dz);
    }
    if (ch.group && ch.group.base && ch.onGround && !x0 && !x1 && !z0 && !z1) { const R = r * 1.6, low = lim - r * 1.12 - R * 0.95;
      // (he is well down the face already, fallen or driven there: nothing to hold him back from, down he comes. Only just over the edge he is held, and gets back up)
      const gx = W.heightAt(x - 0.25, z) - W.heightAt(x + 0.25, z), gz = W.heightAt(x, z - 0.25) - W.heightAt(x, z + 0.25), l = Math.hypot(gx, gz); if (l > 0.45 && W.heightAt(x - gx / l * 1.3, z - gz / l * 1.3) - W.heightAt(x, z) > 1.25) { ch.pos.x += gx / l * 0.05; ch.pos.z += gz / l * 0.05; return; }
      for (const [ux, uz] of RING) { if (!(W.heightAt(x + ux * R, z + uz * R) < low)) continue; let lo = 0, hi = R; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (W.heightAt(x + ux * m, z + uz * m) < low) hi = m; else lo = m; } const dx = -ux * (R - lo), dz = -uz * (R - lo); x0 = Math.min(x0, dx); x1 = Math.max(x1, dx); z0 = Math.min(z0, dz); z1 = Math.max(z1, dz); } }
    ch.pos.x += x0 + x1; ch.pos.z += z0 + z1;
  }

  // Keep clear of the parts of a boulder too steep to walk up: out of every direction it is too high in, by as much as it is in the way.
  _offRock(c, ch, lim, head) {
    const { x, z } = ch.pos, r = ch.radius;
    if (x < c.minX - r || x > c.maxX + r || z < c.minZ - r || z > c.maxZ + r) return;
    if (rockIn(c, x, z, lim, head)) { // right inside: out the way it falls
      let gx = rockH(c, x - 0.3, z) - rockH(c, x + 0.3, z), gz = rockH(c, x, z - 0.3) - rockH(c, x, z + 0.3), l = Math.hypot(gx, gz);
      if (!(l > 0.05 && l < 1e6)) { gx = x - c.x; gz = z - c.z; l = Math.hypot(gx, gz) || 1; }
      ch.pos.x += gx / l * 0.15; ch.pos.z += gz / l * 0.15; return;
    }
    let x0 = 0, x1 = 0, z0 = 0, z1 = 0;
    for (const [ux, uz] of RING) {
      if (!rockIn(c, x + ux * r, z + uz * r, lim, head)) continue;
      let lo = 0, hi = r; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (rockIn(c, x + ux * m, z + uz * m, lim, head)) hi = m; else lo = m; }
      const dx = -ux * (r - lo), dz = -uz * (r - lo); x0 = Math.min(x0, dx); x1 = Math.max(x1, dx); z0 = Math.min(z0, dz); z1 = Math.max(z1, dz);
    }
    ch.pos.x += x0 + x1; ch.pos.z += z0 + z1;
  }

  // A ball at p kept out of everything solid, whichever way is shortest, up and down included: p is moved clear. For the parts of
  // a man lying along in the water (swim.js). Whatever is no higher than `low` is not in his way.
  clearBall(p, r, low = -Infinity) {
    for (const c of this.query(p.x - r, p.z - r, p.x + r, p.z + r)) {
      if (!c.alive || c.heap || c.minY >= p.y + r || c.maxY <= p.y - r || c.maxY <= low + (c.tread ? 1.1 - STEP : 0)) continue; // (nor are the next treads up)
      if (c.type === 'rock') { const b = this._ball || (this._ball = { pos: null, radius: 0 }); b.pos = p; b.radius = r; this._offRock(c, b, Math.max(low, p.y - r), p.y + r); continue; }
      if (c.type === 'cyl') {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-4, y = clamp(p.y, c.minY, c.maxY), dy = p.y - y, out = d - c.r;
        if (out > 0) { const l = Math.hypot(out, dy); if (l < r) { const k = (r - l) / l; p.x += dx / d * out * k; p.z += dz / d * out * k; p.y += dy * k; } continue; }
        if (dy) { p.y = y + Math.sign(dy) * Math.max(r, Math.abs(dy)); continue; }
        const up = c.maxY - p.y, dn = p.y - c.minY; if (Math.min(up, dn) < -out) p.y = up < dn ? c.maxY + r : c.minY - r; else { p.x += dx / d * (r - out); p.z += dz / d * (r - out); }
        continue;
      }
      const top = c.type === 'ramp' ? rampH(c, clamp(p.x, c.minX, c.maxX), clamp(p.z, c.minZ, c.maxZ)) : c.maxY, bot = c.type === 'ramp' ? Math.max(c.minY, top - 0.3) : c.minY; if (top <= low) continue;
      const x = clamp(p.x, c.minX, c.maxX), y = clamp(p.y, bot, top), z = clamp(p.z, c.minZ, c.maxZ), dx = p.x - x, dy = p.y - y, dz = p.z - z, l = Math.hypot(dx, dy, dz);
      if (l >= r) continue;
      if (l > 1e-5) { const k = (r - l) / l; p.x += dx * k; p.y += dy * k; p.z += dz * k; continue; }
      const a = p.x - c.minX, b = c.maxX - p.x, d = p.z - c.minZ, e = c.maxZ - p.z, f = p.y - bot, g = top - p.y, m = Math.min(a, b, d, e, f, g); // (the middle of it inside: out by the nearest side)
      if (m === a) p.x = c.minX - r; else if (m === b) p.x = c.maxX + r; else if (m === d) p.z = c.minZ - r; else if (m === e) p.z = c.maxZ + r; else if (m === g) p.y = top + r; else p.y = bot - r;
    }
  }

  ceiling(ch, prevY) {
    const head = ch.pos.y + ch.height, prevHead = prevY + ch.height, r = ch.radius * 0.8;
    const list = this.query(ch.pos.x - r, ch.pos.z - r, ch.pos.x + r, ch.pos.z + r);
    for (const c of list) {
      if (!c.alive || c.type !== 'box') continue;
      if (c.minY < prevHead - 0.05 || c.minY > head) continue;
      const cx = clamp(ch.pos.x, c.minX, c.maxX), cz = clamp(ch.pos.z, c.minZ, c.maxZ);
      const dx = ch.pos.x - cx, dz = ch.pos.z - cz;
      if (dx * dx + dz * dz < r * r) { ch.pos.y = c.minY - ch.height; ch.vel.y = 0; }
    }
  }

  // ch: { pos, vel, radius, height, onGround }
  moveCharacter(ch, dt) {
    const v = ch.vel;
    const dist = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt;
    const n = Math.min(10, Math.max(1, Math.ceil(dist / 0.3)));
    const h = dt / n;
    let grounded = false;
    for (let i = 0; i < n; i++) {
      ch.pos.x += v.x * h; ch.pos.z += v.z * h;
      this.resolveH(ch);
      const prevY = ch.pos.y;
      ch.pos.y += v.y * h;
      if (v.y > 0) this.ceiling(ch, prevY);
      const g = this.groundAt(ch.pos.x, ch.pos.z, Math.max(prevY, ch.pos.y) + STEP, ch.radius * 0.6);
      if (ch.pos.y <= g) {
        ch.pos.y = g; if (v.y < 0) v.y = 0; grounded = true;
      } else if ((ch.onGround || grounded) && v.y <= 0 && ch.pos.y - g < 0.45) {
        ch.pos.y = g; v.y = 0; grounded = true;
      }
    }
    ch.onGround = grounded;
    ch.pos.x = clamp(ch.pos.x, -SWIM, SWIM);
    ch.pos.z = clamp(ch.pos.z, -SWIM, SWIM);
  }

  // Probe whether a character standing at feetY would be blocked at (x,z).
  // (climbs: he scrambles up a steep face too, as the player does)
  blockedAt(x, z, feetY, r = 0.5, climbs = false) {
    const list = this.query(x - r, z - r, x + r, z + r), brim = this.world.brim(x, z, feetY) + 0.35;
    for (const c of list) {
      if (!c.alive || c.type === 'ramp' || c.maxY <= brim || (c.heap && r < 0.5 && heapH(c, x, z) <= feetY + STEP)) continue;
      if (c.maxY <= feetY + (c.tread ? 1.1 : STEP) || c.minY >= feetY + 1.7) continue;
      if (c.type === 'rock') {
        // (while the island is being laid out things keep well away, by the circles round it: every saved map stays as it was)
        if (!this.built) { if (c.round.some((q) => q.maxY > feetY + STEP && Math.hypot(x - q.x, z - q.z) < r + q.r)) return c; continue; }
        const lim = feetY + rockStep(r), head = feetY + 1.7; if (rockIn(c, x, z, lim, head)) return c;
        for (const [ux, uz] of RING) if (rockIn(c, x + ux * r, z + uz * r, lim, head) || (r > 0.6 && rockIn(c, x + ux * r / 2, z + uz * r / 2, lim, head))) return c;
      } else if (c.type === 'cyl') {
        const dx = x - c.x, dz = z - c.z, rr = r + c.r;
        if (dx * dx + dz * dz < rr * rr) return c;
      } else {
        const cx = clamp(x, c.minX, c.maxX), cz = clamp(z, c.minZ, c.maxZ);
        const dx = x - cx, dz = z - cz;
        if (dx * dx + dz * dz < r * r) return c;
      }
    }
    if (this.world.cut(x, z)) { const lim = feetY + r * (climbs ? 2.6 : 1.12); for (const [ux, uz] of RING) if (this.world.heightAt(x + ux * r, z + uz * r) > lim) return CUT; }
    return null;
  }

  // What a vehicle standing there would be inside of, all of it, nose to tail (b: see spacing.js), its wheels at height y.
  // Anything standing higher than its wheels roll over counts, down to a row of sandbags; other vehicles are looked at elsewhere.
  boxHits(b, y, m = 0, low = 0.3, tall = 2.6) {
    const s = Math.sin(b.yaw), k = Math.cos(b.yaw), ex = Math.abs(s) * b.l + Math.abs(k) * b.w + m, ez = Math.abs(k) * b.l + Math.abs(s) * b.w + m;
    for (const c of this.query(b.x - ex, b.z - ez, b.x + ex, b.z + ez)) {
      if (!c.alive || c.body || c.kind === 'vehicle' || c.minY >= y + tall || c.maxY <= y + low) continue;
      if (c.type === 'cyl') {
        const dx = c.x - b.x, dz = c.z - b.z, u = Math.max(0, Math.abs(dx * s + dz * k) - b.l), v = Math.max(0, Math.abs(dx * k - dz * s) - b.w), r = c.r + m;
        if (u * u + v * v < r * r) return c;
      } else if (c.type === 'rock') {
        const nl = Math.ceil((b.l + m) / 0.3), nw = Math.ceil((b.w + m) / 0.3);
        for (let i = -nl; i <= nl; i++) for (let j = -nw; j <= nw; j++) {
          const u = i / nl * (b.l + m), v = j / nw * (b.w + m), x = b.x + u * s + v * k, z = b.z + u * k - v * s;
          if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
          if (rockIn(c, x, z, Math.max(y, this.world.heightAt(x, z)) + low, y + tall)) return c;
        }
      } else if (touching(b, { x: (c.minX + c.maxX) / 2, z: (c.minZ + c.maxZ) / 2, yaw: 0, l: (c.maxZ - c.minZ) / 2, w: (c.maxX - c.minX) / 2 }, m)) return c;
    }
    return null;
  }

  // ---------- ray casting ----------
  raycast(o, d, maxDist, ignore = null, terrain = true) {
    let best = maxDist, hitC = null, isTerrain = false;
    const n = new THREE.Vector3(0, 1, 0), tmpN = this._tmpN || (this._tmpN = new THREE.Vector3());
    const s = ++this.stamp;
    let cx = Math.floor(o.x / CELL), cz = Math.floor(o.z / CELL);
    const stepX = d.x > 0 ? 1 : -1, stepZ = d.z > 0 ? 1 : -1;
    const adx = Math.abs(d.x), adz = Math.abs(d.z);
    const tDX = adx > 1e-9 ? CELL / adx : Infinity, tDZ = adz > 1e-9 ? CELL / adz : Infinity;
    let tMX = adx > 1e-9 ? (d.x > 0 ? (cx + 1) * CELL - o.x : o.x - cx * CELL) / adx : Infinity;
    let tMZ = adz > 1e-9 ? (d.z > 0 ? (cz + 1) * CELL - o.z : o.z - cz * CELL) / adz : Infinity;
    let t = 0, guard = 0;
    while (t <= best && guard++ < 400) {
      const a = this.grid.get(this._key(cx, cz));
      if (a) {
        for (const c of a) {
          if (c._s === s || !c.alive || c.body) continue;
          c._s = s;
          if (ignore && ignore(c)) continue;
          let th;
          // a collider padded out for walking can carry the true shape of what it stands for: rays
          // (bullets, eyes) test that instead, so nothing is hit in the air beside a trunk or over a boulder
          // (c.reach: the box that shape fills, where it is taller than what can be stood on. Several may share one shape: once is enough)
          if (c.shape) { const b = c.reach || c; if (c.shape.ray === s) continue; if (this._rayBox(b, o, d, best, tmpN) >= 0 || this._inside(b, o)) { c.shape.ray = s; th = this._rayShape(c, o, d, best, tmpN); } else th = -1; }
          else if (c.type === 'cyl') th = this._rayCyl(c, o, d, best, tmpN);
          else if (c.type === 'box') th = this._rayBox(c, o, d, best, tmpN);
          else th = this._rayRamp(c, o, d, best, tmpN);
          if (th >= 0 && th < best) { best = th; hitC = c; n.copy(tmpN); }
        }
      }
      if (tMX < tMZ) { t = tMX; tMX += tDX; cx += stepX; } else { t = tMZ; tMZ += tDZ; cz += stepZ; }
      if (t > maxDist) break;
    }
    if (terrain) {
      const tt = this._rayTerrain(o, d, best);
      if (tt >= 0 && tt < best) {
        best = tt; hitC = null; isTerrain = true;
        this.world.normalAt(o.x + d.x * tt, o.z + d.z * tt, n);
      }
    }
    if (!hitC && !isTerrain) return null;
    return {
      t: best, c: hitC, terrain: isTerrain, normal: n,
      point: new THREE.Vector3(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best),
    };
  }

  // What stops a round of his fired from `from`, now at o. Leaves never do; and a trunk that cannot be seen for the leaves before it lets it by too,
  // or it would seem that they had. `past`: the trunks it has gone by so far, filled in here.
  roundcast(o, d, maxDist, from, past) {
    const by = (c) => seeThrough(c) || past.includes(c);
    for (;;) {
      const h = this.raycast(o, d, maxDist, past.length ? by : seeThrough), c = h && h.c;
      if (!c || c.kind !== 'tree' || !c.shape || this.leavesBetween(from, h.point) < 0.3) return h;
      past.push(c);
    }
  }

  _inside(c, o) { return o.x >= c.minX && o.x <= c.maxX && o.y >= c.minY && o.y <= c.maxY && o.z >= c.minZ && o.z <= c.maxZ; }
  // c.shape = { geo, m }: the triangles of the mesh (its world matrix m), tested in its own space
  _rayShape(c, o, d, maxT, n) {
    const S = c.shape;
    if (!S.inv) { if (S.of) { S.of.updateWorldMatrix(true, false); S.m = S.of.matrixWorld.clone(); } S.inv = S.m.clone().invert(); S.tri = shapeTris(S.geo); } // (S.of: the object it is the shape of, wherever that stands)
    const e = S.inv.elements;
    const ox = e[0] * o.x + e[4] * o.y + e[8] * o.z + e[12], oy = e[1] * o.x + e[5] * o.y + e[9] * o.z + e[13], oz = e[2] * o.x + e[6] * o.y + e[10] * o.z + e[14];
    const dx = e[0] * d.x + e[4] * d.y + e[8] * d.z, dy = e[1] * d.x + e[5] * d.y + e[9] * d.z, dz = e[2] * d.x + e[6] * d.y + e[10] * d.z;
    const T = S.tri, B = T.tree; let best = -1, bi = -1, i = 0, end = B ? 0 : T.length, sp = B ? 1 : 0; if (B) _stack[0] = 0;
    for (;; i += 9) { // Moller-Trumbore, both faces; t is the world t (the map is affine)
      while (i >= end && sp) { // on to the next box of the tree that the ray goes through
        const q = _stack[--sp], b = q * 8, far = best < 0 ? maxT : best;
        const x0 = (B[b] - ox) / dx, x1 = (B[b + 3] - ox) / dx, y0 = (B[b + 1] - oy) / dy, y1 = (B[b + 4] - oy) / dy, z0 = (B[b + 2] - oz) / dz, z1 = (B[b + 5] - oz) / dz;
        if (Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0) > Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), far) + 1e-4) continue;
        if (B[b + 7] < 0) { _stack[sp++] = -B[b + 7]; _stack[sp++] = q + 1; } else { i = B[b + 6] * 9; end = i + B[b + 7] * 9; }
      }
      if (i >= end) break;
      const ax = T[i], ay = T[i + 1], az = T[i + 2];
      const e1x = T[i + 3] - ax, e1y = T[i + 4] - ay, e1z = T[i + 5] - az, e2x = T[i + 6] - ax, e2y = T[i + 7] - ay, e2z = T[i + 8] - az;
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) continue;
      const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t >= 0 && t < maxT && (best < 0 || t < best)) { best = t; bi = i; }
    }
    if (best >= 0) { // the face's normal, in the world, towards the ray
      const i = bi, e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
      n.set(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x).applyMatrix3(_nm.getNormalMatrix(S.m)).normalize();
      if (n.dot(d) > 0) n.negate();
    }
    return best;
  }

  _rayCyl(c, o, d, maxT, n) {
    const ox = o.x - c.x, oz = o.z - c.z;
    let best = -1;
    const a = d.x * d.x + d.z * d.z;
    if (a > 1e-9) {
      const b = ox * d.x + oz * d.z, cc = ox * ox + oz * oz - c.r * c.r;
      const disc = b * b - a * cc;
      if (disc >= 0 && cc > 0) {
        const t = (-b - Math.sqrt(disc)) / a;
        if (t >= 0 && t < maxT) {
          const y = o.y + d.y * t;
          if (y >= c.minY && y <= c.maxY) { best = t; n.set((ox + d.x * t) / c.r, 0, (oz + d.z * t) / c.r); }
        }
      }
    }
    if (d.y < 0 && o.y > c.maxY) {
      const t = (c.maxY - o.y) / d.y;
      if (t >= 0 && t < maxT && (best < 0 || t < best)) {
        const px = ox + d.x * t, pz = oz + d.z * t;
        if (px * px + pz * pz <= c.r * c.r) { best = t; n.set(0, 1, 0); }
      }
    }
    return best;
  }

  _rayBox(c, o, d, maxT, n) {
    let tmin = 0, tmax = maxT, axis = -1, sign = 0;
    const O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
    const MN = [c.minX, c.minY, c.minZ], MX = [c.maxX, c.maxY, c.maxZ];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(D[i]) < 1e-9) {
        if (O[i] < MN[i] || O[i] > MX[i]) return -1;
      } else {
        let t1 = (MN[i] - O[i]) / D[i], t2 = (MX[i] - O[i]) / D[i], s = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return -1;
      }
    }
    if (axis < 0) return -1;
    n.set(0, 0, 0);
    if (axis === 0) n.x = sign; else if (axis === 1) n.y = sign; else n.z = sign;
    return tmin;
  }

  _rayRamp(c, o, d, maxT, n) {
    const f0 = o.y - (c.A + c.kx * o.x + c.kz * o.z);
    const den = d.y - c.kx * d.x - c.kz * d.z;
    if (Math.abs(den) < 1e-9) return -1;
    const t = -f0 / den;
    if (t < 0 || t >= maxT) return -1;
    const x = o.x + d.x * t, z = o.z + d.z * t;
    if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) return -1;
    n.set(-c.kx, 1, -c.kz).normalize();
    return t;
  }

  _rayTerrain(o, d, maxT) {
    const W = this.world;
    if (d.y >= 0 && o.y > W.maxH) return -1;
    let prevT = 0;
    let f = o.y - W.heightAt(o.x, o.z);
    if (f < 0) return -1;
    let t = 0, guard = 0;
    while (guard++ < 600) {
      const step = clamp(f * 0.6, 0.35, 6);
      t = Math.min(t + step, maxT);
      const y = o.y + d.y * t;
      f = y - W.heightAt(o.x + d.x * t, o.z + d.z * t);
      if (f < 0) {
        let a = prevT, b = t;
        for (let i = 0; i < 7; i++) {
          const m = (a + b) * 0.5;
          const fm = o.y + d.y * m - W.heightAt(o.x + d.x * m, o.z + d.z * m);
          if (fm < 0) b = m; else a = m;
        }
        return b;
      }
      if (t >= maxT) return -1;
      if (d.y > 0 && y > W.maxH) return -1;
      prevT = t;
    }
    return -1;
  }
}
