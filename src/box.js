// The crate he hides under: an army packing crate without a bottom, let down over himself. He squats inside and shuffles along with it; as long as
// it does not move it is a crate like any other, and nobody gives it a second look (soldier.js, crateMoved). Seen to move, somebody comes to see.
// The trigger, the sights or getting up throws it off, and so does the first round that comes his way: it tips over backwards and lies where it falls.
// It is only ever something to look at: it stops no round, hides nothing by itself and cannot be broken. Men do not walk through it, that is all.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chamfer } from './body.js';
import { dress } from './surface.js';
import { TOUCH } from './touch.js';
import { clamp, damp } from './util.js';

const W = 1.06, D = 1.27, H = 1.2, FWD = 0.07, DUCK = 0.24, ON = 0.52, OFF = 0.36; // metres: wide, deep, high, how far ahead of him its middle is; seconds until he has squatted, to have it down over him, and to throw it off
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

let kit = null;
// Its origin is the middle of its foot. Boards on a frame, a brace across each side, slots to carry it by, steel at the corners, nails.
export function crateMesh() {
  if (!kit) {
    let s = 4211; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, wood = [], iron = [], ink = [], c = new THREE.Color();
    // the scan laid along each board, a different piece of it for every one; and the edges that look up or down, between two boards, in the dark
    const grain = (g) => { const P = g.attributes.position, N = g.attributes.normal, n = P.count, a = new Float32Array(n * 3), b = new Float32Array(n * 3), o = [R() * 3, R() * 3, R() * 3]; g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()).toArray(), l = s.indexOf(Math.max(...s)), k = [(l + 1) % 3, l, (l + 2) % 3]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { a[i * 3 + j] = P.array[i * 3 + k[j]] + o[j]; b[i * 3 + j] = N.array[i * 3 + k[j]]; } g.setAttribute('dp', new THREE.BufferAttribute(a, 3)); g.setAttribute('dn', new THREE.BufferAttribute(b, 3)); };
    const add = (list, geo, col, x, y, z, ry = 0, rz = 0) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (list === wood) grain(g); g.rotateZ(rz).translate(x, y, z).rotateY(ry); c.set(col); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); if (list === wood && y < H - 0.05) for (let i = 0; i < n; i++) if (Math.abs(g.attributes.normal.getY(i)) > 0.4) for (let j = 0; j < 3; j++) a[i * 3 + j] *= 0.4; g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...(list === ink ? ['uv'] : list === wood ? ['dp', 'dn'] : [])].includes(k)) g.deleteAttribute(k); list.push(g); };
    const tone = (dark = 1) => new THREE.Color(R() < 0.6 ? '#a58a62' : '#8d7350').multiplyScalar((0.86 + R() * 0.24) * dark), board = (w, h, d, col, ...at) => add(wood, chamfer(w, h, d, Math.min(0.004, d * 0.3)), col, ...at);
    for (let f = 0; f < 4; f++) {
      const ry = f * PI / 2, w = f & 1 ? D : W, half = (f & 1 ? W : D) / 2 - 0.035, n = 7, h = (H - 0.03) / n, b = 0.1;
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
    for (let i = 0; i < 7; i++) { const w = (W - 0.04) / 7; board(w - 0.006, 0.02, D - 0.05, tone(), -W / 2 + 0.02 + w * (i + 0.5), H - 0.012 + R() * 0.003, 0); } for (const z of [-0.36, 0.36]) board(W - 0.03, 0.024, 0.095, tone(1.08), 0, H + 0.008, z); // the lid
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) board(0.045, H - 0.04, 0.045, tone(0.6), x * (W / 2 - 0.07), H / 2, z * (D / 2 - 0.07)); // the posts inside
    const wm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), im = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.5 }); dress(wm, 'table', { tile: 0.9, depth: 0.6, own: true }); dress(im, 'paint', { tile: 0.3 });
    kit = [[mergeGeometries(wood), wm], [mergeGeometries(iron), im], [mergeGeometries(ink), new THREE.MeshStandardMaterial({ map: stencil(), transparent: true, opacity: 0.78, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })]];
  }
  const g = new THREE.Group(); g.name = 'crate'; kit.forEach(([geo, mat], i) => { const m = new THREE.Mesh(geo, mat); m.castShadow = i < 2; m.receiveShadow = true; g.add(m); }); return g;
}

