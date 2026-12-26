// Hollow Point: what bases.js does not lay out by itself. The eastern half of its yard is the concrete roof of a bunker (hollow.js says where
// the rock is cut away for it): two operations rooms, the commander's, a hall of missiles, an armoury, stores, bunks, a mess and the
// plant that runs it all, along two tunnels with cross passages, so that there is always a second way round. In by the ramp from the
// gate, by the stairs in the hut or down the air shaft from the roof, or from the beach through the cliff.
import * as THREE from 'three';
import * as P from './props.js';
import * as R from './rigparts.js';
import { CEIL, DROP, FLOOR, RAMP, SEAWAY } from './hollow.js';

const { COL } = P, N = Math.PI, E = 1.4; // (E: how clear a doorway is kept)
const WALL = '#a7a498', BAND = '#5f6b5a', LINE = '#c79a2c', ROOF = '#ab9d7f', HATCH = '#3f4447';
// the rooms: x0, x1, z0, z1 (the middles of the walls round them), what they are, which way their door is (rot), how wide it is
const ROOMS = [
  [25, 40.5, -42.5, -23, 'toc', 3, 2.2], [25, 40.5, -23, -13, 'command', 3, 1.8], [25, 40.5, -13, -2.5, 'berths', 3, 1.8], [25, 40.5, 2.5, 25, 'stores', 3, 3.4], [25, 45, 30, 42.5, 'signals', 2, 2.2],
  [6, 20.5, -42.5, -29.5, 'plant', 1, 1.8], [6, 20.5, -29.5, -19, 'armoury', 1, 1.8], [6, 20.5, -19, -7.5, 'vault', 1, 1.8], [6, 20.5, 7.5, 18, 'canteen', 1, 1.8], [6, 20.5, 18, 30, 'vault', 1, 2.6], [6, 20.5, 30, 42.5, 'sickbay', 1, 1.8],
  // the hall behind the great doors, and the tunnels
  [6, 20.5, -7.5, 7.5, 'bay', 1, 4], [20.5, 25, -42.5, -21, 'tunnel', 0, 3.2], [20.5, 25, -21, -2.5, 'tunnel', 0, 3.2], [20.5, 25, -2.5, 2.5, 'passage', 0, 3.2], [20.5, 25, 2.5, 25, 'tunnel', 0, 3.2], [20.5, 25, 25, 30, 'passage', 0, 3.2], [20.5, 25, 30, 42.5, 'tunnel', 2, 3.2],
  [25, 40.5, -2.5, 2.5, 'tunnel', 1, 4], [25, 40.5, 25, 30, 'tunnel', 1, 4], [40.5, 45, -42.5, -21, 'tunnel', 0, 3.2], [40.5, 45, -21, 2.5, 'tunnel', 0, 3.2], [40.5, 45, 2.5, 25, 'tunnel', 0, 3.2], [40.5, 45, 25, 30, 'passage', 2, 3.2],
];
const LINES = { x: [6, 20.5, 25, 40.5, 45], z: [-42.5, -29.5, -23, -21, -19, -13, -7.5, -2.5, 2.5, 7.5, 18, 25, 30, 42.5] };

