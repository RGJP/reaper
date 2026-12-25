// A vehicle is ten things that can move against each other: hull, fittings, wheels, gun, doors. While none of them does it is
// drawn as one, made of the same simpler shapes the ten would be drawn with from there (lod.js), so that it looks the same
// either way. Near enough to need the full shapes, driven, or with somebody at its gun, it is its parts again.
import * as THREE from 'three';
import { HULL, OFF, focal, lodded } from './lod.js';
import { detail } from './perf.js';
import { vertexMat } from './merge.js';

const made = new Map(), FAR = 60, _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _n = new THREE.Matrix3(); // FAR: metres from where the turn of a wheel cannot be seen
let busy = -1; // (a part of one of them to a frame, so that it is never felt)

// one part, as it stands in the whole: at each step the triangles it has for it, and only the corners those use
function piece({ mesh, fine }, inv) {
  mesh.updateWorldMatrix(true, false); _m.multiplyMatrices(inv, mesh.matrixWorld); _n.getNormalMatrix(_m); const G = mesh.geometry, A = G.attributes, I = G.index.array, lods = G.userData.lods || [{ start: 0, count: G.index.count, err: 0 }];
  const at = new Int32Array(A.position.count).fill(-1), used = []; let n = 0;
  const lists = HULL.map((err, q) => {
    if (fine && q === HULL.length - 1) return new Uint32Array(0); let u = lods[0]; for (const l of lods) if (l.err <= err) u = l; const out = new Uint32Array(u.count);
    for (let i = 0; i < u.count; i++) { const k = I[u.start + i]; if (at[k] < 0) { at[k] = n++; used.push(k); } out[i] = at[k]; } return out;
  });
  const p = A.position.array, c = A.color.array, w = A.normal.array, l = A.lay.array, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), L = new Float32Array(n), e = _m.elements, r = _n.elements;
  for (let j = 0; j < n; j++) {
    const k = used[j] * 3, o = j * 3, x = p[k], y = p[k + 1], z = p[k + 2], a = w[k], b = w[k + 1], d = w[k + 2];
    P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    const nx = r[0] * a + r[3] * b + r[6] * d, ny = r[1] * a + r[4] * b + r[7] * d, nz = r[2] * a + r[5] * b + r[8] * d, s = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); N[o] = nx * s; N[o + 1] = ny * s; N[o + 2] = nz * s;
    C[o] = c[k]; C[o + 1] = c[k + 1]; C[o + 2] = c[k + 2]; L[j] = l[used[j]];
  }
  return { n, lists, P, N, C, L };
}
function join(L) {
  const n = L.reduce((s, q) => s + q.n, 0), g = new THREE.BufferGeometry(), set = (k, m, size) => { const a = new Float32Array(n * size); let at = 0; for (const q of L) { a.set(q[m], at); at += q[m].length; } g.setAttribute(k, new THREE.BufferAttribute(a, size)); };
  set('position', 'P', 3); set('normal', 'N', 3); set('color', 'C', 3); set('lay', 'L', 1);
  const all = new Uint32Array(L.reduce((s, q) => s + q.lists.reduce((v, l) => v + l.length, 0), 0)); let at = 0;
  g.userData.lods = HULL.map((err, q) => { const start = at; let base = 0; for (const e of L) { const l = e.lists[q]; for (let i = 0; i < l.length; i++) all[at + i] = l[i] + base; at += l.length; base += e.n; } return { start, count: at - start, err }; });
  g.setIndex(new THREE.BufferAttribute(all, 1)); g.setDrawRange(0, g.userData.lods[0].count); g.computeBoundingSphere(); return g;
}
export class Whole {
  // key: those of one key are alike to the last bolt
  constructor(key, mesh) {
    this.key = key; this.body = mesh.body; this.mesh = mesh; this.on = false; this.one = null; this.parts = [];
    mesh.body.traverse((o) => { if (o.isMesh && o.material === vertexMat) o.receiveShadow = true, this.parts.push({ mesh: o, fine: o === mesh.hull.userData.bits }); });
  }
  // still: nothing about it moves but, perhaps, its wheels; round: they have been turned
  look(g, pos, still, round) {
    const d = pos.distanceTo(g.camera.position), near = Math.max(0.5, d - 3.4), zoom = g.player.ads || g.scope.active ? 8 : 1;
    if (!still || (round && d < FAR) || HULL[0] * focal(g.camera) * zoom / near > OFF * detail.slop) { this.off(); return; } if (this.on) return;
    const geo = made.get(this.key); if (!geo || Array.isArray(geo)) { if (busy !== g.time) { busy = g.time; this.make(geo); } return; }
    if (!this.one) { this.one = lodded(new THREE.Mesh(geo, vertexMat), 0.03); this.one.castShadow = this.one.receiveShadow = true; }
    this.one.material = this.mesh.hull.material; this.body.add(this.one); this.on = true; for (const p of this.parts) if (!p.fine) p.mesh.visible = false;
  }
  // the next part of it, with its wheels straight, whichever way they happen to be turned; and at last all of them together
  make(done) {
    const G = this.parts; if (!done) { if (!G.some((p) => p.mesh.geometry.userData.asked && !p.mesh.geometry.userData.lods)) made.set(this.key, []); return; }
    if (done.length === G.length) { made.set(this.key, join(done)); return; }
    const W = [...this.mesh.wheels, this.mesh.cab.steering], was = W.map((w) => w.rotation.clone()); this.mesh.wheels.forEach((w) => w.rotation.set(0, 0, 0)); this.mesh.cab.steering.rotation.z = 0;
    this.body.updateWorldMatrix(true, false); done.push(piece(G[done.length], _i.copy(this.body.matrixWorld).invert())); W.forEach((w, i) => w.rotation.copy(was[i]));
  }
  off() { if (!this.on) return; this.on = false; this.one.removeFromParent(); for (const p of this.parts) if (!p.fine) p.mesh.visible = true; }
}
