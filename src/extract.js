// A prisoner flown out. He lies there tied; the operator calls BANDIT 3, and half a minute later an MH-6 without guns swings in low, flares and sets
// down in the nearest open spot. Its crewman is off the bench before it has settled, runs over, hauls the man to his knees and his feet, takes him over
// his shoulder, runs back with him and sits him down beside the pilot. Then he is on his bench again, gives the pilot a thumbs-up, and they are gone.
// The crewman is posed on curves (jump.js) wherever he is not simply running; the man on his shoulder hangs on that shoulder, wherever it goes.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { SIZE } from './character.js';
import { CharacterModel } from './character.js';
import { CREW_STATE, PILOT, benchMesh, wash } from './heli.js';
import { Jump, along, ease, pilotLook } from './jump.js';
import { LOOKS } from './bandit.js';
import { bearing } from './mate.js';
import { bound, pick } from './arrest.js';
import { gridOf } from './airsupport.js';
import { buzz } from './haptics.js';
import { clamp, damp } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const INBOUND = 30, FAST = 62, BRAKE = 4.5, STEP = 10, FAR = 2400; // seconds from the call until it is down; m/s; m/s2; metres from one height of its way to the next; and how long that way is at the most
const NEAR = 7.5, WALK = 170, CELL = 0.6, MORE = 9, THINK = 2.5, ROTOR = 4.9, CLEAR = 4.4, HEARD = 50; // metres from the man it lands at least; how far he may have to be carried; the squares the way to him is looked for in; how much further than the nearest spot is still looked at; ms of a picture spent looking; what its blades need; how near to the spot the operator may stand; how far off it brings guards to look
const ME = 'REAPER 1', CREW = 'BANDIT 3';
const CALLS = [(q) => `Bandit 3, Reaper 1. One prisoner ready for extraction, grid ${q}. Over.`, (q) => `Bandit 3, Reaper 1. Request extraction, one prisoner, grid ${q}. Over.`, (q) => `Bandit 3, Reaper 1. One to lift out, hands tied, grid ${q}. Over.`];
const BACKS = ['Reaper 1, Bandit 3. Good copy. Thirty seconds out. Keep the spot clear. Out.', 'Bandit 3 copies. We\'re thirty seconds from you. Out.', 'Reaper 1, Bandit 3. Copy the grid. Thirty seconds. Leave him where he is. Out.'];
const ABOARD = ['Prisoner\'s aboard. We\'re lifting.', 'We have him. Lifting off.', 'He\'s strapped in. Bandit 3 is out of here.'];
const HOT = ['Bandit 3 copies. Sounds lively down there. Thirty seconds, keep their heads down. Out.', 'Reaper 1, Bandit 3. We can hear it from here. We\'re coming anyway, thirty seconds. Cover us. Out.'];
const OFFS = ['Reaper 1, Bandit 3. The ground\'s gone from under that spot. We\'re breaking off. Out.', 'Bandit 3 is breaking off. Nothing left there to set down on. Out.'], GOES = ['It\'s giving way under us! Lifting, now!', 'It\'s all coming down! We\'re off!']; // (the ship sunk, or the roof blown away)
const FOOT = ['Reaper 1, Bandit 3. We can\'t carry him out of there. Leave him, I\'m sending men on foot. Out.', 'Bandit 3 copies. No way to lift him from there. A team on foot will collect him. Out.']; // (up a ladder, or under the sea)

// t: seconds. hips x y z, turned x y z; chest x y z; head up and down, to the left. The crewman off the bench (and, run backwards, on to it)
const OFF = [[0, 0, 0.43, 0.06, 0, 0, 0, -0.1, 0, 0, -0.3, 0.1], [0.28, 0, 0.46, -0.02, -0.12, 0, 0, -0.42, 0, 0, -0.45, 0], [0.62, 0, 0.72, 0, -0.16, 0, 0, -0.42, 0, 0, -0.25, 0], [0.95, 0, 0.9, 0, -0.08, 0, 0, -0.2, 0, 0, -0.05, 0]], OFF_T = 0.95;
const OFF_LEG = [[0, 1.34, 0.07, -1.32, -0.25], [0.28, 1.05, 0.08, -1.2, -0.2], [0.62, 0.5, 0.09, -0.74, 0.08], [0.95, 0.24, 0.08, -0.34, 0.1]];
// ...the man fetched: down on a knee at his head, hauling him up, ducking in under him, and up with him
const LIFT = [[0, 0, 0.93, 0, -0.04, 0, 0, -0.12, 0, 0, -0.2, 0], [0.5, 0, 0.52, 0.02, -0.2, 0, 0, -0.8, 0, 0, -0.8, 0], [0.75, 0, 0.54, 0.02, -0.2, 0, 0, -0.74, 0, 0, -0.7, 0], [1.2, 0, 0.76, 0.06, -0.14, 0, 0, -0.34, 0, 0, -0.35, 0], [1.6, 0, 0.9, 0.05, -0.05, 0, 0, -0.14, 0, 0, -0.1, 0], [2.05, 0, 0.66, 0.08, -0.3, 0, 0, -0.5, 0, -0.1, -0.3, 0.3], [2.35, 0, 0.72, 0.06, -0.24, 0, 0, -0.38, 0, -0.08, -0.25, 0.25], [2.85, 0, 0.93, 0, -0.06, 0, 0, -0.14, 0, -0.06, -0.05, 0.1]], LIFT_T = 2.85;
const LIFT_FOOT = [[[0, -0.14, 0, -0.1, 0], [0.45, -0.16, 0, -0.34, 0], [0.95, -0.16, 0, -0.34, 0], [1.3, -0.15, 0.05, -0.2, 0], [1.6, -0.15, 0, -0.16, 0], [2.0, -0.17, 0, -0.28, 0], [2.4, -0.17, 0, -0.28, 0], [2.85, -0.14, 0, -0.1, 0]], [[0, 0.14, 0, 0.02, 0], [0.45, 0.15, 0.02, 0.44, -1.2], [0.85, 0.15, 0.02, 0.42, -1.1], [1.15, 0.15, 0.06, 0.16, -0.4], [1.6, 0.15, 0, 0.06, 0], [2.0, 0.16, 0, 0.14, -0.3], [2.4, 0.16, 0, 0.14, -0.3], [2.85, 0.14, 0, 0, 0]]];
// ...and let down into the seat
const LOAD = [[0, 0, 0.93, 0, -0.06, 0, 0, -0.14, 0, -0.06, -0.05, 0.1], [0.55, 0, 0.84, 0.05, -0.16, 0, 0, -0.34, 0, 0, -0.2, 0.1], [1.05, 0, 0.84, 0, -0.26, 0, 0, -0.52, 0, 0, -0.25, 0], [1.45, 0, 0.86, 0.02, -0.2, 0, 0, -0.42, 0, 0, -0.2, 0], [1.9, 0, 0.94, 0, -0.03, 0, 0, -0.06, 0, 0, 0, 0]], LOAD_T = 1.9;
// The man: his hips up and ahead (his own space, till he hangs on a shoulder), turned; chest; head; thigh forward and out, knee, ankle. The first place is wherever he lies.
const MAN = [[0], [0.62], [1.2, 0.52, -0.12, -0.3, -0.3, -0.5, 0.3, 0.1, -1.55, -0.9], [1.62, 0.88, -0.1, -0.1, -0.28, -0.35, 0.34, 0.08, -0.5, 0.05], [2.05, 0.92, -0.2, -0.5, -0.5, -0.9, 0.5, 0.07, -0.45, -0.2], [2.4, 1.1, -0.4, -1.15, -0.82, -2.0, 1.02, 0.07, -0.5, -0.4], [2.85, 1.4, -0.5, -1.52, -0.98, -2.7, 1.42, 0.06, -0.5, -0.45]];
const SIT = [[0, -1.52, -0.98, -2.7, 1.42, 0.06, -0.5, -0.45], [0.5, -0.95, -0.66, -1.7, 1.35, 0.07, -0.95, -0.3], [1.0, -0.1, -0.35, -0.6, 1.5, 0.1, -1.35, -0.1], [1.4, 0.02, -0.24, -0.45, 1.42, 0.12, -1.22, -0.1]];
const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _s = V3(), _h = V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), UP = V3(0, 1, 0), T = [], L = [], X = [];
const BENCH = [-1.0, 0.64, 0.12], STAND = [-1.78, 0, 0.12], DOOR = [-1.42, 0, -0.98], SEAT = [-0.3, 0.8, -0.83]; // places in the airframe: on the bench, off it, at the front doorway, in the seat

