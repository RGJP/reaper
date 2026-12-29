// What a demolition charge does to the world, and how all of it is put back.
// Every plank and panel is a piece of its own in the merged scenery (lod.js, heaps): a run of triangles in some mesh, a box
// round it, and the thing it belongs to, if it was built as part of one (World.tag: a crate, a truck, a tower, a table).
// A blast takes whole any thing it reaches, knocks a ragged hole in what is bigger (walls, decks, fences, roofs), fells trees,
// and brings a house down once enough of its walls are gone. Nothing is thrown away: each blast notes what it changed, and
// undoing the notes in reverse leaves the place exactly as it was built.
import * as THREE from 'three';
import { shatter } from './debris.js';
import { hush } from './lod.js';
import { bare } from './lean.js';
import { AT as HOLLOW, LOBBY, TOP, below } from './hollow.js';
import { BOWL, FRAG, LIP } from './craters.js';
import { AT, SUMP } from './pit.js';
import { smoothstep } from './util.js';
import { vertexMat } from './merge.js';
const SEA = 1; // (world.js)

const REACH = 1.75;   // metres: how far a charge cuts into a wall
const TOUCH = 1.5;    // how near a whole thing has to be to go up
const WHOLE = 9.6;    // things up to this wide go up in one; larger ones get a hole
const RIM = 28;       // the edge of a hole in paving is laid out in so many pieces
const THIN = [[LOBBY.x0, LOBBY.x1, LOBBY.z0, LOBBY.z1], [12.4, 13.6, -42, -40.6]]; // (where the bunker's roof has little under it: the head of its stairs, the air shaft)
const THICK = 1.3;    // the most there can be between what he walks on and the earth under it, for a crater
const FALL = 0.2;     // the share of its walls a house can lose
const STRIP = 0.35;   // height of the courses a hole is made of
const AWAY = 260;     // metres off at which it is all put back
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
const noise = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const gap = (b, p) => Math.hypot(Math.max(b[0] - p.x, p.x - b[1], 0), Math.max(b[2] - p.y, p.y - b[3], 0), Math.max(b[4] - p.z, p.z - b[5], 0));
const meets = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2] && a[4] < b[5] && a[5] > b[4];
const of = (c) => [c.minX, c.maxX, c.minY, c.maxY, c.minZ, c.maxZ];

export class Wreckage {
  constructor(game) { this.g = game; this.sites = []; this.gone = new Set(); this.t = 0; this.later = []; }

  // the box of a piece, worked out the first time anything goes off near it
  boxes(geo) {
    const C = geo.userData.cut; if (C.box) return C.box;
    const n = C.upto.length, B = (C.box = new Float32Array(n * 6)), I = geo.index.array, P = bare(geo.attributes.position); C.dead = new Uint8Array(n);
    for (let i = 0, k = 0; i < n; i++) {
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9, e = 1e9, f = -1e9;
      for (; k < C.upto[i]; k++) { const v = I[k], x = P.getX(v), y = P.getY(v), z = P.getZ(v); if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; if (z < e) e = z; if (z > f) f = z; }
      B.set([a, b, c, d, e, f], i * 6);
    }
    return B;
  }
  // what an objective still needs: the computer to be read, the cage with somebody in it
  keep() {
    const out = [];
    for (const b of this.g.campaign.bases) for (const t of b.tasks) {
      if (t.plant) continue;
      if (t.kind === 'track' || t.kind === 'photo') { for (const q of t.parts) out.push({ x: q.pos.x, z: q.pos.z, r: 1.5, y: q.pos.y }); continue; }
      if (t.kind === 'hack' && !t.done) { const s = t.screen || t.pos; out.push({ x: s.x, z: s.z, r: 1.4, y: s.y, g: 0.5 }); }
      if (t.kind === 'rescue') { const c = b.poi.base && b.poi.base.cell; if (c) out.push({ x: c.exit.x, z: c.exit.z, r: 4, y: b.poi.h, g: 0.5 }); }
    }
    for (const c of this.g.campaign.fires) out.push({ x: c.x, z: c.z, r: 3.2, y: this.g.world.heightAt(c.x, c.z) }); // (the bivouac's fire and its logs)
    return out;
  }
  kept(b) { return this.safe.some((k) => gap(b, { x: k.x, y: Math.max(b[2], Math.min(b[3], k.y + 0.8)), z: k.z }) < k.r); }

  // What is left of box b once the blast has been at it: null if it is out of reach, otherwise the boxes that remain. The hole is
  // laid in courses, each of its own width, the same for a wall as for all that is fixed to it.
  carve(b, p, R) {
    const lo = [b[0], b[2], b[4]], hi = [b[1], b[3], b[5]], P = [p.x, p.y, p.z], s = [0, 1, 2].map((k) => hi[k] - lo[k]);
    const a = s[0] <= s[1] && s[0] <= s[2] ? 0 : s[2] <= s[1] ? 2 : 1; if (s[a] > 1.6) return null; // (too thick)
    const off = Math.max(lo[a] - P[a], P[a] - hi[a], 0); if (off > R * 0.85) return null;
    const v = a === 1 ? (s[0] > s[2] ? 0 : 2) : 1, u = 3 - a - v, r = Math.sqrt(R * R - off * off);
    let v0 = P[v] - r; const v1 = P[v] + r; if (v === 1 && v0 - lo[1] < 0.9) v0 = Math.min(v0, lo[1]); // (down to the floor, to be walked through)
    if (v1 <= lo[v] || v0 >= hi[v] || P[u] + r <= lo[u] || P[u] - r >= hi[u]) return null;
    const out = [], add = (t0, t1, u0, u1) => { if (t1 - t0 < 0.02 || u1 - u0 < 0.02) return; const q = [0, 0, 0, 0, 0, 0]; q[a * 2] = lo[a]; q[a * 2 + 1] = hi[a]; q[v * 2] = t0; q[v * 2 + 1] = t1; q[u * 2] = u0; q[u * 2 + 1] = u1; out.push(q); };
    const from = Math.max(v0, lo[v]), to = Math.min(v1, hi[v]); let cut = 0;
    add(lo[v], from, lo[u], hi[u]); add(to, hi[v], lo[u], hi[u]);
    for (let t = from; t < to - 1e-4;) {
      const k = Math.floor(t / STRIP + 1e-4), e = Math.min(to, (k + 1) * STRIP), m = ((k + 0.5) * STRIP - P[v]) / r, round = Math.sqrt(Math.max(0.05, 1 - m * m)), w = r * (v === 1 && m < 0 ? Math.max(0.72, round) : round);
      const l = P[u] - w * (0.8 + 0.34 * noise(k)), q = P[u] + w * (0.8 + 0.34 * noise(k + 57));
      add(t, e, lo[u], Math.min(hi[u], l)); add(t, e, Math.max(lo[u], q), hi[u]); cut += Math.max(0, Math.min(hi[u], q) - Math.max(lo[u], l)) * (e - t); t = e;
    }
    if (cut < 1e-3) return null;
    out.cut = cut; out.flat = a === 1; return out;
  }
  // The same for a house that comes down: the foot of its walls stays, broken off at all heights.
  stub(b, floor) {
    const w = b[1] - b[0], d = b[5] - b[4], x = w > d, th = Math.min(w, d), out = []; if (b[2] > floor + 0.4 || b[3] < floor + 1.4 || th > 0.45 || Math.max(w, d) < 0.5) return out;
    const lo = x ? b[0] : b[4], hi = x ? b[1] : b[5];
    for (let t = lo; t < hi - 1e-3;) { const k = Math.floor(t / 0.6 + 1e-4), e = Math.min(hi, (k + 1) * 0.6), n = noise(k + (x ? b[4] : b[0]) * 3.1), top = floor + 0.1 + n * n * 1.5; if (e - t > 0.03) out.push(x ? [t, e, b[2], top, b[4], b[5]] : [b[0], b[1], b[2], top, t, e]); t = e; }
    return out;
  }

