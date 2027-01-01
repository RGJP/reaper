// Step 5f: sleeves down to the wrist. node scripts/blender/sleeves.mjs op.bin opb.bin soldier.bin  (after armpit.mjs; all.sh and sculpt_soldier.mjs
// do it; done twice it does nothing). The shirts were sculpted with their cuffs turned up, 9 cm of bare forearm above the glove (the first-person arms and
// the old men: 4). Here the sleeve below the elbow is drawn out evenly, and the cuff slid down over the edge of the glove and drawn in round the wrist.
// The watch, which lay on that forearm, is under the sleeve now, so it is taken off; the forearm stays, thinner, to close the sleeve's mouth.
import fs from 'node:fs'; import { gunzipSync, gzipSync } from 'node:zlib';
const ss = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); }, lin = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a))), OUT = 17 * Math.PI / 180, SI = Math.sin(OUT), CO = Math.cos(OUT), SH = [0.191, 1.508, 0.01];
// t: down the arm from the shoulder (the elbow at 0.33, the wrist at 0.61). from, to: what is stretched; by: how far the cuff goes; in: how much it is drawn in
const MAN = { from: 0.24, to: 0.43, by: 0.09, in: 0.8, skin: 0.8, at: [0, -0.006] }, OLD = { from: 0.33, to: 0.49, by: 0.036, in: 0.86, skin: 0.85, at: [0, -0.007] };
// p: [t, u, z] with the middle of the cuff at c: where it goes; and n the same way
function move(p, n, c, K, skin) {
  const [t, u, z] = p, f = skin ? 0 : lin(K.from, K.to, t), slope = !skin && t > K.from && t < K.to ? 1 + K.by / (K.to - K.from) : 1, k = skin ? K.skin + (1 - K.skin) * ss(0.560, 0.575, t) : 1 - (1 - K.in) * f * f, g = skin ? 0 : f * f;
  const m = [t + K.by * f, c[0] + (u - c[0]) * k + (K.at[0] - c[0]) * g, c[1] + (z - c[1]) * k + (K.at[1] - c[1]) * g], q = [n[0] / slope, n[1] / k, n[2] / k], l = Math.hypot(...q) || 1; return [m, q.map((v) => v / l)];
}
const middle = (L) => { const lo = [9, 9], hi = [-9, -9]; for (const p of L) for (const j of [0, 1]) { lo[j] = Math.min(lo[j], p[j + 1]); hi[j] = Math.max(hi[j], p[j + 1]); } return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2]; };
const pack = (h, parts) => { let b = Buffer.from(JSON.stringify(h)); b = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(b.length); return gzipSync(Buffer.concat([l, b, ...parts.map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))]), { level: 9 }); };

