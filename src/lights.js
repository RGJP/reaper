// Every light can be shot out: each lamp head of a floodlight, the tubes and bulbs on the ceilings
// indoors, the searchlights on the towers, the lamps along a runway and all over an oil rig, a guard's
// weapon light, a vehicle's headlights and a helicopter's searchlight. Each is a small box a round can
// strike (or a blast close by can break); then it goes dark for good, with a pop of glass the guards
// close by hear.
import * as THREE from 'three';
import { seeThrough } from './physics.js';

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _l = new THREE.Vector3();
const darkMat = new THREE.MeshLambertMaterial({ color: '#2b2c2a' }); // a dead lens or tube
const HEADS = [-0.5, 0, 0.5]; // a floodlight's three lamp heads, across its bar (see props.floodlight)

// where a ray (o, unit d) enters a box of half sizes h turned yaw about its centre c, or -1
function rayBox(o, d, c, yaw, h, maxT) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const lo = [cs * ox - sn * oz, oy, sn * ox + cs * oz], ld = [cs * d.x - sn * d.z, d.y, sn * d.x + cs * d.z], hh = [h.x, h.y, h.z];
  let t0 = 0, t1 = maxT;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(lo[i]) > hh[i]) return -1; continue; }
    let a = (-hh[i] - lo[i]) / ld[i], b = (hh[i] - lo[i]) / ld[i];
    if (a > b) { const s = a; a = b; b = s; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return -1;
  }
  return t0;
}

