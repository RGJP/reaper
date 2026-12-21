// The SAM launchers at the forts, alive for as long as the objective to destroy them is open.
// Their radar looks for a stolen helicopter: within range, in the clear and high enough to be
// seen over the ground clutter, it is tracked, locked and a missile goes up. Fly low and
// let the hills hide you, (there are no flares).
import * as THREE from 'three';
import { dress } from './surface.js';

const RANGE = 1150, LOW = 18, LOCK = 3.2, REARM = 9;
const SPEED = 240, TURN = 1.25, FUSE = 7, LIFE = 13;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), FWD = new THREE.Vector3(0, 1, 0);
const bodyMat = dress(new THREE.MeshLambertMaterial({ color: '#d8dad2' }), 'paint', { tile: 1 });
const hotMat = new THREE.MeshBasicMaterial({ color: '#fff1c4' });
const flareMat = new THREE.MeshBasicMaterial({ color: '#fff8e0' });
let missileGeo = null, plumeGeo = null, flareGeo = null;

export function missileMesh() {
  if (!missileGeo) {
    missileGeo = new THREE.CylinderGeometry(0.09, 0.09, 2.2, 8);
    plumeGeo = new THREE.SphereGeometry(0.26, 8, 6);
    flareGeo = new THREE.SphereGeometry(0.32, 8, 6);
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(missileGeo, bodyMat));
  const fl = new THREE.Mesh(plumeGeo, hotMat); fl.position.y = -1.25; fl.scale.set(1, 1.8, 1); g.add(fl);
  return g;
}

const SAMS_ON = false; // the SAM sites hold fire (to be reworked): flying is free

export class AirDefence {
  constructor(game, campaign) {
    this.g = game; this.c = campaign;
    this.sites = [];
    for (const b of campaign.bases) for (const t of b.tasks) if (t.kind === 'sam') this.sites.push({ t, base: b, lock: 0, cd: 0, seeT: 0, sees: false });
    this.missiles = []; this.flares = []; this.beepT = 0;
  }

  // the helicopter currently being flown by the player, if any
  target() { const pl = this.g.player; return pl.riding && pl.ride.heli && !pl.ride.landed && !pl.ride.dead ? pl.ride : null; }

  // radar: in range, high enough off the ground, and not behind a hill
  sees(s, h) {
    const W = this.g.world, o = _v.copy(s.t.pos).setY(s.t.pos.y + 3), d = o.distanceTo(h.pos);
    if (d > RANGE || h.pos.y - W.heightAt(h.pos.x, h.pos.z) < LOW) return false;
    const n = Math.ceil(d / 25);
    for (let i = 1; i < n; i++) { const k = i / n, x = o.x + (h.pos.x - o.x) * k, z = o.z + (h.pos.z - o.z) * k, y = o.y + (h.pos.y + 1.5 - o.y) * k; if (W.heightAt(x, z) > y) return false; }
    return true;
  }

  // countermeasures: a pair of flares, which most missiles will go for instead
  flare(h) {
    const g = this.g;
    for (const side of [-1, 1]) {
      const rx = Math.cos(h.yaw) * side, rz = -Math.sin(h.yaw) * side;
      const m = new THREE.Mesh(flareGeo || (missileMesh(), flareGeo), flareMat); m.position.copy(h.pos).setY(h.pos.y + 1); g.scene.add(m);
      this.flares.push({ m, pos: m.position, vel: new THREE.Vector3(h.vel.x * 0.7 + rx * 14, h.vel.y * 0.5 + 3, h.vel.z * 0.7 + rz * 14), life: 4.5, smokeT: 0 });
    }
    for (const s of this.sites) s.lock = Math.max(0, s.lock - 1.6); // the radar loses the lock in the clutter
    for (const mi of this.missiles) if (mi.target === h && Math.random() < 0.85) mi.target = this.flares[this.flares.length - 1 - (Math.random() < 0.5 ? 1 : 0)];
    g.audio.flare(h.pos);
  }

  launch(s, h) {
    const g = this.g, m = missileMesh(), p = _v.copy(s.t.pos).setY(s.t.pos.y + 3.2);
    m.position.copy(p); g.scene.add(m);
    const dir = _w.copy(h.pos).sub(p).normalize(); dir.y = Math.max(dir.y, 0.5); dir.normalize();
    this.missiles.push({ m, pos: m.position, vel: dir.multiplyScalar(45), target: h, life: LIFE, smokeT: 0, age: 0 });
    g.audio.launch(p);
    g.effects.explosion(p, 0.35);
  }

