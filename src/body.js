// Sculpts the soldiers: one smooth-skinned mesh per kind of fighter, made of lofted limbs and
// chamfered kit. Vertices follow one or two bones, so elbows, knees and hips bend without gaps.
// Everything is modelled standing straight, arms at the sides, facing -Z, feet at y = 0.
import * as THREE from 'three';
import { boxGeo } from './quick.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ANY_GLSL, LAY, MADE_GLSL, SHEEN_GLSL, dress, madeOf, surfUniforms } from './surface.js';
import { roomLit } from './merge.js';
import { handInfo, hasPart, joined, putPart, sculpted, slim } from './sculpted.js';
import { follow, withLods } from './lod.js';
import { clamp, smoothstep } from './util.js';

// The skeleton: [name, parent, offset from the parent]. `an` is the ankle, `ha` the wrist.
export const BONES = [
  ['hips', null, [0, 0.98, 0]], ['torso', 'hips', [0, 0.12, 0]], ['head', 'torso', [0, 0.488, 0.0]],
  ['shL', 'torso', [-0.215, 0.445, 0.01]], ['elL', 'shL', [0, -0.33, 0]], ['haL', 'elL', [0, -0.28, 0]],
  ['shR', 'torso', [0.215, 0.445, 0.01]], ['elR', 'shR', [0, -0.33, 0]], ['haR', 'elR', [0, -0.28, 0]],
  ['hpL', 'hips', [-0.1, -0.06, 0]], ['knL', 'hpL', [0, -0.43, 0]], ['anL', 'knL', [0, -0.385, 0]],
  ['hpR', 'hips', [0.1, -0.06, 0]], ['knR', 'hpR', [0, -0.43, 0]], ['anR', 'knR', [0, -0.385, 0]],
  ['fiR', 'haR', [0, 0, 0]], // the right fist on its own, so it can open flat (the drone launch and catch), or make way for one that is closed on a gun
  ['fiL', 'haL', [0, 0, 0]],
  ['cuL', 'haL', [0, 0, 0]], ['cuR', 'haR', [0, 0, 0]], // the end of the forearm, with the glove's cuff: it bends with the hand (bendWrists; cuffTurn)
  ['apL', 'torso', [-0.215, 0.445, 0.01]], ['apR', 'torso', [0.215, 0.445, 0.01]], // the hollow under each arm, from the shoulder (scripts/blender/armpit.mjs; character.js pits)
];
export const UPPER = 0.33, LOWER = 0.28;
const INDEX = {}, AT = {};
BONES.forEach(([n, p, o], i) => { INDEX[n] = i; const q = p ? AT[p] : [0, 0, 0]; AT[n] = [q[0] + o[0], q[1] + o[1], q[2] + o[2]]; });

// What his cuffs are turned by to lie along a hand that points `d`, its palm facing `n` (i: 0 left, 1 right); and along his own fists
export function cuffTurn(i, d, n) {
  const D = d.clone().normalize(), N = n.clone().addScaledVector(D, -n.dot(D)).normalize(), a = new THREE.Vector3(i ? -1 : 1, 0, 0), b = new THREE.Vector3(0, -1, 0), M = new THREE.Matrix4().makeBasis(N, D, N.clone().cross(D)), O = new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b));
  return new THREE.Quaternion().setFromRotationMatrix(M.multiply(O.transpose()));
}
export const FIST_CUFF = [0, 1].map((i) => cuffTurn(i, new THREE.Vector3(i ? -0.9 : 0.9, 0.42, -0.16), new THREE.Vector3(i ? 0.42 : -0.42, 0.9, 0)));
// The end of each forearm goes over from the elbow's bone to the cuff's. binds: the bones' inverse matrices
export function bendWrists(pos, si, sw, binds) {
  const v = new THREE.Vector3(), of = { [INDEX.elL]: INDEX.cuL, [INDEX.elR]: INDEX.cuR };
  for (let i = 0; i < pos.length / 3; i++) for (let j = 0; j < 4; j++) {
    const to = of[si[i * 4 + j]], w = sw[i * 4 + j]; if (to === undefined || !w) continue; const y = v.fromArray(pos, i * 3).applyMatrix4(binds[si[i * 4 + j]]).y, k = Math.round(w * (1 - smoothstep(-LOWER - 0.012, -LOWER + 0.03, y))); if (!k) continue;
    if (k === w) { si[i * 4 + j] = to; continue; } const e = [0, 1, 2, 3].find((q) => !sw[i * 4 + q]); if (e === undefined) continue; sw[i * 4 + j] -= k; si[i * 4 + e] = to; sw[i * 4 + e] = k; break;
  }
}

const UVS = 1.9; // camouflage repeats per metre
// ---------------- textures ----------------
// Camouflage patterns, as printed on the cloth. They tile.
function blotches(x, N, seed, layers) {
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (const [color, n, size, wide] of layers) {
    x.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const cx = r() * N, cy = r() * N, rr = size * (0.5 + r()), path = new Path2D(), turn = (r() - 0.5) * 0.8;
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2, d = rr * (0.4 + r() * 0.75), px = Math.cos(a) * d * wide, py = Math.sin(a) * d;
        const qx = cx + px * Math.cos(turn) - py * Math.sin(turn), qy = cy + px * Math.sin(turn) + py * Math.cos(turn);
        k ? path.lineTo(qx, qy) : path.moveTo(qx, qy);
      }
      path.closePath();
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { x.save(); x.translate(ox, oy); x.fill(path); x.restore(); }
    }
  }
  return r;
}
function camoTexture(base, seed, layers) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N * 2;
  const x = c.getContext('2d'); x.scale(2, 2); // the printed pattern alone: the weave and folds of the cloth are photographed (surface.js)
  x.fillStyle = base; x.fillRect(0, 0, N, N);
  blotches(x, N, seed, layers);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const textures = {};
export function camoMap(kind) {
  if (!textures[kind]) textures[kind] = kind === 'multicam'
    ? camoTexture('#a3967a', 7, [['#8d8a66', 22, 24, 1.6], ['#9c855e', 18, 20, 1.5], ['#646b49', 24, 12, 1.9], ['#bfb391', 22, 8, 2.2], ['#4d4431', 34, 4.2, 2.4], ['#6f5f43', 26, 5, 2]])
    // greyscale: each soldier's own colours tint it
    : camoTexture('#d9d9d4', 31, [['#b9bab2', 26, 22, 1.4], ['#f2f2ec', 18, 15, 1.6], ['#93958c', 26, 10, 1.8], ['#77786f', 22, 5, 2]]);
  return textures[kind];
}
// two more things a soldier is made of, after the scans: skin (the pores of fine leather) and tinted lenses
const SKIN = 90, LENS = 91;
// Camouflage only where the `cam` attribute says so: one material, one draw call per soldier.
const mats = {};
// 1 while the thermal sight is on: every body renders white-hot
export const HEAT = { value: 0 };
// How cold a body has gone, 0 to 1 (main.js: ten seconds from warm to as cold as the ground). All men share one material, so it travels
// in the one thing each is drawn with of his own: a place in his bind matrix that is otherwise always nought.
export const chill = (skin, cold) => { skin.bindMatrix.elements[3] = cold; };
{ const C = THREE.ShaderChunk, a = 'vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );'; if (!C.skinning_vertex.includes(a)) console.error('chill: three.js shader changed'); C.skinning_vertex = C.skinning_vertex.replace(a, a + ' skinVertex.w = 1.0;'); }
export function soldierMaterial(kind) {
  if (mats[kind]) return mats[kind];
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: camoMap(kind) });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHeat = HEAT; sh.uniforms.uMade = madeOf; surfUniforms(sh);
    sh.vertexShader = 'attribute float cam; attribute float lay; varying float vCam, vHair, vBare, vLay;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCam = cam; vBare = lay > 90.5 ? 2.0 : lay > 89.5 ? 1.0 : 0.0; vLay = vBare > 0.5 ? 0.0 : lay; vHair = lay > 89.5 && lay < 90.5 ? (lay - 90.0) * 2.5 : 0.0;'); // (skin: how much hair grows on it. Where it meets cloth in one triangle, vLay / (1 - vBare) is still the cloth's own number)
    // each part in the stuff it is made of: twill, webbing, knit, leather, rubber; and over the uniform, its folds
    sh.fragmentShader = 'varying float vCam, vHair, vBare, vLay; uniform float uHeat; uniform highp mat4 bindMatrix;\n' + MADE_GLSL + ANY_GLSL + sh.fragmentShader.replace('#include <map_fragment>', `diffuseColor.rgb *= mix(vec3(1.0), texture2D(map, vMapUv).rgb, vCam);
      bool lens = vBare > 1.5, skin = vBare > 0.5 && !lens; float lay = skin || lens ? 0.0 : min(floor(vLay / (1.0 - vBare) + 0.5), 80.0);
      float worn = lens ? 0.0 : step(0.5, lay), li = skin ? ${LAY.leather}.0 : lens ? ${LAY.rubber}.0 : max(0.0, lay - 1.0), gloss = lens ? 0.95 : skin ? 0.2 : uMade[int(li)].y * worn, folds = (li == ${LAY.cloth}.0 ? 1.0 : li == ${LAY.knit}.0 ? 0.5 : 0.0) * worn;
      vec2 mq = vMapUv * ${(1 / UVS).toFixed(4)}, wq = mq * (skin ? 11.0 : li == ${LAY.carpet}.0 ? 9.0 : li == ${LAY.leather}.0 ? 4.0 : li == ${LAY.rubber}.0 ? 5.0 : li == ${LAY.nylon}.0 ? 8.0 : 6.0), wx = dFdx(wq), wy = dFdy(wq), fq = mq * 1.9, fx = dFdx(fq), fy = dFdy(fq);
      vec3 wr = anyR(wq, li, wx, wy), fr = anyR(fq, ${LAY.canvas}.0, fx, fy);
      diffuseColor.rgb *= mix(vec3(1.0), anyC(wq, li, wx, wy), skin ? 0.3 : worn) * mix(1.0, anyC(fq, ${LAY.canvas}.0, fx, fy).g, folds * 0.55) * (1.0 + (fr.z - 0.5) * 0.35 * folds);
      if (skin && vHair > 0.02) { // whiskers and hair: the fibres of a dark pile, thinning out to stubble at the edge
        vec2 hq = mq * vec2(16.0, 9.0); hq += 0.21 * sin(hq.yx * vec2(5.3, 3.9)) + 0.09 * sin(hq.yx * vec2(13.0, 11.0) + 1.7); vec2 hx = dFdx(hq), hy = dFdy(hq); vec3 hr = anyR(hq, ${LAY.carpet}.0, hx, hy); float k = smoothstep(0.95 - vHair, 1.5 - vHair * 0.75, hr.z + 0.25) * 0.88;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.043, 0.028) * (0.35 + 1.3 * hr.z), k); wr = mix(wr, hr * 1.6, k); gloss *= 1.0 - k;
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { // the cloth's own directions on the body, from how its uv runs across the screen
        vec3 e1 = dFdx(-vViewPosition), e2 = dFdy(-vViewPosition), p1 = cross(e2, normal), p2 = cross(normal, e1);
        vec3 T = p1 * dFdx(vMapUv.x) + p2 * dFdy(vMapUv.x), B = p1 * dFdx(vMapUv.y) + p2 * dFdy(vMapUv.y); float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
        vec2 dn = wr.xy * worn * (skin ? 0.7 : 0.9) + fr.xy * folds * 1.7;
        normal = normalize(normal + (T * dn.x + B * dn.y) * k * faceDirection);
      }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      if (skin) { // light goes a little way into skin and comes out red: a warm edge where the sun leaves the face
        float nl = dot(normal, directionalLights[0].direction); reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.035, 0.011, 0.007) * smoothstep(-0.45, 0.1, nl) * (1.0 - smoothstep(0.1, 0.6, nl));
      }
      #endif
      ` + SHEEN_GLSL)
      // through a thermal sight a body glows white whatever the light: bare skin hottest, then clothing
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, LENS(vec3(mix(mix(1.0, 0.8, vCam), 0.015, bindMatrix[0][3])) * (0.93 + 0.07 * vNormal.z)), uHeat);\n #ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, FOG_COLOR, fogFactor * uHeat);\n #endif');
  };
  return (mats[kind] = roomLit(m));
}
// The same cloth for things without a skeleton (the first-person sleeves).
export const clothMaterial = () => mats.cloth || (mats.cloth = dress(new THREE.MeshStandardMaterial({ map: camoMap('multicam'), roughness: 0.95 }), 'canvas', { tile: 0.5, depth: 1.2, amount: 0.7 }));

// ---------------- sculpting tools ----------------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const cols = new Map();
const hex = (c) => { let k = cols.get(c); if (!k) cols.set(c, (k = new THREE.Color(c))); return k; };

