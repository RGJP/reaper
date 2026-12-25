// What the men of the friendly posts do with their hands when nothing is happening (bandit.js says who and where): eat a bowl
// of stew with a fork, sleep in a bunk, lie on a stretcher with a bandaged leg, see to that leg, count what is in the lockers onto a clipboard.
// Each is a pose worked out afresh every frame from the clock, in the body's own space (metres over SIZE, he faces -z), and
// put on the bones by character.js: trunk() first, then head(), hands() and legs(). What they hold is made the first time it is needed.
import * as THREE from 'three';
import { UPPER, WRIST, HAND_SIZE } from './body.js';
import { bakeGeometry, vertexMat } from './merge.js';
import * as P from './props.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); }, lerp = (a, b, k) => a + (b - a) * k, lim = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const WR = [1, -1].map((s) => V(WRIST[0] * s, WRIST[1], WRIST[2]).multiplyScalar(HAND_SIZE)); // from what a hand holds to its wrist
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _x = V(), _y = V(), _z = V(), _w = V(), _m = new THREE.Matrix4(), _q = Q(), _r = Q(), _eu = new THREE.Euler(0, 0, 0, 'YXZ');

// ---------------- what they hold ----------------
P.made({ paint: ['#aeb4b6', '#8f9698'], knit: ['#2e3524'], cloth: ['#bdb6a4', '#a3291f', '#6f6b60', '#2a1a10'], table: ['#8a6a44'] });
const cache = {}, prop = (name, build) => { const geo = cache[name] || (cache[name] = (() => { const g = new THREE.Group(); build(g); return bakeGeometry(g); })()), m = new THREE.Mesh(geo, vertexMat); m.castShadow = true; m.visible = false; return m; };
const MAKE = {
  // the tip of its tines at the origin, the handle going back along +z
  fork: () => prop('fork', (g) => { const c = '#aeb4b6'; for (let i = 0; i < 4; i++) P.box(g, c, 0.0026, 0.0022, 0.045, -0.0084 + i * 0.0056, 0.001, 0.0225); P.box(g, c, 0.0216, 0.0028, 0.022, 0, 0.0012, 0.055); P.box(g, c, 0.008, 0.0034, 0.05, 0, 0.0016, 0.09); P.box(g, c, 0.012, 0.004, 0.09, 0, 0.002, 0.16); }),
  bite: () => prop('bite', (g) => { P.box(g, '#8a4f2c', 0.02, 0.014, 0.02, -0.002, 0.009, 0.02).rotation.y = 0.5; P.box(g, '#d9a441', 0.012, 0.011, 0.013, 0.007, 0.012, 0.033); }),
  mug: () => prop('mug', (g) => { P.cyl(g, '#4f5a45', 0.042, 0.038, 0.095, 0, 0, 0, 0, 0, 0, 16); P.cyl(g, '#2a1a10', 0.036, 0.036, 0.004, 0, 0.047, 0, 0, 0, 0, 14); for (const y of [-0.022, 0.024]) P.box(g, '#4f5a45', 0.03, 0.009, 0.012, -0.054, y, 0); P.box(g, '#4f5a45', 0.009, 0.055, 0.012, -0.069, 0.001, 0); }),
  board: () => prop('board', (g) => { P.box(g, '#8a6a44', 0.23, 0.32, 0.006, 0, 0, 0); P.box(g, '#bdb6a4', 0.205, 0.27, 0.003, 0, -0.014, 0.0055); P.box(g, '#8f9698', 0.09, 0.028, 0.012, 0, 0.14, 0.01); for (let i = 0; i < 9; i++) { P.box(g, '#6f726c', 0.12 - (i * 37 % 5) * 0.012, 0.004, 0.0012, -0.02, 0.09 - i * 0.024, 0.0082); P.box(g, '#6f726c', 0.012, 0.01, 0.0012, 0.078, 0.09 - i * 0.024, 0.0082); } }),
  pen: () => prop('pen', (g) => { P.cyl(g, '#1d2024', 0.0045, 0.0045, 0.12, 0, 0, 0.078, Math.PI / 2, 0, 0, 8); P.cyl(g, '#8f9698', 0.004, 0.0012, 0.018, 0, 0, 0.009, -Math.PI / 2, 0, 0, 8); }),
  roll: () => prop('roll', (g) => { P.cyl(g, '#bdb6a4', 0.034, 0.034, 0.07, 0, 0, 0, 0, 0, Math.PI / 2, 16); P.cyl(g, '#8f8468', 0.012, 0.012, 0.074, 0, 0, 0, 0, 0, Math.PI / 2, 10); }),
  // round the thigh (hung on the bone), what came through it, and the end tucked in
  dressing: () => prop('dressing', (g) => { for (let i = 0; i < 5; i++) { const o = P.cyl(g, i % 2 ? '#aba38f' : '#bdb6a4', 0.101 - i * 0.0009, 0.099 - i * 0.0009, 0.05, 0, -0.15 - i * 0.034, 0.002, i % 2 ? 0.06 : -0.05, 0, i % 2 ? -0.05 : 0.06, 18); o.scale.z = 1.08; } const b = P.cyl(g, '#a3291f', 0.026, 0.026, 0.006, 0.012, -0.215, -0.1085, Math.PI / 2, 0, 0, 12); b.scale.x = 1.25; }),
  // the blanket he sleeps under, lying as it does over a man on his back (in the body's space: his head is towards +z)
  blanket: () => prop('blanket', (g) => {
    // [z, how far out it falls on his left and on his right (that arm is under it), height]: measured off him, a finger's width over
    const at = [[0.24, 0.33, 0.43, 0.285], [0.13, 0.33, 0.43, 0.287], [0, 0.33, 0.43, 0.282], [-0.1, 0.33, 0.41, 0.277], [-0.25, 0.32, 0.36, 0.258], [-0.45, 0.31, 0.32, 0.246], [-0.65, 0.3, 0.3, 0.238], [-0.82, 0.29, 0.29, 0.246], [-0.9, 0.31, 0.31, 0.3], [-0.98, 0.32, 0.32, 0.335], [-1.07, 0.32, 0.32, 0.33], [-1.11, 0.31, 0.31, 0.012]], N = 28, pos = [], uv = [], ix = [];
    at.forEach(([z, l, r, h], j) => { for (let i = 0; i <= N; i++) { const x = (i / N * 2 - 1) * 0.442, u = Math.min(1, Math.abs(x) / (x < 0 ? l : r)), legs = z < -0.3 && z > -1.08 ? 0.05 * Math.exp(-((x / 0.045) ** 2)) : 0; pos.push(x, 0.548 + Math.max(0, h * (1 - u ** 4.5) - legs) + 0.003 * Math.sin(i * 1.3 + j * 1.7), z + 0.006 * Math.sin(i * 0.9 + j)); uv.push(x * 2, z * 2); } });
    for (let j = 0; j < at.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const cloth = (from, to, c, up) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos.map((v, k) => (k % 3 === 1 ? v + up : v)), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix.slice(from * N * 6, to * N * 6)); q.computeVertexNormals(); g.add(new THREE.Mesh(q.toNonIndexed(), P.paint(c))); };
    cloth(1, at.length - 1, '#2e3524', 0); cloth(0, 1, '#6f6b60', 0); // the top of it turned down over the sheet
  }),
  // a white band with a red cross, on the upper arm
  band: () => prop('band', (g) => { P.cyl(g, '#bdb6a4', 0.088, 0.085, 0.085, 0, -0.17, 0, 0, 0, 0, 18); P.box(g, '#a3291f', 0.005, 0.056, 0.018, -0.0865, -0.17, 0); P.box(g, '#a3291f', 0.0066, 0.018, 0.056, -0.0865, -0.17, 0); }),
};
const NEED = { eat: ['fork', 'bite', 'mug'], count: ['board', 'pen'], carry: ['board'], tend: ['roll', 'band'], lie: ['dressing'], sleep: ['blanket'] };
const ON = { band: (m) => m.sh[0], dressing: (m) => m.hp[0], blanket: (m) => m.body };
function props(m, kind) {
  const L = m.chore || (m.chore = {}); if (m.choreKind === kind) return L; m.choreKind = kind;
  for (const k in L) L[k].visible = false;
  for (const k of NEED[kind] || []) { if (!L[k]) { L[k] = MAKE[k](); (ON[k] ? ON[k](m) : m.torso).add(L[k]); } L[k].visible = true; }
  return L;
}
export function putAway(m) { if (m.choreKind) props(m, null); }

