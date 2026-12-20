// What drifts in the air round the camera: snow up north, falling leaves in the autumn woods,
// fine dust over the desert and seeds over the meadows. One draw call; every flake has its fixed
// place in a box that wraps round the camera, so nothing is ever spawned or moved on the CPU.
import * as THREE from 'three/webgpu';
import {
  uniform, attribute, vec2, vec3, vec4, max, step, fract, dot, sin, cos, mod, smoothstep, length, mix, abs, uv, varying, cameraViewMatrix, cameraProjectionMatrix,
} from 'three/tsl';

const N = 2600, SPAN = 30, TALL = 14;

export class Weather {
  constructor(scene) {
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    // one small quad per flake, turned to face the camera (WebGPU draws points a single pixel wide)
    const q = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv);
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); geo.instanceCount = N;
    this.u = { uTime: uniform(0), uEye: uniform(new THREE.Vector3()), uAmt: uniform(new THREE.Vector4()), uLight: uniform(1) };
    const { uTime, uEye, uAmt, uLight } = this.u, sd = attribute('seed', 'vec4');
    // x: snow, y: leaves, z: dust, w: seeds; each flake is one of them. Which kind it is follows the
    // local mix; how many are out follows how much of it there is.
    const sum = max(1e-3, uAmt.x.add(uAmt.y).add(uAmt.z).add(uAmt.w)), k = sd.w.mul(sum);
    const c1 = uAmt.x, c2 = c1.add(uAmt.y), c3 = c2.add(uAmt.z);
    const kind = vec4(step(k, c1), step(c1, k).mul(step(k, c2)), step(c2, k).mul(step(k, c3)), step(c3, k));
    const amt = step(fract(sd.x.mul(13.7).add(sd.y.mul(7.1))), sum);
    const fall = dot(kind, vec4(1.1, 0.9, 0.05, 0.12)).mul(sd.z.mul(0.6).add(0.7)), drift = dot(kind, vec4(0.35, 0.8, 1.4, 0.6));
    const t = uTime.add(sd.z.mul(50.0));
    let p = vec3(sd.x.mul(SPAN).add(t.mul(drift).mul(0.6)).add(sin(t.mul(0.9).add(sd.y.mul(9.0))).mul(drift)),
      sd.y.mul(TALL).sub(t.mul(fall)),
      sd.z.mul(SPAN).add(sin(t.mul(0.7).add(sd.x.mul(7.0))).mul(drift).mul(0.8)));
    const box = vec3(SPAN, TALL, SPAN);
    p = uEye.add(mod(p.sub(uEye).add(box.mul(0.5)), box)).sub(box.mul(0.5));
    const mv = cameraViewMatrix.mul(vec4(p, 1));
    const d = mv.z.negate(), near = smoothstep(0.4, 1.5, d), edge = smoothstep(SPAN * 0.32, SPAN * 0.5, length(p.xz.sub(uEye.xz))).oneMinus();
    const size = dot(kind, vec4(0.11, 0.12, 0.03, 0.04)).mul(sd.x.mul(0.6).add(0.7)).mul(step(0.01, amt.mul(near).mul(edge)));
    const corner = attribute('position', 'vec3').xy.mul(max(size, d.mul(0.0035).mul(step(0.001, size)))); // never thinner than about a pixel
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    mat.vertexNode = cameraProjectionMatrix.mul(vec4(mv.xy.add(corner), mv.z, 1));
    const col = kind.x.mul(vec3(0.95, 0.97, 1.0)).add(kind.y.mul(mix(vec3(0.75, 0.33, 0.1), vec3(0.85, 0.62, 0.2), sd.x))).add(kind.z.mul(vec3(0.8, 0.68, 0.5))).add(kind.w.mul(vec3(0.95, 0.93, 0.85)));
    const vC = varying(vec4(col.mul(uLight), amt.mul(near).mul(edge).mul(dot(kind, vec4(0.9, 1.0, 0.35, 0.6)))));
    const vRot = varying(t.mul(sd.y.mul(3.0).add(1.0)).mul(kind.y));
    const pc = uv().mul(2).sub(1), sr = sin(vRot), cr = cos(vRot);
    const qx = pc.x.mul(cr).add(pc.y.mul(sr)), qy = pc.y.mul(cr).sub(pc.x.mul(sr)).mul(step(0.01, abs(vRot)).mul(1.2).add(1)); // leaves are flat and flutter
    mat.colorNode = vC.rgb;
    mat.opacityNode = smoothstep(0.55, 1.0, length(vec2(qx, qy))).oneMinus().mul(vC.a); mat.alphaTest = 0.02;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 62;
    scene.add(this.mesh);
    this.amt = new THREE.Vector4();
  }

  setLight(k) { this.u.uLight.value = k; this.light = k; if (this.rain) this.rain.u.uLight.value = k; }
  // w: the biome weights where the camera is [forest, snow, desert, swamp, autumn]
  update(dt, eye, w, rain = 0) {
    if (rain > 0 && !this.rain) { this.rain = new Rain(this.mesh.parent); this.rain.u.uLight.value = this.light ?? 1; }
    if (this.rain) this.rain.update(dt, eye, rain * (1 - w[1]) * (1 - w[2] * 0.85));
    w = rain > 0 ? [w[0], Math.min(1, w[1] * (1 + rain * 1.5)), w[2], w[3], w[4]] : w; // up in the snow, the same front brings a blizzard
    this.u.uTime.value += dt;
    this.u.uEye.value.copy(eye);
    const k = 1 - Math.exp(-dt * 0.8);
    this.amt.x += (w[1] * 0.9 - this.amt.x) * k;
    this.amt.y += (w[4] * 0.12 - this.amt.y) * k;
    this.amt.z += (w[2] * 0.6 - this.amt.z) * k;
    this.amt.w += ((w[0] + w[3]) * 0.1 - this.amt.w) * k;
    this.u.uAmt.value.copy(this.amt);
    this.mesh.visible = this.amt.x + this.amt.y + this.amt.z + this.amt.w > 0.02;
  }
}

