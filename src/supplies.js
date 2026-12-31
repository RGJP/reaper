// Water, food and rest: never needed, always worth it. Each brings one good thing for half an hour of play, and is kept through a death.
//  - water: a steadier aim. From a hand pump, from the cans at a camp, or straight from a clean lake
//  - food: more health, and dressings go on faster. A box of tins indoors at every lodge, farm and hamlet, and at the camps
//  - rest: one more use of reflex mode. At the fires (campaign.js interact)
// Where it is to be had stands on both maps (tacmap.js). Nothing on the ground glows or floats: a pump looks like a pump.
import * as THREE from 'three';
import { box, cyl, COL } from './props.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { noiseMap } from './surface.js';
import { clamp, lerp } from './util.js';

export const LASTS = 30 * 60, KINDS = ['water', 'food', 'rest'];
export const FIT = { hp: 25, heal: 1.5, kick: 0.7, spread: 0.7 }; // health on top of the hundred; how much faster a dressing goes on; what is left of the recoil and of the spread
const SEEN = 2.0; // radians between the way the view points and the way he faces as he drinks or eats: his face and both hands in sight
const TIME = { water: 4.1, food: 4.95 }, FILL = 1.15, REACH = 1.9, FULL = LASTS - 60; // seconds it takes; of those, filling the cup
const SAYS = { water: 'Drink · steadier aim', food: 'Eat · more health, faster bandages' };
const V = (x, y, z) => new THREE.Vector3(x, y, z), _o = V(0, 0, 0), _d = V(0, 0, 0);

