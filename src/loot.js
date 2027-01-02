// Floor loot, supply chests, and pickups.
import * as THREE from 'three';
import { createItemModel, HEALS, WEAPONS, ammoFor, CALIBRES, GRENADES } from './weapons.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { HULL, lodded, withLods } from './lod.js';
import { supplyCase } from './hardware.js';
import { weightedIndex, pick } from './util.js';

const C4_MAX = 10, C4_BOX = 3; // the most he carries; how many in a box

export function rollWeapon(rng, boost = 0) {
  const id = ['ar', 'smg', 'sniper', 'pistol'][weightedIndex(rng, [40, 26, 9, 12])];
  return { kind: 'weapon', id, rarity: 0, mag: WEAPONS[id].mag };
}
export function rollHeal(rng) {
  return { kind: 'heal', id: pick(rng, ['bandage', 'bandage', 'bandage', 'shield_s', 'shield_s']), count: 1 };
}
function healCount(id, rng) { return id === 'bandage' ? 2 + (rng() * 2 | 0) : id === 'shield_s' ? 1 + (rng() < 0.3 ? 1 : 0) : 1; }

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

const AUTO = new Set(['ammo', 'frag', 'c4']); // walked over, and picked up

export class Loot {
  constructor(game) {
    this.g = game;
    this.items = [];
    this.chests = [];
    this.shown = []; this.shownChests = []; this.tick = 0;
    this.makeChestAssets();
  }

  makeChestAssets() {
    const { body, lid } = supplyCase(); this.chestGeos = { body: withLods(bakeGeometry(body), HULL), top: withLods(bakeGeometry(lid), HULL) };
  }

  // Is there a clear line between two points (walls, trees and build pieces block it)?
  clearLine(a, b) {
    const d = _d.copy(b).sub(a), len = d.length();
    if (len < 1e-3) return true;
    d.divideScalar(len);
    return !this.g.physics.raycast(a, d, len, null, false);
  }

  // Drop spot near pos: either scattered randomly, or fanned out in a given direction.
  // The item is never pushed through a wall: the ray from the source stops it short.
  spawnItem(item, pos, scatter = 0, dir = null) {
    const rng = this.g.rng, ph = this.g.physics;
    const p = pos.clone();
    if (scatter || dir) {
      let ox, oz;
      if (dir) { const a = Math.atan2(dir.x, dir.z) + (rng() - 0.5) * 1.6, r = 0.9 + rng() * 0.7; ox = Math.sin(a) * r; oz = Math.cos(a) * r; }
      else { ox = (rng() - 0.5) * scatter; oz = (rng() - 0.5) * scatter; }
      const o = _o.set(pos.x, pos.y + 0.5, pos.z), len = Math.hypot(ox, oz);
      if (len > 1e-3) {
        const d = _d.set(ox / len, 0, oz / len);
        const hit = ph.raycast(o, d, len + 0.35, null, false);
        const k = hit ? Math.max(0, hit.t - 0.35) : len;
        p.x += d.x * k; p.z += d.z * k;
        const own = ph.groundAt(pos.x, pos.z, pos.y + 1.2, 0.1); // (nor over the edge of a deck, a roof or a quay: it lies nearer to where it came from)
        for (let i = 0; i < 4 && own - ph.groundAt(p.x, p.z, pos.y + 1.2, 0.1) > 1; i++) { const q = i < 3 ? 0.5 : 0; p.x = pos.x + (p.x - pos.x) * q; p.z = pos.z + (p.z - pos.z) * q; }
      }
    }
    p.y = ph.groundAt(p.x, p.z, pos.y + 1.2, 0.1);
    const mesh = createItemModel(item);
    const holder = new THREE.Group();
    holder.add(mesh);
    holder.position.copy(p);
    let beam = null;
    mesh.position.y = item.kind === 'weapon' ? 0.06 : item.kind === 'ammo' ? 0.09 : 0.12; mesh.rotation.order = 'YXZ'; mesh.rotation.y = rng() * 6; if (item.kind === 'weapon') mesh.rotation.x = Math.PI / 2; // a gun lies on its side
    this.g.scene.add(holder);
    const gi = { item, pos: p, holder, mesh, beam, phase: rng() * 6, age: 0 };
    this.items.push(gi);
    return gi;
  }

