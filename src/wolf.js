// The wolf: one grey wolf at a time, out on the island. Every 5 to 10 minutes on foot in the open one picks up the player's trail. It starts far
// off where he cannot see it, howls, comes in, trots round him in a ring that closes, and then goes for him: a growl, a rush, a leap, a bite; off
// again, round, and back. One hit is enough to be rid of it: it yelps and runs, whatever it was hit with, and once out of sight it is gone. Only
// more rounds into it as it runs kill it, and nothing is won by that. It keeps clear of the bases, of water, of gunfights and of anybody in a
// vehicle, and it gives nobody away: no guard takes any notice of it.
// Its body is dog.js with a wolf's skin (scripts/blender, tools: wolfall.sh), fetched when the first one is due; how it gets about is the dog's own way (k9.js).
import * as THREE from 'three';
import { DogModel, hasDog, loadDog } from './dog.js';
import { buzz } from './haptics.js';
import { K9 } from './k9.js';
import { angleWrap, clamp, damp } from './util.js';

const R = Math.random, rnd = (a, b) => a + R() * (b - a), any = (L) => L[(R() * L.length) | 0];
const SIZE = 1.24, EVERY = [300, 600], FAR = [75, 115], BITE = 20, HP = 3; // as against the dog: 78 cm at the shoulder; seconds between two; metres off where it starts; what a bite does; hits that kill it
const RUN = 10.2, _a = new THREE.Vector3(), _b = new THREE.Vector3();
const SEEN = ['Wolf. Put one in him and he\'ll run.', 'We\'ve got a wolf circling. Wound him, he\'ll back off.', 'Wolf! Don\'t let him get behind you. One hit and he\'s gone.'];

// (the dog's gaits are timed for the dog: a bigger animal takes longer strides at the same speed)
class WolfModel extends DogModel {
  constructor(scene) { super(scene, 'wolf'); this.size = SIZE; this.root.scale.setScalar(SIZE); this.sm = {}; }
  update(dt, s) {
    const at = this.root.position, q = Object.assign(this.sm, s); q.v = s.v / SIZE;
    if (s.ground) q.ground = this.gr || (this.gr = (x, z) => at.y + (this.floor(at.x + (x - at.x) * SIZE, at.z + (z - at.z) * SIZE) - at.y) / SIZE); this.floor = s.ground;
    super.update(dt, q);
  }
}

export class Wolf extends K9 {
  constructor(game) { super(game); this.radius = 0.3; this.height = 0.9; this.next = rnd(...EVERY); this.phase = 'none'; this.hp = HP; this.ang = 0; this.ring = 20; this.way = 1; this.told = 0; }
  get busy() { return this.phase === 'charge' || this.phase === 'off' || this.phase === 'flee'; } // (quick on its feet, and over what lies in its way)
  // its body and skin, when there is first a use for them
  ready() { return this.coming || (this.coming = loadDog(import.meta.env.BASE_URL, 'wolf').then(() => { if (hasDog('wolf') && !this.model) { this.model = new WolfModel(this.game.scene); this.model.root.visible = false; } return !!this.model; })); }

  // open ground a wolf would go to: dry land, outside the bases, nothing overhead or underfoot but the island itself
  wild(x, z, y, m = 12) { const W = this.game.world, h = W.heightAt(x, z); return h > 1.2 && (y === undefined || Math.abs(h - y) < 2.5) && !W.inWater(x, z, h) && !W.inBase(x, z, m); }
  fair(pl) { return pl.alive && !pl.riding && !pl.chute && !pl.swimming && !pl.under && !pl.climb && this.wild(pl.pos.x, pl.pos.z, pl.pos.y); }
  quiet(pl) { for (const b of this.game.bots) if (b.alive && b.state === 'combat' && b.pos.distanceTo(pl.pos) < 130) return false; return true; }

