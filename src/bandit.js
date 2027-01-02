// BANDIT: the men of the two friendly posts (outpost.js). One crew of them, set out at whichever post the player is near: lookouts on
// the towers, sentries at the gate, a pair walking the wall, men at the map table, at the mortars, among the vehicles and by the
// fire. They are in neither game.bots nor game.actors, as the teammate (mate.js), so nothing the player does can harm them; but
// Corvane's men do see them (soldier.js foe) and the two sides shoot it out. Now and then two or three of Corvane's come looking for
// the post while the player is there: the lookouts call it, everybody goes to the wall, and any help is welcome.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { Soldier } from './soldier.js';
import { WEAPONS, fireWeapon } from './weapons.js';
import { seeThrough } from './physics.js';
import { bearing } from './mate.js';
import { angleWrap, clamp, damp } from './util.js';

const GUN = 'ar', R = Math.random, rnd = (a, b) => a + R() * (b - a), any = (L) => L[(R() * L.length) | 0];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const NEAR = 210, FAR = 260; // metres from a post: closer than this its men are out, further than that they are put away
const SEE = 95; // how far off they take on an enemy
const outfit = (o) => ({ military: true, noHeal: true, skin: '#b98a66', hair: '#241a12', beard: 0.3, shell: '#57654c', shellCam: 0.25, scarf: ['#56775a', '#435f47'],
  kit: { torso: '#69745a', cuff: '#98a283', vest: '#57654b', vc: 0.22, pouch: '#617056', poc: 0.3, pants: '#c4d0b4', web: '#38452f', strap: '#2b3526', glove: '#262723', boot: '#4a4032', belt: '#2c3527', knee: '#38452f' }, ...o });
// a few faces; the green about the neck and on the helmet is what tells them from Corvane at a glance
export const LOOKS = [outfit({ key: 'bandit0' }), outfit({ key: 'bandit1', skin: '#8c6a55', beard: 0.7, gaiter: true, mask: '#4f6d53' }), outfit({ key: 'bandit2', skin: '#d8ab86', hair: '#6a4a2c', beard: 0 }), outfit({ key: 'bandit3', skin: '#6d5344', beard: 0.2 })];
// off duty, or hurt: no helmet, no vest, no pack
const BARE = (o, glove = o.skin) => { const f = outfit({ light: true, ...o }); f.kit = { ...f.kit, glove }; return f; }, LIGHT = [BARE({ key: 'bandit4', cut: 1, eyes: '#5b6f78', skin: '#c6926d', hair: '#2b1d13', beard: 0.15 }), BARE({ key: 'bandit5', cut: 0, skin: '#80604c', hair: '#15100c', beard: 0.6 }), BARE({ key: 'bandit6', cut: 1.5, eyes: '#5f7a5a', skin: '#dcb190', hair: '#7a5530', beard: 0 }), BARE({ key: 'bandit7', cut: 0.6, skin: '#a87a5c', hair: '#1c140e', beard: 0.3 }, '#4f7ba6'), BARE({ key: 'bandit8', cut: 0.3, skin: '#d2a37e', hair: '#5a3d22', beard: 0.4 }), BARE({ key: 'bandit9', cut: 0.3, asleep: true, skin: '#d2a37e', hair: '#5a3d22', beard: 0.4 })], WEAR = { sleep: [5], eat: [0, 1], count: [2], lie: [4], tend: [3] };
const NAMES = ['Lieutenant Aren', 'Sergeant Tamsin', 'Corporal Dov', 'Ilse', 'Marek', 'Joss', 'Petra', 'Tobin', 'Halla', 'Rook', 'Brannoch', 'Sefa', 'Corporal Wynn', 'Odell', 'Teska', 'Lukan', 'Mirren', 'Dace'];
const HELLO = {
  gate: ['Reaper. Good to see you. Come on in.', 'You\'re clear, Reaper. Gate\'s open.', 'Hold your fire, it\'s Reaper!'],
  tower: ['All quiet from up here.', 'On a clear night I can see the lights of home. That\'s why I ask for this post.'],
  ops: ['We count eighteen Corvane sites. We can hold a wall. You can walk through theirs.', 'Corvane still thinks we\'re a rumour. Let\'s keep it that way.', 'Mark a target from your drone and we\'ll put mortars on it.', 'I heard about your two men. I\'m sorry. We drink to them here, when there is something to drink.'],
  mortar: ['Tubes are laid and the crew is awake. Just call.', 'You mark it, we hit it.'],
  yard: ['Take any vehicle you need. Bring it back in one piece.', 'She\'s fuelled up. Help yourself.'],
  rig: ['Pumps are turning again. That\'s Veyra\'s oil now.', 'Watch the edge, Reaper. It\'s a long way down.', 'Nobody told me about the ladders.', 'They want these rigs back. They can swim for them.'],
  ruin: ['My grandmother was married in front of that arch. Before all this.', 'Mind where you put your feet, Reaper. Some of it is two thousand years old.', 'First count is done. It\'s all from our own depots. All of it.', 'We don\'t smoke near the crates. You\'d be surprised who needs telling.'],
  seat: ['Sit down a minute. The fire\'s free.', 'Coffee\'s terrible. The company\'s all right.', 'My wife\'s in Port Asher. She thinks I\'m on an exercise.'],
  eat: ['It\'s stew. Don\'t ask what\'s in it.', 'Pull up a chair, Reaper. There\'s plenty.', 'First hot meal in three days.'],
  sleep: ['Mmf... five more minutes.', '...not my watch...'],
  count: ['Forty-one, forty-two... now I\'ve lost count.', 'Somebody\'s been at the ration packs again.', 'If you take anything, tell me, so I can write it down.'],
  tend: ['Clean through the thigh. The leg will be fine.', 'Hold still, I said. Not you, Reaper.', 'If you\'re bleeding, do it outside. I\'ve just cleaned up.'],
  lie: ['Looks worse than it is.', 'Two days and I\'m back on the wall. The medic says ten.', 'Get one of them for me, Reaper.'],
  walk: ['Wall\'s sound. Nothing moving out there.', 'Eat something while you\'re here, Reaper.', 'They come sniffing round now and then. Two or three at a time.'],
};

