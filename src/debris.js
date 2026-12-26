// Things blown up come apart. The model itself is cut into chunks (its triangles, sorted into a grid
// sized so a truck or a radar makes a few dozen pieces), charred, and thrown out from the blast: they
// tumble, some trail fire and smoke, bounce, and are gone, each in a puff of its own, while the smoke of the blast
// is still in the air. When it has cleared nothing is left: no wreckage, no stump (but for aircraft: hulk.js). The blast itself
// is a big one: a fireball, a column of smoke, and a cook-off or two in the moments after.
import * as THREE from 'three';
import { vertexMat } from './merge.js';
import { fullCount } from './lod.js';

let D = null; // the one instance, set up by the game
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();
const CHAR = new THREE.Color('#1c1a18');

export class Debris {
  constructor(game) { this.g = game; this.list = []; this.later = []; D = this; }

  // obj: the Object3D to blow apart (its visible meshes); at: the centre of the blast (world)
  shatter(obj, at, o = {}) {
    if (o.quiet) return; // blown in an earlier session: there is nothing left of it
    obj.updateWorldMatrix(true, true);
    const P = [], N = [], C = [];
    obj.traverse((m) => {
      if (!m.isMesh || !m.visible || !m.geometry || m.isInstancedMesh) return;
      const geo = m.geometry, pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color, idx = geo.index;
      if (!pos || !nor) return;
      const base = !col && m.material && m.material.color ? m.material.color : null, grey = base ? [base.r, base.g, base.b] : [0.12, 0.12, 0.12];
      _m3.getNormalMatrix(m.matrixWorld);
      // (each corner is worked out once, however many triangles meet there; and of a shape that has simpler ones, one no more than 35 mm off will do for wreckage, charred and tumbling in the fire)
      let u = null; for (const l of geo.userData.lods || []) if (!u || l.err <= 0.035) u = l;
      const from = u ? u.start : 0, n = u ? u.count : fullCount(geo), at = new Int32Array(pos.count).fill(-1), V = []; let c = 0;
      for (let i = from; i < from + n; i++) {
        const k = idx ? idx.getX(i) : i; let j = at[k];
        if (j < 0) {
          j = at[k] = c++ * 9; _v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld); _n.fromBufferAttribute(nor, k).applyMatrix3(_m3).normalize(); V.push(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z);
          if (col) V.push(col.getX(k), col.getY(k), col.getZ(k)); else V.push(grey[0], grey[1], grey[2]);
        }
        P.push(V[j], V[j + 1], V[j + 2]); N.push(V[j + 3], V[j + 4], V[j + 5]); C.push(V[j + 6], V[j + 7], V[j + 8]);
      }
    });
    if (!P.length) return;
    // a wall or a roof is a few huge triangles: broken up, longest edge first, so that no sheet of it flies off whole
    for (let i = 0; i < P.length && P.length < 200000;) {
      const ax = P[i], ay = P[i + 1], az = P[i + 2], bx = P[i + 3], by = P[i + 4], bz = P[i + 5], gx = P[i + 6], gy = P[i + 7], gz = P[i + 8];
      const l0 = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2, l1 = (bx - gx) ** 2 + (by - gy) ** 2 + (bz - gz) ** 2, l2 = (gx - ax) ** 2 + (gy - ay) ** 2 + (gz - az) ** 2, m = Math.max(l0, l1, l2); if (m < 1.1) { i += 9; continue; }
      const a = m === l0 ? 0 : m === l1 ? 3 : 6, b = (a + 3) % 9, c = (a + 6) % 9;
      for (const A of [P, N, C]) { const q = i + b, z = i + c, b0 = A[q], b1 = A[q + 1], b2 = A[q + 2], m0 = (A[i + a] + b0) / 2, m1 = (A[i + a + 1] + b1) / 2, m2 = (A[i + a + 2] + b2) / 2; A[q] = m0; A[q + 1] = m1; A[q + 2] = m2; A.push(m0, m1, m2, b0, b1, b2, A[z], A[z + 1], A[z + 2]); }
    }
    const tris = P.length / 9;
    // the ground under it, and its size, set the grid
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
    const keep = y0 + (o.keep ?? 0.45), want = o.pieces || 34;
    let cs = Math.max(0.35, Math.cbrt(((x1 - x0) * (y1 - y0) * (z1 - z0)) / want));
    let cells;
    for (let tries = 0; tries < 4; tries++) {
      cells = new Map();
      for (let t = 0; t < tris; t++) {
        const j = t * 9, cx = (P[j] + P[j + 3] + P[j + 6]) / 3, cy = (P[j + 1] + P[j + 4] + P[j + 7]) / 3, cz = (P[j + 2] + P[j + 5] + P[j + 8]) / 3;
        const key = cy < keep ? 'keep' : (Math.floor((cx - x0) / cs) * 512 + Math.floor((cy - y0) / cs)) * 512 + Math.floor((cz - z0) / cs);
        let a = cells.get(key); if (!a) cells.set(key, (a = [])); a.push(t);
      }
      if (cells.size <= want * 1.8) break;
      cs *= 1.35;
    }
    const g = this.g, force = o.force ?? 1;
    for (const [key, ts] of cells) {
      // the piece's own geometry, about its own middle so it can tumble
      let mx = 0, my = 0, mz = 0;
      for (const t of ts) for (let k = 0; k < 3; k++) { const j = t * 9 + k * 3; mx += P[j]; my += P[j + 1]; mz += P[j + 2]; }
      const nv = ts.length * 3; mx /= nv; my /= nv; mz /= nv;
      const pa = new Float32Array(nv * 3), na = new Float32Array(nv * 3), ca = new Float32Array(nv * 3);
      const burn = key === 'keep' ? 0.7 : 0.15 + Math.random() * 0.45; // scorched, not painted black: most keep their colour
      const cr = CHAR.r * burn, cg = CHAR.g * burn, cb = CHAR.b * burn, left = 1 - burn;
      ts.forEach((t, i) => {
        for (let k = 0; k < 9; k++) {
          const j = t * 9 + k, o3 = i * 9 + k, axis = k % 3;
          pa[o3] = P[j] - (axis === 0 ? mx : axis === 1 ? my : mz); na[o3] = N[j];
        }
        for (let k = 0; k < 3; k++) { const j = t * 9 + k * 3; const q = i * 9 + k * 3; ca[q] = C[j] * left + cr; ca[q + 1] = C[j + 1] * left + cg; ca[q + 2] = C[j + 2] * left + cb; }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pa, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(na, 3)); geo.setAttribute('color', new THREE.BufferAttribute(ca, 3));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, vertexMat); mesh.position.set(mx, my, mz); mesh.castShadow = ts.length > 6; mesh.receiveShadow = true;
      g.scene.add(mesh);
      if (key === 'keep') { this.list.push({ mesh, rest: true, t: 0, life: 2.6, size: geo.boundingSphere.radius, at: mesh.position.y }); continue; }
      // thrown out from the blast, harder the nearer and the lighter
      const dx = mx - at.x, dy = my - at.y, dz = mz - at.z, d = Math.hypot(dx, dy, dz) || 1, size = geo.boundingSphere.radius;
      const sp = (7 + Math.random() * 11) * force / Math.max(0.6, Math.sqrt(size * 1.6)) * (1.3 - Math.min(0.6, d / 12));
      const vel = new THREE.Vector3(dx / d * sp + (Math.random() - 0.5) * 4, Math.abs(dy / d) * sp * 0.6 + 5 + Math.random() * 9 * force, dz / d * sp + (Math.random() - 0.5) * 4);
      const spin = new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14).multiplyScalar(1 / Math.max(0.5, size));
      this.list.push({ mesh, vel, spin, rest: false, t: 0, life: 2.4 + Math.random() * 2.2, size, fire: Math.random() < 0.35 ? 1.5 + Math.random() * 3 : 0, smokeT: 0, bounces: 0 });
    }
    while (this.list.length > 220) this.drop(0);
    if (o.boom !== false) this.boom(at, (x1 - x0 + z1 - z0) / 2, y1 - y0, o);
  }

  // the blast that goes with it: bigger than a grenade's, a pillar of smoke, and cook-offs after
  boom(at, span, height, o) {
    const g = this.g, E = g.effects, k = Math.min(2.6, 1.1 + span * 0.18), R = () => Math.random() - 0.5;
    E.explosion(at, k); E.explosion(_v.copy(at).setY(at.y + height * 0.5), k * 0.8);
    // the fireball: a rolling ball of flame that swells and climbs for a second and more
    for (let i = 0; i < 26; i++) {
      const s = E.soften(at.x + R() * span * 0.6, at.y + Math.random() * height, at.z + R() * span * 0.6, [0xfff0b0, 0xffc860, 0xf59a34, 0xe0702a, 0xb8501c][i % 5], (2.2 + Math.random() * 2.2) * k * 0.8, 0.8 + Math.random() * 0.8);
      s.vel.set(R() * 7, 3 + Math.random() * 7, R() * 7); s.grow = 1.8; s.alpha = 0.95; s.drag = 2.2; s.rise = 2.5; s.fire = true;
    }
    // and the column of black smoke it leaves, climbing and spreading (once the flames have shown)
    this.later.push({ t: 0.5, fn: () => { for (let i = 0; i < 30; i++) {
      const s = E.soften(at.x + R() * span * 0.5, at.y + height * 0.5 + Math.random() * 4, at.z + R() * span * 0.5, [0x1e1c1a, 0x2c2926, 0x3a3631][i % 3], (2.4 + Math.random() * 2.4) * k * 0.7, 4 + Math.random() * 4);
      s.vel.set(R() * 3, 4 + Math.random() * 6, R() * 3); s.grow = 3.2; s.alpha = 0.62; s.drag = 0.7; s.rise = 2.2;
    } } });
    const n = o.cookoffs ?? 2;
    for (let i = 0; i < n; i++) this.later.push({ t: 0.35 + Math.random() * 1.6 + i * 0.4, p: new THREE.Vector3(at.x + (Math.random() - 0.5) * span, at.y + Math.random() * height * 0.6, at.z + (Math.random() - 0.5) * span), k: k * (0.45 + Math.random() * 0.3), sound: i === 0 });
    const C = g.campaign;
    if (C && C.burning) for (let i = 0; i < 2; i++) C.burning.push({ p: new THREE.Vector3(at.x + (Math.random() - 0.5) * span * 0.6, at.y - 0.6, at.z + (Math.random() - 0.5) * span * 0.6), until: g.time + 5 + i * 1.5, t: 0 });
  }

  drop(i) { if (i < 0) return; const p = this.list[i]; p.mesh.removeFromParent(); p.mesh.geometry.dispose(); this.list.splice(i, 1); }

  update(dt) {
    const g = this.g, E = g.effects;
    for (let i = this.later.length - 1; i >= 0; i--) {
      const l = this.later[i]; if ((l.t -= dt) > 0) continue;
      if (l.fn) l.fn(); else { E.explosion(l.p, l.k); if (l.sound) g.audio.explosion(l.p); }
      this.later.splice(i, 1);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i], m = p.mesh;
      p.t += dt;
      if (p.t > p.life) { // consumed: a breath of smoke over it, and it dwindles to nothing inside that
        if (!p.going) { p.going = true; for (let n = 0; n < (p.size > 0.9 ? 3 : 1); n++) { const q = E.soften(m.position.x + (Math.random() - 0.5) * p.size, m.position.y + 0.1, m.position.z + (Math.random() - 0.5) * p.size, 0x35312d, 0.7 + p.size * 0.9, 1.8); q.grow = 2.4; q.alpha = 0.5; q.rise = 0.9; } }
        const k = Math.max(0, 1 - (p.t - p.life) / 0.9); if (k <= 0) { this.drop(i); continue; }
        m.scale.setScalar(k * (2 - k)); if (p.rest) m.position.y -= dt * p.size * 0.35;
      }
      if (p.fire > 0 && (p.smokeT -= dt) <= 0) {
        p.smokeT = 0.07; p.fire -= 0.07 * (p.rest ? 0.5 : 1);
        const s = E.soften(m.position.x, m.position.y, m.position.z, Math.random() < 0.5 ? 0xf08a2c : 0xffb84e, 0.35 + Math.random() * 0.35, 0.25);
        s.fire = true; s.alpha = 0.9; s.rise = 0.6;
        if (Math.random() < 0.5) { const q = E.soften(m.position.x, m.position.y, m.position.z, 0x2e2b28, 0.5 + Math.random() * 0.4, 1.6); q.grow = 2.6; q.alpha = 0.45; q.rise = 1.2; }
      }
      if (p.rest) continue;
      p.vel.y -= 18 * dt; p.vel.multiplyScalar(1 - dt * 0.15);
      m.position.addScaledVector(p.vel, dt);
      m.rotation.x += p.spin.x * dt; m.rotation.y += p.spin.y * dt; m.rotation.z += p.spin.z * dt;
      if (p.vel.y < 0) {
        const floor = g.physics.groundAt(m.position.x, m.position.z, m.position.y + 0.6, 0.05) + p.size * 0.25;
        if (m.position.y < floor) {
          m.position.y = floor;
          if (p.vel.y < -4 && p.bounces < 2) { p.bounces++; p.vel.y *= -0.28; p.vel.x *= 0.5; p.vel.z *= 0.5; p.spin.multiplyScalar(0.5); g.effects.burst(m.position, null, 0x5a5048, 3, 2); }
          else { p.rest = true; }
        }
      }
      if (p.t > 12) p.rest = true; // lost somewhere: stop simulating it
    }
  }
}

// blow an object apart (no-op until the game has made the instance)
export function shatter(obj, at, o) { if (D) D.shatter(obj, at, o); }
