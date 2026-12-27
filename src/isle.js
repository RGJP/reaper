// The island, streamed. It is built once, when the game is published (islebake.js, bake/bake.mjs), and cut into squares of land (the SIDEs of
// horizon.js). Here only the squares round about are fetched, unpacked by a worker and handed to the graphics chip a little each frame, well before he
// comes to them; what he leaves behind is let go of. Until a square is all there, its simple version from afar stays up (Horizon.sort asks `ready`),
// so there is never a hole and never a wait. What the game reckons with (heights, colliders, houses) is all there from the start.
import * as THREE from 'three';
import { trimmed, layered, wallsFirst } from './lod.js';
import { PHONE } from './perf.js';

export const FORMAT = 2, BAKING = typeof location !== 'undefined' && /[?&]bake\b/.test(location.search);
const STILL = 25, AHEAD = 110, LEAVE = 50, LINGER = 4000, FLIGHT = 4, CLOSE = 350, HOLD = 70; // metres past what is drawn in full that land is fetched from: when he stands still, and at most when he is on the move; how much further off it is let go of; ms; how many at once; metres off from which men, vehicles and the like are sent to the chip; and within which the page keeps its own copy too
export const SOON = 160; // how much of the place he is about to be shown or put down at (isle.soon) has to be there before it is shown
const BUDGET = 5e5; // bytes handed to the graphics chip in one frame

let hand = null, calls = 0, quiet = 0, watch = 0; const waits = new Map(), SILENT = 90000; // SILENT: ms without one answer after which the worker is taken for dead (a phone may end it, or lose the net halfway, without a word); counted while the page runs, not while the phone is locked
// All that was asked of it goes back to whoever asked (they ask again), and the next one to ask gets a new worker.
function lose(why) { if (hand) hand.terminate(); hand = null; const L = [...waits.values()]; waits.clear(); for (const [, no] of L) no(new Error(why)); }
function fetchPart(url) {
  if (!hand) { hand = new Worker(new URL('./isleload.js', import.meta.url), { type: 'module' }); hand.onmessage = ({ data }) => { quiet = 0; const w = waits.get(data.id); if (!w) return; waits.delete(data.id); if (data.err) w[1](new Error(data.err)); else w[0](data); }; hand.onerror = (e) => lose(e.message || 'worker'); }
  if (!waits.size) quiet = 0; if (!watch) watch = setInterval(() => { if (!waits.size) { clearInterval(watch); watch = 0; } else if ((quiet += 5000) > SILENT) lose('no answer'); }, 5000);
  return new Promise((go, no) => { const id = ++calls; waits.set(id, [go, no]); hand.postMessage({ id, url: new URL(url, document.baseURI).href }); });
}
// (the core comes by a worker of its own, which goes when it is done, and with it all the room that unpacking took)
const fetchCore = (url) => new Promise((go, no) => { const w = new Worker(new URL('./isleload.js', import.meta.url), { type: 'module' }), end = (fn, v) => { w.terminate(); fn(v); }; w.onmessage = ({ data }) => (data.err ? end(no, new Error(data.err)) : end(go, data)); w.onerror = (e) => end(no, new Error(e.message || 'worker')); w.postMessage({ id: 0, url: new URL(url, document.baseURI).href }); });
// What was made ready of it, or null (then the island is built here, as it always was).
export async function openIsle(base) {
  if (BAKING || /[?&]build\b/.test(location.search) || typeof DecompressionStream === 'undefined') return null;
  try {
    const r = await fetch(`${base}isle/now.json`, { cache: 'no-store' }); if (!r.ok) return null; const now = await r.json(); if (now.format !== FORMAT) return null;
    const dir = `${base}isle/${now.v}/`; return new Isle(dir, await fetchCore(dir + 'core.isl'));
  } catch (e) { console.warn('no island made ready:', e.message); return null; }
}

