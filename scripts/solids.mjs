// Solids as distance functions, and what turns them into meshes. Used by sculpt_soldier.mjs and hands.mjs.
const { abs, min, max, hypot, sin, cos, sqrt, PI, atan2, exp, floor, sign } = Math;
export const ss = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export const lerp = (a, b, k) => a + (b - a) * k, G = (x, s) => exp(-((x / s) ** 2));
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);

// ---------------- noise ----------------
export const hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const noise = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z), u = x - i, v = y - j, w = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w);
  const e = (p, q) => lerp(lerp(hash(i, j + p, k + q), hash(i + 1, j + p, k + q), a), lerp(hash(i, j + p + 1, k + q), hash(i + 1, j + p + 1, k + q), a), b); return lerp(e(0, 0), e(0, 1), c) * 2 - 1;
};
export const lumps = (x, y, z, f) => noise(x * f, y * f, z * f) * 0.65 + noise(x * f * 2.1 + 7, y * f * 2.1, z * f * 2.1) * 0.35;
export const crease = (t) => abs(sin(PI * t)) - 0.63; // round ridges with sharp valleys between them, as cloth folds

// ---------------- solids ----------------
export const cap = (a, b, r1, r2 = r1) => { const [ax, ay, az] = a, dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az, L = dx * dx + dy * dy + dz * dz || 1e-9; return (x, y, z) => { const t = min(1, max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / L)); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - lerp(r1, r2, t); }; };
export const chain = (pts, r) => { const l = pts.slice(1).map((q, i) => cap(pts[i], q, r)); return (x, y, z) => { let d = 9; for (const f of l) d = min(d, f(x, y, z)); return d; }; };
export const ell = (c, a, b, h) => (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const k0 = hypot(x / a, y / b, z / h), k1 = hypot(x / a / a, y / b / b, z / h / h); return k1 < 1e-6 ? -min(a, b, h) : k0 * (k0 - 1) / k1; };
// a box with round edges, turned about its middle (x, then y, then z)
export const box = (c, h, r, rx = 0, ry = 0, rz = 0) => {
  const cx = cos(-rx), sx = sin(-rx), cy = cos(-ry), sy = sin(-ry), cz = cos(-rz), sz = sin(-rz);
  return (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; let t;
    if (rz) { t = x * cz - y * sz; y = x * sz + y * cz; x = t; } if (ry) { t = x * cy + z * sy; z = -x * sy + z * cy; x = t; } if (rx) { t = y * cx - z * sx; z = y * sx + z * cx; y = t; }
    const a = abs(x) - h[0] + r, b = abs(y) - h[1] + r, e = abs(z) - h[2] + r; return hypot(max(a, 0), max(b, 0), max(e, 0)) + min(max(a, b, e), 0) - r; };
};
// a limb: rows of [y, middle x, middle z, half width, half depth, squareness], from the top down
export const limb = (rows, round = 0.03) => { const R = rows.slice().sort((a, b) => a[0] - b[0]), n = R.length, o = [0, 0, 0, 0, 0];
  const at = (y) => { let i = 0; while (i < n - 2 && R[i + 1][0] < y) i++; const p = R[max(0, i - 1)], a = R[i], b = R[i + 1], q = R[min(n - 1, i + 2)], t = min(1, max(0, (y - a[0]) / (b[0] - a[0]))), h = b[0] - a[0];
    for (let k = 1; k < 6; k++) { const A = a[k] ?? 2, B = b[k] ?? 2, m0 = i ? (B - (p[k] ?? 2)) / (b[0] - p[0]) * h : B - A, m1 = i + 2 < n ? ((q[k] ?? 2) - A) / (q[0] - a[0]) * h : B - A, t2 = t * t, t3 = t2 * t; o[k - 1] = (2 * t3 - 3 * t2 + 1) * A + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * B + (t3 - t2) * m1; } return o; };
  const lo = R[0][0], hi = R[n - 1][0];
  return (x, y, z) => { const [cx, cz, a, b, e] = at(y), px = x - cx, pz = z - cz, l = hypot(px, pz), k = e === 2 ? hypot(px / a, pz / b) : (abs(px / a) ** e + abs(pz / b) ** e) ** (1 / e), d = l < 1e-5 ? -min(a, b) : l * (1 - 1 / max(k, 1e-3)); return smax(max(d, -min(a, b)), max(lo - y, y - hi), round); };
};
// what lies on something else: its surface, `t` thick, inside a region
export const on = (base, t, region, r = 0.004) => (x, y, z) => smax(base(x, y, z) - t, region(x, y, z), r);
export const rect = (u, v, a, b, r = 0.01) => { const p = abs(u) - a + r, q = abs(v) - b + r; return hypot(max(p, 0), max(q, 0)) + min(max(p, q), 0) - r; };
export const any = (...l) => (x, y, z) => { let d = 9; for (const f of l) d = min(d, f(x, y, z)); return d; };
export const melt = (k, ...l) => (x, y, z) => { let d = 9; for (const f of l) d = smin(d, f(x, y, z), k); return d; };
export const both = (f) => (x, y, z) => f(abs(x), y, z); // the same on his left
// ---------------- solid to mesh: surface nets ----------------
export function mesh(f, b, h) {
  const [x0, y0, z0] = b, X = Math.ceil((b[3] - x0) / h) + 2, Y = Math.ceil((b[4] - y0) / h) + 2, Z = Math.ceil((b[5] - z0) / h) + 2, V = new Float32Array(X * Y * Z).fill(1), at = (i, j, k) => i + X * (j + Y * k), K = 6, R = K * h * 0.87;
  for (let k = 0; k < Z; k += K) for (let j = 0; j < Y; j += K) for (let i = 0; i < X; i += K) {
    const m = f(x0 + (i + K / 2 - 1) * h, y0 + (j + K / 2 - 1) * h, z0 + (k + K / 2 - 1) * h); const far = abs(m) > R * 2 + 0.012;
    for (let c = k; c < min(Z, k + K); c++) for (let d = j; d < min(Y, j + K); d++) for (let a = i; a < min(X, i + K); a++) V[at(a, d, c)] = far ? m : f(x0 + (a - 1) * h, y0 + (d - 1) * h, z0 + (c - 1) * h);
  }
  const id = new Int32Array(X * Y * Z).fill(-1), pos = [], ix = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let n = 0; for (let c = 0; c < 8; c++) { v[c] = V[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) n++; } if (!n || n === 8) continue;
    let px = 0, py = 0, pz = 0, m = 0; for (const [a, c] of E) if (v[a] < 0 !== v[c] < 0) { const t = v[a] / (v[a] - v[c]); px += lerp(a & 1, c & 1, t); py += lerp((a >> 1) & 1, (c >> 1) & 1, t); pz += lerp(a >> 2, c >> 2, t); m++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(x0 + (i - 1 + px / m) * h, y0 + (j - 1 + py / m) * h, z0 + (k - 1 + pz / m) * h);
  }
  const quad = (a, c, d, e, flip) => { if (a < 0 || c < 0 || d < 0 || e < 0) return; flip ? ix.push(a, d, c, a, e, d) : ix.push(a, c, d, a, d, e); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const s = V[at(i, j, k)] < 0;
    if (s !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  return { pos: Float32Array.from(pos), ix: Uint32Array.from(ix) };
}
export const grad = (f, x, y, z, e, o) => { o[0] = f(x + e, y, z) - f(x - e, y, z); o[1] = f(x, y + e, z) - f(x, y - e, z); o[2] = f(x, y, z + e) - f(x, y, z - e); const l = hypot(...o) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return l / (2 * e); };
