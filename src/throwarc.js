// The way a thrown thing will go, drawn to be read at a glance: a white ribbon with a dark edge, broad by the hand and narrower the further off it is,
// a soft pulse running along it the way the throw goes, and a target where it comes down that is always seen open, never edge-on.
import * as THREE from 'three';
import { seeThrough } from './physics.js';

const MOST = 140, STEP = 0.03, FRAME = 1 / 60, G = 16; // points at most; seconds from one to the next; the step the thing itself flies in
const _q = new THREE.Vector3(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _e = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, 1);

const ribbonVS = `
attribute vec3 ahead; attribute vec2 along; uniform vec2 uView; varying vec2 vAt; varying float vPx;
void main() {
  vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0), b = projectionMatrix * modelViewMatrix * vec4(ahead, 1.0);
  float wa = max(a.w, 0.05), wb = max(b.w, 0.05); vec2 d = (b.xy / wb - a.xy / wa) * uView; float l = length(d); d = l > 1e-4 ? d / l : vec2(0.0, 1.0);
  float px = clamp(0.045 * projectionMatrix[1][1] * uView.y / wa, 1.5, 5.0) + 1.9; // half its width with the edge, CSS pixels
  a.xy += vec2(-d.y, d.x) * along.y * px / uView * a.w; vAt = vec2(along.x, along.y * px); vPx = px; gl_Position = a;
}`;
const ribbonFS = `
uniform float uRun, uSeen; varying vec2 vAt; varying float vPx;
void main() {
  float side = vPx - 1.9 - abs(vAt.y), core = smoothstep(-0.5, 0.5, side), edge = smoothstep(0.0, 1.2, vPx - abs(vAt.y));
  float k = 0.5 + 0.5 * cos((vAt.x - uRun) * 1.0471976), shade = mix(0.58, 1.0, smoothstep(0.15, 0.6, k)); // a wave every six metres
  gl_FragColor = vec4(vec3(mix(0.02, shade, core)), mix(edge * 0.85, 1.0, core) * smoothstep(0.15, 1.3, vAt.x) * uSeen);
  #include <colorspace_fragment>
}`;
const markVS = `varying vec2 vP; void main() { vP = position.xy * 1.25; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * 1.25, 0.0, 1.0); }`;
const markFS = `
uniform float uSeen; varying vec2 vP;
void main() {
  float r = length(vP), w = fwidth(r) * 0.75 + 1e-4;
  float ring = smoothstep(0.76 - w, 0.76 + w, r) * (1.0 - smoothstep(1.0 - w, 1.0 + w, r)), dark = smoothstep(0.64 - w, 0.64 + w, r) * (1.0 - smoothstep(1.13 - w, 1.13 + w, r));
  float dot_ = 1.0 - smoothstep(0.3 - w, 0.3 + w, r), rim = 1.0 - smoothstep(0.42 - w, 0.42 + w, r);
  if (uSeen < 0.5) { float s = abs(fract(atan(vP.y, vP.x) * 1.2732395) - 0.5) * 2.0; float k = smoothstep(0.35, 0.5, s); ring *= k; dark *= k; } // (behind something: a broken ring)
  vec3 c = mix(vec3(0.02), vec3(1.0), ring); c = mix(c, vec3(1.0, 0.16, 0.02), dot_);
  float a = max(max(ring, dark * 0.85), max(dot_, rim * 0.85)); a = max(a, 0.16 * (1.0 - smoothstep(1.0 - w, 1.0 + w, r))); gl_FragColor = vec4(c, a * mix(0.75, 1.0, uSeen));
  #include <colorspace_fragment>
}`;

