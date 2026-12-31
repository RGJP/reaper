// The MH-6M Little Bird, after photographs of it: a teardrop of a cabin, solid at the nose, wrapped in glass above and beside it, the doors
// off; the rotor's housing behind the mast with the engine's intake in its front; a slim boom to a T of a tail; faired legs on tube
// skids; the sensor turret under its chin; an M134 minigun outboard on each side with its belt hanging in a loop. 7.3 m from nose to
// tail. It faces -z and stands on y = 0; its main rotor turns about HUB, its tail rotor about TAIL.
// The skin is one smooth body lofted from the widths and heights below; windows and doorways are cut out of it along true curves.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { COL, box, cyl, paint, rod } from './props.js';
import { block, grip, turned } from './nods.js';

export const HUB = [0, 2.7, -0.4], TAIL = [-0.22, 2.2, 4.8];
const V = (x, y, z) => new THREE.Vector3(x, y, z), BLADE = '#26282a', DARK = '#1d1e1f', METAL = '#565954';

// ---------------- the skin ----------------
// along z: its top, its bottom, half its width
const LINES = [[-2.02, 1.2203, 1.2197, 0.0003], [-2.017, 1.259, 1.181, 0.039], [-2.01, 1.292, 1.148, 0.072], [-2.0, 1.32, 1.12, 0.101], [-1.93, 1.425, 1.0, 0.215], [-1.8, 1.56, 0.875, 0.345], [-1.6, 1.755, 0.765, 0.48], [-1.3, 1.985, 0.665, 0.61], [-1.0, 2.15, 0.61, 0.685], [-0.65, 2.255, 0.585, 0.725], [-0.25, 2.3, 0.58, 0.74], [0.15, 2.3, 0.585, 0.738],
  [0.55, 2.28, 0.625, 0.71], [0.9, 2.255, 0.72, 0.645], [1.25, 2.24, 0.89, 0.54], [1.55, 2.24, 1.1, 0.42], [1.8, 2.255, 1.34, 0.325], [2.05, 2.275, 1.57, 0.265], [2.35, 2.29, 1.74, 0.228], [2.8, 2.303, 1.85, 0.207], [4.0, 2.31, 1.97, 0.162], [5.0, 2.305, 2.07, 0.112], [5.14, 2.28, 2.1, 0.07], [5.2, 2.22, 2.16, 0.02]];
