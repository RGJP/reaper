// The player's parachute: a military ram-air canopy of the kind dropped from high up. Nine cells of ripstop nylon blown up
// by the air going in at the open nose, each bulging between the ribs its lines pull on; stabiliser panels at the
// tips; four groups of lines, joined in pairs on the way down to the risers; the slider that came down them as it
// opened; and steering lines to the tail, which the toggles pull down.
// Feet at the origin, flying toward -z.
import * as THREE from 'three';
import { dress } from './surface.js';

const CELLS = 9, SPAN = 8.7, R = 5.7, TOP = 6.55, CHORD = 3.3, SLOT = 0.1; // SLOT: how far back the open nose reaches along the top
const ANG = SPAN / R;
export const wind = { time: { value: 0 }, pull: { value: new THREE.Vector2() } }; // pull: how far each toggle is down (left, right), 0 to 1

// across: -1 at the left tip to 1 at the right; along: 0 at the nose to 1 at the tail; up: 0 the lower skin, 1 the upper
const chord = (s) => CHORD * (1 - 0.24 * Math.abs(s) ** 3);
const thick = (v) => 0.5 * (1.4845 * Math.sqrt(v + 0.02) - 0.63 * v - 1.758 * v * v + 1.4215 * v ** 3 - 0.518 * v ** 4) * 0.82;
function at(s, v, up, puff, out = new THREE.Vector3()) {
  const a = s * ANG / 2, c = chord(s), t = thick(v) * c * 0.34 + 0.012, h = (up ? t : -t * 0.22) + (up ? puff : -puff * 0.75) * Math.min(1, (1 - v) * 5 + 0.12);
  const r = R + h, z = (v - 0.36) * c, y = TOP - R + Math.cos(a) * r;
  return out.set(Math.sin(a) * r, y + (0.36 - v) * -0.055 * c, z); // nose a touch low, as it is trimmed to glide
}
const tailOf = (v) => Math.max(0, (v - 0.62) / 0.38) ** 2;

