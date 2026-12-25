// Sculpts the allied soldier (the player, his teammate, the men of the friendly posts) and writes public/surf/soldier.bin:
//   node scripts/sculpt_soldier.mjs
//   node scripts/sculpt_soldier.mjs gripR,viewGripR    (only these again, the rest as it is in the file)
// Every part is a solid described by its distance function, so that cloth can fold, swell and lie on what is under it. Each
// is turned into a mesh, thinned out to what can be seen, and given its shade in the creases, its worn edges and its bones.
// src/sculpted.js reads the file (count its CUT up by one afterwards); src/body.js puts the parts together and colours them.
// Bind pose, in body units: feet at y = 0, front towards -z, his right at +x, arms hanging. Bones as in src/body.js.
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
await S.ready;

const { abs, min, max, hypot, sin, cos, sqrt, PI, atan2, exp, floor, sign } = Math;
const ss = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k, G = (x, s) => exp(-((x / s) ** 2));
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);

// ---------------- noise ----------------
const hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const noise = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z), u = x - i, v = y - j, w = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w);
  const e = (p, q) => lerp(lerp(hash(i, j + p, k + q), hash(i + 1, j + p, k + q), a), lerp(hash(i, j + p + 1, k + q), hash(i + 1, j + p + 1, k + q), a), b); return lerp(e(0, 0), e(0, 1), c) * 2 - 1;
};
const lumps = (x, y, z, f) => noise(x * f, y * f, z * f) * 0.65 + noise(x * f * 2.1 + 7, y * f * 2.1, z * f * 2.1) * 0.35;
const crease = (t) => abs(sin(PI * t)) - 0.63; // round ridges with sharp valleys between them, as cloth folds

// ---------------- solids ----------------
const cap = (a, b, r1, r2 = r1) => { const [ax, ay, az] = a, dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az, L = dx * dx + dy * dy + dz * dz || 1e-9; return (x, y, z) => { const t = min(1, max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / L)); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - lerp(r1, r2, t); }; };
const chain = (pts, r) => { const l = pts.slice(1).map((q, i) => cap(pts[i], q, r)); return (x, y, z) => { let d = 9; for (const f of l) d = min(d, f(x, y, z)); return d; }; };
const ell = (c, a, b, h) => (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const k0 = hypot(x / a, y / b, z / h), k1 = hypot(x / a / a, y / b / b, z / h / h); return k1 < 1e-6 ? -min(a, b, h) : k0 * (k0 - 1) / k1; };
// a box with round edges, turned about its middle (x, then y, then z)
const box = (c, h, r, rx = 0, ry = 0, rz = 0) => {
  const cx = cos(-rx), sx = sin(-rx), cy = cos(-ry), sy = sin(-ry), cz = cos(-rz), sz = sin(-rz);
  return (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; let t;
    if (rz) { t = x * cz - y * sz; y = x * sz + y * cz; x = t; } if (ry) { t = x * cy + z * sy; z = -x * sy + z * cy; x = t; } if (rx) { t = y * cx - z * sx; z = y * sx + z * cx; y = t; }
    const a = abs(x) - h[0] + r, b = abs(y) - h[1] + r, e = abs(z) - h[2] + r; return hypot(max(a, 0), max(b, 0), max(e, 0)) + min(max(a, b, e), 0) - r; };
};
// a limb: rows of [y, middle x, middle z, half width, half depth, squareness], from the top down
const limb = (rows, round = 0.03) => { const R = rows.slice().sort((a, b) => a[0] - b[0]), n = R.length, o = [0, 0, 0, 0, 0];
  const at = (y) => { let i = 0; while (i < n - 2 && R[i + 1][0] < y) i++; const p = R[max(0, i - 1)], a = R[i], b = R[i + 1], q = R[min(n - 1, i + 2)], t = min(1, max(0, (y - a[0]) / (b[0] - a[0]))), h = b[0] - a[0];
    for (let k = 1; k < 6; k++) { const A = a[k] ?? 2, B = b[k] ?? 2, m0 = i ? (B - (p[k] ?? 2)) / (b[0] - p[0]) * h : B - A, m1 = i + 2 < n ? ((q[k] ?? 2) - A) / (q[0] - a[0]) * h : B - A, t2 = t * t, t3 = t2 * t; o[k - 1] = (2 * t3 - 3 * t2 + 1) * A + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * B + (t3 - t2) * m1; } return o; };
  const lo = R[0][0], hi = R[n - 1][0];
  return (x, y, z) => { const [cx, cz, a, b, e] = at(y), px = x - cx, pz = z - cz, l = hypot(px, pz), k = e === 2 ? hypot(px / a, pz / b) : (abs(px / a) ** e + abs(pz / b) ** e) ** (1 / e), d = l < 1e-5 ? -min(a, b) : l * (1 - 1 / max(k, 1e-3)); return smax(max(d, -min(a, b)), max(lo - y, y - hi), round); };
};
// what lies on something else: its surface, `t` thick, inside a region
const on = (base, t, region, r = 0.004) => (x, y, z) => smax(base(x, y, z) - t, region(x, y, z), r);
const rect = (u, v, a, b, r = 0.01) => { const p = abs(u) - a + r, q = abs(v) - b + r; return hypot(max(p, 0), max(q, 0)) + min(max(p, q), 0) - r; };
const any = (...l) => (x, y, z) => { let d = 9; for (const f of l) d = min(d, f(x, y, z)); return d; };
const melt = (k, ...l) => (x, y, z) => { let d = 9; for (const f of l) d = smin(d, f(x, y, z), k); return d; };
const both = (f) => (x, y, z) => f(abs(x), y, z); // the same on his left
const H = 1.588; // the head bone

// ---------------- the man and his uniform ----------------
const torso0 = melt(0.05, limb([[1.68, 0, 0.012, 0.058, 0.06], [1.63, 0, 0.012, 0.066, 0.064], [1.59, 0, 0.014, 0.09, 0.076], [1.54, 0, 0.012, 0.155, 0.102], [1.47, 0, 0.004, 0.19, 0.126, 2.2], [1.38, 0, 0, 0.198, 0.136, 2.3], [1.28, 0, 0, 0.188, 0.13, 2.3], [1.17, 0, 0, 0.176, 0.12, 2.3], [1.08, 0, 0.002, 0.174, 0.12, 2.3], [1.0, 0, 0.004, 0.172, 0.12, 2.3]], 0.01),
  both(cap([0.09, 1.565, 0.014], [0.215, 1.538, 0.01], 0.056, 0.067)), both(cap([0.03, 1.625, 0.02], [0.15, 1.565, 0.016], 0.032, 0.042)));
const shirt = (x, y, z) => { const d = torso0(x, y, z); if (d > 0.05) return d; const a = atan2(x, -z);
  return d + 0.0035 * lumps(x, y, z, 14) - 0.0045 * crease(y / 0.036 + 0.5 * sin(a * 2 + 1) + lumps(x, y, z, 9)) * G(y - 1.1, 0.07) - 0.004 * crease((y * 0.7 + abs(x)) / 0.05 + lumps(x, y, z, 8) * 0.8) * ss(1.42, 1.5, y) * ss(0.12, 0.17, abs(x)); };

const arm0 = melt(0.02, (x, y, z) => hypot(x - 0.215, y - 1.545, z - 0.01) - 0.0715, limb([[1.56, 0.213, 0.01, 0.068, 0.072], [1.5, 0.2155, 0.01, 0.073, 0.078], [1.42, 0.2165, 0.01, 0.0685, 0.0765], [1.34, 0.2155, 0.01, 0.0645, 0.073], [1.27, 0.215, 0.013, 0.0585, 0.067], [1.215, 0.215, 0.015, 0.0565, 0.064], [1.16, 0.2155, 0.012, 0.0605, 0.064], [1.09, 0.216, 0.008, 0.0575, 0.06], [1.03, 0.215, 0.006, 0.052, 0.055], [0.995, 0.215, 0.005, 0.05, 0.053]], 0.012));
const sleeve = (x, y, z) => { let d = arm0(x, y, z); if (d > 0.04) return d; const dx = x - 0.215, dz = z - 0.01, a = atan2(dz, dx), n = lumps(x, y, z, 11);
  d += 0.004 * lumps(x + 3, y * 0.7, z, 17);
  d -= 0.0075 * crease(y / 0.034 + 0.75 * sin(a + 0.6) + 0.9 * n) * G(y - 1.215, 0.075) * (0.55 + 0.45 * cos(a + PI / 2)); // the bend of the elbow
  d -= 0.0055 * crease((y - 0.35 * dx) / 0.042 + 0.6 * sin(a - 1) + n) * ss(1.12, 1.08, y); // pushed together above the roll
  d -= 0.005 * crease((y + 0.55 * dz) / 0.06 + 0.8 * sin(a * 1 + 2) + n) * G(y - 1.4, 0.1); // drawn across the upper arm
  // the pocket on the shoulder, and its flap
  const u = (a) * 0.076, p = rect(u, y - 1.405, 0.047, 0.058, 0.01), f = rect(u, y - 1.452, 0.05, 0.02, 0.006), b = arm0(x, y, z); if (dx > 0) { d = smin(d, smax(b - 0.0075, p, 0.006), 0.004); d = smin(d, smax(b - 0.0115, f, 0.005), 0.002); }
  return d; };
const armU = (x, z) => atan2(z - 0.01, x - 0.215) * 0.076;
const patch = on(arm0, 0.0098, (x, y, z) => max(rect(armU(x, z), y - 1.402, 0.031, 0.021, 0.004), 0.215 - x), 0.002);
const cuff = (x, y, z) => { const dx = x - 0.215, dz = z - 0.005, a = atan2(dz, dx), l = hypot(dx / 0.97, dz), n = lumps(x, y * 2, z, 13), yy = y - 1.012 - 0.006 * sin(a + 1); // the sleeve turned back on itself, twice
  const r = 0.0535 + 0.004 * n + 0.0035 * ss(-0.02, 0.022, yy); return smax(abs(l - r) - 0.0075, abs(yy) - 0.027, 0.012) + 0.0018 * G(yy + 0.006, 0.003); };
