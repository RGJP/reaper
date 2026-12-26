// The island, streamed. It is built once, when the game is published (islebake.js, bake/bake.mjs), and cut into squares of land (the SIDEs of
// horizon.js). Here only the squares round about are fetched, unpacked by a worker and handed to the graphics chip a little each frame, well before he
// comes to them; what he leaves behind is let go of. Until a square is all there, its simple version from afar stays up (Horizon.sort asks `ready`),
// so there is never a hole and never a wait. What the game reckons with (heights, colliders, houses) is all there from the start.
import * as THREE from 'three';
import { trimmed, layered, wallsFirst } from './lod.js';
import { PHONE } from './perf.js';

export const FORMAT = 1, BAKING = typeof location !== 'undefined' && /[?&]bake\b/.test(location.search);
const AHEAD = 130, LEAVE = 210, LINGER = 8000, FLIGHT = 4; // metres past what is drawn in full: fetched from, let go of at; ms; how many at once
export const SOON = 160; // how much of the place he is about to be shown or put down at (isle.soon) is sent for beforehand
const BUDGET = 5e5; // bytes handed to the graphics chip in one frame

let hand = null, calls = 0; const waits = new Map();
function fetchPart(url) {
  if (!hand) { hand = new Worker(new URL('./isleload.js', import.meta.url), { type: 'module' }); hand.onmessage = ({ data }) => { const [go, no] = waits.get(data.id); waits.delete(data.id); if (data.err) no(new Error(data.err)); else go(data); }; hand.onerror = (e) => { for (const [, no] of waits.values()) no(new Error(e.message || 'worker')); waits.clear(); }; }
  return new Promise((go, no) => { const id = ++calls; waits.set(id, [go, no]); hand.postMessage({ id, url: new URL(url, document.baseURI).href }); });
}
// What was made ready of it, or null (then the island is built here, as it always was).
export async function openIsle(base) {
  if (BAKING || /[?&]build\b/.test(location.search) || typeof DecompressionStream === 'undefined') return null;
  try {
    const r = await fetch(`${base}isle/now.json`, { cache: 'no-store' }); if (!r.ok) return null; const now = await r.json(); if (now.format !== FORMAT) return null;
    const dir = `${base}isle/${now.v}/`; return new Isle(dir, await fetchPart(dir + 'core.isl'));
  } catch (e) { console.warn('no island made ready:', e.message); return null; }
}

const stubs = new Map();
export class Isle {
  constructor(dir, core) { this.dir = dir; this.d = core.d; this.b = core.b; this.cells = new Map(); this.flying = 0; this.queue = []; this.calls = 0; this.loaded = 0; this.rush = false; }
  get(name) { return this.b[this.d.named[name]]; }
  done() { this.b = null; } // (all that was in the core has been taken over)

