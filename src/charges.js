// C4: a demolition block that stays wherever it is put. Within arm's reach it goes exactly where he looks; thrown, it sticks to the
// first thing it meets: a wall, a tree, a parked truck or one on the road, a helicopter, a boat, a man. What it is on carries it along.
// DETONATE (K) sets off everything planted, one a beat after another. What that does to the place itself: wreckage.js.
import * as THREE from 'three';
import { makeC4 } from './gear.js';
import { SIZE } from './character.js';

export const C4S = 10; // carried at every insertion
const ARM = 2.6, SPEED = 18, LIFT = 3, G = 16, BEAT = 0.13;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _n3 = new THREE.Matrix3(), ray = new THREE.Raycaster();
ray.layers.enableAll();
const parked = (c) => c.kind === 'vehicle' || !!(c.rail || c.banister); // (their true shapes are looked at instead)

export class Charges {
  constructor(game, campaign) { this.g = game; this.c = campaign; this.list = []; }
  get count() { return this.list.length; }

  // everything that moves and could have one on it
  *movers() {
    const g = this.g, bike = g.player.bike;
    for (const v of this.c.vehicles) if (!v.dead) yield { what: v.boat ? 'boat' : v.heli ? 'heli' : 'car', v, root: v.mesh.root, pos: v.pos };
    for (const v of this.c.traffic.list) if (v.state !== 'wreck' && v.state !== 'gone' && !(v.visit && v.visit.lent)) yield { what: 'traffic', v, root: v.mesh.root, pos: v.pos };
    if (bike) yield { what: 'bike', v: bike, root: bike.mesh.root, pos: bike.pos };
  }
  // The first thing on a line: { t, point, normal, host } or null
  // (solid: what stands in the way, asked in another manner; past: his teammate is not in it)
  cast(o, d, len, solid = null, past = false) {
    const g = this.g; let best = null; const h = solid ? solid() : g.physics.raycast(o, d, len, parked); if (h) best = { t: h.t, point: h.point.clone(), normal: h.normal.clone(), host: null };
    for (const q of this.movers()) {
      if (!q.root.parent || !q.root.visible) continue; _a.subVectors(q.pos, o); const along = Math.max(0, Math.min(len, _a.dot(d))); if (_a.addScaledVector(d, -along).lengthSq() > 64) continue;
      q.root.updateWorldMatrix(true, true); ray.set(o, d); ray.near = 0; ray.far = best ? best.t : len;
      q.root.traverseVisible((m) => {
        if (!m.isMesh || m.isSkinnedMesh || !m.geometry.attributes.normal || m.material.transparent) return; const hits = []; m.raycast(ray, hits);
        for (const k of hits) if (k.distance <= ray.far && k.face) { ray.far = k.distance; const n = k.face.normal.clone().applyNormalMatrix(_n3.getNormalMatrix(m.matrixWorld)); if (n.dot(d) > 0) n.negate(); best = { t: k.distance, point: k.point.clone(), normal: n, host: { ...q, obj: m } }; }
      });
    }
    for (const a of g.actors) {
      if (a.isPlayer || past && (a.mate || !a.alive) || a.mode !== 'ground' || !a.model.root.visible || a.reserve) continue; const k = a.rayHit(o, d, best ? best.t : len); if (!k) continue;
      const p = o.clone().addScaledVector(d, k.t), n = a.alive ? new THREE.Vector3(p.x - a.pos.x, 0, p.z - a.pos.z).normalize() : new THREE.Vector3(0, 1, 0); if (n.lengthSq() < 0.5) n.copy(d).negate();
      if (a.alive) { p.x = a.pos.x + n.x * 0.2; p.z = a.pos.z + n.z * 0.2; p.y = Math.min(p.y, a.pos.y + (a.flat ? 0.4 : a.crouch ? 1.0 : 1.35)); }
      best = { t: k.t, point: p, normal: n, host: { what: 'man', v: a, obj: a.model.torso, pos: a.pos } };
    }
    return best;
  }
  // what is within arm's reach under the crosshair
  near(pl) {
    const cam = this.g.camera; cam.getWorldDirection(_d); pl.eye(_b); const back = Math.max(0, _a.subVectors(_b, cam.position).dot(_d)); _b.copy(cam.position).addScaledVector(_d, back);
    const h = this.cast(_b.clone(), _d.clone(), ARM); return h && h.host && h.host.v === pl.ride ? null : h;
  }
  start(pl, p, v) { this.c.throwStart(pl, p, v); this.g.camera.getWorldDirection(v).multiplyScalar(SPEED); v.y += LIFT; }