export class Sculpt {
  constructor(bones = INDEX) { this.bones = bones; this.pos = []; this.nrm = []; this.col = []; this.uv = []; this.cam = []; this.lay = []; this.of = null; this.si = []; this.sw = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  _w(w) { // 'torso' | [['torso', 0.5], ['hips', 0.5]]
    const l = typeof w === 'string' ? [[w, 1]] : w, a = [0, 0, 0, 0], b = [0, 0, 0, 0];
    l.forEach(([n, k], i) => { a[i] = this.bones[n]; b[i] = Math.round(k * 255); });
    b[0] += 255 - b[0] - b[1] - b[2] - b[3];
    this.si.push(...a); this.sw.push(...b);
  }
  // what a part is made of, from its colour (this.of), or whether it is camouflaged cloth
  _l(color, cam) { const n = (this.of && this.of[color]) || (cam > 0 ? 'cloth' : 'rubber'); return n === 'none' ? 0 : n === 'skin' ? SKIN : n === 'lens' ? LENS : LAY[n] + 1; }
  // Any geometry, following one bone.
  add(geo, color, bone, { m = null, cam = 0, shade = 0 } = {}) {
    if (geo.index && geo.attributes.position.count < 200 && geo.userData.flat) geo = geo.toNonIndexed();
    const p = geo.attributes.position, n = geo.attributes.normal, base = this.count, c = hex(color), v = V(0, 0, 0), q = new THREE.Matrix3();
    if (m) q.getNormalMatrix(m);
    const lay = this._l(color, cam);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      const vx = v.x, vy = v.y, vz = v.z;
      v.fromBufferAttribute(n, i); if (m) v.applyMatrix3(q).normalize();
      this.nrm.push(v.x, v.y, v.z);
      const ax = Math.abs(v.x), az = Math.abs(v.z), ay = Math.abs(v.y);
      this.uv.push((ay > ax && ay > az ? vx : ax > az ? vz : vx) * UVS, (ay > ax && ay > az ? vz : vy) * UVS);
      const k = 1 - shade * Math.max(0, -v.y); // undersides a touch darker
      this.col.push(c.r * k, c.g * k, c.b * k); this.cam.push(cam); this.lay.push(lay); this._w(bone);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    // a mirrored matrix turns triangles inside out
    if (m && m.determinant() < 0) { const a = this.idx; for (let i = a.length - (geo.index ? geo.index.count : p.count); i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } }
    return this;
  }
  // A box with its edges cut off, so kit looks stitched and packed rather than like bricks.
  chunk(w, h, d, x, y, z, color, bone, { cut = 0.18, rx = 0, ry = 0, rz = 0, cam = 0, top = 1, shade = 0.35 } = {}) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
    return this.add(chamfer(w, h, d, cut * Math.min(w, h, d), top), color, bone, { m, cam, shade });
  }
  box(w, h, d, x, y, z, color, bone, { rx = 0, ry = 0, rz = 0, cam = 0 } = {}) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
    return this.add(boxGeo(w, h, d), color, bone, { m, cam });
  }
  // A tapered bar from a to b.
  bar(a, b, r1, r2, color, bone, { seg = 6, cam = 0, flat = 1 } = {}) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length();
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.divideScalar(l)), V(1, 1, flat));
    return this.add(new THREE.CylinderGeometry(r2, r1, l, seg), color, bone, { m, cam });
  }
  // A skin stretched over a row of rings. Each ring: [x, y, z, half-width, half-depth, bone(s), color, cam, o]
  // with o = { e: squareness, f: extra depth at the front, dy(angle): height offset }. Rings lie
  // flat by default; `along: 'z'` stands them up, for feet.
  loft(rings, { seg = 12, along = 'y', cap0 = true, cap1 = true, from = 0, to = 1 } = {}) {
    const base = this.count, full = to - from === 1, N = seg + 1, pos = []; let run = 0, was = null; const wide = rings.reduce((k, r) => k + Math.max(r[3], r[4]), 0) / rings.length;
    for (const [x, y, z, a, b, bone, color, cam = 0, o = {}] of rings) {
      if (was) { const d = along === 'y' ? y - was[1] : z - was[2], w = Math.max(Math.abs(a - was[3]), Math.abs(b - was[4])); run += Math.hypot(d, w) * (d < 0 ? -1 : 1) - d; } was = [x, y, z, a, b]; // (over a shoulder the cloth runs on, though it hardly climbs)
      const c = hex(color), e = 2 / (o.e || 2);
      const lay = this._l(color, cam);
      for (let i = 0; i < N; i++) {
        const u = from + (to - from) * (i / seg), t = u * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
        let px = Math.sign(st) * Math.abs(st) ** e * a, pz = Math.sign(ct) * Math.abs(ct) ** e * b;
        if (along === 'y' && pz < 0 && o.f) pz *= o.f;
        if (along === 'y' && o.bump) pz -= o.bump(px / a, ct) || 0;
        const py = o.dy ? o.dy(ct, st) : 0;
        pos.push(along === 'y' ? [x + px, y + py, z + pz] : [x + px, y + (o.low && pz < 0 ? pz * o.low : pz), z]);
        const last = pos[pos.length - 1];
        this.pos.push(...last); this.nrm.push(0, 0, 0);
        this.uv.push((u - (full ? 0.5 : (from + to) / 2)) * (Math.max(a, b) + wide) * 3.14 * UVS + x * 3, ((along === 'y' ? last[1] : last[2]) + run) * UVS);
        const k = o.k || 1; this.col.push(c.r * k, c.g * k, c.b * k); this.cam.push(cam); this.lay.push(lay); this._w(bone);
      }
    }
    const tri = [];
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const a = r * N + i, b = a + N; tri.push(a, b, a + 1, a + 1, b, b + 1); }
    const cap = (r, flip) => { for (let i = 1; i < seg - 1; i++) { const o = r * N; tri.push(o, ...(flip ? [o + i + 1, o + i] : [o + i, o + i + 1])); } };
    if (full && cap0) cap(0, false); if (full && cap1) cap(rings.length - 1, true);
    // outward? measure the volume and turn everything round if it is negative
    let vol = 0; const P = pos.map((p) => V(...p)), x = V(0, 0, 0), mid = V(0, 0, 0);
    for (const p of P) mid.add(p); mid.divideScalar(P.length);
    if (!full) { mid.set(0, 0, 0); for (const r of rings) mid.add(V(r[0], r[1], r[2])); mid.divideScalar(rings.length); }
    for (let i = 0; i < tri.length; i += 3) { const a = P[tri[i]].clone().sub(mid), b = P[tri[i + 1]].clone().sub(mid), c = P[tri[i + 2]].clone().sub(mid); vol += a.dot(x.crossVectors(b, c)); }
    if (vol < 0) for (let i = 0; i < tri.length; i += 3) { const t = tri[i]; tri[i] = tri[i + 1]; tri[i + 1] = t; }
    // smooth normals, joined across the seam
    const nrm = P.map(() => V(0, 0, 0)), e1 = V(0, 0, 0), e2 = V(0, 0, 0);
    for (let i = 0; i < tri.length; i += 3) {
      const [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]]; x.crossVectors(e1.copy(P[b]).sub(P[a]), e2.copy(P[c]).sub(P[a]));
      nrm[a].add(x); nrm[b].add(x); nrm[c].add(x);
    }
    if (full) for (let r = 0; r < rings.length; r++) { const a = nrm[r * N], b = nrm[r * N + seg]; a.add(b); b.copy(a); }
    nrm.forEach((n, i) => { n.normalize(); this.nrm[(base + i) * 3] = n.x; this.nrm[(base + i) * 3 + 1] = n.y; this.nrm[(base + i) * 3 + 2] = n.z; });
    for (const t of tri) this.idx.push(base + t);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('cam', new THREE.Float32BufferAttribute(this.cam, 1));
    g.setAttribute('lay', new THREE.Float32BufferAttribute(this.lay, 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(this.sw), 4, true));
    g.setIndex(this.idx);
    return g;
  }
}

const chunks = new Map();
// Box with chamfered edges and flat faces. `top` narrows the upper end.
export function chamfer(w, h, d, c, top = 1) {
  const key = [w, h, d, c, top].join();
  let g = chunks.get(key);
  if (g) return g;
  const X = w / 2, Y = h / 2, Z = d / 2, P = [];
  const at = (sx, sy, sz, k) => { const f = sy > 0 ? top : 1; return V(sx * (k === 0 ? X : X - c) * f, sy * (k === 1 ? Y : Y - c), sz * (k === 2 ? Z : Z - c) * (sy > 0 ? 0.5 + top / 2 : 1)); };
  const tri = (a, b, e) => { const n = V(0, 0, 0).crossVectors(b.clone().sub(a), e.clone().sub(a)); if (n.dot(a.clone().add(b).add(e)) < 0) P.push(a, e, b); else P.push(a, b, e); };
  const quad = (a, b, e, f) => { tri(a, b, e); tri(a, e, f); };
  const S = [-1, 1];
  for (const s of S) {
    quad(at(s, -1, -1, 0), at(s, 1, -1, 0), at(s, 1, 1, 0), at(s, -1, 1, 0));
    quad(at(-1, s, -1, 1), at(1, s, -1, 1), at(1, s, 1, 1), at(-1, s, 1, 1));
    quad(at(-1, -1, s, 2), at(1, -1, s, 2), at(1, 1, s, 2), at(-1, 1, s, 2));
    for (const t of S) {
      quad(at(s, t, -1, 0), at(s, t, 1, 0), at(s, t, 1, 1), at(s, t, -1, 1));
      quad(at(s, -1, t, 0), at(s, 1, t, 0), at(s, 1, t, 2), at(s, -1, t, 2));
      quad(at(-1, s, t, 1), at(1, s, t, 1), at(1, s, t, 2), at(-1, s, t, 2));
      for (const u of S) tri(at(s, t, u, 0), at(s, t, u, 1), at(s, t, u, 2));
    }
  }
  g = new THREE.BufferGeometry().setFromPoints(P);
  g.computeVertexNormals();
  chunks.set(key, g);
  return g;
}

// ---------------- hands ----------------
// A gloved left hand closed round something along its local z axis (the middle of that thing is
// the origin): palm underneath, knuckles and fingers up the +x side, thumb up the other, index
// finger towards -z. The wrist is at WRIST. `hand` mirrors it for the right.
// a rounded box, smooth all over
const pebble = (w, h, d) => { const g = new THREE.SphereGeometry(1, 12, 8), q = g.attributes.position, f = (v) => Math.sign(v) * Math.abs(v) ** 0.62; for (let i = 0; i < q.count; i++) q.setXYZ(i, f(q.getX(i)) * w / 2, f(q.getY(i)) * h / 2, f(q.getZ(i)) * d / 2); g.computeVertexNormals(); return g; };
export const WRIST = [-0.07, -0.082, 0.035];
export const HAND_SIZE = 0.84; // for a whole soldier; the first-person view uses it full size
function handPart(S, bone, { glove, pad, bare = false, round = false, right = false, trigger = false, pull = false, thumb = null, scale = 1, at = [0, 0, 0], fine = true }) {
  const sx = right ? -1 : 1;
  const M = (x, y, z, q = new THREE.Quaternion(), s = V(1, 1, 1)) => new THREE.Matrix4().makeTranslation(...at).multiply(new THREE.Matrix4().makeScale(sx * scale, scale, scale)).multiply(new THREE.Matrix4().compose(V(x, y, z), q, s));
  const bone2 = (a, b, r, seg, r2 = r) => {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length();
    const g = new THREE.CapsuleGeometry(r, l, 2, seg), q = g.attributes.position; if (r2 !== r) for (let i = 0; i < q.count; i++) { const k = 1 + (r2 / r - 1) * Math.min(1, Math.max(0, q.getY(i) / l + 0.5)); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); }
    S.add(g, glove, bone, { m: M(...A.add(B).multiplyScalar(0.5).toArray(), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.divideScalar(l))) });
  };
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.12, 0.2));
  if (!fine) { S.add(chamfer(0.11, 0.1, 0.095, 0.03), glove, bone, { m: M(-0.005, -0.03, 0, turn) }); S.add(chamfer(0.06, 0.06, 0.06, 0.02), glove, bone, { m: M(-0.05, -0.066, 0.02, turn) }); return; }
  // palm, knuckle guard, heel of the hand
  if (round) { S.add(pebble(0.106, 0.04, 0.1), glove, bone, { m: M(-0.01, -0.061, 0.004, turn) }); S.add(pebble(0.062, 0.042, 0.07), glove, bone, { m: M(-0.05, -0.067, 0.02, turn) }); S.add(pebble(0.05, 0.046, 0.054), glove, bone, { m: M(-0.064, -0.076, 0.03, turn) }); S.add(pebble(0.056, 0.034, 0.044), glove, bone, { m: M(-0.03, -0.05, -0.016, turn) }); } // palm, heel, the ball of the thumb
  else S.add(chamfer(0.098, 0.036, 0.094, 0.012), glove, bone, { m: M(-0.012, -0.061, 0.004, turn) });
  if (!bare) S.add(chamfer(0.04, 0.014, 0.088, 0.005), pad, bone, { m: M(0.012, -0.077, 0.002, turn) });
  if (!round) S.add(chamfer(0.05, 0.05, 0.066, 0.016), glove, bone, { m: M(-0.054, -0.068, 0.02, turn) });
  const seg = bare ? 9 : 6;
  if (bare && right) { // a bare right hand holds something thin (a fork, a pen) as one does: between the thumb and the first finger, the others curled in under it
    [[[0.036, -0.056, -0.038], [0.052, -0.024, -0.045], [0.038, 0.004, -0.052], [0.0185, 0.004, -0.06]], [[0.036, -0.056, -0.0128], [0.055, -0.03, -0.018], [0.04, -0.01, -0.028], [0.017, -0.0125, -0.04]],
      [[0.036, -0.056, 0.0128], [0.054, -0.034, 0.01], [0.039, -0.016, 0.0], [0.017, -0.022, -0.008]], [[0.036, -0.056, 0.038], [0.05, -0.037, 0.036], [0.037, -0.02, 0.028], [0.017, -0.026, 0.02]]].forEach((f, i) => { for (let j = 0; j < 3; j++) { const q = (i === 3 ? 0.0112 : 0.0128), T = [1, 0.93, 0.85, 0.72]; bone2(f[j], f[j + 1], q * T[j], seg, q * T[j + 1]); } });
    const t = [[-0.042, -0.05, -0.01], [-0.041, -0.02, -0.032], [-0.019, 0.001, -0.056]]; for (let i = 0; i < 2; i++) bone2(t[i], t[i + 1], 0.0155 - 0.0022 * i, seg, 0.0133 - 0.003 * i); return;
  }
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.0255, r = i === 3 ? 0.0115 : 0.0132, k = i === 1 || i === 2 ? 1.04 : 1;
    if (i === 0 && pull) { bone2([0.036, -0.056, z], [0.064, 0.006, z - 0.012], r, seg); bone2([0.064, 0.006, z - 0.012], [0.04, 0.062, z - 0.004], r * 0.92, seg); continue; } // pad on the trigger
    if (i === 0 && trigger) { bone2([0.036, -0.056, z], [0.05, -0.034, z - 0.032], r, seg); bone2([0.05, -0.034, z - 0.032], [0.03, -0.018, z - 0.064], r * 0.92, seg); continue; }
    bone2([0.036, -0.056, z], [0.059 * k, -0.02, z - 0.002], r, seg);
    bone2([0.059 * k, -0.02, z - 0.002], [0.055 * k, 0.015, z], r * 0.97, seg);
    bone2([0.055 * k, 0.015, z], [0.036, 0.036, z + 0.001], r * 0.92, seg, bare ? r * 0.74 : r * 0.92);
  }
  // the thumb: by default wrapped round the grip; `thumb` lays it along a path of its own (from its root at the heel of the hand)
  const th = thumb || [[-0.042, -0.05, -0.014], [-0.056, -0.014, -0.034], [-0.05, 0.022, -0.05]];
  for (let i = 0; i < th.length - 1; i++) bone2(th[i], th[i + 1], 0.0158 - (0.002 * i) / Math.max(1, th.length - 2), seg);
}
// On its own, for the first-person view: the grip at the origin.
export function handGeometry(right, pull = false, thumb = null) {
  const S = new Sculpt({ x: 0 });
  handPart(S, 'x', { glove: '#56533f', pad: '#2f2f2a', right, trigger: right, pull, thumb });
  // close to the eye: a glove is soft, so its shading flows over the knuckles instead of breaking at every facet
  const g = S.geometry();
  for (const a of ['normal', 'uv', 'cam', 'lay', 'skinIndex', 'skinWeight']) g.deleteAttribute(a);
  const m = mergeVertices(g, 1e-4); m.computeVertexNormals();
  return m;
}
export function sleeveGeometry() { // wrist at the origin, elbow one unit along -y
  const S = new Sculpt({ x: 0 });
  const c = '#ffffff';
  S.loft([[0, 0.0, 0, 0.034, 0.03, 'x', c], [0, -0.06, 0, 0.041, 0.037, 'x', c], [0, -0.12, 0, 0.0445, 0.041, 'x', c], [0, -0.16, 0, 0.043, 0.04, 'x', c], [0, -0.24, 0, 0.05, 0.047, 'x', c], [0, -0.34, 0, 0.0525, 0.05, 'x', c], [0, -0.4, 0, 0.056, 0.053, 'x', c], [0, -0.62, 0, 0.066, 0.063, 'x', c], [0, -1, 0, 0.074, 0.07, 'x', c]], { seg: 14 });
  return S.geometry();
}

