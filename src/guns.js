// Detailed guns for the player: real proportions, working sights and moving parts. The
// same model is used in first person (viewmodel.js) and in the character's hands, and
// `pose()` plays firing and reloading on it, including where both hands have to be.
import * as THREE from 'three';
import { bakeGeometry, roomLit } from './merge.js';
import { ANY_GLSL, LAY, surfUniforms } from './surface.js';
import { lodded, withLods } from './lod.js';
import { TUBE, roundModel, tubeSkin } from './at4.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// The finish is photographed: worn painted steel for its scratches and chips, moulded rubber for its stipple, laid
// over the gun from the side each face looks to. gunScan gives the relief, and by its arguments the grain, mottling and wear.
const SCAN = `uniform mat3 normalMatrix;
${ANY_GLSL}
vec3 gunScan(out float grain, out float mot, out float wear) {
  vec3 a = abs(vON); bool ay = a.y > max(a.x, a.z), ax = !ay && a.x > a.z;
  vec2 q = ay ? vGP.xz : ax ? vGP.zy : vGP.xy, p = q * 4.2, s = q * 9.0;
  vec3 c = surfC(p, ${LAY.paint}.0), r = surfR(p, ${LAY.paint}.0), t = anyR(s, ${LAY.rubber}.0, dFdx(s), dFdy(s));
  vec3 b = surfC(q * 1.3 + 0.37, ${LAY.paint}.0); // broad handling marks under the fine scratches
  float calm = 1.0 - smoothstep(0.013, 0.021, distance(vGP, vec3(-0.040, 0.149, 0.003))); // (a pale blotch of the scan fell on the left post of the MK18's holo, always in view when aiming: plain there)
  c = mix(c, vec3(1.0), calm); b = mix(b, vec3(1.0), calm); r.xy *= 1.0 - calm;
  mot = clamp(0.5 + (c.g - 1.0) * 1.1 + (b.g - 1.0) * 1.3, 0.0, 1.0); wear = smoothstep(1.1, 1.45, c.g * 0.6 + b.g * 0.4); grain = t.z;
  vec2 n = r.xy * 1.6 + t.xy * 0.7;
  return (ax ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) * n.x + (ay ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0)) * n.y;
}`;
const gunMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 42, specular: 0x3a3d40 });
// A finish, not plastic: a fine stipple that roughens the light, mottling in the paint and
// parkerizing, and the bare spots where hands and holsters wear it. All of it is laid in the gun's own
// space, so it sticks to the metal.
gunMat.onBeforeCompile = (sh) => {
  surfUniforms(sh);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP, vON;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position; vON = normal;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGP, vON;
${SCAN}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
  float gGrain, gMot, gWear; vec3 gRel = gunScan(gGrain, gMot, gWear);
  diffuseColor.rgb *= 0.82 + 0.36 * gMot + 0.08 * (gGrain - 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.03, gWear * 0.6);`)
    .replace('#include <specularmap_fragment>', `#include <specularmap_fragment>
  specularStrength *= 0.8 + 0.3 * gMot + gWear * 0.4;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize(normal + normalMatrix * gRel * 0.5); // the scan's scratches and stipple catch the light`);
};

roomLit(gunMat);

// First person: physically based. Each part's paint says what it is made of: the light greys are bare
// and parkerised steel, the middle greys anodised aluminium, the near-blacks polymer and rubber, and
// anything coloured is paint, tape or furniture. Metal takes the colour into its reflections, which
// come from the view model's environment map; the stipple and wear above roughen it in places.
export const gunMatFP = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, envMapIntensity: 1 });
gunMatFP.onBeforeCompile = (sh) => {
  surfUniforms(sh);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP, vON;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position; vON = normal;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGP, vON;
${SCAN}
vec3 gRel; float gMetal, gRough, gGrain, gMot, gWear;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec3 c = diffuseColor.rgb;
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), lum = dot(c, vec3(0.299, 0.587, 0.114));
    float sat = (mx - mn) / max(mx, 1e-4);
    float grey = 1.0 - smoothstep(0.08, 0.22, sat);
    float brass = step(0.25, sat) * step(c.b * 1.6, c.r) * smoothstep(0.12, 0.3, lum); // cartridge brass
    gMetal = max(smoothstep(0.012, 0.14, lum) * 0.92 * grey, brass);
    gRough = mix(0.78, 0.42, gMetal) - brass * 0.15;
    gRel = gunScan(gGrain, gMot, gWear);
    // metal shows its own colour in the reflection: lift the darkest steel so it is not black
    diffuseColor.rgb = mix(c, c * 1.35 + 0.008, gMetal * (1.0 - brass));
    diffuseColor.rgb *= 0.8 + 0.4 * gMot + 0.1 * (gGrain - 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + 0.05, gWear * 0.7 * (0.35 + gMetal));
    // sky light from above: undersides and the faces that look down into the gun sit in shade
    diffuseColor.rgb *= 0.68 + 0.32 * smoothstep(-0.9, 0.7, normalize(vON).y);
  }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(gRough - (gMot - 0.5) * 0.34 + (gGrain - 0.5) * 0.12 - gWear * 0.2, 0.12, 1.0);`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  metalnessFactor = clamp(gMetal + gWear * 0.25 * (1.0 - gMetal) * step(0.004, gMetal), 0.0, 1.0);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize(normal + normalMatrix * gRel * 0.5); // the scan's scratches and stipple catch the light`);
};

// ---------------- sights ----------------
// A collimated reticle: it is drawn where the barrel points at infinity, not painted on
// the glass, so (as on a real red dot) it stays on target even if the eye is off-centre.
// 1 while looking through night vision or thermal: the reticle is lit to show bright in a monochrome picture
export const RETICLE_NV = { value: 0 };
// 0 while the holo's ring is drawn on the finished picture instead of in the glass (viewmodel.js, holoSharp)
export const HOLO_ON = { value: 1 };
// How much light there is for the glass of a sight to catch: 1 by day, next to none on a dark night (set by viewmodel.js).
// All its tints and reflections go by it, so it never shines by itself; the lit reticle does not.
export const GLASS_LIGHT = { value: 1 };
function sightMaterial(kind) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { nv: RETICLE_NV, holoOn: HOLO_ON, amb: GLASS_LIGHT, holo: { value: kind === 'holo' ? 1 : 0 }, dotR: { value: 0.0042 }, tube: { value: kind === 'tube' ? 1 : 0 } },
    vertexShader: `varying vec3 vP, vF, vR, vU; varying vec2 vQ;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        mat3 m = mat3(modelViewMatrix);
        vP = mv.xyz; vF = normalize(m * vec3(0.0, 0.0, -1.0)); vR = normalize(m * vec3(1.0, 0.0, 0.0)); vU = normalize(m * vec3(0.0, 1.0, 0.0));
        vQ = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float holo, holoOn, dotR, tube, nv, amb; varying vec3 vP, vF, vR, vU; varying vec2 vQ;
      // Laser-lit hologram: a ring with a hash mark on each side and a fine dot in the middle,
      // behind a wide coated window with rounded corners.
      void holographic(vec2 a, float d, float w) {
        const float R = 0.0115; // the ring (a touch larger than the real 68 MOA, to read at a glance)
        vec2 half_ = vec2(0.033, 0.025), q = abs(vQ * half_) - half_ + 0.007;
        float rim = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.007; // distance outside the window's edge
        if (rim > 0.0) discard;
        // (the proportions of the magnifier's, see viewmodel.js; w: about a pixel)
        float hw = max(R * 0.11, w * 0.6), tw = max(R * 0.125, w * 0.6), line = 1.0 - smoothstep(hw - w * 0.5, hw + w * 0.5, abs(d - R));
        float tick = (1.0 - smoothstep(tw - w * 0.5, tw + w * 0.5, min(abs(a.x), abs(a.y)))) * step(R, d) * (1.0 - smoothstep(R * 1.38 - w * 0.5, R * 1.38 + w * 0.5, d));
        float ret = max(max(line, tick), 1.0 - smoothstep(R * 0.13 - w * 0.5, R * 0.13 + w * 0.5, d));
        // glass: slightly smoky, darker at the edge, with a soft slanted reflection
        float edge = smoothstep(-0.0035, 0.0, rim), s = vQ.x * 0.8 + vQ.y;
        float sheen = (smoothstep(0.15, 0.6, s) - smoothstep(0.6, 1.25, s)) * 0.02;
        // the window's coating: a faint blue-green cast, more of it towards the edges
        vec3 glass = mix(vec3(0.16, 0.24, 0.24), vec3(0.02), edge) + sheen * 7.0 + vec3(0.03, 0.05, 0.03) * smoothstep(0.4, 1.0, length(vQ));
        float ga = 0.06 + sheen + edge * 0.45 + 0.03 * smoothstep(0.5, 1.0, length(vQ));
        float on = ret * holoOn;
        vec3 red = mix(vec3(0.86, 0.18, 0.105), vec3(1.0, 0.94, 0.9), nv); // night-vision setting: bright through the tubes
        gl_FragColor = vec4(mix(glass * amb, red, on), max(ga, on));
      }
      void main() {
        vec3 v = normalize(vP);
        vec2 a = vec2(dot(v, vR), dot(v, vU)) / max(0.001, dot(v, vF));
        float d = length(a), w = fwidth(d) * 0.8;
        float lit = 1.0 - smoothstep(dotR - w, dotR + w, d);
        float halo = exp(-d * d / (dotR * dotR * 7.0)) * 0.22;
        if (holo > 0.5) { holographic(a, d, w); return; }
        // coated glass: a faint tint, stronger towards the rim
        float edge = tube > 0.5 ? dot(vQ, vQ) : max(abs(vQ.x), abs(vQ.y));
        float g = tube > 0.5 ? 0.0 : 0.03 + 0.06 * smoothstep(0.7, 1.0, edge), on = min(1.0, lit + halo * (1.0 - 0.7 * tube)); // (the tube's: perfectly clear, a clean dot)
        gl_FragColor = vec4(mix(vec3(0.35, 0.5, 0.62) * amb, mix(vec3(1.0, 0.07, 0.04), vec3(1.0, 0.94, 0.9), nv), on), max(g, on));
#include <finish_plain>

      }`,
  });
}
const lensMats = {};
function lens(parent, kind, w, h, x, y, z) {
  if (!lensMats[kind]) lensMats[kind] = sightMaterial(kind);
  const m = new THREE.Mesh(kind === 'tube' ? new THREE.CircleGeometry(w / 2, 24) : new THREE.PlaneGeometry(w, h), lensMats[kind]);
  m.position.set(x, y, z); m.renderOrder = 5; parent.add(m);
}

// ---------------- modelling helpers ----------------
const cols = new Map();
const col = (c) => { let m = cols.get(c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c }); cols.set(c, m); } return m; };
const put = (g, geo, c, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, col(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
// FINE: the first-person build, where every edge is broken the way a machined or moulded part's is
let FINE = false;
const box = (g, w, h, d, x, y, z, c, rx, ry, rz) => {
  const m = Math.min(w, h, d);
  if (!FINE || m < 0.0024) return put(g, new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  const r = Math.min(0.0045, m * 0.28), big = Math.max(w, h, d) > 0.06;
  return put(g, new RoundedBoxGeometry(w, h, d, big ? 3 : 2, r), c, x, y, z, rx, ry, rz);
};
// a turned part with its ends broken: a small bevel ring at each end so it catches the light
function lathe(r1, r2, len, seg) {
  const e = Math.min(0.0025, len * 0.2, Math.min(r1, r2) * 0.3), h = len / 2;
  const pts = [[0, -h], [r2 - e, -h], [r2, -h + e], [r1, h - e], [r1 - e, h], [0, h]].map(([x, y]) => new THREE.Vector2(Math.max(0, x), y));
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateY(-Math.PI / 2); // seam out of sight
  return g;
}
// cylinder along the barrel (r1 is the front end), or turned by rx, ry, rz from upright
const tube = (g, r1, r2, len, x, y, z, c, seg = 14, rx = Math.PI / 2, ry = 0, rz = 0) => FINE && len > 0.006 && Math.min(r1, r2) > 0.004
  ? put(g, lathe(r1, r2, len, Math.max(24, seg * 2)), c, x, y, z, rx, ry, rz)
  : put(g, new THREE.CylinderGeometry(r2, r1, len, FINE ? Math.max(20, seg * 2) : seg), c, x, y, z, rx, ry, rz);
// hollow tube with visible inner walls
const pipe = (g, r, t, len, x, y, z, c) => {
  put(g, new THREE.CylinderGeometry(r, r, len, 28, 1, true), c, x, y, z, Math.PI / 2);
  const inner = new THREE.CylinderGeometry(r - t, r - t, len, 28, 1, true), ix = inner.index.array;
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; }
  inner.attributes.normal.array.forEach((v, i, arr) => { arr[i] = -v; });
  put(g, inner, '#0c0d0e', x, y, z, Math.PI / 2);
  for (const s of [-1, 1]) put(g, new THREE.TorusGeometry(r - t / 2, t / 2 + 0.0008, 8, 28), c, x, y, z + s * len / 2);
};
const ring = (g, r, t, x, y, z, c, seg = 24) => put(g, new THREE.TorusGeometry(r, t, 8, seg), c, x, y, z);
const rail = (g, y, z0, z1, w = 0.042) => {
  box(g, w * 0.7, 0.014, z1 - z0, 0, y - 0.006, (z0 + z1) / 2, '#2a2d31');
  for (let z = z0 + 0.01; z < z1; z += 0.024) box(g, w, 0.01, 0.013, 0, y + 0.004, z, '#43484e');
};
// side-profile plate: an outline in the gun's (z, y) plane, `w` thick
const plate = (g, w, pts, c, x = 0, holes = null, bev = 0.004) => {
  const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); s.closePath();
  if (holes) for (const h of holes) { const q = new THREE.Path(); h.forEach(([z, y], i) => (i ? q.lineTo(z, y) : q.moveTo(z, y))); q.closePath(); s.holes.push(q); }
  const d = Math.max(0.001, w - 2 * bev);
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: FINE ? 4 : 1 });
  geo.translate(0, 0, -d / 2); geo.rotateY(-Math.PI / 2);
  put(g, geo, c, x, 0, 0);
};

// gunmetal: near-black steel with a cold blue-grey cast, the lighter shades for worn edges and bare steel
const K = '#2a2c2f', D = '#313337', S = '#43464b', ST = '#575b61', P = '#1b1c1f';

