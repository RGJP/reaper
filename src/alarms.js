// Every base has an alarm post: a steel mast with two horns and a red strobe on top (alarmpost.js). The strobe
// blinks slowly the whole time, so the post can be found and shot out before anything starts. Once
// it is wrecked the base cannot sound the alarm (no siren, no reinforcements, no helicopter). Shoot it
// while it is wailing and the siren dies with it. Or walk up to the mast and cut its cable: as dead, and nobody hears it or
// sees anything wrong with it. It runs on the base's own power: with that cut, at the switch, by an EMP or
// with the generator blown up, it is as dead, strobe and all, until somebody has the power back on.
import * as THREE from 'three';
import { LIGHT_MATS } from './lamps.js';
import { LANE } from './bases.js';
import { POLE, alarmShapes } from './alarmpost.js';
import { lodded } from './lod.js';
import { vertexMat } from './merge.js';
import { buzz } from './haptics.js';

// The strobe's glare: a tight red heart and a soft fall-off round it. Laid over what is behind it, not added to it: red added to a
// bright sky is still a bright sky, and by day nobody saw it blink.
let glow = null; const glare = () => {
  if (glow) return glow;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 24; i++) { const r = i / 24, a = Math.min(1, 1.15 * Math.exp(-((r / 0.2) ** 2)) + 0.42 * Math.exp(-r * 3.2) * (1 - r) ** 2), hot = Math.exp(-((r / 0.08) ** 2)); gr.addColorStop(r, `rgba(255,${30 + 120 * hot | 0},${16 + 90 * hot | 0},${a.toFixed(4)})`); }
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  return glow = new THREE.SpriteMaterial({ map, color: new THREE.Color(1.8, 1.8, 1.8), depthWrite: false, transparent: true, fog: false });
};

const HAND = 1.5, SNIPS = [0.75, 1.3, 1.75]; export const CUT_TIME = 2; // how near the mast he has to be; the cutters' bites, and seconds it takes
const RING = 60; // the siren goes on at least this long, and then for as long as they are fighting or hunting him
export class Alarms {
  constructor(game, campaign) {
    this.g = game; this.c = campaign; this.list = [];
    const S = alarmShapes(), P = game.physics, W = game.world;
    for (const b of campaign.bases) {
      const spot = this.findSpot(b);
      if (!spot) continue;
      const { x, z } = spot, y = P.groundAt(x, z, W.floorAt(x, z) + 6, 0.3);
      const root = new THREE.Group(); root.position.set(x, y, z);
      const part = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
      lodded(part(S.post, vertexMat, root)); const head = new THREE.Group(); head.position.y = POLE; root.add(head); lodded(part(S.head, vertexMat, head));
      const lensMat = new THREE.MeshLambertMaterial({ color: '#c4190e', emissive: '#ff0e06', emissiveIntensity: 0, transparent: true, opacity: 0.86, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }), lens = part(S.dome, lensMat, head); lens.castShadow = false;
      const halo = new THREE.Sprite(glare().clone()); LIGHT_MATS.add(halo.material);
      halo.position.set(0, 0.28, 0); halo.scale.setScalar(1.6); halo.renderOrder = 58.6; head.add(halo);
      game.scene.add(root);
      P.add({ type: 'box', minX: x - 0.1, maxX: x + 0.1, minY: y, maxY: y + POLE - 0.2, minZ: z - 0.1, maxZ: z + 0.1, kind: 'static', keep: true, mast: true });
      const a = { base: b, root, head, lens, lensMat, halo, pos: new THREE.Vector3(x, y, z), c: new THREE.Vector3(x, y + POLE + 0.05, z), r: 0.42, dead: false, phase: Math.random() * 3, fall: 0, seen: false };
      b.alarm = a; this.list.push(a);
    }
  }

