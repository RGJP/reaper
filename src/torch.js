// Hand-held and vehicle lights at night, as they really look: hardly a beam at all, only a soft bright haze just off the
// lens where the air catches it, a glare when it is turned on you, and above all the place it points at lit up, with a
// tight bright spot in a wide dim spill. That light is real: a few spotlights, lent to whichever lamps matter most.
import * as THREE from 'three';
import { SHINE } from './look.js';
import { seeThrough } from './physics.js';
import { noiseMap } from './surface.js';
import { PHONE } from './perf.js';

// ---- three.js's spotlight, made to fall like a torch's ----
// Skipped altogether when none is lit (by day they cost next to nothing). A reflector throws a hot spot in the middle of
// its cone; and grass, gravel and cloth all have something facing a light that comes in low, so it is bent toward the surface.
const swap = (chunk, a, b) => { const C = THREE.ShaderChunk; if (!C[chunk].includes(a)) { console.error('torch: three.js shader changed', a); return; } C[chunk] = C[chunk].replace(a, b); };
{
  const C = THREE.ShaderChunk, i = C.lights_fragment_begin.indexOf('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )');
  if (i < 0) console.error('torch: three.js shader changed');
  else {
    let s = C.lights_fragment_begin.slice(i), end = s.indexOf('#pragma unroll_loop_end');
    let L = s.slice(0, end); const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
    if (!L.includes(call)) console.error('torch: three.js shader changed');
    L = L.replace(call, `if ( directLight.visible ) { directLight.color *= smoothstep( -0.12, 0.1, dot( geometryNormal, directLight.direction ) ); directLight.direction = normalize( directLight.direction + geometryNormal * 0.42 ); ${call} }`)
      .replace('#pragma unroll_loop_start', 'if ( spotLights[ 0 ].distance > 0.01 ) {\n\t#pragma unroll_loop_start');
    C.lights_fragment_begin = C.lights_fragment_begin.slice(0, i) + L + '#pragma unroll_loop_end\n\t}' + s.slice(end + '#pragma unroll_loop_end'.length);
  }
  // the same for the one point light (gunfire in the dark, a flashbang: campaign.js), which is always there and mostly out:
  // were it put in and taken out, every shader would be needed twice over
  const j = C.lights_fragment_begin.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'), p = C.lights_fragment_begin.slice(j), q = p.indexOf('#pragma unroll_loop_end') + '#pragma unroll_loop_end'.length;
  if (j < 0) console.error('torch: three.js shader changed'); else C.lights_fragment_begin = C.lights_fragment_begin.slice(0, j) + p.slice(0, q).replace('#pragma unroll_loop_start', 'if ( pointLights[ 0 ].distance > 0.01 ) {\n\t#pragma unroll_loop_start') + '\n\t}' + p.slice(q);
  swap('lights_pars_begin', 'light.color = spotLight.color * spotAttenuation;', 'light.color = spotLight.color * ( spotAttenuation * 0.2 + 1.5 * smoothstep( mix( spotLight.coneCos, 1.0, 0.86 ), 1.0, angleCos ) );');
}