  // A charge goes off at p. Returns how much of anything went with it.
  // shell: come down from above, so that a house takes it through the roof, and comes down
  // dig: gone off lying on the ground, and so blown a crater in it
  blast(p, shell = false, dig = false) {
    const g = this.g, W = g.world, ph = g.physics; if (W.isle && !W.isle.near(p, 24)) { W.isle.gather(g.renderer, [p], 24, 8000).then(() => this.blast(p, shell, dig)); p = p.clone(); return 0; } this.safe = this.keep(); // (so far off that what stands there has to be fetched first)
    const N = this.note(p, 3);
    const fl = W.floorAt(p.x, p.z, p.y), rig = W.pois.find((q) => q.sea && Math.max(Math.abs(p.x - q.x), Math.abs(p.z - q.z)) < q.half + 20), ground = p.y > fl - 0.6 ? fl : W.heightAt(p.x, p.z), toc = W.toc, own = (b) => toc && toc.in({ x: (b[0] + b[1]) / 2, z: (b[4] + b[5]) / 2 }, 0.5); // (the command centre goes down its own way: toc.js)
    const reach = [p.x - 3, p.x + 3, p.y - 3, p.y + 3, p.z - 3, p.z + 3], hit = new Set(), left = [];
    W.things.forEach((b, id) => {
      if (!b || this.gone.has(id) || Math.max(b[1] - b[0], b[5] - b[4]) > WHOLE || !meets(b, reach) || own(b)) return;
      if (gap(b, p) < TOUCH && !this.kept(b)) hit.add(id); else left.push(b);
    });
    // an objective's own target is not cut into: it goes up with its task, or not at all (campaign.js)
    for (const b of g.campaign.bases) for (const t of b.tasks) for (const { mesh } of t.parts || [t]) if (t.plant && mesh && mesh.parent) { const q = new THREE.Box3().setFromObject(mesh); left.push([q.min.x, q.max.x, q.min.y, q.max.y, q.min.z, q.max.z]); }
    this.bits = []; this.chunks = 0;
    this.fell(N, hit);
    // holes in what is left standing
    this.each(reach, (mesh, i, b, thing) => {
      if (thing >= 0) { const t = W.things[thing]; if (t && Math.max(t[1] - t[0], t[5] - t[4]) <= WHOLE) return; } // (whole, or not at all)
      if (b[3] < ground + 0.32 && b[3] < p.y || own(b) || this.kept(b)) return;
      if (thing < 0 && b[3] < TOP + 0.05 && below((b[0] + b[1]) / 2, TOP - 1, (b[4] + b[5]) / 2)) return; // (the bunker's own walls and its roof are too thick for any charge: bunker.js)
      if (rig && b[3] < rig.h + 0.32 && b[3] > rig.h - 2) return; // (a rig's deck holds: there is nothing under it but the sea)
      const most = Math.max(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
      if (this.square(mesh, i, b)) { const rest = this.carve(b, p, REACH); if (rest) { this.rubble(mesh, i, b, rest, p); this.swap(N, mesh, i, rest, b); } return; }
      if (gap(b, p) > REACH * 0.85) return;
      const d = Math.hypot((b[0] + b[1]) / 2 - p.x, (b[2] + b[3]) / 2 - p.y, (b[4] + b[5]) / 2 - p.z);
      if (most < 2.6) { if (d < REACH * 1.1) { this.scrap(mesh, i); this.swap(N, mesh, i, []); } } else this.nick(N, mesh, i, p);
    });
    const walls = new Map();
    for (const c of [...ph.query(reach[0], reach[4], reach[1], reach[5])]) {
      if (!c.alive || c.keep) continue; const b = of(c);
      if (c.kind === 'tree') { if (Math.hypot(c.x - p.x, c.z - p.z) < c.r + 1.6 && c.minY < p.y + 1 && c.maxY > p.y - 1.5) this.tree(N, c); continue; }
      if (c.type === 'ramp' || c.type === 'rock' || !['static', 'fence', 'glass'].includes(c.kind) || c.maxY < ground + 0.32 && c.maxY < p.y || own(b) || this.kept(b)) continue;
      if (left.some((t) => b[0] > t[0] - 0.5 && b[1] < t[1] + 0.5 && b[4] > t[4] - 0.5 && b[5] < t[5] + 0.5 && b[3] < t[3] + 0.8)) continue; // (that of something still whole)
      if (c.type === 'cyl') { if (c.r < 0.6 && gap(b, p) < 1.1) this.take(N, c); continue; }
      const rest = this.carve(b, p, REACH); if (!rest) continue;
      this.take(N, c); for (const q of rest) this.give(N, c, q);
      if (!rest.flat && c.kind !== 'fence') { const x = (b[0] + b[1]) / 2, z = (b[4] + b[5]) / 2, h = W.houses.find((o) => o.top !== undefined && x > o.minX - 0.4 && x < o.maxX + 0.4 && z > o.minZ - 0.4 && z < o.maxZ + 0.4 && b[3] < o.top + 0.4); if (h) walls.set(h, (walls.get(h) || 0) + rest.cut); }
    }
    if (shell) { const h = W.houses.find((o) => o.top !== undefined && p.x > o.minX && p.x < o.maxX && p.z > o.minZ && p.z < o.maxZ && p.y > o.top - 2.5); if (h) walls.set(h, (walls.get(h) || 0) + 0.21 * 2 * (h.maxX - h.minX + h.maxZ - h.minZ) * Math.min(4.5, h.top - h.y0 - 1.2)); }
    // too much of its walls gone: the house comes down
    for (const [h, cut] of walls) {
      if (h.firm || own([h.minX, h.maxX, 0, 0, h.minZ, h.maxZ])) continue;
      const H = Math.min(4.5, h.top - h.y0 - 1.2); N.houses.push({ h, hurt: h.hurt || 0 }); h.hurt = (h.hurt || 0) + cut / (2 * (h.maxX - h.minX + h.maxZ - h.minZ) * H);
      if (h.hurt > FALL && !this.kept([h.minX, h.maxX, h.y0, h.top, h.minZ, h.maxZ])) { this.settle(N); this.collapse(N, h); } // (what the hole left of its walls goes too)
    }
    if (dig) { this.settle(N); this.dent(N, +dig); }
    const some = N.edits.length + N.took.length + N.trees.length + N.houses.length + (N.dent ? 1 : 0);
    if (some) { this.settle(N); this.debris(p, N.down ? 46 : hit.size ? 30 : 14); this.keepNote(N); W.stirred++; this.drop(N, p, N.r + 3); if (g.bandit) g.bandit.shaken(p, N.r + 1); }
    return some;
  }

  note(p, r) { return { p: p.clone(), r, edits: [], added: [], fell: [], took: [], put: [], trees: [], ladders: [], lights: [], houses: [], things: [] }; }

  // A hand grenade breaks nothing that stands, but it leaves a small crater
  scrape(at, s = FRAG) {
    const g = this.g, W = g.world; if (W.isle && !W.isle.near(at, 6)) return; this.safe = this.keep();
    const N = this.note(at.clone().setY(at.y + 0.08), 1);
    this.dent(N, s); if (!N.dent) return; this.settle(N); this.keepNote(N); W.stirred++; this.drop(N, N.p, N.r + 0.5);
  }

  // Anything else that goes up on the ground, or no more than `reach` above it: a vehicle, a generator, the drone (soft: the higher, the less)
  pit(at, s, reach, soft = false) {
    const y = this.g.physics.groundAt(at.x, at.z, at.y + 0.3, 0.1), h = Math.max(0, at.y - y); if (h < reach) this.scrape(at.clone().setY(y), soft ? s * (1 - 0.6 * h / reach) : s);
  }

  // ---------------- the ground itself ----------------
  // (moved: something stands on the very spot, and it opens beside that instead)
  dent(N, s = 1, moved = false) {
    const g = this.g, W = g.world, ph = g.physics, p = N.p, B = BOWL * s, R = B * LIP + 0.6, out = [], laid = this.paving(p, R), y0 = laid.solid ? laid.solid.y : W.heightAt(p.x, p.z), ys = Math.max(y0, laid.top(p.x, p.z)), box = [p.x - R, p.x + R, y0 - 0.9, ys + 0.9, p.z - R, p.z + R];
    if (!moved && p.y - 0.15 - ys > 0.24) { const y = ph.groundAt(p.x, p.z, p.y - 0.35, 0.05), top = ph.groundAt(p.x, p.z, p.y, 0.05); if (y < p.y - 0.2 && p.y - y < (W.cratered(p.x, p.z) ? 2.4 : 1.5) && top < y + 0.5) { N.p = p.clone().setY(y + 0.15); this.dent(N, s); return; } } // (on something low, or the broken edge of an earlier one, and that has just gone from under it; or on the footing of a wall, which stays: then beside it)
    if (Math.abs(p.y - 0.15 - ys) > 0.24 || ys - y0 > THICK || laid.firm(p.x, p.z) || W.below(p) || !laid.solid && W.depthAt(p.x, p.z) > -0.1 || W.toc && W.toc.in(p, 0.5)) return; // (not on an upper floor, a rig, a ship or in the bunker: there is no ground there)
    // What stands on the ground holds it: nothing is left hanging over a hole. Trees in the middle of it go.
    if (s === 1) for (const c of [...ph.query(box[0], box[4], box[1], box[5])]) if (c.alive && c.type === 'cyl' && c.kind === 'tree' && c.maxY - c.minY > 1.5 && Math.hypot(c.x - p.x, c.z - p.z) < BOWL * 0.85 + c.r && c.minY < p.y + 1 && c.maxY > p.y - 1.5) this.tree(N, c);
    const trunks = []; for (const c of ph.query(box[0], box[4], box[1], box[5])) {
      if (!c.alive || c.body || c.kind === 'vehicle' || c.minY > box[3] || c.maxY < box[2] || laid.flat(c)) continue; if (c.type === 'cyl') { out.push([c.x, c.x, c.z, c.z, c.r]); if (c.kind === 'tree') trunks.push(c); } else out.push([c.minX, c.maxX, c.minZ, c.maxZ, c.type === 'rock' ? -0.12 * (c.maxX - c.minX) : 0]);
    }
    const F = this.footing(p, y0, s, ys); if (F.slab) return; out.push(...F.out);
    for (const k of this.safe) if (Math.abs(k.y - y0) < 2 && Math.hypot(k.x - p.x, k.z - p.z) < R + k.r) out.push([k.x, k.x, k.z, k.z, k.g ?? k.r]); // (g: how much of the ground there has to stay, when what stands on it looks after itself)
    const among = (l) => (x, z) => { let m = 1; for (const q of l) { const d = Math.hypot(Math.max(q[0] - x, 0, x - q[1]), Math.max(q[2] - z, 0, z - q[3])) - q[4]; if (d < 0.8) m = Math.min(m, smoothstep(0.1, 0.8, d)); if (m <= 0) return 0; } return laid.firm(x, z) ? 0 : laid.solid ? m * laid.edge(x, z) : m; }, open = among(out); open.within = (x, z, s) => among(out.filter((q) => q[0] - q[4] - 0.8 < x + s && q[1] + q[4] + 0.8 > x && q[2] - q[4] - 0.8 < z + s && q[3] + q[4] + 0.8 > z)); // (within: the same for one square of the land)
    if (open(p.x, p.z) < 0.45 && !moved) { for (let r = 0.3; r < 2.6; r += 0.3) for (let k = 0; k < 12; k++) { const x = p.x + Math.cos(k * 0.5236) * r, z = p.z + Math.sin(k * 0.5236) * r, y = Math.max(laid.solid ? y0 : W.heightAt(x, z), laid.top(x, z)); if (open(x, z) < 0.6 || Math.abs(y - ys) > 0.5 + r * 0.5) continue; N.p = p.clone().set(x, y + 0.15, z); this.dent(N, s, true); return; } }
    if (open(p.x, p.z) < 0.2) return; laid.clear = (x, z) => open(x, z) > 0.6;
    const low = Math.max(W.coastAt(p.x, p.z) < 24 ? SEA + 0.12 : -1e9, laid.solid && laid.solid.under && THIN.some(([a, b, c, d]) => Math.hypot(Math.max(HOLLOW.x + a - p.x, 0, p.x - HOLLOW.x - b), Math.max(HOLLOW.z + c - p.z, 0, p.z - HOLLOW.z - d)) < R) ? TOP - 0.45 : -1e9, ...W.lakes.filter((l) => !l.sunk && W.lakeDist(l, p.x, p.z) < l.r * 1.12 + 5).map((l) => l.level + 0.1)); // (never down to the water)
    // how far out the paving breaks away, all the way round: up to whatever stands on it
    const big = among(out.filter((q) => q[1] - q[0] + q[4] * 2 > 0.7 || q[3] - q[2] + q[4] * 2 > 0.7)), rim = Array.from({ length: RIM }, (_, k) => { const a = k / RIM * Math.PI * 2, to = B * (0.86 + 0.15 * noise(k * 1.7 + p.x * 3.1 + p.z)); let r = 0.15; while (r < to) { const x = p.x + Math.cos(a) * (r + 0.1), z = p.z + Math.sin(a) * (r + 0.1); if (big(x, z) < 0.3 || laid.firm(x, z) || laid.solid && laid.edge(x, z) < 0.3) break; r += 0.1; } return Math.min(r, to); });
    laid.rim = (a) => { const k = ((a / (Math.PI * 2)) % 1 + 1) % 1 * RIM, i = Math.floor(k); return rim[i] + (rim[(i + 1) % RIM] - rim[i]) * (k - i); };
    const D = (N.dent = { note: (laid.solid ? W.scars : W.craters).dig(p, open, low, s, laid), grass: [], sown: [], lays: [] }); N.r = Math.max(N.r, D.note.r);
    this.breach(N, laid, rim, s);
    // what grew there, and the small things lying about
    const maps = [W.grass, ...(W.under || [])], w = W.grassW, cs = W.grassCs, half = (w - 1) * cs / 2, r = Math.max(1.8, (BOWL + 2.3) * s);
    for (let j = Math.max(0, Math.ceil((p.z - r + half) / cs)); j <= Math.min(w - 1, Math.floor((p.z + r + half) / cs)); j++) for (let i = Math.max(0, Math.ceil((p.x - r + half) / cs)); i <= Math.min(w - 1, Math.floor((p.x + r + half) / cs)); i++) {
      if (Math.hypot(i * cs - half - p.x, j * cs - half - p.z) > r) continue; const at = (j * w + i) * 4; D.grass.push([at, maps.map((m) => m.gTex.image.data[at + 3])]);
    }
    this.mow(D.grass, true);
    const near = (x, z) => Math.hypot(x - p.x, z - p.z) < B * 1.06 && open(x, z) > 0.4, T = { es: [], leaves: [] }, M = new THREE.Matrix4();
    for (const G of W.groves) for (const e of G.entries) if (e.m !== NOWHERE && near(e.x, e.z) && !trunks.some((c) => Math.hypot(c.x - e.x, c.z - e.z) < 0.4)) { T.es.push([e, e.m]); e.m = NOWHERE; e.block.put(e, NOWHERE); W.todo = W.todo || []; if (!W.todo.includes(G)) W.todo.push(G); for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const k = ph._key(Math.floor(e.x / 8) + x, Math.floor(e.z / 8) + z), a = ph.leaves.get(k); if (a) for (let i = a.length - 1; i >= 0; i--) if (Math.hypot(a[i].x - e.x, a[i].z - e.z) < 0.5) T.leaves.push([k, a.splice(i, 1)[0]]); } }
    if (T.es.length) N.trees.push(T);
    for (const c of W.culled) {
      const m = c.obj; if (Math.hypot(c.x - p.x, c.z - p.z) > c.r + R + 20) continue;
      if (m.isInstancedMesh && !m.position.lengthSq()) { const wide = (m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).radius, A = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) { const o = i * 16; if (Math.abs(A[o + 13] - y0) > 2.5 || !near(A[o + 12], A[o + 14]) || wide * Math.hypot(A[o], A[o + 1], A[o + 2]) > (s < 1 ? 1.2 : 1.7)) continue; m.getMatrixAt(i, M); if (!A[o + 15] || !M.determinant()) continue; D.sown.push([m, i, M.clone()]); m.setMatrixAt(i, NOWHERE); m.instanceMatrix.needsUpdate = true; } }
      else if (m.isMesh && m.renderOrder === 21 && m.geometry.index && !m.geometry.userData.cut && !m.position.lengthSq()) this.unlay(D, m, p, B * 1.25); // (gravel, tracks and dirt laid over the ground)
    }
    for (const v of g.campaign.vehicles) if (v.car && !v.dead && v.parked && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 8) { const y = W.floorAt(v.pos.x, v.pos.z, v.pos.y); if (Math.abs(y - v.pos.y) < 2.2) { v.pos.y = y; v.settle = 1; } }
    g.campaign.lamps.dug(p, R);
    for (let i = 0; i < 3; i++) g.effects.burst(p.clone().setY(y0 + 0.3), null, [0x4a3626, 0x5d4732, 0x3a2b1f][i], s < 1 ? 7 : 12, s < 1 ? 3 + i : 5 + i * 2); // (earth thrown up)
  }
  // What is laid flat on the ground round p, and gives way with it: concrete, tarmac, a house's floor, the top of a quay.
  // top(x, z): how high it is there; firm: a deck with nothing under it to dig in; flat(c): is that what a man walks on there
  paving(p, R) {
    const W = this.g.world, ys = p.y - 0.15, list = [], tops = [], decks = (W.decks || []).filter((d) => d.minX < p.x + R && d.maxX > p.x - R && d.minZ < p.z + R && d.maxZ > p.z - R && !(d.under && ys < d.y - 0.9));
    const hung = (x, z) => decks.find((d) => x > d.minX && x < d.maxX && z > d.minZ && z < d.maxZ), none = (x, z, d) => !!d && (d.under || d.y - W.heightAt(x, z) > THICK || W.depthAt(x, z) > -0.1), D0 = hung(p.x, p.z), solid = D0 && D0.solid && none(p.x, p.z, D0) ? D0 : null, down = solid ? 2.2 : 0.5; // (solid: concrete all the way down, and no earth)
    this.each([p.x - R, p.x + R, ys - down, ys + 0.3, p.z - R, p.z + R], (mesh, i, b) => {
      if (b[3] > ys + 0.3) return; const sq = this.square(mesh, i, b); list.push({ mesh, i, b, sq }); if (Math.min(b[1] - b[0], b[5] - b[4]) < 0.5) return; if (sq) { tops.push([b[0], b[1], b[4], b[5], b[3]]); return; }
      const geo = mesh.geometry, C = geo.userData.cut, I = geo.index.array, P = bare(geo.attributes.position);
      for (let k = i ? C.upto[i - 1] : 0; k < C.upto[i]; k += 3) { const v = [0, 1, 2].map((m) => [P.getX(I[k + m]), P.getY(I[k + m]), P.getZ(I[k + m])]), [A, B, D] = v, area = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]); if (area < 1e-4) continue; tops.push([Math.min(A[0], B[0], D[0]), Math.max(A[0], B[0], D[0]), Math.min(A[2], B[2], D[2]), Math.max(A[2], B[2], D[2]), Math.max(A[1], B[1], D[1]), v, area]); }
    });
    const in3 = (v, area, x, z) => { let y = 0; for (let m = 0; m < 3; m++) { const a = v[(m + 1) % 3], b = v[(m + 2) % 3], f = ((b[2] - a[2]) * (x - a[0]) - (b[0] - a[0]) * (z - a[2])) / area; if (f < -1e-4) return -1e9; y += f * v[m][1]; } return y; };
    return { list, ys, down, solid, base: solid ? solid.y - 0.06 : 0, firm: (x, z) => (solid ? hung(x, z) !== solid : none(x, z, hung(x, z))),
      edge: (x, z) => smoothstep(0.1, 0.8, Math.min(x - solid.minX, solid.maxX - x, z - solid.minZ, solid.maxZ - z)),
      top: (x, z) => { const d = hung(x, z); let y = d && !(W.dents && W.floorAt(x, z, ys) !== d.y) ? d.y : -1e9; for (const t of tops) if (t[4] > y && x >= t[0] && x <= t[1] && z >= t[2] && z <= t[3]) { const h = t[5] ? in3(t[5], t[6], x, z) : t[4]; if (h > y) y = h; } return y; },
      flat: (c) => (solid || !c.keep) && !c.bowl && c.kind === 'static' && (c.type === 'box' || c.type === 'cyl' && c.r > 0.6) && (c.maxY < ys + 0.06 || c.maxY < ys + 0.3 && Math.min(c.maxX - c.minX, c.maxZ - c.minZ) > 0.5) }; // (however narrow, if it is no higher than the ground: a strip that an earlier hole left of the paving holds nothing up)
  }
  // The paving taken out along the rim, the broken side of it showing, and pieces of it thrown out round the hole
  breach(N, laid, rim, s) {
    const p = N.p, ph = this.g.physics, W = this.g.world, V = rim.map((r, k) => [Math.cos(k / RIM * Math.PI * 2) * r, Math.sin(k / RIM * Math.PI * 2) * r]), far = Math.max(...rim); let best = null;
    const split = (poly, f) => { const keep = [], go = [], seam = []; for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], x = f(A), y = f(B); (x > 0 ? keep : go).push(A); if (x > 0 !== y > 0) { const m = x / (x - y), M = A.map((q, n) => q + (B[n] - q) * m); keep.push(M); go.push(M); seam.push(M); } } return [keep, go, seam]; };
    for (const { mesh, i, b } of laid.list) {
      if (Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[1]), Math.max(b[4] - p.z, 0, p.z - b[5])) >= far) continue;
      const S = this.corners(mesh, i), o = S.pos.position, nrm = S.pos.normal, col = S.pos.color, thick = Math.max(0.02, Math.min(b[3] - b[2], s < 1 ? 0.12 : 0.24)), deep = b[3] < laid.ys - 0.5, out = []; let cut = false;
      for (let t = 0; t < S.rows.length; t += 3) {
        const tri = [S.rows[t], S.rows[t + 1], S.rows[t + 2]], X = tri.map((v) => v[o] - p.x), Z = tri.map((v) => v[o + 2] - p.z);
        if (Math.min(...X) > far || Math.max(...X) < -far || Math.min(...Z) > far || Math.max(...Z) < -far) { out.push(...tri); continue; }
        const kept = [], sides = []; let any = false;
        for (let k = 0; k < RIM; k++) { // (a slice of the round at a time)
          const A = V[k], B = V[(k + 1) % RIM], side = (q, f) => (v) => ((v[o + 2] - p.z) * q[0] - (v[o] - p.x) * q[1]) * f; let poly = split(tri, side(A, 1))[0]; if (poly.length < 3) continue; poly = split(poly, side(B, -1))[0]; if (poly.length < 3) continue;
          const [keep, go, seam] = split(poly, (v) => (v[o] - p.x - A[0]) * (B[1] - A[1]) - (v[o + 2] - p.z - A[1]) * (B[0] - A[0])); if (go.length > 2) any = true; if (keep.length > 2) kept.push(keep);
          if (seam.length === 2 && !deep && nrm !== undefined && tri[0][nrm + 1] > 0.5) sides.push([seam, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2]);
        }
        if (!any) { out.push(...tri); continue; }
        cut = true; for (const q of kept) for (let k = 1; k < q.length - 1; k++) out.push(q[0], q[k], q[k + 1]);
        for (const [[m, n], nx, nz] of sides) {
          const l = Math.hypot(nx, nz) || 1, flip = (n[o] - m[o]) * nz - (n[o + 2] - m[o + 2]) * nx < 0, [a, c] = flip ? [n, m] : [m, n], make = (v, d) => { const r = v.slice(); r[o + 1] -= d; r[nrm] = -nx / l; r[nrm + 1] = 0; r[nrm + 2] = -nz / l; if (col !== undefined) for (let k = 0; k < 3; k++) r[col + k] *= 0.62 - d * 0.8; return r; };
          out.push(make(a, 0), make(c, 0), make(a, thick), make(c, 0), make(c, thick), make(a, thick));
        }
      }
      if (!cut) continue; const C = mesh.geometry.userData.cut, wide = (b[1] - b[0]) * (b[5] - b[4]); const near = b[3] > laid.ys - 0.03 ? 1000 : 0; if (nrm !== undefined && wide > 1 && wide + near > (best ? best.wide : 1)) best = { wide: wide + near, mesh, S, row: S.rows.find((r) => r[nrm + 1] > 0.5) || S.rows[0] };
      if (out.length) { const T = this.tray(N, mesh, S); T.rows.push(...out); T.upto.push(T.rows.length); T.size.push(C.size[i]); } this.blank(N, mesh.geometry, i, i ? C.upto[i - 1] : 0, C.upto[i], mesh.geometry.index.array);
    }
    // what he walks on there, in courses
    for (const c of [...ph.query(p.x - far, p.z - far, p.x + far, p.z + far)]) {
      if (!c.alive || c.body || !laid.flat(c) || c.maxY < laid.ys - laid.down) continue; const z0 = Math.max(c.minZ, p.z - far), z1 = Math.min(c.maxZ, p.z + far), wide = (z) => { if (c.type !== 'cyl') return [c.minX, c.maxX]; const w = Math.sqrt(Math.max(0, c.r * c.r - (z - c.z) ** 2)); return [c.x - w, c.x + w]; }; if (z1 - z0 < 0.02) continue;
      const add = (a, e, l, h) => { if (h - l > 0.03 && e - a > 0.02) this.give(N, c, [l, h, c.minY, c.maxY, a, e]); }; this.take(N, c); const solid = (a, e) => { if (c.type !== 'cyl') { add(a, e, c.minX, c.maxX); return; } for (let z = a; z < e - 1e-3; z += STRIP) { const q = Math.min(e, z + STRIP); add(z, q, ...wide((z + q) / 2)); } };
      solid(c.minZ, z0); solid(z1, c.maxZ);
      for (let z = z0; z < z1 - 1e-3; z += STRIP) { const e = Math.min(z1, z + STRIP), m = (z + e) / 2 - p.z, [l, h] = wide((z + e) / 2); let a = 1e9, q = -1e9; for (let k = 0; k < RIM; k++) { const A = V[k], B = V[(k + 1) % RIM]; if (A[1] > m === B[1] > m) continue; const x = p.x + A[0] + (B[0] - A[0]) * (m - A[1]) / (B[1] - A[1]); a = Math.min(a, x); q = Math.max(q, x); } if (a > q) { add(z, e, l, h); continue; } add(z, e, l, Math.min(h, a)); add(z, e, Math.max(l, q), h); }
    }
    if (laid.solid) for (let x = -far; x < far; x += 0.4) for (let z = -far; z < far; z += 0.4) { const X = p.x + x + 0.2, Z = p.z + z + 0.2, d = Math.hypot(x + 0.2, z + 0.2); if (d > laid.rim(Math.atan2(z + 0.2, x + 0.2)) + 0.3) continue; const y = Math.min(W.scars.over(X, Z, -1e9), laid.ys); if (y > -1e8) N.put.push(ph.add({ type: 'box', kind: 'static', bowl: true, minX: X - 0.2, maxX: X + 0.2, minY: laid.ys - 2.7, maxY: y, minZ: Z - 0.2, maxZ: Z + 0.2 })); }
    // slabs of it, lying tilted on what was thrown out
    if (!best) return; const T = this.tray(N, best.mesh, best.S), { position: o, normal: nrm, color: col } = best.S.pos, M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < (s < 1 ? 5 : 13); i++) {
      const r = (n) => noise(i * 7.3 + n + p.x + p.z * 1.7), a = r(1) * 6.283, d = BOWL * s * (i % 4 === 0 ? 0.55 + r(2) * 0.3 : 1.02 + r(2) * 0.6), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (laid.firm(x, z) || !laid.clear(x, z)) continue;
      const k = s < 1 ? 0.3 : 1, size = [(0.28 + r(3) * 0.6) * k, (0.09 + r(4) * 0.08) * (s < 1 ? 0.5 : 1), (0.22 + r(5) * 0.45) * k], y = Math.max(laid.solid ? W.scars.over(x, z, -1e9) : W.heightAt(x, z), d < laid.rim(a) ? -1e9 : laid.top(x, z)) + size[1] * 0.3; if (y > laid.ys + 0.5) continue;
      const g = new THREE.BoxGeometry(...size).toNonIndexed(), P = g.attributes.position, G = g.attributes.normal; for (let q = 0; q < P.count; q++) if (P.getX(q) > 0 && P.getZ(q) > 0) { P.setX(q, P.getX(q) * 0.55); P.setZ(q, P.getZ(q) * 0.8); } // (a corner broken off)
      E.set((r(6) - 0.5) * 0.8, r(7) * 6.283, (r(8) - 0.5) * 0.8); M.compose(v.set(x, y, z), Q.setFromEuler(E), one);
      for (let q = 0; q < P.count; q++) { const n = best.row.slice(); v.fromBufferAttribute(P, q).applyMatrix4(M); n[o] = v.x; n[o + 1] = v.y; n[o + 2] = v.z; v.fromBufferAttribute(G, q); const up = v.y > 0.5; v.applyQuaternion(Q); n[nrm] = v.x; n[nrm + 1] = v.y; n[nrm + 2] = v.z; if (col !== undefined) for (let c = 0; c < 3; c++) n[col + c] *= up ? 0.9 : 0.62; T.rows.push(n); }
      T.upto.push(T.rows.length); T.size.push(Math.hypot(...size));
    }
  }
  // What stands on the ground round p, as boxes a hole has to keep clear of; and whether p itself is on something that cannot be dug in
  footing(p, y0, s = 1, ys = y0) {
    { const x = AT.x + SUMP[0], z = AT.z + SUMP[1], r = SUMP[2] * 1.22, d = Math.hypot(p.x - x, p.z - z); if (d < r + 0.8) return { slab: true, out: [] }; if (d < 14) this.pool = [x, x, z, z, r]; else this.pool = null; } // (the red water on the floor of the mine is a sheet: it stays whole)
    const R = BOWL * s * LIP + 0.6, box = [p.x - R, p.x + R, y0 - 0.9, ys + 0.9, p.z - R, p.z + R], out = []; let slab = false; this.each(box, (mesh, i, b) => {
      if (b[2] > ys + 0.35 || b[3] < p.y + 0.15 || slab) return; // (what is laid flat gives way: paving)
      const on = p.x > b[0] && p.x < b[1] && p.z > b[4] && p.z < b[5];
      if (this.square(mesh, i, b)) { if (on) { return; } out.push([b[0], b[1], b[4], b[5], 0]); return; }
      if (Math.min(b[1] - b[0], b[5] - b[4]) < 1 && !on) { out.push([b[0], b[1], b[4], b[5], 0]); return; }
      // (something large, or lying askew: each of its triangles for itself)
      const geo = mesh.geometry, C = geo.userData.cut, I = geo.index.array, P = bare(geo.attributes.position); for (let k = i ? C.upto[i - 1] : 0; k < C.upto[i]; k += 3) { const x = [0, 1, 2].map((m) => P.getX(I[k + m])), y = [0, 1, 2].map((m) => P.getY(I[k + m])), z = [0, 1, 2].map((m) => P.getZ(I[k + m])), q = [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z), 0]; if (q[0] > box[1] || q[1] < box[0] || q[2] > box[5] || q[3] < box[4] || Math.min(...y) > ys + 0.35 || Math.max(...y) < y0 - 0.3) continue; if (p.x > q[0] && p.x < q[1] && p.z > q[2] && p.z < q[3]) { const s = (m, n) => (x[n] - x[m]) * (p.z - z[m]) - (z[n] - z[m]) * (p.x - x[m]), a = s(0, 1), e = s(1, 2), f = s(2, 0); if (a > 0 === e > 0 && e > 0 === f > 0 && Math.max(...y) > y0 - 0.02) slab = true; continue; } out.push(q); }
    });
    if (this.pool) out.push(this.pool); return { slab, out };
  }
  mow(list, off) { const W = this.g.world; [W.grass, ...(W.under || [])].forEach((m, n) => { const t = m.gTex; for (const [at, was] of list) { t.image.data[at + 3] = off ? 0 : was[n]; t.addUpdateRange(at, 4); } if (list.length) t.needsUpdate = true; }); }
  unlay(D, m, p, r) {
    const geo = m.geometry, I = geo.index.array, P = bare(geo.attributes.position);
    for (let k = 0; k < I.length; k += 3) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let a = 0; a < 3; a++) { const x = P.getX(I[k + a]), z = P.getZ(I[k + a]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } if (I[k] === I[k + 1] || Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1)) > r) continue; D.lays.push([geo, k, I.slice(k, k + 3)]); I.fill(I[k], k, k + 3); geo.index.addUpdateRange(k, 3); geo.index.needsUpdate = true; }
  }
  fillIn(N) {
    const D = N.dent, W = this.g.world; N.dent = null; this.g.campaign.lamps.dug(N.p, D.note.r + 1); D.note.by.undo(D.note); this.mow(D.grass, false); for (const [m, i, was] of D.sown) { m.setMatrixAt(i, was); m.instanceMatrix.needsUpdate = true; } for (const [geo, k, was] of D.lays) { geo.index.array.set(was, k); geo.index.addUpdateRange(k, 3); geo.index.needsUpdate = true; }
    for (const v of this.g.campaign.vehicles) if (v.car && !v.dead && v.parked && Math.hypot(v.pos.x - N.p.x, v.pos.z - N.p.z) < 8) { const y = W.floorAt(v.pos.x, v.pos.z, v.pos.y); if (Math.abs(y - v.pos.y) < 2.6) { v.pos.y = y; v.settle = 1; } }
  }
  // every piece of scenery whose box meets this one
  each(box, fn) {
    const W = this.g.world, own = W.aparts.flatMap((a) => a.list);
    for (const c of [...W.culled]) {
      const m = c.obj, geo = m.geometry, C = geo && geo.userData.cut; if (!C || !geo.index || geo.userData.off || own.includes(c)) continue;
      const q = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox); if (q.min.x > box[1] || q.max.x < box[0] || q.min.z > box[5] || q.max.z < box[4] || q.min.y > box[3] || q.max.y < box[2]) continue;
      const B = this.boxes(geo), n = C.upto.length; for (let i = 0; i < n; i++) { const o = i * 6; if (C.dead[i] || B[o] > box[1] || B[o + 1] < box[0] || B[o + 2] > box[3] || B[o + 3] < box[2] || B[o + 4] > box[5] || B[o + 5] < box[4]) continue; fn(m, i, [B[o], B[o + 1], B[o + 2], B[o + 3], B[o + 4], B[o + 5]], C.thing ? C.thing[i] : -1); }
    }
  }
  // whole things, gone: their pieces, what stood for them to walk into, the ladders and lamps on them
  fell(N, ids) {
    if (!ids.size) return; const g = this.g, W = g.world, all = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9], list = [];
    for (const id of ids) { const b = W.things[id]; this.gone.add(id); N.things.push(id); list.push(b); for (let k = 0; k < 6; k += 2) { all[k] = Math.min(all[k], b[k]); all[k + 1] = Math.max(all[k + 1], b[k + 1]); } }
    this.each(all, (m, i, b, thing) => { if (ids.has(thing)) { this.scrap(m, i); this.swap(N, m, i, []); } });
    for (const c of [...g.physics.query(all[0], all[4], all[1], all[5])]) {
      if (!c.alive || !['static', 'fence', 'glass'].includes(c.kind) || c.type === 'rock' || c.keep) continue; const x = (c.minX + c.maxX) / 2, z = (c.minZ + c.maxZ) / 2;
      if (list.some((b) => x > b[0] - 0.3 && x < b[1] + 0.3 && z > b[4] - 0.3 && z < b[5] + 0.3 && c.minX > b[0] - 0.8 && c.maxX < b[1] + 0.8 && c.minZ > b[4] - 0.8 && c.maxZ < b[5] + 0.8 && c.minY > b[2] - 1.6 && c.maxY < b[3] + 1.2 && c.maxY > b[2] + 0.1)) this.take(N, c);
    }
    for (const b of list) this.fittings(N, b);
    for (const h of W.houses) if (h.top !== undefined && list.some((b) => Math.abs(b[0] + b[1] - h.minX - h.maxX) < 1 && Math.abs(b[4] + b[5] - h.minZ - h.maxZ) < 1 && b[1] - b[0] > (h.maxX - h.minX) * 0.8)) this.open(N, h); // (a tent)
    N.r = Math.max(N.r, Math.hypot(all[1] - all[0], all[5] - all[4]) / 2 + 2);
  }
  fittings(N, b) {
    const g = this.g, W = g.world, L = g.campaign.lights;
    W.ladders = W.ladders.filter((l) => { const on = l.x > b[0] - 0.8 && l.x < b[1] + 0.8 && l.z > b[4] - 0.8 && l.z < b[5] + 0.8 && l.minY < b[3] && l.maxY > b[2]; if (on) N.ladders.push(l); return !on; });
    for (const l of L.fixed) if (!l.gone && l.c.x > b[0] - 0.3 && l.c.x < b[1] + 0.3 && l.c.y > b[2] && l.c.y < b[3] + 0.5 && l.c.z > b[4] - 0.3 && l.c.z < b[5] + 0.3) { N.lights.push([l, l.dead]); L.hit(l, null, true); l.gone = true; for (const q of [l.husk, l.off]) if (q) q.visible = false; } // (nor is a lamp that was out already left hanging there)
  }
  // no longer a room: daylight and rain come in (as toc.js does it)
  open(N, h) { const W = this.g.world; N.houses.push({ h, hurt: h.hurt || 0, top: h.top }); h.top = undefined; this.room(h, -999); W.stirred++; }
  room(h, v) { const R = this.g.world.rooms; if (!R || !R.data) return; R.data[(this.g.world.houses.indexOf(h) * R.tex.image.width + 1) * 4 + 1] = v; R.tex.needsUpdate = true; }

  collapse(N, h) {
    const g = this.g, W = g.world, floor = h.y0 + 1.2, top = h.top, box = [h.minX - 1, h.maxX + 1, floor - 0.6, top + 8, h.minZ - 1, h.maxZ + 1], ids = new Set();
    const inside = (b, m) => { const x = (b[0] + b[1]) / 2, z = (b[4] + b[5]) / 2; return x > h.minX - m && x < h.maxX + m && z > h.minZ - m && z < h.maxZ + m && b[1] - b[0] < h.maxX - h.minX + 2.5 && b[5] - b[4] < h.maxZ - h.minZ + 2.5; };
    W.things.forEach((b, id) => { if (b && !this.gone.has(id) && inside(b, 0) && b[3] > floor && b[2] < top + 1) ids.add(id); }); this.fell(N, ids);
    this.each(box, (m, i, b, thing) => {
      if (thing >= 0 || b[3] < floor + 0.14 || !inside(b, 0.75)) return; const rest = this.square(m, i, b) ? this.stub(b, floor) : [];
      if (Math.max(b[1] - b[0], b[3] - b[2], b[5] - b[4]) > 0.7) this.scrap(m, i); this.swap(N, m, i, rest, b);
    });
    for (const c of [...g.physics.query(box[0], box[4], box[1], box[5])]) {
      if (!c.alive || !['static', 'glass'].includes(c.kind) || c.type === 'rock' || c.keep || c.maxY < floor + 0.14 || c.minY > top + 8) continue; const b = of(c); if (!inside(b, 0.5)) continue;
      this.take(N, c); if (c.type === 'box' && c.kind === 'static' && !c.body) for (const q of this.stub(b, floor)) this.give(N, c, q);
    }
    this.fittings(N, [h.minX - 0.6, h.maxX + 0.6, h.y0, top + 3, h.minZ - 0.6, h.maxZ + 0.6]); this.open(N, h); N.down = h; N.r = Math.max(N.r, Math.hypot(h.maxX - h.minX, h.maxZ - h.minZ) / 2 + 3);
    // whoever was in it
    for (const a of g.actors) { const q = a.pos; if (!a.alive || a.mode !== 'ground' || q.x < h.minX || q.x > h.maxX || q.z < h.minZ || q.z > h.maxZ || q.y > top + 1.5 || q.y < h.y0) continue; if (a.isPlayer) a.takeRaw(60, 'blast'); else a.takeDamage(999, g.player, false, N.p, 'blast'); }
    const at = new THREE.Vector3((h.minX + h.maxX) / 2, floor + 1.5, (h.minZ + h.maxZ) / 2), E = g.effects;
    E.blasts.heap(at.setY(floor + 0.3), 15, h.maxX - h.minX, 2.5, h.maxZ - h.minZ, { s0: 1.6, s1: 5.4, rate: 1.1, rise: 0.45, d0: 1, d1: 0.9, a: 0.7, tint: [0.64, 0.6, 0.53] }, () => ({ life: 3 + Math.random() * 2.6 })); // the dust of it
  }

  tree(N, c) {
    const W = this.g.world, ph = this.g.physics, bx = c.x, bz = c.z, near = (e) => Math.abs(e.x - bx) < 0.3 && Math.abs(e.z - bz) < 0.3; this.take(N, c); const T = { es: [], leaves: [] };
    for (const G of W.groves) for (const e of G.entries) if (near(e)) { T.es.push([e, e.m]); e.m = NOWHERE; e.block.put(e, NOWHERE); W.todo = W.todo || []; if (!W.todo.includes(G)) W.todo.push(G); }
    for (const e of W.sown) if (near(e) && e.mesh) { T.es.push([e, e.m]); e.mesh.setMatrixAt(e.i, NOWHERE); e.mesh.instanceMatrix.needsUpdate = true; }
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const k = ph._key(Math.floor(bx / 8) + x, Math.floor(bz / 8) + z), a = ph.leaves.get(k); if (a) for (let i = a.length - 1; i >= 0; i--) if (Math.hypot(a[i].x - bx, a[i].z - bz) < 1.6) T.leaves.push([k, a.splice(i, 1)[0]]); }
    N.trees.push(T);
    // the trunk in pieces, and a shower of green
    if (c.shape) { const geo = c.shape.geo.index ? c.shape.geo.toNonIndexed() : c.shape.geo.clone(); geo.applyMatrix4(c.shape.m); const P = geo.attributes.position.array, Q = geo.attributes.normal.array, C = new Float32Array(P.length); for (let i = 0; i < C.length; i += 3) { C[i] = 0.2; C[i + 1] = 0.13; C[i + 2] = 0.08; } this.bits.push([P, Q, C]); }
    const h = c.maxY - c.minY, v = new THREE.Vector3(); for (let i = 0; i < 6; i++) this.g.effects.burst(v.set(bx + (Math.random() - 0.5) * 2.4, c.minY + 1 + h * (0.35 + Math.random() * 0.6), bz + (Math.random() - 0.5) * 2.4), null, [0x4c6b34, 0x5f7a3c, 0x3d5a2e][i % 3], 9, 3);
  }

  // ---------------- colliders ----------------
  take(N, c) { this.g.physics.remove(c); N.took.push(c); }
  give(N, c, q) { const o = { type: 'box', kind: c.kind, minX: q[0], maxX: q[1], minY: q[2], maxY: q[3], minZ: q[4], maxZ: q[5] }; if (c.kind === 'fence') o.run = c.run || (c.maxX - c.minX > c.maxZ - c.minZ ? [c.minX, c.maxX] : [c.minZ, c.maxZ]); /* (where its posts stand: wirecut.js) */ if (c.pen) o.pen = c.pen; if (c.surf) o.surf = c.surf; N.put.push(this.g.physics.add(o)); if (c.heap) this.g.physics.heap(o, c.heap); }

  // ---------------- triangles ----------------
  // is this piece a plain box, square to the world?
  square(mesh, i, b) {
    const geo = mesh.geometry, C = geo.userData.cut, from = i ? C.upto[i - 1] : 0; if (C.upto[i] - from !== 36) return false; const I = geo.index.array, P = bare(geo.attributes.position), e = 0.004;
    for (let k = from; k < C.upto[i]; k++) { const v = I[k], x = P.getX(v), y = P.getY(v), z = P.getZ(v); if (Math.min(x - b[0], b[1] - x) > e || Math.min(y - b[2], b[3] - y) > e || Math.min(z - b[4], b[5] - z) > e) return false; }
    return true;
  }
  corners(mesh, i) { // each corner of its triangles, all that is known of it in one row
    const geo = mesh.geometry, C = geo.userData.cut, I = geo.index.array, A = Object.entries(geo.attributes).map(([k, a]) => [k, bare(a), a.itemSize]), out = []; let at = 0; const pos = {}; for (const [k, , n] of A) { pos[k] = at; at += n; }
    for (let k = i ? C.upto[i - 1] : 0; k < C.upto[i]; k++) { const v = I[k], row = new Float32Array(at); let o = 0; for (const [, a, n] of A) for (let q = 0; q < n; q++) row[o++] = a.getComponent(v, q); out.push(row); }
    return { rows: out, pos, sizes: A.map(([k, , n]) => [k, n]), width: at };
  }
  // take a piece out, and lay these boxes in its place
  swap(N, mesh, i, rest, b) {
    const geo = mesh.geometry, C = geo.userData.cut, from = i ? C.upto[i - 1] : 0, to = C.upto[i], I = geo.index.array;
    if (rest.length) {
      const S = this.corners(mesh, i), o = S.pos.position, nrm = S.pos.normal, col = S.pos.color, hgt = S.pos.hgt, low = {};
      if (hgt !== undefined) for (const r of S.rows) { const f = Math.round(r[nrm]) + '' + Math.round(r[nrm + 1]) + Math.round(r[nrm + 2]); const L = low[f] || (low[f] = [r[hgt], r[hgt]]); if (r[o + 1] - b[2] < 0.004) L[0] = r[hgt]; else L[1] = r[hgt]; }
      const T = this.tray(N, mesh, S);
      for (const q of rest) {
        for (const r of S.rows) {
          const n = r.slice(); let fresh = false;
          for (let a = 0; a < 3; a++) { const hi = r[o + a] - b[a * 2] > b[a * 2 + 1] - r[o + a]; n[o + a] = q[a * 2 + (hi ? 1 : 0)]; if (nrm !== undefined && Math.abs(r[nrm + a]) > 0.5 && Math.abs(n[o + a] - r[o + a]) > 0.004) fresh = true; }
          if (fresh && col !== undefined) for (let k = 0; k < 3; k++) n[col + k] *= 0.55; // broken, and burnt
          if (hgt !== undefined) { const f = Math.round(r[nrm]) + '' + Math.round(r[nrm + 1]) + Math.round(r[nrm + 2]), L = low[f]; n[hgt] = L[0] + (L[1] - L[0]) * (n[o + 1] - b[2]) / Math.max(0.001, b[3] - b[2]); }
          T.rows.push(n);
        }
        T.upto.push(T.rows.length); T.size.push(Math.hypot(q[1] - q[0], q[3] - q[2], q[5] - q[4]));
      }
    }
    this.blank(N, geo, i, from, to, I);
  }
  blank(N, geo, i, from, to, I) { N.edits.push([geo, i, from, I.slice(from, to)]); I.fill(I[from], from, to); geo.index.addUpdateRange(from, to - from); geo.index.needsUpdate = true; geo.userData.cut.dead[i] = 1; hush(geo, i, true); this.g.world.horizon.piece(geo, i, true); }
  tray(N, mesh, S) {
    const key = mesh.material.uuid + '|' + S.sizes.join(); N.trays = N.trays || new Map(); let T = N.trays.get(key);
    if (!T) N.trays.set(key, (T = { mesh, S, rows: [], upto: [], size: [] })); return T;
  }
  // Something large that is no plain box (a sheet, a pipe, a pitched roof, chain-link): its triangles are cut along the hole's edge.
  // half: a clean opening of that size instead (wirecut.js)
  nick(N, mesh, i, p, half = null) {
    const S = this.corners(mesh, i), o = S.pos.position, r = REACH * 0.85, P = [p.x, p.y, p.z], out = []; let cut = false;
    for (let t = 0; t < S.rows.length; t += 3) {
      let poly = [S.rows[t], S.rows[t + 1], S.rows[t + 2]]; const parts = [];
      for (let a = 0; a < 3 && poly.length; a++) for (const s of [-1, 1]) { // what lies beyond this face of the hole is kept, the rest goes on to the next
        const at = P[a] + s * (half ? half[a] : r), far = (v) => (v[o + a] - at) * s, keep = [], go = [];
        for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], x = far(A), y = far(B); (x > 0 ? keep : go).push(A); if (x > 0 !== y > 0) { const m = x / (x - y), M = A.map((q, n) => q + (B[n] - q) * m); keep.push(M); go.push(M); } }
        if (keep.length > 2) parts.push(keep); poly = go.length > 2 ? go : []; if (!poly.length) break;
      }
      if (!poly.length) { out.push(S.rows[t], S.rows[t + 1], S.rows[t + 2]); continue; }
      cut = true; for (const q of parts) for (let k = 1; k < q.length - 1; k++) out.push(q[0], q[k], q[k + 1]);
    }
    if (!cut) return; const C = mesh.geometry.userData.cut; if (out.length) { const T = this.tray(N, mesh, S); T.rows.push(...out); T.upto.push(T.rows.length); T.size.push(C.size[i]); }
    this.blank(N, mesh.geometry, i, i ? C.upto[i - 1] : 0, C.upto[i], mesh.geometry.index.array);
  }
  // the new pieces, a mesh for each material they are of
  settle(N) {
    const W = this.g.world;
    for (const T of (N.trays || new Map()).values()) {
      if (!T.rows.length) continue; const n = T.rows.length, geo = new THREE.BufferGeometry(), was = W.culled.find((c) => c.obj === T.mesh);
      for (const [k, size] of T.S.sizes) { const a = new Float32Array(n * size), o = T.S.pos[k]; for (let i = 0; i < n; i++) for (let q = 0; q < size; q++) a[i * size + q] = T.rows[i][o + q]; geo.setAttribute(k, new THREE.BufferAttribute(a, size)); }
      const ix = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) ix[i] = i; geo.setIndex(new THREE.BufferAttribute(ix, 1)); geo.computeBoundingBox(); geo.computeBoundingSphere();
      geo.userData.cut = { size: Float32Array.from(T.size), upto: Uint32Array.from(T.upto) };
      const m = new THREE.Mesh(geo, T.mesh.material), c = geo.boundingSphere; m.castShadow = T.mesh.castShadow; m.receiveShadow = T.mesh.receiveShadow; m.renderOrder = T.mesh.renderOrder; W.scene.add(m); { const e = W.cull(m, c.center.x, c.center.z, c.radius, was ? was.maxDist : null); if (was) Object.assign(e, { side: was.side, sx: was.sx ?? was.x, sz: was.sz ?? was.z }); } N.added.push(m);
    }
    N.trays = null;
  }

  // ---------------- what flies ----------------
  scrap(mesh, i) {
    if (this.chunks > 24000 || mesh.material.transparent) return; const geo = mesh.geometry, C = geo.userData.cut, from = i ? C.upto[i - 1] : 0, n = C.upto[i] - from, I = geo.index.array; if (!geo.attributes.color || !geo.attributes.normal) return; const A = { position: bare(geo.attributes.position), normal: bare(geo.attributes.normal), color: bare(geo.attributes.color) };
    const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), K = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const v = I[from + k]; for (let a = 0; a < 3; a++) { P[k * 3 + a] = A.position.getComponent(v, a); Q[k * 3 + a] = A.normal.getComponent(v, a); K[k * 3 + a] = A.color.getComponent(v, a); } }
    this.bits.push([P, Q, K]); this.chunks += n;
  }
  rubble(mesh, i, b, rest, p) { // lumps of the wall, out of the hole
    const s = [b[1] - b[0], b[3] - b[2], b[5] - b[4]], th = Math.min(...s); if (th < 0.04 || rest.cut < 0.25 || mesh.material.transparent || !mesh.geometry.attributes.color) return;
    const v = mesh.geometry.index.array[i ? mesh.geometry.userData.cut.upto[i - 1] : 0], C = mesh.geometry.attributes.color, col = [0, 1, 2].map((q) => C.getComponent(v, q)), n = Math.min(10, Math.ceil(rest.cut * 1.6)), a = s.indexOf(th), c = [p.x, p.y, p.z];
    for (let k = 0; k < n; k++) {
      const q = [0, 1, 2].map((x) => (x === a ? Math.min(th, 0.4) : 0.16 + Math.random() * 0.36)), geo = new THREE.BoxGeometry(...q).toNonIndexed(), at = [0, 1, 2].map((x) => (x === a ? (b[x * 2] + b[x * 2 + 1]) / 2 : Math.max(b[x * 2] + 0.2, Math.min(b[x * 2 + 1] - 0.2, c[x] + (Math.random() - 0.5) * 2.4))));
      geo.translate(...at); const P = geo.attributes.position.array, K = new Float32Array(P.length); for (let x = 0; x < K.length; x++) K[x] = col[x % 3]; this.bits.push([P, geo.attributes.normal.array, K]);
    }
  }
  debris(p, pieces) {
    let n = 0; for (const b of this.bits) n += b[0].length; if (!n) return; const all = [0, 1, 2].map(() => new Float32Array(n)); let o = 0; for (const b of this.bits) { for (let k = 0; k < 3; k++) all[k].set(b[k], o); o += b[0].length; } this.bits = [];
    const geo = new THREE.BufferGeometry(); ['position', 'normal', 'color'].forEach((k, i) => geo.setAttribute(k, new THREE.BufferAttribute(all[i], 3))); shatter(new THREE.Mesh(geo, vertexMat), p, { keep: -9, pieces, force: 0.8, boom: false }); geo.dispose();
  }
  // what stood or lay on it comes down; so do men left standing on nothing
  drop(N, p, r) {
    const g = this.g; for (const o of [...g.loot.items, ...g.loot.chests]) { const m = o.holder || o.group; if (Math.hypot(m.position.x - p.x, m.position.z - p.z) > r) continue; const y = g.physics.groundAt(m.position.x, m.position.z, m.position.y + 0.3, 0.1); if (m.position.y - y > 0.15 || N.dent && y - m.position.y > 0.03) { N.fell.push([o, m, m.position.y]); m.position.y = o.pos.y = y; } }
    for (const b of g.bots) { if (!b.alive || b.mode !== 'ground' || Math.hypot(b.pos.x - p.x, b.pos.z - p.z) > r) continue; if (b.pos.y - g.physics.groundAt(b.pos.x, b.pos.z, b.pos.y + 0.3) > (N.dent ? 2.4 : 1.4)) b.takeDamage(999, g.player, false, p, 'blast'); }
    for (const b of new Set([...g.bots, ...g.campaign.bodies])) if (b.mode === 'dead' && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < r) { const up = b.pos.y - g.physics.groundAt(b.pos.x, b.pos.z, b.pos.y + (N.dent ? 0.6 : 0.3), 0.1); if (up > 0.15 || N.dent && up < -0.03) b.dropV = 0; } // (and the dead: soldier.js updateBody)
    if (N.dent) for (const q of g.campaign.c4.list) if (!q.v && !q.host && q.n.y > 0.7 && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < r) { const y = g.physics.groundAt(q.pos.x, q.pos.z, q.pos.y + 0.4, 0.05); if (y > q.pos.y) q.pos.y = y + 0.004; } // (nothing is buried by what was thrown out)
    g.effects.bare(p, r, g.physics);
  }

  // ---------------- and back ----------------
  // blasts near one another belong together: what the later ones did rests on the earlier
  keepNote(N) {
    const near = this.sites.filter((s) => s.some((o) => Math.hypot(o.p.x - N.p.x, o.p.z - N.p.z) < o.r + N.r + 4)), all = near.flat(); N.n = this.count = (this.count || 0) + 1; all.push(N);
    this.sites = this.sites.filter((s) => !near.includes(s)); all.sort((a, b) => a.n - b.n); this.sites.push(all);
  }
  undo(N) {
    const g = this.g, W = g.world, ph = g.physics, hole = !!N.dent; if (N.back) N.back(); if (hole) this.fillIn(N);
    for (const m of N.added) { const i = W.culled.findIndex((c) => c.obj === m); if (i >= 0) W.culled.splice(i, 1); m.removeFromParent(); m.geometry.dispose(); }
    for (let k = N.edits.length - 1; k >= 0; k--) { const [geo, i, from, was] = N.edits[k]; geo.index.array.set(was, from); geo.index.addUpdateRange(from, was.length); geo.index.needsUpdate = true; geo.userData.cut.dead[i] = 0; hush(geo, i, false); W.horizon.piece(geo, i, false); }
    for (const c of N.put) ph.remove(c); for (const c of N.took) if (!c.alive && !N.put.includes(c)) ph.add(c);
    for (const T of N.trees) { for (const [e, m] of T.es) { e.m = m; if (e.block) { if (!e.up) e.block.put(e, m); } else { e.mesh.setMatrixAt(e.i, m); e.mesh.instanceMatrix.needsUpdate = true; } } for (const [k, l] of T.leaves) ph.leaves.get(k).push(l); for (const G of W.groves) if (T.es.some(([e]) => e.block && G.entries.includes(e)) && !(W.todo || (W.todo = [])).includes(G)) W.todo.push(G); }
    for (const [o, m, y] of N.fell) if (!o.gone) m.position.y = o.pos.y = y;
    W.ladders.push(...N.ladders); for (const [l, out] of N.lights) { l.gone = false; if (!out) g.campaign.lights.revive(l); for (const q of [l.husk, l.off]) if (q) q.visible = true; } for (const id of N.things) this.gone.delete(id);
    for (let k = N.houses.length - 1; k >= 0; k--) { const { h, hurt, top } = N.houses[k]; h.hurt = hurt; if (top !== undefined) { h.top = top; this.room(h, top - 0.3); } }
    // whoever and whatever still lies down there comes up with the ground
    if (hole) { const up = (q, fr) => { if (Math.hypot(q.x - N.p.x, q.z - N.p.z) > N.r + 1 || Math.abs(q.y - N.p.y) > 3) return false; const y = ph.groundAt(q.x, q.z, q.y + 2.9, fr); if (y - q.y < 0.05 || y > N.p.y + 0.5) return false; q.y = y; return true; }; for (const a of new Set([...g.actors, ...g.campaign.bodies])) if (a.mode === 'dead' || a.mode === 'ground') if (up(a.pos, 0.1) && a.mode === 'dead') a.dropV = 0; for (const o of g.loot.items) if (!N.fell.some((f) => f[0] === o) && up((o.holder || o.group).position, 0.1)) o.pos.y = (o.holder || o.group).position.y; for (const q of g.campaign.c4.list) if (!q.v && !q.host && up(q.pos, 0.05)) q.pos.y += 0.004; }
    W.stirred++;
  }
  rebuild(test) { this.sites = this.sites.filter((s) => { if (!test(s)) return true; for (let k = s.length - 1; k >= 0; k--) this.undo(s[k]); return false; }); }
  // A site is manned afresh: everything there as it was
  reset(poi) { const m = poi.half + 25; this.rebuild((s) => s.some((N) => Math.abs(N.p.x - poi.x) < m && Math.abs(N.p.z - poi.z) < m)); }
  // Anywhere else, or at a site still held: once he is far off and looking another way
  update(dt) {
    for (const q of [...this.later]) if (--q.n < 0) { this.later.splice(this.later.indexOf(q), 1); this.pit(q.at, q.s, 3); } // (once what blew up is out of the way)
    if (!this.sites.length || (this.t -= dt) > 0) return; this.t = 1; const g = this.g, pl = g.player.pos, cam = g.camera.position, d = g.camera.getWorldDirection(new THREE.Vector3());
    this.rebuild((s) => s.every((N) => { const x = N.p.x - cam.x, z = N.p.z - cam.z, l = Math.hypot(x, z); return Math.hypot(N.p.x - pl.x, N.p.z - pl.z) > AWAY + N.r && l > AWAY + N.r && ((x * d.x + z * d.z) / l < 0.2 || l > 420 + N.r); }));
  }
}