function pistolGrip(g, z, y) {
  plate(g, 0.046, [[z - 0.03, y], [z + 0.035, y], [z + 0.075, y - 0.15], [z + 0.015, y - 0.16]], K);
  for (let i = 0; i < 4; i++) box(g, 0.05, 0.006, 0.05, 0, y - 0.04 - i * 0.026, z + 0.015 + i * 0.009, P);
}
function guard(g, z0, z1, y) { // trigger guard and trigger
  box(g, 0.016, 0.007, z1 - z0, 0, y - 0.05, (z0 + z1) / 2, K);
  box(g, 0.016, 0.052, 0.007, 0, y - 0.026, z0, K);
  box(g, 0.01, 0.034, 0.008, 0, y - 0.018, z0 + (z1 - z0) * 0.66, ST, -0.25); // (as far from the grip as a finger reaches)
}

// Holographic weapon sight: a squared-off body in black anodised aluminium, the battery across the
// front, the brightness buttons on the back face where the thumb finds them, and a thick hood with
// rounded corners protecting a wide window.
function holoSight(b, p) {
  const Y = 0.168, H = '#1d2023', E = '#272b2f', R = '#0e0f10', B = '#151617';
  // the body: no taller than the bottom of the window, running back past the hood to a flat rear face
  box(b, 0.078, 0.0285, 0.12, 0, 0.12625, -0.029, H);
  box(b, 0.05, 0.012, 0.12, 0, 0.108, -0.02, E); // the rail clamp under it
  // the CR123 lies across the front; its knurled cap with a coin slot is on the right
  tube(b, 0.0165, 0.0165, 0.07, 0, 0.1285, -0.092, H, 16, 0, 0, Math.PI / 2);
  tube(b, 0.0178, 0.0178, 0.007, 0.0385, 0.1285, -0.092, E, 24, 0, 0, Math.PI / 2);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; box(b, 0.006, 0.0016, 0.0024, 0.0385, 0.1285 + Math.sin(a) * 0.0178, -0.092 + Math.cos(a) * 0.0178, R, a); } // knurling
  box(b, 0.0012, 0.0016, 0.016, 0.0422, 0.1285, -0.092, R); // coin slot
  // the QD lever and its throw lever on the left; the cross bolt nut on the right
  box(b, 0.006, 0.016, 0.05, -0.0415, 0.109, -0.03, E); // clamp jaw
  plate(b, 0.005, [[-0.054, 0.103], [-0.006, 0.106], [0.004, 0.114], [-0.006, 0.119], [-0.054, 0.117]], R, -0.0445); // the lever, closed along the base
  tube(b, 0.0055, 0.0055, 0.006, -0.044, 0.111, -0.004, '#5b5e61', 14, 0, 0, Math.PI / 2); // its pivot
  tube(b, 0.0062, 0.0062, 0.006, 0.0415, 0.109, -0.03, '#3a3d40', 6, 0, 0, Math.PI / 2); // the nut
  // windage and elevation screws on the right side
  for (const z of [0.012, 0.022]) { tube(b, 0.0045, 0.0045, 0.004, 0.0405, 0.1295, z, E, 14, 0, 0, Math.PI / 2); box(b, 0.0016, 0.0014, 0.0065, 0.0428, 0.1295, z, R); }
  // the back face: a recessed panel, the two square rubber buttons (up on the left, down on the right)
  // with their arrows raised, a round boss between them and a screw at each corner
  box(b, 0.066, 0.02, 0.002, 0, 0.1265, 0.0308, B);
  const arrow = (x, up) => {
    const sh = new THREE.Shape(); const k = up ? 1 : -1;
    sh.moveTo(-0.0036, -0.0022 * k); sh.lineTo(0.0036, -0.0022 * k); sh.lineTo(0, 0.0026 * k); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.0008, bevelEnabled: false });
    put(b, geo, '#3c4146', x, 0.1265, 0.0352);
  };
  for (const [x, up] of [[-0.019, true], [0.019, false]]) { box(b, 0.0145, 0.0135, 0.0034, x, 0.1265, 0.0333, '#1a1b1c'); arrow(x, up); }
  tube(b, 0.0058, 0.0058, 0.0026, 0, 0.1265, 0.0322, E, 20); // the boss
  tube(b, 0.0034, 0.0034, 0.0008, 0, 0.1265, 0.0338, '#3c4146', 16);
  for (const sx of [-1, 1]) for (const y of [0.1175, 0.1355]) tube(b, 0.0019, 0.0019, 0.0012, sx * 0.0335, y, 0.0313, '#4a4e52', 10);

  // a frame round the window: an outline with chamfered shoulders, hollowed out, swept back along the barrel
  const frame = (w, y0, y1, cut, z0, z1, slant, hw, hh, c) => {
    const s = new THREE.Shape(); // rounded over the top, square where it meets the body
    s.moveTo(-w, y0); s.lineTo(w, y0); s.lineTo(w, y1 - cut); s.quadraticCurveTo(w, y1, w - cut, y1);
    s.lineTo(-w + cut, y1); s.quadraticCurveTo(-w, y1, -w, y1 - cut); s.closePath();
    const h = new THREE.Path(), r = 0.007, t = Y + hh, u = Y - hh;
    h.moveTo(-hw + r, u); h.lineTo(hw - r, u); h.quadraticCurveTo(hw, u, hw, u + r); h.lineTo(hw, t - r); h.quadraticCurveTo(hw, t, hw - r, t);
    h.lineTo(-hw + r, t); h.quadraticCurveTo(-hw, t, -hw, t - r); h.lineTo(-hw, u + r); h.quadraticCurveTo(-hw, u, -hw + r, u);
    s.holes.push(h);
    const geo = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelSegments: 1 });
    const pos = geo.attributes.position, mid = (z1 - z0) / 2;
    for (let i = 0; i < pos.count; i++) { // the top is shorter than the bottom, from both ends
      const z = pos.getZ(i), k = Math.max(0, pos.getY(i) - y0);
      pos.setZ(i, z0 + z + (z > mid ? -k : k * 0.6) * slant);
    }
    geo.computeVertexNormals();
    put(b, geo, c, 0, 0, 0);
  };
  frame(0.0435, 0.13, 0.2045, 0.011, -0.084, 0.006, 0.3, 0.0355, 0.0275, H); // hood
  frame(0.0385, 0.139, 0.1975, 0.008, -0.046, -0.034, 0, 0.0328, 0.0248, R); // window frame inside it
  for (const sx of [-1, 1]) for (const z of [-0.066, -0.016]) { tube(b, 0.0036, 0.0036, 0.003, sx * 0.0455, 0.1425, z, '#4a4e52', 12, 0, 0, Math.PI / 2); box(b, 0.001, 0.0012, 0.0045, sx * 0.0472, 0.1425, z, R); }
  lens(p, 'holo', 0.066, 0.05, 0, Y, -0.04);
  // the name, engraved and filled in pale grey, along both sides of the hood
  if (FINE) {
    if (!holoDecal) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const x = cv.getContext('2d');
      x.fillStyle = '#b9bcbc'; x.font = 'bold 34px "Arial Black", Arial, sans-serif'; x.textBaseline = 'middle';
      x.fillText('EOTECH', 8, 26);
      x.font = 'bold 13px Arial, sans-serif'; x.fillText('HWS', 196, 18); x.fillText('EXPS3', 190, 34);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      holoDecal = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    }
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.0098), holoDecal);
      m.position.set(sx * 0.0442, 0.149, -0.043); m.rotation.y = sx * Math.PI / 2; m.renderOrder = 4; p.add(m);
    }
  }
}
let holoDecal = null;

// Coated optical glass: nearly clear looked at straight on, so the world shows through the tube, and more
// and more of a mirror towards a grazing angle (Fresnel), picking up sky above and ground below, with the
// coating's faint blue-violet cast and a glint of the sun. Cheap: no extra render pass.
let lensGlass = null;
function glassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { amb: GLASS_LIGHT },
    vertexShader: `varying vec3 vN, vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float amb; varying vec3 vN, vV;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV);
        if (dot(n, v) < 0.0) n = -n; // the inner face, seen from inside the tube
        float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
        vec3 r = reflect(-v, n);
        vec3 env = mix(vec3(0.16, 0.17, 0.16), vec3(0.58, 0.68, 0.78), smoothstep(-0.25, 0.55, r.y));
        float glint = pow(max(0.0, dot(r, normalize(vec3(0.35, 0.85, 0.4)))), 80.0);
        float soft = pow(max(0.0, dot(r, normalize(vec3(-0.3, 0.75, 0.6)))), 5.0); // a broad, soft window of sky across it
        vec3 c = mix(vec3(0.10, 0.14, 0.26), env, 0.3 + 0.7 * f) + soft * vec3(0.35, 0.4, 0.45) + glint;
        gl_FragColor = vec4(c * amb, 0.17 + 0.6 * f + 0.22 * soft + 0.7 * glint);
#include <finish_plain>

      }`,
  });
}
// the inside of a scope's tube, seen through its glass: a dark wall facing in. r1 is the front end's radius.
function liner(g, r1, r2, len, x, y, z) {
  const geo = new THREE.CylinderGeometry(r2, r1, len, 32, 1, true), ix = geo.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
  geo.attributes.normal.array.forEach((v, i, arr) => { arr[i] = -v; });
  put(g, geo, '#0b0c0d', x, y, z, Math.PI / 2);
}
// The end of a scope tube, open: a rim, a dark wall going in, and the lens set back inside it.
// `dir` is -1 at the front (objective), 1 at the eyepiece.
function scopeGlass(b, p, r, x, y, z, dir) {
  const depth = 0.014, zl = z - dir * depth; // the lens sits this far in from the mouth
  ring(b, r - 0.002, 0.0028, x, y, z, '#2b2d30', 32); // the rim
  const wall = new THREE.CylinderGeometry(r - 0.003, r - 0.003, depth, 32, 1, true), ix = wall.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } // seen from inside
  wall.attributes.normal.array.forEach((v, i, arr) => { arr[i] = -v; });
  put(b, wall, '#101214', x, y, (z + zl) / 2, Math.PI / 2);
  if (!lensGlass) lensGlass = glassMaterial();
  const g = new THREE.Mesh(new THREE.SphereGeometry(r * 2.6, 32, 8, 0, Math.PI * 2, 0, Math.asin(Math.min(1, (r - 0.003) / (r * 2.6)))), lensGlass); // a shallow dome of glass
  g.rotation.x = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  g.position.set(x, y, zl - dir * r * 2.6 * Math.cos(Math.asin(Math.min(1, (r - 0.003) / (r * 2.6))))); g.renderOrder = 4; p.add(g);
}

// ---------------- the M9, traced off a photograph ----------------
// Points are in pixels of a straightened side photograph of the right side (about 5.35 px to the mm, the bore
// level, a slight tilt left in it corrected by px()). They map into the model, which, like every gun in first
// person, is drawn half as large again as life. Cross-sections across the slide come from a photograph of its back.
const PXK = 0.000286;
const px = (x, y) => [(633 - x) * PXK, (236 - y + (x - 300) * 0.0115) * PXK];
const pxs = (pts) => pts.map(([x, y]) => px(x, y));
const PZ = (x) => (633 - x) * PXK, PY = (y) => (236 - y) * PXK; // a length along the bore; a height read at the slide
const densify = (loop, d = 0.0022) => {
  const out = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / d));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
};
// linear lookup through [[key, value], ...] sorted by key
const interp = (tab) => (v) => {
  if (v <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (v <= tab[i][0]) { const [a, A] = tab[i - 1], [b, B] = tab[i]; return A + ((B - A) * (v - a)) / (b - a); }
  return tab[tab.length - 1][1];
};
// A solid drawn as a cross-section (x, y) carried along the bore from zRear to zFront. Its end faces can lean
// (rear(y), front(y) give each end's z at height y) and `taper` narrows the front end. Its sides are smooth
// where the section turns gently and sharp at corners.
function prism(g, section, c, zRear, zFront, { holes = [], rear = null, front = null, taper = 1 } = {}) {
  const V2 = (p) => new THREE.Vector2(p[0], p[1]);
  const outer = densify(section); if (THREE.ShapeUtils.isClockWise(outer.map(V2))) outer.reverse();
  const hs = holes.map((h) => { const d = densify(h); if (!THREE.ShapeUtils.isClockWise(d.map(V2))) d.reverse(); return d; });
  const R = (p) => new THREE.Vector3(p[0], p[1], rear ? rear(p[1]) : zRear), F = (p) => new THREE.Vector3(p[0] * taper, p[1], front ? front(p[1]) : zFront);
  const pos = [], nor = [], _n = new THREE.Vector3(), _e = new THREE.Vector3();
  const tri = (a, b, d, want, na = null, nb = null, nd = null) => {
    _n.subVectors(b, a).cross(_e.subVectors(d, a));
    if (_n.lengthSq() < 1e-16) return;
    if (_n.dot(want) < 0) { [b, d] = [d, b]; [nb, nd] = [nd, nb]; _n.negate(); }
    _n.normalize();
    for (const v of [a, b, d]) pos.push(v.x, v.y, v.z);
    for (const m of [na || _n, nb || _n, nd || _n]) nor.push(m.x, m.y, m.z);
  };
  for (const loop of [outer, ...hs]) {
    const n = loop.length, en = [];
    for (let i = 0; i < n; i++) { const a = loop[i], b = loop[(i + 1) % n]; en.push(new THREE.Vector2(b[1] - a[1], a[0] - b[0]).normalize()); }
    const at = (j, k) => { const a = en[j], b = en[(k + n) % n], v = a.dot(b) > 0.7 ? a.clone().add(b).normalize() : a; return new THREE.Vector3(v.x, v.y, 0); };
    for (let j = 0; j < n; j++) {
      const a = loop[j], b = loop[(j + 1) % n], na = at(j, j - 1), nb = at(j, j + 1), want = new THREE.Vector3(en[j].x, en[j].y, 0);
      tri(R(a), R(b), F(b), want, na, nb, nb); tri(R(a), F(b), F(a), want, na, nb, na);
    }
  }
  const all = [...outer, ...hs.flat()], Z = new THREE.Vector3(0, 0, 1), NZ = new THREE.Vector3(0, 0, -1);
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(outer.map(V2), hs.map((h) => h.map(V2)))) {
    tri(R(all[i]), R(all[j]), R(all[k]), Z); tri(F(all[i]), F(all[j]), F(all[k]), NZ);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return put(g, geo, c, 0, 0, 0);
}
const mirrorX = (half) => [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])];
// the slide's section: flat sides, a flat top and well-rounded shoulders, as it is seen from behind
const SLIDE_TOP = PY(200), SLIDE_BOT = PY(322);
const SHOULDER = [[0.019, -0.002], [0.0187, 0.0015], [0.0178, 0.0047], [0.0163, 0.0073], [0.0143, 0.009], [0.012, 0.01], [0.0095, SLIDE_TOP]];
const SLIDE_SECTION = mirrorX([[0.019, SLIDE_BOT], ...SHOULDER]);
// the walls either side of the open top: the shoulder cut off where the slot for the barrel begins
const WALL = [[0.0115, SLIDE_BOT], [0.019, SLIDE_BOT], ...SHOULDER.slice(0, 6), [0.0115, 0.0098]];

