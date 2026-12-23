// What lies under Saltreach Harbour: the divers' tunnel from the boat shed's dock (out under the quay, down a shaft, two
// turns, and out through the nets), and the deep berth it leads to: two submarines on their cradles under floodlights, with
// moored mines all round. Three charges on the weak points of each, thirty seconds to get clear, and it breaks up and settles.
//
// It is dark down there, so the lamps are the light: what each surface gets of them is worked out once, vertex by vertex, and
// costs nothing to draw. Nothing of this is drawn at all unless the player is under water near it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as P from './props.js';
import { bakeGeometry, painted } from './merge.js';
import { weathered } from './surface.js';
import { AT, BED, BOATS, DECK, DOCK, KEEL, NET, TUNNEL, inBerth, inTunnel } from './harbour.js';
import { clamp, lerp, mulberry32, smoothstep } from './util.js';
import { buzz } from './haptics.js';

export const FUSE = 30; // seconds from the last charge on a hull to its going off
const PLANT = 4.2, REACH = 2.6, BLAST = 25;
const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const _a = V(0, 0, 0), _b = V(0, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const LAMP = { cold: [0.62, 0.95, 0.9], warm: [1.0, 0.72, 0.38], red: [1.0, 0.16, 0.08], amber: [1.0, 0.55, 0.12] };

// ---- the one material ---- (deep: the lamps' light on it, and how much of the light from above gets there)
const deepU = { uFlash: { value: new THREE.Vector4(0, 0, 0, 0) }, uLamps: { value: 1 } };
const deepMat = weathered(new THREE.MeshLambertMaterial({ vertexColors: true }));
{ const was = deepMat.onBeforeCompile;
  deepMat.onBeforeCompile = (sh, r) => {
    was(sh, r); Object.assign(sh.uniforms, deepU);
    sh.vertexShader = 'attribute vec4 deep; varying vec4 vDeep; varying vec3 vDw;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 dq = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        dq = instanceMatrix * dq;
        #endif
        vDw = (modelMatrix * dq).xyz; vDeep = deep; }`);
    sh.fragmentShader = 'uniform vec4 uFlash; uniform float uLamps; varying vec4 vDeep; varying vec3 vDw;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directDiffuse *= vDeep.a; reflectedLight.indirectDiffuse *= vDeep.a;
      { vec3 fd = uFlash.xyz - vDw; reflectedLight.indirectDiffuse += diffuseColor.rgb * (vDeep.rgb * uLamps + vec3(1.0, 0.62, 0.3) * uFlash.w / (1.0 + dot(fd, fd) * 0.02)); }`);
  };
  deepMat.customProgramCacheKey = () => 'deep'; }

// ---- lights seen as lights: soft points, the beams of the floodlights, and everything a blast throws up ----
const fxU = { uTime: { value: 0 }, uFar: { value: 40 }, uPx: { value: 900 }, uOn: { value: [1, 1, 1, 1, 1, 1, 1, 1] } };
const add = { transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending };
const haloMat = new THREE.ShaderMaterial({ ...add, uniforms: fxU,
  vertexShader: `attribute vec3 tint; attribute vec3 how; uniform float uTime, uFar, uPx; uniform float uOn[8]; varying vec3 vC;
    void main() { vec4 v = viewMatrix * vec4(position, 1.0); float d = length(v.xyz), k = uOn[int(how.y + 0.5)];
      if (how.z > 2.5) k *= step(0.5, fract(uTime * 0.9 + how.z)); else if (how.z > 1.5) k *= 0.45 + 0.55 * sin(uTime * 4.0 + position.x); else if (how.z > 0.5) k *= 0.55 + 0.45 * step(0.13, fract(sin(floor(uTime * 11.0) + position.z) * 437.5)) * step(0.2, fract(uTime * 0.37 + position.x));
      vC = tint * k * (1.0 - smoothstep(uFar * 0.2, uFar * 1.5, d)) * smoothstep(0.25, 1.2, d); gl_Position = projectionMatrix * v; gl_PointSize = k < 0.01 ? 0.0 : clamp(uPx * how.x / max(d, 0.4), 1.0, 260.0); }`,
  fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, g = max(1.0 - r, 0.0); gl_FragColor = vec4(vC * (g * g * 0.55 + smoothstep(0.82, 1.0, g) * 1.2), 1.0); }' });
const beamMat = new THREE.ShaderMaterial({ ...add, uniforms: fxU, side: THREE.DoubleSide, forceSinglePass: true,
  vertexShader: 'attribute vec4 tint; uniform float uFar; varying vec4 vC; varying vec3 vN, vV; void main() { vec4 v = viewMatrix * vec4(position, 1.0); vN = normalize(mat3(viewMatrix) * normal); vV = -v.xyz; vC = tint; vC.a *= 1.0 - smoothstep(uFar * 0.4, uFar * 1.35, length(v.xyz)); gl_Position = projectionMatrix * v; }',
  fragmentShader: 'uniform float uOn[8]; varying vec4 vC; varying vec3 vN, vV; void main() { float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vC.rgb * vC.a * f * f * uOn[1], 1.0); }' });
const burstMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...fxU, uHaze: { value: new THREE.Color() } },
  vertexShader: `attribute vec3 go; attribute vec4 how; uniform float uTime, uFar, uPx; varying float vK, vA, vT;
    void main() { float t = uTime - how.x, u = t / how.y; vK = how.w; vT = u; vec3 p = position + go * (1.0 - exp(-2.4 * t)) / 2.4;
      if (how.w < 0.5) { p.y += t * (0.8 + fract(how.x * 91.7) * 0.9); p.x += sin(t * 5.0 + how.x * 60.0) * 0.12; } else if (how.w > 1.5) p.y += t * 0.12; else p.y -= t * t * 0.35;
      vec4 v = viewMatrix * vec4(p, 1.0); float d = length(v.xyz), s = how.w > 1.5 ? how.z * (0.35 + 1.4 * sqrt(clamp(u, 0.0, 1.0))) : how.z;
      vA = (t < 0.0 || u > 1.0) ? 0.0 : smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.45, 1.0, u)) * (1.0 - smoothstep(uFar * 0.3, uFar * 1.1, d)) * smoothstep(0.3, 1.5, d);
      gl_Position = projectionMatrix * v; gl_PointSize = vA <= 0.0 ? 0.0 : clamp(uPx * s / max(d, 0.4), 1.0, how.w > 1.5 ? 230.0 : 40.0); }`,
  fragmentShader: `uniform vec3 uHaze; varying float vK, vA, vT; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q); if (vK > 1.5) { float g = max(1.0 - r, 0.0); vec3 c = mix(uHaze * 1.5 + vec3(0.03, 0.028, 0.02), vec3(1.0, 0.45, 0.12), max(0.0, 1.0 - vT * 9.0)); float a = g * vA * 0.42; gl_FragColor = vec4(c * a, a); }
      else if (vK > 0.5) { float g = max(1.0 - r, 0.0); gl_FragColor = vec4(vec3(1.0, 0.55, 0.2) * g * vA * 2.0, 0.0); }
      else { float rim = smoothstep(0.4, 0.9, r) * (1.0 - smoothstep(0.9, 1.0, r)), hi = 1.0 - smoothstep(0.0, 0.4, length(q + vec2(0.35, 0.4))); float a = (0.1 + rim * 0.6 + hi * 0.6) * vA * step(r, 1.0); gl_FragColor = vec4((uHaze * 2.0 + 0.22 + hi * 0.4) * a, a * 0.5); } }` });
const shellMat = () => new THREE.ShaderMaterial({ ...add, uniforms: { k: { value: 0 }, c: { value: new THREE.Color('#ffffff') } }, vertexShader: 'varying vec3 vN, vV; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -v.xyz; gl_Position = projectionMatrix * v; }', fragmentShader: 'uniform float k; uniform vec3 c; varying vec3 vN, vV; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(c * k * (0.12 + f * f * f), 1.0); }' });

// ---- building it ----
class Kit {
  constructor() { this.list = []; this.lamps = []; this.halos = []; this.beams = []; }
  add(geo, color, zone, open = 1, glow = 0) { const g = painted(geo, typeof color === 'string' ? P.paint(color) : color); return this.raw(g, zone, open, glow); }
  raw(g, zone, open = 1, glow = 0) { g.userData = { zone, open, glow }; this.list.push(g); return g; }
  box(c, x0, x1, y0, y1, z0, z1, zone, open = 1, glow = 0) { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return this.add(g, c, zone, open, glow); }
  bar(c, x, y, z, w, h, d, zone, open = 1, glow = 0, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return this.add(g, c, zone, open, glow); }
  tube(c, r, a, b, zone, open = 1, seg = 8) { const d = V(...b).sub(V(...a)), g = new THREE.CylinderGeometry(r, r, d.length(), seg); g.applyQuaternion(_q.setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return this.add(g, c, zone, open); }
  hose(c, r, pts, zone, open = 1) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), pts.length * 6, r, 6), c, zone, open); }
  // zones: what it shines on; dir: a floodlight, facing that way
  lamp(x, y, z, tint, power, zones, o = {}) {
    this.lamps.push({ x, y, z, tint, power, zones, r: o.r || 15, dir: o.dir && V(...o.dir).normalize() }); this.halos.push([x, y, z, tint.map((v) => v * (o.halo ?? 0.8)), o.size || 1.1, o.group || 0, o.beat || 0]);
    if (o.dir) this.beams.push([x, y, z, V(...o.dir).normalize(), tint, o.reach || 20]);
  }
  // all of it as one geometry, lit; at: where its own zero is in the port
  bake(at = [0, 0, 0]) {
    const out = [];
    for (const g of this.list) {
      const { zone, open, glow } = g.userData, p = g.attributes.position.array, n = g.attributes.normal.array, N = p.length / 3, D = new Float32Array(N * 4), L = this.lamps.filter((l) => l.zones.includes(zone));
      for (let i = 0; i < N; i++) {
        const x = p[i * 3] + at[0], y = p[i * 3 + 1] + at[1], z = p[i * 3 + 2] + at[2]; let r = glow, gg = glow, b = glow; if (zone === 'hull' || zone === 'out') { const up = 0.65 + 0.35 * n[i * 3 + 1]; r += 0.2 * up; gg += 0.36 * up; b += 0.46 * up; } // (what the lamps give back through the water, night and day)
       
        if (Array.isArray(glow)) [r, gg, b] = glow; else for (const l of L) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2) + 1e-4;
          let e = Math.max(0, ((dx * n[i * 3] + dy * n[i * 3 + 1] + dz * n[i * 3 + 2]) / d + 0.22) / 1.22) * l.power / (1 + d2 * 0.09) * (1 - d2 / (l.r * l.r)) ** 2; if (l.dir) e *= smoothstep(0.62, 0.93, -(dx * l.dir.x + dy * l.dir.y + dz * l.dir.z) / d);
          r += l.tint[0] * e; gg += l.tint[1] * e; b += l.tint[2] * e;
        }
        D[i * 4] = r; D[i * 4 + 1] = gg; D[i * 4 + 2] = b; D[i * 4 + 3] = open;
      }
      g.setAttribute('deep', new THREE.BufferAttribute(D, 4)); g.userData = {}; out.push(g);
    }
    const g = mergeGeometries(out); g.computeBoundingSphere(); this.list = []; return g;
  }
}
const drawn = (geo, at) => { const m = new THREE.Mesh(geo, deepMat); if (at) m.position.set(AT.x + at[0], at[1], AT.z + at[2]); else m.position.set(AT.x, 0, AT.z); m.castShadow = m.receiveShadow = false; return m; };

