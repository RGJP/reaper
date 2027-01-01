// Small math / random helpers shared by every module.

export function mulberry32(seed) {
  let a = seed >>> 0; const next = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.at = (v) => (v === undefined ? a : (a = v)); return next; // (how far along it is)
}
export const ISLAND = 31337; // the dice the island was thrown with: the same one for everybody, made ready beforehand (isle.js)

// how far he asks for one way against the other, -1 to 1: two keys, or the left stick of a controller, by as much as it is pushed
export const axis = (input, pos, neg) => (input.axis ? input.axis(pos, neg) : (input.down(pos) ? 1 : 0) - (input.down(neg) ? 1 : 0));
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const dampAngle = (a, b, rate, dt) => a + angleWrap(b - a) * (1 - Math.exp(-rate * dt));
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
export function weightedIndex(rng, weights) {
  let sum = 0;
  for (const w of weights) sum += w;
  let r = rng() * sum;
  for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i; }
  return weights.length - 1;
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y) {
  switch (h & 7) {
    case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y;
    case 4: return x; case 5: return -x; case 6: return y; default: return -y;
  }
}

export class Noise2D {
  constructor(rand) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }
  noise(x, y) {
    const X = Math.floor(x), Y = Math.floor(y);
    const xi = X & 255, yi = Y & 255, xf = x - X, yf = y - Y;
    const u = fade(xf), v = fade(yf), p = this.perm;
    const aa = p[p[xi] + yi], ab = p[p[xi] + yi + 1], ba = p[p[xi + 1] + yi], bb = p[p[xi + 1] + yi + 1];
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v);
  }
}

export function fbm(n, x, y, oct = 4) {
  let a = 1, f = 1, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) { s += n.noise(x * f, y * f) * a; norm += a; a *= 0.5; f *= 2; }
  return s / norm;
}