// ---------------- the allied soldier ----------------
// His parts were sculpted beforehand (sculpted.js); only the head is made here, as everybody's is. Which parts he has on, of what stuff
// and in what colour.
const OPER = { shirt: '#ffffff', sc: 1, torso: '#a39066', cuff: '#cfc3a0', pants: '#ece6d6', pc: 1, vest: '#a8966c', vc: 0.25, pouch: '#e4dabb', poc: 0.9, web: '#7b6c49', strap: '#6a5c3e', glove: '#8a7c5c', boot: '#75583c', toe: '#4c3b2a', sole: '#2a2520', lace: '#9a8a66', knee: '#8d7750', belt: '#84744e', hard: '#8a7955', cup: '#8f8161', loop: '#8a7753', chin: '#8b8058', black: '#1f2021' };
function operator(o) {
  const S = new Sculpt(), C = { ...OPER, ...(o.kit ? { hard: '#3d3c33', cuff: null, torso: null, loop: '#50503c', chin: '#5b5540', cup: '#54563f', lace: '#4d4634', toe: '#2f2a22' } : {}), ...o.kit }, H = AT.head[1], Hz = AT.head[2], bare = !!o.light, w = (n) => LAY[n] + 1, two = (n, ...a) => { putPart(S, n + 'L', ...a); putPart(S, n + 'R', ...a); };
  S.of = { [o.skin]: 'skin', '#6e4335': 'skin', '#b9b1a6': 'lens', '#0c0a09': 'lens', [o.eyes || '#4d331f']: 'lens', [o.hair]: 'carpet' };
  headMesh(S, o, { H, Hz, fine: true, skin: o.skin, hair: o.hair, oper: true });
  const camo = { cam: C.sc, bare }, cloth = w('cloth'), nylon = w('nylon'), rub = w('rubber'), leather = w('leather'), knit = w('knit'), hard = w('paint'), bareHand = C.glove === o.skin;
  if (bare) { putPart(S, 'shirt', C.shirt, cloth, camo); putPart(S, 'shirtIn', C.shirt, cloth, camo); putPart(S, 'placket', C.shirt, cloth, camo); }
  else putPart(S, 'shirt', C.torso || C.vest, knit, {});
  two('sleeve', C.shirt, cloth, camo); two('patch', '#4c4b38', nylon); two('cuff', C.cuff || '#a9a88c', cloth, { cam: 0.12 }); two('fore', o.skin, SKIN);
  two(bareHand ? 'hand' : 'glove', C.glove, bareHand ? SKIN : cloth); if (!bareHand) { two('gauntlet', C.glove, cloth); for (const n of ['gloveRt', 'gloveLt']) putPart(S, n, GLOVES[1], rub, { hard: true }); }
  const legs = { cam: C.pc, bare }; putPart(S, 'pants', C.pants, cloth, legs); putPart(S, 'boot', C.boot, leather, { bare }); putPart(S, 'sole', C.sole, rub, { bare }); putPart(S, 'toeCap', C.toe, rub); putPart(S, 'laces', C.lace, nylon);
  putPart(S, 'belt', C.belt, nylon, { hard: true }); putPart(S, 'buckle', C.black, rub, { hard: true });
  if (bare) { // his shirt open at the neck over a t-shirt, its collar folded over
    const TEE = '#6f6650', seg = 20, open = (c) => 0.03 * c - 0.006, at = (y, z, a, b, c, m, k, dy) => [0, y, z, a, b, 'torso', c, m, { k, dy }], tee = (c) => 0.012 * c; S.of[TEE] = 'cloth';
    S.loft([at(1.6, 0.012, 0.098, 0.088, TEE, 0, 1), at(1.632, 0.012, 0.079, 0.077, TEE, 0, 1, tee), at(1.638, 0.012, 0.075, 0.073, TEE, 0, 1, tee), at(1.632, 0.012, 0.069, 0.067, TEE, 0, 0.7, tee)], { seg, cap0: false, cap1: false });
    S.loft([at(1.6, 0.012, 0.1, 0.094, C.shirt, C.sc, 0.7, open), at(1.645, 0.014, 0.089, 0.088, C.shirt, C.sc, 0.8, open), at(1.652, 0.014, 0.0935, 0.093, C.shirt, C.sc, 1, open), at(1.645, 0.014, 0.0985, 0.0985, C.shirt, C.sc, 1, open), at(1.598, 0.014, 0.132, 0.112, C.shirt, C.sc, 1, (c) => 0.03 * c - 0.02)], { seg: 22, from: -0.41, to: 0.41, cap0: false, cap1: false });
    return joined(S);
  }
  putPart(S, 'watch', C.black, rub, { hard: true }); putPart(S, 'kneeCloth', C.pants, cloth, { cam: C.pc * 0.6 }); putPart(S, 'kneePad', C.knee, rub, { hard: true });
  // the vest and what is on it
  const kit = { cam: C.poc, scale: 1.3 }; putPart(S, 'vest', C.vest, nylon, { cam: C.vc, hard: true }); putPart(S, 'vestWeb', C.web, nylon, { hard: true }); putPart(S, 'magPouch', C.pouch, nylon, kit); putPart(S, 'pouchWeb', C.web, nylon, { hard: true }); putPart(S, 'mags', '#26282a', hard, { hard: true }); putPart(S, 'bungee', '#2b2a25', nylon);
  putPart(S, 'admin', C.pouch, nylon, kit); putPart(S, 'gadgets', C.black, rub, { hard: true }); putPart(S, 'radioPouch', C.pouch, nylon, kit); putPart(S, 'radio', C.black, rub, { hard: true });
  putPart(S, 'beltPouch', C.pouch, nylon, kit); putPart(S, 'beltMags', '#26282a', hard, { hard: true }); putPart(S, 'holster', C.hard, rub, { hard: true }); putPart(S, 'pistol', C.black, rub, { hard: true }); putPart(S, 'legStrap', C.strap, nylon);
  if (o.dive) scuba(S, { H, Hz, fine: true }); // (a diver has his cylinder there instead)
  else {
    const pack = { cam: 0.9, scale: 1.1 }; putPart(S, 'pack', o.kit ? '#cfc9a8' : '#ddd3b4', nylon, pack); putPart(S, 'packWeb', C.web, nylon, { hard: true }); putPart(S, 'packStraps', C.strap, nylon, { hard: true }); putPart(S, 'packBits', '#35332b', rub, { hard: true }); putPart(S, 'velcro', '#565340', w('knit')); putPart(S, 'harness', C.vest, nylon, { cam: C.vc }); putPart(S, 'harnessWeb', C.strap, nylon, { hard: true });
  }
  putPart(S, 'scarf', o.scarf ? o.scarf[0] : '#94795a', knit, { scale: 1.4 });
  // the helmet: its shell, the rails, the mount for the goggles, headset and strap
  const hat = { cam: o.shellCam ?? 0.95, scale: 1.25 }; putPart(S, 'shell', o.shell || '#e2d9bd', hard, hat); putPart(S, 'battery', o.shell || '#e2d9bd', nylon, hat); putPart(S, 'rim', '#34322a', rub); putPart(S, 'padding', '#25241f', knit); putPart(S, 'loops', C.loop, knit);
  for (const n of ['rails', 'shroud']) putPart(S, n, C.hard, hard, { hard: true }); putPart(S, 'bolts', '#2b2b28', hard, { hard: true }); putPart(S, 'cords', C.strap, nylon); putPart(S, 'clips', C.black, rub); putPart(S, 'nape', '#2b2a25', rub);
  putPart(S, 'cup', C.cup, hard, { hard: true }); putPart(S, 'arm', C.cup, hard, { hard: true }); putPart(S, 'armBolts', C.black, rub); putPart(S, 'foam', '#1f1f1f', rub); if (!o.dive) { putPart(S, 'mic', C.black, rub); putPart(S, 'muff', '#2a2b2c', knit); }
  putPart(S, 'straps', C.chin, nylon); putPart(S, 'sliders', C.hard, hard, { hard: true });
  return joined(S);
}

// What the soldiers from Blender (operator.js) still have from here: their hands, made to the grip of a gun, and the diving kit
const PLAIN = 0; // (no scan over it: the weave of the clothes is far too coarse for a glove)
export function operatorHands([glove, shell]) { const S = new Sculpt(); for (const n of ['R', 'L']) { putPart(S, 'glove' + n, glove, PLAIN); putPart(S, `glove${n}t`, shell, LAY.rubber + 1, { hard: true }); putPart(S, 'gauntlet' + n, glove, PLAIN); } return joined(S); }
// The black patrol cap of the men in command, after photographs of the real one: low, a little wider at the top than at the band, flat on top
// with soft creases, and a broad peak that arches down to the temples. Fitted to the head it sits on (rig job headsize: metres from his soles,
// the middle of his skull at z 0.014), and closed underneath, so that nothing shows between the two.
export function operatorFieldCap(color) { const S = new Sculpt(); S.of = {}; S.baked = []; fieldCap(S, color, AT.head[1] - 1.527, AT.head[2] - 0.0005); return joined(S); }
function fieldCap(S, color, Y, Z) {
  const TAU = Math.PI * 2, A = 40, pw = (v) => Math.sign(v) * Math.abs(v) ** (2 / 2.3), on = (t, a, b) => [Math.sin(t), -Math.cos(t)].map((v, i) => (i ? 0.014 + pw(v) * b : pw(v) * a)); // (t: 0 in front; a head is squarer than an oval)
  const rim = (t) => 1.735 - 0.006 * (1 - Math.cos(t)), crease = (t) => Math.sin(t * 5 + 0.6) * 0.5 + Math.sin(t * 9 + 2.1) * 0.35 + Math.sin(t * 14 + 4) * 0.25;
  const put = (P, K, I) => { const g = new THREE.BufferGeometry(), at = S.col.length; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); S.add(g, color, 'head', { shade: 0.3 }); K.forEach((k, n) => { for (let q = 0; q < 3; q++) S.col[at + n * 3 + q] *= k; }); };
  // rows from the lining up over the band and the side to the middle of the top: [height over the rim, half-width, half-depth, shade, how creased]
  const rows = [[0.012, 0.03, 0.04, 0.3, 0], [0.008, 0.088, 0.107, 0.35, 0], [0.0005, 0.0925, 0.1115, 0.6, 0], [0, 0.0945, 0.1135, 0.9, 0], [0.003, 0.0955, 0.1145, 1, 0], [0.022, 0.0962, 0.1152, 1, 0], [0.0243, 0.0955, 0.1145, 0.55, 0], [0.0255, 0.0942, 0.1132, 0.55, 0.1], [0.033, 0.0955, 0.1142, 1, 0.5], [0.049, 0.0975, 0.1158, 1, 1], [0.0655, 0.0985, 0.1168, 0.95, 0.9], [0.0695, 0.0982, 0.1164, 0.6, 0.8], [0.0715, 0.0955, 0.1135, 1, 0.8], [0.0745, 0.07, 0.084, 1, 1], [0.0775, 0.034, 0.041, 1, 0.5], [0.0785, 0, 0, 1, 0]];
  const P = [], K = [], I = [];
  for (const [h, a, b, k, f] of rows) for (let i = 0; i < A; i++) { const t = i / A * TAU, c = crease(t + h * 9) * f, [x, z] = on(t, a + c * 0.0024, b + c * 0.0024), top = h > 0.06 ? 1 : h / 0.06; P.push(x, Y + rim(t) * (1 - top * 0.35) + 1.732 * top * 0.35 + h + (h > 0.06 ? c * 0.0026 : 0), Z + z); K.push(k * (1 + (h < 0.07 ? 0.3 : 0.03) * c)); }
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < A; i++) { const a = r * A + i, b = r * A + (i + 1) % A; I.push(a, a + A, b, b, a + A, b + A); } put(P, K, I);
  // the peak, over and under: [how far out, half its thickness, shade: rows of stitching]
  const B = 22, W = 1.12, p = [], q = [], n = [], L = [[0, 0.0016, 0.6], [0.16, 0.0019, 1], [0.34, 0.0019, 0.86], [0.5, 0.0019, 1], [0.67, 0.0019, 0.86], [0.84, 0.0018, 1], [0.96, 0.0014, 0.8], [1, 0, 0.8]], E = [...L, ...L.slice(0, -1).reverse().map(([k, h, s]) => [k, -h, s * 0.6])];
  for (let i = 0; i <= B; i++) { const u = (i / B - 0.5) * 2, t = u * W, [x0, z0] = on(t, 0.0945, 0.1135), out = 0.066 * (1 - Math.abs(u) ** 2.8) ** 0.62; for (const [k, h, s] of E) { const x = x0 * (1 + 0.14 * k * (out / 0.066)), e = Math.min(1.1, Math.abs(x) / 0.09); p.push(x, Y + rim(t) + 0.0075 - 0.0085 * u * u + h - 0.27 * out * k - 0.015 * e * e * k * (0.5 + 0.5 * out / 0.066), Z + z0 - out * k); q.push(s); } }
  const m = E.length; for (let i = 0; i < B; i++) for (let k = 0; k + 1 < m; k++) { const a = i * m + k, b = a + m; n.push(a, a + 1, b, b, a + 1, b + 1); } put(p, q, n);
}
function beret(S, color, H, Hz, fine) { S.loft([[0, H + 0.23, Hz + 0.004, 0.088, 0.112, 'head', '#1d1a18'], [0, H + 0.25, Hz + 0.004, 0.092, 0.115, 'head', color], [0.02, H + 0.283, Hz + 0.01, 0.112, 0.125, 'head', color, 0, { dy: (c, t) => t * -0.022 }], [0.03, H + 0.315, Hz + 0.012, 0.088, 0.1, 'head', color, 0, { dy: (c, t) => t * -0.028 }], [0.03, H + 0.328, Hz + 0.012, 0.02, 0.02, 'head', color]], { seg: fine ? 16 : 8, cap0: false }); }
export function operatorScuba() { const S = new Sculpt(); S.of = {}; S.baked = []; scuba(S, { H: AT.head[1], Hz: AT.head[2], fine: true }); return joined(S); }

// His hands and forearms as he sees them himself (viewmodel.js), in the same stuff and colours: each hand with what it grips at the
// origin; the arms with the wrist there and the elbow up the y axis, 0.33 away, the back of the hand towards +x.
export const GLOVES = ['#8a7c5c', '#38332a'], VIEW_HAND = 1 / 0.855; // (glove, and the shell over its knuckles; hands as large beside a gun as those that are closed on one)
export function viewArms(skin) {
  // (K: the lamps the gun is shown by up close are brighter than the day outside: this brings him back to how he looks from behind)
  const K = 0.62, C = Object.fromEntries(Object.entries({ ...OPER, skin }).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, new THREE.Color(v).multiplyScalar(K)])), w = (n) => LAY[n] + 1, make = (f) => { const S = new Sculpt(); f(S); const g = joined(S); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); return g; };
  const hand = (n) => make((S) => { putPart(S, n, C.glove, PLAIN); putPart(S, n + 't', new THREE.Color(GLOVES[1]).multiplyScalar(K), w('rubber'), { hard: true }); }).translate(0, -0.5, 0).scale(VIEW_HAND, VIEW_HAND, VIEW_HAND);
  const arm = (watch) => make((S) => { putPart(S, 'viewSleeve', C.shirt, w('cloth'), { cam: OPER.sc }); putPart(S, 'viewCuff', C.cuff, w('cloth'), { cam: 0.12 }); putPart(S, 'viewFore', C.skin, SKIN); putPart(S, 'viewGauntlet', C.glove, PLAIN); if (watch) putPart(S, 'viewWatch', C.black, w('rubber'), { hard: true }); }).translate(-0.215, -0.935, 0).scale(1 / HAND_SIZE, 1 / HAND_SIZE, 1 / HAND_SIZE);
  return { hands: [hand('viewL'), hand('viewR')], on: (id) => gunHands(id, GLOVES, K), arms: [arm(true), arm(false)] };
}

