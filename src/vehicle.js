// Things the player can drive (E to get in or out): a dirt motorbike, summoned with B, and the
// armoured 4x4s parked around the island. Either can run soldiers over.
import { Whole } from './whole.js';
import * as THREE from 'three';
import { HULL, lodded, withLods } from './lod.js';
import { GRAV } from './actor.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { shatter } from './debris.js';
import { NEAR, twoParts, dusty, jeepBody, jeepGlass, truckGlass, TRUCK_SEAT, TRUCK_WHEEL, wheel, JEEP, JEEP_SEAT, JEEP_WHEEL, COL, paint, box, cyl, side } from './props.js';
import { axis, clamp, damp } from './util.js';
import { BOUND as EDGE, STEP } from './physics.js';

export const BIKE_COOLDOWN = 20;
const part = (thr) => (thr > 0 && thr < 1 ? 0.25 + 0.75 * thr : 1); // how much of its top speed he asks for: a controller's trigger, pressed part of the way
// PULL: gravity for the bike (a little over the real thing, so that a jump hangs but does not float); SPRING: how far the wheels drop before they leave the ground
const PULL = 13, BRAKES = 14, SPRING = 0.09, AXLE = 0.62, _foot = { y: 0, a: 0, v: new THREE.Vector3() };
const MAX_SPEED = 13.5, BOOST_SPEED = 17.5, REVERSE = 4; // m/s (49 and 63 km/h: this is rough ground)
export const BIKE_SCALE = 0.86; // the model is drawn oversize: this brings it to a real enduro's (21-inch front wheel, seat at 0.9 m)

