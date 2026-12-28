// What is left of an aircraft: when the pieces have come down (debris.js) its own shape is still lying there, burnt out. The
// gear has folded, its back is broken, one wing is down, the skin is buckled and burnt through in places. It is solid, so it is
// cover, and it smokes for a while (campaign.js goUp). Taken away again when the site is stocked anew.
import * as THREE from 'three';
import { vertexMat } from './merge.js';
import { fullCount } from './lod.js';
import { LAY } from './surface.js';

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _i = new THREE.Matrix4();
const CHAR = new THREE.Color('#3b3632'), ASH = new THREE.Color('#8b847a'), RUST = new THREE.Color('#6b4632'), SOOT = new THREE.Color('#1d1b19');

// Its shape as it stands, in its own space (no glass, nothing hidden), a little simplified where it can be: every point once,
// and the triangles between them.
export function shapeOf(obj) {
  const P = [], T = []; obj.updateWorldMatrix(true, true); _i.copy(obj.matrixWorld).invert();
  const walk = (o) => {
    if (o !== obj && !o.visible) return;
    if (o.isMesh && !o.isInstancedMesh && o.geometry && !o.material.transparent) {
      const g = o.geometry, A = g.attributes.position, I = g.index, L = g.userData.lods, l = L ? L[Math.min(2, L.length - 1)] : { start: 0, count: fullCount(g) }, at = new Int32Array(A.count).fill(-1); _m.multiplyMatrices(_i, o.matrixWorld);
      for (let k = l.start; k < l.start + l.count; k++) { const v = I ? I.getX(k) : k; if (at[v] < 0) { at[v] = P.length / 3; _v.fromBufferAttribute(A, v).applyMatrix4(_m); P.push(_v.x, _v.y, _v.z); } T.push(at[v]); }
    }
    for (const c of o.children) walk(c);
  };
  walk(obj); return { P, T };
}