// ---------------- hands ----------------
// Close hand i round something at `at` that points along `dir` (torso space): the wrist goes where the forearm comes from
function grip(m, i, at, dir, px, py, pz, k) {
  const S = m.sh[i]; _e.set(0, -UPPER, 0).applyQuaternion(S.quaternion).add(S.position); // the elbow, as it is now
  _z.copy(dir).negate().normalize(); _x.copy(_e).sub(at); _x.addScaledVector(_z, -_x.dot(_z)); if (_x.lengthSq() < 1e-5) _x.set(0, -1, 0); _x.normalize(); _x.applyAxisAngle(_z, i ? 0.86 : 2.28); _y.crossVectors(_z, _x);
  _r.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); m.arm(i, _w.copy(WR[i]).applyQuaternion(_r).add(at), px, py, pz, k); m.hand(i, _r, k);
}
// Lay something long along `dir` with its tip at `tip`
function lay(o, tip, dir, up) { _z.copy(dir).negate().normalize(); _x.crossVectors(up, _z).normalize(); _y.crossVectors(_z, _x); o.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); o.position.copy(tip); }
const rest = (m, i, x, y, z, px, py, pz, k) => { m.arm(i, m.toTorso(_a.set(x, y, z)), px, py, pz, k); m.hand(i, null, k); };
const mouth = (m, o) => o.set(0, 0.13, -0.108).applyQuaternion(m.head.quaternion).add(m.head.position);
// the way to turn a head to look at a point (body space)
const facing = (x, y, z, eye = 1.62) => [Math.atan2(y - eye, Math.hypot(x, z)), Math.atan2(-x, -z)];