const fore0 = limb([[1.05, 0.215, 0.006, 0.043, 0.045], [1.0, 0.215, 0.005, 0.038, 0.037], [0.965, 0.215, 0.003, 0.034, 0.031], [0.93, 0.215, 0.002, 0.0315, 0.028], [0.905, 0.215, 0.002, 0.03, 0.027]], 0.008);
const forearm = (x, y, z) => fore0(x, y, z) - 0.0012 * G(hypot(x - 0.243, (y - 0.94) * 0.7), 0.012);
const gauntlet = (x, y, z) => { const d = limbG(x, y, z), a = atan2(z, x - 0.215); return smin(d + 0.0016 * crease(y / 0.012 + lumps(x, y, z, 30) * 0.5) * G(y - 0.925, 0.016), smax(d - 0.004, rect(a * 0.036, y - 0.95, 0.03, 0.011, 0.004), 0.003), 0.002); };
const limbG = limb([[0.974, 0.215, 0.003, 0.0395, 0.0365], [0.955, 0.215, 0.003, 0.0375, 0.0345], [0.925, 0.215, 0.002, 0.0345, 0.0315], [0.9, 0.215, 0.002, 0.033, 0.03]], 0.008);
const watchBand = on(fore0, 0.0038, (x, y) => abs(y - 0.989) - 0.0105, 0.003), watchFace = (x, y, z) => { const X = x - 0.2555, l = hypot(y - 0.989, z - 0.003); return min(smax(abs(X) - 0.006, l - 0.0205, 0.003), smax(abs(X - 0.004) - 0.0045, abs(l - 0.0175) - 0.0028, 0.002)); };

// trousers
const leg0 = limb([[0.96, 0.095, 0.006, 0.088, 0.12], [0.88, 0.101, 0.006, 0.1, 0.12], [0.79, 0.103, 0.003, 0.0985, 0.112], [0.69, 0.102, 0, 0.09, 0.101], [0.59, 0.101, -0.002, 0.081, 0.09], [0.51, 0.1, -0.004, 0.077, 0.084], [0.45, 0.1, 0.001, 0.076, 0.083], [0.37, 0.1, 0.013, 0.078, 0.088], [0.29, 0.1, 0.012, 0.075, 0.083], [0.22, 0.1, 0.008, 0.0725, 0.081], [0.17, 0.1, 0.006, 0.067, 0.077]], 0.02);
const hips0 = melt(0.04, limb([[1.105, 0, 0.002, 0.168, 0.118, 2.3], [1.05, 0, 0.003, 0.174, 0.122, 2.3], [0.99, 0, 0.006, 0.184, 0.13, 2.3], [0.93, 0, 0.006, 0.182, 0.128, 2.2], [0.88, 0, 0.004, 0.15, 0.105, 2]], 0.03), both(ell([0.078, 0.935, 0.066], 0.09, 0.095, 0.078)));
const pants0 = (x, y, z) => { const a = abs(x); return smin(hips0(x, y, z), leg0(a, y, z), 0.035); };
const legU = (x, z) => atan2(z - 0.004, x - 0.1); // round the leg: 0 is outward, -PI/2 the front
const pants = (x0, y, z) => { const x = abs(x0), b = pants0(x0, y, z); if (b > 0.04) return b; const a = legU(x, z), q = x0 * 1.0, n = lumps(q + 5, y, z, 9), m = lumps(q, y * 0.6, z + 3, 15), fr = max(0, -sin(a)), bk = max(0, sin(a)); let d = b;
  d += 0.005 * m;
  d -= 0.0105 * crease(y / 0.041 + 0.55 * sin(a + sign(x0)) + 0.9 * n) * ss(0.335, 0.25, y) * ss(0.15, 0.19, y); // stacked on the boots
  d -= 0.008 * crease(y / 0.03 + 0.4 * sin(a * 2) + 0.7 * n) * G(y - 0.485, 0.06) * (0.15 + bk); // the back of the knee
  d -= 0.006 * crease((y + 0.5 * (x - 0.1)) / 0.06 + 0.5 * n + 0.4 * sin(a)) * G(y - 0.6, 0.05) * (0.3 + 0.7 * bk);
  d -= 0.0075 * crease((y * 0.75 - x * 0.9) / 0.05 + 0.6 * n) * G(y - 0.85, 0.075) * ss(0.16, 0.08, x) * (0.4 + fr); // drawn in to the crotch
  d -= 0.0045 * crease(a * 0.8 + y * 5 + n * 1.2) * G(y - 0.72, 0.13) * 0.9; // hanging down the thigh
  d -= 0.0045 * crease(a * 0.95 - y * 4 + n) * G(y - 0.36, 0.08);
  d -= 0.005 * crease((y - 0.4 * abs(x)) / 0.045 + n) * G(y - 0.89, 0.05) * ss(0.06, 0.1, z); // under the seat
  d += 0.002 * G(a, 0.03) * ss(0.98, 0.9, y); // the outer seam
  d += 0.0022 * G(x, 0.004) * ss(0.03, 0.07, abs(z));
  // cargo pocket: a bellows one with a flap, a little to the front
  const u = (a + 0.12) * 0.1, p = rect(u, y - 0.705, 0.066, 0.078, 0.012), f = rect(u, y - 0.772, 0.07, 0.027, 0.006);
  d = smin(d, smax(b - 0.015 - 0.004 * m + 0.004 * G(abs(u) - 0.02, 0.004), p, 0.012), 0.005); d = smin(d, smax(b - 0.0205 - 0.002 * m, f, 0.005), 0.0025);
  // and a small one on the shin
  d = smin(d, smax(b - 0.0085, rect((a + 0.1) * 0.08, y - 0.375, 0.036, 0.045, 0.008), 0.008), 0.004);
  return d; };
const kneeU = (x, z) => atan2(abs(x) - 0.1, -(z + 0.002)) * 0.083;
const kneeCloth = (x, y, z) => { const b = pants0(x, y, z); return smax(b - 0.0085 - 0.002 * lumps(x, y, z, 20), rect(kneeU(x, z), y - 0.475, 0.066 - 0.12 * max(0, 0.45 - y), 0.105, 0.03), 0.008); };
const kneePad = (x, y, z) => { const b = pants0(x, y, z), u = kneeU(x, z), v = y - 0.487, r = rect(u, v, 0.052 - 0.1 * max(0, -v), 0.07, 0.026); let t = 0.0185 + 0.007 * G(v, 0.05) * G(u, 0.05);
  for (let i = 0; i < 3; i++) t -= 0.0045 * G(v - 0.03 - i * 0.012, 0.0024) * ss(0.045, 0.03, abs(u)); t -= 0.004 * G(rect(u, v + 0.015, 0.03, 0.028, 0.014), 0.0026); return smax(b - t, r, 0.009); };

// boots
const bx = (x) => abs(x) - 0.1;
const boot0 = melt(0.03, cap([0, 0.25, 0.012], [0, 0.11, 0.012], 0.054, 0.05), ell([0, 0.06, 0.036], 0.041, 0.056, 0.05), cap([0, 0.092, -0.015], [0, 0.05, -0.15], 0.0465, 0.037), ell([0, 0.044, -0.165], 0.0475, 0.036, 0.052), cap([0, 0.044, 0.035], [0, 0.04, -0.15], 0.036, 0.04));
const boot = (X, y, z) => { const x = bx(X); let d = smax(boot0(x, y, z), 0.016 - y, 0.006); if (d > 0.03) return d;
  d += 0.0022 * G(y - 0.075 - 0.25 * max(0, -z - 0.1), 0.003); // the line where the rand ends
  d += 0.002 * G(hypot(x, 0) - 0.026, 0.0028) * ss(0.02, -0.02, z) * ss(-0.15, -0.12, z) * ss(0.06, 0.08, y); // the eyelet panels
  d -= 0.0035 * smax(0, 1 - abs(x) / 0.02, 0.2) * ss(0.02, -0.03, z) * ss(-0.13, -0.1, z) * ss(0.07, 0.09, y); // the tongue
  d -= 0.0025 * crease(y / 0.022 + 0.4 * sin(atan2(z, x))) * ss(0.13, 0.16, y); return d + 0.0012 * lumps(X, y, z, 40); };
const print = (x, z) => smin(smin(hypot(x, z - 0.04) - 0.0425, (() => { const t = min(1, max(0, (0.04 - z) / 0.18)); return hypot(x + 0.004 * t, z - lerp(0.04, -0.14, t)) - lerp(0.034, 0.052, t); })(), 0.02), hypot(x + 0.003, z + 0.17) - 0.046, 0.02);
const sole = (X, y, z) => { const x = bx(X), up = 0.012 * ss(-0.13, -0.22, z); let d = smax(print(x, z) - 0.0035 - 0.002 * ss(0.012, 0.028, y), abs(y - up - 0.0155) - 0.0155, 0.005); d = max(d, -smax(0.006 - (0.0085 - (y - up)), 0.0032 - abs(((z * 1 + 5) % 0.021) - 0.0105), 0.002)); return d + 0.0012 * G(y - up - 0.021, 0.0018); };
const toeCap = (X, y, z) => { const x = bx(X); return smax(boot0(x, y, z) - 0.0032, max(z + 0.172 - 0.55 * max(0, 0.05 - y), y - 0.058, 0.016 - y), 0.004); };
const laces = (X, y, z) => { const x = bx(X); let d = 9; for (let i = 0; i < 5; i++) { const yy = 0.105 + i * 0.021, zz = -0.072 + i * 0.0125 + (i > 3 ? 0.006 : 0); d = min(d, smax(abs(boot0(x, y, z) - 0.0045) - 0.0026, max(abs((y - yy) * 0.85 + (z - zz) * 0.5 + 0.35 * abs(x) * (i % 2 ? 1 : -1) * 0.4) - 0.0026, abs(x) - 0.03, z + 0.0), 0.002)); } return d; };