// The M9's frame: the dust cover (ending at photo x `front`), the trigger
// guard, trigger, the levers and buttons, the checkered grip panels and the lanyard loop.
function m9Lower(b, front = 1131) {
  const top = (x) => 322 + (x - 300) * 0.0115; // the slide's lower edge in the photograph
  const frame = [
    [183, top(183)], [160, 342], [128, 362], [104, 376], [95, 388], [99, 398], [140, 403], [175, 416], [198, 440], [206, 466], // the tang over the web of the hand
    [200, 520], [186, 580], [170, 640], [150, 710], [128, 780], [110, 840], [100, 870], [104, 893], [405, 893], // the back strap and the foot
    [404, 850], [406, 762], [418, 700], [432, 640], [440, 612], [462, 603], // the front strap, up to the guard
    [520, 605], [600, 607], [680, 598], [740, 579], [766, 563], [773, 540], [776, 500], [783, 460], [796, 425], [812, 406], // round the guard
    [front - 6, 403], [front, 395], [front, top(front)],
  ];
  const guard = [[490, 500], [493, 462], [510, 433], [545, 424], [700, 424], [735, 437], [752, 470], [756, 510], [745, 550], [720, 575], [680, 587], [600, 591], [530, 586], [500, 566], [488, 535]];
  plate(b, 0.034, pxs(frame), K, 0, [pxs(guard)], 0.0015);
  // trigger: its tip curls forward
  plate(b, 0.0095, pxs([[562, 428], [575, 428], [590, 455], [605, 490], [620, 520], [640, 545], [668, 556], [662, 564], [635, 561], [612, 546], [595, 521], [583, 491], [572, 460]]), P, 0, null, 0.0012);
  for (const sx of [-1, 1]) {
    // the grip panels, checkered, with a screw high and low
    const panel = [[245, 405], [440, 405], [428, 470], [416, 560], [404, 660], [392, 760], [384, 846], [136, 848], [139, 770], [152, 690], [176, 605], [205, 525], [230, 455]];
    plate(b, 0.009, pxs(panel), P, sx * 0.0205, null, 0.0012);
    const poly = pxs(panel), inside = (z, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [zi, yi] = poly[i], [zj, yj] = poly[j]; if ((yi > y) !== (yj > y) && z < ((zj - zi) * (y - yi)) / (yj - yi) + zi) c = !c; } return c; };
    const dia = new THREE.BoxGeometry(0.0012, 0.0024, 0.0024); dia.rotateX(Math.PI / 4);
    for (let y = -0.04; y > -0.2; y -= 0.0034) for (let z = 0.02; z < 0.16; z += 0.0034) {
      const zz = z + ((Math.round(y / 0.0034) & 1) ? 0.0017 : 0), m = 0.004;
      if (inside(zz - m, y) && inside(zz + m, y) && inside(zz, y - m) && inside(zz, y + m)) put(b, dia, '#2b2d31', sx * 0.0252, y, zz);
    }
    for (const [x, y] of [[345, 465], [257, 790]]) { const [z, yy] = px(x, y); tube(b, 0.0051, 0.0051, 0.0024, sx * 0.0254, yy, z, '#202124', 16, 0, 0, Math.PI / 2); box(b, 0.0012, 0.0008, 0.006, sx * 0.0266, yy, z, '#0b0c0d', 0.6); }
    // the magazine release behind the guard, the slide stop above the trigger, the takedown button and lever in front of it
    { const [z, y] = px(455, 548); tube(b, 0.0063, 0.0063, 0.004, sx * 0.0185, y, z, K, 16, 0, 0, Math.PI / 2); }
    plate(b, 0.009, pxs([[505, 345], [560, 333], [625, 333], [638, 348], [632, 372], [600, 380], [560, 375], [505, 360]]), D, sx * 0.0165, null, 0.0012);
    { const [z, y] = px(728, 350); tube(b, 0.0057, 0.0057, 0.004, sx * 0.0185, y, z, D, 16, 0, 0, Math.PI / 2); }
    plate(b, 0.009, pxs([[730, 380], [778, 380], [784, 390], [778, 402], [730, 402], [726, 391]]), D, sx * 0.0165, null, 0.0012);
  }
  { const [z, y] = px(135, 906); ring(b, 0.0046, 0.0013, 0, y, z, S, 12).rotation.y = Math.PI / 2; } // the lanyard loop
}

// The ring hammer, cocked, its spur serrated. It rides on the back of the slide: the slide pushes it back as it comes,
// and left standing in the frame it would vanish inside the slide at every shot, a hole in the middle of the gun.
function m9Hammer(g) {
  plate(g, 0.011, pxs([[172, 228], [176, 212], [190, 204], [208, 207], [220, 222], [228, 250], [232, 282], [226, 300], [200, 300], [186, 272], [177, 248]]), P, 0, [pxs([[186, 222], [198, 222], [200, 231], [186, 232]])], 0.0012);
  for (let i = 0; i < 4; i++) { const [z, y] = px(176 + i * 3.5, 214 - i * 2.5); box(g, 0.009, 0.0011, 0.0016, 0, y, z, '#0b0c0d', -0.6); }
}

