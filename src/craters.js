// Craters. The land is one grid of squares 2.5 m wide (world.js), far too coarse for a hole a charge has blown. So the squares round
// about a blast are taken out of it, and each is laid out afresh as eight by eight small ones, which are what is drawn and what is
// walked, driven, shot and fallen on alike (World.heightAt). Each blast notes how it found them, and is undone with the rest of what
// it did (wreckage.js).
import * as THREE from 'three';
import { clamp, smoothstep } from './util.js';
import { vertexMat } from './merge.js';
import { LAY } from './surface.js';

const F = 8, N1 = F + 1, NN = N1 * N1;   // small squares along a side of a large one
export const BOWL = 2.9, LIP = 1.75;     // metres from its middle to its edge (a charge's; a hand grenade's is FRAG of that); and how many times that far what was thrown out lies
export const FRAG = 0.34;
const DEEP = 1.9, RISE = 0.24, MOST = 2.6; // how deep, how high its lip, and the most that several on one spot can dig
const SOIL = [0.088, 0.062, 0.042], RUBBLE = [0.23, 0.215, 0.19];
const spin = (n) => { const s = Math.sin(n * 91.7 + 11.3) * 24634.6345; return s - Math.floor(s); };
// something rough and even, -1 to 1
const rough = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (m, n) => spin(m * 7.13 + n * 157.31); return ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b) * 2 - 1; };
// between the corners a b / c d of a square, along its two triangles
const between = (a, b, c, d, u, v) => (u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v));

export class Craters {
  // solid: these are not in the land, but in concrete with no earth under it (a quay, the roof of a bunker): the land stays whole
  constructor(world, { col, lay, lies, W1, CS, HALF }, solid = false) { Object.assign(this, { W: world, col, slope: lay, lies, W1, CS, HALF, solid }); this.cells = new Map(); this.notes = new Set(); this.count = 0; }
  get(key) { return this.cells.get(key); }

  // how high it is in a square that has been laid out afresh
  height(q, tx, tz) {
    const x = Math.min(tx * F, F - 1e-4), z = Math.min(tz * F, F - 1e-4), i = x | 0, j = z | 0, k = j * N1 + i, H = q.h; return between(H[k], H[k + 1], H[k + N1], H[k + N1 + 1], x - i, z - j);
  }

  // Is that spot in a crater? (nobody is ever shut in by one: World.cut)
  inside(x, z) { for (const n of this.notes) if (Math.hypot(x - n.p.x, z - n.p.z) < n.b * 1.3) return true; return false; }
  near(x, z, m) { for (const n of this.notes) if (Math.hypot(x - n.p.x, z - n.p.z) < n.b * 1.6 + m) return true; return false; }
  // and how high the ground was there before (whatever lies flat at that height, a broken slab's edge say, is no wall to who climbs out: physics.js)
  brim(x, z, feet) { let y = -1e9; for (const n of this.notes) if (n.top > y && n.top - feet < MOST + 0.5 && Math.hypot(x - n.p.x, z - n.p.z) < n.b * 1.6) y = n.top; return y; }
  // The top of a quay or a deck at height y, with a crater in it: the hole's own floor, or what was thrown out on it, if that is higher
  over(x, z, y) {
    const fx = (x + this.HALF) / this.CS, fz = (z + this.HALF) / this.CS, q = this.cells.get(Math.floor(fz) * this.W1 + Math.floor(fx)); if (!q) return y;
    const on = q.on[Math.round((fz % 1) * F) * N1 + Math.round((fx % 1) * F)], h = on ? this.height(q, fx % 1, fz % 1) : y; return on === 2 ? h : Math.max(y, h);
  }
  at(x, z) { return this.solid ? this.over(x, z, -1e9) : this.W.heightAt(x, z); }

