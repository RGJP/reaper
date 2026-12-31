// The third of the team: a Malinois on patrol with the two operators (his body: dog.js). Like Reaper 2 he is in neither game.bots nor
// game.actors: nobody sees, hears or shoots at him, and he never gives the player away.
//  - at heel: a few steps out on the side Reaper 2 is not on, a little ahead, ranging about with his nose; out of the way of a raised gun; he
//    creeps when the player does, sits when it takes a while, lies down beside a man lying down
//  - sent at one guard (DOG, through the sights): he runs round to the far side of him and bays there, so that the man turns his back on the
//    player. That one man has eyes for nothing else; every other man goes on as if there were no dog, however loud he is
//  - back again when the man is dealt with, when he is called, when a fight starts, or after a while
import * as THREE from 'three';
import { DogModel, hasDog } from './dog.js';
import { Soldier } from './soldier.js';
import { angleWrap, clamp, damp, dampAngle } from './util.js';

const TOP = 10.5, LONG = 50, NOTICE = 13, REACH = 140; // metres a second flat out; seconds he keeps at a man; how near before the man notices him; how far he is sent
const R = Math.random, rnd = (a, b) => a + R() * (b - a), any = (L) => L[(R() * L.length) | 0];
const _a = new THREE.Vector3(), _c = new THREE.Vector3();
const WHAT = ['Hey! Whose dog is that?', 'What the... where did you come from?', 'Whoa! Easy, boy. Easy.', 'Hey! Back off!'];
const GO_ON = ['Get back! Back!', 'Go on, get out of here!', 'Down! I said down!', 'Stay away from me!', 'Easy... easy...', 'Somebody\'s lost a dog.', 'Stupid mutt! Shoo!'];
const GONE = ['Yeah, run! Stupid mutt.', 'And stay away!', 'Damn dog.'];

export class K9 {
  constructor(game) {
    this.game = game; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.radius = 0.27; this.height = 0.75; this.onGround = true; this.yaw = 0; this.on = false; this.model = null;
    this.rng = R; this.repathT = 0; this.path = null; this.state = 'heel'; this.man = null; this.trail = []; this.s = { v: 0, turn: 0, sit: 0, down: 0, low: 0, look: [0, 0], mood: 'easy', air: -1, wag: 0, lunge: 0, ground: (x, z) => this.floor(x, z) }; this.reset();
  }
  reset() { this.letGo(); this.state = 'heel'; this.vel.set(0, 0, 0); this.trail.length = 0; this.path = null; this.jump = null; this.still = 0; this.speed = 0; this.roamT = 0; this.roam = [0, 0]; this.jam = 0; this.jamT = 0; this.side = 1; this.fy = this.game.player ? this.game.player.yaw : 0; this.barkCd = 0; this.spot = null; this.t = 0; }
  get busy() { return this.state === 'go' || this.state === 'bay'; } // out at a man
  floor(x, z) { const y = this.game.physics.groundAt(x, z, this.pos.y + 0.55, 0.05); return Math.abs(y - this.pos.y) < 0.6 ? y : this.pos.y; }

  // ---------------- the order ----------------
  // whom he can be sent at: a man on his feet on the ground, who is not in a fight and has nobody's hands on him
  can(b) { return !!(this.on && b && b.alive && !b.deck && !b.reserve && b.mode === 'ground' && b.state !== 'combat' && !b.grab && !b.prisoner && !b.k9 && b.orders && b.orders.type !== 'tower' && b.pos.distanceTo(this.game.player.pos) < REACH); }
  send(b) {
    const g = this.game;
    if (this.busy) { this.call(); return true; }
    if (!b) { g.hud.toast('No target in your sights', 1.4); return false; }
    if (!this.on) { g.hud.toast('The dog is not with you', 1.6); return false; }
    if (!this.can(b)) { g.hud.toast(b.orders && b.orders.type === 'tower' ? 'The dog cannot get up there' : 'The dog cannot take that one', 1.8); return false; }
    this.man = b; this.state = 'go'; this.t = 0; this.best = 1e9; this.bestT = 0; this.path = null; this.repathT = 0; this.spot = null; g.recon.mark(b); g.audio.click(); g.hud.friend('REAPER 1', any(['Go. Get his attention.', 'Dog\'s out. Go!', 'Go on, boy. Go.']), 1.8, 3); return true;
  }
  call(why) { if (!this.busy) return; const b = this.man; if (b && b.k9 === this && b.alive && b.state !== 'combat' && !b.grab) b.shout(GONE, true); this.letGo(); this.state = 'heel'; this.roamT = 3; this.roam = [0, 0]; if (!why) this.game.audio.click(); }
  letGo() { const b = this.man; if (b && b.k9 === this) { b.k9 = null; b.aware = 0; b.senseAt = this.game.time; } this.man = null; }

