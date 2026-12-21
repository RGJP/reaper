// Everything that grows: trees and bushes out of leafy cards, and the grass round the camera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';

// ---------------- textures ----------------
// Drawn in greys; what shows through where there is no leaf is grey too, so edges stay clean.
function cutout(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  draw(x, w, h);
  const src = x.getImageData(0, 0, w, h).data, d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { // textures count rows from the bottom
    const a = ((h - 1 - j) * w + i) * 4, b = (j * w + i) * 4, k = src[a + 3];
    for (let n = 0; n < 3; n++) d[b + n] = k > 8 ? src[a + n] : 135;
    d[b + 3] = k;
  }
  const t = new THREE.DataTexture(d, w, h);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const grey = (v) => { const k = Math.round(Math.min(1, Math.max(0, v)) * 255); return `rgb(${k},${k},${k})`; };

// Four pictures of 256 px: [0] a fir bough, [1] a spray of leaves, [2] a whole fir, [3] a whole leafy tree.
const CELL = (i, u, v) => [((i & 1) + u) / 2, 1 - ((i >> 1) + 1 - v) / 2];
const SOLID = [0.012, 0.988]; // a spot with no holes in it, for wood
const atlas = () => cutout(1024, 1024, (x) => {
  x.scale(2, 2); // drawn in 256 px cells as before, at twice the detail
  const r = mulberry32(11);
  // one leaf: pointed at both ends, a lighter half and a darker one either side of the midrib
  const leaf = (px, py, a, l, lum) => {
    x.save(); x.translate(px, py); x.rotate(a);
    const w = l * 0.42;
    x.fillStyle = grey(lum * 0.86); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -w, l, 0); x.lineTo(0, 0); x.fill();
    x.fillStyle = grey(Math.min(1, lum * 1.12)); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, w, l, 0); x.lineTo(0, 0); x.fill();
    x.strokeStyle = grey(lum * 0.62); x.lineWidth = 0.6; x.beginPath(); x.moveTo(l * 0.04, 0); x.lineTo(l * 0.9, 0); x.stroke();
    x.restore();
  };
  const at = (i, f) => { x.save(); x.beginPath(); x.rect((i & 1) * 256, (i >> 1) * 256, 256, 256); x.clip(); x.translate((i & 1) * 256, (i >> 1) * 256); f(); x.restore(); };
  const stroke = (x0, y0, x1, y1, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  x.lineCap = 'round';
  at(0, () => { // bough: from the trunk on the left to its tip on the right
    const twig = (x0, y0, a, l, w) => {
      const n = Math.ceil(l / 2.4);
      for (let i = 0; i < n; i++) {
        const t = i / n, px = x0 + Math.cos(a) * l * t, py = y0 + Math.sin(a) * l * t;
        for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const b = a + s * (0.7 + r() * 0.45), q = (8 + r() * 7) * (1 - t * 0.5) * w; stroke(px, py, px + Math.cos(b) * q, py + Math.sin(b) * q, 1.7, grey(0.42 + r() * 0.5 + (k ? 0.08 : -0.04))); }
      }
      stroke(x0, y0, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l, 1.6, grey(0.48));
    };
    for (let i = 0; i < 13; i++) { const px = 8 + i * 18, l = (1 - Math.abs(px / 256 - 0.42) * 1.25) * 118; for (const s of [-1, 1]) twig(px, 128, s * (0.95 - i * 0.04 + r() * 0.15), l, 1); }
    twig(4, 128, 0, 238, 1.1);
    x.fillStyle = '#fff'; x.fillRect(0, 0, 22, 22);
  });
  at(1, () => { // spray of leaves: twigs out from the middle, leaves along them, the back ones darker
    const twigs = [];
    for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28 + (r() - 0.5) * 0.4, L = 70 + r() * 34; twigs.push([a, L]); stroke(128, 128, 128 + Math.cos(a) * L, 128 + Math.sin(a) * L, 1.8, grey(0.26)); }
    for (let pass = 0; pass < 3; pass++) for (const [a, L] of twigs) for (let t = 0.18; t < 1; t += 0.11) {
      const bx = 128 + Math.cos(a) * L * t, by = 128 + Math.sin(a) * L * t;
      for (const s of [-1, 1]) {
        if (r() < 0.25) continue;
        const la = a + s * (0.6 + r() * 0.5) + (r() - 0.5) * 0.3, l = (9 + r() * 7) * (1.1 - t * 0.35);
        leaf(bx, by, la, l, 0.36 + pass * 0.17 + r() * 0.16);
      }
    }
    for (const [a, L] of twigs) leaf(128 + Math.cos(a) * L, 128 + Math.sin(a) * L, a + (r() - 0.5) * 0.4, 13 + r() * 4, 0.7 + r() * 0.2); // one at each tip
  });
  at(2, () => { // a whole fir, dark inside
    x.fillStyle = grey(0.2); x.fillRect(123, 180, 10, 76);
    for (let t = 1; t >= 0; t -= 0.034) {
      const y = 6 + t * 208, R = 6 + t * 106;
      for (let i = 0; i < 26; i++) { const s = r() * 2 - 1, l = R * (0.75 + r() * 0.3), e = 128 + s * l, lum = 0.28 + 0.5 * Math.abs(s) + r() * 0.2; stroke(128 + s * l * 0.35, y - 4, e, y + 10 + Math.abs(s) * R * 0.3 + r() * 8, 4.5, grey(lum * (0.75 + 0.25 * (1 - t)))); }
    }
  });
  at(3, () => { // a whole leafy tree
    stroke(128, 256, 128, 130, 11, grey(0.2)); stroke(128, 170, 80, 120, 6, grey(0.2)); stroke(128, 160, 180, 115, 6, grey(0.2));
    for (const [cx, cy, R] of [[128, 100, 72], [82, 118, 54], [178, 116, 56], [134, 60, 50]]) for (let i = 0; i < 260; i++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * R * (1 + 0.1 * Math.sin(a * 6)), px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
      leaf(px, py, r() * 6.3, 7 + r() * 5, 0.3 + 0.4 * (1 - py / 190) + r() * 0.22 + 0.1 * Math.cos(a + 2));
    }
  });
});