  // p: where; open(x, z): how freely the ground can give there, 0 (something stands on it) to 1. Returns the note to undo it by.
  // (s: how large, 1 for a charge; pave: what is laid on the ground there, pave.top(x, z) how high, and pave.rim(a) how far out it is
  // broken away. The hole goes down from the top of it, and what is thrown out lies on it)
  dig(p, open, low, s = 1, pave = null) {
    const { W, W1, CS, HALF } = this, B = BOWL * s, deep = DEEP * (s < 1 ? s * 0.75 : 1), rise = RISE * (s < 1 ? s * 0.8 : 1), most = s < 1 ? Math.max(0.8, MOST * s * 0.9) : MOST, lumpy = Math.min(1, s * 1.5), R = B * LIP * 1.12, seed = p.x * 3.1 + p.z * 1.7, note = { p, seed, by: this, cells: [], keys: [], mesh: null, r: R, b: B, top: Math.max(this.solid ? pave.base : W.heightAt(p.x, p.z), pave ? pave.top(p.x, p.z) : -1e9), room: W.houses.findIndex((h) => p.x > h.minX && p.x < h.maxX && p.z > h.minZ && p.z < h.maxZ && p.y > h.y0 && p.y < h.top) };
    const x0 = Math.floor((p.x - R + HALF) / CS), x1 = Math.floor((p.x + R + HALF) / CS), z0 = Math.floor((p.z - R + HALF) / CS), z1 = Math.floor((p.z + R + HALF) / CS), touched = new Set();
    for (let iz = Math.max(0, z0); iz <= Math.min(W1 - 2, z1); iz++) for (let ix = Math.max(0, x0); ix <= Math.min(W1 - 2, x1); ix++) {
      const X = ix * CS - HALF, Z = iz * CS - HALF; if (Math.hypot(Math.max(X - p.x, 0, p.x - X - CS), Math.max(Z - p.z, 0, p.z - Z - CS)) >= R) continue;
      const key = iz * W1 + ix; let q = this.cells.get(key); const was = q ? { h: q.h.slice(), s: q.s.slice(), on: q.on.slice(), soil: q.soil.slice(), burnt: q.burnt.slice() } : null;
      if (!q) { q = { key, ix, iz, h: new Float32Array(NN), h0: null, s: null, on: new Uint8Array(NN), soil: new Float32Array(NN), burnt: new Float32Array(NN), of: note }; for (let k = 0; k < NN; k++) q.h[k] = this.solid ? pave.base : W.heightAt(X + Math.min((k % N1) / F * CS, CS - 1e-5), Z + Math.min(Math.floor(k / N1) / F * CS, CS - 1e-5)); q.h0 = q.h.slice(); q.s = q.h.slice(); note.keys.push(key); }
      note.cells.push([key, was]); touched.add(q.of); const give = open.within ? open.within(X, Z, CS) : open;
      for (let k = 0; k < NN; k++) {
        const x = X + (k % N1) / F * CS, z = Z + Math.floor(k / N1) / F * CS, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
        const ray = rough(Math.cos(a) * 2.2 + seed, Math.sin(a) * 2.2 - seed), fine = rough(x * 1.7, z * 1.7), u = d / (B * (1 + 0.1 * ray)); if (u >= LIP) continue;
        const S = pave ? pave.top(x, z) : -1e9, paved = S > q.h0[k] - 0.3, gone = paved ? d < pave.rim(a) : u < 1, free = give(x, z); if (free <= 0 && !paved) continue; const out = Math.max(0, (LIP - u) / (LIP - 1));
        // a bowl, a lip thrown up round it, and lumps
        let y = u < 1 ? (rise + deep) * u ** 1.9 - deep : rise * out * out * (1 + 0.5 * ray); y += (fine * 0.05 + rough(x * 3.6, z * 3.6) * 0.03) * (this.solid ? 2.2 : 1) * Math.min(1, out * 1.5) * lumpy; // (concrete breaks up coarser)
        const top = paved ? Math.max(S, q.h[k]) : q.h[k], floor = paved ? Math.max(S, q.h0[k]) : q.s[k]; y *= free; if (paved && !gone) y = Math.max(y, 0) - 0.05 * (1 - Math.min(1, out * 1.6 * free)); // (what lies on the paving runs out under its top, along a ragged line)
        const h = top + y; q.s[k] = floor; q.on[k] = Math.max(q.on[k], gone ? 2 : 1); q.h[k] = Math.min(Math.max(h, Math.min(top, floor - most), Math.min(top, low)), floor + 0.4); // (a grenade does not dig a charge's hole any deeper)
        // bare earth, flung out in streaks; burnt black in the middle
        q.soil[k] = Math.max(q.soil[k], (paved ? 1 : free) * clamp(u < 1.05 || paved ? 1 : out * (1.5 + 1.6 * ray) + fine * 0.25 * out, 0, 1)); q.burnt[k] = Math.max(q.burnt[k], free * clamp(smoothstep(0.75, 0.1, u) * 0.75 + smoothstep(1.5, 0.8, u) * 0.35 * (0.6 + ray), 0, 0.85));
      }
      if (!was) this.cells.set(key, q);
    }
    // (lumps of it lying about: how many, and where, is settled now)
    note.lumps = []; for (let i = 0; i < (this.solid ? 60 : 26) * Math.min(1, s * 1.2); i++) { const a = spin(seed + i) * 6.283, d = B * (i < 6 ? 0.25 + spin(seed + i * 3.3) * 0.6 : 0.95 + spin(seed + i * 5.1) ** 1.4 * 0.85), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (open(x, z) > 0.85) note.lumps.push([x, z, (0.05 + spin(seed + i * 7.7) ** 2 * 0.13) * (s < 1 ? 0.55 : 1), i]); }
    this.tell(note.keys); touched.add(note); for (const n of touched) this.lay(n); this.notes.add(note); this.count++; return note;
  }
  undo(note, bare = false) {
    this.notes.delete(note); this.count++;
    const touched = new Set(), gone = [];
    for (const [key, was] of note.cells) { const q = this.cells.get(key); if (!q) continue; if (was) { Object.assign(q, was); touched.add(q.of); } else { this.cells.delete(key); gone.push(key); } }
    this.tell(gone); if (note.mesh) this.drop(note); if (!bare) for (const n of touched) if (n !== note) this.lay(n);
  }
  tell(keys) { const some = this.cells.size ? this.cells : null; if (this.solid) { this.W.pits = some; return; } this.W.dents = some; this.holes(keys); }
  // the large squares themselves: out of the land's own mesh, or back in it
  holes(keys) { const by = new Map(); for (const k of keys) { const t = this.W.tileOf(k); if (!by.has(t)) by.set(t, []); by.get(t).push(k); } for (const [t, l] of by) this.W.recut(t, l); }
  drop(n) { const W = this.W, i = W.culled.findIndex((c) => c.obj === n.mesh); if (i >= 0) W.culled.splice(i, 1); n.mesh.removeFromParent(); n.mesh.geometry.dispose(); n.mesh = null; }

