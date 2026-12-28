// Tracers, muzzle flashes, debris, smoke and bullet holes (all pooled).
import * as THREE from 'three';
import { SHINE } from './look.js';
import { noiseMap } from './surface.js';
import { printMesh } from './bootprint.js';
import { Splashes } from './splash.js';
import { Smoke } from './smoke.js';

const _d = new THREE.Vector3(), _s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), _one = new THREE.Vector3(1, 1, 1), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(); const _e0 = new THREE.Euler();
const _sv = new THREE.Vector3(), _ss = new THREE.Vector3(), _tc = new THREE.Color(), _tc2 = new THREE.Color();
const _m2 = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);

const SOFT = 420, THICK = 220; // puffs for everything; and those kept for the big slow clouds, so that a hail of small ones never cuts them short

// Four pools of blood, drawn once: a field of overlapping blobs (one big body, lobes pushing out of its
// edge, a few drops off to the side) cut at a level, so the edge comes out rounded and irregular. The
// colour runs from near-black where it is deep to a brighter, thinner red at the rim.
function bloodTexture() {
  const N = 256, S = N * 2, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d'), img = x.createImageData(S, S), D = img.data;
  let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 4; t++) {
    const ox = (t & 1) * N, oy = (1 - (t >> 1)) * N, balls = [];
    // the body of it: a few overlapping pools that ran together, not one round one
    const core = 2 + Math.floor(R() * 3);
    for (let i = 0; i < core; i++) { const a = R() * 6.283, d = i ? 0.05 + R() * 0.1 : 0; balls.push([0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, (i ? 0.08 : 0.12) + R() * 0.05]); }
    // small lobes all round the edge, and a few runs that crept further over the ground
    const lobes = 14 + Math.floor(R() * 8);
    for (let i = 0; i < lobes; i++) {
      const a = R() * 6.283, d = 0.14 + R() * 0.1, r = 0.018 + R() * 0.04; balls.push([0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, r]);
      if (R() < 0.25) for (let k = 1; k < 5; k++) balls.push([0.5 + Math.cos(a + k * 0.04) * (d + k * r * 0.8), 0.5 + Math.sin(a + k * 0.04) * (d + k * r * 0.8), r * (1 - k * 0.17)]);
    }
    for (let i = 0; i < 7; i++) { const a = R() * 6.283, d = 0.33 + R() * 0.12; balls.push([0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, 0.007 + R() * 0.014]); }
    const n = balls.length, DX = new Float64Array(N * n), DY = new Float64Array(N * n), RR = Float64Array.from(balls, (b) => b[2] * b[2]); // (the sums, done once for each row and column)
    for (let q = 0; q < N; q++) for (let k = 0; k < n; k++) { DX[q * n + k] = ((q + 0.5) / N - balls[k][0]) ** 2; DY[q * n + k] = ((q + 0.5) / N - balls[k][1]) ** 2; }
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const u = (px + 0.5) / N, v = (py + 0.5) / N;
      let f = 0;
      for (let k = 0, i = px * n, j = py * n; k < n; k++) f += RR[k] / (DX[i + k] + DY[j + k] + 1e-6);
      // a crisp edge (a pixel or two of anti-aliasing), a thin darker rim where it has started to dry,
      // and a faint mottling over the rest
      const edge = Math.min(1, Math.max(0, (f - 1) / 0.06)), rim = Math.max(0, 1 - (f - 1) / 0.35), mot = 0.96 + 0.04 * Math.sin(u * 9 + Math.sin(v * 7) * 2) * Math.sin(v * 8 + Math.sin(u * 6) * 2);
      const o = ((oy + py) * S + ox + px) * 4, c = mot * (1 - 0.5 * rim);
      D[o] = 74 * c; D[o + 1] = 5 * c; D[o + 2] = 5 * c; D[o + 3] = edge * 238;
    }
  }
  x.putImageData(img, 0, 0);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return tx;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    const tg = new THREE.BoxGeometry(1, 1, 1); tg.translate(0, 0, 0.5);
    // faint bullet trails: plain blending so they never glow
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xd8cdb0, transparent: true, opacity: 0.35, depthWrite: false });
    this.tracers = [];
    // spent brass: a small pool of casings thrown out of the ejection port, which tumble, bounce once and lie where
    // they land for a good while (see casing / updateCasings)
    const cg = new THREE.CylinderGeometry(0.0056, 0.0056, 0.03, 6); cg.rotateX(Math.PI / 2);
    this.casM = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: '#c9a253', metalness: 0.85, roughness: 0.32 }), 56);
    this.casM.frustumCulled = false; this.casM.count = 0; scene.add(this.casM);
    this.cas = []; this.casI = 0; this.casRing = -9;
    // boot prints in snow: a trail behind the player that lasts a few minutes and that guards can read
    // (see print, updatePrints; soldier.js lookForTracks; what one looks like: bootprint.js)
    this.prM = printMesh(220); scene.add(this.prM);
    this.prints = []; this.prI = 0; this.prDirty = 0; this.prN = 0;
    for (let i = 0; i < 60; i++) {
      const m = new THREE.Mesh(tg, this.tracerMat); m.visible = false; m.frustumCulled = false; scene.add(m);
      this.tracers.push({ mesh: m, from: new THREE.Vector3(), dir: new THREE.Vector3(), dist: 0, t: 0, active: false });
    }
    this.ti = 0;
    // the streaks of rounds in flight, placed afresh every frame (see updateRounds in weapons.js)
    this.tracerHot = new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.9, depthWrite: false, ...SHINE });
    this.streaks = [];
    for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(tg, this.tracerMat); m.visible = false; m.frustumCulled = false; scene.add(m); this.streaks.push(m); }
    this.sn = 0;

    const pg = new THREE.TetrahedronGeometry(0.05);
    this.particles = [];
    const N = 640;
    for (let i = 0; i < N; i++) this.particles.push({ pos: new THREE.Vector3(), color: new THREE.Color(), size: 1, vel: new THREE.Vector3(), life: 0, max: 1 });
    // all particles are one instanced draw call
    this.bits = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({ color: 0xffffff }), N);
    this.bits.setColorAt(0, new THREE.Color());
    this.bits.frustumCulled = false; this.bits.visible = false; scene.add(this.bits);
    // sparks: glowing, so they show as well by night (unlit, and not dimmed by the tone map)
    this.sparks = []; for (let i = 0; i < 80; i++) this.sparks.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, max: 1, size: 1 });
    this.sparkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), new THREE.MeshBasicMaterial({ color: 0xffc86a, toneMapped: false }), 80);
    this.sparkMesh.frustumCulled = false; this.sparkMesh.visible = false; scene.add(this.sparkMesh); this.ski = 0;
    this.pi = 0;

    // smoke, dust, fire and blood: soft round sprites that swell and fade, one draw call
    const M = SOFT + THICK;
    this.soft = []; for (let i = 0; i < M; i++) this.soft.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), color: new THREE.Color(), size: 1, grow: 1, life: 0, max: 1, rise: 0, alpha: 1, roll: 0, d: 0 });
    this.si = this.bi = 0;
    const q = new THREE.PlaneGeometry(1, 1), sg = new THREE.InstancedBufferGeometry();
    sg.index = q.index; sg.setAttribute('position', q.attributes.position); sg.setAttribute('uv', q.attributes.uv);
    const attr = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(M * 4), 4); a.setUsage(THREE.DynamicDrawUsage); sg.setAttribute(k, a); return a; };
    this.softA = attr('place'); this.softB = attr('tint'); this.softC = attr('spin');
    this.puffs = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uNoise: { value: noiseMap } },
      vertexShader: `attribute vec4 place; attribute vec4 tint; attribute vec4 spin; varying vec2 vQ; varying vec4 vT; varying float vS;
        void main() {
          vQ = uv * 2.0 - 1.0; vT = tint; vS = spin.x;
          vec4 mv = viewMatrix * vec4(place.xyz, 1.0);
          float a = vS * 6.28 + spin.y; mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * place.w;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D uNoise; varying vec2 vQ; varying vec4 vT; varying float vS;
        void main() {
          float n = texture2D(uNoise, vQ * 0.13 + vS * 5.0).r * 0.65 + texture2D(uNoise, vQ * 0.4 + vS * 3.0).r * 0.35, d = length(vQ);
          float a = smoothstep(0.0, 0.45, (1.0 - d) * 1.1 - (n - 0.4) * 1.3 * d) * (1.0 - smoothstep(0.8, 1.0, d)) * vT.a;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vT.rgb * (0.45 + 1.0 * n), a);
          #include <colorspace_fragment>
        }`,
    }));
    this.puffs.frustumCulled = false; this.puffs.visible = false; this.puffs.renderOrder = 60; scene.add(this.puffs);

    this.water = new Splashes(scene); // (water struck: splash.js)
    this.clouds = new Smoke(scene); // (smoke grenades: smoke.js)

    // bullet holes
    const hg = new THREE.CircleGeometry(0.035, 7), H = 60;
    this.holes = new THREE.InstancedMesh(hg, new THREE.MeshBasicMaterial({ color: '#191715', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), H);
    this.holes.frustumCulled = false; this.holes.renderOrder = 25; for (let i = 0; i < H; i++) this.holes.setMatrixAt(i, _m.makeScale(0, 0, 0)); scene.add(this.holes);
    this.hi = 0;

    // blood pooling under the fallen: dark, wet, with an organic lobed edge that thins out to brighter red,
    // a few drops thrown clear; four different shapes in one texture, each pool takes one of them
    const pg2 = new THREE.PlaneGeometry(2, 2); pg2.rotateX(-Math.PI / 2);
    const pm = new THREE.MeshPhongMaterial({ map: bloodTexture(), transparent: true, depthWrite: false, shininess: 90, specular: '#0e0606', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    pm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tile;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * 0.5 + tile;');
    };
    this.pools = new THREE.InstancedMesh(pg2, pm, 32);
    this.poolTile = new THREE.InstancedBufferAttribute(new Float32Array(64), 2); pg2.setAttribute('tile', this.poolTile);
    this.pools.frustumCulled = false; this.pools.renderOrder = 24; this.pools.count = 0; scene.add(this.pools);
    this.poolList = [];

    // Muzzle flash: a small flame that sits on the barrel's exit. It is only a mesh and
    // casts no light, so firing never brightens the surroundings.
    const flame = new THREE.LatheGeometry([[0, 0], [0.035, 0.03], [0.05, 0.08], [0.03, 0.16], [0, 0.27]].map(([x, y]) => new THREE.Vector2(x, y)), 7);
    flame.rotateX(-Math.PI / 2); // points down the barrel (-Z)
    const flameMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, ...SHINE, depthWrite: false });
    const outer = flameMat(0xff9a3c, 0.6), inner = flameMat(0xffe9b0, 0.9);
    this.flashes = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(flame, outer), core = new THREE.Mesh(flame, inner);
      core.scale.set(0.55, 0.55, 0.65); m.add(core);
      m.visible = false; scene.add(m);
      this.flashes.push({ mesh: m, life: 0, shooter: null, muzzle: null, roll: 0, fresh: false });
    }
    this.fi = 0;
  }

  // Trails only show on long shots, and start well clear of the barrel, so nothing
  // streaks across the view in a firefight indoors.
  tracer(from, to) {
    const tr = this.tracers[this.ti++ % this.tracers.length];
    tr.from.copy(from);
    tr.dir.copy(to).sub(from);
    tr.dist = tr.dir.length();
    if (tr.dist < 25) { tr.active = false; tr.mesh.visible = false; return; }
    tr.dir.divideScalar(tr.dist);
    tr.from.addScaledVector(tr.dir, 8); tr.dist -= 8;
    tr.t = 0; tr.active = true;
    tr.mesh.quaternion.setFromUnitVectors(Z, tr.dir);
    tr.mesh.visible = true;
    tr.update = true;
  }

  // A body has come to rest here: blood spreads out under it over the next several seconds.
  bloodPool(p, y, n = null) { // n: the ground's normal there, so the pool lies on a slope instead of cutting into it
    if (this.poolList.length >= 32) this.poolList.shift();
    this.poolList.push({ x: p.x + (Math.random() - 0.5) * 0.3, y: y + 0.03, n: n ? n.clone() : null, z: p.z + (Math.random() - 0.5) * 0.3, r: 0, max: 0.65 + Math.random() * 0.35, rot: Math.random() * 6, t: -1.5, tile: Math.floor(Math.random() * 4), sq: 0.8 + Math.random() * 0.25 });
  }
  // Blood and bullet holes on something that has just been blown away go with it.
  bare(p, r, P) {
    const n = this.poolList.length; this.poolList = this.poolList.filter((b) => Math.hypot(b.x - p.x, b.z - p.z) > r || b.y - P.groundAt(b.x, b.z, b.y + 0.3, 0.05) < 0.2); if (this.poolList.length !== n) this.pools.count = this.poolList.length;
    for (let i = 0; i < this.holes.count; i++) {
      this.holes.getMatrixAt(i, _m); const e = _m.elements; if (!(e[10] || e[8] || e[9]) || Math.hypot(e[12] - p.x, e[14] - p.z) > r) continue;
      _d.set(e[8], e[9], e[10]); _s.set(e[12], e[13], e[14]).addScaledVector(_d, 0.1); if (P.raycast(_s, _d.negate(), 0.25)) continue;
      this.holes.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.holes.instanceMatrix.needsUpdate = true;
    }
  }
  updatePools(dt) {
    const L = this.poolList;
    if (!L.length) return;
    L.forEach((b, i) => {
      if (b.r < b.max) { b.t += dt; b.r = b.max * Math.min(1, Math.max(0, b.t) / 9) ** 0.6; }
      _m.makeRotationY(b.rot).scale(_s.set(Math.max(0.001, b.r), 1, Math.max(0.001, b.r) * b.sq));
      if (b.n) _m.premultiply(_m2.makeRotationFromQuaternion(_pq.setFromUnitVectors(_up, b.n)));
      this.pools.setMatrixAt(i, _m.setPosition(b.x, b.y, b.z));
      this.poolTile.setXY(i, (b.tile & 1) * 0.5, (b.tile >> 1) * 0.5);
    });
    this.pools.count = L.length; this.pools.instanceMatrix.needsUpdate = true; this.poolTile.needsUpdate = true;
  }
  beginStreaks() { this.sn = 0; }
  streak(a, b, hot = false) {
    if (this.sn >= this.streaks.length) return;
    const m = this.streaks[this.sn++];
    _d.copy(b).sub(a); const l = _d.length(); if (l < 1e-3) { m.visible = false; return; }
    m.position.copy(a); m.quaternion.setFromUnitVectors(Z, _d.divideScalar(l));
    const w = hot ? 0.05 : 0.018; m.scale.set(w, w, l); m.material = hot ? this.tracerHot : this.tracerMat; m.visible = true;
  }
  endStreaks() { for (let i = this.sn; i < this.streaks.length; i++) if (this.streaks[i].visible) this.streaks[i].visible = false; }

  flash(shooter, size = 1) {
    const f = this.flashes[this.fi++ % this.flashes.length];
    f.shooter = shooter; f.muzzle = shooter.model.muzzle;
    f.roll = Math.random() * 6;
    f.mesh.scale.setScalar(size * (0.85 + Math.random() * 0.3));
    f.life = 0.04; f.fresh = f.born = true;
  }

  // Something struck: chips fly off and a little dust, or blood, hangs in the air.
  burst(pos, normal, color, count = 6, speed = 4) {
    const blood = color === 0xa33a30;
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.pi++ % this.particles.length];
      p.pos.copy(pos); p.grav = 14;
      p.color.setHex(blood ? 0x5c1410 : color).multiplyScalar(0.6 + Math.random() * 0.5);
      p.vel.set(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).multiplyScalar(speed * (blood ? 0.6 : 1));
      if (normal) p.vel.addScaledVector(normal, speed * 0.6);
      p.life = p.max = 0.35 + Math.random() * 0.35;
      p.size = 0.35 + Math.random() * 0.7;
    }
    for (let i = 0; i < 3; i++) {
      const s = this.soften(pos.x, pos.y, pos.z, color, blood ? 0.12 + Math.random() * 0.12 : 0.15 + Math.random() * 0.15, blood ? 0.35 : 0.5 + Math.random() * 0.4);
      s.vel.set(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(0.8);
      if (normal) s.vel.addScaledVector(normal, 0.6 + i * 0.7);
      s.grow = blood ? 1.6 : 2.4; s.alpha = blood ? 0.7 : 0.45;
      if (blood) s.color.setHex(0x6a1712);
    }
  }
  // A spent magazine let go of: it falls, bounces once and lies on its side for a while.
  dropMag(d, floor) {
    this.mags = this.mags || [];
    if (this.mags.length >= 12) { const o = this.mags.shift(); o.m.removeFromParent(); }
    const m = new THREE.Mesh(d.geo, d.mat); m.position.copy(d.pos); m.quaternion.copy(d.quat); m.scale.setScalar(d.scale); m.castShadow = true;
    this.scene.add(m);
    this.mags.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.6, (Math.random() - 0.5) * 0.4), spin: new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6), floor, sea: this.sea ? this.sea(d.pos.x, d.pos.z, d.pos.y) : -1e9, t: 0, rest: false, bounced: false });
  }
  hole(pos, normal) {
    if (Math.abs(normal.y) > 0.97 && Math.random() < 0.5) return;
    _m.compose(pos, _q.setFromUnitVectors(Z, normal), _one);
    this.holes.setMatrixAt(this.hi++ % this.holes.count, _m); this.holes.instanceMatrix.needsUpdate = true;
  }
  soften(x, y, z, color, size, life) {
    return this.puff(this.soft[this.si++ % SOFT], x, y, z, color, size, life);
  }
  thick(x, y, z, color, size, life) { return this.puff(this.soft[SOFT + this.bi++ % THICK], x, y, z, color, size, life); }
  puff(s, x, y, z, color, size, life) {
    s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.color.setHex(color); s.size = size; s.grow = 2; s.life = s.max = life; s.rise = 0.3; s.alpha = 0.6; s.drag = 2.5; s.roll = Math.random(); s.fire = s.hold = false;
    return s;
  }
  // A gunship's rounds coming down, forty a second: each tears clods and grit out of the ground, every other one a jet of dirt, the rest a
  // veil of dust that rolls outward. All of it is to be seen through, so that he never loses what he fires at. Over water it is spray.
  strafe(at, normal, color, wet) {
    const R = () => Math.random() - 0.5, n = this.hail = (this.hail || 0) + 1, c = _tc.setHex(color).multiplyScalar(0.85 + Math.random() * 0.3).getHex();
    if (wet) this.water.add(at.x, at.y, at.z, 2 + Math.random() * 1.6, { ring: 1.3 });
    else for (let i = 0; i < 11; i++) {
      const p = this.particles[this.pi++ % this.particles.length], clod = i < 3; p.pos.copy(at); p.vel.set(R() * 11, (clod ? 7 : 4) + Math.random() * (clod ? 9 : 13), R() * 11).addScaledVector(normal, 3); p.grav = 15;
      p.color.setHex(color).multiplyScalar(0.35 + Math.random() * 0.5); p.size = clod ? 3.5 + Math.random() * 3.5 : 1 + Math.random() * 1.6; p.life = p.max = 0.7 + Math.random() * 0.7;
    }
    if (n % 2) { // the jet: earth, darker than the dust that comes off it
      const s = this.thick(at.x + R(), at.y + 0.3, at.z + R(), c, wet ? 0.9 + Math.random() * 0.8 : 2 + Math.random() * 1.4, wet ? 0.7 + Math.random() * 0.45 : 0.9 + Math.random() * 0.5); if (!wet) s.color.multiplyScalar(0.45 + Math.random() * 0.3);
      s.vel.set(R() * 9, (wet ? 10 : 13) + Math.random() * (wet ? 13 : 17), R() * 9).addScaledVector(normal, 3); s.grow = 3.4; s.alpha = wet ? 0.4 : 0.55; s.drag = wet ? 2.8 : 2.3; s.rise = -8;
    } else { // the veil
      const a = Math.random() * 6.283, v = 7 + Math.random() * 9, s = this.thick(at.x + Math.cos(a) * 1.5, at.y + (wet ? 1.4 : 1.2), at.z + Math.sin(a) * 1.5, c, wet ? 2.2 + Math.random() * 1.6 : 4.6 + Math.random() * 2.8, wet ? 1 : 2 + Math.random() * 1.2); if (!wet) s.color.multiplyScalar(n % 6 ? 1.3 : 0.6);
      s.vel.set(Math.cos(a) * v, 1 + Math.random() * (wet ? 2.5 : 4.5), Math.sin(a) * v).addScaledVector(normal, 0.8); s.grow = 3; s.alpha = wet ? 0.13 : 0.24; s.drag = wet ? 1.7 : 1.4; s.rise = 0.3;
    }
  }
  // Fire, dirt and smoke. No light and no screen flash.
  explosion(at, k = 1) {
    if (this.onBoom) this.onBoom(at, k);
    const R = () => Math.random() - 0.5, pick = (a, i) => a[i % a.length];
    for (let i = 0; i < 16; i++) { const s = this.soften(at.x + R() * k, at.y + 0.3 + Math.random() * k, at.z + R() * k, pick([0xfff0b0, 0xffb84e, 0xf08a2c, 0xb8501c], i), (1.6 + Math.random() * 1.4) * k, 0.3 + Math.random() * 0.35); s.vel.set(R() * 9, Math.random() * 7, R() * 9).multiplyScalar(k); s.grow = 2; s.alpha = 0.95; s.drag = 5; s.fire = true; }
    for (let i = 0; i < 34; i++) { const s = this.soften(at.x + R() * 2.5 * k, at.y + 0.2 + Math.random() * k, at.z + R() * 1.5 * k, pick([0x2c2926, 0x45403a, 0x6a6052, 0x565049], i), (1.5 + Math.random() * 1.6) * k, 1.6 + Math.random() * 2.2); s.vel.set(R() * 13 * k, 1 + Math.random() * 9, R() * 13 * k); s.grow = 2.4; s.alpha = 0.55; s.rise = 0.9; }
    for (let i = 0; i < 34; i++) {
      const p = this.particles[this.pi++ % this.particles.length];
      p.pos.copy(at); p.vel.set(R() * 16 * k, 4 + Math.random() * 10, R() * 16 * k); p.color.setHex(0x4a3d2e); p.size = 0.7 + Math.random() * 1.8; p.life = p.max = 0.7 + Math.random() * 0.8; p.grav = 16;
    }
  }
  // A charge at the bottom of a drilled hole, one of a row: hardly any fire to see. The hole spouts at the top, the face heaves out (out: which way that is)
  // and falls, and the dust of it rolls off and hangs there for a while.
  shot(at, top, out) {
    if (this.onBoom) this.onBoom(at, 0.95); const R = () => Math.random() - 0.5, tan = [0xa98a66, 0xb79a76, 0x8f6f50, 0xc0a988];
    for (let i = 0; i < 2; i++) { const s = this.soften(top.x + R() * 0.3, top.y + 0.2 + i * 0.4, top.z + R() * 0.3, 0xffc878, 0.7, 0.09 + i * 0.05); s.alpha = 0.8; s.fire = true; }
    for (let i = 0; i < 7; i++) { const s = this.soften(top.x + R() * 0.4, top.y + 0.2, top.z + R() * 0.4, i % 2 ? 0xb8aa92 : 0x9c8a70, 0.6 + i * 0.12, 1.3 + Math.random() * 0.9); s.vel.set(R() * 1.8 + out.x, 5 + i * 3.2, R() * 1.8 + out.z); s.grow = 3.4; s.alpha = 0.55; s.drag = 1.5; s.rise = -4; }
    for (let i = 0; i < 12; i++) { const v = 3 + Math.random() * 10, s = this.thick(at.x + R() * 4, at.y - 1.4 + Math.random() * 3.6, at.z + R() * 4, tan[i % 4], 1.7 + Math.random() * 1.5, 3.2 + Math.random() * 3.6); s.vel.set(out.x * v + R() * 3, Math.random() * 4.5, out.z * v + R() * 3); if (i < 4) { s.pos.y -= 2; s.vel.y *= 0.2; } s.grow = 3.2; s.alpha = i < 4 ? 0.42 : 0.38; s.drag = i < 4 ? 1.1 : 1.5; s.rise = i < 4 ? 0 : 0.12; }
    for (let i = 0; i < 26; i++) { const p = this.particles[this.pi++ % this.particles.length], v = 3 + Math.random() * 11; p.pos.set(at.x + R() * 2.4, at.y - 1 + Math.random() * 3.6, at.z + R() * 2.4); p.vel.set(out.x * v + R() * 5, 2 + Math.random() * 8, out.z * v + R() * 5); p.color.setHex(tan[i % 3]).multiplyScalar(0.45 + Math.random() * 0.4); p.size = 1.6 + Math.random() * 4; p.life = p.max = 1 + Math.random() * 0.7; p.grav = 15; }
  }
  // Water thrown up by a blast in the sea: a white column, a skirt of spray round its foot, and the rain of it coming down.
  waterspout(at, k = 1) {
    const R = () => Math.random() - 0.5;
    for (let i = 0; i < 34; i++) { const u = i / 34, s = this.soften(at.x + R() * 2.5 * k, at.y + 0.4, at.z + R() * 2.5 * k, i % 3 ? 0xdfe8ea : 0xb9c8cc, (2.2 + Math.random() * 1.8) * k, 2 + Math.random() * 1.4); s.vel.set(R() * 7 * k, (6 + 30 * u) * k, R() * 7 * k); s.grow = 2.1; s.alpha = 0.7; s.rise = -8; s.drag = 1.1; }
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, s = this.soften(at.x + Math.cos(a) * 2 * k, at.y + 0.2, at.z + Math.sin(a) * 2 * k, 0xe6eef0, 2.2 * k, 1.5 + Math.random() * 0.6); s.vel.set(Math.cos(a) * 16 * k, 1.5 + Math.random() * 2, Math.sin(a) * 16 * k); s.grow = 2.2; s.alpha = 0.6; s.rise = -1; s.drag = 2.2; }
    for (let i = 0; i < 5; i++) this.water.add(at.x + R() * 2 * k, at.y, at.z + R() * 2 * k, (9 + Math.random() * 6) * Math.sqrt(k), { jet: i ? 0.6 : 1, out: 1.6, ring: i ? 0.01 : 4 });
  }
  smoke(at) {
    const R = () => Math.random() - 0.5, ember = Math.random() < 0.15;
    const s = this.soften(at.x + R() * 1.6, at.y, at.z + R() * 1.6, ember ? 0xd8742a : 0x2e2b28, ember ? 0.8 : 1.2 + Math.random(), ember ? 0.6 : 4);
    s.vel.set(R() * 0.6 + 0.6, 2.2, R() * 0.6); s.grow = ember ? 0.8 : 3.2; s.alpha = 0.6; s.rise = 1.4; s.drag = 0.3;
  }
  updateMags(dt) {
    for (const o of this.mags || []) {
      o.t += dt;
      if (o.rest) continue;
      if (o.m.position.y < o.sea) { if (!o.wet) { o.wet = true; o.spin.multiplyScalar(0.3); } o.v.multiplyScalar(Math.exp(-6 * dt)); o.v.y -= 5.4 * dt; } else o.v.y -= 14 * dt; // (it sinks at a walking pace)
      o.m.position.addScaledVector(o.v, dt);
      o.m.rotation.x += o.spin.x * dt; o.m.rotation.y += o.spin.y * dt; o.m.rotation.z += o.spin.z * dt;
      if (o.m.position.y <= o.floor + 0.025) {
        o.m.position.y = o.floor + 0.025;
        if (!o.bounced && o.v.y < -2) { o.bounced = true; o.v.multiplyScalar(0.25); o.v.y = -o.v.y; o.spin.multiplyScalar(0.4); }
        else { o.rest = true; o.m.rotation.set(0, o.m.rotation.y, Math.PI / 2); o.m.position.y = o.floor + 0.022; if (o.wet) o.t = 0; } // flat on its side
      }
    }
    if (this.mags) for (let i = this.mags.length - 1; i >= 0; i--) if (this.mags[i].t > (this.mags[i].wet && !this.mags[i].rest ? 150 : 60)) { this.mags[i].m.removeFromParent(); this.mags.splice(i, 1); }
  }
  // One case out of the port: up and to the right, a little back, spinning. Only for guns that eject at the shot.
  casing(muz, dir, shooter) {
    const right = _sv.set(dir.z, 0, -dir.x).normalize(), r = Math.random, c = this.brass();
    c.p.copy(muz).addScaledVector(dir, -0.36).addScaledVector(right, 0.045); c.p.y -= 0.035;
    c.v.copy(right).multiplyScalar(1.7 + r() * 0.9).addScaledVector(dir, -(0.2 + r() * 0.5)); c.v.y += 1.3 + r() * 0.9;
    if (shooter && shooter.vel) c.v.addScaledVector(shooter.vel, 0.6);
    c.sea = this.sea ? this.sea(c.p.x, c.p.z, c.p.y) : -1e9;
  }
  // The next one of the pool, for whoever throws it to place (p, v, and sea: how high the water stands there).
  brass() {
    const r = Math.random, c = this.cas[this.casI] || (this.cas[this.casI] = { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), ax: new THREE.Vector3(), w: 0, rest: false, t: 0 });
    this.casI = (this.casI + 1) % 56;
    c.q.setFromEuler(_e0.set(r() * 6, r() * 6, r() * 6)); c.ax.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); c.w = 14 + r() * 18;
    c.rest = false; c.t = 0; c.bounced = false; c.live = true;
    c.wet = false; c.sea = -1e9; c.gy = null; c.gt = 0;
    if (this.casM.count < 56) this.casM.count = Math.max(this.casM.count, this.cas.length);
    return c;
  }
  // One boot print: newest last in this.prints (by n, the order they were made, so a trail can be followed)
  // side: 1 the right boot, -1 the left; nx, ny, nz: the way the ground faces there
  print(x, y, z, yaw, side = 1, nx = 0, ny = 1, nz = 0) {
    const p = this.prints[this.prI] || (this.prints[this.prI] = { x: 0, y: 0, z: 0, yaw: 0, t: 0, n: 0, seen: false });
    p.x = x; p.y = y; p.z = z; p.yaw = yaw; p.t = 0; p.side = side; (p.up || (p.up = new THREE.Vector3())).set(nx, ny, nz); p.n = ++this.prN; p.seen = false;
    this.setPrint(this.prI, 1); this.prI = (this.prI + 1) % 220;
    this.prM.count = this.prints.length; this.prM.instanceMatrix.needsUpdate = true;
  }
  setPrint(i, k) {
    const p = this.prints[i];
    // laid along the slope; the toe points down -z: turned round to face the way he walked, each foot a little outward
    _q.setFromUnitVectors(_up, p.up).multiply(_pq.setFromAxisAngle(_up, p.yaw + Math.PI - p.side * 0.12));
    this.prM.setMatrixAt(i, _m.compose(_sv.copy(p.up).multiplyScalar(0.02).add(_ss.set(p.x, p.y, p.z)), _q, _one)); const f = this.prM.geometry.attributes.foot; f.setXY(i, p.side, k); f.needsUpdate = true;
  }
  // a print lasts four minutes, filling in with blown snow over the last one
  updatePrints(dt) {
    const L = this.prints; if (!L.length) return;
    for (const p of L) p.t += dt;
    if ((this.prDirty += dt) < 0.5) return; this.prDirty = 0;
    let ch = false;
    for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.t > 180 && p.t < 242) { this.setPrint(i, p.t > 240 ? 0 : 1 - (p.t - 180) / 60); ch = true; } }
    if (ch) this.prM.instanceMatrix.needsUpdate = true;
  }
  clearPrints() { this.prints.length = 0; this.prI = 0; this.prM.count = 0; }
  updateCasings(dt) {
    const n = this.cas.length; if (!n) return;
    let any = false;
    for (let i = 0; i < n; i++) {
      const c = this.cas[i]; if (!c.live) { _m.makeScale(0, 0, 0); this.casM.setMatrixAt(i, _m); continue; }
      c.t += dt; any = true;
      if (!c.rest) {
        if (c.p.y < c.sea) { // in water it is stopped within a hand's breadth, and sinks from there, turning over slowly, however deep it is
          c.wet = true; const k = Math.exp(-9 * dt); c.v.multiplyScalar(k); c.v.y -= 5.4 * dt; c.w += (2.2 - c.w) * (1 - Math.exp(-3 * dt)); c.p.x += Math.sin(c.t * 2.1 + c.ax.x * 9) * 0.035 * dt; c.p.z += Math.cos(c.t * 1.7 + c.ax.z * 9) * 0.035 * dt;
        } else c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt); c.q.premultiply(_q.setFromAxisAngle(c.ax, c.w * dt));
        if (!c.wet || c.gy === null || (c.gt -= dt) <= 0) { c.gy = this.ground ? this.ground(c.p.x, c.p.z, c.p.y) : -1e9; c.gt = 0.4; } const gy = c.gy;
        if (c.p.y <= gy + 0.006) {
          c.p.y = gy + 0.006;
          if (!c.bounced && c.v.y < -1.2) { c.bounced = true; c.v.y *= -0.38; c.v.x *= 0.5; c.v.z *= 0.5; c.w *= 0.5; this.onCasing && this.onCasing(c.p); }
          else { c.rest = true; c.q.setFromEuler(_e0.set(0, Math.random() * 6.28, 0)); c.p.y = gy + 0.006; if (c.wet) c.t = 0; }
        }
        if (c.t > (c.wet ? 150 : 6)) c.live = false; // never landed (fell off the world)
      } else if (c.t > 40) c.live = false;
      const k = c.rest && c.t > 36 ? Math.max(0, (40 - c.t) / 4) : 1; // shrinks away at the end
      _m.compose(c.p, c.q, _ss.set(k, k, k)); this.casM.setMatrixAt(i, _m);
    }
    this.casM.instanceMatrix.needsUpdate = true; if (!any) this.casM.count = 0; else this.casM.count = n;
  }
  update(dt) {
    this.water.update(dt, this.light ?? 1); this.updateMags(dt); this.updatePools(dt); this.updateCasings(dt); this.updatePrints(dt);
    const SPEED = 520, MAX_LIFE = 2; // a tracer can never live longer than 2 seconds
    for (const tr of this.tracers) {
      if (!tr.active) continue;
      tr.t += dt;
      const len = Math.min(7, tr.dist);
      const head = Math.min(tr.dist, tr.t * SPEED);
      // the tail keeps moving until it reaches the impact point, so short shots also finish
      const tail = Math.max(0, tr.t * SPEED - len);
      if (tail >= tr.dist - 0.01 || tr.t >= MAX_LIFE) { tr.active = false; tr.mesh.visible = false; continue; }
      tr.mesh.position.copy(tr.from).addScaledVector(tr.dir, tail);
      tr.mesh.scale.set(0.02, 0.02, Math.max(0.01, head - tail));
    }
    for (const f of this.flashes) {
      if (!f.muzzle) continue;
      // always drawn for at least one frame, then glued to the barrel until it dies
      if (!f.fresh) f.life -= dt;
      f.fresh = false;
      const model = f.shooter.model;
      if (f.life <= 0 || model.muzzle !== f.muzzle || !model.root.visible) { f.mesh.visible = false; f.muzzle = null; f.shooter = null; continue; }
      f.muzzle.updateWorldMatrix(true, false);
      f.muzzle.getWorldPosition(f.mesh.position);
      f.muzzle.getWorldQuaternion(f.mesh.quaternion);
      if (f.born) { // the spent case, and a breath of smoke
        f.born = false;
        const p = this.particles[this.pi++ % this.particles.length];
        p.vel.set(1.6 + Math.random(), 1.4 + Math.random(), 0.4).applyQuaternion(f.mesh.quaternion); p.pos.set(0, 0, 0.45).applyQuaternion(f.mesh.quaternion).add(f.mesh.position);
        p.color.setHex(0xb08a3c); p.size = 0.45; p.life = p.max = 0.7; p.grav = 14;
        const s = this.soften(f.mesh.position.x, f.mesh.position.y, f.mesh.position.z, 0x9a968e, 0.08, 0.5);
        s.vel.set(0, 0, -2).applyQuaternion(f.mesh.quaternion); s.grow = 4; s.alpha = 0.22;
      }
      f.mesh.rotateZ(f.roll);
      f.mesh.visible = true;
    }
    let n = 0;
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vel.y -= (p.grav ?? 14) * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.size * (p.life / p.max);
      this.bits.setMatrixAt(n, _m.makeScale(s, s, s).setPosition(p.pos));
      this.bits.setColorAt(n, p.color);
      n++;
    }
    // soft sprites, the far ones first
    const eye = this.eye, live = this.live || (this.live = []);
    live.length = 0;
    for (const s of this.soft) {
      if (s.life <= 0 || (s.life -= dt) <= 0) continue;
      s.vel.multiplyScalar(Math.exp(-s.drag * dt)); s.vel.y += s.rise * dt; s.pos.addScaledVector(s.vel, dt);
      s.d = eye ? s.pos.distanceToSquared(eye) : 0; live.push(s);
    }
    this.puffs.visible = live.length > 0;
    if (live.length) {
      live.sort((a, b) => b.d - a.d);
      const A = this.softA.array, B = this.softB.array, D = this.softC.array;
      live.forEach((s, i) => {
        const t = 1 - s.life / s.max, j = i * 4, dim = s.fire ? 1 - t * 0.7 : (this.light ?? 1);
        A[j] = s.pos.x; A[j + 1] = s.pos.y; A[j + 2] = s.pos.z; A[j + 3] = s.size * (1 + (s.grow - 1) * Math.sqrt(t)) * 1.3;
        D[j] = s.roll; D[j + 1] = t * (s.roll - 0.5) * 1.5;
        B[j] = s.color.r * dim; B[j + 1] = s.color.g * dim * (s.fire ? 1 - t * 0.4 : 1); B[j + 2] = s.color.b * dim; B[j + 3] = s.alpha * Math.min(1, t * 12) * (s.hold ? 1 - t * t : (1 - t) ** 1.2); // (hold: thick until near its end)
      });
      this.softA.needsUpdate = this.softB.needsUpdate = this.softC.needsUpdate = true; this.puffs.geometry.instanceCount = live.length;
    }
    this.bits.visible = n > 0; this.bits.count = n;
    if (n) { this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor.needsUpdate = true; }
    // sparks streak along the way they fly
    let k = 0;
    for (const p of this.sparks) {
      if (p.life <= 0 || (p.life -= dt) <= 0) continue;
      p.vel.y -= 9 * dt; p.pos.addScaledVector(p.vel, dt);
      const s = p.size * (0.4 + 0.6 * p.life / p.max);
      _q.setFromUnitVectors(Z, _sv.copy(p.vel).normalize());
      this.sparkMesh.setMatrixAt(k++, _m.compose(p.pos, _q, _ss.set(s, s, s * (0.6 + p.vel.length() * 0.08))));
    }
    this.sparkMesh.visible = k > 0; this.sparkMesh.count = k;
    if (k) this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  // A round striking something: what flies off depends on what it is.
  // A body going into the water or coming out of it: drops thrown out low all round him, no spout. k: 0 a step in, 1 a fall
  wallow(at, k) {
    for (let i = 0; i < 4; i++) { const a = i * 2.09 + Math.random(), r = i ? 0.26 : 0; this.water.add(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r, 0.14 + k * 0.4, { jet: 0, out: 3.4, ring: i ? 0.01 : 1 + k }); }
  }
  // surf: 'metal' | 'wood' | 'cloth' | 'water' | 'ground' | 'snow' | anything else (stone, concrete)
  // tint: the colour of the ground there, for dirt, sand and snow
  impact(pos, normal, surf, tint) {
    const R = () => Math.random() - 0.5;
    if (surf === 'water') { // a thin white jet, drops and a ring of foam, a breath of mist; no hole
      const k = 0.75 + Math.random() * 0.6; this.water.add(pos.x, pos.y, pos.z, k);
      for (let i = 0; i < 2; i++) { const s = this.soften(pos.x, pos.y + 0.12 + i * 0.3, pos.z, 0xe3eaec, 0.16 + i * 0.05, 0.5 + i * 0.2); s.vel.set(R() * 0.4, 1.2 + i * 0.8, R() * 0.4); s.grow = 2.6; s.alpha = 0.2; }
      return;
    }
    if (surf === 'metal') {
      const n = 6 + ((Math.random() * 5) | 0);
      for (let i = 0; i < n; i++) {
        const p = this.sparks[this.ski++ % this.sparks.length];
        p.pos.copy(pos); p.vel.set(R(), R() + 0.3, R()).normalize().multiplyScalar(5 + Math.random() * 8);
        if (normal) p.vel.addScaledVector(normal, 4);
        p.life = p.max = 0.12 + Math.random() * 0.22; p.size = 0.7 + Math.random() * 0.6;
      }
      const s = this.soften(pos.x, pos.y, pos.z, 0x9a9690, 0.1, 0.35); if (normal) s.vel.copy(normal).multiplyScalar(0.8); s.alpha = 0.3;
      return;
    }
    if (surf === 'wood') { this.burst(pos, normal, 0x9c7a50, 7, 4.5); return; } // splinters
    if (surf === 'cloth') { const s = this.soften(pos.x, pos.y, pos.z, 0x8a8470, 0.12, 0.4); if (normal) s.vel.copy(normal).multiplyScalar(0.6); s.alpha = 0.3; return; }
    if (surf === 'ground' || surf === 'snow') { // clods and a puff the colour of the ground
      const snow = surf === 'snow', c = snow ? (tint ?? 0xeef3f6) : _tc.setHex(tint ?? 0x7a6248).lerp(_tc2.setHex(0x7a6248), 0.5).getHex(); // dust is earth, whatever grows on it
      for (let i = 0; i < (snow ? 5 : 8); i++) {
        const p = this.particles[this.pi++ % this.particles.length];
        p.pos.copy(pos); p.grav = 14; p.color.setHex(c).multiplyScalar(snow ? 0.95 + Math.random() * 0.1 : 0.55 + Math.random() * 0.4);
        p.vel.set(R() * 2.2, 2.5 + Math.random() * 3, R() * 2.2); if (normal) p.vel.addScaledVector(normal, 1.5);
        p.life = p.max = 0.4 + Math.random() * 0.35; p.size = 0.3 + Math.random() * 0.6;
      }
      for (let i = 0; i < (snow ? 4 : 3); i++) {
        const s = this.soften(pos.x, pos.y, pos.z, c, snow ? 0.22 : 0.16, snow ? 1.0 : 0.8);
        s.vel.set(R() * 0.8, 0.5 + i * 0.5, R() * 0.8); s.grow = snow ? 3 : 2.6; s.alpha = snow ? 0.6 : 0.45;
      }
      return;
    }
    this.burst(pos, normal, 0x857f76, 6); // stone, concrete, brick: chips and grey dust
  }
}