export class HideBox {
  constructor(game, pl) { this.g = game; this.pl = pl; this.m = null; this.on = false; this.n = 0; this.t = 0; this.stirAt = -9; this.solid = null; this.lying = null; this.flip = null; this.lift = this.liftV = this.roll = this.rollV = this.nod = this.nodV = 0; this.tiltF = this.tiltR = 0; this.sx = this.sz = 0; this.step = 0; }
  get cover() { return this.on && this.t >= ON; } // it is down over him: there is nobody to be seen
  get hides() { return this.on && this.t >= ON && this.lift < GAP; } // nothing of him to be seen
  get moving() { return this.on && this.g.time - this.stirAt < 0.25; }

  toggle() {
    const g = this.g, pl = this.pl; if (this.on) { this.off(false, true); return; }
    if (!pl.alive || pl.mode !== 'ground' || pl.riding || pl.chute || pl.climb || pl.vault || pl.drag || pl.hostage || pl.finisher || pl.rest || pl.swimming || pl.under || !pl.onGround || g.recon.busy) { if (pl.alive) g.hud.toast('Not now: he needs both hands and his feet on the ground', 2); return; }
    if (this.wet()) { g.hud.toast('Not in the water', 1.8); return; }
    if (g.physics.blockedAt(pl.pos.x, pl.pos.z, pl.pos.y, 0.44)) { g.hud.toast('No room for the crate here', 1.8); return; }
    this.clear(); if (!this.m) this.m = crateMesh(); if (!this.m.parent) g.scene.add(this.m);
    this.on = true; this.n++; this.t = 0; this.lift = this.liftV = this.roll = this.rollV = this.nod = this.nodV = 0; this.sx = this.sz = 0; this.stirAt = g.time; this.flip = null; pl.radius = BOX.radius;
    if (g.touch) g.touch.aimOn = false; g.input.mouse.r = false; pl.crouch = true; pl.prone = pl.wasFlat = pl.sprinting = false; pl.reloadT = pl.useT = pl.interactT = 0; pl.fix = null; pl.dressing = false; pl.coinAim = pl.fragAim = pl.pull = false; pl.upTill = -9; g.hud.progress(null); g.audio.gear(); g.audio.cloth();
    if (!this.told) { this.told = true; g.hud.toast(TOUCH ? 'Keep still and it is only a crate · FIRE or AIM throws it off' : 'Keep still and it is only a crate · fire or aim to throw it off', 4.5); }
    this.known();
  }
  // Whoever has his eyes on him while it goes over him knows very well who is in it.
  known() { for (const b of this.g.bots) if (b.alive && b.visible && !b.foe) b.boxN = this.n; }
  wet() { const W0 = this.g.world, p = this.pl.pos; return W0.inWater(p.x, p.z, p.y) && W0.waterLevel(p.x, p.z, p.y) - p.y > 0.35; }
  // Off, at once: he is out in the open and can shoot from this moment on. The crate goes over backwards, or to whichever side there is room.
  // Taken off because he gets up or lies down (or is done with it) it is simply gone, with a breath of dust.
  off(quiet = false, away = false) {
    if (!this.on) return; const g = this.g, pl = this.pl, P = g.physics; this.on = false; this.unsolid(); pl.radius = 0.4; pl.fireCd = Math.max(0, Math.min(pl.fireCd, 0.05)); pl.equip = Math.max(pl.equip || 0, 0.55);
    if (quiet) { this.gone(); return; }
    if (away) { g.audio.crate(0.1, 1.1); g.audio.cloth(); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.6, q = g.effects.soften(pl.pos.x + Math.cos(a) * 0.45, pl.pos.y + 0.08, pl.pos.z + Math.sin(a) * 0.45, 0x9a8f7c, 0.2, 0.6); q.vel.set(Math.cos(a) * 0.7, 0.2, Math.sin(a) * 0.7); q.alpha = 0.2; q.grow = 2.6; } this.gone(); return; }
    g.audio.crate(0.16, 1.05); const yaw = this.yaw ?? pl.bodyYaw; let best = null;
    for (const [a, half] of [[0, D / 2 - FWD], [PI / 2, W / 2], [-PI / 2, W / 2]]) { // (0: behind him)
      const dx = Math.sin(yaw + a), dz = Math.cos(yaw + a), r = half + H / 2 + 0.06, x = pl.pos.x + dx * r, z = pl.pos.z + dz * r, y = P.groundAt(x, z, pl.pos.y + 0.5, 0.3);
      if (Math.abs(y - pl.pos.y) > 0.4 || g.world.inWater(x, z, y + 0.1) || P.blockedAt(x, z, y, 0.62) || g.bots.some((b) => b.alive && Math.hypot(b.pos.x - x, b.pos.z - z) < 1.1)) continue; best = { a, half, dx, dz, x, z, y }; break;
    }
    if (!best) { this.gone(); return; } // (nowhere to put it)
    this.flip = { ...best, yaw, t: 0, p0: this.m.position.clone(), q0: this.m.quaternion.clone() };
  }
  gone() { this.flip = null; this.clear(); if (this.m) this.m.removeFromParent(); }
  clear() { if (this.lying) { const P = this.g.physics, n = P.turn; P.remove(this.lying); P.turn = n; this.lying = null; } }
  // Standing still, it is in other men's way like any crate (not in his own: physics.js resolveH)
  makeSolid() { if (this.solid) return; const P = this.g.physics, p = this.m.position, n = P.turn; this.solid = P.add({ type: 'cyl', kind: 'static', body: true, owner: this.pl, x: p.x, z: p.z, r: 0.58, minY: this.pl.pos.y, maxY: this.pl.pos.y + H }); P.turn = n; }
  unsolid() { if (!this.solid) return; const P = this.g.physics, n = P.turn; P.remove(this.solid); P.turn = n; this.solid = null; }

  // Read before anything else he is told to do: whatever takes his hands or gets him up throws it off, and is then done as usual.
  steer(input) {
    if (input.hit('Digit0')) this.toggle(); if (!this.on) return;
    const pl = this.pl, m = input.mouse, q = input.mPressed;
    if (['Space', 'KeyC', 'ControlLeft', 'KeyX'].some((k) => input.hit(k))) this.off(false, true); // (up, or flat on the ground)
    else if (m.l || m.r || q.l || q.r || ['KeyF', 'MouseMiddle'].some((k) => input.hit(k))) this.off();
    else if (this.g.recon.busy || pl.riding || pl.chute || pl.climb || pl.vault || pl.swimming || pl.finisher || pl.mode !== 'ground' || this.wet() || !pl.onGround && (this.airT = (this.airT || 0) + 1) > 20) this.off();
    if (pl.onGround) this.airT = 0;
  }

  // After he has been posed, before the camera is put behind him.
  update(dt) {
    const g = this.g, pl = this.pl, M = this.m; if (this.flip) this.tip(dt);
    if (this.lying && g.time - this.lying.at > 20) { const c = g.camera.position, far = c.distanceToSquared(M.position); if (far > 80 * 80 || far > 18 * 18 && _v.copy(M.position).sub(c).dot(g.camera.getWorldDirection(_d)) < 0) this.gone(); } // (left behind: gone once it is out of sight)
    if (!this.on) return; if (dt <= 0) { if (this.t >= ON) this.fit(); else this.seat(); return; } const P = g.physics, was = this.t; this.t += dt; const down = clamp(this.t / ON, 0, 1), yaw = (this.yaw = pl.bodyYaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx, hs = Math.hypot(pl.vel.x, pl.vel.z), go = clamp(hs / 1.1, 0, 1);
    if (was < ON && this.t >= ON) { g.audio.crate(0.3, 0.72); this.liftV = 0.35; this.rollV = 0.5; this.known(); for (const s of [-1, 1]) for (const e of [-1, 1]) { const q = g.effects.soften(pl.pos.x + rx * s * 0.5 + fx * e * 0.5, pl.pos.y + 0.06, pl.pos.z + rz * s * 0.5 + fz * e * 0.5, 0x9a8f7c, 0.16, 0.6); q.vel.set((rx * s + fx * e) * 0.6, 0.15, (rz * s + fz * e) * 0.6); q.alpha = 0.22; q.grow = 2.6; } }
    if (this.t < ON || hs > 0.22) { this.stirAt = g.time; this.unsolid(); } else if (g.time - this.stirAt > 0.3) this.makeSolid();
    // The lie of the ground under its four sides
    const gy = (a, b) => clamp(P.groundAt(pl.pos.x + rx * a + fx * b, pl.pos.z + rz * a + fz * b, pl.pos.y + 0.4, 0.08) - pl.pos.y, -0.3, 0.3);
    const F = gy(0, 0.5), B = gy(0, -0.45), L = gy(-0.45, 0), R = gy(0.45, 0); this.tiltF = damp(this.tiltF, clamp(Math.atan2(F - B, 0.95) * 0.7, -0.24, 0.24), 9, dt); this.tiltR = damp(this.tiltR, clamp(Math.atan2(R - L, 0.9) * 0.7, -0.24, 0.24), 9, dt); this.base = damp(this.base ?? 0, clamp((F + B + L + R) / 4, -0.03, 0.12), 14, dt);
    // Carried on his back and his hands: it comes up a hand's breadth as he sets off, rides with his steps, leans into the way he goes, and is set down
    // again with a knock. Springs, not a curve, so that it is never quite the same twice.
    const w = pl.model.phase, sway = Math.sin(w) * 0.034 * go, h = Math.min(dt, 0.033), to = go * (0.085 + 0.013 * Math.cos(w * 2)), turn = clamp(pl.turnRate || 0, -4, 4) * 0.012 * go;
    this.liftV += ((to - this.lift) * 190 - this.liftV * 17) * h; this.lift += this.liftV * h; if (this.lift < 0) { if (this.liftV < -0.22) { g.audio.crate(Math.min(0.2, 0.05 - this.liftV * 0.12), 0.85); this.rollV += (Math.random() - 0.5) * 0.35; } this.lift = 0; this.liftV *= -0.22; }
    this.rollV += ((sway + turn - this.roll) * 120 - this.rollV * 9) * h; this.roll += this.rollV * h; this.nodV += ((go * 0.045 + 0.014 * Math.sin(w * 2 + 0.7) * go - this.nod) * 110 - this.nodV * 10) * h; this.nod += this.nodV * h; // (on the ground it cannot rock far: it settles)
    const st = Math.floor(w / PI); if (go > 0.3 && st !== this.step) g.audio.crate(0.035 + Math.random() * 0.03, 0.9); this.step = st;
    // Clear of the walls: what of it would stick into something upright pushes it, and him in it, the other way
    let px = 0, pz = 0; _p.set(pl.pos.x + fx * FWD, pl.pos.y + 0.6, pl.pos.z + fz * FWD); if (down >= 1) for (let i = 0; i < 8; i++) { const a = [0, W / 2, W / 2, W / 2, 0, -W / 2, -W / 2, -W / 2][i], b = [D / 2, D / 2, 0, -D / 2, -D / 2, -D / 2, 0, D / 2][i], l = Math.hypot(a, b); _d.set((rx * a + fx * b) / l, 0, (rz * a + fz * b) / l); const q = P.raycast(_p, _d, l + 0.02, null, false); if (q) { const k = l + 0.02 - q.t; if (Math.abs(_d.x * k) > Math.abs(px)) px = -_d.x * k; if (Math.abs(_d.z * k) > Math.abs(pz)) pz = -_d.z * k; } }
    this.sx = damp(this.sx, clamp(px, -0.3, 0.3), 34, dt); this.sz = damp(this.sz, clamp(pz, -0.3, 0.3), 34, dt); this.back = 0.13 * clamp(this.t / DUCK, 0, 1); // (squatting, his knee and hand are out in front of him)
    // held over his head while he ducks under it, and then straight down over him
    const e = 1 - clamp(this.t / DUCK, 0, 1), f = clamp((this.t - DUCK) / (ON - DUCK), 0, 1), up = this.t < ON ? (1.32 + 0.62 * e) * (1 - f * f) : 0;
    M.position.set(pl.pos.x + fx * (FWD - 0.3 * e) + this.sx, pl.pos.y + this.base + this.lift + up + Math.abs(this.roll) * W * 0.42 * (this.lift > 0.02 ? 0 : 1), pl.pos.z + fz * (FWD - 0.3 * e) + this.sz);
    M.quaternion.setFromEuler(_e.set(this.tiltF - this.nod + 0.2 * e, yaw, this.tiltR - this.roll, 'YXZ'));
    if (this.t < ON) this.seat(); else this.fit(); this.show(true);
  }
  // (his pose is made for a man as he is, standing upright: player.updateModel asks for that back first)
  loose() { if (this.thin) { this.thin = false; this.pl.model.root.scale.setScalar(1); } }
  fit() { const r = this.pl.model.root, M = this.m; this.thin = true; r.scale.copy(FIT); r.quaternion.copy(M.quaternion); r.position.set(0, -Math.max(this.lift, 0), MID).applyQuaternion(M.quaternion).add(M.position); }
  seat() { const r = this.pl.model.root.position, b = this.back || 0, y = this.pl.bodyYaw, s = Math.sin(y), c = Math.cos(y), u = -Math.sin(this.tiltR) * 0.3, v = Math.sin(this.tiltF) * 0.3 + b; r.x += this.sx + u * c + v * s; r.z += this.sz - u * s + v * c; } // (on a slope it leans, and he with it)
  // Over it goes: about its lower edge on that side, clear of his head, down onto its side.
  tip(dt) {
    const f = this.flip, M = this.m; f.t += dt; const u = clamp(f.t / OFF, 0, 1), k = u * (0.55 + 0.45 * u), a = k * PI / 2, up = 0.42 * Math.sin(PI * Math.min(1, u * 1.15)) * (u < 0.87 ? 1 : 0);
    // the edge it turns on; the middle of its foot from there, turned with it
    const ex = f.p0.x + f.dx * f.half, ez = f.p0.z + f.dz * f.half, y0 = THREE.MathUtils.lerp(f.p0.y, f.y, k);
    M.position.set(ex - f.dx * f.half * Math.cos(a), y0 + up + f.half * Math.sin(a), ez - f.dz * f.half * Math.cos(a));
    _q.setFromAxisAngle(_v.set(f.dz, 0, -f.dx), a); M.quaternion.copy(_q).multiply(f.q0); this.show(false);
    if (u < 1) return; this.g.audio.crate(0.34, 0.8); const P = this.g.physics, n = P.turn, hh = f.half * 2; this.flip = null;
    this.lying = P.add({ type: 'cyl', kind: 'static', body: true, x: ex + f.dx * H / 2, z: ez + f.dz * H / 2, r: 0.56, minY: f.y - 0.2, maxY: f.y + hh - 0.02 }); P.turn = n; this.lying.at = this.g.time; M.visible = true;
    for (let i = 0; i < 5; i++) { const q = this.g.effects.soften(ex + f.dx * Math.random() * H, f.y + 0.06, ez + f.dz * Math.random() * H, 0x9a8f7c, 0.2, 0.7); q.vel.set((Math.random() - 0.5) * 1.4, 0.25, (Math.random() - 0.5) * 1.4); q.alpha = 0.24; q.grow = 2.8; }
  }
  // While it is on him it is drawn, and throws its shadow, with him (main.js, shadows); it never stands in the way of his sights.
  show(worn) { const l = this.pl.model.root.children[0].layers.mask; for (const c of this.m.children) c.layers.mask = worn ? l : 1; this.m.visible = !((this.pl.fp || this.pl.adsT > 0.3) && this.flip); }
}
