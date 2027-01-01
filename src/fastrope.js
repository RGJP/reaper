// Fast rope out of the helicopter he is flying. Hovering low and still enough over a clear spot, he is offered it; from there the machine holds
// itself where it is, a thick rope drops from the bar over each doorway, he turns in his seat, climbs out through the doorway onto the plank, takes
// hold of the rope, swings off round it and slides down between his gloves and his boots, braking before the ground. Reaper 2 goes down the other
// side. Then the ropes are let go and the helicopter climbs and flies off until it is out of sight. (There are no doors to open: it flies without.)
// Over water the ropes hang on down into it, and they let themselves drop in at the surface and swim (swim.js).
// Every joint goes along curves (jump.js); the poses are made for the right side, and turned over for the left.
import * as THREE from 'three';
import { SIZE } from './character.js';
import { along, ease } from './jump.js';
import { dress } from './surface.js';
import { clamp, damp } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const ROPE = { x: 1.32, y: 2.1, z: 0.42, low: 4.5, high: 27, slow: 4 }; // where it hangs (the airframe's space); metres it can be used from; m/s that is a hover
const HAND = [1.5, 1.72], GAP = 0.26, SLIP = 2.92, FAST = 6.8, SOFT = 2.3, SPLASH = 3.6, DEEP = 1.5, UNDER = 2.6, LAND = 0.42, TAIL = 3.5; // heights he takes hold at; chest to rope; when he lets himself slide; m/s, and at the ground; seconds to stand up out of it; metres of rope lying on the ground. Into water: m/s; how deep it has to be to drop in instead of standing on the bottom; how far down the rope hangs in it

// t: seconds since he left the controls. Where his feet are in the airframe's space, and how far round to the right he has turned
const PATH = [[0, 0.3, 0.8, -0.83, 0], [0.35, 0.3, 0.8, -0.83, 0.08], [0.9, 0.52, 0.82, -0.74, 1.1], [1.4, 0.86, 0.86, -0.48, 1.95], [1.95, 1.04, 0.87, -0.17, 2.6], [2.5, 1.07, 0.87, -0.14, 2.65], [2.86, 1.42, 0.72, 0.12, 3.7], [3.3, 1.58, 0.42, 0.42, 4.71]];
// hips x y z, turned x y z; chest x y z; head up and down, and to the left
const TRUNK = [[0, 0, 0.43, 0.06, 0, 0, 0, -0.06, 0, 0, 0.05, 0], [0.4, 0, 0.43, 0.06, -0.04, -0.1, 0, -0.14, -0.3, 0, -0.18, -0.85], [0.85, 0, 0.45, 0.04, -0.16, -0.1, 0.02, -0.38, -0.12, 0, -0.35, -0.35], [1.35, 0, 0.49, 0.04, -0.26, 0, 0, -0.52, 0, 0, -0.3, 0], [1.95, 0, 0.5, 0.05, -0.22, 0, 0, -0.42, 0, 0, 0.05, 0],
  [2.45, 0, 0.5, 0.05, -0.24, 0, 0, -0.38, 0, 0, -0.42, 0.1], [2.86, 0, 0.68, 0.02, -0.1, 0, 0.05, -0.22, 0.05, 0, -0.55, 0.1], [3.3, 0, 0.82, 0, 0.03, 0, 0, -0.08, 0, 0, -0.6, 0.15]];
