// Item definitions, item/weapon models and the shared hitscan firing routine.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { bakeGeometry, vertexMat } from './merge.js';
import { seeThrough } from './physics.js';
import { roundModel } from './at4.js';
import { plainGun } from './guns.js';
import { LAY } from './surface.js';
import { SEA } from './world.js';
import { inPool } from './pit.js';

// One version of each weapon, as issued. (RARITY stays as a single neutral entry for the code that
// still colours items by it.)
export const RARITY = [{ name: '', color: '#d4d8d0' }];

// Every weapon shares the same ammo pool so the inventory stays readable, but each
// one has its own damage curve, cadence and role at range. rate is rounds a second; soldiers
// fire more deliberately, at aiRate.
export const WEAPONS = {
  ar: {
    name: 'MK18', short: 'AR', mag3: true, dmg: 32, headMul: 1.6, rate: 13.3, aiRate: 5.5, mag: 30,
    reload: 2.65, spreadHip: 0.03, spreadAds: 0.0035, range: 550, falloffStart: 100, falloffMin: 0.6,
    auto: true, recoil: 0.5, climb: 0.6, aiSpread: 0.028, adsFov: 44, mv: 910, zero: 100, pen: 0.3,
  },
  smg: {
    name: 'MP7 SMG', short: 'SMG', dmg: 21, headMul: 1.5, rate: 11, mag: 30,
    reload: 2.2, spreadHip: 0.045, spreadAds: 0.007, range: 250, falloffStart: 50, falloffMin: 0.45,
    auto: true, recoil: 0.62, aiSpread: 0.045, adsFov: 60, mv: 735, zero: 50, pen: 0.2,
  },
  sniper: {
    name: 'MK14 DMR', short: 'DMR', dmg: 72, headMul: 2.0, rate: 7, aiRate: 1, mag: 20,
    reload: 3.1, spreadHip: 0.055, spreadAds: 0.0012, range: 800, falloffStart: 250, falloffMin: 0.8,
    auto: false, recoil: 1.4, aiSpread: 0.012, adsFov: 50, scoped: true, pip: 6, acog: true, mv: 850, zero: 200, pen: 0.55,
  },
};

// (sniper above) ...and a sidearm with its suppressor built on.
Object.assign(WEAPONS, {
  pistol: {
    name: 'M9', short: 'PISTOL', dmg: 40, headMul: 2.2, rate: 15, aiRate: 6, mag: 15, // (as fast as a finger can go)
    reload: 2.1, spreadHip: 0.022, spreadAds: 0.005, range: 120, falloffStart: 25, falloffMin: 0.45,
    auto: false, recoil: 0.9, aiSpread: 0.04, adsFov: 66, mv: 300, zero: 25, silenced: true, pen: 0.12,
  },
  at4: { // one round at a time, and that goes up like a block of C4 (at4.js)
    name: 'AT4', short: 'AT', tube: true, dmg: 0, headMul: 1, rate: 1, mag: 1,
    reload: 3.6, spreadHip: 0.012, spreadAds: 0.0015, range: 700, falloffStart: 700, falloffMin: 1,
    auto: false, recoil: 0.8, aiSpread: 0.02, adsFov: 50, mv: 290, zero: 100, pen: 0,
  },
});

// The heavy machine gun on the 4x4's roof (mate.js, gunner). It is nobody's to carry, so it is in no list of guns.
export const ROOF_GUN = { name: 'M2', short: 'HMG', dmg: 62, headMul: 1, rate: 9.5, mag: 100, range: 700, falloffStart: 150, falloffMin: 0.75, auto: true, mv: 880, pen: 0.8 };
Object.defineProperty(WEAPONS, 'hmg', { value: ROOF_GUN, enumerable: false });

export const GRENADES = 10; // of each kind, at every insertion
export const WEAPON_IDS = Object.keys(WEAPONS);
// Each gun takes its own round. What the operator can carry of each, and what is issued at insertion.
export const CALIBRES = {
  '5.56': { name: '5.56 mm', max: 300, issue: 180, box: 30 },
  '4.6': { name: '4.6 mm', max: 240, issue: 120, box: 40 },
  '7.62': { name: '7.62 mm', max: 120, issue: 60, box: 20 },
  '9mm': { name: '9 mm', max: 90, issue: 45, box: 15 },
  '84': { name: '84 mm', max: 9, issue: 9, box: 1 }, // (rounds for the AT4, besides the one in the tube)
};
const CAL_OF = { ar: '5.56', smg: '4.6', sniper: '7.62', pistol: '9mm', at4: '84' };
for (const id of WEAPON_IDS) WEAPONS[id].cal = CAL_OF[id];
// a box of rounds for a gun, or of a random calibre (weighted towards the common rifle round)
export function ammoFor(id, rng = Math.random, n = 0) {
  const cal = id ? WEAPONS[id].cal : ['5.56', '5.56', '5.56', '4.6', '4.6', '7.62', '9mm'][(rng() * 7) | 0];
  return { kind: 'ammo', cal, amount: n || CALIBRES[cal].box };
}

