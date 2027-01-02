// Gloved hands closed on what they hold. A hand is a set of bones with a real hand's measures; each finger is bent, joint after joint,
// until it touches the thing (a gun's own triangles, or a bar), and a padded glove is laid over the bones as a distance function.
// Guns' measures: a man's hand, 19 cm from wrist to fingertip, is 0.27 of them. Frame of a hand: d from the wrist to the knuckles,
// n out of the palm, t towards the thumb.
//   node scripts/hands.mjs OUT gun[,gun]    pictures' meshes for scripts/blender/gunview.py, from OUT/guns.json
import fs from 'node:fs';
import { G, cap, crease, ell, grad, mesh, noise, rect, smax, smin, ss } from './solids.mjs';
const { min, max, hypot, sin, cos, abs, sqrt, PI } = Math;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), turn = (v, ax, a) => { const c = cos(a), s = sin(a), q = X(ax, v), k = dot(ax, v) * (1 - c); return [v[0] * c + q[0] * s + ax[0] * k, v[1] * c + q[1] * s + ax[1] * k, v[2] * c + q[2] * s + ax[2] * k]; };

// how far a point is from a set of triangles (v: numbers by three, f: corners by three)
export function solidOf(parts, by = [0, 0, 0], far = 9) { // (only what is within `far` of `by`)
  const T = []; for (const { v, f } of parts) for (let i = 0; i < f.length; i += 3) { const p = (j) => v.slice(f[i + j] * 3, f[i + j] * 3 + 3), a = p(0), b = p(1), c = p(2), n = X(add(b, a, -1), add(c, a, -1)); if (hypot(...n) < 1e-10 || min(hypot(...add(a, by, -1)), hypot(...add(b, by, -1)), hypot(...add(c, by, -1))) > far) continue; const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; T.push({ a, b, c, m, r: max(hypot(...add(a, m, -1)), hypot(...add(b, m, -1)), hypot(...add(c, m, -1))) }); }
  const near = (p, t) => { // (Ericson's nearest point of a triangle)
    const ab = add(t.b, t.a, -1), ac = add(t.c, t.a, -1), ap = add(p, t.a, -1), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return t.a; const bp = add(p, t.b, -1), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return t.b;
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(t.a, ab, d1 / (d1 - d3)); const cp = add(p, t.c, -1), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return t.c; const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(t.a, ac, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(t.b, add(t.c, t.b, -1), (d4 - d3) / (d4 - d3 + d5 - d6)); const q = 1 / (va + vb + vc); return add(add(t.a, ab, vb * q), ac, vc * q); };
  const far0 = (x, y, z) => { let d = 0.3; for (const t of T) { const [a, b, c] = t.m; if (hypot(a - x, b - y, c - z) - t.r > d) continue; d = min(d, hypot(...add(near([x, y, z], t), [x, y, z], -1))); } return d; };
  if (far > 1) return far0; // else worked out once at the corners of a fine grid, as they are needed, and read between them
  const H = 0.003, N = 2 * Math.ceil(0.3 / H), A = new Float32Array(N ** 3).fill(-1), at = (i, j, k) => { const q = i + N * (j + N * k); return A[q] < 0 ? (A[q] = far0(by[0] + (i - N / 2) * H, by[1] + (j - N / 2) * H, by[2] + (k - N / 2) * H)) : A[q]; };
  return (x, y, z) => { const u = (x - by[0]) / H + N / 2, v = (y - by[1]) / H + N / 2, w = (z - by[2]) / H + N / 2, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w); if (i < 0 || j < 0 || k < 0 || i > N - 2 || j > N - 2 || k > N - 2) return far0(x, y, z); const a = u - i, b = v - j, c = w - k; let d = 0; for (let n = 0; n < 8; n++) d += at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2)) * (n & 1 ? a : 1 - a) * (n & 2 ? b : 1 - b) * (n & 4 ? c : 1 - c); return d; };
}

