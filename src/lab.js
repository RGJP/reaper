// Nereid Station (nereid.js says where everything lies). From above it is a landing stage with a crane and a hut. Under it, thirty metres
// down, there is a hatch; under that a flooded shaft and a lock that is pumped dry; and then six floors round one open well, the stairs
// winding down round the core that carries their air, power and water. A medical site nobody admits to: a virus made into a weapon there, and
// the only serum for it. It is under the sea because the sea is its last wall: if anything gets out, three valves drown the whole of it.
// Lock and decontamination; control; the ward and its cells; containment, where nobody
// works since an accident; the cold store; the pumps. Whoever opens the valves swims up and out with the water.
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import * as R from './rigparts.js';
import { SHINE } from './look.js';
import { GLOW } from './interiors.js';
import * as M from './labkit.js';
import { bakeGeometry, roomLit, vertexMat } from './merge.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEA } from './world.js';
import { AT, BED, CLEAR, CORE, CRAWL, FLOORS, FOOT, HALL, LOCK, NEREID, PIT, RAFT, RISE, SHAFT, STAGE, STAIR, WELL, below, floorOf, inLock, inStation, inWay, near, zone } from './nereid.js';
import { clamp, damp, lerp, smoothstep } from './util.js';
import { buzz } from './haptics.js';
import { KIT, sampleVial } from './gear.js';

const { COL } = P, N = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), X = AT.x, Z = AT.z, Y = BED, T = 0.25;
const WALLC = ['#b9c0bf', '#aeb6b8', '#bcc2c0', '#aeb1aa', '#bcc4c8', '#8d8f8a'], BAND = ['#4d6469', '#454f5a', '#5f767a', '#7a6f45', '#566b76', '#73503b'], FLOORC = ['#6c7476', '#666b70', '#737a7a', '#6b6d69', '#7d868b', '#5d5f5d'];
const STEEL = '#4a5357', DARK = '#23282b', PALE = '#cfd5d3', GROWN = '#46524a', YEL = '#c79a2c', RED = '#a3271c';
// the lamps' colour on each floor (rooms.js), and the haze in its air: near, far, colour
const TINT = [[1.25, 1.25, 1.25], [1.22, 1.26, 1.3], [1.32, 1.35, 1.33], [1.02, 0.96, 0.84], [1.15, 1.25, 1.38], [1.25, 1.08, 0.91]]; // (dimmest where nobody works any more)
const AIR = [[8, 95, '#5a6466'], [8, 95, '#4e5860'], [8, 95, '#5e6666'], [6, 62, '#5c6666'], [6, 75, '#626d74'], [6, 70, '#5a544a']];
// the blocks of rooms, the same on every floor so that they stand over one another: x0, x1, z0, z1, the side their door to the gallery is on (as in interiors.js)
const STACKS = { core: [-CORE, CORE, -CORE, CORE, 0], nw: [-HALL, 0, -HALL, -CORE, 0], ne: [0, HALL, -HALL, -CORE, 0], w: [-HALL, -CORE, -CORE, CORE, 1], e: [CORE, HALL, -CORE, CORE, 3], sw: [-HALL, -3.75, CORE, HALL, 2], sm: [-3.75, 3.75, CORE, HALL, 2], se: [3.75, HALL, CORE, HALL, 2] };
const USE = [
  { nw: 'labgear', ne: 'labgear', w: 'labcrew', e: 'labdepot', sw: 'labdepot', se: 'labcrew' },
  { nw: 'labcontrol', ne: 'labcontrol', w: 'laboffice', e: 'laboffice', sw: 'labcrew', sm: 'labstore', se: 'labcrew' },
  { nw: 'passage', ne: 'passage', w: 'labbench', e: 'labbench', sw: 'passage', sm: 'labstore', se: 'passage' },
  { nw: 'labbench', ne: 'passage', w: 'labbench', e: 'passage', sw: 'passage', sm: 'passage', se: 'labbench' },
  { nw: 'passage', ne: 'passage', w: 'labdepot', e: 'labbench', sw: 'passage', sm: 'labstore', se: 'passage' },
  { nw: 'passage', ne: 'passage', w: 'passage', e: 'passage', sw: 'labplant', sm: 'labstore', se: 'labplant' },
];
const POUR = 0.74, SURGE = 6; // metres a second the water rises, seconds from the last valve to the first of it
const HOVER = [0.62, 0.7]; // where the diver is while he turns the hatch's wheel: over the raft, and short of the wheel
const say = (g, l, s = 4) => (g.mate && g.mate.on ? g.mate.say(l, true) : g.hud.toast(l, s));

