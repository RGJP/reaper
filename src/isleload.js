// Fetches a piece of the island (islebake.js) and unpacks it, in a worker: the game itself is only handed the finished arrays.
import { MeshoptDecoder as D } from 'meshoptimizer/decoder';

const TYPES = [Float32Array, Uint32Array, Int32Array, Uint16Array, Int16Array, Uint8Array, Int8Array];
export async function read(url) {
  await D.ready; const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url);
  const all = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(all.buffer).getUint32(0, true), { d, b } = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))), from = 4 + n + (4 - n % 4) % 4;
  return { d, b: b.map(([type, count, size, how, at, len]) => { // (count, of size bytes each; how: as it is, as corners, as triangles)
    const T = TYPES[type], out = new Uint8Array(count * size), src = all.subarray(from + at, from + at + len);
    if (how === 0) out.set(src); else if (how === 1) D.decodeVertexBuffer(out, count, size, src); else D.decodeIndexBuffer(out, count, size, src);
    return new T(out.buffer);
  }) };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async ({ data: { id, url } }) => {
  try { const o = await read(url); self.postMessage({ id, ...o }, o.b.map((a) => a.buffer)); } catch (e) { self.postMessage({ id, err: String(e && e.message || e) }); }
};