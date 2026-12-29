// How a charge opens what it cannot carry off (wreckage.js): a hole with a ragged edge, never a neat square. Its outline goes out from the
// middle like the points of a star, no two alike; round it the paint is burnt. What the edge is like depends on what broke: concrete shows its
// thickness, crumbled, with bent bars standing out of it; sheet steel is torn into flaps curled away from the blast; planks end in splinters.
// What is too thick to go through gets a crater in its face, and a hollow thing a black one, with no telling what is behind it.
// A piece comes as rows: everything known of each corner of its triangles (Wreckage.corners).
import { FINE, SURF } from './surfdata.js';

export const SPOKES = 22;
const KIND = { corrugated: 'metal', paint: 'metal', tread: 'metal', chipped: 'metal', enamel: 'metal', planks: 'wood', bark: 'wood', table: 'wood', grass: 'soil', litter: 'soil', soil: 'soil', sand: 'soil', snow: 'soil' }, MADE = [null, ...[...SURF, ...FINE].map((s) => KIND[s.name] || 'stone'), 'metal'];
const noise = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// How far the hole goes each way: [across, up] from its middle, all the way round. drop: how far down the floor is, if it is to reach that
// (to be walked through); even: rounder, as a plate is dished in
export function outline(seed, r, drop = null, even = false) {
  const out = []; for (let k = 0; k < SPOKES; k++) {
    const a = (k + (noise(seed + k * 5.3) - 0.5) * (even ? 0.3 : 0.7)) / SPOKES * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), long = noise(seed + k * 3.1 + 11); let d = r * (0.66 + 0.3 * noise(seed + k * 7.3)) * (long > 0.74 ? 1.24 : long < 0.2 ? 0.84 : 1); if (even) d = r * (0.84 + 0.1 * noise(seed + k * 7.3));
    if (drop !== null && s < -0.2) { const need = (drop + 0.03) / -s, wide = Math.abs(c) * need, side = r * (0.74 + 0.1 * noise(seed + k)); d = wide < side ? need : side / Math.abs(c); }
    out.push([c * d, s * d]);
  }
  return out;
}
// from where to where it goes at that height
export function span(L, v) { let a = 1e9, b = -1e9; for (let k = 0; k < L.length; k++) { const P = L[k], Q = L[(k + 1) % L.length]; if (P[1] > v === Q[1] > v) continue; const u = P[0] + (Q[0] - P[0]) * (v - P[1]) / (Q[1] - P[1]); a = Math.min(a, u); b = Math.max(b, u); } return a < b ? [a, b] : null; }
export const height = (L) => [Math.min(...L.map((q) => q[1])), Math.max(...L.map((q) => q[1]))];

// the axes of a hole in a face that looks along n: across it, and up it
export function frame(n) { if (Math.abs(n[1]) > 0.92) return { n, u: [1, 0, 0], v: [0, 0, 1], lying: true }; const u = unit(cross([0, 1, 0], n)); return { n, u, v: unit(cross(n, u)), lying: false }; }