function man(h, take) {
  const lens = take(Float32Array, h.lv * 3), q = take(Uint16Array, h.nv * 4), uv = take(Uint16Array, h.nv * 2), nn = take(Int8Array, h.nv * 4), si = take(Uint8Array, h.nv * 4), sw = take(Uint8Array, h.nv * 4); let ix = take(Uint16Array, h.ni); const li = take(Uint16Array, h.li);
  // pieces: corners at the same spot are one point
  const at = new Map(), id = new Int32Array(h.nv), up = [], find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }; for (let i = 0; i < h.nv; i++) { const k = [0, 1, 2].map((j) => q[i * 4 + j] >> 2).join(); let u = at.get(k); if (u === undefined) { u = up.length; at.set(k, u); up.push(u); } id[i] = u; }
  for (let t = 0; t < h.ni; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => id[ix[t + k]]); up[find(a)] = find(b); up[find(b)] = find(c); }
  const P = new Float64Array(h.nv * 3); for (let i = 0; i < h.nv * 3; i++) { const v = Math.floor(i / 3), j = i % 3; P[i] = h.lo[j] + q[v * 4 + j] * h.size / 65535; }
  const arm = (i) => { const o = P[i * 3] < 0 ? -1 : 1, X = P[i * 3] * o - SH[0], Y = P[i * 3 + 1] - SH[1]; return [X * SI - Y * CO, X * CO + Y * SI, P[i * 3 + 2] - SH[2]]; };
  const el = (i) => { let s = 0; for (let j = 0; j < 4; j++) if ([3, 4, 6, 7].includes(si[i * 4 + j])) s += sw[i * 4 + j]; return s; }, sets = new Map(); // (what hangs on the arms, piece by piece and side by side)
  for (let i = 0; i < h.nv; i++) { if (el(i) < 100) continue; const a = arm(i); if (a[0] < MAN.from) continue; const c = find(id[i]), k = c * 2 + (P[i * 3] > 0 ? 1 : 0); if (!sets.has(k)) sets.set(k, { c, l: [], i: [], top: 9, low: 0 }); const s = sets.get(k); s.l.push(a); s.i.push(i); s.top = Math.min(s.top, a[0]); s.low = Math.max(s.low, a[0]); }
  const all = [...sets.values()], cuffs = all.filter((s) => s.top > 0.42 && s.top < 0.45 && s.low > 0.49 && s.low < 0.52), watch = new Set(all.filter((s) => s.top > 0.50 && s.low < 0.57).map((s) => s.c)), fore = new Set(all.filter((s) => s.top > 0.42 && s.low > 0.56).map((s) => s.c)); if (cuffs.length !== 2) return null;
  for (const s of all) {
    const skin = fore.has(s.c), cuff = cuffs.includes(s); if (watch.has(s.c)) continue; const right = P[s.i[0] * 3] > 0, K = cuffs.find((c) => (P[c.i[0] * 3] > 0) === right), c = skin ? middle(s.l.filter((a) => a[0] > 0.45 && a[0] < 0.56)) : middle(K.l), o = right ? 1 : -1;
    s.i.forEach((i, n) => {
      const N = [nn[i * 4] * o, nn[i * 4 + 1], nn[i * 4 + 2]], [m, r] = move(s.l[n], [N[0] * SI - N[1] * CO, N[0] * CO + N[1] * SI, N[2]], c, MAN, skin), X = m[0] * SI + m[1] * CO, Y = -m[0] * CO + m[1] * SI; P[i * 3] = o * (X + SH[0]); P[i * 3 + 1] = Y + SH[1]; P[i * 3 + 2] = m[2] + SH[2];
      nn[i * 4] = Math.round(127 * o * (r[0] * SI + r[1] * CO)); nn[i * 4 + 1] = Math.round(127 * (-r[0] * CO + r[1] * SI)); nn[i * 4 + 2] = Math.round(127 * r[2]);
      if (skin) return; const e = cuff ? 1 : ss(0.265, 0.395, m[0]), sh = o > 0 ? 6 : 3, all = [sh, sh + 1].map((b) => [0, 1, 2, 3].filter((j) => si[i * 4 + j] === b && sw[i * 4 + j])), sum = all.flat().reduce((t, j) => t + sw[i * 4 + j], 0); // (what has gone past the elbow bends with the forearm)
      const slot = all.flat(); if (slot.length < 2) { if (slot.length && e > 0.99) si[i * 4 + slot[0]] = sh + 1; return; } const w = Math.round(sum * e); si[i * 4 + slot[0]] = sh; sw[i * 4 + slot[0]] = sum - w; si[i * 4 + slot[1]] = sh + 1; sw[i * 4 + slot[1]] = w;
    });
  }
  const keep = [], ends = []; for (let k = 0, a = 0; k < 4; a = h.ends[k++]) { for (let t = a; t < h.ends[k]; t += 3) if (!watch.has(find(id[ix[t]]))) keep.push(ix[t], ix[t + 1], ix[t + 2]); ends.push(keep.length); }
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); } const size = Math.max(...hi.map((v, j) => v - lo[j])); for (let i = 0; i < h.nv; i++) for (let j = 0; j < 3; j++) q[i * 4 + j] = Math.round((P[i * 3 + j] - lo[j]) / size * 65535);
  ix = Uint16Array.from(keep); console.log('watch:', (h.ni - keep.length) / 3, 'triangles fewer'); return pack({ ...h, ni: keep.length, ends, lo, size }, [lens, q, uv, nn, si, sw, ix, li]);
}
function old(h, take, b) { // (the parts of the men from sculpt_soldier.mjs: arms straight down at x 0.215, the wrist at y 0.935)
  const q = take(Uint16Array, h.nv * 4), nn = take(Int8Array, h.nv * 4), T = 1.545, at = (v, j) => h.lo[j] + q[v * 4 + j] * h.size / 65535; let did = 0;
  for (const name of ['sleeveR', 'sleeveL', 'viewSleeve', 'foreR', 'foreL', 'viewFore', 'cuffR', 'cuffL', 'viewCuff']) {
    const p = h.parts.find((a) => a.name === name), skin = /ore/.test(name), I = Array.from({ length: p.n }, (_, i) => p.v + i).filter((v) => T - at(v, 1) > OLD.from), A = I.map((v) => [T - at(v, 1), Math.abs(at(v, 0)) - 0.215, at(v, 2)]), c = middle(A.filter((a) => a[0] > 0.5 && a[0] < 0.57));
    if (skin ? Math.max(...A.map((a) => Math.hypot(a[1], a[2]))) < 0.046 : Math.max(...A.map((a) => a[0])) > (/uff/.test(name) ? 0.588 : 0.577)) continue; did++; // (let down before)
    I.forEach((v, i) => { const o = at(v, 0) < 0 ? -1 : 1, [m, r] = move(A[i], [-nn[v * 4 + 1], nn[v * 4] * o, nn[v * 4 + 2]], c, OLD, skin); [o * (m[1] + 0.215), T - m[0], m[2]].forEach((x, j) => { q[v * 4 + j] = Math.round((x - h.lo[j]) / h.size * 65535); }); nn[v * 4] = Math.round(127 * o * r[1]); nn[v * 4 + 1] = Math.round(-127 * r[0]); nn[v * 4 + 2] = Math.round(127 * r[2]); });
  }
  return did ? pack(h, [q, nn, new Uint8Array(b, take.at())]) : null;
}
for (const file of process.argv.slice(2)) {
  const raw = gunzipSync(fs.readFileSync(file)), b = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), L = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L)));
  let o = 4 + L; const take = (T, n) => { const a = new T(b, o, n); o += a.byteLength; return a; }; take.at = () => o; const out = h.parts ? old(h, take, b) : man(h, take); if (out) fs.writeFileSync(file, out); console.log(file, out ? 'sleeves let down to the wrist' : 'has them already');
}
