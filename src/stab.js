// The knife, when there is no holding him up (arrest.js): in close and a hand on him, and three quick ones. Low under the plate, then twice
// over the top into the side of the neck. The third stays in while he buckles; it is torn out, and he goes down. From the front the free hand
// has him by the vest; from behind it is over his mouth. (after the takedown the user sent, 2027-01-02)
import * as THREE from 'three';
import { handInfo } from './sculpted.js';
import { buzz } from './haptics.js';

// seconds from the button: a hand on him; the three times it goes in, and comes out again; the end of it
export const T = { grab: 0.17, hit: [0.3, 0.62, 0.94], out: [0.37, 0.7, 1.24], dead: 1.27, end: 1.8 };
const GAP = 0.6; // from him
const IN = 0.135;  // from the middle of the handle to the middle of him, when it is in
const lim = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (a, b, x) => { const k = lim((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const jolt = (t, at) => (t < at ? 0 : Math.min(1, (t - at) / 0.05) * Math.exp(-Math.max(0, t - at - 0.05) * 6)); // what a blow does to a body: at once, and dying away
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _n = V(), _w = V(), _q = Q(), _r = Q(), _sh = Q(), _el = Q(), _hn = Q(), _sp = V(), _m = new THREE.Matrix4();

// What the knife arm does. at: where the handle is, in metres from the operator (right, up, back), or what it goes into; aim: the way the blade
// points (right, up, back); tw: how far his chest is turned (left is more), ln: how far he leans in
const KEYS = [
  { t: 0, at: [0.26, 1.0, -0.12], aim: [0, 0.1, -1], tw: 0, ln: 0 },
  { t: 0.17, at: [0.34, 1.0, 0.0], aim: [-0.1, 0.25, -1], tw: -0.38, ln: -0.14 },
  { t: T.hit[0], into: 0, tw: 0.24, ln: -0.3, fast: true }, { t: T.out[0], into: 0, tw: 0.26, ln: -0.3 },
  { t: 0.52, at: [0.38, 1.62, -0.1], aim: [-0.55, -0.05, -0.85], tw: -0.42, ln: -0.06 },
  { t: T.hit[1], into: 1, tw: 0.3, ln: -0.22, fast: true }, { t: T.out[1], into: 1, tw: 0.32, ln: -0.23 },
  { t: 0.84, at: [0.42, 1.68, -0.06], aim: [-0.6, -0.1, -0.8], tw: -0.5, ln: -0.04 },
  { t: T.hit[2], into: 2, tw: 0.36, ln: -0.26, fast: true }, { t: T.out[2], into: 2, tw: 0.22, ln: -0.2 },
  { t: 1.38, at: [0.56, 1.6, -0.36], aim: [0.15, 0.75, -0.65], tw: -0.4, ln: -0.06 },
  { t: T.end, at: [0.3, 1.02, -0.2], aim: [-0.1, -0.2, -1], tw: 0, ln: -0.04 },
];
// the way the blade goes in, from the front and from behind (right, up, ahead negative)
const WAY = [[[-0.15, 0.4, -0.9], [-0.3, 0.3, -0.9]], [[-0.85, -0.12, -0.5], [-0.85, -0.12, -0.5]], [[-0.8, 0.08, -0.6], [-0.85, 0.05, -0.5]]].map((w) => w.map((v) => new THREE.Vector3(...v).normalize()));

export class Stab {
  constructor(pl, b) {
    this.knife = true; this.pl = pl; this.b = b; this.g = pl.game; this.t = 0; this.hits = 0; this.out = false; this.done = false;
    this.yaw = Math.atan2(-(b.pos.x - pl.pos.x), -(b.pos.z - pl.pos.z)); this.behind = Math.cos(this.yaw - b.yaw) > -0.3; // unless they are face to face, he is turned away and taken from behind
    this.from = pl.pos.clone(); this.op = { t: 0, tw: 0, ln: 0, behind: this.behind, full: 0, hilt: V(), blade: V(), left: V(), face: V(), leftK: 0, wet: 0 };
    if (b.script) b.script.abort(); b.sky = null; b.crouch = false; b.vel.set(0, 0, 0); b.grab = this; b.animState.held = 0; this.man = b.animState.stuck = { t: 0, behind: this.behind };
    if (this.g.audio.hush && b.callsign) this.g.audio.hush(b.callsign);
  }
  // Broken off: the operator is dead, or gone. A man who has had the knife in him does not get over it
  stop() {
    const b = this.b; if (this.pl.finisher === this) this.pl.finisher = null; if (this.out) return;
    if (b.grab === this) b.grab = null; if (!b.alive) { this.out = true; b.animState.stuck = null; return; }
    if (this.hits) { this.kill(); return; }
    this.out = true; b.animState.stuck = null; b.animState.disarmed = false; if (b.mode === 'ground') b.engage(this.pl.pos);
  }
  kill() {
    const b = this.b, pl = this.pl, k = pl.knifeT; this.out = true; b.animState.faceDown = this.behind; b.animState.stuck = null; b.animState.disarmed = true;
    pl.knifeT = 0.45; b.takeDamage(999, pl, false, null, 'knife'); pl.knifeT = k; b.grab = null; this.g.hud.hitmarker(false, true); // (silent: Campaign.onKill)
  }
  // how far the camera has gone round to see it
  view() { return ease(0, 0.24, this.t) * (1 - ease(T.end - 0.45, T.end, this.t)); }
  // a place in him, in the world: the belly under the plate (or the small of his back), the side of the neck
  spot(i, v) { const B = this.b.model; if (!i) return B.hips.localToWorld(v.set(this.behind ? 0.07 : -0.05, 0.13, this.behind ? 0.02 : -0.03)); return B.head.getWorldPosition(v).addScaledVector(_e.set(0, 1, 0), 0.0); }
  pose(K, at, aim) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), turn = (v) => v.set(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
    if (K.into === undefined) { turn(at.set(...K.at)).add(this.pl.pos); turn(aim.set(...K.aim)).normalize(); return; }
    turn(aim.copy(WAY[K.into][this.behind ? 1 : 0])); this.spot(K.into, at).addScaledVector(aim, -IN);
  }
  update(dt) {
    const { pl, b, g, op } = this, was = this.t, A = g.audio; this.t += dt; const t = this.t, hit = (x) => was < x && t >= x, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    if (!this.out && (!b.alive || b.grab !== this)) { this.stop(); return; } // (shot by somebody else)
    // ---- the operator steps in, and half a step after him as he goes back ----
    pl.vel.set(0, 0, 0); pl.height = 1.8; pl.ready = Math.max(0, pl.ready - dt * 6);
    if (!this.out) { const e = ease(0, 0.24, t), gap = GAP + 0.05 * ease(T.hit[2] + 0.05, T.out[2], t), x = lerp(this.from.x, b.pos.x - fx * gap, e), z = lerp(this.from.z, b.pos.z - fz * gap, e); pl.pos.set(x, g.physics.groundAt(x, z, Math.max(pl.pos.y, b.pos.y) + 0.6, 0.25), z); }
    pl.bodyYaw += wrap(this.yaw - pl.bodyYaw) * (1 - Math.exp(-24 * dt)); pl.model.body.rotation.z = pl.bank = 0;
    // ---- what is heard and felt of it ----
    for (const i of [0, 1, 2]) {
      if (hit(T.hit[i] - 0.09)) A.swing();
      if (hit(T.hit[i]) && !this.out) {
        this.hits++; op.wet = 1; buzz(i === 2 ? 55 : 35, { pri: 1 }); A.stab(); if (!i) { b.animState.disarmed = true; A.cry(b, b.pos, true, this.behind ? 1700 : 3200); } // (the player's to hear: nobody comes for it)
        if (i) this.blood(5);
      }
    }
    if (hit(T.grab)) A.cloth();
    // ---- the man ----
    if (!this.out) {
      b.vel.set(0, 0, 0); b.yaw += wrap((this.behind ? this.yaw : this.yaw + Math.PI) - b.yaw) * (1 - Math.exp(-20 * dt)); b.bodyYaw = undefined; b.look = 0; b.pitch += (0 - b.pitch) * (1 - Math.exp(-8 * dt)); this.man.t = t;
      const F = b.model.gunFall; if (F && F.down && !this.fell) { this.fell = true; A.clatter(F.p); }
      b.model.root.visible = true; b.onGround = true; b.updateModel(dt); b.model.root.updateMatrixWorld(true);
      if (t >= T.dead) { this.blood(11, true); this.kill(); A.cloth(); }
    }
    // ---- where his hands are wanted ----
    let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++; const P = KEYS[i], N = KEYS[i + 1]; let k = lim((t - P.t) / (N.t - P.t), 0, 1); k = N.fast ? k * k : k * k * (3 - 2 * k);
    if (this.out && N.into !== undefined) this.stop();
    this.pose(P, _a, _c); this.pose(N, op.hilt, op.blade); if (this.lastOut && P.into !== undefined) { _a.copy(this.lastOut); _c.copy(this.lastAim); }
    if (!this.out && N.into === 2) { (this.lastOut ||= V()).copy(op.hilt); (this.lastAim ||= V()).copy(op.blade); } // (torn out from where it was, not from where he has fallen to)
    op.hilt.lerpVectors(_a, op.hilt, k); op.blade.lerpVectors(_c, op.blade, k).normalize();
    op.t = t; op.tw = lerp(P.tw, N.tw, k); op.ln = lerp(P.ln, N.ln, k); op.full = ease(0, 0.15, t) * (1 - ease(T.end - 0.3, T.end, t));
    if (!this.out) { const B = b.model; if (this.behind) B.head.localToWorld(op.left.set(-0.1, 0.045, -0.13)); else B.torso.localToWorld(op.left.set(0.12, 0.36, -0.2)); op.face.set(-fx, 0, -fz); }
    op.leftK = ease(0.06, T.grab + 0.03, t) * (1 - ease(T.dead, T.dead + 0.28, t));
    if (t >= T.end) this.stop();
  }
  blood(n, rip = false) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.spot(1, _a); _b.set(c * (rip ? 0.8 : 0.5), rip ? 0.7 : 0.2, -s * (rip ? 0.8 : 0.5)); this.g.effects.burst(_a.addScaledVector(_b, 0.08), _b.clone(), 0xa33a30, n, rip ? 4 : 2.6); } // (out on the side the knife is)
}

// ---------------- how the two of them stand ----------------
export function trunk(m, S, man) {
  const t = S.t;
  if (man) {
    const a = jolt(t, T.hit[0]), b = jolt(t, T.hit[1]), c = jolt(t, T.hit[2]), go = ease(T.hit[2] + 0.04, T.dead, t), o = S.behind ? 1 : -1, held = ease(0.1, T.grab + 0.05, t), low = ease(T.hit[0], T.hit[0] + 0.08, t) * (1 - go);
    return { full: ease(0, 0.14, t), y: 0.95 - 0.06 * a - 0.02 * low - 0.04 * b - 0.15 * go, z: (S.behind ? -0.07 : 0.07) * a + (S.behind ? -0.08 : 0.05) * go, rx: (S.behind ? 0.1 : -0.08) * a + 0.12 * go, ry: 0, // (folds over the first, is knocked aside by the other two, and goes back on the last)
      tx: (S.behind ? 0.1 * held + 0.16 * a + 0.05 * low : 0.04 * held - 0.42 * a - 0.14 * low) + (0.12 * b + 0.16 * c) * (S.behind ? 0.5 : 1) + 0.3 * go, ty: o * (-0.14 * b - 0.12 * c), tz: o * (0.2 * b + 0.16 * c + 0.06 * go),
      hx: (S.behind ? 0.3 * held : -0.1 * held - 0.25 * a) + 0.15 * b + 0.2 * c + 0.3 * go, hz: o * (0.34 * b + 0.3 * c + 0.16 * go) };
  }
  return { full: S.full, y: 0.925 + 0.1 * S.ln, z: 0, rx: 0.25 * S.ln, ry: 0.35 * S.tw, tx: 0.85 * S.ln, ty: 0.65 * S.tw, tz: -0.04, hx: -0.16, hz: 0 };
}

// His hand shut on the knife (scripts/hands.mjs, knifeR), in its own space, the wrist at 0: the middle of the handle, and the handle's axes there: toward the point, toward the edge (and his knuckles), across
const SIZE = 0.72; let grip = null; const gripOf = () => { if (!grip) { const I = handInfo('knifeR'), x = new THREE.Vector3(...I.way), y = new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y).normalize(); grip = { c: new THREE.Vector3(...I.c).multiplyScalar(SIZE), inv: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y))).invert() }; } return grip; };
// The hand turned so that the blade points `d` and the fist carries on the line of the forearm `a`, as nearly as the two allow
function turned(d, a, q) { const y = _e.copy(a).addScaledVector(d, -a.dot(d)).normalize(); return q.setFromRotationMatrix(_m.makeBasis(d, y, _w.crossVectors(d, y))).multiply(gripOf().inv); }
const fore = (m, i, v) => v.set(0, -1, 0).applyQuaternion(m.el[i].quaternion).applyQuaternion(m.sh[i].quaternion);

