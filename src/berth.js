// What lies under Saltreach Harbour: the divers' tunnel from the boat shed's dock (out under the quay, down a shaft,
// and out), and the steel hall it leads to, walls and a roof standing on the bare bottom: two submarines hang in it in mid
// water. Its sea doors stay shut until the command centre is gone, the tunnel's own until the logs are taken as well. Two charges on the weak points of each, bow and engine room, thirty seconds to get clear, and it breaks up and settles.
//
// It is dark down there, so the lamps are the light: what each surface gets of them is worked out once, vertex by vertex, and
// costs nothing to draw. Nothing of this is drawn at all unless the player is under water near it.
import * as THREE from 'three';
import { SHINE } from './look.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as P from './props.js';
import { fin, skin } from './portparts.js';
import { bakeGeometry, painted } from './merge.js';
import { noiseMap, weathered } from './surface.js';
import { AT, BED, BOATS, DECK, DOCK, KEEL, HALL, TUNNEL, inBerth, inTunnel } from './harbour.js';
import { clamp, lerp, mulberry32, smoothstep } from './util.js';
import { buzz } from './haptics.js';

export const FUSE = 30; // seconds from the last charge on a hull to its going off
const PLANT = 4.2, REACH = 2.6, BLAST = 25;
const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const _a = V(0, 0, 0), _b = V(0, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const LAMP = { cold: [0.62, 0.95, 0.9], warm: [1.0, 0.72, 0.38], red: [1.0, 0.16, 0.08], amber: [1.0, 0.55, 0.12] };

// ---- the one material ---- (deep: the lamps' light on it, and how much of the light from above gets there; 2 and up is a
// submarine's skin, all of the light and its wear drawn on: 2 her hull, 3 the missile deck, 4 her sail)
const deepU = { uFlash: { value: new THREE.Vector4(0, 0, 0, 0) }, uLamps: { value: 1 } };
// Plain black rubber, a long time in the water: broad uneven patches, the marks of what has run down her sides, nothing that
// repeats and no lines but the missile hatches' own. (Tiles and welds drawn on her looked like a drawing program's grid.)
const HULL = new THREE.MeshLambertMaterial({ color: '#2d3336' }); // (no scan on it: a scan's scratches come round again every metre and a half)
const SKIN = `if (vDeep.a > 1.5) { float w = smoothstep(0.5, 0.85, abs(normalize(vOn).y)); vec2 hs = vDl.zy, ht = vDl.zx + 0.37;
      diffuseColor.rgb /= max(1.0 + (grit - 0.5) * mix(1.0, 0.7, made), 0.3); gloss = 0.14;
      vec3 h1 = mix(texture2D(uNoise, hs * 0.041).rgb, texture2D(uNoise, ht * 0.041).rgb, w), h2 = mix(texture2D(uNoise, hs.yx * 0.173 + 0.21).rgb, texture2D(uNoise, ht.yx * 0.173 + 0.21).rgb, w), h3 = mix(texture2D(uNoise, hs * 1.13).rgb, texture2D(uNoise, ht * 1.13).rgb, w);
      float run = smoothstep(0.5, 0.85, texture2D(uNoise, vec2(vDl.z * 0.31, vDl.y * 0.021)).r) * (1.0 - w), k = 1.0 + (h1.r - 0.5) * 0.55 + (h2.g - 0.5) * 0.32 + (h3.b - 0.5) * 0.2 - 0.16 * run;
      if (vDeep.a > 2.5 && vDeep.a < 3.5 && vDl.z > 0.3 && vDl.z < 14.1) { float ha = atan(vDl.y, vDl.x) * 0.159155, px = length(vec3(fwidth(vDl.x), fwidth(vDl.y), fwidth(vDl.z))); vec2 c = vec2(abs(ha - 0.25) * 6.2832 * length(vDl.xy) - 1.2, mod(vDl.z - 0.3, 2.3) - 1.15); float d = abs(length(c) - 0.86); k *= 1.0 - 0.4 * (1.0 - smoothstep(0.014, 0.014 + max(px * 1.3, 0.012), d)); }
      diffuseColor.rgb *= k; }`;
const deepMat = weathered(new THREE.MeshLambertMaterial({ vertexColors: true }));
{ const was = deepMat.onBeforeCompile;
  deepMat.onBeforeCompile = (sh, r) => {
    was(sh, r); Object.assign(sh.uniforms, deepU);
    sh.vertexShader = 'attribute vec4 deep; varying vec4 vDeep; varying vec3 vDw, vDl;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 dq = vec4(transformed, 1.0); vDl = transformed;
        #ifdef USE_INSTANCING
        dq = instanceMatrix * dq;
        #endif
        vDw = (modelMatrix * dq).xyz; vDeep = deep; }`);
    sh.fragmentShader = 'uniform vec4 uFlash; uniform float uLamps; varying vec4 vDeep; varying vec3 vDw, vDl;\n' + sh.fragmentShader.replace('#include <lights_lambert_fragment>', SKIN + '\n#include <lights_lambert_fragment>').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float da = min(vDeep.a, 1.0); reflectedLight.directDiffuse *= da; reflectedLight.indirectDiffuse *= da; }
      { vec3 fd = uFlash.xyz - vDw;
#ifdef LIGHT_AMP
 diffuseColor.rgb *= LIGHT_AMP;
#endif
 reflectedLight.indirectDiffuse += diffuseColor.rgb * (vDeep.rgb * uLamps + vec3(1.0, 0.62, 0.3) * uFlash.w / (1.0 + dot(fd, fd) * 0.02)); }`);
  };
  deepMat.customProgramCacheKey = () => 'deep'; }

