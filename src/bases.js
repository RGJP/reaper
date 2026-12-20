// Military bases. Each is a square compound on levelled ground: a perimeter with gates where
// the roads come in, a cross of clear lanes, and a module (headquarters, barracks, motor pool,
// helipad...) in each quarter. Building one also records what the campaign needs to run it:
// guard posts, patrol loops, objectives and parked vehicles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeGeometry, vertexMat } from './merge.js';
import * as P from './props.js';

const { COL } = P;
export const LANE = 5; // half-width of the clear lanes
const burnt = new THREE.MeshLambertMaterial({ color: '#3a3531' }); // what is left of a blown-up target

const KINDS = {
  fob: { wall: 'hesco', mods: ['hq', 'barracks', 'motor', 'heli'], towers: 2, tasks: ['boss', 'hack', 'heli', 'rescue'] },
  fort: { wall: 'twall', mods: ['hq', 'sam', 'barracks', 'ammo'], towers: 3, tasks: ['boss', 'sam', 'rescue'] },
  depot: { wall: 'fence', mods: ['containers', 'motor', 'ammo', 'warehouse'], towers: 1, tasks: ['ammo', 'hack'] },
  radar: { wall: 'hesco', mods: ['radar', 'hq', 'tents', 'motor'], towers: 1, tasks: ['radar', 'hack'] },
  airfield: { wall: 'fence', mods: ['hangar', 'heli', 'hq', 'hangar'], towers: 2, tasks: ['boss', 'heli', 'hack'] },
  fuel: { wall: 'fence', mods: ['fuel', 'barracks', 'fuel', 'motor'], towers: 1, tasks: ['fuel'] },
  outpost: { wall: 'hesco', mods: ['hq', 'ammo', 'tents', 'mast'], towers: 1, tasks: ['hack', 'ammo', 'rescue'] },
};
// What each site of the operation is for: its own objectives, and at the airstrip the last missiles
// stacked where one hangar would be. (The story behind them is in story.js.)
const SITE = {
  'Amberleaf Checkpoint': { tasks: ['rescue', 'hack'] },
  'Ridgeway Relay': { tasks: ['hack', 'relay', 'ammo'] },
  'Glacier Outpost': { tasks: ['rescue', 'ammo'] },
  'Fort Copper Ridge': { tasks: ['sam', 'rescue'] },
  'Dustline Airfield': { mods: ['hangar', 'heli', 'hq', 'ammo'], tasks: ['boss', 'ammo', 'heli'] },
};
const SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// chain-link, drawn once and repeated along every fence
let linkMat = null;
function chainlink() {
  if (linkMat) return linkMat;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.strokeStyle = '#9aa0a3'; x.lineWidth = 5;
  for (let i = -64; i <= 128; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 64, 64); x.moveTo(i + 64, 0); x.lineTo(i, 64); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (linkMat = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.12, side: THREE.DoubleSide, depthWrite: true }));
}

