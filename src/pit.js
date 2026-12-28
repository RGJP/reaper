// The lie of Redwater Copper Mine: an open one on a cape of its own on the south coast, dug down in three steps with a haul road winding
// from the rim to the floor. Only numbers, for the ground (world.js), what is built there (quarry.js) and what is too steep to walk up
// (physics.js, nav.js). In its own metres: x east, z south, from the middle; angles as atan2(z, x): 0 east, a quarter turn on south.
import { clamp, smoothstep } from './util.js';
import { moved } from './layout.js';

export const REDWATER = 'Redwater Copper Mine';
export const AT = moved(270, 655); // (on a corner of the ground's own squares, 2.5 m each)
export const HALF_YARD = 76;
export const TOP = 22, DROP = 6.5; // the rim over the sea; how far down each step goes
export const EDGE = [62, 45, 27], WIDE = 9; // where each step ends, from the middle; how wide the haul road is
export const RAMPS = [[-1.62, -0.8], [0.15, 1.25], [2.25, 3.85]]; // the haul road down from each step to the next: from this angle to that
export const LAND = [[270, 655, 128], [236, 575, 92]]; // the cape: x, z, radius (in the old measures: layout.js)
const TURN = Math.PI * 2;

// (nobody digs a perfect circle)
const ragged = (a) => 1.3 * Math.sin(3 * a + 0.7) + 0.9 * Math.sin(5 * a + 2.1);
export const radius = (k, a) => EDGE[k] + ragged(a);
export const spot = (r, a) => [Math.cos(a) * (r + ragged(a)), Math.sin(a) * (r + ragged(a))]; // (r: as if it were round)
const along = (k, a) => { const [a0, a1] = RAMPS[k]; return ((((a - a0) % TURN) + TURN) % TURN) / (a1 - a0); };
export const onRoad = (k, a, m = 0) => { const [a0, a1] = RAMPS[k], t = along(k, a) * (a1 - a0); return t <= a1 - a0 + m || t >= TURN - m; };

// how far under the rim the ground lies there: 0, or less. A face leans back over FACE metres, so that on the ground's own squares its
// edge runs smoothly round; only where a ladder goes up (LADDERS: which face, on the east side of it or the west) is it cut straight down.
export const FACE = 4.2, LADDERS = [[0, 1], [1, -1], [2, 1]];
const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
export function lie(x, z) {
  const r = Math.hypot(x, z); if (r > 70) return 0; const a = Math.atan2(z, x), R = r - ragged(a);
  for (let k = 0; k < EDGE.length; k++) {
    const e = EDGE[k], up = -DROP * k, down = up - DROP; if (R > e) return up; if (R <= e - WIDE - FACE) continue;
    if (Math.abs(z) < 4 && LADDERS[k][1] * x > 0) return R > e - 1.6 ? up : down;
    const face = lerp(up, down, (e - R) / FACE), [a0, a1] = RAMPS[k], t = along(k, a);
    const road = (p) => { const y = up - DROP * p, o = FACE * p; return R > e - o ? lerp(up, y, (e - R) / (o || 1)) : R > e - WIDE ? y : lerp(y, down, (e - WIDE - R) / (FACE * (1 - p) || 1)); };
    if (t <= 1) return road(clamp((t - 0.08) / 0.84, 0, 1)); const before = (TURN - t * (a1 - a0)) * R; return before < FACE ? lerp(road(0), face, before / FACE) : face;
  }
  return -DROP * 3;
}
// the red pool on the floor the place is named for: x, z, radius
export const SUMP = [-7.6, 0.4, 3.7];
// how far into its water a place is: 0 outside, 1 well in (its edge as quarry.js draws it)
export function inPool(wx, wz) { const dx = wx - AT.x - SUMP[0], dz = wz - AT.z - SUMP[1], r = Math.hypot(dx, dz); if (r > SUMP[2] * 1.3) return 0; const a = Math.atan2(dz, dx); return clamp((0.98 - r / (SUMP[2] * (1 + 0.14 * Math.sin(a * 2 + 1) + 0.08 * Math.sin(a * 3 + 4)))) * 5, 0, 1); }
export const stained = (wx, wz) => 1 - smoothstep(SUMP[2] * 0.9, SUMP[2] * 2.1, Math.hypot(wx - AT.x - SUMP[0], wz - AT.z - SUMP[1]));
export const near = (wx, wz, m = 0) => Math.abs(wx - AT.x) < 72 + m && Math.abs(wz - AT.z) < 72 + m;
export function dig(wx, wz, h) { if (!near(wx, wz)) return h; const d = lie(wx - AT.x, wz - AT.z); return d < 0 ? TOP + d : h; }
export const inPit = (p) => near(p.x, p.z) && Math.hypot(p.x - AT.x, p.z - AT.z) < 64 && p.y < TOP - 2;
// What is built or dug there, where nothing grows
export const built = (wx, wz, m = 0) => Math.max(Math.abs(wx - AT.x), Math.abs(wz - AT.z)) < HALF_YARD + 3 + m;

// The cliffs of the cape, from the flat ground round the wire down to the sea: how much of that height there is at a place, 1 to 0. Worn rock: ledges
// that come and go, gullies, a rounded brow, never steeper than there is room for. (c: metres inland from the water; n: smooth noise)
export function crag(wx, wz, c, n) {
  const x = wx - AT.x, z = wz - AT.z, s = Math.hypot(Math.max(Math.abs(x) - 74, 0), Math.max(Math.abs(z) - 74, 0)) - 6; if (s <= 0 || c > 34) return 1;
  const run = clamp(s + c, 14, 22 + 7 * n(wx * 0.03 + 1.7, wz * 0.03)); let u = clamp((c - 2) / (run - 2), 0, 1);
  u = clamp(u + 4 * u * (1 - u) * (0.2 * n(wx * 0.075, wz * 0.075 + 9) + 0.08 * n(wx * 0.17 + 4, wz * 0.17)), 0, 1);
  return u - lerp(0.35, 0.95, 0.5 + n(wx * 0.022 + 5, wz * 0.022)) * Math.sin(TURN * 3 * u) / (TURN * 3);
}
// The colours of the cut rock: ochre and rust in beds, and a green seam of the copper they were after. k: how much of it shows
const BEDS = [[0, '#9c7650'], [-3, '#85583c'], [-6.6, '#a9875e'], [-9.4, '#71503f'], [-11.2, '#6b7059'], [-13.2, '#94663f'], [-16.5, '#6d4a3a'], [-20, '#8a6b4c']];
export function bed(h, n, slope) { const y = h - TOP + n * 2.2; let i = 0; while (i < BEDS.length - 2 && y < BEDS[i + 1][0]) i++; const [a, c] = BEDS[i], [b, d] = BEDS[i + 1]; return { a: c, b: d, t: clamp((a - y) / (a - b), 0, 1), k: 0.55 + 0.4 * smoothstep(0.3, 1.1, slope) }; }

// Boulders on the bare ground round it, for who comes over land: x, z, size
export const STONES = [[-20, -90, 2.1], [-34, -98, 2.4], [22, -94, 2.0], [40, -101, 2.3], [-88, -20, 2.1], [-95, -34, 2.4], [-90, 14, 1.9], [-98, 30, 2.3], [88, -28, 2.0], [96, -12, 2.4], [90, 22, 2.1], [97, 38, 2.2], [-30, 88, 1.9], [26, 90, 2.1], [-60, -92, 2.2], [66, -93, 2.0]];