// a smooth line through a table's points that never swings past them
function through(T, k) {
  const n = T.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((T[i + 1][k] - T[i][k]) / (T[i + 1][0] - T[i][0]));
  for (let i = 0; i < n; i++) m.push(!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (z) => { let i = 0; while (i < n - 2 && z > T[i + 1][0]) i++; const h = T[i + 1][0] - T[i][0], t = Math.min(1, Math.max(0, (z - T[i][0]) / h)), a = t * t, b = a * t; return (2 * b - 3 * a + 1) * T[i][k] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * T[i + 1][k] + (b - a) * h * m[i + 1]; };
}
class Loft {
  constructor(T, n = 2.35, mid = 0.47) { this.T = T; this.top = through(T, 1); this.low = through(T, 2); this.wide = through(T, 3); this.n = n; this.mid = mid; }
  axis(z) { const a = this.low(z), b = this.top(z); return a + (b - a) * this.mid; }
  // on its right side at height y: how far out, or -1 where there is nothing
  x(z, y) { const c = this.axis(z), h = y > c ? this.top(z) - c : c - this.low(z), q = Math.abs(y - c) / h; return q > 1 ? -1 : this.wide(z) * (1 - q ** this.n) ** (1 / this.n); }
  at(z, a) { // a: 0 at the bottom, PI at the top, round the right side
    const c = this.axis(z), s = Math.sin(a), k = -Math.cos(a), h = k > 0 ? this.top(z) - c : c - this.low(z), e = 2 / this.n; return V(this.wide(z) * s ** e, c + Math.sign(k) * h * Math.abs(k) ** e, z);
  }
  normal(z, y) { // at a point on its right side
    const x = this.x(z, y), F = (p, q, r) => { const c = this.axis(r), h = q > c ? this.top(r) - c : c - this.low(r); return (Math.abs(p) / this.wide(r)) ** this.n + (Math.abs(q - c) / h) ** this.n; }, e = 0.002;
    return V(F(x + e, y, z) - F(Math.max(0, x - e), y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e)).normalize();
  }
  // its right half as triangles, [[place, normal] x 3], `off` further out
  skin(zs, round, off = 0) {
    const rows = zs.map((z) => Array.from({ length: round + 1 }, (_, i) => { const p = this.at(z, Math.PI * i / round), n = i % round ? this.normal(z, p.y) : this.normal(z, p.y + (i ? -1e-4 : 1e-4)); if (!(i % round)) { n.x = 0; n.normalize(); p.x = 0; } p.addScaledVector(n, off); if (p.x < 0) p.x = 0; return [p, n]; })), out = [];
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < round; i++) { const [a, b, c, d] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]; for (const t of [[a, b, c], [a, c, d]]) if (area(t) > 1e-8) out.push(t); }
    return out;
  }
}
const _a = V(), _b = V(); const area = (t) => _a.subVectors(t[1][0], t[0][0]).cross(_b.subVectors(t[2][0], t[0][0])).length();
// Triangles parted along f = 0: [where f is below it, the rest]
function part(tris, f) {
  const ins = [], outs = []; for (const t of tris) {
    const k = t.map(([p]) => f(p)); if (k.every((q) => q <= 0)) { ins.push(t); continue; } if (k.every((q) => q >= 0)) { outs.push(t); continue; }
    const A = [], B = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, P = t[i], Q = t[j]; (k[i] <= 0 ? A : B).push(P); if (k[i] <= 0 !== k[j] <= 0) { const s = k[i] / (k[i] - k[j]), M = [P[0].clone().lerp(Q[0], s), P[1].clone().lerp(Q[1], s).normalize()]; A.push(M); B.push(M); } }
    for (const [L, o] of [[A, ins], [B, outs]]) for (let i = 1; i < L.length - 1; i++) { const q = [L[0], L[i], L[i + 1]]; if (area(q) > 1e-8) o.push(q); }
  } return [ins, outs];
}
// Triangles as a shape, both halves of it; `inside`: seen from within
function shape(tris, both = true, inside = false) {
  const P = [], N = []; for (const s of both ? [1, -1] : [1]) for (const t of tris) {
    const q = t.map(([p, n]) => [V(p.x * s, p.y, p.z), V(n.x * s, n.y, n.z)]), o = _a.subVectors(q[1][0], q[0][0]).cross(_b.subVectors(q[2][0], q[0][0])).dot(q[0][1]) > 0 !== inside ? q : [q[0], q[2], q[1]];
    for (const [p, n] of o) { P.push(p.x, p.y, p.z); const w = inside ? -1 : 1; N.push(n.x * w, n.y * w, n.z * w); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
const quad = (a, b, c, d, n) => [[[a, n], [b, n], [c, n]], [[a, n], [c, n], [d, n]]];

// An opening, drawn from the side as [z, y] corners rounded off by r: its line, and how far a place is outside it
function opening(C, r) {
  const L = [], n = C.length; for (let i = 0; i < n; i++) {
    const p = C[(i + n - 1) % n], c = C[i], q = C[(i + 1) % n], to = (e) => { const l = Math.hypot(e[0] - c[0], e[1] - c[1]), k = Math.min(r, l * 0.48) / l; return [c[0] + (e[0] - c[0]) * k, c[1] + (e[1] - c[1]) * k]; }, a = to(p), b = to(q);
    for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; L.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  }
  const D = []; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.07)); for (let k = 0; k < m; k++) D.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m]); }
  const far = (z, y) => { let d = 9, ins = false; for (let i = 0; i < L.length; i++) { const [az, ay] = L[i], [bz, by] = L[(i + 1) % L.length], ez = bz - az, ey = by - ay, t = Math.min(1, Math.max(0, ((z - az) * ez + (y - ay) * ey) / (ez * ez + ey * ey || 1))); d = Math.min(d, Math.hypot(z - az - t * ez, y - ay - t * ey)); if (ay > y !== by > y && z < (bz - az) * (y - ay) / (by - ay) + az) ins = !ins; } return ins ? -d : d; };
  return { line: D.filter((p, i) => { const q = D[(i + 1) % D.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; }), far };
}
const UPPER = opening([[-1.7, 1.6], [-1.07, 1.555], [-1.01, 1.8], [-0.9, 2.02], [-0.72, 2.7], [-2.1, 2.7]], 0.06);
const LOWER = opening([[-1.62, 1.525], [-1.1, 1.485], [-1.13, 1.16], [-1.24, 0.87], [-1.43, 0.83], [-1.58, 1.08]], 0.11);
const FRONT = opening([[-1.0, 1.5], [-0.88, 1.88], [-0.68, 2.07], [-0.36, 2.09], [-0.25, 1.95], [-0.25, 1.06], [-0.36, 0.9], [-0.74, 0.9], [-0.95, 1.12]], 0.17);
const REAR = opening([[-0.12, 2.07], [0.55, 2.05], [0.6, 1.95], [0.6, 1.0], [0.52, 0.9], [-0.04, 0.9], [-0.12, 1.0]], 0.09);
const POST = 0.026; // half the width of the post between the two windscreens
const steps = (a, b, d) => Array.from({ length: Math.ceil((b - a) / d) + 1 }, (_, i, l) => a + (b - a) * i / Math.ceil((b - a) / d));

