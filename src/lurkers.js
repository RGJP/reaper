// What moves in the murk: sharks that circle at the edge of what can be seen, and eels along the bottom. They never attack:
// they come close enough to be noticed, swing by, and keep out of a diver's way. Two draws, a handful of animals.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { angleWrap, clamp, damp, lerp } from './util.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

// A body out of rings [z, half width, half height, middle], nose towards -z, one unit long; more: fins and marks, [corners, shade]
function animal(rings, n, shade, more) {
  const pos = [], col = [], put = (t, c) => { pos.push(...t); col.push(...c); };
  const at = (k, i) => { const [z, w, h, y = 0] = rings[k], a = i / n * Math.PI * 2; return [Math.sin(a) * w, y + Math.cos(a) * h, z]; };
  const face = (...t) => { for (const v of t) put(v, shade(v)); };
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) face(at(k, i), at(k, i + 1), at(k + 1, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i));
  // a point on the skin: how far back, and round from the top
  const skin = (z, a, out = 1.03) => { let k = 0; while (k < rings.length - 2 && rings[k + 1][0] < z) k++; const A = rings[k], B = rings[k + 1], u = (z - A[0]) / (B[0] - A[0]); return [Math.sin(a) * lerp(A[1], B[1], u) * out, lerp(A[3] || 0, B[3] || 0, u) + Math.cos(a) * lerp(A[2], B[2], u) * out, z]; };
  for (const [quad, c] of more(skin)) for (const i of quad.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) put(quad[i], typeof c === 'number' ? [c, c, c] : c);
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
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
      for (let i = 0; i < 5; i++) { const z = -0.268 + i * 0.017; L.push([[skin(z, s * 1.25), skin(z + 0.004, s * 1.25), skin(z + 0.008, s * 1.95), skin(z + 0.003, s * 1.95)], 0.16]); } // gills
      const z = -0.418; L.push([[skin(z - 0.008, s * 1.36, 1.05), skin(z, s * 1.2, 1.05), skin(z + 0.008, s * 1.36, 1.05), skin(z, s * 1.52, 1.05)], 0.0]); // a black eye
      for (let i = 0; i < 3; i++) { const a = (k) => s * (Math.PI - k * 0.36), b = (k) => -0.437 + k * k * 0.0075; L.push([[skin(b(i), a(i)), skin(b(i + 1), a(i + 1)), skin(b(i + 1) + 0.007, a(i + 1)), skin(b(i) + 0.01, a(i))], 0.1]); } // the mouth, underneath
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
  shark: { n: 3, sea: true, room: 4.6, low: 1.2, deep: 4.6, top: 1.1, speed: 1.7, dash: 6.5, turn: 0.65, wag: [0.065, 4.2], rate: 1.5, size: [2.7, 3.5] },
  eel: { n: 4, sea: false, room: 1.9, low: 0.55, deep: 2.4, top: 0.8, speed: 0.55, dash: 3.2, turn: 1.3, wag: [0.085, 9], rate: 4.5, size: [1.2, 1.7] },
};
export const WAG = 'float wag = p.z + 0.5; p.x += sin(way.x - p.z * way.w) * way.z * (0.15 + wag * wag) + way.y * p.z * p.z; w = (instanceMatrix * vec4(p, 1.0)).xyz; n = mat3(instanceMatrix) * n;';