// gloves: a hand closed round something along its own z axis (body.js handPart: the same measures)
const WR = [-0.07, -0.082, 0.035];
const hand = (fingers, thumb, glove) => {
  const g = glove ? 0.0014 : 0, F = fingers.map((f) => f.slice(1).map((q, j) => cap(f[j], q, f.r[j] + g, f.r[j + 1] + g))), T = thumb.slice(1).map((q, j) => cap(thumb[j], q, thumb.r[j] + g, thumb.r[j + 1] + g));
  const palm = box([-0.008, -0.0605, 0.003], [0.047, 0.0155 + g, 0.046], 0.0145, 0, 0.12, 0.2), heel = cap([-0.03, -0.062, 0.012], WR, 0.0215, 0.0265), pad = cap([-0.03, -0.053, -0.012], [-0.055, -0.066, 0.02], 0.0175, 0.02);
  return (x, y, z) => { let d = smin(smin(palm(x, y, z), heel(x, y, z), 0.022), pad(x, y, z), 0.014), f = 9, base = 9; if (d > 0.09) return d;
    for (const s of F) { let q = 9; for (let j = 0; j < s.length; j++) q = smin(q, s[j](x, y, z), 0.005); f = smin(f, q, 0.0028); } let t = 9; for (const s of T) t = smin(t, s(x, y, z), 0.006);
    d = smin(d, f, 0.013); d = smin(d, t, 0.012);
    if (glove) { for (const s of fingers) { const k = s[0]; base = min(base, hypot(x - k[0] - 0.004, y - k[1] + 0.008, z - k[2]) - 0.0125); } d = smin(d, base, 0.006); // the moulded knuckles
      d += 0.0012 * crease((x + y) / 0.011 + noise(x * 60, y * 60, z * 60) * 0.5) * G(hypot(x + 0.05, y + 0.07, z - 0.02), 0.03); d -= 0.0028 * ss(0.004, 0, rect(x + 0.012, z - 0.004, 0.026, 0.032, 0.01)) * ss(-0.062, -0.072, y); }
    return d; };
};
const fist = (trigger) => { const L = []; for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.0255, r = i === 3 ? 0.0112 : 0.0128, k = i === 1 || i === 2 ? 1.04 : 1, f = i === 0 && trigger ? [[0.036, -0.056, z], [0.05, -0.034, z - 0.032], [0.03, -0.018, z - 0.064]] : [[0.036, -0.056, z], [0.059 * k, -0.02, z - 0.002], [0.055 * k, 0.015, z], [0.036, 0.036, z + 0.001]]; f.r = [r, r * 0.97, r * 0.9, r * 0.78]; L.push(f); } return L; };
const thumb0 = [[-0.042, -0.05, -0.014], [-0.056, -0.014, -0.034], [-0.05, 0.022, -0.05]]; thumb0.r = [0.0158, 0.0145, 0.0115];
const pinch = [[[0.036, -0.056, -0.038], [0.052, -0.024, -0.045], [0.038, 0.004, -0.052], [0.0185, 0.004, -0.06]], [[0.036, -0.056, -0.0128], [0.055, -0.03, -0.018], [0.04, -0.01, -0.028], [0.017, -0.0125, -0.04]], [[0.036, -0.056, 0.0128], [0.054, -0.034, 0.01], [0.039, -0.016, 0], [0.017, -0.022, -0.008]], [[0.036, -0.056, 0.038], [0.05, -0.037, 0.036], [0.037, -0.02, 0.028], [0.017, -0.026, 0.02]]]; pinch.forEach((f, i) => { const r = i === 3 ? 0.0108 : 0.0122; f.r = [r, r * 0.95, r * 0.86, r * 0.72]; });
const thumb1 = [[-0.042, -0.05, -0.01], [-0.041, -0.02, -0.032], [-0.019, 0.001, -0.056]]; thumb1.r = [0.0155, 0.0132, 0.0102];

// His right hand round the pistol, in the pistol's own measures (src/guns.js, the M9: bore along z, muzzle towards -z, drawn half as large
// again as life). It is laid round the gun's own outline and then has the gun cut out of it, so nothing of it can be inside the gun.
const pistolHand = (() => {
  const K = 0.000286, P = (l) => l.map(([x, y]) => [(633 - x) * K, (236 - y + (x - 300) * 0.0115) * K]); // (guns.js px)
  const poly = (pts) => (u, v) => { let d = 9, c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [e, f] = pts[j], x = e - a, y = f - b, t = min(1, max(0, ((u - a) * x + (v - b) * y) / (x * x + y * y))); d = min(d, hypot(u - a - x * t, v - b - y * t)); if (b > v !== f > v && u < x * (v - b) / y + a) c = !c; } return c ? -d : d; };
  const slab = (d, x, h) => { const e = abs(x) - h; return hypot(max(d, 0), max(e, 0)) + min(max(d, e), 0); };
  const frame = poly(P([[183, 321], [160, 342], [128, 362], [104, 376], [95, 388], [99, 398], [140, 403], [175, 416], [198, 440], [206, 466], [200, 520], [186, 580], [170, 640], [150, 710], [128, 780], [110, 840], [100, 870], [104, 893], [405, 893], [404, 850], [406, 762], [418, 700], [432, 640], [440, 612], [462, 603], [520, 605], [600, 607], [680, 598], [740, 579], [766, 563], [773, 540], [776, 500], [783, 460], [796, 425], [812, 406], [1125, 403], [1131, 332]]));
  const hole = poly(P([[490, 500], [493, 462], [510, 433], [545, 424], [700, 424], [735, 437], [752, 470], [756, 510], [745, 550], [720, 575], [680, 587], [600, 591], [530, 586], [500, 566], [488, 535]])), panel = poly(P([[245, 405], [440, 405], [428, 470], [416, 560], [404, 660], [392, 760], [384, 846], [136, 848], [139, 770], [152, 690], [176, 605], [205, 525], [230, 455]]));
  const trig = poly(P([[562, 428], [575, 428], [590, 455], [605, 490], [620, 520], [640, 545], [668, 556], [662, 564], [635, 561], [612, 546], [595, 521], [583, 491], [572, 460]]));
  const gun = (x, y, z) => min(slab(max(frame(z, y), -hole(z, y)), x, 0.0178), slab(panel(z, y), x, 0.0264), slab(trig(z, y), x, 0.0052), max(hypot(y + 0.0893, z - 0.0509) - 0.0068, abs(x) - 0.0212), box([0, -0.007, 0.03], [0.0195, 0.0178, 0.1], 0.002)(x, y, z));
  const r = 0.0139, W = 0.0266, front = (y) => 0.0552 + 0.0098 * ss(-0.107, -0.15, y), F = []; // the front strap
  const finger = (pts, rs) => { pts.r = rs; F.push(pts); };
  // the first finger along the frame and in through the guard, its pad on the trigger
  finger([[W + r + 0.003, -0.083, 0.101], [W + r * 0.72, -0.0765, 0.036], [0.0235, -0.0765, -0.0085], [-0.0135, -0.0775, -0.0095]], [r * 1.02, r * 0.94, r * 0.82, r * 0.7]);
  // the other three one under the other: along the right side, across the front, their ends flat on the left
  for (let i = 0; i < 3; i++) { const y = -0.1192 - i * 0.0262, z = front(y), k = i === 2 ? 0.9 : 1, q = r * k; finger([[W + q + 0.004, y + 0.0085, z + 0.056 - i * 0.004], [W + q * 0.72, y + 0.0008, z + 0.0005], [-W * 0.66, y - 0.0005, z - q * 0.92], [-(W + q * 0.72), y + 0.001, z + 0.0215 - i * 0.002]], [q, q * 0.97, q * 0.92, q * 0.8]); }
  const thumb = [[0.018, -0.104, 0.172], [-0.018, -0.0755, 0.1465], [-(W + 0.0128), -0.0795, 0.1015], [-(W + 0.0112), -0.0885, 0.0605]]; thumb.r = [0.0205, 0.0172, 0.0152, 0.0122]; // over the web and forward along the left, above the fingers' ends
  const wrist = [0.016, -0.106, 0.222], bones = F.map((f, i) => cap([f[0][0] - 0.0015, f[0][1], f[0][2] + 0.002], [0.0245 - i * 0.0025, -0.0905 - i * 0.0125, 0.193], 0.0148, 0.0185)); // the back of the hand
  const caps = (l) => l.slice(1).map((q, j) => cap(l[j], q, l.r[j], l.r[j + 1])), FC = F.map(caps), TC = caps(thumb);
  const solid = [cap([0.002, -0.0895, 0.158], [0.012, -0.106, 0.205], 0.0215, 0.0255), cap([0.014, -0.146, 0.1655], [0.014, -0.115, 0.207], 0.0185, 0.0245), cap([0.014, -0.107, 0.193], [0.016, -0.106, 0.224], 0.0275, 0.0365), cap([0.03, -0.1, 0.128], [0.026, -0.138, 0.142], 0.014, 0.0165)]; // ball of the thumb, heel, wrist, the palm down the right side
  return (x, y, z) => {
    let d = 9; for (const f of bones) d = smin(d, f(x, y, z), 0.012); for (const f of solid) d = smin(d, f(x, y, z), 0.018); if (d > 0.12) return d;
    let f = 9, t = 9, base = 9; for (const s of FC) { let q = 9; for (const c of s) q = smin(q, c(x, y, z), 0.005); f = smin(f, q, 0.0026); } for (const c of TC) t = smin(t, c(x, y, z), 0.006);
    d = smin(d, f, 0.011); d = smin(d, t, 0.013);
    for (const s of F) base = min(base, hypot(x - s[0][0] - 0.004, y - s[0][1], (z - s[0][2]) * 0.8) - 0.0142); d = smin(d, base, 0.006); // the moulded knuckles
    d -= 0.0026 * ss(0.004, 0, rect(z - 0.15, y + 0.105, 0.026, 0.026, 0.01)) * ss(0.03, 0.037, x); // the pad on the back
    d += 0.0011 * crease((z * 0.8 - y) / 0.012 + noise(x * 60, y * 60, z * 60) * 0.5) * G(hypot(x + 0.01, y + 0.085, z - 0.165), 0.028); // the glove drawn into folds at the root of the thumb
    return smax(d, 0.0005 - gun(x, y, z), 0.0012);
  };
})();

// ---------------- what he carries ----------------
const bend = (x) => 0.95 * x * x;
const plate = (c, w, h, t) => (x, y, z) => { const s = sign(c[2]), Z = z - c[2] + s * bend(x), v = y - c[1], cut = (abs(x) - w + 0.045) * 0.75 + (v - h + 0.05) * 0.66 - 0.038; const a = abs(x) - w + 0.02, b = abs(v) - h + 0.02, q = hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - 0.02; return smax(smax(q, cut, 0.02), abs(Z) - t - 0.004 * G(x, 0.09) * G(v, 0.12), 0.014); };
const frontBag = plate([0, 1.325, -0.158], 0.142, 0.172, 0.018), backBag = plate([0, 1.33, 0.156], 0.145, 0.178, 0.018);
const straps = on(torso0, 0.013, (x, y, z) => max(abs(abs(x) - 0.106 - 0.1 * max(0, y - 1.55)) - 0.033, 1.43 - y), 0.012);
const vest = (x, y, z) => { let d = smin(smin(frontBag(x, y, z), backBag(x, y, z), 0.01), smin(straps(x, y, z), smax(torso0(x, y, z) - 0.021, abs(y - 1.225) - 0.068, 0.012), 0.012), 0.014); if (d > 0.03) return d;
  d += 0.0016 * lumps(x, y, z, 22); for (let i = 0; i < 3; i++) d += 0.0022 * G(y - 1.18 - i * 0.045, 0.003) * ss(0.13, 0.16, abs(x)); return d; }; // (the cummerbund's rows)