// The rim of an opening: a raised band round it, and the thickness of the skin going in
function rim(B, O, wide, up, deep) {
  const band = [], lip = [], L = O.line, n = L.length, at = (z, y, o) => { const x = B.x(z, y); if (x < 0.03) return null; const N = B.normal(z, y); return { p: V(x, y, z), N, up: V(x, y, z).addScaledVector(N, o) }; };
  const pt = L.map((p, i) => { const a = L[(i + n - 1) % n], b = L[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let q = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; if (O.far(p[0] + q[0] * 0.01, p[1] + q[1] * 0.01) < 0) q = [-q[0], -q[1]]; const i0 = at(...p, up), o0 = at(p[0] + q[0] * wide, p[1] + q[1] * wide, up); return i0 && o0 && { i: i0, o: o0, q }; });
  for (let i = 0; i < n; i++) { const a = pt[i], b = pt[(i + 1) % n]; if (!a || !b) continue;
    for (const [t, N] of quad(a.i.up, b.i.up, b.o.up, a.o.up).map((t, k) => [t, k ? [a.i.N, b.o.N, a.o.N] : [a.i.N, b.i.N, b.o.N]])) band.push(t.map(([p], k) => [p, N[k]]));
    const side = V(0, a.q[1], a.q[0]), dn = (e, d) => e.p.clone().addScaledVector(e.N, d); band.push(...quad(a.o.up, b.o.up, dn(b.o, -0.004), dn(a.o, -0.004), side)); lip.push(...quad(a.i.up, b.i.up, dn(b.i, -deep), dn(a.i, -deep), side.clone().negate())); }
  return [band, lip];
}
// A narrow strip along the skin through [z, y] places (a joint between two panels), and the heads of its fasteners beside it
function seam(B, L, w, up) {
  const out = [], q = []; for (let i = 0; i < L.length - 1; i++) { const m = Math.max(1, Math.ceil(Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]) / 0.06)); for (let k = i ? 1 : 0; k <= m; k++) q.push([L[i][0] + (L[i + 1][0] - L[i][0]) * k / m, L[i][1] + (L[i + 1][1] - L[i][1]) * k / m]); }
  const S = q.map(([z, y]) => { const x = B.x(z, y); return x < 0 ? null : { p: V(x, y, z), N: B.normal(z, y) }; });
  for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1]; if (!a || !b) continue; const c = b.p.clone().sub(a.p).cross(a.N).normalize().multiplyScalar(w / 2), u = (e, s) => e.p.clone().addScaledVector(e.N, up).addScaledVector(c, s); out.push(...quad(u(a, -1), u(b, -1), u(b, 1), u(a, 1), a.N));
    if (i % 2) for (const s of [-1, 1]) { const o = a.p.clone().addScaledVector(a.N, up * 1.4).addScaledVector(c, s * 5.5), e = c.clone().normalize().multiplyScalar(0.007), f = e.clone().cross(a.N); out.push(...quad(o.clone().add(e), o.clone().add(f), o.clone().sub(e), o.clone().sub(f), a.N)); } }
  return out;
}

// ---------------- smaller shapes ----------------
// A fin or a blade: a flat plan of four corners (front and back at the root, then at the tip) given a rounded thickness
function wing(rf, rb, tf, tb, t0, t1, n = 7) {
  const N = rb.clone().sub(rf).cross(tf.clone().sub(rf)).normalize(), tris = [], sec = (f, b, t, s) => Array.from({ length: n }, (_, i) => { const u = (1 - Math.cos(Math.PI * i / (n - 1))) / 2, h = t * 1.5 * (Math.sqrt(u) - u) * 1.35; return f.clone().lerp(b, u).addScaledVector(N, s * h); });
  for (const s of [1, -1]) { const a = sec(rf, rb, t0, s), b = sec(tf, tb, t1, s); for (let i = 0; i < n - 1; i++) tris.push(...quad(a[i], a[i + 1], b[i + 1], b[i], N.clone().multiplyScalar(s))); }
  for (const [f, b, t, d] of [[rf, rb, t0, -1], [tf, tb, t1, 1]]) { const p = sec(f, b, t, 1), q = sec(f, b, t, -1), out = tf.clone().sub(rf).normalize().multiplyScalar(d); for (let i = 0; i < n - 1; i++) tris.push(...quad(p[i], p[i + 1], q[i + 1], q[i], out).filter((t) => area(t) > 1e-9)); }
  return toCreasedNormals(shape(tris, false), 0.6);
}
const tube = (P, r, n = 24, m = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map((p) => V(...p))), n, r, m);
const smooth = (g, a = 0.7) => { const q = toCreasedNormals(g, a); q.deleteAttribute('uv'); return q; };
const put = (g, col, geo, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, paint(col)); m.position.set(x, y, z); g.add(m); return m; };
const slab = (g, col, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, r = 0.02, b = 0.006) => { const m = put(g, col, smooth(block(w, h, d, r, b)), x, y, z); m.rotation.set(rx, ry, rz); return m; };
const about = (geo) => geo.rotateY(Math.PI / 2); // (from about z to about x)