const stubs = new Map();
export class Isle {
  constructor(dir, core) { this.dir = dir; this.d = core.d; this.b = core.b; this.cells = new Map(); this.flying = 0; this.queue = []; this.calls = 0; this.loaded = 0; this.rush = false; }
  get(name) {
    const a = this.b[this.d.named[name]], s = this.d.scale[name]; if (!s) return a;
    const out = new Float32Array(a.length / 4 * 3); for (let i = 0, j = 0; i < out.length; i += 3, j += 4) { out[i] = a[j] * s; out[i + 1] = a[j + 1] * s; out[i + 2] = a[j + 2] * s; } return out;
  }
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
      if (h.own) W.apart.list.push(c); if (h.deep) c.deep = true; if (!h.fine && !PHONE) { c.walls = wallsFirst(m); if (c.walls) c.walls.visible = false; }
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
    const was = this.eye, dt = was ? Math.max(0.05, (now - this.when) / 1000) : 1, vx = was ? (eye.x - was.x) / dt : 0, vz = was ? (eye.z - was.z) / dt : 0, v = Math.hypot(vx, vz), k = v > 120 ? 0 : 2.5; this.eye = { x: eye.x, z: eye.z }; this.when = now; const ax = eye.x + vx * k, az = eye.z + vz * k; if (v < 120) this.pace = Math.max(v, (this.pace || 0) * Math.exp(-dt / 6)); const ahead = this.still ? STILL : Math.min(AHEAD, STILL + 15 + (this.pace || 0) * 5); // (the faster, the more is kept in hand; not at once less when he slows down)
    for (const c of this.cells.values()) {
      const d = this.dist(c.k, eye.x, eye.z), e = Math.min(d, this.dist(c.k, ax, az)); c.d = e; if (this.lean && c.files) { if (d < HOLD && c.on && !c.held && now > (c.holdAt || 0)) this.hold(c); else if (c.held && d > HOLD + 40) this.loose(c); }
      if (e < reach + ahead) { c.used = now; if (!c.state) want.push(c); } else if (c.state === 3 && d > reach + ahead + LEAVE && now - c.used > LINGER && !this.land.near[c.k] && !this.hurt(c)) this.drop(c);
    }
    for (const c of this.wish) if (!c.state && !want.includes(c)) want.push(c); this.wish.clear();
    want.sort((a, b) => a.d - b.d); for (const c of want) { if (this.flying >= FLIGHT) break; this.ask(c); }
  }
  // What stands close by may be blown up any moment, and that takes the page's own copy of it (lean.js). Read back from the chip it would hold
  // the picture up right then; so it is had from the file again, by the worker, as he comes near.
  own(c, fn) { for (const { geo, sig, make } of c.list) if (!make) { const of = (a) => a && (a.isInterleavedBufferAttribute ? a.data : a)._lean, I = of(geo.index); for (const [name, i] of sig.attrs) { const s = of(geo.attributes[name]); if (s) fn(s, i, sig); } if (I) fn(I, sig.arrays.length, sig); fn(null, 0, sig); } }
  async hold(c) {
    const me = (c.held = {}); try { const { b } = await fetchPart(`${this.dir}${c.k}.isl`); if (c.held !== me || !c.on) { if (c.held === me) c.held = null; return; } let at = 0; this.own(c, (s, i, sig) => { if (s) s.give(b[at + i]); else at += sig.arrays.length + 1; }); }
    catch (e) { if (c.held === me) c.held = null; c.holdAt = performance.now() + 5000; }
  }
  loose(c) { c.held = null; this.own(c, (s) => { if (s) s.free(); }); }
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
    c.on = false; c.state = 0; c.held = null; this.gone = (this.gone || 0) + 1;
  }
  // What was not drawn behind the loading screen (men, vehicles, guns): sent over a little each frame, as he comes near it, while there is nothing else to send. (What has no place of its own, such as what is held in the hands: at once.)
  rest = [];
  spare(list) { const seen = new Set(); for (const o of list) { const geo = o.geometry; if (!geo || seen.has(geo) || geo.userData.off || !geo.attributes.position) continue; seen.add(geo); let bytes = geo.index ? geo.index.array.byteLength : 0; for (const a of new Set(Object.values(geo.attributes).map((a) => a.data || a))) bytes += a.array.byteLength; this.rest.push({ c: null, geo, bytes, o }); } this.rest.sort((a, b) => a.bytes - b.bytes); }
  hand(renderer, geo) { const S = this.stage, { start, count } = geo.drawRange; geo.setDrawRange(0, 0); S.m.geometry = geo; renderer.render(S.scene, S.cam); geo.setDrawRange(start, count); }
  // Hand some of what has come to the graphics chip: drawn, but not one triangle of it. Before anything else in a frame.
  pump(renderer, all = this.rush) {
    if (!this.queue.length) { const now = performance.now(), E = this.eye; if (!this.rest.length || this.flying || now < (this.restAt || 0)) return; let n = 0;
      this.rest = this.rest.filter((q) => { if (q.geo.userData.off) return false; if (n >= BUDGET / 2) return true; const m = q.o.matrixWorld.elements, x = m[12], z = m[14]; if (Math.abs(x) + Math.abs(z) > 1 && !(E && Math.hypot(x - E.x, z - E.z) < CLOSE)) return true; this.queue.push(q); n += q.bytes; return false; }); if (!n) this.restAt = now + 400; }
    if (!this.queue.length) return; if (!this.stage) { const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false, colorWrite: false, depthWrite: false })); m.frustumCulled = false; this.stage = { scene: new THREE.Scene(), cam: new THREE.Camera(), m, rt: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }) }; this.stage.scene.add(m); this.stage.scene.matrixWorldAutoUpdate = false; }
    const S = this.stage, was = renderer.getRenderTarget(), auto = renderer.autoClear; let n = 0; renderer.setRenderTarget(S.rt); renderer.autoClear = false;
    while (this.queue.length && (all || n < (this.rushing ? BUDGET * 6 : BUDGET))) {
      const { c, geo, bytes } = this.queue.shift(); if (!c) { this.hand(renderer, geo); n += bytes; } else if (c.state === 2) { this.hand(renderer, geo); n += bytes; this.loaded += bytes; if (!--c.left) { c.state = 3; c.on = true; c.used = performance.now(); this.world.cullTick = 0; this.world.stirred++; if (!this.eye || this.dist(c.k, this.eye.x, this.eye.z) > 300) this.world.passing++; } } // (nearer than that, the shadows of all that stands far off were drawn without it: sunshadow.js)
    }
    renderer.autoClear = auto; renderer.setRenderTarget(was);
  }
  // All that lies within r of these places, now: behind the loading screen, or a black one. (ms: at the most)
  async gather(renderer, places, r, ms = 20000) {
    this.rushing = true; const end = performance.now() + ms, list = [...this.cells.values()].filter((c) => (c.d = Math.min(...places.map((p) => this.dist(c.k, p.x, p.z)))) < r).sort((a, b) => a.d - b.d);
    for (;;) { let left = 0; for (const c of list) { c.used = performance.now(); if (c.on) continue; left++; if (!c.state && this.flying < FLIGHT * 2) this.ask(c); } this.pump(renderer); if (!left || performance.now() > end) { this.rushing = false; return !left; } await new Promise((go) => setTimeout(go, 15)); }
  }
  // He is somewhere else from one moment to the next, behind a black screen: what lay round the old place goes before the new one comes, so that there are never two of them
  clear(places, r) { for (const c of this.cells.values()) if (c.state === 3 && !this.hurt(c) && !places.some((p) => this.dist(c.k, p.x, p.z) < r)) this.drop(c); }
  // The place that comes next: its files only, into the browser's own store, still packed. Nothing of it is held here.
  async prime(places, r = SOON) {
    const me = (this.primed = {}), list = [...this.cells.values()].filter((c) => c.files && !c.state && !c.had && places.some((p) => this.dist(c.k, p.x, p.z) < r));
    for (const c of list) { if (this.primed !== me) return; try { const q = await fetch(`${this.dir}${c.k}.isl`, { priority: 'low' }); if (q.body) { const R = q.body.getReader(); while (!(await R.read()).done); } c.had = true; } catch { return; } }
  }
  near(p, r) { for (const c of this.cells.values()) if (!c.on && this.dist(c.k, p.x, p.z) < r) return false; return true; }
}
export const TYPES = [Float32Array, Uint32Array, Int32Array, Uint16Array, Int16Array, Uint8Array, Int8Array];