// ---------------- geometry ----------------
// A pile of cards and solid pieces: `leaf` is 1 where a plant's own colour and the picture apply.
class Pile {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.l = []; this.x = []; }
  vert(p, n, c, u, l) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c, c, c); this.u.push(...u); this.l.push(l); return this.p.length / 3 - 1; }
  // four corners, with normals and brightness for each
  card(cell, [a, b, c, d], [na, nb, nc, nd], [ka, kb, kc, kd]) {
    const i = this.vert(a, na, ka, CELL(cell, 0.01, 0.01), 1); this.vert(b, nb, kb, CELL(cell, 0.99, 0.01), 1); this.vert(c, nc, kc, CELL(cell, 0.99, 0.99), 1); this.vert(d, nd, kd, CELL(cell, 0.01, 0.99), 1);
    this.x.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  solid(geo, color, leaf = 0) {
    const at = this.p.length / 3, P = geo.attributes.position, N = geo.attributes.normal, c = new THREE.Color(color);
    for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); const k = leaf ? 0.4 : 1, n = new THREE.Vector3(N.getX(i) * k, N.getY(i) * k + (leaf ? 0.8 : 0), N.getZ(i) * k).normalize(); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.u.push(...SOLID); this.l.push(leaf); }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.x.push(at + geo.index.getX(i)); else for (let i = 0; i < P.count; i++) this.x.push(at + i);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('uv', this.u, 2); f('leaf', this.l, 1); g.setIndex(this.x);
    g.computeBoundingSphere();
    return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), BARK = '#564f42';
// a leafy card facing outwards, `n` the light it catches
function spray(P, at, out, size, n, k, r) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.1, (r() - 0.5) * 1.1, r() * 6.3)));
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => V((x * size) / 2, (y * size) / 2, 0).applyQuaternion(q).add(at));
  const nn = c.map((p) => p.clone().sub(at).multiplyScalar(0.35).add(n).normalize());
  P.card(1, c, nn, [k, k, k, k]);
}
// Upright crossed pictures of the whole plant.
function crossed(cell, half, h, n, y0 = 0) {
  const P = new Pile();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI, x = Math.cos(a) * half, z = Math.sin(a) * half, o = V(x, 0, z).normalize(), l = o.clone().negate().addScaledVector(UP, 0.9).normalize(), q = o.addScaledVector(UP, 0.9).normalize();
    P.card(cell, [V(-x, y0, -z), V(x, y0, z), V(x, h, z), V(-x, h, -z)], [l, q, q, l], [0.7, 0.7, 1, 1]);
  }
  return P.geometry();
}

