// Off the bench of the helicopter and under his canopy, as one movement: he looks round for the pilot and gives him a thumbs-up, takes hold of the
// plank, shuffles forward and shoves himself off it; tips over onto his belly while he turns; reaches round behind him for the handle low on the
// side of his pack and hauls it out; the little pilot chute goes up on its line, and the canopy it brings swings him upright under it.
// Every joint goes along curves through the places below, which run on through the moment he lets go and the moment it opens: nothing is
// switched from one pose into another. (ship.js flies him in; player.js updateChute moves him; character.js asks here for his pose.)
import * as THREE from 'three';
import { dress } from './surface.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
export const ease = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); }; // (starts and stops with no jerk at all)
// Smoothly through the places, still at both ends, never past one where it turns
export function along(keys, t, out = []) {
  const n = keys.length, m = keys[0].length - 1; let i = 0; if (t <= keys[0][0]) t = keys[0][0]; if (t >= keys[n - 1][0]) t = keys[n - 1][0]; while (i < n - 2 && keys[i + 1][0] <= t) i++;
  const A = keys[i], B = keys[i + 1], d = B[0] - A[0], u = (t - A[0]) / d, u2 = u * u, u3 = u2 * u;
  for (let c = 1; c <= m; c++) {
    const s = (B[c] - A[c]) / d, sl = (j) => (j < 0 || j > n - 2 ? 0 : (keys[j + 1][c] - keys[j][c]) / (keys[j + 1][0] - keys[j][0])), way = (x, y) => (x * y <= 0 ? 0 : 2 * x * y / (x + y));
    out[c - 1] = (2 * u3 - 3 * u2 + 1) * A[c] + (u3 - 2 * u2 + u) * d * way(sl(i - 1), s) + (3 * u2 - 2 * u3) * B[c] + (u3 - u2) * d * way(s, sl(i + 1));
  }
  return out;
}

export const PULL = 0.95; // seconds from his hand setting off for the handle until the canopy catches the air
const SHOVE = 0.5, GRIP = 0.44, HAUL = 0.54, LET = 0.8, DONE = 1.35; // how long he slides off the plank; his hand on the handle, hauling, letting go of it; hung under the canopy
const HANDLE = V3(0.163, 0.1, 0.235), PIN = V3(0.12, 0.1, 0.3); // low on the right side of his pack, in his chest's space; where the line comes out of it

// t: seconds from the push; less than nothing on the bench. hips x y z, turned x y z; chest x y z; head up and down, and to the left
const TRUNK = [
  [-3.6, 0, 0.43, 0.06, 0, 0, 0, -0.1, 0, 0, -0.3, 0.1], [-2.75, 0, 0.43, 0.06, 0, 0, 0, -0.12, 0.04, 0, -0.34, 0.22], [-2.2, 0, 0.43, 0.06, 0, -0.12, 0, -0.07, -0.3, 0.02, -0.06, -1.0],
  [-1.85, 0, 0.43, 0.06, 0, -0.2, -0.02, -0.05, -0.52, 0.04, 0.03, -1.62], [-1.5, 0, 0.43, 0.06, 0, -0.2, -0.02, -0.08, -0.54, 0.04, -0.13, -1.66], [-1.2, 0, 0.43, 0.06, 0, -0.19, -0.02, -0.06, -0.5, 0.04, 0.02, -1.6],
  [-0.72, 0, 0.43, 0.05, -0.04, -0.02, 0, -0.2, -0.04, 0, -0.42, -0.18], [-0.38, 0, 0.42, 0.05, -0.1, 0, 0, -0.4, 0, 0, -0.55, 0.0], [-0.08, 0, 0.5, 0.01, -0.12, 0.02, 0, -0.34, 0.03, 0, -0.42, 0.04],
  [0.22, 0, 0.7, 0, -0.3, 0.05, 0.05, -0.2, 0.05, 0.02, -0.3, 0.05], [0.6, 0, 0.92, 0, -0.86, 0.02, 0.07, 0.04, 0.03, 0.02, -0.38, 0], [1.05, 0, 1.0, 0, -1.3, 0, -0.03, 0.26, 0, 0, -0.5, 0], [1.4, 0, 1.0, 0, -1.35, 0, 0, 0.3, 0, 0, -0.5, 0]];