// ---------------- a meal ----------------
const MEAL = 6.6, BOWL = V(0, 0.9, -0.52), MUG = V(-0.23, 0.888, -0.5);
function meal(a) {
  const T = a.time / MEAL + a.seed, n = Math.floor(T), t = (T - n) * MEAL, r = hash(n + Math.floor(a.seed * 31)), drink = r > 0.84, chat = !drink && r < 0.42;
  const up = drink ? 0 : ease(1.05, 1.95, t) * (1 - ease(2.4, 3.15, t)), sip = drink ? ease(0.7, 1.7, t) * (1 - ease(3.0, 4.1, t)) : 0;
  return { t, r, drink, chat, up, sip, dig: drink ? 0 : ease(0, 0.3, t) * (1 - ease(0.95, 1.2, t)), talk: chat ? ease(3.7, 4.2, t) * (1 - ease(5.8, 6.4, t)) : 0, chew: drink ? 0 : ease(2.3, 2.6, t) * (1 - ease(5.2, 6, t)) };
}

// ---------------- counting ----------------
const COUNT = 15, SHELF = [[0.06, 1.62], [-0.06, 1.2], [0.07, 0.8]];
function tally(a) { const T = a.time / COUNT + a.seed, n = Math.floor(T), t = (T - n) * COUNT; let i = -1, k = 0; for (let j = 0; j < 3; j++) { const s = 0.4 + j * 2.1, w = ease(s, s + 0.7, t) * (1 - ease(s + 1.5, s + 2.1, t)); if (w > k) { k = w; i = j; } } return { t, i, k, write: ease(6.9, 7.7, t) * (1 - ease(12.2, 13, t)), at: Math.min(2, Math.max(0, Math.floor((t - 0.4) / 2.1))) }; }

// ---------------- the medic's round ----------------
const CARE = 24;
function care(a) { const T = a.time / CARE + a.seed, t = (T - Math.floor(T)) * CARE; return { t, wind: ease(0.4, 1.4, t) * (1 - ease(12.6, 13.6, t)), press: ease(12.8, 13.8, t) * (1 - ease(16.6, 17.4, t)), face: ease(16.8, 18, t) * (1 - ease(22.6, 23.8, t)) }; }
// a point on the man he is seeing to, in his own space
function on(m, bone, x, y, z, o) { o.set(x, y, z); bone.localToWorld(o); return m.body.worldToLocal(o); }