// one blade, lying along +x from the hub's middle; `gone`: where it begins
export const bladeShape = () => {
  const D = (x) => -0.085 * (x / 4.1) ** 2, S = (x, back) => V(x, D(x), back), L = [[0.6, 0.085, 0.085], [1.6, 0.085, 0.085], [2.7, 0.085, 0.085], [3.75, 0.085, 0.085], [4.1, 0.035, 0.085]], l = [];
  for (let i = 0; i < L.length - 1; i++) { const [a, f, b] = L[i], [c, e, h] = L[i + 1]; l.push(wing(S(a, -f), S(a, b), S(c, -e), S(c, h), 0.03, i === 3 ? 0.012 : 0.03, 6)); }
  return mergeGeometries(l);
};
// the tail rotor: two pairs of blades, one across the other like open scissors, banded at the tips (about x)
export function tailRotor(g) {
  for (const a of [0.35, 1.57]) for (const s of [0, Math.PI]) { const k = new THREE.Group(); k.rotation.x = a + s; g.add(k); for (const [y0, y1, col] of [[0.1, 0.45, BLADE], [0.45, 0.52, '#8b897f'], [0.52, 0.59, '#6b332b'], [0.59, 0.66, '#8b897f'], [0.66, 0.7, BLADE]]) put(k, col, wing(V(0, y0, -0.06), V(0, y0, 0.06), V(0, y1, -0.06), V(0, y1, 0.06), 0.016, 0.016, 5), a > 1 ? 0.02 : -0.02); slab(k, METAL, 0.03, 0.16, 0.05, a > 1 ? 0.02 : -0.02, 0.08, 0); }
  put(g, DARK, about(turned([[0, 0.05], [0.04, 0.045], [0.05, 0.02], [0.05, -0.05], [0, -0.05]], 14)));
}
// what turns with the main rotor: two plates, the six blades' grips and dampers between them, links down to the swashplate, a cap on top
export function rotorHead(g) {
  const flat = (P, n) => new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), n); const f = (col, P, n = 18) => put(g, col, smooth(flat(P, n)));
  f(METAL, [[0, 0.062], [0.2, 0.062], [0.215, 0.054], [0.215, 0.04], [0, 0.04]]); f(METAL, [[0, -0.04], [0.215, -0.04], [0.215, -0.054], [0.2, -0.062], [0, -0.062]]); f(DARK, [[0, 0.15], [0.09, 0.147], [0.155, 0.128], [0.17, 0.105], [0.15, 0.096], [0.06, 0.09], [0.06, 0.05], [0, 0.05]]); f(DARK, [[0, 0.05], [0.09, 0.05], [0.09, -0.12], [0, -0.12]]);
  for (let i = 0; i < 6; i++) { const k = new THREE.Group(); k.rotation.y = i * Math.PI / 3; g.add(k);
    slab(k, DARK, 0.34, 0.062, 0.082, 0.31, 0, 0, 0, 0, 0, 0.02); slab(k, METAL, 0.2, 0.05, 0.12, 0.55, -0.002, 0, 0, 0, 0, 0.012); for (const z of [-0.034, 0.034]) cyl(k, DARK, 0.013, 0.013, 0.075, 0.57, 0, z, 0, 0, 0, 8); cyl(k, METAL, 0.024, 0.024, 0.145, 0.17, 0, 0, 0, 0, 0, 10);
    rod(k, DARK, 0.014, V(0.2, 0.0, 0.11), V(0.42, 0, 0.065), 7); slab(k, DARK, 0.09, 0.03, 0.05, 0.36, -0.012, -0.075); rod(k, METAL, 0.009, V(0.36, -0.02, -0.1), V(0.175, -0.215, -0.06), 6); }
}

