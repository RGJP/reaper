// The map: the whole island and all the sea a man can get to, painted once while the game loads from the real ground, trees,
// boulders and walls, and drawn from that by the minimap and by the open map (which can be zoomed and dragged about).
import { HALF, SEA } from './world.js';
import { buzz } from './haptics.js';
import { clamp } from './util.js';
import { TOUCH } from './touch.js'; import { PAD, glyphs } from './padkeys.js';
import { Missions } from './missions.js';
import { KINDS, SIGNS, TINTS } from './supplies.js';
import { AT, DOCK, HALL } from './harbour.js';
import { fetchImage } from './files.js';
import { AT as SHIP } from './shrike.js';

export const REACH = HALF + 160; // how far out from the middle there is anything to go to: as far as he can swim (physics.js)
const SPAN = REACH * 2 + 50, ZOOM = 13.5, HOLD = 1000; // metres across the open map before zooming in, how far in it goes
const FONT = 'Bahnschrift, "Roboto Condensed", Arial, sans-serif';
// What the picture of the island takes in, in metres: all the land and what stands in the sea about it. The rest of the square is open water, which the
// picture of the sea shows (a phone need not hold that twice). Whole pairs of squares from the edge of the ground on.
export const BOX = { x0: -1240, x1: 1160, z0: -1560, z1: 1240 };
const PX = 3; // painted pixels to a square of the ground, either way
const TASK = '255,132,0', YELLOW = '#ffe81f', CAMP = '#e8dcbc'; // what there is to do: orange. A marked enemy who is looking for something: yellow
// the sea by how deep it is: metres, then the colour
const DEEP = [[0, 146, 204, 198], [1.5, 92, 174, 186], [5, 50, 128, 160], [10, 32, 94, 134], [16, 23, 70, 108], [30, 15, 48, 80], [62, 8, 28, 52]];
const LINES = [28.4, 53.6, 83.3, 106.4]; // how far out from the shore the bed lies 2, 5, 10 and 15 m down
const FAN = { calm: '22,196,204', wary: '255,222,40', hot: '255,70,44' }, FAN_MAX = 45; // what an enemy sees, on the minimap: going about his business, looking for something, in the fight; and how long a cone gets in a fight, metres
const srgb = (v) => 255 * Math.pow(clamp(v, 0, 1), 1 / 2.2);
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

const SIZE = { truck: 1, heli: 1.35, boat: 1 }, REAL = { truck: 2.7, heli: 4.6, boat: 2.8 }; // vehicles: how big the icon is at the least, against each other; and half of how long they are, in metres
export class TacMap {
  constructor(g, mini, big) {
    this.g = g; this.mini = mini; this.big = big; this.mctx = mini.getContext('2d'); this.bctx = big.getContext('2d');
    this.missions = new Missions(g, big.parentNode); this.point = document.createElement('div'); this.point.id = 'mappoint'; if (!TOUCH) big.parentNode.appendChild(this.point);
    // the airdrop: held for a second, a spot is asked about, and yes drops him there
    this.ask = document.createElement('div'); this.ask.id = 'airdrop'; this.ask.innerHTML = '<b>Airdrop here?</b><div><span data-a="yes">Yes</span><span data-a="no">No</span></div>'; big.parentNode.appendChild(this.ask); this.held = this.spot = null; this.spent = false;
    if (!TOUCH) { addEventListener('mousedown', (e) => { if (e.button === 0 && g.input.locked && !g.input.free && g.hud.mapOpen) this.down(this.cx, this.cy); }); addEventListener('mouseup', (e) => { if (e.button === 0) this.lift(); }); }
    this.view = { x: 0, z: 0, k: 1 }; this.span = 130; this.tick = 0; this.moved = false;
    addEventListener('resize', () => { this.mini._w = 0; this.big._w = 0; });
  }

