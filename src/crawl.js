// The high crawl: chest up off the ground on the forearms, belly just clear, knees and boots on the ground. One hand goes out
// ahead and is planted, the elbow comes down behind it and the body is hauled up past it while the opposite leg, drawn up beside
// him, pushes; then the other pair. What is on the ground stays where it was put: hands and boots are moved back under him just as
// fast as he gets along, and elbows and knees are found from there, never into the ground.
import * as THREE from 'three';

export const CYCLE = 1.12; // metres to a full cycle, both arms
const ARM = 0.56, LEG = 0.5; // the part of a cycle a hand, a boot, is planted
const FOREARM = 0.055, WRIST = 0.055, KNEE = 0.062; // how far their middles are from the ground they rest on
const TAU = Math.PI * 2, lim = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, soft = (k) => k * k * (3 - 2 * k);
const V = () => new THREE.Vector3(), _s = V(), _w = V(), _n = V(), _p = V(), _b = V(), _c = V(), _pole = V(), _to = V(), _j = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const level = () => 0, frac = (x) => x - Math.floor(x);

// Where a planted limb is in its turn. on: planted, k from 0 (just put down, ahead) to 1 (about to be lifted, behind); else on its way forward again.
function turn(u, duty, out) { u = frac(u); out.on = u < duty; out.k = out.on ? u / duty : (u - duty) / (1 - duty); out.at = out.on ? out.k : 1 - soft(out.k); out.up = out.on ? 0 : Math.sin(Math.PI * Math.pow(out.k, 0.8)); return out; }
const _t = {};

// The trunk, for this point of the cycle. A little weight goes over onto the arm that is planted, the shoulder of the one that
// reaches goes forward with it, the hips answer the other way, and he rises a touch in the middle of each pull.
export function trunk(phase, o) {
  const s = Math.sin(phase), pull = Math.cos(phase * 2 + 0.5);
  o.y = 0.268 + 0.01 * pull; o.x = -s * 0.026; o.z = 0.012 * Math.sin(phase * 2);
  o.hx = -1.475; o.hy = s * 0.1; o.hz = s * 0.13; // (lying down, y is the roll about his own length and z the swing from side to side)
  o.tx = 0.15 + 0.022 * pull; o.ty = -s * 0.17; o.tz = -s * 0.2;
  return o;
}

// Which way the middle joint of a limb goes: hinged at S and ending at W, both in the body's space; as near to `like` as it can be with the
// joint no lower than `floor`, else swung outward until it lies on the ground. Leaves it in _pole.
function hinge(S, W, A, B, like, floor, o) { // (the joint itself: in _j)
  _n.copy(W).sub(S); const d = lim(_n.length(), 0.15, A + B - 0.006); _n.normalize();
  const a = (d * d + A * A - B * B) / (2 * d), r = Math.sqrt(Math.max(1e-6, A * A - a * a)), y = S.y + _n.y * a;
  _p.copy(like).addScaledVector(_n, -like.dot(_n)).normalize(); _b.crossVectors(_n, _p); if (_b.x * o < 0) _b.negate();
  let t = 0, was = y + r * _p.y - floor;
  if (was < 0) for (let i = 1; i <= 14; i++) { const e = i * 0.13, h = y + r * (_p.y * Math.cos(e) + _b.y * Math.sin(e)) - floor; if (h >= 0) { t = e - 0.13 * h / (h - was || 1); break; } was = h; t = e; }
  _pole.copy(_p).multiplyScalar(Math.cos(t)).addScaledVector(_b, Math.sin(t)); _j.copy(S).addScaledVector(_n, a).addScaledVector(_pole, r); return _pole;
}

// Both arms (M: the character; only: just the one). k: how quickly they get there.
export function arms(M, s, phase, k, U, L, only = -1) {
  const g = s.ground || level, SZ = M.body.scale.x, way = heading(s), hq = _q2.copy(M.hips.quaternion).multiply(M.torso.quaternion);
  for (const i of [0, 1]) {
    if (only >= 0 && i !== only) continue;
    const o = i ? 1 : -1, T = turn(phase / TAU + (i ? 0 : 0.5), ARM, _t), span = CYCLE / SZ * ARM;
    _s.copy(M.shAt[i]).applyQuaternion(M.torso.quaternion).add(M.torso.position).applyQuaternion(M.hips.quaternion).add(M.hips.position);
    // the hand: from an arm's length ahead of the shoulder to just behind it
    const far = lerp(0.5, 0.5 - span, T.at) - 0.02, side = o * (0.18 + 0.045 * T.up);
    _w.set(side + way.x * (far - 0.22), 0, -0.53 - 0.22 - way.z * (far - 0.22));
    const G = g(_w.x * SZ, _w.z * SZ) / SZ; _w.y = G + WRIST + 0.085 * T.up;
    _c.copy(_w).sub(_s); if (_c.length() > U + L + 0.04) _w.copy(_s).add(_c.setLength(U + L + 0.04));
    hinge(_s, _w, U, L, _c.set(o * 0.35, -0.5, 0.85), G + FOREARM + 0.04 * T.up, o); // (never the way the arm points, or it would not know which way to bend)
    const E = g(_j.x * SZ, _j.z * SZ) / SZ; if (Math.abs(E - G) > 0.01) hinge(_s, _w, U, L, _c.set(o * 0.35, -0.5, 0.85), E + FOREARM + 0.04 * T.up, o); // (sloping ground)
    _pole.applyQuaternion(_q.copy(hq).invert());
    M.arm(i, M.toTorso(_to.copy(_w)), _pole.x, _pole.y, _pole.z, k); M.hand(i, null, k);
  }
}
const _way = { x: 0, z: 1 };
function heading(s) { const v = Math.hypot(s.fwd ?? 1, s.side ?? 0); if (v > 0.2) { _way.z = (s.fwd ?? v) / v; _way.x = (s.side ?? 0) / v; } return _way; } // (crawling while he aims he may go any way: his limbs then pull that way)