// inv: from the body's space to the torso's. k: for the ones that are eased
export function hands(m, S, body, inv, k) {
  body.updateWorldMatrix(true, false); body.getWorldQuaternion(_q).invert().premultiply(inv); const t = S.t; // (the world's directions to the torso's)
  // the right arm, solved outright so that the blade is where it should be, and eased in from wherever it was
  const H = m.toTorso(body.worldToLocal(_a.copy(S.hilt))), D = _b.copy(S.blade).applyQuaternion(_q).normalize(), high = ease(0.38, 0.5, t) * (1 - ease(T.dead + 0.1, T.end, t));
  _sh.copy(m.sh[1].quaternion); _el.copy(m.el[1].quaternion); _hn.copy(m.ha[1].quaternion); _sp.copy(m.sh[1].position); _n.copy(H).sub(m.shAt[1]).normalize(); const hq = (S.hq ||= Q());
  for (let n = 0; n < 4; n++) { turned(D, _n, hq); m.arm(1, _c.copy(gripOf().c).applyQuaternion(hq).negate().add(H), 1, lerp(-0.7, -0.35, high), lerp(0.9, 0.25, high), 1); fore(m, 1, _n); }
  m.hand(1, null, 1); const w = ease(0, 0.15, t); if (w < 1) { m.sh[1].quaternion.slerp(_sh, 1 - w); m.el[1].quaternion.slerp(_el, 1 - w); m.ha[1].quaternion.slerp(_hn, 1 - w); m.sh[1].position.lerp(_sp, 1 - w); }
  m.graspWith(1, 'knifeR', hq); knife(m, S.wet, hq);
  // the left: on him, or up in front
  m.toTorso(body.worldToLocal(_c.copy(S.left))); _n.copy(_c).sub(m.shAt[0]); const l = _n.length() || 1; _c.addScaledVector(_n, -Math.min(0.09, l * 0.3) / l); _d.set(-0.2, 0.26, -0.34).lerp(_c, S.leftK);
  m.arm(0, _c.copy(_d), -1, S.behind ? -0.25 : -0.7, 0.2, t < T.grab ? k : Math.max(k, 0.6)); m.hand(0, null, k); if (S.behind && S.leftK > 0.5) m.openPalm(0, _n.copy(S.face).applyQuaternion(_q), 0.25, 1);
}
// The man's: to the place it went in, then up at the arm that has him, then nowhere
export function manHands(m, S, k) {
  const t = S.t, low = ease(T.hit[0], T.hit[0] + 0.1, t) * (1 - ease(0.46, 0.66, t)), up = ease(0.46, 0.68, t) * (1 - ease(1.0, 1.22, t)), limp = ease(1.0, 1.24, t), f = 1 - Math.exp(-0.5) + k * 0.4;
  for (const i of [0, 1]) { const o = i ? 1 : -1, near = S.behind ? 1 : 0; // (which of his arms is on the side of the knife)
    _a.set(o * 0.2, 0.22, -0.34).lerp(S.behind ? _b.set(o * 0.1, 0.5, -0.3) : _b.set(o * 0.07, 0.0, -0.2), low).lerp(S.behind ? _b.set(o * 0.07, 0.56, -0.27) : _b.set(o * 0.2, i === near ? 0.5 : 0.3, -0.36), up).lerp(_b.set(o * 0.36, 0.02, -0.16), limp);
    m.arm(i, _a, o, -0.6, 0.1, Math.min(1, f)); m.hand(i, null, k); m.openPalm(i, _n.set(-o * (0.5 + 0.5 * low), 0, -1 + 1.6 * low), 0.25 * (1 - limp), k); }
}
export function legs(m, S, man) {
  if (man) { const go = ease(T.hit[2], T.dead, S.t); m.plant(0, -0.16, m.gy[0], -0.14, 0); m.plant(1, 0.16, m.gy[1], 0.1 + 0.05 * go, -0.2 - 0.25 * go); return; }
  m.plant(0, -0.17, m.gy[0], -0.3, 0); m.plant(1, 0.19, m.gy[1], 0.26, -0.45);
}

