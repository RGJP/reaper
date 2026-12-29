// The crate he hides under: an army packing crate without a bottom, that unfolds out of his pack, tile after tile, until it is all round him. He squats inside and shuffles along with it; as long as
// it does not move it is a crate like any other, and nobody gives it a second look (soldier.js, crateMoved). Seen to move, somebody comes to see.
// The trigger, the sights, the knife, a grab or getting up rids him of it, and so does the first round that comes his way: it is gone at once, and never left lying about.
// His teammate has one of his own, on whenever the player's is (mate.js).
// It is only ever something to look at: it stops no round, hides nothing by itself and cannot be broken. Men do not walk through it, that is all.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chamfer } from './body.js';
import { dress } from './surface.js';
import { TOUCH } from './touch.js';
import { clamp, damp } from './util.js';

const W = 1.06, D = 1.27, H = 1.2, FWD = 0.07, DUCK = 0.24, ON = 0.56; // metres: wide, deep, high, how far ahead of him its middle is; seconds until he has squatted, and until the last tile is shut
export const BOX = { speed: 3.3, radius: 0.56 };
// He never shows through it. On the ground it is all there is to see: he is not drawn. Lifted, he goes with it, leaning as it leans, and is drawn that much
// narrower than he is, so that the longest step he takes stays between its walls; only his boots show under it, and nobody can tell.
// (his longest reach sideways, up and fore and aft is measured by tools/rig/boxroom: 0.54, 1.19, and 0.69 ahead to 0.47 behind)
const FIT = new THREE.Vector3(0.74, 0.94, 0.88), MID = 0.09, GAP = 0.012;
const PI = Math.PI, _p = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _v = new THREE.Vector3();

