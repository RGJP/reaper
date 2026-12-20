// What lies on the floor of the woods: fallen trunks going green with moss (under snow up north,
// bleached grey in the desert), old stumps, ferns in clumps round the trees, and mushrooms at the
// foot of the dead wood. Fixed by where the trees stand and its own dice, so the rest of the island
// stays as it was. Every kind is instanced in big squares that are only drawn near the camera.
import * as THREE from 'three';
import { bakeGeometry, vertexMat } from './merge.js';
import { mulberry32 } from './util.js';

const lam = new Map();
const col = (c) => { let m = lam.get(c); if (!m) lam.set(c, (m = new THREE.MeshLambertMaterial({ color: c }))); return m; };
const add = (g, geo, c, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, col(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };

const LOG_L = 4.6, LOG_R = 0.33;
// A trunk lying along x: bark, the pale broken ends with their rings, two snapped-off branches,
// and on top a cover of moss or snow (or nothing, sun-bleached).
function logGeo(cover, bark) {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(LOG_R * 0.86, LOG_R, LOG_L, 9, 1, true), bark, 0, 0, 0, 0, 0, Math.PI / 2);
  const wood = cover === 'bleached' ? '#cfc3ad' : '#a88a62', ring = cover === 'bleached' ? '#a99c86' : '#6e5638';
  for (const s of [-1, 1]) {
    const r = s < 0 ? LOG_R : LOG_R * 0.86;
    add(g, new THREE.CircleGeometry(r, 9), wood, s * LOG_L / 2, 0, 0, 0, s * Math.PI / 2);
    add(g, new THREE.RingGeometry(r * 0.45, r * 0.52, 9), ring, s * (LOG_L / 2 + 0.005), 0, 0, 0, s * Math.PI / 2);
  }
  const stub = new THREE.CylinderGeometry(0.035, 0.06, 0.55, 5, 1, true); stub.translate(0, 0.27, 0);
  add(g, stub, bark, 0.6, LOG_R * 0.6, 0.05, 0.5, 0, -0.9); add(g, stub, bark, -1.2, 0.05, LOG_R * 0.7, 1.2, 0, 0.3);
  if (cover === 'moss' || cover === 'snow') {
    const top = new THREE.CylinderGeometry(LOG_R * 0.9, LOG_R * 1.04, LOG_L * 0.82, 9, 1, true, Math.PI / 2 - 1.15, 2.3); // over the top once it lies down
    add(g, top, cover === 'moss' ? '#4a5528' : '#eef3f6', -0.1, 0.012, 0, 0, 0, Math.PI / 2);
  }
  return bakeGeometry(g);
}
// An old stump: flared at the root, sawn or snapped at the top, darker heartwood showing.
function stumpGeo(cover) {
  const g = new THREE.Group(), h = 0.55;
  add(g, new THREE.CylinderGeometry(0.24, 0.3, h, 9, 1, true), '#5a4c3a', 0, h / 2 - 0.08, 0);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4, root = new THREE.ConeGeometry(0.09, 0.6, 4); root.rotateZ(Math.PI / 2 + 0.35).translate(0.3, 0.02, 0); add(g, root, '#544636', 0, 0, 0, 0, a, 0); }
  const top = new THREE.CircleGeometry(0.24, 9); top.rotateX(-Math.PI / 2).rotateZ(0.12);
  add(g, top, cover === 'snow' ? '#eef3f6' : '#a78b62', 0, h - 0.08, 0);
  if (cover !== 'snow') { const heart = new THREE.CircleGeometry(0.1, 8); heart.rotateX(-Math.PI / 2).rotateZ(0.12); add(g, heart, '#6c5236', 0, h - 0.075, 0); }
  else add(g, new THREE.SphereGeometry(0.25, 8, 3, 0, 6.29, 0, 1.2), '#eef3f6', 0, h - 0.2, 0);
  return bakeGeometry(g);
}
// A fern: fronds arching out of the crown, each a rib with leaflets down both sides that shorten
// towards the tip. White-ish in its vertices so each clump takes its own colour.
function fernGeo() {
  const P = [], N = [], C = [], I = [], r = mulberry32(31);
  const v = (p, n, c) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(c, c * 1.02, c * 0.92); return P.length / 3 - 1; };
  const up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3();
  const F = 7, S = 6;
  for (let f = 0; f < F; f++) {
    const a = (f / F) * Math.PI * 2 + r() * 0.5, len = 0.62 + r() * 0.3, rise = 0.95 + r() * 0.35;
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-d.z, 0, d.x);
    // the rib: up and out, drooping at the end
    const rib = (t) => d.clone().multiplyScalar(len * t).addScaledVector(up, len * (rise * t - 1.15 * t * t) * 0.9);
    n.copy(d).multiplyScalar(0.35).add(up).normalize();
    for (let s = 1; s <= S; s++) {
      const t0 = (s - 0.5) / (S + 0.6), t1 = (s + 0.5) / (S + 0.6), w = 0.17 * Math.sin(Math.PI * Math.min(1, (s + 0.4) / (S + 0.4)) * 0.92) + 0.03;
      const a0 = rib(t0), a1 = rib(t1), mid = a0.clone().lerp(a1, 0.5), k = 0.55 + 0.45 * (s / S);
      for (const sg of [-1, 1]) {
        const tip = mid.clone().addScaledVector(side, sg * w).addScaledVector(d, w * 0.5).addScaledVector(up, -w * 0.25);
        I.push(v(a0, n, k * 0.8), v(a1, n, k * 0.9), v(tip, n, k));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}
// A few mushrooms, a big one and its little ones: cap, gills and a pale stem.
function mushroomGeo() {
  const g = new THREE.Group(), r = mulberry32(17);
  for (let i = 0; i < 5; i++) {
    const s = i === 0 ? 1 : 0.45 + r() * 0.4, a = i * 2.3, d = i ? 0.06 + r() * 0.1 : 0, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.09 * s, lean = (r() - 0.5) * 0.4;
    add(g, new THREE.CylinderGeometry(0.012 * s, 0.017 * s, h, 5, 1, true), '#e2d8c4', x, h / 2, z, lean * 0.4, 0, lean * 0.4);
    add(g, new THREE.SphereGeometry(0.05 * s, 7, 3, 0, 6.29, 0, 1.25), '#ffffff', x, h - 0.008 * s, z, lean, 0, lean);
    const gill = new THREE.CircleGeometry(0.045 * s, 7); gill.rotateX(Math.PI / 2); add(g, gill, '#cdbfa6', x, h + 0.005 * s, z, lean, 0, lean);
  }
  return bakeGeometry(g);
}

// Both sides of a leaf lit alike, as if light came through it.
function fernMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export function buildLitter(world, { FOREST, SNOW, DESERT, SWAMP, AUTUMN }) {
  const r = mulberry32(4242), P = world.physics;
  const kinds = new Map(); // name -> { geo, mat, cast, maxDist, list: [{x, y, z, rx, ry, rz, s, c}] }
  // small things in small squares, so fewer of them are drawn beyond the few metres they show at
  const kind = (name, make, mat, cast, maxDist) => { let k = kinds.get(name); if (!k) kinds.set(name, (k = { make, mat, cast, maxDist, size: maxDist < 60 ? 80 : 160, list: [] })); return k; };
  const fernMat = fernMaterial();
  const free = (x, z, y, rad) => world.isClear(x, z, 0.5) && !P.blockedAt(x, z, y, rad) && !world.inBase(x, z, 4);

  const fernCols = {
    [FOREST]: ['#56742f', '#4a6a2b', '#62803a'], [SWAMP]: ['#5a6530', '#4b5a28', '#6b7238'],
    [AUTUMN]: ['#a8702e', '#8f7a35', '#b5893c', '#6f7a32'],
  };
  const mushCols = ['#9a6a43', '#b98b56', '#7d5636', '#c9a36b', '#8a4a2e'];
  const barkOf = { [FOREST]: '#4f4538', [SWAMP]: '#4a4636', [AUTUMN]: '#55483a', [SNOW]: '#4b4540', [DESERT]: '#9e9585' };
  const mushroom = (x, z) => {
    const y = world.heightAt(x, z);
    kind('mush', mushroomGeo, vertexMat, false, 28).list.push({ x, y: y - 0.01, z, ry: r() * 6.3, s: 0.8 + r() * 0.7, c: new THREE.Color(mushCols[Math.floor(r() * mushCols.length)]) });
  };

  for (const t of world.trees) {
    const b = world.dominantBiome(t.x, t.z), wooded = b === FOREST || b === AUTUMN || b === SWAMP;
    // ferns in clumps round the trees in the green and autumn woods and the swamp
    if (wooded && r() < (b === SWAMP ? 0.4 : 0.3)) {
      const n = 2 + Math.floor(r() * 4), cols = fernCols[b];
      for (let i = 0; i < n; i++) {
        const a = r() * 6.3, d = 1.2 + r() * 3.5, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
        if (!world.isClear(x, z, 0.3)) continue;
        const c = new THREE.Color(cols[Math.floor(r() * cols.length)]).multiplyScalar(0.85 + r() * 0.3);
        kind('fern', fernGeo, fernMat, false, 45).list.push({ x, y: world.heightAt(x, z) - 0.04, z, ry: r() * 6.3, s: 1.0 + r() * 0.9, c });
      }
    }
    // a fallen trunk now and then, lying where it came down
    const fall = b === DESERT ? 0.25 : b === SNOW ? 0.06 : b === SWAMP ? 0.1 : 0.07;
    if (r() < fall) {
      const a = r() * 6.3, d = 2.5 + r() * 3, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, yaw = r() * 6.3, s = b === DESERT ? 0.6 + r() * 0.25 : 0.8 + r() * 0.3;
      const hx = Math.cos(yaw) * LOG_L * s / 2, hz = -Math.sin(yaw) * LOG_L * s / 2;
      const y0 = world.heightAt(x - hx, z - hz), y1 = world.heightAt(x + hx, z + hz), yc = world.heightAt(x, z);
      if (Math.abs(y1 - y0) < LOG_L * s * 0.35 && [-1, -0.5, 0, 0.5, 1].every((k) => free(x + hx * k, z + hz * k, world.heightAt(x + hx * k, z + hz * k), 0.6))) {
        const cover = b === DESERT ? 'bleached' : b === SNOW ? 'snow' : b === AUTUMN ? 'bare' : 'moss';
        const R = LOG_R * s, y = Math.min((y0 + y1) / 2, yc) + R * 0.45; // a little sunk in, low enough to step over
        kind('log-' + cover + b, () => logGeo(cover, barkOf[b]), vertexMat, true, 150).list.push({ x, y, z, rx: 0, ry: yaw, rz: Math.atan2(y1 - y0, LOG_L * s), roll: cover === 'bleached' ? r() * 6.3 : (r() - 0.5) * 0.5, s });
        // walk over it, take cover behind it: a row of low boxes down its length
        for (let k = -1; k <= 1.001; k += 0.25) {
          const px = x + hx * k, pz = z + hz * k, low = Math.min(world.heightAt(px - R - 0.4, pz), world.heightAt(px + R + 0.4, pz), world.heightAt(px, pz - R - 0.4), world.heightAt(px, pz + R + 0.4));
          const top = Math.min(y + (y1 - y0) * k / 2 + R, low + 0.42); // never more than a step above the ground beside it
          P.add({ type: 'box', kind: 'tree', minX: px - R, maxX: px + R, minZ: pz - R, maxZ: pz + R, minY: top - 2 * R - 0.4, maxY: top });
        }
        if (b !== DESERT && b !== SNOW && r() < 0.6) mushroom(x + hx * 0.85 + (r() - 0.5) * 0.6, z + hz * 0.85 + (r() - 0.5) * 0.6);
      }
    }
    // stumps where trees were felled or broke off
    if (b !== DESERT && r() < 0.05) {
      const a = r() * 6.3, d = 3 + r() * 4, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, y = world.heightAt(x, z);
      if (free(x, z, y, 0.5)) {
        const snow = b === SNOW, s = 0.8 + r() * 0.5;
        kind(snow ? 'stump-snow' : 'stump', () => stumpGeo(snow ? 'snow' : 'wood'), vertexMat, true, 120).list.push({ x, y, z, ry: r() * 6.3, s });
        P.add({ type: 'cyl', kind: 'tree', x, z, r: 0.26 * s, minY: y - 0.5, maxY: y + 0.47 * s });
        if (!snow && r() < 0.5) mushroom(x + (r() - 0.5) * 0.9, z + (r() - 0.5) * 0.9);
      }
    }
    if (wooded && r() < 0.03) mushroom(t.x + (r() - 0.5) * 2.5, t.z + (r() - 0.5) * 2.5);
  }

  // one instanced mesh per kind and big square, left out of the scene when far away
  let total = 0;
  for (const k of kinds.values()) {
    const geo = k.make(), buckets = new Map();
    for (const e of k.list) { const key = `${Math.floor(e.x / k.size)}:${Math.floor(e.z / k.size)}`; let b = buckets.get(key); if (!b) buckets.set(key, (b = [])); b.push(e); }
    for (const [key, list] of buckets) {
      const mesh = new THREE.InstancedMesh(geo, k.mat, list.length);
      list.forEach((e, i) => {
        _q.setFromEuler(_e.set(e.roll || 0, e.ry, e.rz || 0, 'YZX'));
        mesh.setMatrixAt(i, _m.compose(_p.set(e.x, e.y, e.z), _q, _s.setScalar(e.s)));
        if (e.c) mesh.setColorAt(i, e.c);
      });
      mesh.castShadow = k.cast; mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.userData.litter = true;
      world.scene.add(mesh);
      const [cx, cz] = key.split(':').map(Number);
      world.cull(mesh, (cx + 0.5) * k.size, (cz + 0.5) * k.size, k.size * 0.72, k.maxDist);
      total += list.length;
    }
  }
  world.litterCount = total; world.litter = kinds; // (kept for inspection)
}
