// What moves in the murk: sharks that circle at the edge of what can be seen, and eels along the bottom, which keep out of a
// diver's way. Now and then one shark, never two at a time, grows curious: it comes in slowly and passes close by him, goes off
// again, and that may be all. Or it is back, faster and in tight rings, and then it comes straight at him (hunt). Near the
// surface he is left alone. The pistol kills one: it goes limp, bleeds, sinks, and lies on the bottom for a while (die).
// Three draws, a handful of animals.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buzz } from './haptics.js';
import { angleWrap, clamp, damp, lerp } from './util.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _a = new THREE.Vector3(), _h = { at: [0, 0], v: 0, turn: 0, room: 0, y: 0, gape: 0 };
const BODY = [[-0.42, 0.045], [-0.3, 0.07], [-0.17, 0.088], [-0.02, 0.09], [0.13, 0.07], [0.27, 0.045]]; // he is this thick, from the nose back: what a round can meet

// A body out of rings [z, half width, half height, middle], nose towards -z, one unit long; more: fins and marks, [corners, shade]
function animal(rings, n, shade, more) {
  const pos = [], col = [], jaw = [], put = (t, c, j = 0) => { pos.push(...t); col.push(...c); jaw.push(j); };
  const at = (k, i) => { const [z, w, h, y = 0] = rings[k], a = i / n * Math.PI * 2; return [Math.sin(a) * w, y + Math.cos(a) * h, z]; };
  const face = (...t) => { for (const v of t) put(v, shade(v)); };
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) face(at(k, i), at(k, i + 1), at(k + 1, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i));
  // a point on the skin: how far back, and round from the top
  const skin = (z, a, out = 1.03) => { let k = 0; while (k < rings.length - 2 && rings[k + 1][0] < z) k++; const A = rings[k], B = rings[k + 1], u = (z - A[0]) / (B[0] - A[0]); return [Math.sin(a) * lerp(A[1], B[1], u) * out, lerp(A[3] || 0, B[3] || 0, u) + Math.cos(a) * lerp(A[2], B[2], u) * out, z]; };
  for (const [quad, c, j] of more(skin)) for (const i of quad.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) put(quad[i], typeof c === 'number' ? [c, c, c] : c, j);
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('jaw', new THREE.Float32BufferAttribute(jaw, 1));
  g = mergeVertices(g, 1e-5); g.computeVertexNormals(); return g;
}
function sharkGeo() {
  const rings = [[-0.5, 0.005, 0.004, 0.004], [-0.475, 0.026, 0.017, 0.003], [-0.43, 0.045, 0.034], [-0.36, 0.063, 0.057], [-0.25, 0.08, 0.08], [-0.1, 0.089, 0.095], [0.04, 0.081, 0.088], [0.17, 0.057, 0.063], [0.29, 0.032, 0.037, 0.004], [0.38, 0.016, 0.019, 0.006], [0.43, 0.009, 0.017, 0.008]];
  const back = 0.62, fin = 0.5;
  return animal(rings, 12, ([, y]) => { const c = y > 0.0 ? back - y * 1.6 : lerp(back, 1.7, clamp(-y / 0.035, 0, 1)); return [c, c, c]; }, (skin) => {
    const L = [
      [[[0, 0.085, -0.09], [0, 0.185, 0.02], [0, 0.192, 0.05], [0, 0.08, 0.055]], fin], // back fin
      [[[0, 0.036, 0.25], [0, 0.066, 0.295], [0, 0.034, 0.31]], fin],
      [[[0, 0.012, 0.4], [0, 0.17, 0.545], [0, 0.166, 0.57], [0, 0.028, 0.47]], fin], [[[0, 0, 0.4], [0, 0.028, 0.47], [0, -0.095, 0.51]], fin], // tail
      [[[0, -0.03, 0.26], [0, -0.055, 0.31], [0, -0.028, 0.31]], fin],
    ];
    for (const s of [-1, 1]) {
      L.push([[[s * 0.07, -0.035, -0.19], [s * 0.225, -0.095, -0.01], [s * 0.222, -0.098, 0.018], [s * 0.068, -0.04, -0.07]], fin], [[[s * 0.04, -0.045, 0.13], [s * 0.085, -0.075, 0.2], [s * 0.032, -0.042, 0.2]], fin]);
      for (let i = 0; i < 5; i++) { const z = -0.268 + i * 0.017; for (const [a, b] of [[1.25, 1.6], [1.6, 1.95]]) L.push([[skin(z + (a - 1.25) * 0.005, s * a), skin(z + 0.004 + (a - 1.25) * 0.006, s * a), skin(z + 0.004 + (b - 1.25) * 0.006, s * b), skin(z + (b - 1.25) * 0.005, s * b)], 0.16]); } // gills
      const z = -0.418; L.push([[skin(z - 0.008, s * 1.36, 1.05), skin(z, s * 1.2, 1.05), skin(z + 0.008, s * 1.36, 1.05), skin(z, s * 1.52, 1.05)], 0.0]); // a black eye
      for (let i = 0; i < 3; i++) { const a = (k) => s * (Math.PI - k * 0.36), b = (k) => -0.437 + k * k * 0.0075; L.push([[skin(b(i), a(i)), skin(b(i + 1), a(i + 1)), skin(b(i + 1) + 0.007, a(i + 1)), skin(b(i) + 0.01, a(i))], 0.1]); } // the mouth, underneath
      // the mouth when it opens: the roof of it, the lower jaw that drops away from it (jaw 1: swings on its hinge), and teeth above and below (jaw 2: pushed out of the gum)
      const rim = (k) => -0.432 + k * k * 0.0075, an = (k) => s * (Math.PI - k * 0.36), back = -0.352, red = [0.2, 0.035, 0.035], C = [0, -0.034, back];
      for (let i = 0; i < 3; i++) {
        const A = (o) => skin(rim(i), an(i), o), B = (o) => skin(rim(i + 1), an(i + 1), o), Ab = (o) => skin(back, an(i), o), Bb = (o) => skin(back, an(i + 1), o);
        L.push([[A(1.012), B(1.012), Bb(1.012), Ab(1.012)], red], [[A(1.045), B(1.045), Bb(1.03), Ab(1.03)], 1.5, 1], [[A(1.035), B(1.035), Bb(1.022), Ab(1.022)], red, 1]);
        for (let k = 0; k < 4; k++) { // three-cornered, side by side round the edge
          const u = (i + k / 4), v = (i + (k + 1) / 4), m = (u + v) / 2, up = (q) => skin(rim(q) + 0.003, an(q), 0.99), lo = (q) => skin(rim(q) + 0.004, an(q), 1.03), t = up(m), b = lo(m);
          L.push([[up(u), up(v), [t[0] * 0.97, t[1] + 0.0005, t[2]]], 2.1, 2], [[lo(u), lo(v), [b[0] * 0.95, b[1] + 0.012, b[2] + 0.002]], 2.1, 1]);
        }
      }
    }
    return L;
  });
}
function eelGeo() {
  const rings = [[-0.5, 0.006, 0.006], [-0.487, 0.017, 0.018], [-0.455, 0.023, 0.028, 0.002], [-0.41, 0.026, 0.036, 0.004]]; for (let i = 0; i < 13; i++) { const u = i / 12, k = 1 - u ** 2.6 * 0.93; rings.push([-0.36 + u * 0.86, 0.027 * k, 0.037 * k]); }
  return animal(rings, 7, ([x, y, z]) => { const c = (0.8 + 0.35 * Math.sin(z * 71 + y * 60) * Math.sin(z * 43 + x * 90)) * (y < -0.015 ? 1.35 : 1); return [c, c, c * 0.9]; }, (skin) => {
    const L = [], F = (z) => 0.02 * Math.sin(clamp((z + 0.38) / 0.9, 0, 1) * Math.PI) ** 0.5; // the fin all down his back
    for (let i = 0; i < 12; i++) { const a = -0.38 + i * 0.0725, b = a + 0.0725, A = skin(a, 0, 0.95), B = skin(b, 0, 0.95); L.push([[A, B, [0, B[1] + F(b), b], [0, A[1] + F(a), a]], 0.55]); }
    for (const s of [-1, 1]) { const z = -0.462; L.push([[skin(z - 0.007, s * 1.05, 1.06), skin(z, s * 0.75, 1.06), skin(z + 0.007, s * 1.05, 1.06), skin(z, s * 1.35, 1.06)], 0.02]); for (let i = 0; i < 2; i++) L.push([[skin(-0.492 + i * 0.028, s * 1.72, 1.04), skin(-0.464 + i * 0.028, s * 1.72, 1.04), skin(-0.464 + i * 0.028, s * 1.9, 1.04), skin(-0.492 + i * 0.028, s * 1.9, 1.04)], 0.12]); }
    return L;
  });
}

