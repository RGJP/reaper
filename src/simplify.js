// Works out simpler versions of a shape (see lod.js): lists of triangles over the shape's own vertices. Runs either in
// place or in a worker of its own, so that loading never waits for it.
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';

export const ready = S.ready;
// pos: three numbers a vertex; others: [array, numbers a vertex, how much a change in it counts]; joins: one number a
// vertex, and where it differs between two at the same place the join there must stay
// keep: which corners stay as they are in every version closer than `keepTo` (a 2: than twice that) (a face: its beard and glasses lie so close upon it that
// the least straying of either lets the skin through)
// loose: from this error on the joins may go too (seams of a picture, too far off to be seen)
export function simplify({ index, pos, others, joins, errs, keep = null, keepTo = 0, loose = Infinity }) {
  const n = pos.length / 3, w = others.flatMap(([, k, c]) => new Array(k).fill(c)), W = w.length, att = new Float32Array(n * W), lock = new Uint8Array(n);
  let o = 0; for (const [a, k] of others) { for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) att[i * W + o + j] = a[i * k + j]; o += k; }
  if (joins.length) {
    const same = S.generatePositionRemap(pos, 3);
    for (const a of joins) for (let i = 0; i < n; i++) if (a[i] !== a[same[i]]) lock[same[i]] = 2;
    for (let i = 0; i < n; i++) if (lock[same[i]]) lock[i] = 2;
  }
  const firm = (e) => (keep && e < keepTo * 2 ? lock.map((v, i) => (keep[i] && e < keepTo * keep[i] ? 1 : v)) : lock), out = []; let last = index.length;
  for (const e of errs) { // from the whole shape, or one that strays so little that next to nothing comes off its own allowance (from the one just before, far more would be kept)
    let from = index, was = 0; for (const [q, l] of out) if (q <= e * 0.3) { from = l; was = q; }
    const [ix] = S.simplifyWithAttributes(from, pos, 3, att, W, w.map((k) => k * e), e >= loose ? new Uint8Array(n) : firm(e), 0, e - was, ['ErrorAbsolute', 'Prune', 'Permissive']);
    if (!ix.length || ix.length > last * 0.85) continue; // (not worth its place)
    out.push([e, ix]); last = ix.length;
  }
  return out;
}
// A heap of many separate pieces (lod.js, heaps), one after another in its index up to each of `upto`: every piece on its own, so that
// they stay in the same order. For each error: [error, triangles, where each piece now ends]
export function simplifyPieces({ index, pos, others, joins, upto, errs }) {
  const N = upto.length, out = errs.map(() => ({ ix: [], upto: new Uint32Array(N) })), now = new Map();
  for (let i = 0; i < N; i++) {
    const a = i ? upto[i - 1] : 0, b = upto[i]; let best = index.subarray(a, b), lists = [];
    if (b - a >= FEW * 3) {
      now.clear(); const use = [], ix = new Uint32Array(b - a); for (let k = a; k < b; k++) { let q = now.get(index[k]); if (q === undefined) { now.set(index[k], (q = use.length)); use.push(index[k]); } ix[k - a] = q; }
      const pick = (A, n) => { const o = new Float32Array(use.length * n); for (let v = 0; v < use.length; v++) for (let j = 0; j < n; j++) o[v * n + j] = A[use[v] * n + j]; return o; };
      lists = simplify({ index: ix, pos: pick(pos, 3), others: others.map(([A, n, c]) => [pick(A, n), n, c]), joins: joins.map((A) => pick(A, 1)), errs: LADDER }).map(([e, l]) => [e, l.map((v) => use[v])]); const all = area(pos, best), long = reach(pos, best), least = all * (long * long > all * 4 ? 0.9 : 0.72); lists = lists.filter((l) => area(pos, l[1]) > least);
    }
    errs.forEach((e, q) => { for (const l of lists) if (l[0] <= e) best = l[1]; const o = out[q].ix; for (let k = 0; k < best.length; k++) o.push(best[k]); out[q].upto[i] = o.length; });
  }
  return out.map((o, q) => [errs[q], Uint32Array.from(o.ix), o.upto]);
}
// How much of its surface there is: of something long and thin nine tenths have to stay (a rod or a wire may not grow thinner, nor one of
// two go missing), of a lump, which is seen from its middle out, three quarters.
function reach(P, ix) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const v of ix) for (let j = 0; j < 3; j++) { const x = P[v * 3 + j]; if (x < a[j]) a[j] = x; if (x > b[j]) b[j] = x; } return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
function area(P, ix) { let s = 0; for (let k = 0; k < ix.length; k += 3) { const a = ix[k] * 3, b = ix[k + 1] * 3, c = ix[k + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2]; s += Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u); } return s / 2; }
const FEW = 16; // triangles: a piece of fewer is as simple as it gets
const LADDER = [0.003, 0.006, 0.01, 0.016, 0.025, 0.04, 0.06]; // metres (a thin pipe allowed to stray further than it is thick is gone altogether, which is no use: then the last that was there)
// A loose heap of triangles (nine numbers each) as fewer of them, nowhere further than `err` from the first
export function coarse(tri, err) {
  const n = tri.length / 3, at = S.generatePositionRemap(tri, 3), now = new Int32Array(n).fill(-1), ix = new Uint32Array(n), pos = new Float32Array(tri.length); let m = 0;
  for (let i = 0; i < n; i++) { const q = at[i]; if (now[q] < 0) { pos.set(tri.subarray(q * 3, q * 3 + 3), m * 3); now[q] = m++; } ix[i] = now[q]; } // (joined up: it leaves loose edges alone)
  const [k] = S.simplify(ix, pos.slice(0, m * 3), 3, 0, err, ['ErrorAbsolute', 'Prune']), out = new Float32Array(k.length * 3);
  for (let i = 0; i < k.length; i++) for (let j = 0; j < 3; j++) out[i * 3 + j] = pos[k[i] * 3 + j];
  return out;
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async ({ data }) => { await ready; const lists = data.upto ? simplifyPieces(data) : simplify(data); self.postMessage({ id: data.id, lists }, lists.map((l) => l[1].buffer)); };