// first to little finger: its knuckle in the hand (d, n, t), its three bones, how thick it is at each joint and at the tip
export const FINGERS = [
  { at: [0.124, -0.001, 0.045], l: [0.06, 0.036, 0.0245], r: [0.0186, 0.0174, 0.0163, 0.0148] },
  { at: [0.129, -0.005, 0.015], l: [0.066, 0.041, 0.0255], r: [0.0188, 0.0176, 0.0165, 0.015] },
  { at: [0.121, -0.003, -0.015], l: [0.061, 0.038, 0.0255], r: [0.0184, 0.0171, 0.016, 0.0146] },
  { at: [0.107, 0.003, -0.0425], l: [0.0475, 0.028, 0.0235], r: [0.017, 0.0156, 0.0146, 0.0134] },
];
const THUMB = { at: [0.034, 0.012, 0.03], l: [0.063, 0.045, 0.03], r: [0.0235, 0.0195, 0.0172, 0.0148] };
const LIMIT = [1.5, 1.85, 1.15], RATE = [1, 1.35, 0.85];

// The bones laid out. side: 1 his right hand, -1 his left. o: wrist; d, n: as above; back: where the forearm goes; seat: pushed along n
// until the palm lies on it; fingers: for each { splay, start: [..], max: [..] }; thumb: { dir, to (what it bends towards), start, max } in the hand's own frame
export function pose({ side = 1, o, d, n, back, seat = true, fingers = [], thumb = {}, reach = 0.0015 }, solid) {
  d = unit(d); n = unit(add(n, d, -dot(n, d))); const t = side > 0 ? X(d, n) : X(n, d); let W = o;
  const P = (q) => add(add(add(W, d, q[0]), n, q[1]), t, q[2]), V = (q) => add(add([d[0] * q[0], d[1] * q[0], d[2] * q[0]], n, q[1]), t, q[2]);
  const gap = (a, b, ra, rb) => { let g = 1; for (let i = 0; i <= 5; i++) { const k = i / 5, p = mix3(a, b, k); g = min(g, solid(...p) - ra - (rb - ra) * k); } return g; };
  if (seat) { // in from well clear, until the palm or the ball of the thumb is on it
    const row = () => { let g = 1; for (const f of FINGERS) g = min(g, gap(P([0.06, 0.002, f.at[2] * 0.8]), P(f.at), 0.021, f.r[0] + 0.002)); return g; };
    const o0 = W; let k = -0.09; for (; k < 0.06; k += 0.001) { W = add(o0, n, k); if (row() < -reach) break; } W = add(o0, n, k - 0.001);
  }
  const bend = (base, dir, ax, l, r, q = {}) => { // one finger: joints close together, each stopping where its bone touches
    const a = [...(q.start || [0, 0, 0])], top = q.max || LIMIT, rate = q.rate || RATE, lay = () => { const p = [base], D = [dir]; let u = dir; for (let j = 0; j < 3; j++) { u = turn(u, ax, a[j]); D.push(u); p.push(add(p[j], u, l[j])); } return { p, D }; };
    let lock = q.hold ? 3 : 0; for (let s = 0; s < 400 && lock < 3; s++) { let still = true; for (let j = lock; j < 3; j++) if (a[j] < top[j]) { a[j] += 0.008 * rate[j]; still = false; } if (still) break;
      const { p } = lay(); for (let j = 2; j >= lock; j--) if (gap(mix3(p[j], p[j + 1], j ? 0 : 0.35), p[j + 1], r[j], r[j + 1]) < -reach) { for (let i = lock; i <= j; i++) a[i] -= 0.008 * rate[i]; lock = j + 1; break; } }
    return { ...lay(), a, r, ax, l };
  };
  // a finger whose pad has to be at a point (the trigger), without going through anything on its way there
  const touch = (f, i, q) => { let best = null; const at = P(f.at), tr = (v, wide) => { const [sp, a0, a1, a2] = v; if (abs(sp) > 0.6 || a0 < -0.25 || a1 < 0 || a2 < 0 || a0 > 1.4 || a1 > 1.8 || a2 > 0.9) return; const dir = unit(add(d, t, Math.tan(sp))), b = bend(at, dir, unit(X(dir, n)), f.l, f.r.map((v) => v * 0.93), { start: [a0, a1, a2], hold: true }); let c = hypot(...add(add(mix3(b.p[2], b.p[3], 0.75), X(b.D[3], b.ax), -f.r[3] * 0.9 * (dot(X(b.D[0], b.ax), n) > 0 ? -1 : 1)), q.touch, -1)) + 0.02 * max(0, 0.8 - dot(b.D[3], q.across)); if (best && c > best.c) return; for (let j = 0; j < 3; j++) c += 2.5 * max(0, -gap(mix3(b.p[j], b.p[j + 1], j ? 0 : 0.35), b.p[j + 1], b.r[j], b.r[j + 1]) - (j ? 0.0055 : 0.002)); if (!best || c < best.c) best = { c, v, b }; };
    let R = 1; const rnd = () => { R = (R * 16807) % 2147483647; return R / 2147483647 * 2 - 1; }; for (let k = 0; k < 1500; k++) tr([rnd() * 0.4, 0.5 + rnd() * 0.7, 0.8 + rnd() * 0.8, 0.4 + rnd() * 0.4]); for (let k = 0, w = 0.25; k < 2500; k++, w *= 0.9985) tr(best.v.map((v) => v + rnd() * w)); best.b.r = f.r; best.b.off = best.c; best.b.splay = best.v[0]; return best.b; };
  const F = FINGERS.map((f, i) => { const q = fingers[i] || {}, sp = q.splay ?? [0.05, 0.01, -0.04, -0.1][i], dir = unit(add(d, t, Math.tan(sp))), ax = unit(X(dir, n)); if (q.touch) return touch(f, i, q); const b = bend(P(f.at), dir, ax, f.l, f.r, q); b.splay = sp; return b; });
  const td = unit(V(thumb.dir || [0.72, 0.3, 0.62])), to = V(thumb.to || [0.5, 0.8, -0.3]), rest = () => { // the thumb lying on something: the pad under its nail at `pad`, turned to it (`face`), the last bone along `way`, bent at its last joint
    let best = null, R = 7; const rnd = () => { R = (R * 16807) % 2147483647; return R / 2147483647 * 2 - 1; }, base = P(THUMB.at), way = unit(thumb.way), face = thumb.face;
    const tr = (v) => { const [y, p, w, a1, a2] = v; if (a1 < 0 || a1 > 1.0 || a2 < 0.18 || a2 > 1.2 || abs(y) > 1.1 || abs(p) > 1.1) return; const D = unit(add(add(td, d, y), t, p)); let ax = unit(X(D, to)); ax = turn(ax, D, w); const b = bend(base, D, ax, THUMB.l, THUMB.r, { start: [0, a1, a2], hold: true }), out = X(ax, b.D[3]);
      let c = hypot(...add(add(mix3(b.p[2], b.p[3], 0.7), out, THUMB.r[3] * 0.98), thumb.pad, -1)) + 0.012 * (1 - dot(out, face)) + 0.012 * (1 - dot(b.D[3], way)); if (best && c > best.c) return; for (let j = 0; j < 3; j++) c += 2.5 * max(0, -gap(mix3(b.p[j], b.p[j + 1], j ? 0 : 0.35), b.p[j + 1], THUMB.r[j], THUMB.r[j + 1]) - (j ? 0.002 : 0.005));
      for (const f of F.slice(0, 3)) for (let j = 1; j < 3; j++) for (let i = 0; i <= 4; i++) for (const m of [0.3, 0.65, 1]) c += 0.6 * max(0, 0.025 - hypot(...add(mix3(f.p[j], f.p[j + 1], i / 4), mix3(b.p[2], b.p[3], m), -1))); if (!best || c < best.c) best = { c, v, b, say: [hypot(...add(add(mix3(b.p[2], b.p[3], 0.7), out, THUMB.r[3] * 0.98), thumb.pad, -1)), dot(out, face), dot(b.D[3], way), ...v, ...[0, 1, 2].map((j) => gap(mix3(b.p[j], b.p[j + 1], j ? 0 : 0.35), b.p[j + 1], THUMB.r[j], THUMB.r[j + 1]))].map((v) => v.toFixed(3)).join(' ') }; };
    const all = []; for (let go = 0; go < 4; go++) { for (let k = 0; k < 700; k++) tr([rnd(), rnd(), rnd() * 3.1, 0.5 + rnd() * 0.5, 0.6 + rnd() * 0.4]); for (let k = 0, w = 0.4; k < 1100; k++, w *= 0.9965) tr(best.v.map((v) => v + rnd() * w)); all.push(best); best = null; } best = all.reduce((a, b) => (b.c < a.c ? b : a)); best.b.r = THUMB.r; best.b.off = best.c; best.b.say = best.say; return best.b; };
  const T = thumb.pad ? rest() : bend(P(THUMB.at), td, unit(X(td, to)), THUMB.l, THUMB.r, { start: [0, 0, 0], max: [0, 0.9, 1.1], ...thumb });
  return { side, W, d, n, t, P, V, F, T, back: unit(back || [-d[0], -d[1], -d[2]]) };
}

