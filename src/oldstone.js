// Old masonry, stone by stone: squared blocks in courses, walls of field stone, arches, columns, paving. Every stone is a six-sided lump with worn edges:
// four points to a face, and the faces run over into each other with rounded shading, so an edge looks worn for no more than two flat strips.
// Everything is gathered in a Pile and handed to the world as one piece (world.js part). No dice but its own.
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { LAY } from './surface.js';

const stone = (color, lay) => { const m = new THREE.MeshLambertMaterial({ color }); m.userData.lay = LAY[lay]; return m; };
export const MAT = { ashlar: stone('#fbdca4', 'rock'), rubble: stone('#ecd2a2', 'rock'), smooth: stone('#dcc9a4', 'plaster'), slab: stone('#d6bf95', 'rock'), brick: stone('#a5714f', 'plaster'), earth: stone('#a08358', 'soil') };
// the eight corners: bit 0 x, bit 1 y, bit 2 z. Faces: -x +x -y +y -z +z, each anticlockwise from outside
const FACE = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];
const EDGE = []; for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) { const both = FACE[a].filter((c) => FACE[b].includes(c)); if (both.length === 2) EDGE.push([a, b, ...both]); }
export const SIDES = { l: 1, r: 2, b: 4, t: 8, n: 16, s: 32 }; // west, east, below, top, north, south: which faces of a stone show
const ONE = [1, 2, 4, 8, 16, 32], ALL = 63, UNDER = ALL & ~4;

