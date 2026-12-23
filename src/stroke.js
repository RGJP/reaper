// The breaststroke, one cycle from 0 to 1, as the places the limbs pass through; in between they move smoothly.
//   0 to 0.3 the glide, stretched out; 0.3 to 0.62 the pull; the arms go forward again as the heels come up; 0.68 to 0.88 the kick
export const STROKE = {
  // how far the chest is up out of the water
  body: [[0, 0], [0.3, 0.02], [0.46, 0.6], [0.56, 1], [0.68, 0.5], [0.8, 0.05]],
  // the right hand from the middle of the shoulders: out to the side, ahead, in front of the chest (down in the water, less than nothing); the turn of the palm
  arms: [[0, 0.09, 1.1, -0.1, 0], [0.28, 0.09, 1.1, -0.1, 0], [0.39, 0.42, 0.9, -0.16, 0.5], [0.47, 0.5, 0.6, -0.22, 0.3], [0.54, 0.3, 0.36, -0.32, -0.4], [0.6, 0.1, 0.42, -0.3, -0.5], [0.7, 0.07, 0.8, -0.14, -0.1], [0.78, 0.09, 1.1, -0.1, 0]],
  // the right leg: thigh forward, thigh out to the side, turned about its length, knee, ankle (pointed is less than nothing)
  legs: [[0, 0.02, 0.05, 0, -0.08, -0.9], [0.44, 0.02, 0.05, 0, -0.1, -0.9], [0.56, 0.32, 0.2, 0.05, -1.25, -0.5], [0.64, 0.6, 0.34, 0.2, -2.05, 0.25], [0.7, 0.62, 0.52, 0.55, -1.75, 0.5], [0.77, 0.3, 0.6, 0.45, -0.75, 0.2], [0.84, 0.06, 0.3, 0.1, -0.15, -0.5], [0.9, 0.0, 0.05, 0, -0.06, -0.9]],
};
// A cubic through the places, round and round, that never overshoots where one is held.
export function sample(keys, p, out) {
  const n = keys.length, m = keys[0].length - 1; out = out || new Float32Array(m);
  let i = n - 1; while (i > 0 && keys[i][0] > p) i--;
  const K = (j) => keys[((j % n) + n) % n], T = (j) => K(j)[0] + Math.floor(j / n), t0 = T(i), t1 = T(i + 1), d = t1 - t0, u = (p - t0) / d, u2 = u * u, u3 = u2 * u;
  for (let c = 1; c <= m; c++) {
    const a = K(i)[c], b = K(i + 1)[c], s = (b - a) / d, sl = (j) => (K(j + 1)[c] - K(j)[c]) / (T(j + 1) - T(j)), way = (x, y) => (x * y <= 0 ? 0 : 2 * x * y / (x + y)); // (harmonic mean: level at a hold or a turn)
    out[c - 1] = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * d * way(sl(i - 1), s) + (3 * u2 - 2 * u3) * b + (u3 - u2) * d * way(s, sl(i + 1));
  }
  return out;
}
