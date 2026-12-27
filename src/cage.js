// The safety cage of a fixed ladder, as one shape: flat steel hoops that start on the ladder's two rails, run out past the climber's shoulders and
// round behind his back, a lug and a bolt where each is fixed to a rail, and straps up the inside of them from the lowest hoop to the highest.
// The ladder stands in the plane z = 0, its rails at x = -w and w, and he climbs on the +z side.
import * as THREE from 'three';

const N = Math.PI, TALL = 0.055, THIN = 0.012, STRAP = 0.045; // metres: how high a hoop's bar stands and how thick it is, how wide a strap
export function cage(w, from, to, { r = 0.4, deep = 0.78, step = 1.1 } = {}) {
  const P = [], M = [], U = [], I = [];
  const quad = (a, b, c, d, n) => { // corners in order round it; n: the way it faces
    const k = P.length / 3; for (const q of [a, b, c, d]) { P.push(...q); M.push(...n); U.push(Math.abs(n[1]) > 0.5 ? q[0] : q[0] + q[2], Math.abs(n[1]) > 0.5 ? q[2] : q[1]); }
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], s = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    if (s > 0) I.push(k, k + 1, k + 2, k, k + 2, k + 3); else I.push(k, k + 2, k + 1, k, k + 3, k + 2);
  };
  // a flat bar standing on its edge from a to b (x, z), thick to either side of the line
  const slab = (x, z, nx, nz, half, y0, y1, thick) => { // upright, its middle at x, z, facing nx, nz
    const tx = nz, tz = -nx, c = (s, t, y) => [x + tx * half * s + nx * thick * t, y, z + tz * half * s + nz * thick * t];
    for (const t of [-1, 1]) quad(c(-1, t, y0), c(1, t, y0), c(1, t, y1), c(-1, t, y1), [nx * t, 0, nz * t]);
    for (const s of [-1, 1]) quad(c(s, -1, y0), c(s, 1, y0), c(s, 1, y1), c(s, -1, y1), [tx * s, 0, tz * s]);
    for (const [y, up] of [[y0, -1], [y1, 1]]) quad(c(-1, -1, y), c(1, -1, y), c(1, 1, y), c(-1, 1, y), [0, up, 0]);
  };
  const zc = deep - r, line = [[w, 0], [w + (r - w) * 0.75, Math.min(0.14, zc * 0.5)], [r, zc]]; for (let i = 1; i < 10; i++) line.push([Math.cos(i / 10 * N) * r, zc + Math.sin(i / 10 * N) * r]); for (const [x, z] of line.slice(0, 3).reverse()) line.push([-x, z]);
  const out = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], x = b[1] - a[1], z = a[0] - b[0], l = Math.hypot(x, z); return [x / l, z / l]; }); // away from the climber
  const n = Math.max(1, Math.round((to - from) / step)), h = TALL / 2;
  for (let k = 0; k <= n; k++) {
    const y = from + (to - from) * k / n, at = (i, s) => [line[i][0] + out[i][0] * s * THIN / 2, line[i][1] + out[i][1] * s * THIN / 2];
    for (let i = 0; i + 1 < line.length; i++) {
      const mx = out[i][0] + out[i + 1][0], mz = out[i][1] + out[i + 1][1], l = Math.hypot(mx, mz);
      for (const s of [-1, 1]) { const a = at(i, s), b = at(i + 1, s); quad([a[0], y - h, a[1]], [b[0], y - h, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], [mx / l * s, 0, mz / l * s]); }
      const a = at(i, -1), b = at(i + 1, -1), c = at(i + 1, 1), d = at(i, 1); for (const s of [-1, 1]) quad([a[0], y + h * s, a[1]], [b[0], y + h * s, b[1]], [c[0], y + h * s, c[1]], [d[0], y + h * s, d[1]], [0, s, 0]);
    }
    for (const s of [-1, 1]) { slab(s * w, 0, 1, 0, 0.045, y - 0.05, y + 0.05, 0.034); slab(s * (w + 0.04), 0.012, 1, 0, 0.014, y - 0.014, y + 0.014, 0.012); } // the lug round the rail, and its bolt
  }
  // the straps, against the inside of the hoops: one down the middle of his back, two behind the shoulders, two at his sides
  for (const a of [0, 0.25, 0.5, 0.75, 1]) { const x = Math.cos(a * N), z = Math.sin(a * N), q = r - THIN; slab(x * q, zc + z * q, x, z, STRAP / 2, from - h, to + h, THIN / 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
