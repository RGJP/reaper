// Military bases. Each is a square compound on levelled ground: a perimeter with gates where
// the roads come in, a cross of clear lanes, and a module (headquarters, barracks, motor pool,
// helipad...) in each quarter. Building one also records what the campaign needs to run it:
// guard posts, patrol loops, objectives and parked vehicles.
import { shatter } from './debris.js';
import * as THREE from 'three';
import { HULL, lodded, withLods } from './lod.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { basket, mesh, razor, trunk } from './yardworks.js';
import * as P from './props.js';
import { BOARD, CELL, LOCK, cellBody, cellSign, cellGate, padlock } from './cell.js';
import { leave, ready, shapeOf } from './hulk.js';
import { TOWER, waterTower } from './watertower.js';
import { dress } from './surface.js';
import { buildPort } from './port.js';
import { tyre } from './portparts.js';
import { buildAirbase } from './airbase.js';
import { buildRigs } from './oilrig.js';
import { buildBunker } from './bunker.js';
import { buildLab } from './lab.js';
import { buildQuarry } from './quarry.js';
import { buildCity } from './oldcity.js';
import { buildWarship } from './warship.js';

const { COL } = P;
export const LANE = 5; // half-width of the clear lanes
const burnt = dress(new THREE.MeshLambertMaterial({ color: '#3a3531' }), 'chipped', { tile: 1.6 }); // what is left of a blown-up target

const genGeo = []; let cellGeo = null;
const KINDS = {
  fob: { wall: 'hesco', mods: ['hq', 'barracks', 'motor', 'heli'], towers: 2, tasks: ['boss', 'hack', 'heli', 'rescue'] },
  fort: { wall: 'twall', mods: ['hq', 'sam', 'barracks', 'ammo'], towers: 3, tasks: ['boss', 'sam', 'rescue'] },
  depot: { wall: 'fence', mods: ['containers', 'motor', 'ammo', 'warehouse'], towers: 1, tasks: ['ammo', 'hack'] },
  radar: { wall: 'hesco', mods: ['radar', 'hq', 'tents', 'motor'], towers: 1, tasks: ['radar', 'hack'] },
  airfield: { wall: 'fence', mods: ['hangar', 'heli', 'hq', 'hangar'], towers: 2, tasks: ['boss', 'heli', 'hack'] },
  fuel: { wall: 'fence', mods: ['fuel', 'barracks', 'fuel', 'motor'], towers: 1, tasks: ['fuel'] },
  outpost: { wall: 'hesco', mods: ['hq', 'ammo', 'tents', 'mast'], towers: 1, tasks: ['hack', 'ammo', 'rescue'] },
  port: { wall: 'block', mods: [], towers: 0, tasks: ['comms', 'hack', 'subs'], port: true }, // (not laid out in quarters: port.js)
  airbase: { wall: 'fence', mods: [], towers: 4, tasks: ['boss', ...Array.from({ length: 9 }, (_, i) => `air${i + 1}`), 'heli'], air: true }, // (nor is this: airbase.js)
  // a walled yard, half of it the roof of a bunker (bunker.js); only its western quarters are laid out like the others'
  bunker: { wall: 'twall', mods: [null, ['barracks', 'gens'], null, ['motor', 'mess']], towers: 4, tasks: ['array', 'hack', 'track', 'boss'], deep: true, breach: 3 },
  lab: { wall: 'none', mods: [], towers: 0, tasks: ['hack', 'sample', 'flood'], sea: true, lab: true }, // (under the sea: lab.js)
  mine: { wall: 'fence', mods: [], towers: 4, tasks: ['photo', 'hack', 'store', 'boss'], mine: true, breach: 1 }, // (an open pit: quarry.js)
  ruins: { wall: 'none', mods: [], towers: 0, tasks: ['hack', 'track', 'boss', 'hold'], ruins: true }, // (an old city, open on every side: oldcity.js)
  warship: { wall: 'none', mods: [], towers: 0, tasks: ['hack', 'scuttle'], sea: true, ship: true }, // (at anchor: warship.js)
  battery: { wall: 'hesco', mods: ['gun', 'gun', 'gun', ['comms', 'barracks', 'gens']], towers: 2, tasks: ['gun1', 'gun2', 'gun3', 'hack'] }, // (three howitzers in their pits)
  rig: { wall: 'none', mods: [], towers: 0, tasks: ['rig1', 'rig2', 'rig3', 'hack'], sea: true }, // (nor these, which stand in the sea: oilrig.js)
};
// What each site of the operation is for: its own objectives, and at the airstrip the last shells
// stacked where one hangar would be. (The story behind them is in story.js.)
// Every site is laid out for what it does, so no two look alike: its own size (set in world.js), its
// own wall, towers and sections. A section given as a pair splits its quarter in two.
const SITE = {
  // a roadside checkpoint: a search bay, the cage, a tent line and the generators
  'Amberleaf Checkpoint': { wall: 'block', towers: 1, mods: ['booth', 'prison', 'tents', 'gens'], tasks: ['rescue', 'hack'] },
  // a hilltop relay: the equipment shelter and its masts, the big transmitter, a stack of shells, a bunker
  'Ridgeway Relay': { wall: 'hesco', towers: 1, mods: ['comms', 'mast', 'ammo', 'bunker'], tasks: ['hack', 'relay', 'ammo'] },
  // a radar station in the snow: the radome, its headquarters, power and water, quarters
  'Station Whiteout': { wall: 'hesco', towers: 2, mods: ['radar', 'hq', ['gens', 'water'], ['barracks', 'bunker']] },
  // a cramped mountain outpost behind T-walls: bunker, cage, crated shells, a water tower to watch from
  'Glacier Outpost': { wall: 'twall', towers: 2, mods: ['bunker', 'prison', 'ammo', 'water'], tasks: ['rescue', 'ammo'] },
  // the fort: the launcher with the hostages held across the lane from it, a mess, a range
  'Fort Copper Ridge': { wall: 'twall', towers: 4, mods: [['sam', 'water'], ['hq', 'barracks'], ['prison', 'bunker', 'gens'], ['mess', 'range']], tasks: ['sam', 'rescue'] },
  // a logging yard turned depot: containers, the warehouse, the saw shed, the netted shells
  'Timberline Depot': { wall: 'fence', towers: 2, mods: ['containers', ['warehouse', 'gens'], ['sawmill', 'workshop'], ['ammo', 'bunker']] },
  // the main camp: Varga's headquarters with the cage behind it, the helipad, aid station and quarters, mess, workshop
  'Camp Halberd': { wall: 'hesco', towers: 3, mods: [['hq', 'prison'], 'heli', ['clinic', 'barracks'], ['mess', 'workshop', 'gens']] },
  // the fuel farm in the swamp: the tanks, the pumps, a motor pool, a bunker and the generators
  'Murkwater Fuel Depot': { wall: 'block', towers: 2, mods: ['fuel', 'pumps', 'motor', ['bunker', 'gens']] },
  // the airstrip: a hangar with the last shells crated beside it, the helipad, the tower office
  'Dustline Airfield': { wall: 'fence', towers: 3, mods: ['hangar', ['heli', 'water'], ['ammo', 'gens', 'bunker'], ['hq', 'barracks']], tasks: ['boss', 'ammo', 'heli'] },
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
  return (linkMat = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.12, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: true, userData: { link: true } }));
}
const pieces = (list) => ({ size: Float32Array.from(list, () => 9), upto: Uint32Array.from(list, (_, i) => (i + 1) * 6), thing: Int32Array.from(list, () => -1) }); // (each run of it by itself: wreckage.js)

