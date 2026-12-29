// The harbour's command centre: a concrete bunker with an operations room in it (interiors.js, 'toc'). A charge on the plot
// table takes all of it: the room goes first, out through the door and the windows; then the roof lifts, the walls burst, the
// mast on top comes down across what is left, and dust rolls out over the quay. All that flies was made beforehand and
// each piece knows where it will come to rest, so nothing has to be built while it burns, and what lands stays as the ruin.
import * as THREE from 'three';
import * as P from './props.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { mulberry32 } from './util.js';
import { buzz } from './haptics.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), N = 92, SLABS = 9, NONE = 0.0001;
const _p = V(0, 0, 0), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _s = V(1, 1, 1), _m = new THREE.Matrix4();
const smooth = (u) => u * u * (3 - 2 * u);

export class CommandCentre {
  // k: the builder's tools (bases.js); x, z: its middle, in the harbour's own metres
  constructor(k, x, z) {
    const { W, p, y0 } = k; this.W = W; this.poi = p; this.at = V(p.x + x, y0, p.z + z); this.t = -1; this.down = false; this.rnd = mulberry32(5150);
    const a = this.at; this.R = { minX: a.x - 10.7, maxX: a.x + 10.7, minZ: a.z - 7.8, maxZ: a.z + 8.6 };
    W.toc = this; W.aparts.push((this.apart = { ...this.R, y: y0 + 0.1, list: [] })); // (from here on what is built in it goes into meshes of its own: World.part)
  }
  in(p, m = 0) { const R = this.R; return p.x > R.minX - m && p.x < R.maxX + m && p.z > R.minZ - m && p.z < R.maxZ + m; }

