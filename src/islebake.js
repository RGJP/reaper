// Makes the island ready (?bake, run by bake/bake.mjs when the game is published): once it has been built the long way, all that is heavy about it is
// written out: a core that the game starts with, and a file for each square of land, fetched as he comes near it (isle.js).
import { MeshoptEncoder as E } from 'meshoptimizer/encoder';
import { allLevels, lodLeft, lodReady } from './lod.js';
import { FORMAT, TYPES } from './isle.js';
import { paint } from './seamines.js';
import { TacMap } from './tacmap.js';
import { hashOf } from './keep.js';

const sleep = (ms) => new Promise((go) => setTimeout(go, ms));
const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
class Pack {
  constructor() { this.b = []; this.data = []; this.at = 0; }
  // n: numbers to a corner (0: just numbers; -1: triangles)
  put(a, n = 0) {
    let how = 0, out = bytes(a), size = a.BYTES_PER_ELEMENT, count = a.length;
    if (n > 0 && (n * size) % 4 === 0 && a.length) { how = 1; count = a.length / n; size *= n; out = E.encodeVertexBuffer(bytes(a), count, size); }
    else if (n < 0 && a.length) { how = 2; out = E.encodeIndexBuffer(bytes(a), count, size); }
    this.b.push([TYPES.findIndex((T) => a instanceof T), count, size, how, this.at, out.length]); this.data.push(out.slice()); this.at += out.length; return this.b.length - 1;
  }
  // Many numbers to a corner, each a whole number of `step`s: what differs from the one before is a few bits then, and not the noise at the end of a fraction
  whole(a, n, step) { const i = this.put(Int32Array.from(a, (v) => Math.round(v / step)), n); this.b[i][6] = step; return i; }
  // A sheet of numbers, w to a row, `from` channels to each of which the first n are kept: every one as how far it is off from what those left of it and
  // above it lead one to expect, its low bytes first and then its high ones. (a: bytes, or anything that is kept as whole steps, 16 bits of them)
  sheet(a, w, from, n, step = 0) {
    const N = a.length / from, wide = step ? 2 : 1, out = new Uint8Array(N * n * wide), q = new Int32Array(N); if (step) for (const v of a) if (!(Math.abs(v / step) < 32767)) throw new Error('too much for a sheet: ' + v);
    for (let c = 0; c < n; c++) { for (let i = 0; i < N; i++) q[i] = step ? Math.round(a[i * from + c] / step) : a[i * from + c]; const o = c * N * wide;
      for (let i = 0; i < N; i++) { const x = i % w, l = x ? q[i - 1] : 0, u = i >= w ? q[i - w] : 0, d = q[i] - (x && i >= w ? l + u - q[i - w - 1] : l || u); if (step) { const s = (d << 16) >> 16, z = (s << 1) ^ (s >> 31); out[o + i] = z & 255; out[o + N + i] = (z >> 8) & 255; } else out[o + i] = d & 255; } }
    this.b.push([step ? 0 : 5, N * n, 1, 3, this.at, out.length, step, w, n]); this.data.push(out); this.at += out.length; return this.b.length - 1;
  }
  async file(d) {
    const head = new TextEncoder().encode(JSON.stringify({ d, b: this.b })), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, head.length, true);
    return new Uint8Array(await new Response(new Blob([n, head, new Uint8Array((4 - head.length % 4) % 4), ...this.data]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  }
}

export async function bake(world) {
  await E.ready; await lodReady; const R = world.rec, land = world.horizon, say = (s) => console.log('BAKE ' + s);
  await allLevels(R.pieces.filter((p) => p.e.obj.geometry.userData.cut).map((p) => p.e.obj.geometry), (k) => say(`simpler versions ${Math.round(k * 100)}%`));
  while (!land.thinned || lodLeft()) await sleep(200); for (const B of [land.mesh, land.treeMesh]) for (const { L, l } of B.userData.due.splice(0)) L.lods = l;

  const core = new Pack(), named = {}, name = (k, a, n) => { named[k] = core.put(a, n); }, W = world;
  // the ground, node by node (which way it slopes is not kept: World.buildTerrain works that out; nor the grass's colours, which are the ground's)
  const w = Math.round(Math.sqrt(W.heights.length)), sheet = (k, a, from, n, step) => { named[k] = core.sheet(a, w, from, n, step); };
  sheet('heights', W.heights, 1, 1, 1 / 256); sheet('coast', W.coast, 1, 1, 1 / 32); sheet('colors', W.colors, 3, 3, 1 / 8192); sheet('lies', W.lieAt, 4, 4); W.maps.forEach((m, i) => sheet('map' + i, m.filter((_, k) => k % 4 === 3), 1, 1));
  name('tall', land.tall); name('things', Float32Array.from(W.things.flatMap((b) => b || [1, 0, 0, 0, 0, 0])), 3); // (nothing built: its least is more than its most)

  // the far land
  const far = [land.mesh, land.treeMesh].map((B, i) => {
    const G = B.geometry, A = G.attributes, U = B.userData, nv = Math.max(...U.lumps.map((L) => L.v + L.n)), id = i ? land.idWood : land.id, key = new Map(); id.forEach((at, k) => { if (at >= 0) key.set(at, k); });
    named['farP' + i] = core.whole(A.position.array.subarray(0, nv * 3), 3, 1 / 64); name('farN' + i, A.normal.array.subarray(0, nv * 4), 4); name('farC' + i, A.color.array.subarray(0, nv * 4), 4); name('farI' + i, Uint32Array.from(G.index.array.subarray(0, U.free)), -1);
    return { nv, free: U.free, lumps: U.lumps.map((L) => ({ k: key.get(L.at), v: L.v, n: L.n, start: L.start, count: L.count, lods: L.lods, b: [...L.box.min.toArray(), ...L.box.max.toArray()] })) };
  });

  // what is built, and the rocks: what is known of each, and in what square it lies
  const sigs = [], sigOf = new Map(), cells = new Map(), size = [], upto = [], thing = [], lev = [], marks = [], pieces = [], num = (a) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) throw new Error('not a number'); };
  for (const { e, mat, fine, own, near, deep } of R.pieces) {
    const g = e.obj.geometry, arrays = [], attrs = []; for (const [k, a] of Object.entries(g.attributes)) { const src = a.data || a; let i = arrays.indexOf(src); if (i < 0) { i = arrays.length; arrays.push(src); num(src.array); } attrs.push([k, i, a.itemSize, a.offset || 0, !!a.normalized]); }
    const sig = { arrays: arrays.map((s) => [TYPES.findIndex((T) => s.array instanceof T), s.stride || s.itemSize, !!s.stride]), attrs }, sk = JSON.stringify(sig); if (!sigOf.has(sk)) { sigOf.set(sk, sigs.length); sigs.push(sig); }
    const s = g.boundingSphere, b = g.boundingBox, C = g.userData.cut, p = { g: sigOf.get(sk), m: mat, x: e.x, z: e.z, r: e.r, side: e.side, s: [...s.center.toArray(), s.radius], b: [...b.min.toArray(), ...b.max.toArray()] };
    if (e.maxDist) p.maxDist = e.maxDist; if (e.sx !== undefined) { p.sx = e.sx; p.sz = e.sz; } if (fine) p.fine = 1; if (own) p.own = own; if (near) p.near = near; if (deep) p.deep = 1;
    if (C) { p.n = C.upto.length; for (let i = 0; i < p.n; i++) { size.push(C.size[i]); upto.push(C.upto[i]); thing.push(C.thing[i]); } if (C.levels) p.levels = C.levels.map((l) => { for (const v of l.upto) lev.push(v); return [l.err, l.start]; }); if (C.far) { p.far = C.far.size; for (const [i, [a, n, , box]] of C.far) marks.push(i, a, n, land.mesh.userData.lumps.indexOf(box)); } }
    else p.lods = g.userData.lods;
    pieces.push(p); const k = land.at(e.sx ?? e.x, e.sz ?? e.z); if (!cells.has(k)) cells.set(k, new Pack()); const P = cells.get(k);
    arrays.forEach((src) => P.put(src.array, src.stride || src.itemSize)); P.put(g.attributes.position.count < 65536 ? Uint16Array.from(g.index.array) : g.index.array, -1); // (half the room)
  }
  name('size', Float32Array.from(size), 1); name('upto', Uint32Array.from(upto), 1); name('thing', Int32Array.from(thing), 1); name('levels', Uint32Array.from(lev), 1); name('far', Int32Array.from(marks), 4);