export function firGeometry() {
  const P = new Pile(), r = mulberry32(3);
  P.solid(new THREE.CylinderGeometry(0.04, 0.24, 9, 6, 1, true).translate(0, 4.2, 0), BARK);
  P.solid(new THREE.ConeGeometry(0.42, 6.0, 8, 1, true).translate(0, 5.8, 0), '#565656', 1); // the shaded needles near the trunk
  const T = 8;
  for (let t = 0; t < T; t++) {
    const f = t / (T - 1), y = 2.1 + f * 6.7, R = 2.55 * (1 - f) ** 0.9 + 0.4, n = f > 0.8 ? 4 : f > 0.4 ? 5 : 6, turn = r() * 6;
    for (let i = 0; i < n; i++) {
      const a = turn + ((i + (r() - 0.5) * 0.4) / n) * Math.PI * 2, L = R * (0.88 + r() * 0.24), w = L * 0.55 + 0.24;
      const d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, (r() - 0.5) * 0.5, d.x).normalize(), y0 = y + 0.21 * R, y1 = y - 0.3 * R;
      const at = (l, k, yy) => { const v = d.clone().multiplyScalar(l).addScaledVector(s, k); v.y = yy + s.y * k; return v; };
      const n0 = d.clone().multiplyScalar(0.4).addScaledVector(UP, 0.9).normalize(), n1 = d.clone().multiplyScalar(0.8).addScaledVector(UP, 0.6).normalize(), k = 0.62 + 0.38 * f;
      P.card(0, [at(0, -w, y0), at(L, -w, y1), at(L, w, y1), at(0, w, y0)], [n0, n1, n1, n0], [k * 0.42, k, k, k * 0.42]);
    }
  }
  for (const a of [0.3, 1.9]) { const s = V(Math.cos(a), 0, Math.sin(a)), p = (y, k) => V(0, y, 0).addScaledVector(s, k); P.card(0, [p(8.2, -0.45), p(9.75, -0.3), p(9.75, 0.3), p(8.2, 0.45)], [UP, UP, UP, UP], [0.7, 1, 1, 0.7]); }
  return P.geometry();
}
export function leafyGeometry(balls) {
  const P = new Pile(), r = mulberry32(8), mid = V(0, 5, 0);
  P.solid(new THREE.CylinderGeometry(0.13, 0.3, 4.6, 7, 1, true).translate(0, 2.1, 0), BARK);
  for (const [R, x, y, z] of balls) {
    const c = V(x, y, z), b = c.clone().sub(V(0, 2.9, 0)), l = b.length();
    P.solid(new THREE.CylinderGeometry(0.05, 0.13, l, 4, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.normalize())).translate(0, 2.9, 0), BARK);
    P.solid(new THREE.IcosahedronGeometry(R * 0.4, 1).translate(x, y, z), '#4a4a4a', 1); // a dark inner mass, so the crown never shows sky through its middle
    const n = Math.round(R * 8.5);
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.4 + r(), s = Math.sqrt(1 - h * h), o = V(Math.cos(a) * s, h, Math.sin(a) * s), at = o.clone().multiplyScalar(R * (0.5 + r() * 0.26)).add(c);
      const light = at.clone().sub(mid).normalize().addScaledVector(UP, 0.45).normalize();
      const deep = 0.76 + 0.24 * ((at.clone().sub(c).length() / R - 0.5) / 0.26); // the sprays further in are in the crown's own shade
      spray(P, at, o, R * (0.95 + r() * 0.25), light, deep * (0.58 + 0.42 * Math.min(1, Math.max(0, (at.y - 2.8) / 4.6))), r);
    }
  }
  return P.geometry();
}
export function bushGeometry() {
  const P = new Pile(), r = mulberry32(21);
  P.solid(new THREE.IcosahedronGeometry(0.7, 0), '#505050', 1);
  for (let i = 0; i < 15; i++) {
    const h = 1 - (i + 0.3) / 13, a = i * 2.4, s = Math.sqrt(Math.max(0, 1 - h * h)), o = V(Math.cos(a) * s, h, Math.sin(a) * s);
    spray(P, o.clone().multiplyScalar(0.72), o, 0.95, o.clone().addScaledVector(UP, 0.6).normalize(), 0.6 + 0.4 * Math.max(0, h), r);
  }
  return P.geometry();
}
export const firFar = () => crossed(2, 2.95, 10, 2), leafyFar = () => crossed(3, 4.1, 8.7, 2), bushFar = () => crossed(1, 1.1, 1.0, 2, -0.8);