export const HEALS = {
  // a dressing puts you back to full health, whatever the damage; a plate goes into the carrier
  bandage: { name: 'Bandage', verb: 'Applying bandage', time: 4.2, max: 6, amount: 100, cap: 100, type: 'hp' },
  shield_s: { name: 'Armour Plate', verb: 'Inserting armour plate', time: 3.0, max: 4, amount: 50, cap: 100, type: 'sh' },
};

export function itemRarity(it) {
  return 0;
}
export function itemName(it) {
  if (it.kind === 'weapon') return WEAPONS[it.id].name;
  if (it.kind === 'heal') return `${HEALS[it.id].name}${it.count > 1 ? ' x' + it.count : ''}`;
  if (it.kind === 'ammo' && it.cal === '84') return 'AT4 round';
  if (it.kind === 'ammo') return `${CALIBRES[it.cal || '5.56'].name} ×${it.amount}`;
  if (it.kind === 'coin') return 'Bullet casing';
  if (it.kind === 'throw') return { frag: 'Frag grenade', smoke: 'Smoke grenade', flash: 'Flashbang', c4: 'C4' }[it.id];
  return '?';
}

const mats = new Map();
function mat(color, rough = 0.6, metal = 0.2, emissive = null, ei = 0) {
  const k = [color, rough, metal, emissive, ei].join('|');
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei; }
    m.userData.lay = LAY.paint;
    mats.set(k, m);
  }
  return m;
}
function box(parent, w, h, d, x, y, z, m, rx = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.castShadow = true; parent.add(mesh); return mesh;
}
function cyl(parent, r1, r2, h, x, y, z, m, rx = 0, rz = 0, seg = 10) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
  mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.rotation.z = rz; mesh.castShadow = true; parent.add(mesh); return mesh;
}

