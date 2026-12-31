// What stands behind something is not drawn. All round the eye, in RAYS directions, is kept how high hills and solid walls
// reach up the view, for everything beyond each of RINGS distances: whatever lies wholly under that line, all along its
// width, cannot be seen. Only the directions in the picture are worked out, and a few to either side for when he turns. All
// of it is plain sums: the graphics chip is never asked.
// Shadows are another matter: they are drawn as ever, as what throws one may be hidden while the shadow is not.
import * as THREE from 'three';
import { OUT } from './shrike.js';

const RAYS = 1024, RINGS = 44, LAND = 256, NEAR = 4, STEP = 1.11, REACH = 95; // (of walls: farther ones cover too little to be worth it)
const TURN = Math.PI * 2, PER = RAYS / LAND, LOW = -1e9;
const ring = new Float32Array(RINGS).map((_, k) => NEAR * STEP ** k), LN = 1 / Math.log(STEP);
const dirX = new Float32Array(RAYS).map((_, i) => Math.cos(i / RAYS * TURN)), dirZ = new Float32Array(RAYS).map((_, i) => Math.sin(i / RAYS * TURN));
const upTo = (d) => (d <= NEAR ? 0 : Math.ceil(Math.log(d / NEAR) * LN - 1e-6)), from = (d) => (d < NEAR ? -1 : Math.min(RINGS - 1, Math.floor(Math.log(d / NEAR) * LN)));
const wrap = (a) => { while (a > Math.PI) a -= TURN; while (a < -Math.PI) a += TURN; return a; };
const span = { a: 0, b: 0, near: 0, far: 0 }, _b = new THREE.Box3(), _m = new THREE.Box3(), F = new THREE.Frustum(), WHOLE = new THREE.Frustum(), _v = new THREE.Matrix4(), _c = new THREE.Matrix4(), _o = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();

export class Skyline {
  constructor(game) {
    this.g = game; this.on = true; this.eye = new THREE.Vector3(1e9, 0, 0); this.ready = false; this.turn = 0; this.made = this.tick = this.stagger = 0; this.seen = -1; this.from = new THREE.Vector3(1e9, 0, 0); this.walls = []; this.off = []; this.put = []; this.ask = [];
    this.H = new Float32Array(RAYS * RINGS); this.land = new Float32Array(LAND * RINGS).fill(LOW); this.known = 0; this.first = 0; this.count = RAYS;
    const scene = game.scene, before = scene.onBeforeRender, M = game.renderer.shadowMap, draw = M.render, me = this;
    // Hidden only while three.js picks out what to draw: its places are worked out before, its shadow drawn after.
    scene.onBeforeRender = (r, s, cam, t) => { before(r, s, cam, t); if (me.ready && cam.position.distanceToSquared(me.eye) < 0.01) for (const o of me.put) if (o.visible) { o.visible = false; me.off.push(o); } };
    M.render = (...a) => { me.back(); draw.apply(M, a); };
  }
  // nothing known: all of it is drawn
  open() { this.ready = false; for (const L of [this.g.bots, this.g.allies]) for (const b of L) b.behind = 0; this.g.world.horizon.eye = null; for (const m of this.g.world.sea) m.geometry.setDrawRange(0, m.userData.whole); }
  back() { for (const o of this.off) o.visible = true; this.off.length = 0; }

  // the arc of directions a rectangle on the ground covers, seen from the eye, and how far off it is; false if he is in it
  arc(x0, x1, z0, z1) {
    const e = this.eye, ax = x0 - e.x, bx = x1 - e.x, az = z0 - e.z, bz = z1 - e.z; if (ax < 0.1 && bx > -0.1 && az < 0.1 && bz > -0.1) return false;
    const nx = ax > 0 ? ax : bx < 0 ? -bx : 0, nz = az > 0 ? az : bz < 0 ? -bz : 0, mid = Math.atan2(az + bz, ax + bx); let lo = 0, hi = 0;
    for (let q = 0; q < 4; q++) { const d = wrap(Math.atan2(q & 1 ? bz : az, q & 2 ? bx : ax) - mid); if (d < lo) lo = d; else if (d > hi) hi = d; }
    span.a = (mid + lo) / TURN * RAYS; span.b = (mid + hi) / TURN * RAYS; span.near = Math.hypot(nx, nz); span.far = Math.hypot(Math.max(-ax, bx), Math.max(-az, bz)); return true;
  }

