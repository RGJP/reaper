// What a thermal sight shows as hot besides the men (body.js): a running generator's engine bay and its
// exhaust stack, every lit floodlight head, ceiling tube and bulb. Each is a shape drawn over the thing,
// seen only through the thermal sight, white-hot while it runs and cooling off once it stops (power cut,
// shot out, blown up). Not tone-mapped, so it reads at full white whatever the exposure.
import * as THREE from 'three';
import { glow, hot } from './hulk.js';

const BURNT = 240; // and for a burnt-out aircraft
const COOL = 75; // seconds for a stopped generator to fade to the warmth of the ground

export class Heat {
  constructor(game) { this.g = game; this.group = null; this.items = []; this.t = 0; }
  build() {
    const g = this.g, W = g.world, L = g.campaign.lights;
    this.group = new THREE.Group(); this.group.visible = false; g.scene.add(this.group);
    const mat = () => new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    // the generators: the engine half of the enclosure and the stack (see props.powerGen)
    for (const gn of W.gens || []) {
      const grp = new THREE.Group(), m = mat();
      const bay = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.5, 1.6), m); bay.position.set(-0.68, 1.2, 0); grp.add(bay);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.16, 10), m); st.position.set(-1.25, 2.57, -0.4); grp.add(st);
      grp.position.set(gn.x, gn.y, gn.z); grp.rotation.y = gn.yaw || 0; this.group.add(grp);
      this.items.push({ kind: 'gen', gn, obj: grp, m, k: 1 });
    }
    // the lights: a floodlight's head, a ceiling tube, a bulb
    for (const f of L ? L.fixed : []) {
      const m = mat(); let geo, at;
      if (f.kind === 'flood') { geo = new THREE.BoxGeometry(f.h.x * 2.1, f.h.y * 2.1, f.h.z * 2.1); at = f.c; }
      else if (f.kind === 'bulb') { geo = new THREE.SphereGeometry(f.br * 1.25, 10, 8); at = f.at; }
      else if (f.kind === 'tube') { geo = new THREE.BoxGeometry(f.cover[0] * 1.05, 0.05, f.cover[2] * 1.05); at = f.at; }
      else continue;
      const o = new THREE.Mesh(geo, m); o.position.copy(at); o.rotation.y = f.yaw || 0; this.group.add(o);
      this.items.push({ kind: 'light', f, obj: o, m, k: 1 });
    }
  }
  // the power of the base a light belongs to (a floodlight's from its lamp, the rest from their building)
  lit(f) {
    if (f.dead) return false;
    const p = f.kind === 'flood' ? f.lamp.poi : f.poi;
    if (f.kind === 'flood' && f.lamp.heads === 0) return false;
    return !p || p.power !== false;
  }
  // built while the game loads; and works out which base each light is in
  prime() { if (this.group) return; this.build(); const L = this.g.campaign.lights; if (L && L.power && !L.powerMap) L.power({}, true); }
  update(dt) {
    const g = this.g, on = g.optic === 'thermal';
    if (!on) { if (this.group) this.group.visible = false; return; }
    this.prime();
    this.group.visible = true;
    if ((this.t -= dt) > 0) return;
    const step = 0.25 - this.t; this.t = 0.25;
    for (const h of hot) if (!h.glow && g.time - h.at < BURNT) { h.glow = glow(h); this.group.add(h.glow); this.items.push({ kind: 'hulk', h, obj: h.glow, m: h.glow.material, k: 1 }); }
    this.items = this.items.filter((it) => { if (it.kind !== 'hulk' || hot.has(it.h) && g.time - it.h.at < BURNT) return true; it.obj.removeFromParent(); it.obj.geometry.dispose(); it.m.dispose(); return false; });
    for (const it of this.items) {
      let want;
      if (it.kind === 'gen') {
        const gn = it.gn; if (gn.dead) { it.obj.visible = false; continue; }
        want = gn.poi.power === false ? 0 : 1;
        it.k += (want - it.k) * Math.min(1, step / (want ? 4 : COOL) * 3); // warms in seconds, cools over a minute or so
      } else if (it.kind === 'hulk') { const c = 0.12 + 0.88 * (1 - (g.time - it.h.at) / BURNT) ** 1.5; it.m.color.setRGB(c, c, c); continue; }
      else { want = this.lit(it.f) ? 1 : 0; it.k += (want - it.k) * Math.min(1, step * 0.6); }
      it.obj.visible = it.k > 0.06;
      // white-hot running; through grey as it cools (the sight's palette is grey-scale)
      const c = 0.28 + 0.72 * it.k; it.m.color.setRGB(c, c, c);
    }
  }
}