// drop: how far the body comes down when the gear folds; seed: which way it lies
// rotor: [height, z, reach] of a helicopter's mast: what turns above it hangs down, and some of it is gone
// (a generator: it gives way every so often, so that the work can be spread over a few frames)
function* burn({ P, T }, drop, seed, rotor) {
  let z0 = 1e9, z1 = -1e9; for (let i = 2; i < P.length; i += 3) { z0 = Math.min(z0, P[i]); z1 = Math.max(z1, P[i]); }
  const zb = z0 + (z1 - z0) * 0.6, side = seed % 2 ? 1 : -1, f = seed * 1.7, FLOOR = 0.05, N = P.length / 3;
  const n1 = (x, y, z) => (Math.sin(x * 1.7 + y * 2.3 + f) + Math.sin(z * 1.9 - x * 1.1 + f * 2) + Math.sin(y * 3.1 + z * 0.7)) / 3;
  const blade = (x, y, z) => { if (!rotor) return 0; const r = Math.hypot(x, z - rotor[1]), sag = Math.abs(x) < 0.7 && z > rotor[1] + 1.5 ? 0 : r * 0.06; return r < rotor[2] && y > rotor[0] - 0.3 - sag ? r : 0; }; // (over the tail nothing but what is folded back)
  const Q = new Float32Array(N * 3), K = new Float32Array(N * 3), low = new Uint8Array(N), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    if (i % 1200 === 1199) yield;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], r = blade(x, y, z); let X = x, Y = y - drop, Z = z;
    if (r > 0.9) Y -= side * x * 0.13 + (r - 0.9) * 0.1 + (r - 0.9) ** 2 * (0.045 + 0.02 * Math.sin(Math.atan2(z - rotor[1], x) * 2 + f));
    else {
      const n = n1(x, y, z), out = Math.max(0, Math.abs(x) - 1.4), d = z - zb; Y -= side * x * (rotor ? 0.13 : 0.045) + out * (x * side > 0 ? 0.13 : 0.035);
      if (d > 0) { Y -= d * 0.08; X += side * d * 0.11; } if (Y > 0.8) Y -= (Y - 0.8) * 0.13 * (1 + n); Y += n * 0.05; X += n * 0.06; Z += n1(z, x, y) * 0.07;
    }
    if (Y < FLOOR) { low[i] = 1; Y = FLOOR + 0.03 * Math.abs(Math.sin(x * 3 + z * 2)); }
    Q[i * 3] = X; Q[i * 3 + 1] = Y; Q[i * 3 + 2] = Z;
    const q = n1(x * 0.8, y * 0.9, z * 0.7), u = n1(z * 1.3, x, y * 1.7); c.copy(CHAR); if (q > 0.1) c.lerp(ASH, Math.min(0.75, (q - 0.1) * 1.6)); else c.lerp(SOOT, Math.min(0.8, (0.1 - q) * 1.2)); if (u > 0.25) c.lerp(RUST, Math.min(0.7, (u - 0.25) * 1.8));
    K[i * 3] = c.r; K[i * 3 + 1] = c.g; K[i * 3 + 2] = c.b;
  }
  yield;
  const at = []; for (let i = 0; i < T.length; i += 3) {
    if (i % 9000 === 8997) yield;
    const a = T[i], b = T[i + 1], d = T[i + 2]; if (low[a] && low[b] && low[d]) continue;
    const x = (P[a * 3] + P[b * 3] + P[d * 3]) / 3, y = (P[a * 3 + 1] + P[b * 3 + 1] + P[d * 3 + 1]) / 3, z = (P[a * 3 + 2] + P[b * 3 + 2] + P[d * 3 + 2]) / 3, r = blade(x, y, z);
    if (Math.abs(x) < 3 && !(r > 0.9) && Math.abs(z - zb - 0.4 * n1(x * 2, y * 2, 0)) < 0.24) continue; // where it broke
    if (r > 1.1) { if (r > rotor[2] * (0.28 + 0.8 * Math.abs(Math.sin(Math.atan2(z - rotor[1], x) + f)))) continue; } // (blades snapped off, each at its own length)
    else if (n1(x * 1.6, y * 1.3, z * 1.2) > 0.6) continue; // burnt through
    at.push(a, b, d);
  }
  yield;
  const n = at.length, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), col = new Float32Array(n * 6);
  // (shaded across the joins, as the skin it was, but for the edges its own shape has)
  const M = new Float32Array(N * 3); for (let i = 0; i < n; i += 3) {
    const a = at[i] * 3, b = at[i + 1] * 3, d = at[i + 2] * 3, ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[d] - Q[a], vy = Q[d + 1] - Q[a + 1], vz = Q[d + 2] - Q[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const v of [a, b, d]) { M[v] += x; M[v + 1] += y; M[v + 2] += z; }
  }
  for (let v = 0; v < N * 3; v += 3) { const l = Math.hypot(M[v], M[v + 1], M[v + 2]); if (l > 1e-9) { M[v] /= l; M[v + 1] /= l; M[v + 2] /= l; } else M[v + 1] = 1; }
  yield;
  const put = (o, v, s, k) => { for (let q = 0; q < 3; q++) { pos[o + q] = Q[v + q]; nor[o + q] = M[v + q] * k; col[o + q] = K[v + q] * s; } };
  for (let i = 0; i < n; i += 3) {
    const a = at[i] * 3, b = at[i + 1] * 3, d = at[i + 2] * 3, o = i * 3, w = (n + i) * 3; put(o, a, 1, 1); put(o + 3, b, 1, 1); put(o + 6, d, 1, 1);
    put(w, a, 0.55, -1); put(w + 3, d, 0.55, -1); put(w + 6, b, 0.55, -1); // (the inside, seen through the holes)
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('lay', new THREE.BufferAttribute(new Float32Array(n * 2).fill(LAY.chipped + 1), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  g.userData.shift = (z) => (z > zb ? side * (z - zb) * 0.11 : 0); return g;
}

let scorchMat = null;
function scorch(r, n = 1) { // the ground burnt black under it
  if (!scorchMat) {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { const u = (i % S) / S * 2 - 1, v = (i / S | 0) / S * 2 - 1, a = Math.atan2(v, u), l = Math.hypot(u, v) * (1 + 0.1 * Math.sin(a * 5 + 1) + 0.07 * Math.sin(a * 11) + 0.05 * Math.sin(a * 23 + 2)); im.data.set([17, 15, 14, 215 * Math.max(0, Math.min(1, (0.88 - l) * 2.1))], i * 4); }
    x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scorchMat = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  }
  return new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2, n, n).rotateX(-Math.PI / 2), scorchMat);
}