// Where the trunk goes: hips (y, z, and their turns), then the chest
export function trunk(m, a, breath) {
  const A = m.actA || (m.actA = { y: 0, z: 0, rx: 0, ry: 0, tx: 0, ty: 0, tz: 0, hx: 0, hy: 0 }); A.ry = A.ty = A.tz = A.hy = A.z = A.rx = 0;
  if (a.kind === 'eat') {
    const M = (m.actM = meal(a)), idle = Math.sin(a.time * 0.31 + a.seed * 9);
    A.y = 0.615; A.z = 0.03; A.rx = 0.02; A.tx = -0.2 - 0.07 * M.dig - 0.13 * M.up + 0.1 * M.sip + 0.05 * M.talk + breath * 0.012; A.ty = 0.05 * idle - 0.05 * M.dig;
    // eyes on the bowl to load the fork, up at the other to chew and to talk
    A.hx = -0.62 * M.dig - 0.3 * M.up + 0.2 * M.sip - 0.12 * (1 - Math.max(M.dig, M.up, M.sip)) + M.chew * 0.022 * Math.sin(a.time * 9.4) + M.talk * 0.06 * Math.sin(a.time * 5.1) * Math.sin(a.time * 1.7);
    A.hy = (1 - Math.max(M.dig, M.up, M.sip)) * (a.see != null ? a.see * 0.8 : 0.25 * Math.sin(a.time * 0.23 + a.seed * 5));
  } else if (a.kind === 'sleep') { // on his back, slow deep breaths, his face to the side, turned to the other one now and again
    const b = Math.sin(a.time * 1.15 + a.seed), w = Math.sin(a.time * 0.05 + a.seed * 3); A.y = 0.672; A.rx = Math.PI / 2; A.tx = -0.03 + 0.012 * b; A.hx = -0.14 + 0.012 * b; A.hy = 0.55 * lim(w * 6, -1, 1);
    const c = m.chore && m.chore.blanket; if (c) { c.scale.y = 1 + 0.012 * b; c.position.y = -0.0065 * b; }
  } else if (a.kind === 'lie') {
    const w = a.time * 0.21 + a.seed * 7; A.y = 0.885; A.rx = Math.PI / 2; A.tx = -0.04 + breath * 0.012; A.tz = 0.02 * Math.sin(w * 0.7); // (flat on his back, the head towards +z)
    A.hx = -0.16 + 0.05 * Math.sin(w * 1.3); A.hy = a.see != null ? a.see : lerp(0.1, 0.62, ease(-0.2, 0.5, Math.sin(w))); // up at the canvas, over at the one who is seeing to him
  } else if (a.kind === 'tend') {
    const C = (m.actM = care(a)); A.y = 0.92; A.z = 0.06; A.rx = -0.16; A.tx = -0.42 - 0.06 * C.press + 0.03 * C.face + breath * 0.01 + 0.015 * Math.sin(a.time * 2.6) * C.wind; A.ty = -0.16 * C.face; A.ry = -0.1 * C.face;
    const p = a.of ? on(m, C.face > 0.5 ? a.of.head : a.of.hp[0], 0, C.face > 0.5 ? 0.1 : -0.22, 0, _b) : _b.set(0, 0.9, -0.6), f = facing(p.x, p.y, p.z + 0.35, 1.5); A.hx = lim(f[0], -0.95, 0.2); A.hy = lim(f[1], -1.1, 1.1);
  } else { // counting, on his feet
    const C = (m.actM = tally(a)), s = SHELF[C.at], f = facing(s[0], s[1], -0.72), look = 1 - C.write, up = C.t > 13 ? 1 : look;
    A.y = 0.955 - 0.05 * C.k * (C.i === 2 ? 1 : 0); A.z = 0.02; A.rx = -0.03 - 0.06 * C.k; A.tx = -0.05 - (C.i === 2 ? 0.36 : C.i === 1 ? 0.2 : 0.14) * C.k - 0.06 * C.write + breath * 0.01; A.ty = 0.16 * C.k;
    A.hx = lerp(-0.72, f[0] - 0.05 * Math.sin(a.time * 6.2) * C.k * 0.6, up); A.hy = lerp(0.12, a.see != null && C.t > 13 ? a.see : f[1] + 0.12 * Math.sin(a.time * 0.9), up);
  }
  return A;
}

// inv: from the body's space to the torso's
export function head(m, a, A, inv, k) {
  _q.setFromEuler(_eu.set(A.hx, A.hy, 0)); if (a.kind !== 'lie' && a.kind !== 'sleep') { _q.premultiply(inv); const bent = 2 * Math.acos(Math.min(1, Math.abs(_q.w))); if (bent > 1.15) _q.slerp(_r.identity(), 1 - 1.15 / bent); }
  m.head.quaternion.slerp(_q, a.kind === 'sleep' ? k * 0.08 : k * 0.6);
}

