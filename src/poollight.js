// The light the floodlights throw by night, falling on everything as light does: on a grey deck it is grey, on sand it is sand, on a man it is
// his jacket, and behind a crate it is dark. Real lights for all of them would cost too much; but these lamps never move. So for each, once, as he
// comes near, rays are cast down to the ground round it, and what gets there is kept: how much light, and where it comes from. What is kept of the
// lamps near him lies in one small map of the ground, and each pixel by night takes one look at it, a step off its own surface, so that a wall
// is lit from the yard it faces and a crate casts its shadow. Further off, a faint patch drawn on the ground stands in (lamps.js).
import * as THREE from 'three';
import { WORLD_AT } from './carry.js';
import { seeThrough } from './physics.js';
import { smoothstep } from './util.js';

const N = 256, S = 0.5, WIDE = N * S, REACH = 24, T = Math.ceil(REACH * 2 / S), MOVE = 10, EDGE = [0.74, 0.94]; // squares across the map, metres each; how far one lamp's light goes; how far he walks before the map is laid out afresh
const half = THREE.DataUtils.toHalfFloat, full = THREE.DataUtils.fromHalfFloat, _o = new THREE.Vector3(), _d = new THREE.Vector3();
const data = new Uint16Array(N * N * 4), back = new Uint16Array(N * N * 4), map = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
map.wrapS = map.wrapT = THREE.RepeatWrapping; map.minFilter = map.magFilter = THREE.LinearFilter; map.generateMipmaps = false; map.needsUpdate = true;
// (one of each for every shader there is: three.js would give each its own copy)
const at = new THREE.Vector4(1e6, 1e6, 2 / WIDE, 0); map.clone = () => map; at.clone = () => at;
export const poolU = { uPoolMap: { value: map }, uPoolAt: { value: at } };
{
  const C = THREE.ShaderChunk, cut = (k, a, b) => { if (!C[k].includes(a)) console.error('pool light: three.js shader changed', k); C[k] = C[k].replace(a, b); };
  // (r: how much light; g, b: how far off the lamp is, east and south; a: how high the ground lies. Nothing under a deck gets any of what falls on it)
  C.lights_pars_begin += `
#ifndef POOL_LIGHT
#define POOL_LIGHT
uniform sampler2D uPoolMap; uniform vec4 uPoolAt;
vec3 poolLight( vec3 P, vec3 F ) {
	vec2 u = P.xz + F.xz * 0.45, q = abs( u - uPoolAt.xy ) * uPoolAt.z; float far = max( q.x, q.y ); if ( far > ${EDGE[1]} ) return vec3( 0.0 );
	vec4 l = texture2D( uPoolMap, u * ${(1 / WIDE).toFixed(8)} ); if ( l.r < 0.002 ) return vec3( 0.0 );
	float up = P.y - l.a; vec3 L = vec3( l.g, 6.0 - up, l.b ); float c = dot( F, L ) / length( L );
	return vec3( 1.0, 0.93, 0.8 ) * ( l.r * uPoolAt.w * max( 0.0, c * 0.92 + 0.08 ) * smoothstep( -0.9, -0.45, up ) * ( 1.0 - smoothstep( ${EDGE[0]}, ${EDGE[1]}, far ) ) );
}
#endif
`;
  C.lights_fragment_begin += `
if ( uPoolAt.w > 0.0 ) { vec3 lit = poolLight( ${WORLD_AT}, normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ) );
	#ifdef LIGHT_AMP
	lit *= LIGHT_AMP / ( 1.0 + 0.7 * max( 0.0, LIGHT_AMP - 1.0 ) * lit.r ); // (the goggles turn themselves down where a lamp shines: the deck and who stands on it can both be made out)
	#endif
	reflectedLight.indirectDiffuse += lit * diffuseColor.rgb; }
`;
  for (const k of ['lambert', 'phong', 'standard', 'physical', 'toon']) Object.assign(THREE.ShaderLib[k].uniforms, poolU);
}

