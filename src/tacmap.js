// The map: the whole island and all the sea a man can get to, painted once while the game loads from the real ground, trees,
// boulders and walls, and drawn from that by the minimap and by the open map (which can be zoomed and dragged about).
import { HALF, SEA } from './world.js';
import { clamp } from './util.js';
import { TOUCH } from './touch.js';

export const REACH = HALF + 400; // how far out from the middle there is anything to go to: as far as he can swim (physics.js)
const SPAN = REACH * 2 + 50, ZOOM = 9, GRID = 160; // metres across the open map before zooming in, how far in it goes, the lettered squares
const FONT = 'Bahnschrift, "Roboto Condensed", Arial, sans-serif';
const PX = 4; // painted pixels to a square of the ground, either way
const BLUE = '70,165,255', AMBER = '255,200,70';
// the sea by how deep it is: metres, then the colour
const DEEP = [[0, 146, 204, 198], [1.5, 92, 174, 186], [5, 50, 128, 160], [10, 32, 94, 134], [16, 23, 70, 108], [30, 15, 48, 80], [62, 8, 28, 52]];
const LINES = [28.4, 53.6, 83.3, 106.4]; // how far out from the shore the bed lies 2, 5, 10 and 15 m down
const srgb = (v) => 255 * Math.pow(clamp(v, 0, 1), 1 / 2.2);
const canvas = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };

export class TacMap {
  constructor(g, mini, big) {
    this.g = g; this.mini = mini; this.big = big; this.mctx = mini.getContext('2d'); this.bctx = big.getContext('2d');
    this.view = { x: 0, z: 0, k: 1 }; this.cur = null; this.span = 230; this.tick = 0; this.moved = false;
    addEventListener('resize', () => { this.mini._w = 0; this.big._w = 0; });
  }