// Gusts: wide bands of stronger wind rolling over the island, about 6 m/s from the south-west, each
// one bending the grass and leaning the plants as it passes. The same in every shader that sways.
export const GUST_GLSL = `
  const vec2 WIND = vec2(0.8, 0.6);
  float gust(vec2 p, float t) {
    float ph = dot(p, WIND) * 0.09 - t * 0.55 + sin(dot(p, vec2(-0.6, 0.8)) * 0.045 + t * 0.1) * 1.6;
    float g = 0.5 + 0.5 * sin(ph); g *= g; return g * g;
  }
`;

// the same gust, read on the CPU (for the sound of the wind)
export function gustAt(x, z, t) {
  const ph = (x * 0.8 + z * 0.6) * 0.09 - t * 0.55 + Math.sin((-x * 0.6 + z * 0.8) * 0.045 + t * 0.1) * 1.6;
  const g = 0.5 + 0.5 * Math.sin(ph); return g * g * g * g;
}

// Their one material: wood keeps its colour, leaves take the plant's.
export function leafMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas(), alphaTest: 0.42, side: THREE.DoubleSide });
  const time = { value: 0 };
  m.userData.time = time;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = 'attribute float leaf; varying float vLeaf; uniform float uTime;\n' + GUST_GLSL + sh.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        vLeaf = leaf;
        #ifdef USE_INSTANCING_COLOR
        vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, leaf);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float sway = leaf * 0.012 * position.y;
        transformed.xz += sway * vec2(sin(uTime * 1.3 + instanceMatrix[3].x + position.y * 0.6), cos(uTime * 1.1 + instanceMatrix[3].z + position.x));
        // a gust leans the whole crown downwind (the wind's way turned into the plant's own frame)
        float gs = gust(instanceMatrix[3].xz, uTime);
        float sc = length(instanceMatrix[0].xyz); vec3 lw = transpose(mat3(instanceMatrix)) * vec3(WIND.x, 0.0, WIND.y) / max(1e-4, sc * sc);
        transformed.xz += lw.xz * gs * leaf * 0.022 * position.y * (1.0 + 0.25 * sin(uTime * 4.0 + instanceMatrix[3].x));
        #endif`);
    sh.fragmentShader = 'varying float vLeaf;\n' + sh.fragmentShader
      // sun through the leaves: looking toward it, a crown glows a warm green at its edges and thin parts
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float tr = pow(1.0 - clamp(dot(normalize(vViewPosition), directionalLights[0].direction) * 0.5 + 0.5, 0.0, 1.0), 4.0);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * tr * vLeaf * 0.55 * vec3(1.05, 1.15, 0.7); }
        #endif`)
      .replace('#include <map_fragment>', 'vec4 tx = texture2D(map, vMapUv); diffuseColor.rgb *= mix(vec3(1.0), tx.rgb * 2.7, vLeaf); diffuseColor.a *= mix(1.0, tx.a, vLeaf);\n if (vLeaf * vViewPosition.z > 0.0 && vViewPosition.z < 1.3 + 0.9 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))))) discard; // leaves right in front of the eye melt away')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  return m;
}