// ---------------- the glove ----------------
const segment = (a, b, ra, rb, up) => { // a finger's bone, and where a point is on it: along (0..1), to the side, above
  const e = add(b, a, -1), L2 = dot(e, e), u = unit(add(up, e, -dot(up, e) / L2)), s = unit(X(e, u)), o = { d: 0, k: 0, s: 0, u: 0, r: 0 };
  return (x, y, z) => { const p = [x - a[0], y - a[1], z - a[2]], k = min(1, max(0, dot(p, e) / L2)), q = add(p, e, -k); o.k = dot(p, e) / L2; o.s = dot(q, s); o.u = dot(q, u); o.r = ra + (rb - ra) * k; o.d = hypot(...q) - o.r; return o; };
};
// `part`: 'rest' leaves the forefinger out, 'index' is the forefinger alone (for one that moves on its own)
export function glove(h, part) {
  const { P, F, T, n, d, back, W } = h, up = (D) => unit(add(h.n, D, -dot(h.n, D)).map((v) => -v));
  // each bone's own back: turned with the finger
  const segs = F.map((f) => f.p.slice(1).map((q, j) => segment(f.p[j], q, f.r[j], f.r[j + 1], X(f.D[j + 1], f.ax).map((v) => v * (dot(X(f.D[0], f.ax), n) > 0 ? -1 : 1)))));
  const tseg = T.p.slice(1).map((q, j) => segment(T.p[j], q, T.r[j], T.r[j + 1], X(T.D[j + 1], T.ax)));
  const meta = F.map((f, i) => cap(P([0.022, 0, FINGERS[i].at[2] * 0.6]), f.p[0], 0.0225, FINGERS[i].r[0] + 0.0025));
  const ball = cap(P([0.03, 0.014, 0.018]), mix3(T.p[1], P([0.09, 0.008, 0.03]), 0.12), 0.022, 0.0185), heel = cap(P([0.028, 0.01, -0.026]), P([0.088, 0.01, -0.036]), 0.02, 0.0165);
  const web = cap(mix3(T.p[0], T.p[1], 0.72), P([0.092, 0.003, 0.036]), 0.0135, 0.0145), wrist = h.stout ? cap(P([0.026, 0.001, 0]), add(W, back, 0.03), 0.032, 0.0435) : cap(P([0.03, 0.001, 0]), add(W, back, 0.03), 0.031, 0.0345), wide = cap(P([0.03, 0.001, 0.012]), P([0.0, 0.001, 0.006]), 0.026, 0.026), wide2 = cap(P([0.03, 0.001, -0.014]), P([0.0, 0.001, -0.006]), 0.026, 0.026);
  const finger = (S, x, y, z, th) => { let f = 9; for (let j = 0; j < 3; j++) { const q = S[j](x, y, z); let e = q.d; if (e < 0.012) {
    const k = q.k, on = ss(0.08, 0.24, k) * ss(1.0, 0.84, k); // padding along its back, a seam down each side, folds under the joints
    if (j < 2 || th) e -= 0.0013 * on * ss(0.0, 0.004, 0.0115 - abs(q.s)) * ss(0, 0.004, q.u); if (j === 2) e += 0.0007 * G(k - 0.35, 0.05) * ss(0, 0.004, q.u);
    e += 0.0009 * G(q.u + 0.001, 0.0013) * ss(-0.1, 0.1, k); if (q.u < 0) e += 0.001 * G(k - 0.02, 0.07); }
    f = smin(f, e, 0.006); } return f; };
  const body = (x, y, z) => {
    let q = 9; for (const m of meta) q = smin(q, m(x, y, z), 0.016); q = smin(q, heel(x, y, z), 0.018); q = smin(q, ball(x, y, z), 0.02); q = smin(q, wide(x, y, z), 0.02); q = smin(q, wide2(x, y, z), 0.02); return smin(q, wrist(x, y, z), 0.024); };
  const all = (x, y, z) => {
    let q = body(x, y, z); if (q > 0.13) return q; let f = 9; if (part !== 'index') for (const S of part ? segs.slice(1) : segs) f = smin(f, finger(S, x, y, z), 0.0032);
    const th = finger(tseg, x, y, z, true); q = smin(q, th, 0.013); q = smin(q, web(x, y, z), 0.018); q = smin(q, f, 0.0085); return q; };
  const loc = (x, y, z) => { const p = [x - W[0], y - W[1], z - W[2]]; return [dot(p, d), dot(p, n), dot(p, h.t)]; };
  const skin = (x, y, z) => { let q = all(x, y, z); if (q > 0.02) return q; const [a, b, c] = loc(x, y, z);
    if (b < 0) { q -= 0.0016 * ss(0.003, -0.001, rect(a - 0.066, c, 0.027, 0.034, 0.012)); q += 0.0009 * G(rect(a - 0.066, c, 0.027, 0.034, 0.012) - 0.004, 0.002); } // the pad on the back
    else q += 0.0012 * crease((a - c * 0.6) / 0.013 + noise(x * 50, y * 50, z * 50) * 0.5) * G(hypot(a - 0.06, c - 0.012), 0.03); // the palm drawn into folds
    return q + 0.0011 * crease(a / 0.011 + noise(x * 45, y * 45, z * 45)) * G(a - 0.006, 0.012); };
  // hard shell over the knuckles, one hump to each, and the strap round the wrist
  const humps = F.map((f, i) => { const u = n.map((v) => -v), k = FINGERS[i].r[0], c = f.p[0], u2 = X(f.D[1], f.ax).map((v) => v * (dot(X(f.D[0], f.ax), n) > 0 ? -1 : 1)), m = unit(add(u, u2)); return cap(add(add(c, d, -0.017), u, k * 0.74), add(add(c, f.D[1], 0.013), m, k * 0.72), k * 0.93, k * 0.8); });
  const shell = (x, y, z) => { let q = 9; for (const m of humps) q = smin(q, m(x, y, z), 0.013); return q; };
  const ax = unit(add(back, d, -0.5)), c0 = add(W, ax, 0.008), strap = (x, y, z) => { const p = [x - c0[0], y - c0[1], z - c0[2]], k = dot(p, ax); return smax(all(x, y, z) - 0.0028, abs(k) - 0.0105, 0.003); };
  const tab = (x, y, z) => { const [a, b, c] = loc(x, y, z), p = [x - c0[0], y - c0[1], z - c0[2]]; return b > 0 ? 9 : smax(all(x, y, z) - 0.0046, rect(dot(p, ax), c - 0.006, 0.0085, 0.02, 0.003), 0.002); };
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const q of [...F.flatMap((f) => f.p), ...T.p, W, add(W, back, 0.04), P([0.03, 0, 0.03]), P([0.03, 0, -0.03])]) for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], q[i] - 0.045); hi[i] = max(hi[i], q[i] + 0.045); }
  if (part === 'index') return { glove: (x, y, z) => finger(segs[0], x, y, z), box: [0, 1, 2].map((i) => min(...F[0].p.map((p) => p[i])) - 0.03).concat([0, 1, 2].map((i) => max(...F[0].p.map((p) => p[i])) + 0.03)) };
  // how much of the forefinger's three bones a point goes with: [none, first, second, last]
  const goes = (x, y, z) => { const S = segs[0].map((s) => ({ ...s(x, y, z) })), a = min(...S.map((s) => s.d)); let o = 9; for (const S of segs.slice(1)) for (const s of S) o = min(o, s(x, y, z).d); for (const m of meta.slice(1)) o = min(o, m(x, y, z)); const g = ss(-0.004, 0.004, o - a) * ss(-0.12, 0.3, S[0].k), m = ss(0.82, 1.18, S[0].k) * (S[1].d < 0.02 ? 1 : 0), l = ss(0.8, 1.2, S[1].k) * m; return [1 - g, g * (1 - m), g * (m - l), g * l]; };
  return { goes, glove: skin, trim: (x, y, z) => min(shell(x, y, z), strap(x, y, z), tab(x, y, z)), box: [...lo, ...hi] };
}

