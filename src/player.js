// The player's operator: movement, third-person camera, inventory and combat.
import { fingers } from './padkeys.js';
import { FIT } from './supplies.js';
import { cutWords } from './wirecut.js';
import { buzz } from './haptics.js'; import { WRAP } from './healanim.js';
import * as THREE from 'three';
import { makeCanopy, wind } from './canopy.js';
import { Actor, GRAV } from './actor.js';
import { DIVER_OUTFIT, PLAYER_OUTFIT } from './character.js';
import { buildNods, flipNods, poseNods } from './nods.js';
import { reloadSounds } from './guns.js';
import { C4S } from './charges.js';
import { WEAPONS, HEALS, CALIBRES, fireWeapon, itemName, RARITY, itemRarity, GRENADES } from './weapons.js';
import { LIMIT, seeThrough, slim } from './physics.js';
import { clearLine } from './heli.js';

import { angleWrap, axis, clamp, damp, dampAngle, lerp, smoothstep } from './util.js';
import { SWIM, afloat, canDive, checkSwim, clearFlat, endSwim, moveDive, moveSwim, startDive, surge } from './swim.js';
import { Motorbike, BIKE_COOLDOWN, placeRider } from './vehicle.js';
import { BOX, HideBox } from './box.js';
import { Jump, PULL, VIEW, ease, round, swing } from './jump.js';
import { FastRope } from './fastrope.js';
import { Arrest } from './arrest.js';
import { DropShip, SHIP } from './ship.js';

// Metres per second: a loaded soldier, but a fit one.
const SPEED = { jog: 4.5, sprint: 7.1, crouch: 2.6, prone: 1.1, ads: 2.7, heal: 2.0 };
// Metres per second gained or lost each second. Getting going is quick, reaching a full
// sprint and turning back on yourself take weight.
const ACCEL = { start: 21, sprint: 8, stop: 25, air: 4 };
const ADS_RATE = { pistol: 16, smg: 14, ar: 11.5, sniper: 8.5, at4: 6.5 }; // heavier guns come up slower
// walking pace down the sights, m/s, by how heavy the gun is (jogging is 4.5); crouched, 30% less
const ADS_SPEED = { pistol: 4.0, smg: 3.6, ar: 2.9, sniper: 2.2, at4: 2.2 };
const C4 = { kind: 'throw', id: 'c4' };
const COIN = { kind: 'coin', id: 'coin' }; // a spent case, to throw for its sound: there are always more in his pocket
const TO_SEAT = { down: (c) => c === 'KeyW', hit: () => false, mouse: { l: false, r: false }, mPressed: { l: false, r: false }, dx: 0, dy: 0, wheel: 0 }; // walking over to a log to sit down
const REST_INPUT = { down: () => false, hit: () => false, mouse: { l: false, r: false }, mPressed: { l: false, r: false }, dx: 0, dy: 0, wheel: 0 };
// a rest at a bivouac: the camera drifts round him for a while, the screen goes to black (a hint that time
// has passed, though none has) and comes back on him up and ready
const FLIP_TIME = 0.3; // seconds for the MK18's magnifier to swing in or out on its hinge
const REST = { orbit: 8, fade: 1.0, black: 1.0, back: 1.1 };
const REST_TIME = REST.orbit + REST.fade + REST.black;
// Everything is carried, always on the hotbar: every gun, the grenades
// and a spent case. Every gun keeps the best fit it has been given (the armoury).
const DRESSINGS = 4, PLATES = 2; // (no slot for these: they go on from the INJURED and BROKEN PLATE tags, or with U and I)
const FIX = { bandage: 'KeyU', shield_s: 'KeyI' }, TAP = 0.35; // seconds a finger may rest on a tag and still have tapped it
const PRESS = 0.28; // seconds from the pull to the AT4's button being in
const GUNS = ['ar', 'smg', 'sniper', 'pistol', 'at4'];
export const THROWN = { frag: 'Frag grenade', smoke: 'Smoke grenade', flash: 'Flashbang' };
// everything is carried: every gun, the three grenades, the C4 and, always last, a spent case, one key each
export const SLOTS = 10;
const SLOT_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Minus', 'Equal']; // (0: the crate)
const ISSUE = { ar: 2, smg: 1, sniper: 1, pistol: 1, at4: 1 }; // the fit each gun is issued in
const TAKEDOWN = 1.15, STAB = 0.42; // seconds a takedown lasts, and when the knife goes in
// a man held from behind: how long the seizing takes, how fast he is walked about, how far in front he is; the blow that
// puts him out: how long it lasts, and when it lands
const HOLD = { seize: 0.26, walk: 3.0, gap: 0.35, ko: 0.85, hit: 0.5 };
// dragging a body by the wrist, on his feet: walking speed; how far the dead man's chest stays from the hand that holds
// him (his arm, pulled taut), and from his chest to his hips
const COLLAR = new THREE.Vector3(0, 0.43, 0.15), STRAP = {}; // the back of a prisoner's vest, in his chest's space, and what he is dragged by
const DRAG = { walk: 2.9, reach: 0.42, back: 0.5 };
// Always the hand first, then the chest, then the legs trailing, whichever way he walks: how fast (a second) the body is brought
// round behind him when it is not, at most so many radians a second; how fast he is drawn in when taken hold of (m/s)
const TRAIL = { k: 11, max: 10, draw: 5 };
export const LADDER = { d: 0.42, gap: 0.4, speed: 1.75, fast: 2.6, slide: 5.2 }; // stand-off from the rungs, rung spacing, climb speeds, and down the rails
const JUMP = 5.4;

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector3(); const _wp = new THREE.Vector3(), _qs = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), _ro = new THREE.Vector3(), _rd = new THREE.Vector3();


const _tip = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
export class Player extends Actor {
  constructor(game) {
    super(game, { name: 'You', outfit: PLAYER_OUTFIT, isPlayer: true });
    this.res = Object.fromEntries(Object.keys(CALIBRES).map((c) => [c, 0])); this.grenades = 0; // rounds carried, by calibre
    this.armory = { ...ISSUE };
    this.smokes = 0; this.flashes = 0; this.c4s = C4S; this.dressings = DRESSINGS; this.plates = PLATES; this.dressing = false; this.fix = null; this.fixT = 0; this.fixGo = false;
    this.inv = this.buildInv([]);
    // what was carried when the campaign was last saved
    const kit = game.save && game.save.kit;
    if (kit) try { // (a kit of the wrong shape from some old save is ignored, never a reason not to start)
      const n0 = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
      if (kit.armory && typeof kit.armory === 'object') Object.assign(this.armory, kit.armory);
      for (const [c, n] of Object.entries(kit.res || {})) if (c in this.res && typeof n === 'number' && Number.isFinite(n)) this.res[c] = n;
      if (kit.at4 !== CALIBRES['84'].issue) this.res['84'] = CALIBRES['84'].issue; // (saved when he was given fewer rounds for it)
      this.grenades = n0(kit.grenades); this.smokes = n0(kit.smokes); this.flashes = n0(kit.flashes); if (kit.c4s !== undefined) this.c4s = n0(kit.c4s);
      if (kit.meds && kit.meds.shield_s !== undefined) this.plates = n0(kit.meds.shield_s);
      if (kit.meds && kit.meds.bandage !== undefined) this.dressings = n0(kit.meds.bandage);
    } catch (e) { /* ignore it */ }
    this.coinAim = this.fragAim = false; // ready to throw the spent case, or a grenade
    this.nods = buildNods(); this.model.head.add(this.nods); this.nodT = 0; this.nodWant = 0; this.nodNext = null;
    this.finisher = null; // the takedown in progress
    this.hostage = null; // the man he holds by the neck
    this.sel = 1;
    if (kit && kit.primary) { const i = this.inv.findIndex((x) => x.kind === 'weapon' && x.id === kit.primary); if (i >= 0) this.sel = i + 1; }
    this.ads = false; this.adsT = 0;
    this.fireCd = 0; this.reloadT = 0; this.bloom = 0; this.lastShot = this.shotAt = -9; this.upTill = -9; this.dueAt = -9; this.pull = false;
    this.useT = 0; this.interactT = 0;
    this.stepT = 0;
    this.sprinting = false;
    this.prone = false; this.eyeCur = 1.65;
    this.lean = 0; this.leanWant = 0; this.leanOff = 0;
    this.side = 1; this.sideCur = 1; // which shoulder the camera looks over
    this.bodyYaw = 0; this.ready = 0; this.bank = 0;
    this.vault = null; this.landT = 0; this.dip = 0; this.knifeT = 0;
    this.lag = new THREE.Vector3(); // the camera trails a little behind the body
    this.hurtAt = -99;
    this.camYawDeath = 0;
    this.sens = 1;
    this.adsSens = 0.7;
    this.baseFov = 78;
    this.fp = false; // first person, aiming down the sights
    this.gunState = { reload: -1, shot: 9, empty: true }; // drives the gun's animation
    this.reloadSounds = [];
    this.scoped = false; this.scopeFov = 26; // looking through a magnified optic
    this.magOn = false; this.flip = null; // the MK18's magnifier: swung in behind the holo, and a flip of it under way
    this.recoilPitch = 0; // part of the recoil kick that drifts back once you stop firing
    this.shakeT = 0;
    this.damageDealt = 0;
    this.box = new HideBox(game, this); // the crate he hides under (box.js)
    this.bike = null; this.ride = null; this.riding = false; this.bikeCd = 0; // the summoned bike; whatever is being driven
  }

  // L: the nods come down over the eyes (night vision, at any hour); down, a
  // touch of the button switches to thermal; from thermal they flip back up and the eyes are bare again.
  toggleNods() {
    const g = this.game, cur = g.optic || 'off';
    if (this.nodNext) return; // still moving
    if (cur === 'off') { this.nodWant = 1; this.nodNext = 'nvg'; g.audio.click(); }
    else if (cur === 'nvg') { g.setOptic('thermal'); g.audio.click(); }
    else { g.setOptic('off'); this.nodWant = 0; g.audio.click(); } // the picture goes as they lift off the eyes
  }
  updateNods(dt) {
    const g = this.game;
    if (!this.alive && this.nodWant) { this.nodWant = 0; this.nodNext = null; if (g.optic && g.optic !== 'off') g.setOptic('off'); }
    if (this.nodWant && g.optic === 'off' && !this.nodNext) this.nodWant = 0; // switched off from elsewhere
    const was = this.nodT, e = flipNods(this, this.nodWant ? 1 : 0, dt);
    if (was > 0 && this.nodT === 0 && this.nodAge !== null) g.audio.click(); // caught by the mount, up
    if (this.nodNext && this.nodT >= 1) { g.setOptic(this.nodNext); this.nodNext = null; g.audio.click(); } // locked down: the tubes come on
    poseNods(this.model, this.nods, e, this.under);
  }
  // Arrive on the island: standard kit, full health.
  deploy(x, z, y, yaw) {
    if (this.riding) this.dismount(); this.box.off(true); this.game.wire.stop(this);
    this.pos.set(x, y, z); this.vel.set(0, 0, 0);
    this.yaw = this.bodyYaw = yaw; this.pitch = -0.05;
    if (this.chute === 'rope') { this.offRope(true); this.fast.quit(); } if (this.chute) this.game.audio.setWind(0); this.chute = null; this.animState.limp = false; if (this.canopy) this.canopy.visible = false;
    this.alive = true; this.mode = 'ground'; this.health = this.maxHealth; this.shield = 100; this.wounds = 0; this.legT = 0; this.deadT = 0;
    endSwim(this); this.crouch = this.prone = false; this.vault = null; this.reloadT = this.useT = this.adsT = 0; this.bloom = 0; this.camYawDeath = 0; this.hurtAt = this.attackedAt = -99;
    this.finisher = null; this.climb = null; this.drag = null; this.coinAim = this.fragAim = false; this.rest = null; this.restReload = false;
    // every gun, in the best fit the armoury has for it; the rest topped up to issue; the gun in hand stays in hand
    const h = this.held(), want = h && h.kind === 'weapon' ? h.id : 'ar';
    this.inv = this.buildInv(this.inv);
    this.resupply(); this.grenades = Math.max(this.grenades, GRENADES); this.smokes = Math.max(this.smokes, GRENADES); this.flashes = Math.max(this.flashes, GRENADES); this.c4s = Math.max(this.c4s, C4S); if (this.game.campaign) this.game.campaign.c4.clear();
    this.sel = this.inv.findIndex((x) => x.kind === 'weapon' && x.id === want) + 1 || 1;
    this.model.root.visible = true;
  }

