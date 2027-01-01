// What grows in the desert: quiver trees (tree aloes), some of them bare and dead, thorny karoo shrubs, broom-like
// rooibos, upright grey-green bushes, and low succulents and ice plants on the sand between them. All from scans
// (scripts/bake_desert.py). Each is drawn as a light mesh close by and as its own picture further off, like the trees
// (World.tend); no two stand the same: each has its own height, spread, lean, turn and shade.
import * as RU from './ruins.js';
import * as THREE from 'three';
import { GUST_GLSL, cornerLight, nativeSheet, readSheet, gone, thin } from './flora.js';
import { PLANTS } from './desertdata.js';
import { fbm, mulberry32 } from './util.js';
import { fetchRaw, file } from './files.js';

const COLS = 8, sheet = new THREE.DataTexture(new Uint8Array(4), 1, 1), geos = PLANTS.map(() => new THREE.BufferGeometry());
const ball = () => new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.6);
for (const g of geos) { g.boundingSphere = ball(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['leaf', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n), n)); }
// Fetches their shapes and pictures (while the island is built).
export async function loadDesert(base = './') {
  try {
    const [im, bin] = await Promise.all([nativeSheet(sheet, file(base, 'surf/desert.astc'), 2048, 1536).then((ok) => (ok ? null : readSheet(file(base, 'surf/desert.webp')))), fetchRaw(file(base, 'surf/desert.bin')).then((b) => b.buffer)]);
    if (im) { sheet.dispose(); sheet.image = im; sheet.colorSpace = THREE.SRGBColorSpace; sheet.magFilter = THREE.LinearFilter; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.generateMipmaps = true; sheet.anisotropy = 4; sheet.needsUpdate = true; } else sheet.anisotropy = 2;
    PLANTS.forEach(({ v, i, at }, k) => {
      const P = new Int16Array(bin, at, v * 4), N = new Int8Array(bin, at + v * 8, v * 4), C = new Uint8Array(bin, at + v * 12, v * 4), U = new Uint16Array(bin, at + v * 16, v * 2), X = new Uint16Array(bin, at + v * 20, i);
      const p = new Float32Array(v * 3), n = new Float32Array(v * 3), c = new Float32Array(v * 3), u = new Float32Array(v * 2), f = new Float32Array(v);
      for (let q = 0; q < v; q++) { for (let j = 0; j < 3; j++) { p[q * 3 + j] = P[q * 4 + j] / 16383; n[q * 3 + j] = N[q * 4 + j] / 127; c[q * 3 + j] = (C[q * 4 + j] / 255) ** 2.2; } f[q] = C[q * 4 + 3] / 255; u[q * 2] = U[q * 2] / 65535; u[q * 2 + 1] = U[q * 2 + 1] / 65535; }
      const g = geos[k]; g.dispose(); for (const [name, a, m] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['uv', u, 2], ['leaf', f, 1]]) g.setAttribute(name, new THREE.BufferAttribute(a, m)); g.setIndex(new THREE.BufferAttribute(X.slice(), 1));
    });
    return true;
  } catch (e) { console.warn('desert', e); return false; }
}
// the picture of a plant, upright and crossed, in the same box as its mesh: 2 wide, 1 high
function crossed(cell = -1) {
  const p = [], n = [], u = [], l = [], c = [], x = [], uv = (a, b) => cell < 0 ? [a, b] : [((cell % COLS) + 0.01 + a * 0.98) / 8, 1 - (4 + (cell / COLS | 0) + 1 - (0.01 + b * 0.98)) / 6];
  for (const a of [0.4, 0.4 + Math.PI / 2]) {
    const dx = Math.cos(a), dz = Math.sin(a), i = p.length / 3;
    for (const [s, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(dx * s, h, dz * s); const q = new THREE.Vector3(dx * s * 0.6, 0.8, dz * s * 0.6).normalize(); n.push(q.x, q.y, q.z); u.push(...uv((s + 1) / 2, h)); l.push(h * 0.6); c.push(1, 1, 1); }
    x.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['leaf', l, 1], ['color', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(x); g.boundingSphere = ball(); return g;
}
// The colour of an instance carries two things: its shade, halved, and (in the whole part of red) which picture is its.
function material(near, reach, band, time) {
  const m = new THREE.MeshLambertMaterial({ map: sheet, vertexColors: true, alphaTest: 0.36, alphaToCoverage: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: time, uReach: { value: reach }, uBand: { value: band } });
    sh.vertexShader = 'attribute float leaf; uniform float uTime, uReach, uBand; varying float vFade;\n' + GUST_GLSL + sh.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
        float cell = floor(instanceColor.r); vColor.rgb = color.rgb * vec3(instanceColor.r - cell, instanceColor.gb) * 2.0;
        ${near ? '' : `vMapUv = vec2(mod(cell, ${COLS}.0) + 0.01 + uv.x * 0.98, 6.0 - (5.0 + floor(cell / ${COLS}.0)) + 0.01 + uv.y * 0.98) / vec2(8.0, 6.0);`}
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { mat3 im = mat3(instanceMatrix); vec3 at = instanceMatrix[3].xyz; float tall = length(im[1]), gs = gust(at.xz, uTime), ph = at.x + position.y * 2.0;
          vec3 push = vec3(WIND.x, 0.0, WIND.y) * gs * (0.05 + 0.012 * sin(uTime * 6.0 + ph * 3.0)) + vec3(sin(uTime * 1.5 + ph), 0.0, cos(uTime * 1.2 + at.z + position.x)) * 0.008;
          transformed += (push * tall * leaf) * im / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])); }
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
        vFade = smoothstep(uReach - uBand, uReach, distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition));
        ${gone(near ? 'vFade > 0.995' : 'vFade < 0.005')}
        #else
        vFade = ${near ? '0.0' : '1.0'};
        #endif`);
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n        ${thin(near ? '1.0 - smoothstep(0.5, 1.0, vFade)' : 'smoothstep(0.0, 0.5, vFade)')}`)
      .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); // (twigs thin out as they shrink with distance: let more of them through)
        vec2 px = vMapUv * vec2(textureSize(map, 0)), ddx = dFdx(px), ddy = dFdy(px); tx.a *= 1.0 + ${near ? '0.03' : '0.07'} * max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy))));
        diffuseColor *= tx;`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    cornerLight(sh, '0.4', false, !near);
  };
  m.customProgramCacheKey = () => (near ? 'desertNear' : 'desertFar');
  return m;
}