export function buildBase(W, p) {
  const def = { ...KINDS[p.kind], ...SITE[p.name] }, H = p.half, y0 = p.h, f0 = { x: p.x, z: p.z, y: y0, rot: 0 };
  if (def.deep) W._floor = y0; // (what is put down stands on the yard, also where that is the bunker's roof)
  const base = (p.base = { poi: p, posts: [], loops: [], tasks: [], vehicles: [], gates: [] });
  const desert = W.biomeId(p.x, p.z) === 'desert', snow = W.biomeId(p.x, p.z) === 'snow';
  const paints = desert ? [COL.tan, COL.tanDark, COL.canvasTan] : [COL.olive, COL.oliveDark, COL.canvas];
  const M = W.mats, wallMat = P.paint(desert ? '#b39c74' : snow ? '#8d9496' : '#7f8274'), roofMat = P.paint(snow ? '#dfe5e8' : '#54575a');
  let seed = Math.abs(p.ox * 31 + p.oz * 17) | 1; // (by where it first stood: layout.js)
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const box = (c, lx, ly, lz, w, h, d, solid = true, kind) => W.fbox(f0, lx, ly, lz, w, h, d, P.paint(c), solid, kind);
  // rough blocks for people to walk into; bullets and eyes meet what is really drawn there (physics.trueShapes)
  const blocks = [], block = (c) => { blocks.push(c); return W.physics.add(c); }; W._drawn = [];
  const solid = (lx, lz, w, h, d, ly = 0, kind = 'static') => block({ type: 'box', kind, minX: p.x + lx - w / 2, maxX: p.x + lx + w / 2, minY: y0 + ly - 0.3, maxY: y0 + ly + h, minZ: p.z + lz - d / 2, maxZ: p.z + lz + d / 2 });
  const round = (lx, lz, r, h) => block({ type: 'cyl', kind: 'static', x: p.x + lx, z: p.z + lz, r, minY: y0 - 0.5, maxY: y0 + h });
  const place = (g, lx, lz, yaw, ly) => { g.position.set(p.x + lx, y0 + ly, p.z + lz); g.rotation.y = yaw; g.updateMatrixWorld(true); };
  // scenery: folded into the world's merged geometry
  const put = (g, lx, lz, yaw = 0, ly = 0) => {
    let gen = false;
    g.traverse((o) => { if (o.userData.gen) gen = true; });
    if (!gen && W.isle) { W.tag(() => W.noted(g)); return; }
    place(g, lx, lz, yaw, ly);
    if (!gen) { 
      const parts = g.userData.vehicle ? P.twoParts(g) : [g]; W._dust = g.userData.vehicle ? y0 + ly : null;
      W.tag(() => parts.forEach((q, i) => { W._fine = i === 1 || !!g.userData.fine; q.updateWorldMatrix(true, true); q.traverse((o) => { if (o.isMesh) W.part(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material); }); })); W._dust = null; W._fine = false; return;
    }
    // a generator is its own mesh, so a burst of fire can blow it apart (see lights.js, campaign.js blowGen)
    const kind = g.userData.skid ? 1 : 0; if (!genGeo[kind]) { g.position.set(0, 0, 0); g.rotation.y = 0; genGeo[kind] = withLods(bakeGeometry(g), HULL); } // (one model for all of a kind)
    const m = lodded(new THREE.Mesh(genGeo[kind], vertexMat), 0.03); m.castShadow = m.receiveShadow = true; m.position.set(p.x + lx, y0 + ly, p.z + lz); m.rotation.y = yaw; W.scene.add(m); m.updateMatrixWorld(true);
    { const q = new THREE.BufferGeometry(); q.setAttribute('position', genGeo[kind].attributes.position.clone()); q.setIndex(genGeo[kind].index); if (genGeo[kind].attributes.lay) q.setAttribute('lay', genGeo[kind].attributes.lay); q.applyMatrix4(m.matrixWorld); W._drawn.push(q); }
    W.cull(m, p.x + lx, p.z + lz, 8);
    slot(); (W.gens || (W.gens = [])).push({ x: p.x + lx, y: y0 + ly, z: p.z + lz, yaw, poi: p, mesh: m, hp: 1 });
  };
  const odd = (yaw) => Math.abs(Math.sin(yaw)) > 0.5;
  // where the floodlights are, for lighting them at night: the lamp head and the way it faces
  const lamp = (lx, lz, yaw, h, back = 0.18) => (W.lamps || (W.lamps = [])).push({ x: p.x + lx - Math.sin(yaw) * back, y: y0 + h + 0.12, z: p.z + lz - Math.cos(yaw) * back, yaw, poi: p });
  // the base's own power, which its generators feed (one switch per base: see merge.js roomLit, campaign.js cutPower)
  function slot() { if (!p.slot) { const L = W.powerPois || (W.powerPois = []); L.push(p); p.slot = L.length; p.power = true; } return p.slot; }
  // The detention cell (what it looks like: cell.js). Front is -z; the
  // door is its own mesh, so it can swing open, and its own collider, so it can be taken away.
  const cell = (cx, cz, yaw) => {
    const { W: W2, D: D2, H: Hc, GATE: DOOR } = CELL; for (const g of cellBody({ desert, snow })) put(g, cx, cz, yaw);
    // the walls, as colliders: yaw is a quarter turn, so the boxes stay square to the world
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
    const wall = (x, z, w, d) => { const [X, Z] = at(x, z); return odd(yaw) ? solid(X, Z, d, Hc + 0.2, w) : solid(X, Z, w, Hc + 0.2, d); };
    wall(0, D2, W2 * 2 + 0.2, 0.25); wall(-W2, 0, 0.12, D2 * 2); wall(W2, 0, 0.12, D2 * 2);
    wall((-W2 + DOOR[0]) / 2, -D2, DOOR[0] + W2, 0.12); wall((DOOR[1] + W2) / 2, -D2, W2 - DOOR[1], 0.12);
    const doorC = wall((DOOR[0] + DOOR[1]) / 2, -D2, DOOR[1] - DOOR[0], 0.12);
    { const m = cellSign(), [x, z] = at(BOARD[0], BOARD[2]); m.position.set(p.x + x, y0 + BOARD[1], p.z + z); m.rotation.y = yaw + Math.PI; W.scene.add(m); W.cull(m, p.x + x, p.z + z, 0.6); }
    // the door, hinged at its left edge, padlocked on the right: one shape for all of them, and the lock by itself, as it comes off
    const door = new THREE.Group(), [gateGeo, lockGeo] = (cellGeo ||= [cellGate(), padlock()].map((o) => bakeGeometry(o))), lock = new THREE.Mesh(lockGeo, vertexMat); lock.position.set(...LOCK); door.add(new THREE.Mesh(gateGeo, vertexMat), lock); W.movers.push(door);
    door.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const [hx, hz] = at(DOOR[0] + 0.03, -D2);
    door.position.set(p.x + hx, y0, p.z + hz); door.rotation.y = yaw; W.scene.add(door);
    const [ox, oz] = at((DOOR[0] + DOOR[1]) / 2, -D2 - 1.0), spots = [[-1.3, 0.45, 0.2], [-0.3, 0.95, -0.15], [1.2, 0.3, 0.35]].map(([x, z, r]) => { const [X, Z] = at(x, z); return { x: p.x + X, z: p.z + Z, y: y0 + 0.12, yaw: yaw + r }; });
    // the padlock hangs on the door's free edge: cut it standing right at it
    const [kx, kz] = at(DOOR[1] - 0.1, -D2 - 0.45);
    base.cell = { door, lock, doorC, yaw, spots, open: 0, exit: { x: p.x + ox, z: p.z + oz } };
    base.tasks.push({ kind: 'rescue', label: 'Free the prisoners', pos: new THREE.Vector3(p.x + kx, y0, p.z + kz), reach: 0.95, done: false, cell: base.cell });
  };
  const trim = (c, w, d, h) => (W.trims ||= []).push([c, w, d, h]); // (a box as large as what stands there, but only once everything has its place by the old, roomier one: world.js)
  const parked = (g, spec, lx, lz, yaw) => { put(g, lx, lz, yaw); const t = odd(yaw); return solid(lx, lz, t ? spec.l : spec.w, spec.h, t ? spec.w : spec.l); };
  // an objective that can be destroyed is its own mesh, so it can burn
  const target = (kind, label, g, lx, lz, yaw, blast = 12, ly = 0) => {
    const panes = []; g.traverse((o) => { if (o.isMesh && o.material.transparent) panes.push(o); }); for (const o of panes) o.removeFromParent(); // (glass is not baked in with the rest)
    const geo = withLods(bakeGeometry(g), HULL), m = lodded(new THREE.Mesh(geo, vertexMat), 0.03); if (g.userData.vehicle) P.dusty(geo); for (const o of panes) m.add(o);
    m.castShadow = m.receiveShadow = true; m.position.set(p.x + lx, y0 + ly, p.z + lz); m.rotation.y = yaw; W.scene.add(m);
    { m.updateMatrixWorld(true); const q = new THREE.BufferGeometry(); q.setAttribute('position', geo.attributes.position.clone()); q.setIndex(geo.index); if (geo.attributes.lay) q.setAttribute('lay', geo.attributes.lay); q.applyMatrix4(m.matrixWorld); W._drawn.push(q); }
    W.cull(m, p.x + lx, p.z + lz, Math.max(10, geo.boundingSphere.radius));
    const t = { kind, label, plant: true, pos: new THREE.Vector3(p.x + lx, y0, p.z + lz), reach: 4.5, blast, done: false, mesh: m, yaw,
      // blown up: the model comes apart (see debris.js); nothing is left of it, so the blocks that
      // stood for it go too
      wreck(quiet = false) {
        shatter(m, new THREE.Vector3(p.x + lx, y0 + Math.min(ly, 0) + 1.0, p.z + lz), { quiet, whole: !!t.hulk }); if (!t.lost) t.lost = [];
        const ci = W.culled.findIndex((c) => c.obj === m); if (ci >= 0) { t.lost.push(...W.culled.splice(ci, 1)); W.stirred++; }
        const bb = new THREE.Box3().setFromObject(m), P0 = t.hulk && shapeOf(m); m.removeFromParent();
        if (t.own) { for (const c of t.own) if (c.alive) { W.physics.remove(c); t.lost.push(c); } } // (only what stood for it: not the crates beside it)
        else for (const c of [...W.physics.query(bb.min.x - 0.6, bb.min.z - 0.6, bb.max.x + 0.6, bb.max.z + 0.6)]) {
          if (c.kind !== 'static' || c.type === 'ramp' || c.minX < bb.min.x - 0.6 || c.maxX > bb.max.x + 0.6 || c.minZ < bb.min.z - 0.6 || c.maxZ > bb.max.z + 0.6) continue;
          if (c.minY < y0 + 0.4 && c.maxY > y0 + 0.6) { W.physics.remove(c); t.lost.push(c); }
        }
        if (t.hulk) t.left = leave(W, P0, { x: p.x + lx, y: y0 + ly, z: p.z + lz, yaw, flat: true, ...t.hulk }, quiet); // (an aircraft leaves its burnt-out hull)
      },
      // the site has been taken back and stocked anew: it stands there again, solid as before
      restore() { if (t.left) { t.left.remove(); t.left = null; } for (const c of t.lost || []) if (c.obj) W.culled.push(c); else W.physics.add(c); if (t.lost && t.lost.length) { W.scene.add(m); W.stirred++; } t.lost = null; } };
    base.tasks.push(t);
    return t;
  };
  // Several things that are one objective: the charge can be set on any of them. That one goes up, and it sets off the
  // rest a moment later (campaign.js finish); restored from a save, all are simply gone.
  const together = (all) => {
    const [t, ...more] = all; for (const o of more) base.tasks.splice(base.tasks.indexOf(o), 1);
    t.parts = all.map((o) => ({ pos: o.pos, mesh: o.mesh, blow: o.wreck, back: o.restore, gone: false }));
    t.restore = () => { for (const q of t.parts) { q.back(); q.gone = false; } };
    t.wreck = (quiet) => { const left = t.parts.filter((q) => !q.gone).sort((a, b) => a.pos.distanceToSquared(t.pos) - b.pos.distanceToSquared(t.pos)); for (const q of quiet ? left : left.slice(0, 1)) { q.gone = true; q.blow(quiet); } };
  };
  const post = (lx, lz, yaw, role = 'guard', ly = 0) => base.posts.push({ x: p.x + lx, z: p.z + lz, y: y0 + ly, yaw, role });
  const loot = (lx, lz, ly = 0) => W.lootSpots.push(new THREE.Vector3(p.x + lx, y0 + ly, p.z + lz));
  const chest = (lx, lz, yaw = 0, ly = 0) => W.chestSpots.push({ pos: new THREE.Vector3(p.x + lx, y0 + ly, p.z + lz), rot: yaw, sure: true });
  const bags = (lx, lz, len, yaw = 0, rows = 4) => { put(P.sandbags(len, rows), lx, lz, yaw); const t = odd(yaw); solid(lx, lz, t ? 0.5 : len, rows * 0.23 + 0.08, t ? len : 0.5).surf = 'cloth'; };
  const house = (lx, lz, rot, w, d, o = {}) => {
    const f = W.house(p.x + lx, p.z + lz, rot, w, d, { wall: wallMat, roof: roofMat, flat: true, base: true, ...o });
    W.houses[W.houses.length - 1].poi = p; if (o.bare) return f; // (nothing of it is seen but its doorway: magazine.js)
    const h = o.H || 3.3, top = f.y + 0.2 + h + 0.5;
    const fr = { ...f, y: top };
    // (the parapet proud of the roof slab and its fascia, never level with them: level faces flicker)
    // parapet, roof plant and a stained band along the wall, so it reads as a service building
    if (o.parapet !== false) for (const s of [-1, 1]) { W.fbox(fr, 0, -0.1, s * (d / 2 + 0.175), w + 0.66, 0.41, 0.2, wallMat, false); W.fbox(fr, s * (w / 2 + 0.175), -0.1, 0, 0.2, 0.4, d + 0.4, wallMat, false); }
    W.fbox(fr, w / 4, 0, -d / 5, 1.5, 0.9, 1.1, P.paint(COL.steel)); W.fbox(fr, w / 4, 0.9, -d / 5, 1.1, 0.06, 0.8, P.paint(COL.black), false);
    W.fbox(fr, -w / 4, 0, d / 6, 0.5, 0.6, 0.5, P.paint(COL.steel));
    W.fbox({ ...f, y: f.y }, 0, 0.2, -d / 2 - 0.02, w + 0.02, 0.8, 0.02, P.paint('#5a5c55'), false);
    for (const s of [-1, 1]) W.fbox({ ...f, y: f.y }, s * (w / 2 + 0.06), 0.4, -d / 2 + 0.5, 0.1, h - 0.4, 0.1, P.paint(COL.greyDark), false);
    W.fbox({ ...f, y: f.y }, w / 2 - 1.2, 1.6, d / 2 + 0.3, 0.9, 0.7, 0.5, P.paint(COL.steel)); // air conditioner (at the height of a man's head: solid, or he stood with his head in it)
    return f;
  };
  // is a square of ground clear of everything a man could not step over?
  const huts = [], roomAt = (lx, lz, r) => { const x = p.x + lx, z = p.z + lz; if (W.houses.some((h) => h.minX < x + r && h.maxX > x - r && h.minZ < z + r && h.maxZ > z - r)) return false; for (const c of W.physics.query(x - r, z - r, x + r, z + r)) { if (c.maxY < y0 + 0.6 || c.minY > y0 + 2.3) continue; const X0 = c.type === 'cyl' ? c.x - c.r : c.minX, X1 = c.type === 'cyl' ? c.x + c.r : c.maxX, Z0 = c.type === 'cyl' ? c.z - c.r : c.minZ, Z1 = c.type === 'cyl' ? c.z + c.r : c.maxZ; if (X0 < x + r && X1 > x - r && Z0 < z + r && Z1 > z - r) return false; } return true; };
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
    const wire = (t, L, ly) => { const n = Math.max(1, Math.round(L / 6)); W._fine = true; for (let i = 0; i < n; i++) { const [x, z] = at(t - L / 2 + (i + 0.5) * L / n); W.tag(() => W.model({ x: p.x + x, y: y0 + ly, z: p.z + z, rot: 0 }, razor(L / n), sx ? Math.PI / 2 : 0)); } W._fine = false; };
    if (def.wall === 'hesco') {
      const n = Math.round(len / 1.5), w = len / n;
      for (let i = 0; i < n; i++) {
        const t = a + (i + 0.5) * w, k = rnd();
        const [x, z] = at(t), yaw = sx ? Math.PI / 2 : 0, h = 2.33 + k * 0.08; put(basket(w - 0.01, h, 1.06, desert ? (k < 0.5 ? '#b59f74' : '#a89268') : k < 0.5 ? '#8f8058' : '#847650', i + s * 97 + 1), x, z, yaw, -0.4);
        W._fine = true; W.tag(() => W.model({ x: p.x + x, y: y0 - 0.4, z: p.z + z, rot: 0 }, mesh(w - 0.01, h, 1.06), yaw)); W._fine = false;
      }
      const [x, z] = at(mid); solid(x, z, sx ? 1.15 : len, 2.0, sx ? len : 1.15);
    } else if (def.wall === 'twall') {
      const n = Math.round(len / 1.5), w = len / n;
      for (let i = 0; i < n; i++) {
        const t = a + (i + 0.5) * w, k = rnd();
        bx(k < 0.5 ? '#8d8b84' : '#979590', t, -0.4, w - 0.06, 3.6, 0.35); bx('#84827b', t, -0.4, w - 0.04, 0.8, 1.0); bx('#67655f', t, 1.3, 0.12, 0.12, 0.4);
        if (i % 4 === 0) bx('#b08a2c', t, 2.4, w - 0.1, 0.18, 0.37);
      }
      bx('#6f6d66', mid, -0.4, len, 3.55, 0.1); // (grouted between the panels: nothing is to be seen through a wall)
      for (const o of [-0.16, 0.16]) bx(COL.steel, mid, 3.4 + Math.abs(o), len, 0.03, 0.03, o);
      for (let t = a + 0.1; t < b; t += 1.5) bx(COL.steel, t, 3.15, 0.04, 0.72, 0.04); wire(mid, len, 3.62);
      const [x, z] = at(mid); solid(x, z, sx ? 0.6 : len, 3.4, sx ? len : 0.6);
    } else if (def.wall === 'block') {
      // rendered blockwork between pilasters, a coping, and a coil of razor wire along the top
      const n = Math.max(1, Math.round(len / 3)), w = len / n, c = desert ? '#b8a684' : snow ? '#a3a7a6' : '#9a978c';
      bx(c, mid, -0.4, len, 3.0, 0.3); bx('#7d7a71', mid, 2.6, len, 0.12, 0.42);
      for (let i = 0; i <= n; i++) bx('#8b887f', a + i * w, -0.4, 0.45, 3.05, 0.45);
      for (let i = 0; i < n; i++) if (rnd() < 0.6) bx(desert ? '#a8977a' : '#86837a', a + (i + 0.5) * w, -0.4, w * (0.5 + rnd() * 0.4), 0.5 + rnd() * 0.5, 0.32); // grime splashed up the base
      for (let t = a + 0.2; t < b; t += 1.5) bx(COL.steel, t, 2.7, 0.04, 0.52, 0.04); wire(mid, len, 2.96);
      const [x, z] = at(mid); solid(x, z, sx ? 0.45 : len, 3.0, sx ? len : 0.45);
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
  const breach = def.breach ?? [0, 1, 2, 3].find((s) => !T.has(s)); // a way in round the back
  for (let s = 0; s < 4 && !def.sea && !def.ruins; s++) {
    if (def.port && s === 0) continue; // (the sea)
    const [sx, sz] = SIDE[s], ext = H + (sx ? 0.6 : -0.6), end = def.port && s > 1 ? 20.5 : ext;
    if (T.has(s)) {
      wallRun(s, -ext, -LANE); wallRun(s, LANE, end);
      base.gates.push({ x: p.x + sx * (H + 2), z: p.z + sz * (H + 2), side: s });
      const at = (t, off) => (sx ? [sx * (H + off), t] : [t, sz * (H + off)]);
      const yaw = Math.atan2(-sx, -sz);
      for (const e of [-1, 1]) { const [x, z] = at(e * (LANE + 0.2), 0); box(COL.concrete, x, -0.3, z, 0.9, 3.2, 0.9); box(COL.yellow, x, 2.0, z, 0.94, 0.2, 0.94, false); box(COL.black, x, 1.7, z, 0.94, 0.2, 0.94, false); }
      // raised barrier arm, guard hut, floodlight, a pair of barriers with just room for a truck between them (traffic.js)
      { const [x, z] = at(-LANE + 0.9, 0.2); const k = new THREE.Group(); P.box(k, COL.greyDark, 0.35, 1.1, 0.35, 0, 0.55, 0); for (let i = 0; i < 7; i++) P.box(k, i % 2 ? COL.white : COL.red, 0.12, 0.85, 0.06, 0, 1.4 + i * 0.85, 0.02); put(k, x, z, yaw); solid(x, z, 0.4, 1.1, 0.4); }
      huts.push(() => { const spot = [[3, -3.2], [2.3, -3.2], [3, -4.2], [2.3, -4.2]].map(([t, o]) => at(LANE + t, o)).find(([x, z]) => roomAt(x, z, 1.0)); if (!spot) return; const [x, z] = spot; box(COL.concreteDark, x, -0.2, z, 2.4, 0.3, 2.4, false); box(wallHex(desert), x, 0.1, z, 2.1, 1.1, 2.1, false); for (const s of [-1, 1]) { W.fbox(f0, x, 1.2, z + s, 2.0, 0.8, 0.02, M.glass, false); W.fbox(f0, x + s, 1.2, z, 0.02, 0.8, 2.0, M.glass, false); } box(wallHex(desert), x, 2.0, z, 2.1, 0.25, 2.1, false); box(COL.greyDark, x, 2.25, z, 2.6, 0.14, 2.6, false); for (const i of [-1, 1]) for (const j of [-1, 1]) box(wallHex(desert), x + i, 1.1, z + j, 0.14, 1, 0.14, false); solid(x, z, 2.1, 1.2, 2.1); solid(x, z, 2.1, 1.15, 2.1, 1.5, 'glass'); });
      { const [x, z] = at(-LANE - 2, -2); put(P.floodlight(6.5), x, z, yaw); round(x, z, 0.3, 6); lamp(x, z, yaw, 6.5); }
      for (const [t, off] of [[-3.3, 6], [3.3, 10.5]]) { const [x, z] = at(t, off); put(P.barrier(), x, z, sx ? Math.PI / 2 : 0); solid(x, z, sx ? 0.6 : 2.4, 0.95, sx ? 2.4 : 0.6); }
      { const [x, z] = at(LANE + 1.8, 1.4); bags(x, z, 3, sx ? Math.PI / 2 : 0); }
      for (const t of [-2.6, 3.2]) { const [x, z] = at(t, t < 0 ? 1.8 : -1.2); post(x, z, yaw, 'guard'); }
    } else if (s === breach) { // the fence is cut / a section has collapsed
      const t = H * 0.55 * (rnd() < 0.5 ? -1 : 1);
      p.breach = { s, t, wall: def.wall }; // (where it is, for the cover leading up to it: World.approaches)
      wallRun(s, -ext, t - 1.3); wallRun(s, t + 1.3, ext);
      const [x, z] = sx ? [sx * H, t] : [t, sz * H];
      if (def.wall !== 'fence') { box(COL.sandDark, x + 0.3, -0.2, z - 0.2, 1.3, 0.5, 1.1, false); box(COL.concreteDark, x - 0.4, -0.2, z + 0.5, 0.8, 0.4, 0.6, false); }
    } else wallRun(s, -ext, ext);
  }
  if (fences.length) { const g = mergeGeometries(fences), m = new THREE.Mesh(g, chainlink()); g.userData.cut = pieces(fences); W.scene.add(m); W.cull(m, p.x, p.z, H * 1.4); }

  // concrete slabs down the lanes
  if (!def.port && !def.air && !def.sea && !def.deep && !def.mine && !def.ruins) for (let t = -H + 3; t < H - 1; t += 4) for (const ax of [0, 1]) {
    const gate = T.has(ax ? (t > 0 ? 2 : 3) : t > 0 ? 0 : 1);
    if (ax && Math.abs(t) < LANE || (!gate && Math.abs(t) > H * 0.7)) continue;
    for (const o of [-1.95, 1.95]) { const k = rnd(), c = snow ? ['#b4babd', '#a9b0b3', '#bcc2c4'] : desert ? ['#a29171', '#998969', '#a89778'] : ['#78756d', '#716e66', '#7f7c73']; box(c[k * 3 | 0], ax ? o : t, -0.3, ax ? t : o, ax ? 3.8 : 3.9, 0.335 + ax * 0.008, ax ? 3.9 : 3.8, false); }
  }

  // ---- quarters ----
  const quads = [[1, -1], [-1, -1], [1, 1], [-1, 1]];
  const C = (LANE + H - 2) / 2, S = H - 2 - LANE; // centre and size of a quarter
  const MOD = {
    hq(qx, qz, R) {
      const w = Math.min(13, R.sz - 5), d = Math.min(9.5, R.sx - 6), cx = qx * (LANE + 2 + d / 2), cz = R.cz, r = laneRot(qx);
      const f = house(cx, cz, r, w, d, { H: 3.6, door: 2.2, use: 'office' });
      const top = f.y - y0 + 4.02, back = cx + qx * (d / 2 + 0.35), lz = cz + 2.2; // (beside the window in the middle of that wall, away from the mast)
      W.ladders.push({ x: p.x + back, z: p.z + lz, nx: qx, nz: 0, rung0: y0 + 0.38, top: f.y + 4.02, r: 0.85, minY: y0 - 0.5, maxY: y0 + top + 0.2 }); // up the back wall
      for (const k of [-0.3, 0.3]) { box(COL.greyDark, back, 0, lz + k, 0.06, top + 0.9, 0.06, false); for (const y of [0.9, 2.5, top - 0.35]) box(COL.greyDark, back - qx * 0.18, y, lz + k, 0.36, 0.05, 0.05, false); } for (let y = 0.35; y < top; y += 0.4) box(COL.greyDark, back, y, lz, 0.05, 0.05, 0.6, false);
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
    barracks(qx, qz, R) {
      const n = R.sz > 24 ? 2 : 1, d = 6.4, w = Math.min(11.5, R.sz / n - 2);
      for (let i = 0; i < n; i++) {
        const cz = R.cz + qz * (n > 1 ? (i - 0.5) * (w + 2) : 0), cx = qx * (LANE + 3 + d / 2); house(cx, cz, laneRot(qx), w, d, { H: 3.0, chest: i === 0, use: 'barracks' });
        put(P.campTable(), cx - qx * (d / 2 + 1.8), cz + w / 3); solid(cx - qx * (d / 2 + 1.8), cz + w / 3, 1.9, 0.85, 1.8);
      }
      const x = qx * (LANE + 3 + 6.4 + 3.5); for (let i = 0; i < 3 && Math.abs(x) < H - 5 && i * 3.2 + 2.6 < R.sz; i++) { const z = R.cz + qz * (-R.sz / 2 + 1.3 + i * 3.2); box('#5a6b4a', x, 0, z, 1.3, 2.4, 1.3); box('#49573c', x, 2.4, z, 1.4, 0.15, 1.4, false); } // latrines
      post(qx * (LANE + 1.4), R.cz - qz * (R.sz / 2 - 2), laneYaw(qx), 'guard');
    },
    warehouse(qx, qz, R) {
      const w = Math.min(17, R.sz - 2), d = Math.min(11, R.sx - 5), cx = qx * (LANE + 3 + d / 2);
      house(cx, R.cz, laneRot(qx), w, d, { H: 5, door: 4.4, wall: P.paint('#6f7a80'), parapet: false, use: 'storage' });
      for (let i = -3; i <= 3; i++) if (Math.abs((i + Math.sign(i || 1) * 0.6) * (w / 9)) > 2.3) box('#667077', cx - qx * (d / 2 + 0.08), 0.2, R.cz + (i + Math.sign(i || 1) * 0.6) * (w / 9), 0.06, 4.9, 0.12, false);
      put(P.ammoPile(), cx + qx * (d / 2 - 2), R.cz + 3, 0.2, 0.2); trim(solid(cx + qx * (d / 2 - 2), R.cz + 3, 2.6, 1.5, 2.4), 2.3, 2.1); W.interiors.clear(p.x + cx + qx * (d / 2 - 2), p.z + R.cz + 3, 1.8); put(P.barrels(4), cx - qx * (d / 2 + 1.3), R.cz + w / 2 - 1.2); solid(cx - qx * (d / 2 + 1.3), R.cz + w / 2 - 1.2, 1.3, 0.9, 1.3);
      put(P.console3(), cx + qx * 2, R.cz - w / 2 + 1.2, 0, 0.2); solid(cx + qx * 2, R.cz - w / 2 + 1.2, 1.8, 1.1, 0.8);
      base.tasks.push({ kind: 'hack', label: 'Copy the shipping records', pos: new THREE.Vector3(p.x + cx + qx * 2, y0, p.z + R.cz - w / 2 + 2), reach: 2.4, done: false, screen: { x: p.x + cx + qx * 2, y: y0 + 0.2, z: p.z + R.cz - w / 2 + 1.2, yaw: 0 } });
      base.boss = base.boss || { x: p.x + cx, z: p.z + R.cz, y: y0 + 0.2, yaw: laneYaw(qx) };
      post(cx - qx * (d / 2 + 2), R.cz + 1, laneYaw(qx), 'guard');
    },
    hangar(qx, qz, R) {
      const w = 18, d = 16, cx = qx * (LANE + 5 + d / 2), cz = R.cz, r = laneRot(qx);
      const f = house(cx, cz, r, w, d, { H: 5.6, door: 10, wall: P.paint('#78807f'), parapet: false, chest: qz < 0, use: 'hangar' });
      // barrel roof on ribs
      const geo = new THREE.CylinderGeometry(w / 2 + 0.3, w / 2 + 0.3, d + 0.6, 24, 1, true, -Math.PI / 2, Math.PI); geo.rotateX(-Math.PI / 2); geo.scale(1, 0.42, 1); const roof0 = geo.clone(); W.fmesh(f, W.lining(roof0), 0, 6.14, 0, P.paint('#4a5253'));
      W.fmesh({ ...f, y: f.y }, geo, 0, 6.2, 0, P.paint(snow ? '#cfd6da' : '#6b7475'));
      const end = new THREE.CircleGeometry(w / 2 + 0.2, 20, 0, Math.PI); end.scale(1, 0.42, 1); W.shell(f, [[roof0, 0, 6.2, 0, 0, true], [end, 0, 6.2, d / 2 + 0.2, 0], [end, 0, 6.2, -d / 2 - 0.2, Math.PI]]); for (const s of [-1, 1]) W.fmesh(f, end.clone(), 0, 6.16, s * (d / 2 + 0.17), P.paint('#4a5253'), 0, s > 0 ? Math.PI : 0);
      W.fmesh(f, end.clone(), 0, 6.2, d / 2 + 0.2, P.paint('#69716f')); W.fmesh(f, end, 0, 6.2, -d / 2 - 0.2, P.paint('#69716f'), 0, Math.PI);
      for (const e of [-1, 1]) { W.fbox(f, e * 7.1, 0.2, d / 2 + 0.25, 3.8, 5.3, 0.12, P.paint('#5d6664'), false); for (let i = 0; i < 4; i++) W.fbox(f, e * (5.6 + i), 0.2, d / 2 + 0.33, 0.1, 5.3, 0.06, P.paint('#50595a'), false); }
      if (qz > 0) parked(P.truck(...paints), P.TRUCK, cx + qx * 1, cz + 2.5, laneYaw(qx)); else parked(P.apc(...paints), { w: 2.8, l: 7, h: 2.8 }, cx + qx, cz - 2, laneYaw(qx));
      put(P.barrels(4, COL.yellow), cx + qx * 5, cz + w / 2 - 2, 0, 0.15); solid(cx + qx * 5, cz + w / 2 - 2, 1.3, 1.1, 1.3); loot(cx + qx * 5, cz - w / 2 + 3, 0.2);
      post(cx - qx * (d / 2 + 2), cz + 3, laneYaw(qx), 'guard');
    },
    motor(qx, qz, R) {
      // open-sided vehicle shed
      const w = Math.min(16, R.sz - 2), d = 7.5, cx = qx * (LANE + 3 + d / 2), cz = R.cz;
      for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { box(COL.greyDark, cx + b * (d / 2 - 0.3), -0.3, cz + a * (w / 2 - 0.3), 0.25, b === qx ? 3.6 : 4.3, 0.25); }
      const roof = new THREE.BoxGeometry(d + 1.2, 0.14, w + 1); roof.rotateZ(qx * -0.09); W.shell(f0, [[roof.clone(), cx, 3.85, cz, 0]]); W.fmesh(f0, roof, cx, 3.85, cz, P.paint(snow ? '#d5dcdf' : '#5f6668'));
      for (let i = 0; i <= 8; i++) { const g = new THREE.BoxGeometry(d + 1.2, 0.08, 0.1); g.rotateZ(qx * -0.09); W.fmesh(f0, g, cx, 3.96, cz - w / 2 + (i / 8) * w, P.paint('#535a5c')); }
      box(COL.concreteDark, cx, -0.3, cz, d + 1.4, 0.34, w + 1, false);
      const n = w > 12 ? 2 : 1;
      for (let i = 0; i < n; i++) parked(i ? P.jeep(...paints) : P.truck(...paints), i ? P.JEEP : P.TRUCK, cx, cz + (n > 1 ? (i ? 1 : -1) * 3 : 0), laneYaw(qx));
      put(P.barrels(4), cx + qx * (d / 2 + 2), cz); solid(cx + qx * (d / 2 + 2), cz, 1.3, 0.9, 1.3);
      for (let i = 0; i < 3; i++) { const g = new THREE.Group(); for (let k = 0; k < 3; k++) tyreAt(g, 0, 0.15 + k * 0.3, 0); put(g, cx + qx * (d / 2 - 0.6), cz + (i - 1) * 1.2 + w / 2 - 2); round(cx + qx * (d / 2 - 0.6), cz + (i - 1) * 1.2 + w / 2 - 2, 0.5, 0.9); }
      loot(cx - qx * 2.6, cz + w / 2 - 1);
      if (R.sx > 22 && R.sz > 9) { const x = qx * (H - 7), z = cz; parked(P.apc(...paints), { w: 2.8, l: 7, h: 2.8 }, x, z, qz > 0 ? 0 : Math.PI); }
      base.vehicles.push({ kind: 'jeep', x: p.x + qx * (LANE - 1.4), z: p.z + qz * (H * 0.45), yaw: qz > 0 ? Math.PI : 0 });
      post(qx * (LANE + 1.2), cz + 4, laneYaw(qx), 'guard');
    },
    heli(qx, qz, R) {
      const cx = R.cx, cz = R.cz, r = Math.min(9, Math.min(R.sx, R.sz) / 2 - 1);
      box(COL.asphalt, cx, -0.4, cz, r * 2, 0.45, r * 2, true);
      for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, g = new THREE.BoxGeometry(r * 0.2, 0.02, 0.3); g.rotateY(-a + Math.PI / 2); W.fmesh(f0, g, cx + Math.cos(a) * r * 0.8, 0.07, cz + Math.sin(a) * r * 0.8, P.paint(COL.white)); }
      // the helicopter on the pad: blow it up, or steal it and fly it off
      const ht = target('heli', 'Destroy or steal the attack helicopter', P.helicopter(), cx, cz - 1, 0, 13); ht.solids = [solid(cx, cz - 1.2, 2.4, 2.7, 4.2), solid(cx, cz + 2.4, 0.6, 2.6, 3.9)];
      put(P.barrels(4, COL.red), cx - qx * (r + 1), cz + qz * (r - 1)); solid(cx - qx * (r + 1), cz + qz * (r - 1), 1.3, 0.9, 1.3);
      for (const [a, b] of [[-1, -1], [1, 1]]) { const x = cx + a * (r - 0.5), z = cz + b * (r - 0.5); box(COL.yellow, x, 0, z, 0.2, 0.3, 0.2, false); }
      post(cx - qx * (r + 1.5), cz, laneYaw(qx), 'guard');
    },
    radar(qx, qz, R) {
      const cx = R.cx, cz = R.cz;
      target('radar', 'Destroy the radar', P.radome(), cx, cz, laneYaw(qx) + Math.PI, 14); round(cx, cz, 3, 7.5);
      put(P.mast(24), cx + qx * 6.5, cz + qz * 5, 0.4); round(cx + qx * 6.5, cz + qz * 5, 0.9, 20);
      put(P.dish(), cx - qx * 5, cz - qz * 6, 0.6); solid(cx - qx * 5, cz - qz * 6, 2.8, 1.5, 2.8); put(P.generator(), cx + qx * 5, cz - qz * 4); solid(cx + qx * 5, cz - qz * 4, 2.2, 1.3, 1.2);
      post(cx - qx * 5, cz + 2, laneYaw(qx), 'guard');
    },
    // A howitzer in its pit: sandbags to the front and both sides, open behind, where the trails run out. Its shells and powder stand
    // ready under a net, the crew's table by them. All three look south, over the ridge at the rest of the island.
    gun(qx, qz, R) {
      const cx = R.cx, cz = R.cz + 1.5, n = (base.guns = (base.guns || 0) + 1);
      target(`gun${n}`, 'Destroy the howitzer', P.howitzer(), cx, cz, Math.PI, 12);
      solid(cx, cz - 0.1, 2.7, 1.9, 1.9); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) solid(cx + s * (0.75 + i * 0.4), cz - 1.2 - i * 0.92, 0.62, 0.72, 0.94);
      for (const s of [-1, 1]) { bags(cx + s * 5.2, cz + 0.6, 7.5, Math.PI / 2, 5); bags(cx + s * 3.3, cz + 4.6, 3.6, 0, 5); } bags(cx, cz + 5.3, 3.4, 0, 3);
      // the ready ammunition, over by the outer wall
      const ax = cx + qx * 9, az = cz - 4.5; put(P.shells(), ax, az); solid(ax, az, 0.95, 0.85, 0.75); put(P.shells(4, 3), ax, az + 1.5, 0.12); solid(ax, az + 1.5, 0.95, 0.85, 0.75); put(P.shells(3, 3), ax, az - 1.4, -0.08); solid(ax, az - 1.4, 0.8, 0.85, 0.75);
      { const g = new THREE.Group(); for (const [x, y, z] of [[-0.2, 0.1, 0], [0, 0.1, 0], [0.2, 0.1, 0], [-0.1, 0.272, 0], [0.1, 0.272, 0], [0, 0.444, 0]]) { P.cyl(g, '#59613f', 0.095, 0.095, 0.95, x, y, z, Math.PI / 2, 0, 0, 14); for (const e of [-1, 1]) P.cyl(g, '#454b31', 0.1, 0.1, 0.05, x, y, z + e * 0.46, Math.PI / 2, 0, 0, 14); } put(g, ax + qx * 1.5, az + 0.3); solid(ax + qx * 1.5, az + 0.3, 0.7, 0.6, 1.0); }
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(COL.woodDark, ax + qx * 0.6 + i * 2.2, -0.2, az + j * 2.9, 0.1, 2.9, 0.1, true);
      { const g = new THREE.PlaneGeometry(5.4, 6.8, 5, 6), a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.cos(a.getX(i) * 1.1) * Math.cos(a.getY(i) * 0.95) * -0.25 + rnd() * 0.1); g.rotateX(-Math.PI / 2); g.computeVertexNormals(); const under = g.clone(), I = under.index.array, N = under.attributes.normal.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } for (let i = 0; i < N.length; i++) N[i] = -N[i]; W.fmesh(f0, g, ax + qx * 0.6, 2.72, az, P.paint('#a9b0ac')); W.fmesh(f0, under, ax + qx * 0.6, 2.7, az, P.paint('#8b928c')); }
      // two aiming posts out in front, red and white; the crew's table; a crate
      for (const [x, z] of [[-1.4, 8.4], [-2.1, 11]]) { if (cz + z > R.cz + R.sz / 2 - 0.5) continue; const g = new THREE.Group(); for (let i = 0; i < 5; i++) P.cyl(g, i % 2 ? '#c9c8c0' : '#9c2c24', 0.018, 0.018, 0.3, 0, 0.15 + i * 0.3, 0, 0, 0, 0, 8); put(g, cx + x, cz + z); }
      put(P.campTable(), cx - qx * 8.2, cz - 3); solid(cx - qx * 8.2, cz - 3, 1.9, 0.85, 1.8); W.crate(p.x + cx + qx * 8.6, p.z + cz + 3.5, 1.0, 1); if (n === 2) chest(cx - qx * 8.4, cz + 1.2, laneYaw(-qx)); else loot(cx - qx * 8.2, cz + 1);
      { const x = cx + qx * 7.4, z = R.cz + R.sz / 2 - 1.5, a = Math.atan2(qx * 7.4, z - cz + 1); /* (on the gun) */ put(P.floodlight(6), x, z, a); round(x, z, 0.3, 6); lamp(x, z, a, 6); }
      post(cx - qx * 6.6, cz - 1, laneYaw(qx), 'guard'); post(cx + qx * 6.9, cz - 2.4, 0, 'guard');
    },
    sam(qx, qz, R) {
      const cx = R.cx, cz = R.cz;
      target('sam', 'Destroy the SAM launcher', P.sam(), cx, cz, qz > 0 ? 0 : Math.PI, 14); solid(cx, cz, 2.6, 2.8, 7.4);
      for (const e of [-1, 1]) { bags(cx + e * 5, cz, 9, Math.PI / 2); bags(cx, cz + e * 7, 5, 0); }
      put(P.dish(), cx + qx * 9, cz, 0.3); solid(cx + qx * 9, cz, 2.8, 1.5, 3);
      post(cx - qx * 3.2, cz + 3, laneYaw(qx), 'guard');
    },
    ammo(qx, qz, R) {
      const cx = R.cx, cz = R.cz, r = 4.2;
      target('ammo', 'Destroy the munitions', P.ammoPile(), cx, cz, 0.3, 13); trim(solid(cx, cz, 2.6, 1.3, 2.4), 2.3, 2.1);
      // camouflage net on poles
      const g = new THREE.PlaneGeometry(r * 2 + 2, r * 2 + 2, 6, 6), a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.cos(a.getX(i) * 0.9) * Math.cos(a.getY(i) * 0.9) * -0.35 + rnd() * 0.12);
      g.rotateX(-Math.PI / 2); g.computeVertexNormals(); const under = g.clone(); { const I = under.index.array, n = under.attributes.normal.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } for (let i = 0; i < n.length; i++) n[i] = -n[i]; } // (the same folds, seen from below)
      W.fmesh(f0, g, cx, 3.2, cz, P.paint(desert ? '#8c7a52' : '#4b5233')); W.fmesh(f0, under, cx, 3.18, cz, P.paint(desert ? '#a8946a' : '#7f8862')); // (daylight comes through it)
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(COL.woodDark, cx + i * r, -0.2, cz + j * r, 0.12, 3.5, 0.12, true);
      W.crate(p.x + cx + 2.8, p.z + cz - 2.6, 1.0, 2); W.crate(p.x + cx - 2.9, p.z + cz + 2.4, 1.1); chest(cx + qx * 2.8, cz + 2.6, laneYaw(qx)); bags(cx - qx * 4.8, cz, 4, Math.PI / 2);
      post(cx - qx * 6, cz + 2.5 * qz, laneYaw(qx), 'guard');
    },
    fuel(qx, qz, R) {
      const cx = R.cx, cz = R.cz;
      together([-3.2, 3.4].map((v) => target('fuel', 'Destroy the fuel tanks', P.fuelTank(), cx + qx * 1.5, cz + v, qx > 0 ? 0 : Math.PI, 15))); round(cx + qx * 1.5, cz - 3.2, 2.35, 4.6).surf = 'metal';
      round(cx + qx * 1.5, cz + 3.4, 2.35, 4.6).surf = 'metal';
      for (const e of [-1, 1]) bags(cx + qx * 1.5, cz + e * 7.2, 7, 0, 3);
      put(P.barrels(4, COL.red), cx - qx * 5, cz + 1); solid(cx - qx * 5, cz + 1, 1.3, 0.9, 1.3);
      post(cx - qx * 6, cz - 2, laneYaw(qx), 'guard');
    },
    containers(qx, qz, R) {
      const cols = ['#5f6f7c', '#7b4436', '#5d6446', '#8a7650', '#4c5b66'], cx = R.cx, cz = R.cz;
      const spots = [[-5, -5, 0], [-1.9, -5.4, 0], [1.2, -4.8, 0], [-1.9, -5.4, 2.6], [6.5, -4, 0], [6.5, 4.2, 0], [-5, 5.5, 0], [-1.8, 6, 0], [6.5, 4.2, 2.6]];
      spots.forEach(([x, z, y], i) => { put(P.container(cols[i % 5]), cx + x, cz + z, i % 2 ? Math.PI : 0, y); solid(cx + x, cz + z, 2.44, 2.6, 6.06, y); });
      W.crate(p.x + cx + 1.5, p.z + cz + 1.4, 1.2, 1); W.crate(p.x + cx + 2.8, p.z + cz + 1.6, 1.2, 2); chest(cx - 4.6, cz + 0.6, 0); loot(cx + 1, cz + 4.5);
      post(cx - qx * 8, cz + 1, laneYaw(qx), 'guard');
    },
    tents(qx, qz, R) {
      const cx = R.cx, cz = R.cz, n = R.sz > 22 ? 3 : 2;
      const back = qx * Math.max(1, Math.min(H - 5.1, LANE + 8.8) - Math.abs(cx)); // (their doors clear of the gate hut, on the small sites)
      for (let i = 0; i < n; i++) { const z = cz + (i - (n - 1) / 2) * 7; W.armyTent(p.x + cx + back, p.z + z, 1, 5, 7, paints[2], 'tent'); W.houses[W.houses.length - 1].poi = p; }
      put(P.campTable(), cx - qx * 4.6, cz + 2, Math.PI / 2); solid(cx - qx * 4.6, cz + 2, 1.8, 0.85, 1.9); loot(cx - qx * 4.2, cz - 2.2);
      put(P.generatorLight(), cx - qx * 4.5, cz - qz * (R.sz / 2 - 2)); lamp(cx - qx * 4.5, cz - qz * (R.sz / 2 - 2), 0, 5, 1.08); solid(cx - qx * 4.5, cz - qz * (R.sz / 2 - 2), 2.2, 1.3, 1.2);
      post(cx - qx * 6, cz, laneYaw(qx), 'guard');
    },
    mast(qx, qz, R) {
      const cx = R.cx, cz = R.cz;
      put(P.mast(26), cx + qx * 2, cz + qz * 2, 0.2); round(cx + qx * 2, cz + qz * 2, 0.9, 24);
      box(wallHex(desert), cx - qx * 2, -0.2, cz - qz * 2, 3, 2.6, 2.4); box(COL.greyDark, cx - qx * 2, 2.4, cz - qz * 2, 3.3, 0.15, 2.7, false); target('relay', 'Destroy the relay transmitter', P.dish(), cx - qx * 2, cz + qz * 3.4, qx * 0.5, 9); solid(cx - qx * 2, cz + qz * 3.4, 2.6, 1.5, 3); // the transmitter dish
      base.vehicles.push({ kind: 'jeep', x: p.x + qx * (LANE - 1.5), z: p.z + qz * (H * 0.5), yaw: qz > 0 ? Math.PI : 0 });
    },
  };
  // ---- sections that fit any space: a whole quarter, or half of one on the bigger sites ----
  // R: its centre (cx, cz), its size across (sx) and along (sz), and the quarter's signs (qx, qz).
  // u runs away from the lane down the middle (towards the outer wall), v away from the cross lane.
  const U = (R, u) => R.cx + R.qx * u, V = (R, v) => R.cz + R.qz * v;
  const grp = () => new THREE.Group();
  // a laptop rig on a desk inside a building, as an objective; the screens face back into the room
  const hackAt = (tx, tz, qx, label) => {
    put(P.console3(), tx, tz, laneYaw(-qx), 0.2); solid(tx, tz, 0.8, 1.1, 1.8);
    base.tasks.push({ kind: 'hack', label, pos: new THREE.Vector3(p.x + tx - qx * 0.7, y0, p.z + tz), reach: 2.4, done: false, screen: { x: p.x + tx, y: y0 + 0.2, z: p.z + tz, yaw: laneYaw(-qx) } });
  };
  // a steel-framed open shelter: posts, a tin roof sloping one way, purlins under it
  const shelter = (lx, lz, w, d, h, roofC = snow ? '#d7dde0' : '#5f6668') => {
    const g = grp();
    for (const a of [-1, 1]) for (const b of [-1, 1]) { P.box(g, COL.greyDark, 0.16, h + (a > 0 ? 0.3 : 0), 0.16, a * (w / 2 - 0.2), (h + (a > 0 ? 0.3 : 0)) / 2, b * (d / 2 - 0.2)); round(lx + a * (w / 2 - 0.2), lz + b * (d / 2 - 0.2), 0.12, h); }
    P.box(g, roofC, w + 0.8, 0.08, d + 0.8, 0, h + 0.2, 0, 0, 0, -0.06); W.shell(f0, [[new THREE.BoxGeometry(w + 0.8, 0.08, d + 0.8).rotateZ(-0.06), lx, h + 0.2, lz, 0]]);
    for (let i = -2; i <= 2; i++) P.box(g, '#4d5355', w + 0.6, 0.08, 0.08, 0, h + 0.1, i * d / 5, 0, 0, -0.06);
    put(g, lx, lz);
  };
  const crossBox = (g, x, y, z, s = 0.6) => { P.box(g, '#d8d6cf', s, s * 0.6, s * 0.8, x, y + s * 0.3, z); P.box(g, '#b52a24', s * 0.36, s * 0.1, s * 0.03, x, y + s * 0.32, z + s * 0.42); P.box(g, '#b52a24', s * 0.1, s * 0.36, s * 0.03, x, y + s * 0.32, z + s * 0.42); };
  const logs = (lx, lz, len, n, yaw) => { // a pile of felled trunks, the bottom row wider
    const g = grp(); let k = 0;
    for (let row = 0; row < 3 && k < n; row++) for (let i = 0; i < 4 - row && k < n; i++, k++) { const r = 0.27 + rnd() * 0.07, m = trunk(r, len + (rnd() + rnd() + rnd()) * 0.2, k + 11 + Math.abs(Math.round(lz * 7)), W.mats.bark); m.position.set((i - (3 - row) / 2) * 0.6, 0.3 + row * 0.5, 0); g.add(m); }
    put(g, lx, lz, yaw); const t = odd(yaw); solid(lx, lz, t ? len : 2.6, 1.5, t ? 2.6 : len);
  };
  Object.assign(MOD, {
    // The detention cage in a sandbagged yard, a guard's table and a lamp on it all night.
    prison(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, yaw = qx > 0 ? Math.PI / 2 : -Math.PI / 2, cu = Math.min(1.2, hu - 2.4);
      cell(U(R, cu), V(R, 0), yaw);
      bags(U(R, cu + 2.4), V(R, 0), Math.min(6.5, R.sz - 1), Math.PI / 2, 3); // behind the block wall
      if (hv > 3.4) for (const s of [-1, 1]) bags(U(R, cu + 0.3), V(R, s * (hv - 0.45)), 3.6, 0, 3);
      if (hu > 4.5) { const tx = U(R, -hu + 1.4), tz = V(R, hv - 1.4); put(P.campTable(), tx, tz, Math.PI / 2); solid(tx, tz, 1.8, 0.85, 1.9); post(U(R, -hu + 1.2), V(R, -Math.min(hv - 1, 2.8)), laneYaw(-qx), 'guard'); }
      { const x = U(R, hu - 0.7), z = V(R, -hv + 0.7), a = laneYaw(qx); put(P.floodlight(5), x, z, a); round(x, z, 0.3, 5); lamp(x, z, a, 5); }
      const g = grp(); for (let i = 0; i < 6; i++) P.box(g, '#2f6db0', 0.09, 0.3, 0.09, (i % 3) * 0.11, 0.15, (i / 3 | 0) * 0.11); put(g, U(R, cu + 1.9), V(R, hv - 0.9)); // a crate of water bottles
    },
    // A vehicle search bay on the way in: a canopy over the inspection lane with a car stopped under it,
    // and the checkpoint office where every vehicle is logged.
    booth(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, d = Math.min(5.6, R.sx - 7.4), w = Math.min(7.5, R.sz - 3);
      const ox = U(R, hu - d / 2 - 0.4), oz = V(R, -hv + w / 2 + 0.6);
      house(ox, oz, laneRot(qx), w, d, { H: 2.8, door: 1.8, use: 'office', chest: true });
      hackAt(ox + qx * (d / 2 - 0.95), oz + qz * (w / 4 - 0.4), qx, 'Download the checkpoint log');
      const su = -hu + 2.9; shelter(U(R, su), V(R, 0.5), 5.2, Math.min(9, R.sz - 1.5), 4.2);
      parked(P.jeep('#6f7275', '#4f5254'), P.JEEP, U(R, su), V(R, 0.8), 0); // a car pulled over and being searched
      for (const t of [-1, 1]) { const g = grp(); P.cyl(g, '#d2561e', 0.03, 0.16, 0.6, 0, 0.3, 0); P.box(g, COL.white, 0.2, 0.06, 0.2, 0, 0.36, 0); put(g, U(R, su + t * 2), V(R, -hv + 1.3)); }
      { const g = grp(); P.box(g, COL.greyDark, 0.07, 2.2, 0.07, 0, 1.1, 0); P.cyl(g, '#b8231d', 0.36, 0.36, 0.03, 0, 2.2, 0.04, Math.PI / 2, 0, 0, 8); put(g, U(R, su - 2.9), V(R, -hv + 1)); }
      { const tx = U(R, su + 0.2), tz = V(R, hv - 1.6); put(P.campTable(), tx, tz); solid(tx, tz, 1.9, 0.85, 1.8); const g = grp(); for (let i = 0; i < 4; i++) P.box(g, ['#3b3f45', '#6a4b33', '#2d4a2a', '#555'][i], 0.4, 0.25, 0.3, (i - 1.5) * 0.42, 0.98, 0); put(g, tx, tz); } // whatever was taken off the last car
      post(U(R, su - 1.2), V(R, -1.6), laneYaw(qx), 'guard');
    },
    // A low concrete bunker, half-dug in, sandbags round its roof and a blast wall across its door.
    bunker(qx, qz, R) {
      const hu = R.sx / 2, w = Math.min(10, R.sz - 2), d = Math.min(6.5, R.sx - 6), bu = hu - d / 2 - 0.6, bx = U(R, bu), bz = V(R, 0);
      const f = house(bx, bz, laneRot(qx), w, d, { H: 2.6, door: 1.4, wall: P.paint(desert ? '#a99a80' : snow ? '#9aa0a2' : '#85857e'), parapet: false, use: rnd() < 0.5 ? 'barracks' : 'storage', chest: true });
      const top = f.y - y0 + 0.2 + 2.6 + 0.52;
      { const g = P.sandbags(w, 2); put(g, bx + qx * (d / 2 - 0.3), bz, Math.PI / 2, top); const h = P.sandbags(w, 2); put(h, bx - qx * (d / 2 - 0.3), bz, Math.PI / 2, top); }
      for (const s of [-1, 1]) put(P.sandbags(d - 1, 2), bx, bz + s * (w / 2 - 0.3), 0, top);
      for (const s of [-1, 1]) for (const k of [-0.25, 0.25]) box('#1a1b1a', bx + qx * k * d, 1.6, bz + s * (w / 2 + 0.02), 0.9, 0.16, 0.06, false); // firing slits
      const wx = U(R, bu - d / 2 - 2.2); for (const s of [-1.05, 1.05]) { box('#8f8d86', wx, -0.3, bz + s, 0.4, 3.2, 1.9); box('#85837c', wx, -0.3, bz + s, 1.0, 0.8, 1.94, false); }
      const mx = U(R, -hu + 1.8), mz = V(R, R.sz / 2 - 2); // a sandbagged fighting position at the corner
      for (const [a, b, l, y] of [[0, -1.2, 3, 0], [-1.2, 0, 2.2, 1], [1.2, 0, 2.2, 1]]) bags(mx + qx * a, mz + qz * b, l, y ? Math.PI / 2 : 0, 3);
      post(mx, mz + qz * 0.2, laneYaw(qx), 'guard');
    },
    // The equipment shelter that runs the masts: radios and racks inside, cable trays out to the masts.
    comms(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, w = Math.min(8, R.sz - 3), d = 5, su = -hu + d / 2 + 1.2, sx = U(R, su), sz = V(R, -hv + w / 2 + 0.8);
      house(sx, sz, laneRot(qx), w, d, { H: 2.9, door: 1.6, use: 'office', wall: P.paint(snow ? '#c9cfd2' : '#a8aca4') });
      hackAt(sx + qx * (d / 2 - 0.95), sz + qz * 1.1, qx, 'Copy the radio keys');
      const masts = [[hu - 1.6, hv - 1.6, 15], [hu - 1.6, -hv + 1.6, 11]];
      for (const [u, v, h] of masts) { put(P.mast(h), U(R, u), V(R, v), rnd()); round(U(R, u), V(R, v), 0.8, h); }
      put(P.dish(), U(R, hu - 2.2), V(R, 0.3), qx > 0 ? 0.8 : -0.8); solid(U(R, hu - 2.2), V(R, 0.3), 2.6, 1.5, 2.6);
      const ty = 2.5; for (const [u, v] of masts) { const ax = sx + qx * d / 2, l = Math.abs(U(R, u) - ax); box('#5c6062', (ax + U(R, u)) / 2, ty, V(R, v), l, 0.08, 0.35, false); } // cable trays
      put(P.generator(), sx, sz + qz * (w / 2 + 1.3)); solid(sx, sz + qz * (w / 2 + 1.3), 2.2, 1.3, 1.2);
      post(U(R, 0.5), V(R, hv - 2.5), laneYaw(qx), 'guard');
    },
    // The mess hall: long tables inside; outside, a covered smoking area, bins and a water bowser.
    mess(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, w = Math.min(14, R.sz - 2), d = Math.min(7.5, R.sx - 7), mu = hu - d / 2 - 0.6, mx = U(R, mu), mz = V(R, 0);
      const f = house(mx, mz, laneRot(qx), w, d, { H: 3.2, door: 2, use: 'mess' });
      box(COL.steel, mx + qx * 1.2, f.y - y0 + 3.9, mz + qz * w / 3, 0.35, 1.6, 0.35, false); // the kitchen flue
      const pu = -hu + 2.4, px = U(R, pu), pz = V(R, -hv + 3.2); shelter(px, pz, 4, 5, 2.7, desert ? '#a08a62' : '#59613f');
      for (const k of [-1, 1]) { put(P.campTable(), px, pz + k * 1.1); solid(px, pz + k * 1.1, 1.9, 0.85, 1.8); }
      { const g = grp(); for (const s of [-1, 1]) P.cyl(g, '#3f5a3a', 0.32, 0.3, 0.95, s * 0.75, 0.48, 0); put(g, U(R, pu), V(R, hv - 0.8)); for (const s of [-1, 1]) round(U(R, pu) + s * 0.75, V(R, hv - 0.8), 0.33, 0.96); }
      { const g = grp(), bx = U(R, -hu + 1.6), bz = V(R, hv - 3.2); P.cyl(g, '#4f5a3c', 0.65, 0.65, 2.6, 0, 1.15, 0, Math.PI / 2, 0, 0, 12); P.box(g, COL.greyDark, 1.1, 0.12, 3, 0, 0.45, 0); for (const s of [-1, 1]) P.cyl(g, COL.tire, 0.32, 0.32, 0.2, s * 0.6, 0.32, 0.5, 0, 0, Math.PI / 2); P.box(g, COL.greyDark, 0.06, 0.06, 1, 0, 0.45, -1.9); put(g, bx, bz, 0); solid(bx, bz, 1.4, 1.8, 3.2); }
      post(U(R, pu + 0.4), V(R, -hv + 1), laneYaw(qx), 'guard');
    },
    // The aid station: two tents marked with red crosses, stretchers, supplies, its own generator.
    clinic(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, n = R.sz > 13 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const tz = V(R, n > 1 ? (i ? 1 : -1) * Math.min(3.3, hv - 2.6) : 0), tx = U(R, hu - 3);
        W.armyTent(p.x + tx, p.z + tz, 1, 5, 6, '#c9c4b2', 'aid'); W.houses[W.houses.length - 1].poi = p;
        // (off the tent's end by 6 cm, the red 3 cm proud of the white: the end panel and the door stand at
        // exactly 3 m, and anything inside or level with them flickers against them)
        const g = grp(); P.box(g, COL.white, 1.0, 1.0, 0.02, 0, 0, 0); P.box(g, '#b52a24', 0.74, 0.23, 0.03, 0, 0, 0.03); P.box(g, '#b52a24', 0.23, 0.74, 0.03, 0, 0, 0.03); // (beside the doorway)
        put(g, tx - qx * 3.06, tz + 1.7, qx > 0 ? -Math.PI / 2 : Math.PI / 2, 1.5);
      }
      const g = grp(); for (const z of [-1, 1]) { P.box(g, '#3e4a3a', 0.6, 0.06, 2, 0, 0.5, z * 0.9); for (const a of [-1, 1]) for (const b of [-1, 1]) P.box(g, COL.greyDark, 0.04, 0.5, 0.04, a * 0.26, 0.25, z * 0.9 + b * 0.9); }
      crossBox(g, 1.4, 0, -1); crossBox(g, 1.4, 0.36, -1, 0.5); crossBox(g, 1.5, 0, 0.3);
      put(g, U(R, -hu + 2.5), V(R, 0)); solid(U(R, -hu + 2.5), V(R, 0), 1.2, 0.6, 3.8);
      put(P.generatorLight(), U(R, -hu + 1.8), V(R, hv - 1.4)); lamp(U(R, -hu + 1.8), V(R, hv - 1.4), 0, 5, 1.08); solid(U(R, -hu + 1.8), V(R, hv - 1.4), 2.2, 1.3, 1.2);
    },
    // The vehicle workshop: a tin shed with a wide door; outside, a jeep under a chain-hoist gantry with
    // its engine out on a stand, tyres and drums of oil.
    workshop(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, w = Math.min(12, R.sz - 2), d = Math.min(8, R.sx - 8), wu = hu - d / 2 - 0.5;
      house(U(R, wu), V(R, 0), laneRot(qx), w, d, { H: 4.4, door: 4, wall: P.paint('#7b8286'), parapet: false, use: 'workshop', chest: true });
      const gu = -hu + 3, gx = U(R, gu), gz = V(R, 0.5);
      parked(P.jeep(...paints), P.JEEP, gx, gz, 0);
      const g = grp(); for (const s of [-1, 1]) { P.box(g, COL.yellow, 0.14, 3.9, 0.14, -1.6, 1.9, s * 1.2, 0, 0, 0.2); P.box(g, COL.yellow, 0.14, 3.9, 0.14, 1.6, 1.9, s * 1.2, 0, 0, -0.2); }
      P.box(g, COL.yellow, 0.2, 0.2, 3.2, 0, 3.75, 0); P.box(g, '#2b2b2b', 0.03, 1.2, 0.03, 0, 3.1, 0); P.box(g, '#3a3a3a', 0.25, 0.3, 0.2, 0, 2.4, 0);
      put(g, gx, gz, Math.PI / 2);
      { const e = grp(); P.box(e, '#3d3f40', 0.7, 0.6, 0.9, 0, 1.05, 0); P.box(e, '#555', 0.5, 0.25, 0.7, 0, 1.45, 0); P.box(e, COL.red, 0.08, 0.75, 0.08, 0, 0.375, 0); P.box(e, COL.red, 0.9, 0.06, 0.08, 0, 0.03, 0); put(e, U(R, gu + 2.6), V(R, -hv + 1.6)); solid(U(R, gu + 2.6), V(R, -hv + 1.6), 0.9, 1.6, 0.9); }
      put(P.barrels(4, COL.rust), U(R, -hu + 1.2), V(R, -hv + 1.3)); solid(U(R, -hu + 1.2), V(R, -hv + 1.3), 1.3, 0.9, 1.3);
      { const t = grp(); for (let k = 0; k < 4; k++) tyreAt(t, 0, 0.15 + k * 0.3, 0); put(t, U(R, -hu + 1.2), V(R, hv - 1.2)); round(U(R, -hu + 1.2), V(R, hv - 1.2), 0.5, 1.2); }
      post(U(R, gu + 1.8), V(R, hv - 1.5), laneYaw(qx), 'guard');
    },
    // A firing range: an earth backstop, a row of targets in front of it, a sandbagged firing line.
    range(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, len = R.sz - 1.5;
      { const g = grp(); P.box(g, desert ? '#a88f62' : snow ? '#d9dee0' : '#6d5f45', 2.8, 2.4, len, 0, 0.9, 0, 0, 0, qx * 0.25); put(g, U(R, hu - 1.3), V(R, 0)); solid(U(R, hu - 1.3), V(R, 0), 2.6, 2.2, len); }
      const n = Math.max(2, Math.floor(len / 2.6));
      for (let i = 0; i < n; i++) { const g = grp(), v = (i - (n - 1) / 2) * (len / n); P.box(g, COL.woodDark, 0.08, 1.6, 0.08, 0, 0.8, -0.35); P.box(g, COL.woodDark, 0.08, 1.6, 0.08, 0, 0.8, 0.35); P.box(g, '#e8e3d2', 0.03, 0.95, 0.65, 0, 1.45, 0); P.box(g, '#222', 0.035, 0.42, 0.28, 0, 1.55, 0); P.box(g, '#b52a24', 0.04, 0.08, 0.08, 0, 1.6, 0); put(g, U(R, hu - 4), V(R, v), rnd() * 0.15); }
      bags(U(R, -hu + 2.2), V(R, 0), len - 1, Math.PI / 2, 2);
      shelter(U(R, -hu + 1.2), V(R, 0), 2.2, Math.min(8, len - 1), 2.6);
      { const g = grp(); P.box(g, COL.steel, 0.06, 5, 0.06, 0, 2.5, 0); P.box(g, '#c0281f', 0.02, 0.6, 0.9, 0, 4.6, 0.45); put(g, U(R, hu - 0.4), V(R, hv - 0.5)); }
      post(U(R, -hu + 1.2), V(R, hv - 1.2), laneYaw(-qx), 'guard');
    },
    // A water tower to climb: a tank on four legs (watertower.js), a gallery round it with a man on watch.
    water(qx, qz, R) {
      const hu = R.sx / 2, tx = U(R, Math.min(1, hu - 3)), tz = V(R, 0), Ht = 8;
      put(waterTower({ shell: snow ? '#aab4b8' : desert ? '#b5a380' : '#7f8b7c', roof: snow ? '#dfe5e8' : desert ? '#a08f6d' : '#667064', seed: Math.abs(p.ox * 7 + p.oz * 13) | 1 }), tx, tz);
      const K = TOWER, drum = (x, z, r, a, b) => block({ type: 'cyl', kind: 'static', x: p.x + x, z: p.z + z, r, minY: y0 + a, maxY: y0 + b });
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (let y = -0.3; y < Ht - 0.4; y += 1.9) { const q = K.foot + (K.head - K.foot) * (y + 0.95) / Ht; drum(tx + a * q, tz + b * q, 0.28, y, Math.min(y + 1.9, Ht)); } // the leaning legs, which end under the gallery
      for (const [w, d] of [[5.3, 2.2], [2.2, 5.3], [4.2, 4.2]]) solid(tx, tz, w, 0.2, d, Ht); // the gallery, near enough round
      drum(tx, tz, K.tank, Ht + 0.2, Ht + 4); drum(tx, tz, 0.2, -0.3, Ht); drum(tx + 1.06, tz, 0.3, -0.3, 0.85);
      const lz = tz + K.ladder; // ladder on the +z face, up to the deck
      W.ladders.push({ x: p.x + tx, z: p.z + lz, nx: 0, nz: 1, rung0: y0 + 0.38, top: y0 + Ht + 0.2, r: 0.8, minY: y0 - 0.5, maxY: y0 + Ht + 0.5 });
      post(tx - qx * 1.5, tz - 1.5, laneYaw(qx), 'sniper', Ht + 0.2);
      { const hx = U(R, -R.sx / 2 + 1.8), hz = V(R, -R.sz / 2 + 1.8); box(wallHex(desert), hx, -0.2, hz, 2.2, 2.3, 2.2); box(COL.greyDark, hx, 2.1, hz, 2.5, 0.12, 2.5, false); } // the pump hut
    },
    // A generator farm: three sets on a slab, a fuel bladder, cables in trays, a blast wall of sandbags.
    gens(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2;
      box(COL.concreteDark, R.cx, -0.25, R.cz, R.sx - 1.5, 0.32, R.sz - 1.5, false);
      const n = Math.max(1, Math.min(3, Math.floor((R.sz - 2) / 2.6)));
      for (let i = 0; i < n; i++) { const z = V(R, (i - (n - 1) / 2) * 2.6); put(P.generator(), U(R, 0), z, Math.PI / 2); solid(U(R, 0), z, 1.2, 1.3, 2.2); box('#222', U(R, -0.9), 0.05, z, 1.8, 0.06, 0.12, false); }
      { const g = grp(); P.cyl(g, '#2a2d28', 1.3, 1.4, 0.7, 0, 0.35, 0, 0, 0, 0, 14); P.cyl(g, '#33362f', 1.0, 1.3, 0.25, 0, 0.8, 0, 0, 0, 0, 14); put(g, U(R, hu - 2), V(R, 0)); round(U(R, hu - 2), V(R, 0), 1.35, 0.9); }
      bags(U(R, -hu + 1.2), V(R, 0), Math.min(6, R.sz - 2), Math.PI / 2, 3);
      put(P.floodlight(6), U(R, hu - 0.8), V(R, hv - 0.8), qx > 0 ? Math.PI / 2 : -Math.PI / 2); round(U(R, hu - 0.8), V(R, hv - 0.8), 0.3, 6); lamp(U(R, hu - 0.8), V(R, hv - 0.8), qx > 0 ? Math.PI / 2 : -Math.PI / 2, 6);
    },
    // Timberline is a logging yard: an open saw shed, trunks piled to dry and sawn planks in stacks.
    sawmill(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, sd = Math.min(10, R.sz - 3);
      shelter(U(R, hu - 3.2), V(R, 0), 5.5, sd, 4.2, '#6a5d48');
      { const g = grp(); P.box(g, '#5a4a38', 1.2, 0.85, sd - 2, 0, 0.42, 0); P.cyl(g, '#9aa3a6', 0.55, 0.55, 0.03, 0, 0.95, 0, Math.PI / 2, 0, 0, 16); P.cyl(g, '#6b4a32', 0.28, 0.28, sd - 3, 0, 1.15, 0, Math.PI / 2, 0, 0, 8); put(g, U(R, hu - 3.2), V(R, 0)); solid(U(R, hu - 3.2), V(R, 0), 1.2, 0.9, sd - 2); }
      logs(U(R, -hu + 2), V(R, -hv / 2), Math.min(6, hv - 0.5), 9, 0);
      logs(U(R, -hu + 2), V(R, hv / 2), Math.min(6, hv - 0.5), 7, 0);
      for (const v of [-1, 1]) { const g = grp(); for (let k = 0; k < 6; k++) P.box(g, k % 2 ? '#c4a173' : '#b8956a', 1.2, 0.14, 3.6, 0, 0.1 + k * 0.17, 0); for (const z of [-1.4, 0, 1.4]) P.box(g, '#4d3d2c', 1.3, 0.06, 0.08, 0, 1.15, z); put(g, U(R, 0.5), V(R, v * Math.min(3.5, hv - 2))); solid(U(R, 0.5), V(R, v * Math.min(3.5, hv - 2)), 1.3, 1.2, 3.6); }
      post(U(R, 0), V(R, 0), laneYaw(qx), 'guard');
    },
    // Pumps for the fuel tanks: a pump house, overhead pipes on a rack, valves and a tanker waiting.
    pumps(qx, qz, R) {
      const hu = R.sx / 2, hv = R.sz / 2, w = Math.min(7, R.sz - 6), d = 5, pu = hu - d / 2 - 0.5;
      house(U(R, pu), V(R, -hv + w / 2 + 0.8), laneRot(qx), w, d, { H: 3.4, door: 2, wall: P.paint('#7a8076'), parapet: false, use: 'workshop' });
      const rz0 = -hv + w + 2, rz1 = hv - 1; // the pipe rack, from the pump house out along the quarter
      for (let v = rz0; v <= rz1 + 0.01; v += Math.max(2.5, (rz1 - rz0) / 3)) { box(COL.greyDark, U(R, pu - 1.4), -0.2, V(R, v), 0.16, 2.8, 0.16); box(COL.greyDark, U(R, pu + 1.4), -0.2, V(R, v), 0.16, 2.8, 0.16, false); box(COL.greyDark, U(R, pu), 2.4, V(R, v), 3, 0.14, 0.16, false); }
      { const g = grp(), l = rz1 + hv - 0.8; for (const [o, c, r] of [[-0.9, '#8a7a3a', 0.18], [-0.3, '#606a6e', 0.13], [0.4, '#8a3a2a', 0.2], [1.0, '#606a6e', 0.11]]) P.cyl(g, c, r, r, l + 0.08, o, 2.75, 0, Math.PI / 2, 0, 0, 8); put(g, U(R, pu), V(R, (rz1 - hv + 0.8) / 2)); }
      for (const v of [rz0 + 0.8, rz1 - 0.6]) { const g = grp(); P.cyl(g, '#606a6e', 0.16, 0.16, 1.1, 0, 0.55, 0, 0, 0, 0, 8); P.cyl(g, '#b8231d', 0.25, 0.25, 0.04, 0, 1.2, 0, 0, 0, 0, 10); put(g, U(R, pu - 0.9), V(R, v)); }
      parked(P.truck('#8a8f92', '#5b6064', '#9aa0a3'), P.TRUCK, U(R, -hu + 2.2), V(R, 0), 0);
      post(U(R, -hu + 4.4), V(R, hv - 2), laneYaw(qx), 'guard');
    },
  });
  // a quarter holds one module, or two (a list) side by side along it, the first nearer the cross lane
  const rectOf = (qx, qz, j, n) => ({ qx, qz, cx: qx * C, cz: qz * (LANE + S * (j + 0.5) / n), sx: S, sz: S / n - (n > 1 ? 0.5 : 0) });
  // Each section stands on its own ground (gravel, concrete, packed earth...), and the ones that hold
  // something worth guarding are fenced on three sides, open to the lane.
  const GROUND = { prison: 'gravel', ammo: 'gravel', clinic: 'gravel', containers: 'gravel', booth: 'asphalt', workshop: 'oil', motor: 'oil', pumps: 'oil', fuel: 'concrete', mess: 'paving', comms: 'concrete', water: 'earth', range: 'earth', sawmill: 'sawdust', gun: 'gravel', bunker: 'earth', barracks: 'paving', hq: 'paving', tents: 'earth' };
  const TONE = {
    gravel: desert ? '#a8977a' : snow ? '#c3c8c9' : '#8a867c', asphalt: '#3f4144', oil: snow ? '#8e9396' : '#5d5c57', concrete: snow ? '#b7bdbf' : desert ? '#b0a283' : '#86847c',
    paving: snow ? '#a7adb0' : desert ? '#a69676' : '#7b7a74', earth: desert ? '#a08458' : snow ? '#d4d9db' : '#6e5e45', sawdust: '#a48a62',
  };
  const FENCED = { prison: 1, ammo: 1, gens: 1, fuel: 1, pumps: 1, containers: 1 };
  const inner = [];
  const fenceLine = (x0, z0, x1, z1) => { // chain-link between posts, merged into one mesh with the rest
    const len = Math.hypot(x1 - x0, z1 - z0), along = Math.abs(x1 - x0) > Math.abs(z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const g = new THREE.PlaneGeometry(len, 2.0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 3.2, uv.getY(i) * 6.2);
    if (!along) g.rotateY(Math.PI / 2); g.translate(p.x + mx, y0 + 1.0, p.z + mz); inner.push(g);
    for (let t = 0, n = Math.max(1, Math.round(len / 3)); t <= n; t++) box(COL.greyDark, x0 + (x1 - x0) * t / n, -0.3, z0 + (z1 - z0) * t / n, 0.08, 2.45, 0.08, false);
    box(COL.greyDark, mx, 2.05, mz, along ? len : 0.05, 0.05, along ? 0.05 : len, false);
    solid(mx, mz, along ? len : 0.12, 2.0, along ? 0.12 : len, 0, 'fence');
  };
  def.mods.forEach((m, i) => {
    if (!m) return;
    const [qx, qz] = quads[i], list = Array.isArray(m) ? m : [m];
    list.forEach((k, j) => {
      const R = rectOf(qx, qz, j, list.length), gr = GROUND[k];
      if (gr) box(TONE[gr], R.cx, -0.28, R.cz, R.sx - 0.8, 0.31, R.sz - 0.8, false);
      if (FENCED[k]) {
        const hu = R.sx / 2 - 0.25, hv = R.sz / 2 - 0.15;
        fenceLine(R.cx + qx * hu, R.cz - hv, R.cx + qx * hu, R.cz + hv);
        for (const s of [-1, 1]) fenceLine(R.cx - qx * (hu - 3), R.cz + s * hv, R.cx + qx * hu, R.cz + s * hv); // the last 3 m by the lane left open
      }
      MOD[k](qx, qz, R);
    });
  });
  if (def.port) buildPort({ W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, parked, paints, fenceLine, y0, f0, rnd });
  if (def.air) buildAirbase({ W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, parked, paints, target, y0, f0, rnd, snow });
  if (def.sea && !def.lab && !def.ship) buildRigs({ W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, y0, f0 });
  if (def.mine) buildQuarry({ W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, parked, paints, target, y0, f0 });
  if (def.ruins) buildCity({ W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, parked, paints, y0, f0 });
  const deep = def.deep ? buildBunker({ W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, target, together, y0, f0 }) : def.lab ? buildLab({ W, p, base, put, lamp, loot, chest, y0 }) : def.ship ? buildWarship({ W, p, base, lamp, y0 }) : [];
  for (const f of huts) f(); // the gate huts last, and only where nothing else has been put
  if (inner.length) { const m = new THREE.Mesh(mergeGeometries(inner), chainlink()); m.geometry.userData.cut = pieces(inner); W.scene.add(m); W.cull(m, p.x, p.z, H * 1.4); }

  // ---- corner towers and lights ----
  const corners = [[1, -1], [-1, 1], [-1, -1], [1, 1]];
  if (!def.port && !def.sea && !def.ruins) corners.forEach(([cx, cz], i) => {
    let lx = cx * (H - 4), lz = cz * (H - 4.6);
    if (i < def.towers) {
      // In the corner if it is free: otherwise the nearest place along either wall, and not with a leg in somebody's room.
      // (Whatever is low may stand under it, so long as neither a leg nor the ladder comes down in it.)
      const feet = [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, 2.9]], hits = (c, x, z, r) => (c.type === 'cyl' ? Math.hypot(c.x - x, c.z - z) < c.r + r : c.maxX > x - r && c.minX < x + r && c.maxZ > z - r && c.minZ < z + r);
      const free = (x, z) => { x += p.x; z += p.z; for (const c of W.physics.query(x - 3, z - 3, x + 3, z + 4)) if (c.alive && c.kind !== 'fence' && c.maxY > y0 + 0.5 && (c.maxY > y0 + 5 ? hits(c, x, z, 2.5) : feet.some(([a, b]) => hits(c, x + a, z + b, 0.25)))) return false; return !W.houses.some((h) => h.maxX > x - 2.4 && h.minX < x + 2.4 && h.maxZ > z - 2.4 && h.minZ < z + 3.4); };
      seek: if (!free(lx, lz)) for (let d = 0.5; d < H - 7 - LANE; d += 0.5) for (const [x, z] of [[lx, lz + cz * Math.min(d, 1.2)], [lx - cx * d, lz], [lx, lz - cz * d], [lx - cx * d, lz - cz * 1.5], [lx - cx * 1.5, lz - cz * d], [lx - cx * d, lz - cz * 3], [lx - cx * 3, lz - cz * d]]) if (free(x, z)) { lx = x; lz = z; break seek; }
      W.tower(p.x + lx, p.z + lz, { H: 5.6, metal: true });
      post(lx, lz, Math.atan2(-cx, -cz), 'sniper', 5.95);
    } else { put(P.floodlight(7), cx * (H - 2.5), cz * (H - 2.5), Math.atan2(cx, cz)); round(cx * (H - 2.5), cz * (H - 2.5), 0.3, 7); lamp(cx * (H - 2.5), cz * (H - 2.5), Math.atan2(cx, cz), 7); }
  });
  // two parked trucks by the lanes and some clutter
  for (const [x, z, y] of [[-LANE + 1.5, H * 0.72, 0], [LANE - 1.5, -H * 0.7, Math.PI]]) if (rnd() < 0.7 && H > 28 && !def.port && !def.air && !def.sea && !def.mine && !def.ruins) parked(P.truck(...paints), P.TRUCK, x, z, y);
  if (!def.port && !def.air && !def.sea && !def.deep && !def.mine && !def.ruins) { bags(0, LANE + 0.5, 3.5, 0, 4); bags(0, -LANE - 0.5, 3.5, 0, 4); }
  if (p.kind === 'airfield') for (let i = -4; i <= 4; i++) if (i) { box(COL.white, 0, 0.02, i * 9, 0.4, 0.03, 4, false); box(COL.white, i * 9, 0.02, 0, 4, 0.03, 0.4, false); }

  // ---- detention cell: a barred cage on a slab, with prisoners inside ----
  if (def.tasks.includes('rescue') && !base.cell) {
    let s2 = Math.abs(p.ox * 13 + p.oz * 7) | 1; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647; // its own numbers, so the rest stays put
    for (let i = 0; i < 300; i++) {
      const x = (r2() * 2 - 1) * (H - 7), z = (r2() * 2 - 1) * (H - 7);
      if (Math.min(Math.abs(x), Math.abs(z)) < LANE + 3.2) continue;
      let ok = true;
      for (const [a, b] of [[0, 0], [2.2, 1.8], [-2.2, 1.8], [2.2, -1.8], [-2.2, -1.8], [0, -3]]) if (W.physics.blockedAt(p.x + x + a, p.z + z + b, y0, 0.9) || W.inFootprint(p.x + x + a, p.z + z + b, 0.6)) ok = false;
      if (!ok || base.posts.some((q) => Math.hypot(q.x - p.x - x, q.z - p.z - z) < 3.5)) continue;
      // door towards the nearer lane
      const yaw = Math.abs(x) < Math.abs(z) ? (x > 0 ? Math.PI / 2 : -Math.PI / 2) : (z > 0 ? 0 : Math.PI);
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
    (x, z) => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - (i === 2); k++) tyreAt(g, (i % 2) * 1.02, 0.14 + k * 0.28, (i >> 1) * 1.0); put(g, x, z); (W.stacks ||= []).push([solid(x + 0.4, z + 0.3, 2, 0.85, 2), p.x + x, p.z + z]); }, // (three stacks in an L: world.js gives each a box of its own once everything has its place)
    (x, z) => { const t = rnd() < 0.5, big = rnd() < 0.5, c = parked(big ? P.truck(...paints) : P.jeep(...paints), P.TRUCK, x, z, t ? Math.PI / 2 : 0); if (!big) trim(c, t ? P.JEEP.l : P.JEEP.w, t ? P.JEEP.w : P.JEEP.l, P.JEEP.h); },
    (x, z) => { put(P.campTable(), x, z); solid(x, z, 1.9, 0.85, 1.8); },
  ];
  // ---- the power plant: one per base, near the wall and out of the lanes; it feeds every light the base has ----
  {
    let best = null;
    for (let i = 0; i < 1600 && !best && !def.air && !def.sea && !def.mine && !def.ruins; i++) {
      const late = i > 600; // no room along the wall: anywhere in the yard, closer to the lanes
      const s = rnd() < 0.5 ? 1 : -1, along = (rnd() * 2 - 1) * (H - 6), inset = late ? 4 + rnd() * (H - 8) : H - 4.2 - rnd() * 4, alongX = rnd() < 0.5;
      const x = alongX ? along : s * inset, z = alongX ? s * inset : along, yaw = alongX ? 0 : Math.PI / 2;
      if (def.port && x > 6) continue; // (in the yard)
      if (Math.min(Math.abs(x), Math.abs(z)) < LANE + (late ? 2 : 3.5)) continue;
      let ok = true;
      for (const [a, b] of [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6], [1.6, 1.6], [-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6]]) if (W.physics.blockedAt(p.x + x + a, p.z + z + b, y0, 1.2) || W.inFootprint(p.x + x + a, p.z + z + b, 1)) { ok = false; break; }
      if (ok && base.posts.some((q) => Math.hypot(q.x - p.x - x, q.z - p.z - z) < 4)) ok = false;
      if (ok) best = { x, z, yaw };
    }
    if (best) { put(P.powerGen(), best.x, best.z, best.yaw); const ax = best.yaw === 0; solid(best.x, best.z, ax ? 3.6 : 1.7, 2.05, ax ? 1.7 : 3.6); }
  }
  const wantN = def.air || def.sea || def.mine || def.ruins ? 0 : Math.round((H / 36) ** 2 * 20);
  for (let n = 0, i = 0; n < wantN && i < 400; i++) {
    const x = (rnd() * 2 - 1) * (H - 5), z = (rnd() * 2 - 1) * (H - 5), j = rnd() * junk.length | 0, big = j === 4 || j === 7; if (def.port && x > 6) continue;
    if (Math.min(Math.abs(x), Math.abs(z)) < LANE + (big ? 3.8 : 1.6)) continue;
    let ok = true;
    for (const [a, b] of big ? [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]] : [[0, 0]]) if (W.physics.blockedAt(p.x + x + a, p.z + z + b, y0, 2.5) || W.inFootprint(p.x + x + a, p.z + z + b, 1.4)) ok = false;
    if (base.posts.some((q) => Math.hypot(q.x - p.x - x, q.z - p.z - z) < 2.5) || !ok) continue;
    junk[j](x, z); n++;
  }

  W.physics.trueShapes(blocks, W._drawn); W._drawn = null; ready(W.scene);

  // ---- patrols ----
  W.houses.push(...deep); if (def.deep) W._floor = null; // (its rooms: only now, or nothing would have been put over them)
  const k = H - 2.6, o = H + 7, wpt = (a) => a.map(([x, z]) => ({ x: p.x + x, z: p.z + z }));
  if (!def.port && !def.air && !def.sea && !def.deep && !def.mine && !def.ruins) base.loops.push(wpt([[k, -LANE - 1], [LANE - 1, -LANE + 1], [LANE - 1, -k], [-LANE + 1, -k], [-LANE + 1, -LANE + 1], [-k, -LANE + 1], [-k, LANE - 1], [-LANE + 1, LANE - 1], [-LANE + 1, k], [LANE - 1, k], [LANE - 1, LANE - 1], [k, LANE - 1]]));
  if (!def.port && !def.air && !def.sea && !def.deep && !def.mine && !def.ruins) base.loops.push(wpt([[o, 0], [o, o], [0, o], [-o, o], [-o, 0], [-o, -o], [0, -o], [o, -o]]));
  base.tasks = base.tasks.filter((t) => def.tasks.includes(t.kind)).sort((a, b) => def.tasks.indexOf(a.kind) - def.tasks.indexOf(b.kind)); // in the order the site lists them
  if (def.tasks.includes('boss')) base.tasks.unshift({ kind: 'boss', label: 'Eliminate the commander', done: false, pos: new THREE.Vector3(base.boss.x, base.boss.y, base.boss.z) });
}
const tyreAt = (g, x, y, z) => { const m = new THREE.Mesh(tyre(0.49, 0.28), P.paint('#242526')); m.position.set(x + ((x * 7 + y * 31 + z * 13) % 1) * 0.05, y, z); g.add(m); };
const wallHex = (desert) => (desert ? '#b39c74' : '#7f8274');