// One that is never seen, so that its shader is made with all the others and not at the first blast (warm.js)
export function ready(scene) { const s = scorch(1); s.receiveShadow = true; s.visible = false; scene.add(s); const q = new THREE.PlaneGeometry(0.1, 0.1); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)); const e = new THREE.Mesh(q, ember()); e.visible = false; scene.add(e); }

// What a thermal sight shows of it: the hull white-hot, darker where the metal is thin and turned away.
const ember = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
export function glow(h) {
  const m = h.left.mesh, A = m.geometry.attributes, n = A.position.count, C = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', A.position);
  for (let i = 0; i < n; i++) { const q = 0.55 + 0.3 * Math.abs(A.normal.getY(i)) + A.color.getX(i) * 0.9; C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = Math.min(1, q); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.boundingSphere = m.geometry.boundingSphere; const o = new THREE.Mesh(g, ember()); o.position.copy(m.position); o.rotation.copy(m.rotation); return o;
}

// The burnt ground round each: no more of it where a crater has been dug since (nothing lies stretched over a hole)
const marks = new Set();
function open(q) {
  const { W, s, uv, was, cs, sn } = q, B = s.geometry.attributes.position, T = s.geometry.attributes.uv; q.seen = W.craters.count + W.scars.count;
  for (let i = 0; i < B.count; i++) { const u = B.getX(i), v = B.getZ(i), hole = W.cratered(q.x + u * cs + v * sn, q.z - u * sn + v * cs); if (!was) q.dug[i] = hole ? 1 : 0; const off = was && hole && !was[i]; T.setXY(i, off ? 0 : uv[i * 2], off ? 0 : uv[i * 2 + 1]); } // (the corner of the picture: clear)
  if (!was) q.was = q.dug; T.needsUpdate = true;
}

// Lays it there. boxes: [x, z, width, , depth] in its own space, where it may be solid (as tall as what is left there).
function lay(W, g, { x, y, z, yaw, boxes, flat = false }) {
  if (!flat && W.cratered(x, z)) { let t = 0; for (const [a, b] of [[-0.9, -1.4], [0.9, -1.4], [-0.9, 1.4], [0.9, 1.4]]) t += W.physics.groundAt(x + a, z + b, y + 0.6, 0.05) / 4; y = Math.min(y, t); } // (down in the hole it made)
  const m = new THREE.Mesh(g, vertexMat), A = g.attributes.position, n = A.count / 2, R = g.boundingSphere.radius, s = scorch(R * 0.95, 14), shape = { geo: new THREE.BufferGeometry(), m: null }, cols = [], cs = Math.cos(yaw), sn = Math.sin(yaw);
  const h = (u, v) => W.physics.groundAt(x + u * cs + v * sn, z - u * sn + v * cs, y + 1.2, 0.05), lie = (a, b) => Math.max(-0.35, Math.min(0.35, Math.atan2(a, b)));
  const pitch = flat ? 0 : lie(h(0, -2.2) - h(0, 2.2), 4.4), roll = flat ? 0 : lie(h(1.3, 0) - h(-1.3, 0), 2.6); // (on a slope it lies as the slope does)
  for (const o of [m, s]) { o.rotation.order = 'YXZ'; o.position.set(x, y + (o === s ? 0.065 : 0.02), z); o.rotation.set(o === s ? 0 : pitch, yaw, o === s ? 0 : roll); W.scene.add(o); W.cull(o, x, z, R); }
  m.castShadow = m.receiveShadow = s.receiveShadow = true;   if (!flat) { const B = s.geometry.attributes.position; for (let i = 0; i < B.count; i++) { const u = B.getX(i), v = B.getZ(i); B.setY(i, Math.max(h(u, v), W.heightAt(x + u * cs + v * sn, z - u * sn + v * cs)) - y); } s.geometry.computeVertexNormals(); s.geometry.computeBoundingSphere(); } // (the ground it burnt is not always level)
  const burnt = { W, s, uv: s.geometry.attributes.uv.array.slice(), dug: new Uint8Array(s.geometry.attributes.position.count), was: flat ? new Uint8Array(s.geometry.attributes.position.count) : null, cs, sn, x, z, seen: -1 }; marks.add(burnt); open(burnt); // (was: craters that it already lies down into)
  for (const [bx, bz, w, , d] of boxes) {
    if (w < 0.55) continue; const cx = bx + g.userData.shift(bz), Y = []; for (let i = 0; i < n; i++) if (Math.abs(A.getX(i) - cx) < w / 2 && Math.abs(A.getZ(i) - bz) < d / 2) Y.push(A.getY(i));
    if (Y.length < 6) continue; Y.sort((a, b) => a - b); if (Y[Y.length * 0.1 | 0] > 1.7) continue; const top = Math.min(2.6, Y[Y.length * 0.85 | 0]); if (top < 0.35) continue;
    // a round post every so often along it, for whichever way it is turned; a box when it stands square
    const X = x + cx * cs + bz * sn, Z = z - cx * sn + bz * cs, square = Math.abs(Math.sin(yaw * 2)) < 0.02, odd = Math.abs(sn) > 0.7, c = { kind: 'static', surf: 'metal', keep: true, shape, minY: y - 0.3, maxY: y + top };
    if (square) cols.push({ ...c, type: 'box', minX: X - (odd ? d : w) / 2, maxX: X + (odd ? d : w) / 2, minZ: Z - (odd ? w : d) / 2, maxZ: Z + (odd ? w : d) / 2 });
    else { const r = w / 2, k = Math.max(1, Math.round(d / w * 1.4)); for (let i = 0; i < k; i++) { const e = k > 1 ? (i / (k - 1) - 0.5) * (d - w) : 0; cols.push({ ...c, type: 'cyl', x: X + e * sn, z: Z + e * cs, r }); } }
  }
  // for rounds and eyes it is no bigger than it looks
  shape.geo.setAttribute('position', new THREE.BufferAttribute(A.array.slice(0, n * 3), 3)); shape.geo.userData.heap = true; m.updateMatrixWorld(true); shape.m = m.matrixWorld.clone();
  const hi = y + g.boundingBox.max.y; for (const c of cols) { W.physics.add(c); c.reach = { minX: c.minX - 0.3, maxX: c.maxX + 0.3, minY: y - 0.2, maxY: hi + 0.2, minZ: c.minZ - 0.3, maxZ: c.maxZ + 0.3 }; }
  return { mesh: m, cols, remove() { marks.delete(burnt); for (const c of cols) if (c.alive) W.physics.remove(c); for (const o of [m, s]) { const i = W.culled.findIndex((e) => e.obj === o); if (i >= 0) W.culled.splice(i, 1); o.removeFromParent(); o.geometry.dispose(); } W.stirred++; } };
}

// Leaves it behind: at once, or (now = false) worked out over the next few frames, while the fireball hides the place.
const jobs = []; export const hot = new Set(); // hot: those that have just burnt, for a thermal sight (heat.js)
export function leave(W, shape, o, now = true) {
  const it = burn(shape, o.drop, o.seed || 1, o.rotor), h = { it, W, o, left: null, off: false, remove() { this.off = true; hot.delete(this); if (this.left) this.left.remove(); this.left = null; } };
  if (now) { let r; do r = it.next(); while (!r.done); h.left = lay(W, r.value, o); } else jobs.push(h); return h;
}
export function tend(time) { // (3 ms a frame, or one piece of the work if that takes longer)
  for (const q of marks) if (q.seen !== q.W.craters.count + q.W.scars.count) open(q);
  const t = performance.now(); while (jobs.length) {
    const h = jobs[0]; if (h.off) { jobs.shift(); continue; } const r = h.it.next(); if (r.done) { jobs.shift(); h.left = lay(h.W, r.value, h.o); h.at = time; hot.add(h); }
    if (performance.now() - t > 3) return;
  }
}
