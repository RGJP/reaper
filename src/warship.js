// CGV Shrike (shrike.js says where everything lies, shipkit.js what it is made of): the ship that feeds the island's garrison and keeps its
// waters. She lies at anchor with an engine open, half her crew ashore. Two ladders go up her stern. Inside: the hangar, a stores bay, three
// decks of three rooms each, joined by one stairwell, the bridge; and right aft of the bulkhead she breaks at, the
// engine room. Three charges there, on one clock, and she goes down in two halves, all of her, into forty-five metres of water.
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import * as R from './rigparts.js';
import { firePoint } from './rigmodels.js';
import * as M from './labkit.js';
import * as S from './shipkit.js';
import { GLOW } from './interiors.js';
import { cage as hoops } from './cage.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { hullGroup, motorGroup } from './boat.js';
import { mulberry32, clamp, smoothstep } from './util.js';
import { buzz } from './haptics.js';
import { AT, BACK, BEAM, BOW, BREAK, BAY, BRIDGE, AFT, CLEAR, DECKS, POWER, ENGINE, FRONT, HANGAR, HATCH, HOLD, HOLDWAY, HOUSE, IN, KEEL, LADDERS, LANE, LOBBY, LOWER, MAIN, OPENING, ASIDE, OPS, RISE, ROOF, SEA, SECOND, STAIRS, STERN, WALK, aboard, cellAt, indoors, wide } from './shrike.js';

const _hum = new THREE.Vector3(), { C } = S, { COL } = P, N = Math.PI, X = AT.x, Z = AT.z, T = 0.06, V = (x, y, z) => new THREE.Vector3(x, y, z), at3 = (x, y, z) => V(X + x, y, Z + z);
export const FUSE = 45; // seconds, for all three charges together
const LETHAL = 26, HURT = 70; // metres from her side
const TINT = { plain: [1.2, 1.24, 1.28], warm: [1.25, 1.15, 1.0], ops: [0.62, 0.72, 0.9], eng: [1.35, 1.27, 1.08] };
// the rooms of a deck, forward, middle, aft: x0, x1, z0, z1; what each is on every deck, and what the plates over the ways into it say
const ROOMS = { fore: [-IN, IN, FRONT, STAIRS[2]], waist: [-IN, LANE, STAIRS[2], STAIRS[3]], aft: [-IN, IN, STAIRS[3], BACK] };
const USE = [
  { fore: ['shmag', 'MAGAZINE'], waist: ['shdamage', 'DAMAGE CONTROL'], aft: ['shmess', 'MESS DECK'] },
  { fore: ['shberth', 'CREW BERTHING'], waist: ['shsick', 'SICK BAY'], aft: ['sharms', 'ARMOURY'] },
  { fore: ['shcomms', 'COMMUNICATIONS'], waist: ['shbrief', 'BRIEFING ROOM'], aft: ['shcic', 'OPERATIONS ROOM'] },
];
const LINO = [C.lino, C.lino1, C.lino2b];

