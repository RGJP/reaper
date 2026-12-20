// The sky: a dome that follows the camera, its colour blended from the hour's presets, with the sun's
// disc and glow, a layer of drifting cloud lit from the sun's side, stars at night and far ranges low on
// the horizon. The same dome, drawn into a cube map now and then, lights the world (environment()).
import * as THREE from 'three/webgpu';
import {
  uniform, vec2, vec3, float, mix, smoothstep, max, dot, pow, clamp, floor, fract, sin, step, atan, normalize, positionLocal, texture,
} from 'three/tsl';
import { noiseMap, noise } from './surface.js';

export class Sky {
  constructor() {
    const u = (this.u = {
      uTime: uniform(0), top: uniform(new THREE.Color('#3f6f9f')), mid: uniform(new THREE.Color('#93b1c8')), bottom: uniform(new THREE.Color('#dcefff')),
      sunDir: uniform(new THREE.Vector3(0.45, 0.75, 0.35).normalize()), uCover: uniform(0), uLight: uniform(1), uThermal: uniform(0),
      sunCol: uniform(new THREE.Color('#fff1d6')), glow: uniform(0.35),
    });
    const { top, mid, bottom, sunDir, uCover, uLight, uThermal, uTime } = u;
    const vP = normalize(positionLocal), h = vP.y;
    let c = mix(mid, top, smoothstep(0.0, 0.65, h));
    c = mix(bottom, c, smoothstep(-0.05, 0.16, h));
    const s = max(dot(vP, sunDir), 0.0);
    // clouds on a flat layer overhead, lit from the sun's side
    const q = vP.xz.div(max(h, 0.0).add(0.16)).mul(0.085).add(vec2(uTime.mul(0.0011), uTime.mul(0.0004)));
    const n = noise(q).r.mul(0.62).add(noise(q.mul(3.1)).r.mul(0.26)).add(noise(q.mul(9.0)).r.mul(0.12));
    const m = noise(q.add(sunDir.xz.mul(0.02))).r.mul(0.62).add(noise(q.mul(3.1).add(sunDir.xz.mul(0.04))).r.mul(0.26)).add(0.06);
    const cover = smoothstep(uCover.mul(-0.5).add(0.5), uCover.mul(-0.4).add(0.78), n).mul(smoothstep(uCover.mul(-0.03).add(0.015), uCover.mul(-0.12).add(0.22), h));
    const sunCol = mix(vec3(0.75, 0.8, 0.9), vec3(1.0, 0.9, 0.68), uLight);
    c = c.add(sunCol.mul(pow(s, 900.0).mul(3.0).mul(cover.oneMinus()).add(pow(s, 12.0).mul(0.18).add(pow(s, 3.0).mul(0.06)).mul(uLight))).mul(uCover.mul(-0.85).add(1)));
    let cl = mix(vec3(0.62, 0.68, 0.75), vec3(1.0, 0.98, 0.95), clamp(n.sub(m).mul(4.0).add(0.55).add(s.mul(0.2)), 0.0, 1.0));
    cl = mix(cl, vec3(0.3, 0.32, 0.34).add(n.sub(m).mul(0.6)), uCover.mul(0.85)); // a grey, heavy deck
    cl = cl.mul(uLight);
    // stars, where the night sky is clear
    const sq = floor(vP.mul(420.0)), star = step(0.9982, fract(sin(dot(sq, vec3(12.9898, 78.233, 37.719))).mul(43758.5453)));
    c = c.add(star.mul(uLight.oneMinus()).mul(smoothstep(0.04, 0.3, h)).mul(fract(sq.x.mul(0.37).add(sq.z.mul(0.11))).mul(0.5).add(0.5)).mul(0.9));
    c = mix(c, cl, cover.mul(uCover.mul(0.16).add(0.82)));
    // far ranges across the water, half lost in the haze (no mipmaps: the angle jumps once round)
    const az = atan(vP.z, vP.x).mul(0.1592), lod = (uvn) => texture(noiseMap, uvn).level(0).r;
    const ridge = lod(vec2(az.mul(2.0), 0.37)).mul(0.07).add(lod(vec2(az.mul(9.0), 0.71)).mul(0.022));
    const ridge2 = lod(vec2(az.mul(3.0).add(0.4), 0.13)).mul(0.05).add(lod(vec2(az.mul(14.0), 0.5)).mul(0.016));
    c = mix(c, mix(bottom, top, 0.22), smoothstep(-0.002, 0.002, h.sub(ridge)).oneMinus().mul(0.75));
    c = mix(c, mix(bottom, top, 0.36), smoothstep(-0.002, 0.002, h.sub(ridge2)).oneMinus().mul(0.75));
    c = mix(bottom, c, smoothstep(-0.02, 0.05, h));
    // the same glow round the sun as in the haze (atmos.js), so land and sky meet without a seam
    c = c.add(u.sunCol.mul(pow(s, 6.0).mul(u.glow)).mul(smoothstep(0.02, 0.3, h).oneMinus()));
    // open sky is the coldest thing a thermal sight sees
    c = mix(c, vec3(float(0.035).add(smoothstep(0.0, 0.4, h).oneMinus().mul(0.03))), uThermal);
    const mat = (this.mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
    mat.colorNode = c;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), mat);
    this.mesh.renderOrder = 50; // after everything solid, so only the visible sky gets shaded
    this.mesh.frustumCulled = false;
  }

  // Light for the world: the dome over a ground of the given colour, drawn into a prefiltered cube map
  // that every physically based material reads for its ambient light and its reflections. Redrawn only
  // when the hour or the weather changes (see Game.applyTod), never per frame.
  environment(renderer, ground, size = 128) {
    if (!this.envScene) {
      this.envScene = new THREE.Scene();
      this.envScene.add(new THREE.Mesh(this.mesh.geometry, this.mat));
      this.groundCol = uniform(new THREE.Color());
      const gm = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
      gm.colorNode = this.groundCol;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1300, 24), gm); disc.rotation.x = -Math.PI / 2; disc.position.y = -40;
      this.envScene.add(disc);
      this.pmrem = new THREE.PMREMGenerator(renderer);
    }
    this.groundCol.value.copy(ground);
    const old = this.envRT;
    this.envRT = this.pmrem.fromScene(this.envScene, 0.02, 1, 3000, { size });
    if (old) old.dispose();
    return this.envRT.texture;
  }
}
