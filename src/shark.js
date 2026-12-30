// The great white: a smooth body drawn over measured outlines (from a side view: nose, back, belly, tail), fins with a real thickness, a mouth
// that is an opening with teeth and a jaw that drops, and a skin worked out for each point of it: grey above, white below with a ragged line
// between, gill slits, nostril, pores and old scratches. Nose towards -z, one unit long.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const L = 1177, Z = (x) => (x - 10) / L - 0.5, Y = (y) => (245 - y) / L; // (the outlines are in the picture's own measure, 1177 from end to end)
// a smooth line through points [x, value]
function line(pts) {
  const n = pts.length, m = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; if (!i || i === n - 1) return (b[1] - a[1]) / (b[0] - a[0]); const d0 = (p[1] - a[1]) / (p[0] - a[0]), d1 = (b[1] - p[1]) / (b[0] - p[0]); return d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); });
  return (x) => { if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1]; let i = 0; while (x > pts[i + 1][0]) i++; const [a, u] = pts[i], [b, v] = pts[i + 1], h = b - a, t = (x - a) / h, t2 = t * t, t3 = t2 * t; return u * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + v * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2); };
}
const TOP = line([[10, 231], [16, 225], [30, 218], [60, 207], [110, 191], [200, 172], [300, 155], [400, 145], [490, 142], [600, 157], [700, 178], [800, 198], [900, 213], [985, 223], [1060, 234], [1084, 239]]);
const LOW = line([[10, 233], [16, 243], [30, 256], [60, 274], [95, 290], [130, 312], [200, 340], [300, 362], [400, 372], [500, 368], [600, 357], [700, 338], [800, 306], [900, 277], [985, 259], [1060, 247], [1084, 241]]);
const WIDE = line([[10, 1], [16, 10], [30, 20], [60, 37], [110, 59], [200, 80], [300, 91], [400, 95], [500, 94], [600, 85], [700, 69], [800, 50], [900, 31], [985, 19], [1060, 9], [1084, 2]]);
const MID = line([[10, 232], [60, 238], [110, 244], [250, 252], [430, 252], [700, 252], [900, 243], [1084, 240]]); // how high he is widest
const EDGE = line([[10, 252], [25, 252], [70, 259], [100, 264], [160, 266], [200, 276], [240, 286], [320, 286], [400, 322], [480, 316], [520, 300], [570, 292], [650, 300], [735, 294], [765, 268], [850, 252], [950, 246], [1040, 244], [1090, 238]]); // where the grey ends
const LIP = line([[86, 286], [100, 284], [125, 279], [160, 270], [200, 262]]); // the line of the mouth, back to its corner
const KEEL = (x) => 7 * clamp((x - 900) / 90, 0, 1) * clamp((1085 - x) / 40, 0, 1);

// a point on the skin; a: 0 along the back, half a turn along the belly
function skin(x, a) {
  const c = Math.cos(a), s = Math.sin(a), m = MID(x), t = c > 0 ? m - TOP(x) : LOW(x) - m, w = WIDE(x), k = KEEL(x) * Math.exp(-((c / 0.22) ** 2)) * Math.sign(s);
  return [(Math.sign(s) * Math.abs(s) ** 0.94 * w + k) / L, Y(m - Math.sign(c) * Math.abs(c) ** 0.94 * t), Z(x)];
}
// where the line of the mouth meets the skin at x: how far out
function lipAt(x, d = 0) { const m = MID(x), t = LOW(x) - m, h = (LIP(x) + d - m) / t; return h >= 1 ? 0 : Math.sin(Math.acos(h ** (1 / 0.94))) ** 0.94 * WIDE(x) / L; }
const HX = 170, jawAt = (x, y) => (x < 60 ? 0 : clamp((LIP(Math.min(x, 165)) - 1 - (245 - y * L)) / -9, 0, 1) * clamp((HX + 34 - x) / 40, 0, 1) * clamp((x - 80) / 8, 0, 1)); // what hangs on the lower jaw