  // what rounds meet in the bases
  const tp = [], ti = [], shapes = R.shapes.map((s) => { // (each corner once)
    const seen = new Map(), v0 = tp.length / 3, i0 = ti.length, q = s.tri; for (let i = 0; i < q.length; i += 3) { const k = q[i] + ',' + q[i + 1] + ',' + q[i + 2]; let v = seen.get(k); if (v === undefined) { seen.set(k, (v = seen.size)); tp.push(q[i], q[i + 1], q[i + 2]); } ti.push(v); }
    return [s.call, s.i, s.surf, v0, seen.size, i0, ti.length - i0];
  }); named.triP = core.whole(tp, 3, 1 / 1024); name('triI', shapes.every((s) => s[4] < 65536) ? Uint16Array.from(ti) : Uint32Array.from(ti), -1);
  name('roomSh', R.roomSh, 4);

  const files = new Map(); files.set('core.isl', await core.file({ named, far, sigs, pieces, shapes, ways: R.ways, dice: R.dice, lit: [...R.lit] })); for (const [k, P] of cells) files.set(k + '.isl', await P.file(null));
  const map = Object.create(TacMap.prototype); map.g = { world: W, physics: W.physics }; await map.build({ at: async () => {} }); for (const [i, c] of [map.land, map.far, map.sea].entries()) files.set(`map${i}.webp`, new Uint8Array(await (await new Promise((go) => c.toBlob(go, 'image/webp', 0.86))).arrayBuffer()));
  for (const [i, t] of paint().entries()) files.set(`mine${i}.webp`, new Uint8Array(await (await new Promise((go) => t.image.toBlob(go, 'image/webp', 0.92))).arrayBuffer()));
  let sum = 0; for (const f of files.values()) sum += f.length; const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await new Blob([...files.values()]).arrayBuffer())), v = [...h.subarray(0, 6)].map((x) => x.toString(16).padStart(2, '0')).join('');
  say(`${files.size} files, ${(sum / 1048576).toFixed(1)} MB, core ${(files.get('core.isl').length / 1048576).toFixed(1)} MB; the core's largest: ${Object.entries(named).map(([k, i]) => [k, core.b[i][5]]).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, n]) => k + ' ' + (n / 1048576).toFixed(1)).join(', ')} (before gzip)`); { const zip = async (u) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()).length, L = []; for (const [k, i] of Object.entries(named)) L.push([k, await zip(core.data[i])]); say('gzipped: ' + L.sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => k + ' ' + (n / 1048576).toFixed(2)).join(', ')); }
  for (const [k, f] of files) { const r = await fetch(`/__bake/${v}/${k}`, { method: 'POST', body: f }); if (!r.ok) throw new Error('not kept: ' + k); }
  const own = {}; for (const [k, f] of files) own[k] = `${await hashOf(f)}.${f.length}`; // (what is in each, so that a device that has it need not fetch it again: keep.js)
  await fetch('/__bake/now.json', { method: 'POST', body: JSON.stringify({ format: FORMAT, v, h: own }) }); return v;
}