// ---------------- all of it ----------------
// `bench`: the unarmed one that carries men, a plank along each side for them to sit on (ship.js); `rotors`: with blades on, standing still
export function helicopter(c = '#6c6c58', dark = '#494a42', rotors = true, bench = false) {
  const g = new THREE.Group(), B = new Loft(LINES), line = '#' + new THREE.Color(c).multiplyScalar(0.55).getHexString(), edge = '#' + new THREE.Color(c).multiplyScalar(0.82).getHexString();
  // the skin, the glass cut out of it, the doorways open; and its lining as far as the bulkhead
  const WALL = 0.66, nose = [-2.02, -2.017, -2.01, -2.0, -1.975, -1.94, -1.9, -1.85];
  const cut = (tris) => { let glass = [], rest = tris; for (const O of [UPPER, LOWER]) { const [a, b] = part(rest, (p) => (p.z > -0.6 ? 1 : Math.max(O.far(p.z, p.y), O === UPPER ? POST - p.x : -1))); glass = glass.concat(a); rest = b; } for (const O of [FRONT, REAR]) rest = part(rest, (p) => (p.z < -1.1 || p.z > 0.7 ? 1 : O.far(p.z, p.y)))[1]; return [glass, rest]; };
  const [glass, skin] = cut(B.skin([...nose, ...steps(-1.8, 0.66, 0.072), ...steps(0.74, 2.3, 0.1), 2.5, 2.8, 3.4, 4.0, 4.6, 5.0, 5.08, 5.14, 5.18, 5.2], 21));
  put(g, c, shape(skin)); put(g, '#2b2d2b', shape(cut(B.skin(steps(-1.95, WALL, 0.09), 16, -0.03))[1], true, true));
  put(g, '#4a5a60', shape(glass)).userData.glass = true;
  for (const [O, w, up, deep] of [[UPPER, 0.024, 0.005, 0.02], [LOWER, 0.024, 0.005, 0.02], [FRONT, 0.032, 0.008, 0.045], [REAR, 0.028, 0.008, 0.045]]) { const [a, b] = rim(B, O, w, up, deep); put(g, edge, shape(a)); put(g, DARK, shape(b)); }
  { const zs = steps(-1.7, -0.75, 0.07), n = V(0, 1, 0), P = []; for (let i = 0; i < zs.length - 1; i++) { const [a, b] = [zs[i], zs[i + 1]].map((z) => [z, B.top(z) + 0.012]); P.push(...quad(V(0, a[1], a[0]), V(0, b[1], b[0]), V(POST, b[1], b[0]), V(POST, a[1], a[0]), n), ...quad(V(POST, a[1], a[0]), V(POST, b[1], b[0]), V(POST, b[1] - 0.045, b[0]), V(POST, a[1] - 0.045, a[0]), V(1, 0, 0))); } put(g, edge, shape(P)); }
  // joints between its panels: the nose, the engine's doors, round the boom
  const J = []; for (const [L, y0, y1] of [[-1.76, 0.92, 1.56], [0.78, 0.72, 2.22], [1.62, 1.2, 2.2], [2.35, 1.77, 2.27], [3.5, 1.95, 2.29], [4.55, 2.05, 2.29]]) J.push(...seam(B, [[L, y0], [L, y1]], 0.009, 0.004)); J.push(...seam(B, [[0.8, 1.56], [1.6, 1.66]], 0.009, 0.004), ...seam(B, [[0.86, 1.02], [1.3, 1.16], [1.56, 1.36]], 0.009, 0.004)); put(g, line, shape(J));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = 1.06 + i * 0.07, y = 1.84, N = B.normal(z, y), m = slab(g, DARK, 0.016, 0.17, 0.03, s * (B.x(z, y) + 0.001), y, z, 0, 0, 0, 0.007, 0.003); m.quaternion.setFromUnitVectors(V(1, 0, 0), V(s * N.x, N.y, N.z).multiplyScalar(s)); } // the vents of the engine bay

  // the rotor's housing behind the mast, the intake in its front; the mast, its swashplate and the rods that move it
  const D = new Loft([[-0.2, 2.5, 2.1, 0.2], [-0.17, 2.53, 2.1, 0.225], [-0.08, 2.555, 2.1, 0.25], [0.2, 2.575, 2.1, 0.285], [0.6, 2.57, 2.1, 0.295], [1.0, 2.53, 2.1, 0.275], [1.5, 2.45, 2.1, 0.225], [2.0, 2.37, 2.12, 0.17], [2.6, 2.29, 2.15, 0.1]], 2.7, 0.3);
  put(g, c, shape(D.skin([-0.2, -0.17, -0.13, -0.08, ...steps(0, 2.6, 0.13)], 14))); { const P = [], n = V(0, 0, -1), k = 14; for (let i = 0; i < k; i++) P.push([[V(0, 2.3, -0.2), n], [D.at(-0.2, Math.PI * i / k), n], [D.at(-0.2, Math.PI * (i + 1) / k), n]]); put(g, c, shape(P)); }
  { const m = put(g, edge, smooth(turned([[0.108, 0.0], [0.108, 0.022], [0.122, 0.028], [0.136, 0.018], [0.138, -0.03]].map(([r, z]) => [r, -z]).reverse(), 20)), 0, 2.395, -0.2); m.scale.set(1.25, 0.72, 1); const e = put(g, '#0c0d0d', new THREE.CircleGeometry(0.115, 20), 0, 2.395, -0.206); e.scale.set(1.25, 0.72, 1); e.rotation.y = Math.PI; }
  J.length = 0; for (const z of [0.42, 1.18]) J.push(...seam(D, [[z, 2.31], [z, D.top(z) - 0.012]], 0.008, 0.004)); J.push(...seam(D, [[0.44, 2.36], [1.16, 2.36]], 0.008, 0.004)); put(g, line, shape(J));
  const lathe = (col, P, n = 18) => put(g, col, smooth(new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), n)), 0, 0, HUB[2]);
  lathe(c, [[0, 2.36], [0.12, 2.35], [0.17, 2.32], [0.25, 2.24], [0.25, 2.2]]); lathe(METAL, [[0, 2.66], [0.048, 2.66], [0.048, 2.34], [0, 2.34]], 12); lathe(DARK, [[0.04, 2.505], [0.19, 2.505], [0.2, 2.495], [0.2, 2.47], [0.16, 2.455], [0.1, 2.42], [0.04, 2.42]]);
  for (const a of [0.5, 2.6, 4.7]) rod(g, METAL, 0.011, V(Math.sin(a) * 0.15, 2.46, HUB[2] + Math.cos(a) * 0.15), V(Math.sin(a) * 0.13, 2.26, HUB[2] + Math.cos(a) * 0.13), 6);
  { const m = put(g, DARK, smooth(turned([[0.095, 0], [0.105, 0.02], [0.12, 0.02], [0.125, -0.25], [0, -0.25]], 16)), 0, 1.42, 1.9); m.rotation.x = 0.3; const e = put(g, '#0c0d0d', new THREE.CircleGeometry(0.1, 16), 0, 1.42 + 0.03, 1.9 - 0.09); e.rotation.x = 0.3; } // the exhaust

  // inside: floor, the bulkhead behind the cabin, two seats with their belts, the panel, both sets of controls
  slab(g, '#262826', 0.86, 0.04, 1.84, 0, 0.8, -0.29, 0, 0, 0, 0.01); slab(g, '#262826', 0.44, 0.04, 0.32, 0, 0.836, -1.32, 0, 0, 0, 0.01);
  { const P = [], n = V(0, 0, -1), k = 16, at = (i) => { const p = B.at(WALL, Math.PI * i / k), m = B.axis(WALL); return V(p.x * 0.965, m + (p.y - m) * 0.965, WALL - 0.012); }; for (let i = 0; i < k; i++) P.push([[V(0, 1.4, WALL - 0.012), n], [at(i), n], [at(i + 1), n]]); put(g, '#30322f', shape(P)); }
  for (const y of [1.0, 1.45, 1.9]) slab(g, '#262826', 1.0, 0.03, 0.025, 0, y, WALL - 0.02, 0, 0, 0, 0.006, 0.003);
  for (const s of [-1, 1]) {
    slab(g, '#33342f', 0.44, 0.07, 0.48, s * 0.3, 1.005, -0.74, 0, 0, 0, 0.03, 0.012); slab(g, '#33342f', 0.44, 0.64, 0.05, s * 0.3, 1.36, -0.452, -0.12, 0, 0, 0.05, 0.012); slab(g, '#4c4e44', 0.37, 0.06, 0.41, s * 0.3, 1.066, -0.74, 0, 0, 0, 0.05, 0.02); slab(g, '#4c4e44', 0.36, 0.52, 0.05, s * 0.3, 1.37, -0.482, -0.12, 0, 0, 0.06, 0.018);
    for (const e of [-1, 1]) { slab(g, '#23251f', 0.04, 0.36, 0.008, s * 0.3 + e * 0.09, 1.42, -0.512, -0.12, 0, 0, 0.004, 0.002); rod(g, METAL, 0.012, V(s * 0.3 + e * 0.17, 0.82, -0.94), V(s * 0.3 + e * 0.17, 0.98, -0.94), 6); rod(g, METAL, 0.012, V(s * 0.3 + e * 0.17, 0.82, -0.54), V(s * 0.3 + e * 0.17, 0.98, -0.54), 6); slab(g, DARK, 0.08, 0.03, 0.16, s * 0.3 + e * 0.12, 0.86, -1.36); }
    rod(g, DARK, 0.016, V(s * 0.33, 0.8, -1.08), V(s * 0.33, 1.31, -1.13), 7); slab(g, DARK, 0.042, 0.1, 0.05, s * 0.33, 1.36, -1.135, 0.12, 0, 0, 0.018); rod(g, DARK, 0.015, V(s * 0.3 - 0.22, 0.92, -0.65), V(s * 0.3 - 0.22, 1.2, -0.91), 7); // cyclic, collective
  }
  slab(g, '#1f2120', 0.86, 0.28, 0.07, 0, 1.32, -1.55, 0.45, 0, 0, 0.04); slab(g, '#151615', 0.84, 0.03, 0.25, 0, 1.478, -1.46, 0.1, 0, 0, 0.012); slab(g, '#1f2120', 0.16, 0.36, 0.42, 0, 0.98, -1.28, -0.25, 0, 0, 0.03);
  for (const x of [-0.2, 0.2]) { slab(g, DARK, 0.25, 0.19, 0.012, x, 1.336, -1.508, 0.45, 0, 0, 0.015, 0.003); slab(g, '#3d4f44', 0.2, 0.14, 0.01, x, 1.338, -1.501, 0.45, 0, 0, 0.006, 0.002); }

  // the tail: a tall swept fin with the stabiliser across its top and a plate at either end, a short one below with the skid hooked under it
  const T = (a, b, d, e, t0, t1) => put(g, c, wing(V(...a), V(...b), V(...d), V(...e), t0, t1));
  T([0, 2.24, 4.6], [0, 2.22, 5.14], [0, 3.36, 5.08], [0, 3.36, 5.4], 0.085, 0.06); T([0, 2.12, 4.68], [0, 2.14, 5.12], [0, 1.46, 5.04], [0, 1.44, 5.3], 0.075, 0.045);
  for (const s of [-1, 1]) { T([0, 3.375, 5.04], [0, 3.375, 5.42], [s * 0.72, 3.375, 5.13], [s * 0.72, 3.375, 5.42], 0.06, 0.045); T([s * 0.725, 3.2, 5.14], [s * 0.725, 3.2, 5.4], [s * 0.735, 3.375, 5.06], [s * 0.735, 3.375, 5.45], 0.02, 0.032); T([s * 0.735, 3.375, 5.06], [s * 0.735, 3.375, 5.45], [s * 0.745, 3.52, 5.2], [s * 0.745, 3.52, 5.46], 0.032, 0.02); }
  put(g, DARK, tube([[0, 1.47, 5.16], [0, 1.36, 5.21], [0, 1.27, 5.31], [0, 1.27, 5.42], [0, 1.33, 5.48]], 0.015, 14, 6));
  put(g, dark, about(smooth(turned([[0, 0.03], [0.062, 0.03], [0.075, 0.01], [0.075, -0.09], [0.05, -0.13], [0.026, -0.15], [0.026, -0.2], [0, -0.2]], 16))), -0.02, TAIL[1], TAIL[2]); // the tail rotor's gearbox

  // the skids: tubes turned up at the front, wear plates under them, on faired legs
  for (const s of [-1, 1]) {
    const X = s * 0.98; put(g, dark, tube([[X, 0.075, 1.6], [X, 0.075, 1.2], [X, 0.075, 0], [X, 0.075, -1.2], [X, 0.085, -1.55], [X * 0.995, 0.15, -1.82], [X * 0.985, 0.27, -2.03]], 0.044, 34, 10)); for (const [z, q] of [[1.6, 0], [-2.03, 1]]) { const e = put(g, dark, new THREE.SphereGeometry(0.046, 10, 6), q ? X * 0.985 : X, q ? 0.27 : 0.075, z); e.scale.setScalar(1); }
    for (const z of [-1.05, -0.2, 0.55, 1.3]) slab(g, METAL, 0.06, 0.022, 0.36, X, 0.028, z, 0, 0, 0, 0.008, 0.003);
    for (const [top, foot] of [[-0.66, -0.88], [0.62, 0.86]]) { put(g, c, wing(V(s * 0.4, 0.68, top - 0.12), V(s * 0.4, 0.68, top + 0.12), V(s * 0.95, 0.12, foot - 0.075), V(s * 0.95, 0.12, foot + 0.075), 0.09, 0.062, 8)); slab(g, dark, 0.115, 0.1, 0.26, X, 0.082, foot, 0, 0, 0, 0.04, 0.012); const N = B.normal(top, 0.7), m = slab(g, edge, 0.05, 0.13, 0.32, s * 0.47, 0.665, top, 0, 0, s * -0.75, 0.05, 0.015); if (!N) m.visible = false; }
  }

  // under its chin the sensor turret on its mount, with its windows; on the nose a landing light and the air-speed probe; aerials
  const E = V(0, 0.52, -1.43); put(g, dark, smooth(new THREE.LatheGeometry([[0, 0.8], [0.15, 0.79], [0.165, 0.76], [0.165, 0.7], [0, 0.7]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 20)), 0, 0, E.z);
  put(g, '#454844', smooth(new THREE.LatheGeometry([[0, 0.715], [0.17, 0.715], [0.19, 0.7], [0.19, 0.625], [0.182, 0.618], [0.182, 0.61], [0.19, 0.603], [0.19, 0.46], [0.18, 0.4], [0.15, 0.35], [0.1, 0.315], [0.05, 0.302], [0, 0.3]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 26), 0.6), 0, 0, E.z);
  for (const s of [-1, 1]) put(g, dark, about(smooth(turned([[0, 0.012], [0.07, 0.012], [0.078, 0.004], [0.078, -0.03], [0, -0.03]], 16))).rotateZ(s > 0 ? 0 : Math.PI), s * 0.193, 0.5, E.z);
  for (const [x, y, r] of [[-0.062, 0.52, 0.056], [0.07, 0.545, 0.04], [0.068, 0.45, 0.032]]) { const z = -Math.sqrt(0.19 ** 2 - x * x), a = Math.atan2(x, z) + Math.PI; const m = put(g, DARK, smooth(turned([[r * 0.82, 0.0], [r * 0.86, -0.014], [r, -0.014], [r * 1.08, 0.006], [r * 1.08, 0.03]].reverse().map(([p, q]) => [p, q]), 16)), x, y, E.z + z); m.rotation.y = a; const l = put(g, '#131b22', new THREE.CircleGeometry(r * 0.86, 16), x * 1.02, y, E.z + z * 1.02); l.rotation.y = a + Math.PI; }
  { const z = -1.82, y = 1.02, N = B.normal(z, y); N.x *= -1; const at = V(-B.x(z, y), y, z), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), N), m = put(g, dark, smooth(turned([[0, 0.02], [0.062, 0.02], [0.062, -0.012], [0.05, -0.016], [0.046, -0.002]], 16)), at.x, at.y, at.z), l = put(g, COL.lamp, new THREE.CircleGeometry(0.048, 16).rotateY(Math.PI), ...at.clone().addScaledVector(N, 0.004)); m.quaternion.copy(q); l.quaternion.copy(q); }
  rod(g, METAL, 0.011, V(-0.33, 1.585, -1.62), V(-0.345, 1.61, -2.12), 7); rod(g, dark, 0.018, V(-0.33, 1.585, -1.55), V(-0.333, 1.59, -1.72), 7);
  put(g, dark, wing(V(0, 2.2, -0.86), V(0, 2.22, -0.7), V(0, 2.4, -0.73), V(0, 2.4, -0.66), 0.016, 0.01, 5)); // the wire cutter over the windscreen
  { const m = put(g, DARK, new THREE.TorusGeometry(0.085, 0.013, 8, 22), 0, 2.47, 2.42); m.rotation.y = Math.PI / 2; rod(g, DARK, 0.014, V(0, 2.26, 2.42), V(0, 2.39, 2.42), 7); rod(g, DARK, 0.01, V(0, 2.4, 2.42), V(0, 2.54, 2.42), 6); }
  put(g, dark, wing(V(0, 2.29, 3.1), V(0, 2.29, 3.28), V(0, 2.5, 3.22), V(0, 2.5, 3.3), 0.018, 0.012, 5)); put(g, dark, wing(V(0.12, 0.62, 0.1), V(0.12, 0.62, 0.3), V(0.12, 0.44, 0.2), V(0.12, 0.44, 0.31), 0.018, 0.012, 5)); rod(g, DARK, 0.006, V(0.16, 2.24, 1.9), V(0.2, 2.95, 2.25), 5);

  if (bench) for (const s of [-1, 1]) {
    slab(g, '#3a3c36', 0.36, 0.05, 1.7, s * 1.0, 0.915, 0.1, 0, 0, 0, 0.02, 0.01); rod(g, dark, 0.022, V(s * 1.17, 0.9, -0.72), V(s * 1.17, 0.9, 0.92), 8); // the plank and its edge
    for (const z of [-0.55, 0.75]) { rod(g, dark, 0.025, V(s * 0.55, 0.86, z), V(s * 1.16, 0.88, z), 8); rod(g, dark, 0.02, V(s * 0.66, 0.6, z), V(s * 1.1, 0.87, z), 8); }
  } else {
    slab(g, dark, 2.5, 0.05, 0.13, 0, 0.845, -0.2, 0, 0, 0, 0.012); // the plank the guns hang from, across under the doorways
    for (const s of [-1, 1]) minigun(g, s, dark);
  }
  if (!rotors) return g;
  const h = new THREE.Group(); h.position.set(...HUB); h.rotation.y = 0.3; g.add(h); rotorHead(h); const one = bladeShape(); for (let i = 0; i < 6; i++) { const b = put(h, BLADE, one); b.rotation.set(0, i * Math.PI / 3, -0.02); }
  const t = new THREE.Group(); t.position.set(...TAIL); g.add(t); tailRotor(t); return g;
}

