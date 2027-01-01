// Only as many triangles as the picture can show. Everything here is judged in pixels, through whichever camera is
// drawing (so a scope, a drone or the magnifier gets the full thing at its own zoom), and set so that what is left out
// is smaller than a pixel: it changes how much work a frame is, never how it looks.
import * as THREE from 'three';
import { PHONE, detail } from './perf.js';
import { ready, simplify } from './simplify.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const lodReady = ready;
export const lodLeft = () => waiting.size + queue.length; // simpler shapes still being made
export const OFF = PHONE ? 0.7 : 0.45; // how far, in pixels, a simpler shape may stray from the real one (a phone's are a sixteenth of a millimetre)
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _s = new THREE.Vector2();

// pixels to the metre, a metre from this camera, in the picture it is drawing
let buffer = 1, per = Infinity; const eye = new THREE.Vector3();
export const focal = (cam) => cam.projectionMatrix.elements[5] * buffer * 0.5;
// every scene with anything of this in it says so before it is drawn
export const watch = (scene) => { scene.onBeforeRender = (r, s, cam) => { const t = r.getRenderTarget(); buffer = t ? t.viewport.w : r.getDrawingBufferSize(_s).y; per = focal(cam); eye.setFromMatrixPosition(cam.matrixWorld); }; };

// A small thing so far off that all of it would fit in one pixel is not drawn (nor its shadow).
const inView = THREE.Mesh.prototype.intersectsFrustum;
THREE.Mesh.prototype.intersectsFrustum = function (frustum) {
  if (!inView.call(this, frustum)) return false;
  const b = this.boundingSphere || this.geometry.boundingSphere; if (!b || b.radius > 0.6) return true;
  const e = this.matrixWorld.elements, q = b.radius * per, s = Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]);
  return q * q * s > 0.16 * detail.slop * detail.slop * _p.copy(b.center).applyMatrix4(this.matrixWorld).distanceToSquared(eye);
};

