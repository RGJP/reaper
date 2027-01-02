// The enemy: Corvane, the private security company holding the island. Soldiers stand guard or walk
// patrols, react to what they see and hear, and fight only the player. A soldier is
//   calm     on post or on patrol
//   suspect  heard or half-saw something: stops, looks, goes to check
//   combat   has been told, or can see, where the player is
//   search   lost the player, combing the area
// What one soldier knows reaches the others through their group (see campaign.js).
import { blends } from './camofit.js';
import { LINK, inDen, onRoof, under } from './hollow.js';
import { sameFloor } from './nereid.js';
import { sameDeck } from './shrike.js';
import { SWIM, checkSwim, moveSwim, surge } from './swim.js';
import * as THREE from 'three';
import { Actor, GRAV } from './actor.js';
import { WEAPONS, fireWeapon, ammoFor } from './weapons.js';
import { seeThrough } from './physics.js';
import { angleWrap, clamp, damp, lerp, pick } from './util.js';
import { glintMat, LIGHT_MATS } from './lamps.js';
import { beam, clipBeam, dropBeam } from './torch.js';

// react: reaction-time multiplier, aim: aim-error multiplier, sight: spotting range, notice: how fast they make you out,
// hurt: share of a weapon's damage the player takes, guns: soldiers firing at once, keen: how sharp their eyes and ears
// are until the fighting starts, close: how fast a man a few steps in front of them is made out, cool: a man dropped beside them by a quiet gun starts a search, not a firefight,
// open: how much further off than `sight` a man in plain view is made out in the end
export const DIFFICULTY = {
  easy: { react: 1.4, aim: 1.6, sight: 0.6, notice: 0.7, hurt: 0.45, guns: 2, keen: 0.85, cool: true, close: 0.75, open: 1.6 },
  normal: { react: 1.0, aim: 1.15, sight: 1.0, notice: 1, hurt: 0.72, guns: 3, keen: 0.75, cool: true, close: 0.9, open: 2.1 },
  hard: { react: 0.75, aim: 0.85, sight: 1.2, notice: 1, hurt: 1.0, guns: 4, keen: 0.88, close: 1, open: 2 },
  realistic: { react: 0.65, aim: 0.75, sight: 1.25, notice: 1.1, hurt: 1.35, guns: 5, keen: 1, taken: 1.6, close: 1.25, open: 1.9 },
};

const gear = (o) => ({ guard: true, skin: '#c69a77', hair: '#2b1d14', shoes: '#25231f', gloves: '#22231f', accent: '#22231f', pack: '#2a2c27', ...o });
export const ROLES = {
  rifle: { title: 'Rifleman', gun: 'ar', health: 62, armor: 0, sight: 58, walk: 1.45, run: 4.6, range: 22, outfit: gear({ key: 'rifle', shirt: '#73786a', pants: '#646a5b', vest: '#474b43', helmet: '#565c4e', beard: 0.7 }) },
  scout: { title: 'Scout', gun: 'smg', health: 58, armor: 0, sight: 55, walk: 1.6, run: 5.2, range: 12, outfit: gear({ key: 'scout', shirt: '#857f70', pants: '#6c675b', vest: '#54524a', cap: '#5f5d50', mask: '#4d4b45', gaiter: true }) },
  sniper: { title: 'Sniper', gun: 'sniper', health: 58, armor: 0, sight: 95, walk: 1.4, run: 4.4, range: 60, outfit: gear({ key: 'sniper', shirt: '#7d7f60', pants: '#6c6e54', vest: '#565943', cap: '#666947', mask: '#5a5d44' }) },
  heavy: { title: 'Heavy', gun: 'ar', health: 100, armor: 110, sight: 52, walk: 1.25, run: 3.4, range: 16, outfit: gear({ key: 'heavy', heavy: true, shirt: '#595c60', pants: '#4e5154', vest: '#36383b', helmet: '#3c3f43', mask: '#2e3032' }) },
  // in the station under the sea: chemical protection suits, a gas mask, a short gun (lab.js)
  hazmat: { title: 'Site Guard', gun: 'smg', health: 58, armor: 0, sight: 50, walk: 1.35, run: 4.4, range: 11, outfit: gear({ key: 'hazmat', shirt: '#545a48', pants: '#4e5443', vest: '#2f3430', cap: '#4a503f', mask: '#1d2021', gloves: '#1f2222', shoes: '#1f2222' }) },
  boss: { title: 'Commander', gun: 'ar', health: 90, armor: 40, sight: 55, walk: 1.3, run: 4.4, range: 20, outfit: gear({ key: 'boss', shirt: '#646b5c', pants: '#565c50', vest: '#42463c', cap: '#26272a', beard: 0.5 }) },
};
const SURNAMES = ['Vance', 'Kolt', 'Dressler', 'Marsh', 'Okafor', 'Renner', 'Lindqvist', 'Brandt', 'Sato', 'Kessler', 'Moreau', 'Haddad',
  'Novak', 'Petrov', 'Harte', 'Duarte', 'Mbeki', 'Fischer', 'Rourke', 'Castillo', 'Weiss', 'Tanaka', 'Bishop', 'Kowalski', 'Ferro', 'Ivanov',
  'Lund', 'Garza', 'Pryce', 'Adeyemi', 'Vance', 'Carver', 'Sokolov', 'Quinn', 'Albrecht', 'Mercer', 'Ruiz', 'Hollis', 'Stavros', 'Nyberg'];

const _e = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
const LEAVES = 0.4; // metres of foliage that hide whatever is behind
const GLIMPSE = 0.25; // how much of the player must show to be noticed: a head will do, an elbow won't
const UP = new THREE.Vector3(0, 1, 0);
// a spent case: seconds spent right where it lay, picking it up and turning it over (time enough to creep up on him), then
// seconds poking about the area before going back
const CRATE = { close: 7, by: 1.6, look: 5.5 }; // a crate that moved: metres from which a second time gives him away, how near he comes, seconds he stands over it
const LURE = { hold: 15, holdVar: 4, search: 14 };
// Looking about from one spot, as offsets from the way he was facing, each held for SCAN_STEP seconds:
// a turn to one side, a hold, across to the other, back towards the front, a look over the shoulder.
// Never round and round on the spot.
const SCAN = [-0.75, -0.75, 0.85, 0.85, 0.2, -1.65, -1.65, -0.25], SCAN_STEP = 1.35;

// The glint is a point to the eye at any distance: one size on the screen, whichever camera draws it (bare eyes, a sight's
// magnified picture), somewhat larger through a glass that gathers more of it, and never less than the lens itself.
function pointSize(r, scene, cam) {
  const e = cam.matrixWorld.elements, p = this.position, d = Math.hypot(p.x - e[12], p.y - e[13], p.z - e[14]);
  const half = Math.tan(cam.fov * Math.PI / 360);
  this.scale.setScalar(Math.max(0.2, 2 * d * half * 0.026 * Math.max(1, 0.81 / half) ** 0.4)); this.updateMatrixWorld(true);
}

