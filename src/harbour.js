// The lie of Saltreach Harbour: where its shore, its dredged canal, its quay and the deep water the boats hang in are. Only
// numbers, for the ground (world.js), the port that stands on it (port.js) and what lies under the water (berth.js).
// In the port's own metres: x out to sea (east), z along the shore (south), from the middle of the yard.
import { clamp, lerp, smoothstep } from './util.js';

export const HARBOUR = 'Saltreach Harbour';
export const AT = { x: 470, z: 10 }; // (on a corner of the ground's own squares, so that its walls stand exactly on the steps)
export const DECK = 2.5; // the yard and the quay, above nothing: the sea stands at 1
export const SHORE = 22.5, QUAY = [35, 60], CUT = -10.5, BED = -62; // the canal's near wall, the quay beyond it, the channel's bottom, the berth's
export const DOCK = 40; // the boat shed over the canal, and the tunnel's mouth in it, stand here along the shore

// The divers' tunnel: out under the quay, down a shaft, and out to sea. Insides: [x0, x1, y0, y1, z0, z1].
export const TUNNEL = {
  one: [35, 66, -9, -4.8, 37, 43], shaft: [66, 76, -33, -3.6, 35, 45], two: [76, 94, -33, -28.6, 37, 43],
};
// How far the berth reaches, and the two boats in it: the middle of each, heading along the shore.
export const BASIN = { x0: 93, x1: 252, z0: -84, z1: 82, top: -22 };
export const BOATS = [{ x: 172, z: -8 }, { x: 208, z: 15 }], KEEL = { y: -46.25, r: 4.2, half: 37, fall: 9.95 }; // hanging in the water well clear of the bottom, and how far down it is when they are sunk

const inside = ([x0, x1, y0, y1, z0, z1], x, y, z, m) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m && y > y0 - m && y < y1 + m;
// in the tunnel, and in the berth (world coordinates)
export function inTunnel(p, m = 0.4) { const x = p.x - AT.x, z = p.z - AT.z; if (x < 34 || x > 96 || z < 33 || z > 47) return false; for (const k in TUNNEL) if (inside(TUNNEL[k], x, p.y + 0.3, z, m)) return true; return false; }
export function inBerth(p) { const x = p.x - AT.x, z = p.z - AT.z; return x > BASIN.x0 && x < BASIN.x1 && z > BASIN.z0 && z < BASIN.z1 && p.y < BASIN.top + 0.5; }
// what the harbour stands or lies on, where no weed grows and no fish swim through walls
export function builtOver(wx, wz) {
  const x = wx - AT.x, z = wz - AT.z; if (x < 15 || x > BASIN.x1 || z < BASIN.z0 || z > BASIN.z1) return false;
  if (x < 64 && Math.abs(z) < 72) return true;
  for (const k in TUNNEL) { const t = TUNNEL[k]; if (x > t[0] - 3 && x < t[1] + 3 && z > t[4] - 3 && z < t[5] + 3) return true; }
  return BOATS.some((b) => Math.abs(x - b.x) < KEEL.r + 3 && Math.abs(z - b.z) < KEEL.half + 3);
}

// where the ground steps down behind upright walls (port.js): along the canal, and round the quay
export function walled(wx, wz) { const x = wx - AT.x, z = Math.abs(wz - AT.z); return x > SHORE - 4 && x < QUAY[1] + 1 && z < (x < QUAY[0] - 1 ? 72.5 : 66); }

// How far inland, for the shore: straight along the front, bending into the beaches either side. d: what it would be.
export function shoreline(wx, wz, d) {
  const x = wx - AT.x, z = Math.abs(wz - AT.z); if (x < -90 || z > 116) return d;
  return lerp(d, x < -40 ? Math.max(d, SHORE + 40) : SHORE - x, 1 - smoothstep(80, 114, z));
}
// How much of the yard's level ground there is here: none of it out in the water.
export function yard(wx, wz) { const x = wx - AT.x; return x < SHORE - 1 ? 1 : 0; }

// The bottom: h is what lies there without, roll(y) the hills of the sea bed about the height y. The canal along the quay is
// dredged. Beyond it nothing is: a canyon in the sea bed comes in from the open sea, winding, widens into the bowl the boats
// hang in, and climbs from there to the shallows on every side. A gully off it runs up to the quay, where the tunnel comes out.
export function dredge(wx, wz, h, roll) {
  const x = wx - AT.x, dz = wz - AT.z, z = Math.abs(dz); if (x < SHORE - 1 || z > 330) return h;
  if (x > QUAY[0] + 1 && x < QUAY[1] - 1 && z <= 60.5 && Math.abs(dz - DOCK) > 9) return DECK; // the quay is filled ground between its walls
  const bend = 13 * Math.sin(x * 0.021 + dz * 0.013) + 8 * Math.sin(dz * 0.043 - x * 0.017 + 1.3) + 4 * Math.sin(x * 0.071 + dz * 0.059), sea = smoothstep(61, 90, x); // (no edge of it runs straight)
  const canal = lerp(z <= 70 ? 1 : 1 - smoothstep(70, 92, z), (1 - smoothstep(35, 125, z + bend)) * (1 - smoothstep(75, 140, x)), sea);
  let y = canal > 0 ? lerp(h, Math.min(h, CUT), canal) : h; if (x <= 60) return y;
  // the bowl: flat enough under both boats for them to come to rest on
  const u = (x - 190) / 62, v = (dz - 4) / 66, r = Math.hypot(u, v), out = Math.max(0, r - 1) * 64, bowl = (1 - smoothstep(0, 96, out + bend * smoothstep(0, 30, out))) * smoothstep(60, 118, x);
  // the canyon, on out to sea
  const mid = lerp(4, 82, smoothstep(200, 470, x)) + 16 * Math.sin((x - 200) * 0.021), off = Math.abs(dz - mid) + bend - lerp(24, 46, smoothstep(220, 460, x)), way = (1 - smoothstep(0, 92, off)) * smoothstep(170, 250, x);
  const deep = 1 - (1 - bowl) * (1 - way);
  if (deep > 0) {
    let by = 40; for (const b of BOATS) by = Math.min(by, Math.max(Math.abs(x - b.x) - 5, Math.abs(dz - b.z) - KEEL.half));
    const n = roll(BED) * smoothstep(1, 14, by); y = lerp(y, BED + clamp(n * 0.42, -2.2, 2.6), deep) + n * 1.6 * deep * (1 - deep); // (rougher on the slopes)
  }
  // the gully: always below the tunnel's floor where that runs
  const g = Math.abs(dz - DOCK) - 9, gully = (g <= 0 ? 1 : 1 - smoothstep(0, 46, g + bend * smoothstep(0, 24, g))) * smoothstep(61, 66.5, x) * (1 - smoothstep(104, 165, x));
  return gully > 0 ? lerp(y, Math.min(y, -37.5), gully) : y;
}
