// The enemy: Corvane, the private security company holding the island. Soldiers stand guard or walk
// patrols, react to what they see and hear, and fight only the player. A soldier is
//   calm     on post or on patrol
//   suspect  heard or half-saw something: stops, looks, goes to check
//   combat   has been told, or can see, where the player is
//   search   lost the player, combing the area
// What one soldier knows reaches the others through their group (see campaign.js).
import * as THREE from 'three';
import { Actor, GRAV } from './actor.js';
import { WEAPONS, fireWeapon, ammoFor } from './weapons.js';
import { seeThrough } from './physics.js';
import { angleWrap, clamp, damp, dampAngle, pick } from './util.js';
import { glow, LIGHT_MATS } from './lamps.js';

// react: reaction-time multiplier, aim: aim-error multiplier, sight: spotting range, notice: how fast they make you out,
// hurt: share of a weapon's damage the player takes, guns: soldiers firing at once
export const DIFFICULTY = {
  easy: { react: 1.4, aim: 1.6, sight: 0.6, notice: 0.7, hurt: 0.45, guns: 2 },
  normal: { react: 1.0, aim: 1.15, sight: 1.0, notice: 1, hurt: 0.72, guns: 3 },
  hard: { react: 0.75, aim: 0.85, sight: 1.2, notice: 1, hurt: 1.0, guns: 4 },
  realistic: { react: 0.65, aim: 0.75, sight: 1.25, notice: 1.1, hurt: 1.35, guns: 5, taken: 1.6 },
};

const gear = (o) => ({ guard: true, skin: '#c69a77', hair: '#2b1d14', shoes: '#25231f', gloves: '#22231f', accent: '#22231f', pack: '#2a2c27', ...o });
export const ROLES = {
  rifle: { title: 'Rifleman', gun: 'ar', health: 62, armor: 0, sight: 58, walk: 1.45, run: 4.6, range: 22, outfit: gear({ key: 'rifle', shirt: '#73786a', pants: '#646a5b', vest: '#474b43', helmet: '#565c4e', beard: 0.7 }) },
  scout: { title: 'Scout', gun: 'smg', health: 58, armor: 0, sight: 55, walk: 1.6, run: 5.2, range: 12, outfit: gear({ key: 'scout', shirt: '#857f70', pants: '#6c675b', vest: '#54524a', cap: '#5f5d50', mask: '#4d4b45', gaiter: true }) },
  sniper: { title: 'Sniper', gun: 'sniper', health: 58, armor: 0, sight: 95, walk: 1.4, run: 4.4, range: 60, outfit: gear({ key: 'sniper', shirt: '#7d7f60', pants: '#6c6e54', vest: '#565943', cap: '#666947', mask: '#5a5d44' }) },
  heavy: { title: 'Heavy', gun: 'ar', health: 100, armor: 110, sight: 52, walk: 1.25, run: 3.4, range: 16, outfit: gear({ key: 'heavy', heavy: true, shirt: '#595c60', pants: '#4e5154', vest: '#36383b', helmet: '#3c3f43', mask: '#2e3032' }) },
  boss: { title: 'Commander', gun: 'ar', health: 90, armor: 40, sight: 55, walk: 1.3, run: 4.4, range: 20, outfit: gear({ key: 'boss', shirt: '#646b5c', pants: '#565c50', vest: '#42463c', beret: '#6e2420', beard: 0.5 }) },
};
const SURNAMES = ['Varga', 'Kolt', 'Dressler', 'Marsh', 'Okafor', 'Reyes', 'Lindqvist', 'Brandt', 'Sato', 'Kessler', 'Moreau', 'Haddad',
  'Novak', 'Petrov', 'Hale', 'Duarte', 'Mbeki', 'Fischer', 'Rourke', 'Castillo', 'Weiss', 'Tanaka', 'Bishop', 'Kowalski', 'Ferro', 'Ivanov',
  'Lund', 'Garza', 'Pryce', 'Adeyemi', 'Vance', 'Carver', 'Sokolov', 'Quinn', 'Albrecht', 'Mercer', 'Ruiz', 'Hollis', 'Stavros', 'Nyberg'];

const _e = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
const LEAVES = 0.4; // metres of foliage that hide whatever is behind
const GLIMPSE = 0.25; // how much of the player must show to be noticed: a head will do, an elbow won't
const UP = new THREE.Vector3(0, 1, 0);
// a coin: seconds spent standing right over it, then seconds poking about the area before going back
const LURE = { hold: 8, holdVar: 2, search: 18 };
// Looking about from one spot, as offsets from the way he was facing, each held for SCAN_STEP seconds:
// a turn to one side, a hold, across to the other, back towards the front, a look over the shoulder.
// Never round and round on the spot.
const SCAN = [-0.75, -0.75, 0.85, 0.85, 0.2, -1.65, -1.65, -0.25], SCAN_STEP = 1.35;

// A light's beam at night: an open cone, brightest at the lens, fading out ahead. Each one has its own
// cone, so it can be cut short: clipBeam casts a ray down each of its edges and ends that edge where
// the ray meets a wall, the ground or anything solid, so no light ever shows through or past them.
const BSEG = 14, BLEN = 15, BRAD = 2.2;
let beamMat = null, lensGeo = null, lensMat = null;
export function beam() {
  if (!beamMat) {
    beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float k; varying float vK; void main(){ vK = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying float vK; void main(){ gl_FragColor = vec4(vec3(1.0, 0.96, 0.85) * pow(max(vK, 0.0), 1.6) * 0.13, 1.0); }',
    });
    lensGeo = new THREE.SphereGeometry(0.05, 6, 4); lensMat = new THREE.MeshBasicMaterial({ color: '#fff6dc' });
  }
  LIGHT_MATS.add(beamMat);
  // the lens end (one vertex per edge, all at the lens) and the far end of every edge
  const N = BSEG + 1, pos = new Float32Array(N * 6), k = new Float32Array(N * 2), idx = [], end = [];
  for (let j = 0; j < N; j++) {
    const a = (j / BSEG) * Math.PI * 2; end.push(new THREE.Vector3(Math.cos(a) * BRAD, Math.sin(a) * BRAD, -BLEN));
    k[j] = 1; const e = end[j]; pos.set([e.x, e.y, e.z], (N + j) * 3); k[N + j] = 0;
    if (j < BSEG) idx.push(j, N + j, N + j + 1, j, N + j + 1, j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1)); g.setIndex(idx);
  g.userData.end = end;
  const m = new THREE.Mesh(g, beamMat); m.renderOrder = 63; m.frustumCulled = false;
  m.add(new THREE.Mesh(lensGeo, lensMat));
  return m;
}
const _bo = new THREE.Vector3(), _be = new THREE.Vector3(), _bd = new THREE.Vector3();
const _frustum = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere(); let _frustumAt = -1;
// Cut a beam off at whatever it meets. Returns how far down its middle the light gets (0..1).
export function clipBeam(m, physics) {
  const g = m.geometry, E = g.userData.end, P = g.attributes.position, K = g.attributes.k, N = E.length;
  m.updateWorldMatrix(true, false);
  _bo.setFromMatrixPosition(m.matrixWorld);
  let mid = 0;
  for (let j = 0; j < N; j++) {
    _be.copy(E[j]).applyMatrix4(m.matrixWorld); _bd.subVectors(_be, _bo);
    const L = _bd.length(); _bd.divideScalar(L);
    const h = physics.raycast(_bo, _bd, L, seeThrough), f = h ? Math.max(0, h.t / L) : 1;
    P.setXYZ(N + j, E[j].x * f, E[j].y * f, E[j].z * f); K.setX(N + j, 1 - f);
    mid += f / N;
  }
  P.needsUpdate = true; K.needsUpdate = true;
  m.children[0].visible = mid > 0.02; // the lens itself, when the light is pressed into a wall
  return mid;
}

