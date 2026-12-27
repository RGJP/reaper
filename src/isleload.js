// Fetches a piece of the island (islebake.js) and unpacks it, in a worker: the game itself is only handed the finished arrays.
import { MeshoptDecoder as D } from 'meshoptimizer/decoder';
import { grab, written } from './keep.js';

const TYPES = [Float32Array, Uint32Array, Int32Array, Uint16Array, Int16Array, Uint8Array, Int8Array];
export async function read(url, how) {
  await D.ready; let file = await grab(url, how); if (how.first) await written(); const packed = new Response(file).body; file = null; // (the core is large: never more than one copy of it at a time)
  const all = new Uint8Array(await new Response(packed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(all.buffer).getUint32(0, true), { d, b } = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))), from = 4 + n + (4 - n % 4) % 4;
  return { d, b: b.map(([type, count, size, how, at, len]) => { // (count, of size bytes each; how: as it is, as corners, as triangles)
    const T = TYPES[type], out = new Uint8Array(count * size), src = all.subarray(from + at, from + at + len);
    if (how === 0) out.set(src); else if (how === 1) D.decodeVertexBuffer(out, count, size, src); else D.decodeIndexBuffer(out, count, size, src);
    return new T(out.buffer);
  }) };
}
// (told a few times a second how much has come, not for every piece)
let want = 0, got = 0, due = 0; const say = () => { clearTimeout(due); due = 0; if (want || got) self.postMessage({ more: [want, got] }); want = got = 0; }, tell = (w, g) => { want += w; got += g; if (!due) due = setTimeout(say, 120); };
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async ({ data: { id, url, raw, only, core } }) => {
  try {
    if (raw || only) { const bytes = await grab(url, { tell }); say(); if (only) self.postMessage({ id }); else self.postMessage({ id, bytes }, [bytes.buffer]); return; }
    const o = await read(url, { tell, first: core, tries: core ? 20 : 2 }); say(); self.postMessage({ id, ...o }, o.b.map((a) => a.buffer)); if (core) { await written(); self.postMessage({ kept: true }); }
  } catch (e) { say(); self.postMessage({ id, err: String(e && e.message || e) }); }
};