// A tube red dot as on the MP7 (an Aimpoint Micro): a stout little body between two flared ends, its big brightness dial on the right, a
// capped screw on top, on a low mount held to the rail by two cross bolts. Open from end to end: the glass is clear, with nothing in it but
// the dot. (y: its axis; z: its middle; the gun is stretched along z after this, see LONG)
function microDot(b, p, y, z) {
  const DK = '#17191b', ED = '#26282b', MK = '#8d9194', turned = (r, z0, z1, c) => put(b, new THREE.CylinderGeometry(r[0], r[1], z1 - z0, 32, 1, true), c, 0, y, z + (z0 + z1) / 2, Math.PI / 2); // (r: at the back, at the front)
  liner(b, 0.0262, 0.0246, 0.072, 0, y, z);
  for (const [r, z0, z1, c] of [[[0.0268, 0.0272], 0.0325, 0.036, ED], [[0.0296, 0.0268], 0.0305, 0.0325, ED], [[0.0296, 0.0296], 0.019, 0.0305, K], [[0.0272, 0.0296], 0.016, 0.019, K], [[0.0272, 0.0272], -0.016, 0.016, K], [[0.0302, 0.0272], -0.019, -0.016, K], [[0.0302, 0.0302], -0.0325, -0.019, K], [[0.0284, 0.0302], -0.036, -0.0325, ED]]) turned([r[1], r[0]], z0, z1, c);
  for (const [r0, r1, e] of [[0.0246, 0.0272, 0.036], [0.0262, 0.0284, -0.036]]) { const g = new THREE.RingGeometry(r0, r1, 32); if (e < 0) g.rotateY(Math.PI); put(b, g, DK, 0, y, z + e); }
  for (const e of [0.0225, 0.0265, -0.0225, -0.0265]) ring(b, 0.0299, 0.0009, 0, y, z + e, DK, 32); // the grooves round each end
  // the housing that joins them: a flat side with the dial, a flat top with the capped screw
  box(b, 0.006, 0.034, 0.03, 0.0285, y, z, K); box(b, 0.03, 0.006, 0.026, 0, y + 0.0285, z, K); box(b, 0.036, 0.006, 0.03, 0, y - 0.0285, z, K);
  const side = [0, 0, Math.PI / 2]; tube(b, 0.0165, 0.0175, 0.008, 0.0345, y + 0.001, z, DK, 20, ...side); tube(b, 0.0148, 0.0148, 0.0035, 0.0398, y + 0.001, z, ED, 20, ...side); // brightness dial, its battery cap
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; box(b, 0.0062, 0.0026, 0.0022, 0.0345, y + 0.001 + Math.sin(a) * 0.0172, z + Math.cos(a) * 0.0172 / LONG.smg, ED, -a); } // knurled
  for (let i = 0; i < 6; i++) { const a = 0.5 + i * 0.36; box(b, 0.0008, 0.0034, 0.0009, 0.0418, y + 0.001 + Math.sin(a) * 0.0118, z + Math.cos(a) * 0.0118 / LONG.smg, MK, Math.PI / 2 - a); } // its settings, in white
  tube(b, 0.0115, 0.0115, 0.008, 0, y + 0.0345, z, DK, 16, 0); tube(b, 0.0095, 0.0095, 0.003, 0, y + 0.0395, z, ED, 16, 0); box(b, 0.014, 0.0012, 0.0022, 0, y + 0.0412, z, DK);
  // the mount: a saddle under the body, a waist, the clamp on the rail; its two bolts across it
  plate(b, 0.03, [[z - 0.027, 0.112], [z + 0.027, 0.112], [z + 0.02, y - 0.03], [z - 0.02, y - 0.03]], K); box(b, 0.046, 0.017, 0.062, 0, 0.1035, z, D);
  for (const e of [-0.017, 0.017]) { tube(b, 0.0075, 0.0075, 0.007, 0.0255, 0.106, z + e, DK, 12, ...side); tube(b, 0.004, 0.004, 0.0085, 0.0258, 0.106, z + e, '#4a4e52', 6, ...side); tube(b, 0.005, 0.005, 0.05, 0, 0.106, z + e, DK, 10, ...side); }
  lens(p, 'tube', 0.0505, 0.0505, 0, y, z - 0.03);
}
// Each builder fills `b` (the fixed parts) and `p` (glass) and returns the moving parts
// plus the points everything else lines up with: sight (eye line), muzzle, hands...
const BUILD = {
  ar(b, p, rc) {
    // lower receiver, magwell, upper receiver with forward assist and ejection port
    plate(b, 0.048, [[-0.15, 0.035], [0.17, 0.035], [0.17, -0.03], [0.05, -0.045], [-0.02, -0.045], [-0.03, -0.1], [-0.13, -0.1], [-0.15, -0.04]], D);
    plate(b, 0.044, [[-0.19, 0.04], [0.17, 0.04], [0.17, 0.085], [0.13, 0.098], [-0.19, 0.098]], K);
    plate(b, 0.052, [[-0.135, -0.06], [-0.03, -0.06], [-0.026, -0.103], [-0.134, -0.103]], D); // flared magazine well
    // ejection port, its dust cover hanging open, brass deflector, forward assist
    box(b, 0.004, 0.034, 0.085, 0.0225, 0.07, -0.05, '#0c0d0e'); box(b, 0.004, 0.026, 0.078, 0.0235, 0.07, -0.05, ST);
    box(b, 0.003, 0.028, 0.084, 0.0275, 0.042, -0.05, K, 0, 0, 0.35); plate(b, 0.022, [[0.0, 0.052], [0.03, 0.052], [0.026, 0.085], [0.006, 0.085]], K, 0.02);
    tube(b, 0.011, 0.011, 0.05, 0.026, 0.07, 0.1, S, 10, 1.1, 0, 0.5);
    // bolt catch, magazine release, selector, pins
    box(b, 0.006, 0.03, 0.016, -0.0265, 0.012, -0.01, S); box(b, 0.008, 0.014, 0.02, -0.0275, 0.028, -0.012, S); tube(b, 0.008, 0.008, 0.006, 0.0265, -0.005, -0.01, S, 10, 0, 0, Math.PI / 2);
    box(b, 0.006, 0.01, 0.032, -0.0275, -0.004, 0.092, S, 0.5); tube(b, 0.008, 0.008, 0.054, 0, -0.004, 0.1, ST, 10, 0, 0, Math.PI / 2);
    for (const [y, z] of [[0.02, 0.145], [0.02, -0.14], [-0.01, 0.055], [-0.008, 0.02]]) tube(b, 0.0055, 0.0055, 0.051, 0, y, z, ST, 8, 0, 0, Math.PI / 2);
    // MK18: a 10.3-inch barrel under a quad rail; a weapon light on the right, a laser on the left, both
    // well clear of the sight picture; a tan stock
    const TAN = '#2d2f33', TD = '#24262a', RB = '#2a2d31', RT = '#43484e';
    rail(b, 0.105, -0.43, 0.155);
    // the quad rail: a squared body, a rail down each side and underneath, vents between them
    box(b, 0.058, 0.068, 0.235, 0, 0.059, -0.308, K); // up to the top rail's base, no gap under it
    for (const sx of [-1, 1]) {
      box(b, 0.008, 0.016, 0.235, sx * 0.031, 0.056, -0.308, RB);
      for (let z = -0.2; z > -0.425; z -= 0.024) box(b, 0.009, 0.022, 0.013, sx * 0.036, 0.056, z, RT);
      for (let z = -0.21; z > -0.42; z -= 0.04) { box(b, 0.004, 0.006, 0.022, sx * 0.0292, 0.082, z, '#0c0d0e'); box(b, 0.004, 0.006, 0.022, sx * 0.0292, 0.03, z, '#0c0d0e'); }
    }
    box(b, 0.016, 0.008, 0.235, 0, 0.023, -0.308, RB);
    for (let z = -0.2; z > -0.425; z -= 0.024) box(b, 0.022, 0.009, 0.013, 0, 0.018, z, RT);
    box(b, 0.062, 0.072, 0.012, 0, 0.058, -0.186, D); // the barrel nut's collar where it meets the receiver
    // the short barrel out of the front, and the muzzle device the suppressor locks onto
    tube(b, 0.012, 0.012, 0.06, 0, 0.055, -0.455, ST, 12); tube(b, 0.017, 0.016, 0.045, 0, 0.055, -0.505, K, 14);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; box(b, 0.003, 0.003, 0.02, Math.cos(a) * 0.0168, 0.055 + Math.sin(a) * 0.0168, -0.512, P, 0, 0, a); }
    // the vertical grip his left hand holds it by, clamped under the bottom rail: a waisted stem, ribs, a ridged cap
    { const z = -0.24, V = [0, 0, 0], at = (r1, r2, y0, y1, c, n = 16) => tube(b, r2, r1, y0 - y1, 0, (y0 + y1) / 2, z, c, n, ...V);
      box(b, 0.034, 0.014, 0.05, 0, 0.012, z, D); box(b, 0.028, 0.008, 0.042, 0, 0.003, z, K); tube(b, 0.006, 0.006, 0.04, 0, 0.012, z, S, 10, 0, 0, Math.PI / 2);
      at(0.0175, 0.0155, 0.001, -0.02, K); at(0.0155, 0.0168, -0.02, -0.055, K); at(0.0168, 0.0172, -0.055, -0.106, K); for (let i = 0; i < 6; i++) at(0.0182, 0.0182, -0.06 - i * 0.0075, -0.064 - i * 0.0075, D); at(0.0186, 0.018, -0.106, -0.118, P); }
    // weapon light on the right rail, at the front: head, body, tail cap, and its switch cable
    box(b, 0.014, 0.018, 0.04, 0.044, 0.056, -0.385, K);
    tube(b, 0.0175, 0.0175, 0.03, 0.06, 0.06, -0.42, D, 18); tube(b, 0.0125, 0.0125, 0.075, 0.06, 0.06, -0.367, K, 16); tube(b, 0.0135, 0.0135, 0.014, 0.06, 0.06, -0.325, D, 16);
    tube(b, 0.015, 0.015, 0.002, 0.06, 0.06, -0.4355, '#5d6166', 18); // its lens
    tube(b, 0.0025, 0.0025, 0.12, 0.05, 0.04, -0.27, P, 6);
    // a tan laser box on the left rail
    box(b, 0.026, 0.038, 0.075, -0.052, 0.062, -0.38, TAN); box(b, 0.014, 0.016, 0.03, -0.04, 0.058, -0.38, TD);
    for (const y of [0.071, 0.052]) tube(b, 0.007, 0.007, 0.004, -0.052, y, -0.419, '#2c2420', 10);
    box(b, 0.014, 0.008, 0.06, 0, 0.112, -0.27, P);
    // buffer tube and a tan collapsing stock
    tube(b, 0.025, 0.025, 0.2, 0, 0.045, 0.27, D, 12);
    plate(b, 0.05, [[0.26, 0.082], [0.46, 0.082], [0.47, -0.1], [0.43, -0.1], [0.36, -0.01], [0.26, 0.01]], TAN);
    box(b, 0.052, 0.19, 0.016, 0, -0.008, 0.472, P); box(b, 0.052, 0.012, 0.12, 0, 0.06, 0.37, rc);
    for (const z of [0.31, 0.35, 0.39]) box(b, 0.054, 0.016, 0.01, 0, 0.03, z, TD); // the lightening cuts
    pistolGrip(b, 0.1, -0.03); guard(b, 0, 0.09, -0.03);
    box(b, 0.034, 0.012, 0.04, 0, 0.116, 0.145, K); // folded rear sight, behind the magnifier
    holoSight(b, p);
    // the 2x magnifier on its swing-to-side mount: the base on the rail, the hinge on the right; the
    // magnifier itself swings about the hinge (see Gun.pose), in line behind the holo or folded away
    box(b, 0.042, 0.022, 0.052, 0, 0.125, 0.085, K); box(b, 0.014, 0.024, 0.044, 0.025, 0.14, 0.085, K);
    tube(b, 0.006, 0.006, 0.05, 0.026, 0.142, 0.085, S, 12);
    box(b, 0.01, 0.012, 0.014, -0.025, 0.128, 0.104, S); // the throw lever
    const flip = new THREE.Group(), flipGlass = new THREE.Group(); flip.position.set(0.026, 0.142, 0.085);
    { const cx = -0.026, cy = 0.026; // the magnifier's axis, from the hinge
      put(flip, new THREE.CylinderGeometry(0.019, 0.019, 0.07, 32, 1, true), K, cx, cy, 0.0, Math.PI / 2);
      put(flip, new THREE.CylinderGeometry(0.0215, 0.019, 0.022, 32, 1, true), K, cx, cy, -0.044, Math.PI / 2); // objective
      put(flip, new THREE.CylinderGeometry(0.019, 0.0225, 0.03, 32, 1, true), K, cx, cy, 0.05, Math.PI / 2); // eyepiece
      put(flip, new THREE.CylinderGeometry(0.0232, 0.0232, 0.012, 32, 1, true), '#1a1b1c', cx, cy, 0.068, Math.PI / 2); // rubber eyecup
      liner(flip, 0.0182, 0.0182, 0.101, cx, cy, 0.0095); // hollow from one lens to the other: it can be seen through
      ring(flip, 0.0207, 0.0024, cx, cy, -0.012, D, 32); ring(flip, 0.0207, 0.0024, cx, cy, 0.022, D, 32); // the mount's rings
      box(flip, 0.012, 0.016, 0.018, cx, cy + 0.0265, 0.005, K); box(flip, 0.012, 0.016, 0.018, cx + 0.0245, cy - 0.006, 0.005, K); // elevation and windage turrets
      box(flip, 0.019, 0.01, 0.04, -0.006, 0.006, 0.004, K, 0, 0, -Math.PI / 4); // the arm to the hinge, stopping at the tube
      scopeGlass(flip, flipGlass, 0.0215, cx, cy, -0.055, -1); scopeGlass(flip, flipGlass, 0.0232, cx, cy, 0.074, 1);
    }
    // magazine (30 rounds, curved) and charging handle
    const mag = new THREE.Group(); mag.position.set(0, -0.06, -0.08);
    { // one curved shell: straight where it goes up into the well, then round an arc, a spine down its back, grip ribs across the lower half
      const at = (l, off = 0) => { const a = Math.max(0, l - 0.05) / 0.44, y = -Math.min(l, 0.05) - 0.44 * Math.sin(a), z = -0.44 * (1 - Math.cos(a)); return [z + off * Math.cos(a), y - off * Math.sin(a), a]; }; // (l: how far down; off: to the back)
      const strip = (w, l0, l1, f, r, c, bev) => { const o = []; for (let i = 0; i <= 16; i++) o.push(at(l0 + (l1 - l0) * i / 16, f).slice(0, 2)); for (let i = 16; i >= 0; i--) o.push(at(l0 + (l1 - l0) * i / 16, r).slice(0, 2)); plate(mag, w, o, c, 0, null, bev); };
      strip(0.044, -0.026, 0.214, -0.035, 0.035, '#2f3236', 0.004); strip(0.0476, 0.055, 0.208, 0.021, 0.0355, '#292c2f', 0.0015); strip(0.0468, 0.055, 0.208, -0.0365, -0.028, '#292c2f', 0.0015);
      for (let i = 0; i < 5; i++) { const [z, y, a] = at(0.112 + i * 0.02, -0.004); box(mag, 0.0466, 0.0065, 0.042, 0, y, z, '#26292c', a); }
      const [z, y, a] = at(0.218); box(mag, 0.05, 0.015, 0.086, 0, y, z, P, a); const [u, v, w] = at(0.213, -0.043); box(mag, 0.034, 0.012, 0.01, 0, v, u, P, w);
    }
    const bolt = new THREE.Group(); bolt.position.set(0, 0.088, 0.16);
    box(bolt, 0.018, 0.012, 0.1, 0, 0, -0.03, S); box(bolt, 0.075, 0.013, 0.018, 0, 0, 0.018, S);
    return { mag, bolt, flip, flipGlass, flipOff: -3.4, flipEye: [-0.026, 0.026, 0.0795, 0.0215], sight: [0, 0.168, -0.04], relief: 0.27, magRelief: 0.295, butt: 0.48, muzzle: [0, 0.055, -0.528], port: [0.04, 0.066, -0.05], R: [0, -0.1, 0.135], L: [0, -0.055, -0.24], Lg: VERT, magHold: [0, -0.2, -0.1], boltHold: [-0.03, 0.088, 0.19], boltTravel: 0.085 };
  },
  smg(b, p, rc) { // MP7: a squared-off polymer block with a rail along its whole top, the magazine up the grip
    const PK = '#2a2c2f', PD = '#1d1f21', SL = '#0b0c0d';
    // the receiver: the rear half a little wider than the front, the front dropping into a nose for the foregrip
    plate(b, 0.056, [[-0.03, 0.084], [0.125, 0.084], [0.125, 0.004], [0.108, -0.012], [0.03, -0.012], [-0.03, -0.004]], PK);
    plate(b, 0.048, [[-0.236, 0.084], [-0.02, 0.084], [-0.02, -0.004], [-0.196, -0.004], [-0.206, -0.03], [-0.236, -0.03], [-0.25, -0.006], [-0.25, 0.064]], PK);
    for (const sx of [-1, 1]) {
      // the long slots and cut-outs along the front half
      for (const [z, y, l] of [[-0.2, 0.058, 0.034], [-0.15, 0.058, 0.03], [-0.098, 0.06, 0.05], [-0.2, 0.028, 0.02], [-0.16, 0.028, 0.026]]) box(b, 0.004, 0.009, l, sx * 0.0232, y, z, SL);
      box(b, 0.003, 0.003, 0.2, sx * 0.0236, 0.044, -0.13, PD); // a moulded rib
      // screws: two at the front, one at the back
      for (const [z, y] of [[-0.222, 0.028], [-0.068, 0.028], [0.106, 0.012]]) { tube(b, 0.0048, 0.0048, 0.003, sx * (z > 0 ? 0.0285 : 0.0245), y, z, '#3d4043', 12, 0, 0, Math.PI / 2); box(b, 0.001, 0.001, 0.006, sx * (z > 0 ? 0.0302 : 0.0262), y, z, SL); }
      // the ambidextrous selector over the grip, with its red markings behind it
      box(b, 0.004, 0.011, 0.026, sx * 0.0295, 0.03, 0.045, PD, 0.5);
      box(b, 0.0012, 0.005, 0.012, sx * 0.0284, 0.016, 0.078, rc); box(b, 0.0012, 0.006, 0.006, sx * 0.0284, 0.03, 0.08, '#45484c');
    }
    box(b, 0.003, 0.018, 0.046, 0.0258, 0.05, -0.0, SL); // the ejection port, right
    box(b, 0.01, 0.006, 0.016, -0.03, 0.002, 0.012, PD); // bolt release, left
    // the top rail the full length, and the folding iron sights, down, at each end
    rail(b, 0.091, -0.236, 0.122, 0.04);
    box(b, 0.032, 0.012, 0.026, 0, 0.106, -0.218, PD); box(b, 0.006, 0.006, 0.02, 0, 0.114, -0.214, PD, -0.3);
    box(b, 0.032, 0.012, 0.026, 0, 0.106, 0.1, PD); box(b, 0.022, 0.005, 0.02, 0, 0.113, 0.104, PD, 0.3);
    // a stubby barrel and its flash hider
    tube(b, 0.0125, 0.0125, 0.014, 0, 0.045, -0.257, PD, 16); tube(b, 0.0085, 0.0085, 0.03, 0, 0.045, -0.276, '#3a3d40', 14);
    tube(b, 0.0115, 0.0115, 0.034, 0, 0.045, -0.305, PD, 16);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; box(b, 0.004, 0.004, 0.018, Math.cos(a) * 0.0112, 0.045 + Math.sin(a) * 0.0112, -0.312, SL, 0, 0, a); }
    tube(b, 0.006, 0.006, 0.002, 0, 0.045, -0.3225, '#050505', 12);
    // the pistol grip, raked a little, with its ribbed panels and the flared mouth of the magazine well
    plate(b, 0.036, [[0.036, -0.01], [0.1, -0.01], [0.116, -0.124], [0.054, -0.128], [0.046, -0.07], [0.038, -0.05]], PK);
    for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) box(b, 0.002, 0.08, 0.004, sx * 0.0182, -0.065, 0.06 + k * 0.009, PD, -0.13);
    box(b, 0.04, 0.008, 0.066, 0, -0.126, 0.086, PD, -0.06);
    guard(b, -0.046, 0.036, 0.0);
    // the folding foregrip, swung down under the nose
    tube(b, 0.006, 0.006, 0.032, 0, -0.028, -0.212, '#3d4043', 12, 0, 0, Math.PI / 2);
    plate(b, 0.026, [[-0.226, -0.026], [-0.198, -0.026], [-0.196, -0.13], [-0.224, -0.136]], PK);
    for (let k = 0; k < 5; k++) box(b, 0.028, 0.0035, 0.024, 0, -0.06 - k * 0.014, -0.21, PD);
    box(b, 0.03, 0.01, 0.03, 0, -0.136, -0.21, PD);
    // the stock: two thin rods out to a narrow butt plate
    for (const sx of [-1, 1]) tube(b, 0.0048, 0.0048, 0.22, sx * 0.016, 0.052, 0.235, '#303235', 10);
    box(b, 0.05, 0.03, 0.012, 0, 0.05, 0.128, PD); // where they go in
    plate(b, 0.044, [[0.33, 0.082], [0.352, 0.082], [0.36, -0.058], [0.346, -0.072], [0.33, -0.03]], PK);
    box(b, 0.046, 0.15, 0.008, 0, 0.004, 0.359, '#181a1b'); // rubber pad
    microDot(b, p, 0.168, -0.034);
    // 40 rounds of 4.6 mm, up inside the grip: only the lower half shows
    const mag = new THREE.Group(); mag.position.set(0, -0.03, 0.074);
    box(mag, 0.028, 0.2, 0.04, 0, -0.1, 0.013, '#2e3134', -0.13);
    box(mag, 0.032, 0.012, 0.048, 0, -0.205, 0.027, PD, -0.13);
    for (let k = 0; k < 3; k++) box(mag, 0.0302, 0.003, 0.03, 0, -0.13 - k * 0.022, 0.017 + k * 0.003, '#24272a', -0.13);
    // the T-shaped charging handle, at the back under the rail
    const bolt = new THREE.Group(); bolt.position.set(0, 0.07, 0.128);
    box(bolt, 0.072, 0.01, 0.014, 0, 0, 0.004, PD); box(bolt, 0.016, 0.01, 0.03, 0, 0, -0.01, PD);
    return { mag, bolt, sight: [0, 0.168, -0.035], relief: 0.25, butt: 0.36, muzzle: [0, 0.045, -0.323], port: [0.04, 0.05, 0.0], R: [0, -0.066, 0.08], L: [0, -0.08, -0.21], Lg: VERT, magHold: [0, -0.23, 0.1], boltHold: [-0.04, 0.07, 0.132], boltTravel: 0.05 };
  },
  sniper(b, p, rc) { // MK14 EBR: the M14 action bedded in a long silver aluminium chassis, a big scope on top
    const AL = '#33363a', ALD = '#2a2c30', BK = '#2a2c2e', B2 = '#1d1f21', H = '#0c0d0e';
    // the chassis: it wraps the action's lower half, carries the magazine well and runs on as the handguard
    plate(b, 0.066, [[-0.25, 0.042], [0.12, 0.042], [0.16, 0.004], [0.14, -0.045], [-0.03, -0.045], [-0.04, -0.075], [-0.17, -0.075], [-0.18, -0.045], [-0.25, -0.038]], AL);
    plate(b, 0.07, [[-0.63, 0.084], [-0.25, 0.084], [-0.25, -0.038], [-0.6, -0.034], [-0.63, -0.02]], AL);
    // the handguard's oval cut-outs in two rows, and short side rails at the front
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 6; k++) { const z = -0.29 - k * 0.05; box(b, 0.004, 0.012, 0.034, sx * 0.0352, 0.058, z, H); if (k < 4) box(b, 0.004, 0.012, 0.03, sx * 0.0352, 0.024, z - 0.02, H); }
      for (let z = -0.6; z < -0.47; z += 0.024) box(b, 0.009, 0.022, 0.013, sx * 0.039, 0.004, z, ALD);
      box(b, 0.006, 0.016, 0.14, sx * 0.0362, 0.004, -0.535, ALD);
      for (const [z, y] of [[-0.22, 0.0], [0.04, 0.012], [0.11, 0.0], [-0.6, 0.068]]) { tube(b, 0.006, 0.006, 0.003, sx * 0.0345, y, z, '#4e5257', 10, 0, 0, Math.PI / 2); box(b, 0.001, 0.0012, 0.006, sx * 0.0362, y, z, H); }
    }
    for (let z = -0.6; z < -0.3; z += 0.024) box(b, 0.03, 0.008, 0.013, 0, -0.042, z, ALD); // the bottom rail
    // the M14 action on top, black: the receiver, the op rod channel down the right and its handle (see bolt)
    plate(b, 0.05, [[-0.25, 0.042], [0.12, 0.042], [0.13, 0.062], [0.1, 0.086], [-0.25, 0.086]], BK);
    box(b, 0.004, 0.026, 0.11, 0.0262, 0.064, -0.045, H);
    box(b, 0.006, 0.016, 0.16, 0.034, 0.05, -0.2, B2); // the op rod, forward of the handle
    box(b, 0.006, 0.02, 0.04, -0.035, -0.02, 0.04, S); // the magazine release
    rail(b, 0.098, -0.63, 0.12);
    // the long barrel: a gas block and the front sight's tall ears at the end of the handguard, then a muzzle brake
    tube(b, 0.0135, 0.0155, 0.24, 0, 0.05, -0.73, '#3a3d42', 14);
    tube(b, 0.012, 0.012, 0.07, 0, 0.016, -0.665, BK, 12); box(b, 0.028, 0.058, 0.03, 0, 0.034, -0.66, BK);
    box(b, 0.022, 0.03, 0.024, 0, 0.078, -0.66, BK); box(b, 0.004, 0.028, 0.008, 0, 0.104, -0.66, S);
    for (const sx of [-1, 1]) box(b, 0.004, 0.036, 0.016, sx * 0.012, 0.104, -0.66, BK, 0, 0, -sx * 0.22);
    tube(b, 0.02, 0.02, 0.07, 0, 0.05, -0.865, B2, 16);
    for (let k = 0; k < 3; k++) for (const sx of [-1, 1]) box(b, 0.004, 0.012, 0.012, sx * 0.019, 0.05, -0.845 - k * 0.018, H);
    // the bipod, folded forward under the front, legs and springs
    box(b, 0.04, 0.016, 0.04, 0, -0.05, -0.58, BK);
    for (const sx of [-1, 1]) { tube(b, 0.0075, 0.0075, 0.2, sx * 0.016, -0.06, -0.69, B2, 10); tube(b, 0.0055, 0.0055, 0.12, sx * 0.016, -0.06, -0.81, '#3a3d42', 10); tube(b, 0.0045, 0.0045, 0.08, sx * 0.016, -0.048, -0.63, '#45484d', 8); box(b, 0.014, 0.01, 0.02, sx * 0.016, -0.062, -0.875, B2); }
    // the stock: a buffer tube out of the back of the chassis, a skeletal adjustable stock with holes through
    // it, the cheek riser on two posts, and a butt plate that adjusts up and down
    tube(b, 0.021, 0.021, 0.3, 0, 0.044, 0.27, B2, 16);
    plate(b, 0.05, [[0.29, 0.066], [0.465, 0.066], [0.478, -0.1], [0.44, -0.112], [0.39, -0.03], [0.29, 0.016]], ALD);
    for (const [z, y] of [[0.33, 0.04], [0.37, 0.04], [0.41, 0.04], [0.44, 0.0], [0.45, -0.05], [0.415, 0.0]]) tube(b, 0.0085, 0.0085, 0.054, 0, y, z, H, 12, 0, 0, Math.PI / 2);
    for (const z of [0.32, 0.42]) tube(b, 0.005, 0.005, 0.03, 0, 0.078, z, S, 8, 0);
    box(b, 0.038, 0.016, 0.17, 0, 0.098, 0.37, B2); box(b, 0.04, 0.008, 0.16, 0, 0.108, 0.37, '#252729'); // cheek riser
    box(b, 0.052, 0.2, 0.016, 0, -0.022, 0.484, B2); box(b, 0.054, 0.05, 0.02, 0, -0.1, 0.48, BK);
    pistolGrip(b, 0.1, -0.04); guard(b, -0.01, 0.085, -0.04);
    box(b, 0.052, 0.006, 0.1, 0, -0.04, -0.43, rc); // a painted band under the handguard
    // the scope: rings on the rail, a 30 mm tube, turrets, a big objective bell, and the eyepiece with its
    // power ring, open at both ends with the glass inside
    const SY = 0.165, SC = '#2b2d30';
    for (const z of [-0.1, 0.06]) { box(b, 0.032, 0.044, 0.026, 0, 0.127, z, BK); ring(b, 0.0215, 0.0055, 0, SY, z, BK, 28); tube(b, 0.004, 0.004, 0.008, 0.022, 0.123, z, S, 8, 0, 0, Math.PI / 2); }
    // the tube is hollow, lens to lens, with nothing across the bore: the world shows through it
    put(b, new THREE.CylinderGeometry(0.016, 0.016, 0.28, 48, 1, true), SC, 0, SY, -0.03, Math.PI / 2);
    put(b, new THREE.CylinderGeometry(0.019, 0.019, 0.05, 40, 1, true), SC, 0, SY, -0.02, Math.PI / 2); // the turret saddle
    liner(b, 0.045, 0.045, 0.066, 0, SY, -0.353); liner(b, 0.0452, 0.0152, 0.15, 0, SY, -0.245); liner(b, 0.0152, 0.0152, 0.28, 0, SY, -0.03);
    liner(b, 0.0152, 0.0222, 0.05, 0, SY, 0.135); liner(b, 0.0232, 0.0232, 0.056, 0, SY, 0.188);
    tube(b, 0.017, 0.017, 0.03, 0, SY + 0.03, -0.02, '#3a3d40', 24, 0); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; box(b, 0.0025, 0.026, 0.0025, Math.cos(a) * 0.0172, SY + 0.03, -0.02 + Math.sin(a) * 0.0172, B2); }
    tube(b, 0.015, 0.015, 0.026, 0.03, SY, -0.02, '#3a3d40', 22, 0, 0, Math.PI / 2); tube(b, 0.012, 0.012, 0.018, -0.026, SY, -0.02, '#3a3d40', 20, 0, 0, Math.PI / 2); // windage, parallax
    put(b, new THREE.CylinderGeometry(0.016, 0.046, 0.15, 40, 1, true), SC, 0, SY, -0.245, Math.PI / 2); // objective bell
    put(b, new THREE.CylinderGeometry(0.046, 0.046, 0.08, 40, 1, true), SC, 0, SY, -0.36, Math.PI / 2);
    ring(b, 0.046, 0.0025, 0, SY, -0.33, '#3a3d40', 40);
    put(b, new THREE.CylinderGeometry(0.023, 0.016, 0.05, 32, 1, true), SC, 0, SY, 0.135, Math.PI / 2); // eyepiece
    put(b, new THREE.CylinderGeometry(0.024, 0.024, 0.07, 32, 1, true), SC, 0, SY, 0.195, Math.PI / 2);
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; box(b, 0.003, 0.003, 0.02, Math.cos(a) * 0.0245, SY + Math.sin(a) * 0.0245, 0.125, B2, 0, 0, a); } // the power ring
    scopeGlass(b, p, 0.046, 0, SY, -0.4, -1); scopeGlass(b, p, 0.024, 0, SY, 0.23, 1); // objective and eyepiece
    // 20-round box magazine
    const mag = new THREE.Group(); mag.position.set(0, -0.06, -0.105);
    box(mag, 0.044, 0.15, 0.094, 0, -0.07, -0.006, '#2e3134', 0.04);
    for (let k = 0; k < 2; k++) box(mag, 0.0455, 0.004, 0.07, 0, -0.06 - k * 0.04, -0.006, '#24272a', 0.04);
    box(mag, 0.05, 0.012, 0.1, 0, -0.152, -0.014, P, 0.04);
    // bolt and the operating rod's handle, on the right
    const bolt = new THREE.Group(); bolt.position.set(0.03, 0.064, -0.045);
    box(bolt, 0.006, 0.02, 0.1, -0.002, 0, 0, ST); box(bolt, 0.03, 0.012, 0.016, 0.014, 0, -0.03, S); box(bolt, 0.01, 0.022, 0.02, 0.028, 0, -0.03, S);
    return { mag, bolt, pipEye: [0, 0.165, 0.2335, 0.023], sight: [0, 0.165, 0.17], relief: 0.118, butt: 0.49, muzzle: [0, 0.05, -0.9], port: [0.04, 0.07, -0.06], R: [0, -0.11, 0.135], L: [0, 0.015, -0.42], slide: 0.06, magHold: [0, -0.16, -0.11], boltHold: [0.07, 0.05, -0.07], boltTravel: 0.085 };
  },
  pistol(b, p, rc) { // Beretta M9, traced off photographs, with a can on a threaded barrel and suppressor-height sights
    const W = '#e9e6da', C = '#2a2c2e', CK = '#1f2123', SL = '#26282b'; // the front dot, the can, the slide
    m9Lower(b);
    // barrel: bare from the chamber to the crown, a short threaded stub, and the can
    tube(b, 0.0107, 0.0107, PZ(414) - PZ(1256), 0, 0, (PZ(414) + PZ(1256)) / 2, ST, 22);
    tube(b, 0.0042, 0.0042, 0.001, 0, 0, PZ(1256) - 0.0003, '#050505', 12);
    tube(b, 0.0085, 0.0085, 0.013, 0, 0, PZ(1256) - 0.006, S, 14); for (let i = 0; i < 3; i++) ring(b, 0.0086, 0.0011, 0, 0, PZ(1256) - 0.003 - i * 0.0035, P, 14);
    const c0 = PZ(1256) - 0.012, c1 = c0 - 0.235; // the can, rear to front
    tube(b, 0.021, 0.021, c0 - c1, 0, 0, (c0 + c1) / 2, C, 28);
    tube(b, 0.0195, 0.021, 0.01, 0, 0, c1 - 0.005, C, 28); tube(b, 0.0055, 0.0055, 0.004, 0, 0, c1 - 0.009, '#050505', 10);
    tube(b, 0.02, 0.021, 0.01, 0, 0, c0 + 0.004, C, 28);
    for (let i = 0; i < 6; i++) tube(b, 0.0216, 0.0216, 0.005, 0, 0, c0 - 0.018 - i * 0.009, CK, 28); // knurled band
    box(b, 0.0015, 0.008, 0.06, 0.0212, 0, c0 - 0.13, rc); // a band of print on the can
    // the slide (moves): closed at the back, its rear face leaning forward over the hammer; the ejection port on
    // the right; open on top from there to the nose, where the barrel lies flush between the walls
    const slide = new THREE.Group();
    const back = interp([[PY(322), PZ(180)], [PY(300), PZ(183)], [PY(290), PZ(190)], [PY(250), PZ(218)], [PY(210), PZ(241)], [PY(200), PZ(250)]]);
    prism(slide, SLIDE_SECTION, SL, 0, PZ(414), { rear: back }); m9Hammer(slide);
    prism(slide, WALL.map(([x, y]) => [-x, y]), SL, PZ(414), PZ(1131)); // left wall, unbroken
    prism(slide, [[0.0115, SLIDE_BOT], [0.019, SLIDE_BOT], [0.019, PY(230)], [0.0115, PY(230)]], SL, PZ(414), PZ(602)); // right wall under the port
    prism(slide, WALL, SL, PZ(602), PZ(1131));
    // the nose: closed round the barrel, reaching down over the recoil spring, narrowing a little at the front
    const NOSE = mirrorX([[0.019, PY(381)], [0.019, -0.002], ...SHOULDER.slice(1)]).map(([x, y], i, a) => (y < PY(372) ? [x * 0.96, y] : [x, y]));
    const hole = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; hole.push([Math.cos(a) * 0.0109, Math.sin(a) * 0.0109]); }
    prism(slide, NOSE, SL, PZ(1131), PZ(1216), { holes: [hole], taper: 0.88 });
    for (const sx of [-1, 1]) {
      // cocking serrations behind the port, leaning forward at the top
      for (let i = 0; i < 18; i++) { const [z] = px(380 + i * 11.4, 290); box(slide, 0.0016, SLIDE_TOP - PY(253) + (PY(253) - SLIDE_BOT), 0.0014, sx * 0.0191, (PY(253) + SLIDE_BOT) / 2, z, '#141517', -0.144); }
      { const [z, y] = px(302, 299); tube(slide, 0.0013, 0.0013, 0.0008, sx * 0.0192, y, z, '#c4231c', 10, 0, 0, Math.PI / 2); } // the red "fire" dot
    }
    // sights, three white dots: a broad front post rounded off to the front, and a wide
    // rear block with a square notch. Tops level, and the dots in one row as the eye sees them.
    const SIGHT = 0.0275, ft = PZ(1153), fl = PZ(1153) - PZ(1206), h = SIGHT - SLIDE_TOP;
    prism(slide, [[-0.0034, SLIDE_TOP - 0.001], [0.0034, SLIDE_TOP - 0.001], [0.0034, SIGHT - 0.0008], [0.0027, SIGHT], [-0.0027, SIGHT], [-0.0034, SIGHT - 0.0008]], P, ft, ft - fl,
      { front: (y) => ft - Math.max(0.0018, fl * Math.sqrt(Math.max(0, 1 - Math.max(0, (y - SLIDE_TOP) / h) ** 2))) });
    tube(slide, 0.003, 0.003, 0.0008, 0, SIGHT - 0.0048, ft + 0.0003, W, 14);
    const rz = PZ(292), notch = 0.008, gap = 0.0042;
    prism(slide, [[-0.0168, SLIDE_TOP - 0.0012], [0.0168, SLIDE_TOP - 0.0012], [0.0165, SIGHT], [gap, SIGHT], [gap, SIGHT - notch], [-gap, SIGHT - notch], [-gap, SIGHT], [-0.0165, SIGHT]], P, rz, PZ(336));
    for (const sx of [-1, 1]) tube(slide, 0.002, 0.002, 0.0008, sx * 0.0104, SIGHT - 0.003, rz + 0.0003, '#55544f', 14); // dimmer than the front dot, so the eye goes to the middle
    box(slide, 0.019, 0.003, PZ(290) - PZ(338), 0, SLIDE_TOP - 0.0005, (PZ(290) + PZ(338)) / 2, P); // the dovetail's base
    // magazine: 15 rounds, steel body inside the grip, its floorplate below
    const mag = new THREE.Group(); mag.position.set(0, -0.182, 0.099);
    box(mag, 0.028, 0.13, 0.05, 0, 0.064, -0.012, '#3c3f43', -0.24); box(mag, 0.016, 0.006, 0.04, 0, 0.128, -0.03, '#b08d4a', -0.24);
    box(mag, 0.04, 0.011, 0.066, 0, -0.0115, 0, P); // floorplate
    return { mag, bolt: slide, sight: [0, SIGHT, PZ(314)], relief: 0.42, butt: 0.7, muzzle: [0, 0, c1 - 0.011], port: [0.02, 0.008, 0.035], R: [0, -0.093, 0.095], L: IDLE, Lg: VERT, magHold: [0, -0.19, 0.1], boltHold: [0.006, -0.005, 0.075], boltTravel: 0.06, integral: true, pistol: true };
  },
  at4(b, p) { // AT4: a tube of wound glass fibre between two eight-sided rubber bumpers, sights that stand up on its left, the firing mechanism on top
    const OD = '#575438', OL = '#4a4a30', RED = '#a8231a', RUB = '#222426', WEB = '#23241c', r = TUBE.r, len = TUBE.z1 - TUBE.z0;
    if (FINE || p) p.add(tubeSkin(FINE)); tube(b, r - 0.0008, r - 0.0008, len, 0, 0, (TUBE.z0 + TUBE.z1) / 2, OD, 20);
    const oct = (q, turn = Math.PI / 8) => Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4 + turn) * q, Math.sin(i * Math.PI / 4 + turn) * q]);
    // a bumper: flared out from the tube, a thick lip, the round hole in it (s: which way it faces)
    const cap = (z, s) => {
      put(b, new THREE.CylinderGeometry(s > 0 ? 0.112 : r + 0.006, s > 0 ? r + 0.006 : 0.112, 0.06, 8, 1).rotateY(Math.PI / 8).rotateX(Math.PI / 2), RUB, 0, 0, z - s * 0.052);
      const lip = new THREE.Shape(oct(0.114).map(([x, y]) => new THREE.Vector2(x, y))), hole = new THREE.Path(); hole.absarc(0, 0, 0.063, 0, Math.PI * 2, true); lip.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(lip, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: FINE ? 3 : 1, curveSegments: FINE ? 24 : 10 }); g.translate(0, 0, -0.016); put(b, g, RUB, 0, 0, z);
      ring(b, 0.064, 0.0045, 0, 0, z + s * 0.021, '#0e0f10', FINE ? 32 : 14); ring(b, r + 0.004, 0.005, 0, 0, z - s * 0.084, RUB, FINE ? 32 : 14);
      { const g = new THREE.CylinderGeometry(0.0625, 0.0625, 0.22, FINE ? 28 : 12, 1, true).rotateX(Math.PI / 2), I = g.index.array, N = g.attributes.normal.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; for (let i = 0; i < N.length; i++) N[i] *= -1; put(b, g, '#1b1c1a', 0, 0, z - s * 0.09); } tube(b, 0.0625, 0.0625, 0.002, 0, 0, z - s * 0.19, '#050505', 16); // (the bore, and the dark further in)
    };
    cap(-0.535, -1); cap(0.92, 1);
    // clamps round it
    for (const z of [0.262, 0.52]) { tube(b, r + 0.0032, r + 0.0032, 0.024, 0, 0, z, '#26271f', 20); box(b, 0.012, 0.01, 0.026, 0.035, -0.06, z, '#1c1d1b', 0, 0, 0.6); }
    tube(b, r + 0.0022, r + 0.0022, 0.05, 0, 0, 0.8, OL, 20);
    // the firing mechanism: a channel along the top, the cocking lever lying in it, the red button at its front end under his thumb
    box(b, 0.032, 0.018, 0.34, 0.012, r + 0.004, 0.22, OL); box(b, 0.02, 0.012, 0.3, 0.012, r + 0.015, 0.23, '#35362a'); for (const z of [0.1, 0.24, 0.36]) box(b, 0.036, 0.006, 0.014, 0.012, r + 0.014, z, '#22241d');
    box(b, 0.012, 0.016, 0.07, 0.03, r + 0.012, 0.195, '#1d1e1c', 0, 0, -0.4); tube(b, 0.0065, 0.0065, 0.03, 0.041, r + 0.011, 0.17, '#1d1e1c', 10, 0, 0, Math.PI / 2 - 0.4); // the lever and its knob
    box(b, 0.026, 0.02, 0.0345, 0.0075, r + 0.008, 0.0548, OL); const bolt = new THREE.Group(); tube(bolt, 0.0076, 0.0076, 0.012, 0.01, r + 0.023, PUSH, RED, 14, 0); /* (it goes in under his finger) */ box(b, 0.007, 0.022, 0.036, -0.0165, r + 0.006, 0.05, RED, 0, 0, 0.35); // trigger, and the safety catch beside it
    // the sights, on the left shoulder of the tube: a plain ring on one stem to look through, and a single post in front of it, its tip where the round goes
    const SX = -0.06, SY = 0.118, rz = -0.12, fz = -0.44, house = (z) => { box(b, 0.034, 0.028, 0.09, -0.05, 0.05, z + 0.03, OL, 0, 0, 0.62); box(b, 0.016, 0.022, 0.02, SX, 0.069, z, '#1b1c1b'); }; house(rz); house(fz);
    { const R1 = 0.0088, foot = 0.078, top = SY - R1; box(b, 0.0042, top - foot + 0.0006, 0.0034, SX, (top + foot) / 2, rz, P); ring(b, R1, 0.0012, SX, SY, rz, P, FINE ? 36 : 14); } // the rear one
    box(b, 0.0046, 0.014, 0.0034, SX, 0.084, fz, P); box(b, 0.0022, SY - 0.09, 0.0026, SX, (SY + 0.09) / 2, fz, P); box(b, 0.0022, 0.002, 0.0006, SX, SY - 0.001, fz + 0.0014, '#c9cabd'); // the front one
    // the shoulder stop folded down, and the grip under the front
    plate(b, 0.052, [[0.2, -r + 0.004], [0.222, -r + 0.004], [0.214, -r - 0.05], [0.196, -r - 0.062], [0.19, -r - 0.05]], '#24261f'); box(b, 0.056, 0.012, 0.05, 0, -r - 0.004, 0.215, OL);
    box(b, 0.05, 0.014, 0.09, 0, -r - 0.003, -0.28, OL); // (as thick as his closed hand is hollow)
    for (const [a, q, l, c] of [[0.08, 0.0355, 0.142, RUB], [0.154, 0.0385, 0.01, '#141516'], [0.0135, 0.0385, 0.007, '#141516']]) put(b, new THREE.CylinderGeometry(q, q, l, FINE ? 28 : 10), c, 0, -r - a, -0.28); for (let i = 0; i < 9; i++) put(b, new THREE.CylinderGeometry(0.0368, 0.0368, 0.005, FINE ? 28 : 10), '#17181a', 0, -r - 0.03 - i * 0.0125, -0.28);
    // its sling, drawn tight along the right side, a buckle on it
    const strap = Array.from({ length: 13 }, (_, i) => { const u = i / 12, q = r + 0.004 + 0.016 * Math.sin(u * Math.PI), a = -0.62; return [Math.cos(a) * q, Math.sin(a) * q, 0.09 + u * 0.71]; }); // (it starts behind his hand)
    for (let i = 0; i < 12; i++) { const [x0, y0, z0] = strap[i], [x1, y1, z1] = strap[i + 1], l = Math.hypot(x1 - x0, y1 - y0, z1 - z0); box(b, 0.003, 0.03, l + 0.002, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, WEB, 0, Math.atan2(Math.hypot(x1 - x0, y1 - y0) * (i < 6 ? 1 : -1), z1 - z0), -0.62); }
    box(b, 0.007, 0.036, 0.03, 0.0675, -0.048, 0.3, '#121313', 0, 0, -0.62); for (const z of [0.09, 0.8]) box(b, 0.008, 0.034, 0.012, 0.058, -0.0415, z, '#121313', 0, 0, -0.62);
    // its "magazine": the round, seen by its nose down the bore while it is loaded
    const mag = new THREE.Group(), rd = roundModel(true); rd.scale.setScalar(ROUND); mag.add(rd); mag.position.z = ROUND_AT;
    return { mag, bolt, sight: [SX, SY, rz], relief: 0.4, butt: 0.36, muzzle: [0, 0, -0.56], port: [0, 0, 0], R: [0, 0, -0.036], L: [0, -r - 0.085, -0.28], Lg: VERT, magHold: [0, 0, ROUND_AT], boltHold: [0, 0, 0], boltTravel: 0, integral: true, tube: true };
  },
};