  boom(mi, hit) {
    const g = this.g;
    g.effects.explosion(mi.pos, 0.9); g.audio.explosion(mi.pos);
    if (hit) {
      hit.hit(62, 'missile');
      const pl = g.player; if (pl.ride === hit) { pl.shakeT = 0.6; pl.takeRaw(12, 'blast'); }
      g.hud.toast(hit.hp > 0 ? 'Missile hit — airframe damaged' : 'Missile hit!', 2.5);
    }
    mi.m.removeFromParent(); mi.dead = true;
  }

  update(dt) {
    const g = this.g, h = this.target();
    if (!SAMS_ON) { if (h) h.warn = 0; return; } // switched off for now: the sky is free to fly
    let warn = 0;
    for (const s of this.sites) {
      if (s.t.done || s.base.cleared) continue;
      s.cd = Math.max(0, s.cd - dt);
      if ((s.seeT -= dt) <= 0) { s.seeT = 0.25; s.sees = !!h && this.sees(s, h); }
      if (h && s.sees) {
        // painted (locking on), then locked: a moment of solid tone before the missile goes, the last
        // chance to break the lock behind a hill
        s.lock = Math.min(LOCK, s.lock + dt);
        s.held = s.lock >= LOCK && s.cd <= 0 ? (s.held || 0) + dt : 0;
        warn = Math.max(warn, s.held > 0 ? 2 : 1);
        if (s.held >= 1.6 && this.missiles.length < 2) { this.launch(s, h); s.cd = REARM; s.lock = 0.8; s.held = 0; }
      } else { s.lock = Math.max(0, s.lock - dt * 1.5); s.held = 0; }
    }
    for (const mi of this.missiles) {
      mi.age += dt; mi.life -= dt;
      const t = mi.target, tp = t ? t.pos : null;
      const speed = Math.min(SPEED, 45 + mi.age * 190);
      if (tp && (!t.dead && (t.life === undefined || t.life > 0))) {
        // pursuit with a little lead, at the rate the fins can turn it
        const lead = Math.min(2, mi.pos.distanceTo(tp) / speed) * 0.6;
        _w.copy(tp).addScaledVector(t.vel, lead).setY(tp.y + (t.heli ? 1.5 : 0)).sub(mi.pos).normalize();
        _v.copy(mi.vel).normalize();
        const ang = _v.angleTo(_w), turn = Math.min(1, (TURN * (mi.age < 0.6 ? 0.3 : 1) * dt) / (ang || 1));
        _v.lerp(_w, turn).normalize();
        mi.vel.copy(_v).multiplyScalar(speed);
        if (t === h) warn = 3;
      } else { mi.vel.y -= 9.8 * dt; mi.life = Math.min(mi.life, 2.5); }
      mi.pos.addScaledVector(mi.vel, dt);
      _q.setFromUnitVectors(FWD, _v.copy(mi.vel).normalize()); mi.m.quaternion.copy(_q);
      if ((mi.smokeT -= dt) <= 0) { mi.smokeT = 0.025; const s = g.effects.soften(mi.pos.x, mi.pos.y, mi.pos.z, 0xdcdcd6, 0.9, 2.6); s.grow = 2.2; s.alpha = 0.55; s.rise = 0.2; s.drag = 3; }
      // proximity fuse, or into the ground
      const hc = t && t.heli ? _w.copy(t.pos).setY(t.pos.y + 1.5) : null;
      if (hc && mi.pos.distanceTo(hc) < FUSE) this.boom(mi, t);
      else if (mi.life <= 0 || mi.pos.y < g.world.heightAt(mi.pos.x, mi.pos.z)) this.boom(mi, null);
    }
    this.missiles = this.missiles.filter((m) => !m.dead);
    for (const f of this.flares) {
      f.life -= dt; f.vel.y -= 6 * dt; f.vel.multiplyScalar(1 - dt * 0.6); f.pos.addScaledVector(f.vel, dt);
      f.m.scale.setScalar(0.6 + Math.random() * 0.6);
      if ((f.smokeT -= dt) <= 0) { f.smokeT = 0.04; const s = g.effects.soften(f.pos.x, f.pos.y, f.pos.z, 0xf2f0ea, 0.8, 2.2); s.grow = 1.8; s.alpha = 0.5; s.rise = 0.1; }
      if (f.life <= 0) f.m.removeFromParent();
    }
    this.flares = this.flares.filter((f) => f.life > 0);
    // the warning in the cockpit: a slow tone while painted, a fast one with a missile on the way
    if (h) {
      h.warn = warn;
      // the threat warning in the headset: slow beeps while it is locking on, quick double beeps once locked,
      // and a frantic tone with a missile in the air
      if (warn && (this.beepT -= dt) <= 0) { this.beepT = warn === 3 ? 0.09 : warn === 2 ? 0.16 : 0.5; g.audio.warnTone(warn); }
      if (!warn) this.beepT = 0;
    }
  }
}
