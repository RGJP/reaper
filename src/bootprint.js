// A combat boot's print in snow. The sole is modelled as a height: deepest where the lugs bit, ridges of snow left
// standing in the grooves between them, the arch hardly touching, a wall round the edge and the snow pushed up and
// broken outside it. It is drawn as light alone: how much brighter or darker the pressed snow is than flat snow would
// be there, given the sun, its shadow and the sky, so it sits in whatever snow it lies on, at any hour.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

export const PRINT_W = 0.2, PRINT_L = 0.4; // the patch it is drawn on, in metres (the boot is 30 cm long)
const DEEP = 0.045; // metres from the bottom of the height range to its top

// right boot seen from above, toe up; the left is its mirror image. x, y in metres from the middle
const SOLE = [[-0.01, 0.15], [0.024, 0.141], [0.045, 0.11], [0.0525, 0.068], [0.047, 0.02], [0.037, -0.03], [0.0365, -0.085], [0.036, -0.12], [0.021, -0.145], [0, -0.151], [-0.021, -0.145], [-0.036, -0.12], [-0.034, -0.08], [-0.025, -0.03], [-0.034, 0.022], [-0.049, 0.068], [-0.046, 0.11], [-0.034, 0.139]];

function heights() {
  const W = 192, H = 384, S = W / PRINT_W, r = mulberry32(91);
  const layer = (draw) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.translate(W / 2, H / 2); x.scale(S, -S); draw(x);
    const d = x.getImageData(0, 0, W, H).data, o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] / 255; return o;
  };
  const outline = (x, k = 1, kx = k) => { // a smooth closed line through the points
    const P = SOLE.map(([a, b]) => [a * kx, b * k]), n = P.length, m = (i) => [(P[i % n][0] + P[(i + 1) % n][0]) / 2, (P[i % n][1] + P[(i + 1) % n][1]) / 2];
    x.beginPath(); x.moveTo(...m(0)); for (let i = 1; i <= n; i++) x.quadraticCurveTo(...P[i % n], ...m(i)); x.closePath();
  };
  const blur = (a, rad) => { // twice over, along and across (the canvas's own blur is missing on iPhones)
    let s = a; for (let pass = 0; pass < 2; pass++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const o = new Float32Array(W * H); const n = dx ? W : H, step = dx ? 1 : W, by = dx ? W : 1; // (a running sum along each row, then each column)
      for (let l = 0; l < (dx ? H : W); l++) { const a0 = l * by, at = (i) => s[a0 + Math.min(n - 1, Math.max(0, i)) * step]; let t = 0; for (let k = -rad; k <= rad; k++) t += at(k); for (let i = 0; i < n; i++) { o[a0 + i * step] = t / (2 * rad + 1); t += at(i + rad + 1) - at(i - rad); } } s = o;
    } return s;
  };
  const sole = layer((x) => { outline(x); x.fillStyle = '#fff'; x.fill(); });
  const lugs = layer((x) => {
    outline(x, 0.975, 0.93); x.save(); x.clip(); x.fillStyle = '#fff'; x.fillRect(-0.1, -0.2, 0.2, 0.4); x.strokeStyle = x.fillStyle = '#000'; x.lineCap = 'round';
    x.lineWidth = 0.0048; outline(x, 0.84, 0.56); x.stroke(); // the groove inside the row of lugs round the edge
    for (let y = -0.146; y < 0.15; y += 0.0195) for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 0.024, y); x.lineTo(s * 0.06, y + 0.007); x.stroke(); } // and between each and the next
    x.lineWidth = 0.0052; for (let y = -0.002; y < 0.14; y += 0.0215) { x.beginPath(); x.moveTo(-0.026, y); x.lineTo(0, y + 0.0125); x.lineTo(0.026, y); x.stroke(); } // chevrons under the ball of the foot
    for (const y of [-0.128, -0.11, -0.092]) { x.beginPath(); x.moveTo(-0.02, y); x.lineTo(0.02, y); x.stroke(); } x.beginPath(); x.moveTo(0, -0.132); x.lineTo(0, -0.088); x.stroke(); // bars across the heel
    x.fillRect(-0.1, -0.071, 0.2, 0.05); // the arch, between heel and sole: only its shank bars show
    x.fillStyle = '#777'; for (const y of [-0.063, -0.05, -0.037]) x.fillRect(-0.019, y, 0.041, 0.0065);
    x.restore();
  });
  const arch = layer((x) => { x.fillStyle = '#fff'; x.fillRect(-0.1, -0.069, 0.2, 0.047); });
  const wall = blur(sole, 3), wide = blur(sole, 11), bite = blur(lugs, 1), lift = blur(arch, 6);
  const clods = layer((x) => { for (let i = 0; i < 120; i++) { const a = r() * 6.28, k = 1.06 + r() * r() * 0.55, q = SOLE[Math.floor(r() * SOLE.length)]; x.globalAlpha = 0.35 + r() * 0.65; x.fillStyle = '#fff'; x.beginPath(); x.ellipse(q[0] * k * 1.1 + Math.cos(a) * 0.006, q[1] * k + Math.sin(a) * 0.012, 0.001 + r() * 0.0035, 0.001 + r() * 0.0025, a, 0, 6.3); x.fill(); } });
  const crumbs = blur(clods, 1), px = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const y = H - 1 - Math.floor(i / W), j = y * W + (i % W); // (a texture's rows run upward)
    const out = 1 - wall[j], h = 0.62 - wall[j] * (0.36 - 0.16 * lift[j]) - bite[j] * wall[j] * 0.2 + out * (Math.min(1, wide[j] * 2.1) * 0.15 + crumbs[j] * 0.12) + (r() - 0.5) * 0.022;
    px[i * 4] = Math.max(0, Math.min(255, h * 255)); px[i * 4 + 1] = wall[j] * 255; px[i * 4 + 2] = Math.min(1, wide[j] * 5 + crumbs[j]) * 255; px[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(px, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// `foot` on each: x the side (1 right, -1 left), y how fresh it is (1, down to 0 as snow fills it)
export function printMesh(n) {
  const geo = new THREE.PlaneGeometry(PRINT_W, PRINT_L).rotateX(-Math.PI / 2); geo.setAttribute('foot', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', fog: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const map = { value: heights() };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPrint = map;
    sh.vertexShader = 'attribute vec2 foot; varying vec2 vPu; varying vec2 vFt; varying vec3 vAx, vAz;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vPu = uv; vFt = foot; vAx = normalize((modelViewMatrix * vec4(instanceMatrix[0].xyz, 0.0)).xyz); vAz = normalize((modelViewMatrix * vec4(-instanceMatrix[2].xyz, 0.0)).xyz);`);
    sh.fragmentShader = 'uniform sampler2D uPrint; varying vec2 vPu; varying vec2 vFt; varying vec3 vAx, vAz;\nvec2 pm(vec2 p) { return vec2(vFt.x < 0.0 ? 1.0 - p.x : p.x, p.y); }\nfloat ph(vec2 p) { return texture2D(uPrint, pm(p)).r; }\n'
      + sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 e = vec2(1.0 / 160.0, 1.0 / 320.0); vec3 pt = texture2D(uPrint, pm(vPu)).rgb; float far = length(vViewPosition);
      float deep = ${DEEP.toFixed(3)} * vFt.y, gx = (ph(vPu + vec2(e.x, 0.0)) - ph(vPu - vec2(e.x, 0.0))) * deep / (2.0 * e.x * ${PRINT_W.toFixed(2)}), gy = (ph(vPu + vec2(0.0, e.y)) - ph(vPu - vec2(0.0, e.y))) * deep / (2.0 * e.y * ${PRINT_L.toFixed(2)});
      vec3 nf = normalize(vNormal), nb = normalize(nf - vAx * gx - vAz * gy), D = reflectedLight.directDiffuse, I = reflectedLight.indirectDiffuse;
      float k = 1.0;
      #if NUM_DIR_LIGHTS > 0
      { vec3 L = directionalLights[0].direction; float up = max(dot(nf, L), 0.12); vec2 along = vec2(dot(L, vAx) / ${PRINT_W.toFixed(2)}, dot(L, vAz) / ${PRINT_L.toFixed(2)}) / up; float dark = 0.0;
        for (int i = 1; i <= 6; i++) { float s = float(i) * 0.0075; dark = max(dark, (ph(vPu + along * s) - pt.r) * deep - s); } // is the wall, or a ridge, between here and the sun?
        k = max(dot(nb, L), 0.0) / up * (1.0 - smoothstep(0.0, 0.016, dark)); }
      #endif
      float open = 1.0 - 0.5 * smoothstep(0.62, 0.1, pt.r) * vFt.y; // down in it, less of the sky
      k = mix(min(k, 1.5), 1.0, 0.34); // light goes a way into snow and comes out all round: no shadow in it is black
      vec3 lit = D * k + I * open * (0.8 + 0.2 * dot(nb, nf)), flatL = max(D + I, vec3(1e-4)), q = lit / flatL * mix(vec3(1.0), vec3(0.90, 0.94, 0.99), pt.g * vFt.y); // trodden snow is a shade denser and bluer
      float r = dot(q, vec3(0.333)), w = smoothstep(0.0, 0.5, pt.b) * (1.0 - smoothstep(28.0, 48.0, far)) * min(1.0, vFt.y * 1.6), a = (1.0 - min(r, 1.0)) * w;
      gl_FragColor = vec4(flatL * 0.8 * (max(q - 1.0, 0.0) * w * 0.75 + max(q - vec3(r), 0.0) * w * 0.6), a);`);
  };
  const M = new THREE.InstancedMesh(geo, m, n); M.count = 0; M.frustumCulled = false; M.receiveShadow = true; M.renderOrder = 21; return M;
}