// His hands closed on gun `id`, in the gun's own space (scripts/hands.mjs): `right`, `left`, and `both` in one piece, each with the wrists W
// (left, right). The forefinger lies along the receiver; to fire it folds into the guard, onto the trigger: STEPS pictures of that, 0 to 1.
const STEPS = 5, held = new Map();
export function gunHands(id, [glove, shell], K = 1) {
  if (!hasPart(id + 'R')) return null; const key = [id, glove, K].join(); let H = held.get(key); if (H) return H;
  const make = (n) => { const S = new Sculpt(); putPart(S, n, new THREE.Color(glove).multiplyScalar(K), PLAIN); putPart(S, n + 't', new THREE.Color(shell).multiplyScalar(K), LAY.rubber + 1, { hard: true }); return joined(S).translate(0, -0.5, -0.3); };
  const R = make(id + 'R'), L = hasPart(id + 'L') ? make(id + 'L') : null, I = handInfo(id + 'R'), w = R.attributes.skinWeight.array, si = R.attributes.skinIndex.array, moves = [];
  for (let i = 0; i < w.length; i += 4) { const g = [0, 0, 0, 0]; for (let k = 0; k < 4; k++) g[si[i + k]] += w[i + k] / 255; if (g[0] < 0.999) moves.push([i / 4, ...g]); } // (which corners go with the forefinger, and with which bone of it)
  const V = (a) => new THREE.Vector3(...a), d = V(I.d), n = V(I.n), t = V(I.t), bones = (q) => { const u = d.clone().addScaledVector(t, Math.tan(q[0])).normalize(), ax = u.clone().cross(n).normalize(), p = V(I.at); return I.l.map((l, j) => { u.applyAxisAngle(ax, q[j + 1]); const m = new THREE.Matrix4().makeBasis(u, ax, u.clone().cross(ax)).setPosition(p); p.addScaledVector(u, l); return m; }); };
  const rest = bones(I.off).map((m) => m.invert()), steps = (g) => {
    for (const k of ['skinIndex', 'skinWeight']) g.deleteAttribute(k); g.userData = {}; const P = g.attributes.position.array, N = g.attributes.normal.array, out = [g]; g.computeBoundingSphere(); withLods(g, [0.0008, 0.0016, 0.003, 0.006, 0.012, 0.025]); slim(g);
    for (let k = 1; k < STEPS; k++) {
      const M = bones(I.off.map((a, i) => a + (I.on[i] - a) * k / (STEPS - 1))).map((m, j) => m.multiply(rest[j])), p = P.slice(), nn = new Int8Array(g.attributes.normal.data.array), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
      for (const [i, g0, ...gs] of moves) { v.fromArray(P, i * 3); a.copy(v).multiplyScalar(g0); gs.forEach((q, j) => { if (q) a.addScaledVector(b.copy(v).applyMatrix4(M[j]), q); }); a.toArray(p, i * 3); v.fromArray(N, i * 3); a.copy(v).multiplyScalar(g0); gs.forEach((q, j) => { if (q) a.addScaledVector(b.copy(v).transformDirection(M[j]), q); }); a.normalize(); for (let j = 0; j < 3; j++) nn[i * 4 + j] = Math.round(a.getComponent(j) * 127); }
      const f = new THREE.BufferGeometry(); for (const n of Object.keys(g.attributes)) f.setAttribute(n, g.attributes[n]); f.setAttribute('position', new THREE.BufferAttribute(p, 3)); f.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nn, 4), 3, 0, true)); f.setIndex(g.index); f.boundingSphere = g.boundingSphere; out.push(f);
    }
    return out; };
  const both = L ? steps(mergeGeometries([R, L].map((g) => { const c = g.clone(); c.userData = {}; return c; }))) : null; if (L) { for (const k of ['skinIndex', 'skinWeight']) L.deleteAttribute(k); L.userData = {}; withLods(L, [0.0008, 0.0016, 0.003, 0.006, 0.012, 0.025]); slim(L); }
  const turn = (i) => { const I = handInfo(id + (i ? 'R' : 'L')); return cuffTurn(i, V(I.d), V(I.n)); };
  H = { Q: [L ? turn(0) : null, turn(1)], right: steps(R), left: L ? [L] : null, both, W: [L ? V(handInfo(id + 'L').W) : null, V(I.W)] };
  H.shape = (which, k) => { const l = H[which], f = l[Math.min(l.length - 1, Math.round(k * (STEPS - 1)))]; if (f !== l[0] && f.userData.lods !== l[0].userData.lods) follow(f, l[0]); return f; };
  held.set(key, H); return H;
}

// His right hand laid on a launcher's tube, which lies along z. userData.wrist: where the arm joins it. Its forefinger can come up off the
// tube and press something there.
export function openHand([glove, shell] = GLOVES, K = 1) {
  const S = new Sculpt(); putPart(S, 'tube', new THREE.Color(glove).multiplyScalar(K), PLAIN); putPart(S, 'tubet', new THREE.Color(shell).multiplyScalar(K), LAY.rubber + 1, { hard: true }); putPart(S, 'tubeI', new THREE.Color(glove).multiplyScalar(K), PLAIN);
  const n = S.baked[2].m.n, g = joined(S).translate(0, -0.5, -0.3), I = handInfo('tube'); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); const V = (a) => new THREE.Vector3(...a), c = g.attributes.position.count, P = g.attributes.position.array.slice((c - n) * 3), N = g.attributes.normal.array.slice((c - n) * 3), at = V(I.at), pad = V(I.pad), ax = V(I.ax).normalize();
  const far = (a) => { const q = pad.clone().sub(at).applyAxisAngle(ax, a).add(at); return Math.hypot(q.x, q.y); }, up = far(0.1) > far(-0.1) ? 1 : -1; g.userData = { wrist: V(I.W), first: c - n, n, P, N, at, ax, up, far, by: 0 }; g.computeBoundingSphere(); return g;
}
// His hand open, for a man giving himself up (arrest.js): the right one, its wrist at the origin, fingers up along y, palm to -z
// (or in a thumbs-up, `thumbR`: jump.js)
export function openHands([glove, shell] = GLOVES, part = 'openR') { if (!hasPart(part)) return null; const S = new Sculpt(); putPart(S, part, glove, PLAIN); putPart(S, part + 't', shell, LAY.rubber + 1, { hard: true }); const g = joined(S).translate(0, -0.5, -0.3); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.computeBoundingSphere(); return g; }
// That finger lifted from its knuckle, so that its tip is `by` further from the tube.
export function liftFinger(g, by) {
  const U = g.userData; if (U.by === by) return; U.by = by; let lo = -0.3, hi = 1; const r0 = U.far(0); for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (U.far(m * U.up) - r0 < by) lo = m; else hi = m; } if (!by) lo = 0;
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < U.n; i++) { v.fromArray(U.P, i * 3).sub(U.at).applyAxisAngle(U.ax, lo * U.up).add(U.at); p.setXYZ(U.first + i, v.x, v.y, v.z); v.fromArray(U.N, i * 3).applyAxisAngle(U.ax, lo * U.up); n.setXYZ(U.first + i, v.x, v.y, v.z); }
  p.needsUpdate = n.needsUpdate = true;
}