// thigh forward, out to the side, knee, ankle (the left; the right goes its own way a little)
const LEG = [
  [-3.6, 1.34, 0.07, -1.32, -0.25], [-0.72, 1.32, 0.07, -1.34, -0.25], [-0.38, 1.24, 0.1, -1.62, -0.1], [-0.05, 0.92, 0.1, -1.0, -0.45], [0.2, 0.5, 0.12, -0.42, -0.65], [0.55, 0.24, 0.24, -0.55, -0.65], [0.95, 0.16, 0.33, -1.0, -0.6], [1.35, 0.15, 0.32, -1.1, -0.6]];
// his wrists, in the space of his chest, once he is off it; the right one, and the left as in a mirror
const FLY = [[0, 0.36, -0.06, 0.04], [0.28, 0.55, 0.1, 0.02], [0.62, 0.66, 0.36, -0.1], [1.05, 0.62, 0.62, -0.12]];
const THUMB = [[-2.15, 0], [-1.72, 1], [-1.02, 1], [-0.6, 0]], SIGN = [[-2.15, 0.27, 0.24, -0.3], [-1.78, 0.31, 0.4, -0.38], [-1.6, 0.31, 0.37, -0.43], [-1.42, 0.31, 0.38, -0.4], [-1.02, 0.31, 0.375, -0.4], [-0.6, 0.29, 0.2, -0.3]]; // how far his hand is off the plank and up to the pilot; where it is held
// q: seconds from the moment he goes for the handle. The right hand sweeps back along his side, closes, hauls; the left goes out ahead of his face to keep him level
const REACH = [[0, 0.62, 0.62, -0.12], [0.2, 0.55, 0.3, 0.06], [0.38, 0.33, 0.1, 0.24], [GRIP, 0.262, 0.085, 0.235], [HAUL, 0.264, 0.085, 0.228], [0.66, 0.46, 0.09, 0.12], [0.8, 0.7, 0.26, 0.0], [0.95, 0.67, 0.44, -0.08]];
const AHEAD = [[0, 0.62, 0.62, -0.12], [0.36, 0.22, 0.76, -0.34], [0.62, 0.22, 0.76, -0.34], [0.95, 0.42, 0.66, -0.24]];
const TWIST = [[0, 0, 0, 0, 0], [0.38, -0.3, 0.1, 0.1, -0.62], [HAUL, -0.34, 0.11, 0.1, -0.66], [0.78, 0.1, -0.04, -0.03, -0.3], [0.95, 0, 0, 0, 0]]; // chest round to the right and over, hips, head to that side
// o: seconds from the canopy catching. Stopped by his shoulders, his legs swing down and through ahead of him, back, and he hangs
const HUNG = [[0, 0, 1.0, 0, -1.35, 0, 0, 0.3, 0, 0, -0.5, 0], [0.2, 0, 0.99, 0, -0.82, 0.02, 0.03, 0.12, 0.02, 0, -0.42, 0], [0.5, 0, 0.98, 0, 0.3, 0.02, 0.02, -0.2, 0, 0, -0.3, 0], [0.88, 0, 0.98, 0, 0.03, 0, -0.01, -0.02, 0, 0, 0.12, 0], [DONE, 0, 0.98, 0, 0.12, 0, 0, -0.05, 0, 0, -0.15, 0]];
const SWING = [[0, 0.15, 0.32, -1.1, -0.6], [0.22, 0.34, 0.26, -1.0, -0.6], [0.52, 0.62, 0.13, -0.62, -0.3], [0.9, -0.2, 0.07, -0.42, -0.45], [DONE, -0.12, 0.06, -0.35, -0.4]];
const UPTO = [[0, 0.67, 0.44, -0.08], [0.24, 0.5, 0.24, -0.2], [0.56, 0.33, 0.68, -0.27], [0.92, 0.28, 0.96, -0.04], [DONE, 0.28, 0.96, -0.04]], UPTO2 = [[0, 0.42, 0.66, -0.24], [0.24, 0.42, 0.36, -0.28], [0.52, 0.33, 0.74, -0.27], [0.84, 0.28, 0.96, -0.04], [DONE, 0.28, 0.96, -0.04]];