// ---------------- simpler versions of one shape ----------------
// The versions share the shape's own vertices: only lists of triangles are added, one after another in its index.
// `errs`: how far (in the shape's own units) each may stray. They are worked out in the background, and until they are
// there the shape is drawn whole; `now` waits for them.
const CARE = { normal: 0.5, color: 1.5 }, waiting = new Map(); let count = 0; // (how much a change in shading or colour counts)
export function withLods(geo, errs, now = false, first = false) {
  if (geo.userData.asked || !geo.index) return geo; geo.userData.asked = true; if (!now && geo.userData.keep && likeOne(geo)) return geo;
  const A = geo.attributes, flat = (k) => A[k] && !A[k].isInterleavedBufferAttribute;
  const job = { index: Uint32Array.from(geo.index.array), pos: Float32Array.from(A.position.array), others: Object.keys(CARE).filter(flat).map((k) => [Float32Array.from(A[k].array), A[k].itemSize, CARE[k]]), joins: ['lay', 'cam'].filter(flat).map((k) => Float32Array.from(A[k].array)), errs, keep: geo.userData.keep || null, keepTo: 0.004, loose: geo.userData.loose };
  if (now) { add(geo, simplify(job)); return geo; }
  send(job, (lists) => add(geo, lists), first); return geo;
}
// Men made in clay are one shape in other colours, to the last triangle (their faces a few millimetres apart): what was worked out for the first of
// them does for all, at once, and is kept once. Every piece of kit is of one colour, so that whose colours they were makes no difference.
const firsts = [], NEARLY = 0.015;
function likeOne(geo) {
  const I = geo.index.array, P = geo.attributes.position.array;
  const f = firsts.find((e) => { if (e.n !== I.length || e.P.length !== P.length) return false; const J = e.geo.index.array; for (let i = 0; i < e.n; i++) if (I[i] !== J[i]) return false; for (let i = 0; i < P.length; i++) if (Math.abs(P[i] - e.P[i]) > NEARLY) return false; return true; });
  if (!f) { firsts.push({ geo, n: I.length, P, like: [] }); return false; }
  if (f.geo.userData.lods) follow(geo, f.geo); else f.like.push(geo); return true;
}
export function follow(geo, first) { relist(geo, first.index); geo.setDrawRange(0, first.userData.lods[0].count); geo.userData.lods = first.userData.lods; }
// Two at it side by side, one shape each at a time; `first`: what is in the picture now goes ahead of what is only going to be.
const hands = [], idle = [], queue = []; let most = 2, rest = 0, broke = 0;
// (nothing to do for a while: sent home, as each takes a good deal of memory just by being there)
const home = () => { clearTimeout(rest); rest = setTimeout(() => { if (!queue.length && idle.length === hands.length) { for (const w of hands) w.terminate(); hands.length = idle.length = 0; } }, 4000); };
export function send(job, done, first) { job.id = count++; waiting.set(job.id, done); if (first) queue.splice(queue.findIndex((q) => !q.first) >>> 0, 0, { job, first }); else queue.push({ job, first }); deal(); }
function deal() {
  try {
    while (queue.length) {
      if (broke > 4) { const { job } = queue.shift(), f = waiting.get(job.id); waiting.delete(job.id); f([]); continue; } // (none of them will run here: all stays whole)
      let w = idle.pop(); if (!w) {
        if (hands.length >= most) return; w = new Worker(new URL('./simplify.js', import.meta.url), { type: 'module' }); hands.push(w); const me = w;
        w.onmessage = ({ data }) => { broke = 0; const f = waiting.get(data.id); waiting.delete(data.id); idle.push(me); f(data.lists); deal(); home(); };
        w.onerror = () => { broke++; me.terminate(); const f = waiting.get(me.job); for (const l of [hands, idle]) if (l.includes(me)) l.splice(l.indexOf(me), 1); waiting.delete(me.job); if (f) f([]); deal(); }; // (it broke down: that shape stays whole, and another takes over)
      }
      const { job } = queue.shift(); w.job = job.id; w.postMessage(job, [job.index.buffer, job.pos.buffer, ...job.others.map((o) => o[0].buffer), ...job.joins.map((o) => o.buffer)]);
    }
  } catch (e) { /* no workers: always whole */ }
}
// Another list of triangles for a shape that may have been drawn already: the old one is given back by the graphics chip, the corners stay.
function relist(geo, all) { const A = geo.attributes; geo.attributes = {}; geo.dispose(); geo.attributes = A; geo.setIndex(all.isBufferAttribute ? all : new THREE.BufferAttribute(all, 1)); }
function add(geo, lists) {
  if (!lists.length) return;
  const full = geo.index.array, lods = [{ start: 0, count: full.length, err: 0 }]; let at = full.length; for (const [err, ix] of lists) { lods.push({ start: at, count: ix.length, err }); at += ix.length; }
  const all = new full.constructor(at); all.set(full); lists.forEach(([, ix], i) => all.set(ix, lods[i + 1].start));
  relist(geo, all); geo.setDrawRange(0, full.length); geo.userData.lods = lods;
  const f = firsts.find((e) => e.geo === geo); if (f) for (const g of f.like.splice(0)) follow(g, geo);
}
// how many of a shape's indices are the shape itself
export const fullCount = (geo) => (geo.userData.lods ? geo.userData.lods[0].count : geo.index ? geo.index.count : geo.attributes.position.count);

export const HULL = [0.004, 0.012, 0.035, 0.1]; // for things the size of a vehicle
function use(geo, per, least) { // per: pixels to one of the shape's units
  const L = geo.userData.lods, loose = geo.userData.loose ?? Infinity; if (!L) return; let i = L.length - 1; // (where the seams of its picture have gone, streaks show as soon as it is not truly small: no leave is given for a slow phone there)
  while (i > 0 && L[i].err * per > OFF * (L[i].err >= loose ? 1 : detail.slop) && L[i].err > least) i--;
  geo.setDrawRange(L[i].start, L[i].count);
}
// Draw a mesh with them. `soft`: how far its shadow may stray, in metres (under a texel of the shadow map).
export function lodded(mesh, soft = 0.016) {
  let size = 1;
  mesh.onBeforeRender = (r, scene, cam, geo) => {
    if (!geo.userData.lods) return;
    const e = mesh.matrixWorld.elements; size = Math.hypot(e[0], e[1], e[2]);
    const B = mesh.boundingSphere || geo.boundingSphere, R = B ? (mesh.userData.round || B.radius) * size : 1; if (B) _p.copy(B.center).applyMatrix4(mesh.matrixWorld); else _p.setFromMatrixPosition(mesh.matrixWorld); // (`round`: how far round its middle most of it is, where the sphere has to leave room for more)
    const d = Math.max(0.3, _p.distanceTo(_q.setFromMatrixPosition(cam.matrixWorld)) - R);
    use(geo, focal(cam) * size / d * (mesh.userData.care || 1), 0);
  };
  mesh.onBeforeShadow = (r, o, cam, sc, geo) => geo.userData.lods && use(geo, 1e9, soft / size);
  return mesh;
}