// A spent 5.56 case, half as big again as life so that it can be made out: rim, groove, body, shoulder, and the open neck.
let _case = null;
export function caseGeo() {
  return _case || (_case = new THREE.LatheGeometry([[0, -22], [4.8, -22], [4.8, -20.8], [4.1, -20.4], [4.1, -19.6], [4.8, -18.8], [4.55, 11], [3.2, 15], [3.2, 22], [2.75, 22], [2.75, 13], [0, 11]].map(([a, b]) => new THREE.Vector2(a * 0.0015, b * 0.0015)), 14));
}
function buildItemModel(item) {
  const g = new THREE.Group();
  switch (item.kind) {
    case 'weapon': {
      const r = plainGun(item.id, 0);
      r.rotation.y = Math.PI / 2; r.scale.setScalar(0.8);
      g.add(r); break;
    }
    case 'ammo': if (item.id === 'at4') { const r = roundModel(true); r.rotation.set(0, Math.PI / 2, 0); r.scale.setScalar(1.15); r.position.y = -0.07; g.add(r); break; } { // a steel ammo can: lid with a rim, carry handle, latch and a stencilled band
      const od = mat('#6b7149', 0.8, 0.2), dk = mat('#51573a', 0.8, 0.2), y = mat('#c9a838', 0.7, 0.1);
      box(g, 0.29, 0.18, 0.15, 0, 0, 0, od); box(g, 0.3, 0.035, 0.16, 0, 0.1, 0, dk);
      box(g, 0.14, 0.015, 0.025, 0, 0.125, 0, dk); for (const x of [-0.06, 0.06]) box(g, 0.015, 0.025, 0.02, x, 0.115, 0, dk);
      box(g, 0.03, 0.09, 0.02, 0.15, 0.04, 0, dk); box(g, 0.2, 0.02, 0.152, 0, -0.02, 0, y);
      break;
    }
    case 'c4': { // an open box of charges: a yellow band round it, three of them standing in the straw
      const od = mat('#565b3a', 0.85, 0), dk = mat('#3b3f29', 0.85, 0), y = mat('#d8b02c', 0.7, 0), putty = mat('#b9b08c', 0.85, 0), tape = mat('#2a2c2a', 0.6, 0.1);
      box(g, 0.56, 0.03, 0.36, 0, -0.1, 0, dk); for (const s of [-1, 1]) { box(g, 0.56, 0.18, 0.025, 0, -0.02, s * 0.17, od); box(g, 0.025, 0.18, 0.34, s * 0.27, -0.02, 0, od); box(g, 0.565, 0.04, 0.027, 0, -0.01, s * 0.17, y); box(g, 0.03, 0.03, 0.16, s * 0.29, 0.03, 0, dk); }
      for (const x of [-0.16, 0, 0.16]) { box(g, 0.12, 0.17, 0.26, x, 0.02, 0, putty); box(g, 0.124, 0.174, 0.04, x, 0.02, 0.05, tape); box(g, 0.06, 0.03, 0.08, x, 0.115, -0.04, tape); box(g, 0.014, 0.012, 0.014, x + 0.015, 0.134, -0.03, mat('#e0402a', 0.4, 0)); }
      break;
    }
    case 'throw': {
      if (item.id === 'c4') { // two blocks strapped together, the firing box on top
        for (const z of [-0.04, 0.04]) box(g, 0.28, 0.05, 0.075, 0, 0, z, mat('#6b6d4c', 0.8, 0)); for (const x of [-0.1, 0.1]) box(g, 0.045, 0.053, 0.158, x, 0, 0, mat('#2a2c2a', 0.6, 0.1));
        box(g, 0.115, 0.03, 0.085, 0, 0.04, 0, mat('#35383a', 0.5, 0.2)); box(g, 0.055, 0.003, 0.02, -0.015, 0.056, -0.018, mat('#94a083', 0.4, 0)); box(g, 0.012, 0.006, 0.012, 0.037, 0.057, -0.02, mat('#c8231b', 0.4, 0)); break;
      }
      if (item.id === 'frag') { // an M67: the round body, the spoon down its side, the pin ring
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), mat('#3f4834', 0.7, 0.1)); b.scale.y = 1.15; b.castShadow = true; g.add(b);
        cyl(g, 0.012, 0.014, 0.022, 0, 0.042, 0, mat('#7c7f76', 0.4, 0.7), 0, 0, 8);
        box(g, 0.008, 0.06, 0.012, 0.03, 0.02, 0, mat('#7c7f76', 0.4, 0.7));
        cyl(g, 0.011, 0.011, 0.002, -0.018, 0.05, 0, mat('#a9aca3', 0.3, 0.9), Math.PI / 2, 0, 10);
      } else { // smoke: an olive can with a band; flashbang: a black perforated tube
        const smoke = item.id === 'smoke';
        cyl(g, 0.03, 0.03, 0.12, 0, 0, 0, mat(smoke ? '#5c6350' : '#2d3135', 0.6, smoke ? 0.1 : 0.5), 0, 0, 14);
        cyl(g, 0.0305, 0.0305, 0.02, 0, smoke ? 0.025 : 0, 0, mat(smoke ? '#c9c4b0' : '#1a1c1e', 0.8, 0.1), 0, 0, 14);
        cyl(g, 0.012, 0.014, 0.02, 0, 0.07, 0, mat('#7c7f76', 0.4, 0.7), 0, 0, 8);
        box(g, 0.008, 0.07, 0.012, 0.028, 0.02, 0, mat('#7c7f76', 0.4, 0.7));
      }
      break;
    }
    case 'coin': g.add(new THREE.Mesh(caseGeo(), mat('#c79a45', 0.3, 0.8))); break;
    case 'frag': for (const x of [-0.1, 0.1]) { cyl(g, 0.07, 0.07, 0.12, x, 0, 0, mat('#3d4630'), 0, 0, 10); cyl(g, 0.03, 0.03, 0.06, x, 0.09, 0, mat('#8b8f86'), 0, 0, 6); } break;
    case 'heal': {
      if (item.id === 'bandage') {
        // a field dressing: its olive packet marked with a red cross, and a roll of gauze half out of it
        box(g, 0.17, 0.03, 0.12, 0, -0.105, 0, mat('#767a58', 0.9, 0)); box(g, 0.068, 0.003, 0.068, 0.03, -0.0885, -0.012, mat('#e6e1d3', 0.9, 0));
        box(g, 0.05, 0.004, 0.016, 0.03, -0.0868, -0.012, mat('#c8231b', 0.7, 0)); box(g, 0.016, 0.004, 0.05, 0.03, -0.0868, -0.012, mat('#c8231b', 0.7, 0));
        cyl(g, 0.028, 0.028, 0.075, -0.035, -0.062, 0.065, mat('#cfc7b2', 0.95, 0), 0, Math.PI / 2, 10); box(g, 0.075, 0.003, 0.06, -0.035, -0.089, 0.1, mat('#cfc7b2', 0.95, 0));
      } else { // an armour plate in its cover, lying flat
        box(g, 0.25, 0.024, 0.31, 0, -0.108, 0, mat('#4c5240', 0.9, 0)); box(g, 0.2, 0.026, 0.05, 0, -0.107, -0.11, mat('#2e3128', 0.9, 0));
      }
      break;
    }
    default: break;
  }
  return g;
}