const PALM = V3(-1, 0, -0.12), _m = new THREE.Matrix4(), _x = V3(), _y = V3(), _z = V3();
// the middle of what his closed right hand holds, his wrist being at w (his chest's space); _y, _z: along his fingers' knuckles, and out of his palm
const inFist = (m, w, to) => { m.along(1, _x); _z.copy(PALM).addScaledVector(_x, -PALM.dot(_x)).normalize(); _y.crossVectors(_x, _z).normalize(); return to.copy(w).addScaledVector(_x, 0.083).addScaledVector(_z, 0.03); };
const _a = V3(), _b = V3(), _n = V3(), _d = V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), T = [], L = [], X = [], Y = V3(0, 1, 0);
const PILOT_LOOK = [[-2.4, 0.2, 0], [-1.95, 1.2, 0], [-1.45, 1.22, 0], [-1.28, 1.2, -0.3], [-1.08, 1.2, 0.04], [-0.75, 0.9, 0], [-0.3, 0, 0]];
export const pilotLook = (t) => along(PILOT_LOOK, t, X); // (he looks round to him, nods, and goes back to his flying)
// How far off his place on the plank he has slid by then: out over the side, and up. It ends at the speed he leaves with
export const PUSH = { out: 1.7, up: -0.5 };
export function slid(t) { const u = clamp(t + SHOVE, 0, SHOVE); return [PUSH.out * u * u / (2 * SHOVE), u * u - 2 * u * u * u]; }
// He faces out over the side as he goes, and has come round to where he is headed by the time he is flat: this much of the way
export const round = (t) => ease(0.05, 1.55, t);

// The view starts close in front of him, a little to his right, where his hand and the pilot are both to be seen, and glides round past his back to his right shoulder, where the pull is seen, and comes in behind him under the canopy: how far round it is from where he looks
export const VIEW = -0.45, swing = (view, t) => along([[-0.8, view], [1.45, 0.75], [1.95, 0.8], [3.7, 0]], t, X)[0];