// ---------------- scenery ----------------
// A base is one heap of thousands of pieces, from walls down to bolts. Its pieces are laid out largest first, so that
// from any distance the ones too small to make a pixel are simply the tail of the list, and left off.
const MOST = 9000, LEAST = 20; // a heap is split by place until it is this few triangles, or this few metres across
export function heaps(geos) {
  const list = geos.map((g) => { g.computeBoundingBox(); const b = g.boundingBox; return { g, b, d: b.min.distanceTo(b.max), x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, n: g.index ? g.index.count : g.attributes.position.count }; });
  const out = [], cut = (l) => {
    let n = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const e of l) { n += e.n / 3; x0 = Math.min(x0, e.x); x1 = Math.max(x1, e.x); z0 = Math.min(z0, e.z); z1 = Math.max(z1, e.z); }
    const w = Math.max(x1 - x0, z1 - z0); if (n <= MOST || w <= LEAST) { out.push(l); return; }
    const k = x1 - x0 > z1 - z0 ? 'x' : 'z', mid = k === 'x' ? (x0 + x1) / 2 : (z0 + z1) / 2, a = l.filter((e) => e[k] < mid), b = l.filter((e) => e[k] >= mid);
    if (!a.length || !b.length) { out.push(l); return; } cut(a); cut(b);
  };
  cut(list);
  return out.map((l) => {
    l.sort((a, b) => b.d - a.d); const geo = mergeGeometries(l.map((e) => e.g)); geo.computeBoundingBox(); geo.computeBoundingSphere();
    const size = new Float32Array(l.length), upto = new Uint32Array(l.length); let n = 0; l.forEach((e, i) => { size[i] = e.d; upto[i] = n += e.n; });
    geo.userData.cut = { size, upto, thing: Int32Array.from(l, (e) => e.g.userData.thing ?? -1) }; return geo;
  });
}
// The same corners in 28 bytes in place of 48, which is less to keep and, more to the point, less to fetch for every picture:
// the way each faces (and which building it is in) to a byte, its colour (and what it is made of) to sixteen bits. Anything
// that would not fit exactly is left as it was.
export function pack(geo) {
  const A = geo.attributes, N = A.normal, C = A.color, L = A.lay, I = A.indoor; if (!N || !C || !L || !I) return geo; const n = N.count;
  const whole = (a, top) => { for (let i = 0; i < n; i++) { const v = a.array[i]; if (v < 0 || v > top || v !== Math.floor(v)) return false; } return true; };
  if (!whole(L, 65535) || !whole(I, 127)) return geo; for (const v of C.array) if (!(v >= 0 && v <= 1)) return geo;
  const a = new Int8Array(n * 4), b = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    const j = i * 3, k = i * 4, x = N.array[j], y = N.array[j + 1], z = N.array[j + 2], s = 127 / (Math.hypot(x, y, z) || 1);
    a[k] = Math.round(x * s); a[k + 1] = Math.round(y * s); a[k + 2] = Math.round(z * s); a[k + 3] = I.array[i];
    for (let q = 0; q < 3; q++) b[k + q] = Math.round(C.array[j + q] * 65535); b[k + 3] = L.array[i];
  }
  const p = new THREE.InterleavedBuffer(a, 4), q = new THREE.InterleavedBuffer(b, 4), at = (k, d, size, off, norm) => geo.setAttribute(k, new THREE.InterleavedBufferAttribute(d, size, off, norm));
  at('normal', p, 3, 0, true); at('indoor', p, 1, 3, false); at('color', q, 3, 0, true); at('lay', q, 1, 3, false); return geo;
}
// Its pieces are elaborate for close by: a sandbag or a valve is a hundred triangles, and a few pixels from across the yard. So a heap
// that is looked at from further off gets simpler versions, every piece in the same place in the list; worked out in the background,
// one heap at a time, and only where he goes. The first version stays where it was in the index: wreckage.js edits it there.
const ERRS = [0.01, 0.025, 0.06], WORTH = 400, TINY = PHONE ? 1.4 : 1; let askedAt = 0, asking = 0; // (metres; triangles; pixels: the smallest piece drawn)
const flatten = (a) => { const n = a.itemSize, o = new Float32Array(a.count * n); if (a.isInterleavedBufferAttribute) { const D = a.data, s = D.array, w = D.stride, at = a.offset, k = !a.normalized ? 1 : s instanceof Int8Array ? 1 / 127 : s instanceof Uint16Array ? 1 / 65535 : 0; if (k) { for (let i = 0, q = 0; i < a.count; i++) for (let j = 0; j < n; j++) o[q++] = Math.max(-1, s[i * w + at + j] * k); return o; } } for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) o[i * n + j] = a.getComponent(i, j); return o; };
function simpler(geo, then = null) {
  const C = geo.userData.cut, A = geo.attributes, now = performance.now(); if (!then && (asking > 1 || now - askedAt < 30 || C.dead && C.dead.includes(1))) return; C.asked = true;
  let n = 0; for (let i = 0; i < C.upto.length; i++) { const k = (C.upto[i] - (i ? C.upto[i - 1] : 0)) / 3; if (k >= 16) n += k; } if (n < WORTH || !geo.index || !A.normal || A.uv) { if (then) then(); return; }
  askedAt = now; asking++;
  send({ index: Uint32Array.from(geo.index.array), pos: Float32Array.from(A.position.array), others: Object.keys(CARE).filter((k) => A[k]).map((k) => [flatten(A[k]), A[k].itemSize, CARE[k]]), joins: ['lay', 'indoor'].filter((k) => A[k]).map((k) => flatten(A[k])), upto: Uint32Array.from(C.upto), errs: ERRS }, (lists) => {
    asking--; const full = geo.index.array, L = []; let at = full.length; for (const [err, ix, upto] of lists) { L.push({ err, start: at, upto }); at += ix.length; }
    const all = new full.constructor(at); all.set(full); lists.forEach(([, ix], i) => all.set(ix, L[i].start)); relist(geo, all); C.levels = L; if (C.walls) C.walls.setIndex(geo.index);
    if (C.dead) C.dead.forEach((d, i) => { if (d) hush(geo, i, true); }); // (blown up meanwhile)
    if (then) then();
  }, true);
}
// all of them, when the island is made ready (islebake.js)
export function allLevels(geos, say) { most = Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)); let left = geos.length; return new Promise((go) => { if (!left) go(); for (const g of geos) simpler(g, () => { if (--left % 200 === 0) say(1 - left / geos.length); if (!left) go(); }); }); }
// a piece blown away, or put back (wreckage.js sees to the first version itself)
export function hush(geo, i, gone) {
  const C = geo.userData.cut; if (!C.levels) return; const K = C.kept || (C.kept = new Map()), I = geo.index, was = K.get(i); if (gone === !!was) return; const keep = [];
  C.levels.forEach(({ start, upto }, q) => { const a = start + (i ? upto[i - 1] : 0), n = start + upto[i] - a; if (!n) { keep.push(null); return; } if (gone) { keep.push(I.array.slice(a, a + n)); I.array.fill(I.array[a], a, a + n); } else I.array.set(was[q], a); I.addUpdateRange(a, n); }); I.needsUpdate = true;
  if (gone) K.set(i, keep); else K.delete(i);
}
export function trimmed(mesh) { // (these stand where their vertices say: no matrix)
  const geo = mesh.geometry, C = geo.userData.cut, { size } = C;
  const set = (off, least) => { if (geo.userData.off) return; // (not here yet, or gone again: isle.js) off: how far a piece may stray; least: how large the smallest is; in metres
    let a = 0, b = size.length; while (a < b) { const m = (a + b) >> 1; if (size[m] >= least) a = m + 1; else b = m; }
    if (off >= ERRS[0] && !C.asked) simpler(geo); let L = null; if (C.levels) for (const l of C.levels) if (l.err <= off) L = l;
    if (L) geo.setDrawRange(L.start, a ? L.upto[a - 1] : 0); else geo.setDrawRange(0, a ? C.upto[a - 1] : 0);
  };
  mesh.onBeforeRender = (r, scene, cam) => { const px = geo.boundingBox.distanceToPoint(_q.setFromMatrixPosition(cam.matrixWorld)) / focal(cam) * detail.slop; set(px * OFF, px * TINY); };
  mesh.onBeforeShadow = (r, o, c, sc) => (sc.right > 200 ? set(0.06, 0.5) : set(0.01, 0.05)); // (under a texel of the sun's shadow map: of the wide one, far more)
  return mesh;
}
// Something standing still in its own world coordinates that has simpler versions of itself (the rocks).
export function layered(mesh) {
  const geo = mesh.geometry, set = (cam, per) => geo.userData.off || use(geo, per / Math.max(0.3, geo.boundingBox.distanceToPoint(_q.setFromMatrixPosition(cam.matrixWorld))), 0);
  mesh.onBeforeRender = (r, scene, cam) => set(cam, focal(cam)); mesh.onBeforeShadow = (r, o, c, sc) => geo.userData.off || use(geo, 1e9, sc.right > 200 ? 0.2 : 0.03);
  return mesh;
}