// Every other square both ways first; then the rest, which only need a ray of their own where those round them do not agree
const ORDER = new Int32Array(T * T); { let n = 0; for (const odd of [0, 1]) for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) if (((a | b) & 1) === odd) ORDER[n++] = b * T + a; }
const LIT = 1, DARK = 2;
// (glass, wire and whoever is driving by do not stand in its way)
const past = (c) => seeThrough(c) || c.kind === 'vehicle';
export class PoolLight {
  constructor(world, physics, list) { this.w = world; this.ph = physics; this.list = list; this.cx = this.cz = 1e9; this.due = false; this.job = this.lay = null; for (const l of list) { l.tile = null; l.old = true; } this.made = null; } // (made: told of each lamp whose light is there)
  // that lamp's light has changed (k: how much of it is left), or the ground under it has
  dim() { this.due = true; }
  stale(l) { l.old = true; if (this.job && this.job.l === l) this.job = null; }
  near(l, r) { return Math.max(Math.abs(l.x - this.cx), Math.abs(l.z - this.cz)) < WIDE / 2 + r; }
  // eye: the middle of what is looked at. strong: how strong they burn, 0 for none
  // (ahead: none yet, but it is getting dark)
  update(eye, strong, ms = 1.1, ahead = false) {
    at.w = strong; if (!strong && !ahead) return;
    if (Math.max(Math.abs(eye.x - this.cx), Math.abs(eye.z - this.cz)) > MOVE) { this.cx = Math.round(eye.x / S) * S; this.cz = Math.round(eye.z / S) * S; this.due = true; }
    if (!this.job) { let best = null, bd = 1e9; for (const l of this.list) if (l.old && this.near(l, 70)) { const d = Math.hypot(l.x - eye.x, l.z - eye.z); if (d < bd) { bd = d; best = l; } } if (best) this.job = this.start(best); }
    if (this.job) { if (this.job.i < T * T ? this.work(this.job, ms) && ms > 100 && this.finish(this.job, ms) : this.finish(this.job, ms)) { this.job = null; this.due = true; } }
    else if (this.lay && this.put(this.lay, ms)) this.lay = null; // (one or the other in a frame)
    if (this.due && !this.lay) { this.due = false; this.lay = this.fresh(); if (ms > 100 && this.put(this.lay, ms)) this.lay = null; }
  }
  // all of what is near, at once (behind the loading screen)
  now(eye) { const w = at.w; this.update(eye, 1, 1e9); let n = 0; while (n++ < 200 && (this.due || this.lay || this.list.some((l) => l.old && this.near(l, REACH - WIDE / 4)))) this.update(eye, 1, 1e9); at.w = w; }