  // Somewhere clear in the middle of the base, by the crossing of its lanes.
  findSpot(b) {
    const P = this.g.physics, W = this.g.world, p = b.poi;
    if (b.sirenAt) return { x: p.x + b.sirenAt[0], z: p.z + b.sirenAt[1] };
    const tries = [];
    for (const r of [LANE + 1.2, LANE + 2.5, LANE + 4, 9, 12]) for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) tries.push([p.x + sx * r, p.z + sz * r]);
    for (const [x, z] of tries) {
      const y = W.heightAt(x, z);
      if (!P.blockedAt(x, z, y + 0.2, 0.9) && Math.abs(P.groundAt(x, z, y + 3, 0.3) - y) < 0.6) return { x, z };
    }
    return null;
  }

  // (a ship's goes down with her)
  sunk(b) { const s = this.g.world.ship; return !!s && s.down && s.poi === b.poi; }
  // the post a base would sound from, if it still can
  canSound(b) { return b.poi.power !== false && !this.sunk(b) && !(b.alarm && b.alarm.dead); }

  // A round through the horn or the beacon: sparks, a dead lens, the head knocked askew.
  hit(a, point) {
    if (a.dead) return;
    const g = this.g;
    a.dead = true;
    a.lens.geometry = alarmShapes().stump; a.lensMat.emissiveIntensity = 0; a.halo.visible = false;
    g.effects.burst(point, null, 0xffd27a, 12); g.effects.burst(point, null, 0x8a8a84, 6);
    g.audio.metal(point); g.audio.stopSiren(a.base.poi);
    this.c.noise(a.c, 9); // a clang the closest guards will hear
    if (!(a.base.group && a.base.group.hot)) g.hud.toast('Alarm disabled', 2.2);
  }

  // ---------------- by hand ----------------
  // The post he stands at, if there is anything left to do to it: no wall between, and not his back to it.
  near(pl) {
    for (const a of this.list) {
      if (a.dead || a.base.cleared || this.sunk(a.base)) continue; const dx = a.pos.x - pl.pos.x, dz = a.pos.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d > HAND || Math.abs(a.pos.y - pl.pos.y) > 1 || (-Math.sin(pl.yaw) * dx - Math.cos(pl.yaw) * dz) < d * 0.2) continue;
      const h = this.g.physics.raycast(_o.set(pl.pos.x, pl.pos.y + 1.2, pl.pos.z), _v.set(dx / d, 0, dz / d), d, null, false); if (!h || h.c && h.c.mast) return a;
    }
    return null;
  }
  // At it with the wire cutters, t seconds in: where the jaws are, and the sound of them. He is square to it, an arm's length off
  cutting(a, pl, t, dt) {
    const g = this.g, p = pl.pos, dx = a.pos.x - p.x, dz = a.pos.z - p.z, d = Math.max(0.01, Math.hypot(dx, dz)), at = a.at || (a.at = new THREE.Vector3()), ux = -dx / d, uz = -dz / d, box = uz > 0.35;
    const out = box ? 0.27 / uz : 0.09; at.set(a.pos.x + ux * out, a.pos.y + 1.36, a.pos.z + uz * out); // (from in front, at the cabinet on it: alarmpost.js)
    const want = out + 0.5, m = (d - want) * (1 - Math.exp(-8 * dt)); p.x += dx / d * m; p.z += dz / d * m; pl.vel.x = pl.vel.z = 0; pl.workAt = g.time; pl.workYaw = Math.atan2(-dx, -dz);
    for (const q of SNIPS) if (t >= q && t - dt < q) { g.audio.snip(at); buzz(9, { kind: 'tap', pri: 0 }); this.c.noise(at, 3); }
    let bite = 0; for (const n of SNIPS) if (t > n - 0.16 && t < n + 0.1) bite = t < n ? (t - n + 0.16) / 0.16 : 1 - (t - n) / 0.1;
    pl.task = { kind: 'fence', t: t / CUT_TIME, time: t, at, bite, fold: 0 };
  }
  // Its cable cut: the lamp goes out and that is all there is to see
  cut(a) {
    if (a.dead) return; const g = this.g; a.dead = a.cut = true; a.lensMat.emissiveIntensity = 0; a.halo.visible = false;
    g.audio.charge('switch', a.at || a.pos, 0.6); g.audio.stopSiren(a.base.poi); buzz(18, { kind: 'tap', pri: 1 }); g.hud.toast('Alarm disabled', 2.2);
  }

  mend(b) { const a = b.alarm; if (!a || !a.dead) return; a.dead = a.seen = a.cut = false; a.lens.geometry = alarmShapes().dome; a.fall = a.sparks = 0; a.head.rotation.z = 0; a.head.position.x = 0; }

  update(dt) {
    const g = this.g, t = g.time, pl = g.player;
    for (const a of this.list) {
      if (this.sunk(a.base)) { a.root.visible = false; if (g.audio.sirenOn(a.base.poi)) g.audio.stopSiren(a.base.poi, 1); continue; } if (a.dead) a.root.visible = true;
      // somebody switches it off once they have given up the hunt; with the base taken, it is off at once
      if (!a.dead && g.audio.sirenOn(a.base.poi)) {
        const gr = a.base.group;
        if (a.base.cleared || !gr || (t - gr.sirenAt > RING && !gr.hot && !(gr.searchUntil > t))) g.audio.stopSiren(a.base.poi, 5);
      }
      if (a.cut) continue;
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
      // a slow pulse, all the time; quick and urgent while the siren is going
      const wailing = g.audio.sirenOn && g.audio.sirenOn(a.base.poi);
      const cycle = wailing ? 0.5 : 1.7, k = ((t + a.phase) % cycle) / cycle, on = wailing ? Math.max(0, Math.sin(k * Math.PI * 2)) : k < 0.42 ? Math.sin(k / 0.42 * Math.PI) : 0;
      const lvl = a.base.cleared || a.base.poi.power === false ? 0 : on;
      a.lensMat.emissiveIntensity = 0.05 + 2.4 * lvl;
      a.halo.material.opacity = lvl; a.halo.visible = lvl > 0.02;
      const d = Math.sqrt(a.c.distanceToSquared(g.camera.position));
      a.halo.scale.setScalar((wailing ? 4.2 : 2.8) * (0.6 + d / 55));
    }
  }

  // ray test for a bullet: distance along the ray to the post's head, or -1
  rayHit(origin, dir, maxT) {
    let best = null, bt = maxT;
    for (const a of this.list) {
      if (a.dead || !a.root.visible) continue;
      _v.copy(a.c).sub(origin);
      const t = _v.dot(dir);
      if (t < 0 || t > bt) continue;
      if (_v.lengthSq() - t * t < a.r * a.r) { bt = t; best = a; }
    }
    return best ? { a: best, t: bt } : null;
  }
}
const _v = new THREE.Vector3(), _o = new THREE.Vector3();
