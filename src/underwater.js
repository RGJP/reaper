// What a diver sees: the haze of the water, the surface from below (the sky through a round window overhead, a dark mirror
// beyond it), specks drifting by, the bubbles he lets go, and the bed of the open sea further out than it shows from above.
// All of it is out of the picture, and costs nothing, until he goes under.
import * as THREE from 'three';
import { HALF } from './world.js';
import { Reef } from './reef.js';
import { noiseMap } from './surface.js';
import { clamp, damp, lerp } from './util.js';

const BUBBLES = 96, SPECKS = 140, BOX = 14;
const _c = new THREE.Color(), _h = new THREE.Vector3();
const WATERS = { sea: ['#2f7391', '#17465f', 88], lake: ['#34707a', '#174049', 58], murky: ['#4b5438', '#2a3322', 25] }; // near the surface, deep down, how far one sees

export class Underwater {
  constructor(scene, world) {
    this.world = world; this.on = false; this.time = 0; this.i = 0; this.own = { t: 0, out: false, puff: 0, gap: 0 }; this.his = { t: 0, out: false, puff: 0, gap: 0 };
    const S = world.skyUniforms, show = (o, order) => { o.frustumCulled = false; o.visible = false; o.renderOrder = order; scene.add(o); return o; };
    this.u = { uNoise: { value: noiseMap }, uTime: { value: 0 }, uTop: S.top, uMid: S.mid, uSun: S.sunDir, uLight: S.uLight, uCover: S.uCover, uAir: { value: new THREE.Color() }, uWater: { value: new THREE.Color() }, uTint: { value: new THREE.Color() }, uNear: { value: 0 }, uFar: { value: 40 }, uPx: { value: 400 } };
    const top = new THREE.BoxGeometry(2400, 160, 2400); top.translate(0, -80, 0); // (seen from within: the sides are only haze, so that no sky shows between the surface and the bottom far out)
    this.top = show(new THREE.Mesh(top, new THREE.ShaderMaterial({
      uniforms: this.u, fog: false, side: THREE.BackSide,
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uLight, uCover, uNear, uFar; uniform vec3 uTop, uMid, uSun, uAir, uWater, uTint; varying vec3 vW;
        void main() {
          vec3 V = vW - cameraPosition; float d = length(V); V /= d; vec2 p = vW.xz;
          vec2 n = vec2(0.36, 0.17) * cos(dot(p, vec2(0.36, 0.17)) - uTime * 1.5) * 0.2 + vec2(-0.21, 0.52) * cos(dot(p, vec2(-0.21, 0.52)) - uTime * 1.9) * 0.14;
          vec2 a = mat2(0.8, 0.6, -0.6, 0.8) * p, b = mat2(0.38, -0.92, 0.92, 0.38) * p; // (small waves crossing at odd angles)
          n += vec2(cos(a.x * 1.9 + sin(b.y * 0.9) - uTime * 2.1), cos(b.x * 2.3 + sin(a.y * 1.1) + uTime * 2.4)) * 0.05 + vec2(cos(b.y * 4.7 + sin(a.x * 2.1) * 1.4 - uTime * 3.1), cos(a.y * 5.3 + sin(b.x * 1.7) * 1.4 - uTime * 3.6)) * 0.025 * (1.0 - smoothstep(6.0, 22.0, d));
          n += vec2(texture2D(uNoise, a * 0.016 + uTime * 0.006).r - 0.5, texture2D(uNoise, b * 0.016 - uTime * 0.006).r - 0.5) * 0.3;
          vec3 N = normalize(vec3(n.x, -1.0, n.y));
          // light coming down is bent: all of the sky is in a window 97 degrees across, and past its rim the surface is a mirror
          float c = max(dot(-V, N), 0.0), k = 1.0 - 1.77 * (1.0 - c * c); vec3 R = normalize(1.33 * V + (1.33 * c - sqrt(max(k, 0.0))) * N);
          vec3 sky = mix(mix(uAir, uMid, smoothstep(0.0, 0.3, R.y)), uTop, smoothstep(0.3, 1.0, R.y)); sky = mix(sky, uAir, uCover * 0.6);
          float s = max(dot(R, uSun), 0.0); sky += vec3(1.0, 0.95, 0.8) * (pow(s, 160.0) * 2.5 + pow(s, 12.0) * 0.35) * uLight * (1.0 - uCover * 0.85);
          vec3 col = mix(uWater * (0.7 + 0.5 * texture2D(uNoise, p * 0.09 + n).r), sky * uTint, smoothstep(0.0, 0.3, k) * 0.92);
          // the haze itself is lit from above: brighter overhead and round the sun, with faint shafts fanning out from it
          vec3 S = normalize(vec3(uSun.x, 1.33 * sqrt(max(1.0 - dot(uSun.xz, uSun.xz) / 1.77, 0.1)), uSun.z)); float g = max(dot(V, S), 0.0); vec2 q = V.xz / max(V.y, 0.02) - S.xz / S.y;
          float ray = texture2D(uNoise, normalize(q + 1e-4) * 0.21 + uTime * 0.004).r, up = smoothstep(0.0, 0.9, V.y), clear = uLight * (1.0 - uCover * 0.85);
          vec3 haze = uWater * (1.0 + up * 0.9 + clear * g * g * g * up * (0.6 + 2.2 * smoothstep(0.42, 0.72, ray) * smoothstep(0.03, 0.4, length(q))));
          gl_FragColor = vec4(mix(col, haze, smoothstep(uNear - 4.0, uFar, d)), 1.0);
          #include <colorspace_fragment>
        }`,
    })), 10); // (solid, and drawn early: nothing above the water is shaded behind it)
    const dots = (n, attr, vert, frag, order) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', attr); g.setDrawRange(0, n);
      return show(new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, fog: false, vertexShader: vert, fragmentShader: frag + '\n#include <colorspace_fragment>\n}' })), order);
    };
    const seeds = new Float32Array(SPECKS * 3).map(() => Math.random());
    this.specks = dots(SPECKS, new THREE.BufferAttribute(seeds, 3), `uniform float uTime, uPx; varying float vA;
      void main() {
        vec3 p = position * ${BOX}.0 + vec3(sin(uTime * 0.2 + position.y * 40.0), -uTime * 0.03, cos(uTime * 0.17 + position.x * 40.0)) * vec3(0.3, 1.0, 0.3);
        p = mod(p - cameraPosition, ${BOX}.0) - ${BOX / 2}.0; vec4 v = viewMatrix * vec4(p + cameraPosition, 1.0); float d = length(p);
        vA = smoothstep(${BOX / 2}.0, 3.0, d) * smoothstep(0.5, 1.4, d); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * 0.012 / max(-v.z, 0.1), 1.0, 5.0);
      }`, 'uniform vec3 uWater; varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uWater * 2.2 + 0.04, vA * 0.45 * (1.0 - smoothstep(0.4, 1.0, r)));', 61);
    this.bub = Array.from({ length: BUBBLES }, () => ({ x: 0, y: -999, z: 0, v: 0, t: 0, w: 0 }));
    this.place = new THREE.BufferAttribute(new Float32Array(BUBBLES * 3), 3); this.place.setUsage(THREE.DynamicDrawUsage);
    this.bubbles = dots(BUBBLES, this.place, `uniform float uPx, uFar; varying float vA;
      void main() { vec4 v = viewMatrix * vec4(position, 1.0); vA = 1.0 - smoothstep(0.0, uFar * 0.7, -v.z); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * 0.02 / max(-v.z, 0.1), 1.5, 14.0); }`,
    'uniform vec3 uWater; varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q); if (r > 1.0) discard; float rim = smoothstep(0.45, 0.95, r) * (1.0 - smoothstep(0.93, 1.0, r)), hi = 1.0 - smoothstep(0.0, 0.35, length(q - vec2(-0.35, -0.4))); gl_FragColor = vec4(uWater * 1.5 + 0.35 * uWater.g + hi * 0.4, (0.12 + rim * 0.65 + hi * 0.6) * vA);', 62);
    this.reef = new Reef(scene, world, this.u);
    this.floor = world.buildSeaFloor(); // (the open sea's, out past what is ever seen from the surface)
  }

  show(on, g) {
    if (on === this.on) return; this.on = on; for (const m of [...this.world.sea, this.world.sky]) m.visible = !on; /* (the surface from below is this one's) */ if (!on && g.airSun) { g.sun.color.copy(g.airSun); g.hemi.color.copy(g.airSky); g.hemi.groundColor.copy(g.airGround); }
    for (const o of [this.top, this.specks, this.bubbles, this.floor]) o.visible = on; for (const m of this.world.strips) m.layers.mask = on ? 0 : 1; /* (the patch takes their place) */ this.reef.show(on);
    if (on) { for (const [L, t] of [[this.own, 0.45], [this.his, 2.1]]) { L.t = t; L.out = false; L.puff = 0; } } else for (const b of this.bub) b.y = -999;
  }
  // let go of some air at a place
  breathe(p, n, wide = 0.16) {
    for (let i = 0; i < n; i++) {
      const b = this.bub[this.i++ % BUBBLES], R = () => (Math.random() - 0.5) * wide;
      b.x = p.x + R(); b.y = p.y + R() + 0.05; b.z = p.z + R(); b.v = 0.35 + Math.random() * 0.55; b.t = Math.random() * 6; b.w = 0.12 + Math.random() * 0.25;
    }
  }
  // One man's breathing: what is heard and the bubbles out of his regulator go together.
  lung(L, dt, man, pos, g) {
    if ((L.t -= dt) <= 0) { const len = g.audio.dive(L.out, pos, 0.95); if (L.out) { L.puff = len * 0.8; L.gap = 0; } L.t = len + (L.out ? 1.1 + Math.random() * 0.7 : 0.2); L.out = !L.out; }
    if (L.puff > 0) { L.puff -= dt; if ((L.gap -= dt) <= 0) { L.gap = 0.2 + Math.random() * 0.12; man.model.head.localToWorld(_h.set(0, 0.11, -0.16)); this.breathe(_h, 1 + (Math.random() * 2.4 | 0)); } }
  }
  // Every frame, after the haze of the air has been worked out: under water it is another one.
  update(dt, g) {
    const pl = g.player, under = !!(pl && pl.alive && pl.under), fog = g.scene.fog; this.show(under, g);
    if (this.heard !== under) { this.heard = under; g.audio.submerge(under); } // (what he hears goes with what he sees, however he got in or out: up through the surface, killed, or set down somewhere else)
    this.world.uDive.value.x = under ? 1 : 0;
    if (pl && pl.alive && pl.swimming && pl.deep > 1.4) this.reef.update(pl.pos);
    if (!under) return;
    const W = this.world, cam = g.camera.position, level = pl.level, u = this.u, L = W.seaAt(pl.pos.x, pl.pos.z) ? null : W.lakeAt(pl.pos.x, pl.pos.z), K = WATERS[!L ? 'sea' : L.murky ? 'murky' : 'lake'];
    this.time += dt; u.uTime.value = this.time; u.uAir.value.copy(fog.color); u.uPx.value = g.renderer.domElement.height;
    // in the lamps' light of the berth one sees further; in the tunnel there is no daylight at all
    const B = W.berth, at = B ? B.inside : '', cave = W.lab && W.lab.zone(cam) ? 1 : 0; this.cave = damp(this.cave || 0, cave, 2, dt); this.lit = damp(this.lit || 0, at === 'berth' ? 1 : at ? 0.45 : 0, 1.2, dt); this.shut = damp(this.shut || 0, at === 'tunnel' || cave ? 1 : 0, 1.5, dt); // (cave: in the station under the sea bed, which has no daylight either)
    const deep = clamp((level - cam.y) / 14, 0, 1), light = lerp(0.34, 1, clamp(W.skyUniforms.uLight.value, 0, 1));
    fog.color.set(K[0]).lerp(_c.set(K[1]), Math.sqrt(deep)).multiplyScalar(light * (1 - 0.55 * this.shut) * (1 - 0.2 * clamp((level - cam.y - 14) / 45, 0, 1))); fog.near = 4; fog.far = lerp(K[2] * (1 - 0.12 * deep), 125, this.lit);
    u.uWater.value.copy(fog.color); u.uNear.value = fog.near + 4; u.uFar.value = fog.far;
    // water takes the red out of the light first, then the green: everything lit down here goes blue and dim with depth
    const T = u.uTint.value.setRGB(lerp(0.5, 0.24, deep), lerp(0.72, 0.5, deep), lerp(0.95, 0.8, deep)).multiplyScalar((1 - 0.5 * this.shut) * (1 - 0.7 * this.cave));
    if (g.airSun) { g.sun.color.copy(g.airSun).multiply(T); g.hemi.color.copy(g.airSky).multiply(T); g.hemi.groundColor.copy(g.airGround).multiply(T); }
    W.uDive.value.set(1, level, 0.75 * light * (1 - 0.8 * (g.wx ? g.wx.cover || 0 : 0)), this.time);
    this.top.position.set(cam.x, level, cam.z); this.floor.follow(cam.x, cam.z);
    const mate = g.mate, two = mate && mate.on && mate.under; this.men = this.men || []; this.men.length = 0; this.men.push(pl.pos); if (two) this.men.push(mate.pos);
    this.reef.lurkers.update(dt, pl.pos, level, !L, this.men, g);
    // from the tank, as a diver does: a breath in, a breath out in a stream of bubbles, a rest; a dozen a minute, slow and even however fast he swims
    this.lung(this.own, dt, pl, null, g);
    if (two) this.lung(this.his, dt, mate, mate.pos, g);
    const A = this.place.array; for (let i = 0; i < BUBBLES; i++) {
      const b = this.bub[i]; if (b.y > -900) { b.t += dt * 5; b.y += b.v * dt; b.x += Math.sin(b.t) * b.w * dt; b.z += Math.cos(b.t * 0.8) * b.w * dt; if (b.y > level - 0.03) b.y = -999; }
      A[i * 3] = b.x; A[i * 3 + 1] = b.y; A[i * 3 + 2] = b.z;
    }
    this.place.needsUpdate = true;
  }
}