export class Bandit extends Actor {
  constructor(game, i) {
    super(game, { name: 'Bandit', outfit: LOOKS[i % LOOKS.length] });
    this.mate = true; this.bandit = true; this.weapon = { kind: 'weapon', id: GUN, rarity: 0, mag: WEAPONS[GUN].mag }; this.R = { health: 100, run: 5 }; this.rng = R; this.prof = { react: 1 };
    this.seed = R() * 100; this.stride = 0.93 + R() * 0.14; this.yawV = 0; this.look = this.leanF = this.leanR = 0; this.point = new THREE.Vector3(); this.lastPos = new THREE.Vector3(); this.orders = { type: 'post' }; this.side = R() < 0.5 ? 1 : -1; this.nameOf = NAMES[i % NAMES.length]; this.saidAt = -99; this.on = false;
    this.setHeld('rifle', this.weapon);
  }
  get calm() { return this.state === 'calm'; }
  get armed() { return true; }
  takeDamage() { return { shield: false, killed: false }; }
  rayHit() { return null; }
  put(post) {
    const w = WEAR[post.role]; this.model.wear(w ? LIGHT[w[this.game.bandit.men.indexOf(this) % w.length]] : LOOKS[this.game.bandit.men.indexOf(this) % LOOKS.length]);
    this.post = post; this.orders = { type: post.role === 'tower' ? 'tower' : 'post' }; this.pos.set(post.x, this.game.physics.groundAt(post.x, post.z, post.y + 0.6, 0.2), post.z); this.yaw = this.yaw0 = post.yaw; this.vel.set(0, 0, 0); this.lastPos.copy(this.pos); this.yawV = 0;
    this.state = 'calm'; this.foe = null; this.spot = null; this.i = 0; this.on = true; this.path = null; this.stuckT = 0; this.detourT = 0; this.stepT = 0; this.repathT = 0; this.fireCd = this.aimT = this.reloadT = this.burst = 0; this.foeT = R(); this.lookT = 0; this.onGround = true; this.jams = 0; this.sat = post.role === 'seat' || !!post.job; this.at = post; this.slide = null; this.leanF = this.leanR = 0;
    if (post.job) { this.pos.y = post.y; this.i = 1; this.jobT = rnd(12, 40); this.round = true; }
  }
  away() { this.on = false; this.model.root.visible = false; this.foe = null; }
  sees(b, far = SEE) {
    if (b.pos.distanceToSquared(this.pos) > far * far) return false; const P = this.game.physics; _a.set(this.pos.x, this.pos.y + 1.6, this.pos.z);
    for (const k of [1, 0]) { if (k) b.chest(_b); else { b.eye(_b); _b.y += 0.05; } _d.copy(_b).sub(_a); const l = _d.length(); if (!P.raycast(_a, _d.divideScalar(l || 1), l - 0.3, seeThrough) && !this.game.campaign.smokeBlocks(_a, _b)) { this.aimHead = !k; return true; } }
    return false;
  }
  update(dt) {
    const g = this.game, B = this.crew || g.bandit, s = this.animState, P = this.post; this.go = null; this.led = false; this.face = null; this.wantCrouch = false; this.aiming = false; this.fireCd -= dt; this.repathT -= dt;
    if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) this.weapon.mag = WEAPONS[GUN].mag;
    if (!P.still && (this.foeT -= dt) <= 0) { this.foeT = 0.35 + R() * 0.2; const was = this.foe; this.foe = null; let bd = 1e9; for (const b of B.near) { const d = b.pos.distanceTo(this.pos) - (b === was ? 15 : 0); if (d < bd && (b.state === 'combat' || d < 52) && this.sees(b)) { bd = d; this.foe = b; } } if (this.foe && this.foe !== was) { this.aimT = rnd(0.5, 1.3); if (!was) B.contact(this.foe, this); } }
    if (this.foe && !this.foe.alive) this.foe = null;
    const war = B.war && !P.still, tower = P.role === 'tower';
    if (war || this.foe) { // to the wall, or whatever he is at already
      if (this.sat && P.off) { this.hop(P.off); if (P.job === 'sleep') this.model.wear(LIGHT[4]); } // (up from the table, or out of bed)
      this.state = 'combat'; this.sat = this.round = false; const q = tower || P.role === 'gate' ? P : this.spot || (this.spot = B.place(this)), far = Math.hypot(q.x - this.pos.x, q.z - this.pos.z);
      if (far > 0.7) this.go = { x: q.x, z: q.z, speed: far > 3 ? this.pace || 4.6 : 2, away: far > 4 }; const t = this.foe ? this.foe.pos : B.at; if (!this.go || this.foe) this.face = Math.atan2(-(t.x - this.pos.x), -(t.z - this.pos.z));
      this.aiming = !this.go; if (this.foe) this.fight(dt); else if (!this.go) this.wantCrouch = !tower && Math.sin(g.time * 0.35 + this.seed) > 0.1;
      if (this.reloadT > 0 && !this.go) this.wantCrouch = true;
    } else {
      this.state = 'calm'; this.spot = null; const pl = g.player, dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (P.job) this.work(dt); else if (P.role === 'walk') this.walk(); else if (Math.hypot(P.x - this.pos.x, P.z - this.pos.z) > (this.sat ? 9 : 0.6)) { this.go = { x: P.x, z: P.z, speed: 1.5, near: true }; } else if (P.role === 'seat') { if (!this.sat) { this.sat = true; this.vel.set(0, 0, 0); } }
      if (!this.go && !this.sat && !P.job) { if ((this.lookT -= dt) <= 0) { this.lookT = rnd(3, 8); this.glance = P.role === 'ops' || P.role === 'mortar' ? rnd(-0.25, 0.25) : rnd(-0.9, 0.9); } this.face = P.yaw + (this.glance || 0); }
      // somebody walks up: a look, and a word
      if (d < 4.2 && Math.abs(pl.pos.y - this.pos.y) < 1.6 && pl.alive && !pl.riding) { if (!this.go && !this.sat && !this.led && !P.job) this.face = Math.atan2(-dx, -dz); B.greet(this, d); }
    }
    if (this.led) this.lastPos.copy(this.pos); else if (!this.sat) this.move(dt); else { const q = this.at; this.pos.x = q.x; this.pos.z = q.z; if (P.job) { this.pos.y = q.y; this.vel.set(0, 0, 0); this.leanF = this.leanR = 0; } this.yaw = q.yaw; this.look = damp(this.look, 0.5 * Math.sin(g.time * 0.23 + this.seed), 2, dt); }
    let pw = 0; if (this.foe) { this.eye(_a); this.foe.chest(_b); pw = Math.atan2(_b.y - _a.y, Math.hypot(_b.x - _a.x, _b.z - _a.z) || 1); } else if (tower) pw = -0.08; this.pitch = damp(this.pitch, pw, 9, dt);
    const cam = g.camera.position, d2 = (this.pos.x - cam.x) ** 2 + (this.pos.z - cam.z) ** 2, hs = Math.hypot(this.vel.x, this.vel.z), rl = this.reloadT > 0 ? clamp(1 - this.reloadT / WEAPONS[GUN].reload, 0, 1) : -1;
    const act = this.calm && P.job ? this.doing || (this.doing = { seed: this.seed }) : null; // what his hands are at (chores.js)
    if (act) { act.kind = this.sat ? P.job : P.job === 'count' ? 'carry' : null; act.time = g.time; const dx = g.player.pos.x - this.pos.x, dz = g.player.pos.z - this.pos.z, a = angleWrap(Math.atan2(-dx, -dz) - this.yaw); act.see = Math.hypot(dx, dz) < 4 && Math.abs(a) < 1.25 && Math.abs(g.player.pos.y - this.pos.y) < 2 ? a : null; const o = P.job === 'tend' && B.men.find((m) => m.on && m.post.job === 'lie'); act.of = o ? o.model : null; if (P.job === 'lie') act.see = null; }
    s.act = act && act.kind ? act : null; this.script = !!(this.sat && P.job);
    s.weapon = this.sat || act || P.role === 'ops' && this.calm && !this.go ? 'none' : 'rifle'; if (s.weapon === 'none') this.setHeld(null); else this.setHeld('rifle', this.weapon);
    s.use = this.sat && !P.job ? { kind: 'rest', seat: true, t: 0.5, time: g.time + this.seed, task: true } : null; s.low = this.calm; s.ready = this.aiming ? 1 : 0; s.sprint = hs > 3.8 && !this.aiming; s.reloading = rl >= 0; if (this.gun) { this.gun.pose(rl, g.time - (this.shotAt ?? -9), true); this.gun.takeDrop(); }
    this.model.root.visible = d2 < (P.job && this.sat ? 70 : Math.min(320, g.scene.fog.far)) ** 2 && (d2 > 0.62 * 0.62 || Math.abs(this.pos.y + 1 - cam.y) > 1.4); this.updateModel(dt);
  }
  // at his chore: to his place at it if he is not there, and in the one who counts, on to the next locker when he is done with this one
  work(dt) {
    const P = this.post, W = P.way; if (this.sat) { if (W && (this.jobT -= dt) <= 0) { this.sat = false; this.i = (this.i + 1) % W.length; } return; }
    if (W && this.round) { // the round itself, a step at a time: up to a locker facing it, a step back from it, along the aisle
      const q = W[this.i], dx = q.x - this.pos.x, dz = q.z - this.pos.z, l = Math.hypot(dx, dz), from = W[(this.i + W.length - 1) % W.length], pl = this.game.player.pos; this.pos.y = q.y;
      if (l < 0.03) { if (q.work) { this.at = q; this.sat = true; this.jobT = rnd(30, 45); this.vel.set(0, 0, 0); } else this.i = (this.i + 1) % W.length; return; }
      const f = q.work ? q.yaw : from.work ? from.yaw : Math.atan2(-dx, -dz), off = angleWrap(f - this.yaw); this.yaw += clamp(off, -2.4 * dt, 2.4 * dt); this.yawV = 0; this.look = damp(this.look, clamp(off, -0.8, 0.8), 6, dt);
      const shut = (pl.x - this.pos.x) * dx + (pl.z - this.pos.z) * dz > 0 && Math.hypot(pl.x - this.pos.x, pl.z - this.pos.z) < 0.85 && Math.abs(pl.y - this.pos.y) < 1.5, v = Math.abs(off) > 0.35 || shut ? 0 : Math.min(q.work || from.work ? 0.6 : 1.15, l * 3 + 0.12);
      const s = damp(Math.hypot(this.vel.x, this.vel.z), v, 7, dt), m = Math.min(l, s * dt); this.vel.set(dx / l * s, 0, dz / l * s); this.pos.x += dx / l * m; this.pos.z += dz / l * m; this.leanF = this.leanR = 0; this.onGround = true; this.led = true; return;
    }
    const q = W ? W[0] : P.off || P, d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z); if (d > (W ? 0.45 : 0.2)) { this.go = { x: q.x, z: q.z, speed: 1.3, near: true }; return; }
    if (W) { this.round = true; this.i = 0; return; } // (back from somewhere else, in the aisle again)
    this.face = q.yaw; if (Math.abs(angleWrap(this.yaw - q.yaw)) > 0.12) return; // round to it first
    this.at = P; this.hop(P); this.sat = true; this.jobT = rnd(30, 45); if (P.job === 'sleep') this.model.wear(LIGHT[5]);
  }
  // from where he is to a place a step away, seen to go there
  hop(q) { this.slide = { k: 1, by: new THREE.Vector3(this.pos.x - q.x, this.pos.y - q.y, this.pos.z - q.z) }; this.pos.set(q.x, q.y, q.z); this.vel.set(0, 0, 0); this.path = null; }
  walk() {
    const L = this.post.loop, p = L[this.i % L.length], lead = this.post.lead;
    if (lead && lead.on) { const x = lead.pos.x + Math.sin(lead.yaw) * 1.9 + Math.cos(lead.yaw) * 0.9, z = lead.pos.z + Math.cos(lead.yaw) * 1.9 - Math.sin(lead.yaw) * 0.9, d = Math.hypot(x - this.pos.x, z - this.pos.z); if (d > 1) this.go = { x, z, speed: d > 6 ? 3 : 1.5 }; else this.face = lead.yaw; return; }
    if ((this.waitT ?? 0) > this.game.time) { this.face = this.yaw0 + Math.sin(this.game.time * 0.8 + this.seed) * 0.9; return; }
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.1) { this.i++; this.yaw0 = this.yaw; if (R() < 0.4) this.waitT = this.game.time + rnd(3, 7); } else this.go = { x: p.x, z: p.z, speed: 1.45 };
  }
  // Steady shots in twos and threes. They hold their own; it is the player who settles it.
  fight(dt) {
    const g = this.game, b = this.foe, def = WEAPONS[GUN]; if (this.reloadT > 0 || this.fireCd > 0 || Math.hypot(this.vel.x, this.vel.z) > 2 || Math.abs(angleWrap(this.face - this.yaw)) > 0.12 || this.crouch) return;
    if ((this.aimT -= dt) > 0) return; if (this.weapon.mag <= 0) { this.reloadT = def.reload; return; } if (!this.sees(b)) { this.aimT = 0.3; return; }
    this.eye(_a); const d = _a.distanceTo(_b), tof = d / def.mv; _b.x += b.vel.x * tof; _b.z += b.vel.z * tof; _d.copy(_b).sub(_a).normalize();
    // (not past the player's head)
    const pl = g.player, px = pl.pos.x - _a.x, pz = pl.pos.z - _a.z, al = px * _d.x + pz * _d.z; if (al > 0 && al < d && Math.abs(px * _d.z - pz * _d.x) < 0.8) { this.aimT = 0.4; return; }
    if (R() > (d < 25 ? 0.12 : d < 50 ? 0.05 : 0.03) * (this.deadly || 1)) { _c.crossVectors(_d, UP).normalize(); _d.addScaledVector(_c, (R() < 0.5 ? -1 : 1) * rnd(0.55, 1.6) / d).addScaledVector(UP, rnd(-0.3, 0.8) / d).normalize(); }
    fireWeapon(g, this, _a.clone(), _d.clone(), this.weapon, { zero: d }); this.weapon.mag--; this.recoil = 0.1; this.shotAt = g.time; b.shotAtBy && b.shotAtBy(this);
    if (!(this.burst > 0)) this.burst = 2 + ((R() * 2) | 0); if (--this.burst > 0) { this.fireCd = rnd(1, 1.35) / def.rate; this.aimT = 0; } else { this.fireCd = rnd(0.9, 2.2); this.aimT = rnd(0.2, 0.6); }
  }
}
for (const k of ['move', 'heading', 'wetAt']) Bandit.prototype[k] = Soldier.prototype[k];
// not through one another, nor through the player
Bandit.prototype.spread = function (mx, mz) { const pl = this.game.player, dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, d = Math.hypot(dx, dz); if (d > 0.01 && d < 1.3) { const k = (1.3 - d) * 1.1; mx += dx / d * k - dz / d * k * 0.5 * this.side; mz += dz / d * k + dx / d * k * 0.5 * this.side; } return Soldier.prototype.spread.call(this, mx, mz); };