// What is stencilled on it, worn by handling. Two panels: the long lines for the sides, the short ones for the ends.
function stencil() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const x = cv.getContext('2d'); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#1d1a15'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const line = (t, y, h, w) => { x.font = `900 ${h}px "Arial Narrow", Arial, sans-serif`; x.fillText(t, 256, y, w); };
  line('SPARE PARTS', 44, 62, 440); line('VEHICLE, WHEELED', 104, 40, 420); line('QTY 12     WT 84 KG', 156, 36, 400); line('LOT 0417 - C', 206, 34, 260);
  line('THIS SIDE UP', 296, 54, 400); for (const a of [150, 362]) { x.beginPath(); x.moveTo(a, 344); x.lineTo(a + 44, 396); x.lineTo(a + 17, 396); x.lineTo(a + 17, 462); x.lineTo(a - 17, 462); x.lineTo(a - 17, 396); x.lineTo(a - 44, 396); x.fill(); } line('KEEP DRY', 420, 32, 120);
  x.globalCompositeOperation = 'destination-out'; // the bridges of the stencil, and what has rubbed off
  for (let i = 18; i < 512; i += 37) { x.globalAlpha = 0.9; x.fillRect(i, 0, 3, 512); } for (let i = 0; i < 1500; i++) { x.globalAlpha = 0.25 + R() * 0.6; x.fillRect(R() * 512, R() * 512, 1 + R() * 7, 1 + R() * 3); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---- how it unfolds ----
// It is cut into tiles the size of his pack, three by three on each of its five sides. The first comes off his back; every other lies folded on the outside of
// the one before it and swings out about the edge they share, one after another: up the back and over his head, round both sides, and down the front.
// Each tile is a bone, so all of it is still drawn in one go, and shut it is to the last corner the crate it was cut from.
const N = 3, CW = W / N, CD = D / N, CH = H / N, POP = 0.13, SWING = 0.115, STEP = (ON - 0.04 - SWING) / 7; // seconds: the first off his back, one tile's swing, from one to the next
const tileOf = (f, x, y, z) => { const k = (v, size) => clamp(Math.floor(v / size), 0, N - 1), a = f & 1 ? k(z + D / 2, CD) : k(x + W / 2, CW); return f * N * N + a * N + (f === 4 ? k(z + D / 2, CD) : k(y, CH)); }; // (sides 0 back, 1 right, 2 front, 3 left, 4 lid)
const TILES = (() => {
  const mid = (f, a, b) => (f === 4 ? [(a - 1) * CW, H, (b - 1) * CD] : f & 1 ? [f === 1 ? W / 2 : -W / 2, (b + 0.5) * CH, (a - 1) * CD] : [(a - 1) * CW, (b + 0.5) * CH, f ? -D / 2 : D / 2]).reduce((v, n, i) => v.setComponent(i, n), new THREE.Vector3());
  const OUT = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 1, 0]].map((a) => new THREE.Vector3(...a)), id = (f, a, b) => f * N * N + a * N + b, L = [{ i: id(0, 1, 2), c: mid(0, 1, 2), step: 0, f: 0 }];
  const link = (from, f, a, b) => {
    const P = L.find((q) => q.i === from), c = mid(f, a, b), n = OUT[P.f], v = new THREE.Vector3(), u = new THREE.Vector3(), h = new THREE.Vector3();
    if (f === P.f) { h.addVectors(P.c, c).multiplyScalar(0.5); u.subVectors(c, h).normalize(); v.copy(n); } // on the same side: over through half a turn
    else { h.copy(P.c); const o = OUT[f]; h.addScaledVector(o, c.dot(o) - P.c.dot(o)); u.copy(n).negate(); v.copy(o); } // round a corner: through three quarters
    L.push({ i: id(f, a, b), up: from, c, h, f, axis: u.cross(v).normalize(), fold: (f === P.f ? 1 : 1.5) * PI * 0.97, step: P.step + 1 });
  };
  for (const r of [1, 0]) link(id(0, 1, r + 1), 0, 1, r); for (const r of [2, 1, 0]) for (const a of [0, 2]) link(id(0, 1, r), 0, a, r);
  for (const r of [2, 1, 0]) for (const [f, a] of [[1, 2], [3, 0]]) { link(id(0, a, r), f, 2, r); link(id(f, 2, r), f, 1, r); link(id(f, 1, r), f, 0, r); }
  link(id(0, 1, 2), 4, 1, 2); link(id(4, 1, 2), 4, 1, 1); link(id(4, 1, 1), 4, 1, 0); for (const b of [2, 1, 0]) for (const a of [0, 2]) link(id(4, 1, b), 4, a, b);
  link(id(4, 1, 0), 2, 1, 2); for (const r of [1, 0]) link(id(2, 1, r + 1), 2, 1, r); for (const r of [2, 1, 0]) for (const a of [0, 2]) link(id(2, 1, r), 2, a, r);
  return L;
})();
// A board or an iron that runs over several tiles is cut where they meet; every corner is told which tile it belongs to.
function tiled(g, f) {
  const keys = Object.keys(g.attributes), size = keys.map((k) => g.attributes[k].itemSize), pi = keys.indexOf('position'), po = size.slice(0, pi).reduce((a, b) => a + b, 0), n = g.attributes.position.count; let polys = [];
  const at = (i) => { const v = []; keys.forEach((k, j) => { for (let q = 0; q < size[j]; q++) v.push(g.attributes[k].array[i * size[j] + q]); }); return v; };
  for (let i = 0; i < n; i += 3) polys.push([at(i), at(i + 1), at(i + 2)]);
  const cuts = [f & 1 ? [2, -CD / 2, CD / 2] : [0, -CW / 2, CW / 2], f === 4 ? [2, -CD / 2, CD / 2] : [1, CH, CH * 2]];
  for (const [ax, ...where] of cuts) for (const w of where) { const next = []; for (const p of polys) for (const s of [-1, 1]) { const out = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], da = (a[po + ax] - w) * s, db = (b[po + ax] - w) * s; if (da >= 0) out.push(a); if (da > 0 && db < 0 || da < 0 && db > 0) { const k = da / (da - db); out.push(a.map((v, j) => v + (b[j] - v) * k)); } }); if (out.length > 2) next.push(out); } polys = next; }
  const flat = [], who = []; for (const p of polys) { let x = 0, y = 0, z = 0; for (const v of p) { x += v[po]; y += v[po + 1]; z += v[po + 2]; } const t = tileOf(f, x / p.length, y / p.length, z / p.length); for (let i = 1; i < p.length - 1; i++) { const q = [p[0], p[i], p[i + 1]].map((v) => new THREE.Vector3(v[po], v[po + 1], v[po + 2])); if (q[1].sub(q[0]).cross(q[2].sub(q[0])).lengthSq() < 1e-14) continue; flat.push(p[0], p[i], p[i + 1]); who.push(t, t, t); } }
  const o = new THREE.BufferGeometry(); let off = 0; keys.forEach((k, j) => { const a = new Float32Array(flat.length * size[j]); flat.forEach((v, i) => { for (let q = 0; q < size[j]; q++) a[i * size[j] + q] = v[off + q]; }); off += size[j]; o.setAttribute(k, new THREE.BufferAttribute(a, size[j])); });
  const si = new Uint8Array(who.length * 4), sw = new Float32Array(who.length * 4); who.forEach((t, i) => { si[i * 4] = t; sw[i * 4] = 1; }); o.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return o;
}
const _T = TILES.map(() => new THREE.Matrix4()), _at = [], _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _s = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), _q1 = new THREE.Quaternion(); TILES.forEach((t, k) => (_at[t.i] = k));
// t seconds into it; torso: the bone his pack hangs on. From ON on every tile is exactly where it belongs.
function unfold(crate, t, torso) {
  const sk = crate.userData.tiles, B = sk.boneMatrices; if (t >= ON && crate.userData.shut) return; crate.userData.shut = t >= ON; for (const m of crate.children) m.frustumCulled = t >= ON;
  TILES.forEach((c, k) => {
    const M = _T[k]; if (t >= ON) M.identity();
    else if (!c.up) { // off his pack, and growing to its size on the way
      const e = clamp(t / POP, 0, 1), g = e * e * (3 - 2 * e); crate.updateMatrixWorld(true); torso.updateWorldMatrix(true, false); _m.copy(crate.matrixWorld).invert().multiply(torso.matrixWorld).multiply(_r.makeTranslation(0, 0.2, 0.37)).decompose(_v, _q1, _s);
      M.compose(_v.lerp(c.c, g), _q1.slerp(_q.identity(), g), _s.setScalar(0.12 + 0.88 * Math.min(1, e * 1.6))).multiply(_r.makeTranslation(-c.c.x, -c.c.y, -c.c.z));
    } else {
      const e = clamp((t - 0.04 - (c.step - 1) * STEP) / SWING, 0, 1); M.copy(_T[_at[c.up]]);
      if (e < 1) M.multiply(_r.makeTranslation(c.h.x, c.h.y, c.h.z)).multiply(_r.makeRotationAxis(c.axis, c.fold * (1 - e ** 1.7))).multiply(_r.makeScale(1, 1, 1).scale(_s.setScalar(e > 0 ? Math.min(1, 0.4 + e * 2) : 0))).multiply(_r.makeTranslation(-c.h.x, -c.h.y, -c.h.z)); // (shut with a snap, not eased in)
    }
    M.toArray(B, c.i * 16);
  });
  if (sk.boneTexture) sk.boneTexture.needsUpdate = true;
}