const webbed = (x, y, x0, x1, ys) => { let d = 9; for (const v of ys) d = min(d, max(abs(y - v) - 0.0115, x0 - x, x - x1)); return d; };
const tack = (x, w) => { const t = ((x / w) % 1 + 1) % 1; return G(min(t, 1 - t) * w, 0.0025); }; // sewn down every so often
const vestWeb = (x, y, z) => { const b = min(frontBag(x, y, z), backBag(x, y, z)); return smax(b - 0.0036 + 0.0026 * tack(x, 0.038), max(webbed(x, y, -0.118, 0.118, [1.2, 1.238, 1.276, 1.314, 1.352, 1.39, 1.428]), 0.11 - abs(z)), 0.0016); };
const MX = [-0.099, -0.033, 0.033, 0.099], mz = (x) => -0.2 + bend(x);
const mags = any(...MX.map((x) => { const l = box([x, 1.312, mz(x)], [0.0265, 0.058, 0.0115], 0.003, 0.04), t = box([x, 1.371, mz(x) + 0.001], [0.0285, 0.0065, 0.0135], 0.003, 0.04); return (a, b, c) => min(l(a, b, c) + 0.0012 * G(((b * 1 + 1) % 0.011) - 0.0055, 0.0018), t(a, b, c)); }));
const magPouch = (x, y, z) => { let d = 9; for (const m of MX) d = min(d, box([m, 1.255, mz(m) - 0.001], [0.0305, 0.066, 0.0185], 0.009, 0.03)(x, y, z)); d += 0.0014 * lumps(x, y, z, 30); d -= 0.0025 * G(y - 1.316, 0.0035); return d; };
const pouchWeb = (x, y, z) => { let d = 9; for (const m of MX) d = min(d, box([m, 1.255, mz(m) - 0.001], [0.0305, 0.066, 0.0185], 0.009, 0.03)(x, y, z)); return smax(d - 0.0034 + 0.001 * tack(x, 0.033), max(webbed(x, y, -0.127, 0.127, [1.222, 1.262]), z + 0.2 - bend(x)), 0.0014); };
const bungee = (x, y, z) => { let d = 9; for (const m of MX) d = min(d, cap([m, 1.318, mz(m) - 0.021], [m, 1.38, mz(m) - 0.0135], 0.0024)(x, y, z), cap([m, 1.38, mz(m) - 0.0135], [m, 1.384, mz(m) + 0.012], 0.0024)(x, y, z), box([m, 1.33, mz(m) - 0.021], [0.005, 0.013, 0.0022], 0.002)(x, y, z)); return d; };
const admin = (x, y, z) => { const b = box([0.0, 1.438, -0.188], [0.074, 0.036, 0.0125], 0.009, 0.06)(x, y, z - bend(x)); return b + 0.0025 * G(y - 1.462, 0.0022) + 0.0012 * lumps(x, y, z, 26); };
const gadgets = any(box([0.06, 1.462, -0.206], [0.017, 0.021, 0.0095], 0.004, 0.06, -0.1), cap([-0.088, 1.452, -0.203], [-0.03, 1.452, -0.206], 0.0105), cap([-0.098, 1.452, -0.202], [-0.088, 1.452, -0.203], 0.0135), box([0.115, 1.47, -0.166], [0.011, 0.024, 0.009], 0.004, 0.1, -0.2), chain([[0.062, 1.442, -0.21], [0.09, 1.41, -0.212], [0.128, 1.42, -0.19], [0.15, 1.43, -0.16]], 0.0028));
const RAD = [0.168, 1.29, -0.128];
const radioPouch = melt(0.004, box(RAD, [0.031, 0.07, 0.023], 0.01, 0, -0.62), box([0.226, 1.232, -0.01], [0.0165, 0.056, 0.047], 0.012), box([-0.226, 1.232, 0.0], [0.0165, 0.056, 0.05], 0.012), box([-0.226, 1.275, 0.0], [0.0185, 0.017, 0.052], 0.007), box([-0.166, 1.255, -0.13], [0.03, 0.045, 0.022], 0.014, 0, 0.62), box([-0.166, 1.287, -0.131], [0.0315, 0.014, 0.0235], 0.006, 0, 0.62));
const radio = any(box([RAD[0], 1.37, RAD[2]], [0.026, 0.035, 0.017], 0.005, 0, -0.62), cap([RAD[0] + 0.012, 1.4, RAD[2] + 0.008], [RAD[0] + 0.012, 1.425, RAD[2] + 0.008], 0.0065), cap([RAD[0] - 0.012, 1.4, RAD[2] - 0.008], [RAD[0] - 0.012, 1.42, RAD[2] - 0.008], 0.008), chain([[RAD[0] + 0.012, 1.42, RAD[2] + 0.008], [RAD[0] + 0.02, 1.49, RAD[2] + 0.03], [RAD[0] + 0.024, 1.545, RAD[2] + 0.06]], 0.0042));

// belt, holster
const placket = (x, y, z) => { const b = shirt(x, y, z); let d = smax(b - 0.0032, max(abs(x) - 0.017, abs(y - 1.32) - 0.24, z), 0.002); // the buttoned front, and two pockets on the chest
  for (let i = 0; i < 5; i++) { const X = hypot(x, y - 1.14 - i * 0.085); if (X < 0.02) d = min(d, smax(b - 0.0052, max(X - 0.0055, z), 0.001)); }
  const u = abs(x) - 0.094; d = min(d, smax(b - 0.0065, max(rect(u, y - 1.4, 0.05, 0.057, 0.008), z), 0.005)); d = smin(d, smax(b - 0.0095, max(rect(u, y - 1.446, 0.053, 0.018, 0.005), z), 0.003), 0.002); return d; };
const belt0 = (x, y, z) => smin(torso0(x, y, z), hips0(x, y, z), 0.02);
const belt = (x, y, z) => { const b = belt0(x, y, z), d = smax(b - 0.0178, abs(y - 1.043) - 0.0255, 0.008); return d - 0.002 * ss(0.012, 0.0095, abs(y - 1.043)); };
const buckle = any(box([0, 1.043, -0.14], [0.026, 0.0185, 0.0055], 0.004), box([0, 1.043, -0.1455], [0.012, 0.0125, 0.004], 0.003));
const beltPouch = (x, y, z) => { let d = any(box([-0.146, 1.035, -0.118], [0.0185, 0.041, 0.0145], 0.007, 0, 0.85), box([-0.108, 1.035, -0.143], [0.0185, 0.041, 0.0145], 0.007, 0, 0.42), box([-0.192, 1.0, 0.05], [0.021, 0.052, 0.048], 0.017, 0, 0.12), box([-0.198, 1.038, 0.05], [0.022, 0.017, 0.05], 0.008, 0, 0.12), box([-0.085, 1.025, 0.158], [0.05, 0.04, 0.024], 0.016, 0, -0.32), box([0.075, 1.03, 0.16], [0.06, 0.036, 0.0245], 0.015, 0, 0.26))(x, y, z); return d + 0.0014 * lumps(x, y, z, 28) + 0.002 * G(y - 1.04, 0.002) * ss(0.12, 0.14, z); };
const beltMags = any(box([-0.146, 1.075, -0.118], [0.0125, 0.024, 0.0095], 0.003, 0, 0.85), box([-0.108, 1.075, -0.143], [0.0125, 0.024, 0.0095], 0.003, 0, 0.42));
const HS = -0.1;
const holster = melt(0.006, box([0.2135, 0.868, -0.002], [0.0165, 0.072, 0.031], 0.012, HS, 0, 0.04), box([0.215, 0.92, 0.0], [0.0195, 0.028, 0.037], 0.009, HS, 0, 0.04), box([0.2, 0.9, 0.004], [0.007, 0.06, 0.042], 0.006, 0, 0, 0.04), box([0.196, 0.99, 0.006], [0.0055, 0.06, 0.019], 0.004, 0, 0, 0.12));
const pistol = any(box([0.2165, 0.962, -0.012], [0.0105, 0.024, 0.0165], 0.004, HS), box([0.2165, 0.963, 0.03], [0.0125, 0.034, 0.0175], 0.007, -0.95), box([0.2165, 0.984, 0.002], [0.0095, 0.006, 0.026], 0.003, HS));
const legStrap = on(pants0, 0.0125, (x, y, z) => max(min(abs(y - 0.862 - 0.12 * (x - 0.1)) - 0.0125, 9), 0.0 - x), 0.004);

// the pack
const pk = (x, y, z) => { const v = y - 1.345; let d = box([0, 1.345, 0.252], [0.143, 0.208, 0.064], 0.042, -0.035)(x, y, z); if (d > 0.05) return d; d -= 0.012 * max(0, 1 - (x / 0.15) ** 2) * max(0, 1 - (v / 0.22) ** 2) * ss(0.2, 0.3, z);
  d += 0.0045 * lumps(x, y, z, 12) - 0.004 * crease((y + 0.5 * abs(x)) / 0.055 + lumps(x, y, z, 7)) * ss(0.1, 0.14, abs(x)) * ss(0.3, 0.24, z); for (const s of [1.415, 1.23]) d += 0.0065 * G(y - s, 0.016) * ss(0.33, 0.3, z); return d; };
const pkFront = (x, y, z) => { const a = box([0, 1.268, 0.334], [0.112, 0.116, 0.0235], 0.02, -0.03)(x, y, z) - 0.006 * max(0, 1 - (x / 0.12) ** 2) * max(0, 1 - ((y - 1.268) / 0.12) ** 2), b = box([0, 1.462, 0.317], [0.104, 0.047, 0.02], 0.018, -0.2)(x, y, z) - 0.004 * G(x, 0.07) * G(y - 1.462, 0.03); let d = min(a, b); if (d > 0.03) return d; d += 0.0028 * lumps(x, y, z, 16);
  d += 0.0038 * G(rect(x, y - 1.262, 0.103, 0.1, 0.03), 0.0024) * ss(1.27, 1.3, y) * ss(0.325, 0.335, z); d += 0.0036 * G(y - 1.487 + 0.004 * cos(x * 20), 0.0022) * ss(0.092, 0.085, abs(x)) * ss(0.3, 0.32, z); return d; };