export class Berth {
  constructor(W, poi) {
    this.W = W; this.poi = poi; this.root = new THREE.Group(); this.root.visible = false; W.scene.add(this.root); W.berth = this; this.rnd = mulberry32(90210); this.t = 0;
    this.K = new Kit(); this.dead = 0;
    this.solid = (x0, x1, y0, y1, z0, z1, kind = 'static') => W.physics.add({ type: 'box', kind, minX: AT.x + x0, maxX: AT.x + x1, minY: y0, maxY: y1, minZ: AT.z + z0, maxZ: AT.z + z1 });
    this.lights(); this.tunnel(); this.floor(); this.nets(); this.mines(); this.scene = drawn(this.K.bake()); this.root.add(this.scene);
    this.subs = BOATS.map((b, i) => this.submarine(b, i)); this.limpets(); this.glows(); this.bursts();
    this.door = V(AT.x + 36, -7, AT.z + DOCK); // the tunnel's mouth
    const own = this; this.task = { kind: 'subs', label: 'Destroy both submarines', pos: V(AT.x + 26, DECK, AT.z + DOCK), reach: 0, done: false, note: '', wreck(quiet) { if (quiet) for (const s of own.subs) own.sink(s, true); }, restore() { own.restore(); } };
  }

  lights() { // (before anything is built, as what is built is lit by them)
    const K = this.K, T = ['tun'], two = ['tun', 'out'];
    for (const [x, s, b] of [[39, 1, 0], [47, -1, 0], [56, 1, 1], [65, -1, 0], [75, 1, 0]]) this.bulkhead(x, -5.7, DOCK + s * 2.85, 'z', -s, LAMP.cold, b);
    for (const [x, y, z] of [[82.3, -8.5, 45.6], [93.7, -13.5, 35], [82.4, -19, 35]]) this.bulkhead(x, y, z, 'z', z > 40 ? -1 : 1, LAMP.cold, 0);
    K.lamp(88, -4.4, 40, LAMP.red, 2.2, T, { r: 13, beat: 2, halo: 0.7 }); K.lamp(92.5, -24.2, 45, LAMP.red, 1.4, T, { r: 10, beat: 2, halo: 0.6 });
    for (const [z, s, b] of [[27, 1, 0], [18, -1, 1], [8, 1, 0], [-1, -1, 0]]) this.bulkhead(88 + s * 2.85, -23.4, z, 'x', -s, LAMP.cold, b);
    K.lamp(85.4, -23.4, -11.4, LAMP.red, 1.7, T, { r: 10, beat: 2, halo: 0.6 });
    for (const [x, s, b] of [[97, 1, 0], [107, -1, 0], [117, 1, 1]]) this.bulkhead(x, -23.4, -9 + s * 2.85, 'z', -s, LAMP.cold, b);
    for (const z of [-13.4, -4.6]) K.lamp(128.6, -21.8, z, LAMP.amber, 3, two, { r: 14, beat: 2, size: 1.6 });
    // floodlights standing round the boats, a warm light on the hulls
    this.towers = [[151, -34, 10, 1, -0.05, 0.25], [150, 16, 8, 1, 0.0, -0.3], [153, -8, 1.2, 1, 0.42, 0.05], [190, -30, 12, -1, -0.12, 0.3], [189.5, 44, 11, 1, -0.05, -0.35], [190.5, 6, 1.2, 1, 0.45, 0.1], [229, -4, 10, -1, -0.05, 0.3], [228, 36, 9, -1, 0, -0.25], [191, -4, 1.0, -1, 0.42, -0.1]];
    for (const [x, z, h, dx, dy, dz] of this.towers) K.lamp(x + dx * 0.5, BED + h + 0.3, z, LAMP.warm, 46, ['out', 'hull'], { r: 42, dir: [dx, dy, dz], group: 1, size: 2.1, halo: 0.9, reach: 21 });
  }
  bulkhead(x, y, z, axis, into, tint, beat) { // a caged lamp on a wall
    const K = this.K, L = axis === 'z' ? [0.9, 0.2, 0.12] : [0.12, 0.2, 0.9], o = axis === 'z' ? [0, into * 0.3] : [into * 0.3, 0];
    K.bar('#4a5250', x, y, z, L[0] + 0.2, 0.34, L[2] + 0.02, 'tun', 0.05); K.bar('#ffffff', x + (axis === 'x' ? into * 0.08 : 0), y, z + (axis === 'z' ? into * 0.08 : 0), ...L, 'tun', 0, tint.map((v) => v * 2.4)); K.lamp(x + o[0], y, z + o[1], tint, 2.5, ['tun'], { r: 14, beat, size: 1.3 });
  }