  use(pl) {
    const g = this.g; if (pl.c4s <= 0) return; pl.c4s--; const k = makeC4(); k.group.scale.setScalar(SIZE); g.scene.add(k.group); k.cover.rotation.x = -2.0;
    const halo = new THREE.Sprite(this.c.glowMat.clone()); halo.material.color.set('#ff2a12'); halo.scale.setScalar(0.09); k.led.add(halo); k.led.material = k.on;
    const q = { k, halo, v: null, host: null, local: new THREE.Matrix4(), n: new THREE.Vector3(0, 1, 0), pos: k.group.position, at: 0, blink: g.time }; this.list.push(q);
    const h = this.near(pl); pl.fireCd = Math.max(pl.fireCd, 0.5); pl.knifeT = 0.35;
    if (h) this.stick(q, h); else { q.v = new THREE.Vector3(); this.start(pl, q.pos, q.v); k.group.rotation.set(0.6, pl.yaw, 0, 'YXZ'); g.audio.swing(); }
  }
  stick(q, h) {
    const g = this.g, n = q.n.copy(h.normal).normalize(); q.v = null; q.host = h.host;
    if (n.y > 0.8) { g.camera.getWorldDirection(_z).negate(); _z.y = 0; } else _z.set(0, -1, 0); // (read from where he stands, or upright)
    _z.addScaledVector(n, -_z.dot(n)); if (_z.lengthSq() < 1e-4) _z.set(1, 0, 0).addScaledVector(n, -n.x); _z.normalize(); _x.crossVectors(n, _z);
    q.k.group.quaternion.setFromRotationMatrix(_m.makeBasis(_x, n, _z)); q.pos.copy(h.point).addScaledVector(n, 0.004); q.k.group.updateMatrixWorld(true);
    if (h.host) { h.host.obj.updateWorldMatrix(true, false); q.local.copy(h.host.obj.matrixWorld).invert().multiply(q.k.group.matrixWorld); }
    g.audio.charge('key', q.pos, 1); g.audio.charge('switch', q.pos, 0.8); this.c.noise(q.pos, 5);
  }
  lost(h) { const v = h.v; return h.what === 'man' ? v.mode === 'off' || !v.model.root.parent : h.what === 'traffic' ? v.state === 'wreck' || v.state === 'gone' || !!(v.visit && v.visit.lent) : h.what === 'bike' ? this.g.player.bike !== v : v.dead || !h.root.parent; }
  held(q) { return !!this.g.physics.raycast(_a.copy(q.pos).addScaledVector(q.n, 0.1), _d.copy(q.n).negate(), 0.3); } // (what it was put on is still there)
  drop(q) { q.host = null; q.v = new THREE.Vector3(); }

  detonate() {
    const g = this.g; if (!this.list.length || this.list.some((q) => q.at)) return; g.audio.charge('switch', g.player.pos, 1);
    [...this.list].forEach((q, i) => { q.at = g.time + 0.12 + i * BEAT; });
  }
  update(dt) {
    const g = this.g, pl = g.player; if (pl.alive && !g.recon.busy && g.input.hit('KeyK')) this.detonate();
    const look = (this.lookT = (this.lookT || 0) - dt) <= 0; if (look) this.lookT = 0.3;
    for (const q of [...this.list]) {
      if (q.at && g.time >= q.at) { this.list.splice(this.list.indexOf(q), 1); q.k.group.removeFromParent(); this.free(q); this.blow(q, { dig: true }); continue; }
      if (q.host && this.lost(q.host)) this.drop(q); else if (look && !q.v && !q.host && !this.held(q)) this.drop(q); // (a cage door swung open, a tank gone up: it does not hang in the air)
      if (q.v) {
        q.v.y -= G * dt; const sp = q.v.length(); if (sp > 1e-3) { const h = this.cast(q.pos.clone(), _d.copy(q.v).divideScalar(sp).clone(), sp * dt + 0.06); if (h) this.stick(q, h); else { q.pos.addScaledVector(q.v, dt); if (sp > 2) q.k.group.rotateX(dt * 7); } }
        if (q.pos.y < -90) { this.list.splice(this.list.indexOf(q), 1); q.k.group.removeFromParent(); this.free(q); continue; }
      }
      q.halo.visible = (g.time - q.blink) % 1.2 < 0.14; q.k.led.material = q.halo.visible ? q.k.on : q.k.off; q.k.group.visible = q.pos.distanceToSquared(g.camera.position) < 70 * 70;
    }
  }
  // once all that moves has moved
  follow() { for (const q of this.list) if (q.host) { q.host.obj.updateWorldMatrix(true, false); _m.multiplyMatrices(q.host.obj.matrixWorld, q.local); _m.decompose(q.pos, q.k.group.quaternion, _s); q.n.set(0, 1, 0).applyQuaternion(q.k.group.quaternion); } }
  free(q) { q.halo.material.dispose(); q.k.dispose(); }
  clear() { for (const q of this.list) { q.k.group.removeFromParent(); this.free(q); } this.list.length = 0; }

