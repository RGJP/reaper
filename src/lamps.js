// The bases' floodlights at night. Real lights for all would cost too much (torch.js lends a few), so each one is drawn: its
// lit panels and their glare, a little light in the air and a pool of it where it falls. Standing in that pool, the
// guards see you as well as by day.
import * as THREE from 'three';
import { SHINE } from './look.js';
import { airs, beam, beamed, clipBeam } from './torch.js';
import { seeThrough } from './physics.js';
import { LAY, SURF_GLSL, surfUniforms } from './surface.js';
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), FIRE = 6; // metres

let glowTex = null;
export function glow() {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,250,232,1)'); gr.addColorStop(0.2, 'rgba(255,236,190,0.55)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c);
  }
  return glowTex;
}

// The same for a light seen against the dark, fading so gently that no end to it shows (a straight fade ends in a rim).
let softTex = null;
export function softGlow() {
  if (!softTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 20; i++) gr.addColorStop(i / 20, `rgba(255,240,215,${(Math.exp(-i / 20 * 3.2) * (1 - i / 20) ** 2).toFixed(4)})`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); softTex = new THREE.CanvasTexture(c);
  }
  return softTex;
}

// Sun off a scope's lens: a hard white point, a tight falloff round it and only a breath of glare. Fog is left out, as
// it would add its own grey to the glow.
let glintTex = null;
export function glintMat() {
  if (!glintTex) {
    const N = 64, c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), im = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const r = Math.hypot((i % N) + 0.5 - N / 2, Math.floor(i / N) + 0.5 - N / 2) / (N / 2), edge = Math.max(0, 1 - r);
      const a = Math.min(1, 1.8 * Math.exp(-((r / 0.19) ** 2)) + 0.24 * Math.exp(-r * 5) * edge);
      im.data.set([255, 255, 255, Math.round(a * 255)], i * 4);
    }
    x.putImageData(im, 0, 0); glintTex = new THREE.CanvasTexture(c);
  }
  return new THREE.SpriteMaterial({ map: glintTex, ...SHINE, depthWrite: false, transparent: true, fog: false });
}