  remove(gi) {
    gi.gone = true;
    const i = this.items.indexOf(gi);
    if (i >= 0) this.items.splice(i, 1);
    gi.holder.removeFromParent(); if (gi.spot) { gi.spot.gi = null; gi.spot.at = this.g.time; } // (taken, or gone down with the ship: another is put there in time)
  }

  rollFloorItem(rng) {
    const r = rng();
    if (r < 0.38) return rollWeapon(rng);
    if (r < 0.7) { const h = rollHeal(rng); h.count = healCount(h.id, rng); return h; }
    return ammoFor(null, rng);
  }

  spawnInitial() {
    const rng = this.g.rng, W = this.g.world;
    for (const s of W.lootSpots) {
      if (rng() > 0.6) continue;
      const it = this.rollFloorItem(rng); if (W.friendly(s.x, s.z)) continue; // (nobody leaves a rifle on the floor of his own post)
      this.spawnItem(it, s, 0.4);
      if (it.kind === 'weapon') this.spawnItem(ammoFor(it.id), s, 1.4);
    }
    for (const c of W.chestSpots) if (c.sure || rng() < 0.75) this.addChest(this.openSpot(c.pos), c.rot);
  }

  // The nearest place to a crate's spot that nothing stands on: things put down after it (a log pile, a desk) may have taken it.
  // It stays on the same floor, and on the same side of a building's walls.
  openSpot(p) {
    const P = this.g.physics, W = this.g.world, free = (x, z, y) => !P.blockedAt(x, z, y, 0.55);
    if (free(p.x, p.z, p.y)) return p;
    const inside = (x, z) => W.houses.find((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ && p.y > h.y0 - 0.5 && p.y < h.y0 + 3), room = inside(p.x, p.z);
    for (let r = 0.3; r < 4; r += 0.3) for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = P.groundAt(x, z, p.y + 0.6, 0.3);
      if (Math.abs(y - p.y) < 0.5 && inside(x, z) === room && free(x, z, y)) return new THREE.Vector3(x, y, z);
    }
    return p;
  }

  addChest(pos, rot) {
    const { body, top } = this.chestGeos;
    const g = new THREE.Group();
    const base = lodded(new THREE.Mesh(body, vertexMat)); base.castShadow = base.receiveShadow = true; g.add(base);
    const lid = new THREE.Group(); lid.position.set(0, 0.5, 0.3); g.add(lid);
    lid.add(lodded(new THREE.Mesh(top, vertexMat)));
    g.position.copy(pos); g.rotation.y = rot;
    this.g.scene.add(g);
    this.chests.push({ group: g, lid, pos: pos.clone(), rot, opened: false, openT: 0 });
  }

  openChest(ch, opener = null) {
    if (ch.opened) return;
    ch.opened = true;
    const rng = this.g.rng;
    // loot spills out of the open front of the chest
    const p = ch.pos.clone(); p.y += 0.3;
    const front = new THREE.Vector3(-Math.sin(ch.rot), 0, -Math.cos(ch.rot));
    p.addScaledVector(front, 0.35);
    const w = rollWeapon(rng, 1);
    this.spawnItem(w, p, 0, front).box = ch;
    this.spawnItem(ammoFor(w.id, rng, CALIBRES[WEAPONS[w.id].cal].box * 2), p, 0, front).box = ch;
    this.spawnItem(ammoFor(null, rng), p, 0, front).box = ch;
    const h = rollHeal(rng); h.count = healCount(h.id, rng);
    this.spawnItem(h, p, 0, front).box = ch;
    this.spawnItem({ kind: 'frag', amount: 2 }, p, 0, front).box = ch;
    this.spawnItem({ kind: 'ammo', id: 'at4', cal: '84', amount: 1 }, p, 0, front).box = ch;
    this.spawnItem({ kind: 'c4', amount: C4_BOX }, p, 0, front).box = ch;
    this.g.audio.chest(opener && !opener.isPlayer ? ch.pos : null);
  }

