// The walls within an arm's length of a man, so that neither his gun nor his hands go into them (character.js). A list, kept from frame to
// frame, of the solid boxes round him at the height of his chest; and a ray, for all that is not a box.
import * as THREE from 'three';
import { slim } from './physics.js';
const REACH = 0.95, _a = new THREE.Vector3(), _d = new THREE.Vector3();
export function nearWalls(a) {
  const P = a.game.physics, p = a.pos, L = a._walls || (a._walls = { n: 0, at: [], into(from, to) { const l = _d.copy(to).sub(from).length(); if (l < 0.05) return 0; const h = P.raycast(_a.copy(from), _d.divideScalar(l), l, slim, false); return h ? l - h.t : 0; } });
  L.n = 0; L.x = p.x; L.z = p.z; const low = p.y + (a.crouch ? 0.85 : 1.25), high = p.y + (a.crouch ? 1.0 : 1.4);
  for (const c of P.query(p.x - REACH, p.z - REACH, p.x + REACH, p.z + REACH)) {
    if (!c.alive || c.type !== 'box' || c.shape || c.rail || c.banister || c.kind === 'vehicle' || c.maxY < low || c.minY > high) continue;
    if (p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ) continue; // (somehow in it)
    if (c.minX > p.x + REACH || c.maxX < p.x - REACH || c.minZ > p.z + REACH || c.maxZ < p.z - REACH) continue;
    L.at[L.n++] = c; if (L.n > 7) break;
  }
  return L;
}
// A point in the world, brought back out of whatever wall it is in, `m` clear of it, on the side the man stands. True if it was moved.
export function outOf(L, v, m) {
  let moved = false;
  for (let i = 0; i < L.n; i++) {
    const c = L.at[i]; if (v.x <= c.minX - m || v.x >= c.maxX + m || v.z <= c.minZ - m || v.z >= c.maxZ + m || v.y > c.maxY || v.y < c.minY) continue;
    const dx = L.x < c.minX ? c.minX - m - v.x : L.x > c.maxX ? c.maxX + m - v.x : 0, dz = L.z < c.minZ ? c.minZ - m - v.z : L.z > c.maxZ ? c.maxZ + m - v.z : 0;
    if (dx && (!dz || Math.abs(dx) < Math.abs(dz))) v.x += dx; else v.z += dz; // (past a corner: whichever way is shorter)
    moved = true;
  }
  return moved;
}