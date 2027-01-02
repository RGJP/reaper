// The soldiers' skeleton and how it moves. Nothing is canned: feet are planted on the ground,
// the gun is braced against the shoulder and pointed where its owner aims, and the arms are
// solved so that both hands are always exactly on it.
import * as THREE from 'three';
import { HealAnim, WRAP } from './healanim.js';
import { lodded, withLods } from './lod.js';
import { STROKE, sample } from './stroke.js';
import * as Chores from './chores.js';
import * as Arrest from './arrest.js';
import * as Crawl from './crawl.js';
import { handInfo, hasPart, sculpted, slim } from './sculpted.js';
import { PISTOL_WRIST, TUBE_GRIP } from './guns.js';
import { outOf } from './nearwalls.js';
import { operatorLook } from './operator.js';
import { BONES, UPPER, LOWER, WRIST, HAND_SIZE, GLOVES, FIST_CUFF, bindMatrices, buildSoldier, cuffTurn, gunHands, liftFinger, openHand, openHands, soldierMaterial } from './body.js';

// leg bones: thigh, shin down to the ankle, the ankle's height over the sole, and the ball of the foot ahead of it
const THIGH = 0.43, SHIN = 0.385, ANKLE = 0.105, BALL = 0.12;
export const SIZE = 0.92; // the model is built a little large
export const GUN_SIZE = 0.72; // guns are modelled larger still
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (a, b, x) => { const k = lim((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const V3 = () => new THREE.Vector3(), Q4 = () => new THREE.Quaternion();
const _v = V3(), _gv = V3(), _u = V3(), _pl = V3(), _wl = V3(), _w = V3(), _t1 = V3(), _t2 = V3(), _t3 = V3(), _t4 = V3();
const _ma = new THREE.Matrix4(), _mb = new THREE.Matrix4(), _gun = new THREE.Matrix4();
const _lu = V3(), _lq = Q4(), _lq2 = Q4(), _lq3 = Q4(), _lv = V3(), _lp = { knee: V3(), ankle: V3(), ball: V3(), heel: V3() }, X_AXIS = new THREE.Vector3(1, 0, 0), _jl = { position: null, quaternion: Q4() }, _jk = { quaternion: Q4() };
const _es = new THREE.Euler(0, 0, 0, 'XZY'); // a leg in the water: lifted, spread, and turned about its own length
const GRASP = 1.1; // how far a hand goes round with a wheel before it lets go of it
const _qi = Q4(), _qj = Q4(), _q = Q4(), _qt = Q4(), _qg = Q4(), _qh = Q4(), _q1 = Q4(), _q2 = Q4(), _eu = new THREE.Euler(), _ey = new THREE.Euler(0, 0, 0, 'YXZ');
// Where a dead fighter's weapon comes to rest beside them: its grip and muzzle.
// Ways a body can come to rest. Hands and feet are [x, distance from the hips towards the head]
// for the body's left then right side; some are mirrored at random. `bend` curls the spine sideways.
const REST = [
  { hands: [[-0.4, 0.08], [0.72, 0.9]], feet: [[-0.42, -0.6], [0.2, -0.83]], bend: 0.12 },
  { hands: [[-0.3, 1.1], [0.46, 0.06]], feet: [[-0.16, -0.84], [0.5, -0.56]], bend: -0.16 },
  { hands: [[-0.34, 0.2], [0.8, 0.42]], feet: [[-0.28, -0.8], [0.34, -0.74]], bend: 0.08 },
  { hands: [[-0.72, 0.4], [0.5, 0.12]], feet: [[-0.5, -0.5], [0.08, -0.8]], bend: 0.2 },
  { hands: [[-0.6, 0.96], [0.62, 0.22]], feet: [[-0.1, -0.83], [0.4, -0.66]], bend: -0.1 },
  { hands: [[-0.38, 0.04], [0.4, 0.04]], feet: [[-0.14, -0.84], [0.3, -0.8]], bend: 0.18 },
];
// Dragged by the right wrist: that hand is wherever the hand holding it is; the other trails at his
// side and the legs drag along together. Let go of, the pulled arm drops above his head.
const HAULED = { hands: [[-0.34, -0.05], [0.3, 1.1]], feet: [[-0.11, -0.88], [0.12, -0.86]], bend: 0.1 };
const LET_GO = { hands: [[-0.36, -0.02], [0.34, 1.12]], feet: [[-0.14, -0.86], [0.17, -0.84]], bend: 0.08 };
const _tk = {}; // the trunk of a man crawling
const PIT_OUT = 17 * Math.PI / 180, PIT_X = Math.sin(PIT_OUT), PIT_Y = Math.cos(PIT_OUT), smooth = (k) => { k = lim(k, 0, 1); return k * k * (3 - 2 * k); }; // (operator.js: his arms as he was modelled)
const STRETCH = 0.04, REACH = (UPPER + LOWER) * (0.998 + STRETCH) + 0.105; // (how far an arm gets from where its shoulder rests: see arm)
const SHOULDER = [BONES[3][2], BONES[6][2]].map((p) => new THREE.Vector3(...p));
const WRISTS = [1, -1].map((s) => new THREE.Vector3(WRIST[0] * s, WRIST[1], WRIST[2]).multiplyScalar(HAND_SIZE)); // from what a hand holds to its wrist
// how a hand hangs when it is holding nothing
const REST_HAND = [new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)), new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1))].map((m) => new THREE.Quaternion().setFromRotationMatrix(m));

// Special-forces kit: multicam, plate carrier, high-cut helmet.
export const PLAYER_OUTFIT = { key: 'operator', military: true, skin: '#bb9073', hair: '#33261d', beard: 0.85 };
// the same man under water: a cylinder for the pack, a mask for the glasses (body.js, scuba)
export const DIVER_OUTFIT = { ...PLAYER_OUTFIT, key: 'diver', dive: true, scarf: ['#26292b', '#1f2224'] };

const palms = new Map(), palmOf = (gl) => { const id = String(gl); if (!palms.has(id)) palms.set(id, openHands(gl)); return palms.get(id); };
const grasps = new Map(), graspOf = (gl, part) => { const id = part + gl; if (!grasps.has(id)) grasps.set(id, openHands(gl, part)); return grasps.get(id); }; // (his hands round a cup, or holding a fork: healanim.js)
const thumbs = new Map(), thumbOf = (gl) => { const id = String(gl); if (!thumbs.has(id)) thumbs.set(id, openHands(gl, 'thumbR')); return thumbs.get(id); }; // (his open hands, one for each colour of glove)
// Soldiers of one kind share their two meshes (close up and far away).
const bodies = new Map();
function bodyOf(o) {
  let b = bodies.get(o.key) || operatorLook(o); if (b) return b;
  if (!b && o.military && sculpted()) { const g = slim(withLods(buildSoldier(o), [0.0011, 0.0016, 0.0022, 0.0032, 0.0045, 0.0065, 0.0095, 0.014, 0.03, 0.055], false, o.key === 'operator')); bodies.set(o.key, (b = { full: g, core: g, mat: soldierMaterial('multicam') })); }
  if (!b) bodies.set(o.key, (b = { full: withLods(buildSoldier(o, true), [0.0025, 0.004, 0.0065, 0.01, 0.016, 0.03], false, true), core: withLods(buildSoldier(o, false), [0.02, 0.05], false, true), mat: soldierMaterial(o.military ? 'multicam' : 'grey') }));
  return b;
}