export class Pile {
  constructor(seed = 1) { this.r = mulberry32(seed); this.pos = []; this.nor = []; this.tint = []; this.ix = []; }
  rnd(a = 0, b = 1) { return a + (b - a) * this.r(); }
  // one stone from its eight corners. show: the faces that are seen; edge: how far its edges are worn back; c: its shade (three numbers)
  hexa(C, c = [0.8, 0.8, 0.8], show = UNDER, edge = 0.03) {
    const { pos, nor, tint, ix } = this, at = [], N = []; let mx = 0, my = 0, mz = 0; for (const p of C) { mx += p[0] / 8; my += p[1] / 8; mz += p[2] / 8; }
    for (let f = 0; f < 6; f++) { const [a, b, , d] = FACE[f].map((i) => C[i]), q = C[FACE[f][2]], u = [q[0] - a[0], q[1] - a[1], q[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; N.push(n.map((w) => w / l)); }
    const one = ONE.indexOf(show); if (one >= 0) { // (one face in a wall: that, and its edges falling away into the joint)
      const L = FACE[one], n = N[one], o = pos.length / 3; for (const back of [0, 1]) for (let k = 0; k < 4; k++) { const p = C[L[k]], a = C[L[(k + 1) % 4]], b = C[L[(k + 3) % 4]], da = Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]) || 1, db = Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) || 1, e = back ? -0.006 : edge, ea = Math.min(e / da, 0.3), eb = Math.min(e / db, 0.3), w = (back ? 0.42 : 1) * (0.94 + 0.12 * this.r()), q = [0, 1, 2].map((i) => p[i] + (a[i] - p[i]) * ea + (b[i] - p[i]) * eb - (back ? n[i] * edge * 1.1 : 0)), u = [0, 1, 2].map((i) => (back ? n[i] * 0.55 - (a[i] - p[i]) / da * 0.6 - (b[i] - p[i]) / db * 0.6 : n[i])), l = Math.hypot(...u); pos.push(...q); nor.push(u[0] / l, u[1] / l, u[2] / l); tint.push(Math.min(1, c[0] * w), Math.min(1, c[1] * w), Math.min(1, c[2] * w)); }
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; ix.push(o + k, o + 4 + k, o + 4 + j, o + k, o + 4 + j, o + j); } return;
    }
    const need = new Set(); for (let f = 0; f < 6; f++) if (show & (1 << f)) need.add(f); for (const [a, b] of EDGE) if ((show & (1 << a)) || (show & (1 << b))) { need.add(a); need.add(b); }
    for (const f of need) {
      const L = FACE[f]; at[f] = {}; const dark = show & (1 << f) ? 1 : 0.5; // (where it goes into the joint it is in the dark)
      for (let k = 0; k < 4; k++) {
        const p = C[L[k]], a = C[L[(k + 1) % 4]], b = C[L[(k + 3) % 4]], da = Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]) || 1, db = Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) || 1, ea = Math.min(edge / da, 0.3), eb = Math.min(edge / db, 0.3);
        at[f][L[k]] = pos.length / 3; pos.push(p[0] + (a[0] - p[0]) * ea + (b[0] - p[0]) * eb, p[1] + (a[1] - p[1]) * ea + (b[1] - p[1]) * eb, p[2] + (a[2] - p[2]) * ea + (b[2] - p[2]) * eb); nor.push(...N[f]);
        const w = dark * (0.94 + 0.12 * this.r()); tint.push(Math.min(1, c[0] * w), Math.min(1, c[1] * w), Math.min(1, c[2] * w));
      }
    }
    for (let f = 0; f < 6; f++) if (show & (1 << f)) { const [a, b, q, d] = FACE[f].map((i) => at[f][i]); ix.push(a, b, q, a, q, d); }
    const tri = (i, j, k, n) => { const P = (q) => [pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]], A = P(i), B = P(j), D = P(k), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]]; ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0) ? ix.push(i, j, k) : ix.push(i, k, j); };
    for (const [a, b, p, q] of EDGE) { if (!((show & (1 << a)) || (show & (1 << b)))) continue; const n = [0, 1, 2].map((i) => N[a][i] + N[b][i]), A = at[a][p], B = at[a][q], D = at[b][q], E = at[b][p]; tri(A, B, D, n); tri(A, D, E, n); }
    if (show !== 32 && show !== 16) for (let k = 0; k < 8; k++) { const l = [0, 1, 2, 3, 4, 5].filter((f) => FACE[f].includes(k)); if (l.filter((f) => show & (1 << f)).length > 1) tri(at[l[0]][k], at[l[1]][k], at[l[2]][k], [0, 1, 2].map((i) => N[l[0]][i] + N[l[1]][i] + N[l[2]][i])); }
  }
  // a plain dark face, to be seen down the joints: four points, anticlockwise from where it is seen
  dark(a, b, c, d, v = 0.3) { const o = this.pos.length / 3, u = [0, 1, 2].map((i) => b[i] - a[i]), w = [0, 1, 2].map((i) => d[i] - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c, d]) { this.pos.push(...p); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.tint.push(v, v * 0.94, v * 0.85); } this.ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  // the same as a box: where its middle is and its foot, its size, how far it is turned, how uneven (rough, metres)
  block(x, y, z, w, h, d, { yaw = 0, rough = 0.02, c = this.shade(), show = UNDER, edge = 0.03, tip = 0, roll = 0 } = {}) {
    const s = Math.sin(yaw), q = Math.cos(yaw), C = []; for (let k = 0; k < 8; k++) { let a = (k & 1 ? w : -w) / 2 + this.rnd(-rough, rough), b = (k & 2 ? h : 0) + this.rnd(-rough, rough), e = (k & 4 ? d : -d) / 2 + this.rnd(-rough, rough); if (tip) { const u = b * Math.cos(tip) - e * Math.sin(tip); e = b * Math.sin(tip) + e * Math.cos(tip); b = u; } if (roll) { const u = a * Math.cos(roll) - b * Math.sin(roll); b = a * Math.sin(roll) + b * Math.cos(roll); a = u; } C.push([x + a * q + e * s, y + b, z - a * s + e * q]); }
    this.hexa(C, c, show, edge); return this;
  }
  // the shade of one stone: most of them warm grey, some bleached, some black with two thousand years of lichen
  shade(warm = 0.5) { const k = this.r(), v = k < 0.1 ? this.rnd(0.44, 0.58) : k > 0.82 ? this.rnd(0.9, 1) : this.rnd(0.64, 0.88), t = this.rnd(-0.03, 0.03) + (warm - 0.5) * 0.1; return [v * (1 + t), v, v * (0.97 - t * 1.6)]; }
  // turned on the lathe: [radius, height] from the foot up; lean: how the top is broken off (metres across it)
  lathe(x, y, z, pts, { seg = 12, c = this.shade(0.6), cap = true, broken = 0, from = 0, to = Math.PI * 2 } = {}) {
    const { pos, nor, tint, ix } = this, n = pts.length, o = pos.length / 3, full = to - from > 6.28, dir = this.rnd(0, 6.283);
    for (let i = 0; i < n; i++) { const [r, h] = pts[i], [r0, h0] = pts[Math.max(0, i - 1)], [r1, h1] = pts[Math.min(n - 1, i + 1)], l = Math.hypot(h1 - h0, r1 - r0) || 1, k = this.rnd(0.9, 1.04);
      for (let j = 0; j <= seg; j++) { const a = from + (to - from) * j / seg, u = Math.cos(a), v = Math.sin(a), b = broken && i === n - 1 ? broken * (0.5 * Math.cos(a - dir) + 0.28 * Math.sin(a * 3 + dir)) : 0; pos.push(x + u * r, y + h + b, z + v * r); nor.push(u * (h1 - h0) / l, -(r1 - r0) / l, v * (h1 - h0) / l); const w = k * (0.95 + 0.08 * Math.sin(j * 2.4 + dir)); tint.push(...c.map((q) => Math.min(1, q * w))); } }
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < seg; j++) { const a = o + i * (seg + 1) + j, b = a + seg + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    if (cap) { const m = pos.length / 3, t = o + (n - 1) * (seg + 1); pos.push(x, y + pts[n - 1][1] - (broken ? 0.03 : 0), z); nor.push(0, 1, 0); tint.push(...c.map((q) => Math.min(1, q * 1.05))); for (let j = 0; j <= seg; j++) { pos.push(pos[(t + j) * 3], pos[(t + j) * 3 + 1], pos[(t + j) * 3 + 2]); nor.push(0, 1, 0); tint.push(...c.map((q) => Math.min(1, q * 1.05))); } for (let j = 0; j < seg; j++) ix.push(m, m + 2 + j, m + 1 + j); }
    return this;
  }
  // A column: its base, the shaft (h: how much of it stands), and if it is whole, the carved head of it. Returns how high it is.
  column(x, y, z, h, r = 0.3, { whole = false, foot = true, half = null } = {}) {
    const span = half === null ? {} : { from: half, to: half + Math.PI, cap: false, seg: 8 }, c = this.shade(0.6);
    if (foot) { this.block(x, y, z, r * 2.9, r * 0.55, r * 2.9, { rough: 0.01, c, edge: 0.02 }); this.lathe(x, y + r * 0.55, z, [[r * 1.38, 0], [r * 1.42, r * 0.14], [r * 1.32, r * 0.28], [r * 1.14, r * 0.36], [r * 1.22, r * 0.5], [r * 1.02, r * 0.62]], { ...span, c, cap: false }); y += r * 1.17; h -= r * 1.17; }
    const head = whole ? r * 2.5 : 0, s = h - head, n = Math.max(1, Math.round(s / 1.6)), P = []; for (let i = 0; i <= n; i++) { const t = i / n, w = r * (1 - 0.13 * t * t); if (i && i < n) P.push([w, s * t - 0.012], [w * 0.975, s * t], [w, s * t + 0.012]); else P.push([w, s * t]); } // (in drums, one upon another)
    this.lathe(x, y, z, P, { ...span, c, broken: whole ? 0 : Math.min(0.24, s * 0.3), cap: half === null });
    if (whole) { const t = y + s, q = r * 0.87; this.lathe(x, t, z, [[q * 1.08, 0], [q * 1.1, r * 0.1], [q * 0.98, r * 0.14], [q * 1.02, r * 1.1], [q * 1.34, r * 1.9], [q * 1.5, r * 2.1]], { ...span, c, cap: false });
      for (const [n, a0, y0, hi, out] of [[8, 0, 0.14, 0.85, 0.24], [8, 0.39, 0.5, 1.0, 0.3], [4, 0.785, 1.2, 0.85, 0.52]]) for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283; if (half !== null && Math.sin(a - half) < -0.05) continue; const w = n === 4 ? 0.3 : 0.52, u = Math.cos(a), v = Math.sin(a), C = []; for (let k = 0; k < 8; k++) { const up = k & 2, e = (k & 1 ? 0.5 : -0.5) * w * r * (up ? 0.72 : 1), d = (k & 4 ? 0.1 : -0.06) * r + q * 0.98 + (up ? out * r : 0); C.push([x + u * d - v * e, t + r * (y0 + (up ? hi : 0) - (up && k & 4 ? 0.14 : 0)), z + v * d + u * e]); } const D = [1, 0, 3, 2, 5, 4, 7, 6].map((i) => C[i]); this.hexa(D, c.map((q) => q * this.rnd(0.82, 1)), 8 | 1 | 2 | 32, 0.02); } // (two rows of leaves, and the scrolls at the corners)
      this.block(x, t + r * 2.05, z, r * 2.95, r * 0.42, r * 2.95, { rough: 0.012, c, edge: 0.02, show: ALL }); }
    return y + h;
  }
  get empty() { return !this.ix.length; }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 3)); g.setIndex(this.ix); return g;
  }
}
// A wall of field stone in lime and earth, its top worn away: from a to b (x, z), d thick, foot at y; high(s) says how much of it stands s metres along.
// Two faces of uneven stones with a dark core between them, and a crest of loose ones
export function fieldWall(P, [ax, az], [bx, bz], d, y, high, { big = 0.5, warm = 0.5, ends = 3 } = {}) {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, at = (s, e, h) => [ax + ux * s - uz * e, y + h, az + uz * s + ux * e], n = Math.max(1, Math.round(L / big));
  const corners = (s0, s1, e0, e1, h0, h1, j = 0.03) => { const C = []; for (let k = 0; k < 8; k++) C.push(at((k & 1 ? s1 : s0) + P.rnd(-j, j), (k & 4 ? e1 : e0) + P.rnd(-j, j), (k & 2 ? h1 : h0) + P.rnd(-j, j))); return C; };
  for (const side of [-1, 1]) {
    for (let h = -0.12, row = 0; row < 20; row++) {
      const t = P.rnd(0.2, 0.34) * big * 2; let s = -P.rnd(0, big * 0.6) * (row % 2), some = false;
      while (s < L - 0.06) { const w = Math.min(P.rnd(0.55, 1.35) * big, L - s), a = Math.max(0, s), b = L - s - w < big * 0.35 ? L : s + w, H = Math.min(high(a + 0.05), high((a + b) / 2), high(b - 0.05)); s = b; if (b - a < 0.08 || h > H - 0.05) continue; some = true;
        const up = Math.min(t, H - h + 0.06), out = P.rnd(-0.05, 0.035), e0 = side * (d / 2 - 0.2), e1 = side * (d / 2 + out), C = corners(a + 0.008, b - 0.008, Math.min(e0, e1), Math.max(e0, e1), h, h + up, 0.022); P.hexa(C, P.shade(warm), (side > 0 ? 32 : 16) | (a < 0.02 && ends & 1 ? 1 : 0) | (b > L - 0.02 && ends & 2 ? 2 : 0), P.rnd(0.03, 0.06)); }
      h += t; if (!some) break;
    }
  }
  for (let i = 0, m = Math.max(1, Math.round(L / 0.8)); i < m; i++) { const a = i * L / m, b = (i + 1) * L / m, H = Math.min(high(a + 0.05), high((a + b) / 2), high(b - 0.05)) - 0.08, e = d / 2 - 0.09; if (H > 0.05) { P.dark(at(a, e, -0.1), at(b, e, -0.1), at(b, e, H), at(a, e, H)); P.dark(at(b, -e, -0.1), at(a, -e, -0.1), at(a, -e, H), at(b, -e, H)); } }
  // its ends, where a doorway or the weather has cut it off: stones across the middle, between the two faces, and the dark of the core behind them
  for (const q of [0, 1]) { const e = d / 2 - 0.16, H = high(q ? L - 0.05 : 0.05), s = (v) => (q ? L - v : v); if (!(ends & (1 << q)) || H < 0.1 || L < 0.3) continue;
    { const o = q ? -1 : 1, w = d / 2 - 0.07; P.dark(at(s(0.07), -w * o, -0.1), at(s(0.07), w * o, -0.1), at(s(0.07), w * o, H - 0.06), at(s(0.07), -w * o, H - 0.06)); }
    for (let h = -0.12; h < H - 0.08 && e > 0.03;) { const t = Math.min(P.rnd(0.2, 0.34) * big * 2, H - 0.04 - h); P.hexa(corners(q ? L - 0.28 : 0.022, q ? L - 0.022 : 0.28, -e, e, h, h + t, 0.014), P.shade(warm), 8 | (1 << q), P.rnd(0.02, 0.04)); h += t; } }
  for (let i = 0; i < n * 1.25; i++) { const a = i * L / (n * 1.25), b = Math.min(L, a + L / (n * 1.25)), H = high((a + b) / 2); if (H < 0.08) continue; // (what lies on top, and holds the two faces together)
    for (const e of d > 0.7 ? [-0.25, 0.25] : [0]) { const k = P.rnd(0.06, 0.2), w = (d > 0.7 ? d / 2 : d) * P.rnd(0.8, 0.98); P.hexa(corners(a + 0.01, b - 0.01, e * d - w / 2, e * d + w / 2, H - 0.16, H + k, 0.05), P.shade(warm), ALL & ~4, P.rnd(0.04, 0.07)); } }
}
// A wall of squared blocks in courses. In its own plane: s along it from a toward b, h up. high(s): how much stands; open(s0, s1, h0, h1): what is left
// of a block between openings, [s0, s1] or null. d thick; deep: how far a face's blocks go in (less than half: two faces, and the middle is not seen)
export function ashlarWall(P, [ax, az], [bx, bz], d, y, high, { course = 0.56, long = 1.05, open = null, warm = 0.5, rough = 0.014, from = 0, ends = 3, through = d < 1.3 } = {}) {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, at = (s, e, h) => [ax + ux * s - uz * e, y + h, az + uz * s + ux * e];
  for (let h = from, row = 0; row < 60; row++) {
    const t = course * P.rnd(0.86, 1.14); let some = false, s = 0; const cuts = []; while (s < L - 0.01) { let w = long * P.rnd(0.65, 1.35) * (s === 0 && row % 2 ? 0.55 : 1); if (L - s - w < long * 0.4) w = L - s; cuts.push([s, s + w]); s += w; }
    for (const [a0, b0] of cuts) {
      if (h > high((a0 + b0) / 2) - t * 0.45) continue; some = true; const keep = open ? open(a0, b0, h, h + t) : [[a0, b0]]; const top = h + t > high((a0 + b0) / 2) - t * 0.45 || h + t > Math.min(high(a0 - 0.5), high(b0 + 0.5)) - t * 0.45;
      for (const [a, b] of keep || []) { if (b - a < 0.1) continue;
        const bare = (u, v, at) => !!open && !(open(u, v, h, h + t) || []).some(([m, n]) => n - m >= 0.1 && (at ? m < v && n > v - 0.01 : m < u + 0.01)); // (too thin a slip of stone beside it has been left out: that end shows as well)
        const cl = a <= 0.01 ? ends & 1 : a > a0 + 0.01 || bare(a - 0.3, a, true) || h > high(a - 0.4) - t * 0.45, cr = b >= L - 0.01 ? ends & 2 : b < b0 - 0.01 || bare(b, b + 0.3, false) || h > high(b + 0.4) - t * 0.45, c = P.shade(warm), out = P.rnd(-0.012, 0.022);
        { const u = cl ? a + 0.03 : a - 0.03, v = cr ? b - 0.03 : b + 0.03, l = h - 0.02, m = top ? h + t - 0.04 : h + t + 0.02, e = d / 2 - 0.07; P.dark(at(u, e, l), at(v, e, l), at(v, e, m), at(u, e, m)); P.dark(at(v, -e, l), at(u, -e, l), at(u, -e, m), at(v, -e, m)); }
        for (const side of through ? [0] : [-1, 1]) { const e0 = side > 0 ? d / 2 - 0.5 : -d / 2 - (side ? out : out), e1 = side < 0 ? -d / 2 + 0.5 : d / 2 + out, C = []; for (let k = 0; k < 8; k++) C.push(at((k & 1 ? b - 0.004 : a + 0.004) + P.rnd(-rough, rough) * 0.4, (k & 4 ? e1 : e0) + P.rnd(-rough, rough), (k & 2 ? h + t - 0.004 : h + 0.004) + P.rnd(-rough, rough) * 0.5));
          P.hexa(C, side > 0 ? P.shade(warm) : c, (side >= 0 ? 32 : 0) | (side <= 0 ? 16 : 0) | (top ? 8 : 0) | (cl ? 1 : 0) | (cr ? 2 : 0), P.rnd(0.02, 0.045)); } }
    }
    h += t; if (!some) break;
  }
}
// The ring of wedge stones over an opening: its middle (along the wall, height), radius inside, how thick the ring is; n stones; deep: pieces through the wall
export function archRing(P, [ax, az], [bx, bz], d, y, s0, h0, R, t, n, { proud = 0.05, deep = 1, warm = 0.75, lost = () => false } = {}) {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, at = (s, e, h) => [ax + ux * s - uz * e, y + h, az + uz * s + ux * e], D = d + proud * 2;
  for (let i = 0; i < n; i++) for (let q = 0; q < deep; q++) { if (lost(i, q)) continue; const a0 = Math.PI * i / n + 0.003, a1 = Math.PI * (i + 1) / n - 0.003, T = t * P.rnd(0.94, 1.08), e0 = -D / 2 + D * q / deep, e1 = e0 + D / deep, C = [], j = 0.01;
    for (let k = 0; k < 8; k++) { const a = k & 1 ? a0 : a1, r = k & 2 ? R + T : R; C.push(at(s0 + Math.cos(a) * r + P.rnd(-j, j), (k & 4 ? e1 : e0) + P.rnd(-j, j), h0 + Math.sin(a) * r + P.rnd(-j, j))); }
    P.hexa(C, P.shade(warm), 4 | (q ? 0 : 16) | (q === deep - 1 ? 32 : 0) | 8, 0.022); }
}
// how much of a block is left beside such an opening (for ashlarWall's `open`): legs straight up to the springing, the ring above it
export const beside = (list) => (a, b, h0, h1) => {
  let out = [[a, b]]; for (const { s, w = null, spring, R, t, base = 0 } of list) { let k; const half = w ?? R; if (h1 <= base) continue; if (h0 < spring - 0.02) k = half; else { const y0 = h0 - spring, y1 = h1 - spring, o = R + t * 0.9; k = Math.max(y1 < o ? Math.sqrt(o * o - y1 * y1) : 0, y0 < R + 0.05 ? Math.sqrt(Math.max(0, (R + 0.05) ** 2 - y0 * y0)) : 0); } if (k <= 0) continue;
    out = out.flatMap(([p, q]) => (q <= s - k || p >= s + k ? [[p, q]] : [[p, s - k], [s + k, q]].filter(([u, v]) => v - u > 0.06))); }
  return out;
};
// Flagstones: a stretch of paving, here and there gone or under the sand
export function paving(P, x0, x1, z0, z1, y, { size = 1.3, keep = () => 1, lift = 0.045 } = {}) {
  for (let z = z0, row = 0; z < z1 - 0.2; row++) { const d = Math.min(size * P.rnd(0.65, 0.95), z1 - z); for (let x = x0 - (row % 2) * size * 0.4; x < x1 - 0.1;) { const w = size * P.rnd(0.7, 1.35), a = Math.max(x0, x), b = Math.min(x1, x + w); x += w; if (b - a < 0.25 || P.r() > keep((a + b) / 2, z + d / 2)) continue; const t = lift + P.rnd(-0.015, 0.02), C = []; for (let k = 0; k < 8; k++) C.push([(k & 1 ? b - 0.02 : a + 0.02) + P.rnd(-0.03, 0.03), y + (k & 2 ? t + P.rnd(-0.008, 0.008) : -0.1), (k & 4 ? z + d - 0.02 : z + 0.02) + P.rnd(-0.03, 0.03)]); P.hexa(C, P.shade(0.45), 8, 0.035); } z += d; }
}