// An enduro bike in army trim: frame, fork and one wheel, each baked into a single mesh.
let parts = null;
function bikeParts() {
  if (parts) return parts;
  const C = { tyre: '#1c1c1b', steel: '#8d9296', alloy: '#6d7276', dark: '#24272a', black: '#151617', paint: '#6a7150', paintDark: '#4a5138', seat: '#1d1c1a', rubber: '#141414', kit: '#75694c' };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const tube = (g, c, r, ...pts) => { for (let i = 1; i < pts.length; i++) { // a pipe through some points
    a.set(...pts[i - 1]); b.set(...pts[i]); const l = a.distanceTo(b), m = cyl(g, c, r, r, l + r * 0.6, 0, 0, 0, 0, 0, 0, 7);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
  } };
  const disc = (g, c, r, w, x, y, z, seg = 14) => cyl(g, c, r, r, w, x, y, z, 0, 0, Math.PI / 2, seg);

  const wh = new THREE.Group();
  const ring = (c, R, t, sx) => { const m = new THREE.Mesh(new THREE.TorusGeometry(R, t, 7, 24), paint(c)); m.rotation.y = Math.PI / 2; m.scale.z = sx; wh.add(m); };
  ring(C.tyre, 0.37, 0.062, 0.95); ring(C.alloy, 0.305, 0.02, 1.5);
  for (let i = 0; i < 26; i++) { const t = (i / 26) * Math.PI * 2; for (const s of i % 2 ? [0] : [-1, 1]) box(wh, C.tyre, 0.034, 0.028, 0.05, s * 0.036, Math.cos(t) * (0.432 - Math.abs(s) * 0.012), Math.sin(t) * (0.432 - Math.abs(s) * 0.012), t); } // knobbles
  disc(wh, C.dark, 0.045, 0.14, 0, 0, 0, 10);
  for (let i = 0; i < 14; i++) { const t = (i / 14) * Math.PI * 2, s = i % 2 ? 1 : -1, u = t + s * 0.3; tube(wh, C.steel, 0.0045, [s * 0.045, Math.cos(t) * 0.04, Math.sin(t) * 0.04], [0, Math.cos(u) * 0.3, Math.sin(u) * 0.3]); }
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.13, 18), paint(C.steel)); m.position.x = s * 0.07; m.rotation.y = s * Math.PI / 2; wh.add(m); }

  const fk = new THREE.Group(); // its origin is the front axle; the legs rake back
  for (const s of [-1, 1]) {
    const leg = (t) => [s * 0.1, t * 0.76, t * 0.27];
    tube(fk, C.dark, 0.034, leg(-0.03), leg(0.5)); tube(fk, C.steel, 0.026, leg(0.5), leg(1.0)); cyl(fk, C.black, 0.039, 0.039, 0.05, ...leg(0.5), -0.34, 0, 0, 8);
    tube(fk, C.dark, 0.016, [s * 0.04, 0.86, 0.3], [s * 0.1, 0.93, 0.29], [s * 0.2, 0.94, 0.3], [s * 0.39, 0.945, 0.355]); // handlebar
    tube(fk, C.rubber, 0.022, [s * 0.275, 0.942, 0.32], [s * 0.4, 0.947, 0.358]); tube(fk, C.dark, 0.006, [s * 0.27, 0.94, 0.28], [s * 0.4, 0.935, 0.285]); // grip and lever
    side(fk, C.paintDark, [[0.2, 0.9], [0.21, 1.02], [0.26, 0.99], [0.27, 0.88]], 0.13, 0.01, s * 0.335); // hand guard
  }
  tube(fk, C.dark, 0.016, [-0.11, 0.93, 0.29], [0.11, 0.93, 0.29]); tube(fk, C.alloy, 0.014, [-0.1, 0, 0], [0.1, 0, 0]);
  for (const t of [0.8, 1]) box(fk, C.dark, 0.28, 0.045, 0.1, 0, t * 0.76, t * 0.27 + 0.02, -0.34);
  side(fk, C.paint, [[-0.36, 0.5], [-0.2, 0.555], [0.1, 0.55], [0.3, 0.47], [0.3, 0.45], [0.1, 0.52], [-0.2, 0.525], [-0.36, 0.48]], 0.15, 0.01); // mudguard
  side(fk, C.paint, [[0.06, 0.62], [0.11, 0.84], [0.19, 0.88], [0.22, 0.62]], 0.22, 0.04); // lamp cowl
  cyl(fk, C.black, 0.082, 0.082, 0.04, 0, 0.73, 0.09, Math.PI / 2 - 0.2, 0, 0, 14); cyl(fk, '#f3edd2', 0.067, 0.067, 0.04, 0, 0.728, 0.078, Math.PI / 2 - 0.2, 0, 0, 14);
  box(fk, C.black, 0.12, 0.05, 0.07, 0, 0.88, 0.2, 0.5);

  const bd = new THREE.Group();
  tube(bd, C.dark, 0.034, [0, 1.16, -0.45], [0, 0.93, -0.37]); // steering head, then the cradle
  for (const s of [-1, 1]) {
    tube(bd, C.dark, 0.02, [s * 0.02, 0.98, -0.39], [s * 0.1, 0.42, -0.25], [s * 0.1, 0.33, -0.1], [s * 0.1, 0.35, 0.2], [s * 0.1, 0.8, 0.25]);
    tube(bd, C.dark, 0.018, [s * 0.1, 0.8, 0.2], [s * 0.08, 0.9, 0.88]); tube(bd, C.dark, 0.016, [s * 0.1, 0.52, 0.24], [s * 0.08, 0.88, 0.7]);
    side(bd, C.alloy, [[0.16, 0.51], [0.2, 0.56], [0.78, 0.475], [0.78, 0.425], [0.2, 0.44]], 0.04, 0.008, s * 0.115); // swingarm
    tube(bd, C.black, 0.02, [s * 0.11, 0.42, -0.04], [s * 0.29, 0.41, -0.04]); // foot pegs
    side(bd, C.paint, [[-0.44, 0.98], [-0.2, 1.0], [-0.02, 0.86], [-0.2, 0.66], [-0.36, 0.64]], 0.06, 0.02, s * 0.14); // shrouds
    side(bd, C.paintDark, [[0.02, 0.88], [0.6, 0.93], [0.52, 0.74], [0.18, 0.62]], 0.03, 0.01, s * 0.125); // side panels
  }
  tube(bd, C.alloy, 0.014, [-0.13, 0.45, 0.72], [0.13, 0.45, 0.72]);
  side(bd, C.paint, [[-0.44, 1.0], [-0.3, 1.1], [-0.12, 1.08], [0.04, 0.97], [0.04, 0.86], [-0.36, 0.84]], 0.25, 0.06); cyl(bd, C.black, 0.04, 0.045, 0.03, 0, 1.1, -0.26, 0.1);
  side(bd, C.seat, [[-0.1, 1.03], [0.06, 0.965], [0.35, 0.95], [0.72, 1.0], [0.76, 0.95], [0.4, 0.87], [0, 0.87]], 0.21, 0.035);
  side(bd, C.paint, [[0.5, 0.92], [0.95, 0.99], [1.08, 0.97], [1.06, 0.94], [0.9, 0.945], [0.55, 0.87]], 0.16, 0.012); // tail
  box(bd, C.black, 0.15, 0.2, 0.015, 0, 0.83, 1.02, -0.3); box(bd, '#a0281f', 0.12, 0.045, 0.04, 0, 0.945, 1.06);
  // rack and bedroll
  for (const s of [-1, 1]) tube(bd, C.dark, 0.01, [s * 0.11, 1.02, 0.66], [s * 0.11, 1.03, 0.98]);
  cyl(bd, C.kit, 0.09, 0.09, 0.46, 0, 1.12, 0.84, 0, 0, Math.PI / 2, 10); for (const s of [-1, 1]) cyl(bd, C.black, 0.093, 0.093, 0.025, s * 0.12, 1.12, 0.84, 0, 0, Math.PI / 2, 10);
  // engine: crankcase, covers, finned barrel, sump guard, radiators
  side(bd, C.alloy, [[-0.2, 0.4], [-0.18, 0.6], [0.14, 0.62], [0.2, 0.46], [0.1, 0.36], [-0.14, 0.35]], 0.22, 0.03);
  disc(bd, C.dark, 0.1, 0.27, 0, 0.47, 0.02); disc(bd, C.steel, 0.065, 0.285, 0, 0.47, 0.02); disc(bd, C.dark, 0.065, 0.25, 0, 0.5, -0.12);
  const brl = new THREE.Group(); brl.position.set(0, 0.6, -0.1); brl.rotation.x = -0.2; bd.add(brl);
  box(brl, C.dark, 0.15, 0.26, 0.16, 0, 0.1, 0); for (let i = 0; i < 5; i++) box(brl, C.alloy, 0.19, 0.012, 0.2, 0, 0.03 + i * 0.036, 0); box(brl, C.alloy, 0.16, 0.07, 0.18, 0, 0.235, 0);
  side(bd, C.alloy, [[-0.3, 0.5], [-0.2, 0.32], [0.16, 0.31], [0.16, 0.33], [-0.18, 0.34], [-0.28, 0.5]], 0.24, 0);
  for (const s of [-1, 1]) box(bd, C.black, 0.09, 0.3, 0.04, s * 0.1, 0.8, -0.38, -0.2);
  tube(bd, '#6b5a4a', 0.021, [0.04, 0.72, -0.22], [0.09, 0.6, -0.31], [0.13, 0.44, -0.26], [0.145, 0.5, -0.05], [0.15, 0.62, 0.2]); // exhaust
  tube(bd, C.dark, 0.024, [0.15, 0.62, 0.2], [0.16, 0.7, 0.4]); const can = cyl(bd, C.steel, 0.052, 0.05, 0.42, 0.165, 0.8, 0.6, 1.17, 0, 0, 10); cyl(bd, C.black, 0.035, 0.04, 0.03, 0.165, 0.885, 0.8, 1.17, 0, 0, 10); can.updateMatrix();
  // rear shock, chain
  tube(bd, C.steel, 0.02, [0, 0.85, 0.16], [0, 0.5, 0.28]); for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 5, 10), paint('#8a3a22')); t.position.set(0, 0.6 + i * 0.036, 0.246 - i * 0.012); t.rotation.x = Math.PI / 2 - 0.32; bd.add(t); }
  disc(bd, C.alloy, 0.1, 0.012, -0.085, 0.45, 0.72, 16); for (const y of [0.1, -0.1]) tube(bd, C.black, 0.009, [-0.085, 0.45 + y, 0.72], [-0.085, 0.47 + y * 0.35, 0.16]);
  return (parts = { wheel: bakeGeometry(wh), fork: bakeGeometry(fk), body: bakeGeometry(bd) });
}

