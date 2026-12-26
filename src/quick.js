// The island is built out of tens of thousands of small shapes, made, moved into place and melted together while the
// game loads. three.js does each of those steps in the most general way there is; here are the same steps, giving the
// same numbers, for the plain case that nearly all of them are (three floats to a corner).
import * as THREE from 'three';

const B = THREE.BufferAttribute.prototype, plain = (a) => a.itemSize === 3 && !a.normalized && a.array instanceof Float32Array && !a.isInterleavedBufferAttribute;
const moveAll = B.applyMatrix4, turnAll = B.applyNormalMatrix;
B.applyMatrix4 = function (m) {
  if (!plain(this)) return moveAll.call(this, m);
  const A = this.array, e = m.elements;
  for (let i = 0, n = this.count * 3; i < n; i += 3) {
    const x = A[i], y = A[i + 1], z = A[i + 2], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    A[i] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; A[i + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; A[i + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
  }
  return this;
};
B.applyNormalMatrix = function (m) {
  if (!plain(this)) return turnAll.call(this, m);
  const A = this.array, e = m.elements;
  for (let i = 0, n = this.count * 3; i < n; i += 3) {
    const x = A[i], y = A[i + 1], z = A[i + 2], a = e[0] * x + e[3] * y + e[6] * z, b = e[1] * x + e[4] * y + e[7] * z, c = e[2] * x + e[5] * y + e[8] * z, k = 1 / (Math.sqrt(a * a + b * b + c * c) || 1);
    A[i] = a * k; A[i + 1] = b * k; A[i + 2] = c * k;
  }
  return this;
};
const boundAll = THREE.Box3.prototype.setFromBufferAttribute;
THREE.Box3.prototype.setFromBufferAttribute = function (a) {
  if (!plain(a)) return boundAll.call(this, a);
  const A = a.array; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0, n = a.count * 3; i < n; i += 3) { const x = A[i], y = A[i + 1], z = A[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  this.min.set(x0, y0, z0); this.max.set(x1, y1, z1); return this;
};
// A copy of a box or a capsule began by making another box or capsule, of the usual size, only to write over it.
const G = THREE.BufferGeometry.prototype, copyAny = G.clone;
G.clone = function () { return this.isInstancedBufferGeometry ? copyAny.call(this) : new THREE.BufferGeometry().copy(this); };

// A plain box: the unit one, stretched.
const unit = new THREE.BoxGeometry(1, 1, 1), P = unit.attributes.position.array, N = unit.attributes.normal.array, U = unit.attributes.uv.array, I = unit.index.array;
export const boxGeo = (w, h, d) => THREE.lately('BufferGeometry', () => box(w, h, d));
function box(w, h, d) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(P.length); for (let i = 0; i < p.length; i += 3) { p[i] = P[i] * w; p[i + 1] = P[i + 1] * h; p[i + 2] = P[i + 2] * d; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N.slice(), 3)); g.setAttribute('uv', new THREE.BufferAttribute(U.slice(), 2)); g.setIndex(new THREE.BufferAttribute(I.slice(), 1));
  for (const q of unit.groups) g.addGroup(q.start, q.count, q.materialIndex); return g;
}