// room: how near a diver he lets himself come (from his middle); low: how far off the bottom; deep: the least water he goes into
const KINDS = {
  shark: { n: 3, sea: true, room: 4.6, low: 1.2, deep: 4.6, top: 1.1, speed: 1.7, dash: 6.5, turn: 0.65, wag: [0.065, 4.2], rate: 1.5, size: [2.8, 3.6] },
  eel: { n: 4, sea: false, room: 1.9, low: 0.55, deep: 2.4, top: 0.8, speed: 0.55, dash: 3.2, turn: 1.3, wag: [0.085, 9], rate: 4.5, size: [1.2, 1.7] },
};
export const WAG = 'float wag = p.z + 0.5; p.x += sin(way.x - p.z * way.w) * way.z * (0.15 + wag * wag) + way.y * p.z * p.z; w = (instanceMatrix * vec4(p, 1.0)).xyz; n = mat3(instanceMatrix) * n;';

// way.w is 4.2 for a shark; up to one more is his mouth opening, and below that he is fading away (only a dead one, which no longer wags)
export const SHARK = `float gape = clamp(way.w - 4.2, 0.0, 1.0); vF = clamp((4.2 - way.w) * 0.25, 0.0, 1.0);
  if (jaw > 1.5) p.y -= 0.013 * gape; else if (jaw > 0.5) { float a = gape * 0.62, s = sin(a), c = cos(a), dy = p.y + 0.034, dz = -0.352 - p.z; p.y = -0.034 + dy * c - dz * s; p.z = -0.352 - dz * c - dy * s; }
  `;
