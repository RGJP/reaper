// Walkable grid over one base (1 m cells), so soldiers find their way through gates,
// doorways and between buildings. Open country needs no grid: they just steer.
const REACH = 16; // metres covered outside the walls

export class NavGrid {
  constructor(world, physics, p) {
    const r = p.half + REACH; this.w = world; this.ph = physics;
    this.x0 = Math.floor(p.x - r); this.z0 = Math.floor(p.z - r); this.n = Math.ceil(r * 2);
    const n = this.n;
    this.free = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.x0 + i + 0.5, z = this.z0 + j + 0.5, h = world.floorAt(x, z);
      this.free[j * n + i] = physics.blockedAt(x, z, h, 0.48) || world.inWater(x, z, h) ? 0 : 1;
    }
    this.g = new Float32Array(n * n); this.from = new Int32Array(n * n); this.seen = new Uint32Array(n * n); this.stamp = 0;
    this.heap = []; this.f = new Float32Array(n * n);
  }
  inside(x, z) { return x > this.x0 + 1 && x < this.x0 + this.n - 1 && z > this.z0 + 1 && z < this.z0 + this.n - 1; }
  cell(x, z) {
    const n = this.n, i = Math.max(0, Math.min(n - 1, Math.floor(x - this.x0))), j = Math.max(0, Math.min(n - 1, Math.floor(z - this.z0)));
    if (this.free[j * n + i]) return j * n + i;
    let best = -1, bd = 1e9, near = -1, nd = 1e9; // the nearest walkable cell that is on this side of whatever wall or wire is close by; failing that, the nearest
    const y = this.w.floorAt(x, z), same = (u, v) => { const k = Math.ceil(Math.hypot(u - x, v - z) / 0.12); for (let q = 1; q <= k; q++) if (this.ph.blockedAt(x + (u - x) * q / k, z + (v - z) * q / k, y, 0.06)) return false; return true; };
    for (let r = 1; r < 7 && best < 0; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= n || b >= n || !this.free[b * n + a]) continue;
      const u = this.x0 + a + 0.5, v = this.z0 + b + 0.5, d = (u - x) ** 2 + (v - z) ** 2; if (d < nd) { nd = d; near = b * n + a; } if (d < bd && same(u, v)) { bd = d; best = b * n + a; }
    }
    return best < 0 ? near : best;
  }
  point(c) { return { x: this.x0 + (c % this.n) + 0.5, z: this.z0 + Math.floor(c / this.n) + 0.5 }; }
  open(x, z) { return this.inside(x, z) && !!this.free[Math.floor(z - this.z0) * this.n + Math.floor(x - this.x0)]; }
  // straight walk possible?
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), k = Math.ceil(d / 0.4);
    for (let i = 0; i <= k; i++) if (!this.open(ax + (bx - ax) * i / k, az + (bz - az) * i / k)) return false;
    return true;
  }
  // A* from a to b; returns the corner points to walk through, or null.
  find(ax, az, bx, bz) {
    const n = this.n, s = this.cell(ax, az), t = this.cell(bx, bz);
    if (s < 0 || t < 0) return null;
    const { g, f, from, seen, heap, free } = this, st = ++this.stamp;
    const ti = t % n, tj = (t / n) | 0;
    const h = (c) => { const dx = Math.abs((c % n) - ti), dy = Math.abs(((c / n) | 0) - tj); return dx + dy - 0.586 * Math.min(dx, dy); };
    heap.length = 0;
    const push = (c) => { let i = heap.length; heap.push(c); while (i) { const q = (i - 1) >> 1; if (f[heap[q]] <= f[c]) break; heap[i] = heap[q]; i = q; } heap[i] = c; };
    const pop = () => {
      const top = heap[0], last = heap.pop(), m = heap.length;
      if (m) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= m) break; if (k + 1 < m && f[heap[k + 1]] < f[heap[k]]) k++; if (f[heap[k]] >= f[last]) break; heap[i] = heap[k]; i = k; } heap[i] = last; }
      return top;
    };
    g[s] = 0; f[s] = h(s); from[s] = -1; seen[s] = st; push(s);
    let found = false, guard = 0;
    while (heap.length && guard++ < (n > 140 ? 60000 : 9000)) {
      const c = pop();
      if (c === t) { found = true; break; }
      const ci = c % n, cj = (c / n) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ci + di, b = cj + dj;
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const k = b * n + a;
        if (!free[k] || (di && dj && (!free[cj * n + a] || !free[b * n + ci]))) continue;
        const ng = g[c] + (di && dj ? 1.414 : 1);
        if (seen[k] === st && ng >= g[k]) continue;
        seen[k] = st; g[k] = ng; f[k] = ng + h(k); from[k] = c; push(k);
      }
    }
    if (!found) return null;
    const cells = []; for (let c = t; c >= 0; c = from[c]) cells.push(this.point(c));
    cells.reverse();
    // keep only the corners
    if (cells.length < 2) return cells;
    const out = []; let i = 0;
    while (i < cells.length - 1) {
      let j = Math.min(cells.length - 1, i + 24);
      while (j > i + 1 && !this.clear(cells[i].x, cells[i].z, cells[j].x, cells[j].z)) j--;
      out.push(cells[j]); i = j;
    }
    return out;
  }
}