// ---------------- one kind of mesh to a material ----------------
// three.js works out a material's shader all over again whenever the next thing drawn with it is of another kind
// (single, instanced, instanced in colours, on bones). So each kind gets its own copy of a material they share, and of the
// one that draws shadows.
const kinds = new Map(), shade = {};
const kindOf = (o) => (o.isInstancedMesh ? (o.instanceColor ? 'dyed' : 'many') : o.isSkinnedMesh ? 'boned' : '');
export function sortKinds(list) {
  const seen = new Map(); for (const o of list) if (o.isMesh && !Array.isArray(o.material)) { const k = kindOf(o); if (!seen.has(o.material)) seen.set(o.material, new Set()); seen.get(o.material).add(k); }
  for (const o of list) {
    if (!o.isMesh || Array.isArray(o.material)) continue; const m = o.material, k = kindOf(o); if (!k) continue;
    if (o.castShadow && !o.customDepthMaterial && !m.alphaTest && !m.alphaMap && !m.displacementMap) o.customDepthMaterial = shade[k] || (shade[k] = new THREE.MeshDepthMaterial());
    if (seen.get(m).size < 2 || m.isShaderMaterial) continue;
    const id = m.uuid + k; if (!kinds.has(id)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = m.userData; kinds.set(id, c); } o.material = kinds.get(id);
  }
}

