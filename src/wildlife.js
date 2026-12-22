// Wild animals: deer in herds, wild boar, coyotes in the desert, hares everywhere. They graze and wander,
// and bolt from people, vehicles and gunfire; they can be shot. They live in a ring round the player:
// a herd left far behind is quietly moved somewhere out of sight ahead.
// Each kind is drawn as a few instanced meshes (body, neck and head, upper and lower legs), so all of
// them together cost a handful of draw calls.
import * as THREE from 'three';
import { BEASTS, coatMaterial, hareGeometry } from './beasts.js';
import { HALF } from './world.js';

// The kinds. Sizes in metres; every animal faces -z. hip: height of the tops of the legs;
// legs: [x, z] of each (front left, front right, hind left, hind right); L1/L2 upper and lower leg.
const KINDS = {
  deer: {
    biomes: ['forest', 'autumn', 'swamp', 'snow'], herd: [3, 6], walk: 1.1, run: 11, stride: [1.5, 3.6], scare: 30, r: 0.42, hp: 1,
    hip: 0.9, legs: [[-0.12, -0.42], [0.12, -0.42], [-0.12, 0.44], [0.12, 0.44]], L1: 0.42, L2: 0.48, neckAt: [0, 1.08, -0.5], graze: -2.0, look: 0.25,
  },
  boar: {
    biomes: ['forest', 'autumn', 'swamp'], herd: [2, 4], walk: 0.9, run: 7.5, stride: [0.9, 2.2], scare: 22, r: 0.4, hp: 2,
    hip: 0.48, legs: [[-0.11, -0.33], [0.11, -0.33], [-0.11, 0.34], [0.11, 0.34]], L1: 0.23, L2: 0.25, neckAt: [0, 0.62, -0.42], graze: -0.55, look: 0.2,
  },
  coyote: {
    biomes: ['desert'], herd: [1, 3], walk: 1.0, run: 10, stride: [1.1, 2.6], scare: 30, r: 0.3, hp: 1,
    hip: 0.47, legs: [[-0.08, -0.3], [0.08, -0.3], [-0.08, 0.32], [0.08, 0.32]], L1: 0.23, L2: 0.25, neckAt: [0, 0.62, -0.36], graze: -1.5, look: 0.25,
  },
};
const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _h = new THREE.Matrix4(), _r = new THREE.Matrix4(), _k = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _o = new THREE.Vector3();
const TAU = Math.PI * 2;
const WALK = [0, 0.5, 0.75, 0.25], GALLOP = [0.1, 0.2, 0.55, 0.65]; // when each leg swings forward, in a stride