const WADE = 0.35; // water a guard will walk through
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
  get eyeY() { return this.deck ? 1.12 : super.eyeY; }
  get fullMag() { return WEAPONS[this.weapon.id].mag; }
  get prof() { return DIFFICULTY[this.game.settings.difficulty] || DIFFICULTY.normal; }
  get calm() { return this.state === 'calm'; }

  deploy(x, z, y, yaw, group, orders) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw;
    this.group = group; this.orders = orders;
    this.alive = true; this.mode = 'ground'; this.health = this.R.health; this.shield = this.R.armor; this.deadT = 0;
    this.crouch = false; this.found = false; this.missed = false; this.diedAt = undefined; this.checking = false; this.dragged = false; this.grab = null; this.animState.held = 0; this.animState.faceDown = null; this.animState.hauled = null; this.animState.arrest = this.animState.down = this.animState.stuck = null; if (this.animState.jump) { this.animState.jump = null; this.model.body.rotation.set(0, 0, 0); } this.claimed = this.onFoot = false; this.animState.disarmed = this.prisoner = false; this.yields = null; this.coverT = 0; this.corpseTime = 360; this.lastAttacker = null; this.attackedAt = -99; this.kills = 0; this.supp = 0; this.lampDead = false;
    // (nothing left over from the last time he was alive: how he fell, a stun, a leg wound, a drone he was watching)
    Object.assign(this.animState, { fallPlan: null, fallK: 0, fellBy: 0, flashed: 0, riding: false, seat: null, touch: null, knife: 0 }); this.flashT = 0; this.legT = 0; this.sky = null; this.fallPlan = null; this.deadTwist = 0; this.dropV = undefined;
    this.weapon.mag = WEAPONS[this.weapon.id].mag;
    this.yawV = 0; this.duckT = 0; this.shock = null; this.k9 = null; this.dogT = 0; this.dogSay = undefined; this.hurtBack = false; this.look = this.leanF = this.leanR = 0; this.stride = 0.93 + this.rng() * 0.14; // (no two men walk alike)
    this.foe = null; this.lostFoe = false; this.script = null; this.nades = this.role === 'sniper' ? 0 : this.role === 'heavy' ? 2 : 1; this.throwT = 0; this.nadeT = 3;
    this.stand(); this.reach = this.R.sight * this.prof.sight * this.prof.keen; this.wide = 1; this.fan = 0;
    this.thinkT = this.rng() * 0.4; this.stuckT = 0; this.detourT = 0; this.side = this.rng() < 0.5 ? 1 : -1;
    this.lastPos = this.pos.clone(); this.stepT = 0; this.senseAt = this.game.time;
    this.setHeld('rifle', this.weapon);
    this.model.root.position.copy(this.pos); this.model.root.rotation.y = yaw;
  }
  // back to the daily routine
  stand() {
    this.state = 'calm'; this.crate = null; this.lured = false; this.coin = null; this.animState.pick = 0; this.target = null; this.visible = false; this.aware = 0; this.path = null; this.cover = null;
    this.job = null; this.flee = null; this.sector = null; this.fl = null; this.inCover = false; this.stateT = 0; this.pauseT = 0; this.waitT = 1 + this.rng() * 3; this.fireCd = 0; this.reloadT = 0; this.burst = 0; this.reactT = 0; this.called = false; this.repathT = 0; this.tactT = 0; this.yaw0 = this.yaw;
  }




  // A sniper's scope catches the sun when it is turned your way: a small hard point of light on the front lens. It comes
  // up as he settles on you and goes as he turns off, and holds steady in between but for the drift of his aim.
  glint(dt) {
    const g = this.game, cam = g.camera, C = cam.position, G = this.glare;
    let to = 0, d = 0;
    if (this.alive && this.gun && !(g.tod && g.tod.night) && this.state !== 'calm' && !(this.reloadT > 0) && this.model.root.visible) {
      const dx = C.x - this.pos.x, dz = C.z - this.pos.z; d = Math.hypot(dx, dz);
      const off = Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw));
      if (d > 35 && off < 0.2) {
        // brightest with the sun at your back, weak with it behind him, next to nothing under cloud
        const s = g.sunDir, h = Math.hypot(s.x, s.z) || 1, front = (dx * s.x + dz * s.z) / (d * h);
        to = clamp((0.2 - off) / 0.12, 0, 1) * (0.7 + 0.3 * front) * clamp(1.25 - 1.5 * ((g.wx && g.wx.cover) || 0), 0, 1) * clamp((d - 35) / 15, 0, 1);
      }
    }
    if (!G && to <= 0) return;
    const S = G || (this.glare = new THREE.Sprite(glintMat()));
    if (!G) { LIGHT_MATS.add(S.material); S.material.visible = g.optic !== 'thermal'; S.renderOrder = 64; S.visible = false; S.onBeforeRender = pointSize; g.scene.add(S); this.shine = 0; }
    this.shine = damp(this.shine, to, 9, dt);
    S.visible = this.shine > 0.02 && !!this.gun && this.model.root.visible;
    if (!S.visible) return;
    const t = g.time + this.seed;
    S.material.opacity = this.shine * (0.94 + 0.04 * Math.sin(t * 0.83) + 0.02 * Math.sin(t * 2.17));
    S.material.color.set('#ffffff').lerp(g.sun.color, 0.6);
    this.gun.group.localToWorld(S.position.set(0, 0.165, -0.42)); // the objective (guns.js sniper)
    S.position.lerp(C, Math.min(0.5, 0.12 / S.position.distanceTo(C)));
  }
  // at night the rifle's weapon light is on
  torch() {
    const night = this.game.world.dark(this.pos, this.game);
    if (!night && !this.lamp) return;
    if (night && this.gun && this.lampOn !== this.gun) {
      if (this.lamp) dropBeam(this.lamp);
      this.lamp = beam(); this.lampOn = this.gun;
      this.gun.muzzle.add(this.lamp); this.lamp.scale.setScalar(1 / (this.gun.group.scale.x || 1));
    }
    if (this.lamp) this.lamp.visible = !!night && this.alive && !this.grab && !this.lampDead; // (shot out: lights.js)
    // where it falls (torch.js): looked at every frame close to, less often further off
    if (this.lamp && this.lamp.visible && this.model.root.visible) {
      const c = this.game.camera.position, d2 = (this.pos.x - c.x) ** 2 + (this.pos.z - c.z) ** 2;
      if ((this.clipT = (this.clipT || 0) - 1) <= 0) { clipBeam(this.lamp, this.game.physics); this.clipT = d2 < 30 * 30 ? 1 : d2 < 90 * 90 ? 4 : 12; }
    }
  }
  // ---------------- senses ----------------
  // whether that light of his, if he still has one, is on somebody there
  beams(dx, dz, d) { return d < 32 && !!this.lamp && this.lamp.visible && Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) < 0.3; }
  perceive() {
    const g = this.game, pl = g.player, since = Math.min(0.7, g.time - this.senseAt); this.senseAt = g.time;
    let seen = false, showing = 0;
    if (pl.box.on && this.boxN !== pl.box.n) { if (pl.alive && !pl.cloak) this.crateMoved(pl, since); } // (under his crate: nobody to be seen)
    else if (pl.alive && pl.mode === 'ground' && !pl.under && !pl.cloak) { // (cloak: dev, invisible: main.js)
      const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, fight = this.state === 'combat', flatD = Math.hypot(dx, dz), up = pl.pos.y - this.pos.y;
      const aloft = (!!pl.chute || (pl.riding && pl.ride.heli && !pl.ride.landed)) && pl.pos.y - g.world.floorAt(pl.pos.x, pl.pos.z, pl.pos.y) > 3, d = aloft ? Math.hypot(flatD, up) : flatD;
      const recent = g.time - this.attackedAt < 4, keen = fight ? 1 : this.prof.keen;
      // Men on watch look along the ground, not at the sky: somebody up there, on a canopy or in a helicopter, is only made
      // out low down and close by. Unless he is shooting, or they are in a fight with him already.
      const above = aloft && !fight && !recent && g.time - pl.lastShot > 3;
      let maxD = this.R.sight * this.prof.sight * keen * (fight ? 1.6 : this.calm ? 1 : 1.25) * (g.wx ? g.wx.sight : 1) * (g.world.dark(pl.pos, g) && !pl.lit && !this.beams(dx, dz, d) ? 0.42 : 1); // in the dark, unless caught in the torch beam
      // lying in long grass a man all but disappears, as long as he keeps still
      const sp0 = Math.hypot(pl.vel.x, pl.vel.z), grass = pl.riding ? 0 : g.world.grassAt(pl.pos.x, pl.pos.z) * (sp0 > 0.4 ? 0.5 : 1);
      if (above) maxD *= pl.riding ? 0.75 : 0.4; else if (pl.riding) maxD = Math.max(maxD, 85); else if (pl.flat) maxD *= 0.4 * (1 - grass * 0.5); else if (pl.crouch) maxD *= 0.68 * (1 - grass * 0.2);
      // A few steps off there is no missing him, dark or not, on any difficulty: within `close` metres and anywhere in
      // front (the corner of the eye too) he is made out in a second or so. Low and still shortens it, long grass more.
      const close = pl.riding || aloft ? 0 : (g.world.dark(pl.pos, g) && !pl.lit ? 8 : 12) * (pl.flat ? 0.5 * (1 - grass * 0.6) : pl.crouch ? 0.82 * (1 - grass * 0.25) : 1);
      maxD = Math.max(maxD, close);
      if (recent) maxD = 170;
      // a rifle is not much use past a hundred-odd metres: only a marksman with a scope keeps a man in sight, and
      // fires, much further than that. Out beyond it, a man in the open is simply not picked out any more.
      maxD = Math.min(maxD, this.marksman ? 210 : 125);
      if (this.deck && !fight && !recent) maxD = Math.min(125, maxD * 2); // (a watch kept over open water, and nothing in the way)
      if (fight && g.time - pl.lastShot < 1.5) maxD = Math.max(maxD, Math.min(this.marksman ? 210 : 125, maxD * 1.35)); // (he gives himself away)
      const absorbed = this.lured && this.lureT > 0; // staring at the case: no wider a look than on a quiet patrol
      const wide = fight || recent ? 1.9 : this.calm || absorbed ? (this.prof.notice < 1 ? 0.8 : 1.0) : 1.3;
      this.reach = maxD; this.wide = wide; // (his cone on the minimap: tacmap.js)
      // Past that he is not gone from the world: a man in plain view, on his feet in the open, catches the eye in the end, only later the
      // further off he is. Low down, or in the dark, much less so.
      const dim = g.world.dark(pl.pos, g) && !pl.lit && !this.beams(dx, dz, d), far = this.deck || above || fight || recent ? maxD : Math.max(maxD, Math.min(this.marksman ? 150 : 125, maxD * (dim ? 1.3 : pl.flat && !pl.riding ? 1.35 : this.marksman ? 1.5 : this.prof.open)));
      if (d < far) {
        const ang = Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)), sp = Math.hypot(pl.vel.x, pl.vel.z);
        // close by, it comes down to how much noise you make
        const ears = aloft ? 0 : pl.riding ? 35 : pl.prone ? 1 : pl.crouch ? (sp > 0.5 ? 2 : 1.2) : pl.sprinting ? 11 * keen : sp > 1 ? 6 * keen : 2;
        const upon = d < close && ang < 1.35 && !(this.lured && this.lureT > 0);
        if (above && Math.atan2(up, flatD) > (this.calm ? 0.3 : 0.6)) showing = 0; // over his head: nobody looks up there
        else if (upon || ang < wide || d < ears) {
          showing = d > maxD && !this.lineTo((this.eye(_e), pl.chest(_c))) ? 0 : this.exposure(pl); // (far off, one look first: mostly there is something in between)
          seen = showing >= (d > maxD ? 0.6 : GLIMPSE);
        }
        if (seen) {
          let rate = d < maxD ? 0.32 + 1.7 * (1 - d / maxD) ** 1.5 : lerp(0.32, 0.08, (d - maxD) / (far - maxD));
          if (pl.flat && !pl.riding) rate *= (sp < 0.3 ? 0.25 : 0.45) * (1 - grass * 0.6); else if (pl.crouch) rate *= 0.6 * (1 - grass * 0.3);
          if (sp < 0.3) rate *= 0.75; else if (sp > 6 && !above) rate *= 1.4;
          if (above) rate *= 0.5;
          if (g.time - pl.lastShot < 0.5) rate *= pl.suppressed ? (pl.held()?.id === 'pistol' ? 1.8 : 3) : 5; // (a rifle, silencer or not, kicks up dust and gas)
          if ((!this.calm && !(this.lured && this.lureT > 0)) || g.time < this.group.waryUntil) rate *= 1 + 0.5 * keen * keen;
          if (d < 4) rate *= 3;
          rate *= Math.min(1, showing * 1.15); // half hidden takes far longer to make out
          // Dressed for the ground he is on (camofit.js), a man takes one second longer to make out. Not in a fight, nor by who shoots, rides or flies.
          if (!fight && !recent && !pl.riding && !aloft && g.time - pl.lastShot > 1.5 && (this.blend || 0) < 1 && blends(g)) this.blend = (this.blend || 0) + since;
          else this.aware = fight || recent ? 1 : Math.max(this.aware + rate * keen * this.prof.notice * this.prof.sight / this.prof.react * since,
            upon ? this.aware + (0.6 + 2.4 * (1 - d / close)) * this.prof.close * Math.min(1, showing * 1.3) * (this.calm ? 1 : 1.4) * since : 0);
        }
      }
    }
    if (!seen && this.blend) this.blend = Math.max(0, this.blend - since * 0.3);
    if (!seen) this.aware = Math.max(this.state === 'suspect' ? 0.2 : 0, this.aware - since * (this.state === 'combat' ? 0.1 : 0.3));
    const spotted = seen && this.aware >= 1;
    if (spotted) {
      if (!this.visible || this.state !== 'combat') this.reactT = (0.5 + this.rng() * 0.5) * this.prof.react;
      this.visible = true; this.point.copy(pl.pos);
      this.group.saw(this);
      if (this.state !== 'combat') this.engage(pl.pos, true, this.game.reflex.spot(this));
    } else {
      this.visible = false;
      if (seen && this.aware > (this.prof.cool ? 0.5 : 0.35) && this.calm) this.investigate(pl.pos, 1);
      else if (seen && this.state === 'suspect' && (!this.lured || this.aware > 0.6)) { this.point.copy(pl.pos); this.lured = this.glance = false; this.coin = null; }
    }
    if (this.deck) return;
    if (spotted) { this.foe = null; this.lostFoe = false; } else this.seekFoe();
    if (this.state !== 'combat') { this.lookForBodies(); if (this.state === 'calm') this.lookForTracks(); }
  }
  // A crate, as far as he can tell, and so not worth a look, unless he sees it move. Then he goes and stands over it. If it moves again with him
  // close by and looking, or with men out hunting, he knows what is in it.
  crateMoved(pl, since) {
    const g = this.game, B = pl.box, dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz), hunt = this.state === 'combat' || this.state === 'search'; this.odd = Math.max(0, (this.odd || 0) - (B.moving ? 0 : 0.12 * since));
    if (!B.moving || this.foe || Math.abs(pl.pos.y - this.pos.y) > 14) return;
    const dark = g.world.dark(pl.pos, g) && !pl.lit && !this.beams(dx, dz, d), far = Math.min(this.marksman ? 110 : 75, this.R.sight * this.prof.sight * (g.wx ? g.wx.sight : 1) * (dark ? 0.42 : 1) * (this.calm ? 0.75 : 1));
    // Within a couple of steps he hears it scrape, no further off than he hears a man creep up on him; set on a case he has found, not before it all but touches him
    const set = this.lured && this.lureT < this.lureHold;
    if (d > Math.max(far, 6) || d > (set ? 1.2 : 2) && Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) > (this.calm || set ? 1 : 1.35) || this.exposure(pl) < GLIMPSE) return;
    this.odd += (0.55 + 2 * Math.max(0, 1 - d / Math.max(far, 6)) ** 1.5) * this.prof.notice * this.prof.keen * since;
    if (this.odd < (this.crate ? 0.75 : 0.5)) return;
    if (hunt || this.crate && d < CRATE.close) { this.boxN = B.n; this.aware = 1; this.crate = null; this.shoutAt = -9; this.shout(['He\'s in the crate!', 'The crate! He\'s under the crate!', 'That\'s no crate! Contact!'], true); return; }
    this.odd = 0; const first = !this.crate; this.point.copy(pl.pos); this.lured = false; this.coin = null; this.crate = { t: 0, wait: first ? 0.9 + this.rng() * 0.8 : 0.3 }; this.path = null;
    if (this.state !== 'suspect') { this.state = 'suspect'; this.called = false; this.arriveT = null; } this.stateT = 0; this.aware = Math.max(this.aware, 0.35);
    if (first) this.shout(['Did that crate just move?', 'Hold on. That crate moved.', 'Hey. Was that crate there before?', 'That crate... I\'m going to take a look.'], true);
  }
  // (or it stands where no crate should be, in the middle of the road: traffic.js)
  seeCrate(p, lines) { this.point.copy(p); this.lured = this.glance = false; this.coin = null; this.crate = { t: 0, wait: 0.5 }; this.path = null; this.state = 'suspect'; this.called = false; this.arriveT = null; this.stateT = 0; this.shoutAt = -9; this.shout(lines, true); }
  // Over to it, right up to it, a good look, down on his haunches and up again, and back to what he was doing.
  doCrate(dt, post, dx, dz, d) {
    const c = this.crate, to = Math.atan2(-dx, -dz), pl = this.game.player; this.face = to;
    if (this.stateT > 45 || post && this.stateT > 7) { this.stand(); return; }
    if (post || this.stateT < c.wait) return;
    if (d > CRATE.by && !c.t) { this.go = { x: this.point.x, y: this.point.y, z: this.point.z, speed: d > 12 ? 2.4 : d > 5 ? 1.7 : 1.2, direct: d < 3.4, near: true, beat: d < 3.4 }; if (d < 2.4 && (c.shut = (c.shut || 0) + dt) > 2.5) c.t = 0.01; return; }
    if (!c.t && !(pl.box.on && pl.pos.distanceTo(this.point) < 1.5)) { this.shout(['Where did it go?', 'There was a crate here a minute ago.'], true); this.searchAlone(_c.copy(this.point), 22, 8); return; } // gone while he was not looking
    c.t += dt; this.face = to + Math.sin(c.t * 0.9) * 0.22; this.wantCrouch = c.t > 1.4 && c.t < 3.4;
    if (c.t > CRATE.look) { this.shout(['Just a crate.', 'It\'s nothing. Just a crate.', 'I need some sleep.'], true); this.stand(); }
  }
  // The friendly forces' men (bandit.js): with no player in sight, one of them will do to shoot at. It is a fight between those
  // two: it puts nobody on to the player.
  seekFoe() {
    const g = this.game, f = this.grab || this.flashT > 0 ? null : (g.mate && !g.player.cloak && g.mate.decoy(this)) || (g.bandit ? g.bandit.target(this) || g.raid.target(this) : null);
    if (f) this.takeOn(f); else if (this.foe) { this.foe = null; this.visible = false; this.lostFoe = true; }
  }
  takeOn(f) {
    const first = this.state !== 'combat'; this.foe = f; this.visible = true; this.lostFoe = false; this.point.copy(f.pos);
    if (first) { this.state = 'combat'; this.stateT = 0; this.path = null; this.cover = null; this.tactT = 0; this.called = true; this.reactT = Math.max(this.reactT, (0.6 + this.rng() * 0.7) * this.prof.react); this.shout(!f.bandit ? ['Contact! Contact {dir}!', 'Shooter! Over there!', 'We\'re under attack! Return fire!'] : ['Contact! Veyrans!', 'There they are! Open fire!', f.crew ? 'Veyrans! They\'re inside our lines!' : 'That\'s their camp! Hit them!']); }
  }
  // shot at by one of them
  shotAtBy(f) { this.supp = Math.min(0.6, (this.supp || 0) + 0.12); this.suppAt = this.game.time; if (this.state !== 'combat' && !this.grab && !(this.flashT > 0)) { this.takeOn(f); if (this.orders.type !== 'tower') this.dashToCover(4); } }
  // A grenade landing close: he sees it or hears it clink, takes a moment to believe it, then runs from it.
  mindGrenades() {
    const g = this.game, F = g.campaign.frags; if (!F.length || this.flee || this.grab || this.orders.type === 'tower') return;
    for (const f of F) {
      if (f.coin || f.kind === 'smoke' || f.t > 3 || (f.dodged && f.dodged.has(this)) || !(f.landed || f.still || f.t < 1.4)) continue;
      const p = f.m.position, dx = this.pos.x - p.x, dz = this.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > 7.5 || Math.abs(p.y - this.pos.y) > 2.5 || d > 1.5 && g.campaign.walled(this.eye(_e), p)) continue; // (nor through a wall)
      (f.dodged || (f.dodged = new Set())).add(this);
      if (this.rng() < 0.2) { this.duckT = f.t + 0.5; continue; } // some only freeze and curl up
      // away from it, or behind something if there is anything near enough
      const P = g.physics, a0 = Math.atan2(dz, dx); let best = null, bs = -1e9;
      for (let i = 0; i < 9; i++) {
        const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42, r = 6.5, x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r, y = g.world.floorAt(x, z, this.pos.y);
        if (Math.abs(y - this.pos.y) > 2.2 || this.wetAt(x, z) > WADE || P.blockedAt(x, z, y, 0.4) || P.blockedAt(this.pos.x + Math.cos(a) * 1.5, this.pos.z + Math.sin(a) * 1.5, this.pos.y, 0.4)) continue;
        _e.set(p.x, p.y + 0.3, p.z); _d.set(x - p.x, y + 0.7 - _e.y, z - p.z); const l = _d.length();
        const sc = Math.hypot(x - p.x, z - p.z) + (P.raycast(_e, _d.divideScalar(l), l, seeThrough) ? 7 : 0);
        if (sc > bs) { bs = sc; best = { x, z }; }
      }
      if (!best) { this.duckT = f.t + 0.5; continue; }
      this.flee = { ...best, wait: (0.18 + this.rng() * 0.3) * this.prof.react, t: f.t + 0.7 }; this.cover = null; this.burst = 0;
      this.shout(['Grenade!', 'Grenade! Move!', 'Frag! Get away from it!', 'Get clear!'], true);
      return;
    }
  }
  // The man beside him goes down. He need not have heard a shot: he saw him fall.
  witness(victim, killer) { if (this.yields) return;
    if (this.grab || this.shock || !this.group) return;
    const dx = victim.pos.x - this.pos.x, dz = victim.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d > (this.state === 'combat' ? 38 : 38 * this.prof.keen) || Math.abs(victim.pos.y - this.pos.y) > 9) return;
    if (this.state === 'combat') { if (d < 14) { this.supp = Math.min(1, (this.supp || 0) + 0.35); this.suppAt = this.game.time; this.tactT = Math.min(this.tactT, 0.4); } return; }
    if (Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) > (d < 6 ? 1.7 : 1.05)) return;
    this.eye(_e); if (!this.lineTo(_c.set(victim.pos.x, victim.pos.y + 1.0, victim.pos.z))) return;
    // from the way he fell it can be told roughly where the round came from, no more than that
    const p = new THREE.Vector3().copy(victim.pos), knife = victim.lastHit && (victim.lastHit.cause === 'knife' || victim.lastHit.cause === 'ko' || victim.lastHit.cause === 'bite');
    if (killer && killer.isPlayer && !knife) {
      const kx = killer.pos.x - victim.pos.x, kz = killer.pos.z - victim.pos.z, kd = Math.hypot(kx, kz) || 1, r = Math.min(kd, 45), a = Math.atan2(kz, kx) + (this.rng() - 0.5) * (kd < 25 ? 0.3 : 0.9);
      p.x += Math.cos(a) * r; p.z += Math.sin(a) * r; p.y = this.game.world.floorAt(p.x, p.z, killer.pos.y);
    }
    this.shock = { t: (0.3 + this.rng() * 0.45) * this.prof.react, p, victim, quiet: !!(killer && (killer.dog || killer.isPlayer && (knife || killer.suppressed))) };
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
    const low = pl.flat && !pl.riding, mid = pl.crouch && !pl.riding, yaw = low ? pl.bodyYaw : pl.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw), W = this.game.world;
    this.eye(_e);
    const part = (w, side, back, y) => {
      _c.set(pl.pos.x + rx * side - rz * back, pl.pos.y + y, pl.pos.z + rz * side + rx * back);
      if (low) _c.y = Math.max(_c.y, W.floorAt(_c.x, _c.z, pl.pos.y) + 0.2);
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
    const night = this.game.world.dark(this.pos, this.game), reach = night ? (this.lamp && this.lamp.visible ? 7 : 3.5) : 9 * this.prof.keen;
    const near = [];
    for (const p of L) {
      if (p.seen || p.t > 150) continue;
      const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > reach || Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) > 1.0) continue;
      near.push(p);
    }
    if (!near.length) return; this.eye(_e); const hit = near.sort((a, b) => b.n - a.n).slice(0, 4).find((p) => this.lineTo(_c.set(p.x, p.y + 0.15, p.z))); // (the freshest he can see from there: not through the wall of a hut)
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
  // what lies on the ground out there he makes out from as far off as by day only if there is light on it, his own or any other
  makesOut(p, dx, dz, d, far) { const g = this.game; return d < far * 0.42 || !g.world.dark(p, g) || this.beams(dx, dz, d) || g.campaign.lamps.shone(p, 0.35); }
  lookForBodies() {
    // blood on the ground where somebody fell, even with no body left beside it
    const E = this.game.effects;
    for (const p of E.poolList) {
      if (p.seen || p.r < 0.3) continue;
      const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 14 * this.prof.keen || Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) > 0.9 || !this.makesOut(p, dx, dz, d, 14 * this.prof.keen)) continue;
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
      if (d > 26 * this.prof.keen || Math.abs(angleWrap(Math.atan2(-dx, -dz) - this.yaw)) > 1.1 || !this.makesOut(b.pos, dx, dz, d, 26 * this.prof.keen)) continue;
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
  investigate(p, jitter = 5) { if (this.yields) return;
    if (this.state === 'combat') return;
    if (this.lured && this.state === 'suspect' && this.lureT < this.lureHold) return; // set on that case: small sounds go unheeded
    this.lured = this.glance = false; this.crate = null;
    this.point.set(p.x + (this.rng() - 0.5) * jitter * 2, p.y, p.z + (this.rng() - 0.5) * jitter * 2);
    if (this.state === 'search') return;
    if (this.state !== 'suspect') { this.state = 'suspect'; this.stateT = 0; this.path = null; this.called = false; this.arriveT = null; this.hesitate = 1.1 + this.rng() * 1.3; if (this.rng() < 0.6) this.shout(['What was that?', 'Did you hear that?', 'Hold on... something over there.', 'Hey, {dir}. You see that?', 'Who is there?']); }
    this.aware = Math.max(this.aware, 0.35);
  }
  // In a fight with nobody in sight: every round fired at them tells him a little better where it comes from, and keeps them at it.
  placeHim(p, off) {
    const G = this.group, t = this.game.time; if (this.visible || this.foe || this.game.player.cloak) return;
    this.point.set(p.x + (this.rng() - 0.5) * 2 * off, p.y, p.z + (this.rng() - 0.5) * 2 * off); this.shotHeardAt = t;
    if (G.hot) { G.at.copy(this.point); G.seenAt = Math.max(G.seenAt, t - 4); }
  }
  // A spent case landed somewhere: walk over, right up to it, and stare at the ground for a while.
  lure(p, coin = null) {
    if (this.state === 'combat' || this.grab) return;
    this.point.copy(p); this.path = null; this.goal = null; this.waitT = 0; this.crate = null;
    this.state = 'suspect'; this.stateT = 0; this.called = false; this.lured = true; this.glance = false; this.lureT = 0; this.coin = coin;
    this.lureHold = LURE.hold + this.rng() * LURE.holdVar;
    this.aware = Math.max(this.aware, 0.3);
  }
  // Heard gunfire, an engine, an explosion...
  hear(p, loud = false) {
    if (this.game.player.cloak) return;
    if (loud && this.pos.distanceToSquared(p) < 24 * 24) this.duckT = Math.max(this.duckT, 0.5 + this.rng() * 0.5); // a bang that near: head down before anything else
    if (!loud) { this.investigate(p, 6); return; }
    this.group.search(p); if (this.state !== 'calm' || !this.group) return; // (near enough to go and look: they are on their way)
    this.group.waryUntil = Math.max(this.group.waryUntil, this.game.time + 90); this.investigate(p, 4 + Math.hypot(p.x - this.pos.x, p.z - this.pos.z) * 0.08); this.glance = this.state === 'suspect'; // further off: he stops and stares that way
  }
  // A rocket is fired within his sight: the bang turns his head, and the white cloud hanging there gives the place away.
  sawLaunch(p) {
    const g = this.game, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), off = 1 + d * 0.04; if (!this.alive || this.reserve || this.mode !== 'ground' || this.deck || this.grab || this.flashT > 0 || !this.group || g.player.cloak || d > 170) return;
    this.eye(_e); if (!this.lineTo(_c.set(p.x, p.y + 1.5, p.z))) return; if (this.state === 'combat') { this.placeHim(p, off); return; }
    this.engage(new THREE.Vector3(p.x + (this.rng() - 0.5) * 2 * off, p.y, p.z + (this.rng() - 0.5) * 2 * off), true); if (this.orders.type !== 'tower') this.dashToCover(4);
  }
  engage(p, first = false, slowed = false) { if (this.yields) return; // (slowed: time stands still for it, and he has not got his mouth open yet: reflex.js)
    if (this.game.player.cloak) return;
    this.target = this.game.player; this.point.copy(p);
    if (this.state === 'combat') return;
    // he has the player: the "!" sting, if this is where the quiet ends (nobody was already fighting)

    this.state = 'combat'; this.stateT = 0; this.path = null; this.cover = null; this.tactT = 0;
    this.called = !first; this.callT = 1.5;
    this.reactT = Math.max(this.reactT, (0.5 + this.rng() * 0.5) * this.prof.react);
    if (first) { const say = () => this.shout(['Contact, {dir}!', 'Contact! Contact {dir}!', 'Enemy {dir}!', 'There, {dir}!', 'Shooter, {dir}!'], true); this.game.audio.spotted(); if (slowed) { this.reactT += 0.25; this.game.later(0.3, () => { if (this.alive && this.state === 'combat') say(); }); } else say(); }
  }
  get marksman() { return this.role === 'sniper' || !!(this.weapon && WEAPONS[this.weapon.id] && WEAPONS[this.weapon.id].scoped); }
  startSearch(p) { if (this.yields) return;
    if (this.game.player.cloak) { this.stand(); return; }
    if (this.state === 'combat' && this.visible) return;
    this.job = null; this.crate = null; this.sector = this.group.sectorFor(this);
    this.state = 'search'; this.stateT = 0; this.target = null; this.path = null; this.cover = null;
    this.point.copy(p); this.goal = null; this.looking = false; this.searchEnd = 0; this.searchR = 0;
  }
  // The player has gone down into deep water: there is nobody to see or shoot at any more.
  loseHim(p) { this.visible = false; this.aware = 0; this.burst = 0; this.startSearch(p); }
  // One man combing a small area on his own for a while, then back to his post.
  searchAlone(p, seconds, r = 10) { if (this.yields) return;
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
    if (g.settings.subtitles) g.hud.enemy(line, 2.2); // for play with the sound off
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
      if (sonic) this.placeHim(from, 2 + Math.hypot(from.x - this.pos.x, from.z - this.pos.z) * 0.15);
      this.pauseT = Math.max(this.pauseT, 0.25 + this.supp * 0.9);
      if (this.supp > 0.7) this.shout(['Taking fire!', "I'm pinned!", 'Suppressed, can\'t move!', 'Get down, get down!']);
      if (this.cover && k > 0.4) { this.peek = false; this.peekT = 0.9 + this.rng() * 1.6; } // that was close: back down
      if (this.supp > 0.5 && !this.cover && this.orders.type !== 'tower' && this.rng() < 0.7) this.dashToCover(2.5 + this.rng() * 2);
      return;
    }
    if (this.grab || g.player.cloak) return;
    this.duckT = Math.max(this.duckT, 0.35 + this.rng() * 0.4);
    this.group.waryUntil = Math.max(this.group.waryUntil, g.time + 90);
    if (sonic) { // the crack of a round going by is not to be mistaken for anything else: he is being shot at
      const d = Math.hypot(from.x - this.pos.x, from.z - this.pos.z), r = Math.min(d, 60), a = Math.atan2(from.z - this.pos.z, from.x - this.pos.x) + (this.rng() - 0.5) * 0.7;
      const p = new THREE.Vector3(this.pos.x + Math.cos(a) * r, 0, this.pos.z + Math.sin(a) * r); p.y = g.world.floorAt(p.x, p.z, this.pos.y);
      this.engage(p, true); if (this.orders.type !== 'tower') this.dashToCover(4);
      return;
    }
    this.aware = Math.max(this.aware, 0.45);
    this.investigate(from, 28); // he heard which way it came from, roughly
  }
  // Behind something, now; if there is nothing, down on a knee and shooting back.
  dashToCover(t) {
    this.cover = this.findCover(); this.inCover = false; this.peek = false; this.peekT = 0.7 + this.rng();
    this.tact = this.cover ? 'cover' : 'hold'; this.tactT = this.cover ? t : Math.min(t, 1.5);
  }

  onDamaged(amount, attacker) {
    this.recoil = Math.max(this.recoil, 0.22); // visible flinch
    if (attacker && attacker !== this && this.health > 0) { // which way the round pushed him, in his own frame
      const dx = this.pos.x - attacker.pos.x, dz = this.pos.z - attacker.pos.z, l = Math.hypot(dx, dz) || 1, f = this.bodyYaw ?? this.yaw;
      this.hitF = (-dx * Math.sin(f) - dz * Math.cos(f)) / l; this.hitR = (dx * Math.cos(f) - dz * Math.sin(f)) / l;
      this.hitK = Math.min(1.3, 0.55 + amount / 45); this.jolted = this.game.time; // (hitAt is where the round struck)
    }
    if (this.health > 0 && amount < 900) { this.burst = 0; this.pauseT = Math.max(this.pauseT, 0.35 + this.rng() * 0.4); this.reactT = Math.max(this.reactT, 0.2); } // a hit throws his aim
    if (this.health > 0 && amount < 900 && this.rng() < 0.85) this.game.audio.cry(this, this.pos);
    if (this.health > 0 && amount < 900) this.shout(["I'm hit!", "Argh! I'm hit!", 'Man hit!', 'Medic!'], true);
    if (attacker && attacker.isPlayer && this.health > 0) {
      // shot from far off he can only guess where it came from, worse still if there was no bang to go by
      const d = Math.hypot(attacker.pos.x - this.pos.x, attacker.pos.z - this.pos.z), j = d < 70 ? 0 : d * (attacker.suppressed ? 0.3 : 0.12);
      _c.set(attacker.pos.x + (this.rng() - 0.5) * 2 * j, attacker.pos.y, attacker.pos.z + (this.rng() - 0.5) * 2 * j);
      this.aware = 1; this.engage(_c, true);
      if (this.state === 'combat' && this.orders.type !== 'tower') {
        if (!this.cover || !this.inCover) this.dashToCover(4); // caught in the open: get behind something
        else { this.peek = false; this.peekT = 1.5 + this.rng() * 2; this.tactT = Math.min(this.tactT, 1.2); } // this corner is ranged: down, then somewhere else
      }
    }
  }
  // Shot in the head or taken with the knife he makes no sound; otherwise, as often as not, a last one.
  // A man who is wanted alive (campaign.js garrison) does not die for it: badly enough hurt, or with a gun on him from close by, he throws
  // his rifle down, puts his hands up and turns his back, and waits there to be tied (arrest.js).
  giveUp() {
    if (this.yields || !this.alive || this.grab) return; const s = this.animState;
    if (this.script) this.script.abort(); this.sky = this.shock = this.flee = this.cover = this.goal = this.job = null; this.flashT = this.duckT = this.throwT = 0; s.flashed = s.knife = 0; this.scanning = false; this.crouch = false;
    this.yields = { t: 0 }; s.disarmed = true; s.arrest = { man: true, up: 0, back: [0, 0], tie: 0, tug: 0 }; if (this.game.audio.hush) this.game.audio.hush(this.callsign);
    this.shoutAt = -9; this.shout(['Stop! Stop! I give up!', 'Don\'t shoot! I\'m worth more alive!', 'All right! It\'s down! It\'s down!'], true); this.game.hud.toast(`${this.name} gives himself up. Tie his hands`, 4);
  }
  // is the player standing there with his gun on him, near enough to be believed?
  covered(dt) {
    const g = this.game, pl = g.player, dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, d = Math.hypot(dx, dz); let on = false;
    if (pl.alive && pl.fp && !pl.cloak && d < 7.5 && Math.abs(this.pos.y - pl.pos.y) < 1.5 && (this.visible || this.state === 'combat')) { g.camera.getWorldDirection(_d); this.chest(_c).sub(g.camera.position); const l = _c.length() || 1; on = _d.dot(_c) / l > 0.985 && !g.physics.raycast(g.camera.position, _c.divideScalar(l), l - 0.4, seeThrough); }
    this.coverT = on ? (this.coverT || 0) + dt : 0; return this.coverT > 0.35;
  }
  doYield(dt) {
    const y = this.yields, pl = this.game.player, s = this.animState; y.t += dt; this.state = 'calm'; this.visible = false; this.vel.set(0, 0, 0); this.go = null;
    const a = s.arrest, k = Math.min(1, Math.max(0, (y.t - 0.25) / 0.55)); if (a) a.up = k * k * (3 - 2 * k);
    if (y.t > 0.7) { const to = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z); this.yaw += angleWrap(to - this.yaw) * (1 - Math.exp(-3.2 * dt)); } // (his back to him)
    this.bodyYaw = undefined; this.look = damp(this.look, 0, 6, dt); this.pitch = damp(this.pitch, -0.05, 6, dt);
    const F = this.model.gunFall; if (F && F.down && !y.fell) { y.fell = true; this.game.audio.clatter(F.p); }
    const cam = this.game.camera.position; this.model.root.visible = (this.pos.x - cam.x) ** 2 + (this.pos.z - cam.z) ** 2 < 170 * 170; this.onGround = true; this.updateModel(dt);
  }
  die(killer, cause) {
    if (this.wanted && !this.prisoner) { this.health = 1; this.giveUp(); return; }
    this.sky = null; this.animState.arrest = this.animState.stuck = null; // (shot with his hands up)
    const was = this.alive; super.die(killer, cause); const h = this.lastHit;
    if (was && !this.alive && !this.deck && !this.animState.riding) { const dug = this.game.world.cratered(this.pos.x, this.pos.z), y = this.pos.y - this.game.physics.groundAt(this.pos.x, this.pos.z, this.pos.y + (dug ? 0.6 : 0.3), 0.1); if (y > 0.3 || dug && y < -0.03) this.dropV = 0; } // (the ground gone from under him in the same moment, or thrown up over him)
    if (was && !this.alive && cause !== 'knife' && cause !== 'ko' && cause !== 'bite' && !(h && h.head) && this.rng() < 0.55) this.game.audio.cry(this, this.pos, true);
  }
  takeDamage(amount, attacker, head = false, origin = null, cause = 'gun') {
    if (head) {
      if (this.role === 'heavy' && this.shield > 0) { this.shield = 0; amount = 30; } // knocks the armoured helmet off
      else amount = 999;
    } else if (this.prof.taken) amount *= this.prof.taken; // realistic: a couple of rounds puts a man down
    if (this.wanted && !this.prisoner) { if (this.yields || this.grab) return { shield: false, killed: false }; const r = super.takeDamage(amount, attacker, head, origin, cause); if (this.health < this.R.health * 0.6) this.giveUp(); return { shield: r.shield, killed: false }; }
    return super.takeDamage(amount, attacker, head, origin, cause);
  }

  // ---------------- something overhead ----------------
  // A drone close by. He stops where he is and looks for the noise, swings round to it, brings the rifle up, settles,
  // and fires once. p: where it is (it moves); far: how far off he loses it.
  get canLookUp() { return !this.deck && !this.sky && !this.grab && !this.script && !this.flee && !this.shock && !(this.flashT > 0) && !(this.reloadT > 0) && !(this.state === 'combat' && this.visible) && !!this.weapon; }
  watchSky(p, far) { this.sky = { p, far, t: 0, aimT: 0, fire: false, after: 0, sure: 0.32 + this.rng() * 0.16 }; this.burst = 0; this.shout(['What is that?', 'You hear that?', 'What the hell is that?'], true); }
  doSky(dt) {
    const s = this.sky; s.t += dt; this.go = null; this.scanning = false;
    if (s.fire) { // the bits come down; he watches them a moment, then goes to see who was flying it
      if ((s.after += dt) > 1) { const at = s.at; this.sky = null; if (this.state !== 'combat') this.investigate(at, 4); }
      return;
    }
    this.eye(_e); const dx = s.p.x - _e.x, dy = s.p.y - _e.y, dz = s.p.z - _e.z, d = Math.hypot(dx, dy, dz), to = Math.atan2(-dx, -dz);
    if (d > s.far || s.t > 6 || (this.state === 'combat' && this.visible)) { const at = s.p.clone(); this.sky = null; if (this.state === 'calm') this.investigate(at, 6); return; }
    if (s.t < 0.22) { this.face = this.yaw; this.look = damp(this.look, clamp(angleWrap(to - this.yaw), -1.1, 1.1), 12, dt); return; } // the head first
    this.face = to; s.up = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.6, 1.25); // (as far up as the rifle goes)
    if (s.t > 0.4 && !s.said) { s.said = true; this.shoutAt = -9; this.shout(['Drone!', 'Drone overhead!'], true); }
    // on it, steady, and nothing in between
    const on = Math.abs(angleWrap(to - this.yaw)) < 0.09 && Math.abs(s.up - this.pitch) < 0.09 && s.t > 0.75;
    s.aimT = on && !this.game.physics.raycast(_e, _d.set(dx / d, dy / d, dz / d), d - 0.2, seeThrough) ? s.aimT + dt : 0;
    if (s.aimT > s.sure) { s.fire = true; s.at = s.p.clone(); }
  }

  // ---------------- brain ----------------
  update(dt) {
    const g = this.game;
    if (!this.alive) { if (this.lamp) this.lamp.visible = false; if (this.glare) this.glare.visible = false; if (this.deck) this.deck.fallen(this, dt); else this.updateBody(dt); return; }
    if (this.deck) { this.deck.man(this, dt); return; } // in a patrol boat
    if (this.grab) { // in the player's hands
      if (g.player.hostage === this.grab) return; // (walked about by him, and drawn by him: player.js holdMan)
      if (this.grab.arrest || this.grab.knife) { if (g.player.finisher === this.grab) return; this.grab.stop(false); return; } // (held up or under the knife, and moved by arrest.js or stab.js)
      if (g.player.finisher !== this.grab) { this.grab = null; this.animState.held = 0; } else { this.vel.set(0, 0, 0); this.model.root.visible = true; this.animState.held = this.grab.t > 0.12 ? 1 : 0; this.updateModel(dt); return; }
    }
    if (this.yields) { this.doYield(dt); return; }
    if (this.wanted && this.covered(dt)) { this.giveUp(); return; }
    if (this.script) { // getting into a vehicle or out of it (visit.js), with his eyes open
      if ((this.thinkT -= dt) <= 0) { this.thinkT = 0.25; this.perceive(); }
      if (this.state === 'calm' && !this.shock && !(this.flashT > 0) && !(this.duckT > 0) && !this.flee) { this.script.run(dt); return; }
      if (this.script) this.script.abort();
    }
    if (this.throwT > 0) { this.throwT -= dt; this.animState.knife = Math.max(0, this.throwT / 0.45); }
    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      const dx = this.pos.x - g.player.pos.x, dz = this.pos.z - g.player.pos.z;
      this.thinkT = dx * dx + dz * dz > 110 * 110 ? 0.6 : 0.18 + this.rng() * 0.1;
      this.mindGrenades();
      if (!(this.flashT > 0) && !this.k9) this.perceive(); // (with the dog at him he has eyes for nothing else: k9.js) blinded by a flashbang: sees nothing
    }
    if (this.supp) this.supp = Math.max(0, this.supp - dt * (g.time - this.suppAt < 1.5 ? 0.1 : 0.4));
    this.reactT -= dt; this.fireCd -= dt; this.pauseT -= dt; this.repathT -= dt; this.stateT += dt;
    if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) this.weapon.mag = WEAPONS[this.weapon.id].mag;

    this.face = null; this.wantCrouch = false; this.go = null; this.animState.pick = 0; this.scanning = false;
    const post = this.orders.type === 'tower';
    if (this.duckT > 0) this.duckT -= dt;
    if (this.shock && (this.shock.t -= dt) <= 0) { // it has sunk in
      const { p, victim, quiet } = this.shock; this.shock = null; victim.found = true;
      if (this.state !== 'combat' && quiet && this.prof.cool) { // no bang, nobody in sight: he calls out, and those near enough to hear look for whoever did it
        this.shoutAt = -9; this.shout(['Man down! Man down!', 'He\'s down! Look around!', 'Somebody got him! Find them!'], true); this.duckT = 0.5;
        for (const b of this.group.members) if (b.alive && b.state !== 'combat' && (b === this || b.pos.distanceToSquared(this.pos) < 18 * 18)) b.searchAlone(b === this && !post ? p : victim.pos, 28 + this.rng() * 12, 10); // (he saw which way the man fell)
        this.group.waryUntil = Math.max(this.group.waryUntil, g.time + 120);
      } else if (this.state !== 'combat') { this.shoutAt = g.time; this.engage(p, true); this.shoutAt = -9; this.duckT = 0.4; this.shout(['Man down! Man down!', 'He\'s hit! Get to cover!', 'Sniper! Get down!', 'Contact! Man down!'], true); if (!post) this.dashToCover(5); }
    }
    const blind = this.flashT > 0 && (this.flashT -= dt) > 0;
    this.animState.flashed = blind ? 1 : 0;
    if (blind) { this.wantCrouch = true; this.fireCd = Math.max(this.fireCd, 0.3); this.scanning = false; this.go = null; } // down in a crouch, an arm across his eyes
    else if (this.flee) { // clear of a grenade: flat out, then down
      const f = this.flee; f.t -= dt; if (f.t <= 0) this.flee = null;
      if ((f.wait -= dt) <= 0) { if (!f.there && Math.hypot(f.x - this.pos.x, f.z - this.pos.z) > 0.9) this.go = { x: f.x, z: f.z, speed: this.R.run * 1.12, direct: true, away: true }; else { f.there = true; this.wantCrouch = true; } }
    } else if (this.k9 && (this.state !== 'combat' || this.k9.kill)) this.k9.hold(this, dt);
    else if (this.sky) this.doSky(dt);
    else if (this.state === 'calm') this.doCalm(dt);
    else if (this.state === 'suspect') this.doSuspect(dt, post);
    else if (this.state === 'search') this.doSearch(dt, post);
    else this.doCombat(dt, post);
    if (this.den && !blind && !this.flee && !this.sky) this.holdDen();
    if (this.duckT > 0 && !blind && !this.flee && !(this.go && this.go.speed > 3.2)) { this.go = null; this.wantCrouch = true; } // ducked
    this.move(dt);

    // aim up or down at the player
    let pitch = 0;
    if (this.state === 'combat') {
      const pl = this.foe || g.player; this.eye(_e);
      pitch = this.visible ? Math.atan2(pl.pos.y + 1.1 - _e.y, Math.hypot(pl.pos.x - _e.x, pl.pos.z - _e.z)) : Math.atan2(this.point.y + 1.1 - _e.y, Math.max(3, Math.hypot(this.point.x - _e.x, this.point.z - _e.z)));
    }
    if (this.sky && this.sky.up !== undefined) pitch = this.sky.up; else if (this.k9 && this.state !== 'combat') pitch = this.k9.pitchTo(this);
    this.pitch = damp(this.pitch, pitch, this.sky ? 11 : 8, dt);
    const cam = g.camera.position, dx = this.pos.x - cam.x, dz = this.pos.z - cam.z;
    this.model.root.visible = dx * dx + dz * dz < Math.min(320, g.scene.fog.far) ** 2;
    this.animState.weapon = 'rifle'; this.animState.reloading = this.reloadT > 0; this.animState.low = this.calm && !(this.sky && this.sky.t > 0.22); this.animState.sprint = this.role !== 'heavy' && this.vel.x * this.vel.x + this.vel.z * this.vel.z > 13 && !(this.go && this.go.keep);
    this.updateModel(dt);
    this.torch();
    if (this.role === 'sniper') this.glint(dt);
  }

  // One of a bunker's own (campaign.js garrison). A fight up in the yard does not bring him out: he takes up his place, covers the way in he
  // has been given, and stays there from then on. Once the player is inside, half of them come for him; the others keep to their rooms
  // until they see him, or he is a few metres off.
  holdDen() {
    const D = this.den, q = D.post, p = this.point, g = this.go, away = D.area ? (x, y, z) => x < D.area[0] || x > D.area[1] || z < D.area[2] || z > D.area[3] : D.ship ? (x, y, z) => !sameDeck({ x, y, z }, q) : D.lab ? (x, y, z) => !sameFloor({ x, y, z }, q) : (x, y, z) => !inDen(x, y, z);
    if (this.state === 'suspect' && this.mending > this.game.time) return; // (on his way to the generator)
    if (this.state !== 'calm' && !this.visible && (away(p.x, p.y, p.z) || (D.hard && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 9))) {
      if (this.orders !== q) this.orders = q; this.cover = null; this.goal = null; this.job = null; const d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z);
      if (d > 0.6) this.go = { x: q.x, y: q.y, z: q.z, speed: d > 5 ? this.R.run * 0.85 : 2.4 }; else { this.go = null; this.scanning = false; this.face = q.yaw + Math.sin(this.game.time * 0.7 + this.seed) * 0.35; }
    } else if (g && away(g.x, g.y ?? this.pos.y, g.z)) { this.go = null; this.goal = null; this.cover = null; }
  }

  // Dead for a while and never gone down, for whatever reason: laid out at once
  lay() { const s = this.animState; s.fallPlan = null; s.deadT = 2; s.hauled = null; for (let i = 0; i < 14; i++) this.model.update(0.1, s); }

  updateBody(dt) {
    if (this.mode === 'off' || this.prisoner && this.dragged) return; // (dragged, he is the player's: haulBody)
    const cam = this.game.camera.position, dx = this.pos.x - cam.x, dz = this.pos.z - cam.z;
    if (this.dropV !== undefined) { // what he lay on has been blown away: down he comes (wreckage.js drop)
      const p = this.pos, low = Math.max(this.game.physics.groundAt(p.x, p.z, p.y + (this.game.world.cratered(p.x, p.z) ? 0.6 : 0.3), 0.1), this.game.world.waterLevel(p.x, p.z, p.y) - 0.5);
      this.dropV += GRAV * dt; p.y = Math.max(low, p.y - this.dropV * dt); if (p.y <= low) this.dropV = undefined; this.vel.set(0, 0, 0); this.updateModel(dt);
    } else if (this.prisoner && this.deadT > this.corpseTime && (!this.claimed || this.onFoot) && dx * dx + dz * dz > 140 * 140) { this.mode = 'off'; this.model.root.visible = false; return; // left behind: collected, once nobody is anywhere near
    } else if (this.prisoner && this.deadT >= 2) { if (dx * dx + dz * dz < 18 * 18 && !this.unseen) { const t = this.corpseTime; this.corpseTime = 1e9; this.updateModel(dt); this.corpseTime = t; } else this.deadT += dt; // (still breathing)
    } else if (this.deadT < 2 || this.deadT > this.corpseTime) {
      this.vel.set(0, 0, 0); this.updateModel(dt);
      const p = this.pos, W = this.game.world; if (this.deadT < 2 && !this.deck && !this.animState.riding && W.brim(p.x, p.z, p.y) > -1e8) { const y = this.game.physics.groundAt(p.x, p.z, p.y + 0.6, 0.1); if (p.y - y < 2.5) p.y = damp(p.y, y, y > p.y ? 16 : 9, dt); } // (thrown along the side of a crater: over its lip, or down into it)
    } else { this.deadT += dt; if (!this.model.fall && !this.prisoner && !this.deck && !this.animState.riding) this.lay(); }
    if (this.deadT > this.corpseTime + 2 && !this.prisoner) { this.mode = 'off'; this.model.root.visible = false; } else this.model.root.visible = dx * dx + dz * dz < 170 * 170;
  }

  doCalm(dt) {
    const o = this.orders;
    if (this.aside) { // out of the way of a vehicle, and a look at who is in it
      const q = this.aside; if (this.game.time > q.t) { this.aside = null; this.path = null; } else { if (Math.hypot(q.x - this.pos.x, q.z - this.pos.z) > 0.35) this.go = { x: q.x, z: q.z, speed: 1.7, direct: true, near: true }; else this.face = Math.atan2(-(q.v.pos.x - this.pos.x), -(q.v.pos.z - this.pos.z)); return; }
    }
    if (o.type === 'patrol') {
      const lead = o.lead;
      if (lead && lead !== this && lead.alive && lead.calm) { // second man: keep a couple of paces back
        const fx = -Math.sin(lead.yaw), fz = -Math.cos(lead.yaw), k = o.place || 1;
        const x = lead.pos.x - fx * 1.9 * k + fz * 1.0 * (k % 2 ? 1 : -1), z = lead.pos.z - fz * 1.9 * k - fx * 1.0 * (k % 2 ? 1 : -1);
        const d = Math.hypot(x - this.pos.x, z - this.pos.z);
        if (d > 1) this.go = { x, y: lead.pos.y, z, speed: d > 6 ? 3 : d > 2 ? this.R.walk * 1.25 : this.R.walk };
        else this.face = lead.yaw + Math.sin(this.game.time * 0.5 + this.seed) * 0.9;
        return;
      }
      if (lead && lead !== this) o.lead = null;
      const p = o.points[o.i % o.points.length];
      if (this.waitT > 0) { this.waitT -= dt; this.face = this.yaw0 + Math.sin(this.game.time * 0.8 + this.seed) * 1.1; return; }
      if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.6 || this.stateT > 70) {
        this.stateT = 0; o.i++; this.path = null; this.yaw0 = this.yaw;
        if (this.rng() < 0.45) this.waitT = 2 + this.rng() * 4;
      } else this.go = { x: p.x, y: p.y, z: p.z, speed: this.R.walk };
      return;
    }
    if (o.type !== 'tower' && Math.hypot(o.x - this.pos.x, o.z - this.pos.z) > 1.3) { this.go = { x: o.x, y: o.y, z: o.z, speed: this.R.walk }; return; }
    const t = this.game.time * 0.32 + this.seed;
    if (o.beat) { // a lookout with some room to walk in: to and fro, with a good look round at each stop
      const q = o.beat[(o.n || 0) % o.beat.length];
      if (Math.hypot(q.x - this.pos.x, q.z - this.pos.z) > 0.45) { this.go = { x: q.x, z: q.z, speed: this.R.walk * 0.8, direct: true, near: true, beat: true }; this.waitT = 5 + this.rng() * 8; return; }
      this.face = q.yaw + Math.sin(t) * (o.sweep || 0.6); if ((this.waitT -= dt) <= 0) o.n = (o.n || 0) + 1; return;
    }
    // on post: look around, the long way now and then
    this.face = o.sweep ? o.yaw + Math.sin(t) * o.sweep : o.yaw + Math.sin(t) * (o.type === 'tower' ? 1.3 : 0.9) + (Math.sin(t * 0.31) > 0.8 ? 1.6 : 0);
  }

  doSuspect(dt, post) {
    const dx = this.point.x - this.pos.x, dz = this.point.z - this.pos.z, d = Math.hypot(dx, dz);
    if (this.crate) { this.doCrate(dt, post, dx, dz, d); return; }
    if (this.glance) post = true; // (too far off to walk over for: he stops and stares that way)
    if (this.lured) {
      // the case may still be rolling: follow it to where it actually ends up
      const c = this.coin;
      if (c && !c.taken && !this.lureT) this.point.copy(c.m.position);
      if (this.stateT < 0.7 || post) { this.face = Math.atan2(-dx, -dz); if (post && this.stateT > 7) this.stand(); }
      else if (!this.lureT && d > 0.55 && this.stateT < 45) this.go = { x: this.point.x, y: this.point.y, z: this.point.z, speed: 2.0, direct: d < 2.5 };
      else {
        // right on it: crouch, pick it up and turn it over in his fingers for a while, facing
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
    if (this.stateT < (this.hesitate || 1.6) || post) { // stops dead and listens, before he goes a step
      this.face = Math.atan2(-dx, -dz); if (post && this.stateT > 7) this.stand(); }
    else { // rifle up, some steps and a stop to listen, slower the nearer he gets
      const w = (this.stateT * 0.27 + this.seed) % 1;
      if (w > 0.82 && d > 4) { this.face = Math.atan2(-dx, -dz) + Math.sin(this.stateT * 2.1) * 0.5; this.scanning = true; }
      else this.go = { x: this.point.x, y: this.point.y, z: this.point.z, speed: d > 14 ? 2.4 : 1.6 };
    }
  }

  // Wander round a point: walk to a spot a few metres off, stop and look about, then another.
  searchNear(dt, c, r0, r1, speed) {
    if (this.goal && Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) > 1.2 && (this.goalT -= dt) > 0) { this.go = { x: this.goal.x, y: this.goal.y, z: this.goal.z, speed }; return; }
    if (this.goal && (this.lookT -= dt) > 0) { this.face = this.lookYaw + Math.sin(this.lookT * 1.3) * 0.8; return; }
    if (this.goal || this.lookT <= 0) {
      const a = this.rng() * Math.PI * 2, r = r0 + this.rng() * (r1 - r0);
      this.goal = this.game.campaign.walkable(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, c.y); this.goalT = 10;
      this.lookT = 2 + this.rng() * 2.5; this.lookYaw = this.yaw;
    }
  }

  // Comb the area: walk to a spot, stop, look about properly, then on to the next.
  doSearch(dt, post) {
    if (this.searchEnd && this.game.time > this.searchEnd) { this.searchEnd = 0; this.stand(); return; } // done on his own: back to his post
    if (post) { this.face = Math.atan2(-(this.point.x - this.pos.x), -(this.point.z - this.pos.z)) + Math.sin(this.game.time * 0.7 + this.seed) * 0.9; return; }
    if (this.goal && !this.looking && (this.atShore || Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < 2 || (this.goalT -= dt) < 0)) {
      this.looking = true; this.lookT = 0; this.lookYaw = this.yaw; this.lookDur = 2.6 + this.rng() * 2.6;
    }
    if (this.looking) {
      this.lookT += dt;
      if (this.lookT < this.lookDur) { this.scan(this.lookYaw, this.lookT); return; }
      this.looking = false; this.goal = null;
    }
    if (!this.goal) {
      this.goalT = 14;
      // each man has his own slice of the ground, the first of them the way the player was last seen going; together they
      // push outwards from where he was lost. One man alone just looks about.
      const S = this.searchR ? null : this.sector, far = this.searchR || (S ? Math.min(46, 9 + this.stateT * 1.3) : 22), near = S ? far * 0.55 : Math.min(3, far * 0.4);
      const a = S ? S.a + (this.rng() - 0.5) * S.w : this.rng() * Math.PI * 2, r = near + this.rng() * (far - near);
      if (S && this.stateT > 4 && this.rng() < 0.3) this.shout(['Nothing here.', 'Clear.', 'Keep looking, he can\'t be far.', 'Check behind that!', 'Moving up.']);
      this.goal = this.game.campaign.walkable(this.point.x + Math.cos(a) * r, this.point.z + Math.sin(a) * r, this.point.y);
      // that is out in the water: along the shore instead, near where he is
      for (let i = 0; i < 8 && this.wetAt(this.goal.x, this.goal.z) > WADE; i++) { const b = this.rng() * Math.PI * 2, q = 4 + this.rng() * 10; this.goal = this.game.campaign.walkable(this.pos.x + Math.cos(b) * q, this.pos.z + Math.sin(b) * q, this.pos.y); }
    }
    this.go = { x: this.goal.x, y: this.goal.y, z: this.goal.z, speed: this.searchR ? 2.2 : this.stateT < 6 ? 3.8 : 2.6 }; // alone, he goes carefully
  }

  doCombat(dt, post) {
    const g = this.game, pl = this.foe || g.player, G = this.group;
    // a moment to get on the radio: drop them first and nobody else hears about it
    if (!this.called && (this.callT -= dt) <= 0) { this.called = true; G.contact(this.point, this); }
    const dx = this.point.x - this.pos.x, dz = this.point.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    this.face = Math.atan2(-dx, -dz);
    if (this.visible) { this.sawAt = g.time; this.shoot(dt, pl, d); }
    else {
      // Lost him. The further off he has got, the sooner it is plain there is nothing to shoot at: a man who
      // slipped out of sight 100 m away is not worth the ammunition, and the hunt goes to a search of the
      // last place he was seen. Up close, where he may well be just behind the next thing, they hold on longer,
      // and longer still while others are working round to where they can see him.
      const ref = Math.max(this.sawAt ?? -99, g.time - this.stateT, this.attackedAt ?? -99, this.shotHeardAt ?? -99), pd = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
      const lose = (pd < 20 ? 8 : pd < 50 ? 5 : pd < 100 ? 3.5 : 2.5) + (G.flanking && g.time - G.seenAt < 8 ? 5 : 0);
      if (pl.alive && g.time - ref > lose) { this.shout(['Lost him!', 'Where did he go?', 'Spread out, find him!', 'He\'s gone, search the area!']); if (this.lostFoe) this.searchAlone(this.point, 25, 9); else this.startSearch(this.point); return; }
      if (g.time - ref < (G.flanking && this.job === 'fix' ? 8 : 3.5) && this.stateT > 2 && d > 12 && d < 90 && this.job !== 'flank' && (this.cover || this.tact === 'hold' || post)) this.suppressFire(dt, d);
    }
    if (post) { this.wantCrouch = this.supp > 0.45 || this.reloadT > 0; return; } // down behind the parapet when it gets hot
    this.tactT -= dt;
    // badly hit: out of it, once, to somewhere further back
    if (this.health < this.R.health * 0.45 && !this.hurtBack && this.role !== 'heavy') {
      this.hurtBack = true; this.job = null; const c = this.findCover(false, true);
      if (c) { this.tact = 'cover'; this.cover = c; this.inCover = false; this.peek = false; this.peekT = 3 + this.rng() * 2; this.tactT = 10; this.shout(['I\'m hurt, falling back!', 'Cover me!', 'I need help here!'], true); }
    }
    if (this.reloadT > 0 && !this.cover && this.role !== 'heavy') { if (!this.dry) { this.dry = true; this.job = null; this.dashToCover(5); } } else this.dry = false; // empty, in the open
    if (this.job === 'flank' && this.goRound(dt, d)) return;
    if (this.tactT <= 0) this.decide(d);
    // dug in out of sight close by: smoke them out with a grenade, one man at a time, and not onto his own
    if (!this.visible && this.nades > 0 && this.stateT > 5 && d > 8 && d < 30 && this.reloadT <= 0 && (this.nadeT -= dt) <= 0) {
      this.nadeT = 2 + this.rng() * 3;
      const C = g.campaign;
      if (g.time - (C.enemyFragAt ?? -99) > 8 && this.rng() < 0.4 && pl.pos.distanceTo(this.point) < 12 && pl.alive && !pl.riding && !G.members.some((m) => m !== this && m.alive && m.pos.distanceTo(this.point) < 9)) { this.nades--; this.throwT = 0.45; C.enemyFrag(this, this.point); this.shout(['Frag out!', 'Grenade out!', 'Throwing frag!'], true); }
    }
    if (this.supp > 0.55 && !this.cover) { this.wantCrouch = true; if (this.supp > 0.8) return; } // pinned down
    if (this.cover) {
      const c = this.cover, cd = Math.hypot(c.x - this.pos.x, c.z - this.pos.z);
      if (cd > (c.out ? 2.2 : 1.1) || (!this.inCover && cd > 0.7)) { this.inCover = false; this.go = { x: c.x, z: c.z, speed: this.R.run, away: cd > 2.5 }; return; } // a dash: rifle down, turned the way he runs
      this.inCover = true;
      // seen where he crouches: it is cover from nothing, he has been got round
      if (this.visible && !this.peek) {
        if ((this.bare = (this.bare || 0) + dt) > 0.6 && g.time - (this.movedAt ?? -9) > 3) { this.bare = 0; this.movedAt = g.time; this.shout(['He\'s got an angle on me!', 'He\'s flanking us!', 'Moving! He can see me!']); this.dashToCover(6); return; }
      } else this.bare = 0;
      // behind it: down for a breath, then up over it, or a step out past the end of it, for a burst or two, and back
      if ((this.peekT = (this.peekT ?? 0) - dt) <= 0) { this.peek = !this.peek && !(this.supp > 0.6); this.peekT = this.peek ? 1.3 + this.rng() * 2 : 1 + this.rng() * 2.2 + (this.supp || 0) * 1.5; }
      const up = this.peek && this.reloadT <= 0, t = up && c.out ? c.out : c;
      if (Math.hypot(t.x - this.pos.x, t.z - this.pos.z) > 0.32) this.go = { x: t.x, z: t.z, speed: up ? 1.9 : 2.8, direct: true, keep: true, near: true };
      else this.wantCrouch = !up;
      return;
    }
    if (!this.visible) {
      if (this.tact === 'hold') { this.wantCrouch = this.stateT > 2; return; } // cover the angle
      if (d > 3 && G.mayMove(this)) this.go = { x: this.point.x, y: this.point.y, z: this.point.z, speed: d > 30 ? this.R.run : d > 12 ? 3.2 : 1.9 }; else this.wantCrouch = true; // closing on the spot, slower and slower
      return;
    }
    // right on top of him: give ground, firing; nobody stands still to be hit
    if (d < 6 && this.role !== 'heavy') {
      const s = this.side * 0.5, ux = -dx / d, uz = -dz / d, x = this.pos.x + (ux - uz * s) * 2, z = this.pos.z + (uz + ux * s) * 2;
      if (!g.physics.blockedAt(x, z, this.pos.y, 0.4)) this.go = { x, z, speed: 2.2, direct: true, keep: true }; else if (g.time > (this.turnedT ?? 0)) { this.side *= -1; this.turnedT = g.time + 0.8; }
      return;
    }
    // out in the open with him in sight: he plants his feet (or a knee) and shoots, and before long goes for cover
    if (d > this.R.range + 10 && this.tact === 'push') this.go = { x: this.point.x, y: this.point.y, z: this.point.z, speed: this.role === 'heavy' ? 2.4 : 3, keep: true };
    else this.wantCrouch = d > 12 && this.role !== 'heavy';
  }

  // Round the side, while the others keep his head down: an arc about the place he is thought to be, from one point to the
  // next, until he is taken from an angle nobody was on. Seen on the way, he goes to ground and shoots it out from there.
  goRound(dt, d) {
    const g = this.game, G = this.group; let f = this.fl;
    if (!f || f.n !== G.flankN) {
      const a = Math.atan2(this.pos.z - this.point.z, this.pos.x - this.point.x);
      f = this.fl = { n: G.flankN, a, end: a + this.jobSide * (1.25 + this.rng() * 0.5), t: 16, p: null, seen: 0 }; this.cover = null;
      this.shout(['I\'m going round!', 'Flanking!', 'Moving, cover me!', 'Going wide!'], true);
    }
    const done = () => { this.job = 'fix'; this.tactT = 0; return false; };
    if ((f.t -= dt) <= 0 || this.hurtBack || this.reloadT > 0 || this.supp > 0.75) return done();
    if (this.visible && (f.seen += dt) > 0.7) return done();
    if (!f.p || Math.hypot(f.p.x - this.pos.x, f.p.z - this.pos.z) < 2 || (f.pt -= dt) < 0) {
      if (Math.abs(f.end - f.a) < 0.1) return done();
      f.a += Math.sign(f.end - f.a) * Math.min(0.5, Math.abs(f.end - f.a)); const r = clamp(d, 13, 34);
      f.p = g.campaign.walkable(this.point.x + Math.cos(f.a) * r, this.point.z + Math.sin(f.a) * r, this.point.y); f.pt = 6;
      if (g.world.inWater(f.p.x, f.p.z, g.world.floorAt(f.p.x, f.p.z, this.point.y))) return done();
    }
    this.go = { x: f.p.x, y: f.p.y, z: f.p.z, speed: this.R.run * 0.92, away: !this.visible };
    return true;
  }

  // What next, in a fight. A man fights from cover: a few seconds in the open at most, then behind something; from there he
  // comes up to shoot, and moves only when somebody else is shooting. Enough of them down, and the rest stop coming.
  decide(d) {
    const r = this.rng(), G = this.group, inCover = !!this.cover && this.inCover, press = !G.shaken, free = G.mayMove(this);
    const toCover = (c, t) => { this.tact = 'cover'; if (c !== this.cover) this.inCover = false; this.cover = c; this.tactT = t; this.peek = false; this.peekT = 0.5 + this.rng() * 0.8; };
    const hold = (t) => { this.tact = 'hold'; this.cover = null; this.tactT = t; };
    if (this.role === 'heavy') { this.tact = 'push'; this.cover = null; this.tactT = 3 + r * 3; }
    else if (this.reloadT > 0 || this.health < this.R.health * 0.5) { const c = inCover ? this.cover : this.findCover(false, true) || this.findCover(); if (c) toCover(c, 6 + r * 4); else hold(3); }
    else if (inCover) {
      // been here a while: stay, or bound forward to the next cover; and if he cannot even see him
      // from here when he comes up, it is no use, so he moves up
      const blind = this.game.time - (this.sawAt ?? -99) > (this.cover.poor ? 3 : 6), up = press && free && !this.marksman && (blind || r < 0.5) && d > 14;
      const c = up ? this.findCover(true) : blind && this.cover.poor ? this.findCover() : null;
      if (c) { toCover(c, 6 + this.rng() * 5); if (up) this.shout(['Moving up!', 'Covering, go!', 'Advance!', 'Push up!']); }
      else if (blind && press && free && !this.marksman) { this.tact = 'push'; this.cover = null; this.tactT = 4 + this.rng() * 3; }
      else this.tactT = 3 + this.rng() * 4;
    } else {
      const c = r < 0.85 || this.tact === 'hold' ? this.findCover() : null;
      if (c) toCover(c, 6 + this.rng() * 5); else hold(2 + this.rng() * 2); // return fire first
    }
  }

  // Somewhere close that cannot be seen from where he thinks the player is. advance: further up; back: further off.
  // It comes with where to shoot from: standing up behind it, or one step out (out) past its edge.
  findCover(advance = false, back = false) {
    const g = this.game, P = g.physics, T = this.point;
    let best = null, bs = 1e9;
    _e.set(T.x, T.y + (this.visible && g.player.flat ? 0.5 : 1.5), T.z);
    const toward = Math.atan2(T.z - this.pos.z, T.x - this.pos.x), d0 = Math.hypot(T.x - this.pos.x, T.z - this.pos.z);
    for (let i = 0; i < 14; i++) {
      const a = advance ? toward + (this.rng() - 0.5) * 1.8 : back ? toward + Math.PI + (this.rng() - 0.5) * 2.2 : this.rng() * Math.PI * 2, r = advance || back ? 5 + this.rng() * 10 : 1.5 + this.rng() * 10;
      const x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r, y = g.world.floorAt(x, z, this.pos.y);
      if (advance && Math.hypot(T.x - x, T.z - z) > d0 - 4) continue; // has to gain ground
      if (Math.abs(y - this.pos.y) > 2 || P.blockedAt(x, z, y, 0.45) || this.wetAt(x, z) > WADE) continue;
      if (this.group.members.some((m) => m !== this && m.alive && (Math.hypot(m.pos.x - x, m.pos.z - z) < 1.8 || (m.cover && Math.hypot(m.cover.x - x, m.cover.z - z) < 1.8)))) continue; // taken
      _d.set(x - _e.x, y + 0.8 - _e.y, z - _e.z);
      const l = _d.length(); if (l < 1) continue; _d.divideScalar(l);
      const hit = P.raycast(_e, _d, l - 0.3, seeThrough);
      if (!hit) continue;
      // best is cover we stand right behind, reached without running at the player
      const score = r + Math.max(0, l - hit.t - 2) * 0.8 + (l < 8 ? 12 : 0);
      if (score < bs) { bs = score; best = { x, z, y }; }
    }
    if (best) {
      const clear = (x, z) => { _c.set(x, best.y + 1.6, z); _d.set(T.x - x, T.y + 1.1 - _c.y, T.z - z); const l = _d.length(); return !P.raycast(_c, _d.divideScalar(l), l - 0.5, seeThrough); };
      if (!clear(best.x, best.z)) {
        const l = Math.hypot(T.x - best.x, T.z - best.z) || 1, sx = -(T.z - best.z) / l, sz = (T.x - best.x) / l;
        for (const o of [0.9, -0.9, 1.5, -1.5]) { const x = best.x + sx * o * this.side, z = best.z + sz * o * this.side; if (!P.blockedAt(x, z, best.y, 0.35) && clear(x, z)) { best.out = { x, z }; break; } }
        best.poor = !best.out; // safe, but no use to shoot from
      }
    }
    return best;
  }

  shoot(dt, pl, d) {
    if (this.duckT > 0 || this.flee || this.crouch) return; // (on his feet first)
    if (this.reactT > 0 || this.reloadT > 0 || this.fireCd > 0) return;
    if (this.role !== 'heavy' && !this.deck && Math.hypot(this.vel.x, this.vel.z) > 3.2) return; // running for cover: no firing from the hip on the move
    const g = this.game, w = this.weapon, def = WEAPONS[w.id];
    if (w.mag <= 0) { this.reloadT = def.reload + 0.4; if (this.rng() < 0.5) this.shout(['Reloading!', 'Changing mags!', 'Cover me, reloading!']); return; }
    if (Math.abs(angleWrap(this.face - this.yaw)) > 0.35) return;
    if (this.burst <= 0) {
      if (this.pauseT > 0 || (!this.foe && !g.campaign.mayFire(this))) return;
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
    if (pl.flat) err *= 1.25;
    if (Math.hypot(this.vel.x, this.vel.z) > 1) err *= this.deck ? 1.05 + 0.04 * Math.hypot(this.vel.x, this.vel.z) : 1.3;
    pl.firedOn = g.time; // (the teammate may shoot now: mate.js)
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
      if (this.rng() > (this.group.flanking ? 0.7 : 0.35) || g.time - (g.campaign.suppAt ?? -9) < 1.2) { this.pauseT = 1.5 + this.rng() * 2.5; return; }
      g.campaign.suppAt = g.time; this.burst = 2 + Math.floor(this.rng() * 4);
    }
    if (this.crouch) { this.peek = true; this.peekT = Math.max(this.peekT || 0, 1.8); return; } // up first, then fire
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
  // How much water a man standing here would be in, over whatever he would stand on (a quay, a bridge, the bottom).
  wetAt(x, z) {
    const g = this.game, W = g.world, l = W.waterLevel(x, z, this.pos.y); if (l === -Infinity || l - W.heightAt(x, z) < WADE) return 0;
    return Math.max(0, l - g.physics.groundAt(x, z, this.pos.y + 0.6, 0.2));
  }
  get atShore() { return this.game.time < (this.shoreT ?? -9); } // the water has just stopped him
  move(dt) {
    const g = this.game, P = g.physics;
    let mx = 0, mz = 0, speed = 0;
    if (this.go) {
      [mx, mz] = this.heading(this.go);
      speed = this.go.speed;
      if (mx || mz) {
        // step round whatever is in the way
        if (this.detourT > 0) { this.detourT -= dt; mx = Math.sin(this.detour); mz = Math.cos(this.detour); }
        else if (!this.go.beat && P.blockedAt(this.pos.x + mx * 1.3, this.pos.z + mz * 1.3, this.pos.y + (this.mate && this.game.world.cut(this.pos.x, this.pos.z) ? 2 : 0), 0.4, this.mate)) {
          const a0 = Math.atan2(mx, mz);
          for (const o of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) {
            const a = a0 + o * this.side, x = Math.sin(a), z = Math.cos(a);
            if (!P.blockedAt(this.pos.x + x * 1.3, this.pos.z + z * 1.3, this.pos.y, 0.4, this.mate)) { mx = x; mz = z; break; }
          }
        }
        // in a fight they keep facing the enemy; otherwise they look where they walk
        if (this.face === null || this.go.away || !((this.visible || this.go.keep) && this.state === 'combat')) this.face = Math.atan2(-mx, -mz);
        [mx, mz] = this.spread(mx, mz);
      }
    }
    // He turns like something with a mass: the head goes first, then the shoulders come round, gathering speed and checking it.
    const fight = this.state === 'combat' || !!this.flee || !!(this.sky && this.sky.t > 0.22), slow = this.calm || this.scanning;
    if (this.face !== null) {
      const w = fight ? 12 : slow ? 4.2 : 6.5, top = fight ? 7.5 : slow ? 2.1 : 3.6, off = angleWrap(this.face - this.yaw), h = Math.min(dt, 0.04);
      this.yawV = clamp(this.yawV + (off * w * w - 2 * w * this.yawV) * h, -top, top); this.yaw += this.yawV * h;
      const head = fight ? 0 : off * 1.1 + (this.calm && speed ? Math.sin(g.time * 0.43 + this.seed) * Math.sin(g.time * 0.17 + this.seed * 2) * 0.9 : 0); // on the move he looks about him
      this.look = damp(this.look, clamp(head, -1.1, 1.1), 7, dt);
      if (speed && !fight) speed *= clamp(1.35 - Math.abs(off) * 0.75, 0.12, 1); // round first, then off
    } else { this.yawV = 0; this.look = damp(this.look, 0, 5, dt); }
    // He fights on his feet. Down only once he has come to a full stop, and in a fight only while he is not shooting: out of
    // sight behind his cover or a parapet, stunned, or clear of a grenade. (A man told to stop at a run is still moving.)
    const hide = this.state !== 'combat' || this.flashT > 0 || !!this.flee || (!this.visible && !this.peek && ((this.cover && this.inCover) || (this.orders && this.orders.type === 'tower')));
    this.crouch = !!(this.wantCrouch && hide && this.onGround && !speed && Math.hypot(this.vel.x, this.vel.z) < 0.15);
    if (!this.mate && speed && this.atShore && this.wetAt(this.pos.x + mx * 0.7, this.pos.z + mz * 0.7) > WADE) speed = 0; // at the water's edge: he stands there
    const swims = this.mate && checkSwim(this, g.world, P); // (only the teammate goes in over his waist)
    if (swims) speed = Math.min(speed, SWIM.hard * 1.15) * lerp(1, surge(this.stroke), this.swimK); else if (g.world.inWater(this.pos.x, this.pos.z, this.pos.y)) speed *= 0.6;
    if (this.health < this.R.health * 0.4) speed *= 0.65; // badly hit: he limps
    if (this.legT > 0) { this.legT -= dt; speed *= 0.6; }
    if (speed) {
      speed *= this.stride; const left = Math.hypot(this.go.x - this.pos.x, this.go.z - this.pos.z);
      if (left < 2.5) speed = Math.min(speed, Math.max(this.go.near ? 0.7 : 1.1, Math.sqrt(2 * 4.5 * left))); // easing up to where he is going
      const cur = Math.hypot(this.vel.x, this.vel.z); if (cur > 1.5) speed *= clamp(0.62 + (this.vel.x * mx + this.vel.z * mz) / cur * 0.45, 0.3, 1); // a hard turn costs him his speed
    }
    // boots can only push so hard: a couple of strides to get going, a couple to stop
    const wx = mx * speed - this.vel.x, wz = mz * speed - this.vel.z, wl = Math.hypot(wx, wz), push = (this.steep ? 40 : speed ? (fight ? 11 : 5) : fight ? 12 : 7) * dt, q = wl > push ? push / wl : 1;
    this.vel.x += wx * q; this.vel.z += wz * q;
    const ax = dt > 0 ? wx * q / dt : 0, az = dt > 0 ? wz * q / dt : 0, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.leanF = damp(this.leanF, -ax * sy - az * cy, 9, dt); this.leanR = damp(this.leanR, ax * cy - az * sy, 9, dt);
    if (!swims && !speed && this.onGround && Math.abs(this.vel.x) + Math.abs(this.vel.z) < 0.02) { this.vel.set(0, 0, 0); this.height = this.crouch ? 1.3 : 1.8; if ((this.footT = (this.footT ?? this.rng() * 0.5) - dt) > 0) return; this.footT = 0.5; if (this.pos.y - P.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.3, 0.21) < 0.45) return; this.onGround = false; } // standing still costs nothing (but a look now and then at whether what he stands on is still there)
    if (swims) moveSwim(this, dt, g.world, P, speed > 0.2, speed > 3.2); else {
    const x0 = this.pos.x, z0 = this.pos.z; this.vel.y -= GRAV * dt;
    this.height = this.crouch ? 1.3 : 1.8;
    P.moveCharacter(this, dt);
    if (!this.mate) this.keepDry(x0, z0, mx, mz);
    }
    // never one man inside another
    for (const m of this.group.members) {
      if (m === this || !m.alive || m.mode !== 'ground') continue; const dx = this.pos.x - m.pos.x, dz = this.pos.z - m.pos.z, d = Math.hypot(dx, dz); if (d > 0.7 || d < 0.01 || Math.abs(this.pos.y - m.pos.y) > 1) continue;
      const k = Math.min(1.4 * dt, 0.7 - d) / d, x = this.pos.x + dx * k, z = this.pos.z + dz * k; if (!P.blockedAt(x, z, this.pos.y, 0.35, this.mate)) { this.pos.x = x; this.pos.z = z; }
    }
    // boots the player can hear
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (!swims && this.onGround && hs > 1 && (this.stepT -= dt * hs) <= 0) {
      this.stepT = hs > 2.5 ? 2.3 : 1.5;
      const L = g.audio.listener, x = this.pos.x - L.x, z = this.pos.z - L.z;
      if (!this.mate && x * x + z * z < 30 * 30) g.audio.step(this.pos); // (the teammate makes none: any steps heard are an enemy's)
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

  // A guard never goes into water over his boots, whoever is in it: not off a beach, nor over the edge of a quay. He goes
  // along it if that is any use to him, and otherwise stops there.
  keepDry(x0, z0, mx, mz) {
    const p = this.pos, d = this.wetAt(p.x, p.z);
    if (d <= WADE) { if (this.onGround) (this.ashore || (this.ashore = p.clone())).copy(p); return; }
    const was = this.wetAt(x0, z0), x = p.x, z = p.z;
    if (was > 1) { // in it all the same (thrown, or pushed): back to where he last stood
      if (this.ashore) p.copy(this.ashore); else for (let r = 2, ok = false; r < 60 && !ok; r += 2) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r, y = this.game.world.floorAt(u, v); if (this.wetAt(u, v) > 0 || this.game.physics.blockedAt(u, v, y, 0.4)) continue; p.set(u, y, v); ok = true; break; }
      this.vel.set(0, 0, 0); this.path = null; return;
    }
    if (d <= was) return; // on his way out
    if (this.wetAt(x, z0) <= WADE && Math.abs(x - x0) > 1e-4) { p.z = z0; this.vel.z = 0; } else if (this.wetAt(x0, z) <= WADE && Math.abs(z - z0) > 1e-4) { p.x = x0; this.vel.x = 0; } else { p.x = x0; p.z = z0; this.vel.x = this.vel.z = 0; }
    if (this.wetAt(p.x + mx * 0.7, p.z + mz * 0.7) <= WADE || this.atShore) return;
    this.shoreT = this.game.time + 1.5;
    if (this.calm) { // only on his way somewhere: round it
      if (this.orders.type === 'patrol') this.orders.i++;
      if (this.rng() < 0.3) this.side *= -1; this.shoreT = -9; this.detourT = 1.6; this.detour = Math.atan2(mx, mz) + this.side * (1.3 + this.rng() * 0.8); this.path = null;
    }
  }

  // Not through one another: a step to the side of whoever is in the way.
  spread(mx, mz) {
    const hx = mx, hz = mz;
    for (const m of this.group.members) {
      if (m === this || !m.alive || m.mode !== 'ground') continue;
      const dx = this.pos.x - m.pos.x, dz = this.pos.z - m.pos.z, d2 = dx * dx + dz * dz; if (d2 > 9 || d2 < 1e-4) continue;
      const d = Math.sqrt(d2), side = dx * hz - dz * hx; // (how far to his right the other one is)
      // one coming the other way: each keeps to his own side in good time, and they pass shoulder to shoulder
      if (-(dx * hx + dz * hz) > 0 && Math.abs(side) < 0.95 && (m.vel.x - this.vel.x) * dx + (m.vel.z - this.vel.z) * dz > d * 1.2) { const s = (side > 0.2 ? -1 : 1) * (1 - d / 3.4); mx -= hz * s; mz += hx * s; }
      if (d2 > 1.7) continue;
      const k = Math.max(0, 1.3 - d) * 0.9; mx += dx / d * k - dz / d * k * 0.5 * this.side; mz += dz / d * k + dx / d * k * 0.5 * this.side;
    }
    const l = Math.hypot(mx, mz) || 1; return [mx / l, mz / l];
  }

  // Unit vector towards a goal: along a path through a base, straight across country.
  heading(go) {
    const C = this.game.campaign, px = this.pos.x, pz = this.pos.z;
    let { x, z } = go;
    let grid = go.direct ? null : C.gridAt(px, pz); if (grid && grid.levels) grid = C.gridAt(px, pz, this.pos.y);
    if (grid && grid.low) { // two storeys: from the one to the other by way of the yard at the head of the ramp, which both know
      const y = go.y ?? this.pos.y, me = under(px, this.pos.y, pz), up = onRoof(px, this.pos.y, pz), to = under(x, y, z);
      if ((me && !to && onRoof(x, y, z)) || (to && up)) ({ x, z } = LINK); if ((me || to) && !up) grid = grid.low;
    }
    if (grid) {
      const tx = x, tz = z, out = !grid.inside(x, z);
      if (out) { // leaving: head for the edge of the grid first
        const m = 1.6; x = clamp(x, grid.x0 + m, grid.x0 + grid.n - m); z = clamp(z, grid.z0 + m, grid.z0 + grid.n - m);
      }
      const stale = !this.path || this.repathT <= 0 || Math.hypot(x - this.pathX, z - this.pathZ) > 3;
      if (stale && C.pathBudget > 0) {
        const open = grid.clear(px, pz, x, z); C.pathBudget = open ? C.pathBudget - 1 : 0; // (one real search to a frame: the others take their turn in the next)
        this.path = open ? [{ x, z }] : grid.find(px, pz, x, z) || [{ x, z }];
        this.pathX = x; this.pathZ = z; this.repathT = 4 + this.rng() * 3;
      }
      if (this.path) {
        while (this.path.length > 1 && Math.hypot(this.path[0].x - px, this.path[0].z - pz) < 0.75) this.path.shift();
        x = this.path[0].x; z = this.path[0].z;
        if (out && this.path.length === 1 && Math.hypot(x - px, z - pz) < 1.2) { x = tx; z = tz; } // (at the edge: on out, or a man who walks comes to a stop there for good)
      }
    } else this.path = null;
    const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz);
    return l < (go.near ? 0.12 : 0.3) ? [0, 0] : [dx / l, dz / l];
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
