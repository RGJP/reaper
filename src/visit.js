// A vehicle's crew stopping by: at a base, or at the end of a road, they open the doors, climb out, take their rifles from the
// cab, shut the doors behind them and walk a round of the place; after a while they come back, get in and drive on (traffic.js).
// While he is getting in or out a soldier follows a script instead of his own head (soldier.js update); the moment he has
// anything to worry about he drops it and is an ordinary soldier, standing beside the vehicle.
import * as THREE from 'three';
import { Car } from './vehicle.js';
import { SIZE } from './character.js';
import { angleWrap, clamp } from './util.js';

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const ease = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const turn = (a, b, k) => a + angleWrap(b - a) * k;
const FAR = 200; // beyond this nobody sees them: it is all taken as done

// One man getting out (kind 'out') or in ('in'). seat 0: the driver, 1: beside him, 2: out over the tailgate of a truck.
class Step {
  constructor(visit, b, seat, kind) {
    this.w = visit; this.b = b; this.seat = seat; this.kind = kind; this.t = 0; this.seated = kind === 'out'; this.held = kind === 'in';
    this.wait = kind === 'out' ? 0.6 + seat * 0.45 + Math.random() * 0.7 : 0; this.from = b.pos.clone(); this.yaw0 = b.yaw; this.said = {};
    this.F = visit.foot(seat); this.S = visit.inside(seat); this.last = b.pos.clone();
    const y = visit.v.yaw; this.away = seat === 2 ? y + Math.PI : y + (seat ? -1 : 1) * Math.PI / 2; this.cab = this.away + Math.PI;
    this.far = Math.max(0.55, Math.hypot(this.F.x - b.pos.x, this.F.z - b.pos.z) / 1.7); // (something was in his way: straight there, at a walk)
    if (kind === 'out') b.setHeld(null);
  }
  once(k, f) { if (!this.said[k]) { this.said[k] = true; f(); } }
  door(k) { if (this.seat < 2) this.w.v.doors[this.seat] = k; }
  sound(k) { if (this.seat < 2) this.w.T.g.audio.carDoor(this.F, k); }
  // a stretch of the script: how far through it he is, 0 to 1, and the clock moved past it for the next
  part(len) { const k = clamp((this.c - this.at) / len, 0, 1); this.at += len; return k; }
  run(dt) {
    const b = this.b; this.t += dt; this.c = this.t - this.wait; this.at = 0;
    let pick = 0, touch = 0, seat = false, low = false, yaw = this.w.v.yaw; const pos = _p, tail = this.seat === 2;
    if (this.kind === 'out') {
      const open = tail ? 1 : this.part(0.7), out = this.part(tail ? 0.95 : 1.15), round = tail ? 1 : this.part(0.4), reach = tail ? 1 : this.part(0.65), shut = tail ? 1 : this.part(0.55);
      if (this.c > 0) this.once('open', () => this.sound(true));
      this.door(ease(0, 1, open) * (1 - ease(0.1, 1, shut)));
      if (out > 0.55 && tail) this.arm(); if (reach > 0.55) this.arm(); if (shut >= 1) this.once('shut', () => this.sound(false));
      seat = out < 0.34 && !tail; low = out >= (tail ? 0 : 0.34) && out < 0.8; const e = ease(0.12, 0.95, out);
      pos.lerpVectors(this.S, this.F, e); pos.y = this.S.y + (this.F.y - this.S.y) * ease(0.3, 0.92, out) + (tail ? 0.25 * Math.sin(Math.PI * out) : 0);
      yaw = turn(this.w.v.yaw + (tail ? Math.PI : 0), this.away, ease(0, 0.45, out)); yaw = turn(yaw, this.cab, tail ? 0 : ease(0, 1, round)); yaw = turn(yaw, this.w.v.yaw + (this.seat ? 0.5 : -0.5), ease(0.35, 1, shut) * (tail ? 0 : 1));
      pick = Math.sin(Math.PI * reach) * (tail ? 0 : 0.55); touch = open < 1 ? 0 : Math.sin(Math.PI * shut);
      this.seated = out < 0.3; if (shut >= 1) { this.arm(); this.finish(); return true; }
    } else {
      const walk = this.part(this.far), open = tail ? 1 : this.part(0.7), stow = tail ? 1 : this.part(0.6), inn = this.part(tail ? 1.1 : 1.25), shut = tail ? 1 : this.part(0.55);
      if (walk >= 1) this.once('open', () => this.sound(true)); if (shut >= 0.9) this.once('shut', () => this.sound(false));
      this.door(ease(0, 1, open) * (1 - ease(0.1, 1, shut)));
      if (stow > 0.5 && inn > 0) this.disarm(); else if (stow > 0.6) this.disarm();
      const e = ease(0.08, 0.9, inn); pos.lerpVectors(this.from, this.F, walk); if (inn > 0) { pos.lerpVectors(this.F, this.S, e); pos.y = this.F.y + (this.S.y - this.F.y) * ease(0.05, 0.62, inn); }
      yaw = turn(this.yaw0, Math.atan2(-(this.F.x - this.from.x), -(this.F.z - this.from.z)), this.far > 0.8 ? ease(0, 0.25, walk) : 0); yaw = turn(yaw, tail ? this.w.v.yaw : this.cab, ease(this.far > 0.8 ? 0.8 : 0, 1, walk)); if (!tail) yaw = turn(yaw, this.w.v.yaw, ease(0.3, 0.95, inn));
      seat = !tail && inn > 0.62; low = inn > 0.15 && !seat; pick = Math.sin(Math.PI * stow) * (tail ? 0 : 0.55); touch = walk < 1 ? 0 : open < 1 ? Math.sin(Math.PI * open) : 0;
      this.seated = inn >= 1; this.ready = shut >= 1 && inn >= 1; if (tail && this.seated) { b.model.root.visible = false; b.pos.copy(pos); return false; } // (under the canvas)
    }
    this.pose(dt, pos, yaw, { seat, low, pick, touch });
    return false;
  }
  arm() { const b = this.b; if (!this.held) { this.held = true; b.setHeld('rifle', b.weapon); } }
  disarm() { if (this.held) { this.held = false; this.b.setHeld(null); } }
  pose(dt, pos, yaw, { seat, low, pick, touch }) {
    const b = this.b, s = b.animState, cam = b.game.camera.position, h = Math.max(dt, 1e-3);
    b.vel.set((pos.x - this.last.x) / h, 0, (pos.z - this.last.z) / h); if (seat) b.vel.set(0, 0, 0); this.last.copy(pos);
    b.pos.copy(pos); b.yaw = yaw; b.yawV = 0; b.look = 0; b.onGround = true; b.crouch = low; b.pitch = 0;
    s.riding = seat; s.seat = seat ? (this.seat ? 'pass' : 'car') : null; s.steer = 0; s.weapon = this.held ? 'rifle' : 'none'; s.ready = 0; s.pick = pick; s.sprint = false;
    b.model.root.visible = b.pos.distanceToSquared(cam) < 170 * 170;
    s.touch = null;
    if (touch > 0.02 && b.model.root.visible) { // his hand on the edge of the door as it swings
      const d = this.w.v.mesh.doors[this.seat]; d.g.updateWorldMatrix(true, false); _q.copy(d.grip).applyMatrix4(d.g.matrixWorld); b.model.root.updateWorldMatrix(true, false); b.model.root.worldToLocal(_q).divideScalar(SIZE); s.touch = { x: _q.x, y: _q.y, z: _q.z, k: touch, i: this.seat ? 1 : 0 };
    }
    b.updateModel(dt);
  }
  // back to being his own man, on his feet beside the vehicle
  finish() {
    const b = this.b, s = b.animState; s.riding = false; s.seat = null; s.pick = 0; s.touch = null; s.ready = undefined; b.crouch = false; b.pos.copy(this.F); b.vel.set(0, 0, 0); b.lastPos.copy(b.pos); b.waitT = 0.2 + Math.random() * 0.8; b.yaw0 = b.yaw; b.path = null; b.script = null;
    s.weapon = 'rifle'; b.setHeld('rifle', b.weapon);
  }
  // something is wrong: out of it, whatever he was doing
  abort() { const was = this.c > (this.kind === 'out' ? 0.3 : this.far); this.finish(); if (was && this.seat < 2) this.w.v.doors[this.seat] = 1; if (this.kind === 'in' && !was) this.b.pos.copy(this.from); }
}