const pkSide = both(any(box([0.152, 1.235, 0.245], [0.018, 0.088, 0.044], 0.016), box([0.153, 1.31, 0.245], [0.0195, 0.0065, 0.0455], 0.005)));
const pack = (x, y, z) => { const d = smin(smin(pk(x, y, z), pkFront(x, y, z), 0.006), pkSide(x, y, z) + 0.002 * lumps(x, y, z, 20), 0.006); return smin(d, smax(pk(x, y, z) - 0.0065, 1.497 - y - 0.12 * (z - 0.2), 0.006), 0.002); };
const packWeb = (x, y, z) => smax(pkFront(x, y, z) - 0.0042 + 0.003 * tack(x, 0.038), max(webbed(x, y, -0.093, 0.093, [1.195, 1.232, 1.269, 1.306]), 0.335 - z), 0.0016);
const packStraps = (x, y, z) => { const b = min(pk(x, y, z), pkSide(x, y, z)), f = pkFront(x, y, z); let d = smax(min(b, f) - 0.0035, max(min(abs(y - 1.415), abs(y - 1.159)) - 0.0105, 0.2 - z), 0.0018); return d; };
const packBits = any(both(any(box([0.148, 1.415, 0.292], [0.0062, 0.0155, 0.0185], 0.003), box([0.128, 1.159, 0.306], [0.014, 0.014, 0.006], 0.003, 0, 0.7))), both(cap([0.088, 1.485, 0.338], [0.092, 1.452, 0.346], 0.0032)), cap([0.1, 1.33, 0.363], [0.101, 1.292, 0.368], 0.0032));
const handle = (x, y, z) => { const t = x / 0.05, yy = 1.572 + 0.017 * (1 - t * t); return smax(hypot((y - yy) * 0.9, max(abs(z - 0.228) - 0.009, 0)) - 0.0055, abs(x) - 0.056, 0.004); };
const under = (x, y, z) => min(straps(x, y, z), torso0(x, y, z));
const close = (f) => (x, y, z) => f(x, y, z + 0.024); // (all of the pack is drawn a little clear of him, then laid against his back)
const harness = (x, y, z) => { const d = on(under, 0.0115, (x, y) => max(abs(abs(x) - 0.109 - 0.1 * max(0, y - 1.55)) - 0.0265, 1.4 - y), 0.009)(x, y, z); return d + 0.0012 * lumps(x, y, z, 26) - 0.0018 * G(abs(abs(x) - 0.109 - 0.1 * max(0, y - 1.55)) - 0.02, 0.003); };
const harnessWeb = (x, y, z) => { const c = 0.109 + 0.1 * max(0, y - 1.55); return min(smax(harness(x, y, z) - 0.0028, max(abs(abs(x) - c) - 0.0095, 1.41 - y), 0.0015), smax(harness(x, y, z) - 0.0055, max(abs(abs(x) - c) - 0.0165, abs(y - 1.472) - 0.0125, z), 0.003)); };
const velcro = (x, y, z) => smax(pkFront(x, y, z) - 0.003, max(rect(x, y - 1.447, 0.042, 0.02, 0.004), 0.31 - z), 0.0015);

// the cloth about his neck: three turns of it, the knot tucked in, the end hanging in front
const scarf = (x, y, z) => { const a = atan2(x, -z), turn = (yc, rx, rz, r, tilt, p) => { const Z = z - 0.012, k = hypot(x / rx, Z / rz), l = hypot(x, Z) * (1 - 1 / max(k, 1e-3)), yy = y - yc - tilt * Z - 0.005 * sin(a * 2 + p); return hypot(l, yy * 0.8) - r * (1 + 0.16 * noise(x * 22 + p, y * 12, z * 22)); };
  let d = smin(smin(turn(1.588, 0.094, 0.082, 0.03, 0.12, 0), turn(1.622, 0.083, 0.08, 0.0265, 0.2, 2), 0.009), turn(1.652, 0.0735, 0.0765, 0.0205, 0.24, 4), 0.008);
  d = smin(d, box([0.004, 1.545, -0.118], [0.062 - 0.4 * max(0, 1.56 - y), 0.05, 0.014], 0.012, 0.42)(x, y, z), 0.03); if (d > 0.03) return d;
  return d + 0.0042 * -crease((y + 0.012 * sin(a * 3) - 0.13 * z) / 0.0165 + 1.1 * lumps(x, y, z, 13)) + 0.002 * lumps(x, y, z, 30); };

// ---------------- the head ----------------
const HC = [0, H + 0.236, 0.008], dome0 = (x, y, z) => { const v = y - HC[1], b = v > 0 ? 0.137 : 0.4, X = x / 0.1165, Y = v / b, Z = (z - HC[2]) / 0.142, k0 = (abs(X) ** 2.25 + abs(Y) ** 2.25 + abs(Z) ** 2.25) ** (1 / 2.25), k1 = hypot(X / 0.1165, Y / b, Z / 0.142); return k1 < 1e-6 ? -0.1 : k0 * (k0 - 1) / k1; };
// The helmet: a bare hard shell cut high over the ears, long rails down its sides, the skeleton mount in front, and a headset hung from
// the back of the rails. Measures on the shell: how far round it (from the front, or from the side) along its surface, and height.
const edge = (x, z) => { const t = atan2(abs(x), -(z - HC[2])); return H + 0.226 + 0.012 * ss(0.35, 1.0, t) + 0.011 * ss(0.98, 1.2, t) - 0.082 * ss(1.76, 2.08, t); }; // over the brow, high above the ears, low on the neck
const round = (x, z) => atan2(x, -(z - HC[2])) * 0.13, along = (x, z) => atan2(z - HC[2], abs(x)) * 0.13;
const shell = (x, y, z) => { const d = dome0(x, y, z); return smax(smax(d, edge(x, z) - y, 0.005), -d - 0.0115, 0.003) - 0.0012 * G(y - edge(x, z) - 0.006, 0.006); };
const rim = (x, y, z) => smax(abs(dome0(x, y, z) + 0.0055) - 0.0072, abs(y - edge(x, z) + 0.0012) - 0.0026, 0.002);
const padding = (x, y, z) => smax(smax(dome0(x, y, z) + 0.011, -dome0(x, y, z) - 0.026, 0.004), edge(x, z) + 0.0025 - y, 0.004);
const loops = on(dome0, 0.0031, (x, y, z) => { const v = y - H, w = abs(round(x, z)), u = along(x, z), q = abs(v - 0.293), back = 0.408 - w;
  return min(max(q - 0.026, abs(w - 0.089 + 0.55 * q - 0.007) - 0.0185, z), // a chevron on each side of the brow
    max(abs(v - 0.336) - 0.0155, abs(u + 0.004 + 0.5 * (v - 0.336)) - 0.027 + 0.5 * (v - 0.336), 0.03 - abs(x)), max(abs(v - 0.318) - 0.021, abs(back - 0.092 + 0.5 * (v - 0.318)) - 0.0185, -z), // over the rail, and behind it
    max(rect(x, z - 0.012, 0.0215, 0.062, 0.006), H + 0.33 - y), max(rect(abs(x) - 0.043, z - 0.018, 0.0125, 0.04, 0.005), H + 0.33 - y), max(rect(x, v - 0.316, 0.036, 0.013, 0.004), 0.03 - z)); }, 0.0012);
const battery = (x, y, z) => { const d = smax(dome0(x, y, z) - 0.0225, max(rect(x, y - H - 0.262, 0.045, 0.0275, 0.009), 0.02 - z), 0.009); return smin(d, smax(dome0(x, y, z) - 0.0255, max(rect(x, y - H - 0.279, 0.047, 0.0125, 0.005), 0.02 - z), 0.005), 0.0015) + 0.001 * lumps(x, y, z, 30); };
const seg2 = (u, v, a, b, c, d, r) => { const x = c - a, y = d - b, t = min(1, max(0, ((u - a) * x + (v - b) * y) / (x * x + y * y))); return hypot(u - a - x * t, v - b - y * t) - r; };
const rails = (x, y, z) => { const b = dome0(x, y, z); if (b > 0.03 || abs(x) < 0.03) return max(b - 0.012, 0.03 - abs(x)); const u = along(x, z), v = y - H, q = v - 0.2765 + 0.06 * u;
  const body = rect(u - 0.008, q, 0.052, 0.0195, 0.007), lobe = seg2(u, v, -0.066, 0.2645, -0.035, 0.271, 0.0165), tail = min(seg2(u, v, 0.05, 0.268, 0.0715, 0.24, 0.0125), seg2(u, v, 0.0715, 0.24, 0.0805, 0.19, 0.0115)), all = smin(smin(body, lobe, 0.02), tail, 0.014);
  let d = smax(b - 0.0062, all, 0.0035); const ladder = rect(u - 0.012, abs(q) - 0.0128, 0.043, 0.0048, 0.002); d = smin(d, smax(b - 0.0108, ladder, 0.002), 0.0015); // two raised ladders along it
  const step = ((u + 0.5) % 0.0125) - 0.00625, inside = abs(u - 0.012) - 0.038; d = smax(d, -smax(-(b - 0.0062), max(rect(step, abs(q) - 0.0128, 0.0027, 0.0024, 0.0008), inside), 0.001), 0.001); // their slots
  return smax(d, -smax(-(b - 0.0022), max(rect(step, q, 0.0018, 0.0062, 0.001), inside), 0.001), 0.001); }; // and the ones between them
const bolts = (x, y, z) => { const b = dome0(x, y, z), v = y - H, u = along(x, z), w = round(x, z); let k = min(hypot(u + 0.066, v - 0.2645) - 0.0078, hypot(u - 0.0795, v - 0.2) - 0.0042); if (z < 0) k = min(k, hypot(abs(w) - 0.0405, v - 0.2985) - 0.0062, hypot(w, v - 0.341) - 0.006); return smax(b - (hypot(u + 0.066, v - 0.2645) < 0.02 ? 0.0098 : 0.0082), k, 0.0025) + 0.0016 * G(k + 0.005, 0.0016); };
const shroud = (x, y, z) => { const b = dome0(x, y, z); if (b > 0.04 || z > 0) return max(b - 0.012, z); const w = abs(round(x, z)), v = y - H, half = 0.0285 - 0.13 * (v - 0.262), frame = rect(w, v - 0.2925, half, 0.0325, 0.006), hole = rect(w, v - 0.2935, half - 0.0085, 0.0195, 0.004);
  const wing = smin(seg2(w, v, 0.012, 0.312, 0.0405, 0.2985, 0.0095), seg2(w, v, 0.0405, 0.2985, 0.022, 0.268, 0.0062), 0.006), top = seg2(w, v, 0, 0.318, 0, 0.341, 0.0095);
  let d = smax(b - 0.0048, max(smin(smin(frame, wing, 0.008), top, 0.01), -hole), 0.003); d = smin(d, smax(b - 0.0105, max(frame + 0.002, -hole), 0.003), 0.002); // plate, and the frame standing on it
  return min(smin(d, smax(b - 0.0135, max(rect(w, v - 0.265, 0.024, 0.0055, 0.002), -9), 0.002), 0.002), box([0, H + 0.2925, -0.138], [0.0125, 0.0165, 0.0085], 0.003, -0.25)(x, y, z)); };