// the balls of his feet, in his own space: out to the side, up, ahead (less than nothing), and how the boot is tipped
const FOOT = [
  [[0, -0.13, 0.03, -0.55, 0.15], [0.5, -0.13, 0.03, -0.55, 0.15], [0.95, -0.14, 0.12, -0.4, 0], [1.45, -0.13, 0.06, -0.2, -0.1], [1.95, -0.12, 0, -0.08, 0], [2.52, -0.12, 0, -0.08, 0], [2.86, -0.1, 0.07, -0.2, -0.35], [3.25, -0.05, 0.1, -0.33, -0.25]],
  [[0, 0.13, 0.03, -0.55, 0.15], [0.35, 0.13, 0.03, -0.55, 0.15], [0.8, 0.15, 0.13, -0.46, 0.05], [1.25, 0.14, 0.02, -0.26, 0], [1.95, 0.12, 0, -0.08, 0], [2.45, 0.12, 0, -0.08, 0], [2.8, 0.1, 0.12, -0.12, -0.45], [3.2, 0.045, 0.13, -0.2, -0.5]]];
// his wrists before they are on the rope (his chest's space): off the controls, by the frame of the doorway, out towards it; and how much of each hand is on it
const FREE = [[[0, -0.16, 0.12, -0.42], [0.6, -0.24, 0.36, -0.42], [1.2, -0.34, 0.6, -0.26], [1.75, -0.18, 0.55, -0.42]], [[0, 0.16, 0.12, -0.42], [0.45, 0.32, 0.4, -0.4], [0.95, 0.38, 0.62, -0.3], [1.5, 0.22, 0.52, -0.44]]];
const ON = [[[1.7, 0], [2.2, 1]], [[1.4, 0], [1.95, 1]]];
// and landed: l seconds since his boots touched
const DOWN = [[0, 0, 0.82, 0, 0.03, 0, 0, -0.08, 0, 0, -0.6, 0.15], [0.17, 0, 0.6, 0.06, -0.1, 0, 0, -0.34, 0, 0, -0.35, 0.05], [LAND, 0, 0.66, 0.05, -0.08, 0, 0, -0.3, 0, 0, 0, 0]];

const _a = V3(), _b = V3(), _n = V3(), _x = V3(), _y = V3(), _z = V3(), _w = V3(), T = [], X = [], L = [];

