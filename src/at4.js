// The AT4: a rocket launcher, fired from the shoulder and loaded again from the front. Here are the printed skin of its tube, the round it fires, and
// that round's flight. Its shape is in guns.js; what it does where it strikes is what a block of C4 does there (charges.js).
import * as THREE from 'three';
import { bakeGeometry, roomLit, vertexMat } from './merge.js';
import { seeThrough } from './physics.js';

export const TUBE = { r: 0.066, z0: -0.5, z1: 0.88 }; // the bare tube, in the gun's own measures (z: back is plus)
const V = 290, G = 9.81, RANGE = 700;                   // metres a second; and how far it goes before it blows itself up

// ---------------- the tube's skin ----------------
// Wound glass fibre in olive drab, with what is printed on it: read from the left, as whoever carries it does, and so upside down from the right.
const W = 1600, H = 480;
function print() {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), Z = (z) => (z - TUBE.z0) / (TUBE.z1 - TUBE.z0) * W, L = Z(1) - Z(0); let s = 77; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#575438'; x.fillRect(0, 0, W, H);
  // the fibre goes round it in bands, each laid at a slightly different slant and shade
  for (let i = 0; i < 520; i++) { const a = R() * W, w = 1 + R() * 5; x.fillStyle = R() < 0.5 ? `rgba(20,24,10,${0.03 + R() * 0.07})` : `rgba(150,150,105,${0.02 + R() * 0.05})`; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + w, 0); x.lineTo(a + w + 9, H); x.lineTo(a + 9, H); x.fill(); }
  for (const z of [0.33, 0.59]) { x.fillStyle = 'rgba(14,16,8,0.5)'; x.fillRect(Z(z), 0, 3, H); x.fillStyle = 'rgba(170,170,125,0.22)'; x.fillRect(Z(z) + 3, 0, 2, H); }
  const text = (t, z, y, size, o = {}) => { x.font = `${o.w || 700} ${size}px Arial, Helvetica, sans-serif`; x.fillStyle = o.c || '#dedfd0'; x.textAlign = o.a || 'left'; x.textBaseline = 'middle'; x.fillText(t, Z(z), y); };
  const panel = (z0, z1, y0, y1) => { x.fillStyle = '#38432f'; x.fillRect(Z(z0), y0, Z(z1) - Z(z0), y1 - y0); };
  // the yellow band of a live high-explosive round, edged in black
  x.fillStyle = '#17180f'; x.fillRect(Z(-0.206), 0, L * 0.05, H); x.fillStyle = '#d2961c'; x.fillRect(Z(-0.198), 0, L * 0.034, H);
  // how to hold it
  const top = H * 0.15; x.fillStyle = '#14150f'; x.fillRect(Z(-0.472), top, 30, 190); x.save(); x.translate(Z(-0.472) + 16, top + 95); x.rotate(-Math.PI / 2); x.font = '700 19px Arial, Helvetica, sans-serif'; x.fillStyle = '#dedfd0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('M136 (AT4 HEAT)', 0, 0); x.restore();
  panel(-0.43, -0.218, top - 6, top + 206); text('INSTRUCTIONS', -0.324, top + 20, 27, { a: 'center' }); x.fillStyle = '#dedfd0'; x.fillRect(Z(-0.413), top + 37, L * 0.178, 3);
  { const a = Z(-0.366), y = top + 84; x.strokeStyle = x.fillStyle = '#dedfd0'; x.lineWidth = 4; x.lineCap = x.lineJoin = 'round'; const line = (...p) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
    x.strokeRect(a - 10, y - 8, 118, 15); line(a - 10, y - 13, a - 10, y + 12); line(a + 108, y - 13, a + 108, y + 12); x.beginPath(); x.arc(a + 66, y - 17, 11, 0, 7); x.stroke(); line(a + 58, y + 10, a + 48, y + 34, a + 84, y + 62, a + 96, y + 62); line(a + 74, y + 10, a + 86, y + 34, a + 84, y + 62); line(a + 58, y + 14, a + 28, y + 30, a + 26, y + 12); line(a + 62, y + 20, a + 44, y + 30, a + 42, y + 12); }
  text('FIRE LIKE THIS', -0.324, top + 176, 25, { a: 'center' });
  // what to do, step by step
  panel(-0.143, 0.068, top - 6, top + 206);
  [['CHECK MUZZLE COVER FOR DAMAGE', 11], ['IF DAMAGED CHECK FOR OBJECTS IN TUBE', 11], ['FOLD OUT SHOULDER STOP', 11], ['RELEASE SIGHTS', 11], ['1. PULL SAFETY PIN', 14], ['2. COCK FIRING MECHANISM', 14], ['3. AIM. SET RANGE IF KNOWN OR', 14], ['    MORE THAN 250 METERS', 14], ['4. PUSH SAFETY AND HOLD', 14], ['5. FIRE BY PUSHING TRIGGER', 14]].reduce((y, [t, n]) => { text(t, -0.136, y + n / 2, n); return y + n + 7; }, top + 6);
  text('SAFE', 0.235, H * 0.62, 27); text('\u25B2 COCKED', 0.225, H * 0.5, 24); text('1 SAFETY PIN', 0.36, H * 0.66, 22); text('LAUNCHER AND CTG 84 MM HEAT M136', 0.36, H * 0.73, 17); text('LOT SBE-07K014-118    DOM 0911', 0.36, H * 0.775, 15);
  text('SAFE', 0.12, H * 0.32, 24); text('2 COCKED', 0.24, H * 0.32, 24); text('1 SAFETY FORK', 0.36, H * 0.24, 22); text('LAUNCHER AND CTG 84 MM HEAT M136', 0.36, H * 0.17, 15);
  // the danger area behind it
  for (const y of [H * 0.17, H * 0.56]) {
    const a = Z(0.62), w = L * 0.215, h = 120; x.fillStyle = '#d6d7c8'; x.fillRect(a, y, w, h); x.fillStyle = '#22352a'; x.fillRect(a + 4, y + 4, w - 8, h - 8); x.fillStyle = '#d6d7c8'; x.beginPath(); x.moveTo(a + 46, y + 60); x.lineTo(a + w - 14, y + 14); x.lineTo(a + w - 14, y + h - 14); x.fill(); x.fillRect(a + 14, y + 55, 34, 10);
    x.fillStyle = '#22352a'; x.font = '700 21px Arial, Helvetica, sans-serif'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText('DANGER', a + w - 20, y + 50); x.font = '700 15px Arial, Helvetica, sans-serif'; x.fillText('BACKBLAST', a + w - 20, y + 73); text('From above', 0.725, y + h + 14, 17, { a: 'center' });
  }
  // handled: rubbed bare and dirty here and there
  for (let i = 0; i < 260; i++) { const a = R() * W, b = R() * H, l = 4 + R() ** 3 * 60; x.strokeStyle = R() < 0.6 ? `rgba(178,176,140,${0.08 + R() * 0.25})` : `rgba(18,18,10,${0.1 + R() * 0.25})`; x.lineWidth = 0.6 + R() * 1.3; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (R() - 0.3) * l, b + (R() - 0.5) * l * 0.5); x.stroke(); }
  for (let i = 0; i < 46; i++) { const a = R() * W, b = R() * H, r = 14 + R() * 60, q = x.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, `rgba(34,28,16,${0.08 + R() * 0.16})`); q.addColorStop(1, 'rgba(34,28,16,0)'); x.fillStyle = q; x.fillRect(a - r, b - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let map = null; const skins = [];
// near: his own, seen over the sights
export function tubeSkin(near) {
  const i = near ? 1 : 0; if (skins[i]) return skins[i].clone(); map = map || print();
  const len = TUBE.z1 - TUBE.z0, geo = new THREE.CylinderGeometry(TUBE.r, TUBE.r, len, near ? 48 : 22, 1, true).rotateX(Math.PI / 2).translate(0, 0, (TUBE.z0 + TUBE.z1) / 2), U = geo.attributes.uv; for (let k = 0; k < U.count; k++) U.setXY(k, U.getY(k), 1 - U.getX(k)); // (the seam runs along underneath)
  const m = new THREE.Mesh(geo, near ? new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0 }) : roomLit(new THREE.MeshPhongMaterial({ map, shininess: 24, specular: 0x22241c }))); m.name = 'tube'; skins[i] = m; return m.clone();
}