// Every model is baked into a single mesh once and shared by all its copies.
const baked = new Map();
function bakedModel(key, build) {
  let b = baked.get(key);
  if (!b) {
    const r = build(), group = r.group || r;
    b = { geo: bakeGeometry(group), muzzle: r.muzzle ? r.muzzle.position.clone() : null };
    baked.set(key, b);
  }
  return b;
}
function bakedGroup(b, castShadow) {
  const g = new THREE.Group(), m = new THREE.Mesh(b.geo, vertexMat);
  m.castShadow = castShadow; g.add(m);
  return g;
}
export function createItemModel(item) {
  return bakedGroup(bakedModel(`item:${item.kind}:${item.id}`, () => buildItemModel(item)), false);
}

const _muz = new THREE.Vector3();
const _fd = new THREE.Vector3(), _fr = new THREE.Vector3(), _fu = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Vector3();
const G = 9.81;
const FIRST = 0.03; // the first 30 ms of a round's flight (25 m or so) are worked out on the spot
const CRACK = 343;  // faster than sound, a passing round cracks; slower, it only whispers by

// Rounds in flight. Every shot is a real projectile: it takes time to get there, falls as it goes,
// loses punch with distance, and can be dodged at long range by a target that keeps moving.
export const rounds = [];

// Shared by the player and the soldiers. Hits close enough to land
// within the first few hundredths of a second are settled at once and reported in the result.
// opts.zero: the range the shot is sighted for (the player's rifle is zeroed; a soldier holds over
// for the range he judges); opts.tracer: a visible tracer round (machine guns).
export function fireWeapon(game, shooter, origin, dir, item, opts = {}) {
  if (shooter.model && shooter.model.heldGun) shooter.model.heldGun.shotAge = 0; // (his finger goes to the trigger: character.js readyHands)
  const def = WEAPONS[item.id];
  const mv = def.mv || 400;
  if (!shooter.isPlayer && !shooter.mate && game.recon) game.recon.heard(shooter); // his shots give him away (minimap)
  if (!shooter.isPlayer && !shooter.mate && !shooter.suppressed && game.campaign) game.campaign.gunfire(shooter); // and the rest of them hear it
  const res = { hits: [], actor: null, head: false, damage: 0, total: 0, shield: false, killed: false, env: null, point: new THREE.Vector3().copy(origin), best: 0 };
  shooter.muzzle(_muz);
  // While scoped the player's model is hidden and shots leave from the eye: no flash or
  // trail then, as either would cover the optic. Fights nobody is near enough to see need no effects either.
  const seen = shooter.isPlayer || origin.distanceToSquared(game.camera.position) < 250 * 250;
  const gunVisible = seen && shooter.model.muzzle && shooter.model.root.visible;
  const zero = opts.zero ?? (shooter.isPlayer ? def.zero : null);
  _fd.copy(dir);
  // sighted in: the bore points a touch above the line of sight, so the falling round crosses it at the zero
  if (zero) { _fd.y += G * zero / (2 * mv * mv); _fd.normalize(); }
  const r = {
    shooter, item, def, res, seen, tracer: !!opts.tracer,
    start: origin.clone(), pos: origin.clone(), vel: _fd.clone().multiplyScalar(mv), dist: 0, near: null, born: game.time, wet: !!shooter.under,
  };
  // Under water a round is spent in a few metres: it goes straight, leaves a thread of bubbles, and never gets out into the air
  if (r.wet && game.deep) { game.deep.breathe(_muz, 7, 0.1); for (let i = 1; i < 9; i++) game.deep.breathe(_q.copy(_muz).addScaledVector(_fd, i * 0.55), 1, 0.05); }
  if (opts.film) { r.film = true; rounds.push(r); game.film.begin(r, opts.film); } // (one that is watched all the way: bullettime.js)
  else if (!flyRound(game, r, FIRST)) { if (rounds.length < 300) rounds.push(r); }
  if (gunVisible && !shooter.suppressed) game.effects.flash(shooter, def.scoped ? 1.35 : 1); // a suppressor shows no flame
  if (seen && !shooter.suppressed && game.tod && game.tod.night && game.campaign) game.campaign.muzzleLight(_muz); // lights the dark
  if (gunVisible && !def.scoped && origin.distanceToSquared(game.camera.position) < 40 * 40) game.effects.casing(_muz, _fd, shooter); // the brass
  // every enemy has one of four real guns, his own for as long as he lives, dealt out in turn so that men side by side
  // differ; a marksman's is always the big rifle
  const voice = shooter.isPlayer || shooter.mate ? item.id : item.id === 'sniper' ? 'e_rifle' : (shooter.gunVoice || (shooter.gunVoice = VOICES[(dealt++) % VOICES.length]));
  game.audio.shot(_muz, shooter.isPlayer, voice, !!shooter.suppressed, !!shooter.mate);
  return res;
}

