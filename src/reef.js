// What lives on the bottom: patches of weed, stones, a few fish. Only what lies round the diver exists, worked out from the
// place itself (so it is always the same there) a few squares at a time, and drawn in three goes.
import * as THREE from 'three';
import { HALF } from './world.js';
import { Lurkers } from './lurkers.js';
import { SEABED_MAX, seabedGeos, strew } from './seabed.js';
import { clamp, mulberry32 } from './util.js';

const CELL = 5, SPAN = 13, FAR = CELL * SPAN - 3, MAX = { weed: 880, stone: 300, fish: 250, shark: 3, eel: 4, ...Object.fromEntries(Object.entries(SEABED_MAX).map(([k, n]) => [k, Math.ceil(n * 1.38)])) }, LAIN = Object.keys(SEABED_MAX), KINDS = ['weed', 'stone', 'fish', ...LAIN], PER = 5; // PER: new squares looked at in a frame
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color(), _n = new THREE.Vector3(), _t = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

function build(tris, col) { // [x, y, z] a corner; col(x, y, z) its colour
  const g = new THREE.BufferGeometry(), pos = tris.flat(), c = []; for (let i = 0; i < pos.length; i += 3) c.push(...col(pos[i], pos[i + 1], pos[i + 2]));
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
// a tuft: narrow blades of different heights leaning apart, one unit tall
function weedGeo() {
  const r = mulberry32(11), t = [];
  for (let b = 0; b < 6; b++) {
    const a = b * 1.05 + r() * 0.6, x = Math.cos(a) * 0.1 * r(), z = Math.sin(a) * 0.1 * r(), h = 0.55 + r() * 0.45, lean = 0.1 + r() * 0.16, w = 0.028 + r() * 0.014, ta = a + 1.2 + r(), N = 4;
    const at = (k, s) => { const u = k / N, ww = w * (1 - u * u * 0.95) * s, l = lean * u * u; return [x + Math.cos(a) * l + Math.cos(ta) * ww, h * u, z + Math.sin(a) * l + Math.sin(ta) * ww]; };
    for (let k = 0; k < N; k++) { t.push(at(k, -1), at(k, 1), at(k + 1, -1)); if (k < N - 1) t.push(at(k, 1), at(k + 1, 1), at(k + 1, -1)); }
  }
  return build(t, (x, y) => [0.35 + y * 0.75, 0.35 + y * 0.75, 0.35 + y * 0.6]);
}
function stoneGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, t = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.16 * Math.sin(x * 3.1 + z * 2.3) + 0.1 * Math.sin(y * 5 + x * 4.1); t.push([x * k, y * k, z * k]); }
  return build(t, (x, y) => (y > 0.35 ? [0.72, 0.86, 0.62] : [0.85, 0.82, 0.76])); // (green growing on top)
}
// nose towards -z, one unit long
function fishGeo() {
  const rings = [[-0.5, 0.01, 0.015], [-0.34, 0.06, 0.1], [-0.1, 0.085, 0.16], [0.14, 0.055, 0.11], [0.32, 0.015, 0.035]], t = [], n = 6;
  const at = (k, i) => { const [z, w, h] = rings[k], a = (i / n) * Math.PI * 2; return [Math.sin(a) * w, Math.cos(a) * h, z]; };
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) t.push(at(k, i), at(k, i + 1), at(k + 1, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i));
  t.push([0, 0, 0.29], [0, 0.15, 0.5], [0, 0.0, 0.42], [0, 0, 0.29], [0, 0.0, 0.42], [0, -0.15, 0.5], [0, 0.14, -0.14], [0, 0.22, 0.06], [0, 0.1, 0.16]); // tail, back fin
  return build(t, (x, y) => { const k = clamp(0.75 - y * 3.4, 0.3, 1.25); return [k, k, k]; }); // dark above, pale below
}