export function buildBikeMesh() {
  const P = bikeParts(), root = new THREE.Group(), body = new THREE.Group(), fork = new THREE.Group(); // body: pitched and leaned as one piece
  const part = (geo, to) => { const m = new THREE.Mesh(geo, vertexMat); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  root.add(body); body.add(fork); fork.position.set(0, 0.45, -0.74); root.scale.setScalar(BIKE_SCALE);
  part(P.body, body); part(P.fork, fork);
  const front = part(P.wheel, fork), rear = part(P.wheel, body); rear.position.set(0, 0.45, 0.72);
  return { root, body, front, rear, fork };
}

export class Motorbike {
  constructor(game, pos, yaw, mesh = buildBikeMesh()) {
    this.game = game;
    this.name = 'Motorbike'; this.max = MAX_SPEED; this.boost = BOOST_SPEED; this.power = 7; this.grip = 2.6; this.reach = 1.3;
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = yaw; this.speed = 0;
    this.radius = 0.55; this.height = 1.3; this.onGround = true;
    this.rider = null;
    this.lean = 0; this.tilt = 0; this.steer = 0; this.spin = 0;
    this.hitCd = new Map();
    this.spawnT = 0;
    this.mesh = mesh;
    this.mesh.root.position.copy(this.pos);
    this.mesh.root.rotation.y = yaw;
    game.scene.add(this.mesh.root);
  }

  dispose() { this.mesh.root.removeFromParent(); }

  // Seat position, used to place the rider.
  seat(out) { return out.copy(this.pos); }

  // What is under both wheels: how high the bike stands there, and how steep it is along the way it points. Set down
  // over a hollow it stands on its two wheels; over a crest, on its middle.
  footing(x, z, y) {
    const P = this.game.physics, fx = -Math.sin(this.yaw) * AXLE, fz = -Math.cos(this.yaw) * AXLE, top = y + STEP, r = this.radius * 0.6;
    const f = P.groundAt(x + fx, z + fz, top, 0.12), b = P.groundAt(x - fx, z - fz, top, 0.12), m = P.groundAt(x, z, top, r);
    _foot.y = Math.max(m, Math.min((f + b) / 2, m + 0.3)); _foot.a = Math.atan2(f - b, 2 * AXLE); return _foot;
  }
  // Nothing on wheels goes into water over a metre deep: it stops there, and can only be backed out.
  ford(x0, z0) {
    const W = this.game.world, p = this.pos; if (!W.inWater(p.x, p.z, p.y + 0.3)) return;
    const d = W.depthAt(p.x, p.z); if (d > 1 && d > W.depthAt(x0, z0)) { p.x = x0; p.z = z0; this.speed *= 0.5; this.vel.x *= 0.5; this.vel.z *= 0.5; }
  }
  // The motorbike. Its speed runs along the ground it is on, and it goes up whatever it is pointed at. Over a
  // crest the bike keeps going the way it was going: once the ground drops away faster than it falls, it is in the air.
  update(dt, input) {
    const g = this.game, P = g.physics, riding = !!this.rider && input, k = (c) => riding && input.down(c);
    const thr = riding ? axis(input, 'KeyW', 'KeyS') : 0, steerIn = riding ? axis(input, 'KeyA', 'KeyD') : 0, brake = k('Space');
    const wet = g.world.inWater(this.pos.x, this.pos.z, this.pos.y + 0.3), cap = wet ? 6 : k('ShiftLeft') && thr > 0 ? this.boost : this.max * part(thr);
    this.steer = damp(this.steer, steerIn, 8, dt);
    const n = clamp(Math.ceil(Math.max(Math.abs(this.speed), this.vel.length()) * dt / 0.25), 1, 12), h = dt / n, was = this.onGround;
    let wall = 0;
    for (let i = 0; i < n; i++) {
      const sp = Math.abs(this.speed);
      // steering is sharper at low speed and gentler when fast, and reverses when backing up; in the air it only turns the bike
      this.yaw += this.steer * (this.onGround ? this.grip * Math.min(1, sp / 4) / (1 + sp / 22) * Math.sign(this.speed || 1) : 0.7) * h;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      if (this.onGround) {
        const a = this.footing(this.pos.x, this.pos.z, this.pos.y).a, up = Math.sin(a) * Math.sign(this.speed || 1); this.wasA = a;
        // it climbs anything: a hill only takes some of its top speed, half of it on the steepest, and never stops it
        const top = cap * (1 - 0.5 * Math.max(0, thr > 0 ? Math.sin(a) : 0));
        if (thr > 0) this.speed += (this.speed < 0 ? BRAKES : clamp(this.power * 1.9 * (1 - this.speed / top), -9, this.power)) * h;
        else if (thr < 0) this.speed -= (this.speed > 0.5 ? BRAKES : this.speed > -REVERSE ? 7 : 0) * h;
        else this.speed -= Math.sign(this.speed) * Math.min(sp, (riding ? 0.7 + 0.011 * sp * sp : 4) * h);
        if (brake) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), BRAKES * h);
        if (up < 0 || thr === 0) this.speed -= PULL * 0.55 * Math.sin(a) * h; // downhill it runs away with you; off the throttle a climb slows it
        if (thr === 0 && Math.abs(this.speed) < 0.6) this.speed = 0; // a boot down: it does not creep away
        this.speed = clamp(this.speed, -REVERSE, 29);
        this.vel.set(fx * this.speed * Math.cos(a), this.vel.y, fz * this.speed * Math.cos(a));
      } else this.vel.y -= PULL * h;
      // one step along
      const x0 = this.pos.x, z0 = this.pos.z, hs = Math.hypot(this.vel.x, this.vel.z);
      this.pos.x = clamp(x0 + this.vel.x * h, -EDGE, EDGE); this.pos.z = clamp(z0 + this.vel.z * h, -EDGE, EDGE); P.resolveH(this); this.ford(x0, z0);
      if (hs > 0.5) { // a wall or a tree in the way
        const got = ((this.pos.x - x0) * this.vel.x + (this.pos.z - z0) * this.vel.z) / (hs * h);
        if (got < hs * 0.45) { wall = Math.max(wall, hs - got); const q = Math.max(0, got / hs) * 0.3; this.speed *= q; this.vel.x *= q; this.vel.z *= q; }
      }
      if (this.onGround) {
        const y0 = this.pos.y, F = this.footing(this.pos.x, this.pos.z, y0), free = this.vel.y - PULL * h, vy = Math.min((F.y - y0) / h, sp * Math.sin(Math.abs(this.wasA)) + 1.5);
        // the weight goes on up (or level) while the wheels follow the ground down, as far as the springs let them
        this.vel.y = Math.max(vy, free); this.gap = vy >= free ? 0 : (this.gap || 0) + (free - vy) * h;
        if (this.gap > SPRING && sp > 3) { this.onGround = false; this.pos.y = F.y + this.gap; this.gap = 0; this.airT = 0; this.vel.y = clamp(this.vel.y, -30, 20); }
        else this.pos.y = F.y;
      } else {
        const y0 = this.pos.y; this.pos.y += this.vel.y * h; this.airT += h; if (this.vel.y > 0) P.ceiling(this, y0);
        const F = this.footing(this.pos.x, this.pos.z, Math.max(y0, this.pos.y));
        if (this.pos.y <= F.y) { // down. What matters is how squarely it meets the ground: a downslope takes it softly
          const c = Math.cos(F.a), s = Math.sin(F.a), along = (this.vel.x * fx + this.vel.z * fz) * c + this.vel.y * s, hit = Math.max(0, (this.vel.x * fx + this.vel.z * fz) * s - this.vel.y * c);
          this.pos.y = F.y; this.onGround = true; this.gap = 0; this.wasA = F.a; this.speed = along * (1 - clamp((hit - 8) / 40, 0, 0.3)); this.vel.y = this.speed * s; this.landed(hit);
          if (this.game.player.ride !== this && riding) return; // thrown off
        }
      }
    }
    if (wall > 6) { g.audio.bump(this.pos, wall); if (this.rider && this.rider.isPlayer) this.rider.shakeT = Math.min(0.4, wall * 0.02); }
    if (this.rider) this.runOver(dt);
    this.pose(dt, Math.abs(this.speed), -Math.sin(this.yaw), -Math.cos(this.yaw), was);
  }
  // Coming down: the springs take most of it. From really high up the rider is hurt, and higher still thrown off.
  landed(hit) {
    const g = this.game, pl = this.rider; if (hit < 2.5) return;
    this.squat = Math.max(this.squat || 0, Math.min(0.17, hit * 0.014)); if (!pl) return;
    g.audio.land(); if (!pl.isPlayer) return;
    if (hit > 6) { pl.shakeT = Math.min(0.35, hit * 0.018); const f = Math.min(8, hit * 0.6) | 0; for (const s of [-1, 1]) g.effects.burst(this.pos.clone().setY(this.pos.y + 0.1).add(_foot.v.set(s * 0.3, 0, s * 0.3)), new THREE.Vector3(0, 0.6, 0), 0x8a7a60, f, 2.5); }
    if (hit > 17) pl.takeRaw(Math.round((hit - 17) * 6), 'fall');
    if (hit > 23 && pl.ride === this) pl.dismount();
  }

  pose(dt, sp) {
    const m = this.mesh;
    // visuals: pitch to the ground (in the air the nose follows the flight, so that it comes down wheels first), lean
    // into turns, spin the wheels, sink on the springs
    const tiltT = this.onGround ? this.footing(this.pos.x, this.pos.z, this.pos.y).a : clamp(Math.atan2(this.vel.y, Math.max(4, Math.hypot(this.vel.x, this.vel.z))) * 0.7 + 0.08, -0.6, 0.55);
    this.tilt = damp(this.tilt, tiltT, this.onGround ? 14 : 3.2, dt); this.squat = damp(this.squat || 0, 0, 7, dt); m.body.position.y = -this.squat;
    this.lean = damp(this.lean, this.rider ? this.steer * Math.min(1, sp / 12) * 0.38 : 0.18, 6, dt);
    this.spin += (this.speed / (0.45 * BIKE_SCALE)) * dt;
    m.root.position.copy(this.pos);
    m.root.rotation.set(0, this.yaw, 0);
    m.body.rotation.set(this.tilt, 0, this.lean);
    m.front.rotation.x = -this.spin; m.rear.rotation.x = -this.spin;
    m.fork.rotation.y = this.steer * 0.35;
    if (this.spawnT < 1) { this.spawnT = Math.min(1, this.spawnT + dt * 4); const s = 0.4 + 0.6 * this.spawnT; m.root.scale.setScalar(s * BIKE_SCALE); }
  }

  // Ride into a bot to knock it down: damage scales with speed.
  runOver() {
    const g = this.game, sp = Math.abs(this.speed);
    if (sp < (this.car ? 5 : 9)) return;
    for (const b of g.bots) {
      if (!b.alive || b.mode !== 'ground') continue;
      const dx = b.pos.x - this.pos.x, dz = b.pos.z - this.pos.z, dy = b.pos.y - this.pos.y;
      if (dx * dx + dz * dz > this.reach * this.reach || Math.abs(dy) > 1.5) continue;
      const last = this.hitCd.get(b) || -9;
      if (g.time - last < 1) continue;
      this.hitCd.set(b, g.time);
      const dmg = Math.round(sp * (this.car ? 9 : 4));
      const res = b.takeDamage(dmg, this.rider, false, null, 'bike');
      if (this.rider.isPlayer) {
        this.rider.damageDealt += dmg;
        g.hud.hitmarker(false, res.killed);
      }
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      b.vel.x += fx * sp * 0.5; b.vel.z += fz * sp * 0.5; b.vel.y = 5;
      g.effects.burst(b.pos.clone().setY(b.pos.y + 1), new THREE.Vector3(fx, 0.5, fz), 0xffffff, 8);
      g.audio.bump(this.pos, 14);
      this.speed *= 0.75;
    }
  }
}

