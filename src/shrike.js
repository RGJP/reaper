// The lie of CGV Shrike: a supply and patrol ship at anchor off the south-west coast, her main engine in pieces. Only numbers, for what is
// built of her (warship.js), who may walk where (campaign.js, soldier.js) and what is drawn from where (world.js).
// In her own metres: x to starboard, z aft, from the middle of her; y over the sea's zero, as everywhere. Her bow points north.
import { moved } from './layout.js';
import { clamp, smoothstep } from './util.js';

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
export const LANE = 1.7; // half the width of the way out to the foredeck; to starboard of it, on the same line, the stairwell
export const FRONT = -22, BACK = 7.8; // the block of her rooms, all decks alike, so that they stand over one another (rooms.js)
export const STAIRS = [LANE, 5.5, -11.4, -5]; // x0, x1, z0, z1: the one stairwell, from the second deck up to the bridge
// Three rooms to a deck, one behind the other, from side to side of her: a hall forward, a middle room that the stairs open into, a hall aft. Through
// both bulkheads between them there is a wide opening on the middle line, straight on from the door aft, and a door over to port to come round by
export const OPENING = [0, 1.8, 2.3], ASIDE = [-7, 1.2, 2.15]; // its middle, how wide, how high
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

export const near = (p, r) => Math.max(Math.abs(p.x - AT.x) - BEAM, 0) <= r && p.z - AT.z > BOW - r && p.z - AT.z < STERN + r;
// The sea bed under her: she lies over a basin, deep enough to take all of her, masts and all, when she goes down
export const BED = -46;
const basin = (x, z) => Math.hypot(Math.max(0, Math.abs(x - AT.x) - 42), Math.max(0, Math.abs(z - AT.z) - 62));
export const deep = (x, z) => basin(x, z) < 130;
export const dig = (x, z, h) => { const k = 1 - smoothstep(0, 130, basin(x, z)), low = BED + clamp((h + 13) * 0.35, -1.2, 1.2); return h + (Math.min(h, low) - h) * k; };
export const built = (x, z) => near({ x, z }, 5); // nothing grows or swims there
// on her or in her, down to the water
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
// ---------------- what can be seen of her insides, and from where ----------------
// She is cut up into cells: the three rooms of each deck, the one shaft of the stairs with the lobby on top of it, the way out to the
// foredeck, the engine room, the stores bay, the hangar, the bridge; 0 is all that is outside, -1 the space between walls that nobody sees.
// x, y, z: in her own metres
export const MID = (i) => 1 + i * 3, FORE = (i) => 2 + i * 3, AFT = (i) => 3 + i * 3; // (i: 0 the second deck, 1 the main deck, 2 the operations deck)
export const STAIR = 10, WAY = 11, POWER = 12, BAY = 13, HALL = 14, WHEEL = 15, CELLS = 16;
export function cellAt(x, y, z) {
  if (y > BRIDGE - 0.06) return inBox(x, z, HOUSE) ? (y < BRIDGE + 3.22 ? WHEEL : 0) : inBox(x, z, LOBBY) ? (y < BRIDGE + 2.93 ? STAIR : 0) : 0;
  const a = Math.abs(x); if (z > 23.9 && y > MAIN - 0.05 || z < -29.78) return 0;
  if (z < FRONT - 0.06) return a < LANE + 0.02 && y > MAIN - 0.06 && y < MAIN + CLEAR + 0.05 ? WAY : -1;
  if (z > 29.9) return a < IN + 0.02 && z < HOLD[3] + 0.02 && y > SECOND - 0.06 && (y < SECOND + CLEAR + 0.05 || x > HATCH[0] - 0.12 && x < HATCH[1] + 0.12 && z > HATCH[2] - 0.12 && z < HATCH[3] + 0.12) ? BAY : -1;
  if (z > 8.1) return y > MAIN - 0.06 ? (a < 11.02 && y < ROOF - 0.55 ? HALL : -1) : a < IN + 0.02 && y > LOWER - 0.06 && y < SECOND + CLEAR + 0.05 ? POWER : -1;
  if (a > IN + 0.02 || y < SECOND - 0.06) return -1; if (x > STAIRS[0] && x < STAIRS[1] && z > STAIRS[2] && z < STAIRS[3]) return STAIR;
  for (let i = 0; i < 3; i++) if (y > DECKS[i + 1] - 0.06 && y < DECKS[i + 1] + CLEAR + 0.05) return z < STAIRS[2] ? FORE(i) : z > STAIRS[3] ? AFT(i) : x < LANE ? MID(i) : -1; // (to starboard of the stairs: the trunk her engines breathe through, closed)
  return -1;
}
// (what is still there to be looked into once she lies on the bottom, torn in two: not the three decks of rooms, nor the engine room)
export const kept = (n) => n >= STAIR && n !== POWER;
// (and where the sun can get in at all, so that her walls and deckheads have to keep it out: the rest has warship.js's lining round it)
export const sunlit = (n) => kept(n);
// The openings between them: a, b: the cells; the plane it lies in (k: 0 x, 1 y, 2 z; at: where), and its two corners
const GATES = [], gate = (a, b, k, at, u0, u1, v0, v1) => { const p = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => (k === 0 ? [at, v, u] : k === 1 ? [u, at, v] : [u, v, at])); GATES.push({ a, b, k, at, p, mid: [0, 1, 2].map((i) => (p[0][i] + p[2][i]) / 2), r: Math.hypot(u1 - u0, v1 - v0) / 2 }); };
{ const W = 0.62, H = 2.2, side = (a, b, x, z, F) => gate(a, b, 0, x, z - W, z + W, F, F + H), across = (a, b, z, x, F, w = W, h = H) => gate(a, b, 2, z, x - w, x + w, F, F + h); // (a is the one on the side of the lesser number)
  [SECOND, MAIN, OPS].forEach((F, i) => { for (const [m, w, h] of [OPENING, ASIDE]) { across(FORE(i), MID(i), STAIRS[2], m, F, w / 2 + 0.02, h + 0.05); across(MID(i), AFT(i), STAIRS[3], m, F, w / 2 + 0.02, h + 0.05); } side(MID(i), STAIR, LANE, STAIRS[3] - 0.8, F); });
  across(0, WAY, -29.65, 0, MAIN); across(WAY, FORE(1), FRONT - 0.06, 0, MAIN); across(AFT(1), HALL, 8.1, 0, MAIN); across(AFT(0), POWER, 8.1, 0, SECOND); across(POWER, BAY, 29.9, 0, SECOND); gate(BAY, 0, 1, MAIN - 0.2, HATCH[0], HATCH[1], HATCH[2], HATCH[3]);
  gate(HALL, 0, 2, 23.85, -5.25, 5.25, MAIN, MAIN + 5.65); across(WHEEL, STAIR, STAIRS[2], 0, BRIDGE, 0.68); across(STAIR, 0, STAIRS[3], 0, BRIDGE); gate(0, WHEEL, 2, HOUSE[2], HOUSE[0], HOUSE[1], BRIDGE + 1.0, BRIDGE + 2.4); gate(0, WHEEL, 0, HOUSE[0], HOUSE[2], HOUSE[3], BRIDGE + 1.0, BRIDGE + 2.4); gate(WHEEL, 0, 0, HOUSE[1], HOUSE[2], HOUSE[3], BRIDGE + 1.0, BRIDGE + 2.4); }
