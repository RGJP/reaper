// Hold up! From behind a man who has no idea: the pistol is out and on him at once, his rifle goes down and his hands go up. Then the
// operator steps in, takes one wrist after the other down behind his back, pulls a zip tie tight round the two of them, and with a foot
// behind the knee puts him on his face. He is left there, tied, and collected a minute later (soldier.js updateBody).
// Broken off halfway (shot at, or by firing or aiming), a man who has already let go of his rifle gets down by himself, hands behind his head.
import * as THREE from 'three';
import { buzz } from './haptics.js';
import { gridOf } from './airsupport.js';

// Once he is down and tied, Reaper 1 calls it in: BANDIT 3 are the men who come for prisoners. (grid: where he lies, as on the map)
// (each short enough to stay on one line on a phone)
const CALLS = [
  (grid) => `Bandit 3, Reaper 1. One prisoner ready for transfer, grid ${grid}. Over.`,
  (grid) => `Bandit 3, Reaper 1. One detainee, hands tied, unhurt, grid ${grid}. Over.`,
  (grid) => `Bandit 3, Reaper 1. One captured, ready for pickup, grid ${grid}. Over.`,
  (grid) => `Bandit 3, Reaper 1. Prisoner secured, grid ${grid}. He's all yours. Over.`,
  (grid) => `Bandit 3, Reaper 1. One for transfer, face down, grid ${grid}. Over.`,
];
const BACKS = ['Reaper 1, Bandit 3. Good copy, one prisoner. We\'re on our way. Out.', 'Bandit 3 copies. We\'ll collect him. Out.', 'Reaper 1, Bandit 3. Copy the grid. Leave him there, we have him. Out.'];
const last = new Map(), pick = (L) => { let i = Math.floor(Math.random() * L.length); if (i === last.get(L)) i = (i + 1) % L.length; last.set(L, i); return L[i]; }; // (never the same one twice running)