// The mark's colour, worn down to something that belongs on a gun.
const MARK = '#ff00fe'; // stands in for a mark's colour in a shared build
const paint = () => '#2c2e31'; // no marks: the band that showed one is the gun's own finish
// Leave out the parts too small to see on somebody else's gun.
function trim(g) {
  const size = new THREE.Vector3();
  for (const m of [...g.children]) if (m.isMesh) { m.geometry.computeBoundingBox(); m.geometry.boundingBox.getSize(size); if (Math.max(size.x, size.y, size.z) < 0.062 || Math.min(size.x, size.y, size.z) < 0.0045) g.remove(m); }
}
// A whole gun in one piece, for lying on the ground.
export function plainGun(id, rarity) {
  const g = new THREE.Group(), spec = BUILD[id](g, new THREE.Group(), paint(rarity));
  g.add(spec.bolt); trim(g); g.add(spec.mag);
  return g;
}

// ---------------- choreography ----------------
// Key frames: [time, ...values]; times are fractions of the reload. Gun poses are
// x y z rx ry rz offsets; hands are positions (with a grip rotation) in gun space.
const smooth = (k) => k * k * (3 - 2 * k);
const ramp = (a, b, t) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));
function at(keys, t, out) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const k = b === a ? 0 : smooth(Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))));
  for (let j = 1; j < a.length; j++) out[j - 1] = a[j] + (b[j] - a[j]) * k;
  return out;
}
const POUCH = [-0.2, -0.52, 0.12], P2 = POUCH;
const DUMP = [0.06, -0.14, 0.16]; // the dump pouch at the hip, from the magazine pouches: where a part-used magazine is stowed // where fresh magazines come from in first person; a whole body has real pouches
const VERT = 1; // the grip for something upright, such as a magazine; 0 is under the handguard
const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
const turned = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
// palm left of the magazine, fingers round the front, thumb behind
const MAG_GRIP = turned(0.12, 0.15, 0).multiply(basis([0, 0, -1], [1, 0, 0], [0, -1, 0]));
// palm behind and right of the pistol grip, fingers round the front, index finger up by the trigger
export const PISTOL_GRIP = turned(-0.3, 0, 0).multiply(turned(0, -0.8, 0)).multiply(basis([0, 0, 1], [-1, 0, 0], [0, -1, 0]));
const FORE_GRIP = turned(0.0, -0.12, 0.25);
// on a launcher's tube: laid against it from the right (a hand of its own, opened as wide as that is: body.js openHand), the fingers
// up over the top, just ahead of the firing mechanism; and the left, straight round the grip under its front
export const TUBE_GRIP = basis([0, -1, 0], [-1, 0, 0], [0, 0, -1]).multiply(turned(0, 0, -0.03));
const _over = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
const POST_GRIP = basis([0, 0, -1], [1, 0, 0], [0, -1, 0]);
const ROUND = 1.4, ROUND_AT = -0.178, PUSH = 0.045, OVER = 0.24; // the round beside the tube's measures; where it lies in it
// The pistol is held in one hand, sculpted round it (scripts/hands.mjs): here is its wrist, in the gun's own measures (set from there).
// The left hand is away from it (IDLE) but for a reload.
export const PISTOL_WRIST = new THREE.Vector3(0.016, -0.106, 0.215);
const IDLE = [-0.24, -0.5, 0.16];
// over the top of the receiver, palm down, two fingers hooked round the charging handle's latch
const CH_GRIP = turned(0, 0, Math.PI * 0.92).multiply(turned(0.25, 0.3, 0));
// over a pistol's slide from the left: the palm on its near side, the fingers across the top and down the far one
const SLIDE_GRIP = turned(0, 0.35, 0).multiply(turned(0, 0, 0.65)).multiply(basis([1, 0, 0], [0, -1, 0], [0, 0, -1]));
const Z6 = [0, 0, 0, 0, 0, 0];

