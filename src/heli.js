// The attack helicopter on a base's pad, which REAPER can steal and fly.
// Flying it is made easy the way modern flight controls make it easy: the mouse sets the heading,
// W/S and A/D ask for a speed forwards and sideways, Space and C for a climb or a descent, and with
// nothing pressed it holds its hover. What you see is a real helicopter doing that: the rotor has to
// spool up before it will lift, the nose dips to gather speed and rises to brake, it banks into
// turns and sideslips, settles softly on the skids and blows dust and snow about near the ground.
// Fly it into something, drop it in, or take too much fire, and it comes down in pieces.
import * as THREE from 'three';
import { HULL, lodded, withLods } from './lod.js';
import { paint, rod } from './props.js';
import { ropeBars } from './fastrope.js';
import { HUB, TAIL, bladeShape, helicopter, rotorHead, tailRotor } from './littlebird.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { axis, clamp, damp } from './util.js';
import { fireWeapon } from './weapons.js';
import { DIFFICULTY } from './soldier.js';
import { beam, clipBeam, dropBeam } from './torch.js';
import { LIMIT, seeThrough } from './physics.js';
import { touchKeys, TOUCH } from './touch.js'; import { padKeys, fingers } from './padkeys.js';
import { shatter } from './debris.js';
import { leave, shapeOf } from './hulk.js';
import { CharacterModel } from './character.js';
import { dress } from './surface.js';
import { SHINE } from './look.js';
// the enemy's pilot, seen through the glass: flight suit, plate carrier, helmet
export const PILOT = { key: 'helipilot', shirt: '#5b6150', pants: '#545a4a', vest: '#3e4236', pouch: '#4b5041', shoes: '#2b2723', skin: '#b68663', hair: '#2a2119', helmet: '#3f443a' };
export const CREW_STATE = { speed: 0, back: false, crouch: false, onGround: true, mode: 'ground', pitch: 0, weapon: 'none', recoil: 0, using: false, riding: true, seat: 'heli' };