export function buildWarship(k) {
  const { W, p, base, y0 } = k, ph = W.physics, f0 = { x: X, y: 0, z: Z, rot: 0 }, grp = () => new THREE.Group(), rooms = [];
  // (all of her goes into meshes of her own, a set for each half: World.part)
  W.aparts.push({ minX: X - 20, maxX: X + 20, minZ: Z + BREAK, maxZ: Z + STERN + 12, y: KEEL - 6, list: [], ship: true }, { minX: X - 20, maxX: X + 20, minZ: Z + BOW - 12, maxZ: Z + BREAK, y: KEEL - 6, list: [], ship: true }); const [AFT, FORE] = W.aparts.slice(-2);
  const hard = (x0, x1, y, y1, z0, z1, surf = 'metal', more) => ph.add({ type: 'box', kind: 'static', keep: true, surf, ...more, minX: X + x0, maxX: X + x1, minY: y, maxY: y1, minZ: Z + z0, maxZ: Z + z1 });
  const bar = (x0, x1, y, y1, z0, z1) => hard(x0, x1, y, y1, z0, z1, 'metal', { rail: true }); // (a railing: physics.js)
  const pole = (x, z, r, y, y1, surf = 'metal') => ph.add({ type: 'cyl', kind: 'static', keep: true, surf, x: X + x, z: Z + z, r, minY: y, maxY: y1 });
  const block = (c, x0, x1, y, y1, z0, z1, hit = true, surf) => { if (c) W.fbox(f0, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, y1 - y, z1 - z0, P.paint(c), false); return hit ? hard(x0, x1, y, y1, z0, z1, surf) : null; };
  const stand = (g, x, z, yaw = 0, y = MAIN) => W.tag(() => W.model({ x: X + x, y, z: Z + z, rot: 0 }, g, yaw));
  // a model and the block it is bumped into: w across, d deep as it stands before it is turned
  const place = (g, x, z, w, h, d, yaw = 0, y = MAIN, surf) => { stand(g, x, z, yaw, y); const t = Math.abs(Math.sin(yaw)) > 0.7, a = (t ? d : w) / 2, b = (t ? w : d) / 2; return hard(x - a, x + a, y, y + h, z - b, z + b, surf); };
  const still = (mesh, x, y, z, r, half, yaw = 0) => { mesh.position.set(X + x, y, Z + z); mesh.rotation.y = yaw; W.scene.add(mesh); const e = W.cull(mesh, X + x, Z + z, r); half.list.push(e); return e; };
  const SIGN = new THREE.MeshPhongMaterial({ map: S.plates(), shininess: 12, specular: 0x1c1c1c }), sign = (t, w, x, y, z, yaw) => W.fmesh(f0, W.isle ? null : S.plateGeo(t, w), x, y, z, SIGN, 0, yaw, 0);
  const post = (x, z, yaw, role, y, sweep = 0.55) => base.posts.push({ x: X + x, z: Z + z, y, yaw, role, sweep }), look = (dx, dz) => Math.atan2(-dx, -dz);
  const floor = (y, x0, x1, z0, z1) => W.decks.push({ minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1, y, under: true });
  const loot = (x, z, y) => W.lootSpots.push(at3(x, y, z));
  let tackle = null; const outside = (f) => { W._out = true; f(); W._out = false; }; // (what is seen from without: World.part does not sort it into her rooms)
  W.decks ||= []; const wasFloor = W._floor ?? null; W._floor = -1e9; // (nothing of hers rests on the sea bed)

  // ---------------- what one stands on, from the top down (World.floorAt takes the first that fits) ----------------
  const [sx0, sx1, sz0, sz1] = STAIRS, SOUTH = sz1 - 1.6, NORTH = sz0 + 2.2, FIN = IN + 0.4;
  const roofs = [[-10, 10, -26.4, -23], [-11.6, 11.6, -23, sz0], [-11.6, sx0, sz0, SOUTH], [sx1, 11.6, sz0, SOUTH], [-11.6, 11.6, SOUTH, 24]], cut = [[-IN, IN, FRONT, sz0], [-IN, sx0, sz0, SOUTH], [sx1, IN, sz0, SOUTH], [-IN, IN, SOUTH, BACK]];
  const [hx0, hx1, hz0, hz1] = HATCH, flight = [[-BEAM, BEAM, 24, hz0], [-BEAM, hx0, hz0, hz1], [hx1, BEAM, hz0, hz1], [-BEAM, BEAM, hz1, STERN]];
  const [ex0, ex1, ez0, ez1] = ENGINE, gx = ex1 - WALK, gz0 = ez0 + WALK, gz1 = ez1 - WALK, walks = [[ex0, ex1, ez0, gz0], [ex0, ex1, gz1, ez1], [ex0, -gx, gz0, gz1], [gx, ex1, gz0, gz1]];
  const bows = []; for (let z = BOW + 1; z < -24; z += 1.5) { const w = wide(z + 0.4, MAIN); if (w > 0.4) bows.push([-w, w, z, Math.min(-24, z + 1.5)]); }
  for (const [y, list] of [[BRIDGE, roofs], [OPS, cut], [MAIN, [...cut, [-LANE, LANE, BACK, ez0], [-FIN, FIN, ez0, 24], ...flight, ...bows]], [SECOND, [[-IN, IN, FRONT, BACK], [-1, 1, BACK, ez0], ...walks, [-1, 1, ez1, HOLD[2]], [-IN, IN, HOLD[2], HOLD[3]]]], [LOWER, [[ex0, ex1, ez0, ez1]]]]) for (const r of list) { floor(y, ...r); hard(r[0], r[1], y - (RISE - CLEAR), y, r[2], r[3]); }
  for (const q of W.decks) if (q.y === SECOND && q.minZ > Z + ez0 - 0.1 && q.maxZ < Z + ez1 + 0.1) q.walk = true;

  // ---------------- her hull, the block of decks over it, and what keeps one out of them ----------------
  W._out = true; stand(S.hull(BOW, BREAK, true), 0, 0, 0, 0); stand(S.hull(BREAK, STERN, true), 0, 0, 0, 0); stand(S.tower(-36, BREAK, true), 0, 0, 0, 0); stand(S.tower(BREAK, 24, true, [5.6, 5.2]), 0, 0, 0, 0);
  for (let z = BOW; z < STERN; z += 2) for (const [a, b] of [[KEEL, SEA + 0.3], [SEA + 0.3, SEA + 4.4], [SEA + 4.4, MAIN]]) { // (in slices)
    const w = wide(z + 1, (a + b) / 2), full = z < FRONT || z >= HOLD[3]; if (w < 0.3) continue; const hollow = !full && b > KEEL + 2; if (!hollow) { hard(-w, w, a, b === MAIN ? MAIN - 0.05 : b, z, z + 2); continue; } if (a === KEEL) hard(-w, w, a, SEA - 0.4, z, z + 2); for (const s of [-1, 1]) hard(s < 0 ? -w : IN, s < 0 ? -IN : w, a, b, z, z + 2);
  }
  hard(-IN, IN, KEEL, LOWER, FRONT, HOLD[3]); hard(-IN, IN, LOWER, SECOND - 0.6, FRONT, ez0); hard(-IN, IN, LOWER, SECOND - 0.6, ez1, HOLD[3]);
  for (const s of [-1, 1]) { const side = (a, b, y, y1, w) => hard(s < 0 ? -w : IN + 0.1, s < 0 ? -IN - 0.1 : w, y, y1, a, b); side(FRONT, BREAK, MAIN, OPS, 12.6); side(FRONT, BREAK, OPS, ROOF - 0.6, 11.9); for (const [y, y1, w] of [[MAIN, OPS, 12.6], [OPS, ROOF - 0.6, 11.9]]) hard(s < 0 ? -w : FIN, s < 0 ? -FIN : w, y, y1, BREAK, 24); }
  for (let z = -31; z < FRONT; z += 1) { const e = Math.min(13, 7 + (z + 31.5) / 7 * 6); for (const s of [-1, 1]) hard(s < 0 ? -e : LANE, s < 0 ? -LANE : e, MAIN, OPS, z, z + 1); if (z >= -29) hard(-e + 0.5, e - 0.5, OPS - 0.6, ROOF - 0.6, z, z + 1); }
  // the decks' own plating
  { const g = grp(), Q = new S.Plates(), up = [0, 1, 0], sheet = (pts, y, c) => { const uv = pts.map(([x, z]) => [x, z]), q = pts.map(([x, z]) => [x, y, z]); Q.flat(uv, q, c, [], null, up); };
    const zs = [-65.9, -64, -61, -57, -52, -46, -40, -35, -31]; for (let i = 0; i + 1 < zs.length; i++) { const a = wide(zs[i], MAIN) - 0.02, b = wide(zs[i + 1], MAIN) - 0.02; sheet([[-a, zs[i]], [a, zs[i]], [b, zs[i + 1]], [-b, zs[i + 1]]], MAIN, i % 2 ? C.deck2 : C.deck); }
    sheet([[-1.75, -31], [1.75, -31], [1.75, -29.5], [-1.75, -29.5]], MAIN, C.deck2); // (up to the sill of the door on to the foredeck)
    for (const s of [-1, 1]) sheet([[s * 6.9, -31], [s * wide(-31, MAIN), -31], [s * wide(-24, MAIN), -24], [s * 12.9, -24]], MAIN, C.deck2);
    sheet([[-6.2, -27], [6.2, -27], [10.13, -23], [-10.13, -23]], ROOF, C.deck); for (const s of [-1, 1]) { sheet([[s * 8.86, -23], [s * 10.13, -23], [s * 11.6, -21.5], [s * 8.86, -21.5]], ROOF, C.deck); sheet([[s * 8.86, -21.5], [s * 11.6, -21.5], [s * 11.6, sz0], [s * 8.86, sz0]], ROOF, C.deck2); }
    sheet([[-11.6, sz0], [-LANE - T, sz0], [-LANE - T, sz1], [-11.6, sz1]], ROOF, C.deck); sheet([[sx1 + T, sz0], [11.6, sz0], [11.6, sz1], [sx1 + T, sz1]], ROOF, C.deck); sheet([[-11.6, sz1], [11.6, sz1], [11.6, BREAK], [-11.6, BREAK]], ROOF, C.deck2); Q.into(g); stand(g, 0, 0, 0, 0); }
  { const g = grp(), Q = new S.Plates(), up = [0, 1, 0], r = (x0, x1, z0, z1, y, c, marks = []) => Q.flat([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], c, marks, null, up); r(-11.6, 11.6, BREAK, 24, ROOF, C.deck);
    // the landing circle and its lines are cut into the plating's own colour: laid over it, they would flicker from any way off
    const M2 = (x0, x1, z0, z1) => [C.mark, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]], ring = Array.from({ length: 24 }, (_, i) => { const p2 = (a, q) => [-2 + Math.cos(a) * q, 38 + Math.sin(a) * q], a = i / 24 * N * 2, b = (i + 1) / 24 * N * 2; return [C.mark, [p2(a, 4.28), p2(a, 4.62), p2(b, 4.62), p2(b, 4.28)]]; }), MARKS = [...ring, M2(-8.51, -8.29, 26, 50), M2(4.29, 4.51, 26, 50), M2(-8.51, 4.51, 50, 50.22), M2(-2.11, -1.89, 42.62, 50), M2(-2.92, -2.68, 36.7, 39.3), M2(-1.32, -1.08, 36.7, 39.3), M2(-2.68, -1.32, 37.88, 38.12)];
    const e = wide(40, MAIN) - 0.02; for (const [a, b] of [[24, 34], [34, hz0], [hz1, 50]]) r(-e, e, a, b, MAIN, a === 34 ? C.deck : C.deck2, MARKS); r(-e, hx0, hz0, hz1, MAIN, C.deck, MARKS); r(hx1, e, hz0, hz1, MAIN, C.deck); const w = wide(STERN, MAIN) - 0.02; Q.flat([[-e, 50], [e, 50], [w, STERN], [-w, STERN]], [[-e, MAIN, 50], [e, MAIN, 50], [w, MAIN, STERN], [-w, MAIN, STERN]], C.deck, MARKS, null, up); Q.into(g);
    stand(g, 0, 0, 0, 0); }
  W._out = false;

  // ---------------- walls, floors and ceilings inside ----------------
  // a wall from a to b at `at`, with openings [middle, width, height]; joins: where another wall meets it (every face is lit by its own room's lamps)
  // (the dark band at its foot is a coat of its own, not a sheet laid over the other: that flickered. Between the two a strip of steel, and a skirting)
  const wall = (along, at, a, b, F, holes = [], { joins = [], H = CLEAR, lo = T, hi = T, c = C.wall, band = C.low } = {}) => {
    const put = (u, v, y, y1, col, hit = true) => (along === 'z' ? block(col, at - lo, at + hi, y, y1, u, v, hit) : block(col, u, v, y, y1, at - lo, at + hi, hit));
    // (a strip along either face, not one right through: each room draws its own)
    const strip = (u, v, y, y1, col, out) => { for (const [e, f] of [[at - lo - out, at - lo], [at + hi, at + hi + out]]) if (along === 'z') block(col, e, f, y, y1, u, v, false); else block(col, u, v, y, y1, e, f, false); };
    const run = (u, v) => { for (const q of [...joins.filter((l) => l > u + 0.05 && l < v - 0.05), v]) { put(u, q, band ? F + 1.0 : F, F + H, c); if (band) { put(u, q, F, F + 1.0, band); strip(u, q, F + 0.985, F + 1.025, C.trim, 0.016); strip(u, q, F, F + 0.11, C.skirt, 0.014); } u = q; } };
    for (const [m, w, h] of [...holes].sort((q, r) => q[0] - r[0])) { run(a, m - w / 2); put(m - w / 2, m + w / 2, F + h, F + H, c); a = m + w / 2; for (const s of [-1, 1]) W.interiors.clear(X + (along === 'z' ? at + s * 1.1 : m), Z + (along === 'z' ? m : at + s * 1.1), 1.0, F); }
    run(a, b);
  };
  // the watertight door in it: side is the way its leaf hangs folded back, hand along which way of the wall
  const DW = 1.2, DH = 2.15, door = (along, at, m, F, side, hand, { t = 0.12, w = DW, h = DH, leaf = true, swing = 0 } = {}) => {
    const yaw = along === 'z' ? side * N / 2 : side > 0 ? 0 : N, x = along === 'z' ? at : m, z = along === 'z' ? m : at; stand(S.hatchDoor(w, h, t, hand, leaf, swing), x, z, yaw, F); if (!leaf) return;
    const out = (a, b) => [x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw)], n = swing ? 4 : 1; for (let i = 0; i < n; i++) { const p2 = (k) => { const d = 0.1 + (w + 0.06) * k; return out(hand * (w / 2 + 0.12 + d * Math.cos(swing)), t / 2 + 0.05 + d * Math.sin(swing)); }, a = p2(i / n), b = p2((i + 1) / n), e = 0.06; hard(Math.min(a[0], b[0]) - e, Math.max(a[0], b[0]) + e, F, F + DH, Math.min(a[1], b[1]) - e, Math.max(a[1], b[1]) + e); }
  };
  // the sign for the stairs: a plate on the wall looking the way yaw says, or hung from the deckhead across the passage to be read from both ends
  const way = (k, w, x, y, z, yaw, hung = 0) => { const nx = Math.sin(yaw), nz = Math.cos(yaw), t = hung ? 0.02 : 0.014, g = grp(); P.box(g, C.skirt, w + 0.05, w / 2 + 0.05, t * 2, x, y, z, 0, yaw, 0); if (hung) for (const s of [-1, 1]) R.rod(g, C.steel, 0.012, [x + nz * s * w * 0.4, y + w / 4, z - nx * s * w * 0.4], [x + nz * s * w * 0.4, hung, z - nx * s * w * 0.4], 6); stand(g, 0, 0, 0, 0); for (const s of hung ? [1, -1] : [1]) W.fmesh(f0, W.isle ? null : S.wayGeo(k, w), x + nx * s * (t + 0.012), y, z + nz * s * (t + 0.012), SIGN, 0, s > 0 ? yaw : yaw + N, 0); };
  const plates = (x0, x1, z0, z1, F, c, H = CLEAR, ceil = C.ceil) => { if (c) block(c, x0, x1, F - 0.3, F, z0, z1, false); if (ceil) block(ceil, x0, x1, F + H, F + H + 0.3, z0, z1, false); };
  const tube = (x, z, top, a, low = 0.2) => { const g = grp(); P.box(g, COL.steel, a ? 0.24 : 1.3, 0.06, a ? 1.3 : 0.24, x, top - low, z); if (low > 0.3) for (const s of [-0.5, 0.5]) R.rod(g, C.steel, 0.012, [x + (a ? 0 : s), top - low, z + (a ? s : 0)], [x + (a ? 0 : s), top, z + (a ? s : 0)], 5); stand(g, 0, 0, 0, 0); W.fbox(f0, x, top - low - 0.035, z, a ? 0.08 : 1.2, 0.03, a ? 1.2 : 0.08, GLOW, false); (W.lights ||= []).push({ kind: 'tube', yaw: 0, at: at3(x, top - low - 0.02, z), cover: [a ? 0.09 : 1.21, 0.034, a ? 1.21 : 0.09], c: at3(x, top - low + 0.01, z), h: V(a ? 0.12 : 0.65, 0.05, a ? 0.65 : 0.12), r: 0.68 }); };
  const room = (n, i, x0, x1, z0, z1, F, H, tint, more = {}) => { const h = { n, i, open: [], minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1, y0: F - 1.2, top: F + H + 0.3, over: F - 0.45, lit0: F, firm: true, deep: true, ship: true, poi: p, door: { x: X + (x0 + x1) / 2, z: Z + z1, ox: 0, oz: 1, sx: 1, sz: 0, w: DW }, tint, ...more }; rooms.push(h); return h; };
  // stairs: x0..x1 wide, from their foot at z = foot, `run` long, up from y by `rise`; way: 0 up towards the bow, 1 towards the stern
  // (shut: between two walls, solid steps on a sloping plate, a handrail on either wall)
  const stairs = (x0, x1, foot, run, y, rise, n, way, rails = [-1, 1], shut = false) => {
    const d = way ? 1 : -1, g = grp(); for (let j = 0; j < n; j++) { const a = foot + d * run * j / n, b = foot + d * run * (j + 1) / n, u = Math.min(a, b), v = Math.max(a, b), t = y + rise * j / n + 0.03; block(shut ? C.plate : j % 2 ? C.grate : C.plate, x0, x1, t - 0.05, t, u, v, false); if (shut) block(C.low, x0, x1, t - rise / n, t - 0.05, Math.min(a, a + d * 0.03), Math.max(a, a + d * 0.03), false); P.box(g, C.yel, x1 - x0 - 0.04, 0.03, 0.045, (x0 + x1) / 2, t, a + d * 0.01); hard(x0, x1, Math.max(y, t - 0.5), t, u, v, 'metal', { tread: true }); }
    ph.flight(X + x0, X + x1, Z + foot, run, y, rise, n, way); const A = (t, h, x) => [x, y + rise * t + h, foot + d * run * t];
    if (shut) {
      const under = P.box(g, C.low, x1 - x0, 0.05, Math.hypot(run, rise) + 0.1, (x0 + x1) / 2, y + rise / 2 - 0.235, foot + d * run / 2, d * -Math.atan2(rise, run)); under.position.y -= 0.02;
      for (const s of [-1, 1]) { const e = s < 0 ? x0 : x1, x = e - s * 0.09; R.rod(g, C.yel, 0.024, A(0.02, 0.97, x), A(0.98, 0.98, x), 8, false); for (const t of [0.06, 0.36, 0.66, 0.94]) { const q = A(t, 0.96, x); R.rod(g, C.steel, 0.012, q, [x, q[1] - 0.08, q[2]], 5); R.rod(g, C.steel, 0.012, [x, q[1] - 0.08, q[2]], [e, q[1] - 0.08, q[2]], 5); } }
      stand(g, 0, 0, 0, 0); return;
    }
    for (const s of [-1, 1]) { const x = s < 0 ? x0 + 0.02 : x1 - 0.02, z0 = foot, z1 = foot + d * run; P.side(g, C.eng2, [[z0, y], [z0, y + 0.2], [z1, y + rise + 0.1], [z1, y + rise - 0.24]], 0.05, 0.006, x + s * 0.03); if (!rails.includes(s)) continue; R.rod(g, C.yel, 0.026, A(0, 1.0, x), A(1, 1.0, x), 8, false); R.rod(g, C.yel, 0.016, A(0, 0.55, x), A(1, 0.55, x), 6); const m = Math.max(2, Math.round(run / 0.9)); for (let j = 0; j <= m; j++) R.rod(g, C.yel, 0.02, A(j / m, 0, x), A(j / m, 1.0, x), 6); for (let j = 0; j < m; j++) { const q = A((j + 0.5) / m, 0, x), h = run / m / 2; hard(x - 0.03, x + 0.03, q[1] - 0.2, q[1] + 1.0, q[2] - h, q[2] + h).banister = true; } }
    stand(g, 0, 0, 0, 0);
  };
  const rail = (g, x0, z0, x1, z1, y, c = C.yel) => { K.rail(g, [x0, z0], [x1, z1], y, 1.08, c); bar(Math.min(x0, x1) - 0.04, Math.max(x0, x1) + 0.04, y - 0.1, y + 1.1, Math.min(z0, z1) - 0.04, Math.max(z0, z1) + 0.04); };

  // ---- the three decks of rooms ----
  [SECOND, MAIN, OPS].forEach((F, i) => {
    const Top = F + CLEAR, lino = LINO[i], ops = i === 2, tint = ops ? TINT.ops : TINT.plain;
    for (const [n, [x0, x1, z0, z1]] of Object.entries(ROOMS)) {
      const [use] = USE[i][n], w = x1 - x0, d = z1 - z0, dark = use === 'shcic' || use === 'shcomms', mid = n === 'waist', mag = use === 'shmag', deck = mag ? C.deck3 : lino, cz = (z0 + z1) / 2;
      // its deck, with the way through down the middle in a darker coat between two edges (cut into it, not laid over it), and its deckhead
      for (const [a, b, c] of [[x0, -1.34, deck], [-1.34, -1.24, mag ? C.line : C.edge], [-1.24, 1.24, mag ? C.plate : C.edge2], [1.24, 1.34, mag ? C.line : C.edge], [1.34, x1, deck]]) plates(a, b, z0, z1, F, c, CLEAR, null); plates(x0, x1, z0, z1, F, null, CLEAR, dark ? C.ceilD : C.ceil);
      W.interiors.add({ x: X + (x0 + x1) / 2, z: Z + cz, y: F - 0.2, rot: use === 'shcic' ? 2 : 0 }, w + 0.38, d + 0.38, CLEAR - 0.03, DW, [], use); room(n, i, x0, x1, z0, z1, F, CLEAR, dark ? TINT.ops : use === 'shmess' || use === 'shberth' ? TINT.warm : TINT.plain);
      // her frames under the deckhead, on their brackets down either side; two deep girders fore and aft, on a pillar each
      { const g = grp(), y = Top; for (let z = z0 + 0.75; z < z1 - 0.35; z += 2.0) { R.beam(g, C.beam, 'x', w - 0.1, (x0 + x1) / 2, y - 0.07, z, 0.1, 0.14); for (const s of mid ? [-1] : [-1, 1]) { P.box(g, C.frame, 0.1, CLEAR, 0.12, s * (IN - 0.05), F + CLEAR / 2, z); const q = P.side(g, C.beam, [[0, 0], [0.5, 0], [0.42, -0.07], [0.07, -0.6], [0, -0.6]], 0.022, 0); q.rotation.y = -s * N / 2; q.position.set(s * (IN - 0.1), y - 0.1, z); } }
        for (const s of [-1, 1]) if (!mid || s < 0) R.beam(g, C.beam, 'z', d - 0.12, s * 3.5, y - 0.19, cz, 0.16, 0.3);
        // the trunk that brings fresh air, its joints and its louvres; a tray of cables; the mains
        const run = (c, r, x, h) => R.rod(g, c, r, [x, y - h, z0 + 0.06], [x, y - h, z1 - 0.06], 10), tray = (x, wide) => { P.box(g, C.steel, wide, 0.04, d - 0.12, x, y - 0.3, cz); for (let k = 0; k < 4; k++) P.box(g, ['#1d1f20', '#3a3d3a', '#5d4a38'][k % 3], 0.05, 0.045, d - 0.14, x - wide * 0.34 + k * wide * 0.22, y - 0.258, cz); for (let z = z0 + 0.9; z < z1; z += 2.6) for (const e of [-0.46, 0.46]) R.rod(g, C.steel, 0.01, [x + wide * e, y - 0.3, z], [x + wide * e, y, z], 4); };
        const duct = (x) => { P.box(g, C.ceilH, 0.62, 0.34, d - 0.12, x, y - 0.33, cz); for (let z = z0 + 0.6; z < z1 - 0.2; z += 1.7) P.box(g, C.beam, 0.66, 0.38, 0.05, x, y - 0.33, z); for (let z = z0 + 1.45; z < z1 - 0.6; z += 3.4) { P.box(g, C.black, 0.4, 0.02, 0.6, x, y - 0.505, z); for (let k = 0; k < 4; k++) P.box(g, C.beam, 0.4, 0.03, 0.025, x, y - 0.512, z - 0.21 + k * 0.14); } };
        duct(-4.7); tray(-2.4, 0.44); run(C.lag, 0.1, -9.9, 0.3); run([C.pipeB, C.pipeR, C.pipeG][i], 0.055, -9.55, 0.26); if (!mid) { duct(4.7); tray(2.6, 0.3); run(C.pipeR, 0.07, 9.9, 0.3); run(C.pipeB, 0.05, 9.6, 0.26); run(C.pipeG, 0.045, 9.42, 0.26); for (const z of [z0 + 2.2]) R.valve(g, 9.9, y - 0.3, z, 'z', 0.1, C.pipeR); }
        if (!mid) for (const s of [-1, 1]) { P.cyl(g, C.frame, 0.12, 0.12, CLEAR - 0.34, s * 3.5, F + (CLEAR - 0.34) / 2, cz, 0, 0, 0, 16); P.box(g, C.frame, 0.44, 0.03, 0.44, s * 3.5, F + 0.015, cz); P.box(g, C.frame, 0.36, 0.05, 0.36, s * 3.5, y - 0.36, cz); for (const h of mag ? [0.9, 1.1, 1.3] : [1.0]) P.cyl(g, mag ? C.yel : C.low, 0.125, 0.125, mag ? 0.1 : 2.0, s * 3.5, F + h, cz, 0, 0, 0, 16); pole(s * 3.5, cz, 0.14, F, Top); }
        stand(g, 0, 0, 0, 0); }
      // its lamps, six to a hall and three in the middle, low between the frames
      for (const x of mid ? [-8.2, -4.9, -0.2] : [-7.3, 0, 7.3]) for (const z of mid ? [cz] : [z0 + d * 0.25, z0 + d * 0.75]) tube(x, z, Top, 1, 0.5);
    }
    // bulkheads: the two across her, each with its wide way through and its door to port; the stairwell's; the lining of her sides; the two at the ends
    const [om, ow, oh] = OPENING, [am, aw, ah] = ASIDE; for (const [z, name, over, s] of [[sz0, 'waist', 'fore', 1], [sz1, 'waist', 'aft', -1]]) { wall('x', z, -IN, IN, F, [[om, ow, oh], [am, aw, ah]], { joins: [LANE, sx1] }); door('x', z, om, F, 1, 1, { w: ow, h: oh, leaf: false }); door('x', z, am, F, 1, -1, { h: ah });
      for (const x of [om, am]) { sign(USE[i][over][1], 0.8, x, F + oh + 0.27, z + s * (T + 0.012), s > 0 ? 0 : N); sign(USE[i][name][1], 0.8, x, F + oh + 0.27, z - s * (T + 0.012), s > 0 ? N : 0); } }
    wall('z', LANE, sz0 + T, sz1 - T, F, [[sz1 - 0.8, DW, DH]]); wall('z', sx1, sz0 + T, sz1 - T, F); hard(sx1, IN, F, Top, sz0, sz1);
    for (const s of [-1, 1]) wall('z', s * (IN + T), FRONT, BACK, F, [], { joins: [sz0, sz1] });
    wall('x', FRONT - T, -IN, IN, F, i === 1 ? [[0, DW, DH]] : [], { joins: [-LANE, LANE] }); wall('x', (BACK + ez0) / 2, -IN, IN, F, ops ? [] : [[0, DW, DH]], { lo: 0.3, hi: ops ? 0.26 : 0.3 }); if (!ops) { door('x', (BACK + ez0) / 2, 0, F, 1, -1, { t: 0.6 }); for (const [a, b] of [[BACK - 0.012, 8.1], [8.1, ez0 + 0.012]]) block(C.plate, -0.6, 0.6, F - 0.06, F + 0.012, a, b, false); }
    // where the stairs are, to be read from anywhere on the deck: over their door, and hung before the wide way on either side of the middle room
    door('z', LANE, sz1 - 0.8, F, -1, 1, { leaf: false }); { const k = i ? 'both' : 'up'; way(k, 1.24, LANE - T - 0.014, F + 2.62, sz1 - 0.8, -N / 2); way(k, 0.8, 1.7, F + 2.6, sz1 + 0.7, 0, Top - 0.2); way(k, 0.8, 1.7, F + 2.6, sz0 - 0.7, 0, Top - 0.2); }
    { const g = grp(); M.hose(g, LANE - T - 0.02, F, sz0 + 1.3, -N / 2); M.talkBack(g, LANE - T - 0.01, F, sz1 - 1.9, -N / 2); M.talkBack(g, 1.35, F, sz1 + T + 0.01, 0); M.hose(g, 2.6, F, sz1 + T + 0.02, 0); M.talkBack(g, 1.35, F, sz0 - T - 0.01, N); M.hose(g, 2.6, F, sz0 - T - 0.02, N);
      // the mouth of the trunk her engines breathe through, behind its louvres
      for (const [z, s] of [[sz0 - T, -1], [sz1 + T, 1]]) { P.box(g, C.frame, 2.5, 1.5, 0.05, 7.9, F + 2.05, z + s * 0.025); P.box(g, C.black, 2.3, 1.3, 0.02, 7.9, F + 2.05, z + s * 0.055); for (let k = 0; k < 8; k++) P.box(g, C.steel, 2.3, 0.1, 0.02, 7.9, F + 1.49 + k * 0.16, z + s * 0.075, s * -0.6); }
      stand(g, 0, 0, 0, 0); for (const z of [sz0 - 0.5, sz1 + 0.5]) W.interiors.clear(X + 2.2, Z + z, 0.7, F); W.interiors.clear(X + LANE - 0.6, Z + sz0 + 1.3, 0.6, F); W.interiors.clear(X + LANE - 0.9, Z + sz1 - 0.8, 1.0, F); }
    sign(['2 DECK', 'MAIN DECK', '01 DECK'][i], 0.9, LANE - T - 0.012, F + 1.72, sz1 - 2.7, -N / 2); if (i === 0) { sign('TO ENGINE ROOM', 1.1, 0, F + 2.5, BACK - 0.012, N); sign('HEARING PROTECTION', 0.8, 1.15, F + 1.6, BACK - 0.012, N); for (const x of [-3.4, 3.4]) sign('NO SMOKING', 1.2, x, F + 2.5, FRONT + 0.012, 0); } if (i === 1) { sign('HANGAR', 0.9, 0, F + 2.5, BACK - 0.012, N); sign('TO FORECASTLE', 0.9, 0, F + 2.5, FRONT + 0.012, 0); }
    if (i === 0) magazine(F); if (i === 1) sickBay(F);
    // the stairwell: a landing by the door on every deck, one between decks, two flights
    plates(sx0, sx1, SOUTH, sz1, F, C.plate, CLEAR, C.ceil); if (!i) block(C.plate, sx0, sx1, F - 0.3, F, sz0, SOUTH, false);
    room('stair', i, sx0, sx1, sz0, sz1, F, RISE - 0.75, tint, { over: F - 0.75 }); tube((sx0 + sx1) / 2, sz1 - 0.35, Top, 0);
    wall('z', sx1, sz0 + T, sz1 - T, F + CLEAR, [], { H: 0.6, band: null }); wall('z', sx0, sz0 + T, sz1 - T, F + CLEAR, [], { H: ops ? 0.585 : 0.6, band: null }); wall('x', sz0, sx0 + T, sx1 - T, F + CLEAR, [], { H: 0.6, band: null });
    // (between the two flights a bulkhead, from the bottom right up)
    { const run = SOUTH - NORTH, mid = F + RISE / 2, c = (sx0 + sx1) / 2; stairs(sx0 + T, c - 0.05, SOUTH, run, F, RISE / 2, 11, 0, [], true); stairs(c + 0.05, sx1 - T, NORTH, run, mid, RISE / 2, 11, 1, [], true); block(C.plate, sx0 + T, sx1 - T, mid - 0.18, mid, sz0 + T, NORTH, true); { const g = grp(); P.box(g, C.yel, sx1 - sx0 - 2 * T, 0.03, 0.06, c, mid, NORTH - 0.03); for (const [z, y0, y1] of [[SOUTH, F, F + RISE - 0.3], [NORTH, mid, F + RISE + (i < 2 ? RISE / 2 - 0.18 : 0)]]) P.box(g, C.frame, 0.16, y1 - y0, 0.07, c, (y0 + y1) / 2, z); stand(g, 0, 0, 0, 0); }
      block(C.wall, c - 0.05, c + 0.05, F, F + RISE, NORTH, SOUTH); if (!i) { block(C.wall, c - 0.05, c + 0.05, F, mid - 0.18, sz0 + T, NORTH); hard(sx0, c - 0.05, F, mid - 0.2, sz0, NORTH); for (let j = 0; j < 5; j++) hard(sx0, c - 0.05, F, F + RISE / 2 * (1 - (j + 1) / 6) - 0.1, NORTH + run * j / 6, NORTH + run * (j + 1) / 6); /* (what is shut in under it: no higher than its treads) */ place(firePoint(), 4.6, sz0 + 0.32, 1, 1.35, 0.45, 0, F); } sign(['MAIN DECK', '01 DECK', '02 DECK'][i], 0.8, c, mid + 1.7, sz0 + T + 0.012, 0); }
  });
  // over the shells a hoist on its rail, that carries them across to the lift up to the gun; in it one on its way
  function magazine(F) {
    const g = grp(), y = F + CLEAR - 0.62, z = -20.6; R.beam(g, C.yel, 'x', 19.6, 0, y, z, 0.14, 0.22); for (let x = -9; x <= 9; x += 3) R.rod(g, C.steel, 0.02, [x, y + 0.1, z], [x, F + CLEAR, z], 6); S.hoist(g, 1.9, y - 0.06, z, F + 1.55); const q = grp(); P.cyl(q, '#4b5046', 0.1, 0.1, 0.72, 0, 0, 0, 0, 0, N / 2, 16); P.cyl(q, '#a08240', 0.105, 0.105, 0.3, -0.5, 0, 0, 0, 0, N / 2, 16); P.cyl(q, C.dark, 0.1, 0.02, 0.28, 0.5, 0, 0, 0, 0, -N / 2, 16); q.position.set(1.9, F + 1.42, z); g.add(q); stand(g, 0, 0, 0, 0);
    const l = grp(); P.box(l, C.gun, 1.5, 2.3, 0.7, 0, 1.15, 0); P.box(l, C.black, 0.9, 1.0, 0.02, 0, 1.35, 0.356); for (let k = 0; k < 8; k++) P.box(l, k % 2 ? C.black : C.yel, 0.1125, 0.08, 0.03, -0.394 + k * 0.1125, 0.8, 0.36); P.box(l, C.steel, 1.0, 0.05, 0.3, 0, 0.74, 0.45); P.box(l, C.gun, 0.2, 0.3, 0.1, 0.62, 1.4, 0.38); P.cyl(l, C.pipeR, 0.03, 0.03, 0.04, 0.62, 1.46, 0.44, N / 2, 0, 0, 10); P.box(l, C.gun, 1.1, CLEAR - 2.3, 0.5, 0, 2.3 + (CLEAR - 2.3) / 2, 0); place(l, 0, FRONT + 0.4, 1.5, 2.3, 0.7, 0, F);
    W.interiors.clear(X, Z - 20.4, 1.2, F); loot(5.9, -13.0, F); W.chestSpots.push({ pos: at3(-9.6, F, -12.4), rot: N / 2, sure: true });
  }
  // beds along her side with a curtain between each two, what stands by them
  function sickBay(F) {
    const g = grp(), Zs = [-10.45, -8.2, -5.95]; Zs.forEach((z, k) => { M.bed(g, -9.4, F, z, N / 2, k === 1 ? 'used' : ''); hard(-10.5, -8.35, F, F + 0.72, z - 0.45, z + 0.45); if (k < 2) { const q = grp(); M.curtain(q, 0, 0, -1.0, 1.0); q.rotation.y = N / 2; q.scale.y = CLEAR / 4.15; q.position.set(-9.35, F, z + 1.12); g.add(q); } }); M.monitor(g, -10.2, F, -7.45, N / 2); M.drip(g, -10.2, F, -9.75); stand(g, 0, 0, 0, 0);
    W.interiors.clear(X - 9.4, Z - 8.2, 1.2, F); for (const z of [-10.3, -6.1]) W.interiors.clear(X - 9.4, Z + z, 1.1, F); loot(-4.0, -7.6, F);
  }
  // the way out to the foredeck
  // (lower just inside the door: her front leans back over it, and a full height would stand out through it)
  const LOW = 2.5, IN0 = -28.85; plates(-LANE, LANE, -29.55, FRONT, MAIN, LINO[1], CLEAR, null); plates(-LANE, LANE, IN0, FRONT, MAIN, null); block(C.ceil, -LANE, LANE, MAIN + LOW, MAIN + LOW + 0.06, -29.55, IN0, false); block(C.wall, -LANE, LANE, MAIN + LOW, MAIN + CLEAR, IN0 - 0.06, IN0, false); room('pass', 1.5, -LANE, LANE, -29.55, FRONT, MAIN, CLEAR, TINT.plain, { deep: false, open: [{ ...at3(0, MAIN + 1.1, -29.6), area: 2.4, dir: 2 }] }); for (const s of [-1, 1]) { wall('z', s * LANE, -29.55, IN0, MAIN, [], { H: LOW }); wall('z', s * LANE, IN0, FRONT - 2 * T, MAIN); } wall('x', -29.65, -LANE, LANE, MAIN, [[0, DW, DH]], { lo: 0.1, hi: 0.1, H: LOW }); door('x', -29.65, 0, MAIN, 1, 1, { t: 0.2, leaf: false }); door('x', FRONT - T, 0, MAIN, -1, -1, { swing: 0.92 }); tube(0, -26, MAIN + CLEAR, 1);
  { const g = grp(); for (const s of [-1, 1]) P.side(g, C.pale, [[-31.02, MAIN], [-29.9, MAIN + 2.24], [-29.7, MAIN + 2.24], [-29.7, MAIN]], 0.26, 0, s * 0.74); P.box(g, C.pale, 1.74, 0.1, 0.3, 0, MAIN + 2.24, -29.86); outside(() => stand(g, 0, 0, 0, 0)); hard(-1.7, -0.62, MAIN, MAIN + 2.3, -31, -29.7); hard(0.62, 1.7, MAIN, MAIN + 2.3, -31, -29.7); hard(-1.7, 1.7, MAIN + 2.2, OPS, -30.6, -29.55);
    const h = grp(); for (const s of [-1, 1]) { K.add(h, new THREE.TorusGeometry(0.34, 0.075, 10, 24), C.red, s * (LANE - T - 0.09), MAIN + 1.75, -26.6, 0, N / 2); P.box(h, C.steel, 0.05, 0.05, 0.8, s * (LANE - T - 0.03), MAIN + 2.12, -26.6); } stand(h, 0, 0, 0, 0); }

  engineRoom(); hold(); hangar(); bridge(); outside(weather); outside(stern); crew();

  // ---------------- the engine room, two decks high ----------------
  function engineRoom() {
    const F = LOWER, H = SECOND + CLEAR - F, Top = F + H, w2 = C.wallE, b2 = C.lowE; block(C.plate, ex0, ex1, F - 0.3, F, ez0, ez1, false); block(C.ceilE, ex0, ex1, Top, Top + 0.3, ez0, ez1, false); room('eng', 3, ex0, ex1, ez0, ez1, F, H, TINT.eng, { over: F - 0.45 });
    for (const s of [-1, 1]) wall('z', s * (IN + T), ez0, ez1, F, [], { H, c: w2, band: b2 }); wall('x', ez0 - 0.3, ex0, ex1, F, [], { H: RISE, c: w2, band: b2, lo: 0, hi: 0.3 }); wall('x', (ez1 + HOLD[2]) / 2, ex0, ex1, F, [], { H: RISE, c: w2, band: b2, lo: 0.3, hi: 0.3 }); wall('x', (ez1 + HOLD[2]) / 2, ex0, ex1, SECOND, [[0, DW, DH]], { c: w2, band: b2, lo: 0.3, hi: 0.3 }); door('x', (ez1 + HOLD[2]) / 2, 0, SECOND, 1, 1, { t: 0.6 }); for (const [a, b] of [[ez1 - 0.012, 29.9], [29.9, HOLD[2] + 0.012]]) block(C.plate, -0.6, 0.6, SECOND - 0.06, SECOND + 0.012, a, b, false); sign('MISSION BAY', 0.9, 0, SECOND + 2.45, ez1 - 0.012, N); sign('MAIN ENGINE ROOM', 1.1, 0, SECOND + 2.45, HOLD[2] + 0.012, 0);
    // the walkway round it: gratings on brackets, rails, a flight down on either side
    { const g = grp(), rg = grp(); for (const [a, b, c, d] of walks) { const nx = Math.max(1, Math.round((b - a) / 2.6)), nz = Math.max(1, Math.round((d - c) / 2.6)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) P.box(g, (i + j) % 2 ? C.grate : C.plate, (b - a) / nx - 0.02, 0.05, (d - c) / nz - 0.02, a + (i + 0.5) * (b - a) / nx, SECOND - 0.025, c + (j + 0.5) * (d - c) / nz); P.box(g, C.dark, b - a, 0.03, d - c, (a + b) / 2, SECOND - 0.09, (c + d) / 2); }
      for (const s of [-1, 1]) { R.beam(g, C.eng2, 'z', gz1 - gz0, s * gx, SECOND - 0.24, (gz0 + gz1) / 2, 0.16, 0.26); for (let z = gz0 + 1; z < gz1; z += 2.9) R.rod(g, C.eng2, 0.05, [s * gx, SECOND - 0.3, z], [s * IN, SECOND - 1.4, z], 6); } for (const z of [gz0, gz1]) R.beam(g, C.eng2, 'x', ex1 - ex0, 0, SECOND - 0.24, z, 0.16, 0.26); for (const x of [-gx, gx]) for (const z of [gz0, gz1]) { P.cyl(g, C.eng2, 0.11, 0.11, SECOND - F - 0.1, x, (SECOND + F) / 2, z, 0, 0, 0, 14); pole(x, z, 0.12, F, SECOND); }
      const a = gx - 1.45; rail(rg, -gx, gz0, a, gz0, SECOND); rail(rg, -a, gz1, gx, gz1, SECOND); rail(rg, gx, gz0 + 0.05, gx, gz1, SECOND); rail(rg, -gx, gz0, -gx, gz1 - 0.05, SECOND); stand(g, 0, 0, 0, 0); stand(rg, 0, 0, 0, 0);
      stairs(a + 0.05, gx - 0.12, gz0 + 5.2, 5.2, F, RISE, 21, 0); stairs(-gx + 0.12, -a - 0.05, gz1 - 5.2, 5.2, F, RISE, 21, 1); // (a railing down either side)
      }
    // the two mains, the starboard one opened up; their gearing and shafts; two generators; the pumps; the boards
    const E = 3.55, ez = 17.4; for (const s of [-1, 1]) { stand(S.diesel(s > 0), s * E, ez, 0, F); hard(s * E - 1, s * E + 1, F, F + 2.75, ez - 5.05, ez + 5.05); stand(S.gearbox(), s * E, 24.4, 0, F); hard(s * E - 1.2, s * E + 1.2, F, F + 2.5, 23.3, 25.5); }
    { const g = grp(); for (const s of [-1, 1]) { P.cyl(g, C.steel, 0.2, 0.2, 4.4, s * E, F + 1.05, 27.4, N / 2, 0, 0, 20); for (const z of [26.7, 28.4]) { P.box(g, C.eng2, 0.8, 1.05, 0.5, s * E, F + 0.525, z); P.cyl(g, C.eng2, 0.36, 0.36, 0.5, s * E, F + 1.05, z, N / 2, 0, 0, 20); } P.cyl(g, C.yel, 0.21, 0.21, 0.14, s * E, F + 1.05, 27.6, N / 2, 0, 0, 20); hard(s * E - 0.42, s * E + 0.42, F, F + 1.4, 25.4, ez1);
        // uptakes: from the blowers up through the deckhead, in their lagging
        R.pipe(g, C.lag, 0.4, [[s * E, F + 2.6, ez - 5.2], [s * E, F + 4.6, ez - 5.2], [s * 4.6, F + 5.6, ez - 6.2], [s * 4.6, Top, ez - 6.2]], 16, false); for (const y of [5.7, 6.5]) P.cyl(g, C.steel, 0.43, 0.43, 0.06, s * 4.6, F + y, ez - 6.2, 0, 0, 0, 20); }
      // the open engine's heads on the floor plates, the hoist over it, a red tag on its panel
      R.beam(g, C.yel, 'z', 11, E, Top - 0.32, ez, 0.2, 0.34); S.hoist(g, E, Top - 0.42, ez + 0.8, F + 3.3); for (let z = ez - 5; z <= ez + 5; z += 2.5) P.box(g, C.eng2, 0.5, 0.06, 0.16, E, Top - 0.08, z);
      P.box(g, COL.canvas, 1.5, 0.02, 3.6, 0, F + 0.011, ez + 1); for (let i = 0; i < 4; i++) { P.box(g, C.eng2, 0.62, 0.36, 0.7, -0.3 + (i % 2) * 0.72, F + 0.2, ez - 0.2 + (i >> 1) * 0.95, 0, 0.1 * i); P.cyl(g, C.steel, 0.05, 0.05, 0.05, -0.3 + (i % 2) * 0.72, F + 0.4, ez - 0.2 + (i >> 1) * 0.95, 0, 0, 0, 10); } P.box(g, '#a3271c', 0.16, 0.24, 0.012, E - 1.1, F + 1.6, ez + 3.6, 0, N / 2); stand(g, 0, 0, 0, 0); hard(-0.65, 0.8, F, F + 0.42, ez - 0.6, ez + 1.1); place(S.piston(), 0.1, ez + 2.5, 0.8, 1.1, 0.6, 0.5, F); }
    for (const [x, z] of [[-9.3, 12.9], [9.3, 21.6]]) place(S.genset(), x, z, 1.5, 1.75, 3.6, 0, F);
    { const g = grp(); M.switchgear(g, 0, F, ez0 + 0.02, 0, 6, SECOND - 0.15 - F); M.switchgear(g, 6.2, F, ez0 + 0.02, 0, 3, SECOND - 0.15 - F); stand(g, 0, 0, 0, 0); hard(-2.4, 2.4, F, F + 2.4, ez0, ez0 + 0.62); hard(5.0, 7.4, F, F + 2.4, ez0, ez0 + 0.62); const h = grp(); M.pump(h, -0.1, F, 28.6, SECOND - 0.12 - F); stand(h, 0, 0, 0, 0); hard(-1.4, 1.2, F, F + 1.4, 27.9, 29.3); const q = grp(); M.strainer(q, SEAT[0], F, SEAT[1], SECOND - 0.12 - F); stand(q, 0, 0, 0, 0); hard(SEAT[0] - 0.62, SEAT[0] + 0.62, F, F + 1.95, SEAT[1] - 1.1, SEAT[1] + 0.62); }
    { // the tool bench under the walkway, drums of oil, and what runs along her sides: fuel, cooling water, fire main, cables
      const g = grp(); for (const s of [-1, 1]) for (const [y, r, c] of [[0.5, 0.11, C.pipeG], [0.85, 0.07, C.pipeY], [2.6, 0.09, C.pipeR], [6.2, 0.12, C.pipeB], [6.55, 0.07, C.lag]]) { R.rod(g, c, r, [s * (IN - 0.2), F + y, ez0 + 0.3], [s * (IN - 0.2), F + y, ez1 - 0.3], 10); for (let z = ez0 + 1.4; z < ez1; z += 3.4) P.box(g, C.eng2, 0.24, 0.05, 0.1, s * (IN - 0.12), F + y - r, z); }
      for (const [z, c] of [[12.2, C.pipeG], [21.2, C.pipeG], [24.6, C.pipeY]]) for (const s of [-1, 1]) R.pipe(g, c, 0.08, [[s * (IN - 0.2), F + 0.5, z], [s * 7, F + 0.12, z], [s * (E + 1.1), F + 0.12, z], [s * (E + 1.05), F + 0.7, z]], 10); for (const x of [-7.2, -1.9, 1.9, 7.2]) { P.box(g, COL.steel, 0.6, 0.42, ez1 - ez0 - 0.6, x, Top - 0.24, (ez0 + ez1) / 2); for (let z = ez0 + 1.6; z < ez1; z += 3) { P.box(g, C.steel, 0.66, 0.46, 0.06, x, Top - 0.24, z); P.box(g, C.black, 0.44, 0.012, 0.6, x, Top - 0.456, z + 1.3); } } for (let z = ez0 + 1.7; z < ez1; z += 4) R.beam(g, C.beamE, 'x', ex1 - ex0, 0, Top - 0.12, z, 0.18, 0.22); stand(g, 0, 0, 0, 0);
      place(K.lockers(4), 9.6, 12.6, 1.7, 1.95, 0.56, -N / 2, F); place(P.barrels(4, C.pipeY), 9.5, 26.6, 1.3, 0.9, 1.3, 0, F); place(K.compressor(), -9.6, 17.6, 1.6, 1.25, 0.7, N / 2, F); place(firePoint(), -1.6, ez1 - 0.35, 1, 1.35, 0.45, N, F); place(S.paintPots('#8c3b2c'), 8.8, 24.6, 0.8, 0.45, 0.7, 0, F); }
    for (const z of [11.2, 17.6, 24]) for (const x of [-5.4, 0, 5.4]) if (x || z > 12) tube(x, z, Top, 1, 1.15); for (const s of [-1, 1]) for (const z of [15.4, 23]) tube(s * 9.4, z, SECOND - 0.1, 1, 0.72); sign('NO SMOKING', 0.9, IN - 0.02, SECOND + 1.7, 14, -N / 2); sign('HEARING PROTECTION', 0.9, -IN + 0.02, SECOND + 1.7, 24, N / 2); loot(-6.2, 11.6, F); loot(8.4, 28.6, F);
  }

  // ---------------- the stores bay under the flight deck ----------------
  function hold() {
    const F = SECOND, [x0, x1, z0, z1] = HOLD, Top = F + CLEAR; plates(x0, x1, z0, z1, F, C.deck3, CLEAR, null); for (const [a, b, c, d] of [[x0, x1, z0, hz0 - 0.02], [x0, hx0 - 0.02, hz0 - 0.02, hz1], [hx1 + 0.02, x1, hz0 - 0.02, hz1], [x0, x1, hz1, z1]]) block(C.ceil, a, b, Top, Top + 0.45, c, d, false); room('hold', 4, x0, x1, z0, z1, F, CLEAR, TINT.warm);
    for (const s of [-1, 1]) wall('z', s * (IN + T), z0, z1, F); wall('x', z1 + T, x0, x1, F);
    stairs(HOLDWAY.x - 1.0, HOLDWAY.x + 1.0, HOLDWAY.foot, HOLDWAY.run, F, RISE, 21, 1); { const g = grp(); for (const [a, b, c, d] of [[hx0 - 0.1, hx0, hz0 - 0.1, hz1], [hx1, hx1 + 0.1, hz0 - 0.1, hz1], [hx0, hx1, hz0 - 0.1, hz0]]) { P.box(g, C.yel, b - a, 0.62, d - c, (a + b) / 2, MAIN - 0.24, (c + d) / 2); hard(a, b, MAIN - 0.55, MAIN + 0.07, c, d); } rail(g, hx0 - 0.05, hz0 - 0.05, hx0 - 0.05, hz1, MAIN, C.rail); rail(g, hx1 + 0.05, hz0 - 0.05, hx1 + 0.05, hz1, MAIN, C.rail); rail(g, hx0 - 0.05, hz0 - 0.05, hx1 + 0.05, hz0 - 0.05, MAIN, C.rail); stand(g, 0, 0, 0, 0); sign('MISSION BAY', 1.1, (hx0 + hx1) / 2, MAIN + 0.62, hz0 - 0.1, N); }
    // what she was loading: relief boxes painted white over what is in them; shells, rations, engine parts
    const white = '#c9ccc6', box = (x, z, yaw, c) => place(P.container(c), x, z, 2.44, 2.6, 6.06, yaw, F); box(-9.2, 34.2, 0, white); box(-9.2, 40.8, 0, white); box(-4.2, 53.9, N / 2, white); box(9.2, 34.2, 0, '#5d6446'); box(3.0, 53.9, N / 2, '#5f6f7c');
    { const g = grp(), red = (x, y, z, yaw) => { const q = grp(); P.box(q, C.red, 0.9, 0.26, 0.012, 0, 0, 0); P.box(q, C.red, 0.26, 0.9, 0.012, 0, 0, 0); q.position.set(x, y, z); q.rotation.y = yaw; g.add(q); }; for (const z of [34.2, 40.8]) red(-7.955, F + 1.5, z, N / 2); red(-4.2, F + 1.5, 52.655, N); stand(g, 0, 0, 0, 0); }
    for (const [x, z, n, y] of [[-3.4, 33.4, 2, 1.1], [-1.9, 33.6, 1, 1.1], [3.7, 36.4, 2, 1.1], [5.0, 36.2, 1, 1.1], [3.9, 37.8, 1, 0.9], [-3.6, 44.6, 2, 1.1], [-2.3, 44.9, 2, 1.1], [-3.4, 46.2, 1, 1.1], [2.6, 46.8, 1, 1.0], [-9.4, 48.6, 2, 1.1], [-8.1, 48.9, 1, 1.1]]) { const q = W._floor; W._floor = F; W.crate(X + x, Z + z, y, n); W._floor = q; } place(P.ammoPile(), 3.4, 42.0, 2.2, 1.2, 1.8, 0, F); place(P.ammoPile(), -9.0, 52.0, 2.2, 1.2, 1.8, N / 2, F); place(K.palletStack(6), 9.4, 40.0, 1.3, 1.0, 1.1, 0, F); place(K.forklift(), 0.4, 48.7, 1.4, 2.1, 2.7, 0.2, F); place(R.tote(1), 9.6, 42.2, 1.25, 1.15, 1.05, 0, F); place(P.barrels(4, COL.olive), 9.5, 51.8, 1.3, 0.9, 1.3, 0, F);
    { const g = grp(); for (let z = z0 + 1.2; z < z1; z += 3.1) if (z < hz0 - 0.4 || z > hz1 + 0.4) R.beam(g, C.beamH, 'x', x1 - x0, 0, Top - 0.13, z, 0.18, 0.24); else R.beam(g, C.beamH, 'x', hx0 - x0, (x0 + hx0) / 2, Top - 0.13, z, 0.18, 0.24); for (const [x, r, c] of [[-5.6, 0.09, C.pipeR], [-5.3, 0.06, C.pipeB], [5.5, 0.07, C.lag]]) R.rod(g, c, r, [x, Top - 0.34, z0 + 0.1], [x, Top - 0.34, z1 - 0.1], 8); for (const s of [-1.6, 1.6]) for (let z = z0 + 1; z < z1 - 3; z += 1.5) P.box(g, C.yel, 0.09, 0.03, 1.0, s, F, z); stand(g, 0, 0, 0, 0); }
    for (const z of [32.6, 38, 43.4, 49, 54]) for (const x of [-4.6, 3.6]) tube(x, z, Top, 1, 0.42); loot(6.6, 32.0, F); loot(-6.4, 46.6, F); W.chestSpots.push({ pos: at3(-6.7, F, 55.2), rot: N, sure: true });
  }

  // ---------------- the hangar ----------------
  function hangar() {
    const F = MAIN, H = ROOF - 0.6 - F, Top = F + H, z0 = ez0, z1 = 23.7, [open, half] = [5.6, 5.2]; plates(-FIN, FIN, z0, 23.8, F, C.deck3, H, C.ceilH); block(C.deck3, -half, half, F - 0.3, F, 23.8, 24.01, false); room('eng', 2, -FIN, FIN, z0, z1, F, H, TINT.plain, { deep: false, open: [{ ...at3(0, F + 2.8, z1), area: 9.8, dir: 3 }] });
    for (const s of [-1, 1]) { wall('z', s * (FIN + T), z0, 23.9, F, [], { H }); wall('x', 23.85, s < 0 ? -FIN : half, s < 0 ? -half : FIN, F, [], { H, lo: 0.12, hi: 0.09 }); hard(s < 0 ? -12.8 : half, s < 0 ? -half : 12.8, F, Top, 23.7, 24); } wall('x', ez0 - 0.02, -FIN, FIN, F + CLEAR, [], { H: H - CLEAR, band: null, lo: 0, hi: 0.02 }); for (const s of [-1, 1]) wall('x', ez0 - 0.02, s < 0 ? -FIN : IN, s < 0 ? -IN : FIN, F, [], { lo: 0, hi: 0.02 }); block(C.wall, -half, half, F + open, Top, 23.72, 23.97, true);
    { const g = grp(); P.cyl(g, C.steel, 0.42, 0.42, half * 2 + 0.3, 0, F + open + 0.5, 23.2, 0, 0, N / 2, 24); for (const s of [-1, 1]) { P.box(g, C.dark, 0.2, open, 0.26, s * (half + 0.075), F + open / 2, 23.64); P.box(g, C.gun, 0.3, 1.1, 0.8, s * (half + 0.35), F + open + 0.5, 23.2); for (let i = 0; i < 7; i++) P.box(g, i % 2 ? C.black : C.yel, 0.045, 0.3, 0.27, s * (half - 0.02), F + 0.15 + i * 0.3, 23.64); } for (let i = 0; i < 12; i++) P.box(g, i % 2 ? C.gun : C.steel, half * 2, 0.055, 0.03, 0, F + open - 0.03 - i * 0.055, 23.66);
      for (let z = z0 + 2; z < 23; z += 3.4) { R.beam(g, C.beamE, 'x', FIN * 2, 0, Top - 0.17, z, 0.2, 0.3); for (const s of [-1, 1]) P.box(g, C.frame, 0.16, H, 0.17, s * (FIN - 0.08), F + H / 2, z); } R.beam(g, C.yel, 'z', 14.4, 0, Top - 0.5, 16, 0.24, 0.36); S.hoist(g, 0, Top - 0.62, 13.4, F + 4.2); for (const s of [-1, 1]) for (const [y, r, c] of [[4.3, 0.08, C.pipeR], [4.6, 0.055, C.pipeB]]) R.rod(g, c, r, [s * (FIN - 0.26), F + y, z0 + 0.2], [s * (FIN - 0.26), F + y, 23.5], 8);
      for (const s of [-1, 1]) { P.box(g, C.lag, 2.1, H, 1.9, s * 8.9, F + H / 2, z0 + 0.97); for (let y = 0.6; y < H; y += 1.7) P.box(g, C.steel, 2.16, 0.07, 1.96, s * 8.9, F + y, z0 + 0.97); P.box(g, C.black, 1.0, 0.7, 0.02, s * 8.9, F + 1.5, z0 + 1.935); } for (const x of [-1.7, 1.7]) P.box(g, C.yel, 0.1, 0.03, 13.8, x, F, 16.4); for (let x = -9; x <= 9; x += 3) for (let z = 11; z < 23; z += 3) P.cyl(g, C.dark, 0.075, 0.08, 0.03, x + 0.2, F + 0.006, z, 0, 0, 0, 10); stand(g, 0, 0, 0, 0); for (const s of [-1, 1]) hard(s * 8.9 - 1.08, s * 8.9 + 1.08, F, Top, z0, z0 + 1.95); }
    // stripped of its helicopter: the landing party's boat up on chocks, its two outboards on a stand; a spare generator set under canvas, stores on pallets; benches, bottles, lockers
    { const g = grp(); for (const z of [-1.1, 1.1]) { P.box(g, COL.woodDark, 1.7, 0.2, 0.24, 0, 0.1, z); for (const s of [-1, 1]) P.box(g, COL.woodDark, 0.62, 0.16, 0.24, s * 0.5, 0.36, z, 0, 0, s * 0.42); } for (const s of [-1, 1]) P.box(g, COL.woodDark, 0.16, 0.14, 2.9, s * 0.72, 0.07, 0); stand(g, 4.7, 16.4, 0, F); const b = hullGroup(); b.position.y = 0.52; const q = grp(); q.add(b); place(q, 4.7, 16.4, 2.0, 1.15, 4.6, 0, F);
      const m = grp(); for (const x of [-0.75, 0.75]) for (const s of [-1, 1]) P.box(m, C.line, 0.07, 1.25, 0.07, x, 0.6, s * 0.2, s * 0.24); for (const z of [-0.34, 0.34]) P.box(m, C.line, 1.6, 0.07, 0.07, 0, 0.06, z); P.box(m, COL.wood, 1.66, 0.26, 0.06, 0, 1.22, 0); for (const x of [-0.42, 0.42]) { const o = motorGroup(); o.position.set(x, 1.05, 0.08); m.add(o); } place(m, 7.9, 15.2, 1.7, 1.9, 0.9, 0.0, F); }
    { const g = grp(), t = S.tarp(1.7, 3.8, 1.75, '#5c6455'); t.position.y = 0.16; g.add(t); P.box(g, C.dark, 1.5, 0.2, 3.7, 0, 0.1, 0); for (const z of [-1.1, 0, 1.1]) R.rod(g, '#8a7a58', 0.014, [-0.95, 0.22, z], [0.95, 0.22, z], 5); place(g, -6.6, 14.6, 1.8, 1.85, 3.9, 0, F); const q = W._floor; W._floor = F; W.crate(X - 7.6, Z + 19.0, 1.1, 2); W.crate(X - 6.3, Z + 19.2, 1.0, 1); W._floor = q; place(K.palletStack(5), -4.8, 21.4, 1.3, 0.85, 1.1, 0.1, F); place(R.tote(1), -7.6, 21.2, 1.25, 1.15, 1.05, 0, F); }
    place(K.bench(), 10.2, 13.0, 2.6, 2.0, 0.9, -N / 2, F); place(K.lockers(5), -10.65, 15.2, 2.1, 1.95, 0.55, N / 2, F); place(K.bottles(9), -10.6, 19.4, 2.9, 1.0, 0.4, N / 2, F); place(K.compressor(), 9.9, 20.4, 1.6, 1.25, 0.7, 0.2, F); place(P.barrels(3, C.pipeB), 10.0, 22.4, 1.2, 0.9, 1.2, 0, F); { const q = grp(), { body, lid } = P.supplyCase(); lid.position.set(0, 0.49, 0.3); q.add(body, lid); place(q, -2.9, 10.0, 1.2, 0.6, 0.7, 0, F); } place(firePoint(), -5.6, 23.3, 1, 1.35, 0.45, N, F); place(S.paintPots(), 7.8, 22.6, 0.8, 0.45, 0.7, 0.4, F);
    for (const z of [11.4, 17, 22]) for (const x of [-6, 0, 6]) tube(x, z, Top, 1, 1.3); loot(-9.8, 22.4, F); loot(2.2, 10.4, F); sign('MAIN DECK', 0.9, 2.2, F + 1.8, ez0 + 0.02, 0); sign('NO SMOKING', 1.2, -4.4, F + 2.6, ez0 + 0.02, 0);
  }

  // ---------------- the bridge, and the lobby the stairs come up into ----------------
  function bridge() {
    const F = BRIDGE, [x0, x1, z0, z1] = HOUSE, H = 3.2, sill = 1.08, head = 2.3, lean = 0.42, g = grp(), Q = new S.Plates(), G = W.mats.glass, out = 0.1; plates(x0, x1, z0, z1, F, LINO[2], H, C.ceilB); block(null, x0, x1, F + H, F + H + 0.5, z0, z1);
    const top = room('bridge', 5, x0, x1, z0, z1, F, H, [1, 1.05, 1.1], { deep: false, open: [[0, z0, 2, 9.6], [-5.5, z0, 2, 6], [5.5, z0, 2, 6], [x0, -17.4, 0, 8], [x1, -17.4, 1, 8]].map(([x, z, dir, area]) => ({ ...at3(x, F + 1.75, z), area, dir })) }); top.bridge = true;
    // sill, glass leaning out over it, brow; the same on three sides, the after side plain
    const faces = [[[x0, z0], [x1, z0], [0, -1]], [[x0, z1], [x0, z0], [-1, 0]], [[x1, z0], [x1, z1], [1, 0]]];
    for (const [a, b, [nx, nz]] of faces) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.round(L / 1.55), at = (t, y, o) => { let x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; const s = (e) => (e ? (Math.abs(x) > 8.7 ? Math.sign(x) * o : 0) : 0); return nx ? [x + nx * o, F + y, z + (t === (nx < 0 ? 1 : 0) ? -o : 0)] : [x + s(true), F + y, z + nz * o]; };
      const face = (y, yb, o, ob, c) => Q.flat([[0, 0], [L, 0], [L, 1], [0, 1]], [at(0, y, o), at(1, y, o), at(1, yb, ob), at(0, yb, ob)], c, [], null, [nx, 0.01, nz]), inner = (y, yb, c) => Q.flat([[0, 0], [L, 0], [L, 1], [0, 1]], [at(0, y, -0.03), at(1, y, -0.03), at(1, yb, -0.03), at(0, yb, -0.03)], c, [], null, [-nx, 0, -nz]);
      face(0, sill, out, out, C.pale); face(head, H + 0.5, out + lean, out + 0.12, C.dark); inner(0, sill, C.wall2); inner(head, H, C.wall2); Q.flat([[0, 0], [L, 0], [L, 1], [0, 1]], [at(0, sill, out), at(1, sill, out), at(1, sill, -0.03), at(0, sill, -0.03)], C.dark, [], null, [0, 1, 0]); Q.flat([[0, 0], [L, 0], [L, 1], [0, 1]], [at(0, head, out + lean), at(1, head, out + lean), at(1, head, -0.03), at(0, head, -0.03)], C.dark, [], null, [0, -1, 0]);
      for (let i = 0; i <= m; i++) { const p0 = at(i / m, sill, out - 0.04), p1 = at(i / m, head, out + lean - 0.04); R.rod(g, C.dark, 0.055, p0, p1, 6); if (i < m && !W.isle) { const c = at((i + 1) / m, sill, out - 0.02), d = at((i + 1) / m, head, out + lean - 0.02), e = at(i / m, sill, out - 0.02), q = at(i / m, head, out + lean - 0.02), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([...e, ...c, ...d, ...q], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals(); geo.translate(X, 0, Z); W.part(geo, G); } else if (i < m) W.part(null, G); }
      const lo = [Math.min(a[0], b[0]) - (nx ? 0.12 : 0), Math.max(a[0], b[0]) + (nx ? 0.12 : 0), Math.min(a[1], b[1]) - (nz ? 0.12 : 0), Math.max(a[1], b[1]) + (nz ? 0.12 : 0)]; hard(lo[0], lo[1], F, F + sill, lo[2], lo[3]); hard(lo[0], lo[1], F + head, F + H + 0.5, lo[2], lo[3]); hard(lo[0] + nx * 0.2, lo[1] + nx * 0.2, F + sill, F + head, lo[2] + nz * 0.2, lo[3] + nz * 0.2, undefined, { kind: 'glass' }); }
    Q.into(g); stand(g, 0, 0, 0, 0); wall('x', z1, x0 - 0.07, x1 + 0.07, F, [[0, 1.3, DH]], { H: 2.9, joins: [-LANE, sx1], lo: 0.1, hi: 0.06 }); for (const [y, h2] of [[2.9, 0.3], [3.2, 0.5]]) wall('x', z1, x0 - 0.07, x1 + 0.07, F + y, [], { H: h2, band: null, lo: 0.1, hi: 0.06 }); door('x', z1 - 0.02, 0, F, -1, 1, { t: 0.16, w: 1.3 });
    block(C.deck, x0 - 0.5, x1 + 0.5, F + H + 0.5, F + H + 0.58, z0 - 0.5, z1 + 0.1, true);
    // the second row of windows, over the brow: the lookouts' and the gun director's; nobody goes in there
    { const q = grp(), y = F + H + 0.58; const B = new S.Plates(), lo = [[-5.2, -21.4], [5.2, -21.4], [5.8, -13], [-5.8, -13]], hi = [[-4.8, -21], [4.8, -21], [5.4, -13], [-5.4, -13]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, f = (h0, h1, k0, k1, c) => { const mixp = (n, k) => [lo[n][0] + (hi[n][0] - lo[n][0]) * k, lo[n][1] + (hi[n][1] - lo[n][1]) * k]; const A = mixp(i, k0), D = mixp(j, k0), E = mixp(j, k1), I = mixp(i, k1); B.flat([[0, 0], [1, 0], [1, 1], [0, 1]], [[A[0], y + h0, A[1]], [D[0], y + h0, D[1]], [E[0], y + h1, E[1]], [I[0], y + h1, I[1]]], c, [], null, [A[0] + D[0], 0, A[1] + D[1] + 34]); }; f(0, 0.6, 0, 0.35, C.pale); f(0.6, 1.25, 0.35, 0.72, C.glass); f(1.25, 1.75, 0.72, 1, C.mid); } B.flat([[0, 0], [1, 0], [1, 1], [0, 1]], hi.map(([a, b]) => [a, y + 1.75, b]), C.dark, [], null, [0, 1, 0]); B.into(q); for (let x = -4; x <= 4; x += 1.6) R.rod(q, C.pale, 0.035, [x, y + 0.6, -21.28], [x * 0.97, y + 1.25, -21.1], 5); stand(q, 0, 0, 0, 0); hard(-5.6, 5.6, y, y + 1.75, -21.3, -13); }
    // under its deckhead: beams, a cable tray, the row of repeaters over the windows with their hoods, handsets on curly leads, a dimmed red lamp or two
    { const q = grp(), y = F + H; for (const z of [-20.2, -17.8, -15.4, -13]) R.beam(q, C.beamE, 'x', x1 - x0 - 0.3, 0, y - 0.08, z, 0.12, 0.16); for (const x of [-6.9, 2.8, 7.3]) P.box(q, C.steel, 0.34, 0.05, z1 - z0 - 1.6, x, y - 0.21, (z0 + z1) / 2 - 0.2); for (const x of [-6.9, 2.8, 7.3]) for (let j = 0; j < 4; j++) P.box(q, ['#1d1f20', '#3a3d3a'][j % 2], 0.05, 0.05, z1 - z0 - 1.7, x - 0.11 + j * 0.074, y - 0.165, (z0 + z1) / 2 - 0.2);
      P.side(q, C.gun, [[z0 + 0.12, F + 2.44], [z0 + 0.12, y - 0.02], [z0 + 0.72, y - 0.02], [z0 + 0.6, F + 2.5], [z0 + 0.5, F + 2.44]], 13.6, 0.01, 0); for (let i = 0; i < 12; i++) { const x = -6.2 + i * 1.127, dial = i % 3 !== 1; if (dial) { for (const [r, d, c] of [[0.17, 0.05, C.black], [0.145, 0.058, C.white]]) P.cyl(q, c, r, r, d, x, F + 2.82, z0 + 0.665, N / 2 - 0.17, 0, 0, 22); P.box(q, C.pipeR, 0.012, 0.12, 0.01, x + 0.02, F + 2.85, z0 + 0.705, -0.17, 0, 0.5 - i * 0.3); } else { P.box(q, C.black, 0.62, 0.3, 0.03, x, F + 2.82, z0 + 0.665, -0.17); P.box(q, i % 2 ? '#2f5347' : '#4b3a22', 0.54, 0.22, 0.03, x, F + 2.82, z0 + 0.672, -0.17); } }
      for (const x of [-7.9, 7.9]) { P.box(q, C.black, 0.1, 0.24, 0.07, x, F + 1.28, z1 - 0.2); R.rod(q, C.black, 0.012, [x, F + 1.16, z1 - 0.2], [x + 0.06, F + 0.86, z1 - 0.17], 5); } stand(q, 0, 0, 0, 0); }
    // two radars on pedestals of their own behind the helmsman, each with its hood; a bearing repeater on the centre line; signal flags in their locker
    { const q = grp(); for (const x of [-2.5, 2.5]) { P.side(q, C.gun, [[-18.9, F], [-18.9, F + 1.12], [-18.62, F + 1.2], [-18.0, F + 0.94], [-18.0, F + 0.8], [-18.18, F]], 0.86, 0.02, x); P.box(q, C.black, 0.68, 0.02, 0.5, x, F + 1.085, -18.32, 0.4); P.cyl(q, '#1f4a38', 0.2, 0.2, 0.012, x - 0.06, F + 1.098, -18.33, 0.4, 0, 0, 28); for (const [r, c] of [[0.13, '#3a7a58'], [0.065, '#3a7a58']]) K.add(q, new THREE.TorusGeometry(r, 0.003, 4, 26), c, x - 0.06, F + 1.107, -18.325, N / 2 + 0.4); for (let j = 0; j < 4; j++) P.box(q, C.wall2, 0.05, 0.02, 0.05, x + 0.27, F + 1.16 - j * 0.043, -18.48 + j * 0.1, 0.4); for (const e of [-1, 1]) P.box(q, C.gun, 0.02, 0.2, 0.52, x + e * 0.38, F + 1.18, -18.36, 0.4); hard(x - 0.43, x + 0.43, F, F + 1.2, -18.9, -18.0); }
      P.cyl(q, C.gun, 0.11, 0.15, 1.05, 0, F + 0.525, -19.75, 0, 0, 0, 16); P.cyl(q, C.steel, 0.2, 0.17, 0.12, 0, F + 1.1, -19.75, 0, 0, 0, 22); P.cyl(q, C.white, 0.165, 0.165, 0.01, 0, F + 1.165, -19.75, 0, 0, 0, 22); pole(0, -19.75, 0.2, F, F + 1.16);
      P.box(q, C.leaf2, 1.9, 1.5, 0.34, -6.6, F + 1.15, z1 - 0.3); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { P.box(q, C.black, 0.27, 0.32, 0.02, -7.35 + i * 0.3, F + 0.6 + j * 0.365, z1 - 0.478); P.box(q, ['#8c3a32', '#3f5a7a', '#b9a24e', '#c9ccc6'][(i * 3 + j) % 4], 0.19, 0.2, 0.03, -7.35 + i * 0.3, F + 0.56 + j * 0.365, z1 - 0.48); } hard(-7.55, -5.65, F, F + 1.9, z1 - 0.5, z1 - 0.1); stand(q, 0, 0, 0, 0); }
    // inside: the line of consoles under the glass, the helm, the chart table, two chairs
    { const q = grp(); for (const [x, w] of [[-5.9, 3.4], [-1.9, 3.2], [1.9, 3.2], [5.9, 3.4]]) { P.side(q, C.gun, [[z0 + 0.25, F], [z0 + 0.25, F + 1.0], [z0 + 0.62, F + 1.0], [z0 + 1.05, F + 0.82], [z0 + 1.05, F + 0.7], [z0 + 0.8, F]], w, 0.02, x); for (let i = 0; i < 4; i++) { const a = x + (i - 1.5) * w / 4; P.box(q, C.black, w / 4 - 0.1, 0.02, 0.3, a, F + 0.935, z0 + 0.82, 0.4); P.box(q, ['#24434a', '#2c4a36', '#4a3d24'][i % 3], w / 4 - 0.18, 0.02, 0.22, a, F + 0.943, z0 + 0.82, 0.4); for (let j = 0; j < 4; j++) P.box(q, C.wall2, 0.03, 0.015, 0.03, a - 0.18 + j * 0.12, F + 0.865, z0 + 1.0, 0.4); } hard(x - w / 2, x + w / 2, F, F + 1.02, z0, z0 + 1.05); }
      P.box(q, C.gun, 0.7, 1.0, 0.45, 0, F + 0.5, z0 + 2.15); K.add(q, new THREE.TorusGeometry(0.21, 0.02, 8, 26), C.black, 0, F + 1.0, z0 + 2.42, -0.5); for (let i = 0; i < 3; i++) P.box(q, C.black, 0.02, 0.4, 0.02, 0, F + 1.0, z0 + 2.42, -0.5, 0, i * N / 3); hard(-0.35, 0.35, F, F + 1.05, z0 + 1.9, z0 + 2.4); for (const x of [-3.4, 3.4]) { P.cyl(q, C.steel, 0.05, 0.05, 0.62, x, F + 0.31, z0 + 2.2, 0, 0, 0, 10); P.cyl(q, C.dark, 0.26, 0.28, 0.04, x, F + 0.02, z0 + 2.2, 0, 0, 0, 16); P.box(q, C.black, 0.54, 0.12, 0.52, x, F + 0.68, z0 + 2.2); P.box(q, C.black, 0.52, 0.72, 0.1, x, F + 1.08, z0 + 2.46, 0.12); for (const s of [-1, 1]) P.box(q, C.black, 0.07, 0.05, 0.4, x + s * 0.28, F + 0.92, z0 + 2.2); hard(x - 0.28, x + 0.28, F, F + 1.3, z0 + 1.94, z0 + 2.5); }
      P.box(q, C.leaf2, 2.2, 0.8, 1.1, -5.6, F + 0.44, -14.2); P.box(q, C.dark, 2.1, 0.08, 1.0, -5.6, F + 0.04, -14.2); P.box(q, C.gun, 2.34, 0.06, 1.22, -5.6, F + 0.88, -14.2); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { P.box(q, C.leaf, 0.98, 0.15, 0.03, -5.6 + s * 0.52, F + 0.2 + i * 0.175, -13.65); P.box(q, C.steel, 0.2, 0.025, 0.04, -5.6 + s * 0.52, F + 0.22 + i * 0.175, -13.63); } R.rod(q, C.black, 0.012, [-6.6, F + 0.9, -14.7], [-6.4, F + 1.35, -14.6], 6); R.rod(q, C.black, 0.012, [-6.4, F + 1.35, -14.6], [-6.05, F + 1.42, -14.4], 6); P.cyl(q, C.black, 0.045, 0.075, 0.1, -6.03, F + 1.4, -14.39, 0.3, 0, 0, 12); P.box(q, '#d9d8cc', 1.7, 0.012, 0.95, -5.6, F + 0.93, -14.2, 0, 0.05); P.box(q, '#8fa6ad', 0.9, 0.002, 0.6, -5.8, F + 0.938, -14.2, 0, 0.05); hard(-6.75, -4.45, F, F + 0.94, -14.8, -13.6); for (const [x, c] of [[4.2, C.gun], [5.0, C.gun], [5.8, C.gun]]) { P.box(q, c, 0.76, 1.9, 0.6, x, F + 0.95, z1 - 0.42); P.box(q, C.black, 0.6, 1.1, 0.02, x, F + 1.2, z1 - 0.73); for (let i = 0; i < 6; i++) P.box(q, i % 2 ? '#6d8f5f' : C.steel, 0.4, 0.015, 0.006, x, F + 0.8 + i * 0.16, z1 - 0.743); } hard(3.8, 6.2, F, F + 1.9, z1 - 0.74, z1 - 0.1); R.rod(q, C.yel, 0.022, [-8.4, F + 1.0, z0 + 1.35], [8.4, F + 1.0, z0 + 1.35], 8); for (const x of [-8.4, -4, 4, 8.4]) R.rod(q, C.yel, 0.02, [x, F, z0 + 1.35], [x, F + 1.0, z0 + 1.35], 6); stand(q, 0, 0, 0, 0); }
    for (const x of [-5.6, 0, 5.6]) tube(x, -16.6, F + H, 0); sign('BRIDGE', 0.9, 0, F + 2.45, z1 + T + 0.012, 0);
    // the lobby
    const [a0, a1, b0, b1] = LOBBY, L = 2.9; plates(a0, LANE, b0, b1, F, LINO[2], L, C.ceil); plates(LANE, a1, SOUTH, b1, F, C.plate, L, null); { const c = (LANE + a1) / 2; block(C.wall, c - 0.05, c + 0.05, F, F + 1.02, NORTH, SOUTH); const g = grp(); P.box(g, C.frame, 0.16, 0.05, SOUTH - NORTH + 0.07, c, F + 1.045, (NORTH + SOUTH) / 2); P.box(g, C.frame, 0.16, 1.02, 0.07, c, F + 0.51, SOUTH); stand(g, 0, 0, 0, 0); way('down', 1.24, c + 0.95, F + 2.45, SOUTH + 0.05, 0, F + L); } plates(LANE, a1, b0, b1, F, null, L, C.ceil); room('stair', 3, a0, a1, b0, b1, F, L, TINT.plain, { deep: false, open: [{ ...at3(0, F + 1.1, b1), area: 2.4, dir: 3 }] }); wall('z', a0, b0, b1, F, [], { H: L }); wall('z', a1, b0, b1, F, [], { H: L }); wall('x', b1, a0, a1, F, [[0, DW, DH]], { H: L }); door('x', b1, 0, F, 1, 1); block(C.deck, a0 - 0.15, a1 + 0.15, F + L + 0.3, F + L + 0.38, b0, b1 + 0.15, true);
    // (out of doors the same walls are in her outside paint, with a dark foot where the deck is swabbed)
    { W._out = true; const t = T + 0.032, o = T - 0.02, hw = DW / 2 + 0.12, up = L + 0.3, coat = (xa, xb, ya, yb, za, zb, foot = true) => { block(C.pale, xa, xb, F + ya, F + yb, za, zb, false); if (foot) block(C.dark, xa === a0 - t ? xa - 0.008 : xa, xb === a1 + t ? xb + 0.008 : xb, F, F + 0.14, za, zb === b1 + t || zb === z1 + t ? zb + 0.008 : zb, false); };
      coat(a0 - t, a0 - o, 0, up, z1 + t, b1 + t); coat(a1 + o, a1 + t, 0, up, z1 + t, b1 + t); coat(a0 - o, -hw, 0, up, b1 + o, b1 + t); coat(hw, a1 + o, 0, up, b1 + o, b1 + t); coat(-hw, hw, DH + 0.1, up, b1 + o, b1 + t, false);
      coat(x0 - 0.11, a0 - t, 0, H + 0.5, z1 + o, z1 + t); coat(a1 + t, x1 + 0.11, 0, H + 0.5, z1 + o, z1 + t); coat(a0 - t, a1 + t, L + 0.38, H + 0.5, z1 + o, z1 + t, false); for (const s of [-1, 1]) coat(s < 0 ? x0 - 0.11 : x1 + 0.06, s < 0 ? x0 - 0.06 : x1 + 0.11, 0, H + 0.5, z1 - 0.11, z1 + o, false); W._out = false; }
    hard(a0, a1, F + L, F + L + 0.3, b0, b1);
    { const q = grp(); rail(q, LANE + 0.02, SOUTH - 0.02, LANE + 0.02, b0 + 0.1, F); rail(q, LANE + 0.02, SOUTH, (LANE + a1) / 2 - 0.1, SOUTH, F); stand(q, 0, 0, 0, 0); } tube(0, (b0 + b1) / 2, F + L, 1); tube(3.6, SOUTH + 0.7, F + L, 0);
  }

  // ---------------- on deck ----------------
  function weather() {
    // the foredeck: the gun, a breakwater, the ground tackle, the jackstaff
    stand(S.gun(), 0, -40.5, 0, MAIN); hard(-1.7, 1.7, MAIN, MAIN + 2.75, -42.4, -38.4); hard(-0.2, 0.2, MAIN + 1.55, MAIN + 2.0, -46.0, -42.4); { const g = grp(); for (const s of [-1, 1]) { P.box(g, C.mid, 5.4, 0.72, 0.07, s * 2.5, MAIN + 0.36, -47.4, 0, -s * 0.42); for (let i = 0; i < 4; i++) P.side(g, C.mid, [[-0.02, 0], [0.5, 0], [0.12, 0.62]], 0.04, 0, 0).position.set(s * (0.8 + i * 1.2), MAIN, -48.5 + (0.8 + i * 1.2) * 0.44); } stand(g, 0, 0, 0, 0); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = 0.6 + i * 1.25; hard(s < 0 ? -x - 0.65 : x - 0.65, s < 0 ? -x + 0.65 : x + 0.65, MAIN, MAIN + 0.72, -48.5 + x * 0.44, -48.0 + x * 0.44); } }
    place(S.windlass(), 0, -54, 2.3, 1.15, 1.6); { const g = grp(); for (const s of [-1, 1]) { S.chain(g, [s * 0.55, MAIN + 0.72, -54.4], [s * 1.0, MAIN + 0.12, -56.6], 0.11); S.chain(g, [s * 1.0, MAIN + 0.12, -56.6], [s * 1.25, MAIN + 0.06, -58.4], 0.11); P.cyl(g, C.dark, 0.3, 0.34, 0.14, s * 1.27, MAIN + 0.05, -58.6, 0, 0, 0, 18); } R.rod(g, C.rail, 0.04, [0, MAIN, -64.6], [0, MAIN + 4.2, -64.6], 8, false); R.rod(g, C.rail, 0.02, [0, MAIN + 2.4, -64.6], [0, MAIN, -63.4], 6); stand(g, 0, 0, 0, 0); pole(0, -64.6, 0.06, MAIN, MAIN + 4.2); }
    // at anchor: one down ahead with its chain, the other stowed
    { // (a mesh of its own, slack along the sea bed at its far end: when she goes it goes with her)
      const c = grp(), w = wide(-57, 6.4), end = [w + 7, 0, -104]; end[1] = W.heightAt(X + end[0], Z + end[2]) + 0.1; const far = [w + 12, W.heightAt(X + w + 12, Z - 122) + 0.1, -122], via = [w + 2.4, -12, -73]; S.chain(c, [w + 0.05, 6.1, -57.2], via, 0.17); R.rod(c, C.dark, 0.1, via, end, 6); R.rod(c, C.dark, 0.1, end, far, 6); const m = new THREE.Mesh(bakeGeometry(c), vertexMat); m.castShadow = false; m.receiveShadow = true; m.position.set(X, 0, Z); W.scene.add(m); m.updateMatrixWorld(); tackle = W.cull(m, X, Z - 80, 60); tackle.ship = true; }
    { const g = grp(), w = wide(-57, 6.4); const q = S.anchor(); q.position.set(-w - 0.06, 6.6, -57); q.rotation.set(0, -N / 2 + 0.35, 0); g.add(q); for (const s of [-1, 1]) P.cyl(g, C.dark, 0.34, 0.34, 0.1, s * w, 6.4, -57, 0, 0, N / 2, 18); stand(g, 0, 0, 0, 0); }
    for (const [x, z, y] of [[-6.4, -50, 0.6], [6.4, -50, -0.6], [-10.2, -36, 0.3], [10.2, -36, -0.3], [-11.4, 30, 0], [11.4, 30, 0], [-10.4, 61.6, 0], [10.6, 53, 0]]) { stand(K.bitts(), x, z, N / 2 + y, MAIN); hard(x - 0.3, x + 0.3, MAIN, MAIN + 0.55, z - 0.5, z + 0.5); } place(S.capstan(), 3.4, -50.5, 1.1, 0.9, 1.1); for (const [x, z] of [[-4.2, -36.4], [4.6, -34.8], [-7.4, -33.2]]) { stand(S.ventilator(), x, z, 0, MAIN); pole(x, z, 0.36, MAIN, MAIN + 1.35); }
    { const g = grp(); P.box(g, C.mid, 1.7, 0.55, 1.7, 0, 0.27, 0); P.box(g, C.dark, 1.5, 0.08, 1.5, 0, 0.59, 0); K.add(g, new THREE.TorusGeometry(0.2, 0.02, 6, 20), C.pipeR, 0, 0.7, 0, N / 2); place(g, -3.6, -51.6, 1.7, 0.65, 1.7); }
    // rails right round, open at the two ladders and over the rounded shoulders of the tower
    const line = (pts) => { const g = grp(); for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]]; S.wires(g, a, b, MAIN); const n = Math.max(1, Math.ceil(Math.abs(a[0] - b[0]) / 0.4)); for (let j = 0; j < n; j++) { const u = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], q = u(j / n), r = u((j + 1) / n); bar(Math.min(q[0], r[0]) - 0.05, Math.max(q[0], r[0]) + 0.05, MAIN, MAIN + 1.08, Math.min(q[1], r[1]) - 0.05, Math.max(q[1], r[1]) + 0.05); } } stand(g, 0, 0, 0, 0); };
    for (const s of [-1, 1]) { line([-63.6, -60, -55, -49, -42, -35, -28.4].map((z) => [s * Math.max(0.25, wide(z, MAIN) - 0.14), z])); line([24.2, 37, 50, 63.8].map((z) => [s * (wide(z, MAIN) - 0.14), z])); const w = wide(STERN, MAIN) - 0.2; line([[s * w, 63.86], [s * (Math.abs(LADDERS[0]) + 0.52), 63.86]]); line([[s * (Math.abs(LADDERS[0]) - 0.52), 63.86], [0, 63.86]]); }
    line([[-0.25, -63.6], [0.25, -63.6]]);
    // the roof: the mast, the funnels, the guns over the hangar, domes on the bridge wings, rafts; a rail along its edges, a ladder down to the flight deck
    stand(S.mast(14), 0, 0.6, 0, ROOF); hard(-1.5, 1.5, ROOF, ROOF + 5, -0.9, 2.1); stand(S.funnel(), 0, 11.4, 0, ROOF); hard(-3.4, 3.4, ROOF, ROOF + 3.6, 8.3, 14.5); for (const s of [-1, 1]) { stand(S.closeIn(), s * 7.8, 18.2, N, ROOF); pole(s * 7.8, 18.2, 1.0, ROOF, ROOF + 3.4); stand(S.radome(0.95, s > 0 ? C.green : C.dome), s * 10.1, -16.6, 0, ROOF); pole(s * 10.1, -16.6, 0.9, ROOF, ROOF + 2.3); stand(S.raft(), s * 10.6, -6.6, N / 2, ROOF); stand(S.raft(), s * 10.6, -4.4, N / 2, ROOF); hard(s * 10.6 - 0.4, s * 10.6 + 0.4, ROOF, ROOF + 1.1, -7.5, -3.5); }
    stand(S.radome(0.7), -6.2, -2.4, 0, ROOF); pole(-6.2, -2.4, 0.7, ROOF, ROOF + 1.7); stand(S.radome(1.2), 6.0, 4.4, 0, ROOF); pole(6, 4.4, 1.2, ROOF, ROOF + 3); { const g = grp(), y = ROOF, e = 11.42; for (const s of [-1, 1]) { for (const [a, b, c] of [[-21.4, BREAK - 0.7, BREAK], [23.8, BREAK + 0.9, BREAK]]) { S.wires(g, [s * e, a], [s * e, b], y); S.strands(g, [s * e, b], [s * e, c], y); } /* (in two where she breaks) */ bar(s * e - 0.05, s * e + 0.05, y, y + 1.08, -21.4, 23.8); S.wires(g, [s * 6.1, -26.8], [s * e, -21.4], y); for (let i = 0; i < 6; i++) bar(s < 0 ? -6.1 - (i + 1) * 0.89 : 6.1 + i * 0.89, s < 0 ? -6.1 - i * 0.89 : 6.1 + (i + 1) * 0.89, y, y + 1.08, -26.8 + i * 0.9, -25.9 + i * 0.9); } S.wires(g, [-6.1, -26.8], [6.1, -26.8], y); bar(-6.1, 6.1, y, y + 1.08, -26.85, -26.75); const u = UP - 0.5, v = UP + 0.5; S.wires(g, [-e, 23.8], [u, 23.8], y); S.wires(g, [v, 23.8], [e, 23.8], y); bar(-e, u, y, y + 1.08, 23.75, 23.85); bar(v, e, y, y + 1.08, 23.75, 23.85); for (const [x, z] of [[-3.5, 20.6], [3.4, 5.6], [8.9, 10.4]]) { const q = S.ventilator(0.8); q.position.set(x, y, z); g.add(q); pole(x, z, 0.34, y, y + 1.05); } for (const x of [-3.1, 3.1]) { P.box(g, C.gun, 1.1, 0.9, 0.9, x, y + 0.45, 21.6); P.box(g, C.black, 0.8, 0.5, 0.02, x, y + 0.5, 22.06); hard(x - 0.55, x + 0.55, y, y + 0.9, 21.15, 22.05); } stand(g, 0, 0, 0, 0); }
    ladder(UP, 24.32, 1, MAIN, ROOF, true, 0.32, [0.6, 2.8, 5, 7]);
    // on her sides: windows in pairs up by the hangar, scuttles, vents, rubbing strakes, rust under the scuppers; a stage slung over the side where she was being painted
    { const g = grp(), rake = 0.173, pane = (s, y, z, w, h) => P.box(g, C.glass, 0.09, h, w, s * (S.sideAt(y) + 0.005), y, z, 0, 0, s * rake); for (const s of [-1, 1]) { for (const z of [16.4, 17.5, 20.4, 21.5]) { pane(s, OPS + 1.6, z, 0.72, 0.5); P.box(g, C.pale, 0.05, 0.06, 0.86, s * (S.sideAt(OPS + 1.92) + 0.01), OPS + 1.92, z, 0, 0, s * rake); } for (const z of [-19, -11, -3.4, 3.6]) pane(s, OPS + 1.7, z, 0.6, 0.42); for (const [z, y, w, h] of [[-1.5, MAIN + 1.8, 2.2, 1.3], [12.2, MAIN + 1.7, 2.6, 1.5]]) { pane(s, y, z, w, h); for (let i = 0; i < 6; i++) P.box(g, C.mid, 0.07, 0.05, w - 0.1, s * (S.sideAt(y - h / 2 + (i + 0.5) * h / 6) + 0.05), y - h / 2 + (i + 0.5) * h / 6, z, 0, 0, s * rake); }
      for (const z of S.SCUPPERS) { const w = wide(z, MAIN - 0.5); P.box(g, C.black, 0.09, 0.12, 0.34, s * w, MAIN - 0.42, z); } } stand(g, 0, 0, 0, 0); }
    { const g = grp(), z = 33, y = 5.6, w = wide(z, y) + 0.5; P.box(g, COL.wood, 0.5, 0.05, 4.2, w, y, z); P.box(g, COL.wood, 0.05, 0.12, 4.2, w + 0.24, y + 0.06, z); for (const e of [-1.9, 1.9]) { R.rod(g, '#8a7a58', 0.018, [w - 0.2, y, z + e], [BEAM - 0.1, MAIN + 1.05, z + e], 5); R.rod(g, '#8a7a58', 0.018, [w + 0.2, y, z + e], [BEAM - 0.1, MAIN + 1.05, z + e], 5); P.box(g, COL.woodDark, 0.62, 0.07, 0.09, w, y - 0.05, z + e); } const pot = S.paintPots(C.pale); pot.position.set(w, y + 0.03, z - 0.8); pot.scale.setScalar(0.7); g.add(pot); P.box(g, '#8c4a38', 0.07, 1.9, 3.4, wide(z, y + 0.9) + 0.012, y + 0.9, z, 0, 0, -0.077); stand(g, 0, 0, 0, 0); hard(w - 0.25, w + 0.27, y - 0.1, y + 0.03, z - 2.1, z + 2.1, 'wood'); }
    // the flight deck, taken over by the refit: stores, a generator lorry's worth of kit, a boat under canvas on its cradle, staging against the hangar
    for (const s of [-1, 1]) place(P.container(s < 0 ? '#5f6f7c' : '#7b4436'), s * 7.8, 59.4, 2.44, 2.6, 6.06, N / 2); place(P.container('#5d6446'), -10.2, 45.6, 2.44, 2.6, 6.06); place(P.container('#8a7650'), -10.2, 31.6, 2.44, 2.6, 6.06);
    { const g = grp(); const b = S.tarp(2.5, 7.0, 1.35, '#5c6455'); b.position.y = 0.62; g.add(b); for (const z of [-2.2, 2.2]) { P.box(g, COL.woodDark, 2.3, 0.3, 0.3, 0, 0.15, z); for (const s of [-1, 1]) P.box(g, COL.woodDark, 0.22, 0.75, 0.3, s * 0.95, 0.5, z, 0, 0, s * 0.35); } K.add(g, K.skin((u, v) => { const t = v * 2 - 1, w = 1.12 * (1 - Math.max(0, t) ** 3 * 0.8), a = u * N; return V(Math.cos(a) * w, 0.95 - Math.sin(a) * (0.62 - 0.22 * Math.max(0, t) ** 2), -t * 3.3); }, 14, 12, () => V(0, 1.2, 0)), C.gun); place(g, 10.0, 31.4, 2.6, 1.95, 7.2); }
    place(S.staging(6.6, 4.4), -1.4, 24.4, 0.01, 0.01, 0.01); for (const x of [-4.7, -2.5, -0.3, 1.9]) for (const z of [24.4, 25.5]) pole(x, z, 0.05, MAIN, MAIN + 4.4);
    place(K.cableReel(), 4.6, 52.6, 1.3, 1.7, 1.8, 0.3); place(K.palletStack(7), -5.6, 52.8, 1.3, 1.2, 1.1, 0.1); place(P.barrels(4, C.pipeB), 3.4, 29.2, 1.3, 0.9, 1.3); place(R.tote(0), 5.6, 33.8, 1.25, 1.15, 1.05); place(R.tote(2), 5.7, 35.2, 1.25, 1.15, 1.05); place(P.campTable(), -6.0, 40.6, 1.9, 0.85, 1.8); place(S.paintPots(C.pale), 2.4, 25.0, 0.8, 0.45, 0.7); place(K.compressor(), 5.4, 41.0, 1.6, 1.25, 0.7, 0.4); place(firePoint(), 11.6, 26.0, 1, 1.35, 0.45, -N / 2); for (const [x, z, s, n] of [[-3.6, 57.0, 1.1, 2], [-2.4, 57.2, 1.1, 1], [2.9, 56.6, 1.1, 2], [-6.6, 27.4, 1.1, 1], [10.6, 41.4, 1.1, 2], [10.4, 42.7, 0.9, 1], [-11.0, 38.6, 1.1, 2]]) { W._floor = MAIN; W.crate(X + x, Z + z, s, n); W._floor = -1e9; }
    for (const [x, z, dx, dz] of [[-12.0, 26.4, 1, 0.8], [12.0, 57.0, -1, -0.8], [-11.8, 55.4, 1, -0.5], [10.6, 45.8, -1, 0.2]]) flood(x, z, look(dx, dz)); flood(-8.6, -34.2, look(0.8, -1), 5);
    loot(9.4, 37.6, MAIN); loot(-11.4, 49.8, MAIN); loot(7.2, -31.6 - 2.4, MAIN); W.chestSpots.push({ pos: at3(-4.2, MAIN, 47.6), rot: 0.4, sure: true }); loot(-9.4, 5.2, ROOF);
    // her name across the stern, her number on the bows
    still(S.lettering('SHRIKE', 7.2, 1.3, '#23282b'), 0, 7.6, STERN + 0.03, 6, AFT); for (const s of [-1, 1]) { const m = S.lettering('417', 5.2, 2.6, '#c4c9c6'), q = new THREE.PlaneGeometry(1, 1, 14, 8), a = q.attributes.position; for (let i = 0; i < a.count; i++) { const z = -38 - s * a.getX(i) * 5.2, y = 6.7 + a.getY(i) * 2.6; a.setXYZ(i, s * (wide(z, y) + 0.03), y, z); } q.computeVertexNormals(); q.computeBoundingSphere(); m.geometry = q; still(m, 0, 0, 0, 40, FORE); } // (laid on the plating, flare and all)
    // under water: her shafts, screws and rudders
    { const g = grp(), y = KEEL + 0.4; for (const s of [-1, 1]) { P.cyl(g, C.dark, 0.2, 0.2, 9, s * 4, y - 0.3, 53, N / 2, 0, 0, 14); P.cyl(g, '#8a7138', 0.42, 0.3, 0.9, s * 4, y - 0.3, 57.8, N / 2, 0, 0, 18); for (let i = 0; i < 5; i++) { const a = i / 5 * N * 2, m = P.box(g, '#8a7138', 0.62, 1.25, 0.07, s * 4 + Math.sin(a) * 0.95, y - 0.3 + Math.cos(a) * 0.95, 57.8); m.rotation.set(0, 0.6, -a, 'ZYX'); } P.box(g, C.red, 0.34, 3.0, 1.9, s * 4, y - 0.4, 60.6); P.box(g, C.red, 0.4, 1.2, 1.4, s * 4, y - 0.1, 50.6); hard(s * 4 - 0.5, s * 4 + 0.5, y - 1.9, y + 1, 57, 61.6); } stand(g, 0, 0, 0, 0); }
  }
  function flood(x, z, yaw, h = 6) { stand(P.floodlight(h), x, z, yaw, MAIN); pole(x, z, 0.2, MAIN, MAIN + h); k.lamp(X + x - p.x, Z + z - p.z, yaw, h + MAIN - y0); }
  // rungs up to `top` on a face at z, climbed from its +z side; back: how far off the face they stand; grips: heights of the brackets over the foot
  function ladder(x, z, s, foot, top, cage, back, grips) {
    const g = grp(), rise = top - foot; for (const e of [-0.3, 0.3]) P.box(g, C.rail, 0.05, rise + 1.0, 0.09, x + e, foot + (rise + 1.0) / 2, z); for (let y = foot + 0.3; y < top; y += 0.4) P.box(g, C.steel, 0.6, 0.04, 0.04, x, y, z); if (cage) K.add(g, hoops(0.3, foot + 2.5, top + 0.95, { r: 0.46, deep: 0.88 }), C.rail, x, 0, z, 0, 0);
    for (const y of grips) for (const e of [-0.3, 0.3]) P.box(g, C.rail, 0.05, 0.06, back, x + e, foot + y, z - back / 2); if (back > 0.2) P.box(g, C.plate, 0.55, 0.03, back - 0.05, x, top - 0.02, z - back / 2 - 0.03); stand(g, 0, 0, 0, 0); W.ladders.push({ x: X + x, z: Z + z, nx: 0, nz: 1, rung0: foot + 0.3, top, r: 0.85, minY: foot - 1.5, maxY: top + 0.3 });
  }

  // ---------------- the two ways up, at her stern ----------------
  function stern() {
    const y = SEA + 1.15, z0 = STERN + 0.05, z1 = STERN + 3.3; for (const x of LADDERS) {
      const g = grp(); hard(x - 2, x + 2, y - 0.32, y, z0, z1); floor(y, x - 2, x + 2, z0, z1); for (let i = 0; i < 4; i++) P.box(g, i % 2 ? C.grate : C.plate, 0.98, 0.06, z1 - z0, x - 1.5 + i, y - 0.03, (z0 + z1) / 2); for (const a of [-1.95, 1.95]) P.box(g, C.eng2, 0.14, 0.3, z1 - z0, x + a, y - 0.2, (z0 + z1) / 2); for (const z of [z0 + 0.07, z1 - 0.07]) P.box(g, C.eng2, 4.0, 0.3, 0.14, x, y - 0.2, z);
      for (const a of [-1.9, 1.9]) { R.rod(g, C.steel, 0.05, [x + a, y - 0.1, z1 - 0.3], [x + a, y + 3.2, z0 - 0.03], 8); R.rod(g, C.eng2, 0.08, [x + a, y - 0.3, z1 - 0.5], [x + a, y - 2.2, z0 - 0.05], 8); S.wires(g, [x + a, z0 + 0.1], [x + a, z1 - 0.1], y); bar(x + a - 0.05, x + a + 0.05, y, y + 1.08, z0, z1); }
      // tyres, and timbers down into the water, so that a boat lies alongside and not underneath
      for (const a of [-1.5, 1.5]) { P.cyl(g, C.dark, 0.15, 0.15, 3.2, x + a, y - 1.45, z1 + 0.1, 0, 0, 0, 12); pole(x + a, z1 + 0.1, 0.16, y - 3, y + 0.1); for (const h of [-0.42, -1.1]) K.add(g, K.tyre(0.42, 0.24), '#242526', x + a, y + h, z1 + 0.36, 0, N / 2, N / 2); } for (let i = 0; i < 3; i++) P.box(g, i ? C.dark : COL.woodDark, 3.9, 0.34, 0.16, x, y - 0.55 - i * 0.55, z1 - 0.02); hard(x - 1.95, x + 1.95, y - 2.1, y - 0.3, z1 - 0.12, z1 + 0.06); for (const a of [-1.8, 1.8]) R.rod(g, C.eng2, 0.07, [x + a, y - 1.9, z1 - 0.1], [x + a, y - 1.9, z0 - 0.4], 8);
      const b = K.bitts(); b.scale.setScalar(0.8); b.position.set(x - 1.35, y, z1 - 0.5); g.add(b); const r = K.lifering(); r.position.set(x + 1.5, y, z0 + 0.12); g.add(r); stand(g, 0, 0, 0, 0);
      ladder(x, z1 + 0.32, 1, SEA - 1.3, y, false, 0.3, [2.1]); ladder(x, STERN + 0.32, 1, y, MAIN, true, 0.32, [0.7, 2.6, 4.5, 6.3]); (W.landings ||= []).push({ x: X + x, z: Z + z1 - 1.2, y });
    }
  }

  // ---------------- who is aboard: twenty, the rest of her people ashore while she cannot sail ----------------
  function crew() {
    // (nobody has either ladder's head in view until he has been stirred: a container stands before each)
    post(-3.4, 41.8, look(1, -0.4), 'guard', MAIN); post(1.6, 21.6, look(0.2, 1), 'guard', MAIN, 0.7); post(5.2, 20.4, look(-0.2, 1), 'perch', ROOF, 0.6); post(-4.6, -35.6, look(-0.4, -1), 'guard', MAIN, 0.8);
    // operations room, briefing room, communications; two on the bridge; armoury, armoury, berths; mess, mess, damage control, magazine
    post(-0.2, 3.2, look(1, 0.6), 'guard', OPS, 0.5); post(8.2, -1.2, look(-1, 0.6), 'guard', OPS, 0.6); post(-6.9, -7.0, look(1, 0), 'guard', OPS, 0.5); post(2.5, -18.6, look(1, -0.5), 'guard', OPS, 0.5);
    post(3.4, -14.6, look(-0.6, -1), 'guard', BRIDGE, 0.8); post(-5.4, -18.4, look(0.2, -1), 'guard', BRIDGE, 0.7);
    post(-2.2, 5.4, look(-1, -0.4), 'guard', MAIN, 0.5); post(6.9, -0.9, look(0.4, 1), 'guard', MAIN, 0.6); post(-3.2, -13.0, look(0.5, -1), 'guard', MAIN, 0.6);
    post(-3.6, 5.6, look(-0.6, -1), 'guard', SECOND, 0.5); post(5.0, 3.0, look(-1, -0.4), 'guard', SECOND, 0.6); post(-2.2, -13.6, look(0.5, -1), 'guard', SECOND, 0.6);
    post(-9.2, 24.8, look(1, -0.3), 'guard', SECOND, 0.7); post(6.4, 25.4, look(-0.8, -1), 'guard', LOWER, 0.8); post(-5.2, 50.6, look(1, -0.6), 'guard', SECOND, 0.7);
    base.loops.push([[-1.2, 28.6], [-7.6, 30], [-7.4, 48.6], [-1.6, 51.6], [1.4, 45], [4.2, 38.6], [1.0, 30.8]].map(([x, z]) => ({ x: X + x, z: Z + z, y: MAIN })));
    base.sirenAt = [X + 7.4 - p.x, Z + 25.6 - p.z]; base.boat = null;
  }

  W._floor = wasFloor; (W.covers ||= []).push({ minX: X - 11, maxX: X + 11, minZ: Z - 29, maxZ: Z + 24, y0: MAIN - 1, top: ROOF - 0.05 }, { minX: X - 10.6, maxX: X + 10.6, minZ: Z + 24, maxZ: Z + 56, y0: LOWER - 1, top: MAIN - 0.05 }, { minX: X - 10.6, maxX: X + 10.6, minZ: Z - 24, maxZ: Z + 30, y0: LOWER - 1, top: MAIN - 0.05 });
  W.ship = new Warship(W, p, { AFT, FORE, tackle });
  // the terminal in the comms room, and the three charges
  { const x = 6.6, z = FRONT + 0.75; stand(P.console3(), x, z, 0, OPS); hard(x - 0.9, x + 0.9, OPS, OPS + 1.1, z - 0.4, z + 0.4); W.interiors.clear(X + x, Z + z + 0.6, 1.9, OPS); base.tasks.push({ kind: 'hack', label: 'Copy the sailing orders', pos: at3(x, OPS, z + 0.75), reach: 2.3, done: false, screen: { x: X + x, y: OPS, z: Z + z, yaw: 0 } }); }
  base.tasks.push(W.ship.task);
  // (one over the other, from the top down, and the bridge over all of the forward ones: rooms.js goes by that)
  rooms.sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : (a.i === 1.5 ? 9 : a.n === 'eng' ? -a.i : a.i) < (b.i === 1.5 ? 9 : b.n === 'eng' ? -b.i : b.i) ? 1 : -1)); { const lid = rooms.find((h) => h.bridge); rooms.find((h) => h.n === 'waist').up = rooms.find((h) => h.n === 'stair' && h.i === 3); rooms.forEach((h, i) => { if (h !== lid && h.minZ < lid.maxZ - 1 && (i === 0 || rooms[i - 1].n !== h.n)) h.up = lid; }); }
  return rooms;
}