// One man on his way down. It stands where a Jump does for character.js: trunk, legs, arms
class Slider {
  constructor(rope, side, wait) { this.R = rope; this.o = side; this.t = -wait; this.age = 0; this.down = 0; this.v = 0; this.l = -1; this.pos = V3(); this.yaw = 0; this.back = 0; this.done = false; this.open = this.pull = -1; this.w = Math.random() * 9; }
  get off() { return this.t > 2.6; }
  step() {} gear() {} end() {}
  move(dt) {
    this.t += dt; this.age += dt; this.w += dt; const R = this.R, h = R.h, o = this.o; if (this.l >= 0) this.l += dt; along(PATH, this.t, X); const [x, y, z, turn] = X; this.at = y;
    h.mesh.root.updateMatrixWorld(true); h.mesh.body.localToWorld(_a.set(o * x, y - 1.8, z)); const k = this.l >= 0 ? 1 : ease(SLIP - 0.4, SLIP + 0.4, this.t), rope = R.ropes.find((r) => r.o === o), g = rope.gy;
    // (on the rope he goes by the rope, not by the machine tilting over it)
    if (k) { const s = Math.sin(this.yaw0 ?? (this.yaw0 = h.yaw)), c = Math.cos(this.yaw0), ox = o * (x - ROPE.x), oz = z - ROPE.z; _b.set(rope.bx + ox * c + oz * s, _a.y, rope.bz - ox * s + oz * c); _a.lerp(_b, k); } else this.yaw0 = h.yaw;
    if (this.t > SLIP && this.l < 0) { const left = _a.y - this.down - g; this.v = Math.min(this.v + 8.5 * dt, FAST, Math.sqrt((rope.wet ? SPLASH * SPLASH : SOFT * SOFT) + 2 * 8 * Math.max(0, left))); this.down += this.v * dt; if (left - this.v * dt <= 0) { this.hit = true; if (rope.wet) this.wet = this.done = true; else this.l = 0; } }
    if (this.l >= 0) { _a.y = g; const s = 0.34 * ease(0.08, LAND, this.l), a = this.yaw; _a.x += Math.sin(a) * s; _a.z += Math.cos(a) * s; if (this.l >= LAND) this.done = true; } else _a.y = Math.max(g, _a.y - this.down);
    this.pos.copy(_a); this.yaw = (this.yaw0 ?? h.yaw) - o * turn; this.rope = rope;
  }
  // as made for the right side, or turned over
  flip(v) { if (this.o < 0) for (const i of [0, 4, 5, 7, 8, 10]) v[i] = -v[i]; return v; }
  trunk() {
    along(this.l >= 0 ? DOWN : TRUNK, this.l >= 0 ? this.l : Math.max(0, this.t), T); const s = this.l >= 0 ? 0 : clamp(this.v / 4, 0, 1), w = this.w;
    T[8] += s * Math.sin(w * 2.3) * 0.02; T[3] += s * Math.sin(w * 9) * 0.008; T[1] += s * Math.sin(w * 13) * 0.004; return this.flip(T);
  }
  legs(m) { const s = this.o, l = this.l >= 0 ? ease(0, 0.14, this.l) : 0; for (const i of [0, 1]) { const j = s > 0 ? i : 1 - i, q = i ? 1 : -1; along(FOOT[j], this.t - 0, L); m.plant(i, lerp(s * L[0], q * 0.17, l), lerp(L[1], 0, l), lerp(L[2], i ? -0.02 : -0.2, l), lerp(L[3], 0, l)); } }
  arms(m) {
    const s = this.o, k = this.age < 0.3 ? this.soft ?? 0.25 : 1, away = this.l >= 0 ? ease(0.02, 0.3, this.l) : 0, sag = this.l >= 0 ? 0.24 * ease(0, 0.17, this.l) : 0;
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), dx = this.rope.x - this.pos.x, dz = this.rope.z - this.pos.z, rx = (dx * cs - dz * sn) / SIZE, rz = (dx * sn + dz * cs) / SIZE; // the rope, in his own space
    for (const i of [0, 1]) {
      const j = s > 0 ? i : 1 - i, o = i ? 1 : -1, on = along(ON[j], this.t, X)[0] * (1 - away); along(FREE[j], this.t, L); _a.set(s * L[0], L[1], L[2]); if (away) _a.lerp(_b.set(o * 0.27, 0.16, -0.3), away);
      m.arm(i, _a, o, -0.6, 0.35, k);
      if (on > 0) {
        const grip = _w.set(rx, (HAND[j] - this.at) / SIZE - sag, rz); m.toTorso(grip); _b.copy(grip).addScaledVector(_n.set(0, 0, 0.09), 1);
        for (let n = 0; n < 3; n++) { m.arm(i, _x.copy(_a).lerp(_b, on), o, -0.75, 0.25, k); this.fist(m, i, _y.copy(_x.copy(_a).lerp(_b, on)), _z); _b.addScaledVector(_z.sub(grip), -1); }
        m.arm(i, _x.copy(_a).lerp(_b, on), o, -0.75, 0.25, k);
      }
      if (on > 0.35) m.fistTo(i, _n.set(-o, 0, 0)); else m.hand(i, null, k);
    }
  }
  // the middle of what a closed hand holds, its wrist being at w
  fist(m, i, w, to) { const o = i ? 1 : -1, f = m.along(i, V3()), p = V3(-o, 0, 0); p.addScaledVector(f, -p.dot(f)).normalize(); return to.copy(w).addScaledVector(f, 0.083).addScaledVector(p, 0.03); }
}