// Both legs: what M.legs should be, mixed in by w over what they are.
// (w 0: lying still, legs apart, knees and toes on the ground.)
const J = { position: null, quaternion: new THREE.Quaternion() }, K = { quaternion: new THREE.Quaternion() };
export function legs(M, s, phase, w, T1, S1) {
  const g = s.ground || level, SZ = M.body.scale.x, way = heading(s), H = M.hips;
  for (const rest of w < 0.99 ? w > 0.01 ? [1, 0] : [1] : [0]) for (const i of [0, 1]) {
    const o = i ? 1 : -1, T = turn(phase / TAU + (i ? 0.47 : 0.97), LEG, _t), leg = M.legs[i]; // (with the opposite arm, a moment before it)
    _s.copy(M.hp[i].position).applyQuaternion(H.quaternion).add(H.position);
    // the ankle: drawn up beside him, then pushed out straight behind. Coming up it slides along on the edge of the boot
    const back = lerp(0.335, 0.78, T.at), out = lerp(0.24, 0.13, soft(T.at));
    _w.set(o * out - way.x * (back - 0.58), 0, _s.z + 0.58 + (back - 0.58) * lerp(1, way.z, 0.8));
    if (rest) _w.set(o * (0.235 + 0.03 * i), 0, _s.z + 0.775 - 0.02 * i);
    const down = rest ? 0.75 : lerp(0.45, 1, soft(T.at)), G = g(_w.x * SZ, _w.z * SZ) / SZ; _w.y = G + lerp(0.07, 0.135, down) + (rest ? 0 : 0.022 * T.up);
    const kg = g((_s.x + o * 0.1) * SZ, (_s.z + 0.25) * SZ) / SZ;
    hinge(_s, _w, T1, S1, _c.set(o * 0.22, -1, -0.1), kg + KNEE, o);
    const N = g(_j.x * SZ, _j.z * SZ) / SZ; if (Math.abs(N - kg) > 0.01) hinge(_s, _w, T1, S1, _c.set(o * 0.22, -1, -0.1), N + KNEE, o);
    _q.copy(H.quaternion).invert(); J.position = M.hp[i].position; _to.copy(_w).sub(H.position).applyQuaternion(_q); _pole.applyQuaternion(_q);
    const d = lim(_c.copy(_to).sub(J.position).length(), 0.15, T1 + S1 - 0.006), bend = Math.PI - Math.acos(lim((T1 * T1 + S1 * S1 - d * d) / (2 * T1 * S1), -1, 1));
    M.limb(J, K, T1, S1, -1, _to, _pole, 1);
    if (rest) { leg.q.copy(J.quaternion); leg.knee = -bend; leg.ankle = -0.45; continue; }
    leg.q.slerp(J.quaternion, w); leg.knee = lerp(leg.knee, -bend, w);
    leg.ankle = lerp(leg.ankle, T.on ? lerp(-0.1, -0.42, soft(T.k)) : lerp(-0.62, -0.2, T.k), w); // toes dug in to push; trailing as it is drawn up
  }
}

// The gun across his back, muzzle down to the left. k: 0 in his hands, 1 there: round over the right shoulder in between.
// (from: where it left his hands, kept in M.slungFrom.) A pistol goes into its holster (and out of sight: the one on his leg is always drawn full).
const BACK = new THREE.Quaternion(), HIP = new THREE.Quaternion(), CANT = 0.62, _mid = V(), _end = V();
BACK.setFromRotationMatrix(_m.makeBasis(_s.set(0, 0, 1), _w.set(Math.cos(CANT), -Math.sin(CANT), 0), _n.set(Math.sin(CANT), Math.cos(CANT), 0)));
HIP.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
export function sling(M, gun, k) {
  const mt = M.weaponMount, F = M.slungFrom, e = soft(lim(k, 0, 1)), small = !!gun.spec.pistol;
  if (small) _end.set(0.235, -0.2, 0.03); else _end.set(0.02, gun.spec.tube ? 0.2 : 0.17, gun.spec.tube ? 0.285 : 0.285);
  _mid.set(small ? 0.3 : 0.5, small ? 0.1 : 0.42, small ? -0.1 : 0.12);
  const a = (1 - e) * (1 - e), b = 2 * e * (1 - e), c = e * e;
  mt.position.set(0, 0, 0).addScaledVector(F.p, a).addScaledVector(_mid, b).addScaledVector(_end, c); mt.quaternion.copy(F.q).slerp(small ? HIP : BACK, e);
}
