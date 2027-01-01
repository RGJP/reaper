// What makes a lake look like a lake and not a puddle of paint: reed beds and cattails in the
// shallows, lily pads out on the calm water, rocks along the waterline.
import * as THREE from 'three';
import { bakeGeometry, vertexMat } from './merge.js';
import { mulberry32 } from './util.js';
import { leafMaterial, reedGeometry } from './flora.js';
import { LAY, rockMaterial } from './surface.js';
import { ROCKS } from './rockdata.js';

const lam = new Map();
const col = (c) => { let m = lam.get(c); if (!m) { lam.set(c, (m = new THREE.MeshLambertMaterial({ color: c }))); if (c === '#3f5a28') m.userData.lay = LAY.leather; } return m; };
const add = (g, geo, c, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, col(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); g.add(m); return m; };

// A lily pad with its notch, lying on the water; sometimes a flower on it.
function padGeo(flower) {
  const g = new THREE.Group(), pad = new THREE.CircleGeometry(0.24, 12, 0.35, Math.PI * 2 - 0.35); pad.rotateX(-Math.PI / 2);
  add(g, pad, '#3f5a28', 0, 0, 0); // (the fine creases and shine of a waxy leaf: see col)
  if (flower) { for (let i = 0; i < 6; i++) add(g, new THREE.ConeGeometry(0.035, 0.11, 3), '#f2ecef', Math.cos(i) * 0.04, 0.04, Math.sin(i) * 0.04, Math.cos(i) * 0.7, 0, Math.sin(i) * 0.7); add(g, new THREE.SphereGeometry(0.025, 6, 4), '#e6c23a', 0, 0.05, 0); }
  return bakeGeometry(g);
}
const _t = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();

export function buildLakeLife(world, { SNOW, DESERT }) {
  const scene = world.scene;
  const reeds = [], dryReeds = [], pads = [], flowers = [], rocks = [];
  for (const L of world.lakes) {
    if (L.sunk) continue;
    const r = mulberry32(L.seed || 1), biome = world.dominantBiome(L.x, L.z), icy = biome === SNOW, desert = biome === DESERT;
    // a spot at a share t of the way out to the shore, in direction a
    const at = (a, t) => { const R = world.rimAt(L, a) * L.r * t; return [L.x + Math.cos(a) * R, L.z + Math.sin(a) * R]; };
    const depth = (x, z) => L.level - world.heightAt(x, z);
    // reed beds: in runs along the shallows, thick in the swamp, thin elsewhere, none in the frozen north
    const beds = icy ? 0 : Math.round(L.r * (L.murky ? 0.55 : 0.32)) + 1;
    for (let b = 0; b < beds; b++) {
      const a0 = r() * Math.PI * 2, run = 3 + Math.floor(r() * (L.murky ? 9 : 6));
      for (let i = 0; i < run; i++) {
        const a = a0 + (i / L.r) * (1.1 + r() * 0.6);
        for (let k = 0; k < 6; k++) {
          const [x, z] = at(a + (r() - 0.5) * 0.05, 0.7 + r() * 0.3), dd = depth(x, z);
          if (dd > -0.15 && dd < 0.75) { (desert && r() < 0.4 ? dryReeds : reeds).push([x, L.level, z, r() * 6.28, 0.75 + r() * 0.55]); break; }
        }
      }
    }
    if (L.isle) for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = L.isle.r * (0.6 + r() * 0.6); reeds.push([L.isle.x + Math.cos(a) * d, L.level, L.isle.z + Math.sin(a) * d, r() * 6.28, 0.8 + r() * 0.5]); }
    // lily pads, in rafts on the open water (not on ice, not in a cold tarn)
    if (!icy) {
      const rafts = Math.round(L.r * (L.murky ? 0.18 : 0.12)) + 1;
      for (let f = 0; f < rafts; f++) {
        const [cx, cz] = at(r() * 6.28, 0.45 + r() * 0.35);
        if (depth(cx, cz) < 0.4) continue;
        const n = 5 + Math.floor(r() * 12);
        for (let i = 0; i < n; i++) {
          const x = cx + (r() - 0.5) * 3.2, z = cz + (r() - 0.5) * 3.2;
          if (depth(x, z) < 0.3) continue;
          (r() < 0.1 ? flowers : pads).push([x, L.level + 0.012 + r() * 0.004, z, r() * 6.28, 0.7 + r() * 0.6]);
        }
      }
    }
    // rocks along the waterline: more of them round the cold, rocky tarns
    const nr = Math.round(L.r * (icy ? 0.4 : 0.15));
    for (let i = 0; i < nr; i++) {
      const [x, z] = at(r() * 6.28, 0.85 + r() * 0.25), y = world.heightAt(x, z);
      rocks.push([x, Math.max(y, L.level - 0.2) - 0.1, z, r() * 6.28, 0.5 + r() * 1.1]);
    }
  }


  // one instanced mesh per kind and 80 m square, drawn with the shared vertex-colour material and left
  // out of the scene when far off (one mesh across the whole map was drawn, reeds and all, from anywhere)
  const meshes = [], SQ = 80;
  const inst = (geo, list, shadow = false, far = 170, mat = vertexMat, tints = null) => {
    const buckets = new Map();
    for (const e of list) { const k = `${Math.floor(e[0] / SQ)}:${Math.floor(e[2] / SQ)}`; let b = buckets.get(k); if (!b) buckets.set(k, (b = [])); b.push(e); }
    for (const [k, part] of buckets) {
      const m = new THREE.InstancedMesh(geo, mat, part.length);
      part.forEach(([x, y, z, ry, s], i) => { if (tints) m.setColorAt(i, _t.set(tints[(i * 7 + Math.abs(Math.round(x * 3))) % 4])); _q.setFromEuler(_e.set(0, ry, 0)); m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s))); });
      m.instanceMatrix.needsUpdate = true; m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); m.frustumCulled = true;
      scene.add(m); meshes.push(m);
      const [cx, cz] = k.split(':').map(Number);
      world.cull(m, (cx + 0.5) * SQ, (cz + 0.5) * SQ, SQ * 0.72, far);
    }
  };
  const blades = leafMaterial(), reed = reedGeometry(); world.reedTime = blades.userData.time;
  inst(reed, reeds, true, 170, blades, ['#5f7034', '#6d7a3a', '#55662f', '#7a8046']); inst(reed, dryReeds, true, 170, blades, ['#a08c5a', '#ab9868', '#8d7c54', '#a08c5a']);
  inst(padGeo(false), pads); inst(padGeo(true), flowers);
  // shore stones: one of the scanned boulders again, small, half sunk and weedy
  const R0 = ROCKS[2], rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(R0.p.map((v, i) => v / 1000 * (i % 3 === 1 ? 0.48 : 0.62)), 3)); rg.setIndex(R0.i); rg.computeVertexNormals();
  inst(rg, rocks, true, 170, rockMaterial('moss', '#454f2c', 0.7), ['#7c7a72', '#6c6a63', '#86837a', '#716c62']);
  world.shoreRocks = { geo: rg, list: rocks }; // solid: the world gives them colliders once physics is up (populate)
}