// The triangle of the piece nearest to p, and which way its surface looks there, towards p
export function nearest(S, p) {
  const o = S.pos.position, P = [p.x, p.y, p.z]; let best = null, bd = 1e9; const tri = [];
  for (let t = 0; t < S.rows.length; t += 3) {
    const [A, B, C] = [0, 1, 2].map((k) => [S.rows[t + k][o], S.rows[t + k][o + 1], S.rows[t + k][o + 2]]), n = cross([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [C[0] - A[0], C[1] - A[1], C[2] - A[2]]), area = Math.hypot(...n); if (area < 1e-8) continue;
    const q = onTriangle(P, A, B, C), d = Math.hypot(q[0] - P[0], q[1] - P[1], q[2] - P[2]), N = [n[0] / area, n[1] / area, n[2] / area]; tri.push([q, d, N, area]);
    const faces = dot(N, [P[0] - q[0], P[1] - q[1], P[2] - q[2]]) > -1e-4 ? 0 : 0.02; if (d + faces < bd) { bd = d + faces; best = { c: q, d, n: N }; } // (of two that meet there, the one that looks at it)
  }
  if (!best) return null; const m = [0, 0, 0]; for (const [q, , N, area] of tri) if (Math.hypot(q[0] - best.c[0], q[1] - best.c[1], q[2] - best.c[2]) < 0.55 && dot(N, best.n) > 0.55) for (let k = 0; k < 3; k++) m[k] += N[k] * Math.min(area, 1);
  let n = unit(m); if (!Number.isFinite(n[0]) || Math.hypot(...m) < 1e-6) n = best.n; best.back = dot(n, [P[0] - best.c[0], P[1] - best.c[1], P[2] - best.c[2]]) < -1e-3; if (best.back) n = n.map((x) => -x); best.n = n; return best;
}
function onTriangle(P, A, B, C) {
  const ab = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], ac = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], ap = [P[0] - A[0], P[1] - A[1], P[2] - A[2]], d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return A;
  const bp = [P[0] - B[0], P[1] - B[1], P[2] - B[2]], d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return B; const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); return A.map((x, k) => x + ab[k] * t); }
  const cp = [P[0] - C[0], P[1] - C[1], P[2] - C[2]], d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return C; const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); return A.map((x, k) => x + ac[k] * t); }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + d5 - d6); return B.map((x, k) => x + (C[k] - x) * t); }
  const q = 1 / (va + vb + vc), v = vb * q, w = vc * q; return A.map((x, k) => x + ab[k] * v + ac[k] * w);
}
const split = (poly, f) => { const keep = [], go = [], seam = []; for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], x = f(A), y = f(B); (x > 0 ? keep : go).push(A); if (x > 0 !== y > 0) { const m = x / (x - y), M = A.map((q, n) => q + (B[n] - q) * m); keep.push(M); go.push(M); seam.push(M); } } return [keep, go, seam]; };

// what it is made of, by the scan on its first corner
export function madeOf(S, thick) { const l = S.pos.lay, m = (l !== undefined && MADE[Math.round(S.rows[0][l])]) || 'stone'; return m === 'stone' && thick !== undefined && thick < 0.09 ? 'metal' : m; } // (painted grey, but as thin as that)