export function sharkGeo() {
  const pos = [], nor = [], kind = [], rim = [], jaw = [], idx = [];
  // part: 0 skin, 1 upright fins, 2 flat fins, 3 eye, 4 inside of the mouth, 5 tooth; P: rows of points, closed round or open
  const sheet = (P, part, { round = false, flip = false, J = () => 0, R = () => 0 } = {}) => {
    const rows = P.length, n = P[0].length, base = pos.length / 3, N = P.map((r) => r.map(() => new THREE.Vector3())), a = new THREE.Vector3(), b = new THREE.Vector3(), tri = (i, j, k) => { const A = P[i[0]][i[1]], B = P[j[0]][j[1]], C = P[k[0]][k[1]]; a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]).cross(b.set(C[0] - A[0], C[1] - A[1], C[2] - A[2])); if (flip) a.negate(); if (a.lengthSq() < 1e-18) return; for (const q of [i, j, k]) N[q[0]][q[1]].add(a); idx.push(...(flip ? [i, k, j] : [i, j, k]).map((q) => base + q[0] * n + q[1])); };
    for (let r = 0; r < rows - 1; r++) for (let i = 0; i < (round ? n : n - 1); i++) { const e = (i + 1) % n; tri([r, i], [r + 1, i], [r, e]); tri([r, e], [r + 1, i], [r + 1, e]); }
    P.forEach((row, r) => row.forEach((q, i) => { const v = N[r][i]; if (v.lengthSq() < 1e-20) v.set(0, 0, r ? 1 : -1); v.normalize(); pos.push(...q); nor.push(v.x, v.y, v.z); kind.push(part); rim.push(R(q, r, i)); jaw.push(J(q, r, i)); }));
  };
  // ---- the body: closer rings where there is more to see, at the head ----
  const xs = [10, 11.5, 14, 18, 24, 31, 39, 48, 57, 66, 74, 81]; for (let x = 87; x <= 176; x += 5.2) xs.push(x); for (let x = 186; x < 420; x += 18) xs.push(x); for (let x = 420; x < 900; x += 30) xs.push(x); for (const x of [900, 925, 950, 975, 1000, 1025, 1050, 1070, 1084]) xs.push(x);
  const SEG = 44; sheet(xs.map((x) => Array.from({ length: SEG }, (_, i) => skin(x, i / SEG * Math.PI * 2))), 0, { round: true, J: (q) => jawAt((q[2] + 0.5) * L + 10, q[1]), R: (q) => q[1] - Y(EDGE((q[2] + 0.5) * L + 10)) });
  // ---- fins: [front, back] of each slice out from the root, rounded in front and thin behind ----
  const foil = [[0, 0], [0.04, 0.55], [0.14, 0.9], [0.32, 1], [0.6, 0.66], [0.85, 0.26], [1, 0.03], [0.85, -0.26], [0.6, -0.66], [0.32, -1], [0.14, -0.9], [0.04, -0.55]];
  const fin = (rows, part, thick, place) => { // rows: [s, front, back], each a point; place(s, p, off) to x y z
    const S = [], n = rows.length, N = Math.max(12, n * 3); for (let i = 0; i <= N; i++) { const s = i / N; let k = 0; while (k < n - 2 && s > rows[k + 1][0]) k++; const A = rows[Math.max(0, k - 1)], B = rows[k], C = rows[k + 1], D = rows[Math.min(n - 1, k + 2)], u = clamp((s - B[0]) / (C[0] - B[0]), 0, 1), cr = (a, b, c, d) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u), mix = (w) => [0, 1].map((e) => cr(A[w][e], B[w][e], C[w][e], D[w][e]));
      const f = mix(1), b = mix(2), rag = s > 0.12 && s < 0.97 ? 1.6 * Math.sin(i * 2.9 + part) : 0; b[0] += rag; const c = Math.hypot(b[0] - f[0], b[1] - f[1]) / L, t = c * lerp(thick, thick * 0.55, s) * 0.5; S.push(foil.map(([q, h]) => place(s, [f[0] + (b[0] - f[0]) * q, f[1] + (b[1] - f[1]) * q], h * t))); }
    return S;
  };
  const upright = (rows, thick, flip) => sheet(fin(rows, 1, thick, (s, p, o) => [o, Y(p[1]), Z(p[0])]), 1, { round: true, flip });
  upright([[0, [470, 150], [606, 172]], [0.08, [486, 137], [640, 159]], [0.16, [497, 120], [616, 141]], [0.35, [513, 95], [602, 110]], [0.6, [538, 59], [595, 72]], [0.82, [566, 33], [594, 42]], [1, [593, 21], [596, 25]]], 0.13, true);
  upright([[0, [866, 214], [900, 220]], [0.2, [876, 204], [915, 212]], [0.5, [887, 197], [906, 203]], [1, [902, 188], [905, 190]]], 0.12, true);
  upright([[0, [882, 268], [910, 262]], [0.2, [891, 274], [926, 270]], [0.55, [905, 282], [918, 279]], [1, [921, 291], [924, 289]]], 0.12, false);
  upright([[0, [960, 236], [1050, 243]], [0.1, [1002, 219], [1088, 226]], [0.26, [1025, 180], [1104, 186]], [0.42, [1046, 147], [1113, 156]], [0.58, [1076, 114], [1130, 129]], [0.74, [1110, 87], [1150, 106]], [0.83, [1132, 73], [1159, 98]], [0.87, [1144, 66], [1171, 98]], [0.94, [1166, 57], [1177, 77]], [1, [1186, 52], [1188, 55]]], 0.12, true);
  upright([[0, [960, 240], [1050, 240]], [0.14, [1004, 262], [1086, 250]], [0.36, [1027, 296], [1098, 284]], [0.6, [1056, 328], [1109, 316]], [0.82, [1093, 357], [1122, 347]], [1, [1132, 375], [1135, 376]]], 0.12, false);
  for (const s of [-1, 1]) {
    const flat = (rows, thick, out) => { const N = fin(rows, 2, thick, (u, p, o) => { const [x, y, up] = out(u); return [s * (x + o * 0.75), Y(p[1] + y) + o * up, Z(p[0])]; }); sheet(N, 2, { round: true, flip: s > 0 }); };
    // breast fins: long sickles, out, down and back
    flat([[0, [380, 0], [480, 6]], [0.1, [396, 0], [505, 5]], [0.2, [407, 0], [538, 0]], [0.32, [418, 0], [532, 0]], [0.5, [438, 0], [535, 0]], [0.7, [472, 0], [552, 0]], [0.87, [518, 0], [570, 0]], [1, [586, 0], [590, 0]]], 0.12, (u) => [0.05 + 0.165 * u - 0.015 * u * u, 306 + 150 * u + 26 * u * u, 0.8]);
    flat([[0, [726, 0], [776, 0]], [0.25, [742, 0], [800, 0]], [0.6, [772, 0], [799, 0]], [1, [806, 0], [810, 0]]], 0.13, (u) => [0.02 + 0.05 * u, 312 + 32 * u, 0.8]);
    // the eye: a bead set into the side of the head
    { const e = skin(110, s * (Math.PI / 2 - 0.36)), r = 0.0078, ball = []; for (let i = 0; i <= 7; i++) ball.push(Array.from({ length: 12 }, (_, k) => { const a = i / 7 * Math.PI, b = k / 12 * Math.PI * 2; return [e[0] * 0.95 + s * r * Math.cos(a) * 0.72, e[1] + r * Math.sin(a) * Math.cos(b), e[2] + r * Math.sin(a) * Math.sin(b)]; })); sheet(ball, 3, { round: true, flip: s > 0, R: (q, i) => i / 7 }); }
  }
  // ---- the mouth: a hollow closed on every side, black a hand's breadth in; gums all round it, and the teeth in them ----
  const loop = (low) => { // from the middle of the front back to the corner, along the edge of the skin above or below the opening
    const N = 40, row = []; let was = null, len = 0; for (let i = 0; i <= N; i++) { const x = lerp(low ? 107 : 88, 163, (i / N) ** 1.35), u = clamp((164 - x) / 36, 0, 1), d = low ? 11 * u * u * (3 - 2 * u) : -1, p = [lipAt(x, d), Y(LIP(x) + d), Z(x)]; if (!i) p[0] = 0; if (was) len += Math.hypot(p[0] - was[0], p[1] - was[1], p[2] - was[2]); row.push([len, p]); was = p; }
    return (t) => { const l = Math.min(1, Math.abs(t)) * len, s = t < 0 ? -1 : 1; let i = 0; while (i < N - 1 && row[i + 1][0] < l) i++; const [a, p] = row[i], [b, q] = row[i + 1], u = (l - a) / (b - a || 1), v = p.map((w, k) => lerp(w, q[k], u)); v[0] *= s; return v; };
  };
  const LIPS = [loop(0), loop(1)], TS = Array.from({ length: 33 }, (_, i) => { const u = i / 16 - 1; return Math.sign(u) * Math.abs(u) ** 1.15; });
  { const rows = [], deep = [], hang = []; for (const low of [0, 1]) for (const k of low ? [1, 0.75, 0.5, 0.25, 0.1, 0] : [0, 0.1, 0.25, 0.5, 0.75, 1]) { deep.push(k); hang.push(low ? 1 - k * 0.5 : k * 0.5); rows.push(TS.map((t) => { const p = LIPS[low](t); return [p[0] * 0.97 * (1 - k * 0.8), lerp(p[1], Y(268), k) + (low ? -0.012 : 0.02) * Math.sin(k * Math.PI) * (1 - Math.abs(t) * 0.7), lerp(p[2], Z(215), k)]; })); }
    sheet(rows, 4, { J: (q, r) => hang[r], R: (q, r) => deep[r] });
    for (const e of [0, TS.length - 1]) sheet([0, 1, 2, 3, 4, 5].map((k) => [rows[k][e], rows[11 - k][e]]), 4, { J: (q, k, i) => hang[i ? 11 - k : k], R: (q, k) => Math.max(0.1, deep[k]) }); } // (and its two sides, in the corners)
  for (const low of [0, 1]) { const N = TS.map((t) => { const p = LIPS[low](t), r = 0.0027 * (1 - 0.45 * Math.abs(t)); return Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2, o = r * Math.cos(a) * 0.8, l = Math.hypot(p[0], 0.03); return [p[0] * (low ? 0.94 : 0.955) + o * p[0] / l, p[1] + (low ? r * (0.35 + Math.sin(a)) : -r * (1.1 + Math.sin(a))), p[2] + 0.0045 - o * 0.03 / l]; }); }); sheet(N, 4, { round: true, J: () => low, R: () => -1 }); }
  for (const s of [-1, 1]) for (const low of [0, 1]) for (const back of [0, 1]) { const n = low ? 9 : 8; for (let k = 0; k < n; k++) {
    const mid = (k + 0.5) / n * 0.93, w = 0.93 / n * (low ? 0.33 : 0.49), big = (low ? 0.0165 : 0.0195) * (back ? 0.72 : 1) * (1 - 0.62 * (k / n) ** 1.4), dir = low ? 1 : -1, on = (t, y, inn) => { const p = LIPS[low](t); return [s * p[0] * (inn - back * 0.1), p[1] + dir * (y + (low ? 0.002 : 0.0035 * (1 - 0.4 * t))), p[2] + 0.002 + back * 0.008]; };
    const root = low ? 0 : -0.0065, a = on(mid - w, root, 0.95), b = on(mid + w, root, 0.95), t = on(mid + 0.012, big, 0.9), m = on(mid, big * 0.2, 1), base = pos.length / 3; for (const [q, nx, nz] of [[a, s * 0.2, -1], [b, s, -0.2], [t, s * 0.6, -0.7], [m, s * 0.7, -0.7]]) { pos.push(...q); nor.push(nx, 0, nz); kind.push(5); rim.push(q === t ? big : 0); jaw.push(low); } idx.push(base, base + 3, base + 2, base + 3, base + 1, base + 2);
  } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1)); g.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1)); g.setAttribute('jaw', new THREE.Float32BufferAttribute(jaw, 1)); g.setIndex(idx); return g;
}

