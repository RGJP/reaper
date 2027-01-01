// Healing animations for the player: a field dressing put on round the left forearm or thigh, and
// drinking from a cup and eating out of a tin. Everything is posed in torso space with a
// small two-bone arm solver, on top of the normal character animation.
import * as THREE from 'three';
import { UPPER, LOWER, WRIST, HAND_SIZE } from './body.js';
import { KIT, makeC4, makeCutters, makePhone, makePouch, SET } from './gear.js';
import { makeBeacon } from './beacons.js';
import { dress } from './surface.js';
import { handInfo as infoOf, hasPart } from './sculpted.js';
const handInfo = (n) => (hasPart(n) ? infoOf(n) : null), GUN_SIZE = 0.72; // (character.js: the size of a sculpted hand)

// A field dressing goes round his left forearm, or his left thigh: from where to where along it (from the elbow or the hip), how thick the limb is
// there (skin: every 45 degrees round it, measured on his sleeve and his trouser leg, from the bone's own front; up: which way of it is up while he
// works), how wide the bandage; hold: from which angle to which his right hand carries the roll (0 on top, + to his right), and for how much of each turn
const limb = (skin, up, slim) => (y, a) => { const q = (((up - a * 57.29578) / 45) % 8 + 8) % 8, i = Math.floor(q), f = q - i, k = f * f * (3 - 2 * f); return skin[i] + (skin[(i + 1) % 8] - skin[i]) * k - slim(y); };
// (his sleeve grows thinner towards the wrist: measured every 3 cm from 6 cm below the elbow, and 4 mm of room)
const SLEEVE = [[66, 67, 73, 72, 67, 73, 59, 64], [58, 53, 62, 67, 64, 69, 58, 62], [48, 44, 57, 59, 60, 63, 55, 58], [44, 42, 54, 51, 58, 60, 55, 51], [42, 41, 53, 47, 56, 58, 55, 49]].map((l) => limb(l.map((v) => (v + 4) / 1000), -135, () => 0));
const ON = {
  arm: { from: 0.09, to: 0.15, r: (y, a) => { const q = Math.min(3.999, Math.max(0, (y - 0.06) / 0.03)), i = Math.floor(q), l = SLEEVE[i](y, a); return l + (SLEEVE[i + 1](y, a) - l) * (q - i); }, wide: 0.064, hold: [128, -12], share: 0.5, x: 0, z: 0 },
  leg: { from: 0.215, to: 0.3, r: limb([0.104, 0.105, 0.106, 0.098, 0.1, 0.105, 0.105, 0.107], 180, (y) => 0.08 * (y - 0.2)), wide: 0.084, hold: [180, -15], share: 0.53, x: 0, z: 0 },
};
const TURNS = 3, WOUND = 20, LAID = 50; // times round; where the pad lies (degrees); how much further the end is brought before it is hooked down
// seconds: the dressing in his hand, over the wound, the pad pressed on; round and round; hauled tight; the end brought over, hooked down; a hand on it; done
export const WRAP = { take: 0.3, over: 0.74, pad: 0.98, wind: 1.06, tight: 3.16, fix: 3.58, laid: 3.8, end: 4.2 };
const D2R = Math.PI / 180;
// how far round the roll is after u turns, in degrees, falling: his right hand's part of each turn, then the rest of it
const turned = (L, u) => { const n = Math.floor(u), f = u - n, [a, b] = L.hold; return (f < L.share ? a + (b - a) * f / L.share : b + (a - 360 - b) * (f - L.share) / (1 - L.share)) - 360 * n; };
for (const L of Object.values(ON)) L.start = L.share * (WOUND - L.hold[0]) / (L.hold[1] - L.hold[0]); // (the first turn begins on the pad)
const along = (L, deg) => L.from + (L.to - L.from) * Math.min(1, Math.max(0, deg / (360 * TURNS)));
const STEP = 9; // degrees between the bandage's cross-sections
const ROWS = [[-1, 0.0014, 0.42], [-0.965, 0.0052, 0.62], [-0.88, 0.005, 1.06], [0, 0.003, 0.96], [0.88, 0.001, 0.94], [1, 0, 0.6]]; // across it: how far (of half its width), how thick it lies there, how light: its selvedge stands off the turn before, with a shadow under it
// a sheet of gauze over the wound, in the same space
function padOn(L) {
  const P = [], N = [], U = [], I = [], n = 10; for (let i = 0; i <= n; i++) for (const q of [0, 1]) { const a = (WOUND + (i / n - 0.5) * 84) * D2R, y = L.from - 0.012 + (L.to - L.from + 0.024) * q, r = L.r(y, a) + 0.006; P.push(Math.sin(a) * r, y, Math.cos(a) * r); N.push(Math.sin(a), 0, Math.cos(a)); U.push(i / n, q); if (i && q) { const B = i * 2; I.push(B - 2, B - 1, B, B, B - 1, B + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
// The bandage as it lies on the limb, one long strip round and round it, each turn half over the last: as much of it is shown as has been wound.
// In its own space: x to his right, y along the limb, z up
function woundOn(L) {
  const n = Math.ceil((360 * TURNS + LAID) / STEP) + 1, P = [], N = [], U = [], C = [], I = [];
  for (let i = 0; i < n; i++) {
    const deg = i * STEP, a = (WOUND - deg) * D2R, y = along(L, deg), h = L.wide / 2 * (1 + 0.05 * Math.sin(i * 0.9)), up = 0.0035 + 0.0011 * deg / 360 + 0.0006 * Math.sin(i * 1.7), pad = 0.007 * Math.max(0, Math.cos(a - WOUND * D2R)) ** 3;
    ROWS.forEach(([q, lift, c]) => { const Y = y + q * h, r = L.r(Y, a) + up + lift + pad; P.push(Math.sin(a) * r, Y, Math.cos(a) * r); N.push(Math.sin(a), 0.25 * q, Math.cos(a)); U.push(deg / 360 * 5, q * 0.5 + 0.5); C.push(c, c, c); });
    if (i) for (let c = 0; c < ROWS.length - 1; c++) { const A = (i - 1) * ROWS.length + c, B = i * ROWS.length + c; I.push(A, A + 1, B, B, A + 1, B + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
const GRIPS = [-1, 1].map((o) => new THREE.Matrix4().makeBasis(new THREE.Vector3(-0.906 * o, 0.423, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-0.906 * o, 0.423, 0).cross(new THREE.Vector3(0, 0, 1))).transpose()); // (a fist: along its fingers, along what it is closed on)
const V = () => new THREE.Vector3();
const _d = V(), _p = V(), _w = V(), _t = V(), _e = V(), _h = V(), _ax = V(), _e1 = V(), _e2 = V(), _c = V(), _tail = V();
const _A = new THREE.Matrix4(), _B = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const mix = (a, b, k) => a + (b - a) * k;
const ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

const _v3 = new THREE.Vector3(), _u = new THREE.Vector3(), _pf = new THREE.Vector3();
// When a finger touches the phone's screen while something is copied, seconds from the start: in little runs, as people do it.
export const TAPS = [0.55, 0.78, 0.96, 1.42, 1.63, 2.12, 2.28, 2.5, 3.02, 3.26, 3.44];
const V3a = V(), V3b = V(), V3c = V();
const CUP = { r: 0.0385, h: 0.112 }, TIN = 0.096, _g = V(), _m4 = new THREE.Matrix4(), _qg = new THREE.Quaternion(), _by = V(), _bz = V(), _bx = V(), Z = new THREE.Vector3(0, 0, 1);
const LIPS = new THREE.Vector3(0.004, 0.053, -0.087); // where his lips meet, in the space of his head (measured on the model)
const BITE = 1.85, FIRST = 1.25; // seconds from one forkful to the next, and to the first; (supplies.js FORK: when it is heard)
export class HealAnim {
  constructor(model) {
    this.m = model;
    const lambert = (color, o = {}, scan = 'cloth') => dress(new THREE.MeshLambertMaterial({ color, ...o }), scan, { tile: 0.12 });
    const mesh = (geo, mat, parent) => { const o = new THREE.Mesh(geo, mat); parent.add(o); return o; };
    const elastic = lambert('#a59e80', { side: THREE.DoubleSide }), layers = lambert('#a59e80', { side: THREE.DoubleSide, vertexColors: true }), gauze = lambert('#cfc6ae', { side: THREE.DoubleSide }), plastic = lambert('#34362d', {}, 'paint');

    // field dressing: the roll, the strip running from it to the limb, and on the limb the pad, what has been wound round it and the bar that hooks the end down
    this.roll = new THREE.Group(); model.torso.add(this.roll);
    mesh(new THREE.CylinderGeometry(0.036, 0.036, 1, 18), elastic, this.roll);
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.02, 12), lambert('#7f795e'), this.roll); mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.04, 8), lambert('#4a4736'), this.roll);
    const strip = new THREE.BoxGeometry(1, 0.0025, 1); strip.translate(0, 0, 0.5);
    this.strip = mesh(strip, elastic, model.torso);
    this.wraps = {}; this.on = 'arm';
    for (const w of ['arm', 'leg']) {
      const L = ON[w], G = new THREE.Group(); (w === 'leg' ? model.hp[0] : model.el[0]).add(G); G.position.set(L.x, 0, L.z);
      const band = mesh(woundOn(L), layers, G), pad = mesh(padOn(L), gauze, G);
      const bar = new THREE.Group(), e = (WOUND - LAID) * D2R, R = L.r(L.to, e) + 0.011; G.add(bar); bar.position.set(Math.sin(e) * R, L.to, Math.cos(e) * R); bar.rotation.y = e;
      mesh(new THREE.BoxGeometry(0.009, L.wide + 0.008, 0.005), plastic, bar); for (const o of [-1, 1]) mesh(new THREE.BoxGeometry(0.02, 0.006, 0.006), plastic, bar).position.set(0.007, o * (L.wide / 2 + 0.002), -0.001);
      this.wraps[w] = { G, band, pad, bar };
    }

    // a clear cup, and the water in it: its surface stays level however the cup is tipped (pour)
    this.cup = new THREE.Group(); model.torso.add(this.cup);
    { const clear = (opacity, color = '#d5e2e4') => new THREE.MeshPhongMaterial({ color, specular: '#ffffff', shininess: 90, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
      const wall = mesh(new THREE.CylinderGeometry(CUP.r, CUP.r * 0.9, CUP.h, 24, 1, true), clear(0.27), this.cup), foot = mesh(new THREE.CylinderGeometry(CUP.r * 0.89, CUP.r * 0.86, 0.009, 24), clear(0.55), this.cup), lip = mesh(new THREE.TorusGeometry(CUP.r, 0.0016, 6, 28).rotateX(Math.PI / 2), clear(0.7), this.cup);
      foot.position.y = -CUP.h / 2 + 0.005; lip.position.y = CUP.h / 2; const n = 24, I = [], g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, i + n, j, j, i + n, j + n, i + n, 2 * n, j + n); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((2 * n + 1) * 3), 3)); g.setIndex(I); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((2 * n + 1) * 3), 3)); this.water = mesh(g, clear(0.5, '#a9c4cb'), this.cup); this.water.frustumCulled = false; this.water.renderOrder = 1; for (const o of [wall, foot, lip]) o.renderOrder = 2; wall.castShadow = true; }

    // a tin, its lid on its hinge at his left with the ring at the far end; a fork, its points at the origin and its handle along y; what is on it
    { const tin = new THREE.Group(), lid = new THREE.Group(), fork = new THREE.Group(), brass = lambert('#a68d52', { side: THREE.DoubleSide }, 'paint'), steel = lambert('#a4a9ab', {}, 'paint'), food = lambert('#b98a55'), R = CUP.r, H = TIN / 2; model.torso.add(tin, fork); this.meal = { tin, lid, fork };
      mesh(new THREE.CylinderGeometry(R, R, TIN, 26, 1, true), brass, tin); mesh(new THREE.CylinderGeometry(R, R, 0.003, 26), brass, tin).position.y = -H + 0.002;
      for (const [y, r] of [[H, 0.0024], [-H, 0.0022], [0.016, 0.0009], [0.006, 0.0009], [-0.004, 0.0009], [-0.014, 0.0009]]) { const o = mesh(new THREE.TorusGeometry(R, r, 6, 26).rotateX(Math.PI / 2), brass, tin); o.position.y = y; }
      const stew = mesh(new THREE.CylinderGeometry(R - 0.001, R - 0.001, 0.004, 20), lambert('#7a4a28'), tin); stew.position.y = H - 0.016; for (let i = 0; i < 9; i++) { const q = i * 2.4, r = 0.009 + (i % 3) * 0.0085, o = mesh(new THREE.SphereGeometry(0.0085, 7, 5).scale(1.15, 0.6, 0.9), i % 3 ? food : lambert('#8e4a2c'), tin); o.position.set(Math.cos(q) * r, H - 0.0145, Math.sin(q) * r); o.rotation.y = q; }
      tin.add(lid); lid.position.set(-R, H + 0.001, 0); { const g = new THREE.CylinderGeometry(R * 0.95, R * 0.95, 0.0012, 26, 1).translate(R, 0, 0), P = g.attributes.position; this.lidAt = P.array.slice(); this.lidGeo = g; mesh(g, brass, lid); const ring = mesh(new THREE.TorusGeometry(0.0085, 0.0013, 6, 16).rotateX(Math.PI / 2), steel, lid); ring.position.set(R * 1.72, 0.003, 0); this.ring = ring; }
      for (let i = 0; i < 4; i++) mesh(new THREE.CapsuleGeometry(0.0011, 0.036, 2, 5), steel, fork).position.set((i - 1.5) * 0.0052, 0.02, 0);
      mesh(new THREE.BoxGeometry(0.0185, 0.018, 0.002), steel, fork).position.y = 0.046; mesh(new THREE.BoxGeometry(0.012, 0.012, 0.0022), steel, fork).position.y = 0.06; mesh(new THREE.BoxGeometry(0.006, 0.05, 0.0028), steel, fork).position.y = 0.088; mesh(new THREE.BoxGeometry(0.0078, 0.085, 0.0026), steel, fork).position.y = 0.152; mesh(new THREE.CylinderGeometry(0.0039, 0.0039, 0.0026, 12).rotateX(Math.PI / 2), steel, fork).position.y = 0.194;
      this.bite = new THREE.Group(); fork.add(this.bite); for (const [x, y, z, r] of [[0, 0.016, 0.007, 0.0105], [0.007, 0.024, 0.006, 0.0075], [-0.006, 0.01, 0.005, 0.007]]) mesh(new THREE.SphereGeometry(r, 9, 7).scale(1, 1.1, 0.8), food, this.bite).position.set(x, y, z);
      for (const o of [tin, fork]) o.traverse((q) => { q.castShadow = true; }); }

    // the jobs at an objective: a charge to plant, a phone to download onto
    this.c4 = makeC4(); model.torso.add(this.c4.group); this.tag = makeBeacon(); model.torso.add(this.tag.group);
    this.phone = makePhone(); model.torso.add(this.phone.group); this.cutters = makeCutters(); model.torso.add(this.cutters.group);
    this.pouch = makePouch(); model.torso.add(this.pouch.group, ...this.pouch.vial);
    this.inv = new THREE.Quaternion();
    // an armour plate: a ceramic insert in its olive cover, slid into the carrier
    this.plateM = new THREE.Group(); model.torso.add(this.plateM);
    mesh(new THREE.BoxGeometry(0.25, 0.31, 0.024), lambert('#4c5240'), this.plateM);
    mesh(new THREE.BoxGeometry(0.2, 0.05, 0.026), lambert('#2e3128'), this.plateM).position.y = 0.11;

    this.keepT = 0; // how long a finished bandage stays on the arm
    this.turn = 0;  // the body turns side-on while healing, so the camera sees it
    this.hide();
  }

  hide() {
    this.meal.tin.visible = this.meal.fork.visible = this.cup.visible = false;
    this.roll.visible = this.strip.visible = this.c4.group.visible = this.tag.group.visible = this.phone.group.visible = this.cutters.group.visible = this.plateM.visible = this.pouch.group.visible = false; for (const v of this.pouch.vial) v.visible = false;
    for (const w in this.wraps) this.wraps[w].G.visible = this.keepT > 0 && w === this.on;
  }

  // Put one hand (0 left, 1 right) at a point, elbow towards `pole`.
  reach(side, target, px, py, pz, k) { this.m.arm(side, target, px, py, pz, k); this.m.hand(side, null, k); }

  // Current elbow and hand positions of an arm.
  joints(side, elbow, hand) {
    const sh = this.m.sh[side];
    elbow.set(0, -UPPER, 0).applyQuaternion(sh.quaternion).add(sh.position);
    hand.set(0, -LOWER, 0).applyQuaternion(_q2.copy(sh.quaternion).multiply(this.m.el[side].quaternion)).add(elbow);
  }

  // use: null, or { kind: 'wrap' | 'drink', t: 0..1, big, time (seconds elapsed) }
  update(dt, use) {
    if (this.keepT > 0) this.keepT -= dt;
    const turn = !use ? 0 : use.kind === 'wrap' ? (use.go ? -0.6 : use.leg ? -2 : -1.65) : use.kind === 'plant' ? 0.55 : use.kind === 'tag' ? 0.25 : use.kind === 'phone' ? -0.75 : use.kind === 'drone' ? -0.45 : use.kind === 'cut' ? 0.3 : use.kind === 'case' || use.kind === 'fence' ? 0 : use.kind === 'eat' || use.kind === 'drink' ? 0 : use.kind === 'plate' ? 0.6 : use.kind === 'rest' ? 0 : -0.9; // side-on, so the camera sees it (a dressing: his left side to it, where the wound is)
    this.turn += (turn - this.turn) * (1 - Math.exp(-9 * dt));
    this.hide();
    if (!use) return;
    const k = 1 - Math.exp(-20 * dt);
    this.inv.copy(this.m.hips.quaternion).multiply(this.m.torso.quaternion).invert();
    if (use.kind === 'wrap') this.wrap(use, k); else if (use.kind === 'plant') this.plant(use, k); else if (use.kind === 'tag') this.beacon(use, k); else if (use.kind === 'phone') this.call(use, k); else if (use.kind === 'drone') this.fly(use, k); else if (use.kind === 'cut') this.cut(use, k); else if (use.kind === 'fence') this.fence(use, k); else if (use.kind === 'case') this.samples(use, k); else if (use.kind === 'plate') this.plate(use, k); else if (use.kind === 'rest') this.rest(use, k); else if (use.kind === 'eat') this.eat(use, k); else this.drink(use, k);
  }

  // Sat at a bivouac: forearms resting on the knees, hands hanging loose over them.
  rest(use, k) {
    if (use.seat) { // on a log at the fire: both hands held out to it, shifting a little
      for (const i of [0, 1]) this.reach(i, _t.set((i ? 1 : -1) * (0.12 + 0.015 * Math.sin(use.time * 1.1 + i)), 0.2 + 0.02 * Math.sin(use.time * 0.8 + i * 2), -0.44), i ? 1 : -1, -0.7, -0.1, k); return;
    }
    for (const i of [0, 1]) {
      this.m.kn[i].getWorldPosition(_t); this.m.torso.worldToLocal(_t);
      _t.y += 0.06; _t.z -= 0.08; _t.x *= 0.85; // just past the knee, over the shin
      this.reach(i, _t, i ? 1 : -1, -0.6, 0.3, k * 0.5);
    }
  }

  // A field dressing, put on by himself. His right hand has it out of the pouch at his hip (his left pressed on the wound meanwhile, if it is his
  // thigh), the pad goes on the wound, and the roll round and round over it, unwinding as it works its way along; one hard pull to tighten it, the
  // end brought over and hooked down, and a hand laid on it. Round his thigh, down on a knee, the roll passes from hand to hand: the right takes it
  // from underneath, up the inside and over the top, the left down the outside and under. Round his forearm he has only the right for it: up from
  // below and well over, then it is left to hang tight against the arm underneath, for the moment it takes to catch it again from below.
  wrap(use, k) {
    const m = this.m, s = use.time, T = WRAP, leg = !!use.leg, L = leg ? ON.leg : ON.arm, W = this.wraps[this.on = leg ? 'leg' : 'arm'];
    const press = ease(T.over + 0.1, T.pad, s) * (1 - ease(T.wind, T.wind + 0.2, s)), pull = ease(T.tight, T.tight + 0.16, s) * (1 - ease(T.tight + 0.28, T.fix, s)), lay = ease(T.fix, T.laid, s), tap = Math.sin(Math.min(1, Math.max(0, (s - T.laid - 0.08) / 0.15)) * Math.PI);
    if (leg) { m.hp[0].getWorldPosition(_e); m.torso.worldToLocal(_e); m.kn[0].getWorldPosition(_h); m.torso.worldToLocal(_h); }
    else { this.reach(0, _t.set(0.03, 0.235 - 0.014 * press + 0.02 * pull - 0.006 * tap, -0.47), -1, -0.75, -0.05, k); this.joints(0, _e, _h); }
    _ax.copy(_h).sub(_e).normalize(); const up = _e2.copy(Y).applyQuaternion(this.inv); up.addScaledVector(_ax, -up.dot(_ax)).normalize(); const side = _e1.crossVectors(_ax, up); // (side: to his right)
    // ---- the roll: how far round it is, how far out, how much is left on it ----
    const w = Math.min(1, Math.max(0, (s - T.wind) / (T.tight - T.wind))), u = L.start + w * TURNS, f = u % 1, his = w >= 1 || f < L.share, g = his ? Math.min(1, f / L.share) : (f - L.share) / (1 - L.share);
    const a0 = turned(L, u), gone = WOUND - a0 + LAID * lay, y = along(L, gone), a = a0 * D2R - LAID * lay * D2R, r = L.r(y, a) + 0.006, size = (1 - 0.5 * w) * (1 - 0.75 * lay), loose = leg || his ? 0.007 * Math.min(1, w * 12) : 0.001;
    const R = r + 0.036 * size + loose + (leg ? 0.12 : 0.1) * pull, at = (o, a, R) => o.copy(_e).addScaledVector(_ax, y).addScaledVector(up, Math.cos(a) * R).addScaledVector(side, Math.sin(a) * R);
    at(_c, a, R); if (s < T.pad) { at(_p, a, R + 0.1).addScaledVector(side, 0.03); _c.lerp(_p, 1 - ease(T.over, T.pad, s)).lerp(_w.set(0.235, -0.05, -0.07), 1 - ease(T.take, T.over, s)); } // (out of the pouch, over the wound, down on it)
    this.roll.visible = s > T.take - 0.06 && s < T.laid; this.roll.position.copy(_c); this.roll.quaternion.setFromUnitVectors(Y, _ax).multiply(_q.setFromAxisAngle(Y, a * 2.5)); this.roll.scale.set(size, L.wide * 1.04, size);
    // ---- what lies on the limb already ----
    const lead = Math.acos(Math.min(1, r / R)), done = Math.max(0, gone - lead / D2R);
    if (leg) m.torso.getWorldQuaternion(_q), m.hp[0].getWorldQuaternion(_q2).invert().multiply(_q); else _q2.copy(m.sh[0].quaternion).multiply(m.el[0].quaternion).invert();
    W.G.quaternion.copy(_q2).multiply(_q.setFromRotationMatrix(_A.makeBasis(side, _ax, up))); W.G.position.set(L.x, 0, L.z); if (s < T.pad) W.G.position.add(at(_p, a, R).sub(_c).negate().applyQuaternion(_q2)); // (until it is on the wound the pad is in his hand, under the roll)
    W.G.scale.setScalar(0.55 + 0.45 * ease(T.over - 0.2, T.pad, s)); W.G.visible = s > T.take - 0.06; W.band.visible = done > 1; W.band.geometry.setDrawRange(0, Math.ceil(done / STEP) * 6 * (ROWS.length - 1)); W.bar.visible = lay > 0.85; this.wraps[leg ? 'arm' : 'leg'].G.visible = false;
    // ---- the strip, off the limb where it leaves it straight, to the roll ----
    this.strip.visible = s > T.wind && s < T.laid; at(_tail, a + Math.min(lead, Math.max(0, gone * D2R)), r + 0.002); _d.copy(_c).sub(_tail); const len = _d.length(); _d.divideScalar(Math.max(1e-4, len)); _p.crossVectors(_d, _ax).normalize(); _w.crossVectors(_p, _d);
    this.strip.position.copy(_tail); this.strip.quaternion.setFromRotationMatrix(_A.makeBasis(_w, _p, _d)); this.strip.scale.set(L.wide * (1 - 0.18 * pull), 1, len);
    // ---- the hands: one on the roll; the other on its way back, a little further out, to where it takes it next ----
    const k2 = k + (1 - k) * ease(0.35, 0.8, s) * (1 - ease(T.fix, T.laid, s)), [h0, h1] = L.hold.map((v) => v * D2R), out = R + 0.07 * Math.sin(Math.PI * g), back = ease(0, 1, g), roll = (o) => o.copy(_c);
    if (s > T.laid - 0.06) this.press(1, a + 0.35, r + 0.004 + 0.02 * tap + 0.09 * ease(T.end - 0.09, T.end, s), at, Math.min(1, k * 1.3)); // laid flat on it: it holds
    else this.wind(1, his ? a : h1 + (h0 - h1) * back, his ? R : out, his ? roll : at, k2, leg ? 0 : 1);
    if (leg) {
      if (s < T.wind || w >= 1) this.press(0, (s < T.wind ? mix(0.25, -0.95, ease(T.over - 0.25, T.over + 0.02, s)) : -1.15), r + 0.012, at, k); // on the wound, then out of the way of the pad; and to hold the thigh against the pull
      else this.wind(0, his ? h0 - 2 * Math.PI + (h1 - h0 + 2 * Math.PI) * back : a, his ? out : R, at, k2 * ease(T.wind - 0.05, T.wind + 0.12, s));
    }
    m.head.rotation.x += ((leg ? -0.5 : -0.45) + 0.1 * press + 0.16 * pull - m.head.rotation.x) * k; // eyes on the work; his chin comes up as it bites
    m.head.rotation.y += ((s < T.take + 0.1 ? -0.3 : leg ? 0.25 : 0.12) - m.head.rotation.y) * k;
  }
  // That hand laid flat on the limb at angle a, R from its middle, the palm to it
  press(i, a, R, at, k) {
    const m = this.m, o = i ? 1 : -1; this.joints(i, V3a, V3b); const f = V3b.sub(V3a).normalize(); at(_t, a, R + 0.022); const n = V3a.copy(at(V3c, a, R)).sub(at(_p, a, R + 0.1)).normalize();
    const into = f.dot(n), bend = into / Math.max(0.3, Math.sqrt(1 - into * into)); // (tipped back at the wrist until it lies along the limb)
    f.addScaledVector(n, -into).normalize(); m.arm(i, _t.addScaledVector(f, -0.085), o, -0.6, 0.2, k); m.hand(i, null, k); m.openPalm(i, n, Math.max(-0.9, Math.min(1.1, bend)), k);
  }
  // That hand closed on the roll at angle a round the limb, R from its middle: turned so that the roll lies through his fist
  wind(i, a, R, at, k, over = 0) {
    const m = this.m, o = i ? 1 : -1; this.joints(i, V3a, V3b); const f = V3b.sub(V3a).normalize(), z = V3a.copy(_ax).negate(); f.addScaledVector(z, -f.dot(z)).normalize();
    _q.setFromRotationMatrix(_A.makeBasis(f, z, V3c.crossVectors(f, z)).multiply(GRIPS[i ? 1 : 0]));
    at(_t, a, R).add(V3c.set(-WRIST[0] * o, WRIST[1], WRIST[2]).multiplyScalar(HAND_SIZE).applyQuaternion(_q)); m.arm(i, _t, o, -0.8 + 0.6 * over, 0.15 + 0.2 * over, k); m.hand(i, _q, k); // (over: his elbow out to the side and up, so that the forearm comes down on it from above)
  }

  // Kneel, take the charge from the vest, set it on the ground, press it down and arm the detonator.
  plant(use, k) {
    const m = this.m, t = use.time, c = this.c4, S = SET, end = ease(S.arm + 0.14, S.time - 0.02, t);
    const out = ease(0.32, S.out + 0.12, t), down = ease(S.out + 0.1, S.press - 0.16, t);
    const lean = ease(S.press - 0.14, S.press, t) * (1 - ease(S.press + 0.14, S.press + 0.34, t)); // his weight on it, so that it holds
    // where the charge is, in the body's space: in the vest, at the chest, then on the ground
    _p.set(0.16, 0.72, -0.22).lerp(_e.set(0.02, 0.6, -0.42), out).lerp(_h.set(0.0, 0.03 - 0.012 * lean, -0.5), down);
    c.group.visible = t > 0.34;
    c.group.position.copy(m.toTorso(_c.copy(_p)));
    c.group.quaternion.copy(this.inv);
    c.group.quaternion.multiply(_q.setFromAxisAngle(Y, 0.1 * (1 - down))).multiply(_q.setFromAxisAngle(X, 0.5 * out * (1 - down))); // (a look at it on the way down)
    c.group.scale.setScalar(1 / 0.92);
    // what the timer shows, the switch and the lamp
    let n = 0; for (const [a] of S.keys) if (t >= a) n++;
    c.show(t < S.press + 0.2 ? '' : t < S.keys[0][0] ? '--:--' : n < 5 ? ['--:--', '--:-0', '--:00', '-0:00', '00:09'][n] || '00:09' : '00:09');
    c.cover.rotation.x = -2.0 * ease(S.cover, S.cover + 0.12, t);
    c.led.material = t > S.arm && (t - S.arm < 0.09 || (t > S.arm + 0.16 && t < S.arm + 0.25)) ? c.on : c.off;
    // the right hand: to the pouch, both hands down with it and a push, then a finger from key to key, the cover, the switch
    const k2 = Math.min(1, k * 1.4);
    if (t < 0.34) this.reach(1, m.toTorso(_t.set(0.17, 0.72 + 0.02 * Math.sin(t * 34), -0.2)), 1, -0.7, 0.3, k2);
    else if (t < S.keys[0][0] - 0.2) this.reach(1, m.toTorso(_t.copy(_p).add(_w.set(0.12 - 0.045 * lean, 0.035 + 0.055 * lean, 0.01))), 1, -0.6, 0.4, k2);
    else {
      let q = c.key(S.keys[0][1]), dip = 0; // where the finger is headed: the next thing to press
      for (let i = 0; i < S.keys.length; i++) { const [a, key] = S.keys[i]; if (t > a + 0.05 || i === 0) q = c.key(S.keys[Math.min(i + (t > a + 0.05 ? 1 : 0), S.keys.length - 1)][1]); dip = Math.max(dip, Math.exp(-(((t - a) / 0.045) ** 2))); }
      let x = q[0], y = 0.085, z = q[2]; if (t > S.keys[4][0] + 0.06) { x = 0.037; y = 0.09 + 0.02 * ease(S.cover, S.cover + 0.1, t); z = 0.022 - 0.02 * ease(S.cover, S.cover + 0.1, t) * (1 - ease(S.cover + 0.1, S.arm - 0.02, t)); dip = Math.max(dip, Math.exp(-(((t - S.arm) / 0.05) ** 2))); }
      this.reach(1, m.toTorso(_t.copy(_p).add(_w.set(x + 0.035 + 0.1 * end, y + 0.052 - 0.014 * dip + 0.16 * end, z + 0.075 + 0.05 * end))), 1, -0.5, 0.5, Math.min(1, k * 1.8));
    }
    this.reach(0, m.toTorso(_t.copy(_p).add(_w.set(-0.13 + 0.05 * lean - 0.05 * end, 0.03 + 0.3 * (1 - out) + 0.06 * lean + 0.16 * end, 0.02))), -1, -0.6, 0.4, k2);
    m.head.rotation.x += (-0.5 + 0.35 * down * (1 - end) - m.head.rotation.x) * k;
    m.head.rotation.y += (0.06 - m.head.rotation.y) * k;
  }

  // A tracker beacon (2.4 s): out of the vest, a look at it, set down on the case in front of him at the height of his belt and pressed
  // home; a turn of the ring wakes it.
  beacon(use, k) {
    const m = this.m, t = use.time, out = ease(0.3, 0.8, t), down = ease(0.8, 1.3, t), press = ease(1.32, 1.45, t) * (1 - ease(1.62, 1.8, t)), end = ease(2.12, 2.38, t);
    _p.set(0.16, 1.18, -0.2).lerp(_e.set(0.06, 1.22, -0.4), out).lerp(_h.set(0.04, 1.03 - 0.008 * press, -0.56), down);
    const g = this.tag.group; g.visible = t > 0.28; g.position.copy(m.toTorso(_c.copy(_p))); g.quaternion.copy(this.inv).multiply(_q.setFromAxisAngle(Y, 0.7 * ease(1.75, 2.05, t))).multiply(_q.setFromAxisAngle(X, 0.7 * out * (1 - down))); g.scale.setScalar(1.25 / 0.92); this.tag.blink(t > 2.06 && t % 0.3 < 0.15);
    const k2 = Math.min(1, k * 1.5);
    if (t < 0.28) this.reach(1, m.toTorso(_t.set(0.17, 1.18, -0.18)), 1, -0.7, 0.3, k2); else this.reach(1, m.toTorso(_t.copy(_p).add(_w.set(0.055, 0.075 - 0.02 * press + 0.16 * end, 0.045 + 0.1 * end))), 1, -0.6, 0.4, k2);
    m.head.rotation.x += (-0.42 - m.head.rotation.x) * k; m.head.rotation.y += (0.05 - m.head.rotation.y) * k;
  }

  // The case with the samples (gear.js KIT), wherever it stands: both thumbs on the latches, the lid lifted with both hands; the left
  // hand brings a pouch and holds it open while the right takes the vials by their caps, one by one; the flap down, and away with it.
  samples(use, k) {
    const m = this.m, t = use.time, c = use.box, K = KIT, q = this.pouch, k2 = Math.min(1, k * 1.5);
    const near = (v) => m.toTorso(m.body.worldToLocal(v)), at = (v, x, y, z) => near(c.point(v.set(x, y, z)));
    const vest = m.toTorso(_h.set(-0.15, 1.12, -0.2)), out = ease(K.pouch, K.from + 0.05, t), stow = ease(K.stow, K.time - 0.1, t), shut = ease(K.shut - 0.1, K.shut + 0.1, t);
    const P = at(_p, -0.17, 0.31, 0.25).multiplyScalar(1), H = V3a.copy(vest).lerp(P, out * (1 - stow)); // the pouch
    q.group.visible = t > K.pouch + 0.04 && t < K.time - 0.12; q.group.position.copy(H); q.group.quaternion.copy(this.inv).multiply(_q.setFromAxisAngle(X, 0.28)); q.group.scale.setScalar(1 / 0.92); q.flap.rotation.x = -2.2 * (1 - shut);
    const up = _w.set(0, 1, 0).applyQuaternion(this.inv), back = _u.set(0, 0, 1).applyQuaternion(this.inv), side = _d.set(1, 0, 0).applyQuaternion(this.inv);
    const off = (v, x, y, z) => v.addScaledVector(side, x).addScaledVector(up, y).addScaledVector(back, z);
    const lids = (i, v) => { const o = i ? 1 : -1; if (t < K.lid - 0.06) return off(at(v, o * 0.16, 0.14, 0.2), o * 0.012, 0.03 - 0.02 * ease(K.latch[i ? 0 : 1] - 0.06, K.latch[i ? 0 : 1] + 0.04, t), 0.085); return off(near(c.edge(v, o)), o * 0.012, 0.02, 0.08); };
    // the left: latch, lid, vest, pouch
    lids(0, _t); if (t > K.lid + 0.4) _t.lerp(off(_e.copy(H), -0.095, -0.02, 0.045), ease(K.lid + 0.4, K.pouch + 0.08, t)); this.reach(0, _t, -1, -0.7, 0.3, k2);
    // the right: latch, lid, then to and fro between the foam and the pouch
    const mouth = off(V3b.copy(H), 0.02, 0.15, 0.0), n = Math.min(2, Math.max(0, Math.floor((t - K.from) / K.each))), a = t - K.from - n * K.each, grip = (v) => off(v, 0.03, 0.055, 0.07);
    if (t < K.lid + 0.42) lids(1, _t);
    else if (t < K.from + 3 * K.each) {
      const s = at(V3c, K.slot[n], K.foam + 0.045, K.z), high = off(_c.copy(s), 0, 0.12, 0.02);
      if (a < K.grab) { _t.copy(n || a >= 0 ? (n ? mouth : high) : high).lerp(high, ease(0, 0.14, a)).lerp(s, ease(0.1, K.grab, a)); }
      else { _t.copy(s).lerp(high, ease(K.grab, K.grab + 0.12, a)).lerp(mouth, ease(K.grab + 0.08, K.drop - 0.08, a)); off(_t, 0, -0.085 * ease(K.drop - 0.1, K.drop, a), 0); const v = q.vial[n]; if (a < K.drop) { v.visible = true; v.position.copy(_t); v.quaternion.copy(this.inv); v.scale.setScalar(1 / 0.92); } }
      grip(_t); if (t < K.from) { lids(1, _e); _t.lerp(_e, 1 - ease(K.lid + 0.42, K.from, t)); }
    } else { grip(_t.copy(mouth)); off(_t, 0, -0.06 * shut, 0.02 * shut); _t.lerp(off(m.toTorso(_e.set(0.2, 1.0, -0.3)), 0, 0, 0), ease(K.stow - 0.02, K.time - 0.2, t)); }
    this.reach(1, _t, 1, -0.7, 0.3, k2);
    m.head.rotation.x += (-0.42 + 0.3 * stow - m.head.rotation.x) * k; m.head.rotation.y += ((t > K.from && a > K.grab + 0.1 ? 0.12 : 0) - m.head.rotation.y) * k * 0.6;
  }

  // A fresh plate (3 s): the right hand draws it from the pouch at the hip and brings it up in front of the
  // chest; both hands take it by its top edge, hold it upright over the carrier's opening, and lower it in,
  // top to bottom, until only its top edge shows; a last press seats it and the hands come away.
  plate(use, k) {
    const m = this.m, t = use.t, p = this.plateM, H = 0.155; // half the plate's height
    const draw = ease(0.04, 0.24, t), up = ease(0.24, 0.4, t), lower = ease(0.42, 0.86, t), press = Math.sin(Math.min(1, Math.max(0, (t - 0.86) / 0.07)) * Math.PI), away = ease(0.93, 1, t);
    // where the plate's middle is: heights as on a man standing, carried over to his chest however it is tilted (the carrier goes
    // with it, whether he stands, kneels or leans)
    const chest = (v) => { v.y -= 1.1; return v; };
    const Y0 = 1.335, Z0 = -0.168, top = Y0 + 2 * H + 0.03; // seated in the front pocket (see body.js), and held just over its opening
    _p.set(0.23, 0.95, -0.1)                                     // in the pouch at the right hip
      .lerp(_e.set(0.06, 1.3, -0.46), draw)                      // drawn up in front of the chest
      .lerp(_h.set(0, top, Z0 - 0.02), up);                       // upright over the carrier's opening
    _p.y += (Y0 - top) * lower - 0.012 * press; _p.z += 0.02 * lower;
    p.visible = t > 0.06 && t < 0.93;
    p.position.copy(chest(_c.copy(_p)));
    p.quaternion.setFromAxisAngle(X, -0.35 * (1 - up) * draw); // tipped while drawn, then upright
    p.scale.setScalar(1 / 0.92);
    const k2 = Math.min(1, k * 1.6);
    // right hand: on the plate's side to draw it, then on the top edge; left hand joins on the top edge
    if (t < 0.24) this.reach(1, chest(_t.copy(_p).add(_w.set(0.13, 0.02, 0.01))), 1, -0.7, 0.3, k2);
    else this.reach(1, chest(_t.copy(_p).add(_w.set(0.085, H + 0.015 + 0.08 * away, -0.015 - 0.05 * away))), 1, -0.7, 0.25, k2);
    const join = ease(0.2, 0.34, t);
    _w.set(-0.085, H + 0.015 + 0.08 * away, -0.015 - 0.05 * away);
    _t.set(-0.13, 1.22, -0.3).lerp(_v3.copy(_p).add(_w), join);
    this.reach(0, chest(_t), -1, -0.7, 0.25, k2);
    m.head.rotation.x += (-0.55 + 0.25 * away - m.head.rotation.x) * k; // eyes on it going in
    m.head.rotation.y += (0.05 - m.head.rotation.y) * k;
  }

  // One hand round a cup or a tin whose middle is at C and which stands along A, the palm towards `n`: (all in his chest's space)
  holdRound(i, C, A, n, px, py, pz, k) {
    const m = this.m, I = handInfo('cupR'); _bz.copy(n).addScaledVector(A, -n.dot(A)).normalize(); if (i) _by.crossVectors(_bz, A); else _by.crossVectors(A, _bz); const z = _bz.negate(); _qg.setFromRotationMatrix(_m4.makeBasis(_bx.crossVectors(_by, z), _by, z));
    if (!I || !I.c) { this.reach(i, _g.copy(C).addScaledVector(_by, -0.06).addScaledVector(z, 0.05), px, py, pz, k); return; }
    m.arm(i, _g.copy(C).addScaledVector(A, -0.006).addScaledVector(_by, -I.c[1] * GUN_SIZE).addScaledVector(z, -I.c[2] * GUN_SIZE), px, py, pz, k); m.hand(i, null, k); m.graspWith(i, 'cupR', _qg);
    this.wristAt(i, C).addScaledVector(A, 0.006).addScaledVector(_by, I.c[1] * GUN_SIZE).addScaledVector(z, I.c[2] * GUN_SIZE); // (and the thing is where his hand has got to: it never floats ahead of it)
  }
  wristAt(i, out) { const m = this.m; return out.copy(m.ha[i].position).applyQuaternion(m.el[i].quaternion).add(m.el[i].position).applyQuaternion(m.sh[i].quaternion).add(m.sh[i].position); }
  // The fork held like a pen: its points at `tip`, its handle going off along `way`, his fingers pointing as near as can be along `d`
  holdFork(tip, way, d, px, py, pz, k, hand = true) {
    const m = this.m, I = handInfo('forkR'), F = this.meal.fork; if (hand) { F.visible = true; F.position.copy(tip); _bz.copy(Y).applyQuaternion(this.inv).addScaledVector(way, -way.dot(_bz)).normalize(); F.quaternion.setFromRotationMatrix(_m4.makeBasis(_bx.crossVectors(way, _bz), way, _bz)); }
    if (!I || !I.way) { this.reach(1, _g.copy(tip).addScaledVector(way, 0.15), px, py, pz, k); return; }
    // his hand's own axes, and where they have to be, both built on the fork
    _by.set(0, 1, 0); _bx.fromArray(I.way); _by.addScaledVector(_bx, -_by.dot(_bx)).normalize(); _qg.setFromRotationMatrix(_m4.makeBasis(_bx, _by, _bz.crossVectors(_bx, _by))).invert();
    _by.copy(d).addScaledVector(way, -d.dot(way)).normalize(); _q2.setFromRotationMatrix(_m4.makeBasis(_bx.copy(way), _by, _bz.crossVectors(_bx, _by))); _qg.premultiply(_q2);
    m.arm(1, _g.fromArray(I.c).multiplyScalar(-GUN_SIZE).applyQuaternion(_qg).add(tip).addScaledVector(way, 0.118), px, py, pz, k); m.hand(1, null, k); m.graspWith(1, 'forkR', _qg); if (hand) this.wristAt(1, F.position).add(_g.fromArray(I.c).multiplyScalar(GUN_SIZE).applyQuaternion(_qg)).addScaledVector(way, -0.118);
  }
  // The water in the cup: level in the world, `full` of it (0..1 of the cup's height when it stands), and never over the lip
  pour(full) {
    const g = this.water.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, n = 24, r = CUP.r * 0.955, h = CUP.h / 2, u = _g.set(0, 1, 0).applyQuaternion(this.inv).applyQuaternion(_q2.copy(this.cup.quaternion).invert()), uy = Math.max(0.12, u.y), lo = -h + 0.01; let c = (lo + (2 * h - 0.02) * full) * Math.max(0.2, u.y);
    c = Math.min(c, u.y * h - Math.hypot(u.x, u.z) * r); let any = false; // (the lowest of its lip)
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), y = Math.max(lo, Math.min(h, (c - u.x * x * r - u.z * z * r) / uy)); if (y > lo + 0.001) any = true; P.set([x * r * 0.93, lo, z * r * 0.93], i * 3); P.set([x * r, y, z * r], (i + n) * 3); N.set([x, 0, z], i * 3); N.set([x * 0.5 + u.x, u.y, z * 0.5 + u.z], (i + n) * 3); }
    P.set([0, Math.max(lo, Math.min(h, c / uy)), 0], n * 6); N.set([u.x, u.y, u.z], n * 6); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; this.water.visible = any;
  }
  // The cup held under the spout (or down in the lake) in the right hand, the left at the pump's handle
  fill(use, k) {
    const m = this.m, up = _w.copy(Y).applyQuaternion(this.inv), low = use.low ? 0.42 : 0.86, B = m.toTorso(_c.set(0.12, low, -0.5));
    this.cup.visible = true; this.cup.quaternion.copy(this.inv); this.pour(0.86 * ease(0.15, use.fill, use.time)); this.holdRound(1, B, up, _p.set(-0.75, 0, 0.66), 1, -0.5, 0.1, Math.min(1, k * ease(0, 0.2, use.time) + ease(0.1, 0.5, use.time))); this.cup.position.copy(B); (this.from ||= V()).copy(B);
    const y = use.pump ? 1.02 - 0.2 * Math.sin(use.time / 0.575 * Math.PI) ** 2 : 0.98; this.reach(0, m.toTorso(_e.set(-0.2, y, -0.4)), -1, -0.6, 0.3, k);
    this.nod(-0.5, 0.05, k);
  }
  nod(x, y, k) { const r = this.m.head.rotation; r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.z += (0 - r.z) * k; }
  // Drinking, as it is done: the cup brought up from his chest with the fingers round the front of it, its lip set to his lower lip, then his wrist and
  // elbow come up and tip it, his head hardly going back; held while he swallows, let down again, and lowered
  drink(use, k) {
    if (use.time < use.fill) { this.fill(use, k); return; } // (filled first)
    const s = use.time - use.fill, m = this.m, up = ease(0, 0.85, s) * (1 - ease(2.4, 3.0, s)), tip = ease(0.8, 1.75, s) * (1 - ease(2.15, 2.6, s)), at = 1 - ease(2.0, 2.25, s), gulp = Math.sin(s * Math.PI * 2 / 0.42) * ease(1.15, 1.3, s) * at;
    this.nod(-0.34 * (1 - up) - 0.06 + 0.3 * tip + gulp * 0.012, 0, k);
    const go = ease(0, 0.5, s), mouth = _c.copy(LIPS).applyQuaternion(m.head.quaternion).add(m.head.position), tilt = 0.42 * up + 0.98 * tip, q = _q.setFromAxisAngle(X, tilt), A = _ax.copy(Y).applyQuaternion(q);
    const C = _h.set(0, CUP.h / 2 - 0.004, CUP.r).applyQuaternion(q).negate().add(mouth); C.lerp(_e.set(0.05, 0.25, -0.36), 1 - up); if (go < 1 && this.from) C.lerp(this.from, 1 - go);
    this.cup.visible = true; this.cup.position.copy(C); this.cup.quaternion.copy(q); this.pour(mix(0.86, 0.1, ease(1.0, 2.1, s)));
    this.holdRound(1, C, A, _p.set(mix(-0.75, -0.5, go), 0, mix(0.66, 0.86, go)).applyQuaternion(q), 1, mix(-0.5, -0.85 + 0.3 * tip, go), mix(0.1, 0.25 - 0.2 * tip, go), 1); this.cup.position.copy(C);
    this.reach(0, _t.set(-0.27, -0.1, -0.07), -1, -0.5, 0.5, k * 0.4 * ease(0, 0.35, s)); // (the other arm just hangs)
  }
  // Out of a tin with a fork: the tin brought up in his left hand, the ring pulled and the lid peeled back until it stands at his left; the fork out of a
  // pouch; then dug in, turned level with a piece on it, up to his mouth from the side while his chin lifts a little to meet it, drawn out, and down again
  eat(use, k) {
    const m = this.m, s = use.time, T = this.meal, a = (s - FIRST) < 0 ? 0 : ((s - FIRST) / BITE) % 1, on = s >= FIRST - 0.2, up = s < FIRST ? 0 : ease(0.27, 0.5, a) * (1 - ease(0.68, 0.95, a)), flat = s < FIRST ? 0 : ease(0.13, 0.32, a) * (1 - ease(0.74, 0.97, a)), dig = s < FIRST ? 0 : Math.sin(Math.min(1, a / 0.24) * Math.PI);
    const chew = s < FIRST ? 0 : ease(0.7, 0.78, a) + (s > FIRST + BITE ? 1 - ease(0.2, 0.3, a) : 0), peel = ease(0.6, 1.0, s), kk = Math.min(1, k + ease(0.05, 0.35, s));
    this.nod(-0.44 + 0.24 * up + 0.02 * chew * Math.sin(s * 13), 0.05 * (1 - up), k);
    const mouth = _c.copy(LIPS).applyQuaternion(m.head.quaternion).add(m.head.position), tin = _e.set(-0.06, 0.235 + 0.02 * up, -0.345).lerp(_v3.set(-0.1, 0.02, -0.42), 1 - ease(0, 0.45, s)), A = _ax.copy(Y).applyQuaternion(this.inv); A.applyAxisAngle(X, 0.12).normalize();
    T.tin.visible = true; T.tin.quaternion.setFromUnitVectors(Y, A); this.peel(peel);
    this.holdRound(0, _t.copy(tin), A, _p.set(0.55, 0, 0.83), -1, -0.8, 0.25, kk); T.tin.position.copy(tin.copy(_t));
    const top = _h.copy(tin).addScaledVector(A, TIN / 2);
    if (!on) { // the ring: caught, pulled over to his left; then his hand down to the pouch for the fork
      const go = ease(0.8, 1.05, s), w = V3a.set(0.5, 0.8, 0.3).normalize(), r = CUP.r * 1.8, e = peel * 1.75, p = _w.copy(top).add(V3b.set(-CUP.r + Math.cos(e) * r, Math.sin(e) * r + 0.006, 0)); p.addScaledVector(w, -0.118).lerp(V3b.set(0.12, 0.1, -0.24), go); this.holdFork(p, w, V3b.set(-0.65, -0.5, -0.4).normalize(), 1, -0.75, 0.3, kk, s > 1.0); return;
    }
    const out = 1 - ease(FIRST - 0.2, FIRST, s), way = V3a.set(0.5, 0.82, 0.26).normalize().lerp(V3b.set(0.86, 0.3, -0.12).normalize(), flat).lerp(V3b.set(0.8, -0.06, -0.55).normalize(), up).normalize(), pick = _w.copy(top); pick.y += -0.024 - 0.012 * dig + 0.05 * flat; pick.x += 0.008 * Math.sin(dig * 3) + 0.012 * flat; pick.lerp(V3b.set(0.12, 0.1, -0.24), out);
    const tip = pick.lerp(mouth, up).addScaledVector(way, 0.05 * ease(0.62, 0.72, a) * up - 0.012 * up * (1 - ease(0.62, 0.72, a))); this.bite.visible = s > FIRST && a > 0.17 && a < 0.62;
    this.holdFork(tip, way, V3b.set(-0.65, -0.5, -0.4).lerp(V3c.set(-0.55, 0.75, -0.1), Math.max(up, flat * 0.4)).normalize(), 1, -0.75 + 0.2 * up, 0.3 - 0.1 * up, kk);
  }
  // The lid, bent as it is peeled: what is already off stands up, the rest still lies on the tin
  peel(k) {
    if (this.peeled === k) return; this.peeled = k; const P = this.lidGeo.attributes.position, B = this.lidAt, L = CUP.r * 1.95, e = 1.75 * k, bend = (x, y) => { const u = Math.max(0, Math.min(1, x / L)), a = e * (0.72 + 0.28 * u); return [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y]; };
    for (let i = 0; i < P.count; i++) { const [x, y] = bend(B[i * 3], B[i * 3 + 1]); P.setXYZ(i, x, y, B[i * 3 + 2]); } P.needsUpdate = true; this.lidGeo.computeVertexNormals(); const [x, y] = bend(CUP.r * 1.72, 0.003); this.ring.position.set(x, y, 0); this.ring.rotation.z = e;
  }

  // Working a padlock open: both hands on it, the right twisting and levering with a small tool.
  cut(use, k) {
    // the jaws set on the shackle, shifted for a better bite, then the handles forced together, shaking, until it gives
    const m = this.m, t = use.time, shut = ease(1.35, 2.55, t), j = 0.075 * (1 - shut) + Math.sin(t * 46) * 0.004 * shut + (t > 0.85 && t < 1.05 ? 0.02 : 0), lever = shut * 0.035;
    this.reach(0, _t.set(-0.02, 0.2, -0.5), -1, -0.6, 0.3, k);
    this.reach(1, _t.set(0.07 + j, 0.21 - lever, -0.49), 1, -0.7, 0.3, k);
    m.head.rotation.x += (-0.35 - m.head.rotation.x) * k;
    m.head.rotation.y += (-0.1 - m.head.rotation.y) * k;
  }

  // Through a fence (wirecut.js): the cutters in his right hand go up it link by link, squeezed at each, the left holds the wire beside them
  // apart; then they are down, and both hands push the flaps through and to the sides.
  fence(use, k) {
    const m = this.m, C = this.cutters, f = use.fold, k2 = Math.min(1, k * 1.4), at = m.toTorso(m.body.worldToLocal(_p.copy(use.at)));
    const up = _w.set(0, 1, 0).applyQuaternion(this.inv), back = _u.set(0, 0, 1).applyQuaternion(this.inv), side = _d.set(1, 0, 0).applyQuaternion(this.inv), off = (v, x, y, z) => v.addScaledVector(side, x).addScaledVector(up, y).addScaledVector(back, z);
    const hold = off(_h.copy(at), 0.035, -0.02, 0.215), mid = off(_c.copy(_t.set(0, 1.12, -0.42)).copy(m.toTorso(_t.set(0, 1.12, -0.42))), 0, 0, 0); // (his fist round the grips; chest high in front of him)
    if (f > 0) hold.lerp(off(_e.copy(mid), 0.12 + 0.24 * f, 0.02, -0.1 * f), Math.min(1, f * 1.6));
    this.reach(1, hold, 1, -0.75, 0.35, k2);
    const l = off(_t.copy(at), -0.1, -0.1, 0.075); if (f > 0) l.lerp(off(_e.copy(mid), -0.12 - 0.24 * f, 0.02, -0.1 * f), Math.min(1, f * 1.6)); this.reach(0, l, -1, -0.75, 0.35, k2);
    const g = C.group; g.visible = f < 0.25; m.toTorso && this.joints(1, _e1, _e2); // where the hand really came to
    g.position.copy(_e2).addScaledVector(back, -0.055).addScaledVector(up, 0.01); g.quaternion.copy(this.inv).multiply(_q.setFromAxisAngle(X, -1.28)); g.scale.setScalar(1 / 0.92); C.squeeze(use.bite);
    const nod = Math.max(-0.5, Math.min(0.25, (at.y - 0.55) * 0.9)); m.head.rotation.x += (nod - m.head.rotation.x) * k; m.head.rotation.y += (0.05 - m.head.rotation.y) * k;
  }

  // The recon drone: out of the pouch onto the right palm, the left hand swings each arm out,
  // a toss upwards; and back again: caught, arms folded in, into the pouch.
  fly(use, k) {
    const m = this.m, t = use.time, H = _c.set(0.1, 0.32, -0.38), hip = _w.set(0.24, -0.05, -0.08);
    const k2 = Math.min(1, k * 1.5);
    const ARM = [[-0.11, -0.13], [0.11, -0.13], [-0.11, 0.05], [0.11, 0.05]];
    let r = _t, l = _p, look = -0.45, side = 0, armI = -1, px = 1, py = -0.8, pz = 0.3;
    const UPR = _u.set(0.035, 0.605, -0.08).applyQuaternion(this.inv).add(_v3.copy(m.sh[1].position)); // the arm straight up to the sky however he crouches or lies, the elbow only just bent
    const flat = m.flatK && m.proneT > 0 ? m.flatK : 0; if (flat) H.lerp(_h.set(-0.12, 0.13, -0.42).applyQuaternion(this.inv).add(_v3.copy(m.sh[1].position)), flat); // lying down: out in front of his face, clear of the ground
    // Lying down, the sky is behind his back and no arm goes there: the elbow stays on the ground ahead of the shoulder and
    // only the forearm stands up from it. (from: metres from a shoulder, as he lies: right, up, back)
    const from = (i, x, y, z, v) => v.set(x, y, z).applyQuaternion(this.inv).add(_v3.copy(m.sh[i].position)), mid = V3a.set(0.27, 0.5, -0.46), low = V3b.set(0.24, 0.55, -0.45), toss = V3c.set(0.12, 0.66, -0.46);
    if (flat) { UPR.lerp(from(1, 0.1, 0.1, -0.29, _h), flat); mid.lerp(from(1, 0.2, -0.1, -0.24, _h), flat); low.lerp(from(1, 0, 0.14, -0.38, _h), flat); toss.lerp(from(1, 0, 0.26, -0.42, _h), flat); }
    if (use.stage === 'deploy') {
      if (t < 0.35) r.copy(hip).lerp(H, ease(0, 0.35, t));
      else if (t < 1.15) r.copy(H);
      else if (t < 1.3) r.copy(H).lerp(toss, ease(1.15, 1.3, t));
      else r.copy(toss).lerp(hip, ease(1.3, 1.75, t));
      const f = (t - 0.4) / 0.7;
      if (t > 0.3 && f < 1.02) armI = Math.min(3, Math.max(0, Math.floor(f / 0.1875)));
      look = t < 1.15 ? -0.5 : 0.25 + 0.3 * ease(1.3, 2.0, t);
    } else if (use.stage === 'catch') { // up it goes, out in front of him and over, and there it waits, never quite still
      const a = ease(0, 0.42, t), b = ease(0.26, 0.85, t), s = Math.min(1, t);
      r.copy(hip).lerp(mid, a).lerp(UPR, b); r.x += Math.sin(t * 1.3) * 0.007 * s; r.z += Math.sin(t * 0.9 + 1) * 0.01 * s; r.y += Math.sin(t * 1.7) * 0.004 * s;
      px = 1; py = -0.8 + 0.7 * b; pz = 0.3 - 0.9 * b; look = use.up; side = use.side;
    } else {
      const t0 = t; { const t = t0 - 0.45; // (caught: down in front of him first)
      if (t < 0) { const q = ease(-0.45, 0, t); r.copy(UPR).lerp(low, ease(0, 0.6, q)).lerp(H, ease(0.45, 1, q)); py = -0.8 * q; pz = -0.6 + 0.9 * q; }
      else if (t < 0.8) r.copy(H);
      else r.copy(H).lerp(hip, ease(0.8, 0.95, t));
      const f = (t - 0.25) / 0.55;
      if (f > -0.05 && f < 1) armI = 3 - Math.min(3, Math.max(0, Math.floor(f / 0.25)));
      look = t < -0.2 ? 0.5 : -0.5; }
    }
    if (flat && use.stage !== 'catch') look += 0.75 * flat; // (chin up off the ground)
    if (flat) { _pf.set(0.25, -1, -0.35).applyQuaternion(this.inv); px += (_pf.x - px) * flat; py += (_pf.y - py) * flat; pz += (_pf.z - pz) * flat; } // the elbow down on the ground
    this.reach(1, r, px, py, pz, k2);
    if (armI >= 0) { const a = ARM[armI]; l.copy(H).add(_e.set(a[0] - 0.02, 0.07, a[1])); }
    else { l.set(-0.24, -0.08, -0.06); if (flat) l.lerp(from(0, 0.13, -0.21, -0.27, _h), flat); }
    if (flat) _pf.set(-0.7, -0.6, 0.2).applyQuaternion(this.inv); this.reach(0, l, -1 + (_pf.x + 1) * flat, -0.7 + (_pf.y + 0.7) * flat, 0.3 + (_pf.z - 0.3) * flat, k2);
    m.head.rotation.x += (look - m.head.rotation.x) * k;
    m.head.rotation.y += (side - m.head.rotation.y) * k;
  }

  // Take the phone off the chest plate, hold it in both hands and watch the download.
  call(use, k) {
    const m = this.m, t = use.t, p = this.phone;
    const up = ease(0.0, 0.12, t) * (1 - ease(0.94, 1, t));
    p.group.visible = true;
    p.group.position.set(0.02, 0.27, -0.19).lerp(_e.set(0.0, 0.37, -0.4), up);
    p.group.quaternion.setFromAxisAngle(X, -0.2 - 0.6 * up);
    p.group.scale.setScalar(1.3);
    p.bar.scale.x = Math.max(0.02, Math.min(1, (t - 0.08) / 0.9));
    // the thumb comes down on the screen at each of the taps that are heard
    let tap = 0; for (const a of TAPS) tap = Math.max(tap, Math.exp(-(((use.time - a) / 0.055) ** 2))); tap *= 0.017 * up;
    for (const i of [0, 1]) {
      const o = i ? 1 : -1;
      _t.set(o * 0.06, -0.12, -0.02).applyQuaternion(p.group.quaternion).add(p.group.position);
      if (i) _t.y -= tap;
      this.reach(i, _t, o * 0.9, -0.8, 0.2, k);
    }
    m.head.rotation.x += (-0.5 - m.head.rotation.x) * k;
    m.head.rotation.y += (0 - m.head.rotation.y) * k;
  }
}