// ---------------- grass ----------------
// A square of tufts that stays round the camera; each tuft has its fixed place in the world, and
// reads the ground's height and colour there from two small textures. One draw call.
const SPAN = 56;
const f1 = (v) => v.toFixed(6);
export class Grass {
  constructor(heights, ground, W1, half, count = 7000) {
    const tex = cutout(128, 64, (x) => {
      const r = mulberry32(2);
      for (let i = 0; i < 34; i++) {
        const b = 8 + r() * 112, h = 24 + r() * 38, lean = (r() - 0.5) * 26, w = 1.6 + r() * 1.5, g = x.createLinearGradient(0, 64, 0, 64 - h);
        g.addColorStop(0, grey(0.5)); g.addColorStop(1, grey(0.75 + r() * 0.25));
        x.fillStyle = g; x.beginPath(); x.moveTo(b - w, 64); x.quadraticCurveTo(b - w + lean * 0.3, 64 - h * 0.6, b + lean, 64 - h); x.quadraticCurveTo(b + w + lean * 0.3, 64 - h * 0.6, b + w, 64); x.fill();
      }
    });
    const hTex = new THREE.DataTexture(heights, W1, W1, THREE.RedFormat, THREE.FloatType); hTex.needsUpdate = true;
    const gTex = new THREE.DataTexture(ground, W1, W1); gTex.magFilter = gTex.minFilter = THREE.LinearFilter; gTex.needsUpdate = true;
    const one = new THREE.PlaneGeometry(0.72, 0.36).translate(0, 0.16, 0), base = mergeGeometries([one, one.clone().rotateY(1.57)]);
    const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, base.attributes[k]);
    const r = mulberry32(77), seed = new Float32Array(count * 4); for (let i = 0; i < seed.length; i++) seed[i] = r();
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); geo.instanceCount = count;
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide });
    this.time = { value: 0 }; this.eye = { value: new THREE.Vector2() };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: this.time, uEye: this.eye, uH: { value: hTex }, uG: { value: gTex } });
      sh.vertexShader = `attribute vec4 seed; uniform float uTime; uniform vec2 uEye; uniform sampler2D uH, uG; varying vec3 vGround;${GUST_GLSL}
        float ground(vec2 p) { // exactly on the terrain's triangles
          vec2 f = clamp((p + ${f1(half)}) / ${f1((half * 2) / (W1 - 1))}, 0.0, ${f1(W1 - 1.001)}); ivec2 i = ivec2(f); f -= vec2(i);
          float b = texelFetch(uH, i + ivec2(0, 1), 0).r, d = texelFetch(uH, i + ivec2(1, 0), 0).r;
          float lower = step(f.x + f.y, 1.0), a = texelFetch(uH, i + ivec2(1.0 - lower), 0).r; // the triangle's third corner
          vec2 k = mix(1.0 - f, f, lower);
          return a + mix((b - a) * k.x + (d - a) * k.y, (d - a) * k.x + (b - a) * k.y, lower);
        }\n` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
          vec2 spot = uEye + (fract(seed.xy - uEye / ${f1(SPAN)}) - 0.5) * ${f1(SPAN)};
          float far = length(spot - uEye);
          vec4 gr = texture2D(uG, (spot + ${f1(half)}) / ${f1(half * 2)} * ${f1((W1 - 1) / W1)} + ${f1(0.5 / W1)});
          float rnd = fract(seed.z * 7.13 + seed.w * 3.71), size = (1.0 - smoothstep(${f1(SPAN * 0.3)}, ${f1(SPAN * 0.5)}, far)) * step(seed.w, gr.a * 1.1) * (0.6 + 0.8 * rnd);
          vGround = gr.rgb * gr.rgb * (0.55 + 0.75 * uv.y) * (0.85 + 0.4 * seed.z);
          float sa = sin(seed.z * 6.283), ca = cos(seed.z * 6.283);
          vec3 transformed = vec3(position.x * ca + position.z * sa, position.y, position.z * ca - position.x * sa) * size;
          transformed.xz += vec2(sin(uTime * 1.9 + spot.x * 0.35), cos(uTime * 1.6 + spot.y * 0.3)) * uv.y * 0.06 * size;
          // a gust flattens it downwind and sets it shivering; the bent blades catch the light
          float gs = gust(spot, uTime);
          transformed.xz += (WIND * (0.2 + 0.03 * sin(uTime * 9.0 + seed.z * 40.0)) * gs) * uv.y * size;
          transformed.y -= gs * 0.05 * uv.y * size;
          vGround *= 1.0 + 0.4 * gs * uv.y;
          transformed += vec3(spot.x, ground(spot) - 0.02, spot.y);`);
      sh.fragmentShader = 'varying vec3 vGround;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', 'diffuseColor.rgb *= vGround * 1.5;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false;
  }
}