// ---------------- the soldier ----------------
const mix = (a, b, k) => [[a, 1 - k], [b, k]];
// fill out a loft's rings (x and z radii), for a heavier build and a looser cut of cloth
const fill = (rows, kx, kz = kx, below = 9) => rows.map((r) => (r[1] < below ? [r[0], r[1], r[2], r[3] * kx, r[4] * kz, ...r.slice(5)] : r));
export function buildSoldier(o, fine = true) {
  if (o.military && sculpted()) return operator(o);
  const S = new Sculpt(), oper = !!o.military, heavy = !!o.heavy;
  const C = oper
    ? { shirt: '#ffffff', sc: 1, pants: '#ece6d6', pc: 1, vest: '#e9dfc4', vc: 0.85, pouch: '#d8cfb2', poc: 0.85, web: '#6a6146', strap: '#4d4836', glove: '#4b4a40', pad: '#2c2c29', boot: '#6d5a41', sole: '#2a2520', knee: '#54503c', skin: o.skin, hair: o.hair, belt: '#4a4534', black: '#1e1f1e', ...o.kit }
    : { shirt: o.shirt, sc: 0.85, pants: o.pants, pc: 0.85, vest: o.vest, vc: 0, pouch: o.pouch || o.pants, poc: 0.4, web: '#34352f', strap: '#2b2c28', glove: '#2b2b28', pad: '#1d1d1c', boot: o.shoes, sole: '#161513', knee: '#33342f', skin: o.skin, hair: o.hair, belt: '#2a2b27', black: '#191a19' };
  S.of = { [C.boot]: 'leather', [C.sole]: 'rubber', [C.glove]: 'leather', [C.pad]: 'leather', [C.web]: 'nylon', [C.strap]: 'nylon', [C.belt]: 'nylon', [C.black]: 'rubber', [C.knee]: 'rubber', [C.hair]: 'carpet', [C.vest]: 'nylon',
    '#cfc6a8': 'nylon', '#c3b998': 'nylon', '#4a4c3a': 'nylon', '#7d7657': 'knit', '#69634a': 'knit', '#d6cdbd': 'none', '#8a5a48': 'none', '#5d5b46': 'nylon', '#4b5140': 'canvas', '#3c4133': 'canvas', '#3e4434': 'paint', '#3d4233': 'paint' };
  if (C.pouch !== C.pants && C.pouch !== C.shirt) S.of[C.pouch] = 'nylon';
  if (o.mask) S.of[o.mask] = 'knit'; if (o.beret) S.of[o.beret] = 'knit';
  if (o.scarf) for (const c of o.scarf) S.of[c] = 'knit';
  S.of[C.skin] = 'skin'; S.of['#6e4335'] = 'skin'; S.of['#b9b1a6'] = 'lens'; S.of['#0c0a09'] = 'lens'; S.of[o.eyes || '#4d331f'] = 'lens';
  const face = o.mask || C.skin, H = AT.head[1], Hz = AT.head[2];
  // the operator: a broad, heavy-set man in a loose combat shirt and trousers
  const BX = oper ? 1.1 : 1, BZ = oper ? 1.12 : 1, LIMB = oper ? 1.16 : 1, LEG = oper ? 1.13 : 1;

  // ---- trunk ----
  S.loft(fill([
    [0, 0.885, 0.005, 0.15, 0.1, 'hips', C.pants, C.pc, { e: 2.4 }],
    [0, 0.94, 0.008, 0.178, 0.128, 'hips', C.pants, C.pc, { e: 2.4 }],
    [0, 1.0, 0.006, 0.18, 0.128, 'hips', C.pants, C.pc, { e: 2.4 }],
    [0, 1.055, 0, 0.17, 0.118, mix('hips', 'torso', 0.2), C.pants, C.pc, { e: 2.4 }],
    [0, 1.075, 0, 0.17, 0.116, mix('hips', 'torso', 0.4), C.shirt, C.sc, { e: 2.4 }],
    [0, 1.15, 0, 0.166, 0.113, mix('hips', 'torso', 0.75), C.shirt, C.sc, { e: 2.4 }],
    [0, 1.25, 0, 0.18, 0.12, 'torso', C.shirt, C.sc, { e: 2.4 }],
    [0, 1.38, 0.002, 0.2, 0.13, 'torso', C.shirt, C.sc, { e: 2.4 }],
    [0, 1.48, 0.006, 0.205, 0.125, 'torso', C.shirt, C.sc, { e: 2.3 }],
    [0, 1.545, 0.012, 0.195, 0.104, 'torso', C.shirt, C.sc, { e: 2.1 }],
    [0, 1.59, 0.016, 0.145, 0.082, 'torso', C.shirt, C.sc],
    [0, 1.62, 0.014, 0.088, 0.072, 'torso', C.shirt, C.sc],
    [0, 1.6204, 0.014, 0.087, 0.071, 'torso', face], [0, 1.635, 0.012, 0.066, 0.064, mix('torso', 'head', 0.3), face],
  ], BX, BZ, 1.58), { seg: fine ? 24 : 8, cap1: false });

  // ---- head ----
  headMesh(S, o, { H, Hz, fine, skin: C.skin, hair: C.hair, oper });

  // ---- arms ----
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R', sh = 'sh' + n, el = 'el' + n, ha = 'ha' + n, x = s * (oper ? 0.222 : 0.215), z = 0.01;
    S.loft(fill([
      [x - s * 0.085, 1.548, z, 0.02, 0.06, 'torso', C.shirt, C.sc],
      [x - s * 0.045, 1.566, z, 0.05, 0.072, mix('torso', sh, 0.35), C.shirt, C.sc, { dy: (c, t) => -s * t * 0.03 }],
      [x - s * 0.005, 1.556, z, 0.074, 0.08, mix('torso', sh, 0.65), C.shirt, C.sc, { dy: (c, t) => -s * t * 0.045 }],
      [x + s * 0.016, 1.51, z, 0.074, 0.081, mix('torso', sh, 0.85), C.shirt, C.sc, { dy: (c, t) => -s * t * 0.03 }],
      [x + s * 0.014, 1.45, z, 0.067, 0.075, sh, C.shirt, C.sc],
      [x + s * 0.01, 1.37, z, 0.061, 0.066, sh, C.shirt, C.sc],
      [x + s * 0.004, 1.285, z, 0.053, 0.057, sh, C.shirt, C.sc],
      [x, 1.24, z + 0.004, 0.05, 0.055, mix(sh, el, 0.25), C.shirt, C.sc],
      [x, 1.205, z + 0.006, 0.05, 0.055, mix(sh, el, 0.6), C.shirt, C.sc],
      [x, 1.16, z, 0.0525, 0.054, el, C.shirt, C.sc],
      [x, 1.09, z, 0.049, 0.051, el, C.shirt, C.sc],
      [x, 1.02, z, 0.041, 0.044, el, C.shirt, C.sc],
      [x, 0.985, z, 0.0385 * (oper ? 1.25 : 1), 0.042 * (oper ? 1.25 : 1), el, C.shirt, C.sc, { k: 0.8 }], // a loose cuff
      [x, 0.9846, z, 0.0368, 0.0408, el, C.shirt, C.sc], // (its hem turns in: the cloth ends here, it does not fade into the hand)
      [x, 0.984, z, 0.036, 0.04, el, C.glove],
      [x, 0.95, z, 0.034, 0.038, mix(el, ha, 0.3), C.glove],
      [x, 0.925, z, 0.03, 0.034, ha, C.glove],
    ], LIMB, LIMB, 0.99), { seg: fine ? 14 : 6, cap0: false });
    const right = s > 0, w = [(right ? -1 : 1) * WRIST[0] * HAND_SIZE, WRIST[1] * HAND_SIZE, WRIST[2] * HAND_SIZE];
    // in the bind pose a hand keeps the orientation of the thing it grips, see CharacterModel.gripHand
    handPart(S, right ? 'fiR' : ha, { glove: C.glove, pad: C.pad, bare: C.glove === C.skin, round: true, right, trigger: right, scale: HAND_SIZE, at: [AT[ha][0] - w[0], AT[ha][1] - w[1], AT[ha][2] - w[2]], fine });
    if (fine) {
      if (!o.light) S.chunk(0.055, 0.075, 0.02, x, 1.2, z + 0.06, oper ? '#57523d' : C.knee, mix(sh, el, 0.55), { cut: 0.3 }); // elbow pad
      if (oper) {
        S.chunk(0.014, 0.085, 0.075, x + s * 0.083, 1.43, z, '#d8d0b6', sh, { cam: 0.8 });
        S.box(0.004, 0.036, 0.055, x + s * 0.0915, 1.437, z, '#39402f', sh); // patch
        if (!o.light) S.loft([[x, 1.012, z, 0.0435, 0.047, el, C.strap], [x, 0.99, z, 0.042, 0.046, el, C.strap]], { seg: 10 });
        if (!right && !o.light) S.chunk(0.04, 0.02, 0.04, x - s * -0.04, 0.998, z, '#151716', el, { cut: 0.25, rz: Math.PI / 2 }); // watch
      } else {
        S.box(0.006, 0.05, 0.065, x + s * 0.083, 1.45, z, o.band || '#6e2a24', sh); // Corvane arm patch
        // a pocket with its flap on the upper sleeve, the shoulder seam, and the cuff's tab
        S.chunk(0.06, 0.075, 0.016, x + s * 0.03, 1.39, z - 0.066, C.shirt, sh, { cam: C.sc, cut: 0.3, ry: s * -0.35 });
        S.chunk(0.064, 0.022, 0.02, x + s * 0.03, 1.425, z - 0.068, C.shirt, sh, { cam: C.sc, cut: 0.35, ry: s * -0.35, shade: 0.6 });
        S.loft([[x + s * 0.012, 1.525, z, 0.077, 0.083, mix('torso', sh, 0.8), C.strap], [x + s * 0.013, 1.517, z, 0.0765, 0.0825, mix('torso', sh, 0.85), C.strap]], { seg: 12 });
        S.chunk(0.02, 0.03, 0.012, x + s * 0.03, 0.99, z - 0.04, C.shirt, el, { cam: C.sc, cut: 0.3 });
      }
    }
  }

  // ---- legs and boots ----
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R', hp = 'hp' + n, kn = 'kn' + n, an = 'an' + n, x = s * (oper ? 0.104 : 0.1);
    S.loft(fill([
      [x - s * 0.012, 0.985, 0.01, 0.07, 0.11, 'hips', C.pants, C.pc, { e: 2.3 }],
      [x - s * 0.004, 0.92, 0.006, 0.089, 0.12, mix('hips', hp, 0.4), C.pants, C.pc, { e: 2.2 }],
      [x, 0.855, 0.004, 0.094, 0.115, mix('hips', hp, 0.85), C.pants, C.pc],
      [x, 0.76, 0.002, 0.089, 0.1, hp, C.pants, C.pc],
      [x, 0.65, 0, 0.079, 0.087, hp, C.pants, C.pc],
      [x, 0.56, -0.002, 0.07, 0.077, hp, C.pants, C.pc],
      [x, 0.515, -0.004, 0.067, 0.074, mix(hp, kn, 0.3), C.pants, C.pc],
      [x, 0.475, -0.002, 0.066, 0.072, mix(hp, kn, 0.7), C.pants, C.pc],
      [x, 0.42, 0.008, 0.066, 0.073, kn, C.pants, C.pc],
      [x, 0.34, 0.014, 0.065, 0.074, kn, C.pants, C.pc],
      [x, 0.26, 0.011, 0.062, 0.068, kn, C.pants, C.pc],
      [x, 0.222, 0.008, 0.064, 0.069, kn, C.pants, C.pc, { k: 0.85 }], // (trouser legs bloused over the boots)
      [x, 0.214, 0.008, 0.052, 0.06, kn, C.boot],
      [x, 0.15, 0.008, 0.049, 0.058, kn, C.boot],
      [x, 0.105, 0.004, 0.049, 0.06, mix(kn, an, 0.5), C.boot],
      [x, 0.075, -0.004, 0.048, 0.07, an, C.boot],
      [x, 0.04, -0.02, 0.046, 0.085, an, C.boot],
    ], LEG, LEG, 0.213), { seg: fine ? 15 : 6, cap0: false });
    // boot: from the heel to the toe, then the sole under it
    const st = (z, w, y, h, c = C.boot) => [x, y, z, w, h, an, c, 0, { e: 2.6 }];
    S.loft([st(0.075, 0.028, 0.06, 0.035), st(0.06, 0.041, 0.065, 0.05), st(0.0, 0.044, 0.068, 0.053), st(-0.06, 0.047, 0.062, 0.046), st(-0.12, 0.051, 0.052, 0.037), st(-0.17, 0.049, 0.046, 0.032), st(-0.2, 0.039, 0.042, 0.026), st(-0.212, 0.02, 0.038, 0.016)], { seg: fine ? 14 : 6, along: 'z' });
    S.loft([st(0.082, 0.03, 0.013, 0.013, C.sole), st(0.06, 0.045, 0.013, 0.014, C.sole), st(-0.02, 0.043, 0.014, 0.014, C.sole), st(-0.11, 0.055, 0.014, 0.014, C.sole), st(-0.18, 0.051, 0.014, 0.014, C.sole), st(-0.216, 0.026, 0.017, 0.012, C.sole)], { seg: 6, along: 'z' });
    if (fine) {
      for (let i = 0; i < 4; i++) S.box(0.05, 0.006, 0.012, x, 0.107 + i * 0.026, -0.052 + (i === 0 ? -0.012 : 0), '#3a342a', i < 1 ? an : kn); // laces
      // knee pad, following both bones
      if (!o.light) S.loft([[x, 0.555, -0.012, 0.05, 0.068, hp, C.knee], [x, 0.53, -0.016, 0.06, 0.078, mix(hp, kn, 0.3), C.knee], [x, 0.49, -0.018, 0.064, 0.084, mix(hp, kn, 0.55), C.knee, 0, { k: 1.12 }], [x, 0.45, -0.016, 0.06, 0.078, mix(hp, kn, 0.85), C.knee], [x, 0.42, -0.01, 0.052, 0.07, kn, C.knee]], { seg: 6, from: 0.3, to: 0.7 });
      if (!o.light) S.loft([[x, 0.538, 0, 0.074, 0.08, hp, C.strap], [x, 0.524, 0, 0.0735, 0.079, hp, C.strap]], { seg: 10 });
      if (!o.light) S.loft([[x, 0.434, 0.008, 0.07, 0.077, kn, C.strap], [x, 0.42, 0.009, 0.07, 0.0775, kn, C.strap]], { seg: 10 });
      S.chunk(0.04, 0.14, 0.125, x + s * 0.083, 0.685, 0.004, C.pants, hp, { cam: C.pc, cut: 0.3 }); // cargo pocket
      S.chunk(0.046, 0.035, 0.13, x + s * 0.084, 0.755, 0.004, C.pants, hp, { cam: C.pc, cut: 0.25 });
      if (!oper) {
        for (const y of [0.6, 0.36]) S.loft([[x, y, 0.0, 0.0745, 0.081, y > 0.5 ? hp : kn, C.pants, C.pc, { k: 0.78 }], [x, y - 0.006, 0.0, 0.0745, 0.081, y > 0.5 ? hp : kn, C.pants, C.pc, { k: 0.78 }]], { seg: 12, from: 0.25, to: 0.75 }); // the knee's reinforcing seams
        S.chunk(0.1, 0.11, 0.016, x * 0.9, 0.93, 0.128, C.pants, mix('hips', hp, 0.4), { cam: C.pc, cut: 0.3, rx: -0.12 }); // back pocket
        S.chunk(0.1, 0.022, 0.02, x * 0.9, 0.985, 0.13, C.pants, mix('hips', hp, 0.4), { cam: C.pc, cut: 0.3, rx: -0.12, shade: 0.6 });
        // boots: toe cap, heel counter, pull tab, lugs along the sole
        S.chunk(0.09, 0.05, 0.07, x, 0.04, -0.175, C.boot, an, { cut: 0.4, shade: 0.5 });
        S.chunk(0.085, 0.06, 0.03, x, 0.05, 0.072, C.boot, an, { cut: 0.4 });
        S.chunk(0.025, 0.04, 0.012, x, 0.225, 0.066, C.sole, kn, { cut: 0.3 });
        for (let i = 0; i < 5; i++) for (const e of [-1, 1]) S.box(0.012, 0.01, 0.02, x + e * 0.045, 0.006, -0.18 + i * 0.06, C.sole, an);
      }
    }
  }

  // ---- plate carrier (none for prisoners and civilians) ----
  if (!o.civ && !o.light) { // (light: a soldier who has taken it all off, helmet, vest and pack)
  const k = heavy ? 1.13 : oper ? 1.1 : 1;
  S.loft([
    [0, 1.165, 0, 0.188 * k, 0.142 * k, mix('hips', 'torso', 0.75), C.vest, C.vc, { e: 2.8 }],
    [0, 1.18, 0, 0.199 * k, 0.15 * k, mix('hips', 'torso', 0.85), C.vest, C.vc, { e: 2.8 }],
    [0, 1.31, 0, 0.207 * k, 0.153 * k, 'torso', C.vest, C.vc, { e: 2.8 }],
    [0, 1.33, 0, 0.196, 0.15 * k, 'torso', C.vest, C.vc, { e: 2.8 }],
    [0, 1.42, 0.002, 0.16, 0.146 * k, 'torso', C.vest, C.vc, { e: 3 }],
    [0, 1.5, 0.004, 0.14, 0.134 * k, 'torso', C.vest, C.vc, { e: 3 }],
    [0, 1.512, 0.004, 0.13, 0.122 * k, 'torso', C.vest, C.vc, { e: 3 }],
  ], { seg: fine ? 16 : 8, cap0: false, cap1: false });
  // plates in their bags, front and back
  S.chunk(0.265 * k, 0.315, 0.05 * k, 0, 1.335, -0.153 * k, C.vest, 'torso', { cam: C.vc, cut: 0.4, rx: 0.04, top: 0.86 });
  S.chunk(0.275 * k, 0.335, 0.05 * k, 0, 1.34, 0.155 * k, C.vest, 'torso', { cam: C.vc, cut: 0.4, rx: -0.03, top: 0.86 });
  for (const s of [-1, 1]) { // shoulder straps, over the top from plate to plate
    const p = [[-0.135, 1.48], [-0.1, 1.552], [-0.03, 1.606], [0.05, 1.608], [0.112, 1.555], [0.14, 1.48]];
    for (let i = 0; i < 5; i++) { const [z0, y0] = p[i], [z1, y1] = p[i + 1]; S.chunk(0.068, 0.028, Math.hypot(z1 - z0, y1 - y0) + 0.018, s * 0.115, (y0 + y1) / 2, (z0 + z1) / 2, i === 0 || i === 4 ? C.strap : C.vest, 'torso', { cam: i === 0 || i === 4 ? 0 : C.vc, rx: -Math.atan2(y1 - y0, z1 - z0), cut: 0.25, shade: 0 }); }
  }
  // magazine pouches: three, the tops of the magazines showing
  const fz = -0.153 * k - 0.028 * k;
  for (const i of [-1, 0, 1]) {
    S.chunk(0.078, 0.135, 0.046, i * 0.086, 1.245, fz - 0.02, C.pouch, 'torso', { cam: C.poc, cut: 0.25 });
    if (fine) { S.chunk(0.06, 0.06, 0.026, i * 0.086, 1.325, fz - 0.018, C.black, 'torso', { cut: 0.2 }); S.box(0.05, 0.012, 0.004, i * 0.086, 1.302, fz - 0.044, C.strap, 'torso'); S.box(0.014, 0.05, 0.005, i * 0.086, 1.325, fz - 0.033, C.web, 'torso'); }
  }
  // cummerbund and side pouches
  for (const s of [-1, 1]) S.chunk(0.04, 0.12, 0.125, s * 0.218 * k, 1.235, 0.01, C.pouch, 'torso', { cam: C.poc, cut: 0.3 });
  if (fine) {
    S.chunk(0.165, 0.075, 0.03, 0, 1.43, fz + 0.004, C.pouch, 'torso', { cam: C.poc, cut: 0.25, rx: 0.06 }); // admin pouch
    S.box(0.08, 0.034, 0.004, 0.03, 1.436, fz - 0.013, oper ? '#3b4130' : '#26272a', 'torso', { rx: 0.06 });
    for (let i = 0; i < 3; i++) S.box(0.24 * k, 0.012, 0.004, 0, 1.4 - i * 0.034, fz + 0.0, C.web, 'torso');
    for (let i = 0; i < 4; i++) S.box(0.23 * k, 0.014, 0.004, 0, 1.45 - i * 0.05, 0.181 * k, C.web, 'torso');
    // radio with its press-to-talk lead and whip aerial
    S.chunk(0.058, 0.13, 0.042, -0.155, 1.385, -0.145, C.pouch, 'torso', { cam: C.poc, ry: 0.5, cut: 0.2 });
    S.chunk(0.045, 0.05, 0.03, -0.155, 1.468, -0.145, C.black, 'torso', { ry: 0.5 });
    S.bar([-0.168, 1.49, -0.14], [-0.2, 1.67, -0.09], 0.006, 0.004, C.black, 'torso', { seg: 4 });
    S.chunk(0.03, 0.036, 0.02, 0.112, 1.475, -0.155, C.black, 'torso'); // light on the other strap
    S.bar([0.112, 1.49, -0.152], [0.07, 1.6, -0.06], 0.005, 0.005, C.black, 'torso', { seg: 4 });
  }
  if (fine && !oper) {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) S.box(0.006, 0.012, 0.12, s * (0.218 * k + 0.021), 1.205 + i * 0.03, 0.01, C.web, 'torso'); // webbing on the side pouches
    for (const i of [0, 1]) { // two grenade pouches on the left, the fuzes showing
      S.chunk(0.05, 0.065, 0.045, -0.155 - i * 0.055, 1.16, fz - 0.005, C.pouch, 'torso', { cam: C.poc, cut: 0.35 });
      S.add(new THREE.SphereGeometry(0.02, 8, 6), '#3d4233', 'torso', { m: new THREE.Matrix4().makeTranslation(-0.155 - i * 0.055, 1.205, fz - 0.005) });
      S.box(0.008, 0.03, 0.006, -0.145 - i * 0.055, 1.22, fz - 0.024, '#7d7a6a', 'torso');
    }
    S.chunk(0.032, 0.12, 0.016, 0.105, 1.41, fz - 0.002, C.black, 'torso', { cut: 0.3, rz: 0.1 }); // knife upside down on the strap
    S.bar([0.108, 1.35, fz - 0.004], [0.112, 1.29, fz - 0.006], 0.011, 0.012, '#2c2a26', 'torso', { seg: 6 });
    S.chunk(0.09, 0.07, 0.04, -0.06, 1.445, fz - 0.004, C.pouch, 'torso', { cam: C.poc, cut: 0.3 }); // medical pouch
    S.box(0.026, 0.008, 0.004, -0.06, 1.448, fz - 0.026, '#9c2a22', 'torso'); S.box(0.008, 0.026, 0.004, -0.06, 1.448, fz - 0.026, '#9c2a22', 'torso');
    S.box(0.1, 0.022, 0.004, 0.06, 1.475, fz - 0.01, '#3a3a30', 'torso'); // name tape
    // a canteen and its cup on the right hip, a rolled dump pouch on the left
    S.add(new THREE.CylinderGeometry(0.048, 0.048, 0.15, 12), '#3e4434', 'hips', { m: new THREE.Matrix4().makeScale(1, 1, 0.62).setPosition(0.175, 0.98, 0.085) });
    S.add(new THREE.CylinderGeometry(0.013, 0.013, 0.02, 8), C.black, 'hips', { m: new THREE.Matrix4().makeTranslation(0.175, 1.065, 0.085) });
    S.chunk(0.1, 0.03, 0.06, 0.175, 0.905, 0.085, C.strap, 'hips', { cut: 0.3 });
    S.chunk(0.11, 0.09, 0.05, -0.17, 0.98, 0.09, C.pouch, 'hips', { cam: C.poc, cut: 0.45, ry: 0.5 });
    for (let i = 0; i < 6; i++) { const a = -2.4 + i * 0.95; S.box(0.014, 0.05, 0.01, Math.sin(a) * 0.196, 1.045, Math.cos(a) * 0.144 + 0.004, C.belt, 'hips', { ry: a }); } // belt loops
  }
  // belt with its pouches, and a holster on the thigh
  S.loft([[0, 1.02, 0.004, 0.188, 0.136, 'hips', C.belt, 0, { e: 2.6 }], [0, 1.025, 0.004, 0.195, 0.142, 'hips', C.belt, 0, { e: 2.6 }], [0, 1.064, 0.002, 0.192, 0.139, mix('hips', 'torso', 0.15), C.belt, 0, { e: 2.6 }], [0, 1.07, 0.002, 0.182, 0.13, mix('hips', 'torso', 0.15), C.belt, 0, { e: 2.6 }]], { seg: fine ? 14 : 8 });
  S.chunk(0.1, 0.1, 0.05, -0.115, 1.015, 0.15, C.pouch, 'hips', { cam: C.poc, cut: 0.35, ry: -0.4 });
  S.chunk(0.12, 0.075, 0.055, 0.07, 1.03, 0.155, C.pouch, 'hips', { cam: C.poc, cut: 0.35, ry: 0.2 });
  if (fine) {
    S.box(0.045, 0.034, 0.008, 0, 1.044, -0.142, '#23241f', 'hips');
    for (const x of [-0.14, -0.085]) S.chunk(0.042, 0.085, 0.034, x, 1.03, -0.14 + Math.abs(x) * 0.22, C.pouch, 'hips', { cam: C.poc, ry: -0.35, cut: 0.25 });
    // holster
    S.chunk(0.036, 0.15, 0.075, 0.21, 0.865, 0.0, C.black, 'hpR', { cut: 0.25, rz: 0.05, rx: -0.12, top: 1.1 });
    S.chunk(0.026, 0.07, 0.04, 0.213, 0.95, 0.028, '#2a2b2a', 'hpR', { rx: -0.35, cut: 0.2 });
    S.loft([[0.1, 0.83, 0.004, 0.099, 0.119, 'hpR', C.strap], [0.1, 0.806, 0.003, 0.098, 0.117, 'hpR', C.strap]], { seg: 10 });
    S.chunk(0.02, 0.12, 0.03, 0.2, 0.985, 0.004, C.strap, mix('hips', 'hpR', 0.5));
  }

  }
  if (oper) {
    // (a diver has his cylinder there instead)
    // special-forces assault pack (Crye style): a slim, tall main bag riding high and tight on the back,
    // a zip-on front panel of laser-cut webbing, side compression straps and a grab handle on top
    if (o.dive) scuba(S, { H, Hz, fine });
    else if (!o.light) {
    const PK = '#cfc6a8', PD = '#c3b998', WB = '#4a4c3a';
    S.chunk(0.3, 0.42, 0.14, 0, 1.33, 0.238, PK, 'torso', { cam: 0.9, cut: 0.3, top: 0.88 }); // main bag
    S.chunk(0.262, 0.07, 0.13, 0, 1.55, 0.235, PD, 'torso', { cam: 0.9, cut: 0.5 }); // rounded top
    S.chunk(0.24, 0.27, 0.045, 0, 1.3, 0.324, PK, 'torso', { cam: 0.9, cut: 0.4, top: 0.92 }); // front panel
    S.chunk(0.27, 0.05, 0.12, 0, 1.13, 0.236, PD, 'torso', { cam: 0.9, cut: 0.45 }); // reinforced base
    S.chunk(0.1, 0.018, 0.028, 0, 1.592, 0.223, WB, 'torso', { cut: 0.4 }); // grab handle
    for (const s of [-1, 1]) {
      S.chunk(0.05, 0.022, 0.15, s * 0.098, 1.555, 0.115, C.strap, 'torso', { cut: 0.4, rx: -0.5 }); // shoulder straps, curving down over the shoulders
      for (const y of [1.22, 1.42]) { // compression straps and their buckles
        S.box(0.006, 0.022, 0.13, s * 0.151, y, 0.238, WB, 'torso');
        S.chunk(0.01, 0.03, 0.026, s * 0.154, y, 0.288, C.black, 'torso', { cut: 0.3 });
      }
    }
    if (fine) {
      for (let r = 0; r < 5; r++) for (const x of [-0.075, -0.025, 0.025, 0.075]) S.box(0.036, 0.007, 0.003, x, 1.2 + r * 0.04, 0.347, '#3b3d30', 'torso'); // laser-cut slots
      S.box(0.26, 0.006, 0.004, 0, 1.508, 0.309, '#2b2c27', 'torso'); // zip
      for (const x of [-0.11, 0.11]) S.chunk(0.012, 0.03, 0.006, x, 1.49, 0.312, '#2b2c27', 'torso', { cut: 0.3 });
      S.box(0.085, 0.05, 0.004, 0, 1.4, 0.348, '#5d5b46', 'torso'); // velcro patch
      S.bar([0.1, 1.5, 0.2], [0.14, 1.58, 0.06], 0.011, 0.011, '#3b3a2e', 'torso'); S.bar([0.14, 1.58, 0.06], [0.145, 1.44, -0.135], 0.011, 0.009, '#3b3a2e', 'torso'); // drinking tube
      S.bar([-0.11, 1.5, 0.24], [-0.12, 1.84, 0.29], 0.007, 0.004, C.black, 'torso', { seg: 5 }); // radio whip
    }
    }
    // shemagh wrapped round the neck
    if (o.light) { // his shirt open at the neck over a t-shirt: its collar folded over, the buttoned front, two pockets, the belt
      const TEE = '#6f6650'; S.of[TEE] = 'cloth';
      S.loft([[0, 1.6, 0.012, 0.098, 0.088, 'torso', TEE], [0, 1.632, 0.012, 0.079, 0.077, 'torso', TEE, 0, { dy: (c) => 0.012 * c }], [0, 1.638, 0.012, 0.075, 0.073, 'torso', TEE, 0, { dy: (c) => 0.012 * c }], [0, 1.632, 0.012, 0.069, 0.067, 'torso', TEE, 0, { k: 0.7, dy: (c) => 0.012 * c }]], { seg: fine ? 20 : 8, cap0: false, cap1: false });
      const open = (c) => 0.03 * c - 0.006; S.loft([[0, 1.6, 0.012, 0.1, 0.094, 'torso', C.shirt, C.sc, { k: 0.7, dy: open }], [0, 1.645, 0.014, 0.089, 0.088, 'torso', C.shirt, C.sc, { k: 0.8, dy: open }], [0, 1.652, 0.014, 0.0935, 0.093, 'torso', C.shirt, C.sc, { dy: open }], [0, 1.645, 0.014, 0.0985, 0.0985, 'torso', C.shirt, C.sc, { dy: open }], [0, 1.598, 0.014, 0.132, 0.112, 'torso', C.shirt, C.sc, { dy: (c) => 0.03 * c - 0.02 }]], { seg: fine ? 22 : 8, from: -0.41, to: 0.41, cap0: false, cap1: false });
      if (fine) {
        S.chunk(0.034, 0.4, 0.01, 0, 1.33, -0.1405, C.shirt, 'torso', { cam: C.sc, cut: 0.3, shade: 0, rx: 0.035 }); for (let i = 0; i < 4; i++) S.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 8), '#4a4334', 'torso', { m: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 1.2 + i * 0.085, -0.1425 - i * 0.003) });
        for (const s of [-1, 1]) { S.chunk(0.105, 0.115, 0.014, s * 0.095, 1.405, -0.139, C.shirt, 'torso', { cam: C.sc, cut: 0.35, ry: s * -0.12 }); S.chunk(0.11, 0.036, 0.016, s * 0.095, 1.455, -0.1425, C.shirt, 'torso', { cam: C.sc, cut: 0.35, ry: s * -0.12, rx: 0.05 }); }
      }
    }
    const [sc, sd] = o.scarf || ['#7d7657', '#69634a'];
    if (!o.light) S.loft([
      [0, 1.565, 0.006, 0.13, 0.118, 'torso', sd, 0.5], [0, 1.588, 0.0, 0.125, 0.122, 'torso', sc, 0.5, { dy: (c) => 0.014 * c }], [0, 1.612, 0.0, 0.108, 0.108, 'torso', sd, 0.5, { dy: (c, t) => 0.012 * c + 0.006 * Math.sin(t * 4) }],
      [0, 1.628, 0.0, 0.1, 0.104, mix('torso', 'head', 0.25), sc, 0.5, { dy: (c) => 0.014 * c }], [0, 1.65, 0.002, 0.09, 0.094, mix('torso', 'head', 0.4), sc, 0.5, { dy: (c) => 0.016 * c }], [0, 1.655, 0.004, 0.074, 0.078, mix('torso', 'head', 0.5), sd, 0.5, { dy: (c) => 0.016 * c }],
    ], { seg: fine ? 14 : 8, cap0: false, cap1: false });
    if (!o.dive && !o.light) S.chunk(0.13, 0.11, 0.03, 0.01, 1.548, -0.125, sc, 'torso', { cam: 0.5, cut: 0.4, rx: 0.5, rz: 0.12, top: 1.15 });
    if (fine && !o.dive && !o.light) S.chunk(0.05, 0.1, 0.02, 0.05, 1.5, -0.168, sd, 'torso', { cam: 0.5, rz: 0.25, rx: 0.12, top: 1.3 });
    if (!o.light) helmet(S, { H, Hz, fine, shell: o.shell || '#e2d9bd', cam: o.shellCam ?? 0.85, rail: '#3b3a31', highCut: true, ears: '#54563f', trim: true, mic: !o.dive });
  } else if (o.helmet) {
    helmet(S, { H, Hz, fine, shell: o.helmet, cam: 0.5, rail: '#24262a', ears: '#26282a', goggles: true });
  } else if (o.cap) {
    S.loft([[0, H + 0.222, Hz + 0.002, 0.09, 0.114, 'head', o.cap, 0.6], [0, H + 0.262, Hz + 0.004, 0.092, 0.115, 'head', o.cap, 0.6], [0, H + 0.308, Hz + 0.008, 0.083, 0.1, 'head', o.cap, 0.6], [0, H + 0.335, Hz + 0.01, 0.05, 0.06, 'head', o.cap, 0.6], [0, H + 0.342, Hz + 0.01, 0.01, 0.01, 'head', o.cap, 0.6]], { seg: fine ? 14 : 8, cap0: false });
    S.chunk(0.13, 0.012, 0.085, 0, H + 0.23, Hz - 0.14, o.cap, 'head', { cam: 0.6, rx: 0.16, cut: 0.4 });
    for (const s of [-1, 1]) { S.add(new THREE.CylinderGeometry(0.04, 0.034, 0.035, fine ? 10 : 6), '#2a2c27', 'head', { m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.098, H + 0.18, Hz + 0.012) }); }
    S.bar([-0.1, H + 0.2, Hz + 0.012], [-0.07, H + 0.325, Hz + 0.012], 0.009, 0.009, '#1f211f', 'head', { seg: 4 }); S.bar([0.1, H + 0.2, Hz + 0.012], [0.07, H + 0.325, Hz + 0.012], 0.009, 0.009, '#1f211f', 'head', { seg: 4 }); S.bar([-0.07, H + 0.325, Hz + 0.012], [0.07, H + 0.325, Hz + 0.012], 0.009, 0.009, '#1f211f', 'head', { seg: 4 });
  } else if (o.beret) {
    beret(S, o.beret, H, Hz, fine);
    if (fine) S.chunk(0.03, 0.034, 0.008, -0.04, H + 0.272, Hz - 0.112, '#b79a4a', 'head', { ry: 0.3 });
  }
  if (!oper) {
    // rucksack, or just a radio pack (not on prisoners and civilians: theirs were taken off them)
    if (!o.civ && !fine) S.chunk(0.24, 0.3, 0.11, 0, 1.34, 0.23, C.pouch, 'torso', { cam: C.poc, cut: 0.35, top: 0.88 });
    if (fine && !o.civ) {
      // a patrol pack: main bag, its lid, side and front pockets, compression straps with buckles, a rolled
      // sleeping mat strapped on top, and the shoulder straps coming over
      const P = C.pouch, Q = C.poc;
      S.chunk(0.26, 0.32, 0.12, 0, 1.33, 0.235, P, 'torso', { cam: Q, cut: 0.3, top: 0.9 });
      S.chunk(0.27, 0.07, 0.145, 0, 1.495, 0.238, P, 'torso', { cam: Q, cut: 0.45, rx: -0.08 });
      S.chunk(0.19, 0.14, 0.05, 0, 1.25, 0.315, P, 'torso', { cam: Q, cut: 0.35 });
      for (const e of [-1, 1]) {
        S.chunk(0.05, 0.17, 0.09, e * 0.155, 1.28, 0.24, P, 'torso', { cam: Q, cut: 0.4 });
        S.box(0.016, 0.2, 0.004, e * 0.07, 1.33, 0.297, C.web, 'torso');
        S.chunk(0.026, 0.02, 0.012, e * 0.07, 1.215, 0.343, C.black, 'torso', { cut: 0.3 });
        S.chunk(0.05, 0.022, 0.15, e * 0.098, 1.552, 0.115, C.strap, 'torso', { cut: 0.4, rx: -0.5 });
        S.loft([[e * 0.11, 1.585, 0.24, 0.058, 0.058, 'torso', C.strap], [e * 0.1, 1.585, 0.24, 0.058, 0.058, 'torso', C.strap]].map((r) => [r[0], r[1], r[2], 0.006, 0.058, ...r.slice(5)]), { seg: 10 });
      }
      S.add(new THREE.CylinderGeometry(0.052, 0.052, 0.3, 14), '#4b5140', 'torso', { m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 1.585, 0.24) });
      for (const e of [-1, 1]) S.add(new THREE.CylinderGeometry(0.044, 0.044, 0.004, 14), '#3c4133', 'torso', { m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(e * 0.151, 1.585, 0.24) });
    }
    S.loft([[0, 1.6, 0.004, 0.098, 0.094, 'torso', C.shirt, C.sc, { k: 0.85 }], [0, 1.655, 0.006, 0.083, 0.084, mix('torso', 'head', 0.4), C.shirt, C.sc, { k: 0.85 }]], { seg: fine ? 12 : 7, cap0: false, cap1: false }); // collar
    if (heavy) {
      for (const s of [-1, 1]) { const b = s < 0 ? 'shL' : 'shR'; S.chunk(0.07, 0.15, 0.17, s * 0.287, 1.49, 0.01, C.vest, b, { cut: 0.4, rz: s * 0.12, top: 0.8 }); }
      S.loft([[0, 1.53, 0.004, 0.15, 0.135, 'torso', C.vest], [0, 1.58, 0.004, 0.152, 0.137, 'torso', C.vest], [0, 1.64, 0.004, 0.135, 0.125, 'torso', C.vest], [0, 1.645, 0.004, 0.115, 0.108, 'torso', '#1a1b1c']], { seg: fine ? 14 : 8, cap0: false, cap1: false });
      S.chunk(0.16, 0.2, 0.035, 0, 0.94, -0.145, C.vest, 'hips', { cut: 0.35, rx: -0.06 });
    }
  }
  return S.geometry();
}