// ---------------- how each gun is held ----------------
const CURL = [1, 3, 1.6], WRAP = [{ splay: 0.0, rate: CURL }, { splay: -0.03, rate: CURL }, { splay: -0.05, rate: CURL }], OVER = { dir: [0.5, 0.74, 0.5], to: [0.85, -0.45, -0.35] }, UP = { dir: [0.45, 0.45, 0.75], to: [0.6, 0.75, -0.2] };
// the right hand on a pistol grip: the forefinger straight along the receiver, or (trig: where it is) on the trigger
const right = (dy, dz, trig, pad) => ({ side: 1, o: [0.012, -0.108 + dy, 0.248 + dz], d: [0.27, -0.08, -0.95], n: [-0.95, 0, -0.27], back: [0.03, -0.55, 0.72], fingers: [trig ? { touch: trig, across: [-0.93, 0, -0.37] } : { splay: 0.46, max: [0.6, 0.14, 0.12] }, ...WRAP], thumb: { ...OVER, pad, way: [0, -0.35, -0.94], face: [1, 0, 0] } });
const under = (o, pad) => ({ side: -1, o, d: [0.8, 0.1, -0.6], n: [0.3, 0.95, 0], back: [-0.76, -0.1, 0.6], thumb: { ...UP, pad, way: [0, 0.35, -0.94], face: [1, 0, 0] } }), both = (a, b, c, d) => ({ R: right(a, b, null, d), T: right(a, b, c, d) }); // (R: finger off the trigger, T: on it)
const post = (o, pad, x = 0.15) => ({ side: -1, o, d: [x, 0.08, -Math.sqrt(1 - x * x - 0.0064)], n: [Math.sqrt(1 - x * x), 0, x], back: [-0.75, -0.1, 0.6], thumb: { dir: [0.6, 0.6, 0.45], to: [0.6, 0.7, -0.4], pad, way: [0, -0.2, -0.98], face: [-1, 0, 0] } }); // (his left round a vertical grip)
export const HOLDS = {
  ar: { ...both(0, 0, [-0.005, -0.053, 0.057], [-0.0235, -0.052, 0.126]), L: post([-0.078, -0.084, -0.15], [0.0165, -0.028, -0.268], 0.36) },
  smg: { ...both(0.031, -0.045, [-0.005, -0.023, 0.007], [-0.018, -0.022, 0.094]), L: post([-0.04, -0.09, -0.15], [0.0235, -0.02, -0.27]) },
  sniper: { ...both(-0.01, -0.012, [-0.005, -0.063, 0.044], [-0.023, -0.062, 0.112]), L: under([-0.07, -0.09, -0.3], [-0.036, -0.004, -0.436]) },
  pistol: both(-0.018, -0.038, [-0.002, -0.058, 0.004], [-0.0255, -0.065, 0.09]),
};
// a hand closed round a bar along its z axis, its wrist where the arms expect it (src/body.js WRIST); open: how far the fingers are kept from closing
export const WR = [-0.07, -0.082, 0.035], BAR = 0.855;
export const closed = (r, point) => { const h = { side: -1, o: WR.map((v) => v / BAR), d: [0.9, 0.42, -0.16], n: [-0.42, 0.9, 0], back: [-0.35, -0.9, 0.25], fingers: point ? [{ splay: 0.12, max: [0.6, 0.6, 0.4] }] : [], thumb: { dir: [0.32, 0.86, 0.42], to: [0.9, -0.3, -0.25], max: [0, 0.7, 0.7] } }; return pose(h, (x, y) => abs(hypot(x, y) - r)); };
export const inHand = (k, sx = 1) => (f) => (x, y, z) => f(x * sx / BAR, y / BAR, z / BAR) * BAR;