// sounds at fractions of the reload, played by the player. An empty gun has to be cocked again
// once the fresh magazine is in; with a round still in the chamber it does not.
const SOUNDS = {
  ar: [[0.18, 'magOut'], [0.61, 'magIn'], [0.635, 'seat']], arE: [[0.2, 'magOut'], [0.51, 'magIn'], [0.535, 'seat'], [0.71, 'chBack'], [0.762, 'chFwd']],
  smg: [[0.18, 'magOut'], [0.61, 'magIn']], smgE: [[0.2, 'magOut'], [0.5, 'magIn'], [0.75, 'rackBack'], [0.79, 'rackFwd']],
  sniper: [[0.18, 'magOut'], [0.61, 'magIn']],
  pistol: [[0.18, 'magOut'], [0.61, 'magIn']], at4E: [[0.52, 'magIn'], [0.655, 'seat']], pistolE: [[0.18, 'magOut'], [0.48, 'magIn'], [0.655, 'rackBack'], [0.738, 'rackFwd']], sniperE: [[0.28, 'magOut'], [0.58, 'magIn'], [0.77, 'rackBack'], [0.83, 'rackFwd']],
};
export const reloadSounds = (id, empty) => SOUNDS[id + (empty ? 'E' : '')] || [];
// when the spent magazine leaves the gun, on an empty reload
const DROP_AT = { ar: 0.2, smg: 0.2, sniper: 0.3, pistol: 0.2 };
const cache = new Map();
const canGeo = (() => {
  const g = new THREE.Group();
  tube(g, 0.027, 0.027, 0.2, 0, 0, 0, K, 16); tube(g, 0.0275, 0.0275, 0.012, 0, 0, 0.085, S, 16); tube(g, 0.022, 0.027, 0.012, 0, 0, -0.106, P, 16);
  return bakeGeometry(g);
})();