  // Boxes of C4 at every base and friendly post: against a wall, near its other stores, and where a man can walk to from
  // outside. A box taken is there again once he has been gone a while.
  stockC4(grids, pois) {
    this.c4Spots = []; const near = [...this.chests.map((c) => c.pos), ...this.g.world.lootSpots];
    grids.forEach((G, i) => {
      const p = pois[i], n = G.n, seen = new Uint8Array(n * n), q = [], D = [1, -1, n, -n]; const edge = (k) => { const x = k % n, z = Math.floor(k / n); return x < 1 || z < 1 || x >= n - 1 || z >= n - 1; };
      for (let k = 0; k < n * n; k++) if (edge(k) && G.free[k]) { seen[k] = 1; q.push(k); }
      if (p.sea) { const k = G.cell(p.base.loops[0][0].x, p.base.loops[0][0].z); if (k >= 0) { seen[k] = 1; q.push(k); } } // (a rig is come up to by its ladders, not across the edge of the map of it)
      while (q.length) { const c = q.pop(); if (edge(c) && q.length > n * 8) continue; for (const d of D) { const k = c + d; if (k < 0 || k >= n * n || seen[k] || !G.free[k] || Math.abs((k % n) - (c % n)) > 1 || !G.step(c, k)) continue; seen[k] = 1; q.push(k); } }
      if (p.cp && p.cp.c4) { for (const c of p.cp.c4) { const s = { x: c.x, z: c.z, y: this.g.world.floorAt(c.x, c.z), poi: p, gi: null, at: 0 }; this.c4Spots.push(s); this.putC4(s); } return; }
      const at = near.filter((s) => Math.abs(s.x - p.x) < p.half && Math.abs(s.z - p.z) < p.half), all = [];
      for (let k = 0; k < n * n; k++) {
        if (!seen[k] || edge(k) || G.off.has(k)) continue; const c = G.point(k), a = Math.abs(c.x - p.x), b = Math.abs(c.z - p.z); if (Math.max(a, b) > p.half - 3) continue;
        const shut = D.filter((d) => !G.free[k + d]).length; if (shut !== 1) continue; // (one side to the wall, the way past left clear)
        let s = Math.max(a, b) * 0.05; if (at.length) s += Math.min(...at.map((o) => Math.hypot(o.x - c.x, o.z - c.z))); all.push([s, c]);
      }
      all.sort((a, b) => a[0] - b[0]); const got = [], want = p.half > 60 ? 4 : 2;
      for (const apart of [p.half * 0.7, p.half * 0.35, 4]) for (const [, c] of all) { if (got.length >= want) break; if (got.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > apart)) got.push(c); }
      for (const c of got) { const s = { x: c.x, z: c.z, y: this.g.world.floorAt(c.x, c.z), poi: p, gi: null, at: 0 }; this.c4Spots.push(s); this.putC4(s); }
    });
  }
  putC4(s) { s.gi = this.spawnItem({ kind: 'c4', amount: C4_BOX }, new THREE.Vector3(s.x, s.y, s.z)); s.gi.spot = s; }

  // chests within reach of a place, shut and filled again (what is still lying in front of them goes back in)
  restock(x, z, r) { for (const ch of this.chests) if (ch.opened && Math.abs(ch.pos.x - x) < r && Math.abs(ch.pos.z - z) < r) { ch.opened = false; ch.openT = 0; ch.lid.rotation.x = 0; for (const gi of this.items.filter((o) => o.box === ch)) this.remove(gi); } }

  dropFrom(actor, items, dir = null) {
    for (const it of items) this.spawnItem(it, actor.pos.clone().setY(actor.pos.y + 0.5), 2.0, dir).left = true;
  }

  findInteract(actor) {
    let best = null, bestD = 2.4;
    const p = actor.pos, fx = -Math.sin(actor.yaw), fz = -Math.cos(actor.yaw);
    for (const gi of this.items) {
      if (AUTO.has(gi.item.kind)) continue;
      const dx = gi.pos.x - p.x, dz = gi.pos.z - p.z, dy = gi.pos.y - p.y;
      if (Math.abs(dy) > 2) continue;
      let d = Math.hypot(dx, dz);
      if (d > 2.4) continue;
      const facing = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      d -= facing * 0.6;
      if (d < bestD && this.reachable(actor, gi.pos, 0.35)) { bestD = d; best = { type: 'item', obj: gi }; }
    }
    for (const ch of this.chests) {
      if (ch.opened) continue;
      const d = Math.hypot(ch.pos.x - p.x, ch.pos.z - p.z);
      if (d < 2.6 && Math.abs(ch.pos.y - p.y) < 2 && d - 0.3 < bestD && this.reachable(actor, ch.pos, 0.45)) { bestD = d - 0.3; best = { type: 'chest', obj: ch }; }
    }
    return best;
  }

  // You can only reach things you could actually touch: no grabbing through walls.
  reachable(actor, pos, up) {
    _a.set(actor.pos.x, actor.pos.y + 1.0, actor.pos.z);
    _b.set(pos.x, pos.y + up, pos.z);
    return this.clearLine(_a, _b);
  }

  autoPickup(player) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const gi = this.items[i];
      if (!AUTO.has(gi.item.kind)) continue;
      if (gi.age < 0.6) continue;
      const dx = gi.pos.x - player.pos.x, dz = gi.pos.z - player.pos.z;
      if (dx * dx + dz * dz > 2.6 || Math.abs(gi.pos.y - player.pos.y) > 1.8) continue;
      if (!this.reachable(player, gi.pos, 0.35)) continue;
      if (gi.item.kind === 'ammo') {
        const cal = gi.item.cal || '5.56', C = CALIBRES[cal];
        if (player.res[cal] >= C.max) continue;
        const add = Math.min(gi.item.amount, C.max - player.res[cal]); player.res[cal] += add; // (nothing is said: the counts are in the bar)
      } else if (gi.item.kind === 'c4') {
        if (player.c4s >= C4_MAX) continue; player.c4s = Math.min(C4_MAX, player.c4s + gi.item.amount);
      } else {
        if (player.grenades >= GRENADES) continue; player.grenades = Math.min(GRENADES, player.grenades + gi.item.amount);
      }
      this.g.audio.pickup();
      this.remove(gi);
    }
  }

  update(dt, viewPos) {
    // Hundreds of items lie around the island: only now and then work out which are close
    // enough to draw, and keep the others out of the scene altogether.
    this.lag = (this.lag || 0) + dt;
    if (this.tick++ % 12 === 0) {
      const me = this.g.player, S = this.g.world.ship, sunk = S && S.down ? S.poi : null; if (this.c4Spots && me) for (const s of this.c4Spots) if (!s.gi && s.poi !== sunk && this.g.time - s.at > 60 && Math.hypot(s.x - me.pos.x, s.z - me.pos.z) > 45) this.putC4(s);
      const scene = this.g.scene;
      const near = (p, r) => { const dx = p.x - viewPos.x, dz = p.z - viewPos.z; return dx * dx + dz * dz < r * r; };
      const show = (obj, on) => { if (on) { if (!obj.parent) scene.add(obj); } else if (obj.parent) scene.remove(obj); };
      this.shown.length = 0; this.shownChests.length = 0;
      for (const gi of [...this.items]) {
        gi.age += this.lag;
        const on = near(gi.pos, 90);
        if (gi.left && !on && gi.age > 600) { this.remove(gi); continue; } // (what the dead dropped, long ago and out of sight)
        show(gi.holder, on);
        if (on) this.shown.push(gi);
      }
      for (const ch of this.chests) {
        const on = near(ch.pos, 100);
        show(ch.group, on);
        if (on) this.shownChests.push(ch);
      }
      this.lag = 0;
    }
    for (const ch of this.shownChests) {
      if (ch.opened && ch.openT < 1) { ch.openT = Math.min(1, ch.openT + dt * 3); ch.lid.rotation.x = -ch.openT * 1.9; }
    }
  }
}

export { HEALS };