// round a launcher's tube, r to its surface, along z: his left as `closed`, then seen in a mirror (sculpt_soldier.mjs)
export const roundTube = (r) => pose({ side: -1, o: [-0.11, -0.13, 0.05], d: [0.93, 0.34, -0.08], n: [-0.34, 0.93, 0], back: [-0.5, -0.8, 0.3], fingers: [{ splay: 0.1 }, { splay: 0.02 }, { splay: -0.03 }, { splay: -0.08 }], thumb: { dir: [0.3, 0.8, 0.5], to: [0.9, -0.2, -0.3] } }, (x, y) => abs(hypot(x, y) - r));
// his right hand open, held up with the palm forward: the wrist at the origin, the fingers up along y and a little apart, the thumb out to the side
export const openPalm = () => { const f = (splay, a) => ({ splay, start: a, hold: true }); return pose({ side: 1, seat: false, o: [0, 0, 0], d: [0, 1, 0], n: [0, 0, -1], back: [0, -1, 0], fingers: [f(0.13, [0.1, 0.16, 0.1]), f(0.03, [0.08, 0.13, 0.08]), f(-0.08, [0.1, 0.16, 0.1]), f(-0.2, [0.14, 0.22, 0.13])], thumb: { dir: [0.66, 0.16, 0.72], to: [0.5, 0.75, -0.3], start: [0, 0.16, 0.2], hold: true } }, () => 9); };
// his right hand in a thumbs-up, in the same place: the fingers rolled right in onto the palm, each a touch looser than the last, the thumb straight up off the fist and tipped back a little at its end
export const thumbUp = () => { const f = (splay, a) => ({ splay, start: a, hold: true }); return pose({ side: 1, seat: false, o: [0, 0, 0], d: [0, 1, 0], n: [0, 0, -1], back: [0, -1, 0], fingers: [f(0.02, [1.42, 1.72, 0.92]), f(0, [1.46, 1.74, 0.94]), f(-0.02, [1.49, 1.74, 0.95]), f(-0.04, [1.5, 1.72, 0.95])], thumb: { dir: [0.3, 0.1, 0.95], to: [-0.6, -0.1, 0.2], start: [0, 0.06, 0.24], hold: true } }, () => 9); };
// his right hand round a cup or a tin (healanim.js), in the same place: the thing stands along x before his palm, r to its side, its middle at `c`
const CUP = 0.0535, CUP_AT = [0, 0.1, -(CUP + 0.028)];
export const roundCup = () => Object.assign(pose({ side: 1, seat: false, o: [0, 0, 0], d: [0, 1, 0], n: [0, 0, -1], back: [0, -1, 0], fingers: [{ splay: 0.1 }, { splay: 0.03 }, { splay: -0.04 }, { splay: -0.12 }], thumb: { dir: [-0.3, 0.9, 0.12], to: [1, 0.1, 0], max: [0, 1.3, 1.2] } }, (x, y, z) => hypot(y - CUP_AT[1], z - CUP_AT[2]) - CUP), { stout: true, grip: { c: CUP_AT, r: CUP } });
// and holding a fork as one does a pen: between the thumb and the first two fingers, its handle resting by the knuckle of the first; `c`: where he pinches it, `way`: from there along the handle
export const withFork = () => {
  const f = (splay, a) => ({ splay, start: a, hold: true }), h = { side: 1, seat: false, o: [0, 0, 0], d: [0, 1, 0], n: [0, 0, -1], back: [0, -1, 0], fingers: [f(0.03, [0.86, 0.82, 0.3]), f(0.0, [1.1, 1.05, 0.5]), f(-0.03, [1.3, 1.4, 0.75]), f(-0.05, [1.38, 1.5, 0.85])] };
  const F = pose(h, () => 9).F[0], out = unit(X(F.ax, F.D[3])), R = 0.0055, SOFT = 0.0055, at = mix3(F.p[2], F.p[3], 0.7), s = dot(out, unit(add([0, 0, -1], F.D[3], -dot([0, 0, -1], F.D[3])))) < 0 ? -1 : 1, o = out.map((v) => v * s), c = add(at, o, FINGERS[0].r[3] + R + SOFT), web = add(mix3(F.p[0], F.p[1], 0.3), [-1, 0, 0], FINGERS[0].r[0] + R + 0.007), way = unit(add(web, c, -1));
  return Object.assign(pose({ ...h, thumb: { dir: [0.5, 0.65, 0.5], to: [0.7, 0.4, -0.3], pad: add(c, o, R + SOFT), way: unit(add(F.D[3], [0, 1, 0], 0.7)), face: o.map((v) => -v) } }, () => 9), { stout: true, grip: { c, way } }); };
