// Base class for every combatant (player and bots).
import { afloat } from './swim.js';
import * as THREE from 'three';
import { PHONE } from './perf.js';
import { CharacterModel, GUN_SIZE } from './character.js';
import { clamp as lim } from './util.js';
import { Gun } from './guns.js';
import { nearWalls } from './nearwalls.js';
import { createItemModel } from './weapons.js';

export const GRAV = 20;
const _nod = new THREE.Quaternion(), _ear = new THREE.Vector3(1, 0, 0);

export class Actor {
  constructor(game, opts) {
    this.game = game;
    this.name = opts.name;
    this.isPlayer = !!opts.isPlayer;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.radius = 0.4; this.height = 1.8;
    this.onGround = false; this.crouch = false;
    this.yaw = 0; this.pitch = 0;
    this.health = 100; this.shield = 0;
    this.alive = true; this.kills = 0;
    this.mode = 'ground';
    this.model = new CharacterModel(opts.outfit);
    this.model.root.visible = false;
    game.scene.add(this.model.root);
    this.heldKey = ''; this.heldObj = null;
    this.lastAttacker = null; this.attackedAt = -99;
    this.deadT = 0; this.recoil = 0;
    this.animState = { speed: 0, back: false, crouch: false, onGround: true, mode: 'ground', pitch: 0, weapon: 'none', recoil: 0, using: false };
  }

  setHeld(kind, item) {
    const key = kind + (item ? ':' + item.id + ':' + (item.rarity ?? '') : '');
    if (key === this.heldKey) return;
    this.heldKey = key;
    if (this.heldObj) { this.heldObj.removeFromParent(); this.heldObj = null; }
    this.model.muzzle = null; this.gun = null;
    if (kind === 'rifle') {
      // the player's has every moving part
      const r = (this.gun = new Gun(item.id, item.rarity, true, !this.isPlayer && !this.mate));
      r.group.scale.setScalar(GUN_SIZE);
      this.model.weaponMount.add(r.group);
      this.heldObj = r.group; this.model.muzzle = r.muzzle;
    } else if (kind === 'item' && item) {
      const m = createItemModel(item);
      m.scale.setScalar(0.7);
      this.model.handR.add(m); this.heldObj = m;
    }
  }

  // A weapon slung across the back, muzzle down.
  setSlung(item) {
    const key = item ? item.id + item.rarity : '';
    if (key === this.slungKey) return;
    this.slungKey = key;
    if (this.slung) { this.slung.removeFromParent(); this.slung = null; }
    if (!item) return;
    const m = (this.slung = createItemModel(item));
    m.scale.setScalar(GUN_SIZE / 0.8); m.position.set(0.06, 0.2, 0.345); m.rotation.set(0, 0, 1.08);
    m.traverse((o) => { o.castShadow = o.isMesh; });
    this.model.torso.add(m);
  }

  get eyeY() { return this.crouch ? 1.3 : 1.65; }
  eye(out) { return out.set(this.pos.x, this.pos.y + this.eyeY, this.pos.z); }
  get flat() { return this.prone || !!this.swimming; } // lying down, on the ground or in the water
  chest(out) { return out.set(this.pos.x, this.pos.y + (this.deck ? 0.75 : this.flat ? 0.3 : this.crouch ? 0.95 : 1.2), this.pos.z); }
  muzzle(out) {
    if (this.model.muzzle && this.model.root.visible) { this.model.root.updateMatrixWorld(true); return this.model.muzzle.getWorldPosition(out); }
    return this.eye(out);
  }