const KILL = 3, HURT = 5.5; // metres from where a round of the player's guns comes down: within the one a man is dead, out to the other hurt
const ENEMY = {
  fwd: 42, boost: 60, back: 10, side: 14, climb: 9, sink: 7, // m/s
  acc: 9, brake: 12, vacc: 7, yawRate: 1.15, spool: 6, hp: 100,
};
// the player's: a light machine flown by somebody who knows it. Quick off the mark, quicker to stop, and it turns and slides on the spot
const AGILE = { ...ENEMY, fwd: 22, boost: 30, back: 13, side: 15, climb: 9.5, sink: 9, acc: 14, brake: 26, vacc: 20, yawRate: 2.5, spool: 3.2 };
dress(paint('#26282a'), 'paint', { tile: 1.2 }); // rotor blades
const burnt = dress(new THREE.MeshLambertMaterial({ color: '#2b2826' }), 'chipped', { tile: 1.6 });
const HULKED = [[0, -0.6, 1.7, 0, 3.2], [0, 3.4, 0.6, 0, 3.2]]; // where its hulk is solid: x, z, width, , length
const discMat = new THREE.MeshBasicMaterial({ color: '#161718', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
let hullGeo = null, glassGeo = null, benchGeo = null, headGeo = null, bladeGeo = null, tailGeo = null;
// the canopy: tinted, a little shine, the pilot plain to see through it
const glassMat = new THREE.MeshPhongMaterial({ color: '#7d939a', specular: '#ffffff', shininess: 90, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
// The fire at the miniguns' muzzles: a ragged star round the barrels and a tongue ahead of them, bright in the middle and fading to nothing at
// its edges (it is added to the picture, so black is clear). A few dozen triangles, no picture and no light: only drawn while they fire.
const fireMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, ...SHINE });
const MUZZLES = [-1, 1].map((s) => [s * 1.42, 0.95 - 1.8, -1.4]);
let fireGeo = null; function fireShape() {
  const P = [], C = [], H = [1, 0.86, 0.56], M = [0.85, 0.42, 0.13], O = [0, 0, 0], tri = (...v) => { for (const [p, c] of v) { P.push(...p); C.push(...c); } };
  const R = [0.36, 0.13, 0.27, 0.11, 0.4, 0.14, 0.3, 0.1, 0.34, 0.12, 0.25, 0.13], at = (i, k, z) => { const a = i / 12 * Math.PI * 2, q = R[i % 12] * k; return [Math.cos(a) * q, Math.sin(a) * q, z]; };
  for (let i = 0; i < 12; i++) { tri([[0, 0, -0.03], H], [at(i, 0.4, -0.03), M], [at(i + 1, 0.4, -0.03), M]); tri([at(i, 0.4, -0.03), M], [at(i, 1, -0.07), O], [at(i + 1, 1, -0.07), O]); tri([at(i, 0.4, -0.03), M], [at(i + 1, 1, -0.07), O], [at(i + 1, 0.4, -0.03), M]); }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = i * Math.PI / 4, e = (q, z) => [Math.cos(a) * q * s, Math.sin(a) * q * s, z]; tri([[0, 0, 0], H], [e(0.09, 0), O], [e(0.15, -0.24), O]); tri([[0, 0, 0], H], [e(0.15, -0.24), O], [[0, 0, -0.3], M]); tri([[0, 0, -0.3], M], [e(0.15, -0.24), O], [[0, 0, -0.85], O]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3();
const _b = new THREE.Vector3(), _sc = new THREE.Vector3(); // for blast() alone, so the point it is handed is never its own scratch

// the one that only carries men (ship.js), its rotors always turning
export function benchMesh() {
  if (!benchGeo) { const h = helicopter(undefined, undefined, false, true); h.remove(h.children.find((o) => o.userData.glass)); benchGeo = withLods(bakeGeometry(h), HULL); }
  const m = heliMesh(); m.hull.geometry = benchGeo; m.disc.material = m.tdisc.material = discMat.clone(); m.disc.material.opacity = 0.28; for (const b of m.blades) b.visible = false; return m;
}
function heliMesh() {
  if (!hullGeo) { // the canopy is kept out of the bake: it is glass, to see the pilot through
    const h = helicopter(undefined, undefined, false), gl = h.children.find((o) => o.userData.glass);
    h.remove(gl); ropeBars(rod, h); hullGeo = withLods(bakeGeometry(h), HULL); glassGeo = gl.geometry; const of = (make) => { const k = new THREE.Group(); make(k); return withLods(bakeGeometry(k), HULL); };
    headGeo = of(rotorHead); tailGeo = of(tailRotor); bladeGeo = bladeShape();
  }
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  body.position.y = 1.8; // it pitches and rolls about its middle
  const hull = lodded(new THREE.Mesh(hullGeo, vertexMat), 0.03); hull.position.y = -1.8; hull.castShadow = hull.receiveShadow = true; body.add(hull);
  const glass = new THREE.Mesh(glassGeo, glassMat); glass.renderOrder = 2; hull.add(glass);
  const seat = new THREE.Group(); seat.position.set(0.3, 0.8 - 1.8, -0.83); body.add(seat); // the pilot's, on the right: his feet on the floor
  const main = new THREE.Group(); main.position.set(HUB[0], HUB[1] - 1.8, HUB[2]); body.add(main); const head = lodded(new THREE.Mesh(headGeo, vertexMat), 0.03); head.castShadow = true; main.add(head);
  const blades = [];
  for (let i = 0; i < 6; i++) { // the MH-6M's six-blade rotor
    const b = new THREE.Group(); b.rotation.y = i * Math.PI / 3; main.add(b);
    const m = new THREE.Mesh(bladeGeo, paint('#26282a')); m.castShadow = true; b.add(m);
    blades.push(b);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.1, 40), discMat); disc.rotation.x = -Math.PI / 2; main.add(disc);
  const tail = new THREE.Group(); tail.position.set(TAIL[0], TAIL[1] - 1.8, TAIL[2]); body.add(tail); // on the left of the tail
  const fan = lodded(new THREE.Mesh(tailGeo, vertexMat), 0.03); fan.castShadow = true; tail.add(fan);
  const tdisc = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), discMat); tdisc.rotation.y = Math.PI / 2; tail.add(tdisc);
  fireGeo ||= fireShape(); const fires = MUZZLES.map((q) => { const f = new THREE.Mesh(fireGeo, fireMat); f.position.set(...q); f.visible = false; f.renderOrder = 3; body.add(f); return f; });
  return { root, body, hull, main, blades, disc, tail, tdisc, seat, glass, fires };
}

// How far over the middle of the airframe the line of sight has to pass, looking `pitch` up or down with the nose `rel` off
// to the side, for no part of it to come into the aim however it is tilted. (The camera hangs on that line: player.js.)
const OUTLINE = [[-0.4, 0.9, 4.1], [-0.4, 0.9, -4.1], [5.2, 1.3, 0], [-2.3, 0.3, 0]]; // along (nose at -z), up from the middle, and the reach of the rotor
export function clearLine(pitch, rel) {
  const c = Math.cos(rel), s = -Math.sin(pitch), q = Math.cos(pitch), lean = 0.42 * Math.abs(Math.sin(rel)); let k = 0; // (seen from the side, its bank is what tips the rotor up)
  for (const tilt of [-0.42 * c - lean, 0.3 * c + lean]) for (const [z0, y, r] of OUTLINE) { const z = z0 * c + r; k = Math.max(k, -(y * Math.sin(tilt) + z * Math.cos(tilt)) * s + (y * Math.cos(tilt) - z * Math.sin(tilt)) * q); }
  return k + 0.7;
}

// read-outs while flying
let hudEl = null;
function hud() {
  if (!hudEl) { hudEl = document.createElement('div'); hudEl.className = 'helihud'; document.getElementById('hud').appendChild(hudEl); }
  return hudEl;
}

// Rotor wash: dust, grass or snow pushed out from under it (left: seconds until the next of it; what is left then comes back)
export function wash(g, pos, ground, rpm, left, dt) {
  const W = g.world, alt = pos.y - ground; if (alt >= 16 || (left -= dt) > 0) return left;
  const snow = W.biomeId(pos.x, pos.z) === 'snow', desert = W.biomeId(pos.x, pos.z) === 'desert';
    const wet = ground <= W.waterLevel(pos.x, pos.z), col = snow || wet ? 0xe8ecef : desert ? 0xc8b48c : 0x9a947c, k = (1 - alt / 16) * rpm;
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 4, x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r;
      const top = W.topAt(x, z), s = g.effects.soften(x, (Math.abs(top - ground) < 3 ? top : ground) + (wet ? 1.1 : 0.3), z, col, wet ? 0.5 + Math.random() * 0.5 : 1.2 + Math.random() * 1.4, wet ? 0.6 + Math.random() * 0.5 : 1.2 + Math.random()); // (spray: small and off the surface, which would cut a large puff with a straight line)
      s.vel.set(Math.cos(a) * 9 * k, 0.6, Math.sin(a) * 9 * k); s.grow = wet ? 1.1 : 3; s.alpha = (wet ? 0.22 : 0.35) * k; s.drag = 1.2; s.rise = 0.4;
    }
  return 0.05;
}
export class Helicopter {
  constructor(game, task) {
    this.game = game; this.task = task;
    this.name = 'Helicopter'; this.heli = true; // an MH-6M Little Bird with a minigun each side
    this.car = true; this.enterR = 4.6;
    this.pos = task.pos.clone(); this.vel = new THREE.Vector3();
    this.yaw = task.yaw || 0; this.yawRate = 0; this.pitch = 0; this.roll = 0;
    this.radius = 1.8; this.height = 2.8; this.onGround = true; this.landed = true;
    this.speed = 0; this.steer = 0; this.tilt = 0; this.lean = 0;
    this.rpm = 0; this.spin = 0; this.hp = ENEMY.hp; this.dead = false; this.falling = false;
    this.rider = null; this.colliders = []; this.washT = 0; this.smokeT = 0;
    this.flares = 8; this.flareCd = 0; this.warn = 0; this.padT = 0; this.heat = 0; this.gunT = 0;
    this.mesh = heliMesh();
    game.scene.add(this.mesh.root);
    // the pad's own model and blocks give way to this one
    // (the distance culling would put it back, so it leaves that list too)
    const W = game.world, ci = W.culled.findIndex((c) => c.obj === task.mesh); if (ci >= 0) { W.culled.splice(ci, 1); W.stirred++; }
    task.mesh.removeFromParent();
    this.solids = task.solids || [];
    task.wreck = (quiet) => { if (!quiet) this.wreck(); else if (task.burnt) this.wreck(false, true); else { this.dispose(); this.dead = true; } }; // (quiet: as the save has it, burnt out on its pad or flown away)
    this.pose(0);
  }