export class Wildlife {
  constructor(game) {
    this.g = game; this.herds = []; this.meshes = {};
    const scene = game.scene, coat = coatMaterial(), mk = (geo, n) => { const m = new THREE.InstancedMesh(geo, coat, n); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
    const plan = { deer: 5, boar: 3, coyote: 3 };
    for (const [id, K] of Object.entries(KINDS)) {
      const cap = plan[id] * K.herd[1];
      const B = BEASTS[id]();
      this.meshes[id] = { body: mk(B.body, cap), neck: mk(B.neck, cap), upF: mk(B.front.up, cap * 2), upH: mk(B.hind.up, cap * 2), lowF: mk(B.front.low, cap * 2), lowH: mk(B.hind.low, cap * 2), ...(B.rack ? { rack: mk(B.rack, cap) } : {}) };
      for (let i = 0; i < plan[id]; i++) this.herds.push(this.herd(id));
    }
    this.hares = mk(hareGeometry(), 16); this.hares.setColorAt(0, _c.set('#ffffff')); // (coloured from the start: it is another shader otherwise)
    for (let i = 0; i < 8; i++) this.herds.push(this.herd('hare'));
    this.tick = 0;
  }
  herd(id) {
    const K = KINDS[id] || { herd: [1, 2], walk: 0.6, run: 9, stride: [0.4, 1.6], scare: 13, r: 0.18, hp: 1, hip: 0.2 };
    const n = K.herd[0] + Math.floor(Math.random() * (K.herd[1] - K.herd[0] + 1));
    return { id, K, on: false, cx: 0, cz: 0, flee: 0, fx: 0, fz: 0, check: Math.random(), members: Array.from({ length: n }, () => ({ x: 0, z: 0, yaw: 0, speed: 0, want: 0, ph: Math.random(), t: 0, head: 0, headTo: 0, dead: false, deadK: 0, hp: K.hp, tx: 0, tz: 0, size: 0.85 + Math.random() * 0.3, bob: 0 })) };
  }

  // a spot for this kind: its country, firm and dry, out of the bases and off the roads' hard shoulders
  spot(h, near, far, behind) {
    const g = this.g, W = g.world, p = g.player.pos, cam = g.camera;
    const fx = -Math.sin(g.player.yaw), fz = -Math.cos(g.player.yaw);
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * TAU, d = near + Math.random() * (far - near), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (behind && (Math.cos(a) * fx + Math.sin(a) * fz) > 0.2 && d < (g.scene.fog ? g.scene.fog.far : 400)) continue;
      if (Math.abs(x) > HALF - 25 || Math.abs(z) > HALF - 25) continue;
      if (h.K.biomes && !h.K.biomes.includes(W.biomeId(x, z))) continue;
      if (!this.ground(x, z)) continue;
      if (W.inBase(x, z, 30)) continue;
      return { x, z };
    }
    return null;
  }
  // can an animal stand here?
  ground(x, z) {
    const W = this.g.world, y = W.heightAt(x, z);
    if (W.inWater(x, z, y) || Math.abs(W.heightAt(x + 1.5, z) - y) > 1.1 || Math.abs(W.heightAt(x, z + 1.5) - y) > 1.1) return false;
    return !this.g.physics.blockedAt(x, z, y + 0.2, 0.35);
  }
  settle(h, at) {
    h.on = true; h.cx = at.x; h.cz = at.z; h.flee = 0;
    for (const m of h.members) {
      for (let k = 0; k < 8; k++) { m.x = at.x + (Math.random() - 0.5) * 10; m.z = at.z + (Math.random() - 0.5) * 10; if (this.ground(m.x, m.z)) break; m.x = at.x; m.z = at.z; }
      m.yaw = m.want = Math.random() * TAU; m.speed = 0; m.clear = true; m.chk = 0; m.t = Math.random() * 5; m.dead = false; m.deadK = 0; m.hp = h.K.hp; m.tint = null; m.head = m.headTo = Math.random() < 0.6 ? 1 : 0;
    }
  }

  // Something made a noise: a shot sends everything that hears it running.
  noise(p, range, loud) {
    for (const h of this.herds) {
      if (!h.on) continue;
      const d = Math.hypot(h.cx - p.x, h.cz - p.z);
      if (d < (loud ? range * 1.4 : range * 0.8)) this.scare(h, p.x, p.z);
    }
  }
  scare(h, x, z) {
    let fx = h.cx - x, fz = h.cz - z; const l = Math.hypot(fx, fz) || 1;
    const a = Math.atan2(fz / l, fx / l) + (Math.random() - 0.5) * 0.8;
    h.fx = Math.cos(a); h.fz = Math.sin(a); h.flee = 6 + Math.random() * 4;
  }

  // A round on its way: the nearest animal it passes through, if any.
  rayHit(o, d, maxT) {
    let best = null;
    for (const h of this.herds) {
      if (!h.on) continue;
      for (const m of h.members) {
        if (m.dead) continue;
        const s = m.size, y = this.g.world.heightAt(m.x, m.z) + (h.id === 'hare' ? 0.17 : h.K.hip * 1.05) * s + m.bob;
        _o.set(m.x, y, m.z).sub(o); const t = _o.dot(d); if (t < 0 || t > maxT) continue;
        const r = h.K.r * s;
        // along the body: two spheres, one at each end of it
        for (const off of h.id === 'hare' ? [0] : [-0.35, 0.3]) {
          const ox = -Math.sin(m.yaw) * off * h.K.hip * 1.4 * s, oz = -Math.cos(m.yaw) * off * h.K.hip * 1.4 * s;
          _o.set(m.x + ox, y, m.z + oz).sub(o); const tt = _o.dot(d);
          if (tt > 0 && tt < maxT && _o.lengthSq() - tt * tt < r * r) { maxT = tt; best = { t: tt, h, m }; }
        }
      }
    }
    return best;
  }
  hit(b, point) {
    const { h, m } = b;
    if (--m.hp <= 0) { m.dead = true; m.speed = 0; }
    this.scare(h, point.x - (h.cx - point.x) * 0.01, point.z - (h.cz - point.z) * 0.01);
    this.scare(h, this.g.player.pos.x, this.g.player.pos.z);
  }

