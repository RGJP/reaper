// Where everything stands. The island was first laid out at a smaller scale, and each place on it is still written down in those old
// measures. Here it is put where it stands now: GROW times as far from the middle, and so from its neighbours. Only the country between
// the places grew: a compound, a hut or a quay is as large as it ever was, and the ground close round it lies as it always did (world.js `kept`).
export const GROW = 1.6;
export const HALF = 1600; // half the width of the height grid: the island and the sea close round it
// (by whole squares of the ground, 2.5 m, and of the country, 5 m: so each place lies on them exactly as before)
const far = (v) => Math.round(v * (GROW - 1) / 5) * 5;
// Then the mountains were made twice as deep, by pushing all that lay north of them out to sea: from BELT on (their southern edge) every
// metre of the snow country became two, till NORTH metres were gained. `was`: from where a point lies now to where it lay before that.
export const BELT = -445, NORTH = 340;
export const north = (z) => (z >= BELT ? z : z > BELT - NORTH ? BELT + (z - BELT) * 2 : z - NORTH);
export const was = (z) => (z >= BELT ? z : z > BELT - 2 * NORTH ? BELT + (z - BELT) / 2 : z + NORTH);
// (dx, dz: put so much to one side, for a place that would crowd another)
export const moved = (x, z, [dx, dz] = [0, 0]) => { const n = z + far(z); return { x: x + far(x) + dx, z: z + Math.round((north(n) - z) / 5) * 5 + dz, ox: x, oz: z }; };