  // Once a frame, before it is drawn: where he looks from.
  look(eye, dt = 0) {
    this.dt = dt; this.tick++;
    const g = this.g, W = g.world, P = g.physics, e = this.eye, moved = e.distanceToSquared(eye); this.put.length = 0; this.ready = false;
    if (!this.on || g.player.under || eye.y < W.heightAt(eye.x, eye.z) + 0.1) { this.known = 0; e.set(1e9, 0, 0); this.open(); return; }
    if (moved > 9) this.known = 0; e.copy(eye); g.camera.updateMatrixWorld();
    if (this.ask.length) { const c = this.ask.pop(); if (c.blind === undefined) { this.probe(c); this.fresh = true; } }
    // the lie of the land, a quarter of the way round at a time
    const part = moved > 9 ? LAND : LAND / 4; if (this.known < LAND || moved > 1e-6 || this.still-- > 0) { if (moved > 1e-6) this.still = 4; for (let n = 0; n < part; n++) this.hill(this.turn = (this.turn + 1) % LAND); this.known += part; this.fresh = true; }
    if (this.turned() || moved > 1e-6 || this.fresh || P.turn !== this.seen) { this.fresh = false; this.build(); }
    this.ready = this.known >= LAND; if (this.ready) this.pick(); else this.open();
  }
  // which directions are in the picture: true if some of them have not been worked out
  turned() {
    const cam = this.g.camera, m = cam.matrixWorld.elements, x = -m[8], y = -m[9], z = -m[10], flat = Math.hypot(x, z), P = cam.projectionMatrix.elements, up = Math.atan(1 / P[5]), tip = Math.abs(Math.atan2(y, flat)) + up;
    let n = RAYS, at = 0; if (tip < 1.2) { const half = Math.atan(Math.hypot(1, 1 / P[5]) / P[0] / Math.cos(tip)) + 0.05; if (half < 2.6) { n = Math.ceil(half * 2 / TURN * RAYS); at = Math.floor(Math.atan2(z, x) / TURN * RAYS - n / 2); } }
    if (n >= RAYS - 60) { if (this.count === RAYS) return false; this.first = 0; this.count = RAYS; return true; }
    const in_ = (at - this.first) & (RAYS - 1); if (this.count < n + 90 && in_ + n <= this.count) return false;
    this.first = at - 24; this.count = Math.min(RAYS, n + 48); return true;
  }
  hill(j) {
    const W = this.g.world, e = this.eye, i = j * PER, dx = dirX[i], dz = dirZ[i], L = this.land; let most = LOW;
    for (let k = 0; k < RINGS; k++) { // (a little lower than it is: he will have moved on before it is looked at again)
      const d = ring[k]; if (d < 7) { L[j * RINGS + k] = LOW; continue; }
      const h = W.heightAt(e.x + dx * d, e.z + dz * d) - 0.35 - e.y, s = h > 0 ? h / (d + 1.2) : h / (d - 1.2); if (s > most) most = s; L[j * RINGS + k] = most;
    }
  }
  // solid from the ground up, tall and wide enough to matter
  find() {
    const e = this.eye, P = this.g.physics, W = this.g.world; this.walls.length = 0; this.from.copy(e); this.seen = P.turn;
    for (const c of P.query(e.x - REACH, e.z - REACH, e.x + REACH, e.z + REACH)) {
      if (c.type !== 'box' || c.body || c.kind !== 'static' || !c.alive || c.surf === 'cloth' || c.maxY - c.minY < 0.9 || Math.max(c.maxX - c.minX, c.maxZ - c.minZ) < 0.9) continue;
      let low = W.heightAt((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2); for (let q = 0; q < 4; q++) low = Math.min(low, W.heightAt(q & 1 ? c.maxX : c.minX, q & 2 ? c.maxZ : c.minZ));
      if (c.minY >= low + 0.6) continue;
      if (!c.shape) this.walls.push(c); else if (c.blind) this.walls.push(c.blind); else if (c.blind === undefined && !this.ask.includes(c)) this.ask.push(c);
    }
  }
  // A thing blocked out roughly, with a shape of its own (physics.js): how much of the block really is filled, from the ground
  // up, so that nothing can be seen through it either way. Tried with a net of rays, one thing a frame, and kept.
  probe(c) {
    const P = this.g.physics, w = c.maxX - c.minX, d = c.maxZ - c.minZ, h = c.maxY - c.minY, low = Math.max(c.minY + 0.05, this.g.world.heightAt((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2) + 0.12), many = (l) => Math.min(130, Math.ceil(l / 0.31)); let top = 0;
    const shut = (y) => {
      for (const x of [false, true]) { // along x, then along z
        const across = x ? d : w, thick = x ? w : d; if (across < 0.9) continue; const n = many(across - 0.2); _d.set(x ? 1 : 0, 0, x ? 0 : 1);
        for (let i = 0; i <= n; i++) { const t = 0.1 + (across - 0.2) * i / n; _o.set(x ? c.minX - 0.3 : c.minX + t, y, x ? c.minZ + t : c.minZ - 0.3); if (P._rayShape(c, _o, _d, thick + 0.6, _n) < 0) return false; }
      }
      return true;
    };
    for (let y = low; y < low + h; y += 0.16) { if (y > c.maxY - 0.04 || !shut(y)) break; top = y; }
    c.blind = top - low > 0.7 ? { of: c, minX: c.minX + 0.12 * (w > 1), maxX: c.maxX - 0.12 * (w > 1), minZ: c.minZ + 0.12 * (d > 1), maxZ: c.maxZ - 0.12 * (d > 1), maxY: top, get alive() { return c.alive; } } : null;
    if (c.blind) this.from.x = 1e9; // (to be counted in)
  }
  build() {
    this.made++;
    const e = this.eye, H = this.H, L = this.land; if (this.seen !== this.g.physics.turn || this.from.distanceToSquared(e) > 36) this.find();
    const first = this.first, count = this.count;
    for (let r = 0; r < count; r++) { const i = (first + r) & (RAYS - 1), j = (i / PER) | 0, a = j * RINGS, b = i % PER ? ((j + 1) % LAND) * RINGS : a, o = i * RINGS; for (let k = 0; k < RINGS; k++) { const p = L[a + k], q = L[b + k]; H[o + k] = p < q ? p : q; } }
    for (const c of this.walls) {
      if (!c.alive || !this.arc(c.minX, c.maxX, c.minZ, c.maxZ) || span.near < 0.3) continue; /* (with his face to it, the lens may be through it) */ const up = c.maxY - 0.03 - e.y, x0 = c.minX - e.x, x1 = c.maxX - e.x, z0 = c.minZ - e.z, z1 = c.maxZ - e.z;
      for (let n = Math.ceil(span.a), to = Math.floor(span.b); n <= to; n++) {
        const i = n & (RAYS - 1); if (((i - first) & (RAYS - 1)) >= count) continue; const dx = dirX[i], dz = dirZ[i]; let t0 = 0, t1 = 1e9;
        if (dx > 1e-6 || dx < -1e-6) { const a = x0 / dx, b = x1 / dx; t0 = a < b ? a : b; t1 = a < b ? b : a; } else if (x0 > 0 || x1 < 0) continue;
        if (dz > 1e-6 || dz < -1e-6) { const a = z0 / dz, b = z1 / dz, p = a < b ? a : b, q = a < b ? b : a; if (p > t0) t0 = p; if (q < t1) t1 = q; } else if (z0 > 0 || z1 < 0) continue;
        if (t1 <= t0 || t1 < 0.05) continue; const k = upTo(t1); if (k >= RINGS) continue; const s = up > 0 ? up / Math.max(0.05, t0) : up / t1, o = i * RINGS + k; if (s > H[o]) H[o] = s;
      }
    }
    for (let r = 0; r < count; r++) { let m = LOW, o = ((first + r) & (RAYS - 1)) * RINGS; for (let k = 0; k < RINGS; k++, o++) { if (H[o] > m) m = H[o]; else H[o] = m; } }
  }
  hides(x0, x1, z0, z1, top) {
    // the line through its middle first: most of what is in view is found to be so by that alone
    { const e = this.eye, ax = x0 - e.x, bx = x1 - e.x, az = z0 - e.z, bz = z1 - e.z; if (ax < 0.1 && bx > -0.1 && az < 0.1 && bz > -0.1) return false;
      const nx = ax > 0 ? ax : bx < 0 ? -bx : 0, nz = az > 0 ? az : bz < 0 ? -bz : 0, near = Math.sqrt(nx * nx + nz * nz), k = from(near); if (k < 0) return false;
      const i = Math.round(Math.atan2(az + bz, ax + bx) / TURN * RAYS) & (RAYS - 1); if (((i - this.first) & (RAYS - 1)) < this.count) {
        const fx = Math.max(-ax, bx), fz = Math.max(-az, bz), up = top - e.y, s = up > 0 ? up / near : up / Math.sqrt(fx * fx + fz * fz), o = i * RINGS, H = this.H;
        if (H[o + k] <= s) { const dx = dirX[i], dz = dirZ[i], a = dx > 0 ? ax / dx : dx < 0 ? bx / dx : -1e9, b = dz > 0 ? az / dz : dz < 0 ? bz / dz : -1e9, t = Math.max(a, b, near) - 0.3, q = from(t); if (q < 0 || H[o + q] <= (up > 0 ? up / t : s)) return false; } } }
    if (!this.arc(x0, x1, z0, z1)) return false; const near = span.near, k = from(near); if (k < 0) return false;
    const e = this.eye, up = top - e.y, s = up > 0 ? up / near : up / span.far, H = this.H; x0 -= e.x; x1 -= e.x; z0 -= e.z; z1 -= e.z;
    for (let n = Math.floor(span.a), to = Math.ceil(span.b); n <= to; n++) {
      const i = n & (RAYS - 1), o = i * RINGS; if (((i - this.first) & (RAYS - 1)) >= this.count || H[o + k] > s) continue; // out of the picture, or // hidden even were all of it as near as its nearest corner
      const dx = dirX[i], dz = dirZ[i], a = dx > 0 ? x0 / dx : dx < 0 ? x1 / dx : -1e9, b = dz > 0 ? z0 / dz : dz < 0 ? z1 / dz : -1e9, t = Math.max(a, b, near) - 0.3; // where this line comes to it
      const q = from(t); if (q < 0 || H[o + q] <= (up > 0 ? up / t : s)) return false;
    }
    return true;
  }
  // The same for what never moves, `c` being where to keep the answer. Nothing has changed since: it stands. And what was in view is asked
  // about again only a few frames later: at worst it is drawn a moment longer than it need be. (What is hidden is asked about every time.)
  covers(c, b, more = 0) {
    if (c.askedAt === this.made || !c.covered && this.tick < c.till) return c.covered; c.askedAt = this.made; c.covered = this.hides(b.min.x, b.max.x, b.min.z, b.max.z, b.max.y + more); if (!c.covered) c.till = this.tick + 3 + (this.stagger = (this.stagger + 1) % 3); return c.covered;
  }
  // What need not be drawn in this frame.
  pick() {
    const g = this.g, put = this.put, all = g.scope.active, inside = g.world.inside; /* (inside: within the ship, with nothing out of doors in the picture) */ WHOLE.setFromProjectionMatrix(_v.multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse));
    let slit = false; { const o = OUT, a = Math.max(0.02, o[1] - o[0]), b = Math.max(0.02, o[3] - o[2]); if (g.world.seen && !inside && a > 0 && b > 0 && a * b < 3.8 && (slit = true)) _v.premultiply(_c.set(2 / a, 0, 0, -(o[0] + o[1]) / a, 0, 2 / b, 0, -(o[2] + o[3]) / b, 0, 0, 1, 0, 0, 0, 0, 1)); } // (from inside the ship: no more of it than the doorways and windows show)
    F.setFromProjectionMatrix(_v);
    for (const c of g.world.about) {
      if (!c.on || !c.obj.visible) continue; if (c.nook ? g.world.nookOut(c) : inside) { put.push(c.obj); continue; } const b = c.box || (c.box = this.box(c.obj));
      if (!all && !(c.nook ? WHOLE : F).intersectsBox(b) || !c.nook && this.covers(c, b)) put.push(c.obj);
    }
    // the far land, lump by lump (horizon.js)
    const land = g.world.horizon; land.eye = this.eye;
    for (const B of [land.mesh, land.treeMesh]) for (const L of B.userData.lumps) if (B.getVisibleAt(L.at)) { const b = L.box; L.hid = F.intersectsBox(b) ? this.covers(L, b, 0.3) : slit && !all; } // (slit: he looks out by a door of the ship, and the land to either side of it does not show)
    // the sea, slice by slice (world.js): one run of them, leaving out the widest gap
    const haze = g.world.haze || 420;
    for (const m of g.world.sea) {
      if (inside) { m.geometry.setDrawRange(0, m.userData.whole); put.push(m); continue; }
      const L = m.userData.cuts, N = L.length, see = L.map((c) => c.box.distanceToPoint(this.eye) < haze && (all || F.intersectsBox(c.box)) && !this.covers(c, c.box));
      let gap = 0, end = 0, run = 0; for (let i = 0; i < N * 2; i++) { run = see[i % N] ? 0 : run + 1; if (run > gap) { gap = run; end = i; } }
      if (gap >= N) { m.geometry.setDrawRange(0, m.userData.whole); put.push(m); continue; }
      const a = gap ? (end + 1) % N : 0, z = a + N - gap - 1, to = L[z % N].to + (z >= N ? m.userData.whole : 0); m.geometry.setDrawRange(L[a].from, to - L[a].from);
    }
    { const L = g.campaign.lamps; if (L.beams && L.group.visible) put.push(L.beams); }
    const thing = (o, p, r, h) => { if (o.visible && this.hides(p.x - r, p.x + r, p.z - r, p.z + r, p.y + h)) put.push(o); };
    // (a man well out of the picture is left out whole, or three.js goes through his every bone and buckle to find that none of it shows)
    // (and one hidden so well that he would be were he twice as wide and a metre taller need not even be posed: main.js unseen)
    const man = (b) => {
      if (!b.unseen && !b.model.root.visible) { b.behind = 0; return; } // (asleep or gone: most of the island's men, most of the time)
      const lit = b.lamp && b.lamp.visible, p = b.pos; b.behind = !all && !b.out && !lit && this.hides(p.x - 2.6, p.x + 2.6, p.z - 2.6, p.z + 2.6, p.y + 3.3) ? (b.behind || 0) + this.dt : 0; if (b.unseen) return;
      if (!all && b.out) { if (b.model.root.visible) put.push(b.model.root); } else if (!lit) thing(b.model.root, p, 1.3, 2.3);
    }; // (the light of his torch is drawn apart: torch.js)
    for (const b of g.bots) man(b);
    for (const m of g.allies) if (m.on) man(m);
    if (!(g.tod && g.tod.night)) for (const v of g.campaign.vehicles) if (v.car && !v.dead && v !== g.player.ride && v.mesh) thing(v.mesh.root, v.pos, 3.4, 3.4);
  }
  // Every piece of the island measured behind the loading screen, not as he first comes near it
  async measure() {
    let t = performance.now();
    for (const c of this.g.world.culled) {
      if (c.box) continue; const was = c.obj.visible; c.obj.visible = true; c.box = this.box(c.obj); c.obj.visible = was; // (what is hidden does not know where it stands: places.js)
      if (performance.now() - t > 40) { await new Promise((go) => setTimeout(go, 0)); t = performance.now(); }
    }
  }
  // where a thing that never moves stands, with room for leaves in the wind
  box(o) {
    const out = new THREE.Box3(); o.updateMatrixWorld(true);
    o.traverse((q) => { if (!q.geometry) { if (q.isLight || q.isSprite) out.expandByPoint(_b.min.setScalar(1e6)); return; } if (q.isInstancedMesh) { q.computeBoundingBox(); _m.copy(q.boundingBox); q.boundingBox = null; } else { if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); _m.copy(q.geometry.boundingBox); } out.union(_m.applyMatrix4(q.matrixWorld)); });
    return out.expandByScalar(0.25);
  }
}