// ---------------- the round ----------------
// Life size: a spike of a nose, the cone of the charge, the body with its bands, the tail and its six fins folded out. Nose towards -z.
// (folded: its fins laid along the tail, as it goes into the tube)
let geo = null;
export function roundModel(folded) {
  const g = new THREE.Group(), mat = (c) => new THREE.MeshBasicMaterial({ color: c }), turn = (pts, c) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(r, z)), 18).rotateX(Math.PI / 2), mat(c)); g.add(m); };
  turn([[-0.23, 0], [-0.23, 0.009], [-0.2, 0.012]], '#17181a'); turn([[-0.2, 0.012], [-0.15, 0.021], [-0.09, 0.034], [-0.03, 0.0415]], '#33373c'); turn([[-0.03, 0.0415], [0.0, 0.042], [0.022, 0.042]], '#6d7064'); turn([[0.022, 0.0424], [0.034, 0.0424]], '#c98f1a'); turn([[0.034, 0.042], [0.05, 0.042]], '#6d7064'); turn([[0.05, 0.0424], [0.056, 0.0424]], '#d9d9cf');
  turn([[0.056, 0.042], [0.07, 0.04], [0.1, 0.022], [0.12, 0.013]], '#6d7064'); turn([[0.12, 0.013], [0.15, 0.013], [0.152, 0.021], [0.185, 0.021], [0.19, 0.016], [0.2, 0]], '#1c1d1f');
  if (folded) { for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.0022, 0.085), mat('#8f928f')), h = new THREE.Group(); f.position.set(0, 0.0245, 0.165); h.rotation.z = i * Math.PI / 3; h.add(f); g.add(h); } return g; }
  for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.115, 0.0022), mat('#8f928f')), h = new THREE.Group(); f.position.y = 0.072; f.rotation.y = 0.35; h.position.z = 0.176; h.rotation.set(-0.32, 0, i * Math.PI / 3, 'ZXY'); h.add(f); g.add(h); }
  return g;
}
export const roundGeo = () => geo || (geo = bakeGeometry(roundModel(false)));

