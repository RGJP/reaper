// Redwater Pit: what bases.js does not lay out by itself. An old copper mine, shut for thirty years and opened again by Corvane: not for the copper.
// The offices, quarters and explosives store stand on the rim, inside the wire; the haul road winds down three steps to the floor, where the crusher
// is, and what they are burying. Down by the road, by ladder from step to step, or along the conveyor. (pit.js says where the rock is cut away)
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import * as M from './pitparts.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { buildWorks, grounding } from './pitworks.js';
import { buildYards } from './pityards.js';
import { sign } from './outpost.js';
import { buzz } from './haptics.js';
import { noiseMap } from './surface.js';
import { AT, DROP, EDGE, LADDERS, RAMPS, SUMP, WIDE, inPool, spot } from './pit.js';

const { COL } = P, N = Math.PI, Q = M.Q, LOW = -3 * DROP;
const face = (dx, dz) => Math.atan2(-dx, -dz), grp = () => new THREE.Group();
const BELT = { z0: 14, z1: 68, y0: LOW + 3.5, y1: 4 }, CRUSHER = { x: 0, z: 10.6 };
const WALL = [2.75, 3.75]; // the stretch of the topmost face that is being blasted

// Pictures of what is there, for the file: parts, each a place to stand (pos) and what is looked at
function pictures(label, parts) {
  const t = { kind: 'photo', label, pos: parts[0].pos, reach: 2.3, done: false, parts, note: '',
    todo() { return parts.filter((q) => !q.gone); }, place(q) { q.gone = true; t.say(); },
    say() { const n = parts.length - t.todo().length; t.note = n && n < parts.length ? `${n} of ${parts.length} photographed` : ''; },
    wreck() { for (const q of parts) q.gone = true; t.say(); }, restore() { for (const q of parts) q.gone = false; t.say(); } };
  return t;
}