  // (shell: a mortar round, coming down on it instead of planted: airsupport.js)
  blow(q, { radius = 9, power = 280, shell = false, dig = false } = {}) { // (dig: on the ground, it leaves a crater, that much of a charge's)
    const g = this.g, C = this.c, p = q.pos.clone().addScaledVector(q.n, 0.15), h = q.host, flat = (o) => Math.hypot(o.x - p.x, o.z - p.z);
    if (h && h.what === 'heli') h.v.hit(9999, 'missile');
    for (const v of [...C.vehicles]) { if (v.dead) continue; if (v.car && (h && h.v === v || v.pos.distanceTo(p) < 3.6)) v.wreck(); else if (v.boat && (h && h.v === v || v.pos.distanceTo(p) < 5)) v.wreck(p); }
    const b = g.player.bike; if (b && (h && h.v === b || b.pos.distanceTo(p) < 3)) { if (g.player.ride === b) g.player.dismount(); g.effects.burst(b.pos.clone().setY(b.pos.y + 0.6), null, 0xffb060, 14); b.dispose(); g.player.bike = null; }
    for (const gn of g.world.gens || []) if (!gn.dead && Math.hypot(gn.x - p.x, gn.z - p.z) < 3.4 && Math.abs(gn.y + 1 - p.y) < 3) C.blowGen(gn);
    for (const a of C.alarms.list) if (!a.dead && (a.c.distanceTo(p) < 3.5 || flat(a.c) < 1.4 && p.y > a.pos.y - 1 && p.y < a.c.y + 1)) C.alarms.hit(a, a.c.clone());
    for (const m of g.mines.near(p.x, p.z, 7)) if (Math.abs(m.y - p.y) < 6) g.mines.blow(m);
    this.targets(p, shell);
    g.wreckage.blast(p, shell, !h && q.n.y > 0.5 ? +dig : 0);
    C.explode(p, radius, power);
    for (const o of this.list) if (!o.v && !o.host && o.pos.distanceTo(p) < 25 && !this.held(o)) this.drop(o); // (what it was on has gone)
  }
  // objectives that are there to be blown up: a charge on one does it, however it got there
  targets(p, quiet = false) {
    const C = this.c, box = new THREE.Box3();
    for (const b of C.bases) for (const t of b.tasks) {
      if (b.cleared || !t.plant || t.done || t.armed || t.kind === 'heli') continue; let hit = null;
      if (t.kind === 'comms') hit = this.g.world.toc.in(p, 1.2) && p.y > t.pos.y - 1 && p.y < t.pos.y + 7;
      else for (const o of t.parts || [t]) if (!o.gone && (o.mesh ? box.setFromObject(o.mesh).distanceToPoint(p) < 2 : o.pos.distanceTo(p) < (t.reach || 3))) { hit = o; break; }
      if (!hit) continue;
      if (t.after && !t.after.done) { if (!quiet) this.g.hud.toast(`First: ${t.after.label}`, 2.5); continue; }
      if (t.hit) { t.hit(hit, this.g); continue; } // (one of several that sink her: warship.js)
      if (hit.pos && hit !== t) t.pos = hit.pos; C.goUp(t, t.pos); C.finish(t);
    }
  }
}