export class CharacterModel {
  constructor(o) {
    const root = (this.root = new THREE.Group());
    const body = (this.body = new THREE.Group());
    body.scale.setScalar(SIZE); root.add(body);
    const B = {};
    const bones = BONES.map(([name, parent, at]) => { const g = new THREE.Bone(); g.position.set(...at); (parent ? B[parent] : body).add(g); B[name] = g; return g; });
    this.hips = B.hips; this.torso = B.torso; this.head = B.head;
    this.sh = [B.shL, B.shR]; this.ap = [B.apL, B.apR]; this.el = [B.elL, B.elR]; this.ha = [B.haL, B.haR]; this.fist = B.fiR; this.fists = [B.fiL, B.fiR]; this.cuffs = [B.cuL, B.cuR]; this.cuffs.forEach((c, i) => c.quaternion.copy(FIST_CUFF[i])); this.slide = 0; this.on = 0; this.trig = 0; if (this.armed) PISTOL_WRIST.fromArray(handInfo('pistolR').W);
    this.hp = [B.hpL, B.hpR]; this.kn = [B.knL, B.knR]; this.an = [B.anL, B.anR];
    const I = new THREE.Matrix4();
    this.look = bodyOf(o); this.armed = !!(o.military || this.look.gloves) && hasPart('pistolR');
    const s = (this.skin = lodded(new THREE.SkinnedMesh(this.look.full, this.look.mat)));
    s.bind(new THREE.Skeleton(bones, bindMatrices()), I);
    s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); s.userData.round = 1; if (this.look.full.userData.keep) s.userData.care = 1.45; // (the ones made in clay are looked at closely)
    s.castShadow = s.receiveShadow = true;
    root.add(s); this.cut();
    this.detailOn = true;
    // what the right hand holds sits in the fist
    this.handR = new THREE.Group(); this.handR.position.copy(WRISTS[1]).negate(); this.ha[1].add(this.handR);
    this.weaponMount = new THREE.Group(); this.weaponMount.position.set(0.14, 0.4, -0.45); this.torso.add(this.weaponMount);
    this.heal = o.military && !o.noHeal ? new HealAnim(this) : null; // only the player is ever seen healing
    this.phase = 0; this.step = 0; this.lowT = 0; this.clock = Math.random() * 9;
    this.legs = [0, 1].map(() => ({ q: Q4(), knee: 0, ankle: 0 }));
    this.gy = [0, 0]; this.gs = [0, 0]; this.rdy = 0; this.spr = 0; this.rel = 0; this.armAge = 9; this.armMode = ''; this.throwK = 0;
    this.muzzle = null;
  }

  // Change into another outfit: the same bones and cloth, another shape on them.
  wear(o) {
    const L = bodyOf(o); if (L === this.look) return false;
    this.look = L; this.skin.geometry = this.detailOn ? L.full : L.core; this.skin.material = L.mat; this.cut(); return true;
  }

  // The bones as the look he wears was made for them: how it stood when it was hung on them, and how wide its shoulders are.
  cut() {
    const L = this.look; this.shAt = L.sh || SHOULDER; this.skin.skeleton.boneInverses = L.binds || bindMatrices(); this.skin.userData.care = L.sh || L.full.userData.keep ? 1.45 : 1; for (const i of [0, 1]) this.sh[i].position.copy(this.shAt[i]);
    if (L.lens && !this.lens) { this.lens = new THREE.Mesh(L.lens.geo, L.lens.mat); this.lens.renderOrder = 3; this.head.add(this.lens); } if (this.lens) this.lens.visible = !!L.lens;
  }

  // Far away, a lighter mesh without the small kit.
  setDetail(on) {
    if (on === this.detailOn) return;
    this.detailOn = on;
    this.skin.geometry = on ? this.look.full : this.look.core; this.skin.castShadow = on && !this.dim; // (dim: he is where no sun comes, main.js)
  }

  // Bend leg i (0 left, 1 right) so the ball of its foot rests at a point in body space.
  // pitch tips the foot: negative lifts the heel, positive the toes.
  plant(i, x, y, z, pitch) {
    const h = this.hp[i], leg = this.legs[i], c = Math.cos(pitch), n = Math.sin(pitch);
    // the ankle, from the ball of the foot: behind it along the way the foot points, which is the way the hips face
    const back = ANKLE * n + BALL * c, ty = this.hips.rotation.y;
    _v.set(x + Math.sin(ty) * back, y + ANKLE * c - BALL * n, z + Math.cos(ty) * back);
    _v.sub(this.hips.position).applyQuaternion(_q.copy(this.hips.quaternion).invert()).sub(h.position);
    const D = lim(_v.length(), 0.25, THIGH + SHIN - 0.004);
    _v.setLength(D);
    const knee = Math.PI - Math.acos(lim((THIGH * THIGH + SHIN * SHIN - D * D) / (2 * THIGH * SHIN), -1, 1));
    const a = THIGH + SHIN * Math.cos(knee), out = Math.asin(lim(_v.x / a, -0.8, 0.8));
    let lift = Math.atan2(_v.z, _v.y) - Math.atan2(SHIN * Math.sin(knee), -a * Math.cos(out));
    if (lift > Math.PI) lift -= Math.PI * 2; else if (lift < -Math.PI) lift += Math.PI * 2;
    leg.q.setFromEuler(_eu.set(lift, 0, out));
    leg.knee = -knee;
    leg.ankle = lim(pitch - (this.hips.rotation.x + lift - knee), -0.95, 0.75);
  }

  // Turn a two-bone limb so its end reaches `target`, its elbow or knee towards `pole` (both in the
  // space of the joint's parent; both are changed). `way` is +1 for elbows, -1 for knees.
  limb(joint, mid, A, B, way, target, pole, k) {
    const d = target.sub(joint.position), L = lim(d.length(), 0.15, A + B - 0.006);
    d.normalize();
    const bend = Math.PI - Math.acos(lim((A * A + B * B - L * L) / (2 * A * B), -1, 1));
    _u.set(0, -A - B * Math.cos(bend), -way * B * Math.sin(bend)).normalize();
    _pl.set(0, -1, 0).addScaledVector(_u, _u.y).normalize();
    _wl.crossVectors(_u, _pl);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    _w.crossVectors(d, pole);
    _ma.makeBasis(d, pole, _w).multiply(_mb.makeBasis(_u, _pl, _wl).transpose());
    joint.quaternion.slerp(_q.setFromRotationMatrix(_ma), k);
    mid.quaternion.slerp(_q.setFromEuler(_eu.set(way * bend, 0, 0)), k);
  }

  // Put a wrist (0 left, 1 right) somewhere, in the torso's space; the shoulder gives a little to get there.
  arm(i, target, px, py, pz, k) {
    if (this.near) target = this.clear(_t5.copy(target), 0.1);
    const S = this.sh[i], base = this.shAt[i];
    const over = lim(_t4.copy(target).sub(base).length() - 0.53, 0, 0.105), far = 1 + lim((_t4.length() - over) / (UPPER + LOWER) - 0.998, 0, STRETCH); // (the shoulder goes with a long reach; the last centimetres are found in the joints)
    this.el[i].position.y = -UPPER * far; this.ha[i].position.y = -LOWER * far;
    S.position.lerp(_t4.setLength(Math.max(1e-4, over)).add(base), k);
    this.limb(S, this.el[i], UPPER * far, LOWER * far, 1, _t4.copy(target), _pole.set(px, py, pz), k);
  }
  // Turn a hand, given in the torso's space; null lets it hang naturally.
  hand(i, q, k) {
    if (q) _q1.copy(this.sh[i].quaternion).multiply(this.el[i].quaternion).invert().multiply(q); else _q1.copy(REST_HAND[i]);
    this.ha[i].quaternion.slerp(_q1, k);
  }
  // His hand laid open instead of closed, in line with the forearm, the palm facing `n` (the torso's space; used up). bend: the hand tipped back at the wrist.
  // Said every frame it is to be; putHands puts his fist back when it is not.
  openPalm(i, n, bend, k) {
    if (!this.palm) { if (this.palm === null) return; const g = palmOf(this.look.gloves); if (!g) { this.palm = null; return; } this.palm = [0, 1].map((j) => { const h = lodded(new THREE.Mesh(g, soldierMaterial('multicam'))); h.scale.set(j ? GUN_SIZE : -GUN_SIZE, GUN_SIZE, GUN_SIZE); h.castShadow = h.receiveShadow = true; h.userData.care = 1.45; this.ha[j].add(h); return h; }); }
    const c = _q1.copy(this.sh[i].quaternion).multiply(this.el[i].quaternion).multiply(this.ha[i].quaternion).invert(), a = _t2.set(0, -1, 0).applyQuaternion(this.el[i].quaternion).applyQuaternion(this.sh[i].quaternion);
    n.addScaledVector(a, -n.dot(a)).normalize(); const d = _t3.copy(a).addScaledVector(n, -bend).normalize(), m = n.addScaledVector(d, -n.dot(d)).normalize();
    this.cuffs[i].quaternion.copy(c).multiply(cuffTurn(i, d, m)); const y = d, z = m.negate(), x = _t4.crossVectors(y, z); this.palm[i].quaternion.copy(c).multiply(_q2.setFromRotationMatrix(_ma.makeBasis(x, y, z))); this.palms |= i ? 1 : 2;
  }
  // The hollow under each arm: it turns half as far as the arm does, and is drawn up towards the shoulder as the arm leaves his side, so that the cloth
  // there folds in under it instead of hanging from arm to ribs. Whatever has moved his arms, this comes after it.
  pits() {
    if (!this.look.sh) return;
    for (const i of [0, 1]) {
      const o = i ? 1 : -1, b = _t2.set(o * PIT_X, -PIT_Y, 0), a = _t3.set(0, -1, 0).applyQuaternion(this.sh[i].quaternion), up = 1 - a.dot(b), A = this.ap[i]; // (up: 0 as he was modelled, 1 with the arm straight out, 2 overhead)
      A.position.copy(this.sh[i].position); A.quaternion.setFromUnitVectors(b, a.add(b).addScaledVector(_t4.set(o, 0, 0), 0.22 * up).normalize()).multiply(_q1.setFromAxisAngle(_t4.set(0, 0, 1), o * PIT_OUT)); A.scale.y = 1 - 0.5 * smooth(up / 1.1) - 0.16 * smooth((up - 0.7) / 0.9);
    }
  }
  // Which way his forearm runs, in the torso's space
  along(i, to) { return to.set(0, -1, 0).applyQuaternion(this.el[i].quaternion).applyQuaternion(this.sh[i].quaternion); }
  // His closed hand in line with his forearm, the palm facing `n` (the torso's space): a fist round something he pulls
  fistTo(i, n) { this.hand(i, cuffTurn(i, this.along(i, _t2), n).multiply(_q2.copy(FIST_CUFF[i]).invert()), 1); }
  // His right hand in a thumbs-up, pointing along `d` (the torso's space), bent a little from the line of his arm, the thumb straight up. Said every frame, like openPalm
  thumbUp(d) {
    if (!this.thumb) { const g = thumbOf(this.look.gloves); if (!g) return; const h = (this.thumb = lodded(new THREE.Mesh(g, soldierMaterial('multicam')))); h.scale.setScalar(GUN_SIZE); h.castShadow = h.receiveShadow = true; h.userData.care = 1.45; this.ha[1].add(h); }
    const c = _q1.copy(this.sh[1].quaternion).multiply(this.el[1].quaternion).multiply(this.ha[1].quaternion).invert(), a = _t2.set(0, -1, 0).applyQuaternion(this.el[1].quaternion).applyQuaternion(this.sh[1].quaternion);
    const y = _t3.copy(a).lerp(d.normalize(), 0.55).normalize(), n = _t4.set(-1, 0, 0); n.addScaledVector(y, -n.dot(y)).normalize();
    this.cuffs[1].quaternion.copy(c).multiply(cuffTurn(1, y, n)); const z = n.negate(), x = d.crossVectors(y, z); this.thumb.quaternion.copy(c).multiply(_q2.setFromRotationMatrix(_ma.makeBasis(x, y, z))); this.palms |= 4;
  }
  // One of his hands shaped for what it holds (`cupR`, `forkR`): y along its fingers and -z out of its palm, turned by q (the torso's space). Said every frame, like openPalm
  graspWith(i, part, q) {
    const g = graspOf(this.look.gloves, part); if (!g) return; const all = this.grasped || (this.grasped = {}), h = all[part + i] || (all[part + i] = lodded(new THREE.Mesh(g, soldierMaterial('multicam')))); if (!h.parent) { h.scale.set(i ? GUN_SIZE : -GUN_SIZE, GUN_SIZE, GUN_SIZE); h.castShadow = h.receiveShadow = true; h.userData.care = 1.45; this.ha[i].add(h); }
    // (the cuff of the glove he wears goes with this bone: in line with the hand he is seen to have, not across it as it rests for a gun)
    this.ha[i].quaternion.setFromUnitVectors(_t2.set(0, -1, 0), _t3.set(0, 1, 0).applyQuaternion(q).applyQuaternion(_q1.copy(this.sh[i].quaternion).multiply(this.el[i].quaternion).invert()));
    const c = _q1.copy(this.sh[i].quaternion).multiply(this.el[i].quaternion).multiply(this.ha[i].quaternion).invert();
    this.cuffs[i].quaternion.copy(c).multiply(cuffTurn(i, _t2.set(0, 1, 0).applyQuaternion(q), _t3.set(0, 0, -1).applyQuaternion(q))); h.quaternion.copy(c).multiply(q); this.grasp[i] = h;
  }
  // A point in the torso's space, kept out of the walls round him (nearwalls.js).
  clear(v, m) { if (outOf(this.near, this.torso.localToWorld(_t6.copy(v)), m)) v.copy(this.torso.worldToLocal(_t6)); return v; }
  // From the body's space to the torso's.
  toTorso(v) { return v.sub(this.hips.position).applyQuaternion(_q1.copy(this.hips.quaternion).invert()).sub(this.torso.position).applyQuaternion(_q1.copy(this.torso.quaternion).invert()); }

  // Dead: crumple, gathering speed, and come to rest in one of many ways with everything on the ground.
  lieDown(dt, s) {
    const t = s.deadT || 0, haul = s.hauled, SC = SIZE, rnd = Math.random;
    // dragged, everything is a dead weight lagging after the pull; otherwise he settles fast
    const k = 1 - Math.exp(-(haul ? 11 : 2.5 + 26 * t) * dt);
    if (!this.fall) {
      this.fall = { down: s.faceDown ?? rnd() < 0.4, pose: REST[Math.floor(rnd() * REST.length)], flip: rnd() < 0.5, roll: (rnd() - 0.5) * 0.46, twist: (rnd() - 0.5) * 0.4, look: (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5), stray: [0, 1, 2, 3].map(() => (rnd() - 0.5) * 0.12) };
      if (this.heal) { this.heal.update(dt, null); if (this.knife) this.knife.visible = false; }
      const P = s.fallPlan;
      if (P && !haul) { this.fall.down = P.down; this.fall.th = 0.05; this.fall.om = P.kick; this.fall.h0 = Math.max(0.45, this.hips.position.y - (s.ground ? s.ground(0, 0) / SC : 0)); this.fall.plan = P; }
    }
    if (haul) this.fall.landed = true;
    if (this.fall.plan && !this.fall.landed && !haul && this.topple(dt, s, this.fall)) return;
    const F = this.fall, up = F.down ? -1 : 1; // which way along z the head lies
    if (haul) F.landed = true;
    if (haul) { F.pose = HAULED; F.flip = false; F.roll = 0; F.twist = 0; F.hauled = true; }
    else if (F.hauled) { F.hauled = false; F.pose = LET_GO; }
    // on the end of his arm: the shoulder of that arm hauled up off the ground and the chest with it,
    // rocking over bumps; the legs and the free arm swing out wide when he is pulled round a corner
    const go = haul ? Math.min(1, haul.speed / 1.2) : 0, bump = haul ? haul.dist : 0;
    const lift = haul ? 0.46 + Math.sin(bump * 3.7) * 0.04 * go : 0, heave = haul ? 0.32 + Math.sin(bump * 5.3 + 1) * 0.06 * go : 0;
    const lag = haul ? lim(haul.swing * 0.16, -0.5, 0.5) : 0, swingX = (a) => -a * up * Math.sin(lag);
    const g = (x, z) => (s.ground ? s.ground(x * SC, z * SC) / SC : 0);
    const turn = (o, p, v) => { o[p] += (v - o[p]) * k; };

    // hips and back follow the slope
    const pitch = Math.atan(g(0, 0.5) - g(0, -0.5)) + lift * up, bank = Math.atan2(g(0.35, 0.25 * up) - g(-0.35, 0.25 * up), 0.7) + heave;
    _qt.setFromEuler(_eu.set(F.down ? -Math.PI / 2 - pitch : Math.PI / 2 - pitch, 0, 0));
    _qt.premultiply(_q.setFromEuler(_eu.set(0, 0, bank))).multiply(_q.setFromEuler(_eu.set(0, F.roll, 0)));
    this.hips.quaternion.slerp(_qt, k);
    this.hips.position.lerp(_v.set(0, (g(0, 0.5) + g(0, -0.5)) / 2 + 0.185 + (haul ? 0.05 : 0), 0), k);
    const T = this.torso.rotation, H = this.head.rotation, flip = F.flip ? -1 : 1;
    turn(T, 'x', F.down ? 0.1 : -0.1); turn(T, 'y', F.twist); turn(T, 'z', F.pose.bend * flip);
    if (haul) { turn(H, 'x', F.down ? 0.1 : 0.45 - 0.1 * go); turn(H, 'y', lim(F.look * 0.6 - haul.swing * 0.35 + Math.sin(bump * 4.1) * 0.12 * go, -1.1, 1.1)); turn(H, 'z', -F.look * 0.2); } // the head lolls
    else { turn(H, 'x', F.down ? -0.12 : 0.22); turn(H, 'y', F.down ? F.look * 1.1 : F.look * 0.7); turn(H, 'z', -F.look * 0.15); }

    const hi = _qi.copy(this.hips.quaternion).invert(), ti = _qj.copy(this.torso.quaternion).invert();
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, src = F.flip ? 1 - i : i; // a mirrored pose takes the other side's numbers
      let [x, a] = F.pose.hands[src]; x = x * flip + swingX(a); a += F.stray[i];
      let z = a * up;
      if (haul && i === 1) { // the wrist in the operator's grip, wherever it is
        this.body.updateWorldMatrix(true, false);
        this.body.worldToLocal(_v.copy(haul.hand)); _v.y -= 0.03;
        _v.sub(this.hips.position).applyQuaternion(hi).sub(this.torso.position).applyQuaternion(ti);
        _gv.set(1, -0.5, -0.2 * up).applyQuaternion(hi).applyQuaternion(ti);
        this.sh[1].position.copy(this.shAt[1]);
        this.limb(this.sh[1], this.el[1], UPPER, LOWER, 1, _v, _gv, 1); this.hand(1, null, 1);
      } else {
        _v.set(x, g(x, z) + 0.06, z).sub(this.hips.position).applyQuaternion(hi).sub(this.torso.position).applyQuaternion(ti);
        // a shoulder pressed into the ground keeps its elbow up, a raised one lets it drop
        const high = _w.copy(this.sh[i].position).applyQuaternion(this.torso.quaternion).add(this.torso.position).applyQuaternion(this.hips.quaternion).add(this.hips.position);
        _gv.set(side, lim((high.y - g(high.x, high.z) - 0.2) * -6, -0.4, 0.12), -0.3 * up).applyQuaternion(hi).applyQuaternion(ti);
        this.limb(this.sh[i], this.el[i], UPPER, LOWER, 1, _v, _gv, k);
        this.sh[i].position.lerp(this.shAt[i], k); this.hand(i, null, k);
      }
      [x, a] = F.pose.feet[src]; x = x * flip + F.stray[2 + i] + swingX(a); z = a * up;
      _v.set(x, g(x, z) + 0.1, z).sub(this.hips.position).applyQuaternion(hi);
      _gv.set(side, -0.25, -0.15 * up).applyQuaternion(hi);
      this.limb(this.hp[i], this.kn[i], THIGH, SHIN, -1, _v, _gv, k);
      turn(this.an[i].rotation, 'x', -0.55);
    }
  }

  // Going down: what the round did to him decides how. A head shot snaps the head back and he goes over
  // stiff, away from the shot; a round in the gut folds him over it, knees giving, and he pitches forward;
  // a leg goes from under him and he drops to that side. He pivots on his feet like a falling post,
  // slow at first and faster all the way to the ground; then everything goes limp (lieDown takes over).
  topple(dt, s, F) {
    const P = F.plan, t = s.deadT || 0, up = F.down ? -1 : 1, SC = SIZE;
    const g = (x, z) => (s.ground ? s.ground(x * SC, z * SC) / SC : 0);
    const bk = P.buckle ? Math.min(1, t / P.buckle) : 1, kf = 1 - Math.exp(-14 * dt), ks = 1 - Math.exp(-30 * dt);
    if (t >= P.buckle) { F.om += 7.5 * Math.sin(F.th + 0.06) * dt; F.th += F.om * dt; } else F.th += F.om * dt * 0.35;
    const a = Math.min(F.th, Math.PI / 2);
    s.fallK = a / (Math.PI / 2);
    if (F.th >= 1.5) { F.landed = true; s.fallK = 1; return false; } // down: the limp settle from here
    // the knees give as he sags (a gut or leg wound), and his height over his feet with them
    const sag = P.sag * (bk * bk * (3 - 2 * bk)), h = F.h0 * (1 - sag), ca = Math.cos(a), sa = Math.sin(a);
    s.fellBy = h * sa * SC; // how far the actor moves the body along so the hips stay over its origin
    const g0 = g(0, 0);
    _qt.setFromEuler(_eu.set(up * a + (P.hunch || 0) * bk * 0.3, 0, (P.lean || 0) * bk));
    this.hips.quaternion.slerp(_qt, ks);
    this.hips.position.set(0, g0 + 0.185 + (h - 0.185) * ca, 0);
    const T = this.torso.rotation, H = this.head.rotation, turn = (o, p, v, k) => { o[p] += (v - o[p]) * k; };
    turn(T, 'x', P.snap ? 0.25 * up : -(P.hunch || 0) * bk, kf); turn(T, 'y', 0, kf); turn(T, 'z', (P.lean || 0) * -0.6 * bk, kf);
    if (P.snap) { turn(H, 'x', 0.75 * up, ks); turn(H, 'y', 0, kf); turn(H, 'z', P.snap * 0.25, kf); } // the head whips with the hit
    else { turn(H, 'x', -0.35 * bk + 0.2 * up * s.fallK, kf); turn(H, 'y', 0, kf); turn(H, 'z', 0, kf); }
    // the feet stay where they stood; with the body over, they are behind it
    const hi = _qi.copy(this.hips.quaternion).invert();
    // straight down and the way the body faces, in the torso's space; the arms follow a little late
    this.torso.updateMatrix(); _q2.copy(this.hips.quaternion).multiply(this.torso.quaternion).invert();
    const down = _dn.set(0, -1, 0).applyQuaternion(_q2), fwd = _df.set(0, 0, -1).applyQuaternion(_q2).sub(_t2.copy(down).multiplyScalar(-down.z)).normalize(), ka = 1 - Math.exp(-9 * dt);
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, bent = P.leg === i ? 1 : 0;
      _v.set(side * 0.11, g(side * 0.11, -up * h * sa) + 0.1 + bent * 0.18 * bk, -up * h * sa - bent * 0.12 * bk).sub(this.hips.position).applyQuaternion(hi);
      _gv.set(side * 0.15, 0.1, -1).applyQuaternion(hi);
      this.limb(this.hp[i], this.kn[i], THIGH, SHIN, -1, _v, _gv, kf);
      turn(this.an[i].rotation, 'x', 0, kf);
      // the arms: the gun let go, they hang dead from the shoulders, straight down whichever way the body
      // is tipping and trailing the fall (a hand to the wound first, if it is in the gut)
      const clutch = P.clutch ? bk * (1 - s.fallK) : 0, fl = s.fallK;
      _fv.copy(down).multiplyScalar(0.55).addScaledVector(fwd, up * 0.15 * fl).add(_t1.set(side * 0.05, 0, 0));
      _fv.lerp(_t1.set(side * 0.07, -0.55, -0.22), clutch).add(this.shAt[i]);
      this.arm(i, _fv, side * 0.3, -0.2, 1, ka); this.hand(i, null, ka);
    }
    return true;
  }

  // The weapon is let go: from where it was in his hands it drops, turning over as it goes, and comes to
  // rest flat on its side where it hits the ground, pointing the way it fell.
  dropGun(dt, s) {
    const mt = this.weaponMount, R = Math.random;
    this.dropped = true;
    this.torso.updateWorldMatrix(true, false);
    let D = this.gunFall;
    if (!D) {
      mt.updateMatrix(); _ma.multiplyMatrices(this.torso.matrixWorld, mt.matrix);
      D = this.gunFall = { p: V3(), q: Q4(), sc: V3(), v: V3(), axis: V3(), spin: 0, down: false };
      _ma.decompose(D.p, D.q, D.sc);
      _v.set(R() - 0.5, 0, R() - 0.5).normalize().multiplyScalar(0.4 + R() * 0.5); D.v.set(_v.x, 0.4 + R() * 0.6, _v.z); // a little toss as the hands open
      if (s.disarmed && s.mode !== 'dead') { const r = this.root.rotation.y, c = Math.cos(r), n = Math.sin(r); D.v.set(c * 1.15 - n * 0.35, 0.1, -n * 1.15 - c * 0.35); } // (put from him: down beside his right leg, clear of where he will lie)
      D.axis.set(1, 0, (R() - 0.5) * 0.8).normalize().applyQuaternion(D.q); D.spin = (R() < 0.5 ? -1 : 1) * (2 + R() * 2.5);
    }
    // (what stands beside him is no floor: off a ventilator's cap or a crate it slides, back towards his feet)
    const base = this.root.position.y, gnd = (x, z) => (s.groundW ? s.groundW(x, z) : base), on = (x, z) => gnd(x, z) > base + 0.42, stood = (x, z) => on(x, z) || on(x + 0.17, z) || on(x - 0.17, z) || on(x, z + 0.17) || on(x, z - 0.17);
    if (!D.down) {
      const hx = this.root.position.x - D.p.x, hz = this.root.position.z - D.p.z, hl = Math.hypot(hx, hz); let off = hl > 0.12 && stood(D.p.x, D.p.z); if (off) { D.v.x = hx / hl * 1.8; D.v.z = hz / hl * 1.8; }
      D.v.y -= 9.8 * dt; D.p.addScaledVector(D.v, dt);
      D.q.premultiply(_q.setFromAxisAngle(D.axis, D.spin * dt));
      if (off && D.p.y < base + 0.12) for (let i = 0; i < 12 && stood(D.p.x, D.p.z); i++) { D.p.x += hx / 12; D.p.z += hz / 12; }
      off = stood(D.p.x, D.p.z); const gy = off ? base : gnd(D.p.x, D.p.z);
      if (D.p.y < gy + 0.06) { // down: flat on its side, along the way the barrel was pointing
        D.down = true; D.p.y = gy + 0.04;
        _v.set(0, 0, -1).applyQuaternion(D.q); let yaw = Math.atan2(-_v.x, -_v.z); for (let i = 0; i < 8 && on(D.p.x - Math.sin(yaw) * 0.5, D.p.z - Math.cos(yaw) * 0.5); i++) yaw += Math.PI / 4; const tx = D.p.x - Math.sin(yaw) * 0.6, tz = D.p.z - Math.cos(yaw) * 0.6, ty = on(tx, tz) ? gy : gnd(tx, tz);
        D.rest = Q4().setFromEuler(_eu.set(Math.atan2(ty - gy, 0.6), yaw, Math.PI / 2, 'YXZ')); _eu.order = 'XYZ';
      }
    } else D.q.slerp(D.rest, 1 - Math.exp(-14 * dt));
    _ma.compose(D.p, D.q, D.sc); _mb.copy(this.torso.matrixWorld).invert().multiply(_ma);
    _mb.decompose(mt.position, mt.quaternion, _v);
  }

  // The lie of the ground he walks on, as one even slope in his own space (how much it rises to his right, and behind him), and how
  // steeply it falls away along his path (fall: 0 on the flat and uphill). A step, a kerb or the edge of a drop is no slope.
  lie(dt, s, on) {
    const L = this.land || (this.land = { x: 0, z: 0, fall: 0, rise: 0 }), k = 1 - Math.exp(-14 * dt); let x = 0, z = 0;
    if (on && s.ground) {
      const R = 0.38, g = s.ground, c = g(0, 0), a = g(R, 0), b = g(-R, 0), e = g(0, R), f = g(0, -R), even = (p, q) => 1 - ease(0.22, 0.42, Math.abs(p + q - 2 * c));
      x = lim((a - b) / (2 * R), -1, 1) * even(a, b); z = lim((e - f) / (2 * R), -1, 1) * even(e, f);
    }
    L.x += (x - L.x) * k; L.z += (z - L.z) * k;
    const fw = s.fwd ?? s.speed, sd = s.side ?? 0, v = Math.hypot(fw, sd), d = v > 0.05 ? (L.z * fw - L.x * sd) / v : 0; // (how much lower the ground is a metre on)
    L.fall += (ease(0.12, 0.9, d) * lim(v / 1.2, 0, 1) - L.fall) * k; L.rise += (ease(0.12, 0.9, -d) * lim(v / 1.2, 0, 1) - L.rise) * k; // (rise: how steeply it climbs)
  }

  // Both feet, whatever the legs are up to: standing braced, walking, running, creeping or kneeling.
  // A foot on the ground travels back exactly as fast as the body goes forward, so it does not skate.
  stride(dt, s, low) {
    // in the frame the legs face (turned towards where he is going; see legTurn)
    const f0 = s.fwd ?? s.speed, r0 = s.side ?? 0, sp0 = Math.hypot(f0, r0), run0 = low ? 0 : ease(2.0, 5, sp0);
    // (the hips' own turn into a bladed stance counts too, once he is under way)
    const t = (this.legTurn || 0) + lim(sp0 / 0.8, 0, 1) * (this.bladeT || 0), ct = Math.cos(t), st = Math.sin(t);
    const f = f0 * ct + r0 * st, r = r0 * ct - f0 * st, sp = Math.hypot(f, r), ux = sp > 0.05 ? r / sp : 0, uz = sp > 0.05 ? -f / sp : 0, ax = Math.abs(ux);
    const run = low ? 0 : ease(2.0, 5, sp), fast = low ? 0 : ease(5, 7.2, sp);
    // Half a stride on the ground (A), and for how much of it a foot is down (ON). Going faster he takes longer strides, not more of them: some 170
    // steps a minute from a brisk walk to a jog, 220 only at a sprint. His arms swing with his steps, and the sound of them goes by the same.
    // Downhill a foot is down for less of its way, under him rather than far out in front where the ground has dropped out of reach.
    const L = this.land, short = L ? 1 - (low ? 0.5 * (L.fall + L.rise) : 0.42 * L.fall) : 1;
    const A0 = low ? 0.48 - 0.24 * ax : lerp(lerp(0.36, 0.5, ease(1.2, 3.6, sp)), 0.52, fast) * (1 - 0.38 * ax), ON = low ? 0.56 * lerp(1, short, 0.5) : (this.duty = lerp(lim(1.42 * 2 * A0 * SIZE / Math.max(sp, 0.1), 0.24, 0.6), 0.25, fast) * short), A = A0 * short;
    const turning = sp < 0.4 && Math.abs(s.turn || 0) > 0.7 ? 1 : 0;
    this.shuffle = (this.shuffle || 0) + (turning - (this.shuffle || 0)) * (1 - Math.exp(-9 * dt));
    const go = lim(sp / (low ? 0.9 : 0.8), 0, 1), steep = L ? L.fall : 0, lift = (low ? 0.13 : lerp(0.085, 0.15, run)) * (1 - 0.45 * steep), kick = (0.26 * run + 0.08 * fast) * (1 - 0.75 * steep); // (the hill behind him is already high: no heels up to his seat)
    this.step = (this.step + dt * (sp * ON / (2 * A * SIZE) + this.shuffle * 1.3)) % 1;
    this.phase = this.step * Math.PI * 2;
    const brace = this.rdy;
    for (const i of [0, 1]) {
      const left = i === 0, o = left ? -1 : 1, u = (this.step + (left ? 0 : 0.5)) % 1;
      let along, y = 0, pitch;
      if (u < ON) {
        const t = u / ON;
        along = A * (1 - 2 * t);
        pitch = t < 0.2 ? lerp(0.2, 0.05, run) * (1 - t / 0.2) : -0.75 * lim((t - 0.55) / 0.45, 0, 1) ** 2;
      } else {
        const t = (u - ON) / (1 - ON), e = t * t * (3 - 2 * t), far = -0.75 - 0.75 * run;
        along = A * (2 * e - 1);
        y = Math.sin(t * Math.PI) * lift + kick * Math.sin(Math.min(1, t / 0.75) * Math.PI) ** 2;
        pitch = t < 0.35 ? lerp(-0.75, far, t / 0.35) : lerp(far, 0.2 - 0.15 * run, ease(0.35, 1, t));
      }
      pitch *= -uz > 0 ? -uz : 0.3 * uz; // heel and toe only roll like that going forwards
      let x, z0, gx, gz, rest;
      if (low) { x = o * 0.14; z0 = left ? -0.36 : 0.27; gx = x * 0.9 + o * 0.04 * ax + ux * along; gx += ux * 0.14 * steep; gz = -0.12 + uz * (along + 0.14 * steep) - o * 0.13 * -ax; rest = left ? 0 : -0.95; } // kneeling, the back foot is up on its toes
      else { x = o * lerp(0.115, 0.135, brace); z0 = lerp(left ? -0.1 : -0.02, left ? -0.28 : 0.1, brace); gx = o * (lerp(0.1, 0.07, run) + 0.04 * ax) + ux * along; gz = -0.1 + 0.09 * run + uz * along + o * 0.08 * ax; rest = 0; }
      const step = turning || this.shuffle > 0.05 ? this.shuffle * Math.max(0, Math.sin(u * Math.PI * 2)) * 0.07 * (low ? 0 : 1) : 0;
      const Xl = lerp(x, gx, go), Zl = lerp(z0, gz, go), X = Xl * ct - Zl * st, Z = Xl * st + Zl * ct;
      // On a slope the foot goes up and down it as it swings, at once; only what the ground does besides (a step, a stone) is eased into.
      // (Eased into as a whole, the foot was always late: behind him and deep in the hill he was running down, and wrenched out of it.)
      const even = L ? L.x * X + L.z * Z : 0, G = s.ground ? lim(s.ground(X * SIZE, Z * SIZE) / SIZE - even, -0.45, 0.45) : 0;
      this.gs[i] += (G - this.gs[i]) * (1 - Math.exp(-18 * dt)); this.gy[i] = even + this.gs[i];
      const ty = this.hips.rotation.y, toe = L ? Math.atan(-L.x * Math.sin(ty) - L.z * Math.cos(ty)) : 0; // the sole lies along the slope
      this.plant(i, X, y * go + step + this.gy[i] + lerp(rest < 0 ? 0.012 : 0, 0, go), Z, lerp(rest, pitch, go) + toe);
    }
  }

  // On a ladder, hand over hand: each hand and foot grips a rung of its own and stays on it while the
  // body rises past, then lets go and reaches for the next. Left hand goes with the right foot, then
  // the other pair, half a rung apart, so there are always three points on the ladder.
  // On a ladder. Everything follows from how far up it he is: over two rungs climbed each limb lets go once, swings past a
  // rung and takes the next but one, left hand with right foot, the foot a beat behind the hand. Between, a hand or boot
  // stays on its rung while the body goes by it, so nothing ever slides. Stopped, a limb in the air finishes its reach.
  climbPose(dt, s) {
    const c = s.climb, D = c.d / SIZE, fade = (r) => 1 - Math.exp(-r * dt), k = fade(20), sl = c.slide || 0, SW = 0.42;
    this.climbAge = (this.climbAge || 0) + dt;
    const ka = this.climbAge > 0.3 ? 1 : fade(20);
    const v = Math.abs(c.v || 0), go = lim(v / 0.9, 0, 1), ph = -c.base / c.gap / 2, W = ph * Math.PI * 2;
    this.clbGo = (this.clbGo ?? 0) + (go - (this.clbGo ?? 0)) * fade(9); const mv = this.clbGo * (1 - sl);
    // the weight goes over to the leg that is pushing; the hip on the climbing side hitches up, the chest rolls against
    // it as the shoulder reaches, and he pulls in close on the haul and hangs back a touch on the reach
    const sway = Math.sin(W - 0.5), beat = Math.cos(W * 2 - 0.9), amp = 0.35 + 0.65 * mv;
    const L = (o, p, t) => { o[p] += (t - o[p]) * k; };
    const hp = this.hips.position, hr = this.hips.rotation, tr = this.torso.rotation;
    L(hp, 'x', sway * 0.055 * amp * (1 - sl)); L(hp, 'y', 0.89 + beat * 0.012 * mv - 0.05 * sl); L(hp, 'z', 0.06 + (beat * 0.022 + 0.02) * mv + 0.1 * sl);
    L(hr, 'x', -0.12 - 0.05 * mv + 0.06 * sl); L(hr, 'y', sway * 0.15 * amp * (1 - sl)); L(hr, 'z', -sway * 0.1 * amp * (1 - sl));
    L(tr, 'x', -0.14 - 0.08 * mv - beat * 0.035 * mv - 0.12 * sl); L(tr, 'y', -sway * 0.24 * amp * (1 - sl)); L(tr, 'z', sway * 0.13 * amp * (1 - sl));
    // the eyes are on the next hold, or on the ground coming up; or wherever the player looks
    const free = lim(Math.abs(s.look || 0) / 0.5, 0, 1);
    _qh.setFromEuler(_ey.set(lim((s.pitch || 0) * 0.6 + (c.v > 0.2 ? 0.22 : c.v < -0.2 ? -0.3 : 0) * (1 - free) + beat * 0.03 * mv, -0.7, 0.8), lim(s.look || 0, -1.1, 1.1) * 0.7 + (sl > 0.3 ? 0.5 : 0) * (1 - free), 0));
    _q2.copy(this.hips.quaternion).multiply(this.torso.quaternion).invert().multiply(_qh);
    this.head.quaternion.slerp(_q2, k);
    const T = this.clb || (this.clb = [0, 0, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const hand = i < 2, side = i % 2 ? 1 : -1, first = i === 0 || i === 3, o = (first ? 0.5 : 0) + (hand ? 0.1 : 0);
      const q = ph + o, n = Math.floor(q), p = q - n, C = (hand ? 5 : 2) - (first ? 1 : 0);
      // e: how far through its swing; settled onto the nearer hold when he stops
      const e0 = lim(p / SW, 0, 1), es = e0 * e0 * (3 - 2 * e0), aim = lerp(es > 0.5 ? 1 : 0, es, this.clbGo);
      T[i] = aim; const e = T[i], air = Math.sin(e * Math.PI), rung = 2 * n + C - 2 * (1 - e);
      const y = (c.base + rung * c.gap) / SIZE;
      if (hand) {
        // an open hand comes off the rung, back past the shoulder and over the top of the next one; sliding, both hold the rails
        const x = lerp(0.17 + air * 0.05, 0.25, sl), hy = lerp(y - 0.02 + air * 0.05, 1.34 + side * 0.06, sl), z = -D + 0.05 + air * 0.13 * (1 - sl);
        this.arm(i, this.toTorso(_v.set(side * x, hy, z)), side * (0.75 + air * 0.4), -0.85, 0.35, ka);
        this.hand(i, null, ka);
      } else {
        // the knee comes up and out, the boot clears the rung toe up, and lands on the ball of the foot
        const x = lerp(0.12 + air * 0.045, 0.25, sl), fy = lerp(y + 0.02 + air * 0.05, 0.1 + side * 0.03, sl), z = -D + 0.08 + (air * 0.17) * (1 - sl);
        this.plant(i - 2, side * x, fy, z, lerp(-0.08 - 0.25 * (1 - e) * mv + air * 0.3, -0.35, sl));
      }
    }
    if (this.knife) this.knife.visible = false;
    if (this.heal) this.heal.update(dt, null);
    const kl = this.climbAge > 0.35 ? fade(40) : fade(14);
    for (const i of [0, 1]) {
      const leg = this.legs[i];
      this.hp[i].quaternion.slerp(leg.q, kl);
      this.kn[i].rotation.x += (leg.knee - this.kn[i].rotation.x) * kl;
      this.an[i].rotation.x += (leg.ankle - this.an[i].rotation.x) * kl;
    }
    this.armMode = 'climb';
  }

  // Hands that hold a gun are part of it while they do: closed on that very gun (scripts/hands.mjs), they go where it goes. His own fists are
  // put away meanwhile (body.js, bones fiL and fiR). Here: which of them could be; whoever then lays his arms on the gun says which are (`on`: 1
  // the right, 2 the left), and putHands shows them.
  readyHands(dt, gun) {
    const H = (this.held = gun && this.armed && !gun.spec.tube ? gunHands(gun.id, this.look.gloves || GLOVES) : null); this.heldGun = gun; this.on = 0; this.slide = 0; this.palms = 0; if (this.grasp) this.grasp[0] = this.grasp[1] = null; else this.grasp = [null, null];
    this.trig = lim(this.trig + (gun && gun.shotAge < 0.25 ? dt / 0.05 : -dt / 0.2), 0, 1); // (his finger on the trigger only to fire)
    const wide = gun && this.armed && gun.spec.tube; if (wide && !this.wide) { this.wide = new THREE.Mesh(openHand(this.look.gloves), soldierMaterial('multicam')); this.wide.castShadow = this.wide.receiveShadow = true; this.wideWrist = new THREE.Vector3(); }
    if (wide) { this.wide.position.copy(gun.right.position); this.wideWrist.copy(this.wide.geometry.userData.wrist).applyQuaternion(this.wide.quaternion.copy(gun.right.quaternion)).add(this.wide.position); liftFinger(this.wide.geometry, gun.lift || 0); if (this.wide.parent !== gun.pivot) gun.pivot.add(this.wide); }
    if (gun) gun.shotAge += dt; // (set again by whoever poses his gun; an enemy's only when he fires: weapons.js)
    this.grips = [H && gun.home(0) ? H.W[0] : null, H ? (gun.home(1) ? H.W[1] : null) : wide ? this.wideWrist : null]; // (their wrists, in the gun's space)
  }
  putHands() {
    const H = this.held, on = this.detailOn ? this.on : 0, hold = H ? on : 0; if (this.wide) this.wide.visible = !H && !!(on & 1);
    if (hold) {
      if (!this.gloves) { this.gloves = lodded(new THREE.Mesh(undefined, soldierMaterial('multicam'))); this.gloves.castShadow = this.gloves.receiveShadow = true; this.gloves.userData.care = 1.45; }
      const apart = hold === 3 && this.slide > 0.0005; if (apart && !this.glove2) { this.glove2 = lodded(new THREE.Mesh(undefined, this.gloves.material)); this.glove2.castShadow = this.glove2.receiveShadow = true; this.glove2.userData.care = 1.45; }
      if (this.glove2) { this.glove2.visible = apart; if (apart) { this.glove2.geometry = H.shape('left', 0); this.glove2.position.z = this.slide; if (this.glove2.parent !== this.heldGun.pivot) this.heldGun.pivot.add(this.glove2); } }
      this.gloves.geometry = H.shape(hold === 3 && !apart ? 'both' : hold & 1 ? 'right' : 'left', this.trig); if (this.gloves.parent !== this.heldGun.pivot) this.heldGun.pivot.add(this.gloves);
    }
    if (this.gloves) { this.gloves.visible = !!hold; if (this.glove2 && !hold) this.glove2.visible = false; this.gloves.position.z = hold === 2 ? this.slide : 0; } this.gripped = on & 1 ? this.grips[1] : null; 
    if (this.thumb) this.thumb.visible = this.detailOn && !!(this.palms & 4);
    if (this.grasped) for (const id in this.grasped) this.grasped[id].visible = this.detailOn && this.grasp.includes(this.grasped[id]);
    for (const i of [0, 1]) {
      if (this.grasp[i] && this.detailOn) { if (this.palm) this.palm[i].visible = false; this.fists[i].scale.setScalar(0.001); continue; }
      if (i && this.thumb && this.thumb.visible) { if (this.palm) this.palm[1].visible = false; this.fists[1].scale.setScalar(0.001); continue; }
      const open = this.palm && this.detailOn && this.palms & (i ? 1 : 2); if (this.palm) this.palm[i].visible = !!open; if (open) { this.fists[i].scale.setScalar(0.001); continue; }
      const mine = on & (i ? 1 : 2), c = this.cuffs[i].quaternion; this.fists[i].scale.setScalar(mine ? 0.001 : 1); if (!mine || !H) { c.copy(FIST_CUFF[i]); continue; }
      const gun = this.heldGun; c.copy(this.sh[i].quaternion).multiply(this.el[i].quaternion).multiply(this.ha[i].quaternion).invert().multiply(this.weaponMount.quaternion).multiply(gun.group.quaternion).multiply(gun.pivot.quaternion).multiply(H.Q[i]);
    }
  }
  // Has this arm got there? (how far its wrist is from where it should be, both in the torso's space)
  there(i, at, off) { return _t4.copy(this.ha[i].position).applyQuaternion(this.el[i].quaternion).add(this.el[i].position).applyQuaternion(this.sh[i].quaternion).add(this.sh[i].position).distanceToSquared(at) < off * off; }

  update(dt, s) {
    const afloat = s.riding && (s.seat === 'helm' || s.seat === 'crew');
    this.readyHands(dt, s.mode === 'ground' && s.weapon === 'rifle' && (!s.riding || afloat) && !s.climb && !s.vault && !(s.knife > 0 && !s.choke) && !(this.throwK > 0.02) && !s.disarmed ? s.gun : null); this.act(dt, s); if (s.disarmed && s.mode !== 'dead' && s.gun) this.dropGun(dt, s); this.putHands(); this.pits();
  }

  act(dt, s) {
    this.unfixLegs(); const afloat = s.riding && (s.seat === 'helm' || s.seat === 'crew');
    if (s.mode === 'dead') { this.slung = false; if (s.gun) s.gun.pivot.visible = true; if (s.down) Arrest.fallen(this, dt, s); else this.lieDown(dt, s); this.dropGun(dt, s); return; }
    if (!s.disarmed) this.gunFall = null; if (this.zip && !s.arrest && !s.bound) Arrest.putAway(this);
    if (s.climb) { this.fall = null; this.clock += dt; this.climbPose(dt, s); return; }
    this.climbAge = 0; if (this.clb) { this.clb = null; this.clbGo = 0; }
    this.fall = null; this.clock += dt;
    // Going prone takes a moment: down on a knee, a hand to the ground, then flat (0.85 s); getting up
    // is the same backwards, a little quicker. While it lasts the body counts as prone.
    const pw = s.prone && s.mode === 'ground' && !s.riding ? 1 : 0;
    if (pw && !(this.proneT > 0)) this.fromLow = this.lowT || 0; else if (!pw && this.proneT > 0) this.fromLow = lerp(this.fromLow || 0, s.crouch ? 1 : 0, 1 - Math.exp(-10 * dt)); // (what he goes down from, or comes up into: a crouch or his full height)
    this.proneT = lim((this.proneT || 0) + (pw ? dt / 0.85 : -dt / 0.7), 0, 1);
    if (!pw && this.proneT > 0 && (s.mode !== 'ground' || s.riding || s.climb || s.vault)) this.proneT = 0;
    if (!s.prone && this.proneT > 0) s = { ...s, prone: true };
    const kneelK = ease(0, 0.45, this.proneT), flatK = ease(0.38, 1, this.proneT); this.flatK = flatK;
    const fade = (r) => 1 - Math.exp(-r * dt), k = fade(16), sp = s.speed;
    const onFeet = s.mode === 'ground' && !s.riding && !s.prone && !s.chute, vault = onFeet && s.vault ? s.vault : null, air = onFeet && !s.onGround && !vault;
    const low = onFeet && s.crouch && s.onGround, gun = s.mode === 'ground' && s.weapon === 'rifle' && (!s.riding || afloat) && !s.disarmed ? s.gun : null;
    const pace = low ? Math.min(1, sp / 0.9) : 0, run = ease(2, 5, sp), reload = gun && (gun.reloading || s.reloading);
    const ready = s.ready ?? (s.low || s.sprint ? 0 : 1); // (a guard's; the player's own is set for him)
    this.rdy += (ready - this.rdy) * fade(s.snap ? 60 : 11); this.spr += ((s.sprint && !s.snap ? 1 : 0) - this.spr) * fade(s.snap ? 40 : 7); this.rel += ((reload ? 1 : 0) - this.rel) * fade(10);
    this.lowT = low ? Math.min(1, this.lowT + dt * 4) : 0;
    const rdy = this.rdy, W = this.step * Math.PI * 2, breath = Math.sin(this.clock * 1.5), drop = s.land || 0;

    this.lie(dt, s, onFeet && !vault && !air && !(s.swim > 0.5));
    // ---- trunk ----
    let hipsY = 0.955, hipsZ = 0, hipsX = 0, hipsRX = 0, hipsRY = 0, hipsRZ = 0, torsoRX = 0, torsoRY = 0, torsoRZ = 0, headX = 0, headY = 0, headZ = 0;
    if (s.jump) [hipsX, hipsY, hipsZ, hipsRX, hipsRY, hipsRZ, torsoRX, torsoRY, torsoRZ, headX, headY] = s.jump.trunk(); // off the helicopter's bench and under his canopy (jump.js)
    else if (s.seat === 'helm' || s.seat === 'crew') { hipsY = 0.41; hipsZ = 0.03; hipsRX = -0.06; torsoRX = -0.2 + 0.03 * breath; const b = s.seat === 'helm' ? -0.12 : 0.1; torsoRY = b; headX = 0.1; if (gun) { const t = lim(s.look || 0, -1.6, 1.6) * rdy; hipsRY = t * 0.3; torsoRY = b * (1 - rdy) + t * 0.45; torsoRX += 0.06 * rdy; } } // sat on the side of a boat, leaning forward a little
    else if (s.seat === 'gun') { hipsRX = -0.03; torsoRX = -0.16 + 0.02 * breath; headX = 0.1 + (s.lay || 0) * 0.5; } // stood in the roof hatch, leaning into the gun
    else if (s.seat) { hipsY = 0.43; hipsZ = 0.06; hipsRX = 0; torsoRX = -0.06; headX = 0.05; } // in the pilot's seat
    else if (s.riding) { hipsY = 0.98; hipsZ = 0.17; hipsRX = -0.2; torsoRX = -0.28; headX = 0.02; } // sat on a real-sized bike
    else if (s.chute === 'fall') { hipsY = 1.0; hipsRX = -1.35; torsoRX = 0.3; headX = -0.5; } // belly to earth, arched
    else if (s.chute) { hipsY = 0.98; hipsRX = 0.12; torsoRX = -0.05; headX = -0.15; } // hanging in the harness
    else if (s.prone) {
      const g = s.ground || (() => 0), p = Math.atan(lim(g(0, 0.5) - g(0, -0.5), -0.6, 0.6)), lie = Math.atan(lim((g(0.25, -0.2) - g(-0.25, -0.2)) * 2, -0.7, 0.7)) * flatK; // (the ground's slope along him, and across)
      // the crawl (crawl.js), eased into and out of; with the gun in his hands he keeps his chest and shoulders quiet
      this.crawl = ((this.crawl || 0) + dt * (sp / Crawl.CYCLE) * Math.PI * 2) % (Math.PI * 2);
      this.crawlW = Math.min(flatK, (this.crawlW || 0) + (lim((sp - 0.05) / 0.3, 0, 1) - (this.crawlW || 0)) * fade(9));
      const cw = this.crawlW, C = Crawl.trunk(this.crawl, _tk), qt = cw * (gun && !this.slung ? 0.35 : 1);
      const flatY = lerp(0.19, C.y, cw) + (g(0, 0.5) + g(0, -0.5)) / 2 / SIZE;
      const fl = this.fromLow || 0; hipsY = lerp(lerp(lerp(0.955, 0.6, fl), 0.52, kneelK), flatY, flatK); hipsZ = lerp(0, 0.06, kneelK) * (1 - flatK) + C.z * cw;
      hipsRX = lerp(lerp(-0.2 * fl, 0.04, kneelK), lerp(-1.45, C.hx, cw) - p, flatK);
      hipsRY = C.hy * qt - lie; hipsRZ = C.hz * qt; hipsX = C.x * qt;
      torsoRX = lerp(lerp(-0.16 * fl, -0.62, kneelK), lerp(0.2 + breath * 0.012, C.tx, cw), flatK); torsoRY = C.ty * qt; torsoRZ = C.tz * qt;
      if (s.use && s.use.kind === 'drone') torsoRX += 0.24 * flatK; // chest up off the ground, propped on his left forearm
      headX = -0.1 * qt; // his eyes on the ground a few metres ahead
    } else if (vault) { const P = this.vaultPlan(vault); hipsY = P.hipsY; hipsZ = P.hipsZ; hipsRX = P.hipsRX; torsoRX = P.torsoRX; torsoRZ = P.torsoRZ; headX = P.headX; }
    else if (air) { hipsY = 0.96; hipsRX = -0.08; torsoRX = -0.14; }
    else if (low) { // hunched over bent legs, weight rolling from foot to foot
      const w = W - 0.56 * Math.PI, roll = Math.cos(w);
      hipsY = 0.6 + (0.05 - Math.cos(w * 2) * 0.016) * pace + 0.13 * (this.land.fall + this.land.rise); hipsX = -roll * 0.03 * pace;
      hipsRX = -0.2 - 0.16 * pace; torsoRX = -0.16 - 0.14 * pace;
      const bx = (this.boxK = (this.boxK || 0) + ((s.boxed ? 1 : 0) - (this.boxK || 0)) * fade(s.boxed ? 12 : 20)); if (bx > 0.01) { hipsY -= 0.16 * bx; hipsZ += 0.12 * bx; hipsRX -= 0.12 * bx; torsoRX -= 0.38 * bx; headX += 0.36 * bx; } // (squatting under his crate: box.js)
      hipsRY = Math.sin(w) * 0.13 * pace * Math.sign(s.fwd ?? 1) - 0.2 * rdy; torsoRY = -hipsRY - 0.3 * rdy;
    } else {
      // upright: the hips sink over the planted foot and rise as it pushes off
      const go = Math.min(1, sp / 1.2), fwd = lim((s.fwd ?? sp) / (sp || 1), -1, 1), bob = Math.cos((W - (this.duty ?? 0.6) * Math.PI) * 2);
      hipsY = 0.974 - 0.026 * rdy - go * lerp(0.022, 0.045, run) - bob * go * lerp(0.016, 0.034, run); hipsY -= 0.1 * this.land.fall; hipsX = -Math.sin(W + 0.5) * 0.018 * go * (1 - run);
      hipsRX = -0.05 * run * fwd; hipsRY = -0.3 * rdy * (1 - run * 0.5) - Math.cos(W) * lerp(0.07, 0.16, run) * go * fwd;
      torsoRX = -0.02 - 0.09 * rdy - (0.1 * run + 0.16 * this.spr) * fwd + breath * 0.01;
      torsoRY = -hipsRY * (1 - 0.55 * rdy) - 0.2 * rdy + Math.cos(W) * 0.06 * run * go; torsoRZ = Math.sin(W) * 0.02 * go;
      // the pelvis drops on the side of the swinging leg and the chest leans against it; standing, the
      // weight drifts slowly from foot to foot
      hipsRZ = -Math.sin(W) * lerp(0.045, 0.03, run) * go; torsoRZ += Math.sin(W) * 0.03 * go;
      hipsX += Math.sin(this.clock * 0.37) * 0.012 * (1 - go); hipsRZ += Math.sin(this.clock * 0.37) * 0.015 * (1 - go);
      torsoRX += -0.04 * run * go * (1 - rdy * 0.5); // the run leans into it
    }
    // Moving sideways or on a diagonal, the hips turn towards where he is going (backwards, away from it)
    // and the chest twists back to keep the gun on its mark: the legs then stride along their own line and
    // never sweep through each other. Upper body, head and gun are where they would have been.
    // Of the two ways to face (into the motion, or away from it walking backwards) he takes the one nearer
    // to how the hips already stand: bladed to the right with a rifle up, so a right-hander moving left
    // backs away to the left, hips still open to the right, rather than wrenching them round.
    const blade = this.rdy * (low ? 0.2 : 0.3 * (1 - 0.5 * run)); // the hips' own turn to the right, aiming
    let lt = 0;
    if (onFeet && !vault && !s.use && !s.drag && !s.grab && (!s.held || s.led) && sp > 0.3) {
      const a = Math.atan2(s.side ?? 0, s.fwd ?? sp), rb = a - Math.sign(a) * Math.PI;
      const df = Math.abs(a - blade), db = Math.abs(rb - blade);
      this.legBack = this.legBack ? db < df + 0.3 : db < df - 0.3;
      lt = (lim(this.legBack ? rb : a, -Math.PI / 2, Math.PI / 2) - blade) * lim((sp - 0.3) / 0.7, 0, 1);
      if (s.choke || s.held) lt = lim(lt, -0.45, 0.45); // (chest to back with another man: he steps across rather than turning)
    }
    this.legTurn = (this.legTurn || 0) + (lt - (this.legTurn || 0)) * fade(7);
    this.bladeT = blade;
    hipsRY -= this.legTurn; torsoRY += this.legTurn * 0.8; // the chest comes round a little with the hips; the arms do the rest
    const kneel = onFeet && !air && s.use && s.use.kind === 'plant', captive = onFeet && !!s.captive;
    if (captive) { hipsY = 0.47; hipsZ = 0.14; hipsRX = 0.12; hipsRY = 0; torsoRX = -0.22 + breath * 0.015; torsoRY = 0; torsoRZ = 0.04; headX = -0.4; }
    if (kneel) { const down = ease(0.62, 1.25, s.use.time) * (1 - ease(3.4, 3.72, s.use.time)); hipsY = 0.52 - 0.06 * down; hipsZ = 0.06; hipsRX = 0.05 - 0.13 * down; hipsRY = 0; torsoRX = -0.5 - 0.6 * down + breath * 0.01; // (right down over it, close enough to work the keys)
      torsoRY = 0; torsoRZ = 0; }
    if (onFeet && !air && s.use && s.use.kind === 'case') { const l = ease(0, 0.4, s.use.time) * (1 - ease(3.7, 4.1, s.use.time)); torsoRX = lerp(torsoRX, -0.36, l); hipsRX = lerp(hipsRX, -0.08, l); hipsZ += 0.05 * l; hipsRY *= 1 - l; torsoRY *= 1 - l; torsoRZ *= 1 - l; } // (bent over what lies on the bench)
    const dress = onFeet && !air && s.use && s.use.kind === 'wrap' && s.use.leg; // down on his right knee, over his left thigh
    if (dress) { const l = ease(0, 0.4, s.use.time) * (1 - ease(WRAP.end - 0.28, WRAP.end, s.use.time)); hipsY = lerp(hipsY, 0.5, l); hipsZ = lerp(hipsZ, 0.06, l); hipsRX = lerp(hipsRX, 0.02, l); hipsRY *= 1 - l; torsoRX = lerp(torsoRX, -0.36, l); torsoRY *= 1 - l; torsoRZ *= 1 - l; }
    const sit = onFeet && !air && s.use && s.use.kind === 'rest'; // sat on the ground, knees up, forearms on them
    if (sit) { hipsY = 0.2 + breath * 0.004; hipsZ = 0.2; hipsRX = 0.12; hipsRY = 0; hipsRZ = 0; torsoRX = -0.32 + breath * 0.02; torsoRY = 0; torsoRZ = 0; }
    if (sit && s.use.seat) { hipsY = 0.62 + breath * 0.004; hipsZ = 0.02; hipsRX = 0.02; torsoRX = -0.3 + breath * 0.02; } // on a log
    // eating, lying hurt, seeing to him, counting stores: the men of the friendly posts (chores.js)
    const act = onFeet && !air && s.act ? s.act : null, A = act && act.kind !== 'carry' ? Chores.trunk(this, act, breath) : null; if (!act) Chores.putAway(this);
    if (A) { hipsX = 0; hipsY = A.y; hipsZ = A.z; hipsRX = A.rx; hipsRY = A.ry; hipsRZ = 0; torsoRX = A.tx; torsoRY = A.ty; torsoRZ = A.tz; this.gy[0] = this.gy[1] = 0; }
    // One man holding the other: whatever the hips do in walking, the chest above them stays square to the front and upright,
    // on both, or the arm comes off the neck and the two go through each other.
    if (s.held) { const go = s.led ? lim((sp - 0.3) / 0.7, 0, 1) : 0; hipsY = lerp(0.9, hipsY - 0.05, go); hipsX *= go; hipsRX = 0.08; hipsRY *= go; hipsRZ *= go; torsoRX = 0.16; torsoRY = -hipsRY; torsoRZ = -hipsRZ; headX = 0.35; }
    if (s.choke) { const w = ease(0, 0.4, s.choke.ko), h = ease(0.4, 0.52, s.choke.ko), o = ease(0.7, 1, s.choke.ko); hipsRX = 0; torsoRZ = -hipsRZ; torsoRX = -0.05 - 0.12 * h * (1 - o); torsoRY = (0.16 - 0.5 * w + 0.75 * h) * (1 - o) - hipsRY; headX = -0.05; } // (the wind-up and the blow)
    const AR = onFeet && s.arrest ? Arrest.trunk(this, s.arrest, breath) : null; // holding a man up and tying his hands, or being that man
    if (AR) { const w = AR.full, to = (a, b) => lerp(a, b, w); hipsX = to(hipsX, 0); hipsY = to(hipsY, AR.y); hipsZ = to(hipsZ, AR.z); hipsRX = to(hipsRX, AR.rx); hipsRY = to(hipsRY, AR.ry); hipsRZ = to(hipsRZ, 0); torsoRX = to(torsoRX, AR.tx); torsoRY = to(torsoRY, AR.ty); torsoRZ = to(torsoRZ, AR.tz); headX = to(headX, AR.hx); }
    if (s.grab) { hipsY = 0.93; hipsRX = 0; hipsRY = 0.2; torsoRX = -0.14; torsoRY = -0.1; }
    if (onFeet && !vault && !air) hipsY += Math.min(0, this.gy[0], this.gy[1]) - drop * 0.35 * (low ? 0.4 : 1);
    torsoRX -= drop * 0.5;
    if (s.tote) { torsoRX -= 0.12; torsoRZ -= 0.06; } // (under the weight of him)
    if (s.pick > 0) { torsoRX -= 0.5 * s.pick; headX += 0.4 * s.pick; } // bent over something on the ground
    // A parachute landing: feet together, knees give at once and deep, the body folds forward over them
    // with a hand going down to the ground; a moment there, then up out of it.
    const td = s.touchdown || 0, tk = td > 0.88 ? (1 - td) / 0.12 : td > 0.45 ? 1 : td / 0.45, tdk = tk * tk * (3 - 2 * tk);
    this.tdk = onFeet ? tdk : 0;
    if (this.tdk > 0) { hipsY -= 0.42 * tdk; hipsZ += 0.1 * tdk; hipsRX -= 0.12 * tdk; torsoRX -= 0.62 * tdk; headX += 0.38 * tdk; hipsRY *= 1 - tdk; torsoRY *= 1 - tdk; }
    if (s.drag && onFeet) { // upright, leaning into it, his weight ahead of his feet, every step a heave against the dead weight behind him
      const heave = Math.max(0, Math.sin(W * 2)) * Math.min(1, sp / 1.2);
      torsoRX -= 0.27 + 0.07 * heave; hipsRX -= 0.1; hipsY -= 0.05 + 0.02 * heave; hipsZ += 0.03; torsoRY += 0.2; torsoRZ += 0.05 * Math.sin(W);
    }
    const daze = s.flashed && !s.grab && !s.held, dc = this.clock;
    if (daze && onFeet) { torsoRX -= 0.16 + Math.sin(dc * 1.6) * 0.04; torsoRY += 0.12 + Math.sin(dc * 1.3) * 0.1; torsoRZ += Math.sin(dc * 1.9) * 0.05; hipsY -= 0.03; } // down in a crouch, reeling
    if (s.leanF !== undefined && onFeet && !s.choke && !s.held) { // the weight goes ahead of the feet setting off, back over the heels stopping, into a turn
      const f = lim(s.leanF, -12, 12), r = lim(s.leanR, -12, 12); hipsRX -= f * 0.011; torsoRX -= f * 0.013; headX += f * 0.012; hipsRZ -= r * 0.012; torsoRZ -= r * 0.009; hipsY -= Math.min(0.05, (Math.abs(f) + Math.abs(r)) * 0.004);
    }
    // a blow knocks the shoulders back
    if (s.recoil && !gun) torsoRX += s.recoil; else if (s.recoil > 0.12) { torsoRX += (s.recoil - 0.1) * 1.6; torsoRZ += (s.recoil - 0.1) * 0.8; }
    // hit: knocked the way the round was going (back if from the front, over and twisted if from the
    // side), in at once and settling over half a second, the hips giving a little under it
    if (s.hitAge !== undefined && s.hitAge < 0.8 && onFeet) {
      const e = s.hitAge, j = (e < 0.05 ? e / 0.05 : Math.exp(-(e - 0.05) * 5.5)) * (s.hitK || 1);
      torsoRX -= s.hitF * j * 0.5; torsoRZ -= s.hitR * j * 0.42; torsoRY += s.hitR * j * 0.38; headX -= s.hitF * j * 0.25;
      hipsZ -= s.hitF * j * 0.05; hipsX += s.hitR * j * 0.05; hipsY -= j * 0.03;
    }
    // In the water: laid out along the surface, the chest rising with the pull for a breath and going down into the glide;
    // stopped in deep water, more upright, treading it. (swim.js says how far he is into it.)
    const swim = onFeet && !vault ? s.swim || 0 : 0;
    if (swim > 0) {
      const S = (this.stk = sample(STROKE.body, s.stroke, this.stk)), tread = (this.tread = (this.tread || 0) + ((s.rim ? 0.12 : 1) * (1 - s.swimGo) * (s.gunUp ? 1 : ease(1.3, 2.1, s.deep)) * (s.under ? 0.45 : 1) - (this.tread || 0)) * fade(s.gunUp ? 9 : 4)), idle = 1 - s.swimGo;
      const rise = lerp(S[0], 0.35 + breath * 0.08, idle), to = (a, b) => lerp(a, b, swim);
      this.heave = (this.heave || 0) + ((s.gunUp ? 0.17 : 0) - (this.heave || 0)) * fade(6); hipsY = to(hipsY, lerp(0.38 + 0.01 * rise, 0.02 + breath * 0.012, tread) + this.heave); // (kicking himself up, to keep the gun clear of the water)
      hipsZ = to(hipsZ, lerp(0.16, 0.02, tread)); hipsX = to(hipsX, 0);
      hipsRX = to(hipsRX, lerp(-1.5 + 0.19 * rise, -0.42, tread)); torsoRX = to(torsoRX, lerp(0.05 + 0.25 * rise, 0.06, tread));
      hipsRY = to(hipsRY, 0); torsoRY = to(torsoRY, 0); hipsRZ = to(hipsRZ, 0); torsoRZ = to(torsoRZ, 0);
      headX = to(headX, lerp(-0.5 * (1 - rise) + 0.06, 0.08, tread) - (s.pitch || 0) * 0.45);
    } else this.tread = this.heave = 0;
    const kj = s.jump ? s.jump.age < 0.3 ? k : 1 : k, L = (o, p, t) => { o[p] += (t - o[p]) * kj; }; // (what is on a curve already is not smoothed again)
    const hp = this.hips.position, hr = this.hips.rotation, tr = this.torso.rotation;
    L(hp, 'x', hipsX); L(hp, 'y', hipsY); L(hp, 'z', hipsZ); L(hr, 'x', hipsRX); L(hr, 'y', hipsRY); L(hr, 'z', hipsRZ); L(tr, 'x', torsoRX); L(tr, 'y', torsoRY); L(tr, 'z', torsoRZ);
    const inv = _qi.copy(this.hips.quaternion).multiply(this.torso.quaternion).invert(); // turns the body's space into the torso's

    // ---- head: looks where its owner does, however the body is bent; cheek down on the stock to aim ----
    const aimed = gun ? rdy * (1 - this.rel) * (1 - (this.blk || 0)) : 0, look = afloat ? lim(s.look || 0, -1.7, 1.7) : lim(s.look || 0, -1.25, 1.25);
    if (A) Chores.head(this, act, A, inv, k);
    else if (!s.use) {
      _qh.setFromEuler(_ey.set((s.drag ? s.pitch * 0.15 - 0.4 : s.pitch * 0.75) - 0.2 * aimed + headX - this.rel * 0.3, look * (0.85 + 0.15 * rdy) + 0.05 * aimed + this.rel * 0.12, headZ - 0.2 * aimed));
      if (daze) _qh.setFromEuler(_ey.set(-0.34 + Math.sin(dc * 1.6) * 0.08, -0.12 + Math.sin(dc * 2.7) * 0.24 + Math.sin(dc * 4.3 + 1) * 0.08, 0.06 + Math.sin(dc * 2.1 + 0.6) * 0.13)); // chin down behind his arm, the head rolling from side to side, as if to shake the ringing out of it
      if (s.jump) _qh.setFromEuler(_ey.set(headX, headY, 0));
      _q2.copy(inv).multiply(_qh);
      const bent = 2 * Math.acos(Math.min(1, Math.abs(_q2.w))); if (bent > 1.15) _q2.slerp(_q.identity(), 1 - 1.15 / bent); // necks only go so far
      this.head.quaternion.slerp(_q2, kj);
    }

    // ---- hands ----
    // Crawling he needs both his arms: the gun is simply not there, and is in his hands again the very frame it is wanted (s.sling: the player's, Reaper 2's)
    const slung = !!(s.sling && gun && s.prone); if (gun) gun.pivot.visible = !slung; const drawn = this.slung && !slung; this.slung = slung;
    const use = this.heal && s.mode === 'ground' && (s.weapon === 'item' || s.use?.task) && s.use ? s.use : null;
    if (this.heal) this.heal.update(dt, use);
    this.throwK += ((s.throwing ? 1 : 0) - this.throwK) * fade(12);
    const toss = !s.grab && s.knife > 0 ? 1 - s.knife : 0, cock = Math.max(this.throwK, s.knife > 0 && !s.grab ? 1 : 0);
    const cuffing = AR && !gun;
    const mode = cuffing ? 'arrest' : A ? 'act' : daze ? 'daze' : s.grab ? 'grab' : s.choke ? 'choke' : s.held ? 'held' : use ? 'use' : s.riding && !gun ? 'ride' : slung ? 'slung' : gun ? 'gun' + gun.id : 'free';
    if (mode !== this.armMode) { this.armMode = mode; this.armAge = drawn ? 9 : 0; }
    this.armAge += dt;
    this.near = s.walls && !(swim > 0.2) && (gun || mode === 'free') && !A && !vault && !s.drag ? s.walls : null; if (this.near) { this.torso.updateWorldMatrix(true, false); if (!this.near.n && !gun) this.near = null; }
    // hands travel to what they take hold of, and from then on stay on it
    const ka = this.armAge > 0.28 ? 1 : fade(22);
    if (s.jump) s.jump.arms(this); else if (s.tote) s.tote.tote(this, k); // (or a man over his shoulder: extract.js)
    else if (cuffing) Arrest.hands(this, s.arrest, s.arrest.man ? fade(26) : ka, this.body);
    else if (A) Chores.hands(this, act, inv, fade(13));
    else if (daze) { // the left forearm flung up across his eyes, going with his head; the gun forgotten in the other hand, sagging
      const q = this.head.quaternion;
      this.arm(0, _v.set(0.1, 0.2, -0.185).applyQuaternion(q).add(this.head.position), -0.7, 0.62, -0.62, ka); this.hand(0, null, ka);
      _gv.set(0.3, 0.13 + Math.sin(dc * 1.9 + 1) * 0.015, -0.24); _qg.setFromEuler(_ey.set(-0.42 + Math.sin(dc * 1.6) * 0.06, -0.3 + Math.sin(dc * 1.3) * 0.08, -0.25));
      if (gun) this.carry(gun, _gv, _qg, inv, fade(9), ka); else { this.arm(1, _gv, 1, -0.6, 0.5, ka); this.hand(1, null, ka); }
    } else if (s.choke) this.chokeHold(s, gun, inv, ka, fade);
    else if (s.held && gun) { // his hands go to the arm round his neck; the rifle swings on its sling
      for (const i of [0, 1]) { const o = i ? 1 : -1; this.arm(i, _v.set(o * 0.09, 0.47, -0.17), o, -0.8, -0.3, k); this.hand(i, null, k); }
      const mt = this.weaponMount; mt.position.lerp(_v.set(0.05, 0.14, -0.2), fade(8)); mt.quaternion.slerp(_q.setFromEuler(_eu.set(-1.25, 0.15, 0.4)), fade(8));
    } else if (s.rim && !(swim > 0)) { // both hands on a wheel in front of him; what he carries hangs on its sling, a pistol at his hip
      for (const i of [0, 1]) this.onWheel(i, s.rim, ka);
      if (gun) { const mt = this.weaponMount, small = gun.id === 'pistol'; mt.position.lerp(small ? _v.set(0.25, -0.06, 0.03) : _v.set(0.05, 0.14, -0.2), fade(12)); mt.quaternion.slerp(_q.setFromEuler(small ? _eu.set(-1.5, 0, 0) : _eu.set(-1.25, 0.15, 0.4)), fade(12)); }
    } else if (slung) { this.lieHands(s, dt);
    } else if (gun && !(swim > 0.2)) this.holdGun(dt, s, gun, inv, ka, { cock, toss, vault, look, breath, low });
    else if (s.grab) {
      // left hand clamps over the mouth and pulls the head back; the right reaches round to the
      // far side of the throat and sweeps the blade across it in one fast cut, then follows through
      const t = s.grab, kg = fade(24), out = lim((t - 0.72) / 0.15, 0, 1);
      const reach = ease(0.05, 0.24, t), cut = ease(0.27, 0.37, t), thru = ease(0.37, 0.5, t);
      this.arm(0, _v.set(-0.04 + 0.04 * out, 0.6 - 0.32 * out + 0.03 * cut, -0.42 + 0.14 * out + 0.05 * cut), -1, -0.5, 0.1, kg); this.hand(0, null, kg);
      _gv.set(lerp(0.3, -0.2, reach), lerp(0.3, 0.53, reach), lerp(-0.2, -0.5, reach)); // wound up at the left of his neck
      _gv.set(lerp(_gv.x, 0.26, cut), _gv.y - 0.03 * cut, lerp(_gv.z, -0.46, cut)); // across
      _gv.set(lerp(_gv.x, 0.44, thru), _gv.y - 0.1 * thru, lerp(_gv.z, -0.26, thru)); // and away
      _gv.lerp(_v.set(0.32, 0.3, -0.16), out);
      this.arm(1, _gv, 1, -0.6, 0.5, kg); this.hand(1, null, kg);
    } else if (captive) for (const i of [0, 1]) { const o = i ? 1 : -1; this.arm(i, _v.set(o * 0.06, 0.12, 0.2), o, -0.2, 1, k); this.hand(i, null, k); } // tied behind the back
    else if (s.held) for (const i of [0, 1]) { const o = i ? 1 : -1; this.arm(i, _v.set(o * 0.07, 0.49, -0.2), o, -0.6, -0.4, k); this.hand(i, null, k); }
    else if (s.chute === 'fall') for (const i of [0, 1]) { const o = i ? 1 : -1; this.arm(i, _v.set(o * 0.62, 0.62, -0.12), o, 0.2, 0.4, k); this.hand(i, null, k); }
    else if (s.chute) for (const i of [0, 1]) { const o = i ? 1 : -1, pull = s.toggles ? s.toggles[i] : 0; if (s.limp) { this.arm(i, _v.set(o * 0.27, -0.36, 0.02), o, 0.1, 0.3, fade(4)); this.hand(i, null, k); continue; } this.arm(i, _v.set(o * (0.28 + 0.06 * pull), 0.96 - 0.42 * pull, -0.04 - 0.06 * pull), o, -0.2, -0.5, fade(7)); this.hand(i, null, k); } // a toggle in each hand
    else if (s.seat === 'car') { // both hands on the steering wheel, going round with it
      const a = (s.steer || 0) * 0.9;
      for (const i of [0, 1]) { const o = i ? 1 : -1; this.arm(i, this.toTorso(_v.set(o * 0.18 * Math.cos(a), 0.735 + o * 0.18 * Math.sin(a), -0.4 - o * 0.05 * Math.sin(a))), o, -0.9, 0.25, k); _qh.setFromEuler(_eu.set(1.25, o * Math.PI / 2, 0)); this.hand(i, _q2.copy(inv).multiply(_qh), k); }
    } else if (s.seat === 'helm' && s.tiller) { // the left hand on the tiller, the other on the line beside him
      this.arm(0, this.toTorso(_v.copy(s.tiller)), -1, -0.4, 0.9, k); this.hand(0, null, k); this.arm(1, this.toTorso(_v.set(0.27, 0.47, -0.2)), 1, -0.3, 0.6, k); this.hand(1, null, k);
    } else if (s.seat === 'crew') { // one hand on the line, one on his knee
      this.arm(0, this.toTorso(_v.set(-0.27, 0.47, -0.22)), -1, -0.3, 0.6, k); this.hand(0, null, k); this.arm(1, this.toTorso(_v.set(0.24, 0.56, -0.28)), 1, -0.6, 0.5, k); this.hand(1, null, k);
    } else if (s.seat === 'gun') for (const i of [0, 1]) { // a hand on each of its grips, which rise as the muzzle drops
      const o = i ? 1 : -1; this.arm(i, this.toTorso(_v.set(o * 0.095, s.grip[0], s.grip[1])), o, -0.7, 0.35, k); _qh.setFromEuler(_eu.set(1.25, o * Math.PI / 2, 0)); this.hand(i, _q2.copy(inv).multiply(_qh), k); }
    else if (s.seat === 'pass' || s.seat === 'bench') for (const i of [0, 1]) { const o = i ? 1 : -1; this.arm(i, this.toTorso(_v.set(o * 0.13, 0.55, -0.2)), o, -0.6, 0.5, k); this.hand(i, null, k); } // hands on his knees
    else if (s.seat) { // the cyclic in the right hand between the knees, the collective in the left
      this.arm(1, this.toTorso(_v.set(0.03, 0.59, -0.33)), 1, -0.6, 0.3, k); _qh.setFromEuler(_eu.set(1.35, Math.PI / 2, 0)); this.hand(1, _q2.copy(inv).multiply(_qh), k);
      this.arm(0, this.toTorso(_v.set(-0.24, 0.47, -0.1)), -1, -0.7, 0.2, k); _qh.setFromEuler(_eu.set(0.9, -Math.PI / 2, 0)); this.hand(0, _q2.copy(inv).multiply(_qh), k);
    } else if (s.riding) {
      const a = (s.steer || 0) * 0.35;
      for (const i of [0, 1]) { const o = i ? 1 : -1; this.arm(i, this.toTorso(_v.set(o * 0.34 * Math.cos(a), 1.34, -0.43 - o * 0.34 * Math.sin(a))), o, -0.35, 0.4, k); _qh.setFromEuler(_eu.set(1.1, o * Math.PI / 2, 0)); this.hand(i, _q2.copy(inv).multiply(_qh), k); }
    } else if (s.drag && !use) {
      // the right hand down behind, arm straight, locked round his wrist and taking the weight with
      // each step; the left swings free for balance
      const go = Math.min(1, sp / 1.5), tug = Math.sin(W * 2) * 0.035 * go;
      this.arm(1, _v.set(0.29, -0.13 + tug * 0.5, 0.12 + tug), 1, -0.3, 0.6, k); this.hand(1, null, k);
      this.arm(0, _v.set(-0.27, -0.1 + Math.abs(Math.cos(W)) * 0.03 * go, -0.14 + Math.cos(W) * 0.12 * go), -0.6, -0.1, 1, k); this.hand(0, null, k);
    } else if (swim > 0.2) { this.swimArms(s, fade(swim < 1 ? 11 : 26), gun); if (gun) this.holdGun(dt, s, gun, inv, ka, { cock, toss, vault, look, breath, low }); this.palms &= ~(this.on & 3); } // (a pistol, under water or held up out of it)
    else if (!use) {
      const sw = Math.min(1, sp / 4) * (low ? 0.25 : 1), c = Math.cos(W) * sw, item = s.weapon === 'item', bend = 0.25 + 1.0 * run;
      for (const i of [0, 1]) {
        const o = i ? 1 : -1;
        if (s.prone) { if (!i) this.lieHands(s, dt); continue; }
        else if (vault && !i) this.vaultHand(k);
        else if (i && cock > 0.05) this.throwArm(cock, toss, k);
        else if (i && item) this.arm(1, _v.set(0.2, 0.12, -0.34 + c * 0.04), 1, -0.8, 0.3, k);
        else { _v.set(o * (0.27 - 0.05 * run), low ? 0.0 : -0.12 + 0.18 * run + Math.abs(c) * 0.06 * run, -0.06 - 0.12 * run + o * c * lerp(0.17, 0.26, run) - (low ? 0.16 : 0)); this.arm(i, _v, o * 0.6, -0.1, 1, k * (bend > 0 ? 1 : 1)); }
        this.hand(i, null, k);
      }
    }
    if (this.tdk > 0.02) { this.arm(0, this.toTorso(_v.set(-0.26, 0.12, -0.42)), -1, -0.3, 0.6, this.tdk); this.hand(0, null, this.tdk); } // a hand down to the ground
    if (s.pick > 0.01 && !s.grab) { const kp = lim(s.pick, 0, 1); this.arm(0, this.toTorso(_v.set(-0.1, 0.22, -0.5)), -1, -0.2, 0.6, kp); this.hand(0, null, kp); } // reaching down to pick something up
    if (act && !A) Chores.hands(this, act, inv, k); // (on his way with it)
    if (s.touch) { this.arm(s.touch.i, this.toTorso(_v.set(s.touch.x, s.touch.y, s.touch.z)), s.touch.i ? 1 : -1, -0.5, 0.3, s.touch.k); this.hand(s.touch.i, null, s.touch.k); } // on something that is there: a vehicle's door (visit.js)
    if (this.heal) {
      if (s.grab && !this.knife) { // made the first time it is drawn
        this.knife = new THREE.Group(); this.handR.add(this.knife);
        const bit = (w, h, d, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.z = z; m.castShadow = true; this.knife.add(m); };
        bit(0.028, 0.04, 0.12, 0, '#22231f'); bit(0.02, 0.075, 0.016, -0.068, '#3b3a31'); bit(0.007, 0.034, 0.17, -0.155, '#aab2b8');
      }
      if (this.knife) this.knife.visible = !!s.grab;
    }

    // ---- legs last, as planted feet depend on where the hips have got to ----
    if (AR && (s.arrest.man ? Math.abs(s.turn || 0) < 0.25 : s.arrest.near > 0.6)) { if (s.ground) for (const i of [0, 1]) this.gy[i] += (lim(s.ground(i ? 0.14 : -0.14, -0.1) / SIZE, -0.45, 0.45) - this.gy[i]) * fade(18); Arrest.legs(this, s.arrest); }
    else if (A) Chores.legs(this, act);
    else if (s.jump) s.jump.legs(this);
    else if (s.seat === 'helm' || s.seat === 'crew') for (const i of [0, 1]) { const o = i ? 1 : -1, q = s.seat === 'helm' ? -1 : 1, r = s.psi || 0; this.plant(i, q * 0.36 * Math.cos(r) + o * 0.12, 0.03, -0.3 - 0.1 * (o * q < 0 ? 1 : 0) * Math.cos(r) + 0.06 * q * Math.sin(r), 0.15); } // boots inboard, on the deck
    else if (s.seat === 'gun') for (const i of [0, 1]) { const o = i ? 1 : -1; this.plant(i, o * 0.15, 0.03, i ? 0.06 : -0.1, 0); }
    else if (s.seat === 'bench') for (const i of [0, 1]) { const o = i ? 1 : -1; this.plant(i, o * 0.15, -0.1 - i * 0.03, -0.4 - i * 0.05, 0.25); } // over the side, nothing under them
    else if (s.seat) for (const i of [0, 1]) { const o = i ? 1 : -1; this.plant(i, o * 0.13, 0.03, -0.55, 0.15); } // on the pedals
    else if (s.riding) for (const i of [0, 1]) { const o = i ? 1 : -1; this.plant(i, o * 0.22, 0.41, -0.04, 0); }
    else if (s.chute) for (const i of [0, 1]) { const o = i ? 1 : -1, leg = this.legs[i], ff = s.chute === 'fall'; leg.q.setFromEuler(_eu.set(ff ? 0.15 : -0.12 - i * 0.1, 0, o * (ff ? 0.32 : 0.06))); leg.knee = ff ? -1.1 : -0.35 - i * 0.12; leg.ankle = ff ? -0.6 : -0.4; }
    else if (s.prone) {
      Crawl.legs(this, s, this.crawl || 0, this.crawlW || 0, THIGH, SHIN);
      if (this.flatK < 1) { // on the way down: a knee to the ground first, then the legs go back flat
        // (Between the two it is the foot that is moved and the knee that is pointed, and the leg found from those: turned straight from the one
        // set of angles to the other, the thigh spun round its own length and the boot went up behind his back.)
        const f = this.flatK, up = (1 - kneelK) * (this.fromLow || 0), P = _lp, lie = this._lie || (this._lie = [0, 1].map(() => ({ foot: V3(), pole: V3(), ankle: 0 })));
        const aim = (i, foot, pole) => { const l = this.legs[i]; this.legPoints(i, l.q, l.knee, l.ankle, P); _lv.copy(this.hp[i].position).applyQuaternion(this.hips.quaternion).add(this.hips.position); foot.copy(P.ankle); pole.copy(P.knee).sub(_lv); _v.copy(P.ankle).sub(_lv).normalize(); pole.addScaledVector(_v, -pole.dot(_v)).normalize(); };
        for (const i of [0, 1]) { aim(i, lie[i].foot, lie[i].pole); lie[i].ankle = this.legs[i].ankle; }
        this.plant(0, -0.15, 0, -0.36, 0); this.plant(1, 0.15, 0.02, lerp(0.5, 0.27, up), lerp(-1.25, -0.95, up));
        _q.copy(this.hips.quaternion).invert(); const back = _lq3.copy(_q);
        for (const i of [0, 1]) {
          const leg = this.legs[i], o = i ? 1 : -1, foot = _t1, pole = _t2; aim(i, foot, pole); const arc = Math.sin(Math.PI * f);
          foot.lerp(lie[i].foot, f); pole.lerp(lie[i].pole, f); if (!i) { foot.x += o * 0.13 * arc; foot.y += 0.15 * arc; pole.x += o * 0.55 * arc; } // (the left is drawn up beside him, knee out, and the foot set down in front)
          _lv.copy(this.hp[i].position).applyQuaternion(this.hips.quaternion).add(this.hips.position); const gy = s.ground ? s.ground(foot.x * SIZE, foot.z * SIZE) / SIZE : 0; foot.y = Math.max(foot.y, gy + 0.07);
          pole.copy(Crawl.hinge(_lv, foot, THIGH, SHIN, pole, gy + 0.062, o)); // (the knee on the ground, never in it: swung outward if it has to be)
          foot.sub(this.hips.position).applyQuaternion(back); pole.applyQuaternion(back);
          const L = lim(_v.copy(foot).sub(this.hp[i].position).length(), 0.15, THIGH + SHIN - 0.006); _jl.position = this.hp[i].position; this.limb(_jl, _jk, THIGH, SHIN, -1, foot, pole, 1);
          leg.q.copy(_jl.quaternion); leg.knee = Math.acos(lim((THIGH * THIGH + SHIN * SHIN - L * L) / (2 * THIGH * SHIN), -1, 1)) - Math.PI; leg.ankle = lerp(leg.ankle, lie[i].ankle, f);
        }
      }
    } else if (vault) { const F = this.vp.feet; for (const i of [0, 1]) this.plant(i, F[i].x, F[i].y, F[i].z, F[i].w); }
    else if (air) { this.plant(0, -0.13, hp.y - 0.64, -0.28, -0.25); this.plant(1, 0.13, hp.y - 0.78, 0.12, -0.6); }
    else if (captive) for (const i of [0, 1]) { const o = i ? 1 : -1; this.plant(i, o * 0.13, 0.03, 0.46, -1.35); }
    else if (kneel || (dress && s.use.time < WRAP.end - 0.22)) { this.plant(0, -0.15, 0, -0.36, 0); this.plant(1, 0.15, 0.02, 0.5, -1.25); }
    else if (sit && s.use.seat) { this.plant(0, -0.17, 0, -0.54, 0); this.plant(1, 0.19, 0, -0.46, 0); }
    else if (sit) { this.plant(0, -0.19, 0, -0.42, 0.15); this.plant(1, 0.21, 0, -0.34, 0.15); }
    else if (s.held && !(s.led && sp > 0.3)) { this.plant(0, -0.16, 0, -0.2, 0); this.plant(1, 0.14, 0, 0.12, -0.4); }
    else if (s.grab) { this.plant(0, -0.14, 0, -0.3, 0); this.plant(1, 0.16, 0, 0.2, -0.3); }
    else { if (swim < 1) this.stride(dt, s, low); if (swim > 0) this.swimLegs(s, swim); }
    // quick to follow the planted feet, a moment's ease into a new stance
    const moving = sp > 0.4 || low, kl = s.jump && s.jump.age >= 0.3 ? 1 : fade(s.prone && this.crawlW > 0.02 ? lerp(14, 240, this.crawlW ** 3) : air || vault || s.prone || s.riding || s.chute ? 14 : swim > 0.5 ? 24 : lerp(16, 48, low ? this.lowT : moving ? 1 : 0.3));
    for (const i of [0, 1]) {
      const leg = this.legs[i];
      this.hp[i].quaternion.slerp(leg.q, kl);
      this.kn[i].rotation.x += (leg.knee - this.kn[i].rotation.x) * kl;
      this.an[i].rotation.x += (leg.ankle - this.an[i].rotation.x) * kl;
    }
    this.groundLegs(s);
  }

  // Breaststroke (stroke.js): the hands press out and round and are swept in under the chest, then shoot forward; the heels
  // come up to the seat, turn out and whip round together; and he glides, stretched right out. Treading water, the hands
  // scull flat from side to side in front of him and the legs go round one after the other.
  swimArms(s, k, gun = null) { // (gun: in his right hand, which is then not for swimming)
    const A = (this.armK = sample(STROKE.arms, s.stroke, this.armK)), t = this.tread, go = s.swimGo, c = this.clock * 2.6;
    for (const i of [0, 1]) {
      if (s.rim) { this.onWheel(i, s.rim, k); continue; } if (i && gun) continue;
      const o = i ? 1 : -1, w = Math.sin(c), idle = 1 - go;
      _v.set(A[0] + 0.075 * Math.max(0, 1 - A[0] / 0.35), A[1], A[2]); // (a little apart where they meet: the fingers are straight, and would cross)
      if (idle > 0.01) _v.lerp(_t1.set(0.4 + 0.12 * w, lerp(0.62, 0.3, t), lerp(-0.2, -0.36, t) + 0.05 * Math.cos(c)), idle);
      if (s.work > 0.01) _v.lerp(_t1.set(0.15 + 0.03 * Math.sin(c * 2.3 + i * 2), 0.42 + 0.04 * Math.sin(c * 1.7 + i), -0.5), s.work);
      _v.x *= o; this.arm(i, _v, o, lerp(-0.25, -0.7, t), lerp(0.25, 0.35, idle), k);
      // palms down in the glide, turned out to press, in to sweep
      _qh.setFromEuler(_ey.set(0, o * lerp(A[3], 0.2 + 0.35 * Math.cos(c), idle), 0)); this.ha[i].quaternion.slerp(_qh.multiply(REST_HAND[i]), k);
      // and flat, the fingers straight and together: down in the glide, out and back against the water, in again under the chest; upright, sculling flat on it
      if (s.work > 0.5) continue; const turn = A[3], pull = lim((1.1 - A[1]) / 0.5, 0, 1); _v.set(o * Math.sin(turn), -0.9 * pull, -Math.cos(turn));
      if (idle > 0.01) _v.lerp(_t1.set(o * 0.35 * Math.cos(c), -t, t - 1), idle); this.openPalm(i, _v, 0.04, k);
    }
  }
  // Both arms of a man lying down with nothing in his hands: at rest on his forearms, or crawling (crawl.js).
  lieHands(s, dt) {
    const f = this.flatK, cw = this.crawlW || 0, fade = (r) => 1 - Math.exp(-r * dt);
    if (cw > 0.02) Crawl.arms(this, s, this.crawl, fade(lerp(10, 240, cw * cw * cw)), UPPER, LOWER); if (cw >= 0.98) return;
    for (const i of [0, 1]) {
      const o = i ? 1 : -1; _v.set(o * 0.14, 0.62, -0.2);
      if (f < 1) _v.lerp(_t1.set(o * 0.24, 0.42, -0.42), (1 - f) * ease(0.2, 0.6, this.proneT)); // hands out to the ground as he goes down
      this.arm(i, _v, o * 0.9, -0.2, -0.8, fade(cw > 0.02 ? 12 * (1 - cw) : 16)); this.hand(i, null, fade(16));
    }
  }
  // One hand on the rim of a wheel (lab.js grip): it goes round with it a third of the way, lets go, reaches back and takes hold again,
  // the other hand half a turn of that behind it. The wheel stands upright in front of him, or lies flat under him.
  onWheel(i, G, k) {
    const o = i ? 1 : -1, u = (((G.turn / GRASP * 0.7 + i * 0.5) % 1) + 1) % 1, on = u < 0.7, b = on ? u / 0.7 : 1 - (u - 0.7) / 0.3, e = on ? b : b * b * (3 - 2 * b), lift = on ? 0 : Math.sin((u - 0.7) / 0.3 * Math.PI) * 0.09;
    const a = (i ? 0.15 : Math.PI + 0.15) + (e - 0.5) * GRASP, x = Math.cos(a) * (G.r + 0.01), f = Math.sin(a) * G.r, sy = Math.sin(G.yaw), cy = Math.cos(G.yaw);
    // (to his right cos, -sin; ahead of him -sin, -cos)
    if (G.up) _v.set(G.c.x + x * cy + sy * (0.03 + lift), G.c.y + f, G.c.z - x * sy + cy * (0.03 + lift)); else _v.set(G.c.x + x * cy - f * sy, G.c.y + 0.03 + lift, G.c.z - x * sy - f * cy);
    this.arm(i, this.toTorso(this.body.worldToLocal(_v)), o, -0.6, 0.35, k); this.hand(i, null, k);
  }
  swimLegs(s, swim) {
    const K = (this.legK = sample(STROKE.legs, s.stroke, this.legK)), t = this.tread, idle = 1 - s.swimGo;
    for (const i of [0, 1]) {
      const o = i ? 1 : -1, leg = this.legs[i], c = this.clock * 4.2 + i * Math.PI;
      let lift = K[0], out = K[1], roll = K[2], knee = K[3], ankle = K[4];
      if (idle > 0.01) { // the eggbeater under him; lying in the shallows, only a slow flutter
        const m = (a, b) => lerp(a, b, idle), e = lerp(0.12, 1, t);
        lift = m(lift, 0.05 + e * (0.85 + 0.22 * Math.sin(c)) - 0.05 * (1 - t)); out = m(out, 0.07 + 0.38 * t); roll = m(roll, t * 0.45 * Math.cos(c));
        knee = m(knee, -0.15 - t * (1.2 + 0.45 * Math.cos(c)) - (1 - t) * 0.12 * Math.sin(c)); ankle = m(ankle, lerp(-0.85, -0.25, t));
      }
      _q.setFromEuler(_es.set(lift, o * roll, o * out)); leg.q.slerp(_q, swim); leg.knee = lerp(leg.knee, knee, swim); leg.ankle = lerp(leg.ankle, ankle, swim);
    }
  }

  // Where leg i's knee, ankle, ball of the foot and heel are, in the body's space, as its bones stand now
  // (thigh, knee and ankle angles as given, so a correction can be tried before it is made).
  legPoints(i, hq, knee, ankle, out) {
    const H = this.hips, h = this.hp[i];
    _lq.copy(H.quaternion).multiply(hq);
    out.knee.set(0, -THIGH, 0).applyQuaternion(_lq).add(_lv.copy(h.position).applyQuaternion(H.quaternion)).add(H.position);
    _lq.multiply(_lq2.setFromAxisAngle(X_AXIS, knee));
    out.ankle.set(0, -SHIN, 0).applyQuaternion(_lq).add(out.knee);
    _lq.multiply(_lq2.setFromAxisAngle(X_AXIS, ankle));
    out.ball.set(0, -ANKLE, -BALL).applyQuaternion(_lq).add(out.ankle);
    out.heel.set(0, -ANKLE, 0.06).applyQuaternion(_lq).add(out.ankle);
    return out;
  }

  // Nothing of a leg goes into the ground: a knee that would is lifted by turning the thigh, a foot by
  // bending the knee (or failing that, the ankle), each by the least that clears it. However the pose was
  // arrived at (a blend between two stances, a slope, a transition), the ground stays solid.
  // The legs as they were before groundLegs moved them: the smoothing carries on from these, so a correction
  // only ever shows for the frame it is made in and never builds on itself.
  unfixLegs() {
    const r = this.legRaw; if (!r) return;
    for (const i of [0, 1]) { this.hp[i].quaternion.copy(r[i].q); this.kn[i].rotation.x = r[i].k; this.an[i].rotation.x = r[i].a; }
    this.legRaw = null;
  }
  // Leg i's foot straight up by d, the boot tipped as it was: as a man picks his foot up, by his knee and hip.
  liftFoot(i, d, P) {
    const h = this.hp[i], kn = this.kn[i].rotation, an = this.an[i].rotation;
    _lv.copy(P.ankle); _lv.y += d; _lv.sub(this.hips.position).applyQuaternion(_lq3.copy(this.hips.quaternion).invert()).sub(h.position);
    const D = lim(_lv.length(), 0.25, THIGH + SHIN - 0.004), k = Math.acos(lim((THIGH * THIGH + SHIN * SHIN - D * D) / (2 * THIGH * SHIN), -1, 1)) - Math.PI;
    const u = _lu.set(0, -THIGH - SHIN * Math.cos(k), -SHIN * Math.sin(k)).applyQuaternion(h.quaternion);
    const turn = Math.atan2(_lv.z, -_lv.y) - Math.atan2(u.z, -u.y), t = Math.atan2(Math.sin(turn), Math.cos(turn)); // (forward and back)
    h.quaternion.premultiply(_lq2.setFromUnitVectors(u.normalize(), _lv.normalize()));
    an.x = lim(an.x - (k - kn.x) + t, -1.6, 0.9); kn.x = k;
  }
  groundLegs(s) {
    if (!s.ground || s.riding || s.chute || s.climb || (s.swim > 0.3 && s.deep > 1.6)) return; // (deep water: nothing under him to touch)
    const r = this.legStore || (this.legStore = [0, 1].map(() => ({ q: Q4(), k: 0, a: 0 })));
    for (const i of [0, 1]) { r[i].q.copy(this.hp[i].quaternion); r[i].k = this.kn[i].rotation.x; r[i].a = this.an[i].rotation.x; }
    this.legRaw = r;
    const gb = (p) => s.ground(p.x * SIZE, p.z * SIZE) / SIZE;
    const P = _lp, KNEE = 0.045, ANK = 0.04, OK = 0.004; // how far knee and ankle stand off the ground at the least (a leg lying flat on it)
    // the joints (thigh and knee put these right) and the sole (the ankle does)
    const jointIn = (p) => Math.max(KNEE - (p.knee.y - gb(p.knee)), ANK - (p.ankle.y - gb(p.ankle)));
    const soleIn = (p) => Math.max(-(p.ball.y - gb(p.ball)), -(p.heel.y - gb(p.heel)));
    for (const i of [0, 1]) {
      const hq = this.hp[i].quaternion, kn = this.kn[i].rotation, an = this.an[i].rotation;
      this.legPoints(i, hq, kn.x, an.x, P);
      // on his feet, a sole in the ground is a foot to be picked up, not an ankle to be wrung till it clears
      if (!s.prone) for (let n = 0, d; n < 2 && (d = Math.max(soleIn(P), ANK - (P.ankle.y - gb(P.ankle)))) > 0; n++) { this.liftFoot(i, d, P); this.legPoints(i, hq, kn.x, an.x, P); }
      if (jointIn(P) > OK) {
        // the least turn of the thigh, and for it the least change of the knee, that lifts both joints clear
        let found = false;
        for (let n = 0; n <= 24 && !found; n++) for (const sg of n ? [1, -1] : [1]) {
          const d = sg * n * 0.05; _lq3.copy(hq).multiply(_lq2.setFromAxisAngle(X_AXIS, d));
          for (let m = 0; m <= 40 && !found; m++) for (const sk of m ? [-1, 1] : [1]) {
            const k2 = kn.x + sk * m * 0.05; if (k2 > 0 || k2 < -2.7) continue;
            if (jointIn(this.legPoints(i, _lq3, k2, an.x, P)) <= OK) { hq.copy(_lq3); kn.x = k2; found = true; break; }
          }
        }
        this.legPoints(i, hq, kn.x, an.x, P);
      }
      if (soleIn(P) > (s.prone ? OK : 0.05)) {
        for (let n = 1; n <= 30; n++) {
          let done = false;
          for (const sg of [1, -1]) {
            const a2 = an.x + sg * n * 0.04; if (a2 > 0.9 || a2 < -1.6) continue;
            if (soleIn(this.legPoints(i, hq, kn.x, a2, P)) <= OK) { an.x = a2; done = true; break; }
          }
          if (done) break;
        }
      }
    }
  }

  // Wind up by the ear, then over the shoulder and away.
  throwArm(cock, toss, k) {
    const t = ease(0.05, 0.55, toss), back = ease(0.6, 1, toss);
    _v.set(lerp(0.36, 0.2, t), lerp(0.5, 0.34, t) + Math.sin(t * Math.PI) * 0.2 - back * 0.1, lerp(0.16, -0.52, t) + back * 0.2);
    this.arm(1, _v, 1, -0.3, 0.6, k);
  }

  // Over a wall or up onto something, worked out against the real obstacle: its near edge and its top.
  // Low and thin (over): a step vault, the left hand planted on the top and the right foot stepping up onto
  // it, the left leg tucked through, then down on the far side. Higher (up): a mantle, the left hand on the
  // edge, a foot scrabbling at the face, the right knee brought up onto the top, the body hauled over it,
  // and up to stand. (The right hand keeps hold of the gun throughout.)
  // Everything is fixed in the world and turned into the body's space, so a hand or a foot put on the
  // obstacle stays there while the body rises past it.
  vaultPlan(v) {
    const t = lim(v.t, 0, 1), P = (this.vp ||= { feet: [V3(), V3()], hand: V3() }), F = P.feet;
    let wx = v.to.x - v.from.x, wz = v.to.z - v.from.z, l = Math.hypot(wx, wz);
    if (l < 0.05) { wx = v.dx; wz = v.dz; l = Math.hypot(wx, wz) || 1; }
    wx /= l; wz /= l;
    const edge = v.edge ?? Math.max(0.3, v.over ? l - 1 : l - 0.15), ex = v.from.x + wx * edge, ez = v.from.z + wz * edge, rx = -wz, rz = wx; // rx,rz: to his right
    this.root.updateMatrix(); this.body.updateMatrix();
    const M = _mb.multiplyMatrices(this.root.matrix, this.body.matrix).invert();
    const at = (o, a, side, y) => o.set(ex + wx * a + rx * side, y, ez + wz * a + rz * side).applyMatrix4(M); // a point 'a' past the edge
    const bump = (a, b, c, d) => ease(a, b, t) * (1 - ease(c, d, t)), stand = (i, o) => o.set(i ? 0.14 : -0.13, 0, i ? 0.06 : -0.05);
    const top = v.top, gy = v.from.y, rise = top - gy;
    if (v.over) {
      P.handK = bump(0.02, 0.16, 0.5, 0.66); at(P.hand, 0.14, -0.16, top + 0.03);
      const step = bump(0.12, 0.3, 0.55, 0.72), tuck = bump(0.12, 0.35, 0.6, 0.85);
      P.hipsY = 0.9 - 0.14 * step - 0.16 * ease(0.82, 0.92, t) * (1 - ease(0.92, 1, t)); P.hipsZ = 0;
      P.hipsRX = -0.25 * tuck; P.torsoRX = -0.35 * bump(0.05, 0.3, 0.6, 0.9); P.torsoRZ = -0.22 * P.handK; P.headX = 0.25 * P.handK;
      // right foot: up onto the top and off it again; left: tucked up under him, passing over
      at(F[1], 0.12, 0.1, top + 0.01); F[1].w = 0; stand(1, _t1);
      if (t < 0.3) F[1].lerp(_t1.set(0.16, 0.3 * Math.sin(t / 0.3 * Math.PI), -0.15), 1 - ease(0.12, 0.3, t));
      else if (t > 0.55) F[1].lerp(_t1, ease(0.55, 0.95, t));
      stand(0, F[0]).lerp(_t1.set(-0.1, 0.55, -0.22), tuck); F[0].w = -0.6 * tuck;
    } else {
      const hold = bump(0.02, 0.14, 0.7, 0.86), knee = ease(0.2, 0.5, t), over = ease(0.55, 0.95, t);
      P.handK = hold; at(P.hand, 0.1, -0.2, top + 0.03);
      P.hipsY = 0.9 - 0.4 * knee * (1 - over); P.hipsZ = 0.06 * knee * (1 - over);
      P.hipsRX = -0.35 * bump(0.08, 0.35, 0.6, 0.95); P.torsoRX = -0.6 * bump(0.05, 0.3, 0.6, 0.95); P.torsoRZ = -0.15 * hold; P.headX = 0.45 * bump(0.05, 0.3, 0.6, 0.95);
      // right knee up and the foot onto the top; left toe on the face of it, pushing, then brought up
      at(F[1], 0.14, 0.12, top + 0.01); F[1].w = 0;
      if (t < 0.45) { const k = ease(0.1, 0.45, t); F[1].lerp(at(_t1, -0.35, 0.14, gy + 0.6 * rise * Math.sin(Math.min(1, t / 0.45) * Math.PI * 0.5)), 1 - k); }
      if (t > 0.7) F[1].lerp(stand(1, _t1), ease(0.7, 0.95, t));
      at(F[0], -0.08, -0.12, gy + Math.min(0.55, 0.45 * rise)); F[0].w = -0.7;
      if (t < 0.15) F[0].lerp(stand(0, _t1), 1 - ease(0, 0.15, t));
      if (t > 0.55) { F[0].lerp(stand(0, _t1), ease(0.55, 0.9, t)); F[0].w *= 1 - ease(0.55, 0.9, t); }
    }
    return P;
  }
  // the left hand on the obstacle, or reaching for it / coming back off it
  vaultHand(k) {
    const P = this.vp;
    _t3.set(-0.22, 0.0, -0.4).lerp(this.toTorso(_t1.copy(P.hand)), P.handK);
    this.arm(0, _t3, -0.8, 0.4 * P.handK, 0.6 + 0.4 * P.handK, Math.max(k, P.handK > 0.05 ? 0.5 : 0));
  }

  // The gun: braced in the shoulder and pointed at the target, or carried low across the chest.
  // A man held from behind: the left forearm across his throat, the pistol in the right hand beside his head; and the blow
  // with it that puts him out (s.choke.ko, 0 to 1).
  chokeHold(s, gun, inv, ka, fade) {
    const q = s.choke.ko, wind = ease(0, 0.38, q), hit = ease(0.4, 0.52, q), out = ease(0.62, 1, q), kg = fade(20);
    // the forearm crosses his throat, the hand locked on his far shoulder; it lets go of him as he drops
    this.arm(0, _v.set(lerp(0.11, -0.22, out), lerp(0.5, 0.16, out), lerp(-0.45, -0.26, out)), -1, -0.7, 0.1, kg); this.hand(0, null, kg);
    const P = _t1.set(0.27, 0.36, -0.2); P.lerp(_t2.set(0.33, 0.78, -0.02), wind); P.lerp(_t2.set(0.1, 0.6, -0.36), hit); P.lerp(_t2.set(0.26, 0.2, -0.24), out);
    _qg.setFromEuler(_ey.set(lerp(lerp(lerp(0.75, 1.5, wind), 0.1, hit), -0.7, out), lerp(0.1, 0.5, hit) * (1 - out), lerp(-0.1, 0.35, hit) * (1 - out)));
    if (!gun) { this.arm(1, P, 1, -0.6, 0.5, kg); this.hand(1, null, kg); return; }
    this.carry(gun, P, _qg, inv, kg, ka);
  }
  // The gun in the right hand alone: its grip at P, turned as q is in the body's space.
  carry(gun, P, q, inv, kg, ka) {
    const mt = this.weaponMount; mt.quaternion.slerp(_q3k.copy(inv).multiply(q), kg);
    // (the hand goes where the grip is: so the gun is set down with its grip at P)
    gun.group.updateMatrix(); gun.pivot.updateMatrix(); _mb.multiplyMatrices(gun.group.matrix, gun.pivot.matrix); _t2.copy(gun.right.position).applyMatrix4(_mb).applyQuaternion(mt.quaternion);
    mt.position.lerp(_t3.copy(P).sub(_t2), kg); mt.updateMatrix(); _gun.multiplyMatrices(mt.matrix, _mb);
    const turn = _qj.copy(mt.quaternion).multiply(gun.pivot.quaternion); _q2.copy(turn).multiply(gun.right.quaternion);
    if (this.grips[1]) { _t3.copy(this.grips[1]).applyMatrix4(_gun); this.on |= 1; } else _t3.copy(gun.right.position).applyMatrix4(_gun).add(_t2.copy(WRISTS[1]).applyQuaternion(_q2)); _qh.copy(_q2);
    this.arm(1, _t3, 1, -0.5, 0.5, 1); this.hand(1, _qh, ka);
  }
  // Gun and all, the whole of it is moved back out of a wall by as much as the muzzle or a hand on it would be in it.
  offWall(gun, mt, turn, pistol) {
    const by = _t7.set(0, 0, 0), T = this.torso, test = (v, m) => { T.localToWorld(v).add(by); _t5.copy(v); if (outOf(this.near, v, m)) by.add(v.sub(_t5)); };
    if (this.muzzle) { const M = _t6.set(0, 0, 0); for (let o = this.muzzle; o && o !== mt; o = o.parent) M.applyMatrix4(o.matrix); test(M.applyMatrix4(mt.matrix), 0.05); }
    for (const i of pistol ? [1] : [0, 1]) { const a = i ? gun.right : gun.left; test(_t6.copy(a.position).applyMatrix4(_gun).add(_t2.copy(WRISTS[i]).applyQuaternion(_q2.copy(turn).multiply(a.quaternion))), 0.1); }
    if (by.lengthSq() < 1e-8) return; const l = by.length(); if (l > 0.7) by.multiplyScalar(0.7 / l);
    mt.position.copy(T.worldToLocal(T.localToWorld(mt.position).add(by))); mt.updateMatrix(); _gun.multiplyMatrices(mt.matrix, gun.group.matrix).multiply(gun.pivot.matrix);
  }
  holdGun(dt, s, gun, inv, ka, { cock, toss, vault, look, breath, low }) {
    const mt = this.weaponMount, W = this.step * Math.PI * 2, rel = this.rel, seat = s.riding ? s.seat : null, wet = (s.under || s.gunUp) && s.swim > 0.2, going = seat || wet ? 0 : s.speed, spr = this.spr, run = ease(2, 5, going); // (seat: sat in a boat)
    if (this.dropped) this.dropped = false;
    const pipe = !!gun.spec.tube, up = s.prone ? 1 : Math.max(this.rdy, rel), away = Math.max(1 - lim(s.equip ?? 1, 0, 1), cock * 0.8, vault ? 0.9 : 0), sway = run * (1 - up);
    // which way it points, in the body's space
    _q1.setFromEuler(_ey.set(-0.62 + 0.3 * spr + Math.sin(W * 2) * 0.05 * sway + breath * 0.012, 0.62 + 0.28 * spr + Math.cos(W) * 0.09 * sway, 0.18 + 0.25 * spr));
    if (seat) _q1.setFromEuler(gun.spec.pistol ? _ey.set(-0.35, 0.15, 0) : _ey.set(1.05 + breath * 0.012, seat === 'helm' ? -0.45 : 0.45, 0)); // resting on his thigh, muzzle up and away over the side; a pistol, down along it
    if (pipe) _q1.setFromEuler(_ey.set(-0.1 + breath * 0.012 + Math.sin(W * 2) * 0.035 * run, 0.05 + Math.cos(W) * 0.03 * run, 0)); // a launcher stays up on the shoulder, whatever he does, its nose a little down
    // A pistol leaves both his arms free to run with: each swings against the other and against the legs, bent at the elbow, the hand from beside
    // the hip up in front of the ribs. The gun goes with its hand, muzzle ahead and down. (f: how far forward that arm is, -1 to 1)
    const beat = Math.cos(W) * Math.min(1, going / 4), pump = gun.spec.pistol && !s.prone && !low && !vault && !seat && !wet ? ease(0.4, 1.8, going) * (1 - up) * (1 - away) * (1 - (this.blk || 0)) * (1 - lim(cock * 8, 0, 1)) : 0;
    const reach = (o, f, to) => to.set(o * (0.27 - run * (0.03 + 0.07 * Math.max(0, f))), -0.12 + run * (0.13 + 0.12 * (f + 1) + 0.03 * spr), -0.07 - 0.08 * run - f * lerp(0.17, 0.25 + 0.05 * spr, run));
    if (pump > 0) _q1.slerp(_q3k.setFromEuler(_ey.set(-1.0 + 0.3 * run - 0.28 * beat * run, 0.1, 0.08)), pump);
    _qg.setFromEuler(_ey.set((s.prone ? Math.max(-0.12, s.pitch) : s.pitch) + (s.recoil || 0) * 0.35 - rel * (s.prone ? 0.05 : 0.22), look * this.rdy, -rel * 0.1));
    _qg.copy(_q1.slerp(_qg, up));
    // where the butt sits: in the pocket of the shoulder, or tucked under the arm
    const P = _t1.set(lerp(0.17, 0.128, up), lerp(0.36 + 0.02 * spr, 0.52, up) - 0.06 * rel - 0.1 * away + Math.abs(Math.sin(W)) * 0.015 * sway, lerp(-0.185, -0.16, up) + (s.recoil || 0) * 0.35);
    if (s.prone) {
      P.lerp(_t2.set(0.11, 0.53, -0.1), this.flatK ?? 1);
    }
    if (seat) P.lerp(gun.spec.pistol ? _t2.set(0.2, 0.42, 0.02) : _t2.set(0.2, 0.05, -0.2), 1 - up);
    if (gun.spec.pistol) { P.x = lerp(0.16, 0.12, up); P.y -= 0.03 * up; } // a pistol: held out in one hand, from the shoulder
    if (pipe) { P.set(0.212, 0.585 - 0.12 * away - 0.05 * Math.abs(Math.sin(W)) * 0.3 * run, 0.0 + (s.recoil || 0) * 0.35); if (s.prone) P.lerp(_t2.set(0.268, 0.5, 0.1), this.flatK ?? 1); } // (across the top of it, clear of his neck)
    // Up against a wall a long gun comes back off the shoulder, muzzle up beside the head (high port), and a pistol goes down beside the
    // leg, muzzle to the ground: it comes up again as soon as there is room. (Asked of where the muzzle would be were there no wall, or
    // it would come back out, find room, and go in again.)
    let block = 0; const pistol = !!gun.spec.pistol;
    if (this.near && this.muzzle) {
      const M = _t3.set(0, 0, 0); for (let o = this.muzzle; o && o !== mt; o = o.parent) { o.updateMatrix(); M.applyMatrix4(o.matrix); } // (a gun never drawn yet has no matrices of its own)
      M.y += 0.005; M.z -= gun.spec.butt * GUN_SIZE; M.applyQuaternion(_q1.copy(inv).multiply(_qg)).add(P);
      block = Math.min(1, this.near.into(this.torso.localToWorld(_t2.copy(this.shAt[1])), this.torso.localToWorld(M)) / 0.12);
    }
    if (away > 0.05 && block > (this.blk || 0)) this.blk = block; // (a gun only now coming up comes up the right way at once)
    this.blk = (this.blk || 0) + (block - (this.blk || 0)) * (1 - Math.exp(-(block > this.blk ? 14 : 8) * dt));
    const bk = this.blk * this.blk * (3 - 2 * this.blk);
    if (bk > 0.005) _qg.slerp(pistol ? _q1.setFromEuler(_ey.set(-1.3, 0.08, 0.05)) : _q1.setFromEuler(_ey.set(1.32, look * this.rdy * 0.5 + 0.2, -0.45)), bk);
    if (away > 0.01) _qg.slerp(_q1.setFromEuler(pipe ? _ey.set(-0.55, 0.12, 0) : _ey.set(-0.95, 0.75, 0.3)), away * 0.85);
    mt.quaternion.copy(inv).multiply(_qg);
    if (bk > 0.005 && !pistol) P.lerp(_t2.set(0.12, 0.2, -0.22), bk);
    mt.position.copy(P).sub(_t2.set(0, -0.005, gun.spec.butt * GUN_SIZE).applyQuaternion(mt.quaternion));
    mt.updateMatrix(); gun.group.updateMatrix(); gun.pivot.updateMatrix();
    _gun.multiplyMatrices(mt.matrix, gun.group.matrix).multiply(gun.pivot.matrix);
    if (pump > 0) { // brought to where the hand is
      mt.position.addScaledVector(reach(1, -beat, _t2).sub(_t3.copy(PISTOL_WRIST).applyMatrix4(_gun)), pump); mt.updateMatrix(); _gun.multiplyMatrices(mt.matrix, gun.group.matrix).multiply(gun.pivot.matrix);
    }
    if (pistol && bk > 0.005) { mt.position.addScaledVector(_t2.set(0.27, -0.13, -0.05).sub(_t3.copy(PISTOL_WRIST).applyMatrix4(_gun)), bk); mt.updateMatrix(); _gun.multiplyMatrices(mt.matrix, gun.group.matrix).multiply(gun.pivot.matrix); }
    const turn = _qj.copy(mt.quaternion).multiply(gun.pivot.quaternion);
    if (this.near && this.near.n) this.offWall(gun, mt, turn, pistol);
    // a reload fetches its magazine from the pouches on the front of the chest (the hand out at the pouch's face:
    // a pistol's magazine, standing up in the hand, sits further out still)
    // (lying down the belly is on the ground: the hand goes to one higher up, under the raised chest)
    gun.pouch.set(lerp(-0.07, -0.13, s.prone ? this.flatK ?? 1 : 0), lerp(0.17, 0.3, s.prone ? this.flatK ?? 1 : 0), lerp(gun.spec.pistol ? -0.29 : -0.265, -0.2, s.prone ? this.flatK ?? 1 : 0)).applyMatrix4(_mb.copy(_gun).invert());
    if (pipe) gun.pouch.set(-0.27, 0.1, -0.04).applyMatrix4(_mb.copy(_gun).invert()); // (a round for the launcher hangs at his left hip)
    const spot = (i, o) => { const a = i ? gun.right : gun.left; if (this.grips[i]) { _q2.copy(turn).multiply(a.quaternion); o.copy(this.grips[i]).applyMatrix4(_gun);
        if (!i && gun.spec.slide) { // too far out for his arm: his left hand further back along the handguard, as far as the magazine lets it
          const z = _t4.setFromMatrixColumn(_gun, 2), far = (k) => _t6.copy(o).addScaledVector(z, k).distanceTo(this.shAt[0]) > REACH; let a = 0, b = far(0) ? gun.spec.slide : 0; if (b && !far(b)) for (let n = 0; n < 7; n++) { const m = (a + b) / 2; if (far(m)) a = m; else b = m; }
          this.slide = b; o.addScaledVector(z, b);
        }
        return o; } o.copy(a.position).applyMatrix4(_gun); _q2.copy(turn).multiply(a.quaternion); return o.add(_t2.copy(WRISTS[i]).applyQuaternion(_q2)); };
    // right hand
    const hang = Math.max(pump, pistol ? bk : 0);
    if (cock > 0.02) { this.throwArm(cock, toss, 1 - Math.exp(-24 * dt)); this.hand(1, null, 0.3); this.cocked = 0.25; }
    else {
      this.cocked = Math.max(0, (this.cocked || 0) - dt);
      const k = this.cocked > 0 ? 1 - Math.exp(-20 * dt) : ka;
      spot(1, _t3); _qh.copy(_q2); const at = this.grips[1] && _t7.copy(_t3);
      if (s.prone) this.arm(1, _t3, 1, -0.3, -0.85, k); else if (pipe && rel > 0) { const e = lim((gun.gunV[3] - 0.3) / 0.3, 0, 1); this.arm(1, _t3, 1, lerp(-1, 0.45, e), lerp(0.25, 0.1, e), k); } /* (the elbow up and out, over the launcher) */ else this.arm(1, _t3, lerp(1, 0.35, hang), lerp(-1.0, -0.35, hang), lerp(0.25 + 0.3 * this.rdy, 1, hang), Math.max(k, pump)); // prone: the elbow on the ground
      this.hand(1, _qh, k); if (at && (pistol || pipe || this.there(1, at, 0.07))) this.on |= 1;
    }
    // left hand
    if (vault) { this.vaultHand(0.35); this.hand(0, null, 0.2); this.armAge = 0.1; return; }
    if (wet && rel < 0.02) return; // (it swims: swimArms)
    spot(0, _t3); _qh.copy(_q2);
    if (seat) { // the tiller, or the line beside him, until he needs that hand for the gun; turned too far round for the tiller, on his knee
      const h = gun.spec.pistol ? rel : Math.max(this.rdy, rel), e = h * h * (3 - 2 * h); if (seat === 'helm' && s.tiller) _v.copy(s.tiller).applyAxisAngle(_yy, -(s.psi || 0)); else _v.set(-0.27, 0.47, -0.22);
      this.toTorso(_v); if (_v.distanceTo(this.shAt[0]) > UPPER + LOWER + 0.04) this.toTorso(_v.set(-0.2, 0.56, -0.3));
      this.arm(0, _t3.lerp(_v, 1 - e), lerp(-1, -0.75, e), lerp(-0.4, -1, e), lerp(0.9, 0.1, e), Math.min(ka, 0.45)); this.hand(0, e > 0.35 ? _qh : null, Math.min(ka, 0.3)); if (this.grips[0] && e > 0.9 && this.there(0, spot(0, _t7), 0.03)) this.on |= 2; return;
    }
    if (gun.spec.pistol && rel < 0.98) { // free: it hangs and swings as he goes, or lies under him, and comes up for the magazine
      const c = Math.cos(W) * Math.min(1, going / 4), low3 = low ? 0.25 : 1;
      if (s.prone) _v.set(-0.2, 0.6, -0.17); else _v.set(-(0.27 - 0.05 * run), low ? 0 : -0.12 + 0.18 * run + Math.abs(c) * 0.06 * run, -0.08 - 0.12 * run - c * low3 * lerp(0.17, 0.26, run) - (low ? 0.16 : 0));
      if (pump > 0) _v.lerp(reach(-1, beat, _t1), pump);
      const e = rel * rel * (3 - 2 * rel); _t3.lerp(_v, 1 - e); this.arm(0, _t3, lerp(s.prone ? -0.9 : -0.6, -0.75, e), lerp(s.prone ? -0.2 : -0.1, -1, e), lerp(s.prone ? -0.8 : 1, 0.1, e), Math.max(Math.min(ka, 0.45), pump * (1 - e))); this.hand(0, rel > 0.35 ? _qh : null, Math.min(ka, 0.3)); return;
    }
    // as far along the gun as the arm will go
    if (!rel) { _t1.copy(gun.right.position).applyMatrix4(_gun).add(_t2.copy(WRISTS[0]).applyQuaternion(_qh)); for (let n = 0; n < 5 && _t3.distanceTo(this.shAt[0]) > (this.grips[0] ? REACH + 0.03 : UPPER + LOWER + 0.06); n++) _t3.lerp(_t1, 0.08); }
    if (s.prone) this.arm(0, _t3, -0.8, -0.45, -0.85, ka); else this.arm(0, _t3, -0.75, -1, 0.1, ka);
    this.hand(0, _qh, ka); if (this.grips[0] && this.there(0, spot(0, _t7), 0.035)) this.on |= 2; // (out of reach or still on its way: his own hand, on its own)
  }
}
const _yy = new THREE.Vector3(0, 1, 0), _t5 = V3(), _t6 = V3(), _t7 = V3(), _q3k = new THREE.Quaternion(), _pole = V3(), _fv = V3(), _dn = V3(), _df = V3(); // (_dn, _df: a falling body's down and forward, kept apart from what the arm solver uses)