  // how much a point of the fine grid has been lowered or raised (gx, gz: counted over the whole island)
  moved(gx, gz) { const ix = Math.floor(gx / F), iz = Math.floor(gz / F), q = this.cells.get(iz * this.W1 + ix); if (!q) return 0; const k = (gz - iz * F) * N1 + gx - ix * F; return q.h[k] - q.s[k]; }

  // how high a point of the fine grid is where a blast has changed it, or far down
  fine(gx, gz) { const ix = Math.floor(gx / F), iz = Math.floor(gz / F), q = this.cells.get(iz * this.W1 + ix); if (!q) return -1e9; const k = (gz - iz * F) * N1 + gx - ix * F; return q.on[k] ? q.h[k] : -1e9; }

  // The mesh of the squares that came with this blast
  lay(note) {
    const { W, W1, CS, HALF, col, lies } = this, keys = note.keys; if (!keys.length) return; const pos = [], tc = [], tn = [], tl = [], ix = [], n = new THREE.Vector3(), step = CS / F;
    const put = (x, y, z, c, m, l) => { pos.push(x, y, z); tc.push(c[0], c[1], c[2]); tn.push(m.x, m.y, m.z); tl.push(l[0], l[1], l[2], l[3]); return pos.length / 3 - 1; }, sand = clamp(W.biomeAt(note.p.x, note.p.z)[2], 0, 1), hard = this.solid;
    const tone = (base, soil, burnt) => (hard ? RUBBLE.map((v) => v * (1 - 0.72 * burnt)) : base).map((v, i) => { const e = SOIL[i] * (1 - 0.62 * sand) + v * (0.14 + 0.5 * sand); return hard ? v : (v + (e - v) * soil) * (1 - 0.72 * burnt); });
    for (const key of keys) {
      const q = this.cells.get(key), a = key, b = key + 1, c = key + W1, d = c + 1, at = (A, s, k, u, v) => between(A[a * s + k], A[b * s + k], A[c * s + k], A[d * s + k], u, v), nn = hard ? null : [a, b, c, d].map((g) => [...this.slope(g % W1, Math.floor(g / W1))]), face = (k, u, v) => between(nn[0][k], nn[1][k], nn[2][k], nn[3][k], u, v), first = pos.length / 3;
      for (let k = 0; k < NN; k++) {
        const i = k % N1, j = Math.floor(k / N1), u = i / F, v = j / F, gx = q.ix * F + i, gz = q.iz * F + j, s = q.soil[k], y = hard ? 1 : face(1, u, v) || 1, nx = hard ? 0 : face(0, u, v), nz = hard ? 0 : face(2, u, v);
        // (the lie of the land as it was, and on top of that how the blast has bent it: at the edge the one runs into the other unseen)
        n.set(nx / y - (this.moved(gx + 1, gz) - this.moved(gx - 1, gz)) / (2 * step), 1, nz / y - (this.moved(gx, gz + 1) - this.moved(gx, gz - 1)) / (2 * step)).normalize();
        const l = [0, 1, 2, 3].map((m) => { const o = at(lies, 4, m, u, v); return clamp(o + ((m === 2 ? 255 - 150 * sand : m === 3 ? 150 * sand : 0) - o) * s, 0, 255); });
        put((q.ix + u) * CS - HALF, q.h[k], (q.iz + v) * CS - HALF, tone([0, 1, 2].map((m) => at(col, 3, m, u, v)), s, q.burnt[k]), n, l);
      }
      for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) { const o = first + j * N1 + i; ix.push(o, o + N1, o + 1, o + N1, o + N1 + 1, o + 1); }
      // (where it meets the land as it was, a hem tucked under that, so that no light comes through the seam)
      for (const [ox, oz, from, by] of [[-1, 0, 0, N1], [1, 0, F, N1], [0, -1, 0, 1], [0, 1, F * N1, 1]]) {
        if (this.cells.has(key + ox + oz * W1)) continue;
        for (let i = 0; i < F; i++) { const o = first + from + i * by, e = o + by, add = (v) => { const g = pos.length / 3; pos.push(pos[v * 3] + ox * 0.05, pos[v * 3 + 1] - 0.05, pos[v * 3 + 2] + oz * 0.05); for (let m = 0; m < 3; m++) { tc.push(tc[v * 3 + m]); tn.push(tn[v * 3 + m]); } for (let m = 0; m < 4; m++) tl.push(tl[v * 4 + m]); return g; }, s = add(o), t = add(e); if (ox - oz > 0) ix.push(o, t, s, o, e, t); else ix.push(o, s, t, o, t, e); }
      }
    }
    // clods
    const lump = new THREE.IcosahedronGeometry(1, 0).attributes.position, e = new THREE.Vector3(), g = new THREE.Vector3(), f = new THREE.Vector3();
    for (const [x, z, r, i] of note.lumps) {
      const y = this.at(x, z), k = key4(this, x, z), base = [0, 1, 2].map((m) => col[k * 3 + m]), cs = Math.cos(i * 2.4), sn = Math.sin(i * 2.4), c = tone(base, 1, 0.12 + 0.3 * spin(i)), spot = (v, o) => { const a = lump.getX(v), b = lump.getY(v), d = lump.getZ(v), w = r * (0.8 + 0.4 * spin(Math.round(a * 9) + Math.round(b * 9) * 3.3 + Math.round(d * 9) * 7.1 + i)); return o.set((a * cs + d * sn) * w * 1.2, b * w * 0.75 + r * 0.25, (d * cs - a * sn) * w); };
      for (let v = 0; v < lump.count; v += 3) { spot(v, e); spot(v + 1, g); spot(v + 2, f); n.crossVectors(g.clone().sub(e), f.clone().sub(e)).normalize(); for (const o of [e, g, f]) { const m = n.clone().multiplyScalar(0.5).addScaledVector(o, 0.5 / r).normalize(); ix.push(put(x + o.x, y + o.y, z + o.z, c, m, [0, 0, 255 - 150 * sand, 150 * sand])); } }
    }
    // (indoors it is of the stuff that the lamps of a room light up: rooms.js)
    const room = W.houses[note.room], geo = new THREE.BufferGeometry(), A = (T, l, s, norm) => new THREE.BufferAttribute(new T(l), s, norm); geo.setAttribute('position', A(Float32Array, pos, 3)); geo.setAttribute('color', A(Float32Array, tc, 3)); geo.setAttribute('normal', A(Float32Array, tn, 3)); if (room || hard) { const own = new Float32Array(pos.length / 3), i0 = pos.length / 3; if (room) for (let i = 0; i < i0; i++) if (pos[i * 3] > room.minX && pos[i * 3] < room.maxX && pos[i * 3 + 2] > room.minZ && pos[i * 3 + 2] < room.maxZ) own[i] = 1 + note.room; geo.setAttribute('indoor', A(Float32Array, own, 1)); geo.setAttribute('lay', A(Float32Array, new Float32Array(i0).fill((hard ? LAY.concrete : LAY.soil) + 1), 1)); } else geo.setAttribute('lie', A(Uint8Array, tl, 4, true)); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); geo.computeBoundingBox(); geo.computeBoundingSphere();
    if (note.mesh) { note.mesh.geometry.dispose(); note.mesh.geometry = geo; return; }
    const m = (note.mesh = new THREE.Mesh(geo, room || hard ? vertexMat : W.groundMat)); m.receiveShadow = true; m.renderOrder = 20; m.name = 'crater'; W.scene.add(m); const s = geo.boundingSphere, t = W.tileAt(note.p.x, note.p.z); Object.assign(W.cull(m, s.center.x, s.center.z, s.radius), { side: true, sx: t.x, sz: t.z });
  }
}
const key4 = (c, x, z) => clamp(Math.round((z + c.HALF) / c.CS), 0, c.W1 - 1) * c.W1 + clamp(Math.round((x + c.HALF) / c.CS), 0, c.W1 - 1);