export class Reef {
  // u: the water's own uniforms (underwater.js)
  constructor(scene, world, u) {
    this.world = world; this.cells = new Map(); this.at = null; this.todo = []; this.u = Object.assign({ uMan: { value: new THREE.Vector3() } }, u);
    const mk = (kind, geo, move, attr) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: this.u, side: kind === 'stone' ? THREE.FrontSide : THREE.DoubleSide, vertexColors: true, fog: false,
        vertexShader: `uniform float uTime; uniform vec3 uMan; ${attr ? 'attribute vec4 way;' : ''} ${kind === 'shark' ? 'attribute float jaw; varying float vF;' : ''} varying vec3 vC, vN; varying float vD;
          void main() {
            vec3 p = position, n = normal, o = instanceMatrix[3].xyz; p *= smoothstep(${FAR.toFixed(1)}, ${(FAR - 7).toFixed(1)}, distance(o.xz, cameraPosition.xz)); // (they come up out of nothing in the haze)
            vec3 w; ${move} vC = color * instanceColor; vN = n; vec4 v = viewMatrix * vec4(w, 1.0); vD = length(v.xyz); gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: `uniform vec3 uWater, uSun, uTint; uniform float uLight, uNear, uFar; varying vec3 vC, vN; varying float vD; ${kind === 'shark' ? 'varying float vF;' : ''}
          void main() { ${kind === 'shark' ? 'if (vF > 0.0 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < vF) discard;' : ''}
            vec3 N = normalize(vN); float l = ${kind === 'weed' ? '0.8' : '0.62 + 0.36 * N.y + 0.5 * max(dot(N, uSun), 0.0)'};
            gl_FragColor = vec4(mix(vC * uTint * l * (0.08 + 0.92 * uLight), uWater, smoothstep(uNear - 4.0, uFar, vD)), 1.0);
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.InstancedMesh(geo, mat, MAX[kind]); m.setColorAt(0, _c.set('#fff')); m.setMatrixAt(0, _m.makeScale(0, 0, 0)); m.count = 1; m.frustumCulled = false; m.visible = false; m.renderOrder = 15; scene.add(m);
      if (attr) { m.way = new THREE.InstancedBufferAttribute(new Float32Array(MAX[kind] * 4), 4); geo.setAttribute('way', m.way); }
      return m;
    };
    const still = 'w = (instanceMatrix * vec4(p, 1.0)).xyz; n = mat3(instanceMatrix) * n;';
    this.weed = mk('weed', weedGeo(), `${still} float bend = p.y * p.y * length(instanceMatrix[1].xyz) * 0.22; w.x += sin(uTime * 0.9 + o.x * 0.4 + p.y * 1.6) * bend; w.z += cos(uTime * 0.7 + o.z * 0.5 + p.y * 1.3) * bend * 0.7;
      vec2 off = w.xz - uMan.xz; float near = length(off) + 0.01; w.xz += off / near * smoothstep(0.9, 0.1, near) * 0.35 * p.y * smoothstep(3.0, 1.0, abs(uMan.y - o.y));`); // parts as he goes through it
    this.stone = mk('stone', stoneGeo(), still);
    // each goes round a wide ring of its own, wagging, and darts aside from a man who comes close
    this.fish = mk('fish', fishGeo(), `float a = uTime * way.y + way.z, sg = sign(way.y), size = length(instanceMatrix[0].xyz);
      p.x += sin(uTime * (6.0 + 1.2 / size) * 0.6 + way.w * 6.0 - p.z * 5.0) * 0.07 * (p.z + 0.5); p *= size;
      vec3 f = vec3(-sin(a), 0.0, cos(a)) * sg, r = vec3(-f.z, 0.0, f.x), c = o + vec3(cos(a) * way.x, sin(uTime * 0.35 + way.w * 6.0) * 0.18, sin(a) * way.x);
      vec3 away = c - uMan; float near = length(away) + 0.01; c += away / near * vec3(1.0, 0.25, 1.0) * smoothstep(2.6, 0.4, near) * 1.5;
      w = c + r * p.x + vec3(0.0, p.y, 0.0) - f * p.z; n = r * n.x + vec3(0.0, n.y, 0.0) - f * n.z;`, true);
    const G = seabedGeos(build); for (const k of LAIN) this[k] = mk(k, G[k], still); // (one shader for all that lies still)
    this.all = KINDS.map((k) => this[k]); this.lurkers = new Lurkers(world, mk, scene, this.u);
    this.near = []; for (let k = 0; k < 90; k++) { this.near.push([-118, k - 45]); this.cells.set('-118:' + (k - 45), this.look(-118, k - 45)); }
    for (let k = 0; k < 10; k++) this.lay(); for (const m of this.all) m.count = Math.max(1, m.count); // (run in while the game loads, so the first dive does not stumble)
  }
  show(on) { for (const m of this.all) m.visible = on && m.count > 0; this.on = on; this.lurkers.show(on); }