  // ---------------- the man he is at ---------------- (from soldier.js, in place of whatever he was doing)
  hold(b, dt) {
    const dx = this.pos.x - b.pos.x, dz = this.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 1, P = this.game.physics; b.stateT = 0;
    b.face = Math.atan2(-dx, -dz); b.dogT = (b.dogT || 0) + dt; b.wantCrouch = false;
    // a step back from him now and then, never far from where it began
    if (d < 1.9 && Math.hypot(b.pos.x - this.from.x, b.pos.z - this.from.z) < 2.2) { const x = b.pos.x - dx / d * 0.8, z = b.pos.z - dz / d * 0.8; if (!P.blockedAt(x, z, b.pos.y, 0.4) && Math.abs(P.groundAt(x, z, b.pos.y + 0.6, 0.2) - b.pos.y) < 0.5) b.go = { x, z, speed: 1.1, direct: true, keep: true, near: true }; }
    if ((b.dogSay = (b.dogSay ?? 0.35) - dt) <= 0) { b.shout(b.dogT < 1.5 ? WHAT : GO_ON, true); b.dogSay = rnd(4.5, 8); }
  }
  pitchTo(b) { return Math.atan2(this.pos.y + 0.55 - (b.pos.y + 1.45), Math.max(1, Math.hypot(this.pos.x - b.pos.x, this.pos.z - b.pos.z))) * 0.75; }

