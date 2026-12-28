// Everything that blows up: fire that rolls, cools and goes over into its own dark smoke, the earth it throws up and the dust that runs out along the ground.
// Built of the same lumps of cloud as the smoke grenade (smoke.js), lit by the sun and, from within, by the fire; all blasts together are one draw call.
// One lump is flame first and soot after, so that a blast takes some twenty-five of them. What stands behind enough of the others is left out.
import * as THREE from 'three';
import { noiseMap } from './surface.js';
import { clamp, smoothstep } from './util.js';
import { lightUp } from './smoke.js';

const CAP = 240, SCREENS = 7, TAU = 6.2832; // lumps at once; how many times over they may cover the picture
const _f = new THREE.Vector3(), _c = new THREE.Color(), R = Math.random, soft = (c) => c.kind === 'tree' || c.kind === 'fence';
const SOOT = [0.2, 0.185, 0.17], BLACK = [0.085, 0.08, 0.076], WATER = [1.12, 1.18, 1.22];

export class Blasts {
  constructor(scene, maps) {
    this.g = null; this.pool = []; this.live = []; this.order = []; this.balls = []; this.fires = 0;
    const q = new THREE.CircleGeometry(0.541, 8, Math.PI / 8), g = (this.geo = new THREE.InstancedBufferGeometry()); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.at = [['place', 4], ['look', 4], ['ball', 4], ['foot', 3], ['tint', 4]].map(([k, n]) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(CAP * n), n); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; }); g.instanceCount = 0;
    this.u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSix: { value: maps[0] }, uTwo: { value: maps[1] }, uNoise: { value: noiseMap }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uEarth: { value: new THREE.Color() } };
    // place: where, how wide. look: which lump, how it is turned, how thick, how much of the sun gets there. ball: the blast it is part of. foot: the ground there, its own number, how the fire shines on it. tint: what it is made of, how hot
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: this.u,
      vertexShader: `attribute vec4 place, look, ball, tint; attribute vec3 foot; uniform vec3 uSun;
        varying vec2 vUv, vN, vQ; varying vec4 vS, vU, vZ, vF, vT; varying vec4 vK; varying vec3 vY;
        #include <fog_pars_vertex>
        void main() {
          float c = cos(look.y), s = sin(look.y); vec2 q = position.xy; vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.0);
          mvPosition.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * place.w; gl_Position = projectionMatrix * mvPosition;
          vQ = clamp(q + 0.5, 0.004, 0.996); vUv = vec2(mod(look.x, 2.0), floor(look.x * 0.5)); vN = q * 0.4 + foot.y * vec2(0.37, 0.61); vT = tint;
          vec3 w = place.xyz + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * (c * q.x - s * q.y) + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * (s * q.x + c * q.y)) * place.w;
          // the sun, the sky and the fire in the middle as this picture sees them, turned as it is turned
          vec3 o = w - ball.xyz, i = ball.xyz - place.xyz; float far = length(i); i /= max(far, 0.01);
          vec3 l = (viewMatrix * vec4(uSun, 0.0)).xyz, u = viewMatrix[1].xyz, h = (viewMatrix * vec4(i, 0.0)).xyz; l.xy = vec2(c * l.x + s * l.y, c * l.y - s * l.x); u.xy = vec2(c * u.x + s * u.y, c * u.y - s * u.x); h.xy = vec2(c * h.x + s * h.y, c * h.y - s * h.x);
          vec3 a = max(l, 0.0), b = max(-l, 0.0), d = max(u, 0.0), e = max(-u, 0.0), j = max(h, 0.0), k = max(-h, 0.0); a *= a; b *= b; d *= d; e *= e; j *= j; k *= k;
          vS = vec4(a.x, b.x, a.y, b.y); vU = vec4(d.x, e.x, d.y, e.y); vZ = vec4(a.z, b.z, d.z, e.z); vF = vec4(j.x, k.x, j.y, k.y);
          vY = vec3(w.y - foot.x, foot.z / (1.0 + far * far / (ball.w * ball.w)), j.z);
          o.y *= 1.1; float t = dot(o, uSun), r = t * t - dot(o, o) + ball.w * ball.w, way = r > 0.0 ? max(0.0, sqrt(r) - t) - max(0.0, -sqrt(r) - t) : 0.0;
          vK = vec4(look.w * (0.25 + 0.75 * exp(-way * 0.3)), mix(0.62, 1.0, clamp(0.4 + o.y / ball.w * 0.7, 0.0, 1.0)), look.z, k.z);
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D uSix, uTwo, uNoise; uniform vec3 uSunC, uSky, uEarth; varying vec2 vUv, vN, vQ; varying vec4 vS, vU, vZ, vF, vT; varying vec4 vK; varying vec3 vY;
        #include <fog_pars_fragment>
        void main() {
          float n = texture2D(uNoise, vN).r, f = texture2D(uNoise, vN * 2.9 + 0.3).r; vec2 at = (vUv + clamp(vQ + vec2(n - 0.5, f - 0.5) * 0.17, 0.004, 0.996)) * 0.5; vec4 p = texture2D(uSix, at); vec3 q = texture2D(uTwo, at).rgb;
          float thin = 1.0 - min(1.0, vK.z), a = smoothstep(0.03 + thin * 0.3, 0.8, q.b - (1.0 - q.b) * (n * 0.9 + f * 0.7 - 0.75)) * min(1.0, vK.z * 1.3) * smoothstep(0.0, 0.6, vY.x + (n - 0.5) * 0.5) * smoothstep(0.5, 0.36, length(vQ - 0.5) + (f - 0.5) * 0.1); if (a < 0.012) discard;
          float sun = dot(p, vS) + dot(q.rg, vZ.xy), sky = dot(p, vU) + dot(q.rg, vZ.zw), fire = dot(p, vF) + dot(q.rg, vec2(vY.z, vK.w));
          vec3 c = (uSunC * ((0.16 + 0.84 * sun) * vK.x) + mix(uEarth, uSky, 0.35 + 0.65 * sky) * (0.55 + 0.45 * sky) * vK.y + vec3(1.0, 0.36, 0.09) * (fire * fire * vY.y)) * vT.rgb * (0.72 + 0.32 * n + 0.24 * f);
          // the flame: hottest deep in the folds and where it is thick; the skin of it goes out first
          float T = vT.a * (0.3 + 0.75 * q.b) * (0.45 + 1.1 * n) + min(vT.a, 1.0) * ((0.62 - q.r) * 0.9 + (f - 0.5) * 0.7);
          c = c * (1.0 - smoothstep(0.3, 0.9, T)) + vec3(0.95, 0.13, 0.015) * smoothstep(0.16, 0.6, T) + vec3(1.7, 0.62, 0.1) * smoothstep(0.42, 1.0, T) + vec3(1.9, 1.35, 0.62) * smoothstep(0.95, 1.9, T);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    m.name = 'blast'; m.frustumCulled = false; m.visible = false; m.renderOrder = 59.5; this.mesh = m; scene.add(m);
  }

  // The place a blast happens in: the ground under it, what it is made of, how far it is to the walls and the ceiling
  ball(at, k, burn) {
    const g = this.g, W = g.world, P = g.physics, sea = W.waterLevel(at.x, at.z, at.y), land = P.groundAt(at.x, at.z, at.y + 0.3, 0.05), wet = sea > land && sea > at.y - 3 * k, y = Math.max(land, wet ? sea : -1e9), low = at.y - y < 1.2 * k + 0.7;
    const from = _f.copy(at); from.y = Math.max(at.y, y) + 0.4; const o = from.clone(), lim = [], d = new THREE.Vector3();
    for (let i = 0; i < 8; i++) { const h = P.raycast(o, d.set(Math.cos(i * TAU / 8), 0, Math.sin(i * TAU / 8)), 7 * k, soft, false); lim.push(h && h.t > 0.5 ? Math.max(0.5, h.t - 0.7) : 99); }
    const up = P.raycast(o, d.set(0, 1, 0), 9 * k, soft, false), sun = g.sunDir, shade = sun.y > 0.02 && !P.raycast(o, sun, 60, soft) ? 1 : 0.12;
    const own = Math.abs(W.heightAt(at.x, at.z) - y) < 0.4; _c.setHex(own ? W.groundTint(at.x, at.z) : 0x8a847a); const m = 1.9, soil = [clamp(_c.r * m, 0.1, 1.05), clamp(_c.g * m, 0.09, 1), clamp(_c.b * m, 0.08, 1)];
    const b = { p: at.clone(), y, low, wet, own, soil, lim, top: up && up.t > 0.6 ? o.y + up.t : 1e9, shade, k, t: 0, burn, c: at.clone(), r: k, n: 0, sx: 0, sy: 0, sz: 0, sr: 0 }; this.balls.push(b); return b;
  }
  // One lump, given as numbers: from where, which way, and what becomes of it
  lump(b, x, y, z, vx, vy, vz, o) {
    let q = null; for (const e of this.pool) if (e.dead) { q = e; break; }
    if (!q) { if (this.pool.length < CAP) this.pool.push((q = {})); else { let w = -1; for (const e of this.pool) { const v = e.t / e.life; if (v > w) { w = v; q = e; } } } }
    const W = this.g.world; q.dead = false; q.b = b; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.t = -(o.late || 0); q.life = o.life; q.s0 = o.s0; q.s1 = o.s1; q.rate = o.rate || 4; q.heat = o.heat || 0; q.tau = o.tau || 0.2; q.d0 = o.d0 ?? 4; q.d1 = o.d1 ?? 0.8; q.rise = o.rise ?? 1.2; q.a = o.a ?? 0.95; q.hug = !!o.hug;
    const c = o.tint || SOOT, v = 0.85 + R() * 0.3; q.cr = c[0] * v; q.cg = c[1] * v; q.cb = c[2] * v; q.tile = R() * 4 | 0; q.turn = R() * TAU; q.spin = (R() - 0.5) * (o.spin ?? 1.1); q.no = R() * 10; q.f0 = b.low || o.hug ? b.y : -1e4; q.f1 = q.f0; q.far = 1;
    if (q.hug && b.own && !b.wet) { const h = Math.hypot(vx, vz) || 1, run = h / Math.max(0.5, q.d0) * 1.25; q.far = run; const g1 = W.heightAt(b.p.x + vx / h * run, b.p.z + vz / h * run); if (Math.abs(g1 - q.f0) < run * 0.7) q.f1 = g1; }
    return q;
  }

  // k: how big, 1 being a hand grenade. fuel: something with petrol or shells in it, span by height metres large: a ball of flame that climbs, and a black column after it
  add(at, k, { fuel = false, span = 1, height = 1 } = {}) {
    if (!this.g) return; const eye = this.g.camera.position.distanceTo(at), twin = this.balls.some((b) => b.t < 0.25 && !b.fume && b.p.distanceTo(at) < 3.5 * k), b = this.ball(at, k, fuel ? 0.9 : 0.16 + 0.1 * k), s = k ** 0.85, m = clamp(0.72 + 0.28 * k, 0.6, 1.5) * (eye > 160 ? 0.65 : 1) * (twin ? 0.5 : 1), N = (n) => Math.max(2, Math.round(n * m)), { x, y, z } = at;
    const mix = b.low ? 0.4 : 0, dark = SOOT.map((v, i) => v * (1 - mix) + (b.wet ? WATER : b.soil)[i] * 0.55 * mix), n = N(fuel ? 15 : b.wet ? 7 : 12);
    for (let i = 0; i < n; i++) { // the fire, and the smoke it turns into
      const a = i * 2.4 + R(), h = b.low ? R() * 0.95 : R() * 2 - 1, w = Math.sqrt(1 - h * h), v = (4.5 + R() * 4.5) * s, r = 0.3 * s;
      this.lump(b, x + Math.cos(a) * w * r + (fuel ? (R() - 0.5) * span * 0.7 : 0), y + h * r + 0.2 * s + (fuel ? R() * height * 0.7 : 0), z + Math.sin(a) * w * r + (fuel ? (R() - 0.5) * span * 0.7 : 0), Math.cos(a) * w * v, h * v * 0.9 + 1.5, Math.sin(a) * w * v,
        fuel ? { s0: 1.2 * s, s1: (3 + R() * 1.3) * s, rate: 3, heat: 1.5 + R() * 0.6, tau: 0.55 + R() * 0.5, life: 3.6 + R() * 1.8, rise: 3.6, d1: 0.9, tint: BLACK } : { s0: 0.9 * s, s1: (3.1 + R() * 1.5) * s, rate: 5, heat: 1.9 + R() * 0.7, tau: (0.13 + R() * 0.13) * k ** 0.4, life: (3 + R() * 2) * k ** 0.35, rise: 1, tint: dark });
    }
    if (fuel) for (let i = 0, c = N(9); i < c; i++) this.lump(b, x + (R() - 0.5) * span * 0.5, y + height * 0.5 + R() * 1.5, z + (R() - 0.5) * span * 0.5, (R() - 0.5) * 2, 3 + R() * 5, (R() - 0.5) * 2, { late: 0.35 + i * 0.09, s0: 1.6 * s, s1: (4 + R() * 1.8) * s, rate: 0.9, heat: 0.75, tau: 0.35, life: 4.5 + R() * 3, rise: 3, d0: 1, d1: 0.8, tint: BLACK });
    if (!b.low || b.wet) return;
    for (let i = 0, c = N(9); i < c; i++) { const a = (i + R() * 0.7) / c * TAU, v = (8 + R() * 7) * s; this.lump(b, x + Math.cos(a) * 0.4 * s, b.y + 0.3 * s, z + Math.sin(a) * 0.4 * s, Math.cos(a) * v, 0.5 + R() * 0.8, Math.sin(a) * v, { s0: 0.8 * s, s1: (3.1 + R() * 1.4) * s, rate: 3, life: 2.8 + R() * 2.2, rise: 0.25, d0: 3.4, d1: 1.4, a: 0.62, tint: b.soil, hug: true }); } // the dust, close to the ground
    if (b.own) for (let i = 0, c = N(6); i < c; i++) { const a = i * 2.4 + R(), l = 0.12 + R() * 0.42, v = (11 + R() * 9) * k ** 0.5; this.lump(b, x, b.y + 0.3, z, Math.cos(a) * l * v, v, Math.sin(a) * l * v, { s0: 0.55 * s, s1: (1.7 + R() * 0.9) * s, rate: 2.6, life: 1.1 + R() * 0.7, rise: -11, d0: 1.9, d1: 1.3, a: 0.92, tint: b.soil.map((v2) => v2 * 0.55), spin: 2 }); } // the earth, straight up
  }
  // Water thrown up: a white column that falls back on itself, and spray running out round its foot
  spout(at, k) {
    if (!this.g) return; const b = this.ball(at, k, 0.01); b.low = b.wet = true; b.y = at.y - 0.1; const s = k ** 0.85;
    for (let i = 0; i < 17; i++) { const u = i / 16; this.lump(b, at.x + (R() - 0.5) * 2 * k, at.y + 0.3, at.z + (R() - 0.5) * 2 * k, (R() - 0.5) * 5 * k, (6 + 27 * u) * k, (R() - 0.5) * 5 * k, { s0: 1.7 * s, s1: (4.6 - u * 1.2 + R()) * s, rate: 1.8, life: 1.9 + R() * 1.1, rise: -9.5, d0: 1.2, d1: 1, a: 0.85, tint: WATER }); }
    for (let i = 0; i < 10; i++) { const a = (i + R() * 0.6) / 10 * TAU, v = 14 * k; this.lump(b, at.x + Math.cos(a) * 1.6 * k, at.y + 0.3, at.z + Math.sin(a) * 1.6 * k, Math.cos(a) * v, 1 + R() * 2, Math.sin(a) * v, { s0: 1.4 * s, s1: (3.6 + R()) * s, rate: 2.4, life: 1.4 + R() * 0.7, rise: -1.5, d0: 2.4, d1: 1.6, a: 0.7, tint: WATER, hug: true }); }
  }
  // Dust or smoke of any other kind, n lumps in a box w by d by h metres: each(i) gives its way and what to change
  heap(at, n, w, h, d, o, each) { if (!this.g) return; const b = this.ball(at, Math.max(1, (w + d) / 5), 0.3); b.lim.fill(99); b.top = 1e9; for (let i = 0; i < n; i++) { const e = each ? each(i) : {}, v = e.v || [(R() - 0.5) * 4, 0.5 + R() * 1.6, (R() - 0.5) * 4]; this.lump(b, at.x + (e.x ?? (R() - 0.5) * w), at.y + (e.y ?? R() * h), at.z + (e.z ?? (R() - 0.5) * d), v[0], v[1], v[2], { ...o, ...e }); } }
  // What burns on afterwards: a lick of flame, then a breath of black smoke, by turns
  fume(at) {
    if (!this.g) return; const flame = this.fires++ & 1; if (!flame && this.live.length > CAP * 0.75) return;
    let b = this.balls.find((e) => e.fume && e.p.distanceToSquared(at) < 0.01); if (!b) { b = this.ball(at, 1, 1e9); b.fume = true; b.low = false; } b.t = 0;
    const x = at.x + (R() - 0.5) * 1.5, z = at.z + (R() - 0.5) * 1.5;
    if (flame) this.lump(b, x, at.y - 0.3, z, 0.2, 1.6, 0, { s0: 0.8, s1: 1.7, rate: 2.5, life: 0.8 + R() * 0.4, heat: 1.35, tau: 0.5, rise: 2.4, d0: 0.8, tint: BLACK }); else this.lump(b, x, at.y + 0.5, z, 0.5, 2, 0.1, { s0: 1, s1: 4.4 + R(), rate: 0.55, life: 4 + R(), heat: 0.7, tau: 0.3, rise: 1.7, d0: 0.4, d1: 0.5, a: 0.8, tint: BLACK, spin: 0.7 });
  }

  update(dt, g) {
    const L = this.live, O = this.order; L.length = O.length = 0; const eye = g.camera.position;
    for (const b of this.balls) { b.t += dt; b.n = b.sx = b.sy = b.sz = b.sr = 0; }
    for (const q of this.pool) {
      if (q.dead) continue; q.t += dt; const b = q.b; b.n++; if (q.t < 0) continue; if (q.t >= q.life) { q.dead = true; b.n--; continue; }
      const dr = Math.exp(-(q.d1 + (q.d0 - q.d1) * Math.exp(-q.t * 3)) * dt); q.vx *= dr; q.vy = q.vy * dr + q.rise * dt; q.vz *= dr; q.x += (q.vx + 0.35) * dt; q.y += q.vy * dt; q.z += (q.vz + 0.18) * dt;
      // walls and ceilings hold it in
      let X = q.x, Z = q.z, dx = X - b.p.x, dz = Z - b.p.z, r = Math.hypot(dx, dz); const lim = b.lim[Math.round(Math.atan2(dz, dx) / TAU * 8 + 8) & 7]; if (r > lim) { X = b.p.x + dx / r * lim; Z = b.p.z + dz / r * lim; r = lim; }
      const foot = q.f0 + (q.f1 - q.f0) * Math.min(1, r / q.far), e = 1 - Math.exp(-q.t * q.rate), size = q.s0 + (q.s1 - q.s0) * e; let y = Math.min(q.y + (q.hug ? foot - q.f0 : 0), b.top - 0.4); if (q.f0 > -9e3) { const lo = foot + size * 0.1; if (y < lo) { y = lo; if (q.y < lo && q.vy < 0) q.vy = 0; } }
      const u = q.t / q.life, d = Math.hypot(X - eye.x, y - eye.y, Z - eye.z), al = q.a * Math.min(1, q.t * 30 + 0.4) * (1 - u) ** 0.55 * (1 - u * u) * smoothstep(0.1, 0.42, d / size); b.sx += X; b.sy += y; b.sz += Z; b.sr += 1; L.push(q); if (al < 0.012) continue;
      q.X = X; q.Y = y; q.Z = Z; q.size = size; q.al = al; q.d = d; q.foot = foot; q.hot = q.heat * Math.exp(-q.t / q.tau); O.push(q);
    }
    if (!L.length) { this.mesh.visible = false; if (this.balls.length && !this.pool.some((q) => !q.dead)) this.balls.length = 0; return; }
    for (const b of this.balls) if (b.sr) { b.c.set(b.sx / b.sr, b.sy / b.sr, b.sz / b.sr); b.r = 0.5; } // (its middle; how far it reaches comes next)
    for (const q of O) { const b = q.b, w = Math.hypot(q.X - b.c.x, q.Y - b.c.y, q.Z - b.c.z) * 0.8 + q.size * 0.3; if (w > b.r) b.r = w; }
    for (let i = this.balls.length - 1; i >= 0; i--) if (!this.balls[i].n && this.balls[i].t > 0.5) this.balls.splice(i, 1);
    // near ones first: once the picture is covered often enough, those behind are not worth their cost
    O.sort((a, b) => a.d - b.d); const wide = 1 / (2 * Math.tan(g.camera.fov * 0.00873)), asp = 1 / g.camera.aspect; let sum = 0, n = 0;
    for (const q of O) { const h = q.size * wide / Math.max(0.5, q.d); sum += Math.min(1, h * Math.min(1, h * asp) * 0.7); q.al *= 1 - smoothstep(SCREENS * 0.75, SCREENS, sum); if (q.al < 0.012) continue; O[n++] = q; } O.length = n;
    const [A, B, C, D, E] = this.at.map((a) => a.array);
    for (let i = 0; i < n; i++) {
      const q = O[n - 1 - i], b = q.b, j = i * 4, k = i * 3; A[j] = q.X; A[j + 1] = q.Y; A[j + 2] = q.Z; A[j + 3] = q.size; B[j] = q.tile; B[j + 1] = q.turn + q.spin * (1 - Math.exp(-q.t * 1.2)); B[j + 2] = q.al; B[j + 3] = b.shade; C[j] = b.fume ? q.X : b.c.x; C[j + 1] = b.fume ? b.p.y : b.c.y; C[j + 2] = b.fume ? q.Z : b.c.z; C[j + 3] = Math.max(0.8, b.r);
      D[k] = q.foot; D[k + 1] = q.no; D[k + 2] = b.fume ? 1.6 : 9 * Math.exp(-b.t / b.burn) * Math.min(1.5, b.k); E[j] = q.cr; E[j + 1] = q.cg; E[j + 2] = q.cb; E[j + 3] = q.hot;
    }
    for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; lightUp(this.u, g);
  }
}