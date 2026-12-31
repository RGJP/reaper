// The helicopter that brings him to an airdrop: an MH-6 without its guns, a bench along each side, and him sat on the left one with his boots over
// the drop. Rotors in the dark first, then a few seconds alongside; he pushes off, falls clear, the canopy opens, and it banks away.
// Only something to look at and to hear: nobody shoots at it, and it flies through nothing (player.js, airdrop).
import * as THREE from 'three';
import { CharacterModel } from './character.js';
import { CREW_STATE, PILOT, benchMesh } from './heli.js';
import { PUSH, pilotLook, slid } from './jump.js';
import { clamp, damp } from './util.js';

const V = 28, HIGH = 236, SHORT = 64, DARK = 0.7, JUMP = 3.6, AWAY = 11; // m/s; metres up at the jump; metres short of his spot it is then; seconds: black, sat there, and out of sight
const _s = new THREE.Vector3();
export const SHIP = { rip: 1.15 }; // seconds he falls before he reaches for the handle

export class DropShip {
  constructor(game) {
    this.g = game; this.on = false; this.pos = new THREE.Vector3(); this.m = benchMesh(); this.m.root.visible = false; game.scene.add(this.m.root);
    this.crew = new CharacterModel(PILOT); this.crew.root.visible = false; game.scene.add(this.crew.root);
  }
  get dark() { return this.on && this.t < DARK; }
  start(x, z, ground, heading) {
    this.on = true; this.t = 0; this.gone = -1; this.spin = 0; this.yaw = heading; this.v = V; this.up = 0; this.roll = 0; this.pitch = -0.07; const back = SHORT + V * JUMP;
    this.pos.set(x + Math.sin(heading) * back, ground + HIGH, z + Math.cos(heading) * back); this.m.root.visible = this.crew.root.visible = true; this.place(0);
  }
  end() { this.on = false; this.m.root.visible = this.crew.root.visible = false; }
  // where he sits, his feet, and which way he faces: out over the side
  seat(out) { this.m.root.updateMatrixWorld(true); this.m.body.localToWorld(out.set(-1.0, 0.94 - 0.3 - 1.8, 0.12)); const [o, up] = slid(this.t - JUMP), a = this.out; out.x -= Math.sin(a) * o; out.z -= Math.cos(a) * o; out.y += up; return out; }
  get left() { return this.t - JUMP; } // (seconds to the push, less than nothing)
  get out() { return this.yaw + Math.PI / 2; }
  get ready() { return this.t >= JUMP; }
  push(vel) { const y = this.yaw; vel.set(-Math.sin(y) * this.v - Math.cos(y) * PUSH.out, PUSH.up, -Math.cos(y) * this.v + Math.sin(y) * PUSH.out); this.gone = 0; } // he is off it
  update(dt) {
    if (!this.on) return; const pl = this.g.player; this.t += dt;
    if (this.gone >= 0) { // lighter by a man: nose down, away to the right and up
      this.gone += dt; const k = clamp((this.gone - 0.5) / 1.6, 0, 1); this.v = damp(this.v, 46, 0.6 * k, dt); this.yaw -= 0.2 * k * dt; this.up = damp(this.up, 5 * k, 1, dt);
      this.roll = damp(this.roll, -0.32 * k, 1.6, dt); this.pitch = damp(this.pitch, -0.2, 1.4 * k, dt); if (this.gone > AWAY || !pl.alive && this.gone > 4) { this.end(); return; }
    } else if (!pl.alive || pl.chute !== 'lift') { this.gone = 0; } // (taken off it some other way)
    this.place(dt);
  }
  place(dt) {
    const m = this.m, p = this.pos, t = this.t; p.x -= Math.sin(this.yaw) * this.v * dt; p.z -= Math.cos(this.yaw) * this.v * dt; p.y += this.up * dt; this.spin += Math.PI * 2 * 5.2 * dt;
    m.root.position.set(p.x, p.y + Math.sin(t * 1.3) * 0.12, p.z); m.root.rotation.y = this.yaw; m.body.rotation.set(this.pitch + Math.sin(t * 1.1) * 0.012, 0, this.roll + Math.sin(t * 0.9 + 1) * 0.02, 'YXZ'); // (never quite still in the air)
    m.main.rotation.y = this.spin; m.tail.rotation.x = this.spin * 4.6;
    if (!(this.crew.root.visible = this.g.camera.position.distanceToSquared(p) < 90 * 90)) return;
    const [look, nod] = pilotLook(this.left); this.say ||= { ...CREW_STATE }; this.say.look = look; this.say.pitch = nod; this.crew.update(dt, this.say); /* he looks round for the thumbs-up, and nods */ const s = m.seat; m.root.updateMatrixWorld(true); s.matrixWorld.decompose(this.crew.root.position, this.crew.root.quaternion, _s); this.crew.body.rotation.set(0, 0, 0);
  }
  // for the ear: in the dark it swells up from nothing
  get load() { return 0.4 + clamp(this.gone, 0, 2) * 0.25; }
  get loud() { return 0.62 * clamp(this.t / 0.5, 0, 1) * (this.gone > AWAY - 2 ? (AWAY - this.gone) / 2 : 1); }
}