  // ---- one lamp's own: square by square, nothing worked out behind its back ----
  start(l) {
    const foot = this.w.floorAt(l.x, l.z), h = Math.max(2, l.y - foot), fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw), q = Math.hypot(1.3, 1);
    return { l, i: 0, x0: Math.round((l.x + fx * 9 - REACH) / S), z0: Math.round((l.z + fz * 9 - REACH) / S), ax: fx * 1.3 / q, ay: -1 / q, az: fz * 1.3 / q, foot, h, I: new Float32Array(T * T), Y: new Float32Array(T * T), S: new Uint8Array(T * T) };
  }
  work(j, ms) {
    const { l, x0, z0, ax, ay, az, I, Y, S: seen } = j, W = this.w, end = performance.now() + ms, far = REACH + 6;
    for (; j.i < T * T; j.i++) {
      if (!(j.i & 15) && performance.now() > end) return false;
      const o = ORDER[j.i], a = o % T, b = (o - a) / T, x = (x0 + a + 0.5) * S, z = (z0 + b + 0.5) * S, dx = x - l.x, dz = z - l.z; if (dx * dx + dz * dz > far * far) continue;
      let of = 0, y = NaN; // (what those round it agree on)
      if ((a | b) & 1 && a < T - 1 && b < T - 1) { const da = a & 1, db = (b & 1) * T, p = o - da - db, q = o + da + db, r = o + da - db, s = o - da + db, m = seen[p]; if (m && m === seen[q] && m === seen[r] && m === seen[s]) { const u = Y[p], v = Y[q], c = Y[r], e = Y[s]; if (Math.max(u, v, c, e) - Math.min(u, v, c, e) < 0.12) { of = m; y = (u + v + c + e) / 4; } } }
      if (!of) y = W.floorAt(x, z); const dy = y + 0.06 - l.y; Y[o] = y; if (dy > -0.5) continue;
      const d = Math.hypot(dx, dy, dz), c = (dx * ax + dy * ay + dz * az) / d, lobe = smoothstep(0.3, 0.95, c); if (lobe <= 0) continue;
      const k = lobe * 112 / (d * d + 14) * (1 - smoothstep(far * 0.6, far, Math.hypot(dx, dz))) ** 1.5; if (k < 0.004) continue; if (of) { I[o] = of === LIT ? k : 0; continue; }
      _o.set(l.x + ax * 0.3, l.y + ay * 0.3, l.z + az * 0.3); _d.set(x - _o.x, y + 0.06 - _o.y, z - _o.z); const e = _d.length(), hit = this.ph.raycast(_o, _d.divideScalar(e), e, past);
      const on = !hit || hit.terrain || hit.t > e - 0.3; I[o] = on ? k : 0; seen[o] = on ? LIT : DARK;
    }
    return true;
  }
  // (a lamp is no point: the edge of a shadow is soft)
  finish(j, ms) {
    const { l, I, Y, x0, z0 } = j, B = j.B || (j.B = new Uint16Array(T * T * 4)), end = performance.now() + ms; let { b = 1, lo = 1e9, hi = -1e9 } = j;
    for (; b < T - 1; b++) { if (!(b & 3) && b !== j.b && performance.now() > end) { j.b = b; j.lo = lo; j.hi = hi; return false; } for (let a = 1; a < T - 1; a++) { const o = b * T + a, v = I[o] * 0.36 + (I[o - 1] + I[o + 1] + I[o - T] + I[o + T]) * 0.11 + (I[o - T - 1] + I[o - T + 1] + I[o + T - 1] + I[o + T + 1]) * 0.05; if (v < 0.002) continue; const k = o * 4; B[k] = half(v); B[k + 1] = half(l.x - (x0 + a + 0.5) * S); B[k + 2] = half(l.z - (z0 + b + 0.5) * S); B[k + 3] = half(Y[o]); lo = Math.min(lo, b); hi = Math.max(hi, b); } }
    l.tile = { B, x0, z0, lo, hi }; l.old = false; if (this.made) this.made(l); return true;
  }
  // ---- the map of what is near: made out of sight, a lamp or two a frame, and put in place when it is whole ----
  fresh() { back.fill(0); return { cx: this.cx, cz: this.cz, L: this.list.filter((l) => l.tile && (l.shine ?? 1) > 0 && this.near(l, REACH + 9)), i: 0 }; }
  put(j, ms) {
    const data = back, X = Math.round(j.cx / S) - N / 2, Z = Math.round(j.cz / S) - N / 2, m = N - 1, end = performance.now() + ms;
    while (j.i < j.L.length) {
      if (performance.now() > end) return false; const l = j.L[j.i++];
      const t = l.tile, k = l.shine ?? 1; if (!t || k <= 0) continue;
      for (let b = t.lo; b <= t.hi; b++) { const z = t.z0 + b; if (z < Z || z >= Z + N) continue; const row = (z & m) * N;
        for (let a = 0; a < T; a++) { const o = (b * T + a) * 4, x = t.x0 + a; if (!t.B[o] || x < X || x >= X + N) continue; const q = (row + (x & m)) * 4, was = data[q];
          if (!was && k === 1) { data[q] = t.B[o]; data[q + 1] = t.B[o + 1]; data[q + 2] = t.B[o + 2]; data[q + 3] = t.B[o + 3]; continue; }
          const v = full(t.B[o]) * k, w = full(was), n = v + w || 1; for (const c of [1, 2]) data[q + c] = half((full(t.B[o + c]) * v + full(data[q + c]) * w) / n); data[q + 3] = v > w ? t.B[o + 3] : data[q + 3]; data[q] = half(v + w); } }
    }
    // (beside a lit square nothing is known of where the lamp is: it has its neighbour's, or the edge of a pool would lean another way)
    map.image.data.set(back); at.x = j.cx; at.y = j.cz; map.needsUpdate = true; return true;
  }
}
// What is drawn with a camera of its own, off by itself (the gun in his hands), lies nowhere on that map
export const poolOff = (f) => { const w = at.w; at.w = 0; try { f(); } finally { at.w = w; } };