  // ---------------- setting it up ----------------
  begin(world) { this.world = world; this.land = world.horizon; }
  cell(k) { let c = this.cells.get(k); if (!c) this.cells.set(k, (c = { k, on: false, state: 0, list: [], files: false, used: 0, again: 0 })); return c; }
  // a mesh that is there from the start, with nothing in it yet
  stand(geo, mat, sig, e, make = null) {
    const mesh = new THREE.Mesh(geo, mat), W = this.world; this.empty(geo, sig); mesh.visible = false;
    const c = W.cull(mesh, e.x, e.z, e.r, e.maxDist ?? null); c.side = e.side; if (e.sx !== undefined) { c.sx = e.sx; c.sz = e.sz; }
    const cell = this.cell(this.land.at(e.sx ?? e.x, e.sz ?? e.z)); c.cell = cell; cell.list.push({ c, geo, sig, make }); if (!make) cell.files = true; return c;
  }
  // (one corner of each kind, so that its shader can be made)
  empty(geo, sig) {
    let s = stubs.get(sig); if (!s) stubs.set(sig, (s = this.dress(new THREE.BufferGeometry(), sig, sig.arrays.map(([T, n]) => new TYPES[T](n * 3)), new Uint16Array(3))));
    geo.attributes = { ...s.attributes }; geo.index = s.index; geo.userData.off = true; geo.setDrawRange(0, 3);
  }
  dress(geo, sig, arrays, index) {
    const B = sig.arrays.map(([, n, mixed], i) => (mixed ? new THREE.InterleavedBuffer(arrays[i], n) : arrays[i])), A = {};
    for (const [name, i, size, off, norm] of sig.attrs) A[name] = B[i].isInterleavedBuffer ? new THREE.InterleavedBufferAttribute(B[i], size, off, norm) : new THREE.BufferAttribute(B[i], size, norm);
    geo.attributes = A; geo.index = new THREE.BufferAttribute(index, 1); return geo;
  }
  // all that is built, and the rocks
  raise(mats, rockMats) {
    const D = this.d, size = this.get('size'), upto = this.get('upto'), thing = this.get('thing'), lev = this.get('levels'), far = this.get('far'), W = this.world, land = this.land; let p = 0, q = 0, f = 0;
    for (const h of D.pieces) {
      const g = new THREE.BufferGeometry(), sig = D.sigs[h.g]; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...h.s), h.s[3]); g.boundingBox = new THREE.Box3(new THREE.Vector3(...h.b), new THREE.Vector3(...h.b.slice(3)));
      if (h.lods) { g.userData.lods = h.lods; const c = this.stand(g, rockMats[h.m], sig, h); c.obj.castShadow = c.obj.receiveShadow = true; layered(c.obj); continue; }
      const n = h.n, C = (g.userData.cut = { size: size.slice(p, p + n), upto: upto.slice(p, p + n), thing: thing.slice(p, p + n), asked: true }); p += n;
      if (h.levels) C.levels = h.levels.map(([err, start]) => { const l = { err, start, upto: lev.slice(q, q + n) }; q += n; return l; });
      if (h.far) { C.far = new Map(); for (let i = 0; i < h.far; i++, f += 4) C.far.set(far[f], [far[f + 1], far[f + 2], null, land.mesh.userData.lumps[far[f + 3]]]); }
      const mat = mats[h.m], c = this.stand(g, mat, sig, h), m = trimmed(c.obj); m.castShadow = m.receiveShadow = !mat.transparent;
      if (h.own) W.apart.list.push(c); if (!h.fine && !PHONE) { c.walls = wallsFirst(m); if (c.walls) c.walls.visible = false; }
    }
    for (const c of this.cells.values()) this.sort(c);
  }
  sort(c) { c.list.sort((a, b) => !!a.make - !!b.make); } // (what comes out of the file first, in its order)

  // ---------------- coming and going ----------------
  ready(k) { const c = this.cells.get(k); if (!c || c.on) return true; c.used = performance.now(); if (!c.state) this.wish.add(c); return false; }
  wish = new Set();
  dist(k, x, z) { const L = this.land, S = L.half * 2 / L.N, x0 = -L.half + (k % L.N) * S, z0 = -L.half + Math.floor(k / L.N) * S; return Math.hypot(Math.max(x0 - x, 0, x - x0 - S), Math.max(z0 - z, 0, z - z0 - S)); }
  // each time what is near is looked over: what to send for, and what to let go of
  follow(eye, reach) {
    const now = performance.now(), want = []; if (this.eye && now - this.last < 200 && !this.wish.size) return; this.last = now;
    // a little ahead of where he is going, the faster the further
    const was = this.eye, dt = was ? Math.max(0.05, (now - this.when) / 1000) : 1, vx = was ? (eye.x - was.x) / dt : 0, vz = was ? (eye.z - was.z) / dt : 0, v = Math.hypot(vx, vz), k = v > 120 ? 0 : 2.5; this.eye = { x: eye.x, z: eye.z }; this.when = now; const ax = eye.x + vx * k, az = eye.z + vz * k;
    for (const c of this.cells.values()) {
      const d = this.dist(c.k, eye.x, eye.z), e = Math.min(d, this.dist(c.k, ax, az)); c.d = e; const soon = this.soon && e >= reach + AHEAD && this.soon.some((p) => this.dist(c.k, p.x, p.z) < SOON); if (soon) c.d += 1000; // (what is here comes first)
      if (e < reach + AHEAD || soon) { c.used = now; if (!c.state) want.push(c); } else if (c.state === 3 && d > reach + LEAVE && now - c.used > LINGER && !this.land.near[c.k] && !this.hurt(c)) this.drop(c);
    }
    for (const c of this.wish) if (!c.state && !want.includes(c)) want.push(c); this.wish.clear();
    want.sort((a, b) => a.d - b.d); for (const c of want) { if (this.flying >= FLIGHT) break; this.ask(c); }
  }
  hurt(c) { return c.list.some(({ geo }) => { const C = geo.userData.cut; return C && C.dead && C.dead.includes(1); }); } // (blown up, and not put back yet)
  async ask(c) {
    if (c.state || performance.now() < c.again) return; c.state = 1; if (c.files) this.flying++;
    try { const got = c.files ? await fetchPart(`${this.dir}${c.k}.isl`).finally(() => this.flying--) : null; this.fill(c, got && got.b); }
    catch (e) { c.state = 0; c.again = performance.now() + 2500; this.lost = (this.lost || 0) + 1; }
  }
  fill(c, b) {
    let i = 0; for (const p of c.list) {
      let arrays, index; if (p.make) [arrays, index] = p.make(); else { const n = p.sig.arrays.length; arrays = b.slice(i, i + n); index = b[i + n]; i += n + 1; }
      const { geo } = p; geo.dispose(); this.dress(geo, p.sig, arrays, index); delete geo.userData.off; geo.setDrawRange(0, Infinity);
      const w = geo.userData.cut && geo.userData.cut.walls; if (w) { w.dispose(); w.setAttribute('position', geo.attributes.position); w.setIndex(geo.index); }
      if (this.lean) this.lean.shape(geo); this.queue.push({ c, geo, bytes: arrays.reduce((n, a) => n + a.byteLength, index.byteLength) });
    }
    c.left = c.list.length; c.state = 2; if (!c.left) { c.state = 3; c.on = true; }
  }
  drop(c) {
    for (const { c: e, geo, sig } of c.list) {
      e.obj.removeFromParent(); e.obj.visible = false; e.on = false; if (this.lean) this.lean.forget(geo); geo.dispose(); this.empty(geo, sig);
      const w = geo.userData.cut && geo.userData.cut.walls; if (w) { w.dispose(); w.setAttribute('position', geo.attributes.position); w.setIndex(geo.index); }
    }
    c.on = false; c.state = 0; this.gone = (this.gone || 0) + 1;
  }
  // Hand some of what has come to the graphics chip: drawn, but not one triangle of it. Before anything else in a frame.
  pump(renderer, all = this.rush) {
    if (!this.queue.length) return; if (!this.stage) { const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false, colorWrite: false, depthWrite: false })); m.frustumCulled = false; this.stage = { scene: new THREE.Scene(), cam: new THREE.Camera(), m, rt: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }) }; this.stage.scene.add(m); this.stage.scene.matrixWorldAutoUpdate = false; }
    const S = this.stage, was = renderer.getRenderTarget(), auto = renderer.autoClear; let n = 0; renderer.setRenderTarget(S.rt); renderer.autoClear = false;
    while (this.queue.length && (all || n < BUDGET)) {
      const { c, geo, bytes } = this.queue.shift(); if (c.state === 2) { const { start, count } = geo.drawRange; geo.setDrawRange(0, 0); S.m.geometry = geo; renderer.render(S.scene, S.cam); geo.setDrawRange(start, count); n += bytes; this.loaded += bytes; if (!--c.left) { c.state = 3; c.on = true; c.used = performance.now(); this.world.cullTick = 0; this.world.stirred++; if (!this.eye || this.dist(c.k, this.eye.x, this.eye.z) > 300) this.world.passing++; } } // (nearer than that, the shadows of all that stands far off were drawn without it: sunshadow.js)
    }
    renderer.autoClear = auto; renderer.setRenderTarget(was);
  }
  // All that lies within r of these places, now: behind the loading screen, or a black one. (ms: at the most)
  async gather(renderer, places, r, ms = 20000) {
    const end = performance.now() + ms, list = [...this.cells.values()].filter((c) => (c.d = Math.min(...places.map((p) => this.dist(c.k, p.x, p.z)))) < r).sort((a, b) => a.d - b.d);
    for (;;) { let left = 0; for (const c of list) { c.used = performance.now(); if (c.on) continue; left++; if (!c.state && this.flying < FLIGHT * 2) this.ask(c); } this.pump(renderer, true); if (!left || performance.now() > end) return !left; await new Promise((go) => setTimeout(go, 15)); }
  }
  near(p, r) { for (const c of this.cells.values()) if (!c.on && this.dist(c.k, p.x, p.z) < r) return false; return true; }
}
export const TYPES = [Float32Array, Uint32Array, Int32Array, Uint16Array, Int16Array, Uint8Array, Int8Array];