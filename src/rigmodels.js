// The larger things that stand about on the oil rigs, drawn closely enough to walk up to: the enclosed lifeboats in their davits with the
// winch between them, tanks, cargo baskets, fire points, strip lights, liferaft canisters. Each is a group standing on y = 0 (oilrig.js puts them down).
import * as THREE from 'three';
import * as P from './props.js';
import * as K from './portparts.js';
import * as R from './rigparts.js';
import { C } from './rigparts.js';

const { COL } = P, N = Math.PI, grp = () => new THREE.Group(), V = (x, y, z) => new THREE.Vector3(x, y, z), lim = THREE.MathUtils.clamp;
// moulded plastic and smooth enamel: colours of their own, so that no scan of chipped steel or concrete is laid on them
export const E = { hull: '#bd5620', hull2: '#a84b1c', davit: '#cdcfc7', davit2: '#b9bcb4', tape: '#d9ddd8', rubber: '#26282a', cabinet: '#9c2f25', tank: '#c3c8c4', tankB: '#4a6c82', raft: '#d2d4cc', lens: '#dcded2', wire: '#1b1c1d', wall: '#c9cbc2', wall2: '#babdb4', trim: '#3f6076', frame: '#8d9698', duct: '#a3abad' };
P.made({ enamel: Object.values(E) });

const pw = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const tube = (g, c, pts, r, seg = 20, side = 6, closed = false) => K.add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), closed), seg, r, side, closed), c);
// a flat shape of (z, y) points, w thick across x, its middle at x
const slab = (g, c, pts, w, x, bevel = 0) => {
  const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); s.closePath();
  const q = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 6 }); q.translate(0, 0, -(w - bevel * 2) / 2); q.rotateY(-N / 2); return K.add(g, q, c, x, 0, 0);
};
// a box with its edges rounded off, for what is moulded or pressed
export function soft(g, c, w, h, d, x, y, z, e = 5, seg = 24) {
  return K.add(g, K.skin((u, v) => { const a = u * N * 2, b = (v - 0.5) * N, k = pw(Math.cos(b), 2 / e); return [w / 2 * pw(Math.cos(a), 2 / e) * k, h / 2 * pw(Math.sin(b), 2 / e), d / 2 * pw(Math.sin(a), 2 / e) * k]; }, seg, 10, () => V(0, 0, 0)), c, x, y, z);
}

