// The other operator: Reaper Two. He follows the player, never ahead of him, and is no part of the enemy's world: he is in
// neither game.bots nor game.actors, so nobody sees, hears or shoots at him, and nothing he does is ever noticed.
//  - he covers the player's flank: some fifteen metres out to one side and about level with him, at the edge of the player's view, closer only where there is no room, now and
//    then dropping back to watch behind; he keeps to the side he is on and never crosses in front. Halted he stays put, however the player looks
//    about him, unless a raised gun swings his way; where that is no place to walk, he goes the way the player
//    went (a trail of points, with the walls climbed over and the ladders on the way)
//  - he takes the player's stance, but in his own time, and halted he covers another way
//  - an enemy marked through the sights is his: he holds on him until the player says so or fires, and that shot never misses
//  - once a fight is on he fights in it, with real rounds that can miss
import { inBerth, inTunnel } from './harbour.js';
import * as THREE from 'three';
import { Actor } from './actor.js';
import { Soldier } from './soldier.js';
import { Player, LADDER } from './player.js';
import { WEAPONS, fireWeapon, rounds } from './weapons.js';
import { placeRider, sit } from './vehicle.js';
import { seeThrough } from './physics.js';
import { angleWrap, clamp, damp, dampAngle } from './util.js';
import { Ambush } from './ambush.js';
import { HideBox } from './box.js';
import { buildNods, flipNods, poseNods } from './nods.js';
import { canDive, checkSwim, endSwim, moveDive, startDive, SWIM } from './swim.js';
const _splash = new THREE.Vector3();

export const MATE = 'REAPER 2';
const OUTFIT = {
  key: 'mate', military: true, noHeal: true, skin: '#9c6a4a', hair: '#17110d', beard: 0.3, mask: '#5a5944', gaiter: true, shell: '#6b6d56', shellCam: 0.3, scarf: ['#5f5c47', '#4f4d3b'],
  kit: { torso: '#7c795c', vest: '#6f7259', vc: 0.25, pouch: '#7b7a5e', poc: 0.35, pants: '#ddd6c2', web: '#45462f', strap: '#33342a', glove: '#262723', boot: '#4c4033', belt: '#2f3026', knee: '#3a3b2f' },
};
export const MATE_DIVER = { ...OUTFIT, key: 'matediver', mask: null, gaiter: false, dive: true, scarf: ['#26292b', '#1f2224'] }; // under water (body.js, scuba)
const GUN = 'ar'; // the MK18, as the player's
const BACK = -2.4, WIDE = 14.7, CAM = 3.1; // where he walks: metres behind the player's shoulder (less than nothing: a little ahead, or this far out he would never be seen), and out to the side; how far behind him the player's own eye is (he is seen at the edge of that: see out)
const NEAR = 130; // how far off he joins a fight
const FREE = 8; // seconds he may go on shooting after the player was last shot at
const RUN = 7.7, APART = 1.0; // (rad: the least there is between the way he faces and the way the player does)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const _e = new THREE.Vector3(), _q = new THREE.Quaternion(), ROOF = { near: 5, far: 120 }; // metres: what he takes on from the roof of the 4x4
const _off = new THREE.Matrix4(), _m = new THREE.Matrix4();
const R = Math.random, rnd = (a, b) => a + R() * (b - a), any = (L) => L[(R() * L.length) | 0];

// which way it is from the player to p, as his compass has it: whichever way either of them is facing
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const bearing = (p, from) => WAYS[(Math.round(Math.atan2(p.x - from.x, -(p.z - from.z)) / (Math.PI / 4)) + 8) % 8];

export class Mate extends Actor {
  constructor(game) {
    super(game, { name: MATE, outfit: OUTFIT });
    this.mate = true; this.suppressed = true; this.close = true; // (close: his feet find the ground, his gun keeps out of walls)
    this.weapon = { kind: 'weapon', id: GUN, rarity: 0, mag: WEAPONS[GUN].mag };
    this.R = { health: 100, run: RUN }; this.rng = R; this.prof = { react: 1 };
    this.nods = buildNods(); this.model.head.add(this.nods); this.nodT = 0;
    this.group = { members: [] }; this.point = new THREE.Vector3(); this.visible = false; // (findCover's idea of an enemy)
    this.seed = R() * 100; this.stride = 1; this.yawV = 0; this.look = this.leanF = this.leanR = 0;
    this.marks = []; this.trail = []; this.on = false; this.box = new HideBox(game, this); // (a crate of his own, on whenever the player's is)
    this.lastPos = new THREE.Vector3(); this.reset();
    this.setHeld('rifle', this.weapon); // (made now, so that it is on the graphics card before it is wanted)
  }
  reset() {
    this.box.off(true); this.boxAfter = -9; this.offT = 0;
    this.amb = null; this.suppressed = true;
    this.vel.set(0, 0, 0); this.trail.length = 0; this.climb = this.vault = null; this.cover = null; this.foe = this.alert = null; this.marks.length = 0;
    this.go = null; this.face = null; this.state = 'search'; this.wantCrouch = false; this.prone = this.crouch = false; this.stance = this.stanceWant = 0; this.stanceAt = 0;
    this.side = -1; this.slotT = 0; this.jit = [0, 0]; this.fy = this.game.player.yaw; this.still = 0; this.planT = 0; this.plan = null; this.stuckT = 0; this.jam = 0; this.detourT = 0; this.stepT = 0; this.jams = 0;
    this.welcome = false; this.goneT = 0; this.anchor = null; this.form = false; this.watch = null; this.watchT = 0; this.reloadT = 0; this.fireCd = 0; this.aimT = 0; this.foeT = 0; this.coverT = 0; this.shotAt = -9; this.fought = 0; this.seat = null; this.path = null; this.repathT = 0;
  }
  get calm() { return false; }
  get armed() { return true; }
  takeDamage() { return { shield: false, killed: false }; } // nothing in the game is aimed at him
  rayHit() { return null; }

  // ---------------- marking ----------------
  // The enemy the player asks for, one at a time. He takes aim at him and holds there until he is told, or the player fires.
  mark(b) {
    const g = this.game;
    if (!b || !b.alive || this.amb) return false;
    if (b.wanted) { g.hud.toast('He is wanted alive', 1.8); return true; }
    this.marks = [{ b, due: 0, fired: false }];
    g.recon.mark(b); g.audio.click(); this.say(any(['On him. Your call.', 'I have him. Holding.', 'Got him. Send it when you\'re ready.', 'He\'s mine. Say when.']), true);
    return true;
  }
  get held() { const m = this.marks[0]; return m && !m.fired && m.b.alive ? m : null; } // a man marked and waiting
  // The word is given: the round is on its way at once.
  execute() { const m = this.held; if (m && this.box.on) { this.box.off(); this.boxAfter = this.game.time + 1.4; } if (m && !m.due) m.due = this.game.time + Math.min(0.12, m.b.pos.distanceTo(this.pos) / WEAPONS[GUN].mv); return !!m; }
  clearMark() { if (this.held && !this.held.due) { this.marks.length = 0; this.game.audio.click(); this.say('Copy. Coming off him.', true); } }
  // Sent off by himself to a place seen from the drone, to wait there for the word (ambush.js); and back again.
  ambush(p) {
    if (!p || !this.on || this.amb) return false; const pl = this.game.player;
    if (this.seat) { if (this.seat.heli && !this.seat.landed) return false; const b = this.seat; this.seat = null; const s = this.animState; s.riding = false; s.seat = null; this.model.body.rotation.set(0, 0, 0); this.pos.copy(b.pos); this.warp(); }
    endSwim(this); this.marks.length = 0; this.foe = this.alert = this.cover = this.plan = this.watch = null; this.path = null; this.welcome = false; this.prone = this.wantCrouch = false; this.jam = 0; this.detourT = 0;
    this.amb = new Ambush(this, p); this.game.audio.click(); this.say(any(['Copy. Moving to that position.', 'Moving. I\'ll call when I\'m set.', 'Roger. Stay off the net until I call.']), true); return true;
  }
  regroup(line) {
    if (!this.amb) return; this.amb = null; this.suppressed = true; this.foe = this.alert = this.cover = this.plan = this.watch = null; this.path = null; this.trail.length = 0; this.anchor = null; this.form = true; this.moving = false; this.jam = 0; this.fought = 0; this.burst = 0; this.wantCrouch = false; this.game.player.firedOn = -99;
    if (line) this.say(line, true);
  }
  decoy(b) { return this.amb && this.amb.seenBy(b) ? this : null; }
  say(line, force = false, warn = false) {
    const g = this.game; if (!force && g.time - (this.saidAt ?? -99) < 7) return;
    this.saidAt = g.time; g.hud.friend(MATE, line, warn ? 1.6 : 2.3, warn ? 3 : force ? 1 : 0);
  }
  updateMarks() {
    const g = this.game, def = WEAPONS[GUN];
    for (const m of this.marks) {
      if (!m.b.alive) { m.done = true; continue; }
      if (!m.due) continue;
      m.b.eye(_b); this.muzzle(_a); const d = _a.distanceTo(_b);
      if (!m.fired) {
        m.fired = true; this.recoil = 0.1; this.shotAt = g.time; m.from = _a.clone();
        g.audio.shot(_a, false, GUN, true, true);
        // seen as a streak from his muzzle, where there is nothing in between
        _d.copy(_b).sub(_a).divideScalar(d || 1);
        if (!g.physics.raycast(_a, _d, d - 0.4, seeThrough)) rounds.push({ ghost: true, shooter: this, pos: _a.clone(), dir: _d.clone(), left: d, v: def.mv });
      }
      if (m.fired && g.time >= m.due) { this.drop(m.b, m.from); m.done = true; }
    }
    if (this.marks.some((m) => m.done)) this.marks = this.marks.filter((m) => !m.done);
  }
  // One round through the head, whatever he wears and whatever he is doing.
  drop(b, from) {
    const g = this.game, at = b.eye(new THREE.Vector3()); at.y += 0.06;
    b.shield = 0; b.limbHit = false; b.hitAt = at; b.health = Math.min(b.health, 1);
    b.takeDamage(9999, this, true, from); b.hitAt = null;
    if (b.alive) b.die(this, 'gun');
    if (at.distanceToSquared(g.camera.position) < 250 * 250) g.effects.burst(at, null, 0xa33a30, 9);
    g.recon.marks.delete(b);
    this.say(any(['Target down.', 'He\'s down.', 'Good hit. He\'s down.', 'Dropped him. Move when you like.']), true);
  }