// A rope: straight down from the bar to the ground, what is over of it lying there in coils; dropped, it falls in a bundle
const RINGS = 150, ROUND = 6, THICK = 0.021; let mat = null;
class Rope {
  constructor(R, o) {
    this.R = R; this.o = o; this.t = 0; this.cut = -1; this.x = this.bx = 0; const P = R.place(o); this.x = this.bx = P.x; this.z = this.bz = P.z; this.gy = P.gy; this.wet = P.wet; this.low = P.wet ? Math.max(P.bed + 0.02, P.gy - UNDER) : P.gy; this.top = P.y; this.len = P.y - this.low + (P.wet ? 0.3 : TAIL); this.dx = P.dx; this.dz = P.dz;
    mat ||= dress(new THREE.MeshLambertMaterial({ color: '#4d4a35' }), 'cloth', { tile: 0.06 }); const geo = new THREE.BufferGeometry(), I = []; this.P = new Float32Array(RINGS * ROUND * 3); this.N = new Float32Array(RINGS * ROUND * 3); const uv = new Float32Array(RINGS * ROUND * 2);
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < ROUND; j++) { uv[(i * ROUND + j) * 2] = j / ROUND; uv[(i * ROUND + j) * 2 + 1] = i; if (i < RINGS - 1) { const a = i * ROUND + j, b = i * ROUND + (j + 1) % ROUND; I.push(a, a + ROUND, b, b, a + ROUND, b + ROUND); } }
    geo.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(this.N, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(I);
    this.m = new THREE.Mesh(geo, mat); this.m.frustumCulled = false; this.m.castShadow = true; R.g.scene.add(this.m); this.pts = Array.from({ length: RINGS }, () => V3());
  }
  update(dt) {
    this.t += dt; const h = this.R.h; if (this.cut < 0) { h.mesh.body.localToWorld(_a.set(this.o * ROPE.x, ROPE.y - 1.8, ROPE.z)); this.x = _a.x; this.z = _a.z; this.top = _a.y; } else { this.cut += dt; this.top = Math.max(this.low + 0.12, this.topAt - 4.6 * this.cut * this.cut); if (this.wet && this.top < this.gy - 0.4) this.m.visible = false; /* (sunk) */ if (this.still) return; if (this.cut > 3) this.still = true; }
    const drop = Math.max(this.low, this.topAt0(h) - 4.4 * Math.max(0, this.t - 0.15) ** 2), low = Math.min(this.top, drop), D = Math.max(0.05, this.top - low), landed = low <= this.low + 1e-3, open = landed ? clamp((this.since = (this.since || 0) + dt) / 0.5, 0, 1) : 0, p = this.pts;
    // more of the rings go where it bends: in the coils
    const hang = Math.min(0.96, D / this.len), n0 = Math.max(6, Math.round(RINGS * Math.min(0.35, hang))), rest = Math.max(0, this.len - D), sway = landed ? 0.02 : 0.16;
    for (let i = 0; i < RINGS; i++) {
      if (i < n0) { const u = i / n0, s = Math.sin(u * Math.PI) * sway; p[i].set(lerp(this.x, this.bx, u) + s * Math.sin(this.t * 2.1), this.top - D * u, lerp(this.z, this.bz, u) + s * Math.cos(this.t * 1.7)); continue; }
      const u = (i - n0) / (RINGS - 1 - n0), c = u * rest, a = c / 0.3 + u, r = Math.min(1, c / 0.25) * lerp(0.13, 0.3 + 0.1 * Math.sin(c * 1.9) + 0.08 * Math.sin(c * 0.73 + 1), open), ox = Math.sin(a) * r, oz = Math.cos(a) * r;
      p[i].set(this.bx + ox, low + 0.02 + (landed ? ox * this.dx + oz * this.dz : 0) + (0.035 + 0.02 * Math.sin(c * 5.3)) * Math.min(4, c / 2) * (landed ? 1 : 1.6), this.bz + oz);
    }
    let sx = 1, sy = 0, sz = 0; for (let i = 0; i < RINGS; i++) {
      const A = p[Math.max(0, i - 1)], B = p[Math.min(RINGS - 1, i + 1)]; _a.subVectors(B, A).normalize(); _b.set(sx, sy, sz).addScaledVector(_a, -(_a.x * sx + _a.y * sy + _a.z * sz)); if (_b.lengthSq() < 1e-4) _b.set(_a.y, -_a.x, 0.01); _b.normalize(); sx = _b.x; sy = _b.y; sz = _b.z; _n.crossVectors(_a, _b);
      for (let j = 0; j < ROUND; j++) { const q = j / ROUND * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), k = (i * ROUND + j) * 3, x = _b.x * c + _n.x * s, y = _b.y * c + _n.y * s, z = _b.z * c + _n.z * s; this.N[k] = x; this.N[k + 1] = y; this.N[k + 2] = z; this.P[k] = p[i].x + x * THICK; this.P[k + 1] = p[i].y + y * THICK; this.P[k + 2] = p[i].z + z * THICK; }
    }
    this.m.geometry.attributes.position.needsUpdate = this.m.geometry.attributes.normal.needsUpdate = true;
  }
  topAt0() { return this.cut < 0 ? this.top : this.low; }
  letGo() { if (this.cut < 0) { this.cut = 0; this.topAt = this.top; } }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); }
}