const UP = 9.3; // the ladder from the flight deck to the hangar's roof
const SEAT = [-6.2, 27.6]; // the suction strainer: where the sea comes in to cool her engines
// where the charges go: against either main engine's block, and on the sea suction; n: which way each looks
const SPOTS = [['port engine', -3.55 - 0.95, LOWER + 1.35, 18.6, -1, 0, [-5.5, 18.6]], ['starboard engine', 3.55 + 0.95, LOWER + 1.35, 16.4, 1, 0, [5.5, 16.4]], ['sea suction', SEAT[0], LOWER + 1.3, SEAT[1] + 0.64, 0, 1, [SEAT[0], SEAT[1] + 1.45]]];

// What becomes of her. t: seconds since the charges went (-1: not yet). They open her to the sea; then the magazine forward goes, she breaks at
// the bulkhead before the engine room, and her two halves go down by their broken ends to the bottom, forty-five metres down. All of her: nothing
// of her shows above the water afterwards, or hangs in the air where she lay.
const GO = 1.7, SETTLE = 26, _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V(0, 0, 0), _s = V(1, 1, 1), rnd = (k = 1) => (Math.random() - 0.5) * 2 * k;
// how the after half and the fore half go and lie; dip: how far the broken end leads on the way down (radians, about her own cross axis)
const LIES = [{ mid: 37, roll: -0.2, yaw: 0.1, dz: 13, dx: 4, dip: -0.52 }, { mid: -28, roll: 0.34, yaw: -0.12, dz: -12, dx: -3, dip: 0.42 }];
const BILGE = 9.4, inv = new THREE.Matrix4();
export class Warship {
  constructor(W, p, { AFT, FORE, tackle }) {
    this.W = W; this.tackle = tackle; this.now = LIES.map(() => new THREE.Matrix4()); this.fires = []; this.poi = p; this.halves = [AFT, FORE]; this.t = -1; this.at = 0; this.down = false; const own = this;
    this.spots = SPOTS.map(([name, x, y, z, nx, nz, [sx, sz]]) => ({ name, at: at3(x, y, z), nx, nz, pos: at3(sx, LOWER, sz), gone: false, c4: null }));
    this.task = { kind: 'scuttle', label: 'Charges on her engines', plant: true, parts: this.spots, pos: this.spots[0].pos, reach: 1.9, done: false, note: '', todo: () => (own.at || own.down || own.t >= 0 ? [] : own.spots.filter((s) => !s.gone)), place: (s, c4, g) => own.place(s, c4, g), hit: (s, g) => own.hit(s, g), wreck: (quiet) => { if (quiet) own.finish(); }, restore: () => own.restore() };
    this.torn = [this.tear(1), this.tear(-1)]; this.bits = this.plates(); this.lined = this.lining();
  }
  aboard(q, m = 0) { return q.x > X - 14 - m && q.x < X + 14 + m && q.z > Z + BOW - 1 - m && q.z < Z + STERN + 4 + m && q.y < ROOF + 24; }
  // how far off her side
  off(q) { return Math.hypot(Math.max(0, Math.abs(q.x - X) - BEAM), Math.max(0, Z + BOW - q.z, q.z - Z - STERN)); }