// ---- what stands there ----
const IRON = '#3f5247', DARK = '#2b3530', WOOD = COL.wood, WOOD2 = COL.woodDark;
function pump() { // a cast iron hand pump on its slab, a bucket under the spout
  const g = new THREE.Group();
  box(g, COL.concrete, 1.1, 0.12, 1.1, 0, 0.0, 0);
  cyl(g, DARK, 0.13, 0.15, 0.05, 0, 0.085, 0); cyl(g, IRON, 0.062, 0.075, 0.62, 0, 0.4, 0); cyl(g, IRON, 0.095, 0.095, 0.32, 0, 0.85, 0); cyl(g, DARK, 0.112, 0.112, 0.03, 0, 0.7, 0); cyl(g, DARK, 0.112, 0.112, 0.03, 0, 1.0, 0); cyl(g, IRON, 0.045, 0.1, 0.07, 0, 1.05, 0);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.83, 0.06), V(0, 0.85, 0.2), V(0, 0.82, 0.31), V(0, 0.72, 0.35)]), 14, 0.034, 10), box(new THREE.Group(), IRON, 1, 1, 1, 0, 0, 0).material); g.add(spout);
  box(g, DARK, 0.035, 0.16, 0.05, 0, 1.12, -0.06); cyl(g, COL.steel, 0.011, 0.011, 0.2, 0, 1.12, 0.02);
  const zinc = '#858b90'; cyl(g, zinc, 0.145, 0.105, 0.24, 0, 0.185, 0.36); cyl(g, '#26312f', 0.13, 0.13, 0.004, 0, 0.304, 0.36); // (the bucket, and the water in it)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.007, 6, 20), box(new THREE.Group(), zinc, 1, 1, 1, 0, 0, 0).material); rim.position.set(0, 0.305, 0.36); rim.rotation.x = Math.PI / 2; g.add(rim);
  return bakeGeometry(g);
}
function lever() { // its handle, hinged at the top of the pump, reaching out behind
  const g = new THREE.Group(), at = box(new THREE.Group(), DARK, 1, 1, 1, 0, 0, 0).material;
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0.09), V(0, 0.01, 0), V(0, 0.0, -0.16), V(0, -0.1, -0.36), V(0, -0.27, -0.48), V(0, -0.4, -0.52)]), 20, 0.016, 8), at)); cyl(g, DARK, 0.022, 0.022, 0.11, 0, -0.44, -0.527, 0.1);
  return bakeGeometry(g);
}
function cans() { // water cans on a low bench, a tin mug on one of them
  const g = new THREE.Group(), C = '#5a6b4a'; for (const z of [-0.17, 0.17]) box(g, WOOD, 1.15, 0.035, 0.27, 0, 0.42, z); for (const x of [-0.47, 0.47]) { box(g, WOOD2, 0.06, 0.4, 0.5, x, 0.2, 0); } box(g, WOOD2, 0.9, 0.07, 0.03, 0, 0.3, 0);
  for (const [x, t] of [[-0.36, 0.05], [0.0, -0.04]]) { box(g, C, 0.17, 0.4, 0.33, x, 0.64, 0, 0, t); box(g, DARK, 0.03, 0.03, 0.2, x, 0.88, -0.02, 0, t); for (const z of [-0.11, 0.07]) box(g, DARK, 0.026, 0.05, 0.02, x, 0.855, z, 0, t); cyl(g, DARK, 0.03, 0.03, 0.04, x, 0.855, 0.125, 0.5); for (const o of [-0.5, 0.5]) box(g, '#49573c', 0.176, 0.02, 0.36, x, 0.64, 0, o * 1.6, t); }
  box(g, COL.white, 0.002, 0.05, 0.16, 0.088, 0.7, 0, 0, -0.04); cyl(g, COL.steel, 0.042, 0.038, 0.09, 0.32, 0.485, 0.06, 0, 0, 0, 14); cyl(g, COL.steel, 0.042, 0.038, 0.09, 0.42, 0.485, -0.08, 0, 0, 0, 14);
  return bakeGeometry(g);
}
function larder() { // a wooden box, and on it tins, a loaf, a jar and a lamp
  const g = new THREE.Group(); for (const y of [0.09, 0.25, 0.41]) for (const z of [-0.2, 0.2]) box(g, WOOD, 0.72, 0.14, 0.022, 0, y, z); for (const y of [0.09, 0.25, 0.41]) for (const x of [-0.35, 0.35]) box(g, WOOD, 0.022, 0.14, 0.38, x, y, 0); for (const x of [-0.33, 0.33]) for (const z of [-0.18, 0.18]) box(g, WOOD2, 0.04, 0.48, 0.04, x, 0.24, z); box(g, WOOD, 0.76, 0.024, 0.45, 0, 0.495, 0);
  const tin = (x, y, z, c) => { cyl(g, COL.steel, 0.037, 0.037, 0.105, x, y + 0.0525, z, 0, 0, 0, 16); cyl(g, c, 0.0378, 0.0378, 0.078, x, y + 0.0525, z, 0, 0, 0, 16); }, T = 0.507;
  tin(-0.29, T, -0.12, '#8e2f28'); tin(-0.2, T, -0.13, '#5a6b4a'); tin(-0.245, T, -0.04, '#8c7a52'); tin(-0.245, T + 0.105, -0.1, '#8e2f28'); tin(-0.13, T, -0.06, '#5a6b4a');
  const loaf = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(0.13, 0.062, 0.075), box(new THREE.Group(), '#8f6233', 1, 1, 1, 0, 0, 0).material); loaf.position.set(-0.1, T + 0.05, 0.12); loaf.rotation.y = 0.3; g.add(loaf); box(g, '#c9c0a6', 0.34, 0.006, 0.2, -0.1, T + 0.003, 0.12, 0, 0.12); // on a cloth
  cyl(g, '#6d4a22', 0.036, 0.036, 0.09, 0.08, T + 0.045, -0.1, 0, 0, 0, 14); cyl(g, COL.white, 0.034, 0.034, 0.018, 0.08, T + 0.1, -0.1, 0, 0, 0, 14); cyl(g, '#a7adb0', 0.075, 0.05, 0.022, 0.12, T + 0.012, 0.1, 0, 0, 0, 16);
  cyl(g, DARK, 0.065, 0.072, 0.05, 0.26, T + 0.025, 0, 0, 0, 0, 16); cyl(g, DARK, 0.03, 0.055, 0.05, 0.26, T + 0.225, 0, 0, 0, 0, 14); for (const x of [-0.06, 0.06]) cyl(g, COL.steel, 0.004, 0.004, 0.22, 0.26 + x, T + 0.13, 0, 0, 0, 0, 6); // the lamp, all but its glass
  return bakeGeometry(g);
}
// the smoke of a camp fire, to be seen from across the valley: a few soft cards that climb, spread and lean with the wind. Close by there is none of it (campfire.js has its own)
const T = { value: 0 }; let smoke = null;
function column(light) {
  if (!smoke) {
    const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), N = 15; geo.setIndex(q.index); geo.setAttribute('position', q.attributes.position); geo.instanceCount = N; geo.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i / N), 1)); geo.boundingSphere = new THREE.Sphere(V(5, 20, 2), 28); geo.boundingBox = new THREE.Box3(V(-3, 0, -3), V(17, 40, 10)); // (how tall it is: skyline.js hides what lies behind a hill)
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uNoise: { value: noiseMap }, uT: T, uLight: light },
      vertexShader: `attribute float seed; uniform float uT; varying vec2 vQ; varying vec3 vP;
        void main() { vec3 at = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float a = fract(uT * 0.022 + seed), s = 0.9 + a * 5.5; vQ = position.xy; vec3 c = at + vec3(a * a * 11.0 + sin(seed * 31.0 + a * 5.0) * a * 1.2, 2.0 + a * 34.0, a * a * 4.0);
          vec3 e = normalize(cameraPosition - c), r = normalize(cross(vec3(0.0, 1.0, 0.0), e)), u = cross(e, r); float d = distance(cameraPosition, at); vP = vec3(seed, a, smoothstep(0.0, 0.1, a) * pow(1.0 - a, 1.3) * smoothstep(45.0, 110.0, d) * (1.0 - smoothstep(560.0, 700.0, d)));
          gl_Position = projectionMatrix * viewMatrix * vec4(c + (r * position.x + u * position.y * 1.5) * s, 1.0); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uT, uLight; varying vec2 vQ; varying vec3 vP;
        void main() { float n = texture2D(uNoise, vQ * 0.21 + vP.x * 3.0 + vec2(0.0, -uT * 0.012)).r, a = smoothstep(1.0, 0.0, length(vQ) + (n - 0.5) * 0.8) * min(1.0, vP.z * 1.5) * 0.72; if (a < 0.004) discard; gl_FragColor = vec4(mix(vec3(0.012, 0.014, 0.018), vec3(0.23, 0.245, 0.27), clamp(uLight, 0.0, 1.0)), a);
          #include <colorspace_fragment>
        }` });
    smoke = { geo, mat };
  }
  const m = new THREE.Mesh(smoke.geo, smoke.mat); m.renderOrder = 58.2; return m;
}