export class Visit {
  constructor(traffic, v) {
    this.T = traffic; this.v = v; this.phase = 'out'; this.lent = null; this.t0 = traffic.g.time;
    v.state = 'visit'; v.speed = 0; v.visit = this; traffic.collide(v, true);
    const g = traffic.g, pts = this.round(); let lead = null;
    v.crew.slice(0, v.aboard ?? v.crew.length).forEach((b, i) => {
      if (v.down && v.down.has(i)) return;
      const F = this.foot(i), S = this.inside(i);
      b.deploy(F.x, F.z, F.y, v.yaw, v.group, { type: 'patrol', points: pts, i: 0, lead, place: i }); if (!lead) lead = b;
      b.reserve = false; b.pos.copy(S); b.waitT = 0; b.model.root.position.copy(S); b.script = new Step(this, b, i, 'out');
    });
    if (v.men) for (const m of v.men) m.root.visible = false;
    this.until = g.time + 70 + Math.random() * 45;
  }
  get crew() { return this.v.crew.filter((b) => b.alive && !b.reserve); }
  spot(x, z) { const v = this.v, c = Math.cos(v.yaw), n = Math.sin(v.yaw), g = this.T.g, X = v.pos.x + x * c + z * n, Z = v.pos.z - x * n + z * c; return new THREE.Vector3(X, g.physics.groundAt(X, Z, g.world.heightAt(X, Z) + 1, 0.3), Z); }
  // where he stands beside his door, and where he sits
  foot(i) { const T = this.v.kind === 'truck', s = i ? 1 : -1; return i === 2 ? this.spot(0.35, 4.7) : this.spot(s * (T ? 1.95 : 1.8), T ? -1.0 : 0.25); }
  inside(i) {
    if (i === 2) { const p = this.spot(0.2, 3.1); p.y = this.v.pos.y + 1.2; return p; }
    const s = this.v.mesh.cab.seats[i]; this.v.mesh.root.updateWorldMatrix(true, true); return s.getWorldPosition(new THREE.Vector3());
  }
  // the round they walk: the base's own, from the point nearest the gate; elsewhere a turn about the place
  round() {
    const v = this.v, g = this.T.g, W = g.world, end = v.dir > 0 ? v.route.b : v.route.a, base = end && end.base; let pts;
    if (base) pts = base.loops[0].map((q) => this.T.c.walkable(q.x, q.z));
    else {
      pts = []; const a0 = Math.random() * 6;
      for (let i = 0; i < 7; i++) { const a = a0 + i * 0.9; for (const r of [15, 11, 8, 6]) { const x = v.pos.x + Math.cos(a) * r, z = v.pos.z + Math.sin(a) * r, y = W.heightAt(x, z); if (g.physics.blockedAt(x, z, y + 0.2, 0.7) || W.inWater(x, z, y) || Math.abs(y - v.pos.y) > 2.5) continue; pts.push({ x, z }); break; } }
      if (pts.length < 2) pts = [this.spot(3.5, -4), this.spot(3.5, 4), this.spot(-3.5, 4), this.spot(-3.5, -4)].map((q) => ({ x: q.x, z: q.z }));
    }
    let k = 0, kd = 1e9; pts.forEach((q, i) => { const d = Math.hypot(q.x - v.pos.x, q.z - v.pos.z); if (d < kd) { kd = d; k = i; } });
    return [...pts.slice(k + 1), ...pts.slice(0, k + 1)];
  }