function fabric() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  dress(m, 'nylon', { tile: 0.6, depth: 0.7 });
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r); sway(sh);
    sh.vertexShader = 'attribute vec3 cell; varying vec3 vCell;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCell = cell;');
    // cell: across it 0 to 1, metres from the nose, and what it is (1 skin, 0 rib)
    sh.fragmentShader = 'varying vec3 vCell;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // (a fold seen edge on is shaded from a point well off it, where these numbers run away: kept to what they can be on the cloth, or the creases blow up into a blinding pixel)
      vec3 cl = vec3(clamp(vCell.x, 0.0, 1.0), clamp(vCell.y, 0.0, 4.0), clamp(vCell.z, 0.0, 1.0));
      float edge = min(cl.x, 1.0 - cl.x), fw = fwidth(cl.x) + 0.002, fz = fwidth(cl.y) + 0.002, skin = cl.z;
      float tape = (1.0 - smoothstep(0.018, 0.018 + fw, edge)) * skin; // the doubled seam along each rib
      float hem = 1.0 - smoothstep(0.012, 0.012 + fz, abs(fract(cl.y / 0.82 + 0.5) - 0.5) * 0.82); hem *= skin * 0.6;
      vec2 rg = abs(fract(vec2(cl.x * 0.97, cl.y) / 0.045) - 0.5); float rip = (1.0 - smoothstep(0.04, 0.12, min(rg.x, rg.y))) * (1.0 - smoothstep(0.004, 0.02, max(fw, fz)));
      diffuseColor.rgb *= (1.0 - 0.42 * tape) * (1.0 - 0.22 * hem) * (1.0 + 0.10 * rip * skin);
      // creases fanning in from the seams, where the lines gather the cloth
      float cr = sin(cl.y * 23.0 + sin(cl.x * 9.0) * 1.6) * 0.6 + sin(cl.y * 41.0 - cl.x * 7.0) * 0.4, crk = exp(-edge * 7.0) * skin;
      diffuseColor.rgb *= 1.0 + 0.09 * cr * crk;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + normalMatrix * vec3(0.0, 0.0, 1.0) * cos(cl.y * 23.0 + sin(cl.x * 9.0) * 1.6) * 0.16 * crk);')
      // thin cloth: with the sun behind it, it glows
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * max(0.0, -dot(normal, directionalLights[0].direction)) * 0.16 * vec3(1.0, 1.04, 0.86);
        #endif`)
      // (cloth seen exactly edge on has no way it faces: without this such a pixel came out as nothing at all, and the glare made a black patch of it)
      .replace('#include <lights_lambert_fragment>', ' if (!(dot(normal, normal) > 0.25)) normal = vec3(0.0, 0.0, 1.0);\n#include <lights_lambert_fragment>')
      .replace('#include <opaque_fragment>', ' outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(4.0));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'canopy';
  return m;
}
// the tail comes down on the side whose toggle is pulled, and flutters
function sway(sh) {
  sh.uniforms.uWind = wind.time; sh.uniforms.uPull = wind.pull;
  sh.vertexShader = 'attribute float tail; uniform float uWind; uniform vec2 uPull;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float p = mix(uPull.x, uPull.y, smoothstep(-1.6, 1.6, position.x)); transformed.y -= tail * (p * 0.62 + 0.012 * sin(uWind * 23.0 + position.x * 5.0)); transformed.z -= tail * p * 0.2;
      transformed.y += 0.012 * sin(uWind * 7.0 + position.x * 2.1 + position.z * 3.0) * step(3.0, position.y); }`);
}

export function makeCanopy() {
  const g = new THREE.Group(), pos = [], col = [], cell = [], tail = [], ix = [], p = new THREE.Vector3(), c = new THREE.Color();
  const put = (q, color, a, b, k, t) => { pos.push(q.x, q.y, q.z); c.set(color); col.push(c.r, c.g, c.b); cell.push(a, b, k); tail.push(t); return pos.length / 3 - 1; };
  const sheet = (nu, nv, f, flip = false) => { const o = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) f(i / nu, j / nv); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; ix.push(...(flip ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1])); } };
  const UP = ['#4a5240', '#454d3c'], LOW = ['#596150', '#545c4b'];
  for (let i = 0; i < CELLS; i++) {
    const s0 = -1 + 2 * i / CELLS, w = 2 / CELLS, puff = (u) => 0.125 * Math.sin(Math.PI * u) ** 0.75;
    sheet(8, 16, (u, k) => { const v = SLOT * 0.25 + (1 - SLOT * 0.25) * k ** 1.35, s = s0 + u * w; put(at(s, v, true, puff(u), p), UP[i & 1], u, v * chord(s), 1, tailOf(v)); });
    sheet(8, 12, (u, k) => { const v = SLOT + (1 - SLOT) * k, s = s0 + u * w; put(at(s, v, false, puff(u), p), LOW[i & 1], u, v * chord(s), 1, tailOf(v)); }, true);
  }
  // ribs, seen in the open nose, and the stabilisers hanging from the tips
  for (let i = 0; i <= CELLS; i++) { const s = -1 + 2 * i / CELLS; sheet(1, 12, (u, k) => { const v = SLOT * 0.6 + (1 - SLOT * 0.6) * k; at(s, Math.max(v - (u ? 0.05 * (1 - k) : 0), 0.01), !!u, 0, p); put(p, '#6b7260', 0.5, v * chord(s), 0, tailOf(v)); }); }
  for (const s of [-1, 1]) sheet(3, 10, (u, k) => { const v = SLOT + (0.94 - SLOT) * k; at(s, v, false, 0, p); const d = u * 0.62 * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.92)) ** 0.6; p.y -= d * 0.93; p.x += s * d * 0.3; put(p, '#4d5543', 0.5, v * 2.5, 1, tailOf(v)); });
  const geo = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['color', col, 3], ['cell', cell, 3], ['tail', tail, 1]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  geo.setIndex(ix); geo.computeVertexNormals(); { const n = geo.attributes.normal; for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.5)) n.setXYZ(i, 0, 1, 0); }
  const cloth = fabric(), skin = new THREE.Mesh(geo, cloth); skin.castShadow = true; g.add(skin); // (it takes no shadow: the sun's are drawn every few frames, and at this speed its own, left behind it, flashed over it)

  // lines: at every rib, front pair and rear pair, each joined on the way down to one of the four risers
  const L = [], T = [], seg = (a, b, tb = 0) => { L.push(a.x, a.y, a.z, b.x, b.y, b.z); T.push(0, tb); }, V = (x, y, z) => new THREE.Vector3(x, y, z), link = (sx, front) => V(sx * 0.27, 2.3, front ? -0.1 : 0.12);
  for (let i = 0; i <= CELLS; i++) {
    const s = -1 + 2 * i / CELLS, sx = s < 0 ? -1 : 1;
    for (const [front, v0, v1] of [[true, 0.12, 0.34], [false, 0.56, 0.78]]) {
      const a = at(s, v0, false, 0, V()), b = at(s, v1, false, 0, V()), foot = link(sx, front), j = a.clone().add(b).multiplyScalar(0.5).lerp(foot, 0.34);
      seg(foot, j); seg(j, a); seg(j, b, tailOf(v1));
    }
  }
  const grip = []; for (const sx of [-1, 1]) { grip.push(L.length / 3); const j = V(sx * 1.5, 4.5, 1.1), hand = V(sx * 0.3, 2.05, 0.05); seg(hand, j); for (const s of [0.3, 0.52, 0.74, 0.96]) seg(j, at(sx * s, 0.99, false, 0, V()), 1); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); lg.setAttribute('tail', new THREE.Float32BufferAttribute(T, 1));
  const lm = new THREE.LineBasicMaterial({ color: '#7d7b68', transparent: true, opacity: 0.75 }); lm.onBeforeCompile = sway; lm.customProgramCacheKey = () => 'canopyLines';
  const lines = new THREE.LineSegments(lg, lm); g.add(lines);

  // risers up from the shoulders, and the slider: a small sheet with a ring at each corner that the lines run through
  const web = new THREE.MeshLambertMaterial({ color: '#4b4a3a', side: THREE.DoubleSide }); dress(web, 'nylon', { tile: 0.12 });
  const strap = new THREE.BoxGeometry(0.042, 1, 0.006).translate(0, 0.5, 0), risers = new THREE.Group(), ends = [];
  for (const sx of [-1, 1]) for (const f of [true, false]) { risers.add(new THREE.Mesh(strap, web)); ends.push({ to: link(sx, f), from: V(sx * 0.115, 0.5, f ? -0.05 : 0.065) }); } g.add(risers); // from: on the straps of his vest, as his torso has it
  const sg = new THREE.PlaneGeometry(0.72, 0.46, 6, 4).rotateX(-Math.PI / 2), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) sp.setY(i, 0.07 * Math.cos(sp.getX(i) * 4.3) * Math.cos(sp.getZ(i) * 6.8)); sg.computeVertexNormals();
  const slider = new THREE.Mesh(sg, web); slider.position.y = 2.55; slider.castShadow = true; g.add(slider);
  // thin lines take no light of their own: k is the light of the hour, so they are as dark at night as the cloth
  const pale = lm.color.clone(), shade = (k) => lm.color.copy(pale).multiplyScalar(Math.max(0.05, k * k));
  // Made fast to him, once he is where he will be drawn: the risers to the shoulder straps of his vest, the steering lines to his hands.
  const _p = V(0, 0, 0), _d = V(0, 0, 0), up = V(0, 1, 0), fasten = (man) => {
    g.updateMatrixWorld(true); man.torso.updateWorldMatrix(true, false);
    ends.forEach((e, i) => { const m = risers.children[i]; g.worldToLocal(man.torso.localToWorld(_p.copy(e.from))); _d.copy(e.to).sub(_p); const l = _d.length() || 1e-3; m.position.copy(_p); m.quaternion.setFromUnitVectors(up, _d.divideScalar(l)); m.scale.y = l; });
    const at = lg.attributes.position; grip.forEach((k, i) => { man.ha[i].updateWorldMatrix(true, false); g.worldToLocal(man.ha[i].localToWorld(_p.set(0, -0.07, 0))); at.setXYZ(k, _p.x, _p.y, _p.z); }); at.needsUpdate = true;
  };
  g.userData = { shade, skin, lines, slider, risers, fasten };
  return g;
}
