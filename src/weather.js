// What drifts in the air round the camera: snow up north, falling leaves in the autumn woods,
// fine dust over the desert and seeds over the meadows. One draw call; every flake has its fixed
// place in a box that wraps round the camera, so nothing is ever spawned or moved on the CPU.
import * as THREE from 'three';

const N = 6500, SPAN = 30, TALL = 14, ROOMS = 8;
// the nearest buildings round the camera, shared by snow and rain: x0,z0,x1,z1 and floor, roof
const roomA = Array.from({ length: ROOMS }, () => new THREE.Vector4(0, 0, 0, 0)), roomB = Array.from({ length: ROOMS }, () => new THREE.Vector2(0, 0));

export class Weather {
  constructor(scene) {
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.u = {
      uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uAmt: { value: new THREE.Vector4() }, uScale: { value: 400 },
      uFog: { value: new THREE.Color() }, uFogFar: { value: 400 }, uLight: { value: 1 }, uRoomA: { value: roomA }, uRoomB: { value: roomB },
    };
    this.mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 seed; uniform float uTime, uScale, uLight; uniform vec3 uEye; uniform vec4 uAmt; uniform vec4 uRoomA[8]; uniform vec2 uRoomB[8]; varying vec4 vC; varying float vRot;
        void main() {
          // x: snow, y: leaves, z: dust, w: seeds; each flake is one of them
          // which kind it is follows the local mix; how many are out follows how much of it there is
          float sum = max(1e-3, uAmt.x + uAmt.y + uAmt.z + uAmt.w), k = seed.w * sum;
          float c1 = uAmt.x, c2 = c1 + uAmt.y, c3 = c2 + uAmt.z;
          vec4 kind = vec4(step(k, c1), step(c1, k) * step(k, c2), step(c2, k) * step(k, c3), step(c3, k));
          float amt = step(fract(seed.x * 13.7 + seed.y * 7.1), sum);
          float fall = dot(kind, vec4(1.1, 0.9, 0.05, 0.12)) * (0.7 + 0.6 * seed.z), drift = dot(kind, vec4(0.35, 0.8, 1.4, 0.6));
          float t = uTime + seed.z * 50.0;
          vec3 p = vec3(seed.x * ${SPAN.toFixed(1)} + t * drift * 0.6 + sin(t * 0.9 + seed.y * 9.0) * drift,
                        seed.y * ${TALL.toFixed(1)} - t * fall,
                        seed.z * ${SPAN.toFixed(1)} + sin(t * 0.7 + seed.x * 7.0) * drift * 0.8);
          vec3 box = vec3(${SPAN.toFixed(1)}, ${TALL.toFixed(1)}, ${SPAN.toFixed(1)});
          p = uEye + mod(p - uEye + box * 0.5, box) - box * 0.5;
          // nothing falls indoors: a flake inside any of the nearest buildings is not drawn
          float outside = 1.0;
          for (int i = 0; i < 8; i++) { vec4 r = uRoomA[i]; vec2 h = uRoomB[i];
            if (p.x > r.x && p.x < r.z && p.z > r.y && p.z < r.w && p.y > h.x && p.y < h.y) outside = 0.0; }
          amt *= outside;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z, near = smoothstep(0.4, 1.5, d), edge = 1.0 - smoothstep(${(SPAN * 0.32).toFixed(1)}, ${(SPAN * 0.5).toFixed(1)}, length(p.xz - uEye.xz));
          float size = dot(kind, vec4(0.042, 0.12, 0.03, 0.04)) * (0.7 + 0.6 * seed.x);
          float px = size * uScale / d; if (kind.x > 0.5) px = min(px, uScale * 0.011); // snow is fine: even a flake at the lens is only a speck
          gl_PointSize = amt * near * edge > 0.01 ? max(1.8, px) : 0.0;
          gl_Position = projectionMatrix * mv;
          vec3 c = kind.x * vec3(0.95, 0.97, 1.0) + kind.y * mix(vec3(0.75, 0.33, 0.1), vec3(0.85, 0.62, 0.2), seed.x) + kind.z * vec3(0.8, 0.68, 0.5) + kind.w * vec3(0.95, 0.93, 0.85);
          vC = vec4(c * uLight, amt * near * edge * dot(kind, vec4(0.9 * clamp(px / 1.8, 0.6, 1.0), 1.0, 0.35, 0.6)));
          vRot = t * (1.0 + seed.y * 3.0) * kind.y;
        }`,
      fragmentShader: `varying vec4 vC; varying float vRot; uniform vec3 uFog;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float s = sin(vRot), c = cos(vRot); q = mat2(c, s, -s, c) * q;
          q.y *= 1.0 + 1.2 * step(0.01, abs(vRot)); // leaves are flat and flutter
          float a = (1.0 - smoothstep(0.55, 1.0, length(q))) * vC.a;
          if (a < 0.02) discard;
          gl_FragColor = vec4(vC.rgb, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 62;
    scene.add(this.mesh);
    this.amt = new THREE.Vector4();
  }

  // the nearest buildings, for keeping the snow and rain out of them
  rooms(eye, houses) {
    const near = [];
    for (const h of houses) {
      if (h.top === undefined) continue;
      const dx = Math.max(h.minX - eye.x, 0, eye.x - h.maxX), dz = Math.max(h.minZ - eye.z, 0, eye.z - h.maxZ), d = dx * dx + dz * dz;
      if (d > 26 * 26) continue;
      if (near.length < ROOMS) near.push([d, h]); else { let m = 0; for (let i = 1; i < ROOMS; i++) if (near[i][0] > near[m][0]) m = i; if (d < near[m][0]) near[m] = [d, h]; }
    }
    for (let i = 0; i < ROOMS; i++) {
      const h = near[i] && near[i][1];
      if (h) { roomA[i].set(h.minX, h.minZ, h.maxX, h.maxZ); roomB[i].set(h.y0, h.top); } else { roomA[i].set(0, 0, 0, 0); roomB[i].set(0, 0); }
    }
  }

  setLight(k) { this.night = k < 0.45; this.u.uLight.value = k; this.light = k; if (this.rain) this.rain.u.uLight.value = k; }
  // w: the biome weights where the camera is [forest, snow, desert, swamp, autumn]
  update(dt, eye, w, height, rain = 0, houses = null) {
    if (houses) this.rooms(eye, houses);
    // fireflies: on warm nights in the woods and over the swamp, never in snow, desert or rain
    const fk = (this.night ? 1 : 0) * Math.max(0, w[0] * 0.7 + w[3] + w[4] * 0.5 - w[1] - w[2]) * (1 - Math.min(1, rain * 3));
    if (fk > 0.02 && !this.flies) this.flies = new Fireflies(this.mesh.parent);
    if (this.flies) this.flies.update(dt, eye, fk);
    if (rain > 0 && !this.rain) { this.rain = new Rain(this.mesh.parent); this.rain.u.uLight.value = this.light ?? 1; }
    if (this.rain) this.rain.update(dt, eye, rain * (1 - w[1]) * (1 - w[2] * 0.85));
    w = rain > 0 ? [w[0], Math.min(1, w[1] * (1 + rain * 1.5)), w[2], w[3], w[4]] : w; // up in the snow, the same front brings a blizzard
    this.u.uTime.value += dt;
    this.u.uEye.value.copy(eye);
    this.u.uScale.value = height * 0.6; if (this.flies) this.flies.u.uScale.value = height * 0.6;
    const k = 1 - Math.exp(-dt * 0.8);
    this.amt.x += (w[1] * 0.9 - this.amt.x) * k;
    this.amt.y += (w[4] * 0.048 - this.amt.y) * k;
    this.amt.z += (w[2] * 0.24 - this.amt.z) * k;
    this.amt.w += ((w[0] + w[3]) * 0.04 - this.amt.w) * k;
    this.u.uAmt.value.copy(this.amt);
    this.mesh.visible = this.amt.x + this.amt.y + this.amt.z + this.amt.w > 0.02;
  }
}

// Rain: streaks falling past the camera, slanted by the wind, in a box that wraps round it like the flakes.
const RN = 4200, RS = 24, RT = 14;
class Rain {
  constructor(scene) {
    const seed = new Float32Array(RN * 2 * 4), pos = new Float32Array(RN * 2 * 3);
    for (let i = 0; i < RN; i++) { const a = Math.random(), b = Math.random(), c = Math.random(), d = Math.random(); for (let e = 0; e < 2; e++) seed.set([a, b, c, e], (i * 2 + e) * 4); void d; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.u = { uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uLight: { value: 1 }, uRoomA: { value: roomA }, uRoomB: { value: roomB } };
    this.mesh = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 seed; uniform float uTime, uAmt; uniform vec3 uEye; uniform vec4 uRoomA[8]; uniform vec2 uRoomB[8]; varying float vA;
        void main() {
          float t = uTime + seed.z * 20.0, fall = 13.0 + seed.x * 4.0;
          vec3 vel = vec3(2.2, -fall, 0.9);
          vec3 p = vec3(seed.x * ${RS.toFixed(1)}, seed.y * ${RT.toFixed(1)}, seed.z * ${RS.toFixed(1)}) + vel * t;
          vec3 box = vec3(${RS.toFixed(1)}, ${RT.toFixed(1)}, ${RS.toFixed(1)});
          p = uEye + mod(p - uEye + box * 0.5, box) - box * 0.5;
          p -= vel * 0.03 * seed.w; // the streak a drop draws in the eye
          // nothing falls indoors: a flake inside any of the nearest buildings is not drawn
          float outside = 1.0;
          for (int i = 0; i < 8; i++) { vec4 r = uRoomA[i]; vec2 h = uRoomB[i];
            if (p.x > r.x && p.x < r.z && p.z > r.y && p.z < r.w && p.y > h.x && p.y < h.y) outside = 0.0; }
          float on = step(fract(seed.x * 17.3 + seed.y * 5.1), uAmt) * outside;
          float edge = 1.0 - smoothstep(${(RS * 0.3).toFixed(1)}, ${(RS * 0.5).toFixed(1)}, length(p.xz - uEye.xz));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vA = on * edge * smoothstep(0.5, 2.0, -mv.z) * 0.3;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; uniform float uLight; void main() { if (vA < 0.01) discard; gl_FragColor = vec4(vec3(0.78, 0.82, 0.86) * max(uLight, 0.25), vA); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 62; scene.add(this.mesh);
    this.k = 0;
  }
  update(dt, eye, amt) {
    this.k += (amt - this.k) * (1 - Math.exp(-dt * 0.8));
    this.u.uTime.value += dt; this.u.uEye.value.copy(eye); this.u.uAmt.value = this.k;
    this.mesh.visible = this.k > 0.02;
  }
}

// Fireflies: soft yellow-green points drifting a metre or two over the ground round the camera, each one
// glowing for a moment and going dark again. Additive, so they read as light; one draw call.
const FN = 260, FS = 36;
class Fireflies {
  constructor(scene) {
    const seed = new Float32Array(FN * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FN * 3), 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.u = { uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uScale: { value: 400 }, uRoomA: { value: roomA }, uRoomB: { value: roomB } };
    this.mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 seed; uniform float uTime, uAmt, uScale; uniform vec3 uEye; uniform vec4 uRoomA[8]; uniform vec2 uRoomB[8]; varying float vA;
        void main() {
          float t = uTime * (0.25 + 0.2 * seed.w) + seed.z * 40.0;
          vec3 p = vec3(seed.x * ${FS.toFixed(1)} + sin(t) * 1.6 + sin(t * 2.3) * 0.4, 0.0, seed.y * ${FS.toFixed(1)} + cos(t * 0.8) * 1.6);
          vec2 box = vec2(${FS.toFixed(1)});
          p.xz = uEye.xz + mod(p.xz - uEye.xz + box * 0.5, box) - box * 0.5;
          p.y = uEye.y - 1.4 + 0.5 + seed.w * 1.6 + sin(t * 1.7) * 0.25; // about the height of the undergrowth
          float outside = 1.0;
          for (int i = 0; i < 8; i++) { vec4 r = uRoomA[i]; vec2 h = uRoomB[i]; if (p.x > r.x && p.x < r.z && p.z > r.y && p.z < r.w && p.y > h.x && p.y < h.y) outside = 0.0; }
          float blink = smoothstep(0.3, 1.0, sin(uTime * (0.9 + seed.x) + seed.y * 30.0)); // lit for a moment, then dark
          float on = step(seed.z, uAmt) * outside, edge = 1.0 - smoothstep(${(FS * 0.3).toFixed(1)}, ${(FS * 0.5).toFixed(1)}, length(p.xz - uEye.xz));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vA = blink * on * edge * smoothstep(0.5, 2.0, -mv.z);
          gl_PointSize = vA > 0.01 ? max(2.5, 0.17 * uScale / -mv.z) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord * 2.0 - 1.0); float a = (1.0 - smoothstep(0.0, 1.0, d)); a = a * a * vA; if (a < 0.01) discard; gl_FragColor = vec4(vec3(1.2, 1.45, 0.6) * a, a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 63; scene.add(this.mesh);
    this.k = 0;
  }
  update(dt, eye, amt) {
    this.k += (amt - this.k) * (1 - Math.exp(-dt * 0.5));
    this.u.uTime.value += dt; this.u.uEye.value.copy(eye); this.u.uAmt.value = Math.min(1, this.k);
    this.mesh.visible = this.k > 0.02;
  }
}