// ---------------- walls first ----------------
// Among buildings most of what gets coloured in is then covered by something nearer. So the big pieces close by are laid
// down first in depth alone, which costs next to nothing, and whatever is behind them is never coloured at all.
const BIG = 1.2; export const WALLS = 45; // metres across; metres off
const depthOnly = new THREE.ShaderMaterial({ vertexShader: 'void main() { vec4 p = vec4(position, 1.0); p = modelViewMatrix * p; gl_Position = projectionMatrix * p; }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }); // (a hair behind, so the pieces themselves always pass)
depthOnly.colorWrite = false;
export function wallsFirst(mesh) {
  const m = mesh.material, geo = mesh.geometry, { size, upto } = geo.userData.cut; if (!m.isMeshLambertMaterial || m.transparent || m.alphaTest || m.side !== THREE.FrontSide) return null; // (what is painted, and always there: not a pane that is lit only at night)
  let k = 0; while (k < size.length && size[k] >= BIG) k++; if (!k) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setIndex(geo.index); g.setDrawRange(0, upto[k - 1]); g.boundingSphere = geo.boundingSphere; geo.userData.cut.walls = g;
  const w = new THREE.Mesh(g, depthOnly); w.renderOrder = -10; w.matrixAutoUpdate = false; mesh.add(w); return w;
}