const _end = { pos: new THREE.Vector3(), radius: 1.15, height: 2.1 };
// The armoured 4x4 drives by its own, older rules.
class Wheels extends Motorbike {
  update(dt, input) {
    const g = this.game, ph = g.physics;
    const riding = !!this.rider && input;
    const fwdX = -Math.sin(this.yaw), fwdZ = -Math.cos(this.yaw);
    const thr = riding ? axis(input, 'KeyW', 'KeyS') : 0; // (a trigger half pressed: half the speed)
    const steerIn = riding ? axis(input, 'KeyA', 'KeyD') : 0;
    const boost = riding && input.down('ShiftLeft') && thr > 0;
    const inWater = g.world.inWater(this.pos.x, this.pos.z, this.pos.y + 0.3);
    const cap = inWater ? 6 : boost ? this.boost : this.max * part(thr);

    if (this.onGround) {
      if (thr > 0) this.speed += (this.speed < cap ? this.power * (boost ? 1.35 : 1) * (1 - 0.5 * Math.max(0, this.speed / cap) ** 2) : -6) * dt;
      else if (thr < 0) this.speed -= (this.speed > 0.5 ? 26 : 7) * dt;
      else this.speed = damp(this.speed, 0, riding ? 0.5 : 2.5, dt);
      if (riding && input.down('Space')) this.speed = damp(this.speed, 0, 4, dt); // hand brake
      this.speed = clamp(this.speed, -REVERSE, Math.max(cap, this.speed - 10 * dt));
      // gravity along the slope: slower uphill, faster downhill
      const y0 = this.pos.y, hHere = g.world.floorAt(this.pos.x, this.pos.z, y0), hAhead = g.world.floorAt(this.pos.x + fwdX * 1.5, this.pos.z + fwdZ * 1.5, y0);
      const pull = clamp((hAhead - hHere) / 1.5, -1, 1) * GRAV * (g.world.cratered(this.pos.x, this.pos.z) ? 0.2 : 0.55), dig = thr > 0 && pull > 0 ? Math.min(pull, this.low * (boost ? 1.35 : 1)) : 0; // (heavy to get going on the level; up a hill, in low gear, it has more to give)
      this.speed -= (pull - dig) * dt;
    }
    // steering is sharper at low speed and gentler when fast; it reverses when backing up
    this.steer = damp(this.steer, steerIn, 8, dt);
    const sp = Math.abs(this.speed);
    const turn = this.steer * this.grip * Math.min(1, sp / 4) / (1 + sp / 22) * Math.sign(this.speed || 1);
    if (this.onGround) this.yaw += turn * dt;

    const prevX = this.pos.x, prevZ = this.pos.z;
    this.vel.x = -Math.sin(this.yaw) * this.speed;
    this.vel.z = -Math.cos(this.yaw) * this.speed;
    this.vel.y -= GRAV * dt;
    const wasGround = this.onGround, vyBefore = this.vel.y;
    ph.moveCharacter(this, dt);
    // its nose and its tail are as solid as its middle
    for (let i = 0; i < 2; i++) for (const k of [1.62, -1.62]) {
      const dx = -Math.sin(this.yaw) * k, dz = -Math.cos(this.yaw) * k, q = _end.pos.set(this.pos.x + dx, this.pos.y, this.pos.z + dz); q.y = Math.max(q.y, Math.min(q.y + 0.8, g.world.heightAt(q.x, q.z)));
      ph.resolveH(_end); this.pos.x = q.x - dx; this.pos.z = q.z - dz;
    }
    this.pos.x = clamp(this.pos.x, -EDGE, EDGE); this.pos.z = clamp(this.pos.z, -EDGE, EDGE); this.ford(prevX, prevZ);
    // hitting a wall or a tree: lose most of the speed
    const moved = ((this.pos.x - prevX) * -Math.sin(this.yaw) + (this.pos.z - prevZ) * -Math.cos(this.yaw)) / dt;
    if (sp > 3 && Math.abs(moved) < sp * 0.45) {
      const impact = sp - Math.abs(moved);
      this.speed = moved * 0.3;
      if (impact > 6) {
        g.audio.bump(this.pos, impact);
        if (this.rider && this.rider.isPlayer) this.rider.shakeT = Math.min(0.4, impact * 0.02);
      }
    }
    if (this.onGround && !wasGround && vyBefore < -9 && this.rider) g.audio.land();

    if (this.rider) this.runOver(dt);

    this.pose(dt, sp, fwdX, fwdZ);
  }
}