  // ---------------- painting it, once ----------------
  async build(pace) {
    if (this.g.world.isle) { this.ready(); return; }
    const W = this.g.world, n = Math.round(Math.sqrt(W.heights.length)) - 1, cs = 2 * HALF / n, w = n + 1, all = w * w;
    // the island: every node of the ground
    const lake = new Float32Array(all).fill(-99), murky = new Uint8Array(all), rgb = new Float32Array(all * 3);
    for (let i = 0; i < all * 3; i++) rgb[i] = srgb(W.colors[i]);
    for (const L of W.lakes) {
      if (L.sunk) continue; const r = L.r * 1.75, at = (v) => clamp(Math.round((v + HALF) / cs), 0, n);
      for (let j = at(L.z - r); j <= at(L.z + r); j++) for (let i = at(L.x - r); i <= at(L.x + r); i++) if (W.lakeDist(L, -HALF + i * cs, -HALF + j * cs) < L.r * 1.1) { lake[j * w + i] = L.level; murky[j * w + i] = L.murky ? 1 : 0; }
    }
    const land = await this.raster({ n, cs, h: W.heights, co: W.coast, wide: 2, rgb, lake, murky, box: [BOX.x0, BOX.x1, BOX.z0, BOX.z1].map((v) => (v + HALF) / cs) }, pace, 0.05, 0.5), w1 = land.width, h1 = land.height;
    this.scatter(land, w1, h1, PX / cs); await pace.at(0.6);
    this.land = canvas(w1, h1); const x = this.land.getContext('2d'); x.putImageData(land, 0, 0);
    this.plan(); x.save(); x.scale(PX / cs, PX / cs); x.translate(-BOX.x0, -BOX.z0); this.structures(x, this.works, 1); x.restore();
    this.far = canvas(w1 / 2, h1 / 2); { const f = this.far.getContext('2d'); f.imageSmoothingQuality = 'high'; f.drawImage(this.land, 0, 0, w1 / 2, h1 / 2); } // the same at half the size, for seeing it all at once
    await pace.at(0.75);
    // the sea all round it, on squares twice as wide
    const m = 2 * REACH / (cs * 2), M = m + 1, off = (HALF - REACH) / cs, h = new Float32Array(M * M), co = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = off + i * 2, b = off + j * 2; h[j * M + i] = W.nodeAt(a, b); co[j * M + i] = W.coastAt(-HALF + a * cs, -HALF + b * cs); }
    const sea = await this.raster({ n: m, cs: cs * 2, h, co, wide: 1, hole: [BOX.x0, BOX.x1, BOX.z0, BOX.z1].map((v) => (v + REACH) / (cs * 2)) }, pace, 0.8, 0.95);
    this.sea = canvas(m * PX); this.sea.getContext('2d').putImageData(sea, 0, 0);
  }

  // painted when the game was published (islebake.js): fetched while the rest is loaded, and there well before he can open it
  ready() {
    this.all(); this.plan(); const { isle } = this.g.world, get = (i, again = 3) => { return fetchImage(isle.at(`map${i}.webp`)).catch((e) => { if (!again) throw e; return new Promise((go) => setTimeout(go, 1500)).then(() => get(i, again - 1)); }); };
    Promise.all([0, 1, 2].map((i) => get(i))).then(([land, far, sea]) => { this.land = land; this.far = far; this.sea = sea; this.tick = 0; }, (e) => console.warn('map', e));
  }
  all() { this.solids = new Set(); for (const l of this.g.physics.grid.values()) for (const c of l) this.solids.add(c); }

  // One picture from a grid of heights: lit from the north-west, with contour lines, and water by its depth.
  // wide: how many nodes off the slope of the sea bed is taken, so that both pictures show it alike. hole: leave out what the other picture covers.
  async raster(o, pace, k0, k1) {
    const { n, cs, h, co, rgb, lake, murky, hole, box: [I0, I1, J0, J1] = [0, n, 0, n] } = o, w = n + 1, N = (I1 - I0) * PX, img = new ImageData(N, (J1 - J0) * PX), D = img.data, sh = new Float32Array(w * w), gr = new Float32Array(w * w);
    const at = (i, j) => h[clamp(j, 0, n) * w + clamp(i, 0, n)];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const a = j * w + i, wet = h[a] < SEA && co[a] < 5, q = wet ? o.wide : 1, gx = (at(i + q, j) - at(i - q, j)) / (2 * q * cs), gz = (at(i, j + q) - at(i, j - q)) / (2 * q * cs), g = Math.hypot(gx, gz);
      let s = (0.62 + 0.5 * (gx + gz)) / (0.62 * Math.hypot(1, g));
      if (!wet) s += clamp((h[a] - (at(i - 4, j) + at(i + 4, j) + at(i, j - 4) + at(i, j + 4)) / 4) * 0.035, -0.16, 0.16); // ridges stand out, hollows lie in shade
      sh[a] = clamp(s, 0.5, 1.45); gr[a] = g;
    }
    for (let j = J0; j < J1; j++) {
      for (let i = I0; i < I1; i++) {
        if (hole && i >= hole[0] + 2 && i < hole[1] - 2 && j >= hole[2] + 2 && j < hole[3] - 2) continue;
        const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
        const L = lake ? Math.max(lake[a], lake[b], lake[c], lake[d]) : -99, mud = L > -90 && (murky[a] || murky[b] || murky[c] || murky[d]);
        for (let v = 0; v < PX; v++) for (let u = 0; u < PX; u++) {
          const fx = (u + 0.5) / PX, fz = (v + 0.5) / PX, A = (1 - fx) * (1 - fz), B = fx * (1 - fz), C = (1 - fx) * fz, E = fx * fz;
          const y = h[a] * A + h[b] * B + h[c] * C + h[d] * E, s = sh[a] * A + sh[b] * B + sh[c] * C + sh[d] * E, out = co[a] * A + co[b] * B + co[c] * C + co[d] * E;
          const px = i * PX + u, pz = j * PX + v, p = ((pz - J0 * PX) * N + px - I0 * PX) * 4; let r, g, bl;
          if ((out < 5 && y < SEA) || !rgb) {
            const deep = Math.max(0, SEA - y); let t = 1; while (t < DEEP.length - 1 && deep > DEEP[t][0]) t++;
            const P = DEEP[t - 1], Q = DEEP[t], k = clamp((deep - P[0]) / (Q[0] - P[0]), 0, 1), lit = 1 + (s - 1) * 0.6;
            r = (P[1] + (Q[1] - P[1]) * k) * lit; g = (P[2] + (Q[2] - P[2]) * k) * lit; bl = (P[3] + (Q[3] - P[3]) * k) * lit;
            for (const l of LINES) { const q = Math.abs(out + l); if (q < 1) { const e = (1 - q) * 0.3; r += (170 - r) * e; g += (215 - g) * e; bl += (235 - bl) * e; } }
            if (deep < 0.35) { const e = 0.55 * (1 - deep / 0.35); r += (240 - r) * e; g += (246 - g) * e; bl += (240 - bl) * e; } // the surf
          } else if (y < L) {
            const k = Math.min(1, (L - y) / 1.6); if (mud) { r = 98 - 40 * k; g = 122 - 38 * k; bl = 88 - 28 * k; } else { r = 104 - 66 * k; g = 178 - 62 * k; bl = 200 - 38 * k; }
          } else {
            const e = s * 1.08 * (0.965 + (Math.imul((px * 7919 + pz * 104729) ^ (px * pz + (pz << 9)), 668265263) >>> 27) / 31 * 0.07); // (a little grain)
            r = rgb[a * 3] * A + rgb[b * 3] * B + rgb[c * 3] * C + rgb[d * 3] * E; g = rgb[a * 3 + 1] * A + rgb[b * 3 + 1] * B + rgb[c * 3 + 1] * C + rgb[d * 3 + 1] * E; bl = rgb[a * 3 + 2] * A + rgb[b * 3 + 2] * B + rgb[c * 3 + 2] * C + rgb[d * 3 + 2] * E;
            const m = (r + g + bl) / 3; r = (m + (r - m) * 1.18) * e; g = (m + (g - m) * 1.18) * e; bl = (m + (bl - m) * 1.18) * e;
            const G = gr[a] * A + gr[b] * B + gr[c] * C + gr[d] * E, f = Math.round(y / 8); // a contour line every 8 m, a stronger one every 40
            if (G > 0.04 && f > 0) { const q = Math.abs(y - f * 8) / G; if (q < 0.8) { const z = (1 - q / 0.8) * (f % 5 ? 0.3 : 0.6); r += (74 - r) * z; g += (56 - g) * z; bl += (40 - bl) * z; } }
          }
          D[p] = r; D[p + 1] = g; D[p + 2] = bl; D[p + 3] = 255;
        }
      }
      if (j % 16 === 15) await pace.at(k0 + (k1 - k0) * j / n);
    }
    return img;
  }

  // the roads, then every boulder and tree as it stands, each with its shadow (q: pixels to the metre)
  scatter(img, N, NY, q) {
    const D = img.data, W = this.g.world, at = (v) => (v - BOX.x0) * q, az = (v) => (v - BOX.z0) * q;
    const mix = (x, y, r, g, b, k) => { if (x < 0 || y < 0 || x >= N || y >= NY || k <= 0) return; const p = (y * N + x) * 4; D[p] += (r - D[p]) * k; D[p + 1] += (g - D[p + 1]) * k; D[p + 2] += (b - D[p + 2]) * k; };
    const road = new Map(); // pixel -> how far it is from the middle of the road
    for (const [pax, paz, bx, bz] of W.paths) {
      const x0 = at(pax), y0 = az(paz), dx = at(bx) - x0, dy = az(bz) - y0, l = Math.hypot(dx, dy) || 1, R = 5;
      for (let t = 0; t <= l; t++) { const x = x0 + dx * t / l, y = y0 + dy * t / l; for (let j = Math.floor(y - R); j <= y + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) { const d = Math.hypot(i + 0.5 - x, j + 0.5 - y), k = j * N + i; if (d < R && i >= 0 && j >= 0 && i < N && j < NY && !(road.get(k) <= d)) road.set(k, d); } }
    }
    for (const [k, d] of road) { const x = k % N, y = (k / N) | 0; if (d < 2.7) mix(x, y, 214, 194, 150, 0.82 * Math.min(1, 3.4 - d)); else mix(x, y, 58, 46, 30, 0.42 * clamp(4.4 - d, 0, 1)); }
    // a round thing, rx by ry pixels, lit from the north-west
    const blob = (x, y, rx, ry, c, k) => { for (let j = Math.floor(y - ry - 1); j <= y + ry + 1; j++) for (let i = Math.floor(x - rx - 1); i <= x + rx + 1; i++) { const u = (i + 0.5 - x) / rx, v = (j + 0.5 - y) / ry, d = Math.hypot(u, v), e = c ? 1 - (u + v) * 0.34 : 0; mix(i, j, c ? c[0] * e : 0, c ? c[1] * e : 0, c ? c[2] * e : 0, k * clamp((1 - d) * Math.min(rx, ry) + 0.5, 0, 1)); } };
    this.all();
    const rocks = [...this.solids].filter((c) => c.type === 'rock' && !c.shell), size = (t) => (t.type === 'dead' ? 1 : t.type === 'pine' ? 1.9 : t.type === 'round' ? 2.3 : 1.2) * (t.s || 1) * q;
    for (const c of rocks) blob(at((c.minX + c.maxX) / 2) + 1, az((c.minZ + c.maxZ) / 2) + 1, (c.maxX - c.minX) / 2 * q, (c.maxZ - c.minZ) / 2 * q, null, 0.35);
    for (const c of rocks) if (c.maxY > SEA) blob(at((c.minX + c.maxX) / 2), az((c.minZ + c.maxZ) / 2), (c.maxX - c.minX) / 2 * q, (c.maxZ - c.minZ) / 2 * q, c.earth ? [112, 124, 80] : [150, 146, 138], 0.9);
    for (const t of W.trees) { const r = size(t); blob(at(t.x) + r * 0.5, az(t.z) + r * 0.5, r, r, null, 0.34); }
    for (const t of W.trees) { const r = size(t), c = t.folCol; blob(at(t.x), az(t.z), r, r, c && c.isColor ? [srgb(c.r) * 0.86, srgb(c.g) * 0.86, srgb(c.b) * 0.86] : [104, 112, 70], 0.88); }
  }

  // everything built, as outlines in metres: one set for the picture, and one for each place, to be drawn sharp when zoomed in on it
  plan() {
    const W = this.g.world, set = () => ({ shade: new Path2D(), deck: new Path2D(), low: new Path2D(), wall: new Path2D(), roof: new Path2D(), ridge: new Path2D(), under: new Path2D() });
    this.works = set(); this.places = W.pois.map((p) => ({ x: p.x, z: p.z, r: (p.half || p.r) + 26, set: set() }));
    const into = (x, z, f) => { f(this.works); for (const p of this.places) if (Math.abs(x - p.x) < p.r && Math.abs(z - p.z) < p.r) f(p.set); };
    const box = (k, b, o = 0) => into((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, (s) => s[k].rect(b.minX + o, b.minZ + o, b.maxX - b.minX, b.maxZ - b.minZ));
    for (const d of W.decks || []) if (d.y > SEA) box('deck', d); // (not the floors of what is under the sea)
    for (const c of this.solids) {
      if (c.type === 'rock' || c.kind === 'tree' || c.kind === 'vehicle' || !(c.maxY > SEA + 0.3)) continue;
      const round = c.type === 'cyl', x = round ? c.x : (c.minX + c.maxX) / 2, z = round ? c.z : (c.minZ + c.maxZ) / 2; if (!(Math.abs(x) < HALF && Math.abs(z) < HALF)) continue;
      const low = Math.max(SEA, W.floorAt(x, z)), up = c.maxY - low; if (up < 0.45 || c.minY > low + 2.6) continue;
      if (W.houses.some((h) => !h.deep && x > h.minX + 0.3 && x < h.maxX - 0.3 && z > h.minZ + 0.3 && z < h.maxZ - 0.3)) continue; // (furniture: the roof is over it)
      const k = up < 1.35 ? 'low' : 'wall';
      if (round) { if (c.r > 0.25 && c.r < 9) into(x, z, (s) => { s[k].moveTo(x + c.r, z); s[k].arc(x, z, c.r, 0, 7); if (k === 'wall') { s.shade.moveTo(x + c.r + 1, z + 1); s.shade.arc(x + 1, z + 1, c.r, 0, 7); } }); }
      else if ((c.maxX - c.minX) * (c.maxZ - c.minZ) < 90) { box(k, c); if (k === 'wall') box('shade', c, 1); }
    }
    for (const h of W.houses) {
      if (h.deep) { box('under', h); continue; } // (seen only from down there)
      box('shade', h, 1.6); box('roof', h); const wide = h.maxX - h.minX > h.maxZ - h.minZ, x = (h.minX + h.maxX) / 2, z = (h.minZ + h.maxZ) / 2;
      into(x, z, (s) => { if (wide) { s.ridge.moveTo(h.minX, z); s.ridge.lineTo(h.maxX, z); } else { s.ridge.moveTo(x, h.minZ); s.ridge.lineTo(x, h.maxZ); } });
    }
    this.solids = null;
  }
  // (x: drawing in metres)
  structures(x, s, thin) {
    x.fillStyle = 'rgba(0,0,0,0.36)'; x.fill(s.shade); x.fillStyle = '#b9b2a2'; x.fill(s.deck); x.fillStyle = '#a3936c'; x.fill(s.low); x.fillStyle = '#4b4842'; x.fill(s.wall);
    x.fillStyle = '#e4dcc8'; x.fill(s.roof); x.strokeStyle = '#35302a'; x.lineWidth = 0.6 * thin; x.stroke(s.roof); x.strokeStyle = 'rgba(70,58,44,0.5)'; x.lineWidth = 0.4 * thin; x.stroke(s.ridge);
  }

  // ---------------- the open map: where it looks ----------------
  size(c) { if (!c._w) { c._w = c.clientWidth; c._h = c.clientHeight; const ui = c === this.mini ? this.g._ui || 1 : 1; c._d = Math.min((devicePixelRatio || 1) * ui, c === this.mini ? 3 : 2); if (c._w) { c.width = Math.round(c._w * c._d); c.height = Math.round(c._h * c._d); } } return c._w > 0; }
  scale() { return Math.min(this.big._w, this.big._h) / SPAN * this.view.k; } // screen pixels to the metre
  hold() { const v = this.view, s = this.scale(), hold = (c, px) => { const m = Math.max(0, SPAN / 2 - px / s / 2); return clamp(c, -m, m); }; v.k = clamp(v.k, 1, ZOOM); v.x = hold(v.x, this.big._w); v.z = hold(v.z, this.big._h); this.moved = true; }
  open() {
    this.openedAt = performance.now() / 1000; this.unask(); this.held = null; this.spent = false; this.big._w = 0; this.size(this.big); const p = this.g.player.pos; this.view.x = p.x; this.view.z = p.z; this.hold(); this.cx = this.big._w / 2; this.cy = this.big._h / 2; this.missions.open(); }
  // what is under a point of the screen
  at(px, py) { const s = this.scale(), r = this.big.getBoundingClientRect(); return { x: this.view.x + (px - r.left - r.width / 2) / s, z: this.view.z + (py - r.top - r.height / 2) / s }; }
  pan(dx, dy) { const s = this.scale(); this.view.x -= dx / s; this.view.z -= dy / s; this.hold(); }
  // closer or further, whatever lies under that point staying there
  zoom(k, px, py) { const a = this.at(px, py); this.view.k = clamp(this.view.k * k, 1, ZOOM); const b = this.at(px, py); this.view.x += a.x - b.x; this.view.z += a.z - b.z; this.hold(); }

  // the mouse moves a pointer over the open map, pushing the map along at its edge; the wheel brings it closer
  steer(input) {
    if (TOUCH || !this.size(this.big)) return; const W = this.big._w, H = this.big._h, x = this.cx + input.dx, y = this.cy + input.dy;
    this.cx = clamp(x, 0, W); this.cy = clamp(y, 0, H); if (x !== this.cx || y !== this.cy) this.pan(this.cx - x, this.cy - y);
    this.point.style.transform = `translate(${this.cx}px, ${this.cy}px)`;
    if (input.wheel) { if (this.missions.hit(this.cx, this.cy)) this.missions.el.scrollTop += input.wheel * 60; else this.zoom(Math.pow(1.3, -input.wheel), this.cx, this.cy); input.wheel = 0; }
    if (this.held && Math.hypot(this.cx - this.held.x, this.cy - this.held.y) > 14) this.held.t = -1e9; // moved off it: neither a click nor a hold
  }
  // A finger or the button going down on the map, and coming up again: short, it is a tap; held, an airdrop.
  down(x, y) { this.spent = false; this.held = { x, y, t: performance.now() }; }
  lift() { const h = this.held; this.held = null; if (this.spent) { this.spent = false; return; } if (h && this.g.hud.mapOpen && (this.spot ? h.t > 0 : performance.now() - h.t < 400)) this.press(h.x, h.y); }
  letGo() { this.held = null; }
  holding() { // how much of that second has gone by
    const h = this.held; if (!h || h.t < 0 || this.spot || this.barred || this.missions.hit(h.x, h.y) || !this.g.player.alive) return 0;
    const p = this.at(h.x, h.y); if (this.g.world.pois.some((q) => q.sea && !(q.base.won && !q.base.again && q.held) && Math.hypot(p.x - q.x, p.z - q.z) < 110)) { if (performance.now() - h.t > 450 && !h.told) { h.told = true; this.g.hud.toast('No airdrop out at sea. Go in by boat, or swim', 3); } return 0; }
    return Math.max(Math.abs(p.x), Math.abs(p.z)) > REACH - 30 ? 0 : clamp((performance.now() - h.t) / HOLD, 0, 1);
  }
  asking() { const h = this.held; this.spot = this.at(h.x, h.y); this.held = null; this.spent = true; this.ask.classList.add('on'); this.moved = true; this.g.audio.click(); buzz(25, { kind: 'tap', pri: 1 }); }
  unask() { this.spot = null; this.ask.classList.remove('on'); this.moved = true; }
  answer(px, py) {
    const e = [...this.ask.querySelectorAll('[data-a]')].find((q) => { const r = q.getBoundingClientRect(); return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom; }), p = this.spot; if (!e) return; // (it waits for one or the other)
    this.g.audio.click(); this.unask(); if (e.dataset.a === 'yes' && this.g.player.alive && !this.g.campaign.fighting) { this.g.hud.toggleMap(); this.g.player.airdrop(p.x, p.z); }
  }
  // Nobody is flown out of a fight: no airdrop until it is over, and the line under the map says so.
  bar() {
    const no = this.g.campaign.fighting, b = this.line || (this.line = this.big.parentNode.querySelector('.hint b')); if (no === !!this.barred || !b) return; this.barred = no; this.moved = true;
    if (no) { this.tip = b.textContent; b.textContent = 'No airdrop while you are in combat'; b.style.color = '#ff6a58'; this.held = null; if (this.spot) this.unask(); } else { b.textContent = this.tip; b.style.color = ''; }
  }
  // the line under it, for what he plays with
  hint() {
    if (TOUCH) return; const e = this.big.parentNode.querySelector('.hint'); this.keys = this.keys || e.innerHTML; if (this.barred) this.line.textContent = this.tip;
    e.innerHTML = PAD.on ? glyphs('<b>Airdrop: hold {A} on a spot for 1 second</b><br>{A} a site for its mission · {LT} {RT} zoom · {RS} drag · {Y} missions · {B} close') : this.keys; this.line = null; this.barred = false;
  }
  // A tap or a click: on the missions, or on a site to read about it; anywhere else on the map closes it.
  press(px, py) {
    if (this.spot) { this.answer(px, py); return; }
    const M = this.missions; this.moved = true; if (M.hit(px, py)) { M.press(px, py); return; }
    const p = this.at(px, py), s = this.scale(); let best = null, bd = 1;
    for (const b of this.g.campaign.bases) { const d = Math.hypot(b.poi.x - p.x, b.poi.z - p.z) * s / Math.max(24, b.poi.half * 1.2 * s); if (d < bd) { bd = d; best = b; } }
    if (best) M.select(best); else this.g.hud.toggleMap();
  }

  // ---------------- every frame ----------------
  update(open) {
    const p = this.g.player; this.tick++;
    if (this.tick % 3 === 0 && this.size(this.mini)) {
      const want = p.riding ? (p.ride.heli ? 400 : 260) : p.swimming ? 190 : 130; this.span += (want - this.span) * 0.08; // (further round when he is moving fast)
      this.draw(this.mctx, this.mini, p.pos.x, p.pos.z, this.mini._w / this.span, false);
    }
    if (open) this.bar(); if (!open) this.held = null; else { const k = this.holding(); if (k > 0) this.moved = true; if (k >= 1) this.asking(); }
    if (open && this.tick % 20 === 0) this.missions.draw();
    if (open && (this.moved || this.tick % 2 === 0) && this.size(this.big)) { this.moved = false; this.draw(this.bctx, this.big, this.view.x, this.view.z, this.scale(), true); }
  }

  draw(ctx, el, cx, cz, s, full) {
    const g = this.g, C = g.campaign, u = full ? Math.max(1, g._ui || 1) : 1, W = el._w / u, H = el._h / u, d = el._d * u, t = performance.now() / 1000, X = (x) => (x - cx) * s + W / 2, Y = (z) => (z - cz) * s + H / 2, seen = (x, y, m = 20) => x > -m && y > -m && x < W + m && y < H + m;
    s /= u; // (on a big screen the signs and names of the open map grow with the rest of the interface)
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#071019'; ctx.fillRect(0, 0, W, H); if (!this.sea) return;
    ctx.imageSmoothingEnabled = true; ctx.drawImage(this.sea, X(-REACH), Y(-REACH), 2 * REACH * s, 2 * REACH * s); ctx.drawImage(s * d < 0.75 ? this.far : this.land, X(BOX.x0), Y(BOX.z0), (BOX.x1 - BOX.x0) * s, (BOX.z1 - BOX.z0) * s);
    // (a ship that has gone down is not on it any more: over her lies a piece of the sea beside her)
    const ship = g.world.ship, down = ship && ship.down; if (down) { const m = s * d < 0.75 ? this.far : this.land, k = m.width / (BOX.x1 - BOX.x0), x0 = SHIP.x - 24, z0 = SHIP.z - 78, q = 150; ctx.drawImage(m, (x0 - 54 - BOX.x0) * k, (z0 - BOX.z0) * k, 48 * k, q * k, X(x0), Y(z0), 48 * s, q * s); }
    if (s * d > 1.9) for (const p of this.places) if (!(down && Math.hypot(p.x - SHIP.x, p.z - SHIP.z) < 60) && seen(X(p.x), Y(p.z), p.r * s)) { ctx.save(); ctx.translate(X(0), Y(0)); ctx.scale(s, s); this.structures(ctx, p.set, 0.7); if (this.g.world.below(this.g.player.pos)) { ctx.fillStyle = 'rgba(38,42,46,0.94)'; ctx.fill(p.set.under); ctx.strokeStyle = '#c9b98a'; ctx.lineWidth = 0.5; ctx.stroke(p.set.under); } ctx.restore(); }
    this.hall(ctx, X, Y, s);
    if (full) { ctx.strokeStyle = 'rgba(225,240,245,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(X(-REACH), Y(-REACH), 2 * REACH * s, 2 * REACH * s); } // the edge of the world
    // off the edge, a mark is held at the rim and points the way
    const rim = (x, y, m) => { const kx = Math.abs(x - W / 2) / (W / 2 - m), ky = Math.abs(y - H / 2) / (H / 2 - m), k = Math.max(kx, ky); return k <= 1 ? { x, y, a: null } : { x: W / 2 + (x - W / 2) / k, y: H / 2 + (y - H / 2) / k, a: Math.atan2(y - H / 2, x - W / 2) }; };
    const notch = (q, r, c) => { if (q.a === null) return; ctx.fillStyle = c; ctx.beginPath(); for (const [e, l] of [[0, r + 6], [0.55, r + 1], [-0.55, r + 1]]) ctx.lineTo(q.x + Math.cos(q.a + e) * l, q.y + Math.sin(q.a + e) * l); ctx.closePath(); ctx.fill(); };
    const focus = C.focus(), cur = C.current(), lit = cur || focus;

    // vehicles as they stand, seen from above, at their own size once that is more than the icon's. Where several of a kind
    // stand so close that they would run into one heap, one stands for them. (Before the sites: their marks lie on top.)
    { const least = full ? 10 : 8, put = [];
      for (const v of C.vehicles) {
        const x = X(v.pos.x), y = Y(v.pos.z), kind = v.heli ? 'heli' : v.boat ? 'boat' : 'truck'; if (v === g.player.ride || v.dead || v.manned || !full && this.hunting(v) || !seen(x, y)) continue; const r = Math.max(least * SIZE[kind], REAL[kind] * s);
        if (put.some((q) => q[2] === kind && Math.hypot(q[0] - x, q[1] - y) < r * 1.05)) continue; put.push([x, y, kind]); this.craft(ctx, kind, x, y, v.yaw || 0, r / 10);
      } }
    for (const b of C.bases) {
      const x = X(b.poi.x), y = Y(b.poi.z), h = (b.poi.half + 4) * s, r = full ? 8 : 5; if (!seen(x, y, h + 30)) continue;
      if (!b.cleared) { ctx.fillStyle = 'rgba(210,45,30,0.16)'; ctx.fillRect(x - h, y - h, h * 2, h * 2); ctx.strokeStyle = 'rgba(235,70,45,0.8)'; ctx.lineWidth = 1.2; ctx.strokeRect(x - h, y - h, h * 2, h * 2); }
      if (b !== lit) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fillStyle = b.won && !b.again ? '#5f9a5a' : '#c8402c'; ctx.fill(); ctx.strokeStyle = '#f1efe4'; ctx.lineWidth = 1.5; ctx.stroke(); } // (green: that mission is done; a red square round it all the same means they are back)
      if (full && b === this.missions.sel) { const q = 15; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.beginPath(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x + i * q, y + j * (q - 6)); ctx.lineTo(x + i * q, y + j * q); ctx.lineTo(x + i * (q - 6), y + j * q); } ctx.stroke(); }
    }
    // sea mines
    if (g.mines && s > 0.32) { const r = clamp(s * 1.1, 1.3, 4); ctx.fillStyle = '#14181a'; ctx.strokeStyle = 'rgba(255,120,95,0.95)'; ctx.lineWidth = 1; for (const m of g.mines.list) { const x = X(m.x), y = Y(m.z); if (seen(x, y, 6)) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); } } }
    // the friendly posts: green, and by name
    for (const p of g.world.pois) if (p.cp) {
      const x = X(p.x), y = Y(p.z), h = (p.half + 3) * s, r = full ? 8 : 5; if (!seen(x, y, h + 60)) continue; ctx.fillStyle = 'rgba(60,200,110,0.18)'; ctx.fillRect(x - h, y - h, h * 2, h * 2); ctx.strokeStyle = 'rgba(80,225,130,0.9)'; ctx.lineWidth = 1.4; ctx.strokeRect(x - h, y - h, h * 2, h * 2);
      if (full || s < 0.7) { ctx.beginPath(); ctx.rect(x - r, y - r * 0.72, r * 2, r * 1.44); ctx.fillStyle = '#2f9e58'; ctx.fill(); ctx.strokeStyle = '#eafff0'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.72); ctx.lineTo(x + r, y + r * 0.72); ctx.moveTo(x + r, y - r * 0.72); ctx.lineTo(x - r, y + r * 0.72); ctx.lineWidth = 1; ctx.stroke(); }
    }
    for (const c of C.camps) { const x = X(c.x), y = Y(c.z), r = full ? 6 : 4.5; if (!seen(x, y)) continue; ctx.fillStyle = CAMP; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r * 0.8); ctx.lineTo(x - r, y + r * 0.8); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#14181a'; ctx.lineWidth = 1; ctx.stroke(); }

    if (full) this.names(ctx, X, Y, s, W, H, seen, d);

    const bk = g.player.bike;
    if (bk && bk !== g.player.ride && g.player.alive) this.craft(ctx, 'bike', X(bk.pos.x), Y(bk.pos.z), bk.yaw || 0, Math.max(full ? 9.5 : 7.5, 1.1 * s) / 10);

    // a man: a dot with a wedge showing which way he faces
    const R = full ? 3.4 : 1.8, Q = full ? 4 : 2.6, man = (x, y, yaw, col, a = 1) => {
      const ax = -Math.sin(yaw), ay = -Math.cos(yaw); ctx.globalAlpha = a * 0.6; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, R + (full ? 1.2 : 0.8), 0, 7); ctx.fill(); ctx.globalAlpha = a; ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x + ax * (R + Q), y + ay * (R + Q)); ctx.lineTo(x - ay * R, y + ax * R); ctx.lineTo(x + ay * R, y - ax * R); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    };
    if (g.allies) for (const m of g.allies) if (m.on) man(X(m.pos.x), Y(m.pos.z), m.yaw, '#5fe08c');
    if (g.k9 && g.k9.on && !g.player.riding) { const x = X(g.k9.pos.x), y = Y(g.k9.pos.z); if (seen(x, y)) { ctx.fillStyle = '#8fe0c8'; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, full ? 2.6 : 2.1, 0, 7); ctx.fill(); ctx.stroke(); } }
    if (g.mate && g.mate.on && !g.player.riding) man(X(g.mate.pos.x), Y(g.mate.pos.z), g.mate.yaw, '#8fe0c8');
    if (!full) this.enemies(ctx, X, Y, s, seen, man, t);
    // marked enemies stay on the map until they are dead. Steady red: going about his business. Yellow: investigating
    // something. Red and slowly flashing: alerted, in the fight.
    const flash = (t * 1000) % 1200 < 700;
    if (full) for (const b of g.recon.marks.keys()) if (b.alive) { const hot = b.state === 'combat'; man(X(b.pos.x), Y(b.pos.z), b.yaw, b.state === 'calm' || hot ? '#e8432c' : YELLOW, hot && !flash ? 0.22 : 1); }
    // enemies heard firing and not marked: where the shots came from, ringed, full for 3 s, then fading out over the next 5
    for (const [b, sh] of g.recon.shots) {
      const age = g.time - sh.t; if (!b.alive || age > 8) { g.recon.shots.delete(b); continue; } if (full && g.recon.marks.has(b)) continue; // tracked already
      const at = full ? sh : b.pos, x = X(at.x), y = Y(at.z), k = age < 3 ? 1 : 1 - (age - 3) / 5; if (full) man(x, y, sh.yaw, '#ff3b26', k); // (on the minimap he is there anyway: only the ring)
      ctx.globalAlpha = k; ctx.strokeStyle = '#ff3b26'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, R + 3.5 + (age < 0.4 ? (0.4 - age) * 10 : 0), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // alarm posts of the bases he has been close to: a red bell while it works, grey and struck through once shot out
    if (C.alarms && (!full || s > 0.45)) for (const a of C.alarms.list) {
      if (!a.base.scouted || a.base.cleared || C.alarms.sunk(a.base)) continue; const x = X(a.pos.x), y = Y(a.pos.z); if (!seen(x, y)) continue;
      this.bell(ctx, x, y, full ? 0.85 : 0.52, a.dead);
    }

    const me = g.player, mx = X(me.pos.x), my = Y(me.pos.z);
    // the active mission from afar, and each task left to do at the site he is at.
    if (lit && me.alive) {
      const there = focus && C.dist(focus) < focus.poi.half + 25, marks = there ? focus.tasks.filter((k) => !k.done).map((k) => (k.kind === 'boss' ? focus.boss : k.goal || k.pos)) : [lit.poi];
      if (there && cur && cur !== focus) marks.push(cur.poi);
      for (const p of marks) {
        if (!p) continue; const lv = this.storey(p, me.pos), q = rim(X(p.x), Y(p.z), full ? 16 : 9), r = lv ? (full ? 10 : 7) : full ? 4.5 : 2.5; // (a small plain orange dot, with a thin dark edge to stand out on any ground)
        if (lv) { // on another floor: a ring with an arrow in it, up or down
          const h = r * 0.56, v = -lv; ctx.fillStyle = 'rgba(12,16,18,0.82)'; ctx.beginPath(); ctx.arc(q.x, q.y, r + 0.6, 0, 7); ctx.fill(); ctx.strokeStyle = `rgb(${TASK})`; ctx.lineWidth = full ? 2 : 1.6; ctx.beginPath(); ctx.arc(q.x, q.y, r - 0.6, 0, 7); ctx.stroke();
          ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(q.x, q.y - v * h); ctx.lineTo(q.x, q.y + v * h); ctx.moveTo(q.x - h * 0.75, q.y + v * h * 0.25); ctx.lineTo(q.x, q.y + v * h); ctx.lineTo(q.x + h * 0.75, q.y + v * h * 0.25); ctx.stroke(); notch(q, r + 2, `rgb(${TASK})`); continue;
        }
        ctx.fillStyle = `rgb(${TASK})`; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = full ? 1.2 : 0.8; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 7); ctx.fill(); ctx.stroke(); notch(q, r + 3, `rgb(${TASK})`);
      }
    }

    if (!full && g.settings.supplies !== false && g.supplies && !g.world.below(me.pos)) this.stocks(ctx, X, Y, W, H, rim, notch, me.pos);
    this.me(ctx, rim(mx, my, full ? 20 : 0), me.yaw, full, notch);
    if (full) { // the ring that closes while a spot is held, and the spot itself while it is asked about
      const k = this.holding(), r = this.big.getBoundingClientRect(), q = this.spot ? { x: X(this.spot.x), y: Y(this.spot.z) } : k > 0.12 ? { x: this.held.x - r.left, y: this.held.y - r.top } : null;
      if (q) { const R = 34; ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, 7); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (this.spot ? 1 : k)); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, 7); ctx.fill(); }
    }
    if (full) this.margin(ctx, W, H);
  }

  // the sign for water, food or rest, in its own muted colour with a dark edge
  sign(ctx, kind, x, y, size, a = 1) {
    const p = (this.signs ||= {})[kind] ||= new Path2D(SIGNS[kind]), k = size / 16; ctx.save(); ctx.globalAlpha = a; ctx.translate(x - size / 2, y - size / 2); ctx.scale(k, k); ctx.lineJoin = 'round'; ctx.lineWidth = 2.6 / k; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.stroke(p); ctx.fillStyle = TINTS[kind]; ctx.fill(p); ctx.restore();
  }
  // Water, food and rest on the minimap: a pin whose point is on the very spot, its sign to one side (each kind to its own, so that they never cover one
  // another or the man himself), pale where he has had it already. Of what he has not got, the nearest within 300 m is held at the rim when it is further
  // off than the map shows, pointing the way.
  stocks(ctx, X, Y, W, H, rim, notch, at) {
    const S = this.g.supplies, R = 6.5, put = [], LEAN = { water: [-0.75, -0.66], food: [0.75, -0.66], rest: [0, 1] };
    const badge = (kind, x, y) => { ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = 'rgba(10,15,18,0.9)'; ctx.fill(); ctx.strokeStyle = TINTS[kind]; ctx.lineWidth = 1.2; ctx.stroke(); this.sign(ctx, kind, x, y, 8.6, ctx.globalAlpha); };
    for (const kind of KINDS) {
      const has = S.has(kind), [lx, ly] = LEAN[kind]; let near = null, d = 300, shown = false; ctx.globalAlpha = has ? 0.5 : 1;
      for (const q of S.spots) if (q.kind === kind) {
        const x = X(q.x), y = Y(q.z); if (x < 2 || y < 2 || x > W - 2 || y > H - 2) { const l = Math.hypot(q.x - at.x, q.z - at.z); if (!has && l < d) { d = l; near = q; } continue; }
        const bx = clamp(x + lx * 14, R + 1, W - R - 1), by = clamp(y + ly * 14, R + 1, H - R - 1); shown = true;
        for (const [c, w] of [['rgba(0,0,0,0.8)', 3.2], [TINTS[kind], 1.5]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(bx, by); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, w * 0.5 + 1.1, 0, 7); ctx.fill(); } badge(kind, bx, by);
      }
      if (near && !shown) {
        const q = rim(X(near.x), Y(near.z), R + 2.5); for (const o of put) if (Math.hypot(o.x - q.x, o.y - q.y) < R * 2 + 2) { const up = Math.abs(q.x - W / 2) > Math.abs(q.y - H / 2), k = up ? 'y' : 'x', mid = (up ? H : W) / 2; q[k] = o[k] + (o[k] > mid ? -1 : 1) * (R * 2 + 2); } // (two the same way: side by side along the rim)
        put.push(q); notch(q, R, TINTS[kind]); badge(kind, q.x, q.y);
      }
    }
    ctx.globalAlpha = 1;
  }
  // Every place by its name, in small letters beside its mark: on whichever side covers least of the other names, the marks and the parked vehicles.
  names(ctx, X, Y, s, W, H, seen, d) { // (d: the screen's own pixels to one of these: under eleven of them no letter is clear, which is what an ordinary monitor would get)
    const g = this.g, C = g.campaign, big = Math.max(clamp(6.9 + (this.view.k - 1) * 1.3, 6.9, 9.5), 11 / d), T = big + 0.6, marks = [], put = []; this.wide ||= new Map();
    ctx.font = `bold ${big}px Arial, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const sites = g.world.pois.map((p) => ({ p, x: X(p.x), y: Y(p.z), r: p.type === 'base' || p.cp ? 8 : p.type === 'camp' || C.camps.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 30) ? 6 : 2.5, rank: p.cp ? 0 : p.type === 'base' ? 1 : 2 })).filter((q) => seen(q.x, q.y, 120));
    const have = new Map(), sup = g.settings.supplies !== false && g.supplies; if (sup) for (const q of sup.spots) { if (!have.has(q.place)) have.set(q.place, []); if (!have.get(q.place).includes(q.kind)) have.get(q.place).push(q.kind); if (q.lake && seen(X(q.x), Y(q.z), 120)) sites.push({ p: q.lake, x: X(q.x), y: Y(q.z), r: 2.5, rank: 2.5 }); } // (what is to be had at each: its signs stand behind the name)
    sites.sort((a, b) => a.rank - b.rank); const tall = big * 1.35, step = tall * 1.12;
    for (const q of sites) marks.push([q.x - q.r, q.y - q.r, q.x + q.r, q.y + q.r, 3]);
    for (const v of C.vehicles) if (v !== g.player.ride && !v.dead && !v.manned) { const x = X(v.pos.x), y = Y(v.pos.z); marks.push([x - 8, y - 8, x + 8, y + 8, 1]); }
    { const p = g.player.pos, x = X(p.x), y = Y(p.z); marks.push([x - 10, y - 10, x + 10, y + 10, 4]); }
    for (const q of sites) if (q.r < 3) { ctx.beginPath(); ctx.arc(q.x, q.y, 1.7, 0, 7); ctx.stroke(); ctx.fillStyle = '#f4f1e6'; ctx.fill(); } // (villages and farms have no other mark)
    if (this.view.k < 1.05) marks.push([W / 2 - 180, H - 44, W / 2 + 180, H, 2]); // (the two lines of help along the foot of the map)
    for (const q of sites) {
      const n = q.p.name; if (!this.wide.has(n)) this.wide.set(n, ctx.measureText(n).width / big); const text = this.wide.get(n) * big, kinds = KINDS.filter((k) => (have.get(n) || []).includes(k)), w = text + (kinds.length ? 2 + kinds.length * step : 0), o = Math.max(q.r, Math.min(60, q.p.half && q.rank < 2 ? (q.p.half + 4) * s : 0)) + 2; let best = null, least = Infinity;
      for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0.55, 1], [-0.55, 1], [0.55, -1], [-0.55, -1]]) {
        const x = q.x + (j ? i * w / 1.1 - w / 2 : i > 0 ? o : -o - w), y = q.y + j * (o + T / 2) - T / 2, b = [x - 1, y, x + w + 1, y + T];
        let c = (Math.max(0, 2 - b[0]) + Math.max(0, b[2] - W + 2)) * T * 4 + (Math.max(0, 2 - b[1]) + Math.max(0, b[3] - H + 2)) * w * 4; for (const m of marks) c += over(b, m) * m[4]; for (const m of put) c += over(b, m) * 5;
        if (c < least) { least = c; best = b; } if (!c) break;
      }
      put.push(best); const y = best[1] + T / 2; ctx.strokeText(n, best[0] + 1, y); ctx.fillStyle = q.p.cp ? '#7df0a6' : '#f4f1e6'; ctx.fillText(n, best[0] + 1, y); kinds.forEach((k, i) => this.sign(ctx, k, best[0] + 3 + text + (i + 0.5) * step, y - 0.5, tall, sup.has(k) ? 0.4 : 1)); // (pale: he has it already)
    }
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  }

  // ---------------- the minimap: every enemy, and what he sees ----------------
  hunting(v) { return !!v.heli && !v.dead && !v.rider && !!v.ai && v.ai.phase !== 'crew' && v.ai.phase !== 'pass'; } // their helicopter, up and looking for him
  // Every one of them alive, marked or not, each with his cone of vision: as far and as wide as he makes the player out just as the player
  // is now (soldier.js perceive), so it draws in when he crouches, lies down or is in the dark. Walls are not taken into account. Blue-green:
  // going about his business. Yellow: looking for something. Red: in the fight. A man on another level of the ground sees nothing up here: a faint dot.
  enemies(ctx, X, Y, s, seen, man, t) {
    const g = this.g, W = g.world, C = g.campaign, me = g.player.pos, low = W.below(me), flash = (t * 1000) % 1200 < 700, dots = [];
    for (const b of g.bots) {
      if (!b.alive || b.mode !== 'ground' || b.grab) continue; const x = X(b.pos.x), y = Y(b.pos.z); if (!seen(x, y, 100 * s + 4)) continue;
      const deep = W.below(b.pos), apart = deep !== low || deep && Math.abs(b.pos.y - me.y) > 3, hot = b.state === 'combat', kind = hot ? 'hot' : b.state === 'calm' ? 'calm' : 'wary';
      if (seen(x, y, 4)) dots.push([x, y, b.yaw, kind === 'wary' ? YELLOW : '#e8432c', apart ? 0.3 : hot && !flash ? 0.22 : 1]);
      const to = apart || b.flashT > 0 || b.yields ? 0 : Math.min(b.reach, hot ? FAN_MAX : 90); b.fan = Math.abs(to - b.fan) < 0.3 ? to : b.fan + (to - b.fan) * 0.3; // (drawn in and let out smoothly)
      if (b.fan > 0.5) this.fan(ctx, x, y, b.yaw, b.fan * s, Math.min(b.wide, 1.3), kind);
    }
    // their patrols on the road, still aboard; their boats, whose men are among those above; their helicopter, which looks all round
    const put = (kind, v) => { const x = X(v.pos.x), y = Y(v.pos.z); if (seen(x, y)) this.craft(ctx, kind, x, y, v.yaw || 0, Math.max(8 * SIZE[kind], REAL[kind] * s) / 10, true); };
    if (!low) {
      for (const v of C.traffic.list) if (v.state === 'drive' && !v.dead && !v.visit) { const x = X(v.pos.x), y = Y(v.pos.z); if (seen(x, y, 45 * s)) { this.fan(ctx, x, y, v.yaw, C.traffic.range(g.player, true) * s, 1.27, v.alarm ? 'hot' : 'calm'); put('truck', v); } }
      for (const v of C.vehicles) if (v.boat && v.manned && !v.dead) put('boat', v); else if (this.hunting(v)) put('heli', v);
    }
    for (const d of dots) man(...d);
  }
  // one cone, r pixels long and `wide` radians to either side: strong by the man, fading out to next to nothing, as in a base a dozen of them lie over each other
  fan(ctx, x, y, yaw, r, wide, kind) {
    let q = (this.fans ||= {})[kind]; if (!q) { const c = FAN[kind]; q = this.fans[kind] = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${c},0.6)`); q.addColorStop(0.4, `rgba(${c},0.27)`); q.addColorStop(1, `rgba(${c},0.05)`); }
    const a = -Math.PI / 2; ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw); ctx.scale(r, r); ctx.fillStyle = q; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 1, a - wide, a + wide); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(${FAN[kind]},0.85)`; ctx.lineWidth = 0.8 / r; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore(); // (a fine line round it: just where his sight ends)
  }

  // Is it a floor above him or a floor below? 1, -1, or 0 for about level. (Further off it takes more: a slope is not a staircase. And
  // half a metre more to change than to stay, so that it does not flicker on the stairs.)
  storey(p, me) {
    const d = p.y - me.y; if (!(Math.abs(d) > 1.5)) return 0; const was = (this.storeys ||= new WeakMap()).get(p) || 0, need = 2.4 + 0.05 * Math.hypot(p.x - me.x, p.z - me.z), s = Math.sign(d), on = Math.abs(d) > need - (was === s ? 0.5 : 0) ? s : 0; this.storeys.set(p, on); return on;
  }
  // the player: a plain arrow, edged so that it shows on snow as well as on the sea. On the open map it blinks, to be found at once among all the
  // rest (there from the moment the map opens, 0.6 s on and 0.3 s off); on the minimap it never does
  me(ctx, q, yaw, full, notch) {
    if (full && (performance.now() / 1000 - (this.openedAt || 0)) % 0.9 > 0.6) return; const k = full ? 0.6 : 0.5; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(-yaw); ctx.scale(k, k); ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7.5, 8); ctx.lineTo(0, 3.8); ctx.lineTo(-7.5, 8); ctx.closePath(); ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6; ctx.stroke(); ctx.fillStyle = '#1f86ff'; ctx.fill(); ctx.restore(); notch(q, 7, '#7fc4ff');
  }

  // What stands about, flat and from straight above, twenty units long and pointing up: an armoured 4x4, a helicopter, an
  // assault boat, his motorbike. Pale, with a dark edge, to stand out on any ground.
  craft(ctx, kind, x, y, yaw, k, foe) { // foe: with enemies in it, red
    const body = foe ? '#e8432c' : '#e9ebdf', shade = foe ? '#a93322' : '#b9bfae', dark = '#1a2126', glass = '#3d5563', path = (...p) => { ctx.beginPath(); p.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); };
    const box = (c, a, b, w, h, r = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(a, b, w, h, r); ctx.fill(); }, fill = (c) => { ctx.fillStyle = c; ctx.fill(); }, edge = (w = 1.9) => { ctx.strokeStyle = dark; ctx.lineWidth = w; ctx.stroke(); }, line = (c, w, ...p) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (const [a, b, d, e] of p) { ctx.moveTo(a, b); ctx.lineTo(d, e); } ctx.stroke(); };
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw); ctx.scale(k, k); ctx.lineJoin = ctx.lineCap = 'round';
    if (kind === 'truck') {
      for (const a of [-6.7, 4.1]) for (const b of [-8, 4.2]) box(dark, a, b, 2.6, 4.4, 0.9); // wheels
      ctx.beginPath(); ctx.roundRect(-4.6, -10, 9.2, 20, [2.8, 2.8, 1, 1]); edge(1.7); fill(body);
      line(shade, 0.8, [-2.2, -8.8, -1.9, -5.2], [2.2, -8.8, 1.9, -5.2]); // the bonnet
      path([-4, -4.6], [4, -4.6], [3.2, -2.2], [-3.2, -2.2]); fill(glass); box(glass, -4.3, -1.6, 0.9, 3.6, 0.3); box(glass, 3.4, -1.6, 0.9, 3.6, 0.3);
      box(shade, -3.5, 4.3, 7, 4.7, 0.6); line(dark, 0.5, [-3.5, 6.6, 3.5, 6.6]); // the bed
      ctx.beginPath(); ctx.arc(0, 0.7, 1.7, 0, 7); fill(shade); edge(0.6); line(dark, 0.8, [0, 0.7, 0, -2.6]); // the gun in its ring
    } else if (kind === 'heli') {
      line(dark, 1.5, [-3.6, -5.6, -3.6, 2.6], [3.6, -5.6, 3.6, 2.6], [-3.6, -3.6, 3.6, -3.6], [-3.6, 0.8, 3.6, 0.8]); // skids
      path([-0.9, 1], [0.9, 1], [0.55, 10.6], [-0.55, 10.6]); edge(2); fill(body); path([-2.6, 9], [2.6, 9], [2.3, 10.3], [-2.3, 10.3]); edge(1.4); fill(body); line(dark, 1, [1.5, 9.4, 1.5, 12.6]); // boom, tailplane, tail rotor
      ctx.beginPath(); ctx.moveTo(0, -8.4); ctx.bezierCurveTo(3.6, -8.4, 3.7, -3.6, 3.2, -0.8); ctx.bezierCurveTo(2.8, 1.8, 1.2, 3.4, 0, 3.4); ctx.bezierCurveTo(-1.2, 3.4, -2.8, 1.8, -3.2, -0.8); ctx.bezierCurveTo(-3.7, -3.6, -3.6, -8.4, 0, -8.4); edge(2); fill(body);
      ctx.beginPath(); ctx.moveTo(0, -7.6); ctx.bezierCurveTo(2.7, -7.5, 2.8, -5.2, 2.6, -3.9); ctx.quadraticCurveTo(0, -4.9, -2.6, -3.9); ctx.bezierCurveTo(-2.8, -5.2, -2.7, -7.5, 0, -7.6); fill(glass); line(body, 0.6, [0, -7.6, 0, -4.4]);
      const c = -1, L = 10; ctx.lineCap = 'butt'; for (const [w, col] of [[2.1, dark], [0.95, body]]) line(col, w, ...[0.6, 2.17, 3.74, 5.31].map((a) => [0, c, Math.cos(a) * (L + w * 0.2), c + Math.sin(a) * (L + w * 0.2)])); ctx.beginPath(); ctx.arc(0, c, 1.35, 0, 7); fill(dark); // rotor
    } else if (kind === 'boat') {
      const hull = (w, top, end) => { ctx.beginPath(); ctx.moveTo(0, top); ctx.bezierCurveTo(w * 0.75, top + 2.4, w, top + 5.5, w, top + 9); ctx.lineTo(w, end); ctx.lineTo(-w, end); ctx.lineTo(-w, top + 9); ctx.bezierCurveTo(-w, top + 5.5, -w * 0.75, top + 2.4, 0, top); ctx.closePath(); };
      box(dark, -1.7, 7.4, 3.4, 4.2, 1); hull(4.6, -10.4, 8.6); edge(2); fill(body); hull(2.7, -6.6, 7.6); fill(glass); box(shade, -2.7, -0.6, 5.4, 1.5); box(shade, -2.7, 3.6, 5.4, 1.5); // tube, deck, thwarts, motor
    } else {
      box(dark, -1.3, -11.4, 2.6, 8, 1.3); box(dark, -1.5, 3.4, 3, 8, 1.4); // wheels
      line(dark, 3, [-4.6, -3.7, 0, -5.2], [4.6, -3.7, 0, -5.2]); line(body, 1.2, [-4.4, -3.7, 0, -5.2], [4.4, -3.7, 0, -5.2]); // handlebars
      ctx.beginPath(); ctx.ellipse(0, -1.9, 2.3, 3.3, 0, 0, 7); edge(1.9); fill('#ffd23f'); ctx.beginPath(); ctx.roundRect(-1.7, 0.6, 3.4, 6.4, 1.6); edge(1.6); fill(body); ctx.beginPath(); ctx.roundRect(-1, 1.6, 2, 4.2, 1); fill(dark); ctx.beginPath(); ctx.arc(0, -6.3, 1.3, 0, 7); fill(body); // tank, seat, headlamp
    }
    ctx.restore();
  }

  // the submarines' hall under the sea: its steel roof, and its doors, yellow bars while they are shut
  hall(ctx, X, Y, s) {
    const B = this.g.world.berth; if (!B) return; const { x0, x1, z0, z1, sea: [cz, hw] } = HALL, x = X(AT.x + x0), y = Y(AT.z + z0), w = (x1 - x0) * s, h = (z1 - z0) * s, t = clamp(3 * s, 1.5, 6);
    if (x > ctx.canvas.width || y > ctx.canvas.height || x + w < 0 || y + h < 0) return;
    ctx.fillStyle = 'rgba(84,98,108,0.62)'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(20,30,38,0.4)'; ctx.lineWidth = Math.max(0.6, 0.7 * s); ctx.beginPath(); for (let i = 1; i < 6; i++) { ctx.moveTo(x + w * i / 6, y); ctx.lineTo(x + w * i / 6, y + h); } ctx.stroke();
    ctx.strokeStyle = '#a9b6be'; ctx.lineWidth = t; ctx.strokeRect(x, y, w, h);
    B.doors.forEach((d, i) => { const at = i ? x : x + w, mid = Y(AT.z + (i ? DOCK : cz)), r = Math.max(d.half * s, i ? 3 : 0); ctx.fillStyle = d.k > 0.5 ? '#1d3344' : '#ffc846'; ctx.fillRect(at - t * 0.75, mid - r, t * 1.5, r * 2); });
  }

  // an alarm: a red bell with a white ! on it, ringing to both sides; shot out, it is grey, silent and struck through
  bell(ctx, x, y, k, dead) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round';
    const body = () => { ctx.beginPath(); ctx.moveTo(-8, 6.5); ctx.quadraticCurveTo(-5.6, 4, -5.6, -1.5); ctx.bezierCurveTo(-5.6, -9.6, 5.6, -9.6, 5.6, -1.5); ctx.quadraticCurveTo(5.6, 4, 8, 6.5); ctx.closePath(); }, knob = () => { ctx.beginPath(); ctx.arc(0, 7, 2.9, 0, 7); ctx.moveTo(1.9, -8.6); ctx.arc(0, -8.6, 1.9, 0, 7); };
    const waves = () => { ctx.beginPath(); for (const s of [0, Math.PI]) for (const r of [9.2, 12.6]) { ctx.moveTo(Math.cos(s - 0.5) * r, -1.5 + Math.sin(s - 0.5) * r); ctx.arc(0, -1.5, r, s - 0.5, s + 0.5); } };
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.4; knob(); ctx.stroke(); body(); ctx.stroke(); if (!dead) { ctx.lineWidth = 4; waves(); ctx.stroke(); } // (a white edge, to stand out on any ground)
    ctx.fillStyle = '#6d7376'; knob(); ctx.fill(); ctx.fillStyle = dead ? '#83888a' : '#d8101f'; body(); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(0, -4.6); ctx.lineTo(0, 0.6); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 4.1, 1.45, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d8101f'; if (!dead) { ctx.lineWidth = 2; waves(); } else { ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, 9); } ctx.stroke(); ctx.restore();
  }

  // what the signs mean, down the right
  margin(ctx, W, H) {
    if (W < H * 1.55) return;
    const rows = [['You', '#1f86ff', 'arrow'], ['Active mission', `rgb(${TASK})`, 'spot'], ['Mission', '#c8402c', 'dia'], ['Mission done', '#5f9a5a', 'dia'], ['Bivouac', CAMP, 'tri'], ...(this.g.settings.supplies !== false ? [['Water', '', 'water'], ['Food', '', 'food'], ['Rest', '', 'rest']] : []), ['Friendly post', '#2f9e58', 'cp'], ['Enemy', '#e8432c', 'man'], ['Enemy searching', YELLOW, 'man'], ['Alarm', '', 'bell'], ['4x4', '', 'truck'], ['Helicopter', '', 'heli'], ['Boat', '', 'boat'], ['Motorbike', '', 'bike'], ['Sea mine', '#14181a', 'mine']], w = 132, x0 = W - w - 34, y0 = H - rows.length * 17 - 40;
    ctx.fillStyle = 'rgba(7,14,18,0.72)'; ctx.fillRect(x0, y0, w, rows.length * 17 + 10); ctx.textAlign = 'left';
    rows.forEach(([n, c, k], i) => {
      const a = x0 + 14, b = y0 + 14 + i * 17; if (!c) { if (SIGNS[k]) this.sign(ctx, k, a, b, 11); else if (k === 'bell') this.bell(ctx, a, b, 0.62, false); else this.craft(ctx, k, a, b, k === 'heli' ? 0.5 : -0.9, k === 'heli' ? 0.8 : 0.72); ctx.fillStyle = '#e6e8e1'; ctx.fillText(n, a + 13, b + 3.5); return; } ctx.beginPath();
      if (k === 'arrow') { ctx.moveTo(a, b - 6); ctx.lineTo(a + 5, b + 5); ctx.lineTo(a, b + 2.5); ctx.lineTo(a - 5, b + 5); } else if (k === 'dia') { ctx.moveTo(a, b - 5); ctx.lineTo(a + 5, b); ctx.lineTo(a, b + 5); ctx.lineTo(a - 5, b); } else if (k === 'tri') { ctx.moveTo(a, b - 5); ctx.lineTo(a + 5, b + 4); ctx.lineTo(a - 5, b + 4); } else if (k === 'cp') ctx.rect(a - 6, b - 4, 12, 8); else ctx.arc(a, b, k === 'spot' ? 4 : 3, 0, 7);
      ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = k === 'mine' ? '#ff785f' : k === 'spot' || k === 'man' ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#e6e8e1'; ctx.fillText(n, a + 13, b + 3.5);
    });
  }
}
