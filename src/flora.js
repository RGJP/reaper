// Everything that grows: trees and bushes out of leafy cards, and the grass round the camera.
import * as THREE from 'three/webgpu';
import {
  attribute, texture, uv, vertexColor, mix, vec2, vec3, vec4, float, floor, fract, dot, screenCoordinate, uniform, sin, cos, positionLocal,
  positionGeometry, normalViewGeometry, varying, smoothstep, length, cameraPosition, positionView, Fn, textureLoad, ivec2, clamp, step, transformNormalToView, select, diffuseColor, atan,
} from 'three/tsl';
import { noise } from './surface.js';
import { canopyCover } from './canopy.js';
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
const atlas = () => cutout(512, 512, (x) => {
  const r = mulberry32(11);
  const at = (i, f) => { x.save(); x.beginPath(); x.rect((i & 1) * 256, (i >> 1) * 256, 256, 256); x.clip(); x.translate((i & 1) * 256, (i >> 1) * 256); f(); x.restore(); };
  const stroke = (x0, y0, x1, y1, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  x.lineCap = 'round';
  at(0, () => { // bough: from the trunk on the left to its tip on the right
    const twig = (x0, y0, a, l, w) => {
      const n = Math.ceil(l / 3.2);
      for (let i = 0; i < n; i++) {
        const t = i / n, px = x0 + Math.cos(a) * l * t, py = y0 + Math.sin(a) * l * t;
        for (const s of [-1, 1]) { const b = a + s * (0.75 + r() * 0.4), q = (9 + r() * 7) * (1 - t * 0.5) * w; stroke(px, py, px + Math.cos(b) * q, py + Math.sin(b) * q, 3, grey(0.5 + r() * 0.5)); }
      }
      stroke(x0, y0, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l, 1.6, grey(0.48));
    };
    for (let i = 0; i < 13; i++) { const px = 8 + i * 18, l = (1 - Math.abs(px / 256 - 0.42) * 1.25) * 118; for (const s of [-1, 1]) twig(px, 128, s * (0.95 - i * 0.04 + r() * 0.15), l, 1); }
    twig(4, 128, 0, 238, 1.1);
    x.fillStyle = '#fff'; x.fillRect(0, 0, 22, 22);
  });
  at(1, () => { // spray of leaves
    for (let i = 0; i < 10; i++) { const a = r() * 6.3; stroke(128, 128, 128 + Math.cos(a) * 85, 128 + Math.sin(a) * 85, 2.5, grey(0.3)); }
    for (let i = 0; i < 250; i++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * (92 + 18 * Math.sin(a * 5 + 1)), l = 8 + r() * 7;
      x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(a + (r() - 0.5) * 2);
      x.fillStyle = grey(0.42 + (i / 250) * 0.38 + r() * 0.2); x.beginPath(); x.ellipse(0, 0, l, l * 0.52, 0, 0, 6.3); x.fill(); x.restore();
    }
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
      x.fillStyle = grey(0.34 + 0.4 * (1 - py / 190) + r() * 0.26 + 0.1 * Math.cos(a + 2)); x.beginPath(); x.ellipse(px, py, 6 + r() * 4, 3.5 + r() * 2, r() * 3, 0, 6.3); x.fill();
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
  P.solid(new THREE.ConeGeometry(0.5, 6.0, 6, 1, true).translate(0, 5.8, 0), '#4c4c4c', 2);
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
    P.solid(new THREE.IcosahedronGeometry(R * 0.55, 0).translate(x, y, z), '#7a7a7a', 2);
    const n = Math.round(R * 4.3);
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.4 + r(), s = Math.sqrt(1 - h * h), o = V(Math.cos(a) * s, h, Math.sin(a) * s), at = o.clone().multiplyScalar(R * 0.74).add(c);
      const light = at.clone().sub(mid).normalize().addScaledVector(UP, 0.45).normalize();
      spray(P, at, o, R * (1.05 + r() * 0.25), light, 0.6 + 0.4 * Math.min(1, Math.max(0, (at.y - 2.8) / 4.6)), r);
    }
  }
  return P.geometry();
}
export function bushGeometry() {
  const P = new Pile(), r = mulberry32(21);
  P.solid(new THREE.IcosahedronGeometry(0.7, 0), '#6e6e6e', 2);
  for (let i = 0; i < 15; i++) {
    const h = 1 - (i + 0.3) / 13, a = i * 2.4, s = Math.sqrt(Math.max(0, 1 - h * h)), o = V(Math.cos(a) * s, h, Math.sin(a) * s);
    spray(P, o.clone().multiplyScalar(0.72), o, 0.95, o.clone().addScaledVector(UP, 0.6).normalize(), 0.6 + 0.4 * Math.max(0, h), r);
  }
  return P.geometry();
}
export const firFar = () => crossed(2, 2.95, 10, 2), leafyFar = () => crossed(3, 4.1, 8.7, 2), bushFar = () => crossed(1, 1.1, 1.0, 2, -0.8);

// Per-instance data for plants: where the plant stands (xyz) and its leaf colour packed into w (each
// channel square-rooted to 8 bits). One instanced attribute instead of instanceColor, which would tint
// the bark as well.
export function packTint(c) {
  const q = (v) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255);
  return q(c.r) * 65536 + q(c.g) * 256 + q(c.b);
}
const unpackTint = (w) => {
  const r = floor(w.div(65536)), g = floor(w.sub(r.mul(65536)).div(256)), b = w.sub(r.mul(65536)).sub(g.mul(256));
  return vec3(r, g, b).div(255).pow(2);
};
// the fixed fine pattern leaves dissolve in (interleaved gradient noise, per pixel)
export const dither = () => fract(fract(dot(floor(screenCoordinate.xy), vec2(0.06711056, 0.00583715))).mul(52.9829189));

let atlasTex = null;
export const leafAtlas = () => atlasTex || (atlasTex = atlas());
export const LEAF_TIME = uniform(0);

// Their one material: wood keeps its colour, leaves take the plant's (from iorig, when `tinted`). With
// `fade`, the plant dissolves in or out with distance over the last `band` metres before `reach`; the
// near (real) plant and the far (flat picture) one use complementary halves of the same pattern.
// 1 when the world is drawn multisampled (the graphics setting): plants then cross-fade through
// coverage, smooth within each pixel, rather than through the dither pattern
export const LEAF_MSAA = uniform(0);
class LeafMaterial extends THREE.MeshStandardNodeMaterial {
  setupDiffuseColor(builder) {
    super.setupDiffuseColor(builder);
    if (this.fadeAlpha) diffuseColor.a.mulAssign(this.fadeAlpha); // after the alpha test: coverage, not cut-off
  }
}
export function leafMaterial({ tinted = false, fade = null } = {}) {
  const m = new LeafMaterial({ side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
  // leaf: 0 wood, 1 leafy card, 2 the solid crown inside the cards
  const leafRaw = attribute('leaf', 'float'), leaf = leafRaw.min(1), core = step(1.5, leafRaw), io = tinted || fade ? attribute('iorig', 'vec4') : null;
  const tx = texture(leafAtlas(), uv());
  const tint = tinted ? mix(vec3(1), unpackTint(io.w), leaf) : vec3(1);
  // bark: ridges running up the wood, round the trunk (the wood is everything that is not leaf)
  const P = positionGeometry, around = atan(P.z, P.x).div(Math.PI); // two whole turns of the (tiling) noise round the trunk: no seam
  const bn = noise(vec2(around.mul(3), P.y.mul(0.5))), bk = bn.r.mul(0.6).add(bn.b.mul(0.4)); // one fetch (the leaves pay for it too)
  const bark = mix(vec3(bk.mul(0.75).add(0.55)), vec3(1), leaf).mul(mix(float(1), bk.mul(1.1).add(0.45), core)); // and mottled crowns
  m.colorNode = vertexColor().rgb.mul(tint).mul(mix(vec3(1), tx.rgb.mul(2.7), leaf)).mul(bark);
  m.roughnessNode = mix(float(0.92), float(0.78), leaf);
  m.opacityNode = mix(float(1), tx.a, leaf);
  m.alphaTest = 0.42; m.alphaToCoverage = true;
  // the wind: leaves sway, more of them the higher up the plant
  const ph = io ? io.xz : positionLocal.xz.mul(0.15);
  const sway = leaf.mul(0.012).mul(positionGeometry.y);
  m.positionNode = positionLocal.add(vec3(sin(LEAF_TIME.mul(1.3).add(ph.x).add(positionGeometry.y.mul(0.6))), 0, cos(LEAF_TIME.mul(1.1).add(ph.y).add(positionGeometry.x))).mul(sway));
  // lit the same from either side of a card (no flipped normals at the back)
  m.normalNode = normalViewGeometry;
  const fadeK = fade ? varying(smoothstep(fade.reach - fade.band, fade.reach, length(io.xyz.sub(cameraPosition)))) : null;
  const eye = positionView.z.negate();
  m.maskNode = Fn(() => {
    const d = dither();
    // leaves right in front of the eye melt away
    const ok = LEAF_MSAA.greaterThan(0.5).or(leaf.greaterThan(0).and(eye.lessThan(d.mul(0.9).add(1.3))).not()).toVar();
    if (fade) ok.assign(ok.and(LEAF_MSAA.greaterThan(0.5).or(fade.near ? d.greaterThanEqual(fadeK) : d.lessThan(fadeK))));
    return ok;
  })();
  const melt = mix(float(1), smoothstep(1.3, 2.2, eye), step(0.001, leaf));
  // staggered: across the band one of the two is always whole while the other comes or goes (coverage
  // patterns of a and 1 - a overlap rather than complement, so a plain cross-fade would show the sky)
  m.fadeAlpha = select(LEAF_MSAA.greaterThan(0.5), fade ? clamp((fade.near ? fadeK.oneMinus() : fadeK).mul(2), 0, 1).mul(melt) : melt, float(1));
  m.userData.time = LEAF_TIME;
  return m;
}

// ---------------- grass ----------------
// A square of tufts that stays round the camera; each tuft has its fixed place in the world, and
// reads the ground's height and colour there from two small textures. One draw call.
const SPAN = 56;
export class Grass {
  constructor(heights, ground, W1, half, count = 9000) {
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
    this.max = count; this.geo = geo;
    this.time = uniform(0); this.eye = uniform(new THREE.Vector2()); this.span = uniform(SPAN);
    const sd = attribute('seed', 'vec4'), eye = this.eye, span = this.span, cs = (half * 2) / (W1 - 1);
    // exactly on the terrain's triangles
    const H = (i) => textureLoad(hTex, i).r;
    const groundAt = (p) => {
      const f0 = clamp(p.add(half).div(cs), 0, W1 - 1.001), i = ivec2(f0), f = f0.sub(vec2(i));
      const b = H(i.add(ivec2(0, 1))), d = H(i.add(ivec2(1, 0)));
      const lower = step(f.x.add(f.y), 1), o = ivec2(float(1).sub(lower)), a = H(i.add(o));
      const k = mix(f.oneMinus(), f, lower);
      return a.add(mix(b.sub(a).mul(k.x).add(d.sub(a).mul(k.y)), d.sub(a).mul(k.x).add(b.sub(a).mul(k.y)), lower));
    };
    const spot = eye.add(fract(sd.xy.sub(eye.div(span))).sub(0.5).mul(span));
    const far = length(spot.sub(eye));
    const gr = texture(gTex, spot.add(half).div(half * 2).mul((W1 - 1) / W1).add(0.5 / W1)).level(0);
    const rnd = fract(sd.z.mul(7.13).add(sd.w.mul(3.71)));
    const size = smoothstep(span.mul(0.3), span.mul(0.5), far).oneMinus().mul(step(sd.w, gr.a.mul(1.1))).mul(rnd.mul(0.8).add(0.6));
    const vGround = varying(gr.rgb.mul(gr.rgb).mul(uv().y.mul(0.75).add(0.55)).mul(sd.z.mul(0.4).add(0.85)));
    const sa = sin(sd.z.mul(6.283)), ca = cos(sd.z.mul(6.283)), P = positionGeometry;
    const rot = vec3(P.x.mul(ca).add(P.z.mul(sa)), P.y, P.z.mul(ca).sub(P.x.mul(sa))).mul(size);
    const sway = vec2(sin(this.time.mul(1.9).add(spot.x.mul(0.35))), cos(this.time.mul(1.6).add(spot.y.mul(0.3)))).mul(uv().y.mul(0.06).mul(size));
    const mat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    mat.positionNode = rot.add(vec3(sway.x, 0, sway.y)).add(vec3(spot.x, groundAt(spot).sub(0.02), spot.y));
    const t = texture(tex, uv());
    mat.colorNode = t.rgb.mul(vGround).mul(1.5);
    mat.opacityNode = t.a; mat.alphaTest = 0.4; mat.alphaToCoverage = true;
    mat.normalNode = transformNormalToView(vec3(0, 1, 0));
    mat.aoNode = float(1).sub(canopyCover().mul(0.45)); // shut in under the trees, like the ground
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false;
  }
  // how much of it is drawn and how far out it reaches (the graphics setting)
  setDetail(share, span) { this.geo.instanceCount = Math.round(this.max * share); this.span.value = span; }
}