  // Far off and out of sight, on ground it can come from
  appear(pl, far = FAR) {
    const g = this.game, W = g.world, P = g.physics, back = Math.atan2(Math.sin(pl.yaw), Math.cos(pl.yaw));
    for (let i = 0; i < 24; i++) {
      const a = back + (R() - 0.5) * (i < 12 ? 2.4 : 6.2), d = rnd(...far), x = pl.pos.x + Math.sin(a) * d, z = pl.pos.z + Math.cos(a) * d; if (!this.wild(x, z, undefined, 20)) continue;
      const y = W.heightAt(x, z); if (Math.abs(W.heightAt(x + 1, z) - y) > 0.7 || Math.abs(W.heightAt(x, z + 1) - y) > 0.7 || P.blockedAt(x, z, y, 0.5) || g.mate.inView(_a.set(x, y, z))) continue;
      this.pos.set(x, y + 0.02, z); this.vel.set(0, 0, 0); this.speed = 0; this.yaw = Math.atan2(-(pl.pos.x - x), -(pl.pos.z - z)); this.onGround = true; this.fresh = true; this.jump = null; this.faceTo = null; this.turnT = 0; this.loose();
      this.hp = HP; this.on = true; this.hurt = this.dead = false; this.fallK = 0; this.bites = 0; this.charges = 0; this.life = 0; this.spoke = false; this.go('come'); this.ring = rnd(19, 24); this.howlT = rnd(0.3, 1.5); return true;
    }
    return false;
  }
  // the dev menu's button: one now, from nearer than usual; or the reason why not
  summon() {
    const g = this.game, pl = g.player; if (!pl.alive) return 'No wolf: you are down';
    if (pl.riding || pl.chute || pl.climb) return 'No wolf: get on foot first'; if (pl.swimming || pl.under) return 'No wolf: get on dry land first'; if (pl.box.on) return 'No wolf: come out of the crate first';
    if (!this.fair(pl)) return 'No wolf here: he keeps out of bases and off ships and rigs. Walk out into the wild and try again';
    if (this.on) this.vanish(); this.asked = 20; this.ready(); return 'Wolf on his way: he is coming in from out of sight';
  }
  go(phase) { this.phase = phase; this.t = 0; this.best = 1e9; this.bestT = 0; this.turnT = 0; this.nearest = 1e9; if (phase === 'circle') { const pl = this.game.player; this.ang = Math.atan2(this.pos.x - pl.pos.x, this.pos.z - pl.pos.z); this.round = this.charges ? rnd(4, 8) : rnd(9, 14); this.way = R() < 0.5 ? 1 : -1; this.snarl = 0; } }
  vanish() { this.on = false; this.phase = 'none'; this.next = rnd(...EVERY); this.jump = null; if (this.model) this.model.root.visible = false; }
  reset() { super.reset(); this.phase = 'none'; this.asked = 0; }

  update(dt) {
    if (!(dt > 0)) return; const g = this.game, pl = g.player;
    if (!this.on && this.asked > 0) {
      this.asked -= dt; if (this.model && this.fair(pl) && (this.appear(pl, [40, 60]) || this.appear(pl))) this.asked = 0; else if (this.asked <= 0) g.hud.toast('No wolf: no open ground for him near here. Try somewhere else', 3); return;
    }
    if (!this.on) {
      if (!this.fair(pl)) return; // (the time runs only while he is out there on foot)
      this.next -= dt; if (this.next < 40) this.ready(); if (this.next > 0) return;
      this.next = 3; if (this.model && !pl.box.on && !pl.finisher && !pl.hostage && this.quiet(pl)) this.appear(pl); return;
    }
    this.t += dt; this.life += dt; const s = this.s, d = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    s.sit = s.down = s.low = s.lunge = s.gape = 0; s.look[0] = s.look[1] = 0; s.mood = 'work'; this.faceTo = null;
    if (d > 260) { this.vanish(); return; } // (he was set down somewhere else)
    if (this.dead) this.lie(dt, d);
    else {
      if (this.phase !== 'flee' && this.phase !== 'leave' && !this.fair(pl)) { this.lost = (this.lost || 0) + dt; if (this.lost > 1.2) this.go('leave'); } else this.lost = 0;
      if (this.jump) { this.fly(dt); if (this.phase === 'charge') this.snap(pl, this.jump ? this.jump.t : 1); } else this[this.phase](dt, pl, d);
    }
    if (this.on && !this.dead && !pl.riding) { const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, q = Math.hypot(dx, dz); if (q < 0.72 && q > 0.01 && Math.abs(this.pos.y - pl.pos.y) < 1.2 && !this.game.physics.blockedAt(pl.pos.x + dx / q * 0.72, pl.pos.z + dz / q * 0.72, this.pos.y, 0.2)) { const k = Math.min(0.72 - q, 4 * dt) / q; this.pos.x += dx * k; this.pos.z += dz * k; } } // (two bodies, not one)
    if (this.on) this.draw(dt);
  }
  draw(dt) { super.draw(dt); if (this.fallK > 0) { const r = this.model.root, k = this.fallK * this.fallK * (3 - 2 * this.fallK); r.rotation.z = this.side2 * k * 1.5; r.position.y += 0.13 * k; } else this.model.root.rotation.z = 0; }

