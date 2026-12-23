// Draw-call savers: folds groups of small single-colour meshes into one mesh whose
// colours live in the vertices, so everything can share one cheap material.
import * as THREE from 'three';
import { weathered } from './surface.js';
import { ROOM_FRAG, ROOM_FRAG_MAIN, ROOM_VERT, ROOM_VERT_MAIN, roomU } from './rooms.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const vertexMat = weathered(new THREE.MeshLambertMaterial({ vertexColors: true }));
// the same for thin things fixed to a wall: drawn a hair nearer than they are, so that far off, where depth is too
// coarse to tell a few millimetres apart, they do not flicker through it
export const fineMat = weathered(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 }));
// Gives a material the light of the room it is in (rooms.js): faces marked indoors (World.markIndoor), and things that
// move about, by where they are.
export function roomLit(mat) {
  if (mat.userData.roomLit) return mat; mat.userData.roomLit = true;
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (base) base(sh, r);
    Object.assign(sh.uniforms, roomU);
    sh.vertexShader = ROOM_VERT + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + ROOM_VERT_MAIN);
    sh.fragmentShader = ROOM_FRAG + sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + ROOM_FRAG_MAIN);
  };
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => key() + '|roomLit';
  mat.needsUpdate = true;
  return mat;
}
roomLit(vertexMat); roomLit(fineMat);

// Copy of a geometry with the material's colour written into its vertices.
export function painted(geo, mat, matrix = null, keepUv = false, mine = false) { // mine: the geometry was made for this, and nobody else has it
  const n = geo.attributes.position.count, out = new THREE.BufferGeometry(), copy = (a) => (mine ? a : a.clone());
  out.setAttribute('position', copy(geo.attributes.position));
  out.setAttribute('normal', copy(geo.attributes.normal));
  if (keepUv) out.setAttribute('uv', copy(geo.attributes.uv));
  const c = mat.color.clone();
  if (mat.emissive) c.add(mat.emissive.clone().multiplyScalar(mat.emissiveIntensity * 0.5));
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = Math.min(1, c.r); col[i * 3 + 1] = Math.min(1, c.g); col[i * 3 + 2] = Math.min(1, c.b); }
  const own = geo.attributes.tint; if (own) for (let i = 0; i < n * 3; i++) col[i] *= own.array[i]; // (rust, dirt: shades of its own at each vertex)
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // the scan it is made of (surface.js), plus one; 0 is plain paint
  const lay = mat.userData && mat.userData.lay != null ? mat.userData.lay + 1 : 0;
  out.setAttribute('lay', new THREE.BufferAttribute(new Float32Array(n).fill(lay), 1));
  if (geo.index) out.setIndex(copy(geo.index));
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