// ---------------- the knife ----------------
// A black tactical folder, open: a spear point blade with bright teeth along the first third of its edge and a stud for the thumb; a steel frame with a
// dark inlay screwed to either side, the pivot, a notch for cutting straps and holes for a lanyard at the butt. (after the one the user sent, 2027-01-02)
// Drawn flat, in centimetres: [along it toward the point, across it toward the edge], the middle of the handle at 0.
const HALF = [[6.9, -0.9], [6.3, -1.42], [4.6, -1.42], [3.0, -1.2], [0.6, -1.22], [-2.4, -1.38], [-3.6, -1.42], [-4.0, -0.72], [-4.55, -0.66], [-4.85, -1.5], [-6.3, -1.28], [-6.75, -0.6], [-6.75, 1.0], [-6.2, 1.5], [-4.6, 1.42], [-2.0, 1.56], [0.8, 1.42], [2.9, 1.2], [4.2, 1.34], [5.3, 1.78], [6.1, 1.6], [6.9, 0.8]];
const PANEL = [[4.5, -0.6], [3.9, -0.95], [0.4, -0.86], [-2.9, -0.98], [-3.3, -0.5], [-3.3, 0.5], [-2.8, 1.06], [0.4, 0.96], [3.9, 0.84], [4.5, 0.5]];
const SCALE = 1.15; // (a little large, to be seen for what it is on a phone)
let kit = null;
function made() {
  const M = (c) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }), geo = (pos, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ix.flatMap((i) => pos[i]), 3)); g.computeVertexNormals(); return g; };
  const shape = (l) => new THREE.Shape(l.map(([u, v]) => new THREE.Vector2(u / 100, v / 100))), hole = (u, v, r) => new THREE.Path().absarc(u / 100, v / 100, r / 100, 0, Math.PI * 2, true);
  const lay = (g) => { const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1)); q.computeVertexNormals(); return q; }; // (along the knife is -z, toward the edge +y)
  const slab = (s, thick, bevel, z = 0) => lay(new THREE.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 7 }).translate(0, 0, z - thick / 2 + bevel));
  const join = (l) => { const n = l.reduce((a, g) => a + g.attributes.position.count, 0), o = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const d = new Float32Array(n * 3); let at = 0; for (const g of l) { d.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(d, 3)); } return o; };
  const disc = (u, v, r, h, n = 10) => lay(new THREE.CylinderGeometry(r / 100, r / 100, h / 100, n).rotateX(Math.PI / 2).translate(u / 100, v / 100, 0));
  const frame = shape(HALF); frame.holes.push(hole(-3.85, 0.72, 0.28), hole(-5.1, 0.5, 0.34)); { const s = new THREE.Path(); s.moveTo(-0.0634, -0.006); s.lineTo(-0.0634, 0.006); s.lineTo(-0.0606, 0.0085); s.lineTo(-0.0606, -0.004); frame.holes.push(s); }
  // the blade: stations along it, back, edge; the flat, then the ground face, then the bright line of the edge, scalloped where it has teeth
  const back = (u) => (u < 10 ? -1.3 : u < 13 ? lerp(-1.3, -0.72, (u - 10) / 3) : lerp(-0.72, 0.3, ((u - 13) / 2.5) ** 1.1)), edge = (u) => (u < 12.2 ? 1.3 : lerp(1.3, 0.34, ((u - 12.2) / 3.3) ** 1.9)), teeth = (u) => (u > 7.3 && u < 10.3 ? 1 : 0);
  const at = []; for (let u = 6.2; u < 7.3; u += 0.5) at.push(u); for (let u = 7.3; u <= 10.31; u += 0.107) at.push(u); for (const u of [10.8, 11.5, 12.2, 12.9, 13.6, 14.2, 14.7, 15.1, 15.5]) at.push(u);
  const flat = [], fx = [], bright = [], bx = []; at.forEach((u, i) => {
    const a = back(u), e = edge(u), T3 = teeth(u), cut = T3 ? 0.17 * Math.abs(Math.sin((u - 7.3) / 0.43 * Math.PI)) : 0, q = lerp(a, e, 0.45), r = e - (T3 ? 0.42 : 0.07) * Math.min(1, (e - a) / 0.8), z = -u / 100, th = 0.0017;
    for (const s of [1, -1]) flat.push([s * th, a / 100, z], [s * th, q / 100, z], [s * th * (T3 ? 0.55 : 0.2), r / 100, z]); for (const s of [1, -1]) bright.push([s * th * (T3 ? 0.55 : 0.2), r / 100, z]); bright.push([0, (e - cut) / 100, z]);
    if (!i) return; const o = (i - 1) * 6, n = i * 6, c = (i - 1) * 3, d = i * 3; for (const k of [0, 1, 3, 4]) fx.push(o + k, o + k + 1, n + k, o + k + 1, n + k + 1, n + k); fx.push(o, n, o + 3, o + 3, n, n + 3); for (const k of [0, 1]) bx.push(c + k, c + 2, d + k, c + 2, d + 2, d + k);
  });
  return (kit = { blade: join([geo(flat, fx), disc(7.5, -0.95, 0.24, 1.15, 8)]), edge: geo(bright, bx), frame: slab(frame, 0.0115, 0.0012), inlay: join([0.0058, -0.0058].map((z) => slab(shape(PANEL), 0.0022, 0.0006, z))),
    screws: join([disc(5.5, 0.1, 0.5, 1.3, 14), disc(3.75, -0.1, 0.17, 1.5, 8), disc(-0.2, 1.18, 0.15, 1.26, 8), disc(-2.9, 0.1, 0.17, 1.5, 8), disc(-5.5, -0.75, 0.16, 1.26, 8)]), black: M('#2c2f32'), dark: M('#33363a'), rubber: M('#17181a'), steel: M('#5c6064') });
}
const POINT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0))); // (drawn with its point along -z)
const CLEAN = new THREE.Color('#c3c8cb'), WET = new THREE.Color('#6b2a24');
function knife(m, wet, hq) {
  if (!m.knife) {
    const K = kit || made(), g = (m.knife = new THREE.Group()); m.edge = new THREE.MeshLambertMaterial({ color: CLEAN, side: THREE.DoubleSide });
    for (const [q, mt] of [[K.blade, K.black], [K.edge, m.edge], [K.frame, K.dark], [K.inlay, K.rubber], [K.screws, K.steel]]) { const h = new THREE.Mesh(q, mt); h.castShadow = true; g.add(h); }
    g.scale.setScalar(SCALE); m.torso.add(g);
  }
  // (wherever his hand has got to: the point away at his thumb, the edge towards his knuckles)
  m.knife.position.copy(m.ha[1].position).applyQuaternion(m.el[1].quaternion).add(m.el[1].position).applyQuaternion(m.sh[1].quaternion).add(m.sh[1].position).add(_c.copy(gripOf().c).applyQuaternion(hq));
  m.knife.quaternion.copy(hq).multiply(_r.copy(gripOf().inv).invert()).multiply(POINT); m.knife.visible = true; m.edge.color.copy(CLEAN).lerp(WET, wet * 0.45);
}