// ---------------- the lifeboat ----------------
// 7.4 m long, its bow towards +x. Across it is a squarish oval: below the gunwale down to the keel, above it up to the top of the canopy.
const HALF = 3.7, GUN = 1.25;
const beam = (x) => { const s = lim(x / HALF, -1, 1); return 1.34 * (s > 0 ? (1 - s ** 2.3) ** 0.72 : (1 - s ** 4) ** 0.5); };
const keel = (x) => { const s = x / HALF; return s > 0 ? 0.12 + 0.72 * s ** 4 : 0.12 + 0.4 * s ** 4; };
const top = (x) => { const s = Math.abs(x / HALF); return 0.06 + 1.1 * Math.max(0, 1 - s ** 3.2) ** 0.55; };
const LOW = 2.3, HIGH = 2.9; // how square the section is, below and above
const sideZ = (x, y) => { const up = y > GUN, h = up ? top(x) : GUN - keel(x), n = up ? HIGH : LOW, t = Math.abs(y - GUN) / h; return t >= 1 ? 0 : beam(x) * (1 - t ** n) ** (1 / n); };
// a piece laid on its side (s: +1 or -1), rounded, following the shape of the hull and standing `out` from it
const on = (g, c, s, x, y, w, h, out, e = 6) => K.add(g, K.skin((u, v) => { const a = u * N * 2, r = v, px = x + w / 2 * r * pw(Math.cos(a), 2 / e), py = y + h / 2 * r * pw(Math.sin(a), 2 / e); return [px, py, s * (sideZ(px, py) + out)]; }, 20, 2, () => V(x, y, 0)), c);
const rim = (g, c, s, x, y, w, h, out, r) => { const p = []; for (let i = 0; i < 16; i++) { const a = i / 16 * N * 2, px = x + w / 2 * pw(Math.cos(a), 1 / 3), py = y + h / 2 * pw(Math.sin(a), 1 / 3); p.push([px, py, s * (sideZ(px, py) + out)]); } tube(g, c, p, r, 24, 4, true); };
export function boat() {
  const g = grp();
  const shell = (up) => K.skin((u, v) => { const x = HALF * Math.sin((u - 0.5) * N) * 0.9995, a = (v - 0.5) * N, n = up ? HIGH : LOW, h = up ? top(x) : GUN - keel(x); return [x, GUN + (up ? 1 : -1) * h * Math.abs(Math.cos(a)) ** (2 / n), beam(x) * pw(Math.sin(a), 2 / n)]; }, 34, 18, (p) => V(p.x * 0.8, GUN, 0));
  K.add(g, shell(false), E.hull); K.add(g, shell(true), E.hull);
  // the rubbing strake where the two mouldings meet, its bright bead, the keel and the bilge runners
  const line = (o, y) => Array.from({ length: 36 }, (_, i) => { const a = i / 36 * N * 2, x = HALF * Math.cos(a); return [x + Math.sign(x) * o * Math.abs(x / HALF) ** 8, y, Math.sign(Math.sin(a)) * (beam(x * 0.9999) + o)]; });
  tube(g, E.rubber, line(0.02, GUN - 0.01), 0.062, 72, 6, true); tube(g, E.hull2, line(0.008, GUN + 0.085), 0.03, 72, 4, true);
  P.box(g, E.hull2, 5.0, 0.12, 0.09, -0.3, 0.1, 0); for (const s of [-1, 1]) P.box(g, E.hull2, 3.4, 0.07, 0.07, -0.2, 0.42, s * (sideZ(0, 0.42) + 0.01));
  // the helmsman's place, aft: a moulded tower with glass all round
  const hx = -1.95; soft(g, E.hull, 1.25, 1.1, 1.22, hx, 2.42, 0, 5); soft(g, E.hull2, 1.34, 0.09, 1.3, hx, 2.96, 0, 5, 20); soft(g, E.hull, 1.0, 0.1, 0.96, hx, 3.02, 0, 4, 20);
  for (const s of [-1, 1]) { P.box(g, E.rubber, 0.84, 0.36, 0.03, hx, 2.7, s * 0.606); P.box(g, K.S.glass, 0.78, 0.3, 0.035, hx, 2.7, s * 0.609); P.box(g, E.rubber, 0.03, 0.36, 0.86, hx + s * 0.62, 2.7, 0); P.box(g, K.S.glass, 0.035, 0.3, 0.8, hx + s * 0.623, 2.7, 0); P.box(g, E.hull, 0.05, 0.37, 0.045, hx + 0.02, 2.7, s * 0.612); }
  P.cyl(g, E.davit2, 0.02, 0.02, 0.62, hx - 0.4, 3.35, 0.25, 0, 0, 0, 6); P.cyl(g, E.lens, 0.05, 0.05, 0.1, hx - 0.4, 3.7, 0.25, 0, 0, 0, 10); P.box(g, E.rubber, 0.16, 0.14, 0.12, hx + 0.35, 3.13, 0); P.cyl(g, E.lens, 0.055, 0.055, 0.02, hx + 0.44, 3.13, 0, 0, 0, N / 2, 10);
  for (const s of [-1, 1]) {
    // the door, its frame, hinges and lever; the ports; tape that shines in a searchlight; the plate with its number
    on(g, E.hull2, s, -0.72, 1.83, 0.92, 0.74, 0.012); rim(g, E.rubber, s, -0.72, 1.83, 0.92, 0.74, 0.014, 0.016); for (const x of [-1.05, -0.4]) { const z = s * (sideZ(x, 2.12) + 0.03); P.box(g, E.davit2, 0.14, 0.05, 0.03, x, 2.12, z, -s * 0.5); } { const z = s * (sideZ(-0.72, 1.62) + 0.05); P.box(g, E.davit2, 0.2, 0.035, 0.03, -0.72, 1.62, z); P.cyl(g, E.davit2, 0.03, 0.03, 0.06, -0.63, 1.62, z - s * 0.03, N / 2, 0, 0, 8); }
    for (const x of [0.25, 0.95, 1.65]) { on(g, K.S.glass, s, x, 1.88, 0.4, 0.28, 0.012, 4); rim(g, E.rubber, s, x, 1.88, 0.4, 0.28, 0.012, 0.018); }
    for (const x of [-2.9, -1.55, 0.6, 1.9, 2.75]) on(g, E.tape, s, x, 1.45, 0.3, 0.07, 0.008, 12); on(g, E.tape, s, 1.3, 0.72, 0.9, 0.24, 0.01, 12); on(g, E.wire, s, 1.12, 0.72, 0.07, 0.15, 0.016, 12); on(g, E.wire, s, 1.3, 0.72, 0.09, 0.15, 0.016, 12); on(g, E.tape, s, 1.3, 0.72, 0.04, 0.09, 0.02, 12); on(g, E.wire, s, 1.5, 0.72, 0.07, 0.15, 0.016, 12);
    // the grab line, looped along under the strake; rails to hold on the canopy
    { const p = [], a = -2.9, b = 2.7, n = 7; for (let i = 0; i <= n * 4; i++) { const t = i / (n * 4), x = a + (b - a) * t, y = GUN - 0.13 - 0.2 * Math.sin((i % 4) / 4 * N); p.push([x, y, s * (sideZ(x, y) + 0.03)]); if (i % 4 === 0) P.box(g, E.rubber, 0.05, 0.07, 0.03, ...p.at(-1)); } tube(g, '#c9c3ab', p, 0.011, 56, 4); }
    { const z = s * 0.66; tube(g, E.davit2, [[-1.0, 2.25, z], [-0.95, 2.43, z], [0.4, 2.43, z], [1.5, 2.36, z], [1.55, 2.18, z]], 0.018, 24, 5); for (const x of [-0.2, 0.6]) P.cyl(g, E.davit2, 0.014, 0.014, 0.2, x, 2.33, z, 0, 0, 0, 5); }
  }
  // hatches fore and aft of the hooks, and the hooks standing through the canopy on their plates
  for (const x of [0.9]) { const y = GUN + top(x); soft(g, E.hull2, 0.62, 0.1, 0.62, x, y, 0, 6, 20); P.cyl(g, E.davit2, 0.04, 0.04, 0.03, x, y + 0.06, 0, 0, 0, 0, 8); }
  for (const x of [-2.75, 2.6]) { const y = GUN + top(x); soft(g, E.hull2, 0.5, 0.14, 0.42, x, y, 0, 4, 16); P.box(g, COL.steel, 0.3, 0.3, 0.03, x, y + 0.16, 0); P.box(g, COL.steel, 0.16, 0.2, 0.07, x, y + 0.32, 0); K.add(g, new THREE.TorusGeometry(0.075, 0.024, 7, 14), COL.steel, x, y + 0.45, 0); }
  // what drives it: the nozzle round its screw
  K.add(g, new THREE.TorusGeometry(0.27, 0.045, 8, 22).scale(1, 1, 2.1), E.hull2, -3.5, 0.44, 0, 0, N / 2); P.cyl(g, COL.steel, 0.05, 0.03, 0.3, -3.46, 0.44, 0, 0, 0, N / 2, 10); for (let i = 0; i < 3; i++) P.box(g, '#8a7440', 0.03, 0.42, 0.13, -3.5, 0.44, 0, i * N / 3, 0.5); P.box(g, E.hull2, 0.34, 0.32, 0.05, -3.28, 0.84, 0);
  return g;
}