// ---- lights seen as lights: soft points, and everything a blast throws up ----
const fxU = { uTime: { value: 0 }, uFar: { value: 40 }, uPx: { value: 900 }, uOn: { value: [1, 1, 1, 1, 1, 1, 1, 1] } };
const add = { transparent: true, depthWrite: false, fog: false, ...SHINE };
const haloMat = new THREE.ShaderMaterial({ ...add, uniforms: fxU,
  vertexShader: `attribute vec3 tint, how, lo, hi; uniform float uTime, uFar, uPx; uniform float uOn[8]; varying vec3 vC;
    void main() { vec4 v = viewMatrix * vec4(position, 1.0); float d = length(v.xyz), k = uOn[int(how.y + 0.5)];
      if (how.z > 2.5) k *= step(0.5, fract(uTime * 0.9 + how.z)); else if (how.z > 1.5) k *= 0.45 + 0.55 * sin(uTime * 4.0 + position.x); else if (how.z > 0.5) k *= 0.55 + 0.45 * step(0.13, fract(sin(floor(uTime * 11.0) + position.z) * 437.5)) * step(0.2, fract(uTime * 0.37 + position.x));
      vC = tint * k * (1.0 - smoothstep(uFar * 0.2, uFar * 1.5, d)) * smoothstep(0.25, 1.2, d); gl_Position = projectionMatrix * v; vec3 to = cameraPosition - position, s = step(0.0, to) * 2.0 - 1.0, w = (mix(lo, hi, s * 0.5 + 0.5) - position) / (to + s * 1e-4); vec4 near = projectionMatrix * vec4(v.xyz * (1.0 - min(min(0.6, 2.0 / max(d, 0.4)), max(0.0, min(w.x, min(w.y, w.z))))), 1.0); gl_Position.z = near.z / near.w * gl_Position.w; /* (its depth a little nearer than it is, or the wall behind cuts it off along a straight line; but never past the walls of the room it hangs in, lo to hi, or it shines through them) */ gl_PointSize = k < 0.01 ? 0.0 : clamp(uPx * how.x / max(d, 0.4), 1.0, 260.0); }`,
  fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, g = max(1.0 - r, 0.0); gl_FragColor = vec4(vC * (g * g * 0.55 + smoothstep(0.82, 1.0, g) * 1.2), 1.0);\n#include <finish_light>\n}' });
const HAZE = { value: new THREE.Color() };
const burstMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...fxU, uHaze: HAZE },
  vertexShader: `attribute vec3 go; attribute vec4 how; uniform float uTime, uFar, uPx; varying float vK, vA, vT;
    void main() { float t = uTime - how.x, u = t / how.y; vK = how.w; vT = u; vec3 p = position + go * (1.0 - exp(-2.4 * t)) / 2.4;
      if (how.w < 0.5) { p.y += t * (0.8 + fract(how.x * 91.7) * 0.9); p.x += sin(t * 5.0 + how.x * 60.0) * 0.12; } else if (how.w > 1.5) p.y += t * 0.12; else p.y -= t * t * 0.35;
      vec4 v = viewMatrix * vec4(p, 1.0); float d = length(v.xyz), s = how.w > 1.5 ? how.z * (0.35 + 1.4 * sqrt(clamp(u, 0.0, 1.0))) : how.z;
      vA = (t < 0.0 || u > 1.0) ? 0.0 : smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.45, 1.0, u)) * (1.0 - smoothstep(uFar * 0.3, uFar * 1.1, d)) * smoothstep(0.3, 1.5, d);
      gl_Position = projectionMatrix * v; gl_PointSize = vA <= 0.0 ? 0.0 : clamp(uPx * s / max(d, 0.4), 1.0, how.w > 1.5 ? 230.0 : 40.0); }`,
  fragmentShader: `uniform vec3 uHaze; varying float vK, vA, vT; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q); if (vK > 1.5) { float g = max(1.0 - r, 0.0); vec3 c = mix(uHaze * 1.5 + vec3(0.03, 0.028, 0.02), vec3(1.0, 0.45, 0.12), max(0.0, 1.0 - vT * 9.0)); float a = g * vA * 0.42; gl_FragColor = vec4(c * a, a); }
      else if (vK > 0.5) { float g = max(1.0 - r, 0.0); gl_FragColor = vec4(vec3(1.0, 0.55, 0.2) * g * vA * 2.0, 0.0); }
      else { float rim = smoothstep(0.4, 0.9, r) * (1.0 - smoothstep(0.9, 1.0, r)), hi = 1.0 - smoothstep(0.0, 0.4, length(q + vec2(0.35, 0.4))); float a = (0.1 + rim * 0.6 + hi * 0.6) * vA * step(r, 1.0); gl_FragColor = vec4((uHaze * 2.0 + 0.22 + hi * 0.4) * a, a * 0.5); }
#include <finish_light>
}` });
// What a blast does under water. There is no fireball: a flash, then a lumpy ball of gas in a skin of foam, thrown wide in a
// sixth of a second, crushed back by the water, swelling once more, and torn apart into a boiling cloud that climbs.
const premul = { transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const FOAM = `uniform vec3 uHaze; vec3 foam(float lit, float fl, float hot) { float l = dot(uHaze, vec3(0.3, 0.45, 0.25)); return mix(uHaze * 1.3, vec3(0.8, 0.98, 1.02) * (l * 5.5 + 0.015), lit) + vec3(1.0, 0.72, 0.42) * fl * (0.25 + 0.75 * lit) + vec3(1.0, 0.42, 0.1) * hot; }`;
const puffMat = new THREE.ShaderMaterial({ ...premul, uniforms: { ...fxU, uHaze: HAZE, uNoise: { value: noiseMap }, uFlash: deepU.uFlash },
  vertexShader: `attribute vec4 at, go, how; uniform float uTime, uFar; uniform vec4 uFlash; varying vec2 vQ, vUp; varying vec4 vS; varying vec3 vL;
    void main() { float t = uTime - at.w, u = t / go.w; if (t < 0.0 || u > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } float silt = step(0.5, how.z);
      vec3 p = at.xyz + go.xyz * (1.0 - exp(-2.0 * t)) / 2.0; p.y += t * mix(1.25 * (0.6 + 0.7 * fract(how.y * 7.0)), 0.08, silt); p.xz += sin(t * 0.7 + how.y * 40.0 + vec2(0.0, 2.0)) * 0.1 * t;
      float s = how.x * (0.3 + 0.7 * (1.0 - exp(-3.5 * t)) + 0.75 * u), a = how.y * 6.283 + t * 0.3 * (fract(how.y * 13.0) - 0.5), c = cos(a), z = sin(a); vec4 v = viewMatrix * vec4(p, 1.0); v.xy += mat2(c, z, -z, c) * position.xy * s;
      float d = length(v.xyz); vec3 f = uFlash.xyz - p; vQ = position.xy; vUp = vec2(z, c); vS = vec4(how.y, u, silt, smoothstep(0.0, 0.07, t) * smoothstep(0.8, 3.0, d)); vL = vec3(smoothstep(1.0, uFar, d), uFlash.w * 0.16 / (1.0 + dot(f, f) * 0.03), how.w * exp(-t * 6.5)); gl_Position = projectionMatrix * v; }`,
  fragmentShader: FOAM + `uniform sampler2D uNoise; varying vec2 vQ, vUp; varying vec4 vS; varying vec3 vL;
    void main() { float r = length(vQ); if (r > 1.0) discard; vec2 o = vec2(vS.x * 5.3, vS.x * 9.1), q = vQ * (1.0 - 0.12 * vS.y); float a = texture2D(uNoise, q * 0.16 + o).r, b = texture2D(uNoise, q * 0.42 - o + vS.y * 0.03).r, up = texture2D(uNoise, (q + vUp * 0.22) * 0.16 + o).r;
      float d = (1.0 - r) * 1.25 + (a - 0.5) * 1.7 + (b - 0.5) * 0.9, k = smoothstep(vS.y * 0.95 + 0.06, vS.y * 0.95 + 0.62, d) * smoothstep(1.0, 0.6, r) * vS.w * mix(0.82, 0.55, vS.z) * (1.0 - smoothstep(0.7, 1.0, vS.y)); if (k < 0.004) discard;
      float lit = clamp(0.42 + dot(vQ, vUp) * 0.3 + (a - up) * 2.4 + (b - 0.5) * 0.7, 0.0, 1.0); vec3 c = foam(lit, vL.y, vL.z * smoothstep(0.2, 0.9, d)); c = mix(c, uHaze * 0.9 * (0.6 + lit) + vec3(0.02, 0.016, 0.01) + c * 0.12, vS.z); gl_FragColor = vec4(mix(c, uHaze, vL.x), 1.0);
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * k, k); }` });
const ballMat = () => new THREE.ShaderMaterial({ ...premul, uniforms: { ...fxU, uHaze: HAZE, uNoise: { value: noiseMap }, uFlash: deepU.uFlash, uT: { value: 0 }, uSeed: { value: 0 } },
  vertexShader: `uniform float uT, uSeed, uFar; varying vec3 vP, vN, vV; varying float vH; float g(vec3 p, vec3 k, float a, float h, inout vec3 d) { float x = dot(p, k) + h; d += k * a * cos(x); return a * sin(x); }
    void main() { vec3 n = normalize(position), d = vec3(0.0); float s = uSeed, e = uT * 1.6, w = smoothstep(0.02, 0.5, uT);
      float f = g(n, vec3(3.1, 1.7, -2.3), 0.1, s + e, d) + g(n, vec3(-2.2, 3.9, 2.9), 0.09, s * 2.0 - e, d) + g(n, vec3(5.7, -4.1, 3.3), 0.06, s * 3.0 + e, d) + g(n, vec3(-6.1, -5.2, 7.4), 0.045, s * 5.0 - e * 1.4, d) + g(n, vec3(11.0, 8.3, -9.1), 0.025, s * 7.0 + e * 2.0, d);
      float k = 0.55 + 0.75 * w; vec3 p = n * (1.0 + f * k); vN = normalize(normalMatrix * (n - (d - n * dot(d, n)) * k)); vP = n; vec4 v = modelViewMatrix * vec4(p, 1.0); vV = -v.xyz; vH = smoothstep(1.0, uFar, length(v.xyz)); gl_Position = projectionMatrix * v; }`,
  fragmentShader: FOAM + `uniform sampler2D uNoise; uniform vec4 uFlash; uniform float uT, uSeed; varying vec3 vP, vN, vV; varying float vH;
    float tri(vec3 p, vec3 w, float s) { return texture2D(uNoise, p.yz * s + uSeed).r * w.x + texture2D(uNoise, p.xz * s - uSeed).r * w.y + texture2D(uNoise, p.xy * s + uSeed * 2.0).r * w.z; }
    void main() { vec3 w = abs(vP); w *= w; w /= w.x + w.y + w.z; float a = tri(vP, w, 0.24 + uT * 0.02), b = tri(vP.zxy, w.zxy, 0.8), face = abs(dot(normalize(vN), normalize(vV)));
      float fm = a * 0.65 + b * 0.35, er = smoothstep(0.35, 1.75, uT), k = smoothstep(er * 0.95 - 0.22, er * 0.95 + 0.16, fm) * smoothstep(0.0, 0.55, face) * 0.94; if (k < 0.004) discard;
      vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; float lit = clamp(0.4 + 0.34 * dot(normalize(vN), up) + (fm - 0.5) * 1.5, 0.0, 1.0), hot = exp(-uT * 7.0) * 3.2 * smoothstep(0.62, 0.3, fm) + exp(-uT * 16.0) * 3.0;
      gl_FragColor = vec4(mix(foam(lit, uFlash.w * 0.05, hot), uHaze, vH * 0.9), 1.0);
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * k, k); }` });
const flashMat = () => new THREE.ShaderMaterial({ ...add, depthTest: false, uniforms: { ...fxU, k: { value: 0 }, uS: { value: 1 } }, vertexShader: 'uniform float uS, uFar; varying vec2 vQ; varying float vD; void main() { vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vD = exp(-length(v.xyz) / uFar); v.xy += position.xy * uS; vQ = position.xy; gl_Position = projectionMatrix * v; }',
  fragmentShader: 'uniform float k; varying vec2 vQ; varying float vD; void main() { float r = length(vQ), g = max(1.0 - r, 0.0); gl_FragColor = vec4((vec3(1.0, 0.86, 0.62) * pow(g, 7.0) * 5.0 + vec3(0.55, 0.62, 0.55) * g * g * 0.5) * k * vD, 1.0);\n#include <finish_light>\n}' });

// ---- building it ----
class Kit {
  constructor() { this.list = []; this.lamps = []; this.halos = []; }
  add(geo, color, zone, open = 1, glow = 0) { const g = painted(geo, typeof color === 'string' ? P.paint(color) : color); return this.raw(g, zone, open, glow); }
  raw(g, zone, open = 1, glow = 0) { g.userData = { zone, open, glow }; this.list.push(g); return g; }
  box(c, x0, x1, y0, y1, z0, z1, zone, open = 1, glow = 0) { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return this.add(g, c, zone, open, glow); }
  bar(c, x, y, z, w, h, d, zone, open = 1, glow = 0, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return this.add(g, c, zone, open, glow); }
  tube(c, r, a, b, zone, open = 1, seg = 8) { const d = V(...b).sub(V(...a)), g = new THREE.CylinderGeometry(r, r, d.length(), seg); g.applyQuaternion(_q.setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return this.add(g, c, zone, open); }
  hose(c, r, pts, zone, open = 1) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), pts.length * 6, r, 6), c, zone, open); }
  // zones: what it shines on; dir: a floodlight, facing that way
  lamp(x, y, z, tint, power, zones, o = {}) {
    this.lamps.push({ x, y, z, tint, power, zones, r: o.r || 15, dir: o.dir && V(...o.dir).normalize() }); this.halos.push([x, y, z, tint.map((v) => v * (o.halo ?? 0.8)), o.size || 1.1, o.group || 0, o.beat || 0]);

  }
  // all of it as one geometry, lit; at: where its own zero is in the port
  bake(at = [0, 0, 0]) {
    const out = [];
    for (const g of this.list) {
      const { zone, open, glow } = g.userData, p = g.attributes.position.array, n = g.attributes.normal.array, N = p.length / 3, D = new Float32Array(N * 4), L = this.lamps.filter((l) => l.zones.includes(zone));
      for (let i = 0; i < N; i++) {
        const x = p[i * 3] + at[0], y = p[i * 3 + 1] + at[1], z = p[i * 3 + 2] + at[2]; let r = glow, gg = glow, b = glow; if (zone === 'hull' || zone === 'out') { const up = 0.55 + 0.45 * n[i * 3 + 1]; r += 0.3 * up; gg += 0.55 * up; b += 0.68 * up; } else if (zone === 'hall') { r += 0.1; gg += 0.17; b += 0.2; } // (the little light there is down there, night and day)
       
        if (Array.isArray(glow)) [r, gg, b] = glow; else for (const l of L) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2) + 1e-4;
          let e = Math.max(0, ((dx * n[i * 3] + dy * n[i * 3 + 1] + dz * n[i * 3 + 2]) / d + 0.22) / 1.22) * l.power / (1 + d2 * 0.09) * (1 - d2 / (l.r * l.r)) ** 2; if (l.dir) e *= smoothstep(0.62, 0.93, -(dx * l.dir.x + dy * l.dir.y + dz * l.dir.z) / d);
          r += l.tint[0] * e; gg += l.tint[1] * e; b += l.tint[2] * e;
        }
        D[i * 4] = r; D[i * 4 + 1] = gg; D[i * 4 + 2] = b; D[i * 4 + 3] = open;
      }
      g.setAttribute('deep', new THREE.BufferAttribute(D, 4)); g.userData = {}; out.push(g);
    }
    const g = mergeGeometries(out); g.computeBoundingSphere(); this.list = []; return g;
  }
}
const drawn = (geo, at) => { const m = new THREE.Mesh(geo, deepMat); if (at) m.position.set(AT.x + at[0], at[1], AT.z + at[2]); else m.position.set(AT.x, 0, AT.z); m.castShadow = m.receiveShadow = false; return m; };

export class Berth {
  constructor(W, poi) {
    this.W = W; this.poi = poi; this.root = new THREE.Group(); this.root.visible = false; W.scene.add(this.root); W.berth = this; this.rnd = mulberry32(90210); this.t = 0;
    this.K = new Kit(); this.dead = 0;
    this.solid = (x0, x1, y0, y1, z0, z1, kind = 'static') => W.physics.add({ type: 'box', kind, keep: true, minX: AT.x + x0, maxX: AT.x + x1, minY: y0, maxY: y1, minZ: AT.z + z0, maxZ: AT.z + z1 });
    this.lights(); this.tunnel(); this.floor(); this.hall(); this.scene = drawn(this.K.bake()); this.root.add(this.scene);
    this.subs = BOATS.map((b, i) => this.submarine(b, i)); this.limpets(); this.glows(); this.bursts();
    this.door = V(AT.x + 36, -7, AT.z + DOCK); // the tunnel's mouth
    const own = this; this.task = { kind: 'subs', label: 'Destroy both submarines', pos: V(AT.x + 26, DECK, AT.z + DOCK), reach: 0, done: false, note: '', wreck(quiet) { if (quiet) for (const s of own.subs) own.sink(s, true); }, restore() { own.restore(); } };
  }

  lights() { // (before anything is built, as what is built is lit by them)
    const K = this.K, T = ['tun'], two = ['tun', 'out'];
    for (const [x, s, b] of [[39, 1, 0], [48, -1, 0], [58, 1, 0]]) this.bulkhead(x, -5.7, DOCK + s * 2.85, 'z', -s, LAMP.cold, b);
    for (const [x, y, z] of [[66.8, -8.5, 44.6], [75.2, -15, 35.4], [66.8, -22, 35.4]]) this.bulkhead(x, y, z, 'z', z > 40 ? -1 : 1, LAMP.cold, 0);
    for (const [x, s] of [[79, 1], [88, -1]]) this.bulkhead(x, -29.4, DOCK + s * 2.85, 'z', -s, LAMP.cold, 0);
  }
  bulkhead(x, y, z, axis, into, tint, beat) { // a caged lamp on a wall
    const K = this.K, L = axis === 'z' ? [0.9, 0.2, 0.12] : [0.12, 0.2, 0.9], o = axis === 'z' ? [0, into * 0.3] : [into * 0.3, 0];
    K.bar('#4a5250', x, y, z, L[0] + 0.2, 0.34, L[2] + 0.02, 'tun', 0.05); K.bar('#ffffff', x + (axis === 'x' ? into * 0.08 : 0), y, z + (axis === 'z' ? into * 0.08 : 0), ...L, 'tun', 0, tint.map((v) => v * 1.7)); K.lamp(x + o[0], y, z + o[1], tint, 1.55, ['tun'], { r: 13, beat, size: 1.1, halo: 0.55 });
  }