// seconds from the button: the rifle let go, hands up, the first step in, right behind him, pistol away; the right wrist taken and down
// behind him, the left one; the tie round both, tight; the foot behind his knee; hands off him; done
const T = { drop: 0.4, up: 0.95, step: 1.35, away: 1.75, close: 2.05, r0: 2.0, r1: 2.75, l0: 2.75, l1: 3.45, tie: 3.5, tied: 4.4, push: 4.55, off: 5.45, end: 6.15 };
const GAP = 0.6;          // from him, tying his hands
const BACK = 1.6;         // no nearer than this with the pistol on him, if there is room
export const HELD = 60;   // seconds he lies there before he is collected
const lim = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (a, b, x) => { const k = lim((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _a = V(), _b = V(), _c = V(), _p = V(), _n = V(), _q = Q(), _eu = new THREE.Euler(), _ez = new THREE.Euler(0, 0, 0, 'ZYX');

export class Arrest {
  constructor(pl, b) {
    const g = pl.game, dx = b.pos.x - pl.pos.x, dz = b.pos.z - pl.pos.z;
    this.arrest = true; this.pl = pl; this.b = b; this.g = g; this.t = 0; this.t0 = g.time; this.out = false; this.gunOut = true;
    this.yaw = Math.atan2(-dx, -dz); this.d0 = Math.hypot(dx, dz) || 1; this.at = b.pos.clone(); this.look = (b.rng ? b.rng() : 0.5) < 0.5 ? -1 : 1;
    this.d1 = this.d0; for (let d = BACK; d > this.d0; d -= 0.15) if (this.room(this.yaw, -d)) { this.d1 = d; break; } // (a step back, too close to hold a pistol on him)
    this.way = this.wayDown(); this.step = 0; this.camYaw = this.way + (pl.side || 1) * 1.0; this.camY = 1.2;
    if (b.script) b.script.abort(); b.sky = null; b.crouch = false; b.vel.set(0, 0, 0); b.grab = this;
    this.given = b.yields; this.man = b.animState.arrest = { man: true, up: this.given ? 1 : 0, back: [0, 0], tie: 0, tug: 0 };
    this.op = { hands: [V(), V()], k: [0, 0], kick: 0, bend: 0, near: 0 };
  }
  // is there floor to stand or lie on, and nothing in the way, `d` ahead of him that way?
  room(yaw, d, r = 0.24) {
    const P = this.g.physics, W = this.g.world, x = this.at.x - Math.sin(yaw) * d, z = this.at.z - Math.cos(yaw) * d, y = P.groundAt(x, z, this.at.y + 0.6, 0.12);
    return Math.abs(y - this.at.y) < 0.42 && !P.blockedAt(x, z, y, r) && !(W.inWater(x, z, y) && W.waterLevel(x, z, y) - y > 0.35);
  }
  // which way he can be put down: straight ahead if there is room for all of him, else the nearest way that has it
  wayDown() {
    for (const o of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5, Math.PI]) { const y = this.yaw + o; if (this.room(y, 0.5) && this.room(y, 0.95) && this.room(y, 1.45) && this.room(y, -GAP) && this.room(y, -0.8)) return y; }
    return this.yaw;
  }
  // The end of it before its time. giveUp: he goes down by himself; else he was never held (the operator is dead, or gone)
  stop(giveUp) {
    const b = this.b; if (this.pl.finisher === this) this.pl.finisher = null; this.pl.animState.arrest = null;
    if (this.out || !b.alive || b.grab !== this) { if (b.grab === this) b.grab = null; return; }
    if (giveUp || this.t >= T.tied) { this.down(); return; }
    b.grab = null; if (b.yields) { b.animState.arrest = { man: true, up: 1, back: [0, 0], tie: 0, tug: 0 }; return; } /* (his hands up again, not tied behind him by nobody) */ b.animState.arrest = null; b.animState.disarmed = false; if (b.mode === 'ground') b.engage(this.pl.pos);
  }
  // From here on he is out of it: lying there, tied or not, for as long as it takes to collect him
  down() {
    const b = this.b, pl = this.pl, k = pl.knifeT; this.out = true; b.prisoner = true; b.corpseTime = HELD; b.vel.set(0, 0, 0);
    b.animState.down = { tied: this.t >= T.tied, look: this.look, tie: this.man.tie }; b.animState.arrest = null; b.animState.disarmed = true;
    pl.knifeT = 0.45; b.takeDamage(9999, pl, false, null, 'ko'); pl.knifeT = k; b.grab = null; // (as quiet as the knife: Campaign.onKill)
    if (b.alive) { b.prisoner = false; b.animState.down = null; b.animState.disarmed = false; }
  }
  // he is lying there, tied: tell the men who collect him where
  call() { const R = this.g.air, p = this.b.pos; R.free = Math.max(R.free, this.g.campaign.radio.until || 0); // (whoever is talking finishes first)
    R.talk('REAPER 1', pick(CALLS)(gridOf(p.x, p.z)), 4.2); R.talk('BANDIT 3', pick(BACKS), 2.8); }
  // how far the camera has gone round to watch from the side
  view() { return ease(T.up - 0.3, T.close, this.t) * (1 - ease(T.end - 0.5, T.end, this.t)); }
  update(dt, input) {
    const { pl, b, g, man, op } = this, was = this.t, A = g.audio; this.t += dt; const t = this.t, hit = (x) => was < x && t >= x;
    if (!this.out && (!b.alive || b.grab !== this)) { this.stop(false); return; } // (shot by somebody else)
    if (t >= T.drop + 0.1 && t < T.push && ((pl.hurtAt ?? -9) > this.t0 || input && (input.mPressed.l || input.mouse.r))) { // fired on, or wanting his gun: he keeps the pistol
      const i = pl.pistolAt; if (i > 0) { pl.select(i); pl.fireCd = 0.12; } A.cloth(); this.stop(true); return;
    }
    if (t >= T.end) { this.stop(true); return; }
    // ---- the operator: where he is, and his pistol ----
    const turn = ease(T.up, T.close, t), yaw = this.yaw + wrap(this.way - this.yaw) * turn, r = lerp(lerp(this.d0, this.d1, ease(0.05, 0.55, t)), GAP, ease(T.step, T.close, t)) + 0.1 * ease(T.push, T.push + 0.5, t) + 0.22 * ease(T.off, T.end, t);
    const x = this.at.x + Math.sin(yaw) * r, z = this.at.z + Math.cos(yaw) * r, h = Math.max(dt, 1e-3), sp = Math.hypot(x - pl.pos.x, z - pl.pos.z) / h;
    if (sp < 12) pl.vel.set((x - pl.pos.x) / h, 0, (z - pl.pos.z) / h); else pl.vel.set(0, 0, 0); // (only for his feet to go by)
    if (t > T.push && t < T.off) pl.vel.set(0, 0, 0);
    pl.pos.set(x, g.physics.groundAt(x, z, Math.max(pl.pos.y, this.at.y) + 0.6, 0.25), z); pl.onGround = true;
    if ((this.step += sp * dt) > 0.7) { this.step = 0; A.step(null); }
    pl.bodyYaw += wrap(yaw - pl.bodyYaw) * (1 - Math.exp(-22 * dt)); pl.model.body.rotation.z = pl.bank = 0; pl.height = 1.8;
    this.gunOut = t < T.away; const aim = t < T.step + 0.1; pl.ready = aim ? 1 : Math.max(0, pl.ready - dt * 6); this.aimAt = Math.atan2(this.at.y + 1.28 - (pl.pos.y + 1.42), r);
    if (hit(T.away)) { A.cloth(); A.gear(); }
    // ---- the man ----
    b.vel.set(0, 0, 0);
    if (!this.out) {
      if (t > 0.6) b.yaw += wrap(this.way - b.yaw) * (1 - Math.exp(-5 * dt)); b.bodyYaw = undefined;
      b.look = 0.5 * this.look * ease(0.12, 0.32, t) * (1 - ease(0.55, 1, t)) + 0.35 * this.look * ease(1.5, 2, t) * (1 - ease(2.4, 2.9, t)); b.pitch += (-0.05 - b.pitch) * (1 - Math.exp(-8 * dt)); // (half a look round, and he thinks better of it)
      if (hit(0.16) && !this.given) { if (A.hush && b.callsign) A.hush(b.callsign); g.hud.enemy(['Okay, okay! Don\'t shoot!', 'Don\'t shoot! I\'m putting it down!', 'All right! All right! Easy!'][Math.floor(Math.random() * 3)], 2.2, 2); }
      if (t >= T.drop) b.animState.disarmed = true;
      man.flinch = this.given ? 0 : ease(0.08, 0.2, t) * (1 - ease(0.35, 0.8, t)); man.up = this.given ? 1 : ease(T.drop - 0.04, T.up, t);
      man.back[1] = ease(T.r0 + 0.2, T.r1, t); man.back[0] = ease(T.l0 + 0.2, T.l1, t); man.tie = ease(T.tie, T.tie + 0.62, t); man.tug = Math.sin(lim((t - T.tied + 0.16) / 0.3, 0, 1) * Math.PI);
      const F = b.model.gunFall; if (F && F.down && !this.fell) { this.fell = true; A.clatter(F.p); }
      if (hit(T.r0 + 0.2) || hit(T.l0 + 0.2)) { A.cloth(); buzz(18); }
      if (hit(T.tie + 0.02)) A.zip(); if (hit(T.tie + 0.6)) buzz(30, { pri: 1 });
      if (hit(T.push - 0.12)) A.swing();
      if (t >= T.push) { this.down(); A.cloth(); buzz(45, { pri: 1 }); }
    }
    if (this.out) { if (hit(T.push + 0.42)) A.land(); if (hit(T.push + 0.95)) { A.land(); A.cloth(); } if (hit(T.off + 0.35)) this.call(); }
    b.model.root.visible = true; b.onGround = true; b.updateModel(dt);
    // ---- where the operator's hands are wanted: on his wrists, on the end of the tie, between his shoulders ----
    b.model.root.updateMatrixWorld(true); op.t = t; op.near = ease(T.away, T.close + 0.1, t) * (1 - ease(T.off + 0.1, T.end - 0.15, t)); op.kick = t < T.push - 0.2 || t > T.push + 0.6 ? 0 : t < T.push ? ease(T.push - 0.2, T.push, t) : 1 - ease(T.push + 0.08, T.push + 0.4, t); op.bend = ease(T.push, T.push + 0.5, t) * (1 - ease(T.off - 0.05, T.end - 0.05, t)); op.stoop = ease(T.tie - 0.1, T.tie + 0.15, t) * (1 - ease(T.tied, T.push, t));
    const B = b.model, wrist = (i, v) => B.ha[i].getWorldPosition(v).lerp(B.el[i].getWorldPosition(_c), 0.16), back = (i, v) => B.torso.localToWorld(v.set(i ? 0.13 : -0.13, 0.36, 0.2));
    // left: rests on his shoulder, then the left wrist, then both held together, then his back
    B.torso.localToWorld(op.hands[0].set(-0.2, 0.5, 0.12)); op.hands[0].lerp(wrist(0, _a), ease(T.l0 - 0.08, T.l0 + 0.18, t)).lerp(back(0, _b), ease(T.tied, T.push - 0.04, t));
    op.k[0] = ease(T.close - 0.1, T.close + 0.15, t) * (1 - ease(T.off - 0.12, T.off + 0.12, t));
    // right: his wrist; the tail of the tie, drawn out; his back
    wrist(1, op.hands[1]); const pull = 0.8 * ease(T.tie + 0.08, T.tie + 0.58, t) + 0.2 * ease(T.tied - 0.25, T.tied - 0.05, t); // (in time with the sound of it)
    B.torso.localToWorld(_a.set(0.05 + 0.05 * pull, -0.03 + 0.12 * pull, 0.28 + 0.16 * pull)); op.hands[1].lerp(_a, ease(T.l1 - 0.12, T.tie + 0.08, t)).lerp(back(1, _b), ease(T.tied, T.push - 0.04, t));
    op.k[1] = ease(T.r0 - 0.05, T.r0 + 0.2, t) * (1 - ease(T.off - 0.12, T.off + 0.12, t));
  }
}

// ---------------- how the two of them stand ----------------
// The operator, from the moment his pistol is away (S: Arrest.op). Null: he is standing or walking as anybody does.
export function trunk(m, S, breath) {
  if (S.man) { const b0 = S.back[0], b1 = S.back[1], w0 = Math.sin(b0 * Math.PI), w1 = Math.sin(b1 * Math.PI), f = S.flinch || 0, all = (b0 + b1) / 2; // the man: straightens with a start; his chest goes with each arm as it is taken
    return { full: 1, y: 0.955 - 0.012 * f, z: 0.03 * all, rx: 0.02 + 0.03 * all, ry: 0, tx: 0.05 * f - 0.03 - 0.1 * all + 0.05 * (w0 + w1) - 0.05 * S.tug + breath * 0.014, ty: -0.2 * w1 + 0.2 * w0, tz: -0.05 * w1 + 0.05 * w0, hx: -0.06 - 0.12 * all + 0.12 * f, hz: 0 }; }
  const n = S.near; if (n <= 0) return null; const b = S.bend, s = S.stoop || 0, k = S.kick;
  return { full: n, y: 0.93 - 0.07 * s - 0.2 * b, z: 0.02 + 0.1 * b, rx: -0.04 - 0.05 * s - 0.3 * b, ry: 0.1 * k, tx: -0.1 - 0.2 * s - 0.55 * b + breath * 0.01, ty: -0.1 * k, tz: 0.04 * k, hx: -0.22 - 0.1 * s + 0.35 * b, hz: 0 };
}
const UP = (o, v) => v.set(o * 0.36, 0.7, -0.14), OUT = (o, v) => v.set(o * 0.52, 0.3, 0.12), BEHIND = (o, v) => v.set(o * 0.052, -0.065, 0.215);
// k: how far his arms are along, all of the way at once or eased into
export function hands(m, S, k, body) {
  if (S.man) { for (const i of [0, 1]) manArm(m, i, S.back[i], k, S.up); tie(m, S.tie); return; }
  body.updateWorldMatrix(true, false);
  for (const i of [0, 1]) { const o = i ? 1 : -1, w = S.k[i]; // the point his fist is on, his wrist short of it by the length of it
    m.toTorso(body.worldToLocal(_p.copy(S.hands[i]))); _n.copy(_p).sub(m.shAt[i]); const l = _n.length() || 1; _p.addScaledVector(_n, -Math.min(0.1, l * 0.3) / l);
    if (S.t < 2.05 && i) _n.set(0.27, -0.06, 0.03); else _n.set(o * 0.2, 0.2, -0.3); // (from the holster; or at the ready)
    _n.lerp(_p, w); m.arm(i, _n, o, -0.75, 0.35, k); m.hand(i, null, k); }
}
function manArm(m, i, back, k, up) {
  const o = i ? 1 : -1, c = 1 - back; // up beside his head; round and down; behind his back
  UP(o, _a).multiplyScalar(c * c).addScaledVector(OUT(o, _b), 2 * c * back).addScaledVector(BEHIND(o, _c), back * back);
  if (back <= 0 && up < 1) { _b.set(o * 0.3, 0.16, -0.36); _a.lerp(_b, 1 - up); } // (from where the rifle was)
  m.arm(i, _a, o * lerp(1, 0.6, back), lerp(-0.62, -0.1, back), lerp(0.12, 1, back), k); m.hand(i, null, k);
  m.openPalm(i, _n.set(-o * Math.sin(back * Math.PI) * 1.2, 0.15 * back, -Math.cos(back * Math.PI)), lerp(0.55, 0.15, back) * (up < 1 ? up : 1), k);
}

// The tie: a band round both wrists, drawn in, with its tail
let loop = null, tail = null, plastic = null;
function tie(m, k) {
  if (k <= 0.02) { if (m.zip) m.zip.visible = false; return; }
  if (!m.zip) {
    if (!loop) { const pts = []; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pts.push(new THREE.Vector3(Math.sign(c) * Math.abs(c) ** 0.7 * 0.102, 0, Math.sign(s) * Math.abs(s) ** 0.8 * 0.05)); }
      loop = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 40, 0.0055, 5, true).scale(1, 1.5, 1); tail = new THREE.BoxGeometry(0.007, 0.003, 0.13).translate(0, 0, 0.065); plastic = new THREE.MeshLambertMaterial({ color: '#b5ab8e' }); }
    m.zip = new THREE.Group(); m.zip.add(new THREE.Mesh(loop, plastic), new THREE.Mesh(tail, plastic)); m.zip.children[1].position.set(0.02, 0, 0.046); m.zip.children[1].rotation.set(-0.5, 0.35, 0); for (const q of m.zip.children) q.castShadow = true; m.torso.add(m.zip);
  }
  m.zip.visible = true; m.zip.position.set(0, -0.045, 0.213); m.zip.rotation.set(0.12, 0, 0); m.zip.children[0].scale.set(lerp(1.3, 1, k), 1, lerp(1.45, 1, k)); m.zip.children[1].scale.z = lerp(0.35, 1, k);
}
export function putAway(m) { if (m.zip) { m.zip.removeFromParent(); m.zip = null; } }