// the clipboard, against the left forearm: up in front of him to write on, lower and flatter otherwise
function clip(m, L, inv, k, w) {
  _a.set(lerp(-0.1, -0.05, w), lerp(1.08, 1.17, w), lerp(-0.32, -0.34, w)); m.toTorso(_a); L.board.position.lerp(_a, k); L.board.quaternion.slerp(_q.setFromEuler(_eu.set(lerp(-0.95, -0.72, w), 0.12, 0.06)).premultiply(inv), k);
  _b.set(-0.105, -0.05, -0.012).applyQuaternion(L.board.quaternion).add(L.board.position); _d.set(0, 1, 0).applyQuaternion(L.board.quaternion); grip(m, 0, _b, _d, -0.9, -0.8, 0.3, k);
}

export function hands(m, a, inv, k) {
  const L = props(m, a.kind), M = m.actM;
  if (a.kind === 'carry') { clip(m, L, inv, k, 0); return; }
  if (a.kind === 'eat') {
    // the tip of the fork: into the stew and round, up to the mouth, back over the bowl; a wave of it while he talks
    const bowl = m.toTorso(_c.copy(BOWL).add(_a.set(0.026 * Math.cos(a.time * 5) * M.dig, 0.06 * (1 - M.dig) - 0.014, 0.024 * Math.sin(a.time * 5) * M.dig))), tip = _d.copy(bowl), go = M.up;
    if (M.talk) { tip.y += (0.07 + 0.03 * Math.sin(a.time * 4.3)) * M.talk; tip.x += (0.07 + 0.03 * Math.sin(a.time * 2.9)) * M.talk; }
    mouth(m, _b); tip.lerp(_b, go); tip.z -= 0.05 * Math.sin(go * Math.PI);
    const dir = _c.set(lerp(-0.42, -0.5, go), lerp(-0.72, 0.12, go), lerp(-0.42, 0.86, go)).normalize(); if (M.talk) { dir.y += 0.75 * M.talk; dir.normalize(); }
    L.fork.visible = true; lay(L.fork, tip, dir, _y.set(0, 1, -0.2)); _q.copy(L.fork.quaternion);
    L.bite.visible = !M.drink && M.t > 0.85 && M.t < 2.25; L.bite.position.copy(tip); L.bite.quaternion.copy(_q);
    const at = _b.copy(tip).addScaledVector(dir, -0.155); grip(m, 1, at, dir, 0.9, -0.75, 0.25, k);
    // the other hand on the rim of the bowl, or round the mug
    const s = M.sip, hold = M.drink ? ease(0.1, 0.7, M.t) * (1 - ease(4.1, 4.7, M.t)) : 0; m.toTorso(_a.copy(MUG)); mouth(m, _c); _c.y -= 0.04; _c.z -= 0.052; _a.lerp(_c, s); _a.z -= 0.05 * Math.sin(s * Math.PI);
    L.mug.position.copy(_a); L.mug.quaternion.setFromEuler(_eu.set(0.75 * s, 0, 0)); if (s < 0.98) L.mug.quaternion.slerp(_q.copy(inv), 1 - s);
    const by = m.toTorso(_b.set(-0.14, 0.905, -0.46)); by.lerp(_a, hold); _c.set(0.2, 0.15, -1).lerp(_d.set(0, 1, -0.25), hold).normalize(); if (hold > 0.02) by.x -= 0.052 * hold; grip(m, 0, by, _c, -0.9, -0.7, 0.3, k);
  } else if (a.kind === 'sleep') { // one hand on top of the blanket, the other under it
    m.arm(0, _a.set(-0.05, 0.13, -0.225 - 0.004 * Math.sin(a.time * 1.15 + a.seed)), -1, -0.25, 0.1, k); m.hand(0, null, k); m.arm(1, _a.set(0.27, -0.08, 0.0), 1, -0.1, 0.3, k); m.hand(1, null, k);
  } else if (a.kind === 'lie') {
    // one hand on his belly, the other beside him; now and then it comes up to his brow
    const w = Math.sin(a.time * 0.17 + a.seed * 6), brow = ease(0.72, 0.95, w); m.arm(0, _a.set(-0.08, 0.1 + 0.006 * Math.sin(a.time * 1.5), -0.165), -1, -0.2, 0.15, k); m.hand(0, null, k);
    _a.set(0.31, -0.07, 0.03).lerp(_b.set(0.07, 0.7, -0.19), brow); m.arm(1, _a, 1, lerp(-0.2, 0.2, brow), lerp(0.2, -0.3, brow), k * 0.35); m.hand(1, null, k);
  } else if (a.kind === 'tend') {
    const of = a.of; if (!of) { rest(m, 0, -0.2, 0.95, -0.4, -1, -0.5, 0.4, k); rest(m, 1, 0.2, 0.95, -0.4, 1, -0.5, 0.4, k); return; }
    // the bandage goes round the thigh, the left hand holding what is wound already; both press it down; then a hand on his shoulder
    const ph = a.time * 2.6, leg = on(m, of.hp[0], 0, -0.24, 0, _c), up = Math.sin(ph), over = Math.cos(ph);
    _a.copy(leg).add(_d.set(-0.02 + 0.03 * Math.sin(a.time * 0.4), 0.05 + 0.13 * Math.max(-0.35, up), 0.15 * over)); // (wound)
    _b.copy(leg).add(_d.set(0.03, 0.135 + 0.012 * Math.sin(a.time * 3), 0.01)); _a.lerp(_b, M.press); // (pressed)
    if (M.face > 0) { on(m, of.sh[0], 0, -0.02, 0, _b); _b.y += 0.12; _b.z += 0.03; _b.x = lim(_b.x, -0.6, 0.6); }
    const L0 = _w.copy(leg).add(_d.set(-0.085, 0.13, 0.03)).clone(), side = _b.x < 0 ? 0 : 1; // (which hand is the nearer to his shoulder)
    if (side) _a.lerp(_b, M.face); else L0.lerp(_b, M.face);
    m.toTorso(_a); L.roll.visible = M.face < 0.2; L.roll.position.copy(_a); L.roll.quaternion.copy(inv); L.roll.rotateX(-ph * M.wind);
    _d.set(-0.35, 0.1, -1).normalize(); grip(m, 1, _a.addScaledVector(_y.set(0, 1, 0), 0.02), _d, 0.9, -0.4, 0.5, k); m.toTorso(L0); _d.set(0.45, -0.1, -1).normalize(); grip(m, 0, L0, _d, -0.9, -0.4, 0.5, k);
  } else {
    // a finger along each shelf, then what he found goes on the paper
    clip(m, L, inv, k, M.write); const w = M.write, s = SHELF[Math.max(0, M.i)];
    _a.set(0.2, 0.98, -0.3); if (M.i >= 0) _a.lerp(_b.set(s[0] + 0.05 * Math.sin(a.time * 3.1), s[1] + 0.012 * Math.sin(a.time * 6.2), -0.66), M.k); m.toTorso(_a);
    const line = Math.floor(a.time * 0.5) % 5, tip = _b.set(-0.05 + 0.1 * ((a.time * 0.5) % 1) + 0.004 * Math.sin(a.time * 23), 0.06 - line * 0.024 + 0.005 * Math.sin(a.time * 17), 0.0095).applyQuaternion(L.board.quaternion).add(L.board.position);
    const dir = _c.set(-0.42, -0.35, -0.84).normalize(); dir.lerp(_d.set(-0.42, -0.5, -0.75).applyQuaternion(L.board.quaternion), w).normalize(); _d.copy(tip).addScaledVector(dir, -0.075); _d.lerp(_a, 1 - w);
    _a.copy(_d).addScaledVector(dir, 0.075); lay(L.pen, _a, dir, _y.set(0, 1, 0)); _a.copy(_d); grip(m, 1, _a, _d.copy(dir), 0.9, -0.8, 0.3, k);
  }
}