export function buildLab(k) {
  const { W, p, base, y0 } = k, ph = W.physics, f0 = { x: X, y: Y, z: Z, rot: 0 }, up = Y - y0, grp = () => new THREE.Group();
  const block = (c, x0, x1, y, y1, z0, z1, hit = true, surf) => { if (c) W.fbox(f0, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, y1 - y, z1 - z0, P.paint(c), false); if (hit) return ph.add({ type: 'box', kind: 'static', keep: true, ...(surf && { surf }), minX: X + x0, maxX: X + x1, minY: Y + y, maxY: Y + y1, minZ: Z + z0, maxZ: Z + z1 }); };
  const round = (x, z, r, y, y1, surf = 'metal') => ph.add({ type: 'cyl', kind: 'static', keep: true, surf, x: X + x, z: Z + z, r, minY: Y + y, maxY: Y + y1 });
  const stand = (g, x, z, yaw = 0, y = 0) => { g.position.set(0, 0, 0); W.tag(() => W.model({ x: X + x, y: Y + y, z: Z + z, rot: 0 }, g, yaw)); };
  const post = (x, z, yaw, role, y) => base.posts.push({ x: X + x, z: Z + z, y: Y + y, yaw, role, sweep: 0.7 });
  const L = { p, mov: {}, signs: [], glass: [], valves: [], glow: [], doors: [] }; // (what lives: the class below)
  W.decks ||= [];

  // ---------------- the landing stage, and what hangs from it ----------------
  stage(k, L);

  // ---------------- under water: the raft, the hatch in it, the guide lamps down to it ----------------
  const wasFloor = W._floor ?? null; W._floor = Y; W.decks.push({ minX: X - RAFT, maxX: X + RAFT, minZ: Z - RAFT, maxZ: Z + RAFT, y: Y, under: true });
  const [sx0, sx1, , , sz0, sz1] = SHAFT;
  for (const [a, b, c, d] of [[-RAFT, RAFT, -RAFT, sz0], [-RAFT, RAFT, sz1, RAFT], [-RAFT, sx0, sz0, sz1], [sx1, RAFT, sz0, sz1]]) block('#5d6660', a, b, -1.2, 0, c, d);
  for (let i = -4; i <= 4; i++) { const q = i * 5.4; for (const [a, b] of [[-RAFT, -6.5], [6.5, RAFT]]) block('#525b56', a, b, 0, 0.35, q - 0.3, q + 0.3); }
  for (const s of [-1, 1]) { block('#525b56', -RAFT, RAFT, 0, 0.55, s * RAFT - 0.5, s * RAFT + 0.5); block('#525b56', s * RAFT - 0.5, s * RAFT + 0.5, 0, 0.55, -RAFT + 0.5, RAFT - 0.5); }
  { // the collar round the hatch, the cables that come down to it, and the domes that let the station breathe
    const g = grp(); for (const [a, b, c, d] of [[sx0 - 0.5, sx1 + 0.5, sz0 - 0.5, sz0], [sx0 - 0.5, sx1 + 0.5, sz1, sz1 + 0.5], [sx0 - 0.5, sx0, sz0, sz1], [sx1, sx1 + 0.5, sz0, sz1]]) block('#5f655a', a, b, 0, 0.42, c, d);
    for (const [x, z, r] of [[-14, -12, 2.6], [14, -12, 2.6], [-15, 12, 2.1], [15, 12, 2.1], [0, -4, 3.4]]) { K.add(g, new THREE.SphereGeometry(r, 24, 10, 0, N * 2, 0, N / 2), GROWN, x, 0, z); P.cyl(g, '#525b56', r + 0.18, r + 0.25, 0.35, x, 0.17, z, 0, 0, 0, 28); for (let i = 0; i < 6; i++) { const a = i * N / 3; R.rod(g, '#38423d', 0.07, [x + Math.cos(a) * r, 0.3, z + Math.sin(a) * r], [x + Math.cos(a) * r * 0.45, r * 0.9, z + Math.sin(a) * r * 0.45], 6); } Object.assign(W.shell(f0, [[new THREE.SphereGeometry(r, 20, 8, 0, N * 2, 0, N / 2), x, 0, z, 0, true]]), { keep: true, surf: 'stone' }); L.glow.push([x, r + 0.25, z, 1, 0.25, 0.12, 1.4, 2]); P.cyl(g, DARK, 0.1, 0.14, 0.3, x, r + 0.08, z, 0, 0, 0, 10); }
    for (const [i, x] of [-2.4, 2.4].entries()) { const top = SEA + 0.4 - Y; for (let j = 0; j < 6; j++) { const a = j / 6, b = (j + 1) / 6, at = (t) => [x * lerp(1.4, 1, t), lerp(top, 0.5, t) + Math.sin(t * N) * -1.2, lerp(33, 20.8, t) + Math.sin(t * N) * 2]; R.rod(g, i ? '#2c2f2e' : '#6b4a22', i ? 0.12 : 0.17, at(a), at(b), 8); if (j) { const q = at(a); L.glow.push([q[0], q[1] + 0.2, q[2], 1, 0.9, 0.7, 1.6, 0]); P.cyl(g, STEEL, 0.22, 0.22, 0.3, ...q, 0, 0, 0, 10); } } }
    for (const x of [-1.95, 1.95]) for (const z of [16.8, 20.6]) { P.cyl(g, STEEL, 0.07, 0.09, 1.1, x, 0.55, z, 0, 0, 0, 8); L.glow.push([x, 1.15, z, 1, 0.75, 0.35, 1.5, 0]); }
    for (const s of [-1, 1]) { const x = s * 9.5, z = -18.9; P.box(g, '#525b56', 3.4, 0.18, 2.6, x, 0.09, z); for (const e of [-1, 1]) { P.box(g, '#5a635d', 3.2, 0.9, 0.14, x, 0.6, z + e * 1.13); P.box(g, '#5a635d', 0.14, 0.9, 2.4, x + e * 1.53, 0.6, z); } P.box(g, '#5a635d', 3.3, 0.1, 2.5, x, 1.08, z); for (const e of [-1, 1]) { P.box(g, '#14191a', 2.6, 0.6, 0.02, x, 0.6, z + e * 1.205); for (let i = 0; i < 14; i++) P.box(g, '#6b6a58', 0.04, 0.62, 0.05, x - 1.24 + i * 0.19, 0.6, z + e * 1.23); } for (let i = 0; i < 6; i++) P.cyl(g, '#6b6a58', 0.035, 0.035, 0.05, x + (i % 3 - 1) * 1.4, 1.15, z + (i < 3 ? -1.05 : 1.05), 0, 0, 0, 6); block(null, x - 1.7, x + 1.7, 0, 1.13, z - 1.3, z + 1.3, true, 'metal'); }
    stand(g, 0, 0); }
  W.interiors.clear(X, Z + 18.7, 3, Y);

  // ---------------- the rock over the station, the shaft, the crawlway and the lock ----------------
  const first = W.culled.length; W._deep = true; const top = FLOORS[0] + CLEAR, wet = '#6a746e';
  for (const [a, b, c, d] of [[-PIT, PIT, -PIT, sz0 - 0.3], [-PIT, PIT, sz1 + 0.3, PIT], [-PIT, sx0 - 0.3, sz0 - 0.3, sz1 + 0.3], [sx1 + 0.3, PIT, sz0 - 0.3, sz1 + 0.3]]) block(null, a, b, top, -1.2, c, d);
  for (const [a, b, c, d] of [[sx0 - 0.3, sx1 + 0.3, sz0 - 0.3, sz0], [sx0 - 0.3, sx1 + 0.3, sz1, sz1 + 0.3], [sx0 - 0.3, sx0, sz0, sz1], [sx1, sx1 + 0.3, sz0, sz1]]) { const door = c < sz0 && d <= sz0; block(wet, a, b, door ? CRAWL[3] : FLOORS[0] - 0.4, -1.2, c, d); }
  { const g = grp(); for (let y = -2; y > FLOORS[0] + 1; y -= 2.4) { for (const [a, b, c, d] of [[0, sz0 + 0.06, 2.6, 0.12], [0, sz1 - 0.06, 2.6, 0.12], [sx0 + 0.06, 18.7, 0.12, 2.6], [sx1 - 0.06, 18.7, 0.12, 2.6]]) P.box(g, STEEL, c, 0.22, d, a, y, b); L.glow.push([sx0 + 0.25, y - 1.1, sz1 - 0.25, 1, 0.95, 0.85, 1.2, 0]); P.box(g, PALE, 0.12, 0.4, 0.12, sx0 + 0.12, y - 1.1, sz1 - 0.12); } stand(g, 0, 0); }
  // (the crawlway's sides and roof; the lock's)
  for (const s of [-1, 1]) block(wet, s < 0 ? -3.5 : 1.3, s < 0 ? -1.3 : 3.5, FLOORS[0], top, LOCK[5], sz0); block(wet, -1.3, 1.3, CRAWL[3], top, LOCK[5], sz0 - 0.3);
  for (const s of [-1, 1]) block(wet, s < 0 ? -3.5 : sx1 + 0.3, s < 0 ? sx0 - 0.3 : 3.5, FLOORS[0], top, sz0, HALL, true);
  { const g = grp(); for (const z of [10.6, 12.5, 14.4]) { P.box(g, STEEL, 0.16, CLEAR, 0.22, -3.4, FLOORS[0] + CLEAR / 2, z); P.box(g, STEEL, 0.16, CLEAR, 0.22, 3.4, FLOORS[0] + CLEAR / 2, z); P.box(g, STEEL, 6.7, 0.18, 0.22, 0, top - 0.12, z); }
    for (const s of [-1, 1]) { R.rod(g, '#4c5a5a', 0.16, [s * 3.1, top - 0.5, 10], [s * 3.1, top - 0.5, 15], 12); for (const z of [11.5, 13.4]) { R.rod(g, '#4c5a5a', 0.11, [s * 3.1, top - 0.5, z], [s * 3.1, FLOORS[0] + 0.3, z], 10); P.box(g, DARK, 0.5, 0.05, 0.5, s * 3.05, FLOORS[0] + 0.03, z); } } P.box(g, DARK, 1.6, 0.012, 3.6, 0, FLOORS[0] + 0.007, 12.5); for (let i = 0; i < 12; i++) P.box(g, '#59646b', 1.5, 0.02, 0.05, 0, FLOORS[0] + 0.02, 10.95 + i * 0.28);
    P.box(g, '#d8d2b8', 0.12, 0.85, 0.6, -3.32, FLOORS[0] + 1.35, 11.55); P.box(g, DARK, 0.04, 0.3, 0.42, -3.25, FLOORS[0] + 1.55, 11.55); stand(g, 0, 0); }

  // ---------------- the station ----------------
  const D = 2.4, rooms = [];
  FLOORS.forEach((F, i) => {
    const C = F + CLEAR, wc = WALLC[i], bc = BAND[i];
    // a wall from a to b at `at`, with openings [middle, width, height]
    const wall = (along, at, a, b, holes = [], lo = T, hi = T) => {
      const put = (u, v, y, y1, c = wc, out = 0, hit = true) => (along === 'z' ? block(c, at - lo - out, at + hi + out, y, y1, u, v, hit) : block(c, u, v, y, y1, at - lo - out, at + hi + out, hit)), cuts = [-CORE, -3.75, 0, 3.75, CORE];
      const run = (u, v) => { for (const q of [...cuts.filter((l) => l > u + 0.3 && l < v - 0.3), v]) { put(u, q, F - 0.05, C); put(u, q, F, F + 0.95, bc, 0.006, false); put(u, q, F + 0.95, F + 0.98, '#8f9896', 0.009, false); u = q; } };
      for (const [c, w, h] of [...holes].sort((q, r) => q[0] - r[0])) { if (i || along === 'z' || at !== CORE || c) L.doors.push([along, at, c, w, h, i]); if (c - w / 2 > a + 0.02) run(a, c - w / 2); put(c - w / 2, c + w / 2, F + h, C); a = c + w / 2; const f = (u, v, y, y1) => (along === 'z' ? block(STEEL, at - lo - 0.05, at + hi + 0.05, y, y1, u, v, false) : block(STEEL, u, v, y, y1, at - lo - 0.05, at + hi + 0.05, false)); f(c - w / 2 - 0.12, c - w / 2 + 0.03, F, F + h + 0.12); f(c + w / 2 - 0.03, c + w / 2 + 0.12, F, F + h + 0.12); f(c - w / 2 + 0.03, c + w / 2 - 0.03, F + h - 0.03, F + h + 0.12); for (const s of [-1, 1]) for (const e of [-1, 0, 1]) { const v = c + e * Math.max(0, w / 2 - 0.9); W.interiors.clear(X + (along === 'z' ? at + s * 1.2 : v), Z + (along === 'z' ? v : at + s * 1.2), 1.2, Y + F); } }
      if (b - a > 0.02) run(a, b);
    };
    // the floor: whole at the bottom, open over the well elsewhere but for a landing at the corners where the stairs come and go
    const slab = (x0, x1, z0, z1, c = FLOORC[i]) => { block(c, x0, x1, F - (i < 5 ? RISE - CLEAR : 0.6), F, z0, z1); W.decks.push({ minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1, y: Y + F, under: true }); };
    // (in as many pieces as there are rooms: each is lit by the lamps of its own)
    for (const [n, [x0, x1, z0, z1]] of Object.entries(STACKS)) if (n !== 'core' || i === 5) slab(x0, x1, z0, z1); else { slab(-CORE, CORE, -CORE, -WELL); slab(-CORE, CORE, WELL, CORE); slab(-CORE, -WELL, -WELL, WELL); slab(WELL, CORE, -WELL, WELL); }
    const turn = [[-1, -1], [1, -1], [1, 1], [-1, 1]], corner = (n) => { const [a, b] = turn[n & 3], x = a < 0 ? -WELL : WELL - STAIR, z = b < 0 ? -WELL : WELL - STAIR; slab(x, x + STAIR, z, z + STAIR, '#7d8584'); }; if (i < 5) corner(i); // (the flight that comes down and the one that goes on share it)
    // ceilings and the outer walls
    if (!i) for (const [n, [x0, x1, z0, z1]] of Object.entries(STACKS)) block(n === 'sm' ? '#7f8a86' : '#99a19f', x0, x1, C, C + 0.05, z0, n === 'sm' ? LOCK[5] : z1, false);
    for (const s of [-1, 1]) { wall('z', s * HALL, -HALL, HALL, [], s < 0 ? PIT - HALL : T, s < 0 ? T : PIT - HALL); wall('x', s * HALL, -HALL + T, HALL - T, [], s < 0 ? PIT - HALL : T, s < 0 ? T : PIT - HALL); }
    if (i < 5) for (const [a, b, c, d] of [[-PIT, PIT, -PIT, -HALL], [-PIT, PIT, HALL, PIT], [-PIT, -HALL, -HALL, HALL], [HALL, PIT, -HALL, HALL]]) block(null, a, b, F - RISE + CLEAR, F, c, d);
    // the gallery's walls: wide openings on the floors where there is something to see
    const wide = i === 2 || i === 4 ? 3.4 : i === 5 ? 3 : 2, hh = wide > 2 ? 3 : D, outer = [[-15, 1.8, D], [15, 1.8, D]]; // (outer: from block to block round the outside, so that there is always a second way)
    wall('x', -CORE, -HALL + T, HALL - T, [[-5.5, wide, hh], [5.5, wide, hh], ...outer]); wall('x', CORE, -HALL + T, HALL - T, [[-6.5, wide, hh], i ? [0, 1.6, D] : [0, 2.4, 2.6], [6.5, wide, hh], ...outer]);
    wall('z', -CORE, -CORE + T, CORE - T, [[0, wide, hh]]); wall('z', CORE, -CORE + T, CORE - T, [[0, wide, hh]]);
    for (const s of [-1, 1]) wall('z', s * 3.75, CORE + T, HALL - T); wall('z', 0, -HALL + T, -CORE - T, [[-15, 1.8, D]]);

    for (const [n, [x0, x1, z0, z1, rot]] of Object.entries(STACKS)) {
      const w = rot & 1 ? z1 - z0 : x1 - x0, d = rot & 1 ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, use = n === 'core' ? 'passage' : n === 'sm' && !i ? 'passage' : USE[i][n], [ox, oz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][rot];
      const lock = n === 'sm' && !i; if (n !== 'core' && !lock) W.interiors.add({ x: X + cx, z: Z + cz, y: Y + F - 0.2, rot }, w, d, CLEAR - 0.03, wide, [], use);
      rooms.push({ n, i, open: [], minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1, y0: Y + F - 1.2, top: Y + C + 0.3, over: Y + F - 0.75, door: { x: X + cx + ox * d / 2, z: Z + cz + oz * d / 2, ox, oz, sx: oz, sz: -ox, w: wide }, poi: p, firm: true, deep: true, tint: n === 'core' ? TINT[i].map((v) => v * 0.8) : TINT[i] }); // (round the stairs the lamps hang close to the walls)
    }
    // what holds it up, and what runs along under its ceilings: pillars, air ducts with their grilles, pipes
    { const g = grp(), duct = (x0, x1, z0, z1) => { const w = x1 - x0, d = z1 - z0, long = w > d, m = [(x0 + x1) / 2, (z0 + z1) / 2]; P.box(g, COL.steel, w, 0.38, d, m[0], C - 0.24, m[1]); for (let q = (long ? x0 : z0) + 1.1; q < (long ? x1 : z1) - 0.4; q += 2.6) { P.box(g, STEEL, long ? 0.07 : w + 0.06, 0.44, long ? d + 0.06 : 0.07, long ? q : m[0], C - 0.24, long ? m[1] : q); P.box(g, DARK, long ? 0.6 : w * 0.6, 0.012, long ? d * 0.6 : 0.6, long ? q + 1.1 : m[0], C - 0.436, long ? m[1] : q + 1.1); } };
      for (const s of [-1, 1]) for (const e of [-1, 1]) { const at0 = e > 0 && !i ? 4.2 : e > 0 ? 4.4 : 0.7; duct(Math.min(s * at0, s * 20.2), Math.max(s * at0, s * 20.2), e * 12.6 - 0.35, e * 12.6 + 0.35); for (const [k, c, r] of [[0, '#4f6a78', 0.055], [1, '#7d5138', 0.04], [2, '#858b90', 0.05]]) R.rod(g, c, r, [s * at0, C - 0.18 - (k === 1 ? 0.02 : 0), e * (10.15 + k * 0.17)], [s * 20.4, C - 0.18 - (k === 1 ? 0.02 : 0), e * (10.15 + k * 0.17)], 8); const px = s * 10.2, pz = e * 11.4; P.box(g, wc, 0.5, CLEAR, 0.5, px, F + CLEAR / 2, pz); P.box(g, bc, 0.52, 0.95, 0.52, px, F + 0.475, pz); for (const a of [-0.255, 0.255]) for (const b of [-0.255, 0.255]) P.box(g, STEEL, 0.035, 1.5, 0.035, px + a, F + 0.75, pz + b); ph.add({ type: 'box', kind: 'static', keep: true, minX: X + px - 0.27, maxX: X + px + 0.27, minY: Y + F, maxY: Y + C, minZ: Z + pz - 0.27, maxZ: Z + pz + 0.27 }); }
      for (const s of [-1, 1]) { duct(s * 12.6 - 0.35, s * 12.6 + 0.35, -9, 9); for (const [k, c, r] of [[0, '#4f6a78', 0.055], [1, '#7d5138', 0.04]]) { R.rod(g, c, r, [s * (8.95 - k * 0.16), C - 0.16, -9.1], [s * (8.95 - k * 0.16), C - 0.16, 9.1], 8); R.rod(g, c, r, [-8.75, C - 0.16, s * (8.95 - k * 0.16)], [8.75, C - 0.16, s * (8.95 - k * 0.16)], 8); } } stand(g, 0, 0); }
    // lamps round the gallery, hung as interiors.js hangs its own
    for (const [x, z, a] of [[0, -7.8, 0], [0, 7.8, 0], [-7.8, 0, 1], [7.8, 0, 1]]) tube(x, z, C, a); if (!i) tube(0, 12.6, C, 1);
  });
  function tube(x, z, C, a) { const g = grp(); P.box(g, COL.steel, a ? 0.24 : 1.3, 0.06, a ? 1.3 : 0.24, x, C - 0.2, z); stand(g, 0, 0); W.fbox(f0, x, C - 0.235, z, a ? 0.08 : 1.2, 0.03, a ? 1.2 : 0.08, GLOW, false); (W.lights ||= []).push({ kind: 'tube', yaw: 0, at: V(X + x, Y + C - 0.22, Z + z), cover: [a ? 0.09 : 1.21, 0.034, a ? 1.21 : 0.09], c: V(X + x, Y + C - 0.19, Z + z), h: V(a ? 0.12 : 0.65, 0.05, a ? 0.65 : 0.12), r: 0.68 }); }


  // the stairs, winding down round the column inside the well, one flight to a floor; a rail wherever the edge is open
  const run = WELL * 2 - STAIR * 2, n = 25;
  for (let i = 0; i < 5; i++) {
    const s = i & 3, hi = FLOORS[i], lo = FLOORS[i + 1], alongX = !(s & 1), side = s === 0 || s === 3 ? -1 : 1, q = side * (WELL - STAIR / 2), dir = s === 0 || s === 1 ? 1 : -1; // (down it goes: east along the north side, south along the east side, west, north)
    for (let j = 0; j < n; j++) { const y = hi - RISE * j / n, a = dir * (-run / 2 + run * j / n), b = dir * (-run / 2 + run * (j + 1) / n), u0 = Math.min(a, b), u1 = Math.max(a, b), o0 = q - STAIR / 2 + 0.06, o1 = q + STAIR / 2 - 0.06, bx = alongX ? [u0, u1, o0, o1] : [o0, o1, u0, u1];
      block(j % 2 ? '#7b8382' : '#747c7b', bx[0], bx[1], y - RISE / n - 0.02, y - RISE / n + 0.03, bx[2], bx[3], false); ph.add({ type: 'box', kind: 'static', surf: 'metal', keep: true, tread: true, minX: X + bx[0], maxX: X + bx[1], minY: Y + Math.max(lo, y - RISE / n - 0.5), maxY: Y + y - RISE / n + 0.03, minZ: Z + bx[2], maxZ: Z + bx[3] }); }
    { const c = alongX ? Z : X, foot = (alongX ? X : Z) + dir * run / 2; ph.flight(c + q - STAIR / 2 + 0.06, c + q + STAIR / 2 - 0.06, foot, run, Y + lo, RISE, n, alongX ? (dir > 0 ? 2 : 3) : dir > 0 ? 0 : 1); }
    const g = grp(), A = [dir * -run / 2, hi], B = [dir * run / 2, lo]; for (const e of [-1, 1]) { const o = q + e * (STAIR / 2 - 0.03), at = (t, y) => (alongX ? [lerp(A[0], B[0], t), lerp(A[1], B[1], t) + y, o] : [o, lerp(A[1], B[1], t) + y, lerp(A[0], B[0], t)]); R.rod(g, STEEL, 0.09, at(0, -0.22), at(1, -0.22), 6); R.rod(g, YEL, 0.03, at(0, 1.0), at(1, 1.0), 6); R.rod(g, YEL, 0.02, at(0, 0.55), at(1, 0.55), 6); for (let j = 0; j <= 8; j++) R.rod(g, YEL, 0.022, at(j / 8, 0), at(j / 8, 1.0), 6);
      for (let j = 0; j < 8; j++) { const a = at((j + 0.5) / 8, 0), h = run / 16; (block(null, alongX ? a[0] - h : a[0] - 0.03, alongX ? a[0] + h : a[0] + 0.03, a[1] - 0.2, a[1] + 1.0, alongX ? a[2] - 0.03 : a[2] - h, alongX ? a[2] + 0.03 : a[2] + h, true, 'metal')).banister = true; } }
    stand(g, 0, 0);
  }
  for (let i = 0; i < 5; i++) { // the edge of the well: every side of it, but not at the landings
    const F = FLOORS[i], g = grp(), at = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i & 3];
    for (const [ax, s] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) { const mine = (ax === 'x' ? at[1] : at[0]) === s, e = ax === 'x' ? at[0] : at[1], a = mine && e < 0 ? -WELL + STAIR : -WELL, b = mine && e > 0 ? WELL - STAIR : WELL, o = s * (WELL + 0.06); ax === 'x' ? K.rail(g, [a, o], [b, o], F, 1.1, YEL) : K.rail(g, [o, a], [o, b], F, 1.1, YEL); (ax === 'x' ? block(null, a, b, F - 0.1, F + 1.12, o - 0.04, o + 0.04, true, 'metal') : block(null, o - 0.04, o + 0.04, F - 0.1, F + 1.12, a, b, true, 'metal')).rail = true; block(YEL, ...(ax === 'x' ? [a, b, F, F + 0.02, o - (s > 0 ? 0 : 0.12), o + (s > 0 ? 0.12 : 0)] : [o - (s > 0 ? 0 : 0.12), o + (s > 0 ? 0.12 : 0), F, F + 0.02, a, b]), false); }
    // the landing's own two open sides, towards the column: one of them is where the next flight goes down
    const [cx, cz] = at, lx = cx * (WELL - STAIR), lz = cz * (WELL - STAIR), alongX = !(i & 1), from = i > 0; // (the flight that arrives comes along the other side)
    if (!from) { alongX ? (K.rail(g, [cx * WELL, lz], [lx, lz], F, 1.1, YEL), block(null, Math.min(cx * WELL, lx), Math.max(cx * WELL, lx), F, F + 1.12, lz - 0.04, lz + 0.04, true, 'metal').rail = true) : 0; }
    stand(g, 0, 0);
  }
  // the column's foot, its collars and its cap
  { const g = grp(), low = FLOORS[5], high = FLOORS[0] + 2.6; P.cyl(g, STEEL, 3.25, 3.5, 1.1, 0, low + 0.55, 0, 0, 0, 0, 40); P.cyl(g, STEEL, 3.2, 3.2, 0.7, 0, high + 0.1, 0, 0, 0, 0, 40); P.cyl(g, DARK, 1.1, 1.1, FLOORS[0] + CLEAR - high - 0.4, 0, (high + 0.45 + FLOORS[0] + CLEAR) / 2, 0, 0, 0, 0, 24);
    for (let i = 0; i < 5; i++) { P.cyl(g, STEEL, 3.12, 3.12, 0.34, 0, FLOORS[i] - 0.3, 0, 0, 0, 0, 40); for (let a = 0; a < 4; a++) { const c = Math.cos(a * N / 2 + N / 4), s = Math.sin(a * N / 2 + N / 4); if (a !== [2, 3, 0, 1][i & 3]) R.rod(g, STEEL, 0.1, [c * 3, FLOORS[i] - 0.3, s * 3], [c * WELL * 1.36, FLOORS[i] - 0.3, s * WELL * 1.36], 8); } }
    for (let a = 0; a < 8; a++) { const c = Math.cos(a * N / 4 + 0.39) * 3.06, s = Math.sin(a * N / 4 + 0.39) * 3.06; R.rod(g, DARK, 0.06, [c, low + 1, s], [c, high, s], 6); } for (let a = 0; a < 6; a++) { const c = Math.cos(a * N / 3), s = Math.sin(a * N / 3); R.rod(g, ['#4c5a5a', '#5d4a38', '#7f878a'][a % 3], 0.2, [c * 3.3, low + 0.45, s * 3.3], [c * 5.6, low + 0.45, s * 5.6], 12); }
    stand(g, 0, 0); round(0, 0, 3.2, low, high + 0.4, 'concrete'); }
  // the core itself, in as many pieces as there are floors (each lit by the lamps of its own): the wall of the shaft, two ducts, the cables, a painted ring
  FLOORS.forEach((F, i) => { const g = grp(), y = i === 5 ? F + 1.05 : F - (RISE - CLEAR), h = (i ? F + CLEAR : F + 2.5) - y; K.add(g, new THREE.CylinderGeometry(3, 3, h, 40, 1, true), '#8b908e', 0, y + h / 2, 0); K.add(g, new THREE.CylinderGeometry(3.012, 3.012, 0.22, 40, 1, true), BAND[i], 0, F + 0.62, 0);
    for (const a of [N * 0.25, N * 1.25]) { const c = Math.cos(a), s = Math.sin(a); P.box(g, COL.steel, 0.42, h, 0.8, c * 3.17, y + h / 2, s * 3.17, 0, -a); P.box(g, STEEL, 0.5, 0.08, 0.88, c * 3.17, F + 1.9, s * 3.17, 0, -a); P.box(g, DARK, 0.03, 0.4, 0.55, c * 3.39, F + 2.35 - (i ? 0 : 0.5), s * 3.39, 0, -a); }
    for (const a of [N * 0.75, N * 1.75]) for (let k = -2; k <= 2; k++) { const b = a + k * 0.045; R.rod(g, ['#1d1e1f', '#3a3d3a', '#73503b'][(k + 2) % 3], 0.045, [Math.cos(b) * 3.06, y, Math.sin(b) * 3.06], [Math.cos(b) * 3.06, y + h, Math.sin(b) * 3.06], 6); }
    stand(g, 0, 0); for (let a = 0; a < 4; a++) L.signs.push([i, 0, F + 1.75 - (i ? 0 : 0.1), 0, a * N / 2, 2.0, 1.0, 3.03]); });
  furnish({ W, k, up, base, block, round, stand, post, L, grp });
  // every opening has its door, slid back into the wall, and over it what lies behind
  FLOORS.forEach((F, i) => { const g = grp(), room = (x, z) => Object.keys(STACKS).find((k) => { const [x0, x1, z0, z1] = STACKS[k]; return x > x0 && x < x1 && z > z0 && z < z1; });
    for (const [al, on, c, w, h, q] of L.doors) if (q === i) { const ax = al === 'x', l = Math.min(1.5, w - 0.1); M.slider(g, al, on, c, w, h, F); for (const s of [-1, 1]) L.signs.push([M.plate(M.ROOMS[i][ax ? room(c, on - s) : room(on - s, c)]), ax ? c : on + s * 0.27, F + h + 0.34, ax ? on + s * 0.27 : c, ax ? (s > 0 ? 0 : N) : s * N / 2, l, l / 8]); } stand(g, 0, 0); });
  base.sirenAt = [0, 36];
  for (let i = first; i < W.culled.length; i++) W.culled[i].deep = true; W._deep = false; W._floor = wasFloor;
  (W.covers ||= []).push({ minX: X - PIT, maxX: X + PIT, minZ: Z - PIT, maxZ: Z + PIT, y0: Y + FOOT, top: Y - 1 });

  // ---------------- what there is to do ----------------
  const at = (x, i, z) => V(X + x, Y + FLOORS[i], Z + z);
  base.tasks.push({ kind: 'hack', label: 'Copy the research files', pos: at(-3.2, 1, -18.9), reach: 2.4, done: false, screen: { x: X - 3.2, y: Y + FLOORS[1], z: Z - 19.6, yaw: 0 } });
  base.tasks.push({ kind: 'sample', label: 'Take the virus samples', pos: at(12, 4, -15.3), reach: 1.7, done: false, restore() { W.lab.kit.taken = false; }, wreck() { W.lab.kit.taken = true; } });
  W.lab = new Lab(W, p, L); base.tasks.push(W.lab.task);
  return rooms.sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : a.i - b.i)); // (one over the other, from the top down: rooms.js goes by that)
}