// His feet. (the operator's go wide of the legs of the man he puts down; the right one goes in behind his knee)
export function legs(m, S) {
  if (S.man) { m.plant(0, -0.15, m.gy[0], -0.16, 0); m.plant(1, 0.15, m.gy[1], -0.04, 0); return; }
  const w = S.bend > 0 || S.kick > 0 ? Math.max(S.bend, 0.5) : 0, k = S.kick; m.plant(0, -0.16 - 0.1 * w, m.gy[0], -0.2, 0); m.plant(1, lerp(0.16 + 0.1 * w, 0.13, k), m.gy[1] + 0.3 * k, lerp(0.08, -0.36, k), -0.35 - 0.3 * k);
}

// ---------------- on his face ----------------
// From his feet to his knees, and over on to his chest, let down by the scruff; then he lies there. The knees stay where they came down.
export function fallen(m, dt, s) {
  const D = s.down, t = s.deadT || 0, SC = 0.92, g = (x, z) => (s.ground ? s.ground(x * SC, z * SC) / SC : 0), k = 1 - Math.exp(-(t < 0.12 ? 18 : 40) * dt);
  m.clock += dt; m.fall = m.fall || { down: true, landed: true };
  const kn = ease(0, 0.42, t), u = lim((t - 0.32) / 0.66, 0, 1), f = u * u * (1.6 - 0.6 * u), a = f * Math.PI / 2, set = ease(0.6, 1.3, t), live = ease(1.4, 2.2, t);
  const gK = (g(0, 0.1) + g(0, 0.4)) / 2, gF = (g(0, -0.2) + g(0, -0.95)) / 2, pitch = Math.atan2(g(0, 0.05) - g(0, -0.95), 1), bump = u >= 1 ? Math.sin(lim((t - 0.98) / 0.16, 0, 1) * Math.PI) * 0.018 : 0, br = Math.sin(m.clock * 1.9);
  const L = (o, p, v) => { o[p] += (v - o[p]) * k; }, H = m.hips, R = H.rotation, W = m.torso.rotation, wr = Math.sin(m.clock * 0.9) * Math.max(0, Math.sin(m.clock * 0.31)) * live; // (he works at it now and then)
  L(H.position, 'x', 0.02 * wr); L(H.position, 'y', lerp(lerp(0.955, 0.1 + 0.42 * Math.cos(a) + 0.07 * f, kn), 0.18, f) + lerp(gK, gF, f) + bump); L(H.position, 'z', lerp(0, 0.02, kn) - 0.44 * Math.sin(a));
  L(R, 'x', -0.1 * kn * (1 - f) - (Math.PI / 2 + pitch) * f); L(R, 'y', 0.06 * wr); L(R, 'z', 0);
  L(W, 'x', -0.3 * kn * (1 - f) + 0.07 * f + 0.012 * br * live); L(W, 'y', 0.07 * wr); L(W, 'z', 0.03 * D.look * f);
  // face turned to one side, the cheek on the ground
  L(m.head.rotation, 'x', lerp(-0.1 + 0.4 * Math.sin(a), -0.06, set)); L(m.head.rotation, 'y', D.look * 1.12 * ease(0.55, 1, t) + 0.05 * wr); L(m.head.rotation, 'z', -0.12 * D.look * f);
  if (D.tied) { for (const i of [0, 1]) manArm(m, i, 1, 1, 1); tie(m, 1); }
  else for (const i of [0, 1]) { const o = i ? 1 : -1, q = ease(0.05, 0.6, t); m.arm(i, UP(o, _a).lerp(_b.set(o * 0.085, 0.6, 0.15), q), o, lerp(-0.62, 0.25, q), lerp(0.12, -0.25, q), k); m.hand(i, null, k); m.openPalm(i, _n.set(-o * 0.5 * q, 0, -1), 0.8, k); } // hands behind his head
  for (const i of [0, 1]) {
    const o = i ? 1 : -1, leg = m.legs[i], sl = i ? 1 : ease(0, 0.12, t); m.plant(i, o * 0.14, lerp(m.gy[i], 0.03 + g(o * 0.14, 0.42), kn), lerp(i ? -0.04 : -0.16, 0.44, kn * (0.6 + 0.4 * sl)), -1.3 * kn);
    if (f > 0) { _q.setFromEuler(_ez.set(0.03 - 0.03 * wr * o, -o * 0.25 * set, o * lerp(0.1, 0.17, set))); leg.q.slerp(_q, f); leg.knee = lerp(leg.knee, -0.07 - 0.1 * Math.max(0, wr * o), f); leg.ankle = lerp(leg.ankle, -0.95, f); }
    const kl = 1 - Math.exp(-26 * dt); m.hp[i].quaternion.slerp(leg.q, kl); m.kn[i].rotation.x += (leg.knee - m.kn[i].rotation.x) * kl; m.an[i].rotation.x += (leg.ankle - m.an[i].rotation.x) * kl;
  }
  m.groundLegs(s);
}