// What a floodlight looks like: three lit panels in dark housings, blinding from the front, dimmer from the side, and from
// behind nothing but the housings. Round each panel the glare the eye makes of it, which goes by how squarely it faces the eye.
const HEADS = [-0.5, 0, 0.5], TILT = 0.4; // across the bar, and how far they look down (props.js floodlight)
const NEAR = `attribute vec3 at, ax; attribute float k; varying vec2 vQ; varying float vF;`;
const add = { transparent: true, depthWrite: false, ...SHINE, fog: false };
const panelMat = () => new THREE.ShaderMaterial({ side: THREE.FrontSide, fog: false,
  vertexShader: NEAR + ` void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize((modelViewMatrix * vec4(ax, 0.0)).xyz); vF = k * (0.25 + 0.75 * max(0.0, dot(n, normalize(-p.xyz)))); vQ = at.xy; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec2 vQ; varying float vF;
    void main() { vec2 q = abs(vQ); float edge = smoothstep(1.0, 0.8, q.x) * smoothstep(1.0, 0.74, q.y), hot = exp(-dot(vQ * vec2(1.0, 1.5), vQ * vec2(1.0, 1.5)) * 1.6);
      gl_FragColor = vec4(mix(vec3(0.02), vec3(1.0, 0.95, 0.84) * (0.9 + 3.4 * hot) * vF, edge * step(0.01, vF)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const glareMat = () => new THREE.ShaderMaterial({ ...add,
  vertexShader: NEAR + ` void main() { vec3 o = (modelViewMatrix * vec4(at, 1.0)).xyz, n = normalize((modelViewMatrix * vec4(ax, 0.0)).xyz); float d = length(o), f = dot(n, -o / d), s = smoothstep(-0.05, 0.35, f), h = pow(max(f, 0.0), 5.0);
      vF = k * (0.16 * s + 0.8 * h) * exp(-d * 0.006); vQ = position.xy; o += -o / d * 0.1; o.xy += position.xy * (0.35 + 0.95 * h) * (0.8 + d * 0.032); gl_Position = projectionMatrix * vec4(vF > 0.002 ? o : vec3(0.0, 0.0, 9.0), 1.0); }`,
  fragmentShader: `varying vec2 vQ; varying float vF;
    void main() { float r = length(vQ), a = exp(-r * r * 40.0) * 0.8 + exp(-r * 4.2) * 0.5 * (1.0 - r) * (1.0 - r) * step(r, 1.0); gl_FragColor = vec4(vec3(1.0, 0.94, 0.82) * a * vF, 1.0);
#include <finish_light>
 }` });

// whether a lamp's light gets to the player where he is (or to somebody at p, h: how high the middle of him is, near: how much of what is round him does not count): not under the deck it stands on, nor indoors, nor behind a wall
const mid = (P) => (P.prone ? 0.3 : P.crouch ? 0.8 : 1.2);
export function falls(g, l, p = g.player.pos, h0 = mid(g.player), near = g.player.riding ? 2.5 : 0.6) {
  if (p.y > l.y) return false; _a.set(l.x, l.y, l.z); _b.set(p.x - l.x, p.y + h0 - l.y, p.z - l.z); const d = _b.length(); _b.divideScalar(d);
  const h = g.physics.raycast(_a, _b, d, seeThrough); return !h || h.t > d - near;
}

// visible light only: glows, pools and beams, which a thermal sight does not see
export const LIGHT_MATS = new Set();
export class Lamps {
  constructor(game) {
    this.g = game; this.list = game.world.lamps || []; this.built = false; this.t = 0;
  }
  build() {
    const g = this.g, W = g.world;
    const n = this.list.length * 3, P = [], A = [], X = [], I = [], GP = [], GA = [], GX = []; // every panel and every glare on the map, a draw call each
    const poolMat = new THREE.MeshBasicMaterial({ map: glow(), ...SHINE, depthWrite: false, transparent: true, opacity: 0.75, color: '#ffe3b0', vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4 });
    // (on bare earth, l.earth, 1 there and 2 where water lies on it, the light shows the stones and grit it falls on: laid on evenly it hid them, like a fog on the ground)
    poolMat.onBeforeCompile = (sh) => { surfUniforms(sh); sh.vertexShader = 'attribute float earth; varying vec3 vE;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vE = vec3(position.xz + position.y * 0.7, earth);');
      sh.fragmentShader = 'varying vec3 vE;\n' + SURF_GLSL + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 if (vE.z > 0.5) { float grit = surfC(vE.xy * 0.42, ${LAY.soil}.0).g * (0.4 + 0.6 * surfC(vec2(vE.x * 0.8 - vE.y * 0.6, vE.x * 0.6 + vE.y * 0.8) * 0.081, ${LAY.soil}.0).g); diffuseColor.rgb *= (0.3 + 0.6 * min(grit * sqrt(grit), 1.6)) * (1.0 - 0.94 * clamp(vE.z - 1.0, 0.0, 1.0)); }`); };
    const pools = [], poolUv = [], poolEarth = [], poolIx = [], still1 = (c) => seeThrough(c) || c.kind === 'vehicle';
    LIGHT_MATS.add(poolMat); this.poolMat = poolMat;
    this.group = new THREE.Group(); g.scene.add(this.group);
    const still = (this.beams = new THREE.Group()); this.group.add(still); // (nothing to be drawn, only where the lights are and which are lit: Torches. Placed once, and left out of the draw: skyline.js)
    for (const l of this.list) {
      const fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw), reach = (l.y - W.floorAt(l.x, l.z)) * 1.3;
      const rx = Math.cos(l.yaw), rz = -Math.sin(l.yaw), cs = Math.cos(TILT), sn = Math.sin(TILT), ax = [fx * cs, -sn, fz * cs], up = [fx * sn, cs, fz * sn];
      l.first = P.length / 12;
      for (const h of HEADS) {
        const c = [l.x + rx * h - fx * 0.008, l.y - 0.009, l.z + rz * h - fz * 0.008], b = P.length / 3; // just proud of the lens
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          P.push(c[0] + rx * u * 0.165 + up[0] * v * 0.115, c[1] + up[1] * v * 0.115, c[2] + rz * u * 0.165 + up[2] * v * 0.115); A.push(u, v, 0); X.push(...ax);
          GP.push(u, v, 0); GA.push(...c); GX.push(...ax);
        }
        I.push(b, b + 2, b + 1, b, b + 3, b + 2, b, b + 1, b + 2, b, b + 2, b + 3);
      }
      const b = beam({ haze: 4, spread: 0.75, w: 0.5, range: 60, angle: 0.95, power: 95, bright: 0.16, late: 22, bare: true }); b.position.set(l.x, l.y, l.z); b.lookAt(l.x + fx * reach, W.floorAt(l.x + fx * reach, l.z + fz * reach), l.z + fz * reach); b.rotateY(Math.PI); still.add(b); l.beam = b;
      clipBeam(b, g.physics); // they never move: cut short once, at whatever is in the way
      // the pool of light on the ground: as far out as the lamp is aimed, or nearer in if a wall, a roof or the edge of a deck comes first
      const foot = W.floorAt(l.x, l.z), down = (X, Z) => { const y = W.floorAt(X, Z); _a.set(l.x, l.y, l.z); _b.set(X - l.x, y - l.y, Z - l.z); const dl = _b.length(), h = g.physics.raycast(_a, _b.divideScalar(dl), dl, still1); return !h || h.terrain || h.t > dl - 0.6; };
      l.px = l.x + fx * reach; l.pz = l.z + fz * reach; l.pr = l.pr0 = 0;
      for (const k of [1, 0.8, 0.6, 0.45, 0.3]) {
        const X = l.x + fx * reach * k, Z = l.z + fz * reach * k; if (Math.abs(W.floorAt(X, Z) - foot) > 3) continue;
        let n = 0; if (!down(X, Z)) for (let a = 0; a < 8; a++) { const r = a & 1 ? 4.5 : 2.5; if (down(X + Math.cos(a * 0.785) * r, Z + Math.sin(a * 0.785) * r)) n++; } else n = 8; // (something stands in the middle of it: most of it is lit all the same)
        if (n > 4) { l.px = X; l.pz = Z; l.pr = l.pr0 = 7.5; break; }
      }
      if (!l.pr) continue;
      const w = l.pr * 1.2, py = W.floorAt(l.px, l.pz); l.pool = pools.length / 3; let even = true; // (its own corners in the one mesh, to dim as its heads are shot out)
      for (let a = 0; a < 24 && even; a++) { const r = a & 1 ? 7.5 : 4, y = W.floorAt(l.px + Math.cos(a * 0.262) * r, l.pz + Math.sin(a * 0.262) * r) - py; if (y > 0.12 || y < -0.3) even = false; }
      l.py = py; l.even = even; const over = l.earth && l.earth.over, n = over ? 40 : even ? 1 : 24, Y = [], T = [], lift = (a, b) => Math.min(0.35, 0.1 + 0.15 * (Math.abs(W.heightAt(a + 0.4, b) - W.heightAt(a - 0.4, b)) + Math.abs(W.heightAt(a, b + 0.4) - W.heightAt(a, b - 0.4)))); // (on a slope it lies along the ground, and it ends where a deck or a quay does)
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = 1 - j / n * 2, X = l.px + u * w, Z = l.pz - v * w, y = even ? py : W.floorAt(X, Z); Y.push(y); const t = !even && Math.abs(y - W.heightAt(X, Z)) < 0.05; T.push(t); pools.push(X, y + (even ? 0.06 : t ? lift(X, Z) : 0.1) + (over ? over(X, Z) : 0), Z); poolEarth.push(l.earth ? 1 + l.earth.wet(X, Z) : 0); poolUv.push(u * 0.5 + 0.5, v * 0.5 + 0.5); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, c = a + n + 1, q = [Y[a], Y[a + 1], Y[c], Y[c + 1]], o = l.pool; if (Math.max(...q) - Math.min(...q) > (T[a] && T[a + 1] && T[c] && T[c + 1] ? 6 : 1.8) || Math.abs(q[0] - py) > 7) continue; poolIx.push(o + a, o + c, o + c + 1, o + a, o + c + 1, o + a + 1); }
      l.poolN = pools.length / 3 - l.pool;
    }
    if (pools.length) {
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pools, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(poolUv, 2)); q.setAttribute('earth', new THREE.Float32BufferAttribute(poolEarth, 1)); q.setAttribute('color', this.pa = new THREE.BufferAttribute(new Float32Array(pools.length).fill(1), 3)); q.setIndex(poolIx);
      const m = new THREE.Mesh(q, poolMat); m.frustumCulled = false; m.renderOrder = 58; this.group.add(m); // (all light is drawn before smoke, which hides it: smoke.js, 59)
    }
    if (this.list.length) this.group.add(this.air = airs(this.list.map((l) => l.beam))), LIGHT_MATS.add(this.air.material);
    this.k = new Float32Array(n * 4).fill(1);
    const mk = (p, a, x, mat, order) => { const q = new THREE.BufferGeometry(), F = (d, w) => new THREE.Float32BufferAttribute(d, w); q.setAttribute('position', F(p, 3)); q.setAttribute('at', F(a, 3)); q.setAttribute('ax', F(x, 3)); q.setAttribute('k', this.ka || (this.ka = new THREE.BufferAttribute(this.k, 1))); q.setIndex(I); const m = new THREE.Mesh(q, mat); m.frustumCulled = false; m.renderOrder = order; LIGHT_MATS.add(mat); this.group.add(m); };
    mk(P, A, X, panelMat(), 0); mk(GP, GA, GX, glareMat(), 58.6);
    still.updateWorldMatrix(true, true); still.updateMatrixWorld = () => {};
    this.built = true;
    for (const l of this.list) if (l.earth || (l.heads !== undefined && l.heads < 3) || (l.poi && l.poi.power === false)) this.refresh(l);
  }
  // a lamp head shot out: a third less light, none with the last of them (lights.js)
  refresh(l) {
    if (!this.built) return; // built later, already as it is
    const k = l.poi && l.poi.power === false ? 0 : (l.heads ?? 3) / 3; // the base's power cut: all dark
    l.beam.visible = k > 0; HEADS.forEach((h, i) => { const on = k > 0 && !(l.hs && l.hs[i] && l.hs[i].dead) ? 1 : 0; this.k.fill(on, (l.first + i) * 4, (l.first + i) * 4 + 4); }); this.ka.needsUpdate = true;
    l.beam.userData.k = Math.sqrt(k); if (k > 0) clipBeam(l.beam, this.g.physics);
    l.pr = (l.pr0 || 0) * Math.sqrt(k);
    // (in its colour: how see-through a corner is never reaches the shader, carry.js)
    if (l.pool !== undefined) { const [r, v, b] = l.earth ? l.earth.tint : [1, 1, 1]; const own = l.hole ? 0 : k; for (let i = 0; i < l.poolN; i++) this.pa.setXYZ(l.pool + i, own * r, own * v, own * b); this.pa.needsUpdate = true;
      if (l.hole) { const { m, shade } = l.hole, c = m.geometry.attributes.color; for (let i = 0; i < shade.length; i++) c.setXYZ(i, k * r * shade[i], k * v * shade[i], k * b * shade[i]); c.needsUpdate = true; } }
    this.air.put();
  }
  // A crater blown where a lamp shines, or filled in again (wreckage.js)
  dug(p, r) { if (this.built) for (const l of this.list) if (l.pool !== undefined && Math.hypot(l.px - p.x, l.pz - p.z) < r + l.pr0 * 1.7) l.stale = this.stale = true; }
  // The pool of that lamp laid out afresh, on the small squares of the craters themselves: down into the hole, bright on the side of it that
  // faces the lamp and dark behind the edge that is in between
  relay(l) {
    const g = this.g, W = g.world, { CS, HALF } = W.craters, F = 8, S = CS / F, w = l.pr0 * 1.2, gx0 = Math.floor((l.px - w + HALF) / S), gz0 = Math.floor((l.pz - w + HALF) / S), N = Math.ceil(2 * w / S) + 2, n = N * N, H = new Float32Array(n), on = new Uint8Array(n), over = l.earth && l.earth.over; let any = false; l.stale = false;
    if (l.hole) { l.hole.m.removeFromParent(); l.hole.m.geometry.dispose(); l.hole = null; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const gx = gx0 + i, gz = gz0 + j, y = Math.max(W.craters.fine(gx, gz), W.scars.fine(gx, gz)); if (y > -1e8) { H[j * N + i] = y + 0.05; on[j * N + i] = 1; any = true; } }
    if (any) {
      const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), earth = new Float32Array(n), shade = new Float32Array(n).fill(1), ix = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, X = (gx0 + i) * S - HALF, Z = (gz0 + j) * S - HALF; if (!on[o]) H[o] = (l.even ? l.py + 0.06 : W.floorAt(X, Z) + 0.12) + (over ? over(X, Z) : 0); pos[o * 3] = X; pos[o * 3 + 1] = H[o]; pos[o * 3 + 2] = Z; uv[o * 2] = (X - l.px) / w * 0.5 + 0.5; uv[o * 2 + 1] = (l.pz - Z) / w * 0.5 + 0.5; earth[o] = on[o] ? 1 : l.earth ? 1 + l.earth.wet(X, Z) : 0; }
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
        const o = j * N + i; if (!on[o]) continue; const x = l.x - pos[o * 3], y = l.y - H[o], z = l.z - pos[o * 3 + 2], far = Math.hypot(x, z) || 1, a = (H[o - 1] - H[o + 1]) / (2 * S), b = (H[o - N] - H[o + N]) / (2 * S); let k = Math.max(0, (a * x + y + b * z) / (y * Math.hypot(a, 1, b)));
        for (let q = 1; q < 14 && k > 0; q++) { const d = q * S, u = Math.round(i + x / far * q), v = Math.round(j + z / far * q); if (u < 0 || v < 0 || u >= N || v >= N || d > far) break; const up = H[v * N + u] - (H[o] + y / far * d); if (up > 0) k *= Math.max(0, 1 - up * 2.5); }
        shade[o] = 0.2 + 0.8 * Math.min(1.15, k); // (never quite black: the far side of the hole throws some of it back)
      }
      for (let q = 0; q < 2; q++) { const was = shade.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = j * N + i; if (on[o]) shade[o] = was[o] * 0.4 + (was[o - 1] + was[o + 1] + was[o - N] + was[o + N]) * 0.15; } } // (a lamp is no point: a soft edge)
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1, q = [H[a], H[b], H[c], H[d]]; if (!(on[a] || on[b] || on[c] || on[d]) && Math.max(...q) - Math.min(...q) > 1.8 || Math.abs(q[0] - l.py) > 7) continue; ix.push(a, c, b, c, d, b); }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); q.setAttribute('earth', new THREE.BufferAttribute(earth, 1)); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); q.setIndex(ix);
      const m = new THREE.Mesh(q, this.poolMat); m.renderOrder = 58; this.group.add(m); l.hole = { m, shade };
    }
    this.refresh(l);
  }
  // Is there light on somebody at p: a floodlight's pool, a room with its lamps on, a wood fire a few steps off, or a torch, headlights or a searchlight turned on him?
  pooled(p, h, near) { for (const l of this.list) if (Math.hypot(p.x - l.px, p.z - l.pz) < l.pr && falls(this.g, l, p, h, near)) return true; return false; }
  shone(p, h = 1.2, near = 0.6) {
    const g = this.g, W = g.world; if ((W.rooms && W.rooms.shines(p)) || this.pooled(p, h, near)) return true; _c.set(p.x, p.y + h, p.z);
    for (const f of W.hearths || []) { const d = f.distanceTo(_c); if (d < FIRE && (d < 1 || !g.physics.raycast(_a.copy(f).setY(f.y + 0.3), _b.copy(_c).sub(_a).normalize(), d - near, seeThrough))) return true; }
    return beamed(g, _c, near);
  }
  update(dt) {
    const g = this.g, night = g.tod && g.tod.night;
    if (night && !this.built) this.build();
    if (this.group) this.group.visible = !!night; if (night && this.stale) { this.stale = false; for (const l of this.list) if (l.stale) this.relay(l); }
    const pl = g.player, p = pl.pos; if (!night && !g.world.below(p)) { pl.lit = pl.pool = false; return; }
    if ((this.t -= dt) > 0) return;
    this.t = 0.25;
    const h = mid(pl), near = pl.riding ? 2.5 : 0.6; pl.pool = this.pooled(p, h, near) || !!(g.campaign.sweep && g.campaign.sweep.lit); // (or in a searchlight: airbase.js)
    pl.lit = pl.pool || this.shone(p, h, near); // (then the guards see him as by day)
  }
}
