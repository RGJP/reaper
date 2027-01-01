// The lie of the Vesara Ruins: an old city on land of its own on the south-east coast, on the edge of the desert. Only numbers, for the ground
// (world.js) and for whoever asks where it is; what stands there is oldcity.js. In its own metres: x east, z south, from the middle.
import { moved } from './layout.js';

export const VESARA = 'Vesara Ruins';
export const AT = moved(440, 620);
export const HALF_CITY = 72;
// its land, as it lies now: x, z, radius
export const LAND = [[705, 985, 178], [800, 905, 105], [650, 870, 120], [610, 935, 95], [770, 1040, 90]];
// What is built there, where nothing grows of itself
export const built = (x, z, m = 0) => Math.max(Math.abs(x - AT.x), Math.abs(z - AT.z)) < HALF_CITY + 3 + m;
export const near = (x, z, m = 0) => built(x, z, m);
// a rise of bare rock and sand to the west of it, for whoever wants to look it over first: how much higher the ground is there
export const RISE = [-122, -26, 46, 13];
export const rise = (x, z) => { const d = Math.hypot(x - AT.x - RISE[0], (z - AT.z - RISE[1]) * 0.8) / RISE[2]; return d < 1 ? RISE[3] * (1 - d * d) ** 2 : 0; };
// how thick the dry grass stands: between the walls and a good way out, none in the streets and the forum
export function straw(wx, wz) { const x = wx - AT.x, z = wz - AT.z, m = Math.max(Math.abs(x), Math.abs(z)); if (m > 150 || (x > -34.5 && x < -11.5 && z > 26.5 && z < 41.5)) return 0; if (Math.abs(x) < 5.5 || Math.abs(z + 7.6) < 4 || (x > 5 && x < 47 && z > -4 && z < 24)) return 0.1; return 0.62 * (m > 90 ? (150 - m) / 60 : 1); }
// is that on the land that was added for it, or close enough by for the shore to have moved
export const shifted = (x, z) => x > 430 && x < 960 && z > 680 && z < 1230;