  // ---------------- painting it, once ----------------
  async build(pace) {
    const W = this.g.world, n = Math.round(Math.sqrt(W.heights.length)) - 1, cs = 2 * HALF / n, w = n + 1, all = w * w;
    // the island: every node of the ground
    const lake = new Float32Array(all).fill(-99), murky = new Uint8Array(all), rgb = new Float32Array(all * 3);
    for (let i = 0; i < all * 3; i++) rgb[i] = srgb(W.colors[i]);
    for (const L of W.lakes) {
      if (L.sunk) continue; const r = L.r * 1.75, at = (v) => clamp(Math.round((v + HALF) / cs), 0, n);
      for (let j = at(L.z - r); j <= at(L.z + r); j++) for (let i = at(L.x - r); i <= at(L.x + r); i++) if (W.lakeDist(L, -HALF + i * cs, -HALF + j * cs) < L.r * 1.1) { lake[j * w + i] = L.level; murky[j * w + i] = L.murky ? 1 : 0; }
    }
    const land = await this.raster({ n, cs, h: W.heights, co: W.coast, wide: 2, rgb, lake, murky }, pace, 0.05, 0.5);
    this.scatter(land, n * PX, PX / cs); await pace.at(0.6);
    this.land = canvas(n * PX); const x = this.land.getContext('2d'); x.putImageData(land, 0, 0);
    this.plan(); x.save(); x.scale(PX / cs, PX / cs); x.translate(HALF, HALF); this.structures(x, this.works, 1); x.restore();
    this.far = canvas(n * PX / 2); { const f = this.far.getContext('2d'); f.imageSmoothingQuality = 'high'; f.drawImage(this.land, 0, 0, n * PX / 2, n * PX / 2); } // the same at half the size, for seeing it all at once
    await pace.at(0.75);
    // the sea all round it, on squares twice as wide
    const m = 2 * REACH / (cs * 2), M = m + 1, off = (HALF - REACH) / cs, h = new Float32Array(M * M), co = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = off + i * 2, b = off + j * 2; h[j * M + i] = W.nodeAt(a, b); co[j * M + i] = W.coastAt(-HALF + a * cs, -HALF + b * cs); }
    const sea = await this.raster({ n: m, cs: cs * 2, h, co, wide: 1, hole: -off / 2 }, pace, 0.8, 0.95);
    this.sea = canvas(m * PX); this.sea.getContext('2d').putImageData(sea, 0, 0);
  }

  // One picture from a grid of heights: lit from the north-west, with contour lines, and water by its depth.
  // wide: how many nodes off the slope of the sea bed is taken, so that both pictures show it alike. hole: leave out what the other picture covers.
  async raster(o, pace, k0, k1) {
    const { n, cs, h, co, rgb, lake, murky, hole } = o, w = n + 1, N = n * PX, img = new ImageData(N, N), D = img.data, sh = new Float32Array(w * w), gr = new Float32Array(w * w);
    const at = (i, j) => h[clamp(j, 0, n) * w + clamp(i, 0, n)];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const a = j * w + i, wet = h[a] < SEA && co[a] < 5, q = wet ? o.wide : 1, gx = (at(i + q, j) - at(i - q, j)) / (2 * q * cs), gz = (at(i, j + q) - at(i, j - q)) / (2 * q * cs), g = Math.hypot(gx, gz);
      let s = (0.62 + 0.5 * (gx + gz)) / (0.62 * Math.hypot(1, g));
      if (!wet) s += clamp((h[a] - (at(i - 4, j) + at(i + 4, j) + at(i, j - 4) + at(i, j + 4)) / 4) * 0.035, -0.16, 0.16); // ridges stand out, hollows lie in shade
      sh[a] = clamp(s, 0.5, 1.45); gr[a] = g;
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        if (hole && i >= hole + 2 && i < n - hole - 2 && j >= hole + 2 && j < n - hole - 2) continue;
        const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
        const L = lake ? Math.max(lake[a], lake[b], lake[c], lake[d]) : -99, mud = L > -90 && (murky[a] || murky[b] || murky[c] || murky[d]);
        for (let v = 0; v < PX; v++) for (let u = 0; u < PX; u++) {
          const fx = (u + 0.5) / PX, fz = (v + 0.5) / PX, A = (1 - fx) * (1 - fz), B = fx * (1 - fz), C = (1 - fx) * fz, E = fx * fz;
          const y = h[a] * A + h[b] * B + h[c] * C + h[d] * E, s = sh[a] * A + sh[b] * B + sh[c] * C + sh[d] * E, out = co[a] * A + co[b] * B + co[c] * C + co[d] * E;
          const px = i * PX + u, pz = j * PX + v, p = (pz * N + px) * 4; let r, g, bl;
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
  scatter(img, N, q) {
    const D = img.data, W = this.g.world, at = (v) => (v + HALF) * q;
    const mix = (x, y, r, g, b, k) => { if (x < 0 || y < 0 || x >= N || y >= N || k <= 0) return; const p = (y * N + x) * 4; D[p] += (r - D[p]) * k; D[p + 1] += (g - D[p + 1]) * k; D[p + 2] += (b - D[p + 2]) * k; };
    const road = new Map(); // pixel -> how far it is from the middle of the road
    for (const [ax, az, bx, bz] of W.paths) {
      const x0 = at(ax), y0 = at(az), dx = at(bx) - x0, dy = at(bz) - y0, l = Math.hypot(dx, dy) || 1, R = 5;
      for (let t = 0; t <= l; t++) { const x = x0 + dx * t / l, y = y0 + dy * t / l; for (let j = Math.floor(y - R); j <= y + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) { const d = Math.hypot(i + 0.5 - x, j + 0.5 - y), k = j * N + i; if (d < R && i >= 0 && j >= 0 && i < N && j < N && !(road.get(k) <= d)) road.set(k, d); } }
    }
    for (const [k, d] of road) { const x = k % N, y = (k / N) | 0; if (d < 2.7) mix(x, y, 214, 194, 150, 0.82 * Math.min(1, 3.4 - d)); else mix(x, y, 58, 46, 30, 0.42 * clamp(4.4 - d, 0, 1)); }
    // a round thing, rx by ry pixels, lit from the north-west
    const blob = (x, y, rx, ry, c, k) => { for (let j = Math.floor(y - ry - 1); j <= y + ry + 1; j++) for (let i = Math.floor(x - rx - 1); i <= x + rx + 1; i++) { const u = (i + 0.5 - x) / rx, v = (j + 0.5 - y) / ry, d = Math.hypot(u, v), e = c ? 1 - (u + v) * 0.34 : 0; mix(i, j, c ? c[0] * e : 0, c ? c[1] * e : 0, c ? c[2] * e : 0, k * clamp((1 - d) * Math.min(rx, ry) + 0.5, 0, 1)); } };
    this.solids = new Set(); for (const l of this.g.physics.grid.values()) for (const c of l) this.solids.add(c);
    const rocks = [...this.solids].filter((c) => c.type === 'rock'), size = (t) => (t.type === 'dead' ? 1 : t.type === 'pine' ? 1.9 : t.type === 'round' ? 2.3 : 1.2) * (t.s || 1) * q;
    for (const c of rocks) blob(at((c.minX + c.maxX) / 2) + 1, at((c.minZ + c.maxZ) / 2) + 1, (c.maxX - c.minX) / 2 * q, (c.maxZ - c.minZ) / 2 * q, null, 0.35);
    for (const c of rocks) if (c.maxY > SEA) blob(at((c.minX + c.maxX) / 2), at((c.minZ + c.maxZ) / 2), (c.maxX - c.minX) / 2 * q, (c.maxZ - c.minZ) / 2 * q, [150, 146, 138], 0.9);
    for (const t of W.trees) { const r = size(t); blob(at(t.x) + r * 0.5, at(t.z) + r * 0.5, r, r, null, 0.34); }
    for (const t of W.trees) { const r = size(t), c = t.folCol; blob(at(t.x), at(t.z), r, r, c && c.isColor ? [srgb(c.r) * 0.86, srgb(c.g) * 0.86, srgb(c.b) * 0.86] : [104, 112, 70], 0.88); }
  }

  // everything built, as outlines in metres: one set for the picture, and one for each place, to be drawn sharp when zoomed in on it
  plan() {
    const W = this.g.world, set = () => ({ shade: new Path2D(), deck: new Path2D(), low: new Path2D(), wall: new Path2D(), roof: new Path2D(), ridge: new Path2D() });
    this.works = set(); this.places = W.pois.map((p) => ({ x: p.x, z: p.z, r: (p.half || p.r) + 26, set: set() }));
    const into = (x, z, f) => { f(this.works); for (const p of this.places) if (Math.abs(x - p.x) < p.r && Math.abs(z - p.z) < p.r) f(p.set); };
    const box = (k, b, o = 0) => into((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, (s) => s[k].rect(b.minX + o, b.minZ + o, b.maxX - b.minX, b.maxZ - b.minZ));
    for (const d of W.decks || []) box('deck', d);
    for (const c of this.solids) {
      if (c.type === 'rock' || c.kind === 'tree' || c.kind === 'vehicle' || !(c.maxY > SEA + 0.3)) continue;
      const round = c.type === 'cyl', x = round ? c.x : (c.minX + c.maxX) / 2, z = round ? c.z : (c.minZ + c.maxZ) / 2; if (!(Math.abs(x) < HALF && Math.abs(z) < HALF)) continue;
      const up = c.maxY - Math.max(SEA, W.heightAt(x, z)); if (up < 0.45 || c.minY > Math.max(SEA, W.heightAt(x, z)) + 2.6) continue;
      if (W.houses.some((h) => x > h.minX + 0.3 && x < h.maxX - 0.3 && z > h.minZ + 0.3 && z < h.maxZ - 0.3)) continue; // (furniture: the roof is over it)
      const k = up < 1.35 ? 'low' : 'wall';
      if (round) { if (c.r > 0.25 && c.r < 9) into(x, z, (s) => { s[k].moveTo(x + c.r, z); s[k].arc(x, z, c.r, 0, 7); if (k === 'wall') { s.shade.moveTo(x + c.r + 1, z + 1); s.shade.arc(x + 1, z + 1, c.r, 0, 7); } }); }
      else if ((c.maxX - c.minX) * (c.maxZ - c.minZ) < 90) { box(k, c); if (k === 'wall') box('shade', c, 1); }
    }
    for (const h of W.houses) {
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
  open() { this.big._w = 0; this.size(this.big); const p = this.g.player.pos; this.cur = { x: p.x, z: p.z }; this.view.x = p.x; this.view.z = p.z; this.hold(); this.beeped = 0; }
  // what is under a point of the screen
  at(px, py) { const s = this.scale(), r = this.big.getBoundingClientRect(); return { x: this.view.x + (px - r.left - r.width / 2) / s, z: this.view.z + (py - r.top - r.height / 2) / s }; }
  pan(dx, dy) { const s = this.scale(); this.view.x -= dx / s; this.view.z -= dy / s; this.hold(); }
  // closer or further, whatever lies under that point staying there
  zoom(k, px, py) { const a = this.at(px, py); this.view.k = clamp(this.view.k * k, 1, ZOOM); const b = this.at(px, py); this.view.x += a.x - b.x; this.view.z += a.z - b.z; this.hold(); }

  // the mouse moves a cursor over the open map, pushing the map along at its edge; a click drops a waypoint there, or picks one up again
  cursor(input) {
    const g = this.g, c = this.cur, C = g.campaign, w = C.waypoint, edge = REACH - 10; if (!this.size(this.big)) return;
    let s = this.scale(); c.x = clamp(c.x + input.dx / s, -edge, edge); c.z = clamp(c.z + input.dy / s, -edge, edge);
    if (!TOUCH) {
      if (input.wheel) { const r = this.big.getBoundingClientRect(); this.zoom(Math.pow(1.3, -input.wheel), r.left + r.width / 2 + (c.x - this.view.x) * s, r.top + r.height / 2 + (c.z - this.view.z) * s); input.wheel = 0; s = this.scale(); }
      const mx = (this.big._w / 2 - 40) / s, mz = (this.big._h / 2 - 40) / s, v = this.view; v.x = clamp(v.x, c.x - mx, c.x + mx); v.z = clamp(v.z, c.z - mz, c.z + mz); this.hold();
    }
    if (input.mPressed.l) { C.waypoint = w && Math.hypot(w.x - c.x, w.z - c.z) < Math.max(6, 22 / s) ? null : { x: c.x, z: c.z }; g.audio.click(); this.moved = true; }
    else if (input.mPressed.r && w) { C.waypoint = null; g.audio.click(); }
  }

  // ---------------- every frame ----------------
  update(open) {
    const p = this.g.player; this.tick++;
    if (this.tick % 3 === 0 && this.size(this.mini)) {
      const want = p.riding ? (p.ride.heli ? 480 : 360) : p.swimming ? 300 : 230; this.span += (want - this.span) * 0.08; // (further round when he is moving fast)
      this.draw(this.mctx, this.mini, p.pos.x, p.pos.z, this.mini._w / this.span, false);
    }
    if (open && (this.moved || this.tick % 2 === 0) && this.size(this.big)) { this.moved = false; this.draw(this.bctx, this.big, this.view.x, this.view.z, this.scale(), true); }
  }

  draw(ctx, el, cx, cz, s, full) {
    const g = this.g, C = g.campaign, W = el._w, H = el._h, d = el._d, t = performance.now() / 1000, X = (x) => (x - cx) * s + W / 2, Y = (z) => (z - cz) * s + H / 2, seen = (x, y, m = 20) => x > -m && y > -m && x < W + m && y < H + m;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#071019'; ctx.fillRect(0, 0, W, H); if (!this.sea) return;
    ctx.imageSmoothingEnabled = true; ctx.drawImage(this.sea, X(-REACH), Y(-REACH), 2 * REACH * s, 2 * REACH * s); ctx.drawImage(s * d < 0.75 ? this.far : this.land, X(-HALF), Y(-HALF), 2 * HALF * s, 2 * HALF * s);
    if (s * d > 1.9) for (const p of this.places) if (seen(X(p.x), Y(p.z), p.r * s)) { ctx.save(); ctx.translate(X(0), Y(0)); ctx.scale(s, s); this.structures(ctx, p.set, 0.7); ctx.restore(); }
    if (full) this.grid(ctx, W, H, X, Y, s);
    // off the edge, a mark is held at the rim and points the way
    const rim = (x, y, m) => { const kx = Math.abs(x - W / 2) / (W / 2 - m), ky = Math.abs(y - H / 2) / (H / 2 - m), k = Math.max(kx, ky); return k <= 1 ? { x, y, a: null } : { x: W / 2 + (x - W / 2) / k, y: H / 2 + (y - H / 2) / k, a: Math.atan2(y - H / 2, x - W / 2) }; };
    const notch = (q, r, c) => { if (q.a === null) return; ctx.fillStyle = c; ctx.beginPath(); for (const [e, l] of [[0, r + 6], [0.55, r + 1], [-0.55, r + 1]]) ctx.lineTo(q.x + Math.cos(q.a + e) * l, q.y + Math.sin(q.a + e) * l); ctx.closePath(); ctx.fill(); };
    const tag = (text, x, y, c, px = 11) => { ctx.font = `600 ${px}px ${FONT}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6,12,14,0.8)'; ctx.strokeText(text, x, y); ctx.fillStyle = c; ctx.fillText(text, x, y); };
    const focus = C.focus(), names = []; // [text, x, y, colour], the ones that matter most first

    for (const b of C.bases) {
      if (!b.known) continue; const x = X(b.poi.x), y = Y(b.poi.z), h = (b.poi.half + 4) * s, r = full ? 7 : 5; if (!seen(x, y, h + 30)) continue;
      if (!b.cleared) { ctx.fillStyle = 'rgba(210,45,30,0.16)'; ctx.fillRect(x - h, y - h, h * 2, h * 2); ctx.strokeStyle = 'rgba(235,70,45,0.8)'; ctx.lineWidth = 1.2; ctx.strokeRect(x - h, y - h, h * 2, h * 2); }
      if (b !== focus) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fillStyle = b.cleared ? '#5f9a5a' : '#c8402c'; ctx.fill(); ctx.strokeStyle = b.won && !b.cleared ? '#8fd08a' : '#f1efe4'; ctx.lineWidth = 1.5; ctx.stroke(); } // (red edged in green: taken once, held again)
      const n = [b.name.toUpperCase(), x, y + (b === focus ? 23 : 19), b === focus ? '#ffd77a' : b.cleared ? '#c6e8bb' : '#ffb9a8']; if (b === focus) names.unshift(n); else names.push(n);
    }
    // sea mines
    if (g.mines && s > 0.32) { const r = clamp(s * 1.1, 1.3, 4); ctx.fillStyle = '#14181a'; ctx.strokeStyle = 'rgba(255,120,95,0.95)'; ctx.lineWidth = 1; for (const m of g.mines.list) { const x = X(m.x), y = Y(m.z); if (seen(x, y, 6)) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); } } }
    for (const c of C.camps) { const x = X(c.x), y = Y(c.z), r = full ? 6 : 4.5; if (!seen(x, y)) continue; ctx.fillStyle = '#e0a63a'; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r * 0.8); ctx.lineTo(x - r, y + r * 0.8); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#14181a'; ctx.lineWidth = 1; ctx.stroke(); }
    if (full) this.names(ctx, X, Y, seen, names, tag);

    // vehicles as they stand, a boat with its bow
    for (const v of C.vehicles) {
      const x = X(v.pos.x), y = Y(v.pos.z); if (v === g.player.ride || v.dead || !seen(x, y)) continue; const l = Math.max(4.5, 2.7 * s), w = l * 0.5;
      ctx.save(); ctx.translate(x, y); ctx.rotate(-(v.yaw || 0)); ctx.beginPath(); if (v.boat) { ctx.moveTo(0, -l * 1.25); ctx.quadraticCurveTo(w * 1.2, -l * 0.3, w, l); ctx.lineTo(-w, l); ctx.quadraticCurveTo(-w * 1.2, -l * 0.3, 0, -l * 1.25); } else ctx.rect(-w, -l, w * 2, l * 2);
      ctx.closePath(); ctx.fillStyle = '#e6e9dc'; ctx.fill(); ctx.strokeStyle = '#10161a'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
    }
    const bk = g.player.bike;
    if (bk && bk !== g.player.ride && g.player.alive) { const x = X(bk.pos.x), y = Y(bk.pos.z), r = full ? 6 : 4.5; ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#000'; ctx.font = `bold ${r * 1.5}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('B', x, y + 0.5); ctx.textBaseline = 'alphabetic'; }

    // a man: a dot with a wedge showing which way he faces
    const R = full ? 3.4 : 2.7, man = (x, y, yaw, col, a = 1) => {
      const ax = -Math.sin(yaw), ay = -Math.cos(yaw); ctx.globalAlpha = a * 0.6; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, R + 1.2, 0, 7); ctx.fill(); ctx.globalAlpha = a; ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x + ax * (R + 4), y + ay * (R + 4)); ctx.lineTo(x - ay * R, y + ax * R); ctx.lineTo(x + ay * R, y - ax * R); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    };
    if (g.mate && g.mate.on && !g.player.riding) man(X(g.mate.pos.x), Y(g.mate.pos.z), g.mate.yaw, '#8fe0c8');
    // marked enemies stay on the map until they are dead. Steady red: going about his business. Yellow: investigating
    // something. Red and slowly flashing: alerted, in the fight.
    const flash = (t * 1000) % 1200 < 700;
    for (const b of g.recon.marks.keys()) if (b.alive) { const hot = b.state === 'combat'; man(X(b.pos.x), Y(b.pos.z), b.yaw, b.state === 'calm' || hot ? '#e8432c' : '#f0b030', hot && !flash ? 0.22 : 1); }
    // enemies heard firing and not marked: where the shots came from, ringed, full for 3 s, then fading out over the next 5
    for (const [b, sh] of g.recon.shots) {
      const age = g.time - sh.t; if (!b.alive || age > 8) { g.recon.shots.delete(b); continue; } if (g.recon.marks.has(b)) continue; // tracked already
      const x = X(sh.x), y = Y(sh.z), k = age < 3 ? 1 : 1 - (age - 3) / 5; man(x, y, sh.yaw, '#ff3b26', k);
      ctx.globalAlpha = k; ctx.strokeStyle = '#ff3b26'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, R + 3.5 + (age < 0.4 ? (0.4 - age) * 10 : 0), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // alarm posts of the bases found so far: a red bell while it works, struck through once shot out
    if (C.alarms && (!full || s > 0.45)) for (const a of C.alarms.list) {
      if (!a.base.known || a.base.cleared) continue; const x = X(a.pos.x), y = Y(a.pos.z); if (!seen(x, y)) continue;
      ctx.fillStyle = a.dead ? '#6b6f6a' : '#ff3b26'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x - 4, y + 3); ctx.quadraticCurveTo(x - 4, y - 5, x, y - 5); ctx.quadraticCurveTo(x + 4, y - 5, x + 4, y + 3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y + 4, 1.4, 0, 7); ctx.fill();
      if (a.dead) { ctx.strokeStyle = '#ff3b26'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.stroke(); }
    }

    const me = g.player, mx = X(me.pos.x), my = Y(me.pos.z);
    // the waypoint: a flag, and a dashed line to it
    const wp = C.waypoint;
    if (wp) {
      const x = X(wp.x), y = Y(wp.z), q = rim(x, y, 10); ctx.setLineDash([5, 5]); for (const [c, l] of [['rgba(0,0,0,0.5)', 3], ['rgba(150,220,255,0.9)', 1.4]]) { ctx.strokeStyle = c; ctx.lineWidth = l; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(x, y); ctx.stroke(); } ctx.setLineDash([]);
      if (q.a === null) { const k = full ? 1.25 : 0.85; for (const [c, l] of [['#000', 3.4], ['#9fe0ff', 1.7]]) { ctx.strokeStyle = c; ctx.lineWidth = l; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 17 * k); ctx.stroke(); } ctx.fillStyle = '#7fd0ff'; ctx.beginPath(); ctx.moveTo(x, y - 17 * k); ctx.lineTo(x + 11 * k, y - 13 * k); ctx.lineTo(x, y - 9 * k); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke(); }
      else { ctx.fillStyle = '#7fd0ff'; ctx.beginPath(); ctx.arc(q.x, q.y, 3.5, 0, 7); ctx.fill(); notch(q, 4, '#7fd0ff'); }
      if (full) tag(`${Math.round(Math.hypot(wp.x - me.pos.x, wp.z - me.pos.z))} m`, q.x, q.y + 14, '#c9ecff');
    }
    // the objectives: the site in hand from afar, each task left to do once there. Every one a beacon, beeping twice and resting
    if (focus && me.alive) {
      const there = C.dist(focus) < focus.poi.half + 25, marks = there ? focus.tasks.filter((k) => !k.done).map((k) => (k.kind === 'boss' ? focus.boss : k.pos)) : [focus.poi], beat = t % 1.6;
      for (const p of marks) {
        if (!p) continue; const q = rim(X(p.x), Y(p.z), full ? 16 : 10), r = full ? 9 : 5.5, on = beat < 0.16 || (beat > 0.3 && beat < 0.46);
        for (const from of [0, 0.3]) { const k = (beat - from) / 1.1; if (k > 0 && k < 1) this.ring(ctx, q.x, q.y, r + k * (full ? 34 : 17), AMBER, (1 - k) ** 1.4, full ? 2.6 : 2); }
        ctx.lineWidth = full ? 6 : 4.4; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 7); ctx.stroke(); ctx.lineWidth = full ? 3 : 2.2; ctx.strokeStyle = `rgb(${AMBER})`; ctx.stroke();
        ctx.fillStyle = on ? '#fff6d8' : `rgb(${AMBER})`; ctx.beginPath(); ctx.arc(q.x, q.y, r * (on ? 0.62 : 0.4), 0, 7); ctx.fill(); notch(q, r + 3, `rgb(${AMBER})`);
      }
      if (full && marks.length) { const n = Math.floor(t / 1.6) * 2 + (beat >= 0.3 ? 1 : 0); if (n !== this.beeped) { if (this.beeped && g.input.locked) g.audio.blip(); this.beeped = n; } } // heard too, softly, while the map is open
    }

    this.me(ctx, rim(mx, my, full ? 20 : 0), me.yaw, full, t, notch);
    if (full) { if (this.cur && !TOUCH) { const x = X(this.cur.x), y = Y(this.cur.z); for (const [c, l] of [['rgba(0,0,0,0.75)', 3.4], ['#fff', 1.5]]) { ctx.strokeStyle = c; ctx.lineWidth = l; ctx.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + a * 5, y + b * 5); ctx.lineTo(x + a * 14, y + b * 14); } ctx.stroke(); } } this.margin(ctx, W, H, s); }
  }

  // a ring going out, dark underneath so that it shows on snow as well as on the sea
  ring(ctx, x, y, r, rgb, a, w) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.strokeStyle = `rgba(0,0,0,${(a * 0.45).toFixed(3)})`; ctx.lineWidth = w + 2; ctx.stroke(); ctx.strokeStyle = `rgba(${rgb},${a.toFixed(3)})`; ctx.lineWidth = w; ctx.stroke(); }

  // the player: a big arrow in the middle of a sonar, its beam going round and its rings going out
  me(ctx, q, yaw, full, t, notch) {
    const { x, y } = q, R = full ? 52 : 34, k = full ? 1.75 : 1.2;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, R); glow.addColorStop(0, `rgba(${BLUE},0.34)`); glow.addColorStop(1, `rgba(${BLUE},0.06)`); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
    if (ctx.createConicGradient) { const beam = ctx.createConicGradient(t * 2.6, x, y); beam.addColorStop(0, `rgba(${BLUE},0)`); beam.addColorStop(0.72, `rgba(${BLUE},0)`); beam.addColorStop(0.995, 'rgba(170,220,255,0.6)'); beam.addColorStop(1, `rgba(${BLUE},0)`); ctx.fillStyle = beam; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); }
    ctx.strokeStyle = `rgba(${BLUE},0.55)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.stroke();
    for (let i = 0; i < 2; i++) { const f = (t / 2.2 + i / 2) % 1; this.ring(ctx, x, y, 8 + f * (R * 1.25 - 8), '130,205,255', (1 - f) * 0.95, full ? 2.4 : 1.7); }
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw); ctx.scale(k, k); ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7.5, 8); ctx.lineTo(0, 3.8); ctx.lineTo(-7.5, 8); ctx.closePath(); ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.stroke(); ctx.fillStyle = '#1f86ff'; ctx.fill(); ctx.restore(); notch(q, 16, '#7fc4ff');
  }

  // squares of 160 m, lettered along the top and numbered down the side, and the edge of the world
  grid(ctx, W, H, X, Y, s) {
    const x0 = X(-REACH), y0 = Y(-REACH), l = 2 * REACH * s, n = 2 * REACH / GRID; ctx.strokeStyle = 'rgba(225,240,245,0.13)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 1; i < n; i++) { const e = i * GRID * s; ctx.moveTo(x0 + e, y0); ctx.lineTo(x0 + e, y0 + l); ctx.moveTo(x0, y0 + e); ctx.lineTo(x0 + l, y0 + e); } ctx.stroke();
    ctx.strokeStyle = 'rgba(225,240,245,0.5)'; ctx.strokeRect(x0, y0, l, l); ctx.fillStyle = 'rgba(225,240,245,0.6)'; ctx.font = `500 9px ${FONT}`; ctx.textAlign = 'center';
    for (let i = 0; i < n; i++) { const e = (i + 0.5) * GRID * s; ctx.fillText(String.fromCharCode(65 + i), x0 + e, Math.max(y0, 0) + 10); ctx.fillText(i + 1, Math.max(x0, 0) + 9, y0 + e + 3); }
  }

  // Names, the ones that matter most first; one that would lie across another waits until the map is closer in.
  names(ctx, X, Y, seen, first, tag) {
    const W = this.g.world, taken = [], fits = (text, x, y, px) => { ctx.font = `600 ${px}px ${FONT}`; const w = ctx.measureText(text).width / 2 + 3; if (!seen(x, y, w) || taken.some((q) => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < q[3] + px * 0.6)) return false; taken.push([x, y, w, px * 0.6]); return true; };
    for (const [text, x, y, c] of first) if (fits(text, x, y, 11)) tag(text, x, y, c);
    for (const p of W.pois) if (p.type !== 'base') { const n = p.name.toUpperCase(), x = X(p.x), y = Y(p.z) + (p.type === 'camp' ? 17 : 4); if (fits(n, x, y, 9.5)) tag(n, x, y, '#fff', 9.5); }
    const big = clamp(12 + this.view.k * 1.5, 13, 20), faint = (n, x, z, c) => { if (fits(n, X(x), Y(z), big)) { ctx.font = `italic 600 ${big}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillText(n, X(x) + 1, Y(z) + 1); ctx.fillStyle = c; ctx.fillText(n, X(x), Y(z)); } };
    for (const r of W.regionLabels()) faint(r.name.toUpperCase(), r.x, r.z, 'rgba(255,255,255,0.66)');
    for (const [x, z] of [[0, -770], [0, 770], [-765, 0], [765, 240]]) faint('OPEN SEA', x, z, 'rgba(170,215,235,0.55)');
    for (const L of W.lakes) if (L.name && this.view.k > 2.4 && !L.sunk && fits(L.name, X(L.x), Y(L.z), 10)) tag(L.name, X(L.x), Y(L.z), '#cdeeff', 10);
  }

  // what the signs mean, down the right, and how long a stretch of it is, bottom left
  margin(ctx, W, H, s) {
    const m = [50, 100, 200, 400, 800].find((v) => v * s > 55) || 800, l = m * s, x = 58, y = H - 14; ctx.lineCap = 'butt';
    for (const [c, w] of [['rgba(0,0,0,0.7)', 4], ['#e6e8e1', 1.6]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y); ctx.lineTo(x + l, y); ctx.lineTo(x + l, y - 5); ctx.stroke(); }
    ctx.font = `500 10px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#e6e8e1'; ctx.fillText(`${m} m`, x + l / 2, y - 6);
    if (W < H * 1.55) return;
    const rows = [['You', '#1f86ff', 'arrow'], ['Objective', `rgb(${AMBER})`, 'ring'], ['Enemy site', '#c8402c', 'dia'], ['Cleared site', '#5f9a5a', 'dia'], ['Bivouac', '#e0a63a', 'tri'], ['Vehicle', '#e6e9dc', 'box'], ['Sea mine', '#14181a', 'mine']], w = 98, x0 = W - w - 44, y0 = H - rows.length * 17 - 40;
    ctx.fillStyle = 'rgba(7,14,18,0.72)'; ctx.fillRect(x0, y0, w, rows.length * 17 + 10); ctx.textAlign = 'left';
    rows.forEach(([n, c, k], i) => {
      const a = x0 + 14, b = y0 + 14 + i * 17; ctx.beginPath();
      if (k === 'arrow') { ctx.moveTo(a, b - 6); ctx.lineTo(a + 5, b + 5); ctx.lineTo(a, b + 2.5); ctx.lineTo(a - 5, b + 5); } else if (k === 'dia') { ctx.moveTo(a, b - 5); ctx.lineTo(a + 5, b); ctx.lineTo(a, b + 5); ctx.lineTo(a - 5, b); } else if (k === 'tri') { ctx.moveTo(a, b - 5); ctx.lineTo(a + 5, b + 4); ctx.lineTo(a - 5, b + 4); } else if (k === 'box') ctx.rect(a - 2.5, b - 5, 5, 10); else ctx.arc(a, b, k === 'ring' ? 4.5 : 3, 0, 7);
      ctx.closePath(); if (k === 'ring') { ctx.strokeStyle = c; ctx.lineWidth = 2.4; ctx.stroke(); } else { ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = k === 'mine' ? '#ff785f' : 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = '#e6e8e1'; ctx.fillText(n, a + 13, b + 3.5);
    });
  }
}
