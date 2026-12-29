// The lie of CGV Shrike: a supply and patrol ship at anchor off the south-west coast, her main engine in pieces. Only numbers, for what is
// built of her (warship.js), who may walk where (campaign.js, soldier.js) and what is drawn from where (world.js).
// In her own metres: x to starboard, z aft, from the middle of her; y over the sea's zero, as everywhere. Her bow points north.
import { moved } from './layout.js';

export const SHRIKE = 'CGV Shrike';
export const AT = moved(-725, 440);
export const SEA = 1; // (world.js)
// her decks: the machinery space, the second deck, the main deck (flight deck and foredeck are the same one), the operations deck, the bridge
export const DECKS = [SEA + 0.6, SEA + 4.6, SEA + 8.6, SEA + 12.6, SEA + 16.6], [LOWER, SECOND, MAIN, OPS, BRIDGE] = DECKS;
export const RISE = 4, CLEAR = 3.4; // from deck to deck, and from deck to deckhead
export const KEEL = SEA - 4; // how deep she sits
export const BOW = -66, STERN = 64, BEAM = 13; // half her width
export const BREAK = 8; // the bulkhead she breaks in two at: the machinery space is right abaft it
export const IN = 10.6; // half the width of what is inside her
export const LANE = 1.7; // half the passage down the middle of her
export const FRONT = -22, BACK = 7.8; // the block of cabins, all decks alike, so that they stand over one another (rooms.js)
export const PORT = [FRONT, -14.6, -7.2, 0.2, BACK]; // the bulkheads between the cabins to port, and to starboard
export const STAIRS = [LANE, 5.5, -11.4, -5]; // x0, x1, z0, z1: the one stairwell, from the second deck up to the bridge
export const HANGAR = [-IN - 0.4, IN + 0.4, 8.4, 23.6], ROOF = BRIDGE; // (its roof is the bridge deck carried aft)
export const ENGINE = [-IN, IN, 8.4, 29.6], WALK = 2.3; // two decks high, with a walkway round it at the second
export const HOLD = [-IN, IN, 30.2, 56];
export const HATCH = [6.7, 9.1, 45.2, 49.4], HOLDWAY = { x: 7.9, foot: 44, run: 5.4 }; // the stairs from the hold up to the flight deck
export const HOUSE = [-8.8, 8.8, -23, -11.4], LOBBY = [-LANE, STAIRS[1], -11.4, STAIRS[3]]; // the bridge, and what the stairs come up into behind it
export const LADDERS = [-8, 8]; // the two at her stern

// half her width at a height y and a station z, on the outside
export function wide(z, y) {
  const t = Math.min(1, Math.max(0, (y - KEEL) / (MAIN - KEEL)));
  const full = y < SEA - 0.4 ? 9.4 + 2.9 * Math.min(1, Math.max(0, (y - KEEL) / 2.6)) : 12.3 + 0.7 * (y - SEA + 0.4) / 9; // (round in the bilge, a little flare above)
  const stem = -51 - 15 * t ** 0.85, from = -16; if (z >= from) return z > 50 ? full - (z - 50) / 14 * (1.1 - 0.5 * t) : full;
  const s = Math.min(1, (from - z) / (from - stem)); return Math.max(0, full * (1 - s ** (1.75 + 1.0 * t)));
}
export const stemAt = (y) => -51 - 15 * Math.min(1, Math.max(0, (y - KEEL) / (MAIN - KEEL))) ** 0.85;

export const near = (p, r) => Math.max(Math.abs(p.x - AT.x) - BEAM, 0) < r && p.z - AT.z > BOW - r && p.z - AT.z < STERN + r;
// on her or in her, down to the water
export const built = (x, z) => near({ x, z }, 5); // nothing grows or swims there
export const aboard = (p, m = 0) => { const x = p.x - AT.x, z = p.z - AT.z; return p.y > SEA - 0.2 && z > BOW - m && z < STERN + 4 + m && Math.abs(x) < (z > STERN ? 12 : wide(z, Math.min(MAIN, p.y))) + m; };
export const deckOf = (y) => { let i = 0; while (i < 4 && y > DECKS[i + 1] - 0.9) i++; return i; };
export const sameDeck = (a, b) => near(a, 6) && near(b, 6) && deckOf(a.y) === deckOf(b.y);
const inBox = (x, z, [a, b, c, d], m = 0) => x > a - m && x < b + m && z > c - m && z < d + m;
// under a deck or behind a bulkhead
export function indoors(x, y, z) {
  if (Math.abs((x -= AT.x)) > 12 || y < LOWER - 1.5 || y > BRIDGE + 4) return false; z -= AT.z;
  if (y > BRIDGE - 0.9) return inBox(x, z, HOUSE) || inBox(x, z, LOBBY);
  if (y > MAIN - 0.9) return z > FRONT && z < BACK && Math.abs(x) < IN || y < ROOF - 0.6 && inBox(x, z, HANGAR) || y < OPS - 0.6 && Math.abs(x) < LANE && z > -31 && z < BACK + 1;
  return Math.abs(x) < IN && (z > FRONT && z < BACK + 0.8 || inBox(x, z, ENGINE, 0.4) || inBox(x, z, HOLD, 0.4));
}
// what lies wholly inside her, and is not looked for from outside: not the hangar, which stands open, nor what is behind the bridge's glass
export const hidden = (x, y, z) => { const c = z - AT.z; return y < BRIDGE - 0.4 && c > FRONT - 0.14 && !(y > MAIN - 0.35 && c > BACK + 0.8) && Math.abs(x - AT.x) < IN + 0.14 && c < HOLD[3] + 0.2 && !(Math.abs(x - AT.x - HOLDWAY.x) < 1.4 && c > HATCH[2] - 1.5 && y > SECOND + 0.2); };
// Can a piece of her insides, from y0 up to y1, be seen from where he looks: the decks above and below him only by the stairs, and what is
// under the flight deck also down the hatch
export function through(y0, y1, p) {
  const x = p.x - AT.x, z = p.z - AT.z, up = p.y - MAIN; if (y0 < MAIN - 0.5 && y1 > MAIN + 0.5) return true; const under = y1 <= MAIN + 0.5;
  if (under === up < 0.3 || x > -3 && x < 7 && z > -18 && z < 2 && indoors(p.x, p.y, p.z)) return true; if (!under) return false;
  const d = Math.hypot(x - 7.9, z - 47.3); return d < 9 || up > d * 0.35;
}
// so far in that nothing outside her can be seen: not in the hangar, on the bridge, by the hatch or by the door to the foredeck
export function shutIn(p) {
  if (!indoors(p.x, p.y, p.z)) return false; const x = p.x - AT.x, z = p.z - AT.z;
  if (p.y > BRIDGE - 0.9) return false; if (p.y > OPS - 0.9) return true; // (the operations deck has no way out but the stairs)
  if (p.y > MAIN - 0.9) return Math.abs(x) > LANE && z < BACK; return !(z > 36 && x > 2);
}