// ---- what is seen of the lamp itself ----
export const TORCH_AIR = { value: 1 }; // more in the air to light up: rain, fog, falling snow
const clock = { value: 0 };
let hazeMat = null, glareMat = null, lensMat = null, lensGeo = null, strip = null, quad = null;
export const torchMats = (t) => [hazeMat, glareMat, t.glows.air.material, t.glows.glare.material];
function make() {
  const add = { transparent: true, depthWrite: false, ...SHINE, side: THREE.DoubleSide, fog: false };
  // a ribbon along the light's axis, always turned flat to the eye: soft at its sides, bright at the lens, soon gone
  hazeMat = new THREE.ShaderMaterial({ ...add,
    uniforms: { uLen: { value: 3 }, uHaze: { value: 2 }, uSpread: { value: 0.2 }, uW: { value: 0.03 }, uPow: { value: 1 }, uAir: TORCH_AIR, uT: clock, uNoise: { value: noiseMap } },
    vertexShader: `uniform float uLen, uSpread, uW; varying vec2 vQ; varying float vD, vE;
      void main() { vec3 o = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, ax = normalize((modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0)).xyz); float d = position.y * position.y * uLen; vec3 p = o + ax * d, sd = cross(ax, normalize(p)); float sl = length(sd);
        vE = smoothstep(0.02, 0.35, sl); p += sd / max(sl, 1e-3) * position.x * (uW + d * uSpread); vQ = vec2(position.x, position.y); vD = d; gl_Position = projectionMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uLen, uHaze, uPow, uAir, uT; uniform sampler2D uNoise; varying vec2 vQ; varying float vD, vE;
      void main() { float side = exp(-vQ.x * vQ.x * 4.2) - 0.015, n = texture2D(uNoise, vec2(vD * 0.16 - uT * 0.05, vQ.x * 0.12 + uT * 0.013)).r;
        float a = max(side, 0.0) * exp(-vD / uHaze * 1.9) / (1.0 + vD * 1.1 / uHaze) * (1.0 - smoothstep(uLen * 0.7, uLen, vD)) * (0.55 + 0.9 * n) * vE;
        gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * a * uPow * uAir * 0.55, 1.0);
#include <finish_light>
 }` });
  // the lens seen head on: a hard point with a bloom about it, fading away as it turns aside
  glareMat = new THREE.ShaderMaterial({ ...add, uniforms: { uPow: { value: 1 } },
    vertexShader: `uniform float uPow; varying vec2 vQ; varying float vF;
      void main() { vec3 o = (modelViewMatrix * vec4(0.0, 0.0, -0.02, 1.0)).xyz, ax = normalize((modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0)).xyz); float f = max(dot(ax, normalize(-o)), 0.0), d = length(o); vF = 0.12 + 0.35 * f * f + 1.6 * pow(f, 14.0); vQ = position.xy;
        o += normalize(-o) * 0.12; o.xy += position.xy * (0.1 + 0.26 * f + 1.1 * pow(f, 14.0)) * (0.6 + d * 0.035) * sqrt(uPow); gl_Position = projectionMatrix * vec4(o, 1.0); }`,
    fragmentShader: 'varying vec2 vQ; varying float vF; void main() { float r = length(vQ); float a = exp(-r * r * 60.0) * 2.4 + exp(-r * 5.5) * 0.5 * (1.0 - smoothstep(0.6, 1.0, r)); gl_FragColor = vec4(vec3(0.92, 0.96, 1.0) * a * vF, 1.0);\n#include <finish_light>\n}' });
  lensMat = new THREE.MeshBasicMaterial({ color: '#f6f9ff' }); lensGeo = new THREE.SphereGeometry(0.02, 8, 6);
  const P = [], I = [], N = 12; for (let i = 0; i <= N; i++) { P.push(-1, i / N, 0, 1, i / N, 0); if (i < N) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  strip = new THREE.BufferGeometry(); strip.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); strip.setIndex(I); quad = new THREE.PlaneGeometry(2, 2);
}
const lamps = new Set();
// haze: metres of bright air off the lens; spread: how fast it widens; range: how far the light carries; angle: half the
// cone; power: candela, more or less; real: false for a light that lights nothing itself (its pool is drawn)
export function beam({ haze = 1.5, spread = 0.2, w = 0.028, range = 45, angle = 0.44, power = 46, bright = 1, real = true, lens = 1, late = 0, bare = false } = {}) { // bare: the air only, its lens and glare drawn by someone else
  if (!hazeMat) make();
  const m = new THREE.Mesh(strip, hazeMat); m.renderOrder = 58.4;
  const u = (m.userData = { haze, spread, w, range, angle, power, bright, real, late, bare, lens, hit: range, k: 1 }); // late: metres by which others go before it, when there are not lights enough
  m.onBeforeRender = () => { const q = hazeMat.uniforms; q.uLen.value = Math.min(u.hit, u.haze * 3.2); q.uHaze.value = u.haze; q.uSpread.value = u.spread; q.uW.value = u.w; q.uPow.value = u.bright * u.k; hazeMat.uniformsNeedUpdate = true; };
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1 + haze * 3.2 * (1 + spread)); // (their shaders place them: no nearer than this will do)
  if (bare) { lamps.add(m); return m; }
  const l = new THREE.Mesh(lensGeo, lensMat); l.scale.setScalar(lens); m.add(l);
  const g = new THREE.Mesh(quad, glareMat); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 16 * Math.sqrt(Math.max(1, bright * lens))); g.renderOrder = 58.6; g.onBeforeRender = () => { glareMat.uniforms.uPow.value = u.bright * u.k * lens; glareMat.uniformsNeedUpdate = true; }; m.add(g); m.layers.mask = g.layers.mask = 0; // (drawn with all the others: Glows)
  lamps.add(m); return m;
}
// The air lit by lamps that never move, all in one draw. put(): after one of them has changed.
export function airs(list) {
  const n = strip.attributes.position.count, N = n * list.length, g = new THREE.BufferGeometry(), O = new Float32Array(N * 3), A = new Float32Array(N * 3), Q = new Float32Array(N * 3), L = new Float32Array(N * 2), I = [], u0 = list[0].userData;
  list.forEach((m, i) => {
    m.updateWorldMatrix(true, false); m.matrixWorld.decompose(_o, _q, _s); _d.set(0, 0, -1).applyQuaternion(_q);
    for (let k = 0; k < n; k++) { const j = i * n + k; Q.set([strip.attributes.position.getX(k), strip.attributes.position.getY(k), 0], j * 3); O.set(_o.toArray(), j * 3); A.set(_d.toArray(), j * 3); }
    for (const k of strip.index.array) I.push(k + i * n); m.layers.mask = 0; // (there still, to lend its light: Torches)
  });
  g.setAttribute('position', new THREE.BufferAttribute(Q, 3)); g.setAttribute('from', new THREE.BufferAttribute(O, 3)); g.setAttribute('way', new THREE.BufferAttribute(A, 3)); g.setAttribute('lit', new THREE.BufferAttribute(L, 2)); g.setIndex(I);
  const swapped = (s, l) => l.reduce((t, [a, b]) => { if (!t.includes(a)) console.error('airs', a); return t.replace(a, b); }, s), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...SHINE, side: THREE.DoubleSide, fog: false,
    uniforms: { uHaze: { value: u0.haze }, uSpread: { value: u0.spread }, uW: { value: u0.w }, uAir: TORCH_AIR, uT: clock, uNoise: { value: noiseMap } },
    vertexShader: swapped(hazeMat.vertexShader, [['uniform float uLen, uSpread, uW;', 'uniform float uSpread, uW; attribute vec3 from, way; attribute vec2 lit; varying vec2 vL;'], ['(modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0))', '(viewMatrix * vec4(from, 1.0))'], ['(modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0))', '(viewMatrix * vec4(way, 0.0))'], ['* uLen;', '* lit.x; vL = lit;']]),
    fragmentShader: swapped(hazeMat.fragmentShader, [['uniform float uLen, uHaze, uPow, uAir, uT;', 'uniform float uHaze, uAir, uT; varying vec2 vL;'], ['uLen * 0.7, uLen', 'vL.x * 0.7, vL.x'], ['* uPow', '* vL.y']]) });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 58.4;
  mesh.put = () => { list.forEach((m, i) => { const u = m.userData; for (let k = 0; k < n; k++) { L[(i * n + k) * 2] = Math.min(u.hit, u.haze * 3.2); L[(i * n + k) * 2 + 1] = m.visible ? u.bright * u.k : 0; } }); g.attributes.lit.needsUpdate = true; };
  mesh.put(); return mesh;
}
// The lamps that do move (rifles, headlights, a searchlight), all in two draws: the bright air off each, and its glare.
const MOST = 160, _w = new THREE.Vector3();
export class Glows {
  constructor(scene) {
    if (!hazeMat) make();
    const at = (n) => new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(THREE.DynamicDrawUsage), swapped = (s, l) => l.reduce((t, [a, b]) => { if (!t.includes(a)) console.error('glows', a); return t.replace(a, b); }, s);
    this.from = at(3); this.way = at(3); this.lit = at(4); this.wide = at(1); this.eye = at(4); // eye: where the glare sits, and how strong
    const add = { transparent: true, depthWrite: false, ...SHINE, side: THREE.DoubleSide, fog: false }, geo = (g, l) => { const q = new THREE.InstancedBufferGeometry(); q.setIndex(g.index); q.setAttribute('position', g.attributes.position); for (const [k, a] of l) q.setAttribute(k, a); q.instanceCount = 0; return q; };
    this.air = new THREE.Mesh(geo(strip, [['from', this.from], ['way', this.way], ['lit', this.lit], ['wide', this.wide]]), new THREE.ShaderMaterial({ ...add, uniforms: { uAir: TORCH_AIR, uT: clock, uNoise: { value: noiseMap } },
      vertexShader: swapped(hazeMat.vertexShader, [['uniform float uLen, uSpread, uW;', 'attribute vec3 from, way; attribute vec4 lit; attribute float wide; varying vec3 vL;'], ['(modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0))', '(viewMatrix * vec4(from, 1.0))'], ['(modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0))', '(viewMatrix * vec4(way, 0.0))'], ['* uLen;', '* lit.x; vL = lit.xyz;'], ['(uW + d * uSpread)', '(wide + d * lit.w)']]),
      fragmentShader: swapped(hazeMat.fragmentShader, [['uniform float uLen, uHaze, uPow, uAir, uT;', 'uniform float uAir, uT; varying vec3 vL;'], ['uLen * 0.7, uLen', 'vL.x * 0.7, vL.x'], ['exp(-vD / uHaze', 'exp(-vD / vL.z'], ['1.1 / uHaze', '1.1 / vL.z'], ['* uPow', '* vL.y']]) }));
    this.glare = new THREE.Mesh(geo(quad, [['eye', this.eye], ['way', this.way]]), new THREE.ShaderMaterial({ ...add, uniforms: {},
      vertexShader: swapped(glareMat.vertexShader, [['uniform float uPow;', 'attribute vec4 eye; attribute vec3 way;'], ['(modelViewMatrix * vec4(0.0, 0.0, -0.02, 1.0))', '(viewMatrix * vec4(eye.xyz, 1.0))'], ['(modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0))', '(viewMatrix * vec4(way, 0.0))'], ['sqrt(uPow)', 'sqrt(eye.w)']]), fragmentShader: glareMat.fragmentShader }));
    this.air.renderOrder = 58.4; this.glare.renderOrder = 58.6; for (const m of [this.air, this.glare]) { m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); }
  }
  // just before the frame is drawn, everything being where it will be
  gather(scene) {
    let n = 0;
    for (const m of lamps) {
      if (m.userData.bare || n >= MOST) continue; let p = m; while (p && p.visible && p !== scene) p = p.parent; if (p !== scene) continue;
      const u = m.userData; m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements, l = Math.hypot(e[8], e[9], e[10]) || 1, g = m.children[1], pow = u.bright * u.k;
      this.from.setXYZ(n, e[12], e[13], e[14]); this.way.setXYZ(n, -e[8] / l, -e[9] / l, -e[10] / l); this.lit.setXYZW(n, Math.min(u.hit, u.haze * 3.2), pow, u.haze, u.spread); this.wide.setX(n, u.w);
      _w.set(0, 0, -0.02).applyMatrix4(m.matrixWorld); this.eye.setXYZW(n, _w.x, _w.y, _w.z, g && g.visible ? pow * u.lens : 0); n++;
    }
    for (const m of [this.air, this.glare]) { m.geometry.instanceCount = n; m.visible = n > 0; } if (!n) return;
    for (const [a, k] of [[this.from, 3], [this.way, 3], [this.lit, 4], [this.wide, 1], [this.eye, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }
  }
}
export const dropBeam = (m) => { m.removeFromParent(); lamps.delete(m); };
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
// How far the light gets before something solid is in its way. Returns that as a share of its range.
export function clipBeam(m, physics) {
  const u = m.userData; m.updateWorldMatrix(true, false); m.matrixWorld.decompose(_o, _q, _s); _d.set(0, 0, -1).applyQuaternion(_q);
  const h = physics.raycast(_o, _d, u.range, seeThrough); u.hit = h ? h.t : u.range; for (const q of m.children) q.visible = u.hit > 0.05; return u.hit / u.range;
}

// Does any lamp that is carried, driven or turned about fall on somebody there: a guard's torch, headlights, a searchlight? (c: his chest)
export function beamed(g, c, near = 0.4) {
  for (const m of lamps) {
    const u = m.userData; if (u.bare || u.k <= 0 || !m.visible) continue; const e = m.matrixWorld.elements, x = c.x - e[12], y = c.y - e[13], z = c.z - e[14], d = Math.hypot(x, y, z); if (d > u.range * 0.7 || d < 0.1) continue;
    if (-(x * e[8] + y * e[9] + z * e[10]) / (d * Math.hypot(e[8], e[9], e[10])) < Math.cos(u.angle * 0.85)) continue;
    let p = m; while (p && p.visible && p !== g.scene) p = p.parent; if (p !== g.scene) continue; // (put away with whoever has it)
    if (!g.physics.raycast(_o.set(e[12], e[13], e[14]), _d.set(x / d, y / d, z / d), d - near, seeThrough)) return true;
  }
  return false;
}

// ---- the real light ----
export const SLOTS = PHONE ? 2 : 4; // (every pixel of the night looks at each of them)
export class Torches {
  constructor(game) {
    this.g = game; this.slots = []; if (!hazeMat) make(); this.glows = new Glows(game.scene);
    for (let i = 0; i < SLOTS; i++) { const l = new THREE.SpotLight('#eef3ff', 0, 0.001, 0.44, 0.9, 1.35); game.scene.add(l, l.target); this.slots.push({ l, m: null, k: 0 }); }
  }
  // always SLOTS lights in the scene, lit or not: were their number to change, every shader would be made again
  update(dt) {
    const g = this.g, cam = g.camera.position, off = !(g.tod && g.tod.night) || g.optic === 'thermal'; clock.value = g.time % 1000;
    TORCH_AIR.value = 1 + (g.wx ? (g.wx.rain || 0) * 1.2 + (g.wx.fk || 0) * 0.8 : 0);
    const want = [];
    if (!off) for (const m of lamps) {
      const u = m.userData; if (!u.real || u.k <= 0) continue;
      let p = m, on = true; while (p) { if (!p.visible) { on = false; break; } if (p === g.scene) break; p = p.parent; } if (!on || !p) continue;
      m.matrixWorld.decompose(_o, _q, _s); _d.set(0, 0, -1).applyQuaternion(_q);
      const near = Math.min(u.hit, 14); _p.copy(_o).addScaledVector(_d, near); const s = Math.min(_p.distanceTo(cam), _o.distanceTo(cam)) + u.late - (this.slots.some((q) => q.m === m) ? 5 : 0); // (one already lent a light keeps it unless another is clearly nearer)
      if (s < 95) want.push([s, m]);
    }
    want.sort((a, b) => a[0] - b[0]); const take = want.slice(0, SLOTS).map((w) => w[1]);
    for (const q of this.slots) if (q.m && !take.includes(q.m)) { q.k -= dt * 5; if (q.k <= 0) { q.m = null; q.k = 0; } }
    for (const m of take) if (!this.slots.some((q) => q.m === m)) { const q = this.slots.find((x) => !x.m); if (q) { q.m = m; q.k = 0; } }
    // the first is the one the shader looks at to see whether any is lit
    this.slots.sort((a, b) => (b.m ? 1 : 0) - (a.m ? 1 : 0)); const any = this.slots.some((q) => q.m);
    this.slots.forEach((q, i) => {
      const l = this.lights[i], m = q.m; if (!m) { l.intensity = 0; l.distance = any && i === 0 ? 0.02 : 0.001; return; }
      if (take.includes(m)) q.k = Math.min(1, q.k + dt * 6); const u = m.userData;
      m.matrixWorld.decompose(_o, _q, _s); _d.set(0, 0, -1).applyQuaternion(_q); l.position.copy(_o); l.target.position.copy(_o).add(_d); l.updateMatrixWorld(); l.target.updateMatrixWorld();
      l.angle = u.angle; l.intensity = u.power * u.k * q.k * (g.optic === 'nvg' ? 0.4 : 1); u.reach = u.reach === undefined ? u.hit : u.reach + (u.hit - u.reach) * Math.min(1, dt * 14);
      l.distance = Math.min(u.range, u.reach * 1.35 + 2.5); // it does not carry far past what it strikes: no light through walls
    });
  }
  get lights() { return this._l || (this._l = this.slots.map((q) => q.l)); }
}
