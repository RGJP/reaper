// Hollow Point: what bases.js does not lay out by itself. The eastern half of its yard is the concrete roof of a bunker (hollow.js says where
// the rock is cut away for it): two operations rooms, the commander's, a depot of weapons nobody knows, an armoury, stores, bunks, a mess and the
// plant that runs it all, along two tunnels with cross passages, so that there is always a second way round. In by the ramp from the
// gate, ten metres down between its walls, by the two flights of stairs in the hut or down the air shaft from the roof, or from the beach
// through the cliff.
import * as THREE from 'three';
import * as P from './props.js';
import * as R from './rigparts.js';
import { tagging } from './beacons.js';
import { CEIL, DROP, FLOOR, LOBBY, MID, RAMP, SEAWAY } from './hollow.js';

const { COL } = P, N = Math.PI, E = 1.4; // (E: how clear a doorway is kept)
const WALL = '#a7a498', BAND = '#5f6b5a', LINE = '#c79a2c', ROOF = '#ab9d7f', HATCH = '#3f4447';
// the rooms: x0, x1, z0, z1 (the middles of the walls round them), what they are, which way their door is (rot), how wide it is
const ROOMS = [
  [25, 40.5, -42.5, -23, 'toc', 3, 2.2], [25, 40.5, -23, -13, 'command', 3, 1.8], [25, 40.5, -13, -2.5, 'berths', 3, 1.8], [25, 40.5, 2.5, 25, 'stores', 3, 3.4], [25, 45, 30, 42.5, 'signals', 2, 2.2],
  [6, 20.5, -42.5, -29.5, 'plant', 1, 1.8], [6, 20.5, -29.5, -19, 'armoury', 1, 1.8], [6, 20.5, -19, -7.5, 'vault', 1, 1.8], [6, 20.5, 7.5, 18, 'canteen', 1, 1.8], [6, 20.5, 18, 30, 'vault', 1, 2.6], [LOBBY.x0 - 0.25, LOBBY.x1 + 0.25, LOBBY.z0 - 0.25, LOBBY.z1 + 0.25, 'landing', 2, 1.2] /* (over the next one: rooms.js) */, [6, 20.5, 30, 42.5, 'sickbay', 1, 1.8],
  // the hall behind the great doors, and the tunnels
  [6, 20.5, -7.5, 7.5, 'bay', 1, 4], [20.5, 25, -42.5, -21, 'tunnel', 0, 3.2], [20.5, 25, -21, -2.5, 'tunnel', 0, 3.2], [20.5, 25, -2.5, 2.5, 'passage', 0, 3.2], [20.5, 25, 2.5, 25, 'tunnel', 0, 3.2], [20.5, 25, 25, 30, 'passage', 0, 3.2], [20.5, 25, 30, 42.5, 'tunnel', 2, 3.2],
  [25, 40.5, -2.5, 2.5, 'tunnel', 1, 4], [25, 40.5, 25, 30, 'tunnel', 1, 4], [40.5, 45, -42.5, -21, 'tunnel', 0, 3.2], [40.5, 45, -21, 2.5, 'tunnel', 0, 3.2], [40.5, 45, 2.5, 25, 'tunnel', 0, 3.2], [40.5, 45, 25, 30, 'passage', 2, 3.2],
];
const HOLES = [[7.9, 9.9, 32.6, 38], [12.4, 13.6, -42, -40.6]]; // through the roof: the stairs, the air shaft
const LINES = { x: [6, 20.5, 25, 40.5, 45], z: [-42.5, -29.5, -23, -21, -19, -13, -7.5, -2.5, 2.5, 7.5, 18, 25, 30, 42.5] };