const LANTERN = [-6.6, 2.64, 38.8]; // on the corner of the hut's roof
function stage(k, L) {
  const { W, p, base, y0 } = k, ph = W.physics, S = STAGE, f = { x: X, y: y0, z: Z, rot: 0 }, g = new THREE.Group(), bed = (x, z) => W.heightAt(X + x, Z + z) - y0, cx = (S.x0 + S.x1) / 2, cz = (S.z0 + S.z1) / 2;
  const hard = (x0, x1, y, y1, z0, z1, surf = 'metal') => ph.add({ type: 'box', kind: 'static', keep: true, breaks: y > -0.1, surf, minX: X + x0, maxX: X + x1, minY: y0 + y, maxY: y0 + y1, minZ: Z + z0, maxZ: Z + z1 }), at = (x, z, yaw, role = 'guard') => base.posts.push({ x: X + x, z: Z + z, y: y0, yaw, role, sweep: 0.8 });
  W.decks.push({ minX: X + S.x0, maxX: X + S.x1, minZ: Z + S.z0, maxZ: Z + S.z1, y: y0 }); hard(S.x0, S.x1, -0.6, 0, S.z0, S.z1, 'wood');
  for (let x = S.x0 + 0.14; x < S.x1; x += 0.28) P.box(g, ['#7a6a52', '#6f604a', '#83735a'][Math.abs(Math.round(x * 37)) % 3], 0.262, 0.09, S.z1 - S.z0, x, -0.045, cz);
  for (const z of [S.z0 + 0.2, cz, S.z1 - 0.2]) P.box(g, STEEL, S.x1 - S.x0, 0.36, 0.3, cx, -0.28, z); for (const x of [S.x0 + 0.15, S.x1 - 0.15]) P.box(g, STEEL, 0.3, 0.36, S.z1 - S.z0, x, -0.281, cz);
  for (const x of [S.x0 + 0.8, S.x1 - 0.8]) for (const z of [S.z0 + 0.8, S.z1 - 0.8]) { const b = bed(x, z) - 1; P.cyl(g, '#5b5348', 0.32, 0.32, 1.1 - 0.1, x, 0.4, z, 0, 0, 0, 14); P.cyl(g, '#4c5148', 0.3, 0.32, -b, x, b / 2, z, 0, 0, 0, 14); ph.add({ type: 'cyl', kind: 'static', keep: true, surf: 'metal', x: X + x, z: Z + z, r: 0.33, minY: y0 + b, maxY: y0 + 0.9 }); }
  // the hut, the crane over the side, stores, a rail on the seaward side, ladders into the water
  const wall = (x0, x1, y, y1, z0, z1, c = '#7d8a86') => { W.fbox(f, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, y1 - y, z1 - z0, P.paint(c), false); hard(x0, x1, y, y1, z0, z1); };
  wall(-6.6, -2.8, 0.01, 2.5, 42.2, 42.4); wall(-6.6, -6.4, 0.01, 2.5, 38.8, 42.2); wall(-3, -2.8, 0.01, 2.5, 40.4, 42.2); wall(-3, -2.8, 2.05, 2.5, 39, 40.4); wall(-6.4, -5.6, 0.01, 2.5, 38.8, 39); wall(-3.8, -2.8, 0.01, 2.5, 38.8, 39); wall(-5.6, -3.8, 0.01, 1.05, 38.8, 39); wall(-5.6, -3.8, 2.0, 2.5, 38.8, 39); wall(-6.9, -2.5, 2.5, 2.64, 38.5, 42.7, '#4d5759');
  P.box(g, '#6d6452', 1.6, 0.06, 0.6, -5.4, 0.78, 41.8); for (const x of [-6.1, -4.7]) P.box(g, STEEL, 0.05, 0.75, 0.5, x, 0.38, 41.8); hard(-6.2, -4.6, 0, 0.8, 41.5, 42.2);
  { // (its post on a bolted foot, the slewing ring, the arm in two pieces with the rams that lift them; the winch behind)
    const q = new THREE.Group(), O = '#a8842e', D = '#7d6325'; q.position.set(5.2, 0, 32.4); q.rotation.y = Math.atan2(-3.9, -2.15); g.add(q); // (the arm goes towards its +z)
    P.cyl(q, STEEL, 0.46, 0.46, 0.06, 0, 0.03, 0, 0, 0, 0, 20); for (let i = 0; i < 8; i++) { const a = i * N / 4; P.cyl(q, DARK, 0.025, 0.025, 0.06, Math.cos(a) * 0.4, 0.08, Math.sin(a) * 0.4, 0, 0, 0, 6); P.box(q, D, 0.03, 0.3, 0.14, Math.sin(a) * 0.3, 0.2, Math.cos(a) * 0.3, 0, a); } P.cyl(q, O, 0.22, 0.25, 1.4, 0, 0.75, 0, 0, 0, 0, 20); P.cyl(q, STEEL, 0.32, 0.32, 0.1, 0, 1.48, 0, 0, 0, 0, 24); P.cyl(q, D, 0.29, 0.3, 0.1, 0, 1.58, 0, 0, 0, 0, 24);
    for (const s of [-1, 1]) { P.box(q, O, 0.05, 1.75, 0.42, s * 0.17, 2.5, 0); P.box(q, D, 0.03, 0.5, 0.5, s * 0.2, 1.88, 0.02); } P.box(q, O, 0.32, 1.7, 0.06, 0, 2.48, -0.18); P.box(q, O, 0.32, 0.9, 0.05, 0, 2.05, 0.18); P.cyl(q, STEEL, 0.06, 0.06, 0.46, 0, 3.22, 0, 0, 0, N / 2, 14);
    const beam = (c, w, h, a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); P.box(q, c, w, h, d, 0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -Math.atan2(b[0] - a[0], b[1] - a[1])); }; beam(O, 0.24, 0.3, [3.2, -0.12], [4.25, 2.35]); beam(D, 0.27, 0.05, [3.42, 0.3], [4.22, 2.1]); beam(O, 0.18, 0.22, [4.28, 2.2], [4.55, 4.5]); P.cyl(q, STEEL, 0.05, 0.05, 0.34, 0, 4.26, 2.28, 0, 0, N / 2, 14); P.cyl(q, DARK, 0.11, 0.11, 0.12, 0, 4.52, 4.44, 0, 0, N / 2, 16);
    R.rod(q, D, 0.075, [0, 2.1, 0.25], [0, 2.95, 0.98], 14); R.rod(q, '#a9b0b2', 0.045, [0, 2.95, 0.98], [0, 3.58, 1.3], 12); R.rod(q, D, 0.055, [0, 3.95, 1.3], [0, 4.4, 2.2], 12); R.rod(q, '#a9b0b2', 0.032, [0, 4.4, 2.2], [0, 4.5, 2.9], 10);
    P.cyl(q, DARK, 0.15, 0.15, 0.3, 0, 2.5, -0.4, 0, 0, N / 2, 18); for (const s of [-1, 1]) P.cyl(q, D, 0.21, 0.21, 0.025, s * 0.16, 2.5, -0.4, 0, 0, N / 2, 20); P.box(q, STEEL, 0.4, 0.06, 0.3, 0, 2.28, -0.34); R.rod(q, '#1b1c1c', 0.01, [0, 2.65, -0.4], [0, 3.5, -0.18], 5); R.rod(q, '#1b1c1c', 0.01, [0, 3.5, -0.18], [0, 4.62, 4.44], 5);
    R.rod(q, '#1b1c1c', 0.012, [0, 4.5, 4.55], [0, 1.75, 4.55], 6); P.cyl(q, O, 0.13, 0.13, 0.1, 0, 1.62, 4.55, 0, 0, N / 2, 18); for (const s of [-1, 1]) P.box(q, DARK, 0.02, 0.34, 0.2, s * 0.065, 1.6, 4.55); { const h = K.add(q, new THREE.TorusGeometry(0.085, 0.022, 8, 18, N * 1.45), STEEL, 0, 1.3, 4.55); h.rotation.set(0, N / 2, N * 0.8); } P.cyl(q, STEEL, 0.025, 0.025, 0.12, 0, 1.42, 4.55, 0, 0, 0, 8);
    P.box(q, STEEL, 0.32, 0.2, 0.16, 0.36, 1.1, 0, 0, 0, 0.2); for (let i = 0; i < 3; i++) { R.rod(q, DARK, 0.008, [0.27 + i * 0.08, 1.2, 0], [0.29 + i * 0.08, 1.36, 0.03], 5); P.cyl(q, '#1b1c1c', 0.016, 0.016, 0.035, 0.29 + i * 0.08, 1.37, 0.03, 0, 0, 0, 8); } } hard(4.85, 5.55, 0, 3.6, 32.05, 32.75);
  { // the hut: ribbed sheet, its door hooked open, a shutter propped over the window, a vent and a whip aerial on the roof; the radio on the desk
    const H1 = '#74817d', DK = '#4d5759'; for (let z = 39.0; z < 42.3; z += 0.3) P.box(g, H1, 0.03, 2.4, 0.09, -6.612, 1.25, z); for (let x = -6.4; x < -2.9; x += 0.3) P.box(g, H1, 0.09, 2.4, 0.03, x, 1.25, 42.412); for (const [a, b] of [[-6.6, 38.8], [-6.6, 42.4], [-2.8, 38.8], [-2.8, 42.4]]) P.box(g, DK, 0.09, 2.5, 0.09, a, 1.25, b);
    P.box(g, DK, 0.045, 2.0, 1.36, -2.75, 1.03, 41.12); for (const h of [0.2, 1.0, 1.86]) P.box(g, H1, 0.02, 0.07, 1.26, -2.72, h, 41.12); P.box(g, STEEL, 0.05, 0.05, 0.16, -2.7, 1.05, 41.68); for (const h of [0.35, 1.7]) P.cyl(g, STEEL, 0.025, 0.025, 0.14, -2.77, h, 40.42, 0, 0, 0, 8); for (const z of [38.98, 40.42]) P.box(g, DK, 0.24, 2.05, 0.05, -2.9, 1.03, z); P.box(g, DK, 0.24, 0.06, 1.44, -2.9, 2.06, 39.7);
    for (const x of [-5.6, -4.7, -3.8]) P.box(g, DK, 0.05, 0.95, 0.12, x, 1.525, 38.86); for (const h of [1.05, 2.0]) P.box(g, DK, 1.86, 0.05, 0.16, -4.7, h, 38.84); P.box(g, H1, 1.9, 0.025, 0.85, -4.7, 2.2, 38.45, 0.35); for (const x of [-5.55, -3.85]) R.rod(g, STEEL, 0.01, [x, 1.4, 38.78], [x, 2.05, 38.1], 5); P.box(g, DK, 4.5, 0.05, 0.05, -4.7, 2.52, 38.48); P.box(g, DK, 4.5, 0.05, 0.05, -4.7, 2.52, 42.72);
    P.cyl(g, STEEL, 0.1, 0.1, 0.25, -4.2, 2.76, 41.4, 0, 0, 0, 14); P.cyl(g, STEEL, 0.05, 0.2, 0.12, -4.2, 2.96, 41.4, 0, 0, 0, 16); P.box(g, DARK, 0.14, 0.05, 0.14, -3.1, 2.665, 42.2); R.rod(g, DARK, 0.014, [-3.1, 2.66, 42.2], [-3.1, 3.4, 42.2], 6); R.rod(g, '#2c2f2e', 0.006, [-3.1, 3.4, 42.2], [-3.06, 5.3, 42.2], 5);
    P.box(g, '#4b5340', 0.42, 0.24, 0.3, -5.7, 0.93, 41.88); for (let i = 0; i < 3; i++) P.cyl(g, DARK, 0.022, 0.022, 0.02, -5.82 + i * 0.1, 0.9, 41.72, N / 2, 0, 0, 10); P.box(g, '#8fb39a', 0.12, 0.05, 0.004, -5.7, 1.0, 41.728); P.box(g, '#c9c5b6', 0.3, 0.008, 0.21, -5.1, 0.815, 41.72, 0, 0.2); P.cyl(g, '#7a2f28', 0.04, 0.035, 0.09, -4.8, 0.855, 41.9, 0, 0, 0, 12); }
  for (const s of [-1, 1]) for (const z of [33.2, 37.2, 40.6]) { const x = s < 0 ? S.x0 - 0.13 : S.x1 + 0.13; K.add(g, K.tyre(0.42, 0.24, 16), '#1b1c1d', x, -0.42, z, 0, 0, N / 2); for (const e of [-0.12, 0.12]) R.rod(g, '#6d6452', 0.014, [x, -0.05, z + e], [x, -0.3, z + e], 5); }
  for (const [x, z, c, w, h] of [[5.4, 41.4, '#59646b', 1.5, 1.1], [3.7, 41.7, '#7a4a2a', 1.2, 0.8], [5.7, 39.6, '#59646b', 1.1, 0.9]]) { P.box(g, c, w, h, 1.1, x, h / 2, z); P.box(g, DARK, w + 0.03, 0.05, 1.13, x, h * 0.75, z); hard(x - w / 2, x + w / 2, 0, h, z - 0.55, z + 0.55); }
  K.rail(g, [S.x0 + 0.1, S.z1 - 0.1], [S.x1 - 0.1, S.z1 - 0.1], 0, 1.1, YEL); hard(S.x0, S.x1, 0, 1.12, S.z1 - 0.14, S.z1 - 0.06).rail = true;
  for (const s of [-1, 1]) { const x = s < 0 ? S.x0 - 0.12 : S.x1 + 0.12, foot = SEA - y0 - 1.4; for (const e of [-0.28, 0.28]) P.box(g, YEL, 0.07, 1.0 - foot, 0.05, x, (1.0 + foot) / 2, 35 + e); for (let y = foot + 0.3; y < 0; y += 0.4) P.box(g, COL.steel, 0.04, 0.04, 0.54, x, y, 35); W.ladders.push({ x: X + x, z: Z + 35, nx: s, nz: 0, rung0: y0 + foot + 0.3, top: y0 + 0.02, r: 0.85, minY: y0 + foot - 1.5, maxY: y0 + 0.3 }); for (const z of [32.2, 37.6]) { const q = K.bitts(); q.position.set(s * 6.3, 0, z); g.add(q); } }
  { // the warning light on the hut's roof: a plate, a short pipe with its cable, and a red glass in a wire cage
    const [x, y, z] = LANTERN; P.box(g, STEEL, 0.26, 0.025, 0.26, x, y + 0.012, z); for (const a of [-0.1, 0.1]) for (const b of [-0.1, 0.1]) P.cyl(g, DARK, 0.014, 0.014, 0.02, x + a, y + 0.034, z + b, 0, 0, 0, 6);
    P.cyl(g, STEEL, 0.03, 0.03, 0.28, x, y + 0.16, z, 0, 0, 0, 10); P.cyl(g, DARK, 0.085, 0.07, 0.07, x, y + 0.325, z, 0, 0, 0, 16); P.cyl(g, STEEL, 0.095, 0.095, 0.018, x, y + 0.365, z, 0, 0, 0, 16);
    P.cyl(g, '#b3241a', 0.052, 0.06, 0.12, x, y + 0.434, z, 0, 0, 0, 14); K.add(g, new THREE.SphereGeometry(0.052, 14, 6, 0, N * 2, 0, N / 2), '#b3241a', x, y + 0.494, z);
    for (let i = 0; i < 6; i++) { const a = i * N / 3, c = Math.cos(a), s = Math.sin(a), at = (r, h) => [x + c * r, y + h, z + s * r]; R.rod(g, DARK, 0.006, at(0.084, 0.37), at(0.084, 0.51), 5); R.rod(g, DARK, 0.006, at(0.084, 0.51), at(0.02, 0.575), 5); }
    for (const h of [0.42, 0.48]) { const q = K.add(g, new THREE.TorusGeometry(0.084, 0.005, 5, 18), DARK, x, y + h, z); q.rotation.x = N / 2; } P.cyl(g, DARK, 0.028, 0.034, 0.018, x, y + 0.578, z, 0, 0, 0, 10);
    P.box(g, DARK, 0.11, 0.09, 0.08, x + 0.3, y + 0.045, z + 0.02); R.rod(g, DARK, 0.009, [x + 0.26, y + 0.03, z + 0.02], [x + 0.03, y + 0.1, z], 5); }
  W.tag(() => W.model({ x: X, y: y0, z: Z, rot: 0 }, g)); (W.landings ||= []).push({ x: X + S.x1 - 1.4, z: Z + 35, y: y0 }, { x: X + S.x0 + 1.4, z: Z + 35, y: y0 });
  k.put(P.floodlight(5), -1.8, 42.1, N, 0); hard(-2.0, -1.6, 0, 5, 41.9, 42.3); k.lamp(-1.8, 42.1, N, 5); k.loot(4.4, 40.2); k.chest(-5.9, 40.4, -N / 2);
  L.glow.push([LANTERN[0], y0 + LANTERN[1] + 0.44 - Y, LANTERN[2], 1, 0.2, 0.1, 2.2, 2]);
  at(6.2, 37.4, -N / 2); at(-4.4, 40.6, 0); // (two at their posts and one who walks: the three men the briefing speaks of, story.js)
  base.loops.push([[-5.6, 33], [3.6, 33.6], [3.2, 38.4], [-1.6, 38.2]].map(([x, z]) => ({ x: X + x, z: Z + z })));
}