const BY = Array.from({ length: CELLS }, (_, n) => GATES.filter((g) => g.a === n || g.b === n)), DEPTH = Float32Array.from({ length: CELLS }, (_, n) => (n === HALL || n === WHEEL ? 1e9 : n === WAY || n === STAIR || n === BAY ? 110 : 80)), on = new Uint8Array(CELLS), path = new Uint8Array(CELLS), eye = [0, 0, 0];
let M = null;
// the part of the picture an opening takes up: x0, x1, y0, y1, each from -1 to 1
function frame(g) {
  const q = g.p.map(([x, y, z]) => { const X = x + AT.x, Z = z + AT.z; return [M[0] * X + M[4] * y + M[8] * Z + M[12], M[1] * X + M[5] * y + M[9] * Z + M[13], M[3] * X + M[7] * y + M[11] * Z + M[15]]; });
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const see = (a, b, w) => { x0 = Math.min(x0, a / w); x1 = Math.max(x1, a / w); y0 = Math.min(y0, b / w); y1 = Math.max(y1, b / w); };
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], E = 0.08; if (a[2] > E) see(...a); if (a[2] > E !== b[2] > E) { const t = (E - a[2]) / (b[2] - a[2]); see(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, E); } }
  return x1 < x0 ? null : [x0, x1, y0, y1];
}
export const OUT = [-1, 1, -1, 1]; // the part of the picture what is out of doors shows in: all of it, or the openings it is seen by
function go(n, x0, x1, y0, y1) {
  if (!n) { OUT[0] = Math.min(OUT[0], x0); OUT[1] = Math.max(OUT[1], x1); OUT[2] = Math.min(OUT[2], y0); OUT[3] = Math.max(OUT[3], y1); }
  on[n] = 1; path[n] = 1;
  for (const g of BY[n]) {
    const to = g.a === n ? g.b : g.a, fwd = g.a === n ? 1 : -1, off = (eye[g.k] - g.at) * fwd; if (path[to] || off > 0.4) continue; // (it is looked through from this side only)
    const d = Math.hypot(eye[0] - g.mid[0], eye[1] - g.mid[1], eye[2] - g.mid[2]); if (to && d > DEPTH[to]) continue;
    if (off > -0.45 && d < g.r + 0.6) { go(to, x0, x1, y0, y1); continue; } // (standing in it)
    const f = frame(g); if (!f) continue; const e = 0.025, a = Math.max(x0, f[0] - e), b = Math.min(x1, f[1] + e), c = Math.max(y0, f[2] - e), h = Math.min(y1, f[3] + e); if (a < b && c < h) go(to, a, b, c, h);
  }
  path[n] = 0;
}
// Which cells are in the picture (one number each, 0 or 1; the first: anything outside her at all). view: the camera's projection times its place;
// null: he is somewhere between two walls, and everything has to be drawn
export function look(p, view) {
  const x = p.x - AT.x, z = p.z - AT.z; let n = cellAt(x, p.y, z); if (!aboard(p, 1) && n < 0) n = 0; if (n < 0) return null;
  M = view; eye[0] = x; eye[1] = p.y; eye[2] = z; on.fill(0); path.fill(0); OUT[0] = OUT[2] = 9; OUT[1] = OUT[3] = -9; go(n, -1, 1, -1, 1); return on;
}
// so far in that nothing outside her can be seen: not in the hangar, on the bridge, by the hatch or by the door to the foredeck
export function shutIn(p) {
  if (!indoors(p.x, p.y, p.z)) return false; const x = p.x - AT.x, z = p.z - AT.z;
  if (p.y > BRIDGE - 0.9) return false; if (p.y > OPS - 0.9) return true; // (the operations deck has no way out but the stairs)
  // (on the main deck one looks out by the doors on the middle line: aft through the hangar, forward over the foredeck; from beside those two wedges, not)
  if (p.y > MAIN - 0.9) { const a = Math.abs(x); return z < BACK && z > FRONT && a > (z > STAIRS[3] ? 0.9 + 0.4 * (8.1 - z) : 1.1 + 0.13 * (STAIRS[3] - z)) && a > (z < STAIRS[2] ? 0.8 + 0.18 * (z - FRONT) : 1.1 + 0.16 * (z - STAIRS[2])); } return !(z > 36 && x > 2);
}
