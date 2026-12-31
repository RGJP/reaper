// The Ironwake field, in deep water off the north-west coast: three platforms and a small one for the flare, joined in a ring by
// four bridges and to the land by nothing. Whoever wants on comes by boat, or swims, to one of the landings just over the water,
// and climbs. Alpha drills, Bravo sorts what comes up, Charlie is where the crew live and where the control room is.
// Laid out by hand in metres from the middle of the ring, y = 0 being the main deck, thirteen metres over the sea
// (rigparts.js: what stands on it). There is one deck to walk on for the garrison (World.decks); what is higher is climbed to.
import * as THREE from 'three';
import { SHINE } from './look.js';
import * as P from './props.js';
import * as K from './portparts.js';
import * as R from './rigparts.js';
import { C } from './rigparts.js';
import { cage as hoops } from './cage.js';
import { sign } from './outpost.js';
import { softGlow, LIGHT_MATS } from './lamps.js';
import { flare } from './campfire.js';
import { SEA } from './world.js';

const { COL } = P, N = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const toward = (dx, dz) => Math.atan2(-dx, -dz); // the way a man looks who looks that way
// the platforms: their decks (x0, x1, z0, z1), how many legs along x and z, what the deck is painted
const RIGS = {
  alpha: { at: [-58, -14, -54, -14], legs: [3, 2], deck: C.red }, bravo: { at: [16, 56, -56, -16], legs: [2, 2], deck: C.grey },
  charlie: { at: [8, 52, 16, 56], legs: [3, 2], deck: C.green }, flare: { at: [-52, -36, 26, 42], legs: [2, 2], deck: C.grey },
};
const BRIDGES = [['x', -14, 16, -30], ['z', -16, 16, 30], ['x', -36, 8, 34], ['z', -14, 26, -44]]; // along, from, to, where across
const WIDE = 3; // metres, a bridge
const LAND = -11.4; // the landings' floor: a step up from the sea at -13
// the ways up. side: which way is out; at: along that edge
const LANDINGS = [['alpha', 'w', -36], ['alpha', 'n', -36], ['bravo', 'n', 41], ['bravo', 'e', -30], ['charlie', 'e', 29], ['charlie', 's', 28], ['flare', 'w', 31]];
const OUT = { w: [-1, 0], e: [1, 0], n: [0, -1], s: [0, 1] };

