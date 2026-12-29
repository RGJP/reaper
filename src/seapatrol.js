// Corvane's patrol boats: a loop round the island, well off the beaches and clear of the mines, with a handful of inflatables
// strung out along it, two men in each. They go at an easy pace, now and then cut the engine and watch the shore, and fight
// whoever they make out: the man forward does the shooting, the one at the tiller keeps the boat off him and shoots only
// once it lies still. The men are the same soldiers as ashore (soldier.js), who sit instead of walk.
import * as THREE from 'three';
import { Boat, Wake, floats, swell } from './boat.js';
import { angleWrap, clamp, damp } from './util.js';

// The loop, found once by keeping about 60 m off the waterline, out of the shallows and with a wide berth for the mines (tools/rig/searoute.mjs).
const LOOP = [
  [1106, -60], [1115, -24], [1111, 12], [1108, 48], [1104, 84], [1090, 118], [1064, 148], [1038, 178], [998, 201], [949, 220], [908, 238], [899, 267], [896, 299], [908, 340],
  [955, 404], [988, 465], [1019, 530], [1057, 606], [1083, 680], [1104, 756], [1117, 831], [1116, 898], [1088, 942], [1044, 969], [961, 948], [872, 910], [800, 885], [727, 850],
  [690, 866], [655, 886], [631, 926], [634, 1030], [634, 1149], [607, 1215], [568, 1257], [512, 1249], [457, 1236], [405, 1224], [354, 1215], [302, 1182], [249, 1119], [202, 1062],
  [160, 1000], [121, 988], [82, 987], [40, 1018], [-5, 1057], [-52, 1081], [-100, 1103], [-144, 1098], [-181, 1069], [-221, 1050], [-259, 1028], [-297, 1008], [-338, 996], [-382, 988],
  [-418, 964], [-447, 929], [-477, 897], [-522, 888], [-571, 882], [-626, 880], [-666, 858], [-711, 840], [-760, 823], [-830, 824], [-873, 797], [-903, 759], [-926, 715], [-916, 649],
  [-890, 578], [-878, 519], [-872, 467], [-873, 421], [-879, 379], [-881, 336], [-886, 294], [-883, 251], [-886, 211], [-881, 170], [-874, 130], [-872, 91], [-885, 54], [-896, 17],
  [-907, -21], [-898, -60], [-889, -98], [-887, -136], [-885, -174], [-879, -212], [-872, -249], [-885, -291], [-926, -342], [-951, -392], [-940, -433], [-933, -476], [-904, -510], [-882, -546],
  [-873, -588], [-872, -636], [-899, -703], [-1008, -831], [-1060, -932], [-1068, -1008], [-1032, -1051], [-969, -1071], [-859, -1041], [-714, -962], [-655, -965], [-607, -977], [-548, -971], [-476, -941],
  [-403, -901], [-348, -882], [-306, -879], [-269, -881], [-232, -882], [-198, -888], [-164, -891], [-133, -901], [-113, -950], [-92, -1005], [-59, -1027], [-26, -1051], [9, -1068], [47, -1069],
  [83, -1092], [120, -1137], [161, -1188], [206, -1243], [255, -1299], [302, -1303], [345, -1283], [383, -1241], [425, -1224], [464, -1198], [503, -1177], [535, -1139], [567, -1105], [608, -1095],
  [655, -1094], [694, -1077], [728, -1050], [751, -1007], [759, -945], [748, -865], [782, -848], [829, -844], [867, -829], [891, -797], [909, -761], [932, -730], [989, -726], [1044, -717],
  [1089, -697], [1110, -661], [1121, -618], [1110, -566], [1114, -523], [1100, -473], [1079, -424], [1038, -370], [1000, -322], [981, -283], [960, -245], [952, -212], [996, -187], [1027, -159],
  [1057, -128], [1085, -95],
];
const BOATS = 17, CRUISE = 7.8; // m/s: 28 km/h
const NEAR = 460; // within this of the player they sail; beyond it they only move along the loop
const FRESH = 260; // seconds before a boat that was lost is replaced
const EDGE = 1415, SIGHT = 450;
const SEATS = [{ x: 0.68, z: 1.12, yaw: 0.3, k: 1 }, { x: -0.68, z: -0.25, yaw: -0.3, k: -1 }]; // (boat.js: at the tiller, on the right; forward, on the left)
const TURNS = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3.1];
const _p = { x: 0, z: 0, yaw: 0 }, _q = { x: 0, z: 0, yaw: 0 }, _v = new THREE.Vector3();