  update(dt, d) {
    const v = this.v, g = this.T.g, t = g.time;
    for (const b of v.crew) if (b.script && !b.alive) { if (b.script.w === this) { b.pos.copy(b.script.F); b.animState.riding = false; b.animState.seat = null; b.animState.touch = null; } b.script = null; } // shot in his seat: he goes down beside it, not in the air
    this.lend(d);
    if (v.state !== 'visit') return;
    const men = this.crew, uneasy = men.some((b) => b.state !== 'calm' || b.grab) || v.group.hot;
    if (!men.length) return this.abandoned();
    if (d > FAR && !uneasy) return this.away(men); // nobody to see it: they are in and gone
    if (uneasy) { this.until = Math.max(this.until, t + 14); if (this.phase !== 'out') { this.phase = 'patrol'; for (const b of men) if (b.script) b.script.abort(); this.recall(men, false); } }
    if (this.phase === 'out') { if (!men.some((b) => b.script)) { this.phase = 'patrol'; this.home = false; } }
    else if (this.phase === 'patrol') { if (t > this.until && !this.lent && !uneasy) { this.phase = 'board'; this.boardAt = t; this.recall(men, true); } }
    else {
      men.forEach((b, i) => {
        if (b.script) return; const F = this.foot(i), W = this.way(b, i, F); b.orders.x = W.x; b.orders.z = W.z; const q = Math.hypot(b.pos.x - F.x, b.pos.z - F.z);
        if (q < 1.5 || (t - this.boardAt > 28 && q < 7) || t - this.boardAt > 45) b.script = new Step(this, b, i, 'in');
      });
      if (men.every((b) => b.script && (b.script.ready || (b.script.seat === 2 && b.script.seated)))) this.away(men);
    }
  }
  // the way to his door from where he is: round the nose or the tail of the vehicle, not into the side of it
  way(b, i, F) {
    const v = this.v, c = Math.cos(v.yaw), n = Math.sin(v.yaw), dx = b.pos.x - v.pos.x, dz = b.pos.z - v.pos.z, x = dx * c - dz * n, z = dx * n + dz * c, L = v.K.len, side = x < 0 ? -1 : 1, s = i ? 1 : -1;
    if (i === 2) return z > L - 0.4 || Math.abs(x) > 6 ? F : this.spot(side * 2.8, L + 1.6);
    if (x * s > 1.3) return F;
    return Math.abs(z) > L + 0.6 ? this.spot(s * 3.2, z) : this.spot(side * 2.8, (z < 0 ? -1 : 1) * (L + 2.4));
  }
  // back to the vehicle, each to his own door; or on with the round
  recall(men, on) {
    if (on === this.home) return; this.home = on; const pts = on ? null : this.round(); let lead = null;
    men.forEach((b, i) => {
      if (on) { const F = this.foot(i); b.orders = { type: 'post', x: F.x, z: F.z, yaw: this.v.yaw }; }
      else { b.orders = { type: 'patrol', points: pts, i: 0, lead, place: i }; lead = lead || b; }
      b.path = null; b.waitT = 0;
    });
    if (on && men[0]) men[0].shout(['All quiet here. Mount up.', 'Nothing here. Let\'s move.', 'Back to the vehicle.', 'Good here. We\'re moving on.'], true);
  }
  // everyone aboard: off the map as soldiers, back behind the glass
  away(men) {
    const v = this.v; if (this.lent) this.takeBack();
    for (const b of men) { b.script = null; const s = b.animState; s.riding = false; s.seat = null; s.pick = 0; s.touch = null; b.alive = false; b.mode = 'off'; b.model.root.visible = false; b.reserve = true; }
    v.crew = [...men, ...v.crew.filter((b) => !men.includes(b))]; v.aboard = men.length; v.hurt = null; v.down = null; v.doors[0] = v.doors[1] = 0; v.visit = null; v.state = 'drive'; v.alarm = false;
    if (v.men) { for (const m of v.men) m.root.removeFromParent(); v.men = null; } // (whoever is in front now)
    this.T.leave(v);
  }
  // none of them left: the vehicle stays where it is, a 4x4 for whoever wants it
  abandoned() {
    const v = this.v; v.visit = null; v.state = 'stopped'; v.since = this.T.g.time; v.doors[0] = v.doors[1] = 0;
    if (this.lent) { v.car = this.lent; v.state = 'gone'; this.T.collide(v, false); v.mesh.root.removeFromParent(); } else if (v.kind === 'jeep') this.T.hand(v);
  }
  // A 4x4 standing empty can be taken: with the player beside it, a real one stands in its place.
  lend(d) {
    const v = this.v, g = this.T.g, pl = g.player;
    if (this.lent) {
      if (pl.ride === this.lent) { v.car = this.lent; v.state = 'gone'; v.since = g.time; v.visit = null; v.mesh.root.removeFromParent(); return; } // stolen: its crew go on walking
      if (d > 9) this.takeBack();
    } else if (v.kind === 'jeep' && this.phase === 'patrol' && d < 6 && !pl.riding) {
      this.T.collide(v, false); v.doors[0] = v.doors[1] = 0; this.lent = new Car(g, v.pos.clone(), v.yaw, v.desert ? 'tan' : 'olive'); this.lent.park(); this.T.c.vehicles.push(this.lent);
    }
  }
  takeBack() { const c = this.T.c.vehicles, i = c.indexOf(this.lent); if (i >= 0) c.splice(i, 1); this.lent.unpark(); this.lent.mesh.root.removeFromParent(); this.lent = null; this.T.collide(this.v, true); }
}