  // A wall with openings in it, `axis` the way it faces along, `at` where; u, v: along it and up (or, for floors, x and z).
  pane(axis, at, face, u0, u1, v0, v1, holes, color, zone, open, step = 1.1, body = true) {
    const cut = (a, b, k) => { const s = new Set([a, b]); for (const h of holes) for (const q of [h[k], h[k + 1]]) if (q > a && q < b) s.add(q); const l = [...s].sort((x, y) => x - y), out = []; for (let i = 0; i < l.length - 1; i++) { const n = Math.max(1, Math.round((l[i + 1] - l[i]) / step)); for (let j = 0; j < n; j++) out.push(l[i] + (l[i + 1] - l[i]) * j / n); } out.push(b); return out; };
    const U = cut(u0, u1, 0), Q = cut(v0, v1, 2), pos = [], nor = [], tint = [], idx = [], w = U.length, off = at + face * 0.03, put = (u, v) => (axis === 'x' ? [off, v, u] : axis === 'z' ? [u, v, off] : [u, off, v]), N = axis === 'x' ? [face, 0, 0] : axis === 'z' ? [0, 0, face] : [0, face, 0];
    for (const v of Q) for (const u of U) { pos.push(...put(u, v)); nor.push(...N); const n = this.rnd(), low = axis === 'y' ? 0.35 : 1 - (v - v0) / (v1 - v0), k = 0.62 + n * 0.38 - low * 0.16; tint.push(k * (1 - low * 0.12), k * (1 + 0.04 * low), k * (1 - low * 0.08)); } // slime at its foot, stains everywhere
    for (let j = 0; j < Q.length - 1; j++) for (let i = 0; i < w - 1; i++) { const mu = (U[i] + U[i + 1]) / 2, mv = (Q[j] + Q[j + 1]) / 2; if (holes.some((h) => mu > h[0] && mu < h[1] && mv > h[2] && mv < h[3])) continue; const a = j * w + i, b = a + 1, c = a + w, d = c + 1, turn = (axis === 'z') === (face > 0); if (turn) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3)); g.setIndex(idx); this.K.add(g, color, zone, open); if (!body) return;
    // behind it, the concrete itself: a metre thick, in as many pieces as the openings leave
    let left = [[u0 - 1, u1 + 1, v0 - (axis === 'y' ? 1 : 0), v1 + (axis === 'y' ? 1 : 0)]]; for (const h of holes) left = left.flatMap(([a, b, c, d]) => [[a, Math.min(b, h[0]), c, d], [Math.max(a, h[1]), b, c, d], [Math.max(a, h[0]), Math.min(b, h[1]), c, Math.min(d, h[2])], [Math.max(a, h[0]), Math.min(b, h[1]), Math.max(c, h[3]), d]]).filter(([a, b, c, d]) => b - a > 0.02 && d - c > 0.02);
    const lo = face > 0 ? at - 1 : at + 0.01, hi = face > 0 ? at - 0.01 : at + 1;
    for (const [a, b, c, d] of left) { const B = axis === 'x' ? [lo, hi, c, d, a, b] : axis === 'z' ? [a, b, c, d, lo, hi] : [a, b, lo, hi, c, d]; this.solid(...B); if (B[1] > 60) this.K.box('#6d6f68', Math.max(B[0], 60), ...B.slice(1), 'back', 1); }
  }
  tunnel() {
    const K = this.K, { one: A, shaft: S, two: C } = TUNNEL, c = '#8b8e84', dark = '#74776e', k = 0.05, no = [];
    this.pane('z', A[4], 1, 35, A[1], A[2], A[3], no, c, 'tun', k); this.pane('z', A[5], -1, 35, A[1], A[2], A[3], no, c, 'tun', k); this.pane('y', A[2], 1, 35, A[1], A[4], A[5], no, dark, 'tun', k); this.pane('y', A[3], -1, 35, A[1], A[4], A[5], no, dark, 'tun', k);
    this.pane('x', S[0], 1, S[4], S[5], S[2], S[3], [[A[4], A[5], A[2], A[3]]], c, 'tun', k); this.pane('x', S[1], -1, S[4], S[5], S[2], S[3], [[C[4], C[5], C[2], C[3]]], c, 'tun', k); this.pane('z', S[5], -1, S[0], S[1], S[2], S[3], no, c, 'tun', k); this.pane('z', S[4], 1, S[0], S[1], S[2], S[3], no, c, 'tun', k); this.pane('y', S[2], 1, S[0], S[1], S[4], S[5], no, dark, 'tun', k); this.pane('y', S[3], -1, S[0], S[1], S[4], S[5], no, dark, 'tun', k);
    this.pane('z', C[4], 1, C[0], C[1], C[2], C[3], no, c, 'tun', k); this.pane('z', C[5], -1, C[0], C[1], C[2], C[3], no, c, 'tun', k); this.pane('y', C[2], 1, C[0], C[1], C[4], C[5], no, dark, 'tun', k); this.pane('y', C[3], -1, C[0], C[1], C[4], C[5], no, dark, 'tun', k);
    // steel ribs, pipes along the walls, cables under the roof
    const rib = (axis, at, u0, u1, y0, y1) => { const t = 0.16, s = 0.3, q = (a, b, c2, d) => (axis === 'x' ? K.box('#5b4a3c', at - s / 2, at + s / 2, c2, d, a, b, 'tun', k) : K.box('#5b4a3c', a, b, c2, d, at - s / 2, at + s / 2, 'tun', k)); q(u0, u0 + t, y0, y1); q(u1 - t, u1, y0, y1); q(u0 + t, u1 - t, y1 - t, y1); q(u0 + t, u1 - t, y0, y0 + 0.05); }; // (end to end, never one through another: two faces in one plane flicker)
    for (let x = 43; x < 65; x += 4.6) rib('x', x, 37, 43, -9, -4.8); for (let x = 78.6; x < 93; x += 4.6) rib('x', x, 37, 43, -33, -28.6);
    for (const [y, r, col, X0, X1] of [[-7.6, 0.17, '#7a4a30', 38, 66], [-7.15, 0.11, '#5d6b66', 38, 66], [-31.7, 0.19, '#7a4a30', 76, 94], [-31.2, 0.12, '#5d6b66', 76, 94]]) { K.tube(col, r, [X0, y, 42.7], [X1, y, 42.7], 'tun', k); for (let x = X0 + 3; x < X1; x += 6) K.bar('#3f4644', x, y, 42.75, 0.12, r * 2.8, r * 2.6, 'tun', k); }
    for (const o of [0, 0.12, 0.24]) { K.hose('#1c1f1e', 0.04, [[37.5, -5.05, 37.6 + o], [47, -5.12, 37.6 + o], [56, -5.05, 37.6 + o], [65.8, -5.2, 37.6 + o]], 'tun', k); K.hose('#1c1f1e', 0.04, [[76.2, -28.85, 37.6 + o], [82, -28.95, 37.6 + o], [88, -28.85, 37.6 + o], [93.6, -28.9, 37.6 + o]], 'tun', k); }
    // the way out: a plain concrete lip, and the legs all of it stands on
    for (const [a, b, e, f] of [[-34.05, -27.4, 35.6, 37], [-34.05, -27.4, 43, 44.4], [-28.6, -27.4, 37, 43], [-34.05, -33, 37, 43]]) K.box('#6d6f68', 93.6, 95.2, a, b, e, f, 'out'); for (const [a, b] of [[35.6, 37], [43, 44.4]]) this.solid(93.6, 95.2, -34, -27.4, a, b);
    for (const [x, y] of [[80, -34], [91, -34]]) for (const s of [-2.6, 2.6]) K.box('#6d6f68', x - 0.5, x + 0.5, BED - 1, y, DOCK + s - 0.5, DOCK + s + 0.5, 'back');
    // the grille over its mouth, down until there is a way to open it
    const Q = new Kit(); Q.lamps = K.lamps; for (let i = 0; i <= 12; i++) Q.tube('#6b5a42', 0.06, [38, -9, 37.15 + i * 0.475], [38, -4.8, 37.15 + i * 0.475], 'tun', 0.25, 6); for (const y of [-8.8, -7.6, -6.3, -5.0]) Q.box('#5a4a38', 37.92, 38.08, y - 0.09, y + 0.09, 37.05, 42.95, 'tun', 0.25); Q.box('#c79a2c', 37.88, 38.12, -7.2, -6.7, 39.4, 40.6, 'tun', 0.25);
    this.gate = drawn(Q.bake()); this.root.add(this.gate); this.gateC = this.solid(37.8, 38.2, -9.2, -4.6, 37, 43); this.gateK = 0;
  }

  // ---- the hall ----
  hall() {
    const K = this.K, { x0, x1, z0, z1, roof, foot, wall: T, sea: [cz, hw, top] } = HALL, L = foot + 6, C = TUNNEL.two, plate = '#66727a', dark = '#4a555c', rib = '#58534b', hole = [C[4], C[5], C[2], C[3]], gap = [cz - hw, cz + hw, foot - 5, top];
    // long pieces are cut up, so that the lamps' light falls off along them
    const seg = (k, c, a, b, d, e, f, g, zone, open = 0) => { const n = (v) => Math.max(1, Math.round(v / 5)), q = new THREE.BoxGeometry(b - a, e - d, g - f, n(b - a), n(e - d), n(g - f)); q.translate((a + b) / 2, (d + e) / 2, (f + g) / 2); k.add(q, c, zone, open); };
    this.hallLamps();
    // its plates, inside and out
    for (const [ax, at, f, u0, u1, h] of [['x', x0, 1, z0, z1, [hole]], ['x', x1, -1, z0, z1, [gap]], ['z', z0, 1, x0, x1, []], ['z', z1, -1, x0, x1, []]]) { const o = ax === 'x' ? T : T; this.pane(ax, at, f, u0, u1, L, roof, h, plate, 'hall', 0, 4, false); this.pane(ax, at - f * o, -f, u0 - T - 0.03, u1 + T + 0.03, L, roof + T + 0.03, h, dark, 'out', 1, 6, false); } // (a plate stands 3 cm out from its wall: they are made that much longer, to meet)
    this.pane('y', roof, -1, x0, x1, z0, z1, [], dark, 'hall', 0, 5, false); this.pane('y', roof + T, 1, x0 - T - 0.03, x1 + T + 0.03, z0 - T - 0.03, z1 + T + 0.03, [], dark, 'out', 1, 8, false);
    { const a = x0 - T, b = x1 + T, c = z0 - T, d = z1 + T, t = roof + T, o = 0.14, w = 0.7; // and heavy angle iron, solid, over every outside edge
      for (const [p, q] of [[c - o, c + w], [d - w, d + o]]) seg(K, rib, a - o, b + o, t - w, t + o, p, q, 'out', 1); for (const [p, q] of [[a - o, a + w], [b - w, b + o]]) { seg(K, rib, p, q, t - w, t + o, c + w, d - w, 'out', 1); for (const [e, f] of [[c - o, c + w], [d - w, d + o]]) seg(K, rib, p, q, L, t - w, e, f, 'out', 1); } }
    // the frames: a post every eight metres, a girder over the roof from each to the one across, rails along the walls between them
    const sea = (z) => Math.abs(z - cz) < hw + 1.4, tun = (z) => z > 33 && z < 47;
    for (let z = z0 + 5; z < z1; z += 8) { seg(K, rib, x0, x1, roof - 0.9, roof, z - 0.22, z + 0.22, 'hall'); seg(K, rib, x0, x1, roof - 1, roof - 0.9, z - 0.45, z + 0.45, 'hall'); if (!tun(z)) seg(K, rib, x0, x0 + 0.55, L, roof, z - 0.25, z + 0.25, 'hall'); if (!sea(z)) seg(K, rib, x1 - 0.55, x1, L, roof, z - 0.25, z + 0.25, 'hall'); }
    for (let x = x0 + 5.5; x < x1; x += 8) for (const [a, b] of [[z0, z0 + 0.55], [z1 - 0.55, z1]]) seg(K, rib, x - 0.25, x + 0.25, L, roof, a, b, 'hall');
    for (let x = x0 + 13; x < x1; x += 26) seg(K, rib, x - 0.3, x + 0.3, roof - 1.5, roof - 1, z0, z1, 'hall');
    for (const y of [-56, -47, -38, -29.2]) { const b = (a, c, d, e) => seg(K, rib, a, c, y - 0.18, y + 0.18, d, e, 'hall'); b(x0, x1, z0, z0 + 0.35); b(x0, x1, z1 - 0.35, z1); b(x0, x0 + 0.35, z0, 33.5); b(x0, x0 + 0.35, 46.5, z1); b(x1 - 0.35, x1, z0, cz - hw); b(x1 - 0.35, x1, cz + hw, z1); }
    for (let x = x0 + 5; x < x1; x += 15) { for (const [a, b] of [[z0 - T - 0.6, z0 - T], [z1 + T, z1 + T + 0.6]]) seg(K, rib, x - 0.35, x + 0.35, L, roof + T + 0.4, a, b, 'out', 1); seg(K, rib, x - 0.35, x + 0.35, roof + T, roof + T + 0.4, z0 - T, z1 + T, 'out', 1); }
    // what it is to run into (its posts too, near enough); the way in and the sea doors' opening left clear
    const S = (...a) => this.solid(...a), F = foot - 4, w = 0.35; S(x0 - T, x1 + T, roof - 0.6, roof + T, z0 - T, z1 + T); S(x0 - T, x1 + T, F, roof, z0 - T, z0 + w); S(x0 - T, x1 + T, F, roof, z1 - w, z1 + T);
    S(x0 - T, x0 + w, F, roof, z0, C[4]); S(x0 - T, x0 + w, F, roof, C[5], z1); S(x0 - T, x0 + w, F, C[2], C[4], C[5]); S(x0 - T, x0 + w, C[3], roof, C[4], C[5]); S(x1 - w, x1 + T, F, roof, z0, cz - hw); S(x1 - w, x1 + T, F, roof, cz + hw, z1); S(x1 - w, x1 + T, top, roof, cz - hw, cz + hw);
    // the thickness of the wall seen in the two openings, and the steel round them, striped where it matters
    for (const s of [-1, 1]) { const z = cz + s * (hw + 0.5); seg(K, rib, x1 - 0.7, x1 + T + 0.1, L, top + 1, z - 0.5, z + 0.5, 'hall', 0.2); const a = DOCK + s * 3.43; K.box(rib, x0 - T - 0.1, x0 + 0.42, C[2] - 0.3, C[3] + 0.8, Math.min(a, a - s * 0.48), Math.max(a, a - s * 0.48), 'hall', 0); } // (the tunnel's frame: 5 cm proud of its concrete all round, and 3 cm of the shut door's edges)
    seg(K, rib, x1 - 0.7, x1 + T + 0.1, top, top + 1, cz - hw - 1, cz + hw + 1, 'hall', 0.2); K.box(rib, x0 - T - 0.1, x0 + 0.42, C[3] - 0.05, C[3] + 0.4, 37.05, 42.95, 'hall', 0); K.box(rib, x0 - T - 0.1, x0 + 0.42, C[2] - 0.4, C[2] + 0.05, 37.05, 42.95, 'hall', 0);
    seg(K, '#1f2526', x1 + T, x1 + T + 0.25, top + 0.04, top + 0.26, cz - hw - 0.04, cz + hw + 0.04, 'out', 0.3); for (const s of [-1, 1]) seg(K, '#1f2526', x1 + T, x1 + T + 0.25, L, top + 0.26, Math.min(cz + s * (hw + 0.04), cz + s * (hw + 0.42)), Math.max(cz + s * (hw + 0.04), cz + s * (hw + 0.42)), 'out', 0.3); // the seals the shut leaves press on (set back 4 cm in the frame)
    for (let i = 0; i < 20; i++) for (const x of [x1 - 0.78, x1 + T + 0.12]) K.box(i % 2 ? '#1a1c1c' : '#c79a2c', x, x + 0.06, top + 0.3, top + 0.95, cz - hw + i * 2, cz - hw + i * 2 + 2, x < x1 ? 'hall' : 'out', 0.2);
    seg(K, '#3a4246', x1 + T, x1 + T + 1.9, top + 0.33, top + 0.8, cz - hw * 2 - 2, cz + hw * 2 + 2, 'out', 1); seg(K, '#3a4246', x0 + 0.3, x0 + 1.1, C[3] + 0.8, C[3] + 1.2, 32.6, 47.4, 'hall'); // the rails they run on
    // the doors: two leaves each, that part to either side
    const door = (x, t, mid, half, lo, hi, step, o) => {
      const leaves = [-1, 1].map((s) => { const Q = new Kit(); Q.lamps = K.lamps; const a = Math.min(mid, mid + s * (half + 0.4)), b = Math.max(mid, mid + s * (half + 0.4)), n = Math.round((b - a) / step), big = o.big;
        for (const [p, q, z, k] of [[x, x + t / 2, 'hall', 0], [x + t / 2, x + t, big ? 'out' : 'hall', big ? 1 : 0]]) seg(Q, '#6f6a5c', p, q, lo, hi, a, b, z, k);
        for (const [p, z, k] of [[x - 0.16, 'hall', 0], [x + t, big ? 'out' : 'hall', big ? 1 : 0]]) { const r = big ? 0.3 : 0.1; for (let i = 0; i <= n; i++) { const c = clamp(a + (b - a) * i / n, a + r, b - r); seg(Q, '#57534a', p, p + 0.16, lo, hi, c - r, c + r, z, k); } for (let y = hi - step * 0.5; y > lo; y -= step * 1.4) seg(Q, '#57534a', p, p + 0.12, y - r, y + r, a, b, z, k);
          const e = big ? 1.1 : 0.32, h = big ? 1.6 : 0.42; let i = 0; for (let y = Math.max(lo + 0.02, big ? -64 : lo); y < hi - 0.03; y += h, i++) Q.box(i % 2 ? '#1a1c1c' : '#c79a2c', p - 0.03, p + 0.19, y, Math.min(hi - 0.02, y + h), s < 0 ? mid - e : mid + 0.03, s < 0 ? mid - 0.03 : mid + e, z, k); }
        const m = drawn(Q.bake()); this.root.add(m); return { m, s }; });
      const shut = this.solid(x - 0.1, x + t + 0.1, lo, hi, mid - half - 0.4, mid + half + 0.4), wide = [-1, 1].map((s) => this.solid(x - 0.1, x + t + 0.1, lo, hi, Math.min(mid + s * half, mid + s * (half * 2 + 0.4)), Math.max(mid + s * half, mid + s * (half * 2 + 0.4)))); for (const c of wide) this.W.physics.remove(c);
      return { leaves, shut, wide, half, k: 0, at: V(AT.x + x + t / 2, (Math.max(lo, BED) + hi) / 2, AT.z + mid), ...o };
    };
    const T2 = this.poi.base.tasks, done = (kind) => { const q = T2.find((t) => t.kind === kind); return !q || q.done; };
    this.doors = [door(x1 + T + 0.2, 1.3, cz, hw, foot, top + 0.25, 5, { big: true, secs: 9, open: () => done('comms'), lamp: 4, name: 'The sea doors are shut' }), door(x0 + 0.35, 0.45, DOCK, 3, C[2] - 0.2, C[3] + 0.3, 1.5, { secs: 3.5, open: () => this.ready, lamp: 6, name: 'The tunnel door is shut' })];
  }
  hallLamps() { // floodlights high on the walls and in rows under the roof; over the doors red while they are shut, green once open
    const K = this.K, { x0, x1, z0, z1, roof, wall: T, sea: [cz, hw, top] } = HALL, on = ['hall', 'hull'], put = (x, y, z, dx, dz) => { K.box('#2b3033', x - 0.5, x + 0.5, y - 0.3, y + 0.35, z - 0.5, z + 0.5, 'far', 0); K.box('#ffffff', x - 0.4 + dx * 0.15, x + 0.4 + dx * 0.15, y - 0.42, y - 0.28, z - 0.4 + dz * 0.15, z + 0.4 + dz * 0.15, 'far', 0, [1.7, 1.5, 1.15]); K.lamp(x + dx * 2.2, y - 0.6, z + dz * 2.2, LAMP.warm, 4.2, on, { r: 34, size: 1.8, halo: 0.6 }); };
    for (let x = x0 + 17.5; x < x1 - 6; x += 24) { put(x, -31, z0 + 1, 0, 1); put(x, -31, z1 - 1, 0, -1); } for (const z of [-60, -36, -12, 14, 62]) put(x0 + 1, -31, z, 1, 0); for (const z of [-64, -40, 44, 66]) put(x1 - 1, -31, z, -1, 0);
    for (const x of [122, 154, 190, 226]) for (const z of [-54, -20, 14, 48]) put(x, roof - 1.7, z, 0, 0);
    for (const [g, c] of [[4, LAMP.red], [5, [0.2, 1, 0.45]]]) for (const z of [-0.6, 0.6]) for (const x of [x1 - 1.2, x1 + T + 2.6]) K.halos.push([x, top + 1.2, cz + z * 14 + (g - 4.5) * 1.6, c, 2.2, g, 0]);
    for (const [g, c] of [[6, LAMP.red], [7, [0.2, 1, 0.45]]]) K.halos.push([x0 + 0.9, -27.2, DOCK + (g - 6.5) * 1.2, c, 1.1, g, 0], [x0 - T - 0.6, -28.9, DOCK + (g - 6.5) * 1.2, c, 0.8, g, 0]);
  }
  slide(dt, g) { // the hall's doors, as the work ashore gets done
    for (const d of this.doors) { const open = this.task.done || d.open() ? 1 : 0; fxU.uOn.value[d.lamp] = open ? 0 : 1; fxU.uOn.value[d.lamp + 1] = open; if (d.k === open) continue;
      if ((d.k === 0 || d.k === 1) && this.near) g.audio.lock('strain', d.at, 1.6); d.k = this.near ? clamp(d.k + (open ? dt : -dt) / d.secs, 0, 1) : open; if (d.k === open && this.near) g.audio.lock('bite', d.at, 1.6);
      for (const l of d.leaves) l.m.position.z = AT.z + l.s * d.half * smoothstep(0, 1, d.k);
      const set = (c, on) => { if (on && !c.alive) g.physics.add(c); else if (!on && c.alive) g.physics.remove(c); }; set(d.shut, d.k < 0.6); for (const c of d.wide) set(c, d.k > 0.95); }
  }

  // what has been lost on the bottom round them, over the years
  floor() {
    const K = this.K, r = this.rnd;
    const lay = (g, x, y2, z, rx, ry, rz) => { const b = bakeGeometry(g); b.applyMatrix4(_m.compose(V(x, y2, z), _q.setFromEuler(_e.set(rx, ry, rz)), V(1, 1, 1))); K.raw(b, 'out'); }, at = (x, z) => this.W.heightAt(AT.x + x, AT.z + z);
    for (const [x, z, c, ry, rz] of [[146, -48, '#7b4436', 0.5, 0.22], [149.4, -44, '#5d6470', 1.9, -0.12], [198, -58, '#4d5d46', 0.3, 0.16], [234, 56, '#9b2f26', 1.1, -0.28], [139, 26, '#5d6470', 2.4, 0.1]]) lay(P.container(c), x, at(x, z) - 0.7, z, 0.08, ry, rz);
    lay(P.truck('#5c6246', '#474c38', '#5d5d45'), 143, at(143, -27) - 0.45, -27, 0.1, 2.2, 0.35);
    // a small ship lying on the bottom since long before: a keel, her ribs and what plating is left
    { const X = 288, Z = 58, Y = at(X, Z) - 0.9, a = 0.5, C = Math.cos(a), S = Math.sin(a), w = (u, v) => [X + v * C + u * S, Z - v * S + u * C]; // u along her, v across
      for (let i = 0; i < 15; i++) { const u = -14 + i * 2, t = 1 - (Math.abs(u) / 15.5) ** 2.4, R = 3.6 * t + 0.5, g = new THREE.TorusGeometry(R, 0.13, 5, 12, PI * (0.72 + r() * 0.28)); g.rotateZ(PI + r() * 0.06); g.scale(1, 1.05, 1); g.rotateY(a); const [x, z] = w(u, 0); g.translate(x, Y + R * 1.02, z); K.add(g, '#5a4436', 'out'); if (r() < 0.55 && i < 14) { const p2 = new THREE.CylinderGeometry(R + 0.06, R + 0.06, 2, 7, 1, true, r() < 0.5 ? 0.3 : -1.6, 1.2); p2.rotateX(PI / 2); p2.rotateY(a); p2.translate(x, Y + R * 1.02, z); const q = p2.clone(), I = q.index.array; for (let j = 0; j < I.length; j += 3) { const t2 = I[j]; I[j] = I[j + 1]; I[j + 1] = t2; } const n = q.attributes.normal.array; for (let j = 0; j < n.length; j++) n[j] *= -1; K.add(p2, '#6b4a38', 'out'); K.add(q, '#4d392e', 'out'); } }
      const [x0, z0] = w(-15, 0), [x1, z1] = w(15, 0); K.tube('#4d392e', 0.28, [x0, Y + 0.3, z0], [x1, Y + 0.3, z1], 'out'); const [bx, bz] = w(3, 0.4); K.box('#5d5148', bx - 1.4, bx + 1.4, Y + 0.6, Y + 2.8, bz - 1.4, bz + 1.4, 'out'); K.tube('#5a4436', 0.14, [bx, Y + 2, bz], [bx + 4, Y + 8.4, bz + 1], 'out'); }
    for (const [x, z, ry] of [[136, -20, 0.3], [138, -18.8, 0.42], [196.4, 30, 0], [196.4, 31, 0.03], [184, -46, 1.2]]) { const g = new THREE.Group(); P.cyl(g, '#4e5a52', 0.27, 0.27, 5, 0, 0, 0, PI / 2, 0, 0, 14); P.cyl(g, '#1d1e1f', 0.27, 0.1, 0.4, 0, 0, 2.7, PI / 2, 0, 0, 14); P.box(g, '#5b452d', 0.9, 0.2, 0.2, 0, -0.35, 1.4); P.box(g, '#5b452d', 0.9, 0.2, 0.2, 0, -0.35, -1.4); lay(g, x, at(x, z) + 0.42, z, 0, ry, 0); }
  }

  // A ball at p kept outside the submarines' round hulls, just as they are drawn; the boxes in the collision world cannot follow them.
  clearHulls(p, r) {
    const R = KEEL.r, H = KEEL.half, y = p.y - KEEL.y; if (Math.abs(y) > R + r + 0.5) return;
    for (const s of this.subs) {
      if (s.dead) continue; const x = p.x - AT.x - s.b.x, z = p.z - AT.z - s.b.z, q = Math.hypot(x, y) || 1e-4; if (q > R + r + 0.5 || z < -H - r || z > H + 0.8 + r) continue;
      let nq = 1, nz = 0, out; // which way is out (from the axis, and along it), and how far out it is
      if (z < -H + 9) { const u = (-H + 9 - z) / 9, f = Math.sqrt(u ** 2.2 + (q / R) ** 2) || 1e-3, a = q / (R * R) / f, b = -1.1 * u ** 1.2 / 9 / f, l = Math.hypot(a, b) || 1e-4; nq = a / l; nz = b / l; out = (f - 1) / l; } // the bow
      else if (z > H - 20) { const u = Math.min(1, (z - H + 20) / 20), l = Math.hypot(1, R * 0.92 * 1.75 * u ** 0.75 / 20); nq = 1 / l; nz = R * 0.92 * 1.75 * u ** 0.75 / 20 / l; out = (q - R * (1 - 0.92 * u ** 1.75)) / l; } // the taper to the screw
      else out = q - R;
      if (z > -10.5 && z < 23 && y / q > 0.66) out -= 0.34 * (1 - smoothstep(14.5, 23, z)); // (the missile deck stands proud of her)
      const k = r + 0.05 - out; if (k <= 0) continue; p.x += x / q * nq * k; p.y += y / q * nq * k; p.z += nz * k;
    }
  }

  // ---- the submarines ----
  submarine(b, n) {
    const R = KEEL.r, H = KEEL.half, cuts = [-H, -12.5, 13, H], r = mulberry32(77 + n), at = [b.x, KEEL.y, b.z], K = this.K, sub = { n, b, parts: [], charges: 0, at: 0, dead: false, t: 0, next: 0, points: [], solids: [] };
    const rad = (z) => (z < -H + 9 ? R * Math.sqrt(Math.max(0, 1 - ((-H + 9 - z) / 9) ** 2.2)) : z > H - 20 ? R * (1 - 0.92 * ((z - H + 20) / 20) ** 1.75) : R), SEG = 44;
    const rag = [0, 1].map(() => Array.from({ length: SEG + 1 }, () => (r() - 0.5) * 1.5)); for (const q of rag) q[SEG] = q[0]; // how the plating will tear
    const top = HULL, DK = '#0f1213', lift = (z) => 0.34 * (1 - smoothstep(14.5, 23, z)), EDGE = 0.72, from = (th) => -10.5 + 5.5 * clamp((Math.abs(th - PI / 2)) / (PI / 2 - EDGE), 0, 1); // (the missile deck: how far it stands up, the angle of its edge, where it begins)
    for (let s = 0; s < 3; s++) {
      const a = cuts[s], e = cuts[s + 1], L = Math.round((e - a) / (s === 1 ? 1.3 : 0.9)), pos = [], nor = [], tint = [], idx = [], w = SEG + 1;
      for (let j = 0; j <= L; j++) for (let i = 0; i <= SEG; i++) {
        const u = s === 0 ? (j / L) ** 1.7 : j / L, th = i / SEG * PI * 2, z0 = a + (e - a) * u + (j === 0 && s > 0 ? rag[s - 1][i] : 0) + (j === L && s < 2 ? rag[s][i] : 0), rr = rad(z0), y = Math.sin(th) * rr; pos.push(Math.cos(th) * rr, y, z0); { const zl = Math.max(-H, z0 - 0.02), zh = Math.min(H, z0 + 0.02), dr = (rad(zh) - rad(zl)) / (zh - zl), q = Math.hypot(1, dr); nor.push(Math.cos(th) / q, Math.sin(th) / q, -dr / q); } // (from her true shape: worked out from the triangles, a line shows where one piece ends and the next begins)
       
        const q = Math.sin(th), g2 = 0.98 + r() * 0.02 + 0.03 * Math.sin(z0 * 2.3 + Math.sin(z0 * 0.9) * 3), c = q < -0.35 ? [0.8, 0.8, 0.84] : q > 0.1 ? [1.07, 1.02, 0.96] : [0.96, 0.97, 1]; tint.push(...c.map((v) => v * g2)); }
      for (let j = 0; j < L; j++) for (let i = 0; i < SEG; i++) { const p = j * w + i, q = p + 1, c = p + w, d = c + 1; idx.push(p, q, c, q, d, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3)); K.add(g, top, 'hull', 2);
      // what shows once she is torn open: her decks, frames and a fire inside
      for (const [z, face] of [[a, -1], [e, 1]]) { if (Math.abs(z) > H - 1) continue; const zi = z - face * 1.3, ins = (geo, c, gl) => K.add(geo, c, 'in', 0.25, gl); { const q = new THREE.CircleGeometry(R * 0.97, 24); if (face < 0) q.rotateY(PI); q.translate(0, 0, zi); ins(q, '#4a3226', [0.24, 0.1, 0.035]); }
        const ring = new THREE.CylinderGeometry(R * 0.96, R * 0.96, 2, 24, 1, true); ring.rotateX(PI / 2); { const I = ring.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } } ring.translate(0, 0, zi + face * 0.75); ins(ring, '#5a4436', [0.16, 0.06, 0.02]);
        for (const y of [-1.7, 0.7]) { const q = new THREE.BoxGeometry(Math.sqrt(R * R - y * y) * 1.86, 0.16, 1.2); q.translate(0, y, zi + face * 0.55); ins(q, '#6a5648', [0.3, 0.1, 0.03]); } for (let i = 0; i < 7; i++) { const q = new THREE.BoxGeometry(0.14 + r() * 0.5, 0.5 + r() * 1.4, 0.8 + r() * 0.5); q.translate((r() - 0.5) * 5, (r() - 0.5) * 4.6, zi + face * 0.4); ins(q, ['#3a3f42', '#5d6b66', '#7a4a30'][i % 3], [0.14, 0.05, 0.015]); } }
      // the missile deck, a long low hump behind her sail with an edge down either side
      const c0 = Math.max(a, -10.5), c1 = Math.min(e, 23); if (c1 > c0) {
        const Z = (th, v) => lerp(Math.max(c0, from(th)), c1, v), P2 = (th, z, d) => { const q = rad(z) + d; return [Math.cos(th) * q, Math.sin(th) * q, z]; }, n = Math.round((c1 - c0) / 1.2);
        K.add(skin((u, v) => { const th = lerp(EDGE, PI - EDGE, u), z = Z(th, v); return P2(th, z, lift(z)); }, 20, n), top, 'hull', 3);
        for (const th of [EDGE, PI - EDGE]) { const side = V(Math.cos(th) > 0 ? 1 : -1, -1, 0); K.add(skin((u, v) => { const z = Z(th, v); return P2(th, z, u ? -0.06 : lift(z)); }, 1, n, (p) => p.clone().sub(side)), DK, 'hull'); }
        if (s === 1) K.add(skin((u, v) => { const th = lerp(EDGE, PI - EDGE, u), z = from(th); return P2(th, z, v ? -0.06 : lift(z)); }, 20, 1, (p) => p.clone().add(V(0, 0, 1))), DK, 'hull'); }
      if (s === 0) { // the bow: the sonar's window, the two flood openings under it, and what stands on the foredeck
        const face = (x, y) => -H + 9 - 9 * Math.max(0, 1 - (x * x + y * y) / (R * R)) ** (1 / 2.2), plate = (cx, cy, w, h, pw, out, c) => K.add(skin((u, v) => { const t = u * PI * 2, C = Math.cos(t), S2 = Math.sin(t), x = cx + Math.sign(C) * Math.abs(C) ** pw * w * v, y = cy + Math.sign(S2) * Math.abs(S2) ** pw * h * v; return [x, y, face(x, y) - out - 0.03]; }, 32, 6, () => V(0, 0, -H + 9)), c, 'hull');
        plate(0, -0.45, 1.12, 0.4, 0.3, 0.02, '#525a5d'); plate(0, -0.45, 1.0, 0.29, 0.3, 0.035, '#4d4a3a'); for (let i = 0; i < 4; i++) plate(0, -0.63 + i * 0.12, 0.98, 0.014, 0.3, 0.05, DK); for (const x of [-1.16, 1.16]) { plate(x, -1.72, 1.0, 0.52, 0.62, 0.02, '#525a5d'); plate(x, -1.72, 0.89, 0.42, 0.62, 0.035, '#07090a'); plate(x, -1.72, 0.03, 0.42, 0.6, 0.05, '#2b3032'); }
        for (const x of [-1, 1]) K.add(fin([x * (R - 0.45), 1.35, -28.2], [x, 0, 0], [0, 1, 0], 2.1, 2.5, 1.7, 0.11, 0.45), DK, 'hull', 4);
        const y = rad(-23.5), dome = new THREE.SphereGeometry(0.62, 18, 7, 0, PI * 2, 0, PI / 2); dome.scale(1, 0.55, 1.15); dome.translate(0, y + 0.1, -23.5); K.add(dome, '#23282a', 'hull'); K.tube('#2e3437', 0.92, [0, y - 0.12, -23.5], [0, y + 0.1, -23.5], 'hull', 1, 22); K.tube(DK, 0.09, [0, y + 0.3, -23.5], [0, y + 0.78, -23.5], 'hull'); K.tube(DK, 0.15, [0, y + 0.62, -23.5], [0, y + 0.76, -23.5], 'hull', 1, 10);
        const eye = new THREE.TorusGeometry(0.17, 0.035, 6, 14); eye.translate(0, rad(-32) + 0.14, -32); K.add(eye, DK, 'hull'); }
      const plug = (z, q, d = 0) => { const y = rad(z) + d; K.tube('#2e3437', q, [0, y - 0.1, z], [0, y + 0.05, z], 'hull', 1, 20); K.tube(DK, q * 0.86, [0, y, z], [0, y + 0.065, z], 'hull', 1, 20); K.tube(top, q * 0.8, [0, y, z], [0, y + 0.08, z], 'hull', 1, 20); }, cleat = (x, z, d = 0) => { const y = Math.sqrt(rad(z) ** 2 - x * x) + d; for (const o of [-0.16, 0.16]) K.bar(DK, x, y + 0.05, z + o, 0.07, 0.2, 0.07, 'hull'); K.tube(DK, 0.04, [x, y + 0.15, z - 0.3], [x, y + 0.15, z + 0.3], 'hull'); };
      if (s === 0) { plug(-18, 0.48); for (const x of [-0.9, 0.9]) for (const z of [-20.5, -15]) cleat(x, z); } if (s === 1) for (const x of [-0.9, 0.9]) cleat(x, -11.6); if (s === 2) { plug(18.5, 0.45, lift(18.5) - 0.02); for (const x of [-0.7, 0.7]) cleat(x, 24.5); K.tube(DK, 0.04, [0, rad(27) - 0.1, 27], [0, rad(27) + 0.6, 27], 'hull'); }
      if (s === 1) { // her sail: round in front, slab-sided, cut off square behind; her planes on it, the bridge and the masts on top
        const y0 = R - 0.35, y1 = R + 5.05, half = [], put = (w, z) => half.push([w, z]); for (let i = 0; i <= 9; i++) { const t = i / 9 * PI / 2; put(1.18 * Math.sin(t), -7.2 - 2.9 * Math.cos(t)); } put(1.18, -5.2); put(1.1, -3.4); put(0.86, -2.0); put(0.72, -1.55); put(0, -1.55);
        const ring = [...half.slice(0, -1), ...half.slice(1, -1).reverse().map(([w, z]) => [-w, z]), half[0]], n = ring.length - 1, G = (i, v) => { const [w, z] = ring[i], y = lerp(y0, y1, v), k = (1.07 - 0.17 * v) * (v < 0.12 ? 1 + 0.9 * (1 - v / 0.12) ** 2 * 0.35 : 1); return [w * k, y, -5 + (z + 5) * (1.02 - 0.05 * v)]; };
        K.add(skin((u, v) => G(Math.round(u * n), v < 0.99 ? v * v * 0.94 : 0.985), n, 7, (p) => V(0, p.y, clamp(p.z, -7.4, -3))), top, 'hull', 4); K.add(skin((u, v) => { const [x, y, z] = G(Math.round(u * n), 0.985), k = [1, 0.93, 0.5, 0.02][Math.round(v * 3)]; return [x * k, y + (v ? 0.09 : 0), -5.6 + (z + 5.6) * k]; }, n, 3, (p) => V(p.x * 0.5, 0, p.z)), '#2e3437', 'hull');
        for (const x of [-1, 1]) K.add(fin([x * 0.85, R + 2.55, -8.3], [x, 0, 0], [0, 1, 0], 3.5, 2.7, 1.5, 0.12, 0.7), '#2b3033', 'hull', 4); K.add(fin([0, y1 - 0.18, -1.9], [1, 0, 0], [0, 1, 0], 0.8, 0.9, 0.6, 0.12, 0.1), DK, 'hull'); K.add(fin([0, y1 - 0.18, -1.9], [-1, 0, 0], [0, 1, 0], 0.8, 0.9, 0.6, 0.12, 0.1), DK, 'hull');
        for (const x of [-1, 1]) { K.box(DK, x > 0 ? 0.99 : -1.035, x > 0 ? 1.035 : -0.99, R + 1.0, R + 2.0, -4.62, -4.58, 'hull'); K.box(DK, x > 0 ? 0.92 : -0.97, x > 0 ? 0.97 : -0.92, R + 3.2, R + 4.1, -4.9, -4.86, 'hull'); }
        const Y = y1 + 0.02; K.box(DK, -0.55, 0.55, Y, Y + 0.05, -9.0, -7.7, 'hull'); const rp = [[-0.6, -7.6], [-0.66, -8.6], [-0.3, -9.2], [0.3, -9.2], [0.66, -8.6], [0.6, -7.6]]; rp.forEach(([x, z], i) => { K.tube(DK, 0.022, [x, Y, z], [x, Y + 0.95, z], 'hull', 1, 5); if (i) for (const h of [0.5, 0.95]) K.tube(DK, 0.018, [rp[i - 1][0], Y + h, rp[i - 1][1]], [x, Y + h, z], 'hull', 1, 5); }); K.tube(DK, 0.09, [0.2, Y, -8.5], [0.2, Y + 0.9, -8.5], 'hull'); K.bar(DK, 0.2, Y + 0.98, -8.5, 0.3, 0.22, 0.26, 'hull'); K.tube(DK, 0.06, [-0.25, Y, -8.2], [-0.25, Y + 0.6, -8.2], 'hull');
        for (const [x, z, h, q] of [[0, -7.0, 1.5, 0.1], [-0.12, -6.3, 3.0, 0.055], [0.16, -5.8, 2.7, 0.045], [0.05, -4.9, 2.6, 0.085]]) { K.tube('#2b3033', q * 1.9, [x, Y - 0.05, z], [x, Y + h * 0.3, z], 'hull', 1, 10); K.tube(DK, q, [x, Y, z], [x, Y + h, z], 'hull', 1, 8); } { const b = new THREE.SphereGeometry(0.4, 16, 12); b.scale(1, 1, 0.8); b.translate(0, Y + 1.75, -7.0); K.add(b, DK, 'hull'); } { const b = new THREE.CapsuleGeometry(0.17, 0.32, 4, 12); b.translate(0.05, Y + 2.8, -4.9); K.add(b, DK, 'hull'); } K.tube(DK, 0.09, [-0.12, Y + 2.5, -6.3], [-0.12, Y + 3.0, -6.3], 'hull'); K.tube(DK, 0.012, [0.16, Y + 2.6, -5.8], [0.16, Y + 3.9, -5.8], 'hull', 1, 5); }
      if (s === 2) { // the cross of her tail, and the screw: seven blades, swept back like sickles
        K.add(fin([0, 0.7, H - 8.3], [0, 1, 0], [1, 0, 0], 4.2, 3.7, 2.3, 0.13, 0.9), top, 'hull', 4); K.add(fin([0, -0.7, H - 8.3], [0, -1, 0], [1, 0, 0], 3.2, 3.7, 2.5, 0.13, 0.8), top, 'hull', 4); for (const x of [-1, 1]) K.add(fin([x * 0.7, 0, H - 8.3], [x, 0, 0], [0, 1, 0], 3.4, 3.7, 2.2, 0.12, 0.9), top, 'hull', 4);
        { const cap = new THREE.CapsuleGeometry(0.13, 1.5, 4, 10); cap.rotateX(PI / 2); cap.translate(0, 4.95, H - 6.2); K.add(cap, DK, 'hull'); for (const z of [-0.5, 0.35]) K.bar(DK, 0, 4.96, H - 6.2 + z, 0.8, 0.05, 0.22, 'hull'); }
        const hub = new THREE.LatheGeometry([[0.36, -0.5], [0.42, -0.1], [0.42, 0.35], [0.34, 0.75], [0.17, 1.15], [0, 1.3]].map((q) => new THREE.Vector2(...q)), 18); hub.rotateX(PI / 2); hub.translate(0, 0, H + 0.35); K.add(hub, '#3a332a', 'hull');
        for (let i = 0; i < 7; i++) for (const back of [false, true]) K.add(skin((u, v) => { const q = lerp(0.34, 2.05, v), w = 0.05 + 0.44 * Math.sin(PI * (0.16 + 0.8 * v)) ** 0.8, pitch = lerp(1.15, 0.42, v), c = (u * 2 - 1) * w, t = i / 7 * PI * 2 + 0.95 * v ** 1.7 + c * Math.cos(pitch) / q; return [Math.cos(t) * q, Math.sin(t) * q, H + 0.5 + c * Math.sin(pitch) + 0.3 * v * v + (back ? 0.02 : -0.02)]; }, 5, 9, (p) => V(p.x, p.y, H - 9), back === false), '#5a4c36', 'hull'); }
      if (s !== 1) { const spots = [[[-22, PI - 0.22], [2, -0.25], [21, PI - 0.35]], [[-20, 0.2], [7.5, PI - 0.55], [20.5, PI + 0.05]]][n][s], th = spots[1], z = spots[0], rr = rad(z), N = V(Math.cos(th), Math.sin(th), 0), O = V(N.x * rr, N.y * rr, z);
        const q = _q.setFromUnitVectors(V(0, 0, 1), N).clone(); // (nothing on the hull shows the place: the mark on the screen does)
        sub.points.push({ sub, s, n: N, q, local: O.clone().addScaledVector(N, 0.02), pos: V(AT.x + b.x + O.x + N.x * 0.02, KEEL.y + O.y + N.y * 0.02, AT.z + b.z + z), set: false, gone: false, name: ['bow', 'control room', 'engine room'][s] }); }
      const m = drawn(K.bake(at), at); this.root.add(m); const Zc = (a + e) / 2; sub.parts.push({ m, home: m.position.clone(), mid: Zc, end: [[-0.9, -1.55, -3.0, 0.13, 0.05, -0.2], [0.5, -1.35, 0, -0.03, 0, 0.16], [1.2, -1.3, 3.4, -0.16, -0.07, -0.34]][s].map((v, i) => (n && (i === 0 || i > 3) ? -v : v)) });
    }
    // what a diver runs into: narrower above and below, segment by segment
    const col = (x0, x1, y0, y1, z0, z1) => sub.solids.push([b.x + x0, b.x + x1, KEEL.y + y0, KEEL.y + y1, b.z + z0, b.z + z1]);
    for (let z = -H; z < H - 0.5;) { const flat = z >= -H + 9 && z < H - 20, l = flat ? H - 20 - z : 2.2, rr = rad(z + l / 2) + 0.05; for (const [w, h] of [[0.92, 0.35], [0.77, 0.63], [0.5, 0.86]]) col(-rr * w, rr * w, -rr * h, rr * h, z, Math.min(H, z + l)); z += l; }
    for (const [w, h] of [[0.76, 0.66], [0.5, 0.86], [0.24, 0.97]]) col(-(R + 0.34) * w, (R + 0.34) * w, 0, (R + 0.34) * h, -8, 16); col(-1.2, 1.2, R, R + 5.1, -10, -1.55); for (const x of [-1, 1]) col(x > 0 ? 1 : -4.2, x > 0 ? 4.2 : -1, R + 2.4, R + 2.7, -8, -5.7); for (const [w, h] of [[0.2, 3.9], [3.9, 0.2]]) col(-w, w, -h, h, H - 8.1, H - 4.6); for (const [w, h] of [[2, 0.8], [1.45, 1.45], [0.8, 2]]) col(-w, w, -h, h, H + 0.2, H + 1); // (and the screw)
    sub.live = sub.solids.map((q) => this.solid(...q)); return sub;
  }

  limpets() { // the charges: a drum of explosive on four magnets, a timer and a lamp on its lid
    const g = new THREE.Group(); P.cyl(g, '#30362f', 0.23, 0.25, 0.2, 0, 0, 0.14, PI / 2, 0, 0, 18); P.cyl(g, '#c79a2c', 0.242, 0.244, 0.05, 0, 0, 0.13, PI / 2, 0, 0, 18); P.cyl(g, '#23271f', 0.17, 0.2, 0.06, 0, 0, 0.26, PI / 2, 0, 0, 16); for (let i = 0; i < 4; i++) P.cyl(g, '#7b8083', 0.07, 0.07, 0.07, Math.cos(i * PI / 2 + PI / 4) * 0.24, Math.sin(i * PI / 2 + PI / 4) * 0.24, 0.03, PI / 2, 0, 0, 10); for (const s of [-1, 1]) P.box(g, '#8c9093', 0.03, 0.04, 0.12, s * 0.15, 0.1, 0.32); P.box(g, '#8c9093', 0.33, 0.04, 0.03, 0, 0.1, 0.39); P.box(g, '#101410', 0.16, 0.08, 0.02, 0, -0.05, 0.295);
    const K = new Kit(); K.raw(bakeGeometry(g), 'far', 1, 0.16); { const q = new THREE.BoxGeometry(0.13, 0.05, 0.02); q.translate(0, -0.05, 0.3); K.add(q, '#ffffff', 'far', 0, [1.6, 0.25, 0.1]); } const geo = K.bake();
    for (const s of this.subs) for (const w of s.points) { const m = new THREE.Mesh(geo, deepMat); m.position.copy(w.local); m.quaternion.copy(w.q); m.visible = false; m.frustumCulled = false; s.parts[w.s].m.add(m); w.m = m; }
  }
  // the room a lamp hangs in: a stretch of the tunnel, the hall, or the open water before the sea doors
  room(x, y, z) {
    const { one: A, shaft: S, two: C } = TUNNEL, H = HALL, out = H.x1 + H.wall, [a, b, c, d, e, f] = x > out ? [out, 1e4, -1e4, 1e4, -1e4, 1e4] : x > H.x0 ? [H.x0, H.x1, H.foot - 5, H.roof, H.z0, H.z1] : x > S[1] ? [C[0], H.x0 - H.wall, ...C.slice(2)] : x > S[0] ? S : A;
    return [AT.x + a, c, AT.z + e, AT.x + b, d, AT.z + f];
  }
  glows() {
    const K = this.K, L = K.halos.map((h) => [AT.x + h[0], h[1], AT.z + h[2], ...h[3], h[4], h[5], h[6], ...this.room(h[0], h[1], h[2])]);
    const n = L.length, F = (k, f) => new THREE.BufferAttribute(new Float32Array(n * k).map((_, i) => f(L[i / k | 0], i % k)), k); const g = new THREE.BufferGeometry(); g.setAttribute('position', F(3, (l, i) => l[i])); g.setAttribute('tint', F(3, (l, i) => l[3 + i])); g.setAttribute('how', this.how = F(3, (l, i) => l[6 + i])); g.setAttribute('lo', F(3, (l, i) => l[9 + i])); g.setAttribute('hi', F(3, (l, i) => l[12 + i]));
    const m = (this.halo = new THREE.Points(g, haloMat)); m.frustumCulled = false; m.renderOrder = 63; this.root.add(m);
  }
  bursts() {
    const n = (this.N = 1500), g = new THREE.BufferGeometry(); this.bi = 0; for (const [k, s] of [['position', 3], ['go', 3], ['how', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s).fill(k === 'how' ? -99 : 0), s).setUsage(THREE.DynamicDrawUsage));
    this.burst = new THREE.Points(g, burstMat); this.burst.frustumCulled = false; this.burst.renderOrder = 64; this.root.add(this.burst);
    const geo = new THREE.IcosahedronGeometry(1, 12), quad = new THREE.PlaneGeometry(2, 2), mesh = (g, m, o) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = o; this.root.add(q); return q; };
    this.shells = [0, 1, 2, 3, 4].map(() => { const m = mesh(geo, ballMat(), 65), f = mesh(quad, flashMat(), 67); m.visible = f.visible = false; return { m, f, t: 99, r: 1, p: V(0, 0, 0) }; });
    const P2 = (this.PUFFS = 200), pg = new THREE.InstancedBufferGeometry(); pg.setIndex(quad.index); pg.setAttribute('position', quad.attributes.position); for (const k of ['at', 'go', 'how']) pg.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(P2 * 4).fill(-999), 4).setUsage(THREE.DynamicDrawUsage)); pg.instanceCount = P2; this.puffs = mesh(pg, puffMat, 66); this.pi = 0;
    // plates torn off, tumbling down
    const K = new Kit(), pl = new THREE.PlaneGeometry(1, 0.7, 4, 3), a = pl.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const x = a[i], y = a[i + 1]; a[i + 2] = Math.sin(x * 3) * 0.16 + y * x * 0.4; a[i] += Math.sin(i * 5.1) * 0.09; a[i + 1] += Math.cos(i * 3.7) * 0.09; } pl.computeVertexNormals(); const bk = pl.clone(), I = bk.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } bk.computeVertexNormals(); K.add(pl, '#3d4448', 'out'); K.add(bk, '#5a4436', 'out');
    this.bits = Array.from({ length: 40 }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), r: new THREE.Euler(), w: V(0, 0, 0), s: 0, t: 99 })); this.bitM = new THREE.InstancedMesh(K.bake(), deepMat, 40); this.bitM.frustumCulled = false; this.bitM.castShadow = this.bitM.receiveShadow = false; this.bits.forEach((_, i) => this.bitM.setMatrixAt(i, _m.makeScale(0, 0, 0))); this.bitM.position.set(AT.x, 0, AT.z); this.root.add(this.bitM); this.bitN = 0;
  }
  // n of a kind (0 bubbles, 1 sparks, 2 silt) thrown out from a place
  throw(p, n, kind, speed, life, size, wide = 0.3, up = 0) {
    const A = this.burst.geometry.attributes, now = fxU.uTime.value; for (let i = 0; i < n; i++) { const k = this.bi++ % this.N, th = Math.random() * PI * 2, c = Math.random() * 2 - 1, s = Math.sqrt(1 - c * c), v = speed * (0.25 + Math.random() * 0.75), x = s * Math.cos(th), z = s * Math.sin(th);
      A.position.setXYZ(k, p.x + x * wide * Math.random(), p.y + c * wide * Math.random(), p.z + z * wide * Math.random()); A.go.setXYZ(k, x * v, c * v + up, z * v); A.how.setXYZW(k, now + Math.random() * 0.12, life * (0.6 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.8), kind); }
    for (const a of [A.position, A.go, A.how]) a.needsUpdate = true;
  }

  // n clouds (kind 0 foam, 1 silt) flung out from a place, s metres across when they have opened
  puff(p, n, kind, speed, life, s, hot = 0, wide = 0.5, up = 0) {
    const A = this.puffs.geometry.attributes, now = fxU.uTime.value; for (let i = 0; i < n; i++) { const k = this.pi++ % this.PUFFS, th = Math.random() * PI * 2, c = Math.random() * 2 - 1, q = Math.sqrt(1 - c * c), v = speed * (0.35 + Math.random() * 0.65), x = q * Math.cos(th), z = q * Math.sin(th);
      A.at.setXYZW(k, p.x + x * wide, p.y + c * wide, p.z + z * wide, now + Math.random() * 0.08); A.go.setXYZW(k, x * v, c * v * 0.8 + up, z * v, life * (0.65 + Math.random() * 0.5)); A.how.setXYZW(k, s * (0.65 + Math.random() * 0.6), Math.random(), kind, hot); }
    for (const a of [A.at, A.go, A.how]) a.needsUpdate = true;
  }
  boom(p, size) {
    const q = this.shells.reduce((a, b) => (b.t > a.t ? b : a)); q.p.copy(p); q.t = 0; q.r = size * 2.1; q.size = size; q.again = false; q.plume = 0.5; q.m.material.uniforms.uSeed.value = Math.random() * 6; q.f.position.copy(p); q.m.position.copy(p); q.m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    this.puff(p, 9, 0, 4.6 * size, 3.4, 1.5 * size, 1.6, 0.4 * size); this.puff(p, 6, 1, 3 * size, 9, 2.1 * size, 0, 0.6 * size); this.throw(p, 150, 0, 8 * size, 5.5, 0.09, 0.6 * size, 1.6); this.throw(p, 16, 1, 15 * size, 0.3, 0.12, 0.4);
    if (size > 2) for (let i = 0; i < 10; i++) { const b = this.bits[this.bitN++ % 40], th = Math.random() * 6.28, v = 5 + Math.random() * 9; b.p.copy(p); b.v.set(Math.cos(th) * v, (Math.random() - 0.25) * 10, Math.sin(th) * v); b.r.set(th, v, 0); b.w.set(Math.random() * 5 - 2.5, Math.random() * 4 - 2, Math.random() * 5 - 2.5); b.s = 0.35 + Math.random() ** 2 * 1.3; b.t = 0; }
  }
  boil(dt) { // the balls of gas, as they swell and are crushed, and what falls out of them
    for (const q of this.shells) { if (q.t > 50) continue; const t = (q.t += dt), ease = (a, b, x, y) => lerp(x, y, smoothstep(a, b, t)); if (t > 3.6) { q.t = 99; q.m.visible = q.f.visible = false; continue; }
      const s = t < 0.17 ? 1 - (1 - t / 0.17) ** 3 : t < 0.72 ? ease(0.17, 0.72, 1, 0.5) : ease(0.72, 1.2, 0.5, 0.86), y = 0.9 * t * t; q.m.visible = t < 1.9; q.m.scale.setScalar(Math.max(0.02, q.r * s)); q.m.position.set(q.p.x, q.p.y + y, q.p.z); q.m.material.uniforms.uT.value = t;
      q.f.visible = t < 0.42; q.f.material.uniforms.k.value = Math.exp(-t * 11) * 1.5; q.f.material.uniforms.uS.value = q.size * (5 + t * 12);
      if (t > 0.72 && !q.again) { q.again = true; _a.copy(q.m.position); this.puff(_a, 9, 0, 3.2 * q.size, 4.6, 1.7 * q.size, 0, 0.6 * q.size, 0.6); this.throw(_a, 70, 0, 5 * q.size, 6, 0.08, 0.8 * q.size, 1.8); }
      if (t > q.plume) { q.plume += 0.3; _a.copy(q.p); _a.y += 1.2 * t; this.puff(_a, 1, 0, 0.7 * q.size, 6.5, 1.6 * q.size, 0, 0.7 * q.size, 1.1); this.throw(_a, 14, 0, 1.6 * q.size, 6, 0.08, 0.8 * q.size, 1.4); } }
    let any = false; this.bits.forEach((b, i) => { if (b.t > 60) return; any = true; b.t += dt; const low = b.p.y < b.fl; if (b.t <= dt * 1.5) b.fl = BED + 0.4 + b.s * 0.1; if (!low) { const k = Math.exp(-1.7 * dt); b.v.x *= k; b.v.z *= k; b.v.y = (b.v.y + 1.5) * k - 1.5; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt; const sl = Math.exp(-0.5 * dt); b.w.x *= sl; b.w.z *= sl; } _a.set(b.p.x - AT.x, b.p.y, b.p.z - AT.z); this.bitM.setMatrixAt(i, _m.compose(_a, _q.setFromEuler(b.r), _b.setScalar(b.t > 58 ? 0 : b.s))); }); if (any) this.bitM.instanceMatrix.needsUpdate = true;
  }

  // ---------------- running it ----------------
  get ready() { const T = this.poi.base.tasks; return T.every((t) => t === this.task || t.done); } // the line cut and the logs taken
  zone(p) { return inTunnel(p, 0.6) ? 'tunnel' : inBerth(p) ? 'berth' : ''; }
  update(dt, g) {
    this.g = g; const pl = g.player, C = g.campaign, T = this.task; this.t += dt; fxU.uTime.value = this.t % 4000;
    const x = pl.pos.x - AT.x, z = pl.pos.z - AT.z, near = !!pl.under && x > 0 && x < 385 && Math.abs(z) < 195; this.root.visible = near; this.near = near; this.inside = near ? this.zone(pl.pos) : '';
    // the grille over the tunnel: up when the harbour's own two jobs are done
    const open = this.ready || T.done ? 1 : 0; if (open !== this.gateK) { const was = this.gateK; this.gateK = clamp(this.gateK + (open ? dt / 3 : -dt), 0, 1); this.gate.position.y = this.gateK * 4.1; if (!was && near) g.audio.lock('strain', this.door, 1.4); if (this.gateK > 0.5 && this.gateC.alive) g.physics.remove(this.gateC); else if (this.gateK < 0.5 && !this.gateC.alive) g.physics.add(this.gateC); }
    this.slide(dt, g);
    let left = null; // where the objective is
    if (!this.inside && !this.wasIn) left = this.door; else { let bd = 1e9; for (const s of this.subs) if (!s.dead) for (const w of s.points) if (!w.set) { const d = w.pos.distanceToSquared(pl.pos); if (d < bd) { bd = d; left = w.pos; } } } if (this.inside) this.wasIn = true; else if (!pl.under) this.wasIn = false; if (left) T.pos.copy(left);
    if (C.focus() === this.poi.base && this.ready && !T.done && !pl.under && !this.told && Math.hypot(x - 28, z - DOCK) < 15) { this.told = true; g.hud.toast('The tunnel is in the dock under this shed: get in and dive', 4); }
    for (const s of this.subs) this.tend(s, dt, g);
    this.note(g);
    if (!T.done && !this.won && this.subs.every((s) => s.dead && s.t > 9.5)) { this.won = true; C.finish(T); }
    if (deepU.uFlash.value.w > 0) deepU.uFlash.value.w = Math.max(0, deepU.uFlash.value.w - dt * (3 + deepU.uFlash.value.w * 4));
    this.boil(dt);
    if (!near) return;
    fxU.uFar.value = g.scene.fog.far; fxU.uPx.value = g.renderer.domElement.height; HAZE.value.copy(g.scene.fog.color);
    // the place is not silent: steel working, a ping from somewhere in the boats
    if ((this.leakT = (this.leakT || 0) - dt) <= 0) { this.leakT = 0.3; this.throw(_a.set(AT.x + 61, -7.6, AT.z + 42.3), 2, 0, 0.2, 3, 0.03); this.throw(_a.set(AT.x + 85, -31.4, AT.z + 42.3), 2, 0, 0.2, 4, 0.03); }
  }
  // one boat: her fuse, and after it her end
  tend(s, dt, g) {
    if (s.at && !s.dead) {
      const left = s.at - g.time, tick = left > 10 ? Math.ceil(left / 2) * 2 : left > 3 ? Math.ceil(left) : Math.ceil(left * 2) / 2;
      if (tick < s.last && left > 0.05) { s.last = tick; for (const w of s.points) if (!w.gone) g.audio.charge('beep', w.pos, 0.7); }
      s.points.forEach((w, i) => { if (!w.gone && g.time > s.at + i * 0.8) { w.gone = true; w.m.visible = false; this.blast(w.pos, g, BLAST, 2.6); if (i === s.points.length - 1) this.sink(s, false); } });
    }
    if (!s.dead) return; s.t += dt; const flick = s.t < 1.6 ? (Math.random() < 0.5 ? 1 : 0.1) : 0; fxU.uOn.value[2 + s.n] = flick;
    if (s.t > 14) { s.t = Math.max(s.t, 14); } if (s.t < 13) { this.lie(s, s.t); if (s.t > 7 && !s.down) { s.down = true; const c = V(AT.x + s.b.x, BED + 0.6, AT.z + s.b.z); if (this.near) for (let i = 0; i < 9; i++) this.puff(_a.set(c.x + (Math.random() - 0.5) * 8, c.y, c.z + (i - 4) * 8), 4, 1, 3.4, 13, 5, 0, 2, 0.4); if (g.player.pos.distanceTo(c) < 70) g.player.shakeT = Math.max(g.player.shakeT, 0.4); } }
    if (this.near && (s.next -= dt) <= 0 && s.t < 90) { s.next = 0.12; const w = s.points[Math.random() * s.points.length | 0]; _a.copy(w.local); s.parts[w.s].m.localToWorld(_a); this.throw(_a, s.t < 20 ? 7 : 2, 0, 0.7, 7, 0.09, 1.2, 0.6); if (s.t < 25 && Math.random() < 0.22) this.puff(_a, 1, 0, 0.8, 5, 1.8, s.t < 5 ? 0.5 : 0, 0.8, 0.6); }
  }
  // her three pieces, t seconds after: apart, down, and rolled over on the bottom
  lie(s, t) {
    const k = clamp(t / 7.5, 0, 1), fall = k * k * (1.6 - 0.6 * k), slow = smoothstep(0, 8, t);
    for (const q of s.parts) { const [x, y, z, rx, ry, rz] = q.end; _e.set(rx * slow, ry * slow, rz * slow); q.m.quaternion.setFromEuler(_e); _a.set(0, 0, q.mid).applyQuaternion(q.m.quaternion); q.m.position.copy(q.home).add(_b.set(x * slow, (y - KEEL.fall) * fall, z * slow + q.mid)).sub(_a); }
  }
  sink(s, quiet) {
    if (s.dead) return; s.dead = true; s.t = quiet ? 100 : 0; s.down = quiet; for (const w of s.points) { w.set = w.gone = true; w.m.visible = false; } fxU.uOn.value[2 + s.n] = 0;
    for (const c of s.live) this.W.physics.remove(c); s.live = s.solids.map(([a, b, c, d, e, f]) => this.solid(a, b, c - 1.4 - KEEL.fall, d - 1.4 - KEEL.fall, e, f)); if (quiet) { this.lie(s, 20); return; }
    const g = this.g;
    const other = this.subs[1 - s.n]; if (!other.dead) return; if (g.mate && g.mate.on) g.mate.say('Both boats are finished. Nobody is sailing out of here.', true); else g.hud.toast('Both submarines destroyed');
  }
  restore() { // the site has been taken back: the berth as it was
    this.won = false; for (const s of this.subs) { for (const c of s.live) this.W.physics.remove(c); s.live = s.solids.map((q) => this.solid(...q)); s.dead = s.down = false; s.t = s.at = s.charges = 0; for (const w of s.points) { w.set = w.gone = false; w.m.visible = false; } for (const q of s.parts) { q.m.position.copy(q.home); q.m.quaternion.identity(); } fxU.uOn.value[2 + s.n] = 1; }
  }

  blast(p, g, radius, size) {
    const pl = g.player, d = pl.pos.distanceTo(p); g.audio.explosion(p); deepU.uFlash.value.set(p.x, p.y, p.z, 9 * size);
    if (this.near) this.boom(p, size);
    // water carries a blast further than air does
    if (d < radius && pl.alive) pl.takeRaw(Math.min(90, Math.round(125 * (1 - d / radius) ** 1.15)), 'blast'); if (d < 75) { pl.shakeT = Math.max(pl.shakeT, 0.65 * (1 - d / 75)); buzz([40, 30, 60], { pri: 2 }); } if (d < radius * 1.5 && pl.alive) { const k = Math.min(1, 1.1 - d / (radius * 1.5)); pl.dazeT = Math.max(pl.dazeT || 0, 0.6 + k * 2.5); g.audio.concuss(k * 0.7); }
  }

  clock(s, g) { const n = Math.max(0, Math.ceil(s.at - g.time)); return '0:' + String(n).padStart(2, '0'); }
  note(g) { const live = this.subs.filter((s) => !s.dead), run = live.find((s) => s.at), n = this.subs.reduce((k, s) => k + s.points.filter((w) => w.set).length, 0); this.task.note = this.task.done ? '' : !this.ready ? 'tunnel locked' : run ? `detonation in ${this.clock(run, g)}` : `${n} of ${this.subs.length * 2} charges`; }
  // Asked every frame while the player swims under water. True: the prompt is taken.
  use(pl, dt, input) {
    const g = this.g; if (!g || !this.near) return false; const hud = g.hud; let best = null, bd = REACH;
    if (!this.ready && !this.task.done && pl.pos.distanceTo(this.door) < 4.5) { const w = this.poi.base.tasks.find((t) => t !== this.task && !t.done); hud.prompt(`The grille is locked: ${w ? w.label.toLowerCase() : ''} first`); return true; }
    for (const d of this.doors) if (!d.k && Math.abs(pl.pos.x - d.at.x) < 9 && Math.abs(pl.pos.z - d.at.z) < d.half + 3 && pl.pos.y < HALL.roof + 1) { const w = this.poi.base.tasks.find((t) => t !== this.task && !t.done); if (w) { hud.prompt(`${d.name}: ${w.label.toLowerCase()} first`); return true; } }
    for (const s of this.subs) if (!s.dead && !s.at) for (const w of s.points) if (!w.set) { const d = Math.hypot(pl.pos.x - w.pos.x, pl.pos.y + 0.4 - w.pos.y, pl.pos.z - w.pos.z); if (d < bd) { bd = d; best = w; } }
    if (!this.ready && best && !this.task.done) { const w = this.poi.base.tasks.find((t) => t !== this.task && !t.done); hud.prompt(`${w ? w.label : ''} first`); return true; }
    const drop = () => { if (this.hold) hud.progress(null); if (this.work && !this.work.set) this.work.m.visible = false; this.hold = 0; this.work = null; };
    if (!best || (this.work && this.work !== best)) { drop(); if (best) return true; const run = this.subs.find((s) => s.at && !s.dead); if (run) { const c = this.subs.reduce((m, q) => (q.dead ? m : q.points.reduce((k, w) => Math.min(k, w.pos.distanceTo(pl.pos)), m)), 1e9); hud.prompt(`Detonation in <b>${this.clock(run, g)}</b>${c < BLAST + 3 ? ' &nbsp;·&nbsp; too close, swim clear' : ''}`); return true; } return false; }
    hud.prompt('<b>Hold E</b> Set the charge'); if (!input.down('KeyE')) { drop(); return true; }
    const was = this.hold || 0, t = (this.hold = was + dt), at = (x) => t >= x && was < x, A = g.audio; this.work = best;
    // held against the hull in front of it while his hands work
    const k = 1 - Math.exp(-5 * dt); pl.vel.multiplyScalar(1 - k); _a.copy(best.pos).addScaledVector(best.n, 0.95); _a.y -= 0.42; pl.pos.lerp(_a, k * 0.8); pl.workAt = g.time; pl.workYaw = Math.atan2(best.n.x, best.n.z);
    if (at(0.1)) A.charge('pouch', pl.pos, 0.8); if (at(1.3)) { A.lock('bite', best.pos, 1.3); buzz(24, { kind: 'tap', pri: 1 }); } for (const x of [2.1, 2.35, 2.6, 2.95]) if (at(x)) { A.charge('key', pl.pos, 1); A.charge('beep', pl.pos, 0.3); buzz(8, { kind: 'tap', pri: 0 }); } if (at(3.7)) { A.charge('switch', pl.pos, 1.1); buzz(18, { kind: 'tap', pri: 1 }); }
    best.m.visible = t > 0.9; best.m.scale.setScalar(1); best.m.position.copy(best.local).addScaledVector(best.n, 0.45 * (1 - smoothstep(0.9, 1.3, t)));
    hud.progress('Setting the charge', t / PLANT); if (t < PLANT) return true;
    hud.progress(null); this.hold = 0; this.work = null; best.set = true; const s = best.sub; s.charges++; const say = (l) => (g.mate && g.mate.on ? g.mate.say(l, true) : hud.toast(l, 3));
    const n = this.subs.reduce((k, q) => k + q.charges, 0), all = this.subs.length * 2;
    // nothing is armed until every charge is on, on both boats: then one clock for them all, the second boat going just after the first
    if (n < all) say(s.charges === 2 ? 'That\'s both on this boat. Now the other one.' : 'Charge is on. One more, at the other end of this hull.');
    else { this.subs.forEach((q, i) => { q.at = g.time + FUSE + i * 2.6; q.last = FUSE + 1; }); say('All four are on. Thirty seconds. Swim clear!'); hud.banner('30 SECONDS: GET CLEAR', '#ffc27a'); }
    return true;
  }
  // what to point at, for the HUD: the weak points left, or the way in
  pins(pl) {
    const T = this.task; if (T.done || !this.ready || !pl.under) return []; const out = [];
    if (this.inside === 'berth') { for (const s of this.subs) if (!s.dead && !s.at) for (const w of s.points) if (!w.set) out.push([w.pos, w.name]); out.sort((a, b) => a[0].distanceToSquared(pl.pos) - b[0].distanceToSquared(pl.pos)); const near = this.subs.find((s) => out.length && s.points.some((w) => w.pos === out[0][0])); return out.filter(([p]) => near.points.some((w) => w.pos === p)); } // (one boat at a time)
    return !this.inside && pl.pos.distanceTo(this.door) < 60 && pl.pos.x < AT.x + 62 ? [[this.door, 'tunnel']] : [];
  }
}
