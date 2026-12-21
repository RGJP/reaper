// Draw-call savers: folds groups of small single-colour meshes into one mesh whose
// colours live in the vertices, so everything can share one cheap material.
import * as THREE from 'three';
import { weathered } from './surface.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const vertexMat = weathered(new THREE.MeshLambertMaterial({ vertexColors: true }));
// The light the rooms have of their own at night (tubes, bulbs, lamps): added on faces marked indoor (see
// World.markIndoor), none by day. Set by the hour (main.js).
export const roomLight = { value: new THREE.Color(0, 0, 0) };
// each base's power, on (1) or cut (0), by its slot (1..15); slot 0 is everywhere else, always on
export const powerOn = { value: new Array(16).fill(1) };
export function roomLit(mat) {
  if (mat.userData.roomLit) return mat; mat.userData.roomLit = true;
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (base) base(sh, r);
    sh.uniforms.uRoom = roomLight; sh.uniforms.uPower = powerOn;
    sh.vertexShader = 'attribute float indoor; flat varying float vIndoor;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vIndoor = indoor;');
    sh.fragmentShader = 'uniform vec3 uRoom; uniform float uPower[16]; flat varying float vIndoor;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  if (vIndoor > 0.5) reflectedLight.indirectDiffuse += diffuseColor.rgb * uRoom * uPower[int(vIndoor + 0.5) - 1];');
  };
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => key() + '|roomLit';
  mat.needsUpdate = true;
  return mat;
}
roomLit(vertexMat);

// Copy of a geometry with the material's colour written into its vertices.
export function painted(geo, mat, matrix = null, keepUv = false) {
  const n = geo.attributes.position.count, out = new THREE.BufferGeometry();
  out.setAttribute('position', geo.attributes.position.clone());
  out.setAttribute('normal', geo.attributes.normal.clone());
  if (keepUv) out.setAttribute('uv', geo.attributes.uv.clone());
  const c = mat.color.clone();
  if (mat.emissive) c.add(mat.emissive.clone().multiplyScalar(mat.emissiveIntensity * 0.5));
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = Math.min(1, c.r); col[i * 3 + 1] = Math.min(1, c.g); col[i * 3 + 2] = Math.min(1, c.b); }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // the scan it is made of (surface.js), plus one; 0 is plain paint
  const lay = mat.userData && mat.userData.lay != null ? mat.userData.lay + 1 : 0;
  out.setAttribute('lay', new THREE.BufferAttribute(new Float32Array(n).fill(lay), 1));
  if (geo.index) out.setIndex(geo.index.clone());
  else { const ix = []; for (let i = 0; i < n; i++) ix.push(i); out.setIndex(ix); }
  if (matrix) out.applyMatrix4(matrix);
  return out;
}

// One geometry for every mesh below `group`, in the group's own space.
export function bakeGeometry(group) {
  group.updateWorldMatrix(true, true);
  const inv = group.matrixWorld.clone().invert(), geos = [];
  group.traverse((o) => { if (o.isMesh) geos.push(painted(o.geometry, o.material, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); });
  const g = mergeGeometries(geos);
  g.computeBoundingSphere();
  return g;
}
