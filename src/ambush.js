// PARKED: taken out of the drone for now (its button, its key, the manual's lines), to be gone over later. mate.js still knows how.
// An ambush by the teammate (mate.js): from the drone the player points at a spot, and Reaper Two goes there by himself. In
// place he takes a knee and waits. On the word (the same button that has him shoot a marked man) he opens fire, loud and with
// no suppressor, at whoever he can see from there. That is meant to be noticed: everybody in earshot turns on him, and not on
// the player, who is busy somewhere else. With nobody left to fight he comes back.
// He fights to draw them, not to win it for the player: most of his rounds go close by.
import * as THREE from 'three';
import { fireWeapon, WEAPONS } from './weapons.js';
import { seeThrough } from './physics.js';
import { angleWrap, clamp } from './util.js';
import { buzz } from './haptics.js';

const SEE = 125, HEARD = 80, FAR = 280; // metres: how far he shoots; how far off his shots bring them; how far from the player he can be sent
const QUIET = 45; // seconds with nobody to fight before he leaves it
const R = Math.random, rnd = (a, b) => a + R() * (b - a), any = (L) => L[(R() * L.length) | 0];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const looks = (c) => c.kind === 'tree' || c.kind === 'fence';

export class Ambush {
  constructor(mate, p) {
    this.m = mate; this.g = mate.game; this.at = p.clone(); this.state = 'go'; this.t = 0; this.jam = 0; this.jamT = 0; this.was = mate.pos.clone(); this.lookT = 0; this.foeT = 0; this.quiet = 0; this.moveT = rnd(5, 9); this.stand = p.clone(); this.dinT = 0; this.clearT = 1;
    this.limit = 18 + mate.pos.distanceTo(p) / 2.6;
    let best = null, bd = 1e9; for (const b of this.g.campaign.bases) { const d = Math.max(Math.abs(b.poi.x - p.x), Math.abs(b.poi.z - p.z)) - b.poi.half; if (d < 80 && d < bd) { bd = d; best = b; } } this.base = best; // the site he is to stir up
  }
  // Somewhere to stand at (or within a couple of steps of) the point under the drone's crosshair; null where there is none.
  static spot(g, from, dir) {
    const h = g.physics.raycast(from, dir, 300, looks); if (!h) return null; const P = g.physics, W = g.world, q = h.point;
    for (const r of [0, 0.5, 0.9, 1.4, 2, 2.8]) for (let i = 0; i < (r ? 10 : 1); i++) {
      const a = i / 10 * Math.PI * 2, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, y = P.groundAt(x, z, q.y + 0.6, 0.24);
      if (Math.abs(y - q.y) > 1.3 || P.blockedAt(x, z, y, 0.42) || W.inWater(x, z, y)) continue;
      if (Math.hypot(x - g.player.pos.x, z - g.player.pos.z) > FAR) return null; return new THREE.Vector3(x, y, z);
    }
    return null;
  }
  get ready() { return this.state === 'set'; }
  foes(r) { const p = this.m.pos; return this.g.bots.filter((b) => b.alive && !b.reserve && b.mode === 'ground' && !b.grab && b.pos.distanceToSquared(p) < r * r); }

  // the word
  execute() {
    const m = this.m; if (this.state === 'go') { m.say('Not set yet. Wait one.', true); return false; } if (this.state !== 'set') return false;
    this.state = 'hot'; this.t = 0; this.foeT = 0; m.suppressed = false; m.fireCd = 0.25; m.aimT = 0; buzz([30, 40, 60], { pri: 2 }); m.say(any(['Going loud!', 'Engaging!', 'Contact! On the gun!']), true); return true;
  }

