// The lie of Hollow Point: a walled compound on the desert cape in the south-east, and the bunker cut into the rock under the eastern
// half of its yard. Only numbers, for the ground (world.js), what is built there (bunker.js), and who may walk where (nav.js, soldier.js).
// The ground is cut away down to the bunker's floor, and the yard over it is a concrete roof, thick enough to park on.
// In the compound's own metres: x east (out to sea), z south, from the middle of the yard.
import { smoothstep } from './util.js';
import { moved } from './layout.js';

export const HOLLOW = 'Hollow Point';
export const AT = moved(590, 470); // (on a corner of the ground's own squares, 2.5 m each, so that its walls stand exactly on the steps)
export const HALF_YARD = 46;
export const TOP = 12, DROP = 10, FLOOR = -9.85, CEIL = -5.95; // the yard; how deep it is dug; the bunker's floor and ceiling, from the yard: two storeys down, six metres of rock and concrete over it
export const MID = -4.9, LOBBY = { x0: 7.6, x1: 12.6, z0: 30.25, z1: 42.25, top: -0.8 }; // the landing halfway down the stairs
export const PIT = { x0: 5, x1: 45, z: 42.5 }; // what is dug out (the roof reaches one square further on every side)
export const RAMP = { x0: -30, x1: 5, z: 5 }; // the way down from the gate
export const SEAWAY = { z: 27.5, z1: 5, x0: 45, wall: 85 }; // the back way out, through the cliff to the beach
export const LINK = { x: AT.x + RAMP.x0 - 3, z: AT.z }; // the head of the ramp, where the yard and the bunker meet

// How high the ground is there (h: what it would be)
export function dig(wx, wz, h) {
  const x = wx - AT.x, z = wz - AT.z, az = Math.abs(z), low = TOP - DROP;
  if (x >= PIT.x0 && x <= PIT.x1 && az <= PIT.z) return low;
  if (x > RAMP.x0 && x < PIT.x0 && az <= RAMP.z) return TOP - DROP * (x - RAMP.x0) / (RAMP.x1 - RAMP.x0);
  if (x > SEAWAY.x0 && x < 130 && Math.abs(z - SEAWAY.z) <= SEAWAY.z1) return Math.min(h, low - 0.2 * smoothstep(62, 84, x));
  return h;
}
// A crater blown in that roof: how high its floor is there (set by world.js; far down where there is none). Who is in it is out in the open, not in the bunker.
export const bowl = { at: () => -1e9 };
const inBowl = (wx, y, wz) => { const b = bowl.at(wx, wz); return b > -1e8 && y > b - 0.9; };
// up on the roof (not on the ramp or in the cutting, which reach in under the edge of it)
export const onRoof = (wx, y, wz) => { const x = wx - AT.x, z = wz - AT.z; return x > PIT.x0 - 2.5 && x < PIT.x1 + 2.5 && Math.abs(z) < PIT.z + 2.5 && (y > TOP - 0.9 || inBowl(wx, y, wz)); };
// in the bunker itself, not above it
export const below = (wx, y, wz) => { const x = wx - AT.x; return y < TOP - 0.9 && x > PIT.x0 && x < PIT.x1 + 0.6 && Math.abs(wz - AT.z) < PIT.z && !inBowl(wx, y, wz); };
// down there or on the last of the ramp, which runs in under the edge of the roof: the way from there is not the one over his head
export const under = (wx, y, wz) => { const x = wx - AT.x; return below(wx, y, wz) || (y < TOP - 2.2 && x > PIT.x0 - 4.5 && x < PIT.x0 + 1 && Math.abs(wz - AT.z) < RAMP.z); };
// one on the roof, the other under it: ten metres of concrete between them
export const parted = (a, b) => (onRoof(a.x, a.y, a.z) && under(b.x, b.y, b.z)) || (onRoof(b.x, b.y, b.z) && under(a.x, a.y, a.z));
// what its garrison holds: the bunker, and the cutting outside its back door
export const inDen = (wx, y, wz) => { const x = wx - AT.x, z = wz - AT.z; return y < TOP - 2.2 && x > PIT.x0 && Math.abs(z) < PIT.z && (x < PIT.x1 + 0.6 || (x < 66 && Math.abs(z - SEAWAY.z) < SEAWAY.z1)) && !inBowl(wx, y, wz); };
// What is built or dug there, where nothing grows
export const built = (wx, wz, m = 0) => { const x = wx - AT.x, z = wz - AT.z; return Math.max(Math.abs(x), Math.abs(z)) < HALF_YARD + 3 + m || (x > 40 && x < 90 + m && Math.abs(z - SEAWAY.z) < 9 + m); };

// Can any of the bunker's inside be seen from here? In through the doors at the foot of the ramp or on the sea side, down the stairs or the
// shaft, or from within. (What cannot be seen is not drawn: World.update)
export function opensTo(p) {
  const x = p.x - AT.x, z = p.z - AT.z, h = p.y - TOP; if (h < 0.4 && x > RAMP.x0 && x < SEAWAY.wall + 3 && Math.abs(z) < PIT.z + 1) return true; // (in it, or down in one of the cuttings: always, or it blinks as he crosses the doorstep)
  // (over the edge of the cutting and down to the door at the end of it: t, how much of the way from there up to him is still under the yard's level)
  const t = -CEIL / (Math.max(h, 0) + -CEIL), down = (d, across, long) => d > -1 && d < 170 && d * t < long && Math.abs(across) < (9 - 3 * t) / t;
  return down(3.5 - x, z, RAMP.x1 - RAMP.x0 + 4) || down(x - 46, z - SEAWAY.z, SEAWAY.wall - 45) || (x > 46 && x < 216 && Math.abs(z - SEAWAY.z) < 5 + 0.2 * (x - 46)) || (h < 14 && (Math.hypot(x - 9, z - 34) < 13 || Math.hypot(x - 13, z + 41) < 9));
}
// And from within, is there anything of the open to be seen? Only near the ways in and out.
export function shutIn(p) {
  if (!below(p.x, p.y, p.z)) return false; const x = p.x - AT.x, z = p.z - AT.z;
  return Math.abs(z) > 7.8 && !(z > 23.6 && z < 30.6) && !(x < 25 && z > 28) && !(x < 21 && z < -29);
}
// Boulders on the bare ground round it, for who comes over land: x, z, size
export const STONES = [[-20, -58, 2.1], [-31, -66, 2.4], [-17, -76, 2.2], [-34, -86, 2.6], [-58, -30, 1.7], [-66, -44, 2.3], [-62, 33, 2.0], [-75, 46, 2.5], [18, -60, 1.9], [33, -71, 2.3], [-6, 60, 2.0], [-24, 70, 2.4], [16, 66, 1.8], [72, 12, 1.6], [80, 44, 1.8], [64, -14, 1.7]];