// Riding pose helper: rider follows the bike's orientation.
export function placeRider(bike, model) {
  const r = model.root;
  r.position.copy(bike.pos); r.position.y -= (bike.squat || 0) * BIKE_SCALE;
  r.rotation.set(0, bike.yaw, 0);
  model.body.rotation.set(bike.tilt, 0, bike.lean);
}


// The inside of a 4x4's or a truck's cab that is apart from its hull: the glass, the steering wheel that turns, and where two men sit.
let rimGeo = null;
export function jeepCab(body, truck = false) {
  const SEAT = truck ? TRUCK_SEAT : JEEP_SEAT, WHEEL = truck ? TRUCK_WHEEL : JEEP_WHEEL;
  if (!rimGeo) {
    const g = new THREE.Group(), T = (geo) => { const m = new THREE.Mesh(geo, paint(COL.black)); g.add(m); return m; };
    T(new THREE.TorusGeometry(0.17, 0.016, 8, 24)); T(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12)).rotation.x = Math.PI / 2;
    for (const a of [0, 2.2, -2.2]) { const m = T(new THREE.BoxGeometry(0.022, 0.15, 0.012)); m.rotation.z = a; m.position.set(-Math.sin(a) * 0.09, Math.cos(a) * 0.09, 0); }
    rimGeo = bakeGeometry(g);
  }
  const glass = truck ? truckGlass() : jeepGlass(); glass.renderOrder = 2; body.add(glass);
  const col = new THREE.Group(); col.position.set(...WHEEL); col.rotation.x = -0.35; body.add(col);
  const wheelM = new THREE.Mesh(rimGeo, vertexMat); col.add(wheelM);
  const seats = [-1, 1].map((s) => { const o = new THREE.Group(); o.position.set(s * Math.abs(SEAT[0]), SEAT[1], SEAT[2]); body.add(o); return o; }); // the driver's on the left, then the passenger's
  return { glass, steering: wheelM, col, seats };
}
const _sc = new THREE.Vector3();
export function sit(seat, model) {
  seat.updateWorldMatrix(true, false); seat.matrixWorld.decompose(model.root.position, model.root.quaternion, _sc);
  model.body.rotation.set(0, 0, 0);
}
// Armoured 4x4. The hull is one baked mesh shared by every copy; the four wheels are separate.
const hulls = new Map();
let tyre = null;
// a hull and its small fittings, which show only near the eye (motorpool.js twoParts)
export function hullOf([main, fine]) {
  const hull = lodded(new THREE.Mesh(main, vertexMat), 0.03), bits = lodded(new THREE.Mesh(fine, vertexMat), 0.03); hull.castShadow = hull.receiveShadow = bits.receiveShadow = true; hull.add(bits); hull.userData.bits = bits; return hull;
}
// The gun on the roof: a ring that turns, with its shields, and in it the machine gun, which tips about its pintle.
const RING = [0, 2.3, 0.2], PIN = [0, 2.46, 0.02], tops = new Map();
function carMesh(paint) {
  if (!hulls.has(paint)) {
    const top = [new THREE.Group(), new THREE.Group()], g = paint === 'tan' ? jeepBody(COL.tan, COL.tanDark, null, top) : paint === 'green' ? jeepBody('#4f7d4b', '#376038', null, top) : jeepBody(COL.olive, COL.oliveDark, null, top);
    hulls.set(paint, twoParts(g).map((g) => withLods(dusty(bakeGeometry(g)), HULL)));
    tops.set(paint, top.map((g, i) => { const o = i ? PIN : RING, q = dusty(bakeGeometry(g)); q.translate(-o[0], -o[1], -o[2]); return withLods(q, HULL); }));
  }
  if (!tyre) { const t = new THREE.Group(); wheel(t, JEEP.wheelR, 0.36, 0, 0, 0); tyre = withLods(dusty(bakeGeometry(t), -JEEP.wheelR), HULL); }
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const hull = hullOf(hulls.get(paint)); body.add(hull);
  const wheels = JEEP.wheels.map(([x, z]) => { const m = lodded(new THREE.Mesh(tyre, vertexMat), 0.03); m.position.set(x, JEEP.wheelR, z); m.rotation.order = 'YXZ'; m.castShadow = true; body.add(m); return m; });
  const [tg, gg] = tops.get(paint).map((q) => { const m = lodded(new THREE.Mesh(q, vertexMat), 0.03); m.castShadow = m.receiveShadow = true; return m; }), ring = new THREE.Group(), gun = new THREE.Group(), muzzle = new THREE.Object3D(), stand = new THREE.Object3D();
  ring.position.set(...RING); body.add(ring); ring.add(tg, gun, stand); gun.position.set(0, PIN[1] - RING[1], PIN[2] - RING[2]); gun.add(gg, muzzle); muzzle.position.set(0, 0.06, -1.62);
  stand.position.set(0, -1.07, 0.5); // (where the gunner stands, inside on the step under the hatch)
  return { root, body, hull, wheels, cab: jeepCab(body), turret: { ring, gun, muzzle, stand, slide: gg } };
}