const f = (v) => v.toFixed(5), GILLS = [327, 345, 362, 378, 395];
// way: where his tail is in its beat, how far he bends, how strong the beat is; and 4.2, up to one more as the mouth opens, below that as he fades away
export function sharkMaterial(uniforms) {
  return new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide, fog: false,
    vertexShader: `attribute vec4 way; attribute float kind, rim, jaw; varying vec3 vP, vN, vE, vL; varying float vD, vK, vR, vF, vS;
      void main() {
        vec3 p = position, n = normal; float gape = clamp(way.w - 4.2, 0.0, 1.0), a = gape * 0.86 * jaw, s = sin(a), c = cos(a); vF = clamp((4.2 - way.w) * 0.25, 0.0, 1.0); vP = position; vL = normal; vK = kind; vR = rim; vS = instanceColor.r;
        if (kind > 4.5) p.y += (jaw > 0.5 ? -0.85 : 0.85) * rim * (1.0 - gape); // (the gums cover more of them while it is shut)
        float dy = p.y - ${f(Y(268))}, dz = ${f(Z(HX))} - p.z; if (jaw > 0.0 && dz > -0.02) { p.y = ${f(Y(268))} + dy * c - max(dz, 0.0) * s; p.z = ${f(Z(HX))} - dz * c - dy * s * step(0.0, dz); }
        if (p.z < -0.35) p.y += gape * 0.016 * smoothstep(0.35, 0.42, -p.z) * (1.0 - jaw); // (the snout lifts a little)
        float w = p.z + 0.5, arg = way.x - p.z * 4.2, amp = way.z * (0.15 + w * w); p.x += sin(arg) * amp + way.y * p.z * p.z;
        float lean = -4.2 * cos(arg) * amp + sin(arg) * way.z * 2.0 * w + way.y * 2.0 * p.z; n.z -= n.x * lean; // (the skin turns with the bend)
        vec3 q = (instanceMatrix * vec4(p, 1.0)).xyz; vN = mat3(instanceMatrix) * n; vE = cameraPosition - q; vec4 v = viewMatrix * vec4(q, 1.0); vD = length(v.xyz); gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `uniform sampler2D uNoise; uniform vec3 uWater, uSun, uTint; uniform float uLight, uNear, uFar; varying vec3 vP, vN, vE, vL; varying float vD, vK, vR, vF, vS;
      float N2(vec2 p) { return texture2D(uNoise, p).r; }
      void main() {
        if (vF > 0.0 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < vF) discard;
        vec3 N = normalize(vN), E = normalize(vE), c; float gloss = 0.16, dent = 0.0, inside = 0.0, lx = (vP.z + 0.5) * ${L}.0 + 10.0, ly = 245.0 - vP.y * ${L}.0; if (vK > 3.5 && dot(N, E) < 0.0) N = -N;
        vec2 q = vec2(vP.z, vP.y + vP.x * 0.6); float m = N2(q * 2.3), h = N2(q * 9.0 + 0.3), r = N2(q * 31.0 + 0.7);
        vec3 grey = mix(vec3(0.062, 0.073, 0.084), vec3(0.128, 0.146, 0.162), smoothstep(0.25, 0.75, m * 0.6 + h * 0.4)) * (0.82 + 0.36 * r), white = vec3(0.8, 0.8, 0.77) * (0.86 + 0.16 * h + 0.06 * r);
        if (vK < 0.5) {
          // the mouth: what lies between the lips is open
          float lip = ly - (${f(LIP(86))} + (lx - 86.0) * -0.13 - max(lx - 86.0, 0.0) * max(lx - 86.0, 0.0) * 0.0011), open = 11.0 * smoothstep(164.0, 128.0, lx) + 1.0;
          if (lx > 86.0 && lx < 164.0 && lip > -1.5 && lip < open && vP.y < 0.0) discard;
          float jag = (N2(vec2(vP.z * 14.0, vP.y * 5.0 + 0.2)) - 0.5) * 0.02 * smoothstep(20.0, 110.0, lx) + (N2(vec2(vP.z * 41.0, vP.y * 30.0)) - 0.5) * 0.013 * smoothstep(20.0, 80.0, lx), up = smoothstep(-0.0012, 0.0012, vR + jag);
          vec3 back = mix(grey * 1.12, grey * vec3(0.78, 0.74, 0.7), smoothstep(0.03, 0.085, vP.y)); c = mix(white, back, up);
          // gills: five slits, each skin flap standing a little proud of the next
          float g = 0.0, dark = 0.0, tall = smoothstep(196.0, 212.0, ly) * (1.0 - smoothstep(316.0, 332.0, ly)); ${GILLS.map((x, i) => `{ float d = lx - (${x}.0 + ${(6 - i * 1.5).toFixed(1)} * sin((ly - 200.0) * 0.024) - (ly - 262.0) * 0.05); dark += 1.0 - smoothstep(0.8, 2.6, abs(d)); g += d > 0.0 ? exp(-d * 0.16) : -exp(d * 0.3) * 0.7; }`).join(' ')}
          c *= 1.0 - 0.86 * clamp(dark, 0.0, 1.0) * tall; dent = g * tall * 0.34;
          float nose = length(vec2((lx - 63.0) * 0.5 + (ly - 246.0) * 0.55, (ly - 246.0) * 0.8 - (lx - 63.0) * 0.5)); c *= 1.0 - 0.85 * (1.0 - smoothstep(2.0, 4.6, nose)); // nostril
          float eye = length(vec2(lx - 110.0, ly - 226.0)); c *= mix(0.45, 1.0, smoothstep(10.0, 17.0, eye)); // the socket
          c *= mix(1.0, 0.6 + 0.4 * smoothstep(0.0, 0.5, N2(vec2(lx, ly) * 0.021)), 0.35); float pore = smoothstep(0.7, 0.76, N2(vec2(lx * 0.0071 + ly * 0.0023, ly * 0.0083 - lx * 0.0019) * 2.0)); c *= 1.0 - 0.3 * pore * up;
          float cut = smoothstep(0.012, 0.0, abs(N2(vec2(lx * 0.0016 + ly * 0.004, ly * 0.0023)) - 0.5)); c = mix(c, c * 1.35 + 0.02, cut * 0.45 * up); // old scratches
        } else if (vK < 1.5) { c = grey * (0.92 + 0.25 * N2(vec2(vP.z * 26.0, vP.y * 7.0))); gloss = 0.12; }
        else if (vK < 2.5) { float under = smoothstep(0.1, -0.15, vL.y), tip = smoothstep(395.0, 445.0, ly + (h - 0.5) * 40.0); c = grey * (0.85 + 0.25 * N2(vec2(vP.z * 26.0, vP.x * 9.0))); c = mix(c, white * 0.95, under * (1.0 - tip)); gloss = 0.12; }
        else if (vK < 3.5) { c = mix(vec3(0.004), vec3(0.05, 0.055, 0.07), smoothstep(0.24, 0.3, vR) * (1.0 - smoothstep(0.36, 0.42, vR))); gloss = 1.0; }
        else if (vK < 4.5) { if (vR < -0.5) { c = mix(vec3(0.17, 0.085, 0.08), vec3(0.29, 0.18, 0.168), h) * (0.8 + 0.4 * r); gloss = 0.1; } else { float d = smoothstep(0.0, 0.26, vR); c = mix(vec3(0.24, 0.055, 0.05), vec3(0.002), d); gloss = 0.2 * (1.0 - d); inside = d; } }
        else { c = vec3(0.88, 0.86, 0.78) * (0.74 + 14.0 * vR); gloss = 0.4; }
        float sun = max(dot(N, uSun), 0.0), l = 0.6 + 0.2 * N.y + 0.62 * sun + dent; vec3 H = normalize(E + uSun); float sp = pow(max(dot(N, H), 0.0), vK > 2.5 && vK < 3.5 ? 90.0 : 22.0) * gloss * step(0.0, dot(N, uSun)), edge = pow(1.0 - max(dot(N, E), 0.0), 3.0);
        vec3 lit = (c * vS * max(l, 0.12) + sp) * uTint * (0.08 + 0.92 * uLight) * 1.25; lit = mix(lit, uWater * 1.25, edge * 0.28 * (1.0 - inside));
        gl_FragColor = vec4(mix(lit, uWater, smoothstep(uNear - 4.0, uFar, vD)), 1.0);
        #include <colorspace_fragment>
      }` });
}