// What stands on each floor besides the furniture (interiors.js)
function furnish({ W, k, up, base, block, round, stand, post, L, grp }) {
  const F = FLOORS, W1 = N / 2, E1 = -N / 2;
  const box = (x, z, w, h, d, y, surf = 'metal') => { if (surf !== 'glass' && h > 0.2) (W.occ ||= []).push({ minX: X + x - w / 2, maxX: X + x + w / 2, minZ: Z + z - d / 2, maxZ: Z + z + d / 2, y0: Y + y, y1: Y + y + h }); return block(null, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, true, surf); }; // (and what throws a shadow on the floor: rooms.js)
  // arrivals: showers that wash whatever comes in off it, and suits on their hooks
  { const g = grp(); for (const s of [-1, 1]) { for (const z of [7.2, 8.4]) { R.rod(g, '#7f878a', 0.05, [s * 1.55, F[0], z], [s * 1.55, F[0] + 2.5, z], 8); R.rod(g, '#7f878a', 0.04, [s * 1.55, F[0] + 2.5, z], [s * 0.5, F[0] + 2.6, z], 8); P.cyl(g, STEEL, 0.13, 0.05, 0.08, s * 0.5, F[0] + 2.55, z, 0, 0, 0, 14); } } P.box(g, YEL, 2.8, 0.012, 2.1, 0, F[0] + 0.007, 7.95); P.box(g, DARK, 2.5, 0.014, 1.8, 0, F[0] + 0.009, 7.95); stand(g, 0, 0); }
  { const g = grp(); let seed = 37; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (const s of [-1, 1]) for (const [x, z] of [[15.5, -15.3], [5.7, -15.6]]) { M.changing(g, s * x, F[0], z, 3.2, r); box(s * x, z, 3.2, 0.5, 1.2, F[0], 'wood'); box(s * x, z, 3.2, 2.0, 0.26, F[0], 'cloth'); } stand(g, 0, 0); }
  // by the stairs on every floor: a hose, a talk-back
  F.forEach((y) => { const g = grp(); M.hose(g, -2, y, -CORE + T); M.talkBack(g, 1.25, y, -CORE + T); stand(g, 0, 0); box(-1.8, -CORE + T + 0.12, 1.2, 1.7, 0.24, y); });
  // control: one long desk looking down into the well, a wall of screens is the furniture's; the console that is copied
  { const g = P.console3(); stand(g, -3.2, -19.6, 0, F[1]); box(-3.2, -19.6, 1.8, 1.1, 0.8, F[1]); }
  // on the walls of each gallery: which floor this is, and what is the matter with it
  F.forEach((y, i) => { const w = -CORE + T + 0.03, S = M.SIGN; L.signs.push([S.level + i, w, y + 1.95, 4.9, W1, 1.2, 0.6], [S.level + i, -w, y + 1.95, -4.9, E1, 1.2, 0.6], [[S.staff, S.staff, S.bio, S.fume, S.cold, S.valve][i], w, y + 1.95, -4.9, W1, 1.3, 0.65], [[S.staff, S.staff, S.suit, S.suit, S.cold, S.valve][i], -w, y + 1.95, 4.9, E1, 1.3, 0.65]); if (i === 3) L.signs.push([S.fume, 0, y + 1.95, w, 0, 1.5, 0.75], [S.bio, 3.2, y + 1.95, -w, N, 1.5, 0.75]); });
  // the ward: beds along the north wall with a curtain between them, a pressure chamber, the nurses' desk; cells along the south
  { const y = F[2], how = ['held', 'used', '', 'dead', 'held', 'used', '']; for (const s of [-1, 1]) { const g = grp(); for (let i = 0; i < 7; i++) { const x = s * (2.5 + i * 2.75); M.bed(g, x, y, -19.65, 0, how[(i + (s > 0 ? 3 : 0)) % 7]); M.drip(g, x + 0.68, y, -20.2); if (i % 2 === 0) M.monitor(g, x - 0.72, y, -20.3); box(x, -19.65, 0.95, 0.8, 2.1, y); if (i < 6) M.curtain(g, x + s * 1.375, y, -20.6, -18.5); } stand(g, 0, 0); }
    { const g = grp(); M.chamber(g, 10.4, y, -14.6); stand(g, 0, 0); box(10.3, -14.6, 5.0, 2.5, 2.25, y); box(10.2, -12.88, 1.3, 1.6, 0.4, y); }
    { const g = grp(); P.box(g, '#d7dad8', 4.6, 1.02, 0.12, -10.4, y + 0.51, -13.2); P.box(g, DARK, 4.7, 0.05, 0.42, -10.4, y + 1.05, -13.28); for (const e of [-1, 1]) P.box(g, '#d7dad8', 0.12, 1.02, 1.6, -10.4 + e * 2.24, y + 0.51, -14.0); P.box(g, '#b7bcba', 4.3, 0.05, 0.7, -10.4, y + 0.74, -13.62); for (const e of [-1.2, 0.4]) { P.box(g, DARK, 0.52, 0.34, 0.03, -10.4 + e, y + 1.02, -13.5, 0.1); P.box(g, '#1f3036', 0.47, 0.29, 0.005, -10.4 + e, y + 1.02, -13.518, 0.1); P.box(g, DARK, 0.42, 0.02, 0.15, -10.4 + e, y + 0.775, -13.8); } P.box(g, '#c9c5b6', 0.24, 0.05, 0.32, -9.3, y + 0.79, -13.7, 0, 0.3); stand(g, 0, 0); box(-10.4, -13.3, 4.7, 1.08, 0.45, y); for (const e of [-1, 1]) box(-10.4 + e * 2.24, -14.0, 0.14, 1.05, 1.6, y); }
    for (const s of [-1, 1]) { const g = grp(), z0 = 17.4, z1 = HALL - T, w = 4.05; for (let i = 0; i < 4; i++) { const a = s * (4.35 + i * w), b = s * (4.35 + (i + 1) * w), m = (a + b) / 2, d = a + s * 0.85, n = (s < 0 ? 0 : 4) + i, lo = Math.min(a, b), hi = Math.max(a, b);
        P.box(g, '#d7dad8', 0.1, 2.8, z1 - z0, b, y + 1.4, (z0 + z1) / 2); if (!i) P.box(g, '#d7dad8', 0.1, 2.8, z1 - z0, a, y + 1.4, (z0 + z1) / 2); P.box(g, '#b7bcba', w, 0.12, z1 - z0 + 0.1, m, y + 2.86, (z0 + z1) / 2 - 0.05); P.box(g, '#b7bcba', w - 0.1, 0.3, 0.1, m, y + 2.65, z0);
        const u0 = Math.min(d + s * 0.6, b), u1 = Math.max(d + s * 0.6, b); P.box(g, '#d7dad8', u1 - u0, 0.95, 0.1, (u0 + u1) / 2, y + 0.475, z0); L.glass.push([u0 + 0.05, u1 - 0.05, y + 0.95, y + 2.5, z0]); // the window
        for (const e of [-0.6, 0.6]) P.box(g, STEEL, 0.09, 2.5, 0.14, d + e, y + 1.25, z0); P.box(g, COL.steel, 1.1, 1.0, 0.06, d, y + 0.52, z0); P.box(g, COL.steel, 1.1, 0.12, 0.06, d, y + 2.43, z0); for (const e of [-0.5, 0.5]) P.box(g, COL.steel, 0.1, 1.36, 0.06, d + e, y + 1.7, z0); L.glass.push([d - 0.45, d + 0.45, y + 1.02, y + 2.37, z0]); R.rod(g, DARK, 0.018, [d + s * 0.4, y + 0.9, z0 - 0.08], [d + s * 0.4, y + 1.25, z0 - 0.08], 6); P.box(g, DARK, 0.1, 0.18, 0.05, d + s * 0.76, y + 1.3, z0 - 0.06); P.box(g, i === 1 ? '#8e2f28' : '#5f9a72', 0.03, 0.015, 0.005, d + s * 0.76, y + 1.35, z0 - 0.087);
        M.bed(g, m + s * 0.55, y, z1 - 1.12, N, ['held', 'dead', 'used', 'held'][i]); M.drip(g, m - s * 0.2, y, z1 - 0.5); M.monitor(g, m + s * 1.35, y, z1 - 0.5, N); P.box(g, '#d7dad8', 0.4, 0.42, 0.36, lo + 0.35, y + 0.21, z1 - 1.8); P.cyl(g, '#d7dad8', 0.2, 0.16, 0.06, lo + 0.35, y + 0.45, z1 - 1.8, 0, 0, 0, 16); P.box(g, DARK, 0.14, 0.09, 0.1, hi - 0.2, y + 2.6, z1 - 0.2); L.signs.push([M.SIGN.cell + n, d, y + 2.65, z0 - 0.06, N, 0.56, 0.28]); }
      M.gurney(g, s * 12.2, y, 14.4, N / 2 + 0.2, s > 0); stand(g, 0, 0); box(s * 12.5, (17.35 + z1) / 2, 16.4, 2.9, z1 - 17.35, y, 'glass'); box(s * 12.2, 14.4, 2.0, 0.95, 0.75, y); } }
  { const g = grp(), y = F[2]; for (const [x, z, a] of [[-7.6, -17.3, 0.1], [-14.6, -17.1, -0.15], [6.3, -17.2, 0.12], [17.3, -17.0, 0], [-8.4, 14.7, 0.4], [8.3, 14.9, -0.3]]) { M.trolley(g, x, y, z, a); box(x, z, 0.92, 0.98, 0.62, y); } for (const [x, z, a] of [[-16.8, -12.9, 0.15], [16.6, -13.1, -0.1]]) { M.foldScreen(g, x, y, z, a); box(x, z, 1.9, 1.78, 0.5, y, 'cloth'); } stand(g, 0, 0); }
  // containment: nobody has worked here since the accident. Glove-box cabinets, the air lines over them; what they took the dead apart on; showers and suits
  { const y = F[3], g = grp(); let seed = 91; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (const x of [6.4, 10.0, 13.6, 17.2]) { M.isolator(g, x, y, -16.0, 0, CLEAR); box(x + 0.1, -16.0, 2.8, 2.3, 0.95, y); for (const s of [-1, 1]) if (r() < 0.8) M.airLine(g, x + s * 0.5, y, -16.0 + s * 1.35, CLEAR); } R.rod(g, STEEL, 0.04, [4.6, y + CLEAR - 0.08, -14.65], [19, y + CLEAR - 0.08, -14.65], 6); R.rod(g, STEEL, 0.04, [4.6, y + CLEAR - 0.08, -17.35], [19, y + CLEAR - 0.08, -17.35], 6);
    M.counter(g, 3.6, 19.6, y, -HALL + T + 0.38, 11); box(11.6, -HALL + T + 0.38, 16, 0.95, 0.75, y); stand(g, 0, 0);
    const e = grp(); for (const [x, z, full] of [[13, -5.2, 1], [17.4, -5.2, 0], [13, 5.0, 0], [17.4, 5.0, 1]]) { M.steelTable(e, x, y, z, 0, !!full, CLEAR); box(x, z + 0.25, 0.9, 0.95, 2.8, y); } for (const z of [-1.6, 0.2, 2.0]) { M.gurney(e, 19.5, y, z, N / 2, true); box(19.5, z, 2.05, 1.1, 0.65, y); } M.morgue(e, HALL - T, y, -6.1, E1, 6); box(HALL - T - 0.47, -6.1, 0.95, 2.3, 4.9, y); for (const z of [-5.0, 5.2]) { M.trolley(e, 15.2, y, z, 0.1); box(15.2, z, 0.92, 0.98, 0.62, y); } stand(e, 0, 0);
    const w = grp(); for (const x of [-6.4, -8.6, -10.8]) { M.shower(w, x, y, 19.9); box(x, 20.62, 1.4, 2.3, 0.1, y); for (const s of [-1, 1]) { L.glass.push([x + s * 0.7, null, y + 0.1, y + 2.24, 19.22, 20.58]); box(x + s * 0.7, 19.9, 0.06, 2.3, 1.4, y, 'glass'); } } R.rod(w, STEEL, 0.03, [-13.2, y + 2.22, 20.2], [-20, y + 2.22, 20.2], 8); for (const x of [-13.2, -16.6, -20]) R.rod(w, STEEL, 0.02, [x, y + 2.22, 20.2], [x, y + CLEAR, 20.2], 6); for (let i = 0; i < 6; i++) if (i !== 2) M.suit(w, -13.9 - i * 1.1, y, 20.2, N + (r() - 0.5) * 0.5); box(-16.6, 20.3, 6.4, 1.95, 0.4, y, 'cloth'); for (const x of [-13.5, -17]) M.airLine(w, x, y, 13.2, CLEAR); M.gurney(w, -10.4, y, 13.4, 1.25, false); box(-10.4, 13.4, 1.95, 0.95, 1.1, y); stand(w, 0, 0);
    const b = grp(); for (const x of [-2.9, -2.0, -1.1]) for (const z of [14.2, 16.9]) M.bodyBag(b, x, y, z, (r() - 0.5) * 0.12); for (const z of [14.2, 16.9]) box(-2.0, z, 2.5, 0.28, 2.0, y, 'cloth'); for (let i = 0; i < 46; i++) { const [x0, x1, z0, z1] = [[4, 19, -14, -10.4], [-8.6, 8.6, -8.8, -6.6], [10.4, 12.2, -8, 8], [-19, -5, 10.6, 17.5]][i % 4]; P.box(b, '#cfcdc2', 0.21, 0.003, 0.297, x0 + r() * (x1 - x0), y + 0.004 + (i % 7) * 0.001, z0 + r() * (z1 - z0), 0, r() * 6.28); } // (papers, where they were dropped)
    for (const [x, z] of [[-3.2, -8.6], [8.6, -2.6], [2.8, 8.7]]) { P.box(b, YEL, 1.5, 0.12, 0.05, x, y + 0.95, z); for (let i = 0; i < 5; i++) P.box(b, DARK, 0.1, 0.122, 0.052, x - 0.6 + i * 0.3, y + 0.95, z); for (const q of [-0.6, 0.6]) P.box(b, STEEL, 0.05, 1.0, 0.3, x + q, y + 0.5, z); } stand(b, 0, 0); }
  // the cold store: freezers in rows, a lamp on each; the bench with the case that is to be taken, and the flasks it was filled from
  const cold = (x, z, along, n) => { const g = grp(), l = n * 0.9, y = F[4]; for (let i = 0; i < n; i++) { const q = -l / 2 + (i + 0.5) * 0.9, px = x + (along ? 0 : q), pz = z + (along ? q : 0); P.box(g, '#d1d5d3', along ? 1.1 : 0.88, 2.3, along ? 0.88 : 1.1, px, y + 1.15, pz); for (const e of [-1, 1]) { const on = (a, b, w, h, d, c, o) => P.box(g, c, along ? d : w, h, along ? w : d, px + (along ? e * o : a), y + b, pz + (along ? a : e * o)); on(0, 1.05, 0.8, 1.86, 0.03, '#b7bcba', 0.555); on(0.33, 1.1, 0.03, 0.5, 0.05, COL.steel, 0.59); on(0, 2.13, 0.8, 0.2, 0.03, DARK, 0.555); on(-0.2, 2.13, 0.16, 0.07, 0.01, (i + e) % 4 ? '#5f8f9f' : '#9a4a35', 0.575); on(-0.15, 1.6, 0.18, 0.12, 0.004, '#c9c5b6', 0.573); } } stand(g, 0, 0); box(x, z, along ? 1.12 : l, 2.32, along ? l : 1.12, y); };
  for (const s of [-1, 1]) { for (const x of s > 0 ? [2.6, 16, 18.9] : [2.6, 10.2, 14, 17.8]) cold(s * x, -16.4, 1, 6); for (const x of [10.4, 14, 17.6]) cold(s * x, 16, 1, 6); }
  { const g = grp(), y = F[4]; P.box(g, '#b7bcba', 1.9, 0.05, 0.85, 12, y + 0.92, -16.4); for (const a of [-0.88, 0.88]) for (const b of [-0.36, 0.36]) P.box(g, COL.steel, 0.05, 0.9, 0.05, 12 + a, y + 0.45, -16.4 + b); P.box(g, COL.steel, 1.75, 0.03, 0.7, 12, y + 0.25, -16.4); M.dewar(g, 10.7, y, -16.7); M.dewar(g, 10.75, y, -16.0, 0.8); M.dewar(g, 13.35, y, -16.45); P.box(g, DARK, 0.42, 0.3, 0.03, 12.68, y + 1.13, -16.6, 0, -0.4); P.box(g, '#c9c5b6', 0.22, 0.02, 0.3, 11.35, y + 0.956, -16.35, 0, 0.3); stand(g, 0, 0); box(12, -16.4, 1.95, 0.98, 0.9, y); box(10.72, -16.4, 0.6, 1.0, 1.2, y); box(13.35, -16.45, 0.6, 1.0, 0.6, y); L.vial = [12, y + 0.945, -16.19]; }  // the pumps: six of them, the mains they feed, and the three valves that hold back the sea
  { const g = grp(), y = F[5]; const pump = (x, z) => { M.pump(g, x, y, z, CLEAR); box(x, z, 2.6, 1.75, 1.4, y); };
    for (const s of [-1, 1]) for (const [x, z] of [[4.2, -18.4], [9.4, -18.4], [14.6, -18.4]]) pump(s * x, z);
    // the two mains along either wall: held to it every few metres, at each end a bend into the rock
    for (const s of [-1, 1]) for (const e of [0, 1]) { const c = e ? '#7f878a' : '#4c5a5a', mx = s * (HALL - T - 0.45), wx = s * (HALL - T), my = y + 3.1 + e * 0.72; R.rod(g, c, 0.3, [mx, my, -8.6], [mx, my, 8.6], 20); for (const b of [-1, 1]) { const q = K.add(g, new THREE.SphereGeometry(0.3, 20, 12), c, mx, my, b * 8.6); q.rotation.x = N / 2; R.rod(g, c, 0.3, [mx, my, b * 8.6], [wx, my, b * 8.6], 20); P.cyl(g, STEEL, 0.39, 0.39, 0.05, wx - s * 0.025, my, b * 8.6, 0, 0, N / 2, 24); } for (const b of [-6.9, -2.3, 2.3, 6.9]) { P.cyl(g, STEEL, 0.315, 0.315, 0.07, mx, my, b, N / 2, 0, 0, 20); P.box(g, STEEL, 0.45, 0.07, 0.07, mx + s * 0.225, my - 0.3, b); } }
    // the three valves that hold back the sea, each in a pipe of its own with room to stand before it
    for (const [x, z, yaw] of [[-HALL + T, 4.4, W1], [HALL - T, -4.4, E1], [-18.2, -HALL + T, 0]]) { const s = Math.sin(yaw), c = Math.cos(yaw), q = (o) => [x + s * o, z + c * o], side = Math.abs(s) > 0.5; M.seaValve(g, x, y, z, yaw, side ? 3.1 : CLEAR, side); const [bx, bz] = q(0.78), [wx, wz] = q(1.63), [px, pz] = q(2.35); box(bx, bz, side ? 1.56 : 0.95, 2.6, side ? 0.95 : 1.56, y); L.valves.push({ x: wx, y: y + 1.25, z: wz, yaw, foot: [px, pz] }); W.interiors.clear(X + px, Z + pz, 1.3, Y + y); }
    stand(g, 0, 0); }
  { const g = grp(), y = F[5]; for (const z of [-5.4, 6.4]) { M.strainer(g, -14.6, y, z, CLEAR); box(-14.6, z - 0.25, 1.2, 2.0, 1.7, y); } // (the pots that keep weed out of the pumps)
    for (const [z, n] of [[-4.6, 5], [5.5, 3]]) { M.switchgear(g, CORE + T, y, z, W1, n, CLEAR); box(CORE + T + 0.3, z, 0.62, 2.45, n * 0.8, y); } stand(g, 0, 0); }
  // power for all of it
  k.put(P.powerGen(true), 14.5, 2.2, N / 2, up + F[5]); box(14.5, 2.2, 1.7, 2.05, 3.6, F[5]); W.interiors.clear(X + 14.5, Z + 2.2, 3, Y + F[5]);
  // who is down there. Nobody in containment
  for (const q of [[-4, -7.8, 0], [7.8, 3, -W1], [-15, 2, E1], [14, 14.5, N * 0.8]]) post(...q, 'hazmat', F[0]);
  for (const q of [[-7.6, 5, W1], [7.7, -5.4, E1], [-6.5, -13.2, N], [8, -13, 0.3], [-15.5, -1.4, E1], [15, 13.6, 2.2]]) post(...q, q[0] > 7 ? 'guard' : 'hazmat', F[1]);
  for (const q of [[5.4, -12.2, 0], [-5.8, -12.4, 0], [-12.3, 4.8, E1], [6.8, 11.8, N], [7.8, 1, -W1]]) post(...q, 'hazmat', F[2]);
  for (const q of [[5.8, -12.3, 0], [9.2, -14.4, W1], [-6, 12.2, N], [-7.8, -4.4, E1], [12.3, -3, W1]]) post(...q, q[0] > 8 ? 'guard' : 'hazmat', F[4]);
  for (const q of [[-6, -13, 0], [6, -13, 0], [-14, -2, E1], [13.1, 3, W1], [0, 7.8, N], [7.9, -6.8, W1]]) post(...q, q[1] > 5 ? 'guard' : 'hazmat', F[5]);
  const loop = (i, l) => base.loops.push(l.map(([x, z]) => ({ x: X + x, y: Y + F[i], z: Z + z }))), all = [[-7.8, -7.8], [7.8, -7.8], [7.8, 7.8], [-7.8, 7.8]]; loop(1, all); loop(4, all.slice().reverse());
  for (const [x, z, yaw, i] of [[-19.6, 11, N, 0], [19.8, -11, 0, 1], [-19.8, -10.6, 0, 2], [19.8, 19.6, W1, 4], [2.6, 19.8, W1, 5]]) W.chestSpots.push({ pos: V(X + x, Y + F[i], Z + z), rot: yaw }); for (const [x, z, i] of [[-13, 6, 0], [13, -6, 0], [11.4, 6, 1], [-16, 12.4, 1], [1.6, 17, 1], [2, 13, 2], [-17, -7, 2], [-18, 2, 4], [1, 16, 4], [-1.6, 13, 5], [18, 13, 5]]) W.lootSpots.push(V(X + x, Y + F[i], Z + z));
}

