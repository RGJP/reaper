// What makes Redwater Copper Mine a place where work is done, and not only a hole with machines in it: rock that has come down at the foot of every face, the ruts of the
// trucks from the gate to the floor, half-buried tyres along the drop, the pump that keeps the red water down and its pipe to the sea, the next row of shots
// with its firing line, what the last one brought down, the ore going up the belt. (quarry.js puts down the rest; positions in the pit's own metres)
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import { Q, airy, mound, ridge, stone } from './pitparts.js';
import { chamfer } from './body.js';
import { rod } from './rigparts.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { DROP, EDGE, FACE, RAMPS, WIDE, onRoad, spot } from './pit.js';

const { COL } = P, N = Math.PI, LOW = -3 * DROP, grp = () => new THREE.Group(), V = (a) => new THREE.Vector3(...a);
const dice = (k) => () => (k = (k * 16807) % 2147483647) / 2147483647;
export const put1 = (g, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, P.paint(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
export const soft = (g, c, w, h, d, x, y, z, r = 0.03, rx = 0, ry = 0, rz = 0) => put1(g, chamfer(w, h, d, Math.min(r, w * 0.4, h * 0.4, d * 0.4)), c, x, y, z, rx, ry, rz);
export const tube = (pts, r, seg = 6, per = 1) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal'), Math.max(2, Math.round((pts.length - 1) * per)), r, seg);
export const HOLE = (i, n, wall) => wall[0] + (wall[1] - wall[0]) * (i + 0.5) / n;

// A thin lay of something over the ground: dark where it is thick, nothing at its edge. deep: how thick at each corner. way: along and across, for a tread
function layer(v, c, deep, way, ix) {
  const g = new THREE.BufferGeometry(), F = (d, n) => new THREE.Float32BufferAttribute(d, n); g.setAttribute('position', F(v, 3)); g.setAttribute('color', F(c, 3)); g.setAttribute('deep', F(deep, 1)); g.setAttribute('way', F(way, 2)); g.setIndex(ix); g.setAttribute('normal', F(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const q = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  q.onBeforeCompile = (s) => { s.vertexShader = 'attribute float deep; attribute vec2 way; varying float vDeep; varying vec2 vWay;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDeep = deep; vWay = way;');
    s.fragmentShader = 'varying float vDeep; varying vec2 vWay;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float lug = fract(vWay.x * 2.6 + abs(vWay.y) * 1.1), wide = fwidth(vWay.x * 2.6); lug = smoothstep(0.3, 0.42, lug) * (1.0 - smoothstep(0.86, 0.98, lug)); lug = mix(lug, 0.56, smoothstep(0.12, 0.4, wide)); diffuseColor.a = vDeep * (0.45 + 0.75 * lug);'); };
  return new THREE.Mesh(g, q);
}

// Where small things touch the ground: a soft dark patch under each, all of them in one lay. (Things this small are lost in the sun's shadows, and
// look laid on top of the picture.) things: [group, x, z, yaw], the group as it is given to put
export function grounding({ W, X, Z, y0 }, things) {
  const v = [], c = [], deep = [], way = [], ix = [], box = new THREE.Box3(), at = [], S = 12; let mx = 0, mz = 0;
  for (const [g, x, z, yaw] of things) { g.updateMatrixWorld(true); const cs = Math.cos(yaw), sn = Math.sin(yaw), done = []; for (const o of g.children) {
    box.setFromObject(o); if (box.min.y > 0.12) continue; const ax = (box.min.x + box.max.x) / 2, az = (box.min.z + box.max.z) / 2, rx = (box.max.x - box.min.x) / 2, rz = (box.max.z - box.min.z) / 2; if (rx < 0.03 || box.max.y < 0.03 || done.some((q) => Math.hypot(q[0] - ax, q[1] - az) < 0.05)) continue; done.push([ax, az]);
    const n = v.length / 3, put = (px, pz, k) => { const wx = X + x + px * cs + pz * sn, wz = Z + z - px * sn + pz * cs; v.push(wx, W.heightAt(wx, wz) + 0.012, wz); c.push(0.034, 0.023, 0.015); deep.push(k); way.push(0.25, 0); }; put(ax, az, 0.62); at.push([X + x + ax * cs + az * sn, Z + z - ax * sn + az * cs]);
    for (const [f, e, k] of [[0.88, 0, 0.6], [1, 0.05 + Math.min(rx, rz) * 0.4, 0]]) for (let i = 0; i < S; i++) { const a = i / S * N * 2; put(ax + Math.cos(a) * (rx * f + e), az + Math.sin(a) * (rz * f + e), k); }
    for (let i = 0; i < S; i++) { const j = (i + 1) % S, p = n + 1 + i, q = n + 1 + j; ix.push(n, q, p, p, q, p + S, q, q + S, p + S); } } }
  for (const [x, z] of at) { mx += x / at.length; mz += z / at.length; } const m = layer(v, c, deep, way, ix), r = Math.max(...at.map(([x, z]) => Math.hypot(x - mx, z - mz))) + 1; m.receiveShadow = true; m.renderOrder = 21; W.scene.add(m); W.cull(m, mx, mz, r).maxDist = 45;
}

// The pump on its skid: an engine, the casing it turns, what sucks and what presses. Its front (the pool) toward -z
function pump() {
  const g = grp(); for (const s of [-1, 1]) { P.box(g, Q.frame, 0.1, 0.14, 2.0, s * 0.42, 0.09, 0); put1(g, new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10).rotateZ(N / 2), Q.frame, s * 0.42, 0.11, -1.0); } for (const z of [-0.75, 0.05, 0.85]) P.box(g, Q.frame, 0.86, 0.09, 0.1, 0, 0.15, z);
  soft(g, '#7b4a2c', 0.62, 0.55, 0.95, 0, 0.55, 0.42, 0.05); soft(g, Q.frame, 0.56, 0.5, 0.1, 0, 0.56, 0.95, 0.03); for (let i = 0; i < 7; i++) P.box(g, COL.black, 0.46, 0.03, 0.02, 0, 0.36 + i * 0.066, 1.0); soft(g, Q.frame, 0.4, 0.14, 0.7, 0, 0.88, 0.42, 0.04); P.cyl(g, COL.black, 0.035, 0.035, 0.45, 0.2, 1.05, 0.25, 0, 0, 0, 10); P.cyl(g, Q.steel, 0.09, 0.09, 0.22, -0.2, 0.98, 0.6, 0, 0, 0, 12);
  P.cyl(g, Q.frame, 0.2, 0.2, 0.16, 0, 0.52, -0.14, N / 2, 0, 0, 16); P.cyl(g, '#3f5a63', 0.31, 0.31, 0.2, 0, 0.52, -0.42, N / 2, 0, 0, 22); put1(g, new THREE.TorusGeometry(0.29, 0.1, 10, 24), '#3f5a63', 0, 0.52, -0.42); for (let i = 0; i < 8; i++) { const a = i / 8 * N * 2; P.cyl(g, Q.steel, 0.018, 0.018, 0.05, Math.cos(a) * 0.25, 0.52 + Math.sin(a) * 0.25, -0.54, N / 2, 0, 0, 6); }
  P.cyl(g, '#3f5a63', 0.1, 0.1, 0.3, 0, 0.52, -0.68, N / 2, 0, 0, 14); P.cyl(g, Q.steel, 0.15, 0.15, 0.04, 0, 0.52, -0.82, N / 2, 0, 0, 14); P.cyl(g, '#3f5a63', 0.1, 0.1, 0.42, 0.3, 0.72, -0.42, 0, 0, 0, 14); P.cyl(g, Q.steel, 0.15, 0.15, 0.04, 0.3, 0.95, -0.42, 0, 0, 0, 14); soft(g, '#59646a', 0.3, 0.36, 0.12, -0.44, 0.78, 0.1, 0.02); return g;
}
// The box the shots are fired from, on an ammunition crate, a reel of cord beside it
function exploder() {
  const g = grp(); soft(g, COL.woodDark, 0.8, 0.34, 0.5, 0, 0.17, 0, 0.01); for (const s of [-1, 1]) P.box(g, COL.wood, 0.05, 0.36, 0.52, s * 0.3, 0.18, 0); soft(g, '#8a6f24', 0.28, 0.17, 0.2, -0.12, 0.43, 0, 0.03); P.cyl(g, COL.black, 0.035, 0.04, 0.05, -0.18, 0.54, 0, 0, 0, 0, 12); P.box(g, COL.black, 0.09, 0.02, 0.022, -0.18, 0.575, 0); for (const x of [-0.08, -0.03]) P.cyl(g, '#a8894a', 0.012, 0.012, 0.04, x, 0.53, 0.05, 0, 0, 0, 8);
  for (const s of [-1, 1]) P.cyl(g, COL.woodDark, 0.2, 0.2, 0.025, 0.75, 0.2, s * 0.11, N / 2, 0, 0, 18); P.cyl(g, Q.hat, 0.13, 0.13, 0.2, 0.75, 0.2, 0, N / 2, 0, 0, 16); return g;
}

export function buildWorks({ W, X, Z, y0, put, solid, post, wall, shots, belt }) {
  const H = (x, z) => W.heightAt(X + x, Z + z) - y0, floor = (n) => -DROP * (n + 1), rockC = [Q.fall, Q.fall, Q.fall];

  // laid over the ground as it is, for a thing whose own ground is level
  const drape = (geo, ox, oz, y) => { const v = geo.attributes.position; for (let i = 0; i < v.count; i++) v.setY(i, v.getY(i) + Math.max(-2.5, Math.min(0.8, H(ox + v.getX(i), oz + v.getZ(i)) - y))); geo.computeVertexNormals(); return airy(geo, 0.4); };

  // ---- rock that has come down: small stuff everywhere along the foot of a face, thicker here and there, a few great pieces that rolled clear of it (room behind them, or a man is caught there) ----
  { const r = dice(97), clear = (x, z) => !(Math.abs(x) < 2 && z > 0) && Math.abs(z) > 1.7;
    for (let k = 0; k < 3; k++) { const n = Math.round(N * 2 * (EDGE[k] - 5) / 0.95), S = new Map();
      for (let i = 0; i < n; i++) { const a = i / n * N * 2 - N, thick = 0.42 + 0.34 * Math.sin(a * 7 + k * 2.1) + 0.26 * Math.sin(a * 17 + k), m = r() < thick ? 1 + Math.floor(r() * 6.5) : 0; let R = EDGE[k] - 0.6; if (m) while (R > EDGE[k] - WIDE - FACE - 1 && H(...spot(R, a)) > floor(k) + 0.14) R -= 0.3;
        for (let j = 0; j < m; j++) { const s = 0.05 + r() ** 3 * 0.27, [x, z] = spot(R + 0.55 - r() ** 1.6 * 2.1, a + (r() - 0.5) * 0.03), turn = r() * 6; if (!clear(x, z)) continue; const key = Math.floor(a * EDGE[k] / 9); if (!S.has(key)) S.set(key, { g: grp(), x, z }); const o = S.get(key); put1(o.g, stone(s, i * 3 + j, s < 0.13 ? 0 : 1), i % 4 === 1 ? Q.fall2 : rockC[k], x - o.x, H(x, z) - floor(k) - s * 0.2, z - o.z, 0, turn); } }
      for (const o of S.values()) put(o.g, o.x, o.z, 0, floor(k)); }
    for (const [k, a, s] of [[0, 1.02, 0.85], [0, 2.62, 0.75], [0, -2.95, 0.9], [1, 2.75, 0.8], [1, -0.42, 0.7], [2, 0.42, 0.75], [2, -0.75, 0.6]]) { const [x, z] = spot(EDGE[k] - FACE - 2.7, a), g = grp(); put1(g, stone(s, k * 7 + s * 10, 2), rockC[k], 0, s * 0.35, 0, 0, a); put1(g, stone(s * 0.45, k + 3, 1), rockC[k], s * 1.15, s * 0.12, s * 0.5, 0, a * 2); put(g, x, z, 0, floor(k)); solid(x, z, s * 1.7, s * 0.95, s * 1.6, floor(k)).surf = 'dirt'; } }

  // ---- along the haul road, where it drops away: the trucks' own worn-out tyres, sunk in the ground ----
  for (const [k, n] of [[0, 9], [1, 8], [2, 6]]) { const [a0, a1] = RAMPS[k]; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (0.14 + 0.78 * i / (n - 1)), [x, z] = spot(EDGE[k] - WIDE + 0.2, a), y = H(x, z), g = grp(); const t = grp(); t.position.y = 0.12; t.rotation.set(0, (i % 3 - 1) * 0.05, (i % 4 - 1.5) * 0.05); g.add(t); put1(t, K.tyre(1.05, 0.66, 26).rotateZ(N / 2), COL.black); for (let j = 0; j < 15; j++) for (const s of [-1, 1]) { const b = (j + (s > 0 ? 0.5 : 0)) / 15 * N * 1.24 - N * 0.12, m = P.box(t, '#26282a', 0.3, 0.07, 0.1, s * 0.165, Math.sin(b) * 1.045, Math.cos(b) * 1.045); m.rotation.order = 'XYZ'; m.rotation.set(N / 2 - b, s * 0.45, 0); } const e = grp(); put1(e, drape(mound(0.95, 1.55, 0.3, i + k * 9, 6, 20).rotateY(-a), x, z, y), Q.dirt); put(g, x, z, -a, y - 0.04); put(e, x, z, 0, y); solid(x, z, 1.1, 1.05, 1.1, y); } }

  // ---- the ruts, from the gate to the floor ----
  { const way = [[0, -76], [0, -70], [0.5, -65]], arc = (k, a, b, f) => { const n = Math.ceil(Math.abs(b - a) * EDGE[k] / 5); for (let i = 0; i <= n; i++) { const u = i / n; way.push(spot(f(u), a + (b - a) * u)); } }; const mid = (k) => (u) => EDGE[k] - WIDE + 0.75 + (WIDE - 1.3 - FACE * u) / 2.1;
    way.length = 2; arc(0, -1.5, -0.8, (u) => (u < 0.12 ? EDGE[0] - 1.5 - u * 22 : mid(0)(u))); arc(0, -0.72, 0.06, (u) => 54.5 - u * 4.9); arc(1, 0.2, 0.42, (u) => 46.2 - u * 4.6); arc(1, 0.5, 1.25, (u) => mid(1)(0.3 + u * 0.7)); arc(1, 1.36, 2.12, (u) => 37.9 - u * 5.0); arc(2, 2.3, 2.56, (u) => 29.6 - u * 6.2); arc(2, 2.66, 3.85, (u) => mid(2)(0.25 + u * 0.75)); way.push([-11.2, -12.6], [-7.5, -7.6], [-0.5, -5.2], [4.5, -2.2], [6.2, 2.6]);
    const c = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), n = Math.round(c.getLength() / 0.75), p = c.getSpacedPoints(n), v = [], cl = [], dp = [], wy = [], ix = [], r = dice(31);
    for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l, o = s * 1.42 + 0.09 * Math.sin(i * 0.31 + s), end = Math.min(1, i / 6, (n - i) / 8), q = (0.44 + 0.2 * Math.sin(i * 0.13 + s * 2) + r() * 0.1) * end;
      [-0.36, -0.24, 0.24, 0.36].forEach((e, j) => { const x = p[i].x + nx * (o + e), z = p[i].z + nz * (o + e); v.push(X + x, y0 + H(x, z) + 0.035, Z + z); cl.push(0.115, 0.074, 0.047); dp.push(j % 3 ? q : 0); wy.push(i * 0.75, e * 3); }); if (i < n) { const o1 = (s > 0 ? (n + 1) * 4 : 0) + i * 4; for (let j = 0; j < 3; j++) ix.push(o1 + j, o1 + j + 4, o1 + j + 1, o1 + j + 1, o1 + j + 4, o1 + j + 5); } }
    // (the way they are wound: up)
    { const e = (a) => new THREE.Vector3(v[a * 3], v[a * 3 + 1], v[a * 3 + 2]), A = e(ix[0]), B = e(ix[1]).sub(A), C = e(ix[2]).sub(A); if (B.cross(C).y < 0) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; }
    const m = layer(v, cl, dp, wy, ix); m.receiveShadow = true; m.renderOrder = 21; W.scene.add(m); W.cull(m, X, Z, 78); }

  // ---- the pump by the pool, its hose in the water, and the black pipe that goes up over the steps and out under the fence ----
  { const px = -10.4, pz = 7.4; put(pump(), px, pz, -0.42, LOW); solid(px, pz, 1.5, 1.15, 1.7, LOW); const at = (x, z, u = 0) => [x, H(x, z) - LOW + u, z];
    const h = grp(); put1(h, tube([[-10.05, 0.52, 6.62], [-9.7, 0.5, 5.9], [-9.35, 0.14, 5.0], [-9.0, 0.1, 3.9], [-8.6, 0.06, 2.7]].map(([x, y, z]) => [x - px, y, z - pz]), 0.095, 10, 6), COL.black); for (let i = 0; i < 9; i++) { const t = i / 9; put1(h, new THREE.TorusGeometry(0.1, 0.012, 5, 14), '#2c2e2f', -9.35 - px + t * 0.62, 0.14 - t * 0.05, 5.0 - pz - t * 1.9, 0, -0.3); } P.cyl(h, Q.hat, 0.2, 0.2, 0.5, -8.6 - px, 0.09, 2.6 - pz, N / 2, 0, 0.3, 16); put(h, px, pz, 0, LOW);
    const A = 2.0, line = [[-10.13, LOW + 0.97, 7.05], [-9.95, LOW + 1.12, 7.4], [-9.7, LOW + 0.75, 8.2], [-9.3, LOW + 0.11, 9.2], [-8.6, LOW + 0.11, 11]]; for (let R = 15.5; R < EDGE[0] + 6; R += 0.62) { const [x, z] = spot(R, A + 0.012 * Math.sin(R * 0.4)); line.push([x, H(x, z) + 0.1, z]); } const [ex, , ez] = line[line.length - 1]; for (let i = 1; i <= 20; i++) { const x = ex - i * 0.12, z = ez + (79 - ez) * i / 20; line.push([x, H(x, z) + 0.1, z]); }
    for (let i = 0; i < line.length - 1; i += 12) { const q = line.slice(i, i + 13); if (q.length < 2) break; const o = q[q.length >> 1], g = grp(); put1(g, tube(q.map((a) => [a[0] - o[0], a[1] - o[1], a[2] - o[2]]), 0.085, 8, 1.4), '#232526'); const e = q[q.length - 1], f = q[q.length - 2], c = P.cyl(g, Q.steel, 0.125, 0.125, 0.16, e[0] - o[0], e[1] - o[1], e[2] - o[2], 0, 0, 0, 12); if (c) c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(e).sub(V(f)).normalize()); if (i > 0) P.box(g, COL.woodDark, 0.7, 0.1, 0.2, 0, -0.1, 0, 0, -A + N / 2); put(g, o[0], o[2], 0, o[1]); }
    { const [x, y, z] = line[line.length - 1], g = grp(); soft(g, COL.concrete, 1.5, 0.75, 0.3, 0, 0.12, -0.25, 0.04); soft(g, COL.concrete, 1.3, 0.12, 1.1, 0, -0.08, 0.4, 0.03); put(g, x, z, 0, y - 0.1); } }

  let firing = null; // (where the box stands that they are fired from)
  // ---- the next row of shots along the western edge: heaps of what the drill brought up, a stake at each, the cord from one to the next and back through the gap in the bank ----
  { const pts = []; for (let i = 0; i < shots; i++) { const a = HOLE(i, shots, wall), [x, z] = spot(EDGE[0] + 0.95, a), y = H(x, z), g = grp(); put1(g, mound(0.42, 0.38, 0.17, i + 60, 4, 14), '#8d8a80'); P.cyl(g, COL.black, 0.06, 0.06, 0.03, 0, 0.16, 0, 0, 0, 0, 12); rod(g, COL.wood, 0.016, [0.5, -0.1, 0.1], [0.53, 0.72, 0.12], 6); P.box(g, Q.hat, 0.2, 0.13, 0.006, 0.64, 0.63, 0.12, 0, 0.3, -0.12); put(g, x, z, -a, y); pts.push([x, y + 0.19, z]); if (i < shots - 1) { const [u, w] = spot(EDGE[0] + 1.05, HOLE(i + 0.5, shots, wall)); pts.push([u, H(u, w) + 0.025, w]); } }
    const a1 = HOLE(shots - 1, shots, wall) + 0.03, over = [[1.7, 0.03], [2.3, 0.03], [2.9, 0.03], [3.5, 0.03], [4.1, 0.03], [4.7, 0.03], [5.3, 0.03]].map(([o, u]) => { const [x, z] = spot(EDGE[0] + o, a1 + Math.sin(o * 1.7) * 0.004); return [x, H(x, z) + u, z]; }), [bx, bz] = spot(EDGE[0] + 6.1, a1 + 0.02), by = H(bx, bz); pts.push(...over, [bx + 0.3, by + 0.3, bz], [bx + 0.1, by + 0.53, bz + 0.04]);
    for (let i = 0; i < pts.length - 1; i += 8) { const q = pts.slice(i, i + 9); if (q.length < 2) break; const o = q[0], g = grp(); put1(g, tube(q.map((a) => [a[0] - o[0], a[1] - o[1], a[2] - o[2]]), 0.013, 5, 5), Q.hat); put(g, o[0], o[2], 0, o[1]); } put(exploder(), bx, bz, 0, by); solid(bx, bz, 0.9, 0.42, 0.6, by); firing = { x: X + bx, y: y0 + by, z: Z + bz };
    // what the last row brought down, along the foot of the same face
    const r = dice(41), path = []; for (let a = wall[0] + 0.03; a < wall[1] - 0.03; a += 0.017) path.push(spot(EDGE[0] - FACE - 0.55 + Math.sin(a * 9) * 0.35, a)); for (let i = 0; i < path.length - 1; i += 9) { const q = path.slice(i, i + 10), o = q[q.length >> 1], g = grp(); if (q.length < 3) break; { const geo = ridge(q.map(([x, z]) => [x - o[0], z - o[1]]), 3.0, 1.0, 77), v = geo.attributes.position, n = v.count / 6, all = path.length - 1; for (let u = 0; u < v.count; u++) { const at = i + Math.floor(u / 6), t = Math.min(1, at / 3, (all - at) / 3); if (v.getY(u) > 0) v.setY(u, v.getY(u) * (0.12 + 0.88 * t) * (0.95 + 0.3 * Math.sin(at * 0.7))); } if (n) put1(g, drape(geo, o[0], o[1], floor(0)), Q.dirt); } for (let j = 0; j < 13; j++) { const e = q[Math.floor(r() * q.length)], s = 0.1 + r() ** 2 * 0.34; put1(g, stone(s, i + j, 1), j % 3 ? Q.fall : Q.fall2, e[0] - o[0] + (r() - 0.5) * 3, 0.28 + s * 0.2 - r() * 0.25, e[1] - o[1] + (r() - 0.5) * 3, 0, r() * 6); } put(g, o[0], o[1], 0, floor(0)); }
    for (let i = 2; i < path.length - 2; i += 2) solid(path[i][0], path[i][1], 1.7, 0.5, 1.7, floor(0)).surf = 'dirt'; }

  // ---- cover, and a fire for whoever has the night watch on the floor ----
  for (const [x, z, t, y] of [[2.4, -7.0, 0, LOW], [8.7, -3.6, 1, LOW], [-9.4, -7.2, 2, LOW], [...spot(56.6, -0.26), 1, floor(0)], [...spot(53.2, 1.85), 0, floor(0)], [...spot(39.2, 1.72), 0, floor(1)], [...spot(38.9, -1.62), 0, floor(1)]]) { put(t === 2 ? K.cableReel() : P.barrier(), x, z, t === 1 ? N / 2 : 0, y); if (t === 2) solid(x, z, 1.15, 1.7, 1.7, y); else solid(x, z, t ? 0.6 : 2.4, 0.95, t ? 2.4 : 0.6, y); }
  { const fx = 12.4, fz = 14.2; W.tag(() => W.campfire(X + fx, Z + fz)); for (const a of [1.45, 3.54]) { const x = Math.cos(a) * 1.75, z = Math.sin(a) * 1.75; post(fx + x, fz + z, Math.atan2(x, z), 'guard', LOW); } }

  { const b = new Belt(W, X, Z, y0, belt), [wx, wz] = spot(EDGE[0] - 6, (wall[0] + wall[1]) / 2); b.fall = new Tumble(W, X + wx, Z + wz); b.box = firing; b.pump = { x: X - 10.4, y: y0 + LOW + 0.6, z: Z + 7.4, yaw: -0.42 }; return b; }
}