// Where a round fired now would go, if nothing changes: the head of a man, or null. t: how long it takes
const _ha = new THREE.Vector3(), _hd = new THREE.Vector3(), _hv = new THREE.Vector3(), _ho = new THREE.Vector3(), _hr = new THREE.Vector3();
// The middle of a man's head, as he is seen to hold it
export function headOf(b, to) { const h = b.model.head; h.updateWorldMatrix(true, false); to.set(0, 0.1, -0.02).applyMatrix4(h.matrixWorld); if (!b.model.root.visible || Math.hypot(to.x - b.pos.x, to.z - b.pos.z) > 1 || Math.abs(to.y - b.headAt) > 0.8) to.set(b.pos.x, b.headAt, b.pos.z); return to; }
export function headAhead(game, shooter, origin, dir, item) {
  const def = WEAPONS[item.id], mv = def.mv || 400, past = [], v = _hv.copy(dir); if (def.zero) { v.y += G * def.zero / (2 * mv * mv); v.normalize(); } v.multiplyScalar(mv); _ha.copy(origin); let t = 0, dist = 0;
  while (dist < def.range) {
    const dt = t ? 1 / 30 : FIRST; _hd.set(v.x * dt, v.y * dt - 0.5 * G * dt * dt, v.z * dt); const len = _hd.length(); _hd.divideScalar(len);
    const env = game.physics.roundcast(_ha, _hd, len, origin, past); let max = env ? env.t : len, b = null, head = false;
    for (const a of game.bots) { if (!a.alive || a.reserve || a.yields || a.mode !== 'ground') continue; _ho.copy(_ha).addScaledVector(a.vel, -t - max / mv * 0.5); const h = a.rayHit(_ho, _hd, max); if (h) { max = h.t; b = a; head = h.head; }
      if (h ? !h.head : _hr.copy(a.pos).sub(_ho).cross(_hd).lengthSq() < 9) { const c = headOf(a, _hr).sub(_ho), q = c.dot(_hd); if (q > 0 && q < max + 0.5 && c.lengthSq() - q * q < 0.15 * 0.15) { max = Math.min(max, q); b = a; head = true; } } } // (his head as it is seen, bent to his rifle: lower than where a round is reckoned to strike it)
    if (b) return head ? { b, t: t + max / mv, dist: dist + max } : null;
    if (env) return null; _ha.addScaledVector(_hd, len); v.y -= G * dt; t += dt; dist += len;
  }
  return null;
}

// Move every round in flight on by a frame.
export function updateRounds(game, dt, own = dt) { // (own: time as the player has it, for what he fires: reflex.js)
  game.effects.beginStreaks();
  for (let i = rounds.length - 1; i >= 0; i--) {
    const r = rounds[i];
    if (flyRound(game, r, r.shooter && r.shooter.isPlayer && !r.film ? own : dt) || !r.shooter) { r.done = true; rounds.splice(i, 1); }
  }
  game.effects.endStreaks();
}
export function clearRounds() { rounds.length = 0; }

