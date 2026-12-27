// Prisoners in the detention cells: the recon team Veyra, the nearest country, sent to look into the island.
// They are in its blue-grey fatigues, stripped of every piece of kit. They kneel
// with their hands tied until REAPER cuts the padlock; then they are told to stay down until the
// prisoners cut loose get to their feet and run for it: out of the cell, through the nearest gate and
// off into the wild in single file, well apart, then each their own way, and are gone once the player can no longer see them.
import * as THREE from 'three';
import { CharacterModel } from './character.js';
import { site } from './story.js';

const JOG = 4.2, GAP = 5, _v = new THREE.Vector3(), _f = new THREE.Vector3();

const OUTFITS = [
  { key: 'pow-arden', civ: true, shirt: '#4c5a6e', pants: '#3b4656', shoes: '#2b2722', skin: '#c99a76', hair: '#2a1d14' },
  { key: 'pow-local', civ: true, shirt: '#4c5a6e', pants: '#3b4656', shoes: '#3a2e22', skin: '#a8754f', hair: '#1b1410' },
  { key: 'pow-pilot', civ: true, shirt: '#55637a', pants: '#3b4656', shoes: '#26231e', skin: '#e0b48f', hair: '#6b4a2a' },
];

export class Prisoners {
  constructor(game, campaign) {
    this.g = game; this.c = campaign; this.list = [];
    for (const b of campaign.bases) {
      const cell = b.cell;
      if (!cell) continue;
      const t = b.tasks.find((x) => x.kind === 'rescue');
      if (t) t.wreck = () => this.free(cell);
      cell.people = [];
      // as many in the cage as the objective says: three by default, fewer
      // where the briefing names fewer (Reyes alone; Obi and Lind)
      const want = (site(b.name) && site(b.name).captives) || 3;
      if (cell.spots.length > want) cell.spots = want > 1 ? [cell.spots[0], ...cell.spots.slice(-(want - 1))] : [cell.spots[0]];
      this.list.push({ cell, base: b });
      if (t && t.done) { this.swing(cell, 1.4); game.physics.remove(cell.doorC); } // already freed
      else this.fill(cell, b);
    }
  }
  // Locked up, on their knees. (The same men are used again when a site is taken back.)
  fill(cell, b) {
    if (!cell.cast) cell.cast = cell.spots.map(() => { const m = new CharacterModel(OUTFITS[(this.n = (this.n || 0) + 1) % OUTFITS.length]); m.root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return m; });
    for (const p of cell.people) p.m.root.removeFromParent();
    cell.people = cell.spots.map((s, i) => {
      const m = cell.cast[i]; m.root.position.set(s.x, s.y, s.z); m.root.rotation.y = s.yaw; this.g.scene.add(m.root);
      const st = { speed: 0, fwd: 0, side: 0, ready: 0, sprint: false, mode: 'ground', onGround: true, crouch: false, captive: true, pitch: 0, weapon: 'none', look: 0, ground: () => 0 }; // unarmed and running: no gun-ready stance
      return { m, st, base: b, yaw: s.yaw };
    });
  }
  lockUp(b) {
    const cell = b.cell; if (!cell || !cell.people) return;
    cell.opening = false; this.swing(cell, 0); if (!cell.doorC.alive) this.g.physics.add(cell.doorC); this.fill(cell, b);
  }
  swing(cell, a) { cell.open = a; cell.door.rotation.y = cell.yaw + a; cell.lock.visible = a < 0.1; }
  // the padlock is cut: the door swings open, the prisoners are untied and get low
  free(cell) {
    if (!cell.people) return;
    cell.opening = true; cell.lock.visible = false;
    this.g.physics.remove(cell.doorC);
    // one at a time, the nearest to the door first, and no two at the same pace: they never run side by side, or in step
    const ex = cell.exit || cell.people[0]?.m.root.position, off = (p) => Math.hypot(p.m.root.position.x - ex.x, p.m.root.position.z - ex.z);
    [...cell.people].sort((a, b) => off(a) - off(b)).forEach((p, i) => { p.st.captive = false; p.st.crouch = true; p.freed = this.g.time; p.rank = i; p.n = cell.people.length; p.crew = cell.people; p.pace = JOG * (1.04 - i * 0.05 + Math.random() * 0.02); p.go = this.g.time + 1.3 + i * 1.7 + Math.random() * 0.5; });
    if (cell.people.length) { const b = this.c.bases.find((q) => q.cell === cell), [who, line] = (b && (site(b.name) || {}).freed) || ['Prisoner', 'We can walk. Which gate is clear?']; this.g.hud.friend(who, line, 4.2); }
  }
  // a way out: through the nearest gate, then far off into the wild, fanned out from one another
  route(p, base) {
    const g = this.g, C = this.c, pos = p.m.root.position, poi = base.poi;
    const gate = base.gates.reduce((a, b) => (Math.hypot(b.x - pos.x, b.z - pos.z) < Math.hypot(a.x - pos.x, a.z - pos.z) ? b : a), base.gates[0]);
    // out of the open door first, then on through the compound
    const door = base.cell && base.cell.exit ? base.cell.exit : { x: pos.x, z: pos.z };
    const pts = [door];
    const grid = C.gridAt(door.x, door.z);
    if (gate) {
      const gp = grid ? C.walkable(gate.x, gate.z) : gate, s0 = grid ? C.walkable(door.x, door.z) : door;
      const path = grid && (grid.clear(s0.x, s0.z, gp.x, gp.z) ? [gp] : grid.find(s0.x, s0.z, gp.x, gp.z));
      if (path) pts.push(...path); else pts.push(gp);
      pts.push({ x: gate.x + (gate.x - poi.x) * 0.25, z: gate.z + (gate.z - poi.z) * 0.25 });
    }
    const last = pts[pts.length - 1] || pos;
    const out = Math.atan2(last.x - poi.x, last.z - poi.z) + (p.rank - (p.n - 1) / 2) * 0.75 + (Math.random() - 0.5) * 0.25, far = 150 + Math.random() * 60;
    pts.push({ x: last.x + Math.sin(out) * far, z: last.z + Math.cos(out) * far });
    p.path = pts;
    p.body = { pos: pos.clone(), vel: new THREE.Vector3(), radius: 0.3, height: 1.75, onGround: true };
    p.st.crouch = false;
    const P = g.physics, b = p.body;
    p.st.ground = (x, z) => { const c = Math.cos(p.m.root.rotation.y), n = Math.sin(p.m.root.rotation.y); return Math.max(-0.7, Math.min(0.7, P.groundAt(b.pos.x + x * c + z * n, b.pos.z - x * n + z * c, b.pos.y + 0.7, 0.05) - b.pos.y)); };
  }
  // out in the wild there is no path laid for him: twice a second, if something has stopped him or there is water or a wall in
  // front, he takes the nearest heading to his own that is open
  steer(p) {
    const W = this.g.world, P = this.g.physics, b = p.body.pos, wp = p.path[0], l = Math.hypot(wp.x - b.x, wp.z - b.z), a = Math.atan2(wp.x - b.x, wp.z - b.z);
    const held = p.lastAt && Math.hypot(b.x - p.lastAt.x, b.z - p.lastAt.z) < 0.5; p.lastAt = { x: b.x, z: b.z }; p.lookT = 0.5;
    const open = (h) => { for (let d = 1; d <= 8; d++) { const x = b.x + Math.sin(h) * d, z = b.z + Math.cos(h) * d, y = P.groundAt(x, z, W.heightAt(x, z) + 0.5, 0.2); if (W.inWater(x, z, y) || P.blockedAt(x, z, y, 0.4)) return false; } return true; };
    if (l < 3 || (!held && open(a))) return;
    for (let i = held ? 1 : 0; i <= 14; i++) { const h = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4; if (!open(h)) continue; p.path[0] = { x: b.x + Math.sin(h) * l, z: b.z + Math.cos(h) * l }; return; }
  }
  // jog along the route; true once they are out of sight and can be let go
  run(p, dt) {
    const g = this.g, b = p.body;
    if (p.path.length === 1 && (p.lookT = (p.lookT || 0) - dt) <= 0) this.steer(p);
    const wp = p.path[0];
    const dx = wp.x - b.pos.x, dz = wp.z - b.pos.z, l = Math.hypot(dx, dz);
    if (l < 1 && p.path.length > 1) p.path.shift();
    let sp = l > 0.2 ? p.pace : 0, ax = 0, az = 0;
    // whoever left before him keeps the lead: he eases off when he comes up on them, and gives way to the side if they are held up
    for (const q of p.crew) {
      if (q === p || !q.body || q.rank > p.rank) continue;
      const qx = b.pos.x - q.body.pos.x, qz = b.pos.z - q.body.pos.z, gap = Math.hypot(qx, qz); if (gap >= GAP) continue;
      if (qx * dx + qz * dz < 0 || gap < 2) sp *= Math.max(0.3, Math.min(1, (gap - 1.5) / (GAP - 1.5)));
      if (gap < 2) { const k = (2 - gap) * 1.6 / (gap || 1); ax += (qx || 0.01) * k; az += qz * k; }
    }
    b.vel.x += ((l > 0.01 ? dx / l : 0) * sp + ax - b.vel.x) * (1 - Math.exp(-dt * 5));
    b.vel.z += ((l > 0.01 ? dz / l : 0) * sp + az - b.vel.z) * (1 - Math.exp(-dt * 5));
    b.vel.y -= 20 * dt;
    g.physics.moveCharacter(b, dt);
    const r = p.m.root, want = Math.atan2(-b.vel.x, -b.vel.z), hs = Math.hypot(b.vel.x, b.vel.z);
    if (hs > 0.3) r.rotation.y += Math.atan2(Math.sin(want - r.rotation.y), Math.cos(want - r.rotation.y)) * (1 - Math.exp(-dt * 8));
    r.position.copy(b.pos);
    p.st.speed = hs; p.st.fwd = hs; p.st.onGround = b.onGround;
    // gone: far off, or out of the player's view and not close
    const cam = g.camera, d = cam.position.distanceTo(b.pos);
    cam.getWorldDirection(_f); _v.copy(b.pos).setY(b.pos.y + 1).sub(cam.position).normalize();
    const seen = _f.dot(_v) > Math.cos(((cam.fov * cam.aspect) / 2 + 8) * Math.PI / 180) && !g.physics.raycast(cam.position, _v, d - 0.8);
    return d > 200 || (d > 25 && !seen) || (p.path.length === 1 && l < 2 && !seen);
  }
  update(dt) {
    const g = this.g, cam = g.camera.position;
    for (const { cell, base } of this.list) {
      if (cell.opening && cell.open < 1.4) this.swing(cell, Math.min(1.4, cell.open + dt * 1.6));
      const d = Math.hypot(cell.spots[0].x - cam.x, cell.spots[0].z - cam.z);
      // once the base is ours, they are taken out while nobody is around
      if (base.cleared && d > 120 && cell.people.length) { for (const p of cell.people) p.m.root.removeFromParent(); cell.people.length = 0; }
      const near = d < 90;
      for (let i = cell.people.length - 1; i >= 0; i--) {
        const p = cell.people[i];
        // freed: a moment to get up, then they run for it
        if (p.freed && g.time >= p.go) {
          if (!p.path) this.route(p, base);
          if (this.run(p, dt)) { p.m.root.removeFromParent(); cell.people.splice(i, 1); continue; }
          p.m.root.visible = true; p.m.update(dt, p.st);
          continue;
        }
        p.m.root.visible = near;
        if (!near) continue;
        if (p.freed) p.m.root.rotation.y += (cell.yaw - p.m.root.rotation.y) * (1 - Math.exp(-dt * 2));
        // tied up, they hardly move: posed every frame up close, less often further off (the time saved up
        // and spent at once), which nobody can tell apart and costs a fraction
        p.acc = (p.acc || 0) + dt;
        if (p.acc >= (d < 20 ? 0 : d < 45 ? 1 / 15 : 1 / 5)) { p.m.update(p.acc, p.st); p.acc = 0; }
      }
    }
  }
}