// An M134 on the end of the plank: six barrels in their clamps, the housing, motor and feeder, and the belt in its chute, down in a loop and in to the can
function minigun(g, s, dark) {
  const x = s * 1.42, y = 0.95, G = '#232425', ring = (r0, r, z0, z1, col = G) => put(g, col, smooth(turned([[r0, z1], [r - 0.004, z1], [r, z1 - 0.004], [r, z0 + 0.004], [r - 0.004, z0], [r0, z0]], 18)), x, y, 0);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; cyl(g, '#2f3132', 0.0155, 0.0155, 0.86, x + Math.cos(a) * 0.052, y + Math.sin(a) * 0.052, -0.99, Math.PI / 2, 0, 0, 8); }
  ring(0.0, 0.026, -1.36, -0.6); ring(0, 0.082, -1.39, -1.35); ring(0, 0.079, -1.04, -1.015); ring(0, 0.088, -0.66, -0.54); ring(0, 0.1, -0.54, -0.2, '#2b2c2c'); ring(0, 0.075, -0.2, -0.06); for (const z of [-0.5, -0.3]) ring(0, 0.107, z, z + 0.03);
  slab(g, G, 0.12, 0.12, 0.2, x - s * 0.02, y - 0.12, -0.36, 0, 0, 0, 0.02); put(g, '#3a3c3a', turned([[0, 0.12], [0.042, 0.12], [0.048, 0.11], [0.048, -0.12], [0, -0.12]], 14), x + s * 0.02, y + 0.125, -0.3); // feeder, motor
  slab(g, dark, 0.09, 0.05, 0.3, s * 1.3, 0.9, -0.24, 0, 0, 0, 0.012); slab(g, dark, 0.05, 0.16, 0.16, s * 1.24, 0.9, -0.2, 0, 0, 0, 0.02); for (const z of [-0.4, -0.1]) rod(g, METAL, 0.012, V(s * 1.27, 0.88, z), V(x, 0.88, z), 7);
  slab(g, DARK, 0.3, 0.62, 0.36, s * 0.46, 1.14, 0.24, 0, 0, 0, 0.03, 0.01); slab(g, dark, 0.31, 0.03, 0.37, s * 0.46, 1.4, 0.24, 0, 0, 0, 0.03, 0.008); for (const q of [0.13, 0.35]) slab(g, dark, 0.012, 0.5, 0.03, s * 0.615, 1.14, q, 0, 0, 0, 0.004, 0.002); // the can, in the doorway
  const C = new THREE.CatmullRomCurve3([[0.62, 1.3, 0.2], [0.8, 1.3, 0.2], [0.98, 1.1, 0.17], [1.06, 0.78, 0.1], [1.16, 0.56, -0.02], [1.31, 0.52, -0.16], [1.405, 0.65, -0.29], [1.41, 0.82, -0.35]].map(([a, b, d]) => V(s * a, b, d))), n = 34, X = V(0, 0, 1);
  for (let i = 0; i <= n; i++) { const p = C.getPoint(i / n), t = C.getTangent(i / n), m = box(g, i % 2 ? '#2a2b2a' : '#3b3c38', i % 2 ? 0.05 : 0.056, i % 2 ? 0.034 : 0.044, i % 2 ? 0.086 : 0.098, p.x, p.y, p.z), side = X.clone().addScaledVector(t, -X.dot(t)).normalize(); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, side.clone().cross(t), side)); }
}