const ROLL = 'float up = normalize(instanceMatrix[1].xyz).y; n *= (up < 0.0 ? -1.0 : 1.0) * max(abs(up), 0.15);'; // (dead, belly up: it is the pale side that catches the light)
const HP = 110, FIRST = [45, 95], AGAIN = [90, 190], BITE = 24, SAFE = 2.4; // what he takes; seconds of diving before the first is curious, and between two; what a bite does; this near the surface nobody is touched, metres
const BLOOD = 56;

// Blood in water: it does not fall, it hangs: small dark clouds that swell, thin out and drift.
class Murk {
  constructor(scene, u) {
    const g = new THREE.BufferGeometry(), at = (n) => { const a = new THREE.BufferAttribute(new Float32Array(BLOOD * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.pos = at(3); this.look = at(3); g.setAttribute('position', this.pos); g.setAttribute('look', this.look);
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute vec3 look; uniform float uPx; varying float vA, vS, vD; void main() { vec4 v = viewMatrix * vec4(position, 1.0); vD = length(v.xyz); vA = look.y * smoothstep(0.3, 1.2, -v.z); vS = look.z; gl_Position = look.y > 0.0 ? projectionMatrix * v : vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = clamp(uPx * look.x * projectionMatrix[1][1] * 0.5 / max(-v.z, 0.2), 1.0, uPx * 0.4); }`,
      fragmentShader: `uniform vec3 uWater, uTint; uniform float uNear, uFar, uLight; varying float vA, vS, vD;
        void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = atan(q.y, q.x), r = length(q) * (1.0 + 0.16 * sin(a * 3.0 + vS) + 0.1 * sin(a * 5.0 - vS * 2.3)), k = 1.0 - smoothstep(0.05, 0.95, r); if (k <= 0.0) discard;
          k *= 0.72 + 0.28 * sin(q.x * 4.1 + vS * 3.0) * sin(q.y * 3.7 - vS); vec3 c = vec3(0.15, 0.009, 0.01) * (0.35 + 0.65 * uLight) * mix(vec3(1.0), uTint * 1.6, 0.4);
          gl_FragColor = vec4(mix(c, uWater, smoothstep(uNear - 4.0, uFar, vD)), vA * k);
          #include <colorspace_fragment>
        }` }));
    this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 60; scene.add(this.m); this.i = 0;
    this.list = Array.from({ length: BLOOD }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0, size: 0, a: 0, s: 0 }));
  }
  put(p, size = 0.5, a = 0.55, spread = 0.12, life = rnd(6, 9)) {
    const b = this.list[this.i++ % BLOOD]; b.x = p.x + rnd(-spread, spread); b.y = p.y + rnd(-spread, spread); b.z = p.z + rnd(-spread, spread);
    b.vx = rnd(-0.12, 0.12); b.vy = rnd(-0.02, 0.1); b.vz = rnd(-0.12, 0.12); b.t = 0; b.life = life; b.size = size * rnd(0.8, 1.25); b.a = a; b.s = rnd(0, 6.283); this.live = true;
  }
  clear() { for (const b of this.list) b.life = 0; this.live = true; this.update(0); }
  update(dt) {
    if (!this.live) { this.m.visible = false; return; } let n = 0;
    this.list.forEach((b, i) => {
      if (b.t >= b.life) { this.look.setXYZ(i, 0, 0, 0); return; } n++; b.t += dt; const u = Math.min(1, b.t / b.life), drag = Math.exp(-0.7 * dt); b.vx *= drag; b.vy *= drag; b.vz *= drag;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; this.pos.setXYZ(i, b.x, b.y, b.z); this.look.setXYZ(i, b.size * (0.45 + 2.1 * Math.sqrt(u)), b.a * Math.min(1, b.t * 5) * (1 - u) ** 1.4, b.s);
    });
    this.live = n > 0; this.m.visible = this.live; this.pos.needsUpdate = this.look.needsUpdate = true;
  }
}

export class Lurkers {
  constructor(world, mk, scene, u) { // mk: how the reef makes one of its meshes
    this.world = world; this.all = []; this.time = 0; this.hunter = null; this.wait = rnd(...FIRST); this.blood = new Murk(scene, u);
    for (const [kind, geo] of [['shark', sharkGeo()], ['eel', eelGeo()]]) {
      const K = KINDS[kind], m = mk(kind, geo, kind === 'shark' ? SHARK + WAG + ROLL : WAG, true); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.way.setUsage(THREE.DynamicDrawUsage);
      const list = Array.from({ length: K.n }, (_, i) => { m.setColorAt(i, new THREE.Color().setHSL(kind === 'shark' ? 0.57 : rnd(0.12, 0.2), kind === 'shark' ? 0.08 : 0.35, kind === 'shark' ? rnd(0.24, 0.3) : rnd(0.16, 0.24))); return { i, on: false, p: new THREE.Vector3(), yaw: 0, pitch: 0, bend: 0, v: K.speed, ph: rnd(0, 6), size: rnd(...K.size), t: rnd(0, 60), side: i % 2 ? 1 : -1, scare: 0, hp: HP, gape: 0, roll: 0, wagK: 1, away: -1, hurt: 0, dead: null }; });
      this.all.push({ K, m, list, shark: kind === 'shark' });
    }
  }
  get sharks() { return this.all[0].list; }
  show(on) {
    for (const { m, list } of this.all) { m.visible = on; if (on) { m.count = 0; for (const a of list) a.on = false; } } this.blood.clear();
    if (this.hunter) { this.hunter = null; this.wait = rnd(...AGAIN); } else if (on) this.wait = Math.max(this.wait, 20); // (up out of the water, and it has lost him)
  }
  floor(x, z) { return this.world.covered(x, z) ? 0 : this.world.heightAt(x, z); } // (what is built down there he keeps away from)
  // out where it cannot be seen, in water deep enough
  enter(a, K, c, level, shark) {
    if (shark && this.time < a.away) return; // (dead, or driven off: not back for a while)
    const d = shark ? rnd(25, 30) : rnd(9, 24), w = rnd(0, 6.283), x = c.x + Math.cos(w) * d, z = c.z + Math.sin(w) * d, y = this.floor(x, z);
    if (level - y < K.deep + 0.6 || (!shark && !this.fresh && d < 20)) return;
    a.on = true; a.p.set(x, shark ? clamp(c.y + rnd(-1, 2), y + K.low, level - K.top) : y + K.low, z); a.yaw = rnd(0, 6.283); a.goal = null; a.v = K.speed; a.hp = HP; a.dead = null; a.hurt = a.gape = a.roll = a.pitch = 0; a.wagK = 1;
  }
  // c: the diver; others: whoever else is down there
  update(dt, c, level, sea, others, g) {
    this.time += dt; this.fresh = this.time - (this.last ?? -9) > 1; this.last = this.time; dt = Math.min(dt, 0.05); this.g = g; this.blood.update(dt);
    if (sea) this.curious(dt, c, level); else this.hunter = null;
    for (const { K, m, list, shark } of this.all) {
      let n = 0; if (K.sea && !sea) { m.count = 0; continue; }
      for (const a of list) {
        const dx = a.p.x - c.x, dz = a.p.z - c.z, d = Math.hypot(dx, dz);
        if (a.on && d > (shark ? 42 : 34)) a.on = false;
        if (!a.on) { this.enter(a, K, c, level, shark); if (!a.on) continue; }
        else if (a.dead) { this.sink(a, dt, K); if (!a.on) continue; }
        else this.swim(a, dt, K, c, d, dx, dz, level, shark, list, others);
        _e.set(a.pitch, a.yaw, clamp(a.bend * -0.5, -0.35, 0.35) + a.roll); m.setMatrixAt(n, _m.compose(a.p, _q.setFromEuler(_e), _s.setScalar(a.size))); m.way.setXYZW(n, a.ph, a.bend * 0.32 * a.wagK, K.wag[0] * a.wagK, K.wag[1] + a.gape - (a.dead ? a.dead.fade * 4 : 0)); n++;
      }
      m.count = n; if (n) m.instanceMatrix.needsUpdate = m.way.needsUpdate = true;
    }
  }
  swim(a, dt, K, c, d, dx, dz, level, shark, list, others) {
    a.t += dt; let gx, gz; const H = a === this.hunter ? this.hunt(a, dt, c, d, level) : null;
    if (a.hurt > 0) { a.hurt -= dt; if ((a.drip = (a.drip || 0) - dt) <= 0) { a.drip = 0.16; this.blood.put(this.wound(a), 0.3, 0.42, 0.06, 5); } }
    if (H) [gx, gz] = H.at;
    else if (a.hurt > 0) { gx = a.p.x + dx; gz = a.p.z + dz; } // hit: straight off into the murk
    else if (shark) { // round and round him, now near, now lost in the murk
      const R = [11, 16, 19][a.i] + [4.5, 7, 8][a.i] * Math.sin(a.t * 0.11 + a.i * 2), w = Math.atan2(dz, dx) + a.side * 0.55; gx = c.x + Math.cos(w) * R; gz = c.z + Math.sin(w) * R;
    } else { // from one place on the bottom to another
      if (!a.goal || (a.wait -= dt) <= 0 || Math.hypot(a.goal[0] - a.p.x, a.goal[1] - a.p.z) < 0.8) { const w = rnd(0, 6.283), r = rnd(5, 19); a.goal = [c.x + Math.cos(w) * r, c.z + Math.sin(w) * r]; a.wait = rnd(8, 20); }
      [gx, gz] = a.goal;
    }
    let hx = gx - a.p.x, hz = gz - a.p.z; const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
    // clear of the divers and of each other: he turns off in good time, and is away with a flick of the tail if one swims at him
    let scare = 0; const off = (o, room, s) => { const x = a.p.x - o.x, y = a.p.y - o.y, z = a.p.z - o.z, r = Math.hypot(x, y, z) || 1, k = clamp((room * 1.7 - r) / (room * 0.7), 0, 1); if (!k) return; const f = Math.hypot(x, z) || 1; hx += x / f * k * 2.6; hz += z / f * k * 2.6; if (s) scare = Math.max(scare, k); };
    for (const o of others) if (H) off(o, o === others[0] ? H.room : 2, false); else off(o, K.room, true); for (const o of list) if (o !== a && o.on) off(o.p, shark ? 3 : 1, false);
    // and out of the shallows
    const ahead = shark ? 5 : 1.6, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), y0 = this.floor(a.p.x, a.p.z), y1 = this.floor(a.p.x + fx * ahead, a.p.z + fz * ahead), lack = clamp((Math.max(y0, y1) - (level - K.deep - 0.8)) / 0.8, 0, 1);
    if (lack) { const e = 3, sx = this.floor(a.p.x + e, a.p.z) - this.floor(a.p.x - e, a.p.z), sz = this.floor(a.p.x, a.p.z + e) - this.floor(a.p.x, a.p.z - e), s = Math.hypot(sx, sz) || 1; hx -= sx / s * lack * 4; hz -= sz / s * lack * 4; }
    if (a.hurt > 0) scare = 1; a.scare = scare > a.scare ? damp(a.scare, scare, 9, dt) : damp(a.scare, scare, 1.2, dt);
    const turn = clamp(angleWrap(Math.atan2(-hx, -hz) - a.yaw) * 1.4, -1, 1), rate = H ? H.turn : K.turn * (1 + a.scare * 2.6); a.bend = damp(a.bend, turn, 2.2 + a.scare * 5, dt); a.yaw += a.bend * rate * dt;
    a.v = damp(a.v, H ? H.v : lerp(K.speed * (shark ? 1 + clamp((d - 20) / 12, 0, 1) : 1), K.dash, a.scare), scare ? 5 : H ? 1.8 : 1.2, dt); a.gape = damp(a.gape, H ? H.gape : 0, H && H.gape ? 7 : 3, dt); a.ph += dt * K.rate * (0.7 + a.v / K.speed * 0.75);
    const x = a.p.x - Math.sin(a.yaw) * a.v * dt, z = a.p.z - Math.cos(a.yaw) * a.v * dt, g = Math.max(y0, y1) + K.low, want = Math.max(g, Math.min(level - K.top, H ? H.y : shark ? c.y + [0.6, 2, -0.5][a.i] + Math.sin(a.t * 0.23 + a.i) * 1.2 : g + 0.15 + 0.15 * Math.sin(a.t * 0.4)));
    const up = clamp((want - a.p.y) * 0.8, -a.v * 0.45, a.v * 0.45), was = a.p.y; a.p.set(x, Math.max(a.p.y + up * dt, this.floor(x, z) + K.low * 0.6), z); a.pitch = damp(a.pitch, clamp((a.p.y - was) / Math.max(a.v * dt, 1e-4), -0.5, 0.5), 3, dt);
    // whatever happens nobody swims through him
    for (const o of others) { _p.subVectors(a.p, o); const r = _p.length(), least = H && o === others[0] ? 0.85 : K.room * 0.62; if (r < least && r > 0.01) { _p.y *= 0.3; a.p.addScaledVector(_p.normalize(), Math.min(least - r, 8 * dt)); a.p.y = clamp(a.p.y, this.floor(a.p.x, a.p.z) + K.low * 0.6, level - K.top * 0.7); } }
  }

  // ---- one shark and the diver ----
  // Whose mind it crosses, and when. Out in the open sea only, with water over him and under him, and nothing built round about.
  curious(dt, c, level) {
    const deep = level - c.y, open = !this.world.covered(c.x, c.z) && level - this.floor(c.x, c.z) > 6 && deep > SAFE + 1;
    if (this.hunter) { if (this.hunter.dead || !this.hunter.on) this.over(); else if (!open && this.phase !== 'off' && (deep < SAFE || this.world.covered(c.x, c.z))) this.go('off', true); return; }
    if (!open || (this.wait -= dt) > 0) return;
    const L = this.sharks.filter((a) => a.on && !a.dead && a.hurt <= 0); if (!L.length) { this.wait = 4; return; }
    this.hunter = L.reduce((a, b) => (a.p.distanceToSquared(c) < b.p.distanceToSquared(c) ? a : b)); this.runs = 0; this.go('sniff');
  }
  go(phase, last = false) { this.phase = phase; this.pt = 0; this.near = 99; if (last) this.done = true; else if (phase === 'sniff') this.done = false; }
  over() { this.hunter = null; this.wait = rnd(...AGAIN); }
  // What he is up to: where to, how fast, how sharply he turns, how close he will come.
  hunt(a, dt, c, d, level) {
    const p = _a.set(c.x, c.y + 0.55, c.z), r = a.p.distanceTo(p), t = (this.pt += dt), ux = (a.p.x - p.x) / (d || 1), uz = (a.p.z - p.z) / (d || 1); this.near = Math.min(this.near, r);
    const H = _h; H.gape = 0; H.room = 1.5; H.y = p.y; H.at[0] = p.x; H.at[1] = p.z;
    if (this.phase === 'sniff') { // slowly in, a look at him, and by at arm's length
      H.at[0] += -uz * a.side * 1.9; H.at[1] += ux * a.side * 1.9; H.v = lerp(1.35, 2.1, clamp((r - 4) / 10, 0, 1)); H.turn = 0.9;
      if (this.near < 3.6 && r > this.near + 0.7 || t > 32) this.go('off');
    } else if (this.phase === 'off') { // and away; whether he comes back is another matter
      H.at[0] = a.p.x + ux * 20; H.at[1] = a.p.z + uz * 20; H.v = 2.6; H.turn = 0.8; H.room = 3.2; H.y = p.y - 0.5;
      if (d > 21 || t > 16) { if (this.done || this.runs === 0 && Math.random() < 0.5) this.over(); else this.go('lurk'); }
    } else if (this.phase === 'lurk') { // out where he is hardly to be seen
      const w = Math.atan2(uz, ux) + a.side * 0.5; H.at[0] += Math.cos(w) * 20; H.at[1] += Math.sin(w) * 20; H.v = 2; H.turn = 0.7; H.room = 5; if (t > (this.lurk ||= rnd(6, 12))) { this.lurk = 0; this.go('ring'); }
    } else if (this.phase === 'ring') { // back, and in earnest: fast, tight rings round him. Time to draw the pistol, or to go up
      const w = Math.atan2(uz, ux) + a.side * 0.75; H.at[0] += Math.cos(w) * 6; H.at[1] += Math.sin(w) * 6; H.v = 3.3; H.turn = 1.25; H.room = 3;
      if (d < 9) { this.ringT = (this.ringT || 0) + dt; if (!this.told && this.g) { this.told = true; this.g.hud.toast('A shark is circling you. Shoot it, or go up to the surface', 4); } } if (this.ringT > 6.5 || t > 22) { this.ringT = 0; this.go('charge'); }
    } else { // straight at him. Close to, he cannot turn fast enough to follow a man who swims aside
      const mx = a.p.x - Math.sin(a.yaw) * a.size * 0.42, mz = a.p.z - Math.cos(a.yaw) * a.size * 0.42, m = Math.hypot(mx - p.x, a.p.y - p.y, mz - p.z), facing = Math.cos(angleWrap(Math.atan2(ux, uz) - a.yaw));
      H.room = 0.1; H.v = facing > 0.5 ? 4.7 : 2.6; H.turn = r < 3.6 ? 1.1 : 1.9; H.gape = r < 5.5 && facing > 0.5 ? 1 : 0;
      if (m < 0.95) { this.bite(a, p); this.runs++; this.go('off', this.runs > 1 || Math.random() < 0.8); } else if (this.near < 3 && r > this.near + 0.8 || t > 11) { this.runs++; this.go('off', this.runs > 1 || Math.random() < 0.8); }
    }
    return H;
  }
  bite(a, p) {
    const g = this.g, pl = g.player; pl.takeRaw(BITE, 'shark'); if (!pl.god && !pl.spared) for (let i = 0; i < 5; i++) this.blood.put(p, 0.4, 0.5, 0.25, rnd(4, 6));
    g.audio.bite(); if (g.deep) g.deep.breathe(p, 16, 0.7); pl.shakeT = Math.max(pl.shakeT, 0.45); buzz([70, 30, 90], { kind: 'hit', pri: 2 });
  }
  // where on him a round went in, wherever he has got to
  wound(a) { return _p.set(a.wx || 0, a.wy || 0, a.wz || 0).applyEuler(_e.set(a.pitch, a.yaw, a.roll)).multiplyScalar(a.size).add(a.p); }
  // A round's way through the water: does it meet one? { t, a, head }
  rayHit(o, dir, max) {
    let hit = null; for (const a of this.sharks) if (a.on) for (const [z, r] of BODY) {
      _p.set(0, 0, z).applyEuler(_e.set(a.pitch, a.yaw, a.roll)).multiplyScalar(a.size).add(a.p).sub(o); const t = _p.dot(dir), R = r * a.size + 0.03, q = R * R - _p.lengthSq() + t * t; if (q < 0) continue;
      const k = t - Math.sqrt(q); if (k > -0.2 && k < max && (!hit || k < hit.t)) hit = { t: Math.max(0, k), a, head: z < -0.28 };
    }
    return hit;
  }
  hit({ a, head }, point, dmg) {
    _p.copy(point).sub(a.p).divideScalar(a.size).applyQuaternion(_q.setFromEuler(_e.set(a.pitch, a.yaw, a.roll)).invert()); a.wx = _p.x; a.wy = _p.y; a.wz = _p.z;
    for (let i = 0; i < 4; i++) this.blood.put(point, 0.34, 0.6, 0.1); if (a.dead) return false;
    a.hp -= dmg * (head ? 2 : 1); a.hurt = 9; if (a === this.hunter) this.over(); if (a.hp > 0) { a.away = this.time + 90; return false; }
    a.dead = { t: 0, still: 0, fade: 0, roll: (Math.random() < 0.5 ? -1 : 1) * rnd(2.2, 2.9), nose: rnd(-0.35, 0.15) }; a.away = this.time + rnd(100, 240); this.wait = Math.max(this.wait, rnd(...AGAIN) * 1.3); return true;
  }
  // Dead: the tail stops, he drifts on a little, turns belly up and goes down, bleeding; some seconds on the bottom, and he is gone.
  sink(a, dt, K) {
    const D = a.dead, y0 = this.world.heightAt(a.p.x, a.p.z) + a.size * 0.075, down = a.p.y <= y0 + 0.02; D.t += dt; a.ph += dt * K.rate * a.wagK; a.wagK = damp(a.wagK, 0, 1.6, dt); a.bend = damp(a.bend, 0.25 * a.side, 0.8, dt); a.gape = damp(a.gape, 0.3, 1.5, dt);
    a.v = damp(a.v, 0, down ? 4 : 0.9, dt); a.p.x -= Math.sin(a.yaw) * a.v * dt; a.p.z -= Math.cos(a.yaw) * a.v * dt; a.p.y = Math.max(y0, a.p.y - Math.min(0.75, D.t * 0.22) * dt); a.roll = damp(a.roll, D.roll, down ? 0.4 : 0.55, dt);
    const e = a.size * 0.3, fx = -Math.sin(a.yaw) * e, fz = -Math.cos(a.yaw) * e, lie = Math.atan2(this.world.heightAt(a.p.x + fx, a.p.z + fz) - this.world.heightAt(a.p.x - fx, a.p.z - fz), 2 * e); a.pitch = damp(a.pitch, down ? lie : D.nose, down ? 2.5 : 0.6, dt);
    if (D.t < 16 && (a.drip = (a.drip || 0) - dt) <= 0) { a.drip = 0.13 + D.t * 0.03; this.blood.put(this.wound(a), 0.34 + Math.max(0, 0.2 - D.t * 0.02), 0.55 * (1 - D.t / 20), 0.06, 7); }
    if (down && (D.still += dt) > 9) { D.fade += dt / 2.5; if (D.fade >= 1) { a.on = false; a.dead = null; } }
  }
}