  update(dt) {
    const g = this.g, pl = g.player, p = pl.pos, W = g.world;
    this.tick++;
    // keep the herds round the player: the first time anywhere near, after that out of sight ahead
    for (const h of this.herds) {
      const d = Math.hypot(h.cx - p.x, h.cz - p.z);
      if (!h.on || d > 430) { if ((this.tick + this.herds.indexOf(h)) % 30 === 0) { const at = this.spot(h, h.placed ? 230 : 70, h.placed ? 390 : 330, h.placed); if (at) { this.settle(h, at); h.placed = true; } else h.on = false; } continue; }
      const i = this.herds.indexOf(h); // far off, a quarter as often
      if (d < 170) this.think(h, dt, d); else if (d < 320 && (this.tick + i) % 4 === 0) this.think(h, dt * 4, d);
    }
    this.draw();
  }

  think(h, dt, dist) {
    const g = this.g, pl = g.player, p = pl.pos, K = h.K, W = g.world;
    // what is about: the player (and how much noise he makes), a vehicle, a soldier close by
    if ((h.check -= dt) <= 0) {
      h.check = 0.3;
      const sp = Math.hypot(pl.vel.x, pl.vel.z), range = pl.riding ? K.scare * 2.2 : K.scare * (pl.prone ? 0.3 : pl.crouch ? 0.55 : pl.sprinting ? 1.4 : sp > 1 ? 1 : 0.75);
      if (pl.alive && dist < range + 8) for (const m of h.members) if (!m.dead && Math.hypot(m.x - p.x, m.z - p.z) < range) { this.scare(h, p.x, p.z); break; }
      if (!(h.flee > 0)) for (const b of g.bots) {
        if (!b.alive || b.mode !== 'ground' || Math.abs(b.pos.x - h.cx) > 22 || Math.abs(b.pos.z - h.cz) > 22) continue;
        this.scare(h, b.pos.x, b.pos.z); break;
      }
    }
    h.flee -= dt;
    let sx = 0, sz = 0, n = 0;
    for (const m of h.members) {
      if (m.dead) { m.deadK = Math.min(1, m.deadK + dt * 2.5); m.speed = 0; continue; }
      n++; sx += m.x; sz += m.z;
      let target;
      if (h.flee > 0) {
        // run: the way the herd is going, each a little its own way, round anything in the road
        if (!m.running) { m.running = true; m.want = Math.atan2(-h.fx, -h.fz) + (Math.random() - 0.5) * 0.5; }
        target = K.run * (0.9 + 0.2 * Math.sin(m.ph * 7)) * Math.min(1, h.flee / 1.5 + 0.35);
        if (h.id === 'hare' && Math.random() < dt * 1.5) m.want += (Math.random() - 0.5) * 1.6; // the jink of a hare
        m.headTo = 0;
      } else {
        m.running = false;
        // graze a while, look up, wander a few steps to fresh grass near the others
        if ((m.t -= dt) <= 0) {
          const r = Math.random();
          if (r < 0.45) { m.mode = 'graze'; m.headTo = 1; m.t = 4 + Math.random() * 9; }
          else if (r < 0.65) { m.mode = 'look'; m.headTo = 0; m.t = 2 + Math.random() * 4; }
          else { m.mode = 'walk'; m.headTo = Math.random() < 0.4 ? 0.6 : 0; m.tx = h.cx + (Math.random() - 0.5) * 16; m.tz = h.cz + (Math.random() - 0.5) * 16; m.t = 12; }
        }
        target = 0;
        if (m.mode === 'walk') {
          const dx = m.tx - m.x, dz = m.tz - m.z;
          if (Math.hypot(dx, dz) < 0.8) { m.t = 0; } else { m.want = Math.atan2(-dx, -dz); target = K.walk; }
        }
      }
      // turn, then go; nothing solid, no water
      let dy = m.want - m.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      m.yaw += Math.max(-1, Math.min(1, dy * 4)) * dt * (m.speed > 3 ? 2.5 : 1.6);
      m.speed += (target * Math.max(0, Math.cos(dy)) - m.speed) * (1 - Math.exp(-(target > m.speed ? 2.5 : 4) * dt));
      if (m.speed > 0.05) {
        const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), look = 1.2 + m.speed * 0.35;
        // (the way ahead is looked at five times a second, not every frame)
        if ((m.chk = (m.chk || 0) - dt) <= 0) { m.chk = 0.2; m.clear = this.ground(m.x + fx * look, m.z + fz * look) && Math.abs(m.x + fx * look) < HALF - 20 && Math.abs(m.z + fz * look) < HALF - 20; }
        if (!m.clear) {
          m.want = m.yaw + (m.side || (m.side = Math.random() < 0.5 ? 1 : -1)) * 1.1; if (m.mode === 'walk') m.t = 0;
          m.speed *= 0.9; m.chk = 0;
        } else { m.x += fx * m.speed * dt; m.z += fz * m.speed * dt; m.side = 0; }
      }
      m.head += (m.headTo - m.head) * (1 - Math.exp(-3 * dt));
      // the stride: a walk, or a bounding gallop past a trot
      const len = m.speed > 3 ? K.stride[1] : K.stride[0];
      m.ph = (m.ph + dt * m.speed / (len * m.size)) % 1;
    }
    if (n) { h.cx = sx / n; h.cz = sz / n; }
  }

  // write every animal into its instances
  draw() {
    const g = this.g, W = g.world, cam = g.camera, eye = cam.position, far = Math.min(180, g.scene.fog ? g.scene.fog.far : 180);
    cam.getWorldDirection(_o); const lx = _o.x, lz = _o.z, ll = Math.hypot(lx, lz) || 1;
    const cnt = {}, stags = { n: 0 }; for (const id in this.meshes) cnt[id] = 0; let hn = 0;
    for (const h of this.herds) {
      if (!h.on || Math.hypot(h.cx - eye.x, h.cz - eye.z) > far + 20) continue;
      if (((h.cx - eye.x) * lx + (h.cz - eye.z) * lz) / ll < -25) continue; // behind the camera
      const K = h.K;
      for (const m of h.members) {
        const s = m.size, y = W.heightAt(m.x, m.z), fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw);
        const run = Math.min(1, Math.max(0, (m.speed - 2.5) / 3)), ph = m.ph * TAU;
        if (h.id === 'hare') {
          if (hn >= 16) continue;
          const hop = m.speed > 0.3 ? Math.abs(Math.sin(m.ph * Math.PI)) : 0; m.bob = hop * Math.min(0.35, m.speed * 0.04);
          _q.setFromEuler(_e.set(m.dead ? 0 : (hop - 0.5) * 0.4 * Math.min(1, m.speed), m.yaw, m.dead ? Math.PI / 2 * m.deadK : 0));
          this.hares.setMatrixAt(hn, _m.compose(_p.set(m.x, y + m.bob + (m.dead ? 0.08 * m.deadK : 0), m.z), _q, _s.set(s, s * (1 - hop * 0.12), s)));
          if (!m.tint) { const b = W.biomeId(m.x, m.z); m.tint = b === 'snow' ? '#f2f2ee' : b === 'desert' ? '#b59a74' : '#7f7465'; } // white in the snow
          this.hares.setColorAt(hn, _c.set(m.tint));
          hn++; continue;
        }
        const M = this.meshes[h.id], i = cnt[h.id]++;
        // the body: level with the ground under its front and hind feet, rocking with the gallop
        const L = (K.legs[2][1] - K.legs[0][1]) * s, hf = W.heightAt(m.x + fx * L / 2, m.z + fz * L / 2), hb = W.heightAt(m.x - fx * L / 2, m.z - fz * L / 2);
        const pitch = Math.atan2(hf - hb, L), rock = Math.sin(ph) * 0.09 * run, bob = (run ? Math.abs(Math.cos(ph)) * 0.08 * run : Math.abs(Math.sin(ph * 2)) * 0.012 * Math.min(1, m.speed)) * s;
        m.bob = bob;
        const dk = m.deadK, dd = dk * dk * (3 - 2 * dk);
        _q.setFromEuler(_e.set(pitch * (1 - dd) + rock, m.yaw, 0));
        _b.compose(_p.set(m.x, (hf + hb) / 2 + bob + dd * 0.22 * s * (K.hip / 0.9), m.z), _q, _s.set(s, s, s));
        if (dd > 0) _b.multiply(_r.makeRotationZ(dd * Math.PI / 2)).multiply(_h.makeTranslation(0, -K.hip * 0.62 * dd, 0)); // over on its side
        M.body.setMatrixAt(i, _b);
        // head and neck: down to graze, up to look, stretched out at a run
        const n0 = K.neckAt, nk = m.dead ? 0.4 : m.head * K.graze + run * -0.35 + Math.sin(g.time * 1.3 + m.ph * 9) * 0.04 * (1 - m.head);
        _e.set(nk, m.mode === 'look' && !run ? Math.sin(g.time * 0.6 + m.ph * 5) * K.look * 2 : 0, 0); _q.setFromEuler(_e);
        M.neck.setMatrixAt(i, _m.copy(_b).multiply(_h.makeTranslation(n0[0], n0[1], n0[2])).multiply(_r.makeRotationFromQuaternion(_q)));
        if (M.rack && h.members.indexOf(m) % 4 === 0) M.rack.setMatrixAt(stags.n++, _m); // one stag to every few hinds
        // the legs: each swings through its stride, the lower leg folding as it comes forward
        for (let k = 0; k < 4; k++) {
          const front = k < 2, off = (run > 0.5 ? GALLOP : WALK)[k], a = (m.ph + off) * TAU, go = Math.min(1, m.speed / 1.2);
          const amp = (0.32 + 0.4 * run) * go, swing = m.dead ? (front ? -0.5 : 0.5) * dd : Math.sin(a) * amp;
          const lift = Math.max(0, Math.cos(a)) * go * (0.5 + 0.9 * run);
          const knee = m.dead ? 0.1 : front ? -lift * 1.4 : lift * 1.1 - 0.15;
          const [lx, lz] = K.legs[k];
          _h.copy(_b).multiply(_m.makeTranslation(lx, K.hip, lz)).multiply(_r.makeRotationX(swing + (front ? 0 : -0.12)));
          (front ? M.upF : M.upH).setMatrixAt(i * 2 + (k & 1), _h);
          (front ? M.lowF : M.lowH).setMatrixAt(i * 2 + (k & 1), _m.copy(_h).multiply(_r.makeTranslation(0, -K.L1, 0)).multiply(_k.makeRotationX(knee)));
        }
      }
    }
    // the layers of the coats, only for a kind with one of its own near enough to see them
    for (const id in this.meshes) { const near = this.herds.some((h) => h.on && h.id === id && Math.hypot(h.cx - eye.x, h.cz - eye.z) < 38), M = this.meshes[id]; for (const k in M) M[k].geometry.setDrawRange(0, near ? Infinity : M[k].geometry.userData.bare); }
    this.hares.geometry.setDrawRange(0, this.herds.some((h) => h.on && h.id === 'hare' && Math.hypot(h.cx - eye.x, h.cz - eye.z) < 22) ? Infinity : this.hares.geometry.userData.bare);
    for (const id in this.meshes) { const M = this.meshes[id], c = cnt[id]; M.body.count = M.neck.count = c; for (const k of ['upF', 'upH', 'lowF', 'lowH']) M[k].count = c * 2; if (M.rack) M.rack.count = stags.n; for (const k in M) { M[k].visible = M[k].count > 0; if (M[k].visible) M[k].instanceMatrix.needsUpdate = true; } }
    this.hares.count = hn; this.hares.visible = hn > 0; this.hares.instanceMatrix.needsUpdate = true; if (this.hares.instanceColor) this.hares.instanceColor.needsUpdate = true;
  }
}
