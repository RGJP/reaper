// What makes a lake look like a lake and not a puddle of paint: reed beds and cattails in the
// shallows, lily pads out on the calm water, rocks along the waterline, a heron fishing in the
// reeds, ducks paddling about, and a few birds wheeling over the bigger ones.
import * as THREE from 'three';
import { bakeGeometry, vertexMat } from './merge.js';
import { mulberry32 } from './util.js';

const lam = new Map();
const col = (c) => { let m = lam.get(c); if (!m) lam.set(c, (m = new THREE.MeshLambertMaterial({ color: c }))); return m; };
const add = (g, geo, c, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, col(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); g.add(m); return m; };

// A clump of reeds: thin blades of different heights, leaning out, a few cattails among them.
function reedGeo(dry) {
  const g = new THREE.Group(), r = mulberry32(5), blade = new THREE.ConeGeometry(0.018, 1, 3, 1); blade.translate(0, 0.5, 0);
  const greens = dry ? ['#9c8a5a', '#a8976a', '#857652'] : ['#5d6e37', '#6f7d3f', '#4f6030', '#7b8447'];
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.45, h = 0.9 + r() * 1.3, lean = 0.08 + r() * 0.22;
    add(g, blade, greens[i % greens.length], Math.cos(a) * d, -0.3, Math.sin(a) * d, Math.sin(a) * lean, 0, -Math.cos(a) * lean, 1, h, 1);
  }
  const head = new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6);
  for (let i = 0; i < 5; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.35, h = 1.3 + r() * 0.6;
    add(g, new THREE.CylinderGeometry(0.006, 0.008, h, 3), '#6c7342', Math.cos(a) * d, -0.3 + h / 2, Math.sin(a) * d);
    add(g, head, '#5a3d26', Math.cos(a) * d, -0.3 + h - 0.08, Math.sin(a) * d);
  }
  return bakeGeometry(g);
}
// A lily pad with its notch, lying on the water; sometimes a flower on it.
function padGeo(flower) {
  const g = new THREE.Group(), pad = new THREE.CircleGeometry(0.24, 12, 0.35, Math.PI * 2 - 0.35); pad.rotateX(-Math.PI / 2);
  add(g, pad, '#486a2c', 0, 0, 0);
  if (flower) { for (let i = 0; i < 6; i++) add(g, new THREE.ConeGeometry(0.035, 0.11, 3), '#f2ecef', Math.cos(i) * 0.04, 0.04, Math.sin(i) * 0.04, Math.cos(i) * 0.7, 0, Math.sin(i) * 0.7); add(g, new THREE.SphereGeometry(0.025, 6, 4), '#e6c23a', 0, 0.05, 0); }
  return bakeGeometry(g);
}
function rockGeo() {
  const g = new THREE.Group();
  add(g, new THREE.DodecahedronGeometry(0.5, 0), '#7c7a72', 0, 0, 0, 0.3, 0.6, 0.1, 1.3, 0.55, 1);
  add(g, new THREE.DodecahedronGeometry(0.28, 0), '#6c6a63', 0.55, -0.08, 0.2, 0.5, 0.2, 0.3, 1, 0.7, 1.1);
  return bakeGeometry(g);
}
// A mallard drake (a hen is near enough the same shape), about 0.55 m from bill to tail.
function duckGeo() {
  const g = new THREE.Group(), ball = new THREE.SphereGeometry(1, 10, 7);
  add(g, ball, '#7d6c58', 0, 0.06, 0, 0, 0, 0, 0.12, 0.08, 0.22); // body
  add(g, ball, '#a9a39a', 0, 0.09, 0.02, 0, 0, 0, 0.11, 0.06, 0.16); // grey flank and back
  add(g, ball, '#3a2c22', 0, 0.09, -0.12, 0, 0, 0, 0.09, 0.07, 0.07); // brown breast
  add(g, ball, '#2c5a35', 0, 0.2, -0.15, 0, 0, 0, 0.055, 0.055, 0.06); // green head
  add(g, new THREE.BoxGeometry(0.035, 0.016, 0.07), '#d8a640', 0, 0.19, -0.22, 0.15); // bill
  add(g, new THREE.ConeGeometry(0.04, 0.1, 4), '#2a2826', 0, 0.1, 0.22, Math.PI / 2 + 0.5); // tail
  return bakeGeometry(g);
}
// A grey heron, standing in the shallows, neck folded, waiting.
function heronGeo() {
  const g = new THREE.Group(), ball = new THREE.SphereGeometry(1, 10, 7), grey = '#9ea3a6';
  add(g, ball, grey, 0, 0.78, 0, -0.5, 0, 0, 0.1, 0.12, 0.22);
  add(g, ball, '#5a5f63', 0, 0.82, 0.04, -0.5, 0, 0, 0.105, 0.09, 0.18); // dark wings folded
  add(g, new THREE.CylinderGeometry(0.025, 0.035, 0.32, 6), '#d9dcdc', 0, 0.98, -0.14, 0.45);
  add(g, ball, '#e5e7e6', 0, 1.13, -0.2, 0, 0, 0, 0.04, 0.04, 0.06);
  add(g, new THREE.BoxGeometry(0.12, 0.004, 0.012), '#1c1d1e', 0, 1.15, -0.2, 0, Math.PI / 2, 0); // black crest
  add(g, new THREE.ConeGeometry(0.014, 0.15, 4), '#c9a23e', 0, 1.12, -0.3, -Math.PI / 2);
  for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.008, 0.008, 0.75, 4), '#7c6f55', s * 0.04, 0.35, 0.02, 0, 0, s * 0.03);
  return bakeGeometry(g);
}
// A gull, wings separate so they can beat.
function gullGeo() {
  const g = new THREE.Group(), ball = new THREE.SphereGeometry(1, 8, 6);
  add(g, ball, '#e9ebea', 0, 0, 0, 0, 0, 0, 0.06, 0.055, 0.2);
  add(g, ball, '#eceeed', 0, 0.03, -0.17, 0, 0, 0, 0.045, 0.045, 0.05);
  add(g, new THREE.ConeGeometry(0.012, 0.06, 4), '#d6b23a', 0, 0.03, -0.24, -Math.PI / 2);
  add(g, new THREE.ConeGeometry(0.05, 0.12, 4), '#dfe2e1', 0, 0, 0.22, Math.PI / 2, Math.PI / 4);
  return bakeGeometry(g);
}
function wingGeo(side) {
  const shape = new THREE.Shape([[0, 0.07], [0.32, 0.03], [0.55, -0.05], [0.3, -0.07], [0, -0.06]].map(([x, z]) => new THREE.Vector2(x * side, z)));
  const geo = new THREE.ShapeGeometry(shape); geo.rotateX(Math.PI / 2);
  const g = new THREE.Group();
  add(g, geo, '#b9bfc3', 0, 0, 0);
  const tip = new THREE.ShapeGeometry(new THREE.Shape([[0.42, -0.0], [0.55, -0.05], [0.42, -0.07]].map(([x, z]) => new THREE.Vector2(x * side, z)))); tip.rotateX(Math.PI / 2);
  add(g, tip, '#242526', 0, 0.002, 0);
  const b = bakeGeometry(g);
  return b;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _w = new THREE.Matrix4();

export function buildLakeLife(world, { SNOW, DESERT }) {
  const scene = world.scene;
  const reeds = [], dryReeds = [], pads = [], flowers = [], rocks = [], herons = [], flocks = [], gulls = [];
  for (const L of world.lakes) {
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
    if (L.murky && L.r > 12 && reeds.length) { const h = reeds[reeds.length - 1 - Math.floor(r() * Math.min(6, reeds.length))]; herons.push([h[0] + 0.8, L.level - 0.35, h[2] + 0.4, r() * 6.28, 1]); }
    if (!icy && L.r >= 15 && !L.pool) flocks.push({ L, n: 3 + Math.floor(r() * 3), ph: r() * 100, w: (r() < 0.5 ? -1 : 1) * (0.012 + r() * 0.01), rr: 0.4 + r() * 0.15 });
    if (L.name && L.r >= 22) for (let i = 0; i < 2 + Math.floor(r() * 2); i++) gulls.push({ L, rad: L.r * (0.5 + r() * 0.6), h: 16 + r() * 16, w: (0.18 + r() * 0.1) * (r() < 0.5 ? -1 : 1), ph: r() * 6.28, fl: r() * 6.28 });
  }

  // one instanced mesh per kind and 80 m square, drawn with the shared vertex-colour material and left
  // out of the scene when far off (one mesh across the whole map was drawn, reeds and all, from anywhere)
  const meshes = [], SQ = 80;
  const inst = (geo, list, shadow = false, far = 170) => {
    const buckets = new Map();
    for (const e of list) { const k = `${Math.floor(e[0] / SQ)}:${Math.floor(e[2] / SQ)}`; let b = buckets.get(k); if (!b) buckets.set(k, (b = [])); b.push(e); }
    for (const [k, part] of buckets) {
      const m = new THREE.InstancedMesh(geo, vertexMat, part.length);
      part.forEach(([x, y, z, ry, s], i) => { _q.setFromEuler(_e.set(0, ry, 0)); m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s))); });
      m.instanceMatrix.needsUpdate = true; m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); m.frustumCulled = true;
      scene.add(m); meshes.push(m);
      const [cx, cz] = k.split(':').map(Number);
      world.cull(m, (cx + 0.5) * SQ, (cz + 0.5) * SQ, SQ * 0.72, far);
    }
  };
  inst(reedGeo(false), reeds, true); inst(reedGeo(true), dryReeds, true);
  inst(padGeo(false), pads); inst(padGeo(true), flowers);
  const rg = rockGeo(); inst(rg, rocks, true);
  world.shoreRocks = { geo: rg, list: rocks }; // solid: the world gives them colliders once physics is up (populate)
  inst(heronGeo(), herons, true);

  // ducks paddle in a loose line, round and about the open water, bobbing
  const ducks = [];
  for (const f of flocks) for (let i = 0; i < f.n; i++) ducks.push({ f, i, off: [(Math.sin(i * 2.3) * 0.7), i * 0.9] });
  const duckMesh = ducks.length ? new THREE.InstancedMesh(duckGeo(), vertexMat, ducks.length) : null;
  if (duckMesh) { duckMesh.frustumCulled = false; duckMesh.castShadow = true; scene.add(duckMesh); }
  // gulls wheel high over the bigger lakes, now and then a few wingbeats
  const gullMesh = gulls.length ? new THREE.InstancedMesh(gullGeo(), vertexMat, gulls.length) : null;
  const wingMesh = gulls.length ? [1, -1].map((s) => new THREE.InstancedMesh(wingGeo(s), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), gulls.length)) : [];
  for (const m of [gullMesh, ...wingMesh]) if (m) { m.frustumCulled = false; scene.add(m); }

  let tick = 0, last = 0;
  for (const f of flocks) { f.a = f.ph; f.flee = 0; }
  world.animated.push((t) => {
    if ((tick++ & 1) === 0) return; // every other frame is plenty for animals this slow
    const dt = Math.min(0.2, t - last); last = t;
    const eye = world.eye;
    // a flock paddles on round the lake, and hurries off when someone comes close
    for (const f of flocks) {
      if (eye) {
        const L = f.L, R = world.rimAt(L, f.a) * L.r * f.rr, x = L.x + Math.cos(f.a) * R, z = L.z + Math.sin(f.a) * R;
        if (Math.hypot(eye.x - x, eye.z - z) < 14 && Math.abs(eye.y - L.level) < 8) f.flee = 6;
      }
      f.flee = Math.max(0, f.flee - dt);
      f.a += dt * f.w * (60 / f.L.r) * (1 + Math.min(1, f.flee) * 4);
    }
    if (duckMesh) {
      ducks.forEach((d, k) => {
        const { f } = d, L = f.L, a = f.a - d.off[1] * 0.9 / L.r * Math.sign(f.w);
        // a slow wander: the circle it follows breathes in and out
        const R = world.rimAt(L, a) * L.r * (f.rr + 0.08 * Math.sin(t * 0.05 + f.ph));
        const x = L.x + Math.cos(a) * R + Math.cos(a) * d.off[0], z = L.z + Math.sin(a) * R + Math.sin(a) * d.off[0];
        const yaw = Math.atan2(-Math.sin(a) * -Math.sign(f.w), Math.cos(a) * -Math.sign(f.w)) + Math.sin(t * 0.7 + k) * 0.25;
        _q.setFromEuler(_e.set(Math.sin(t * 1.9 + k) * 0.05, yaw, Math.sin(t * 1.3 + k * 2) * 0.05));
        duckMesh.setMatrixAt(k, _m.compose(_p.set(x, L.level - 0.04 + Math.sin(t * 2.1 + k) * 0.012, z), _q, _s.set(1, 1, 1)));
      });
      duckMesh.instanceMatrix.needsUpdate = true;
    }
    if (gullMesh) {
      gulls.forEach((b, k) => {
        const a = b.ph + t * b.w * (14 / b.rad), x = b.L.x + Math.cos(a) * b.rad, z = b.L.z + Math.sin(a) * b.rad, y = b.L.level + b.h + Math.sin(t * 0.3 + k) * 2;
        const sw = Math.sign(b.w), yaw = Math.atan2(sw * Math.sin(a), -sw * Math.cos(a));
        const bank = -Math.sign(b.w) * 0.35;
        _q.setFromEuler(_e.set(0, yaw, bank, 'YXZ'));
        _m.compose(_p.set(x, y, z), _q, _s.set(1.4, 1.4, 1.4)); gullMesh.setMatrixAt(k, _m);
        // glide, then a burst of beats
        const beat = Math.sin(t * 0.4 + b.fl) > 0.3 ? Math.sin(t * 9 + b.fl) * 0.6 : 0.08;
        wingMesh.forEach((wm, s) => { _w.makeRotationZ(s ? -beat : beat); wm.setMatrixAt(k, _w.premultiply(_m)); });
      });
      gullMesh.instanceMatrix.needsUpdate = true; for (const wm of wingMesh) wm.instanceMatrix.needsUpdate = true;
    }
  });
}