// ---------------- the man who is carried ----------------
class Load {
  constructor(b, crew) {
    const m = b.model, h = m.hips, t = m.torso.rotation; this.b = b; this.crew = crew; this.age = 9; this.t = 0; this.how = 'lift'; this.pos = m.root.position.clone(); this.yaw = m.root.rotation.y; this.q = new THREE.Quaternion().setFromAxisAngle(UP, this.yaw);
    _e.setFromQuaternion(h.quaternion); const at = [h.position.y, h.position.z, _e.x, t.x, _e.x + t.x, 0, 0.1, -0.07, -0.9]; this.keys = MAN.map((k, i) => (i < 2 ? [k[0], ...at] : k)); this.lie = m.hp.map((o) => o.quaternion.clone()); this.turn = [h.position.x, _e.y, _e.z, t.y, t.z, m.head.rotation.y];
    this.S = { speed: 0, back: false, crouch: false, onGround: true, mode: 'ground', pitch: 0, weapon: 'none', recoil: 0, using: false, riding: true, seat: 'pass', jump: this, bound: true };
    this.H = V3();
  }
  // where his hips are to be, in the world: his own way up off the ground, and from there on over the shoulder
  hips() {
    const m = this.crew.model, R = this.root; if (this.how === 'seat') return null;
    const w = this.how === 'lift' ? ease(1.75, 2.45, this.t) : 1; if (w < 1) { along(this.keys, this.t, L); this.H.set(this.turn[0] * (1 - ease(0.5, 1.2, this.t)), L[0], L[1]).multiplyScalar(SIZE).applyQuaternion(this.q).add(this.pos); }
    if (w > 0) { m.torso.updateWorldMatrix(true, false); m.torso.localToWorld(_h.set(0.245, 0.5, 0)); const y = this.crew.face; _h.x -= Math.sin(y) * 0.07; _h.z -= Math.cos(y) * 0.07; _h.y += 0.1; this.H.lerp(_h, w); }
    return this.H;
  }
  update(dt, ship) {
    const m = this.b.model, c = this.crew, r = m.root; this.t += dt; this.k = 0; const H = this.hips(); // (the crewman has been posed first)
    if (this.how === 'lift' && this.t < 2.45) { r.position.copy(this.pos); r.quaternion.copy(this.q); }
    else { r.position.copy(c.model.root.position); r.quaternion.setFromAxisAngle(UP, c.face + Math.PI); }
    if (this.how === 'load' || this.how === 'seat') {
      const k = this.how === 'seat' ? 1 : ease(0.1, 1.15, this.t); ship.seat.updateWorldMatrix(true, false); ship.seat.matrixWorld.decompose(_a, _q, _s); this.k = k;
      if (k < 1) { _b.set(0, 0.43, 0.06).multiplyScalar(SIZE).applyQuaternion(_q).add(_a); H.lerp(_b, k); H.y += Math.sin(k * Math.PI) * 0.1; } // (in over the sill)
      r.position.lerp(_a, k); r.quaternion.slerp(_q, k); if (k >= 1) this.how = 'seat';
    }
    if (this.how === 'seat') this.at = [0, 0.43, 0.06]; else { _c.copy(H).sub(r.position).applyQuaternion(_q2.copy(r.quaternion).invert()).divideScalar(SIZE); this.at = [_c.x, _c.y, _c.z]; }
    r.updateMatrixWorld(true); const C = this.b.game.camera.position; m.setDetail(C.distanceToSquared(r.position) < 42 * 42); this.b.pos.copy(r.position); m.body.rotation.set(0, 0, 0);
    r.visible = C.distanceToSquared(r.position) < 200 * 200; if (r.visible) m.update(dt, this.S);
  }
  trunk() {
    const u = this.turn, free = this.how === 'lift' ? 1 - ease(0.5, 1.2, this.t) : 0; if (this.how === 'lift') { along(this.keys, this.t, L); L.splice(0, 2); } else along(SIT, this.how === 'carry' ? 0 : this.how === 'seat' ? 9 : this.t, L);
    const w = this.how === 'carry' ? Math.sin(this.b.game.time * 9) * 0.05 : 0, sat = this.how === 'seat' ? Math.sin(this.b.game.time * 0.6) * 0.25 : 0; // (his head swings as he is run along; sat there, he looks about him)
    T[0] = this.at[0]; T[1] = this.at[1]; T[2] = this.at[2]; T[3] = L[0]; T[4] = u[1] * free; T[5] = u[2] * free; T[6] = L[1] + w * 0.6; T[7] = u[3] * free; T[8] = u[4] * free; T[9] = L[2] + w; T[10] = u[5] * free + sat; return T;
  }
  legs(m) { // (after trunk, which left his thighs and knees in L)
    const k = this.how === 'lift' ? ease(0.55, 1.15, this.t) : 1, c = this.how === 'carry' ? this.b.game.time * 9 : 0;
    for (const i of [0, 1]) { const o = i ? 1 : -1, l = m.legs[i], w = c ? Math.sin(c + i) * 0.06 : 0; l.q.setFromEuler(_e.set(L[3] + w, 0, o * L[4], 'XYZ')); if (k < 1) l.q.slerp(_q.copy(this.lie[i]), 1 - k); l.knee = L[5] - w; l.ankle = L[6]; }
  }
  arms(m) { bound(m); }
}