export class Car extends Wheels {
  constructor(game, pos, yaw, paint) {
    super(game, pos, yaw, carMesh(paint)); this.whole = new Whole('car ' + (paint === 'tan' || paint === 'green' ? paint : 'olive'), this.mesh);
    this.name = 'Armoured 4x4'; this.car = true;
    this.max = 11; this.boost = 14.5; /* (40 and 52 km/h) */ this.power = 4.3; this.low = 3.2; this.grip = 1.5; this.reach = 2.2;
    this.radius = 1.2; this.height = 2.1; this.spawnT = 1; this.roll = 0; this.dead = false; this.home = { x: pos.x, y: pos.y, z: pos.z, yaw };
    this.colliders = [];
  }
  seatRider(model) { sit(this.mesh.cab.seats[0], model); }
  // Parked, it is solid; driven, it must not collide with itself.
  park() {
    this.unpark();
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const k of [-1.5, 0, 1.5]) this.colliders.push(this.game.physics.add({ type: 'cyl', kind: 'vehicle', x: this.pos.x + fx * k, z: this.pos.z + fz * k, r: 1.15, minY: this.pos.y - 0.5, maxY: this.pos.y + 2.1, shape: { geo: this.mesh.hull.geometry, of: this.mesh.hull } }));
    this.parked = true; this.settle = 1;
  }
  unpark() { this.whole.off(); for (const c of this.colliders) this.game.physics.remove(c); this.colliders.length = 0; this.parked = false; }
  // Blown up: in pieces, whoever was in it with it. Another stands where it was left at first, once he is well away.
  wreck() {
    if (this.dead) return; const g = this.game, pl = g.player; this.dead = true; this.deadAt = g.time; this.unpark(); this.vel.set(0, 0, 0); this.speed = 0;
    shatter(this.mesh.root, this.pos.clone().setY(this.pos.y + 0.9), { keep: 0.3, pieces: 32 }); this.mesh.root.visible = false; if (pl.ride === this) { pl.dismount(); pl.takeRaw(9999, 'blast'); }
    for (const v of g.campaign.traffic.list) if (v.visit && v.visit.lent === this) { v.car = this; v.state = 'gone'; v.since = g.time; v.visit = null; v.mesh.root.removeFromParent(); } // (its crew go on on foot)
    g.campaign.burning.push({ p: this.pos.clone().setY(this.pos.y + 1.2), until: g.time + 6, t: 0 });
  }
  renew() { const g = this.game, h = this.home, far = (p) => Math.hypot(p.x - h.x, p.z - h.z) > 260; if (g.time - this.deadAt < 45 || !far(g.player.pos) || !far(g.camera.position)) return; this.dead = false; this.yaw = h.yaw; this.pos.set(h.x, h.y, h.z); this.park(); }
  // Left alone: roll to a stop, then just sit there.
  idle(dt) {
    if (this.dead) { this.renew(); return; }
    const c = this.game.camera.position, dx = this.pos.x - c.x, dz = this.pos.z - c.z;
    this.mesh.root.visible = dx * dx + dz * dz < Math.min(450, this.game.scene.fog.far) ** 2;
    this.mesh.hull.userData.bits.visible = dx * dx + dz * dz < NEAR * NEAR;
    if (this.parked) { if (this.settle > 0 && this.mesh.root.visible) { this.settle -= dt; this.pose(dt, 0, -Math.sin(this.yaw), -Math.cos(this.yaw)); }
      if (this.mesh.root.visible) { const T = this.mesh.turret, w = this.mesh.wheels[0].rotation; this.whole.look(this.game, this.pos, T.ring.rotation.y === 0 && T.gun.rotation.x === 0 && T.slide.position.z === 0, w.x !== 0 || w.y !== 0); } return; }
    this.update(dt, null);
    if (Math.abs(this.speed) < 0.3 && this.onGround) { this.speed = 0; this.vel.set(0, 0, 0); this.park(); }
  }
  pose(dt, sp, fwdX, fwdZ) {
    this.mesh.hull.userData.bits.visible = this.pos.distanceToSquared(this.game.camera.position) < NEAR * NEAR;
    const W = this.game.world, m = this.mesh, { x, y, z } = this.pos, rx = -fwdZ, rz = fwdX;
    const at = (a, b) => { const h = W.floorAt(x + fwdX * a + rx * b, z + fwdZ * a + rz * b, y); return Math.abs(h - y) < 1.8 ? h : y; };
    const tilt = this.onGround ? Math.atan2((at(1.6, 0.9) + at(1.6, -0.9) - at(-1.6, 0.9) - at(-1.6, -0.9)) / 2, 3.2) : clamp(this.vel.y * 0.02, -0.25, 0.25);
    const roll = this.onGround ? Math.atan2((at(1.6, 0.9) + at(-1.6, 0.9) - at(1.6, -0.9) - at(-1.6, -0.9)) / 2, 1.8) : 0;
    this.tilt = damp(this.tilt, tilt, 8, dt);
    this.roll = damp(this.roll, roll + this.steer * Math.min(1, sp / 15) * -0.05, 7, dt);
    this.spin += (this.speed / JEEP.wheelR) * dt;
    m.root.position.copy(this.pos); m.root.rotation.set(0, this.yaw, 0);
    m.body.rotation.set(this.tilt, 0, this.roll); m.cab.steering.rotation.z = this.steer * 0.9;
    m.wheels.forEach((w, i) => { w.rotation.x = -this.spin; w.rotation.y = i < 2 ? this.steer * 0.45 : 0; });
  }
}