// What each is like: its size against the scan, and the shades it comes in (times the scan's own colour).
const AGED = [[1.25, 1.2, 1.1], [1.4, 1.28, 1.08], [1.15, 1.12, 1.06]];
const THORN = [[1.7, 1.55, 1.35], [1.5, 1.45, 1.4], [1.95, 1.65, 1.35], [1.45, 1.45, 1.25], [1.95, 1.75, 1.6]], BROOM = [[1.75, 1.65, 1.4], [1.95, 1.7, 1.35], [1.5, 1.65, 1.4], [1.95, 1.85, 1.7]];
const SAGE = [[1.45, 1.2, 1.2], [1.65, 1.3, 1.15], [1.3, 1.2, 1.25]], SUCC = [[1.1, 1.05, 1.0], [1.25, 1.05, 0.95], [1, 1.05, 1.02]];
const KIND = [
  { s: [1.35, 2.15], c: AGED, trunk: 0.17 }, { s: [1.1, 1.9], c: AGED, trunk: 0.18 }, { s: [1.0, 1.75], c: [[1.5, 1.45, 1.4], [1.7, 1.6, 1.5]], trunk: 0.17 }, { s: [1.0, 1.6], c: AGED, trunk: 0.17 },
  { s: [0.6, 0.95], c: THORN, wood: 0.3, leaves: 0.7 }, { s: [0.65, 1.05], c: THORN, wood: 0.25, leaves: 0.7 }, { s: [0.65, 1.1], c: THORN, wood: 0.18, leaves: 0.65 },
  { s: [1.3, 2.3], c: BROOM, leaves: 0.7 }, { s: [1.2, 2.2], c: BROOM }, { s: [1.0, 2.1], c: BROOM },
  { s: [0.55, 0.9], c: SAGE, leaves: 0.7 }, { s: [0.5, 0.85], c: SAGE, leaves: 0.7 }, { s: [0.5, 0.95], c: SAGE },
  { s: [0.9, 1.8], c: SUCC }, { s: [0.9, 1.9], c: SUCC }, { s: [0.9, 1.6], c: [[1.1, 1.05, 1.05], [1.2, 1.1, 1]] },
];
const BIG = 7; // the first so many are seen from afar, the rest only from closer by