// ---------------- what lives, moves and glows ----------------
const U = { uTime: { value: 0 }, uPx: { value: 900 }, uFar: { value: 60 }, uOn: { value: 1 } };
const glassMat = new THREE.MeshBasicMaterial({ color: '#a9c0c4', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
const lampMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, ...SHINE, uniforms: U,
  vertexShader: 'attribute vec3 tint; attribute vec2 how; uniform float uTime, uPx, uFar, uOn; varying vec3 vC; void main() { vec4 v = viewMatrix * vec4(position, 1.0); float d = length(v.xyz), k = how.y > 1.5 ? step(0.62, fract(uTime * 0.55 + position.x * 0.1)) : 1.0; vC = tint * k * (1.0 - smoothstep(uFar * 0.35, uFar * 1.6, d)) * smoothstep(0.2, 1.0, d); gl_Position = projectionMatrix * v; gl_Position.z -= 0.0006 * gl_Position.w; if (how.y > 1.5) { vec4 q = projectionMatrix * vec4(v.xyz * (1.0 - min(0.13 / d, 0.5)), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; } gl_PointSize = clamp(uPx * how.x / max(d, 0.4), 1.0, 220.0); }',
  fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, g = max(1.0 - r, 0.0); gl_FragColor = vec4(vC * (g * g * 0.5 + smoothstep(0.8, 1.0, g) * 1.1), 1.0);\n#include <finish_light>\n}' });
const waterMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { ...U, uCol: { value: new THREE.Color('#1c4a4a') } },
  vertexShader: 'varying vec3 vW, vV; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform float uTime, uOn; uniform vec3 uCol; varying vec3 vW, vV; float wv(vec2 p) { p += 0.45 * vec2(sin(p.y * 1.3 + uTime * 0.7), sin(p.x * 1.7 - uTime * 0.6)); mat2 m = mat2(0.8, 0.6, -0.6, 0.8); float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * sin(p.x * 1.9 + uTime * 1.3 + 1.5 * sin(p.y * 1.4 - uTime * 0.8)); p = m * p * 1.83; a *= 0.52; } return s; }
    void main() { float e = 0.08, a = wv(vW.xz); vec3 n = normalize(vec3((a - wv(vW.xz + vec2(e, 0.0))) * 0.5, 1.0, (a - wv(vW.xz + vec2(0.0, e))) * 0.5)), v = normalize(vV); float f = pow(1.0 - abs(dot(n, v)), 3.0), s = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(0.3, 1.0, 0.2)))), 60.0);
      vec3 c = uCol * (0.38 + 0.08 * a) * (0.35 + 0.65 * uOn) + vec3(0.3, 0.46, 0.46) * f * (0.25 + 0.75 * uOn) + vec3(0.9, 1.0, 1.0) * s * uOn; gl_FragColor = vec4(c, 0.62 + 0.3 * f);
      #include <finish_plain>
    }` });

export class Lab {
  constructor(W, p, L) {
    this.W = W; this.p = p; this.root = new THREE.Group(); this.root.position.set(X, Y, Z); this.root.visible = false; W.scene.add(this.root); this.t = 0; this.hatch = 0; this.hatchUp = false;
    this.lock = { y: LOCK[3], to: 0, outer: 1, inner: 0 }; this.flood = null; this.full = false; this.valves = [];
    const add = (o, at = this.root) => { at.add(o); return o; }, group = (g, at = this.root) => { const p = g.position.clone(), r = g.rotation.clone(); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); const m = new THREE.Mesh(bakeGeometry(g), vertexMat); m.position.copy(p); m.rotation.copy(r); return add(m, at); }; // (all of one thing in one piece)
    // the glass of the cells and the showers (x0, x1, y0, y1, z; or across: x, null, y0, y1, z0, z1), and the signs
    { const gs = L.glass.map(([a, b, y0, y1, z0, z1]) => (b === null ? new THREE.PlaneGeometry(z1 - z0, y1 - y0).rotateY(N / 2).translate(a, (y0 + y1) / 2, (z0 + z1) / 2) : new THREE.PlaneGeometry(b - a, y1 - y0).translate((a + b) / 2, (y0 + y1) / 2, z0))); this.glass = add(new THREE.Mesh(mergeGeometries(gs), glassMat)); this.glass.renderOrder = 60; }
    { const gs = L.signs.map(([n, x, y, z, yaw, w, h, round]) => M.signGeometry(n, w, h, round || 0).rotateY(yaw).translate(x, y, z)); this.signs = add(new THREE.Mesh(mergeGeometries(gs), roomLit(new THREE.MeshLambertMaterial({ map: M.signSheet() })))); }
    // small lamps, seen as points of light
    { const g = new THREE.BufferGeometry(), G = L.glow; g.setAttribute('position', new THREE.Float32BufferAttribute(G.flatMap((l) => [X + l[0], Y + l[1], Z + l[2]]), 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(G.flatMap((l) => l.slice(3, 6)), 3)); g.setAttribute('how', new THREE.Float32BufferAttribute(G.flatMap((l) => l.slice(6, 8)), 2)); this.lamps = new THREE.Points(g, lampMat); this.lamps.frustumCulled = false; this.lamps.renderOrder = 63; W.scene.add(this.lamps); }
    // the water in the lock and in the station
    const pane = (w, d, x, z) => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-N / 2), waterMat)); m.position.set(x, 0, z); m.renderOrder = 61; m.visible = false; return m; };
    this.lockTop = pane(LOCK[1] - LOCK[0], LOCK[5] - LOCK[4], 0, (LOCK[4] + LOCK[5]) / 2); this.floodTop = pane(HALL * 2 - T * 2, HALL * 2 - T * 2, 0, 0);
    // doors: the hatch, the lock's two
    const lit = new THREE.MeshBasicMaterial({ color: '#ff5a2a' }), solid = (x0, x1, y, y1, z0, z1) => { const c = { type: 'box', kind: 'static', keep: true, surf: 'metal', minX: X + x0, maxX: X + x1, minY: Y + y, maxY: Y + y1, minZ: Z + z0, maxZ: Z + z1 }; W.physics.add(c); return c; };
    { const q = new THREE.Group(), v = new THREE.Group(); M.seaHatch(q); K.add(v, new THREE.TorusGeometry(0.42, 0.04, 8, 28).rotateX(N / 2), RED); for (const a of [0, 1, 2]) P.box(v, RED, 0.8, 0.035, 0.05, 0, 0, 0, 0, a * N / 3); q.position.set(0, 0.42, 20.15); v.position.set(0, 0.5, -1.45); this.lid = group(q); this.wheel = group(v, this.lid); this.lidC = solid(-1.4, 1.4, 0.3, 0.75, 17.25, 20.15); this.spin = 0; this.latch = 0; this.hub = V(X, Y + 0.92, Z + 18.7); }
    const leaf = (w, h, z) => { const g = new THREE.Group(); M.seaDoor(g, w, h); g.position.set(0, FLOORS[0], z); return group(g); };
    this.outer = leaf(2.6, 2.5, 15.36); this.outerC = solid(-1.3, 1.3, FLOORS[0], FLOORS[0] + 2.5, 15.24, 15.48); this.inner = leaf(2.4, 2.6, CORE); this.innerC = solid(-1.2, 1.2, FLOORS[0], FLOORS[0] + 2.6, CORE - 0.1, CORE + 0.1);
    this.beacon = add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.12), lit)); this.beacon.position.set(0, FLOORS[0] + 2.95, CORE + T + 0.08); this.beacon2 = add(this.beacon.clone()); this.beacon2.position.z = CORE - T - 0.08;
    // the valves' wheels, the case with the samples
    L.valves.forEach((v, i) => { const g = new THREE.Group(); M.valveWheel(g, RED); g.position.set(v.x, v.y, v.z); g.rotation.set(0, v.yaw, 0); this.valves.push({ g: group(g), k: 0, pos: V(X + v.foot[0], Y + FLOORS[5], Z + v.foot[1]), top: V(X + v.x, Y + v.y, Z + v.z), yaw: v.yaw, spin: 0, gone: false }); });
    { const OD = '#4d5338', EDGE = '#434930', FOAM = '#26282a', g = new THREE.Group(), lid = new THREE.Group(), c = this.kit = { k: 0, l: [0, 0], t: 0, at: -9, taken: false, latch: [], vial: [] }; // (open at the top, foam in it with a hole for each vial; the lid hinged at the back)
      P.box(g, OD, 0.54, 0.02, 0.38, 0, 0.01, 0); for (const s of [-1, 1]) { P.box(g, OD, 0.54, 0.125, 0.014, 0, 0.0825, s * 0.183); P.box(g, OD, 0.014, 0.125, 0.352, s * 0.263, 0.0825, 0); P.box(g, EDGE, 0.56, 0.014, 0.012, 0, 0.128, s * 0.196); for (const e of [-1, 1]) P.box(g, EDGE, 0.05, 0.12, 0.05, s * 0.25, 0.07, e * 0.17); }
      P.box(g, FOAM, 0.512, 0.085, 0.352, 0, KIT.foam - 0.0425, 0); for (const x of KIT.slot) P.cyl(g, '#0b0c0d', 0.021, 0.021, 0.002, x, KIT.foam + 0.001, KIT.z, 0, 0, 0, 16); P.box(g, '#0f1011', 0.36, 0.002, 0.11, 0, KIT.foam + 0.001, -0.09); P.box(g, '#c9c5b6', 0.3, 0.012, 0.09, 0, KIT.foam + 0.007, -0.09); P.box(g, DARK, 0.16, 0.022, 0.024, 0, 0.075, 0.2);
      P.box(lid, OD, 0.54, 0.014, 0.38, 0, 0.051, 0.19); for (const s of [-1, 1]) { P.box(lid, OD, 0.54, 0.044, 0.014, 0, 0.022, 0.19 + s * 0.183); P.box(lid, OD, 0.014, 0.044, 0.352, s * 0.263, 0.022, 0.19); } P.box(lid, FOAM, 0.512, 0.012, 0.352, 0, 0.038, 0.19); P.box(lid, YEL, 0.2, 0.004, 0.14, 0, 0.06, 0.19); P.box(lid, DARK, 0.09, 0.006, 0.09, 0, 0.0605, 0.19, 0, N / 4);
      g.position.set(...L.vial); this.vial = group(g); lid.position.set(0, 0.146, -0.19); c.lid = group(lid, this.vial);
      for (const s of [1, -1]) { const q = new THREE.Group(); P.box(q, COL.steel, 0.05, 0.062, 0.01, 0, 0.031, 0); q.position.set(s * 0.16, 0.118, 0.209); c.latch.push(group(q, this.vial)); }
      KIT.slot.forEach((x, i) => { const q = new THREE.Group(); sampleVial(q, i, 0, 0, 0); q.position.set(x, KIT.foam - 0.052, KIT.z); c.vial.push(group(q, this.vial)); });
      c.point = (v) => { this.vial.updateWorldMatrix(true, false); return this.vial.localToWorld(v); }; c.edge = (v, s) => { c.lid.updateWorldMatrix(true, false); return c.lid.localToWorld(v.set(s * 0.17, 0.03, 0.385)); }; } // the case
    this.panel = V(X - 2.7, Y + FLOORS[0], Z + 11.55); this.call = V(X + 1.9, Y + FLOORS[0], Z + CORE - 0.85); { const g = new THREE.Group(); P.box(g, '#d8d2b8', 0.4, 0.6, 0.1, 0, 1.35, 0); P.box(g, DARK, 0.28, 0.2, 0.03, 0, 1.48, -0.055); g.position.set(1.9, FLOORS[0], CORE - T - 0.05); group(g); }
    this.mouth = V(X, Y + 0.42, Z + 18.7);
    const own = this; this.task = { kind: 'flood', label: 'Open the three sea valves', reach: 1.7, pos: this.valves[0].pos, get goal() { return own.flood ? own.mouth : null; }, done: false, parts: this.valves, get after() { return p.base.tasks.find((t) => t !== own.task && !t.done); }, set after(v) {}, todo() { return own.valves.filter((q) => !q.gone); }, place(q) { own.turn(q); }, wreck() { for (const q of own.valves) { q.gone = true; q.k = 1; } own.full = true; own.flood = { y: LOCK[3], at: 0 }; own.hatchUp = true; }, restore() { own.dry(); } };
  }
  // At the case with the samples: he steps up to it, and it is heard as he works (gear.js KIT, healanim.js samples). False until he stands right
  unpack(pl, t, dt) {
    const c = this.kit, g = this.g, x = X + this.vial.position.x - 0.16, z = Z + this.vial.position.z + KIT.stand, dx = x - pl.pos.x, dz = z - pl.pos.z, d = Math.hypot(dx, dz), s = Math.min(1, 1.9 * dt / Math.max(d, 1e-3));
    pl.pos.x += dx * s; pl.pos.z += dz * s; pl.vel.x = pl.vel.z = 0; pl.crouch = false; pl.workAt = g.time; pl.workYaw = -0.24; c.at = g.time; if (d > 0.14 || Math.abs(Math.sin((pl.bodyYaw + 0.24) / 2)) > 0.12) { c.t = 0; return false; } c.t = t;
    const A = g.audio, on = (a) => t >= a && t - dt < a, tick = () => buzz(8, { kind: 'tap', pri: 0 }); for (const a of KIT.latch) if (on(a)) { A.charge('switch', pl.pos, 0.9); tick(); } if (on(KIT.lid)) A.charge('pouch', pl.pos, 0.35); if (on(KIT.pouch)) A.charge('pouch', pl.pos, 0.8);
    for (const i of [0, 1, 2]) { const a = KIT.from + i * KIT.each; if (on(a + KIT.grab)) { A.charge('key', pl.pos, 0.8); tick(); } if (on(a + KIT.drop)) A.cloth(); } if (on(KIT.shut)) A.velcro(); if (on(KIT.stow + 0.2)) A.charge('pouch', pl.pos, 0.7); return true;
  }
  dry() { for (const q of this.valves) { q.gone = false; q.k = 0; q.spin = 0; } this.flood = null; this.full = false; this.hatchUp = false; Object.assign(this.lock, { y: LOCK[3], to: 0 }); }
  turn(q) { if (q.gone) return; q.gone = true; const n = this.valves.filter((v) => v.gone).length; if (n === 3 && !this.flood) { this.flood = { y: FLOORS[5], at: SURGE }; this.told = -1; } }
  get flooding() { return !!this.flood && !this.full; }

  // How high the water stands there, or nothing if it is dry (world.js waterLevel). Undefined: not in here at all
  level(x, z, y) {
    if (y === undefined || !near(x, z)) return undefined; const p = _p; p.x = x; p.y = y; p.z = z;
    if (inLock(p)) { if (this.flood && this.flood.at <= 0 && this.flood.y > LOCK[2] && !this.full) return Y + Math.max(this.lock.y, this.flood.y); if (this.full || this.lock.y >= LOCK[3] - 0.02) return SEA; return this.lock.y <= LOCK[2] + 0.03 ? -Infinity : Y + this.lock.y; }
    if (inWay(p)) return SEA; if (!inStation(p)) return undefined;
    if (this.full) return SEA; if (!this.flood || this.flood.at > 0) return -Infinity; const l = Y + this.flood.y; return l < y - 3 ? -Infinity : l;
  }
  // is there a ceiling between him and the water's surface? Then he is under water, whether he meant to dive or not
  roofed(a, level) { const p = a.pos; if (level === -Infinity || !below(p.x, p.y, p.z)) return false; const u = Math.abs(p.x - X), v = Math.abs(p.z - Z), roof = inLock(p) ? LOCK[3] : FLOORS[floorOf(p.y)] + CLEAR; return level - Y > roof - 0.45 && (inLock(p) || Math.max(u, v) > WELL || floorOf(p.y) === 0); }

  // Whatever he can do here with his hands: the hatch, the lock. True if there was something (player.js, campaign.js)
  use(pl, dt, input) {
    const g = this.g; if (!g || !pl.alive || !near(pl.pos.x, pl.pos.z, 10) || pl.pos.y > SEA - 4) { return false; }
    const hud = g.hud, at = (v, r, h = 2) => Math.hypot(pl.pos.x - v.x, pl.pos.z - v.z) < r && Math.abs(pl.pos.y - v.y) < h, K1 = this.lock, busy = K1.to; let job = null;
    if (!this.hatchUp && at(this.mouth, 3, 2.6)) job = { k: 'hatch', label: 'Open the hatch', doing: 'Opening the hatch', time: 2.6, go: () => { this.hatchUp = true; this.latch = 0.8; say(g, 'Hatch is open. Down the shaft, Reaper.'); } };
    else if (!this.flood && inLock(pl.pos) && !busy) { const wet = K1.y > LOCK[2] + 0.1; job = { k: 'lock', label: wet ? 'Seal the lock and pump it dry' : 'Seal the lock and let the sea in', doing: wet ? 'Starting the pumps' : 'Opening the lock to the sea', time: 1.4, go: () => { K1.to = wet ? -1 : 1; K1.t = 0; this.fetch(g); } }; }
    else if (!this.flood && K1.y > LOCK[2] + 0.1 && !busy && inStation(pl.pos) && at(this.call, 1.7)) job = { k: 'call', label: 'Pump the lock dry', doing: 'Calling the lock', time: 1.2, go: () => { K1.to = -1; K1.t = 0; } };
    if (busy && inLock(pl.pos)) { hud.prompt(K1.to < 0 ? 'The water is being pumped out' : 'The lock is filling: get ready to swim'); this.hold = 0; return true; }
    if (!job) { if (this.hold) { hud.progress(null); this.hold = 0; } return false; } if (this.job !== job.k) { this.job = job.k; this.hold = 0; }
    hud.prompt(`<b>Hold E</b> ${job.label}`); if (!input.down('KeyE')) { if (this.hold) hud.progress(null); this.hold = 0; return true; }
    const was = this.hold || 0; this.hold = was + dt; if (Math.floor(this.hold / 0.45) !== Math.floor(was / 0.45)) { g.audio.lock('bite', pl.pos, 0.8); buzz(10, { kind: 'tap', pri: 0 }); }
    if (job.k === 'hatch') { // he lies in the water over the edge of the lid that lifts, both hands on the wheel
      const k = 1 - Math.exp(-5 * dt); pl.vel.multiplyScalar(1 - k); _m.set(X, Y + HOVER[0], Z + 18.7 - HOVER[1]); pl.pos.lerp(_m, k * 0.8); this.grip(pl, 'spin', this, this.hub, false, Math.PI, 0.42, dt);
    }
    hud.progress(job.doing, this.hold / job.time); if (this.hold < job.time) return true; hud.progress(null); this.hold = 0; job.go(); g.audio.lock('strain', pl.pos, 1.3); buzz(30, { kind: 'tap', pri: 1 }); return true;
  }
  // His hands on a wheel, going round with it (character.js onWheel). o[key]: how far it has been turned; up: it stands upright in front of him
  grip(pl, key, o, c, up, yaw, r, dt) { this.turnV = damp(this.turnV || 0, 2.2, 5, dt); o[key] += this.turnV * dt; this.turnAt = this.g.time; pl.workAt = this.g.time; pl.workYaw = yaw; const G = pl.grip || (pl.grip = {}); G.c = c; G.up = up; G.yaw = yaw; G.r = r; G.turn = o[key]; G.at = this.g.time; }
  // whoever is with him comes through the lock with him
  fetch(g) { const m = g.mate; if (!m || !m.on || inLock(m.pos)) return; const p = g.player.pos, s = p.x > X ? -1 : 1; m.pos.set(p.x + s * 1.5, p.y, clamp(p.z, Z + LOCK[4] + 0.8, Z + LOCK[5] - 0.8)); m.vel.set(0, 0, 0); if (m.trail) m.trail.length = 0; if (m.crumbs) m.crumbs.length = 0; }
  // what is to be done next, for the orange marks: [thing, where]
  marks(pl) {
    const C = this.p.base, T = C.tasks, open = (k) => T.find((t) => t.kind === k && !t.done), out = [];
    if (this.flooding || this.full) { if (!this.task.done) out.push([this, V(X, Y + 1.2, Z + 18.7)]); return out; }
    if (!this.hatchUp) out.push([this.lid, _m.copy(this.mouth).setY(Y + 1.1).clone()]); else if (pl.under && !inStation(pl.pos)) out.push([this.panel, this.panel.clone().setY(Y + FLOORS[0] + 1.55).setX(X - 3.15)]);
    if (inStation(pl.pos)) { if (!open('hack') && !open('sample')) for (const q of this.valves) if (!q.gone) out.push([q, q.top]); }
    const s = open('sample'); if (s && inStation(pl.pos) && this.g.time - this.kit.at > 0.2) out.push([s, V(this.vial.position.x + X, this.vial.position.y + Y + 0.3, this.vial.position.z + Z)]); return out;
  }
  zone(p) { return zone(p); }
  close(p) { return near(p.x, p.z, -50); } // over the raft or in under it: the teammate swims where the player swam
  tight(p) { return zone(p) !== '' || (Math.abs(p.x - X) < 4 && Math.abs(p.z - Z - 18.7) < 4 && p.y < Y + 3); }
  // the way in for who is in the water over it, and the way out for who has let the sea in: diamonds on the screen
  pins(pl) {
    if (this.g && this.g.campaign.focus() !== this.p.base) return []; const wet = pl.under || pl.swimming, d = pl.pos.distanceTo(this.mouth);
    if (this.flood && !this.task.done) return [[this.out || (this.out = this.mouth.clone().setY(Y + 2)), 'out']];
    if (this.task.done || !wet || d > 95 || inStation(pl.pos) || inLock(pl.pos)) return []; return inWay(pl.pos, 0.6) ? [[this.panel, 'lock']] : [[this.mouth, 'hatch']];
  }

  update(dt, g) {
    this.g = g; if (!this.hung && this.W.houses.some((h) => h.tint)) { this.hung = true; const s = this.signs.geometry; s.translate(X, Y, Z); this.W.markIndoor(s); s.translate(-X, -Y, -Z); s.computeBoundingBox(); s.computeBoundingSphere(); } // (each sign has the light of the room it hangs in, and none when the power is out)
    const pl = g.player, c = g.camera.position, by = near(c.x, c.z, 60); this.lamps.visible = by; const under = by && c.y < SEA + 1; this.root.visible = under; if (!by && !this.flooding) return;
    if (g.campaign.level && near(c.x, c.z, 45) && (this.gridT = (this.gridT || 0) - dt) <= 0) { this.gridT = 0.5; const L = this.p.base.grid.levels, i = FLOORS.findIndex((_, q) => !L[q]); if (i >= 0) g.campaign.level(this.p.base.grid, i); } // (their ways about, a floor at a time as he comes near)
    this.t += dt; U.uTime.value = this.t % 3000; U.uPx.value = g.renderer.domElement.height; U.uFar.value = g.scene.fog.far; const on = this.p.power !== false && !(this.flood && this.flood.y > FLOORS[2]); U.uOn.value = damp(U.uOn.value, on ? 1 : 0.08, 3, dt); glassMat.color.setRGB(0.4, 0.52, 0.54).multiplyScalar(0.1 + 0.9 * U.uOn.value);
    const F = c.y < Y + FLOORS[0] + CLEAR ? floorOf(c.y) : -1; this.glass.visible = F >= 1 && F <= 4; this.signs.visible = F >= 0;
    // the case: the latches flip, the lid goes up and stays up; let go of too soon, it falls shut again
    { const c = this.kit, at = g.time - c.at < 0.15 ? c.t : -1, to = (o, k, on, s) => clamp(o[k] + (on ? dt : -dt) / s, 0, 1); this.vial.visible = F >= 3 && F <= 5;
      for (const i of [0, 1]) { c.l[i] = to(c.l, i, c.taken || at > KIT.latch[i], 0.09); c.latch[i].rotation.x = c.l[i] * 2.5; } c.k = to(c, 'k', c.taken || at > KIT.lid, 0.42); c.lid.rotation.x = -1.82 * smoothstep(0, 1, c.k); c.vial.forEach((v, i) => { v.visible = !c.taken && !(at > KIT.from + i * KIT.each + KIT.grab) && c.k > 0; }); }
    // the hatch
    if (g.time - (this.turnAt ?? -9) > 0.1) this.turnV = 0;
    // (the latch lets go; whoever is over the lid backs off it before it comes up)
    if (this.latch > 0) { this.latch -= dt; if (pl.under && Math.abs(pl.pos.x - X) < 2 && pl.pos.y < Y + 4 && pl.pos.z > Z + 16.1 && pl.pos.z < Z + 20) { pl.vel.set(0, 0, 0); pl.pos.z -= 3 * dt * smoothstep(0, 0.25, 0.8 - this.latch); } }
    this.hatch = clamp(this.hatch + (this.hatchUp ? (this.latch > 0 ? 0 : dt / 1.8) : -dt), 0, 1); this.lid.rotation.x = smoothstep(0, 1, this.hatch) * 1.85; this.wheel.rotation.y = this.spin; this.solid(this.lidC, this.hatch < 0.4);
    // the lock: both doors shut, then the water goes, then the other door
    const K1 = this.lock; if (this.full) { K1.outer = K1.inner = 1; K1.y = LOCK[3]; K1.to = 0; } else {
      const wet = K1.y > LOCK[2] + 0.05, wantO = !K1.to && wet && K1.y > LOCK[3] - 0.05, wantI = !K1.to && !wet; K1.outer = clamp(K1.outer + (wantO ? dt : -dt) / 1.6, 0, 1); K1.inner = clamp(K1.inner + (wantI ? dt : -dt) / 1.6, 0, 1);
      if (K1.to && !K1.outer && !K1.inner) { const was = K1.t; K1.t += dt; if (Math.floor(was / 2.2) !== Math.floor(K1.t / 2.2)) g.audio.wade(this.panel); K1.y = clamp(K1.y + K1.to * dt * 0.62, LOCK[2], LOCK[3]); if (K1.y === LOCK[2] || K1.y === LOCK[3]) { const down = K1.to < 0; K1.to = 0; g.audio.lock('strain', this.panel, 1.5); if (down && !this.in) { this.in = true; say(g, 'Dry. Gun up. They do not get many visitors.'); } } }
    }
    this.outer.position.y = FLOORS[0] + smoothstep(0, 1, K1.outer) * 2.48; this.inner.position.y = FLOORS[0] + smoothstep(0, 1, K1.inner) * 2.58; this.solid(this.outerC, K1.outer < 0.75); this.solid(this.innerC, K1.inner < 0.75);
    this.outer.visible = K1.outer < 0.99; this.inner.visible = K1.inner < 0.99; this.beacon.material.color.set(K1.to ? (this.t % 0.8 < 0.4 ? '#ffae2a' : '#3a2408') : K1.y > LOCK[2] + 0.05 ? '#ff4a22' : '#4dff8a');
    this.lockTop.visible = K1.y > LOCK[2] + 0.04 && K1.y < LOCK[3] - 0.02 && !pl.under; this.lockTop.position.y = K1.y;
    for (const q of this.valves) { if (q.gone && q.k < 1) { q.k = Math.min(1, q.k + dt / 1.2); q.spin += 2.2 * (1 - q.k) * dt; } q.g.rotation.z = q.spin; } // (let go of, it runs on a little)
    const inside = pl.alive && inStation(pl.pos), fl = floorOf(pl.pos.y);
    this.pour(dt, g, inside, fl);
  }
  solid(c, on) { const P1 = this.W.physics; if (on && !c.alive) P1.add(c); else if (!on && c.alive) P1.remove(c); }
  // The sea comes in: up through one floor after another, the lamps go, whoever is still down there is lost
  pour(dt, g, inside, fl) {
    const f = this.flood, pl = g.player; this.floodTop.visible = !!f && !this.full && f.at <= 0 && !pl.under; if (!f) return;
    if ((this.full || f.y > FLOORS[2]) && this.p.power !== false) { this.p.powerDead = true; g.campaign.setPower(this.p, false); }
    if (!this.full) {
      if (f.at > 0) { f.at -= dt; if (this.told < 0) { this.told = 0; g.hud.banner('THE SEA IS COMING IN', '#8fd8e6'); say(g, 'All three are open. Up the stairs, or let the water carry you. Go!', 5); } if (f.at <= 0) g.player.shakeT = Math.max(g.player.shakeT || 0, 1.2); }
      else {
        f.y += POUR * dt; this.floodTop.position.y = f.y; const n = Math.floor((f.y - FLOORS[5]) / RISE); if (n > this.told) { this.told = n; if (inside) pl.shakeT = Math.max(pl.shakeT || 0, 0.3); if (n === 3) say(g, 'Lights are going. Keep swimming up.'); }
        if ((this.rush = (this.rush || 0) - dt) <= 0) { this.rush = 1.7; if (inside || inLock(pl.pos)) g.audio.wade(pl.pos); }
        for (const s of this.p.base.group.members) if (s.alive && inStation(s.pos) && s.pos.y - Y + 1.3 < f.y) s.die(null, 'drown');
        if (f.y >= LOCK[3] - 0.1) { this.full = true; g.hud.toast('The lock has given way. Out through the shaft', 4); }
      }
    }
    if (this.full && !this.task.done && (!pl.alive || !(inStation(pl.pos) || inLock(pl.pos) || inWay(pl.pos)))) g.campaign.finish(this.task);
  }
  // the air in there, and what is left of the light when the water is on its way (main.js, after everything else that has a say in it)
  haze(dt, g) {
    const c = g.camera.position, in1 = below(c.x, c.y, c.z) && !g.player.under; if (!in1) return; const A = AIR[inLock(c) ? 0 : floorOf(c.y)], fog = g.scene.fog;
    _c.set(A[2]).multiplyScalar(lerp(0.12, 0.42, U.uOn.value)); fog.color.copy(_c); fog.near = A[0]; fog.far = A[1]; U.uFar.value = fog.far;
  }
}
const _p = { x: 0, y: 0, z: 0 }, _c = new THREE.Color(), _m = V(0, 0, 0);