export function legs(m, a) {
  if (a.kind === 'eat') { m.plant(0, -0.15, 0, -0.42, 0); m.plant(1, 0.17, 0, -0.34, 0); return; }
  if (a.kind === 'sleep') { for (const i of [0, 1]) { const o = i ? 1 : -1; m.legs[i].q.setFromEuler(_eu.set(0.02, -o * 0.02, o * 0.03)); m.legs[i].knee = -0.05; m.legs[i].ankle = -0.35; } return; }
  if (a.kind === 'lie') { // the near leg, the bad one, a little up so that the bandage can go round; the far one straight
    const s = 0.02 * Math.sin(a.time * 0.5 + a.seed); m.legs[0].q.setFromEuler(_eu.set(0.44 + s, 0, -0.05)); m.legs[0].knee = -0.86 - 2 * s; m.legs[0].ankle = -0.05; m.legs[1].q.setFromEuler(_eu.set(0.03, -0.2, 0.09)); m.legs[1].knee = -0.07; m.legs[1].ankle = -0.4; return;
  }
  if (a.kind === 'tend') { m.plant(0, -0.18, 0, -0.18, 0); m.plant(1, 0.17, 0, 0.06, -0.12); return; }
  m.plant(0, -0.14, 0, -0.07, 0); m.plant(1, 0.15, 0, 0.03, 0);
}