export class Lurkers {
  constructor(world, mk) { // mk: how the reef makes one of its meshes
    this.world = world; this.all = []; this.time = 0;
    for (const [kind, geo] of [['shark', sharkGeo()], ['eel', eelGeo()]]) {
      const K = KINDS[kind], m = mk(kind, geo, WAG, true); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.way.setUsage(THREE.DynamicDrawUsage);
      const list = Array.from({ length: K.n }, (_, i) => { m.setColorAt(i, new THREE.Color().setHSL(kind === 'shark' ? 0.57 : rnd(0.12, 0.2), kind === 'shark' ? 0.08 : 0.35, kind === 'shark' ? rnd(0.24, 0.3) : rnd(0.16, 0.24))); return { i, on: false, p: new THREE.Vector3(), yaw: 0, pitch: 0, bend: 0, v: K.speed, ph: rnd(0, 6), size: rnd(...K.size), t: rnd(0, 60), side: i % 2 ? 1 : -1, scare: 0 }; });
      this.all.push({ K, m, list, shark: kind === 'shark' });
    }
  }
  show(on) { for (const { m, list } of this.all) { m.visible = on; if (on) { m.count = 0; for (const a of list) a.on = false; } } }
  floor(x, z) { return this.world.covered(x, z) ? 0 : this.world.heightAt(x, z); } // (what is built down there he keeps away from)
  // out where it cannot be seen, in water deep enough
  enter(a, K, c, level, shark) {
    const d = shark ? rnd(25, 30) : rnd(9, 24), w = rnd(0, 6.283), x = c.x + Math.cos(w) * d, z = c.z + Math.sin(w) * d, y = this.floor(x, z);
    if (level - y < K.deep + 0.6 || (!shark && !this.fresh && d < 20)) return;
    a.on = true; a.p.set(x, shark ? clamp(c.y + rnd(-1, 2), y + K.low, level - K.top) : y + K.low, z); a.yaw = rnd(0, 6.283); a.goal = null; a.v = K.speed;
  }
  // c: the diver; others: whoever else is down there
  update(dt, c, level, sea, others) {
    this.time += dt; this.fresh = this.time - (this.last ?? -9) > 1; this.last = this.time; dt = Math.min(dt, 0.05);
    for (const { K, m, list, shark } of this.all) {
      let n = 0; if (K.sea && !sea) { m.count = 0; continue; }
      for (const a of list) {
        const dx = a.p.x - c.x, dz = a.p.z - c.z, d = Math.hypot(dx, dz);
        if (a.on && d > (shark ? 42 : 34)) a.on = false;
        if (!a.on) { this.enter(a, K, c, level, shark); if (!a.on) continue; }
        else this.swim(a, dt, K, c, d, dx, dz, level, shark, list, others);
        _e.set(a.pitch, a.yaw, clamp(a.bend * -0.5, -0.35, 0.35)); m.setMatrixAt(n, _m.compose(a.p, _q.setFromEuler(_e), _s.setScalar(a.size))); m.way.setXYZW(n, a.ph, a.bend * 0.32, K.wag[0], K.wag[1]); n++;
      }
      m.count = n; if (n) m.instanceMatrix.needsUpdate = m.way.needsUpdate = true;
    }
  }
  swim(a, dt, K, c, d, dx, dz, level, shark, list, others) {
    a.t += dt; let gx, gz;
    if (shark) { // round and round him, now near, now lost in the murk
      const R = [11, 16, 19][a.i] + [4.5, 7, 8][a.i] * Math.sin(a.t * 0.11 + a.i * 2), w = Math.atan2(dz, dx) + a.side * 0.55; gx = c.x + Math.cos(w) * R; gz = c.z + Math.sin(w) * R;
    } else { // from one place on the bottom to another
      if (!a.goal || (a.wait -= dt) <= 0 || Math.hypot(a.goal[0] - a.p.x, a.goal[1] - a.p.z) < 0.8) { const w = rnd(0, 6.283), r = rnd(5, 19); a.goal = [c.x + Math.cos(w) * r, c.z + Math.sin(w) * r]; a.wait = rnd(8, 20); }
      [gx, gz] = a.goal;
    }
    let hx = gx - a.p.x, hz = gz - a.p.z; const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
    // clear of the divers and of each other: he turns off in good time, and is away with a flick of the tail if one swims at him
    let scare = 0; const off = (o, room, s) => { const x = a.p.x - o.x, y = a.p.y - o.y, z = a.p.z - o.z, r = Math.hypot(x, y, z) || 1, k = clamp((room * 1.7 - r) / (room * 0.7), 0, 1); if (!k) return; const f = Math.hypot(x, z) || 1; hx += x / f * k * 2.6; hz += z / f * k * 2.6; if (s) scare = Math.max(scare, k); };
    for (const o of others) off(o, K.room, true); for (const o of list) if (o !== a && o.on) off(o.p, shark ? 3 : 1, false);
    // and out of the shallows
    const ahead = shark ? 5 : 1.6, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), y0 = this.floor(a.p.x, a.p.z), y1 = this.floor(a.p.x + fx * ahead, a.p.z + fz * ahead), lack = clamp((Math.max(y0, y1) - (level - K.deep - 0.8)) / 0.8, 0, 1);
    if (lack) { const e = 3, sx = this.floor(a.p.x + e, a.p.z) - this.floor(a.p.x - e, a.p.z), sz = this.floor(a.p.x, a.p.z + e) - this.floor(a.p.x, a.p.z - e), s = Math.hypot(sx, sz) || 1; hx -= sx / s * lack * 4; hz -= sz / s * lack * 4; }
    a.scare = scare > a.scare ? damp(a.scare, scare, 9, dt) : damp(a.scare, scare, 1.2, dt);
    const turn = clamp(angleWrap(Math.atan2(-hx, -hz) - a.yaw) * 1.4, -1, 1), rate = K.turn * (1 + a.scare * 2.6); a.bend = damp(a.bend, turn, 2.2 + a.scare * 5, dt); a.yaw += a.bend * rate * dt;
    a.v = damp(a.v, lerp(K.speed * (shark ? 1 + clamp((d - 20) / 12, 0, 1) : 1), K.dash, a.scare), scare ? 5 : 1.2, dt); a.ph += dt * K.rate * (0.7 + a.v / K.speed * 0.75);
    const x = a.p.x - Math.sin(a.yaw) * a.v * dt, z = a.p.z - Math.cos(a.yaw) * a.v * dt, g = Math.max(y0, y1) + K.low, want = Math.max(g, Math.min(level - K.top, shark ? c.y + [0.6, 2, -0.5][a.i] + Math.sin(a.t * 0.23 + a.i) * 1.2 : g + 0.15 + 0.15 * Math.sin(a.t * 0.4)));
    const up = clamp((want - a.p.y) * 0.8, -a.v * 0.45, a.v * 0.45), was = a.p.y; a.p.set(x, Math.max(a.p.y + up * dt, this.floor(x, z) + K.low * 0.6), z); a.pitch = damp(a.pitch, clamp((a.p.y - was) / Math.max(a.v * dt, 1e-4), -0.5, 0.5), 3, dt);
    // whatever happens nobody swims through him
    for (const o of others) { _p.subVectors(a.p, o); const r = _p.length(), least = K.room * 0.62; if (r < least && r > 0.01) { _p.y *= 0.3; a.p.addScaledVector(_p.normalize(), Math.min(least - r, 8 * dt)); a.p.y = clamp(a.p.y, this.floor(a.p.x, a.p.z) + K.low * 0.6, level - K.top * 0.7); } }
  }
}