  // parked: solid along its length; flown: it must not collide with itself
  park() {
    this.unpark();
    const P = this.game.physics, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const k of [1.2, -0.5]) this.colliders.push(P.add({ type: 'cyl', kind: 'vehicle', x: this.pos.x + fx * k, z: this.pos.z + fz * k, r: 1.05, minY: this.pos.y - 0.3, maxY: this.pos.y + 2.6 }));
    for (const k of [-2.4, -3.6, -4.8]) this.colliders.push(P.add({ type: 'cyl', kind: 'vehicle', x: this.pos.x + fx * k, z: this.pos.z + fz * k, r: 0.35, minY: this.pos.y + 1.3, maxY: this.pos.y + 2.5 }));
    this.parked = true;
  }
  unpark() {
    const P = this.game.physics;
    for (const c of this.solids) P.remove(c); this.solids.length = 0;
    for (const c of this.colliders) P.remove(c); this.colliders.length = 0; this.parked = false;
  }
  seat(out) { return out.copy(this.pos); }
  // Put a character in the pilot's seat, sat down with his hands on the controls (see CharacterModel).
  seatRider(model) {
    const s = this.mesh.seat; s.updateWorldMatrix(true, false);
    s.matrixWorld.decompose(model.root.position, model.root.quaternion, _sc);
    model.body.rotation.set(0, 0, 0);
  }
  dispose() { this.unpark(); if (this.search) { dropBeam(this.search); this.search = null; } if (this.left) { this.left.remove(); this.left = null; } this.mesh.root.removeFromParent(); this.mesh.root.traverse((o) => o.geometry && o.geometry.dispose()); /* (what others share comes back by itself) */ if (this.crew) { this.crew.root.removeFromParent(); this.crew.skin.skeleton.dispose(); this.crew = null; } }
  // An enemy machine has its own pilot at the controls, posed only when someone is near enough to see him.
  poseCrew(dt) {
    const near = !this.rider && !this.shattered && !this.dead && this.ai && this.ai.phase !== 'crew' && this.mesh.root.visible && this.game.camera.position.distanceToSquared(this.pos) < 160 * 160;
    if (!near) { if (this.crew) this.crew.root.visible = false; return; }
    if (!this.crew) { this.crew = new CharacterModel(PILOT); this.game.scene.add(this.crew.root); }
    this.crew.root.visible = true;
    this.crew.update(dt, CREW_STATE);
    this.seatRider(this.crew);
  }

  // taken: the objective is met by flying it away from them
  stolen() {
    const C = this.game.campaign, t = this.task;
    if (t.done) return;
    t.stolen = true; C.finish(t);
  }

  // the pilot has jumped: no hand on the controls, it rolls off and goes in
  abandon() {
    this.rider = null;
    if (!this.landed && !this.dead) { this.falling = true; if (!this.task.done) this.stolen(); }
  }
  // shot at while flying: the airframe takes most of it
  hit(amount, kind = 'round') {
    if (this.dead) return;
    // a missile that finds it brings it down, every time; small-arms fire barely dents the player's own
    // armoured gunship, so it can soak up a long firefight
    if (kind === 'missile') amount = 9999;
    else if (this.rider && this.rider.isPlayer) amount *= 0.12;
    this.hp -= amount;
    if (this.hp <= 0) this.fail();
  }
  // Does this round go in through the canopy and find the enemy's pilot? Then nobody is flying it.
  pilotHit(o, d) {
    if (this.dead || this.rider || this.landed || !this.crew || !this.crew.root.visible) return false;
    this.mesh.seat.updateWorldMatrix(true, false);
    for (const [y, z, r] of [[1.13, 0.0, 0.19], [0.78, 0.04, 0.27]]) { _b.set(0, y, z).applyMatrix4(this.mesh.seat.matrixWorld).sub(o); const t = _b.dot(d); if (t > 0 && _b.lengthSq() - t * t < r * r) { this.fail(); return true; } }
    return false;
  }
  blast(p, radius, power) {
    const d = _b.copy(this.pos).setY(this.pos.y + 1.8).distanceTo(p);
    if (d < radius + 3) this.hit(power * 1.6 * (1 - Math.min(1, d / (radius + 3))));
  }
  // lost: on the ground it simply goes up; in the air it spins and falls first
  fail() {
    if (this.dead || this.falling) return;
    if (this.landed) this.wreck(true);
    else { this.falling = true; if (this.rider) this.game.hud.warn(`MAYDAY MAYDAY — going down! ${fingers() ? 'USE' : 'E'} to bail out`, 3.5); }
  }
  wreck(explode = true, quiet = false) {
    if (this.firing) { this.firing = false; this.game.audio.setMinigun(false); } // the gun dies with it
    this.game.audio.setMinigunAt(this, null);
    if (this.dead) return;
    if (this.search) this.search.visible = false;
    this.dead = true; this.falling = false; this.rpm = 0;
    const g = this.game, pl = g.player, m = this.mesh, was = shapeOf(m.root); // (however far off it goes up, and whether or not it is being drawn)
    m.disc.visible = m.tdisc.visible = false;
    if (!quiet) shatter(m.root, _b.copy(this.pos).setY(this.pos.y + 1.2), { keep: 0.35, pieces: 38, force: 1.2 }); // blown to pieces (see debris.js)
    this.shattered = true; m.root.visible = false; if (this.crew) this.crew.root.visible = false;
    if (pl && pl.ride === this) { pl.dismount(); if (explode) pl.takeRaw(250, 'crash'); }
    if (explode) g.campaign.explode(this.pos.clone().setY(this.pos.y + 1.5), 14, 160); // its own vector: blast() below reuses _v
    this.vel.set(0, 0, 0); this.onGround = this.landed = true;
    this.pos.y = g.physics.groundAt(this.pos.x, this.pos.z, this.pos.y + 2, 1);
    this.pitch = 0.05; this.roll = 0.25;
    this.pose(0); if (!this.shattered) this.park(); else this.unpark(); // (nothing left to walk into)
    // what is left of it lies where it came down, unless that is water
    if (!g.world.inWater(this.pos.x, this.pos.z, this.pos.y + 0.6)) this.left = leave(g.world, was, { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, drop: 0.5, rotor: [2.7, -0.4, 4.25], boxes: HULKED, seed: 1 + Math.abs(Math.round(this.pos.x * 7)) }, quiet);
    if (!this.task.done) g.campaign.finish(this.task);
  }

  // The base's own crew: the alarm goes, they run to it, start up and go hunting.
  scramble(at) {
    if (this.dead || this.rider || this.ai || this.task.done || this.falling) return;
    this.ai = { phase: 'crew', t: 12 + Math.random() * 6, last: at.clone(), seenAt: this.game.time, home: this.pos.clone(), homeYaw: this.yaw, orbit: Math.random() * 6.28, gunT: 0, burst: 0, seeT: 0, sees: false };
    this.gunner = {
      isPlayer: false, alive: true, suppressed: false, name: 'Helicopter door gunner', pos: this.pos,
      model: { muzzle: null, root: { visible: false } }, prof: DIFFICULTY[this.game.settings.difficulty] || DIFFICULTY.normal,
      muzzle: (v) => v.copy(this.pos).setY(this.pos.y + 1.1),
    };
  }
  // can the crew make the player out from up here?
  spot() {
    const g = this.game, pl = g.player, P = g.physics;
    if (!pl.alive || pl.cloak || pl.under || pl.box.cover && !pl.box.moving) return false; // (a crate, from up there)
    const o = _v.set(this.pos.x, this.pos.y + 1, this.pos.z), t = _d.set(pl.pos.x, pl.pos.y + (pl.prone ? 0.3 : pl.crouch ? 0.9 : 1.3), pl.pos.z);
    const d = o.distanceTo(t), range = (pl.riding ? 420 : pl.prone ? 110 : pl.crouch ? 170 : 240) * (this.searchDead && g.tod && g.tod.night && !pl.lit ? 0.42 : 1) * (g.wx ? g.wx.sight : 1); // (by night, its searchlight shot out: as little as a man on the ground makes out)
    if (d > range) return false;
    const dir = _w.copy(t).sub(o).normalize();
    if (P.raycast(o, dir, d - 0.6, seeThrough) || g.campaign.smokeBlocks(o, t)) return false;
    return P.leavesBetween(o, t) < 0.4;
  }
  // Where the rounds come down: a fountain of dirt, holes, and anyone within a couple of metres torn up
  // whether the round itself found him or not.
  chew() {
    const g = this.game, q = this.strikes;
    if (!q || !q.length) return;
    for (let i = q.length - 1; i >= 0; i--) {
      const s = q[i]; if (g.time < s.at) continue; q.splice(i, 1);
      if (!s.wet) g.effects.hole(s.p, s.n);
      if (!s.foe) { // his own: the place disappears in dust the colour of what it was
        const W = g.world, { x, y, z } = s.p, wet = !!s.wet, b = W.biomeId(x, z);
        g.effects.strafe(s.p, s.n, wet ? 0xdfe8ea : y > W.heightAt(x, z) + 0.3 ? 0xa39b8f : b === 'snow' ? 0xe4eaee : b === 'desert' ? 0xb39263 : 0x7a6a50, wet);
      } else g.effects.burst(s.p, s.n, s.wet ? 0xcfdadd : 0x6b5d48, 7, 8);
      if (s.foe && !s.wet && Math.random() < 0.35) { const d = g.effects.soften(s.p.x, s.p.y + 0.3, s.p.z, 0x75674f, 1.1 + Math.random() * 0.9, 1.4 + Math.random()); d.vel.set((Math.random() - 0.5) * 2, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 2); d.grow = 2.6; d.alpha = 0.5; d.rise = 0.6; }
      if (s.foe) { // theirs: on the player alone, little of it, and nothing through cover
        const pl = g.player, d = Math.hypot(pl.pos.x - s.p.x, pl.pos.z - s.p.z);
        if (pl.alive && d < 7) { pl.suppr = Math.min(1, (pl.suppr || 0) + 0.06); pl.attackedAt = g.time; }
        if (pl.alive && d < 2.6 && Math.abs(pl.pos.y + 0.9 - s.p.y) < 2.2 && (s.foe.dealt || 0) < 40) {
          const c = _v.set(pl.pos.x, pl.pos.y + (pl.prone ? 0.3 : 1.0), pl.pos.z), dl = c.distanceTo(s.p);
          if (dl < 0.4 || !g.physics.raycast(s.p.clone().addScaledVector(s.n, 0.15), _d.copy(c).sub(s.p).normalize(), dl - 0.3, seeThrough, false)) {
            const dmg = Math.round(6 + 9 * (1 - d / 2.6)); s.foe.dealt = (s.foe.dealt || 0) + dmg;
            pl.takeDamage(dmg, this.gunner, false, s.p, 'blast');
          }
        }
        continue;
      }
      for (const a of g.actors) {
        if (!a.alive || a.isPlayer || a.mode !== 'ground') continue;
        const d = Math.hypot(a.pos.x - s.p.x, a.pos.z - s.p.z), dy = Math.abs(a.pos.y + 0.9 - s.p.y);
        if (d > HURT || dy > 2.4 || d > 1.2 && this.shielded(s, a)) continue;
        a.takeDamage(d < KILL ? 999 : Math.round(12 + 38 * (HURT - d) / (HURT - KILL)), g.player, false, s.p, 'blast'); // (heavy armour is no help either)
      }
      for (const b of g.campaign.vehicles) if (b.boat) b.strike(s.p);
    }
  }
  // Something solid between him and where the round came down, high enough to cover all of him: the wall of a house, not a crate or some sandbags.
  shielded(s, a) {
    const o = _v.copy(s.p).addScaledVector(s.n, 0.3); o.y += 0.9;
    for (const up of [1.6, 0.9]) { const d = _d.set(a.pos.x, a.pos.y + (a.prone ? 0.3 : a.crouch ? up * 0.65 : up), a.pos.z).sub(o), l = d.length(); if (l < 0.5 || !this.game.physics.raycast(o, d.divideScalar(l), l - 0.35, seeThrough)) return false; }
    return true;
  }
  // the pilot: returns the speeds wanted (m/s, along and across the nose, and up) and the heading
  think(dt, alt, lift) {
    const g = this.game, pl = g.player, A = this.ai, W = g.world;
    const cmd = { f: 0, s: 0, v: 0, yaw: this.yaw };
    if (A.phase === 'crew') { if ((A.t -= dt) <= 0) { A.phase = 'spool'; this.unpark(); } this.rpm = 0; return cmd; }
    if (!lift) return cmd;
    if (A.phase === 'pass') { cmd.f = A.speed; cmd.yaw = A.yaw; cmd.v = clamp((A.y - this.pos.y) * 0.5, -3, 4); return cmd; } // only passing over (overflight.js): straight on, whoever is down there
    if ((A.seeT -= dt) <= 0) { A.seeT = 0.3; A.sees = this.spot(); if (A.sees) { A.last.copy(pl.pos); A.seenAt = g.time; } }
    if (A.phase === 'spool') A.phase = 'climb';
    let goal, hAlt = 45;
    if (A.phase === 'rtb') { goal = A.home; hAlt = Math.hypot(this.pos.x - goal.x, this.pos.z - goal.z) < 10 ? -1 : 30; }
    else {
      if (A.phase === 'climb' && alt > 20) A.phase = 'hunt';
      if (g.time - A.seenAt > 60 || !pl.alive) A.phase = 'rtb';
      // a slow orbit round where the player was last seen, nose and door gun turned in
      A.orbit += dt * 0.22;
      const R = A.sees ? 75 : 45;
      goal = _d.set(A.last.x + Math.cos(A.orbit) * R, 0, A.last.z + Math.sin(A.orbit) * R);
    }
    const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, dist = Math.hypot(dx, dz);
    const sp = Math.min(dist * 0.6, A.phase === 'rtb' ? 34 : 30);
    const vx = dist > 0.5 ? dx / dist * sp : 0, vz = dist > 0.5 ? dz / dist * sp : 0;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    cmd.f = vx * fx + vz * fz; cmd.s = vx * -fz + vz * fx;
    const look = A.phase === 'rtb' ? (dist > 15 ? Math.atan2(-dx, -dz) : A.homeYaw) : dist > 140 ? Math.atan2(-dx, -dz) : Math.atan2(-(A.last.x - this.pos.x), -(A.last.z - this.pos.z));
    cmd.yaw = this.yaw + wrap(look - this.yaw);
    // height kept over the highest ground it is about to cross, not just what is below
    const gr = Math.max(W.topAt(this.pos.x, this.pos.z), W.topAt(this.pos.x + this.vel.x * 1.5, this.pos.z + this.vel.z * 1.5), W.topAt(this.pos.x + this.vel.x * 3, this.pos.z + this.vel.z * 3));
    cmd.v = hAlt < 0 ? -ENEMY.sink : A.phase === 'climb' ? ENEMY.climb : clamp((gr + hAlt - this.pos.y) * 0.7, -ENEMY.sink, ENEMY.climb);
    // a ridge coming up faster than it can climb: ease off and let it gain height first
    if (hAlt > 0) { const short = gr + 12 - this.pos.y; if (short > 0) { const k = clamp(1 - short / 25, 0.1, 1); cmd.f *= k; cmd.s *= k; } }
    if (A.phase === 'rtb' && this.landed) { this.ai = null; if (this.search) this.search.visible = false; }
    // at night a searchlight sweeps the ground where they last saw the player
    if (g.tod && g.tod.night) {
      if (!this.search) { this.search = beam({ haze: 20, spread: 0.075, w: 0.2, range: 170, angle: 0.13, power: 900, bright: 1.5, lens: 5 }); g.scene.add(this.search); }
      const sl = this.search; sl.visible = A.phase === 'hunt' && !this.searchDead;
      sl.position.copy(this.pos).setY(this.pos.y + 0.6);
      const sway = Math.sin(g.time * 0.7) * 6;
      _w.set(A.last.x + sway, A.last.y, A.last.z + Math.cos(g.time * 0.5) * 6); sl.lookAt(_w); sl.rotateY(Math.PI);
      if (sl.visible) clipBeam(sl, g.physics); // stopped by roofs, walls and the ground
    } else if (this.search) this.search.visible = false;
    // the door gunner: bursts at the player while they are in sight
    // An M134 like the player's, but fair: short bursts with long pauses, each one starting short of the
    // player and walked in onto them, so the line of dirt coming is the warning to get into cover.
    // Only one round in five can hit him outright; the splash is capped per burst and stopped by cover.
    const hunting = A.sees && A.phase === 'hunt' && pl.alive;
    if (hunting) {
      A.gunT -= dt;
      while (A.burst > 0 && A.gunT <= 0) {
        A.burst--; A.gunT += 0.025;
        const walk = A.burst / (A.burstN || 1), o = this.gunner.muzzle(_v);
        const hx = this.pos.x - pl.pos.x, hz = this.pos.z - pl.pos.z, hl = Math.hypot(hx, hz) || 1, lead = 1.5 + walk * 16;
        const t = _w.set(pl.pos.x + hx / hl * lead, pl.pos.y + (pl.prone ? 0.3 : 1.0), pl.pos.z + hz / hl * lead), d = o.distanceTo(t);
        const sp2 = 0.02 + d * 0.00014 + this.speed * 0.0009;
        const dir = t.sub(o).normalize(), J = () => (Math.random() + Math.random() - 1) * sp2 * 1.6; dir.x += J(); dir.y += J(); dir.z += J(); dir.normalize();
        A.n = (A.n || 0) + 1; pl.firedOn = g.time;
        if (A.n % 5 === 0) fireWeapon(g, this.gunner, o, dir, { id: 'ar', rarity: 0, mag: 99 }, { zero: d, tracer: A.n % 15 === 0 });
        else if (A.n % 3 === 0) g.effects.tracer(o.clone(), o.clone().addScaledVector(dir, Math.min(600, d * 1.3)));
        const h = this.meets(o, dir, 700);
        if (h) (this.strikes || (this.strikes = [])).push({ p: o.clone().addScaledVector(dir, h.t), n: h.normal ? h.normal.clone() : new THREE.Vector3(0, 1, 0), wet: h.wet, at: g.time + h.t / 850, foe: A });
      }
      if (A.burst <= 0 && A.gunT <= -2.4 - Math.random() * 1.6) { A.burst = A.burstN = 35 + Math.floor(Math.random() * 20); A.gunT = 0; A.dealt = 0; }
    }
    const roar = hunting && A.burst > 0;
    if (roar !== !!this.efiring) this.efiring = roar;
    g.audio.setMinigunAt(this, roar ? this.pos : null);
    return cmd;
  }
  // input: null when nobody is at the controls
  update(dt, input) {
    const g = this.game, P = g.physics, W = g.world, pl = g.player;
    if (this.dead) { if ((this.smokeT -= dt) <= 0 && this.mesh.root.visible) { this.smokeT = 0.25; g.effects.smoke(_v.copy(this.pos).setY(this.pos.y + 2)); } return; }
    const H = this.rider && this.rider.isPlayer || this.auto ? AGILE : ENEMY;
    if (this.rider) this.ai = null; // whoever is in the seat flies it
    const ai = this.ai && !this.falling ? this.ai : null;
    if (!ai && this.search) this.search.visible = false;
    if (!ai && this.efiring) { this.efiring = false; g.audio.setMinigunAt(this, null); } // its crew no longer at the gun
    const auto = this.auto && !this.rider && !this.falling ? this.auto : null; // nobody at the controls, holding itself still over a rope (fastrope.js)
    const flying = (!!this.rider && !!input || !!ai || !!auto) && !this.falling;
    // the rotor spools up with a pilot aboard and winds down without
    this.rpm = clamp(this.rpm + (flying ? dt / H.spool : -dt / (H.spool * 2.2)), 0, 1);
    const lift = this.rpm > 0.92 && !this.falling;
    const key = (k) => flying && !ai && !auto && input.down(k);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx;
    let vF = this.vel.x * fx + this.vel.z * fz, vS = this.vel.x * rx + this.vel.z * rz;
    const ground = Math.max(P.groundAt(this.pos.x, this.pos.z, this.pos.y + 1.5, 1.2), W.waterLevel(this.pos.x, this.pos.z)), alt = this.pos.y - ground;
    const cmd = ai ? this.think(dt, alt, lift) : auto ? auto.think(this) : null;

    // heading follows where the pilot looks, at the rate a tail rotor can manage
    let yawWant = 0;
    if (this.falling) yawWant = 2.6; // tail rotor gone: it spins
    else if (flying && (lift || this.rpm > 0.9)) yawWant = clamp(wrap((cmd ? cmd.yaw : pl.yaw) - this.yaw) * (H === AGILE ? 5 : 2.4), -H.yawRate, H.yawRate) * (this.landed ? 0.4 : 1);
    this.yawRate = damp(this.yawRate, yawWant, this.falling ? 1.5 : H === AGILE ? 10 : 4, dt);
    this.yaw += this.yawRate * dt;

    if (lift && !this.landed || (lift && (key('Space') || (cmd && cmd.v > 0)))) {
      // asked-for speeds, reached at the rate the rotor disc can be tilted
      const fast = key('ShiftLeft');
      const own = flying && !ai && !auto, gF = own ? axis(input, 'KeyW', 'KeyS') : 0, gS = own ? axis(input, 'KeyD', 'KeyA') : 0; let wF = cmd ? cmd.f : gF * (gF > 0 ? (fast ? H.boost : H.fwd) : H.back);
      const wS = cmd ? cmd.s : gS * H.side; if (!cmd && wS && wF > 0) wF *= 0.85; // (some of the disc's tilt goes to the side)
      let wV = cmd ? cmd.v : (key('Space') ? H.climb : 0) - (key('KeyC') || key('ControlLeft') ? H.sink : 0);
      if (wV < 0 && alt < 6) wV = Math.max(wV, -1.2 - alt * 0.6); // it flares by itself near the ground: easy landings
      // and at speed it will not let the ground come up to meet it unless you are bringing it down
      const hs0 = Math.hypot(vF, vS), ahead = W.topAt(this.pos.x + this.vel.x * 1.5, this.pos.z + this.vel.z * 1.5);
      if (hs0 > 8 && wV >= 0) wV = Math.max(wV, clamp((ahead + 6 - this.pos.y) * 1.5, 0, H.climb * 1.4));
      const step = (v, w, a, b) => v + clamp(w - v, -(Math.sign(w - v) === Math.sign(v) || !v ? a : b) * dt, (Math.sign(w - v) === Math.sign(v) || !v ? a : b) * dt);
      vF = step(vF, wF, H.acc, H.brake); vS = step(vS, wS, H.acc, H.brake);
      this.vel.y = step(this.vel.y, wV, H.vacc, H.vacc);
      this.vel.x = fx * vF + rx * vS; this.vel.z = fz * vF + rz * vS;
      this.landed = false;
    } else if (this.falling) {
      this.vel.y -= 9.8 * dt; vF *= 1 - dt * 0.15; vS *= 1 - dt * 0.3;
      this.vel.x = fx * vF + rx * vS; this.vel.z = fz * vF + rz * vS;
    } else if (!this.landed) {
      // nobody flying it, or the rotor slowing: it sinks and settles
      this.vel.y = damp(this.vel.y, -4, 1.2, dt); this.vel.x = damp(this.vel.x, 0, 0.6, dt); this.vel.z = damp(this.vel.z, 0, 0.6, dt);
    }

    // move, against the world: trees, buildings, roofs, ground
    if (!this.landed || this.vel.lengthSq() > 0.01) {
      const want = Math.hypot(this.vel.x, this.vel.z), px = this.pos.x, pz = this.pos.z, vy = this.vel.y;
      this.onGround = false;
      if (this.passing && !this.falling) this.pos.addScaledVector(this.vel, dt); else P.moveCharacter(this, dt); // (its way was seen to be clear before it set out, and goes on past the edge of the world)
      const got = Math.hypot(this.pos.x - px, this.pos.z - pz) / Math.max(dt, 1e-4);
      if (dt > 1e-4 && want > 3 && got < want * 0.5 && Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) < LIMIT) { // struck something (the end of the map is nothing to strike, nor are two pictures in the same instant)
        if (want - got > 18 && !this.landed && !ai) { this.wreck(true); return; } // (a crew knows its trees: the AI only brushes them)
        this.vel.x *= 0.2; this.vel.z *= 0.2; g.audio.bump(this.pos, want - got); if (pl.ride === this) pl.shakeT = 0.35;
      }
      if (this.onGround) {
        const hs = Math.hypot(this.vel.x, this.vel.z);
        if (this.falling || vy < -9 || hs > 16) { this.wreck(true); return; }
        if (vy <= 0.5 && !(lift && (key('Space') || (cmd && cmd.v > 0)))) { this.landed = true; this.vel.set(0, 0, 0); if (vy < -3 && pl.ride === this) pl.shakeT = 0.25; }
      }
      if (W.inWater(this.pos.x, this.pos.z, this.pos.y + 0.6)) { this.wreck(true); return; }
      this.pos.y = Math.min(this.pos.y, 420);
    }
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    // (no flares: against a missile, the hills and low flying are the only cover)
    if (!this.rider) this.warn = 0;
    // the nose gun: fires where the pilot looks, in long bursts until the barrels overheat
    this.heat = Math.max(0, this.heat - dt * (this.over ? 0.22 : 0.3));
    if (this.over && this.heat <= 0.35) this.over = false;
    // an M134: 2,400 rounds a minute of 7.62, every burst chewing up the ground where it lands
    const firing = flying && !ai && !auto && !this.landed && input.mouse.l && !this.over;
    if (firing !== !!this.firing) { this.firing = firing; g.audio.setMinigun(firing); }
    this.chew(dt);
    if (this.task && !this.task.done && this.rider && !this.landed && alt > 4) this.stolen();
    if (!this.task.done) this.task.pos.copy(this.pos);

    // rotor wash: dust, grass or snow pushed out from under it
    if (this.rpm > 0.6) this.washT = wash(g, this.pos, ground, this.rpm, this.washT, dt);
    if (this.falling && (this.smokeT -= dt) <= 0) { this.smokeT = 0.06; g.effects.smoke(_v.copy(this.pos).setY(this.pos.y + 3)); }
    this.pose(dt, vF, vS);
    if (this.rider && this.rider.isPlayer) this.readout(alt);
  }

  // The trigger held: fired once the camera is where it will be drawn from this frame (player.js), so that the guns are laid on what is
  // under the dot now, not a frame ago.
  shoot(dt) {
    const g = this.game, pl = g.player; this.gunT -= dt; if (!this.firing || this.dead || this.gunT > 0) return;
    this.gunT = Math.max(this.gunT + 0.025, -0.05); this.heat += 0.025 / 7;
    if (this.heat >= 1) { this.over = true; g.hud.toast('Gun overheated'); }
    const { o, dir, far } = this.lay(true); const J = () => (Math.random() - 0.5) * 0.003; // (tight: they land on the dot)
    dir.x += J(); dir.y += J(); dir.z += J(); dir.normalize();
    fireWeapon(g, pl, o, dir, { id: 'ar', rarity: 0, mag: 99 }, { zero: far, tracer: (this.gunN = (this.gunN || 0) + 1) % 3 === 0 }); pl.lastShot = g.time;
    const h = this.meets(o, dir, 900);
    if (h) (this.strikes || (this.strikes = [])).push({ p: o.clone().addScaledVector(dir, h.t), n: h.normal ? h.normal.clone() : new THREE.Vector3(0, 1, 0), wet: h.wet, at: g.time + h.t / 1400 }); // (a little ahead of the round itself: turning or under way, the dot has moved on less by then)
    if (this.gunN % 6 === 0) g.campaign.noise(pl.pos, 400, true);
  }
  // What a line from the air meets first: the ground and what stands on it, or the water over it (which nothing solid stands for:
  // without this the guns were laid on the bed of the sea, and struck far beyond the dot).
  meets(o, d, max) {
    const W = this.game.world, h = this.game.physics.raycast(o, d, max, seeThrough); if (d.y > -1e-4) return h;
    const t = h ? h.t : max, L = W.waterLevel(o.x + d.x * t, o.z + d.z * t), k = (o.y - L) / -d.y;
    return L > o.y + d.y * t && k > 0 && k < t && W.waterLevel(o.x + d.x * k, o.z + d.z * k) === L ? { t: k, normal: null, wet: true } : h;
  }
  // The gun laid on what is under the dot: from the nose to where the pilot's line of sight ends, or to the man or the machine
  // it passes over on the way (the gun sits lower than the eye, so the two lines only meet at the one distance).
  lay(foes) {
    const g = this.game, C = g.camera.position, o = _v.set(this.pos.x - Math.sin(this.yaw) * 2.2, this.pos.y + 0.95, this.pos.z - Math.cos(this.yaw) * 2.2), d = g.camera.getWorldDirection(_d);
    const h = this.meets(_w.copy(C).addScaledVector(d, 12), d, 900); let t = 12 + (h ? h.t : 900); // (from beyond the helicopter: what is behind it is not in the way)
    const near = (x, y, z, r) => { const ax = x - C.x, ay = y - C.y, az = z - C.z, k = ax * d.x + ay * d.y + az * d.z; if (k > 16 && k < t && ax * ax + ay * ay + az * az - k * k < r * r) t = k; };
    if (foes) { for (const a of g.actors) if (a.alive && !a.isPlayer && !a.mate) near(a.pos.x, a.pos.y + 0.9, a.pos.z, 1.3); for (const m of g.campaign.helis) if (m !== this && !m.dead) near(m.pos.x, m.pos.y + 1.8, m.pos.z, 3); }
    const dir = _w.copy(C).addScaledVector(d, t).sub(o), far = dir.length(); dir.divideScalar(far); return { o, dir, far };
  }
  // Where the dot goes: the middle of the screen, unless something nearer stands before the gun itself (a ridge, a roof just
  // under the line of sight). Then it lies on that, as it is where the rounds will strike. In shares of half the screen.
  dot(dt) {
    const D = this.dotAt || (this.dotAt = { x: 0, y: 0, tx: 0, ty: 0, n: 0 });
    if ((D.n = (D.n + 1) % 3) === 1) {
      const { o, dir, far } = this.lay(false), h = this.meets(o, dir, far); D.tx = D.ty = 0;
      if (h && far - h.t > Math.max(3, far * 0.06)) { const p = dir.multiplyScalar(h.t).add(o).project(this.game.camera); if (p.z < 1) { D.tx = clamp(p.x, -0.9, 0.9); D.ty = clamp(p.y, -0.9, 0.9); } }
    }
    D.x = damp(D.x, D.tx, 18, dt); D.y = damp(D.y, D.ty, 18, dt); return D;
  }

  // How it sits in the air: nose down to gather speed and up to shed it, banked into turns and slips.
  pose(dt, vF = 0, vS = 0) {
    const m = this.mesh, mine = !!this.rider && this.rider.isPlayer || !!this.auto, H = mine ? AGILE : ENEMY;
    if (dt > 0 && !this.dead) {
      const aF = (vF - (this.lastF || 0)) / dt; this.lastF = vF;
      let p = 0, r = 0;
      if (!this.landed) {
        p = clamp(-vF / H.fwd * 0.2 - aF * (mine ? 0.011 : 0.018), -0.42, 0.3);
        r = clamp(-vS / H.side * (mine ? 0.34 : 0.22) + this.yawRate * this.speed * 0.012, -0.5, 0.5);
        if (this.falling) { p = 0.15; r = 0.35; }
      }
      this.pitch = damp(this.pitch, p, mine ? 5.5 : 2.6, dt); this.roll = damp(this.roll, r, mine ? 6 : 2.6, dt);
      this.spin += this.rpm * Math.PI * 2 * 5.2 * dt;
    }
    m.root.position.copy(this.pos); m.root.rotation.set(0, this.yaw, 0);
    m.body.rotation.set(this.pitch, 0, this.roll, 'YXZ');
    m.main.rotation.y = this.spin;
    m.tail.rotation.x = this.spin * 4.6;
    this.poseCrew(dt);
    const blur = clamp((this.rpm - 0.35) * 1.6, 0, 1);
    for (const b of m.blades) { b.visible = blur < 0.75; b.rotation.z = (1 - this.rpm) * -0.05 + (this.landed ? 0 : 0.03); }
    discMat.opacity = 0.28 * blur; m.disc.visible = m.tdisc.visible = blur > 0.02 && !this.dead;
    const hot = !!(this.firing || this.efiring) && !this.dead; /* (a plain false: left undefined it is still drawn, where it last was) */ for (const f of m.fires) if ((f.visible = hot && Math.random() < 0.8)) { f.rotation.z = Math.random() * 6.28; const k = 0.75 + Math.random() * 0.5; f.scale.set(k, k, 0.7 + Math.random() * 0.7); } // (never twice the same)
    if (this.shattered) m.root.visible = false;
    this.tilt = this.pitch; this.lean = this.roll;
  }

  readout(alt) {
    if (TOUCH) return; // (a phone does not show it: style.css)
    Helicopter.hudOn = true;
    if (!this.ret) { this.ret = document.createElement('div'); this.ret.className = 'heliret'; document.getElementById('hud').appendChild(this.ret); }
    this.ret.style.display = this.landed ? 'none' : 'block';
    const el = hud(), deg = (((-this.yaw * 180 / Math.PI) % 360) + 360) % 360;
    el.style.display = 'block';
    const warn = (this.hp < 40 ? ' <em>DAMAGE</em>' : '') + (this.warn === 3 ? ' <em class="blink">MISSILE LAUNCH — GET LOW</em>' : this.warn === 2 ? ' <em class="blink">LOCKED</em>' : this.warn === 1 ? ' <em>RADAR — LOCKING ON</em>' : '');
    const status = padKeys(touchKeys(this.rpm < 0.92 ? `ROTOR ${Math.round(this.rpm * 100)}% &nbsp; <b>spooling up</b>` : this.landed ? '<b>Space</b> lift off &nbsp; <b>E</b> get out' : '<b>W/S</b> speed &nbsp; <b>A/D</b> slide &nbsp; <b>Space/C</b> up/down &nbsp; <b>Shift</b> fast &nbsp; <b>LMB</b> gun &nbsp; <b>E</b> bail out'));
    el.innerHTML = `<span>ALT <b>${Math.max(0, Math.round(alt))}</b> m</span><span>VS <b>${this.vel.y >= 0 ? '+' : ''}${this.vel.y.toFixed(1)}</b></span><span>HDG <b>${String(Math.round(deg) % 360).padStart(3, '0')}</b></span><span>AIRFRAME <b>${Math.max(0, Math.round(this.hp))}%</b></span><span>GUN <b>${this.over ? 'HOT' : Math.round((1 - this.heat) * 100) + '%'}</b></span>${warn}<p>${status}</p>`;
  }
  static hideHud() { if (!Helicopter.hudOn) return; Helicopter.hudOn = false; if (hudEl) hudEl.style.display = 'none'; for (const r of document.querySelectorAll('.heliret')) r.style.display = 'none'; }

  // left alone: wind the rotor down, settle, sit there solid
  idle(dt) {
    const c = this.game.camera.position, dx = this.pos.x - c.x, dz = this.pos.z - c.z;
    this.mesh.root.visible = !this.shattered && (this.passing && !this.landed || dx * dx + dz * dz < Math.min(600, this.game.scene.fog.far + 60) ** 2);
    if (this.parked && this.rpm <= 0 && !this.dead && !this.ai) return;
    this.update(dt, null);
    if (!this.dead && this.landed && !this.parked && !this.ai) this.park();
  }
}