  // ---- what he does, in place of following ----
  think(dt) {
    const m = this.m, g = this.g; this.t += dt; m.foe = m.alert = null; m.cover = null; m.wantCrouch = false; m.prone = false; m.pitchWant = 0; m.scan = undefined;
    if (this.state === 'go') this.travel(dt); else if (this.state === 'set') this.wait(dt); else this.fight(dt);
    if (this.state !== 'go' && (this.clearT -= dt) <= 0) {
      this.clearT = 1; const b = this.base, left = b ? !b.cleared && b.group.members.some((s) => s.alive && !s.reserve && s.mode === 'ground') : this.foes(110).length > 0;
      if (!left) m.regroup(any(['Site\'s clear. Coming to you.', 'That\'s all of them. Coming to you, don\'t shoot me.']));
      else if (this.state === 'hot' && this.quiet > QUIET) m.regroup('Nobody left in sight from here. Coming back to you.');
    }
  }
  travel(dt) {
    const m = this.m, g = this.g, p = this.at, d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z), up = p.y - m.pos.y;
    if (d < 0.7 && Math.abs(up) < 0.9) { this.arrive(); return; }
    if ((this.lookT -= dt) <= 0) { this.lookT = 0.4; this.nearby = this.foes(34).length > 0; } // (low and slower past anybody close)
    m.wantCrouch = this.nearby; m.moving = true; m.go = { x: p.x, z: p.z, speed: this.nearby ? 3.1 : 6.4, near: true, direct: d < 1.6 };
    if ((this.jamT += dt) > 1) { this.jam = m.pos.distanceTo(this.was) < 0.5 ? this.jam + 1 : Math.max(0, this.jam - 0.5); this.was.copy(m.pos); this.jamT = 0; }
    if (this.jam < 2.5 && this.t < this.limit) return;
    // no way there on foot, or up on top of something: up to it by himself while nobody watches, and in the end, watched or not
    if (d < 3 && Math.abs(up) < 0.9) { p.copy(m.pos); this.arrive(); return; }
    const seen = m.inView(m.pos) || m.inView(p);
    if (!seen) { this.put(p); this.arrive(); } else if (d < 4 && up > 0.5 && up < 9) { m.vault = { t: 0, dur: 0.5 + up * 0.32, from: m.pos.clone(), to: p.clone(), top: p.y, over: false, dx: (p.x - m.pos.x) / (d || 1) * 0.1, dz: (p.z - m.pos.z) / (d || 1) * 0.1, edge: Math.max(0.2, d - 0.4), hush: true }; m.vel.set(0, 0, 0); this.jam = 0; }
    else if (this.t > this.limit + 25) { this.put(p); this.arrive(); }
  }
  put(p) { const m = this.m; m.pos.copy(p); m.vel.set(0, 0, 0); m.lastPos.copy(p); m.path = null; m.climb = m.vault = null; m.onGround = true; }
  arrive() { const m = this.m; this.state = 'set'; this.t = 0; this.lookT = 0; m.moving = false; m.path = null; this.stand.copy(m.pos); this.at.copy(m.pos); m.say(any(['Set. On your call.', 'In position. I have the whole yard. Say when.']), true); buzz(40); }
  // On one knee, the gun on the nearest of them.
  wait(dt) {
    const m = this.m; m.wantCrouch = true;
    if ((this.lookT -= dt) <= 0) { this.lookT = 1.2; let best = null, bs = 1e9; for (const b of this.foes(SEE)) { const s = b.pos.distanceTo(m.pos) + (m.sees(b) ? 0 : 60); if (s < bs) { bs = s; best = b; } } this.mark = best; }
    if (this.mark && this.mark.alive) m.aimAt(this.mark.chest(_b)); else { const q = this.base ? this.base.poi : null; if (q) m.aimYaw = Math.atan2(m.pos.x - q.x, m.pos.z - q.z); else if (m.aimYaw === undefined) m.aimYaw = m.yaw; m.aiming = true; }
    m.face = m.aimYaw;
  }
  fight(dt) {
    const m = this.m, g = this.g; m.state = 'combat';
    if ((this.foeT -= dt) <= 0 || (this.foe && !this.foe.alive)) {
      this.foeT = 0.35; const was = this.foe; let best = null, bs = 1e9; for (const b of this.foes(SEE)) { const s = b.pos.distanceTo(m.pos) - (b === was ? 14 : 0) - (b.foe === m ? 10 : 0); if (s < bs && m.sees(b)) { bs = s; best = b; } }
      this.foe = best; if (best !== was) m.aimT = Math.max(m.aimT, rnd(0.15, 0.6));
    }
    const b = m.foe = this.foe; this.quiet = b ? 0 : this.quiet + dt;
    // a few steps one way or the other between bursts, never far from the place he was given
    if ((this.moveT -= dt) <= 0) { this.moveT = rnd(5, 10); const P = g.physics, y = this.at.y; for (let i = 0; i < 8; i++) { const a = R() * 6.283, r = rnd(1, 4), x = this.at.x + Math.cos(a) * r, z = this.at.z + Math.sin(a) * r; if (m.walk(m.pos.x, m.pos.y, m.pos.z, x, z, y)) { this.stand.set(x, y, z); break; } } }
    const far = Math.hypot(this.stand.x - m.pos.x, this.stand.z - m.pos.z); m.moving = far > 0.5; if (far > 0.5) m.go = { x: this.stand.x, z: this.stand.z, speed: 3.6, near: true, direct: true, keep: true };
    if (b) m.aimAt(b.chest(_b)); else if (m.aimYaw !== undefined) m.aiming = true; m.face = m.aimYaw ?? m.yaw;
    if (m.reloadT > 0) { m.wantCrouch = !m.go; return; }
    if (!b || m.fireCd > 0 || Math.hypot(m.vel.x, m.vel.z) > 2.6 || Math.abs(angleWrap(m.aimYaw - m.yaw)) > 0.14 || m.swimming || (m.aimT -= dt) > 0) return;
    if (m.weapon.mag <= 0) { m.reloadT = WEAPONS[m.weapon.id].reload; g.audio.click(); return; }
    this.shoot(b);
  }
  shoot(b) {
    const m = this.m, g = this.g, def = WEAPONS[m.weapon.id], pl = g.player; if (!m.sees(b)) { m.aimT = 0.3; return; }
    m.eye(_a); _a.y = m.pos.y + 1.6; if (b.mateAim) b.chest(_b); else { b.eye(_b); _b.y += 0.05; }
    const d = _a.distanceTo(_b), tof = d / def.mv; _b.x += b.vel.x * tof; _b.z += b.vel.z * tof; _d.copy(_b).sub(_a).normalize();
    const px = pl.pos.x - _a.x, pz = pl.pos.z - _a.z, al = px * _d.x + pz * _d.z; if (al > 0 && al < d + 25 && Math.abs(px * _d.z - pz * _d.x) < 1.1) { m.aimT = 0.4; this.foeT = 0; return; } // (never past the player's ear)
    if (R() > clamp(0.2 - d / 900, 0.06, 0.2)) { _c.crossVectors(_d, UP).normalize(); _d.addScaledVector(_c, (R() < 0.5 ? -1 : 1) * rnd(0.5, 1.4) / d).addScaledVector(UP, rnd(-0.25, 0.7) / d).normalize(); }
    fireWeapon(g, m, _a.clone(), _d.clone(), m.weapon, { zero: d }); m.weapon.mag--; m.recoil = 0.1; m.shotAt = g.time; if (b.shotAtBy) b.shotAtBy(m); this.din();
    if (!(m.burst > 0)) m.burst = 3 + ((R() * 3) | 0); if (--m.burst > 0) { m.fireCd = rnd(1, 1.35) / def.rate; m.aimT = 0; } else { m.fireCd = rnd(0.5, 1.3); m.aimT = rnd(0.1, 0.4); }
  }
  // Everybody in earshot knows where it comes from: they turn to it, or go to see.
  din() {
    const g = this.g, m = this.m; if (g.time < this.dinT) return; this.dinT = g.time + 0.5;
    for (const b of this.foes(HEARD * (g.wx ? Math.max(0.75, g.wx.hear) : 1))) {
      if (b.state === 'combat' || b.flashT > 0 || !b.group) continue;
      b.duckT = Math.max(b.duckT, 0.2 + R() * 0.5); b.engage(_c.set(m.pos.x + rnd(-4, 4), m.pos.y, m.pos.z + rnd(-4, 4))); b.called = true; b.lostFoe = true;
    }
  }
  // whether this one of them can shoot at him (soldier.js, seekFoe)
  seenBy(b) {
    const m = this.m; if (this.state !== 'hot' || m.crouch) return false; const d2 = b.pos.distanceToSquared(m.pos), far = b.state === 'combat' ? 115 : 70; if (d2 > far * far) return false;
    b.eye(_a); m.chest(_b); _d.copy(_b).sub(_a); const l = _d.length(); return !this.g.physics.raycast(_a, _d.divideScalar(l || 1), l - 0.3, seeThrough) && !this.g.campaign.smokeBlocks(_a, _b);
  }
}