const at2 = (w, v, out) => { let lo = 0.06, hi = 0.2; const a = w / 0.13; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; dome0(sin(a) * m, H + v, HC[2] - cos(a) * m) < out ? (lo = m) : (hi = m); } return [sin(a) * lo, H + v, HC[2] - cos(a) * lo]; }; // a point `out` off the shell
const cords = both(any(chain([at2(0.0385, 0.309, 0.009), at2(0.034, 0.298, 0.0125), at2(0.0325, 0.28, 0.012)], 0.0021), chain([at2(0.0415, 0.306, 0.009), at2(0.0375, 0.296, 0.0125), at2(0.0345, 0.28, 0.012)], 0.0021)));
const clips = both(any(chain([at2(0.0335, 0.282, 0.012), at2(0.033, 0.268, 0.0115)], 0.0036), chain([at2(0.036, 0.322, 0.007), at2(0.042, 0.317, 0.014), at2(0.041, 0.307, 0.0145), at2(0.036, 0.309, 0.0125)], 0.0019)));
const skull = ell([0, H + 0.2, 0.002], 0.082, 0.15, 0.105);
const nape = any(on(skull, 0.0115, (x, y, z) => max(rect(x, y - H - 0.146, 0.052, 0.0195, 0.012), 0.03 - z), 0.006), (x, y, z) => smax(hypot(x, y - H - 0.146) - 0.0135 - 0.0006 * cos(atan2(x, y) * 14), abs(z - 0.111) - 0.0075, 0.003));
// the headset: cups like eggs on end, broad above and narrower below, each on an arm that swings round from the back of the rail
const egg = (y, z, a, b) => { const v = (y - H - 0.191) / b, u = (z - 0.015 + 0.0035 * v) / (a * (1 - 0.13 * ss(0.1, -1, v))); return (((abs(u) ** 2.2 + abs(v) ** 2.2) ** (1 / 2.2)) - 1) * (a + b) / 2; };
const cup = both((x, y, z) => { const k = egg(y, z, 0.0425, 0.055); if (k > 0.03 || x < 0.07) return max(k, 0.085 - x); const v = y - H - 0.191, w = z - 0.015, low = v + 0.012 - 0.25 * w; let d = smax(k, abs(x - 0.1125) - 0.0125 - 0.0085 * (1 - ss(-0.036, 0.004, k)) , 0.013);
  d -= 0.0032 * ss(0.0015, -0.0015, low) * ss(0.104, 0.112, x) * ss(0.002, -0.003, k); // the lower half stands out a step
  d = smin(d, smax(hypot(v + 0.002, w - 0.01) - 0.0165, abs(x - 0.128) - 0.0085, 0.005), 0.006); // the boss of the arm
  d += 0.0016 * G(hypot(v + 0.028, w - 0.012) - 0.0075, 0.0014) * ss(0.12, 0.126, x); return d + 0.0014 * G(x - 0.1035, 0.0014); });
const arm = both((x, y, z) => { const v = y - H, k = hypot(v - 0.19, z - 0.026); let d = smax(k - 0.0115, abs(x - 0.139) - 0.006, 0.003); d = smax(d, -smax(k - 0.0075, 0.1415 - x, 0.002), 0.002); // the knob, hollow at its middle
  d = smin(d, box([0.1385, H + 0.195, 0.047], [0.0042, 0.0072, 0.018], 0.003, 0, 0.16)(x, y, z), 0.004); return smin(d, any(box([0.1275, H + 0.2015, 0.0725], [0.0072, 0.0145, 0.017], 0.004, 0, 0.62), box([0.1145, H + 0.2055, 0.081], [0.0135, 0.0095, 0.0095], 0.003, 0, 0.62))(x, y, z), 0.002); });
const armBolts = both(any((x, y, z) => smax(hypot(y - H - 0.19, z - 0.026) - 0.0042, abs(x - 0.1395) - 0.0035, 0.0015), ell([0.1335, H + 0.21, 0.0765], 0.0035, 0.0034, 0.0034), ell([0.1335, H + 0.194, 0.0765], 0.0035, 0.0034, 0.0034), box([0.1345, H + 0.1625, -0.008], [0.0028, 0.0092, 0.0068], 0.0026)));
const foam = both((x, y, z) => { const k = egg(y, z, 0.0412, 0.0535); return min(hypot(k + 0.0115, (x - 0.0915) * 1.05) - 0.0112, smax(k + 0.008, abs(x - 0.0985) - 0.0045, 0.002)); });
const lead = [[0.119, 0.143, -0.013], [0.118, 0.1345, -0.034], [0.108, 0.127, -0.066], [0.089, 0.1205, -0.096], [0.066, 0.1185, -0.115]].map(([x, y, z]) => [-x, H + y, z]);
const mic = any(chain(lead, 0.0031), cap(lead[0], [-0.1195, H + 0.147, -0.004], 0.0062), chain([[0.116, H + 0.142, 0.03], [0.118, H + 0.09, 0.045], [0.12, 1.62, 0.03], [0.125, 1.585, -0.01]], 0.0026));
const muff = melt(0.006, cap([-0.068, H + 0.1185, -0.1145], [-0.0415, H + 0.1195, -0.1265], 0.0092, 0.0108));
// the chin strap: webbing laid flat against the jaw. a point, where it goes, half its width
const strip = (a, b, w, t) => { const L = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...L), u = L.map((q) => q / l), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; let n = [m[0], 0, m[2]]; const k = n[0] * u[0] + n[2] * u[2]; n = [n[0] - k * u[0], -k * u[1], n[2] - k * u[2]]; const c = hypot(...n); n = n.map((q) => q / c); const e = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
  return (x, y, z) => { x -= m[0]; y -= m[1]; z -= m[2]; const p = abs(x * u[0] + y * u[1] + z * u[2]) - l / 2 - 0.001, q = abs(x * n[0] + y * n[1] + z * n[2]) - t, r = abs(x * e[0] + y * e[1] + z * e[2]) - w; return hypot(max(p, 0), max(q, 0), max(r, 0)) + min(max(p, q, r), 0) - 0.0006; }; };
const HP = (l) => l.map(([x, y, z]) => [x, H + y, z]), spline = (P, n) => { const o = []; for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)], t = j / n; o.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); } o.push(P[P.length - 1]); return o; };
const ribbon = (P, w, t, n = 3) => { const q = spline(HP(P), n); return any(...q.slice(1).map((b, i) => strip(q[i], b, w, t))); };
const chinStraps = both(any(ribbon([[0.1, 0.25, -0.05], [0.0905, 0.2, -0.052], [0.0865, 0.16, -0.047], [0.0845, 0.128, -0.036]], 0.0072, 0.0011), ribbon([[0.0885, 0.19, 0.078], [0.0885, 0.16, 0.045], [0.0865, 0.14, 0.005], [0.0845, 0.128, -0.036]], 0.0072, 0.0011),
  ribbon([[0.0845, 0.128, -0.034], [0.0805, 0.111, -0.052], [0.0665, 0.0965, -0.081], [0.0385, 0.0905, -0.102], [0, 0.0895, -0.1095]], 0.0078, 0.0011, 4), ribbon([[0.0805, 0.111, -0.05], [0.0665, 0.088, -0.07], [0.0375, 0.076, -0.085], [0, 0.0735, -0.09]], 0.0062, 0.0011, 4)));
const lock = (a, b, w, l) => { const o = strip(a, b, w, 0.0026), i1 = strip(a, b, w * 0.62, 0.006); return (x, y, z) => smax(o(x, y, z), -(i1(x, y, z) + l), 0.001); };
const sliders = both(any(lock(...HP([[0.0905, 0.199, -0.0525], [0.0878, 0.178, -0.0505]]), 0.0098, 0.0045), strip(...HP([[0.0858, 0.13, -0.034], [0.0822, 0.1125, -0.0535]]), 0.0092, 0.0032), lock(...HP([[0.0885, 0.1525, 0.032], [0.0872, 0.1435, 0.014]]), 0.0092, 0.0045)));

// ---------------- bones ----------------
const spine = (x, y) => { const t = ss(1.02, 1.2, y); return [['hips', 1 - t], ['torso', t]]; };
const legW = (x, y) => { const k = ss(0.985, 0.835, y), r = ss(-0.035, 0.035, x), n = ss(0.545, 0.435, y), a = ss(0.17, 0.085, y); if (y < 0.6) { const q = x > 0 ? 'R' : 'L'; return [['hp' + q, 1 - n], ['kn' + q, n * (1 - a)], ['an' + q, n * a]]; } return [['hips', 1 - k], ['hpR', k * r], ['hpL', k * (1 - r)]]; };
const armW = (q) => (x, y) => { const e = ss(1.28, 1.15, y), h = ss(0.972, 0.915, y); return [['sh' + q, 1 - e], ['el' + q, e * (1 - h)], ['ha' + q, e * h]]; };
const only = (b) => () => [[b, 1]];
const trunkW = (x, y) => { const k = 0.4 * ss(0.15, 0.27, abs(x)) * ss(1.4, 1.48, y), l = spine(x, y); return k ? [['torso', 1 - k], [x > 0 ? 'shR' : 'shL', k]] : l; };
const neckW = (x, y) => { const t = 0.55 * ss(1.6, 1.675, y); return [['torso', 1 - t], ['head', t]]; };
const hangW = (x, y) => { const t = ss(1.03, 0.94, y); return [['hips', 1 - t], [x > 0 ? 'hpR' : 'hpL', t]]; };