// The one of those men (m) an enemy (b) would shoot at: in his sight, and the nearest
export function seek(g, men, b) {
  let best = null, bd = 1e9; b.eye(_c); for (const m of men) { if (!m.on || m.crouch || m.post.still) continue; const d = m.pos.distanceTo(b.pos) - (b.foe === m ? 12 : 0); if (d > (b.state === 'combat' ? 90 : 50) || d > bd) continue; m.eye(_b); _d.copy(_b).sub(_c); const l = _d.length(); if (g.physics.raycast(_c, _d.divideScalar(l || 1), l - 0.4, seeThrough) || g.campaign.smokeBlocks(_c, _b)) continue; bd = d; best = m; } return best;
}

const CREW = 18, GAP = [150, 330], FIRST = [55, 150]; // men; seconds the player spends about a post between one probe and the next, and before the first
export class Friendlies {
  constructor(game) {
    this.g = game; this.posts = game.world.pois.filter((p) => p.cp); this.rigs = game.world.pois.filter((p) => p.crew); this.men = Array.from({ length: CREW }, (_, i) => new Bandit(game, i)); for (const m of this.men) m.group = { members: this.men };
    for (const o of LIGHT) this.men[0].model.wear(o); this.men[0].model.wear(LOOKS[0]); // (made now, not as the player walks up)
    this.here = null; this.near = []; this.at = new THREE.Vector3(); this.war = false; this.warT = -99; this.scanT = 0; this.dueT = rnd(...FIRST); this.squad = null; this.saidAt = -99; this.greeted = new Map();
  }
  get camp() { return this.here.cp || this.here.crew; }
  get team() { return this.g.campaign.probe; } // Corvane's men who come looking: three of them, kept for it, off the map otherwise (campaign.js garrison)
  say(line, rank = 1, secs = 2.8) { this.saidAt = this.g.time; this.g.hud.friend(this.here ? this.here.name.replace('CP ', '') : 'BANDIT', line, secs, rank); }
  // A blast has taken the table or the bed of whoever was at it (wreckage.js): up, and on his feet from now on; the wounded man lies on the ground.
  shaken(p, r) {
    for (const m of this.men) { const P = m.post; if (!m.on || !P || !P.job || Math.hypot(m.pos.x - p.x, m.pos.z - p.z) > r || Math.abs(m.pos.y - p.y) > 6) continue; const q = P.off || (P.way ? P.way[0] : P), y = this.g.physics.groundAt(q.x, q.z, m.pos.y + 0.6, 0.2);
      if (P.still) { m.post = m.at = { ...P, y }; continue; } if (m.sat && P.job === 'sleep') m.model.wear(LIGHT[4]); if (m.sat && P.off) m.hop({ ...q, y }); m.post = { x: q.x, z: q.z, y, yaw: P.yaw, role: 'yard' }; m.sat = m.round = false; }
  }
  reset() { for (const m of this.men) if (m.on) m.away(); this.here = null; this.near.length = 0; this.war = false; this.recall(); this.dueT = rnd(...FIRST); }
  set(p) {
    this.here = p; const c = this.camp, L = [...c.posts, { ...c.loop[0], y: p.h, yaw: 0, role: 'walk', loop: c.loop }]; L.push({ ...L[L.length - 1], z: L[L.length - 1].z + 1.6, lead: this.men[L.length - 1] });
    this.men.forEach((m, i) => (L[i] ? m.put(L[i]) : m.away())); this.near.length = 0; this.war = false; this.scanT = 0;
  }
  // the first word about an enemy, from whoever saw him
  contact(b, by) {
    const g = this.g; this.at.copy(b.pos); this.warT = g.time; if (this.war) return; this.war = true; this.began = g.time;
    if (g.player.pos.distanceTo(by.pos) < 260 && g.time - this.saidAt > 5) { const n = this.near.length; this.say(`Contact, ${bearing(b.pos, by.pos)}! ${n > 1 ? `${['', '', 'Two', 'Three'][n] || 'Several'} of them` : 'One man'}. To the wall!`, 2, 3.2); }
  }
  // a place at the wall that faces the enemy and has nobody at it
  place(m) { let best = this.camp.rows[0], s = 1e9; for (const r of this.camp.rows) { const dx = this.at.x - r.x, dz = this.at.z - r.z, l = Math.hypot(dx, dz) || 1, k = -(dx * r.dx + dz * r.dz) / l * 40 + Math.hypot(r.x - m.pos.x, r.z - m.pos.z) + (this.men.some((o) => o !== m && o.spot === r) ? 60 : 0); if (k < s) { s = k; best = r; } } return best; }
  greet(m, d) {
    const t = this.g.time; if (t - this.saidAt < 9 || t - (m.saidAt ?? -99) < 75 || d > 3.4) return; m.saidAt = this.saidAt = t; const L = HELLO[m.post.role] || HELLO.walk, k = m.post.role, i = (this.greeted.get(k) ?? ((R() * L.length) | 0)) % L.length; this.greeted.set(k, i + 1); this.g.hud.friend(m.nameOf, L[i], 3, 0);
  }
  // Somebody of theirs in the open near enough for an enemy to see and shoot at (soldier.js)
  target(b) { if (!this.here || Math.hypot(b.pos.x - this.here.x, b.pos.z - this.here.z) > SEE + 30) return null; return seek(this.g, this.men, b); }

