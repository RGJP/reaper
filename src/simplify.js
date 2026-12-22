// Works out simpler versions of a shape (see lod.js): lists of triangles over the shape's own vertices. Runs either in
// place or in a worker of its own, so that loading never waits for it.
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';

export const ready = S.ready;
// pos: three numbers a vertex; others: [array, numbers a vertex, how much a change in it counts]; joins: one number a
// vertex, and where it differs between two at the same place the join there must stay
export function simplify({ index, pos, others, joins, errs }) {
  const n = pos.length / 3, w = others.flatMap(([, k, c]) => new Array(k).fill(c)), W = w.length, att = new Float32Array(n * W), lock = new Uint8Array(n);
  let o = 0; for (const [a, k] of others) { for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) att[i * W + o + j] = a[i * k + j]; o += k; }
  if (joins.length) {
    const same = S.generatePositionRemap(pos, 3);
    for (const a of joins) for (let i = 0; i < n; i++) if (a[i] !== a[same[i]]) lock[same[i]] = 2;
    for (let i = 0; i < n; i++) if (lock[same[i]]) lock[i] = 2;
  }
  const out = []; let from = index, was = 0;
  for (const e of errs) { // each from the one before
    const [ix] = S.simplifyWithAttributes(from, pos, 3, att, W, w.map((k) => k * e), lock, 0, e - was, ['ErrorAbsolute', 'Prune', 'Permissive']);
    if (!ix.length || ix.length > from.length * 0.85) continue; // (not worth its place)
    out.push([e, ix]); from = ix; was = e;
  }
  return out;
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async ({ data }) => { await ready; const lists = simplify(data); self.postMessage({ id: data.id, lists }, lists.map((l) => l[1].buffer)); };