export function buildQuarry(k) {
  const { W, p, base, box, solid, round, put, lamp, post, loot, chest, bags, house, parked, paints, target, y0, f0 } = k, ph = W.physics, X = p.x, Z = p.z;
  const motors = [], flood = (x, z, yaw, ly = 0) => { if (ly) motors.push({ x: X + x, y: y0 + ly + 0.7, z: Z + z, yaw, light: true }); put(ly ? M.lightCart() : P.floodlight(7), x, z, yaw, ly); solid(x, z, ly ? 0.36 : 0.6, ly ? 6 : 7, ly ? 0.36 : 0.6, ly); if (ly) for (const q of [0.75, 1.65]) solid(x + Math.sin(yaw) * q, z + Math.cos(yaw) * q, 1.15, 1.4, 1.15, ly); lamp(x, z, yaw, ly + (ly ? 6 : 7)); };
  const inward = (x, z) => face(-x, -z), thing = (g, x, z, w, h, d, yaw = 0, ly = 0) => { put(g, x, z, yaw, ly); const t = Math.abs(Math.sin(yaw)) > 0.5; return solid(x, z, t ? d : w, h, t ? w : d, ly); };

  // ---- the rim: the site office with the foreman in it, the men's quarters, the changing house, the explosives store, the power ----
  const ox = 55, oz = -60; house(ox, oz, 0, 12, 8, { H: 3.4, door: 2, use: 'pitoffice' }); { const tx = ox - 3, tz = oz - 2.85; put(P.console3(), tx, tz, 0, 0.2); solid(tx, tz, 1.8, 1.1, 0.8);
    base.tasks.push({ kind: 'hack', label: 'Copy the pit records', pos: new THREE.Vector3(X + tx, y0, Z + tz + 0.75), reach: 2.4, done: false, screen: { x: X + tx, y: y0 + 0.2, z: Z + tz, yaw: 0 } }); }
  base.boss = { x: X + ox + 2, z: Z + oz + 0.5, y: y0 + 0.2, yaw: N }; post(ox - 3.4, oz + 6.2, N, 'guard'); post(ox + 3.6, oz + 6, N, 'detail'); put(P.mast(9), ox + 8, oz - 2); round(ox + 8, oz - 2, 0.8, 9); bags(ox - 5, oz + 7.4, 3, 0);
  house(-56, -60, 0, 13, 7, { H: 3.0, use: 'changing', chest: true }); house(57, 60, 2, 11.5, 6.4, { H: 3.0, use: 'barracks', chest: true }); put(P.campTable(), 49, 54.4, 0.2); solid(49, 54.4, 1.9, 0.85, 1.8); post(52, 53.4, face(-1, -0.6), 'guard');
  put(P.powerGen(), 66, -34, N / 2); solid(66, -34, 1.7, 2.05, 3.6); put(P.barrels(4, COL.red), 69.6, -38); solid(69.6, -38, 1.3, 0.9, 1.3);
  { const g = grp(); for (const s of [-1, 1]) { const c = P.container(s < 0 ? '#8a3a2a' : '#7b4436'); c.position.x = s * 1.7; c.rotation.y = N; g.add(c); P.box(g, COL.yellow, 0.44, 0.44, 0.012, s * 1.7 - 0.54, 1.72, -3.08, 0, 0, N / 4); P.box(g, COL.black, 0.055, 0.22, 0.016, s * 1.7 - 0.54, 1.77, -3.082); P.box(g, COL.black, 0.055, 0.055, 0.016, s * 1.7 - 0.54, 1.59, -3.082); }
    P.box(g, COL.woodDark, 1.9, 0.12, 1.1, 0.95, 0.06, -3.85); for (let i = 0; i < 9; i++) { const b = M.sack(i % 4 ? '#a6946f' : '#98875f'), l = Math.floor(i / 4); b.position.set(i === 8 ? 0.95 : 0.5 + (i % 2) * 0.88, 0.12 + l * 0.17, i === 8 ? -3.85 : -3.6 - ((i >> 1) % 2) * 0.5); b.rotation.y = (i * 7 % 5 - 2) * 0.05; g.add(b); } for (const [x, y] of [[-1.3, 0.09], [-1.24, 0.25], [-2.15, 0.09]]) K.add(g, new THREE.TorusGeometry(0.3, 0.09, 8, 22), Q.hat, x, y, -3.75, N / 2);
    const t = target('store', 'Destroy the explosives store', g, -58, 60, 0, 16); t.own = [solid(-58, 60, 5.9, 2.6, 6.06)]; solid(-57.05, 56.15, 1.9, 0.5, 1.1); for (const [a, b, l, y] of [[-6, 0, 9, 1], [6, 0, 9, 1], [0, 6.4, 8, 0]]) bags(-58 + a, 60 + b, l, y ? N / 2 : 0, 5); post(-53.4, 53.4, face(0.6, -1), 'guard'); }
  parked(P.truck(...paints), P.TRUCK, -40, -66, N / 2); thing(M.haulTruck(false), 26, -67.4, M.HAUL.w, M.HAUL.h, M.HAUL.l, N / 2); base.vehicles.push({ kind: 'jeep', x: X + 40, z: Z - 66, yaw: -N / 2 });
  { const g = grp(); P.box(g, COL.white, 3.2, 1.5, 0.06, 0, 2, 0); for (const s of [-1.4, 1.4]) P.box(g, COL.greyDark, 0.09, 2.9, 0.09, s, 1.35, -0.07); put(g, -10.5, -79.5, N); const m = sign(['REDWATER PIT', 'BLASTING DAILY - NO ENTRY', 'THREE BLASTS OF THE SIREN: TAKE COVER'], 3.1, 1.4, '#74241f'); m.position.set(X - 10.5, y0 + 2, Z - 79.56); m.rotation.y = N; W.scene.add(m); W.cull(m, m.position.x, m.position.z, 3.2); }
  for (const a of [0.42, 2.45, -2.5, -0.62]) { const [x, z] = spot(EDGE[0] + 6.4, a); flood(x, z, inward(x, z) + N * 0.62); } flood(-49.4, 51.2, face(-7, 3.6)); flood(45.6, 58.6, face(4.5, -3)); // (and one on the doors of the store, one on the men's table) // (along the rim: light that falls over an edge is cut to pieces)

  // ---- banks of earth along the edges, as every pit has, with gaps where the road comes down and where men have driven through them ----
  const bank = (e, out, gaps) => {
    const n = Math.floor(N * 2 * (EDGE[e] + out) / 1.15), at = (i) => i / n * N * 2 - N, h = (i, k = 0) => { const v = Math.sin((((i % n) + n) % n) * 12.9898 + k * 78.233 + e * 7.1) * 43758.5453; return v - Math.floor(v); };
    const on = Array.from({ length: n }, (_, i) => { const a = at(i), [x, z] = spot(EDGE[e] + out, a); return !gaps.some(([u, v]) => ((a - u) % (N * 2) + N * 2) % (N * 2) < v - u) && i % 31 >= 5 && !(Math.abs(x) < 2.6 && z > 0) && Math.abs(W.heightAt(X + x, Z + z) - y0 + DROP * e) < 0.4; }), is = (i) => on[((i % n) + n) % n];
    for (let i = 0; i < n; i++) if (on[i]) { const [x, z] = spot(EDGE[e] + out, at(i)); solid(x, z, 1.2, 0.8, 1.2, -DROP * e).surf = 'dirt'; }
    // (one long heap, not a row of them: cut across every 60 cm, no two cuts alike, running out at either end; in lengths of 7 m)
    const cut = (j) => { const i = Math.floor(j / 2), a = at(j / 2), end = !is(i) || (j % 2 && !is(i + 1)) || !is(i - 1), k = end ? 0.25 : 1; return [[-1.25, 0], [-0.75, 0.5], [-0.2, 0.92], [0.3, 0.86], [0.8, 0.42], [1.3, 0]].map(([r, y], q) => { const f = h(j, q), [x, z] = spot(EDGE[e] + out + (r + (f - 0.5) * 0.3) * (end ? 0.6 : 1), a + (h(j, q + 9) - 0.5) * 0.006); return [x, (y ? y * k * (0.82 + f * 0.36) : -0.12) + Math.max(-2.5, Math.min(0.4, W.heightAt(X + x, Z + z) - y0 + DROP * e)), z]; }); }; // (lying on the ground as it falls away)
    for (let i = 0; i < n; i += 6) { const rows = []; const flush = () => { if (rows.length > 1) { const o = rows[rows.length >> 1][2], v = rows.flat().flatMap(([x, y, z]) => [x - o[0], y, z - o[2]]), ix = []; for (let r = 0; r + 1 < rows.length; r++) for (let q = 0; q < 5; q++) { const c = r * 6 + q; ix.push(c, c + 1, c + 6, c + 1, c + 7, c + 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.getY(8) < 0) { for (let q = 0; q < ix.length; q += 3) [ix[q], ix[q + 1]] = [ix[q + 1], ix[q]]; g.setIndex(ix); g.computeVertexNormals(); } W.fmesh(f0, M.airy(g, 0.4), o[0], -DROP * e, o[2], P.paint(Q.dirt)); } rows.length = 0; };
      for (let j = i * 2; j <= Math.min(n, i + 6) * 2; j++) { if (is(j >> 1) || (j % 2 === 0 && is((j >> 1) - 1))) rows.push(cut(j)); else flush(); } flush(); }
  };
  bank(0, 3.4, [[-1.75, -1.4], [-0.1, 0.1], [1.977, 2.023]]); bank(1, 3.4, [[RAMPS[1][0] - 0.12, RAMPS[1][1] + 0.05], [N - 0.1, N + 0.1], [RAMPS[0][0] - 0.05, RAMPS[0][1] + 0.05], [1.968, 2.032]]); bank(2, 3.4, [[RAMPS[2][0] - 0.14, RAMPS[2][1] + 0.05], [-0.14, 0.14], [RAMPS[1][0] - 0.05, RAMPS[1][1] + 0.18], [1.95, 2.05]]);

  // ---- ladders from step to step, each with a landing over the edge ----
  const ladder = (n) => { // (as pit.js has it: on the east side of the step or on the west)
    const s = LADDERS[n][1], y = -DROP * (n + 1), H = (r) => W.heightAt(X + s * r, Z) - y0; let foot = EDGE[n] + 4; while (H(foot) > y + 0.03) foot -= 0.05; let top = foot; while (H(top) < y + DROP - 0.03) top += 0.05; foot = Math.round(foot * 10) / 10; top = Math.round(top * 10) / 10;
    const x = s * (foot - 0.55), len = top - foot + 1.4; put(M.faceLadder(DROP, top - foot), x, 0, -s * N / 2, y); box(Q.steel, s * (foot - 0.6 + len / 2), y + DROP - 0.04, 0, len, 0.05, 1.42);
    W.ladders.push({ x: X + x, z: Z, nx: -s, nz: 0, rung0: y0 + y + 0.35, top: y0 + y + DROP + 0.01, r: 0.85, minY: y0 + y - 0.5, maxY: y0 + y + DROP + 0.35 });
  };
  for (const n of [0, 1, 2]) ladder(n);

  // ---- the crusher on the floor and the conveyor that takes what it has broken up to the rim ----
  { const { x, z } = CRUSHER, D = M.CRUSH.deck, [wy, wz] = M.CRUSH.wheel; put(M.crusher(), x, z, 0, LOW); const m = new THREE.Mesh(bakeGeometry(M.flywheels()), vertexMat); m.castShadow = m.receiveShadow = true; m.position.set(X + x, y0 + LOW + wy, Z + z + wz); W.scene.add(m); W.cull(m, X + x, Z + z, 2.4); k.drum = m;
    for (const a of [-1, 1]) for (const b of [-1, 1]) solid(x + a * 2.9, z + b * 2.7, 0.6, D - 0.2, 0.6, LOW); solid(x, z, 6.4, 0.16, 6.0, LOW + D - 0.16); solid(x, z - 0.1, 2.9, 1.7, 2.6, LOW + D); solid(x, z - 0.1, 3.9, 1.3, 3.6, LOW + D + 1.7); solid(x - 1.85, z + 1.75, 1.0, 0.9, 1.0, LOW + D); solid(x + 0.2, z + 0.6, 1.7, 0.42, 1.5, LOW);
    const L = BELT.z1 - BELT.z0, rise = BELT.y1 - BELT.y0, feet = [20, 33, 38, 50.5, 55, 65.5].map((q) => [q - BELT.z0, W.heightAt(X, Z + q) - y0 - BELT.y0]); put(M.conveyor(L, rise, feet), 0, BELT.z0, 0, BELT.y0); for (const [q, y] of feet) for (const s of [-1, 1]) solid(s * 1.2, BELT.z0 + q, 0.35, 2.2, 0.35, BELT.y0 + y);
    ph.add({ type: 'ramp', kind: 'static', dir: 2, minX: X - 1.35, maxX: X + 1.35, minZ: Z + BELT.z0, maxZ: Z + BELT.z1, minY: y0 + BELT.y0 + 0.06, maxY: y0 + BELT.y1 + 0.06 });
    for (let i = 0; i < 20; i++) solid(0, BELT.z0 + (i + 0.5) * L / 20, 1.5, 0.3, L / 20, BELT.y0 + i * rise / 20 - 0.35); // (what a round meets there)
    // where it ends: a landing, a chute, the heap under it, and a ladder down
    box(Q.steel, 0, BELT.y1 - 0.05, BELT.z1 + 1.2, 3.4, 0.1, 2.4); put(M.beltHead(BELT.y1 + 0.05), 0, BELT.z1); for (const a of [-1, 1]) for (const b of [0.3, 2.1]) solid(a * 1.55, BELT.z1 + b, 0.2, BELT.y1 - 0.1, 0.2); put(M.heap(3.1, 2.2, Q.ore, 9), -5.0, 70.4); round(-5.0, 70.4, 1.9, 1.2); round(-5.0, 70.4, 1.0, 1.9);
    const up = (lx, lz, nz, y, top) => { put(M.ladder(top), lx, lz, 0, y); W.ladders.push({ x: X + lx, z: Z + lz, nx: 0, nz, rung0: y0 + y + 0.35, top: y0 + y + top + 0.02, r: 0.8, minY: y0 + y - 0.5, maxY: y0 + y + top + 0.3 }); };
    up(0.9, BELT.z1 + 2.5, 1, 0, BELT.y1 + 0.04);
    // at its foot a small landing between the belt, the ladder up from the floor, and two steps to the crusher's deck
    { const h = BELT.y0 - LOW, z0 = BELT.z0 - 0.35, g = grp(); box(Q.steel, 2.2, BELT.y0 - 0.05, z0 + 0.85, 1.7, 0.1, 1.7); for (const a of [-0.75, 0.75]) { P.box(g, Q.frame, 0.12, h - 0.1, 0.12, a, h / 2 - 0.05, 0.7); P.box(g, COL.concrete, 0.42, 0.24, 0.42, a, 0.06, 0.7); P.box(g, Q.frame, 0.08, 0.14, 1.7, a, h - 0.12, 0); } for (const e of [-0.7, 0.7]) P.box(g, Q.frame, 1.6, 0.12, 0.08, 0, h - 0.11, e); for (const e of [-1, 1]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, Math.hypot(1.5, h - 0.8), 6), P.paint(Q.frame)); q.position.set(0, h / 2, 0.7); q.rotation.z = e * Math.atan2(1.5, h - 0.8); g.add(q); } K.rail(g, [0.82, -0.8], [0.82, 0.8], h, 1.05, Q.steel); K.rail(g, [0.5, 0.8], [0.82, 0.8], h, 1.05, Q.steel); K.rail(g, [-0.8, 0.8], [-0.36, 0.8], h, 1.05, Q.steel); put(g, 2.2, z0 + 0.85, 0, LOW); solid(1.45, z0 + 1.55, 0.2, h - 0.2, 0.2, LOW); solid(2.95, z0 + 1.55, 0.2, h - 0.2, 0.2, LOW); box(Q.steel, 2.35, BELT.y0, z0 + 0.17, 1.0, 0.37, 0.34); up(2.28, z0 + 1.82, 1, LOW, h + 0.04); }
    put(M.heap(3.4, 2.5, Q.ore2, 5), 7.6, 8.5, 0, LOW); solid(7.6, 8.5, 3.4, 1.3, 3.4, LOW); }

  // ---- on the steps ----
  const yard = (n, a, out = 12.5) => { const [x, z] = spot(EDGE[n] - out, a); return [x, z, -DROP * (n + 1)]; };
  { const [x, z, y] = yard(0, 2.35, 8.5); thing(M.drill(), x, z, 2.4, 2.4, 3.9, 0, y); solid(x + 0.35, z - 1.95, 0.7, 7.4, 0.8, y); } { const [x, z, y] = yard(0, 0.75, 7.5); put(P.barrels(4, Q.rust), x, z, 0, y); solid(x, z, 1.3, 0.9, 1.3, y); W.crate(X + x + 1.8, Z + z, 1.1, 2); W.crate(X + x + 1.6, Z + z + 1.7, 0.9); }
  { const [x, z, y] = yard(1, -1.0, 8.6); thing(M.haulTruck(true), x, z, M.HAUL.w, M.HAUL.h, M.HAUL.l, N / 2, y); } { const [x, z, y] = yard(1, -2.5, 8); put(P.container('#5f6f7c'), x, z, 0, y); solid(x, z, 2.44, 2.6, 6.06, y); loot(x + 2.4, z, y); }
  { const [x, z, y] = yard(0, -2.6, 8.2); put(M.heap(3.2, 2.4, Q.dirt, 21), x, z, 0, y); solid(x, z, 3.2, 1.2, 3.2, y); } { const [x, z, y] = yard(1, 0.0, 8); put(M.heap(2.8, 2.1, Q.ore2, 33), x, z + 5, 0, y); solid(x, z + 5, 2.8, 1.1, 2.8, y); }
  for (const [n, a] of [[0, 0.25], [1, -1.75], [0, -1.95]]) { const [x, z, y] = yard(n, a, 8); flood(x, z, inward(x, z) + N / 2, y); }

  // ---- the floor: the red water the place is named for, and what is being buried ----
  { // (the mud round it is the ground's own colour: world.js) thin at the edge, so that the ground shows through, dark in the middle
    const lie = (a, b) => W.heightAt(X + SUMP[0] + a, Z + SUMP[1] + b) - y0 - LOW, v = [0, lie(0, 0), 0], c = [0.045, 0.017, 0.01], deep = [0.95], ix = [], S = 56, R = 6; for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) { const a = j / S * N * 2, t = i / R, r = SUMP[2] * t * (1 + 0.14 * Math.sin(a * 2 + 1) + 0.08 * Math.sin(a * 3 + 4) + 0.03 * Math.sin(a * 7)); v.push(Math.cos(a) * r, lie(Math.cos(a) * r, Math.sin(a) * r), Math.sin(a) * r); c.push(0.045 + t * 0.045, 0.017 + t * 0.02, 0.01 + t * 0.012); deep.push(0.95 * Math.min(1, (1 - t) * 2.4)); } for (let j = 0; j < S; j++) { const n = (j + 1) % S; ix.push(0, 1 + n, 1 + j); for (let i = 0; i < R - 1; i++) { const a = 1 + i * S + j, b = 1 + i * S + n; ix.push(a, b, a + S, b, b + S, a + S); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); const q = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, specular: '#1c1916', shininess: 1600 }); q.onBeforeCompile = (s) => {
      // Still water: a line where it ends, the bottom showing through close to it, and over the red of it the walls of the pit and, looking further down, the sky
      const S = W.skyUniforms; Object.assign(s.uniforms, { uNoise: { value: noiseMap }, uTime: S.uTime, uTop: S.top, uMid: S.mid, uBot: S.bottom, uThermal: S.uThermal });
      s.vertexShader = 'attribute float deep; varying float vDeep; varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDeep = deep; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = 'uniform sampler2D uNoise; uniform float uTime, uThermal; uniform vec3 uTop, uMid, uBot; varying float vDeep; varying vec3 vW;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float wet = vDeep + (texture2D(uNoise, vW.xz * 0.11).r - 0.5) * 0.3 + (texture2D(uNoise, vW.zx * 0.47).g - 0.5) * 0.1; diffuseColor.a = smoothstep(0.24, 0.28, wet) * mix(0.55, 0.96, smoothstep(0.25, 0.7, wet));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 rip = vec2(texture2D(uNoise, vW.xz * 0.21 + uTime * 0.008).r - texture2D(uNoise, vW.zx * 0.19 - uTime * 0.007).r, texture2D(uNoise, vW.zx * 0.23 + uTime * 0.009).g - texture2D(uNoise, vW.xz * 0.2 - uTime * 0.006).g) * 0.05;
        vec2 suck = vW.xz - vec2(${(X - 8.6).toFixed(1)}, ${(Z + 2.5).toFixed(1)}); float sd = length(suck) + 1e-3; rip += suck / sd * sin(sd * 13.0 - uTime * 4.0) * 0.035 * exp(-sd * 1.1); // (where the pump draws on it)
        normal = normalize(normal + (viewMatrix * vec4(rip.x, 0.0, rip.y, 0.0)).xyz);`)
        .replace('#include <opaque_fragment>', `vec3 rW = reflect(normalize(vW - cameraPosition), normalize(vec3(rip.x, 1.0, rip.y))); float up = max(rW.y, 0.0), fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0), amb = dot(uMid, vec3(0.33));
        vec3 rock = mix(vec3(0.42, 0.2, 0.12), vec3(0.6, 0.38, 0.24), smoothstep(0.08, 0.26, up)) * amb, sky = mix(mix(uBot, uMid, smoothstep(0.0, 0.25, up)), uTop, smoothstep(0.2, 0.8, up));
        outgoingLight = mix(outgoingLight, mix(rock, sky, smoothstep(0.27, 0.34, up)), fres); if (uThermal > 0.5) outgoingLight = reflectedLight.indirectDiffuse * 0.5; diffuseColor.a = mix(diffuseColor.a, 1.0, fres * step(0.3, diffuseColor.a));
        #include <opaque_fragment>`); }; const m = new THREE.Mesh(g, q);
    m.position.set(X + SUMP[0], y0 + LOW + 0.02, Z + SUMP[1]); m.receiveShadow = true; m.renderOrder = 21; W.scene.add(m); W.cull(m, m.position.x, m.position.z, 5); }
  put(M.grave(), 3.5, -15.5, 0, LOW); for (const s of [-1, 1]) solid(3.5, -15.5 + s * 1.8, 9.6, 0.42, 0.9, LOW); thing(M.excavator(), -4.4, -11.6, M.DIGGER.w, M.DIGGER.h, M.DIGGER.l, -N / 2, LOW);
  { const hats = M.helmets(), bags = M.belongings(); grounding({ W, X, Z, y0 }, [[hats, 13.4, -7.4, -N / 2], [bags, 15.6, 6.2, 0.4]]); put(hats, 13.4, -7.4, -N / 2, LOW); put(bags, 15.6, 6.2, 0.4, LOW); } solid(15.6, 6.2, 1.7, 0.42, 1.7, LOW); for (let i = 0; i < 6; i++) W.fbox(f0, 9.4 + (i % 3) * 0.62, LOW + (i > 2 ? 0.2 : 0), -18.6, 0.56, 0.2, 0.9, P.paint(Q.lime), i < 1);
  const spotAt = (x, z, up = 0) => new THREE.Vector3(X + x, y0 + LOW + up, Z + z); base.tasks.push(pictures('Photograph the evidence', [{ pos: spotAt(3.5, -12.6), top: spotAt(3.5, -14.8, 0.6), name: 'the grave' }, { pos: spotAt(11.6, -7.4), top: spotAt(13.0, -7.4, 0.5), name: 'the hard hats' }, { pos: spotAt(13.2, 5.4), top: spotAt(14.9, 6.0, 0.8), name: 'their belongings' }]));
  flood(9.5, -11, face(-0.7, -1), LOW); flood(-3.5, 17.5, face(0, -1), LOW); chest(-6.2, 12.4, N, LOW);

  buildYards({ y0, put, solid, round, post, loot, cover: (q, top) => (W.covers ||= []).push({ minX: X + q.minX, maxX: X + q.maxX, minZ: Z + q.minZ, maxZ: Z + q.maxZ, y0: y0 - 1, top: y0 + top }) }); // (no rain under a roof)
  k.belt = buildWorks({ W, X, Z, y0, put, solid, post, wall: WALL, shots: SHOTS, belt: BELT });

  // the lamps' light falls on red earth, and over the banks round the grave
  { const q = (x, z) => { const a = Math.abs(x - X - 3.5) - 4.05, b = Math.abs(z - Z + 15.5) - 1.05, d = Math.abs(Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 0.7); return d < 0.85 ? 0.5 * Math.cos(d / 0.85 * N / 2) : 0; }; for (const l of W.lamps) if (l.poi === p) l.earth = { tint: [0.8, 0.62, 0.52], wet: inPool, over: Math.hypot(l.x - X - 9.5, l.z - Z + 11) < 1.5 ? q : null }; }

  // ---- who stands where, and who walks where ----
  post(8.4, -12, face(-0.4, -1), 'guard', LOW); post(11, 2.4, face(-1, 0.2), 'guard', LOW); post(-3.8, 6.4, face(-1, -0.6), 'guard', LOW); { const [x, z, y] = yard(1, 1.75, 6); post(x, z, inward(x, z), 'guard', y); } { const [x, z, y] = yard(0, -2.2, 9); post(x, z, inward(x, z), 'guard', y); } { const [x, z] = spot(EDGE[0] + 7, 1.35); post(x, z, inward(x, z), 'guard'); } { const [x, z] = spot(EDGE[0] + 7, N); post(x, z, inward(x, z), 'guard'); }
  const ring = (r, n, a0 = 0, k = -1) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * N * 2, on = k >= 0 && RAMPS[k].some((_, j, [u, v]) => !j && ((a - u + 0.12) % (N * 2) + N * 2) % (N * 2) < v - u + 0.24), [x, z] = spot(on ? EDGE[k] - WIDE - 4.8 : r, a); return { x: X + x, z: Z + z }; });
  base.loops.push(ring(EDGE[0] - 11.2, 16, 0.2, 0), ring(EDGE[1] - 11.2, 12, 0.3, 1), ring(EDGE[0] + 8.2, 14, 0.1)); base.mine = true; motors.push(k.belt.pump); W.mine = new Blasting(base, y0, k.drum, k.belt, motors);
}