  // ---- a probe: two or three men who come up on the post across country ----
  send(n = R() < 0.5 ? 2 : 3) {
    const T = this.team, p = this.here, g = this.g, W = g.world, pl = g.player; if (!T || !p || p.sea || this.squad) return false; let at = null, bs = -1e9;
    for (let i = 0; i < 60; i++) { // from the land side or along the shore, out of the player's sight, with a way in on foot
      const a = R() * Math.PI * 2, r = rnd(95, 118), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = W.heightAt(x, z); if (W.inWater(x, z, y + 0.2) || y < 1.2 || g.physics.blockedAt(x, z, y + 0.3, 0.8)) continue;
      let wet = false; for (let k = 0.1; k < 0.75 && !wet; k += 0.05) { const u = x + (p.x - x) * k, v = z + (p.z - z) * k; wet = W.heightAt(u, v) < 1; } if (wet) continue;
      const d = Math.hypot(x - pl.pos.x, z - pl.pos.z); if (d < 75) continue; _a.set(x, y + 1.2, z); const c = g.camera, seen = _c.copy(_a).project(c).z < 1 && Math.abs(_c.x) < 1.1 && Math.abs(_c.y) < 1.2; _d.copy(_a).sub(c.position); const l = _d.length(), open = seen && !g.physics.raycast(c.position, _d.divideScalar(l), l - 1, seeThrough), s = (open ? -100 : 0) + R() * 10; if (s > bs) { bs = s; at = { x, z, a, y }; }
    }
    if (!at || bs < -50) return false; const G = T.group; G.hot = false; G.searchUntil = G.waryUntil = -1; G.wipedAt = 0; const pts = []; for (let k = 0; k < 7; k++) { const a = at.a + Math.sin(k * 0.9) * 0.55, r = k ? 48 - (k % 2) * 5 : 60, q = g.campaign.openGround({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r }); if (W.heightAt(q.x, q.z) > 1) pts.push(q); } if (!pts.length) return false;
    T.men.forEach((s, i) => { if (i >= n) return; const q = g.campaign.openGround({ x: at.x + i * 1.7, z: at.z + i * 0.8 }); s.reserve = false; s.deploy(q.x, q.z, g.physics.groundAt(q.x, q.z, W.heightAt(q.x, q.z) + 1, 0.3), Math.atan2(q.x - p.x, q.z - p.z), G, { type: 'patrol', points: pts, i: 0, lead: i ? T.men[0] : null, place: i }); });
    this.squad = { n, at: g.time, down: 0 }; return true;
  }
  recall() { if (!this.squad) return; for (const s of this.team.men) { s.reserve = true; if (s.alive) { s.alive = false; s.mode = 'off'; s.model.root.visible = false; } } this.squad = null; }