// the arm the boat hangs from: a welded box that leans out over the rail and narrows to its head, where the wires run over their sheaves
const DECK = 0.2; // (the deck it is bolted to, in the boat's own heights)
function davit(g, x) {
  const mid = [[-2.2, DECK + 0.04], [-2.2, 2.3], [-2.14, 3.15], [-1.88, 3.85], [-1.4, 4.28], [-0.8, 4.42], [0.16, 4.44]], wide = [0.46, 0.42, 0.42, 0.42, 0.38, 0.32, 0.22], a = [], b = [];
  const c = new THREE.CatmullRomCurve3(mid.map(([z, y]) => V(0, y, z)), false, 'centripetal'); for (let i = 0; i <= 22; i++) { const t = i / 22, p = c.getPoint(t), d = c.getTangent(t), k = t * (wide.length - 1), j = Math.min(wide.length - 2, k | 0), w = (wide[j] + (wide[j + 1] - wide[j]) * (k - j)) / 2; a.push([p.z + d.y * w, p.y - d.z * w]); b.push([p.z - d.y * w, p.y + d.z * w]); }
  slab(g, E.davit, [...a, ...b.reverse()], 0.24, x, 0.012); for (const s of [-1, 1]) slab(g, E.davit2, [[-2.36, 1.0], [-2.04, 1.0], [-2.04, 1.35], [-2.36, 1.35]], 0.02, x + s * 0.125);
  P.box(g, E.davit2, 0.62, 0.05, 0.86, x, DECK + 0.025, -2.2); for (const u of [-0.24, 0.24]) for (const w of [-0.34, 0, 0.34]) P.cyl(g, COL.steel, 0.03, 0.03, 0.05, x + u, DECK + 0.07, -2.2 + w, 0, 0, 0, 6);
  for (const s of [-1, 1]) slab(g, E.davit2, [[-2.58, DECK + 0.05], [-1.82, DECK + 0.05], [-1.98, DECK + 0.6], [-2.42, DECK + 0.6]], 0.025, x + s * 0.13);
  // the ram that swings it, the stop bracket with its rubber that the hull lies against
  R.rod(g, E.davit2, 0.085, [x, 1.55, -1.86], [x, 2.75, -1.62], 12, false); R.rod(g, COL.steel, 0.045, [x, 2.7, -1.63], [x, 3.72, -1.5], 10, false); for (const s of [-1, 1]) { slab(g, E.davit2, [[-2.05, 1.38], [-1.78, 1.5], [-1.8, 1.66], [-2.05, 1.72]], 0.025, x + s * 0.1); slab(g, E.davit2, [[-1.72, 4.0], [-1.42, 3.62], [-1.36, 3.72], [-1.3, 4.24]], 0.025, x + s * 0.1); }
  const in_ = -(sideZ(x * 0.72, 1.25) + 0.07); // (the boat narrows towards its ends)
  P.box(g, E.davit, 0.16, 0.2, 2.0 + in_ + 0.16, x, 1.25, (-2.0 + in_ - 0.16) / 2); P.box(g, E.davit, Math.abs(x) * 0.28 + 0.1, 0.16, 0.14, x * 0.86, 1.25, in_ - 0.15); P.box(g, E.rubber, 0.3, 0.34, 0.09, x * 0.72, 1.25, in_ - 0.045);
  // sheaves and the falls: down to the block on the boat's hook, and back along the arm to the winch
  const sheave = (y, z, r) => { P.cyl(g, E.rubber, r, r, 0.05, x, y, z, 0, 0, N / 2, 16); for (const s of [-1, 1]) P.cyl(g, E.davit2, r + 0.03, r + 0.03, 0.015, x + s * 0.033, y, z, 0, 0, N / 2, 16); };
  for (const s of [-1, 1]) slab(g, E.davit2, [[-0.2, 4.34], [0.18, 4.52], [0.24, 4.46], [0.2, 4.16], [0.06, 4.08], [-0.1, 4.14]], 0.02, x + s * 0.13); sheave(4.28, 0.0, 0.14); sheave(4.68, -0.55, 0.1); for (const s of [-1, 1]) P.box(g, E.davit2, 0.02, 0.26, 0.16, x + s * 0.06, 4.62, -0.55);
  const hook = x < 0 ? -2.75 : 2.6, hy = GUN + top(hook) + 0.48; for (const s of [-0.12, 0.12]) R.rod(g, E.wire, 0.012, [x, 4.28, s], [hook, hy + 0.28, s * 0.55], 4);
  P.box(g, COL.yellow, 0.1, 0.34, 0.24, hook, hy + 0.17, 0); P.cyl(g, E.rubber, 0.1, 0.1, 0.12, hook, hy + 0.24, 0, 0, 0, N / 2, 14); R.rod(g, COL.steel, 0.02, [hook, hy + 0.02, 0], [hook, hy - 0.08, 0], 6);
  R.rod(g, E.wire, 0.012, [x, 4.78, -0.55], [x, 4.42, -0.02], 4); R.rod(g, E.wire, 0.012, [x, 4.76, -0.6], [x, 4.12, -2.25], 4); sheave(4.06, -2.33, 0.1); R.rod(g, E.wire, 0.012, [x, 4.06, -2.43], [x, 0.62, -2.62], 4); sheave(0.58, -2.56, 0.1); for (const s of [-1, 1]) { P.box(g, E.davit2, 0.02, 0.3, 0.3, x + s * 0.06, 4.02, -2.36); P.box(g, E.davit2, 0.02, 0.4, 0.24, x + s * 0.06, 0.42, -2.56); }
  R.rod(g, E.wire, 0.012, [x, 0.5, -2.58], [Math.sign(x) * 0.2, 0.62, -2.62], 4);
}
// two drums on one shaft, the gearbox, the motor and its brake with the weighted lever, the box of buttons on a post
function winch(g) {
  const y = DECK, z = -2.72; for (const s of [-0.28, 0.28]) P.box(g, E.davit2, 0.98, 0.1, 0.1, 0, y + 0.05, z + s); for (const s of [-0.44, 0.06, 0.44]) P.box(g, E.davit2, 0.07, 0.1, 0.62, s, y + 0.05, z);
  P.cyl(g, E.wire, 0.13, 0.13, 0.42, -0.19, y + 0.4, z, 0, 0, N / 2, 16); for (let i = 0; i < 9; i++) K.add(g, new THREE.TorusGeometry(0.135, 0.02, 5, 16), '#2c2e2f', -0.37 + i * 0.045, y + 0.4, z, 0, N / 2); for (const x of [-0.42, -0.19, 0.04]) P.cyl(g, E.davit, 0.24, 0.24, 0.025, x, y + 0.4, z, 0, 0, N / 2, 20); for (const x of [-0.47, 0.08]) slab(g, E.davit, [[z - 0.24, y + 0.1], [z + 0.24, y + 0.1], [z + 0.1, y + 0.52], [z - 0.1, y + 0.52]], 0.03, x);
  soft(g, E.tankB, 0.28, 0.5, 0.48, 0.26, y + 0.37, z, 6, 20); P.cyl(g, COL.steel, 0.05, 0.05, 0.06, 0.26, y + 0.63, z, 0, 0, 0, 8); P.cyl(g, E.tankB, 0.13, 0.13, 0.34, 0.3, y + 0.42, z + 0.4, N / 2, 0, 0, 16); for (let i = 0; i < 8; i++) { const a = i * N / 4; P.box(g, E.tankB, 0.02, 0.035, 0.28, 0.3 + Math.cos(a) * 0.14, y + 0.42 + Math.sin(a) * 0.14, z + 0.4, 0, 0, a + N / 2); } P.box(g, E.tankB, 0.1, 0.09, 0.12, 0.3, y + 0.58, z + 0.38);
  P.cyl(g, E.cabinet, 0.16, 0.16, 0.1, 0.46, y + 0.4, z, 0, 0, N / 2, 18); R.rod(g, E.cabinet, 0.016, [0.53, y + 0.4, z], [0.53, y + 0.72, z - 0.42], 6, false); P.cyl(g, E.cabinet, 0.07, 0.07, 0.06, 0.53, y + 0.72, z - 0.42, 0, 0, N / 2, 14);
  P.cyl(g, E.davit2, 0.025, 0.025, 1.0, -0.62, y + 0.5, z + 0.2, 0, 0, 0, 8); P.box(g, E.davit2, 0.22, 0.3, 0.13, -0.62, y + 1.12, z + 0.2); for (const [q, c] of [[0.07, '#3f7a4c'], [-0.01, E.wire], [-0.09, E.cabinet]]) P.cyl(g, c, 0.022, 0.022, 0.02, -0.62, y + 1.13 + q, z + 0.13, N / 2, 0, 0, 10);
}
export function lifeboat() { const g = grp(); g.add(boat()); for (const x of [-2.7, 2.7]) davit(g, x); winch(g); return g; }

