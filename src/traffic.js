// Life on the roads: armoured 4x4s and cargo trucks driving between the bases and the villages,
// in through the gate, a look round on foot (visit.js), and out again in reverse. Each carries a crew who jump out and fight when
// the vehicle runs into the player or a fight; blown up, it stays a burnt-out wreck.
import { shatter } from './debris.js';
import * as THREE from 'three';
import { HULL, lodded, withLods } from './lod.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { seeThrough } from './physics.js';
import { NEAR, twoParts, dusty, jeepBody, truckBody, doorsOf, wheel, JEEP, TRUCK, COL } from './props.js';
import { Car, hullOf, jeepCab, sit } from './vehicle.js';
import { CharacterModel } from './character.js';
import { ROLES } from './soldier.js';
import { clamp, damp } from './util.js';
import { dress } from './surface.js';
import { beam, clipBeam } from './torch.js';
import { Visit } from './visit.js';
import { touching } from './spacing.js';
import { Whole } from './whole.js';

const KINDS = {
  jeep: { spec: JEEP, crew: ['rifle', 'scout'], cruise: 10.5, axle: 1.6, len: 2.7, wide: 1.2, colliders: [-1.5, 0, 1.5] },
  truck: { spec: TRUCK, crew: ['rifle', 'rifle', 'scout'], cruise: 8.5, axle: 2.45, len: 3.6, wide: 1.25, colliders: [-2.4, -0.8, 0.8, 2.4] },
};
const NONE = [], ROUND = 0.3; // (no holes; how fast it goes over to one side to get round one, for each metre covered)
const burnt = dress(new THREE.MeshLambertMaterial({ color: '#2f2b28' }), 'chipped', { tile: 1.6 });
const hulls = new Map(), tyres = new Map(), doorSets = new Map();
function vehicleMesh(kind, desert) {
  const key = kind + desert, K = KINDS[kind];
  if (!hulls.has(key)) {
    const [c, dark] = desert ? [COL.tan, COL.tanDark] : [COL.olive, COL.oliveDark];
    const D = [new THREE.Group(), new THREE.Group()];
    hulls.set(key, twoParts(kind === 'jeep' ? jeepBody(c, dark, D) : truckBody(c, dark, desert ? COL.canvasTan : COL.canvas, true, D)).map((g) => withLods(dusty(bakeGeometry(g)), HULL)));
    doorSets.set(key, doorsOf(kind, D));
  }
  if (!tyres.has(kind)) { const t = new THREE.Group(); wheel(t, K.spec.wheelR, kind === 'jeep' ? 0.36 : 0.4, 0, 0, 0); tyres.set(kind, withLods(dusty(bakeGeometry(t), -K.spec.wheelR), HULL)); }
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const hull = hullOf(hulls.get(key)); body.add(hull);
  const wheels = K.spec.wheels.map(([x, z]) => { const m = lodded(new THREE.Mesh(tyres.get(kind), vertexMat), 0.03); m.position.set(x, K.spec.wheelR, z); m.rotation.order = 'YXZ'; m.castShadow = true; body.add(m); return m; });
  // headlights, for dusk and for being seen coming
  const cab = jeepCab(body, kind === 'truck'), set = doorSets.get(key); cab.ray = cab.glass.geometry; cab.glass.geometry = set.rest; // (a round still meets all of it: rayHit)
  const doors = set.doors.map((d) => { const g = new THREE.Group(); g.position.set(...d.at); const m = new THREE.Mesh(d.body, vertexMat), p = new THREE.Mesh(d.pane, cab.glass.material); m.castShadow = m.receiveShadow = true; p.renderOrder = 2; g.add(m, p); body.add(g); return { g, grip: d.grip }; });
  return { root, body, hull, wheels, cab, doors };
}

export class Traffic {
  // newGroup: makes a radio net for a crew; seed: a number, so the same map gets the same traffic
  constructor(game, campaign, newGroup, seed) {
    this.g = game; this.c = campaign; this.list = [];
    let s = (seed * 9301 + 49297) % 233280; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const W = game.world;
    // every road firm, dry and gentle enough to drive along: those from a base first (supply runs), then
    // the ones between villages (patrols checking on them); the longest base roads get a second vehicle,
    // starting from the other end
    const ok = W.roads.filter((r) => this.drivable(r)), base = (r) => r.a.type === 'base' || r.b.type === 'base';
    const pick = (list) => { const out = []; while (list.length) out.push(list.splice((rnd() * list.length) | 0, 1)[0]); return out; };
    const air = ok.filter((r) => r.a.base && r.a.base.air), order = [...air, ...pick(ok.filter((r) => base(r) && !air.includes(r))), ...pick(ok.filter((r) => !base(r)))];
    const twice = order.filter((r) => base(r) && Math.hypot(r.pts[0][0] - r.pts[1][0], r.pts[0][1] - r.pts[1][1]) > 180).slice(0, 3); twice.unshift(...air.filter((r) => !twice.includes(r)));
    const routes = [...air, ...order.filter((r) => !air.includes(r)), ...twice].map((r) => this.route(r)).filter(Boolean); { const k = routes.findLastIndex((q) => q.a.base && q.a.base.air); if (k > 1) routes.splice(1, 0, ...routes.splice(k, 1)); } // (the air base's motor patrols: two of them, a car and a lorry)
    const n = Math.min(routes.length, 15);
    for (let i = 0; i < n; i++) {
      const route = routes[i];
      const kind = i % 2 ? 'truck' : 'jeep', mid = route.pts[1];
      const desert = W.biomeId(mid.x, mid.z) === 'desert', mesh = vehicleMesh(kind, desert);
      game.scene.add(mesh.root);
      const v = { kind, K: KINDS[kind], mesh, route, desert, s: route.len * rnd(), dir: rnd() < 0.5 ? 1 : -1, speed: 0, wait: 0, yaw: 0, tilt: 0, roll: 0, spin: 0,
        pos: new THREE.Vector3(), colliders: [], crew: [], doors: [0, 0], state: 'drive', group: newGroup(), since: 0 };
      v.group.crew = true;
      for (const role of v.K.crew) { const b = campaign.recruit(role); b.reserve = true; b.group = v.group; v.group.members.push(b); v.crew.push(b); }
      v.whole = new Whole(kind + desert, mesh); this.list.push(v); v.n = i; v.jam = 0;
      this.settle(v, rnd);
    }
  }