// spots: where the island has something tall growing in the desert; tufts: where it has a bush
export function buildDesert(world, spots, tufts, DESERT) {
  const r = mulberry32(90125), P = world.physics, list = PLANTS.map(() => []), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), id = new THREE.Quaternion(), one = new THREE.Vector3();
  const boles = new Map(), stem = (k, R, h) => { if (!boles.has(k)) boles.set(k, new THREE.CylinderGeometry(R * 0.6, R, h, 7).translate(0, h / 2, 0)); return boles.get(k); };
  const plant = (k, x, z, big = 1) => {
    const D = PLANTS[k], K = KIND[k], s = (K.s[0] + (K.s[1] - K.s[0]) * r() ** 1.4) * big, y = world.heightAt(x, z) - 0.03 - D.h * s * (K.trunk ? 0.03 : 0.015), ry = r() * 6.283;
    // it leans a little, and with the slope a little more
    world.normalAt(x, z, n); t.setFromUnitVectors(up, n); q.copy(id).slerp(t, K.trunk ? 0.15 : k >= 13 ? 0.9 : 0.4).multiply(t.setFromEuler(new THREE.Euler((r() - 0.5) * 0.16, ry, (r() - 0.5) * 0.16, 'YXZ')));
    const c = K.c[(r() * K.c.length) | 0], b = (0.86 + r() * 0.28) / 2, tint = (v) => Math.min(0.99, v * b), wide = K.trunk ? 1 : 0.88 + r() * 0.3, at = new THREE.Vector3(x, y, z);
    list[k].push({ x, z, c: new THREE.Color().setRGB(k + tint(c[0]), tint(c[1]), tint(c[2]), THREE.LinearSRGBColorSpace), m: new THREE.Matrix4().compose(at, q, new THREE.Vector3(D.w * s * wide * (0.94 + r() * 0.12), D.h * s * (0.9 + r() * 0.2), D.w * s * wide)) });
    if (K.trunk || K.wood) {
      const R = (K.trunk || K.wood) * s, h = K.trunk ? D.h * 0.8 : 0.8; // what a man walks round; a round meets only the stem itself
      P.add({ type: 'cyl', kind: 'tree', x, z, r: R + (K.trunk ? 0.08 : 0), minY: y - 1, maxY: y + h * s, shape: { geo: stem(k, K.trunk || 0.09, h), m: new THREE.Matrix4().compose(at, q, one.setScalar(s)) } });
    }
    if (K.leaves) P.addLeaves(x, y + D.h * s * 0.55, z, D.w * s * wide * K.leaves, D.h * s * 0.42);
    else if (K.trunk && k !== 2) P.addLeaves(x, y + D.h * s * 0.84, z, D.w * s * 0.55, D.h * s * 0.14);
    return s;
  };
  const free = (x, z, m = 0.4) => world.biomeAt(x, z)[DESERT] > 0.5 && world.isClear(x, z, m);
  const low = (x, z) => { // which small thing grows here: whole patches are of one kind or another
    const a = fbm(world.n3, x * 0.03 + 3.1, z * 0.03 - 8.4, 2), b = r();
    return a > 0.12 ? (b < 0.7 ? 7 + (r() * 3 | 0) : b < 0.85 ? 12 : 15) : a > -0.12 ? (b < 0.35 ? 7 + (r() * 3 | 0) : b < 0.65 ? 10 + (r() * 3 | 0) : 13 + (r() * 3 | 0)) : b < 0.4 ? 13 + (r() * 2 | 0) : b < 0.72 ? 15 : 8 + (r() * 2 | 0);
  };
  const about = (x, z, k, near, far) => { for (let i = 0; i < k; i++) { const a = r() * 6.283, d = near + (far - near) * r(), u = x + Math.cos(a) * d, v = z + Math.sin(a) * d; if (free(u, v)) plant(low(u, v), u, v, 0.65 + r() * 0.35); } };
  for (const p of spots) {
    // quiver trees keep to stony rises and slopes, a few together; thickets of thorn to the flats
    const steep = 1 - world.normalAt(p.x, p.z, n).y, stand = fbm(world.n3, p.x * 0.012 - 4.7, p.z * 0.012 + 2.2, 2) + steep * 1.6, b = r();
    const k = stand > 0.1 ? (b < 0.42 ? 0 : b < 0.62 ? 3 : b < 0.78 ? 1 : b < 0.88 ? 2 : 5) : b < 0.3 ? 4 : b < 0.62 ? 5 : b < 0.8 ? 6 : b < 0.9 ? 10 : b < 0.95 ? 2 : 0;
    p.s = plant(k, p.x, p.z); p.type = 'desert';
    about(p.x, p.z, 2 + (r() * 5 | 0), k >= 4 ? 1.4 : 0.6, 5);
  }
  for (const p of tufts) { const k = r() < 0.16 ? 6 : r() < 0.2 ? 11 : low(p.x, p.z); plant(k, p.x, p.z); if (r() < 0.55) about(p.x, p.z, 1 + (r() * 4 | 0), 0.4, 2.6); }

  // and scrub over the open ground between, thick in some places and bare sand in others
  const E = 660, STEP = 5.5;
  for (let gx = -E; gx < E; gx += STEP) for (let gz = -E; gz < E; gz += STEP) {
    const x = gx + r() * STEP, z = gz + r() * STEP; if (Math.max(Math.abs(x), Math.abs(z)) > 560 && world.coastAt(x, z) < 14 || world.biomeAt(x, z)[DESERT] < 0.5) continue;
    const d = fbm(world.n3, x * 0.021 + 11.3, z * 0.021 + 6.1, 3); if (r() > Math.max(0.03, 0.12 + d * 1.1) || !free(x, z)) continue;
    const k = r(); plant(k < 0.07 ? 6 : k < 0.1 ? 5 : low(x, z), x, z, k < 0.1 ? 0.8 : 0.6 + r() * 0.4);
  }

  // and on the land of the old city, which came after all of this: scrub, a few trees about the walls, weeds wherever a seed found earth between the stones
  for (let x = RU.AT.x - 215; x < RU.AT.x + 190; x += 4.6) for (let z = RU.AT.z - 200; z < RU.AT.z + 190; z += 4.6) {
    const u = x + r() * 4.6, v = z + r() * 4.6, in_ = RU.built(u, v, 1), c = world.coastAt(u, v); if (c < 12 || !in_ && world.coastThen(u, v) > 8 || world.pathDist(u, v) < 3.4) continue;
    const d = fbm(world.n3, u * 0.024 + 1.7, v * 0.024 + 9.1, 3), k = r(); if (r() > (in_ ? 0.34 : 0.3 + d * 0.9) || in_ && RU.straw(u, v) < 0.2 || P.blockedAt(u, v, world.heightAt(u, v), in_ ? 0.55 : 0.8)) continue;
    if (in_) plant(k < 0.16 ? 10 + (r() * 3 | 0) : 7 + (r() * 3 | 0), u, v, 0.5 + r() * 0.4); else { const s = plant(k < 0.045 ? r() * 4 | 0 : k < 0.14 ? 4 + (r() * 3 | 0) : low(u, v), u, v, k < 0.14 ? 0.9 : 0.6 + r() * 0.5); if (s > 1 && r() < 0.5) for (let i = 0; i < 3; i++) { const a = r() * 6.3, e = 1 + r() * 2, m = u + Math.cos(a) * e, n2 = v + Math.sin(a) * e; if (world.coastAt(m, n2) > 12 && !P.blockedAt(m, n2, world.heightAt(m, n2), 0.4) && !RU.built(m, n2, 1)) plant(low(m, n2), m, n2, 0.6); } }
  }

  // drawn near and far, in two lots: the tall, and the low
  const time = world.leafMat.userData.time;
  for (const [from, to, reach, most, maxDist] of [[0, BIG, 35, 40, null], [BIG, KIND.length, 18, 90, 170]]) {
    const band = reach * 0.35, near = material(true, reach, band, time), far = material(false, reach, band, time), shadow = new THREE.MeshLambertMaterial({ map: sheet, alphaTest: 0.4, side: THREE.DoubleSide });
    world.picture(crossed(), far, list.slice(from, to).flat(), maxDist); if (!from) world.horizon.plants('desert', list.slice(0, BIG).flat(), (e, c) => c.setRGB((e.c.r % 1) * 2, e.c.g * 2, e.c.b * 2));
    for (let k = from; k < to; k++) if (list[k].length) world.grove(geos[k], near, k < 13 ? crossed(k) : null, shadow, list[k], reach, band, most, from >= BIG);
  }
  world.desertCount = list.map((l) => l.length);
}