// and shut on a knife (src/stab.js): the handle aslant across his palm, its flats to palm and fingertips, the blade out by the thumb and leaning forward, its edge to the knuckles. c: the middle of the handle, `way`: toward the point
export const roundKnife = () => { const a = 0.32, way = [-cos(a), sin(a), 0], up = [sin(a), cos(a), 0], c = [0.002, 0.094, -0.036];
  const handle = (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], u = abs(dot(p, up)) - 0.0125, v = abs(p[2]) - 0.0015; return hypot(max(u, 0), max(v, 0)) + min(max(u, v), 0) - 0.0095; };
  return Object.assign(pose({ side: 1, seat: false, o: [0, 0, 0], d: [0, 1, 0], n: [0, 0, -1], back: [0, -1, 0], fingers: [{ splay: 0.03 }, { splay: 0.0 }, { splay: -0.03 }, { splay: -0.06 }], thumb: { dir: [0.42, 0.84, 0.34], to: [0.9, -0.2, -0.55], max: [0, 0.8, 0.8] } }, handle), { stout: true, grip: { c, way } }); };
// a gun's hands, from its shape (scripts/guns.json.gz): `hand` to sculpt, `info` for the game: the wrist, and the forefinger's bones off the trigger and on it
export function onGun(id, s, shapes) {
  const q = HOLDS[id][s], g = solidOf(shapes[id], q.o, 0.4), h = pose(q, g), info = { W: h.W, d: h.d, n: h.n }; if (s === 'R') { const t = pose(HOLDS[id].T, g); Object.assign(info, { at: h.F[0].p[0], d: h.d, n: h.n, t: h.t, l: FINGERS[0].l, off: [h.F[0].splay, ...h.F[0].a], on: [t.F[0].splay, ...t.F[0].a] }); } return { hand: h, info }; }