const _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _r = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, -1), R = Math.random;
export class Rockets {
  constructor(game) {
    this.g = game; this.list = []; this.idle = [];
    this.make(); // (one ready beforehand, so that the first shot does not stall)
  }
  make() { const m = new THREE.Mesh(roundGeo(), vertexMat); m.name = 'rocket'; m.frustumCulled = false; m.visible = false; this.g.scene.add(m); this.idle.push(m); return m; }

  // What a line from o meets first: as C4 does (charges.js), but going through leaves, wire and glass like any round
  cast(o, d, len, start, past) {
    const P = this.g.physics; return this.g.campaign.c4.cast(o, d, len, () => { for (;;) { const h = P.roundcast(o, d, len, start, past); if (!h || !h.c || h.c.kind !== 'vehicle') return h; past.push(h.c); } }, true);
  }
  water(o, d, len) {
    const T = this.g.world, at = (t) => { _r.copy(o).addScaledVector(d, t); return _r.y - T.waterLevel(_r.x, _r.z, _r.y + 0.5); }; if (d.y >= 0 || at(len) >= 0 || at(0) < 0) return null; let a = 0, b = len; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (at(m) < 0) b = m; else a = m; } return b;
  }

  // Off it goes: from o along d, for whatever lies under the dot, held as far over it as the range asks
  fire(pl, o, d) {
    const g = this.g, h = this.cast(o, d, 420, o, []), far = h ? h.t : 420, dir = _d.copy(d); dir.y += G * far / (2 * V * V); dir.normalize();
    const mz = pl.muzzle(new THREE.Vector3()); if (pl.fp) mz.copy(g.camera.position).addScaledVector(d, 0.9).add(_a.set(0.06, -0.12, 0).applyQuaternion(g.camera.quaternion));
    const m = this.idle.pop() || (this.make(), this.idle.pop()); m.visible = true; this.list.push({ m, pos: o.clone(), start: o.clone(), vel: dir.clone().multiplyScalar(V), off: mz.clone().sub(o), past: [], gone: 0, roll: 0, by: pl });
    this.blast(pl, mz, d); g.audio.at4(); g.campaign.noise(pl.pos, 150, true); for (const b of g.bots) b.sawLaunch(pl.pos); if (g.tod && g.tod.night) g.campaign.muzzleLight(mz);
  }
  // As much goes out at the back as at the front: flame, white smoke, the dust off the ground. Nobody ought to stand there.
  blast(pl, mz, d) {
    const g = this.g, B = g.effects.blasts, back = new THREE.Vector3().copy(mz).addScaledVector(d, pl.fp ? -1.7 : -0.98), y = g.physics.groundAt(back.x, back.z, back.y, 0.05), low = back.y - y, side = _a.crossVectors(d, UP).normalize().clone(), up = _b.crossVectors(side, d).clone();
    const way = (v, wide) => { const a = R() * 6.283, w = R() * wide * v; return [-d.x * v + side.x * Math.cos(a) * w + up.x * Math.sin(a) * w, -d.y * v + up.y * Math.sin(a) * w, -d.z * v + side.z * Math.cos(a) * w + up.z * Math.sin(a) * w]; };
    B.heap(back, 9, 0.1, 0.1, 0.1, { s0: 0.22, s1: 2, rate: 3.2, rise: 0.35, d0: 4.6, d1: 1.2, a: 0.42, tint: [0.8, 0.79, 0.76] }, (i) => ({ v: way(9 + i * 2.2, 0.24), late: i * 0.006, life: 0.8 + R() * 0.9, heat: i < 4 ? 2 : 0, tau: 0.05, s1: 1.2 + i * 0.16 }));
    B.heap(mz, 5, 0.1, 0.1, 0.1, { s0: 0.18, s1: 1.1, rate: 4, rise: 0.4, d0: 5, d1: 1.2, a: 0.34, tint: [0.8, 0.79, 0.76] }, (i) => ({ v: way(-(3 + i * 1.6), 0.3), life: 0.5 + R() * 0.5, heat: i < 2 ? 1.6 : 0, tau: 0.04 }));
    if (low < 2.2 && g.world.waterLevel(back.x, back.z, y) < y) { const c = new THREE.Color(g.world.groundTint(back.x, back.z)).multiplyScalar(1.8); B.heap(back.clone().setY(y + 0.2), 7, 0.6, 0.1, 0.6, { s0: 0.5, s1: 2.4, rate: 2.4, rise: 0.3, d0: 3, d1: 1.3, a: 0.45, hug: true, tint: [c.r, c.g, c.b] }, () => { const v = way(7 + R() * 6, 0.5); return { v: [v[0], 0.4 + R() * 0.7, v[2]], life: 1.4 + R() * 1.3 }; }); }
    g.effects.flash(pl, 1.7);
    for (const a of [...g.actors]) { if (a === pl || a.mate || !a.alive || a.mode !== 'ground') continue; a.chest(_a).sub(back); const l = _a.length(); if (l > 5.5 || _a.dot(d) > -l * 0.8 || g.physics.raycast(back, _b.copy(_a).divideScalar(l || 1), l - 0.3, seeThrough, false)) continue; a.takeDamage(Math.round(220 * (1 - l / 7)), pl, false, back, 'blast'); }
  }

  update(dt) {
    for (const r of [...this.list]) {
      const len = r.vel.length() * dt, d = _d.copy(r.vel).normalize().clone(), hit = this.cast(r.pos, d, len, r.start, r.past), w = this.water(r.pos, d, hit ? hit.t : len), was = r.gone;
      if (w !== null || hit || r.gone > RANGE) { this.end(r, w !== null ? null : hit, w !== null ? r.pos.clone().addScaledVector(d, w) : r.pos); continue; }
      r.pos.addScaledVector(d, len); r.vel.y -= G * dt; r.gone += len; r.roll += dt * 40; const k = Math.exp(-r.gone / 14);
      r.m.position.copy(r.pos).addScaledVector(r.off, k); r.m.quaternion.setFromUnitVectors(AHEAD, d); r.m.rotateZ(r.roll);
      // a thin grey thread is left hanging where it went
      if (r.gone < 160) for (let i = 0; i < 3; i++) { const t = was + len * (i + R()) / 3; if (t < 3) continue; _a.copy(r.pos).addScaledVector(d, t - r.gone).addScaledVector(r.off, Math.exp(-t / 14)); const s = this.g.effects.soften(_a.x, _a.y, _a.z, 0xb9b7b0, 0.22 + R() * 0.12, 0.8 + R() * 0.5); s.alpha = 0.26; s.grow = 1.4; s.rise = 0.15; }
    }
  }
  end(r, hit, at) {
    const g = this.g; this.list.splice(this.list.indexOf(r), 1); r.m.visible = false; this.idle.push(r.m);
    if (hit) { g.campaign.c4.blow({ pos: hit.point, n: hit.normal, host: hit.host }, { dig: true }); return; }
    const lv = g.world.waterLevel(at.x, at.z, at.y + 0.5); if (at.y > lv + 0.5) { g.campaign.explode(at.clone(), 9, 280); return; } // (at the end of its reach, in the air)
    const p = at.clone().setY(lv); g.effects.waterspout(p, 0.6); g.audio.splash(p, 1); g.campaign.explode(p, 9, 280); for (const v of g.campaign.vehicles) if (v.boat && !v.dead && v.pos.distanceTo(p) < 5) v.wreck(p); for (const m of g.mines.near(p.x, p.z, 7)) g.mines.blow(m);
  }
  clear() { for (const r of this.list) { r.m.visible = false; this.idle.push(r.m); } this.list.length = 0; }
}