  // Analytic hit test: head sphere + body cylinder.
  get headAt() { return this.pos.y + (this.deck ? 1.16 : this.flat ? (this.prone ? 0.42 : 0.55) : this.crouch ? 1.36 : 1.72); }
  rayHit(o, d, maxT) {
    const p = this.pos;
    const lying = this.flat, sat = !!this.deck; // (deck: sat in a boat, seapatrol.js)
    const headY = this.headAt, bodyTop = p.y + (sat ? 0.98 : lying ? 0.55 : this.crouch ? 1.2 : 1.52);
    let best = maxT, head = false, hit = false, limb = false;
    // head sphere
    {
      const ox = o.x - p.x, oy = o.y - headY, oz = o.z - p.z, r = 0.24;
      const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r;
      const disc = b * b - c;
      if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < best) { best = t; head = true; hit = true; } }
    }
    // body cylinder
    {
      const r = lying ? 0.6 : 0.38;
      const ox = o.x - p.x, oz = o.z - p.z;
      const a = d.x * d.x + d.z * d.z;
      if (a > 1e-9) {
        const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r;
        const disc = b * b - a * c;
        if (disc >= 0) {
          const t = (-b - Math.sqrt(disc)) / a;
          if (t > 0 && t < best) {
            const y = o.y + d.y * t;
            if (y >= p.y && y <= bodyTop) { best = t; head = false; hit = true; limb = !lying && y < p.y + (sat ? 0.3 : this.crouch ? 0.45 : 0.82); }
          }
        }
      }
    }
    return hit ? { t: best, head, limb: head ? false : limb } : null;
  }

  takeDamage(amount, attacker, head = false, origin = null, cause = 'gun') {
    if (!this.alive) return { shield: false, killed: false };
    let rem = amount, sh = 0;
    // body armour: a plate stops most of a round to the chest and cracks doing it; it does nothing
    // for the head, and a blast gets round it
    if (this.shield > 0 && !head && cause === 'gun' && !this.limbHit) {
      sh = Math.min(this.shield, rem * (this.isPlayer ? 0.75 : 0.65));
      this.shield = Math.max(0, this.shield - sh * (this.isPlayer ? 1.15 : 1)); rem -= sh;
    }
    this.health -= rem;
    this.lastHit = { head, limb: !!this.limbHit, cause, ox: origin ? origin.x : null, oz: origin ? origin.z : null, hx: this.hitAt ? this.hitAt.x : null, hz: this.hitAt ? this.hitAt.z : null };
    if (attacker && attacker !== this && !attacker.mate) { this.lastAttacker = attacker; this.attackedAt = this.game.time; } // (hit by the player's teammate, he learns nothing from it)
    this.felt(amount, attacker);
    if (this.health <= 0) { this.health = 0; this.die(attacker, cause); return { shield: sh > rem, killed: true }; }
    return { shield: sh > rem, killed: false };
  }

  takeRaw(amount, cause) {
    if (!this.alive || this.god || this.spared) return;
    this.health -= amount;
    this.felt(amount, null);
    if (this.health <= 0) { this.health = 0; this.die(null, cause); }
  }

  // (what a hit sounds and feels like must never come between a man and his death)
  felt(amount, attacker) { try { this.onDamaged(amount, attacker); } catch (e) { console.error(e); } }
  onDamaged() {}

  die(killer, cause) {
    if (!this.alive || this.god || this.spared) { if (this.alive) this.health = Math.max(this.health, 1); return; } // dev: invincible, whatever it was
    this.deathCause = cause;
    this.alive = false;
    if (this.callsign && this.game.audio && this.game.audio.hush) this.game.audio.hush(this.callsign); // cut off mid-sentence
    this.mode = 'dead';
    this.deadT = 0;
    this.crouch = false;
    this.fallPlan = this.planFall(cause); this.deadTwist = 0; this.fallSlid = 0; this.slideStop = false;
    this.animState.fallPlan = this.fallPlan; this.animState.fellBy = 0; this.animState.fallK = 0;
    this.game.onKill(killer, this);
  }

  // How he goes down, from where the killing round struck and where it came from (see CharacterModel.topple).
  planFall(cause) {
    const h = this.lastHit, R = Math.random, yaw = this.bodyYaw ?? this.yaw;
    if (this.isPlayer || !h || h.cause === 'ko' || h.cause !== 'knife' && this.animState.faceDown != null || this.crouch && R() < 0.3 && !h.head) return null;
    const bx = Math.sin(yaw), bz = Math.cos(yaw); // the way his back faces
    let dx = h.ox == null ? -bx : this.pos.x - h.ox, dz = h.oz == null ? -bz : this.pos.z - h.oz; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const fromFront = dx * bx + dz * bz > 0; // the round travels towards his back
    let down, hx = dx, hz = dz, P;
    if (h.cause === 'bite') { down = !fromFront; P = { kick: 1.9, buckle: 0, sag: 0.10, hunch: 0 }; } // (thirty kilos of dog at his throat: k9.js)
    else if (h.cause === 'knife') { down = !!this.animState.faceDown; hx = down ? -bx : bx; hz = down ? -bz : bz; P = { kick: 0.5, buckle: 0.34, sag: 0.42, hunch: down ? 0.3 : 0, lean: 0.12 }; } // (his knees go, and he with them: stab.js)
    else if (h.cause === 'blast') { down = !fromFront; P = { kick: 2.6, buckle: 0, sag: 0, snap: 1 }; }
    else if (h.head) { down = !fromFront; P = { kick: 1.3 + R() * 0.4, buckle: 0, sag: 0, snap: R() < 0.5 ? 1 : -1 }; }
    else if (h.limb) { // the leg it hit gives way and he goes down on that side
      const rx = Math.cos(yaw), rz = -Math.sin(yaw), side = h.hx == null ? (R() < 0.5 ? 1 : -1) : Math.sign((h.hx - this.pos.x) * rx + (h.hz - this.pos.z) * rz) || 1;
      down = R() < 0.5; hx = rx * side; hz = rz * side;
      P = { kick: 0.65, buckle: 0.32, sag: 0.3, lean: -side * 0.35, leg: side > 0 ? 1 : 0 };
    } else if (fromFront && R() < 0.6) { // the gut: he folds over it and pitches forward, towards the shooter
      down = true; hx = -dx; hz = -dz;
      P = { kick: 0.6, buckle: 0.42, sag: 0.4, hunch: 0.55, clutch: true };
    } else { down = !fromFront; P = { kick: 0.7 + R() * 0.3, buckle: 0.12, sag: 0.12, hunch: 0.25, clutch: R() < 0.5 }; }
    // turn him (over the fall) so the head ends up the way the body was going
    const want = down ? Math.atan2(-hx, -hz) : Math.atan2(hx, hz);
    let tw = want - yaw; tw = Math.atan2(Math.sin(tw), Math.cos(tw));
    P.twist = Math.max(-1.3, Math.min(1.3, tw)); P.down = down;
    // he must land on something: up a tower or on a roof, a fall over the edge would leave him lying on air.
    // Try the planned way first, then the nearest others; if there is floor under none, he crumples where he stands
    const ph = this.game.physics, fy = this.pos.y;
    const lies = (tw2, dn) => {
      const r = yaw + tw2, s = dn ? -1 : 1, ux = Math.sin(r) * s, uz = Math.cos(r) * s;
      for (const d of [0.5, 1.0, 1.5, 1.85]) if (ph.groundAt(this.pos.x + ux * d, this.pos.z + uz * d, fy + 0.4, 0.12) < fy - 0.45) return false;
      return true;
    };
    if (!lies(P.twist, down)) {
      const tries = [];
      for (const dn of [down, !down]) for (let tw2 = -1.3; tw2 <= 1.31; tw2 += 0.325) tries.push([Math.abs(tw2 - P.twist) + (dn === down ? 0 : 1.5), tw2, dn]);
      tries.sort((a, b) => a[0] - b[0]);
      const ok = tries.find(([, tw2, dn]) => lies(tw2, dn));
      if (!ok) return null;
      P.twist = ok[1]; P.down = ok[2];
    }
    return P;
  }

  updateModel(dt) {
    const m = this.model;
    // falling: turning as he goes, and sliding along so the hips stay over the origin while the feet stay put
    const fp = !this.alive && this.fallPlan, as = this.animState;
    if (fp && !as.hauled) {
      const k = Math.sqrt(Math.min(1, as.fallK || 0));
      this.deadTwist = fp.twist * k;
      const r = (this.bodyYaw ?? this.yaw) + this.deadTwist, up = fp.down ? -1 : 1, d = (as.fellBy || 0) - this.fallSlid;
      if (d > 0 && !this.slideStop) {
        const nx = this.pos.x + Math.sin(r) * up * d, nz = this.pos.z + Math.cos(r) * up * d;
        if (this.game.physics.blockedAt(nx, nz, this.pos.y + 0.3, 0.25)) this.slideStop = true;
        else { this.pos.x = nx; this.pos.z = nz; this.fallSlid = as.fellBy; }
      }
    }
    m.root.position.copy(this.pos); if (this.box) this.box.loose();
    if (this.slide) { const S = this.slide; S.k -= dt / 0.35; if (S.k > 0) m.root.position.addScaledVector(S.by, S.k * S.k * (3 - 2 * S.k)); else this.slide = null; } // (seen to jump down, where he is on the ground at once)
    const face = this.bodyYaw ?? this.yaw;
    // all of it, not just the turn: a seat sets the whole of it (Helicopter.seatRider), and a turn past
    // 90 degrees comes back as a flip about x and z, which kept on would mirror every turn after it
    m.root.rotation.set(0, face + (m.heal ? m.heal.turn : 0) + (this.alive ? 0 : this.deadTwist || 0), 0);
    if (!this.isPlayer) {
      const c = this.game.camera.position, dx = this.pos.x - c.x, dy = this.pos.y - c.y, dz = this.pos.z - c.z;
      const d2 = dx * dx + dy * dy + dz * dz; m.setDetail(m.detailOn ? d2 < 48 * 48 : d2 < 42 * 42); // well out, and with some slack so it never flickers
      this.close = d2 < 24 * 24 && !this.script; // (climbing in or out of a truck, his feet are not on the ground)
    }
    // nobody can see a hidden bot's pose, so skip animating it
    if (!this.isPlayer && !m.root.visible && this.alive) return;
    const s = this.animState;
    const pace = this.isPlayer ? this.game.reflex.k : 1; s.speed = Math.hypot(this.vel.x, this.vel.z) * pace; // (his feet keep to how fast he gets along: reflex.js)
    const fx = -Math.sin(face), fz = -Math.cos(face);
    s.back = this.vel.x * fx + this.vel.z * fz < -0.3;
    // the same velocity as the body sees it, for feet that step where it is really going
    const turned = m.root.rotation.y, c = Math.cos(turned), n = Math.sin(turned);
    s.fwd = (-this.vel.x * n - this.vel.z * c) * pace; s.side = (this.vel.x * c - this.vel.z * n) * pace;
    s.crouch = this.crouch; s.onGround = this.onGround; s.mode = this.mode; s.pitch = this.aboard ? this.seatPitch || 0 : (this.isPlayer && this.finisher && this.finisher.arrest ? this.finisher.aimAt || 0 : this.pitch) - (this.tilt || 0); s.under = !!this.diving;
    this.recoil *= Math.exp(-14 * dt);
    s.recoil = this.recoil;
    if (this.jolted !== undefined) { s.hitAge = this.game.time - this.jolted; s.hitF = this.hitF; s.hitR = this.hitR; s.hitK = this.hitK; }
    s.ground = null; s.swim = afloat(this); s.swimGo = this.swimGo || 0; s.stroke = this.stroke || 0; s.deep = this.deep || 0;
    s.gun = this.gun; s.look = this.look || 0; if (!this.isPlayer) { s.leanF = this.leanF || 0; s.leanR = this.leanR || 0; }
    if (!this.isPlayer) { s.turn = dt > 0 ? (face - (this.yawWas ?? face)) / dt : 0; this.yawWas = face; }
    if (!this.alive || this.isPlayer || this.close) { // a body settles on the ground it falls on; this gives that ground's height, from the body's point of view
      const P = this.game.physics, p = this.pos;
      s.deadT = this.deadT;
      if (this.over) { s.ground = () => 0; s.groundW = () => p.y - 6; } else if (this.box && this.box.on) { s.ground = () => 0; s.groundW = () => p.y; } else { // (under his crate he leans with it: box.js)
      s.ground = (x, z) => lim(P.footAt(p.x + x * c + z * n, p.z - x * n + z * c, p.y + 0.7, 0.05) - p.y, -0.7, 0.7);
      s.groundW = (x, z) => P.footAt(x, z, p.y + 1.5, 0.05); } // the same, at a point in the world (where a dropped gun lands)
    }
    // Crawling, both his arms are for the ground: his gun is out of sight till he wants it (to aim, fire, reload, or getting up): character.js
    if (this.isPlayer || this.mate) { const T = this.game.time, busy = !this.prone || !this.alive || this.reloadT > 0 || s.reloading || s.use || s.throwing || s.knife > 0 || s.choke || (this.isPlayer ? this.adsT > 0.03 || this.ready > 0.3 || this.pull || this.flip || T < this.upTill || T - this.lastShot < 1.2 : this.aiming);
      if (busy) s.sling = false; else if (!s.sling && s.speed > 0.1 && m.flatK > 0.6) s.sling = true; if (this.isPlayer && this.heldObj && s.weapon === 'item' && !s.use) this.heldObj.visible = !s.sling; }
    // the walls within reach of him: neither his gun nor his hands go into them (character.js)
    s.walls = this.alive && s.mode === 'ground' && !s.riding && !this.prone && (this.isPlayer || this.close) && !this.unseen ? nearWalls(this) : null;
    // well off and out of the picture (and too far to throw a shadow into it: main.js unseen), a man need not be posed; he
    // is caught up with in one go as he comes back into it
    if (this.nodded) { m.head.quaternion.copy(this.nodRest); this.nodded = false; }
    if (this.unseen && this.alive) this.stale = true; else { // (a dying man falls whether or not anybody sees it: it is only done once, and he would be found dead on his feet)
      if (this.stale) { this.stale = false; this.poseT = 0; m.update(0.2, s); m.update(0.2, s); }
      // on a phone, limbs move at 60 a second close by; at half of it further off, at a third where he is twenty pixels tall or behind one's back, and in full through anything that magnifies: where he is stays smooth
      const c = this.game.camera.position, d2 = this.isPlayer ? 0 : (this.pos.x - c.x) ** 2 + (this.pos.z - c.z) ** 2, k = !PHONE || this.isPlayer || !this.alive || this.script && !this.bandit || this.grab || dt > 0.03 ? 1 : this.out ? 3 : d2 < 35 * 35 || this.game.player.ads || this.game.scope.active || this.game.camera.fov < 40 ? 1 : d2 < 90 * 90 ? 2 : 3;
      this.poseT = (this.poseT || 0) + dt; this.poseN = (this.poseN ?? Math.floor(Math.random() * 6)) + 1; if (this.poseN % k === 0) { m.update(this.poseT, s); this.poseT = 0; }
    }
    // his head thrown down or back, to flip his goggles (nods.js): on top of whatever pose he is in, as far as a neck goes; less with his cheek on the stock, and up when crawling
    if (this.nod && this.alive) {
      const q = m.head.quaternion, x = 2 * Math.asin(lim(q.x, -1, 1)), n = this.nod, room = n < 0 ? (0.85 + x) / 0.56 : (0.8 - x) / 0.42;
      (this.nodRest ||= new THREE.Quaternion()).copy(q); this.nodded = true; q.multiply(_nod.setFromAxisAngle(_ear, n * lim(room, 0.25, 1) * (1 - 0.5 * (s.ready || 0))));
    }
    if (!this.alive) {
      this.deadT += dt;
      const t0 = this.corpseTime ?? 4;
      if (this.deadT > t0) {
        m.root.position.y -= (this.deadT - t0) * 0.5;
        if (this.deadT > t0 + 2) m.root.visible = false;
      }
    }
  }
}