  // what lies in one square
  look(i, j) {
    const W = this.world, r = mulberry32(((i * 73856093) ^ (j * 19349663)) >>> 0), out = {}; for (const k of KINDS) out[k] = [];
    const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL, level = W.waterLevel(cx, cz); if (level === -Infinity) return out;
    const spot = (n) => { const x = cx + (r() - 0.5) * CELL * n, z = cz + (r() - 0.5) * CELL * n, y = W.heightAt(x, z); return { x, y, z, d: W.covered(x, z) ? 0 : level - y }; };
    const patch = Math.sin(cx * 0.071 + 1.3) * Math.sin(cz * 0.083 + 0.4) + 0.5 * Math.sin(cx * 0.19 - cz * 0.15); // weed grows in beds, with bare sand between
    for (let k = patch > 0.45 ? 3 + (r() * 4 | 0) : r() < 0.16 ? 1 : 0; k > 0; k--) {
      const p = spot(1); if (p.d < 1.4) continue; const h = Math.min(p.d - 0.9, p.d > 3.5 && r() < 0.4 ? 1.3 + r() * 1.7 : 0.35 + r() * 0.5), w = 0.42 + h * 0.2;
      out.weed.push([p.x, p.y - 0.05 - h * 0.03, p.z, w, h, w, r() * 6.28, _c.setHSL(0.2 + r() * 0.13, 0.42, 0.13 + r() * 0.07).getHex()]);
    }
    for (let k = r() < 0.09 ? 4 : r() < 0.3 ? 1 : 0; k > 0; k--) { const p = spot(0.6); if (p.d < 1) continue; const s = 0.12 + r() * r() * 0.55; out.stone.push([p.x, p.y - s * 0.12, p.z, s * (0.9 + r() * 0.5), Math.min(0.3, s * (0.5 + r() * 0.3)), s, r() * 6.28, _c.setHSL(0.1 + r() * 0.05, 0.1, 0.2 + r() * 0.12).getHex()]); }
    const school = r() < 0.05, lone = !school && r() < 0.09;
    if (school || lone) {
      const p = spot(1); if (p.d > 2.6) {
        const y = p.y + 0.9 + r() * Math.min(3, p.d - 2), ring = 1.5 + r() * 2, turn = (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.3) / ring, ph = r() * 6.28, hue = r() < 0.6 ? [0.56, 0.16, 0.46] : r() < 0.6 ? [0.11, 0.4, 0.42] : [0.03, 0.42, 0.36], size = school ? 0.17 + r() * 0.09 : 0.26 + r() * 0.2;
        for (let k = school ? 7 + (r() * 5 | 0) : 1; k > 0; k--) { const s = size * (0.85 + r() * 0.3); out.fish.push([p.x + (r() - 0.5) * 0.9, Math.min(level - 0.6, y + (r() - 0.5) * 0.6), p.z + (r() - 0.5) * 0.9, s, s, s, 0, _c.setHSL(hue[0], hue[1], hue[2] * (0.85 + r() * 0.3)).getHex(), ring + (r() - 0.5) * 0.5, turn, ph + (school ? (r() - 0.5) * 1.1 / ring : 0), r()]); }
      }
    }
    // and what has sunk there: laid to the slope of the bottom
    strew(r, spot, (kind, p, s, sink, hsl) => {
      let y = W.heightAt(p.x, p.z); if (level - y < 1 || W.covered(p.x, p.z)) return; const e = 0.4, dx = (y - W.heightAt(p.x + e, p.z)) / e, dz = (y - W.heightAt(p.x, p.z + e)) / e; if (Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF) y += 0.02; // (the wide squares out there are drawn a little high)
      out[kind].push([p.x, y - sink * (kind === 'drum' || kind === 'log' ? 1 : s), p.z, s, s, s, r() * 6.28, _c.setHSL(...hsl).getHex(), 0, 0, 0, 0, dx, dz]);
    }, W.seaAt(cx, cz));
    return out;
  }
  // p: where he is. Asked while he is still on the surface, so that it is all there when he goes under.
  update(p) {
    this.u.uMan.value.set(p.x, p.y + 0.35, p.z);
    const i = Math.floor(p.x / CELL), j = Math.floor(p.z / CELL), key = i + ':' + j;
    if (key !== this.at) {
      this.at = key; this.todo = []; if (this.cells.size > 1500) this.cells.clear();
      this.near = []; for (let b = -SPAN; b <= SPAN; b++) for (let a = -SPAN; a <= SPAN; a++) { const d = a * a + b * b; if (d <= SPAN * SPAN) this.near.push([i + a, j + b, d]); }
      this.near.sort((a, b) => a[2] - b[2]); this.todo = this.near.filter(([a, b]) => !this.cells.has(a + ':' + b)); this.stale = true;
    }
    for (let n = 0; n < PER && this.todo.length; n++) { const [a, b] = this.todo.shift(); this.cells.set(a + ':' + b, this.look(a, b)); }
    if (this.stale && !this.todo.length) { this.stale = false; this.lay(); }
  }
  lay() {
    for (const kind of KINDS) {
      const m = this[kind]; let n = 0;
      for (const [a, b] of this.near) for (const o of this.cells.get(a + ':' + b)[kind]) {
        if (n >= MAX[kind]) break;
        _q.setFromEuler(_e.set(0, o[6], 0)); if (o.length > 12) _q.premultiply(_t.setFromUnitVectors(UP, _n.set(o[12], 1, o[13]).normalize()));
        m.setMatrixAt(n, _m.compose(_p.set(o[0], o[1], o[2]), _q, _s.set(o[3], o[4], o[5]))); m.setColorAt(n, _c.setHex(o[7])); if (m.way) m.way.setXYZW(n, o[8], o[9], o[10], o[11]); n++;
      }
      m.count = n; m.visible = !!this.on && n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; if (m.way) m.way.needsUpdate = true;
    }
  }
}