export function buildBase(W, p) {
  const def = { ...KINDS[p.kind], ...SITE[p.name] }, H = p.half, y0 = p.h, f0 = { x: p.x, z: p.z, y: y0, rot: 0 };
  const base = (p.base = { poi: p, posts: [], loops: [], tasks: [], vehicles: [], gates: [] });
  const desert = W.biomeId(p.x, p.z) === 'desert', snow = W.biomeId(p.x, p.z) === 'snow';
  const paints = desert ? [COL.tan, COL.tanDark, COL.canvasTan] : [COL.olive, COL.oliveDark, COL.canvas];
  const M = W.mats, wallMat = P.paint(desert ? '#b39c74' : snow ? '#8d9496' : '#7f8274'), roofMat = P.paint(snow ? '#dfe5e8' : '#54575a');
  let seed = Math.abs(p.x * 31 + p.z * 17) | 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const box = (c, lx, ly, lz, w, h, d, solid = true, kind) => W.fbox(f0, lx, ly, lz, w, h, d, P.paint(c), solid, kind);
  const solid = (lx, lz, w, h, d, ly = 0, kind = 'static') => W.physics.add({ type: 'box', kind, minX: p.x + lx - w / 2, maxX: p.x + lx + w / 2, minY: y0 + ly - 0.3, maxY: y0 + ly + h, minZ: p.z + lz - d / 2, maxZ: p.z + lz + d / 2 });
  const round = (lx, lz, r, h) => W.physics.add({ type: 'cyl', kind: 'static', x: p.x + lx, z: p.z + lz, r, minY: y0 - 0.5, maxY: y0 + h });
  const place = (g, lx, lz, yaw, ly) => { g.position.set(p.x + lx, y0 + ly, p.z + lz); g.rotation.y = yaw; g.updateMatrixWorld(true); };
  // scenery: folded into the world's merged geometry
  const put = (g, lx, lz, yaw = 0, ly = 0) => {
    place(g, lx, lz, yaw, ly);
    g.traverse((o) => { if (o.isMesh) W.part(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material); });
  };
  const odd = (yaw) => Math.abs(Math.sin(yaw)) > 0.5;
  // where the floodlights are, for lighting them at night: the lamp head and the way it faces
  const lamp = (lx, lz, yaw, h, back = 0.18) => (W.lamps || (W.lamps = [])).push({ x: p.x + lx - Math.sin(yaw) * back, y: y0 + h + 0.12, z: p.z + lz - Math.cos(yaw) * back, yaw });
  // A cage of steel bars on a concrete slab, a block wall at the back and a tin roof. Front is -z; the
  // door is its own mesh, so it can swing open, and its own collider, so it can be taken away.
  const cell = (cx, cz, yaw) => {
    const g = new THREE.Group(), bar = '#3c3f40', W2 = 2.1, D2 = 1.5, Hc = 2.35, DOOR = [0.55, 1.55];
    P.box(g, COL.concrete, W2 * 2 + 0.3, 0.12, D2 * 2 + 0.3, 0, 0.06, 0);
    P.box(g, desert ? '#a8977a' : '#77766e', W2 * 2 + 0.2, Hc, 0.2, 0, Hc / 2 + 0.1, D2);
    P.box(g, '#55595c', W2 * 2 + 0.5, 0.05, D2 * 2 + 0.6, 0, Hc + 0.16, 0, 0.06);
    for (const [x, z] of [[-W2, -D2], [W2, -D2], [-W2, D2 - 0.1], [W2, D2 - 0.1], [DOOR[0], -D2], [DOOR[1], -D2]]) P.box(g, bar, 0.08, Hc, 0.08, x, Hc / 2 + 0.1, z);
    for (const y of [0.2, Hc]) { P.box(g, bar, W2 * 2, 0.05, 0.05, 0, y, -D2); for (const s of [-1, 1]) P.box(g, bar, 0.05, 0.05, D2 * 2, s * W2, y, 0); }
    for (let x = -W2 + 0.15; x < W2; x += 0.15) if (x < DOOR[0] - 0.05 || x > DOOR[1] + 0.05) P.box(g, bar, 0.025, Hc - 0.2, 0.025, x, Hc / 2 + 0.15, -D2);
    for (let z = -D2 + 0.15; z < D2 - 0.1; z += 0.15) for (const s of [-1, 1]) P.box(g, bar, 0.025, Hc - 0.2, 0.025, s * W2, Hc / 2 + 0.15, z);
    P.box(g, '#4b4a3c', 0.8, 0.1, 1.8, -1.5, 0.17, 0.4); P.box(g, '#5d5a48', 0.6, 0.12, 0.3, -1.5, 0.22, 1.2); // mattress, a rolled blanket
    P.cyl(g, '#5b6066', 0.13, 0.11, 0.28, 1.6, 0.26, 1.1); // bucket
    put(g, cx, cz, yaw);
    // the walls, as colliders: yaw is a quarter turn, so the boxes stay square to the world
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
    const wall = (x, z, w, d) => { const [X, Z] = at(x, z); return odd(yaw) ? solid(X, Z, d, Hc + 0.2, w) : solid(X, Z, w, Hc + 0.2, d); };
    wall(0, D2, W2 * 2 + 0.2, 0.25); wall(-W2, 0, 0.12, D2 * 2); wall(W2, 0, 0.12, D2 * 2);
    wall((-W2 + DOOR[0]) / 2, -D2, DOOR[0] + W2, 0.12); wall((DOOR[1] + W2) / 2, -D2, W2 - DOOR[1], 0.12);
    const doorC = wall((DOOR[0] + DOOR[1]) / 2, -D2, DOOR[1] - DOOR[0], 0.12);
    // the door: bars on a frame, hinged at its left edge, padlocked on the right
    const door = new THREE.Group(), w = DOOR[1] - DOOR[0] - 0.06;
    for (const y of [0.25, 1.2, Hc - 0.05]) P.box(door, bar, w, 0.05, 0.05, w / 2, y, 0);
    for (let x = 0; x <= w + 0.001; x += w / 6) P.box(door, bar, 0.025, Hc - 0.2, 0.025, x, Hc / 2 + 0.15, 0);
    const lock = P.box(door, '#8a8f80', 0.07, 0.09, 0.04, w - 0.03, 1.12, -0.05);
    door.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const [hx, hz] = at(DOOR[0] + 0.03, -D2);
    door.position.set(p.x + hx, y0, p.z + hz); door.rotation.y = yaw; W.scene.add(door);
    const [ox, oz] = at((DOOR[0] + DOOR[1]) / 2, -D2 - 1.0), spots = [[-1.3, 0.45, 0.2], [-0.3, 0.95, -0.15], [1.2, 0.3, 0.35]].map(([x, z, r]) => { const [X, Z] = at(x, z); return { x: p.x + X, z: p.z + Z, y: y0 + 0.12, yaw: yaw + r }; });
    // the padlock hangs on the door's free edge: cut it standing right at it
    const [kx, kz] = at(DOOR[1] - 0.1, -D2 - 0.45);
    base.cell = { door, lock, doorC, yaw, spots, open: 0, exit: { x: p.x + ox, z: p.z + oz } };
    base.tasks.push({ kind: 'rescue', label: 'Free the prisoners', pos: new THREE.Vector3(p.x + kx, y0, p.z + kz), reach: 0.95, done: false, cell: base.cell });
  };
  const parked = (g, spec, lx, lz, yaw) => { put(g, lx, lz, yaw); const t = odd(yaw); solid(lx, lz, t ? spec.l : spec.w, spec.h, t ? spec.w : spec.l); };
  // an objective that can be destroyed is its own mesh, so it can burn
  const target = (kind, label, g, lx, lz, yaw, blast = 12) => {
    const geo = bakeGeometry(g), m = new THREE.Mesh(geo, vertexMat);
    m.castShadow = m.receiveShadow = true; m.position.set(p.x + lx, y0, p.z + lz); m.rotation.y = yaw; W.scene.add(m);
    W.cull(m, p.x + lx, p.z + lz, 10);
    const t = { kind, label, plant: true, pos: new THREE.Vector3(p.x + lx, y0, p.z + lz), reach: 4.5, blast, done: false, mesh: m, yaw,
      wreck() { m.material = burnt; m.rotation.z = 0.03; m.position.y -= 0.12; m.updateMatrix(); } };
    base.tasks.push(t);
    return t;
  };
  const post = (lx, lz, yaw, role = 'guard', ly = 0) => base.posts.push({ x: p.x + lx, z: p.z + lz, y: y0 + ly, yaw, role });
  const loot = (lx, lz, ly = 0) => W.lootSpots.push(new THREE.Vector3(p.x + lx, y0 + ly, p.z + lz));
  const chest = (lx, lz, yaw = 0, ly = 0) => W.chestSpots.push({ pos: new THREE.Vector3(p.x + lx, y0 + ly, p.z + lz), rot: yaw, sure: true });
  const bags = (lx, lz, len, yaw = 0, rows = 4) => { put(P.sandbags(len, rows), lx, lz, yaw); const t = odd(yaw); solid(lx, lz, t ? 0.5 : len, rows * 0.23 + 0.08, t ? len : 0.5); };
  const house = (lx, lz, rot, w, d, o = {}) => {
    const f = W.house(p.x + lx, p.z + lz, rot, w, d, { wall: wallMat, roof: roofMat, flat: true, ...o });
    const h = o.H || 3.3, top = f.y + 0.2 + h + 0.5;
    const fr = { ...f, y: top };
    // parapet, roof plant and a stained band along the wall, so it reads as a service building
    if (o.parapet !== false) for (const s of [-1, 1]) { W.fbox(fr, 0, -0.1, s * (d / 2 + 0.15), w + 0.6, 0.4, 0.2, wallMat, false); W.fbox(fr, s * (w / 2 + 0.15), -0.1, 0, 0.2, 0.4, d + 0.4, wallMat, false); }
    W.fbox(fr, w / 4, 0, -d / 5, 1.5, 0.9, 1.1, P.paint(COL.steel), false); W.fbox(fr, w / 4, 0.9, -d / 5, 1.1, 0.06, 0.8, P.paint(COL.black), false);
    W.fbox(fr, -w / 4, 0, d / 6, 0.5, 0.6, 0.5, P.paint(COL.steel), false);
    W.fbox({ ...f, y: f.y }, 0, 0.2, -d / 2 - 0.02, w + 0.04, 0.8, 0.02, P.paint('#5a5c55'), false);
    for (const s of [-1, 1]) W.fbox({ ...f, y: f.y }, s * (w / 2 + 0.06), 0.4, -d / 2 + 0.5, 0.1, h - 0.4, 0.1, P.paint(COL.greyDark), false);
    W.fbox({ ...f, y: f.y }, w / 2 - 1.2, 1.6, d / 2 + 0.3, 0.9, 0.7, 0.5, P.paint(COL.steel), false); // air conditioner
    return f;
  };
  // the door of a building in quadrant (qx,qz) faces the lane along z (across x)
  const laneRot = (qx) => (qx > 0 ? 3 : 1);
  const laneYaw = (qx) => (qx > 0 ? Math.PI / 2 : -Math.PI / 2); // facing the lane

  // ---- perimeter ----
  const T = W.gatesOf(p);
  const wallRun = (s, a, b) => { // side s, from a to b along it
    if (b - a < 0.5) return;
    const [sx, sz] = SIDE[s], len = b - a, mid = (a + b) / 2;
    const at = (t, off = 0) => (sx ? [sx * (H + off), t] : [t, sz * (H + off)]);
    const bx = (c, t, ly, along, h, thick, off = 0, sol = false, kind) => { const [x, z] = at(t, off); box(c, x, ly, z, sx ? thick : along, h, sx ? along : thick, sol, kind); };
    if (def.wall === 'hesco') {
      const n = Math.round(len / 1.5), w = len / n;
      for (let i = 0; i < n; i++) {
        const t = a + (i + 0.5) * w, k = rnd();
        bx(desert ? (k < 0.5 ? '#b59f74' : '#a89268') : k < 0.5 ? '#8f8058' : '#847650', t, -0.4, w - 0.05, 2.35 + k * 0.1, 1.15);
        bx('#5f5a48', t - w / 2, -0.2, 0.06, 2.2, 1.2); bx('#5f5a48', t, 1.2, w, 0.04, 1.18); bx('#5f5a48', t, 0.55, w, 0.04, 1.18);
        if (k > 0.6) bx('#7d704c', t, 1.95, w * 0.6, 0.2, 0.7);
      }
      const [x, z] = at(mid); solid(x, z, sx ? 1.15 : len, 2.0, sx ? len : 1.15);
    } else if (def.wall === 'twall') {
      const n = Math.round(len / 1.5), w = len / n;
      for (let i = 0; i < n; i++) {
        const t = a + (i + 0.5) * w, k = rnd();
        bx(k < 0.5 ? '#8d8b84' : '#979590', t, -0.4, w - 0.06, 3.6, 0.35); bx('#84827b', t, -0.4, w - 0.06, 0.8, 1.0); bx('#67655f', t, 1.3, 0.12, 0.12, 0.4);
        if (i % 4 === 0) bx('#b08a2c', t, 2.4, w - 0.1, 0.18, 0.37);
      }
      for (const o of [-0.16, 0.16]) bx(COL.steel, mid, 3.4 + Math.abs(o), len, 0.03, 0.03, o);
      for (let t = a; t < b; t += 0.6) bx(COL.steel, t, 3.2, 0.03, 0.45, 0.4);
      const [x, z] = at(mid); solid(x, z, sx ? 0.6 : len, 3.4, sx ? len : 0.6);
    } else {
      const n = Math.max(1, Math.round(len / 3)), w = len / n;
      for (let i = 0; i <= n; i++) { bx(COL.greyDark, a + i * w, -0.4, 0.1, 2.75, 0.1); bx(COL.greyDark, a + i * w, 2.3, 0.06, 0.4, 0.06, 0.12); }
      bx(COL.greyDark, mid, 2.25, len, 0.06, 0.06); for (const [o, h] of [[0.04, 2.45], [0.1, 2.56], [0.15, 2.67]]) bx(COL.steel, mid, h, len, 0.02, 0.02, o);
      const g = new THREE.PlaneGeometry(len, 2.25); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 3.2, uv.getY(i) * 7);
      if (sx) g.rotateY(Math.PI / 2); const [x, z] = at(mid); g.translate(p.x + x, y0 + 1.12, p.z + z);
      fences.push(g); solid(x, z, sx ? 0.14 : len, 2.2, sx ? len : 0.14, 0, 'fence');
    }
  };
  const fences = [];
  const breach = [0, 1, 2, 3].find((s) => !T.has(s)); // a way in round the back
  for (let s = 0; s < 4; s++) {
    const [sx, sz] = SIDE[s], ext = H + (sx ? 0.6 : -0.6);
    if (T.has(s)) {
      wallRun(s, -ext, -LANE); wallRun(s, LANE, ext);
      base.gates.push({ x: p.x + sx * (H + 2), z: p.z + sz * (H + 2), side: s });
      const at = (t, off) => (sx ? [sx * (H + off), t] : [t, sz * (H + off)]);
      const yaw = Math.atan2(-sx, -sz);
      for (const e of [-1, 1]) { const [x, z] = at(e * (LANE + 0.2), 0); box(COL.concrete, x, -0.3, z, 0.9, 3.2, 0.9); box(COL.yellow, x, 2.0, z, 0.94, 0.2, 0.94, false); box(COL.black, x, 1.7, z, 0.94, 0.2, 0.94, false); }
      // raised barrier arm, guard hut, floodlight, chicane
      { const [x, z] = at(-LANE + 0.9, 0.2); const k = new THREE.Group(); P.box(k, COL.greyDark, 0.35, 1.1, 0.35, 0, 0.55, 0); for (let i = 0; i < 7; i++) P.box(k, i % 2 ? COL.white : COL.red, 0.12, 0.9, 0.06, 0, 1.4 + i * 0.85, 0.02); put(k, x, z, yaw); solid(x, z, 0.4, 1.1, 0.4); }
      { const [x, z] = at(LANE + 3, -3.2); box(COL.concreteDark, x, -0.2, z, 2.4, 0.3, 2.4, false); box(wallHex(desert), x, 0.1, z, 2.1, 1.1, 2.1, false); for (const s of [-1, 1]) { W.fbox(f0, x, 1.2, z + s, 2.0, 0.8, 0.02, M.glass, false); W.fbox(f0, x + s, 1.2, z, 0.02, 0.8, 2.0, M.glass, false); } box(wallHex(desert), x, 2.0, z, 2.1, 0.25, 2.1, false); box(COL.greyDark, x, 2.25, z, 2.6, 0.14, 2.6, false); for (const i of [-1, 1]) for (const j of [-1, 1]) box(wallHex(desert), x + i, 1.1, z + j, 0.14, 1, 0.14, false); solid(x, z, 2.1, 1.2, 2.1); solid(x, z, 2.1, 1.15, 2.1, 1.5, 'glass'); }
      { const [x, z] = at(-LANE - 2, -2); put(P.floodlight(6.5), x, z, yaw); round(x, z, 0.3, 6); lamp(x, z, yaw, 6.5); }
      for (const [t, off] of [[-2.2, 6], [2.2, 10.5]]) { const [x, z] = at(t, off); put(P.barrier(), x, z, sx ? Math.PI / 2 : 0); solid(x, z, sx ? 0.6 : 2.4, 0.95, sx ? 2.4 : 0.6); }
      { const [x, z] = at(LANE + 1.8, 1.4); bags(x, z, 3, sx ? Math.PI / 2 : 0); }
      for (const t of [-2.6, 3.2]) { const [x, z] = at(t, t < 0 ? 1.8 : -1.2); post(x, z, yaw, 'guard'); }
    } else if (s === breach) { // the fence is cut / a section has collapsed
      const t = H * 0.55 * (rnd() < 0.5 ? -1 : 1);
      wallRun(s, -ext, t - 1.3); wallRun(s, t + 1.3, ext);
      const [x, z] = sx ? [sx * H, t] : [t, sz * H];
      if (def.wall !== 'fence') { box(COL.sandDark, x + 0.3, -0.2, z - 0.2, 1.3, 0.5, 1.1, false); box(COL.concreteDark, x - 0.4, -0.2, z + 0.5, 0.8, 0.4, 0.6, false); }
    } else wallRun(s, -ext, ext);
  }
  if (fences.length) { const g = mergeGeometries(fences), m = new THREE.Mesh(g, chainlink()); W.scene.add(m); W.cull(m, p.x, p.z, H * 1.4); }

  // concrete slabs down the lanes
  for (let t = -H + 3; t < H - 1; t += 4) for (const ax of [0, 1]) {
    const gate = T.has(ax ? (t > 0 ? 2 : 3) : t > 0 ? 0 : 1);
    if (ax && Math.abs(t) < LANE || (!gate && Math.abs(t) > H * 0.7)) continue;
    for (const o of [-1.95, 1.95]) { const k = rnd(), c = snow ? ['#b4babd', '#a9b0b3', '#bcc2c4'] : desert ? ['#a29171', '#998969', '#a89778'] : ['#78756d', '#716e66', '#7f7c73']; box(c[k * 3 | 0], ax ? o : t, -0.3, ax ? t : o, ax ? 3.8 : 3.9, 0.335, ax ? 3.9 : 3.8, false); }
  }

  // ---- quarters ----
  const quads = [[1, -1], [-1, -1], [1, 1], [-1, 1]];
  const C = (LANE + H - 2) / 2, S = H - 2 - LANE; // centre and size of a quarter
  const MOD = {
    hq(qx, qz) {
      const w = Math.min(13, S - 3), d = Math.min(9.5, S - 4), cx = qx * (LANE + 2 + d / 2), cz = qz * Math.max(C, LANE + 1.5 + w / 2), r = laneRot(qx);
      const f = house(cx, cz, r, w, d, { H: 3.6, door: 2.2, use: 'office' });
      const top = f.y - y0 + 4.02, back = cx + qx * (d / 2 + 0.35);
      W.ladders.push({ x: p.x + back, z: p.z + cz, nx: qx, nz: 0, rung0: y0 + 0.38, top: f.y + 4.02, r: 0.85, minY: y0 - 0.5, maxY: y0 + top + 0.2 }); // up the back wall
      for (const k of [-0.3, 0.3]) box(COL.greyDark, back, 0, cz + k, 0.06, top + 0.9, 0.06, false); for (let y = 0.35; y < top; y += 0.4) box(COL.greyDark, back, y, cz, 0.05, 0.05, 0.6, false);
      const m = P.mast(9); put(m, cx + qx * (d / 2 + 1.4), cz - w / 2 + 1, 0); round(cx + qx * (d / 2 + 1.4), cz - w / 2 + 1, 0.8, 9);
      for (const e of [-1, 1]) bags(cx - qx * (d / 2 + 1.5), cz + e * 2.6, 2.6, Math.PI / 2);
      put(P.generator(), cx + qx * 1, cz + qz * (w / 2 + 1.4)); solid(cx + qx, cz + qz * (w / 2 + 1.4), 2.2, 1.3, 1.2);
      // flag
      box(COL.steel, cx - qx * (d / 2 + 3.4), 0, cz + w / 2, 0.08, 8, 0.08, false); box('#2e2f2c', cx - qx * (d / 2 + 3.4) + 0.85, 6.7, cz + w / 2, 1.6, 1.0, 0.03, false); box('#8e2f28', cx - qx * (d / 2 + 3.4) + 0.85, 7.1, cz + w / 2, 1.6, 0.2, 0.04, false);
      const tx = cx + qx * (d / 2 - 1.0), tz = cz - w / 4; put(P.console3(), tx, tz, laneYaw(-qx), 0.2); solid(tx, tz, 0.8, 1.1, 1.8); // the screens face into the room
      base.tasks.push({ kind: 'hack', label: 'Download intel', pos: new THREE.Vector3(p.x + tx - qx * 0.7, y0, p.z + tz), reach: 2.4, done: false, screen: { x: p.x + tx, y: y0 + 0.2, z: p.z + tz, yaw: laneYaw(-qx) } });
      post(cx - qx * (d / 2 + 2.3), cz + 1.4, laneYaw(qx), 'guard');
      base.boss = { x: p.x + cx - qx * 1.5, z: p.z + cz, y: y0 + 0.2, yaw: laneYaw(qx) };
    },
    barracks(qx, qz) {
      const n = S > 24 ? 2 : 1, d = 6.4, w = Math.min(11.5, S / n - 2);
      for (let i = 0; i < n; i++) {
        const cz = qz * (n > 1 ? LANE + 1.5 + w / 2 + i * (w + 2) : C), cx = qx * (LANE + 3 + d / 2); house(cx, cz, laneRot(qx), w, d, { H: 3.0, chest: i === 0, use: 'barracks' });
        put(P.campTable(), cx - qx * (d / 2 + 1.8), cz + w / 3); solid(cx - qx * (d / 2 + 1.8), cz + w / 3, 1.9, 0.85, 1.8);
      }
      const x = qx * (LANE + 3 + 6.4 + 3.5); for (let i = 0; i < 3 && Math.abs(x) < H - 5; i++) { box('#5a6b4a', x, 0, qz * (LANE + 5 + i * 3.2), 1.3, 2.4, 1.3); box('#49573c', x, 2.4, qz * (LANE + 5 + i * 3.2), 1.4, 0.15, 1.4, false); } // latrines
      post(qx * (LANE + 1.4), qz * (LANE + 2), laneYaw(qx), 'guard');
    },
    warehouse(qx, qz) {
      const w = Math.min(17, S - 2), d = Math.min(11, S - 5), cx = qx * (LANE + 3 + d / 2);
      house(cx, qz * C, laneRot(qx), w, d, { H: 5, door: 4.4, wall: P.paint('#6f7a80'), parapet: false, use: 'storage' });
      for (let i = -3; i <= 3; i++) box('#667077', cx - qx * (d / 2 + 0.08), 0.2, qz * C + (i + Math.sign(i || 1) * 0.6) * (w / 9), 0.06, 4.9, 0.12, false);
      put(P.ammoPile(), cx + qx * (d / 2 - 2), qz * C + 3, 0.2, 0.2); W.interiors.clear(p.x + cx + qx * (d / 2 - 2), p.z + qz * C + 3, 1.8); put(P.barrels(4), cx - qx * (d / 2 + 1.3), qz * C + w / 2 - 1.2); solid(cx - qx * (d / 2 + 1.3), qz * C + w / 2 - 1.2, 1.3, 0.9, 1.3);
      put(P.console3(), cx + qx * 2, qz * C - w / 2 + 1.2, 0, 0.2); solid(cx + qx * 2, qz * C - w / 2 + 1.2, 1.8, 1.1, 0.8);
      base.tasks.push({ kind: 'hack', label: 'Copy the shipping records', pos: new THREE.Vector3(p.x + cx + qx * 2, y0, p.z + qz * C - w / 2 + 2), reach: 2.4, done: false, screen: { x: p.x + cx + qx * 2, y: y0 + 0.2, z: p.z + qz * C - w / 2 + 1.2, yaw: 0 } });
      base.boss = base.boss || { x: p.x + cx, z: p.z + qz * C, y: y0 + 0.2, yaw: laneYaw(qx) };
      post(cx - qx * (d / 2 + 2), qz * C + 1, laneYaw(qx), 'guard');
    },
    hangar(qx, qz) {
      const w = 18, d = 16, cx = qx * (LANE + 5 + d / 2), cz = qz * C, r = laneRot(qx);
      const f = house(cx, cz, r, w, d, { H: 5.6, door: 10, wall: P.paint('#78807f'), parapet: false, chest: qz < 0, use: 'hangar' });
      // barrel roof on ribs
      const geo = new THREE.CylinderGeometry(w / 2 + 0.3, w / 2 + 0.3, d + 0.6, 24, 1, true, -Math.PI / 2, Math.PI); geo.rotateX(-Math.PI / 2); geo.scale(1, 0.42, 1);
      W.fmesh({ ...f, y: f.y }, geo, 0, 6.2, 0, P.paint(snow ? '#cfd6da' : '#6b7475'));
      const end = new THREE.CircleGeometry(w / 2 + 0.2, 20, 0, Math.PI); end.scale(1, 0.42, 1);
      W.fmesh(f, end.clone(), 0, 6.2, d / 2 + 0.2, P.paint('#69716f')); W.fmesh(f, end, 0, 6.2, -d / 2 - 0.2, P.paint('#69716f'), 0, Math.PI);
      for (const e of [-1, 1]) { W.fbox(f, e * 7.1, 0.2, d / 2 + 0.25, 3.8, 5.3, 0.12, P.paint('#5d6664'), false); for (let i = 0; i < 4; i++) W.fbox(f, e * (5.6 + i), 0.2, d / 2 + 0.33, 0.1, 5.3, 0.06, P.paint('#50595a'), false); }
      if (qz > 0) parked(P.truck(...paints), P.TRUCK, cx + qx * 1, cz + 2.5, laneYaw(qx)); else parked(P.apc(...paints), { w: 2.8, l: 7, h: 2.8 }, cx + qx, cz - 2, laneYaw(qx));
      put(P.barrels(4, COL.yellow), cx + qx * 5, cz + w / 2 - 2, 0, 0.15); solid(cx + qx * 5, cz + w / 2 - 2, 1.3, 1.1, 1.3); loot(cx + qx * 5, cz - w / 2 + 3, 0.2);
      post(cx - qx * (d / 2 + 2), cz + 3, laneYaw(qx), 'guard');
    },
    motor(qx, qz) {
      // open-sided vehicle shed
      const w = Math.min(16, S - 2), d = 7.5, cx = qx * (LANE + 3 + d / 2), cz = qz * C;
      for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { box(COL.greyDark, cx + b * (d / 2 - 0.3), -0.3, cz + a * (w / 2 - 0.3), 0.25, b === qx ? 3.6 : 4.3, 0.25); }
      const roof = new THREE.BoxGeometry(d + 1.2, 0.14, w + 1); roof.rotateZ(qx * -0.09); W.fmesh(f0, roof, cx, 3.85, cz, P.paint(snow ? '#d5dcdf' : '#5f6668'));
      for (let i = 0; i <= 8; i++) { const g = new THREE.BoxGeometry(d + 1.2, 0.08, 0.1); g.rotateZ(qx * -0.09); W.fmesh(f0, g, cx, 3.96, cz - w / 2 + (i / 8) * w, P.paint('#535a5c')); }
      box(COL.concreteDark, cx, -0.3, cz, d + 1.4, 0.34, w + 1, false);
      const n = w > 12 ? 2 : 1;
      for (let i = 0; i < n; i++) parked(i ? P.jeep(...paints) : P.truck(...paints), i ? P.JEEP : P.TRUCK, cx, cz + (n > 1 ? (i ? 1 : -1) * 3 : 0), laneYaw(qx));
      put(P.barrels(4), cx + qx * (d / 2 + 2), cz); solid(cx + qx * (d / 2 + 2), cz, 1.3, 0.9, 1.3);
      for (let i = 0; i < 3; i++) { const g = new THREE.Group(); for (let k = 0; k < 3; k++) P.cyl(g, COL.tire, 0.5, 0.5, 0.3, 0, 0.15 + k * 0.3, 0); put(g, cx + qx * (d / 2 - 0.6), cz + (i - 1) * 1.2 + w / 2 - 2); }
      loot(cx - qx * 2.6, cz + w / 2 - 1);
      if (S > 22) { const x = qx * (H - 7), z = cz; parked(P.apc(...paints), { w: 2.8, l: 7, h: 2.8 }, x, z, qz > 0 ? 0 : Math.PI); }
      base.vehicles.push({ kind: 'jeep', x: p.x + qx * (LANE - 1.4), z: p.z + qz * (H * 0.45), yaw: qz > 0 ? Math.PI : 0 });
      post(qx * (LANE + 1.2), cz + 4, laneYaw(qx), 'guard');
    },
    heli(qx, qz) {
      const cx = qx * C, cz = qz * C, r = Math.min(9, S / 2 - 1);
      box(COL.asphalt, cx, -0.4, cz, r * 2, 0.45, r * 2, true);
      for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, g = new THREE.BoxGeometry(r * 0.2, 0.02, 0.3); g.rotateY(-a + Math.PI / 2); W.fmesh(f0, g, cx + Math.cos(a) * r * 0.8, 0.07, cz + Math.sin(a) * r * 0.8, P.paint(COL.white)); }
      // the helicopter on the pad: blow it up, or steal it and fly it off
      const ht = target('heli', 'Destroy or steal the attack helicopter', P.helicopter(), cx, cz - 1, 0, 13); ht.solids = [solid(cx, cz - 1, 2.4, 2.9, 8), solid(cx, cz + 5.5, 0.9, 2.6, 5)];
      put(P.barrels(4, COL.red), cx - qx * (r + 1), cz + qz * (r - 1)); solid(cx - qx * (r + 1), cz + qz * (r - 1), 1.3, 0.9, 1.3);
      for (const [a, b] of [[-1, -1], [1, 1]]) { const x = cx + a * (r - 0.5), z = cz + b * (r - 0.5); box(COL.yellow, x, 0, z, 0.2, 0.3, 0.2, false); }
      post(cx - qx * (r + 1.5), cz, laneYaw(qx), 'guard');
    },
    radar(qx, qz) {
      const cx = qx * C, cz = qz * C;
      target('radar', 'Destroy the radar', P.radome(), cx, cz, laneYaw(qx) + Math.PI, 14); round(cx, cz, 3, 7.5);
      put(P.mast(24), cx + qx * 6.5, cz + qz * 5, 0.4); round(cx + qx * 6.5, cz + qz * 5, 0.9, 20);
      put(P.dish(), cx - qx * 5, cz - qz * 6, 0.6); solid(cx - qx * 5, cz - qz * 6, 2.8, 1.5, 2.8); put(P.generator(), cx + qx * 5, cz - qz * 4); solid(cx + qx * 5, cz - qz * 4, 2.2, 1.3, 1.2);
      post(cx - qx * 5, cz + 2, laneYaw(qx), 'guard');
    },
    sam(qx, qz) {
      const cx = qx * C, cz = qz * C;
      target('sam', 'Destroy the SAM launcher', P.sam(), cx, cz, qz > 0 ? 0 : Math.PI, 14); solid(cx, cz, 2.6, 2.8, 7.4);
      for (const e of [-1, 1]) { bags(cx + e * 5, cz, 9, Math.PI / 2); bags(cx, cz + e * 7, 5, 0); }
      put(P.dish(), cx + qx * 9, cz, 0.3); solid(cx + qx * 9, cz, 2.8, 1.5, 3);
      post(cx - qx * 3.2, cz + 3, laneYaw(qx), 'guard');
    },
    ammo(qx, qz) {
      const cx = qx * C, cz = qz * C, r = 4.2;
      target('ammo', 'Destroy the munitions', P.ammoPile(), cx, cz, 0.3, 13); solid(cx, cz, 2.6, 1.3, 2.4);
      // camouflage net on poles
      const g = new THREE.PlaneGeometry(r * 2 + 2, r * 2 + 2, 6, 6), a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.cos(a.getX(i) * 0.9) * Math.cos(a.getY(i) * 0.9) * -0.35 + rnd() * 0.12);
      g.rotateX(-Math.PI / 2); g.computeVertexNormals(); const under = g.clone().rotateX(Math.PI);
      W.fmesh(f0, g, cx, 3.2, cz, P.paint(desert ? '#8c7a52' : '#4b5233')); W.fmesh(f0, under, cx, 3.18, cz, P.paint('#33382a'));
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(COL.woodDark, cx + i * r, -0.2, cz + j * r, 0.12, 3.5, 0.12, true);
      W.crate(p.x + cx + 2.8, p.z + cz - 2.6, 1.0, 2); W.crate(p.x + cx - 2.9, p.z + cz + 2.4, 1.1); chest(cx + qx * 2.8, cz + 2.6, laneYaw(qx)); bags(cx - qx * 4.8, cz, 4, Math.PI / 2);
      post(cx - qx * 6, cz + 2.5 * qz, laneYaw(qx), 'guard');
    },
    fuel(qx, qz) {
      const cx = qx * C, cz = qz * C;
      target('fuel', 'Destroy the fuel tanks', P.fuelTank(), cx + qx * 1.5, cz - 3.2, qx > 0 ? 0 : Math.PI, 15); round(cx + qx * 1.5, cz - 3.2, 2.35, 4.6);
      put(P.fuelTank(), cx + qx * 1.5, cz + 3.4, qx > 0 ? 0 : Math.PI); round(cx + qx * 1.5, cz + 3.4, 2.35, 4.6);
      for (const e of [-1, 1]) bags(cx + qx * 1.5, cz + e * 7.2, 7, 0, 3);
      put(P.barrels(4, COL.red), cx - qx * 5, cz + 1); solid(cx - qx * 5, cz + 1, 1.3, 0.9, 1.3);
      post(cx - qx * 6, cz - 2, laneYaw(qx), 'guard');
    },
    containers(qx, qz) {
      const cols = ['#5f6f7c', '#7b4436', '#5d6446', '#8a7650', '#4c5b66'], cx = qx * C, cz = qz * C;
      const spots = [[-5, -5, 0], [-1.9, -5.4, 0], [1.2, -4.8, 0], [-1.9, -5.4, 2.6], [6.5, -4, 0], [6.5, 4.2, 0], [-5, 5.5, 0], [-1.8, 6, 0], [6.5, 4.2, 2.6]];
      spots.forEach(([x, z, y], i) => { put(P.container(cols[i % 5]), cx + x, cz + z, i % 2 ? Math.PI : 0, y); solid(cx + x, cz + z, 2.44, 2.6, 6.06, y); });
      W.crate(p.x + cx + 1.5, p.z + cz + 1.4, 1.2, 1); W.crate(p.x + cx + 2.8, p.z + cz + 1.6, 1.2, 2); chest(cx - 4.6, cz + 0.6, 0); loot(cx + 1, cz + 4.5);
      post(cx - qx * 8, cz + 1, laneYaw(qx), 'guard');
    },
    tents(qx, qz) {
      const cx = qx * C, cz = qz * C, n = S > 22 ? 3 : 2;
      for (let i = 0; i < n; i++) { const z = cz + (i - (n - 1) / 2) * 7; put(P.tent(5, 7, paints[2]), cx + qx, z, Math.PI / 2); solid(cx + qx, z, 7, 2.2, 5); }
      put(P.campTable(), cx - qx * 4.6, cz + 2, Math.PI / 2); solid(cx - qx * 4.6, cz + 2, 1.8, 0.85, 1.9); loot(cx - qx * 4.2, cz - 2.2);
      put(P.generatorLight(), cx - qx * 4.5, cz - qz * (S / 2 - 2)); lamp(cx - qx * 4.5, cz - qz * (S / 2 - 2), 0, 5, 1.08); solid(cx - qx * 4.5, cz - qz * (S / 2 - 2), 2.2, 1.3, 1.2);
      post(cx - qx * 6, cz, laneYaw(qx), 'guard');
    },
    mast(qx, qz) {
      const cx = qx * C, cz = qz * C;
      put(P.mast(26), cx + qx * 2, cz + qz * 2, 0.2); round(cx + qx * 2, cz + qz * 2, 0.9, 24);
      box(wallHex(desert), cx - qx * 2, -0.2, cz - qz * 2, 3, 2.6, 2.4); box(COL.greyDark, cx - qx * 2, 2.4, cz - qz * 2, 3.3, 0.15, 2.7, false); target('relay', 'Destroy the relay transmitter', P.dish(), cx - qx * 2, cz + qz * 3.4, qx * 0.5, 9); solid(cx - qx * 2, cz + qz * 3.4, 2.6, 1.5, 3); // the transmitter dish
      base.vehicles.push({ kind: 'jeep', x: p.x + qx * (LANE - 1.5), z: p.z + qz * (H * 0.5), yaw: qz > 0 ? Math.PI : 0 });
    },
  };
  def.mods.forEach((m, i) => MOD[m](...quads[i]));

  // ---- corner towers and lights ----
  const corners = [[1, -1], [-1, 1], [-1, -1], [1, 1]];
  corners.forEach(([cx, cz], i) => {
    const lx = cx * (H - 4), lz = cz * (H - 4.6);
    if (i < def.towers) {
      W.tower(p.x + lx, p.z + lz, { H: 5.6, metal: true });
      post(lx, lz, Math.atan2(-cx, -cz), 'sniper', 5.95);
    } else { put(P.floodlight(7), cx * (H - 2.5), cz * (H - 2.5), Math.atan2(cx, cz)); round(cx * (H - 2.5), cz * (H - 2.5), 0.3, 7); lamp(cx * (H - 2.5), cz * (H - 2.5), Math.atan2(cx, cz), 7); }
  });
  // two parked trucks by the lanes and some clutter
  for (const [x, z, y] of [[-LANE + 1.5, H * 0.72, 0], [LANE - 1.5, -H * 0.7, Math.PI]]) if (rnd() < 0.7 && H > 28) parked(P.truck(...paints), P.TRUCK, x, z, y);
  bags(0, LANE + 0.5, 3.5, 0, 4); bags(0, -LANE - 0.5, 3.5, 0, 4);
  if (p.kind === 'airfield') for (let i = -4; i <= 4; i++) if (i) { box(COL.white, 0, 0.02, i * 9, 0.4, 0.03, 4, false); box(COL.white, i * 9, 0.02, 0, 4, 0.03, 0.4, false); }

  // ---- detention cell: a barred cage on a slab, with prisoners inside ----
  if (def.tasks.includes('rescue')) {
    let s2 = Math.abs(p.x * 13 + p.z * 7) | 1; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647; // its own numbers, so the rest stays put
    for (let i = 0; i < 300; i++) {
      const x = (r2() * 2 - 1) * (H - 7), z = (r2() * 2 - 1) * (H - 7);
      if (Math.min(Math.abs(x), Math.abs(z)) < LANE + 3.2) continue;
      let ok = true;
      for (const [a, b] of [[0, 0], [2.2, 1.8], [-2.2, 1.8], [2.2, -1.8], [-2.2, -1.8], [0, -3]]) if (W.physics.blockedAt(p.x + x + a, p.z + z + b, y0, 0.9) || W.inFootprint(p.x + x + a, p.z + z + b, 0.6)) ok = false;
      if (!ok || base.posts.some((q) => Math.hypot(q.x - p.x - x, q.z - p.z - z) < 3.5)) continue;
      // door towards the nearer lane
      const yaw = Math.abs(x) < Math.abs(z) ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : (z > 0 ? 0 : Math.PI);
      cell(x, z, yaw); break;
    }
  }

  // ---- clutter: whatever an army leaves lying about, wherever there is room ----
  const junk = [
    (x, z) => { put(P.barrels(4, rnd() < 0.5 ? paints[0] : COL.rust), x, z, rnd()); solid(x, z, 1.3, 0.9, 1.3); },
    (x, z) => { W.crate(p.x + x, p.z + z, 1.1, 1 + (rnd() * 2 | 0)); W.crate(p.x + x + 1.3, p.z + z + 0.2, 0.9); },
    (x, z) => { const t = rnd() < 0.5; put(P.barrier(), x, z, t ? Math.PI / 2 : 0); solid(x, z, t ? 0.6 : 2.4, 0.95, t ? 2.4 : 0.6); },
    (x, z) => bags(x, z, 3, rnd() < 0.5 ? Math.PI / 2 : 0),
    (x, z) => { const t = rnd() < 0.5; put(P.container(['#5f6f7c', '#7b4436', '#5d6446', '#8a7650'][rnd() * 4 | 0]), x, z, t ? Math.PI / 2 : 0); solid(x, z, t ? 6.06 : 2.44, 2.6, t ? 2.44 : 6.06); },
    (x, z) => { put(P.generator(), x, z); solid(x, z, 2.2, 1.3, 1.2); },
    (x, z) => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - (i === 2); k++) P.cyl(g, COL.tire, 0.48, 0.48, 0.28, (i % 2) * 1.02, 0.14 + k * 0.28, (i >> 1) * 1.0); put(g, x, z); solid(x + 0.4, z + 0.3, 2, 0.85, 2); },
    (x, z) => { const t = rnd() < 0.5; parked(rnd() < 0.5 ? P.truck(...paints) : P.jeep(...paints), P.TRUCK, x, z, t ? Math.PI / 2 : 0); },
    (x, z) => { put(P.campTable(), x, z); solid(x, z, 1.9, 0.85, 1.8); },
  ];
  const wantN = Math.round((H / 36) ** 2 * 20);
  for (let n = 0, i = 0; n < wantN && i < 400; i++) {
    const x = (rnd() * 2 - 1) * (H - 5), z = (rnd() * 2 - 1) * (H - 5), j = rnd() * junk.length | 0, big = j === 4 || j === 7;
    if (Math.min(Math.abs(x), Math.abs(z)) < LANE + (big ? 3.8 : 1.6)) continue;
    let ok = true;
    for (const [a, b] of big ? [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]] : [[0, 0]]) if (W.physics.blockedAt(p.x + x + a, p.z + z + b, y0, 2.5) || W.inFootprint(p.x + x + a, p.z + z + b, 1.4)) ok = false;
    if (base.posts.some((q) => Math.hypot(q.x - p.x - x, q.z - p.z - z) < 2.5) || !ok) continue;
    junk[j](x, z); n++;
  }

  // ---- patrols ----
  const k = H - 2.6, o = H + 7, wpt = (a) => a.map(([x, z]) => ({ x: p.x + x, z: p.z + z }));
  base.loops.push(wpt([[k, -LANE - 1], [LANE - 1, -LANE + 1], [LANE - 1, -k], [-LANE + 1, -k], [-LANE + 1, -LANE + 1], [-k, -LANE + 1], [-k, LANE - 1], [-LANE + 1, LANE - 1], [-LANE + 1, k], [LANE - 1, k], [LANE - 1, LANE - 1], [k, LANE - 1]]));
  base.loops.push(wpt([[o, 0], [o, o], [0, o], [-o, o], [-o, 0], [-o, -o], [0, -o], [o, -o]]));
  base.tasks = base.tasks.filter((t) => def.tasks.includes(t.kind)).sort((a, b) => def.tasks.indexOf(a.kind) - def.tasks.indexOf(b.kind)); // in the order the site lists them
  if (def.tasks.includes('boss')) base.tasks.unshift({ kind: 'boss', label: 'Eliminate the commander', done: false, pos: new THREE.Vector3(base.boss.x, base.boss.y, base.boss.z) });
}
const wallHex = (desert) => (desert ? '#b39c74' : '#7f8274');