// The blasting. Every couple of minutes three blasts of a siren, then a row of charges goes off along the western face. For as long as the roar of it rolls round
// the pit nobody hears a shot. And close to the crusher, while it runs, steps and suppressed guns do not carry far. No power, or no explosives left: no blasting.
const EVERY = 105, WARN = 11, SHOTS = 9, GAP = 0.42, ROLL = 3.2, REACH = 190, READY = 45, _c = new THREE.Vector3();
export class Blasting {
  constructor(base, y, drum, belt, motors) { this.base = base; this.motors = motors; this.drum = drum; this.belt = belt; this.spin = 1; this.dustT = 0; this.y = y; this.t = 40; this.n = -1; this.roarT = 0; this.holes = Array.from({ length: SHOTS }, (_, i) => { const a = WALL[0] + (WALL[1] - WALL[0]) * (i + 0.5) / SHOTS, [x, z] = spot(EDGE[0] - 1.4, a); return new THREE.Vector3(AT.x + x, y - 3.2 + (i % 3) * 0.7, AT.z + z); }); this.outs = this.holes.map((_, i) => { const a = WALL[0] + (WALL[1] - WALL[0]) * (i + 0.5) / SHOTS, [x, z] = spot(EDGE[0] + 0.95, a); return { top: new THREE.Vector3(AT.x + x, y + 0.1, AT.z + z), out: new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)) }; }); this.crusher = new THREE.Vector3(AT.x + CRUSHER.x, y + LOW + 2, AT.z + CRUSHER.z); }
  get on() { const b = this.base, t = b.tasks.find((q) => q.kind === 'store'); return b.poi.power !== false && !b.cleared && !(t && t.done); }
  get running() { return this.base.poi.power !== false && !this.base.cleared; } // (the crusher)
  // Their own firing box, on its own battery: he can turn it himself, with no siren before it, whenever a row stands ready
  get box() { return this.belt.box; }
  ready(pl, r = 2.3) { const b = this.box, t = this.base.tasks.find((q) => q.kind === 'store'); return this.n < 0 && this.t < EVERY - READY && !(t && t.done) && Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z) < r && Math.abs(b.y - pl.pos.y) < 1.6; }
  fire(g) { this.own = true; this.n = 0; this.t = 0.3; this.rang = 0; g.audio.charge('switch', new THREE.Vector3(this.box.x, this.box.y + 0.5, this.box.z), 1); }
  // what is under the wall when it comes down; and whoever is near and calm goes to see who gave the order
  caught(g, p, out) { _c.copy(p).addScaledVector(out, 2); _c.y -= 1.5; for (const s of g.bots) { if (!s.alive || s.mode !== 'ground') continue; const d = s.pos.distanceTo(_c); if (d < 9) s.takeDamage(Math.round(300 * (1 - d / 9)), g.player, false, p, 'blast'); } }
  wonder(g) { const at = this.holes[SHOTS >> 1].clone().addScaledVector(this.outs[SHOTS >> 1].out, 6); at.y = g.world.heightAt(at.x, at.z); const near = this.base.group.members.filter((s) => s.alive && s.mode === 'ground' && s.state === 'calm' && s.role !== 'sniper').sort((a, b) => a.pos.distanceToSquared(at) - b.pos.distanceToSquared(at)).slice(0, 3); near.forEach((s, i) => { s.investigate(at, 0.4); if (!i && s.shout) s.shout(['Who fired that? There was no siren!', 'Who gave the order to blast?', 'That was not on the clock. Go and look!'], true); }); }
  // the warning passed on by word of mouth: whoever of them is nearest him and at ease
  warn(g) { let best = null, bd = 42; for (const s of this.base.group.members) { if (!s.alive || s.mode !== 'ground' || s.state !== 'calm') continue; const d = s.pos.distanceTo(g.player.pos); if (d < bd) { bd = d; best = s; } } if (best) best.shout(['Blasting! Get clear of the west wall!', 'That is the siren. Heads down.', 'Fire in the hole! Cover your ears!', 'Blasting. Stay off the west side.']); }
  // is a shot fired at p lost in it?
  drowns(p) { return this.roarT > 0 && Math.hypot(p.x - AT.x, p.z - AT.z) < REACH; }
  // how much of its usual way a quiet noise made at p still carries
  hush(p) { return this.running && this.crusher.distanceTo(p) < 22 ? 0.45 : this.motor(p, 7) ? 0.65 : 1; }
  // the nearest small engine that is running, no further than r: the pump always, the light carts by night while there is power
  turns(m) { return this.running && (!m.light || this.dark); } // is its engine going (heat.js)
  motor(p, r) { let best = null; for (const m of this.motors) { if (m.light && !(this.dark && this.running)) continue; const d = Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z); if (d < r) { r = d; best = m; } } return best; }
  // it is heard and seen: the drum turns, dust stands over the hopper
  grind(dt, g, d) {
    this.dark = !!(g.tod && g.tod.night); g.audio.chug(this.motor(g.player.pos, 32));
    if (!this.shown && this.ready(g.player, 9) && g.mate && g.mate.on) { this.shown = true; g.mate.say('That\'s their firing box, and the wall is wired. You could set it off yourself.', true); }
    this.spin += ((this.running ? 1 : 0) - this.spin) * Math.min(1, dt * 0.5); g.audio.mill(d < 120 && this.spin > 0.05 ? this.crusher : null, this.spin); if (d > 200 || this.spin < 0.02) return;
    this.drum.rotation.x += dt * 2.1 * this.spin; this.drum.updateMatrix(); this.belt.run(dt, this.spin, g.player); if (this.running && d < 110 && (this.dustT -= dt) < 0) { this.dustT = 0.55; const c = this.crusher, s = g.effects.soften(c.x + (Math.random() - 0.5) * 2.4, c.y + 3.9, c.z + (Math.random() - 0.5) * 2.4, 0xa08a68, 1.1, 2.6); s.alpha = 0.16; s.rise = 0.55; }
  }
  update(dt, g) {
    if (this.roarT > 0) this.roarT -= dt; this.belt.fall.step(dt); const pl = g.player, d = Math.hypot(pl.pos.x - AT.x, pl.pos.z - AT.z); if (d > 330 && this.n < 0) return; /* (nobody to hear it) */ this.grind(dt, g, d);
    if (!this.on && !this.own) { this.t = Math.max(this.n < 0 ? Math.min(this.t, EVERY) - dt : 0, WARN + 6); this.n = -1; this.rang = 0; return; }
    if (this.n < 0) {
      this.t -= dt; const due = this.t < WARN ? Math.min(3, 1 + Math.floor((WARN - this.t) / 2.6)) : 0;
      if (due > (this.rang || 0)) { this.rang = due; if (due === 2) this.warn(g); g.audio.blastHorn({ x: AT.x, y: this.y + 9, z: AT.z }); if (due === 1 && d < 130 && !this.told) { this.told = true; if (g.mate && g.mate.on) g.mate.say('That\'s their blasting siren. When it blows, nobody hears a shot. Wait for it.', true); else g.hud.toast('Blasting siren: nobody hears a shot while the charges go off', 5); } }
      if (this.t > 0) return; this.n = 0; this.t = 0;
    }
    if ((this.t -= dt) > 0) return; const p = this.holes[this.n]; this.t = GAP; this.roarT = GAP + ROLL;
    const { top, out } = this.outs[this.n]; g.effects.shot(p, top, out); this.belt.fall.throw(p, out); g.audio.explosion(p); if (this.own) this.caught(g, p, out); const near = pl.pos.distanceTo(p); if (near < 70) { pl.shakeT = Math.max(pl.shakeT, 0.4 * (1 - near / 70)); buzz(14, { pri: 1 }); } if (near < 6.5 && pl.alive) pl.takeRaw(Math.round(95 * (1 - near / 8)), 'blast');
    if (++this.n >= SHOTS) { if (this.own) { this.own = false; this.wonder(g); } this.n = -1; this.t = EVERY; this.rang = 0; }
  }
}