let kit = null;
// Its origin is the middle of its foot. Boards on a frame, a brace across each side, slots to carry it by, steel at the corners, nails.
export function crateMesh() {
  if (!kit) {
    let s = 4211; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, wood = [], iron = [], ink = [], c = new THREE.Color(); let side = 0;
    // the scan laid along each board, a different piece of it for every one; and the edges that look up or down, between two boards, in the dark
    const grain = (g) => { const P = g.attributes.position, N = g.attributes.normal, n = P.count, a = new Float32Array(n * 3), b = new Float32Array(n * 3), o = [R() * 3, R() * 3, R() * 3]; g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()).toArray(), l = s.indexOf(Math.max(...s)), k = [(l + 1) % 3, l, (l + 2) % 3]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { a[i * 3 + j] = P.array[i * 3 + k[j]] + o[j]; b[i * 3 + j] = N.array[i * 3 + k[j]]; } g.setAttribute('dp', new THREE.BufferAttribute(a, 3)); g.setAttribute('dn', new THREE.BufferAttribute(b, 3)); };
    const add = (list, geo, col, x, y, z, ry = 0, rz = 0) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (list === wood) grain(g); g.rotateZ(rz).translate(x, y, z).rotateY(ry); c.set(col); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); if (list === wood && y < H - 0.05) for (let i = 0; i < n; i++) if (Math.abs(g.attributes.normal.getY(i)) > 0.4) for (let j = 0; j < 3; j++) a[i * 3 + j] *= 0.4; g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...(list === ink ? ['uv'] : list === wood ? ['dp', 'dn'] : [])].includes(k)) g.deleteAttribute(k); list.push(tiled(g, side)); };
    const tone = (dark = 1) => new THREE.Color(R() < 0.6 ? '#a58a62' : '#8d7350').multiplyScalar((0.86 + R() * 0.24) * dark), board = (w, h, d, col, ...at) => add(wood, chamfer(w, h, d, Math.min(0.004, d * 0.3)), col, ...at);
    for (let f = 0; f < 4; f++) {
      side = f; const ry = f * PI / 2, w = f & 1 ? D : W, half = (f & 1 ? W : D) / 2 - 0.035, n = 7, h = (H - 0.03) / n, b = 0.1;
      for (let i = 0; i < n; i++) { // the boards lie across; the one at a man's eyes has the hand slot cut in it, dark behind
        const y = 0.008 + h * (i + 0.5), z = half - 0.012 + R() * 0.004;
        if (i === 5) { const a = (w - 0.06 - 0.2) / 2; for (const e of [-1, 1]) board(a, h - 0.004, 0.02, tone(), e * (0.1 + a / 2), y, z, ry); for (const e of [-1, 1]) board(0.2, h * 0.32, 0.02, tone(), 0, y + e * h * 0.33, z, ry); }
        else board(w - 0.06, h - 0.004, 0.02, tone(), 0, y, z, ry);
      }
      const F = () => tone(1.08), fz = half + 0.012;
      for (const y of [b / 2, H - b / 2 - 0.012]) board(w, b, 0.026, F(), 0, y, fz, ry); for (const e of [-1, 1]) board(b, H - b * 2 - 0.02, 0.026, F(), e * (w / 2 - b / 2), H / 2, fz, ry);
      const bw = w - b * 2, bh = H * 0.5, L = Math.hypot(bw, bh) - 0.07; board(L, b * 0.85, 0.02, F(), 0, b + bh / 2 + 0.01, fz - 0.002, ry, (f & 2 ? 1 : -1) * Math.atan2(bh, bw)); // the brace, below the slot
      for (const e of [-1, 1]) for (const y of [0.05, H - 0.062]) { // corner irons, wrapped round, two nails in each
        add(iron, new THREE.BoxGeometry(0.075, 0.105, 0.004), '#5a5b58', e * (w / 2 - 0.034), y, fz + 0.0145, ry); for (const q of [-0.028, 0.028]) add(iron, new THREE.CylinderGeometry(0.0065, 0.0075, 0.004, 7).rotateX(PI / 2), '#83847f', e * (w / 2 - 0.036), y + q, fz + 0.0175, ry);
      }
      for (let i = 1; i < n - 1; i++) for (const e of [-1, 1]) add(iron, new THREE.CylinderGeometry(0.005, 0.005, 0.003, 6).rotateX(PI / 2), '#6b6a64', e * (w / 2 - b / 2 + (R() - 0.5) * 0.02), 0.008 + h * (i + 0.5), fz + 0.0135, ry); // a nail to each board's end
      const T = new THREE.PlaneGeometry(0.5, 0.25), U = T.attributes.uv; for (let i = 0; i < 4; i++) U.setY(i, U.getY(i) * 0.5 + (f & 1 ? 0.5 : 0)); add(ink, T, '#ffffff', 0, 0.008 + h * 4.5 - 0.06, half + 0.004, ry); // (on the boards, between the brace and the slot)
    }
    side = 4; for (let i = 0; i < 7; i++) { const w = (W - 0.04) / 7; board(w - 0.006, 0.02, D - 0.05, tone(), -W / 2 + 0.02 + w * (i + 0.5), H - 0.012 + R() * 0.003, 0); } for (const z of [-0.36, 0.36]) board(W - 0.03, 0.024, 0.095, tone(1.08), 0, H + 0.008, z); // the lid
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) side = z > 0 ? 0 : 2, board(0.045, H - 0.04, 0.045, tone(0.6), x * (W / 2 - 0.07), H / 2, z * (D / 2 - 0.07)); // the posts inside
    const wm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), im = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.5 }); dress(wm, 'table', { tile: 0.9, depth: 0.6, own: true }); dress(im, 'paint', { tile: 0.3 });
    kit = [[mergeGeometries(wood), wm], [mergeGeometries(iron), im], [mergeGeometries(ink), new THREE.MeshStandardMaterial({ map: stencil(), transparent: true, opacity: 0.78, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })]];
  }
  const g = new THREE.Group(), sk = (g.userData.tiles = new THREE.Skeleton(TILES.map(() => new THREE.Bone()))); sk.update = () => {}; for (let i = 0; i < TILES.length; i++) _m.identity().toArray(sk.boneMatrices, i * 16); g.userData.shut = true; // (the tiles are laid by unfold, in the crate's own metres)
  g.name = 'crate'; kit.forEach(([geo, mat], i) => { const m = new THREE.SkinnedMesh(geo, mat); m.bindMode = THREE.DetachedBindMode; m.bind(sk, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H / 2, 0), 1.05); m.castShadow = i < 2; m.receiveShadow = true; g.add(m); }); return g;
}