// What a shot brings down with it: lumps that leap off the face, strike it again and roll out over the step, and lie there until the next one
const _n = new THREE.Vector3();
class Tumble {
  constructor(W, x, z) {
    this.W = W; const g = grp(); put1(g, stone(1, 12, 1), Q.fall); const n = 54; this.m = new THREE.InstancedMesh(bakeGeometry(g), vertexMat, n); this.m.castShadow = true; this.m.receiveShadow = true; this.m.frustumCulled = false; this.i = 0; this.live = 0;
    this.r = Array.from({ length: n }, (_, i) => { this.m.setMatrixAt(i, _m.makeScale(0, 0, 0)); return { p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), s: 0.1, on: false, t: 0 }; }); W.scene.add(this.m); W.cull(this.m, x, z, 44);
  }
  throw(at, out) { const R = () => Math.random() - 0.5; for (let k = 0; k < 6; k++) { const o = this.r[this.i++ % this.r.length], v = 1.5 + Math.random() * 6; o.p.set(at.x + R() * 4 + out.x, at.y + 1.6 + R() * 3, at.z + R() * 4 + out.z); o.s = 0.09 + Math.random() ** 2 * 0.36; o.p.y = Math.max(o.p.y, this.W.heightAt(o.p.x, o.p.z) + o.s); o.v.set(out.x * v + R() * 3, 1 + Math.random() * 5, out.z * v + R() * 3); o.w.set(R() * 14, R() * 14, R() * 14); o.on = true; o.t = 0; } this.live = 1; }
  step(dt) {
    if (!this.live) return; this.live = 0; const H = (x, z) => this.W.heightAt(x, z);
    this.r.forEach((o, i) => { if (!o.on) return; o.t += dt; o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt); const y = H(o.p.x, o.p.z) + o.s * 0.5;
      if (o.p.y < y) { o.p.y = y; _n.set(H(o.p.x - 0.3, o.p.z) - H(o.p.x + 0.3, o.p.z), 0.6, H(o.p.x, o.p.z - 0.3) - H(o.p.x, o.p.z + 0.3)).normalize(); const d = o.v.dot(_n); if (d < 0) { o.v.addScaledVector(_n, -d * (d < -2 ? 1.32 : 1)); o.v.multiplyScalar(_n.y > 0.94 ? Math.exp(-dt * 5) * (d < -2 ? 0.7 : 1) : 0.985); } const a = o.v.length() / o.s; o.w.set(o.v.z, 0, -o.v.x).normalize().multiplyScalar(Math.min(16, a)); if (_n.y > 0.94 && o.v.length() < 0.35 || o.t > 9) o.on = false; }
      const a = o.w.length() * dt; if (a > 1e-4) o.q.premultiply(_q.setFromAxisAngle(_n.copy(o.w).normalize(), a)); this.m.setMatrixAt(i, _m.compose(o.p, o.q, _s.setScalar(o.s))); if (o.on) this.live = 1; }); this.m.instanceMatrix.needsUpdate = true;
  }
}

