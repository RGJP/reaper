// The ground's material: the island's painted colours (vertex colours, see terrainColor in world.js)
// broken up with soil and grass up close, broad patches far off and bedding in the rock of steep
// slopes, with a fine relief near the camera. Physically based, so it takes the sky's light.
import * as THREE from 'three/webgpu';
import { vec2, vec3, float, select, smoothstep, dot, abs, mix, clamp, vertexColor, positionGeometry, normalGeometry, positionView, bumpMap } from 'three/tsl';
import { noise } from './surface.js';
import { canopyCover, canopyShade } from './canopy.js';

export function terrainMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  const op = positionGeometry, nf = normalGeometry;
  const vFlat = nf.y, vSide = abs(nf.x).sub(abs(nf.z));
  // slopes are textured from the side as well as from above, so neither stretches
  const side = float(1).sub(smoothstep(0.6, 0.85, vFlat));
  const sq = vec2(select(vSide.greaterThan(0), op.z, op.x), op.y);
  const near = mix(noise(op.xz.mul(0.37)).rgb, noise(sq.mul(0.37)).rgb, side);
  const mid = mix(noise(op.zx.mul(0.061).add(0.3)).rgb, noise(sq.yx.mul(0.061).add(0.3)).rgb, side);
  const broad = noise(op.xz.mul(0.0113)).r, steep = float(1).sub(smoothstep(0.5, 0.7, vFlat));
  const bed = noise(vec2(op.x.add(op.z).mul(0.05), op.y.mul(0.22))).r.mul(0.6).add(noise(vec2(op.x.sub(op.z).mul(0.3), op.y.mul(0.12))).b.mul(0.4));
  const soil = near.g.mul(0.45).add(near.r.mul(0.25)).add(mid.r.mul(0.3));
  const base = vertexColor().rgb;
  const snowy = smoothstep(0.5, 0.75, dot(base, vec3(1 / 3))); // snow lies smooth over the rock
  const shade = mix(soil, bed, steep.mul(snowy.oneMinus()));
  let c = base.mul(shade.mul(0.62).add(0.6).add(broad.sub(0.5).mul(0.35)));
  c = mix(c, c.mul(vec3(1.22, 1.02, 0.78)), smoothstep(0.45, 0.75, broad.mul(0.6).add(mid.r.mul(0.4))).mul(steep.oneMinus()).mul(0.6));
  // under the trees: less of the sky's light, and far off (past the shadow map) the crowns' shade
  m.colorNode = c.mul(float(1).sub(canopyShade().mul(0.42)));
  m.aoNode = float(1).sub(canopyCover().mul(0.45));
  m.roughnessNode = clamp(float(0.96).sub(snowy.mul(0.3)).sub(near.b.mul(0.08)), 0.4, 1);
  const fade = smoothstep(8, 40, positionView.z.negate()).oneMinus();
  m.normalNode = bumpMap(noise(op.xz.mul(0.37)).g, fade.mul(side.oneMinus()).mul(0.02));
  return m;
}