export class ThrowArc {
  constructor(g) {
    this.g = g; this.n = 0; this.pts = new Float32Array(MOST * 3); this.view = new THREE.Vector2(); this.run = { value: 0 };
    const geo = this.geo = new THREE.BufferGeometry(), at = (name, k) => { const a = new THREE.BufferAttribute(new Float32Array(MOST * 2 * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.aP = at('position', 3); this.aN = at('ahead', 3); this.aS = at('along', 2); const ix = []; for (let i = 0; i < MOST - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(ix);
    const mat = (vertexShader, fragmentShader, uniforms, more) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false, fog: false, ...more });
    // what is in plain sight, and fainter what is hidden behind something
    const line = (seen, depthFunc, order) => { const m = new THREE.Mesh(geo, mat(ribbonVS, ribbonFS, { uView: { value: this.view }, uRun: this.run, uSeen: { value: seen } }, { depthFunc })); m.frustumCulled = false; m.renderOrder = order; return m; };
    this.line = new THREE.Group(); this.line.add(line(0.38, THREE.GreaterDepth, 5), line(1, THREE.LessEqualDepth, 5.1));
    this.end = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(markVS, markFS, { uSeen: { value: 1 } }, { depthTest: false })); this.end.frustumCulled = false; this.end.renderOrder = 5.2;
    this.hide(); g.scene.add(this.line, this.end);
  }
  hide() { this.line.visible = this.end.visible = false; }
  // p, v: where it leaves the hand and how fast; cast(from, dir, far): what it meets; water: whether that ends it
  show(p, v, cast, water) {
    const P = this.pts, g = this.g; let n = 0; this.end.visible = false; _q.copy(p); _v.copy(v); const put = (o) => { P[n * 3] = o.x; P[n * 3 + 1] = o.y; P[n * 3 + 2] = o.z; n++; }; put(_q);
    while (n < MOST) {
      _d.copy(_v); _d.y -= G * (STEP + FRAME) / 2; _v.y -= G * STEP; const sp = _d.length(), hit = cast(_q, _d.divideScalar(sp), sp * STEP + 0.05); // (the same curve the thing flies, sixty steps a second)
      if (hit) { put(hit.point); this.mark(hit.point, hit.normal); break; }
      _q.addScaledVector(_d, sp * STEP); put(_q);
      if (water) { const lv = g.world.waterLevel(_q.x, _q.z, _q.y); if (_q.y < lv) { _q.y = lv; this.mark(_q, _n.set(0, 1, 0)); break; } }
    }
    const A = this.aP.array, B = this.aN.array, S = this.aS.array; let s = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = Math.min(i + 1, n - 1) * 3, c = Math.max(i - 1, 0) * 3; if (i) s += Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2]);
      for (let e = 0; e < 2; e++) { const k = (i * 2 + e) * 3; for (let x = 0; x < 3; x++) { A[k + x] = P[a + x]; B[k + x] = P[a + x] + (P[b + x] - P[c + x]) * 0.5; } S[(i * 2 + e) * 2] = s; S[(i * 2 + e) * 2 + 1] = e ? 1 : -1; }
    }
    this.aP.needsUpdate = this.aN.needsUpdate = this.aS.needsUpdate = true; this.geo.setDrawRange(0, (n - 1) * 6); this.view.set(innerWidth / 2, innerHeight / 2); this.run.value = g.time * 9 % 6; this.line.visible = true;
  }
  // The target lies on what is hit, but turned up towards the eye as far as it takes to be read from far off over flat ground; never smaller than a fingertip's worth of pixels
  mark(at, normal) {
    const g = this.g, cam = g.camera, o = this.end; _e.copy(cam.position).sub(at); const far = _e.length(); _e.divideScalar(far || 1); _n.copy(normal).normalize();
    const k = _n.dot(_e), LEAN = 0.5; if (k < LEAN) { _n.addScaledVector(_e, -k); if (_n.lengthSq() < 1e-6) _n.set(0, 1, 0).addScaledVector(_e, -_e.y); _n.normalize().multiplyScalar(Math.sqrt(1 - LEAN * LEAN)).addScaledVector(_e, LEAN); }
    o.position.copy(at).addScaledVector(normal, 0.03); o.quaternion.setFromUnitVectors(FWD, _n); const px = far * Math.tan(cam.fov * Math.PI / 360) / (innerHeight / 2); o.scale.setScalar(Math.max(0.3, 13 * px));
_q.copy(at).addScaledVector(normal, 0.35).sub(cam.position); const l = _q.length(), hit = l > 1 && g.physics.raycast(cam.position, _d.copy(_q).divideScalar(l), l - 0.1, seeThrough); this.hid = hit; // (seen or not from just above it: the ground itself does not count)
    o.material.uniforms.uSeen.value = hit ? 0 : 1; o.visible = true;
  }
}