export function buildRigs(k) {
  const { W, p, base, box, put, lamp, post, loot, chest, bags, house, y0, f0 } = k, ph = W.physics, SEAL = SEA - y0;
  // all of it is steel, but for the sandbags
  const solid = (...a) => { const c = k.solid(...a); c.surf ||= 'metal'; return c; }, round = (...a) => { const c = k.round(...a); c.surf ||= 'metal'; return c; };
  const grp = () => new THREE.Group(), X = p.x, Z = p.z, bulbs = [], reds = [];
  W._floor = y0; // (what is put down stands on the deck, not on the sea bed: World.groundUnder)
  // something to run into, and to be shot at: no part of what a charge can cut (keep)
  const hard = (x0, x1, y, y1, z0, z1, surf = 'metal', more) => ph.add({ type: 'box', kind: 'static', surf, keep: true, ...more, minX: X + x0, maxX: X + x1, minY: y0 + y, maxY: y0 + y1, minZ: Z + z0, maxZ: Z + z1 });
  const pole = (x, z, r, y, y1) => ph.add({ type: 'cyl', kind: 'static', surf: 'metal', keep: true, x: X + x, z: Z + z, r, minY: y0 + y, maxY: y0 + y1 });
  const deck = (x0, x1, z0, z1) => (W.decks || (W.decks = [])).push({ minX: X + x0, maxX: X + x1, minZ: Z + z0, maxZ: Z + z1, y: y0 });
  const bedAt = (x, z) => W.heightAt(X + x, Z + z) - y0;
  // a tube with something solid along it: in one piece if it is level and square, else in steps
  const brace = (g, a, b, r, c, seg = 8) => {
    R.rod(g, c, r, a, b, seg); const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], flat = d.filter((v) => Math.abs(v) > 0.01).length === 1, n = flat ? 1 : Math.ceil(Math.hypot(...d) / 1.4);
    for (let i = 0; i < n; i++) { const lo = (q) => Math.min(a[q] + d[q] * i / n, a[q] + d[q] * (i + 1) / n) - r * (flat ? 1 : 0.75), hi = (q) => Math.max(a[q] + d[q] * i / n, a[q] + d[q] * (i + 1) / n) + r * (flat ? 1 : 0.75); hard(lo(0), hi(0), lo(1), hi(1), lo(2), hi(2), 'metal', { breaks: true }); }
  };
  // rungs from foot to top on the edge they lean against; nx, nz: out from it; back: how far off that edge it stands, on brackets at the heights in grips
  const ladder = (x, z, nx, nz, foot, top, cage, back = 0, grips = []) => {
    const g = grp(), sx = nx ? 0 : 0.3, sz = nz ? 0 : 0.3, rise = top - foot; for (const s of [-1, 1]) P.box(g, C.rail, nx ? 0.09 : 0.05, rise + 1.0, nz ? 0.09 : 0.05, x + s * sx, foot + (rise + 1.0) / 2, z + s * sz);
    for (let y = foot + 0.3; y < top; y += 0.4) P.box(g, C.zinc, nx ? 0.04 : 0.6, 0.04, nz ? 0.04 : 0.6, x, y, z);
    if (cage) K.add(g, hoops(0.3, foot + 2.5, top + 0.95, { r: 0.46, deep: 0.88 }), C.rail, x, 0, z, 0, Math.atan2(nx, nz)); // behind whoever climbs
    for (const y of grips) for (const s of [-1, 1]) P.box(g, C.rail, nx ? back : 0.05, 0.06, nz ? back : 0.05, x + s * sx - nx * back / 2, y, z + s * sz - nz * back / 2);
    if (back > 0.2) P.box(g, C.walk, nx ? back - 0.05 : 0.55, 0.03, nz ? back - 0.05 : 0.55, x - nx * (back / 2 + 0.03), top - 0.02, z - nz * (back / 2 + 0.03)); // a plate over the gap, to step off onto
    put(g, 0, 0); W.ladders.push({ x: X + x, z: Z + z, nx, nz, rung0: y0 + foot + 0.3, top: y0 + top, r: 0.85, minY: y0 + foot - 1.5, maxY: y0 + top + 0.3 });
  };
  const pale = { wall: P.paint(C.module), roof: P.paint('#5d6467') }, blue = { wall: P.paint(C.module2), roof: P.paint('#5d6467') }; // ribbed steel modules, as they were lifted aboard
  const flood = (x, z, yaw, h = 7) => { put(P.floodlight(h), x, z, yaw); round(x, z, 0.22, h); lamp(x, z, yaw, h); };
  const place = (g, x, z, w, h, d, yaw = 0, ly = 0) => { put(g, x, z, yaw, ly); if (w) { const t = Math.abs(Math.sin(yaw)) > 0.5; solid(x, z, t ? d : w, h, t ? w : d, ly); } };
  const sacks = (x, z, len, rows, ly) => { put(P.sandbags(len, rows), x, z, 0, ly); solid(x, z, len, rows * 0.23 + 0.08, 0.5, ly).surf = 'cloth'; };
  // a rail along an edge from a to b, left open over the stretches in `gaps`
  const railed = (g, along, at, a, b, gaps = [], y = 0) => {
    let from = a; for (const [u, v] of [...gaps].sort((m, n) => m[0] - n[0]).concat([[b, b]])) {
      if (u - from > 0.2) { const mid = (from + u) / 2, l = u - from; along === 'x' ? K.rail(g, [from, at], [u, at], y, 1.12, C.rail) : K.rail(g, [at, from], [at, u], y, 1.12, C.rail); along === 'x' ? solid(mid, at, l, 1.14, 0.1, y) : solid(at, mid, 0.1, 1.14, l, y); } from = v;
    }
  };

  // ---------------- decks and the legs under them ----------------
  for (const [name, { at: [x0, x1, z0, z1], legs: [nx, nz], deck: tone }] of Object.entries(RIGS)) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, small = w < 20;
    deck(x0, x1, z0, z1); hard(x0, x1, -1.5, 0, z0, z1);
    // the plates, each of its own shade, on girders; a coaming round the edge with the name on it
    { const g = grp(), a = Math.round(w / 4), b = Math.round(d / 4); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) P.box(g, tone[(i * 5 + j * 3 + ((i * j) % 3)) % 3], w / a - 0.025, 0.1, d / b - 0.025, x0 + (i + 0.5) * w / a, -0.05, z0 + (j + 0.5) * d / b); P.box(g, C.under, w - 0.1, 0.04, d - 0.1, cx, -0.1, cz); put(g, 0, 0); }
    { const g = grp(); for (const s of [-1, 1]) { P.box(g, C.girder, w + 0.12, 1.4, 0.12, cx, -0.72, cz + s * d / 2); P.box(g, C.girder, 0.12, 1.4, d + 0.12, cx + s * w / 2, -0.72, cz); P.box(g, C.walk, w + 0.16, 0.14, 0.17, cx, 0.03, cz + s * d / 2); P.box(g, C.walk, 0.17, 0.14, d + 0.16, cx + s * w / 2, 0.03, cz); P.box(g, C.under, w + 0.3, 0.1, 0.4, cx, -1.42, cz + s * d / 2); P.box(g, C.under, 0.4, 0.1, d + 0.3, cx + s * w / 2, -1.42, cz); }
      for (let i = 1; i < Math.round(w / 1.5); i += 2) for (const s of [-1, 1]) P.box(g, C.under, 0.08, 1.3, 0.14, x0 + i * 1.5, -0.72, cz + s * (d / 2 + 0.08)); for (let i = 1; i < Math.round(d / 1.5); i += 2) for (const s of [-1, 1]) P.box(g, C.under, 0.14, 1.3, 0.08, cx + s * (w / 2 + 0.08), -0.72, z0 + i * 1.5);
      for (let i = 1; i < Math.round(w / 4.4); i++) R.beam(g, C.under, 'z', d - 0.3, x0 + i * w / Math.round(w / 4.4), -0.62, cz, 0.35, 1.0); for (let i = 1; i < Math.round(d / 8); i++) R.beam(g, C.under, 'x', w - 0.3, cx, -0.82, z0 + i * d / Math.round(d / 8), 0.4, 1.3); put(g, 0, 0); }
    // the jacket
    const g = grp(), inset = small ? 2.2 : 4, r = small ? 0.6 : 0.85, lx = Array.from({ length: nx }, (_, i) => x0 + inset + i * (w - inset * 2) / (nx - 1)), lz = Array.from({ length: nz }, (_, i) => z0 + inset + i * (d - inset * 2) / (nz - 1)), bed = Math.min(...lx.flatMap((x) => lz.map((z) => bedAt(x, z)))), low = bed + 1.6;
    for (const x of lx) for (const z of lz) {
      const foot = bedAt(x, z) - 1; pole(x, z, r, foot, -1.5); for (const [a, b, c, q] of [[-9.6, -1.4, C.leg, r], [SEAL - 0.6, -9.6, C.splash, r * 1.01], [foot, SEAL - 0.6, C.growth, r * 1.06]]) P.cyl(g, c, q, q, b - a, x, (a + b) / 2, z, 0, 0, 0, 18);
      for (const y of [-2.2, -9.8]) P.cyl(g, C.girder, r * 1.18, r * 1.18, 0.35, x, y, z, 0, 0, 0, 18); // where the braces come in
      for (let i = 0; i < 3; i++) { const a = i / 3 * N * 2 + 0.5; P.cyl(g, C.growth, 0.42, 0.42, 3.4, x + Math.cos(a) * (r + 0.42), foot + 2.6, z + Math.sin(a) * (r + 0.42), 0, 0, 0, 10); } // the piles it is pinned down with
      if (!small) for (const s of [0.4, 1.9, 3.5]) { const a = Math.atan2(z - cz, x - cx) + s; R.rod(g, C.rust, 0.09, [x + Math.cos(a) * (r + 0.1), -1.5, z + Math.sin(a) * (r + 0.1)], [x + Math.cos(a) * (r + 0.1), SEAL - 1.5, z + Math.sin(a) * (r + 0.1)], 6); } // caissons and cables down them
    }
    const bays = []; for (const z of lz) for (let i = 0; i + 1 < nx; i++) bays.push([lx[i], z, lx[i + 1], z]); for (const x of lx) for (let i = 0; i + 1 < nz; i++) bays.push([x, lz[i], x, lz[i + 1]]);
    for (const [ax, az, bx, bz] of bays) {
      for (const [y, c] of [[-9.8, C.splash], [-17.2, C.growth], [low, C.growth]]) brace(g, [ax, y, az], [bx, y, bz], small ? 0.24 : 0.34, c, 10);
      const outer = az === bz ? az === lz[0] || az === lz[nz - 1] : ax === lx[0] || ax === lx[nx - 1]; if (!outer) continue; const q = small ? 0.2 : 0.28;
      brace(g, [ax, -2.4, az], [bx, -9.6, bz], q, C.brace); brace(g, [ax, -9.6, az], [bx, -2.4, bz], q, C.brace); brace(g, [ax, -17.4, az], [bx, low + 0.2, bz], q, C.growth); brace(g, [ax, low + 0.2, az], [bx, -17.4, bz], q, C.growth);
    }
    put(g, 0, 0);
    // what goes down to the bed: the wells, the risers
    const pipes = { alpha: [[-39, -43], [-36, -43], [-33, -43], [-39, -40], [-36, -40], [-33, -40], [-39, -37], [-36, -37], [-33, -37]], bravo: [[30, -48], [33, -48], [36, -48], [30, -45], [33, -45], [36, -45], [44, -20], [46, -20]], charlie: [[30, 20], [32, 20]], flare: [[-45, 35]] }[name], pg = grp();
    for (const [x, z] of pipes) { const f = bedAt(x, z) - 0.5, q = name === 'alpha' ? 0.38 : 0.3; pole(x, z, q, f, -1.4); P.cyl(pg, C.rust, q, q, -1.4 - SEAL + 0.6, x, (SEAL - 0.6 - 1.4) / 2, z, 0, 0, 0, 12); P.cyl(pg, C.growth, q * 1.05, q * 1.05, SEAL - 0.6 - f, x, (SEAL - 0.6 + f) / 2, z, 0, 0, 0, 12); for (const y of [-3, -7.5]) P.cyl(pg, C.dark, q * 1.35, q * 1.35, 0.2, x, y, z, 0, 0, 0, 12); }
    // the pipework slung under the deck
    if (!small) for (let i = 0; i < 6; i++) { const y = -1.95 - (i % 2) * 0.35, c = [C.pipe, C.pipeY, C.pipeR][i % 3], q = 0.1 + (i % 3) * 0.05; i < 3 ? R.rod(pg, c, q, [x0 + 2, y, cz - 6 + i * 4.3], [x1 - 2, y, cz - 6 + i * 4.3], 7) : R.rod(pg, c, q, [cx - 9 + i * 3.1, y, z0 + 2], [cx - 9 + i * 3.1, y, z1 - 2], 7); }
    if (pg.children.length) put(pg, 0, 0);
    // the rail, open where a bridge or a ladder comes in
    const gaps = { n: [], s: [], w: [], e: [] };
    for (const [along, a, b, q] of BRIDGES) for (const [end, side] of along === 'x' ? [[a, 'e'], [b, 'w']] : [[a, 's'], [b, 'n']]) { const edge = { n: z0, s: z1, w: x0, e: x1 }[side], span = along === 'x' ? [z0, z1] : [x0, x1]; if (Math.abs(edge - end) < 0.1 && q > span[0] && q < span[1]) gaps[side].push([q - WIDE / 2, q + WIDE / 2]); }
    for (const [who, side, q] of LANDINGS) if (who === name) gaps[side].push([q - 0.5, q + 0.5]);
    const rg = grp(); railed(rg, 'x', z0 + 0.12, x0 + 0.1, x1 - 0.1, gaps.n); railed(rg, 'x', z1 - 0.12, x0 + 0.1, x1 - 0.1, gaps.s); railed(rg, 'z', x0 + 0.12, z0 + 0.1, z1 - 0.1, gaps.w); railed(rg, 'z', x1 - 0.12, z0 + 0.1, z1 - 0.1, gaps.e); put(rg, 0, 0);
    for (let x = x0 + 2; x < x1; x += 8) for (const z of [z0, z1]) bulbs.push([x, -0.3, z + Math.sign(z - cz) * 0.35]); for (let z = z0 + 4; z < z1; z += 8) for (const x of [x0, x1]) bulbs.push([x + Math.sign(x - cx) * 0.35, -0.3, z]);
  }

  // ---------------- the landings, and the ladders up from them ----------------
  for (const [who, side, q] of LANDINGS) {
    const [x0, x1, z0, z1] = RIGS[who].at, [ox, oz] = OUT[side], ex = ox ? (ox > 0 ? x1 : x0) : q, ez = oz ? (oz > 0 ? z1 : z0) : q, at = (o, a) => [ex + ox * o + (oz ? a : 0), ez + oz * o + (ox ? a : 0)], rect = (o0, o1, a0, a1) => { const A = at(o0, a0), B = at(o1, a1); return [Math.min(A[0], B[0]), Math.max(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[1], B[1])]; };
    const g = grp(), [a0, a1, b0, b1] = rect(-1.2, 3.0, -2.6, 2.6); hard(a0, a1, LAND - 0.35, LAND, b0, b1); P.box(g, C.grey[1], a1 - a0, 0.08, b1 - b0, (a0 + a1) / 2, LAND - 0.04, (b0 + b1) / 2);
    for (let i = 0; i < 9; i++) { const [m, , n] = rect(-1.2 + i * 0.52, -1.2 + i * 0.52, 0, 0); P.box(g, C.dark, ox ? 0.03 : 5.2, 0.012, ox ? 5.2 : 0.03, m, LAND + 0.004, n); }
    for (const a of [-2.55, 2.55]) { const A = at(0.9, a); P.box(g, C.girder, ox ? 4.2 : 0.16, 0.3, ox ? 0.16 : 4.2, A[0], LAND - 0.22, A[1]); } for (const o of [-1.15, 2.95]) { const A = at(o, 0); P.box(g, C.walk, ox ? 0.16 : 5.2, 0.3, ox ? 5.2 : 0.16, A[0], LAND - 0.22, A[1]); }
    // hung from the deck, held off the jacket
    for (const a of [-2.4, 2.4]) { const A = at(-0.6, a), B = at(-0.6, a), D = at(2.7, a); R.rod(g, C.brace, 0.12, [A[0], -1.4, A[1]], [B[0], LAND - 0.2, B[1]], 8); pole(A[0], A[1], 0.12, LAND, -1.4); R.rod(g, C.brace, 0.09, [A[0], -7.2, A[1]], [D[0], LAND - 0.1, D[1]], 7); }
    // tyres and timbers to lie against, down into the water
    for (const a of [-1.9, 1.9]) { const A = at(3.12, a); P.cyl(g, C.splash, 0.17, 0.17, 4.4, A[0], LAND - 1.9, A[1], 0, 0, 0, 10); pole(A[0], A[1], 0.17, LAND - 4.1, LAND + 0.3); for (const y of [-0.5, -1.25]) { const T = at(3.4, a); K.add(g, K.tyre(0.45, 0.26), '#242526', T[0], LAND + y, T[1], 0, ox ? 0 : N / 2, N / 2); } }
    // timbers across between them, so that a boat comes alongside and not underneath
    { const [m0, m1, n0, n1] = rect(2.72, 2.92, -2.5, 2.5); hard(m0, m1, LAND - 2.3, LAND - 0.35, n0, n1); for (let i = 0; i < 3; i++) P.box(g, i ? C.under : C.dark, ox ? 0.2 : 5.0, 0.42, ox ? 5.0 : 0.2, (m0 + m1) / 2, LAND - 0.62 - i * 0.6, (n0 + n1) / 2); }
    for (const a of [-1, 1]) { const A = at(0.3, a * 2.45), B = at(2.4, a * 2.45); K.rail(g, A, B, LAND, 1.05, C.rail); ox ? solid((A[0] + B[0]) / 2, A[1], 2.1, 1.1, 0.08, LAND) : solid(A[0], (A[1] + B[1]) / 2, 0.08, 1.1, 2.1, LAND); }
    { const A = at(2.5, 1.5); put(K.bitts(), A[0], A[1], ox ? N / 2 : 0, LAND); const B = at(-0.9, -1.5); put(K.lifering(), B[0], B[1], Math.atan2(ox, oz), LAND); }
    put(g, 0, 0); const A = at(3.36, 0), B = at(0.28, 0); ladder(A[0], A[1], ox, oz, SEAL - 1.3, LAND, false); ladder(B[0], B[1], ox, oz, LAND, 0, true, 0.28, [-0.3, -1.15]); { const [x, z] = at(1.7, 0); (W.landings || (W.landings = [])).push({ x: X + x, z: Z + z, y: y0 + LAND }); } // where one steps to out of a boat (player.js dismount)
    const L = at(0.4, -1.2); bulbs.push([L[0], LAND + 2.6, L[1]]);
  }

  // the ways to walk, marked out between two yellow lines
  { const g = grp(), way = (along, a, b, q, w = 2.6) => { for (const s of [-1, 1]) along === 'x' ? P.box(g, C.walk, b - a, 0.012, 0.1, (a + b) / 2, 0.004, q + s * w / 2) : P.box(g, C.walk, 0.1, 0.012, b - a, q + s * w / 2, 0.004, (a + b) / 2); };
    way('x', -28, -14.4, -30); way('z', -28.7, -14.4, -44); way('x', -42.7, -15, -16.4, 1.6); way('x', 16.4, 28.7, -30); way('z', -31.3, -16.4, 30); way('z', 16.4, 32.7, 30); way('x', 8.4, 28.7, 34); way('x', 31.3, 46.4, 31.4, 1.8); way('z', 26.4, 32.7, -44); way('x', -42.7, -36.4, 34); put(g, 0, 0); }
  // ---------------- the bridges ----------------
  for (const [along, a, b, q] of BRIDGES) {
    const g = grp(), l = b - a, m = (a + b) / 2, xy = (t, o) => (along === 'x' ? [t, q + o] : [q + o, t]), bar = (c, t0, t1, y, o, w, h) => { const [x, z] = xy((t0 + t1) / 2, o); along === 'x' ? P.box(g, c, t1 - t0, h, w, x, y, z) : P.box(g, c, w, h, t1 - t0, x, y, z); };
    const [u0, v0] = xy(a, -WIDE / 2), [u1, v1] = xy(b, WIDE / 2); hard(u0, u1, -0.55, 0, v0, v1); deck(u0 - (along === 'x' ? 0.6 : 0), u1 + (along === 'x' ? 0.6 : 0), v0 - (along === 'z' ? 0.6 : 0), v1 + (along === 'z' ? 0.6 : 0));
    const n = Math.round(l / 2.8), s = l / n; for (let i = 0; i < n; i++) { bar(C.grey[i % 3], a + i * s + 0.01, a + (i + 1) * s - 0.01, -0.04, 0, WIDE - 0.2, 0.08); for (let j = 1; j < 5; j++) bar(C.dark, a + (i + j / 5) * s, a + (i + j / 5) * s + 0.03, 0.002, 0, WIDE - 0.3, 0.012); bar(C.under, a + i * s, a + i * s + 0.14, -0.3, 0, WIDE, 0.4); }
    for (const e of [-1, 1]) { const o = e * WIDE / 2, T = 2.75; bar(C.brace, a, b, -0.3, o, 0.2, 0.5); bar(C.brace, a + s, b - s, T, o, 0.16, 0.16);
      for (let i = 0; i <= n; i++) { const t = a + i * s, [x, z] = xy(t, o), top = i && i < n ? T : 1.15; P.box(g, C.brace, 0.13, top + 0.3, 0.13, x, top / 2 - 0.15, z); if (i < n) { const f = i % 2 ? [T, 0] : [0, T]; if (i === 0) f[1] = T; const A = xy(t, o), B = xy(t + s, o), y = i === 0 ? [0, T] : i === n - 1 ? [T, 0] : f; R.rod(g, C.brace, 0.055, [A[0], y[0], A[1]], [B[0], y[1], B[1]], 6); } }
      const A = xy(a, o * 0.93), B = xy(b, o * 0.93); K.rail(g, A, B, 0, 1.12, C.rail); const [mx, mz] = xy(m, o); along === 'x' ? solid(mx, mz, l, 1.14, 0.16) : solid(mx, mz, 0.16, 1.14, l); }
    for (let i = 2; i < n - 1; i += 2) { bar(C.brace, a + i * s - 0.06, a + i * s + 0.06, 2.75, 0, WIDE, 0.12); const [x, z] = xy(a + i * s, 0); P.box(g, C.white, 0.3, 0.12, 0.3, x, 2.62, z); bulbs.push([x, 2.5, z]); }
    for (let i = 0; i < 5; i++) { const o = -1.1 + i * 0.55, A = xy(a - 1, o), B = xy(b + 1, o); R.rod(g, [C.pipe, C.pipeY, C.pipe, C.pipeR, C.pipeB][i], [0.16, 0.1, 0.2, 0.08, 0.12][i], [A[0], -0.85, A[1]], [B[0], -0.85, B[1]], 8); } put(g, 0, 0);
  }

  // ---------------- ALPHA: the drilling rig ----------------
  { const cx = -36, cz = -40, F = 6.2, h = 6.5; // the drill floor: its middle, its height, half its width
    { const g = grp(); for (const a of [-1, 1]) for (const b of [-1, 1]) { P.box(g, C.girder, 0.7, F - 0.6, 0.7, cx + a * 5.4, (F - 0.6) / 2, cz + b * 5.4); P.box(g, C.girder, 1.2, 0.12, 1.2, cx + a * 5.4, 0.06, cz + b * 5.4); solid(cx + a * 5.4, cz + b * 5.4, 0.75, F - 0.6, 0.75); }
      for (const s of [-1, 1]) { R.rod(g, C.girder, 0.13, [cx - 5.4, 0.4, cz + s * 5.4], [cx, F - 0.9, cz + s * 5.4], 8); R.rod(g, C.girder, 0.13, [cx + 5.4, 0.4, cz + s * 5.4], [cx, F - 0.9, cz + s * 5.4], 8); R.rod(g, C.girder, 0.13, [cx + s * 5.4, 0.4, cz - 5.4], [cx + s * 5.4, F - 0.9, cz], 8); R.rod(g, C.girder, 0.13, [cx + s * 5.4, 0.4, cz + 5.4], [cx + s * 5.4, F - 0.9, cz], 8); }
      for (let i = 0; i < 4; i++) { R.beam(g, C.girder, 'x', h * 2, cx, F - 0.42, cz - 5.4 + i * 3.6, 0.35, 0.65); P.box(g, C.girder, 0.12, 0.65, h * 2, cx - 6.44 + i * 4.293, F - 0.4, cz); } for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) P.box(g, C.grey[(i + j * 2) % 3], h / 2 - 0.02, 0.1, h / 2 - 0.02, cx - h + (i + 0.5) * h / 2, F - 0.05, cz - h + (j + 0.5) * h / 2); put(g, 0, 0); }
    hard(cx - h, cx + h, F - 0.75, F, cz - h, cz + h); put(R.bop(F - 0.7), cx, cz); round(cx, cz, 1.0, F - 0.7); solid(cx, cz, 2.9, 2.4, 0.9);
    put(R.derrick(), cx, cz, 0, F); put(R.drillFloor(), cx, cz, 0, F); solid(cx, cz - 4.6, 3.4, 2.1, 1.9, F); solid(cx + 2.3, cz - 4.6, 1.0, 1.3, 1.3, F); for (const a of [-1, 1]) for (const b of [-1, 1]) solid(cx + a * 4.55, cz + b * 4.55, 0.4, 3.2, 0.4, F); solid(cx, cz, 0.5, 2.6, 0.5, F); for (const s of [-1, 1]) solid(cx + s * 1.75, cz + 2.2, 0.9, 6, 0.8, F);
    // breast-high plating round it, open at the stairs, at the ladder and where the pipe comes up
    { const g = grp(), wall = (a, b, q, along) => { const m = (a + b) / 2, l = b - a; along === 'x' ? P.box(g, '#7b8286', l, 1.2, 0.07, m, F + 0.6, q) : P.box(g, '#7b8286', 0.07, 1.2, l, q, F + 0.6, m); along === 'x' ? P.box(g, C.walk, l, 0.08, 0.14, m, F + 1.22, q) : P.box(g, C.walk, 0.14, 0.08, l, q, F + 1.22, m); along === 'x' ? solid(m, q, l, 1.25, 0.12, F) : solid(q, m, 0.12, 1.25, l, F); };
      wall(cx - h, cx + 2.3, cz - h, 'x'); wall(cx + 3.5, cx + h, cz - h, 'x'); wall(cz - h, cz + h, cx - h, 'z'); wall(cz - h, cz + h, cx + h, 'z'); wall(cx - h + 2.2, cx + 2.2, cz + h, 'x'); wall(cx + 5.4, cx + h, cz + h, 'x'); put(g, 0, 0); }
    ladder(cx + 2.9, cz - h - 0.28, 0, -1, 0, F, true, 0.28, [F - 0.2]);
    place(R.cabin(), cx - 4.9, cz - 1.2, 3.4, 2.4, 2.4, N / 2, F); // the driller's cabin
    // the stairs up its front, and the slide the pipe is dragged up
    { const run = 9.6, n = 25, sx = cx - h + 1.15, z = cz + h + run; put(R.stairs(F, run, 1.8, n), sx, z); for (let i = 0; i < n; i++) hard(sx - 0.9, sx + 0.9, Math.max(0, F * (i + 1) / n - 0.7), F * (i + 1) / n, z - run * (i + 1) / n, z - run * i / n, 'metal', { tread: true }); ph.flight(X + sx - 0.9, X + sx + 0.9, Z + z, run, y0, F, n); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) solid(sx + s * 0.95, z - run * (i + 0.5) / 8, 0.08, 1.0, run / 8, F * (i + 0.5) / 8 + 0.1).banister = true;
      for (let i = 0; i < 4; i++) { const t = (i + 1) / 4.6; box(C.girder, sx - 0.85, 0, z - run * t, 0.14, F * t - 0.2, 0.14, false); box(C.girder, sx + 0.85, 0, z - run * t, 0.14, F * t - 0.2, 0.14, false); } }
    { const g = grp(), z = cz + h, sx = cx + 3.8; R.rod(g, C.steel, 0.1, [sx - 0.9, F, z], [sx - 0.9, 1.1, z + 6.4], 8); R.rod(g, C.steel, 0.1, [sx + 0.9, F, z], [sx + 0.9, 1.1, z + 6.4], 8); P.box(g, '#8a8f8d', 1.7, 0.08, 8.15, sx, (F + 1.1) / 2 - 0.05, z + 3.2, Math.atan2(F - 1.1, 6.4)); P.box(g, C.girder, 2.0, 0.9, 6.6, sx, 0.45, z + 9.6); P.box(g, C.grey[2], 1.9, 0.06, 6.5, sx, 0.93, z + 9.6); R.rod(g, '#5e6264', 0.13, [sx + 0.2, 1.1, z + 11.5], [sx + 0.2, F + 0.9, z - 0.7], 8, false); for (const t of [0.3, 0.65]) for (const s of [-1, 1]) P.box(g, C.girder, 0.12, F - 5.1 * t - 0.2, 0.12, sx + s * 0.85, (F - 5.1 * t) / 2 - 0.1, z + 6.4 * t); put(g, 0, 0);
      for (let i = 0; i < 6; i++) solid(sx, z + 6.4 * (i + 0.5) / 6, 1.9, F - 5.1 * (i + 0.5) / 6 - 0.15, 6.4 / 6); solid(sx, z + 9.6, 2.0, 0.95, 6.6); }
    const T = R.DERRICK + F; reds.push([cx + 1.2, T + 3.3, cz + 1.2]); for (let i = 1; i < 8; i++) { const t = i / 8, w = 4.6 - 3.45 * t; bulbs.push([cx + (i % 2 ? w : -w), F + R.DERRICK * t, cz + (i % 4 < 2 ? w : -w)]); } for (const s of [-1, 1]) bulbs.push([cx + s * 4.4, F + 3.4, cz + 4.4], [cx + s * 4.4, F + 3.4, cz - 4.4]);
    // the mud: three tanks, two pumps, silos of cement and barite, chemicals
    for (let i = 0; i < 3; i++) place(R.mudTank(6, 3.6, 2.2), -53.6, -50.8 + i * 4.3, 6.1, 2.35, 3.7); for (let i = 0; i < 2; i++) place(R.pump(), -54.2, -31.5 + i * 3.1, 4.7, 1.9, 2);
    { const g = grp(); R.pipe(g, C.pipeY, 0.14, [[-51, 0.45, -31.5], [-49.4, 0.45, -31.5], [-49.4, 0.45, -42], [-41.8, 0.45, -42]], 9); R.pipe(g, C.pipe, 0.2, [[-50.5, 0.5, -46.5], [-48.4, 0.5, -46.5], [-48.4, 0.5, -44], [-41.8, 0.5, -44]], 9); put(g, 0, 0); solid(-45.6, -43, 7.6, 0.75, 2.5); }
    for (const x of [-27.2, -24.1, -21]) { put(R.silo(), x, -51.4); round(x, -51.4, 1.3, 5.6); } for (const [x, z, c] of [[-46.8, -51.6, 0], [-45.4, -51.6, 2], [-46.8, -50.3, 1]]) place(R.tote(c), x, z, 1.2, 1.2, 1.0);
    // the pipe on its racks; the crane; the workshop; stores
    place(R.pipeRack(7.6), -36.9, -19.8, 7.7, 1.75, 5.4); { const g = R.crane(8, 24, 0.55, -2.2); put(g, -18.6, -45); round(-18.6, -45, 1.15, 8.6); const t = g.userData.tip; reds.push([-18.6 + t[0], t[1] + 0.3, -45 + t[2]]); }
    house(-19.4, -21, 0, 8, 6, { use: 'workshop', H: 3.1, ...blue }); place(P.container('#7b4436'), -55.9, -19.4, 2.44, 2.6, 6.06); place(P.container('#5f6f7c'), -53.2, -19.4, 2.44, 2.6, 6.06); place(R.basket(), -24.8, -34.6, 3.4, 1.2, 1.5, N / 2); place(R.basket(), -17.2, -36, 3.4, 1.2, 1.5); put(P.barrels(4, COL.rust), -28, -47.8, 0.4); solid(-28, -47.8, 1.3, 0.9, 1.3); place(K.cableReel(), -25.6, -39.6, 1.2, 1.7, 1.7); place(K.palletStack(6), -28.6, -36.4, 1.25, 0.95, 1.05);
    W.crate(X - 48.6, Z - 21, 1.1, 2); W.crate(X - 48.5, Z - 19.6, 0.9, 1); W.crate(X - 26.9, Z - 16.4, 1.1, 1); chest(cx + 5.2, cz - 5.3, 0, F); loot(cx - 1.8, cz - 5.8 + 11, F); loot(-20.5, -49); loot(-50, -16.6);
    place(R.liferaft(), -57, -34.6, 1.35, 1, 0.75, N / 2); place(R.liferaft(), -41, -53.1, 1.35, 1, 0.75); put(R.firePoint(), -30, -15.2, N); solid(-30, -15.2, 1.2, 1.3, 0.5); round(-15.4, -33.6, 0.18, 1.45); put(R.monitor(), -15.4, -33.6, -N / 2);
    flood(-57, -53, toward(1, 1)); flood(-15, -53, toward(-1, 1)); flood(-57, -15, toward(1, -1)); flood(-15.2, -27, toward(-1, -0.4)); }

  // ---------------- BRAVO: production ----------------
  for (const [z, L] of [[-25, 12], [-31.6, 12]]) { put(R.vessel(L, 1.4), 45, z, z < -28 ? N : 0); solid(45, z, L + 1, 3.6, 3); } // the separators, back to back
  { const g = grp(); for (const [x, c] of [[40.5, C.pipe], [43.4, C.pipeY], [46.5, C.pipe]]) { R.pipe(g, c, 0.15, [[x, 4.1, -25], [x, 4.7, -25], [x, 4.7, -31.6], [x, 4.1, -31.6]], 9); R.valve(g, x, 4.7, -28.3, 'z', 0.13); } put(g, 0, 0); }
  put(R.rackway(28, 6), 39, -36.6); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) solid(39 - 14 + i * 28 / 5, -36.6 + s * 1.7, 0.3, 4, 0.3); for (const x of [32, 43.2]) round(x, -34.3, 0.16, 4);
  for (const [x, z, r, h] of [[20.4, -42.6, 1.1, 10.5], [24.6, -42.6, 0.9, 8.6], [22.4, -38.6, 0.75, 7.4]]) { put(R.column(r, h), x, z, x < 22 ? N : 0); round(x, z, r + 0.2, h); }
  { const [x, z, w, d, F] = [21.5, -51, 5, 4.4, 7]; put(R.frame(w, d, F), x, z); for (const a of [-1, 1]) for (const b of [-1, 1]) solid(x + a * w / 2, z + b * d / 2, 0.3, F, 0.3); hard(x - w / 2 - 0.15, x + w / 2 + 0.15, F - 0.35, F, z - d / 2 - 0.15, z + d / 2 + 0.15); hard(x - w / 2 - 0.15, x + w / 2 + 0.15, F / 2 - 0.35, F / 2, z - d / 2 - 0.15, z + d / 2 + 0.15); // the lookout
    const g = grp(); railed(g, 'x', z - d / 2 - 0.1, x - w / 2 - 0.1, x + w / 2 + 0.1, [], F); railed(g, 'x', z + d / 2 + 0.1, x - w / 2 - 0.1, x + w / 2 + 0.1, [[x + 1.0, x + 2.0]], F); railed(g, 'z', x - w / 2 - 0.1, z - d / 2 - 0.1, z + d / 2 + 0.1, [], F); railed(g, 'z', x + w / 2 + 0.1, z - d / 2 - 0.1, z + d / 2 + 0.1, [], F); put(g, 0, 0); ladder(x + 1.5, z + d / 2 + 0.45, 0, 1, 0, F, true, 0.45, [F - 0.2, F / 2 - 0.2]); sacks(x, z - d / 2 + 0.5, 3, 3, F); }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = 30 + i * 3, z = -48 + j * 3.4; put(R.wellhead(i + j), x, z); round(x, z, 0.42, 2.6); }
  { const g = grp(); P.box(g, C.dark, 8.6, 0.03, 6.2, 33, 0.012, -46.3); for (const s of [-1, 1]) P.box(g, C.walk, 8.6, 0.034, 0.12, 33, 0.014, -46.3 + s * 3.1); put(g, 0, 0); }
  { const f = house(47, -47, 0, 11, 7, { use: 'workshop', H: 3.5, ...blue }), T = f.y - y0 + 4.05; for (const x of [-2.9, 2.9]) { put(R.cooler(4.8, 2.4), 47 + x, -48, 0, T); solid(47 + x, -48, 4.8, 1.5, 2.4, T); } } // compressors, the coolers on their roof
  { const g = grp(); for (const z of [-40.4, -36]) { P.cyl(g, C.white, 1.7, 1.7, 4.6, 53, 2.4, z, 0, 0, 0, 24); K.add(g, new THREE.SphereGeometry(1.7, 22, 6, 0, N * 2, 0, N / 2).scale(1, 0.3, 1), C.white2, 53, 4.7, z); for (const y of [0.12, 1.7, 3.2, 4.6]) P.cyl(g, C.steel, 1.72, 1.72, 0.06, 53, y, z, 0, 0, 0, 24); round(53, z, 1.75, 5); R.pipe(g, C.pipe, 0.1, [[51.35, 0.6, z], [50.4, 0.6, z], [50.4, 0.6, -38.2]], 8); } P.box(g, C.under, 4.4, 0.1, 9, 53, 0.05, -38.2); put(g, 0, 0); }
  put(R.manifold(6), 21.6, -21.4); solid(21.6, -21.4, 6.3, 1.5, 2.6); put(P.powerGen(), 19.8, -35.2); solid(19.8, -35.2, 3.6, 2.05, 1.7); // the manifold; the field's own power
  { put(R.lifeboat(), 57.7, -21.5, N / 2, -0.2); solid(57.6, -21.5, 2.9, 3.6, 7.6, -0.2); for (const s of [-2.7, 2.7]) solid(55.5, -21.5 + s, 0.34, 4, 0.3); solid(55, -21.5, 0.8, 0.6, 0.9); const g = R.crane(6.5, 18, 0.5, 2.6, 6); put(g, 37.6, -20.2); round(37.6, -20.2, 1.15, 7); const t = g.userData.tip; reds.push([37.6 + t[0], t[1] + 0.3, -20.2 + t[2]]); }
  { const g = grp(); R.lattice(g, 0, 0, 0, 15, 0.8, 0.35, 6, 0.06, () => C.white); R.rod(g, C.steel, 0.16, [0, 0, 0], [0, 17, 0], 9, false); put(g, 27.6, -53.6); round(27.6, -53.6, 0.7, 15); reds.push([27.6, 17.4, -53.6]); } // the vent
  place(R.tote(1), 18, -26, 1.2, 1.2, 1); place(R.tote(0), 25.6, -31.2 + 14.2, 1.2, 1.2, 1); place(R.basket(), 33, -53.8, 3.4, 1.2, 1.5); W.crate(X + 17.8, Z - 45.8, 1.1, 2); W.crate(X + 54.4, Z - 45, 1.0, 1); put(P.barrels(4, C.pipeB), 54.4, -53.8, 0.2); solid(54.4, -53.8, 1.3, 0.9, 1.3);
  chest(20.2, -51.6, 0, 7); loot(23, -50.4, 7); loot(36.6, -40.6); loot(54, -27); place(R.liferaft(), 43.6, -55.1, 1.35, 1, 0.75); place(R.liferaft(), 55.1, -49, 1.35, 1, 0.75, N / 2); put(R.firePoint(), 33.4, -17.2, N); solid(33.4, -17.2, 1.2, 1.3, 0.5); round(26.6, -17.4, 0.18, 1.45); put(R.monitor(), 26.6, -17.4, N); round(28.6, -41, 0.18, 1.45); put(R.monitor(), 28.6, -41, 0.6);
  flood(17, -55, toward(1, 1)); flood(55, -55, toward(-1, 1)); flood(55, -17, toward(-1, -1)); flood(17, -17.2, toward(1, -1));

  // ---------------- CHARLIE: the quarters, the helideck, the control room ----------------
  { const cx = 41, cz = 47.4, w = 17, d = 10, TOP = 10.5; house(cx, cz, 2, w, d, { use: 'barracks', H: 3.3, door: 2.2, parapet: false, ...pale });
    const g = grp(), y1 = 3.95; P.box(g, C.white, w + 0.7, TOP - y1, d + 0.7, cx, (TOP + y1) / 2, cz); hard(cx - w / 2 - 0.35, cx + w / 2 + 0.35, y1, TOP, cz - d / 2 - 0.35, cz + d / 2 + 0.35); // the two floors over it
    for (const y of [y1 + 0.05, 7.2, TOP - 0.05]) P.box(g, C.pipeB, w + 0.84, 0.16, d + 0.84, cx, y, cz); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) P.box(g, C.white2, 0.06, TOP - y1, 0.06, cx - w / 2 + i * w / 8, (TOP + y1) / 2, cz + s * (d / 2 + 0.36));
    for (const y of [5.6, 8.9]) { for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const x = cx - w / 2 + 1.7 + i * 2.72; P.box(g, C.steel, 1.2, 0.95, 0.06, x, y, cz + s * (d / 2 + 0.37)); P.box(g, (i * 3 + (s > 0 ? 1 : 0)) % 4 ? K.S.glass : '#d9c48a', 1.02, 0.77, 0.06, x, y, cz + s * (d / 2 + 0.39)); P.box(g, C.rust, 0.05, 0.9, 0.012, x + 0.5, y - 0.95, cz + s * (d / 2 + 0.358)); } for (const z of [-3, 0, 3]) for (const s of [-1, 1]) { P.box(g, C.steel, 0.06, 0.95, 1.2, cx + s * (w / 2 + 0.37), y, cz + z); P.box(g, K.S.glass, 0.06, 0.77, 1.02, cx + s * (w / 2 + 0.39), y, cz + z); } }
    for (const x of [-6, 5.4]) R.pipe(g, C.white2, 0.09, [[cx + x, TOP, cz - d / 2 - 0.5], [cx + x, 0.2, cz - d / 2 - 0.5]], 8, false); put(g, 0, 0);
    // up its west side to the roof, two steps up onto the helideck
    const hx = 43.5, hz = 47.6, HR = 9, HY = 11.4; ladder(cx - w / 2 - 0.63, cz + 1.5, -1, 0, 0, TOP, true, 0.63, [1.2, 3.6, 6, TOP - 0.3].filter((y) => y < TOP - 0.2)); hard(33.6, 35.17, TOP, TOP + 0.45, cz - 1.4, cz + 1.4); box(C.grey[0], 34.385, TOP, cz, 1.57, 0.45, 2.8, false);
    const legs = []; for (const [x, z] of [[35.5, 40.9], [51, 40.9], [35.5, 54], [51, 54]]) legs.push([[x - hx, TOP - HY, z - hz], [x - hx + Math.sign(x - hx) * -1, -0.9, z - hz]]); for (const z of [-7.4, 7.4]) legs.push([[-6, -4.4, z * 0.82], [-3.5, -0.9, z]], [[6, -4.4, z * 0.82], [3.5, -0.9, z]]);
    put(R.helideck(HR, legs), hx, hz, 0, HY); { const s = HR * 0.924, t = HR * 0.383; hard(hx - s, hx + s, HY - 0.9, HY, hz - t, hz + t); hard(hx - t, hx + t, HY - 0.9, HY, hz - s, hz + s); for (let i = 0; i < 8; i++) { const w = s - (s - t) * (i + 0.5) / 8, e = t + (s - t) * (i + 1) / 8; hard(hx - w, hx + w, HY - 0.9, HY, hz - e, hz + e); } } // (and its four slanting corners, in strips)
    for (let i = 0; i < 8; i++) { const a = i * N / 4; bulbs.push([hx + Math.cos(a) * (HR * 0.93), HY + 0.12, hz + Math.sin(a) * (HR * 0.93)]); }
    // a helicopter stands on it, fuelled: no part of the mission, but the way home for whoever takes the rigs (campaign.js)
    base.ride = { kind: 'heli', ride: true, done: true, pos: V(X + hx, y0 + HY, Z + hz), home: V(X + hx, y0 + HY, Z + hz), yaw: toward(1, 0), mesh: new THREE.Group(), solids: [] };
    sacks(39.2, 42.6, 3, 4, HY); sacks(49.6, 52.6, 3, 4, HY); chest(50.7, 48.6, -N / 2, HY); loot(39.4, 50.6, HY); reds.push([35.6, TOP + 1.6, 42.7]); }
  { const cx = 16, cz = 23.6, w = 12, d = 9, f = house(cx, cz, 0, w, d, { use: 'office', H: 3.8, door: 2.2, blind: true, ...pale }), T = f.y - y0 + 4.32, back = cz - d / 2;
    const tx = cx - 1.4, tz = back + 1.35; put(P.console3(), tx, tz, 0, 0.2); solid(tx, tz, 1.8, 1.1, 0.8, 0.2); W.interiors.clear(X + tx, Z + tz + 0.9, 2.2);
    base.tasks.push({ kind: 'hack', label: 'Download the production data', pos: V(X + tx, y0, Z + tz + 0.75), reach: 2.4, done: false, screen: { x: X + tx, y: y0 + 0.2, z: Z + tz, yaw: 0 } });
    for (const x of [cx + 1.1, cx - 3.9]) { put(P.console3(), x, tz, 0, 0.2); solid(x, tz, 1.8, 1.1, 0.8, 0.2); W.interiors.clear(X + x, Z + tz + 0.7, 1.6); }
    // the field drawn on the wall behind them: the wells, the vessels and the export line, with a lamp for each
    { const g = grp(), z = back + 0.29; P.box(g, C.dark, 7.6, 1.5, 0.06, cx - 0.9, 2.65, z); P.box(g, '#16302f', 7.4, 1.32, 0.02, cx - 0.9, 2.65, z + 0.035); const Y = '#c9a93e', G = '#4fb06a', O = '#c2571f', Wt = '#c9d3cd', IN = '#1d4442', up = { [Y]: 0, [O]: 0.008, [Wt]: 0.012, [IN]: 0.02, [G]: 0.028 }, line = (x, y, a, b, c) => P.box(g, c, a, b, 0.012, cx - 0.9 + x, 2.65 + y, z + 0.05 + up[c]); // (each colour a little further out than what it lies on, or the two flicker)
      for (let i = 0; i < 6; i++) { line(-3.3 + i * 0.32, -0.3, 0.02, 0.4, Y); line(-3.3 + i * 0.32, -0.52, 0.12, 0.09, i === 3 ? O : G); } line(-2.27, -0.1, 2.16, 0.025, Y); line(-1.2, 0.05, 0.025, 0.325, Y); line(-1.1, 0.2, 0.2, 0.025, Y); for (const [x, y] of [[-0.6, 0.2], [0.7, 0.2], [0.7, -0.25]]) { line(x, y, 0.8, 0.24, Wt); line(x, y, 0.72, 0.17, IN); line(x + 0.25, y, 0.09, 0.09, G); } line(0.05, 0.2, 0.55, 0.025, Y); line(1.7, 0.2, 1.2, 0.025, Y); line(1.7, -0.25, 1.2, 0.025, Y); line(2.3, 0, 0.025, 0.5, Y); line(2.8, 0, 1.0, 0.03, O); line(3.3, 0, 0.14, 0.14, O); for (let i = 0; i < 9; i++) line(-3.2 + i * 0.8, 0.55, 0.45, 0.05, Wt); put(g, 0, 0); }
    for (let i = 0; i < 3; i++) { const g = grp(); P.box(g, '#22262a', 0.7, 2.0, 0.75, 0, 1.0, 0); for (let j = 0; j < 7; j++) { P.box(g, '#343a40', 0.02, 0.2, 0.64, -0.36, 0.3 + j * 0.25, 0); P.box(g, (i + j) % 3 ? '#59d16a' : '#e0a63a', 0.02, 0.03, 0.05, -0.375, 0.3 + j * 0.25, 0.22); } put(g, cx + w / 2 - 0.75, back + 0.8 + i * 0.82, 0, 0.2); } solid(cx + w / 2 - 0.75, back + 1.62, 0.8, 2.1, 2.5, 0.2); W.interiors.clear(X + cx + w / 2 - 1.4, Z + back + 1.6, 1.5);
    // its roof: the dome, two dishes, the mast
    { const g = grp(); K.add(g, new THREE.SphereGeometry(1.25, 22, 14), C.white, cx - 3.4, T + 1.5, cz + 1); P.cyl(g, C.steel, 0.7, 0.8, 0.6, cx - 3.4, T + 0.3, cz + 1, 0, 0, 0, 16); for (const [x, z, a] of [[2.6, 2.2, 0.6], [4.4, -1.2, 1.4]]) { P.cyl(g, C.steel, 0.07, 0.09, 1.2, cx + x, T + 0.6, cz + z, 0, 0, 0, 10); K.add(g, new THREE.SphereGeometry(1.0, 18, 6, 0, N * 2, 0, 0.75).rotateX(-1.1), C.white, cx + x, T + 1.0, cz + z, 0, a); } R.lattice(g, cx + 0.4, T, cz + 2.4, 13, 0.55, 0.22, 7, 0.05, (i) => (i % 2 ? C.towerW : C.tower)); put(g, 0, 0); reds.push([cx + 0.4, T + 13.3, cz + 2.4]); } }
  house(17.4, 47.6, 2, 11, 7, { use: 'mess', H: 3.1, ...pale });
  { const g = grp(); P.cyl(g, C.pipeB, 1.5, 1.5, 3.4, 0, 2.1, 0, 0, 0, 0, 24); P.cyl(g, C.white2, 1.52, 1.52, 0.1, 0, 3.8, 0, 0, 0, 0, 24); P.box(g, C.steel, 3.2, 0.35, 3.2, 0, 0.2, 0); put(g, 10.4, 53.6); round(10.4, 53.6, 1.6, 4); } // fresh water
  for (const x of [14.6, 22.8]) { put(R.lifeboat(), x, 57.7, 0, -0.2); solid(x, 57.6, 7.6, 3.6, 2.9, -0.2); for (const s of [-2.7, 2.7]) solid(x + s, 55.5, 0.3, 4, 0.34); solid(x, 55, 0.9, 0.6, 0.8); } // (the posts they hang from, and the locker)
  place(P.container('#5d6446'), 48.6, 19.4, 2.44, 2.6, 6.06, N / 2); place(P.container('#8a7650'), 41.6, 19.4, 2.44, 2.6, 6.06, N / 2); place(R.basket(), 37.4, 27.4, 3.4, 1.2, 1.5); place(R.basket(), 26.6, 40.6, 3.4, 1.2, 1.5, N / 2); place(R.tote(2), 50.6, 24.6, 1.2, 1.2, 1); W.crate(X + 44.8, Z + 26.6, 1.1, 2); W.crate(X + 46.1, Z + 26.4, 0.9, 1); W.crate(X + 9.6, Z + 40.6, 1.1, 2);
  put(P.campTable(), 25.4, 47.4); solid(25.4, 47.4, 1.9, 0.85, 1.8); bags(32.8, 24, 3, N / 2); bags(12.6, 37.6, 3, 0); bags(24.8, 37.4, 3, 0); chest(9.4, 44.4, 0); loot(38.6, 23.4); loot(50.2, 35.6); place(R.liferaft(), 51.1, 26.8, 1.35, 1, 0.75, N / 2); place(R.liferaft(), 34.6, 55.1, 1.35, 1, 0.75); put(R.firePoint(), 27, 17.2); solid(27, 17.2, 1.2, 1.3, 0.5); round(33.8, 17.4, 0.18, 1.45); put(R.monitor(), 33.8, 17.4, 0);
  flood(9, 17, toward(1, 1)); flood(51, 17, toward(-1, 1)); flood(9.2, 31.4, toward(1, 0.3)); flood(51, 37, toward(-1, -0.4)); flood(26.6, 54.8, toward(0.2, -1));

  // ---------------- the flare ----------------
  { put(R.column(1.05, 6.2), -47.8, 38.4); round(-47.8, 38.4, 1.25, 6.2); place(R.manifold(3), -40.6, 38.8, 3.4, 1.5, 2.6); const g = grp(), foot = [-50.6, 0.3, 40.6], tip = [-69, 25, 59], d = V(tip[0] - foot[0], tip[1] - foot[1], tip[2] - foot[2]), L = d.length(); d.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), b = grp(); R.lattice(b, 0, 0, 0, L, 1.3, 0.45, 11, 0.09, (i) => (i > 8 ? C.rust : i % 2 ? C.towerW : C.tower)); R.rod(b, C.pipe, 0.2, [0, 0, 0], [0, L + 1.2, 0], 10, false); P.cyl(b, C.dark, 0.42, 0.3, 1.3, 0, L + 1.4, 0, 0, 0, 0, 14); b.quaternion.copy(q); b.position.set(...foot); g.add(b);
    R.pipe(g, C.pipe, 0.2, [[-47.8, 6.7, 38.4], [-49.4, 6.7, 40], [-49.4, 0.9, 40], [-50.4, 0.9, 40.5]], 10); for (const s of [-1, 1]) R.rod(g, C.brace, 0.12, [-50.6 + s * 1.3, 0.2, 40.6 + s * 1.3], [-57 + s * 0.6, 8.9, 47 + s * 0.6], 7); g.updateMatrixWorld(true); const flat = grp(); g.traverse((o) => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material); flat.add(m); } }); put(flat, 0, 0); solid(-50.6, 40.6, 2.6, 2.4, 2.6);
    base.flame = V(X + tip[0] + d.x * 1.9, y0 + tip[1] + d.y * 1.9, Z + tip[2] + d.z * 1.9); reds.push([foot[0] + (tip[0] - foot[0]) * 0.8, foot[1] + (tip[1] - foot[1]) * 0.8 + 1, foot[2] + (tip[2] - foot[2]) * 0.8]);
    W.crate(X - 38, Z + 40.4, 1.1, 1); chest(-38, 27.6, N); loot(-50, 28.4); put(R.firePoint(), -43, 41.4, N); solid(-43, 41.4, 1.2, 1.3, 0.5); flood(-37, 41, toward(-1, -1)); flood(-51, 27, toward(1, 0.6)); bags(-40.4, 31, 3, N / 2); }

  // A few steps in from every ladder a container stands across the way: whoever comes up comes up behind it, unseen from the deck,
  // and can look round either end before going on. (Nobody's post is on this side of one: see below.)
  for (const [x, z, along, c] of [[-52.4, -35.7, 'z', '#5f6f7c'], [-36, -50.2, 'x', '#8a7650'], [41, -52.1, 'x', '#7b4436'], [52.9, -30.4, 'z', '#5d6446'], [48.2, 29.4, 'z', '#5f6f7c'], [28, 52.1, 'x', '#7b4436'], [-48.2, 31.2, 'z', '#5d6446']]) place(P.container(c), x, z, 2.44, 2.6, 6.06, along === 'x' ? N / 2 : 0);

  // ---------------- their names, along the edges, to be read from a boat ----------------
  const plate = (lines, w, h, x, y, z, yaw, bg) => { const m = sign(lines, w, h, bg); m.position.set(X + x, y0 + y, Z + z); m.rotation.y = yaw; W.scene.add(m); W.cull(m, X + x, Z + z, w); };
  for (const [t, l, x, z, yaw] of [['IRONWAKE A', 'DRILLING', -36, -13.72, 0], ['IRONWAKE A', 'DRILLING', -58.28, -28, -N / 2], ['IRONWAKE B', 'PRODUCTION', 56.28, -40, N / 2], ['IRONWAKE B', 'PRODUCTION', 41, -15.72, 0], ['IRONWAKE C', 'QUARTERS / CONTROL', 52.28, 24, N / 2], ['IRONWAKE C', 'QUARTERS / CONTROL', 40, 56.28, 0]]) plate([t, l], 6, 1.3, x, -0.74, z, yaw, '#23424f');
  plate(['CONTROL ROOM', 'AUTHORISED CREW ONLY'], 2.4, 0.75, 18.9, 3.3, 28.28, 0, '#23424f'); plate(['DANGER', 'HIGH PRESSURE GAS'], 1.8, 0.8, 33.4, 1.5, -16.98 - 0.25, N, '#8a2f26');

  // ---------------- who stands where, and who walks where ----------------
  // (Every ladder's top is out of sight of all of them, as long as nothing has stirred them up: they are placed for that, and turn
  // their heads less than men elsewhere do. Move one, and it wants checking again.)
  // (x, z, and the compass bearing he looks along)
  const facing = (deg) => -deg * N / 180;
  // (Twelve in all, four to a platform, and campaign.js takes none away here: six who stay where they are, and six who walk from platform to platform,
  // each by himself. A platform is a small place, and an alarm brings them all together)
  // the one up on the drill floor walks a beat along its east side, stopping at each end of it to look about
  for (const beat of [[[-30.5, -38.5, 10], [-30.5, -43, 345], [-30.5, -34.7, 355]]]) { const [x, z, deg] = beat[0]; post(x, z, facing(deg), 'sniper', 6.2); base.posts.at(-1).beat = beat.map(([a, b, d]) => ({ x: X + a, z: Z + b, yaw: facing(d) })); }
  post(21, -52.2, facing(356), 'sniper', 7); // (and nobody on the helideck, ever: that is the player's own perch, to shoot the rest from)
  for (const [x, z, deg] of [[-21.6, -42.6, 195], [50.4, -20.4, 275], [29.6, 19.2, 290]]) post(x, z, facing(deg));
  for (const [x, z, dx, dz] of [[19.4, 25.4, -0.6, 1]]) post(x, z, toward(dx, dz), 'detail', z < 28 ? 0.2 : 0);
  const way = (l) => base.loops.push(l.map(([x, z]) => ({ x: X + x, z: Z + z }))), ring = [[-24.6, -30], [1, -30], [28, -28], [29.2, -20], [30, -14], [30, 0], [30, 14], [30, 33], [22, 34], [-12, 34], [-40, 33], [-44, 28], [-44, 6], [-44, -16], [-28.6, -17]];
  // right round the field, three one way and three the other, two of them setting out from each platform (whose men they count as)
  const from = (l, i) => [...l.slice(i), ...l.slice(0, i)], back = [...ring].reverse(), nth = (l, x, z) => l.findIndex((q) => q[0] === x && q[1] === z);
  for (const [x, z] of [[-24.6, -30], [29.2, -20], [22, 34]]) way(from(ring, nth(ring, x, z)));
  for (const [x, z] of [[-44, -16], [28, -28], [30, 33]]) way(from(back, nth(back, x, z)));
  for (const q of base.posts) q.sweep = 0.45;
  base.sirenAt = [25.4, 31.2];

  // ---- the three to be taken: each is secure once nobody whose post is on it is left standing ----
  for (const [i, name, label, more] of [[1, 'alpha', 'Secure the drilling rig'], [2, 'bravo', 'Secure the production platform'], [3, 'charlie', 'Secure the quarters platform', 'flare']]) {
    const [x0, x1, z0, z1] = RIGS[name].at, areas = [name, ...(more ? [more] : [])].map((n) => RIGS[n].at.map((v, j) => v + (j < 2 ? X : Z)));
    base.tasks.push({ kind: `rig${i}`, set: 'rigs', secure: areas, label, short: `Ironwake ${name[0].toUpperCase()}${name.slice(1)}`, pos: V(X + (x0 + x1) / 2, y0, Z + (z0 + z1) / 2), reach: 0, done: false });
  }
  // who holds it afterwards (bandit.js)
  const crew = (x, z, dx, dz, role = 'rig', y = 0) => ({ x: X + x, z: Z + z, y: y0 + y, yaw: toward(dx, dz), role });
  p.crew = { posts: [crew(-57, -39, -1, 0), crew(-17, -30.6, 1, 0), crew(-30.5, -38.5, 1, 0, 'tower', 6.2), crew(19, -29.4, -1, 0), crew(37, -55, 0, -1), crew(21, -51.6, -0.4, -1, 'tower', 7), crew(29.6, 19.2, 0, -1), crew(51, 31, 1, 0), crew(14, 30, 0, 1), crew(41, 55, 0, 1), crew(12.2, 27, 1, -0.4, 'rig', 0.2)], loop: ring.map(([x, z]) => ({ x: X + x, z: Z + z })), rows: [[-57, -37.4, -1, 0], [-31, -53, 0, -1], [46, -55, 0, -1], [55, -26, 1, 0], [51, 34, 1, 0], [38, 55, 0, 1], [30, 0, 1, 0], [-44, 6, -1, 0]].map(([x, z, dx, dz]) => ({ x: X + x, z: Z + z, dx, dz })) };

  W._floor = null; W.rigs = new Rigs(W, p, bulbs.map(([x, y, z]) => [X + x, y0 + y, Z + z]), reds.map(([x, y, z]) => [X + x, y0 + y, Z + z]));
}