export class FastRope {
  constructor(game) { this.g = game; this.on = false; this.h = null; this.ropes = []; this.ready = false; this.lookT = 0; this.man = this.mate = null; }
  // Where a rope comes down on that side, and whether a man can: null if not
  place(o, h = this.h) {
    const g = this.g, P = g.physics, W = g.world, s = Math.sin(h.yaw), c = Math.cos(h.yaw), at = (x, z) => [h.pos.x + x * c + z * s, h.pos.z - x * s + z * c], [x, z] = at(o * ROPE.x, ROPE.z), [mx, mz] = at(o * (ROPE.x + GAP + 0.2), ROPE.z), top = h.pos.y - 0.3;
    const bed = P.groundAt(mx, mz, top, 0.25), lv = W.waterLevel(mx, mz, h.pos.y), wet = lv - bed > DEEP, gy = wet ? lv : bed, q = (a, b) => P.groundAt(mx + a, mz + b, gy + 1, 0.1), e = [q(0.4, 0), q(-0.4, 0), q(0, 0.4), q(0, -0.4)], up = h.pos.y - gy, dx = wet ? 0 : clamp((e[0] - e[1]) / 0.8, -0.8, 0.8), dz = wet ? 0 : clamp((e[2] - e[3]) / 0.8, -0.8, 0.8);
    let ok = up >= ROPE.low && up <= ROPE.high && (wet || e.every((v) => Math.abs(v - gy) < 0.45)); if (ok) for (let y = gy + 0.05; y < top && ok; y += 1.1) if (P.blockedAt(mx, mz, y, 0.5)) ok = false;
    return { x, z, y: h.pos.y + ROPE.y, gy, bed, wet, dx, dz, ok };
  }
  // Is he hovering where it can be done? Asked a few times a second while he flies
  offer(dt, h) { if ((this.lookT -= dt) > 0) return this.ready; this.lookT = 0.2; return (this.ready = !this.on && !h.landed && !h.falling && !h.dead && h.rpm > 0.92 && h.speed < ROPE.slow && Math.abs(h.vel.y) < 3 && this.place(1, h).ok); }
  start(h) {
    const g = this.g, pl = g.player; for (const r of this.ropes) r.dispose(); this.ropes = []; if (this.gone) this.vanish(); this.h = h; this.on = true; this.ready = false; this.left = -1; this.t = 0;
    h.auto = this; this.hold = h.pos.clone(); this.holdYaw = h.yaw; if (h.firing) { h.firing = false; g.audio.setMinigun(false); }
    this.ropes.push(new Rope(this, 1)); this.man = new Slider(this, 1, 0); const m = g.mate; this.mate = null; if (m.on && !m.amb && m.seat === h && this.place(-1).ok) { this.ropes.push(new Rope(this, -1)); this.mate = new Slider(this, -1, 0.45); }
    // the view goes from where it was over the machine to close beside him, all in one glide
    this.eye = g.camera.position.clone().sub(h.pos); this.man.move(0); g.audio.gear(); g.audio.cloth(); g.hud.prompt(null); return this.man;
  }
  get view() { return this.holdYaw + 1.0; } // from outside, a little behind
  // What the machine is told to do while nobody has the controls (heli.js): stay where it is, and once they are down, up and away
  think(h) {
    const c = { f: 0, s: 0, v: 0, yaw: this.holdYaw };
    if (this.left < 0) { const dx = this.hold.x - h.pos.x, dz = this.hold.z - h.pos.z, fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw); c.f = clamp((dx * fx + dz * fz) * 1.6, -3, 3); c.s = clamp((dx * -fz + dz * fx) * 1.6, -3, 3); c.v = clamp((this.hold.y - h.pos.y) * 1.8, -3, 3); return c; }
    const W = this.g.world, l = this.left, p = h.pos, v = h.vel; let gr = 0; for (const s of [0, 1.5, 3, 5]) gr = Math.max(gr, W.topAt(p.x + v.x * s, p.z + v.z * s)); const short = gr + 75 - p.y;
    c.v = l < 0.7 ? 1.5 : clamp(short * 0.6, 0, 9.5); c.f = 46 * ease(1.2, 6, l) * clamp(1 - (short - 50) / 20, 0.12, 1); return c;
  }
  update(dt) {
    const h = this.h; if (!h && !this.ropes.length) return; this.t += dt;
    if (h && this.on && (h.dead || h.falling)) this.lost(); // (shot down over them: whoever is still up there falls)
    for (const r of this.ropes) r.update(dt);
    if (h && !this.on) { if (this.left < 0) { this.left = 0; for (const r of this.ropes) r.letGo(); } this.left += dt; if (h.dead || h.falling) { h.auto = null; h.passing = false; this.h = null; } else { if (this.left > 2.5) h.passing = true; if (this.left > 10 && h.pos.distanceTo(this.g.player.pos) > 1300 || this.left > 60) this.vanish(); } }
    if (!this.on && this.ropes.length && this.ropes[0].cut > 6) { const pl = this.g.player.pos, r = this.ropes[0]; if (Math.hypot(pl.x - r.bx, pl.z - r.bz) > 70 || r.cut > 240) { for (const q of this.ropes) q.dispose(); this.ropes = []; } }
  }
  // both of them on the ground
  check() { if (this.on && !this.man && !this.mate) this.on = false; }
  lost() { this.h.auto = null; const pl = this.g.player; if (this.man) { this.man = null; if (pl.chute === 'rope') pl.offRope(true); } this.mate = null; this.on = false; }
  // broken off some other way (killed, set down elsewhere): the machine goes on its way
  quit() { this.man = this.mate = null; this.check(); }
  vanish() { const h = this.h, C = this.g.campaign; this.h = null; if (!h) return; h.auto = null; C.helis = C.helis.filter((q) => q !== h); C.vehicles = C.vehicles.filter((q) => q !== h); if (this.g.ownHeli === h) this.g.ownHeli = null; h.dispose(); }
}
// The bars the ropes hang from, over each doorway: they belong to the machine (heli.js)
export function ropeBars(rod, add) {
  for (const s of [-1, 1]) { rod(add, '#3a3b36', 0.026, V3(s * 0.3, 2.2, ROPE.z), V3(s * 1.37, ROPE.y + 0.035, ROPE.z), 8); rod(add, '#3a3b36', 0.016, V3(s * 0.38, 2.2, 0.86), V3(s * 1.2, ROPE.y + 0.04, ROPE.z + 0.02), 7); rod(add, '#565954', 0.034, V3(s * ROPE.x, ROPE.y + 0.05, ROPE.z), V3(s * ROPE.x, ROPE.y - 0.09, ROPE.z), 10); }
}
