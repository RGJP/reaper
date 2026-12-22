// The bases' floodlights at night. Real lights would cost too much, so each one is drawn: a glare at
// the lamp, a beam through the air and a pool of light where it falls. Standing in that pool, the
// guards see you as well as by day.
import * as THREE from 'three';
import { beam, clipBeam } from './torch.js';
import { seeThrough } from './physics.js';
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

let glowTex = null;
export function glow() {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,250,232,1)'); gr.addColorStop(0.2, 'rgba(255,236,190,0.55)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c);
  }
  return glowTex;
}

// visible light only: glows, pools and beams, which a thermal sight does not see
export const LIGHT_MATS = new Set();
export class Lamps {
  constructor(game) {
    this.g = game; this.list = game.world.lamps || []; this.built = false; this.t = 0;
  }
  build() {
    const g = this.g, W = g.world;
    const spriteMat = new THREE.SpriteMaterial({ map: glow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const poolMat = new THREE.MeshBasicMaterial({ map: glow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.75, color: '#ffe3b0', polygonOffset: true, polygonOffsetFactor: -4 });
    const disc = new THREE.PlaneGeometry(1, 1); disc.rotateX(-Math.PI / 2);
    LIGHT_MATS.add(spriteMat); LIGHT_MATS.add(poolMat);
    this.group = new THREE.Group(); g.scene.add(this.group);
    for (const l of this.list) {
      const fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw), reach = (l.y - W.heightAt(l.x, l.z)) * 1.3;
      const s = new THREE.Sprite(spriteMat); s.position.set(l.x, l.y, l.z); s.scale.setScalar(2.6); s.renderOrder = 64; this.group.add(s); l.sprite = s;
      const b = beam({ haze: 5, spread: 0.5, w: 0.3, range: 60, angle: 0.95, power: 95, bright: 0.8, lens: 2.2, late: 22 }); b.position.set(l.x, l.y, l.z); b.lookAt(l.x + fx * reach, W.heightAt(l.x + fx * reach, l.z + fz * reach), l.z + fz * reach); b.rotateY(Math.PI); this.group.add(b); l.beam = b;
      clipBeam(b, g.physics); // they never move: cut short once, at whatever is in the way
      l.px = l.x + fx * reach; l.pz = l.z + fz * reach; l.pr = l.pr0 = 7.5;
      // the pool of light on the ground, only if the light gets down to it (not through a roof or a wall)
      const py = W.heightAt(l.px, l.pz); _a.set(l.x, l.y, l.z); _b.set(l.px - l.x, py - l.y, l.pz - l.z); const dl = _b.length(); _b.divideScalar(dl);
      const h = g.physics.raycast(_a, _b, dl, seeThrough), reaches = !h || h.terrain || h.t > dl - 0.6;
      if (!reaches) { l.pr = l.pr0 = 0; continue; }
      const pm = poolMat.clone(); LIGHT_MATS.add(pm); // its own, to dim as its heads are shot out
      const p = new THREE.Mesh(disc, pm); l.pool = p; p.position.set(l.px, py + 0.06, l.pz); p.scale.setScalar(l.pr * 2.4); p.renderOrder = 61; this.group.add(p);
    }
    this.built = true;
    for (const l of this.list) if (l.heads !== undefined && l.heads < 3) this.refresh(l);
  }
  // a lamp head shot out: a third less light, none with the last of them (lights.js)
  refresh(l) {
    if (!this.built) return; // built later, already as it is
    const k = l.poi && l.poi.power === false ? 0 : (l.heads ?? 3) / 3; // the base's power cut: all dark
    l.sprite.visible = l.beam.visible = k > 0; l.sprite.scale.setScalar(2.6 * Math.sqrt(k));
    l.beam.userData.k = Math.sqrt(k); if (k > 0) clipBeam(l.beam, this.g.physics);
    l.pr = (l.pr0 || 0) * Math.sqrt(k);
    if (l.pool) { l.pool.visible = k > 0; l.pool.material.opacity = 0.75 * k; }
  }
  update(dt) {
    const g = this.g, night = g.tod && g.tod.night;
    if (night && !this.built) this.build();
    if (this.group) this.group.visible = !!night;
    if (!night) { g.player.lit = false; return; }
    if ((this.t -= dt) > 0) return;
    this.t = 0.25;
    const p = g.player.pos; let lit = false;
    for (const l of this.list) if (Math.hypot(p.x - l.px, p.z - l.pz) < l.pr) { lit = true; break; }
    g.player.lit = lit;
  }
}
