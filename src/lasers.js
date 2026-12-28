// The aiming lasers of the enemy: each has an AN/PEQ-15 on the top rail of his gun (guns.js) and switches its red beam on when he brings the gun up in a
// fight. A thread of light in the air from the box to whatever stops it, a dot there, and a bright point at the box when it looks your way: so one can see
// where a shot is coming from. No friend carries one. All of them are one draw call; a thermal sight does not show them.
import * as THREE from 'three';
import { noiseMap } from './surface.js';
import { seeThrough } from './physics.js';
import { angleWrap, clamp } from './util.js';

const CAP = 18, FAR = 170, REACH = 220; // lasers at once; from how far off they are drawn; how far they carry
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Lasers {
  constructor(game) {
    this.g = game; this.list = new Map(); this.day = { value: 1 };
    const q = new THREE.PlaneGeometry(2, 1), g = (this.geo = new THREE.InstancedBufferGeometry()); q.translate(0, 0.5, 0); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.at = ['from', 'to'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 12), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = 0;
    this.px = { value: 0.002 };
    // from: the box on the gun, and which part this is (0 the beam, 1 the point at the box, 2 the dot where it ends); to: the far end, how bright
    const m = (this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uPx: this.px, uDay: this.day, uNoise: { value: noiseMap }, uT: { value: 0 }, uTube: { value: 0 } },
      vertexShader: `attribute vec4 from, to; uniform float uPx; varying vec2 vQ; varying float vD, vP, vKind, vE;
        #include <fog_pars_vertex>
        void main() {
          vec3 A = (viewMatrix * vec4(from.xyz, 1.0)).xyz, B = (viewMatrix * vec4(to.xyz, 1.0)).xyz, ax = B - A; float len = length(ax); ax /= max(len, 0.01); vE = 9.0; vKind = from.w; vP = to.w; vec4 mvPosition;
          if (from.w < 0.5) { // the beam: as thin as it is, but never thinner than the eye can make out
            float t0 = 0.0, t1 = len; if (abs(ax.z) > 1e-4) { float c = (-0.25 - A.z) / ax.z; if (B.z > -0.25) t1 = clamp(c, 0.0, len); if (A.z > -0.25) t0 = clamp(c, 0.0, len); } // (only what lies before the eye)
            float t = mix(t0, t1, position.y); vec3 p = A + ax * t, s = cross(ax, normalize(p)); float sl = length(s); vP *= smoothstep(0.0, 0.03, sl); vQ = vec2(position.x, 0.0); vD = t; vE = length(p);
            mvPosition = vec4(p + s / max(sl, 1e-4) * position.x * max(0.003, -p.z * uPx * 1.35), 1.0);
          } else {
            bool eye = from.w < 1.5; vec3 p = eye ? A : B; float d = length(p), at = eye ? max(dot(ax, normalize(-p)), 0.0) : 0.0; vQ = vec2(position.x, position.y * 2.0 - 1.0); vD = 0.0;
            if (eye) vP *= 0.35 + 0.65 * pow(at, 40.0);
            p += normalize(-p) * min(0.06, d * 0.2); p.xy += vQ * max(eye ? 0.022 : 0.026, d * uPx * (eye ? 2.6 + 3.4 * pow(at, 40.0) : 2.4)); mvPosition = vec4(p, 1.0);
          }
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uDay, uT, uTube; varying vec2 vQ; varying float vD, vP, vKind, vE;
        #include <fog_pars_fragment>
        void main() {
          float r = dot(vQ, vQ), a, core; if (vKind < 0.5) { float n = texture2D(uNoise, vec2(vD * 0.11 - uT * 0.04, uT * 0.017)).r; core = exp(-r * 9.0); a = exp(-r * 2.6) * mix(0.4, 0.8, uDay) * (0.72 + 0.56 * n) * smoothstep(0.4, 4.0, vE); } // (it lives on the dust in the air)
          else { core = exp(-r * 8.0); a = (exp(-r * 3.4) * 1.15 - 0.04); }
          a *= vP * (1.0 + 1.2 * uTube); if (a < 0.01) discard;
          gl_FragColor = vec4(mix(mix(vec3(1.0, 0.035, 0.02), vec3(1.6, 0.32, 0.24), core * (vKind < 0.5 ? 0.25 : 0.9)), vec3(3.0), uTube), min(a, 0.95)); // (goggles show it as the brightest thing there is)
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }))); this.u = m.material.uniforms; m.name = 'lasers'; m.frustumCulled = false; m.visible = false; m.renderOrder = 58.7; game.scene.add(m);
  }

  // Is his on? In a fight, gun up, not on the run and not changing magazines
  on(b) { return b.alive && b.state === 'combat' && !!b.gun && !!b.gun.emit && b.model.root.visible && !b.flee && !(b.reloadT > 0) && !(b.shock && b.shock.t > 0) && !b.grab && (b.crouch !== true || b.visible || b.peek) && Math.hypot(b.vel.x, b.vel.z) < 3.3; }

  update(dt) {
    const g = this.g, L = this.list, eye = g.camera.position, P = g.physics, C = [];
    for (const b of g.bots) { if (L.has(b) || !this.on(b)) continue; if (b.pos.distanceToSquared(eye) < FAR * FAR) L.set(b, { k: 0, t: 0, len: REACH, end: new THREE.Vector3(), a: new THREE.Vector3(), d: new THREE.Vector3() }); }
    if (!L.size) { if (this.mesh.visible) this.mesh.visible = false; return; }
    for (const [b, s] of L) {
      const on = this.on(b), dist = b.pos.distanceTo(eye); s.k = clamp(s.k + (on ? dt * 7 : -dt * 10), 0, 1); if (!s.k || !b.gun || !b.gun.emit || dist > FAR * 1.1) { L.delete(b); continue; }
      const v = b.gun.pivot; v.updateWorldMatrix(true, false); s.a.copy(b.gun.emit).applyMatrix4(v.matrixWorld); _d.set(0, 0, -1).applyQuaternion(v.getWorldQuaternion(_q));
      // The box is sighted in with the gun, and the gun is on the man he is fighting: his hands are never quite still
      const T = b.foe || g.player; let hold = null;
      if (b.visible && T.alive && T.chest) {
        T.chest(_w); const far = _w.distanceTo(s.a), t = g.time + b.seed, w = (0.007 + 0.012 * (b.supp || 0)) * Math.min(far, 60); _w.x += Math.sin(t * 1.7) * w + Math.sin(t * 4.3) * w * 0.4; _w.y += Math.sin(t * 2.3 + 1) * w * 0.6; _w.z += Math.cos(t * 1.9 + 2) * w;
        _w.sub(s.a).normalize(); if (_w.dot(_d) > 0.955 || Math.abs(angleWrap(Math.atan2(-_w.x, -_w.z) - b.yaw)) < 0.3) { _d.copy(_w); hold = T; }
      }
      if (s.d.lengthSq()) s.d.lerp(_d, 1 - Math.exp(-14 * dt)).normalize(); else s.d.copy(_d);
      if ((s.t -= dt) <= 0) { s.t = dist < 45 ? 0.03 : 0.1; const h = P.raycast(s.a, s.d, REACH, seeThrough); s.len = h ? h.t : REACH; s.hit = !!h; }
      let len = s.len, dot = s.hit; if (hold) { hold.chest(_o).sub(s.a); const along = _o.dot(s.d), off = Math.sqrt(Math.max(0, _o.lengthSq() - along * along)); if (off < 0.3 && along < len) { len = along - 0.18; dot = true; } } // (on the man himself)
      s.end.copy(s.a).addScaledVector(s.d, Math.max(0.05, len)); s.dot = dot; s.dist = dist; C.push(s);
    }
    if (C.length > CAP) { C.sort((a, b) => a.dist - b.dist); C.length = CAP; }
    const [A, B] = this.at.map((a) => a.array); let n = 0;
    for (const s of C) { const fade = s.k * clamp((FAR * 1.05 - s.dist) / 40, 0, 1); for (let kind = 0; kind < 3; kind++) { if (kind === 2 && !s.dot) continue; const j = n++ * 4; A[j] = s.a.x; A[j + 1] = s.a.y; A[j + 2] = s.a.z; A[j + 3] = kind; B[j] = s.end.x; B[j + 1] = s.end.y; B[j + 2] = s.end.z; B[j + 3] = fade; } }
    for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0 && g.optic !== 'thermal'; this.u.uT.value += dt; this.u.uTube.value = g.optic === 'nvg' || g.nvg ? 1 : 0; this.day.value = g.tod && g.tod.night ? 0 : 1; this.px.value = 2 * Math.tan(g.camera.fov * 0.00873) / Math.max(480, g.renderer.domElement.clientHeight || 480);
  }
}