export class Soldier extends Actor {
  constructor(game, role) {
    const R = ROLES[role];
    super(game, { name: role === 'boss' ? `Commander ${pick(game.rng, SURNAMES)}` : R.title, outfit: R.outfit });
    this.role = role; this.R = R; this.rng = game.rng;
    this.weapon = { kind: 'weapon', id: R.gun, rarity: 0, mag: WEAPONS[R.gun].mag };
    this.corpseTime = 360; // bodies stay where they fall (or are hidden) for a good while
    this.callsign = pick(this.rng, SURNAMES);
    this.mode = 'off'; this.alive = false;
    this.group = null; this.orders = null;
    this.target = null; this.visible = false; this.aware = 0;
    this.point = new THREE.Vector3(); // where they believe the player (or a noise) is
    this.seed = this.rng() * 100;
  }
  get armed() { return true; }
  get prof() { return DIFFICULTY[this.game.settings.difficulty] || DIFFICULTY.normal; }
  get calm() { return this.state === 'calm'; }

  deploy(x, z, y, yaw, group, orders) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw;
    this.group = group; this.orders = orders;
    this.alive = true; this.mode = 'ground'; this.health = this.R.health; this.shield = this.R.armor; this.deadT = 0;
    this.crouch = false; this.found = false; this.missed = false; this.diedAt = undefined; this.checking = false; this.dragged = false; this.grab = null; this.animState.held = 0; this.animState.faceDown = null; this.animState.hauled = null; this.lastAttacker = null; this.attackedAt = -99; this.kills = 0; this.supp = 0;
    this.weapon.mag = WEAPONS[this.weapon.id].mag;
    this.nades = this.role === 'sniper' ? 0 : this.role === 'heavy' ? 2 : 1; this.throwT = 0; this.nadeT = 3;
    this.stand();
    this.thinkT = this.rng() * 0.4; this.stuckT = 0; this.detourT = 0; this.side = this.rng() < 0.5 ? 1 : -1;
    this.lastPos = this.pos.clone(); this.stepT = 0; this.senseAt = this.game.time;
    this.setHeld('rifle', this.weapon);
    this.model.root.position.copy(this.pos); this.model.root.rotation.y = yaw;
  }
  // back to the daily routine
  stand() {
    this.state = 'calm'; this.lured = false; this.coin = null; this.animState.pick = 0; this.target = null; this.visible = false; this.aware = 0; this.path = null; this.cover = null;
    this.stateT = 0; this.pauseT = 0; this.waitT = 1 + this.rng() * 3; this.fireCd = 0; this.reloadT = 0; this.burst = 0; this.reactT = 0; this.called = false; this.repathT = 0; this.tactT = 0; this.yaw0 = this.yaw;
  }




  // a sniper's scope catches the sun when it is turned your way
  glint() {
    const g = this.game, cam = g.camera.position;
    let on = 0;
    if (this.alive && !(g.tod && g.tod.night) && !(g.wx && g.wx.cover > 0.7) && this.state !== 'calm' && this.model.root.visible) {
      const dx = cam.x - this.pos.x, dz = cam.z - this.pos.z, d = Math.hypot(dx, dz);
      const off = Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw));
      if (d > 35 && d < 420 && off < 0.22) on = (1 - off / 0.22) * (0.7 + 0.3 * Math.sin(g.time * 9 + this.seed));
      if (on && !this.glare) { this.glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: '#fff4dc' })); LIGHT_MATS.add(this.glare.material); this.glare.material.visible = g.optic !== 'thermal'; this.glare.renderOrder = 64; g.scene.add(this.glare); }
      if (on) { this.eye(this.glare.position); this.glare.position.x -= Math.sin(this.yaw) * 0.25; this.glare.position.z -= Math.cos(this.yaw) * 0.25; this.glare.scale.setScalar(d * 0.022 * on); }
    }
    if (this.glare) this.glare.visible = on > 0.05;
  }
  // at night the rifle's weapon light is on
  torch() {
    const night = this.game.tod && this.game.tod.night;
    if (!night && !this.lamp) return;
    if (night && this.gun && this.lampOn !== this.gun) {
      if (this.lamp) this.lamp.removeFromParent();
      this.lamp = beam(); this.lampOn = this.gun;
      this.gun.muzzle.add(this.lamp); this.lamp.scale.setScalar(1 / (this.gun.group.scale.x || 1));
    }
    if (this.lamp) this.lamp.visible = !!night && this.alive && !this.grab && !this.lampDead; // (shot out: lights.js)
    // cut short at walls and the ground, only while it is on screen (the whole 15 m of it); every frame close to, less often further off
    if (this.lamp && this.lamp.visible && this.model.root.visible) {
      const g = this.game, c = g.camera.position, d2 = (this.pos.x - c.x) ** 2 + (this.pos.z - c.z) ** 2;
      if (_frustumAt !== g.time) { _frustumAt = g.time; g.camera.updateMatrixWorld(); _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse)); }
      _sph.center.set(this.pos.x - Math.sin(this.yaw) * 7, this.pos.y + 1, this.pos.z - Math.cos(this.yaw) * 7); _sph.radius = 9;
      if (!_frustum.intersectsSphere(_sph)) this.clipT = 0; // off screen: done as soon as it comes into view
      else if ((this.clipT = (this.clipT || 0) - 1) <= 0) { clipBeam(this.lamp, g.physics); this.clipT = d2 < 25 * 25 ? 1 : d2 < 80 * 80 ? 3 : 8; }
    }
  }
  // ---------------- senses ----------------
  perceive() {
    const g = this.game, pl = g.player, since = Math.min(0.7, g.time - this.senseAt); this.senseAt = g.time;
    let seen = false, showing = 0;
    if (pl.alive && pl.mode === 'ground') {
      const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz), fight = this.state === 'combat';
      const recent = g.time - this.attackedAt < 4;
      let maxD = this.R.sight * this.prof.sight * (fight ? 1.6 : this.calm ? 1 : 1.25) * (g.wx ? g.wx.sight : 1) * (g.tod && g.tod.night && !pl.lit && !(d < 32 && Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) < 0.3) ? 0.42 : 1); // in the dark, unless caught in the torch beam
      // lying in long grass a man all but disappears, as long as he keeps still
      const sp0 = Math.hypot(pl.vel.x, pl.vel.z), grass = pl.riding ? 0 : g.world.grassAt(pl.pos.x, pl.pos.z) * (sp0 > 0.4 ? 0.5 : 1);
      if (pl.riding) maxD = Math.max(maxD, 85); else if (pl.prone) maxD *= 0.4 * (1 - grass * 0.5); else if (pl.crouch) maxD *= 0.68 * (1 - grass * 0.2);
      if (recent) maxD = 170;
      // a rifle is not much use past a hundred-odd metres: only a marksman with a scope keeps a man in sight, and
      // fires, much further than that. Out beyond it, a man in the open is simply not picked out any more.
      maxD = Math.min(maxD, this.marksman ? 210 : 125);
      if (d < maxD) {
        const ang = Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)), sp = Math.hypot(pl.vel.x, pl.vel.z);
        // close by, it comes down to how much noise you make
        const ears = pl.riding ? 35 : pl.prone ? 1 : pl.crouch ? (sp > 0.5 ? 2 : 1.2) : pl.sprinting ? 11 : sp > 1 ? 6 : 2;
        const absorbed = this.lured && this.lureT > 0; // staring at the coin: no wider a look than on a quiet patrol
        if (ang < (fight || recent ? 1.9 : this.calm || absorbed ? (this.prof.notice < 1 ? 0.8 : 1.0) : 1.3) || d < ears) {
          showing = this.exposure(pl);
          seen = showing >= GLIMPSE;
        }
        if (seen) {
          let rate = 0.32 + 1.7 * (1 - d / maxD) ** 1.5;
          if (pl.prone && !pl.riding) rate *= (sp < 0.3 ? 0.25 : 0.45) * (1 - grass * 0.6); else if (pl.crouch) rate *= 0.6 * (1 - grass * 0.3);
          if (sp < 0.3) rate *= 0.75; else if (sp > 6) rate *= 1.4;
          if (g.time - pl.lastShot < 0.5) rate *= pl.suppressed ? 1.8 : 5;
          if ((!this.calm && !(this.lured && this.lureT > 0)) || g.time < this.group.waryUntil) rate *= 1.5;
          if (d < 4) rate *= 3;
          rate *= Math.min(1, showing * 1.15); // half hidden takes far longer to make out
          this.aware = fight || recent ? 1 : Math.min(1, this.aware + rate * this.prof.notice * this.prof.sight / this.prof.react * since);
        }
      }
    }
    if (!seen) this.aware = Math.max(this.state === 'suspect' ? 0.2 : 0, this.aware - since * (this.state === 'combat' ? 0.1 : 0.3));
    const spotted = seen && this.aware >= 1;
    if (spotted) {
      if (!this.visible || this.state !== 'combat') this.reactT = (0.5 + this.rng() * 0.5) * this.prof.react;
      this.visible = true; this.point.copy(pl.pos);
      this.group.saw(this);
      if (this.state !== 'combat') this.engage(pl.pos, true);
    } else {
      this.visible = false;
      if (seen && this.aware > 0.35 && this.calm) this.investigate(pl.pos, 1);
      else if (seen && this.state === 'suspect' && (!this.lured || this.aware > 0.6)) { this.point.copy(pl.pos); this.lured = false; this.coin = null; }
    }
    if (this.state !== 'combat') { this.lookForBodies(); if (this.state === 'calm') this.lookForTracks(); }
  }
  lineTo(p) {
    _d.copy(p).sub(_e);
    const l = _d.length();
    const P = this.game.physics;
    if (P.raycast(_e, _d.divideScalar(l), l - (this.game.player.riding ? 0.4 : 0.05), seeThrough)) return false;
    if (this.game.campaign && this.game.campaign.smokeBlocks(_e, p)) return false; // a smoke screen in between
    return l < 1.5 || P.leavesBetween(_e, p) < LEAVES;
  }
  // How much of the player's body is in plain view, 0 to 1.
  exposure(pl) {
    const low = pl.prone && !pl.riding, mid = pl.crouch && !pl.riding, yaw = low ? pl.bodyYaw : pl.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw), W = this.game.world;
    this.eye(_e);
    const part = (w, side, back, y) => {
      _c.set(pl.pos.x + rx * side - rz * back, pl.pos.y + y, pl.pos.z + rz * side + rx * back);
      if (low) _c.y = Math.max(_c.y, W.heightAt(_c.x, _c.z) + 0.2);
      return this.lineTo(_c) ? w : 0;
    };
    let n = this.lineTo(pl.eye(_c)) ? 0.28 : 0;
    if (low) return n + part(0.24, 0, 0, 0.3) + part(0.18, 0, 0.5, 0.25) + part(0.1, -0.28, 0, 0.3) + part(0.1, 0.28, 0, 0.3) + part(0.1, 0, 1.1, 0.2);
    const sh = mid ? 1 : 1.28;
    n += part(0.24, 0, 0, mid ? 0.92 : 1.2) + part(0.18, 0, 0, mid ? 0.6 : 0.9);
    return n + part(0.1, -0.28, 0, sh) + part(0.1, 0.28, 0, sh) + part(0.1, 0, 0, mid ? 0.28 : 0.45);
  }
  // Fresh boot prints in the snow that aren't theirs: a calm guard who comes across them looks down the trail,
  // calls it in and follows it to where it leads (as far as it is fresh). The prints go on for four minutes, so
  // a careless route across a snowfield is a trail to the player; walking where the guards walk is not.
  lookForTracks() {
    const E = this.game.effects, L = E.prints, t = this.game.time;
    if (!L || !L.length || t < (this.trackT || 0)) return;
    this.trackT = t + 0.6 + this.rng() * 0.4; // a look round now and then, not every frame
    const night = this.game.tod && this.game.tod.night, reach = night ? (this.lamp ? 7 : 3.5) : 9;
    let hit = null;
    for (const p of L) {
      if (p.seen || p.t > 150) continue;
      const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > reach || Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) > 1.0) continue;
      if (!hit || p.n > hit.n) hit = p;
    }
    if (!hit) return;
    // follow the trail on from there: the newest print within about 40 strides of it, and fresh
    let end = hit;
    for (const p of L) if (p.n > end.n && p.n - hit.n < 40 && p.t < 150) end = p;
    for (const p of L) if (p.n <= end.n && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 14) p.seen = true;
    this.trackT = t + 30;
    this.shout(['Tracks... fresh ones.', "These aren't ours. Somebody came through here.", 'Boot prints. Checking it out.'], true);
    this.searchAlone(_c.set(end.x, end.y, end.z), 30 + this.rng() * 15, 8);
    this.group.waryUntil = Math.max(this.group.waryUntil, t + 120);
  }
  lookForBodies() {
    // blood on the ground where somebody fell, even with no body left beside it
    const E = this.game.effects;
    for (const p of E.poolList) {
      if (p.seen || p.r < 0.3) continue;
      const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 14 || Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) > 0.9) continue;
      this.eye(_e);
      if (!this.lineTo(_c.set(p.x, p.y + 0.1, p.z))) continue;
      if (this.game.campaign.bodies.some((b) => b.mode === 'dead' && !b.dragged && b.deadT < b.corpseTime && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 3)) continue; // the body is right there: that is what he will notice
      p.seen = true;
      this.shout(['Blood... there is blood here!', "What the hell... that's blood.", 'Somebody got hit here.'], true);
      this.searchAlone(_c, 25 + this.rng() * 15, 9);
      this.group.waryUntil = Math.max(this.group.waryUntil, this.game.time + 150);
      return;
    }
    for (const b of this.game.campaign.bodies) {
      if (b.found || b.mode !== 'dead' || b.deadT > b.corpseTime || b.dragged) continue;
      const dx = b.pos.x - this.pos.x, dz = b.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 26 || Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) > 1.1) continue;
      this.eye(_e);
      if (!this.lineTo(_c.set(b.pos.x, b.pos.y + 0.4, b.pos.z))) continue;
      b.found = true;
      this.game.audio.spotted();
      this.group.bodyFound(b, this);
      return;
    }
  }

  // ---------------- changes of mind ----------------
  // Go and look at something odd.
  investigate(p, jitter = 5) {
    if (this.state === 'combat') return;
    if (this.lured && this.state === 'suspect' && this.lureT < this.lureHold) return; // set on that coin: small sounds go unheeded
    this.lured = false;
    this.point.set(p.x + (this.rng() - 0.5) * jitter * 2, p.y, p.z + (this.rng() - 0.5) * jitter * 2);
    if (this.state === 'search') return;
    if (this.state !== 'suspect') { this.state = 'suspect'; this.stateT = 0; this.path = null; this.called = false; this.arriveT = null; }
    this.aware = Math.max(this.aware, 0.35);
  }
  // A coin landed somewhere: walk over, right up to it, and stare at the ground for a while.
  lure(p, coin = null) {
    if (this.state === 'combat' || this.grab) return;
    this.point.copy(p); this.path = null; this.goal = null; this.waitT = 0;
    this.state = 'suspect'; this.stateT = 0; this.called = false; this.lured = true; this.lureT = 0; this.coin = coin;
    this.lureHold = LURE.hold + this.rng() * LURE.holdVar;
    this.aware = Math.max(this.aware, 0.3);
  }
  // Heard gunfire, an engine, an explosion...
  hear(p, loud = false) {
    if (loud) this.group.search(p); else this.investigate(p, 6);
  }
  engage(p, first = false) {
    this.target = this.game.player; this.point.copy(p);
    if (this.state === 'combat') return;
    // he has the player: the "!" sting, if this is where the quiet ends (nobody was already fighting)
    if (first && this.game.player.alive && !this.game.campaign.groups.some((gr) => gr.hot) && !this.game.bots.some((b) => b !== this && b.alive && b.state === 'combat')) this.game.audio.alert();
    this.state = 'combat'; this.stateT = 0; this.path = null; this.cover = null; this.tactT = 0;
    this.called = !first; this.callT = 1.5;
    this.reactT = Math.max(this.reactT, (0.5 + this.rng() * 0.5) * this.prof.react);
    if (first) { this.game.audio.spotted(); this.shout(['Contact, {dir}!', 'Contact! Contact {dir}!', 'Enemy {dir}!', 'There! {dir}!', 'Shooter, {dir}!'], true); }
  }
  get marksman() { return this.role === 'sniper' || !!(this.weapon && WEAPONS[this.weapon.id] && WEAPONS[this.weapon.id].scoped); }
  startSearch(p) {
    if (this.state === 'combat' && this.visible) return;
    this.state = 'search'; this.stateT = 0; this.target = null; this.path = null; this.cover = null;
    this.point.copy(p); this.goal = null; this.looking = false; this.searchEnd = 0; this.searchR = 0;
  }
  // One man combing a small area on his own for a while, then back to his post.
  searchAlone(p, seconds, r = 10) {
    this.startSearch(p);
    this.searchEnd = this.game.time + seconds; this.searchR = r;
  }
  // Look about from where he stands (see SCAN).
  scan(base, t) {
    this.face = base + SCAN[Math.floor(Math.max(0, t) / SCAN_STEP) % SCAN.length] * this.side;
    this.scanning = true;
  }

  // Shouted to the men around him: heard by the player only within earshot, and never too often.
  shout(lines, force = false) {
    const g = this.game, pl = g.player, C = g.campaign;
    if (!pl.alive || !this.alive || this.grab) return;
    const d = Math.hypot(this.pos.x - pl.pos.x, this.pos.z - pl.pos.z);
    if (d > (g.wx ? 48 * g.wx.hear : 48) || (!force && g.time - (C.shoutAt ?? -9) < 2.2) || g.time - (this.shoutAt ?? -9) < 5) return;
    C.shoutAt = this.shoutAt = g.time;
    let line = typeof lines === 'string' ? lines : lines[(this.rng() * lines.length) | 0];
    line = line.replace('{dir}', this.bearingTo(pl.pos));
    g.audio.voice(line, this.callsign, { pos: this.pos });
    if (g.settings.subtitles) g.hud.toast(`${this.callsign ? this.callsign + ': ' : ''}\u201c${line}\u201d`, 2.2); // for play with the sound off
  }
  // Which way something is from him, as he would call it.
  bearingTo(p) {
    const a = Math.atan2(p.x - this.pos.x, -(p.z - this.pos.z)), i = Math.round(((a * 180 / Math.PI) + 360) % 360 / 45) % 8;
    return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][i];
  }

  // A round of the player's snapped past (see passBy in weapons.js). On his guard, he turns towards
  // where it came from; in a fight, he gets his head down and his aim goes to pieces for a moment.
  underFire(from, miss, sonic) {
    const g = this.game, k = clamp(1 - miss / (sonic ? 4 : 1.5), 0, 1);
    this.supp = Math.min(1, (this.supp || 0) + 0.25 + 0.55 * k); this.suppAt = g.time;
    if (this.state === 'combat') {
      this.pauseT = Math.max(this.pauseT, 0.25 + this.supp * 0.9);
      if (this.supp > 0.7) this.shout(['Taking fire!', "I'm pinned!", 'Suppressed, can\'t move!', 'Get down, get down!']);
      if (this.supp > 0.6 && !this.cover && this.orders.type !== 'tower' && this.rng() < 0.6) { this.tact = 'cover'; this.cover = this.findCover(); this.tactT = 2.5 + this.rng() * 2; }
      return;
    }
    if (this.grab) return;
    this.aware = Math.max(this.aware, sonic ? 0.75 : 0.45);
    this.investigate(from, sonic ? 18 : 28); // he heard which way it came from, roughly
    this.group.waryUntil = Math.max(this.group.waryUntil, g.time + 90);
  }

  onDamaged(amount, attacker) {
    this.recoil = Math.max(this.recoil, 0.22); // visible flinch
    if (attacker && attacker !== this && this.health > 0) { // which way the round pushed him, in his own frame
      const dx = this.pos.x - attacker.pos.x, dz = this.pos.z - attacker.pos.z, l = Math.hypot(dx, dz) || 1, f = this.bodyYaw ?? this.yaw;
      this.hitF = (-dx * Math.sin(f) - dz * Math.cos(f)) / l; this.hitR = (dx * Math.cos(f) - dz * Math.sin(f)) / l;
      this.hitK = Math.min(1.3, 0.55 + amount / 45); this.jolted = this.game.time; // (hitAt is where the round struck)
    }
    if (this.health > 0 && amount < 900) { this.burst = 0; this.pauseT = Math.max(this.pauseT, 0.35 + this.rng() * 0.4); this.reactT = Math.max(this.reactT, 0.2); } // a hit throws his aim
    if (this.health > 0 && amount < 900) this.shout(["I'm hit!", "Argh! I'm hit!", 'Man hit!', 'Medic!'], true);
    if (attacker && attacker.isPlayer && this.health > 0) {
      // shot from far off he can only guess where it came from, worse still if there was no bang to go by
      const d = Math.hypot(attacker.pos.x - this.pos.x, attacker.pos.z - this.pos.z), j = d < 70 ? 0 : d * (attacker.suppressed ? 0.3 : 0.12);
      _c.set(attacker.pos.x + (this.rng() - 0.5) * 2 * j, attacker.pos.y, attacker.pos.z + (this.rng() - 0.5) * 2 * j);
      this.aware = 1; this.engage(_c, true);
      if (j > 15 && this.state === 'combat' && this.orders.type !== 'tower') { this.tact = 'cover'; this.cover = this.findCover(); this.tactT = 4; }
    }
  }
  takeDamage(amount, attacker, head = false, origin = null, cause = 'gun') {
    if (head) {
      if (this.role === 'heavy' && this.shield > 0) { this.shield = 0; amount = 30; } // knocks the armoured helmet off
      else amount = 999;
    } else if (this.prof.taken) amount *= this.prof.taken; // realistic: a couple of rounds puts a man down
    return super.takeDamage(amount, attacker, head, origin, cause);
  }

  // ---------------- brain ----------------
  update(dt) {
    const g = this.game;
    if (!this.alive) { if (this.lamp) this.lamp.visible = false; if (this.glare) this.glare.visible = false; this.updateBody(dt); return; }
    if (this.grab) { // in the player's hands
      if (g.player.finisher !== this.grab) { this.grab = null; this.animState.held = 0; } else { this.vel.set(0, 0, 0); this.model.root.visible = true; this.animState.held = this.grab.t > 0.12 ? 1 : 0; this.updateModel(dt); return; }
    }
    if (this.throwT > 0) { this.throwT -= dt; this.animState.knife = Math.max(0, this.throwT / 0.45); }
    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      const dx = this.pos.x - g.player.pos.x, dz = this.pos.z - g.player.pos.z;
      this.thinkT = dx * dx + dz * dz > 110 * 110 ? 0.6 : 0.18 + this.rng() * 0.1;
      if (!(this.flashT > 0)) this.perceive(); // blinded by a flashbang: sees nothing
    }
    if (this.supp) this.supp = Math.max(0, this.supp - dt * (g.time - this.suppAt < 1.5 ? 0.1 : 0.4));
    this.reactT -= dt; this.fireCd -= dt; this.pauseT -= dt; this.repathT -= dt; this.stateT += dt;
    if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) this.weapon.mag = WEAPONS[this.weapon.id].mag;

    this.face = null; this.wantCrouch = false; this.go = null; this.animState.pick = 0; this.scanning = false;
    const post = this.orders.type === 'tower';
    const blind = this.flashT > 0 && (this.flashT -= dt) > 0;
    this.animState.flashed = blind ? 1 : 0;
    if (blind) { this.wantCrouch = true; this.fireCd = Math.max(this.fireCd, 0.3); this.scanning = false; this.go = null; } // doubled over, hands over his ears
    else if (this.state === 'calm') this.doCalm(dt);
    else if (this.state === 'suspect') this.doSuspect(dt, post);
    else if (this.state === 'search') this.doSearch(dt, post);
    else this.doCombat(dt, post);
    this.move(dt);

    // aim up or down at the player
    let pitch = 0;
    if (this.state === 'combat') {
      const pl = g.player; this.eye(_e);
      pitch = this.visible ? Math.atan2(pl.pos.y + 1.1 - _e.y, Math.hypot(pl.pos.x - _e.x, pl.pos.z - _e.z)) : Math.atan2(this.point.y + 1.1 - _e.y, Math.max(3, Math.hypot(this.point.x - _e.x, this.point.z - _e.z)));
    }
    this.pitch = damp(this.pitch, pitch, 8, dt);
    const cam = g.camera.position, dx = this.pos.x - cam.x, dz = this.pos.z - cam.z;
    this.model.root.visible = dx * dx + dz * dz < Math.min(230, g.scene.fog.far) ** 2;
    this.animState.weapon = 'rifle'; this.animState.reloading = this.reloadT > 0; this.animState.low = this.calm;
    this.updateModel(dt);
    this.torch();
    if (this.role === 'sniper') this.glint();
  }

  updateBody(dt) {
    if (this.mode === 'off') return;
    const cam = this.game.camera.position, dx = this.pos.x - cam.x, dz = this.pos.z - cam.z;
    if (this.deadT < 2 || this.deadT > this.corpseTime) { this.vel.set(0, 0, 0); this.updateModel(dt); } else this.deadT += dt;
    if (this.deadT > this.corpseTime + 2) { this.mode = 'off'; this.model.root.visible = false; } else this.model.root.visible = dx * dx + dz * dz < 170 * 170;
  }

  doCalm(dt) {
    const o = this.orders;
    if (o.type === 'patrol') {
      const lead = o.lead;
      if (lead && lead !== this && lead.alive && lead.calm) { // second man: keep a couple of paces back
        const fx = -Math.sin(lead.yaw), fz = -Math.cos(lead.yaw), k = o.place || 1;
        const x = lead.pos.x - fx * 1.9 * k + fz * 1.0 * (k % 2 ? 1 : -1), z = lead.pos.z - fz * 1.9 * k - fx * 1.0 * (k % 2 ? 1 : -1);
        const d = Math.hypot(x - this.pos.x, z - this.pos.z);
        if (d > 1) this.go = { x, z, speed: d > 6 ? 3 : d > 2 ? this.R.walk * 1.25 : this.R.walk };
        else this.face = lead.yaw + Math.sin(this.game.time * 0.5 + this.seed) * 0.9;
        return;
      }
      if (lead && lead !== this) o.lead = null;
      const p = o.points[o.i % o.points.length];
      if (this.waitT > 0) { this.waitT -= dt; this.face = this.yaw0 + Math.sin(this.game.time * 0.8 + this.seed) * 1.1; return; }
      if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.6 || this.stateT > 70) {
        this.stateT = 0; o.i++; this.path = null; this.yaw0 = this.yaw;
        if (this.rng() < 0.45) this.waitT = 2 + this.rng() * 4;
      } else this.go = { x: p.x, z: p.z, speed: this.R.walk };
      return;
    }
    if (o.type !== 'tower' && Math.hypot(o.x - this.pos.x, o.z - this.pos.z) > 1.3) { this.go = { x: o.x, z: o.z, speed: this.R.walk }; return; }
    // on post: look around, the long way now and then
    const t = this.game.time * 0.32 + this.seed;
    this.face = o.yaw + Math.sin(t) * (o.type === 'tower' ? 1.3 : 0.9) + (Math.sin(t * 0.31) > 0.8 ? 1.6 : 0);
  }

  doSuspect(dt, post) {
    const dx = this.point.x - this.pos.x, dz = this.point.z - this.pos.z, d = Math.hypot(dx, dz);
    if (this.lured) {
      // the coin may still be rolling: follow it to where it actually ends up
      const c = this.coin;
      if (c && !c.taken && !this.lureT) this.point.copy(c.m.position);
      if (this.stateT < 0.7 || post) { this.face = Math.atan2(-dx, -dz); if (post && this.stateT > 7) this.stand(); }
      else if (!this.lureT && d > 0.55 && this.stateT < 45) this.go = { x: this.point.x, z: this.point.z, speed: 2.0, direct: d < 2.5 };
      else {
        // right on the coin: crouch, pick it up and turn it over in his fingers for a while, facing
        // much the same way (so he can be reached from behind), then poke about the area
        if (!this.lureT) { this.lureYaw = this.yaw; this.lookT = 0; this.goal = null; }
        this.lureT += dt;
        if (this.lureT < this.lureHold) {
          this.wantCrouch = this.lureT > 0.25;
          if (c && !c.taken && this.lureT > 1.1) { c.taken = true; this.coin = null; }
          this.animState.pick = this.lureT < 1.6 ? Math.sin(Math.min(1, (this.lureT - 0.25) / 1.35) * Math.PI) : 0;
          this.face = this.lureYaw + Math.sin(this.lureT * 0.45) * 0.35;
        } else if (this.lureT > this.lureHold + LURE.search) this.stand();
        else { this.animState.pick = 0; this.searchNear(dt, this.point, 3, 9, this.R.walk); }
      }
      return;
    }
    if (this.stateT > (this.checking ? 70 : 22)) { this.checking = false; this.stand(); return; }
    if (d < 2.5) {
      // there: stand and look about, then call it nothing
      if (this.arriveT == null) { this.arriveT = this.stateT; this.lookYaw = this.yaw; }
      const t = this.stateT - this.arriveT;
      this.scan(this.lookYaw, t);
      if (t > 6) this.stateT += dt * 3;
      if (post && this.stateT > 7) this.stand();
      return;
    }
    this.arriveT = null;
    if (this.stateT < 1.6 || post) { this.face = Math.atan2(-dx, -dz); if (post && this.stateT > 7) this.stand(); }
    else this.go = { x: this.point.x, z: this.point.z, speed: 2.1 };
  }

  // Wander round a point: walk to a spot a few metres off, stop and look about, then another.
  searchNear(dt, c, r0, r1, speed) {
    if (this.goal && Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) > 1.2 && (this.goalT -= dt) > 0) { this.go = { x: this.goal.x, z: this.goal.z, speed }; return; }
    if (this.goal && (this.lookT -= dt) > 0) { this.face = this.lookYaw + Math.sin(this.lookT * 1.3) * 0.8; return; }
    if (this.goal || this.lookT <= 0) {
      const a = this.rng() * Math.PI * 2, r = r0 + this.rng() * (r1 - r0);
      this.goal = this.game.campaign.walkable(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r); this.goalT = 10;
      this.lookT = 2 + this.rng() * 2.5; this.lookYaw = this.yaw;
    }
  }

  // Comb the area: walk to a spot, stop, look about properly, then on to the next.
  doSearch(dt, post) {
    if (this.searchEnd && this.game.time > this.searchEnd) { this.searchEnd = 0; this.stand(); return; } // done on his own: back to his post
    if (post) { this.face = Math.atan2(-(this.point.x - this.pos.x), -(this.point.z - this.pos.z)) + Math.sin(this.game.time * 0.7 + this.seed) * 0.9; return; }
    if (this.goal && !this.looking && (Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < 2 || (this.goalT -= dt) < 0)) {
      this.looking = true; this.lookT = 0; this.lookYaw = this.yaw; this.lookDur = 2.6 + this.rng() * 2.6;
    }
    if (this.looking) {
      this.lookT += dt;
      if (this.lookT < this.lookDur) { this.scan(this.lookYaw, this.lookT); return; }
      this.looking = false; this.goal = null;
    }
    if (!this.goal) {
      this.goalT = 14;
      const far = this.searchR || 22, a = this.rng() * Math.PI * 2, r = Math.min(3, far * 0.4) + this.rng() * (far - Math.min(3, far * 0.4));
      this.goal = this.game.campaign.walkable(this.point.x + Math.cos(a) * r, this.point.z + Math.sin(a) * r);
    }
    this.go = { x: this.goal.x, z: this.goal.z, speed: this.searchR ? 2.2 : this.stateT < 6 ? 3.8 : 2.6 }; // alone, he goes carefully
  }

  doCombat(dt, post) {
    const g = this.game, pl = g.player;
    // a moment to get on the radio: drop them first and nobody else hears about it
    if (!this.called && (this.callT -= dt) <= 0) { this.called = true; this.group.contact(this.point, this); }
    const dx = this.point.x - this.pos.x, dz = this.point.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    this.face = Math.atan2(-dx, -dz);
    if (this.visible) { this.sawAt = g.time; this.shoot(dt, pl, d); }
    else {
      // Lost him. The further off he has got, the sooner it is plain there is nothing to shoot at: a man who
      // slipped out of sight 100 m away is not worth the ammunition, and the hunt goes to a search of the
      // last place he was seen. Up close, where he may well be just behind the next thing, they hold on longer.
      const ref = Math.max(this.sawAt ?? -99, g.time - this.stateT, this.attackedAt ?? -99), pd = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
      const lose = pd < 20 ? 8 : pd < 50 ? 5 : pd < 100 ? 3.5 : 2.5;
      if (pl.alive && g.time - ref > lose) { this.shout(['Lost him!', 'Where did he go?', 'Spread out, find him!', 'He\'s gone, search the area!']); this.startSearch(this.point); return; }
      if (g.time - ref < 3.5 && this.stateT > 2 && d > 12 && d < 90 && (this.cover || this.tact === 'hold' || post)) this.suppressFire(dt, d);
    }
    if (post) return;
    this.tactT -= dt;
    if (this.tactT <= 0) this.decide(d, dx, dz);
    // dug in out of sight close by: smoke them out with a grenade, one man at a time
    if (!this.visible && this.nades > 0 && this.stateT > 5 && d > 8 && d < 30 && this.reloadT <= 0 && (this.nadeT -= dt) <= 0) {
      this.nadeT = 2 + this.rng() * 3;
      const C = g.campaign;
      if (g.time - (C.enemyFragAt ?? -99) > 8 && this.rng() < 0.4 && pl.pos.distanceTo(this.point) < 12 && pl.alive && !pl.riding) { this.nades--; this.throwT = 0.45; C.enemyFrag(this, this.point); this.shout(['Frag out!', 'Grenade out!', 'Throwing frag!'], true); }
    }
    if (this.supp > 0.55 && !this.cover) { this.wantCrouch = true; if (this.supp > 0.8) return; } // pinned down
    if (this.cover) {
      const c = this.cover, cd = Math.hypot(c.x - this.pos.x, c.z - this.pos.z);
      if (cd > 1.1) { this.go = { x: c.x, z: c.z, speed: this.R.run }; return; } // a dash, head down
      // behind it: down for a breath, up over it for a burst or two, and down again
      if ((this.peekT = (this.peekT ?? 0) - dt) <= 0) { this.peek = !this.peek; this.peekT = this.peek ? 1.6 + this.rng() * 1.8 : 1.4 + this.rng() * 2.2; }
      this.wantCrouch = !this.peek || this.reloadT > 0 || this.supp > 0.6;
      return;
    }
    if (!this.visible) {
      if (this.tact === 'hold' && this.stateT > 4) { this.wantCrouch = true; return; } // cover the angle
      if (d > 3) this.go = { x: this.flank ? this.flank.x : this.point.x, z: this.flank ? this.flank.z : this.point.z, speed: d > 30 ? this.R.run : 3.6 };
      return;
    }
    // out in the open with him in sight: no sidestepping about, he plants his feet (or a knee) and
    // shoots, and before long goes for cover (see decide)
    const want = this.R.range;
    if (d > want + 10 && this.tact !== 'hold') this.go = { x: this.point.x, z: this.point.z, speed: 3.6 };
    else this.wantCrouch = d > 12 && this.role !== 'heavy';
  }

  // What next, in a fight. A man fights from cover: a few seconds in the open at most, then behind
  // something; from there he pops up to shoot, and now and then bounds up to the next cover nearer.
  decide(d, dx, dz) {
    const r = this.rng(), inCover = !!this.cover && Math.hypot(this.cover.x - this.pos.x, this.cover.z - this.pos.z) < 1.5;
    const toCover = (c, t) => { this.tact = 'cover'; this.cover = c; this.tactT = t; this.peek = false; this.peekT = 0.6 + this.rng() * 0.8; };
    if (this.role === 'heavy') { this.tact = 'push'; this.cover = null; this.tactT = 3 + r * 3; }
    else if (this.reloadT > 0 || this.health < 45) { const c = inCover ? this.cover : this.findCover(); if (c) toCover(c, 6 + r * 4); else { this.tact = 'hold'; this.cover = null; this.tactT = 3; } }
    else if (inCover) {
      // been here a while: stay, or bound forward to the next cover; and if he cannot even see him
      // from here when he comes up, it is no use, so he moves up
      const blind = this.game.time - (this.sawAt ?? -99) > 6;
      const c = (blind || r < 0.45) && d > 14 ? this.findCover(true) : null;
      if (c) toCover(c, 7 + this.rng() * 5);
      else if (blind) { this.tact = 'push'; this.cover = null; this.tactT = 4 + this.rng() * 3; }
      else this.tactT = 5 + this.rng() * 5;
    } else if (this.tact === 'hold' || r < 0.7) {
      const c = this.findCover();
      if (c) toCover(c, 7 + this.rng() * 5); else { this.tact = 'hold'; this.cover = null; this.tactT = 3 + this.rng() * 3; }
    } else { this.tact = 'hold'; this.cover = null; this.tactT = 2.5 + this.rng() * 2.5; } // return fire first
    // out of sight of him, some swing round the side
    const f = this.rng() < 0.35 ? (this.rng() < 0.5 ? -1 : 1) * 14 : 0;
    this.flank = { x: this.point.x - dz / d * f, z: this.point.z + dx / d * f };
  }

  // Somewhere close that the player cannot see. advance: somewhere further up, nearer him.
  findCover(advance = false) {
    const g = this.game, P = g.physics, pl = g.player;
    let best = null, bs = 1e9;
    pl.eye(_e);
    const toward = Math.atan2(this.point.z - this.pos.z, this.point.x - this.pos.x), d0 = Math.hypot(this.point.x - this.pos.x, this.point.z - this.pos.z);
    for (let i = 0; i < (advance ? 14 : 10); i++) {
      const a = advance ? toward + (this.rng() - 0.5) * 1.8 : this.rng() * Math.PI * 2, r = advance ? 5 + this.rng() * 10 : 2 + this.rng() * 9;
      const x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r, y = g.world.heightAt(x, z);
      if (advance && Math.hypot(this.point.x - x, this.point.z - z) > d0 - 4) continue; // has to gain ground
      if (Math.abs(y - this.pos.y) > 2 || P.blockedAt(x, z, y, 0.45)) continue;
      _d.set(x - _e.x, y + 0.8 - _e.y, z - _e.z);
      const l = _d.length(); _d.divideScalar(l);
      const hit = P.raycast(_e, _d, l - 0.3, seeThrough);
      if (!hit) continue;
      // best is cover we stand right behind, reached without running at the player
      const score = r + Math.max(0, l - hit.t - 3) * 0.6 + (l < 8 ? 12 : 0);
      if (score < bs) { bs = score; best = { x, z }; }
    }
    return best;
  }

  shoot(dt, pl, d) {
    if (this.reactT > 0 || this.reloadT > 0 || this.fireCd > 0) return;
    if (this.role !== 'heavy' && Math.hypot(this.vel.x, this.vel.z) > 3.2) return; // running for cover: no firing from the hip on the move
    const g = this.game, w = this.weapon, def = WEAPONS[w.id];
    if (w.mag <= 0) { this.reloadT = def.reload + 0.4; if (this.rng() < 0.5) this.shout(['Reloading!', 'Changing mags!', 'Cover me, reloading!']); return; }
    if (Math.abs(angleWrap(this.face - this.yaw)) > 0.35) return;
    if (this.burst <= 0) {
      if (this.pauseT > 0 || !g.campaign.mayFire(this)) return;
      this.burst = def.scoped ? 1 : 2 + Math.floor(this.rng() * (d < 20 ? 4 : 3));
      if (this.role === 'heavy') this.burst += 5;
    }
    this.eye(_e); pl.chest(_c);
    if (this.rng() < 0.08) _c.y += 0.4;
    // the round takes time to get there: he leads a moving target, but only roughly
    const tof = d / (def.mv || 400), lead = 0.3 + this.rng() * 0.7;
    _c.x += pl.vel.x * tof * lead; _c.z += pl.vel.z * tof * lead;
    _d.copy(_c).sub(_e).normalize();
    // a marksman with a magnified optic holds far tighter at range than a man with a carbine
    let err = def.scoped ? 0.004 + d * 0.00006 : def.aiSpread * 0.7 + 0.015 + d * 0.0003;
    err *= 1 + Math.min(1, Math.hypot(pl.vel.x, pl.vel.z) / 6) * 0.7;
    if (pl.prone) err *= 1.25;
    if (Math.hypot(this.vel.x, this.vel.z) > 1) err *= 1.3;
    if (this.stateT < 2.5) err *= 1.6; // the first rounds go wide
    if (this.supp) err *= 1 + this.supp * 1.6; // rounds snapping past spoil his aim
    if (this.health < this.R.health * 0.5) err *= 1.25; // hit and hurting
    err *= this.prof.aim;
    _r.crossVectors(_d, UP).normalize(); _u.crossVectors(_r, _d).normalize();
    const a = this.rng() * Math.PI * 2, r = Math.sqrt(this.rng()) * err;
    _d.addScaledVector(_r, Math.cos(a) * r).addScaledVector(_u, Math.sin(a) * r).normalize();
    fireWeapon(g, this, _e, _d, w, { zero: d });
    w.mag--; this.recoil = 0.08; this.fireCd = 1 / (def.aiRate || def.rate);
    if (--this.burst <= 0) this.pauseT = (def.scoped ? 1.2 : 0.6) + this.rng() * 0.9;
  }

  // Lost sight of him but know roughly where he is: short bursts into that spot, to keep his head down
  // while the others move. Only now and then, and never into a wall right in front of the muzzle.
  suppressFire(dt, d) {
    if (this.reactT > 0 || this.reloadT > 0 || this.fireCd > 0 || this.pauseT > 0 || this.role === 'sniper') return;
    const g = this.game, w = this.weapon, def = WEAPONS[w.id];
    if (w.mag <= 0) { this.reloadT = def.reload + 0.4; return; }
    if (Math.abs(angleWrap(this.face - this.yaw)) > 0.3) return;
    if (this.burst <= 0) {
      if (this.rng() > 0.35 || g.time - (g.campaign.suppAt ?? -9) < 1.2) { this.pauseT = 1.5 + this.rng() * 2.5; return; }
      g.campaign.suppAt = g.time; this.burst = 2 + Math.floor(this.rng() * 4);
    }
    this.eye(_e); _c.set(this.point.x + (this.rng() - 0.5) * 3, this.point.y + 0.4 + this.rng() * 1.4, this.point.z + (this.rng() - 0.5) * 3);
    _d.copy(_c).sub(_e).normalize();
    const block = g.physics.raycast(_e, _d, 6, seeThrough);
    if (block) { this.burst = 0; this.pauseT = 2; return; }
    _d.x += (this.rng() - 0.5) * 0.05; _d.y += (this.rng() - 0.5) * 0.03; _d.z += (this.rng() - 0.5) * 0.05; _d.normalize();
    fireWeapon(g, this, _e, _d, w, { zero: d });
    w.mag--; this.recoil = 0.08; this.fireCd = 1 / (def.aiRate || def.rate);
    if (--this.burst <= 0) this.pauseT = 1.8 + this.rng() * 2.5;
  }

  // ---------------- legs ----------------
  move(dt) {
    const g = this.game, P = g.physics;
    let mx = 0, mz = 0, speed = 0;
    if (this.go) {
      [mx, mz] = this.heading(this.go);
      speed = this.go.speed;
      if (mx || mz) {
        // step round whatever is in the way
        if (this.detourT > 0) { this.detourT -= dt; mx = Math.sin(this.detour); mz = Math.cos(this.detour); }
        else if (P.blockedAt(this.pos.x + mx * 1.3, this.pos.z + mz * 1.3, this.pos.y, 0.4)) {
          const a0 = Math.atan2(mx, mz);
          for (const o of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) {
            const a = a0 + o * this.side, x = Math.sin(a), z = Math.cos(a);
            if (!P.blockedAt(this.pos.x + x * 1.3, this.pos.z + z * 1.3, this.pos.y, 0.4)) { mx = x; mz = z; break; }
          }
        }
        // in a fight they keep facing the enemy; otherwise they look where they walk
        if (this.face === null || !(this.visible && this.state === 'combat')) this.face = Math.atan2(-mx, -mz);
      }
    }
    if (this.face !== null) this.yaw = dampAngle(this.yaw, this.face, this.state === 'combat' ? 9 : this.calm || this.scanning ? 2.6 : 5, dt);
    this.crouch = this.wantCrouch && this.onGround && !speed;
    if (g.world.inWater(this.pos.x, this.pos.z, this.pos.y)) speed *= 0.6;
    if (this.health < this.R.health * 0.4) speed *= 0.65; // badly hit: he limps
    if (this.legT > 0) { this.legT -= dt; speed *= 0.6; }
    this.vel.x = damp(this.vel.x, mx * speed, 9, dt); this.vel.z = damp(this.vel.z, mz * speed, 9, dt);
    if (!speed && this.onGround && Math.abs(this.vel.x) + Math.abs(this.vel.z) < 0.02) { this.vel.set(0, 0, 0); this.height = this.crouch ? 1.3 : 1.8; return; } // standing still costs nothing
    this.vel.y -= GRAV * dt;
    if (g.world.inWater(this.pos.x, this.pos.z, this.pos.y) && this.pos.y < g.world.waterLevel(this.pos.x, this.pos.z) - 0.5) this.vel.y = Math.min(this.vel.y + GRAV * 1.25 * dt, 4.2);
    this.height = this.crouch ? 1.3 : 1.8;
    P.moveCharacter(this, dt);
    // boots the player can hear
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 1 && (this.stepT -= dt * hs) <= 0) {
      this.stepT = hs > 2.5 ? 2.3 : 1.5;
      const L = g.audio.listener, x = this.pos.x - L.x, z = this.pos.z - L.z;
      if (x * x + z * z < 30 * 30) g.audio.step(this.pos);
    }
    // stuck?
    this.stuckT += dt;
    if (this.stuckT > 1.3) {
      if (speed > 1 && Math.hypot(this.pos.x - this.lastPos.x, this.pos.z - this.lastPos.z) < 0.5) {
        // no hopping: a soldier who is stuck steps aside and finds another way round
        this.side *= -1; this.detourT = 0.9; this.detour = Math.atan2(mx, mz) + this.side * (1.2 + this.rng()); this.path = null; this.repathT = 0;
        this.jams = (this.jams || 0) + 1;
        if (this.jams > 4) { this.jams = 0; this.cover = null; this.goal = null; if (this.calm && this.orders.type === 'patrol') this.orders.i++; }
      } else this.jams = 0;
      this.stuckT = 0; this.lastPos.copy(this.pos);
    }
  }

  // Unit vector towards a goal: along a path through a base, straight across country.
  heading(go) {
    const C = this.game.campaign, px = this.pos.x, pz = this.pos.z;
    let { x, z } = go;
    const grid = go.direct ? null : C.gridAt(px, pz);
    if (grid) {
      if (!grid.inside(x, z)) { // leaving: head for the edge of the grid first
        const m = 1.6; x = clamp(x, grid.x0 + m, grid.x0 + grid.n - m); z = clamp(z, grid.z0 + m, grid.z0 + grid.n - m);
      }
      const stale = !this.path || this.repathT <= 0 || Math.hypot(x - this.pathX, z - this.pathZ) > 3;
      if (stale && C.pathBudget > 0) {
        C.pathBudget--;
        this.path = grid.clear(px, pz, x, z) ? [{ x, z }] : grid.find(px, pz, x, z) || [{ x, z }];
        this.pathX = x; this.pathZ = z; this.repathT = 4 + this.rng() * 3;
      }
      if (this.path) {
        while (this.path.length > 1 && Math.hypot(this.path[0].x - px, this.path[0].z - pz) < 0.75) this.path.shift();
        x = this.path[0].x; z = this.path[0].z;
      }
    } else this.path = null;
    const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz);
    return l < 0.3 ? [0, 0] : [dx / l, dz / l];
  }

  dropItems() {
    // what is left in his pouches: a magazine or two of his own calibre
    const items = [ammoFor(this.weapon.id, this.rng, Math.round((this.role === 'heavy' ? 2 : 1) * WEAPONS[this.weapon.id].mag * (0.6 + this.rng() * 0.6)))];
    if (this.rng() < 0.22) items.push({ kind: 'heal', id: this.rng() < 0.7 ? 'bandage' : 'shield_s', count: 1 });
    if (this.role === 'boss') items.push({ ...this.weapon, rarity: 0, mag: WEAPONS[this.weapon.id].mag });
    else if (this.rng() < 0.15) items.push({ ...this.weapon, rarity: 0, mag: WEAPONS[this.weapon.id].mag });
    return items;
  }
}