  // once the building stands. roof: how high its top is over the yard
  finish(k, roof, mastAt) {
    const { base, y0 } = k, W = this.W, a = this.at, still = (geo, at, r) => { const m = new THREE.Mesh(geo, vertexMat); m.position.copy(at); m.castShadow = m.receiveShadow = true; W.scene.add(m); this.own.push(W.cull(m, a.x, a.z, r)); return m; }; this.own = [];
    this.house = W.houses[W.houses.length - 1];
    this.mast = still(bakeGeometry(P.mast(17)), V(a.x + mastAt[0], y0 + roof, a.z + mastAt[1]), 20); this.mastTop = y0 + roof;
    this.ruin = still(this.rubble(), a, 14); this.show(this.ruin, false);
    // the pieces: rough lumps of concrete, and the slabs of the roof
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2).toNonIndexed(), pos = g.attributes.position, r = this.rnd, seen = new Map();
    for (let i = 0; i < pos.count; i++) { const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].join(); if (!seen.has(key)) seen.set(key, [0, 0, 0].map(() => 1 - r() * 0.3)); const j = seen.get(key); pos.setXYZ(i, pos.getX(i) * j[0], pos.getY(i) * j[1], pos.getZ(i) * j[2]); }
    g.computeVertexNormals(); const one = new THREE.Group(); one.add(new THREE.Mesh(g, P.paint('#77746a')));
    const fly = (this.fly = new THREE.InstancedMesh(bakeGeometry(one), vertexMat, N)); fly.position.copy(a); fly.receiveShadow = true; fly.castShadow = false; fly.boundingSphere = new THREE.Sphere(V(0, 4, 0), 38); W.scene.add(fly); this.own.push(W.cull(fly, a.x, a.z, 34)); this.show(fly, false);
    this.bits = []; for (let i = 0; i < N; i++) {
      const slab = i < SLABS, ang = r() * 6.283, far = slab ? r() * 0.55 : i < 54 ? 0.3 + r() * 0.9 : 1.3 + r() * 1.5, s = slab ? V(3 + r() * 2.2, 0.34, 2.4 + r() * 1.6) : (() => { const q = 0.22 + r() ** 2 * 1.15; return V(q * (0.8 + r() * 0.8), q * (0.6 + r() * 0.5), q); })();
      const end = V(Math.cos(ang) * far * 9.2, 0, Math.sin(ang) * far * 6.6), up = slab || r() < 0.4;
      const from = up ? V((r() - 0.5) * 18, roof * 0.55, (r() - 0.5) * 12) : r() < 0.6 ? V((r() - 0.5) * 18, 0.5 + r() * 3, (end.z < 0 ? -1 : 1) * 6.4) : V((end.x < 0 ? -1 : 1) * 9.4, 0.5 + r() * 3, (r() - 0.5) * 12);
      this.bits.push({ s, end, from, slab, T: (slab ? 1.7 : 1.1) + r() * (slab ? 0.7 : 1.5), h: slab ? 5 + r() * 5 : 3 + r() * 12, ax: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), spin: (slab ? 2.4 : 9) * (r() < 0.5 ? -1 : 1) * (0.5 + r()), rest: new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * (slab ? 0.7 : 2), r() * 6.283, (r() - 0.5) * (slab ? 0.7 : 2))), wait: r() * 0.12, done: false });
    }
    const own = this; this.task = { kind: 'comms', label: 'Destroy the command centre', plant: true, fuse: 20, blast: 13, pos: V(a.x, y0, a.z + 0.9), reach: 2.7, done: false, wreck(quiet) { own.blow(quiet); }, restore() { own.restore(); } };
    base.tasks.push(this.task);
  }

  show(m, on) { m.scale.setScalar(on ? 1 : NONE); m.updateMatrix(); }

  // How much room its pieces take up, for skyline.js, which leaves out what stands behind something: all that they fly through; else as they are,
  // to be measured again. (It had measured them behind the loading screen, shrunk to nothing: a row of sandbags hid the whole heap.)
  room(fly) { const a = this.at; for (const e of this.own) e.box = fly ? new THREE.Box3(V(a.x - 32, a.y - 6, a.z - 26), V(a.x + 32, a.y + 26, a.z + 26)) : null; }

  // what stands afterwards: stumps of the walls, the heap in the middle, bars and burnt racks sticking out of it
  rubble() {
    const g = new THREE.Group(), r = this.rnd, C = ['#6f6c63', '#5d5a53', '#7d7a70', '#4a4742'], B = (c, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => P.box(g, c, w, h, d, x, y, z, rx, ry, rz), bar = (x, y, z) => P.cyl(g, '#5a3f30', 0.022, 0.022, 0.8 + r() * 0.9, x, y, z, (r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.6, 5);
    this.stumps = []; B('#2b2927', 20.4, 0.03, 14.4, 0, 0.172, 0);
    const stump = (x, z, w, d, corner) => { const h = corner ? 1.5 + r() * 1.2 : r() < 0.16 ? 0.15 : 0.35 + r() * r() * 1.9; B(C[r() * 3 | 0], w, h, d, x, 0.15 + h / 2, z, (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06); B('#33302d', w * 0.96, 0.05, d * 0.96, x, 0.17 + h, z, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3); if (h > 0.5) this.stumps.push([x, z, w, d, h]); if (r() < 0.7) bar(x, 0.4 + h, z); };
    for (let x = -9; x <= 9.01; x += 1.2) for (const s of [-1, 1]) if (s < 0 || Math.abs(x) > 1.6) stump(x, s * 6.35, 1.22, 0.34, Math.abs(x) > 8.5);
    for (let z = -5.2; z <= 5.21; z += 1.3) for (const s of [-1, 1]) stump(s * 9.35, z, 0.34, 1.32, false);
    const high = (this.high = (x, z) => Math.max(0, 1.45 * (1 - (x / 9) ** 2 - (z / 6) ** 2)) * (0.8 + 0.2 * Math.sin(x * 1.7 + z * 2.3)));
    for (let i = 0; i < 150; i++) { const x = (r() - 0.5) * 17.6, z = (r() - 0.5) * 11.6, s = 0.35 + r() * 1.0, h = high(x, z); B(C[r() * 4 | 0], s * 1.4, s * 0.7, s, x, 0.12 + h * (0.55 + r() * 0.45), z, r() - 0.5, r() * 6.3, r() - 0.5); }
    for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * 15, z = (r() - 0.5) * 9; B('#1f1f20', 0.62, 1.7, 0.78, x, 0.5 + high(x, z), z, (r() - 0.5) * 1.8, r() * 6, (r() - 0.5) * 1.2); } // racks out of the operations room
    for (let i = 0; i < 34; i++) { const x = (r() - 0.5) * 17, z = (r() - 0.5) * 11; bar(x, 0.6 + high(x, z), z); }
    for (const [x, z, l, ry] of [[-4, 1.5, 6, 0.5], [3.4, -2, 7, -0.4]]) B('#4b3a30', l, 0.2, 0.16, x, 1.5, z, 0, ry, 0.22); // roof beams
    return bakeGeometry(g);
  }

  blow(quiet) {
    if (this.down || this.t >= 0) return;
    if (quiet) { this.fall(); this.t = 99; this.settle(); return; }
    this.t = 0; this.n = 0;
  }
  // the building goes, the ruin is there
  fall() {
    const W = this.W, ph = W.physics, R = this.R, y0 = this.at.y; this.down = true; this.lost = [];
    for (const e of this.apart.list) { const i = W.culled.indexOf(e); if (i >= 0) W.culled.splice(i, 1); e.obj.removeFromParent(); }
    for (const c of [...ph.query(R.minX, R.minZ, R.maxX, R.maxZ)]) {
      const cy = c.type === 'cyl', x0 = cy ? c.x - c.r : c.minX, x1 = cy ? c.x + c.r : c.maxX, z0 = cy ? c.z - c.r : c.minZ, z1 = cy ? c.z + c.r : c.maxZ;
      if (x0 < R.minX - 0.6 || x1 > R.maxX + 0.6 || z0 < R.minZ - 0.6 || z1 > R.maxZ + 0.6 || c.maxY < y0 + 0.4) continue; ph.remove(c); this.lost.push(c);
    }
    // no longer a room: rain falls in it, and its lights are gone, with whatever was left of the broken ones
    const h = this.house; h.tall = h.top; h.top = undefined; const i = W.houses.indexOf(h); if (W.rooms) { W.rooms.data[(i * W.rooms.tex.image.width + 1) * 4 + 1] = -999; W.rooms.tex.needsUpdate = true; }
    this.dark = (W.lights || []).filter((L) => L.at && L.kind !== 'flood' && this.in(L.at)); for (const L of this.dark) { L.dead = true; for (const q of ['husk', 'off']) if (L[q]) { L[q].removeFromParent(); L[q] = null; } }
    // what he can climb about on
    const box = (x, z, w, d, top) => ph.add({ type: 'box', kind: 'static', minX: this.at.x + x - w / 2, maxX: this.at.x + x + w / 2, minY: y0 - 0.2, maxY: y0 + top, minZ: this.at.z + z - d / 2, maxZ: this.at.z + z + d / 2 });
    this.blocks = this.stumps.map(([x, z, w, d, t]) => box(x, z, w, d, 0.15 + t)); for (const [w, d, t] of [[15, 9.4, 0.4], [11, 7, 0.8], [7, 4.4, 1.15]]) this.blocks.push(box(0, 0, w, d, t));
    // and where each piece will lie: on the heap, on the quay, on a container, or at the bottom of the canal
    for (const b of this.bits) { const x = b.end.x, z = b.end.z, on = Math.abs(x) < 9 && Math.abs(z) < 6; b.end.y = (on ? 0.15 + this.high(x, z) : ph.groundAt(this.at.x + x, this.at.z + z, y0 + 7, 0.1) - y0) + b.s.y * (b.slab ? 0.9 : 0.3); b.done = false; }
    this.show(this.ruin, true); this.show(this.fly, true); this.fly.castShadow = false; this.room(true); W.stirred++;
  }
  // every piece t seconds after the roof went
  pose(t, g) {
    const F = this.fly; this.bits.forEach((b, i) => {
      const u = Math.min(1, Math.max(0, (t - b.wait) / b.T)); _p.lerpVectors(b.from, b.end, u); _p.y += 4 * b.h * u * (1 - u);
      _q.copy(b.rest).multiply(_r.setFromAxisAngle(b.ax, (1 - u) * b.spin)); F.setMatrixAt(i, _m.compose(_p, _q, b.s));
      if (u >= 1 && !b.done) { b.done = true; if (g && b.s.x > 0.8 && i % 2 === 0) { const s = g.effects.soften(this.at.x + _p.x, this.at.y + _p.y, this.at.z + _p.z, 0x8a8478, 1.2 + b.s.x * 0.4, 1.6); s.grow = 2.4; s.alpha = 0.4; } }
    }); F.instanceMatrix.needsUpdate = true;
    // the mast: its foot drops with the roof, and it leans over inland until it lies across the heap
    const k = Math.min(1, t / 2.7), lean = k * k * (1.9 - 0.9 * k) * 1.47, M = this.mast; M.position.y = this.mastTop + (this.at.y + 1.7 - this.mastTop) * smooth(Math.min(1, t / 1.5)); M.rotation.set(0.12 * k, 0.3, lean, 'ZXY'); M.updateMatrix();
  }
  settle() { this.pose(99, null); this.fly.castShadow = true; this.room(false); this.W.stirred++; }

  update(dt, g) {
    if (this.t < 0 || this.t >= 99) return; const t0 = this.t, t = (this.t += dt), a = this.at, E = g.effects, C = g.campaign, at = (x) => t0 < x && t >= x, R = () => Math.random() - 0.5, near = g.camera.position.distanceToSquared(a) < 230 * 230;
    const puff = (x, y, z, c, size, life, vx, vy, vz, o = {}) => { const s = E.soften(a.x + x, a.y + y, a.z + z, c, size, life); s.vel.set(vx, vy, vz); Object.assign(s, o); };
    if (t0 === 0 && near) for (const [x, z, nx, nz] of [[0, 6.8, 0, 1], [-4.8, 6.8, 0, 1], [4.8, 6.8, 0, 1], [-9.8, 0, -1, 0], [9.8, 0, 1, 0]]) E.blasts.heap(V(a.x + x + nx * 0.6, a.y + 1.4, a.z + z + nz * 0.6), 4, 0.8, 1, 0.8, { s0: 0.9, s1: 3, rate: 5, heat: 2.1, tau: 0.22, life: 1.6, rise: 1.6, d0: 3 }, (i) => ({ v: [nx * (5 + i * 4) + R() * 3, 1 + Math.random() * 3, nz * (5 + i * 4) + R() * 3] })); // out through the door and the windows
    if (at(0.26)) {
      for (const q of [...g.actors]) if (q.alive && this.in(q.pos, -0.6) && q.pos.y < a.y + 9) { if (q.isPlayer) q.takeRaw(999, 'blast'); else q.takeDamage(999, g.player, false, a, 'blast'); }
      const m = g.mate; if (m && m.on && this.in(m.pos) && m.reset) this.fetch = m;
      this.fall(); if (this.fetch) { this.fetch.reset(); this.fetch = null; }
      C.explode(V(a.x, a.y + 3.4, a.z), 22, 240);
      if (near) {
        E.blasts.heap(V(a.x, a.y + 2, a.z), 13, 13, 4, 8, { s0: 3, s1: 7.5, rate: 2.4, d0: 1.9, d1: 0.9, rise: 3.6, tint: [0.085, 0.08, 0.076] }, () => ({ heat: 1.6 + Math.random() * 0.6, tau: 0.6 + Math.random() * 0.5, life: 3.6 + Math.random() * 2, v: [R() * 10, 5 + Math.random() * 8, R() * 10] }));
        E.blasts.heap(V(a.x, a.y + 0.4, a.z), 16, 1, 1, 1, { s0: 2, s1: 6, rate: 1.5, d0: 1.6, d1: 1.3, rise: 0.3, a: 0.62, tint: [0.62, 0.58, 0.52], hug: true }, (i) => { const q = (i + R() * 0.6) / 16 * 6.283, c = Math.cos(q), s = Math.sin(q), v = 9 + Math.random() * 9; return { x: c * 8, z: s * 6, life: 3 + Math.random() * 2.4, v: [c * v, 0.6 + Math.random(), s * v] }; }); // the dust, rolling out along the ground
      }
      const d = g.player.pos.distanceTo(a); if (d < 130) { g.player.shakeT = Math.max(g.player.shakeT, 0.85 * (1 - d / 130)); buzz([180, 40, 120, 60, 240], { gap: 0, kind: 'boom', pri: 3 }); }
      for (let i = 0; i < 3; i++) C.burning.push({ p: V(a.x + (i - 1) * 5.5, a.y + 1.5, a.z + R() * 5), until: g.time + 26 + i * 7, t: 0 });
    }
    if (near) {
      if (at(0.75)) E.blasts.heap(V(a.x, a.y + 4, a.z), 13, 10, 5, 7, { s0: 3, s1: 9, rate: 0.7, heat: 0.7, tau: 0.4, rise: 2.4, d0: 0.8, d1: 0.7, tint: [0.085, 0.08, 0.076] }, (i) => ({ late: i * 0.07, life: 5 + Math.random() * 2.5, v: [R() * 3, 4 + Math.random() * 6, R() * 3] }));
      for (const [x, k] of [[0.95, 1.3], [1.7, 0.9], [2.9, 0.7]]) if (at(x)) { _p.set(a.x + R() * 12, a.y + 1.2, a.z + R() * 7); E.explosion(_p, k); if (k > 0.8) g.audio.explosion(_p); }
      if (at(2.55)) { for (let i = 0; i < 9; i++) puff(5 - i * 1.7, 1.2, -1 + R() * 2, 0x8a8478, 1.6, 2, R() * 2, 1, R() * 2, { alpha: 0.45, grow: 2.4 }); if (g.player.pos.distanceTo(a) < 60) g.player.shakeT = Math.max(g.player.shakeT, 0.22); }
    }
    if (t > 0.26) this.pose(t - 0.26, near ? g : null); if (t > 4.2) { this.t = 99; this.settle(); }
  }

  restore() {
    if (!this.down) { this.t = -1; return; } const W = this.W, h = this.house; this.down = false; this.t = -1;
    for (const e of this.apart.list) { W.culled.push(e); W.scene.add(e.obj); } for (const c of this.blocks) W.physics.remove(c); for (const c of this.lost) W.physics.add(c); this.lost = this.blocks = [];
    h.top = h.tall; if (W.rooms) { W.rooms.data[(W.houses.indexOf(h) * W.rooms.tex.image.width + 1) * 4 + 1] = h.top - 0.3; W.rooms.tex.needsUpdate = true; } for (const L of this.dark) L.dead = false;
    this.show(this.ruin, false); this.show(this.fly, false); this.mast.position.y = this.mastTop; this.mast.rotation.set(0, 0.3, 0); this.mast.updateMatrix(); this.room(false); W.stirred++;
  }
}