  update(dt) {
    const g = this.g, pl = g.player; let p = null, bd = NEAR; for (const q of this.posts) { const d = Math.hypot(q.x - pl.pos.x, q.z - pl.pos.z); if (d < bd) { bd = d; p = q; } }
    // the oil rigs, once taken: theirs, from the first time the player is out of sight of them
    for (const q of this.rigs) { const b = q.base, d = Math.hypot(q.x - pl.pos.x, q.z - pl.pos.z); if (!b.won || b.again) { q.held = false; continue; } if (!q.held) { if (d < FAR && g.time > 5) continue; q.held = true; } if (d < bd) { bd = d; p = q; } }
    const H = this.here, far = H ? Math.hypot(H.x - pl.pos.x, H.z - pl.pos.z) : 1e9;
    if (p && p !== H) { this.recall(); this.set(p); } else if (H && !p && far > FAR) { for (const m of this.men) if (m.on) m.away(); this.here = null; this.near.length = 0; this.war = false; this.recall(); this.dueT = Math.max(this.dueT, rnd(...FIRST)); }
    if (!this.here) return;
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.4; const c = this.here; this.near = g.bots.filter((b) => b.alive && b.mode === 'ground' && !b.reserve && Math.hypot(b.pos.x - c.x, b.pos.z - c.z) < 26 + SEE); }
    if (this.men.some((m) => m.on && m.foe)) this.warT = g.time;
    if (this.war && g.time - this.warT > 9) { this.war = false; if (far < 140 && g.time - this.began > 6) { const helped = this.squad && this.squad.mine; this.say(any(this.near.some((b) => b.state === 'combat' || b.state === 'search') ? ['They\'ve pulled back. Stay sharp.'] : helped ? ['Clear. Good shooting, Reaper.', 'That\'s all of them. We owe you one, Reaper.'] : ['Clear. Back to your posts.', 'All clear. Good work, everyone.']), 1); } }
    // the next visit of theirs: only counted down while the player is about the place, on foot or not, and nobody is at it already
    const S = this.squad; if (S) { const live = this.team.men.filter((s) => s.alive).length; if (!live) { this.squad = null; this.dueT = rnd(...GAP); } else if (g.time - S.at > 240 && !this.war) this.recall(); }
    else if (far < 95 && pl.alive && !this.war && !this.near.length && !pl.rest && (this.dueT -= dt) <= 0 && !this.send()) this.dueT = 12;
    if (this.war && far < 60 && (g.time - pl.lastShot < 8 || g.time - this.began > 40)) pl.firedOn = g.time; // (it is his teammate's fight as well: mate.js)
    for (const m of this.men) if (m.on) m.update(dt);
  }
  killed(b, by) { if (this.squad && this.team.men.includes(b) && by && by.isPlayer) this.squad.mine = (this.squad.mine || 0) + 1; }
}