  drivable(r) {
    const W = this.g.world, [A, B] = r.pts, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    let last = null;
    for (let d = 0; d <= L; d += 3) {
      const x = A[0] + (B[0] - A[0]) * d / L, z = A[1] + (B[1] - A[1]) * d / L, y = W.heightAt(x, z);
      if (W.inWater(x, z, y)) return false;
      if (last !== null && Math.abs(y - last) > 1.4) return false;
      last = y;
    }
    return L > 40;
  }
  // From well inside one end, out through its gate, along the road and in through the other gate: as far as there is room for
  // the whole length of a truck. Every route is driven once, both ways, before anybody is sent along it, and what is
  // past the first thing in the way (sandbags across the lane, a wall, a rock) is cut off. Null if hardly any of it is left.
  route(r) {
    const [A, B] = r.pts;
    const inner = (poi, gx, gz) => {
      const pts = [{ x: gx, z: gz }];
      if (poi.type !== 'base') return pts;
      const dx = poi.x - gx, dz = poi.z - gz, L = Math.hypot(dx, dz) || 1, go = Math.min(14, L - 1);
      if (go > 4) pts.unshift({ x: gx + dx / L * go, z: gz + dz / L * go });
      return pts;
    };
    // The road may come to a gate at a slant, and the barriers in front of it have to be taken head-on: straight out first, then
    // over to the road. Whichever way of doing it has the least in it.
    const mid = { x: (A[0] + B[0]) / 2, z: (A[1] + B[1]) / 2 }, half = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2;
    const end = (poi, gx, gz) => {
      const plain = inner(poi, gx, gz); if (poi.type !== 'base') return plain;
      const dx = gx - poi.x, dz = gz - poi.z, nx = Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) : 0, nz = nx ? 0 : Math.sign(dz);
      const on = (d) => ({ x: gx + (mid.x - gx) * d / half, z: gz + (mid.z - gz) * d / half }), out = (d) => ({ x: gx + nx * d, z: gz + nz * d });
      let best = plain, least = Infinity;
      for (const [o, j] of [[0, 0], [13, 26], [13, 36], [13, 48], [16, 30], [16, 42], [19, 34], [19, 50]]) {
        if (j > half - 4) continue;
        const pts = o ? [...plain, out(o), on(j)] : plain, bad = this.rehearse(this.lanes([...pts, on(Math.min(half, 62))], r)).length;
        if (bad < least) { least = bad; best = pts; } if (!bad) break;
      }
      return best;
    };
    let R = this.lanes([...end(r.a, A[0], A[1]), ...end(r.b, B[0], B[1]).reverse()], r);
    for (let i = 0; i < 8 && R; i++) {
      const bad = this.rehearse(R); if (!bad.length) return R;
      // the longest stretch with nothing in it
      const cuts = [-1.5, ...bad.sort((p, q) => p - q), R.len + 1.5]; let a = 0, b = 0;
      for (let k = 1; k < cuts.length; k++) if (cuts[k] - cuts[k - 1] > b - a) { a = cuts[k - 1]; b = cuts[k]; }
      R = b - a > 45 ? this.lanes(this.cut(R, a + 1.5, b - 1.5), r) : null;
    }
    return null;
  }
  cut(R, from, to) {
    const p = this.at(R, from, {}), q = this.at(R, to, {}), pts = [{ x: p.x, z: p.z }]; let s = 0;
    R.segs.forEach((l, i) => { s += l; if (i < R.segs.length - 1 && s > from + 0.5 && s < to - 0.5) pts.push(R.pts[i + 1]); });
    pts.push({ x: q.x, z: q.z }); return pts;
  }
  // Everyone keeps to the right: how far from the middle there is room to, every 3 m along. None at the ends and at the gates.
  lanes(pts, r) {
    const W = this.g.world, segs = [], bends = [0]; let len = 0;
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); segs.push(l); len += l; bends.push(len); }
    const R = { pts, segs, len, a: r.a, b: r.b }, room = [];
    for (let s = 0; s <= len + 3; s += 3) {
      const p = this.at(R, s, _at); let o = 0;
      if (!bends.some((b) => Math.abs(b - s) < 6)) for (const t of [1.7, 1.1]) if ([-t, t].every((k) => { const x = p.x - p.dz * k, z = p.z + p.dx * k; return !W.inWater(x, z, W.heightAt(x, z)) && !this.walled({ x, z, yaw: Math.atan2(-p.dx, -p.dz), l: 3.6, w: 1.25 }, 0.4); })) { o = t; break; }
      room.push(o);
    }
    R.lane = room.map((_, i) => Math.min(...room.slice(Math.max(0, i - 5), i + 6)));
    return R;
  }
  // along it from either end, exactly as it will be driven: where a truck would be in something
  rehearse(R) {
    const bad = [];
    for (const dir of [1, -1]) {
      const v = { route: R, dir, s: dir > 0 ? 0 : R.len, lat: 0, yaw: 0, off: null };
      for (let snap = true; v.s >= 0 && v.s <= R.len; v.s += dir * 0.4, snap = false) {
        const p = this.line(v, snap, 0.4); if (this.walled({ x: p.x, z: p.z, yaw: v.yaw, l: 3.6, w: 1.25 }, 0.2)) bad.push(v.s);
      }
    }
    return bad;
  }
  // is a vehicle there (box) in a wall, a prop, a tree or a rock?
  walled(b, m = 0) { return this.g.physics.boxHits(b, this.g.world.heightAt(b.x, b.z), m); }
  // how far to the right of the middle (looking along the route) it should be
  side(v, s = v.s) {
    const own = v.dir * v.route.lane[clamp(Math.round(s / 3), 0, v.route.lane.length - 1)];
    for (const h of this.holes(v)) if (h.lat !== null) { const run = Math.abs(h.lat - own) / ROUND + 2; if (s > h.from - (v.dir > 0 ? run : 0) && s < h.to + (v.dir < 0 ? run : 0)) return h.lat; }
    return own;
  }
  // how fast it goes over to one side, for each metre covered: quicker round a hole, and back from there
  over(v) { return Math.abs(v.lat) > 1.9 || this.holes(v).length ? ROUND : 0.12; }
  // The deep craters in that road, one after another: from where to where, and how far to the side there is a way round them all (null: none)
  holes(v) {
    const W = this.g.world, R = v.route; if (!W.dents) return NONE; const key = v.kind + v.dir; if (R.dug !== W.craters.count) { R.dug = W.craters.count; R.round = {}; } if (R.round[key]) return R.round[key];
    const L = v.K.len, wide = v.K.wide, found = []; let s0 = 0;
    R.segs.forEach((l, i) => { // (where the road comes by each)
      const a = R.pts[i], b = R.pts[i + 1], ux = (b.x - a.x) / (l || 1), uz = (b.z - a.z) / (l || 1);
      for (const n of W.craters.notes) { if (n.b < 1.6) continue; const k = clamp((n.p.x - a.x) * ux + (n.p.z - a.z) * uz, 0, l); if (Math.hypot(a.x + ux * k - n.p.x, a.z + uz * k - n.p.z) < n.b + wide + 2.2) found.push({ from: s0 + k - n.b - L, to: s0 + k + n.b + L, notes: [n] }); }
      s0 += l;
    });
    found.sort((a, b) => a.from - b.from); const out = [];
    for (const f of found) { const q = out[out.length - 1]; if (q && f.from < q.to + 6) { q.to = Math.max(q.to, f.to); q.notes.push(...f.notes); } else out.push(f); }
    const clear = (x, z, yaw, notes, y0) => { const y = W.heightAt(x, z); if (Math.abs(y - y0) > 1.6 || W.inWater(x, z, y)) return false; for (const n of notes) if (Math.hypot(x - n.p.x, z - n.p.z) < n.b * 1.1 + wide) return false; return !this.walled({ x, z, yaw, l: L, w: wide }, 0.15); };
    for (const h of out) {
      const own = v.dir * R.lane[clamp(Math.round((h.from + h.to) / 6), 0, R.lane.length - 1)], e0 = this.at(R, h.from - 1, {}), e1 = this.at(R, h.to + 1, {}), y0 = W.heightAt(e0.x, e0.z), y1 = W.heightAt(e1.x, e1.z); h.lat = null;
      for (let k = 0; k < 34 && h.lat === null; k++) {
        const lat = own + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5, run = Math.abs(lat - own) / ROUND; let ok = true;
        for (let s = Math.max(0, h.from - run); ok && s <= Math.min(R.len, h.to + run); s += 1.5) {
          const p = this.at(R, s, _tq), t = own + (lat - own) * clamp(1 - Math.max(h.from - s, s - h.to) / (run || 1), 0, 1);
          ok = clear(p.x - p.dz * t, p.z + p.dx * t, Math.atan2(-p.dx, -p.dz), h.notes, y0 + (y1 - y0) * clamp((s - h.from) / (h.to - h.from), 0, 1));
        }
        if (ok) h.lat = lat;
      }
    }
    return (R.round[key] = out);
  }
  // the next one it comes to, or is passing
  hole(v) { for (const h of this.holes(v)) { const d = v.dir > 0 ? h.from - v.s : v.s - h.to; if (d < 16 && d > -(h.to - h.from)) return h; } return null; }

  // ---- never into one another ----
  box(v, x = v.pos.x, z = v.pos.z, yaw = v.yaw) { return { x, z, yaw, l: v.K.len, w: v.K.wide }; }
  // every other vehicle standing or driving near it
  others(v, far = 45) {
    const out = [], near = (p) => Math.abs(p.x - v.pos.x) < far && Math.abs(p.z - v.pos.z) < far;
    for (const o of this.list) if (o !== v && o.state !== 'wreck' && o.state !== 'gone' && near(o.pos)) out.push({ o, b: this.box(o) });
    for (const c of this.c.vehicles || []) if (c.car && !c.dead && near(c.pos)) out.push({ o: null, car: c, b: { x: c.pos.x, z: c.pos.z, yaw: c.yaw, l: 2.7, w: 1.2 } });
    const X = this.g.extract; if (X && X.on && X.pos.y - X.P.y < 8 && near(X.pos)) out.push({ o: null, b: { x: X.pos.x + Math.sin(X.yaw) * 1.8, z: X.pos.z + Math.cos(X.yaw) * 1.8, yaw: X.yaw, l: 3.6, w: 1.3 } }); // (the helicopter down on the road for a prisoner, tail and all: extract.js)
    return out;
  }
  // the ground it is about to cover
  sweep(v) {
    const out = [];
    if (v.turn) { const t = v.turn; for (let k = 0.12; k < 0.7; k += 0.14) { const a = t.a + (t.undo ? -k : k); if (a < 0 || a > Math.PI / 2 + 0.1) break; const q = this.turnAt(t, t.leg, a, _tq); out.push(this.box(v, q.x, q.z, q.yaw)); } return out; }
    const reach = 3.5 + v.speed, over = this.over(v) * 1.5; let lat = v.lat;
    for (let k = 1; k <= reach; k += 1.5) {
      const s = v.s + v.dir * k; if (s < 0 || s > v.route.len) break;
      const p = this.at(v.route, s, _tq); lat += clamp(this.side(v, s) - lat, -over, over);
      out.push(this.box(v, p.x - p.dz * lat, p.z + p.dx * lat, Math.atan2(-p.dx, -p.dz)));
    }
    return out;
  }
  // What it must stop for: a vehicle in its way, or, where two are about to cross, the one that goes first.
  ahead(v) {
    const near = this.others(v); if (!near.length) return null;
    const me = this.box(v), path = this.sweep(v);
    for (const n of near) {
      if (touching(me, n.b)) continue; // (on top of each other already: let it get clear)
      if (path.some((b) => touching(b, n.b, 0.35))) return n;
      const o = n.o; if (!o || o.state !== 'drive' || o.wait > 0 || !(o.turn ? !v.turn || o.n < v.n : !v.turn && o.n < v.n && o.speed > 0.3)) continue;
      const his = this.sweep(o); if (his.some((b) => touching(b, me, 0.2))) continue; // standing in his way: on, and out of it
      if (his.some((h) => path.some((b) => touching(b, h, 0.35)))) return n;
    }
    return null;
  }
  // the last word: a move that would put it inside another vehicle is not made
  hits(v, m = 0.1, from = null) {
    const me = this.box(v);
    return this.others(v, 16).some(({ b }) => touching(me, b, m) && !(from && touching(from, b, m) && Math.hypot(me.x - b.x, me.z - b.z) >= Math.hypot(from.x - b.x, from.z - b.z)));
  }
  keep(v) { return { s: v.s, lat: v.lat, yaw: v.yaw, off: v.off ? { ...v.off } : null, rev: v.rev, turn: v.turn, a: v.turn ? v.turn.a : 0, leg: v.turn ? v.turn.leg : 0, x: v.pos.x, z: v.pos.z, spin: v.spin }; }
  back(v, k) {
    v.s = k.s; v.lat = k.lat; v.yaw = k.yaw; v.off = k.off; v.rev = k.rev; v.turn = k.turn; if (k.turn) { k.turn.a = k.a; k.turn.leg = k.leg; }
    v.speed = 0; this.stand(v, k.x, k.z, false, 0); v.spin = k.spin;
  }
  // the road stays shut: back the way it came
  giveUp(v) {
    v.jam = 0;
    if (v.turn) { if (!this.watched(v, Math.hypot(v.pos.x - this.g.player.pos.x, v.pos.z - this.g.player.pos.z))) { v.turn = null; v.rev = false; this.place(v, true); } else v.turn.undo = !v.turn.undo; return; } // (no getting round: back out of the turn, the way he went into it)
    if (v.rev) { v.dir = -v.dir; v.rev = false; v.speed = 0; } else this.leave(v);
  }
  // somewhere along its road with nobody else there
  settle(v, rnd = Math.random) {
    for (let i = 0; i < 40; i++) { v.s = v.route.len * rnd(); v.lat = this.side(v); this.place(v, true); if (!this.hits(v, i < 25 ? 12 : 1) && !this.walled(this.box(v))) return; }
  }
  // where along the route s metres is, and which way it runs there
  at(route, s, out) {
    s = clamp(s, 0, route.len);
    for (let i = 0; i < route.segs.length; i++) {
      const l = route.segs[i];
      if (s <= l || i === route.segs.length - 1) {
        const a = route.pts[i], b = route.pts[i + 1], k = l > 0 ? clamp(s / l, 0, 1) : 0;
        out.x = a.x + (b.x - a.x) * k; out.z = a.z + (b.z - a.z) * k; out.dx = (b.x - a.x) / (l || 1); out.dz = (b.z - a.z) / (l || 1);
        return out;
      }
      s -= l;
    }
    return out;
  }

  place(v, snap = false, dt = 0) { const p = this.line(v, snap, v.speed * dt); this.stand(v, p.x, p.z, snap, dt); }
  // Where it is on its road and which way it is turned, having come `far` metres since the last time. It all goes by the way
  // covered, never by time: however fast it is driven, or stopped and started, it takes the very same line (see rehearse).
  line(v, snap, far) {
    const over = this.over(v); v.lat += clamp(this.side(v) - v.lat, -over * far, over * far); // (over to its own side as it goes)
    const p = this.at(v.route, v.s, _at);
    // aim at a point a little ahead, so corners are taken in an arc
    const q = this.at(v.route, v.s + v.dir * 4, _ah), l2 = v.lat + clamp(this.side(v, v.s + v.dir * 4) - v.lat, -over * 4, over * 4);
    p.x -= p.dz * v.lat; p.z += p.dx * v.lat; q.x -= q.dz * l2; q.z += q.dx * l2; const hx = q.x - p.x, hz = q.z - p.z;
    const want = (Math.hypot(hx, hz) > 0.2 ? Math.atan2(-hx, -hz) : Math.atan2(-p.dx * v.dir, -p.dz * v.dir)) + (v.rev ? Math.PI : 0); // (backing up: tail first)
    if (snap) { v.yaw = want; v.off = null; } else {
      let d = want - v.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); v.yaw += d * (1 - Math.exp(-far * 0.5)); v.steer = clamp(d * (v.rev ? -2 : 2), -1, 1);
      if (v.off) { const k = Math.exp(-far * 0.25); v.off.x *= k; v.off.z *= k; if (Math.abs(v.off.x) + Math.abs(v.off.z) < 0.01) v.off = null; } // (eased back onto the line of the road after a turn)
    }
    if (v.off) { p.x += v.off.x; p.z += v.off.z; }
    return p;
  }
  // on the ground there, the way it is turned
  stand(v, px, pz, snap, dt) {
    const W = this.g.world, p = { x: px, z: pz };
    v.pos.set(p.x, W.heightAt(p.x, p.z), p.z);
    const m = v.mesh, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), rx = -fz, rz = fx, A = v.K.axle;
    const h = (a, b) => W.heightAt(p.x + fx * a + rx * b, p.z + fz * a + rz * b);
    const tilt = Math.atan2((h(A, 0.9) + h(A, -0.9) - h(-A, 0.9) - h(-A, -0.9)) / 2, A * 2), roll = Math.atan2((h(A, 0.9) + h(-A, 0.9) - h(A, -0.9) - h(-A, -0.9)) / 2, 1.8);
    v.tilt = snap ? tilt : damp(v.tilt, tilt, 8, dt); v.roll = snap ? roll : damp(v.roll, roll, 7, dt);
    // the body sits on the highest of the wheels, not sunk into the slope
    v.pos.y = Math.max(v.pos.y, (h(A, 0) + h(-A, 0)) / 2);
    if (W.dents && W.craters.near(p.x, p.z, A + 1)) { let up = 0; const a = Math.sin(v.tilt), b = Math.sin(v.roll); for (const [x, z] of v.K.spec.wheels) up = Math.max(up, h(-z * Math.cos(v.tilt), x) - v.pos.y + z * a - x * b); v.pos.y += up; } // (nor any wheel in the side of a crater)
    m.root.position.copy(v.pos); m.root.rotation.set(0, v.yaw, 0);
    m.body.rotation.set(v.tilt, 0, v.roll);
    v.spin += (((v.turn ? !v.turn.leg !== !!v.turn.undo : v.rev) ? -1 : 1) * v.speed / v.K.spec.wheelR) * dt;
    m.wheels.forEach((w, i) => { w.rotation.x = -v.spin; w.rotation.y = v.K.spec.wheels[i][1] < 0 ? (v.steer || 0) * 0.4 : 0; });
  }

  // solid while the player is near enough to bump into it or shoot it
  collide(v, on) {
    const P = this.g.physics;
    for (const c of v.colliders) P.remove(c);
    v.colliders.length = 0;
    if (!on) return;
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), r = v.kind === 'jeep' ? 1.15 : 1.2;
    for (const k of v.K.colliders) v.colliders.push(P.add({ type: 'cyl', kind: 'vehicle', x: v.pos.x + fx * k, z: v.pos.z + fz * k, r, minY: v.pos.y - 0.5, maxY: v.pos.y + v.K.spec.h, shape: { geo: v.mesh.hull.geometry, of: v.mesh.hull } }));
  }

  update(dt) {
    const g = this.g, pl = g.player, cam = g.camera.position, fog = g.scene.fog.far;
    let loud = null, loudD = 1e9;
    for (const v of this.list) {
      const dx = v.pos.x - pl.pos.x, dz = v.pos.z - pl.pos.z, d = Math.hypot(dx, dz);
      const cd = Math.hypot(v.pos.x - cam.x, v.pos.z - cam.z);
      v.mesh.root.visible = cd < Math.min(450, fog); v.mesh.hull.userData.bits.visible = cd < NEAR;
      if (v.state === 'drive') {
        const was = this.keep(v), from = this.box(v); this.drive(v, dt, d);
        if (v.state === 'drive' && (v.pos.x !== was.x || v.pos.z !== was.z || v.yaw !== was.yaw) && (this.hits(v, 0.1, from) || (d < 300 && this.walled(this.box(v)) && !this.walled(from)))) { this.back(v, was); v.jam += dt; }
        if (v.state === 'drive' && !v.alarm && !v.dead && v.jam > 5 + (v.n % 6) * 0.9) this.giveUp(v);
      }
      else if (v.state === 'visit') { v.visit.update(dt, d); if (v.visit && v.visit.lent) v.mesh.root.visible = false; }
      // long after a fight, with nobody about, the road gets a fresh vehicle and crew
      // (nor while the player has their 4x4, or is anywhere near where he left it)
      else if (d > 350 && g.time - v.since > 180 && !v.group.hot && !(v.car && !v.car.dead && v.car.pos.distanceTo(pl.pos) < 350)) this.reset(v);
      if (v.mesh.cab) this.ride(v, dt, cd); this.lights(v, cd);
      for (let i = 0; i < 2; i++) { const a = v.doors[i] * (i ? 1.15 : -1.15), q = v.mesh.doors[i].g; if (q.rotation.y !== a) q.rotation.y = a; }
      if (v.mesh.root.visible) v.whole.look(g, v.pos, (v.state === 'drive' || v.state === 'visit') && !v.doors[0] && !v.doors[1], true); // (its wheels turn, or have done)
      const solid = d < 70 && v.state !== 'gone' && !(v.visit && v.visit.lent); // (gone: left for the taking, a Car of its own now, with its own solidity)
      if (solid && (v.state === 'drive' && v.speed > 0.05 || !v.colliders.length)) this.collide(v, true);
      else if (!solid && v.colliders.length) this.collide(v, false);
      if (v.state === 'drive' && v.speed > 1 && d < loudD) { loud = v; loudD = d; }
    }
    g.audio.setConvoy(loud ? loud.pos : null, loud ? loud.speed / loud.K.cruise : 0, loud && loud.kind === 'truck');
  }

  // Headlights after dark: two lamps in the air, and one real light between them on the road ahead.
  lights(v, cd) {
    const g = this.g, on = !!(g.tod && g.tod.night && (v.state === 'drive' || (v.visit && v.visit.phase !== 'patrol')) && v.mesh.root.visible && cd < 230); // (true or false, never nothing: a lamp whose 'visible' is null is drawn all the same)
    if (!v.lamps) { if (!on) return; const T = v.kind === 'truck'; v.lamps = [-1, 1].map((s) => { const b = beam({ haze: 3.2, spread: 0.2, w: 0.08, range: 60, angle: 0.5, power: 75, bright: 1.1, lens: 3, real: s < 0 }); b.position.set(s * (T ? 0.86 : 0.67), T ? 1.13 : 1.06, T ? -3.74 : -2.76); b.rotation.x = -0.07; v.mesh.body.add(b); return b; }); }
    for (const b of v.lamps) b.visible = on && !b.dead; if (on && (v.clipT = (v.clipT || 0) - 1) <= 0) { v.clipT = cd < 60 ? 3 : 10; for (const b of v.lamps) clipBeam(b, g.physics); }
  }
  // The two men in the cab of a vehicle going by, sat behind its glass: only when near enough to be made out.
  ride(v, dt, cd) {
    const on = v.state === 'drive' && cd < 85 && v.mesh.root.visible;
    if (!on) { if (v.men) for (const m of v.men) m.root.visible = false; return; }
    if (!v.men) v.men = v.crew.slice(0, Math.min(2, v.aboard ?? 2)).map(({ role }) => { const m = new CharacterModel(ROLES[role].outfit); this.g.scene.add(m.root); return m; });
    v.men.forEach((m, i) => { m.root.visible = true; RIDER.seat = i ? 'pass' : 'car'; RIDER.steer = v.steer || 0; m.update(dt, RIDER); sit(v.mesh.cab.seats[i], m); if (v.down && v.down.has(i)) { v.slump = Math.min(1, (v.slump || 0) + dt * 3); m.torso.rotation.x -= 0.62 * v.slump; m.torso.rotation.z += (i ? 0.3 : -0.25) * v.slump; m.head.rotation.x -= 0.75 * v.slump; } });
    v.mesh.cab.steering.rotation.z = (v.steer || 0) * 0.9;
  }

  // The first man in a cab whom a ray reaches through a window: { v, i, t, glass, head }, t and glass in metres along it.
  rayHit(o, d, maxT) {
    let best = null;
    for (const v of this.list) {
      if (v.state !== 'drive' || !v.men || !v.men[0] || !v.men[0].root.visible || !v.mesh.cab) continue;
      _t.copy(v.pos).setY(v.pos.y + 1.6).sub(o); const far = _t.dot(d); if (far < -3 || far > maxT + 4 || _t.lengthSq() - far * far > 14) continue;
      const B = v.mesh.body; B.updateWorldMatrix(true, false); _im.copy(B.matrixWorld).invert(); _ray.origin.copy(o).applyMatrix4(_im); _ray.direction.copy(d).transformDirection(_im);
      const P = v.mesh.cab.ray.attributes.position; let glass = -1;
      for (let k = 0; k < P.count; k += 3) { if (!_ray.intersectTriangle(_e.fromBufferAttribute(P, k), _p1.fromBufferAttribute(P, k + 1), _p2.fromBufferAttribute(P, k + 2), false, _t)) continue; const t = _t.distanceTo(_ray.origin); if (glass < 0 || t < glass) glass = t; }
      if (glass < 0) continue;
      v.men.forEach((m, i) => {
        if (v.down && v.down.has(i)) return; const S = v.mesh.cab.seats[i].position;
        for (const [y, z, r, head] of [[1.13, 0.0, 0.17, true], [0.76, 0.05, 0.27, false]]) { _e.set(S.x, S.y + y, S.z + z).sub(_ray.origin); const t = _e.dot(_ray.direction), q = _e.lengthSq() - t * t; if (t <= glass || q > r * r) continue; const at = t - Math.sqrt(r * r - q); if (at < maxT && (!best || at < best.t)) best = { v, i, t: at, glass, head }; }
      });
    }
    return best;
  }
  hurt(h, dmg, by) {
    const v = h.v, b = v.crew[h.i], H = v.hurt || (v.hurt = {}); if (H[h.i] === undefined) H[h.i] = b.R.health + b.R.armor * 0.6;
    H[h.i] -= h.head ? 999 : dmg; v.alarm = true; v.shotAt = by; const killed = H[h.i] <= 0; if (killed) (v.down || (v.down = new Set())).add(h.i);
    if (killed && h.i === 0) v.dead = true; // nobody at the wheel: it runs on and comes to a stop
    return { killed, shield: false };
  }

  drive(v, dt, d) {
    const g = this.g, pl = g.player;
    if (v.turn) return this.turnRound(v, dt);
    // at either end, with nobody near: a while standing there. Near enough to be seen, they get out and have a look round.
    if (v.wait > 0) {
      if (v.alarm) { v.alarm = false; v.wait = 0; return this.dismount(v, true); } // shot at where it stands
      if (v.mesh.root.position.distanceToSquared(v.pos) > 0.01) this.place(v, true); // (it got here unseen, where only its place on the road was kept)
      v.wait -= dt; v.speed = 0;
      if (d < 180 && !v.dead) { v.wait = 0; new Visit(this, v); } else if (v.wait <= 0) this.leave(v);
      return;
    }
    const back = v.rev ? -1 : 1, fx = -Math.sin(v.yaw) * back, fz = -Math.cos(v.yaw) * back; // the way it is moving
    // trouble: someone in the road ahead, a fight nearby, or the player spotted close by
    const ox = pl.pos.x - v.pos.x, oz = pl.pos.z - v.pos.z, ahead = ox * fx + oz * fz, side = Math.abs(ox * fz - oz * fx);
    const inRoad = pl.alive && ahead > 0 && ahead < 14 && side < 2.6 && Math.abs(pl.pos.y - v.pos.y) < 3;
    v.boxT = inRoad && pl.box.cover && !pl.cloak && v.speed < 0.6 ? (v.boxT || 0) + dt : 0; if (v.boxT > 3.5 && !v.alarm && !v.dead) return this.crated(v);
    if (!v.alarm && pl.alive && d < 120 && this.c.groups.some((gr) => gr.hot && gr.at.distanceTo(v.pos) < 90)) v.alarm = true;
    if (!v.alarm && pl.alive && d < 40 && !pl.riding && this.spots(v, d)) v.alarm = true;
    // one of their own lying dead in the road, or right beside it: they pull up, get out and look for whoever did it
    if (!v.alarm && !v.dead && !v.odd && !v.rev && d < 180) v.odd = this.fallen(v, fx, fz);
    if (v.odd && !v.alarm && v.speed < 0.6) { const b = v.odd; v.odd = null; if (!b.found) return this.finds(v, b); }
    if (v.alarm && v.speed < 0.6) { v.alarm = false; return this.dismount(v, true); }
    const left = v.dir > 0 ? v.route.len - v.s : v.s;
    let target = left < 18 ? Math.max(2.5, left * 0.35) : v.K.cruise;
    if (Math.abs(v.steer || 0) > 0.4) target = Math.min(target, 5);
    if (v.rev) target = 2.6;
    const hole = this.hole(v); if (hole) target = Math.min(target, hole.lat === null ? 1.7 : 4.5); // (a crater in the road: round it, or down through it at a crawl)
    const shut = this.ahead(v); if (!shut) { if (v.speed > 0.5) v.jam = 0; } else if (v.speed < 0.6 && !(shut.car && shut.car === pl.ride)) v.jam += dt;
    if (inRoad || v.alarm || v.odd || shut || this.blocked(v, fx, fz)) target = 0;
    v.speed = damp(v.speed, target, v.dead ? 1.1 : v.alarm || v.odd || shut ? 5 : target < v.speed ? 3 : 0.8, dt);
    v.s += v.speed * v.dir * dt;
    if (left < 0.6) { v.speed = 0; v.rev = false; if (d < 180 && !v.dead) return void new Visit(this, v); v.wait = 25 + Math.random() * 35; }
    if (v.rev) { // out through the gate backwards, until there is room to turn round, or nobody looking
      if (!this.watched(v, d)) { v.rev = false; this.place(v, true); return; }
      if ((v.lookT = (v.lookT || 0) - dt) <= 0 && Math.abs(v.s - v.revAt) > 4 && !g.world.inBase(v.pos.x, v.pos.z, 4)) { v.lookT = 0.4; v.turn = this.planTurn(v); if (v.turn) return; }
    }
    if (v.mesh.root.visible || d < 300) this.place(v, false, dt);
    else { const p = this.line(v, false, v.speed * dt); v.pos.set(p.x, g.world.heightAt(p.x, p.z), p.z); }
  }
  // is anybody there to see it swing round on the spot?
  watched(v, d) {
    const c = this.g.camera; if (d > 230) return false; if (d < 30) return true;
    _t.copy(v.pos).setY(v.pos.y + 1).sub(c.position); const l = _t.length(); c.getWorldDirection(_e); return _e.dot(_t) / l > Math.cos((c.fov * c.aspect / 2 + 12) * Math.PI / 180) || d < 60;
  }
  // off again, the way it came: tail first out of a gate, or simply turned about if nobody can see
  leave(v) {
    const p = this.g.player.pos, d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
    v.dir = -v.dir; v.wait = 0; v.speed = 0; v.turn = null; v.lookT = 0; v.revAt = v.s; v.rev = this.watched(v, d); if (v.rev) return;
    const was = this.keep(v), from = this.box(v); this.place(v, true); if (this.hits(v, 0.1, from) || (this.walled(this.box(v)) && !this.walled(from))) { this.back(v, was); v.rev = true; } // (no room to be turned about: out backwards)
  }
  // Turning round in three moves: back into the side of the road on full lock, then forward out of it the other way. p: where it
  // starts, h: the way it faces, n: the side it backs into, R: how tight it turns. Null if there is something in the way.
  planTurn(v) {
    const W = this.g.world, hx = -Math.sin(v.yaw), hz = -Math.cos(v.yaw), R = v.kind === 'jeep' ? 5.6 : 7.2, L = v.K.len;
    const ns = v.s + v.dir * 2 * R; if (ns < 3 || ns > v.route.len - 3) return null;
    const e = this.at(v.route, ns, {}), near = this.others(v); e.x -= e.dz * v.lat; e.z += e.dx * v.lat; if (Math.hypot(e.x - v.pos.x + hx * 2 * R, e.z - v.pos.z + hz * 2 * R) > 1.2) return null; // the road bends here
    this.collide(v, false);
    for (const s of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
      const t = { p: v.pos.clone(), yaw: v.yaw, hx, hz, nx: -hz * s, nz: hx * s, R, a: 0, leg: 0, hold: 0.35, s }; let ok = true;
      for (let k = 0; k < 16 && ok; k++) {
        const q = this.turnAt(t, k < 8 ? 0 : 1, (k % 8) / 7 * Math.PI / 2, _tq), fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw); let y0 = null;
        const b = this.box(v, q.x, q.z, q.yaw); if (this.walled(b, 0.3) || near.some((n) => touching(b, n.b, 0.8))) { ok = false; break; }
        for (const m of [-L, 0, L]) { const x = q.x + fx * m, z = q.z + fz * m, y = W.heightAt(x, z); if (W.inWater(x, z, y) || W.inBase(x, z, 1.5) || (y0 !== null && Math.abs(y - y0) > 1.3)) { ok = false; break; } y0 = y; }
      }
      if (ok) return t;
    }
    return null;
  }
  turnAt(t, leg, a, out) {
    const c = Math.cos(a), n = Math.sin(a), { p, R, hx, hz, nx, nz } = t; let fx, fz;
    if (!leg) { out.x = p.x + nx * R - R * (nx * c + hx * n); out.z = p.z + nz * R - R * (nz * c + hz * n); fx = hx * c - nx * n; fz = hz * c - nz * n; }
    else { out.x = p.x + nx * R - hx * 2 * R + R * (hx * c - nx * n); out.z = p.z + nz * R - hz * 2 * R + R * (hz * c - nz * n); fx = -(nx * c + hx * n); fz = -(nz * c + hz * n); }
    out.yaw = Math.atan2(-fx, -fz); return out;
  }
  turnRound(v, dt) {
    const t = v.turn, g = this.g, pl = g.player;
    if (v.alarm && v.speed < 0.6) { v.alarm = false; v.turn = null; v.rev = false; return this.dismount(v, true); }
    const way = (t.leg ? 1 : -1) * (t.undo ? -1 : 1), fx = -Math.sin(v.yaw) * way, fz = -Math.cos(v.yaw) * way, ox = pl.pos.x - v.pos.x, oz = pl.pos.z - v.pos.z, ah = ox * fx + oz * fz;
    const shut = this.ahead(v); if (shut && !(shut.car && shut.car === pl.ride)) v.jam += dt; else if (!shut && v.speed > 0.5) v.jam = 0;
    const stop = shut || v.alarm || (t.hold -= dt) > 0 || (ah > 0 && ah < 7 && Math.abs(ox * fz - oz * fx) < 2.2) || this.blocked(v, fx, fz, 6);
    v.speed = damp(v.speed, stop ? 0 : t.leg ? 2.6 : 2.0, stop ? 6 : 2, dt); t.a += v.speed / t.R * dt * (t.undo ? -1 : 1);
    if (t.undo && t.a <= 0) { t.a = 0; v.speed = 0; if (t.leg) { t.leg = 0; t.a = Math.PI / 2 - 0.001; } else { v.turn = null; v.lookT = 2; const e = this.at(v.route, v.s, _tq); v.off = { x: t.p.x - e.x + e.dz * v.lat, z: t.p.z - e.z - e.dx * v.lat }; return; } }
    v.steer = damp(v.steer || 0, t.hold > 0 && t.leg ? 0 : (t.leg ? -1 : 1) * t.s, 5, dt);
    if (!t.undo && t.a >= Math.PI / 2) {
      if (!t.leg) { t.leg = 1; t.a = 0; t.hold = 0.7; v.speed = 0; } // into first
      else { v.s += v.dir * 2 * t.R; v.turn = null; v.rev = false; const e = this.at(v.route, v.s, _tq); v.off = { x: v.pos.x - e.x + e.dz * v.lat, z: v.pos.z - e.z - e.dx * v.lat }; this.place(v, false, dt); return; }
    }
    const q = this.turnAt(t, t.leg, t.a, _tq); v.yaw = q.yaw; this.stand(v, q.x, q.z, false, dt);
  }
  // one of their own walking in the road ahead
  blocked(v, fx, fz, far = 11) {
    if (v.speed > 2) v.heldT = 0;
    // (who is anywhere near it is looked up four times a second: nobody covers the rest of the way in between)
    const now = this.g.time; if (!v.by || !(Math.abs(now - v.byAt) < 0.25)) { v.byAt = now - Math.random() * 0.05; const me = this.g.player.pos; v.by = this.g.bots.filter((b) => Math.abs(b.pos.x - v.pos.x) < 24 && Math.abs(b.pos.z - v.pos.z) < 24 && (Math.hypot(b.pos.x - me.x, b.pos.z - me.z) < 260 || b.group && b.group.hot)); } // (those asleep, campaign.js, are not to be seen and would never step aside: it stood behind them for most of the game)
    for (const b of v.by) {
      if (!b.alive || b.mode !== 'ground') continue;
      const ox = b.pos.x - v.pos.x, oz = b.pos.z - v.pos.z;
      if (Math.abs(ox) > 16 || Math.abs(oz) > 16) continue;
      const a = ox * fx + oz * fz;
      const side = ox * fz - oz * fx; if (!(a > -2 && a < far + 5) || Math.abs(side) > 2.4) continue;
      // he sees it coming and gets out of the road: a gate guard's post may be all but on it
      if (b.state === 'calm' && !b.script && !b.grab && b.orders && b.orders.type !== 'tower') { const s = side < 0 ? -1 : 1, w = 2.7 - Math.abs(side); b.aside = { x: b.pos.x + fz * s * w, z: b.pos.z - fx * s * w, t: this.g.time + 2.5, v }; }
      if (a > 0 && a < far && Math.abs(side) < 1.7 && (v.heldT = (v.heldT || 0) + 1) < 900) return true; // (not for ever, if he is stuck there)
    }
    return false;
  }
  fallen(v, fx, fz) {
    for (const b of this.c.bodies) {
      if (b.found || b.mode !== 'dead' || b.dragged || b.deadT > b.corpseTime || Math.abs(b.pos.y - v.pos.y) > 3) continue;
      const ox = b.pos.x - v.pos.x, oz = b.pos.z - v.pos.z, a = ox * fx + oz * fz; if (a < 3 || a > 24 || Math.abs(ox * fz - oz * fx) > 4) continue;
      _e.set(v.pos.x + fx * 1.2, v.pos.y + 1.9, v.pos.z + fz * 1.2); _t.copy(b.pos).setY(b.pos.y + 0.35); if (this.c.smokeBlocks(_e, _t)) continue; const L = _t.sub(_e).length(); if (!this.g.physics.raycast(_e, _t.divideScalar(L), L - 0.5, (c) => seeThrough(c) || v.colliders.includes(c), true)) return b;
    }
    return null;
  }
  finds(v, b) {
    this.dismount(v, false); b.found = true; const m = v.crew.find((q) => q.alive && !q.reserve); if (!m || this.g.player.cloak) return;
    m.shoutAt = -9; m.shout(['Stop! Man down in the road!', 'That\'s one of ours. Out! Everybody out!', 'Body in the road! Look around!'], true); v.group.search(b.pos);
  }
  // a crate standing in the road, and nobody about: one of them has to get out and see about it
  crated(v) {
    v.boxT = 0; this.dismount(v, false); const p = this.g.player.pos, m = v.crew.filter((q) => q.alive && !q.reserve).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0];
    if (m) m.seeCrate(p, ['There\'s a crate in the road. Hold on.', 'Who left that there? I\'ll have a look.', 'Stop. Something fell off a truck.']);
  }
  range(pl, front) { return (pl.crouch || pl.prone ? 0.5 : front ? 1.33 : 1) * (front ? 30 : 9); } // how far off the crew make him out (their cone on the minimap goes by it too)
  // does the crew see the player? Out in the open and in front, or very close
  spots(v, d) {
    const g = this.g, pl = g.player, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    const ox = (pl.pos.x - v.pos.x) / (d || 1), oz = (pl.pos.z - v.pos.z) / (d || 1), front = ox * fx + oz * fz;
    if (pl.cloak || pl.box.cover || pl.under) return false;
    const range = this.range(pl, front > 0.3);
    if (d > range) return false;
    _e.set(v.pos.x + fx * 1.2, v.pos.y + 1.9, v.pos.z + fz * 1.2); pl.chest(_t); if (this.c.smokeBlocks(_e, _t)) return false;
    const dir = _t.sub(_e), L = dir.length();
    return !g.physics.raycast(_e, dir.divideScalar(L), L - 0.5, (c) => seeThrough(c) || v.colliders && v.colliders.includes(c), true); // (past their own cab, which in a truck comes up over their eyes)
  }
  // stop, and the crew pile out either side, weapons up
  dismount(v, hot) { if (this.g.player.cloak) hot = false;
    if (v.state !== 'drive') return; // they are out already
    const g = this.g;
    v.state = 'stopped'; v.speed = 0; v.since = this.g.time;
    this.collide(v, true);
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), rx = -fz, rz = fx;
    v.rev = false; v.turn = null;
    v.crew.slice(0, v.aboard ?? v.crew.length).forEach((b, i) => {
      const o = i % 2 ? 1 : -1, back = 0.5 - i * 1.2, x = v.pos.x + rx * o * 2.1 + fx * back, z = v.pos.z + rz * o * 2.1 + fz * back;
      b.deploy(x, z, g.physics.groundAt(x, z, g.world.heightAt(x, z) + 1, 0.3), v.yaw, v.group, { type: 'post', x, z, yaw: v.yaw + o * 1.2 });
      b.reserve = false;
      if (v.down && v.down.has(i)) { b.takeDamage(9999, v.shotAt || g.player, true); return; } // shot at his seat: he falls out as the door is opened
      if (hot) b.engage(g.player.pos);
    });
    if (hot) { v.group.hot = true; v.group.hotSince = v.group.seenAt = g.time; v.group.at.copy(g.player.pos); }
    // a 4x4 left by the roadside can be taken
    if (v.kind === 'jeep') this.hand(v);
  }
  hand(v) {
    const g = this.g; this.collide(v, false);
    v.mesh.root.removeFromParent();
    if (v.men) for (const m of v.men) m.root.visible = false;
    const car = (v.car = new Car(g, v.pos.clone(), v.yaw, v.desert ? 'tan' : 'olive')); car.park(); this.c.vehicles.push(car);
    v.state = 'gone';
  }
  // back on the road as new, crew inside
  reset(v) {
    const g = this.g; v.whole.off(); v.odd = null;
    if (v.visit) { if (v.visit.lent) v.visit.takeBack(); v.visit = null; } v.aboard = undefined; v.doors[0] = v.doors[1] = 0; v.rev = false; v.turn = null;
    for (const d of v.mesh.doors) d.g.visible = true; if (v.men) { for (const m of v.men) { m.root.removeFromParent(); m.skin.skeleton.dispose(); } v.men = null; }
    for (const b of v.crew) { b.script = null; b.animState.riding = false; b.animState.seat = null; b.animState.touch = null; b.alive = false; b.mode = 'off'; b.model.root.visible = false; b.reserve = true; }
    v.group.hot = false; v.group.searchUntil = v.group.waryUntil = -1;
    if (v.car && v.car !== g.player.ride) { const i = this.c.vehicles.indexOf(v.car); if (i >= 0) { v.car.unpark(); v.car.mesh.root.removeFromParent(); this.c.vehicles.splice(i, 1); } }
    v.car = null; v.down = null; v.hurt = null; v.dead = false; v.slump = 0; if (v.lamps) v.lamps.forEach((b, i) => { b.dead = false; b.userData.real = !i; });
    v.mesh.hull.material = vertexMat; v.mesh.hull.visible = true; for (const w of v.mesh.wheels) w.visible = true; if (v.mesh.cab) v.mesh.cab.glass.visible = v.mesh.cab.col.visible = true;
    v.mesh.body.position.y = 0;
    if (!v.mesh.root.parent) g.scene.add(v.mesh.root);
    this.collide(v, false);
    v.state = 'drive'; v.wait = 0; v.alarm = false; v.speed = 0; v.jam = 0; v.off = null;
    this.settle(v);
  }
  // a blast: anything close enough is wrecked, and whoever was still inside goes with it
  blast(p, radius, by) {
    for (const v of this.list) {
      if (v.state === 'wreck' || v.state === 'gone') continue;
      if (v.pos.distanceTo(p) > radius * 0.7 + 2) continue;
      v.whole.off(); const inside = v.state === 'drive'; if (v.visit) { if (v.visit.lent) continue; for (const b of v.crew) if (b.script) b.script.abort(); v.visit = null; } for (const d of v.mesh.doors) d.g.visible = false; v.doors[0] = v.doors[1] = 0;
      v.state = 'wreck'; v.speed = 0; v.since = this.g.time;
      shatter(v.mesh.body, _e.copy(v.pos).setY(v.pos.y + 0.9), { keep: 0.55, pieces: 30 }); // blown to pieces (see debris.js)
      v.mesh.hull.visible = false; for (const w of v.mesh.wheels) w.visible = false; if (v.mesh.cab) v.mesh.cab.glass.visible = v.mesh.cab.col.visible = false;
      this.collide(v, false);
      this.c.burning.push({ p: v.pos.clone().setY(v.pos.y + 1.5), until: this.g.time + 6, t: 0 });
      if (inside) { for (const b of v.crew) { b.reserve = false; b.alive = false; b.mode = 'off'; } if (by && by.isPlayer) { const n = v.aboard ?? v.crew.length; by.kills += n; this.c.save.kills += n; } }
    }
  }
}
const RIDER = { speed: 0, back: false, crouch: false, onGround: true, mode: 'ground', pitch: 0, weapon: 'none', recoil: 0, using: false, riding: true, seat: 'car', steer: 0 };
const _at = {}, _ah = {}, _tq = {}, _e = new THREE.Vector3(), _t = new THREE.Vector3(), _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _im = new THREE.Matrix4(), _ray = new THREE.Ray();