// ---- the cargo: weapons nobody has seen before, in transport cases without a maker's name ----
const CASE = '#2d3134', RIB = '#1f2224', FOAM = '#15171a', SHELL = '#c3c6c2', COPPER = '#a5673a', CELL = new THREE.MeshBasicMaterial({ color: '#7fe6da' }); // (CELL: what glows in them)
const skid = (g, w, d) => { for (const s of [-1, 0, 1]) P.box(g, COL.greyDark, 0.12, 0.1, d, s * (w / 2 - 0.1), 0.05, 0); P.box(g, '#5b6164', w, 0.05, d, 0, 0.125, 0); };
function sealed(g, y, w = 2.0, h = 0.46, d = 0.84, x = 0, z = 0) { // a sealed case: ribbed, latched, a grip at each end, a strip that shows it is alive
  P.box(g, CASE, w, h - 0.03, d, x, y + h / 2, z); P.box(g, RIB, w + 0.02, 0.025, d + 0.02, x, y + h * 0.62, z);
  for (let i = 0; i < 5; i++) { const q = x + (i - 2) * w * 0.215; P.box(g, RIB, 0.07, h - 0.01, d + 0.035, q, y + h / 2, z); }
  for (const s of [-1, 1]) { for (const e of [-1, 1]) for (const v of [0.05, h - 0.05]) P.box(g, '#4b5154', 0.12, 0.1, 0.12, x + s * (w / 2 - 0.045), y + v, z + e * (d / 2 - 0.045)); P.box(g, COL.steel, 0.03, 0.035, 0.3, x + s * (w / 2 + 0.035), y + h * 0.55, z); for (const e of [-1, 1]) P.box(g, COL.steel, 0.05, 0.03, 0.03, x + s * (w / 2 + 0.012), y + h * 0.55, z + e * 0.14); for (const e of [-1, 1]) P.box(g, COL.steel, 0.09, 0.11, 0.02, x + s * w * 0.32, y + h * 0.62, z + e * (d / 2 + 0.024)); }
  for (const e of [-1, 1]) { P.box(g, '#8f938f', 0.3, 0.12, 0.006, x + w * 0.107, y + h * 0.32, z + e * (d / 2 - 0.0005)); const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.006), CELL); m.position.set(x - w * 0.107, y + h * 0.32, z + e * d / 2); g.add(m); } // (the plate has been ground blank)
}
function oddGun(g, x, y, z, k = 1) { // what lies in the open one: pale shell, copper windings round a square barrel, a cell that glows
  const b = (c, w, h, d, dx, dy, dz, rz = 0) => P.box(g, c, w * k, h * k, d * k, x + dx * k, y + dy * k, z + dz * k, 0, 0, rz);
  b(SHELL, 0.52, 0.09, 0.15, 0.28, 0, 0); b(SHELL, 0.24, 0.08, 0.2, 0.42, 0, 0.09, 0); b(SHELL, 0.34, 0.07, 0.11, 0.66, 0, 0.03); b('#33383a', 0.62, 0.05, 0.06, -0.26, 0, -0.02); for (let i = 0; i < 8; i++) b(COPPER, 0.032, 0.085, 0.1, -0.03 - i * 0.062, 0, -0.02); b('#33383a', 0.09, 0.08, 0.1, -0.58, 0, -0.02); b('#23272a', 0.07, 0.06, 0.15, 0.3, 0, 0.16); b('#23272a', 0.26, 0.05, 0.05, 0.22, 0.02, -0.1);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.17 * k, 0.012 * k, 0.03 * k), CELL); m.position.set(x + 0.24 * k, y + 0.05 * k, z); g.add(m);
}
function opened(g, y, w = 2.0, d = 0.84) { // open: the lid up at the back, two of them bedded in foam
  P.box(g, CASE, w, 0.05, d, 0, y + 0.025, 0); for (const s of [-1, 1]) { P.box(g, CASE, w, 0.3, 0.05, 0, y + 0.15, s * (d / 2 - 0.025)); P.box(g, CASE, 0.05, 0.3, d - 0.1, s * (w / 2 - 0.025), y + 0.15, 0); P.box(g, COL.steel, 0.09, 0.09, 0.02, s * w * 0.32, y + 0.22, d / 2 + 0.01); } P.box(g, FOAM, w - 0.1, 0.17, d - 0.1, 0, y + 0.135, 0);
  oddGun(g, -0.1, y + 0.235, -0.17, 1.12); oddGun(g, 0.02, y + 0.235, 0.18, 1.12);
  const lid = new THREE.Group(); lid.position.set(0, y + 0.3, -d / 2 + 0.03); lid.rotation.x = -0.32; g.add(lid); P.box(lid, CASE, w, d - 0.08, 0.05, 0, (d - 0.08) / 2, 0); P.box(lid, FOAM, w - 0.12, d - 0.2, 0.05, 0, (d - 0.08) / 2, 0.045); for (const s of [-1, 0, 1]) P.box(lid, RIB, 0.07, d - 0.06, 0.03, s * w * 0.4, (d - 0.08) / 2, -0.035);
}
function pods(g, y) { // launch tubes, six-sided, stood in a rack
  for (const s of [-1, 1]) P.box(g, '#4b5154', 1.7, 0.08, 0.06, 0, y + 0.55, s * 0.34); for (const s of [-1, 1]) { P.box(g, '#4b5154', 0.06, 0.62, 0.74, s * 0.85, y + 0.31, 0); }
  for (const x of [-0.56, 0, 0.56]) { P.cyl(g, SHELL, 0.23, 0.23, 1.0, x, y + 0.5, 0, 0, 0, 0, 6); P.cyl(g, CASE, 0.245, 0.245, 0.16, x, y + 0.14, 0, 0, 0, 0, 6); P.cyl(g, CASE, 0.245, 0.245, 0.1, x, y + 0.82, 0, 0, 0, 0, 6); P.cyl(g, '#33383a', 0.15, 0.2, 0.09, x, y + 1.04, 0, 0, 0, 0, 6); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.234, 0.234, 0.018, 6), CELL); m.position.set(x, y + 0.7, 0); g.add(m); }
}
export function buildBunker(k) {
  const { W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, target, together, y0, f0 } = k, ph = W.physics, X = p.x, Z = p.z, grp = () => new THREE.Group();
  const first = W.culled.length, was = W._floor; W._floor = y0 + 1; W._deep = true; // (all of it is drawn only where some of it can be seen: hollow.js opensTo)
  // a block of concrete, solid, and beyond any charge (keep). y, y1: from the yard
  const block = (c, x0, x1, y, y1, z0, z1, hit = true, surf) => { W.fbox(f0, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, y1 - y, z1 - z0, P.paint(c), false); if (hit) ph.add({ type: 'box', kind: 'static', keep: true, ...(surf && { surf }), minX: X + x0, maxX: X + x1, minY: y0 + y, maxY: y0 + y1, minZ: Z + z0, maxZ: Z + z1 }); };
  // A wall at `at`, from a to b along x or z, t thick, with openings [middle, width, height] in it; cut where the walls of the rooms on either side
  // meet it, for each face of it has the light of one room.
  const wall = (along, at, a, b, holes = [], lo = 0.25, hi = 0.25, band = true) => {
    const put = (u, v, y, y1, c = WALL, out = 0, hit = true) => (along === 'z' ? block(c, at - lo - out, at + hi + out, y, y1, u, v, hit) : block(c, u, v, y, y1, at - lo - out, at + hi + out, hit));
    const run = (u, v) => { for (const q of [...LINES[along].filter((l) => l > u + 0.3 && l < v - 0.3), v]) { put(u, q, FLOOR - 0.3, CEIL); if (band) { put(u, q, FLOOR, FLOOR + 1.15, BAND, 0.012, false); put(u, q, FLOOR + 1.15, FLOOR + 1.2, LINE, 0.014, false); } u = q; } };
    for (const [c, w, h] of [...holes].sort((q, r) => q[0] - r[0])) {
      if (c - w / 2 > a + 0.02) run(a, c - w / 2); if (FLOOR + h < CEIL) put(c - w / 2, c + w / 2, FLOOR + h, CEIL); a = c + w / 2;
      // its frame of steel, and nothing is stood in the way of it
      const f = (u, v, y, y1) => (along === 'z' ? block(HATCH, at - lo - 0.05, at + hi + 0.05, y, y1, u, v, false) : block(HATCH, u, v, y, y1, at - lo - 0.05, at + hi + 0.05, false));
      f(c - w / 2 - 0.1, c - w / 2 + 0.04, FLOOR, FLOOR + h + 0.1); f(c + w / 2 - 0.04, c + w / 2 + 0.1, FLOOR, FLOOR + h + 0.1); f(c - w / 2 + 0.04, c + w / 2 - 0.04, FLOOR + h - 0.04, FLOOR + h + 0.1);
      for (const s of [-1, 1]) for (let q = -w / 2 + 0.4; q <= w / 2 - 0.39; q += Math.max(0.2, (w - 0.8) / 3)) { const o = at + s * 1.2; W.interiors.clear(X + (along === 'z' ? o : c + q), Z + (along === 'z' ? c + q : o), E - 0.2); }
    }
    if (b - a > 0.02) run(a, b);
  };

  // ---------------- the shell ----------------
  wall('z', 6, -43.5, 43.5, [[0, 6, 3.5]], 1, 0.25); wall('z', 45, -43.5, 43.5, [[SEAWAY.z, 3.6, 3.3]], 0.25, 1); for (const s of [-1, 1]) wall('x', s * 42.5, 6.25, 44.75, [], s < 0 ? 1 : 0.25, s < 0 ? 0.25 : 1);
  const D = 2.35; // a door's height
  wall('z', 20.5, -42.25, 42.25, [[-36, 1.8, D], [-24.25, 1.8, D], [-13.25, 1.8, D], [0, 4, 3.1], [12.75, 1.8, D], [24, 2.6, 2.6], [36.25, 1.8, D]]);
  wall('z', 25, -42.25, 42.25, [[-32.75, 2.2, D], [-18, 1.8, D], [-7.75, 1.8, D], [0, 4, 3.1], [13.75, 3.4, 2.9], [SEAWAY.z, 4, 3.1]]);
  wall('z', 40.5, -42.25, 29.75, [[-39.6, 1.3, D], [-18, 1.3, D], [0, 4, 3.1], [20, 2, D], [SEAWAY.z, 4, 3.1]]);
  for (const z of [-29.5, -19, -7.5, 7.5, 18, 30]) wall('x', z, 6.25, 20.25); for (const z of [-23, -13, -2.5, 2.5, 25]) wall('x', z, 25.25, 40.25); wall('x', 30, 25.25, 44.75, [[35, 2.2, D]]);
  for (const z of [-21, -2.5, 2.5, 25, 30]) wall('x', z, 20.75, 24.75, [[22.75, 3.2, 3.1]], 0.25, 0.25, false); for (const z of [-21, 2.5, 25]) wall('x', z, 40.75, 44.75, [[42.75, 3.2, 3.1]], 0.25, 0.25, false);
  // (the ceiling, open where the stairs and the ladder go up through it)
  const ceiling = (x0, x1, z0, z1, y = CEIL) => { const h = HOLES.find((q) => q[0] > x0 && q[1] < x1 && q[2] > z0 && q[3] < z1), one = (a, b, c, d) => block('#b3b1a8', a, b, y - 0.03, y + 0.02, c, d, false); if (!h) { one(x0, x1, z0, z1); return; } const [a, b, c, d] = [h[0] - 0.02, h[1] + 0.02, h[2] - 0.02, h[3] + 0.02]; one(x0, x1, z0, c); one(x0, x1, d, z1); one(x0, a, c, d); one(b, x1, c, d); };
  const rooms = ROOMS.map(([x0, x1, z0, z1, use, rot, door]) => {
    const up = use === 'landing', cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, odd = rot & 1, w = odd ? z1 - z0 : x1 - x0, d = odd ? x1 - x0 : z1 - z0, tunnel = use === 'tunnel' || use === 'passage' || use === 'bay';
    if (up) { ceiling(LOBBY.x0, LOBBY.x1, LOBBY.z0, LOBBY.z1, LOBBY.top); W.interiors.add({ x: X + cx, z: Z + cz, y: y0 + MID - 0.2, rot }, w, d, LOBBY.top - MID - 0.03, door, [], 'passage'); return { open: [], minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1, y0: y0 + MID - 1.2, top: y0 + LOBBY.top + 0.3, over: y0 + MID - 0.1, door: { x: X + 8.9, z: Z + 31, ox: 0, oz: -1, sx: 1, sz: 0, w: 1.2 }, poi: p, firm: true, deep: true }; }
    block(tunnel ? '#77766f' : use === 'toc' || use === 'signals' || use === 'command' ? '#7b7f7e' : '#86847b', x0, x1, FLOOR - 0.35, FLOOR, z0, z1); ceiling(x0 + 0.25, x1 - 0.25, z0 + 0.25, z1 - 0.25);
    W.interiors.add({ x: X + cx, z: Z + cz, y: y0 + FLOOR - 0.2, rot }, w, d, CEIL - FLOOR - 0.03, door, [], use);
    const [ox, oz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][rot], open = use === 'bay' ? [{ x: X + 6.4, y: y0 + FLOOR + 1.8, z: Z, area: 9, dir: 0 }] : x0 === 40.5 && z0 === 25 ? [{ x: X + 44.6, y: y0 + FLOOR + 1.7, z: Z + SEAWAY.z, area: 7, dir: 1 }] : [];
    return { open, minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1, y0: y0 + FLOOR - 1.2, top: y0 + CEIL + 0.3, door: { x: X + cx + ox * d / 2, z: Z + cz + oz * d / 2, ox, oz, sx: oz, sz: -ox, w: door }, poi: p, firm: true, deep: true };
  });

  // ---- the tunnels: ribs of steel, pipes and a cable tray along one side under the ceiling, drains and stripes on the floor ----
  const pipes = (along, at, a, b, side) => {
    const g = grp(), q = (o) => at + side * o, L = b - a, m = (a + b) / 2, bar = (c, w, h, o, y) => (along === 'z' ? P.box(g, c, w, h, L, q(o), y, m) : P.box(g, c, L, h, w, m, y, q(o))), tube = (c, r, o, y) => (along === 'z' ? P.cyl(g, c, r, r, L, q(o), y, m, N / 2, 0, 0, 10) : P.cyl(g, c, r, r, L, m, y, q(o), 0, 0, N / 2, 10)), Y = CEIL;
    tube('#9a5a2e', 0.075, 1.86, Y - 0.42); tube('#7f878a', 0.1, 1.84, Y - 0.68); tube('#7f878a', 0.05, 1.9, Y - 0.9); bar('#4d5254', 0.34, 0.03, -1.8, Y - 0.5); bar('#23262a', 0.22, 0.05, -1.8, Y - 0.465); for (const o of [-1.64, -1.96]) bar('#4d5254', 0.02, 0.08, o, Y - 0.46);
    for (let t = a + 1.2; t < b - 0.4; t += 2.6) for (const [o, w] of [[1.86, 0.28], [-1.8, 0.42]]) { const x = along === 'z' ? q(o) : t, z = along === 'z' ? t : q(o); P.box(g, '#3f4447', along === 'z' ? w : 0.05, 0.04, along === 'z' ? 0.05 : w, x, Y - (o > 0 ? 1.0 : 0.53), z); P.box(g, '#3f4447', 0.03, o > 0 ? 0.95 : 0.5, 0.03, along === 'z' ? q(o > 0 ? 1.74 : -1.62) : t, Y - (o > 0 ? 0.52 : 0.28), along === 'z' ? t : q(o > 0 ? 1.74 : -1.62)); }
    W._fine = true; g.updateMatrixWorld(true); W.tag(() => W.model({ x: X, y: y0, z: Z, rot: 0 }, g)); W._fine = false;
  };
  const ribs = (along, at, half, list) => { for (const t of list) { const b = (o0, o1, y, y1) => (along === 'z' ? block('#5b6164', at + o0, at + o1, y, y1, t - 0.09, t + 0.09, false) : block('#5b6164', t - 0.09, t + 0.09, y, y1, at + o0, at + o1, false)); b(-half, -half + 0.09, FLOOR, CEIL - 0.03); b(half - 0.09, half, FLOOR, CEIL - 0.03); b(-half + 0.09, half - 0.09, CEIL - 0.18, CEIL - 0.03); } };
  const every = (a, b, step) => { const n = Math.round((b - a) / step), out = []; for (let i = 1; i < n; i++) out.push(a + (b - a) * i / n); return out; };
  for (const [at, runs] of [[22.75, [[-42.25, -21.25], [-20.75, -2.75], [2.75, 24.75], [30.25, 42.25]]], [42.75, [[-42.25, -21.25], [-20.75, 2.25], [2.75, 24.75]]]]) for (const [a, b] of runs) {
    pipes('z', at, a, b, at > 30 ? 1 : -1); const doors = at > 30 ? [-39.6, -18, 0, 20] : [-36, -32.75, -24.25, -18, -13.25, -7.75, 12.75, 13.75, 24, 36.25]; ribs('z', at, 2, every(a, b, 4.4).filter((z) => !doors.some((d) => Math.abs(z - d) < (d === 13.75 || !d ? 2.2 : 1.6))));
    for (const s of [-1, 1]) block(LINE, at + s * 1.62 - 0.05, at + s * 1.62 + 0.05, FLOOR, FLOOR + 0.004, a, b, false);
  }
  for (const z of [0, SEAWAY.z]) { pipes('x', z, 25.25, 40.25, z ? 1 : -1); ribs('x', z, 2.25, every(25.25, 40.25, 5).filter((x) => !z || Math.abs(x - 35) > 1.4)); }

  // ---- the great doors, run back on their rails, and the smaller one in the cliff ----
  const leaf = (x, z, w, h, side) => { const g = grp(); P.box(g, '#5f655c', 0.32, h, w, 0, h / 2, 0); for (let i = 0; i < 4; i++) P.box(g, '#4b5149', 0.4, 0.14, w - 0.1, 0, 0.4 + i * (h - 0.8) / 3, 0); for (const q of [-1, 1]) P.box(g, '#4b5149', 0.4, h - 0.1, 0.16, 0, h / 2, q * (w / 2 - 0.1)); P.box(g, COL.yellow, 0.35, h - 0.3, 0.14, 0, h / 2, side * (w / 2 - 0.3)); for (let i = 0; i < 6; i++) P.box(g, COL.black, 0.36, 0.2, 0.145, 0, 0.45 + i * (h - 0.8) / 5, side * (w / 2 - 0.3)); W.tag(() => put(g, x, z, 0, FLOOR)); ph.add({ type: 'box', kind: 'static', surf: 'metal', keep: true, minX: X + x - 0.2, maxX: X + x + 0.2, minY: y0 + FLOOR, maxY: y0 + FLOOR + h, minZ: Z + z - w / 2, maxZ: Z + z + w / 2 }); };
  leaf(6.5, 4.72, 3.1, 3.55, -1); leaf(6.5, -4.72, 3.1, 3.55, 1); leaf(46.28, 30.7, 2.55, 3.3, -1); block(HATCH, 6.25, 6.75, FLOOR + 3.56, FLOOR + 3.7, -7.2, 7.2, false); block('#4d5254', 6.3, 6.7, FLOOR, FLOOR + 0.012, -7.2, 7.2, false);

  // ---------------- what stands in it (the rest: interiors.js) ----------------
  const thing = (g, x, z, w, h, d, yaw = 0) => { put(g, x, z, yaw, FLOOR); const t = Math.abs(Math.sin(yaw)) > 0.5; return solid(x, z, t ? d : w, h, t ? w : d, FLOOR); };
  { const t = P.jeep(COL.tan, COL.tanDark); put(t, 12.6, -4.9, -N / 2, FLOOR); solid(12.6, -4.9, P.JEEP.l, P.JEEP.h, P.JEEP.w, FLOOR); }
  { const s = (x, z, len, yaw) => { put(P.sandbags(len, 4), x, z, yaw, FLOOR); const t = Math.abs(Math.sin(yaw)) > 0.5; solid(x, z, t ? 0.5 : len, 1.0, t ? len : 0.5, FLOOR).surf = 'cloth'; }; s(16.4, 3.4, 2.6, N / 2); s(23.6, 27.5, 1.5, N / 2); s(42.75, -21.9, 1.3, 0); }
  const tx = 29.4, tz = -41.65; thing(P.console3(), tx, tz, 1.8, 1.1, 0.8);
  base.tasks.push({ kind: 'hack', label: 'Copy the war plans', pos: new THREE.Vector3(X + tx, y0 + FLOOR, Z + tz + 0.75), reach: 2.4, done: false, screen: { x: X + tx, y: y0 + FLOOR, z: Z + tz, yaw: 0 } });
  // the cargo: three lots of it to be tagged with a beacon each (beacons.js), and more of the same cases stood about
  const lot = (x, z, h, build) => { const g = grp(); skid(g, 2.1, 0.96); build(g); W.model({ x: X + x, y: y0 + FLOOR, z: Z + z, rot: 0 }, g); solid(x, z, 2.1, h, 0.96, FLOOR); };
  lot(33, 6.3, 1.05, (g) => { sealed(g, 0.15); sealed(g, 0.62, 1.9, 0.42, 0.8); }); lot(34.4, 13.75, 0.95, (g) => { sealed(g, 0.15); opened(g, 0.61); }); solid(34.4, 13.3, 2.0, 0.66, 0.3, FLOOR + 0.95); /* (its lid) */ lot(31.4, 21.2, 1.2, (g) => pods(g, 0.15));
  base.tasks.push(tagging(W, 'Tag the weapons cargo', [[33, 6.3, 1.045, 0.35, 0.16], [34.4, 13.75, 0.922, 0.86, 0.36], [31.4, 21.2, 1.24, 0, 0]].map(([x, z, h, dx, dz]) => ({ pos: new THREE.Vector3(X + x, y0 + FLOOR, Z + z), top: new THREE.Vector3(X + x + dx, y0 + FLOOR + h, Z + z + dz) }))));
  for (const [x, z, yaw, two] of [[29, 5.6, 0, 1], [36.9, 5.6, 0, 0], [35.6, 22.4, 0, 1], [28.4, 10.2, N / 2, 0]]) { const g = grp(); skid(g, 2.1, 0.96); sealed(g, 0.15); if (two) sealed(g, 0.61); thing(g, x, z, 2.1, two ? 1.07 : 0.61, 0.96, yaw); }
  { const g = grp(); P.box(g, COL.yellow, 0.16, 0.3, 21.6, 32.6, CEIL - 0.25, 13.75); P.box(g, '#4d5254', 0.7, 0.4, 0.8, 32.6, CEIL - 0.6, 10.4); P.cyl(g, COL.black, 0.02, 0.02, 0.7, 32.6, CEIL - 1.1, 10.4, 0, 0, 0, 6); W.tag(() => W.model({ x: X, y: y0, z: Z, rot: 0 }, g)); } // (the hoist on its beam)
  put(P.powerGen(), 9.4, -34.2, N / 2, FLOOR); solid(9.4, -34.2, 1.7, 2.05, 3.6, FLOOR);
  { const g = grp(); for (const [x, z] of [[15.6, -31.2], [13.6, -31.2]]) { P.cyl(g, '#6f7c84', 0.7, 0.7, 2.5, x, FLOOR + 1.3, z, 0, 0, 0, 24); P.cyl(g, '#59646b', 0.74, 0.74, 0.1, x, FLOOR + 0.4, z, 0, 0, 0, 24); P.cyl(g, '#59646b', 0.74, 0.74, 0.1, x, FLOOR + 2.1, z, 0, 0, 0, 24); P.cyl(g, '#7f878a', 0.09, 0.09, 1.3, x, CEIL - 0.7, z, 0, 0, 0, 10); ph.add({ type: 'cyl', kind: 'static', surf: 'metal', x: X + x, z: Z + z, r: 0.74, minY: y0 + FLOOR, maxY: y0 + FLOOR + 2.6 }); } W.tag(() => W.model({ x: X, y: y0, z: Z, rot: 0 }, g)); } // water, for the men and the engine

  // the stairs up to the hut on the roof, and the ladder up the air shaft
  const sx = 8.9, sz = 40.6, run = 8, n = 25; // (two flights, one over the other, with a landing between them: down one, back along the landing, down the next)
  for (const [foot, up] of [[FLOOR, MID - FLOOR], [MID, -MID]]) {
    put(R.stairs(up, run, 1.7, n), sx, sz, 0, foot);
    for (let i = 0; i < n; i++) ph.add({ type: 'box', kind: 'static', surf: 'metal', keep: true, tread: true, minX: X + sx - 0.85, maxX: X + sx + 0.85, minY: y0 + foot + Math.max(0, up * (i + 1) / n - 0.7), maxY: y0 + foot + up * (i + 1) / n, minZ: Z + sz - run * (i + 1) / n, maxZ: Z + sz - run * i / n });
    ph.flight(X + sx - 0.85, X + sx + 0.85, Z + sz, run, y0 + foot, up, n); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) solid(sx + s * 0.9, sz - run * (i + 0.5) / 8, 0.08, 1.0, run / 8, foot + up * (i + 0.5) / 8 + 0.1).banister = true;
  }
  { // the landing: a rail along the drop, the space under the upper flight closed off, sandbags for the man who watches it
    const g = grp(), rx = 10.0; for (const y of [0.55, 1.05]) P.box(g, COL.yellow, 0.05, 0.05, 5.1, rx, MID + y, 35.45); for (let i = 0; i < 5; i++) P.box(g, COL.yellow, 0.05, 1.05, 0.05, rx, MID + 0.525, 32.93 + i * 1.26); put(g, 0, 0); solid(rx, 35.45, 0.08, 1.08, 5.1, MID).surf = 'metal';
    block(HATCH, 7.95, 9.85, MID, MID + 1.2, 38.04, 38.12); for (const s of [-1, 1]) block(HATCH, sx + s * 0.9 - 0.02, sx + s * 0.9 + 0.02, MID, MID + 0.35, 38.12, 40.2, false);
    const { x0, x1, z0, z1 } = LOBBY; for (const [a, b, c, d] of [[x0, x1, z0, z0 + 0.012], [x0, x1, z1 - 0.012, z1], [x0, x0 + 0.012, z0 + 0.012, z1 - 0.012], [x1 - 0.012, x1, z0 + 0.012, z1 - 0.012]]) { block(BAND, a, b, MID, MID + 1.15, c, d, false); block(LINE, a, b, MID + 1.15, MID + 1.2, c, d, false); }
    put(P.sandbags(1.5, 4), 11.8, 39.4, 0, MID); solid(11.8, 39.4, 1.5, 1.0, 0.5, MID).surf = 'cloth'; post(11.7, 40.6, 0.25, 'perch', MID);
  }
  W.interiors.clear(X + sx, Z + 41.4, 1.3); W.interiors.clear(X + 11, Z + 40.6, 1.2); W.interiors.clear(X + 13, Z - 40.6, 1.5);
  const lx = 13, lz = -41.95; { const g = grp(); for (const s of [-1, 1]) P.box(g, COL.yellow, 0.05, -FLOOR + 1.0, 0.08, lx + s * 0.28, FLOOR + (-FLOOR + 1.0) / 2, lz); for (let y = FLOOR + 0.35; y < 0; y += 0.4) P.box(g, COL.steel, 0.56, 0.04, 0.04, lx, y, lz); put(g, 0, 0); }
  W.ladders.push({ x: X + lx, z: Z + lz, nx: 0, nz: 1, rung0: y0 + FLOOR + 0.35, top: y0 + 0.02, r: 0.8, minY: y0 + FLOOR - 0.5, maxY: y0 + 0.3 });

  // who is down there, and what lies about
  const F = FLOOR, W1 = N / 2, E1 = -N / 2; // (facing west, facing east)
  base.boss = { x: X + 36.6, y: y0 + F, z: Z - 18.6, yaw: W1 }; post(28.0, -17.8, W1, 'detail', F);
  for (const q of [[9.5, 1.6, W1], [17.9, 1.2, W1], [28.0, -34.8, 0.4], [36.4, -27.4, N * 0.75], [30.2, -8.6, 2.2], [28.2, 16.2, 0.6], [37.8, 12.6, W1], [12.6, 14.6, E1], [22.7, 38.2, 0], [31.2, 37.4, N], [42.8, 28.6, E1], [12.2, -24.6, E1], [42.8, -36.4, N], [16.2, -36.8, E1]]) post(...q, 'guard', F);
  post(56, 25.2, E1, 'guard', F - 0.1); post(62, 30, E1, 'guard', F - 0.1);
  for (const [x, z, yaw] of [[7.0, -20.2, E1], [8.0, 8.6, N], [38.8, -41.4, N], [43.8, 31.2, W1], [39.4, -14.2, W1]]) chest(x, z, yaw, F); for (const [x, z] of [[9, -26], [16.5, -21.4], [18, -10], [13.2, -13.3], [38.9, 6.2], [38.6, 15.6], [39.2, -11.4], [14, 27.8], [27, 40.6], [15, 41.2], [29, -21.8], [43.6, 6]]) loot(x, z, F);
  // (its lights are hung by interiors.js; what was put up here on its own, with it)
  for (let i = first; i < W.culled.length; i++) W.culled[i].deep = true; W._deep = false;

  // ---------------- the roof, and the cuttings down to the doors ----------------
  { const xs = [2.5, 7.6, 7.9, 9.9, 12.4, 12.6, 13.6, 25, 36, 47.5], zs = [-45, -42, -40.6, -22, 0, 22, 30.25, 32.6, 38, 42.25, 45], hall = (x, z, m = 0) => x > LOBBY.x0 - m && x < LOBBY.x1 + m && z > LOBBY.z0 - m && z < LOBBY.z1 + m, hole = (x, z) => HOLES.some((h) => x > h[0] && x < h[1] && z > h[2] && z < h[3]);
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      // (three layers of it: what is under the landing, what is round it, the yard over it all)
      const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2, near = x > 6 && x < 20 && z > 25, L = (c, y, y1) => block(c, xs[i], xs[i + 1], y, y1, zs[j], zs[j + 1]);
      if (!hole(x, z)) { L(near ? '#77766f' : ROOF, CEIL, MID); L(ROOF, LOBBY.top, 0.02); } if (!hall(x, z) && !hole(x, z)) L(near ? WALL : ROOF, MID, LOBBY.top);
    }
    W.covers = W.covers || []; (W.decks || (W.decks = [])).push({ minX: X + 2.5, maxX: X + 47.5, minZ: Z - 45, maxZ: Z + 45, y: y0, under: true }); }
  W.covers.push({ minX: X + 2.5, maxX: X + 47.5, minZ: Z - 45, maxZ: Z + 45, y0: y0 + FLOOR - 1, top: y0 - 0.05 }); // (no rain or dust under it, however many rooms there are)
  const cut = -DROP - 0.6;
  for (const s of [-1, 1]) { const zz = s < 0 ? [-7.7, -4.6] : [4.6, 7.7], rim = s < 0 ? [-4.9, -4.6] : [4.6, 4.9];
    block(ROOF, RAMP.x0, 2.5, cut, 0.08, ...zz); block(ROOF, 2.5, 5, cut, CEIL, ...zz); block('#968a70', RAMP.x0, 2.8, 0.08, 1.0, ...rim); block(COL.steel, RAMP.x0, 2.8, 1.0, 1.05, rim[0] - 0.03, rim[1] + 0.03, false); block(LINE, RAMP.x0, 2.5, -0.35, -0.2, s < 0 ? -4.6 : 4.59, s < 0 ? -4.59 : 4.6, false);
    for (let x = 46; x < SEAWAY.wall; x += 2.5) { const e = Math.min(x < 47 ? 47.5 : x + 2.5, SEAWAY.wall), o = SEAWAY.z + s * 7.6, h = x < 47 ? CEIL : Math.max(W.heightAt(X + x, Z + o), W.heightAt(X + e, Z + o)) - y0 + 0.06, z2 = s < 0 ? [SEAWAY.z - 7.7, SEAWAY.z - 4.6] : [SEAWAY.z + 4.6, SEAWAY.z + 7.7]; block(ROOF, x, e, cut - 2, h, ...z2); if (x < 47) x = 45; else if (h > -2) block('#968a70', x, e, h, h + 0.9, ...(s < 0 ? [z2[1] - 0.3, z2[1]] : [z2[0], z2[0] + 0.3])); } }
  block('#968a70', 2.5, 2.8, 0.02, 1.0, -4.6, 4.6); block(LINE, 2.47, 2.5, CEIL + 0.1, CEIL + 0.5, -4.6, 4.6, false); for (let i = 0; i < 8; i++) block(COL.black, 2.46, 2.47, CEIL + 0.1, CEIL + 0.5, -4.3 + i * 1.15, -3.75 + i * 1.15, false);
  { const L = Math.hypot(RAMP.x1 - RAMP.x0, DROP), a = Math.atan2(DROP, RAMP.x1 - RAMP.x0); W.fmesh(f0, new THREE.BoxGeometry(L, 0.3, 9.2), (RAMP.x0 + RAMP.x1) / 2 - Math.sin(a) * 0.11, -DROP / 2 - Math.cos(a) * 0.11, 0, P.paint('#8f8670'), 0, 0, -a); block('#8f8670', 5, 6, FLOOR - 0.35, FLOOR - 0.01, -3, 3); block('#77766f', 45, 46.02, FLOOR - 0.35, FLOOR - 0.012, SEAWAY.z - 1.8, SEAWAY.z + 1.8); block('#8f8670', 46, 60, -DROP - 0.4, -DROP + 0.04, SEAWAY.z - 4.6, SEAWAY.z + 4.6, false); }
  // piers down both walls of the ramp and of the way to the beach, and a lamp over the great doors' face
  for (const s of [-1, 1]) { for (let x = RAMP.x0 + 10; x < 2; x += 5) block('#968a70', x - 0.3, x + 0.3, cut, -0.4, s < 0 ? -4.6 : 4.42, s < 0 ? -4.42 : 4.6); for (let x = 52.5; x < 72; x += 5) block('#968a70', x - 0.3, x + 0.3, cut, -0.6, SEAWAY.z + (s < 0 ? -4.6 : 4.42), SEAWAY.z + (s < 0 ? -4.42 : 4.6)); }
  const clear = (x0, x1, z0, z1) => W.footprints.push({ minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1 }); clear(RAMP.x0 - 2, 3.4, -8.4, 8.4); clear(6.6, 11.2, 28, 39.5); clear(11, 15, -46, -38.6); clear(26, 41, -9, 9); clear(46, 88, 18.5, 36.5);
  W._floor = y0;

  // ---- on the roof: the stair hut, the shaft's hood, air for the rooms below, and the aerials ----
  { const c = '#a39d8c', H = 2.75, w = (x0, x1, z0, z1, y = 0, y1 = H) => block(c, x0, x1, y + 0.02, y1, z0, z1); w(7.3, 7.6, 30, 38.6); w(10.2, 10.5, 30, 38.6); w(7.6, 10.2, 38.3, 38.6); w(7.6, 8.2, 30, 30.3); w(9.6, 10.2, 30, 30.3); w(8.2, 9.6, 30, 30.3, 2.2);
    block('#8d7f63', 7.0, 10.8, H, H + 0.25, 29.7, 38.9); block(HATCH, 8.14, 8.24, 0.02, 2.2, 29.95, 30.35, false); block(HATCH, 9.56, 9.66, 0.02, 2.2, 29.95, 30.35, false); block(COL.steel, 9.58, 9.64, 0.05, 2.15, 28.65, 29.94, true, 'metal'); (W.covers || (W.covers = [])).push({ minX: X + 7.3, maxX: X + 10.5, minZ: Z + 30, maxZ: Z + 38.6, y0: y0 - 1, top: y0 + H }); }
  { const g = grp(); for (const x of [12.15, 13.85]) for (const z of [-42.2, -40.3]) P.box(g, COL.greyDark, 0.09, 2.3, 0.09, x, 1.15, z); P.box(g, COL.greyDark, 2.1, 0.08, 2.3, 13, 2.34, -41.25); for (let i = 0; i < 5; i++) P.box(g, '#5b6164', 1.7, 0.05, 0.16, 13, 1.2 + i * 0.22, -40.27, 0.5); W.tag(() => W.model({ x: X, y: y0, z: Z, rot: 0 }, g)); block('#968a70', 12.1, 12.4, 0.02, 0.95, -42, -40.3); block('#968a70', 13.6, 13.9, 0.02, 0.95, -42, -40.3); block('#968a70', 12.4, 13.6, 0.02, 0.95, -40.6, -40.3); }
  for (const [x, z] of [[32, -34], [33, 17], [15, -24], [15, 22], [30, 37]]) { const g = grp(); P.box(g, '#9b9d96', 2.2, 1.0, 1.7, 0, 0.62, 0); P.box(g, COL.greyDark, 2.3, 0.12, 1.8, 0, 0.06, 0); for (const q of [-0.5, 0.5]) { P.cyl(g, COL.black, 0.42, 0.42, 0.06, q, 1.15, 0, 0, 0, 0, 18); P.cyl(g, '#6f7577', 0.46, 0.46, 0.05, q, 1.12, 0, 0, 0, 0, 18); } for (let i = 0; i < 6; i++) P.box(g, '#6f7577', 1.9, 0.05, 0.03, 0, 0.3 + i * 0.13, 0.86); P.cyl(g, '#8a8f8c', 0.22, 0.22, 0.9, 1.5, 0.45, 0, 0, 0, 0, 14); P.cyl(g, '#8a8f8c', 0.36, 0.3, 0.16, 1.5, 0.95, 0, 0, 0, 0, 14); put(g, x, z); solid(x + 0.2, z, 2.9, 1.15, 1.8); }
  const dishes = [[30.5, -4.6, 0.5], [36.6, -4.2, -0.4], [31.2, 4.6, 1.0]].map(([x, z, yaw]) => { const t = target('array', 'Destroy the satellite dishes', P.dish(), x, z, yaw, 9); t.own = [solid(x, z, 2.7, 1.5, 3)]; return t; }); together(dishes);
  put(P.mast(13), 37, 5, 0); round(37, 5, 0.8, 13); bags(34, -8.2, 3, 0); bags(27.6, 0, 3, N / 2); bags(41.2, 0, 3, N / 2);
  for (const [x, z, yaw] of [[25.4, -17, 0.3], [38, 27, 2.4], [20.4, 10, W1]]) { base.posts.push({ x: X + x, z: Z + z, y: y0 + 0.02, yaw, role: 'sniper', sweep: 1.0, beat: [[0, 0, 0], [3.4, 0, -0.9], [3.4, 3.2, 0.9]].map(([a, b, c]) => ({ x: X + x + a, z: Z + z + b, yaw: yaw + c })) }); clear(x - 1, x + 4.4, z - 1, z + 4.2); }
  for (const [x, z, yaw] of [[4.4, 9.4, N / 4], [4.4, -9.4, 3 * N / 4]]) { put(P.floodlight(6), x, z, yaw); round(x, z, 0.3, 6); lamp(x, z, yaw, 6); }
  // the lane in from the gate
  for (let x = -44; x < RAMP.x0 - 1.9; x += 4) for (const o of [-1.95, 1.95]) box(o * x % 3 > 0 ? '#a29171' : '#998969', x, -0.3, o, 3.9, 0.335, 3.8, false);

  base.loops.push([[-41, 3], [-33, 5], [-19, 13], [-1, 13], [-1, 41], [-41, 41], [-41, 12], [-35, 0], [-41, -12], [-41, -41], [-1, -41], [-1, -13], [-19, -15], [-33, -5]].map(([x, z]) => ({ x: X + x, z: Z + z })));
  { const o = [[44, -53], [0, -53], [-53, -53], [-54, -14], [-54, 14], [-53, 53], [0, 53], [44, 53]]; base.loops.push([...o, ...o.slice(1, -1).reverse()].map(([x, z]) => ({ x: X + x, z: Z + z }))); }
  base.loops.push([[22.75, -10], [22.75, -38], [22.75, -10], [22.75, 0], [22.75, 15], [22.75, 27.5], [42.75, 27.5], [42.75, 12], [42.75, 0], [42.75, -34], [42.75, 0], [33, 0], [14, 0.4], [22.75, 0]].map(([x, z]) => ({ x: X + x, y: y0 + F, z: Z + z })));
  // where they make their stand when it comes to it, each with a way in to watch (campaign.js garrison)
  base.stands = [[17.4, 3.3, W1], [16.0, -5.3, W1], [24.1, -1.4, W1], [24.1, 1.7, W1], [22.4, 27.5, E1], [42.7, -23.0, N], [42.2, 22.6, N], [18.9, 36.2, W1], [16.6, -33.2, 0.45], [36.4, -27.2, W1], [30.6, -26.2, W1], [37.6, 10.4, W1], [36.8, 18.8, W1], [36.9, -7.8, W1], [10.2, -24.2, E1], [33.4, 33.4, N], [30.6, 0.9, W1]].map(([x, z, yaw]) => ({ x: X + x, y: y0 + F, z: Z + z, yaw }));
  base.sirenAt = [-18, 11]; W._floor = was ?? y0;
  return rooms;
}