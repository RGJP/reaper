// Walkable grid over one base (1 m cells), so soldiers find their way through gates,
// doorways and between buildings. Open country needs no grid: they just steer.
const REACH = 16; // metres covered outside the walls

export class NavGrid {
  // floor: what is stood on at each place, where there is more than one storey (a bunker under a yard has a grid for each: campaign.js)
  constructor(world, physics, p, floor = (x, z) => world.floorAt(x, z)) {
    this.floor = floor; const r = p.half + REACH; this.w = world; this.ph = physics;
    this.x0 = Math.floor(p.x - r); this.z0 = Math.floor(p.z - r); this.n = Math.ceil(r * 2);
    const n = this.n;
    this.free = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.x0 + i + 0.5, z = this.z0 + j + 0.5, h = floor(x, z);
      if (p.y !== undefined && Math.abs(h - p.y) > 0.6) continue; // (one floor of several: only what is of that floor)
      this.free[j * n + i] = physics.blockedAt(x, z, h, 0.48) || world.inWater(x, z, h) ? 0 : 1;
    }
    // Under the edge of a roof he may walk on (the ledge over a bunker's doors): the square at the foot of the drop is no way on from the one above
    if (p.deep) { const H = Float32Array.from({ length: n * n }, (_, c) => floor(this.x0 + (c % n) + 0.5, this.z0 + Math.floor(c / n) + 0.5)); for (let c = n; c < n * n - n; c++) if (this.free[c] && [1, -1, n, -n].some((k) => H[c + k] > H[c] + 1.5)) this.free[c] = 0; }
    // A doorway narrower than two squares may miss the middle of both: such a square is stood on a little to one side,
    // and there is no going to or from a square beside it if that is through something (cut).
    // where the ground is cut into steps: neither the edge of a drop nor the foot of it is a way on
    if (p.mine || p.ruins) { const H = Float32Array.from({ length: n * n }, (_, c) => floor(this.x0 + (c % n) + 0.5, this.z0 + Math.floor(c / n) + 0.5)); for (let c = n; c < n * n - n; c++) if (this.free[c] && [1, -1, n, -n].some((k) => Math.abs(H[c + k] - H[c]) > 0.7)) this.free[c] = 0; }
    this.off = new Map(); this.cut = new Set(); const D = [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]], ROOM = [0.42, 0.48, 0.54, 0.6], S4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const H of world.houses) if (p.y === undefined || (H.y0 < p.y && H.top > p.y)) for (let j = Math.max(1, Math.floor(H.minZ - this.z0) - 1); j < Math.min(n - 1, H.maxZ - this.z0 + 1); j++) for (let i = Math.max(1, Math.floor(H.minX - this.x0) - 1); i < Math.min(n - 1, H.maxX - this.x0 + 1); i++) {
      const c = j * n + i; if (this.free[c]) continue;
      const x = this.x0 + i + 0.5, z = this.z0 + j + 0.5, h = floor(x, z); if (world.inWater(x, z, h) || (p.y !== undefined && Math.abs(h - p.y) > 0.6)) continue;
      let most = 0, a, b; for (const [p, q] of D) { let m = 0; while (m < ROOM.length && !physics.blockedAt(x + p, z + q, h, ROOM[m])) m++; if (m > most) { most = m; a = p; b = q; } } // (where there is the most room)
      if (most) {
        const u = x + a, v = z + b;
        const no = S4.map(([p, q]) => c + q * n + p).filter((k) => { if (!this.free[k]) return false; const e = this.point(k); return [0.2, 0.4, 0.6, 0.8].some((t) => physics.blockedAt(u + (e.x - u) * t, v + (e.z - v) * t, h, 0.3)); });
        this.free[c] = 1; this.off.set(c, [a, b]); for (const k of no) { this.cut.add(c * n * n + k); this.cut.add(k * n * n + c); }
      }
    }
    this.g = new Float32Array(n * n); this.from = new Int32Array(n * n); this.seen = new Uint32Array(n * n); this.done = new Uint32Array(n * n); this.stamp = 0;
    this.heap = []; this.f = new Float32Array(n * n);
    this.odd = new Uint8Array(n * n); for (const c of this.off.keys()) this.odd[c] = 1; // (the squares stood on to one side)
    this.part = new Uint32Array(n * n); // which walled-off part of the base a square is in, learnt from each search that finds no way (0: not known)
  }
  inside(x, z) { return x > this.x0 + 1 && x < this.x0 + this.n - 1 && z > this.z0 + 1 && z < this.z0 + this.n - 1; }
  cell(x, z) {
    const n = this.n, i = Math.max(0, Math.min(n - 1, Math.floor(x - this.x0))), j = Math.max(0, Math.min(n - 1, Math.floor(z - this.z0)));
    if (this.free[j * n + i]) return j * n + i;
    let best = -1, bd = 1e9, near = -1, nd = 1e9; // the nearest walkable cell that is on this side of whatever wall or wire is close by; failing that, the nearest
    const y = this.floor(x, z), same = (u, v) => { const k = Math.ceil(Math.hypot(u - x, v - z) / 0.12); for (let q = 1; q <= k; q++) if (this.ph.blockedAt(x + (u - x) * q / k, z + (v - z) * q / k, y, 0.06)) return false; return true; };
    let left = 14; // (each of those is a walk of its own: outside a ship's side there is no way to any of them, and trying them all, every man that is after him, held the picture up)
    for (let r = 1; r < 7 && best < 0 && left > 0; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= n || b >= n || !this.free[b * n + a]) continue;
      const u = this.x0 + a + 0.5, v = this.z0 + b + 0.5, d = (u - x) ** 2 + (v - z) ** 2; if (d < nd) { nd = d; near = b * n + a; } if (d < bd && left-- > 0 && same(u, v)) { bd = d; best = b * n + a; }
    }
    return best < 0 ? near : best;
  }
  point(c) { const o = this.off.get(c); return { x: this.x0 + (c % this.n) + 0.5 + (o ? o[0] : 0), z: this.z0 + Math.floor(c / this.n) + 0.5 + (o ? o[1] : 0) }; }
  open(x, z) { return this.inside(x, z) && !!this.free[Math.floor(z - this.z0) * this.n + Math.floor(x - this.x0)]; }
  // A gap narrower than a square has been made in a fence at (x, z), alongX: the way the fence runs. The squares over it are stood on in the
  // middle of the gap. Returns what closes it again.
  gap(x, z, alongX) {
    const n = this.n, was = []; for (let d = -1.4; d <= 1.41; d += 0.2) {
      const u = alongX ? x : x + d, v = alongX ? z + d : z, i = Math.floor(u - this.x0), j = Math.floor(v - this.z0), c = j * n + i; if (i < 1 || j < 1 || i > n - 2 || j > n - 2 || this.free[c] || was.some((w) => w[0] === c)) continue;
      const o = [alongX ? x - (this.x0 + i + 0.5) : 0, alongX ? 0 : z - (this.z0 + j + 0.5)], h = this.floor(this.x0 + i + 0.5 + o[0], this.z0 + j + 0.5 + o[1]); if (this.ph.blockedAt(this.x0 + i + 0.5 + o[0], this.z0 + j + 0.5 + o[1], h, 0.36)) continue;
      this.free[c] = 1; this.odd[c] = 1; this.off.set(c, o); was.push([c, []]);
    }
    for (const w of was) { const c = w[0], a = this.point(c); for (const k of [c + 1, c - 1, c + n, c - n]) { if (!this.free[k]) continue; const b = this.point(k), h = this.floor(a.x, a.z); if ([0.2, 0.4, 0.6, 0.8].some((t) => this.ph.blockedAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, h, 0.3))) for (const e of [c * n * n + k, k * n * n + c]) if (!this.cut.has(e)) { this.cut.add(e); w[1].push(e); } } }
    this.part.fill(0); return () => { for (const [c, cuts] of was) { this.free[c] = 0; this.odd[c] = 0; this.off.delete(c); for (const e of cuts) this.cut.delete(e); } this.part.fill(0); };
  }
  // from one square to one beside it (corner to corner only where nothing is close)
  step(c, k) { if (!this.odd[c] && !this.odd[k]) return true; const d = Math.abs(c - k); return (d === 1 || d === this.n) && !this.cut.has(c * this.n * this.n + k); }
  // straight walk possible?
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), k = Math.ceil(d / 0.4), n = this.n; let was = -1;
    for (let i = 0; i <= k; i++) {
      const x = ax + (bx - ax) * i / k, z = az + (bz - az) * i / k; if (!this.open(x, z)) return false;
      const c = Math.floor(z - this.z0) * n + Math.floor(x - this.x0); if (was >= 0 && c !== was && !this.step(was, c)) return false; was = c;
    }
    return true;
  }
  // A* from a to b; returns the corner points to walk through, or null.
  find(ax, az, bx, bz) {
    const n = this.n, s = this.cell(ax, az), t = this.cell(bx, bz);
    if (s < 0 || t < 0 || this.part[s] !== this.part[t]) return null; // (a way that is not there took going over the whole base to find out, again every few seconds)
    const { g, f, from, seen, heap, free, odd, done } = this, st = ++this.stamp;
    const ti = t % n, tj = (t / n) | 0;
    const h = (c) => { const dx = Math.abs((c % n) - ti), dy = Math.abs(((c / n) | 0) - tj); return (dx + dy - 0.586 * Math.min(dx, dy)) * 1.04; }; // (a shade over: straight for it across open ground, not every way there at once)
    heap.length = 0;
    const push = (c) => { let i = heap.length; heap.push(c); while (i) { const q = (i - 1) >> 1; if (f[heap[q]] <= f[c]) break; heap[i] = heap[q]; i = q; } heap[i] = c; };
    const pop = () => {
      const top = heap[0], last = heap.pop(), m = heap.length;
      if (m) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= m) break; if (k + 1 < m && f[heap[k + 1]] < f[heap[k]]) k++; if (f[heap[k]] >= f[last]) break; heap[i] = heap[k]; i = k; } heap[i] = last; }
      return top;
    };
    g[s] = 0; f[s] = h(s); from[s] = -1; seen[s] = st; push(s);
    let found = false, guard = 0;
    while (heap.length && guard < n * n) {
      const c = pop(); if (done[c] === st) continue; done[c] = st; guard++; // (each square once)
      if (c === t) { found = true; break; }
      const ci = c % n, cj = (c / n) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ci + di, b = cj + dj;
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const k = b * n + a;
        if (!free[k] || done[k] === st || (di && dj && (!free[cj * n + a] || !free[b * n + ci])) || ((odd[c] || odd[k]) && !this.step(c, k))) continue;
        const ng = g[c] + (di && dj ? 1.414 : 1);
        if (seen[k] === st && ng >= g[k]) continue;
        seen[k] = st; g[k] = ng; f[k] = ng + h(k); from[k] = c; push(k);
      }
    }
    if (!found) { for (let c = 0; c < n * n; c++) if (done[c] === st) this.part[c] = st; return null; }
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