export class Lights {
  constructor(game, campaign) {
    this.g = game; this.c = campaign;
    const W = game.world;
    this.fixed = W.lights || (W.lights = []); // the ceiling lights, which the interiors add as rooms are furnished
    // the floodlights' heads
    for (const l of W.lamps || []) {
      l.heads = HEADS.length;
      const fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw), rx = Math.cos(l.yaw), rz = -Math.sin(l.yaw);
      for (const x of HEADS) {
        this.fixed.push({
          kind: 'flood', lamp: l, yaw: l.yaw, h: new THREE.Vector3(0.21, 0.2, 0.15), r: 0.33,
          c: new THREE.Vector3(l.x + rx * x - fx * 0.09, l.y + 0.03, l.z + rz * x - fz * 0.09),
          lens: new THREE.Vector3(l.x + rx * x - fx * 0.021, l.y - 0.003, l.z + rz * x - fz * 0.021),
        });
        (l.hs || (l.hs = [])).push(this.fixed[this.fixed.length - 1]); // (lamps.js: which of the three are still lit)
      }
    }
    for (const l of campaign.sweep.list) this.fixed.push(l.L = { kind: 'sweep', lamp: l, yaw: 0, c: new THREE.Vector3(l.x, l.y, l.z), h: new THREE.Vector3(0.34, 0.34, 0.34), r: 0.59 });
    if (W.rigs) W.rigs.dots(this.fixed); // (a runway's come with it: airbase.js)
  }

  // the first light a ray strikes before maxT: { L, t } (L is the light, or a guard or a helicopter)
  rayHit(o, d, maxT) {
    let best = null, bt = maxT;
    for (const L of this.fixed) {
      if (L.dead) continue;
      _v.subVectors(L.c, o); const t = _v.dot(d);
      if (t < -L.r || t > bt + L.r || _v.lengthSq() - t * t > L.r * L.r) continue;
      const h = rayBox(o, d, L.c, L.yaw, L.h, bt);
      if (h >= 0 && h < bt) { bt = h; best = L; }
    }
    // a guard's weapon light: the lens at the rifle's muzzle
    for (const b of this.g.bots) {
      if (!b.lamp || !b.lamp.visible || b.lampDead || !b.model.root.visible) continue;
      _v.set(b.pos.x - o.x, b.pos.y + 1.2 - o.y, b.pos.z - o.z); const t = _v.dot(d);
      if (t < -2 || t > bt + 2 || _v.lengthSq() - t * t > 4) continue;
      b.lamp.children[0].getWorldPosition(_l);
      const h = rayBox(o, d, _l, 0, LENS, bt);
      if (h >= 0 && h < bt) { bt = h; best = { kind: 'torch', bot: b }; }
    }
    // a vehicle's headlights
    for (const v of (this.c.traffic && this.c.traffic.list) || []) {
      if (!v.lamps || !v.mesh.root.visible || !v.lamps.some((b) => b.visible)) continue;
      _v.set(v.pos.x - o.x, v.pos.y + 1 - o.y, v.pos.z - o.z); const t = _v.dot(d);
      if (t < -5 || t > bt + 5 || _v.lengthSq() - t * t > 25) continue;
      for (const b of v.lamps) { if (!b.visible) continue; b.getWorldPosition(_l); const h = rayBox(o, d, _l, v.yaw, HEADLAMP, bt + 0.2); if (h >= 0 && h < bt + 0.2) { bt = Math.min(bt, h); best = { kind: 'head', v, b }; } }
    }
    // a base's generator: its housing (enough rounds into it and it goes up: campaign.js blowGen)
    for (const gn of this.g.world.gens || []) {
      if (gn.dead) continue;
      _l.set(gn.x, gn.y + 1.15, gn.z); _v.subVectors(_l, o); const t = _v.dot(d);
      if (t < -3 || t > bt + 3 || _v.lengthSq() - t * t > 5) continue;
      const h = rayBox(o, d, _l, -(gn.yaw || 0), GEN, bt + 0.05);
      if (h >= 0 && h < bt + 0.05) { bt = h; best = { kind: 'gen', gn }; }
    }
    // a helicopter's searchlight, under its nose
    for (const hl of this.c.helis || []) {
      if (!hl.search || !hl.search.visible || hl.searchDead) continue;
      const h = rayBox(o, d, hl.search.position, 0, SEARCH, bt);
      if (h >= 0 && h < bt) { bt = h; best = { kind: 'search', heli: hl }; }
    }
    return best ? { L: best, t: bt } : null;
  }

  // shot out (or blown out): dark for good
  hit(L, point, quiet = false) {
    const g = this.g;
    if (L.kind === 'gen') { // sparks and a clang; the last round sets it off
      const gn = L.gn; if (gn.dead) return;
      if (point) { this.g.effects.burst(point, null, 0xffd27a, 7); this.g.effects.impact && this.g.effects.impact(point, null, 'metal'); }
      if (--gn.hp <= 0) this.c.blowGen(gn); else if (point) this.c.noise(point, 9);
      return;
    }
    if (L.kind === 'torch') { L.bot.lampDead = true; L.bot.lamp.visible = false; if (L.bot.shout && L.bot.alive) L.bot.shout(['My light!', 'Lost my light!', 'Light\'s out!']); }
    else if (L.kind === 'search') { L.heli.searchDead = true; L.heli.search.visible = false; }
    else if (L.kind === 'head') { L.b.dead = true; L.b.visible = false; for (const b of L.v.lamps) b.userData.real = !b.dead && (b === L.v.lamps[0] || L.v.lamps[0].dead); } // (one real light between the two: the other's, now)
    else {
      if (L.dead) return;
      L.dead = true;
      if (L.kind === 'dot') { L.show(false); if (L.shell) { g.scene.add(L.husk = new THREE.Mesh(new THREE.SphereGeometry(L.shell, 8, 5), darkMat)); L.husk.position.copy(L.c); } }
      else if (L.kind === 'sweep') { if (L.lamp.head) { L.husk = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.02, 18).rotateX(Math.PI / 2), darkMat); L.husk.position.z = 0.034; L.lamp.head.add(L.husk); } }
      else {
      const geo = L.kind === 'flood' ? new THREE.BoxGeometry(0.36, 0.26, 0.022) : L.kind === 'bulb' ? new THREE.SphereGeometry(L.br * 1.1, 8, 6) : new THREE.BoxGeometry(...L.cover);
      const m = new THREE.Mesh(geo, darkMat);
      if (L.kind === 'flood') { m.position.copy(L.lens); m.rotation.set(-0.4, L.yaw, 0, 'YXZ'); L.lamp.heads--; this.c.lamps.refresh(L.lamp); }
      else m.position.copy(L.at);
      g.scene.add(m); L.husk = m;
      }
    }
    if (point) {
      if (point.distanceToSquared(g.camera.position) < 250 * 250) { g.effects.burst(point, null, 0xfff1c4, 9); g.effects.burst(point, null, 0xbfd8de, 6); }
      g.audio.glass(point, quiet ? 0.5 : 0.8);
      this.c.noise(point, L.kind === 'flood' ? 10 : 7); // the pop of the glass: the closest guards hear it
    }
  }

  // a base's power cut (on false) or back: its ceiling tubes and bulbs dark, or lit again (those not shot out)
  power(p, on) {
    const W = this.g.world;
    if (!this.powerMap) { // each fixed light's base, from the building it hangs in
      this.powerMap = new Map();
      for (const L of this.fixed) {
        if (L.lamp) { L.poi = L.lamp.poi; continue; } if (!L.at) continue; // (it knows its own)
        const h = W.houses.find((h) => L.at.x > h.minX && L.at.x < h.maxX && L.at.z > h.minZ && L.at.z < h.maxZ && L.at.y > h.y0 && L.at.y < (h.top ?? h.tall));
        L.poi = h && h.poi;
      }
    }
    for (const L of this.fixed) {
      if (L.poi !== p || !L.at) continue;
      if (!on && !L.dead && !L.off) {
        const geo = L.kind === 'bulb' ? new THREE.SphereGeometry(L.br * 1.1, 8, 6) : new THREE.BoxGeometry(...L.cover);
        L.off = new THREE.Mesh(geo, darkMat); L.off.position.copy(L.at); this.g.scene.add(L.off);
      } else if (on && L.off) { L.off.removeFromParent(); L.off.geometry.dispose(); L.off = null; }
    }
  }
  revive(L) { if (!L.dead || L.gone) return; L.dead = false; if (L.kind === 'dot') L.show(true); if (L.husk) { L.husk.removeFromParent(); L.husk.geometry.dispose(); L.husk = null; } if (L.kind === 'flood') { L.lamp.heads++; this.c.lamps.refresh(L.lamp); } }
  // new tubes and lamps for everything broken at a base
  mend(p) {
    this.power(p, true);
    for (const L of this.fixed) if (L.poi === p) this.revive(L);
  }
  // a blast breaks the lights close to it
  blast(at, k = 1) {
    const r = 3.5 * Math.min(1.5, k), r2 = r * r;
    for (const L of this.fixed) if (!L.dead && L.c.distanceToSquared(at) < r2) {
      _o.copy(at); _d.subVectors(L.c, at); const dl = _d.length();
      if (dl > 0.01) { _d.divideScalar(dl); const h = this.g.physics.raycast(_o, _d, dl - 0.3, seeThrough); if (h) continue; } // a wall in between keeps it
      this.hit(L, L.c, true);
    }
  }
}
const GEN = new THREE.Vector3(1.78, 0.95, 0.85), LENS = new THREE.Vector3(0.07, 0.07, 0.07), SEARCH = new THREE.Vector3(0.3, 0.3, 0.3), HEADLAMP = new THREE.Vector3(0.14, 0.14, 0.14);