// What of the field is never still: the flare, and after dark its lights, which are seen from the shore.
export class Rigs {
  constructor(W, p, bulbs, reds) {
    this.p = p; const points = (list, color, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3)); const m = new THREE.PointsMaterial({ map: softGlow(), color, size, sizeAttenuation: true, transparent: true, depthWrite: false, ...SHINE, fog: false }); LIGHT_MATS.add(m); const o = new THREE.Points(g, m); o.renderOrder = 58.6; o.matrixAutoUpdate = false; W.scene.add(o); return o; };
    this.white = points(bulbs, '#ffe9c0', 1.9); this.red = points(reds, '#ff3a22', 3.4); this.W = W;
    this.fire = flare(W.skyUniforms.uLight); this.fire.position.copy(p.base.flame); W.scene.add(this.fire);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow(), color: '#ff8a32', ...SHINE, depthWrite: false, transparent: true, fog: false })); LIGHT_MATS.add(this.halo.material); this.halo.position.copy(p.base.flame).add(V(0, 3, 0)); this.halo.renderOrder = 58.5; W.scene.add(this.halo);
  }
  // each of them to be shot out (lights.js)
  dots(L) {
    for (const m of [this.white, this.red]) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const c = new THREE.Vector3().fromBufferAttribute(P, i), r = m === this.red ? 0.22 : 0.16; L.push({ kind: 'dot', poi: this.p, yaw: 0, c, h: new THREE.Vector3(r, r, r), r: r * 1.75, show: (on) => { P.setY(i, on ? c.y : -900); P.needsUpdate = true; } }); } m.frustumCulled = false; }
  }
  update(dt, g) {
    const t = g.time, dark = 1 - Math.min(1, this.W.skyUniforms.uLight.value * 1.6), on = this.p.power !== false;
    this.white.visible = on && dark > 0.12; this.white.material.opacity = Math.min(1, dark * 1.3); this.red.visible = on && t % 2 < 1.1; this.red.material.opacity = 0.35 + 0.65 * dark;
    const f = 0.86 + 0.09 * Math.sin(t * 11) + 0.05 * Math.sin(t * 27 + 1); this.halo.scale.setScalar((14 + 26 * dark) * f); this.halo.material.opacity = (0.2 + 0.7 * dark) * f;
  }
}