export class HideBox {
  constructor(game, pl) { this.g = game; this.pl = pl; this.m = null; this.on = false; this.n = 0; this.t = 0; this.stirAt = -9; this.solid = null; this.lift = this.liftV = this.roll = this.rollV = this.nod = this.nodV = 0; this.tiltF = this.tiltR = 0; this.sx = this.sz = 0; this.step = 0; }
  get cover() { return this.on && this.t >= ON; } // it is down over him: there is nobody to be seen
  get hides() { return this.on && this.t >= ON && this.lift < GAP; } // nothing of him to be seen
  get moving() { return this.on && this.g.time - this.stirAt < 0.25; }

  toggle() {
    const g = this.g, pl = this.pl; if (this.on) { this.off(); return; }
    if (!pl.alive || pl.mode !== 'ground' || pl.riding || pl.chute || pl.climb || pl.vault || pl.drag || pl.hostage || pl.finisher || pl.rest || pl.swimming || pl.under || !pl.onGround || g.recon.busy) { if (pl.alive) g.hud.toast('Not now: he needs both hands and his feet on the ground', 2); return; }
    if (this.wet()) { g.hud.toast('Not in the water', 1.8); return; }
    if (g.physics.blockedAt(pl.pos.x, pl.pos.z, pl.pos.y, 0.44)) { g.hud.toast('No room for the crate here', 1.8); return; }
    this.wear(); pl.radius = BOX.radius;
    if (g.touch) g.touch.aimOn = false; g.input.mouse.r = false; pl.crouch = true; pl.prone = pl.wasFlat = pl.sprinting = false; pl.reloadT = pl.useT = pl.interactT = 0; pl.fix = null; pl.dressing = false; pl.coinAim = pl.fragAim = pl.pull = false; pl.upTill = -9; g.hud.progress(null);
    if (!this.told) { this.told = true; g.hud.toast(TOUCH ? 'Keep still and it is only a crate · FIRE or AIM throws it off' : 'Keep still and it is only a crate · fire or aim to throw it off', 4.5); }
    this.known();
  }
  // Out of the pack it comes, whoever he is
  wear() {
    const g = this.g; if (!this.m) this.m = crateMesh(); if (!this.m.parent) g.scene.add(this.m); this.m.userData.shut = false;
    this.on = true; this.n++; this.t = 0; this.lift = this.liftV = this.roll = this.rollV = this.nod = this.nodV = 0; this.sx = this.sz = 0; this.stirAt = g.time; this.clack = 0; if (this.loud > 0.5) { g.audio.gear(); g.audio.cloth(); }
  }
  // How loud what he does with it is to the player: his own in full, his teammate's by how far off he is
  get loud() { return this.pl.isPlayer ? 1 : clamp(1 - this.pl.pos.distanceTo(this.g.player.pos) / 26, 0, 1) * 0.6; }
  knock(vol, rate) { const k = this.loud; if (k > 0.02) this.g.audio.crate(vol * k, rate); }
  // Whoever has his eyes on him while it goes over him knows very well who is in it.
  known() { if (this.pl.isPlayer) for (const b of this.g.bots) if (b.alive && b.visible && !b.foe) b.boxN = this.n; }
  wet() { const W0 = this.g.world, p = this.pl.pos; return W0.inWater(p.x, p.z, p.y) && W0.waterLevel(p.x, p.z, p.y) - p.y > 0.35; }
  // Off, at once and whatever the reason: he is out in the open and can shoot from this moment on, and the crate is simply gone, with a breath of dust.
  off(quiet = false) {
    if (!this.on) return; const g = this.g, pl = this.pl, P = g.physics; this.on = false; this.unsolid(); this.loose(); if (pl.isPlayer) { pl.radius = 0.4; pl.fireCd = Math.max(0, Math.min(pl.fireCd, 0.05)); pl.equip = Math.max(pl.equip || 0, 0.55); }
    if (!quiet) { this.knock(0.13, 1.08); if (this.loud > 0.5) g.audio.cloth(); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.6, q = g.effects.soften(pl.pos.x + Math.cos(a) * 0.45, pl.pos.y + 0.08, pl.pos.z + Math.sin(a) * 0.45, 0x9a8f7c, 0.2, 0.6); q.vel.set(Math.cos(a) * 0.7, 0.2, Math.sin(a) * 0.7); q.alpha = 0.2; q.grow = 2.6; } }
    if (this.m) this.m.removeFromParent();
  }
  // Standing still, it is in other men's way like any crate (not in his own: physics.js resolveH)
  makeSolid() { if (this.solid || !this.pl.isPlayer) return; // (the teammate's is in nobody's way: the player must never be shut in by it)
    const P = this.g.physics, p = this.m.position, n = P.turn; this.solid = P.add({ type: 'cyl', kind: 'static', body: true, owner: this.pl, x: p.x, z: p.z, r: 0.58, minY: this.pl.pos.y, maxY: this.pl.pos.y + H }); P.turn = n; }
  unsolid() { if (!this.solid) return; const P = this.g.physics, n = P.turn; P.remove(this.solid); P.turn = n; this.solid = null; }

  // Read before anything else he is told to do: whatever takes his hands or gets him up throws it off, and is then done as usual.
  steer(input) {
    if (input.hit('Digit0')) this.toggle(); if (!this.on) return;
    const pl = this.pl, m = input.mouse, q = input.mPressed;
    if (['Space', 'KeyC', 'ControlLeft', 'KeyX'].some((k) => input.hit(k))) this.off(); // (up, or flat on the ground)
    else if (m.l || m.r || q.l || q.r || input.hit('KeyF')) this.off(); // (the knife and the grab: player.js fromBox)
    else if (this.g.recon.busy || pl.riding || pl.chute || pl.climb || pl.vault || pl.swimming || pl.finisher || pl.mode !== 'ground' || this.wet() || !pl.onGround && (this.airT = (this.airT || 0) + 1) > 20) this.off();
    if (pl.onGround) this.airT = 0;
  }

  // After he has been posed, before the camera is put behind him.
  update(dt) {
    const g = this.g, pl = this.pl, M = this.m;
    if (!this.on) return; if (dt <= 0) { if (this.t >= ON) this.fit(); else this.seat(); return; } const P = g.physics, was = this.t; this.t += dt; const down = clamp(this.t / ON, 0, 1), yaw = (this.yaw = pl.bodyYaw ?? pl.yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx, hs = Math.hypot(pl.vel.x, pl.vel.z), go = clamp(hs / 1.1, 0, 1);
    if (this.t < ON) { const k = Math.floor((this.t - 0.04) / STEP); if (k > this.clack) { this.clack = k; this.knock(0.09 + k * 0.012, 1.7 - k * 0.09); } } // (each row of tiles as it snaps to)
    if (was < ON && this.t >= ON) { this.knock(0.3, 0.72); this.liftV = 0.35; this.rollV = 0.5; this.known(); for (const s of [-1, 1]) for (const e of [-1, 1]) { const q = g.effects.soften(pl.pos.x + rx * s * 0.5 + fx * e * 0.5, pl.pos.y + 0.06, pl.pos.z + rz * s * 0.5 + fz * e * 0.5, 0x9a8f7c, 0.16, 0.6); q.vel.set((rx * s + fx * e) * 0.6, 0.15, (rz * s + fz * e) * 0.6); q.alpha = 0.22; q.grow = 2.6; } }
    if (this.t < ON || hs > 0.22) { this.stirAt = g.time; this.unsolid(); } else if (g.time - this.stirAt > 0.3) this.makeSolid();
    // The lie of the ground under its four sides
    const gy = (a, b) => clamp(P.groundAt(pl.pos.x + rx * a + fx * b, pl.pos.z + rz * a + fz * b, pl.pos.y + 0.4, 0.08) - pl.pos.y, -0.3, 0.3);
    const F = gy(0, 0.5), B = gy(0, -0.45), L = gy(-0.45, 0), R = gy(0.45, 0); this.tiltF = damp(this.tiltF, clamp(Math.atan2(F - B, 0.95) * 0.7, -0.24, 0.24), 9, dt); this.tiltR = damp(this.tiltR, clamp(Math.atan2(R - L, 0.9) * 0.7, -0.24, 0.24), 9, dt); this.base = damp(this.base ?? 0, clamp((F + B + L + R) / 4, -0.03, 0.12), 14, dt);
    // Carried on his back and his hands: it comes up a hand's breadth as he sets off, rides with his steps, leans into the way he goes, and is set down
    // again with a knock. Springs, not a curve, so that it is never quite the same twice.
    const w = pl.model.phase, sway = Math.sin(w) * 0.034 * go, h = Math.min(dt, 0.033), to = go * (0.085 + 0.013 * Math.cos(w * 2)), turn = clamp((pl.isPlayer ? pl.turnRate : pl.yawV) || 0, -4, 4) * 0.012 * go;
    this.liftV += ((to - this.lift) * 190 - this.liftV * 17) * h; this.lift += this.liftV * h; if (this.lift < 0) { if (this.liftV < -0.22) { this.knock(Math.min(0.2, 0.05 - this.liftV * 0.12), 0.85); this.rollV += (Math.random() - 0.5) * 0.35; } this.lift = 0; this.liftV *= -0.22; }
    this.rollV += ((sway + turn - this.roll) * 120 - this.rollV * 9) * h; this.roll += this.rollV * h; this.nodV += ((go * 0.045 + 0.014 * Math.sin(w * 2 + 0.7) * go - this.nod) * 110 - this.nodV * 10) * h; this.nod += this.nodV * h; // (on the ground it cannot rock far: it settles)
    const st = Math.floor(w / PI); if (go > 0.3 && st !== this.step) this.knock(0.035 + Math.random() * 0.03, 0.9); this.step = st;
    // Clear of the walls: what of it would stick into something upright pushes it, and him in it, the other way
    let px = 0, pz = 0; _p.set(pl.pos.x + fx * FWD, pl.pos.y + 0.6, pl.pos.z + fz * FWD); if (down >= 1) for (let i = 0; i < 8; i++) { const a = [0, W / 2, W / 2, W / 2, 0, -W / 2, -W / 2, -W / 2][i], b = [D / 2, D / 2, 0, -D / 2, -D / 2, -D / 2, 0, D / 2][i], l = Math.hypot(a, b); _d.set((rx * a + fx * b) / l, 0, (rz * a + fz * b) / l); const q = P.raycast(_p, _d, l + 0.02, null, false); if (q) { const k = l + 0.02 - q.t; if (Math.abs(_d.x * k) > Math.abs(px)) px = -_d.x * k; if (Math.abs(_d.z * k) > Math.abs(pz)) pz = -_d.z * k; } }
    this.sx = damp(this.sx, clamp(px, -0.3, 0.3), 34, dt); this.sz = damp(this.sz, clamp(pz, -0.3, 0.3), 34, dt); this.back = 0.13 * clamp(this.t / DUCK, 0, 1); // (squatting, his knee and hand are out in front of him)
    M.position.set(pl.pos.x + fx * FWD + this.sx, pl.pos.y + this.base + this.lift + Math.abs(this.roll) * W * 0.42 * (this.lift > 0.02 ? 0 : 1), pl.pos.z + fz * FWD + this.sz);
    M.quaternion.setFromEuler(_e.set(this.tiltF - this.nod, yaw, this.tiltR - this.roll, 'YXZ'));
    if (this.t < ON) this.seat(); else this.fit(); unfold(M, this.t, pl.model.torso); this.show(true);
  }
  // (his pose is made for a man as he is, standing upright: player.updateModel asks for that back first)
  loose() { if (this.thin) { this.thin = false; this.pl.model.root.scale.setScalar(1); } }
  fit() { const r = this.pl.model.root, M = this.m; this.thin = true; r.scale.copy(FIT); r.quaternion.copy(M.quaternion); r.position.set(0, -Math.max(this.lift, 0), MID).applyQuaternion(M.quaternion).add(M.position); }
  seat() { const r = this.pl.model.root.position, b = this.back || 0, y = this.pl.bodyYaw ?? this.pl.yaw, s = Math.sin(y), c = Math.cos(y), u = -Math.sin(this.tiltR) * 0.3, v = Math.sin(this.tiltF) * 0.3 + b; r.x += this.sx + u * c + v * s; r.z += this.sz - u * s + v * c; } // (on a slope it leans, and he with it)
  // While it is on him it is drawn, and throws its shadow, with him (main.js, shadows); it never stands in the way of his sights.
  show(worn) { const l = this.pl.model.root.children[0].layers.mask; for (const c of this.m.children) c.layers.mask = worn ? l : 1; this.m.visible = true; }
}
