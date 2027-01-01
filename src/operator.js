// The soldiers modelled in Blender (scripts/blender): the player and Reaper 2 in Multicam, the enemies in black. Each is one mesh with
// two pictures: his colours with the shade in the creases, and the relief of folds and seams. All.sh there makes the files; here they
// are put on the game's bones. They stand with their arms a little out as they were modelled, so they have bind matrices of their own.
import * as THREE from 'three';
import { BONES, HEAT, NEAR, bendWrists, camoMap, operatorBeret, operatorHands, operatorScuba } from './body.js';
import { fetchRaw, file } from './files.js';
import { fetchNative, native } from './surface.js';
import { withLods } from './lod.js';
import { roomLit } from './merge.js';

const OUT = 17 * Math.PI / 180, LEG = 2.5 * Math.PI / 180, SH = [0.191, 0.408, 0.01]; // (arms and legs as they stand in the model; the shoulder from the chest)
const SHOULDERS = [-1, 1].map((s) => new THREE.Vector3(SH[0] * s, SH[1], SH[2]));
const UP = {}, NOW = {}; // each bone in the old bind pose, and in this one
for (const [n, p, o] of BONES) {
  UP[n] = new THREE.Matrix4().makeTranslation(...o); if (p) UP[n].premultiply(UP[p]);
  const at = n === 'shL' || n === 'apL' ? SHOULDERS[0].toArray() : n === 'shR' || n === 'apR' ? SHOULDERS[1].toArray() : o, turn = { shL: -OUT, shR: OUT, apL: -OUT, apR: OUT, hpL: -LEG, hpR: LEG }[n] || 0;
  NOW[n] = new THREE.Matrix4().makeRotationZ(turn).setPosition(...at); if (p) NOW[n].premultiply(NOW[p]);
}
const BINDS = BONES.map(([n]) => NOW[n].clone().invert()), SHIFT = BONES.map(([n]) => NOW[n].clone().multiply(UP[n].clone().invert()));

const men = {}, looks = new Map(); // men: what came out of the files
async function pic(base, n, size, block, srgb) {
  let t; if (native()) try { t = new THREE.CompressedTexture(await fetchNative(file(base, `surf/${n}.astc`), size, size, 1, block), size, size, block === 5 ? THREE.RGBA_ASTC_5x5_Format : THREE.RGBA_ASTC_6x6_Format); t.onUpdate = () => { for (const p of t.mipmaps) p.data = null; t.onUpdate = null; }; } catch (e) { t = null; }
  if (!t) { const im = await createImageBitmap(new Blob([await fetchRaw(file(base, `surf/${n}.webp`))], { type: 'image/webp' }), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = true; }
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = srgb ? 4 : 1; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
async function load(base, name, look) {
  const buf = await new Response(new Response(await fetchRaw(file(base, `surf/${name}.bin`))).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), L = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L)));
  let o = 4 + L; const take = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; return a; }, lens = take(Float32Array, h.lv * 3), q = take(Uint16Array, h.nv * 4), m = { h, lens, uv: take(Uint16Array, h.nv * 2), nor: take(Int8Array, h.nv * 4), si: take(Uint8Array, h.nv * 4), sw: take(Uint8Array, h.nv * 4), ix: take(Uint16Array, h.ni), lensIx: take(Uint16Array, h.li) };
  m.pos = new Float32Array(h.nv * 3); for (let i = 0; i < h.nv; i++) for (let j = 0; j < 3; j++) m.pos[i * 3 + j] = h.lo[j] + q[i * 4 + j] * h.size / 65535;
  const [map, normalMap] = await Promise.all([pic(base, look || name, 2048, 6, true), pic(base, name + 'n', 1024, 5, false)]); m.mat = material(map, normalMap, name === 'opb'); men[name] = m;
}
// What the player and Reaper 2 wear: one kit, and for each pattern a picture of all of it (scripts/blender/bakecamo.py)
export const CAMOS = [['multicam', 'MultiCam'], ['tropic', 'MultiCam Tropic'], ['aor2', 'AOR2'], ['aor1', 'AOR1'], ['alpine', 'MultiCam Alpine'], ['ranger', 'Ranger Green']];
const suit = (k) => (k === 'multicam' ? '' : '_' + k); let worn = 'multicam', wanted = 'multicam', from = './';
export async function loadOperators(base = './', camo = 'multicam') {
  from = base; worn = wanted = CAMOS.some(([k]) => k === camo) ? camo : 'multicam';
  try { await Promise.all([load(base, 'op', 'op' + suit(worn)), load(base, 'opb'), realCamo(base)]); return true; } catch (e) { console.warn('soldiers', e); return false; } // (without them everybody looks as he used to)
}
// Another pattern, put on when its picture is there (the old one stays on until then). Gives back what he wears at the end of it.
export async function wearCamo(k) {
  if (k === wanted || !men.op || !CAMOS.some(([c]) => c === k)) return wanted; wanted = k;
  try { const [map, im] = await Promise.all([pic(from, 'op' + suit(k), 2048, 6, true), cloth(from, k)]); if (wanted !== k) { map.dispose(); return wanted; } const m = men.op.mat, old = m.map; m.map = map; old.dispose(); print(im); worn = k; } catch (e) { console.warn('camouflage', e); if (wanted === k) wanted = worn; }
  return wanted;
}
// what is still coloured here (the sleeves he sees himself, other friendly men) wears the same print
const cloth = async (base, k) => createImageBitmap(new Blob([await fetchRaw(file(base, `surf/camo${suit(k)}.webp`))], { type: 'image/webp' }));
function print(im) { const t = camoMap('multicam'), c = t.image; if (c.width !== 1024) { t.dispose(); c.width = c.height = 1024; } const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(im, 0, 0, 1024, 1024); t.needsUpdate = true; }
async function realCamo(base) { print(await cloth(base, worn)); }