// The guns are built to a common sketch and then drawn out lengthwise to their real proportions (an MP7
// is small, but still long and slim, not stubby): the model and every point on it that hands, eye and
// muzzle use.
const LONG = { smg: 1.3, ar: 1.1 };
function stretch(id, body, glass, spec) {
  const k = LONG[id] || 1;
  if (k === 1) return spec;
  const wrap = (g) => { if (!g) return; const w = new THREE.Group(); w.scale.z = k; for (const c of [...g.children]) w.add(c); g.add(w); };
  for (const g of [body, glass, spec.mag, spec.bolt, spec.flip, spec.flipGlass]) wrap(g);
  for (const g of [spec.mag, spec.bolt, spec.flip]) if (g) g.position.z *= k;
  for (const key of ['sight', 'muzzle', 'port', 'R', 'L', 'magHold', 'boltHold', 'flipEye']) if (spec[key]) spec[key][2] *= k;
  spec.butt *= k; spec.boltTravel *= k;
  return spec;
}

export class Gun {
  constructor(id, rarity, thirdPerson = false, plain = false) {
    rarity = 0; // one version of every gun
    this.id = id; this.tp = thirdPerson;
    const fine = !thirdPerson && !plain;
    const key = id + rarity + (plain ? 'p' : '') + (fine ? 'f' : '');
    let b = cache.get(key);
    if (!b && fine) {
      // the detailed build is made once per gun, its mark's colour a placeholder; each mark then gets
      // its own colours over the same shape
      let base = cache.get(id + 'fine');
      if (!base) {
        const body = new THREE.Group(), glass = new THREE.Group();
        FINE = true;
        const spec = stretch(id, body, glass, BUILD[id](body, glass, MARK));
        FINE = false;
        spec.magAt = spec.mag.position.clone(); spec.boltAt = spec.bolt.position.clone(); if (spec.flip) spec.flipAt = spec.flip.position.clone();
        base = { spec, body: bakeGeometry(body), glass, mag: bakeGeometry(spec.mag), bolt: bakeGeometry(spec.bolt), flip: spec.flip ? bakeGeometry(spec.flip) : null };
        cache.set(id + 'fine', base);
      }
      const want = new THREE.Color(paint(rarity)), mk = new THREE.Color(MARK);
      const recolour = (geo) => {
        const out = new THREE.BufferGeometry();
        for (const k of ['position', 'normal']) out.setAttribute(k, geo.attributes[k]);
        out.setIndex(geo.index);
        const c = geo.attributes.color.clone(), a = c.array;
        for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - mk.r) + Math.abs(a[i + 1] - mk.g) + Math.abs(a[i + 2] - mk.b) < 0.02) { a[i] = want.r; a[i + 1] = want.g; a[i + 2] = want.b; }
        out.setAttribute('color', c); out.boundingSphere = geo.boundingSphere;
        return out;
      };
      b = { spec: base.spec, body: recolour(base.body), glass: base.glass, mag: recolour(base.mag), bolt: recolour(base.bolt), flip: base.flip && recolour(base.flip) };
      cache.set(key, b);
    }
    if (!b) {
      const body = new THREE.Group(), glass = new THREE.Group();
      FINE = fine;
      const spec = stretch(id, body, glass, BUILD[id](body, glass, paint(rarity)));
      FINE = false;
      spec.magAt = spec.mag.position.clone(); spec.boltAt = spec.bolt.position.clone(); if (spec.flip) spec.flipAt = spec.flip.position.clone();
      if (plain) { body.add(spec.bolt); if (spec.flip) { spec.flip.rotation.z = spec.flipOff; body.add(spec.flip); } trim(body); glass.clear(); }
      b = { spec, body: bakeGeometry(body), glass, mag: bakeGeometry(spec.mag), bolt: plain ? null : bakeGeometry(spec.bolt), flip: spec.flip && !plain ? bakeGeometry(spec.flip) : null };
      if (thirdPerson) for (const g of [b.body, b.mag, b.bolt, b.flip]) if (g) withLods(g, [0.0012, 0.003, 0.008, 0.02, 0.05]); // (lod.js: seen from a way off)
      if (plain) b.whole = withLods(mergeGeometries([b.body, b.mag.clone().translate(spec.magAt.x, spec.magAt.y, spec.magAt.z)]), [0.0012, 0.003, 0.008, 0.02, 0.05]);
      cache.set(key, b);
    }
    const spec = (this.spec = b.spec);
    this.group = new THREE.Group();
    this.pivot = new THREE.Group(); this.group.add(this.pivot);
    const part = (geo) => { const m = new THREE.Mesh(geo, fine ? gunMatFP : gunMat); m.castShadow = thirdPerson; if (thirdPerson) lodded(m); this.pivot.add(m); return m; };
    this.main = part(b.body); this.bare = b.body; this.whole = b.whole || null;
    this.mag = part(b.mag); this.magPos = spec.magAt;
    this.bolt = b.bolt ? part(b.bolt) : new THREE.Object3D(); this.boltPos = spec.boltAt;
    // a magnifier that swings out to the side (the MK18's): its own part, turning about its hinge
    this.flipper = null;
    if (b.flip) { this.flipper = part(b.flip); this.flipper.position.copy(spec.flipAt); this.flipper.rotation.z = spec.flipOff; for (const o of spec.flipGlass.children) this.flipper.add(o.clone()); }
    if (plain) this.mag.castShadow = false;
    for (const o of b.glass.children) this.pivot.add(o.clone());
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(...spec.muzzle); this.pivot.add(this.muzzle);
    const s0 = spec.muzzle; // suppressor
    this.can = plain ? new THREE.Object3D() : part(canGeo); this.can.position.set(s0[0], s0[1], s0[2] - 0.07); this.can.visible = false;
    this.left = new THREE.Object3D(); this.right = new THREE.Object3D(); this.pivot.add(this.left, this.right);
    this.v = [0, 0, 0, 0, 0, 0]; this.gunV = [0, 0, 0, 0, 0, 0]; this.tmp = new THREE.Vector3();
    this.pouch = new THREE.Vector3(...POUCH); this.reloading = false;
    this.empty = true; this.lastReload = -1; this.dropped = false;
    this.tracks = [false, true].map((e) => this.buildTracks(e)); this.tr = this.tracks[1];
    this.pose(-1, 0, 9); this.shotAge = 9;
  }

  // empty: the magazine is dropped, not stowed, and the gun is cocked once the new one is in
  // A magazine change with rounds still in the gun: the part-used magazine is stripped out and stowed
  // in the dump pouch, the empty hand goes up to the magazine pouches for a fresh one, and that one is
  // indexed into the well, pushed home and slapped to seat it. Same for every magazine-fed gun.
  tactical(cant) {
    const s = this.spec, M = s.magHold, fore = [...s.L, s.Lg || 0];
    const P = POUCH, D = [P[0] + DUMP[0], P[1] + DUMP[1], P[2] + DUMP[2]];
    const off = [P[0] - M[0], P[1] - M[1], P[2] - M[2]], offD = [D[0] - M[0], D[1] - M[1], D[2] - M[2]];
    const slap = [...cant]; slap[1] += 0.025;
    const mid = cant.map((v) => v * 0.4);
    return {
      gun: [[0, ...Z6], [0.12, ...cant], [0.58, ...cant], [0.615, ...slap], [0.66, ...cant], [0.76, ...mid], [0.9, ...Z6], [1, ...Z6]],
      mag: [[0, 0, 0, 0, 0], [0.17, 0, 0, 0, 0], [0.21, 0, -0.1, 0, 0.1], [0.3, ...offD, 0.9], [0.34, ...offD, 1.2], [0.42, ...off, 0.5], [0.46, ...off, 0.5],
        [0.56, 0, -0.12, 0.02, 0.15], [0.585, 0, -0.06, 0, 0], [0.61, 0, 0, 0, 0], [0.635, 0, 0.012, 0, 0], [0.65, 0, 0, 0, 0], [1, 0, 0, 0, 0]],
      left: [[0, ...fore], [0.12, ...M, VERT], [0.17, ...M, VERT], [0.21, M[0], M[1] - 0.1, M[2], VERT], [0.3, ...D, VERT], [0.34, D[0], D[1] - 0.03, D[2], VERT],
        [0.42, ...P, VERT], [0.46, P[0], P[1] + 0.03, P[2], VERT], [0.56, M[0], M[1] - 0.12, M[2] + 0.02, VERT], [0.61, ...M, VERT], [0.635, M[0], M[1] + 0.012, M[2], VERT],
        [0.66, M[0], M[1] - 0.03, M[2], VERT], [0.8, ...fore], [1, ...fore]],
      away: [[0, 0], [0.21, 0], [0.3, 1], [0.46, 1], [0.56, 0], [1, 0]],
      bolt: [[0, 0]],
      hidden: [[0.335, 0.425]], // pushed down into the dump pouch; then the fresh one comes out of its own
    };
  }
  buildTracks(empty) {
    const s = this.spec, M = s.magHold, B = s.boltHold, T = s.boltTravel;
    const fore = [...s.L, s.Lg || 0], pouch = [...POUCH, VERT];
    const CANT = { ar: [0.05, 0.02, -0.1, 0.33, 0.36, -0.5], smg: [0.05, 0.02, -0.1, 0.33, 0.36, -0.5], pistol: [0.02, 0.05, -0.06, 0.34, 0.25, -0.32], sniper: [0.04, 0.02, -0.12, 0.28, 0.3, -0.38] };
    if (!empty && CANT[this.id]) { if (this.id === 'ar') this.chGrip = true; return this.tactical(CANT[this.id]); }
    if (this.id === 'ar') {
      const off = [POUCH[0] - M[0], POUCH[1] - M[1], POUCH[2] - M[2], 0.5], CH = 2; // 2: the charging-handle grip
      const seat = [[0.46, M[0], M[1] - 0.12, M[2] + 0.02, VERT], [0.51, ...M, VERT], [0.535, M[0], M[1] + 0.012, M[2], VERT], [0.56, M[0], M[1] - 0.03, M[2], VERT]];
      // thumb the release, the old magazine out (dropped, or stripped and stowed), a fresh one from the pouch,
      // pushed home and slapped to seat it; then over the top to haul the charging handle back and let it go
      const out = empty ? [[0.19, ...M, VERT], [0.21, M[0], M[1] - 0.05, M[2] + 0.02, VERT], [0.3, ...pouch], [0.36, ...pouch]]
        : [[0.19, ...M, VERT], [0.23, M[0], M[1] - 0.1, M[2], VERT], [0.32, ...pouch], [0.38, ...pouch]];
      const charge = empty ? [[0.62, B[0] - 0.05, B[1] + 0.07, B[2] - 0.08, CH], [0.68, B[0] - 0.01, B[1] + 0.02, B[2] - 0.005, CH], [0.705, ...B, CH], [0.74, B[0], B[1], B[2] + T, CH], [0.755, B[0], B[1], B[2] + T, CH], [0.785, B[0] - 0.06, B[1] + 0.06, B[2] + T, CH], [0.9, ...fore]] : [[0.7, ...fore]];
      this.chGrip = true;
      return {
        gun: empty ? [[0, ...Z6], [0.12, 0.04, 0.03, -0.1, 0.3, 0.32, -0.42], [0.5, 0.05, 0.02, -0.1, 0.33, 0.36, -0.5], [0.53, 0.05, 0.045, -0.1, 0.36, 0.36, -0.48], [0.6, 0.03, 0.02, -0.08, 0.16, 0.2, -0.1], [0.7, 0.02, 0.0, -0.04, 0.04, 0.1, 0.25], [0.78, 0.02, 0.0, -0.04, 0.04, 0.1, 0.22], [0.92, ...Z6], [1, ...Z6]]
          : [[0, ...Z6], [0.12, 0.04, 0.03, -0.1, 0.3, 0.32, -0.42], [0.5, 0.05, 0.02, -0.1, 0.33, 0.36, -0.5], [0.53, 0.05, 0.045, -0.1, 0.36, 0.36, -0.48], [0.62, 0.03, 0.01, -0.06, 0.18, 0.18, -0.2], [0.8, ...Z6], [1, ...Z6]],
        mag: empty ? [[0, 0, 0, 0, 0], [0.3, ...off], [0.36, ...off], [0.46, 0, -0.12, 0.02, 0.15], [0.49, 0, -0.06, 0, 0], [0.515, 0, 0, 0, 0], [0.535, 0, 0.012, 0, 0], [0.55, 0, 0, 0, 0], [1, 0, 0, 0, 0]]
          : [[0, 0, 0, 0, 0], [0.19, 0, 0, 0, 0], [0.23, 0, -0.1, 0.0, 0.1], [0.32, ...off], [0.38, ...off], [0.46, 0, -0.12, 0.02, 0.15], [0.49, 0, -0.06, 0, 0], [0.515, 0, 0, 0, 0], [0.535, 0, 0.012, 0, 0], [0.55, 0, 0, 0, 0], [1, 0, 0, 0, 0]],
        left: [[0, ...fore], [0.13, ...M, VERT], ...out, ...seat, ...charge, [1, ...fore]],
        away: empty ? [[0, 0], [0.3, 1], [0.36, 1], [0.46, 0], [1, 0]] : [[0, 0], [0.23, 0], [0.32, 1], [0.38, 1], [0.46, 0], [1, 0]],
        bolt: empty ? [[0, 0], [0.705, 0], [0.74, T], [0.755, T], [0.765, 0], [1, 0]] : [[0, 0]],
        hidden: empty ? [DROP_AT.ar, 0.3] : null, // the spent magazine has fallen; the hand is on its way to a fresh one
      };
    }
    if (this.id === 'smg') {
      const side = this.id === 'smg', grab = 0.2, roll = side ? 0.2 : -0.12;
      const off = [POUCH[0] - M[0], POUCH[1] - M[1], POUCH[2] - M[2], 0.5];
      return {
        gun: [[0, ...Z6], [0.12, 0.04, 0.03, -0.1, 0.3, 0.32, -0.42], [0.5, 0.05, 0.02, -0.1, 0.33, 0.36, -0.5], [0.53, 0.05, 0.045, -0.1, 0.36, 0.36, -0.48], [0.6, 0.04, 0.02, -0.1, 0.28, 0.3, -0.4], [0.7, 0.03, -0.01, -0.06, 0.14, 0.12, roll], [0.84, 0.03, -0.01, -0.06, 0.12, 0.12, roll], [1, ...Z6]],
        mag: [[0, 0, 0, 0, 0], [0.19, 0, 0, 0, 0], [0.23, 0, -0.1, 0.0, 0.1], [0.32, ...off], [0.38, ...off], [0.46, 0, -0.12, 0.02, 0.15], [0.49, 0, -0.06, 0, 0], [0.515, 0, 0, 0, 0], [1, 0, 0, 0, 0]],
        left: [[0, ...fore], [0.13, ...M, VERT], [0.19, ...M, VERT], [0.23, M[0], M[1] - 0.1, M[2], VERT], [0.32, ...pouch], [0.38, ...pouch], [0.46, M[0], M[1] - 0.12, M[2] + 0.02, VERT], [0.515, ...M, VERT], [0.56, M[0], M[1] - 0.03, M[2], VERT], ...(side && empty ? [[0.68, B[0] - 0.01, B[1] + 0.02, B[2], grab], [0.71, ...B, grab], [0.77, B[0], B[1], B[2] + T, grab], [0.8, B[0] - 0.03, B[1] + 0.03, B[2] + T * 0.8, grab]] : []), [empty ? 0.93 : 0.72, ...fore], [1, ...fore]],
        away: [[0, 0], [0.23, 0], [0.32, 1], [0.38, 1], [0.46, 0], [1, 0]],
        bolt: empty ? [[0, 0], [0.71, 0], [0.77, T], [0.785, T], [0.81, 0], [1, 0]] : [[0, 0]],
        hidden: empty ? [DROP_AT.smg, 0.32] : null,
      };
    }
    if (this.spec.pistol) {
      // (only from empty: see tactical) canted in, thumb the release, the old magazine falls, a fresh one from the pouch is pushed up
      // the grip and slapped home; then the hand comes round over the top of the locked slide, hauls it back and lets it fly
      const off = [POUCH[0] - M[0], POUCH[1] - M[1], POUCH[2] - M[2], 0.3], CH = 2, W = T + 0.012; this.chGrip = true; // W: a little past where it is locked
      return {
        gun: [[0, ...Z6], [0.1, 0.02, 0.04, -0.06, 0.32, 0.25, -0.3], [0.49, 0.02, 0.05, -0.06, 0.34, 0.25, -0.32], [0.52, 0.02, 0.065, -0.06, 0.38, 0.25, -0.3], [0.64, 0.02, 0.03, -0.07, 0.1, 0.28, 0.2], [0.73, 0.02, 0.025, -0.055, 0.14, 0.28, 0.2], [0.76, 0.02, 0.03, -0.075, 0.06, 0.26, 0.17], [0.92, ...Z6], [1, ...Z6]],
        mag: [[0, 0, 0, 0, 0], [0.16, 0, 0, 0, 0], [0.2, 0, -0.1, 0.02, 0], [0.29, ...off], [0.34, ...off], [0.44, 0, -0.1, 0.02, 0], [0.5, 0, 0, 0, 0], [1, 0, 0, 0, 0]],
        left: [[0, ...fore], [0.12, M[0] - 0.02, M[1] - 0.04, M[2], VERT], [0.16, M[0] - 0.02, M[1] - 0.04, M[2], VERT], [0.2, M[0], M[1] - 0.1, M[2] + 0.02, VERT], [0.29, ...pouch], [0.34, ...pouch], [0.44, M[0], M[1] - 0.1, M[2] + 0.02, VERT], [0.5, ...M, VERT], [0.53, M[0] - 0.02, M[1] - 0.03, M[2], VERT],
          [0.59, B[0] - 0.13, B[1] - 0.02, B[2] + T, 1.6], [0.625, B[0] - 0.05, B[1] + 0.05, B[2] + T, CH], [0.65, B[0], B[1], B[2] + T, CH], [0.72, B[0], B[1], B[2] + W, CH], [0.735, B[0], B[1], B[2] + W, CH], [0.785, B[0] - 0.05, B[1] + 0.05, B[2] + W + 0.05, CH], [0.93, ...fore], [1, ...fore]],
        away: [[0, 0], [0.2, 0], [0.29, 1], [0.34, 1], [0.44, 0], [1, 0]],
        bolt: [[0, T], [0.65, T], [0.72, W], [0.735, W], [0.75, 0], [1, 0]],
        hidden: [DROP_AT.pistol, 0.3],
      };
    }
    // The launcher comes down off the shoulder, its mouth up in front of him; a fresh round out of his kit, tail first into it, and
    // pushed home with the flat of the hand; then back up on the shoulder
    if (s.tube) {
      const C = this.tp ? [0.24, -0.34, 0.2, 0.72, 0.34, 0] : [0.12, -0.44, 0.4, 0.64, 0.34, 0], O = this.tp ? 0.3 : 0.08, hold = (z) => M[2] + z - 0.2; // (he has it by the nose, where it is thin)
      return {
        gun: [[0, ...Z6], [0.08, 0.05, 0.05, 0.02, 0.1, 0.06, 0], [0.15, O, 0.02, 0.06, 0.3, 0.2, 0], [0.24, ...C], // (out round the shoulder)
          [0.6, ...C], [0.655, C[0], C[1] - 0.03, C[2] + 0.02, C[3], C[4], 0], [0.69, ...C], [0.78, O, 0.02, 0.06, 0.3, 0.2, 0], [0.86, 0.05, 0.05, 0.02, 0.1, 0.06, 0], [0.94, ...Z6], [1, ...Z6]],
        mag: [[0, P2[0], P2[1], P2[2] - M[2], -0.5], [0.36, P2[0], P2[1], P2[2] - M[2], -0.5], [0.47, 0, 0.0, -0.74, 0], [0.52, 0, 0, -0.67, 0], [0.6, 0, 0, -0.27, 0], [0.655, 0, 0, 0, 0], [1, 0, 0, 0, 0]],
        left: [[0, ...fore], [0.12, ...fore], [0.29, P2[0], P2[1], P2[2], 0], [0.36, P2[0], P2[1], P2[2] - 0.2, 0], [0.47, 0, 0, hold(-0.74), 0], [0.52, 0, 0, hold(-0.67), 0], [0.6, 0, 0, hold(-0.27), 0], [0.655, 0, 0, hold(-0.25), 0], [0.69, -0.03, -0.05, hold(-0.36), 0], [0.76, -0.09, -0.17, hold(-0.2), 0.5], [0.86, ...fore], [1, ...fore]],
        away: [[0, 0], [0.12, 0], [0.29, 1], [0.36, 1], [0.47, 0], [1, 0]], bolt: [[0, 0]], hidden: [0, 0.33],
      };
    }
    if (this.id === 'sniper') {
      const off = [POUCH[0] - M[0], POUCH[1] - M[1], POUCH[2] - M[2], 0.4];
      return {
        gun: [[0, ...Z6], [0.08, 0.03, -0.03, -0.06, 0.12, 0.1, 0.12], [0.18, 0.04, -0.02, -0.08, 0.16, 0.16, 0.1], [0.3, 0.04, 0.02, -0.12, 0.28, 0.3, -0.36], [0.57, 0.04, 0.02, -0.12, 0.28, 0.3, -0.4], [0.6, 0.04, 0.04, -0.12, 0.3, 0.3, -0.38], [0.7, 0.03, -0.02, -0.06, 0.12, 0.1, 0.1], [0.86, 0.02, -0.02, -0.06, 0.1, 0.08, 0.1], [1, ...Z6]],
        mag: [[0, 0, 0, 0, 0], [0.28, 0, 0, 0, 0], [0.32, 0, -0.1, 0, 0.1], [0.4, ...off], [0.46, ...off], [0.54, 0, -0.1, 0, 0.1], [0.59, 0, 0, 0, 0], [1, 0, 0, 0, 0]],
        left: [[0, ...fore], [0.18, ...fore], [0.26, ...M, VERT], [0.28, ...M, VERT], [0.32, M[0], M[1] - 0.1, M[2], VERT], [0.4, ...pouch], [0.46, ...pouch], [0.54, M[0], M[1] - 0.1, M[2], VERT], [0.59, ...M, VERT], [0.63, ...M, VERT], [0.76, ...fore], [1, ...fore]],
        away: [[0, 0], [0.32, 0], [0.4, 1], [0.46, 1], [0.54, 0], [1, 0]],
        bolt: empty ? [[0, 0], [0.75, 0], [0.81, T], [0.825, T], [0.85, 0], [1, 0]] : [[0, 0]],
        hidden: empty ? [DROP_AT.sniper, 0.4] : null,
      };
    }
  }

  setSuppressed(on) { if (this.spec.integral) return; this.can.visible = on; this.muzzle.position.z = this.spec.muzzle[2] - (on ? 0.17 : 0); }

  // Is his hand (0 left, 1 right) where it belongs on the gun, not on its magazine or its bolt?
  home(i) { const a = i ? this.right : this.left, b = i ? this.spec.R : this.spec.L; return !this.spec.tube && Math.hypot(a.position.x - b[0], a.position.y - b[1], a.position.z - b[2]) < 0.004; }

  // reload: 0..1 or -1; shot: seconds since firing
  // empty: the magazine ran dry (so it is dropped, and the gun cocked afterwards)
  pose(reload, shot, empty = true) {
    const s = this.spec, T = s.boltTravel, v = this.v, gun = this.gunV, L = s.L;
    let bolt = 0; this.shotAge = shot;
    gun.fill(0);
    if (reload >= 0 && (this.lastReload < 0 || reload < this.lastReload)) this.empty = empty; // decided as a reload starts
    const E = this.empty;
    this.tr = this.tracks[E ? 1 : 0];
    // the spent magazine leaves the gun: whoever holds it lets it fall
    if (E && reload >= 0 && DROP_AT[this.id] !== undefined && this.lastReload < DROP_AT[this.id] && reload >= DROP_AT[this.id]) this.dropped = true;
    this.lastReload = reload;
    // how far into cocking over the top of the receiver (first person holds the gun lower and canted for it)
    this.charging = E && this.id === 'ar' && reload >= 0 ? ramp(0.58, 0.68, reload) * (1 - ramp(0.78, 0.9, reload)) : 0;
    this.racking = E && s.pistol && reload >= 0 ? ramp(0.5, 0.6, reload) * (1 - ramp(0.78, 0.92, reload)) : 0; // (his arm then comes in from the side: viewmodel.js)
    const hand = (x, y, z, g) => { this.left.position.set(x, y, z); if (g <= 1) this.left.quaternion.copy(FORE_GRIP).slerp(s.tube ? POST_GRIP : MAG_GRIP, g < 0 ? 0 : g); else this.left.quaternion.copy(MAG_GRIP).slerp(s.pistol ? SLIDE_GRIP : CH_GRIP, Math.min(1, g - 1)); };
    hand(L[0], L[1], L[2], s.Lg || 0);
    // the magnifier: in line behind the holo or swung away to the side, snapping over on its hinge
    if (this.flipper) {
      const ms = this.magState || {}, f = ms.flip, ang = (on) => (on ? 0 : s.flipOff);
      const k = f ? ramp(0, 1, f.t) : 0, e = k * k * (3 - 2 * k);
      this.flipper.rotation.z = f ? ang(!f.to) + (ang(f.to) - ang(!f.to)) * e : ang(!!ms.on);
    }
    this.reloading = reload >= 0 && reload < 0.94;
    this.right.position.set(...s.R); this.right.quaternion.copy(s.tube ? TUBE_GRIP : PISTOL_GRIP);
    // firing a launcher: the forefinger comes up, the hand slides back over the button, and down it goes (press: how far over, how far in)
    if (s.tube) { const q = this.magState && this.magState.press, m = q ? q[0] : 0; this.lift = 0.0345 * ramp(0, 0.45, m) - 0.0092 * (q ? q[1] : 0); const o = ramp(0.25, 1, m); this.right.position.z += (PUSH - 0.0229 - s.R[2]) * o; this.right.quaternion.multiply(_over.setFromAxisAngle(_z, -OVER * o)); }
    const far = [this.pouch.x - POUCH[0], this.pouch.y - POUCH[1], this.pouch.z - POUCH[2]];
    this.mag.position.copy(this.magPos); this.mag.rotation.x = 0;
    this.mag.visible = (!this.whole || reload >= 0) && !(s.tube && reload < 0 && this.magState && this.magState.spent); if (this.whole) this.main.geometry = reload >= 0 ? this.bare : this.whole; // (a guard's gun with its magazine in is one piece, to draw)

    if (reload >= 0) {
      at(this.tr.gun, reload, gun);
      const go = at(this.tr.away, reload, v)[0];
      at(this.tr.mag, reload, v);
      this.mag.position.set(this.magPos.x + v[0] + far[0] * go, this.magPos.y + v[1] + far[1] * go, this.magPos.z + v[2] + far[2] * go); this.mag.rotation.x = v[3];
      const hid = this.tr.hidden;
      if (hid) for (const h of Array.isArray(hid[0]) ? hid : [hid]) if (reload >= h[0] && reload < h[1]) this.mag.visible = false;
      at(this.tr.left, reload, v); hand(v[0] + far[0] * go, v[1] + far[1] * go, v[2] + far[2] * go, v[3]);
      bolt = at(this.tr.bolt, reload, v)[0];
      // the right hand leaves the grip to haul the operating rod back, and lets it fly
      if (this.id === 'sniper' && E) this.boltHand(ramp(0.66, 0.74, reload) * (1 - ramp(0.83, 0.92, reload)), bolt);
    } else if (this.id === 'sniper' && shot < 0.09) bolt = Math.sin((shot / 0.09) * Math.PI) * T;
    else if (this.id === 'smg' && shot < 0.07) bolt = Math.sin((shot / 0.07) * Math.PI) * 0.03;
    else if (this.spec.pistol && shot < 0.06) bolt = Math.sin((shot / 0.06) * Math.PI) * T;

    this.bolt.position.set(this.boltPos.x, this.boltPos.y, this.boltPos.z + bolt); if (s.tube && this.magState && this.magState.press) this.bolt.position.y -= 0.003 * this.magState.press[1];
    // turn about the pistol grip, which is where the gun is held
    const k = this.tp ? s.tube ? 0.8 : 0.25 : 1, t = this.tp && !s.tube ? 0.55 : 1, p = this.pivot, r = this.tmp;
    p.rotation.set(gun[3] * t, gun[4] * t, gun[5] * t);
    r.set(...s.R).applyEuler(p.rotation);
    p.position.set(s.R[0] - r.x + gun[0] * k, s.R[1] - r.y + gun[1] * k, s.R[2] - r.z + gun[2] * k);
  }

  // The spent magazine, if one was just let go: where it is in the world and what it looks like. Once.
  takeDrop() {
    if (!this.dropped) return null;
    this.dropped = false;
    // where it was in the gun, a moment ago
    this.mag.position.copy(this.magPos); this.mag.rotation.x = 0; this.mag.updateMatrixWorld(true);
    const out = { geo: this.mag.geometry, mat: this.mag.material, pos: this.mag.getWorldPosition(new THREE.Vector3()), quat: this.mag.getWorldQuaternion(new THREE.Quaternion()), scale: this.mag.getWorldScale(new THREE.Vector3()).x };
    return out;
  }

  boltHand(k, bolt) {
    const s = this.spec;
    this.tmp.set(s.boltHold[0], s.boltHold[1], s.boltHold[2] + bolt);
    this.right.position.lerp(this.tmp, k);
    this.right.quaternion.slerp(MAG_GRIP, k * 0.4);
  }
}