function missile() { // seven metres of it on its trolley, along x, its nose to the west
  const g = new THREE.Group(), y = 1.12, S = '#8d9188', D = '#565c50';
  P.cyl(g, S, 0.4, 0.4, 4.3, 0.35, y, 0, 0, 0, N / 2, 22); P.cyl(g, D, 0.4, 0.4, 0.5, -2.05, y, 0, 0, 0, N / 2, 22); P.cyl(g, S, 0.4, 0.2, 0.75, -2.67, y, 0, 0, 0, -N / 2 + N, 22); P.cyl(g, '#2f3336', 0.2, 0.02, 0.6, -3.34, y, 0, 0, 0, N / 2, 18);
  for (const x of [-1.72, -0.4, 1.2, 2.4]) P.cyl(g, x === -1.72 ? COL.yellow : D, 0.408, 0.408, 0.07, x, y, 0, 0, 0, N / 2, 22);
  P.cyl(g, '#2b2d2f', 0.3, 0.36, 0.3, 2.64, y, 0, 0, 0, N / 2, 18);
  for (const a of [N / 4, 3 * N / 4, 5 * N / 4, 7 * N / 4]) { P.box(g, D, 0.8, 0.62, 0.03, 2.05, y + Math.cos(a) * 0.62, Math.sin(a) * 0.62, a); P.box(g, D, 0.42, 0.34, 0.025, -0.95, y + Math.cos(a) * 0.52, Math.sin(a) * 0.52, a); }
  for (const s of [-1, 1]) P.box(g, COL.greyDark, 4.6, 0.12, 0.1, 0.2, 0.42, s * 0.38);
  for (const x of [-1.7, 0.1, 1.9]) { P.box(g, COL.yellow, 0.16, 0.34, 0.9, x, 0.6, 0); P.box(g, COL.black, 0.18, 0.05, 0.86, x, 0.77, 0); for (const s of [-1, 1]) { P.box(g, COL.greyDark, 0.1, 0.2, 0.1, x, 0.32, s * 0.38); P.cyl(g, COL.tire, 0.15, 0.15, 0.1, x, 0.15, s * 0.46, N / 2, 0, 0, 14); } }
  P.box(g, COL.greyDark, 1.0, 0.05, 0.05, -2.6, 0.42, 0); return g;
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
  const rooms = ROOMS.map(([x0, x1, z0, z1, use, rot, door]) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, odd = rot & 1, w = odd ? z1 - z0 : x1 - x0, d = odd ? x1 - x0 : z1 - z0, tunnel = use === 'tunnel' || use === 'passage' || use === 'bay';
    block(tunnel ? '#77766f' : use === 'toc' || use === 'signals' || use === 'command' ? '#7b7f7e' : '#86847b', x0, x1, FLOOR - 0.35, FLOOR, z0, z1); block('#b3b1a8', x0 + 0.25, x1 - 0.25, CEIL - 0.03, CEIL + 0.02, z0 + 0.25, z1 - 0.25, false);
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
  // the missiles, two and two, with room to turn a trolley between them
  const m = [5.6, 8.9, 17.3, 21.6].map((z) => { const t = target('stores', 'Destroy the missiles', missile(), 32.6, z, 0, 12, FLOOR); t.pos.y = y0 + FLOOR; t.own = [solid(32.4, z, 6.6, 1.6, 1.15, FLOOR)]; return t; }); together(m);
  { const g = grp(); for (const z of [7.25, 19.45]) P.box(g, COL.yellow, 7.2, 0.004, 0.09, 32.6, FLOOR + 0.002, z); P.box(g, COL.yellow, 0.16, 0.3, 21.6, 32.6, CEIL - 0.25, 13.75); P.box(g, '#4d5254', 0.7, 0.4, 0.8, 32.6, CEIL - 0.6, 13.4); P.cyl(g, COL.black, 0.02, 0.02, 0.7, 32.6, CEIL - 1.1, 13.4, 0, 0, 0, 6); W.tag(() => W.model({ x: X, y: y0, z: Z, rot: 0 }, g)); } // (the hoist on its beam)
  put(P.powerGen(), 9.4, -34.2, N / 2, FLOOR); solid(9.4, -34.2, 1.7, 2.05, 3.6, FLOOR);
  { const g = grp(); for (const [x, z] of [[15.6, -31.2], [13.6, -31.2]]) { P.cyl(g, '#6f7c84', 0.7, 0.7, 2.5, x, FLOOR + 1.3, z, 0, 0, 0, 24); P.cyl(g, '#59646b', 0.74, 0.74, 0.1, x, FLOOR + 0.4, z, 0, 0, 0, 24); P.cyl(g, '#59646b', 0.74, 0.74, 0.1, x, FLOOR + 2.1, z, 0, 0, 0, 24); P.cyl(g, '#7f878a', 0.09, 0.09, 1.3, x, CEIL - 0.7, z, 0, 0, 0, 10); round(x, z, 0.72, FLOOR + 2.6); } W.tag(() => W.model({ x: X, y: y0, z: Z, rot: 0 }, g)); } // water, for the men and the engine

  // the stairs up to the hut on the roof, and the ladder up the air shaft
  const sx = 8.9, sz = 40.6, run = 8, up = -FLOOR, n = 26; put(R.stairs(up, run, 1.7, n), sx, sz, 0, FLOOR);
  for (let i = 0; i < n; i++) ph.add({ type: 'box', kind: 'static', surf: 'metal', keep: true, tread: true, minX: X + sx - 0.85, maxX: X + sx + 0.85, minY: y0 + FLOOR + Math.max(0, up * (i + 1) / n - 0.7), maxY: y0 + FLOOR + up * (i + 1) / n, minZ: Z + sz - run * (i + 1) / n, maxZ: Z + sz - run * i / n });
  ph.flight(X + sx - 0.85, X + sx + 0.85, Z + sz, run, y0 + FLOOR, up, n); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) solid(sx + s * 0.9, sz - run * (i + 0.5) / 8, 0.08, 1.0, run / 8, FLOOR + up * (i + 0.5) / 8 + 0.1).banister = true;
  W.interiors.clear(X + sx, Z + 41.4, 1.3); W.interiors.clear(X + 11, Z + 40.6, 1.2); W.interiors.clear(X + 13, Z - 40.6, 1.5);
  const lx = 13, lz = -41.95; { const g = grp(); for (const s of [-1, 1]) P.box(g, COL.yellow, 0.05, -FLOOR + 1.0, 0.08, lx + s * 0.28, FLOOR + (-FLOOR + 1.0) / 2, lz); for (let y = FLOOR + 0.35; y < 0; y += 0.4) P.box(g, COL.steel, 0.56, 0.04, 0.04, lx, y, lz); put(g, 0, 0); }
  W.ladders.push({ x: X + lx, z: Z + lz, nx: 0, nz: 1, rung0: y0 + FLOOR + 0.35, top: y0 + 0.02, r: 0.8, minY: y0 + FLOOR - 0.5, maxY: y0 + 0.3 });

  // who is down there, and what lies about
  const F = FLOOR, W1 = N / 2, E1 = -N / 2; // (facing west, facing east)
  base.boss = { x: X + 36.6, y: y0 + F, z: Z - 18.6, yaw: W1 }; post(29.4, -15.6, W1, 'detail', F);
  for (const q of [[9.5, 1.6, W1], [17.9, 1.2, W1], [28.0, -34.8, 0.4], [36.4, -27.4, N * 0.75], [30.2, -8.6, 2.2], [28.2, 16.2, 0.6], [37.8, 12.6, W1], [12.6, 14.6, E1], [22.7, 38.2, 0], [31.2, 37.4, N], [42.8, 28.6, E1], [12.2, -24.6, E1], [42.8, -36.4, N], [16.2, -36.8, E1]]) post(...q, 'guard', F);
  post(54, 25.2, E1, 'guard', F - 0.1); post(58, 30, E1, 'guard', F - 0.1);
  for (const [x, z, yaw] of [[7.0, -20.2, E1], [8.0, 8.6, N], [38.8, -41.4, N], [43.8, 31.2, W1], [39.4, -14.2, W1]]) chest(x, z, yaw, F); for (const [x, z] of [[9, -26], [16.5, -21.4], [18, -10], [13.2, -13.3], [38.6, 4], [27.4, 23.4], [39.2, -11.4], [14, 27.8], [27, 40.6], [15, 41.2], [29, -21.8], [43.6, 6]]) loot(x, z, F);
  // (its lights are hung by interiors.js; what was put up here on its own, with it)
  for (let i = first; i < W.culled.length; i++) W.culled[i].deep = true; W._deep = false;

  // ---------------- the roof, and the cuttings down to the doors ----------------
  { const xs = [2.5, 7.9, 9.9, 12.4, 13.6, 25, 36, 47.5], zs = [-45, -42, -40.6, -22, 0, 22, 32.6, 38, 45], hole = (x, z) => (x > 7.9 && x < 9.9 && z > 32.6 && z < 38) || (x > 12.4 && x < 13.6 && z > -42 && z < -40.6);
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) if (!hole((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)) block(ROOF, xs[i], xs[i + 1], CEIL, 0.02, zs[j], zs[j + 1]);
    (W.decks || (W.decks = [])).push({ minX: X + 2.5, maxX: X + 47.5, minZ: Z - 45, maxZ: Z + 45, y: y0, under: true }); }
  const cut = -DROP - 0.6;
  for (const s of [-1, 1]) { const zz = s < 0 ? [-7.7, -4.6] : [4.6, 7.7], rim = s < 0 ? [-4.9, -4.6] : [4.6, 4.9];
    block(ROOF, RAMP.x0, 2.5, cut, 0.08, ...zz); block(ROOF, 2.5, 5, cut, CEIL, ...zz); block('#968a70', RAMP.x0, 2.8, 0.08, 1.0, ...rim); block(COL.steel, RAMP.x0, 2.8, 1.0, 1.05, rim[0] - 0.03, rim[1] + 0.03, false); block(LINE, RAMP.x0, 2.5, -0.35, -0.2, s < 0 ? -4.6 : 4.59, s < 0 ? -4.59 : 4.6, false);
    for (let x = 46; x < SEAWAY.wall; x += 2.5) { const e = Math.min(x < 47 ? 47.5 : x + 2.5, SEAWAY.wall), o = SEAWAY.z + s * 7.6, h = x < 47 ? CEIL : Math.max(W.heightAt(X + x, Z + o), W.heightAt(X + e, Z + o)) - y0 + 0.06, z2 = s < 0 ? [SEAWAY.z - 7.7, SEAWAY.z - 4.6] : [SEAWAY.z + 4.6, SEAWAY.z + 7.7]; block(ROOF, x, e, cut - 2, h, ...z2); if (x < 47) x = 45; else if (h > -2) block('#968a70', x, e, h, h + 0.9, ...(s < 0 ? [z2[1] - 0.3, z2[1]] : [z2[0], z2[0] + 0.3])); } }
  block('#968a70', 2.5, 2.8, 0.02, 1.0, -4.6, 4.6); block(LINE, 2.47, 2.5, -0.5, -0.1, -4.6, 4.6, false); for (let i = 0; i < 8; i++) block(COL.black, 2.46, 2.47, -0.5, -0.1, -4.3 + i * 1.15, -3.75 + i * 1.15, false);
  { const L = Math.hypot(RAMP.x1 - RAMP.x0, DROP), a = Math.atan2(DROP, RAMP.x1 - RAMP.x0); W.fmesh(f0, new THREE.BoxGeometry(L, 0.3, 9.2), (RAMP.x0 + RAMP.x1) / 2 - Math.sin(a) * 0.11, -DROP / 2 - Math.cos(a) * 0.11, 0, P.paint('#8f8670'), 0, 0, -a); block('#8f8670', 5, 6, FLOOR - 0.35, FLOOR - 0.01, -3, 3); block('#8f8670', 46, 60, -DROP - 0.4, -DROP + 0.04, SEAWAY.z - 4.6, SEAWAY.z + 4.6, false); }
  const clear = (x0, x1, z0, z1) => W.footprints.push({ minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1 }); clear(-17, 3.4, -8.4, 8.4); clear(6.6, 11.2, 28, 39.5); clear(11, 15, -46, -38.6); clear(26, 41, -9, 9); clear(46, 74, 18.5, 36.5);
  W._floor = y0;

  // ---- on the roof: the stair hut, the shaft's hood, air for the rooms below, and the aerials ----
  { const c = '#a8977a', H = 2.75, w = (x0, x1, z0, z1, y = 0, y1 = H) => block(c, x0, x1, y + 0.02, y1, z0, z1); w(7.3, 7.6, 30, 38.6); w(10.2, 10.5, 30, 38.6); w(7.6, 10.2, 38.3, 38.6); w(7.6, 8.2, 30, 30.3); w(9.6, 10.2, 30, 30.3); w(8.2, 9.6, 30, 30.3, 2.2);
    block('#8d7f63', 7.0, 10.8, H, H + 0.25, 29.7, 38.9); block(HATCH, 8.14, 8.24, 0.02, 2.2, 29.95, 30.35, false); block(HATCH, 9.56, 9.66, 0.02, 2.2, 29.95, 30.35, false); block(COL.steel, 9.58, 9.64, 0.05, 2.15, 28.65, 29.94, true, 'metal'); (W.covers || (W.covers = [])).push({ minX: X + 7.3, maxX: X + 10.5, minZ: Z + 30, maxZ: Z + 38.6, y0: y0 - 1, top: y0 + H }); }
  { const g = grp(); for (const x of [12.15, 13.85]) for (const z of [-42.2, -40.3]) P.box(g, COL.greyDark, 0.09, 2.3, 0.09, x, 1.15, z); P.box(g, COL.greyDark, 2.1, 0.08, 2.3, 13, 2.34, -41.25); for (let i = 0; i < 5; i++) P.box(g, '#5b6164', 1.7, 0.05, 0.16, 13, 1.2 + i * 0.22, -40.27, 0.5); W.tag(() => W.model({ x: X, y: y0, z: Z, rot: 0 }, g)); block('#968a70', 12.1, 12.4, 0.02, 0.95, -42, -40.3); block('#968a70', 13.6, 13.9, 0.02, 0.95, -42, -40.3); block('#968a70', 12.4, 13.6, 0.02, 0.95, -40.6, -40.3); }
  for (const [x, z] of [[32, -34], [33, 17], [15, -24], [15, 22], [30, 37]]) { const g = grp(); P.box(g, '#9b9d96', 2.2, 1.0, 1.7, 0, 0.62, 0); P.box(g, COL.greyDark, 2.3, 0.12, 1.8, 0, 0.06, 0); for (const q of [-0.5, 0.5]) { P.cyl(g, COL.black, 0.42, 0.42, 0.06, q, 1.15, 0, 0, 0, 0, 18); P.cyl(g, '#6f7577', 0.46, 0.46, 0.05, q, 1.12, 0, 0, 0, 0, 18); } for (let i = 0; i < 6; i++) P.box(g, '#6f7577', 1.9, 0.05, 0.03, 0, 0.3 + i * 0.13, 0.86); P.cyl(g, '#8a8f8c', 0.22, 0.22, 0.9, 1.5, 0.45, 0, 0, 0, 0, 14); P.cyl(g, '#8a8f8c', 0.36, 0.3, 0.16, 1.5, 0.95, 0, 0, 0, 0, 14); put(g, x, z); solid(x + 0.2, z, 2.9, 1.15, 1.8); }
  const dishes = [[30.5, -4.6, 0.5], [36.6, -4.2, -0.4], [31.2, 4.6, 1.0]].map(([x, z, yaw]) => { const t = target('array', 'Destroy the satellite dishes', P.dish(), x, z, yaw, 9); t.own = [solid(x, z, 2.7, 1.5, 3)]; return t; }); together(dishes);
  put(P.mast(13), 37, 5, 0); round(37, 5, 0.8, 13); bags(34, -8.2, 3, 0); bags(27.6, 0, 3, N / 2); bags(41.2, 0, 3, N / 2);
  for (const [x, z, yaw] of [[25.4, -17, 0.3], [38, 27, 2.4], [20.4, 10, W1]]) { base.posts.push({ x: X + x, z: Z + z, y: y0 + 0.02, yaw, role: 'sniper', sweep: 1.0, beat: [[0, 0, 0], [3.4, 0, -0.9], [3.4, 3.2, 0.9]].map(([a, b, c]) => ({ x: X + x + a, z: Z + z + b, yaw: yaw + c })) }); clear(x - 1, x + 4.4, z - 1, z + 4.2); }
  for (const [x, z, yaw] of [[4.4, 9.4, N / 4], [4.4, -9.4, 3 * N / 4]]) { put(P.floodlight(6), x, z, yaw); round(x, z, 0.3, 6); lamp(x, z, yaw, 6); }
  // the lane in from the gate
  for (let x = -44; x < -16; x += 4) for (const o of [-1.95, 1.95]) box(o * x % 3 > 0 ? '#a29171' : '#998969', x, -0.3, o, 3.9, 0.335, 3.8, false);

  base.loops.push([[-41, 3], [-19, 4], [-19, 12], [-1, 13], [-1, 41], [-41, 41], [-41, 12], [-24, 0], [-41, -12], [-41, -41], [-1, -41], [-1, -13], [-19, -12], [-19, -4]].map(([x, z]) => ({ x: X + x, z: Z + z })));
  { const o = [[44, -53], [0, -53], [-53, -53], [-54, -14], [-54, 14], [-53, 53], [0, 53], [44, 53]]; base.loops.push([...o, ...o.slice(1, -1).reverse()].map(([x, z]) => ({ x: X + x, z: Z + z }))); }
  base.loops.push([[22.75, -10], [22.75, -38], [22.75, -10], [22.75, 0], [22.75, 15], [22.75, 27.5], [42.75, 27.5], [42.75, 12], [42.75, 0], [42.75, -34], [42.75, 0], [33, 0], [14, 0.4], [22.75, 0]].map(([x, z]) => ({ x: X + x, y: y0 + F, z: Z + z })));
  base.sirenAt = [-18, 11]; W._floor = was ?? y0;
  return rooms;
}