export class Supplies {
  constructor(game) {
    this.g = game; const s = game.save, was = s.fit && typeof s.fit === 'object' && !Array.isArray(s.fit) ? s.fit : {}; s.fit = {};
    for (const k of KINDS) s.fit[k] = clamp(+was[k] || 0, 0, LASTS); this.left = s.fit; // (seconds of play left of each)
    this.spots = []; this.hold = 0; this.at = null; this.lookT = 0; this.build();
  }
  has(kind) { return this.left[kind] > 0; }
  gain(kind) {
    this.left[kind] = LASTS; const g = this.g, p = g.player;
    if (kind === 'food') p.health = Math.min(p.maxHealth, p.health + FIT.hp); if (kind === 'rest') g.reflex.left = g.reflex.max;
    g.campaign.store();
  }

  // ---- putting it all out ----
  build() {
    const g = this.g, W = g.world, P = g.physics, geo = { pump: pump(), lever: lever(), cans: cans(), larder: larder() }; this.glass = new THREE.MeshBasicMaterial({ color: '#5a5548' });
    const chimney = new THREE.CylinderGeometry(0.045, 0.05, 0.15, 12, 1);
    const set = (q, x, y, z, yaw, far = 150) => { const m = new THREE.Mesh(q, vertexMat); m.castShadow = q !== geo.lever; m.receiveShadow = true; m.position.set(x, y, z); m.rotation.y = yaw; g.scene.add(m); W.cull(m, x, z, 1, far); m.updateMatrixWorld(true); return m; };
    const chests = [...W.chestSpots.map((c) => c.pos), ...W.lootSpots];
    // open, level ground round (x, z), between r0 and r1 from it, clear of doors, roads and fires
    const open = (x, z, r0, r1, seed) => { let best = null, bs = 1e9;
      for (let r = r0; r <= r1; r += 1) for (let i = 0; i < 24; i++) {
        const a = seed + i * Math.PI / 12, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r, y = W.heightAt(u, v), un = W.unevenAt(u, v, 1.1); if (un > 0.4 || W.inWater(u, v, y) || W.lakeAt(u, v, 1.3) || W.inFootprint(u, v, 0.9) || W.pathDist(u, v) < 3.4 || P.blockedAt(u, v, y, 1.15) || Math.abs(P.groundAt(u, v, y + 1, 0.3) - y) > 0.15) continue;
        if (W.houses.some((h) => Math.hypot(h.door.x - u, h.door.z - v) < 2.6) || (W.hearths || []).some((h) => Math.hypot(h.x - u, h.z - v) < 5) || chests.some((c) => Math.hypot(c.x - u, c.z - v) < 2.6) || this.spots.some((s) => Math.hypot(s.x - u, s.z - v) < 3.5)) continue;
        const s = r + un * 8; if (s < bs) { bs = s; best = { x: u, z: v, y }; }
      } return best; };
    const lamp = (x, y, z, yaw) => { const m = new THREE.Mesh(chimney, this.glass); m.position.set(x + Math.cos(yaw) * 0.26, y + 0.632, z - Math.sin(yaw) * 0.26); g.scene.add(m); W.cull(m, x, z, 0.3, 110); m.updateMatrixWorld(true); };
    const food = (x, y, z, yaw, place) => { set(geo.larder, x, y, z, yaw); lamp(x, y, z, yaw); const side = Math.abs(Math.sin(yaw)) > 0.7, w = side ? 0.24 : 0.38, d = side ? 0.38 : 0.24; P.addBody(x - w, z - d, w * 2, d * 2, y, 0.6); this.spots.push({ kind: 'food', x, y, z, place }); };
    for (const p of W.pois) {
      const home = ['lodge', 'farm', 'cabins'].includes(p.type), camp = p.type === 'camp' || p.cp; if (!home && !camp) continue;
      const c = p.cp ? p.cp.fire : p, place = p.name;
      if (home) {
        const q = open(p.x, p.z, 3, p.r * 0.8, 0.4); if (q) { const yaw = Math.atan2(p.x - q.x, p.z - q.z), m = set(geo.pump, q.x, q.y, q.z, yaw), l = set(geo.lever, q.x, q.y + 1.19, q.z, yaw, 60); P.addBody(q.x - 0.16, q.z - 0.16, 0.32, 0.32, q.y, 1.1); this.spots.push({ kind: 'water', ...q, place, pump: true, lever: l, yaw, m }); }
        const r = this.indoors(p, chests); if (r) food(r.x, r.y, r.z, r.yaw, place);
      } else {
        const q = open(c.x, c.z, 5.5, 15, 1.1); if (q) { const yaw = Math.round(Math.atan2(c.x - q.x, c.z - q.z) / (Math.PI / 2)) * Math.PI / 2; set(geo.cans, q.x, q.y, q.z, yaw); const s = Math.abs(Math.sin(yaw)) > 0.7; P.addBody(q.x - (s ? 0.28 : 0.58), q.z - (s ? 0.58 : 0.28), s ? 0.56 : 1.16, s ? 1.16 : 0.56, q.y, 0.9); this.spots.push({ kind: 'water', ...q, place }); }
        const f = open(c.x, c.z, 5.5, 15, 2.7); if (f) food(f.x, f.y, f.z, Math.round(Math.atan2(c.x - f.x, c.z - f.z) / (Math.PI / 2)) * Math.PI / 2, place);
        this.spots.push({ kind: 'rest', x: c.x, z: c.z, y: W.heightAt(c.x, c.z), place });
        const sm = column(W.skyUniforms.uLight); sm.position.set(c.x, W.heightAt(c.x, c.z), c.z); g.scene.add(sm); W.cull(sm, c.x, c.z, 28, 700); sm.updateMatrixWorld(true);
      }
    }
    for (const L of W.lakes) if (!L.murky && !L.sunk) this.spots.push({ kind: 'water', x: L.x, z: L.z, y: L.level, place: L.name, lake: L });
  }
  // a place along a wall of one of the houses there, a home before a barn, the larger first; nothing in it already, and not in the way of the door
  indoors(p, chests) {
    const W = this.g.world, P = this.g.physics, near = W.interiors.rooms.filter((r) => Math.hypot(r.x - p.x, r.z - p.z) < p.r + 6 && (r.use === 'home' || r.use === 'barn')).sort((a, b) => (a.use === 'barn') - (b.use === 'barn') || b.w * b.d - a.w * a.d);
    for (const r of near) {
      const odd = r.rot & 1, hw = (odd ? r.d : r.w) / 2 - 0.25, hd = (odd ? r.w : r.d) / 2 - 0.25, y = r.y + 0.2, house = W.houses.find((h) => r.x > h.minX && r.x < h.maxX && r.z > h.minZ && r.z < h.maxZ); let best = null, bs = -1;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = -0.92; k <= 0.93; k += 0.04) {
        const x = r.x + (nx ? -nx * (hw - 0.27) : k * hw), z = r.z + (nz ? -nz * (hd - 0.27) : k * hd), ex = nx ? 0.24 : 0.39, ez = nx ? 0.39 : 0.24; if (Math.abs(x - r.x) + ex > hw || Math.abs(z - r.z) + ez > hd) continue;
        const door = house ? Math.hypot(house.door.x - x, house.door.z - z) : 9; if (door < 2.7) continue; // (clear of the open door too)
        const hit = (a0, b0, a1, b1, top) => P.query(a0, b0, a1, b1).some((c) => c.alive && !c.earth && c.maxY > y + 0.05 && c.minY < y + top && (c.type === 'cyl' ? c.x + c.r > a0 && c.x - c.r < a1 && c.z + c.r > b0 && c.z - c.r < b1 : c.maxX > a0 && c.minX < a1 && c.maxZ > b0 && c.minZ < b1));
        if (hit(x - ex, z - ez, x + ex, z + ez, 1.2)) continue; const fx = x + nx * 0.62, fz = z + nz * 0.62; if (hit(fx - 0.28, fz - 0.28, fx + 0.28, fz + 0.28, 1.6)) continue; // (room to stand before it)
        let s = 9; for (const c of chests) if (Math.abs(c.y - y) < 2) s = Math.min(s, Math.hypot(c.x - x, c.z - z)); if (s < 0.8) continue; s = Math.min(s, 2.2) - door * 0.05; if (s > bs) { bs = s; best = { x, y, z, yaw: Math.atan2(nx, nz) }; }
      }
      if (best) return best;
    }
    return null;
  }

  // ---- drinking and eating ----
  near(pl) {
    const W = this.g.world; let best = null, bd = REACH;
    for (const s of this.spots) {
      if (s.kind === 'rest') continue;
      if (s.lake) { // at its edge, or in up to the knees
        const L = s.lake; if (Math.abs(pl.pos.x - L.x) > L.r * 2.6 || Math.abs(pl.pos.z - L.z) > L.r * 2.6 || pl.pos.y > L.level + 0.9 || this.left.water > FULL || best) continue;
        for (let i = 0; i < 8 && !best; i++) { const x = pl.pos.x + Math.cos(i * Math.PI / 4) * 1.4, z = pl.pos.z + Math.sin(i * Math.PI / 4) * 1.4; if (W.lakeAt(x, z) === L && L.level - W.heightAt(x, z) > 0.08) best = s; } continue;
      }
      const d = Math.hypot(s.x - pl.pos.x, s.z - pl.pos.z); if (d >= bd || Math.abs(s.y - pl.pos.y) > 1.3) continue;
      _o.set(pl.pos.x, pl.pos.y + 1.3, pl.pos.z); _d.set(s.x, s.y + 0.75, s.z).sub(_o); const n = _d.length(); if (this.g.physics.raycast(_o, _d.divideScalar(n), n - 0.15, null, false)) continue; // (not through the wall)
      bd = d; best = s;
    }
    return best;
  }
  use(pl, dt, input) {
    const g = this.g, s = !pl.swimming && !pl.box.on ? this.near(pl) : null, drop = () => { if (this.hold) g.hud.progress(null); this.hold = 0; };
    if (!s) { drop(); this.at = null; return false; } if (this.at !== s) { drop(); this.at = s; }
    if (!this.hold) for (const c of g.loot.chests) if (!c.opened && Math.hypot(c.pos.x - pl.pos.x, c.pos.z - pl.pos.z) < Math.hypot(s.x - pl.pos.x, s.z - pl.pos.z) && Math.hypot(c.pos.x - pl.pos.x, c.pos.z - pl.pos.z) < 1.6) return false; // (a supply crate is nearer)
    const k = s.kind, T = TIME[k]; if (this.left[k] > FULL) { drop(); g.hud.prompt(k === 'water' ? 'You are not thirsty' : 'You are not hungry'); return true; }
    g.hud.prompt(`<b>Hold E</b> ${SAYS[k]}`); if (!input.down('KeyE')) { drop(); return true; }
    if (this.hold > 0) pl.task = { kind: k === 'water' ? 'drink' : 'eat', t: Math.min(1, this.hold / T), time: this.hold, dur: T, fill: k === 'water' ? FILL : 0, pump: !!s.pump, low: !!s.lake };
    if (!pl.kneelFor()) return true;
    // he faces what he takes it from; then, with it in his hands, he turns to where it is seen (healanim.js), whichever way is the shorter
    const has = this.hold > (k === 'water' ? FILL : 0.35); if (!this.hold) this.turned = null; if (has && this.turned === null) { const q = (v) => Math.atan2(Math.sin(v - pl.bodyYaw), Math.cos(v - pl.bodyYaw)), l = q(pl.yaw + SEEN), r = q(pl.yaw - SEEN); this.turned = Math.abs(l) < Math.abs(r) ? pl.yaw + SEEN : pl.yaw - SEEN; }
    if (has) { pl.workYaw = this.turned; pl.workAt = g.time; } else if (!s.lake) { pl.workYaw = Math.atan2(-(s.x - pl.pos.x), -(s.z - pl.pos.z)); pl.workAt = g.time; }
    const on = (t) => this.hold < t && this.hold + dt >= t, A = g.audio;
    if (k === 'water') { if (on(0.08)) A.meal('pour', 0.5); if (s.pump && (on(0.05) || on(0.6))) A.lock('strain', pl.pos, 0.35); for (const t of [2.4, 2.82, 3.24]) if (on(t)) A.meal('gulp', 0.55); if (s.lever) this.stroke(s, this.hold < FILL ? Math.sin(this.hold / 0.575 * Math.PI) ** 2 : 0); }
    else { if (on(0.55)) A.meal('tin0', 0.4); if (on(0.72)) A.meal('tin1', 0.45); for (const t of [1.36, 3.21]) if (on(t)) A.meal('spoon', 0.4); }
    this.hold += dt; g.hud.progress(k === 'water' ? 'Drinking' : 'Eating', this.hold / T);
    if (this.hold >= T) { drop(); if (s.lever) this.stroke(s, 0); this.gain(k); A.cloth(); g.hud.toast(k === 'water' ? 'Watered: steadier aim for 30 minutes' : 'Fed: more health and faster bandages for 30 minutes', 3); }
    return true;
  }
  stroke(s, k) { s.lever.rotation.set(-k * 0.6, s.yaw, 0, 'YXZ'); s.lever.updateMatrix(); s.lever.updateMatrixWorld(true); }

  // ---- every frame ----
  update(dt) {
    const g = this.g, pl = g.player, L = this.left; T.value += dt; if (T.value > 6000) T.value = 0;
    for (const k of KINDS) if (L[k] > 0 && (L[k] = Math.max(0, L[k] - dt)) === 0) { if (k === 'rest') g.reflex.left = Math.min(g.reflex.left, g.reflex.max); }
    if (pl.health > pl.maxHealth) pl.health = pl.maxHealth;
    if ((this.lookT -= dt) > 0) return; this.lookT = 0.5;
    const night = g.tod && g.tod.night ? 1 : 0; if (night !== this.night) { this.night = night; this.glass.color.set(night ? '#ffb45e' : '#6d6656'); }
    // the one time Reaper 2 says anything about it: the first place they come by, with nothing else going on
    if (g.save.fitTold || !g.mate || !g.mate.on || !pl.alive || pl.riding || pl.chute || pl.mode !== 'ground' || g.campaign.fighting) return;
    for (const s of this.spots) if (s.kind !== 'rest' && !s.lake && !this.has(s.kind) && Math.hypot(s.x - pl.pos.x, s.z - pl.pos.z) < 26 && Math.abs(s.y - pl.pos.y) < 8) {
      g.save.fitTold = true; g.mate.say(s.kind === 'food' ? 'Might be some food around here, if you\'re hungry.' : s.pump ? 'There\'s a pump over there, if you\'re thirsty.' : 'There\'s clean water over there, if you\'re thirsty.', true); break;
    }
  }
  // Beside the health bar: a small sign for each he has, paler as it runs down. None of them: nothing at all.
  show(el) {
    const sig = KINDS.map((k) => Math.ceil(this.left[k] / LASTS * 12)).join(); if (sig === this.sig) return; this.sig = sig;
    el.innerHTML = KINDS.filter((k) => this.has(k)).map((k) => `<svg viewBox="0 0 16 16" style="opacity:${lerp(0.4, 1, this.left[k] / LASTS).toFixed(2)}"><path d="${SIGNS[k]}"/></svg>`).join('');
  }
}
// a drop, a tin, a tent: the same in the corner of the screen and on the maps (tacmap.js)
export const SIGNS = {
  water: 'M8 1.2C10 4.4 12.8 7 12.8 10.2A4.8 4.8 0 0 1 3.2 10.2C3.2 7 6 4.4 8 1.2Z',
  food: 'M3.4 2.2H12.6V4H3.4ZM3.9 5H12.1V11H3.9ZM3.4 12H12.6V13.8H3.4Z',
  rest: 'M8 2L15 13.6H10.4L8 8.6L5.6 13.6H1Z',
};
export const TINTS = { water: '#8fc0dc', food: '#d9ad6c', rest: '#dcd5bd' };
