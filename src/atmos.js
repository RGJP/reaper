// The air between the eye and the land: aerial perspective in place of a flat linear fog. The haze
// thickens with distance (exponentially, so nothing ends at a hard line), thins with height above the
// ground (ridges stand out from the valleys' murk) and glows with the sun's colour when looking towards
// it. The near, far and colour come from scene.fog each frame (per biome, hour and weather, see main.js),
// and the sky's horizon is matched to it.
import * as THREE from 'three/webgpu';
import { uniform, Fn, positionWorld, cameraPosition, length, max, exp, clamp, mix, normalize, dot, pow, vec3, vec4, float, output } from 'three/tsl';

export class Atmosphere {
  constructor() {
    const u = (this.u = {
      color: uniform(new THREE.Color('#cfe7fa')), near: uniform(90), far: uniform(420), ground: uniform(0),
      sunDir: uniform(new THREE.Vector3(0.45, 0.75, 0.35)), sunCol: uniform(new THREE.Color('#fff1d6')), glow: uniform(0.35),
    });
    this.node = Fn(() => {
      const v = positionWorld.sub(cameraPosition), d = length(v);
      // reaches about 98% by `far`, starting gently a little before `near`
      const start = u.near.mul(0.8), k = float(3.2).div(max(u.far.sub(start), 1));
      const thick = float(1).sub(exp(max(d.sub(start), 0).mul(k).negate()));
      // thinner higher up: by the mean height of the ray above the ground round the eye
      const h = positionWorld.y.add(cameraPosition.y).mul(0.5).sub(u.ground);
      const f = clamp(thick.mul(mix(float(0.7), float(1), exp(max(h, 0).mul(-0.01)))), 0, 1);
      // the sun's glow in the haze
      const s = max(dot(normalize(v), u.sunDir), 0);
      const col = u.color.add(u.sunCol.mul(pow(s, 6).mul(u.glow)));
      return vec4(mix(output.rgb, col, f), output.a);
    })();
  }
  // copy the frame's haze (scene.fog) and sun in
  sync(fog, sunDir, sunColor, glow, ground) {
    const u = this.u;
    u.color.value.copy(fog.color); u.near.value = fog.near; u.far.value = fog.far;
    u.sunDir.value.copy(sunDir); u.sunCol.value.copy(sunColor); u.glow.value = glow; u.ground.value = ground;
  }
}