export class Jump {
  constructor(t) { this.t = t; this.pull = -1; this.open = -1; this.age = 0; this.w = Math.random() * 9; this.kit = null; this.last = {}; }
  // The canopy came before he was flat, or before his hand had got to the handle: out of the pose he was in by then, not out of the one he should have been in
  from0(id, v) { if (this.open < 0) { const l = this.last[id] || (this.last[id] = []); for (let c = 0; c < v.length; c++) l[c] = v[c]; } else if (this.early && this.last[id]) { const k = ease(0, 0.45, this.open), l = this.last[id]; for (let c = 0; c < v.length; c++) v[c] = lerp(l[c], v[c], k); } return v; }
  opened() { this.early = this.t < 1.7 || this.pull < PULL; this.open = 0; this.pull = PULL; }
  step(dt) { this.t += dt; this.age += dt; this.w += dt; if (this.pull >= 0) this.pull += dt; if (this.open >= 0) this.open += dt; }
  get done() { return this.open > DONE; }
  // the wind on him, and how hard it blows by now
  get gust() { return clamp(this.t / 1.2, 0, 1) * (this.open >= 0 ? 1 - ease(0, 0.5, this.open) : 1); }
  trunk() {
    const o = this.open, g = this.gust, w = this.w; along(o >= 0 ? HUNG : TRUNK, o >= 0 ? o : this.t, T);
    if (this.pull >= 0 && o < 0) { along(TWIST, this.pull, X); T[7] += X[0]; T[8] += X[1]; T[5] += X[2]; T[10] += X[3]; }
    if (this.t < 0) { T[6] += Math.sin(w * 1.7) * 0.012; T[8] += Math.sin(w * 1.1) * 0.015; } // (the machine under him is never quite still)
    T[6] += g * Math.sin(w * 13) * 0.008; T[5] += g * Math.sin(w * 2.1) * 0.025; T[1] += g * Math.sin(w * 17) * 0.003; return this.from0('t', T);
  }
  legs(m) {
    for (const i of [0, 1]) {
      const l = m.legs[i], o = i ? 1 : -1, r = i ? 0.05 : 0; along(this.open >= 0 ? SWING : LEG, this.open >= 0 ? this.open - r : this.t - r, L);
      if (this.open >= 0) { const k = ease(0.5, DONE, this.open); L[0] -= i * 0.1 * k; L[2] -= i * 0.12 * k; }
      const idle = this.t < 0 ? 1 - ease(-0.8, -0.4, this.t) : 0, g = this.gust; L[0] += g * Math.sin(this.w * 11 + i * 2) * 0.012; L[2] += idle * Math.sin(this.w * 1.9 + i * 1.7) * 0.07 + g * Math.sin(this.w * 9 + i) * 0.03; // (boots swinging over the drop, then shaken by the wind)
      this.from0('l' + i, L); l.q.setFromEuler(_e.set(L[0], 0, o * L[1])); l.knee = L[2]; l.ankle = L[3];
    }
  }
  arms(m) {
    const t = this.t, q = this.pull, op = this.open, g = this.gust; let sign = 0;
    for (const i of [0, 1]) {
      const o = i ? 1 : -1, late = i ? 0.04 : 0; let px = o, py = 0.2, pz = 0.4, flat = 0;
      if (op >= 0) { along(i ? UPTO : UPTO2, op, L); _a.set(o * L[0], L[1], L[2]); const k = ease(0.15, 0.7, op); const e = ease(0, 0.18, op); py = lerp(lerp(0.2, -0.5, e), -0.2, k); pz = lerp(lerp(0.4, 0.8, e), -0.5, k); flat = op < (i ? 0.02 : 0.42) ? 1 : 0; }
      else if (q >= 0) { along(i ? REACH : AHEAD, q, L); _a.set(o * L[0], L[1], L[2]); if (i) { const k = ease(0.08, 0.38, q) * (1 - ease(0.6, 0.85, q)); px = lerp(1, 1.5, k); py = lerp(0.2, -0.05, k); pz = lerp(0.4, 1.0, k); } flat = i ? (q < 0.3 || q > LET + 0.03 ? 1 : 0) : 1; }
      else {
        // on the edge of the plank beside his thighs, and there they stay as he slides off it, until his arms are straight and they come away
        const s = slid(t), off = ease(-0.06, 0.26, t - late); _a.set(o * 0.3, 0.44 - s[1] / 0.92, -0.1 + s[0] / 0.92); m.toTorso(_a);
        if (i && t < -0.5) { const u = along(THUMB, t, X)[0]; along(SIGN, t, L); _a.lerp(_b.set(L[0], L[1], L[2]), u); sign = u; px = 0.5; py = lerp(-0.5, -1, u); pz = lerp(0.9, 0.3, u); } else { const k = ease(0.45, 1.05, t); px = o * lerp(0.5, 1, k); py = lerp(-0.5, 0.2, k); pz = lerp(0.9, 0.4, k); } // (elbows behind him and low at first, his hands out to feel for the air)
        if (off > 0) { along(FLY, t - late, L); _a.lerp(_b.set(o * L[0], L[1], L[2]), off); } flat = t > 0.2 + late * 2 ? 1 : 0;
      }
      _a.y += g * Math.sin(this.w * 12 + i * 2.4) * 0.006; _a.z += g * Math.sin(this.w * 15 + i) * 0.006;
      X.length = 3; _a.fromArray(this.from0('a' + i, _a.toArray(X))); m.arm(i, _a, px, py, pz, 1);
      const back = i && q >= 0 && op < 0 ? ease(0.05, 0.28, q) * (1 - ease(LET, PULL, q)) : 0; // his palm turned in to the pack
      if (back) { const w = ease(0.16, GRIP, q) * (1 - ease(HAUL - 0.04, HAUL + 0.14, q)); if (w) { _b.copy(_a); for (let n = 0; n < 3; n++) { inFist(m, _b, _d); _b.add(_d.negate().add(HANDLE)); m.arm(i, _d.copy(_a).lerp(_b, w), px, py, pz, 1); } } } // (the handle ends up right inside his fingers)
      if (back && !flat) m.fistTo(1, _n.copy(PALM)); else m.hand(i, null, 1);
      if (i && sign > 0.55) m.thumbUp(_d.set(-0.12, 0.2, -1).applyAxisAngle(Y, 0.1)); else if (flat) m.openPalm(i, _n.set(0, 0.05, -1).lerp(PALM, back).normalize(), 0.15 * (1 - back), 1); // (flat on the air)
    }
  }
  // The handle on his pack, in his fist, let go; the pilot chute on its line. at: the group it is all drawn in (the world's own space)
  gear(m, scene) {
    if (!this.kit) this.kit = kitOf(); const K = this.kit, q = this.pull; if (K.all.parent !== scene) scene.add(K.all); if (K.grip.parent !== m.torso) m.torso.add(K.grip);
    const held = q >= GRIP + 0.03, k = held ? ease(GRIP + 0.03, HAUL + 0.02, q) : 0; K.grip.visible = this.open < 0 && q < LET; m.root.updateMatrixWorld(true);
    m.ha[1].getWorldPosition(_a); m.torso.worldToLocal(_a); inFist(m, _b.copy(_a), _a);
    K.grip.quaternion.identity().slerp(_q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)), k); K.grip.position.copy(HANDLE).lerp(_a, k); if (q >= 0 && q < LET) this.from = m.torso.localToWorld(_b.copy(K.grip.position)).sub(m.root.position).toArray();
    const root = m.torso.localToWorld(_b.copy(PIN)), out = this.from && q >= HAUL && this.open < 0.7; K.line.visible = out; K.chute.visible = out && q >= LET - 0.06 && this.open < 0.7;
    if (!out) return;
    if (q < LET) m.torso.localToWorld(_a.copy(K.grip.position)); // from the pack to his hand
    else { const s = q - LET, up = (3.4 * ease(-0.05, 0.42, s) + 0.5 * s) * (1 - 0.35 * ease(0.25, 0.7, this.open)); _a.fromArray(this.from).add(m.root.position); _a.x += Math.sin(s * 9) * 0.06; _a.y += up; _a.lerp(_d.copy(root).setY(root.y + up), ease(0, 0.4, s)); } // caught by the air, and off up over his back
    K.chute.position.copy(_a); const fill = ease(LET - 0.06, LET + 0.16, q) * (1 - ease(0.35, 0.7, this.open)); K.chute.scale.set(0.12 + 0.88 * fill, 0.45 + 0.55 * fill, 0.12 + 0.88 * fill).multiplyScalar(this.open >= 0 ? Math.max(0.001, fill) : 1); K.chute.rotation.y = this.w * 3;
    _d.subVectors(_a, root); const l = Math.max(0.01, _d.length()); K.line.position.copy(root).addScaledVector(_d, 0.5); K.line.scale.set(1, l, 1); K.line.quaternion.setFromUnitVectors(Y, _d.divideScalar(l));
  }
  end() { if (this.kit) { this.kit.all.removeFromParent(); this.kit.grip.removeFromParent(); } }
}
// Its few small things: a webbing handle, a line, and a pilot chute the size of a dinner table. Made once
let KIT = null;
function kitOf() {
  if (KIT) return KIT; const web = dress(new THREE.MeshLambertMaterial({ color: '#6b5330' }), 'cloth', { tile: 0.12 }), cloth = dress(new THREE.MeshLambertMaterial({ color: '#59614c', side: THREE.DoubleSide }), 'cloth', { tile: 0.3 }), cord = new THREE.MeshLambertMaterial({ color: '#7d7b68' });
  const grip = new THREE.Group(), bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.085, 4, 10), web), tab = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.05, 0.03), web); tab.position.set(-0.012, 0, 0.012); grip.add(bar, tab); for (const m of grip.children) m.castShadow = true;
  const all = new THREE.Group(), line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 5), cord), P = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 0.56; P.push(new THREE.Vector2(Math.sin(a) * 0.4, 0.34 + Math.cos(a) * 0.28)); }
  const chute = new THREE.Group(), dome = new THREE.Mesh(new THREE.LatheGeometry(P, 14), cloth); chute.add(dome); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, l = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.5, 3), cord), to = V3(Math.cos(a) * 0.39, 0.29, Math.sin(a) * 0.39); l.scale.y = to.length() / 0.5; l.position.copy(to).multiplyScalar(0.5); l.quaternion.setFromUnitVectors(Y, to.normalize()); chute.add(l); }
  all.add(line, chute); return (KIT = { grip, all, line, chute });
}
// for the shaders to be made ready ahead (main.js)
export const jumpKit = () => { const k = kitOf(), g = new THREE.Group(); for (const o of [k.grip, k.line, k.chute]) g.add(o.clone()); return g; };