// Cuts a hole of outline L about the middle c into the piece. deep: how far to either side of c it cuts; crater: only into the face, so deep, and closed behind.
// thick: how thick the piece is known to be (a wall). sheet: it is a single skin, with room behind it.
// dish: only bent in and burnt, not torn (what keeps the sea out). Returns the rows of what is left, with all that hangs on the edge, or null if it is not touched.
export function tear(S, c, F, L, { deep = 1e9, crater = 0, thick = 0, plain = false, sheet = false, dish = false, seed = 0 } = {}) {
  const { n, u, v } = F, o = S.pos.position, nrm = S.pos.normal, col = S.pos.color, out = [], seams = [], far = Math.max(...L.map((q) => Math.hypot(...q))) * 1.5, K = L.length, W = S.width;
  const rel = (r) => [r[o] - c[0], r[o + 1] - c[1], r[o + 2] - c[2]], U = (r) => (r[o] - c[0]) * u[0] + (r[o + 1] - c[1]) * u[1] + (r[o + 2] - c[2]) * u[2], V = (r) => (r[o] - c[0]) * v[0] + (r[o + 1] - c[1]) * v[1] + (r[o + 2] - c[2]) * v[2], D = (r) => (r[o] - c[0]) * n[0] + (r[o + 1] - c[1]) * n[1] + (r[o + 2] - c[2]) * n[2];
  let cut = 0, front = 0, back = 0, wf = 0, wb = 0; const fan = (q) => { for (let k = 1; k < q.length - 1; k++) out.push(q[0], q[k], q[k + 1]); };
  const area = (q) => { let s = 0; for (let k = 1; k < q.length - 1; k++) s += Math.hypot(...cross([q[k][o] - q[0][o], q[k][o + 1] - q[0][o + 1], q[k][o + 2] - q[0][o + 2]], [q[k + 1][o] - q[0][o], q[k + 1][o + 1] - q[0][o + 1], q[k + 1][o + 2] - q[0][o + 2]])) / 2; return s; };
  for (let t = 0; t < S.rows.length; t += 3) {
    const tri = [S.rows[t], S.rows[t + 1], S.rows[t + 2]], us = tri.map(U), vs = tri.map(V), ds = tri.map(D);
    if (Math.min(...us) > far || Math.max(...us) < -far || Math.min(...vs) > far || Math.max(...vs) < -far || Math.min(...ds) > deep || Math.max(...ds) < -deep) { out.push(...tri); continue; }
    const g = unit(cross([tri[1][o] - tri[0][o], tri[1][o + 1] - tri[0][o + 1], tri[1][o + 2] - tri[0][o + 2]], [tri[2][o] - tri[0][o], tri[2][o + 1] - tri[0][o + 1], tri[2][o + 2] - tri[0][o + 2]])), look = dot(g, n);
    if (crater && look < 0.2) { out.push(...tri); continue; }
    let poly = tri; const aside = []; if (deep < 1e8) for (const s of [-1, 1]) { const [beyond, within] = split(poly, (r) => D(r) * s - deep); if (beyond.length > 2) aside.push(beyond); poly = within; if (poly.length < 3) break; }
    if (poly.length < 3) { out.push(...tri); continue; }
    const kept = []; let touched = false;
    for (let k = 0; k < K; k++) { // (a slice of the star at a time)
      const A = L[k], B = L[(k + 1) % K]; let q = split(poly, (r) => V(r) * A[0] - U(r) * A[1])[0]; if (q.length < 3) continue; q = split(q, (r) => U(r) * B[1] - V(r) * B[0])[0]; if (q.length < 3) continue;
      const line = (f) => (r) => (U(r) - A[0] * f) * (B[1] - A[1]) * 1 - (V(r) - A[1] * f) * (B[0] - A[0]); // (above nought beyond the line from A to B)
      const [beyond, near] = split(q, line(1.42)); if (beyond.length > 2) kept.push(beyond); if (near.length < 3) continue; touched = true;
      const [ring, go, seam] = split(near, line(1)); const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, wide = Math.abs(A[0] * B[1] - A[1] * B[0]) / len * 0.42;
      if (ring.length > 2) { if (col === undefined) kept.push(ring); else { const f = line(1); kept.push(ring.map((r) => { const e = Math.min(1, Math.max(0, f(r) / len / wide)), m = look > 0.2 || !thick ? 0.3 + 0.7 * e : 0.55 + 0.45 * e, w = r.slice(); for (let i = 0; i < 3; i++) w[col + i] *= m; return w; })); } }
      if (go.length > 2) { const a = area(go); cut += a; const w = go.reduce((s, r) => s + D(r), 0) / go.length; if (look > 0.2) { front += a; wf += a * w; } else if (look < -0.2) { back += a; wb += a * w; } if (seam.length === 2 && Math.hypot(...[0, 1, 2].map((i) => seam[0][o + i] - seam[1][o + i])) > 0.004) seams.push({ k, seam, look }); }
    }
    if (!touched) { out.push(...tri); continue; } for (const q of aside) fan(q); for (const q of kept) fan(q);
  }
  if (cut < 0.004) return null; out.cut = cut; if (plain || nrm === undefined) return out;

  // ---- its edge ----
  const through = !crater && front > 0.01 && back > front * 0.3, th = thick || (through ? Math.abs(wf / front - wb / back) : 0), made = (out.made = madeOf(S, sheet ? 0.03 : th || undefined)), side = front >= back ? 1 : -1, edge = seams.filter((q) => q.look * side > 0.2);
  const at = (r, d, inn) => [0, 1, 2].map((i) => r[o + i] + n[i] * d + (inn ? (c[i] + n[i] * D(r) - r[o + i]) * inn : 0));
  const put = (r, q, N, shade) => { const w = r.slice(); for (let i = 0; i < 3; i++) { w[o + i] = q[i]; w[nrm + i] = N[i]; if (col !== undefined) w[col + i] = Array.isArray(shade) ? shade[i] : r[col + i] / 0.3 * shade; } return w; }; // (r has been burnt already)
  const face = (r, a, b, d, shade, to = null) => { let N = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]); if (Math.hypot(...N) < 1e-9) return; N = unit(N); if (to && dot(N, to) < 0) { N = N.map((x) => -x); [b, d] = [d, b]; } out.push(put(r, a, N, shade), put(r, b, N, shade), put(r, d, N, shade)); };
  const both = (r, a, b, d, shade, under = shade) => { face(r, a, b, d, shade); face(r, a, d, b, under); };
  const burnt = (r) => { if (col === undefined) return r; const w = r.slice(); for (let i = 0; i < 3; i++) w[col + i] *= 0.3; return w; }; for (const q of edge) q.seam = q.seam.map(burnt); // (as the ring's inner edge is)
  if (through && th > 0.03) { // its thickness, crumbled
    const rough = th > 0.11 && made !== 'metal'; for (const { k, seam: [A, B] } of edge) {
      const a0 = at(A, 0), b0 = at(B, 0), a2 = at(A, -th * side), b2 = at(B, -th * side), mid = [0, 1, 2].map((i) => c[i] - (a0[i] + b0[i]) / 2), to = [0, 1, 2].map((i) => mid[i] - n[i] * dot(mid, n)), sh = made === 'stone' ? 0.62 : made === 'wood' ? 0.5 : 0.3;
      if (!rough) { face(A, a0, b0, a2, sh, to); face(B, b0, b2, a2, sh, to); continue; }
      const inn = (r, m) => 0.03 + 0.1 * noise(seed + Math.round((r[o] + r[o + 2]) * 9) * 1.7 + Math.round(r[o + 1] * 9) + m), a1 = at(A, -th * side * 0.45, inn(A, k)), b1 = at(B, -th * side * 0.45, inn(B, k)); // (a ridge along the middle of it)
      face(A, a0, b0, a1, sh, to); face(B, b0, b1, a1, sh * 0.9, to); face(A, a1, b1, a2, sh * 0.7, to); face(B, b1, b2, a2, sh * 0.6, to);
    }
    if (made === 'stone' && th > 0.14) for (const { k, seam: [A, B] } of edge) { // bars
      if (noise(seed + k * 9.1) > 0.36) continue; const m = [0, 1, 2].map((i) => (A[o + i] + B[o + i]) / 2 - n[i] * side * th * (0.3 + 0.4 * noise(seed + k))), d = unit([0, 1, 2].map((i) => c[i] - m[i] + n[i] * dot([m[0] - c[0], m[1] - c[1], m[2] - c[2]], n))), len = 0.14 + 0.32 * noise(seed + k * 2.3), sag = [0, 1, 2].map((i) => n[i] * (noise(seed + k * 4.4) - 0.5) * 0.9 + (i === 1 ? -0.35 : 0)), e1 = m.map((x, i) => x + d[i] * len * 0.55 - d[i] * 0.08), e2 = e1.map((x, i) => x + (d[i] * 0.6 + sag[i]) * len * 0.6), s0 = m.map((x, i) => x - d[i] * 0.08);
      for (const [p0, p1] of [[s0, e1], [e1, e2]]) { const dir = unit([0, 1, 2].map((i) => p1[i] - p0[i])), x = unit(cross(dir, Math.abs(dir[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), y = cross(dir, x), q = [[1, 0], [-0.5, 0.87], [-0.5, -0.87]].map(([f, g]) => [0, 1, 2].map((i) => (x[i] * f + y[i] * g) * 0.009)); for (let i = 0; i < 3; i++) { const a = q[i], b = q[(i + 1) % 3], N = [0, 1, 2].map((j) => a[j] + b[j]), P = (w, z) => w.map((t, j) => t + z[j]); face(A, P(p0, a), P(p0, b), P(p1, a), [0.05, 0.026, 0.016], N); face(A, P(p0, b), P(p1, b), P(p1, a), [0.05, 0.026, 0.016], N); } }
    }
  }
  if (!through && !sheet) { // closed off behind: a crater in what is solid, a black hollow in what is not
    const d = crater || 0.42, hollow = made === 'metal' || made === 'wood', a = hollow ? (dish ? 0.27 : 0.16) : 0.5, b = hollow ? (dish ? 0.14 : 0.05) : 0.34; if (front >= back) {
      const deepest = [0, 1, 2].map((i) => c[i] - n[i] * d), I = (r) => { const e = rel(r), w = dot(e, n), q = 0.5 + 0.2 * noise(seed + Math.round(e[0] * 7) + Math.round(e[1] * 7) * 1.3 + Math.round(e[2] * 7) * 1.9); return [0, 1, 2].map((i) => c[i] + (e[i] - n[i] * w) * q + n[i] * (w - d * (0.62 + 0.3 * q))); };
      for (const { seam: [A, B] } of edge) { const a0 = at(A, 0), b0 = at(B, 0), a1 = I(A), b1 = I(B); face(A, a0, b0, a1, a, n); face(B, b0, b1, a1, a * 0.85, n); face(A, a1, b1, deepest, b, n); }
    }
  }
  if (made === 'metal' && !dish && (!through || th < 0.35)) { // sheet, torn into flaps that curl the way the blast went
    const by = new Map(); for (const q of edge) { const e = by.get(q.k); if (!e) by.set(q.k, [...q.seam]); else e.push(...q.seam); }
    for (const [k, list] of by) {
      let A = list[0], B = list[1], w = 0; for (const x of list) for (const y of list) { const l = Math.hypot(x[o] - y[o], x[o + 1] - y[o + 1], x[o + 2] - y[o + 2]); if (l > w) { w = l; A = x; B = y; } } if (w < 0.07 || noise(seed + k * 6.7) < 0.22) continue;
      const back2 = through ? -th * side : 0, a = at(A, back2), b = at(B, back2), m = [0, 1, 2].map((i) => (a[i] + b[i]) / 2), e = [m[0] - c[0], m[1] - c[1], m[2] - c[2]], h = dot(e, n), inn = unit([0, 1, 2].map((i) => n[i] * h - e[i])), len = Math.min(0.62, 0.16 + 0.42 * noise(seed + k * 8.9)) * Math.min(1.25, 0.55 + w), bend = 0.45 + 0.75 * noise(seed + k * 1.9), dir = -side, slip = (noise(seed + k * 2.9) - 0.5) * 0.5, al = unit([0, 1, 2].map((i) => b[i] - a[i]));
      const P = (x, f, g) => x.map((t, i) => t + inn[i] * len * f + n[i] * dir * len * g), nar = (x, y, f) => x.map((t, i) => t + (y[i] - t) * f), a1 = P(nar(a, b, 0.12), 0.42 * Math.cos(bend * 0.5), 0.42 * Math.sin(bend * 0.6)), b1 = P(nar(b, a, 0.12), 0.42 * Math.cos(bend * 0.5), 0.42 * Math.sin(bend * 0.6)), tip = P(m, 0.5 * Math.cos(bend * 1.6), 0.95 * Math.sin(Math.min(1.5, bend * 1.5))).map((t, i) => t + al[i] * w * slip);
      both(A, a, b, a1, 0.42, 0.3); both(B, b, b1, a1, 0.42, 0.3); both(A, a1, b1, tip, 0.34, 0.24);
    }
  }
  if (made === 'wood' && through) for (const { k, seam: [A, B] } of edge) { // splinters, along the grain of it: in the plane of the plank
    const a = at(A, 0), b = at(B, 0), w = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), m = Math.min(5, Math.ceil(w / 0.09)); for (let i = 0; i < m; i++) { const x = nar2(a, b, i / m), y = nar2(a, b, (i + 0.8) / m), e = [0, 1, 2].map((q) => c[q] - (x[q] + y[q]) / 2), h = dot(e, n), inn = unit(e.map((q, j) => q - n[j] * h)), len = 0.05 + 0.3 * noise(seed + k * 3.7 + i * 1.3) ** 2, tip = [0, 1, 2].map((q) => (x[q] + y[q]) / 2 + inn[q] * len - n[q] * side * th * noise(seed + i + k)), x2 = x.map((t, q) => t - n[q] * side * th * 0.8); both(A, x, y, tip, 0.75); both(A, x2, y, tip, 0.5); }
  }
  return out;
}
const nar2 = (x, y, f) => x.map((t, i) => t + (y[i] - t) * f);