  // ---------------- every frame ----------------
  update(dt) {
    const g = this.game, pl = g.player, W = g.world;
    if (!hasDog()) return; if (!this.model) { this.model = new DogModel(g.scene); this.model.root.visible = false; }
    const want = pl.alive && !pl.chute && !pl.swimming && !pl.under && !(pl.riding && !(this.board > 0));
    if (this.seen && this.seen.distanceTo(pl.pos) > 14 && !pl.riding) { this.reset(); this.on = false; } (this.seen || (this.seen = new THREE.Vector3())).copy(pl.pos); // (the player was set down somewhere else)
    if (pl.riding && this.on && !this.gotIn) { this.gotIn = true; this.board = this.busy || this.pos.distanceTo(pl.pos) > 25 ? 0 : 2.6; if (this.busy) this.call(true); } else if (!pl.riding) { this.gotIn = false; this.board = 0; }
    if (!want) { if (this.on) { if ((pl.swimming || pl.under) && pl.alive && !this.away(pl)) { this.wait(dt); return; } this.hide(); } return; }
    if (!this.on) { if (!pl.onGround || pl.riding || W.inWater(pl.pos.x, pl.pos.z, pl.pos.y) || !this.warp(this.was)) return; this.on = true; }
    this.was = true; this.t += dt; this.repathT -= dt; this.barkCd -= dt; if (dt <= 0) return;
    if (pl.riding) { this.climbIn(dt, pl); return; }
    this.crumbs(pl);
    const s = this.s; s.sit = s.down = s.low = s.lunge = 0; s.wag = 0; s.look[0] = s.look[1] = 0; s.mood = 'easy'; this.want = 0; this.faceTo = null;
    if (this.jump) this.fly(dt);
    else if (this.busy) this.work(dt, pl); else this.heel(dt, pl);
    this.draw(dt);
  }
  hide() { this.letGo(); this.state = 'heel'; this.on = false; this.jump = null; if (this.model) this.model.root.visible = false; }
  away(pl) { return this.pos.distanceTo(pl.pos) > 45 || pl.under; }
  wait(dt) { const s = this.s, pl = this.game.player; if (this.busy) this.call(true); this.speed = damp(this.speed, 0, 8, dt); this.vel.set(0, 0, 0); s.sit = 1; s.down = s.low = s.lunge = 0; s.mood = 'easy'; this.watch(pl.pos.x, pl.pos.z); this.draw(dt); } // (the player has gone for a swim: he sits on the shore)
  // The player has got into something: in after him
  climbIn(dt, pl) {
    const b = pl.ride; this.board -= dt; const d = Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z); if (d < 1.7 || this.board <= 0) { this.board = 0; this.hide(); return; }
    const s = this.s; s.sit = s.down = s.low = s.lunge = 0; s.mood = 'work'; this.toward(dt, b.pos.x, b.pos.z, 7, true); this.draw(dt);
  }
  // where the player has walked, for the places there is no straight way to
  crumbs(pl) { const T = this.trail, l = T[T.length - 1]; if (pl.onGround && (!l || Math.hypot(l.x - pl.pos.x, l.z - pl.pos.z) > 1)) { T.push({ x: pl.pos.x, y: pl.pos.y, z: pl.pos.z }); if (T.length > 90) T.shift(); } }
  watch(x, z, y) { const s = this.s, dx = x - this.pos.x, dz = z - this.pos.z; s.look[0] = angleWrap(Math.atan2(-dx, -dz) - this.yaw); if (y !== undefined) s.look[1] = Math.atan2(y - this.pos.y - 0.7, Math.max(1, Math.hypot(dx, dz))); }

  // ---- with the player ----
  heel(dt, pl) {
    const g = this.game, s = this.s, m = g.mate, ps = Math.hypot(pl.vel.x, pl.vel.z), dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz), on = ps > 0.6, armed = pl.adsT > 0.3 || g.time - pl.lastShot < 1.5, low = pl.crouch || pl.prone || pl.box.on;
    this.still = on ? 0 : this.still + dt; if (on) this.fy = dampAngle(this.fy, ps > 1 && !armed ? Math.atan2(-pl.vel.x, -pl.vel.z) : pl.yaw, 2.2, dt); else if (armed) this.fy = dampAngle(this.fy, pl.yaw, 3, dt);
    if (pl.finisher || pl.hostage) { if (d < 7 && d > 1.6) { s.mood = 'work'; this.watch(pl.pos.x, pl.pos.z); this.rest(dt); return; } } // (hands full with a man: he stands by and watches)
    if (m && m.on && Math.abs(m.side) === 1 && !this.busy) this.side = -m.side;
    // Where he belongs: out to that side, a little ahead, ranging about; behind the gun when it is up; close in when it is quiet work
    if ((this.roamT -= dt) <= 0) { this.roamT = rnd(3, 7); this.roam = low || armed ? [0, 0] : on ? [rnd(-0.6, 2.6), rnd(-1.4, 4.2)] : [rnd(-0.3, 0.8), rnd(-0.6, 0.8)]; this.sniff = R() < 0.35; }
    let out = (low ? 1.5 : 2.3) + this.roam[0], fwd = (armed ? -1.0 : low ? -0.3 : 1.1) + this.roam[1]; if (armed) out = 1.7;
    const fx = -Math.sin(this.fy), fz = -Math.cos(this.fy), slot = (k) => [pl.pos.x + fx * fwd - fz * out * this.side * k, pl.pos.z + fz * fwd + fx * out * this.side * k];
    if (!on && this.set && Math.hypot(this.set[0] - pl.pos.x, this.set[1] - pl.pos.z) < 5.5 && this.set[2] === armed && !this.inLine(pl, armed)) { /* halted: he stays where he is */ } else { this.set = null; }
    let [x, z] = this.set || slot(1); if (!this.set && !this.clear(pl, x, z)) { [x, z] = slot(0.45); if (!this.clear(pl, x, z)) [x, z] = slot(-0.8); if (!this.clear(pl, x, z)) { x = pl.pos.x - fx * 1.4; z = pl.pos.z - fz * 1.4; } }
    const left = Math.hypot(x - this.pos.x, z - this.pos.z), far = d > 9;
    if (left > (this.going ? 0.35 : on ? 0.8 : 1.1)) {
      this.going = true; let v = far ? clamp(ps + (d - 6) * 0.9, 3.2, TOP) : clamp(Math.max(ps * 1.02 + (left - 1.2) * 1.1, on ? 0.8 : 1.3), 0.7, 7.5); if (low && !far) v = Math.min(v, 2.4); else if (!on && !far) v = Math.min(v, 2.6);
      if (!this.clearTo(x, z)) { const c = this.crumb(pl); if (c) [x, z] = [c.x, c.z]; v = Math.max(v, 2.2); }
      this.toward(dt, x, z, v, true); s.low = low ? 1 : 0; s.mood = low || armed ? 'work' : 'easy'; if (this.sniff && !low && this.speed < 3.5) s.look[1] = -0.75;
    } else {
      this.going = false; if (!on && !this.set) this.set = [this.pos.x, this.pos.z, armed];
      this.rest(dt); s.low = low ? 1 : 0; s.mood = low || armed ? 'work' : 'easy';
      if (pl.prone || (low && this.still > 1.2) || this.still > 45) s.down = 1; else if (this.still > 3.5 && !armed) s.sit = 1;
      const q = Math.sin(g.time * 0.23 + 1) + Math.sin(g.time * 0.61); if (d < 6 && q > 0.7 && !low) { this.watch(pl.pos.x, pl.pos.z, pl.pos.y + 1.6); s.wag = 1; } else { s.look[0] = clamp(Math.sin(g.time * 0.37) * 1.1 + Math.sin(g.time * 0.93) * 0.35, -1.2, 1.2); s.look[1] = 0.1; }
      if (Math.abs(angleWrap(this.fy - this.yaw)) > 1.0 && !s.sit && !s.down) this.faceTo = this.fy;
    }
    this.lost(dt, pl, d);
  }
  inLine(pl, armed) { if (!armed) return false; const vx = -Math.sin(pl.yaw), vz = -Math.cos(pl.yaw), dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, a = dx * vx + dz * vz; return a > -0.2 && a < 14 && Math.abs(dx * -vz + dz * vx) < 1.1; }
  rest(dt) { this.speed = damp(this.speed, 0, 9, dt); if (this.speed < 0.05) this.speed = 0; this.step(dt); }
  // is there floor to stand on there, on the player's level, and nothing between?
  clear(pl, x, z) { return !!this.game.mate.walk(pl.pos.x, pl.pos.y, pl.pos.z, x, z) && !this.deep(x, z); }
  clearTo(x, z) { if ((this.clT = (this.clT || 0) - 1) <= 0) { this.clT = 8; this.cl = !!this.game.mate.walk(this.pos.x, this.pos.y, this.pos.z, x, z); } return this.cl; }
  deep(x, z) { const W = this.game.world, y = this.game.physics.groundAt(x, z, this.pos.y + 1, 0.1); return W.inWater(x, z, y) && W.waterLevel(x, z, y) - y > 0.45; }
  // the furthest point along the player's own way that he can get straight to
  crumb(pl) { const T = this.trail; if (this.game.time < (this.crT || 0) && this.cr) return this.cr; this.crT = this.game.time + 0.25; let k = -1, bd = 1e9; for (let i = 0; i < T.length; i++) { const q = Math.hypot(T[i].x - this.pos.x, T[i].z - this.pos.z) + Math.abs(T[i].y - this.pos.y) * 2; if (q <= bd) { bd = q; k = i; } } if (k < 0) return null; let c = T[k]; for (let i = Math.min(T.length - 1, k + 7); i > k; i--) if (this.game.mate.walk(this.pos.x, this.pos.y, this.pos.z, T[i].x, T[i].z)) { c = T[i]; break; } if (c === T[k] && bd < 1 && k < T.length - 1) c = T[k + 1]; return (this.cr = c); }
  // he cannot get there: he turns up beside the player while nobody is looking
  lost(dt, pl, d) {
    if ((this.jamT += dt) > 0.8) { const m = this.mk ? this.mk.distanceTo(this.pos) : 9; (this.mk || (this.mk = new THREE.Vector3())).copy(this.pos); this.jamT = 0; this.jam = this.going && m < 0.3 ? this.jam + 1 : d > 22 || Math.abs(this.pos.y - pl.pos.y) > 2.5 ? this.jam + 0.5 : 0; }
    if ((d > 55 || this.jam > 3) && pl.onGround && !pl.climb && !pl.vault && (d > 80 || !this.game.mate.inView(this.pos))) this.warp(true);
  }
  warp(unseen) {
    const g = this.game, pl = g.player, p = pl.pos; let best = null, bs = 1e9;
    for (const r of [9, 6.5, 4.5, 3, 2, 1.4]) for (const o of [0.6, -0.6, 0, 1.1, -1.1, 1.7, -1.7]) {
      const a = pl.yaw + o, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (!this.clear(pl, x, z)) continue; const y = g.physics.groundAt(x, z, p.y + 1.2, 0.2); _a.set(x, y, z);
      const q = Math.abs(r - (unseen ? 6.5 : 2)) * 0.5 + (unseen && g.mate.inView(_a) ? 20 : 0); if (q < bs) { bs = q; best = _a.clone(); }
    }
    if (!best || unseen && bs >= 20) { if (unseen !== true || !best) return false; return false; }
    this.pos.copy(best); this.vel.set(0, 0, 0); this.yaw = this.fy = pl.yaw; this.speed = 0; this.trail.length = 0; this.jam = 0; this.path = null; this.jump = null; this.set = null; this.onGround = true; this.fresh = true; return true;
  }

  // ---- out at a man ----
  work(dt, pl) {
    const g = this.game, b = this.man, s = this.s; s.mood = 'work';
    if (!b || !b.alive || b.grab || b.prisoner) { this.letGo(); this.state = 'heel'; this.roamT = 4; this.roam = [0, 0]; this.heel(dt, pl); return; } // (dealt with)
    if (b.state === 'combat' || this.t > LONG) { this.call(true); this.heel(dt, pl); return; }
    const dx = b.pos.x - this.pos.x, dz = b.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    // The place he wants: past the man, seen from the player, so that turning to the dog he turns his back on him
    let ax = b.pos.x - pl.pos.x, az = b.pos.z - pl.pos.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
    if (!this.spot || (this.spotT -= dt) <= 0) {
      this.spotT = rnd(1.3, 2.8); this.spot = null; const a0 = Math.atan2(ax, az), r = this.state === 'go' ? 2.3 : rnd(1.9, 2.7), w = rnd(-0.6, 0.6);
      for (const o of [w, -w, 0, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, 2.7, -2.7]) for (const k of [1, 0.75]) { if (this.spot) break; const a = a0 + o, x = b.pos.x + Math.sin(a) * r * k, z = b.pos.z + Math.cos(a) * r * k; if (g.mate.walk(b.pos.x, b.pos.y, b.pos.z, x, z) && !this.deep(x, z)) this.spot = [Math.sin(a) * r * k, Math.cos(a) * r * k]; }
      if (!this.spot) this.spot = [ax * 1.6, az * 1.6];
      this.dash = this.state === 'bay' && R() < 0.45 ? 0.5 : 0;
    }
    const x = b.pos.x + this.spot[0], z = b.pos.z + this.spot[1], left = Math.hypot(x - this.pos.x, z - this.pos.z);
    if (this.state === 'go') {
      if (d < this.best - 0.5) { this.best = d; this.bestT = this.t; }
      if (this.t - this.bestT > 5) { // no way there that he can find: if nobody is looking he has found one after all
        _a.set(x, g.physics.groundAt(x, z, b.pos.y + 0.8, 0.2), z); if (!g.mate.inView(_a) && !g.mate.inView(this.pos)) { this.pos.copy(_a); this.speed = 0; this.fresh = true; this.bestT = this.t; } else { this.call(true); g.hud.toast('The dog cannot get to him', 2); return; }
      }
      if (d < NOTICE && !b.k9 && Math.abs(b.pos.y - this.pos.y) < 3) { if (b.script) b.script.abort(); b.sky = null; b.k9 = this; b.dogT = 0; b.dogSay = 0.5; b.lured = false; b.coin = null; this.from = { x: b.pos.x, z: b.pos.z }; }
      // round him, not through him
      let gx = x, gz = z; if (d < 6 && left > 1.2) { const c = (dx * (x - this.pos.x) + dz * (z - this.pos.z)) / (left * (d || 1)); if (c > 0.8 && left > d) { const w = (dx * (z - this.pos.z) - dz * (x - this.pos.x)) > 0 ? -1 : 1; gx = b.pos.x - dz / d * 1.9 * w; gz = b.pos.z + dx / d * 1.9 * w; } }
      this.toward(dt, gx, gz, d < 6 ? 6 : TOP, d < 8); if (d < NOTICE) { s.mood = 'angry'; this.bay(b, 0.7); }
      if (left < 0.8 && b.k9) { this.state = 'bay'; this.spotT = rnd(1.5, 2.5); }
      return;
    }
    // baying at him: stands off a couple of metres, darts in and out, changes sides, never still for long
    s.mood = 'angry'; this.faceTo = Math.atan2(-dx, -dz); this.watch(b.pos.x, b.pos.z, b.pos.y + 1.3);
    if (this.dash > 0) { this.dash -= dt; const inn = this.dash > 0.22; s.lunge = inn ? 1 : 0; this.slide(dt, inn && d > 1.25 ? dx / d : -dx / d, inn && d > 1.25 ? dz / d : -dz / d, inn ? 3.6 : 2.4); }
    else if (left > 0.45 || d < 1.3) this.slide(dt, (x - this.pos.x) / (left || 1), (z - this.pos.z) / (left || 1), clamp(left * 3, 1.0, 3.4)); else { this.speed = damp(this.speed, 0, 10, dt); this.vel.x = damp(this.vel.x, 0, 12, dt); this.vel.z = damp(this.vel.z, 0, 12, dt); this.settle(dt); }
    if (d > 7) this.state = 'go', this.best = 1e9, this.bestT = this.t;
    this.bay(b, 1);
  }
  bay(b, k) { // real barks, in bursts, with a growl in between
    if (this.barkCd > 0) return; const A = this.game.audio;
    if (!(this.burst > 0)) { this.burst = 2 + ((R() * 5) | 0); if (R() < 0.35 && k === 1) { A.dogGrowl(this.pos); this.barkCd = rnd(0.7, 1.0); return; } }
    this.burst--; A.dogBark(this.pos); this.model.bark(); this.barkCd = this.burst > 0 ? rnd(0.30, 0.55) : rnd(0.8, 1.7);
  }

  // ---------------- his legs ----------------
  // Towards a place, running the way he faces, as a dog does: he curves round, he does not step sideways. `direct`: no need to look for a way through a base
  toward(dt, x, z, v, direct) {
    const P = this.game.physics; let mx = x - this.pos.x, mz = z - this.pos.z; const left = Math.hypot(mx, mz);
    if (!direct) [mx, mz] = Soldier.prototype.heading.call(this, { x, y: this.man ? this.man.pos.y : this.pos.y, z }); else { mx /= left || 1; mz /= left || 1; }
    if (!mx && !mz) { this.rest(dt); return; }
    const probe = clamp(this.speed * 0.22, 0.7, 1.7), hit = (a, b, r = probe) => P.blockedAt(this.pos.x + a * r, this.pos.z + b * r, this.pos.y, 0.26) || this.deep(this.pos.x + a * r, this.pos.z + b * r);
    if ((this.turnT = (this.turnT || 0) - dt) > 0) { mx = this.tx; mz = this.tz; }
    else if (hit(mx, mz)) {
      if (this.over(mx, mz, left)) return;
      const a0 = Math.atan2(mx, mz), w = this.way || 1; for (const o of [0.5, -0.5, 0.95, -0.95, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5]) { const a = a0 + o * w, u = Math.sin(a), k = Math.cos(a); if (!hit(u, k)) { mx = this.tx = u; mz = this.tz = k; this.turnT = 0.16; if (o < 0) this.way = -w; break; } }
    }
    this.faceTo = Math.atan2(-mx, -mz); const off = Math.abs(angleWrap(this.faceTo - this.yaw)); let sp = v * clamp(1.25 - off * 0.8, 0.12, 1); if (direct && left < 3) sp = Math.min(sp, Math.max(0.8, Math.sqrt(2 * 7 * left)));
    const k = sp - this.speed; this.speed += clamp(k, -14 * dt, (this.speed < 4 ? 10 : 6.5) * dt); this.step(dt);
  }
  step(dt) { this.vel.x = -Math.sin(this.yaw) * this.speed; this.vel.z = -Math.cos(this.yaw) * this.speed; this.settle(dt); }
  // sideways and backwards, face to face with a man
  slide(dt, ux, uz, v) { const P = this.game.physics; if (P.blockedAt(this.pos.x + ux * 0.5, this.pos.z + uz * 0.5, this.pos.y, 0.26) || this.deep(this.pos.x + ux * 0.6, this.pos.z + uz * 0.6)) { v = 0; this.spotT = Math.min(this.spotT, 0.1); } this.vel.x = damp(this.vel.x, ux * v, 11, dt); this.vel.z = damp(this.vel.z, uz * v, 11, dt); this.speed = 0; this.settle(dt); }
  settle(dt) {
    if (!this.speed && this.onGround && Math.abs(this.vel.x) + Math.abs(this.vel.z) < 0.03) { this.vel.set(0, 0, 0); if ((this.footT = (this.footT || 0) - dt) > 0) return; this.footT = 0.5; } // (standing still costs nothing)
    this.vel.y -= 20 * dt; this.game.physics.moveCharacter(this, dt);
  }
  // Something low in the way: over it in one leap, if there is ground on the other side
  over(mx, mz, left) {
    const g = this.game, P = g.physics; if (this.speed < 1.5 && !this.busy && this.jam < 1 || left < 1.2 || !this.onGround) return false;
    for (const r of [2.2, 2.9, 3.6]) {
      const x = this.pos.x + mx * r, z = this.pos.z + mz * r, y = P.groundAt(x, z, this.pos.y + 1.25, 0.2); if (Math.abs(y - this.pos.y) > 1.2 || P.blockedAt(x, z, y, 0.3) || this.deep(x, z)) continue; let high = Math.max(y, this.pos.y), ok = true;
      for (let q = 0.4; q < r && ok; q += 0.3) { const u = this.pos.x + mx * q, w = this.pos.z + mz * q, h = P.groundAt(u, w, this.pos.y + 1.25, 0.1); high = Math.max(high, h); if (P.blockedAt(u, w, Math.max(h, this.pos.y + 0.75), 0.2)) ok = false; }
      if (!ok || high - this.pos.y > 1.2) continue;
      this.jump = { t: 0, dur: clamp(r / 5.6, 0.42, 0.66), from: this.pos.clone(), to: new THREE.Vector3(x, y, z), up: Math.max(0.28, high + 0.12 - Math.min(this.pos.y, y) - Math.abs(y - this.pos.y) / 2) }; this.yaw = Math.atan2(-mx, -mz); this.speed = Math.max(this.speed, 4.5); return true;
    }
    return false;
  }
  fly(dt) { const J = this.jump, k = Math.min(1, (J.t += dt / J.dur)); this.pos.lerpVectors(J.from, J.to, k); this.pos.y += J.up * 4 * k * (1 - k) * 1.0; this.s.air = k; this.s.mood = 'work'; this.vel.set((J.to.x - J.from.x) / J.dur, 0, (J.to.z - J.from.z) / J.dur); if (k >= 1) { this.jump = null; this.s.air = -1; this.onGround = true; this.vel.y = 0; this.path = null; this.game.audio.land && this.busy === false && 0; } }

  draw(dt) {
    const g = this.game, s = this.s, M = this.model, was = this.yaw; if (!this.jump) s.air = -1;
    if (this.faceTo !== null) { const w = this.busy ? 9 : 6, top = this.state === 'bay' ? 6.5 : this.speed > 5 ? 4 : 5; this.yaw += clamp(angleWrap(this.faceTo - this.yaw) * w, -top, top) * dt; }
    s.turn = damp(s.turn, angleWrap(this.yaw - was) / dt, 12, dt); const f = -(this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw)), side = Math.hypot(this.vel.x, this.vel.z); s.v = Math.abs(f) > side * 0.5 ? f : side * (f < 0 ? -1 : 1);
    const cam = g.camera.position, d2 = this.pos.distanceToSquared(cam), near = d2 < 0.5; M.root.visible = !near && d2 < 170 * 170; // (never filling the picture)
    if (this.fresh) { this.fresh = false; this.y = this.pos.y; } this.y = this.jump ? this.pos.y : damp(this.y ?? this.pos.y, this.pos.y, 18, dt); M.root.position.set(this.pos.x, this.y, this.pos.z); M.root.rotation.y = this.yaw;
    if (M.root.visible) M.update(dt, s);
    if (s.mood === 'easy' && d2 < 36 && (this.pantT = (this.pantT || 0) - dt) <= 0) { this.pantT = 1.95; g.audio.dogPant(this.pos); }
  }
}