  // ---------------- brain ----------------
  update(dt) {
    const g = this.game, pl = g.player;
    if (this.onRope(dt)) return;
    const want = pl.alive && (!pl.chute || pl.chute === 'rope' || !!this.amb);
    if (!want) { this.box.off(true); this.amb = null; if (this.on) { this.on = false; this.seen = null; this.model.root.visible = false; this.marks.length = 0; } return; }
    if (!this.on) { this.on = true; pl.firedOn = -99; this.reset(); this.warp(); }
    if (this.seen && this.seen.distanceTo(pl.pos) > 14 && !pl.riding && !this.amb) { pl.firedOn = -99; this.reset(); this.warp(); } // the player was set down somewhere else
    (this.seen || (this.seen = new THREE.Vector3())).copy(pl.pos);
    this.fireCd -= dt; this.repathT -= dt; this.slotT -= dt; if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) this.weapon.mag = WEAPONS[GUN].mag;
    this.updateMarks(); this.crate(dt, pl);
    if (!this.amb && this.ride(dt)) { endSwim(this); return; }
    if (this.amb) this.trail.length = 0; else this.leaveTrail(pl);
    this.go = null; this.face = null; this.aiming = false; this.state = 'search';
    if (this.vault || this.climb) endSwim(this);
    if (this.vault) { if (this.vault.t + dt / this.vault.dur >= 1) this.vault.hush = true; this.updateVault(dt); if (!this.vault) this.lastPos.copy(this.pos); }
    else if (this.climb) this.updateClimb(dt);
    else if (this.amb) { this.amb.think(dt); if (!this.vault && !this.climb) this.step(dt); }
    else if (this.diver(dt, pl)) { /* down there with the player */ }
    else {
      this.takeStance(pl);
      const boxed = this.box.on; if (boxed) this.foe = this.alert = null; const fight = !boxed && this.pickFoe(dt, pl), m = fight && !(this.marks[0] && this.marks[0].due) ? null : this.marks[0]; // (a fight does not wait for a man who is only marked)
      if (m) this.aimAt(m.b.eye(_b)); else if (fight) this.fight(dt, pl); else { this.foe = null; this.cover = null; }
      this.follow(dt, pl, !!m || fight);
      if (!boxed && this.fought > 0 && g.time - this.fought > 6) { this.fought = 0; this.say(any(['Clear. Check your mags.', 'All clear. On you.', 'No movement. You good?', 'Clear. Your lead.'])); }
      if (!this.vault && !this.climb) this.step(dt);
    }
    this.pose(dt);
  }

  // The player goes under his crate, and so does he, at the same moment; and comes out of it when the player does. Whatever takes his hands or his feet off the
  // ground (a wall to climb, water, a seat, a round to fire on the player's word) rids him of it, and it is back on as soon as that is done.
  crate(dt, pl) {
    const B = this.box, g = this.game; this.offT = this.onGround ? 0 : this.offT + dt;
    const able = !this.amb && !this.seat && !pl.riding && !this.climb && !this.vault && !this.swimming && !this.under && !this.diving && this.offT < 0.35 && g.time >= this.boxAfter && !B.wet();
    if (B.on && !able) { B.off(); return; }
    const want = able && pl.box.on; if (want === B.on || want && (!this.onGround || g.physics.blockedAt(this.pos.x, this.pos.z, this.pos.y, 0.36, true))) return;
    if (want) { this.prone = false; this.reloadT = 0; this.weapon.mag = WEAPONS[GUN].mag; B.wear(); } else B.off();
  }

  // Where the player dives he dives, a moment later: alongside, a few strides off and close enough to be seen through the
  // water, at the player's depth; and comes up when he does.
  diver(dt, pl) {
    const g = this.game;
    if (!this.diving) {
      if (!pl.diving || !canDive(this)) { this.diveT = rnd(0.35, 0.9); return false; }
      if ((this.diveT -= dt) > 0) return false;
      startDive(this); this.fy = pl.yaw;
    }
    checkSwim(this, g.world, g.physics);
    this.crouch = this.prone = this.wantCrouch = false; this.foe = this.cover = this.plan = this.watch = null; this.trail.length = 0; this.anchor = null; this.look = damp(this.look, 0, 5, dt); this.leanF = this.leanR = this.yawV = 0; this.lastPos.copy(this.pos);
    this.fy = dampAngle(this.fy, pl.yaw, 1.4, dt);
    const fx = -Math.sin(this.fy), fz = -Math.cos(this.fy), dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, side = dx * -fz + dz * fx; if (Math.abs(side) > 1.2) this.side = Math.sign(side);
    const crumb = this.crumb(pl, dt), w = 3.7 * this.side, to = crumb ? _a.copy(crumb).sub(this.pos) : _a.set(pl.pos.x + fx * 0.9 - fz * w, pl.diving ? pl.pos.y + 0.35 : this.level, pl.pos.z + fz * 0.9 + fx * w).sub(this.pos), near = to.length(), d = crumb ? Math.max(0, this.crumbs.length * 0.8 - 2.6) : near, ps = pl.vel.length();
    // as fast as the player and a little more for every metre he is behind; in his place he hangs there
    this.moving = d > (this.moving ? 0.5 : 1.5) || (ps > 0.8 && !crumb); const hard = pl.sprinting || d > 6, want = this.moving ? Math.min(SWIM.hard * 1.7, ps + Math.max(0, d - 0.4) * 0.9) : 0;
    to.multiplyScalar(near > 0.05 ? want / near : 0); if (d < 1.5 && !crumb) to.lerp(_b.copy(pl.vel), 0.6); to.divideScalar(hard ? SWIM.hard : SWIM.easy);
    const gap = Math.hypot(dx, this.pos.y - pl.pos.y, dz); if (gap < 1.7 && gap > 0.01) { to.x += dx / gap * (1.7 - gap); to.z += dz / gap * (1.7 - gap); } // (not through him)
    moveDive(this, dt, g.world, g.physics, to, hard, false, !pl.diving);
    const hs = Math.hypot(this.vel.x, this.vel.z); this.yaw = dampAngle(this.yaw, hs > 0.6 ? Math.atan2(-this.vel.x, -this.vel.z) : pl.yaw, hs > 0.6 ? 3 : 1.5, dt); this.pitchWant = this.tilt;
    return true;
  }

  // In the tunnel under the harbour, and until he is out of it, he swims where the player swam.
  crumb(pl, dt) {
    const B = this.game.world.berth, N = this.game.world.lab, L = this.crumbs || (this.crumbs = []), tight = (p) => !!N && N.tight(p); if (!((B && B.near) || (N && N.close(pl.pos))) || !pl.diving) { L.length = 0; return null; }
    const last = L[L.length - 1]; if (!last || last.distanceTo(pl.pos) > 0.8) L.push(pl.pos.clone());
    if (!inTunnel(pl.pos, 1.5) && !inTunnel(this.pos, 1.5) && inBerth(pl.pos) === inBerth(this.pos) && !tight(pl.pos) && !tight(this.pos)) { // (and through the doors of the hall after him, not into its walls)
      while (L.length > 6) L.shift(); return null; }
    while (L.length > 1 && L[0].distanceTo(this.pos) < 1.1) { L.shift(); this.lostT = 0; }
    if (L[0].distanceTo(this.pos) > 1.1 && L.length > 5 && (this.lostT = (this.lostT || 0) + dt) > 6) { this.lostT = 0; this.pos.copy(L[0]); this.vel.set(0, 0, 0); } // (stuck: he is a few strokes behind, out of sight)
    return L[0];
  }

  // ---- stance ----
  // 0 standing, 1 crouched, 2 prone: the player's, after a moment of his own, and never quite every time
  takeStance(pl) {
    const t = this.game.time, s = pl.prone ? 2 : pl.crouch ? 1 : 0, sp = Math.hypot(pl.vel.x, pl.vel.z);
    if (s !== this.stanceWant) { this.stanceWant = s; this.stanceAt = t + (s === 2 ? rnd(0.45, 1.15) : s === 1 ? rnd(0.2, 0.7) : rnd(0.35, 1.0)); this.kneelAt = t + rnd(3.5, 7); }
    if (sp > 0.6 || this.moving || this.kneelAt === undefined) this.kneelAt = t + rnd(3, 6.5);
    if (t >= this.stanceAt) this.stance = this.stanceWant;
    const d = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    let now = this.stance; if (now === 0 && t > this.kneelAt) now = 1; // halted for a while with the player on his feet, he takes a knee
    if (now === 2 && (d > 28 || this.foe)) now = 1; // left behind, or needed: up off his belly to close up
    if (now === 1 && d > 35) now = 0; if (this.box.on) now = 1;
    if ((now === 2) !== this.prone) { this.prone = now === 2; this.flatT = this.prone ? 0.8 : 0.65; }
    this.wantCrouch = now >= 1;
  }

  // ---- where to be ----
  leaveTrail(pl) {
    const T = this.trail, L = T[T.length - 1], p = pl.pos;
    if (pl.climb && !this.plClimb) T.push({ x: p.x, y: p.y, z: p.z, ladder: pl.climb.l });
    else if (pl.vault && !this.plVault && !this.plClimb) T.push({ x: p.x, y: p.y, z: p.z, vault: pl.vault });
    else if (!pl.climb && !pl.vault && pl.onGround && (!L || L.vault || L.ladder || Math.hypot(p.x - L.x, p.z - L.z) > 0.6)) T.push({ x: p.x, y: p.y, z: p.z });
    this.plClimb = !!pl.climb; this.plVault = !!pl.vault;
    if (T.length > 160) T.shift();
  }
  // Can he simply walk from one place to another? Nothing to go round, no drop, no step too high.
  // (trees: those along the way do not count, he steps round them)
  walk(ax, ay, az, bx, bz, by, trees = false) {
    const P = this.game.physics, W = this.game.world, d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.45); let y = ay;
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, g0 = P.groundAt(x, z, y + 0.55, 0.24), wl = W.waterLevel(x, z, y), q = wl - g0 > 1 ? wl - 0.5 : g0; // (over his depth he is on the surface)
      const c = P.blockedAt(x, z, q, 0.42, true);
      if (q < y - (W.cut(x, z) ? 1.2 : 0.7) || (c && !(trees && c.kind === 'tree' && i < n)) || (W.inWater(x, z, q) && !this.game.player.wasWet)) return false;
      y = q;
    }
    return by === undefined || Math.abs(y - by) < 0.9;
  }
  // The place he should be in now: behind the player and to the side, wherever there is room for it.
  // How far out to the side that is: as far from the middle of the picture on the side the camera stands to as on the other.
  out(pl, s) { return WIDE + 0.45 * s * (pl.sideCur ?? 1); }
  slot(pl, fight) {
    const f = this.fy, fx = -Math.sin(f), fz = -Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f);
    const cur = (this.pos.x - pl.pos.x) * rx + (this.pos.z - pl.pos.z) * rz; if (Math.abs(cur) > 0.7) this.side = Math.sign(cur); // the side he is on already: he does not walk across
    const rear = this.rear && !fight, back = (rear ? 12 : fight ? -0.6 : BACK) + this.jit[0], side = (fight ? 14.5 : rear ? 8 : 0) + this.jit[1], lead = this.moving ? 0.75 : 0;
    const px = pl.pos.x + pl.vel.x * lead, pz = pl.pos.z + pl.vel.z * lead;
    // out on his flank; closer in where it is tight; then behind; and only then the other side
    for (const [s, k, b] of [[this.side, 1, 0], [this.side, 0.8, 2], [this.side, 0.6, 7], [-this.side, 1, 2.4], [this.side, 0.35, 14], [-this.side, 0.6, 8], [this.side, 0.4, 7], [-this.side, 0.35, 9], [this.side, 0.1, 11]]) {
      const w = (side > 1.5 ? side : this.out(pl, s) + side) * k, x = px - fx * (back + b) + rx * w * s, z = pz - fz * (back + b) + rz * w * s;
      if (!this.walk(pl.pos.x, pl.pos.y, pl.pos.z, x, z, undefined, true)) continue;
      this.side = s;
      return { x, z };
    }
    return null;
  }
  follow(dt, pl, busy) {
    const ps = Math.hypot(pl.vel.x, pl.vel.z), dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, d = Math.hypot(dx, dz);
    // Looking round is free: he only re-forms when the player walks off, and only gives way to a gun that is up.
    const armed = pl.adsT > 0.3 || this.game.time - pl.lastShot < 1.5, on = ps > 0.6; this.still = ps < 0.5 ? this.still + dt : 0;
    if (!this.anchor) this.anchor = pl.pos.clone();
    if (on && Math.hypot(pl.pos.x - this.anchor.x, pl.pos.z - this.anchor.z) > (ps > 3 ? 0.4 : 2.2) || d > 23) this.form = true;
    if (!on && !this.form) this.anchor.copy(pl.pos);
    // Walked up to, he stays where he is and lets the player come: for as long as he is on the screen, unless a fight breaks
    // out or a gun comes up. Once he has been out of the picture a moment he goes back out to his place, whether the
    // player is moving or not.
    const cam0 = this.game.camera; _b.set(this.pos.x, this.pos.y + 1.1, this.pos.z).project(cam0); const framed = _b.z < 1 && Math.abs(_b.x) < 1.03 && Math.abs(_b.y) < 1.4 && (dx * -Math.sin(pl.yaw) + dz * -Math.cos(pl.yaw)) > -0.15 * d; // (nor is he looked at by a player with his back to him, close as the camera has him)
    const toward = on && d > 0.1 && (pl.vel.x * dx + pl.vel.z * dz) / (ps * d) > (d > 8 ? 0.94 : 0.75);
    if (busy) this.welcome = false;
    else if (!this.welcome) { if (framed && !pl.climb && !pl.vault && Math.abs(this.pos.y - pl.pos.y) < 6 && toward && d < 45) { this.welcome = true; this.goneT = 0; } }
    else {
      this.goneT = framed ? 0 : this.goneT + dt;
      const left = on && d > 9 && (pl.vel.x * dx + pl.vel.z * dz) / (ps * d) < -0.2; // walking off, even if backwards
      if (this.goneT > 1.4 || left) { this.welcome = false; this.form = true; this.stroll = !on; this.fy = pl.yaw; this.rear = false; }
    }
    if (this.welcome) { this.form = false; this.anchor.copy(pl.pos); this.cover = null; }
    // behind the way he is going; but backing off with the gun up, behind the gun
    const way = armed || busy ? pl.yaw : Math.atan2(-pl.vel.x, -pl.vel.z);
    // The formation faces the way the player looks (it is his view he keeps to the edge of), unless he is what is being looked at.
    const cam = this.game.camera; cam.getWorldDirection(_c); _d.set(this.pos.x - cam.position.x, 0, this.pos.z - cam.position.z); const eyed = (_c.x * _d.x + _c.z * _d.z) / ((Math.hypot(_c.x, _c.z) * _d.length()) || 1) > 0.88;
    this.eyedT = eyed ? 0 : (this.eyedT || 0) + dt; this.heldT = Math.abs(angleWrap(pl.yaw - (this.yawAt ?? pl.yaw))) < 0.5 ? (this.heldT || 0) + dt : 0; if (!this.heldT) this.yawAt = pl.yaw;
    this.aheadT = on && eyed ? (this.aheadT || 0) + dt : 0; // (looked at in passing he stays as he is; walked towards, he makes room)
    if (on && !(eyed && d < 24 && this.aheadT < 1)) this.fy = dampAngle(this.fy, busy ? way : pl.yaw, 1.6, dt);
    if (this.slotT <= 0) { this.slotT = rnd(7, 14); this.jit = [rnd(-0.3, 0.45), rnd(-0.3, 0.35)]; this.rear = R() < 0.12; } // (now and then he drops back and covers behind)
    // The player has stopped and settled on another way to look: he comes round to the flank again, in his own time, and
    // never while he is being looked at.
    if (!on && !this.form && !busy && !armed && this.still > 3 && this.heldT > 3 && this.eyedT > 2.5 && Math.abs(angleWrap(pl.yaw - this.fy)) > 0.6 && (this.settleT = (this.settleT || 0) - dt) <= 0) { this.settleT = 6; this.fy = pl.yaw; this.rear = false; this.form = true; this.stroll = true; }
    if (on || busy || !this.form) this.stroll = false;
    // in front of the barrel, or about to be walked into: a step to the nearer side, no more
    // (the player on the move with him standing in the picture: he clears it just the same)
    const vx = -Math.sin(pl.yaw), vz = -Math.cos(pl.yaw), av = dx * vx + dz * vz, block = !armed && on && av > 0.1 && av < 22 && Math.abs(dx * -vz + dz * vx) < 1.2 + av * 0.3;
    const look = armed || block ? pl.yaw : way, fx = -Math.sin(look), fz = -Math.cos(look), al = dx * fx + dz * fz, across = dx * -fz + dz * fx;
    const caught = Math.abs(this.pos.y - pl.pos.y) < 2.2 && (armed ? al > -0.2 && al < 40 && Math.abs(across) < Math.min(2.6, 1.1 + al * 0.14) : this.welcome ? false : block || (on && al > 0 && al < 4.5 && Math.abs(across) < 0.95));
    const H = this.game.world, { x: hx, z: hz } = this.pos, steep = this.steep = H.cut(hx, hz) && Math.hypot(H.heightAt(hx + 0.5, hz) - H.heightAt(hx - 0.5, hz), H.heightAt(hx, hz + 0.5) - H.heightAt(hx, hz - 0.5)) > 0.9; // (up or down a face of the mine: slowly, as the player)
    const cap = this.box.on ? (d > 20 ? 4.6 : 3.7) : this.prone ? 1.25 : steep ? 1.5 : this.wantCrouch ? 3.1 : RUN + (d > 23 ? 1.6 : 0); // (a burst to make up ground)
    let to = null, speed = 0, left = 0;
    if ((this.planT -= dt) <= 0) {
      this.planT = 0.2; this.plan = null;
      if (caught) {
        const s0 = across >= 0 ? 1 : -1, w = armed ? Math.min(3.2, 1.6 + Math.max(0, al) * 0.16) : 1.4;
        for (const s of [s0, -s0]) {
          const x = pl.pos.x + fx * al - fz * w * s, z = pl.pos.z + fz * al + fx * w * s;
          if (this.walk(this.pos.x, this.pos.y, this.pos.z, x, z)) { this.side = s; this.plan = { x, z, hurry: true }; break; }
        }
        if (!this.plan && !this.welcome) this.form = true; // no room beside the line: behind him, then
      }
      if (!this.plan && d < (this.welcome ? 0.7 : 1) && Math.abs(this.pos.y - pl.pos.y) < 1.2) { // on top of one another (the platform of a tower): whatever room there is, behind him first
        for (const r of [1.5, 1.1]) for (const o of [2.4, -2.4, Math.PI, 1.6, -1.6]) { if (this.plan) break; const a = pl.yaw + o, x = pl.pos.x - Math.sin(a) * r, z = pl.pos.z - Math.cos(a) * r; if (this.walk(pl.pos.x, pl.pos.y, pl.pos.z, x, z)) this.plan = { x, z, hurry: true }; }
      }
      if (!this.plan && (this.form || (this.cover && busy))) {
        // (a storey apart, in a building or below ground: a place beside him has to be on his floor, not under or over it; and no cover here is worth staying for)
        const T = this.trail, H = this.game.world, apart = Math.abs(this.pos.y - pl.pos.y) > 2 && [this.pos, pl.pos].some((v) => Math.abs(v.y - H.heightAt(v.x, v.z)) > 1.5); if (apart) this.cover = null;
        const q = this.cover && busy ? this.cover : this.slot(pl, busy);
        if (q && this.walk(this.pos.x, this.pos.y, this.pos.z, q.x, q.z, apart ? pl.pos.y : undefined, true)) {
          this.plan = { x: q.x, z: q.z };
          // the trail is only needed from here on
          if (Math.abs(this.pos.y - pl.pos.y) < 1 && this.walk(this.pos.x, this.pos.y, this.pos.z, pl.pos.x, pl.pos.z, pl.pos.y)) T.splice(0, Math.max(0, T.length - 1));
        } else this.plan = { trail: true };
      }
    }
    const plan = this.plan;
    if (plan && plan.trail) to = this.alongTrail(pl, d); else if (plan) to = plan;
    if (to && !this.climb && !this.vault) {
      left = Math.hypot(to.x - this.pos.x, to.z - this.pos.z);
      const start = to.hurry || to.trail ? 0.3 : this.moving ? 0.35 : ps > 0.8 ? 0.7 : 1.5;
      if (left > start) {
        speed = to.hurry ? (armed ? 3.2 : 3.6) : to.trail ? Math.max(ps, 2.2) + clamp(d - 11, 0, 5) : ps + clamp((left - 0.4) * 1.7, 0.4, 5);
        if (this.stroll) speed = Math.min(speed, 1.5);
        speed = Math.min(speed, cap); if (this.flatT > 0) speed = 0;
        // he does not start on the same step as the player
        if (!this.moving && !to.hurry) { this.leadT = (this.leadT ?? (ps > 4 ? rnd(0.05, 0.18) : rnd(0.12, 0.4))) - dt; if (this.leadT > 0) speed = 0; }
        if (speed) this.go = { x: to.x, z: to.z, speed, direct: true, near: true, keep: busy && speed < 4.5 };
      }
    }
    if (this.flatT > 0) this.flatT -= dt;
    if (this.go) { this.moving = true; this.leadT = undefined; this.watch = null; if (speed > 3.6 || busy) this.state = 'combat'; } else if (left < 0.6 || !to) this.moving = false;
    // in his place once he has got there with the player in plain reach, not on the far side of a wall
    if (!on && this.form && this.plan && !this.go && !(this.flatT > 0) && !(this.leadT > 0) && d < 26 && this.walk(this.pos.x, this.pos.y, this.pos.z, pl.pos.x, pl.pos.z, pl.pos.y, true)) this.form = false;
    // where he looks: at what he is shooting at; otherwise never where the player looks, but over a sector of his own
    if (busy) this.face = this.aimYaw;
    else if (!this.go) {
      {
        if (pl.adsT > 0.5 && this.still > 0.25) this.aiming = true; // the player's gun is up: so is his, the other way
        // (the player has turned to look the same way: after a moment he takes another)
        this.sameT = !this.met && this.watch !== null && Math.abs(angleWrap(this.watch - pl.yaw)) < APART - 0.1 ? (this.sameT || 0) + dt : 0;
        if (this.watch === null || (this.watchT -= dt) <= 0 || this.sameT > 0.5) { this.sameT = 0; this.watch = this.sector(); }
        // looked at for a moment from close by, he looks back, then returns to his sector
        const cam = this.game.camera; cam.getWorldDirection(_c); _d.set(this.pos.x, this.pos.y + 1.2, this.pos.z).sub(cam.position); const seen = d < 24 && _c.dot(_d) / (_d.length() || 1) > 0.95;
        this.gaze = seen ? (this.gaze || 0) + dt : 0;
        if (this.gaze > 0.8 && !this.met) { this.met = true; this.watch = Math.atan2(dx, dz); this.watchT = rnd(2.2, 3.6); } else if (!seen) this.met = false;
        this.face = this.watch; this.pitchWant = 0;
      }
    } else { // on the move his boots go with the player, his eyes over his own side, and now and then behind
      this.pitchWant = 0; const t = this.game.time * 0.55 + this.seed; this.scan = -this.side * clamp(0.95 + Math.sin(t) * 0.3 + (Math.sin(t * 0.37) > 0.75 ? 0.35 : 0), 0.82, 1.3);
    }
    this.unstick(dt, d, pl);
  }
  // Halted: the side he is on, then further round behind, by turns; never into a wall.
  // Always well away from where the player is looking: two men, two sectors.
  sector() {
    this.watchT = rnd(4, 9); const py = this.game.player.yaw; let best = py - this.side * 1.6, bk = -1; const y = this.pos.y + 1.2;
    for (let i = 0; i < 6; i++) {
      const a = py - this.side * (R() < 0.6 ? rnd(APART, 1.9) : rnd(1.9, 3.3)), h = this.game.physics.raycast(_a.set(this.pos.x, y, this.pos.z), _b.set(-Math.sin(a), 0, -Math.cos(a)), 14), k = (h ? h.t : 14) + R() * 5;
      if (k > bk) { bk = k; best = a; }
    }
    return best;
  }
  // The way the player went, point by point, over what he climbed over.
  alongTrail(pl, d) {
    const T = this.trail; if (!T.length) return d > 3 ? { x: pl.pos.x, z: pl.pos.z, trail: true } : null;
    let far = 0; // the furthest point he can walk straight to, short of anything to climb
    for (let i = 0; i < Math.min(T.length, 12); i++) { if (i && Math.abs(T[i].y - this.pos.y) < 2.5 && this.walk(this.pos.x, this.pos.y, this.pos.z, T[i].x, T[i].z, T[i].y)) far = i; if (T[i].vault || T[i].ladder) break; }
    if (far) T.splice(0, far);
    const c = T[0], q = Math.hypot(c.x - this.pos.x, c.z - this.pos.z);
    if (c.ladder || c.vault) {
      if (q < 0.75 && Math.abs(c.y - this.pos.y) < 1.2) {
        const n = T[1]; if (!n) return null; // nothing after it yet: the player is still on it
        T.shift();
        if (c.vault) { const v = c.vault; this.vault = { t: 0, dur: v.dur * rnd(1, 1.15), from: this.pos.clone(), to: v.to.clone(), top: v.top, over: v.over, dx: v.dx, dz: v.dz, edge: v.edge }; this.vel.set(0, 0, 0); this.prone = this.wantCrouch = this.crouch = false; }
        else if (Math.abs(n.y - this.pos.y) > 1 && this.game.world.ladders.includes(c.ladder)) this.mountLadder(c.ladder, n.y > this.pos.y);
        return null;
      }
      return { x: c.x, z: c.z, trail: true };
    }
    let run = q; for (let i = 1; i < T.length; i++) run += Math.hypot(T[i].x - T[i - 1].x, T[i].z - T[i - 1].z);
    if (run < 9 && d < 11 && !(run > 2.5 && this.game.physics.flightAt(this.pos.x, this.pos.z, this.pos.y))) return null; // close enough behind (but he does not stop halfway up a flight of stairs)
    if (q < 0.6 && T.length > 1) { T.shift(); return { x: T[0].x, z: T[0].z, trail: true }; }
    return { x: c.x, z: c.z, trail: true };
  }
  mountLadder(l, up) {
    const to = new THREE.Vector3(l.x + l.nx * LADDER.d, up ? Math.max(this.pos.y, l.rung0 - 0.36) : l.top - 1.25, l.z + l.nz * LADDER.d);
    this.climb = { l, up, v: 0, move: { from: this.pos.clone(), to, t: 0, dur: up ? 0.3 : 0.7 } }; this.vel.set(0, 0, 0); this.prone = this.wantCrouch = this.crouch = false; this.height = 1.8;
  }
  updateClimb(dt) {
    const c = this.climb, l = c.l, g = this.game; if (!g.world.ladders.includes(l)) { this.climb = null; this.onGround = false; return; } // (it has been blown away)
    this.yaw = dampAngle(this.yaw, Math.atan2(l.nx, l.nz), 9, dt); this.yawV = 0; this.look = damp(this.look, 0, 5, dt); this.vel.set(0, 0, 0); this.onGround = false;
    if (c.move) { const m = c.move; m.t = Math.min(1, m.t + dt / m.dur); this.pos.lerpVectors(m.from, m.to, m.t * m.t * (3 - 2 * m.t)); if (m.t >= 1) c.move = null; return; }
    c.v = damp(c.v, c.up ? LADDER.speed * 1.1 : -LADDER.speed * 1.15, 9, dt);
    const u = (this.pos.y - l.rung0) / LADDER.gap; this.pos.y += c.v * (1 + 0.24 * Math.cos((u - 0.62) * Math.PI * 2)) * dt;
    if (c.up && this.pos.y > l.top - 1.15) {
      const x = l.x - l.nx * 0.75, z = l.z - l.nz * 0.75, y = g.physics.groundAt(x, z, l.top + 1, 0.2);
      this.climb = null; this.vault = { t: 0, dur: 0.75, from: this.pos.clone(), to: new THREE.Vector3(x, y, z), top: y, over: false, dx: -l.nx * 0.2, dz: -l.nz * 0.2 }; return;
    }
    const gy = g.physics.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.3, 0.15);
    if (!c.up && this.pos.y <= gy + 0.02) { this.pos.y = gy; this.climb = null; this.onGround = true; }
  }

  // ---- left behind ----
  inView(p) {
    const cam = this.game.camera, l = p.distanceTo(cam.position); if (l > 160) return false;
    _c.set(p.x, p.y + 1, p.z); _d.copy(_c).project(cam); if (_d.z > 1 || Math.abs(_d.x) > 1.12 || Math.abs(_d.y) > 1.3) return false;
    _d.copy(_c).sub(cam.position); const k = _d.length(); return !this.game.physics.raycast(cam.position, _d.divideScalar(k || 1), k - 0.5, seeThrough);
  }
  // He has lost touch, or cannot get there: he turns up behind the player, while nobody is looking.
  unstick(dt, d, pl) {
    if ((this.stuckN = (this.stuckN || 0) + dt) > 1) {
      const moved = this.markPos ? this.markPos.distanceTo(this.pos) : 9; (this.markPos || (this.markPos = new THREE.Vector3())).copy(this.pos); this.stuckN = 0;
      this.jam = this.go && moved < 0.35 ? this.jam + 1 : d > 23 && !this.welcome && !this.go ? this.jam + 0.5 : 0;
    }
    if ((d > 60 || this.jam > 3 || (Math.abs(this.pos.y - pl.pos.y) > 2.5 && this.jam > 1.5) || this.pos.y < this.game.world.heightAt(this.pos.x, this.pos.z) - 2) && !pl.climb && !pl.vault && pl.onGround && (d > 90 || !this.inView(this.pos))) this.warp(true);
  }
  warp(unseen = false) {
    const pl = this.game.player, P = this.game.physics, W = this.game.world, p = pl.pos;
    let best = null, bs = 1e9;
    for (const r of [15, 13, 11, 9, 7, 5, 3.6, 2.4, 1.8]) for (const o of [0.5, -0.5, 0, 0.9, -0.9, 1.3, -1.3, 1.7, -1.7]) {
      const a = pl.yaw + o, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; // (behind him is +sin, +cos)
      if (!this.walk(p.x, p.y, p.z, x, z)) continue;
      const y = P.groundAt(x, z, p.y + 1.2, 0.24); _a.set(x, y, z); if (W.inWater(x, z, y)) continue;
      const s = Math.abs(Math.abs(o) - (unseen ? 0 : 1.7)) + Math.abs(r - (unseen ? 13 : 15)) * 0.4 + (unseen && this.inView(_a) ? 20 : 0); if (s < bs) { bs = s; best = _a.clone(); }
    }
    if (unseen && (!best || bs >= 20)) return false; // not while it would be seen: another moment
    this.pos.copy(best || p); if (!best) { this.pos.x += Math.sin(pl.yaw) * 0.8; this.pos.z += Math.cos(pl.yaw) * 0.8; }
    this.vel.set(0, 0, 0); this.yaw = this.fy = pl.yaw; this.yawV = 0; this.trail.length = 0; this.jam = 0; this.plan = null; this.onGround = true; this.lastPos.copy(this.pos); this.climb = this.vault = null; this.moving = false; this.watch = null; this.form = false; this.anchor = null;
    this.side = Math.sign((this.pos.x - p.x) * Math.cos(pl.yaw) - (this.pos.z - p.z) * Math.sin(pl.yaw)) || -1;
    return true;
  }

  // ---- in a fight ----
  // He never opens fire of his own accord while the player is undetected: guards can be up in arms without knowing where the
  // player is (a round heard, a man down). Only when somebody who sees the player shoots at him, or hits him (player.firedOn),
  // is he free to join in, and no longer than FREE seconds after the last of it, so that the player can break away.
  // Even then only men already fighting: those who know nothing yet are the player's to choose.
  pickFoe(dt, pl) {
    const g = this.game;
    if (g.time - (pl.firedOn ?? -99) > FREE) {
      if (this.alert && g.bots.some((b) => b.alive && b.mode === 'ground' && (b.state === 'combat' || b.state === 'search') && b.pos.distanceTo(pl.pos) < NEAR)) { this.fought = 0; this.say('Holding fire. They\'re still out there.'); } // (they are still about: not "clear")
      this.foe = this.alert = null; this.foeT = 0; this.burst = 0; return false;
    }
    if ((this.foeT -= dt) > 0 && !(this.foe && !this.foe.alive) && !(this.alert && !this.alert.alive)) return !!this.alert;
    this.foeT = 0.3; let best = null, bs = 1e9, near = null, nd = NEAR;
    const cp = Math.cos(pl.pitch), ax = -Math.sin(pl.yaw) * cp, ay = Math.sin(pl.pitch), az = -Math.cos(pl.yaw) * cp;
    for (const b of g.bots) {
      if (!b.alive || b.mode !== 'ground' || b.state !== 'combat') continue;
      const d = b.pos.distanceTo(pl.pos); if (d > NEAR) continue; if (d < nd) { nd = d; near = b; }
      if (!this.sees(b)) continue;
      pl.eye(_a); b.chest(_b).sub(_a).normalize(); const his = _b.x * ax + _b.y * ay + _b.z * az > 0.9985; // the one the player is on already: another, if there is one
      const s = d - (b.visible ? 25 : 0) - (b === this.foe ? 12 : 0) + (his ? 30 : 0); if (s < bs) { bs = s; best = b; }
    }
    if (near && !this.alert && !this.fought) this.say(`Contact, ${bearing(near.pos, pl.pos)}, ${Math.max(10, Math.round(near.pos.distanceTo(pl.pos) / 10) * 10)} metres.`);
    if (best !== this.foe) { this.foe = best; this.aimT = rnd(0.35, 0.8); }
    this.alert = near; if (near) this.fought = g.time;
    return !!near;
  }
  // Any part of him in the open, from standing height; what can be seen of him is noted for the shot.
  sees(b) {
    const P = this.game.physics; _a.set(this.pos.x, this.pos.y + 1.6, this.pos.z);
    for (const k of [1, 0]) {
      if (k) b.chest(_b); else { b.eye(_b); _b.y += 0.05; }
      _d.copy(_b).sub(_a); const l = _d.length();
      if (!P.raycast(_a, _d.divideScalar(l || 1), l - 0.3, seeThrough) && !this.game.campaign.smokeBlocks(_a, _b)) { b.mateAim = k; return true; }
    }
    return false;
  }
  aimAt(p) {
    this.eye(_a); const dx = p.x - _a.x, dz = p.z - _a.z; this.aiming = true;
    this.aimYaw = Math.atan2(-dx, -dz); this.pitchWant = Math.atan2(p.y - _a.y, Math.hypot(dx, dz) || 1); this.state = 'combat';
  }
  fight(dt, pl) {
    const g = this.game, b = this.foe, T = this.alert; this.state = 'combat';
    if ((this.coverT -= dt) <= 0 || (this.cover && Math.hypot(this.cover.x - pl.pos.x, this.cover.z - pl.pos.z) > 28)) {
      // something to fight from close by, as long as it is not ahead of the player
      this.coverT = rnd(3, 5.5); this.point.copy(T.pos); let c = null;
      const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), ok = (q) => { const x = q.x - pl.pos.x, z = q.z - pl.pos.z, l = Math.hypot(x, z); return l < 26 && l > 7 && (x * fx + z * fz) / l < (q === this.cover ? 0.75 : 0.2); };
      if (Math.hypot(pl.vel.x, pl.vel.z) < 3) { c = this.cover && ok(this.cover) ? this.cover : this.findCover(); if (c && !ok(c)) c = null; }
      this.cover = c;
    }
    this.aimAt((b || T).chest(_b));
    if (this.reloadT > 0) { this.wantCrouch = true; return; }
    if (!b || this.swimming) return; // (no gun in his hands)
    // up to shoot when crouching would put the shot into whatever he is behind
    if (this.wantCrouch && !this.prone && this.fireCd < 0.45) { _a.set(this.pos.x, this.pos.y + 1.28, this.pos.z); b.chest(_b); _d.copy(_b).sub(_a); const l = _d.length(); if (g.physics.raycast(_a, _d.divideScalar(l), l - 0.4, seeThrough)) this.wantCrouch = false; }
    if (Math.hypot(this.vel.x, this.vel.z) > 2.4 || Math.abs(angleWrap(this.aimYaw - this.yaw)) > 0.14 || this.fireCd > 0) return;
    if ((this.aimT -= dt) > 0) return;
    if (this.weapon.mag <= 0) { this.reloadT = WEAPONS[GUN].reload; this.say('Changing mags.'); g.audio.click(); return; }
    // not past the player's ear
    const px = pl.pos.x - this.pos.x, pz = pl.pos.z - this.pos.z, sx = -Math.sin(this.aimYaw), sz = -Math.cos(this.aimYaw), al = px * sx + pz * sz;
    if (al > 0 && Math.abs(px * sz - pz * sx) < 0.55) { this.aimT = 0.3; if (this.slotT < 14) { this.side = -this.side; this.slotT = 18; this.planT = 0; this.form = true; } return; }
    this.shoot(b);
  }
  shoot(b) {
    const g = this.game, def = WEAPONS[GUN];
    if (!this.sees(b)) { this.aimT = 0.3; return; }
    this.eye(_a); _a.y = this.pos.y + (this.wantCrouch ? 1.28 : 1.6);
    if (b.mateAim) b.chest(_b); else { b.eye(_b); _b.y += 0.05; }
    const d = _a.distanceTo(_b), tof = d / def.mv; _b.x += b.vel.x * tof; _b.z += b.vel.z * tof;
    _d.copy(_b).sub(_a).normalize();
    // a good shot, but men who move and shoot back are not a range
    if (R() > clamp(0.72 - d / 260, 0.28, 0.7) * (Math.hypot(b.vel.x, b.vel.z) > 2 ? 0.7 : 1)) { _c.crossVectors(_d, UP).normalize(); _d.addScaledVector(_c, (R() < 0.5 ? -1 : 1) * rnd(0.5, 1.2) / d).addScaledVector(UP, rnd(-0.2, 0.6) / d).normalize(); }
    fireWeapon(g, this, _a.clone(), _d.clone(), this.weapon, { zero: d });
    this.weapon.mag--; this.recoil = 0.1; this.shotAt = g.time; if (!(this.burst > 0)) this.burst = d < 25 ? 3 + ((R() * 2) | 0) : 2 + ((R() * 2) | 0); // twos and threes, more of them close in
    if (--this.burst > 0) { this.fireCd = rnd(1, 1.35) / def.rate; this.aimT = 0; } else { this.fireCd = rnd(0.7, 1.5); this.aimT = rnd(0.2, 0.5); }
  }

  // ---- the body ----
  step(dt) {
    const crouch = this.wantCrouch;
    const look0 = this.look; this.move(dt);
    if (this.go && this.scan !== undefined && !this.aiming && !this.held && !this.foe) this.look = damp(look0, this.scan, 4, dt); // (move sets it for a man who looks where he walks)
    if (this.swimK > 0) { this.crouch = this.prone = false; return; }
    this.crouch = crouch && this.onGround && !this.prone; this.height = this.prone ? 0.8 : this.crouch ? 1.3 : 1.8;
    if (Math.hypot(this.vel.x, this.vel.z) > 0.3) this.prints();
  }
  // his boots leave prints too, but none that anyone will follow
  prints() { const E = this.game.effects, n = E.prN; this.leavePrints(); if (E.prN !== n) { const p = E.prints.find((q) => q.n === E.prN); if (p) p.seen = true; } }
  spread(mx, mz) { // not through the player, nor through anyone else
    const near = (a) => {
      if (!a.alive || a.mode !== 'ground') return; const dx = this.pos.x - a.pos.x, dz = this.pos.z - a.pos.z, d2 = dx * dx + dz * dz; if (d2 > 1.7 || d2 < 1e-4 || Math.abs(a.pos.y - this.pos.y) > 1.5) return;
      const d = Math.sqrt(d2), k = Math.max(0, 1.3 - d) * 1.1; mx += dx / d * k - dz / d * k * 0.5 * this.side; mz += dz / d * k + dx / d * k * 0.5 * this.side;
    };
    near(this.game.player); for (const b of this.game.bots) near(b);
    const l = Math.hypot(mx, mz) || 1; return [mx / l, mz / l];
  }
  // Out of the other doorway and down the other rope (fastrope.js)
  onRope(dt) {
    const F = this.game.player._fast, J = F && F.mate, s = this.animState; if (!J || !this.on) { if (this.roping) { this.roping = false; s.jump = s.chute = null; } return false; }
    if (!this.roping) { this.roping = true; this.seat = null; s.riding = false; s.seat = null; s.weapon = 'none'; this.setHeld(null); this.model.body.rotation.set(0, 0, 0); this.vel.set(0, 0, 0); }
    J.soft = 1 - Math.exp(-16 * dt); J.move(dt); this.pos.copy(J.pos); this.yaw = this.fy = J.yaw; this.look = 0; this.onGround = J.l >= 0; s.jump = J; s.chute = 'rope'; this.model.root.visible = true; this.updateModel(dt);
    this.model.root.position.copy(J.pos); this.model.root.rotation.set(0, J.yaw, 0); if (J.hit) { J.hit = false; if (J.wet) { _splash.set(J.pos.x, J.rope.gy, J.pos.z); this.game.audio.splash(_splash, 0.6); this.game.effects.wallow(_splash, 0.4); } }
    if (J.done) { F.mate = null; F.check(); this.roping = false; s.jump = s.chute = null; this.onGround = !J.wet; if (J.wet) { this.wetT = this.game.time + 1; this.vel.set(0, -J.v, 0); this.pos.y -= 0.05; } this.trail.length = 0; this.plan = null; this.lastPos.copy(this.pos); (this.seen || (this.seen = new THREE.Vector3())).copy(this.game.player.pos); this.boardT = 0; }
    return true;
  }
  // Beside the player in a 4x4, a truck or the helicopter; behind him on the motorbike.
  ride(dt) {
    const g = this.game, pl = g.player, s = this.animState;
    if (!pl.riding || !pl.ride) {
      if (this.seat) { // out on the other side
        const b = this.seat; this.seat = null; if (b.boat) { this.leaveBoat(b); return false; } const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw), o = b.heli ? 2.4 : b.car ? 1.9 : 1.2, x = b.pos.x + rx * o, z = b.pos.z + rz * o, y = g.physics.groundAt(x, z, b.pos.y + 1.2, 0.3);
        s.riding = false; s.seat = null; this.model.body.rotation.set(0, 0, 0); this.trail.length = 0; this.vel.set(0, 0, 0); this.plan = null;
        if (Math.abs(y - b.pos.y) < 1.5 && !g.physics.blockedAt(x, z, y, 0.4)) { this.pos.set(x, y, z); this.yaw = this.fy = pl.yaw; this.lastPos.copy(this.pos); } else this.warp();
      }
      this.boardT = 0; return false;
    }
    const b = pl.ride;
    if (this.seat !== b) { // he gets in a moment after the player does
      if (b.boat && (this.swimK > 0 || this.under)) this.boardT = 9; // (already in the water beside it)
      this.boardT = (this.boardT || 0) + dt;
      if (this.boardT < 2.4 && Math.hypot(this.pos.x - b.pos.x, this.pos.z - b.pos.z) > 2.4) {
        this.trail.length = 0; this.prone = this.wantCrouch = this.aiming = false; this.go = { x: b.pos.x, z: b.pos.z, speed: 7.5, direct: true }; this.face = null; this.state = 'combat'; this.climb = this.vault = null;
        this.step(dt); this.pose(dt); return true;
      }
      this.seat = b; if (b.boat) this.setHeld('rifle', this.weapon); else this.setHeld(null); this.climb = this.vault = null; this.prone = this.crouch = false; this.trail.length = 0; this.marks.length = 0;
    }
    this.pos.copy(b.pos); this.vel.copy(b.vel); this.yaw = b.yaw; this.onGround = true; this.look = 0;
    s.riding = true; s.steer = 0; s.weapon = b.boat ? 'rifle' : 'none'; if (b.boat) s.equip = 1; s.seat = b.mesh.turret ? 'gun' : b.boat ? 'crew' : b.heli || b.car ? 'pass' : null; if (b.mesh.turret) this.gunner(dt, b); s.climb = null; s.vault = null; s.prone = false; s.sprint = false; s.ready = 0; this.recoil = 0;
    this.model.root.visible = true; this.updateModel(dt);
    const cab = b.mesh.cab;
    if (b.heli) { const q = b.mesh.seat; q.updateWorldMatrix(true, false); _m.copy(q.matrixWorld).multiply(_off.makeTranslation(-2 * q.position.x, 0, 0)); _m.decompose(this.model.root.position, this.model.root.quaternion, _sc); this.model.body.rotation.set(0, 0, 0); }
    else if (b.mesh.turret) sit(b.mesh.turret.stand, this.model);
    else if (cab && cab.seats) sit(cab.seats[1], this.model);
    else { placeRider(b, this.model); this.model.root.position.x += Math.sin(b.yaw) * 0.36; this.model.root.position.z += Math.cos(b.yaw) * 0.36; this.model.root.position.y += 0.05; }
    return true;
  }
  // On the roof of the 4x4, with the heavy machine gun. He only ever fires on men who are already in a fight with the player, so
  // a quiet approach stays quiet. Then he means it: long bursts, walked onto the man within the first few rounds, a breath between
  // them, and straight on to the next when he is down. Range, a man running and a car bouncing along all make it harder.
  gunner(dt, b) {
    const g = this.game, T = b.mesh.turret, s = this.animState, G = this.mg && this.mg.car === b ? this.mg : (this.mg = { car: b, yaw: T.ring.rotation.y, pitch: 0, left: 0, cd: 1.2, foeT: 0, foe: null, kick: 0, scan: 0, scanT: 0, rest: 0 });
    b.mesh.root.updateMatrixWorld(true); T.gun.getWorldPosition(_a); const pivot = (G.pivot || (G.pivot = new THREE.Vector3())).copy(_a);
    if (G.foe && !G.foe.alive) { G.foe = null; G.foeT = Math.max(G.foeT, 0.25); G.left = 0; G.rest = g.time + rnd(0.5, 1.0); if (R() < 0.6) this.say(any(['He\u2019s down.', 'One down.', 'Got him.'])); }
    if ((G.foeT -= dt) <= 0) {
      G.foeT = 0.4; let best = null, bs = 1e9; const was = G.foe;
      for (const q of g.bots) {
        if (!q.alive || q.mode !== 'ground' || q.state !== 'combat') continue;
        const d = q.pos.distanceTo(pivot); if (d > ROOF.far || d < ROOF.near) continue;
        const sc = d - (q.visible ? 30 : 0) - (q === was ? 25 : 0); if (sc < bs && this.clearTo(pivot, q)) { bs = sc; best = q; }
      }
      if (best !== was) { G.foe = best; G.left = 0; if (best) { G.cd = Math.max(G.cd, rnd(0.3, 0.55)); if (g.time - (G.metAt ?? -99) > 12) this.say(`Contact, ${bearing(best.pos, g.player.pos)}. On the gun.`); G.metAt = g.time; } }
    }
    // where it is wanted, as the car has it: on him, or slowly from side to side over the bonnet
    let yaw, pitch = 0; const f = G.foe;
    if (f) {
      f.chest(_b); const tof = _b.distanceTo(pivot) / WEAPONS.hmg.mv; _b.x += f.vel.x * tof; _b.z += f.vel.z * tof;
      _d.copy(_b).sub(pivot).applyQuaternion(_q.copy(b.mesh.body.getWorldQuaternion(_q)).invert()); yaw = Math.atan2(-_d.x, -_d.z); pitch = Math.atan2(_d.y, Math.hypot(_d.x, _d.z));
    } else { if ((G.scanT -= dt) <= 0) { G.scanT = rnd(2.2, 4.5); G.scan = rnd(-0.6, 0.6); } yaw = G.scan; }
    const off = angleWrap(yaw - G.yaw), top = f ? 3.2 : 0.6; G.yaw = angleWrap(G.yaw + clamp(off * (1 - Math.exp(-7 * dt)), -top * dt, top * dt));
    G.pitch = damp(G.pitch, clamp(pitch, -0.24, 0.6), 8, dt); G.kick *= Math.exp(-18 * dt);
    T.ring.rotation.y = G.yaw; T.gun.rotation.x = G.pitch + G.kick * 0.012; T.slide.position.z = G.kick * 0.03;
    // his hands stay on the grips: 0.4 behind the pintle, as the figure standing on the step has it
    s.grip = [T.gun.position.y - T.stand.position.y + 0.04 - Math.sin(G.pitch) * 0.4, T.gun.position.z - T.stand.position.z + Math.cos(G.pitch) * 0.4 + G.kick * 0.03]; s.lay = G.pitch;
    G.cd -= dt; if (!f || g.time < G.rest || G.cd > 0 || Math.abs(angleWrap(yaw - G.yaw)) > 0.05 || Math.abs(clamp(pitch, -0.24, 0.6) - pitch) > 0.02) return;
    const d = _b.distanceTo(pivot);
    if (!(G.left > 0)) { // a new burst: how long, and how well it is laid
      if (!this.clearTo(pivot, f)) { G.cd = 0.4; return; }
      G.left = G.n = 9 + ((R() * 6) | 0); G.way = R() < 0.5 ? -1 : 1;
      G.aim = clamp(0.38 - d / 450, 0.11, 0.33) * (1 - 0.4 * clamp(Math.abs(b.speed) / 14, 0, 1)) * (Math.hypot(f.vel.x, f.vel.z) > 2 ? 0.75 : 1); // (the chance of each round, once he is on)
      g.campaign.noise(pivot, 85, true); // (nobody within earshot mistakes it for anything else)
    }
    b.mesh.root.updateMatrixWorld(true); T.muzzle.getWorldPosition(_a); const on = clamp((G.n - G.left) / 4, 0, 1); if (R() > G.aim * on) { const out = (R() < 0.75 ? G.way : -G.way) * rnd(0.55, 1.0 + (1 - on) * 1.6); _c.subVectors(_b, _a).cross(UP).normalize(); _b.addScaledVector(_c, out); _b.y += rnd(-1.1, 0.35); }
    _d.copy(_b).sub(_a).normalize();
    const by = G.by || (G.by = { isPlayer: false, mate: true, suppressed: false, alive: true, name: MATE, pos: this.pos, vel: b.vel, model: { muzzle: T.muzzle, root: b.mesh.root }, muzzle: (o) => T.muzzle.getWorldPosition(o) });
    fireWeapon(g, by, _a.clone(), _d.clone(), { id: 'hmg', rarity: 0 }, { zero: d, tracer: (G.n - G.left) % 3 === 0 });
    G.kick = 1; G.left--; G.cd = G.left > 0 ? 1 / WEAPONS.hmg.rate : rnd(0.55, 1.1);
  }
  // Can he see him from up there?
  clearTo(from, b) {
    b.chest(_e); _d.copy(_e).sub(from); const l = _d.length(); return !this.game.physics.raycast(from, _d.divideScalar(l || 1), l - 0.3, seeThrough) && !this.game.campaign.smokeBlocks(from, _e);
  }
  // Out of a boat: over the other side from the player, onto his feet where he can stand.
  leaveBoat(b) {
    const g = this.game, W = g.world, s = this.animState, x = b.pos.x - Math.cos(b.yaw) * 1.75, z = b.pos.z + Math.sin(b.yaw) * 1.75;
    s.riding = false; s.seat = null; this.model.body.rotation.set(0, 0, 0); this.trail.length = 0; this.vel.set(0, 0, 0); this.plan = null; this.boardT = 0;
    if (g.physics.blockedAt(x, z, Math.max(W.heightAt(x, z), b.level - 1), 0.4)) { this.warp(); return; }
    this.pos.set(x, Math.max(W.heightAt(x, z), b.level - 1.12), z); this.yaw = this.fy = g.player.yaw; this.lastPos.copy(this.pos);
  }
  pose(dt) {
    const g = this.game, s = this.animState, c = this.climb, cam = g.camera.position;
    const hs = Math.hypot(this.vel.x, this.vel.z), sprint = hs > 5.2 && !this.aiming;
    this.pitch = damp(this.pitch, this.pitchWant || 0, 9, dt);
    s.climb = c ? { base: c.l.rung0 - this.pos.y, gap: LADDER.gap, d: LADDER.d, move: c.move ? c.move.t : 1, v: c.v, slide: 0 } : null;
    s.vault = this.vault; s.prone = this.prone; s.sprint = sprint; const wet = this.swimK > (this.swimming ? 0.12 : 0.3) || this.game.time < (this.wetT || 0); s.weapon = c || wet || this.box.on ? 'none' : 'rifle'; s.boxed = this.box.on; s.riding = false; s.seat = null;
    s.ready = this.aiming && !sprint ? 1 : 0;
    if (c || wet || this.box.on) this.setHeld(null); else this.setHeld('rifle', this.weapon);
    const rl = this.reloadT > 0 ? clamp(1 - this.reloadT / WEAPONS[GUN].reload, 0, 1) : -1; s.reloading = rl >= 0;
    if (this.gun) { this.gun.pose(rl, g.time - this.shotAt, true); this.gun.setSuppressed(true); this.gun.takeDrop(); }
    // his own goggles go down when the player's do
    poseNods(this.model, this.nods, flipNods(this, g.player.nodWant ? 1 : 0, dt, 0.22), this.under); // (a moment after him)
    this.model.body.rotation.x = this.tilt || 0; if (this.model.wear(this.under ? MATE_DIVER : OUTFIT) && g.player.under && g.deep) g.deep.breathe(_a.set(this.pos.x, this.pos.y + 0.3, this.pos.z), 16, 0.7); // (changed in a cloud of bubbles)
    // (never filling the picture: the camera swings round behind the player, where he is)
    const near = (this.pos.x - cam.x) ** 2 + (this.pos.z - cam.z) ** 2 < (this.box.on ? 1 : 0.62 * 0.62) && Math.abs(this.pos.y + 1 - cam.y) < 1.4;
    const shown = !near && this.pos.distanceToSquared(cam) < 170 * 170; this.model.root.visible = shown && !this.box.hides;
    this.updateModel(dt); if (this.box.on) { this.box.update(dt); this.box.m.visible = shown; }
  }
}
// His legs, his eye for cover and the way he climbs are the ones the others in the game already have.
for (const k of ['move', 'heading', 'findCover', 'wetAt']) Mate.prototype[k] = Soldier.prototype[k];
for (const k of ['updateVault', 'leavePrints']) Mate.prototype[k] = Player.prototype[k];