  // Where she broke, looking at the after half (1) or the fore half (-1). Her plating does not end there in a clean cut, nor in loose sheets: the same
  // skin runs on past the break and is torn, in one ragged lip bent outward, right round her; so do her decks and her inner bulkheads. Behind it one
  // looks some metres into burnt-out compartments, closed off by the next bulkhead.
  tear(s) {
    const g = new THREE.Group(), r = mulberry32(s > 0 ? 417 : 714), D = ['#1d1c1b', '#2b2927', '#393633', '#54524e'], zAt = (d) => BREAK - s * d; // (d: out past the break; less than 0: in behind it)
    const put = (c, tri) => { if (!tri.length) return; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(2), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(tri.length * 6), 2)); q.computeVertexNormals(); g.add(new THREE.Mesh(q, P.paint(c))); };
    const face = (bin, a, b, c, d, to) => { for (const t of [[a, b, c], [a, c, d]]) { const [p, q, o] = t, u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [o[0] - p[0], o[1] - p[1], o[2] - p[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; bin.push(n[0] * to[0] + n[1] * to[1] + n[2] * to[2] < 0 ? [p, o, q] : t); } };
    // a lip: along pts ([x, y], out: which way is outside there), torn off at uneven lengths and curling outward. from: how far in behind the break it begins
    const lip = (pts, colour, { long = 1.9, curl = 0.5, thick = 0.05, from = 0, both = false } = {}) => {
      const bins = new Map(), bin = (c) => bins.get(c) || (bins.set(c, []), bins.get(c)); let bite = r();
      const rows = pts.map(([x, y, ox, oy], i) => { if (r() < 0.34) bite = r() ** 1.3; /* (whole plates gone in steps, now and then a tongue of one left standing: not the teeth of a saw) */ const l = 0.18 + long * (0.12 + 0.88 * bite) * (0.88 + r() * 0.2) + (r() < 0.13 ? long * 0.45 * r() : 0), k = curl * (0.35 + r() * 0.9) * (both && bite > 0.5 ? -1 : 1), at = (d, o) => [x + ox * o, y + oy * o, zAt(d)]; return { o: [ox, oy, 0], out: [at(-from, 0), at(l * 0.5, l * 0.1 * k), at(l * 0.82, l * 0.34 * k), at(l, l * 0.72 * k)], back: [at(-from, -thick), at(l * 0.5, l * 0.1 * k - thick), at(l * 0.82, l * 0.34 * k - thick * 0.8), at(l, l * 0.72 * k - 0.015)], c: colour(x, y) }; });
      for (let i = 0; i + 1 < rows.length; i++) { const a = rows[i], b = rows[i + 1], n = a.o; for (let k = 0; k < 3; k++) { face(bin(k === 2 ? D[2] : a.c), a.out[k], b.out[k], b.out[k + 1], a.out[k + 1], n); face(bin(k ? D[1] : D[2]), a.back[k], b.back[k], b.back[k + 1], a.back[k + 1], [-n[0], -n[1], 0]); } face(bin(D[3]), a.out[3], b.out[3], b.back[3], a.back[3], [0, 0, -s]); }
      for (const [c, t] of bins) put(c, t);
    };
    // her outline at the break, up one side: the corners of the plating there, and enough points between them
    const ys = [KEEL, KEEL + 0.8, KEEL + 1.7, KEEL + 2.6, SEA + 0.34, SEA + 2.7, SEA + 5.6, MAIN, OPS, ROOF], wAt = (y) => (y <= MAIN ? wide(BREAK, y) : S.sideAt(y)), fine = (p, n) => p.flatMap((a, i) => { const b = p[i + 1]; if (!b) return [a]; const m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / n)); return Array.from({ length: m }, (_, k) => a.map((v, j) => v + (b[j] - v) * k / m)); });
    const coat = (x, y) => (y < SEA + 0.3 ? C.red : y < SEA + 2.6 ? C.band : Math.floor(y / 3.1 + s) % 3 ? C.mid : C.pale), half = ys.map((y) => [wAt(y), y]);
    for (const e of [-1, 1]) lip(fine(half.map(([x, y]) => [e * x, y, e, 0.08]), 0.62), coat);
    for (const [y, o, c] of [[KEEL, -1, C.red], [ROOF, 1, C.deck2]]) { const x = wAt(y); lip(fine([[-x, y, 0, o], [x, y, 0, o]], 0.75), () => c, { curl: 0.7 }); }
    // in behind: her sides from within, the bulkheads that close it off, and the decks and bulkheads between, each torn off in its turn
    const deepAt = (y) => (s > 0 ? (y < MAIN - 0.3 ? 4.2 : 0.33) : y < SECOND - 0.6 ? 0.5 : 4.4), seg = [[KEEL, SECOND - 0.6], [SECOND - 0.6, MAIN - 0.3], [MAIN - 0.3, ROOF]], poly = (y0, y1) => [y0, ...ys.filter((y) => y > y0 + 0.01 && y < y1 - 0.01), y1];
    for (const [y0, y1] of seg) {
      const d = -deepAt((y0 + y1) / 2), Y2 = poly(y0, y1), wall = [], in2 = [];
      for (let i = 0; i + 1 < Y2.length; i++) { const [a, b] = [Y2[i], Y2[i + 1]], [p, q] = [wAt(a) - 0.05, wAt(b) - 0.05]; face(wall, [-p, a, zAt(d)], [p, a, zAt(d)], [q, b, zAt(d)], [-q, b, zAt(d)], [0, 0, -s]); for (const e of [-1, 1]) face(in2, [e * p, a, zAt(d)], [e * p, a, zAt(0)], [e * q, b, zAt(0)], [e * q, b, zAt(d)], [-e, 0, 0]); }
      for (const [y, o] of [[y0, 1], [y1, -1]]) { const x = wAt(y) - 0.05; face(in2, [-x, y + o * 0.03, zAt(d)], [x, y + o * 0.03, zAt(d)], [x, y + o * 0.03, zAt(0)], [-x, y + o * 0.03, zAt(0)], [0, o, 0]); } put(D[1], wall); put(D[2], in2);
      if (d < -1) { // stiffeners on that bulkhead, a doorway in it, what ran along under the deckheads
        for (let x = -9; x <= 9; x += 1.5) P.box(g, D[2], 0.1, y1 - y0 - 0.1, 0.16, x, (y0 + y1) / 2, zAt(d + 0.08));
      }
    }
    const slab = (y, d) => { const x = wAt(y) - 0.12; for (const [o, t] of [[1, 0], [-1, -0.24]]) { const b = []; face(b, [-x, y + t, zAt(-d)], [x, y + t, zAt(-d)], [x, y + t, zAt(0)], [-x, y + t, zAt(0)], [0, o, 0]); put(o > 0 ? D[3] : D[2], b); } lip(fine([[-x, y, 0, 1], [x, y, 0, 1]], 0.55), () => D[3], { long: 1.5, curl: -0.75, thick: 0.24 }); };
    for (const y of s > 0 ? [SECOND] : [SECOND, MAIN, OPS]) slab(y, deepAt(y + 0.1)); if (s > 0) slab(MAIN, 0.33); if (s > 0) slab(OPS, 0.33);
    const up = (x, y0, y1, d, c) => { for (const e of [-1, 1]) { const b = []; face(b, [x + e * 0.06, y0, zAt(-d)], [x + e * 0.06, y0, zAt(0)], [x + e * 0.06, y1, zAt(0)], [x + e * 0.06, y1, zAt(-d)], [e, 0, 0]); put(c, b); } lip(fine([[x + 0.06, y0, 1, 0], [x + 0.06, y1, 1, 0]], 0.5), () => c, { long: 1.2, curl: 0.4, thick: 0.12, both: true }); };
    if (s < 0) { for (const F of [SECOND, MAIN, OPS]) for (const x of [-IN, -LANE, LANE, IN]) up(x, F, F + RISE - 0.24, 4.4, Math.abs(x) < 2 ? C.char : D[3]); } else for (const x of [-IN, IN]) up(x, LOWER, MAIN - 0.24, 4.2, D[3]);
    // pipes and cable that ran through: each comes out of that bulkhead, under a deck, and hangs from there
    const deckheads = s > 0 ? [[MAIN - 0.45, 4.2]] : [[MAIN - 0.45, 4.4], [OPS - 0.45, 4.4], [ROOF - 0.5, 4.4]];
    for (const [y, d] of deckheads) for (let i = 0; i < 9; i++) { const x = -8.6 + i * 2.1 + rnd2(r) * 0.5, l = -0.6 + r() * 1.5, drop = 0.3 + r() * 1.3; if (i % 3 === 2) { R.pipe(g, [C.pipeR, C.lag, C.pipeB][i / 3 | 0], 0.07, [[x, y, zAt(-d)], [x, y, zAt(l - 0.4)], [x + rnd2(r) * 0.2, y - drop * 0.5, zAt(l + 0.25)]], 8, false); continue; } let p = [x, y, zAt(-d)]; for (const [u, v] of [[l - 0.5, 0.02], [l - 0.1, 0.16], [l + 0.12, 0.55], [l + 0.16, 1]]) { const q = [x + rnd2(r) * 0.05, y - drop * v, zAt(u)]; R.rod(g, D[0], 0.022, p, q, 5); p = q; } }
    const m = new THREE.Mesh(bakeGeometry(g), vertexMat); m.geometry.translate(X, 0, Z); m.castShadow = m.receiveShadow = true; return m;
  }
  // Plating is thin, and where a bulkhead meets a deckhead the sun would get in by the seam: a lining just under her outer skin, all of one piece,
  // never seen, that does nothing but keep it out (openings left where there are any)
  lining() {
    const P3 = [], I = [], quad = (...c) => { const n = P3.length / 3; for (const [x, y, z] of c) P3.push(X + x, y, Z + z); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const flat = (y, a, b, c, d) => quad([a, y, c], [b, y, c], [b, y, d], [a, y, d]), sideX = (x, c, d, y, y1) => quad([x, y, c], [x, y, d], [x, y1, d], [x, y1, c]), sideZ = (z, a, b, y, y1) => quad([a, y, z], [b, y, z], [b, y1, z], [a, y1, z]);
    const [hx0, hx1, hz0, hz1] = HOUSE, [lx0, lx1, lz0, lz1] = LOBBY, F = BRIDGE, top = F + 3.68, e = 0.07, half = 0.62;
    // the bridge: its roof, below and above the glass on three sides, the after bulkhead
    flat(top, hx0 - e, hx1 + e, hz0 - e, hz1 + 0.05); for (const [y, y1] of [[F - 0.1, F + 1.05], [F + 2.32, top]]) { sideX(hx0 - e, hz0 - e, hz1 + 0.05, y, y1); sideX(hx1 + e, hz0 - e, hz1 + 0.05, y, y1); sideZ(hz0 - e, hx0 - e, hx1 + e, y, y1); }
    sideZ(hz1 + 0.05, hx0 - e, lx0, F - 0.1, top); sideZ(hz1 + 0.05, lx1, hx1 + e, F - 0.1, top); sideZ(hz1 + 0.05, lx0, lx1, F + 3.2, top);
    // the lobby, with its door aft
    { const t = F + 3.24; flat(t, lx0 - 0.05, lx1 + 0.05, lz0, lz1 + 0.05); sideX(lx0 - 0.05, lz0, lz1 + 0.05, F - 0.1, t); sideX(lx1 + 0.05, lz0, lz1 + 0.05, F - 0.1, t); sideZ(lz1 + 0.05, lx0 - 0.05, -half, F - 0.1, t); sideZ(lz1 + 0.05, half, lx1 + 0.05, F - 0.1, t); sideZ(lz1 + 0.05, -half, half, F + 2.2, t); }
    // the deck they stand on, over the cabins and the hangar; its sides; the hangar's front, open where the door is; the way out to the foredeck
    { const y = ROOF - 0.04, w = 11.35; flat(y, -w, w, FRONT - 0.2, 23.95); for (const s of [-1, 1]) { sideX(s * w, FRONT - 0.2, 23.95, MAIN - 0.1, y); sideZ(23.95, s < 0 ? -w : 5.5, s < 0 ? -5.5 : w, MAIN - 0.1, y); } sideZ(23.95, -5.5, 5.5, MAIN + 5.75, y); sideZ(FRONT - 0.2, -w, w, OPS - 0.3, y); flat(OPS - 0.12, -LANE - 0.4, LANE + 0.4, -29.5, FRONT); for (const s of [-1, 1]) sideX(s * (LANE + 0.3), -29.5, FRONT, MAIN - 0.1, OPS - 0.12); }
    // the flight deck over the stores bay, round its hatch, and her sides below it
    { const y = MAIN - 0.04, w = IN + 0.15, [a, b, c, d] = HATCH, z1 = HOLD[3] + 0.15; flat(y, -w, a, 23.95, z1); flat(y, b, w, 23.95, z1); flat(y, a, b, 23.95, c); flat(y, a, b, d, z1); for (const s of [-1, 1]) sideX(s * w, FRONT, z1, LOWER, y); sideZ(z1, -w, w, SECOND - 0.2, y); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.name = 'lining'; m.castShadow = true; m.matrixAutoUpdate = false; this.W.scene.add(m); return m;
  }
  // plates and gear thrown up by the magazine, that come down in the sea
  plates() {
    const g = new THREE.Group(); P.box(g, '#3a3f42', 1, 0.09, 0.75, 0, 0, 0); P.box(g, '#24272a', 0.12, 0.16, 0.8, 0.2, 0.08, 0, 0, 0.3); P.box(g, '#4d5357', 0.5, 0.07, 0.5, -0.5, 0.1, 0.1, 0.2, 0.4, 0.5);
    const n = 64, m = new THREE.InstancedMesh(bakeGeometry(g), vertexMat, n), r = mulberry32(417); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.visible = false; this.W.scene.add(m); this.fly = m;
    return Array.from({ length: n }, (_, i) => { const a = r() * 6.283, out = 10 + r() ** 0.7 * 62, T2 = 2.2 + r() * 3.6; return { from: at3((r() - 0.5) * 16, 11 + r() * 8, -17 + (r() - 0.5) * 20), end: at3(Math.cos(a) * (13 + out), SEA - 0.4, -17 + Math.sin(a) * (20 + out)), T: T2, h: 1.23 * T2 * T2, ax: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), spin: 6 + r() * 16, s: V(0.5 + r() * 2.2, 1, 0.4 + r() * 1.8).multiplyScalar(i % 5 ? 0.7 : 1.35), wait: r() * 0.35 }; });
  }

  // ---------------- the clock ----------------
  get left() { return this.at ? Math.max(0, this.at - this.g.time) : 0; }
  clock() { return '0:' + String(Math.ceil(this.left)).padStart(2, '0'); }
  place(s, c4, g) {
    s.gone = true; this.g = g; if (c4) { s.c4 = c4; c4.show('00:' + FUSE); } const n = this.spots.filter((q) => !q.gone).length, say = (l) => (g.mate && g.mate.on ? g.mate.say(l, true) : g.hud.toast(l, 3));
    if (n) { say(n === 2 ? 'Charge set. Two to go.' : `Charge set. Last one: the ${this.spots.find((q) => !q.gone).name}.`); return; }
    this.burn(g, 'All three are on one clock. Forty-five seconds. Up the aft stairs and over the stern!');
  }
  // blown up by something of his own (charges.js): it needs no charge any more; after the last of them the fire gives him as long as the clock would
  hit(s, g) {
    s.gone = true; this.g = g; const left = this.spots.filter((q) => !q.gone), l = `The ${s.name} is wrecked.`;
    if (left.length) { const say = left.length === 2 ? `${l} Two to go.` : `${l} Last one: the ${left[0].name}.`; if (g.mate && g.mate.on) g.mate.say(say, true); else g.hud.toast(say, 3); return; }
    this.burn(g, `${l} Fire is working toward the magazine. Forty-five seconds. Over the stern!`);
  }
  burn(g, l) { this.at = g.time + FUSE; this.last = FUSE + 1; g.hud.banner(`${FUSE} SECONDS: GET OFF THE SHIP`, '#ffc27a'); if (g.mate && g.mate.on) g.mate.say(l, true); else g.hud.toast(l, 3); }
  // asked when there is nothing else for him to do here
  prompt(pl) { return this.at && pl.alive && this.off(pl.pos) < HURT + 60 ? `Detonation in <b>${this.clock()}</b>${this.off(pl.pos) < HURT ? ' &nbsp;·&nbsp; too close, get clear' : ' &nbsp;·&nbsp; you are clear'}` : ''; }

  update(dt, g) {
    this.g = g; if (this.dim) this.darken(g); this.hum(g); const T = this.task;
    T.note = T.done ? '' : this.at ? `detonation in ${this.clock()}` : this.t >= 0 ? '' : `${this.spots.filter((s) => s.gone).length} of ${this.spots.length} charges`;
    if (this.at) {
      const left = this.at - g.time, tick = left > 3 ? Math.ceil(left) : Math.ceil(left * 2) / 2; let lit = false; if (tick < this.last && left > 0.05) { this.last = tick; this.lit = g.time + 0.09; lit = true; }
      for (const s of this.spots) if (s.c4) { if (lit) { g.audio.charge('beep', s.at, 0.8); s.c4.show('00:' + String(Math.ceil(left)).padStart(2, '0')); } s.c4.led.material = g.time < this.lit ? s.c4.on : s.c4.off; s.c4.halo.visible = g.time < this.lit; }
      if (left <= 0) { this.at = 0; this.t = 0; this.strip(); }
    }
    if (this.plume > g.time && this.down && (this.puff -= dt) <= 0) this.column(g);
    if (this.t < 0 || this.t > 90) return; const t0 = this.t, t = (this.t += dt); this.end(t0, t, g);
  }
  // Her engines: a roar in the engine room, loud through the deck over it, a deep drone everywhere else aboard, and out of her funnels over the
  // water round about. They stop for good with the first blast.
  hum(g) {
    const c = g.camera.position, x = c.x - X, z = c.z - Z, y = c.y; if (this.down || this.t >= 0 || Math.hypot(x, z) > 190) { g.audio.shipEngine(0, 400, null); return; }
    const n = Math.abs(x) > BEAM || Math.abs(z) > 64 ? 0 : cellAt(x, y, z), d = Math.hypot(x, y - LOWER - 2, z - 19), by = 1 / (1 + Math.max(0, d - 8) / 45); let vol, cut;
    if (n === POWER) { vol = 1.15; cut = 9000; } else if (n === AFT(0) || n === BAY) { vol = 0.62 + 0.3 * by; cut = 1300 + 900 * by; } else if (n) { vol = 0.4 + 0.42 * by; cut = 650 + 750 * by; }
    else { const o = Math.max(0, Math.abs(x) - BEAM, Math.abs(z) - 64); vol = 0.5 * (0.55 + 0.45 * by) * Math.max(0, 1 - o / 110) ** 2; cut = 520 + 500 * by; }
    g.audio.shipEngine(vol, cut, _hum.set(X, LOWER + 2, Z + 19));
  }
  // the black smoke that stands over her, out of the fore half, for as long as any of it is above the water
  column(g) {
    const M = this.now[1], p = V(X, ROOF, Z - 12).applyMatrix4(M), q = V(X, ROOF, Z - 24).applyMatrix4(M), top = Math.max(p.y, q.y), k = clamp((top - SEA + 1) / 14, 0, 1); this.puff = 0.24; if (top < SEA - 1.5) { this.plume = 0; return; } if (this.off(g.camera.position) > 640) return; if (q.y > p.y) p.copy(q); p.y = Math.max(SEA + 1.5, p.y);
    g.effects.blasts.heap(p, 1, 6 * k + 2, 1.5, 6 * k + 2, { s0: 3.5 + 3 * k, s1: 17 + 12 * k, rate: 0.17, heat: 0.7 * k, tau: 0.5, rise: 2.4, d0: 0.2, d1: 0.16, a: 0.5 + 0.2 * k, tint: [0.09, 0.085, 0.082], spin: 0.4 }, () => ({ life: 9 + Math.random() * 3, v: [1.1 + rnd(0.7), 4.5 + 3 * k + Math.random() * 1.6, 0.6 + rnd(0.7)] }));
  }
  strip() { for (const s of this.spots) if (s.c4) { s.c4.group.removeFromParent(); s.c4.dispose(); s.c4 = null; } }

  // ---------------- her end ----------------
  end(t0, t, g) {
    const E = g.effects, C2 = g.campaign, at = (x) => t0 <= x && t > x, near = this.off(g.camera.position) < 640, pl = g.player, d = this.off(pl.pos), shake = (k, r) => { if (d < r) { pl.shakeT = Math.max(pl.shakeT, k * (1 - d / r)); buzz([60, 30, 140], { gap: 0, kind: 'boom', pri: 3 }); } };
    const ball = (x, y, z, n, w, h, dd, o, each) => { if (near) E.blasts.heap(at3(x, y, z), n, w, h, dd, o, each); }, spout = (x, z, k) => { if (near) E.waterspout(at3(x, SEA, z), k); };
    if (at(0)) { // the engine room: fire out of whatever is open, the sea thrown up along her sides
      this.killed(g); C2.explode(at3(0, LOWER + 2, 17), 16, 240); shake(0.5, 160);
      ball(0, MAIN + 2.6, 24.5, 9, 7, 3, 1, { s0: 1.6, s1: 5, rate: 4, heat: 2.1, tau: 0.3, life: 2.4, rise: 2.2, d0: 2.4 }, (i) => ({ v: [rnd(4), 1 + Math.random() * 4, 8 + i * 2.6] })); ball(HOLDWAY.x, MAIN + 1, 47, 6, 1.6, 1, 3, { s0: 1, s1: 3.4, rate: 4, heat: 2.1, tau: 0.3, life: 2, rise: 2.5, d0: 2.6 }, () => ({ v: [rnd(2), 9 + Math.random() * 9, rnd(2)] })); ball(0, ROOF + 4, 12, 7, 4, 1, 4, { s0: 1.4, s1: 5, rate: 3, heat: 1.9, tau: 0.4, life: 3, rise: 3, d0: 2 }, () => ({ v: [rnd(3), 8 + Math.random() * 10, rnd(3)] }));
      for (const s of [-1, 1]) for (const z of [12, 21]) spout(s * 15.5, z, 2.0);
    }
    if (at(GO)) { // the magazine
      const c = at3(0, 10, -17); this.fall(g); this.go = true; C2.explode(c, 34, 300); C2.explode(at3(0, 3, 58), 24, 260); this.hurt(g); shake(1, 260); g.audio.explosion(at3(0, 8, 8)); if (d < HURT * 1.5 && pl.alive) { pl.dazeT = Math.max(pl.dazeT || 0, 3 * (1 - d / (HURT * 1.5))); g.audio.concuss(0.7 * (1 - d / (HURT * 1.5))); }
      for (const s of [-1, 1]) spout(s * (16 + Math.random() * 3), -13 + s * 7, 3.2 + Math.random()); this.plume = g.time + 40; this.puff = 2.4; // (the water first: there are only so many lumps of cloud, and the fire must have its own)
      ball(0, 12, -14, 26, 20, 8, 26, { s0: 6, s1: 19, rate: 2.4, d0: 1.9, d1: 0.9, rise: 5, tint: [0.085, 0.08, 0.076] }, () => ({ heat: 1.8 + Math.random() * 0.6, tau: 0.9 + Math.random() * 0.7, life: 5 + Math.random() * 3, v: [rnd(13), 9 + Math.random() * 22, rnd(13)] }));
      this.fires = [[0, -17], [-5, -6], [5, 3], [1, 17]].map(([x, z], i) => { const own = at3(x, ROOF + 0.6, z), b = { p: own.clone(), until: g.time + 60, slow: g.time + 24, t: i * 0.05 }; C2.burning.push(b); return { b, own, i: z > BREAK ? 0 : 1 }; });
    }
    if (near) {
      if (at(GO + 0.3)) ball(0, 26, -14, 12, 9, 12, 9, { s0: 5, s1: 17, rate: 1.7, d0: 1.9, d1: 0.9, rise: 7, tint: [0.085, 0.08, 0.076] }, () => ({ heat: 1.7 + Math.random() * 0.5, tau: 1 + Math.random() * 0.7, life: 5.5 + Math.random() * 3, v: [rnd(5), 16 + Math.random() * 18, rnd(5)] }));
      if (at(GO + 0.9)) ball(0, 24, -12, 20, 18, 22, 18, { s0: 7, s1: 24, rate: 0.5, heat: 0.6, tau: 0.5, rise: 3.4, d0: 0.85, d1: 0.7, tint: [0.075, 0.07, 0.068] }, (i) => ({ late: i * 0.09, life: 10 + Math.random() * 6, v: [rnd(3), 7 + Math.random() * 9, rnd(3)] }));
      for (const [x, z, y, k] of [[3.1, 14, 9, 1.8], [4.4, -4, 8, 1.4], [5.6, 34, 6, 1.6], [7.8, -22, 7, 1.1], [10, 20, 5, 1.0]]) if (at(x)) { _p.set(X + rnd(5), Math.max(SEA + 0.6, y), Z + z); E.explosion(_p, k); g.audio.explosion(_p); }
      // water closing over her: spray along her sides and boiling where she broke
      const over = GO + SETTLE * 0.82, left = clamp(1 - (t - over) / 9, 0, 1); if (t > GO && left > 0 && (this.foam = (this.foam || 0) - dt3(t, t0)) <= 0) { this.foam = 0.09 / Math.max(0.25, left); const m = Math.random() < 0.4, z = m ? BREAK + rnd(5) : BOW + 6 + Math.random() * 122, s = Math.random() < 0.5 ? -1 : 1, x = m ? rnd(13) : s * (wide(z, MAIN) + 0.6 + Math.random() * 2.4), k = (m ? 6 : 3.4) + Math.random() * 3; E.water.add(X + x, SEA, Z + z, k * (0.4 + 0.6 * left), { jet: Math.random() < 0.25 ? 0.5 : 0.12, out: 3.2, ring: 3.2 }); if (Math.random() < 0.75 * left) { const q = E.soften(X + x, SEA + 0.6, Z + z, 0xd3dcde, 2.6 + Math.random() * 2.6, 3); q.vel.set(rnd(1.2), 1 + Math.random() * 2, rnd(1.2)); q.alpha = 0.3; q.grow = 2.1; } }
    }
    if (t > GO && this.down) {
      if (t0 < GO + SETTLE) { this.pose(t - GO); for (const f of this.fires) { f.b.p.copy(f.own).applyMatrix4(this.now[f.i]); if (f.b.p.y < SEA + 0.4) f.b.until = 0; } } this.throwPlates(t - GO, near ? g : null); for (const x of [2.5, 6, 10, 14, 19, 26]) if (at(GO + x)) this.W.stirred++;
      if (at(GO + 0.25)) this.hide(g); if (at(3.6)) { if (!this.task.done) C2.finish(this.task); if (g.mate && g.mate.on) g.mate.say('Her back is broken. She is going down.', true); }
      if (at(GO + SETTLE * 0.8)) shake(0.3, 200); if (t > GO + SETTLE + 7) { this.pose(99); this.fly.visible = false; this.fires = []; this.hide(g); this.W.stirred++; this.t = 99; }
    }
  }
  // the two halves, t seconds after she broke: slowly at first, by the broken end, the far end rising; then all the way down, and level on the bed
  pose(t) {
    const u = clamp(t / SETTLE, 0, 1), fall = u * u * (1.9 - 0.9 * u), slow = smoothstep(0, SETTLE * 0.9, t), tilt = smoothstep(0, 0.42, u) * (1 - smoothstep(0.7, 0.97, u));
    this.halves.forEach((h, i) => { this.now[i].copy(this.matrix(LIES[i], i, fall, slow, tilt)); for (const e of h.list) this.move(e, this.now[i]); });
  }
  matrix(L, i, fall, slow, tilt) {
    const bed = this.W.heightAt(X + L.dx, Z + L.mid + L.dz), rest = bed - 0.9 + Math.abs(Math.sin(L.roll)) * BILGE * 0.8; _q.setFromEuler(_e.set(L.dip * tilt, L.yaw * slow, L.roll * slow, 'YXZ')); // (rolled over, she lies on the turn of her bilge)
    return _m.compose(_p.set(X + L.dx * slow, KEEL + (rest - KEEL) * fall, Z + L.mid + L.dz * slow), _q, _s.set(1, 1, 1)).multiply(_n.makeTranslation(-X, -KEEL, -Z - L.mid));
  }
  move(e, M) { const o = e.obj; if (!e.stood) { o.updateMatrix(); e.stood = o.matrix.clone(); o.matrixAutoUpdate = false; } if (M) o.matrix.multiplyMatrices(M, e.stood); else { o.matrix.copy(e.stood); e.stood = null; } e.box = null; o.updateMatrixWorld(true); }
  throwPlates(t, g) {
    const F = this.fly; if (!F.visible) return; let any = false; this.bits.forEach((b, i) => {
      const u = clamp((t - b.wait) / b.T, 0, 1), gone = u >= 1; if (!gone) any = true; else if (!b.wet) { b.wet = true; if (g && i % 2 === 0) g.effects.water.add(b.end.x, SEA, b.end.z, 5 + b.s.x * 3, { ring: 1.6 }); }
      _p.lerpVectors(b.from, b.end, u); _p.y += 4 * b.h * u * (1 - u); F.setMatrixAt(i, _m.compose(_p, _q.setFromAxisAngle(b.ax, u * b.spin), gone ? _s.setScalar(1e-4) : _s.copy(b.s)));
    }); F.instanceMatrix.needsUpdate = true; if (!any) F.visible = false;
  }
  // the ship as she was is gone: what could be stood on, walked through and lit; the wreck lies there
  fall() {
    if (this.down) return; if (this.g && this.g.wreckage) this.g.wreckage.rebuild((s) => s.some((N) => this.aboard(N.p, 6))); // (what was blown off her before: she goes down as she was built)
    const W = this.W, ph = W.physics, box = (q) => q.x > X - 20 && q.x < X + 20 && q.z > Z + BOW - 6 && q.z < Z + STERN + 6; this.down = true; this.lined.visible = false; this.lost = []; this.strip();
    // (what is seen only from inside her is not needed any more, nor her lamps' tubes, nor her cable; the torn ends are)
    if (this.tackle) { W.culled.splice(W.culled.indexOf(this.tackle), 1); this.tackle.obj.removeFromParent(); }
    this.inner = []; this.halves.forEach((h, i) => { const gone = (e) => e.inner || e.obj.material === GLOW; this.inner.push(h.list.filter(gone)); h.list = h.list.filter((e) => !gone(e)); for (const e of this.inner[i]) { const j = W.culled.indexOf(e); if (j >= 0) W.culled.splice(j, 1); e.obj.removeFromParent(); } const m = this.torn[i]; m.matrixAutoUpdate = true; W.scene.add(m); const e = W.cull(m, X, Z + BREAK, 16); e.ship = e.end = true; h.list.push(e); });
    for (const c of [...ph.query(X - 20, Z + BOW - 6, X + 20, Z + STERN + 6)]) { const x = c.type === 'cyl' ? c.x : (c.minX + c.maxX) / 2, z = c.type === 'cyl' ? c.z : (c.minZ + c.maxZ) / 2; if (!box({ x, z }) || c.kind === 'vehicle') continue; ph.remove(c); this.lost.push(c); }
    const take = (k) => { const all = W[k] || [], mine = all.filter((q) => (q.minX !== undefined ? box({ x: (q.minX + q.maxX) / 2, z: (q.minZ + q.maxZ) / 2 }) : box(q))); W[k] = all.filter((q) => !mine.includes(q)); return mine; }; this.was = { decks: take('decks'), ladders: take('ladders'), landings: take('landings') };
    for (const c of W.covers || []) if (box({ x: (c.minX + c.maxX) / 2, z: (c.minZ + c.maxZ) / 2 })) { c.tall = c.top; c.top = -99; }
    this.rooms = W.houses.filter((h) => h.ship); for (const h of this.rooms) { h.tall = h.top; h.top = undefined; this.shade(h, -999); } this.dim = true;
    // what a diver bumps into: columns up to the highest of her that lies over each spot of the bed
    this.blocks = []; const v = _p, G = 2.4, solid = (x, y, z, i) => z > (i ? BOW : BREAK) && z < (i ? BREAK : STERN) && y > KEEL && (y < MAIN ? Math.abs(x) < wide(z, y) : y < ROOF ? z > -30 && z < 24 && Math.abs(x) < Math.min(S.sideAt(y), z < -24 ? 7 + (z + 30) : 99) : y < BRIDGE + 5.4 && z > -23.6 && z < -11.4 && Math.abs(x) < 9);
    LIES.forEach((L, i) => {
      const M = this.matrix(L, i, 1, 1, 0).clone(), box = new THREE.Box3(at3(-13, KEEL, i ? BOW : BREAK), at3(13, ROOF + 5.4, i ? BREAK : STERN)).applyMatrix4(M); inv.copy(M).invert();
      for (let x = box.min.x; x < box.max.x; x += G) for (let z = box.min.z; z < box.max.z; z += G) { const cx = x + G / 2, cz = z + G / 2, bed = W.heightAt(cx, cz); for (let y = box.max.y; y > bed; y -= 0.6) { v.set(cx, y, cz).applyMatrix4(inv); if (!solid(v.x - X, v.y, v.z - Z, i)) continue; this.blocks.push(ph.add({ type: 'box', kind: 'static', keep: true, surf: 'metal', minX: x - 0.02, maxX: x + G + 0.02, minY: bed - 2, maxY: y, minZ: z - 0.02, maxZ: z + G + 0.02 })); break; } }
    });
    for (const b of this.bits) b.wet = false; this.fly.visible = this.t >= 0 && this.t < 90; W.shutIn = false; W.cullTick = 0; W.stirred++;
  }
  shade(h, v) { const W = this.W; if (!W.rooms) return; W.rooms.data[(W.houses.indexOf(h) * W.rooms.tex.image.width + 1) * 4 + 1] = v; W.rooms.tex.needsUpdate = true; }
  // lamps out, and what lay about on her gone with her (when the game has them: a wreck from a saved game is there before they are)
  darken(g) {
    const C2 = g.campaign, L = this.W.lights; if (!L || !C2.lamps) return; this.dim = false; this.dark = [];
    this.drowned = C2.lamps.list.filter((l) => this.aboard(l, 1)); for (const l of this.drowned) l.sunk = true; // (every one of them: those shot dark before she went too)
    for (const l of L) { const q = l.at || l.lens || l.c; if (l.dead || l.gone || !q || !q.isVector3 || ['torch', 'search', 'head'].includes(l.kind) || !this.aboard(q, 1)) continue; l.dead = true; if (l.kind === 'dot') l.show(false); if (l.kind === 'flood') l.lamp.heads--; this.dark.push(l); }
    for (const l of this.drowned) C2.lamps.refresh(l);
    for (const q of L) for (const k of ['husk', 'off']) if (q.dead && q[k] && this.aboard(q.at || q.lens || q.c, 1) && q[k].parent === g.scene) q[k].visible = false;
    const O = g.loot; for (const q of [...O.items]) if (this.aboard(q.pos || q.holder.position, 1)) O.remove(q); this.chests = O.chests.filter((c) => this.aboard(c.pos, 1)); O.chests = O.chests.filter((c) => !this.chests.includes(c)); for (const c of this.chests) c.group.visible = false;
  }
  killed(g) {
    for (const q of [...g.actors]) if (q.alive && this.aboard(q.pos, 1.5)) { if (q.isPlayer) q.takeRaw(999, 'blast'); else q.takeDamage(999, g.player, false, at3(0, 4, 17), 'blast'); }
    const m = g.mate; if (m && m.on && m.reset && this.off(m.pos) < LETHAL && this.off(g.player.pos) > LETHAL) m.reset(); // (he was right behind him)
  }
  hurt(g) { const pl = g.player, d = this.off(pl.pos); this.killed(g); if (pl.alive && d < HURT) pl.takeRaw(d < 9 ? 999 : d < LETHAL ? 170 : Math.round(70 * (1 - (d - LETHAL) / (HURT - LETHAL)) ** 1.3), 'blast'); }
  // (the dead go down with her)
  hide(g) { const C2 = g.campaign; g.effects.wipe((q) => this.aboard(q, 3) && q.y > SEA + 0.2); for (const s of this.poi.base.group.members) if (!s.alive && this.aboard(s.pos, 4)) { s.mode = 'off'; s.model.root.visible = false; C2.bodies = C2.bodies.filter((b) => b !== s); } }

  finish() { this.at = 0; this.strip(); for (const s of this.spots) s.gone = true; this.fall(); this.t = 99; this.fly.visible = false; this.pose(99); }
  restore() {
    this.at = 0; this.t = -1; this.go = false; this.plume = 0; for (const f of this.fires) f.b.until = 0; this.fires = []; this.strip(); for (const s of this.spots) s.gone = false; if (!this.down) return; const W = this.W, ph = W.physics, g = this.g; this.down = false; this.lined.visible = true; this.fly.visible = false; this.dim = false; if (this.tackle) { W.culled.push(this.tackle); W.scene.add(this.tackle.obj); }
    this.halves.forEach((h, i) => { for (const e of h.list.filter((q) => q.end)) { W.culled.splice(W.culled.indexOf(e), 1); e.obj.removeFromParent(); this.move(e, null); } h.list = h.list.filter((q) => !q.end); for (const e of h.list) this.move(e, null); for (const e of this.inner[i]) { W.culled.push(e); W.scene.add(e.obj); h.list.push(e); } });
    for (const c of this.blocks) ph.remove(c); for (const c of this.lost) ph.add(c); this.blocks = this.lost = []; for (const k in this.was) W[k] = [...this.was[k], ...W[k]]; for (const c of W.covers || []) if (c.tall !== undefined && c.top === -99) c.top = c.tall;
    for (const h of this.rooms) { h.top = h.tall; this.shade(h, h.top - 0.3); } if (g) { for (const l of this.drowned || []) l.sunk = false; for (const l of this.dark || []) g.campaign.lights.revive(l); for (const l of this.drowned || []) g.campaign.lamps.refresh(l); for (const l of W.lights || []) for (const k of ['husk', 'off']) if (l[k]) l[k].visible = true; for (const c of this.chests || []) { c.group.visible = true; g.loot.chests.push(c); } } this.dark = this.chests = this.drowned = []; W.cullTick = 0; W.stirred++;
  }
}
const rnd2 = (r) => r() * 2 - 1, dt3 = (t, t0) => t - t0;