if (process.argv[1]?.endsWith('hands.mjs')) {
  const [OUT, ids] = process.argv.slice(2), J = JSON.parse(fs.readFileSync(OUT + '/guns.json')), out = {};
  for (const id of ids.split(',')) { const s = id.at(-1), g = id.slice(0, -1), h = g === 'bar' ? closed(0.036, s === 'R') : g === 'tube' ? roundTube(0.0675) : pose(HOLDS[g][s], solidOf(['main', 'mag', 'bolt'].map((k) => J[g][k]).filter(Boolean), HOLDS[g][s].o, 0.4)), k = glove(h), o = (out[id] = {});
    console.log(id, 'wrist', h.W.map((v) => +v.toFixed(4)), 'bends', [...h.F, h.T].map((f) => f.a.map((v) => Math.round(v * 180 / PI)).join('/')).join('  '), 'thumb ' + (h.T.off || 0).toFixed(4) + ' (' + h.T.say + ')', h.F[0].off ? 'off the trigger ' + h.F[0].off.toFixed(4) : '');
    for (const n of ['glove', 'trim']) { const m = mesh(k[n], k.box, 0.0025); o[n] = { v: [...m.pos].map((v) => +v.toFixed(5)), f: [...m.ix] }; } }
  for (const id in out) fs.writeFileSync(OUT + `/hands-${id}.json`, JSON.stringify({ [id]: out[id] }));
}