const LEG = LOOP.map((a, i) => { const b = LOOP[(i + 1) % LOOP.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
const ROUND = LEG.reduce((a, l) => a + l, 0);
// The place so many metres along the loop, and the way it runs there.
function along(s, o) {
  s = ((s % ROUND) + ROUND) % ROUND; let i = 0; while (i < LEG.length - 1 && s > LEG[i]) s -= LEG[i++];
  const a = LOOP[i], b = LOOP[(i + 1) % LOOP.length], k = s / LEG[i]; o.x = a[0] + (b[0] - a[0]) * k; o.z = a[1] + (b[1] - a[1]) * k; o.yaw = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); return o;
}
const ahead = (from, to) => (((to - from) % ROUND) + ROUND) % ROUND;

class Crew {
  constructor(seas) {
    const g = (this.g = seas.g), C = seas.c; this.seas = seas; this.s = 0; this.rest = 0; this.restIn = 60 + Math.random() * 90; this.side = 1; this.thinkT = 0; this.want = 0; this.pace = 0; this.lostAt = -1e9;
    const b = (this.b = new Boat(g, LOOP[0][0], LOOP[0][1], 0)); b.patrol = this; b.manned = false; b.name = 'Patrol boat'; C.vehicles.push(b);
    this.group = C.squad(); this.group.crew = true;
    this.men = ['rifle', 'rifle'].map((role) => { const m = C.recruit(role); m.reserve = true; m.group = this.group; this.group.members.push(m); return m; });
  }
  get up() { return this.men.filter((m) => m.alive).length; }
  // Out on the loop with a full crew.
  launch(s) {
    const b = this.b, G = this.group, t = this.g.time; along((this.s = s), _p);
    b.dead = false; b.rider = null; b.holes = 0; b.pos.set(_p.x, b.level, _p.z); b.vel.set(0, 0, 0); b.yaw = _p.yaw; b.speed = b.gas = b.turn = b.steer = b.lift = b.liftV = b.pitch = b.roll = 0; b.mesh.root.visible = false; b.manned = true; b.pose(0.016);
    G.hot = false; G.searchUntil = G.waryUntil = -1; this.rest = 0; this.restAt = t + this.restIn;
    this.men.forEach((m, i) => { m.deploy(_p.x, _p.z, b.level + 0.2, _p.yaw, G, { type: 'tower', yaw: _p.yaw }); m.deck = this; m.berth = i; m.over = null; m.lookT = 0; m.gaze = 0; m.animState.psi = 0; m.model.root.visible = false; });
  }
  // The player is up again after being killed: they have lost interest in him.
  calm() { const G = this.group; G.hot = false; G.searchUntil = G.waryUntil = -1; for (const m of this.men) if (m.alive) m.stand(); }

  // ---------------- the boat ----------------
  clear(x, z, yaw) { const W = this.g.world; return Math.abs(x) < EDGE && Math.abs(z) < EDGE && floats(W, x, z, yaw) && this.g.mines.clear(x, z, 10) && !this.g.physics.blockedAt(x, z, this.b.level - 0.2, 2); }
  // The nearest thing to the way it would like to go that has water for it; the side it went round last time first.
  way(yaw) {
    const p = this.b.pos;
    for (const o of TURNS) { const a = yaw + o * this.side, fx = -Math.sin(a), fz = -Math.cos(a); if ([6, 14, 24].every((d) => this.clear(p.x + fx * d, p.z + fz * d, a))) { if (Math.abs(o) > 0.3) this.side *= Math.sign(o); return a; } }
    return null;
  }
  think(t) {
    const b = this.b, G = this.group, p = b.pos, fight = G.hot || this.men.some((m) => m.alive && m.state === 'combat'), d = Math.hypot(G.at.x - p.x, G.at.z - p.z), to = Math.atan2(-(G.at.x - p.x), -(G.at.z - p.z)), hunt = fight || (G.searchUntil > t && d < 280);
    this.fight = fight; this.off = false;
    if (hunt) { // up to where a rifle does its work, then slowly across in front of him; never right on top of him
      const near = fight ? 36 : 26, far = fight ? 62 : 40; this.rest = 0; this.off = true;
      const goal = d > far ? to : d < near ? to + Math.PI : to + this.side * (Math.PI / 2 - clamp((d - (near + far) / 2) / (far - near), -0.5, 0.5));
      const a = this.way(goal); this.want = a ?? to; this.pace = a === null ? 0 : d > far ? (fight ? 10 : 6) : d < near ? 7 : fight ? 2.6 : 3; return;
    }
    along(this.s, _q); if (Math.hypot(_q.x - p.x, _q.z - p.z) > 45) { let best = 1e9; for (let s = 0; s < ROUND; s += 12) { along(s, _q); const e = Math.hypot(_q.x - p.x, _q.z - p.z); if (e < best) { best = e; this.s = s; } } this.s += 25; } // back to the loop
    for (let n = 0; n < 30; n++) { along(this.s, _q); if (Math.hypot(_q.x - p.x, _q.z - p.z) > 17) break; this.s += 2; }
    const a = Math.atan2(-(_q.x - p.x), -(_q.z - p.z)); this.off = Math.hypot(_q.x - p.x, _q.z - p.z) > 30; this.want = this.off ? this.way(a) ?? a : a;
    if (t > this.restAt) { this.rest = t + 14 + Math.random() * 12; this.restAt = this.rest + 80 + Math.random() * 120; }
    this.pace = this.rest > t ? 0 : this.speed();
  }
  // evenly strung out: whoever has fallen back goes a little faster
  speed() { let gap = ROUND; for (const o of this.seas.crews) if (o !== this && o.b.manned) gap = Math.min(gap, ahead(this.s, o.s)); return CRUISE + clamp((gap - ROUND / BOATS) / 260, -1.2, 1.2); }
  sail(dt) {
    const b = this.b, t = this.g.time, helm = this.men.find((m) => m.alive && m.berth === 0);
    if ((this.thinkT -= dt) <= 0) { this.thinkT = 0.25; this.think(t); }
    let f = 0, s = 0, brake = false;
    if (helm && !(helm.flashT > 0)) {
      const e = angleWrap(this.want - b.yaw), v = b.speed, want = Math.abs(e) > 1 ? Math.min(this.pace, 4) : this.pace;
      if (want > 0) { s = clamp(e * 1.7, -1, 1); f = clamp(0.25 + (want - v) * 0.5, Math.abs(e) > 0.5 ? 0.25 : 0, 1); }
      brake = v > want + 3;
    }
    b.move(dt, f, s, false, brake);
  }
  update(dt) {
    const g = this.g, b = this.b, t = g.time, pl = g.player, cam = g.camera.position;
    if (!b.manned) { // lost: some time later, and out of his sight, another one takes its place
      if (g.world.ship && g.world.ship.down) return; // (they came off her, and there are no more where they came from)
    if (t - this.lostAt < FRESH || pl.ride === b || (!b.dead && Math.hypot(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z) < 300) || !pl.alive) return;
      const s = this.seas.gap(); if (s !== null) this.launch(s); return;
    }
    if (!this.up) { this.lost(); return; }
    const d = Math.hypot(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z), d2 = (b.pos.x - cam.x) ** 2 + (b.pos.z - cam.z) ** 2;
    if (d < NEAR || this.group.hot) this.sail(dt);
    else { const v = this.speed(); this.s += v * dt; along(this.s, _p); b.pos.x = _p.x; b.pos.z = _p.z; b.yaw = _p.yaw; b.speed = v; b.vel.set(-Math.sin(b.yaw) * v, 0, -Math.cos(b.yaw) * v); this.pace = v; }
    if (b.dead) return; // (onto a mine)
    const seen = (b.mesh.root.visible = d2 < Math.min(SIGHT, g.scene.fog.far) ** 2 && !(pl.under && d2 > 900)); if (seen) b.pose(dt);
    if (d2 < 900) b.fend();
    const o = pl.ride; if (o && o.boat && !o.dead) { const dx = o.pos.x - b.pos.x, dz = o.pos.z - b.pos.z, q = Math.hypot(dx, dz) || 0.01; if (q < 3.1) { const k = (3.1 - q) / 2 / q; o.pos.x += dx * k; o.pos.z += dz * k; b.pos.x -= dx * k; b.pos.z -= dz * k; const s = Math.exp(-3.7 * dt); o.vel.multiplyScalar(s); b.vel.multiplyScalar(s); } } // (hull against hull)
    const c = Math.cos(b.yaw), n = Math.sin(b.yaw);
    for (const m of this.men) if (m.alive) { // (all of them, every picture: they sit still in a boat that does not)
      const S = SEATS[m.berth], seat = b.mesh.cab.seats[m.berth]; if (seen) { seat.updateWorldMatrix(true, false); seat.getWorldPosition(m.pos); } else m.pos.set(b.pos.x + S.x * c + S.z * n, b.level + 0.2, b.pos.z - S.x * n + S.z * c); m.vel.copy(b.vel);
      if (m.model.root.visible) { if (seen) b.seatRider(m.model, m.animState, m.berth); else m.model.root.visible = false; }
    }
  }
  lost() { const b = this.b; b.manned = false; this.lostAt = this.g.time; this.rest = 0; }

  // ---------------- one of the men ----------------
  man(m, dt) {
    const g = this.g, b = this.b, G = this.group, t = g.time, s = m.animState, helm = m.berth === 0, S = SEATS[m.berth], cam = g.camera.position;
    if ((m.thinkT -= dt) <= 0) { m.thinkT = 0.2 + m.rng() * 0.1; if (!(m.flashT > 0)) m.perceive(); }
    if (m.supp) m.supp = Math.max(0, m.supp - dt * (t - m.suppAt < 1.5 ? 0.1 : 0.4));
    m.reactT -= dt; m.fireCd -= dt; m.pauseT -= dt; m.stateT += dt; if (m.duckT > 0) m.duckT -= dt; if (m.flashT > 0) m.flashT -= dt;
    if (m.reloadT > 0 && (m.reloadT -= dt) <= 0) m.weapon.mag = m.fullMag;
    if (m.shock && (m.shock.t -= dt) <= 0) { const { p, victim } = m.shock; m.shock = null; victim.found = true; if (m.state !== 'combat') m.engage(p, true); }
    m.crouch = false; m.flee = m.sky = m.script = null;
    if (!helm && !this.men.some((q) => q.alive && q.berth === 0) && !G.hot && t - this.shorn > 12 && (cam.distanceToSquared(m.pos) > 130 * 130 || m.unseen)) { m.berth = 0; s.psi = 0; } // on his own: he takes the tiller
    // what he looks at, and whether his gun is up
    const facing = b.yaw + S.yaw, still = Math.abs(b.speed) < 3.4, at = m.state === 'calm' ? G.at : m.point, roused = m.state !== 'calm' || G.searchUntil > t; let up = 0, want;
    if (m.state === 'combat') {
      const pl = g.player, dx = m.point.x - m.pos.x, dz = m.point.z - m.pos.z, d = Math.hypot(dx, dz) || 1; want = m.face = Math.atan2(-dx, -dz); up = helm && !still ? 0 : 1;
      if (!m.called && (m.callT -= dt) <= 0) { m.called = true; G.contact(m.point, m); }
      if (m.visible) { m.sawAt = t; if (up && !(m.flashT > 0)) m.shoot(dt, pl, d); }
      else { const ref = Math.max(m.sawAt ?? -99, t - m.stateT, m.attackedAt ?? -99); if (t - ref > 5) { m.shout(['Lost him!', 'Where did he go?', 'Watch the water!']); m.startSearch(m.point); } else if (up && t - ref < 3.5 && m.stateT > 2 && d < 90) m.suppressFire(dt, d); }
    } else if (roused) { want = Math.atan2(-(at.x - m.pos.x), -(at.z - m.pos.z)) + 0.45 * Math.sin(t * 0.8 + m.seed); up = helm && !still ? 0 : 0.6; if (m.stateT > (m.state === 'suspect' ? 9 : 36) && !(G.searchUntil > t)) m.stand(); }
    else { // an eye on the shore, on the water ahead, now and then behind; the island is always on the same hand
      if (t > m.lookT) { m.lookT = t + 2.5 + Math.random() * 4; const shore = Math.atan2(-(90 - b.pos.x), -(-45 - b.pos.z)) - b.yaw, r = Math.random(); m.gaze = helm && !still ? (Math.random() - 0.5) * 0.9 : r < 0.55 ? shore + (Math.random() - 0.5) * 1.1 : r < 0.85 ? (Math.random() - 0.5) * 1.2 : shore + Math.PI; }
      want = b.yaw + m.gaze;
    }
    m.yaw += clamp(angleWrap(want - m.yaw), -dt * (roused ? 5 : 1.8), dt * (roused ? 5 : 1.8));
    // He comes round on his seat, boots inboard, as far as looking astern; only for the rest does he twist (player.js atHelm)
    const a = angleWrap(m.yaw - facing) * S.k, was = (s.psi || 0) * S.k, miss = (q) => Math.abs(q - clamp(q, 0, Math.PI)) + 0.1 * Math.abs(clamp(q, 0, Math.PI) - was), way = miss(a) <= miss(a + Math.PI * 2) ? a : a + Math.PI * 2;
    const psi = damp(was, clamp(way, 0, Math.PI) * clamp(up * 2, 0, 1), 7, dt); s.psi = psi * S.k; m.look = angleWrap(a - psi) * S.k;
    m.eye(_v); const pitch = roused ? Math.atan2(at.y + 1.1 - _v.y, Math.max(3, Math.hypot(at.x - _v.x, at.z - _v.z))) : 0; m.pitch = damp(m.pitch, pitch, 8, dt);
    Object.assign(s, { riding: true, seat: helm ? 'helm' : 'crew', weapon: 'rifle', equip: 1, ready: m.reloadT > 0 ? 1 : up, low: !up, sprint: false, reloading: m.reloadT > 0, flashed: 0, held: 0, pick: 0 });
    const vis = (m.model.root.visible = b.mesh.root.visible); m.updateModel(dt); if (vis) b.seatRider(m.model, s, m.berth);
    if (up) m.torch(); else if (m.lamp) m.lamp.visible = false; // (dark until they are looking for somebody)
  }
  // Hit: over the side, face down in the water for a while, and then the sea has him.
  fallen(m, dt) {
    const g = this.g, b = this.b, s = m.animState, S = SEATS[m.berth], L = b.level;
    if (!m.over) {
      const c = Math.cos(b.yaw), n = Math.sin(b.yaw); m.over = { t: 0, wet: false, v: new THREE.Vector3(b.vel.x * 0.7 + S.x * c * 3.4, 1.1, b.vel.z * 0.7 - S.x * n * 3.4) };
      m.found = true; this.shorn = g.time; s.riding = false; s.seat = null; s.psi = 0; m.look = 0; m.fallPlan = s.fallPlan = null; if (m.lamp) m.lamp.visible = false; if (!this.up) this.lost();
    }
    const o = m.over, p = m.pos, cam = g.camera.position; o.t += dt;
    if (!o.wet) { o.v.y -= 9.8 * dt; p.addScaledVector(o.v, dt); if (p.y < L - 0.3) { o.wet = true; o.v.multiplyScalar(0.3); o.v.y = 0; if (cam.distanceToSquared(p) < 200 * 200) { g.audio.splash(p, 1); g.effects.impact(_v.copy(p).setY(L), null, 'water'); } } }
    else {
      const drag = Math.exp(-1.1 * dt), away = _v.set(p.x - b.pos.x, 0, p.z - b.pos.z), q = away.length() || 1; o.v.x *= drag; o.v.z *= drag; p.x += o.v.x * dt; p.z += o.v.z * dt; if (q < 2.4 && !b.dead) p.addScaledVector(away, dt * 1.2 / q);
      o.down = (o.down || 0) + (o.t > 28 ? dt * 0.22 : 0); p.y = L - 0.3 + swell(p.x, p.z, g.time) - o.down;
    }
    m.vel.set(0, 0, 0); if (o.down > 5) { m.mode = 'off'; m.model.root.visible = false; return; }
    m.model.root.visible = cam.distanceToSquared(p) < 220 * 220; m.updateModel(dt);
  }
}

export class SeaPatrols {
  constructor(game, campaign) {
    this.g = game; this.c = campaign; this.crews = []; this.out = false; this.wake = new Wake(game.scene, game.world);
    for (let i = 0; i < BOATS; i++) this.crews.push(new Crew(this));
  }
  // Where the loop is emptiest, out of the player's sight; null if there is no such place just now.
  gap() {
    const pl = this.g.player.pos; let best = null, far = 250;
    for (let s = 0; s < ROUND; s += 60) { along(s, _p); if (Math.hypot(_p.x - pl.x, _p.z - pl.z) < SIGHT + 40) continue; let d = 1e9; for (const u of this.crews) if (u.b.manned) d = Math.min(d, ahead(s, u.s), ahead(u.s, s)); if (d > far) { far = d; best = s; } }
    return best;
  }
  // The first time: evenly all the way round, shifted so that none is in front of him as he arrives.
  start() {
    const pl = this.g.player.pos, step = ROUND / BOATS; let best = 0, far = -1; this.out = true;
    for (let o = 0; o < step; o += step / 12) { let d = 1e9; for (let i = 0; i < BOATS; i++) { along(o + i * step, _p); d = Math.min(d, Math.hypot(_p.x - pl.x, _p.z - pl.z)); } if (d > far) { far = d; best = o; } }
    this.crews.forEach((u, i) => u.launch(best + i * step));
  }
  reset() { for (const u of this.crews) if (u.b.manned) u.calm(); }
  update(dt) {
    if (!this.out) this.start(); if (!(dt > 0)) return;
    const g = this.g, pl = g.player.pos; let near = null, nd = SIGHT;
    for (const u of this.crews) { u.update(dt); const b = u.b; if (b.manned && !b.dead) { const d = Math.hypot(b.pos.x - pl.x, b.pos.z - pl.z); if (d < nd) { nd = d; near = b; } } }
    // the engine of the nearest, and the foam behind it
    g.audio.patrolBoat(near && nd < 300 ? near.pos : null, near ? Math.min(1, Math.abs(near.speed) / 15) : 0);
    const seen = near && near.mesh.root.visible ? near : null, v = seen ? Math.abs(seen.speed) : 0, k = clamp((v - 1.2) / 5.8, 0, 1); this.wake.update(dt, g, seen, k * k * (3 - 2 * k) * 0.9); if (seen && nd < 160) seen.throwSpray(dt, this.wake);
  }
}