// One leg of a round's flight. Returns true once it has struck something or run out of range.
const WET = 14; // metres
const VOICES = ['e_ak', 'e_car', 'e_smgx', 'e_rifle']; let dealt = 0;
function flyRound(game, r, dt) {
  if (r.ghost) { // the teammate's marked shot: only the streak of it, the hit is settled in mate.js
    const n = Math.min(r.left, r.v * dt); _a.copy(r.pos).addScaledVector(r.dir, n); game.effects.streak(_q.copy(r.pos).addScaledVector(r.dir, Math.max(0, n - 6)), _a); r.pos.copy(_a); return (r.left -= n) <= 0.01;
  }
  const def = r.def, v = r.vel;
  _a.copy(r.pos);
  _fd.set(v.x * dt, v.y * dt - 0.5 * G * dt * dt, v.z * dt);
  let len = _fd.length();
  if (len < 1e-6) return true;
  _fd.divideScalar(len);
  let spent = false;
  const range = r.wet ? WET : def.range; if (r.dist + len >= range) { len = Math.max(0, range - r.dist); spent = true; }
  const shooter = r.shooter, mine = shooter.isPlayer || !!shooter.mate, heard = shooter.isPlayer; // (nothing the teammate fires is ever noticed)
  let env = mine ? game.physics.roundcast(_a, _fd, len, r.start, r.past || (r.past = [])) : game.physics.raycast(_a, _fd, len, seeThrough);
  let maxT = env ? env.t : len, hitA = null, head = false, limb = false;
  // into a lake: the round breaks up within a metre of the surface, so it stops there
  let water = false;
  if (r.wet) { const top = game.world.waterLevel(_a.x, _a.z, _a.y), t = _fd.y > 1e-4 && top > _a.y ? (top - _a.y) / _fd.y : 1e9; if (t < maxT) { maxT = t; env = null; water = true; } }
  else if (_fd.y < 0 && _a.y > SEA && _a.y + _fd.y * maxT < SEA) { // and into the sea
    const t = (_a.y - SEA) / -_fd.y, x = _a.x + _fd.x * t, z = _a.z + _fd.z * t; if (t < maxT && game.world.waterLevel(x, z, SEA - 0.5) === SEA) { maxT = t; env = null; water = true; }
  }
  if (!r.wet && !water && _fd.y < 0) {
    _fu.copy(_a).addScaledVector(_fd, maxT);
    const L = game.world.lakeAt(_fu.x, _fu.z) || game.world.lakeAt(_a.x, _a.z);
    if (L && _a.y > L.level && _fu.y < L.level) { const t = (_a.y - L.level) / -_fd.y; if (t < maxT) { maxT = t; env = null; water = true; } }
  }
  // the men in the cab of a vehicle going by, through its glass; the hull stops what does not come in at a window
  let crew = null;
  if (heard && game.campaign && game.campaign.traffic) { // (heard: a stray round of the teammate's breaks nothing that anyone would notice)
    const h = game.campaign.traffic.rayHit(_a, _fd, len);
    if (h && h.t < maxT + 4) { const e2 = game.physics.raycast(_a, _fd, h.t, (c) => seeThrough(c) || h.v.colliders.includes(c) || (mine && r.past.includes(c))); if (!e2 && !water) { crew = h; maxT = h.t; env = null; } }
  }
  for (const a of game.actors) {
    if (a === shooter || !a.alive || (shooter.mate && a.isPlayer)) continue;
    if (!mine && !a.isPlayer) continue; // soldiers never hit one another
    const h = a.rayHit(_a, _fd, maxT);
    if (h) { maxT = h.t; hitA = a; head = h.head; limb = h.limb; crew = null; }
  }
  // a helicopter in the way: rounds go into its airframe
  let heliHit = null;
  if (heard && game.campaign) for (const h of game.campaign.helis || []) {
    if (h.dead || h.rider === shooter) continue;
    _fu.copy(h.pos).setY(h.pos.y + 1.8).sub(_a);
    const t = _fu.dot(_fd); if (t < 0 || t > maxT) continue;
    if (_fu.lengthSq() - t * t < 2.3 * 2.3) { maxT = Math.max(0, t - 0.5); heliHit = h; hitA = null; crew = null; }
  }
  // the alarm post's horn and beacon can be shot out
  let alarmHit = null;
  if (heard && game.campaign && game.campaign.alarms) {
    const h = game.campaign.alarms.rayHit(_a, _fd, maxT);
    if (h) { maxT = h.t; alarmHit = h.a; hitA = null; heliHit = null; }
  }
  // a light: a floodlight's lamp head, a tube or bulb indoors, a guard's weapon light, a searchlight
  let lightHit = null;
  if (heard && game.campaign && game.campaign.lights) {
    // (a round into a helicopter only reaches the searchlight under it, of all lights past where it hits)
    const h = game.campaign.lights.rayHit(_a, _fd, heliHit ? maxT + 2.6 : maxT);
    if (h && (!heliHit || h.t <= maxT || h.L.heli === heliHit)) { maxT = h.t; lightHit = h.L; hitA = null; heliHit = null; alarmHit = null; }
  }
  let wolf = null; if (game.wolf && game.wolf.on) { const h = game.wolf.rayHit(_a, _fd, maxT); if (h) { maxT = h.t; wolf = h; env = hitA = heliHit = alarmHit = lightHit = null; water = false; } }
  // a shark, for a round fired under water
  let shark = null; if (r.wet && heard && game.deep) { const h = game.deep.reef.lurkers.rayHit(_a, _fd, maxT); if (h) { maxT = h.t; shark = h; env = hitA = null; water = false; } }
  if (water && (hitA || heliHit || alarmHit || lightHit)) water = false; // (something above the water took it first)
  if (crew && maxT < crew.t - 1e-3) crew = null; // (something else came first)
  const struck = !!(env || water || crew || hitA || heliHit || alarmHit || lightHit || shark || wolf);
  // what the round passes close to on the way: the crack overhead, and heads going down
  passBy(game, r, _a, _fd, maxT, hitA);
  // a faint streak of the round's path, never right at the muzzle
  const camD = _q.copy(_a).sub(game.camera.position).lengthSq();
  if ((r.seen || r.tracer) && !r.film && !r.wet && camD < 300 * 300 && r.dist + maxT > 9) {
    const from = Math.max(0, maxT - (r.tracer ? 12 : 6), 9 - r.dist);
    if (maxT - from > 0.3) game.effects.streak(_q.copy(_a).addScaledVector(_fd, from), _fu.copy(_a).addScaledVector(_fd, maxT), r.tracer);
  }
  if (!struck) {
    r.pos.addScaledVector(_fd, len); v.y -= G * dt; r.dist += len;
    if (spent && heard && game.campaign) game.campaign.noise(r.pos, 4); // it lands somewhere out there
    return spent;
  }
  const point = new THREE.Vector3().copy(_a).addScaledVector(_fd, maxT), travelled = r.dist + maxT, res = r.res, seen = camD < 250 * 250;
  if (crew) {
    let dmg = def.dmg * (crew.head ? def.headMul * 1.5 : 1) * (r.dmgK ?? 1); if (travelled > def.falloffStart) dmg *= lerp(1, def.falloffMin, clamp((travelled - def.falloffStart) / (def.range - def.falloffStart), 0, 1)); dmg = Math.round(dmg);
    const h = game.campaign.traffic.hurt(crew, dmg, shooter), b = crew.v.crew[crew.i], pane = _q.copy(_a).addScaledVector(_fd, crew.glass);
    if (seen) { game.effects.burst(pane, _fu.copy(_fd).negate(), 0xdfeef0, 9); game.effects.burst(point, null, 0xa33a30, 7); } game.audio.glass(pane, 0.6);
    res.total += dmg; if (dmg > res.best) { res.best = dmg; res.actor = b; res.head = crew.head; res.damage = dmg; res.shield = false; res.point = point; } res.killed = res.killed || h.killed;
    res.hits.push({ actor: b, damage: dmg, head: crew.head, shield: false, killed: h.killed, point }); if (shooter.onRoundHit) shooter.onRoundHit(b, dmg, crew.head, h, travelled);
  } else if (water) {
    if (r.wet) return true; // (from below: spent)
    if (seen) game.effects.impact(point, null, 'water');
    if (camD < 200 * 200) game.audio.splash(point);
    if (heard && game.campaign) game.campaign.noise(point, 5);
  } else if (shark) game.deep.reef.lurkers.hit(shark, point, def.dmg);
  else if (wolf) game.wolf.hit(point);
  else if (alarmHit) game.campaign.alarms.hit(alarmHit, point);
  else if (lightHit) game.campaign.lights.hit(lightHit, point);
  else if (heliHit) {
    if (heliHit.pilotHit(_a, _fd)) { game.audio.glass(point, 0.8); if (seen) { game.effects.burst(point, null, 0xdfeef0, 9); game.effects.burst(point, null, 0xa33a30, 7); } } // through the canopy, into the man flying it
    heliHit.hit(def.dmg * 0.3);
    if (seen) game.effects.burst(point, null, 0x8a8a84, 5);
    game.audio.metal(point);
  } else if (hitA) {
    // legs: no plate there, but nothing vital either: it slows a man down rather than drops him
    let dmg = def.dmg * (head ? def.headMul * (mine ? 1.5 : 1) : limb ? 0.7 : 1) * (r.dmgK ?? 1); // (less, through a wall)
    if (r.wet) dmg *= lerp(1, 0.35, clamp((travelled - 4) / (WET - 4), 0, 1)); else if (travelled > def.falloffStart) dmg *= lerp(1, def.falloffMin, clamp((travelled - def.falloffStart) / (def.range - def.falloffStart), 0, 1));
    dmg = Math.round(dmg);
    if (r.film) game.film.mark(point); // (on his head as it is seen)
    hitA.limbHit = limb; hitA.hitAt = point;
    const h = hitA.takeDamage(dmg, shooter, head, r.start);
    hitA.limbHit = false; hitA.hitAt = null;
    if (limb && !h.killed && !hitA.isPlayer) hitA.legT = Math.max(hitA.legT || 0, 8);
    res.total += dmg;
    if (dmg > res.best) { res.best = dmg; res.actor = hitA; res.head = head; res.damage = dmg; res.shield = h.shield; res.point = point; }
    res.killed = res.killed || h.killed;
    res.hits.push({ actor: hitA, damage: dmg, head, shield: h.shield, killed: h.killed, point });
    if (mine && shooter.onRoundHit) shooter.onRoundHit(hitA, dmg, head, h, travelled);
    if (seen && !(hitA.isPlayer && hitA.fp)) game.effects.burst(r.film ? point.clone().addScaledVector(_fd, 0.2) : point, r.film ? _fd.clone() : null, h.shield ? 0x8a8a84 : 0xa33a30, 8); // (watched from close behind, it goes out on the far side)
  } else if (env) {
    const c = env.c;
    const col = !c ? 0x8a6a45 : c.kind === 'tree' ? 0x7a5230 : 0x857f76;
    // what it struck: the ground (its own colour; snow), a tree, a vehicle, or a wall of wood, tin, canvas or stone
    const surf = !c ? inPool(point.x, point.z) > 0.2 ? 'water' : (game.world.biomeId(point.x, point.z) === 'snow' ? 'snow' : 'ground') : c.kind === 'tree' ? 'wood' : c.kind === 'vehicle' || c.kind === 'jeep' ? 'metal' : c.surf || 'stone';
    if (r.wet) { if (game.deep) game.deep.breathe(point, 5, 0.12); } else if (seen) game.effects.impact(point, env.normal, surf, !c ? game.world.groundTint(point.x, point.z) : undefined);
    if (seen && c && c.kind !== 'tree' && !c.buoy && surf !== 'cloth') game.effects.hole(point, env.normal);
    if (surf === 'metal' && camD < 150 * 150) game.audio.metal(point, 0.45); // the ping of a round off steel
    else if (seen && travelled > 12) game.audio.impact && game.audio.impact(point, c ? (surf === 'wood' ? 'tree' : c.kind) : 'ground');
    if (!res.env) res.env = env;
    // a round smacking into the wall beside a guard makes him look
    if (heard && game.campaign) game.campaign.noise(point, 6);
    // Through it, if it is thin wood, canvas or tin and the round has the energy left: on out the
    // far side, slower, with less to hit with, and knocked a little off its line.
    if (c && c.pen && c.type === 'box' && def.pen) {
      const thick = boxExit(c, point, _fd), cost = c.pen * Math.min(1, thick / 0.25 + 0.4); // thicker than a board, more of it
      const left = (r.penLeft ?? def.pen) - cost;
      if (thick < 0.7 && left > 0) {
        const k = cost / def.pen;
        r.penLeft = left; r.dmgK = (r.dmgK ?? 1) * Math.max(0.3, 1 - k * 0.8);
        r.pos.copy(point).addScaledVector(_fd, thick + 0.02); r.dist = travelled + thick;
        const dev = k * 0.04; v.multiplyScalar(1 - k * 0.45).add(_fu.set((Math.random() - 0.5) * dev, (Math.random() - 0.5) * dev, (Math.random() - 0.5) * dev).multiplyScalar(v.length()));
        if (seen) { game.effects.burst(r.pos, _fu.copy(_fd), col, 4); game.effects.hole(_q.copy(point).addScaledVector(_fd, thick + 0.004), _fu); } // splinters out the back
        return false;
      }
    }
  }
  if (res.point.equals(r.start) || !res.actor) res.point.copy(point);
  return true;
}