// ---------------- the parts ----------------
// name: [solid, bounds x0 y0 z0 x1 y1 z1, grid, how far the mesh may stray, bones, what shades it, side]
const B = (...b) => b, P = {};
const put = (name, f, b, h, err, w, group, more = {}) => { P[name] = { f, b, h, err, w, group, ...more }; };
const mirror = (f) => (x, y, z) => f(-x, y, z);
put('shirt', shirt, B(-0.31, 1.0, -0.17, 0.31, 1.69, 0.17), 0.0062, 0.0011, trunkW, 'body', { inside: vest });
put('placket', placket, B(-0.16, 1.08, -0.17, 0.16, 1.57, -0.06), 0.0032, 0.0009, trunkW, 'body', { inside: (x, y, z) => shirt(x, y, z) + 0.001, deep: 0.004 });
put('pants', pants, B(-0.24, 0.14, -0.17, 0.24, 1.115, 0.18), 0.0052, 0.0011, legW, 'body');
put('kneeCloth', kneeCloth, B(-0.2, 0.34, -0.12, 0.2, 0.6, 0.06), 0.005, 0.0012, legW, 'body');
put('kneePad', kneePad, B(-0.18, 0.39, -0.13, 0.18, 0.58, 0.02), 0.0035, 0.0008, legW, 'body');
put('boot', boot, B(-0.17, 0, -0.23, 0.17, 0.3, 0.1), 0.0042, 0.001, legW, 'body', { inside: pants0, deep: 0.012 });
put('sole', sole, B(-0.17, -0.004, -0.23, 0.17, 0.05, 0.1), 0.0035, 0.0009, legW, 'body');
put('toeCap', toeCap, B(-0.16, 0, -0.23, 0.16, 0.07, -0.12), 0.0035, 0.001, legW, 'body');
put('laces', laces, B(-0.14, 0.08, -0.13, 0.14, 0.21, 0.01), 0.0024, 0.0008, legW, 'body');
for (const q of ['R', 'L']) { const m = q === 'R' ? (f) => f : mirror, bb = (x0, y0, z0, x1, y1, z1) => (q === 'R' ? B(x0, y0, z0, x1, y1, z1) : B(-x1, y0, z0, -x0, y1, z1)), w = armW(q), g = 'arm' + q, sl = (x, y, z) => sleeve(x, y, z); // (his left arm is his right one seen in a mirror)
  put('sleeve' + q, m(sl), bb(0.12, 0.97, -0.09, 0.32, 1.64, 0.11), 0.0048, 0.001, w, g);
  put('patch' + q, m(patch), bb(0.24, 1.36, -0.06, 0.32, 1.44, 0.08), 0.003, 0.0008, w, g);
  put('cuff' + q, m(cuff), bb(0.14, 0.97, -0.07, 0.29, 1.06, 0.08), 0.0036, 0.0008, w, g);
  put('fore' + q, m(forearm), bb(0.16, 0.89, -0.05, 0.27, 1.06, 0.06), 0.0045, 0.0008, w, g);
  put('gauntlet' + q, m(gauntlet), bb(0.16, 0.89, -0.05, 0.27, 0.99, 0.06), 0.0032, 0.0008, w, g);
  const sx = q === 'R' ? -1 : 1, SC = 0.84, at = [(q === 'R' ? 0.215 : -0.215) - sx * WR[0] * SC, 0.935 - WR[1] * SC, 0.01 - 0.01 - WR[2] * SC], tf = (f) => (x, y, z) => f((x - at[0]) / SC * sx, (y - at[1]) / SC, (z - at[2]) / SC) * SC, hb = [at[0] - 0.085, at[1] - 0.105, at[2] - 0.105, at[0] + 0.085, at[1] + 0.055, at[2] + 0.075];
  put('glove' + q, tf(hand(fist(q === 'R'), thumb0, true)), hb, 0.0028, 0.0006, only(q === 'R' ? 'fiR' : 'haL'), 'self');
  put('hand' + q, tf(hand(q === 'R' ? pinch : fist(false), q === 'R' ? thumb1 : thumb0, false)), hb, 0.0028, 0.0006, only(q === 'R' ? 'fiR' : 'haL'), 'self');
}
// The same hands and forearms again as he sees them himself, down his sights (src/viewmodel.js), finer as they are close to the eye: the
// hands with what they hold at (0, 0.5, 0), full size; the right arm where it hangs, cut off above the elbow
{ const at = (f, sx) => (x, y, z) => f(x * sx, y - 0.5, z), hb = B(-0.105, 0.37, -0.13, 0.105, 0.59, 0.09);
  for (const [n, f, sx] of [['viewR', hand(fist(true), thumb0, true), -1], ['viewL', hand(fist(false), thumb0, true), 1]]) put(n, at(f, sx), hb, 0.0018, 0.00022, only('torso'), 'self');
  put('viewGripR', (x, y, z) => pistolHand(x, y - 0.5, z), B(-0.062, 0.29, -0.035, 0.08, 0.46, 0.255), 0.0018, 0.00022, only('torso'), 'self'); put('gripR', (x, y, z) => pistolHand(x, y - 0.5, z), B(-0.062, 0.29, -0.035, 0.08, 0.46, 0.255), 0.0032, 0.0007, only('torso'), 'self');
  const w = armW('R'); put('viewSleeve', sleeve, B(0.12, 0.97, -0.09, 0.32, 1.36, 0.11), 0.0027, 0.0004, w, 'armR'); put('viewCuff', cuff, B(0.14, 0.97, -0.07, 0.29, 1.06, 0.08), 0.0019, 0.00028, w, 'armR');
  put('viewFore', forearm, B(0.16, 0.93, -0.05, 0.27, 1.06, 0.06), 0.0026, 0.0003, w, 'armR'); put('viewGauntlet', gauntlet, B(0.16, 0.89, -0.05, 0.27, 0.99, 0.06), 0.0018, 0.00025, w, 'armR'); put('viewWatch', any(watchBand, watchFace), B(0.16, 0.965, -0.05, 0.27, 1.015, 0.06), 0.0015, 0.0002, w, 'armR'); }
put('watch', mirror(any(watchBand, watchFace)), B(-0.27, 0.965, -0.05, -0.16, 1.015, 0.06), 0.0024, 0.0006, armW('L'), 'armL');
put('vest', vest, B(-0.25, 1.13, -0.21, 0.25, 1.73, 0.21), 0.0052, 0.001, spine, 'body');
put('vestWeb', vestWeb, B(-0.13, 1.18, -0.2, 0.13, 1.45, 0.2), 0.0028, 0.0011, spine, 'body', { inside: any(magPouch, close(pk)) });
put('magPouch', magPouch, B(-0.14, 1.18, -0.235, 0.14, 1.33, -0.14), 0.0034, 0.0008, spine, 'body');
put('pouchWeb', pouchWeb, B(-0.14, 1.2, -0.24, 0.14, 1.29, -0.17), 0.0026, 0.0007, spine, 'body');
put('mags', mags, B(-0.14, 1.24, -0.225, 0.14, 1.385, -0.15), 0.0028, 0.0007, spine, 'body', { inside: magPouch, deep: 0.004 });
put('bungee', bungee, B(-0.12, 1.3, -0.235, 0.12, 1.4, -0.15), 0.002, 0.0006, spine, 'body');
put('admin', admin, B(-0.09, 1.39, -0.22, 0.09, 1.49, -0.15), 0.0034, 0.0008, spine, 'body');
put('gadgets', gadgets, B(-0.12, 1.39, -0.23, 0.17, 1.51, -0.14), 0.0024, 0.0006, spine, 'body');
put('radioPouch', radioPouch, B(-0.26, 1.16, -0.17, 0.26, 1.38, 0.07), 0.0038, 0.0009, spine, 'body');
put('radio', radio, B(0.12, 1.32, -0.17, 0.23, 1.56, -0.04), 0.0026, 0.0007, spine, 'body');
put('belt', belt, B(-0.21, 1.01, -0.16, 0.21, 1.08, 0.17), 0.0045, 0.0009, only('hips'), 'body', { inside: any(shirt, pants), deep: 0.006 });
put('buckle', buckle, B(-0.035, 1.015, -0.16, 0.035, 1.07, -0.125), 0.0024, 0.0006, only('hips'), 'body');
put('beltPouch', beltPouch, B(-0.24, 0.93, -0.175, 0.15, 1.09, 0.2), 0.0036, 0.0009, only('hips'), 'body');
put('beltMags', beltMags, B(-0.18, 1.04, -0.17, -0.07, 1.11, -0.09), 0.0028, 0.0008, only('hips'), 'body');
put('holster', holster, B(0.17, 0.78, -0.06, 0.25, 1.06, 0.07), 0.0032, 0.0008, hangW, 'body');
put('pistol', pistol, B(0.19, 0.91, -0.05, 0.24, 1.0, 0.075), 0.0026, 0.0007, only('hpR'), 'body');
put('legStrap', legStrap, B(-0.01, 0.83, -0.15, 0.24, 0.9, 0.16), 0.0032, 0.0009, legW, 'body', { inside: pants, deep: 0.004 });
put('pack', close(pack), B(-0.19, 1.11, 0.16, 0.19, 1.58, 0.39), 0.0054, 0.001, only('torso'), 'body');
put('packWeb', close(packWeb), B(-0.11, 1.17, 0.32, 0.11, 1.33, 0.385), 0.0026, 0.0007, only('torso'), 'body');
put('packStraps', close(packStraps), B(-0.19, 1.13, 0.18, 0.19, 1.43, 0.385), 0.003, 0.0008, only('torso'), 'body');
put('packBits', close(any(packBits, handle)), B(-0.17, 1.12, 0.2, 0.17, 1.61, 0.385), 0.0026, 0.0007, only('torso'), 'body');
put('velcro', close(velcro), B(-0.06, 1.41, 0.3, 0.06, 1.48, 0.36), 0.003, 0.0008, only('torso'), 'body');
put('harness', harness, B(-0.18, 1.38, -0.2, 0.19, 1.73, 0.2), 0.0042, 0.0009, only('torso'), 'body');
put('harnessWeb', harnessWeb, B(-0.18, 1.39, -0.21, 0.19, 1.74, 0.2), 0.003, 0.0008, only('torso'), 'body');
put('scarf', scarf, B(-0.15, 1.48, -0.18, 0.15, 1.7, 0.14), 0.0036, 0.0013, neckW, 'body');
const HEAD = only('head'), hb2 = (x, y0, z0, y1, z1) => B(-x, H + y0, z0, x, H + y1, z1);
put('shell', shell, hb2(0.13, 0.125, -0.15, 0.385, 0.165), 0.0042, 0.0006, HEAD, 'head');
put('rim', rim, hb2(0.135, 0.125, -0.15, 0.28, 0.165), 0.0022, 0.0006, HEAD, 'head');
put('padding', padding, hb2(0.12, 0.13, -0.14, 0.3, 0.155), 0.0048, 0.0014, HEAD, 'head', { inside: any(skull, (x, y, z) => y > H + 0.285 ? -1 : 1), deep: 0.004 });
put('loops', loops, hb2(0.13, 0.262, -0.14, 0.385, 0.165), 0.0026, 0.0009, HEAD, 'head');
put('battery', battery, B(-0.06, H + 0.225, 0.1, 0.06, H + 0.3, 0.185), 0.003, 0.0007, HEAD, 'head');
put('rails', rails, hb2(0.14, 0.175, -0.085, 0.315, 0.13), 0.0017, 0.00045, HEAD, 'head');
put('bolts', bolts, hb2(0.14, 0.195, -0.155, 0.355, 0.11), 0.0019, 0.0009, HEAD, 'head');
put('shroud', shroud, hb2(0.06, 0.25, -0.165, 0.36, -0.08), 0.0019, 0.0005, HEAD, 'head');
put('cords', cords, hb2(0.055, 0.26, -0.155, 0.32, -0.1), 0.0017, 0.0005, HEAD, 'head');
put('clips', clips, hb2(0.055, 0.255, -0.155, 0.335, -0.1), 0.0017, 0.0005, HEAD, 'head');
put('nape', nape, B(-0.06, H + 0.12, 0.04, 0.06, H + 0.175, 0.125), 0.0026, 0.0007, HEAD, 'head');
put('cup', cup, hb2(0.145, 0.125, -0.04, 0.255, 0.072), 0.0026, 0.0005, HEAD, 'head');
put('arm', arm, hb2(0.155, 0.165, 0.005, 0.22, 0.11), 0.002, 0.0005, HEAD, 'head');
put('armBolts', armBolts, hb2(0.15, 0.14, -0.02, 0.215, 0.1), 0.0018, 0.0005, HEAD, 'head');
put('foam', foam, hb2(0.11, 0.125, -0.04, 0.255, 0.072), 0.0032, 0.0008, HEAD, 'head');
put('mic', mic, B(-0.135, 1.57, -0.13, 0.135, H + 0.17, 0.055), 0.0022, 0.0006, (x, y) => { const t = ss(1.6, 1.69, y); return [['torso', 1 - t], ['head', t]]; }, 'head');
put('muff', muff, B(-0.09, H + 0.1, -0.145, -0.025, H + 0.14, -0.095), 0.0026, 0.0006, HEAD, 'head');
put('straps', chinStraps, hb2(0.11, 0.055, -0.12, 0.26, 0.09), 0.0017, 0.0006, HEAD, 'head');
put('sliders', sliders, hb2(0.11, 0.095, -0.07, 0.215, 0.045), 0.0017, 0.0005, HEAD, 'head');

