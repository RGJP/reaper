// Where everything stands. three.js works out the place of each thing anew for every frame, whether or not it has moved, and
// most of what is about never does. Here a thing is worked out again only when it has been moved, turned or sized since the
// last time, or when what it hangs from has been.
import * as THREE from 'three';

let count = 0; // goes up with every place worked out: `_ver` says which one a thing has, `_of` which one of its parent's it was made from
const O = THREE.Object3D.prototype, compose = O.updateMatrix;

O.updateMatrix = function () {
  const p = this.position, q = this.quaternion, s = this.scale, k = this._was;
  if (k !== undefined && this.pivot === null) {
    if (k[0] === p.x && k[1] === p.y && k[2] === p.z && k[3] === q.x && k[4] === q.y && k[5] === q.z && k[6] === q.w && k[7] === s.x && k[8] === s.y && k[9] === s.z) return;
  }
  const w = k || (this._was = new Float64Array(10)); w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = q.x; w[4] = q.y; w[5] = q.z; w[6] = q.w; w[7] = s.x; w[8] = s.y; w[9] = s.z;
  compose.call(this);
};
function place(o, force) {
  const up = o.parent, of = up === null ? 0 : up._ver; if (!force && !o.matrixWorldNeedsUpdate && o._ver !== undefined && o._of === of) return;
  if (o.matrixWorldAutoUpdate === true) { if (up === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(up.matrixWorld, o.matrix); }
  o.matrixWorldNeedsUpdate = false; o._of = of; o._ver = ++count;
}
// What is hidden is passed over, with all that hangs from it, and catches up when it is shown again: far-off loot and men,
// and thousands of props.
O.updateMatrixWorld = function (force) {
  if (!this.visible) return; if (this.matrixAutoUpdate) this.updateMatrix();
  if (this._calm === 1 && !force && !this.matrixWorldNeedsUpdate && this._of === (this.parent === null ? 0 : this.parent._ver)) return;
  place(this, force); const L = this.children; for (let i = 0, n = L.length; i < n; i++) L[i].updateMatrixWorld(force);
  if (this._calm === 0) this._calm = 1;
};
// A man whose turn it is not (campaign.js) has not moved a finger: once his parts have been gone through, they are left alone until he is
// stirred again, or carried off as a whole.
export const stir = (o) => { o._calm = 0; };
// And the bones of a body are only handed over anew when one of them has moved: the newest of their places is newer than it was.
const S = THREE.Skeleton.prototype, hand = S.update;
S.update = function () {
  const B = this.bones; let v = 0; for (let i = 0, n = B.length; i < n; i++) { const b = B[i]; if (!b || b._ver === undefined) { v = -1; break; } if (b._ver > v) v = b._ver; }
  if (v > 0 && v === this._newest && this.boneTexture !== null) return; this._newest = this.boneTexture === null ? 0 : v; hand.call(this); if (this.onHand) this.onHand();
};
O.updateWorldMatrix = function (parents, children, force = false) {
  if (parents === true && this.parent !== null) this.parent.updateWorldMatrix(true, false);
  if (this.matrixAutoUpdate) this.updateMatrix(); place(this, force);
  if (children === true) { const L = this.children; for (let i = 0, n = L.length; i < n; i++) L[i].updateWorldMatrix(false, true, force); }
};