// The ore on the conveyor: lumps of it one behind the other the whole way up, sliding down the chute at the top and rolling off the heap. They stand still when the power is cut.
const STEP = 1.28, PACE = 0.95, FALL = 14; const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
class Belt {
  constructor(W, X, Z, y0, { z0, z1, y0: b0, y1: b1 }) {
    this.L = Math.hypot(z1 - z0, b1 - b0); this.up = Math.atan2(b1 - b0, z1 - z0); this.at = new THREE.Vector3(X, y0 + b0, Z + z0); this.end = new THREE.Vector3(X, y0 + b1, Z + z1); this.s = 0; this.t = 0; this.wide = [X - 0.6, X + 0.6]; this.W = W;
    const g = grp(), r = dice(5); put1(g, mound(0.31, 0.74, 0.12, 13, 5, 16), Q.ore, 0, 0.0, 0); for (let i = 0; i < 9; i++) { const s = 0.045 + r() ** 2 * 0.085; put1(g, stone(s, i, s < 0.07 ? 0 : 1), i % 4 ? Q.ore : Q.ore2, (r() - 0.5) * 0.42, 0.07 + r() * 0.03, (r() - 0.5) * 1.2, 0, r() * 6); }
    const n = this.n = Math.floor(this.L / STEP); this.lumps = new THREE.InstancedMesh(bakeGeometry(g), vertexMat, n); const f = grp(); put1(f, stone(1, 4, 1), Q.ore); this.loose = new THREE.InstancedMesh(bakeGeometry(f), vertexMat, FALL);
    for (const m of [this.lumps, this.loose]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; W.scene.add(m); W.cull(m, X, Z + (m === this.loose ? z1 : (z0 + z1) / 2), m === this.loose ? 5 : 30); } this.lay();
  }
  lay() {
    for (let i = 0; i < this.n; i++) { const s = (i * STEP + this.s) % (this.n * STEP) + 0.7, c = Math.cos(this.up), n = Math.sin(this.up), k = 0.86 + 0.28 * ((i * 7) % 5) / 4; _q.setFromEuler(_e.set(-this.up, i % 2 ? Math.PI : 0, 0, 'XYZ')); this.lumps.setMatrixAt(i, _m.compose(_p.set(this.at.x, this.at.y + s * n + 0.0, this.at.z + s * c), _q, _s.set(1, k, 1))); } this.lumps.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < FALL; i++) { const u = (this.t * 0.42 + i / FALL) % 1, a = i * 2.4 + Math.floor(this.t * 0.42 + i / FALL) * 1.3, w = ((i * 5) % 7 - 3) * 0.08; if (u < 0.5) { const k = (u / 0.5) ** 1.6; _p.set(-0.45 - 3.3 * k, -0.42 - 1.33 * k, 0.4 + 1.4 * k + w); } else { const k = (u - 0.5) / 0.5, d = 0.15 + k * 2.3; _p.set(-3.75 - 1.25 * Math.min(1, k * 4) + Math.cos(a) * d * Math.min(1, k * 3), -1.75 - 0.3 * Math.min(1, k * 3) - Math.max(0, d - 0.35) * 0.72, 1.8 + 0.6 * Math.min(1, k * 4) + Math.sin(a) * d * Math.min(1, k * 3)); }
      const r = (0.055 + 0.05 * ((i * 3) % 4) / 3) * (u > 0.93 ? (1 - u) / 0.07 : 1); _q.setFromEuler(_e.set(a + u * 14, a, u * 9)); this.loose.setMatrixAt(i, _m.compose(_p.add(this.end), _q, _s.setScalar(Math.max(1e-3, r)))); } this.loose.instanceMatrix.needsUpdate = true;
  }
  // spin: how much of its full speed it runs at
  run(dt, spin, pl) {
    this.s = (this.s + dt * PACE * spin) % (this.n * STEP); this.t += dt * spin; this.lay();
    if (pl.alive && pl.onGround && !pl.riding && pl.pos.x > this.wide[0] && pl.pos.x < this.wide[1] && pl.pos.z > this.at.z && pl.pos.z < this.end.z - 0.3 && Math.abs(pl.pos.y - this.at.y - (pl.pos.z - this.at.z) * Math.tan(this.up)) < 0.35) pl.pos.z += dt * PACE * spin * Math.cos(this.up); // (and takes with it who stands in the middle of it)
  }
}