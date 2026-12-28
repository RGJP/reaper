// A wood fire: tongues of flame that lean, tear and break off at the top, coloured by how hot they are; the coals they stand
// on; sparks, a little smoke, and the light it all throws on the ground round it, which counts for little by day and a lot by
// night. All of one fire is a handful of small cards in a single draw, moved and shaped by the graphics chip.
import * as THREE from 'three';
import { noiseMap } from './surface.js';

const GLOW = 0, COALS = 1, SMOKE = 2, FLAME = 3, SPARK = 4;
// what it is made of, from the back to the front: kind, a number of its own, and where in the fire (x, z, size)
const PARTS = [[GLOW, 0, 0, 0, 1], [COALS, 0, 0, 0, 1]];
for (let i = 0; i < 6; i++) PARTS.push([SMOKE, i / 6, 0, 0, 1]);
for (const [x, z, s] of [[-0.2, -0.16, 0.74], [0.24, -0.1, 0.66], [0, 0.02, 1], [-0.14, 0.2, 0.55], [0.17, 0.2, 0.48]]) PARTS.push([FLAME, PARTS.length * 0.371 % 1, x, z, s]);
for (let i = 0; i < 18; i++) PARTS.push([SPARK, (i * 0.618) % 1, 0, 0, 1]);

const T = { value: 0 }; let geo = null, mat = null;
function make(light) {
  geo = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(2, 2); geo.setIndex(q.index); geo.setAttribute('position', q.attributes.position); geo.instanceCount = PARTS.length;
  geo.setAttribute('part', new THREE.InstancedBufferAttribute(Float32Array.from(PARTS.flatMap((p) => [p[0], p[1]])), 2));
  geo.setAttribute('spot', new THREE.InstancedBufferAttribute(Float32Array.from(PARTS.flatMap((p) => [p[2], p[3], p[4]])), 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 4.2);
  mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // (light is added; only what has a body to it hides what is behind)
    uniforms: { uNoise: { value: noiseMap }, uT: T, uLight: light },
    vertexShader: `attribute vec2 part; attribute vec3 spot; uniform float uT; varying vec2 vQ; varying vec4 vP; // vP: kind, seed, age, how much of it
      void main() {
        vec4 at = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); float seed = fract(part.y + dot(at.xz, vec2(0.137, 0.291))), k = part.x; vec2 p = position.xy; vQ = p; vP = vec4(k, seed, 0.0, 1.0);
        vec3 toEye = cameraPosition - at.xyz, side = normalize(vec3(toEye.z, 0.0, -toEye.x) + vec3(1e-4, 0.0, 0.0)), up = vec3(0.0, 1.0, 0.0), w = at.xyz;
        if (k < 1.5) { float r = k < 0.5 ? 3.4 : 0.62; w += vec3(p.x * r, k < 0.5 ? 0.05 : 0.13, -p.y * r); }
        else if (k < 2.5) { // smoke: rises, spreads and drifts off
          float a = fract(uT * 0.13 + seed), s = 0.22 + a * 0.75; vec3 right = normalize(cross(up, toEye)), over = normalize(cross(toEye, right)); float c = cos(seed * 40.0 + a * 1.5), n = sin(seed * 40.0 + a * 1.5); vec2 q = vec2(p.x * c - p.y * n, p.x * n + p.y * c);
          w += vec3(sin(seed * 31.0) * 0.12 + a * a * 0.9, 1.15 + a * 2.9, cos(seed * 17.0) * 0.12 + a * a * 0.35) + (right * q.x + over * q.y) * s; vP.z = a; vP.w = smoothstep(0.0, 0.2, a) * (1.0 - a) * (1.0 - a);
        } else if (k < 3.5) { // a tongue of flame: a card that stands up and turns to the eye
          float b = 0.9 + 0.13 * sin(uT * (2.3 + seed) + seed * 20.0) + 0.06 * sin(uT * 7.1 + seed * 50.0); vec3 right = side, on = normalize(vec3(toEye.x, 0.0, toEye.z));
          w += right * (spot.x + p.x * 0.66 * spot.z) + on * spot.y + up * (0.08 + (p.y * 0.5 + 0.5) * 1.75 * spot.z * b); vP.w = spot.z;
        } else { // a spark: shot up, wavering, soon out
          float a = fract(uT * (0.35 + 0.4 * seed) + seed * 7.0), n = floor(uT * (0.35 + 0.4 * seed) + seed * 7.0), h = fract(sin(n * 12.9 + seed * 78.2) * 43758.5); float th = h * 6.283, y = 0.35 + a * (1.5 + 1.4 * fract(h * 7.0));
          vec3 c = w + vec3(cos(th) * (0.12 + a * 0.5) + sin(uT * 3.0 + seed * 30.0) * 0.07 + a * a * 0.3, y, sin(th) * (0.12 + a * 0.5)); float d = distance(cameraPosition, c), s = max(0.011, d * 0.0011);
          vec3 right = normalize(cross(up, toEye)), over = normalize(cross(toEye, right)); w = c + (right * p.x + over * p.y * 1.6) * s; vP.z = a; vP.w = (1.0 - a) * step(fract(h * 3.0), 0.75) * min(1.0, 0.011 / s * 1.6);
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uT, uLight; varying vec2 vQ; varying vec4 vP;
      vec3 heat(float t) { vec3 c = mix(vec3(0.32, 0.018, 0.002), vec3(1.0, 0.16, 0.012), smoothstep(0.0, 0.42, t)); c = mix(c, vec3(1.35, 0.5, 0.07), smoothstep(0.34, 0.72, t)); return mix(c, vec3(1.7, 1.12, 0.42), smoothstep(0.7, 1.08, t)); }
      void main() {
        float k = vP.x, seed = vP.y; vec4 o = vec4(0.0);
        if (k < 0.5) { // the light on the ground
          float r = length(vQ), f = 0.82 + 0.18 * texture2D(uNoise, vec2(uT * 0.21, 0.37)).r + 0.1 * sin(uT * 9.0); float a = exp(-r * r * 4.5) * (1.0 - smoothstep(0.7, 1.0, r)); o.rgb = vec3(1.0, 0.36, 0.08) * a * f * mix(0.11, 0.04, clamp(uLight, 0.0, 1.0));
        } else if (k < 1.5) { // coals: black crusts, and the glow between them breathing
          float r = length(vQ), n = texture2D(uNoise, vQ * 0.42 + seed).g, m = texture2D(uNoise, vQ * 0.17 + vec2(uT * 0.02, -uT * 0.013) + seed).r, crack = smoothstep(0.62, 0.3, n), edge = 1.0 - smoothstep(0.55, 1.0, r + (n - 0.5) * 0.5);
          float hot = crack * smoothstep(0.25, 0.75, m + 0.28 * (1.0 - r)) * (1.0 - r * 0.55); o = vec4(vec3(0.012, 0.01, 0.009) * uLight + heat(hot * 0.95) * hot * 1.2, 0.93) * edge;
        } else if (k < 2.5) { // smoke
          float r = length(vQ), n = texture2D(uNoise, vQ * 0.23 + seed * 3.0 + vec2(0.0, -uT * 0.03)).r, a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.9) * vP.w * 0.3; vec3 c = vec3(0.3, 0.29, 0.28) * max(uLight, 0.03) + vec3(0.32, 0.1, 0.02) * (1.0 - vP.z) * 0.2; o = vec4(c * a, a);
        } else if (k < 3.5) { // flame
          float y = vQ.y * 0.5 + 0.5, x = vQ.x, t = uT * (1.0 + 0.25 * seed);
          vec2 a = texture2D(uNoise, vec2(x * 0.13 + seed * 5.0, y * 0.3 - t * 0.42)).rg - 0.5, b = texture2D(uNoise, vec2(x * 0.34 + seed * 9.0, y * 0.55 - t * 0.85)).rg - 0.5;
          x += (a.x * 1.5 + b.x * 0.75) * y * (0.6 + y);
          float n = texture2D(uNoise, vec2(x * 0.3 + seed * 3.0, y * 0.42 - t * 0.7)).r, f = texture2D(uNoise, vec2(x * 0.42 + seed, y * 0.35 - t * 0.95)).g;
          float wide = 0.62 * sqrt(max(0.0, y * 7.0 + 0.45)) * pow(max(0.0, 1.0 - y), 1.15) * 0.98, v = 1.0 - abs(x) / max(wide, 0.02);
          v += (n - 0.52) * (0.9 + 2.6 * y) + (f - 0.5) * (0.35 + 0.8 * y) - y * 0.28; v *= smoothstep(1.0, 0.86, abs(vQ.x)) * smoothstep(1.0, 0.85, y);
          float body = smoothstep(0.02, 0.4, v) * smoothstep(0.0, 0.09, y), hot = clamp(v * 0.95 + 0.22 - y * 0.42, 0.0, 1.15);
          o = vec4(heat(hot) * body * (0.6 + 0.45 * hot), body * (0.34 + 0.3 * smoothstep(0.1, 0.6, hot)));
          o.rgb += vec3(0.02, 0.05, 0.16) * smoothstep(0.16, 0.03, y) * body; // (a breath of blue at the foot of it)
        } else { float r = dot(vQ, vQ); o.rgb = mix(vec3(1.0, 0.18, 0.02), vec3(1.8, 0.95, 0.3), vP.w) * exp(-r * 3.0) * (1.0 - smoothstep(0.7, 1.0, r)) * vP.w * 1.6; }
        gl_FragColor = o;
        #include <colorspace_fragment>
      }`,
  });
}
// light: how bright the hour is (World.skyUniforms.uLight). The fire itself, to be put where it burns
export function fire(light) {
  if (!mat) make(light);
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 58.3; return m;
}
// The same flame far larger and with nothing under it, for the gas burnt off at sea (oilrig.js): no coals, no light on the ground
export function flare(light, size = 5.2) {
  if (!mat) make(light);
  const L = PARTS.filter((p) => p[0] === SMOKE || p[0] === FLAME), g = new THREE.InstancedBufferGeometry(); g.setIndex(geo.index); g.setAttribute('position', geo.attributes.position); g.instanceCount = L.length;
  g.setAttribute('part', new THREE.InstancedBufferAttribute(Float32Array.from(L.flatMap((p) => [p[0], p[1]])), 2)); g.setAttribute('spot', new THREE.InstancedBufferAttribute(Float32Array.from(L.flatMap((p) => [p[2], p[3], p[4]])), 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6 * size, 0), 4.4 * size);
  const M = mat.clone(); M.uniforms.uNoise = { value: noiseMap }; M.uniforms.uT = T; M.uniforms.uLight = light; M.vertexShader = mat.vertexShader.replace('gl_Position =', `w = at.xyz + (w - at.xyz) * ${size.toFixed(2)}; gl_Position =`);
  const m = new THREE.Mesh(g, M); m.renderOrder = 58.3; return m;
}
export const burn = (t) => { T.value = t % 3600; };
// The wood: split logs leant together over the coals, burnt black where they meet; and the ring of stones, sooty on the inside
// (each a shape in the fire's own place, and its colour).
export function hearth(rnd) {
  const L = [], n = 6;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + rnd() * 0.5, r = 0.055 + rnd() * 0.03, l = 0.85 + rnd() * 0.25, lean = 0.75 + rnd() * 0.22, lay = (g, up) => g.translate(0, up, 0).rotateZ(lean).translate(0.62, 0.02, 0).rotateY(a);
    L.push([lay(new THREE.CylinderGeometry(r, r * 1.1, l * 0.45, 7), l * 0.225), '#5b4330'], [lay(new THREE.CylinderGeometry(r * 0.7, r, l * 0.55, 7), l * 0.725), '#17130f']);
  }
  const s = 11; for (let i = 0; i < s; i++) {
    const a = i / s * Math.PI * 2 + rnd() * 0.2, r = 0.15 + rnd() * 0.08, d = 0.9 + rnd() * 0.08;
    L.push([new THREE.IcosahedronGeometry(r, 1).scale(1.15 + rnd() * 0.3, 0.72 + rnd() * 0.25, 0.95).rotateY(rnd() * 6).translate(Math.cos(a) * d, r * 0.4, Math.sin(a) * d), ['#6d675e', '#5c574f', '#77716a', '#4a4540'][Math.floor(rnd() * 4)]]);
  }
  return L;
}