// ---------------- solid to mesh: surface nets ----------------
function mesh(f, b, h) {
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
const grad = (f, x, y, z, e, o) => { o[0] = f(x + e, y, z) - f(x - e, y, z); o[1] = f(x, y + e, z) - f(x, y - e, z); o[2] = f(x, y, z + e) - f(x, y, z - e); const l = hypot(...o) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return l / (2 * e); };

const names = isMainThread ? [] : workerData;
// what darkens what: everything near it that moves with it
const LIGHT = ['shirt', 'pants', 'boot', 'sole'], union = (l) => any(...l.map((n) => { const q = P[n], b = q.b; return (x, y, z) => { const o = hypot(max(b[0] - x, 0, x - b[3]), max(b[1] - y, 0, y - b[4]), max(b[2] - z, 0, z - b[5])); return o > 0.1 ? o : max(q.f(x, y, z), 0) + 0; }; }));
const group = (g) => Object.keys(P).filter((n) => P[n].group === g), ALL = { body: [...group('body'), 'shell'], head: [...group('head'), 'scarf'], armR: group('armR').filter((n) => !n.startsWith('view')), armL: group('armL') };
const shadeBy = Object.fromEntries(Object.entries(ALL).map(([k, l]) => [k, union(l)])), light = union(LIGHT);
const ORDER = ['hips', 'torso', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'hpL', 'knL', 'anL', 'hpR', 'knR', 'anR', 'fiR'];

const out = [], T0 = Date.now();
for (const name of names) {
  const q = P[name], t0 = Date.now(), m = mesh(q.f, q.b, q.h), n = m.pos.length / 3, nor = new Float32Array(n * 3), g = [0, 0, 0];
  for (let i = 0; i < n; i++) { let [x, y, z] = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]; for (let k = 0; k < 2; k++) { const d = q.f(x, y, z), l = max(0.5, grad(q.f, x, y, z, 0.0008, g)), s = max(-q.h * 0.5, min(q.h * 0.5, d / l)); x -= g[0] * s; y -= g[1] * s; z -= g[2] * s; } grad(q.f, x, y, z, q.h * 0.35, g); m.pos.set([x, y, z], i * 3); nor.set(g, i * 3); }
  let ix = m.ix; if (!ix.length) { console.log(name, 'EMPTY'); continue; }
  // what is always under something else is not kept (what only his vest hides is put aside: 'shirtIn')
  let inner = null; if (q.inside) { const hid = new Uint8Array(n); for (let i = 0; i < n; i++) hid[i] = q.inside(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]) < -(q.deep ?? 0.006) ? 1 : 0; const a = [], b = []; for (let i = 0; i < ix.length; i += 3) (hid[ix[i]] && hid[ix[i + 1]] && hid[ix[i + 2]] ? b : a).push(ix[i], ix[i + 1], ix[i + 2]); ix = Uint32Array.from(a); if (name === 'shirt') inner = Uint32Array.from(b); }
  const save = (nm, ix) => {
    const w = q.err * 1.6, [s] = S.simplifyWithAttributes(ix, m.pos, 3, nor, 3, [w, w, w], null, 0, q.err, ['ErrorAbsolute', 'Prune']);
    const now = new Int32Array(n).fill(-1), use = []; const jx = Uint32Array.from(s, (v) => { if (now[v] < 0) { now[v] = use.length; use.push(v); } return now[v]; }), c = use.length, sh = q.group === 'self' ? q.f : shadeBy[q.group];
    const pos = new Float32Array(c * 3), nn = new Int8Array(c * 4), ex = new Uint8Array(c * 4), bi = new Uint8Array(c * 4), bw = new Uint8Array(c * 4);
    const dark = (F, x, y, z, o) => { let k = 0, W = 0; for (const [h, wt] of [[0.006, 0.8], [0.015, 1], [0.032, 1], [0.06, 0.8]]) { k += wt * max(0, 1 - max(0, F(x + o[0] * h, y + o[1] * h, z + o[2] * h)) / h); W += wt; } return max(0, 1 - k / W * 1.25); };
    for (let i = 0; i < c; i++) { const v = use[i] * 3, x = m.pos[v], y = m.pos[v + 1], z = m.pos[v + 2], o = [nor[v], nor[v + 1], nor[v + 2]]; pos.set([x, y, z], i * 3); nn.set(o.map((a) => Math.round(a * 127)), i * 4);
      const e = 0.005, f0 = q.f(x, y, z), lap = (q.f(x + e, y, z) + q.f(x - e, y, z) + q.f(x, y + e, z) + q.f(x, y - e, z) + q.f(x, y, z + e) + q.f(x, y, z - e) - 6 * f0) / (e * e); // (how sharply it turns: out at an edge, in at a crease)
      ex.set([Math.round(255 * dark(sh, x, y, z, o)), Math.round(255 * (LIGHT.includes(nm) || nm === 'shirtIn' || nm === 'placket' ? dark(light, x, y, z, o) : dark(sh, x, y, z, o))), Math.round(max(0, min(255, 128 + lap * 0.5))), 0], i * 4);
      const l = q.w(x, y, z).filter((a) => a[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((a, b) => a + b[1], 0); let left = 255; l.forEach(([b, k], j) => { const r = j === l.length - 1 ? left : Math.min(left, Math.round(k / t * 255)); bi[i * 4 + j] = ORDER.indexOf(b); bw[i * 4 + j] = r; left -= r; }); }
    out.push({ name: nm, pos, nn, ex, bi, bw, jx });
    console.log(nm.padEnd(12), String(ix.length / 3).padStart(7), '->', String(jx.length / 3).padStart(6), 'tris', c, 'verts', Date.now() - t0, 'ms');
  };
  save(name, ix); if (inner && inner.length) save('shirtIn', inner);
}
if (!isMainThread) parentPort.postMessage(out);
else { // the work shared out over a few threads, the longest first; then all of it in one file
  const cost = (n) => { const q = P[n], b = q.b; return (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]) / q.h ** 2.5 * (/vest|pack|harness|pants|straps|sliders|clips|cords/i.test(n) ? 4 : 1); }, N = 5, bins = Array.from({ length: N }, () => ({ t: 0, l: [] }));
  const only = process.argv[2] ? process.argv[2].split(',') : null, old = []; if (only) { // what the file has already
    const b = gunzipSync(fs.readFileSync('public/surf/soldier.bin')), L = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + L).toString()); let o = 4 + L; const take = (T, k) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + k * T.BYTES_PER_ELEMENT)); o += a.byteLength; return a; }, q = take(Uint16Array, h.nv * 4), nn = take(Int8Array, h.nv * 4), ex = take(Uint8Array, h.nv * 4), bi = take(Uint8Array, h.nv * 4), bw = take(Uint8Array, h.nv * 4), ix = take(Uint16Array, h.ni);
    for (const p of h.parts) if (!only.includes(p.name) && (P[p.name] || p.name === 'shirtIn')) { const pos = new Float32Array(p.n * 3), cut = (a) => a.slice(p.v * 4, (p.v + p.n) * 4); for (let i = 0; i < p.n; i++) for (let j = 0; j < 3; j++) pos[i * 3 + j] = h.lo[j] + q[(p.v + i) * 4 + j] / 65535 * h.size; old.push({ name: p.name, pos, nn: cut(nn), ex: cut(ex), bi: cut(bi), bw: cut(bw), jx: Uint32Array.from(ix.subarray(p.i, p.i + p.m)) }); }
  }
  for (const n of (only || Object.keys(P)).sort((a, b) => cost(b) - cost(a))) { const b = bins.reduce((a, c) => (c.t < a.t ? c : a)); b.l.push(n); b.t += cost(n); }
  const got = (await Promise.all(bins.filter((b) => b.l.length).map((b) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: b.l }); w.once('message', ok); w.once('error', no); })))).flat(), order = [...Object.keys(P), 'shirtIn'];
  out.push(...[...got, ...old].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)));
const head = []; let nv = 0, ni = 0; for (const p of out) { head.push({ name: p.name, v: nv, n: p.pos.length / 3, i: ni, m: p.jx.length }); nv += p.pos.length / 3; ni += p.jx.length; }
// positions to sixteen bits over the whole box they are in; the rest as it is
const LO = [-0.4, -0.05, -0.3], SIZE = 2.1, hdr = Buffer.from(JSON.stringify({ lo: LO, size: SIZE, nv, ni, parts: head })), pad = Buffer.alloc((4 - ((hdr.length + 4) % 4)) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(hdr.length + pad.length);
const pos = new Uint16Array(nv * 4), cat = (k, C, w) => { const a = new C(nv * w); let o = 0; for (const p of out) { a.set(p[k], o); o += p[k].length; } return Buffer.from(a.buffer); }; { let o = 0; for (const p of out) for (let i = 0; i < p.pos.length / 3; i++, o++) for (let k = 0; k < 3; k++) pos[o * 4 + k] = Math.round((p.pos[i * 3 + k] - LO[k]) / SIZE * 65535); }
const idx = new Uint16Array(ni); { let o = 0; for (const p of out) { idx.set(p.jx, o); o += p.jx.length; } }
const file = gzipSync(Buffer.concat([len, hdr, pad, Buffer.from(pos.buffer), cat('nn', Int8Array, 4), cat('ex', Uint8Array, 4), cat('bi', Uint8Array, 4), cat('bw', Uint8Array, 4), Buffer.from(idx.buffer)]), { level: 9 });
fs.writeFileSync('public/surf/soldier.bin', file); console.log('total', ni / 3, 'tris', nv, 'verts', (file.length / 1024).toFixed(0), 'KB', ((Date.now() - T0) / 1000).toFixed(1), 's');
}