function material(map, normalMap, black) {
  const m = new THREE.MeshLambertMaterial({ map, normalMap });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHeat = HEAT; sh.uniforms.uNear = black ? NEAR : { value: 0 }; // (one shader for all of them)
    // tone: the colour of what has none in the picture (his hands, diving kit; a is 1), or how bare the skin is (a is 0, in r)
    sh.vertexShader = 'attribute vec4 tone; varying vec4 vTone;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTone = tone;');
    sh.fragmentShader = 'varying vec4 vTone; uniform float uHeat, uNear; uniform highp mat4 bindMatrix;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vTone.rgb, vTone.a);\n diffuseColor.rgb *= 1.0 + uNear * 2.6 * (1.0 - vTone.r * (1.0 - vTone.a));')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, LENS(vec3(mix(mix(0.82, 1.0, vTone.r * (1.0 - vTone.a)), 0.015, bindMatrix[0][3])) * (0.93 + 0.07 * vNormal.z)), uHeat);\n #ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, FOG_COLOR, fogFactor * uHeat);\n #endif');
  };
  return roomLit(m);
}

// Things made for the old body, moved to where this one has its bones (`head`: how much lower and further back its face is)
function moved(g, head) {
  const P = g.attributes.position, N = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) for (const [A, way] of [[P, 'applyMatrix4'], [N, 'transformDirection']]) {
    v.fromBufferAttribute(A, i); b.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; a.copy(v)[way](SHIFT[si.getComponent(i, k)]); if (head && A === P && si.getComponent(i, k) === 2) a.add(head); b.addScaledVector(a, w); }
    if (A === N) b.normalize(); A.setXYZ(i, b.x, b.y, b.z);
  }
  return g;
}
// One man: the picture's part of him from `m`, some groups left out (2: backpack, 3: glasses), and `more` shapes that bring their own colour
function build(m, without, more) {
  const { h } = m, idx = []; for (let k = 0, a = 0; k < 4; a = h.ends[k++]) if (!without.includes(k)) for (let i = a; i < h.ends[k]; i++) idx.push(m.ix[i]);
  const now = new Int32Array(h.nv).fill(-1), from = []; for (let i = 0; i < idx.length; i++) { const q = idx[i]; if (now[q] < 0) { now[q] = from.length; from.push(q); } idx[i] = now[q]; }
  const bare = new Uint8Array(h.nv); for (let i = 0; i < h.ends[0]; i++) bare[m.ix[i]] = 255;
  const n0 = from.length, n = more.reduce((s, g) => s + g.attributes.position.count, n0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Uint16Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), tone = new Uint8Array(n * 4), seam = new Float32Array(n);
  from.forEach((q, i) => { for (let j = 0; j < 3; j++) { pos[i * 3 + j] = m.pos[q * 3 + j]; nor[i * 3 + j] = m.nor[q * 4 + j] / 127; } uv[i * 2] = m.uv[q * 2]; uv[i * 2 + 1] = m.uv[q * 2 + 1]; seam[i] = uv[i * 2] + uv[i * 2 + 1] / 65536; for (let j = 0; j < 4; j++) { si[i * 4 + j] = m.si[q * 4 + j]; sw[i * 4 + j] = m.sw[q * 4 + j]; } tone[i * 4] = bare[q]; });
  let at = n0; for (const g of more) {
    const A = g.attributes, c = A.position.count; pos.set(A.position.array, at * 3); nor.set(A.normal.array, at * 3); si.set(A.skinIndex.array, at * 4); sw.set(A.skinWeight.array, at * 4);
    for (let i = 0; i < c; i++) { for (let j = 0; j < 3; j++) tone[(at + i) * 4 + j] = Math.round(255 * Math.min(1, A.color.array[i * 3 + j])); tone[(at + i) * 4 + 3] = 255; } for (const q of g.index.array) idx.push(q + at); at += c;
  }
  const g = new THREE.BufferGeometry(), set = (k, a, s, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, s, norm)); set('position', pos, 3); set('normal', nor, 3); set('lay', seam, 1); g.setIndex(new THREE.BufferAttribute(new (n > 65535 ? Uint32Array : Uint16Array)(idx), 1));
  bendWrists(pos, si, sw, BINDS); g.userData.loose = 0.0065; withLods(g, [0.0011, 0.0016, 0.0022, 0.0032, 0.0045, 0.0065, 0.0095, 0.014, 0.03, 0.055], false, m === men.op); g.deleteAttribute('lay'); // (lay: only to tell the simpler versions where the picture has a seam)
  const N = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) N[i * 4 + j] = Math.round(nor[i * 3 + j] * 127); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  set('uv', uv, 2, true); set('skinIndex', si, 4); set('skinWeight', sw, 4, true); set('tone', tone, 4, true); return g;
}
const TAN = ['#857757', '#2f2b24'], BLACK = ['#232426', '#121314'], BLACK_KIT = new Set(['rifle', 'scout', 'sniper', 'heavy']);
const KINDS = { operator: ['op', TAN, []], mate: ['op', TAN, [3]], diver: ['op', ['#26292b', '#151719'], [2, 3], 'scuba'], enemy: ['opb', BLACK, []], boss: ['opb', BLACK, [3], 'beret'] };
// How the man in outfit `o` looks, or nothing for those who are still made the old way
export function operatorLook(o) {
  const kind = BLACK_KIT.has(o.key) ? 'enemy' : o.key === 'matediver' ? 'diver' : o.key, K = KINDS[kind]; if (!K || !men[K[0]]) return null;
  let b = looks.get(kind); if (b) return b; const m = men[K[0]], more = [moved(operatorHands(K[1]))]; if (K[3] === 'scuba') more.push(moved(operatorScuba(), new THREE.Vector3(0, -0.066, 0.02))); if (K[3] === 'beret') more.push(moved(operatorBeret('#5a1f1c'), new THREE.Vector3(0, -0.05, 0)));
  const g = build(m, K[2], more); b = { full: g, core: g, mat: m.mat, binds: BINDS, sh: SHOULDERS, gloves: K[1], lens: kind === 'operator' ? clear(m) : null }; looks.set(kind, b); return b;
}
let glass = null; function clear(m) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.lens, 3)); g.setIndex(new THREE.BufferAttribute(m.lensIx, 1)); g.computeVertexNormals(); g.translate(0, -1.588, 0); glass ||= new THREE.MeshLambertMaterial({ color: '#dfe6ea', transparent: true, opacity: 0.06, depthWrite: false }); return { geo: g, mat: glass }; }
// the middle of the face of the mount for night vision on the helmet's brow, from the head's pivot: these men's helmet, and the old ones' (nods.js)
export const NODS_AT = { now: [0, 0.219, -0.1165], old: [0, 0.29, -0.148] };