// Rain: streaks falling past the camera, slanted by the wind, in a box that wraps round it like the flakes.
const RN = 4200, RS = 24, RT = 14;
class Rain {
  constructor(scene) {
    const seed = new Float32Array(RN * 2 * 4), pos = new Float32Array(RN * 2 * 3);
    for (let i = 0; i < RN; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); for (let e = 0; e < 2; e++) seed.set([a, b, c, e], (i * 2 + e) * 4); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.u = { uTime: uniform(0), uEye: uniform(new THREE.Vector3()), uAmt: uniform(0), uLight: uniform(1) };
    const { uTime, uEye, uAmt, uLight } = this.u, sd = attribute('seed', 'vec4');
    const t = uTime.add(sd.z.mul(20.0)), fallV = sd.x.mul(4.0).add(13.0);
    const vel = vec3(2.2, fallV.negate(), 0.9);
    let p = vec3(sd.x.mul(RS), sd.y.mul(RT), sd.z.mul(RS)).add(vel.mul(t));
    const box = vec3(RS, RT, RS);
    p = uEye.add(mod(p.sub(uEye).add(box.mul(0.5)), box)).sub(box.mul(0.5));
    p = p.sub(vel.mul(0.03).mul(sd.w)); // the streak a drop draws in the eye
    const on = step(fract(sd.x.mul(17.3).add(sd.y.mul(5.1))), uAmt);
    const edge = smoothstep(RS * 0.3, RS * 0.5, length(p.xz.sub(uEye.xz))).oneMinus();
    const mv = cameraViewMatrix.mul(vec4(p, 1));
    const mat = new THREE.LineBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    mat.vertexNode = cameraProjectionMatrix.mul(mv);
    const vA = varying(on.mul(edge).mul(smoothstep(0.5, 2.0, mv.z.negate())).mul(0.3));
    mat.colorNode = vec3(0.78, 0.82, 0.86).mul(max(uLight, 0.25));
    mat.opacityNode = vA; mat.alphaTest = 0.01;
    this.mesh = new THREE.LineSegments(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 62; scene.add(this.mesh);
    this.k = 0;
  }
  update(dt, eye, amt) {
    this.k += (amt - this.k) * (1 - Math.exp(-dt * 0.8));
    this.u.uTime.value += dt; this.u.uEye.value.copy(eye); this.u.uAmt.value = this.k;
    this.mesh.visible = this.k > 0.02;
  }
}