// A head: one skin of points round it, close together over the face, pushed in and out into brow, sockets, nose,
// cheekbones, lips and chin; coloured point by point into skin, beard, stubble or knitted mask. `o.beard`: how much of
// one, 0 to 1. `o.mask`: a balaclava, or with `o.gaiter` a scarf up over the nose. Fighters all wear dark glasses.
const RINGS = [[0, 0.063, 0.063, 0.063, 0], [0.05, 0.061, 0.062, 0.064, -0.004], [0.074, 0.062, 0.068, 0.068, -0.01], [0.09, 0.0655, 0.083, 0.076, -0.013], [0.105, 0.0695, 0.092, 0.081, -0.013], [0.125, 0.0735, 0.095, 0.086, -0.012],
  [0.15, 0.0765, 0.0945, 0.092, -0.009], [0.18, 0.079, 0.096, 0.099, -0.005], [0.205, 0.0805, 0.099, 0.103, -0.002], [0.23, 0.081, 0.102, 0.106, 0], [0.262, 0.0795, 0.1, 0.106, 0.004], [0.295, 0.068, 0.085, 0.092, 0.008], [0.318, 0.045, 0.057, 0.062, 0.01], [0.33, 0.0002, 0.0002, 0.0002, 0.01]]; // (closed at the crown)