// ---------------- the crewman ----------------
class Crewman extends Actor {
  constructor(game) {
    super(game, { name: 'Bandit', outfit: LOOKS[1] }); this.mate = this.bandit = true; this.suppressed = true; this.on = false; this.behind = 0; this.look = this.leanF = this.leanR = 0; this.close = true; this.group = { members: [] };
    this.sit = new Jump(-3.6); this.how = 'sit'; this.t = 0; this.face = 0; this.carry = false; this.age = 9; this.stepT = 0; this.setHeld(null); this.man = null;
  }
  takeDamage() { return { shield: false, killed: false }; }
  rayHit() { return null; }
  set(how) { this.how = how; this.t = 0; this.age = 0; }
  trunk() {
    if (this.how === 'sit') return this.sit.trunk();
    const t = this.how === 'mount' ? OFF_T - this.t : this.t; return along(this.how === 'lift' ? LIFT : this.how === 'load' ? LOAD : OFF, t, T);
  }
  legs(m) {
    if (this.how === 'sit') { this.sit.legs(m); return; }
    if (this.how === 'lift') { for (const i of [0, 1]) { along(LIFT_FOOT[i], this.t, L); m.plant(i, L[0], L[1], L[2], L[3]); } return; }
    if (this.how === 'load') { const k = ease(0.1, 0.5, this.t) * (1 - ease(1.45, 1.85, this.t)); m.plant(0, -0.15, 0, -0.1 - 0.2 * k, 0); m.plant(1, 0.15, 0, 0.02 + 0.1 * k, -0.3 * k); return; }
    const t = this.how === 'mount' ? OFF_T - this.t : this.t; for (const i of [0, 1]) { along(OFF_LEG, t - i * 0.05, L); const l = m.legs[i]; l.q.setFromEuler(_e.set(L[0] - (i ? 0.16 : 0) * ease(0.5, 0.95, t), 0, (i ? 1 : -1) * L[1], 'XYZ')); l.knee = L[2]; l.ankle = L[3]; }
  }
  to(m, v) { return m.toTorso(m.body.worldToLocal(v)); }
  arms(m) {
    if (this.how === 'sit') { this.sit.arms(m); return; } const t = this.t, M = this.man && this.man.b.model;
    for (const i of [0, 1]) {
      const o = i ? 1 : -1; this.free(i, _a);
      if (this.how === 'lift') {
        const on = ease(0.18, 0.5, t) * (1 - ease(1.62, 1.95, t)); if (on > 0) { M.torso.updateWorldMatrix(true, false); _a.lerp(this.to(m, M.torso.localToWorld(_b.set(-o * 0.17, 0.4, -0.13))), on); } // by the front of his vest, at the shoulders
        const hold = ease(1.9, 2.3, t); if (hold > 0) _a.lerp(this.keep(i, _b), hold);
      } else if (this.how === 'load') {
        const off = ease(0.15, 0.5, t), by = off * (1 - ease(1.25, 1.65, t)); this.keep(i, _b); _b.lerp(_a, off); _a.copy(_b); if (by > 0) { M.torso.updateWorldMatrix(true, false); _a.lerp(this.to(m, M.torso.localToWorld(_b.set(i ? -0.1 : -0.18, i ? 0.05 : 0.38, -0.1))), by); } // his chest and his belt, letting him down
      } else { const u = this.how === 'mount' ? OFF_T - t : t, k = 1 - ease(0.15, 0.4, u); if (k > 0) _a.lerp(m.toTorso(_b.set(o * 0.3, 0.44, -0.1)), k); } // from the edge of the plank
      const l = _a.distanceTo(m.shAt[i]); if (l > 0.66) _a.sub(m.shAt[i]).multiplyScalar(0.66 / l).add(m.shAt[i]);
      m.arm(i, _a, o, -0.6, 0.4, 1); m.hand(i, null, 1);
    }
  }
  free(i, v) { return v.set((i ? 1 : -1) * 0.29, -0.04, -0.16); }
  // with the man on his right shoulder: that arm round the backs of his thighs, the other free
  keep(i, v) { const w = Math.sin(this.model.step * Math.PI * 2) * (this.how === 'run' ? 1 : 0); return i ? v.set(0.19, 0.19, -0.37) : v.set(-0.29, 0.04 + 0.05 * w, -0.2 + 0.18 * w); }
  tote(m, k) { for (const i of [0, 1]) { m.arm(i, this.keep(i, _a), i ? 1 : -1, -0.6, i ? 0.1 : 0.5, k); m.hand(i, null, k); } }
  // posed on his curves, standing at pos and turned to q (or only to his face)
  pose(dt, pos, q) {
    const s = this.animState, m = this.model; this.t += dt; this.age += dt; s.jump = this; s.riding = true; s.seat = 'pass'; s.weapon = 'none'; s.speed = 0; s.mode = 'ground'; s.tote = null; this.pos.copy(pos); this.vel.set(0, 0, 0); this.seen(); m.root.position.copy(pos); if (q) m.root.quaternion.copy(q); else m.root.rotation.set(0, this.face, 0); m.root.updateMatrixWorld(true); if (m.root.visible) m.update(dt, s);
  }
  seen() { const d = this.game.camera.position.distanceToSquared(this.pos); this.model.root.visible = this.on && d < 200 * 200; this.model.setDetail(d < 42 * 42); }
  // on his feet, as fast as he can, to one place after another. True once he is there
  run(dt, way, top) {
    const g = this.game, s = this.animState, q = way[0], dx = q.x - this.pos.x, dz = q.z - this.pos.z, d = Math.hypot(dx, dz), last = way.length === 1; s.jump = null; s.riding = false; s.seat = null; s.tote = this.carry ? this : null; this.how = 'run';
    if (d < (last ? 0.06 : 0.5)) { if (!last) way.shift(); else { this.vel.set(0, 0, 0); return true; } }
    const v = this.v = Math.min(last ? Math.max(0.7, Math.sqrt(2 * 7 * d)) : top, top, (this.v || 0) + 9 * dt), e = Math.min(1, v * dt / (d || 1)); this.vel.set(dx / (d || 1) * v, 0, dz / (d || 1) * v); this.pos.x += dx * e; this.pos.z += dz * e; this.pos.y = damp(this.pos.y, g.physics.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6, 0.2), 18, dt);
    const want = last && d < 0.9 && q.yaw !== undefined ? q.yaw : Math.atan2(-dx, -dz); this.face += wrap(want - this.face) * (1 - Math.exp(-9 * dt)); this.yaw = this.bodyYaw = this.face; this.onGround = true; this.seen(); this.updateModel(dt);
    if ((this.stepT += v * dt) > 1.5) { this.stepT = 0; if (this.game.camera.position.distanceToSquared(this.pos) < 30 * 30) g.audio.step(this.pos); } return false;
  }
}

