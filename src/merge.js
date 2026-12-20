// Draw-call savers: folds groups of small single-colour meshes into one mesh whose
// colours live in the vertices, so everything can share one cheap material.
import * as THREE from 'three/webgpu';
import { weathered } from './surface.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// physically based: each vertex carries its paint, and how rough and how metallic it is (attribute `surf`)
export const vertexMat = weathered(new THREE.MeshStandardMaterial({ vertexColors: true }), { surf: true });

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
  const sf = new Float32Array(n * 2), rough = mat.roughness ?? (mat.shininess !== undefined ? Math.max(0.25, 1 - mat.shininess / 120) : 0.85), metal = mat.metalness ?? 0;
  for (let i = 0; i < n; i++) { sf[i * 2] = rough; sf[i * 2 + 1] = metal; }
  out.setAttribute('surf', new THREE.BufferAttribute(sf, 2));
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
