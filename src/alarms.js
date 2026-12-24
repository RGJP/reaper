// Every base has an alarm post: a steel pole with a siren horn and a red beacon on top. The beacon
// blinks slowly the whole time, so the post can be found and shot out before anything starts. Once
// it is wrecked the base cannot sound the alarm (no siren, no reinforcements, no helicopter). Shoot it
// while it is wailing and the siren dies with it.
import * as THREE from 'three';
import { softGlow, LIGHT_MATS } from './lamps.js';
import { LANE } from './bases.js';
import { dress } from './surface.js';

const POLE = 4.2; // height of the horn
let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    pole: dress(new THREE.MeshLambertMaterial({ color: '#5d6266' }), 'paint', { tile: 0.8 }),
    box: dress(new THREE.MeshLambertMaterial({ color: '#8a8f78' }), 'paint', { tile: 0.8 }),
    horn: dress(new THREE.MeshLambertMaterial({ color: '#3a3d3f' }), 'paint', { tile: 0.8 }),
    lensOff: new THREE.MeshLambertMaterial({ color: '#4a1410' }),
    glow: new THREE.SpriteMaterial({ map: softGlow(), color: '#ff2a12', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }),
  };
  LIGHT_MATS.add(mats.glow);
  return mats;
}

const RING = 60; // the siren goes on at least this long, and then for as long as they are fighting or hunting him
export class Alarms {
  constructor(game, campaign) {
    this.g = game; this.c = campaign; this.list = [];
    const M = materials(), P = game.physics, W = game.world;
    for (const b of campaign.bases) {
      const spot = this.findSpot(b);
      if (!spot) continue;
      const { x, z } = spot, y = P.groundAt(x, z, W.heightAt(x, z) + 6, 0.3);
      const root = new THREE.Group(); root.position.set(x, y, z);
      const add = (geo, mat, px, py, pz, parent = root) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = true; parent.add(m); return m; };
      add(new THREE.CylinderGeometry(0.07, 0.09, POLE, 8), M.pole, 0, POLE / 2, 0);
      add(new THREE.BoxGeometry(0.5, 0.08, 0.5), M.pole, 0, 0.04, 0); // base plate
      add(new THREE.BoxGeometry(0.3, 0.42, 0.18), M.box, 0, 1.35, 0.12); // the control box, with its switch
      add(new THREE.BoxGeometry(0.06, 0.1, 0.04), M.horn, 0.06, 1.38, 0.23);
      const head = new THREE.Group(); head.position.y = POLE; root.add(head);
      add(new THREE.BoxGeometry(0.34, 0.26, 0.34), M.box, 0, 0, 0, head);
      for (let i = 0; i < 2; i++) { // two horns, back to back
        const h = add(new THREE.CylinderGeometry(0.2, 0.08, 0.42, 12, 1, true), M.horn, 0, 0, i ? 0.36 : -0.36, head);
        h.rotation.x = i ? Math.PI / 2 : -Math.PI / 2; h.material = M.horn;
      }
      const lensMat = new THREE.MeshBasicMaterial({ color: '#ff2a12', toneMapped: false });
      const lens = add(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 12), lensMat, 0, 0.22, 0, head);
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), M.horn, 0, 0.14, 0, head);
      const halo = new THREE.Sprite(M.glow.clone()); LIGHT_MATS.add(halo.material);
      halo.position.set(0, 0.24, 0); halo.scale.setScalar(1.6); halo.renderOrder = 62; head.add(halo);
      game.scene.add(root);
      P.add({ type: 'box', minX: x - 0.1, maxX: x + 0.1, minY: y, maxY: y + POLE - 0.2, minZ: z - 0.1, maxZ: z + 0.1, kind: 'static', keep: true });
      const a = { base: b, root, head, lens, lensMat, halo, pos: new THREE.Vector3(x, y, z), c: new THREE.Vector3(x, y + POLE + 0.05, z), r: 0.42, dead: false, phase: Math.random() * 3, fall: 0, seen: false };
      b.alarm = a; this.list.push(a);
    }
  }

  // Somewhere clear in the middle of the base, by the crossing of its lanes.
  findSpot(b) {
    const P = this.g.physics, W = this.g.world, p = b.poi;
    const tries = [];
    for (const r of [LANE + 1.2, LANE + 2.5, LANE + 4, 9, 12]) for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) tries.push([p.x + sx * r, p.z + sz * r]);
    for (const [x, z] of tries) {
      const y = W.heightAt(x, z);
      if (!P.blockedAt(x, z, y + 0.2, 0.9) && Math.abs(P.groundAt(x, z, y + 3, 0.3) - y) < 0.6) return { x, z };
    }
    return null;
  }

  // the post a base would sound from, if it still can
  canSound(b) { return !b.alarm || !b.alarm.dead; }

  // A round through the horn or the beacon: sparks, a dead lens, the head knocked askew.
  hit(a, point) {
    if (a.dead) return;
    const g = this.g;
    a.dead = true;
    a.lensMat.color.set('#3a0c08'); a.halo.visible = false;
    g.effects.burst(point, null, 0xffd27a, 12); g.effects.burst(point, null, 0x8a8a84, 6);
    g.audio.metal(point); g.audio.stopSiren(a.base.poi);
    this.c.noise(a.c, 9); // a clang the closest guards will hear
    if (!(a.base.group && a.base.group.hot)) g.hud.toast('Alarm disabled', 2.2);
  }

  mend(b) { const a = b.alarm; if (!a || !a.dead) return; a.dead = a.seen = false; a.fall = a.sparks = 0; a.head.rotation.z = 0; a.head.position.x = 0; }

  update(dt) {
    const g = this.g, t = g.time, pl = g.player;
    for (const a of this.list) {
      // somebody switches it off once they have given up the hunt; with the base taken, it is off at once
      if (!a.dead && g.audio.sirenOn(a.base.poi)) {
        const gr = a.base.group;
        if (a.base.cleared || !gr || (t - gr.sirenAt > RING && !gr.hot && !(gr.searchUntil > t))) g.audio.stopSiren(a.base.poi, 5);
      }
      if (a.dead) {
        // knocked askew, sparking now and then for a while
        if (a.fall < 1) { a.fall = Math.min(1, a.fall + dt * 3); a.head.rotation.z = 0.5 * a.fall * a.fall; a.head.position.x = 0.08 * a.fall; }
        if ((a.spark = (a.spark ?? 0.5) + dt) > 1.6 + Math.random() * 3 && (a.sparks = (a.sparks || 0) + 1) < 14 && a.pos.distanceToSquared(pl.pos) < 90 * 90) { a.spark = 0; g.effects.burst(a.c, null, 0xffe0a0, 4); }
        // a guard walking past a wrecked alarm starts to wonder who did it
        if (!a.seen && a.base.group && !a.base.cleared) for (const s of a.base.group.members) {
          if (!s.alive || s.state !== 'calm' || s.pos.distanceToSquared(a.pos) > 9 * 9) continue;
          a.seen = true; s.investigate(a.pos, 3); break;
        }
        continue;
      }
      const near = a.pos.distanceToSquared(pl.pos) < 400 * 400;
      a.root.visible = near;
      if (!near) continue;
      // a slow blink, all the time; quick and urgent while the siren is going
      const wailing = g.audio.sirenOn && g.audio.sirenOn(a.base.poi);
      const cycle = wailing ? 0.5 : 2.2, k = ((t + a.phase) % cycle) / cycle, on = wailing ? Math.max(0, Math.sin(k * Math.PI * 2)) : k < 0.12 ? Math.sin(k / 0.12 * Math.PI) : 0;
      const cleared = a.base.cleared;
      const lvl = cleared ? 0 : on;
      a.lensMat.color.setRGB(0.25 + 0.75 * lvl, 0.04 + 0.12 * lvl, 0.03 + 0.05 * lvl);
      a.halo.material.opacity = lvl; a.halo.visible = lvl > 0.02;
      const d = Math.sqrt(a.c.distanceToSquared(g.camera.position));
      a.halo.scale.setScalar((wailing ? 2.8 : 2) * (1 + d / 60));
    }
  }

  // ray test for a bullet: distance along the ray to the post's head, or -1
  rayHit(origin, dir, maxT) {
    let best = null, bt = maxT;
    for (const a of this.list) {
      if (a.dead) continue;
      _v.copy(a.c).sub(origin);
      const t = _v.dot(dir);
      if (t < 0 || t > bt) continue;
      if (_v.lengthSq() - t * t < a.r * a.r) { bt = t; best = a; }
    }
    return best ? { a: best, t: bt } : null;
  }
}
const _v = new THREE.Vector3();
