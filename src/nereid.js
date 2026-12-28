// The lie of Nereid Station: a small landing stage off the west coast, and what it hides thirty metres under it. A hatch in a raft of
// concrete on the sea bed, a flooded shaft, a lock that is pumped dry, and then six floors cut down into the rock round one open well.
// Only numbers, for the sea bed (world.js), what is built there (lab.js), the water in it, and who may walk where.
// In the station's own metres: x east, z south, from the middle of the well; y from the top of the raft.
import { clamp, smoothstep } from './util.js';
import { moved } from './layout.js';

export const NEREID = 'Nereid Station';
export const AT = moved(-655, 90); // (on a corner of the ground's own squares, 2.5 m each)
export const BED = -29; // the raft on the sea bed, thirty metres down
export const PIT = 22.5, RAFT = 25; // what is dug out, and the raft that closes it, half their width
export const RISE = 5, CLEAR = 4.2; // from floor to floor, and from floor to ceiling
export const FLOORS = [0, 1, 2, 3, 4, 5].map((i) => -14 - i * RISE); // arrivals, control, the ward, containment, the cold store, the pumps
export const FOOT = FLOORS[5] - 0.35; // how deep it is dug
export const HALL = 21, CORE = 9.5, WELL = 6; // half the width of the station, of the gallery's outer wall, of the open well
export const STAIR = 1.8; // how wide a flight is; at each corner of the well a landing as wide
// The way in: the hatch and the shaft under it, the crawlway at its foot, the lock. x0, x1, y0, y1, z0, z1
export const SHAFT = [-1.3, 1.3, FLOORS[0], 0.4, 17.4, 20];
export const LOCK = [-3.5, 3.5, FLOORS[0], FLOORS[0] + CLEAR, 9.75, 15.2];
export const CRAWL = [-1.3, 1.3, FLOORS[0], FLOORS[0] + 2.5, 15.2, 17.4];
export const STAGE = { x0: -7, x1: 7, z0: 31, z1: 43, y: 1.7 }; // the landing stage, y over the sea's zero

const inside = (b, x, y, z, m = 0) => x > b[0] - m && x < b[1] + m && y > b[2] - m && y < b[3] + m && z > b[4] - m && z < b[5] + m;
const local = (p) => [p.x - AT.x, p.y - BED, p.z - AT.z];
// The sea bed there: a wide bowl down to the raft, and the pit under it
export function dig(wx, wz, h) {
  const x = wx - AT.x, z = wz - AT.z, m = Math.max(Math.abs(x), Math.abs(z)); if (m <= PIT) return BED + FOOT;
  const r = Math.hypot(x, z), k = 1 - smoothstep(34, 96, r); if (k <= 0) return h;
  const low = BED - 0.7 + clamp(h + 16, -2, 2) * 0.35 * smoothstep(30, 60, r); return h + (Math.min(h, low) - h) * k;
}
export const near = (x, z, m = 0) => Math.hypot(x - AT.x, z - AT.z) < 100 + m;
export const built = (wx, wz, m = 0) => { const x = wx - AT.x, z = wz - AT.z; return Math.max(Math.abs(x), Math.abs(z)) < RAFT + 1 + m || (x > STAGE.x0 - 2 - m && x < STAGE.x1 + 2 + m && z > STAGE.z0 - 2 - m && z < STAGE.z1 + 2 + m); };
// in the station itself, on any of its floors (the lock is not part of it)
export const inLock = (p) => { const [x, y, z] = local(p); return inside(LOCK, x, y + 0.3, z, 0.1); };
export const inWay = (p, m = 0.3) => { const [x, y, z] = local(p); return inside(SHAFT, x, y + 0.3, z, m) || inside(CRAWL, x, y + 0.3, z, m); };
export const inStation = (p) => { const [x, y, z] = local(p); return Math.abs(x) < HALL + 0.4 && Math.abs(z) < HALL + 0.4 && y < FLOORS[0] + CLEAR + 0.4 && y > FOOT - 1 && !inside(LOCK, x, y + 0.3, z, 0.1) && !inside(CRAWL, x, y + 0.3, z, 0.1) && !inside(SHAFT, x, y + 0.3, z, 0.1); };
export const below = (x, y, z) => { const u = x - AT.x, v = y - BED, w = z - AT.z; return Math.abs(u) < HALL + 0.4 && Math.abs(w) < HALL + 0.4 && v < FLOORS[0] + CLEAR + 0.4 && v > FOOT - 1; }; // (all of it, the lock as well)
// Can any of it be seen from here? From within, and from the water over the raft (World.update). And from within, nothing else can, but up the shaft
export const opensTo = (p) => { const [x, y, z] = local(p); return Math.abs(x) < RAFT + 10 && Math.abs(z) < RAFT + 10 && y < 20; };
export const shutIn = (p) => below(p.x, p.y, p.z) && !inWay(p);
// 'way' in the shaft and what leads from it, 'lock', 'station'; '' out in the sea
export const zone = (p) => (!near(p.x, p.z) ? '' : inLock(p) ? 'lock' : inWay(p) ? 'way' : inStation(p) ? 'station' : '');
// which floor a height belongs to, 0 at the top
export const floorOf = (y) => clamp(Math.floor((FLOORS[0] + RISE - 0.7 - (y - BED)) / RISE), 0, 5);
export const sameFloor = (a, b) => below(a.x, a.y, a.z) && below(b.x, b.y, b.z) && floorOf(a.y) === floorOf(b.y);