// ---------------- the machine, and all of it together ----------------
export class Extraction {
  constructor(game) {
    this.g = game; this.on = false; this.pos = V3(); this.vel = V3(); this.m = benchMesh(); this.m.root.visible = false; game.scene.add(this.m.root); this.colliders = [];
    const s = (this.m.left = new THREE.Group()); s.position.set(SEAT[0], SEAT[1] - 1.8, SEAT[2]); this.m.body.add(s); this.ship = { seat: s };
    this.pilot = new CharacterModel(PILOT); this.pilot.root.visible = false; game.scene.add(this.pilot.root); this.fly = { ...CREW_STATE }; this.crew = new Crewman(game); this.load = null; this.b = null;
  }
  say(who, line, secs) { const A = this.g.air; A.free = Math.max(A.free, this.g.campaign.radio.until || 0); A.talk(who, line, secs); } // (whoever is talking finishes first)
  // how high whatever stands there is, roofs and masts and all
  top(x, z, r = 4) { return Math.max(this.g.world.topAt(x, z), this.g.physics.groundAt(x, z, 1e4, r)); }
  at(x, y, z, out) { this.m.root.updateMatrixWorld(true); return this.m.body.localToWorld(out.set(x, y - 1.8, z)); }

  // ---- asked for ----
  get busy() { return this.on || !!this.ask; }
  call(b) {
    const g = this.g, pl = g.player; if (this.busy) { g.hud.toast('The helicopter is already out', 2); return false; } if (pl.drag && pl.drag.b === b) pl.dropBody(); buzz([40, 50, 70], { pri: 2 }); g.audio.click();
    this.say(ME, pick(CALLS)(gridOf(b.pos.x, b.pos.z)), 3.6); b.claimed = true; this.ask = { b, t: 0, look: this.search(b) }; return true;
  }
  // While he is still talking they look at the map: a little of it in every picture, so that nothing stalls
  think(dt) {
    const A = this.ask, g = this.g, b = A.b; A.t += dt; if (b.alive || b.mode !== 'dead') { b.claimed = false; this.ask = null; return; }
    if (!A.done) { const t = performance.now(); do { const r = A.look.next(); if (r.done) { A.done = true; A.P = r.value; } } while (!A.done && performance.now() - t < THINK); }
    if (!A.done || A.t < 1) return; this.ask = null; const q = A.P; if (!q) { b.onFoot = true; this.say(CREW, pick(FOOT), 3.8); return; } // (he is theirs all the same: soldier.js updateBody)
    q.from = this.reach(q, INBOUND - A.t); this.P = q; const hot = g.bots.some((e) => e.alive && e.state === 'combat' && e.pos.distanceToSquared(b.pos) < 90 * 90);
    this.say(CREW, pick(hot ? HOT : BACKS), 3.4); if (q.d > 25) this.say(CREW, `Closest we can put down is ${Math.round(q.d / 5) * 5} metres ${bearing(q, b.pos)} of him. We'll carry him.`, 3.4); this.begin(b);
  }
  // The nearest place it can set down. From the man outwards over all the ground that can be walked, round whatever stands in the way, out through doors and up
  // stairs, until there is somewhere flat enough with nothing under its blades and open sky over it. So there is always a way from there to him.
  *search(b) {
    const g = this.g, P = g.physics, W = g.world, r = b.model.root, yaw = r.rotation.y, slid = b.animState.down && b.animState.down.slid, hx = -Math.sin(yaw), hz = -Math.cos(yaw), rx = r.position.x - (slid ? hx * 0.4 : 0), rz = r.position.z - (slid ? hz * 0.4 : 0), by = b.pos.y; let Q = null;
    const past = (x, z, px, pz, y, short = 0) => { const l = Math.hypot(x - px, z - pz), m = Math.ceil(l / 0.15); for (let i = 1; i <= m; i++) if (l * (1 - i / m) >= short && P.blockedAt(px + (x - px) * i / m, pz + (z - pz) * i / m, y, 0.08, true)) return false; return true; };
    const beside = (x, z, y) => { const u = clamp((x - rx) * hx + (z - rz) * hz, 0, 0.8); return past(x, z, rx + hx * u, rz + hz * u, y); }; // (no wall and no crate between him and there)
    const spot = (d) => { const x = rx + hx * d, z = rz + hz * d, y = P.groundAt(x, z, by + 0.6, 0.2); return Math.abs(y - by) < 0.6 && !P.blockedAt(x, z, y, 0.3) && beside(x, z, y) ? V3(x, y, z) : null; }; Q = spot(1.45) || spot(1.2) || spot(1.05); const tight = !Q; Q = Q || V3(rx + hx * 1.05, by, rz + hz * 1.05);
    const over = (x, z) => { const u = clamp((x - rx) * hx + (z - rz) * hz, 0, 0.8); return Math.hypot(x - rx - hx * u, z - rz - hz * u) < 0.6; }; // (not over the man himself)
    const free = (x, z, y0) => { const y = P.groundAt(x, z, y0 + 0.55, 0.2); return y < y0 - 0.75 || P.blockedAt(x, z, y, 0.34, true) || W.waterLevel(x, z, y) - y > 0.7 ? null : y; };
    const key = (i, k, y) => i * 4096 + k + Math.round(y / 1.6) * 67108864, seen = new Map(), open = [], tried = new Map(), found = []; // (a heap, the nearest on top)
    const push = (n) => { let i = open.push(n) - 1; while (i) { const q = (i - 1) >> 1; if (open[q].d <= n.d) break; open[i] = open[q]; i = q; } open[i] = n; };
    const pop = () => { const top = open[0], n = open.pop(); if (open.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1].d < open[c].d) c++; if (open[c].d >= n.d) break; open[i] = open[c]; i = c; } open[i] = n; } return top; };
    const at = (i, k) => [Q.x + i * CELL, Q.z + k * CELL]; push({ i: 0, k: 0, x: Q.x, z: Q.z, y: Q.y, d: 0, from: null });
    if (tight || P.blockedAt(Q.x, Q.z, Q.y, 0.34, true)) { // (his head against a wall: from beside him, on his own side of it)
      const q = open.pop(); for (const sure of [2, 1, 0]) for (let i = -4; i <= 4 && (sure === 2 || !(open.sure > sure)); i++) for (let k = -4; k <= 4; k++) { const [x, z] = at(i, k), y = free(x, z, by + 0.1); if (y === null || Math.abs(y - by) > 0.5 || over(x, z) || !g.mate.walk(x, y, z, x, z) || sure && !beside(x, z, y) || sure > 1 && !past(Q.x, Q.z, x, z, y, 0.35)) continue; open.sure = sure; push({ i, k, x, z, y, d: 1 + Math.hypot(i, k) * CELL, from: null }); }
      if (!open.length) push(q);
    }
    let n = 0, out = !W.below(b.pos);
    while (open.length) {
      const c = pop(), id = key(c.i, c.k, c.y); if (seen.has(id)) continue; seen.set(id, 1); if (c.d > WALK || found.length && c.d > found[0].walk + MORE) break; if (++n % 24 === 0) yield; if (!out && !(out = !W.below(c)) && n > 5000) break; // (no way up out of there)
      const away = Math.hypot(c.x - rx, c.z - rz); if (away > NEAR) { const T = Math.round(c.x / 1.8) + ',' + Math.round(c.z / 1.8) + ',' + Math.round(c.y / 3); if (!tried.has(T)) { tried.set(T, 1); const q = this.land(c, rx, rz); if (q) { q.walk = c.d; q.d = away; found.push(q); } yield; } }
      for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) { if (!a && !e) continue; const i = c.i + a, k = c.k + e, [x, z] = at(i, k); if (over(x, z)) continue; if (seen.has(key(i, k, c.y))) continue; const y = free(x, z, c.y); if (y === null || a && e && (free(c.x + a * CELL, c.z, c.y) === null || free(c.x, c.z + e * CELL, c.y) === null)) continue; push({ i, k, x, z, y, d: c.d + Math.hypot(a, e) * CELL + Math.abs(y - c.y) * 0.5, from: c }); }
    }
    const picks = []; for (const q of found) { const near = Math.max(0, 9 - Math.hypot(q.x - g.player.pos.x, q.z - g.player.pos.z)); for (const side of [1, -1]) picks.push({ ...q, side, k: this.cost(q, side) + q.walk * 0.5 + near * 2 + q.slope * 12 }); yield; } if (!picks.length) return null; picks.sort((p, q) => p.k - q.k);
    const line = (p, q) => { const l = Math.hypot(q.x - p.x, q.z - p.z), m = Math.ceil(l / 0.4); let y = p.y; for (let i = 1; i <= m; i++) { const x = p.x + (q.x - p.x) * i / m, z = p.z + (q.z - p.z) * i / m; y = free(x, z, y); if (y === null || over(x, z)) return false; } return Math.abs(y - q.y) < 0.6; };
    // the way there, from his bench: only the corners of it. The best of them from whose bench and to whose seat he can walk, with no rail in between
    let best = null, all = null, most = -1; for (const q of picks.slice(0, 24)) {
      const A = []; for (let c = q.cell; c; c = c.from) if (Math.hypot(c.x - q.x, c.z - q.z) > 2.7) A.push(c); A.push({ x: Q.x, y: Q.y, z: Q.z }); q.stand = this.point(q, STAND); q.door = this.point(q, DOOR);
      let t = Math.min(A.length - 1, 40); while (t >= 0 && !line(q.stand, A[t])) t--; const n = (t >= 0 ? 2 : 0) + (line(A[Math.max(0, t)], q.door) ? 1 : 0); if (n > most) { most = n; best = q; all = A; } if (n === 3) break; yield;
    }
    const way = []; let p = best.stand, i = 0; while (i < all.length) { let j = i; for (let t = Math.min(all.length - 1, i + 40); t > i; t -= t - i > 8 ? 4 : 1) if (line(p, all[t])) { j = t; break; } p = V3(all[j].x, all[j].y, all[j].z); way.push(p); i = j + 1; if (way.length % 4 === 0) yield; } best.way = way;
    yield; this.profile(best); return best;
  }
  // all of it at once (for the tests)
  plan(b) { const s = this.search(b); let r; do r = s.next(); while (!r.done); return r.value; }
  // Can it set down here, its left side towards where he is brought from?
  land(c, rx, rz) {
    const g = this.g, W = g.world, { x, y, z } = c; if (W.below(c) || W.inWater(x, z, y + 0.1)) return null; let b = c; while (b.from && Math.hypot(b.x - x, b.z - z) < 3.2) b = b.from; const dx = b.x - x || rx - x, dz = b.z - z || rz - z;
    const S = this.slope(x, y, z); if (S === null || !this.sky(x, y, z)) return null; for (const turn of [0, 0.45, -0.45, 0.9, -0.9]) { const q = { x, y, z, yaw: Math.atan2(dz, -dx) + turn, slope: S, cell: c }; if (this.tail(q)) return q; } return null;
  }
  // (x and z of a place in the airframe, set down there)
  point(q, [x, , z]) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), v = V3(q.x + x * c + z * s, 0, q.z - x * s + z * c); v.y = this.g.physics.groundAt(v.x, v.z, q.y + 0.6, 0.2); return v; }
  // how uneven it is under the skids (metres from one side to the other); null: too much
  slope(x, y, z) {
    const P = this.g.physics; let most = 0; for (const r of [1.3, 2.3]) { const H = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; H.push(P.groundAt(x + Math.cos(a) * r, z + Math.sin(a) * r, y + 1.2, 0.15) - y); } for (let i = 0; i < 4; i++) { const d = Math.abs(H[i] - H[i + 4]), mid = Math.abs(H[i] + H[i + 4]) / 2; if (d > r * 0.62 || mid > 0.3) return null; if (r > 2) most = Math.max(most, d); } } // (a slope is stood on as it is, up to some 17 degrees; not a hump or a hole)
    return most;
  }
  // nothing standing where it comes down, nor within reach of its blades, and the sky open over it
  sky(x, y, z) {
    const P = this.g.physics, W = this.g.world; if (P.blockedAt(x, z, y + 0.2, 2.2)) return false; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; if (W.heightAt(x + Math.cos(a) * ROTOR, z + Math.sin(a) * ROTOR) > y + 1.9) return false; }
    for (let h = 1.7; h < 34; h += 1.6) if (P.blockedAt(x, z, y + h, h < 14 ? ROTOR : 3.6)) return false; return true;
  }
  tail({ x, y, z, yaw }) { const P = this.g.physics, W = this.g.world, s = Math.sin(yaw), c = Math.cos(yaw); for (const [d, r] of [[3.3, 0.8], [5, 1]]) if (P.blockedAt(x + s * d, z + c * d, y + 0.7, r) || W.heightAt(x + s * d, z + c * d) > y + 1.1) return false; return true; }
  // Its way in, s metres before the spot: round in a wide curve, and straight for the last of it
  way(q, s, out) { const o = q.side * 170 * ease(160, 900, s), a = Math.sin(q.yaw), b = Math.cos(q.yaw); out.x = q.x + a * s + b * o; out.z = q.z + b * s - a * o; return out; }
  cost(q, side) { let k = 0; for (let s = 15; s < 260; s += 20) { this.way({ ...q, side }, s, _a); k += Math.max(0, this.top(_a.x, _a.z) - q.y - s * 0.1) * (s < 80 ? 0.5 : 0.15); } return k; }
  // how high it flies over every ten metres of it: clear of whatever is under it, neither climbing nor coming down steeply
  profile(q) {
    const n = FAR / STEP, N = []; for (let i = 0; i <= n; i++) { const s = i * STEP; this.way(q, s, _a); N.push(Math.max(q.y + 7, this.top(_a.x, _a.z, 6) + (s < 30 ? 5 : s < 120 ? 9 : 22))); }
    for (let i = 1; i <= n; i++) N[i] = Math.max(N[i], N[i - 1] - STEP * 0.32); for (let i = n - 1; i >= 0; i--) N[i] = Math.max(N[i], N[i + 1] - STEP * 0.32);
    q.Y = N.map((v, i) => { let t = 0, w = 0; for (let j = -4; j <= 4; j++) { const u = N[clamp(i + j, 0, n)]; t += u; w++; } return Math.max(v - 2, t / w); });
  }
  height(q, s) { const i = clamp(s / STEP, 0, q.Y.length - 1.001), k = Math.floor(i); return lerp(q.Y[k], q.Y[k + 1], i - k); }
  pace(s) { return Math.min(FAST, Math.sqrt(2 * BRAKE * s), 0.4 + s * 0.75); }
  sink(alt) { return Math.min(3.4, 0.3 + alt * 0.85); }
  // how far out it has to start to be down in half a minute
  reach(q, secs = INBOUND) { let t = 0, h = this.height(q, 0) - q.y, s = 1; while (h > 0.03) { h -= this.sink(h) * 0.05; t += 0.05; } while (t < secs && s < FAR - 50) { s += this.pace(s) * 0.05; t += 0.05; } return s; }

  begin(b) {
    const q = this.P; this.on = true; this.b = b; b.claimed = true; this.phase = 'in'; this.t = 0; this.s = q.from; this.v = this.pace(this.s); this.way(q, this.s, this.pos); this.pos.y = this.height(q, this.s); this.y0 = this.pos.y; this.yaw = this.tangent(q, this.s); this.pitch = -0.1; this.roll = 0; this.spin = 0; this.noiseT = 0; this.washT = 0; this.toldT = 0; this.acc = 0; this.load = null; this.leave = 0; this.tilt(q);
    this.m.root.visible = true; const c = this.crew; c.on = true; c.man = null; c.carry = false; c.v = 0; c.set('sit'); c.age = 9; c.sit.t = -3.6; c.sit.age = 9; c.model.root.visible = true;
  }
  // how it stands on the ground there, nose up and over to the left
  tilt(q) { const P = this.g.physics, s = Math.sin(q.yaw), c = Math.cos(q.yaw), h = (x, z) => P.groundAt(q.x + x * c + z * s, q.z - x * s + z * c, q.y + 1.2, 0.15); this.stands = [Math.atan((h(0, -1.4) - h(0, 1.4)) / 2.8), Math.atan((h(1.1, 0) - h(-1.1, 0)) / 2.2)]; }
  tangent(q, s) { this.way(q, s, _a); this.way(q, Math.max(-1, s - 2), _b); return Math.atan2(-(_b.x - _a.x), -(_b.z - _a.z)); }
  end() {
    this.on = false; this.unpark(); this.m.root.visible = this.pilot.root.visible = false; const c = this.crew; c.on = false; c.model.root.visible = false; c.man = null; const b = this.b, L = this.load; this.load = this.b = null; if (!b) return; b.claimed = false;
    if (L && L.gun) L.gun.removeFromParent(); if (L && !b.alive) { b.mode = 'off'; b.model.root.visible = false; }
  }
  // (the game begun again, or another one loaded: nothing of it is left)
  reset() { if (this.ask) { this.ask.b.claimed = false; this.ask = null; } if (this.on) this.end(); }

  update(dt) {
    if (this.ask) this.think(dt); if (!this.on) return; const b = this.b, c = this.crew; this.t += dt;
    if (b && b.alive) { b.claimed = false; if (this.load) { c.man = null; c.carry = false; this.load = null; } this.b = null; } // (his post was manned again while he was being fetched)
    if (this.phase !== 'up' && this.g.physics.groundAt(this.P.x, this.P.z, this.P.y + 0.6, 1) < this.P.y - 1.5) this.flee();
    if (!this.b) { // nobody to fetch any more: it turns away, or he goes back to his bench with empty hands
      if (this.phase === 'in' || this.phase === 'down') { this.phase = 'up'; this.leave = 0; }
      else if (['out', 'go', 'lift', 'back', 'load'].includes(this.phase)) { const d = this.P.stand.clone(); d.yaw = this.yaw + Math.PI / 2; this.path = this.phase === 'back' ? [...this.path.slice(0, -1), d] : this.phase === 'go' ? this.home(d, this.path.length) : this.phase === 'lift' ? this.home(d, 1) : [d]; this.phase = 'mount'; c.v = 0; c.how = 'run'; }
    }
    if (this.phase === 'in' || this.phase === 'down') this.arrive(dt); else if (this.phase === 'up') this.depart(dt); else this.pos.y = this.P.y;
    this.place(dt); if (!this.on) return; this.men(dt); this.noise(dt);
  }
  // What it was to set down on, or stands on, is gone: away at once, with the man if they have hold of him
  flee() {
    const b = this.b, L = this.load, c = this.crew, air = this.phase === 'in' || this.phase === 'down'; this.say(CREW, pick(air ? OFFS : GOES), air ? 3.2 : 2.2); this.unpark(); c.man = null; c.carry = false; c.set('sit'); c.sit.t = -3.6; c.sit.age = 0;
    if (L) L.how = 'seat'; else if (b) { b.claimed = false; this.b = null; } this.phase = 'up'; this.leave = 0; if (!air) this.v = 0;
  }
  arrive(dt) {
    const q = this.P, g = this.g, pl = g.player, was = this.v, yaw = this.yaw;
    if (this.phase === 'in') {
      const v = this.pace(this.s); this.v = Math.max(0, v); this.s = Math.max(0, this.s - this.v * dt); this.way(q, this.s, this.pos); this.pos.y = this.height(q, this.s); this.yaw = this.s < 4 ? q.yaw : this.tangent(q, this.s); if (this.s < 0.15) { this.phase = 'down'; this.pos.x = q.x; this.pos.z = q.z; this.v = 0; }
    } else {
      const alt = this.pos.y - q.y, near = Math.hypot(pl.pos.x - q.x, pl.pos.z - q.z) < CLEAR && Math.abs(pl.pos.y - q.y) < 4; // (he is standing under it)
      if (near && alt > 2.6) { if ((this.toldT -= dt) <= 0) { this.toldT = 7; this.say(CREW, 'Reaper 1, you\'re under us. Step clear.', 2.4); } this.drop = damp(this.drop || 0, 0, 4, dt); } else this.drop = damp(this.drop || 0, this.sink(alt), 3, dt);
      this.pos.y = Math.max(q.y, this.pos.y - this.drop * dt); for (const m of [g.mate, g.k9]) if (m && m.on && !m.seat && alt < 7) { const dx = m.pos.x - q.x, dz = m.pos.z - q.z, d = Math.hypot(dx, dz) || 1; if (d < 3.4) { m.pos.x += dx / d * 2.6 * dt; m.pos.z += dz / d * 2.6 * dt; } } // (nor do his own stay under it)
      if (this.pos.y <= q.y + 0.005) { this.drop = 0; this.phase = 'out'; this.park(); g.audio.land(this.pos); this.crew.set('off'); this.crew.v = 0; }
    }
    this.lean(dt, (this.v - was) / Math.max(dt, 1e-3), wrap(this.yaw - yaw) / Math.max(dt, 1e-3));
  }
  // nose down to gather speed, up to lose it; into its turns
  lean(dt, acc, rate) { this.acc = damp(this.acc, clamp(acc, -7, 7), 2.2, dt); this.pitch = damp(this.pitch, clamp(-this.acc * 0.055 - this.v * 0.0016, -0.34, 0.34), 3, dt); this.roll = damp(this.roll, clamp(Math.atan(rate * this.v / 9.8), -0.75, 0.75), 2.5, dt); }
  depart(dt) {
    const g = this.g, p = this.pos; this.leave += dt; const l = this.leave, was = this.v; if (this.out === undefined || l <= dt * 1.5) { this.out = this.exit(); this.rise = 0; this.v = Math.max(0, this.v); this.p0 = p.y; }
    const up = p.y - this.p0, go = ease(1.4, 3.2, l) * (up > 6 ? 1 : 0), fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); let gr = -99; for (const s of [0, 1.5, 3, 5, 8]) gr = Math.max(gr, this.top(p.x + fx * this.v * s, p.z + fz * this.v * s)); const short = gr + 32 - p.y;
    this.v = Math.max(0, this.v + clamp(FAST * clamp(1 - (short - 24) / 20, 0.12, 1) * go - this.v, -6 * dt, 7 * dt)); this.rise = damp(this.rise, l < 0.3 ? 0.4 : clamp(short * 0.5, -2, 9), 1.5, dt); p.y += this.rise * dt;
    const rate = clamp(wrap(this.out - this.yaw) * 0.9, -0.55, 0.55) * ease(1.2, 2.6, l); this.yaw += rate * dt; p.x -= Math.sin(this.yaw) * this.v * dt; p.z -= Math.cos(this.yaw) * this.v * dt; this.lean(dt, (this.v - was) / Math.max(dt, 1e-3), rate);
    if (l > 10 && Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z) > 1500 || l > 75) this.end();
  }
  // the lowest country to leave over
  exit() { let best = this.yaw, k = 1e9; for (const o of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) { const y = this.yaw + o; let c = Math.abs(o) * 6; for (let s = 20; s < 420; s += 40) c += Math.max(0, this.top(this.pos.x - Math.sin(y) * s, this.pos.z - Math.cos(y) * s) - this.pos.y - 6) * (s < 120 ? 1 : 0.3); if (c < k) { k = c; best = y; } } return best; }

  place(dt) {
    const m = this.m, p = this.pos, t = this.t, air = this.phase === 'in' || this.phase === 'up' ? 1 : this.phase === 'down' ? Math.min(1, (p.y - this.P.y) / 3) : 0; this.spin += Math.PI * 2 * 5.2 * dt; if (!air && this.phase !== 'down') { this.pitch = damp(this.pitch, this.stands[0], 4, dt); this.roll = damp(this.roll, this.stands[1], 4, dt); }
    m.root.position.set(p.x, p.y + Math.sin(t * 1.3) * 0.1 * air, p.z); m.root.rotation.y = this.yaw; m.body.rotation.set(this.pitch + Math.sin(t * 1.1) * 0.012 * air + Math.sin(t * 31) * 0.0012, 0, this.roll + Math.sin(t * 0.9 + 1) * 0.02 * air, 'YXZ'); m.main.rotation.y = this.spin; m.tail.rotation.x = this.spin * 4.6;
    m.root.updateMatrixWorld(true); const g = this.g, d2 = g.camera.position.distanceToSquared(p); this.pilot.root.visible = d2 < 160 * 160;
    if (this.pilot.root.visible) { const [look, nod] = pilotLook(this.crew.how === 'sit' ? this.crew.sit.t : -3); this.fly.look = look; this.fly.pitch = nod; this.pilot.update(dt, this.fly); m.seat.matrixWorld.decompose(this.pilot.root.position, this.pilot.root.quaternion, _s); this.pilot.body.rotation.set(0, 0, 0); }
    if (d2 < 260 * 260) { const gy = Math.max(g.physics.groundAt(p.x, p.z, p.y + 0.5, 1), g.world.waterLevel(p.x, p.z)); this.washT = wash(g, p, gy, air ? 1 : 0.45, this.washT, dt); }
  }
  // ---- the two men ----
  men(dt) {
    const c = this.crew, q = this.P, b = this.b, g = this.g, m = this.m, t = c.t;
    const seat = () => { this.at(...BENCH, _c); m.body.getWorldQuaternion(_q2).multiply(_q.setFromAxisAngle(UP, Math.PI / 2)); };
    const bench = (k) => { seat(); _d.copy(q.stand); _d.y += Math.max(0, 1 - k) * 0; const y = lerp(_c.y, _d.y, k * k * (3 - 2 * k)); _c.lerp(_d, k); _c.y = y; c.face = this.yaw + Math.PI / 2; };
    switch (this.phase) {
      case 'in': case 'down': case 'up': if (c.how !== 'sit') { c.set('sit'); c.sit.age = 0; } c.sit.w += dt; c.sit.age += dt; if (this.phase === 'up' && c.sit.t > -3.5) { c.sit.t += dt; if (c.sit.t > -0.64) { c.sit.t = -3.6; c.sit.age = 0; } } seat(); c.pose(dt, _c, _q2); break;
      case 'out': bench(ease(0.1, 0.68, t)); c.pose(dt, _c); if (c.t >= OFF_T) { this.phase = 'go'; this.path = q.way.map((w) => w.clone()); const r = b.model.root; this.path[this.path.length - 1].yaw = r.rotation.y + Math.PI; _a.set(-Math.cos(r.rotation.y + Math.PI), 0, Math.sin(r.rotation.y + Math.PI)).multiplyScalar(0.18); this.path[this.path.length - 1].add(_a); this.shout(); } break;
      case 'go': if (c.run(dt, this.path, 5.4)) { this.phase = 'lift'; c.face = b.model.root.rotation.y + Math.PI; this.from = c.pos.clone(); this.take(b); c.man = this.load; c.set('lift'); } break;
      case 'lift': { const r = this.load.pos, k = ease(0.95, 1.8, t), fx = -Math.sin(c.face), fz = -Math.cos(c.face), gap = (r.x - this.from.x) * fx + (r.z - this.from.z) * fz, s = Math.max(0, gap - 0.62) * k; _c.set(this.from.x + fx * s, 0, this.from.z + fz * s); _c.y = g.physics.groundAt(_c.x, _c.z, this.from.y + 0.5, 0.2); c.pose(dt, _c); if (t < 0.5 && c.t >= 0.5 || t < 1.9 && c.t >= 1.9) g.audio.cloth(); if (c.t >= LIFT_T) { this.phase = 'back'; c.carry = true; c.v = 0; this.load.how = 'carry'; const d = q.door.clone(); d.yaw = this.yaw - Math.PI / 2; this.path = this.home(d, 1); } break; }
      case 'back': if (c.run(dt, this.path, 4.1)) { this.phase = 'load'; c.face = this.yaw - Math.PI / 2; c.carry = false; c.set('load'); c.age = 0.1; this.load.how = 'load'; this.load.t = 0; } break;
      case 'load': c.pose(dt, c.pos); if (t < 1 && c.t >= 1) { g.audio.cloth(); g.audio.gear(); } if (c.t >= LOAD_T) { this.phase = 'mount'; c.man = null; c.v = 0; const d = q.stand.clone(); d.yaw = this.yaw + Math.PI / 2; this.path = [d]; } break;
      case 'mount': if (c.how !== 'mount') { if (c.run(dt, this.path, this.path.length > 1 ? 5.4 : 2.6) && Math.abs(wrap(c.face - this.yaw - Math.PI / 2)) < 0.25) c.set('mount'); else if (!c.vel.lengthSq()) { c.face += wrap(this.yaw + Math.PI / 2 - c.face) * (1 - Math.exp(-9 * dt)); c.yaw = c.bodyYaw = c.face; c.seen(); c.updateModel(dt); } break; }
        bench(1 - ease(0.27, 0.85, t)); c.pose(dt, _c); if (c.t >= OFF_T) { this.phase = 'ready'; c.set('sit'); c.sit.age = 0; c.sit.t = -2.75; } break;
      case 'ready': c.sit.t += dt; c.sit.age += dt; c.sit.w += dt; seat(); c.pose(dt, _c, _q2); if (c.sit.t > -1.3) { this.phase = 'up'; this.leave = 0; this.v = 0; this.unpark(); if (this.load) this.say(CREW, pick(ABOARD), 2.8); } break;
    }
    if (this.load) this.load.update(dt, this.ship);
  }
  // the way he came, back again to the machine: round the same corners. left: how many of them he had not come to yet
  home(end, left) { const w = this.P.way; return [...w.slice(0, Math.max(0, w.length - left)).reverse().map((v) => v.clone()), end]; }
  shout() { const d = this.g.camera.position.distanceTo(this.crew.pos); if (d < 60) this.g.hud.friend(CREW, pick(['I\'ve got him! Cover me!', 'Coming for him!', 'Cover me, I\'ll get him!']), 1.8, 1); }
  // he is the crewman's from here on: nobody else moves him (soldier.js, campaign.js: a man who is `off`)
  take(b) {
    const g = this.g; if (g.player.drag && g.player.drag.b === b) g.player.dropBody(); b.mode = 'off'; this.load = new Load(b, this.crew); b.animState.down = null; if (b.heldObj && b.heldObj.parent) { g.scene.attach(b.heldObj); this.load.gun = b.heldObj; b.heldObj = null; b.gun = null; b.model.muzzle = null; b.heldKey = ''; } // (his rifle stays where he dropped it)
  }
  park() { this.unpark(); const P = this.g.physics, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), y = this.pos.y; for (const [k, r, a, b] of [[1.1, 0.75, 0.4, 2.5], [-0.3, 0.75, 0.4, 2.5], [-2.4, 0.35, 1.3, 2.5], [-3.6, 0.35, 1.3, 2.5], [-4.8, 0.35, 1.3, 2.5]]) this.colliders.push(P.add({ type: 'cyl', kind: 'vehicle', x: this.pos.x + fx * k, z: this.pos.z + fz * k, r, minY: y + a, maxY: y + b })); }
  unpark() { for (const c of this.colliders) this.g.physics.remove(c); this.colliders.length = 0; }
  noise(dt) { if ((this.noiseT -= dt) > 0) return; this.noiseT = 1.5; const k = HEARD * (1 - (this.pos.y - this.P.y) / 40); if (this.phase !== 'up' && k > 8 && (this.phase !== 'in' || this.s < 60)) this.g.campaign.noise(this.pos, k); }
  // for the ear
  get work() { return this.phase === 'in' || this.phase === 'up' ? 0.5 + Math.min(0.5, this.v / 90) : this.phase === 'down' ? 0.6 : 0.25; }
  get loud() { return Math.min(1, this.t / 2); }
}