const G = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function headMesh(S, o, { H, Hz, fine, skin, hair, oper }) {
  const YS = fine ? [0, 0.03, 0.055, 0.074, 0.084, 0.092, 0.099, 0.106, 0.113, 0.12, 0.126, 0.1305, 0.1345, 0.138, 0.1425, 0.148, 0.154, 0.16, 0.166, 0.173, 0.181, 0.19, 0.199, 0.208, 0.217, 0.227, 0.234, 0.242, 0.252, 0.264, 0.277, 0.29, 0.302, 0.313, 0.322, 0.328, 0.33] : [0, 0.05, 0.085, 0.105, 0.135, 0.16, 0.185, 0.215, 0.25, 0.295, 0.33];
  const N = fine ? 52 : 12, open = o.civ || o.light, base = S.count, R = YS.length, P = [], soft = o.mask ? 0.7 : 1;
  const cs = hex(skin), ch = hex(hair), cm = o.mask ? hex(o.mask) : null, c = new THREE.Color();
  const ring = (y) => { let i = 0; while (i < RINGS.length - 2 && RINGS[i + 1][0] < y) i++; const a = RINGS[i], b = RINGS[i + 1], k = ss(0, 1, (y - a[0]) / (b[0] - a[0])) * 0.4 + 0.6 * (y - a[0]) / (b[0] - a[0]); return a.map((v, j) => v + (b[j] - v) * k); };
  const beard = o.mask ? 0 : o.beard ?? 0.4;
  for (const y of YS) {
    const [, w, front, back, zz] = ring(y);
    for (let i = 0; i <= N; i++) {
      // round the head from the back, the points crowding toward the face
      const u = i / N * 2 - 1, th = Math.PI * (Math.abs(u) ** (fine ? 1.75 : 1)) * Math.sign(u), sn = Math.sin(th), cn = Math.cos(th);
      let yy = y, x = Math.sign(sn) * Math.abs(sn) ** 0.94 * w, z = -(cn > 0 ? front * cn ** 0.9 : back * cn), f = ss(0.15, 0.75, cn); const ax = Math.abs(x);
      if (f > 0) {
        let d = 0;
        d += 0.0055 * G(y, 0.217, 0.009) * (1 - ss(0.04, 0.065, ax)); // the brow
        d -= (open ? 0.0085 : 0.0105) * G(ax, 0.031, 0.014) * G(y, 0.197, 0.0125); // the sockets
        d += 0.0045 * G(ax, 0.047, 0.016) * G(y, 0.172, 0.015); // cheekbones
        d -= 0.004 * G(ax, 0.045, 0.014) * G(y, 0.137, 0.018); // the hollow under them
        const nose = ss(0.215, 0.165, y) * ss(0.146, 0.158, y); // bridge to tip, then back under to the lip
        d += (0.006 + 0.021 * nose) * G(ax, 0, 0.0105 + 0.0035 * nose) * ss(0.225, 0.205, y) * ss(0.146, 0.157, y);
        d += 0.0085 * G(ax, 0.0125, 0.0055) * G(y, 0.1585, 0.0055); // the wings of the nose
        d += 0.0065 * G(ax, 0, 0.03) * G(y, 0.138, 0.017); // the mouth stands out over the teeth
        d += 0.0032 * (1 - ss(0.017, 0.026, ax)) * (G(y, 0.1425, 0.003) + 1.15 * G(y, 0.1305, 0.0036)) - 0.0026 * (1 - ss(0.02, 0.028, ax)) * G(y, 0.1365, 0.0018); // lips
        d -= 0.0035 * G(ax, 0, 0.02) * G(y, 0.121, 0.0045); // under the lower lip
        d += 0.0075 * G(ax, 0, 0.017) * G(y, 0.105, 0.011); // chin
        z -= d * f * soft * (o.mask && y < 0.15 ? 0.6 : 1);
      }
      if (cn < 0.35 && cn > -0.5) x *= 1 + 0.03 * G(y, 0.112, 0.016); // the corner of the jaw
      // what is there: skin, redder on nose, cheeks and lips; hair above; a beard along the jaw and round the mouth
      const line = 0.239 + (open ? 0.006 * ss(0.2, 0.7, cn) + 0.011 * G(ax, 0.052, 0.013) * ss(0, 0.4, cn) + 0.0022 * Math.sin(i * 2.3) : 0) - 0.045 * ss(0.3, 0, cn) - 0.085 * ss(0, -0.45, cn), top = ss(line - (open ? 0.01 : 0.007), line + (open ? 0.01 : 0.007), y), // (the hairline: over the ears, and down to the nape)
        jaw = 0.137 + 0.055 * ss(0.056, 0.078, ax) - 0.012 * G(ax, 0.034, 0.012), lip = (1 - ss(0.016, 0.022, ax)) * ss(0.1265, 0.129, y) * ss(0.147, 0.1445, y);
      let hairy = cn > -0.25 ? ss(jaw + 0.013, jaw - 0.013, y) * ss(0.055, 0.085, y) * (1 - lip) : 0;
      if (cn > 0.2) { // the moustache, and down past the corners of the mouth into the beard: one piece
        const tash = ss(0.1415, 0.1445, y) * (1 - ss(0.152, 0.157, y + 0.28 * Math.max(0, ax - 0.012))) * (1 - ss(0.033, 0.04, ax)), side = ss(0.0205, 0.025, ax) * (1 - ss(0.036, 0.045, ax)) * (1 - ss(0.146, 0.154, y + 0.2 * Math.max(0, ax - 0.026))) * ss(0.09, 0.105, y);
        hairy = Math.max(hairy, tash * (1 - lip), side);
      }
      if (ax < 0.012 && y < 0.127 && y > 0.117) hairy *= 0.6;
      hairy *= beard; let mat = SKIN;
      const red = 0.5 * G(ax, 0, 0.016) * G(y, 0.162, 0.012) + 0.35 * G(ax, 0.045, 0.018) * G(y, 0.165, 0.018) + 1.15 * lip, shade = 1 - 0.32 * G(ax, 0.03, 0.014) * G(y, 0.2, 0.012) - 0.25 * (1 - ss(0.018, 0.026, ax)) * G(y, 0.1365, 0.002) - 0.3 * G(ax, 0.008, 0.004) * G(y, 0.153, 0.003) - 0.25 * ss(0.09, 0.05, y);
      c.copy(cs); c.g *= 1 - 0.22 * red; c.b *= 1 - 0.25 * red; c.multiplyScalar(shade * (1 - 0.3 * hairy)); c.lerp(ch, Math.max(top * 0.95, hairy * 0.72));
      mat = SKIN + 0.4 * Math.min(1, Math.max(hairy, top));
      if (cm && (!o.gaiter ? !(y > 0.183 && y < 0.222 && cn > 0.25) : y < 0.176 + 0.012 * G(ax, 0, 0.012) - 0.02 * ss(0.05, 0.08, ax))) { c.copy(cm).multiplyScalar(0.85 + 0.15 * shade); mat = LAY.knit + 1; if (!o.gaiter && y > 0.176 && y < 0.229) z -= 0.002 * f; }
      if (o.light || o.civ) { const cut = o.cut ?? 1, thick = (0.0015 + 0.0055 * cut) * ss(line, line + 0.03, y) * (1 - 0.2 * ss(0.325, 0.3, y) * (1 - Math.sin(i * 1.7 + y * 60)) / 2), up = ss(0.25, 0.32, y); x *= 1 + thick * 11 * (1 - up); z *= 1 + thick * 9 * (1 - up); yy = y + (thick + 0.004 * cut * ss(0.1, 0.8, cn) * ss(0.327, 0.29, y)) * up; } // (nothing over it: the hair stands off the head)
      z += Hz + zz; P.push(V(x, H + yy, z)); S.pos.push(x, H + yy, z); S.nrm.push(0, 0, 0); S.uv.push(th / Math.PI * 0.27 * UVS, (y + Math.max(0, y - 0.28) * 1.3) * UVS); // (as far apart as they are on the head, so that whiskers are the same size all over)
      S.col.push(c.r, c.g, c.b); S.cam.push(0); S.lay.push(mat); S._w(y < 0.01 ? [['torso', 0.6], ['head', 0.4]] : y < 0.04 ? [['torso', 0.2], ['head', 0.8]] : 'head');
    }
  }
  const nn = P.map(() => V(0, 0, 0)), e1 = V(0, 0, 0), e2 = V(0, 0, 0), W = N + 1;
  const tri = (a, b, d) => { S.idx.push(base + a, base + b, base + d); e1.copy(P[b]).sub(P[a]).cross(e2.copy(P[d]).sub(P[a])); nn[a].add(e1); nn[b].add(e1); nn[d].add(e1); };
  for (let r = 0; r < R - 1; r++) for (let i = 0; i < N; i++) { const a = r * W + i, b = a + W; tri(a, a + 1, b); tri(a + 1, b + 1, b); }
  // (facing outward whichever way round the points run)
  let out = 0; nn.forEach((n, i) => { out += n.x * P[i].x + n.z * (P[i].z - Hz); });
  if (out < 0) { for (let i = S.idx.length - (R - 1) * N * 6; i < S.idx.length; i += 3) { const t = S.idx[i]; S.idx[i] = S.idx[i + 1]; S.idx[i + 1] = t; } for (const n of nn) n.negate(); }
  for (let r = 0; r < R; r++) { nn[r * W].add(nn[r * W + N]); nn[r * W + N].copy(nn[r * W]); }
  nn.forEach((n, i) => { n.normalize(); S.nrm[(base + i) * 3] = n.x; S.nrm[(base + i) * 3 + 1] = n.y; S.nrm[(base + i) * 3 + 2] = n.z; });
  // where the face is at (x, y): from the points about it
  const zAt = (x, y) => { let w = 0, z = 0; for (const q of P) { if (q.z > Hz) continue; const d = (q.x - x) ** 2 + (q.y - H - y) ** 2; if (d > 0.00018) continue; const k = 1 / (d + 2e-6); w += k; z += q.z * k; } return w ? z / w : Hz - 0.09; };
  if (!o.mask || o.gaiter) for (const s of [-1, 1]) { // ears, level with eyes and nose: the shell, the hollow in it, the rolled rim round the back, the lobe
    const at = new THREE.Matrix4().compose(V(s * 0.0815, H + 0.179, Hz + 0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, s * 0.42, 0)), V(1, 1, 1)), put = (g, c, x, y, z, sx, sy, sz) => S.add(g, c, 'head', { m: at.clone().multiply(new THREE.Matrix4().compose(V(s * x, y, z), new THREE.Quaternion(), V(sx, sy, sz))) });
    if (!fine) { put(new THREE.SphereGeometry(1, 5, 4), skin, 0.001, 0, 0, 0.009, 0.029, 0.017); continue; }
    const deep = '#' + hex(skin).clone().multiply(new THREE.Color(0.5, 0.36, 0.33)).getHexString(); S.of[deep] = 'skin';
    put(new THREE.SphereGeometry(1, 12, 9), skin, 0, 0.001, 0.001, 0.0065, 0.028, 0.0165);
    put(new THREE.SphereGeometry(1, 10, 7), deep, 0.0035, 0.001, -0.002, 0.0046, 0.0165, 0.0088);
    const rim = []; for (let i = 0; i <= 14; i++) { const t = -2.05 + i / 14 * 4.5; rim.push(V(0.0055, 0.003 + 0.0262 * Math.cos(t - 0.35), 0.001 + 0.0152 * Math.sin(t - 0.35) * -1)); }
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim.map((q) => V(q.x * s, q.y, -q.z))), 16, 0.0031, 6), skin, 0, 0, 0, 1, 1, 1);
    put(new THREE.SphereGeometry(1, 8, 6), skin, 0.0022, -0.0245, -0.003, 0.005, 0.0085, 0.0078);
    put(new THREE.SphereGeometry(1, 7, 5), skin, 0.004, -0.001, -0.0125, 0.0042, 0.0062, 0.0042); // (the little flap in front)
  }
  if (o.civ || o.light) { // no glasses: eyes, each a ball with its iris and pupil, wet, in two lids with a dark edge of lashes; and brows along the bone
    if (fine) for (const s of [-1, 1]) {
      const R = 0.0123, at = (rx, ry = 0) => new THREE.Matrix4().compose(V(s * 0.0315, H + 0.197, Hz - 0.0762), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), V(1, 1, 1)), eye = at(-Math.PI / 2);
      const part = (r, a, b, c, m) => S.add(new THREE.SphereGeometry(r, 16, 5, 0, Math.PI * 2, a, b - a), c, 'head', { m });
      if (!o.asleep) { part(R, 0, 0.2, '#0c0a09', eye); part(R, 0.2, 0.47, o.eyes || '#4d331f', eye); part(R, 0.47, 1.5, '#b9b1a6', eye); }
      const up = o.asleep ? -0.24 : 0.3, lo = 0.27, L = R + 0.0011; part(L, 0, 1.53, skin, at(up, s * -0.12)); part(L, 0, 1.53, skin, at(Math.PI - lo, s * 0.12));
      S.add(new THREE.TorusGeometry(L * 0.999, 0.0008, 4, 14, 2.5).rotateZ(-Math.PI / 2 - 1.25).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.0005, 0), '#1c130e', 'head', { m: at(up, s * -0.12) });
      const B = [[0.0125, 0.2125, 0.0021], [0.022, 0.2165, 0.0029], [0.034, 0.219, 0.0028], [0.045, 0.2175, 0.0022], [0.0535, 0.2135, 0.001]].map(([x, y, r]) => [s * x, H + y, zAt(s * x, y) + 0.0004, r]);
      for (let i = 0; i < 4; i++) S.bar(B[i], B[i + 1], B[i][3], B[i + 1][3], hair, 'head', { seg: 6 });
    }
  } else if (!o.dive) glasses(S, { H, Hz, fine, tint: oper ? '#10180f' : '#0c0e11' });
}
// Wraparound shooting glasses: two dark lenses in one curve round the face, a frame along the top edge only,
// and arms back to the ears.
function glasses(S, { H, Hz, fine, tint }) {
  const N = fine ? 22 : 8, at = (t, y, out = 0) => { const a = t * 1.32; return V(Math.sin(a) * (0.0855 + out), H + y, Hz - 0.004 - Math.cos(a) ** 0.85 * (0.1165 + out)); };
  const top = (t) => 0.2135 - 0.006 * t * t, low = (t) => { const k = Math.abs(t); return 0.1725 + 0.0215 * ss(0.24, 0.04, k) + 0.026 * ss(0.5, 1, k); };
  const p = [], n = [], ix = [], M = 3;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const t = i / N * 2 - 1, k = j / M, q = at(t, low(t) + (top(t) - low(t)) * k, 0.0022 * Math.sin(k * Math.PI)); p.push(q.x, q.y, q.z); const m = V(q.x, 0, (q.z - Hz) * 0.8).normalize().addScaledVector(V(0, 1, 0), (k - 0.5) * 0.5).normalize(); n.push(m.x, m.y, m.z); }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; ix.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 1, b, b + 1, a + 1); } // both sides
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix);
  S.of[tint] = 'lens'; S.add(g, tint, 'head');
  if (!fine) return;
  const F = '#17181a', bar = (a, b, r = 0.0024, r2 = r) => S.bar(a.toArray(), b.toArray(), r, r2, F, 'head', { seg: 5 });
  for (let i = 0; i < 16; i++) { const t = i / 8 - 1; bar(at(t, top(t) + 0.001, 0.0008), at(t + 0.125, top(t + 0.125) + 0.001, 0.0008), 0.0029); } // the frame
  for (const s of [-1, 1]) {
    bar(at(s, top(1)), V(s * 0.0885, H + 0.198, Hz + 0.012), 0.0034, 0.0026); bar(at(s, low(1)), at(s, top(1)), 0.0022); // hinge and arm
  }
}

