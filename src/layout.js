// Where everything stands. The island was first laid out at a smaller scale, and each place on it is still written down in those old
// measures. Here it is put where it stands now: GROW times as far from the middle, and so from its neighbours. Only the country between
// the places grew: a compound, a hut or a quay is as large as it ever was, and the ground close round it lies as it always did (world.js `kept`).
export const GROW = 1.6;
export const HALF = 1280; // half the width of the height grid: the island and the sea close round it
// (by whole squares of the ground, 2.5 m, and of the country, 5 m: so each place lies on them exactly as before)
const far = (v) => Math.round(v * (GROW - 1) / 5) * 5;
export const moved = (x, z) => ({ x: x + far(x), z: z + far(z), ox: x, oz: z });