  // The whole kit in slot order: every gun (keeping what is in their magazines), 
  // the three grenades and a spent case.
  buildInv(prev) {
    const had = (kind, id) => prev.find((x) => x && x.kind === kind && x.id === id);
    return [
      ...GUNS.map((id) => had('weapon', id) || this.gunItem(id)),
      ...Object.keys(THROWN).map((id) => ({ kind: 'throw', id })),
      C4, COIN,
    ];
  }
  get tubes() { const h = this.inv.find((x) => x && x.id === 'at4'); return this.res['84'] + (h ? h.mag : 0); } // rounds for the AT4, the one in it among them
  throwCount(id) { return id === 'smoke' ? this.smokes : id === 'flash' ? this.flashes : id === 'c4' ? this.c4s : this.grenades; }
  // Sit down at a bivouac for a few seconds; `done` (the healing and resupply) runs once he is back up.
  startRest(done) {
    if (this.rest) return;
    const off = (s) => Math.hypot(s.x - this.pos.x, s.z - this.pos.z), seat = (this.game.world.seats || []).reduce((a, s) => (off(s) < (a ? off(a) : 7) ? s : a), null); // the nearest log at the fire
    this.rest = { t: 0, dur: REST_TIME, done, yaw: this.yaw, seat, sat: !seat, walk: 0 };
    this.adsT = 0; this.crouch = this.prone = this.sprinting = false; this.coinAim = this.fragAim = false; this.vel.x = this.vel.z = 0;
  }
  endRest(r) {
    r.done(); if (r.seat) { this.pos.x -= Math.sin(r.yaw) * 0.55; this.pos.z -= Math.cos(r.yaw) * 0.55; } // (up, and a step clear of the log)
    // and on his feet, a fresh magazine into the gun in hand
    const h = this.held();
    if (h && h.kind === 'weapon') { const cal = WEAPONS[h.id].cal; this.res[cal] += h.mag; h.mag = 0; this.restReload = true; }
  }
  // The kit as it goes into the save.
  kitSave() {
    const h = this.held();
    return { at4: CALIBRES['84'].issue, armory: { ...this.armory }, res: { ...this.res }, grenades: this.grenades, smokes: this.smokes, flashes: this.flashes, c4s: this.c4s + (this.game.campaign && this.game.campaign.c4 ? this.game.campaign.c4.count : 0), primary: h && h.kind === 'weapon' ? h.id : 'ar', meds: { bandage: this.dressings, shield_s: this.plates } };
  }
  gunItem(id) { return { kind: 'weapon', id, rarity: 0, mag: WEAPONS[id].mag }; }
  // The handguard rests on something: a wall top, a sandbag, a sill just under the line of the barrel,
  // with nothing in front of the muzzle itself.
  restCheck() {
    const P = this.game.physics, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), y = this.pos.y + this.eyeCur;
    const o = _ro.set(this.pos.x, 0, this.pos.z), d = _rd.set(fx, 0, fz);
    let support = false;
    for (const k of [0.2, 0.35, 0.5]) { o.y = y - k; if (P.raycast(o, d, 0.8, null, false)) { support = true; break; } }
    if (!support) return false;
    o.y = y - 0.04;
    return !P.raycast(o, d, 1.1, null, false);
  }
  // Topped up to the issue load of every calibre (never taken away).
  resupply() { this.dressings = Math.max(this.dressings, DRESSINGS); this.plates = Math.max(this.plates, PLATES); for (const [c, C] of Object.entries(CALIBRES)) this.res[c] = Math.max(this.res[c] || 0, C.issue); }

  // Enemy fire is toned down by the difficulty setting.
  takeDamage(amount, attacker, head, origin, cause) {
    if (this.under && attacker !== this && cause !== 'blast') return { shield: false, killed: false }; // a round breaks up in the first of the water
    this.box.off(); // (shot at, that is no hiding place any more: it is off him before anything else)
    if (this.god || this.spared) { if (attacker && attacker !== this) this.attackedAt = this.game.time; return { shield: false, killed: false }; } // dev: invincible
    // in the helicopter the airframe stops most of what is fired at it
    if (this.riding && this.ride.heli) { this.ride.hit(amount * 0.5); amount *= 0.25; }
    // damage is only damage: no bleeding, no limp. A field dressing puts it all back.
    const r = super.takeDamage(amount * (attacker && attacker.prof ? attacker.prof.hurt : 1), attacker, head, origin, cause);
    if (r && r.killed) buzz([90, 60, 260], { pri: 3 }); else if (r && r.shield) buzz(40, { gap: 0.08, kind: 'hit', pri: 2 }); else if (amount > 0) buzz([60, 35, 45], { gap: 0.08, kind: 'hit', pri: 2 }); // the plate takes it: a knock; flesh: a hard double thump
    return r;
  }


  // ---- motorbike ----
  summonBike() {
    const g = this.game;
    if (this.bikeCd > 0) { g.hud.toast(`Motorbike ready in ${Math.ceil(this.bikeCd)}s`); return; }
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    for (const [a, b] of [[2.6, 0], [2.2, 1.6], [2.2, -1.6], [0, 2.2], [0, -2.2], [-2.4, 0]]) {
      const x = this.pos.x + fx * a + rx * b, z = this.pos.z + fz * a + rz * b;
      const y = g.physics.groundAt(x, z, this.pos.y + 1.2, 0.5);
      if (Math.abs(y - this.pos.y) > 1.4 || g.world.inWater(x, z, y + 0.3)) continue;
      if (g.physics.blockedAt(x, z, y, 0.75)) continue;
      // nothing between us and the spot (so it never appears on the far side of a wall)
      const o = new THREE.Vector3(this.pos.x, this.pos.y + 0.8, this.pos.z), d = new THREE.Vector3(x - o.x, y + 0.8 - o.y, z - o.z);
      const len = d.length(); d.divideScalar(len);
      if (g.physics.raycast(o, d, len, null, false)) continue;
      if (this.bike) { g.effects.burst(this.bike.pos.clone().setY(this.bike.pos.y + 0.6), new THREE.Vector3(0, 1, 0), 0xdddddd, 10); this.bike.dispose(); }
      this.bike = new Motorbike(g, new THREE.Vector3(x, y, z), this.yaw);
      this.bikeCd = BIKE_COOLDOWN;
      g.effects.burst(new THREE.Vector3(x, y + 0.6, z), new THREE.Vector3(0, 1, 0), 0xdddddd, 14);
      g.audio.bikeSpawn();
      g.hud.toast(fingers() ? 'Motorbike ready: tap USE to ride' : 'Motorbike ready: press E to ride');
      return;
    }
    g.hud.toast('No room for the motorbike here');
  }
  mount(b) {
    this.ride = b; if (b.unpark) b.unpark(); b.mesh.root.visible = true; this.game.hud.drop('Motorbike ready');
    if (this.drag) this.dropBody(); this.letGo();
    if (this.swimK > 0 || this.swimming) endSwim(this); // (hauled himself in over the side)
    this.riding = true; b.rider = this; this.climb = null;
    this.crouch = this.prone = false; this.vault = null; this.reloadT = 0; this.useT = 0; this.interactT = 0; this.mountedAt = this.game.time; if (b.boat) { this.toGun(); this.animState.psi = 0; this.equip = 0; this.upTill = -9; }
    this.game.audio.bikeSpawn(true, !!(b.car || b.heli || b.boat));
  }
  dismount() {
    const g = this.game, b = this.ride;
    this.riding = false; b.rider = null; this.ride = null;
    const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
    let placed = false;
    if (b.boat) for (const l of g.world.landings || []) if (Math.hypot(l.x - b.pos.x, l.z - b.pos.z) < 6.8 && !g.physics.blockedAt(l.x, l.z, l.y, this.radius)) { this.pos.set(l.x, l.y, l.z); placed = true; break; } // alongside a landing: onto it
    if (b.boat && !placed) for (const s of [-1, 1]) { // over the side: onto the bottom where he can stand, else swimming
      const x = b.pos.x - rx * s * 1.75, z = b.pos.z - rz * s * 1.75, W = g.world, y = W.heightAt(x, z); if (placed || g.physics.blockedAt(x, z, Math.max(y, b.level - 1), this.radius)) continue;
      this.pos.set(x, Math.max(y, b.level - 1.12), z); placed = true;
    }
    else if (!placed) for (const s of [1, -1]) {
      const off = b.heli ? 2.4 : b.car ? 1.9 : 1.1, x = b.pos.x - rx * s * off, z = b.pos.z - rz * s * off;
      const y = g.physics.groundAt(x, z, b.pos.y + 1.2, 0.3);
      if (Math.abs(y - b.pos.y) < 1.5 && !g.physics.blockedAt(x, z, y, this.radius)) { this.pos.set(x, y, z); placed = true; break; }
    }
    if (!placed) { this.pos.copy(b.pos).setY(b.pos.y + (b.car && !b.heli ? 2.3 : 1.2)); if (b.heli) { this.pos.x -= rx * 2.6; this.pos.z -= rz * 2.6; } } // (killed at the controls high up: out of the door, not onto the rotor)
    this.vel.set(b.vel.x * 0.3, 0, b.vel.z * 0.3);
    this.model.body.rotation.set(0, 0, 0);
    this.animState.riding = false; this.animState.seat = null;
    g.audio.setEngine(0, 0);
  }
  // Out of the door of a flying helicopter: free fall, and the aircraft goes down on its own.
  bail() {
    const g = this.game, b = this.ride, rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
    this.riding = false; b.rider = null; this.ride = null;
    this.pos.set(b.pos.x - rx * 2.6, b.pos.y + 0.4, b.pos.z - rz * 2.6);
    this.vel.copy(b.vel); this.vel.x -= rx * 2.5; this.vel.z -= rz * 2.5; this.vel.y = Math.min(this.vel.y, 0);
    this.model.body.rotation.set(0, 0, 0); this.animState.riding = false; this.animState.seat = null;
    this.endJump(); this.jump = new Jump(0); this.jump.turn = null;
    this.onGround = false; this.chute = 'fall'; this.ripT = 0; this.dropTo = null; this.chuteYaw = this.bodyYaw = this.yaw; this.chuteBank = 0;
    b.abandon();
    g.audio.gear();
  }
  // Down the rope from the helicopter he is flying, which looks after itself from here (fastrope.js)
  get fast() { return this._fast || (this._fast = new FastRope(this.game)); }
  fastRope() {
    const b = this.ride, F = this.fast; this.riding = false; b.rider = null; this.ride = null; this.endJump(); this.jump = F.start(b); this.chute = 'rope'; this.sky = this.skyView = null; this.onGround = false; this.vel.set(0, 0, 0);
    this.model.body.rotation.set(0, 0, 0); this.animState.riding = false; this.animState.seat = null; this.pos.copy(this.jump.pos); this.bodyYaw = this.jump.yaw;
  }
  updateRope(dt) {
    const F = this.fast, J = this.jump, g = this.game; if (!F.man || J !== F.man) { this.offRope(); return; } const was = J.t, off = J.off;
    J.soft = 1 - Math.exp(-16 * dt); J.move(dt); this.pos.copy(J.pos); this.vel.set(0, J.l >= 0 ? 0 : -J.v, 0); this.bodyYaw = J.yaw; this.onGround = false;
    if (J.t < 3) { const k = ease(0, 1.4, J.t); this.yaw = dampAngle(this.yaw, F.view, 4 * k, dt); this.pitch = damp(this.pitch, J.t > 2.2 ? -0.3 : -0.12, 3 * k, dt); } // (from there on he looks where he likes)
    for (const [t, s] of [[0.75, 'cloth'], [1.9, 'gear'], [2.55, 'cloth']]) if (was < t && J.t >= t) g.audio[s]();
    if (J.v > 1 && J.l < 0) { g.audio.setWind(0.16 + J.v * 0.03); if ((this.ropeS = (this.ropeS || 0) - dt) <= 0) { this.ropeS = 0.55; g.audio.cloth(); } }
    if (J.hit) { J.hit = false; if (!J.wet) { g.audio.land(); this.dip = 0.1; } g.audio.setWind(0); }
    if (J.done) this.offRope();
  }
  offRope(fall) {
    const F = this.fast, wet = !fall && F.man && F.man.wet ? F.man.v : 0; F.man = null; F.check(); if (this.chute !== 'rope') return; this.chute = null; this.endJump(); this.game.audio.setWind(0); this.animState.jump = this.animState.chute = null; if (fall) { this.onGround = false; return; }
    if (wet) { this.wetT = this.game.time + 0.8; this.onGround = this.wasWet = false; this.vel.set(0, -wet, 0); this.pos.y -= 0.05; this.lag.set(0, 0, 0); return; } // (in he goes: swim.js takes him from here)
    this.onGround = true; this.vel.set(0, 0, 0); this.touchT = 0.45; this.lag.set(0, 0, 0);
  }
  // Dropped by air from the map: a helicopter flies him in, he jumps, the canopy opens over the spot, and left alone he comes down right on it.
  airdrop(x, z) {
    const g = this.game, W = g.world, P = g.physics; this.box.off(true); g.wire.stop(this);
    if (this.riding) { const b = this.ride; if (b.heli && !b.landed) this.bail(); else this.dismount(); }
    if (this.chute === 'rope') { this.offRope(); this.fast.quit(); }
    if (this.drag) this.dropBody(); this.letGo(); g.recon.recall(); endSwim(this); if (this.canopy) this.canopy.drop = undefined;
    this.finisher = this.climb = this.vault = this.rest = this.task = null; this.coinAim = this.fragAim = false; this.reloadT = this.useT = this.adsT = this.touchT = this.tipBack = this.tipLand = 0; this.nosing = false;
    // (a roof will do to land on; not a tree, a rock or the top of a wall: then it is the open ground right beside it)
    const c = P.blockedAt(x, z, W.floorAt(x, z), 0.4); if (c && (c.type !== 'box' || Math.min(c.maxX - c.minX, c.maxZ - c.minZ) < 1.5)) ({ x, z } = g.campaign.openGround({ x, z }));
    // onto the very spot, to the metre: where he asked to be is where the map shows him, and where he lands
    x = clamp(x, 30 - LIMIT, LIMIT - 30); z = clamp(z, 30 - LIMIT, LIMIT - 30); // (not beyond the end of the map)
    this.dropTo = { x, z }; this.yaw = this.chuteYaw = Math.atan2(x, z); this.vel.set(0, 0, 0); this.pitch = -0.16; // (looking inland)
    const S = this.ship || (this.ship = new DropShip(g)); S.start(x, z, Math.max(P.groundAt(x, z, 1e4), W.waterLevel(x, z)), this.yaw + 0.6); S.seat(this.pos); this.bodyYaw = S.out; this.lag.set(0, 0, 0); this.sky = null; this.endJump(); this.jump = new Jump(S.left); this.skyView = [angleWrap(S.out + VIEW + Math.PI - this.yaw), S.left];
    this.mode = 'ground'; this.onGround = false; this.crouch = this.prone = false; this.chute = 'lift'; this.ripT = 0; this.chuteT = 0; this.chuteBank = this.chutePitch = this.turnT = 0; if (this.canopy) this.canopy.visible = false;
    g.audio.setEngine(0, 0); g.hud.prompt(null); g.hud.blackout(1); // (rotors in the dark first, while the ground there is brought in)
  }
  // Sat on the helicopter's bench, until he pushes off (ship.js)
  updateLift(dt) {
    const g = this.game, S = this.ship; if (S.dark) g.hud.blackout(1); else if (this.ripT === 0) { this.ripT = -1; g.hud.unblack(0.8); }
    S.seat(this.pos); this.jump.t = S.left; this.jump.age = 1; this.jump.w += dt; this.vel.set(0, 0, 0); this.onGround = false; g.audio.setWind(0.35);
    if (S.ready) { S.push(this.vel); this.chute = 'fall'; this.ripT = SHIP.rip; this.jump.turn = S.out; this.jump.t -= dt; /* (stepped on again below) */ g.audio.gear(); g.audio.cloth(); }
  }
  // Free fall, belly to earth, tracking where you look; then under a steerable ram-air canopy.
  updateChute(dt, input) {
    if (this.chute === 'rope') { this.crouch = this.prone = this.sprinting = false; this.height = 1.8; this.task = null; this.adsT = damp(this.adsT, 0, 14, dt); this.updateRope(dt); return; }
    const g = this.game, W = g.world, P = g.physics, k = (c) => input.down(c);
    this.crouch = this.prone = this.sprinting = false; this.height = 1.8; this.task = null;
    this.adsT = damp(this.adsT, 0, 14, dt); if (this.chute === 'lift') { this.updateLift(dt); return; }
    const alt = Math.max(0, this.pos.y - W.heightAt(this.pos.x, this.pos.z)), up = k('Space'), s = axis(input, 'KeyD', 'KeyA');
    if (!up) this.ripcord = false; // (the press that opens it is not yet one to dive)
    const f = (k('KeyW') || (up && !this.ripcord && this.chute === 'open') ? 1 : 0) - (k('KeyS') || (k('KeyC') && this.chute === 'open') ? 1 : 0);
    const toward = (vx, vz, a) => { const dx = vx - this.vel.x, dz = vz - this.vel.z, d = Math.hypot(dx, dz), m = Math.min(1, a * dt / (d || 1)); this.vel.x += dx * m; this.vel.z += dz * m; };
    if (this.chute === 'fall') {
      // terminal velocity about 200 km/h; pushing forward tracks across the sky
      this.vel.y -= GRAV * dt; this.vel.y += 0.0066 * this.vel.y * this.vel.y * dt;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx, sp = f > 0 ? 15 : f < 0 ? 0 : 3;
      toward(fx * sp + rx * s * 5, fz * sp + rz * s * 5, 4);
      this.chuteYaw = this.bodyYaw;
      const J = this.jump, rip = this.ripT > 0 && (this.ripT -= dt) <= 0; if (this.ripT > 0) this.pitch = damp(this.pitch, -0.35, 1.6, dt); // (dropped off: he pulls it by himself)
      // his hand goes round to the handle on his pack, and the canopy comes when he has hauled it out; too low for that, at once
      if ((input.hit('Space') || rip) && J.pull < 0) { this.ripT = 0; this.ripcord = !rip; J.pull = 0; g.audio.cloth(); } const near = alt < 60 + Math.max(0, -this.vel.y) * 0.5; if (J.pull > 0.54 && !J.rung) { J.rung = true; g.audio.gear(); }
      if (J.pull >= PULL || J.pull >= 0 && near) { this.chute = 'open'; J.opened(); this.chuteT = 0; this.chuteBank = this.chutePitch = this.tipped = 0; this.chuteYaw = this.yaw; g.audio.chute(); }
      if (J.pull >= 0) g.hud.prompt(null); else if (!rip && !(this.ripT > 0)) g.hud.prompt(`<b>Space</b> Open parachute &nbsp; <b>${Math.round(alt)}</b> m`, true);
    } else {
      // canopy: always gliding ahead. A/D pull a toggle: it banks round, and the view comes round with it. W noses it over: height
      // traded for speed, well ahead and steeply down with it. S hauls both toggles down: it
      // all but stops in the air, and sinks slowly
      // Pushed all the way (the W key, or the thumb out to the ring) he stands it on its nose: nearly straight down, and the view goes over with it
      // Either dive holds its angle and its speed all the way to the ground (the user's rule): nothing levels it out but letting go
      this.chuteT += dt; const nose = this.nosing = f > 0 && k('KeyW') && (fingers() ? g.touch.push : input.push) > (this.nosing ? 0.6 : 0.8); // (once over, a thumb slipping back a little does not change it)
      const o = Math.min(1, this.chuteT / 1.4), over = this.pos.y - Math.max(P.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5), W.waterLevel(this.pos.x, this.pos.z));
      { const w = s * 0.95 * dt * o; this.chuteYaw -= w; this.yaw -= w; } const br = f < 0 ? 1 : 0; this.toggles = [Math.max(br, s < 0 ? 0.75 : 0), Math.max(br, s > 0 ? 0.75 : 0)];
      const fx = -Math.sin(this.chuteYaw), fz = -Math.cos(this.chuteYaw);
      const run = nose ? 18 : f > 0 ? 28 : f < 0 ? 3 : 15, sink = nose ? 40 : f > 0 ? 20 : f < 0 ? 1.8 : 5 + Math.abs(s) * 1.5 + (this.dropTo && !s ? 4 * clamp((over - 70) / 40, 0, 1) : 0); // (left alone, quicker down through the first of it)
      // dropped from the map he comes down on his spot by himself, braking too, until he pushes ahead or turns to fly it himself
      if (this.dropTo && (f > 0 || s && !f)) { if ((this.turnT += dt) > (f > 0 ? 0.12 : 0.7)) this.dropTo = null; } else this.turnT = 0;
      const T = this.dropTo; if (T) { const ox = T.x - this.pos.x, oz = T.z - this.pos.z, away = Math.hypot(ox, oz), left = over > 90 ? 18 + (over - 90) / 9 : Math.max(0.35, over / 5), v = Math.min(15, away / left) * (f < 0 ? 0.35 : 1) / (away || 1); toward(ox * v, oz * v, 12); if (away > 6 && !s) this.chuteYaw = dampAngle(this.chuteYaw, Math.atan2(-ox, -oz), 1.5, dt); }
      else toward(fx * run, fz * run, (f < 0 ? 6 : 2) + (f > 0 ? 9 : 12) * o * o);
      this.vel.y += clamp(-sink - this.vel.y, -(nose ? 30 : 18) * dt, 32 * dt * o); // the opening shock, then a steady descent
      this.chutePitch = damp(this.chutePitch, nose ? -1.2 : f > 0 ? -0.66 : f < 0 ? 0.24 * clamp(Math.hypot(this.vel.x, this.vel.z, this.vel.y + 1.8) / 6, 0.3, 1) : 0, 4, dt);
      { const was = this.tipped || 0; this.tipped = damp(was, nose ? -0.62 : 0, 2.6, dt); this.pitch += this.tipped - was; } // (the view, by as much as it is given back when he pulls out)
      this.chuteBank = damp(this.chuteBank, -s * 0.38, 3, dt);
      g.hud.prompt(null); // (flying it needs no telling)
    }
    g.audio.setWind(this.chute === 'fall' ? Math.min(1, -this.vel.y / 50) : Math.min(0.85, Math.hypot(this.vel.x, this.vel.z, this.vel.y) / 48));
    const vy = this.vel.y;
    this.onGround = false;
    P.moveCharacter(this, dt);
    const wet = W.inWater(this.pos.x, this.pos.z, this.pos.y);
    if (this.onGround || wet) {
      if (this.chute === 'fall') { if (vy < -15 && !wet) this.takeRaw(Math.round((-vy - 15) * 7), 'fall'); }
      else this.dropCanopy();
      g.audio.land(); this.landT = Math.min(0.45, -vy * 0.04); this.dip = Math.min(0.28, -vy * 0.03);
      this.tipBack = this.tipped || 0; this.tipLand = this.chute === 'open' ? this.chutePitch : 0; this.tipped = 0; this.nosing = false; this.chute = null; g.audio.setWind(0); g.hud.prompt(null); // (out of a dive he swings upright, and the view with him: stepped back in update)
      this.touchT = wet ? 0 : 1; this.vel.x = this.vel.z = 0; // down into a crouch to take the landing: a second before anything else
    }
  }
  endJump() { if (this.jump) this.jump.end(); this.jump = this.animState.jump = null; }
  dropCanopy() { if (this.canopy) this.canopy.drop = 0; }
  // Killed off the ground (in a jump, on a ladder, out of a helicopter) he drops. Under an open canopy he hangs limp in the harness
  // and drifts down with it, and only falls over once his boots touch.
  fallDead(dt) {
    if (this.chute === 'rope') { this.offRope(true); this.fast.quit(); } this.endJump();
    const g = this.game, P = g.physics, W = g.world, p = this.pos, v = this.vel, hung = this.chute === 'open'; if (this.chute === 'fall' || this.chute === 'lift') { this.chute = null; g.audio.setWind(0); }
    const low = Math.max(P.groundAt(p.x, p.z, p.y + 0.5, 0.2), W.waterLevel(p.x, p.z, p.y) - 0.5); this.animState.chute = this.chute; this.animState.limp = hung;
    if (p.y > low + 0.06) {
      this.height = 1.8; this.deadT = hung ? 0 : Math.min(this.deadT, 2);
      if (hung) { this.mode = 'ground'; this.chuteT += dt; this.toggles = null; this.pitch = damp(this.pitch, -0.9, 3, dt); this.chutePitch = damp(this.chutePitch, 0, 2, dt); this.chuteBank = damp(this.chuteBank, 0, 2, dt); v.x = damp(v.x, -Math.sin(this.chuteYaw) * 5, 1, dt); v.z = damp(v.z, -Math.cos(this.chuteYaw) * 5, 1, dt); v.y = damp(v.y, -6, 2, dt); }
      else v.y = Math.max(v.y - GRAV * dt, -55);
      const vy = v.y; P.moveCharacter(this, dt); if (!this.onGround && p.y > low + 0.06) return; if (vy < -4) g.audio.land();
    }
    if (hung) { this.dropCanopy(); this.chute = this.animState.chute = null; this.animState.limp = false; this.mode = 'dead'; this.deadT = 0; g.audio.setWind(0); }
    v.set(0, 0, 0);
  }
  // the canopy over the head, opening out; on landing it glides down behind him, empties, and is slowly gone into the ground
  updateCanopy(dt) {
    if (!this.canopy && this.chute !== 'open') return;
    if (!this.canopy) { this.canopy = makeCanopy(); this.game.scene.add(this.canopy); }
    const c = this.canopy;
    const P0 = wind.pull.value, u = c.userData; u.shade(this.game.weather.light ?? 1); wind.time.value = this.game.time % 1000;
    if (this.chute === 'open') {
      const o = Math.min(1, this.chuteT / 1.4), e = 1 - (1 - o) ** 3, k = Math.min(1, dt * 5), P = wind.pull.value;
      c.visible = u.lines.visible = u.slider.visible = u.risers.visible = true; u.lines.material.opacity = 0.75; c.drop = undefined;
      c.rotation.set(this.chutePitch, this.chuteYaw, this.chuteBank, 'YXZ');
      c.scale.set(0.15 + 0.85 * e, 0.3 + 0.7 * o, 0.3 + 0.7 * e);
      { const up = 1.48 * (1 - c.scale.y), l = Math.sin(this.chuteBank) * up; c.position.set(this.pos.x - Math.cos(this.chuteYaw) * l, this.pos.y + Math.cos(this.chuteBank) * up, this.pos.z + Math.sin(this.chuteYaw) * l); } // (it opens out from his shoulders, not from his feet)
      u.fasten(this.model); u.skin.castShadow = u.slider.castShadow = this.pos.y - this.game.world.heightAt(this.pos.x, this.pos.z) < 25; // (higher up nobody could see it on the ground)
      u.slider.position.y = 5.4 - 2.85 * Math.min(1, this.chuteT / 1.9) ** 2; // down the lines as the cells fill
      P.x += ((this.toggles ? this.toggles[0] : 0) - P.x) * k; P.y += ((this.toggles ? this.toggles[1] : 0) - P.y) * k;
    } else if (c.drop !== undefined && c.visible) { u.skin.castShadow = true;
      // Let go of, it drifts back over his shoulders and down behind him, nose a little up, and settles on the lie of the ground
      // there; the air goes out of it, and it sinks slowly away. It is led by a point under its middle, as high as its tips.
      const W = this.game.world, y = this.chuteYaw, fx = -Math.sin(y), fz = -Math.cos(y);
      if (!c.drop) {
        const G = this.game.physics, BACK = 6.8, x = this.pos.x - fx * BACK, z = this.pos.z - fz * BACK, h = W.heightAt(x, z), sea = W.waterLevel(x, z), floor = Math.max(G.groundAt(x, z, this.pos.y + 4), sea);
        const lie = (dx, dz) => (floor > h + 0.3 ? 0 : Math.max(-0.6, Math.min(0.6, Math.atan((W.heightAt(x + dx, z + dz) - W.heightAt(x - dx, z - dz)) / 3)))); // (flat on a roof or on water)
        c.lie = lie(fx * 1.5, fz * 1.5); c.lean = lie(-fz * 1.5, fx * 1.5); c.from = _tip.set(0, 4.4, 0.45).multiply(c.scale).applyQuaternion(c.quaternion).add(c.position).clone(); c.to = new THREE.Vector3(x, floor + 0.04, z); c.was = c.scale.clone();
      }
      c.drop += dt; P0.x *= 1 - Math.min(1, dt * 2); P0.y *= 1 - Math.min(1, dt * 2);
      const soft = (a, b) => { const q = Math.max(0, Math.min(1, (c.drop - a) / (b - a))); return q * q * (3 - 2 * q); }, k = Math.min(1, c.drop / 2.3), flat = soft(1.7, 3.5), gone = Math.max(0, Math.min(1, (c.drop - 3.8) / 4));
      c.rotation.set((this.chutePitch || 0) * (1 - k) + 0.45 * Math.sin(Math.PI * k) + c.lie * k * k, y, this.chuteBank * (1 - k) + c.lean * k * k, 'YXZ');
      c.scale.set(1 + 0.03 * flat, 1 - 0.9 * flat, 1 - 0.05 * flat).multiply(_tip.copy(c.was).lerp(_one, k));
      c.position.lerpVectors(c.from, c.to, soft(0, 2.3)); c.position.y = c.from.y + (c.to.y - c.from.y) * k * k * (2 - k) - gone * 0.38;
      c.position.sub(_tip.set(0, 4.4, 0.45).multiply(c.scale).applyQuaternion(c.quaternion));
      u.slider.visible = u.risers.visible = false; u.lines.material.opacity = 0.75 * (1 - soft(0.1, 0.9)); u.lines.visible = c.drop < 0.9; // he is out of the harness
      if (gone >= 1) { c.visible = false; c.drop = undefined; }
    } else if (!this.chute) c.visible = false;
  }
  updateRiding(dt, input) {
    const g = this.game, b = this.ride;
    b.update(dt, input);
    if (this.ride !== b) return; // the vehicle threw us out (a wreck): we are on foot again
    this.pos.copy(b.pos); this.vel.copy(b.vel); this.onGround = b.onGround;
    if (!b.boat) this.adsT = damp(this.adsT, 0, 14, dt);
    this.sprinting = false; this.crouch = this.prone = false; this.height = 1.8; this.bodyYaw = this.yaw; this.lag.set(0, 0, 0); this.lean = this.leanOff = 0; this.eyeCur = 1.65;
    const down = b.heli && this.fast.offer(dt, b);
    g.hud.prompt(b.heli ? (down && !fingers() ? '<b>F</b> Fast rope' : null) : Math.abs(b.speed) < 4 && !(this.adsT > 0.4) ? `<b>E</b> Get ${b.car || b.boat ? 'out' : 'off'}` : null);
    g.hud.progress(null);
    if (!b.heli) g.audio.setEngine(b.boat ? Math.abs(b.speed) / 13 : Math.abs(b.speed) / 18, b.boat ? Math.abs(b.gas) : input.down('KeyW') ? 1 : 0, b.car ? 'car' : b.boat ? 'boat' : 'bike');
    g.loot.autoPickup(this);
    this.animState.riding = true; this.animState.steer = b.steer;
    if (b.boat) this.atHelm(dt, input); else { this.animState.weapon = 'none'; this.setHeld(null); }
    this.updateModel(dt);
    this.animState.seat = b.heli ? 'heli' : b.boat ? 'helm' : b.car ? 'car' : null;
    if (b.heli || b.car || b.boat) b.seatRider(this.model, this.animState); else placeRider(b, this.model);
    this.updateCamera(dt); if (b.heli) b.shoot(dt);
    if (down && input.hit('KeyF')) { this.fastRope(); return; }
    if (input.hit('KeyE') && (fingers() || !(this.adsT > 0.4))) { // (E with the sights up is for leaning, on foot: nobody means to go over the side with it)
      if (b.heli && !b.landed && b.pos.y - g.world.floorAt(b.pos.x, b.pos.z, b.pos.y) > 2) this.bail();
      else this.dismount(); // at speed too: bailing out of a bike or a car is allowed
    }
  }

  // Sat on the side of a boat that he is steering: one hand for the tiller, the other for a gun; both for the gun while he aims it.
  get aboard() { return !!this.riding && !!this.ride && !!this.ride.boat && !this.ride.dead; }
  atHelm(dt, input) {
    const g = this.game, b = this.ride, s = this.animState, gunAt = (i) => !!this.inv[i - 1] && this.inv[i - 1].kind === 'weapon' && this.inv[i - 1].id !== 'at4'; // (what comes out at the back of that is no good in a boat)
    if (this.held() && this.held().id === 'at4') this.select(1);
    SLOT_KEYS.forEach((k, i) => { if (input.hit(k) && i < SLOTS) { if (gunAt(i + 1)) this.select(i + 1); else g.hud.toast(i === 4 ? 'No AT4 from the boat: the backblast' : 'Only guns can be used in the boat', 1.6); } });
    if (input.wheel) for (let i = this.sel, n = 0; n < SLOTS; n++) { i = (i - 1 + (input.wheel > 0 ? 1 : -1) + SLOTS) % SLOTS + 1; if (gunAt(i)) { this.select(i); break; } }
    const seat = b.mesh.cab.seats[0]; seat.updateWorldMatrix(true, false); seat.localToWorld((this.seatEye || (this.seatEye = new THREE.Vector3())).set(0, 1.1, -0.06)); // (his eyes, wherever the sea has put them)
    this.gunOnly(dt, input); this.stepFlip(dt); const held = this.held(), gun = !!held && held.kind === 'weapon'; if (gun) this.lastGun = this.sel;
    const snap = s.snap = g.time < this.upTill && !this.fp, up = this.adsT > 0.15 || g.time - this.lastShot < 1.2 || g.time < this.upTill || this.reloadT > 0; this.ready = damp(this.ready, gun && up ? 1 : 0, snap ? 60 : 10, dt);
    // Which way the gun points, as he sits there on a boat that pitches and turns. He faces the bow; to aim he comes round on his seat,
    // boots inboard, as far as looking astern, and only twists the rest of the way: never more than to his side.
    const cp = Math.cos(this.pitch); seat.getWorldQuaternion(_qs).invert(); _d.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp).applyQuaternion(_qs);
    const a = Math.atan2(-_d.x, -_d.z), was = s.psi || 0, miss = (q) => Math.abs(q - clamp(q, 0, Math.PI)) + 0.1 * Math.abs(clamp(q, 0, Math.PI) - was), way = miss(a) <= miss(a + Math.PI * 2) ? a : a + Math.PI * 2;
    s.psi = damp(was, clamp(way, 0, Math.PI) * clamp(this.ready * 1.5, 0, 1), snap ? 26 : 9, dt); this.look = angleWrap(a - s.psi); this.seatPitch = Math.asin(clamp(_d.y, -1, 1));
    s.weapon = gun ? 'rifle' : 'none'; if (gun) this.setHeld('rifle', held); else this.setHeld(null); this.poseGun(held, b.level - 1.5);
    if (this.swapOf !== held) { this.swapOf = held; this.equip = 0; } s.equip = this.equip = Math.min(1, this.equip + dt / 0.38);
    s.ready = this.ready; s.sprint = s.prone = s.throwing = false; s.use = s.vault = s.climb = s.rim = null; s.knife = s.grab = s.drag = s.turn = s.land = s.touchdown = 0;
  }
  // The gun he holds, its parts where they belong: the slide or the bolt, the magazine on its way out or in. (floor: what a dropped one falls to)
  poseGun(held, floor) {
    const g = this.game, gs = this.gunState; gs.shot = this.shotWith === held ? g.time - this.lastShot : 9; gs.reload = this.reloadT > 0 && held && held.kind === 'weapon' ? clamp(1 - this.reloadT / WEAPONS[held.id].reload, 0, 1) : -1; if (!this.gun) return;
    this.gun.magState = this.magState(); this.gun.pose(gs.reload, gs.shot, gs.empty); this.gun.setSuppressed(this.suppressed);
    const drop = this.gun.takeDrop(); if (drop) g.effects.dropMag(drop, floor ?? g.physics.groundAt(drop.pos.x, drop.pos.z, this.pos.y + 1, 0.1));
  }

  // Swimming takes both hands, and his guns are away but for one he can use, under water and afloat on top of it: the pistol comes to hand by
  // itself, and as he gets out what he had before. (afloat: once he lies in the water; not in the moment his head goes under)
  get wetArms() { return !!this.under || !!this.swimming && !this.diving && this.swimK > 0.5; }
  get pistolAt() { return this.inv.findIndex((it) => it && it.id === 'pistol') + 1; }
  handsWet(dt, input) {
    const g = this.game, B = g.world.berth, N = g.world.lab, i = this.wetArms ? this.pistolAt : 0; this.task = null; this.useT = this.interactT = 0; this.coinAim = this.fragAim = false;
    const job = !!(this.under && B && B.use(this, dt, input)) || !!(N && N.use(this, dt, input)); if (!job) { g.hud.prompt(null); g.hud.progress(null); this.toBoat(input); }
    if (i && this.sel !== i) { if (this.dryGun === undefined) this.dryGun = this.sel; else g.hud.toast('Only the pistol can be used in the water', 1.8); this.select(i); } else if (i && this.dryGun === undefined) this.dryGun = i;
    this.busyWet = job && input.down('KeyE') || !!this.grip && g.time - this.grip.at < 0.1 || g.time - (this.workAt ?? -9) < 0.1;
    if (i && !this.busyWet) this.gunOnly(dt, input);
    else { this.adsT = damp(this.adsT, 0, 16, dt); this.reloadT = 0; this.fireCd = Math.max(this.fireCd, 0.25); this.bloom = 0; this.flip = null; this.pull = false; }
  }
  // drawn, in the water: only while he uses it, his arms are for swimming the rest of the time
  get wetGun() { return this.wetArms && this.sel === this.pistolAt && !this.busyWet && this.mode === 'ground' && !this.finisher && (this.adsT > 0.1 || this.reloadT > 0 || this.pull || this.ready > 0.03 || this.game.time < this.upTill); }

  // Beside a wall the edge of the picture would cut into it and show what is behind: the camera keeps this far off anything upright
  offWall(c, m = 0.23) {
    const P = this.game.physics, x0 = c.x, z0 = c.z;
    for (let k = 0; k < 3; k++) {
      let moved = false;
      for (const q of P.query(c.x - m, c.z - m, c.x + m, c.z + m)) {
        if (!q.alive || q.kind === 'vehicle' || q.shape || q.tread || (q.type !== 'box' && q.type !== 'cyl') || c.y < q.minY - 0.1 || c.y > q.maxY + 0.1) continue;
        const box = q.type === 'box', dx = c.x - (box ? clamp(c.x, q.minX, q.maxX) : q.x), dz = c.z - (box ? clamp(c.z, q.minZ, q.maxZ) : q.z), d = Math.hypot(dx, dz), to = box ? m : q.r + m;
        if (d < 1e-4 && k) { c.x = x0; c.z = z0; return; } // (no room for it there: as it was)
        if (d < 1e-4 || d >= to) continue; c.x += dx / d * (to - d); c.z += dz / d * (to - d); moved = true;
      }
      if (!moved) return;
    }
  }

  // Eye height, easing between standing, crouched and prone, and shifted by leaning.
  get eyeY() { return this.eyeCur; }
  eye(out) { return this.aboard && this.seatEye ? out.copy(this.seatEye) : out.set(this.pos.x + Math.cos(this.yaw) * this.leanOff, this.pos.y + this.eyeCur - Math.abs(this.leanOff) * 0.12, this.pos.z - Math.sin(this.yaw) * this.leanOff); }

  held() { return this.inv[this.sel - 1]; }
  // Hurt, with a dressing left, and both hands free to put it on: the INJURED tag can be held (hud.js, touch.js).
  get maxHealth() { return 100 + (this.fit('food') ? FIT.hp : 0); }
  fit(kind) { const s = this.game.supplies; return !!s && s.has(kind); } // watered, fed, rested (supplies.js)
  get hurt() { return this.alive && Math.ceil(this.health) < this.maxHealth; }
  canDress() { return this.hurt && this.dressings > 0 && this.freeHands(); }
  // A whole plate's worth of the armour shot away: a new one can go in, the same way.
  get cracked() { return this.alive && Math.ceil(this.shield) <= HEALS.shield_s.cap - HEALS.shield_s.amount; }
  canPlate() { return this.cracked && this.plates > 0 && this.freeHands(); }
  freeHands() { return this.mode === 'ground' && !this.riding && !this.swimming && !this.climb && !this.vault && !this.chute && !this.drag && !this.hostage && !this.finisher && !this.rest && !this.box.on && !this.game.recon.busy && !this.game.hud.mapOpen; }
  // where the magnifier is, for the gun models (in the hands, and in first person)
  magState() { const h = this.held(); return { on: this.magOn, flip: this.flip, spent: !!h && h.id === 'at4' && h.mag <= 0, press: this.pressing() }; }
  // the hand that fires the AT4: how far it is over to the button, and how far the button is in
  pressing() { const p = this.press; if (!p || p.held !== this.held()) return null; const t = this.game.real - p.at; return [clamp(Math.min(t / 0.22, (0.8 - t) / 0.24), 0, 1), clamp(Math.min((t - PRESS + 0.06) / 0.06, (0.5 - t) / 0.07), 0, 1)]; }
  // the flip of the magnifier, run on: it clicks into place partway through, and is done when the hand is back
  stepFlip(dt) {
    const f = this.flip; if (!f) return;
    const h = this.held();
    if (!h || h.kind !== 'weapon' || !WEAPONS[h.id].mag3 || this.reloadT > 0) { this.flip = null; return; }
    f.t += dt / FLIP_TIME;
    if (!f.clicked && f.t > 0.85) { f.clicked = true; this.game.audio.seat(); }
    if (f.t >= 1) { this.magOn = f.to; this.flip = null; }
  }
  // special forces kit: every gun carries its suppressor, always on
  get suppressed() { return true; }
  get armed() { return this.inv.some((it) => it && it.kind === 'weapon'); }

  // taken from behind while he has no idea: he can be held, and walked off out of sight
  canSeize(b) { return b.wanted || b.state !== 'combat' && Math.cos(Math.atan2(-(b.pos.x - this.pos.x), -(b.pos.z - this.pos.z)) - b.yaw) > -0.3; }

  select(i) {
    if (i === this.sel || i < 1 || i > SLOTS) return;
    this.sel = i; this.reloadT = 0; this.useT = 0;
    // Swapping costs a short equip delay rather than inheriting the previous
    // weapon's cooldown (a slow gun should not lock the rifle).
    this.fireCd = 0.28;
  }

  // Something other than a gun in hand: back to the gun last used (or the first one carried).
  // Returns true if it had to swap.
  toGun() {
    const h = this.held(); if (h && h.kind === 'weapon') return false;
    const last = this.inv[(this.lastGun || 0) - 1];
    const i = last && last.kind === 'weapon' ? this.lastGun : this.inv.findIndex((x) => x && x.kind === 'weapon') + 1;
    if (i > 0) this.select(i);
    return i > 0;
  }

  onDamaged(amount, attacker) {
    if (attacker && attacker !== this) this.firedOn = this.game.time;
    // nothing over the picture (no red, no darkening): a hit is felt in the aim, and heard
    this.game.audio.hurt(); this.game.audio.groan(amount);
    this.useT = 0; this.hurtAt = this.game.time;
    this.shakeT = Math.min(0.3, 0.12 + amount * 0.004);
    // aim punch: the hit knocks the muzzle off, through the sights too
    const k = Math.min(1, amount / 40);
    this.pitch += (0.012 + Math.random() * 0.02) * k; this.yaw += (Math.random() - 0.5) * 0.035 * k;
  }

  // A body close enough to take hold of.
  // Boots in snow: a print every stride or so while on the open ground of a snowfield (not on floors, roads of
  // packed snow or in water), left and right in turn. Guards can find the trail and follow it (soldier.js).
  leavePrints() {
    const g = this.game, W = g.world, p = this.pos;
    if (this.prX === undefined) { this.prX = p.x; this.prZ = p.z; return; }
    const lx = this.prX, lz = this.prZ, d = Math.hypot(p.x - lx, p.z - lz);
    if (d > 3) { this.prX = p.x; this.prZ = p.z; return; } // a jump, a seat, a respawn: start over
    if (d < (this.crouch ? 0.42 : 0.62)) return;
    this.prX = p.x; this.prZ = p.z;
    if (!this.alive || !this.onGround || this.riding || this.wasWet || this.climb) return;
    const gy = W.heightAt(p.x, p.z); if (Math.abs(p.y - gy) > 0.3) return;
    if ((W.biomeAt(p.x, p.z)[1] || 0) < 0.45) return;
    const yaw = Math.atan2(p.x - lx, p.z - lz), side = (this.prSide = -(this.prSide || 1)) * 0.11;
    const x = p.x + Math.cos(yaw) * side, z = p.z - Math.sin(yaw) * side;
    const e = 0.15, nx = W.heightAt(x - e, z) - W.heightAt(x + e, z), nz = W.heightAt(x, z - e) - W.heightAt(x, z + e), nl = Math.hypot(nx, 2 * e, nz);
    if (2 * e / nl < 0.74) return; // past 42 degrees it is mostly bare rock (World.terrainColor), which takes no print
    g.effects.print(x, W.heightAt(x, z), z, yaw, side > 0 ? -1 : 1, nx / nl, 2 * e / nl, nz / nl);
  }
  corpseNear() {
    if (this.prone || this.vault || this.climb || this.riding) return null;
    let best = null, bd = 1.9;
    for (const b of this.game.campaign.bodies) {
      if (b.mode !== 'dead' || (b.prisoner ? b.claimed || b.deadT < 2 : b.deadT > b.corpseTime) || Math.abs(b.pos.y - this.pos.y) > 1.2) continue;
      const d = Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z);
      if (d < bd && this.game.loot.reachable(this, b.pos, 0.4)) { bd = d; best = b; } // (not through a wall)
    }
    return best;
  }
  // Take him by the wrist. His chest and hips become two points sliding over the ground, so he
  // trails behind on his arm, swings wide round corners and comes to a stop a little after you do.
  grabBody(b) {
    const g = this.game, F = b.model.fall, up = F && F.down ? -1 : 1;
    b.yaw = b.model.root.rotation.y; b.bodyYaw = undefined; b.deadTwist = 0; if (b.fallPlan) b.fallPlan.twist = 0; // (he lies turned by his fall: from here on that is simply the way he faces)
    const hx = Math.sin(b.yaw) * up, hz = Math.cos(b.yaw) * up; // from his hips towards his head
    const C = { x: b.pos.x + hx * DRAG.back, z: b.pos.z + hz * DRAG.back }, P = { x: b.pos.x, z: b.pos.z };
    C.px = C.x; C.pz = C.z; P.px = P.x; P.pz = P.z;
    this.drag = { b, scuff: 0, C, P, hand: new THREE.Vector3(), swing: 0, speed: 0, dist: 0, yawWas: b.yaw, side: 0, slack: 0, face: Math.atan2(-hx, -hz) }; // face: his back to the man, head end first
    if (b.prisoner) { const D = b.animState.down; if (!D.slid) { D.slid = true; const H = b.model.hips, k = H.position.z * b.model.body.scale.z; b.pos.x += Math.sin(b.yaw) * k; b.pos.z += Math.cos(b.yaw) * k; for (const q of [C, P]) { q.x = q.px += Math.sin(b.yaw) * k; q.z = q.pz += Math.cos(b.yaw) * k; } H.position.z = 0; } } // (lying, he is taken to be at his feet; dragged, at his hips)
    b.dragged = true; b.deadT = Math.min(b.deadT, 2.5);
    // his rifle stays where it fell: taken off the body into the world, just as it lies
    if (b.heldObj && b.heldObj.parent) { g.scene.attach(b.heldObj); b.heldObj = null; b.gun = null; b.model.muzzle = null; }
    const d = this.drag, H = this.model.handR.getWorldPosition(d.hand); d.slack = Math.max(0, Math.hypot(C.x - H.x, C.z - H.z) - DRAG.reach); // (still out of reach: drawn in to him, not there at once)
    b.animState.hauled = { hand: d.hand, swing: 0, speed: 0, dist: 0 };
    this.crouch = this.prone = false; this.sprinting = false; this.adsT = 0; this.reloadT = 0; this.useT = 0; this.coinAim = this.fragAim = false;
    g.audio.cloth(); g.audio.gear();
  }
  dropBody() {
    const d = this.drag; this.drag = null;
    if (!d) return;
    d.b.dragged = false; d.b.animState.hauled = null;
    if (d.strap) d.strap.removeFromParent(); if (!d.b.prisoner) d.b.deadT = 1.35; // a moment more of settling: the arm let go of falls to the ground
    this.game.audio.land();
  }
  // Whether the hold is lost, and the scrape of a body over the ground.
  updateDrag(dt) {
    const g = this.game, d = this.drag, b = d.b; this.crouch = false; // (nobody hauls a man along from a squat)
    if (b.mode !== 'dead' || !this.alive || this.riding || this.climb || this.vault || this.finisher || this.prone || this.chute || this.mode !== 'ground') { this.dropBody(); return; }
    this.sprinting = false;
    d.slack = Math.max(0, d.slack - TRAIL.draw * dt);
    // boots and a body scraping over the ground: quiet, but not silent
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.4 && (d.scuff -= dt * sp) <= 0) { d.scuff = 1.6; g.campaign.noise(this.pos, 4); g.audio.drag && g.audio.drag(); }
  }
  // After the operator's own pose: the body follows the hand that holds it. Ground friction takes
  // the slide out of it, his arm hauls the chest after the hand, and the hips follow the chest at the
  // length of his back, so he swings in behind like a dead weight rather than sliding on a rail.
  haulBody(dt) {
    const g = this.game, d = this.drag, b = d.b, P = g.physics, H = this.model.handR.getWorldPosition(d.hand), reach = DRAG.reach + d.slack;
    const y = b.pos.y + 0.3, fr = Math.exp(-dt * 8);
    for (const p of [d.C, d.P]) {
      const vx = (p.x - p.px) * fr, vz = (p.z - p.pz) * fr;
      p.px = p.x; p.pz = p.z; p.x += vx; p.z += vz;
    }
    let dx = d.C.x - H.x, dz = d.C.z - H.z, l = Math.hypot(dx, dz) || 1e-4;
    if (l > reach) { d.C.x = H.x + dx / l * reach; d.C.z = H.z + dz / l * reach; }
    const wall = (p) => { // a point that would go into a wall slides along it, or stays put
      if (!P.blockedAt(p.x, p.z, y, 0.2)) return;
      if (!P.blockedAt(p.x, p.pz, y, 0.2)) p.z = p.pz; else if (!P.blockedAt(p.px, p.z, y, 0.2)) p.x = p.px; else { p.x = p.px; p.z = p.pz; }
    };
    wall(d.C);
    dx = d.C.x - H.x; dz = d.C.z - H.z; l = Math.hypot(dx, dz) || 1e-4;
    if (l > reach + 0.8) { d.C.x = H.x + dx / l * 0.3; d.C.z = H.z + dz / l * 0.3; d.C.px = d.C.x; d.C.pz = d.C.z; } // snagged: pulled round it
    // Behind him, always: walked back over, he would lie there with his legs pushed along in front. The chest is brought round to
    // the back of the hand, and the hips round the chest, quickly but never in one jump; the other way about if a wall stops them.
    const fx = -Math.sin(this.bodyYaw), fz = -Math.cos(this.bodyYaw), k = 1 - Math.exp(-TRAIL.k * dt), move = (p, x, z) => { if (P.blockedAt(x, z, y, 0.2) && !P.blockedAt(p.x, p.z, y, 0.2)) return false; p.px += x - p.x; p.pz += z - p.z; p.x = x; p.z = z; return true; };
    if (!d.slack) move(d.C, d.C.x + (H.x - fx * DRAG.reach - d.C.x) * k, d.C.z + (H.z - fz * DRAG.reach - d.C.z) * k);
    const now = Math.atan2(d.P.x - d.C.x, d.P.z - d.C.z), off = angleWrap(Math.atan2(-fx, -fz) - now), a = Math.abs(off);
    if (a < 1.5) d.side = 0; else if (!d.side) d.side = a > 2.7 ? -1 : Math.sign(off);
    const t = now + (d.side || Math.sign(off)) * Math.min(a * k, TRAIL.max * dt);
    if (!move(d.P, d.C.x + Math.sin(t) * DRAG.back, d.C.z + Math.cos(t) * DRAG.back) && d.side) d.side = -d.side;
    dx = d.P.x - d.C.x; dz = d.P.z - d.C.z; l = Math.hypot(dx, dz) || 1e-4;
    d.P.x = d.C.x + dx / l * DRAG.back; d.P.z = d.C.z + dz / l * DRAG.back;
    wall(d.P);
    dx = d.P.x - d.C.x; dz = d.P.z - d.C.z; l = Math.hypot(dx, dz) || 1e-4;
    if (l > DRAG.back + 0.5) { d.P.x = d.C.x + dx / l * DRAG.back; d.P.z = d.C.z + dz / l * DRAG.back; d.P.px = d.P.x; d.P.pz = d.P.z; }
    // the model: hips on the rear point, head towards the front one
    const sp = dt > 0 ? Math.hypot(d.P.x - b.pos.x, d.P.z - b.pos.z) / dt : 0;
    b.pos.x = d.P.x; b.pos.z = d.P.z;
    b.pos.y = P.groundAt(b.pos.x, b.pos.z, this.pos.y + 0.8, 0.2);
    const up = b.model.fall && b.model.fall.down ? -1 : 1, hx = d.C.x - d.P.x, hz = d.C.z - d.P.z;
    b.yaw = Math.atan2(up * hx, up * hz);
    // what the limbs need to flop about: how fast he is turning and going, and how far he has come
    const turn = dt > 0 ? angleWrap(b.yaw - d.yawWas) / dt : 0; d.yawWas = b.yaw;
    d.swing = damp(d.swing, clamp(turn, -4, 4), 5, dt); d.speed = damp(d.speed, Math.min(sp, 4), 6, dt); d.dist += sp * dt;
    const s = b.animState.hauled; s.swing = d.swing; s.speed = d.speed; s.dist = d.dist;
    b.deadT = 2.5; b.model.root.visible = true;
    b.updateModel(dt);
    // his arm, pulled taut, is only so long: if his shoulder has been left further behind than that (the
    // chest point is not quite his shoulder, and his limbs settle after it), he comes along the rest of the way
    b.model.root.updateMatrixWorld(true);
    const sh = b.prisoner ? b.model.torso.localToWorld(_ro.copy(COLLAR)) : b.model.sh[1].getWorldPosition(_ro), dy = Math.min(Math.abs(H.y - sh.y), 0.45), ex = Math.hypot(H.x - sh.x, H.z - sh.z) - Math.sqrt(0.5 * 0.5 - dy * dy) - d.slack;
    if (ex > 0.01) {
      const l = Math.hypot(H.x - sh.x, H.z - sh.z), mx = (H.x - sh.x) / l * ex, mz = (H.z - sh.z) / l * ex;
      for (const q of [d.C, d.P]) { q.x += mx; q.z += mz; q.px += mx; q.pz += mz; }
      b.pos.x += mx; b.pos.z += mz; b.updateModel(1e-4);
    }
    if (b.prisoner) { // his hands are tied behind him: he goes by a strap through the back of his vest
      if (!d.strap) { d.strap = new THREE.Mesh(STRAP.geo || (STRAP.geo = new THREE.BoxGeometry(0.034, 1, 0.007)), STRAP.mat || (STRAP.mat = new THREE.MeshLambertMaterial({ color: '#6f6448' }))); d.strap.castShadow = true; g.scene.add(d.strap); }
      b.model.root.updateMatrixWorld(true); const e = b.model.torso.localToWorld(_ro.copy(COLLAR)), S = d.strap; S.position.copy(e).add(H).multiplyScalar(0.5); e.sub(H); const l = e.length() || 1e-3; S.scale.y = l + 0.04; S.quaternion.setFromUnitVectors(S.up, e.divideScalar(l));
    }
    // his arm only reaches so far: the operator's own hand closes the rest of the gap, round his wrist
    const M = this.model, wr = b.model.ha[1].getWorldPosition(_t), grip = M.handR.getWorldPosition(_p).sub(M.ha[1].getWorldPosition(_d));
    M.root.updateMatrixWorld(true);
    M.body.worldToLocal(wr.sub(grip));
    M.arm(1, M.toTorso(wr), 1, -0.3, 0.6, 1); M.hand(1, null, 1);
    M.root.updateMatrixWorld(true);
  }
  // A ladder to get on: walking into the foot of one, facing it, or stepping off the top towards it.
  ladderToMount(mx, mz, moving) {
    if (this.climbCd > 0 || this.drag || this.hostage || this.prone || this.vault || !moving) return null;
    const P = this.game.physics;
    for (const l of this.game.world.ladders) {
      if (l.nx === undefined) continue;
      const ax = l.x + l.nx * LADDER.d, az = l.z + l.nz * LADDER.d;
      const dx = this.pos.x - ax, dz = this.pos.z - az, along = dx * l.nx + dz * l.nz, side = Math.abs(dx * l.nz - dz * l.nx);
      const into = -(mx * l.nx + mz * l.nz); // >0 walking towards the rungs
      // the foot: in front of it, facing it
      if (side < 0.55 && along > -0.4 && along < 0.85 && into > 0.55 && this.pos.y < l.top - 1.3 && this.pos.y > l.rung0 - 1.4) {
        const y = Math.max(this.pos.y, P.groundAt(ax, az, this.pos.y + 0.6, 0.15));
        return { l, from: 'bottom', y };
      }
      // the top: on the deck or roof behind it, walking out over the edge towards it
      const tx = this.pos.x - l.x, tz = this.pos.z - l.z, back = -(tx * l.nx + tz * l.nz), tside = Math.abs(tx * l.nz - tz * l.nx);
      if (tside < 0.6 && back > 0.15 && back < 1.3 && Math.abs(this.pos.y - l.top) < 0.5 && -into > 0.6 && this.onGround) return { l, from: 'top' };
    }
    return null;
  }
  // Get on: ease onto the rungs, from below facing them, or from the top turning round to go down.
  mountLadder(m) {
    const l = m.l, ax = l.x + l.nx * LADDER.d, az = l.z + l.nz * LADDER.d, g = this.game;
    const fromTop = m.from === 'top';
    const to = new THREE.Vector3(ax, fromTop ? l.top - 1.25 : Math.max(m.y, l.rung0 - 0.36), az);
    this.climb = { l, v: 0, ri: null, metal: l.nx !== 0, move: { from: this.pos.clone(), to, t: 0, dur: fromTop ? 0.62 : 0.24, top: fromTop } };
    this.crouch = this.prone = this.sprinting = false; this.reloadT = this.useT = 0;
    this.coinAim = this.fragAim = false; this.adsT = 0;
    this.vel.set(0, 0, 0);
    g.audio.gear(); g.audio.cloth();
  }
  // On a ladder: locked to it. W climbs, S goes down, Shift hurries, Space lets go and drops off.
  // The body moves in pulls, one rung at a time: slow while a hand reaches, quick as it hauls.
  updateClimb(dt, input, f) {
    const c = this.climb, l = c.l, g = this.game; if (!g.world.ladders.includes(l)) { this.climb = null; this.climbCd = 0.7; this.onGround = false; return; } // (blown away under him: wreckage.js)
    const ax = l.x + l.nx * LADDER.d, az = l.z + l.nz * LADDER.d, face = Math.atan2(l.nx, l.nz);
    this.vel.set(0, 0, 0); this.onGround = false; this.sprinting = false; this.crouch = this.prone = false; this.height = 1.8;
    this.bodyYaw = dampAngle(this.bodyYaw, face, c.move ? 9 : 16, dt);
    if (c.move) {
      const m = c.move; m.t = Math.min(1, m.t + dt / m.dur);
      const e = m.t * m.t * (3 - 2 * m.t);
      if (m.top) { // swing round and down over the edge: out first, then down onto the rungs
        const out = clamp(m.t / 0.55, 0, 1), down = clamp((m.t - 0.3) / 0.7, 0, 1);
        const eo = out * out * (3 - 2 * out), ed = down * down * (3 - 2 * down);
        this.pos.set(m.from.x + (m.to.x - m.from.x) * eo, m.from.y + (m.to.y - m.from.y) * ed, m.from.z + (m.to.z - m.from.z) * eo);
      } else this.pos.lerpVectors(m.from, m.to, e);
      if (m.t >= 1) { c.move = null; g.audio.rung(); }
      return;
    }
    this.pos.x = ax; this.pos.z = az;
    if (input.hit('Space')) { // let go and push off backwards
      this.climb = null; this.climbCd = 0.7;
      this.vel.set(l.nx * 2.6, 2.2, l.nz * 2.6); g.audio.cloth();
      return;
    }
    const fast = input.down('ShiftLeft') || input.down('ShiftRight');
    // sprinting down: boots off the rungs, clamped to the rails, and slide
    const slide = fast && f < -0.3; c.slide = damp(c.slide || 0, slide ? 1 : 0, slide ? 9 : 14, dt);
    const want = slide ? -LADDER.slide : f * (fast ? LADDER.fast : LADDER.speed);
    c.v = damp(c.v, want, slide ? 4 : want ? 9 : 13, dt);
    // weight: quicker as the leg drives, slower as the next hold is taken, never a stop
    const u = (this.pos.y - l.rung0) / LADDER.gap;
    this.pos.y += c.v * (1 + 0.24 * Math.cos((u - 0.62) * Math.PI * 2) * (1 - c.slide)) * dt;
    const gy = g.physics.groundAt(ax, az, this.pos.y + 0.3, 0.15);
    // a knock for every hold taken, a boot and a hand by turns
    const ri = Math.floor(u);
    if (c.ri !== null && ri !== c.ri && c.slide < 0.5) { if (ri % 3 === 0) g.audio.rung(); if (fast) g.campaign.noise(this.pos, 4); }
    if (c.slide > 0.5 && (c.scuff = (c.scuff || 0) - dt) <= 0) { c.scuff = 0.16; g.audio.cloth(); }
    c.ri = ri;
    // over the top: haul up and step onto the deck or roof
    if (this.pos.y > l.top - 1.15 && c.v > 0) {
      const tx = l.x - l.nx * 0.75, tz = l.z - l.nz * 0.75, ty = g.physics.groundAt(tx, tz, l.top + 1, 0.2);
      this.climb = null; this.climbCd = 0.5;
      this.vault = { t: 0, dur: 0.7, from: this.pos.clone(), to: new THREE.Vector3(tx, ty, tz), top: ty, over: false, dx: -l.nx * 0.2, dz: -l.nz * 0.2 };
      g.audio.gear(); g.audio.cloth();
      return;
    }
    // down at the foot: step off; where that is over the sea, into the water
    if (c.v < 0 && this.pos.y < l.rung0 - 1.45 && gy < this.pos.y - 0.4) { this.climb = null; this.climbCd = 0.9; this.vel.set(l.nx * 0.8, -0.4, l.nz * 0.8); g.audio.cloth(); return; }
    if (this.pos.y <= gy + 0.02) {
      this.pos.y = gy;
      if (c.v < 0 || f < 0) { this.climb = null; this.climbCd = 0.6; this.onGround = true; this.dip = c.slide > 0.5 ? 0.16 : 0.06; if (c.slide > 0.5) g.campaign.noise(this.pos, 7); g.audio.land(); }
    }
  }

  // a near miss: the crack of a round going past, a flinch, and the urge to get down
  nearMiss(p, miss) {
    if (this.riding && this.ride.heli) return;
    if (miss < 1.3) this.box.off(); // (somebody is shooting at it)
    const k = 1 - miss / 3.2;
    this.suppr = Math.min(1, (this.suppr || 0) + 0.12 + k * 0.3);
    this.game.audio.crack(p, k);
    if (!this.fp) this.shakeT = Math.max(this.shakeT, 0.08 + k * 0.1);
  }
  // Shooting without the sights: over his shoulder there is a small white dot in the middle of the picture (hud.js), and the round goes
  // exactly there. True whenever he could fire that way.
  get overShoulder() {
    const h = this.held(); return this.alive && this.mode === 'ground' && (!this.riding || this.aboard) && !this.chute && !this.fp && !!h && h.kind === 'weapon' && !this.box.on && !this.vault && !this.climb && !this.rest && !this.finisher && !this.drag && !this.hostage && !this.dressing && !this.fragAim
      && (this.wetArms ? h.id === 'pistol' && !this.busyWet : !(this.swimK > 0)) && !this.game.recon.drone.on && !this.game.hud.mapOpen;
  }
  currentSpread() {
    const held = this.held();
    if (!held || held.kind !== 'weapon') return 0.01;
    const def = WEAPONS[held.id];
    let base = lerp(def.spreadHip, def.spreadAds, this.adsT);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (!this.onGround) base *= 2.6;
    else if (sp > 0.6) base *= 1.6;
    if (this.prone) base *= 0.5; else if (this.crouch) base *= 0.7;
    base *= 1 + (this.suppr || 0) * 1.1; // hard to hold steady with rounds snapping past
    if (this.fit('water')) base *= FIT.spread;
    return base * (1 + this.bloom);
  }

  // The end of the map: in one instant he faces the way he came, with whatever he flies, steers or hangs from, and keeps his speed.
  // Nothing is struck and nobody is hurt. (Done before anything moves, so the whole picture turns together.)
  turnBack() {
    if (!this.alive || this.chute === 'lift') return;
    const b = this.riding ? this.ride : null, o = b || this, p = o.pos, v = o.vel;
    if (!(Math.abs(p.x) > LIMIT && p.x * v.x > 0 || Math.abs(p.z) > LIMIT && p.z * v.z > 0)) return;
    p.x = clamp(p.x, 1 - LIMIT, LIMIT - 1); p.z = clamp(p.z, 1 - LIMIT, LIMIT - 1); v.x *= -1; v.z *= -1;
    if (b) { b.yaw += Math.PI; this.pos.copy(p); this.vel.copy(v); }
    this.yaw += Math.PI; this.bodyYaw += Math.PI; if (this.chute) this.chuteYaw += Math.PI; this.lag.x *= -1; this.lag.z *= -1;
    this.game.hud.toast('Edge of the map', 2);
  }

  update(dt, input) {
    const g = this.game; this.turnBack();
    // night vision first: L works on foot, on the bike and through the drone's camera alike
    this.updateNods(dt);
    if (input.hit('KeyL')) this.toggleNods(); // flip down onto night vision, a button for thermal, flip up for bare eyes
    input = g.recon.update(dt, input, this);
    // resting at a bivouac: sat down, hands off everything, until it is done or someone opens fire
    if (this.rest) {
      const r = this.rest; r.t += dt; input = REST_INPUT; g.hud.prompt(null);
      if (!this.alive || g.time - Math.max(this.attackedAt, this.hurtAt) < 0.3) { this.rest = null; g.hud.unblack(0.3); if (this.alive) g.hud.toast('Rest interrupted', 2); }
      else if (r.t >= r.dur) { this.rest = null; this.endRest(r); g.hud.unblack(REST.back); }
      else if (!r.sat) { // over to the log first
        const S = r.seat, dx = S.x - this.pos.x, dz = S.z - this.pos.z, near = (a) => this.yaw + Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw)); r.t = 0; r.walk += dt;
        if (Math.hypot(dx, dz) > 0.45 && r.walk < 2.5) { const to = near(Math.atan2(-dx, -dz)); if (Math.abs(to - this.yaw) < 0.7) input = TO_SEAT; this.yaw = damp(this.yaw, to, 10, dt); }
        else { r.sat = true; r.from = { x: this.pos.x, z: this.pos.z, yaw: this.yaw }; r.yaw = near(S.yaw); }
      }
      else { const k = clamp((r.t - REST.orbit) / REST.fade, 0, 1); g.hud.blackout(k * k * (3 - 2 * k));
        if (r.from) { const u = clamp(r.t / 0.5, 0, 1), q = u * u * (3 - 2 * u); this.pos.x = lerp(r.from.x, r.seat.x, q); this.pos.z = lerp(r.from.z, r.seat.z, q); this.yaw = lerp(r.from.yaw, r.yaw, q); this.vel.x = this.vel.z = 0; } } // round to the fire and down onto it
    }
    if (!this.alive || this.riding) endSwim(this);
    if (!this.alive && this.box.on) this.box.off(); else if (this.alive && !this.rest && !g.hud.mapOpen) this.box.steer(input);
    if (!this.alive) { this.letGo(); g.wire.stop(this); if (this.drag) this.dropBody(); this.finisher = null; this.climb = null; this.animState.climb = null; this.animState.grab = 0; this.prone = this.animState.prone = false; this.vault = null; this.model.body.rotation.x = this.model.body.rotation.z = 0; if (this.riding) this.dismount(); this.fallDead(dt); this.updateModel(dt); this.updateCanopy(dt); this.box.update(dt); this.updateCamera(dt); return; }

    // the tactical map open: the mouse moves the map instead of the view
    if (this.game.hud.mapOpen) { this.game.hud.map.steer(input); input.dx = input.dy = 0; input.mouse.l = input.mouse.r = false; input.mPressed.l = input.mPressed.r = false; }
    const heldLook = this.held();
    // Scoped weapons zoom the view, so slow the mouse by the same factor to keep
    // tracking natural instead of twitchy through the optic.
    const lookDef = heldLook && heldLook.kind === 'weapon' ? WEAPONS[heldLook.id] : null;
    const pipMag = lookDef ? (lookDef.pip || (lookDef.mag3 && this.magOn ? 2 : 0)) : 0; // looking through a magnifying eyepiece
    const zoom = lookDef && lookDef.scoped && !lookDef.pip ? (lookDef.adsFov || 55) / 78 * 0.65 : lookDef && lookDef.pip ? 1.1 / lookDef.pip : pipMag ? 1.1 / Math.sqrt(pipMag) : 1; // (a magnified scope: slowed by its full power, so a pixel of finger is a few cm at 100 m, not a man's width) // ADS FOV scales with the base FOV, so the zoom ratio is fixed
    const sens = 0.0022 * lerp(1, this.adsSens * zoom, this.adsT) * this.sens;
    let turnYaw = -input.dx * sens, turnPitch = -input.dy * sens;
    // touch screens and controllers: the aim assist (see aimassist.js)
    if (g.aimAssist) [turnYaw, turnPitch] = g.aimAssist.apply(this, dt, turnYaw, turnPitch, fingers() ? g.touch.lookHeld() : g.pad.looking);
    [turnYaw, turnPitch] = g.reflex.look(this, dt, turnYaw, turnPitch);
    this.yaw += turnYaw;
    this.pitch = clamp(this.pitch + turnPitch, -1.45, 1.4);
    // pulling down against recoil uses up the pending recovery, so it never over-corrects
    if (input.dy > 0) this.recoilPitch = Math.max(0, this.recoilPitch - input.dy * sens);
    if (this.recoilPitch > 0 && g.real - this.shotAt > 0.22) { // only once the trigger is released (automatics fire faster than this)
      const r = Math.min(this.recoilPitch, dt * (0.35 + this.recoilPitch * 6));
      this.pitch -= r; this.recoilPitch -= r;
    }

    if (input.hit('KeyM')) g.hud.toggleMap();
    // leaning round corners while aiming; otherwise Q swaps shoulders
    const aiming = this.adsT > 0.4 && this.mode === 'ground' && !this.vault;
    if (input.hit('KeyQ') && !aiming && this.mode === 'ground') this.side *= -1;
    this.leanWant = aiming && !this.prone && !this.riding && !this.swimming ? (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ') ? 1 : 0) : 0;
    this.lean = damp(this.lean, this.leanWant, 11, dt);
    let off = this.lean * 0.45;
    if (Math.abs(off) > 0.02) { // not through walls
      const s = Math.sign(off), hit = g.physics.raycast(_o.set(this.pos.x, this.pos.y + this.eyeCur, this.pos.z), _d.set(Math.cos(this.yaw) * s, 0, -Math.sin(this.yaw) * s), Math.abs(off) + 0.2, null, false);
      if (hit) off = s * Math.max(0, hit.t - 0.2);
    }
    this.leanOff = off;
    this.sideCur = damp(this.sideCur, this.side, 9, dt);
    { const e = afloat(this); this.eyeCur = damp(this.eyeCur, lerp(this.prone ? 0.45 : this.crouch ? 1.25 : 1.65, this.under ? 0.7 : 1.05, e), e > 0 ? 22 : 9, dt); } // (afloat his eye is as high over the water as it was wading)

    this.bikeCd = Math.max(0, this.bikeCd - dt);
    if (this.riding || g.recon.drone.on) this.coinAim = this.fragAim = false;
    if (!this.chute) this.sky = this.skyView = null;
    if (this.chute !== 'open') this.updateCanopy(dt); // (open, it is hung over him once he has moved: below)
    this.suppr = Math.max(0, (this.suppr || 0) - dt * (g.time - this.attackedAt < 1 ? 0.15 : 0.45));
    // dazed by a blast: the view swims and blurs, clearing over a few seconds
    if (this.dazeT > 0 || this.dazeShown) {
      this.dazeT = Math.max(0, (this.dazeT || 0) - dt);
      const b = Math.min(4, this.dazeT * 1.2); g.post.daze(b > 0.05 ? b : 0);
      this.dazeShown = b > 0.05;
      if (b > 0.05) { this.yaw += Math.sin(g.time * 1.7) * dt * 0.06 * b; this.pitch += Math.sin(g.time * 1.3 + 1) * dt * 0.04 * b; }
    }
    if (!this.under && !this.swimming && this.dryGun !== undefined) { if (this.sel === this.pistolAt) this.select(this.dryGun); this.dryGun = undefined; } // (out of the water, or into a boat: back to the gun he had)
    if (this.riding) { this.box.update(dt); this.updateRiding(dt, input); return; }

    if (this.finisher) { if (this.finisher.arrest) { this.adsT = damp(this.adsT, 0, 16, dt); this.finisher.update(dt, input); } else this.updateFinisher(dt); }
    const free = this.mode === 'ground' && !this.finisher;
    // ---- inventory / mode selection ----
    if (free) {
      if (input.hit('KeyB')) this.summonBike();
      if (input.hit('KeyO')) this.game.spawnBoat(); // an assault boat, on the nearest water
      if (input.hit('KeyP') && !this.riding) this.game.spawnCar(); // an armoured 4x4
      if (input.hit('KeyH') && !this.riding) this.game.spawnHeli(); // a helicopter of your own, set down beside you
      SLOT_KEYS.forEach((k, i) => { if (input.hit(k)) this.select(i + 1); });
      if (input.wheel) this.select((this.sel - 1 + (input.wheel > 0 ? 1 : -1) + SLOTS) % SLOTS + 1);
    }
    { const h = this.held(); if (h && h.kind === 'weapon') this.lastGun = this.sel; } // the gun to go back to

    // ---- movement ---- (at the world's pace: reflex.js. What he does with his eyes and his gun is at his own)
    const own = dt; dt *= g.reflex.k;
    const f = axis(input, 'KeyW', 'KeyS'), s = axis(input, 'KeyD', 'KeyA'); this.gait = Math.min(1, Math.hypot(f, s)); // (gait: how far a stick is pushed; a key is all the way)
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let mx = fx * f + rx * s, mz = fz * f + rz * s;
    const ml = Math.hypot(mx, mz);
    if (ml > 0) { mx /= ml; mz /= ml; }

    if (free && this.chute) this.updateChute(dt, input);
    else if (free) {
      if (!this.climb) this.updateStance(dt, input, f > 0 && ml > 0, ml > 0);
      const inWater = g.world.inWater(this.pos.x, this.pos.z, this.pos.y);
      const lad = this.climb || this.box.on ? null : !this.vault && this.ladderToMount(mx, mz, f > 0 && ml > 0);
      if (lad) this.mountLadder(lad);
      if (this.climb || this.vault) endSwim(this);
      if (this.climb) this.updateClimb(dt, input, f);
      else if (this.vault) this.updateVault(dt);
      else if (checkSwim(this, g.world, g.physics)) this.swim(dt, input, mx, mz, ml > 0, f, fx, fz);
      else {
        if (inWater && this.crouch) { // no lying or crouching with his head under
          const d = g.world.waterLevel(this.pos.x, this.pos.z, this.pos.y) - this.pos.y; if (d > 0.35) this.prone = false; if (d > 0.7) this.crouch = false;
        }
        this.steer(dt, mx, mz, ml > 0, f, inWater);
        this.vel.y -= GRAV * dt;
        if (input.hit('Space') && !(this.touchT > 0) && !this.box.on) {
          const climb = ml > 0 ? this.tryVault(mx, mz) : this.tryVault(fx, fz);
          if (climb) { /* on our way up */ }
          else if (this.prone) { this.prone = false; this.crouch = true; g.audio.cloth(); } // up one step at a time: lying, crouched, standing
          else if (this.crouch && !inWater) this.crouch = false;
          else if (this.drag) this.dropBody();
          else if (this.hostage) { /* not with a man in his arms */ }
          else if (this.onGround) {
            this.vel.y = inWater ? JUMP * 0.7 : JUMP;
            g.audio.jump();
          }
        }
        this.height = this.prone ? 0.8 : this.crouch ? 1.3 : 1.8;
        const vyBefore = this.vel.y, wasG = this.onGround, yBefore = this.pos.y;
        g.physics.moveCharacter(this, dt); if (this.onGround && wasG) { const up = this.pos.y - yBefore; if (Math.abs(up) > 0.05 + Math.hypot(this.vel.x, this.vel.z) * dt && Math.abs(up) < 0.6) this.hop = clamp((this.hop || 0) - up, -0.6, 0.6); } // up or down a step: the view follows in its own time
        if (this.prone && this.model.flatK > 0.5) clearFlat(this, dt, g.physics);
        if (this.onGround && !wasG) {
          if (vyBefore < -15) this.takeRaw(Math.round((-vyBefore - 15) * 7), 'fall');
          if (vyBefore < -8) g.campaign.noise(this.pos, 10);
          if (vyBefore < -5) { g.audio.land(); this.landT = Math.min(0.45, -vyBefore * 0.03); this.dip = Math.min(0.28, -vyBefore * 0.02); }
        }
      }
      // water: a splash going in (louder the faster), then wading steps and strokes, all of which carry a little
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (inWater !== !!this.wasWet) {
        this.wasWet = inWater;
        const sp = Math.hypot(hs, Math.abs(this.vel.y));
        if (inWater && sp > 1.2) {
          const at = _wp.set(this.pos.x, g.world.waterLevel(this.pos.x, this.pos.z, this.pos.y), this.pos.z);
          g.audio.splash(at, clamp(sp / 7, 0.25, 1)); if (g.effects) g.effects.wallow(at, clamp((Math.abs(this.vel.y) - 1) / 7, 0, 1)); g.campaign.noise(at, sp > 6 ? 18 : 9);
        }
      }
      if (this.swimK > 0) this.stepT = 0.8; // (strokes make their own sound: swim)
      else if (inWater && hs > 0.8 && !this.crouch) {
        this.stepT -= dt * hs;
        if (this.stepT <= 0) { this.stepT = this.sprinting ? 2.4 : 1.9; g.audio.wade(null); g.campaign.noise(this.pos, this.sprinting ? 8 : 4); }
      } else
      // footsteps, with kit rattling at a run
      if (this.onGround && hs > 1 && !this.crouch) {
        this.stepT -= dt * hs;
        if (this.stepT <= 0) {
          this.stepT = this.sprinting ? 2.1 : 1.6; g.audio.step(null); if (this.sprinting && (this.stepN = !this.stepN)) g.audio.gear();
          // footfalls carry: a sprint can be heard round a corner, a careful jog only close by
          if (hs > 2.5) g.campaign.noise(this.pos, this.hostage ? 3 : this.sprinting ? 13 : 5.5);
        }
      }
    }

    this.leavePrints();
    this.climbCd = Math.max(0, (this.climbCd || 0) - dt);
    if (this.drag) this.updateDrag(dt);
    if (this.hostage) this.updateHostage(dt);
    dt = own;
    const lc = this.climb;
    this.animState.climb = lc && free ? { base: lc.l.rung0 - this.pos.y, gap: LADDER.gap, d: LADDER.d, move: lc.move ? lc.move.t : 1, v: lc.v, slide: lc.slide || 0 } : null;
    const wet = this.swimK > (this.swimming ? 0.12 : 0.3); // both hands are for swimming: the gun is away, and comes out again as he stands up
    if (wet && free) this.handsWet(dt, input);
    else if (free && !this.finisher && !this.chute && !this.climb && !this.rest) this.handleActions(dt, input);
    else if (!this.chute) { g.hud.prompt(null); g.hud.progress(null); }
    // sat down for the rest: down a moment after it starts, and back on his feet while the screen is black
    this.stepFlip(dt);
    if (this.rest) this.task = this.rest.t > 0.05 && this.rest.t < REST.orbit + REST.fade ? { kind: 'rest', seat: !!this.rest.seat, t: this.rest.t / this.rest.dur, time: this.rest.t } : null;

    const cuff = this.finisher && this.finisher.arrest ? this.finisher : null, drawn = cuff && cuff.gunOut && cuff.gun; this.animState.arrest = cuff && !drawn ? cuff.op : null;
    this.animState.grab = this.finisher && !cuff ? this.finisher.t / TAKEDOWN : 0;
    this.animState.weapon = drawn ? 'rifle' : this.finisher ? 'none' : (this.held() ? (this.held().kind === 'weapon' ? 'rifle' : 'item') : 'none');
    const held = this.held();
    const away = wet && !this.wetGun;
    const task = this.mode === 'ground' && !this.finisher ? (this.task || g.recon.use) : null;
    if (task) this.animState.weapon = 'none';
    if (this.jump) { if (this.chute !== 'lift') this.jump.step(dt); if (!this.chute || this.jump.done) this.endJump(); } this.animState.jump = this.jump || null;
    this.animState.chute = this.chute === 'lift' ? null : this.chute;
    if (this.climb || this.drag || away || this.box.on || this.game.time < (this.wetT || 0)) this.animState.weapon = 'none'; this.animState.boxed = this.box.on;
    const hs = this.hostage; if (hs) this.animState.weapon = 'rifle';
    this.animState.choke = hs ? { ko: hs.ko < 0 ? 0 : clamp(hs.ko / HOLD.ko, 0, 1) } : null;
    this.animState.drag = this.drag ? 1 : 0;
    if (drawn) this.setHeld('rifle', drawn);
    else if (this.mode !== 'ground' || this.finisher || task || this.chute || this.climb || this.drag || away || this.box.on || this.game.time < (this.wetT || 0)) this.setHeld(null);
    else if (hs) { const gun = this.inv.find((it) => it && it.id === 'pistol'); if (gun) this.setHeld('rifle', gun); else this.setHeld(null); this.equip = 0; }
    else if (held && held.kind === 'weapon') this.setHeld('rifle', held);
    else if (held) this.setHeld('item', held);
    else this.setHeld(null);
    // nothing hangs on his back but the pack: the hotbar is a bottomless kit, and a gun shows only in his hands
    // healing: the animation brings its own props, so the held one is put away meanwhile
    const using = this.mode === 'ground' && this.useT > 0 && !task ? (this.dressing ? HEALS[this.dressing] : null) : null;
    if (using) this.animState.weapon = 'item';
    if (!using) this.dressLeg = null; else if (using.type === 'hp') { // his left arm or his left leg, now the one, now the other; the leg only while he stays where he is
      const still = Math.hypot(this.vel.x, this.vel.z) < 0.5 && !this.riding && !this.aboard; if (this.dressLeg === null) { this.dressLeg = still && (this.legLast === undefined ? Math.random() < 0.5 : Math.random() < (this.legLast ? 0.25 : 0.75)); this.legLast = this.dressLeg; } else if (!still) this.dressLeg = false;
    }
    this.animState.use = task ? { ...task, task: true } : using ? { kind: using.type === 'hp' ? 'wrap' : 'plate', leg: !!this.dressLeg, go: Math.hypot(this.vel.x, this.vel.z) > 0.5, t: this.useT / using.time, time: this.useT, big: false } : null;
    if (this.heldObj) this.heldObj.visible = !using;
    this.poseGun(drawn || held);
    if (!this.finisher && !this.climb) this.turnBody(dt);
    this.animState.gunUp = !this.under && this.wetGun; this.animState.ready = this.ready; this.animState.sprint = this.sprinting; this.animState.prone = this.prone; this.animState.knife = this.knifeT / 0.45;
    this.animState.turn = this.turnRate; this.animState.land = this.dip; this.animState.touchdown = this.touchT || 0; this.animState.vault = this.vault; this.animState.throwing = this.coinAim || this.fragAim;
    { const W = g.world, d = W.inWater(this.pos.x, this.pos.z, this.pos.y) && free && !this.under ? W.waterLevel(this.pos.x, this.pos.z, this.pos.y) - this.pos.y : 0, v = Math.min(1, Math.hypot(this.vel.x, this.vel.z)); // the water round him (world.js)
      W.wake.set(this.pos.x, this.pos.z, this.bodyYaw, d > 0 ? Math.min(1, d * 2.5) * (0.45 + 0.55 * v) + (this.swimK > 0.5 ? 1 - 0.45 * (1 - v) : 0) : 0); }
    if (away) this.equip = 0; if (wet) { if (!this.wasAfloat) { g.audio.gear(); g.audio.cloth(); } } else if (this.wasAfloat) g.audio.gear(); this.wasAfloat = wet;
    if (this.swapOf !== held) { this.swapOf = held; this.equip = 0; }
    this.animState.equip = this.equip = Math.min(1, this.equip + dt / 0.38);
    this.look = cuff ? 0 : angleWrap(this.yaw - this.bodyYaw); this.animState.rim = this.grip && g.time - this.grip.at < 0.1 ? this.grip : null; this.animState.work = damp(this.animState.work || 0, this.under && g.time - (this.workAt ?? -9) < 0.1 ? 1 : 0, 5, dt); // (his hands on a hull: berth.js)
    this.animState.toggles = this.toggles; this.updateModel(dt); if (this.jump) this.jump.gear(this.model, g.scene);
    this.box.update(dt);
    if (this.chute === 'open') this.updateCanopy(dt);
    if (this.drag) this.haulBody(dt);
    if (this.hostage) this.holdMan(dt);
    this.updateCamera(dt);
  }

  // Crouch, prone and sprint. (He never tires: he runs, swims and climbs flat out for as long as he likes.)
  // Any way he likes: he turns and runs there. Only while he has to face the view (aiming, throwing, the knife) is it ahead or not at all.
  get squared() { return this.adsT > 0.15 || this.knifeT > 0 || this.coinAim || this.fragAim || this.game.time < this.upTill - 1.5; }
  updateStance(dt, input, forward, moving) {
    const g = this.game;
    if (this.box.on) { this.crouch = true; this.prone = this.wasFlat = this.sprinting = this.away = false; this.landT = Math.max(0, this.landT - dt); this.knifeT = 0; return; } // (squatting under his crate)
    const busy = this.adsT > 0.3 || this.useT > 0 || this.vault || g.time - this.lastShot < 0.3;
    // down out of a run: he stays down until the sprint is let go of and asked for again
    if (!input.down('ShiftLeft') || !moving || !(this.crouch || this.prone)) this.noRun = false;
    let sprint = input.down('ShiftLeft') && moving && (forward || !this.squared) && !this.drag && !this.noRun && !busy && this.landT <= 0;
    if (this.wasFlat) { // down again when the job is done, unless he has other ideas
      if (input.hit('KeyC') || input.hit('KeyX') || input.hit('ControlLeft') || input.hit('Space') || sprint || !this.crouch || this.prone) this.wasFlat = false;
      else if (g.time - this.kneltAt > 0.35 && this.onGround) { this.wasFlat = false; this.prone = this.crouch = true; g.audio.cloth(); }
    }
    if (input.hit('KeyC') || input.hit('ControlLeft')) {
      if (this.prone) { this.prone = false; this.crouch = true; } else this.crouch = !this.crouch;
      if (this.crouch && sprint) { this.noRun = true; sprint = false; }
    }
    if (input.hit('KeyX') && this.onGround && !this.vault && !(this.touchT > 0)) {
      this.prone = !this.prone; this.crouch = this.prone;
      if (this.prone && sprint) { this.noRun = true; sprint = false; }
      g.audio.cloth(); if (this.prone) g.audio.land();
    }
    if (sprint && (this.crouch || this.prone)) this.crouch = this.prone = false;
    this.sprinting = sprint; this.away = sprint && !forward; if (this.away) this.upTill = -9; // (his back to the view: the rifle comes down)
    this.landT = Math.max(0, this.landT - dt); this.knifeT = Math.max(0, this.knifeT - dt); this.touchT = Math.max(0, (this.touchT || 0) - dt);
    if (this.tipBack) { const w = this.tipBack; this.tipBack = Math.abs(w) < 0.002 ? 0 : damp(w, 0, 7, dt); this.pitch -= w - this.tipBack; } if (this.tipLand) this.tipLand = Math.abs(this.tipLand) < 0.002 ? 0 : damp(this.tipLand, 0, 11, dt);
  }

  // In the water over his waist.
  swim(dt, input, mx, mz, moving, f, fx, fz) {
    const g = this.game; this.crouch = this.prone = this.wasFlat = false; if (this.drag) this.dropBody(); this.landT = 0;
    if (input.hit('KeyC') || input.hit('ControlLeft')) this.diveAt = g.time;
    if (g.time - (this.diveAt ?? -9) < 0.8) { // (asked for while he is still lying down into the water: as soon as he can)
      if (canDive(this)) { this.diveAt = -9; startDive(this); if (!this.dived) { this.dived = true; g.hud.toast(fingers() ? 'Swim where you look · ▼ down · ▲ up' : 'Swim where you look · C down · Space up', 4); } }
      else if (this.diving) this.diveAt = -9;
      else if (this.swimK > 0.5) { this.diveAt = -9; g.hud.toast('Too shallow to dive', 1.5); }
    }
    const hard = this.sprinting && moving;
    if (this.diving) { // wherever the view points, forward; sideways and back from that
      const cp = Math.cos(this.pitch), s = axis(input, 'KeyD', 'KeyA'); _wp.set(fx * cp * f - fz * s, Math.sin(this.pitch) * f, fz * cp * f + fx * s); if (moving) _wp.normalize();
      const k = moveDive(this, dt, g.world, g.physics, _wp, hard, input.down('KeyC') || input.down('ControlLeft'), input.down('Space'));
      if (k === 'up' || k === 'down') { _wp.set(this.pos.x, this.level, this.pos.z); g.audio.splash(_wp, 0.4); g.effects.wallow(_wp, 0.3); g.campaign.noise(this.pos, 5); }
      else if (k) g.audio.wade(null);
      return;
    }
    this.steer(dt, mx, mz, moving, f, true);
    if (input.hit('Space') && (moving ? this.tryVault(mx, mz) : this.tryVault(fx, fz))) { endSwim(this); return; } // up out of it onto a rock or a jetty
    const up = this.wetGun, k = moveSwim(this, dt, g.world, g.physics, moving && !up, hard && !up); // (the gun up: upright, treading water, and only his legs to get him along)
    if (k) { g.audio.wade(null); g.campaign.noise(this.pos, k === 'kick' ? (hard ? 7 : 2.5) : 1.5); }
  }

  // Swimming beside a boat: in over the side.
  toBoat(input) {
    const g = this.game, b = this.under || this.riding ? null : g.campaign.nearestVehicle(this.pos); if (!b || !b.boat) return;
    g.hud.prompt(`<b>E</b> Climb into the ${b.name.toLowerCase()}`); if (input.hit('KeyE')) this.mount(b);
  }

  // Push the velocity towards where the player wants to go, no faster than legs allow.
  steer(dt, mx, mz, moving, f, inWater) {
    const held = this.held(), ads = held && ADS_SPEED[held.id] || SPEED.ads;
    let speed = this.prone ? SPEED.prone : this.adsT > 0.5 ? (this.crouch ? Math.min(SPEED.crouch, ads * 0.7) : ads) : this.crouch ? SPEED.crouch : this.sprinting ? SPEED.sprint : SPEED.jog;
    if (this.gait < 0.97 && !this.sprinting) speed *= lerp(0.3, 1, this.gait / 0.97); // a stick pushed only part of the way: he walks slowly, and under 2.5 m/s nobody hears it
    if (this.useT > 0) speed = Math.min(speed, SPEED.heal);
    if (this.box.on) speed = BOX.speed;
    if (this.drag) speed = Math.min(speed, DRAG.walk); // hauling a dead weight
    if (this.hostage) speed = this.hostage.t < HOLD.seize || this.hostage.ko >= 0 ? 0 : Math.min(speed, HOLD.walk);
    if (this.task) speed = this.task.kind === 'plant' || this.task.kind === 'tag' || this.task.kind === 'case' || this.task.kind === 'fence' || this.task.kind === 'drink' || this.task.kind === 'eat' ? 0 : Math.min(speed, SPEED.heal);
    if (f < 0 && !this.sprinting) speed *= 0.8;
    if (this.swimK > 0) speed = lerp(SPEED.jog * 0.5, (this.sprinting ? SWIM.hard : SWIM.easy) * surge(this.stroke), this.swimK); if (this.swimming && !this.under && this.wetGun) speed = Math.min(speed, 1.1);
    else if (inWater) speed *= lerp(0.85, 0.48, clamp((this.game.world.waterLevel(this.pos.x, this.pos.z, this.pos.y) - this.pos.y) / 1.1, 0, 1)); // the deeper, the heavier going
    if (this.landT > 0) speed *= 0.45;
    if (this.touchT > 0) speed = 0; // still taking the parachute landing
    if (moving && this.onGround) { // hills are work
      const W = this.game.world, y = this.pos.y, rise = W.floorAt(this.pos.x + mx, this.pos.z + mz, y) - W.floorAt(this.pos.x, this.pos.z, y); // (of what he walks on: not of the ground under a quay, or under the bunker's roof)
      speed *= clamp(1 - rise * 0.35, 0.62, 1.06);
      // a steep slope, up or down, he takes slowly, the steeper the slower: down to a scramble (not a crater's, and not a drop: that is no slope)
      const P = this.game.physics, at = (d) => P.groundAt(this.pos.x + mx * d, this.pos.z + mz * d, y + 0.3, 0.05), y0 = at(0), a = at(0.4) - y0, b = at(0.8) - y0;
      if (Math.abs(b - 2 * a) < 0.4 && !W.cratered(this.pos.x, this.pos.z)) speed *= lerp(1, b > 0 ? 0.3 : 0.4, smoothstep(0.85, 1.4, Math.abs(b) / 0.8));
    }
    const dx = (moving ? mx * speed : 0) - this.vel.x, dz = (moving ? mz * speed : 0) - this.vel.z, d = Math.hypot(dx, dz);
    if (d < 1e-4) return;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const a = this.swimK > 0.4 ? SWIM.push : !this.onGround ? (inWater ? 9 : ACCEL.air) : !moving ? ACCEL.stop : this.sprinting && hs > SPEED.jog - 0.5 && d < 4 ? ACCEL.sprint : ACCEL.start;
    const k = Math.min(1, (a * dt) / d);
    this.vel.x += dx * k; this.vel.z += dz * k;
  }

  // Scramble over, or up onto, whatever is in front: up to a little above head height.
  tryVault(dx, dz) {
    if (this.vault || this.prone || this.hostage) return false;
    const P = this.game.physics, p = this.pos;
    for (const d of this.swimK > 0 ? [0.6, 0.85, 1.1, 1.35] : [0.6, 0.85, 1.1]) { // (afloat, his reach keeps him further off it)
      const x = p.x + dx * d, z = p.z + dz * d, top = P.groundAt(x, z, p.y + 2.3, 0.12), rise = top - p.y;
      if (rise < 0.6 || rise > 2.3) continue;
      if (this.game.mines && !this.game.mines.clear(x, z, 1.2)) return false; // nobody climbs onto a sea mine
      if (top - this.game.world.heightAt(x, z) < 0.3) continue; // just a steep slope
      if (P.blockedAt(x, z, top, 0.3) || P.raycast(_o.set(p.x, p.y + 1, p.z), UP, rise + 0.9, null, false)) return false;
      let to = new THREE.Vector3(p.x + dx * (d + 0.15), top, p.z + dz * (d + 0.15)), over = false;
      if (rise < 1.35) { // low and thin: straight over the top
        const ox = p.x + dx * (d + 1), oz = p.z + dz * (d + 1), og = P.groundAt(ox, oz, top, 0.12);
        if (top - og > 0.45 && top - og < 2.6 && !P.blockedAt(ox, oz, og, 0.38)) { to = new THREE.Vector3(ox, og, oz); over = true; }
      }
      this.vault = { t: 0, dur: over ? 0.6 : 0.3 + rise * 0.27, from: p.clone(), to, top, over, dx, dz, edge: d - 0.12 }; // edge: how far ahead its near face is
      this.crouch = false; this.reloadT = 0; this.useT = 0;
      this.vel.set(0, 0, 0);
      this.game.audio.gear(); this.game.audio.cloth();
      return true;
    }
    return false;
  }
  updateVault(dt) {
    const v = this.vault, ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
    v.t += dt / v.dur;
    const up = ease(v.t / (v.over ? 0.42 : 0.65)), along = v.over ? ease(v.t) : ease((v.t - 0.35) / 0.65);
    this.pos.x = v.from.x + (v.to.x - v.from.x) * along; this.pos.z = v.from.z + (v.to.z - v.from.z) * along;
    this.pos.y = v.from.y + (v.top - v.from.y) * up;
    if (v.over) this.pos.y += (v.to.y - v.top) * ease((v.t - 0.6) / 0.4);
    this.vel.set(0, 0, 0); this.onGround = false; this.fireCd = Math.max(this.fireCd, 0.2);
    if (v.t >= 1) {
      this.vault = null; this.onGround = true; this.dip = 0.1;
      this.vel.set(v.dx * 2.5, 0, v.dz * 2.5);
      if (!v.hush) this.game.audio.land();
    }
  }

  // Work for both hands in front of the chest (a plate, a dressing, a phone, a padlock) cannot be done lying on it: up on a knee
  // for as long as it takes, then flat again. True once he is up.
  kneelFor() {
    if (this.prone) { this.prone = false; this.crouch = true; this.wasFlat = true; this.game.audio.cloth(); }
    this.kneltAt = this.game.time; return !(this.model.proneT > 0.12);
  }
  // Which way the body faces: along its path when running, at the target when fighting.
  turnBody(dt) {
    const g = this.game, held = this.held();
    const snap = this.animState.snap = g.time < this.upTill && !this.fp; // the trigger pulled over the shoulder: the rifle and the man snap round, all but at once
    const away = this.away && this.sprinting, fighting = this.adsT > 0.15 || (g.time - this.lastShot < 1.2 && !away) || g.time < this.upTill || this.knifeT > 0 || this.coinAim || this.fragAim;
    const gun = held && held.kind === 'weapon';
    this.ready = damp(this.ready, fighting && !(this.swimK > 0.3 && !this.wetArms) || (this.reloadT > 0 && gun) ? 1 : 0, snap ? 60 : 10, dt);
    const was = this.bodyYaw, hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.mode !== 'ground') { this.bodyYaw = this.yaw; return; }
    // on foot: nothing of a seat or a saddle is left on him, however he got off (a wreck, a bail-out, dying)
    if (!this.riding) { this.animState.seat = null; this.animState.riding = false; this.model.body.rotation.x = (this.tilt || 0) + (this.tipLand || 0); this.model.body.rotation.y = 0; }
    if (this.chute === 'rope') { this.bodyYaw = this.jump ? this.jump.yaw : was; this.bank = 0; this.model.body.rotation.x = this.model.body.rotation.z = 0; return; }
    if (this.chute === 'lift') { this.animState.riding = true; this.animState.seat = 'bench'; this.bodyYaw = this.ship.out; this.bank = 0; this.model.body.rotation.x = this.model.body.rotation.z = 0; return; }
    if (this.chute) {
      const J = this.jump; this.bodyYaw = this.chute === 'open' ? dampAngle(was, this.chuteYaw, J ? 9 : 60, dt) : J && J.turn !== null ? J.turn + angleWrap(this.yaw - J.turn) * round(J.t) : dampAngle(was, this.yaw, 5, dt);
      this.bank = this.chute === 'open' ? this.chuteBank : damp(this.bank, 0, 5, dt); this.model.body.rotation.z = this.bank; if (this.chute === 'open') this.model.body.rotation.x = this.chutePitch; return; // (he hangs from it: as far over as it is)
    }
    if (this.drag) { // his back to the man he pulls, whichever way the view points
      const d = this.drag; if (hs > 0.6) d.face = Math.atan2(-this.vel.x, -this.vel.z); this.bodyYaw = dampAngle(was, d.face, 9, dt);
    } else if (fighting || ((this.reloadT > 0 || this.useT > 0 || this.lean) && !away)) this.bodyYaw = dampAngle(was, this.yaw, snap ? 60 : 18, dt);
    else if (this.hostage) this.bodyYaw = this.hostage.ko < 0 ? dampAngle(was, this.yaw, 7, dt) : was; // (the man goes ahead of him, wherever he looks; pulled back, both go backwards)
    else if (this.rest && this.rest.sat) this.bodyYaw = dampAngle(was, this.yaw, 14, dt); // (sat square on the log, facing the fire)
    else if ((this.under || this.animState.rim || (this.task && ['case', 'fence', 'drink', 'eat'].includes(this.task.kind))) && this.game.time - (this.workAt ?? -9) < 0.1) this.bodyYaw = dampAngle(was, this.workYaw, 6, dt);
    else if (this.diving && hs < 0.7) this.bodyYaw = dampAngle(was, this.yaw, 3, dt);
    else if (hs > 0.6) this.bodyYaw = dampAngle(was, Math.atan2(-this.vel.x, -this.vel.z), this.prone ? 4 : this.swimming ? 3 : 9, dt);
    else if (Math.abs(angleWrap(this.yaw - was)) > 1.2 && !this.box.on) this.bodyYaw = dampAngle(was, this.yaw, 4, dt);
    // lean into turns
    const rate = dt > 0 ? angleWrap(this.bodyYaw - was) / dt : 0;
    this.turnRate = rate;
    this.bank = damp(this.bank, this.hostage ? 0 : clamp(rate * hs * 0.012, -0.22, 0.22), 7, dt);
    this.model.body.rotation.z = this.bank;
  }

  // The closest enemy with no idea we are right behind (or beside) them.
  takedownTarget() {
    if (this.prone || this.vault) return null;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), P = this.game.physics, own = this.box.solid; // (his own crate is not in his way)
    for (const b of this.game.bots) {
      if (!b.alive || b.deck || b.mode !== 'ground') continue;
      // stealthy or not: an unaware man can be reached from a couple of steps; one who is on to you
      // has to be right at arm's length
      const dx = b.pos.x - this.pos.x, dz = b.pos.z - this.pos.z, d = Math.hypot(dx, dz), aware = b.target === this && b.visible;
      if (d > (aware ? 1.7 : 2.4) || Math.abs(b.pos.y - this.pos.y) > 1 || (dx * fx + dz * fz) / (d || 1) < 0.5) continue;
      if (own) own.alive = false; const shut = P.blockedAt(this.pos.x + dx / 2, this.pos.z + dz / 2, this.pos.y, 0.1); if (own) own.alive = true;
      if (!shut) return b;
    }
    return null;
  }
  // Under his crate: within reach of a man it is off him and gone, and he has him in the same moment, by the knife or by the neck, just as if he had
  // crept up without it. With nobody in reach it stays on.
  fromBox(input, dt) {
    const g = this.game, b = this.takedownTarget(), hold = b && this.canSeize(b), knife = input.hit('MouseMiddle'), grab = input.hit('KeyG');
    if (b && (knife || grab && hold)) { this.box.off(); if (knife || b.wanted) this.takedown(b); else this.seize(b); return; }
    if (knife || grab) g.hud.toast(b ? 'He has to be unaware, taken from behind' : 'No enemy within reach');
    g.hud.prompt(b ? this.reachPrompt(hold, b) : null); if (!b && this.atWire(dt, input)) this.box.off();
  }
  // Close to a chain-link fence and looking at it: one press, and he cuts his way through (wirecut.js)
  atWire(dt, input) {
    const w = this.game.wire, s = this.vault || this.useT > 0 || this.reloadT > 0 ? null : w.near(this, dt); if (!s) return false;
    this.game.hud.prompt(cutWords); return input.hit('KeyE') && w.begin(this, s);
  }
  reachPrompt(hold, b) { return b && b.wanted ? '<b>Middle mouse</b> Hold up' : hold ? '<b>Middle mouse</b> Hold up · <b>G</b> Drag' : '<b>Middle mouse</b> Takedown'; }
  // Behind a man who has no idea: he is held up and tied (arrest.js). Face to face there is only the knife: seize him, put it in, let him down quietly.
  takedown(b) {
    if (this.canSeize(b)) {
      const i = this.inv.find((it) => it && it.id === 'pistol'); this.crouch = this.prone = this.sprinting = false; this.reloadT = this.useT = 0; this.fireCd = 0.4; this.coinAim = this.fragAim = false;
      this.finisher = new Arrest(this, b); this.finisher.gun = i; this.ready = 1; this.equip = 0.45; this.swapOf = this.held(); this.game.hud.prompt(null); this.game.hud.progress(null); this.game.audio.cloth(); this.game.audio.gear(); buzz(30, { pri: 1 }); return;
    }
    const dx = b.pos.x - this.pos.x, dz = b.pos.z - this.pos.z, yaw = Math.atan2(-dx, -dz);
    const behind = Math.cos(yaw - b.yaw) > -0.3; // unless they are face to face, they are turned away and taken from behind
    this.crouch = this.prone = this.sprinting = false; this.reloadT = this.useT = 0; this.fireCd = 0.4;
    this.coinAim = this.fragAim = false;
    this.finisher = { b, t: 0, yaw, behind, from: this.pos.clone(), done: false };
    b.grab = this.finisher;
    this.game.hud.prompt(null); this.game.hud.progress(null);
    this.game.audio.cloth(); this.game.audio.gear();
  }
  // Seize a man from behind, an arm round his neck: he can do nothing, and goes wherever he is walked.
  seize(b) {
    const yaw = Math.atan2(-(b.pos.x - this.pos.x), -(b.pos.z - this.pos.z)), g = this.game;
    this.crouch = this.prone = this.sprinting = false; this.reloadT = this.useT = this.adsT = 0; this.coinAim = this.fragAim = false; this.fireCd = 0.4;
    this.hostage = { b, t: 0, ko: -1, hit: false, from: this.pos.clone(), yaw, px: 0, pz: 0, pyaw: yaw, y: b.pos.y, stuck: 0 };
    b.grab = this.hostage; if (b.script) b.script.abort(); b.animState.held = 1; b.animState.led = true; b.crouch = false; b.vel.set(0, 0, 0);
    if (g.audio.hush && b.callsign) g.audio.hush(b.callsign); // not a word out of him
    g.hud.prompt(null); g.hud.progress(null); g.audio.cloth(); g.audio.gear(); buzz(30, { pri: 1 });
  }
  // The butt of the pistol to the side of his head.
  knockOut() {
    const h = this.hostage; if (!h || h.ko >= 0 || h.t < HOLD.seize) return;
    h.ko = 0; this.game.hud.prompt(null); this.game.audio.cloth();
  }
  // Let go of, for whatever reason: still on his feet, he knows only too well who had him.
  letGo() {
    const h = this.hostage; if (!h) return; this.hostage = null; const b = h.b; if (b.grab !== h) return;
    b.grab = null; b.animState.held = 0; b.animState.led = false; if (b.alive && b.mode === 'ground') b.engage(this.pos);
  }
  updateHostage(dt) {
    const h = this.hostage, b = h.b, g = this.game; h.t += dt; this.crouch = this.prone = this.sprinting = false;
    if (b.grab !== h || (!h.hit && !b.alive)) { b.grab = null; b.animState.held = 0; b.animState.led = false; this.hostage = null; return; } // (shot in his arms)
    if (this.riding || this.climb || this.chute || this.swimK > 0.3 || this.mode !== 'ground') { this.letGo(); return; }
    if (h.t < HOLD.seize + dt) { // stepping in close behind him
      const k = clamp(h.t / HOLD.seize, 0, 1), e = k * k * (3 - 2 * k), x = lerp(h.from.x, b.pos.x + Math.sin(h.yaw) * HOLD.gap, e), z = lerp(h.from.z, b.pos.z + Math.cos(h.yaw) * HOLD.gap, e);
      this.pos.set(x, g.physics.groundAt(x, z, Math.max(this.pos.y, b.pos.y) + 0.6, 0.25), z); this.vel.set(0, 0, 0); h.px = x; h.pz = z;
    }
    if (h.ko >= 0) {
      const was = h.ko; h.ko += dt; if (was < 0.33 && h.ko >= 0.33) g.audio.swing();
      if (!h.hit && h.ko >= HOLD.hit * HOLD.ko) {
        h.hit = true; this.knifeT = 0.45; g.audio.whip(); buzz(60, { pri: 1 }); this.dip = 0.04;
        b.animState.faceDown = true; b.grab = h; b.animState.held = 0; b.animState.led = false; b.vel.set(0, 0, 0);
        b.takeDamage(9999, this, false, null, 'ko'); g.audio.cry(b, b.pos, true); // (a groan as it lands: the player's to hear, nobody comes for it)
        g.hud.hitmarker(false, true); b.grab = h;
      }
      if (h.ko >= HOLD.ko) { b.grab = null; this.hostage = null; }
    }
  }
  // After he has moved himself: the man in front of him, held off walls, drops and deep water; where there is no room for
  // the two of them, neither goes.
  holdMan(dt) {
    const h = this.hostage, b = h.b, g = this.game, P = g.physics, W = g.world; if (h.hit) return;
    const seizing = h.t < HOLD.seize, fits = (x, z, yaw) => {
      const u = x - Math.sin(yaw) * HOLD.gap, v = z - Math.cos(yaw) * HOLD.gap, y = P.groundAt(u, v, this.pos.y + 0.7, 0.15);
      return !P.blockedAt(u, v, y, 0.27) && Math.abs(y - this.pos.y) < 0.75 && !(W.inWater(u, v, y) && W.waterLevel(u, v, y) - y > 0.8);
    };
    if (!seizing) {
      const { x, z } = this.pos, w = this.bodyYaw, o = h;
      if (fits(x, z, w) || !fits(o.px, o.pz, o.pyaw)) { /* room (or none before either: let them out of it) */ }
      else {
        const way = [[x, z, o.pyaw], [x, o.pz, o.pyaw], [o.px, z, o.pyaw], [o.px, o.pz, w], [o.px, o.pz, o.pyaw]].find((q) => fits(...q)); // round it, along it, or not at all
        this.vel.x *= way[0] === x ? 1 : 0; this.vel.z *= way[1] === z ? 1 : 0; this.pos.x = way[0]; this.pos.z = way[1]; this.bodyYaw = way[2];
      }
      this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.bodyYaw; this.look = angleWrap(this.yaw - this.bodyYaw);
      b.pos.x = this.pos.x - Math.sin(this.bodyYaw) * HOLD.gap; b.pos.z = this.pos.z - Math.cos(this.bodyYaw) * HOLD.gap;
      b.yaw = dampAngle(b.yaw, this.bodyYaw, 30, dt);
    } else b.yaw = dampAngle(b.yaw, h.yaw, 16, dt);
    const y = P.groundAt(b.pos.x, b.pos.z, this.pos.y + 0.7, 0.2); h.y = damp(h.y, y, 16, dt); b.pos.y = h.y;
    h.px = this.pos.x; h.pz = this.pos.z; h.pyaw = this.bodyYaw; b.bodyYaw = undefined;
    { const A = this.model, B = b.model; if (!seizing) { B.step = A.step; B.legTurn = A.legTurn; B.legBack = A.legBack; } } // in step, left foot with left foot, so that no leg goes through another
    b.vel.set(seizing ? 0 : this.vel.x, 0, seizing ? 0 : this.vel.z); b.onGround = true; b.model.root.visible = true; b.updateModel(dt);
  }
  updateFinisher(dt) {
    const g = this.game, f = this.finisher, b = f.b, was = f.t;
    f.t += dt;
    this.vel.set(0, 0, 0); this.adsT = damp(this.adsT, 0, 16, dt); this.height = 1.8;
    // step in close
    const k = clamp(f.t / 0.2, 0, 1), e = k * k * (3 - 2 * k), sx = -Math.sin(f.yaw), sz = -Math.cos(f.yaw);
    if (k < 1 || was < 0.2) {
      const x = f.from.x + (b.pos.x - sx * 0.5 - f.from.x) * e, z = f.from.z + (b.pos.z - sz * 0.5 - f.from.z) * e;
      this.pos.set(x, g.physics.groundAt(x, z, Math.max(this.pos.y, b.pos.y) + 0.6, 0.25), z);
    }
    this.bodyYaw = dampAngle(this.bodyYaw, f.yaw, 20, dt); this.model.body.rotation.z = this.bank = 0;
    if (!f.done) b.yaw = dampAngle(b.yaw, f.behind ? f.yaw : f.yaw + Math.PI, 18, dt);
    if (!f.done && !b.alive) { this.finisher = null; return; }
    if (was < 0.3 && f.t >= 0.3) g.audio.swing();
    if (!f.done && f.t >= STAB) {
      f.done = true; this.knifeT = 0.45; buzz(50, { pri: 1 }); // silent: see Campaign.onKill
      g.audio.stab(); if (g.audio.hush && b.callsign) g.audio.hush(b.callsign); g.audio.cry(b, b.pos, true, f.behind ? 1700 : 3200); // (into the hand over his mouth: the player's to hear, nobody comes for it)
      b.animState.faceDown = f.behind; b.grab = null; b.animState.held = 0;
      g.effects.burst(new THREE.Vector3(b.pos.x - Math.sin(f.yaw) * 0.12, b.pos.y + 1.5, b.pos.z - Math.cos(f.yaw) * 0.12), new THREE.Vector3(Math.cos(f.yaw), 0.2, -Math.sin(f.yaw)), 0xa33a30, 8); // from the throat, out along the cut
      b.takeDamage(999, this, false, null, 'knife');
      g.hud.hitmarker(false, true);
    }
    if (f.t >= TAKEDOWN) this.finisher = null;
  }

  // The gun in his hands: a fresh magazine, the selector, the magnifier, the trigger. On foot, at the helm of a boat, and with a pistol under water.
  handleGun(dt, input, held) {
    const g = this.game;
    const def = WEAPONS[held.id], pr = this.press;
    if (pr) { const t = g.real - pr.at; if (pr.held !== held || t > 0.82 || !pr.done && (t > PRESS + 0.2 || held.mag <= 0)) this.press = null; else if (!pr.done && t >= PRESS) { pr.done = true; this.launch(held, def); } }
    if (this.reloadT > 0) {
      const total = def.reload, was = 1 - this.reloadT / total;
      this.reloadT -= dt;
      const now = 1 - this.reloadT / total;
      for (const [t, sound] of this.reloadSounds) if (was < t && now >= t) g.audio[sound]();
      if (this.reloadT <= 0) {
        // one stays in the chamber when a magazine is changed before it runs dry
        const take = Math.min(def.mag + (this.plusOne ? 1 : 0) - held.mag, this.res[def.cal]);
        held.mag += take; this.res[def.cal] -= take;
      }
    }
    const startReload = () => {
      this.reloadT = def.reload;
      const empty = this.gunState.empty = held.mag === 0;
      this.plusOne = !empty;
      this.reloadSounds = reloadSounds(held.id, empty);
    };
    const left = this.res[def.cal];
    if ((input.hit('KeyR') || this.restReload) && held.mag < def.mag && left > 0 && this.reloadT <= 0) startReload();
    this.restReload = false;
    // Z: the fire selector, on the guns that have one
    if (input.hit('KeyZ') && def.auto) { held.semi = !held.semi; g.audio.click(); g.hud.toast(held.semi ? 'Semi-automatic' : 'Full auto'); }
    // V: reach up and swing the magnifier in behind the holo, or out to the side
    if (input.hit('KeyV') && def.mag3 && !this.flip && this.reloadT <= 0) this.flip = { t: 0, to: !this.magOn, clicked: false };
    // Automatic weapons fire while held; the pistol and the DMR need a fresh click.
    let trigger = def.auto && !held.semi ? input.mouse.l : input.mPressed.l;
    // (a pull that comes a moment before the gun is ready again is not lost: it goes off as soon as it is)
    if (!(def.auto && !held.semi)) { if (trigger && this.fireCd > 0) this.dueAt = g.real; else if (this.fireCd <= 0) { if (g.real - this.dueAt < 0.2) trigger = true; this.dueAt = -9; } }
    // from the shoulder, the rifle comes up first (the view stays where it is); a mere tap still fires, once it is there
    // crawling, his gun is out of sight: the trigger has it in his hands, on its mark, and firing in this very frame
    if (this.animState.sling && this.prone && (trigger || input.mPressed.l)) { const s = this.animState; this.upTill = g.time + 1.8; this.ready = s.ready = this.equip = s.equip = 1; s.snap = true; this.bodyYaw = this.yaw; this.look = 0; this.updateModel(1e-4); this.model.root.updateMatrixWorld(true); }
    const over = this.overShoulder; if (over && (trigger || input.mPressed.l || this.pull)) this.upTill = g.time + 1.8;
    if (!over || this.reloadT > 0 || held.mag <= 0) this.pull = false; else if (this.ready < 0.5) { if (trigger || input.mPressed.l) this.pull = true; trigger = false; } else if (this.pull && this.fireCd <= 0) { this.pull = false; trigger = true; }
    if (trigger && this.fireCd <= 0 && this.reloadT <= 0 && !this.fragAim && !this.press) {
      if (held.mag > 0 && def.tube) this.press = { at: g.real, held, done: false }; // (his hand goes over to the button first)
      else if (held.mag > 0) this.shoot(held, def);
      else if (left > 0) startReload();
      else if (input.mPressed.l) { g.audio.click(); g.hud.toast(def.tube ? 'No rounds left for the AT4' : 'Out of ammo'); }
    } else if (held.mag === 0 && left > 0 && this.reloadT <= 0 && !this.press) startReload();
    // (no spinner for a reload: the hands say it all)
  }
  // There is nothing else for his hands to do but the gun and its sights: in a boat, or in the water.
  gunOnly(dt, input) {
    const held = this.held(), gun = !!held && held.kind === 'weapon'; this.fireCd -= dt; this.bloom = Math.max(0, this.bloom - dt * 2.4);
    this.adsT = damp(this.adsT, input.mouse.r && gun ? 1 : 0, gun && ADS_RATE[held.id] || 12, dt); if (gun) this.handleGun(dt, input, held);
  }

  handleActions(dt, input) {
    this.task = null; // the campaign sets it while E is held at an objective
    const g = this.game, crawl = dt * g.reflex.k; // (what his hands do besides the gun goes at the world's pace: reflex.js)
    this.fireCd -= dt;
    this.bloom = Math.max(0, this.bloom - dt * 2.4);
    const held = this.held();
    if (g.wire.work(this, crawl, input)) { this.adsT = damp(this.adsT, 0, 16, dt); this.coinAim = this.fragAim = false; this.fix = null; return; } // (at a fence with the wire cutters: wirecut.js)
    if (this.box.on) { this.adsT = damp(this.adsT, 0, 16, dt); this.useT = this.interactT = 0; this.coinAim = this.fragAim = false; g.hud.progress(null); this.fromBox(input, dt); g.loot.autoPickup(this); return; } // (both hands are holding it)
    // grenade: the same way with F, whatever is in hand; the right button puts it away again
    if (this.vault || input.mPressed.r) this.fragAim = false;
    else if (input.hit('KeyF')) { if (this.grenades > 0) { this.fragAim = true; this.useT = 0; } else g.hud.toast('No grenades'); }
    else if (this.fragAim && !input.down('KeyF')) { this.fragAim = false; g.campaign.throwFrag(this); }
    // A dressing or a plate goes on from its tag (or U, I), whatever is in hand: the gun is put by meanwhile. A tap is enough and it
    // goes on by itself, until the trigger, the sights or another tap stops it; held down instead, it stops when let go.
    if (input.hit('KeyU') && this.hurt && this.dressings <= 0) g.hud.toast('No bandages left');
    if (input.hit('KeyI') && this.cracked && this.plates <= 0) g.hud.toast('No plates left');
    for (const k in FIX) if (input.hit(FIX[k])) { const again = this.fix === k && this.fixGo; this.useT = 0; this.fix = again ? null : k; this.fixT = g.time; this.fixGo = false; }
    if (this.fix && !this.fixGo && !input.down(FIX[this.fix])) { if (g.time - this.fixT < TAP) this.fixGo = true; else this.fix = null; }
    if (this.fix && (input.mPressed.l || input.mPressed.r || !(this.fix === 'bandage' ? this.canDress() : this.canPlate()))) this.fix = null;
    const was = this.dressing, aid = this.dressing = this.fix && this.reloadT <= 0 && !this.coinAim && !this.fragAim ? this.fix : false; // (which of the two)
    if (aid !== was) { this.useT = 0; if (!aid) { this.equip = 0; this.fireCd = Math.max(this.fireCd, 0.28); } }
    const adsWanted = input.mouse.r && held && held.kind === 'weapon' && !this.fragAim && !this.drag && !this.hostage && !aid; // (nor with a man in his arms, or a body at his heels: seen from behind, always)
    if (this.sprinting && input.mouse.l && held && held.kind === 'weapon' && !this.overShoulder) this.fireCd = Math.max(this.fireCd, 0.16); // bring the gun up first (a grenade is thrown on the run)
    this.adsT = damp(this.adsT, adsWanted && !this.vault ? 1 : 0, held && ADS_RATE[held.id] || 12, dt);

    if (input.hit('MouseMiddle') && !this.hostage) {
      const b = !this.drag && this.takedownTarget();
      if (b) { this.takedown(b); return; }
      const c = this.drag ? this.drag.b : this.corpseNear(); if (c && c.prisoner) { g.extract.call(c); return; } // (flown out: extract.js)
      g.hud.toast('No enemy within reach');
    }
    // G: seize an unaware man from behind and walk him off; again: knock him out
    // ...or, with nobody alive in reach, take a body by the collar and drag it somewhere out of sight
    if (this.hostage) { // one arm round his neck: nothing else can be done
      this.adsT = damp(this.adsT, 0, 16, dt); this.coinAim = this.fragAim = false; this.reloadT = this.useT = 0;
      g.hud.prompt(this.hostage.ko < 0 ? '<b>G</b> Knock out' : null); if (input.hit('KeyG') || input.hit('MouseMiddle') || input.mPressed.l) this.knockOut();
      return;
    }
    if (input.hit('KeyG')) {
      if (this.drag) { this.dropBody(); return; }
      const b = this.takedownTarget();
      if (b && this.canSeize(b)) { if (b.wanted) this.takedown(b); else this.seize(b); return; }
      const c = !b && this.corpseNear();
      if (c) { this.grabBody(c); return; }
      g.hud.toast(b ? 'He has to be unaware, taken from behind' : 'No enemy within reach');
    }
    if (this.drag) { // both hands on him: no shooting
      g.hud.prompt(!this.drag.b.prisoner ? '<b>G</b> Let go of the body' : g.extract.busy ? '<b>G</b> Let go of him' : '<b>Middle mouse</b> Extract \u00b7 <b>G</b> Let go of him');
      if (input.mPressed.l) this.dropBody();
      return;
    }
    // a spent case or a grenade in hand: hold to aim, let go to throw; the right button puts it away again
    const thrown = held && (held.kind === 'throw' || held.kind === 'coin');
    if (!thrown || this.vault || input.mouse.r || this.fragAim || aid) this.coinAim = false;
    else if (input.mPressed.l && this.fireCd <= 0) { if (held.kind === 'throw' && this.throwCount(held.id) <= 0) g.hud.toast(held.id === 'c4' ? 'No C4 left' : `No ${THROWN[held.id].toLowerCase()}s left`); else this.coinAim = true; }
    else if (this.coinAim && !input.mouse.l) { this.coinAim = false; if (held.kind === 'coin') g.campaign.throwCase(this); else if (held.id === 'c4') g.campaign.c4.use(this); else g.campaign.throwFrag(this, held.id); }

    if (held && held.kind === 'weapon' && !aid) this.handleGun(dt, input, held);

    // a dressing or a plate going on
    if (aid && this.kneelFor()) {
      const h = HEALS[aid];
      // (a plate: the rustle of the carrier, at a steady beat)
      if (!this.useT && h.type === 'sh') g.audio.velcro(); // the flap torn open, then the plate goes in
      const beat = Math.floor(this.useT / 0.45), before = this.useT;
      this.useT += crawl * (h.type === 'hp' && this.fit('food') ? FIT.heal : 1);
      if (h.type === 'hp') { // heard as the hands do it (healanim.js)
        const on = (t) => before < t && this.useT >= t, B = WRAP, A = g.audio;
        if (on(B.take - 0.1)) A.charge('pouch', this.pos, 0.5); if (on(B.pad - 0.08)) { A.wrap(false, 0.25); buzz(18); }
        for (let i = 0; i < 3; i++) if (on(B.wind + (B.tight - B.wind) * i / 3)) A.wrap(false, 0.42); if (on(B.tight)) { A.wrap(true, 0.42); buzz(35); } if (on(B.laid)) A.cloth();
      } else if (Math.floor(this.useT / 0.45) !== beat) {
        if (this.useT / h.time < 0.9) g.audio.cloth();
      }
      g.hud.progress('', this.useT / h.time, false); // (the red or orange tag over the item bar fills: no second bar)
      if (this.useT >= h.time) {
        if (h.type === 'hp') { this.model.heal.keepT = 15; this.health = this.maxHealth; this.dressings--; } // one dressing, back to full health; it stays on for a while
        else { this.shield = Math.min(h.cap, this.shield + h.amount); this.plates--; }
        this.useT = 0; this.fix = null; // (each is asked for by itself)
        g.audio.heal();
      }
    } else this.useT = 0;

    if (this.useT <= 0) g.hud.progress(null);

    // interaction: whatever we could drive takes priority when we're standing right next to it
    const bk = this.bike && Math.hypot(this.bike.pos.x - this.pos.x, this.bike.pos.z - this.pos.z) < 3 && Math.abs(this.bike.pos.y - this.pos.y) < 1.5 ? this.bike : g.campaign.nearestVehicle(this.pos);
    if (bk && this.adsT < 0.4 && !this.under) {
      // the enemy's helicopter on its pad is an objective, to be stolen or blown up: a tap to fly it, held to set a charge
      const aim = bk.heli && bk.task && !bk.task.done && g.campaign.bases.some((b) => b.tasks.includes(bk.task)) && g.campaign.canCharge(this, bk.task);
      if (bk.heli && bk.task && bk.task.armed) { g.hud.prompt(null); g.loot.autoPickup(this); return; } // (not with a charge on it)
      if (aim) {
        if (input.hit('KeyE')) this.boardT = 0; else if (input.down('KeyE') && this.boardT !== undefined) this.boardT += dt;
        if (this.boardT > 0.3 && input.down('KeyE')) { g.campaign.interact(this, crawl, input); g.loot.autoPickup(this); return; }
        if (g.campaign.hold) g.campaign.interact(this, crawl, input); // (let go before it was done)
        g.hud.prompt(`<b>E</b> Fly ${bk.name.toLowerCase()} · <b>Hold E</b> Set the charge`);
        if (!input.down('KeyE') && this.boardT !== undefined) { const t = this.boardT; this.boardT = undefined; if (t <= 0.3) this.mount(bk); }
        this.interactT = 0; g.loot.autoPickup(this); return;
      }
      this.boardT = undefined;
      g.hud.prompt(`<b>E</b> ${bk.heli ? 'Fly' : 'Drive'} ${bk.name.toLowerCase()}`);
      if (input.hit('KeyE')) this.mount(bk);
      this.interactT = 0;
      g.loot.autoPickup(this);
      return;
    }
    const victim = this.takedownTarget();
    if (victim) {
      g.hud.prompt(this.reachPrompt(this.canSeize(victim), victim));
      g.loot.autoPickup(this);
      return;
    }
    if (this.adsT > 0.4) { g.hud.prompt(null); g.loot.autoPickup(this); return; } // E leans while aiming
    if (g.campaign.interact(this, crawl, input)) { g.loot.autoPickup(this); return; }
    const near = g.loot.findInteract(this);
    const lies = this.corpseNear(), tied = !lies || !lies.prisoner ? '' : g.extract.busy ? '<b>G</b> Drag' : '<b>Middle mouse</b> Extract \u00b7 <b>G</b> Drag';
    if (!near && lies) { g.hud.prompt(tied || '<b>G</b> Drag body'); this.interactT = 0; g.loot.autoPickup(this); return; }
    if (near) {
      if (near.type === 'item') {
        const it = near.obj.item;
        const mine = it.kind === 'weapon' && this.inv.find((x) => x && x.kind === 'weapon' && x.id === it.id);
        const swapTxt = it.kind !== 'weapon' ? '' : mine ? ' <i>(for ammo)</i>' : ` <i>(swap for your ${WEAPONS[this.inv[it.id === 'pistol' ? 1 : 0]?.id || 'ar'].name})</i>`;
        g.hud.prompt(`<b>E</b> Pick up <span style="color:${RARITY[itemRarity(it)].color}">${itemName(it)}</span>${swapTxt}${tied && ' \u00b7 ' + tied}`);
        if (input.hit('KeyE')) this.pickup(near.obj);
        this.interactT = 0;
      } else {
        g.hud.prompt('<b>Hold E</b> Open supply crate');
        if (input.down('KeyE')) {
          this.interactT += crawl;
          g.hud.progress('', this.interactT / 0.5);
          if (this.interactT >= 0.5) { g.loot.openChest(near.obj); this.interactT = 0; g.hud.progress(null); }
        } else this.interactT = 0;
      }
    } else { g.hud.prompt(g.world.ship ? g.world.ship.prompt(this) || null : null); this.interactT = 0; this.atWire(dt, input); }
    g.loot.autoPickup(this);
  }

  pickup(gi) {
    const g = this.game, it = gi.item;
    // a gun we already carry: a better one replaces it, a worse one is stripped of its rounds;
    // any other gun takes the place of the one in the same slot (primary or sidearm), which is left on the ground
    if (it.kind === 'weapon') {
      const mine = this.inv.find((x) => x && x.kind === 'weapon' && x.id === it.id);
      if (!mine) {
        const slot = it.id === 'pistol' ? 1 : 0, old = this.inv[slot];
        this.inv[slot] = it; it.rarity = 0;
        g.loot.remove(gi); g.audio.pickup(); g.audio.magIn();
        if (old) { const p = this.pos.clone(); p.x += -Math.sin(this.yaw) * 1.1; p.z += -Math.cos(this.yaw) * 1.1; if (this.pos.y - g.physics.groundAt(p.x, p.z, this.pos.y + 0.6, 0.1) > 1) p.copy(this.pos); p.y += 0.5; g.loot.spawnItem(old, p, 0.3); } // (not over an edge)
        if (this.sel === slot + 1) { this.reloadT = 0; this.fireCd = 0.5; }
        g.hud.toast(`${itemName(it)} taken${old ? `, ${WEAPONS[old.id].name} left behind` : ''}`, 2.4);
        return;
      }
      if (mine) {
        { const C = CALIBRES[WEAPONS[it.id].cal], cal = WEAPONS[it.id].cal, n = Math.min(Math.max(5, it.mag || 0), C.max - this.res[cal]); this.res[cal] += n; if (n <= 0) g.hud.toast(`${C.name}: carrying all you can`); }
        g.loot.remove(gi); g.audio.pickup();
        return;
      }
    }
    if (it.id === 'bandage') {
      const add = Math.min(HEALS.bandage.max - this.dressings, it.count);
      if (add <= 0) { g.hud.toast('Carrying all the bandages you can'); return; }
      this.dressings += add; it.count -= add; if (it.count <= 0) g.loot.remove(gi);
      g.audio.pickup(); return;
    }
    if (it.id === 'shield_s') {
      const add = Math.min(HEALS.shield_s.max - this.plates, it.count);
      if (add <= 0) { g.hud.toast('Carrying all the plates you can'); return; }
      this.plates += add; it.count -= add; if (it.count <= 0) g.loot.remove(gi);
      g.audio.pickup(); return;
    }
    const idx = this.inv.indexOf(null);
    if (idx < 0) { g.hud.toast('Already carried'); return; } // the kit is fixed: everything has its slot
    this.inv[idx] = it;
    g.loot.remove(gi);
    g.audio.pickup();
    if (this.sel === idx + 1) { this.reloadT = 0; }
  }

  // The AT4, to the dot or the tip of the front sight. It hardly kicks: what would goes out behind him
  launch(held, def) {
    const g = this.game, cam = g.camera; held.mag--; this.fireCd = 0.7; this.lastShot = g.time; this.shotAt = g.real; this.shotWith = held; if (this.fp) g.view.fire(def, held.id);
    cam.getWorldDirection(_d); this.eye(_t); _o.copy(cam.position).addScaledVector(_d, Math.max(0, _t.sub(cam.position).dot(_d)));
    g.rockets.fire(this, _o, _p.copy(_d).clone()); buzz([90, 30, 60], { pri: 2 }); if (g.mate) g.mate.execute();
    this.shakeT = Math.max(this.shakeT, 0.22); this.pitch += 0.012; this.recoilPitch = Math.min(0.2, this.recoilPitch + 0.009); this.recoil = 0.07;
  }
  shoot(held, def) {
    const g = this.game, cam = g.camera;
    held.mag--;
    this.fireCd = Math.max(this.fireCd, -0.02) + 1 / def.rate; // carries the fraction of a frame over, so the rate is true at any frame rate
    let spread = this.currentSpread();
    if ((this.scoped || (def.pip && this.adsT > 0.6)) && this.onGround) spread = 0; // through the optic the bullet goes exactly where the chevron points
    if (g.real - this.shotAt > 0.4 && Math.hypot(this.vel.x, this.vel.z) < 0.6 && this.onGround) spread *= 0.2;
    const over = this.overShoulder; if (over && this.onGround) spread = 0; // (to the dot)
    this.lastShot = g.time; this.shotAt = g.real; this.shotWith = held;
    if (this.fp) g.view.fire(def, held.id);
    this.bloom = Math.min(2.2, this.bloom + 0.3);

    cam.getWorldDirection(_d);
    // random cone
    const right = _t.crossVectors(_d, UP).normalize();
    const up = _p.crossVectors(right, _d).normalize();
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
    _d.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();

    if (over && g.aimAssist) g.aimAssist.lead(_d);

    // The round flies down the crosshair's own line, from level with the shooter's head: what is in
    // the way behind him (between him and the camera) can't stop it, and what the crosshair clears it
    // clears too. Fired from the head itself, crouched by a rock with the crosshair just over its top,
    // it went into the stone the camera looked past.
    const camPos = cam.position;
    this.eye(_t);
    _o.copy(camPos).addScaledVector(_d, Math.max(0, _t.sub(camPos).dot(_d)));
    const dir = _p.copy(_d);

    // the last rounds in each magazine are tracers: when they start to show, it is time to change it
    const res = fireWeapon(g, this, _o, dir, held, { zero: def.zero, tracer: held.id !== 'pistol' && held.mag < 3, film: g.film.judge(this, _o, dir, held) });
    buzz(def.scoped ? 60 : held.id === 'pistol' ? 36 : 28, { kind: 'shot', pri: 0 });
    if (g.mate) g.mate.execute(); // the player's shot is the word for the one his teammate is holding on
    this.alertNearby(held.id);
    this.damageDealt += res.total;
    if (res.actor) {
      g.hud.hitmarker(res.head, res.killed);
      if (res.shield) g.audio.shieldHit(); // no hit-confirm ding
    }
    // Recoil scales with the weapon: a firm DMR kick, a gentle SMG patter.
    const kick = ((this.adsT > 0.5 || over ? 0.55 : 1) * (this.rested || this.prone ? 0.6 : 1) * (0.004 + def.recoil * 0.004) + Math.random() * 0.003) * (def.climb ?? 1) * (this.fit('water') ? FIT.kick : 1); // climb: how hard this gun rides up
    this.pitch += kick;
    this.recoilPitch = Math.min(0.2, this.recoilPitch + kick * 0.7);
    this.yaw += (Math.random() - 0.5) * 0.006 * def.recoil * (this.fit('water') ? FIT.kick : 1);
    this.recoil = 0.1;
  }

  // Gunfire carries: a suppressed shot brings the men close by, a loud one the whole base.
  alertNearby(id) {
    const g = this.game; if (this.under) return; // (a thud in the water: nobody in the air hears it)
    if (g.time < (this.alertT || 0)) return;
    this.alertT = g.time + 0.8;
    if (!this.suppressed) { g.campaign.noise(this.pos, id === 'sniper' ? 150 : 110, true); return; }
    // a suppressor takes the edge off, no more; a pistol firing subsonic rounds is the quiet one: a cough and the slide
    const [near, far] = id === 'sniper' ? [38, 90] : id === 'pistol' ? [7, 18] : id === 'smg' ? [25, 50] : [30, 62];
    g.campaign.muffled(this.pos, near, far);
  }

  // beside a steep face of rock: clear of the ground on every side of it, not only straight down
  offRock(p) { let y = this.game.world.heightAt(p.x, p.z) + 0.14; for (let i = 0; i < 8; i++) y = Math.max(y, this.game.world.heightAt(p.x + Math.cos(i * Math.PI / 4) * 0.2, p.z + Math.sin(i * Math.PI / 4) * 0.2) + 0.06); if (p.y < y && p.y > y - 1.2) p.y = y; }
  updateCamera(dt) {
    const g = this.game, cam = g.camera;
    if (this.model.wear(this.under ? DIVER_OUTFIT : PLAYER_OUTFIT) && this.alive) g.audio.gear(); // (changed on the frame the view goes through the surface, so it is never seen to happen)
    g.recon.pose(this, dt);
    if (g.recon.drone.on && g.recon.camMix >= 1) {
      this.fp = this.scoped = false; this.model.root.visible = true;
      g.recon.placeCamera(cam, dt);
      g.audio.setListener(this.pos, g.recon.drone.yaw);
      return;
    }
    let dist, shoulder, height, yaw = this.yaw, pitch = this.pitch;
    const pivotBase = _p.copy(this.pos);
    const heldW = this.held();
    const scoped = this.scoped = this.alive && this.mode === 'ground' && (!this.riding || this.aboard) && heldW && heldW.kind === 'weapon' && WEAPONS[heldW.id].scoped && !WEAPONS[heldW.id].pip && this.adsT > 0.55 && this.reloadT <= 0 && !this.vault;
    // aiming down the sights is first person with every gun
    const fp = this.fp = this.alive && this.mode === 'ground' && (!this.riding || this.aboard) && !this.vault && !!heldW && heldW.kind === 'weapon' && this.adsT > 0.42 && !this.drag && !this.hostage;
    if (!this.alive) {
      this.camYawDeath += dt * 0.25;
      yaw = this.yaw + this.camYawDeath; pitch = -0.35; dist = 6; shoulder = 0; height = 1.2;
    } else if (this.chute === 'rope') { dist = 2.05; shoulder = 0; height = 1.0; this.ropeCam = 1; }
    else if (this.chute) { // (off the helicopter: close enough to see what he does; from there on every change of distance and height starts and ends gently)
      const J = this.jump, open = this.chute === 'open', lift = this.chute === 'lift', far = open ? 8.5 : lift ? 1.75 : J ? 2 : 6, up = open ? 2.6 : lift ? 0.95 : J ? 1.1 : 1.4, S = this.sky || (this.sky = [far, far, up, up]), r = open ? 3 : 2.6;
      S[0] = damp(S[0], far, r, dt); S[1] = damp(S[1], S[0], r, dt); S[2] = damp(S[2], up, r, dt); S[3] = damp(S[3], S[2], r, dt); dist = S[1]; height = S[3]; shoulder = 0; const V = this.skyView; if (V) { V[1] = lift ? this.ship.left : V[1] + dt; if (V[1] > 3.7) this.skyView = null; else yaw += swing(V[0], V[1]); }
    }
    else if (this.riding && !fp) { dist = this.ride.heli ? 12 : this.ride.car || this.ride.boat ? 8 : 5.4; shoulder = 0; height = this.ride.heli ? 3.6 : this.ride.car || this.ride.boat ? 2.6 : 2.0; }
    else if (fp) {
      // straight down the sights: no shoulder offset
      dist = 0.02; shoulder = 0; height = this.eyeY;
    } else {
      // raising the gun pulls the camera in towards the eye
      const k = clamp(this.adsT / 0.42, 0, 1);
      dist = lerp(this.prone ? 2.2 : 2.6 + 0.7 * afloat(this), 0.9, k);
      shoulder = lerp(0.6, 0.3, k) * this.sideCur;
      height = lerp(Math.max(0.7, this.eyeY + 0.03), this.eyeY, k);
      const bx = this.boxCam = damp(this.boxCam || 0, this.box.on ? 1 : 0, this.box.on ? 6 : 14, dt); if (bx > 0.01) { dist += 0.75 * bx; height += 0.3 * bx; shoulder *= 1 + 0.35 * bx; } // (over the top of it)
      const wr = this.animState.use && ['wrap', 'drink', 'eat'].includes(this.animState.use.kind) ? this.animState.use : null, dk = this.dressCam = damp(this.dressCam || 0, wr ? 1 : 0, wr ? 4 : 7, dt); if (wr) this.dressLow = damp(this.dressLow || 0, wr.leg ? 1 : 0, 5, dt);
      if (dk > 0.01) { const q = dk * (1 - k); dist *= 1 - 0.36 * q; shoulder *= 1 - 0.25 * q; height -= (0.12 + 0.36 * (this.dressLow || 0)) * q; } // (a little closer to see it done; where he looks stays his own)
    }
    if (this.rest) { // resting: the view lifts off and drifts slowly round him, pulling out as it goes
      // (no swing back at the end: the screen is black by then, and it comes back on the usual view)
      const r = this.rest, u = clamp(r.t / (REST.orbit + REST.fade), 0, 1), s = u * u * (3 - 2 * u), wk = clamp(r.t / 0.9, 0, 1), w = wk * wk * (3 - 2 * wk);
      yaw = lerp(yaw, r.yaw + 0.5 + 1.3 * s, w); pitch = lerp(pitch, -0.28 - 0.17 * s, w);
      dist = lerp(dist, 3.4 + 3.6 * s, w); shoulder = lerp(shoulder, 0, w); height = lerp(height, 1.0 + 0.5 * s, w);
    }
    if (this.finisher && this.finisher.arrest) { const e = this.finisher.view(); yaw += angleWrap(this.finisher.camYaw - yaw) * e; pitch = lerp(pitch, -0.2, e); shoulder = lerp(shoulder, this.side * 0.12, e); dist = lerp(dist, 2.15, e); height = lerp(height, this.finisher.camY, e); }
    else if (this.finisher) { // swing out to the side for a takedown
      const t = this.finisher.t, s = clamp(Math.min(t / 0.25, (TAKEDOWN - t) / 0.25), 0, 1), e = s * s * (3 - 2 * s);
      yaw += 0.75 * this.side * e; pitch = lerp(pitch, -0.12, e); shoulder *= 1 - 0.6 * e; dist = lerp(dist, 2.5, e);
    }
    if (this.ropeCam > 0 && this.chute !== 'rope') { this.ropeCam = this.chute || this.riding || !this.alive || fp ? 0 : Math.max(0, this.ropeCam - dt / 1.3); const e = ease(0, 1, this.ropeCam); dist = lerp(dist, 2.05, e); shoulder *= 1 - e; height = lerp(height, 1.0, e); } // (off the rope the view goes back to its usual place in its own time)
    // Hide our own body in first person, but keep the ragdoll on death.
    this.model.root.visible = !fp && !this.box.hides; // (at the wheel or the controls he sits behind glass, in plain sight)
    // Down the sights the view holds exactly where it is pointed: no drift, no breathing sway (easier to
    // play). Whether the rifle is rested on cover is still worked out, for the stance readout.
    if (fp && this.alive) { if ((this.restT2 = (this.restT2 || 0) - dt) <= 0) { this.restT2 = 0.15; this.rested = !this.prone && !this.riding && !this.swimming && this.restCheck(); } }
    else this.rested = false;
    const cp = Math.cos(pitch);
    const dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const start = _o.set(pivotBase.x, pivotBase.y + height, pivotBase.z);
    if (this.alive && this.riding && this.ride.heli) { const k = clearLine(pitch, yaw - this.ride.yaw), sy = pivotBase.y + 1.65; start.set(pivotBase.x + Math.sin(yaw) * dy * k, sy + cp * k, pivotBase.z + Math.cos(yaw) * dy * k); } // (over the rotor, whichever way he looks: the dot is always on what lies beyond)
    if (this.alive && this.aboard) { const k = fp ? 1 : clamp(this.adsT / 0.42, 0, 1); start.lerp(this.seatEye || start, k); if (!fp) dist = lerp(dist, 0.9, k); } // (raising the gun, the view comes in to his eye, where he sits)
    // weight: the camera trails the body, sinks on landing and bobs with a run
    this.dip = damp(this.dip, 0, 7, dt); this.hop = damp(this.hop || 0, 0, 9, dt); this.evenK = damp(this.evenK || 0, g.physics.flights && this.mode === 'ground' && g.physics.flightAt(this.pos.x, this.pos.z, this.pos.y) ? 1 : 0, 8, dt); // (on stairs it does not bob either)
    if (this.alive && this.mode === 'ground' && !this.riding) {
      _d.set(this.vel.x, 0, this.vel.z).multiplyScalar(fp ? 0 : -0.045);
      this.lag.lerp(_d, 1 - Math.exp(-6 * (this.jump ? smoothstep(0, 1.8, this.jump.t) : 1) * dt)); // (off the helicopter it comes in little by little)
      if (fp) { start.x += rx * this.leanOff; start.z += rz * this.leanOff; start.y -= Math.abs(this.leanOff) * 0.12; }
      else { start.add(this.lag); if (this.onGround && !(this.swimK > 0)) start.y += Math.sin(this.model.phase * 2) * (1 - this.evenK) * (this.sprinting ? 0.028 : 0.008) * Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 4); }
      start.y += this.hop - this.dip; if (g.physics.flights) start.y += g.physics.easeAt(this.pos.x, this.pos.z, this.pos.y);
    }
    const desired = _t.set(start.x + rx * shoulder - dx * dist, start.y - dy * dist + (fp ? 0 : 0.15), start.z + rz * shoulder - dz * dist);
    if (this.under && !fp) desired.y = Math.max(desired.y, g.world.heightAt(desired.x, desired.z) + 0.35); // over the bottom looking up: along it, not in against his boots
    const dir = _d.copy(desired).sub(start);
    let len = dir.length();
    dir.divideScalar(len);
    if (!fp) {
      const P = g.physics, F = this.mode === 'ground' && P.flights && P.flightBy(this.pos.x, this.pos.z, this.pos.y); let up = 0;
      // coming down stairs, with the flight rising behind him: lifted clear of its even slope, not pushed in and out by every tread
      if (F) for (let s = 0.3; s < len + 0.1; s += 0.1) { const e = Math.min(s, len); up = Math.max(up, (P.slope(F, P.up(F, start.x + dir.x * e, start.z + dir.z * e)) + 0.4 - start.y - dir.y * e) / e); }
      this.stairUp = damp(this.stairUp || 0, Math.min(up, 1.2), 5, dt);
      if (this.stairUp > 1e-3) { dir.y += this.stairUp; const l = dir.length(); dir.divideScalar(l); len *= l; }
      const hit = P.raycast(start, dir, len + 0.3, F ? (c) => c.tread || c.rail || c.banister : slim);
      if (hit) len = Math.max(0.25, hit.t - 0.3);
      if (this.chute === 'rope') { let l = len; for (const u of [0.9, 1.8, 2.7]) { const y = start.y; start.y -= u; const q = start.y > g.world.heightAt(start.x, start.z) + 0.6 && P.raycast(start, dir, l + 0.3, slim); start.y = y; if (q) l = Math.max(1.2, Math.min(l, q.t - 0.3)); } this.ropeLen = this.fast.t < 0.1 ? l : damp(this.ropeLen ?? l, l, 5, dt); len = Math.min(len, this.ropeLen); } else this.ropeLen = undefined; // (what he is coming down in front of: the view is in before it gets there)
      // squeezed right up against the head by a wall behind: see past the body rather than through the helmet
      if (len < (this.under ? 1.3 : 0.75) && this.alive && !this.riding) this.model.root.visible = false;
    }
    cam.position.copy(start).addScaledVector(dir, len); if (!fp) { this.offWall(cam.position); if (g.world.cut(cam.position.x, cam.position.z)) this.offRock(cam.position); }
    if (this.chute === 'rope' && this.fast.on && this.fast.t < 2.4) { const F = this.fast, k = ease(0, 2.4, F.t); _t.copy(F.eye).add(F.h.pos); cam.position.lerpVectors(_t, cam.position, k); const out = Math.sin(Math.PI * k) * 3.4, y = F.holdYaw; cam.position.x += Math.cos(y) * out; cam.position.z -= Math.sin(y) * out; } // (from over the machine to beside him, in one glide)
    if (this.under) cam.position.y = Math.min(cam.position.y, this.level - 0.25); // under with him: the surface is crossed in one go, never cut through by the picture
    else if (g.world.lab && g.world.lab.zone(this.pos)) cam.position.y = Math.max(cam.position.y, g.world.waterLevel(this.pos.x, this.pos.z, this.pos.y) + 0.22); // (its own water, or none)
    else if (g.world.inWater(cam.position.x, cam.position.z, g.world.heightAt(cam.position.x, cam.position.z))) cam.position.y = Math.max(cam.position.y, g.world.waterLevel(cam.position.x, cam.position.z) + 0.22); // never under the water
    cam.lookAt(cam.position.x + dx, cam.position.y + dy, cam.position.z + dz);
    if (fp) {
      if (this.lean) cam.rotateZ(-this.lean * 0.16);
    }
    if (this.shakeT > 0 && this.alive) {
      this.shakeT -= dt;
      const k = fp ? 0 : Math.max(0, this.shakeT) * 0.06; // sights always hold still
      cam.rotation.x += (Math.random() - 0.5) * k; cam.rotation.y += (Math.random() - 0.5) * k;
    }
    const speedKick = this.riding ? Math.min(12, Math.abs(this.ride.speed) * 0.35) : this.sprinting ? 3 : 0;
    const held = this.held();
    const heldDef = held && held.kind === 'weapon' ? WEAPONS[held.id] : null;
    // A scope magnifies only what is inside its lens (see scope.js); the view around it barely zooms.
    const adsFov = heldDef && heldDef.scoped && !heldDef.pip ? 66 : (heldDef && heldDef.adsFov) || 55;
    const adsT = this.alive ? this.adsT : 0;
    const base = this.baseFov;
    if (scoped) this.scopeFov = heldDef.adsFov * base / 78;
    const fov = lerp(base + speedKick, adsFov * base / 78, adsT);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 10, dt); cam.updateProjectionMatrix(); }
    if (g.recon.camMix > 0) g.recon.blendCamera(cam);
    g.audio.setListener(this.pos, yaw);
  }
}