// ---------------- what stands about the decks ----------------
// an upright tank, r across and h to its shoulder: courses of plate, a low dome with a hatch and a rail, a ladder up it, its level glass, valves, a tray under it
export function tank(r, h, c = E.tank, band = null) {
  const g = grp(), y = 0.28, H = y + h; P.box(g, C.under, r * 2 + 0.36, 0.14, r * 2 + 0.36, 0, 0.07, 0); for (const s of [-1, 1]) { P.box(g, C.walk, r * 2 + 0.4, 0.2, 0.06, 0, 0.12, s * (r + 0.19)); P.box(g, C.walk, 0.06, 0.2, r * 2 + 0.4, s * (r + 0.19), 0.12, 0); }
  P.cyl(g, C.steel, r + 0.05, r + 0.05, 0.1, 0, 0.2, 0, 0, 0, 0, 28); P.cyl(g, c, r, r, h, 0, y + h / 2, 0, 0, 0, 0, 32); K.add(g, new THREE.SphereGeometry(r, 32, 6, 0, N * 2, 0, N / 2).scale(1, 0.24, 1), c, 0, H, 0);
  const n = Math.max(2, Math.round(h / 1.3)); for (let i = 0; i <= n; i++) K.add(g, new THREE.TorusGeometry(r + 0.005, i === n ? 0.05 : 0.016, 5, 32).rotateX(N / 2), c, 0, y + h * i / n, 0); if (band) P.cyl(g, band, r + 0.04, r + 0.04, 0.28, 0, y + h * 0.72, 0, 0, 0, 0, 32);
  const dome = (q) => H + 0.24 * Math.sqrt(Math.max(0, r * r - q * q)); // the height of its roof that far from the middle
  P.cyl(g, c, 0.3, 0.3, 0.2, 0, dome(0) + 0.06, 0, 0, 0, 0, 18); P.cyl(g, C.steel, 0.35, 0.35, 0.05, 0, dome(0) + 0.18, 0, 0, 0, 0, 18); tube(g, C.steel, [[-0.12, dome(0) + 0.2, 0], [-0.1, dome(0) + 0.29, 0], [0.1, dome(0) + 0.29, 0], [0.12, dome(0) + 0.2, 0]], 0.014, 10, 5);
  { const q = r * 0.62, z = -r * 0.25, b = dome(Math.hypot(q, z)); R.rod(g, C.steel, 0.06, [-q, b - 0.05, z], [-q, b + 0.35, z], 10, false); tube(g, C.steel, [[-q, b + 0.33, z], [-q, b + 0.5, z], [-q - 0.12, b + 0.55, z], [-q - 0.22, b + 0.42, z]], 0.06, 12, 8); }
  // the rail round its roof, open at the ladder (which is on +z)
  const rr = r - 0.1, m = 14, at = (i) => { const a = N / 2 + 0.26 + (N * 2 - 0.52) * i / m; return [Math.cos(a) * rr, Math.sin(a) * rr]; }; for (let i = 0; i <= m; i++) { const [x, z] = at(i); R.rod(g, C.rail, 0.018, [x, H, z], [x, H + 0.95, z], 5); } for (const k of [0.5, 0.95]) tube(g, C.rail, Array.from({ length: m + 1 }, (_, i) => { const [x, z] = at(i); return [x, H + k, z]; }), 0.018, 42, 5);
  for (const s of [-0.2, 0.2]) { R.rod(g, C.zinc, 0.022, [s, 0.16, r + 0.2], [s, H + 0.95, r + 0.2], 6); for (let q = 0.7; q < H; q += 1.25) R.rod(g, C.zinc, 0.014, [s, q, r + 0.2], [s, q, Math.sqrt(r * r - s * s) - 0.02], 5); R.rod(g, C.zinc, 0.018, [s, H + 0.95, r + 0.2], [s, H + 0.95, r - 0.1], 5); } for (let q = 0.45; q < H + 0.1; q += 0.3) R.rod(g, C.zinc, 0.013, [-0.2, q, r + 0.2], [0.2, q, r + 0.2], 5);
  // (towards +x +z: a manhole, the level glass, the way out at its foot)
  { const k = grp(); k.rotation.y = -0.85; P.cyl(k, c, 0.3, 0.3, 0.16, 0, 0.95, r + 0.03, N / 2, 0, 0, 20); P.cyl(k, C.steel, 0.37, 0.37, 0.04, 0, 0.95, r + 0.12, N / 2, 0, 0, 20); for (let i = 0; i < 10; i++) { const a = i * N / 5; P.cyl(k, C.dark, 0.018, 0.018, 0.03, Math.cos(a) * 0.33, 0.95 + Math.sin(a) * 0.33, r + 0.15, N / 2, 0, 0, 6); } g.add(k); }
  { const k = grp(); k.rotation.y = 0.75; for (const q of [0.55, h - 0.15]) { R.rod(k, C.steel, 0.022, [0, y + q, r - 0.02], [0, y + q, r + 0.13], 6, false); P.box(k, C.dark, 0.08, 0.1, 0.08, 0, y + q, r + 0.13); } R.rod(k, '#7fae9a', 0.018, [0, y + 0.6, r + 0.13], [0, y + h - 0.2, r + 0.13], 8); P.box(k, E.lens, 0.1, h - 0.7, 0.01, -0.1, y + h / 2 + 0.2, r + 0.03); for (let i = 0; i < 9; i++) P.box(k, E.wire, i % 2 ? 0.04 : 0.07, 0.012, 0.006, -0.09, y + 0.65 + i * (h - 0.9) / 8, r + 0.037); g.add(k); }
  { const k = grp(); k.rotation.y = 1.45; R.pipe(k, C.pipe, 0.075, [[0, 0.5, r - 0.05], [0, 0.5, r + 0.5]], 10); R.valve(k, 0, 0.5, r + 0.24, 'z', 0.085); g.add(k); } return g;
}
// an open cargo basket: plate to the knee, mesh of bars over it, pockets for the forks, its slings laid on what came in it
export function basket(w = 3.4, d = 1.5) {
  const g = grp(), c = C.pipeB, H = 1.16, a = w / 2, b = d / 2; P.box(g, C.dark, w - 0.1, 0.04, d - 0.1, 0, 0.2, 0); for (const s of [-1, 1]) { R.beam(g, c, 'x', w, 0, 0.12, s * (b - 0.05), 0.1, 0.2); P.box(g, c, 0.08, 0.2, d, s * (a - 0.04), 0.12, 0); P.box(g, c, 0.3, 0.17, d + 0.02, s * 0.5, 0.115, 0); P.box(g, E.wire, 0.22, 0.1, d + 0.03, s * 0.5, 0.115, 0); }
  for (const s of [-1, 1]) {
    P.box(g, c, w - 0.1, 0.42, 0.025, 0, 0.42, s * (b - 0.04)); P.box(g, c, 0.025, 0.42, d - 0.1, s * (a - 0.04), 0.42, 0); P.box(g, c, w, 0.08, 0.08, 0, H, s * (b - 0.04)); P.box(g, c, 0.08, 0.08, d, s * (a - 0.04), H, 0); P.box(g, c, w, 0.04, 0.05, 0, 0.64, s * (b - 0.04));
    for (let i = 0; i <= 6; i++) P.box(g, c, i % 6 ? 0.05 : 0.1, 0.98, i % 6 ? 0.05 : 0.1, -a + 0.05 + i * (w - 0.1) / 6, 0.67, s * (b - 0.05)); for (let i = 1; i < 3; i++) P.box(g, c, 0.05, 0.98, 0.05, s * (a - 0.05), 0.67, -b + i * d / 3); for (const y of [0.81, 0.96]) { R.rod(g, c, 0.014, [-a + 0.05, y, s * (b - 0.04)], [a - 0.05, y, s * (b - 0.04)], 5); R.rod(g, c, 0.014, [s * (a - 0.04), y, -b + 0.05], [s * (a - 0.04), y, b - 0.05], 5); }
    P.box(g, E.tape, 0.72, 0.2, 0.01, -0.35, 0.44, s * (b - 0.022)); for (let i = 0; i < 5; i++) P.box(g, E.wire, 0.06, 0.1, 0.012, -0.6 + i * 0.12, 0.44, s * (b - 0.02));
    for (const q of [-1, 1]) { const x = q * (a - 0.08), z = s * (b - 0.08); P.box(g, C.walk, 0.172, 0.17, 0.172, x, H + 0.02, z); P.box(g, C.steel, 0.03, 0.17, 0.13, x, H + 0.17, z); K.add(g, new THREE.TorusGeometry(0.055, 0.016, 5, 12), C.steel, x, H + 0.24, z); tube(g, E.wire, [[x, H + 0.27, z], [x * 0.8, H + 0.1, z * 0.75], [x * 0.5, 0.92, z * 0.3], [0.08, 0.93, 0.05]], 0.014, 14, 4); }
  }
  K.add(g, new THREE.TorusGeometry(0.1, 0.02, 6, 14), C.steel, 0.1, 0.93, 0.05, N / 2);
  // a crate, valves on a pallet, tubing tied down
  P.box(g, COL.wood, 1.15, 0.58, 0.95, -a + 0.78, 0.52, 0.03, 0, 0.03); for (const x of [-0.5, 0, 0.5]) P.box(g, COL.woodDark, 0.09, 0.6, 0.99, -a + 0.78 + x, 0.53, 0.03, 0, 0.03); P.box(g, COL.woodDark, 0.8, 0.1, 1.0, 0.05, 0.27, 0); for (const z of [-0.26, 0.26]) { P.cyl(g, C.pipeR, 0.17, 0.17, 0.42, 0.05, 0.5, z, 0, 0, N / 2, 14); for (const s of [-1, 1]) P.cyl(g, C.steel, 0.22, 0.22, 0.05, 0.05 + s * 0.22, 0.5, z, 0, 0, N / 2, 16); P.cyl(g, C.pipeR, 0.09, 0.12, 0.2, 0.05, 0.72, z, 0, 0, 0, 12); K.add(g, new THREE.TorusGeometry(0.13, 0.014, 5, 14), C.dark, 0.05, 0.84, z, N / 2); }
  for (let k = 0; k < 3; k++) for (let i = 0; i < 6 - k; i++) R.rod(g, k % 2 ? C.steel : C.pipe, 0.075, [0.6, 0.3 + k * 0.132, -0.4 + k * 0.077 + i * 0.154], [a - 0.14, 0.3 + k * 0.132, -0.4 + k * 0.077 + i * 0.154], 9, false); return g;
}
// the cabinet for the hose, with a door that has a window in it, and two extinguishers standing in their bracket
function extinguisher(g, x, z, c = E.cabinet) {
  P.cyl(g, c, 0.088, 0.088, 0.44, x, 0.28, z, 0, 0, 0, 16); K.add(g, new THREE.SphereGeometry(0.088, 16, 5, 0, N * 2, 0, N / 2), c, x, 0.5, z); P.cyl(g, E.wire, 0.092, 0.092, 0.03, x, 0.07, z, 0, 0, 0, 16); P.cyl(g, COL.steel, 0.026, 0.03, 0.07, x, 0.61, z, 0, 0, 0, 8); P.box(g, E.wire, 0.03, 0.022, 0.17, x, 0.66, z + 0.04, -0.12); P.box(g, E.wire, 0.026, 0.018, 0.14, x, 0.7, z + 0.03, -0.35); P.box(g, E.lens, 0.11, 0.15, 0.012, x, 0.34, z + 0.083);
  tube(g, E.wire, [[x + 0.03, 0.62, z], [x + 0.12, 0.58, z + 0.02], [x + 0.125, 0.38, z + 0.03], [x + 0.11, 0.2, z + 0.04]], 0.013, 12, 5); P.cyl(g, E.wire, 0.014, 0.024, 0.12, x + 0.11, 0.17, z + 0.04, 0, 0, 0, 8);
}
export function firePoint() {
  const g = grp(), c = E.cabinet, z = 0.2; for (const s of [-0.38, 0.38]) P.box(g, C.steel, 0.07, 0.34, 0.34, s, 0.17, 0); P.box(g, c, 0.95, 0.98, 0.38, 0, 0.82, 0); P.box(g, c, 1.03, 0.04, 0.48, 0, 1.33, 0.02, 0.06); P.box(g, E.wire, 0.89, 0.92, 0.01, 0, 0.82, z - 0.006);
  // the door: a frame round its window, and the hose on its reel seen through it
  for (const s of [-1, 1]) { P.box(g, c, 0.17, 0.89, 0.03, s * 0.36, 0.82, z + 0.012); P.box(g, c, 0.56, 0.2, 0.03, 0, 0.82 + s * 0.345, z + 0.012); } P.box(g, K.S.glass, 0.56, 0.5, 0.01, 0, 0.82, z + 0.002); K.add(g, new THREE.TorusGeometry(0.17, 0.035, 6, 20), '#c9c3ab', 0, 0.82, z + 0.004).scale.z = 0.15; P.cyl(g, E.cabinet, 0.07, 0.07, 0.012, 0, 0.82, z + 0.006, N / 2, 0, 0, 14);
  P.box(g, E.tape, 0.5, 0.11, 0.01, 0, 1.165, z + 0.03); for (let i = 0; i < 4; i++) P.box(g, c, 0.07, 0.065, 0.012, -0.165 + i * 0.11, 1.165, z + 0.031); for (const y of [0.5, 1.14]) P.cyl(g, COL.steel, 0.014, 0.014, 0.1, -0.462, y, z + 0.025, 0, 0, 0, 6); P.box(g, COL.steel, 0.035, 0.13, 0.03, 0.39, 0.84, z + 0.04); P.box(g, COL.steel, 0.1, 0.022, 0.018, 0.36, 0.84, z + 0.058);
  for (const x of [0.66, 0.93]) extinguisher(g, x, 0.02); P.box(g, C.steel, 0.56, 0.05, 0.3, 0.8, 0.03, 0.01); P.box(g, C.steel, 0.56, 0.05, 0.015, 0.8, 0.42, 0.13); P.box(g, C.steel, 0.56, 0.5, 0.02, 0.8, 0.28, -0.13); return g;
}
// a strip light in its sealed case, hung under something: length L along x, its top at y = 0
export function strip(g, x, y, z, along = 'x', L = 0.9) {
  const b = (c, l, h, w, o) => (along === 'x' ? P.box(g, c, l, h, w, x, y + o, z) : P.box(g, c, w, h, l, x, y + o, z)); b(E.davit2, L, 0.05, 0.14, -0.045); b(E.lens, L - 0.06, 0.06, 0.11, -0.095); for (const s of [-1, 1]) along === 'x' ? (P.box(g, E.davit2, 0.05, 0.1, 0.15, x + s * L / 2, y - 0.075, z), P.box(g, C.steel, 0.03, 0.05, 0.05, x + s * L * 0.3, y - 0.01, z)) : (P.box(g, E.davit2, 0.15, 0.1, 0.05, x, y - 0.075, z + s * L / 2), P.box(g, C.steel, 0.05, 0.05, 0.03, x, y - 0.01, z + s * L * 0.3));
}
// a liferaft in its canister: two halves banded together in a cradle, the painter made fast to the deck
export function liferaft() {
  const g = grp(), y = 0.64, prof = [[0, -0.64], [0.2, -0.635], [0.3, -0.6], [0.345, -0.52], [0.355, 0], [0.345, 0.52], [0.3, 0.6], [0.2, 0.635], [0, 0.64]].map(([r, q]) => new THREE.Vector2(r, q)); K.add(g, new THREE.LatheGeometry(prof, 24).rotateZ(-N / 2), E.raft, 0, y, 0);
  for (const s of [-1, 1]) { P.box(g, E.raft, 1.24, 0.05, 0.05, 0, y, s * 0.36); for (const x of [-0.33, 0.33]) P.box(g, COL.steel, 0.05, 0.08, 0.03, x, y, s * 0.39); } for (const x of [-0.33, 0.33]) K.add(g, new THREE.TorusGeometry(0.35, 0.014, 4, 26).scale(1, 1, 2.2), E.wire, x, y, 0, 0, N / 2);
  for (const x of [-0.42, 0.42]) { slab(g, C.steel, [[-0.36, 0.06], [0.36, 0.06], [0.36, 0.52], [0.3, 0.5], [0.2, 0.37], [0, 0.3], [-0.2, 0.37], [-0.3, 0.5], [-0.36, 0.52]], 0.05, x); P.box(g, C.steel, 0.14, 0.05, 0.86, x, 0.035, 0); } for (const s of [-1, 1]) P.box(g, C.steel, 0.84, 0.05, 0.06, 0, 0.09, s * 0.3);
  P.box(g, E.hull, 0.36, 0.16, 0.012, -0.02, y + 0.14, 0.33, -0.42); tube(g, '#c9c3ab', [[0.6, y - 0.1, 0.1], [0.68, 0.4, 0.16], [0.64, 0.14, 0.3], [0.45, 0.08, 0.34]], 0.012, 12, 4); return g;
}
