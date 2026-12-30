// Through a chain-link fence with a pair of wire cutters: a slit snipped link by link from the ground up, across at the top, and the two
// flaps folded back to the far side. It is a hole like any other (wreckage.js keeps the note of it): mended when the place is manned afresh.
import * as THREE from 'three';
import { buzz } from './haptics.js';

const HALF = 0.56;    // half as wide as the opening
const TALL = 1.94;    // and how high
const REACH = 1.25;   // how near the wire he has to be
const STAND = 0.6;    // where he stands to it
const TIME = 3.4;     // seconds it takes
const SNIPS = [0.35, 0.58, 0.8, 1.03, 1.27, 1.5, 1.76, 1.98, 2.21, 2.43, 2.62, 2.78]; // up the middle, the last two across the top
const SLIT = 2.5, FOLD = 2.88; // the slit is as high as it goes; the flaps are pushed through
const U = 7, V = 9;   // a flap's squares
const FAR = [2.25, 1.95]; // how far round each is folded in the end (radians)
const ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export class WireCut {
  constructor(game) { this.g = game; this.job = null; this.open = []; this.t = 0; this.spot = null; }

  // The wire he stands at: which run of it, where along it, and whether there is room for a man on either side. null: none.
  find(pl) {
    const g = this.g, ph = g.physics, p = pl.pos, fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw); let best = null, bd = REACH;
    for (const c of ph.query(p.x - REACH, p.z - REACH, p.x + REACH, p.z + REACH)) {
      if (!c.alive || c.kind !== 'fence' || c.type !== 'box' || c.maxY < p.y + 1.2 || c.minY > p.y + 0.6) continue;
      const x = c.maxX - c.minX > c.maxZ - c.minZ, a = x ? 'x' : 'z', b = x ? 'z' : 'x', A = a.toUpperCase(), B = b.toUpperCase(), at = (c['min' + B] + c['max' + B]) / 2, off = at - p[b], d = Math.abs(off);
      if (d > bd || p[a] < c['min' + A] - 0.3 || p[a] > c['max' + A] + 0.3 || (x ? fz : fx) * Math.sign(off) < 0.45) continue; // (and he looks at it)
      const s = this.place(c, a, b, A, at, Math.sign(off) || 1, p); if (s) { best = s; bd = d; }
    }
    return best;
  }
  // between two posts, as near to where he stands as there is room
  place(c, a, b, A, at, side, p) {
    const run = c.run || [c['min' + A], c['max' + A]], len = run[1] - run[0], n = Math.max(1, Math.round(len / 3)), w = len / n, i = Math.min(n - 1, Math.max(0, Math.floor((p[a] - run[0]) / w)));
    const was = this.open.find((o) => !o.done && o.a === a && Math.abs(o.at - at) < 0.2 && Math.abs(o.t - p[a]) < 1.5); if (was && was.c !== c && was.t - HALF > c['min' + A] - 0.01 && was.t + HALF < c['max' + A] + 0.01) was.c = c; if (was && was.c === c) return was; // (begun, and left; the run it is in may have been cut or blown open elsewhere since)
    const lo = Math.max(run[0] + i * w + 0.1, c['min' + A] + 0.02) + HALF, hi = Math.min(run[0] + (i + 1) * w - 0.1, c['max' + A] - 0.02) - HALF; if (hi < lo) return null;
    const near = Math.min(hi, Math.max(lo, p[a])), y = p.y;
    for (const d of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) {
      const t = near + d; if (t < lo - 1e-6 || t > hi + 1e-6 || this.open.some((o) => o.a === a && Math.abs(o.at - at) < 0.2 && Math.abs(o.t - t) < HALF * 2 + 0.1)) continue;
      if (this.room(c, a, t, at, y)) return { a, b, t, at, side, c, y, k: 0, done: false };
    }
    return null;
  }
  room(c, a, t, at, y) {
    const g = this.g, ph = g.physics, W = g.world; c.alive = false; let ok = true, was = null;
    for (const d of [-0.8, -0.4, 0, 0.4, 0.8]) { const x = a === 'x' ? t : at + d, z = a === 'x' ? at + d : t, h = ph.groundAt(x, z, y + 0.55, 0.2); if (Math.abs(h - y) > 0.6 || was !== null && Math.abs(h - was) > 0.45 || W.inWater(x, z, h) || ph.blockedAt(x, z, h, 0.34)) { ok = false; break; } was = h; }
    c.alive = true; return ok;
  }
  // looked for a few times a second; the button and the words are the same thing
  near(pl, dt) { if ((this.t -= dt) <= 0) { this.t = 0.12; this.spot = pl.onGround && !pl.swimming ? this.find(pl) : null; } return this.spot; }

  begin(pl, s) {
    const g = this.g; if (!s.N) { const fence = this.part(s); if (!fence) return false; this.open.push(s); }
    this.job = s; s.side = Math.sign(s.at - pl.pos[s.b]) || s.side; s.since = s.time = 0; s.from = s.k; s.low = pl.crouch || pl.prone; this.hits = 0; g.hud.prompt(null); g.audio.velcro(); pl.useT = 0; pl.reloadT = 0; return true;
  }
  stop(pl) { const s = this.job; if (!s) return; this.job = null; this.spot = null; this.t = 0; this.g.hud.progress(null); pl.task = null; if (!s.done && s.stood) pl.crouch = false; s.stood = false; }

  // at work: true while he is
  work(pl, dt, input) {
    const s = this.job; if (!s) return false; const g = this.g;
    if (s.N.undone || !s.c.alive || !pl.alive || g.recon.busy) { this.stop(pl); return false; } // (nor with the drone in his hands)
    if ((s.since += dt) > 0.15 && (input.mPressed.l || input.mPressed.r || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyG', 'MouseMiddle', 'KeyF'].some((k) => input.hit(k) || k.length === 4 && k !== 'KeyE' && k !== 'KeyG' && k !== 'KeyF' && input.down(k)))) { this.stop(pl); return false; }
    if (!pl.kneelFor()) return true;
    // up to it, square on
    const w = pl.pos, x = s.a === 'x' ? s.t : s.at - s.side * STAND, z = s.a === 'x' ? s.at - s.side * STAND : s.t, dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz), m = Math.min(1, 1.8 * dt / Math.max(d, 1e-3));
    w.x += dx * m; w.z += dz * m; pl.vel.x = pl.vel.z = 0; pl.workAt = g.time; pl.workYaw = s.a === 'x' ? (s.side > 0 ? Math.PI : 0) : (s.side > 0 ? -Math.PI / 2 : Math.PI / 2);
    // down on his haunches for the lower half of it, up again for the rest
    const was = s.time, t0 = s.from * TIME; if (d > 0.12 && s.time === 0) { pl.task = this.pose(s, t0); return true; }
    s.time += dt; const t = Math.min(TIME, t0 + s.time), before = t0 + was; if (!s.low) { const down = t < 1.5; if (down !== pl.crouch) pl.crouch = down; s.stood = down; }
    s.k = t / TIME; pl.task = this.pose(s, t);
    const p = _p.set(s.a === 'x' ? s.t : s.at, s.y + 0.9, s.a === 'x' ? s.at : s.t);
    for (const q of SNIPS) if (t >= q && before < q) { g.audio.snip(p); buzz(9, { kind: 'tap', pri: 0 }); g.campaign.noise(p, 5); }
    if (t >= FOLD && before < FOLD) { g.audio.wire(p); buzz(16, { kind: 'tap', pri: 0 }); g.campaign.noise(p, 6); }
    this.shape(s, t); g.hud.prompt(null); g.hud.progress('Cutting the fence', s.k);
    if (t >= TIME) { this.through(s); this.stop(pl); }
    return true;
  }
  // where the jaws are, for his hands (healanim.js)
  pose(s, t) {
    const y = s.y + this.height(t), side = t > 2.5 && t < FOLD ? (t < 2.7 ? -0.2 : 0.2) : 0, q = this.jaw || (this.jaw = new THREE.Vector3()); if (s.a === 'x') q.set(s.t + side, y, s.at); else q.set(s.at, y, s.t + side);
    let bite = 0; for (const n of SNIPS) if (t > n - 0.12 && t < n + 0.08) bite = t < n ? (t - n + 0.12) / 0.12 : 1 - (t - n) / 0.08; return { kind: 'fence', t: t / TIME, time: t, at: q, bite, fold: ease(FOLD - 0.06, TIME - 0.12, t) };
  }
  height(t) { let n = 0; for (const q of SNIPS) if (t >= q - 0.1) n++; const f = Math.min(1, n / (SNIPS.length - 2)); return 0.12 + (TALL - 0.16) * f; }

  // ---------------- the wire itself ----------------
  // The panel he works on is taken out of the mesh, and hangs there as two flaps that still close it.
  part(s) {
    const g = this.g, K = g.wreckage, x = s.a === 'x', c = s.c, top = Math.min(s.y + TALL, c.maxY - 0.04), mid = new THREE.Vector3(x ? s.t : s.at, (s.y + top) / 2, x ? s.at : s.t), half = [x ? HALF : 0.2, (top - s.y) / 2 + 0.6, x ? 0.2 : HALF];
    mid.y -= 0.6; half[1] = top - mid.y; // (its lower edge well into the ground)
    const N = K.note(mid, 1.6); let from = null, mesh = null; const list = [];
    K.each([mid.x - half[0], mid.x + half[0], s.y + 0.2, top - 0.1, mid.z - half[2], mid.z + half[2]], (m, i) => { if (m.material.userData.link) list.push([m, i]); });
    for (const [m, i] of list) { if (!from) { from = this.weave(m, i, x); mesh = m; } K.nick(N, m, i, mid, half); }
    if (!from || !N.edits.length) return false; K.settle(N);
    s.top = top; s.low0 = from.y0; s.weave = from; s.mesh = new THREE.Mesh(this.sheet(), mesh.material); s.mesh.renderOrder = mesh.renderOrder; s.N = N; this.shape(s, 0);
    g.world.scene.add(s.mesh); g.world.cull(s.mesh, mid.x, mid.z, 1.6, null); N.added.push(s.mesh); s.mesh.geometry.userData.cut = { size: new Float32Array([2, 2]), upto: new Uint32Array([U * V * 6, U * V * 12]) };
    N.back = () => { N.undone = true; this.open = this.open.filter((o) => o !== s); if (s.grids) for (const f of s.grids) f(); }; K.keepNote(N); g.world.stirred++; return true;
  }
  // how the pattern runs over the fence, off one of its triangles
  weave(m, i, x) {
    const S = this.g.wreckage.corners(m, i), o = S.pos.position, u = S.pos.uv, [A, B, C] = S.rows, q = (r) => [r[o + (x ? 0 : 2)], r[o + 1], r[u], r[u + 1]], [a, b, c] = [A, B, C].map(q), D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); let y0 = 1e9; for (const r of S.rows) y0 = Math.min(y0, r[o + 1]);
    const f = (k) => { const p = b[k] - a[k], r = c[k] - a[k], gt = (p * (c[1] - a[1]) - r * (b[1] - a[1])) / D, gy = (r * (b[0] - a[0]) - p * (c[0] - a[0])) / D; return (t, y) => a[k] + gt * (t - a[0]) + gy * (y - a[1]); }; return { u: f(2), v: f(3), y0 };
  }
  sheet() {
    const n = (U + 1) * (V + 1) * 2, geo = new THREE.BufferGeometry(), I = new Uint16Array(U * V * 12); let k = 0;
    for (let e = 0; e < 2; e++) for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = e * (U + 1) * (V + 1) + j * (U + 1) + i, b = a + 1, c = a + U + 1, d = c + 1; I.set([a, b, d, a, d, c], k); k += 6; }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); geo.setIndex(new THREE.BufferAttribute(I, 1)); return geo;
  }
  // Both flaps as they hang at t seconds: shut above the slit, sagging apart below it, folded back at the end. Each is bent close to its
  // hinge and springs a little beyond; no two rows quite alike.
  shape(s, t) {
    const G = s.mesh.geometry, P = G.attributes.position.array, T = G.attributes.uv.array, x = s.a === 'x', H = s.top - s.low0, slit = this.height(t) * ease(0.3, 0.5, t), fold = ease(FOLD - 0.06, TIME - 0.1, t), across = ease(SLIT, FOLD - 0.05, t); let k = 0, q = 0;
    for (let e = 0; e < 2; e++) {
      const o = e ? 1 : -1; for (let j = 0; j <= V; j++) {
        const y = H * j / V, up = j / V, sag = 0.3 * ease(0, 0.7, slit - y) * (1 - 0.35 * up) + 0.1 * across * up, far = FAR[e] * (1 - 0.1 * up + 0.05 * Math.sin(j * 2.1 + e * 1.7 + s.t)), bend = sag + (far - sag) * fold, soft = 0.055 + 0.02 * Math.sin(j * 1.3 + e);
        let a = 0, b = 0; const dl = HALF / U; for (let i = 0; i <= U; i++) {
          const l = i * dl, w = s.t + o * HALF; if (i) { const m = l - dl / 2, th = bend * (1 - Math.exp(-m / soft)) + fold * 0.22 * (m / HALF) * Math.sin(up * 3 + e); a += Math.cos(th) * dl; b += Math.sin(th) * dl; }
          const along = w - o * a, off = s.at + s.side * b, yy = s.low0 + y - fold * 0.05 * (l / HALF) * up; P[k] = x ? along : off; P[k + 1] = yy; P[k + 2] = x ? off : along; k += 3;
          const tt = w - o * l, wy = s.low0 + y; T[q++] = s.weave.u(tt, wy); T[q++] = s.weave.v(tt, wy);
        }
      }
    }
    G.attributes.position.needsUpdate = G.attributes.uv.needsUpdate = true; G.computeVertexNormals(); G.computeBoundingBox(); G.computeBoundingSphere(); if (G.userData.cut) G.userData.cut.box = null;
  }
  // The way is open: for him, for whoever is with him, and for anyone who finds it
  through(s) {
    const g = this.g, K = g.wreckage, c = s.c, x = s.a === 'x', b = [c.minX, c.maxX, c.minY, c.maxY, c.minZ, c.maxZ], o = x ? 0 : 4, l = b.slice(), r = b.slice(); s.done = true; this.shape(s, TIME); const M = K.note(s.N.p, s.N.r); // (a note of its own: what else was done to this run since he began has to be undone after it)
    l[o + 1] = s.t - HALF; r[o] = s.t + HALF; K.take(M, c); for (const q of [l, r]) if (q[o + 1] - q[o] > 0.03) K.give(M, c, q); K.keepNote(M);
    s.grids = g.campaign.grids.filter((n) => n.inside(x ? s.t : s.at, x ? s.at : s.t)).map((n) => n.gap(x ? s.t : s.at, x ? s.at : s.t, x)); g.world.stirred++;
  }
}
const _p = new THREE.Vector3();
export const cutWords = '<b>E</b> Cut the fence'; // (a button of its own on a touch screen: touch.js)