// how far a ray (from point p on a box's face, along unit d) runs through the box before it is out
function boxExit(c, p, d) {
  let t = Infinity;
  for (const [o, dd, mn, mx] of [[p.x, d.x, c.minX, c.maxX], [p.y, d.y, c.minY, c.maxY], [p.z, d.z, c.minZ, c.maxZ]]) {
    if (Math.abs(dd) < 1e-9) continue;
    const e = ((dd > 0 ? mx : mn) - o) / dd; if (e < t) t = e;
  }
  return Math.max(0, t);
}

// The supersonic crack of a near miss: an enemy round past the player's head makes them flinch and
// want to get down; the player's rounds past a soldier put him on his guard, or behind cover.
function passBy(game, r, a, d, len, hit) {
  const shooter = r.shooter, sonic = r.def.mv > CRACK;
  if (!shooter.isPlayer && !shooter.mate) {
    const pl = game.player;
    if (!pl.alive || hit === pl || r.near) return;
    _fr.set(pl.pos.x, pl.pos.y + (pl.flat ? 0.4 : 1.3), pl.pos.z).sub(a);
    const t = clamp(_fr.dot(d), 0, len);
    const miss = Math.sqrt(Math.max(0, _fr.lengthSq() - 2 * t * _fr.dot(d) + t * t));
    if (miss < (sonic ? 3.2 : 1.2) && r.dist + t > 4) { r.near = true; pl.nearMiss(_fu.copy(a).addScaledVector(d, t), miss); }
    return;
  }
  for (const b of game.bots) {
    if (!b.alive || b === hit || b.mode !== 'ground' || !b.underFire || (shooter.mate && b.state !== 'combat')) continue;
    _fr.set(b.pos.x - a.x, b.pos.y + 1.4 - a.y, b.pos.z - a.z);
    const along = _fr.dot(d);
    if (along < -3 || along > len + 3) continue;
    const t = clamp(along, 0, len), miss = Math.sqrt(Math.max(0, _fr.lengthSq() - 2 * t * along + t * t));
    if (miss > (sonic ? 4 : 1.5)) continue;
    if (!r.near) r.near = [];
    if (r.near.includes(b)) continue;
    r.near.push(b);
    b.underFire(r.start, miss, sonic);
  }
}