  // A wall with openings in it, `axis` the way it faces along, `at` where; u, v: along it and up (or, for floors, x and z).
  pane(axis, at, face, u0, u1, v0, v1, holes, color, zone, open) {
    const cut = (a, b, k) => { const s = new Set([a, b]); for (const h of holes) for (const q of [h[k], h[k + 1]]) if (q > a && q < b) s.add(q); const l = [...s].sort((x, y) => x - y), out = []; for (let i = 0; i < l.length - 1; i++) { const n = Math.max(1, Math.round((l[i + 1] - l[i]) / 1.1)); for (let j = 0; j < n; j++) out.push(l[i] + (l[i + 1] - l[i]) * j / n); } out.push(b); return out; };
    const U = cut(u0, u1, 0), Q = cut(v0, v1, 2), pos = [], nor = [], tint = [], idx = [], w = U.length, off = at + face * 0.03, put = (u, v) => (axis === 'x' ? [off, v, u] : axis === 'z' ? [u, v, off] : [u, off, v]), N = axis === 'x' ? [face, 0, 0] : axis === 'z' ? [0, 0, face] : [0, face, 0];
    for (const v of Q) for (const u of U) { pos.push(...put(u, v)); nor.push(...N); const n = this.rnd(), low = axis === 'y' ? 0.35 : 1 - (v - v0) / (v1 - v0), k = 0.62 + n * 0.38 - low * 0.16; tint.push(k * (1 - low * 0.12), k * (1 + 0.04 * low), k * (1 - low * 0.08)); } // slime at its foot, stains everywhere
    for (let j = 0; j < Q.length - 1; j++) for (let i = 0; i < w - 1; i++) { const mu = (U[i] + U[i + 1]) / 2, mv = (Q[j] + Q[j + 1]) / 2; if (holes.some((h) => mu > h[0] && mu < h[1] && mv > h[2] && mv < h[3])) continue; const a = j * w + i, b = a + 1, c = a + w, d = c + 1, turn = (axis === 'z') === (face > 0); if (turn) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3)); g.setIndex(idx); this.K.add(g, color, zone, open);
    // behind it, the concrete itself: a metre thick, in as many pieces as the openings leave
    let left = [[u0 - 1, u1 + 1, v0 - (axis === 'y' ? 1 : 0), v1 + (axis === 'y' ? 1 : 0)]]; for (const h of holes) left = left.flatMap(([a, b, c, d]) => [[a, Math.min(b, h[0]), c, d], [Math.max(a, h[1]), b, c, d], [Math.max(a, h[0]), Math.min(b, h[1]), c, Math.min(d, h[2])], [Math.max(a, h[0]), Math.min(b, h[1]), Math.max(c, h[3]), d]]).filter(([a, b, c, d]) => b - a > 0.02 && d - c > 0.02);
    const lo = face > 0 ? at - 1 : at + 0.01, hi = face > 0 ? at - 0.01 : at + 1;
    for (const [a, b, c, d] of left) { const B = axis === 'x' ? [lo, hi, c, d, a, b] : axis === 'z' ? [a, b, c, d, lo, hi] : [a, b, lo, hi, c, d]; this.solid(...B); if (B[1] > 60) this.K.box('#6d6f68', Math.max(B[0], 60), ...B.slice(1), 'back', 1); }
  }
  tunnel() {
    const K = this.K, { one: A, shaft: S, two: B, three: C } = TUNNEL, c = '#8b8e84', dark = '#74776e', k = 0.05, no = [];
    this.pane('z', A[4], 1, 35, A[1], A[2], A[3], no, c, 'tun', k); this.pane('z', A[5], -1, 35, A[1], A[2], A[3], no, c, 'tun', k); this.pane('y', A[2], 1, 35, A[1], A[4], A[5], no, dark, 'tun', k); this.pane('y', A[3], -1, 35, A[1], A[4], A[5], no, dark, 'tun', k);
    this.pane('x', S[0], 1, S[4], S[5], S[2], S[3], [[A[4], A[5], A[2], A[3]]], c, 'tun', k); this.pane('x', S[1], -1, S[4], S[5], S[2], S[3], no, c, 'tun', k); this.pane('z', S[5], -1, S[0], S[1], S[2], S[3], no, c, 'tun', k); this.pane('z', S[4], 1, S[0], S[1], S[2], S[3], [[B[0], B[1], B[2], B[3]]], c, 'tun', k); this.pane('y', S[2], 1, S[0], S[1], S[4], S[5], no, dark, 'tun', k); this.pane('y', S[3], -1, S[0], S[1], S[4], S[5], no, dark, 'tun', k);
    this.pane('x', B[0], 1, B[4], B[5], B[2], B[3], no, c, 'tun', k); this.pane('x', B[1], -1, B[4], B[5], B[2], B[3], [[C[4], C[5], C[2], C[3]]], c, 'tun', k); this.pane('z', B[4], 1, B[0], B[1], B[2], B[3], no, c, 'tun', k); this.pane('y', B[2], 1, B[0], B[1], B[4], B[5], no, dark, 'tun', k); this.pane('y', B[3], -1, B[0], B[1], B[4], B[5], no, dark, 'tun', k);
    this.pane('z', C[4], 1, C[0], C[1], C[2], C[3], no, c, 'tun', k); this.pane('z', C[5], -1, C[0], C[1], C[2], C[3], no, c, 'tun', k); this.pane('y', C[2], 1, C[0], C[1], C[4], C[5], no, dark, 'tun', k); this.pane('y', C[3], -1, C[0], C[1], C[4], C[5], no, dark, 'tun', k);
    // steel ribs, pipes along the walls, cables under the roof, arrows painted on the floor
    const rib = (axis, at, u0, u1, y0, y1) => { const t = 0.16, s = 0.3, q = (a, b, c2, d) => (axis === 'x' ? K.box('#5b4a3c', at - s / 2, at + s / 2, c2, d, a, b, 'tun', k) : K.box('#5b4a3c', a, b, c2, d, at - s / 2, at + s / 2, 'tun', k)); q(u0, u0 + t, y0, y1); q(u1 - t, u1, y0, y1); q(u0, u1, y1 - t, y1); q(u0, u1, y0, y0 + 0.05); };
    for (let x = 43; x < 81; x += 4.6) rib('x', x, 37, 43, -9, -4.8); for (let z = 31; z > -4; z -= 4.6) rib('z', z, 85, 91, -27, -22.6); for (let x = 94; x < 127; x += 4.6) rib('x', x, -12, -6, -27, -22.6);
    for (const [y, r, col] of [[-7.6, 0.17, '#7a4a30'], [-7.15, 0.11, '#5d6b66']]) { K.tube(col, r, [38, y, 42.7], [82, y, 42.7], 'tun', k); for (let x = 42; x < 81; x += 6) K.bar('#3f4644', x, y, 42.75, 0.12, r * 2.8, r * 2.6, 'tun', k); }
    for (const [y, r, col] of [[-25.7, 0.19, '#7a4a30'], [-25.2, 0.12, '#5d6b66']]) { K.tube(col, r, [85.35, y, 34], [85.35, y, -11.6], 'tun', k); K.tube(col, r, [85.35, y, -11.65], [128, y, -11.65], 'tun', k); for (let z = 30; z > -10; z -= 6) K.bar('#3f4644', 85.3, y, z, r * 2.6, r * 2.8, 0.12, 'tun', k); for (let x = 95; x < 127; x += 6) K.bar('#3f4644', x, y, -11.7, 0.12, r * 2.8, r * 2.6, 'tun', k); }
    for (const o of [0, 0.12, 0.24]) { K.hose('#1c1f1e', 0.04, [[37.5, -5.05, 37.6 + o], [47, -5.12, 37.6 + o], [58, -5.05, 37.6 + o], [70, -5.3, 37.6 + o], [81, -5.05, 37.6 + o]], 'tun', k); K.hose('#1c1f1e', 0.04, [[90.5 - o, -22.85, 33], [90.5 - o, -22.95, 20], [90.5 - o, -22.85, 8], [90.5 - o, -22.95, -4]], 'tun', k); }
    K.hose('#1c1f1e', 0.05, [[70, -5.0, 40.6], [70.4, -6.2, 40.4], [71.2, -7.1, 40.9], [71.0, -7.6, 41.3]], 'tun', k); // one hanging loose
    const arrow = (x, y, z, a) => { for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.2, 0.02, 1.1); g.translate(0, 0, 0.42); g.rotateY(s * 0.7); g.rotateY(a); g.translate(x, y, z); K.add(g, '#d8b12a', 'tun', k); } const g = new THREE.BoxGeometry(0.2, 0.02, 1.5); g.translate(0, 0, 0.75); g.rotateY(a); g.translate(x, y, z); K.add(g, '#d8b12a', 'tun', k); }; // (its point at x, z; a: turned from pointing to -z)
    for (const x of [45, 58, 72]) arrow(x, -8.94, 40, -PI / 2); for (const z of [22, 8]) arrow(88, -26.94, z, 0); for (const x of [98, 112]) arrow(x, -26.94, -9, -PI / 2);
    for (let i = 0; i < 6; i++) { K.bar(i % 2 ? '#1d1e1f' : '#c79a2c', 90.93, -23.2, 33 - i * 0.01 - 34 + 0.5 + i * 0.9 - 4.2, 0.06, 0.5, 0.86, 'tun', k); K.bar(i % 2 ? '#1d1e1f' : '#c79a2c', 93.93, -7.4, 37.5 + i * 0.9, 0.06, 0.5, 0.86, 'tun', k); } // hazard bands at the turns
    // the shaft: a ladder all the way down, landings of grating, a winch on its roof with a chain
    for (const s of [-0.3, 0.3]) K.tube('#a5812f', 0.045, [93.7, -27, 41 + s], [93.7, -4, 41 + s], 'tun', k, 6); for (let y = -26.7; y < -4; y += 0.4) K.bar('#7d6a3a', 93.7, y, 41, 0.05, 0.05, 0.6, 'tun', k);
    for (const y of [-12, -19.5]) { for (let i = 0; i < 9; i++) K.bar('#5a5f5c', 91.6 + 0.0, y, 34.4 + i * 0.62, 4.4, 0.1, 0.07, 'tun', k); K.bar('#7a4a30', 89.4, y - 0.05, 37, 0.14, 0.24, 5.6, 'tun', k); for (const z of [34.6, 37, 39.6]) K.tube('#a5812f', 0.04, [89.4, y, z], [89.4, y + 1.05, z], 'tun', k, 6); K.tube('#a5812f', 0.04, [89.4, y + 1.05, 34.2], [89.4, y + 1.05, 39.8], 'tun', k, 6); this.solid(89.3, 94, y - 0.15, y + 0.06, 34, 39.8); }
    K.bar('#4a5250', 86.5, -4.0, 41.5, 1.6, 0.7, 0.9, 'tun', k); for (let i = 0; i < 46; i++) K.bar('#4f4a44', 86.5, -4.5 - i * 0.3, 41.5, i % 2 ? 0.05 : 0.14, 0.3, i % 2 ? 0.14 : 0.05, 'tun', k); K.bar('#7a2f28', 86.5, -18.6, 41.5, 0.35, 0.6, 0.35, 'tun', k);
    // things left behind
    for (const [x, y, z, s, r] of [[52, -8.7, 38, 0.6, 0.3], [52.8, -8.75, 37.6, 0.5, 1.0], [84, -26.6, 44.6, 0.8, 0.2], [85, -26.7, 45.2, 0.6, 0.8], [90, -26.7, 14, 0.6, 0.4], [103, -26.7, -6.7, 0.6, 0.2]]) { K.bar('#5f5b3f', x, y, z, s, s, s, 'tun', k, 0, r); K.bar('#4a4630', x, y + s * 0.3, z, s + 0.03, 0.07, s + 0.03, 'tun', k, 0, r); }
    for (const [x, z] of [[62, 37.6], [111, -6.6]]) { const g = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12); g.rotateZ(PI / 2 - 0.1); g.translate(x, x < 80 ? -8.7 : -26.7, z); K.add(g, '#7a4a30', 'tun', k); }
    // the way out: a heavy frame with its two doors standing open
    K.box('#5a5148', 127.6, 129.2, -28, -21.4, -13.4, -12, 'out'); K.box('#5a5148', 127.6, 129.2, -28, -21.4, -6, -4.6, 'out'); K.box('#5a5148', 127.6, 129.2, -22.6, -21.4, -12, -6, 'out'); for (let i = 0; i < 10; i++) K.bar(i % 2 ? '#1d1e1f' : '#c79a2c', 129.23, -22.0, -13.0 + i * 0.89, 0.06, 0.7, 0.86, 'out');
    for (const s of [-1, 1]) { const z = -9 + s * 4.5; K.box('#54605c', 129.2, 132.2, -27, -22.6, z - 0.14, z + 0.14, 'out'); for (const y of [-26, -24.8, -23.6]) K.box('#3f4a46', 129.3, 132.1, y - 0.12, y + 0.12, z - 0.24, z + 0.24, 'out'); this.solid(129.2, 132.2, -27, -22.6, z - 0.2, z + 0.2); }
    for (const [x, z, y] of [[66, 40, -10], [74, 40, -10], [88, 20, -28], [88, 4, -28], [102, -9, -28], [116, -9, -28]]) for (const s of [-2.6, 2.6]) { const along = x > 85 && x < 91; K.box('#6d6f68', x - (along ? 0 : 0.5) + (along ? s - 0.5 : 0), x + (along ? s + 0.5 : 0.5), BED - 1, y, z + (along ? -0.5 : s - 0.5), z + (along ? 0.5 : s + 0.5), 'back'); } // the legs it stands on
    // the grille over its mouth, down until there is a way to open it
    const Q = new Kit(); Q.lamps = K.lamps; for (let i = 0; i <= 12; i++) Q.tube('#6b5a42', 0.06, [38, -9, 37.15 + i * 0.475], [38, -4.8, 37.15 + i * 0.475], 'tun', 0.25, 6); for (const y of [-8.8, -7.6, -6.3, -5.0]) Q.box('#5a4a38', 37.92, 38.08, y - 0.09, y + 0.09, 37.05, 42.95, 'tun', 0.25); Q.box('#c79a2c', 37.88, 38.12, -7.2, -6.7, 39.4, 40.6, 'tun', 0.25);
    this.gate = drawn(Q.bake()); this.root.add(this.gate); this.gateC = this.solid(37.8, 38.2, -9.2, -4.6, 37, 43); this.gateK = 0;
  }

  // the floor of the berth: a concrete bed under each boat, and what has been put down or lost round them
  floor() {
    const K = this.K, r = this.rnd, y = BED + 0.4;
    for (const b of BOATS) {
      const g = new THREE.PlaneGeometry(15, 84, 10, 44); g.rotateX(-PI / 2); g.translate(b.x, y, b.z); K.add(g, '#7c7f77', 'out'); K.box('#6d6f68', b.x - 7.5, b.x + 7.5, BED - 1.5, y - 0.02, b.z - 42, b.z + 42, 'back');
      for (let z = -30; z <= 28; z += 7.2) { for (const s of [-1, 1]) { const q = new THREE.BoxGeometry(1.1, 2.6, 1.0); q.rotateZ(s * 0.5); q.translate(b.x + s * 2.7, y + 1.1, b.z + z); K.add(q, '#5b4a3c', 'out'); } K.box('#5b4a3c', b.x - 2.4, b.x + 2.4, y, y + 0.95, b.z + z - 0.5, b.z + z + 0.5, 'out'); }
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) K.bar(i % 2 ? '#1d1e1f' : '#c79a2c', b.x + s * 7.1, y + 0.02, b.z - 38 + i * 9.4, 0.4, 0.03, 4.4, 'out');
      // hoses and cables feeding her, from a cabinet on the bed
      const s = b === BOATS[0] ? 1 : -1, cx = b.x + s * 9.6; K.box('#4d5a54', cx - 0.9, cx + 0.9, BED - 0.4, BED + 2.2, b.z + 3, b.z + 5.4, 'out'); K.bar('#ffffff', cx - s * 0.93, BED + 1.7, b.z + 4.2, 0.05, 0.12, 0.5, 'out', 0, [0.2, 2.2, 0.8]);
      for (let i = 0; i < 4; i++) K.hose(['#1c1f1e', '#8a7a2a', '#1c1f1e', '#7a2f28'][i], 0.09, [[cx - s * 0.8, BED + 0.8, b.z + 3.4 + i * 0.5], [cx - s * 2.6, BED + 0.6, b.z + 2.6 + i * 0.9], [b.x + s * 5.4, BED + 1.6 + i * 0.3, b.z + 1 + i * 1.4], [b.x + s * 4.12, KEEL.y + 0.4, b.z + 0.6 + i * 1.5]], 'out');
    }
    for (const [x, z, h, dx, dy, dz] of this.towers) { if (h > 4) for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [0, 0.7]]) K.tube('#5b5f5a', 0.09, [x + a, BED - 0.5, z + b], [x + a * 0.35, BED + h, z + b * 0.35], 'out', 1, 6); K.box('#6d6f68', x - 1, x + 1, BED - 0.6, BED + 0.35, z - 1, z + 1, 'out'); if (h > 4) for (let y2 = 1.5; y2 < h; y2 += 1.6) K.bar('#5b5f5a', x, BED + y2, z, 1.2 * (1 - y2 / h * 0.6), 0.07, 0.07, 'out', 1, 0, y2);
      const g = new THREE.CylinderGeometry(0.55, 0.3, 0.7, 12); g.rotateX(PI / 2); g.lookAt(V(dx, dy, dz)); g.translate(x, BED + h + 0.3, z); K.add(g, '#33383a', 'out'); const l = new THREE.CircleGeometry(0.5, 14); l.lookAt(V(dx, dy, dz)); const n = V(dx, dy, dz).normalize(); l.translate(x + n.x * 0.37, BED + h + 0.3 + n.y * 0.37, z + n.z * 0.37); K.add(l, '#ffffff', 'out', 0, [3, 2.4, 1.5]); }
    const lay = (g, x, y2, z, rx, ry, rz) => { const b = bakeGeometry(g); b.applyMatrix4(_m.compose(V(x, y2, z), _q.setFromEuler(_e.set(rx, ry, rz)), V(1, 1, 1))); K.raw(b, 'out'); }, at = (x, z) => this.W.heightAt(AT.x + x, AT.z + z);
    for (const [x, z, c, ry, rz] of [[146, -48, '#7b4436', 0.5, 0.22], [149.4, -44, '#5d6470', 1.9, -0.12], [198, -58, '#4d5d46', 0.3, 0.16], [234, 56, '#9b2f26', 1.1, -0.28], [139, 26, '#5d6470', 2.4, 0.1]]) lay(P.container(c), x, at(x, z) - 0.7, z, 0.08, ry, rz);
    lay(P.truck('#5c6246', '#474c38', '#5d5d45'), 143, at(143, -27) - 0.45, -27, 0.1, 2.2, 0.35);
    // a small ship lying on the bottom since long before: a keel, her ribs and what plating is left
    { const X = 152, Z = 62, Y = at(X, Z) - 0.9, a = 0.5, C = Math.cos(a), S = Math.sin(a), w = (u, v) => [X + v * C + u * S, Z - v * S + u * C]; // u along her, v across
      for (let i = 0; i < 15; i++) { const u = -14 + i * 2, t = 1 - (Math.abs(u) / 15.5) ** 2.4, R = 3.6 * t + 0.5, g = new THREE.TorusGeometry(R, 0.13, 5, 12, PI * (0.72 + r() * 0.28)); g.rotateZ(PI + r() * 0.06); g.scale(1, 1.05, 1); g.rotateY(a); const [x, z] = w(u, 0); g.translate(x, Y + R * 1.02, z); K.add(g, '#5a4436', 'out'); if (r() < 0.55 && i < 14) { const p2 = new THREE.CylinderGeometry(R + 0.06, R + 0.06, 2, 7, 1, true, r() < 0.5 ? 0.3 : -1.6, 1.2); p2.rotateX(PI / 2); p2.rotateY(a); p2.translate(x, Y + R * 1.02, z); const q = p2.clone(), I = q.index.array; for (let j = 0; j < I.length; j += 3) { const t2 = I[j]; I[j] = I[j + 1]; I[j + 1] = t2; } const n = q.attributes.normal.array; for (let j = 0; j < n.length; j++) n[j] *= -1; K.add(p2, '#6b4a38', 'out'); K.add(q, '#4d392e', 'out'); } }
      const [x0, z0] = w(-15, 0), [x1, z1] = w(15, 0); K.tube('#4d392e', 0.28, [x0, Y + 0.3, z0], [x1, Y + 0.3, z1], 'out'); const [bx, bz] = w(3, 0.4); K.box('#5d5148', bx - 1.4, bx + 1.4, Y + 0.6, Y + 2.8, bz - 1.4, bz + 1.4, 'out'); K.tube('#5a4436', 0.14, [bx, Y + 2, bz], [bx + 4, Y + 8.4, bz + 1], 'out'); }
    for (const [x, z, ry] of [[136, -20, 0.3], [138, -18.8, 0.42], [196.4, 30, 0], [196.4, 31, 0.03], [184, -46, 1.2]]) { const g = new THREE.Group(); P.cyl(g, '#4e5a52', 0.27, 0.27, 5, 0, 0, 0, PI / 2, 0, 0, 14); P.cyl(g, '#1d1e1f', 0.27, 0.1, 0.4, 0, 0, 2.7, PI / 2, 0, 0, 14); P.box(g, '#5b452d', 0.9, 0.2, 0.2, 0, -0.35, 1.4); P.box(g, '#5b452d', 0.9, 0.2, 0.2, 0, -0.35, -1.4); lay(g, x, at(x, z) + 0.42, z, 0, ry, 0); }
  }

  nets() { // hung from buoys all round the berth, and over it
    const { x0, x1, z0, z1, top } = NET, K = this.K, low = BED - 9, pts = [], S = 2.4, line = (a, b) => pts.push(...a, ...b), C = TUNNEL.three;
    const wall = (u0, u1, at) => { const H = top - low + 2; for (let u = u0 - H; u < u1; u += S) for (const s of [0, 1]) { let a = u, b = u + H, ya = low, yb = top; if (a < u0) { ya = low + (u0 - a); a = u0; } if (b > u1) { yb = top - (b - u1); b = u1; } if (b <= a) continue; const f = (y) => (s ? low + top - y : y); line(at(a, f(ya)), at(b, f(yb))); } };
    wall(z0, z1, (u, y) => [x0, y, u]); wall(z0, z1, (u, y) => [x1, y, u]); wall(x0, x1, (u, y) => [u, y, z0]); wall(x0, x1, (u, y) => [u, y, z1]);
    const w = x1 - x0, d = z1 - z0; for (let u = -d; u < w; u += S * 1.6) for (const s of [0, 1]) { let a = u, b = u + d, za = 0, zb = d; if (a < 0) { za = -a; a = 0; } if (b > w) { zb = d - (b - w); b = w; } if (b <= a) continue; const f = (z) => z0 + (s ? d - z : z); line([x0 + a, top, f(za)], [x0 + b, top, f(zb)]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeBoundingSphere(); this.netMat = new THREE.LineBasicMaterial({ color: '#5a6f70' }); const m = new THREE.LineSegments(g, this.netMat); m.position.set(AT.x, 0, AT.z); this.root.add(m);
    for (const x of [x0, x1]) { K.tube('#3b4542', 0.09, [x, top, z0], [x, top, z1], 'far'); for (let z = z0; z <= z1 + 1; z += 11.85) { K.tube('#3b4542', 0.05, [x, top, z], [x, low + 4, z], 'far', 1, 4); this.float(x, top + 0.5, z); } }
    for (const z of [z0, z1]) { K.tube('#3b4542', 0.09, [x0, top, z], [x1, top, z], 'far'); for (let x = x0 + 13; x < x1; x += 13) { K.tube('#3b4542', 0.05, [x, top, z], [x, low + 4, z], 'far', 1, 4); this.float(x, top + 0.5, z); } }
    const s = (...b) => this.solid(...b, 'fence'); s(x0 - 0.2, x0 + 0.2, low, top, z0, C[4] - 1); s(x0 - 0.2, x0 + 0.2, low, top, C[5] + 1, z1); s(x0 - 0.2, x0 + 0.2, low, C[2] - 1, C[4] - 1, C[5] + 1); s(x0 - 0.2, x0 + 0.2, C[3] + 1, top, C[4] - 1, C[5] + 1); s(x1 - 0.2, x1 + 0.2, low, top, z0, z1); s(x0, x1, low, top, z0 - 0.2, z0 + 0.2); s(x0, x1, low, top, z1 - 0.2, z1 + 0.2); s(x0, x1, top - 0.1, top + 0.15, z0, z1);
  }
  float(x, y, z) { const g = new THREE.IcosahedronGeometry(0.75, 1); g.translate(x, y, z); this.K.add(g, '#7a3428', 'far'); }

  mines() { // moored on chains from a weight on the bottom, horns all round
    const r = this.rnd, g = new THREE.Group(), body = '#3a3f3c'; { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 2), P.paint(body)); g.add(m); } P.cyl(g, '#2d312f', 0.635, 0.635, 0.07, 0, 0, 0, 0, 0, 0, 18);
    for (let i = 0; i < 14; i++) { const v = i < 2 ? V(0, i ? -1 : 1, 0) : V(Math.cos(i * 1.047 + (i > 7 ? 0.52 : 0)), i > 7 ? -0.55 : 0.55, Math.sin(i * 1.047 + (i > 7 ? 0.52 : 0))).normalize(); if (i === 1) continue; const h = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.24, 6), P.paint('#6b5a42')); h.position.copy(v).multiplyScalar(0.7); h.quaternion.setFromUnitVectors(V(0, 1, 0), v); g.add(h); }
    P.cyl(g, '#2d312f', 0.1, 0.16, 0.3, 0, -0.7, 0, 0, 0, 0, 8); const K = new Kit(); K.lamps = []; K.raw(bakeGeometry(g), 'far', 1, 0.05); const mine = K.bake();
    for (let i = 0; i < 9; i++) { const q = new THREE.BoxGeometry(i % 2 ? 0.05 : 0.15, 0.25, i % 2 ? 0.15 : 0.05); q.translate(0, -0.11 - i * 0.222, 0); K.add(q, '#4f4a44', 'far', 1, 0.03); } const link = K.bake();
    K.box('#6d6f68', -0.6, 0.6, -0.5, 0.5, -0.6, 0.6, 'far'); const foot = K.bake();
    this.mine = []; const ok = (x, z, y) => !BOATS.some((b) => Math.abs(x - b.x) < 9.5 && Math.abs(z - b.z) < 44) && !(x < 166 && Math.abs(z + 9) < 6.5) && !this.towers.some((t) => Math.hypot(t[0] - x, t[1] - z) < 4) && !this.mine.some((m) => Math.hypot(m.x - x, m.z - z) < 8.5);
    for (const [x, z, y] of [[137, -18, -21.5], [140, 1, -23], [149, -21, -18], [146, 9, -20.5], [156, -3.5, -15.5], [158, 5, -21]]) this.mine.push({ x, y, z });
    for (let i = 0; i < 400 && this.mine.length < 30; i++) { const x = lerp(NET.x0 + 6, NET.x1 - 6, r()), z = lerp(NET.z0 + 6, NET.z1 - 6, r()); if (ok(x, z)) this.mine.push({ x, y: lerp(-25, -11, r()), z }); }
    let n = 0; for (const m of this.mine) { m.foot = this.W.heightAt(AT.x + m.x, AT.z + m.z); m.links = Math.max(1, Math.ceil((m.y - 0.8 - m.foot) / 2)); m.first = n; n += m.links; m.gone = false; m.at = 0; }
    const inst = (geo, c) => { const m = new THREE.InstancedMesh(geo, deepMat, c); m.position.set(AT.x, 0, AT.z); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; this.root.add(m); return m; };
    this.mineM = inst(mine, this.mine.length); this.linkM = inst(link, n); const F = inst(foot, this.mine.length); this.mine.forEach((m, i) => { this.moor(m, i, 0); F.setMatrixAt(i, _m.makeTranslation(m.x, m.foot + 0.3, m.z)); });
  }
  moor(m, i, t) { // swaying a little on its chain
    const s = m.gone ? 0 : 1, a = Math.sin(t * 0.5 + i) * 0.03, b = Math.cos(t * 0.41 + i * 2) * 0.03, h = m.y - m.foot; _e.set(a, i, b); _q.setFromEuler(_e);
    m.px = m.x - b * h * 0.6; m.pz = m.z + a * h * 0.6; this.mineM.setMatrixAt(i, _m.compose(_a.set(m.px, m.y, m.pz), _q, _b.set(s, s, s)));
    for (let k = 0; k < m.links; k++) { const y = m.y - 0.8 - k * 2, u = clamp((y - m.foot) / h, 0, 1); _e.set(a, 0, b); this.linkM.setMatrixAt(m.first + k, _m.compose(_a.set(lerp(m.x, m.px, u), y, lerp(m.z, m.pz, u)), _q.setFromEuler(_e), _b.set(s, s, s))); }
  }

  // ---- the submarines ----
  submarine(b, n) {
    const R = KEEL.r, H = KEEL.half, cuts = [-H, -12.5, 13, H], r = mulberry32(77 + n), at = [b.x, KEEL.y, b.z], K = this.K, sub = { n, b, parts: [], charges: 0, at: 0, dead: false, t: 0, next: 0, points: [], solids: [] };
    const rad = (z) => (z < -H + 9 ? R * Math.sqrt(Math.max(0, 1 - ((-H + 9 - z) / 9) ** 2.2)) : z > H - 20 ? R * (1 - 0.92 * ((z - H + 20) / 20) ** 1.75) : R), SEG = 28;
    const rag = [0, 1].map(() => Array.from({ length: SEG + 1 }, () => (r() - 0.5) * 1.5)); for (const q of rag) q[SEG] = q[0]; // how the plating will tear
    const top = '#5a656c';
    for (let s = 0; s < 3; s++) {
      const a = cuts[s], e = cuts[s + 1], L = Math.round((e - a) / 1.15), pos = [], tint = [], idx = [], w = SEG + 1;
      for (let j = 0; j <= L; j++) for (let i = 0; i <= SEG; i++) {
        const u = s === 0 ? (j / L) ** 1.25 : j / L, th = i / SEG * PI * 2, z0 = a + (e - a) * u + (j === 0 && s > 0 ? rag[s - 1][i] : 0) + (j === L && s < 2 ? rag[s][i] : 0), rr = rad(z0), y = Math.sin(th) * rr; pos.push(Math.cos(th) * rr, y, z0);
        const under = y < -0.9 + Math.sin(z0 * 0.7) * 0.05, grime = 0.78 + r() * 0.3 - (j % 5 === 0 ? 0.14 : 0) - (i % 7 === 0 ? 0.08 : 0), c = under ? [1.55, 0.82, 0.68] : [1, 1, 1]; tint.push(...c.map((v) => v * grime)); }
      for (let j = 0; j < L; j++) for (let i = 0; i < SEG; i++) { const p = j * w + i, q = p + 1, c = p + w, d = c + 1; idx.push(p, q, c, q, d, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3)); K.add(g, top, 'hull'); 
      // what shows once she is torn open: her decks, frames and a fire inside
      for (const [z, face] of [[a, -1], [e, 1]]) { if (Math.abs(z) > H - 1) continue; const zi = z - face * 1.3, ins = (geo, c, gl) => K.add(geo, c, 'in', 0.25, gl); { const q = new THREE.CircleGeometry(R * 0.97, 24); if (face < 0) q.rotateY(PI); q.translate(0, 0, zi); ins(q, '#4a3226', [0.55, 0.2, 0.05]); }
        const ring = new THREE.CylinderGeometry(R * 0.96, R * 0.96, 2, 24, 1, true); ring.rotateX(PI / 2); { const I = ring.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } } ring.translate(0, 0, zi + face * 0.75); ins(ring, '#5a4436', [0.16, 0.06, 0.02]);
        for (const y of [-1.7, 0.7]) { const q = new THREE.BoxGeometry(Math.sqrt(R * R - y * y) * 1.86, 0.16, 1.2); q.translate(0, y, zi + face * 0.55); ins(q, '#6a5648', [0.3, 0.1, 0.03]); } for (let i = 0; i < 7; i++) { const q = new THREE.BoxGeometry(0.14 + r() * 0.5, 0.5 + r() * 1.4, 0.8 + r() * 0.5); q.translate((r() - 0.5) * 5, (r() - 0.5) * 4.6, zi + face * 0.4); ins(q, ['#3a3f42', '#5d6b66', '#7a4a30'][i % 3], [0.14, 0.05, 0.015]); } }
      // the deck along her back
      const da = Math.max(a, -H + 7), de = Math.min(e, H - 15), sh = new THREE.Shape(); sh.moveTo(-1.5, -0.5); sh.lineTo(1.5, -0.5); sh.lineTo(1.12, 0.42); sh.lineTo(-1.12, 0.42); sh.closePath(); const dg = new THREE.ExtrudeGeometry(sh, { depth: de - da, steps: 8, bevelEnabled: false }); dg.translate(0, R, da); K.add(dg, '#262b2d', 'hull');
      for (let z = da + 0.8; z < de - 0.4; z += 1.5) for (const x of [-1, 1]) { const q = new THREE.BoxGeometry(0.05, 0.16, 0.8); q.rotateZ(x * 0.4); q.translate(x * 1.35, R + 0.0, z); K.add(q, '#0d0f10', 'hull'); }
      if (s === 0) { for (const [x, y] of [[-1.25, 0.65], [1.25, 0.65], [-1.25, -0.55], [1.25, -0.55]]) { const q = new THREE.CylinderGeometry(0.42, 0.42, 1.2, 14); q.rotateX(PI / 2); q.translate(x, y, -H + 0.85); K.add(q, '#1b1e1f', 'hull'); const o = new THREE.TorusGeometry(0.44, 0.06, 5, 14); o.translate(x, y, -H + 0.27); K.add(o, '#6b6f70', 'hull'); }
        for (const x of [-1, 1]) K.box('#23282a', x > 0 ? R - 0.5 : -R - 1.9, x > 0 ? R + 1.9 : -R + 0.5, 1.5, 1.72, -25.5, -23.7, 'hull'); // the bow planes
        for (let i = 0; i < 7; i++) for (const x of [-1, 1]) K.bar('#c9ccc8', x * (R * 0.985 + 0.02), -2.4 + i * 0.62, -29.5, 0.06, 0.2, 0.34, 'hull'); } // her draught marks
      if (s === 1) { // the sail, with its masts up
        const f = new THREE.Shape(); f.moveTo(0, -5.4); f.bezierCurveTo(1.5, -5.2, 1.35, -1.5, 1.2, 1); f.bezierCurveTo(1.0, 3, 0.35, 4.8, 0, 5.6); f.bezierCurveTo(-0.35, 4.8, -1.0, 3, -1.2, 1); f.bezierCurveTo(-1.35, -1.5, -1.5, -5.2, 0, -5.4); const q = new THREE.ExtrudeGeometry(f, { depth: 5, steps: 4, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.2, bevelSegments: 2, curveSegments: 9 }); q.rotateX(PI / 2); q.scale(1, 1, 1); q.translate(0, R + 5.1, -5); K.add(q, top, 'hull');
        for (const x of [-1, 1]) K.box('#23282a', x > 0 ? 0.9 : -3.5, x > 0 ? 3.5 : -0.9, R + 2.9, R + 3.1, -7.4, -5.6, 'hull'); for (const [x, z, h, rr] of [[0, -8.2, 2.7, 0.13], [0.3, -6.8, 3.4, 0.09], [-0.3, -5.6, 1.6, 0.2], [0, -4, 2.2, 0.28], [0.1, -2.4, 1.2, 0.1]]) { K.tube('#59605f', rr, [x, R + 5, z], [x, R + 5.2 + h, z], 'hull', 1, 9); if (rr < 0.2) K.bar('#1b1e1f', x, R + 5.3 + h, z, rr * 3, 0.3, rr * 3.4, 'hull'); }
        for (let i = 0; i < 4; i++) for (const x of [-1, 1]) K.bar('#0f1416', x * 0.92, R + 4.4, -9.5 + i * 0.5, 0.1, 0.24, 0.32, 'hull'); for (const x of [-1, 1]) K.bar('#d8dad6', x * 1.31, R + 2.6, -4.2, 0.05, 0.9, 0.2, 'hull'); for (const x of [-1, 1]) for (const y of [2.2, 3.0]) K.bar('#d8dad6', x * 1.31, R + y, -4.9 + (n ? 0.3 : 0), 0.05, 0.16, 0.7, 'hull'); }
      if (s === 2) { for (const [w2, h2] of [[0.26, 3.9], [3.9, 0.26]]) for (const o of [-1, 1]) { K.box('#262b2d', w2 > 1 ? (o > 0 ? 0.6 : -w2) : -0.13, w2 > 1 ? (o > 0 ? w2 : -0.6) : 0.13, h2 > 1 ? (o > 0 ? 0.6 : -h2) : -0.13, h2 > 1 ? (o > 0 ? h2 : -0.6) : 0.13, H - 7.2, H - 4.6, 'hull'); }
        const hub = new THREE.ConeGeometry(0.55, 1.5, 12); hub.rotateX(PI / 2); hub.translate(0, 0, H + 0.7); K.add(hub, '#8a6a35', 'hull'); for (let i = 0; i < 7; i++) { const q = new THREE.SphereGeometry(1, 8, 6); q.scale(0.42, 1.15, 0.07); q.rotateY(0.65); q.rotateZ(0.25); q.translate(0.2, 1.35, 0); q.rotateZ(i / 7 * PI * 2); q.translate(0, 0, H + 0.35); K.add(q, '#97743a', 'hull'); } }
      const spots = [[[-22, PI - 0.22], [2, -0.25], [21, PI - 0.35]], [[-20, 0.2], [7.5, PI - 0.55], [20.5, PI + 0.05]]][n][s], th = spots[1], z = spots[0], rr = rad(z), N = V(Math.cos(th), Math.sin(th), 0), O = V(N.x * rr, N.y * rr, z);
      { const q = _q.setFromUnitVectors(V(0, 0, 1), N).clone(), pl = (geo, x, y, zz, c, gl) => { geo.translate(x, y, zz); geo.applyQuaternion(q); geo.translate(O.x, O.y, O.z); K.add(geo, c, 'hull', 1, gl || 0); }; pl(new THREE.BoxGeometry(1.5, 1.5, 0.12), 0, 0, 0.0, '#3a3530'); for (let i = 0; i < 6; i++) for (const e2 of [-1, 1]) { pl(new THREE.BoxGeometry(0.25, 0.12, 0.05), -0.625 + i * 0.25, e2 * 0.69, 0.08, i % 2 ? '#1d1e1f' : '#d8b12a'); pl(new THREE.BoxGeometry(0.12, 0.25, 0.05), e2 * 0.69, -0.625 + i * 0.25, 0.08, i % 2 ? '#1d1e1f' : '#d8b12a'); } for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) pl(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6).rotateX(PI / 2), x, y, 0.09, '#8c9093');
        sub.points.push({ sub, s, n: N, q, local: O.clone().addScaledVector(N, 0.07), pos: V(AT.x + b.x + O.x + N.x * 0.07, KEEL.y + O.y + N.y * 0.07, AT.z + b.z + z), set: false, gone: false, name: ['bow', 'control room', 'engine room'][s] }); }
      const m = drawn(K.bake(at), at); this.root.add(m); const Zc = (a + e) / 2; sub.parts.push({ m, home: m.position.clone(), mid: Zc, end: [[-0.9, -1.55, -3.0, 0.13, 0.05, -0.2], [0.5, -1.35, 0, -0.03, 0, 0.16], [1.2, -1.3, 3.4, -0.16, -0.07, -0.34]][s].map((v, i) => (n && (i === 0 || i > 3) ? -v : v)) });
    }
    // what a diver runs into: narrower above and below, segment by segment
    const col = (x0, x1, y0, y1, z0, z1) => sub.solids.push([b.x + x0, b.x + x1, KEEL.y + y0, KEEL.y + y1, b.z + z0, b.z + z1]);
    for (let z = -H; z < H - 0.5;) { const flat = z >= -H + 9 && z < H - 20, l = flat ? H - 20 - z : 2.2, rr = rad(z + l / 2) + 0.05; for (const [w, h] of [[0.96, 0.36], [0.8, 0.66], [0.52, 0.9]]) col(-rr * w, rr * w, -rr * h, rr * h, z, Math.min(H, z + l)); z += l; }
    col(-1.4, 1.4, R - 0.4, R + 0.42, -H + 7, H - 15); col(-1.3, 1.3, R, R + 5.2, -10.3, 0.5); for (const [w, h] of [[0.2, 3.9], [3.9, 0.2]]) col(-w, w, -h, h, H - 7.2, H - 4.6);
    sub.live = sub.solids.map((q) => this.solid(...q)); return sub;
  }

  limpets() { // the charges: a drum of explosive on four magnets, a timer and a lamp on its lid
    const g = new THREE.Group(); P.cyl(g, '#30362f', 0.23, 0.25, 0.2, 0, 0, 0.14, PI / 2, 0, 0, 18); P.cyl(g, '#c79a2c', 0.242, 0.244, 0.05, 0, 0, 0.13, PI / 2, 0, 0, 18); P.cyl(g, '#23271f', 0.17, 0.2, 0.06, 0, 0, 0.26, PI / 2, 0, 0, 16); for (let i = 0; i < 4; i++) P.cyl(g, '#7b8083', 0.07, 0.07, 0.07, Math.cos(i * PI / 2 + PI / 4) * 0.24, Math.sin(i * PI / 2 + PI / 4) * 0.24, 0.03, PI / 2, 0, 0, 10); for (const s of [-1, 1]) P.box(g, '#8c9093', 0.03, 0.04, 0.12, s * 0.15, 0.1, 0.32); P.box(g, '#8c9093', 0.33, 0.04, 0.03, 0, 0.1, 0.39); P.box(g, '#101410', 0.16, 0.08, 0.02, 0, -0.05, 0.295);
    const K = new Kit(); K.raw(bakeGeometry(g), 'far', 1, 0.16); { const q = new THREE.BoxGeometry(0.13, 0.05, 0.02); q.translate(0, -0.05, 0.3); K.add(q, '#ffffff', 'far', 0, [1.6, 0.25, 0.1]); } const geo = K.bake();
    for (const s of this.subs) for (const w of s.points) { const m = new THREE.Mesh(geo, deepMat); m.position.copy(w.local); m.quaternion.copy(w.q); m.visible = false; m.frustumCulled = false; s.parts[w.s].m.add(m); w.m = m; }
  }
  glows() {
    const K = this.K, L = K.halos.map((h) => [AT.x + h[0], h[1], AT.z + h[2], ...h[3], h[4], h[5], h[6]]); this.weak = L.length;
    for (const s of this.subs) { const X = AT.x + s.b.x, Z = AT.z + s.b.z, g = 2 + s.n; for (const w of s.points) { L.push([w.pos.x + w.n.x * 0.35, w.pos.y + w.n.y * 0.35, w.pos.z, 1, 0.6, 0.12, 1.5, 0, 2]); } for (const [x, y, z, c, z2] of [[-3.6, KEEL.r + 3, -6.5, LAMP.red, 0.9], [3.6, KEEL.r + 3, -6.5, [0.2, 1, 0.4], 0.9], [0, KEEL.r + 5.6, 0.2, [0.9, 0.95, 1], 0.8], [0, 1.5, KEEL.half - 5, [0.9, 0.95, 1], 0.7]]) L.push([X + x, KEEL.y + y, Z + z, ...c, z2, g, 0]); }
    this.minesAt = L.length; for (let i = 0; i < this.mine.length; i += 5) { const m = this.mine[i]; L.push([AT.x + m.x, m.y + 0.95, AT.z + m.z, 1, 0.12, 0.05, 0.6, 0, 3.1 + i * 0.07]); }
    const n = L.length, F = (k, f) => new THREE.BufferAttribute(new Float32Array(n * k).map((_, i) => f(L[i / k | 0], i % k)), k); const g = new THREE.BufferGeometry(); g.setAttribute('position', F(3, (l, i) => l[i])); g.setAttribute('tint', F(3, (l, i) => l[3 + i])); g.setAttribute('how', this.how = F(3, (l, i) => l[6 + i]));
    const m = (this.halo = new THREE.Points(g, haloMat)); m.frustumCulled = false; m.renderOrder = 63; this.root.add(m);
    const list = []; for (const [x, y, z, d, tint, reach] of K.beams) { const c = new THREE.CylinderGeometry(reach * 0.3, 0.45, reach, 20, 5, true); c.translate(0, reach / 2, 0); c.applyQuaternion(_q.setFromUnitVectors(V(0, 1, 0), d)); c.translate(AT.x + x, y, AT.z + z); const p = c.attributes.position, T = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const u = clamp(((p.getX(i) - AT.x - x) * d.x + (p.getY(i) - y) * d.y + (p.getZ(i) - AT.z - z) * d.z) / reach, 0, 1); T.set([...tint, 0.2 * (1 - u) ** 1.6], i * 4); } c.setAttribute('tint', new THREE.BufferAttribute(T, 4)); c.deleteAttribute('uv'); list.push(c); }
    const b = new THREE.Mesh(mergeGeometries(list), beamMat); b.frustumCulled = false; b.renderOrder = 62; this.root.add(b);
  }
  bursts() {
    const n = (this.N = 1500), g = new THREE.BufferGeometry(); this.bi = 0; for (const [k, s] of [['position', 3], ['go', 3], ['how', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s).fill(k === 'how' ? -99 : 0), s).setUsage(THREE.DynamicDrawUsage));
    this.burst = new THREE.Points(g, burstMat); this.burst.frustumCulled = false; this.burst.renderOrder = 64; this.root.add(this.burst);
    const geo = new THREE.IcosahedronGeometry(1, 4); this.shells = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(geo, shellMat()); m.frustumCulled = false; m.visible = false; m.renderOrder = 65; this.root.add(m); return { m, t: 9, r: 1 }; });
  }
  // n of a kind (0 bubbles, 1 sparks, 2 silt) thrown out from a place
  throw(p, n, kind, speed, life, size, wide = 0.3, up = 0) {
    const A = this.burst.geometry.attributes, now = fxU.uTime.value; for (let i = 0; i < n; i++) { const k = this.bi++ % this.N, th = Math.random() * PI * 2, c = Math.random() * 2 - 1, s = Math.sqrt(1 - c * c), v = speed * (0.25 + Math.random() * 0.75), x = s * Math.cos(th), z = s * Math.sin(th);
      A.position.setXYZ(k, p.x + x * wide * Math.random(), p.y + c * wide * Math.random(), p.z + z * wide * Math.random()); A.go.setXYZ(k, x * v, c * v + up, z * v); A.how.setXYZW(k, now + Math.random() * 0.12, life * (0.6 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.8), kind); }
    for (const a of [A.position, A.go, A.how]) a.needsUpdate = true;
  }

  // ---------------- running it ----------------
  get ready() { const T = this.poi.base.tasks; return T.every((t) => t === this.task || t.done); } // the line cut and the logs taken
  zone(p) { return inTunnel(p, 0.6) ? 'tunnel' : inBerth(p) ? 'berth' : ''; }
  update(dt, g) {
    this.g = g; const pl = g.player, C = g.campaign, T = this.task; this.t += dt; fxU.uTime.value = this.t % 4000;
    const x = pl.pos.x - AT.x, z = pl.pos.z - AT.z, near = !!pl.under && x > 0 && x < 330 && Math.abs(z) < 150; this.root.visible = near; this.near = near; this.inside = near ? this.zone(pl.pos) : '';
    // the grille over the tunnel: up when the harbour's own two jobs are done
    const open = this.ready || T.done ? 1 : 0; if (open !== this.gateK) { const was = this.gateK; this.gateK = clamp(this.gateK + (open ? dt / 3 : -dt), 0, 1); this.gate.position.y = this.gateK * 4.1; if (!was && near) g.audio.lock('strain', this.door, 1.4); if (this.gateK > 0.5 && this.gateC.alive) g.physics.remove(this.gateC); else if (this.gateK < 0.5 && !this.gateC.alive) g.physics.add(this.gateC); }
    let left = null; // where the objective is
    if (!this.inside && !this.wasIn) left = this.door; else { let bd = 1e9; for (const s of this.subs) if (!s.dead) for (const w of s.points) if (!w.set) { const d = w.pos.distanceToSquared(pl.pos); if (d < bd) { bd = d; left = w.pos; } } } if (this.inside) this.wasIn = true; else if (!pl.under) this.wasIn = false; if (left) T.pos.copy(left);
    if (C.current() === this.poi.base && this.ready && !T.done && !pl.under && !this.told && Math.hypot(x - 28, z - DOCK) < 15) { this.told = true; g.hud.toast('The tunnel is in the dock under this shed: get in and dive', 4); }
    for (const s of this.subs) this.tend(s, dt, g);
    this.note(g);
    if (!T.done && !this.won && this.subs.every((s) => s.dead && s.t > 8.5)) { this.won = true; C.finish(T); }
    if (deepU.uFlash.value.w > 0) deepU.uFlash.value.w = Math.max(0, deepU.uFlash.value.w - dt * (3 + deepU.uFlash.value.w * 4));
    for (const q of this.shells) if (q.m.visible) { q.t += dt; const u = q.t / q.life; if (u >= 1) { q.m.visible = false; continue; } q.m.scale.setScalar(q.r * (1 - (1 - u) ** 3)); q.m.material.uniforms.k.value = (1 - u) ** 2 * q.k; }
    for (let i = 0; i < this.mine.length; i++) { const m = this.mine[i]; if (m.at && this.t > m.at && !m.gone) this.detonate(m, i, g); }
    if (!near) return;
    fxU.uFar.value = g.scene.fog.far; fxU.uPx.value = g.renderer.domElement.height; burstMat.uniforms.uHaze.value.copy(g.scene.fog.color); this.netMat.color.set('#5a6f70').multiplyScalar(lerp(0.4, 1, this.W.skyUniforms.uLight.value));
    if (this.inside !== 'tunnel') { this.mine.forEach((m, i) => this.moor(m, i, this.t)); this.mineM.instanceMatrix.needsUpdate = this.linkM.instanceMatrix.needsUpdate = true;
      const y = pl.pos.y + 0.3, bump = this.mine.findIndex((m) => !m.gone && !m.at && Math.abs(m.y - y) < 1.15 && Math.hypot(AT.x + m.px - pl.pos.x, AT.z + m.pz - pl.pos.z) < 1.2); if (bump >= 0) { this.mine[bump].at = this.t + 0.35; g.audio.charge('switch', pl.pos, 1); } }
    // the place is not silent: steel working, a ping from somewhere in the boats
    if (this.inside && (this.creakT = (this.creakT ?? 4) - dt) <= 0) { this.creakT = 7 + Math.random() * 9; if (this.inside === 'berth' && !this.subs[0].dead && Math.random() < 0.55) g.audio.ping(V(AT.x + 172, KEEL.y, AT.z)); else g.audio.steel(V(pl.pos.x + (Math.random() - 0.5) * 30, pl.pos.y, pl.pos.z + (Math.random() - 0.5) * 30), 0.35); }
    if ((this.leakT = (this.leakT || 0) - dt) <= 0) { this.leakT = 0.3; this.throw(_a.set(AT.x + 70.9, -7.6, AT.z + 41.2), 2, 0, 0.2, 3, 0.03); this.throw(_a.set(AT.x + 104, -25, AT.z - 11.4), 2, 0, 0.2, 4, 0.03); }
  }
  // one boat: her fuse, and after it her end
  tend(s, dt, g) {
    if (s.at && !s.dead) {
      const left = s.at - g.time, tick = left > 10 ? Math.ceil(left / 2) * 2 : left > 3 ? Math.ceil(left) : Math.ceil(left * 2) / 2;
      if (tick < s.last && left > 0.05) { s.last = tick; for (const w of s.points) if (!w.gone) g.audio.charge('beep', w.pos, 0.7); }
      s.points.forEach((w, i) => { if (!w.gone && g.time > s.at + i * 0.55) { w.gone = true; w.m.visible = false; this.blast(w.pos, g, BLAST, 2.6); if (i === 2) this.sink(s, false); } });
    }
    if (!s.dead) return; s.t += dt; const flick = s.t < 1.6 ? (Math.random() < 0.5 ? 1 : 0.1) : 0; fxU.uOn.value[2 + s.n] = flick;
    if (s.t > 14) { s.t = Math.max(s.t, 14); } if (s.t < 13) { this.lie(s, s.t); if (s.t > 5.6 && !s.down) { s.down = true; const c = V(AT.x + s.b.x, BED + 0.6, AT.z + s.b.z); g.audio.steel(c, 1.5); if (this.near) for (let i = 0; i < 9; i++) this.throw(_a.set(c.x + (Math.random() - 0.5) * 8, c.y, c.z + (i - 4) * 8), 9, 2, 3.4, 9, 3.4, 2, 0.5); if (g.player.pos.distanceTo(c) < 70) g.player.shakeT = Math.max(g.player.shakeT, 0.4); } }
    if (this.near && (s.next -= dt) <= 0 && s.t < 90) { s.next = 0.12; const w = s.points[Math.random() * 3 | 0]; _a.copy(w.local); s.parts[w.s].m.localToWorld(_a); this.throw(_a, s.t < 20 ? 7 : 2, 0, 0.7, 7, 0.09, 1.2, 0.6); if (s.t < 25 && Math.random() < 0.3) this.throw(_a, 2, 2, 0.8, 6, 1.8, 1, 0.8); }
  }
  // her three pieces, t seconds after: apart, down, and rolled over on the bottom
  lie(s, t) {
    const k = clamp(t / 6, 0, 1), fall = k * k * (1.6 - 0.6 * k), slow = smoothstep(0, 8, t);
    for (const q of s.parts) { const [x, y, z, rx, ry, rz] = q.end; _e.set(rx * slow, ry * slow, rz * slow); q.m.quaternion.setFromEuler(_e); _a.set(0, 0, q.mid).applyQuaternion(q.m.quaternion); q.m.position.copy(q.home).add(_b.set(x * slow, y * fall, z * slow + q.mid)).sub(_a); }
  }
  sink(s, quiet) {
    if (s.dead) return; s.dead = true; s.t = quiet ? 100 : 0; s.down = quiet; for (const w of s.points) { w.set = w.gone = true; w.m.visible = false; } this.marks(); fxU.uOn.value[2 + s.n] = 0;
    for (const c of s.live) this.W.physics.remove(c); s.live = s.solids.map(([a, b, c, d, e, f]) => this.solid(a, b, c - 1.4, d - 1.4, e, f)); if (quiet) { this.lie(s, 20); return; }
    const g = this.g; g.audio.steel(V(AT.x + s.b.x, KEEL.y, AT.z + s.b.z), 1.6);
    // and the nearest mines go with her, one after the other, those not beside him
    let n = 0; for (const m of this.mine) { const d = Math.hypot(m.x - s.b.x, m.z - s.b.z), me = Math.hypot(AT.x + m.x - g.player.pos.x, m.y - g.player.pos.y, AT.z + m.z - g.player.pos.z); if (!m.gone && !m.at && d < 34 && me > 16 && n < 6) m.at = this.t + 0.9 + n++ * 0.5 + Math.random() * 0.3; }
    const other = this.subs[1 - s.n]; if (g.mate && g.mate.on) g.mate.say(other.dead ? 'Both boats are finished. We are done here.' : 'She is breaking up. One more.', true); else g.hud.toast(other.dead ? 'Both submarines destroyed' : 'Submarine destroyed: one left');
  }
  restore() { // the site has been taken back: the berth as it was
    this.won = false; for (const s of this.subs) { for (const c of s.live) this.W.physics.remove(c); s.live = s.solids.map((q) => this.solid(...q)); s.dead = s.down = false; s.t = s.at = s.charges = 0; for (const w of s.points) { w.set = w.gone = false; w.m.visible = false; } for (const q of s.parts) { q.m.position.copy(q.home); q.m.quaternion.identity(); } fxU.uOn.value[2 + s.n] = 1; } for (const m of this.mine) { m.gone = false; m.at = 0; } this.marks();
  }
  marks() { let i = this.weak; for (const s of this.subs) { for (const w of s.points) this.how.setX(i++, w.set ? 0 : 1.5); i += 4; } for (let k = 0; k < this.mine.length; k += 5) this.how.setX(this.minesAt + k / 5, this.mine[k].gone ? 0 : 0.6); this.how.needsUpdate = true; }

  blast(p, g, radius, size) {
    const pl = g.player, d = pl.pos.distanceTo(p); g.audio.explosion(p); deepU.uFlash.value.set(p.x, p.y, p.z, 9 * size);
    if (this.near) { this.throw(p, 90, 0, 9 * size, 5, 0.1, 1, 1.5); this.throw(p, 40, 1, 12 * size, 0.7, 0.16, 0.6); this.throw(p, 22, 2, 3.2 * size, 9, 2.2 * size, 1.4, 0.6);
      for (const [r, life, k, c] of [[2.6 * size, 0.55, 3.2, '#ffc27a'], [radius * 0.9, 0.8, 0.5, '#a8d8e8']]) { const q = this.shells.reduce((a, b) => (!b.m.visible ? b : a.m.visible && b.t > a.t ? b : a)); q.m.position.copy(p); q.m.visible = true; q.m.scale.setScalar(0.1); q.t = 0; q.r = r; q.life = life; q.k = k; q.m.material.uniforms.c.value.set(c); q.m.material.uniforms.k.value = k; } }
    // water carries a blast further than air does
    if (d < radius && pl.alive) pl.takeRaw(Math.min(90, Math.round(125 * (1 - d / radius) ** 1.15)), 'blast'); if (d < 75) { pl.shakeT = Math.max(pl.shakeT, 0.65 * (1 - d / 75)); buzz([40, 30, 60], { pri: 2 }); } if (d < radius * 1.5 && pl.alive) { const k = Math.min(1, 1.1 - d / (radius * 1.5)); pl.dazeT = Math.max(pl.dazeT || 0, 0.6 + k * 2.5); g.audio.concuss(k * 0.7); }
  }
  detonate(m, i, g) { m.gone = true; this.moor(m, i, this.t); this.mineM.instanceMatrix.needsUpdate = this.linkM.instanceMatrix.needsUpdate = true; this.blast(_b.set(AT.x + m.px, m.y, AT.z + m.pz).clone(), g, 9, 1.3); this.marks(); }

  clock(s, g) { const n = Math.max(0, Math.ceil(s.at - g.time)); return '0:' + String(n).padStart(2, '0'); }
  note(g) { const live = this.subs.filter((s) => !s.dead), run = live.find((s) => s.at), n = this.subs.reduce((k, s) => k + s.points.filter((w) => w.set).length, 0); this.task.note = this.task.done ? '' : !this.ready ? 'tunnel locked' : run ? `detonation in ${this.clock(run, g)}` : `${n} of 6 charges`; }
  // Asked every frame while the player swims under water. True: the prompt is taken.
  use(pl, dt, input) {
    const g = this.g; if (!g || !this.near) return false; const hud = g.hud; let best = null, bd = REACH;
    if (!this.ready && !this.task.done && pl.pos.distanceTo(this.door) < 4.5) { const w = this.poi.base.tasks.find((t) => t !== this.task && !t.done); hud.prompt(`The grille is locked: ${w ? w.label.toLowerCase() : ''} first`); return true; }
    for (const s of this.subs) if (!s.dead && !s.at) for (const w of s.points) if (!w.set) { const d = Math.hypot(pl.pos.x - w.pos.x, pl.pos.y + 0.4 - w.pos.y, pl.pos.z - w.pos.z); if (d < bd) { bd = d; best = w; } }
    const drop = () => { if (this.hold) hud.progress(null); if (this.work && !this.work.set) this.work.m.visible = false; this.hold = 0; this.work = null; };
    if (!best || (this.work && this.work !== best)) { drop(); if (best) return true; const run = this.subs.find((s) => s.at && !s.dead); if (run) { const c = this.subs[run.n].points.reduce((m, w) => Math.min(m, w.pos.distanceTo(pl.pos)), 1e9); hud.prompt(`Detonation in <b>${this.clock(run, g)}</b>${c < BLAST + 3 ? ' &nbsp;·&nbsp; too close, swim clear' : ''}`); return true; } return false; }
    hud.prompt('<b>Hold E</b> Set the charge'); if (!input.down('KeyE')) { drop(); return true; }
    const was = this.hold || 0, t = (this.hold = was + dt), at = (x) => t >= x && was < x, A = g.audio; this.work = best;
    // held against the hull in front of it while his hands work
    const k = 1 - Math.exp(-5 * dt); pl.vel.multiplyScalar(1 - k); _a.copy(best.pos).addScaledVector(best.n, 0.95); _a.y -= 0.42; pl.pos.lerp(_a, k * 0.8); pl.workAt = g.time; pl.workYaw = Math.atan2(best.n.x, best.n.z);
    if (at(0.1)) A.charge('pouch', pl.pos, 0.8); if (at(1.3)) { A.lock('bite', best.pos, 1.3); buzz(24, { kind: 'tap', pri: 1 }); } for (const x of [2.1, 2.35, 2.6, 2.95]) if (at(x)) { A.charge('key', pl.pos, 1); A.charge('beep', pl.pos, 0.3); buzz(8, { kind: 'tap', pri: 0 }); } if (at(3.7)) { A.charge('switch', pl.pos, 1.1); buzz(18, { kind: 'tap', pri: 1 }); }
    best.m.visible = t > 0.9; best.m.scale.setScalar(1); best.m.position.copy(best.local).addScaledVector(best.n, 0.45 * (1 - smoothstep(0.9, 1.3, t)));
    hud.progress('Setting the charge', t / PLANT); if (t < PLANT) return true;
    hud.progress(null); this.hold = 0; this.work = null; best.set = true; const s = best.sub; s.charges++; this.marks(); const say = (l) => (g.mate && g.mate.on ? g.mate.say(l, true) : hud.toast(l, 3));
    if (s.charges < 3) say(s.charges === 1 ? 'Charge one is on. Two more along the hull.' : 'Two on. One left on this boat.'); else { s.at = g.time + FUSE; s.last = FUSE + 1; say('That is three. Thirty seconds. Swim clear!'); hud.banner('30 SECONDS: GET CLEAR', '#ffc27a'); }
    return true;
  }
  // what to point at, for the HUD: the weak points left, or the way in
  pins(pl) {
    const T = this.task; if (T.done || !this.ready || !pl.under) return []; const out = [];
    if (this.inside === 'berth') { for (const s of this.subs) if (!s.dead && !s.at) for (const w of s.points) if (!w.set) out.push([w.pos, w.name]); out.sort((a, b) => a[0].distanceToSquared(pl.pos) - b[0].distanceToSquared(pl.pos)); const near = this.subs.find((s) => out.length && s.points.some((w) => w.pos === out[0][0])); return out.filter(([p]) => near.points.some((w) => w.pos === p)); } // (one boat at a time)
    return !this.inside && pl.pos.distanceTo(this.door) < 60 && pl.pos.x < AT.x + 62 ? [[this.door, 'tunnel']] : [];
  }
}