// A combat diver's kit, in place of the pack, the glasses and the microphone: one cylinder on a plate, its valve and hoses, the
// regulator in his mouth and a low black mask.
function scuba(S, { H, Hz, fine }) {
  const TANK = '#5a625c', STEEL = '#8f9698', RUB = '#191a1b', BAND = '#2a2c28', GLASS = '#16343c', z = 0.282, seg = fine ? 20 : 8;
  Object.assign(S.of, { [TANK]: 'paint', [STEEL]: 'paint', [RUB]: 'rubber', [BAND]: 'nylon', [GLASS]: 'lens' });
  const cyl = (y, r, c) => [0, y, z, r, r, 'torso', c];
  S.loft([cyl(1.0, 0.07, TANK), cyl(1.01, 0.086, TANK), cyl(1.04, 0.09, TANK), cyl(1.25, 0.09, TANK), cyl(1.45, 0.09, TANK), cyl(1.484, 0.084, TANK), cyl(1.51, 0.068, TANK), cyl(1.528, 0.044, TANK), cyl(1.538, 0.022, TANK)], { seg });
  S.loft([cyl(0.99, 0.08, RUB), cyl(0.996, 0.094, RUB), cyl(1.07, 0.094, RUB), cyl(1.072, 0.09, RUB)], { seg }); // the boot it stands in
  S.chunk(0.2, 0.4, 0.034, 0, 1.31, 0.183, BAND, 'torso', { cut: 0.4 }); // back plate, and the bands round the cylinder
  for (const y of [1.18, 1.4]) { S.loft([cyl(y - 0.022, 0.0935, BAND), cyl(y + 0.022, 0.0935, BAND)], { seg, cap0: false, cap1: false }); S.chunk(0.045, 0.034, 0.014, 0.045, y, z + 0.086, STEEL, 'torso', { cut: 0.3, ry: 0.5 }); for (const s of [-1, 1]) S.chunk(0.014, 0.044, 0.1, s * 0.088, y, 0.235, BAND, 'torso', { cut: 0.3 }); }
  for (const s of [-1, 1]) S.chunk(0.05, 0.022, 0.15, s * 0.098, 1.555, 0.115, BAND, 'torso', { cut: 0.4, rx: -0.5 }); // shoulder straps
  // valve, its knob, and the first stage clamped on it
  S.bar([0, 1.53, z], [0, 1.585, z], 0.017, 0.015, STEEL, 'torso', { seg: 8 }); S.bar([-0.02, 1.566, z], [-0.058, 1.566, z], 0.01, 0.01, STEEL, 'torso', { seg: 6 }); S.bar([-0.056, 1.566, z], [-0.078, 1.566, z], 0.02, 0.018, RUB, 'torso', { seg: 8 });
  S.bar([0, 1.566, z - 0.012], [0, 1.566, z - 0.062], 0.019, 0.017, STEEL, 'torso', { seg: 8 });
  // a hose follows both the back and the head, so it bends as he turns and never comes off
  const hose = (pts, r, w) => {
    const n = fine ? 18 : 6, k = fine ? 6 : 4, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, k), at = S.count; S.add(g, RUB, 'torso');
    if (w) for (let i = 0; i <= n; i++) { const h = Math.round(ss(w[0], w[1], i / n) * 255); for (let j = 0; j <= k; j++) { const v = (at + i * (k + 1) + j) * 4; S.si[v + 1] = S.bones.head; S.sw[v] = 255 - h; S.sw[v + 1] = h; } }
  };
  hose([[0.014, 1.566, z - 0.05], [0.09, 1.612, 0.215], [0.165, 1.635, 0.09], [0.172, 1.64, -0.03], [0.135, H + 0.092, -0.125], [0.075, H + 0.125, -0.158], [0.03, H + 0.134, -0.148]], 0.0085, [0.42, 0.85]); // to the regulator
  hose([[-0.014, 1.566, z - 0.05], [-0.09, 1.605, 0.2], [-0.15, 1.6, 0.07], [-0.158, 1.53, -0.07], [-0.148, 1.43, -0.15]], 0.0075); // to the gauge on his chest
  S.chunk(0.05, 0.075, 0.024, -0.146, 1.4, -0.16, RUB, 'torso', { cut: 0.4, rx: 0.1 });
  // the regulator: mouthpiece, the round second stage with its button, the exhaust below it
  const disc = (r, d, y, zz, c) => S.add(new THREE.CylinderGeometry(r * 0.9, r, d, fine ? 14 : 7), c, 'head', { m: new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, H + y, Hz + zz) });
  S.chunk(0.036, 0.02, 0.03, 0, H + 0.137, Hz - 0.114, RUB, 'head', { cut: 0.4 }); disc(0.034, 0.03, 0.132, -0.139, RUB); disc(0.02, 0.008, 0.132, -0.157, STEEL); S.chunk(0.074, 0.02, 0.028, 0, H + 0.102, Hz - 0.132, RUB, 'head', { cut: 0.45 });
  // the mask: a soft skirt sealed round eyes and nose, one dark pane, the nose pocket, the strap back under the helmet
  const m = (y, a, b, c, o = {}) => [0, H + y, Hz, a, b, 'head', c, 0, { e: 2.7, ...o }];
  S.loft([m(0.153, 0.05, 0.108, RUB), m(0.157, 0.066, 0.131, RUB), m(0.168, 0.075, 0.138, RUB), m(0.2, 0.0805, 0.14, RUB), m(0.219, 0.0795, 0.138, RUB), m(0.228, 0.074, 0.131, RUB), m(0.231, 0.064, 0.108, RUB)], { seg: fine ? 22 : 8, from: 0.27, to: 0.73 });
  S.loft([m(0.1755, 0.0765, 0.1405, GLASS), m(0.18, 0.0785, 0.1432, GLASS), m(0.212, 0.0805, 0.1432, GLASS), m(0.217, 0.0795, 0.1395, GLASS)], { seg: fine ? 18 : 6, from: 0.335, to: 0.665 });
  S.chunk(0.036, 0.036, 0.03, 0, H + 0.17, Hz - 0.137, RUB, 'head', { cut: 0.4, top: 0.6 });
  for (const s of [-1, 1]) S.bar([s * 0.079, H + 0.2, Hz - 0.03], [s * 0.088, H + 0.203, Hz + 0.03], 0.011, 0.009, RUB, 'head', { seg: 6, flat: 0.5 });
}

// Ballistic helmet. High-cut ones leave the ears free for a headset.
function helmet(S, { H, Hz, fine, shell, cam, rail, highCut = false, ears, trim, goggles, mic = true }) {
  const seg = fine ? 18 : 10, z = Hz + 0.006, black = '#1c1d1c';
  // the rim: high over the ears (st = ±1), low at the back (ct = 1)
  const rim = (c, t) => (highCut ? 0.022 * Math.max(0, 1 - Math.abs(t)) * -(c > 0 ? 2.6 : 0.1) + 0.012 * Math.abs(t) : (c > 0 ? -0.045 * c : 0) - 0.028 * Math.abs(t));
  const r = (y, a, b, k, o = {}) => [0, H + y, z, a, b, 'head', shell, cam, { ...o, dy: (c, t) => rim(c, t) * k }];
  S.loft([r(0.236, 0.102, 0.126, 1, { k: 0.6 }), r(0.232, 0.109, 0.133, 1), r(0.25, 0.1115, 0.1355, 0.9), r(0.285, 0.1085, 0.132, 0.45), r(0.32, 0.096, 0.117, 0.15), r(0.345, 0.075, 0.092, 0), r(0.36, 0.047, 0.058, 0), r(0.366, 0.012, 0.015, 0)], { seg, cap0: false });
  for (const s of [-1, 1]) {
    if (fine) S.chunk(0.016, 0.026, 0.12, s * 0.11, H + 0.264, z + 0.004, rail, 'head', { rx: 0.06, cut: 0.3 });
    S.add(new THREE.CylinderGeometry(0.039, 0.033, 0.036, fine ? 12 : 6), ears, 'head', { m: new THREE.Matrix4().makeRotationZ(s * -Math.PI / 2).setPosition(s * 0.102, H + 0.183, Hz + 0.012) });
    if (fine) {
      S.add(new THREE.CylinderGeometry(0.024, 0.026, 0.012, 10), black, 'head', { m: new THREE.Matrix4().makeRotationZ(s * -Math.PI / 2).setPosition(s * 0.124, H + 0.183, Hz + 0.012) });
      S.bar([s * 0.105, H + 0.21, Hz + 0.012], [s * 0.112, H + 0.262, Hz + 0.012], 0.007, 0.007, black, 'head', { seg: 4 });
      // chin strap: webbing from the helmet's rim, joined under the ear and round the chin
      const w = '#5b5540'; S.of[w] = 'nylon'; const j = V(s * 0.0835, H + 0.128, Hz - 0.02), chin = [[0.079, 0.108, -0.048], [0.064, 0.088, -0.078], [0.036, 0.083, -0.097], [0, 0.0825, -0.103]].map(([x, y, z]) => V(s * x, H + y, Hz + z));
      const strap = (a, b) => S.add(new THREE.BoxGeometry(0.003, a.distanceTo(b) + 0.004, 0.0125), w, 'head', { m: new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()), V(1, 1, 1)) });
      strap(V(s * 0.0935, H + 0.236, Hz - 0.052), j); strap(V(s * 0.0945, H + 0.225, Hz + 0.045), j); strap(j, chin[0]); for (let i = 0; i < 3; i++) strap(chin[i], chin[i + 1]);
    }
  }
  if (!fine) return;
  // microphone
  if (mic) S.bar([0.112, H + 0.16, Hz - 0.012], [0.088, H + 0.118, Hz - 0.095], 0.005, 0.004, black, 'head', { seg: 4 }); if (mic) S.chunk(0.024, 0.016, 0.016, 0.078, H + 0.116, Hz - 0.1, black, 'head');
  if (!highCut) {
    for (const s of [-1, 1]) S.add(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 8), black, 'head', { m: new THREE.Matrix4().makeRotationZ(s * -Math.PI / 2).setPosition(s * 0.112, H + 0.245, z) });
    if (!goggles) {
      S.loft([[0, H + 0.268, z, 0.1135, 0.1375, 'head', '#3b3e33'], [0, H + 0.284, z, 0.111, 0.1345, 'head', '#3b3e33']], { seg: 18, cap0: false, cap1: false });
      for (let i = 0; i < 7; i++) { const a = -2.6 + i * 0.85; S.chunk(0.028, 0.04, 0.008, Math.sin(a) * 0.115, H + 0.292, z + Math.cos(a) * 0.139, '#5a5d43', 'head', { ry: a, rx: 0.3, cut: 0.4 }); }
    }
  }
  if (goggles) { // pushed up on the helmet
    S.loft([[0, H + 0.262, z, 0.114, 0.139, 'head', black], [0, H + 0.268, z, 0.116, 0.149, 'head', '#27343a'], [0, H + 0.3, z, 0.11, 0.142, 'head', '#27343a'], [0, H + 0.306, z, 0.105, 0.132, 'head', black]], { seg: 8, from: 0.36, to: 0.64 });
    S.loft([[0, H + 0.272, z, 0.1125, 0.1365, 'head', '#26282a'], [0, H + 0.292, z, 0.109, 0.1325, 'head', '#26282a']], { seg: 16, cap0: false, cap1: false });
  }
  if (trim) {
    S.chunk(0.05, 0.05, 0.02, 0, H + 0.29, z - 0.134, black, 'head', { rx: -0.2, cut: 0.25 }); // night-vision shroud
    S.chunk(0.026, 0.03, 0.03, 0, H + 0.295, z - 0.152, '#2c2d2a', 'head');
    S.chunk(0.1, 0.055, 0.026, 0, H + 0.262, z + 0.14, '#bdb493', 'head', { cam: 0.8, cut: 0.35, rx: 0.1 }); // counterweight
    S.chunk(0.07, 0.008, 0.1, 0, H + 0.364, z, '#77714f', 'head', { cut: 0.4 });
    S.chunk(0.024, 0.018, 0.036, 0, H + 0.372, z + 0.05, black, 'head'); // strobe
    S.chunk(0.02, 0.024, 0.07, -0.122, H + 0.272, z - 0.02, black, 'head', { cut: 0.3 }); // helmet light
    S.box(0.05, 0.026, 0.004, 0, H + 0.335, z + 0.114, '#39402f', 'head', { rx: -0.75 });
  }
}

export function bindMatrices() { return BONES.map(([n]) => new THREE.Matrix4().makeTranslation(-AT[n][0], -AT[n][1], -AT[n][2])); }
