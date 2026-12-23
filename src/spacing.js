// Vehicles seen from above, as boxes on the ground: do two of them touch?
// A box: { x, z, yaw, l, w }, l and w being half its length and half its width.
export function touching(a, b, m = 0) {
  const dx = b.x - a.x, dz = b.z - a.z, R = a.l + a.w + b.l + b.w + m;
  if (dx > R || dx < -R || dz > R || dz < -R) return false;
  const s1 = Math.sin(a.yaw), c1 = Math.cos(a.yaw), s2 = Math.sin(b.yaw), c2 = Math.cos(b.yaw);
  const c = Math.abs(s1 * s2 + c1 * c2), s = Math.abs(s1 * c2 - c1 * s2); // between the one's length and the other's
  return Math.abs(dx * s1 + dz * c1) < a.l + b.l * c + b.w * s + m && Math.abs(dx * c1 - dz * s1) < a.w + b.l * s + b.w * c + m
    && Math.abs(dx * s2 + dz * c2) < b.l + a.l * c + a.w * s + m && Math.abs(dx * c2 - dz * s2) < b.w + a.l * s + a.w * c + m;
}