  // ---------------- what it is about ----------------
  come(dt, pl, d) {
    const g = this.game; if (this.howlT > 0 && (this.howlT -= dt) <= 0) g.audio.wolfHowl(_a.copy(this.pos).sub(pl.pos).multiplyScalar(0.35).add(pl.pos));
    this.toward(dt, pl.pos.x, pl.pos.z, d > 45 ? 6.5 : 3.6, true); this.watch(pl.pos.x, pl.pos.z); this.stuck(dt, d, pl); if (d < this.ring + 2) this.go('circle');
  }
  circle(dt, pl, d) {
    const g = this.game, s = this.s; if (!this.spoke && d < 45 && g.mate.inView(this.pos)) { this.spoke = true; if (g.mate.on && this.told++ < 3) g.hud.friend('REAPER 2', SEEN[this.told - 1], 3.2, 2); }
    // round him, nearer all the time; lower and slower as it closes
    const fast = Math.hypot(pl.vel.x, pl.vel.z); this.ring = Math.max(8.5, this.ring - dt * 0.85); this.ang += this.way * clamp(3.4 / Math.max(6, d), 0.1, 0.5) * dt; const a = Math.atan2(this.pos.x - pl.pos.x, this.pos.z - pl.pos.z); if (Math.abs(angleWrap(this.ang - a)) > 1) this.ang = a + this.way * 0.5;
    const b = this.ang + this.way * 0.35, near = this.ring < 12; this.toward(dt, pl.pos.x + Math.sin(b) * this.ring, pl.pos.z + Math.cos(b) * this.ring, clamp((near ? 2.4 : 3.3) + Math.max(0, d - this.ring - 2) * 0.5 + fast * 0.6, 2, 9), true);
    s.low = near ? 1 : 0; this.watch(pl.pos.x, pl.pos.z); const held = pl.finisher || pl.hostage || pl.box.on; if (this.t > 16 && this.speed < 0.4) this.way *= -1;
    if (this.t > this.round) {
      if (held) { if (this.t > this.round + 20) this.go('leave'); return; } // (under his crate there is nothing to be had; and with a man in his arms he is left alone)
      if (!this.snarl) { this.snarl = this.t; g.audio.wolfGrowl(this.pos); } s.mood = 'angry'; s.gape = 0.35; this.faceTo = Math.atan2(-(pl.pos.x - this.pos.x), -(pl.pos.z - this.pos.z)); this.speed = damp(this.speed, 0.6, 5, dt);
      if (this.t > this.snarl + 0.8) { if (d < 24 && this.clearWay(pl)) { this.charges++; this.go('charge'); } else { this.t = this.round - 2; this.snarl = 0; this.way *= -1; } }
    }
  }
  clearWay(pl) { return !!this.game.mate.walk(this.pos.x, this.pos.y, this.pos.z, pl.pos.x, pl.pos.z); }
  // Straight at him, led a little; what it cannot do is turn sharply at that speed: a step aside at the last moment and it goes past
  charge(dt, pl, d) {
    const s = this.s, g = this.game, k = clamp(d / RUN, 0, 0.5) * 0.7, x = pl.pos.x + pl.vel.x * k, z = pl.pos.z + pl.vel.z * k; s.mood = 'angry'; s.gape = d < 7 ? 0.8 : 0.3; this.watch(pl.pos.x, pl.pos.z);
    this.toward(dt, x, z, RUN, d < 9); this.speed = Math.max(this.speed, 3); this.nearest = Math.min(this.nearest, d);
    const off = Math.abs(angleWrap(Math.atan2(-(x - this.pos.x), -(z - this.pos.z)) - this.yaw));
    if (d < 3.9 && off < 0.5 && Math.abs(pl.pos.y - this.pos.y) < 1.5) {
      // (at where he will be if he goes on as he is, or nearly: what saves him is a sprint or a change of mind)
      const dur = clamp(d / 9.5, 0.24, 0.42), dx = pl.pos.x + pl.vel.x * dur * 0.7 - this.pos.x, dz = pl.pos.z + pl.vel.z * dur * 0.7 - this.pos.z, l = Math.hypot(dx, dz) || 1, r = Math.max(0.1, l - 0.8), tx = this.pos.x + dx / l * r, tz = this.pos.z + dz / l * r;
      this.jump = { t: 0, dur, from: this.pos.clone(), to: new THREE.Vector3(tx, g.physics.groundAt(tx, tz, Math.max(this.pos.y, pl.pos.y) + 0.6, 0.15), tz), up: 0.34 }; this.bitten = false; g.audio.wolfGrowl(this.pos); return;
    }
    if (this.nearest < 3 && d > this.nearest + 1.2 || this.t > 7) this.go('off');
  }
  // the jaws come together at the end of the leap: on him, if he is still there
  snap(pl, t) {
    const s = this.s, g = this.game; s.mood = 'angry'; s.gape = t < 0.8 ? 1 : 0; if (t < 0.86 || this.bitten) { if (!this.jump) this.go('off'); return; }
    this.bitten = true; const d = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    if (d < 1.35 && Math.abs(pl.pos.y - this.pos.y) < 1.5 && pl.alive) {
      this.bites++; pl.attackedAt = g.time; /* (an attack like any other: it wakes him by the fire, and brings his drone back) */ pl.takeRaw(BITE, 'wolf'); pl.shakeT = Math.max(pl.shakeT, 0.4); buzz([60, 30, 80], { kind: 'hit', pri: 2 }); g.audio.cloth(); if (!pl.god && !pl.spared) { _a.set((pl.pos.x + this.pos.x) / 2, pl.pos.y + 0.8, (pl.pos.z + this.pos.z) / 2); g.effects.burst(_a, null, 0x8a2a22, 6); }
    }
    if (!this.jump) this.go('off');
  }
  // past him and away to a distance, then round again
  off(dt, pl, d) {
    const a = this.t < 0.5 ? null : Math.atan2(this.pos.x - pl.pos.x, this.pos.z - pl.pos.z) + this.way * 0.5;
    if (!this.out || this.t < dt * 1.5) { // (round him, on the side it is already heading for, not through him)
      const to = Math.atan2(-(pl.pos.x - this.pos.x), -(pl.pos.z - this.pos.z)), by = angleWrap(this.yaw - to), y = Math.abs(by) < 1.35 ? to + (by < 0 ? -1.35 : 1.35) : this.yaw; this.out = [-Math.sin(y), -Math.cos(y)]; if (d < 2) this.yaw = angleWrap(this.yaw + clamp(angleWrap(y - this.yaw), -0.5, 0.5));
    } if (a !== null) this.out = [Math.sin(a), Math.cos(a)];
    this.toward(dt, this.pos.x + this.out[0] * 8, this.pos.z + this.out[1] * 8, 8, true);
    if (!pl.alive || this.charges > 6) { this.go('leave'); return; } if (d > 15 || this.t > 4) { this.ring = clamp(d, 12, 17); this.go('circle'); }
  }
  // it has had enough, or he is out of its reach: off at a trot, and gone when nobody is looking
  leave(dt, pl, d) { this.away2(dt, pl, d, 5.5); if (d > 42 && !this.game.mate.inView(this.pos) || d > 130 || this.t > 45) this.vanish(); }
  // hit: away from him as fast as it goes, favouring the leg, dripping
  flee(dt, pl, d) {
    this.away2(dt, pl, d, this.hp < HP - 1 ? 7.5 : RUN); this.s.low = 0.5; if ((this.dripT = (this.dripT || 0) - dt) <= 0 && d < 60) { this.dripT = 0.45; this.game.effects.burst(_a.set(this.pos.x, this.pos.y + 0.55, this.pos.z), null, 0x7a1f1a, 2); }
    if (d > 45 && !this.game.mate.inView(this.pos) || d > 130 || this.t > 30) this.vanish();
  }
  away2(dt, pl, d, v) {
    if ((this.wayT = (this.wayT || 0) - dt) <= 0) { // the clearest way that leads off from him
      this.wayT = 0.5; const a0 = Math.atan2(this.pos.x - pl.pos.x, this.pos.z - pl.pos.z); this.out = null;
      for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.8, -1.8]) { const x = this.pos.x + Math.sin(a0 + o) * 14, z = this.pos.z + Math.cos(a0 + o) * 14; if (this.wild(x, z, undefined, 2) && this.game.mate.walk(this.pos.x, this.pos.y, this.pos.z, x, z)) { this.out = [Math.sin(a0 + o), Math.cos(a0 + o)]; break; } } if (!this.out) this.out = [Math.sin(a0), Math.cos(a0)];
    }
    this.toward(dt, this.pos.x + this.out[0] * 12, this.pos.z + this.out[1] * 12, v, true);
  }
  // it cannot get to him: from somewhere else, while he is not looking, or not at all
  stuck(dt, d, pl) { if (d < this.best - 1) { this.best = d; this.bestT = this.t; } else if (this.t - this.bestT > 7) { if (!this.game.mate.inView(this.pos)) { this.vanish(); this.next = 5; } else this.go('leave'); } }

  // ---------------- shot at ---------------- (weapons.js; grenades: campaign.js)
  rayHit(o, dir, maxT) {
    if (!this.on || !this.model || !this.model.root.visible || this.dead) return null; let t = null; const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const [f, y, r] of [[0.30, 0.60, 0.25], [0.02, 0.62, 0.22], [-0.27, 0.62, 0.21], [0.62, 0.86, 0.17], [0.22, 0.28, 0.14], [-0.30, 0.28, 0.14]]) {
      _b.set(this.pos.x + fx * f, this.pos.y + y, this.pos.z + fz * f).sub(o); const q = _b.dot(dir); if (q < 0 || q > maxT + r) continue; const e = _b.lengthSq() - q * q; if (e > r * r) continue; const h = Math.max(0, q - Math.sqrt(r * r - e)); if (h <= maxT && (t === null || h < t)) t = h;
    }
    return t === null ? null : { t };
  }
  // The first hit never kills: it has had its lesson and runs.
  hit(at, n = 1) {
    if (!this.on || this.dead) return; const g = this.game; this.hp -= this.hurt ? n : 1; g.audio.wolfYelp(this.pos); if (at) g.effects.burst(at, null, 0x8a2a22, 8);
    if (this.hp <= 0) { this.dead = true; this.jump = null; this.fallK = 0.01; this.side2 = R() < 0.5 ? 1 : -1; this.s.air = -1; this.t = 0; return; }
    this.hurt = true; if (this.phase !== 'flee') this.go('flee'); this.wayT = 0; if (this.jump && this.jump.t > 0.1) this.bitten = true;
  }
  blast(p, radius) { if (!this.on || this.dead) return; const d = this.pos.distanceTo(p); if (d < radius * 0.35 && this.hurt) this.hit(null, HP); else if (d < radius) this.hit(null); else if (d < 45 && this.phase !== 'flee') this.go('leave'); } // (too loud for it, even when it does no harm)
  lie(dt, d) { const s = this.s; this.fallK = Math.min(1, this.fallK + dt / 0.55); this.speed = damp(this.speed, 0, 5, dt); this.step(dt); s.look[1] = -0.5; if (this.t > 20 && (d > 60 || !this.game.mate.inView(this.pos)) || this.t > 180) { this.fallK = 0; this.vanish(); } }
}
